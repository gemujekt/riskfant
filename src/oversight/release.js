// Release of the system: a named decision on the whole assessment, based on conditions that follow
// from its state. The release belongs to that state; a later change makes it due for renewal.
import { addDays, addMonths, isCalendarDate } from './dates.js';
import { decisionList, decisionProgress, isDecided, needsDecision } from './decisions.js';
import {
  currentEvidence,
  evidenceStatus,
  reportedChanges,
  unsupportedReductions,
} from './evidence.js';
import { digest } from './digest.js';
import { RELEASE_AREAS, RELEASE_TYPES, normalizeRelease } from './state.js';

const isInPlace = (m) => ['implemented', 'verified'].includes(m.status);
export const RELEASE_DEFAULT_MONTHS = 6;

/** Measures linked to a threat that needs a decision and that are meant to work already. */
export const supportingMeasures = (facts) => {
  const keys = new Set(facts.threats.filter(needsDecision).map((th) => th.key));
  return facts.measures.filter((m) => m.threatKeys.some((k) => keys.has(k)));
};

const isLowered = (th) =>
  th.relevant === true &&
  th.inherent.status === 'assessed' &&
  th.residual.status === 'assessed' &&
  th.residual.score < th.inherent.score;
/** `basis`: what the register and the rating say about the threat (measures/netto-plausibility.js). */
const restsOnMeasure = (th, facts) =>
  th.basis
    ? th.basis === 'implemented'
    : facts.measures.some((m) => isInPlace(m) && m.threatKeys.includes(th.key));

/**
 * Conditions of a release: [{ id, ok, required, open, total }]. A failed required condition blocks a
 * release; a failed optional one allows it with conditions only. `inPlace`: measures that were in place
 * at a release; one that was implemented since is progress and no missing evidence of that release.
 */
export function releaseChecks(block, facts, { inPlace = null } = {}) {
  const decisions = decisionProgress(block, facts);
  const undecided = facts.threats.filter((th) => th.relevant !== true && th.relevant !== false);
  const unrated = facts.threats.filter(
    (th) =>
      th.relevant === true &&
      (th.inherent.status !== 'assessed' || th.residual.status !== 'assessed'),
  );
  const support = supportingMeasures(facts).filter(
    (m) =>
      (!inPlace || inPlace.includes(m.id)) &&
      !['inactive', 'pending'].includes(evidenceStatus(block, m, facts)),
  );
  const unproven = support.filter((m) => evidenceStatus(block, m, facts) !== 'effective');
  const reductions = unsupportedReductions(block, facts);
  // A lowered residual risk is the risk with the measures in place; planned ones do not lower it yet.
  const lowered = facts.threats.filter(isLowered);
  const planned = lowered.filter((th) => !restsOnMeasure(th, facts));
  const reviewOpen = block.review && !block.review.completedAt
    ? block.review.items.filter((x) => !x.done).length || 1
    : 0;
  // A practice that Article 5 prohibits must not be used: such a system can only be refused.
  const { euAiAct, gdpr, system } = facts.modules;
  const prohibited = euAiAct.done && euAiAct.result === 'prohibited';
  const check = (id, open, total, { required = true, detail = '' } = {}) => ({
    id,
    ok: open === 0,
    required,
    open,
    total,
    detail,
  });
  return [
    check('system', system?.done === false ? 1 : 0, 1),
    check('threats', undecided.length + unrated.length, facts.threats.length),
    check('decisions', decisions.open.length, decisions.total),
    check('reductions', reductions.length, facts.threats.length),
    check('basis', planned.length, lowered.length, { required: false }),
    check('evidence', unproven.length, support.length, { required: false }),
    // Duties that already apply and are not met allow a release with conditions only.
    check('euAiAct', euAiAct.done && !prohibited && !euAiAct.open ? 0 : 1, 1, {
      required: !euAiAct.done || prohibited,
      // An open answer blocks the release before an overdue obligation does, so it is named first.
      detail: prohibited ? 'prohibited' : (euAiAct.done && euAiAct.open) || '',
    }),
    // A completed check with open evidence or an open DPIA question allows a release with conditions.
    check('gdpr', gdpr.done && !gdpr.open ? 0 : 1, 1, { required: !gdpr.done, detail: gdpr.open || '' }),
    check('gdprFindings', gdpr.findings || 0, gdpr.findings || 0, { required: false }),
    check('review', reviewOpen, block.review?.items.length || 0),
  ];
}
/** 'blocked' | 'conditional' | 'free': what the conditions allow. */
export function releaseScope(checks) {
  if (checks.some((c) => c.required && !c.ok)) return 'blocked';
  return checks.some((c) => !c.ok) ? 'conditional' : 'free';
}

// Evidence that arrives fulfils a release and is no change of it, a result that weakens it is one:
// without conditions every result but "effective", with conditions only a check without effect. A
// refusal waits for any progress. Evidence that a reported change outdated always counts.
const WEAKENS = {
  released: (e) => e.result !== 'effective',
  conditional: (e) => e.result === 'ineffective',
  refused: () => true,
};
/**
 * What a release rests on, per area: ratings, decisions, evidence, the legal checks, the system profile
 * and the review. An area that changed is named next to the release.
 */
function assessmentParts(block, facts, type) {
  const weakens = WEAKENS[type];
  const { euAiAct, gdpr, system } = facts.modules;
  // Work that is still open in a completed check may be done after a release; a refusal waits for it.
  const legal = (m) => [m.done, m.result || '', m.answers || '', type === 'refused' ? m.open || '' : ''];
  return {
    ratings: [
      facts.modelId,
      facts.threats.map((th) => [th.key, th.relevant ?? null, th.inherent.score ?? null, th.residual.score ?? null]),
    ],
    decisions: decisionList(block, facts).map(({ threat: { key } }) => {
      const d = block.decisions[key];
      return [key, d ? [d.type, d.validUntil, d.score, d.decidedAt] : null];
    }),
    evidence: [
      Object.keys(block.evidence)
        .sort()
        .map((id) => [
          id,
          block.evidence[id]
            .filter((e) => weakens(e) || e.renewSince)
            .map((e) => [e.result, e.checkedAt, e.renewSince || '']),
        ])
        .filter(([, records]) => records.length),
      [...reportedChanges(block)].map(([id, r]) => [id, r.startedAt]).sort(([a], [b]) => (a < b ? -1 : 1)),
    ],
    measures:
      type === 'refused'
        ? facts.measures.map((m) => [m.id, m.status]).sort((a, b) => (a[0] < b[0] ? -1 : 1))
        : [],
    euAiAct: legal(euAiAct),
    gdpr: legal(gdpr),
    system: system?.answers || '',
    review: block.review && !block.review.completedAt ? block.review.id : '',
  };
}
/** Fingerprint of everything a release rests on. */
export const assessmentFingerprint = (block, facts, type = 'released') =>
  digest(assessmentParts(block, facts, type));
const partDigests = (block, facts, type) =>
  Object.fromEntries(
    Object.entries(assessmentParts(block, facts, type)).map(([area, value]) => [area, digest(value)]),
  );

/** What a release rests on, kept with it: its note and the comparison never depend on later entries. */
const releaseBasis = (block, facts, catalogue, type) => ({
  modelId: facts.modelId,
  catalogue,
  parts: partDigests(block, facts, type),
  decisions: decisionList(block, facts).map(({ threat, status }) => ({
    key: threat.key,
    name: threat.name,
    score: threat.residual.score,
    status,
    decision: block.decisions[threat.key] || null,
  })),
  checks: releaseChecks(block, facts),
  implemented: facts.measures.filter(isInPlace).map((m) => m.id),
  // The evidence a release without conditions ends with.
  evidence: supportingMeasures(facts)
    .filter((m) => evidenceStatus(block, m, facts) === 'effective')
    .map((m) => m.id),
});

/** A measure that was in place is worked on again or given up. New progress is no change. */
const measureLost = (r, facts) => {
  const now = new Set(facts.measures.filter(isInPlace).map((m) => m.id));
  return r.type !== 'refused' && r.basis.implemented.some((id) => !now.has(id));
};
/** Evidence of the GDPR check that was in place at the release is open again. */
const gdprReopened = (r, facts) =>
  !!facts.modules.gdpr.open && r.basis.checks.some((c) => c.id === 'gdpr' && c.ok);
/** True when the assessment is no longer the one the recorded release was given for. */
export const releaseChanged = (block, facts) =>
  block.release.fingerprint !== assessmentFingerprint(block, facts, block.release.type) ||
  measureLost(block.release, facts) ||
  gdprReopened(block.release, facts);

/**
 * The areas that changed since the release, in the order of RELEASE_AREAS. Empty when the release was
 * recorded without them.
 */
export function changedAreas(block, facts) {
  const { type, basis } = block.release;
  const now = partDigests(block, facts, type);
  return RELEASE_AREAS.filter(
    (area) =>
      (basis.parts[area] && basis.parts[area] !== now[area]) ||
      (area === 'measures' && measureLost(block.release, facts)) ||
      (area === 'gdpr' && gdprReopened(block.release, facts)),
  );
}

/**
 * State of the release: 'none', 'refused', 'changed' (the assessment changed since), 'due' (the next
 * review date has come, or a decision or evidence it rests on has run out), 'conditional' or 'released'.
 */
export function releaseStatus(block, facts) {
  const r = block.release;
  if (!r) return 'none';
  if (r.type === 'refused') return 'refused';
  if (releaseChanged(block, facts)) return 'changed';
  if (r.nextReview <= facts.today) return 'due';
  // Nothing weakened the release since, so only time can have withdrawn a condition.
  const scope = releaseScope(releaseChecks(block, facts, { inPlace: r.basis.implemented }));
  return scope === 'blocked' || (scope === 'conditional' && r.type === 'released') ? 'due' : r.type;
}

/** True when evidence that was missing at a release with conditions now allows one without them. */
export const conditionsMet = (block, facts) =>
  releaseStatus(block, facts) === 'conditional' &&
  releaseScope(releaseChecks(block, facts)) === 'free' &&
  block.release.basis.checks.some((c) => !c.ok);

/**
 * The first decision or evidence a release rests on that ends: { type: 'decision' | 'evidence', date }
 * with its last day, or null. Evidence counts while all of it is there: without it, a release has
 * conditions and does not depend on the rest. `inPlace`: see releaseChecks().
 */
export function firstEnd(block, facts, { type = 'released', inPlace = null } = {}) {
  const ends = decisionList(block, facts)
    .filter((x) => isDecided(x.status))
    .map((x) => ({ type: 'decision', date: block.decisions[x.threat.key].validUntil }));
  if (type === 'released' && releaseScope(releaseChecks(block, facts, { inPlace })) === 'free')
    for (const m of supportingMeasures(facts)) {
      const e = currentEvidence(block, m.id);
      if (e && evidenceStatus(block, m, facts) === 'effective')
        ends.push({ type: 'evidence', date: e.validUntil });
    }
  return ends.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0] || null;
}

/** Day on which the recorded release falls due: its review date, or earlier the day after the first end. */
export function releaseDueOn(block, facts) {
  const { nextReview, type, basis } = block.release;
  const end = firstEnd(block, facts, { type, inPlace: basis.implemented });
  return [nextReview, end ? addDays(end.date, 1) : nextReview].sort()[0];
}

/** Proposed date of the next review: the first end after today, at most six months from today. */
export function proposeNextReview(block, facts) {
  const end = firstEnd(block, facts);
  return [
    addMonths(facts.today, RELEASE_DEFAULT_MONTHS),
    ...(end && end.date > facts.today ? [end.date] : []),
  ].sort()[0];
}

/** Missing or wrong entries of a release form: [{ field, code }]. */
export function checkRelease(input, { today, scope }) {
  const errors = [];
  const has = (field) => typeof input?.[field] === 'string' && input[field].trim() !== '';
  if (!RELEASE_TYPES.includes(input?.type)) errors.push({ field: 'type', code: 'required' });
  else if (scope === 'blocked' && input.type !== 'refused')
    errors.push({ field: 'type', code: 'blocked' });
  else if (scope === 'conditional' && input.type === 'released')
    errors.push({ field: 'type', code: 'conditional' });
  if (!has('decidedBy')) errors.push({ field: 'decidedBy', code: 'required' });
  if (input?.type !== 'released' && !has('conditions'))
    errors.push({ field: 'conditions', code: 'required' });
  if (input?.type !== 'refused') {
    if (!isCalendarDate(input?.nextReview)) errors.push({ field: 'nextReview', code: 'required' });
    else if (input.nextReview <= today) errors.push({ field: 'nextReview', code: 'past' });
  }
  return errors;
}

export function recordRelease(block, facts, input, { now, version, catalogue = '' }) {
  const release = normalizeRelease({
    ...input,
    nextReview: input.type === 'refused' ? '' : input.nextReview,
    decidedAt: now,
    version,
    fingerprint: assessmentFingerprint(block, facts, input.type),
    basis: releaseBasis(block, facts, catalogue, input.type),
  });
  if (!release) return block;
  return {
    ...block,
    release,
    releaseHistory: block.release ? [...block.releaseHistory, block.release] : block.releaseHistory,
  };
}
