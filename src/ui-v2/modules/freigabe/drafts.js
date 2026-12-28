// Entries of the decision forms and of the release form that are not recorded yet (lib/drafts.js).
import { assessmentDrafts, moveKeys } from '../../lib/drafts.js';
import { readThreatEntry } from '../../../data/threats/state-shape.js';
import { isReleaseTyped, isTyped } from './rules.js';

/** The release form while it is closed. */
export const NO_RELEASE = Object.freeze({
  again: false, // deciding again although a release is recorded
  release: null, // values of the form
  releaseStart: null, // its values at the start, to tell input from what was filled in
  releaseErrors: null,
});

const drafts = assessmentDrafts({
  // decisions: per threat { values, start, errors, ratings }; ratings: { [threat key]: { score, modelId } },
  // what the entries were made for (rules.js changedRatings).
  create: () => ({ decisions: {}, ...NO_RELEASE }),
  hasInput: (draft, doc) =>
    isReleaseTyped(draft) ||
    Object.entries(draft.decisions).some(
      ([key, { values, start }]) =>
        isTyped(values, start) && readThreatEntry(doc?.assessments || {}, key)?.relevant === true,
    ),
  moveThreats(draft, keyOf) {
    draft.decisions = moveKeys(draft.decisions, keyOf);
    for (const decision of Object.values(draft.decisions)) {
      decision.ratings = moveKeys(decision.ratings, keyOf);
      decision.values.others = decision.values.others.map(keyOf).filter(Boolean);
    }
  },
});

/** Entries of the open assessment. */
export const decisionDrafts = drafts.current;
/** True while a form holds input that is not recorded, in any assessment. */
export const hasUnsavedDecisionInput = drafts.unsaved;

/** Opens the form of a decision and remembers what it was filled in with. */
export function startDecision(draft, key, values) {
  draft.decisions[key] = { values, start: { ...values }, errors: [], ratings: {} };
}
