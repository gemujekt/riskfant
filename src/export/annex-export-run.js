/**
 * @file export/annex-export-run.js
 * @module export/annex-export-run
 *
 * Run path for the EU AI Act ANNEX IV + OSCAL export. Given a format
 * ('annex-iv' | 'oscal') this module:
 *   1. flushes the live assessment state into the autosave snapshot,
 *   2. builds the EU AI Act export model (buildAiActModel) in the report
 *      language,
 *   3. assembles the synthetic per-export `meta` block the PURE engine consumes
 *      (generatedAt ISO, documentVersion, system identity block) - so the engine
 *      never reads the clock or DOM itself,
 *   4. builds the chosen self-contained document via the pure engine,
 *   5. serializes it as pretty JSON and downloads the resulting blob, and
 *   6. reports success / failure via localized toasts.
 *
 * SECURITY / PURITY boundary: the document shaping (buildAnnexIvDocument,
 * buildOscalComponentDefinition, stableUuid, slug/status helpers) lives in the
 * PURE annex-export-engine.js (no DOM, no Date.now, no Math.random,
 * deterministic). This module is the IMPURE action-layer wrapper - the timestamp
 * and document-version reads happen here and are handed to the engine inside a
 * finished `meta` object; the engine itself stays byte-stable for a fixed meta.
 *
 * Mirrors mapping-profile-run.js / the DOCX run shape: lazy heavy import, safe
 * toasts, no inline styles, no innerHTML. The window seam + action live in
 * steps/step5-annex-export-actions.js.
 */

import { getCurrentLanguage, t } from '../core/i18n.js';
import { buildAiActModel } from './xlsx/eu-ai-act-workbook.js';
import { buildModuleMeasureReport } from './measure-report-tabular.js';
import { projectMeasureReportForDisclosure } from './measure-public-projection.js';
import {
  downloadBlob,
  buildFilename,
  flushExportState,
  resolveDocumentVersionLabel,
  sanitizeFilenameSegment,
  safeToast,
} from './utils.js';
import { zipStored } from './zip-store.js';
import { exportFileLabel } from './export-file-names.js';

/** File-name kind per format (export/export-file-names.js; also the list of known formats). */
const FILENAME_BASE = Object.freeze({
  'annex-iv': 'annexIv',
  oscal: 'oscalBundle',
  'oscal-split': 'oscalFiles',
  'operator-dossier': 'operatorDossier',
});

/** Module segment of the file name of a format, e.g. "EU-AI-Act-Check-Annex-IV". */
function annexFileLabel(fmt, notApplicable = false) {
  const label = exportFileLabel('aiact', FILENAME_BASE[fmt] || FILENAME_BASE['annex-iv']);
  return notApplicable ? `${label}-${exportFileLabel(null, 'notApplicable')}` : label;
}

/** Per-format success-toast i18n key. */
const TOAST_KEY = Object.freeze({
  'annex-iv': 'export.annex.toast.annexDone',
  oscal: 'export.annex.toast.oscalDone',
  'oscal-split': 'export.annex.toast.oscalSplitDone',
  'operator-dossier': 'export.annex.toast.operatorDossierDone',
});

/** MIME for the split-format ZIP delivery. */
const OSCAL_ZIP_MIME = 'application/zip';

/** In-ZIP filename per OSCAL model root (each a native, individually validatable doc). */
const OSCAL_SPLIT_FILENAME = Object.freeze({
  catalog: 'catalog.oscal.json',
  'component-definition': 'component-definition.oscal.json',
  'assessment-results': 'assessment-results.oscal.json',
  'plan-of-action-and-milestones': 'plan-of-action-and-milestones.oscal.json',
});

/** Resolve the current UI language to a supported report-language code. */
function exportLang() {
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

/** Normalise the requested format to a known value (defaults to annex-iv). */
function normalizeFormat(format) {
  return Object.prototype.hasOwnProperty.call(FILENAME_BASE, format) ? format : 'annex-iv';
}

/**
 * Build the synthetic per-export meta block consumed by the pure engine.
 *
 * The engine reads `meta.generatedAt` (for generatedAt / last-modified),
 * `meta.documentVersion` (for the OSCAL metadata.version + Annex-IV
 * documentVersion) and `meta.system` (stable identity used both for display and
 * as the seed source for the deterministic UUIDs). All clock/DOM reads are
 * confined here.
 *
 * @param {{ now: Date, model: object }} ctx
 * @returns {{ generatedAt:string, documentVersion:string, system:{ id:string, name:string, appId:string, grcRefId:string, owner:string } }}
 */
function buildExportMeta({ now, model }) {
  const project = (model && typeof model.project === 'object' && model.project) || {};
  const name = project.name || '';
  const appId = project.appId || '';
  const grcRefId = project.grcRefId || '';
  // Stable system id: prefer the real identifiers, fall back to a slug of the
  // name, finally a constant so seeds are never empty (keeps UUIDs derivable).
  const id =
    appId || grcRefId || (name ? sanitizeFilenameSegment(name, 'system', 64) : '') || 'system';
  return {
    generatedAt: now.toISOString(),
    documentVersion: resolveDocumentVersionLabel({}, ''),
    system: {
      id,
      name,
      appId,
      grcRefId,
      owner: project.owner || '',
    },
  };
}

/**
 * Project the EU AI Act measures onto the model.
 *
 * Annex IV point 3 requires a description of the risk management system under
 * Art. 9; Art. 9(2)(d) explicitly names the risk management measures adopted.
 * With this projection the measures appear in the Annex document instead of a
 * gap note.
 *
 * The coupling belongs here: `annex-export-engine.js` is deliberately pure
 * (no I/O, no cross-module imports) and reads only what the model carries.
 * This run layer knows the state anyway. The path is the same as for the DOCX
 * report: canonical projection per module, then the disclosure projection - an
 * Annex that is shared must not carry internal fields that the shareable path
 * excludes.
 *
 * Without measures `measureSummary` stays unset; the engine then records its
 * gap note.
 */
export function attachMeasureSummary(model, lang) {
  if (!model || typeof model !== 'object') return;

  try {
    const report = projectMeasureReportForDisclosure(
      buildModuleMeasureReport('euAiAct', { lang }),
      {},
    );
    const items = Array.isArray(report?.items) ? report.items : [];
    if (!items.length) return;
    model.measureSummary = { items };
  } catch {
    // Measures that cannot be projected must not block the Annex export - the
    // document is then built with the gap note.
  }
}

/** Serialize a built document as pretty (2-space) JSON in a download blob. */
function jsonBlob(doc) {
  const text = JSON.stringify(doc, null, 2);
  return new Blob([text], { type: 'application/json;charset=utf-8' });
}

/**
 * Build the chosen export document WITHOUT downloading it. Impure (flushes state,
 * reads the clock, lazy-imports the engine) but otherwise side-effect-free, so the
 * dialog can inspect the document's integrity for the pre-export confirmation before
 * any file is written. Throws on a build failure; the caller owns the error surface.
 *
 * @param {{ format?: 'annex-iv'|'oscal'|'oscal-split'|'operator-dossier' }} [opts]
 * @returns {Promise<{ doc:object, fmt:string, now:Date }>}
 */
export async function buildAnnexExportDoc({ format } = {}) {
  const fmt = normalizeFormat(format);

  // Fresh-state barrier (best-effort; mirrors every other exporter).
  await flushExportState('annex-export');

  // Build the EU AI Act model + synthetic meta in the report language. The heavy pure
  // engine is lazy-imported so it loads only when an export document is built.
  const lang = exportLang();
  const now = new Date();
  const model = buildAiActModel({ lang });
  attachMeasureSummary(model, lang);
  const meta = buildExportMeta({ now, model });

  const engine = await import('./annex-export-engine.js');
  let doc;
  let members = null;
  // The OSCAL format emits a BUNDLE (catalog + component-definition +
  // assessment-results + optional POA&M), not a single component-definition. The
  // 'oscal-split' format delivers the SAME members as separate native files (ZIP); the
  // bundle doc is still built so applicability / integrity inspection stays identical to 'oscal'.
  if (fmt === 'oscal') doc = engine.buildOscalBundle(model, meta);
  else if (fmt === 'oscal-split') {
    doc = engine.buildOscalBundle(model, meta);
    members = engine.buildOscalMemberDocuments(model, meta);
  } else if (fmt === 'operator-dossier') doc = engine.buildDeployerDossier(model, meta);
  else doc = engine.buildAnnexIvDocument(model, meta);

  // When the requested type does not fit the classification / role, prepare a
  // compact non-applicability record. The dialog surfaces the confirmation and, on
  // proceed, exports THIS stub instead of the full (misleading) scaffold. null when
  // the type fits (then the full document is exported unchanged). OSCAL formats carry no
  // integrity block, so this is always null for them - they export directly.
  const stub = engine.buildNonApplicabilityStub(fmt, model, meta, doc);

  return { doc, fmt, now, stub, members };
}

/**
 * Serialize an already-built document as a JSON blob, download it, and toast success.
 * The only impure step after buildAnnexExportDoc; kept separate so the dialog can
 * interpose the applicability confirmation between build and download.
 *
 * When a non-applicability `stub` is attached (the requested type does not fit the
 * classification / role), THAT record is exported instead of the full scaffold, under a
 * distinct filename + toast, so a confirmed export of an inapplicable type never ships a
 * misleading full document.
 *
 * For the 'oscal-split' format on the happy path, the artifact is instead a ZIP of the
 * native OSCAL member documents (one directly-schema-validatable file each). A stub still
 * downloads as a single JSON record for every format - there is no member set to split.
 *
 * @param {{ doc:object, fmt:string, now:Date, stub?:(object|null), members?:(Array|null) }} built
 * @returns {{ ok:true, filename:string }}
 */
export function downloadAnnexExportDoc({ doc, fmt, now, stub = null, members = null }) {
  if (!stub && fmt === 'oscal-split') {
    return downloadOscalSplitZip(members, now);
  }
  const artifact = stub || doc;
  const base = annexFileLabel(fmt, Boolean(stub));
  const blob = jsonBlob(artifact);
  const filename = buildFilename(base, 'json', { now });
  downloadBlob(blob, filename);
  safeToast(
    t(stub ? 'export.annex.toast.stubDone' : TOAST_KEY[fmt] || TOAST_KEY['annex-iv']),
    'success',
  );
  return { ok: true, filename };
}

/**
 * Pack the native OSCAL member documents into one STORED ZIP and download it. Each
 * entry is a standalone OSCAL 1.1.3 document (catalog / component-definition /
 * assessment-results / optional POA&M) that validates directly against its NIST model,
 * with no envelope to strip first. Deterministic: the DOS timestamp is pinned to `now`, so
 * an identical (model, meta, now) yields a byte-identical archive.
 *
 * @param {Array<{ model:string, doc:object }>} members from buildOscalMemberDocuments
 * @param {Date} now
 * @returns {{ ok:true, filename:string }}
 */
function downloadOscalSplitZip(members, now) {
  const list = Array.isArray(members) ? members : [];
  const entries = list.map((m) => ({
    path: OSCAL_SPLIT_FILENAME[m.model] || `${m.model}.oscal.json`,
    data: JSON.stringify(m.doc, null, 2),
  }));
  const zipBytes = zipStored(entries, { now });
  const blob = new Blob([zipBytes], { type: OSCAL_ZIP_MIME });
  const filename = buildFilename(annexFileLabel('oscal-split'), 'zip', { now });
  downloadBlob(blob, filename);
  safeToast(t(TOAST_KEY['oscal-split']), 'success');
  return { ok: true, filename };
}

/**
 * Run an Annex IV / OSCAL / deployer-dossier export end-to-end (build + download).
 * This is the window-seam entry point; it does NOT interpose the interactive
 * applicability confirmation (that lives in the export dialog, which builds and
 * inspects the document itself). The built artifact embeds its own integrity verdict
 * either way.
 *
 * @param {{ format?: 'annex-iv'|'oscal'|'oscal-split'|'operator-dossier' }} [opts]
 * @returns {Promise<{ ok:boolean, filename?:string, errors?:string[] }>}
 */
export async function runAnnexExport({ format } = {}) {
  try {
    return downloadAnnexExportDoc(await buildAnnexExportDoc({ format }));
  } catch (err) {
    console.error('[RKF] Annex/OSCAL export failed:', err);
    safeToast(t('export.annex.toast.failed'), 'error');
    return { ok: false, errors: [String(err?.message || err)] };
  }
}

/**
 * Derive per-format applicability for the export picker from the LIVE assessment, so
 * the dialog can annotate formats that do not fit the current classification / role
 * before the user exports. Builds the model once and returns the pure
 * formatApplicability map. Never throws on a normal read; degrades to "all apply".
 *
 * @returns {Promise<{ [format:string]: { applies:boolean, finding:(object|null) } }>}
 */
export async function previewAnnexFormats() {
  try {
    await flushExportState('annex-export');
    const lang = exportLang();
    const model = buildAiActModel({ lang });
    const facts = {
      riskClass: typeof model?.riskClass === 'string' ? model.riskClass.trim() : '',
      highRisk: model?.highRisk === true,
      prohibited: model?.prohibited === true,
      entityType: typeof model?.entityType === 'string' ? model.entityType.trim() : '',
    };
    const { formatApplicability } = await import('./annex-consistency.js');
    return formatApplicability(facts);
  } catch (err) {
    console.error('[RKF] Annex export preview failed:', err);
    return {
      'annex-iv': { applies: true, finding: null },
      oscal: { applies: true, finding: null },
      'oscal-split': { applies: true, finding: null },
      'operator-dossier': { applies: true, finding: null },
    };
  }
}
