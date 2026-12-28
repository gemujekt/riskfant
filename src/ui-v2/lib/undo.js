// Undo of one step. Only what the step changed goes back, and only while it still holds what the step
// wrote; everything entered since stays.
import { store } from './store.js';

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/**
 * @param {object} current state now, by key
 * @param {object} before state before the step
 * @param {object} after state right after the step
 * @returns {{ next: object, complete: boolean }} complete: false when an entry was changed since
 */
export function revertEntries(current, before, after) {
  const next = { ...(current || {}) };
  let complete = true;
  for (const key of new Set([...Object.keys(before || {}), ...Object.keys(after || {})])) {
    if (same(before?.[key], after?.[key])) continue;
    if (!same(next[key], after?.[key])) complete = false;
    else if (before && has(before, key)) next[key] = clone(before[key]);
    else delete next[key];
  }
  return { next, complete };
}

/** The same for a list of items with ids; the order of the current list stays. */
export function revertItems(current, before, after) {
  const byId = (list) => Object.fromEntries((list || []).map((item) => [item.id, item]));
  const { next, complete } = revertEntries(byId(current), byId(before), byId(after));
  const kept = (current || []).filter((item) => next[item.id]).map((item) => next[item.id]);
  const known = new Set(kept.map((item) => item.id));
  const back = (before || []).filter((item) => next[item.id] && !known.has(item.id));
  return { next: [...kept, ...back.map(clone)], complete };
}

/** The same for a log that only grows: the entries the step added go away, later ones stay. */
export function revertAdded(current, before, after) {
  const known = new Set((before || []).map((entry) => JSON.stringify(entry)));
  const added = new Set(
    (after || []).map((entry) => JSON.stringify(entry)).filter((entry) => !known.has(entry)),
  );
  const next = (current || []).filter((entry) => !added.has(JSON.stringify(entry)));
  return { next, complete: (current || []).length - next.length === added.size };
}

/** The same for a value without parts: it goes back as a whole or stays. */
export function revertValue(current, before, after) {
  const complete = same(current, after);
  return { next: complete ? before : current, complete };
}

/**
 * Undo of one step on the open assessment. Called before the step with the paths the step may write
 * and the function that takes each one back; the returned function is called right after the step and
 * gives the undo. The undo returns false when something had to stay.
 *
 * whole: the parts belong together (an own threat and its entry in the log). When one of them was
 * changed since, nothing goes back.
 */
export function recordStep(parts, { whole = false } = {}) {
  const { activeId } = store;
  const paths = Object.keys(parts);
  const read = () => paths.map((path) => clone(store.get(path) ?? null));
  const before = read();
  return () => {
    const after = read();
    return () => {
      // The message with the button can outlive a switch to another assessment.
      if (store.activeId !== activeId) return false;
      const now = read();
      const changes = paths
        .map((path, i) => ({ path, i }))
        .filter(({ i }) => !same(before[i], after[i]))
        .map(({ path, i }) => ({ path, ...parts[path](now[i], before[i], after[i]) }));
      const complete = changes.every((change) => change.complete);
      if (whole && !complete) return false;
      for (const { path, next } of changes) store.set(path, next, { silent: true });
      store.emit({ type: 'doc', path: paths[0] });
      return complete;
    };
  };
}
