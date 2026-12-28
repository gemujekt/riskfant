/**
 * @file export/evidence-bundle-build.js
 * @module export/evidence-bundle-build
 *
 * Browser-side orchestrator for the Evidence Bundle: collects the existing
 * exports' bytes (machine-readable JSON state + XLSX workbooks), assembles the
 * verifiable bundle (manifest / provenance / SHA256SUMS / README via the pure
 * core in evidence-bundle.js) and packs everything into one downloadable .zip.
 *
 * The bundle contains the publicly projected JSON state plus, for every check that
 * was used or chosen, its PDF report and its XLSX workbook. A canonical measures
 * snapshot is collected once and threaded through every report so module ID sets
 * cannot drift; the JSON copy is projected only after that internal collection.
 *
 * Runs in the browser (the state/workbook builders read live state) and is
 * therefore exercised by the browser E2E gate, not the Node unit gate. The pure
 * pieces it relies on (assembleBundle/verifyBundle/verifyBundleArchive, zipStored/unzip) are
 * covered by tests (tests/test-zip-store.mjs and others).
 */

import {
  assembleBundle,
  collectRequiredBundleArtifacts,
  verifyBundleArchive,
} from './evidence-bundle.js';
import { zipStored } from './zip-store.js';
import { exportFileLabel } from './export-file-names.js';
import { canonicalHash, utf8 } from './integrity.js';
import { flushExportState, getXLSX, downloadBlob, buildFilename } from './utils.js';
import { buildCombinedAssessmentPayload } from '../core/analysis-state-adapter.js';
import { buildAiActWorkbook, buildThreatWorkbook } from './excel-export.js';
import { buildGdprWorkbook } from './xlsx/gdpr-workbook.js';
import {
  buildGdprReportBytes,
  buildAiActReportBytes,
  buildAnalysisReportBytes,
} from './pdf-report.js';
import {
  presentAiActSections,
  presentAnalysisSections,
  presentGdprSections,
} from './pdf/v3/index.js';
import { isUsed, sectionLabel, writtenSections } from './report-sections.js';
import { exportModuleName } from './tabular-text.js';
import {
  completeRegisterItems,
  enrichCombinedAssessmentMeasures,
} from './measure-export-snapshot.js';
import { projectCustomerAssessmentJson } from './customer-json-projection.js';
import { catalogLooksLikeDefaultThreatBasis, getCatalog } from '../data/threats/index.js';
import { buildGeneratorStamp, getBuildInfo } from '../core/build-info.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const PDF_MIME = 'application/pdf';
const BUNDLE_ZIP_MIME = 'application/zip';


function customizationDependencyFailure(reason, details = {}) {
  return Object.assign(new Error(reason), {
    name: 'CustomizationDependencyError',
    reason,
    details,
  });
}

/**
 * Fail closed before the Evidence Bundle projects its machine-readable state.
 * The customization validators stay dynamically imported, so an assessment
 * without a local customization profile does not load their dependency graph.
 */
export async function resolveEvidenceCustomizationProjection(payload) {

  const snapshotKey = 'riskfant_customization_profile_v1';
  const snapshot = {
    riskfant_risk_assessment_autosave: JSON.stringify(payload || {}),
    ...(payload?.customizationProfile
      ? { [snapshotKey]: JSON.stringify(payload.customizationProfile) }
      : {}),
  };
  const {
    customizationValidationContextForSnapshot,
    inspectProjectRiskModelState,
    resolveCustomizationControlReferences,
  } = await import('../portfolio/customization-project.js');
  const references = resolveCustomizationControlReferences(snapshot);
  if (!references.ok) {
    throw customizationDependencyFailure('invalid-customization-profile-dependency', {
      referenceReason: references.reason,
    });
  }

  const riskModelState = inspectProjectRiskModelState(snapshot);
  const profile = payload?.customizationProfile;
  if (!profile) {
    if (
      references.controlIds.length ||
      (riskModelState.hasRiskValues &&
        (!riskModelState.consistent ||
          riskModelState.effectiveRiskModelId !== riskModelState.profileRiskModelId))
    ) {
      throw customizationDependencyFailure('missing-customization-profile-dependency', {
        controlIds: references.controlIds,
      });
    }
    return {};
  }

  const { verifyStoredCustomizationProfileSync } =
    await import('../controls/customization-profile.js');
  const validation = verifyStoredCustomizationProfileSync(profile, {
    ...customizationValidationContextForSnapshot(snapshot),
    allowUnknownThreats: true,
  });
  if (!validation.ok) {
    throw customizationDependencyFailure('invalid-customization-profile-dependency', {
      errors: validation.errors || [],
    });
  }
  if (riskModelState.hasRiskValues && !riskModelState.consistent) {
    throw customizationDependencyFailure('risk-model-profile-mismatch');
  }

  const profileControlIds = new Set(validation.profile.controls.map((control) => control.id));
  const unknownControlIds = references.controlIds.filter(
    (controlId) => !profileControlIds.has(controlId),
  );
  if (unknownControlIds.length) {
    throw customizationDependencyFailure('customization-control-outside-profile', {
      controlIds: unknownControlIds,
    });
  }
  return {
    plannedControlIds: profileControlIds,
    measureControlIds: profileControlIds,
  };
}

/**
 * Deterministic 32-hex fileId for jsPDF setFileId, derived from a stable seed
 * (the bundle date + report tag). Pinning the PDF /ID trailer is what makes two
 * builds for the same date byte-identical. FNV-1a, four salted words.
 * @param {string} seed
 * @returns {string} 32 lowercase hex chars
 */
function pdfFileId(seed) {
  const fnv = (str, basis) => {
    let h = basis >>> 0;
    for (let i = 0; i < str.length; i += 1) {
      h ^= str.charCodeAt(i) & 0xff;
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  };
  const s = String(seed);
  return (
    fnv(`${s} a`, 0x811c9dc5) +
    fnv(`${s}b`, 0x9e3779b9) +
    fnv(`${s}c`, 0x85ebca6b) +
    fnv(`${s}d`, 0xc2b2ae35)
  );
}

function asRecord(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/**
 * Build the provenance context from the SAME objects that land in
 * data/assessment-state.json. Pure: every runtime input is injected.
 *
 * - app.version: build version (core/build-info.js).
 * - catalog id/version: `contentVersion.catalog` of the state (the persisted
 *   pin; `threatCatalog` is only written for non-default catalogs). hash: canonical hash of the active
 *   catalog, computed by the caller in the same export tick.
 * - riskModel {id, schemaVersion, canonicalHash} and content fingerprint/sources
 *   come from the state as well.
 *
 * @param {object} combined  the (projected) state JSON object
 * @param {{buildInfo: object, catalogHash?: string|null, customCatalog?: boolean}} options
 * @returns {object} provenanceCtx for assembleBundle()
 */
export function buildProvenanceContext(
  combined,
  { buildInfo, catalogHash = null, customCatalog = false } = {},
) {
  const c = asRecord(combined);
  const contentVersion = asRecord(c.contentVersion);
  const catalogPin = asRecord(contentVersion.catalog);
  const riskModel = asRecord(c.riskModel);
  const info = asRecord(buildInfo);
  return {
    app: { name: info.appName || null, version: info.version || null },
    brand: { id: info.brandId || null },
    catalog: {
      origin: customCatalog ? 'custom' : 'bundled',
      id: catalogPin.id || null,
      version: catalogPin.version || null,
      hash: catalogHash || null,
    },
    riskModel: {
      id: riskModel.id || null,
      schemaVersion: riskModel.schemaVersion || null,
      canonicalHash: riskModel.canonicalHash || null,
    },
    content: {
      fingerprint: contentVersion.fingerprint || null,
      sources: contentVersion.sources || null,
    },
    integrity: {},
  };
}

/** The reports of the package: file name, module, hand-over and generators of the two formats. */
const REPORTS = Object.freeze([
  {
    id: 'analysis',
    file: 'threats',
    module: 'threat',
    handOver: 'threats',
    present: presentAnalysisSections,
    workbook: buildThreatWorkbook,
    pdf: buildAnalysisReportBytes,
  },
  {
    id: 'aiact',
    file: 'eu-ai-act',
    module: 'euAiAct',
    handOver: 'euAiAct',
    present: presentAiActSections,
    workbook: buildAiActWorkbook,
    pdf: buildAiActReportBytes,
  },
  {
    id: 'gdpr',
    file: 'dsgvo',
    module: 'gdpr',
    handOver: 'gdpr',
    present: presentGdprSections,
    workbook: buildGdprWorkbook,
    pdf: buildGdprReportBytes,
  },
]);
const pathOf = (report, ext) => `reports/${report.file}.${ext}`;

/**
 * The reports to write: the chosen ones, without a choice those of the checks that were used.
 * @param {Record<string, string[]|null>|null} sections per report the chosen chapters, null for all
 */
function reportsOf(sections, optionsOf, lang) {
  return REPORTS.flatMap((report) => {
    const present = report.present(lang, optionsOf(report));
    if (sections ? !(report.id in sections) : !isUsed(present)) return [];
    const chosen = sections?.[report.id] ?? null;
    const chapters = writtenSections(report.id, present, chosen);
    const complete = chapters.length === writtenSections(report.id, present).length;
    return [
      {
        ...report,
        contents: {
          report: report.id,
          name: exportModuleName(report.module, lang),
          files: [pathOf(report, 'pdf'), pathOf(report, 'xlsx')],
          chapters: complete ? null : chapters,
          chapterNames: complete ? null : chapters.map((id) => sectionLabel(report.id, id, lang)),
        },
      },
    ];
  });
}

async function collectContentFiles(lang, contentDate, reportOptions, oversight, sections) {
  const handOver = asRecord(reportOptions);
  const contentFiles = [];

  // data/: machine-readable, reimportable public disclosure state.
  // Thread the pinned content date INTO the payload builder so every embedded
  // wall-clock fallback (exportDate AND the threat-profile selection updatedAt/
  // appliedAt timestamps) is pinned at build time. Pinning only exportDate
  // afterwards would leave the selection `updatedAt` (re-stamped via `new Date()` on every
  // read) free to drift, which would break the bundleHash for a selection with a
  // missing appliedAt. Interactive/normal exports pass no contentDate
  // and keep the live wall-clock.
  // `generator` is the additive build stamp.
  let combined = buildCombinedAssessmentPayload({
    ...(contentDate ? { contentDate } : {}),
    generator: buildGeneratorStamp(),
  });
  // Belt-and-braces: also pin exportDate when contentDate is set (already pinned
  // inside the builder, kept explicit so the bundle does not depend on it).
  if (contentDate) combined.exportDate = contentDate;
  // The runtime state the payload is built from does not hold this block.
  if (oversight) combined.oversight = oversight;

  // Freeze the canonical measures population ONCE. Every report below receives
  // this exact snapshot, so a concurrent autosave/status transition cannot make
  // JSON, XLSX and PDF disagree about IDs or status. The exported JSON keeps the
  // register with its links and checks but without comments, history and ticket reference.
  const enriched = await enrichCombinedAssessmentMeasures(combined, {
    asOf: combined.exportDate,
    strict: true,
  });
  const { measureSnapshot } = enriched;
  // `enrichCombinedAssessmentMeasures` intentionally applies the default
  // public projection. Reattach only the in-memory canonical population for
  // this final guarded projection so the dependency resolver can see the exact
  // register origin and the projector can retain an allowlisted custom id.
  // No canonical metadata escapes: `projectCustomerAssessmentJson` below
  // immediately applies the normal allowlist/redaction policy.
  const guardedPayload = {
    ...enriched.payload,
    measures: {
      ...(enriched.payload.measures || {}),
      items: completeRegisterItems(measureSnapshot, combined.measures?.items),
    },
  };
  const customizationProjection = await resolveEvidenceCustomizationProjection(guardedPayload);
  combined = projectCustomerAssessmentJson(guardedPayload, customizationProjection);
  contentFiles.push({
    path: 'data/assessment-state.json',
    role: 'data',
    format: 'application/json',
    bytes: utf8(JSON.stringify(combined, null, 2)),
  });

  // The pinned `now` and the report `lang` go into every generator, so the dates, the labels and the
  // /CreationDate and /ID of the PDF files are deterministic and follow the report language.
  // Interactive exports omit both and keep the live wall-clock and the UI language.
  const XLSX = await getXLSX();
  const nowDate = new Date(contentDate || combined?.exportDate || Date.now());
  const common = { lang, now: nowDate, measureItems: measureSnapshot.items, measureSnapshot };
  const optionsOf = (report) => ({ ...asRecord(handOver[report.handOver]), ...common });
  const reports = reportsOf(sections, optionsOf, lang);
  const sectionsOf = (report) => sections?.[report.id] ?? null;

  // Each stated report is required: a build failure aborts before assembly and download, so the ZIP
  // can never be hash-valid yet incomplete.
  contentFiles.push(
    ...(await collectRequiredBundleArtifacts([
      ...reports.map((report) => ({
        path: pathOf(report, 'xlsx'),
        role: 'report',
        format: XLSX_MIME,
        build: () => {
          const options = { ...optionsOf(report), sections: sectionsOf(report) };
          const { workbook } = report.workbook(XLSX, options);
          return new Uint8Array(XLSX.write(workbook, { type: 'array', now: nowDate }));
        },
      })),
      ...reports.map((report) => ({
        path: pathOf(report, 'pdf'),
        role: 'report',
        format: PDF_MIME,
        build: () =>
          report.pdf({
            ...common,
            fileId: pdfFileId(`${nowDate.toISOString()}:${report.file}`),
            reportOptions: { ...asRecord(handOver[report.handOver]), sections: sectionsOf(report) },
          }),
      })),
    ])),
  );

  return { contentFiles, combined, contents: reports.map((report) => report.contents) };
}

/**
 * Assemble (but do not download) the evidence bundle file set.
 * @param {{lang?:'de'|'en', createdAt?:string, contentDate?:string, signer?:Function|null, reportOptions?:{threats?:object, euAiAct?:object, gdpr?:object}, oversight?:object, sections?:Record<string, string[]|null>|null}} [opts]
 *   `reportOptions` (optional): per report the same hand-over the interface gives the single PDF
 *   export of that report, so reports/*.pdf in the bundle match the single reports. Without it
 *   the reports render the generator defaults.
 *   `oversight` (optional): decisions, evidence, release and reviews of the open assessment.
 *   `sections` (optional): the chosen reports ('analysis', 'aiact', 'gdpr') with their chapters
 *   (export/report-sections.js), null for all of a report. Without it the reports of all checks that
 *   were used. The state in data/ is always complete.
 *   `contentDate` (optional ISO): pins the export timestamp shared by the JSON
 *   exportDate, the XLSX `now` and the PDF /CreationDate + /ID + date text, so
 *   the report bytes are reproducible; defaults to the live snapshot export date.
 * @returns {Promise<{files:Array, manifest:object, bundleHash:string, provenance:object, system:object|null}>}
 */
export async function buildEvidenceBundle({
  lang = 'de',
  createdAt = new Date().toISOString(),
  contentDate = '',
  signer = null,
  reportOptions = {},
  oversight = null,
  sections = null,
} = {}) {
  await flushExportState('evidence-bundle-export');
  const { contentFiles, combined, contents } = await collectContentFiles(
    lang,
    contentDate,
    reportOptions,
    oversight,
    sections,
  );
  // Same export tick as the state JSON above: the catalog the assessment ran on.
  const catalog = getCatalog();
  const catalogHash = await canonicalHash(catalog);
  const provenanceCtx = buildProvenanceContext(combined, {
    buildInfo: getBuildInfo(),
    catalogHash,
    customCatalog: !catalogLooksLikeDefaultThreatBasis(catalog),
  });
  const assembled = await assembleBundle({
    contentFiles,
    contents,
    provenanceCtx,
    createdAt,
    lang,
    signer,
  });
  return { ...assembled, system: combined?.system || null };
}

/**
 * Build the bundle and trigger a single .zip download.
 * @param {{lang?:'de'|'en', reportOptions?:object, oversight?:object, sections?:object|null}} [opts] see buildEvidenceBundle
 * @returns {Promise<{fileCount:number, bundleHash:string}>}
 */
export async function downloadEvidenceBundle({
  lang = 'de',
  reportOptions = {},
  oversight = null,
  sections = null,
} = {}) {
  const createdAt = new Date().toISOString();
  const { files, bundleHash, system } = await buildEvidenceBundle({
    lang,
    createdAt,
    reportOptions,
    oversight,
    sections,
  });
  const zipBytes = zipStored(
    files.map((f) => ({ path: f.path, data: f.bytes })),
    { now: new Date(createdAt) },
  );
  downloadBlob(
    new Blob([zipBytes], { type: BUNDLE_ZIP_MIME }),
    buildFilename(exportFileLabel(null, 'evidencePackage', lang), 'zip', { system }),
  );
  return { fileCount: files.length, bundleHash };
}

/**
 * Verify a previously produced bundle .zip (read it back, recompute hashes).
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {{verifier?:Function|null}} [opts]
 */
export async function verifyEvidenceBundleBytes(bytes, { verifier = null } = {}) {
  return verifyBundleArchive(bytes, { verifier });
}
