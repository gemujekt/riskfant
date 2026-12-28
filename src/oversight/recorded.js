// What an assessment records about its release and review, read from the stored block alone. The portfolio
// shows it for assessments that are not open: the state of their checks is not computed there, so this
// says what was recorded and when it is due, never that a release still matches the assessment.
import { addDays, isCalendarDate } from './dates.js';
import { currentEvidence } from './evidence.js';
import { reviewProgress, reviewRunning } from './review.js';
import { normalizeOversight } from './state.js';

/**
 * @param {object} raw oversight block of a document
 * @param {string} today
 * @returns {{ release: { type, decidedAt, dueOn, due } | null, review: { open } | null }} dueOn: '' for a
 *   refusal; the first of the review date and the ends of the decisions and evidence the release rests on
 */
export function recordedState(raw, today) {
  const block = normalizeOversight(raw);
  const r = block.release;
  const ends = [];
  if (r && r.type !== 'refused') {
    ends.push(r.nextReview);
    for (const { decision } of r.basis.decisions)
      if (decision?.validUntil) ends.push(addDays(decision.validUntil, 1));
    // Without conditions a release rests on the evidence that was in place.
    if (r.type === 'released')
      for (const id of r.basis.evidence) {
        const until = currentEvidence(block, id)?.validUntil;
        if (isCalendarDate(until)) ends.push(addDays(until, 1));
      }
  }
  const dueOn = ends.sort()[0] || '';
  return {
    release: r
      ? { type: r.type, decidedAt: r.decidedAt, dueOn, due: dueOn !== '' && dueOn <= today }
      : null,
    review: reviewRunning(block) ? { open: reviewProgress(block.review).open } : null,
  };
}
