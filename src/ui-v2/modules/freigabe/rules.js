// Rules of the view "Decision & release" on top of src/oversight/: form values, end of a release,
// decisions a release note names, state in the navigation. Pure functions, tested in Node.
import { addMonths } from '../../../oversight/dates.js';
import {
  DECISION_DEFAULT_MONTHS,
  DECISION_MAX_MONTHS,
  checkDecision,
  decisionList,
  decisionProgress,
} from '../../../oversight/decisions.js';
import { releaseState } from '../../../oversight/next-step.js';
import { releaseChecks, releaseDueOn, releaseStatus } from '../../../oversight/release.js';

// ── Decision form ───────────────────────────────────────────────────────────
// A measure is chosen by the place it comes from: "cat:" catalogue, "own:" portfolio profile,
// "reg:" register.
const SOURCE = /^(cat|own|reg):(.+)$/;
export function measureChoice(value) {
  const [, source = '', id = ''] = SOURCE.exec(String(value || '')) || [];
  return { source, id };
}

/** Values of the form: empty, or those of a recorded decision that is changed. */
export function decisionForm(decision, { today }) {
  const proposal = addMonths(today, DECISION_DEFAULT_MONTHS);
  const d = decision || {};
  const usable = d.validUntil > today && d.validUntil <= addMonths(today, DECISION_MAX_MONTHS);
  return {
    type: d.type || '',
    decidedBy: d.decidedBy || '',
    role: d.role || '',
    validUntil: usable ? d.validUntil : proposal,
    reason: d.type === 'accept' ? d.reason || '' : '',
    conditions: d.conditions || '',
    limits: d.type === 'restrict' ? d.reason || '' : '',
    measure: d.measureId ? `reg:${d.measureId}` : '',
    owner: '',
    others: [],
  };
}

const TEXTS = ['decidedBy', 'role', 'reason', 'conditions', 'limits', 'owner'];
/** Whether a form holds text that somebody entered; what a recorded entry filled in does not count. */
export const isTyped = (form, start) =>
  TEXTS.some((k) => form?.[k]?.trim() && form[k].trim() !== (start?.[k] || '').trim());

/**
 * The same for the release form: { release, releaseStart }. Conditions and the reason of a refusal are two
 * texts in one field; the one that is not shown stays in releaseStart.texts and counts as well.
 */
export function isReleaseTyped({ release, releaseStart: start }) {
  if (!release) return false;
  const texts = { ...start?.texts, [start?.textOf || 'conditions']: release.conditions };
  const own = { conditions: start?.conditions };
  return (
    isTyped({ ...release, conditions: '' }, start) ||
    Object.entries(texts).some(([k, text]) => isTyped({ conditions: text }, { conditions: own[k] }))
  );
}

/**
 * Threats of a decision form whose rating is not the one the entries were made for: [{ threat, from }],
 * `from` is { score, modelId }. Notes the rating of every threat in `decision.ratings`: as long as
 * nothing was entered it is the current one, afterwards that of the first entry or of the selection.
 */
export function changedRatings(decision, threats, { modelId }) {
  const typed = isTyped(decision.values, decision.start);
  decision.ratings = Object.fromEntries(
    threats.map(({ key, residual }) => [
      key,
      (typed && decision.ratings[key]) || { score: residual.score, modelId },
    ]),
  );
  return threats
    .map((threat) => ({ threat, from: decision.ratings[threat.key] }))
    .filter(({ threat, from }) => from.score !== threat.residual.score || from.modelId !== modelId);
}

/** What a decision records: only the entries that belong to its kind. */
export function decisionInput(form) {
  const input = {
    type: form.type,
    decidedBy: form.decidedBy,
    role: form.role,
    validUntil: form.validUntil,
  };
  if (form.type === 'accept') return { ...input, reason: form.reason, conditions: form.conditions };
  if (form.type === 'restrict') return { ...input, reason: form.limits };
  const { source, id } = measureChoice(form.measure);
  if (!id) return input;
  return source === 'reg' ? { ...input, measureId: id } : { ...input, mitigationId: id };
}

/** Errors of the form: [{ field, code }] with the names of the form fields. */
export function decisionErrors(form, { today }) {
  const field = (name) =>
    name === 'mitigationId'
      ? 'measure'
      : name === 'reason' && form.type === 'restrict'
        ? 'limits'
        : name;
  return checkDecision(decisionInput(form), { today }).map((e) => ({ ...e, field: field(e.field) }));
}

// ── Release ─────────────────────────────────────────────────────────────────
/** Recorded decisions on risks that need none (any more): [{ key, decision }]. */
export function otherDecisions(block, facts) {
  const listed = new Set(decisionList(block, facts).map((x) => x.threat.key));
  return Object.entries(block.decisions)
    .filter(([key]) => !listed.has(key))
    .map(([key, decision]) => ({ key, decision }))
    .sort((a, b) => Number(a.key) - Number(b.key));
}

// ── Navigation ──────────────────────────────────────────────────────────────
/** State of the navigation entry: { state, p?, key, params? }; `key` names the text. */
export function navStatus(block, facts) {
  const progress = decisionProgress(block, facts);
  if (progress.open.length)
    return {
      state: 'attn',
      key: 'progress',
      params: { decided: progress.decided, total: progress.total },
    };
  const status = releaseStatus(block, facts);
  if (status === 'released' || status === 'conditional')
    return { state: 'done', key: status, params: { date: releaseDueOn(block, facts) } };
  if (status !== 'none') return { state: 'attn', key: releaseState(block, facts) };
  if (progress.total) return { state: 'part', p: 75, key: 'releaseOpen' };
  const { ok } = releaseChecks(block, facts).find((c) => c.id === 'threats');
  return { state: 'none', key: ok ? 'releaseOpen' : 'afterRating' };
}
