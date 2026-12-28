/**
 * @file Optional additions to the GDPR PDF report, handed over by the ui-v2 interface.
 * @module src/export/pdf/gdpr-report-v2-extras
 *
 * DOM-free hand-over: the ui-v2 export card sets the already localized content right before it
 * calls the export entry point; the generator takes it once. Without a hand-over (the other
 * interface never sets one) the report contains none of these sections.
 *
 * Shape (all strings already in the report language):
 * {
 *   noAnswers?: boolean,            // no answer yet: the report states no verdict
 *   obligations?: { title, intro?, roleLine, blocks: [{ title, article, state, reqs: [{ text, state, evidence, anchor }] }] },
 *     // state of a requirement: a GDPR_CONTROL_STATUS or 'evidence-missing' (reported without evidence)
 *   plausibility?: { title, intro, items: string[] },   // notes only, never part of the verdict
 *   crosswalk?: { title, intro, summary, rows: [{ label, aiLine, gdprLine, note }] },
 * }
 */

let pending = null;

/** Set the additions for the next GDPR PDF export (replaces a pending, unused hand-over). */
export function setGdprReportV2Extras(extras) {
  pending = extras && typeof extras === 'object' ? extras : null;
}

/** Take the additions once (the next export without a hand-over gets none). */
export function takeGdprReportV2Extras() {
  const out = pending;
  pending = null;
  return out;
}
