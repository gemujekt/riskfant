// Reviews after a change of the system. A review is a list of points to look at again; it never changes
// a rating. What a change affects is decided by the preview (src/oversight/review-rules.js).
import { liftRenewal, markForRenewal } from './evidence.js';
import { isExcluded, normalizeReview } from './state.js';

export const reviewRunning = (block) => !!block.review && !block.review.completedAt;
const key = (item) => `${item.type}:${item.ref}`;
const evidenceRefs = (items) => items.filter((x) => x.type === 'evidence').map((x) => x.ref);
/** Points to check and points done, without the ones taken out before the start. */
export function reviewProgress(review) {
  const items = (review?.items || []).filter((x) => !isExcluded(review, x));
  const done = items.filter((x) => x.done).length;
  return { total: items.length, done, open: items.length - done };
}

/** Starts a review; a completed one moves to the history. A running one is never replaced. */
export function startReview(block, { kind, option = '', note = '', changedAt = '', items }, { now, today }) {
  if (reviewRunning(block)) return block;
  const review = normalizeReview({ id: now, kind, option, note, changedAt, startedAt: now, items });
  if (!review) return block;
  const renewed = markForRenewal(
    block,
    evidenceRefs(review.items),
    { today },
  );
  return {
    ...renewed,
    review,
    reviewHistory: block.review ? [...block.reviewHistory, block.review] : block.reviewHistory,
  };
}
/**
 * Reports a further change while a review is running: its points join the running review. A point that
 * is still open stays as it is; one that was checked or taken out before is asked again.
 */
export function extendReview(block, { kind, option = '', note = '', changedAt = '', items }, { now, today }) {
  if (!reviewRunning(block)) return block;
  const { review } = block;
  const known = new Map(review.items.map((x) => [key(x), x]));
  const own = { kind, reportedAt: now, ...(changedAt ? { changedAt } : {}) };
  for (const item of items) {
    const before = known.get(key(item));
    const open = before && !before.done;
    if (!open || item.type === 'evidence')
      known.set(key(item), { ...item, params: { ...item.params, ...own }, done: false, doneAt: '' });
  }
  const next = normalizeReview({
    ...review,
    items: [...known.values()],
    further: [...(review.further || []), { kind, option, note, changedAt, startedAt: now }],
  });
  return { ...markForRenewal(block, evidenceRefs(items), { today }), review: next };
}
/**
 * Ends a review that was started by mistake. It moves to the history with its reason, and evidence that
 * only this review had outdated counts again.
 */
export function discardReview(block, reason, { now }) {
  if (!reviewRunning(block) || !reason?.trim()) return block;
  const review = normalizeReview({ ...block.review, discardedAt: now, discardReason: reason });
  return liftRenewal(
    { ...block, review: null, reviewHistory: [...block.reviewHistory, review] },
    evidenceRefs(review.items),
  );
}
export function setReviewItem(block, index, done, { now }) {
  if (!reviewRunning(block) || !block.review.items[index]) return block;
  const items = block.review.items.map((x, i) =>
    i === index ? { ...x, done, doneAt: done ? now : '' } : x,
  );
  return { ...block, review: { ...block.review, items } };
}
/** Completes a review once every point is done. */
export function completeReview(block, { now }) {
  if (!reviewRunning(block) || reviewProgress(block.review).open) return block;
  return { ...block, review: { ...block.review, completedAt: now } };
}
