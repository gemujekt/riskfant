// Decisions on residual risks. A high or critical residual risk needs a named decision with a date.
// Every decision carries the risk only until that date; afterwards the risk is open again. A decision
// belongs to the risk value it was made for: another value or another risk model reopens it.
import { addMonths, isCalendarDate } from './dates.js';
import { byRisk } from './risk-order.js';
import { DECISION_TYPES, GIVEN_UP, mapThreatKeys, normalizeDecision } from './state.js';

/** Longest validity of a decision. */
export const DECISION_MAX_MONTHS = 12;
/** Proposed validity of a new decision. */
export const DECISION_DEFAULT_MONTHS = 6;

/** Whether a threat (facts().threats) needs a decision. */
export const needsDecision = (threat) =>
  threat?.relevant === true &&
  threat.residual?.status === 'assessed' &&
  ['high', 'critical'].includes(threat.residual.level);

/**
 * State of the decision on a threat:
 *  'open' none yet, 'accept' | 'treat' | 'restrict' valid, 'expired' past its date,
 *  'superseded' made for another risk value or risk model,
 *  'abandoned' rests on a further measure that is no longer pursued.
 */
export function decisionStatus(block, threat, { today, modelId, measures = [] }) {
  const d = block.decisions[threat.key];
  if (!d) return 'open';
  if (d.score !== threat.residual?.score || (d.modelId && modelId && d.modelId !== modelId))
    return 'superseded';
  if (d.type === 'treat' && d.measureId) {
    const measure = measures.find((m) => m.id === d.measureId);
    if (!measure || GIVEN_UP.includes(measure.status)) return 'abandoned';
  }
  return d.validUntil < today ? 'expired' : d.type;
}
export const isDecided = (status) => DECISION_TYPES.includes(status);

/** Threats that need a decision, highest residual risk first, with the state of their decision. */
export function decisionList(block, facts) {
  return facts.threats
    .filter(needsDecision)
    .map((threat) => ({ threat, status: decisionStatus(block, threat, facts) }))
    .sort((a, b) => byRisk(a.threat, b.threat));
}
export function decisionProgress(block, facts) {
  const all = decisionList(block, facts);
  const open = all.filter((x) => !isDecided(x.status));
  return { total: all.length, decided: all.length - open.length, open };
}

/** Missing or wrong entries of a decision form: [{ field, code }], empty when it can be recorded. */
export function checkDecision(input, { today }) {
  const errors = [];
  const has = (field) => typeof input?.[field] === 'string' && input[field].trim() !== '';
  if (!DECISION_TYPES.includes(input?.type)) errors.push({ field: 'type', code: 'required' });
  if (!has('decidedBy')) errors.push({ field: 'decidedBy', code: 'required' });
  if (input?.type === 'treat') {
    if (!has('mitigationId') && !has('measureId'))
      errors.push({ field: 'mitigationId', code: 'required' });
  } else if (!has('reason')) errors.push({ field: 'reason', code: 'required' });
  if (!isCalendarDate(input?.validUntil)) errors.push({ field: 'validUntil', code: 'required' });
  else if (input.validUntil <= today) errors.push({ field: 'validUntil', code: 'past' });
  else if (input.validUntil > addMonths(today, DECISION_MAX_MONTHS))
    errors.push({ field: 'validUntil', code: 'tooLong' });
  return errors;
}

const ended = (block, key, endedBy, at) =>
  block.decisions[key]
    ? [...block.decisionHistory, { ...block.decisions[key], threatKey: key, endedAt: at, endedBy }]
    : block.decisionHistory;

/** Records a decision (checked before with checkDecision); an earlier one moves to the history. */
export function recordDecision(block, threat, input, { modelId, now }) {
  const decision = normalizeDecision({
    ...input,
    decidedAt: now,
    score: threat.residual.score,
    modelId,
  });
  if (!decision) return block;
  return {
    ...block,
    decisions: { ...block.decisions, [threat.key]: decision },
    decisionHistory: ended(block, threat.key, 'replaced', now),
  };
}
export function withdrawDecision(block, key, { now, endedBy = 'withdrawn' }) {
  if (!block.decisions[key]) return block;
  const { [key]: _gone, ...decisions } = block.decisions;
  return { ...block, decisions, decisionHistory: ended(block, key, endedBy, now) };
}

/**
 * Follows a replaced threat catalogue: `keyOf(key)` names the new key of a threat, or null when its
 * rating started again. Its decision then ends (history, endedBy 'catalogue'), and points of a
 * running review that refer to it go.
 */
export function moveDecisions(block, keyOf, { now }) {
  const { block: next, lost } = mapThreatKeys(block, keyOf);
  return {
    ...next,
    decisionHistory: [
      ...next.decisionHistory,
      ...lost.map(([key, decision]) => ({
        ...decision,
        threatKey: key,
        endedAt: now,
        endedBy: 'catalogue',
      })),
    ],
  };
}
