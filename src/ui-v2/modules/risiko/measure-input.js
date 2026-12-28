// Input about measures that is typed but not saved: the new measure, and per measure the edited fields,
// the status change, the comment and the ticket number, plus the own measure at a threat. It is kept per
// assessment for as long as the page is open, apart from the view and from the document. Drawing a view
// again, another selection, view or assessment never drops it; saving writes it, "Cancel" discards it.
import { store } from '../../lib/store.js';
import { readThreatEntry } from '../../../data/threats/state-shape.js';

const byAssessment = new Map();
let openId = null;
store.subscribe((e) => {
  if (e.type !== 'dataset') return;
  // Same assessment, other content (import, restore, reset): the input belonged to the content before.
  if (store.activeId === openId) byAssessment.delete(openId);
  openId = store.activeId;
});

/** Input of the open assessment: { form, measures: { [id]: draft }, own: { [threat key]: text } } */
export function measureInput() {
  openId = store.activeId;
  if (!byAssessment.has(openId)) byAssessment.set(openId, { form: null, measures: {}, own: {} });
  return byAssessment.get(openId);
}

/**
 * Draft of one measure. edit: null while the form is closed, otherwise the changed fields only;
 * status: null or { to, errors }, with the fields of the status form in statusFields.
 */
export function draftOf(id) {
  const { measures } = measureInput();
  return (measures[id] ??= { edit: null, status: null, statusFields: {}, comment: '', ticket: null });
}

/** Note a field of the edit form; back at the shown value it counts as unchanged. */
export function editField(draft, key, value, shown) {
  if (value === shown) delete draft.edit[key];
  else draft.edit[key] = value;
}

const filled = (fields) => Object.values(fields || {}).some((v) => String(v ?? '').trim());
export const hasFormInput = ({ form } = measureInput()) => filled(form);
export const hasEditInput = (draft) => Object.keys(draft.edit || {}).length > 0;
export const hasStatusInput = (draft) => Boolean(draft.status) && filled(draft.statusFields);
export const hasDraftInput = (draft) =>
  Boolean(draft) &&
  (hasEditInput(draft) ||
    hasStatusInput(draft) ||
    Boolean(draft.comment.trim()) ||
    draft.ticket !== null);

/** Whether input about measures would be lost when the page closes, in any assessment. */
export function hasUnsavedMeasureInput() {
  return store.assessments().some(({ id, doc }) => {
    const input = byAssessment.get(id);
    if (!input) return false;
    // A measure or a relevant threat that is gone has no field left that could show its input.
    const known = new Set((doc?.measures?.items || []).map((m) => m.id));
    return (
      hasFormInput(input) ||
      Object.entries(input.measures).some(([mid, draft]) => known.has(mid) && hasDraftInput(draft)) ||
      Object.entries(input.own).some(
        ([key, text]) =>
          text.trim() && readThreatEntry(doc?.assessments || {}, key)?.relevant === true,
      )
    );
  });
}

/** Another catalogue: own measures typed at its threats were meant for the former ones. */
export const dropThreatInput = () => {
  measureInput().own = {};
};

/** Drop all of it, after the user confirmed an action that reloads the page. */
export const discardMeasureInput = () => byAssessment.clear();
