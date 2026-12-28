// Evidence for measures: who checked with which result that a measure works, where the evidence is
// kept and how long it counts. The file itself stays with the user; name and checksum are stored.
import { isCalendarDate, localToday } from './dates.js';
import {
  EVIDENCE_METHODS,
  EVIDENCE_RESULTS,
  GIVEN_UP,
  isExcluded,
  normalizeEvidence,
} from './state.js';

export const EVIDENCE_VALIDITY_MONTHS = Object.freeze([6, 12, 24]);

export const evidenceRecords = (block, measureId) => block.evidence[measureId] || [];
export const currentEvidence = (block, measureId) => evidenceRecords(block, measureId).at(-1) || null;

/**
 * Measures whose evidence a reported change has outdated: id → { startedAt, changedAt } of the latest
 * report that lists it. A point of a further change carries its own days; a discarded review outdates
 * nothing.
 */
export function reportedChanges(block) {
  const reports = new Map();
  for (const review of [...block.reviewHistory, block.review]) {
    if (!review || review.discardedAt) continue;
    for (const item of review.items)
      if (item.type === 'evidence' && !isExcluded(review, item)) {
        const { reportedAt, changedAt } = item.params;
        const report = reportedAt
          ? { startedAt: reportedAt, changedAt }
          : { startedAt: review.startedAt, changedAt: review.changedAt };
        const known = reports.get(item.ref);
        if (!known || Date.parse(known.startedAt) <= Date.parse(report.startedAt))
          reports.set(item.ref, report);
      }
  }
  return reports;
}
const reportedOn = (review) => (review ? localToday(new Date(review.startedAt)) : '');

/** Since when the evidence of a measure is due for renewal, '' when it is not. */
export function renewalDue(block, measureId) {
  const e = currentEvidence(block, measureId);
  // A confirmation from before evidence records existed has no record that could carry the mark.
  return e ? e.renewSince || '' : reportedOn(reportedChanges(block).get(measureId));
}

/**
 * Earliest day of a check that can settle the present state, '' without a limit: not before the change
 * that outdated the evidence, and not before the check it replaces. The change itself may lie before
 * the day it was reported.
 */
export function earliestCheck(block, measureId) {
  const e = currentEvidence(block, measureId);
  const due = renewalDue(block, measureId);
  if (!due && e?.result !== 'ineffective') return '';
  const review = due ? reportedChanges(block).get(measureId) : null;
  return [review?.changedAt || reportedOn(review), e?.checkedAt || ''].sort().at(-1);
}

/**
 * State of a measure's evidence:
 *  'inactive'  rejected, deferred or risk accepted: nothing to prove
 *  'ineffective'  last check without effect; stays so when the measure is reopened, until a new check
 *  'pending'   not implemented yet
 *  'open'      implemented, effectiveness not checked
 *  'renew'     checked before a reported change
 *  'expired'   checked, validity over
 *  'effective' | 'partial'  result of the valid check
 * A measure confirmed as effective before evidence records existed counts as effective.
 */
export function evidenceStatus(block, measure, { today }) {
  if (GIVEN_UP.includes(measure.status)) return 'inactive';
  const e = currentEvidence(block, measure.id);
  if (e?.result === 'ineffective') return 'ineffective';
  if (!['implemented', 'verified'].includes(measure.status)) return 'pending';
  if (!e) {
    if (measure.status !== 'verified') return 'open';
    if (measure.verification?.result === 'ineffective') return 'ineffective';
    return renewalDue(block, measure.id) ? 'renew' : 'effective';
  }
  if (e.renewSince) return 'renew';
  return e.validUntil < today ? 'expired' : e.result;
}

/** Missing or wrong entries of an evidence form: [{ field, code }]. `earliest`: earliestCheck(). */
export function checkEvidence(input, { today, earliest = '' }) {
  const errors = [];
  const has = (field) => typeof input?.[field] === 'string' && input[field].trim() !== '';
  if (!EVIDENCE_RESULTS.includes(input?.result)) errors.push({ field: 'result', code: 'required' });
  if (!EVIDENCE_METHODS.includes(input?.method)) errors.push({ field: 'method', code: 'required' });
  if (!has('checkedBy')) errors.push({ field: 'checkedBy', code: 'required' });
  if (!has('reference')) errors.push({ field: 'reference', code: 'required' });
  if (!isCalendarDate(input?.checkedAt)) errors.push({ field: 'checkedAt', code: 'required' });
  else if (input.checkedAt > today) errors.push({ field: 'checkedAt', code: 'future' });
  else if (input.checkedAt < earliest) errors.push({ field: 'checkedAt', code: 'outdated' });
  if (!isCalendarDate(input?.validUntil)) errors.push({ field: 'validUntil', code: 'required' });
  else if (input.validUntil <= input.checkedAt) errors.push({ field: 'validUntil', code: 'past' });
  return errors;
}

/** `scores`: residual risk values of the linked threats, kept with a check without effect. */
export function recordEvidence(block, measureId, input, { now, scores = null }) {
  const records = evidenceRecords(block, measureId);
  const evidence = normalizeEvidence({
    ...input,
    id: `${measureId}.${records.length + 1}`,
    recordedAt: now,
    renewSince: '',
    scores: input.result === 'ineffective' ? scores : null,
  });
  if (!evidence) return block;
  return { ...block, evidence: { ...block.evidence, [measureId]: [...records, evidence] } };
}

/** Marks the current evidence of measures as made before a change. */
export function markForRenewal(block, measureIds, { today }) {
  const evidence = { ...block.evidence };
  for (const id of measureIds) {
    const records = evidence[id];
    if (!records?.length) continue;
    evidence[id] = [...records.slice(0, -1), { ...records.at(-1), renewSince: today }];
  }
  return { ...block, evidence };
}

/** Takes the mark back that only discarded reports set: the evidence counts again. */
export function liftRenewal(block, measureIds) {
  const due = reportedChanges(block);
  const evidence = { ...block.evidence };
  for (const id of measureIds) {
    const last = evidence[id]?.at(-1);
    if (!last?.renewSince || due.has(id)) continue;
    const { renewSince: _, ...record } = last;
    evidence[id] = [...evidence[id].slice(0, -1), record];
  }
  return { ...block, evidence };
}

/**
 * Threats whose lower residual risk still rests on a measure checked as ineffective: the measure is
 * in use or reopened, or it was given up and no other linked measure is in place. A residual risk that
 * was raised since the failed check rests on the other measures, if one is in place.
 */
export function unsupportedReductions(block, facts) {
  const states = facts.measures.map((m) => ({
    keys: m.threatKeys,
    status: evidenceStatus(block, m, facts),
    failed: currentEvidence(block, m.id)?.result === 'ineffective',
    scores: currentEvidence(block, m.id)?.scores,
  }));
  const residual = new Map(facts.threats.map((th) => [th.key, th.residual.score]));
  const inPlace = new Set(
    states
      .filter((x) => ['open', 'renew', 'expired', 'partial', 'effective'].includes(x.status))
      .flatMap((x) => x.keys),
  );
  const bad = new Set(
    states.flatMap((x) => {
      if (x.status === 'ineffective')
        // A threat that was linked after the check has no value from then: its rating never rested on it.
        return x.keys.filter(
          (k) => !inPlace.has(k) || !x.scores || residual.get(k) <= x.scores[k],
        );
      return x.failed ? x.keys.filter((k) => !inPlace.has(k)) : [];
    }),
  );
  return facts.threats.filter(
    (th) =>
      bad.has(th.key) &&
      th.relevant === true &&
      th.inherent.status === 'assessed' &&
      th.residual.status === 'assessed' &&
      th.residual.score < th.inherent.score,
  );
}
