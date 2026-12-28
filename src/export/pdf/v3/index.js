/**
 * @file export/pdf/v3/index.js
 * PDF reports for both interfaces.
 * src/export/pdf-report.js selects this module at one place and loads it on
 * first use. The data models of the report-*-v2.js modules are the source of
 * these reports; their renderers are not an export path.
 *
 * Module family:
 *   layout.js    document set-up, six type sizes, navigation, metadata
 *   shared.js    tokens and the one implementation of all recurring elements
 *   forms.js     fillable fields of the approval page (jsPDF internals here)
 *   measures.js  measure register of all three reports
 *   analysis.js  threat analysis incl. version comparison
 *   aiact.js     EU AI Act report
 *   gdpr.js      GDPR/DPIA report
 * Data models are the V2 ones (imported, not copied).
 */
export { generateAnalysisReportV3, presentAnalysisSections } from './analysis.js';
export { generateAiActReportV3, presentAiActSections } from './aiact.js';
export { generateGdprReportV3, presentGdprSections } from './gdpr.js';
