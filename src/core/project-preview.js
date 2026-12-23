/**
 * @file core/project-preview.js
 *
 * DOM-free summary of a prepared project-file import, shared by the import
 * preview of the current and the new interface. Before,
 * each interface counted on its own: planned items per threat plus the
 * measure register, so a file with 37 measures previewed "74"; module names
 * ("Kernassessment, EU AI Act, DSGVO") differed from the navigation; risk
 * model and notices showed internal ids and English diagnostics.
 *
 * Texts come from the caller's translator `tr(key, params)` (keys
 * projectFile.*), so both interfaces show the same words.
 */
import { detectRkfProjectModules } from './project-file.js';

const asObject = (value) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};
const asArray = (value) => (Array.isArray(value) ? value : []);

/** Module keys in navigation order with their label keys (KI-Risiko-Check, EU-KI-VO-Check, DSGVO-Check). */
export const PROJECT_PREVIEW_MODULES = Object.freeze([
  Object.freeze({ id: 'threatAnalysis', labelKey: 'projectFile.module.core' }),
  Object.freeze({ id: 'euAiAct', labelKey: 'projectFile.module.euAiAct' }),
  Object.freeze({ id: 'dsgvo', labelKey: 'projectFile.module.gdpr' }),
]);

/**
 * Number of measures the import brings: the measure register (measures.items; otherwise
 * trackedMitigations, one entry per measure), the list the register shows after the
 * import. Planned items are the per-threat links of those measures; they are counted only for a
 * file without a register.
 */
export function projectFileMeasureCount(file) {
  const value = asObject(file);
  const register = asArray(asObject(value.measures).items).length;
  if (register) return register;
  const tracked = asArray(value.trackedMitigations).length;
  if (tracked) return tracked;
  return Object.values(asObject(value.assessments)).reduce(
    (total, entry) => total + asArray(asObject(entry).plannedItems).length,
    0,
  );
}

/** Module ids with content, in navigation order. */
export function projectFileModules(file) {
  const detected = detectRkfProjectModules(asObject(file));
  return PROJECT_PREVIEW_MODULES.filter((m) => detected[m.id]).map((m) => m.id);
}

/** Human-readable risk model ("Standardmodell, Version 1.0"), never the internal model id. */
export function projectFileRiskModelLabel(file, tr, activeRiskModelId) {
  const riskModel = asObject(asObject(file).riskModel);
  const version = String(riskModel.version || riskModel.schemaVersion || '').trim();
  if (!riskModel.id) return '';
  const isDefault = !activeRiskModelId || riskModel.id === activeRiskModelId;
  return tr(isDefault ? 'projectFile.riskModel.default' : 'projectFile.riskModel.custom', {
    version,
  });
}

/** Notices of the compatibility check in the interface language (codes from checkRkfProjectCompatibility). */
export function projectFileNotices(prepared, tr) {
  const compatibility = asObject(asObject(prepared).compatibility);
  const seen = new Set();
  const out = [];
  for (const notice of asArray(compatibility.notices)) {
    const code = String(notice?.code || '');
    if (!code || seen.has(code)) continue;
    seen.add(code);
    out.push(tr(`projectFile.notice.${code}`, asObject(notice.params)));
  }
  return out;
}

/**
 * Summary rows of a prepared import.
 *
 * @param {object} prepared   result of prepareRkfProjectImport()
 * @param {{tr: Function, formatDate?: Function, activeRiskModelId?: string}} options
 * @returns {{projectName, exportedAt, appVersion, projectVersion, catalogVersion, riskModel,
 *   assessmentCount, measureCount, modules: string[], containedModules, status, notices: string[]}}
 */
export function projectFileImportSummary(prepared, { tr, formatDate, activeRiskModelId } = {}) {
  const file = asObject(asObject(prepared).file);
  const payload = asObject(asObject(prepared).restorePayload);
  const modules = projectFileModules(file);
  const labelOf = (id) => tr(PROJECT_PREVIEW_MODULES.find((m) => m.id === id).labelKey, {});
  const status =
    asObject(asObject(prepared).compatibility).status || asObject(prepared).status || 'compatible';
  return {
    projectName:
      asObject(payload.system).name ||
      asObject(payload.project).name ||
      asObject(file.system).name ||
      asObject(file.project).name ||
      '',
    exportedAt: file.exportedAt && formatDate ? formatDate(file.exportedAt) : file.exportedAt || '',
    appVersion: file.appVersion || '',
    projectVersion: file.projectVersion || '',
    catalogVersion: asObject(file.catalog).version || '',
    riskModel: projectFileRiskModelLabel(file, tr, activeRiskModelId),
    assessmentCount: String(Object.keys(asObject(payload.assessments || file.assessments)).length),
    measureCount: String(projectFileMeasureCount(file)),
    modules,
    containedModules: modules.map(labelOf).join(', '),
    status,
    notices: projectFileNotices(prepared, tr),
  };
}
