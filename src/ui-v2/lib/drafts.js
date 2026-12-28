// Input that is typed but not saved, kept per assessment for as long as the page is open: apart from the
// view, which is drawn again, and from the document, which would store it. Another selection, view or
// assessment never drops it. It goes when it is saved or discarded, when other content replaces its
// assessment, and with a deleted assessment. Used by the measures register, the decision and release
// and the review after changes. No DOM.
import { store } from './store.js';

const kinds = [];
let openId = null;
let checking = false;

const drop = (gone) => {
  for (const { byAssessment } of kinds)
    for (const id of [...byAssessment.keys()]) if (gone(id)) byAssessment.delete(id);
};
const isListed = (id) => store.assessments().some((assessment) => assessment.id === id);

store.subscribe((e) => {
  if (e.type !== 'dataset' && e.type !== 'workspace') return;
  if (e.type === 'dataset') {
    // Same assessment, other content (import, restore, reset): the input belonged to the content before.
    if (store.activeId === openId) drop((id) => id === openId);
    openId = store.activeId;
  }
  if (checking || !kinds.some(({ byAssessment }) => [...byAssessment.keys()].some((id) => !isListed(id))))
    return;
  // An assessment whose deletion fails returns to the list, then its input is still there.
  checking = true;
  setTimeout(async () => {
    try {
      await store.confirmed();
    } finally {
      checking = false;
      drop((id) => !isListed(id));
    }
  });
});

/**
 * One kind of input. create(): the empty input of an assessment; hasInput(input, doc): whether it holds
 * something that somebody entered; moveThreats(input, keyOf): follows another catalogue, keyOf(key) is
 * the new key of a threat or null when the catalogue lacks it.
 * @returns {{ current: () => object, unsaved: () => boolean }} input of the open assessment, and whether
 *   input of any assessment would be lost when the page closes
 */
export function assessmentDrafts({ create, hasInput, moveThreats = () => {} }) {
  const byAssessment = new Map();
  kinds.push({ byAssessment, moveThreats });
  return {
    current() {
      openId = store.activeId;
      // Without an open assessment there is nothing the input could belong to.
      if (openId === null) return create();
      if (!byAssessment.has(openId)) byAssessment.set(openId, create());
      return byAssessment.get(openId);
    },
    unsaved: () =>
      store
        .assessments()
        .some(({ id, doc }) => byAssessment.has(id) && hasInput(byAssessment.get(id), doc)),
  };
}

/** The open assessment got another catalogue: input at a threat follows the threat, or goes. */
export function moveThreatDrafts(keyOf) {
  for (const { byAssessment, moveThreats } of kinds)
    if (byAssessment.has(store.activeId)) moveThreats(byAssessment.get(store.activeId), keyOf);
}
/** Entries of an object by threat key, for `moveThreats`. */
export const moveKeys = (byThreat, keyOf) =>
  Object.fromEntries(
    Object.entries(byThreat)
      .map(([key, value]) => [keyOf(key), value])
      .filter(([key]) => key),
  );
