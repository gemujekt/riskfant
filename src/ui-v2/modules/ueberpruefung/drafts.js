// A change that is described but not reported yet (lib/drafts.js): kind, details and the choice of points.
import { assessmentDrafts, moveKeys } from '../../lib/drafts.js';

export const newForm = () => ({ kind: '', option: '', note: '', changedAt: '', toProfile: true, choices: {} });
/** What the user took out and added belongs to one change, so trying another kind keeps it apart. */
export const choiceOf = (form) =>
  (form.choices[`${form.kind}|${form.option}`] ||= { out: {}, added: [], reason: '' });

const isTyped = ({ note, choices }) =>
  [note, ...Object.values(choices).flatMap((choice) => Object.values(choice.out))].some((x) => x.trim());

/** The key of a point (itemKey in oversight/review-rules.js) after its threat got another number. */
const movePoint = (keyOf) => (key) => {
  const [, type, ref] = /^(assessment|relevance):(.+)$/.exec(key) || [];
  if (!type) return key;
  const to = keyOf(ref);
  return to && `${type}:${to}`;
};
function moveThreats({ form }, keyOf) {
  // An incident names its threat in the option.
  const moveChoice = (key) => {
    const [, ref] = /^incident\|(.+)$/.exec(key) || [];
    const to = ref && keyOf(ref);
    return ref ? to && `incident|${to}` : key;
  };
  form.choices = moveKeys(form.choices, moveChoice);
  for (const choice of Object.values(form.choices)) {
    choice.out = moveKeys(choice.out, movePoint(keyOf));
    choice.added = choice.added.map(keyOf).filter(Boolean);
  }
  if (form.kind === 'incident' && form.option) form.option = keyOf(form.option) || '';
}

const drafts = assessmentDrafts({
  // more: a further change is being described while a review is running
  create: () => ({ form: newForm(), more: false }),
  hasInput: ({ form }) => isTyped(form),
  moveThreats,
});

/** The change that is being described in the open assessment. */
export const changeDraft = drafts.current;
/** True while a change is described that is not reported yet, in any assessment. */
export const hasUnsavedReviewInput = drafts.unsaved;
