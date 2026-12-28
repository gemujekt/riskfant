// Evidence in the measures register: rules without store and DOM. What a result does to the status of a
// measure, which reductions a measure carries, and what the form still needs.
import { addMonths } from '../../../oversight/dates.js';
import {
  EVIDENCE_VALIDITY_MONTHS,
  checkEvidence,
  currentEvidence,
  earliestCheck,
  evidenceStatus,
  unsupportedReductions,
} from '../../../oversight/evidence.js';

export const canBeChecked = (measure) => ['implemented', 'verified'].includes(measure?.status);

/** Confirmed as effective in the register, without a record of the check. */
export const confirmedWithoutEvidence = (block, measure) =>
  measure.status === 'verified' && !currentEvidence(block, measure.id);

/** Whether evidence from before counts no longer once the measure is implemented again. */
export function needsNewCheck(block, measureId) {
  const e = currentEvidence(block, measureId);
  return !!e && e.result !== 'ineffective' && !e.renewSince;
}

const FILTER_STATES = {
  unproven: ['open', 'partial', 'ineffective', 'expired', 'renew'],
  open: ['open'],
  effective: ['effective'],
  gaps: ['partial', 'ineffective'],
  due: ['expired', 'renew'],
};
/** Values of the evidence filter in the order of the list. */
export const EVIDENCE_FILTERS = Object.freeze(['all', ...Object.keys(FILTER_STATES)]);
export const matchesEvidence = (state, filter) =>
  !FILTER_STATES[filter] || FILTER_STATES[filter].includes(state);

/**
 * Status changes that belong to a result, along the transitions of the register (measure-model.js).
 * A partly effective measure stays implemented; an ineffective one is worked on again.
 */
export function statusPath(status, result) {
  if (result === 'effective') return status === 'verified' ? [] : ['verified'];
  if (result === 'partial')
    return status === 'verified' ? ['open', 'in_progress', 'implemented'] : [];
  return status === 'verified' ? ['open'] : ['in_progress'];
}

const assessed = (threat) =>
  threat.relevant === true &&
  threat.inherent.status === 'assessed' &&
  threat.residual.status === 'assessed';

/** Relevant threats of a measure whose residual risk is lower: [{ threat, by }], largest first. */
export function carriedReductions(measure, facts) {
  const keys = new Set(measure.threatKeys);
  return facts.threats
    .filter((th) => keys.has(th.key) && assessed(th) && th.residual.score < th.inherent.score)
    .map((threat) => ({ threat, by: threat.inherent.score - threat.residual.score }))
    .sort(
      (a, b) =>
        b.by - a.by ||
        b.threat.inherent.score - a.threat.inherent.score ||
        a.threat.number - b.threat.number,
    );
}

/**
 * Reductions of an ineffective measure that need a new rating (unsupportedReductions, for this measure
 * alone). A measure given up keeps those for which no other linked measure is in place.
 */
export function reductionsToSettle(block, measure, facts) {
  const state = (m) => evidenceStatus(block, m, facts);
  if (state(measure) !== 'ineffective' && currentEvidence(block, measure.id)?.result !== 'ineffective')
    return [];
  const measures = facts.measures.filter((m) => m.id === measure.id || state(m) !== 'ineffective');
  const keys = new Set(unsupportedReductions(block, { ...facts, measures }).map((th) => th.key));
  return carriedReductions(measure, facts).filter((x) => keys.has(x.threat.key));
}

/**
 * State of the evidence of every measure as the register shows it: { measureId: evidenceStatus } as a
 * Map. A measure given up after an ineffective check stays 'ineffective' while a reduction rests on it.
 */
export const evidenceStates = (block, facts) =>
  new Map(
    facts.measures.map((m) => {
      const state = evidenceStatus(block, m, facts);
      const open = state === 'inactive' && reductionsToSettle(block, m, facts).length > 0;
      return [m.id, open ? 'ineffective' : state];
    }),
  );

/** Largest carried reduction first, then the higher inherent risk; measures without one come last. */
export function compareByReduction(a, b, facts) {
  const [x] = carriedReductions(a, facts);
  const [y] = carriedReductions(b, facts);
  if (!x || !y) return (x ? 0 : 1) - (y ? 0 : 1);
  return y.by - x.by || y.threat.inherent.score - x.threat.inherent.score;
}

const monthsOf = (e) =>
  EVIDENCE_VALIDITY_MONTHS.find((m) => addMonths(e.checkedAt, m) === e.validUntil) || 12;

/** Entries of a new check; a further check starts from the last one, without its result and file. */
export const newForm = (previous, { today }) => ({
  result: '',
  method: previous?.method || 'test',
  months: String(previous ? monthsOf(previous) : 12),
  checkedBy: previous?.checkedBy || '',
  checkedAt: today,
  reference: previous?.reference || '',
  note: '',
  file: null,
  errors: [],
  touched: false,
});

/** The record a form stands for (input of recordEvidence). */
export const formInput = (form) => ({
  result: form.result,
  method: form.method,
  checkedBy: form.checkedBy,
  checkedAt: form.checkedAt,
  validUntil: addMonths(form.checkedAt, Number(form.months)),
  reference: form.reference,
  note: form.note,
  fileName: form.file?.state === 'done' ? form.file.name : '',
  sha256: form.file?.state === 'done' ? form.file.sha256 : '',
});

/** Missing or wrong entries of a form: [{ field, code }] in the order of the fields. */
export function formErrors(form, { today }, { block, measureId } = {}) {
  const earliest = block ? earliestCheck(block, measureId) : '';
  const errors = checkEvidence(formInput(form), { today, earliest });
  // The validity follows from the date of the check, so a wrong date is named only there.
  const own = errors.filter((e) => e.field !== 'validUntil');
  if (form.file && form.file.state !== 'done')
    own.push({ field: 'file', code: form.file.state === 'failed' ? 'failed' : 'reading' });
  const order = ['result', 'method', 'checkedBy', 'checkedAt', 'reference', 'file'];
  return own.sort((a, b) => order.indexOf(a.field) - order.indexOf(b.field));
}
