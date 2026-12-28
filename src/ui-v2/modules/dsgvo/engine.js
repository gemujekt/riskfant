// DSGVO-Check · model layer. Everything legal or evaluative comes from the shared modules
// (data/dsgvo/*, services/scoring.js, gdpr-ropa, obligations, compliance state, crosswalk, FRIA bridge,
// dsfa-presentation). This file only assembles those results for the views and computes "what does
// this answer cause" by evaluating the engine with and without the answer (difference).
// The presentation glue here (progress, snapshot, completion note, answer tone) contains no legal rule.
import {
  gdpr as G,
  gdprObligations as OB,
  gdprScoring as SC,
  gdprRopa as RO,
  gdprNorm,
  localizeDsgvoArticleRef,
  dsfaBannerModel,
  dsfaMethodModel,
  t,
  tFor,
} from '../../lib/rkf.js';
import { runtimeText } from '../../../core/runtime-i18n.js';
import { lang } from '../../lib/lang.js';
import { fmtDate } from '../../lib/dom.js';
import { articleRef } from '../../lib/article-ref.js';
import { migrateGdprAnswers } from '../../../core/dsgvo-state.js';
import { gdprCompletionChange, isGdprFingerprint } from '../../../core/gdpr-completion.js';
import { actionI18nKey } from '../../../data/dsgvo/actions.js';
import { visibleGdprAnswers } from '../../../data/dsgvo/visible-answers.js';
import { GDPR_GAP_DUTIES, flagAppliesToRole } from '../../../data/dsgvo/duty-roles.js';
import { offeredOptions } from '../../../data/dsgvo/questions.js';
import {
  deriveGdprFindings,
  gdprDsfaState,
  gdprDsfaInPlaceExplanation,
  gdprRiskNoteKeys,
  GDPR_CHECKPOINT_LABEL_KEYS,
  DSFA_CONTENT_IDS,
} from '../../../export/gdpr-findings.js';
import { MUSS_LISTE, mussListeQuestionId } from '../../../data/dsgvo/muss-liste.js';
import {
  resolveMussListeTitle,
  resolveMussListeCitation,
  resolveMussListeMatches,
} from '../../../data/dsgvo/muss-liste-i18n.js';
import { buildWp248Rows } from '../../../data/dsgvo/wp248-criteria.js';
import {
  GDPR_CONTROL_STATUS,
  getGdprControl,
  setGdprControl,
  summarizeGdprCompliance,
  summarizeGdprRequirements,
  normalizeGdprComplianceState,
} from '../../../core/dsgvo-compliance-state.js';
import { buildGdprCrosswalkModel } from '../../../steps/gdpr-crosswalk-panel.js';
import { aiActSide, obligationIdsOf } from './crosswalk-ai.js';
import { openQuestionOfStoredCheck } from '../../../core/eu-ai-act-questionnaire-revision.js';
import { isSectionBOnly } from '../../../data/eu-ai-act/high-risk-start.js';
import { resolveFriaApplicabilityFromSlice } from '../../../data/eu-ai-act/fria.js';
import { localizedDpiaExplanationFor } from '../../../export/pdf/report-shared.js';
import { isDsfaMussListeEnabled } from '../../../core/dsfa-muss-liste-flag.js';
import { plausibilityFindings, findingQuestions } from './plausibility.js';

/**
 * State of an obligation block with the same counting as the role line:
 * only applicable requirements in the denominator, fulfilled means
 * fulfilled with evidence. View and report both use this function.
 */
export function obligationBlockCount(compliance, blk) {
  const s = summarizeGdprRequirements(compliance, blk?.requirements || []);
  return { done: s.evidencedFulfilled, total: s.applicable };
}

/** Sentence for the block state, without fraction notation and without "0 von 0". */
export function obligationBlockCountText(compliance, blk, T, state = '') {
  const { done, total } = obligationBlockCount(compliance, blk);
  if (!total)
    return T(state ? 'v2.dsgvo.obl.blockStateNone' : 'v2.dsgvo.obl.blockCountNone', { state });
  return T(state ? 'v2.dsgvo.obl.blockState' : 'v2.dsgvo.obl.blockCount', { state, done, total });
}

/**
 * Checkpoints against a duty that is reported as fulfilled: the obligations status and the answers of
 * the same assessment say different things. Empty while nothing in the block is reported as fulfilled.
 */
export const obligationGaps = (m, blk) =>
  blk.requirements.some(
    (r) => getGdprControl(m.compliance, r.controlId).status === GDPR_CONTROL_STATUS.fulfilled,
  )
    ? m.checkpoints.filter((flag) => GDPR_GAP_DUTIES[flag]?.includes(blk.id))
    : [];

export {
  GDPR_CONTROL_STATUS,
  getGdprControl,
  setGdprControl,
  normalizeGdprComplianceState,
  MUSS_LISTE,
  mussListeQuestionId,
  resolveMussListeTitle,
  resolveMussListeCitation,
};

/** Runtime translation with {de,en} fallback (core/runtime-i18n.js). */
// Shared app texts that need different wording in the interface (title case in English, English
// citation style or step numbers in German, missing singular) are overridden by the keys
// "v2.dsgvo.app.<app key>" in i18n/ui-v2/dsgvo.js; every other key falls through to the app text unchanged.
const override = (key, params) => {
  if (!key) return '';
  const k = `v2.dsgvo.app.${key}`;
  const v = t(k, params);
  return v && v !== k ? v : '';
};
export const tr = (key, fallback = '', params) =>
  override(key, params) || runtimeText(key, fallback, params);
export const fb = (de, en) => ({ de, en });
// German citations in German: the catalogues partly cite in English style ("Art. 5(1)(b)",
// "Art. 32(1)(b)-(d)", "EDPB"). Display only; the stored values stay as they are.
const deCite = (s) =>
  String(s || '')
    .replace(
      /\bArt\.\s?(\d+[a-z]?)\((\d+)\)\(([a-z])\)\s?[-–]\s?\(([a-z])\)/g,
      'Art. $1 Abs. $2 lit. $3 bis $4',
    )
    // "Art. 9(2)(a),(g)" and "Art. 5(1)(c)(d)": two letters of one paragraph.
    .replace(
      /\bArt\.\s?(\d+[a-z]?)\((\d+)\)\(([a-z])\)(?:,\s?|\s?)\(([a-z])\)/g,
      'Art. $1 Abs. $2 lit. $3 und $4',
    )
    // "Art. 6(1)(e/f)": either letter.
    .replace(
      /\bArt\.\s?(\d+[a-z]?)\((\d+)\)\(([a-z])\/([a-z])\)/g,
      'Art. $1 Abs. $2 lit. $3 oder $4',
    )
    .replace(/\bArt\.\s?(\d+[a-z]?)\((\d+)\)\(([a-z])\)/g, 'Art. $1 Abs. $2 lit. $3')
    // "Art. 33(2)-(3)": paragraph range.
    .replace(/\bArt\.\s?(\d+[a-z]?)\((\d+)\)\s?[-–]\s?\((\d+)\)/g, 'Art. $1 Abs. $2 bis $3')
    // Art. 4 holds definitions: "Art. 4(7)" is number 7, not a paragraph.
    .replace(/\bArt\.\s?4\((\d+)\)/g, 'Art. 4 Nr. $1')
    .replace(/\bArt\.\s?(\d+[a-z]?)\((\d+)\)/g, 'Art. $1 Abs. $2')
    .replace(/\bEDPB\b/g, 'EDSA');
// English references: connecting words the app's localizer leaves in German ("(bis 19.11.2026)",
// "EDPB-Stellungnahme", "Art. 28(2), Abs. 4", "Art. 28(3)(e), f", "§ 31 BDSG").
const enCite = (s) =>
  String(s || '')
    .replace(/\(bis\s/g, '(until ')
    .replace(/\(ab\s/g, '(from ')
    .replace(/\b(?:EDPB|EDSA)-Stellungnahme\b/g, 'EDPB Opinion')
    .replace(/\b(?:EDPB|EDSA)-Leitlinien\b/g, 'EDPB Guidelines')
    .replace(/(\(\d+\)),\s?Abs\.\s?(\d+)\b/g, '$1 and ($2)')
    .replace(/(\([a-z]\)),\s?([a-z])(?=$|[,;)])/g, '$1 and ($2)')
    .replace(/\bDSK-Muss-Liste Nr\.\s?(\d+)/g, 'DSK must-list No. $1')
    .replace(/§\s?(\d+[a-z]?)\s+BDSG\b/g, 'Section $1 BDSG');
// Units that never break apart inside references: "§ 37a", "WP 248", "37a BDSG", "Art. 35(7)(d)".
// (The shared rule set in lib/dom.js KEEP has no rule for these; display only, stored values unchanged.)
const keepRefs = (s) =>
  String(s ?? '')
    .replace(/\)\(/g, ')\u2060(')
    .replace(/§\s+(\d)/g, '§\u00a0$1')
    .replace(/\b(WP|Section)\s+(\d)/g, '$1\u00a0$2')
    .replace(/(\d[a-z]?)\s+(BDSG|DSGVO|GDPR)\b/g, '$1\u00a0$2');
/** Display text: no spaced hyphen as a dash ("WP248 rev.01 - DSFA-Kriterien"), references kept whole. */
export const dispText = (s) =>
  keepRefs(
    String(s ?? '')
      // German texts name the board in German (EDSA), as the citations do.
      .replace(/\bEDPB\b/g, (m) => (lang() === 'en' ? m : 'EDSA'))
      .replace(/(?<!\s)\s+-\s+/g, (m, at, all) => {
        const lead = all.slice(0, at);
        return lead.length <= 48 && !lead.includes(',') ? ': ' : ', ';
      }),
  );
export const artRef = (v) =>
  keepRefs(lang() === 'en' ? enCite(articleRef(v)) : deCite(articleRef(v)));
/** Percentage in the interface language: "100 %" in German, "100%" in English. */
export const pctText = (n) => (lang() === 'en' ? `${n}%` : `${n} %`);
/** Free catalogue text with citations (ROPA values, descriptions): German citation style in German. */
export const citeText = (v) => dispText(lang() === 'en' ? enCite(v) : deCite(v));
const tx = (key, fallback) => {
  const v = key ? override(key) || t(key) : '';
  return v && v !== key ? v : fallback || '';
};

// ── Catalogue ──────────────────────────────────────────────────────────────
export const SECTION_KEYS = Object.keys(G.SEC_META);
export const SECTION_BY_KEY = new Map(G.SECTIONS.map((s) => [s.key, s]));

/** All questions, flat, with section and position number. */
export const QUESTIONS = G.SECTIONS.flatMap((s) =>
  s.questions.map((q, i) => ({
    q,
    sec: s.key,
    no: i + 1,
  })),
);
export const Q_BY_ID = new Map(QUESTIONS.map((e) => [e.q.id, e]));
// Section titles read through the interface overrides as well (e.g. no "TOMs" as a label).
export const secTitle = (k) => G.secTitle(k, (key) => override(key) || t(key));
// Section reference in words (the catalogue tag reads "S2"; the interface shows no codes as labels).
export const secTag = (k) => t('v2.dsgvo.ref.section', { n: SECTION_KEYS.indexOf(k) + 1 });
/** Question reference in words, e.g. "Abschnitt 2, Frage 3". */
export const qRef = (e) => t('v2.dsgvo.ref.question', { section: secTag(e.sec), no: e.no });
export const secIntro = (s) => (s.introKey ? tr(s.introKey, fb(s.intro || '', '')) : s.intro || '');
export const qText = (q) => tx(q.textKey, q.text || q.id);
/**
 * Question title next to its reference chip: the must-list titles end with their own list number
 * ("… (DSK-Muss-Liste Nr. 3).", "… (Nr. 1)."), which the chip states as well. Display only.
 */
export const qTitle = (q) =>
  String(q?.id || '').startsWith('dsfa-muss-')
    ? qText(q).replace(
        /(?:(?<!\s)\s+)?\((?:DSK-Muss-Liste |DSK must-list )?(?:Nr|No)\.\s?\d+\)(\.?)\s*$/,
        '$1',
      )
    : qText(q);
export const qHelp = (q) => tx(q.helpKey, q.help || '');
export const optText = (o) =>
  tx(o.labelKey, o.l || o.v) + (o.article ? ` (${artRef(o.article)})` : '');
// Condition hints of the app name questions by their ID ("Daten-2", "Role-1"): shown in words.
const ID_SECTION = {
  scope: 'scope',
  rolle: 'rolle',
  role: 'rolle',
  daten: 'daten',
  data: 'daten',
  rechtsgrund: 'rechtsgrund',
  'legal basis': 'rechtsgrund',
  rechte: 'rechte',
  rights: 'rechte',
  tom: 'tom',
  avv: 'avv',
  dpa: 'avv',
  dsfa: 'dsfa',
  dpia: 'dsfa',
  meldung: 'meldung',
  nachweis: 'nachweis',
};
const idRefs = (s) =>
  String(s || '').replace(
    /\b(?:Antwort auf |answer to )?(Scope|Rolle|Role|Daten|Data|Rechtsgrund|Legal Basis|Rechte|Rights|TOM|AVV|DPA|DSFA|DPIA|Meldung|Nachweis)-(\d+[a-z]?)\b/g,
    (m, name, no) => {
      const e = Q_BY_ID.get(`${ID_SECTION[name.toLowerCase()]}-${no}`);
      return e ? qRef(e) : m;
    },
  );
export const conditionHint = (q) =>
  idRefs(
    tx(q.conditionHintKey, '') ||
      tr(
        'dsgvo.conditionalInactive',
        fb(
          q.conditionHint ||
            'Diese Frage wird aktiv, sobald vorherige Antworten sie relevant machen.',
          'This question becomes active once previous answers make it relevant.',
        ),
      ),
  );
export const articleInfo = (ref) => G.getDsgvoArticleInfo(String(ref || '').trim(), lang());

export function answerLabel(q, v) {
  if (v == null || v === '') return '';
  if (Array.isArray(v))
    return v.map((x) => optText((q.options || []).find((o) => o.v === x) || { v: x })).join(', ');
  if (q.type === 'yesno')
    return v === 'yes'
      ? tr('gdpr.yes', fb('Ja', 'Yes'))
      : v === 'no'
        ? tr('gdpr.no', fb('Nein', 'No'))
        : v === 'na'
          ? tr('gdpr.notApplicable', fb('Nicht anwendbar', 'Not applicable'))
          : String(v);
  const o = (q.options || []).find((x) => x.v === v);
  return o ? optText(o) : String(v);
}

// ── Flags (in inventory order) ─────────────────────────────
// Checkpoint labels (LIVE). The remaining labels use the shared i18n keys (gdpr.flag.*) or DSFA state
// texts; no label text is written here.
// Checkpoint set and labels: the one shared derivation of view and reports (export/gdpr-findings.js).
const LIVE = GDPR_CHECKPOINT_LABEL_KEYS;
const HIDDEN = {
  art22ScoreThirdParty: 'gdpr.flag.art22ScoreThirdParty',
  'dsfa-muss-list-review-open': 'gdpr.muss.reviewOpen',
  'dsfa-presumed-required': 'gdpr.dsfaPresumedRequiredBadge',
  'dsfa-recommended': 'gdpr.dsfaRecommendedBadge',
  'dsfa-review-required': 'gdpr.dsfaReviewRequiredBadge',
  'dsfa-muss-liste': 'gdpr.muss.badge',
};
const FLAG_ORDER = [
  'gdpr-not-applicable',
  'processor-role-gap',
  'joint-controller-arrangement-missing',
  'special-categories',
  'art9-category-unclear',
  'art10',
  'art10-no-basis',
  'art10-basis-unclear',
  'vulnerable',
  'large-scale',
  'art6-no-basis',
  'trainingLegalBasisGap',
  'output-legal-basis-gap',
  'art64CompatibilityGap',
  'art9-no-exception',
  'art9-exception-unvalidated',
  'consent-quality-gap',
  'purpose-limitation-gap',
  'balancing-test-gap',
  'art6-3-basis-gap',
  'information-obligations-gap',
  'data-subject-rights-gap',
  'information-obligations-detail-gap',
  'rights-19-20-gap',
  'right-to-object-gap',
  'art22',
  'art22ScoreThirdParty',
  'art22-no-exception',
  'art22-safeguards-missing',
  'privacy-by-design-gap',
  'privacy-default-gap',
  'security-measures-gap',
  'tom-32-resilience-gap',
  'data-quality-gap',
  'tom-effectiveness-gap',
  'processor-contract-gap',
  'avv-minimum-clauses-missing',
  'third-country',
  'transfer-no-instrument',
  'transfer-art49-derogation',
  'transfer-art49-invalid',
  'transfer-assessment-missing',
  'transfer-supplementary-measures-missing',
  'dsfa-muss-list-review-open',
  'public-area-monitoring',
  'evaluation-based-decision',
  'art36-prior-consultation-required',
  'dsfa-content-description-gap',
  'dsfa-content-necessity-gap',
  'dsfa-content-risk-gap',
  'dsfa-content-measures-gap',
  'dsfa-reevaluation-gap',
  'breach-process-gap',
  'breach-content-gap',
  'breach-data-subject-notification-gap',
  'breach-documentation-gap',
  'processing-record-gap',
  'retention-deletion-gap',
  'accountability-gap',
  'regular-review-gap',
  'large-scale-inconsistent',
  'art22-special-category-invalid',
  'liAssessmentGap',
  'training-balancing-gap',
  'dpo-appointment-duty-review',
  'dsfa-required',
  'dsfa-presumed-required',
  'dsfa-recommended',
  'dsfa-review-required',
  'dsfa-muss-liste',
];

/** Triggers from the catalogue: question impact maps (questionId, answer). */
const TRIGGERS = new Map();
for (const { q } of QUESTIONS)
  for (const [ans, imp] of Object.entries(q.impact || {}))
    for (const f of [].concat(imp)) {
      if (!TRIGGERS.has(f)) TRIGGERS.set(f, []);
      TRIGGERS.get(f).push({ qid: q.id, ans });
    }
// Raised by the scoring from this answer together with the legal basis.
TRIGGERS.set('right-to-object-gap', [{ qid: 'rechte-3', ans: 'no' }]);

export const FLAGS = FLAG_ORDER.map((id) => ({
  id,
  live: Boolean(LIVE[id]),
  // Labels are used inside sentences and lists: no closing full stop of the banner wording.
  label: tx(LIVE[id] || HIDDEN[id], id).replace(/\.$/, ''),
  ampel: SC.getProcessingRiskLevel(new Set([id])),
  triggers: TRIGGERS.get(id) || [],
}));
export const FLAG_BY_ID = new Map(FLAGS.map((f) => [f.id, f]));
/** The given answers (of asked questions) that raise a flag. */
export const activeTriggers = (flag, flat) =>
  (flag?.triggers || []).filter((tg) => String(askedAnswers(flat)[tg.qid]) === tg.ans);

// ── Answers, visibility, progress ─────────────────────────────────────────
export const gdprOf = (doc) => doc?.gdpr || {};
export { offeredOptions };
const offers = (q, value, flat) => offeredOptions(q, flat).some((o) => o.v === value);
const ROLE_OPTION_QUESTIONS = QUESTIONS.filter(({ q }) =>
  (q.options || []).some((o) => typeof o.condition === 'function'),
);
/** Stored answers, without values that belong to an option of another role (the question is open). */
export function flatAnswers(g) {
  const flat = migrateGdprAnswers(Object.assign({}, ...Object.values(g?.sectionAnswers || {})));
  for (const { q } of ROLE_OPTION_QUESTIONS)
    if (q.options.some((o) => o.v === flat[q.id]) && !offers(q, flat[q.id], flat))
      delete flat[q.id];
  return flat;
}
// Answers of asked questions per answer map (the maps of the views are never changed in place).
const askedCache = new WeakMap();
export function askedAnswers(flat) {
  if (!flat || typeof flat !== 'object') return {};
  if (!askedCache.has(flat)) askedCache.set(flat, visibleGdprAnswers(flat));
  return askedCache.get(flat);
}
export function isVisible(q, flat) {
  if (typeof q?.condition !== 'function') return true;
  try {
    return Boolean(q.condition(askedAnswers(flat)));
  } catch {
    return false;
  }
}
const isAnswered = (v) => v !== undefined && v !== '' && !(Array.isArray(v) && v.length === 0);
// Section and overall progress: visible questions only.
export function sectionProgress(sec, g, flat) {
  const ans = askedAnswers(flat);
  const qs = (SECTION_BY_KEY.get(sec)?.questions || []).filter((q) => isVisible(q, flat));
  const answered = qs.filter((q) => isAnswered(ans[q.id])).length;
  return {
    answered,
    total: qs.length,
    percent: qs.length ? Math.round((answered / qs.length) * 100) : 0,
  };
}
export function overallProgress(g, flat) {
  const tot = SECTION_KEYS.reduce(
    (a, s) => {
      const p = sectionProgress(s, g, flat);
      a.answered += p.answered;
      a.total += p.total;
      return a;
    },
    { answered: 0, total: 0 },
  );
  return { ...tot, percent: tot.total ? Math.round((tot.answered / tot.total) * 100) : 0 };
}

// Progress snapshot stored with the slice (sectionScores, totalScore).
export function progressSnapshot(g, flat) {
  const sectionScores = {};
  for (const s of SECTION_KEYS) {
    const p = sectionProgress(s, g, flat);
    sectionScores[s] = {
      score: p.percent,
      weight: 1,
      status: p.total > 0 && p.answered === p.total ? 'complete' : 'incomplete',
    };
  }
  return { sectionScores, totalScore: overallProgress(g, flat).percent };
}
// Completion note: date and completion percentage at the time of completion.
export function finalizedNoteText(g, liveProgress, flat = flatAnswers(g)) {
  const atFinalize = Number.isFinite(Number(g?.totalScore))
    ? Math.round(Number(g.totalScore))
    : liveProgress;
  const d = new Date(g?.finalizedAt || '');
  const date = Number.isNaN(d.getTime()) ? '' : fmtDate(g.finalizedAt);
  const base = tr(
    'gdpr.assessmentCompleteHint',
    'Assessment completed on {date} at {pct}% completion.',
    { date, pct: atFinalize },
  );
  // Answers changed since the completion (stored fingerprint) count like a changed percentage.
  if (!gdprCompletionChange(g, flat, liveProgress).changed) return base;
  return `${base} ${tr('gdpr.assessmentCompleteChanged', 'Changed since then: please complete the assessment again.')}`;
}
/** An unanswered question keeps the DPIA review open (the result is not only incomplete beside it). */
export function openQuestionKeepsReview(flat) {
  const { status, dpia } = evaluate(flat);
  if (status !== 'review-required') return false;
  const asked = askedAnswers(flat);
  return (
    dpia.openFacts.length > 0 ||
    [
      'scope-sector-type',
      'scope-jurisdiction-country',
      ...MUSS_LISTE.map((entry) => mussListeQuestionId(entry.listNo)),
    ].some((id) => !isAnswered(asked[id]) && isVisible(Q_BY_ID.get(id)?.q, flat))
  );
}
export const progressChangedSinceFinal = (g, livePct) =>
  Number.isFinite(Number(g?.totalScore)) &&
  Math.round(Number(livePct)) !== Math.round(Number(g.totalScore));

// ── Engine evaluation (memoised) ──────────────────────────────────────────
const cache = new Map();
export function evaluate(flat) {
  const key = JSON.stringify(flat);
  if (cache.has(key)) return cache.get(key);
  const breakdown = SC.generateScoreBreakdown(flat || {});
  const flags = new Set((breakdown.impactFlags || []).filter((f) => !String(f).includes(':')));
  const dpia = breakdown.dpia || {};
  const status = dpia.status || 'not-required';
  const processing = breakdown.processingRiskLevel || 'not-evaluated';
  // Effective risk level: the breakdown value, otherwise derived from the DPIA status and processing risk.
  const riskLevel =
    breakdown.effectiveRiskLevel ||
    (status === 'not-applicable'
      ? 'not-evaluated'
      : processing === 'not-evaluated'
        ? 'not-evaluated'
        : status === 'required' || status === 'presumed-required'
          ? 'high'
          : status === 'recommended' && processing === 'low'
            ? 'medium'
            : processing);
  // Checkpoints and recommendations: the same derivation as PDF, Word, XLSX and CSV.
  const findings = deriveGdprFindings(flat || {}, breakdown);
  const actionFlags = findings.actionFlags;
  const actions = findings.actions;
  const res = {
    breakdown,
    flags,
    actionFlags,
    actions,
    checkpoints: findings.checkpoints,
    criteria: [...(dpia.criteria || [])].sort(),
    status,
    reason: dpia.reason || '',
    riskLevel,
    dpia,
  };
  if (cache.size > 400) cache.clear();
  cache.set(key, res);
  return res;
}

export const ACTION_INDEX = new Map(G.ACTIONS.map((a, i) => [a, i]));
export function actionView(a) {
  const tk = actionI18nKey(a, 't');
  const dk = actionI18nKey(a, 'd');
  const title = tk ? tr(tk, a.t || '') : a.t || '';
  const desc = dk ? tr(dk, a.d || '') : a.d || '';
  // Actions outside the catalogue (the "keep the DPIA current" recommendation) sort after it.
  const i = ACTION_INDEX.has(a) ? ACTION_INDEX.get(a) : G.ACTIONS.length;
  return {
    no: i + 1,
    priority: a.p || 'medium',
    title: title && title !== tk ? title : a.t,
    desc: desc && desc !== dk ? desc : a.d,
    ref: artRef(a.r || ''),
    raw: a,
  };
}
// Recommendations without a checkpoint of their own: a measure is made from the recommendation itself.
const WITHOUT_CHECKPOINT = new Set([
  'act3t',
  'act5t',
  'act43t',
  'act44t',
  'act45t',
  'act54t',
  'act57t',
]);
/** Names of such a recommendation in both languages, or null: its checkpoint carries the measure. */
export function ownMeasureTitles(rec) {
  const key = rec.raw?.tKey;
  if (!WITHOUT_CHECKPOINT.has(key)) return null;
  const text = actionI18nKey(rec.raw, 't');
  return [...new Set([rec.title, ...['de', 'en'].map((l) => tFor(text, l))])];
}
const PRIO_ORDER = { high: 0, medium: 1, low: 2 };
export const prioLabel = (p) =>
  p === 'high'
    ? tr('gdpr.highPrio', fb('Hohe Priorität', 'High priority'))
    : p === 'medium'
      ? tr('gdpr.mediumPrio', fb('Mittlere Priorität', 'Medium priority'))
      : tr('gdpr.lowPrio', fb('Niedrige Priorität', 'Low priority'));
export const riskLabel = (r) =>
  ['not-evaluated', 'neutral', 'grey', 'gray'].includes(r)
    ? t('risk.notEvaluated') || 'Nicht bewertet'
    : r === 'high' || r === 'red'
      ? t('risk.high') || 'Hoch'
      : ['medium', 'yellow', 'orange'].includes(r)
        ? t('risk.medium') || 'Mittel'
        : t('risk.low') || 'Niedrig';
export const riskTone = (r) =>
  ['not-evaluated', 'neutral', 'grey', 'gray'].includes(r)
    ? 'neutral'
    : r === 'high' || r === 'red'
      ? 'high'
      : ['medium', 'yellow', 'orange'].includes(r)
        ? 'medium'
        : 'ok';

/** Recommendations sorted high→low: the ones of the reports, nothing beside them. */
export function recommendations(ev) {
  const items = ev.actions
    .map(actionView)
    .sort((a, b) => PRIO_ORDER[a.priority] - PRIO_ORDER[b.priority] || a.no - b.no);
  return { items };
}

/**
 * State of the "complete assessment" action: primary only when every applicable question is answered
 * and there is something to complete (not yet completed, changed since, or evaluated differently by
 * changed rules); otherwise secondary with the reason as tooltip.
 */
export function finalizeAction(m, edits = 0) {
  const open = m.overall.total - m.overall.answered;
  const complete = m.overall.total > 0 && open === 0;
  const final = finalState(m, edits);
  const changed = !m.finalizedAt || final.changed || Boolean(final.levelThen);
  const hint = !m.answeredAny
    ? t('v2.dsgvo.finalize.hintNoAnswers')
    : open > 0
      ? t('v2.dsgvo.finalize.hintOpen', { n: open })
      : changed
        ? ''
        : t('v2.dsgvo.finalize.hintDone');
  return {
    // Completed and unchanged since: no "Erneut abschließen" in the header (the date can be
    // refreshed from the menu "Mehr" in the assessment).
    show: changed,
    primary: complete && changed,
    label: m.finalizedAt ? t('v2.dsgvo.action.finalizeAgain') : t('v2.dsgvo.action.finalize'),
    hint,
  };
}

/**
 * Completion state of the assessment: the ONE source for the completion note, the rail entries of
 * "Bewertung" and "Ergebnis & Bericht", the overview card and the header action, so the note
 * heading, the overview and the rail ("Seit Abschluss geändert") always agree.
 * @param {object} m module model
 * @param {number} edits answer changes after the completion in this session
 * @returns {{state:'none'|'done'|'withOpen'|'changed', changed:boolean, byProgress:boolean, byAnswers?:boolean, levelThen?:string, edits:number, open:number}}
 */
export function finalState(m, edits = 0) {
  const open = Math.max(0, (m?.overall?.total || 0) - (m?.overall?.answered || 0));
  if (!m?.finalizedAt) return { state: 'none', changed: false, byProgress: false, edits: 0, open };
  // The fingerprint stored at completion (gdpr.finalizedFingerprint) decides, so the state
  // survives reload and export/import of the project file. The edit counter of the session only
  // counts for completions without a fingerprint (files that carry none).
  const change = gdprCompletionChange(m.g, m.flat || flatAnswers(m.g), m.overall.percent);
  const byProgress = change.byProgress;
  const hasFingerprint = isGdprFingerprint(m.g?.finalizedFingerprint);
  const n = Number(edits) > 0 ? Number(edits) : 0;
  const changed = change.changed || (!hasFingerprint && n > 0);
  return {
    state: changed ? 'changed' : open > 0 ? 'withOpen' : 'done',
    changed,
    byProgress,
    byAnswers: change.byAnswers,
    // The same answers give another risk level than at the completion: the rules have changed.
    levelThen: !changed && m.ev && m.g.riskLevel && m.g.riskLevel !== m.ev.riskLevel ? m.g.riskLevel : '',
    edits: changed ? n : 0,
    open,
  };
}

/**
 * Completion state of the GDPR Check of a stored document, by the same rule as view, rail and hint
 * (finalState: fingerprint and progress). Portfolio and the ITSM tool dialog read it.
 * @returns {'none'|'done'|'withOpen'|'changed'}
 */
export function docFinalState(doc) {
  const g = gdprOf(doc);
  if (!g.finalizedAt) return 'none';
  const flat = flatAnswers(g);
  return finalState({ g, flat, finalizedAt: g.finalizedAt, overall: overallProgress(g, flat) })
    .state;
}

/** Assembled module model for one document (all panels read from here). */
export function model(doc) {
  const g = gdprOf(doc);
  const flat = flatAnswers(g);
  const ev = evaluate(flat);
  const overall = overallProgress(g, flat);
  const sections = SECTION_KEYS.map((k) => ({ key: k, ...sectionProgress(k, g, flat) }));
  const aiSlice = doc?.euAiAct || {};
  const fria = resolveFriaApplicabilityFromSlice(aiSlice);
  const breakdown = {
    ...ev.breakdown,
    mussListeReview: ev.dpia.mussListeReview,
    aiActFriaApplicable: fria.applicable,
    aiActFriaPending: fria.pending,
  };
  const dsfa = dsfaCore(ev, flat);
  // Once the DPIA is in place (all minimum contents), the verdict reads "erforderlich und
  // vorhanden" in a settled tone. The shared banner model decides it (same rule and wording as the
  // DSFA block of the EU AI Act Check, PDF, Word, XLSX and CSV).
  const banner = dsfaBannerModel(breakdown, tr, { answers: flat });
  const method = dsfaMethodModel(tr);
  let explanation = '';
  try {
    explanation = localizedDpiaExplanationFor(ev.dpia, lang());
  } catch {
    explanation = ev.dpia.explanation || '';
  }
  // The shared explanation speaks of a "Produktschwellwert"; the interface names the threshold by
  // its effect, as in the WP248 block ("Schwelle „dringend empfohlen“").
  explanation = String(explanation || '')
    .replace(/\bden Produktschwellwert\b/g, 'die Schwelle „dringend empfohlen“ von')
    .replace(/\bProduktschwellwert\b/g, 'Schwelle „dringend empfohlen“')
    .replace(/\bthe product threshold\b/g, 'the “strongly recommended” threshold of')
    .replace(/\bproduct threshold\b/g, '“strongly recommended” threshold');
  // With the DPIA in place the reasoning reads as the basis of the obligation, as in the reports.
  if (banner.inPlace) explanation = gdprDsfaInPlaceExplanation(explanation, (k) => tr(k));
  const mussMatches = resolveMussListeMatches(ev.dpia) || [];
  const wpRows = buildWp248Rows(flat, {
    criteria: ev.criteria,
    sources: ev.dpia.criteriaSources || {},
  });
  let ropa = null;
  try {
    ropa = RO.buildRopaProjection(flat, doc?.system || {});
  } catch (e) {
    console.warn('[dsgvo] ROPA', e);
  }
  const role = OB.resolveGdprRole(flat);
  const compliance = g.compliance;
  const oblSummary = role ? summarizeGdprCompliance(compliance, role, flat) : null;
  const crosswalk = buildGdprCrosswalkModel(flat, aiSlice);
  const checkpoints = ev.checkpoints;
  const internal = [...ev.flags].filter((f) => !LIVE[f] && FLAG_BY_ID.has(f));
  return {
    g,
    flat,
    ev,
    overall,
    sections,
    aiOn: true,
    fria,
    breakdown,
    banner,
    method,
    explanation,
    mussMatches,
    wpRows,
    ropa,
    role,
    compliance,
    oblSummary,
    crosswalk,
    checkpoints,
    internal,
    answeredAny: overall.answered > 0 || Object.keys(flat).length > 0,
    dsfa,
    // Sentences next to the risk level: why it is not evaluated, what it covers for a processor.
    riskNotes: gdprRiskNoteKeys(ev.breakdown, flat).map((key) => tr(key)),
    recs: recommendations(ev),
    finalizedAt: g.finalizedAt || null,
    mussEnabled: isDsfaMussListeEnabled(),
    // Plausibility notes between sections: hints only, never part of the verdict above.
    plaus: plausibilityFindings(
      flat,
      (qid) => isVisible(Q_BY_ID.get(qid)?.q, flat),
      doc?.project?.systemProfile,
    ),
  };
}

// ── Plausibility notes (plausibility.js): texts for the views and the PDF ──
/**
 * @param {object} m module model
 * @param {'de'|'en'} [L] language of a report; omitted: language of the interface
 * @returns {Array<{ id: string, qids: string[], sections: string[], text: string, reason: string,
 *   profile: boolean }>} `profile`: the note concerns an entry of the system profile
 */
export function plausibilityView(m, L) {
  const lg = L || lang();
  const T = (key, params) => (L ? tFor(key, L, params) : t(key, params));
  const or = (key, de, en) => {
    const v = T(key);
    return v && v !== key ? v : lg === 'en' ? en : de;
  };
  const ref = (qid) => {
    const e = Q_BY_ID.get(qid);
    return T('v2.dsgvo.ref.question', {
      section: T('v2.dsgvo.ref.section', { n: SECTION_KEYS.indexOf(e.sec) + 1 }),
      no: e.no,
    });
  };
  const yesLabel = (qid) =>
    Q_BY_ID.get(qid).q.type === 'yesno'
      ? or('gdpr.yes', 'Ja', 'Yes')
      : or('gdpr.muss.answer.yes', 'Trifft zu', 'Applies');
  return (m.plaus || []).map((f) => ({
    id: f.id,
    qids: findingQuestions(f),
    sections: [...new Set(findingQuestions(f).map((qid) => Q_BY_ID.get(qid).sec))],
    text: T(f.profile ? 'v2.dsgvo.plaus.profileItem' : 'v2.dsgvo.plaus.item', {
      base: f.no.map(ref).join(T('v2.dsgvo.plaus.and')),
      no: or('gdpr.no', 'Nein', 'No'),
      ...(f.profile
        ? { entries: f.profile.map((key) => T('v2.dsgvo.plaus.quoted', { text: T(key) })).join(', ') }
        : { other: ref(f.yes), yes: yesLabel(f.yes) }),
    }),
    profile: Boolean(f.profile),
    reason: T(`v2.dsgvo.plaus.rule.${f.id}`),
  }));
}

// ── DSFA core statement: required or not, and whether it is in place ──────
// "liegt vor" only when all four minimum contents of Art. 35(7) are answered "yes" (shared rule,
// export/gdpr-findings.js; the same rule replaces "DSFA durchführen" by "DSFA aktuell halten").
export function dsfaCore(ev, flat) {
  const st = gdprDsfaState(ev.status, flat);
  if (!st) return null;
  const verdict = t(`v2.dsgvo.dsfa.verdict.${ev.status}`);
  return {
    ...st,
    text: t(`v2.dsgvo.dsfa.core.${st.state}`, { verdict, n: st.yes, total: st.total }),
  };
}

// ── Consequence line: engine with vs. without one answer ──────────────────
/**
 * What stays because this answer does not lift it. Some gaps count from the open question on: the
 * answer then changes nothing, and still another answer would settle the point. Only answers that
 * bring no new gap or recommendation count as settling, and none that ends the scope of the GDPR.
 */
function keptBy(qid, flat, now) {
  const q = Q_BY_ID.get(qid)?.q;
  const options =
    q?.type === 'yesno'
      ? ['yes', 'no', 'na']
      : q?.type === 'multi'
        ? [q.options.map((o) => o.v)]
        : offeredOptions(q, flat).map((o) => o.v);
  const flags = new Set();
  const actions = new Set();
  let review = false;
  for (const v of options) {
    const other = evaluate({ ...flat, [qid]: v });
    if (
      other.status === 'not-applicable' ||
      [...other.flags].some((f) => !now.flags.has(f)) ||
      other.actions.some((a) => a.p !== 'low' && !now.actions.includes(a))
    )
      continue;
    for (const f of now.checkpoints) if (!other.checkpoints.includes(f)) flags.add(f);
    for (const a of now.actions) if (!other.actions.includes(a)) actions.add(a);
    review ||= now.status === 'review-required' && other.status === 'not-required';
  }
  return { flags: [...flags], actions: [...actions].map(actionView), review };
}
export function consequences(qid, flat, value = flat[qid]) {
  const without = { ...flat };
  delete without[qid];
  const withA = { ...flat };
  if (isAnswered(value)) withA[qid] = value;
  else delete withA[qid];
  const a = evaluate(without);
  const b = evaluate(withA);
  const diff = (x, y) => [...y].filter((v) => !x.has(v));
  const flagsOn = diff(a.flags, b.flags).filter((f) => FLAG_BY_ID.has(f));
  const flagsOff = diff(b.flags, a.flags).filter((f) => FLAG_BY_ID.has(f));
  const actsA = new Set(a.actions);
  const actsB = new Set(b.actions);
  const actionsOn = [...actsB].filter((x) => !actsA.has(x)).map(actionView);
  const actionsOff = [...actsA].filter((x) => !actsB.has(x)).map(actionView);
  const critOn = b.criteria.filter((c) => !a.criteria.includes(c));
  const critOff = a.criteria.filter((c) => !b.criteria.includes(c));
  const role = OB.resolveGdprRole(withA) || OB.resolveGdprRole(without);
  const obl = [];
  for (const blk of role ? OB.obligationsForRole(role) : []) {
    const x = OB.resolveGdprObligationApplicability(blk, without);
    const y = OB.resolveGdprObligationApplicability(blk, withA);
    if (x !== y) obl.push({ id: blk.id, title: tr(blk.titleKey, blk.title), from: x, to: y });
  }
  const roleChange =
    OB.resolveGdprRole(without) !== OB.resolveGdprRole(withA) ? OB.resolveGdprRole(withA) : null;
  const unlocked = [];
  const locked = [];
  for (const e of QUESTIONS) {
    if (e.q.id === qid || typeof e.q.condition !== 'function') continue;
    const v1 = isVisible(e.q, without),
      v2 = isVisible(e.q, withA);
    if (!v1 && v2) unlocked.push(e);
    if (v1 && !v2) locked.push(e);
  }
  const status = a.status !== b.status ? { from: a.status, to: b.status } : null;
  const risk = a.riskLevel !== b.riskLevel ? { from: a.riskLevel, to: b.riskLevel } : null;
  const wpScore =
    (a.dpia.wpScore ?? 0) !== (b.dpia.wpScore ?? 0)
      ? { from: a.dpia.wpScore ?? 0, to: b.dpia.wpScore ?? 0 }
      : null;
  const muss = (b.dpia.mussListeMatches || []).filter(
    (m) => !(a.dpia.mussListeMatches || []).some((x) => x.id === m.id),
  );
  const unchanged =
    !flagsOn.length &&
    !flagsOff.length &&
    !actionsOn.length &&
    !actionsOff.length &&
    !critOn.length &&
    !critOff.length &&
    !obl.length &&
    !unlocked.length &&
    !locked.length &&
    !status &&
    !risk &&
    !wpScore &&
    !muss.length &&
    !roleChange;
  const kept = unchanged ? keptBy(qid, withA, b) : null;
  const empty = unchanged && !kept.flags.length && !kept.actions.length && !kept.review;
  return {
    flagsOn,
    flagsOff,
    actionsOn,
    actionsOff,
    critOn,
    critOff,
    obl,
    roleChange,
    unlocked,
    locked,
    status,
    risk,
    wpScore,
    muss,
    kept,
    empty,
    otherRole: empty && isOtherRolesDuty(Q_BY_ID.get(qid)?.q, value, withA),
  };
}

/** The answer states a gap, but in a duty the stated role does not have. */
export function isOtherRolesDuty(q, value, flat) {
  const flags =
    q?.id === 'rechte-3' && value === 'no'
      ? ['right-to-object-gap']
      : [].concat(q?.impact?.[value] || []);
  return flags.length > 0 && flags.every((flag) => !flagAppliesToRole(flag, flat));
}

export const DSFA_STATUS_LABEL = (s) =>
  dsfaBannerModel(
    {
      dpia: {
        status: s,
        mussListeReview: { complete: false, manualRequired: false, reviewed: 0, total: 17 },
      },
    },
    tr,
  ).label;

// ── Answer tone (presentation only) ───────────────────────────────────────
const APPLICABILITY_Q = new Set(['scope-1', 'scope-2', 'scope-3']);
const OBLIGATION_TRIGGER_Q = new Set(['rolle-2', 'rechtsgrund-1-training-secondary']);
const RECOMMENDED_Q = new Set(['rolle-3']);
// "No" has no rule behind it: neither a gap nor a recommendation follows from it.
const INFORMATIVE_Q = new Set(['daten-5']);
// Questions of the DPIA section in which "yes" states what is in place, not a risk.
const DPIA_IN_PLACE_Q = new Set([...DSFA_CONTENT_IDS, 'dsfa-11']);
const MANDATORY_Q = new Set([
  'rolle-1b',
  'rechtsgrund-2b',
  'rechtsgrund-3',
  'rechtsgrund-4',
  'rechte-1',
  'rechte-1b',
  'rechte-2',
  'tom-1',
  'tom-1b',
  'tom-2',
  'tom-3',
  'tom-4',
  'avv-1',
  'avv-4',
  'avv-5',
  'meldung-1',
  'meldung-2',
  'meldung-3',
  'nachweis-1',
  'nachweis-1b',
  'nachweis-2',
  'nachweis-3',
]);
const NEUTRAL_ANSWERS = new Set(['controllerDecides']);
const NEUTRAL_SELECT_Q = new Set(['scope-industry', 'rolle-1']);
export function answerTone(q, sec, ans, relevant = true, flat = {}) {
  if (!relevant || ans == null || ans === '' || Array.isArray(ans)) return '';
  if (isOtherRolesDuty(q, ans, flat)) return 'neutral';
  if (sec === 'dsfa') {
    if (ans === 'yes') return DPIA_IN_PLACE_Q.has(q.id) ? 'ok' : 'warning';
    // Missing contents of an indicated DPIA are a gap; every other "no" here is the calm answer.
    if (ans === 'no')
      return [].concat(q?.impact?.no || []).some((flag) => evaluate(flat).flags.has(flag))
        ? 'danger'
        : 'ok';
    if (ans === 'na') return 'neutral';
  }
  const imp = q?.impact?.[ans];
  if (imp) {
    const ft = [].concat(imp).map(String);
    if (ft.some((x) => x.includes('not-applicable'))) return 'ok';
    if (
      ft.some((x) =>
        [
          'no-exception',
          'no-instrument',
          'no-basis',
          'missing',
          'invalid',
          'gap',
          'unvalidated',
          'required',
          'unsafe',
        ].some((k) => x.includes(k)),
      )
    )
      return 'danger';
    return 'warning';
  }
  if (ans === 'na') return 'neutral';
  if (q?.type === 'select') {
    if (NEUTRAL_SELECT_Q.has(q.id) || NEUTRAL_ANSWERS.has(ans)) return 'neutral';
    if (q.id === 'avv-3') {
      if (ans === 'adequacy') return 'ok';
      if (['scc', 'bcr', 'art49'].includes(ans)) return 'warning';
      if (ans === 'none') return 'danger';
    }
    return 'ok';
  }
  if (q?.type === 'yesno') {
    if (APPLICABILITY_Q.has(q.id)) return 'ok';
    if (q?.impact?.yes && !q?.impact?.no && ans === 'no') return 'ok';
    if (OBLIGATION_TRIGGER_Q.has(q.id)) return ans === 'yes' ? 'warning' : 'ok';
    if (MANDATORY_Q.has(q.id)) return ans === 'yes' ? 'ok' : 'danger';
    if (RECOMMENDED_Q.has(q.id)) return ans === 'yes' ? 'ok' : 'warning';
    if (INFORMATIVE_Q.has(q.id)) return ans === 'yes' ? 'ok' : 'neutral';
    return ans === 'yes' ? 'ok' : 'warning';
  }
  return 'ok';
}

// ── DSFA decision hierarchy (determineDpiaStatus reasons → stage) ─────────
// Stages are numbered in order for display (no "3b"/"4b" sub-stages as labels).
export const DSFA_LADDER = [
  {
    stage: '0',
    label: t('v2.dsgvo.ladder.applicability'),
    reasons: ['gdpr-not-applicable'],
  },
  {
    stage: '1',
    label: t('v2.dsgvo.ladder.art35Examples'),
    reasons: ['art35-3-hard-trigger', 'special-categories-large-scale'],
  },
  {
    stage: '2',
    label: t('v2.dsgvo.ladder.mussList'),
    reasons: ['muss-liste'],
  },
  {
    stage: '3',
    label: t('v2.dsgvo.ladder.residualRisk'),
    reasons: ['high-residual-risk'],
  },
  {
    stage: '4',
    label: t('v2.dsgvo.ladder.wpTwoCriteria'),
    reasons: ['wp248-two-criteria', 'special-categories-vulnerable'],
  },
  {
    stage: '5',
    label: t('v2.dsgvo.ladder.wpThreshold'),
    reasons: ['wp248-threshold'],
  },
  {
    stage: '6',
    label: t('v2.dsgvo.ladder.wpRecommend'),
    reasons: ['wp248-recommend'],
  },
  {
    stage: '7',
    label: t('v2.dsgvo.ladder.singleC4'),
    reasons: ['special-categories-single-criterion'],
  },
  {
    stage: '8',
    label: t('v2.dsgvo.ladder.evaluationOpen'),
    reasons: ['art35-3-evaluation-open'],
  },
  {
    stage: '9',
    label: t('v2.dsgvo.ladder.factsOpen'),
    reasons: ['dpia-facts-open'],
  },
  {
    stage: '10',
    label: t('v2.dsgvo.ladder.mussOpen'),
    reasons: [
      'dsk-checklist-incomplete',
      'competent-public-authority-list',
      'sector-jurisdiction-unresolved',
      'non-german-authority-list',
      'muss-list-engine-disabled',
      'muss-list-review-engine-unavailable',
    ],
  },
  {
    stage: '11',
    label: t('v2.dsgvo.ladder.noTrigger'),
    reasons: ['no-trigger-identified', 'below-threshold', ''],
  },
];
export const ladderIndex = (reason, status) => {
  const i = DSFA_LADDER.findIndex((l) => l.reasons.includes(reason));
  if (i >= 0) return i;
  return status === 'review-required' ? 10 : status === 'not-applicable' ? 0 : -1;
};

/** The visible DSFA states as the banner model words them. */
export const DSFA_STATES = [
  {
    key: 'required-35-3',
    tone: 'danger',
    label: () => tr('gdpr.dsfaRequiredBadge', 'DSFA erforderlich (Art. 35 DSGVO)'),
  },
  {
    key: 'required-muss',
    tone: 'danger',
    label: () => tr('gdpr.muss.badge', 'DSFA zwingend erforderlich (Muss-Liste, Art. 35 Abs. 4).'),
  },
  {
    key: 'required-35-1',
    tone: 'danger',
    label: () =>
      dsfaBannerModel({ dpia: { status: 'required', reason: 'high-residual-risk' } }, tr).label,
  },
  {
    key: 'presumed-required',
    tone: 'warning',
    label: () => DSFA_STATUS_LABEL('presumed-required'),
  },
  {
    key: 'recommended',
    tone: 'warning',
    label: () => DSFA_STATUS_LABEL('recommended'),
  },
  {
    key: 'review-art35',
    tone: 'warning',
    label: () =>
      dsfaBannerModel(
        { dpia: { status: 'review-required', reason: 'art35-3-evaluation-open' } },
        tr,
      ).label,
  },
  {
    key: 'review-facts',
    tone: 'warning',
    label: () =>
      dsfaBannerModel({ dpia: { status: 'review-required', reason: 'dpia-facts-open' } }, tr).label,
  },
  {
    key: 'review-dsk',
    tone: 'warning',
    label: () =>
      dsfaBannerModel(
        {
          dpia: {
            status: 'review-required',
            mussListeReview: { manualRequired: false, complete: false, total: 17 },
          },
        },
        tr,
      ).label,
  },
  {
    key: 'review-manual',
    tone: 'warning',
    label: () =>
      dsfaBannerModel(
        {
          dpia: {
            status: 'review-required',
            mussListeReview: { manualRequired: true, complete: false },
          },
        },
        tr,
      ).label,
  },
  {
    key: 'not-required',
    tone: 'neutral',
    label: () =>
      dsfaBannerModel(
        {
          dpia: {
            status: 'not-required',
            mussListeReview: { complete: true, manualRequired: false, total: 17, reviewed: 17 },
          },
        },
        tr,
      ).label,
  },
  {
    key: 'not-applicable',
    tone: 'neutral',
    label: () => DSFA_STATUS_LABEL('not-applicable'),
  },
  {
    key: 'not-evaluated',
    tone: 'neutral',
    label: () => DSFA_STATUS_LABEL('not-evaluated'),
  },
];
export function dsfaStateKey(m) {
  const b = m.banner;
  if (b.status === 'required' && b.reason === 'high-residual-risk') return 'required-35-1';
  if (b.status === 'required') return b.mussListe ? 'required-muss' : 'required-35-3';
  if (b.status === 'review-required' && b.reason === 'art35-3-evaluation-open') return 'review-art35';
  if (b.status === 'review-required' && b.reason === 'dpia-facts-open') return 'review-facts';
  if (b.status === 'review-required')
    return b.review?.manualRequired ? 'review-manual' : 'review-dsk';
  return b.status;
}

// ── Obligation helpers ────────────────────────────────────────────────────
export const OBL_REQS = OB.listGdprRequirements();
export const ROLE_LABEL = {
  controller: () => tr('gdpr.obl.roleController', fb('Verantwortlicher', 'Controller')),
  processor: () => tr('gdpr.obl.roleProcessor', fb('Auftragsverarbeiter', 'Processor')),
  joint: () => tr('gdpr.obl.roleJoint', fb('Gemeinsam Verantwortliche', 'Joint controllers')),
};
export const APPLIC_LABEL = {
  applicable: () => tr('gdpr.obl.applicability.applicable', fb('anwendbar', 'applicable')),
  'not-applicable': () =>
    tr(
      'gdpr.obl.applicability.notApplicable',
      fb('nach den Antworten nicht anwendbar', 'not applicable based on the answers'),
    ),
  'review-required': () =>
    tr('gdpr.obl.applicability.reviewRequired', fb('Anwendbarkeit prüfen', 'review applicability')),
};
export const CONTROL_STATUS_OPTIONS = () => [
  [GDPR_CONTROL_STATUS.open, tr('gdpr.obl.status.open', fb('offen', 'open'))],
  [
    GDPR_CONTROL_STATUS.inProgress,
    tr('gdpr.obl.status.inProgress', fb('in Arbeit', 'in progress')),
  ],
  [GDPR_CONTROL_STATUS.fulfilled, tr('gdpr.obl.status.fulfilled', fb('erfüllt', 'fulfilled'))],
  [
    GDPR_CONTROL_STATUS.notApplicable,
    tr('gdpr.obl.status.notApplicable', fb('nicht einschlägig', 'not applicable')),
  ],
];
export const deFallback = (v, f = '') => v || f;
export { OB, G, RO, gdprNorm };

// ── ROPA ──────────────────────────────────────────────────────────────────
export const ROPA_STATUS_LABEL = {
  documented: () => tr('gdpr.ropa.status.documented', fb('belegt', 'documented')),
  partial: () => tr('gdpr.ropa.status.partial', fb('teilweise belegt', 'partially documented')),
  gap: () => tr('gdpr.ropa.status.gap', fb('offen', 'open')),
  'not-applicable': () =>
    tr('gdpr.ropa.status.notApplicable', fb('nicht einschlägig', 'not applicable')),
};
export const ropaField = (entry) =>
  RO.localizeRopaField(entry, (key, params) => tr(key, '', params));

// ── Crosswalk: derived "nicht einschlägig" state (display only) ──
/**
 * resolveCrosswalk knows only "adressiert" and "offen". The view adds a third display state from facts
 * that already exist: the EU AI Act side is not relevant when the classification is complete and the
 * system is not high-risk (all four areas hang on the high-risk umbrella obligations); the GDPR side is
 * not relevant when the GDPR does not apply, or for human oversight when both Art.-22 questions are "Nein".
 * The counters of summarizeCrosswalk stay unchanged and are shown next to it.
 */
/**
 * Dual regulation, one model for the DSGVO report and the EU-KI-VO result page. EU AI Act side from
 * the classification's obligations including Art. 50 (crosswalk-ai.js, also used by kivo/pflichten.js).
 * GDPR side from the obligations status of the role: an area counts as evidenced only when its
 * requirements are fulfilled with evidence; an answered question alone reads "Frage beantwortet".
 * @returns {{rows: object[], summary: {total:number, both:number, gdprOnly:number, aiOnly:number, evidenced:number, aiOpen:boolean}}}
 */
export function crosswalkView(m, doc, T = t) {
  const eu = doc?.euResult || {};
  const ai = doc?.euAiAct || {};
  const classified =
    !openQuestionOfStoredCheck(ai) &&
    Boolean(
      eu.classificationFinalized || eu.completed || ai.riskClassification || ai.classification,
    );
  const side = aiActSide(
    obligationIdsOf(eu.obligations, ai.flowchart?.obligations, ai.obligations),
    {
      classified,
      aiOn: m.aiOn,
      scopeOpen: isSectionBOnly(ai),
    },
  );
  const gdprOff = m.ev.status === 'not-applicable';
  const reqs = m.role
    ? OB.listGdprRequirements(m.role, m.flat, { includeNotApplicable: false })
    : [];
  const blockArticle = new Map(OB.GDPR_OBLIGATIONS.map((b) => [b.id, b.article]));
  const cites = (ref, arts) =>
    [...String(ref || '').matchAll(/Art\.\s*(\d+)/g)].some((x) => arts.includes(x[1]));
  const rows = m.crosswalk.rows.map((row) => {
    const a = side[row.key];
    const ai = a.state;
    const aiWhy =
      ai === 'unchecked'
        ? T('v2.dsgvo.crosswalk.aiNotIncluded')
        : ai === 'open'
          ? T('v2.dsgvo.cw.aiOpenWhy')
          : ai === 'na'
            ? T('v2.dsgvo.crosswalk.aiNotHighRisk')
            : ai === 'scopeOpen'
              ? T('v2.dsgvo.cw.aiScopeOpenWhy')
              : a.viaArt50
                ? T('v2.dsgvo.cw.aiArt50Why')
                : '';
    let ds = 'open';
    let dsWhy = '';
    let dsLabel = '';
    const arts = row.dsgvoArticles.map(String);
    const mine = reqs.filter((r) => cites(r.article || blockArticle.get(r.obligationId), arts));
    if (gdprOff) {
      ds = 'na';
      dsWhy = T('v2.dsgvo.crosswalk.gdprNotApplicable');
    } else if (
      row.key === 'human-oversight' &&
      m.flat['rechte-4'] === 'no' &&
      m.flat['rechte-4c'] === 'no'
    ) {
      ds = 'na';
      dsWhy = T('v2.dsgvo.crosswalk.noArt22');
    } else if (!m.role) {
      dsLabel = T('v2.dsgvo.report.roleOpen');
    } else if (mine.length) {
      const done = mine.filter((r) => {
        const c = getGdprControl(m.compliance, r.controlId);
        return (
          c.status === GDPR_CONTROL_STATUS.fulfilled &&
          (r.controlType !== 'evidence' || Boolean(String(c.evidence || '').trim()))
        );
      }).length;
      ds = done === mine.length ? 'evidenced' : 'evidenceOpen';
      dsLabel =
        ds === 'evidenced'
          ? T('v2.dsgvo.cw.dsEvidenced')
          : T('v2.dsgvo.cw.dsEvidenceOpen', { n: done, total: mine.length });
    } else if (row.dsgvoCovered) {
      ds = 'answered';
      dsLabel = T('v2.dsgvo.cw.dsAnswered');
    }
    const both = ai === 'applies' && ds !== 'na';
    // Transparency carried by Art. 50 only: the shared text names Art. 26(11); use the Art. 50 text.
    const consolidationKey =
      a.viaArt50 && !a.articles.includes('26(11)') ? 'v2.dsgvo.cw.consArt50' : row.consolidationKey;
    return {
      ...row,
      consolidationKey,
      aiActArticles: a.articles,
      ai,
      aiWhy,
      ds,
      dsWhy,
      dsLabel,
      both,
    };
  });
  const summary = {
    total: rows.length,
    both: rows.filter((r) => r.both).length,
    gdprOnly: rows.filter((r) => !['applies', 'scopeOpen'].includes(r.ai) && r.ds !== 'na').length,
    aiOnly: rows.filter((r) => r.ai === 'applies' && r.ds === 'na').length,
    evidenced: rows.filter((r) => r.both && r.ds === 'evidenced').length,
    aiOpen: rows.some((r) => r.ai === 'open'),
  };
  return { rows, summary };
}

// ── DSGVO PDF: additions handed over to the report (GdprReportExtras in export/pdf/v3/gdpr.js) ──
// Built in the language of the PDF, DOM-free. A part that was not used is left out.
export function pdfExtras(doc, lang) {
  const L = lang === 'en' ? 'en' : 'de';
  const T = (key, params) => {
    if (params && Number(params.n) === 1) {
      const one = tFor(`${key}One`, L, params);
      if (one !== `${key}One`) return one;
    }
    return tFor(key, L, params);
  };
  const A = (key, fallback = '') => {
    const o = tFor(`v2.dsgvo.app.${key}`, L);
    if (o !== `v2.dsgvo.app.${key}`) return o;
    const v = key ? tFor(key, L) : '';
    return v && v !== key ? v : fallback;
  };
  const ref = (v) => {
    const r = localizeDsgvoArticleRef(String(v || ''), L);
    return L === 'en' ? enCite(r.replace(/(?<!\s)\s+und\s+/g, ' and ')) : deCite(r);
  };
  const m = model(doc);
  if (!m.answeredAny) return { noAnswers: true };
  const out = {};
  const { levelThen } = finalState(m);
  if (levelThen) out.levelThen = levelThen;
  const notes = plausibilityView(m, L);
  if (notes.length)
    out.plausibility = {
      title: T('v2.dsgvo.plaus.title'),
      intro: T('v2.dsgvo.plaus.intro'),
      items: notes.map((n) => `${n.text} ${n.reason}`),
    };
  const oblTitle = A(
    'gdpr.obl.title',
    L === 'en' ? 'Obligations by role' : 'Pflichtenstand nach Rolle',
  );
  if (m.ev.status === 'not-applicable') {
    out.obligations = { title: oblTitle, roleLine: tFor('gdpr.outOfScope', L), blocks: [] };
  } else if (m.role && m.oblSummary) {
    const s = m.oblSummary;
    const roleName = {
      controller: A('gdpr.obl.roleController', L === 'en' ? 'Controller' : 'Verantwortlicher'),
      processor: A('gdpr.obl.roleProcessor', L === 'en' ? 'Processor' : 'Auftragsverarbeiter'),
      joint: A(
        'gdpr.obl.roleJoint',
        L === 'en' ? 'Joint controllers' : 'Gemeinsam Verantwortliche',
      ),
    }[m.role];
    const blocks = OB.obligationsForRole(m.role)
      .map((blk) => ({ blk, ap: OB.resolveGdprObligationApplicability(blk, m.flat) }))
      .filter((x) => x.ap !== 'not-applicable')
      .map(({ blk, ap }) => {
        const reqs = blk.requirements.map((r) => {
          const c = getGdprControl(m.compliance, r.controlId);
          const evidence = String(c.evidence || '').trim();
          // Fulfilled counts with evidence only, as in the role line.
          const unproven =
            c.status === GDPR_CONTROL_STATUS.fulfilled &&
            r.controlType === 'evidence' &&
            !evidence;
          return {
            text: A(r.textKey, r.text),
            state: unproven ? 'evidence-missing' : c.status,
            evidence,
            anchor: ref(r.article),
          };
        });
        // Same count as the role line: only relevant requirements, evidenced only.
        const state = obligationBlockCountText(
          m.compliance,
          blk,
          T,
          A(`gdpr.obl.applicability.${ap === 'applicable' ? 'applicable' : 'reviewRequired'}`, ap),
        );
        const gaps = obligationGaps(m, blk).map((flag) => A(LIVE[flag], flag).replace(/\.$/, ''));
        return {
          title: A(blk.titleKey, blk.title),
          article: ref(blk.article),
          state: gaps.length
            ? T('v2.dsgvo.obl.gapReport', { state, titles: gaps.join(', ') })
            : state,
          reqs,
        };
      });
    out.obligations = {
      title: oblTitle,
      intro: A('gdpr.obl.hint'),
      roleLine: T('v2.dsgvo.obl.roleCount', {
        role: roleName,
        n: s.evidencedFulfilled,
        total: s.applicable,
      }),
      blocks,
    };
  }
  if (m.aiOn) {
    const { rows, summary } = crosswalkView(m, doc, T);
    // Which areas both regulations cover is known only with a finished classification.
    if (summary.aiOpen) return out;
    const aiLabel = {
      applies: T('v2.dsgvo.cw.aiApplies'),
      na: T('v2.dsgvo.crosswalk.na'),
      scopeOpen: T('v2.dsgvo.cw.aiScopeOpen'),
    };
    const arts = (list) => list.map((a) => ref(`Art. ${a}`)).join(', ');
    const why = (w) => (w ? ` (${w.replace(/\.$/, '')})` : '');
    out.crosswalk = {
      title: A('gdpr.crosswalk.title'),
      intro: A('gdpr.crosswalk.intro'),
      summary: T('v2.dsgvo.cw.summary', {
        both: summary.both,
        total: summary.total,
        gdprOnly: summary.gdprOnly,
        evidenced: summary.evidenced,
      }),
      rows: rows.map((r) => ({
        label: A(r.labelKey, r.labelFallback),
        aiLine: `${A('gdpr.crosswalk.aiActSide', 'EU AI Act')} ${arts(r.aiActArticles)}: ${aiLabel[r.ai]}${why(r.aiWhy)}`,
        gdprLine: `${A('gdpr.crosswalk.dsgvoSide', L === 'en' ? 'GDPR' : 'DSGVO')} ${arts(r.dsgvoArticles)}: ${r.ds === 'na' ? T('v2.dsgvo.crosswalk.na') : r.dsLabel || T('v2.dsgvo.state.open')}${why(r.dsWhy)}`,
        note: r.both ? A(r.consolidationKey, r.consolidationFallback) : '',
      })),
    };
  }
  return out;
}
