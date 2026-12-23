// Undo of one step on keyed data. Only the entries the step changed go back, and only while they
// still hold what the step wrote; everything entered since stays.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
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
