// Oversight of an assessment: decisions on residual risks, evidence for measures, the release of the
// system and reviews after changes. One block next to `assessments` in the working document, key
// `oversight`. Pure functions over plain data (no store, no DOM).
//
// Rules of the block:
//  - It never changes a rating. Ratings, measures and answers stay where they are; the block refers to
//    them: decisions by threat key (as in `assessments`), evidence by measure id.
//  - Reading never throws: normalizeOversight() cleans what it cannot use, so a damaged block can never
//    stop the start of the application. checkOversight() is the strict check for files.
//  - Nothing is overwritten: a replaced decision, release or review moves to its history.
//
// Shape (version 1):
//   { v: 1,
//     decisions: { [threatKey]: Decision }, decisionHistory: [Decision & { threatKey, endedAt, endedBy }],
//     evidence: { [measureId]: Evidence[] },            newest record last
//     release: Release | null, releaseHistory: Release[],
//     review: Review | null, reviewHistory: Review[] }
//   Decision { type: accept|treat|restrict, decidedBy, role, decidedAt, validUntil, reason, conditions,
//              mitigationId?, measureId?, score, modelId }
//   Evidence { id, result: effective|partial|ineffective, method, checkedBy, checkedAt, reference,
//              fileName, sha256, validUntil, note, recordedAt, renewSince?,
//              scores?: { [threatKey]: residual risk value at the time of an ineffective check } }
//   Release  { type: released|conditional|refused, decidedBy, role, decidedAt, conditions, nextReview,
//              version, fingerprint, basis }
//   Basis    { modelId, catalogue, decisions: [{ key, name, score, status, decision }],
//              checks: [{ id, ok, open, total, detail }], implemented: measureId[] }
//            what the release rested on, kept with it: later changes never alter what its note says
//   Review   { id, kind, option, note, changedAt?, startedAt, completedAt, items: ReviewItem[] }
//            changedAt: day of the change itself, which may lie before the report
//   ReviewItem { type: assessment|relevance|evidence|legal, ref, reason, params, done, doneAt }
import { isCalendarDate } from './dates.js';

export const OVERSIGHT_KEY = 'oversight';
export const OVERSIGHT_CAPABILITY = 'assessment-oversight.v1';
export const OVERSIGHT_VERSION = 1;

export const DECISION_TYPES = Object.freeze(['accept', 'treat', 'restrict']);
export const EVIDENCE_RESULTS = Object.freeze(['effective', 'partial', 'ineffective']);
export const EVIDENCE_METHODS = Object.freeze([
  'test',
  'configuration',
  'documents',
  'logs',
  'interview',
]);
export const RELEASE_TYPES = Object.freeze(['released', 'conditional', 'refused']);
export const REVIEW_KINDS = Object.freeze([
  'model',
  'tool',
  'data',
  'architecture',
  'users',
  'purpose',
  'incident',
  'catalogue',
  'regular',
]);
export const REVIEW_ITEM_TYPES = Object.freeze(['assessment', 'relevance', 'evidence', 'legal']);

/** Conditions of a release, in the order of the list (release.js). */
/** What a release rests on, in the order of the navigation. */
export const RELEASE_AREAS = Object.freeze([
  'system',
  'ratings',
  'euAiAct',
  'gdpr',
  'decisions',
  'measures',
  'evidence',
  'review',
]);
export const RELEASE_CHECKS = Object.freeze([
  'system',
  'threats',
  'decisions',
  'reductions',
  'basis',
  'evidence',
  'euAiAct',
  'gdpr',
  'gdprFindings',
  'review',
]);
/** States of a decision on a threat (decisions.js). */
export const DECISION_STATES = Object.freeze([
  ...DECISION_TYPES,
  'open',
  'superseded',
  'abandoned',
  'expired',
]);
/** Status of a measure that is no longer pursued. */
export const GIVEN_UP = Object.freeze(['rejected', 'deferred', 'risk_accepted']);

const NAME_MAX = 200;
const TEXT_MAX = 4000;
const REFERENCE_MAX = 1000;
const LIST_MAX = 2000;

export const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const text = (v, max = TEXT_MAX) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const day = (v) => (typeof v === 'string' && isCalendarDate(v) ? v : '');
const stamp = (v) => (typeof v === 'string' && !Number.isNaN(Date.parse(v)) ? v : '');
const oneOf = (list, v) => (list.includes(v) ? v : null);
const list = (v) => (Array.isArray(v) ? v.slice(-LIST_MAX) : []);
// Keys come from files: no prototype keys, nothing longer than an identifier. Measures of other
// systems may carry any text as their id, so only the length and the names of the prototype count.
const safeKey = (k) => k.trim() !== '' && k.length <= NAME_MAX && !(k in Object.prototype);
const records = (v, read) =>
  Object.fromEntries(
    Object.entries(isRecord(v) ? v : {})
      .filter(([k]) => safeKey(k))
      .map(([k, value]) => [k, read(value)])
      .filter(([, value]) => value),
  );
const numbers = (v) =>
  Object.fromEntries(
    Object.entries(isRecord(v) ? v : {}).filter(([k, n]) => safeKey(k) && Number.isFinite(n)),
  );
const withText = (target, key, value) => {
  if (value) target[key] = value;
  return target;
};

export function normalizeDecision(raw) {
  if (!isRecord(raw)) return null;
  const type = oneOf(DECISION_TYPES, raw.type);
  const validUntil = day(raw.validUntil);
  const decidedBy = text(raw.decidedBy, NAME_MAX);
  if (!type || !validUntil || !decidedBy || !Number.isFinite(raw.score)) return null;
  const out = {
    type,
    decidedBy,
    role: text(raw.role, NAME_MAX),
    decidedAt: stamp(raw.decidedAt),
    validUntil,
    reason: text(raw.reason),
    conditions: text(raw.conditions),
    score: raw.score,
    modelId: text(raw.modelId, NAME_MAX),
  };
  withText(out, 'mitigationId', text(raw.mitigationId, NAME_MAX));
  withText(out, 'measureId', text(raw.measureId, NAME_MAX));
  return out;
}

export function normalizeEvidence(raw) {
  if (!isRecord(raw)) return null;
  const result = oneOf(EVIDENCE_RESULTS, raw.result);
  const checkedAt = day(raw.checkedAt);
  const validUntil = day(raw.validUntil);
  if (!result || !checkedAt || !validUntil) return null;
  const out = {
    id: text(raw.id, NAME_MAX),
    result,
    method: oneOf(EVIDENCE_METHODS, raw.method) || 'documents',
    checkedBy: text(raw.checkedBy, NAME_MAX),
    checkedAt,
    reference: text(raw.reference, REFERENCE_MAX),
    fileName: text(raw.fileName, 300),
    sha256: /^[0-9a-f]{64}$/.test(raw.sha256) ? raw.sha256 : '',
    validUntil,
    note: text(raw.note),
    recordedAt: stamp(raw.recordedAt),
  };
  withText(out, 'renewSince', day(raw.renewSince));
  const scores = numbers(raw.scores);
  if (Object.keys(scores).length) out.scores = scores;
  return out;
}

const count = (v) => (Number.isInteger(v) && v >= 0 ? v : 0);
const ids = (raw) =>
  list(raw)
    .map((id) => text(id, NAME_MAX))
    .filter(Boolean);
function normalizeBasis(raw) {
  const b = isRecord(raw) ? raw : {};
  return {
    modelId: text(b.modelId, NAME_MAX),
    catalogue: text(b.catalogue, NAME_MAX),
    parts: Object.fromEntries(
      RELEASE_AREAS.map((area) => [area, text(b.parts?.[area], NAME_MAX)]).filter(([, v]) => v),
    ),
    decisions: list(b.decisions)
      .map((x) => {
        const key = text(x?.key, NAME_MAX);
        const status = oneOf(DECISION_STATES, x?.status);
        if (!safeKey(key) || !status || !Number.isFinite(x.score)) return null;
        const decision = normalizeDecision(x.decision);
        return { key, name: text(x.name, 300), score: x.score, status, decision };
      })
      .filter(Boolean),
    checks: list(b.checks)
      .filter((x) => RELEASE_CHECKS.includes(x?.id))
      .map((x) => ({
        id: x.id,
        ok: x.ok === true,
        open: count(x.open),
        total: count(x.total),
        detail: text(x.detail, NAME_MAX),
      })),
    implemented: ids(b.implemented),
    evidence: ids(b.evidence),
  };
}

export function normalizeRelease(raw) {
  if (!isRecord(raw)) return null;
  const type = oneOf(RELEASE_TYPES, raw.type);
  const decidedBy = text(raw.decidedBy, NAME_MAX);
  const nextReview = day(raw.nextReview);
  if (!type || !decidedBy || (type !== 'refused' && !nextReview)) return null;
  return {
    type,
    decidedBy,
    role: text(raw.role, NAME_MAX),
    decidedAt: stamp(raw.decidedAt),
    conditions: text(raw.conditions),
    nextReview,
    version: text(raw.version, NAME_MAX),
    fingerprint: text(raw.fingerprint, NAME_MAX),
    basis: normalizeBasis(raw.basis),
  };
}

function normalizeReviewItem(raw) {
  if (!isRecord(raw)) return null;
  const type = oneOf(REVIEW_ITEM_TYPES, raw.type);
  const ref = text(raw.ref, NAME_MAX);
  if (!type || !ref) return null;
  const params = Object.fromEntries(
    Object.entries(isRecord(raw.params) ? raw.params : {})
      .filter(([k, v]) => safeKey(k) && (typeof v === 'string' || Number.isFinite(v)))
      .slice(0, 10)
      .map(([k, v]) => [k, typeof v === 'string' ? text(v, NAME_MAX) : v]),
  );
  return {
    type,
    ref,
    reason: text(raw.reason, NAME_MAX),
    params,
    done: raw.done === true,
    doneAt: raw.done === true ? stamp(raw.doneAt) : '',
  };
}

export function normalizeReview(raw) {
  if (!isRecord(raw)) return null;
  const kind = oneOf(REVIEW_KINDS, raw.kind);
  const startedAt = stamp(raw.startedAt);
  if (!kind || !startedAt) return null;
  const out = {
    id: text(raw.id, NAME_MAX) || startedAt,
    kind,
    option: text(raw.option, NAME_MAX),
    note: text(raw.note),
    startedAt,
    completedAt: stamp(raw.completedAt),
    items: list(raw.items).map(normalizeReviewItem).filter(Boolean),
  };
  // Further changes reported while the review was running: { kind, option, note, changedAt, startedAt }.
  const further = list(raw.further)
    .map((x) => {
      const change = { kind: oneOf(REVIEW_KINDS, x?.kind), startedAt: stamp(x?.startedAt) };
      if (!change.kind || !change.startedAt) return null;
      const more = { option: text(x.option, NAME_MAX), note: text(x.note) };
      return withText({ ...change, ...more }, 'changedAt', day(x.changedAt));
    })
    .filter(Boolean);
  if (further.length) out.further = further;
  withText(out, 'discardedAt', stamp(raw.discardedAt));
  withText(out, 'discardReason', text(raw.discardReason));
  return withText(out, 'changedAt', day(raw.changedAt));
}

export const emptyOversight = () => ({
  v: OVERSIGHT_VERSION,
  decisions: {},
  decisionHistory: [],
  evidence: {},
  release: null,
  releaseHistory: [],
  review: null,
  reviewHistory: [],
});

/** The block of a document, cleaned. Always a complete block, also for a document without one. */
export function normalizeOversight(raw) {
  if (!isRecord(raw)) return emptyOversight();
  return {
    v: OVERSIGHT_VERSION,
    decisions: records(raw.decisions, normalizeDecision),
    decisionHistory: list(raw.decisionHistory)
      .map((entry) => {
        const decision = normalizeDecision(entry);
        const threatKey = text(entry?.threatKey, NAME_MAX);
        return decision && safeKey(threatKey)
          ? {
              ...decision,
              threatKey,
              endedAt: stamp(entry.endedAt),
              endedBy: oneOf(['replaced', 'withdrawn', 'catalogue'], entry.endedBy) || 'replaced',
            }
          : null;
      })
      .filter(Boolean),
    evidence: records(raw.evidence, (value) => {
      const items = list(value).map(normalizeEvidence).filter(Boolean);
      return items.length ? items : null;
    }),
    release: normalizeRelease(raw.release),
    releaseHistory: list(raw.releaseHistory).map(normalizeRelease).filter(Boolean),
    review: normalizeReview(raw.review),
    reviewHistory: list(raw.reviewHistory).map(normalizeReview).filter(Boolean),
  };
}

/** False for a block that says nothing: it is not stored and not written to files. */
export function hasOversight(raw) {
  const o = normalizeOversight(raw);
  return !!(
    Object.keys(o.decisions).length ||
    o.decisionHistory.length ||
    Object.keys(o.evidence).length ||
    o.release ||
    o.releaseHistory.length ||
    o.review ||
    o.reviewHistory.length
  );
}

/**
 * Strict check of the block in a file: every entry has to survive normalizeOversight() unchanged in
 * number, so nothing disappears silently on import. Returns messages in English for the file check.
 */
export function checkOversight(raw) {
  if (!isRecord(raw)) return ['oversight must be an object.'];
  const errors = [];
  if (raw.v !== OVERSIGHT_VERSION) errors.push(`oversight.v must be ${OVERSIGHT_VERSION}.`);
  const known = Object.keys(emptyOversight());
  for (const key of Object.keys(raw))
    if (!known.includes(key)) errors.push(`oversight.${key.slice(0, 60)} is not a known field.`);
  const clean = normalizeOversight(raw);
  for (const key of ['decisions', 'evidence']) {
    const value = raw[key];
    if (value === undefined) continue;
    if (!isRecord(value)) errors.push(`oversight.${key} must be an object.`);
    else
      for (const id of Object.keys(value)) {
        const lost =
          !Object.hasOwn(clean[key], id) ||
          (key === 'evidence' && value[id]?.length !== clean[key][id].length);
        if (lost) errors.push(`oversight.${key}.${id.slice(0, 60)} is not valid.`);
      }
  }
  for (const key of ['decisionHistory', 'releaseHistory', 'reviewHistory']) {
    if (raw[key] === undefined) continue;
    if (!Array.isArray(raw[key])) errors.push(`oversight.${key} must be an array.`);
    else if (raw[key].length !== clean[key].length)
      errors.push(`oversight.${key} contains an entry that is not valid.`);
  }
  for (const key of ['release', 'review'])
    if (raw[key] != null && !clean[key]) errors.push(`oversight.${key} is not valid.`);
  // Reviews and releases whose own lists lose an entry.
  const lists = (value, cleaned, name, read) => {
    if (value && cleaned && list(read(value)).length !== read(cleaned).length)
      errors.push(`oversight.${name} contains an entry that is not valid.`);
  };
  lists(raw.review, clean.review, 'review.items', (r) => r.items);
  lists(raw.release, clean.release, 'release.basis', (r) => r.basis?.decisions);
  // The entries only compare one by one while none is missing (reported above).
  const each = (key, read) => {
    const entries = list(raw[key]);
    if (entries.length === clean[key].length)
      entries.forEach((entry, i) => lists(entry, clean[key][i], `${key}[${i}]`, read));
  };
  each('reviewHistory', (r) => r.items);
  each('releaseHistory', (r) => r.basis?.decisions);
  return errors;
}

/** A point taken out before the start of a review: done at the start, with the reason of the user. */
export const isExcluded = (review, item) =>
  item.done && !!item.params.excluded && item.doneAt === review.startedAt;

const threatItem = (item) => ['assessment', 'relevance'].includes(item.type);
/**
 * The block with every reference to a threat renamed: `to(key)` returns the new key, or null where the
 * rating of the threat started again. A decision on such a threat goes to `lost` (as [key, decision]),
 * its points of a running review go. Records of the past keep what they say.
 */
export function mapThreatKeys(block, to) {
  const lost = [];
  const decisions = {};
  for (const [key, decision] of Object.entries(block.decisions)) {
    const next = to(key);
    if (next) decisions[next] = decision;
    else lost.push([key, decision]);
  }
  const kept = (key) => to(key) || key;
  // An incident names its threat in the option, and points name the threat they follow from.
  const params = (p) =>
    Object.fromEntries(
      Object.entries(p).map(([k, v]) => [k, ['threat', 'from'].includes(k) ? kept(String(v)) : v]),
    );
  const point = (x) => ({ ...x, params: params(x.params), ...(threatItem(x) ? { ref: kept(x.ref) } : {}) });
  const review = (r) =>
    r && {
      ...r,
      option: r.kind === 'incident' && r.option ? kept(r.option) : r.option,
      items: r.items.filter((x) => r.completedAt || !threatItem(x) || to(x.ref)).map(point),
    };
  const release = (r) =>
    r && {
      ...r,
      basis: { ...r.basis, decisions: r.basis.decisions.map((x) => ({ ...x, key: kept(x.key) })) },
    };
  const evidence = (e) =>
    e.scores
      ? {
          ...e,
          scores: Object.fromEntries(
            Object.entries(e.scores).flatMap(([key, n]) => (to(key) ? [[to(key), n]] : [])),
          ),
        }
      : e;
  return {
    lost,
    block: {
      ...block,
      decisions,
      decisionHistory: block.decisionHistory.map((d) => ({ ...d, threatKey: kept(d.threatKey) })),
      evidence: Object.fromEntries(
        Object.entries(block.evidence).map(([id, items]) => [id, items.map(evidence)]),
      ),
      release: release(block.release),
      releaseHistory: block.releaseHistory.map(release),
      review: review(block.review),
      reviewHistory: block.reviewHistory.map(review),
    },
  };
}
