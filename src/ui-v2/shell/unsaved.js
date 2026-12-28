// Input that only "Save" would record: it is lost when the page is left or reloaded, or when another
// content replaces the open assessment. Everything else is saved while typing (lib/release-backend.js).
import { isWorkingWindowHandoffActive } from '../../core/working-window-handoff.js';
import { hasUnsavedDecisionInput } from '../modules/freigabe/index.js';
import { hasUnsavedMeasureInput } from '../modules/risiko/measure-input.js';
import { hasUnsavedReviewInput } from '../modules/ueberpruefung/view.js';

export const hasUnsavedInput = () =>
  hasUnsavedMeasureInput() || hasUnsavedDecisionInput() || hasUnsavedReviewInput();

let allowed = false;
/** For a reload the user has just confirmed: the browser does not ask a second time. */
export function leaveWithoutQuestion() {
  allowed = true;
}

/** The browser asks before the page is left while a form holds input. */
export function guardUnsavedInput() {
  window.addEventListener('beforeunload', (event) => {
    if (allowed || isWorkingWindowHandoffActive() || !hasUnsavedInput()) return;
    event.preventDefault();
    event.returnValue = true;
  });
}
