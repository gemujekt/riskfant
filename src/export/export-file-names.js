/**
 * @file export/export-file-names.js
 *
 * Single source of the module segment of export file names.
 * Every exporter of both interfaces names its file
 * `<Modul>-<Art>` in the export language, e.g.
 *
 *   DE  KI-Risiko-Check-Bericht, EU-KI-VO-Check-Arbeitsmappe, DSGVO-Check-Tabelle
 *   EN  AI-Risk-Check-Report,   EU-AI-Act-Check-Workbook,   GDPR-Check-Table
 *
 * and passes it to buildFilename() (export/utils.js), which adds the prefix,
 * system name, timestamp and Assessment-ID, so every file of an assessment
 * follows one naming scheme in one language.
 *
 * Integration and backup formats (Anhang IV/OSCAL, Nachweispaket,
 * Assessment-Paket, Vollsicherung) follow the same scheme; files that belong
 * to the whole portfolio rather than one system are named by
 * buildPortfolioFilename() (export/utils.js). Working file, vault and
 * private key are named by workingFileName() (core/project-filename.js)
 * in the interface language. Reading recognizes every file by its content or
 * extension, never by its name, so renamed files stay importable.
 */
import { EXPORT_FILENAME_WORDS } from '../i18n/export-filenames.js';
import { getCurrentLanguage } from '../core/i18n.js';

export const EXPORT_FILE_MODULES = Object.freeze(['threat', 'aiact', 'gdpr']);
export const EXPORT_FILE_KINDS = Object.freeze([
  'report',
  'comparisonReport',
  'workbook',
  'comparisonWorkbook',
  'table',
  'publicTable',
  'riskMatrix',
  'decisionPath',
  'statusFile',
  'statusFileShareable',
  'projectFile',
  'emergencyProjectFile',
  'combinedReport',
  'measuresRegister',
  'fullExport',
  'threatCatalog',
  'threatCatalogShareable',
  'savedVersion',
  'evidencePackage',
  'annexIv',
  'oscalBundle',
  'oscalFiles',
  'operatorDossier',
  'notApplicable',
  'mapping',
  'measuresMapping',
  'mappingProfile',
  'assessmentPackage',
  'assessmentVault',
  'assessmentVaultKey',
  'portfolioProject',
  'fullBackup',
  'rawBackup',
]);

// Module aliases used by the exporters (docx section ids, module keys).
const MODULE_ALIASES = Object.freeze({
  threat: 'threat',
  threatAnalysis: 'threat',
  analysis: 'threat',
  aiact: 'aiact',
  euAiAct: 'aiact',
  gdpr: 'gdpr',
  dsgvo: 'gdpr',
});

/** Export language: explicit locale ("de", "en", "de-DE") or the interface language. */
export function exportFileLanguage(locale) {
  let raw = String(locale || '')
    .slice(0, 2)
    .toLowerCase();
  if (!raw) {
    try {
      raw = String(getCurrentLanguage() || '')
        .slice(0, 2)
        .toLowerCase();
    } catch {
      raw = '';
    }
  }
  return raw === 'en' ? 'en' : 'de';
}

function word(key, lang) {
  return EXPORT_FILENAME_WORDS[lang]?.[key] || EXPORT_FILENAME_WORDS.de[key] || '';
}

/**
 * Module segment of an export file name.
 *
 * @param {string|null} module  'threat' | 'aiact' | 'gdpr' (aliases accepted) or null for
 *                              cross-module files (project file, combined report)
 * @param {string} kind         one of EXPORT_FILE_KINDS
 * @param {string} [locale]     export language; default: interface language
 * @returns {string} e.g. "DSGVO-Check-Bericht"
 */
export function exportFileLabel(module, kind, locale) {
  if (!EXPORT_FILE_KINDS.includes(kind)) {
    throw new Error(`Unknown export file kind: ${kind}`);
  }
  const lang = exportFileLanguage(locale);
  const moduleId = module ? MODULE_ALIASES[module] : null;
  if (module && !moduleId) throw new Error(`Unknown export file module: ${module}`);
  const parts = [moduleId ? word(`module.${moduleId}`, lang) : '', word(`kind.${kind}`, lang)];
  return parts.filter(Boolean).join('-');
}

/** Part of an export that is written to several files, e.g. "Teil-1-von-3". */
export function exportFilePart(n, total, locale) {
  return word('part', exportFileLanguage(locale)).replace('{n}', n).replace('{total}', total);
}

/** File-name stand-in for an assessment without a system name ("Neues-Assessment"). */
export function unnamedSystemFileSegment(locale) {
  return word('system.unnamed', exportFileLanguage(locale));
}
