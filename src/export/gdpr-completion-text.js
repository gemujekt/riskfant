/**
 * @file Progress and completion of the GDPR Check, whether its risk level is provisional, and the state
 * of a requirement in words, the same in PDF, Word, Excel and CSV.
 * @module src/export/gdpr-completion-text
 *
 * A report that leaves the application has to say on its own whether the check was completed, with
 * open questions or an open DPIA check, or changed since, or whether changed rules give another risk
 * level for the same answers, which is still to be confirmed. The state follows the rule of the
 * interface (core/gdpr-completion.js).
 */
import { tFor } from '../core/i18n.js';
import { gdprCompletionChange } from '../core/gdpr-completion.js';
import { formatExportDay } from './export-text-rules.js';

const REQUIREMENT_STATE_KEYS = Object.freeze({
  fulfilled: 'pdf.v3.dp.reqDone',
  'evidence-missing': 'pdf.v3.dp.reqNoEvidence',
  'in-progress': 'pdf.v3.dp.reqInProgress',
  open: 'pdf.v3.dp.reqOpen',
  'not-applicable': 'pdf.v3.dp.reqNotApplicable',
});

/** State of a requirement in the obligations by role (GdprReportExtras in pdf/v3/gdpr.js). */
export const gdprRequirementStateLabel = (state, lang) =>
  tFor(REQUIREMENT_STATE_KEYS[state] || REQUIREMENT_STATE_KEYS.open, lang);

/** Answered and applicable questions over all sections of a score breakdown. */
export function gdprProgress(breakdown) {
  const sections = Array.isArray(breakdown?.sections) ? breakdown.sections : [];
  const sum = (key) => sections.reduce((n, s) => n + (Number(s?.[key]) || 0), 0);
  return { answered: sum('answered'), total: sum('total') };
}

/**
 * Whether the risk level can still change: a question that applies has no answer. The interface marks
 * the level by the same rule (modules/dsgvo).
 */
export function gdprRiskIsProvisional(breakdown) {
  const { answered, total } = gdprProgress(breakdown);
  return answered > 0 && answered < total;
}

/** Name of the risk level where it stands beside its value, with the note that it is provisional. */
export const gdprRiskRowLabel = (breakdown, lang) =>
  tFor(
    gdprRiskIsProvisional(breakdown) ? 'gdpr.report.riskProvisional' : 'export.docx.dsgvo.risk',
    lang,
  );

/**
 * @param {object} gdpr stored slice of the GDPR Check (finalizedAt, finalizedFingerprint, totalScore)
 * @param {Record<string, any>} answers flat stored answers
 * @param {object|null} breakdown score breakdown of these answers
 * @param {string} [levelThen] risk level at the completion where the present rules give another one
 * @returns {'open'|'done'|'withOpen'|'reviewOpen'|'changed'|'confirm'}
 */
export function gdprCompletionState(gdpr, answers, breakdown, levelThen = '') {
  if (!gdpr?.finalizedAt) return 'open';
  const { answered, total } = gdprProgress(breakdown);
  const percent = total ? Math.round((answered / total) * 100) : 0;
  if (gdprCompletionChange(gdpr, answers, percent).changed) return 'changed';
  if (levelThen) return 'confirm';
  const status = breakdown?.dpia?.status;
  // Outside the scope of the GDPR, the other questions do not apply.
  if (status === 'not-applicable') return 'done';
  if (answered < total) return 'withOpen';
  return status === 'review-required' ? 'reviewOpen' : 'done';
}

const levelLabel = (level, lang) =>
  tFor(['low', 'medium', 'high'].includes(level) ? `risk.${level}` : 'risk.notEvaluated', lang);

/**
 * Rows [label, value] on progress and completion for the document information of a report.
 * @param {{ levelThen?: string }} [extras] additions of the interface (GdprReportExtras)
 */
export function gdprCompletionRows(gdpr, answers, breakdown, lang, extras) {
  const { answered, total } = gdprProgress(breakdown);
  const levelThen = extras?.levelThen;
  const state = gdprCompletionState(gdpr, answers, breakdown, levelThen);
  return [
    [
      tFor('gdpr.report.progress', lang),
      tFor('gdpr.report.progressValue', lang, { answered, total }),
    ],
    [
      tFor('gdpr.report.completion', lang),
      tFor(`gdpr.report.completion.${state}`, lang, {
        date: formatExportDay(gdpr?.finalizedAt, lang),
        n: total - answered,
        then: levelLabel(levelThen, lang),
        now: levelLabel(breakdown?.effectiveRiskLevel, lang),
      }),
    ],
  ];
}
