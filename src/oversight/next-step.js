// The next step of the open assessment across all areas, and the state of the three cards that lead
// from the result to the release. Pure rules over the oversight block, facts() and the proposals of the
// modules; the overview only translates the codes.
//
// A proposal is what a module suggests as its own next step:
//   { module, stage?, priority, text, label, route }
// `priority` follows the contract of the modules: 1 urgent … 4 open work … 9 optional. `stage` places a
// proposal in the ranking directly; without it the ranking follows from the priority and from whether
// the module is done.
import { decisionList, decisionProgress } from './decisions.js';
import { currentEvidence, evidenceStatus, unsupportedReductions } from './evidence.js';
import {
  conditionsMet,
  releaseChanged,
  releaseChecks,
  releaseDueOn,
  releaseScope,
  releaseStatus,
} from './release.js';
import { reviewProgress, reviewRunning } from './review.js';
import { reviewDue } from './review-rules.js';

const URGENT = 1;
const OPEN_WORK = 4;
const RELEASE_ROUTE = 'freigabe?tab=release';
const LEGAL_MODULES = [
  { key: 'euAiAct', module: 'euAiAct', route: 'kivo/einstufung' },
  { key: 'gdpr', module: 'dsgvo', route: 'dsgvo/bericht' },
];

const own = (code, params, route) => ({ code, params, route });
const adopt = (p) => p && { module: p.module, text: p.text, label: p.label, route: p.route };
const byPriority = (a, b) => (a.priority || 9) - (b.priority || 9);
const isDone = (facts, module) =>
  LEGAL_MODULES.every((m) => m.module !== module || facts.modules[m.key].done);

const unrated = (panel) => panel.status !== 'assessed';
const openThreats = (facts) =>
  facts.threats.filter(
    (th) =>
      (th.relevant !== true && th.relevant !== false) ||
      (th.relevant === true && (unrated(th.inherent) || unrated(th.residual))),
  );
/**
 * Legal checks that were started while no threat has been looked at, as in a package without the
 * threats: this work is finished first.
 */
const startedLegal = (facts) =>
  facts.threats.every((th) => th.relevant !== true && th.relevant !== false)
    ? LEGAL_MODULES.filter(({ key }) => {
        const { done, state } = facts.modules[key];
        return !done && state !== 'none';
      })
    : [];
const implemented = (facts) =>
  facts.measures.filter((m) => ['implemented', 'verified'].includes(m.status));
const withoutEvidence = (block, facts) =>
  implemented(facts).filter((m) =>
    // Checked as ineffective and put in place again: it waits for its new check.
    ['open', 'renew', 'expired', 'ineffective'].includes(evidenceStatus(block, m, facts)),
  );

/**
 * Measures checked as ineffective on which a lowered residual risk still rests, the one behind the
 * highest residual risk first. Reopened measures count, and those given up without another in place.
 */
function failedSupport(block, facts) {
  const failed = facts.measures.filter(
    (m) =>
      evidenceStatus(block, m, facts) === 'ineffective' ||
      currentEvidence(block, m.id)?.result === 'ineffective',
  );
  const found = unsupportedReductions(block, facts)
    .sort((a, b) => b.residual.score - a.residual.score || a.number - b.number)
    .flatMap((th) => failed.filter((m) => m.threatKeys.includes(th.key)));
  return [...new Set(found)];
}

function ineffective({ block, facts }) {
  const measures = failedSupport(block, facts);
  if (!measures.length) return null;
  const [first] = measures;
  return own(
    'ineffective',
    { n: measures.length, title: first.title },
    `massnahmen?m=${encodeURIComponent(first.id)}`,
  );
}

function review({ block }) {
  if (!reviewRunning(block)) return null;
  const { open } = reviewProgress(block.review);
  return open
    ? own('review', { n: open }, 'ueberpruefung')
    : own('reviewComplete', {}, 'ueberpruefung');
}

function decision({ block, facts }) {
  const { open } = decisionProgress(block, facts);
  if (!open.length) return null;
  const all = (status) => open.every((x) => x.status === status);
  const levels = new Set(open.map((x) => x.threat.residual.level));
  return own(
    all('expired') ? 'decisionExpired' : all('superseded') ? 'decisionSuperseded' : 'decision',
    { n: open.length, level: levels.size > 1 ? 'mixed' : [...levels][0] },
    `freigabe?t=${open[0].threat.number}`,
  );
}

const isProhibited = ({ modules: { euAiAct } }) => euAiAct.done && euAiAct.result === 'prohibited';
/** A prohibited practice can only be refused; once that is recorded, nothing is left to do here. */
function prohibited({ block, facts }) {
  if (!isProhibited(facts) || block.release?.type === 'refused') return null;
  return own('prohibited', {}, RELEASE_ROUTE);
}

function legal({ facts, proposals }) {
  const started = startedLegal(facts);
  const open = started.length ? started : LEGAL_MODULES.filter((m) => !facts.modules[m.key].done);
  const proposal = proposals.find(
    (p) => p.priority < 8 && open.some((m) => m.module === p.module),
  );
  return adopt(proposal) || (open.length ? own(open[0].key, {}, open[0].route) : null);
}

// A release can end before its review date, when a decision or evidence it rests on runs out.
const lapsed = (block, facts) => block.release.nextReview > facts.today;

/**
 * State of the release for the head of the overview: releaseStatus(), with the cause of a release that
 * ended before its review date: 'decisionEnded', 'dutyOpen' or 'evidenceEnded' instead of 'due'. A system
 * that is classified as a prohibited practice since its release is 'barred': it can only be refused.
 */
export function releaseState(block, facts) {
  const status = releaseStatus(block, facts);
  if (!['none', 'refused'].includes(status) && isProhibited(facts)) return 'barred';
  if (status !== 'due' || !lapsed(block, facts)) return status;
  if (decisionProgress(block, facts).open.length) return 'decisionEnded';
  return facts.modules.euAiAct.open ? 'dutyOpen' : 'evidenceEnded';
}

/** A further measure works, but the residual risk is still the one from before. */
function rating({ block, facts }) {
  const works = (id) => {
    const measure = facts.measures.find((m) => m.id === id);
    return !!measure && evidenceStatus(block, measure, facts) === 'effective';
  };
  const lowered = decisionList(block, facts).filter(
    ({ threat, status }) => status === 'treat' && works(block.decisions[threat.key].measureId),
  );
  if (!lowered.length) return null;
  return own('rating', { n: lowered.length }, `risiko/bedrohungen?t=${lowered[0].threat.number}`);
}

function release({ block, facts }) {
  const scope = releaseScope(releaseChecks(block, facts));
  switch (releaseStatus(block, facts)) {
    case 'none':
      return own(
        scope === 'conditional' ? 'releaseConditional' : 'release',
        {},
        RELEASE_ROUTE,
      );
    case 'refused':
      return own(
        releaseChanged(block, facts) ? 'refusedChanged' : 'refused',
        {},
        RELEASE_ROUTE,
      );
    case 'changed':
      return own('releaseChanged', {}, RELEASE_ROUTE);
    case 'due':
      if (
        lapsed(block, facts) &&
        (facts.modules.euAiAct.open || withoutEvidence(block, facts).length)
      )
        return null;
      return reviewDue(block, facts)
        ? own('releaseDue', {}, 'ueberpruefung')
        : own('releaseReviewed', {}, RELEASE_ROUTE);
    case 'conditional':
      return conditionsMet(block, facts) ? own('releaseFree', {}, RELEASE_ROUTE) : null;
    default:
      return null;
  }
}

function evidence({ block, facts }) {
  const missing = withoutEvidence(block, facts);
  if (!missing.length) return null;
  const expired = missing.every((m) => evidenceStatus(block, m, facts) === 'expired');
  return own(
    expired ? 'evidenceExpired' : 'evidence',
    { n: missing.length },
    `massnahmen?nachweis=${expired ? 'due' : 'unproven'}`,
  );
}

const staged = (id) => ({ proposals }) => adopt(proposals.find((p) => p.stage === id));

/**
 * The ranking, most urgent first. The first stage with something open is the next step. The report is
 * last: it is never proposed while a decision, a condition of the release or evidence is open.
 */
export const STAGES = Object.freeze([
  // The system is classified as a practice that must not be used.
  { id: 'prohibited', step: prohibited },
  // Required details of the system are missing.
  { id: 'details', step: staged('details') },
  // Threats without a decision on relevance or without a rating, reductions without a measure.
  {
    id: 'assessment',
    step: (x) => {
      if (startedLegal(x.facts).length) return null;
      const n = openThreats(x.facts).length;
      return staged('assessment')(x) || (n ? own('assessment', { n }, 'risiko/bedrohungen') : null);
    },
  },
  // A lowered residual risk rests on a measure that was checked as ineffective.
  { id: 'ineffective', step: ineffective },
  // A review after a change is running.
  { id: 'review', step: review },
  // A high or critical residual risk has no valid decision.
  { id: 'decision', step: decision },
  // Measures past their date.
  {
    id: 'overdue',
    step: (x) =>
      staged('overdue')(x) || adopt(x.proposals.find((p) => !p.stage && p.priority === URGENT)),
  },
  // The EU AI Act check or the GDPR check is not done.
  { id: 'legal', step: legal },
  // The residual risk of a decision can be rated again, now with the measure that was agreed.
  { id: 'rating', step: rating },
  // The release is missing, refused, due, was given for another state or no longer needs conditions.
  { id: 'release', step: release },
  // Implemented measures without valid evidence, or past the date of their check.
  { id: 'evidence', step: (x) => staged('evidence')(x) || evidence(x) },
  // Open work in a module that is done, duties that already apply first. A release with conditions does
  // not wait for them, so they come after it.
  {
    id: 'duties',
    step: (x) =>
      staged('duties')(x) ||
      adopt(
        x.proposals.find((p) => !p.stage && p.priority <= OPEN_WORK && isDone(x.facts, p.module)),
      ),
  },
  // No earlier version to compare later changes with.
  { id: 'baseline', step: staged('baseline') },
  {
    id: 'report',
    step: ({ block, facts }) =>
      own(
        block.release?.type === 'conditional' ? 'reportConditional' : 'report',
        { date: block.release?.nextReview ? releaseDueOn(block, facts) : '' },
        'export',
      ),
  },
]);

/**
 * The one next step: { stage, code, params, route } for a step of the ranking itself, or
 * { stage, module, text, label, route } for the proposal of a module.
 */
export function nextStep(block, facts, proposals = []) {
  const context = { block, facts, proposals: proposals.filter(Boolean).sort(byPriority) };
  for (const { id, step } of STAGES) {
    const found = step(context);
    if (found) return { stage: id, ...found };
  }
  return null;
}

// ── The cards ──────────────────────────────────────────────────────────────
const card = (id, code, tone, params, route) => ({ id, code, tone, params, route });

function decideCard(block, facts, waiting) {
  if (waiting && !Object.keys(block.decisions).length)
    return card('decide', 'later', 'neutral', {}, null);
  const { total, decided, open } = decisionProgress(block, facts);
  const params = { open: open.length, done: decided, total };
  if (open.length) return card('decide', 'open', waiting ? 'neutral' : 'warn', params, 'freigabe');
  return card('decide', total ? 'done' : 'none', waiting ? 'neutral' : 'ok', params, 'freigabe');
}

function proveCard(block, facts, waiting) {
  if (waiting && !Object.keys(block.evidence).length)
    return card('prove', 'later', 'neutral', {}, null);
  const measures = implemented(facts);
  const total = measures.length;
  const done = measures.filter((m) => evidenceStatus(block, m, facts) === 'effective').length;
  // Checked as ineffective counts whatever its status is now: it never hides behind "all proven".
  const bad = new Set([
    ...failedSupport(block, facts),
    // Put in place again, it waits for its new check and counts as not proven.
    ...facts.measures.filter(
      (m) => evidenceStatus(block, m, facts) === 'ineffective' && !measures.includes(m),
    ),
  ]).size;
  if (bad)
    return card(
      'prove',
      'ineffective',
      waiting ? 'neutral' : 'warn',
      { open: bad, done, total },
      'massnahmen?nachweis=gaps',
    );
  if (!total) return card('prove', 'none', 'neutral', {}, 'massnahmen');
  const missing = withoutEvidence(block, facts).length;
  const params = { open: missing || total - done, done, total };
  if (done === total) return card('prove', 'done', 'ok', params, 'massnahmen');
  return card(
    'prove',
    missing ? 'open' : 'weak',
    waiting ? 'neutral' : 'warn',
    params,
    `massnahmen?nachweis=${missing ? 'unproven' : 'gaps'}`,
  );
}

function keepCard(block, facts, waiting) {
  if (reviewRunning(block)) {
    const progress = reviewProgress(block.review);
    return card('keep', progress.open ? 'open' : 'complete', 'warn', progress, 'ueberpruefung');
  }
  if (waiting && !block.release && !block.review)
    return card('keep', 'later', 'neutral', {}, null);
  const date = block.release?.nextReview ? releaseDueOn(block, facts) : '';
  if (!date) return card('keep', 'none', 'neutral', {}, 'ueberpruefung');
  return date <= facts.today
    ? card('keep', 'due', 'warn', { date }, 'ueberpruefung')
    : card('keep', 'date', 'neutral', { date }, 'ueberpruefung');
}

/**
 * State of the cards "decide", "prove" and "keep": { id, code, tone, params, route }. While threats are
 * still open and nothing is recorded, a card has the code 'later' and no target: it only explains what
 * follows. With records it shows them, in a neutral tone until the assessment is complete.
 */
export function pathCards(block, facts) {
  const waiting = openThreats(facts).length > 0;
  return [
    decideCard(block, facts, waiting),
    proveCard(block, facts, waiting),
    keepCard(block, facts, waiting),
  ];
}
