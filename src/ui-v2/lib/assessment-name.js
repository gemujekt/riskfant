import { documentProjectName, effectiveProjectName } from '../../portfolio/project-name.js';

// Displayed name of an assessment. The learning example carries the marker "Fiktives Lernbeispiel, "
// or "Fictional learning example, " in its stored name. The interface shows the plain name in heading,
// chip, menus and file names and states the marker separately. A dash instead of the comma is
// recognised as well.
const FICTIONAL_PREFIX =
  /^(?:Fiktives Lernbeispiel|Fictional learning example)(?:\s*[\u2013-]\s*|,\s*)/u;

/** True for the stored name of the fictional learning example. */
export const isFictionalDemoName = (name) => FICTIONAL_PREFIX.test(String(name || ''));

/** Name without the stored marker of the fictional learning example. */
export const displayAssessmentName = (name) => String(name || '').replace(FICTIONAL_PREFIX, '');

/**
 * Name of an assessment in lists (portfolio, switcher, dialogs): the name the document carries, as in
 * the header. A document without a name shows the name of the workspace list.
 * @param {string} listed name stored in the workspace list
 * @param {object} doc assessment document
 */
export function assessmentListName(listed, doc) {
  return effectiveProjectName(listed, documentProjectName(doc));
}
