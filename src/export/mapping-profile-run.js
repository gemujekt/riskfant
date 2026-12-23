/**
 * @file export/mapping-profile-run.js
 * @module export/mapping-profile-run
 *
 * Run path for user-definable EU AI Act MAPPING PROFILES. Given a profile, this module:
 *   1. flushes the live assessment state into the autosave snapshot,
 *   2. builds the EU AI Act mapping model (buildAiActMappingModel: the shared
 *      export model plus derived mapping fields) in the report language,
 *   3. assembles the synthetic per-export `meta.*` block the engine's
 *      meta.* source paths read (externalId/appVersion/documentVersion/brand/
 *      exportLanguage/generatedAt),
 *   4. validates the profile (collect-all; first error surfaced as a toast),
 *   5. renders strict CSV or JSON shaped by the profile, and
 *   6. downloads the resulting blob and reports success / warnings. A
 *      collection profile that yields 0 data rows is reported as a WARNING
 *      (header-only file), never as "ready".
 *
 * Every user-facing failure text is translated from the engine's TYPED issue
 * (mapping-profile-messages.js), never an English engine string.
 *
 * SECURITY / PURITY boundary: the heavy lifting (validate, resolve, transform,
 * coerce, render) lives in the PURE mapping-profile-engine.js (no DOM, no
 * Date.now, deterministic). This module is the IMPURE action-layer wrapper -
 * here a timestamp/runId is fine, the engine never sees one. The model is built
 * via the model-only `buildAiActModel` (no throw-away workbook); CSV BOM is
 * applied at this layer via `csvToBlob` (the engine emits BOM-free CSV).
 *
 * Mirrors the DOCX run shape: lazy heavy import, safe toasts, no inline styles,
 * no innerHTML. The window seam + action live in
 * steps/step5-mapping-export-actions.js.
 */

import { getCurrentLanguage, hasTranslation, t } from '../core/i18n.js';
import { buildAiActMappingModel } from './aiact-mapping-model.js';
import { buildMeasuresMappingModel } from './measures-mapping-model.js';
import {
  describeFirstMappingIssue,
  describeMappingRenderError,
} from './mapping-profile-messages.js';
import {
  validateMappingProfile,
  renderMappingProfileCsv,
  renderMappingProfileJson,
} from './mapping-profile-engine.js';
import { exportFileLabel } from './export-file-names.js';
import {
  downloadBlob,
  csvToBlob,
  buildFilename,
  flushExportState,
  resolveDocumentVersionLabel,
  safeToast,
} from './utils.js';
import { brand } from '../brand/brand-loader.js';
import { getBuildInfo } from '../core/build-info.js';

// File name and externalId prefix per module, so a
// measures-mapping export is never named/tagged as an EU AI Act artefact.
function mappingFileLabel(moduleName) {
  return moduleName === 'measures'
    ? exportFileLabel(null, 'measuresMapping')
    : exportFileLabel('aiact', 'mapping');
}
const EXTERNAL_ID_PREFIX_BY_MODULE = Object.freeze({
  euAiAct: 'rkf-aiact-',
  measures: 'rkf-measures-',
});

/** Resolve the current UI language to a supported export-language code. */
function exportLang() {
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

/**
 * Derive a stable-ish export run id WITHOUT pulling Date.now into the pure
 * engine. The engine receives the finished `meta` object; the non-determinism is
 * confined to this action layer. Reuses buildFilename's identifier conventions
 * (active assessment id -> GRC -> app id -> compact RUN timestamp) by extracting
 * the trailing identifier segment of a freshly built filename, so the synthetic
 * `meta.externalId` lines up with the downloaded file's traceability id.
 */
function deriveRunId(now, moduleName) {
  // buildFilename: <prefix>_<system>_<module>_<timestamp>_<identifier>.<ext>
  const probe = buildFilename(mappingFileLabel(moduleName), 'csv', { now });
  const base = probe.replace(/\.[^.]+$/, '');
  const segments = base.split('_');
  const identifier = segments.length ? segments[segments.length - 1] : '';
  return identifier || `RUN-${now.getTime()}`;
}

/**
 * Build the synthetic per-export meta block consumed by the engine's `meta.*`
 * source paths. `externalId` is the spec-mandated `rkf-aiact-<runId>` /
 * `rkf-measures-<runId>` form (per module).
 *
 * @param {{ now: Date, lang: 'de'|'en', moduleName: string }} ctx
 * @returns {{ externalId:string, appVersion:string, documentVersion:string, brand:string, exportLanguage:string, generatedAt:string }}
 */
export function buildExportMeta({ now, lang, moduleName }) {
  const runId = deriveRunId(now, moduleName);
  const prefix = EXTERNAL_ID_PREFIX_BY_MODULE[moduleName] || EXTERNAL_ID_PREFIX_BY_MODULE.euAiAct;
  // documentVersion is resolved from the visible version surfaces
  // (resolveDocumentVersionLabel reads them when given an empty source); this
  // keeps the run module dependency-free and never blocks on snapshot reads.
  return {
    externalId: `${prefix}${runId}`,
    appVersion: resolveAppVersion(),
    documentVersion: resolveDocumentVersionLabel({}, ''),
    brand: brand?.meta?.id || brand?.meta?.appName || '',
    exportLanguage: lang,
    generatedAt: now.toISOString(),
  };
}

/**
 * Product app version for the meta block - the single build-info source
 * (core/build-info.js), not a `<meta name="application-version">` lookup
 * (index.html has no such tag).
 */
function resolveAppVersion() {
  return getBuildInfo().version;
}

/** Build the CSV blob honouring the profile's BOM setting. */
function csvBlob(profile, csv) {
  if (profile.csv?.bom) return csvToBlob(csv);
  return new Blob([csv], { type: 'text/csv;charset=utf-8' });
}

/** Build the JSON blob honouring the profile's pretty-print setting. */
function jsonBlob(profile, json) {
  const text = profile.json?.pretty ? JSON.stringify(json, null, 2) : JSON.stringify(json);
  return new Blob([text], { type: 'application/json;charset=utf-8' });
}

/** Surface render warnings as a single info toast (never an error). */
function reportWarnings(warnings) {
  if (Array.isArray(warnings) && warnings.length) {
    safeToast(t('export.mapping.toast.runWarnings', { n: warnings.length }), 'info');
  }
}

/**
 * Run a mapping-profile export end-to-end.
 *
 * @param {object} profile A mapping profile (raw or normalized; re-validated here).
 * @returns {Promise<{ ok:boolean, errors?:string[], code?:string, message?:string,
 *   warnings?:string[], filename?:string, rowCount?:number, rowSource?:string, empty?:boolean }>}
 *   `message` is the localized failure text shown to the user.
 */
export async function runMappingProfileExport(profile) {
  // 1. Fresh state barrier (best-effort; mirrors every other exporter).
  await flushExportState('mapping-profile');

  // 2. Validate FIRST so a bad profile never reaches the model build. Collect-all
  //    errors; surface the first as a toast and stop.
  const verdict = validateMappingProfile(profile);
  if (!verdict.ok) {
    const message = describeFirstMappingIssue(verdict, t('export.mapping.toast.invalid'));
    safeToast(message, 'error');
    return {
      ok: false,
      errors: verdict.errors || [],
      code: verdict.issues?.[0]?.code || '',
      message,
    };
  }
  const normalized = verdict.normalized;

  // 3. Build the module-appropriate model (euAiAct or measures) + the
  //    synthetic meta in the report language.
  const lang = exportLang();
  const now = new Date();
  let model;
  let meta;
  try {
    model =
      normalized.module === 'measures'
        ? buildMeasuresMappingModel({ lang, nowMs: now.getTime() })
        : buildAiActMappingModel({ lang });
    meta = buildExportMeta({ now, lang, moduleName: normalized.module });
  } catch (err) {
    console.error('[RKF] Mapping export model build failed:', err);
    const message = t('export.mapping.toast.runFailed');
    safeToast(message, 'error');
    return { ok: false, errors: [String(err?.message || err)], code: 'modelBuildFailed', message };
  }

  // 4. Render strictly (strict:true -> required/enum violations throw rather than
  //    silently dropping rows). Engine stays pure; we own the I/O below.
  try {
    let blob;
    let ext;
    let out;
    if (normalized.targetKind === 'csv') {
      out = renderMappingProfileCsv(normalized, model, meta, { strict: true });
      blob = csvBlob(normalized, out.csv);
      ext = 'csv';
    } else {
      out = renderMappingProfileJson(normalized, model, meta, { strict: true });
      blob = jsonBlob(normalized, out.json);
      ext = 'json';
    }
    const warnings = out.warnings || [];
    // A collection profile (one row per obligation/measure/...) without a
    // single data row is a header-only file: deliver it, but say so.
    const empty = out.rowSource !== 'single' && out.rowCount === 0;

    // 5. Download + report.
    const filename = buildFilename(mappingFileLabel(normalized.module), ext, { now });
    downloadBlob(blob, filename);
    if (empty) {
      const granKey = `export.mapping.granularity.${out.rowSource}`;
      safeToast(
        t('export.mapping.toast.ranEmpty', {
          granularity: hasTranslation(granKey) ? t(granKey) : out.rowSource,
        }),
        'warning',
      );
    } else {
      safeToast(t('export.mapping.toast.ran', { rows: out.rowCount }), 'success');
    }
    reportWarnings(warnings);
    return {
      ok: true,
      warnings,
      filename,
      rowCount: out.rowCount,
      rowSource: out.rowSource,
      empty,
    };
  } catch (err) {
    console.error('[RKF] Mapping export render failed:', err);
    const fallback = t('export.mapping.toast.runFailed');
    const message = describeMappingRenderError(normalized, err, fallback);
    // An unrecognized render error already reads as a complete sentence
    // ("The mapping export failed; no file was created ..."): show it as is
    // instead of nesting it into "Mapping export aborted: ...".
    safeToast(
      message === fallback ? fallback : t('export.mapping.toast.runAborted', { reason: message }),
      'error',
    );
    return {
      ok: false,
      errors: [String(err?.message || err)],
      code: err?.code || 'renderFailed',
      message,
    };
  }
}
