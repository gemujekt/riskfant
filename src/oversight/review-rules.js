// What a reported change of the system affects. Fixed rules only: a table of threats per kind of change,
// the recommendation rules of the system profile and the "enables" relations of the catalogue. Every point
// names its reason. Pure functions over facts() of src/ui-v2/lib/oversight.js (no store, no DOM).
//
// Limits of the rules, by design:
//  - They ask again only for what was answered before. Threats without a decision or rating and legal
//    modules that were not started are open anyway; the preview names them apart (`open`).
//  - A line with threat IDs applies to threats of the shipped catalogue. A threat of an own catalogue
//    follows a line with risk groups when it carries that group. Every other own threat is listed as
//    `unassigned`: the rules say nothing about it, the user decides.
//  - They never change a rating. Points refer to threats by key and to measures by id.
import {
  LEVELS,
  effectiveArch,
  emptySystemProfile,
  normalizeSystemProfile,
  optionById,
  optionsFor,
  recommendationFor,
} from '../threat-profiles/system-profile-model.js';
import { counts, weight } from './chains.js';
import { byRisk } from './risk-order.js';
import { localToday } from './dates.js';
import { decisionList, needsDecision } from './decisions.js';
import { currentEvidence, evidenceStatus, markForRenewal } from './evidence.js';
import { supportingMeasures } from './release.js';
import { extendReview, reviewRunning, setReviewItem, startReview } from './review.js';
import { REVIEW_KINDS, emptyOversight, normalizeReview } from './state.js';

const T = (...numbers) => numbers.map((n) => `T-${String(n).padStart(3, '0')}`);
const line = (reason, threats, { groups = [], relevantOnly = false, when = '' } = {}) =>
  Object.freeze({ reason, threats: T(...threats), groups, relevantOnly, when });

/**
 * Threats per kind of change. `relevantOnly`: the change can shift the rating, but it does not touch the
 * reason why a threat is not relevant (for example harmful content after a change of the model).
 * `when` narrows a line to some options: 'using' groups that use the system, 'persons' natural persons,
 * 'agent' architectures with an agent. The first matching line gives a threat its reason.
 */
export const REVIEW_LINES = Object.freeze({
  model: [
    line('modelOrigin', [2, 6, 56]),
    line('modelRobustness', [], { groups: ['G03-prompt-attacks'] }),
    line('modelBehaviour', [34, 57]),
    line('modelTests', [38, 62, 74, 77]),
    line('modelProvider', [1, 58, 66, 79]),
    line('modelPredecessor', [67, 78]),
    line('modelImpact', [70]),
    line('modelRobustness', [8], { relevantOnly: true }),
    line('modelBehaviour', [32, 35, 50, 55, 63], {
      groups: ['G07-harmful-content'],
      relevantOnly: true,
    }),
    line('modelMemory', [15, 16, 64], { relevantOnly: true }),
    line('modelCost', [14], { relevantOnly: true }),
  ],
  tool: [
    line('toolPower', [18, 20, 36, 51, 52]),
    line('toolOrigin', [1, 41, 43, 47, 60]),
    line('toolAccess', [17, 19, 48, 66]),
    line('toolContent', [10]),
    line('toolControl', [61, 74, 77]),
    line('toolPower', [14, 35], { relevantOnly: true }),
    line('toolContent', [46], { relevantOnly: true }),
  ],
  data: [
    line('dataContent', [10, 37]),
    line('dataAccess', [16, 17, 42]),
    line('dataRights', [56, 65, 66, 70]),
    line('dataControl', [77]),
    line('dataContent', [34], { relevantOnly: true }),
    line('dataTraining', [3, 4, 5, 15, 57, 64, 73], { relevantOnly: true }),
  ],
  architecture: [
    line('archControl', [71, 74, 77]),
    line('archAgent', [61], { groups: ['G09-agentic'], relevantOnly: true, when: 'agent' }),
  ],
  users: [
    line('usersScope', [69]),
    line('usersAccess', [16, 42], { when: 'using' }),
    line('usersPersons', [55, 57, 70], { when: 'persons' }),
    line('usersPersons', [21, 65], { relevantOnly: true, when: 'persons' }),
  ],
  purpose: [
    line('purposeScope', [68, 69, 70, 75]),
    line('purposeTerms', [66, 79]),
    line('purposeTests', [74]),
    line('purposeTests', [21, 34, 57], { relevantOnly: true }),
  ],
  incident: [
    line('incidentProcess', [76]),
    line('incidentProcess', [61], { relevantOnly: true }),
  ],
  catalogue: [],
  // Nothing changed: the risks that carry a decision are looked at again.
  regular: [],
});

/** Points of the two legal modules per kind of change, in their order. */
export const REVIEW_LEGAL = Object.freeze({
  model: ['euAiAct.role', 'gdpr.processors'],
  tool: ['gdpr.processors'],
  data: ['gdpr.data', 'gdpr.dpia'],
  architecture: ['euAiAct.role', 'gdpr.dpia'],
  users: ['euAiAct.transparency', 'gdpr.information'],
  purpose: ['euAiAct.classification', 'gdpr.purpose', 'gdpr.dpia'],
  incident: ['gdpr.breach', 'euAiAct.incident'],
  catalogue: [],
  regular: [],
});

/** Kinds that name what is added, with the question of the system profile they belong to. */
export const REVIEW_AXIS = Object.freeze({
  architecture: 'arch',
  users: 'users',
  purpose: 'purpose',
});

const AGENTS = ['toolAgent', 'multiAgent', 'codingAgent', 'computerUseAgent'];
const RANK = { [LEVELS.NOT_RELEVANT]: 0, [LEVELS.OPTIONAL]: 1, [LEVELS.RECOMMENDED]: 2 };

export const itemKey = (item) => `${item.type}:${item.ref}`;
export const needsOption = (kind) => !!REVIEW_AXIS[kind] || kind === 'incident';

/** Options of a kind with a question of the system profile: [{ id, inProfile }], rule order. */
export function reviewOptions(kind, profile) {
  const axis = REVIEW_AXIS[kind];
  if (!axis) return [];
  const own = normalizeSystemProfile(profile)?.[axis] || [];
  return optionsFor(axis).map((o) => ({ id: o.id, inProfile: own.includes(o.id) }));
}

/** The profile with and without one option. The change may be in the stored profile already. */
export function profileAround(profile, axis, option) {
  const base = normalizeSystemProfile(profile) || emptySystemProfile();
  const others = base[axis].filter((id) => id !== option);
  return {
    before: normalizeSystemProfile({ ...base, [axis]: others }),
    after: normalizeSystemProfile({ ...base, [axis]: [...others, option] }),
  };
}

/** Threat id → reason, for one added option of the system profile. */
function profileReasons(facts, { axis, option, profile, isStandard }) {
  const { before, after } = profileAround(profile, axis, option);
  const opt = optionById(axis, option);
  const out = new Map();
  for (const th of facts.threats) {
    if (!isStandard(th)) continue;
    const was = recommendationFor(th.id, before).level;
    const is = recommendationFor(th.id, after).level;
    if (is === LEVELS.RECOMMENDED && was !== LEVELS.RECOMMENDED) out.set(th.key, 'profileNew');
    else if (axis !== 'arch' && opt?.recommended?.includes(th.id)) out.set(th.key, 'profileFocus');
    else if (opt?.higherSeverity?.includes(th.id)) out.set(th.key, 'profileSeverity');
    // The profile ruled the threat out so far: only a "not relevant" that relied on it is open again.
    else if (th.relevant === false && was === LEVELS.NOT_RELEVANT && RANK[is] > RANK[was])
      out.set(th.key, 'profilePossible');
  }
  return out;
}

function lineApplies(entry, option) {
  if (entry.when === 'agent') return AGENTS.includes(option);
  if (entry.when === 'using') return optionById('users', option)?.block !== 'affected';
  if (entry.when === 'persons') return option !== 'machineClients';
  return true;
}

const isRated = (th) => th.relevant === true && th.residual?.status === 'assessed';
const isAnswered = (th) => th.relevant === false || isRated(th);
const byNumber = (a, b) => a.number - b.number;

/** True when there is an answer that a change could affect. */
export const hasAnswers = (facts) =>
  facts.threats.some(isAnswered) || Object.values(facts.modules).some((m) => m.state !== 'none');

/**
 * What the stored catalogue state says after an update.
 * catalogue = { recorded: version of the last change of the assessment or '', current: version in use,
 *               own: true for an own catalogue, merged: [{ from: key, to: key }], measures: [threat key],
 *               changed: [threat key] }
 *  merged: rated threats that the catalogue has merged into another one; measures: threats with an
 *  adopted recommendation that the catalogue no longer contains; changed: threats with an adopted
 *  recommendation that asks for something different since.
 * @returns 'unknown' no state recorded | 'own' | 'same' | 'changed'
 */
export function catalogueState({ recorded = '', current = '', own = false } = {}) {
  if (own) return 'own';
  if (!recorded) return 'unknown';
  return recorded === current ? 'same' : 'changed';
}

/**
 * The points a change affects.
 * @param {object} facts facts() of the open assessment
 * @param {object} o
 * @param {string} o.kind one of REVIEW_KINDS
 * @param {string} [o.option] option of the system profile, or the key of the threat of an incident
 * @param {object} [o.block] oversight block (evidence)
 * @param {object} [o.profile] stored system profile
 * @param {Array<{from: string, to: string, strength: number}>} [o.edges] "enables" relations by key
 * @param {(threat: object) => boolean} [o.isStandard] the same threat as in the shipped catalogue
 * @param {object} [o.catalogue] see catalogueState()
 * @param {string} [o.changedAt] day of the change: evidence from that day on stays valid
 * @param {Set<string>} [o.skip] keys of items the user takes out: their measures need no new evidence
 * @param {string[]} [o.added] keys of threats the user adds, meant for the unassigned ones
 * @returns {{ ready: boolean, items: object[], open: { threats: string[], modules: string[] },
 *   unassigned: string[] }} ready: false while the option is missing.
 *   Items: rating again (highest residual risk first), relevance (by number), evidence, legal.
 */
export function previewReview(facts, o) {
  const {
    kind,
    option = '',
    block = emptyOversight(),
    profile = null,
    edges = [],
    isStandard = (th) => !th.custom,
    catalogue = {},
    changedAt = '',
    skip = new Set(),
    added = [],
  } = o;
  const none = { ready: false, items: [], open: { threats: [], modules: [] }, unassigned: [] };
  if (!REVIEW_KINDS.includes(kind)) return none;
  const all = [...facts.threats].sort(byNumber);
  const byKey = new Map(all.map((th) => [th.key, th]));
  const axis = REVIEW_AXIS[kind];
  if (axis && !optionById(axis, option)) return none;
  if (kind === 'incident' && !byKey.has(option)) return none;

  const found = new Map(); // threat key → { reason, params }
  const add = (key, reason, params = {}) => {
    if (byKey.has(key) && !found.has(key)) found.set(key, { reason, params });
  };
  const related = (key, direction) =>
    edges.filter((e) => e[direction] === key && counts(e));

  if (axis) {
    const reasons = profileReasons(facts, { axis, option, profile, isStandard });
    for (const [key, reason] of reasons) add(key, reason, { option });
    // A newly recommended threat of the architecture makes the threats it enables more likely.
    if (axis === 'arch')
      for (const th of all.filter((x) => x.relevant === true)) {
        const cause = related(th.key, 'to')
          .filter((e) => reasons.get(e.from) === 'profileNew')
          .sort((a, b) => weight(b) - weight(a) || Number(a.from) - Number(b.from))[0];
        if (cause) add(th.key, 'enabledBy', { threat: cause.from });
      }
  }
  if (kind === 'incident') {
    add(option, 'incident');
    for (const e of related(option, 'to')) add(e.from, 'incidentCause', { threat: option });
    for (const e of related(option, 'from'))
      if (byKey.get(e.to)?.relevant === true) add(e.to, 'incidentEffect', { threat: option });
  }
  if (kind === 'regular') for (const th of all.filter(needsDecision)) add(th.key, 'regular');
  if (kind === 'catalogue') {
    for (const { from, to } of catalogue.merged || []) add(to, 'catalogueMerged', { from });
    for (const key of catalogue.measures || []) add(key, 'catalogueMeasure');
    for (const key of catalogue.changed || []) add(key, 'catalogueChanged');
    // New threats of the catalogue have no decision yet, so they are the subject here, not "open anyway".
    if (found.size || catalogueState(catalogue) === 'changed')
      for (const th of all)
        if (!th.custom && !isAnswered(th)) add(th.key, 'catalogueOpen');
  }
  for (const entry of REVIEW_LINES[kind]) {
    if (!lineApplies(entry, option)) continue;
    for (const th of all) {
      const listed = isStandard(th) && entry.threats.includes(th.id);
      if (!listed && !entry.groups.includes(th.groupId)) continue;
      if (entry.relevantOnly && th.relevant === false) continue;
      add(th.key, entry.reason, axis ? { option } : {});
    }
  }
  const noChange = ['catalogue', 'regular'].includes(kind);
  const unassigned =
    noChange
      ? []
      : all
          .filter((th) => !isStandard(th) && !found.has(th.key) && isAnswered(th))
          .map((th) => th.key);
  for (const key of added) if (unassigned.includes(key)) add(key, 'manual');

  const threats = all.filter((th) => found.has(th.key));
  const point = (type) => (th) => ({ type, ref: th.key, ...found.get(th.key) });
  const asked = (th) => isAnswered(th) || kind === 'catalogue';
  const assessment = threats
    .filter(isRated)
    .sort(byRisk)
    .map((th) => {
      const item = point('assessment')(th);
      return { ...item, params: { ...item.params, score: th.residual.score } };
    });
  const relevance = threats
    .filter((th) => !isRated(th) && asked(th))
    .map(point('relevance'));

  // Highest residual risk first, so evidence names the threat that depends on it most.
  const affected = assessment.filter((item) => !skip.has(itemKey(item))).map((item) => item.ref);
  const outdated = (m) => {
    const checkedAt = currentEvidence(block, m.id)?.checkedAt;
    return !checkedAt || !changedAt || checkedAt < changedAt;
  };
  const evidence =
    noChange
      ? []
      : facts.measures
          .filter((m) => ['effective', 'partial'].includes(evidenceStatus(block, m, facts)) && outdated(m))
          .map((m) => ({ m, threat: affected.find((key) => m.threatKeys.includes(key)) }))
          .filter((x) => x.threat)
          .map(({ m, threat }) => ({
            type: 'evidence',
            ref: m.id,
            reason: 'evidence',
            params: { threat },
          }));

  const started = (ref) => facts.modules[ref.split('.')[0]]?.state !== 'none';
  const legal = REVIEW_LEGAL[kind];
  return {
    ready: true,
    items: [
      ...assessment,
      ...relevance,
      ...evidence,
      ...legal.filter(started).map((ref) => ({ type: 'legal', ref, reason: 'legal', params: {} })),
    ],
    open: {
      threats: threats.filter((th) => !asked(th)).map((th) => th.key),
      modules: [...new Set(legal.filter((ref) => !started(ref)).map((ref) => ref.split('.')[0]))],
    },
    unassigned,
  };
}

/** Whether the stored profile names the reported option already. */
export function profileHolds(kind, option, profile) {
  const axis = REVIEW_AXIS[kind];
  if (!axis || !optionById(axis, option)) return true;
  const p = normalizeSystemProfile(profile) || emptySystemProfile();
  return p[axis].includes(option) || (axis === 'arch' && effectiveArch(p).includes(option));
}

/**
 * Starts a review with the points of the preview, or adds them to the running one. `excluded`:
 * itemKey → reason. A point taken out stays in the record, but its evidence keeps its validity.
 */
export function beginReview(block, { kind, option, note, changedAt, items, excluded = {} }, ctx) {
  const isOut = (item) => Object.hasOwn(excluded, itemKey(item));
  const put = reviewRunning(block) ? extendReview : startReview;
  const asked = items.filter((item) => !isOut(item));
  const next = put(block, { kind, option, note, changedAt, items: asked }, ctx);
  if (next === block) return block;
  const listed = new Set(next.review.items.map(itemKey));
  const review = normalizeReview({
    ...next.review,
    items: [
      ...next.review.items,
      ...items
        .filter((item) => isOut(item) && !listed.has(itemKey(item)))
        .map((item) => ({
          ...item,
          params: { ...item.params, kind, excluded: excluded[itemKey(item)] },
          done: true,
          doneAt: next.review.startedAt,
        })),
    ],
  });
  return { ...next, review };
}

/** Takes a point back into a running review; its evidence is then due for renewal like the others. */
export function includeItem(block, index, ctx) {
  const next = setReviewItem(block, index, false, ctx);
  const item = block.review?.items[index];
  return next !== block && item.type === 'evidence' ? markForRenewal(next, [item.ref], ctx) : next;
}

/** True when the review date of the release has come and no review was completed since. */
export function reviewDue(block, { today }) {
  const date = block.release?.nextReview;
  if (!date || date > today) return false;
  const done = [...block.reviewHistory, block.review].reduce(
    (last, r) => (r?.completedAt > last ? r.completedAt : last),
    '',
  );
  return !done || localToday(new Date(done)) < date;
}

const DATE_ORDER = ['release', 'decision', 'evidence'];
/**
 * Dates to keep, earliest first: the next review of the release, the end of needed decisions and the end
 * of evidence for the measures a release rests on. The release falls due with the first of them. Entries
 * that a change has overtaken (another risk value, evidence due for renewal) no longer depend on a date.
 * @returns {Array<{ type: string, ref: string, date: string, due: boolean }>} ref: threat key, measure id
 */
export function reviewDates(block, facts) {
  const out = [];
  if (block.release?.nextReview)
    out.push({ type: 'release', ref: '', date: block.release.nextReview });
  for (const { threat, status } of decisionList(block, facts))
    if (!['open', 'superseded', 'abandoned'].includes(status))
      out.push({ type: 'decision', ref: threat.key, date: block.decisions[threat.key].validUntil });
  for (const m of supportingMeasures(facts)) {
    const evidence = currentEvidence(block, m.id);
    if (evidence && ['effective', 'partial', 'expired'].includes(evidenceStatus(block, m, facts)))
      out.push({ type: 'evidence', ref: m.id, date: evidence.validUntil });
  }
  return out
    .map((x) => ({
      ...x,
      // Decisions and evidence count through their last day, a review is due on its day.
      due: x.type === 'release' ? x.date <= facts.today : x.date < facts.today,
    }))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        DATE_ORDER.indexOf(a.type) - DATE_ORDER.indexOf(b.type) ||
        a.ref.localeCompare(b.ref, 'en', { numeric: true }),
    );
}
