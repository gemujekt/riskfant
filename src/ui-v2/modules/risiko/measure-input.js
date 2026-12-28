// Input about measures that is typed but not saved (lib/drafts.js): the new measure, and per measure the
// edited fields, the status change, the check of its effectiveness, the comment and the ticket number,
// plus the own measure at a threat. Saving writes it, "Cancel" discards it.
import { assessmentDrafts, moveKeys } from '../../lib/drafts.js';
import { readThreatEntry } from '../../../data/threats/state-shape.js';
import { canBeChecked } from '../nachweise/rules.js';

const drafts = assessmentDrafts({
  create: () => ({ form: null, measures: {}, own: {} }),
  hasInput(input, doc) {
    // A measure or a relevant threat that is gone has no field left that could show its input.
    const known = new Map((doc?.measures?.items || []).map((m) => [m.id, m]));
    return (
      hasFormInput(input) ||
      Object.entries(input.measures).some(
        ([id, draft]) => known.has(id) && hasDraftInput(draft, known.get(id)),
      ) ||
      Object.entries(input.own).some(
        ([key, text]) =>
          text.trim() && readThreatEntry(doc?.assessments || {}, key)?.relevant === true,
      )
    );
  },
  // The own measure typed at a threat, and the threats a new measure is linked to.
  moveThreats(input, keyOf) {
    input.own = moveKeys(input.own, keyOf);
    if (input.form?.threats) input.form.threats = input.form.threats.map(keyOf).filter(Boolean);
  },
});

/** Input of the open assessment: { form, measures: { [id]: draft }, own: { [threat key]: text } } */
export const measureInput = drafts.current;
/** Whether input about measures would be lost when the page closes, in any assessment. */
export const hasUnsavedMeasureInput = drafts.unsaved;

/**
 * Draft of one measure. edit: null while the form is closed, otherwise the changed fields only;
 * status: null or { to, errors }, with the fields of the status form in statusFields; check: null or
 * the form of a check of its effectiveness (newForm in modules/nachweise/rules.js).
 */
export function draftOf(id) {
  const { measures } = measureInput();
  return (measures[id] ??= {
    edit: null,
    status: null,
    statusFields: {},
    check: null,
    comment: '',
    ticket: null,
  });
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
/** A check counts while its form shows: a rejected measure keeps the entries, but has no field for them. */
export const hasDraftInput = (draft, measure) =>
  Boolean(draft) &&
  (hasEditInput(draft) ||
    hasStatusInput(draft) ||
    Boolean(draft.check?.touched && canBeChecked(measure)) ||
    Boolean(draft.comment.trim()) ||
    draft.ticket !== null);
