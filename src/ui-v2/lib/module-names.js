// Module names of the interface: one source for navigation, overview, headers, dialogs, filters
// and legal notices. German: KI-Risiko-Check, EU-KI-VO-Check, DSGVO-Check;
// English: AI Risk Check, EU AI Act Check, GDPR Check (texts v2.copy.module.* in i18n/ui-v2/copy.js).
// Code never writes a module name as a literal: A test guards that.
import { getCurrentLanguage, t, tFor } from './rkf.js';
import { exportFileLabel } from '../../export/export-file-names.js';

/** Module ids in the fixed order of navigation and lists. */
export const MODULE_IDS = Object.freeze(['threatAnalysis', 'euAiAct', 'dsgvo']);

/** Displayed name of a module in the interface language ('' for unknown ids). */
export const moduleName = (id) => (MODULE_IDS.includes(id) ? t(`v2.copy.module.${id}`) : '');

/** [id, name] pairs in the fixed order (filters and lists). */
export const moduleNamePairs = () => MODULE_IDS.map((id) => [id, moduleName(id)]);

/** Name of a module in a given language (reports and file names follow the report language). */
export const moduleNameFor = (id, lang) =>
  MODULE_IDS.includes(id) ? tFor(`v2.copy.module.${id}`, lang === 'en' ? 'en' : 'de') : '';

// Module ids of the interface to the modules of the shared export file-name scheme.
const EXPORT_FILE_MODULE = Object.freeze({
  threatAnalysis: 'threat',
  euAiAct: 'aiact',
  dsgvo: 'gdpr',
});

/**
 * File name of a module report in the report language: the shared export file-name scheme
 * (export/export-file-names.js), e.g. "EU-AI-Act-Check-Report" in English.
 */
export const moduleReportFileName = (id, lang) =>
  MODULE_IDS.includes(id)
    ? exportFileLabel(EXPORT_FILE_MODULE[id], 'report', lang === 'en' ? 'en' : 'de')
    : '';

/**
 * Introduction of the certifications in the system information: the
 * verification caveat, then the modules whose reports show the certifications
 * (all three module reports carry them).
 */
export const certIntroText = () => {
  const ids = MODULE_IDS;
  const check = t('v2.views.system.certIntroCheck');
  const modules = new Intl.ListFormat(getCurrentLanguage() === 'en' ? 'en-US' : 'de-DE', {
    type: 'conjunction',
  }).format(ids.map((id) => t('v2.views.system.certModule', { name: moduleName(id) })));
  const where = ids.length === 1 ? 'v2.views.system.certIntroOne' : 'v2.views.system.certIntroMany';
  return `${check} ${t(where, { modules })}`;
};
