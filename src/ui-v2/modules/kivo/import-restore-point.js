// Restore point of the EU AI Act Check: the state an imported status file replaced. It belongs to the
// open browser tab (store.kv, like the pending replay of a correction), not to the assessment, so no
// stored document and no exported file changes.
import { actions, friaSlice } from './runtime.js';

const key = (store) => `${store.activeId}:kivo-before-import`;

/** Keeps the current state of the check; one point per assessment, the latest replaces the former. */
export function keepStateBeforeImport(store, at = new Date().toISOString()) {
  store.kv.set(
    key(store),
    JSON.stringify({ at, euAiAct: store.doc.euAiAct || {}, fria: friaSlice() }),
  );
}

/** `{ at, euAiAct, fria }` or null. */
export function stateBeforeImport(store) {
  try {
    const point = JSON.parse(store.kv.get(key(store)) || 'null');
    return point?.euAiAct ? point : null;
  } catch {
    return null;
  }
}

/** Brings the kept state back unchanged and removes the point. */
export function restoreStateBeforeImport(store) {
  const point = stateBeforeImport(store);
  if (!point) return false;
  actions.restoreState(store, point);
  store.kv.del(key(store));
  return true;
}
