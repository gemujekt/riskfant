/**
 * @file scoring/index.ts — GDPR risk scoring (WP248 / DPIA requirement check).
 *
 * Stateless business logic for DSGVO risk scoring based on WP248 criteria
 * (EDSA-endorsed WP29 Guidelines on DPIA) plus product-specific weighting.
 * Calculates risk levels, DPIA thresholds, compliance scores, and the detailed
 * breakdown the live report and every export consume.
 *
 * DESIGN, per the isomorphism contract:
 *
 *  1. The runtime gate is a per-call option `{ mussListe }` on
 *     generateScoreBreakdown / determineDpiaStatus; the core reads no
 *     `__RKF_DSFA_MUSS_LISTE__` build define / global. The SPA bridge pre-binds
 *     `mussListe: isDsfaMussListeEnabled()`; the default is `true` (default-ON
 *     gate).
 *
 *  2. The `generatedAt` timestamp comes from an injectable {@link ClockPort}-style
 *     `clock` option (default `() => new Date()`), so the breakdown is
 *     reproducible in tests / the backend.
 *
 *  3. The legal-fact tables (WP248 weights/thresholds, ART35_HARD_TRIGGERS,
 *     INDUSTRY_WEIGHT_MODS, the questionnaire SECTIONS + SEC_META, and the
 *     `applicableMussListe` resolver) stay PHYSICAL in src/data/dsgvo/. The core
 *     never imports them directly (that would couple core → SPA data). The
 *     adapter owns them and INJECTS them once via {@link installDsgvoScoringData};
 *     the core reads the installed bundle. Conditions inside the tables are pure
 *     predicates over (answers, criteria, flags) and run unchanged.
 *
 * The Art. 35(4) decision layer adds explicit completeness/jurisdiction evidence
 * and fail-safe handling for unanswered or partially answered assessments.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

type AnswerMap = Record<string, any>;

/** Art. 35(3) / Art. 35(4) condition-bearing table entry. */
interface HardTrigger {
  id: string;
  article: string;
  description?: string;
  condition?: (criteria: Set<string>, flags: Set<string>) => boolean;
  /** True while a fact the case depends on is not stated. */
  open?: (criteria: Set<string>, flags: Set<string>, answers: AnswerMap) => boolean;
  openReason?: string;
}

interface MussListeEntry {
  id: string;
  authority?: string;
  listNo?: number | null;
  version?: string;
  scope?: string;
  title?: string;
  titleKey?: string;
  citation?: string;
  sourceRef?: string;
  condition?: (answers: AnswerMap, criteria: Set<string>, flags: Set<string>) => boolean;
}

interface MussListeReviewState {
  complete: boolean;
  manualRequired: boolean;
  sector: string;
  bundesland?: string;
  unresolvedIds: string[];
  reviewed: number;
  total: number;
  reason: string;
}

interface DpiaResult {
  status: string;
  reason: string;
  trigger: string | null;
  article: string;
  explanation: string;
  mussListe?: any;
  mussListeMatches?: any[];
  mussListeReview?: MussListeReviewState;
  /** Asked questions without an answer whose answer the result depends on. */
  openFacts?: string[];
}

interface ScoringQuestion {
  id: string;
  condition?: (answers: AnswerMap) => boolean;
  impact?: Record<string, string | string[]>;
  /** An option with a condition is offered only for some states. */
  options?: Array<{ v: string; condition?: (answers: AnswerMap) => boolean }>;
}

interface ScoringSection {
  key: string;
  questions?: ScoringQuestion[];
}

/** The legal-fact tables the adapter injects (owned physically by src/data/dsgvo). */
export interface DsgvoScoringData {
  WP248_WEIGHTS: Record<string, number>;
  WP248_DSFA_THRESHOLD: number;
  WP248_DSFA_RECOMMEND: number;
  ART35_HARD_TRIGGERS: HardTrigger[];
  INDUSTRY_WEIGHT_MODS: Record<string, Record<string, number>>;
  SECTIONS: ScoringSection[];
  SEC_META: Record<string, { title?: string }>;
  applicableMussListe: (
    sectorType?: string,
    bundesland?: string,
    jurisdictionCountry?: string,
  ) => MussListeEntry[];
  mussListeReviewState?: (
    answers?: AnswerMap,
    sectorType?: string,
    bundesland?: string,
  ) => MussListeReviewState;
  /** Asked questions without an answer that a negative DPIA result depends on. */
  openDpiaFacts?: (answers: AnswerMap, criteria: Set<string>) => string[];
  /** Whether a flag counts for the stated role (a gap in a duty of another role does not). */
  flagAppliesToRole?: (flag: string, answers: AnswerMap) => boolean;
  /** Whether national law ties the appointment of a data protection officer to the DPIA result. */
  nationalDpoDuty?: (answers: AnswerMap, dpiaStatus: string) => boolean;
}

/** Per-call runtime options. */
export interface ScoringOptions {
  /** Whether the Art. 35(4) Muss-Liste engine is active. Default `true`
   *  (the SPA bridge binds the build/global flag here). */
  mussListe?: boolean;
  /** Clock for the `generatedAt` timestamp. Default `() => new Date()`. */
  clock?: () => Date;
}

// ── Injected data state ──────────────────────────────────────────────────────
//
// A fail-closed empty bundle until the adapter installs the real tables. With no
// data, scoring yields neutral/empty results rather than throwing.
const EMPTY_DATA: DsgvoScoringData = {
  WP248_WEIGHTS: {},
  WP248_DSFA_THRESHOLD: 4,
  WP248_DSFA_RECOMMEND: 3,
  ART35_HARD_TRIGGERS: [],
  INDUSTRY_WEIGHT_MODS: { none: {} },
  SECTIONS: [],
  SEC_META: {},
  applicableMussListe: () => [],
  mussListeReviewState: () => ({
    complete: false,
    manualRequired: true,
    sector: 'unclear',
    bundesland: '',
    unresolvedIds: [],
    reviewed: 0,
    total: 0,
    reason: 'muss-list-review-engine-unavailable',
  }),
};

let DATA: DsgvoScoringData = EMPTY_DATA;

/**
 * Install the DSGVO legal-fact tables from src/data/dsgvo/* (adapter/bridge
 * use). Idempotent. The core reads the installed bundle so it never imports SPA
 * data files.
 */
export function installDsgvoScoringData(data: DsgvoScoringData): void {
  if (!data || typeof data !== 'object') return;
  DATA = data;
}

/**
 * Runtime default for the Art. 35(4) Muss-Liste gate when a caller does NOT pass
 * an explicit `{ mussListe }` option. Defaults to ON (`() => true`) for the core
 * and headless callers. The SPA scoring bridge
 * installs `isDsfaMussListeEnabled` here (it reads the `__RKF_DSFA_MUSS_LISTE__`
 * build define / global opt-out, kept out of the global-free core), so that EVERY
 * surface deriving from {@link generateScoreBreakdown} — including the DSGVO
 * information-graph, which calls generateScoreBreakdown WITHOUT an explicit
 * option — honours the runtime opt-out consistently with the
 * scoring surface.
 */
let _mussListeDefault: () => boolean = () => true;
export function installMussListeDefault(getter: () => boolean): void {
  _mussListeDefault = typeof getter === 'function' ? getter : () => true;
}

const DEFAULT_CLOCK = (): Date => new Date();

/**
 * Fallback: map dsfa-N question ID → WP248 criterion ID. Used when
 * questions.js does not define explicit WP248 impact flags. (C1..C9 map to the
 * nine WP248 criteria in order.)
 */
const ANSWER_WP248_MAP: Readonly<Record<string, string>> = Object.freeze({
  'dsfa-1': 'C1',
  'dsfa-2': 'C2',
  'dsfa-3': 'C3',
  'dsfa-4': 'C4',
  'dsfa-5': 'C5',
  'dsfa-6': 'C6',
  'dsfa-7': 'C7',
  'dsfa-8': 'C8',
  'dsfa-9': 'C9',
});

function isQuestionVisibleForAnswers(question: ScoringQuestion, answers: AnswerMap): boolean {
  if (typeof question?.condition !== 'function') return true;
  try {
    return !!question.condition(answers);
  } catch {
    return true;
  }
}

/** False for an answer whose option is not offered in this state. */
function isOptionOffered(question: ScoringQuestion, answer: unknown, answers: AnswerMap): boolean {
  const option = question.options?.find((entry) => entry.v === answer);
  return typeof option?.condition !== 'function' || !!option.condition(answers);
}

/** Whether a flag counts for the role stated in the answers. */
function flagCountsForRole(flag: string, answers: AnswerMap): boolean {
  return DATA.flagAppliesToRole ? DATA.flagAppliesToRole(flag, answers) : true;
}

/**
 * The answers whose questions are asked for this state. A stored answer of a hidden question, or of
 * an option that is not offered, is left out, and with it everything that depends on it. Unknown ids are kept. The result is a copy;
 * the passed answers stay as they are.
 */
export function visibleAnswers(
  answers: AnswerMap,
  sections: ScoringSection[] = DATA.SECTIONS,
): AnswerMap {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return {};
  const conditional = new Map<string, ScoringQuestion>();
  for (const section of sections)
    for (const question of section.questions ?? [])
      if (
        typeof question.condition === 'function' ||
        question.options?.some((option) => typeof option.condition === 'function')
      )
        conditional.set(question.id, question);
  // Each pass decides on the answers left over by the previous one, until nothing changes. The
  // questions depend on each other without cycles; the bound only protects against a broken table.
  let current: AnswerMap = { ...answers };
  for (let pass = 0; pass <= conditional.size; pass += 1) {
    const next: AnswerMap = {};
    for (const id of Object.keys(answers)) {
      const question = conditional.get(id);
      if (
        !question ||
        (isQuestionVisibleForAnswers(question, current) &&
          isOptionOffered(question, answers[id], current))
      )
        next[id] = answers[id];
    }
    const stable =
      Object.keys(next).length === Object.keys(current).length &&
      Object.keys(next).every((id) => id in current);
    current = next;
    if (stable) break;
  }
  return current;
}

/**
 * Resolve the effective WP248 industry code for scoring. Resolution order (first
 * valid wins): (1) the DSGVO answer `scope-industry`; (2) an explicitly passed
 * code; (3) 'none'. INVARIANT: identical answers yield identical results
 * everywhere (the on-screen report and every export score the same).
 */
export function resolveIndustryCode(answers: AnswerMap, explicit?: string): string {
  const fromAnswers =
    answers && typeof answers === 'object' ? answers['scope-industry'] : undefined;
  if (
    typeof fromAnswers === 'string' &&
    fromAnswers !== 'none' &&
    DATA.INDUSTRY_WEIGHT_MODS[fromAnswers]
  ) {
    return fromAnswers;
  }
  if (typeof explicit === 'string' && explicit !== 'none' && DATA.INDUSTRY_WEIGHT_MODS[explicit]) {
    return explicit;
  }
  return 'none';
}

/**
 * Calculate the WP248 weighted score from question answers.
 *
 * Strategy (priority order): (1) traverse SECTIONS questions for explicit
 * `impact` entries referencing WP248 criteria; (2) fall back to ANSWER_WP248_MAP
 * (dsfa-N → CN) for questions without explicit impact defs.
 */
export function calculateWP248Score(
  answers: AnswerMap,
  industryCode = 'none',
): { score: number; criteria: string[]; breakdown: any[]; industry: string } {
  if (!answers || typeof answers !== 'object') {
    return { score: 0, criteria: [], breakdown: [], industry: industryCode };
  }

  const industryMod = DATA.INDUSTRY_WEIGHT_MODS[industryCode] ?? DATA.INDUSTRY_WEIGHT_MODS.none;
  const triggeredCriteria = new Set<string>();

  // ── Strategy 1: WP248 flags from SECTIONS question impacts ──
  let foundExplicitImpacts = false;
  for (const section of DATA.SECTIONS) {
    for (const question of section.questions ?? []) {
      if (!isQuestionVisibleForAnswers(question, answers)) continue;
      const answer = answers[question.id];
      if (answer == null || answer === '') continue;

      const impact = question.impact?.[answer];
      if (!impact) continue;

      const impactList = Array.isArray(impact) ? impact : [impact];
      for (const flag of impactList) {
        if (typeof flag === 'string' && flag.startsWith('wp248:')) {
          const criterionId = flag.replace('wp248:', '').toUpperCase();
          if (DATA.WP248_WEIGHTS[criterionId] !== undefined) {
            triggeredCriteria.add(criterionId);
            foundExplicitImpacts = true;
          }
        }
      }
    }
  }

  // ── Strategy 2: dsfa-N → CN fallback ──
  if (!foundExplicitImpacts) {
    for (const [questionId, answer] of Object.entries(answers)) {
      if (answer === 'yes' && ANSWER_WP248_MAP[questionId]) {
        triggeredCriteria.add(ANSWER_WP248_MAP[questionId]);
      }
    }
  }

  // ── Build weighted breakdown ──
  const breakdown: any[] = [];
  for (const criterionId of triggeredCriteria) {
    const baseWeight = DATA.WP248_WEIGHTS[criterionId] ?? 1;
    const bonus = industryMod[criterionId] ?? 0;
    breakdown.push({ id: criterionId, base: baseWeight, bonus, total: baseWeight + bonus });
  }

  const score = breakdown.reduce((sum, item) => sum + item.total, 0);
  return { score, criteria: [...triggeredCriteria].sort(), breakdown, industry: industryCode };
}

/**
 * Calculate the compliance score for a single DSGVO section. Respects
 * conditional visibility, so answered/total counts are accurate; conditionally
 * excluded questions are surfaced as `na`.
 */
export function calculateSectionScore(
  sectionId: string,
  answers: AnswerMap,
): { score: number; answered: number; total: number; na?: number; riskLevel: string } {
  if (!sectionId || typeof sectionId !== 'string') {
    return { score: 0, answered: 0, total: 0, riskLevel: 'low' };
  }
  if (!answers || typeof answers !== 'object') {
    return { score: 0, answered: 0, total: 0, riskLevel: 'low' };
  }

  const section = DATA.SECTIONS.find((s) => s.key === sectionId);
  if (!section?.questions?.length) {
    return { score: 0, answered: 0, total: 0, riskLevel: 'low' };
  }

  const allQuestions = section.questions ?? [];
  const visibleQuestions: ScoringQuestion[] = [];
  const naQuestions: ScoringQuestion[] = [];

  for (const q of allQuestions) {
    if (typeof q.condition !== 'function') {
      visibleQuestions.push(q);
    } else {
      let condResult = false;
      try {
        condResult = !!q.condition(answers);
      } catch {
        condResult = true;
      }
      if (condResult) visibleQuestions.push(q);
      else naQuestions.push(q);
    }
  }

  const total = visibleQuestions.length;
  const na = naQuestions.length;
  const answered = visibleQuestions.filter((q) => {
    const val = answers[q.id];
    return val !== undefined && val !== null && val !== '';
  }).length;

  const score = total > 0 ? Math.max(0, Math.min(100, Math.round((answered / total) * 100))) : 0;

  let hasHighRiskAnswers = false;
  for (const q of visibleQuestions) {
    const val = answers[q.id];
    if (!val || !q.impact?.[val]) continue;
    const impactList = Array.isArray(q.impact[val]) ? q.impact[val] : [q.impact[val]];
    if (
      (impactList as string[]).some((f) => typeof f === 'string' && !f.includes('not-applicable'))
    ) {
      hasHighRiskAnswers = true;
      break;
    }
  }

  return { score, answered, total, na, riskLevel: hasHighRiskAnswers ? 'medium' : 'low' };
}

/**
 * Determine qualitative risk level from a numeric score. `isWP248` selects the
 * WP248-points scale; otherwise compliance-% scale.
 */
export function getRiskLevel(
  score: number,
  isWP248 = false,
): 'low' | 'medium' | 'high' | 'very-high' {
  if (typeof score !== 'number' || !Number.isFinite(score)) {
    return isWP248 ? 'low' : 'high';
  }
  if (isWP248) {
    if (score >= DATA.WP248_DSFA_THRESHOLD) return 'high';
    if (score >= DATA.WP248_DSFA_RECOMMEND) return 'medium';
    return 'low';
  }
  if (score >= 80) return 'low';
  if (score >= 60) return 'medium';
  return 'high';
}

/** Map a compliance score to a traffic-light color. */
export function getTrafficLight(score: number): 'green' | 'yellow' | 'red' {
  if (typeof score !== 'number' || !Number.isFinite(score)) return 'red';
  if (score >= 75) return 'green';
  if (score >= 50) return 'yellow';
  return 'red';
}

/** Map the semantic processing-risk level to the GDPR risk traffic-light color. */
export function getProcessingTrafficLight(riskLevel: string): 'grey' | 'green' | 'yellow' | 'red' {
  if (
    riskLevel === 'not-evaluated' ||
    riskLevel === 'neutral' ||
    riskLevel === 'grey' ||
    riskLevel === 'gray'
  )
    return 'grey';
  if (riskLevel === 'high' || riskLevel === 'red') return 'red';
  if (riskLevel === 'medium' || riskLevel === 'yellow' || riskLevel === 'orange') return 'yellow';
  return 'green';
}

/**
 * Determine the processing-risk level purely from triggered impact flags. This
 * is the semantic equivalent of the UI live-report's risk traffic light: it
 * reflects the data-processing risk for the affected data subjects, NOT the
 * completeness of the questionnaire.
 */
export function getProcessingRiskLevel(flags: Set<string> | string[]): 'low' | 'medium' | 'high' {
  const set = flags instanceof Set ? flags : new Set(Array.isArray(flags) ? flags : []);

  if (
    set.has('art22') ||
    set.has('special-categories') ||
    set.has('art10') ||
    set.has('art6-no-basis') ||
    set.has('art6-3-basis-gap') ||
    set.has('trainingLegalBasisGap') ||
    set.has('output-legal-basis-gap') ||
    set.has('art9-no-exception') ||
    set.has('art9-exception-unvalidated') ||
    set.has('art10-no-basis') ||
    set.has('art22-no-exception') ||
    set.has('art22-safeguards-missing') ||
    set.has('art22-special-category-invalid') ||
    set.has('consent-quality-gap') ||
    set.has('balancing-test-gap') ||
    set.has('training-balancing-gap') ||
    set.has('high-residual-risk') ||
    set.has('transfer-no-instrument') ||
    set.has('transfer-art49-invalid') ||
    set.has('transfer-assessment-missing') ||
    set.has('breach-data-subject-notification-gap') ||
    set.has('art36-prior-consultation-required') ||
    set.has('dpo-appointment-duty-review')
  ) {
    return 'high';
  }
  if (
    set.has('large-scale') ||
    set.has('vulnerable') ||
    set.has('third-country') ||
    set.has('transfer-art49-derogation') ||
    set.has('transfer-supplementary-measures-missing') ||
    set.has('art64CompatibilityGap') ||
    set.has('liAssessmentGap') ||
    set.has('purpose-limitation-gap') ||
    set.has('information-obligations-gap') ||
    set.has('data-subject-rights-gap') ||
    set.has('right-to-object-gap') ||
    set.has('privacy-by-design-gap') ||
    set.has('security-measures-gap') ||
    set.has('data-quality-gap') ||
    set.has('tom-effectiveness-gap') ||
    set.has('processor-contract-gap') ||
    set.has('breach-process-gap') ||
    set.has('breach-documentation-gap') ||
    set.has('processing-record-gap') ||
    set.has('accountability-gap') ||
    set.has('regular-review-gap') ||
    set.has('processor-role-gap') ||
    set.has('joint-controller-arrangement-missing') ||
    set.has('rights-19-20-gap') ||
    set.has('information-obligations-detail-gap') ||
    set.has('privacy-default-gap') ||
    set.has('tom-32-resilience-gap') ||
    set.has('avv-minimum-clauses-missing') ||
    set.has('breach-content-gap') ||
    set.has('retention-deletion-gap') ||
    set.has('public-area-monitoring') ||
    set.has('evaluation-based-decision')
  ) {
    return 'medium';
  }
  return 'low';
}

function hasAssessmentInput(answers: AnswerMap): boolean {
  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) return false;
  return Object.values(answers).some((value) => {
    if (Array.isArray(value)) {
      return value.some((item) => item != null && String(item).trim() !== '');
    }
    return value != null && String(value).trim() !== '';
  });
}

/**
 * Calculate the overall compliance score from an array of section scores.
 * Equal-weights all sections that have at least one visible question; sections
 * with `total === 0` are excluded so they cannot pull the score below 100 %.
 */
export function calculateOverallScore(
  sectionScores: Array<{ score: number; total?: number }>,
): number {
  if (!Array.isArray(sectionScores) || sectionScores.length === 0) return 0;

  const scorable = sectionScores.filter((s) => typeof s.total !== 'number' || s.total > 0);
  const effective = scorable.length > 0 ? scorable : sectionScores;

  const validScores = effective.map((s) =>
    typeof s.score === 'number' && Number.isFinite(s.score)
      ? Math.max(0, Math.min(100, s.score))
      : 0,
  );

  const sum = validScores.reduce((a, b) => a + b, 0);
  return Math.round(sum / validScores.length);
}

/**
 * Generate a comprehensive DSGVO assessment breakdown — section scores, DPIA
 * determination, impact flags, traffic lights.
 *
 * @param answers DSGVO answer map
 * @param industryCode fallback industry code (the DSGVO answer wins)
 * @param options `{ mussListe, clock }` — runtime gate + injectable clock,
 *   pre-bound by the SPA bridge.
 */
export function generateScoreBreakdown(
  answers: AnswerMap,
  industryCode = 'none',
  options: ScoringOptions = {},
): any {
  const clock = options.clock || DEFAULT_CLOCK;
  if (!answers || typeof answers !== 'object') {
    answers = {};
  }
  answers = visibleAnswers(answers);
  const hasInput = hasAssessmentInput(answers);

  const effectiveIndustry = resolveIndustryCode(answers, industryCode);
  const wp248 = calculateWP248Score(answers, effectiveIndustry);

  // ── Collect impact flags ──
  const impactFlags = new Set<string>();

  if (answers['daten-1'] === 'yes') impactFlags.add('special-categories');
  if (answers['daten-2'] === 'yes') impactFlags.add('art10');
  if (answers['daten-2b'] === 'no') impactFlags.add('art10-no-basis');
  if (answers['daten-3'] === 'yes') impactFlags.add('vulnerable');
  if (answers['daten-4'] === 'yes') impactFlags.add('large-scale');
  if (
    (answers['daten-4'] === 'yes' || answers['daten-4'] === 'no') &&
    (answers['dsfa-5'] === 'yes' || answers['dsfa-5'] === 'no') &&
    answers['daten-4'] !== answers['dsfa-5']
  ) {
    impactFlags.add('large-scale-inconsistent');
  }
  if (answers['rechte-4'] === 'yes') impactFlags.add('art22');
  if (answers['avv-2'] === 'yes') impactFlags.add('third-country');
  if (answers['avv-2'] === 'yes' && (answers['avv-3'] === 'scc' || answers['avv-3'] === 'bcr')) {
    if (answers['avv-4'] !== 'yes') impactFlags.add('transfer-assessment-missing');
    if (answers['avv-5'] !== 'yes') impactFlags.add('transfer-supplementary-measures-missing');
  }
  if (
    (answers['rechte-4'] === 'yes' || answers['rechte-4c'] === 'yes') &&
    answers['daten-1'] === 'yes' &&
    answers['rechtsgrund-2'] !== 'art9-2-a' &&
    answers['rechtsgrund-2'] !== 'art9-2-g'
  ) {
    impactFlags.add('art22-special-category-invalid');
  }
  // EDSA 28/2024 legitimate-interest checklist for
  // training. Multi-select answers cannot use the generic per-question
  // `impact` map (that map is keyed by a single answer value, not by "is
  // this array complete"), so the completeness check is combinatorial here,
  // matching the existing art22-special-category-invalid pattern above.
  if (answers['rechtsgrund-1-training'] === 'legitimate') {
    const liSelected = Array.isArray(answers['rechtsgrund-1-li-check'])
      ? answers['rechtsgrund-1-li-check']
      : [];
    const liRequired = [
      'namedInterest',
      'necessity',
      'balancingReasonableExpectations',
      'transparencyObjection',
      'modelAnonymityAssessment',
      'unlawfulTrainingImpact',
    ];
    // Interest, necessity and balancing carry the legal basis itself (Art. 6(1)(f)). Without any
    // selection the question may simply be open.
    const liCore = ['namedInterest', 'necessity', 'balancingReasonableExpectations'];
    if (liSelected.length > 0 && !liCore.every((item) => liSelected.includes(item))) {
      impactFlags.add('training-balancing-gap');
    } else if (!liRequired.every((item) => liSelected.includes(item))) {
      impactFlags.add('liAssessmentGap');
    }
  }
  // Art. 21(1) ties the right to object to processing based on Art. 6(1)(e) or (f).
  if (
    answers['rechte-3'] === 'no' &&
    ['rechtsgrund-1', 'rechtsgrund-1-training', 'rechtsgrund-1-output'].some(
      (id) => answers[id] === 'public' || answers[id] === 'legitimate',
    )
  ) {
    impactFlags.add('right-to-object-gap');
  }
  // Art. 37(1): public bodies (a), regular and systematic monitoring on a large scale (b), special
  // categories or data on criminal offences on a large scale (c).
  const largeScale = answers['daten-4'] === 'yes' || answers['dsfa-5'] === 'yes';
  if (
    answers['rolle-3'] === 'no' &&
    (answers['scope-industry'] === 'public' ||
      answers['scope-sector-type'] === 'public' ||
      answers['dsfa-3b'] === 'yes' ||
      (largeScale &&
        (answers['dsfa-3'] === 'yes' ||
          answers['daten-1'] === 'yes' ||
          answers['daten-2'] === 'yes')))
  ) {
    impactFlags.add('dpo-appointment-duty-review');
  }

  // Which answers raised each impact flag, so derived WP248 criteria can name
  // their origin.
  const flagSources = new Map<string, Set<string>>();
  for (const section of DATA.SECTIONS) {
    for (const question of section.questions ?? []) {
      if (!isQuestionVisibleForAnswers(question, answers)) continue;
      const answer = answers[question.id];
      if (answer == null || answer === '' || !question.impact?.[answer]) continue;

      const impactList = Array.isArray(question.impact[answer])
        ? question.impact[answer]
        : [question.impact[answer]];

      for (const flag of impactList as string[]) {
        if (typeof flag === 'string' && !flag.startsWith('wp248:')) {
          impactFlags.add(flag);
          if (!flagSources.has(flag)) flagSources.set(flag, new Set());
          flagSources.get(flag)!.add(question.id);
        }
      }
    }
  }

  // A gap in a duty of another role has no consequence here (facts about the data always have).
  for (const flag of [...impactFlags]) {
    if (!flagCountsForRole(flag, answers)) impactFlags.delete(flag);
  }

  // ── WP248 criteria backfill ──
  // Criteria derived from other answers carry the question ids that raised
  // them (criteriaSources); directly answered criteria are not listed there.
  const criteriaSet = new Set(wp248.criteria);
  const directCriteria = new Set(wp248.criteria);
  const derivedSources = new Map<string, Set<string>>();
  const backfill = (flag: string, criterion: string) => {
    if (!impactFlags.has(flag)) return;
    criteriaSet.add(criterion);
    if (directCriteria.has(criterion)) return;
    if (!derivedSources.has(criterion)) derivedSources.set(criterion, new Set());
    for (const id of flagSources.get(flag) ?? []) derivedSources.get(criterion)!.add(id);
  };
  backfill('special-categories', 'C4');
  backfill('vulnerable', 'C7');
  backfill('large-scale', 'C5');
  backfill('art22', 'C2');
  backfill('art10', 'C4');

  const effectiveMods =
    DATA.INDUSTRY_WEIGHT_MODS[effectiveIndustry] ?? DATA.INDUSTRY_WEIGHT_MODS.none;
  const effectiveScore = [...criteriaSet].reduce(
    (sum, c) => sum + (DATA.WP248_WEIGHTS[c] ?? 0) + (effectiveMods[c] ?? 0),
    0,
  );

  // ── DPIA determination ──
  const dpiaResult = determineDpiaStatus(
    effectiveScore,
    impactFlags,
    criteriaSet,
    answers,
    options,
  );

  if (answers['rolle-3'] === 'no' && DATA.nationalDpoDuty?.(answers, dpiaResult.status)) {
    impactFlags.add('dpo-appointment-duty-review');
    impactFlags.add('dpo-duty-national');
  }

  // Missing contents of a DPIA are a gap only where a DPIA is indicated.
  if (!['required', 'presumed-required', 'recommended'].includes(dpiaResult.status)) {
    for (const flag of [...impactFlags]) {
      if (/^dsfa-(content-.*|reevaluation)-gap$/.test(flag)) impactFlags.delete(flag);
    }
  }

  if ((dpiaResult.mussListeMatches?.length ?? 0) > 0) {
    impactFlags.add('dsfa-muss-liste');
  }

  // ── Section scores ──
  const sections = DATA.SECTIONS.map((sec) => ({
    ...calculateSectionScore(sec.key, answers),
    sectionId: sec.key,
    sectionLabel: DATA.SEC_META[sec.key]?.title ?? sec.key,
  }));

  const overallScore = calculateOverallScore(sections);
  const overallRiskLevel = hasInput ? getRiskLevel(overallScore, false) : 'not-evaluated';
  const processingRiskLevel = hasInput ? getProcessingRiskLevel(impactFlags) : 'not-evaluated';
  const effectiveRiskLevel =
    dpiaResult.status === 'not-applicable'
      ? 'not-evaluated'
      : processingRiskLevel === 'not-evaluated'
        ? 'not-evaluated'
        : dpiaResult.status === 'required' || dpiaResult.status === 'presumed-required'
          ? 'high'
          : dpiaResult.status === 'recommended' && processingRiskLevel === 'low'
            ? 'medium'
            : // While the DPIA review is open, "low" is not established; a higher level is.
              dpiaResult.status === 'review-required' && processingRiskLevel === 'low'
              ? 'not-evaluated'
              : processingRiskLevel;

  if (dpiaResult.status === 'required') {
    impactFlags.add('dsfa-required');
  } else if (dpiaResult.status === 'presumed-required') {
    impactFlags.add('dsfa-presumed-required');
  } else if (dpiaResult.status === 'recommended') {
    impactFlags.add('dsfa-recommended');
  }
  if (
    dpiaResult.status !== 'not-applicable' &&
    dpiaResult.mussListeReview &&
    (!dpiaResult.mussListeReview.complete || dpiaResult.mussListeReview.manualRequired)
  ) {
    impactFlags.add('dsfa-review-required');
  }

  // An open fact can still establish the obligation, beside an open review and a recommendation alike.
  if (
    hasInput &&
    ['review-required', 'recommended'].includes(dpiaResult.status) &&
    (dpiaResult.reason === 'art35-3-evaluation-open' || (dpiaResult.openFacts ?? []).length > 0)
  ) {
    impactFlags.add('dsfa-facts-open');
  }

  const gdprNotApplicable = dpiaResult.status === 'not-applicable';
  const displayCriteria = gdprNotApplicable ? [] : [...criteriaSet].sort();
  const displayScore = gdprNotApplicable ? 0 : effectiveScore;
  const reportFlags = gdprNotApplicable
    ? new Set([...impactFlags].filter((flag) => flag === 'gdpr-not-applicable'))
    : impactFlags;

  const triggeredFlags: string[] = [];
  if (displayCriteria.length > 0) triggeredFlags.push(`WP248: ${displayCriteria.join(', ')}`);
  if (reportFlags.has('special-categories')) triggeredFlags.push('special-categories');
  if (reportFlags.has('art10')) triggeredFlags.push('art10-criminal-data');
  if (reportFlags.has('art22')) triggeredFlags.push('art22-automated-decision');
  if (reportFlags.has('third-country')) triggeredFlags.push('third-country-transfer');
  if (reportFlags.has('large-scale')) triggeredFlags.push('large-scale-processing');
  if (reportFlags.has('vulnerable')) triggeredFlags.push('vulnerable-data-subjects');

  const complianceTrafficLight = hasInput ? getTrafficLight(overallScore) : 'grey';
  const riskTrafficLight = getProcessingTrafficLight(effectiveRiskLevel);

  return {
    overallScore,
    overallRiskLevel,
    // Never "low" next to a risk that is not evaluated.
    processingRiskLevel:
      effectiveRiskLevel === 'not-evaluated' ? 'not-evaluated' : processingRiskLevel,
    effectiveRiskLevel,
    complianceTrafficLight,
    riskTrafficLight,
    trafficLight: riskTrafficLight,
    dpia: {
      wpScore: displayScore,
      criteria: displayCriteria,
      criteriaSources: gdprNotApplicable
        ? {}
        : Object.fromEntries(
            [...derivedSources.entries()]
              .sort(([a], [b]) => a.localeCompare(b))
              .map(([criterion, ids]) => [criterion, [...ids].sort()]),
          ),
      status: dpiaResult.status,
      reason: dpiaResult.reason,
      trigger: dpiaResult.trigger,
      article: dpiaResult.article,
      explanation: dpiaResult.explanation,
      mussListe: dpiaResult.mussListe ?? null,
      mussListeMatches: dpiaResult.mussListeMatches ?? [],
      mussListeReview: dpiaResult.mussListeReview ?? null,
      openFacts: dpiaResult.openFacts ?? [],
    },
    sections,
    triggeredFlags,
    impactFlags: [...reportFlags],
    industry: effectiveIndustry,
    generatedAt: clock().toISOString(),
  };
}

/**
 * Determine DPIA (DSFA) requirement status. Hierarchical evaluation:
 * (0) GDPR scope gate; (1) every Art. 35(3) hard trigger, every applicable
 * Art. 35(4) positive-list hit and a stated high residual risk; (2) WP248
 * presumptions/recommendations; (3) facts that are not stated and an incomplete
 * or jurisdictionally unresolved Art. 35(4) review instead of an otherwise
 * negative result; (4) a fully reviewed negative result.
 * Stronger findings are never hidden by an incomplete checklist, and all
 * positive-list hits and review state remain audit-visible in parallel.
 *
 * @param options `{ mussListe }` gates the Art. 35(4) Muss-Liste step (default
 *   `true`). The clock is not used here.
 */
export function determineDpiaStatus(
  wp248Score: number,
  flags: Set<string> = new Set(),
  criteria: Set<string> = new Set(),
  answers: AnswerMap = {},
  options: ScoringOptions = {},
): DpiaResult {
  const _flags = flags instanceof Set ? flags : new Set<string>();
  const _criteria = criteria instanceof Set ? criteria : new Set<string>();
  const _answers = answers && typeof answers === 'object' ? answers : {};
  // Explicit option wins; otherwise fall back to the installed runtime default
  // (ON unless an SPA bridge installed the __RKF_DSFA_MUSS_LISTE__ opt-out). This
  // is what makes the graph path (which calls generateScoreBreakdown without an
  // explicit option) honour the opt-out too.
  const mussListeEnabled =
    options.mussListe === undefined ? _mussListeDefault() : options.mussListe !== false;

  // ── 0. Scope gate ──
  if (_flags.has('gdpr-not-applicable')) {
    return {
      status: 'not-applicable',
      reason: 'gdpr-not-applicable',
      trigger: null,
      article: 'Art. 2, Art. 3 DSGVO',
      explanation:
        'DSGVO nicht anwendbar (kein Personenbezug, kein räumlicher ' +
        'Anwendungsbereich oder Haushaltsausnahme) - keine DSFA-Pflichtprüfung nach Art. 35.',
      mussListe: null,
      mussListeMatches: [],
      mussListeReview: {
        complete: true,
        manualRequired: false,
        sector: 'not-applicable',
        bundesland: '',
        unresolvedIds: [],
        reviewed: 0,
        total: 0,
        reason: 'gdpr-not-applicable',
      },
    };
  }

  const rawSector = _answers['scope-sector-type'];
  const sectorType = rawSector === 'public' || rawSector === 'non-public' ? rawSector : 'unclear';
  const bundesland =
    typeof _answers['scope-bundesland'] === 'string' ? _answers['scope-bundesland'] : '';
  // The German DSK list only auto-applies for the German supervisory
  // jurisdiction; the resolver returns [] for any other/unknown country and
  // mussListeReviewState reports the manual-review duty in parallel.
  const jurisdictionCountry =
    typeof _answers['scope-jurisdiction-country'] === 'string'
      ? _answers['scope-jurisdiction-country']
      : '';
  const applicableEntries = mussListeEnabled
    ? DATA.applicableMussListe(sectorType, bundesland, jurisdictionCountry)
    : [];
  const matchingEntries = applicableEntries.filter(
    (entry) =>
      typeof entry.condition === 'function' && entry.condition(_answers, _criteria, _flags),
  );
  const serializeMussListeEntry = (entry: MussListeEntry): any => ({
    id: entry.id,
    authority: entry.authority,
    listNo: entry.listNo,
    version: entry.version,
    scope: entry.scope,
    title: entry.title,
    titleKey: entry.titleKey,
    citation: entry.citation,
    sourceRef: entry.sourceRef,
  });
  const mussListeMatches = matchingEntries.map(serializeMussListeEntry);
  const mussListeReview: MussListeReviewState = !mussListeEnabled
    ? {
        complete: false,
        manualRequired: true,
        sector: sectorType,
        bundesland,
        unresolvedIds: [],
        reviewed: 0,
        total: 0,
        reason: 'muss-list-engine-disabled',
      }
    : typeof DATA.mussListeReviewState === 'function'
      ? DATA.mussListeReviewState(_answers, sectorType, bundesland)
      : {
          complete: false,
          manualRequired: true,
          sector: sectorType,
          bundesland,
          unresolvedIds: [],
          reviewed: 0,
          total: applicableEntries.length,
          reason: 'muss-list-review-engine-unavailable',
        };
  const openFacts = DATA.openDpiaFacts?.(_answers, _criteria) ?? [];
  const withMussListeEvidence = (result: DpiaResult): DpiaResult => ({
    ...result,
    mussListe: result.mussListe ?? mussListeMatches[0] ?? null,
    mussListeMatches,
    mussListeReview,
    openFacts,
  });

  // ── 1. Art. 35(3) Hard Triggers ──
  const hardTriggers = DATA.ART35_HARD_TRIGGERS.filter(
    (trigger) => typeof trigger.condition === 'function' && trigger.condition(_criteria, _flags),
  );
  if (hardTriggers.length > 0) {
    const trigger = hardTriggers[0];
    return withMussListeEvidence({
      status: 'required',
      reason: 'art35-3-hard-trigger',
      trigger: trigger.id,
      article: trigger.article,
      explanation: `DSFA zwingend erforderlich gemäß ${trigger.article}: ${trigger.description}`,
    });
  }

  // ── 2. Art. 35(4) Muss-Liste ──
  if (matchingEntries.length > 0) {
    const entry = matchingEntries[0];
    const additionalMatches = matchingEntries.length - 1;
    return withMussListeEvidence({
      status: 'required',
      reason: 'muss-liste',
      trigger: entry.id,
      article: entry.citation || '',
      explanation:
        `DSFA zwingend erforderlich (${entry.citation}): ${entry.title}` +
        (additionalMatches > 0
          ? `; ${additionalMatches} weiterer/e Muss-Listen-Tatbestand/-bestände positiv.`
          : ''),
      mussListe: serializeMussListeEntry(entry),
    });
  }

  // ── 2b. High residual risk ──
  // Stated in the answers: Art. 35(1) requires a DPIA where a high risk is likely, listed or not,
  // and Art. 36(1) a consultation where it remains.
  if (_flags.has('high-residual-risk')) {
    return withMussListeEvidence({
      status: 'required',
      reason: 'high-residual-risk',
      trigger: null,
      article: 'Art. 35 Abs. 1 DSGVO',
      explanation:
        'DSFA erforderlich: Nach den Angaben bleibt voraussichtlich ein hohes Risiko für die Rechte und ' +
        'Freiheiten natürlicher Personen. Vor der Verarbeitung ist die Aufsichtsbehörde zu konsultieren.',
    });
  }

  // ── 3. WP248 "two criteria" rule of thumb ──
  // WP248 describes a rebuttable presumption ("in most cases"), not a new
  // statutory hard trigger. Keep it operationally strong without presenting it
  // as equivalent to Art. 35(3) or an applicable Art. 35(4) positive list.
  if (_criteria.size >= 2) {
    return withMussListeEvidence({
      status: 'presumed-required',
      reason: 'wp248-two-criteria',
      trigger: null,
      article: 'Art. 35(1) DSGVO i.V.m. EDSA WP248 rev.01',
      explanation:
        `Starke DSFA-Regelvermutung: ${_criteria.size} WP248-Kriterien erfüllt. ` +
        'Nach WP248 ist in den meisten Fällen eine DSFA durchzuführen; die finale Art.-35(1)-Entscheidung ist zu dokumentieren.',
    });
  }

  // ── 3b. WP248 score ≥ mandatory threshold ──
  if (
    typeof wp248Score === 'number' &&
    Number.isFinite(wp248Score) &&
    wp248Score >= DATA.WP248_DSFA_THRESHOLD
  ) {
    return withMussListeEvidence({
      status: 'recommended',
      reason: 'wp248-threshold',
      trigger: null,
      article: 'Art. 35(1) DSGVO i.V.m. EDSA WP248 rev.01',
      explanation: `DSFA dringend empfohlen: Der interne WP248-Priorisierungsscore ${wp248Score} erreicht den Produktschwellwert ${DATA.WP248_DSFA_THRESHOLD}; dies ist kein eigenständiger gesetzlicher Pflichttatbestand.`,
    });
  }

  // ── 4. WP248 score ≥ recommendation threshold ──
  const hasScoreRecommend =
    typeof wp248Score === 'number' &&
    Number.isFinite(wp248Score) &&
    wp248Score >= DATA.WP248_DSFA_RECOMMEND;
  if (hasScoreRecommend) {
    return withMussListeEvidence({
      status: 'recommended',
      reason: 'wp248-recommend',
      trigger: null,
      article: 'Art. 35(1) DSGVO i.V.m. EDSA WP248 rev.01',
      explanation:
        `DSFA empfohlen: WP248-Score ${wp248Score} im Grenzbereich ` +
        `(Schwellwert: ${DATA.WP248_DSFA_THRESHOLD}, Empfehlung ab: ${DATA.WP248_DSFA_RECOMMEND}).`,
    });
  }

  // ── 4b. Lone special-category (Art. 9) / criminal-data (Art. 10) ──
  // A single WP248 criterion C4 (special categories or Art. 10 data, no further
  // criterion): not mandatory under Art. 35(3)(b) (which requires "large scale"),
  // but a DSFA is recommended per WP248 rev.01 C4. This mirrors the lone-Art.22
  // (C2) recommend line and removes the misleading "not required" verdict for a
  // case the engine already rates as high processing risk. `_criteria.size <= 1`
  // is load-bearing: a second criterion lets the two-criteria rule (step 3) take
  // over to `required`, so this never downgrades a stronger verdict. The
  // `!vulnerable` carve-out keeps the more specific special-categories-vulnerable
  // reason (step 6) for that combination instead of shadowing it. INVARIANT: this
  // stays safe only while `large-scale` is coupled to its own criterion C5, so
  // Art. 9/10 + large-scale yields size 2 and the two-criteria rule (step 3) returns
  // `required` before reaching here. A future high-risk flag that does NOT add a
  // criterion would need this stage re-ordered against step 5.
  if (
    (_flags.has('special-categories') || _flags.has('art10')) &&
    !_flags.has('vulnerable') &&
    _criteria.size <= 1
  ) {
    return withMussListeEvidence({
      status: 'recommended',
      reason: 'special-categories-single-criterion',
      trigger: null,
      article: 'Art. 35(1) DSGVO i.V.m. EDSA WP248 rev.01 (C4)',
      explanation:
        'DSFA empfohlen: Verarbeitung besonderer Datenkategorien bzw. ' +
        'strafrechtlicher Daten (WP248 rev.01, Kriterium C4). Fachliche Einzelfallprüfung ' +
        'angezeigt; bei großem Umfang wird die DSFA nach Art. 35 Abs. 3 lit. b zwingend.',
      mussListe: null,
    });
  }

  // ── 5. Single-case flags ──
  if (_flags.has('special-categories') && _flags.has('large-scale')) {
    return withMussListeEvidence({
      status: 'required',
      reason: 'special-categories-large-scale',
      trigger: 'art35-3-b',
      article: 'Art. 35(3)(b) DSGVO',
      explanation: 'DSFA erforderlich: Verarbeitung besonderer Datenkategorien in großem Umfang.',
    });
  }

  // ── 6. Soft signal: special-category data of vulnerable data subjects ──
  if (_flags.has('special-categories') && _flags.has('vulnerable')) {
    return withMussListeEvidence({
      status: 'recommended',
      reason: 'special-categories-vulnerable',
      trigger: null,
      article: 'Art. 35(1) DSGVO i.V.m. WP248 rev.01 (C4, C7)',
      explanation:
        'DSFA empfohlen: besondere Datenkategorien schutzbedürftiger Betroffener ' +
        '(z. B. Patientendaten). Fachliche Einzelfallprüfung; bei großem Umfang wird die ' +
        'DSFA nach Art. 35 Abs. 3 lit. b zwingend.',
      mussListe: null,
    });
  }

  // ── 6b. Listed case of Art. 35(3) with an open fact ──
  // Like an open must-list item: a missing answer is not a negative answer, so it replaces an
  // otherwise negative verdict only. An open must-list review stays visible as parallel evidence.
  const openTrigger = DATA.ART35_HARD_TRIGGERS.find(
    (trigger) => typeof trigger.open === 'function' && trigger.open(_criteria, _flags, _answers),
  );
  if (openTrigger) {
    return withMussListeEvidence({
      status: 'review-required',
      reason: openTrigger.openReason || 'art35-3-review-open',
      trigger: null,
      article: openTrigger.article,
      explanation:
        `Prüfung erforderlich: Für ${openTrigger.article} fehlt die Angabe, ob sich Entscheidungen ` +
        'mit rechtlicher oder ähnlich erheblicher Wirkung auf die Bewertung stützen.',
    });
  }

  // ── 6c. Any other open fact ──
  if (openFacts.length > 0) {
    return withMussListeEvidence({
      status: 'review-required',
      reason: 'dpia-facts-open',
      trigger: null,
      article: 'Art. 35 Abs. 1 und 3 DSGVO',
      explanation: `Prüfung erforderlich: Es fehlen ${openFacts.length} Angaben, von denen die DSFA-Pflicht abhängt.`,
    });
  }

  // ── 7. Art. 35(4) review completeness / jurisdiction ──
  // A missing answer is not a negative answer. The open review is retained as
  // parallel evidence on every stronger result above; only an otherwise
  // negative verdict is replaced here. Public-sector lists are issued by the
  // competent federal/state authority and require a manual jurisdiction path.
  if (!mussListeReview.complete || mussListeReview.manualRequired) {
    const explanations: Record<string, string> = {
      'competent-public-authority-list':
        'Prüfung erforderlich: Für öffentliche Stellen ist die Art.-35(4)-Liste der zuständigen Bundes- oder Landesaufsichtsbehörde vollständig zu prüfen.',
      'sector-jurisdiction-unresolved':
        'Prüfung erforderlich: Die Trägerschaft ist nicht eindeutig bestimmt; erst danach kann die zuständige Art.-35(4)-Muss-Liste vollständig geprüft werden.',
      'non-german-authority-list':
        'Prüfung erforderlich: Die deutsche DSK-Muss-Liste gilt nur für die deutsche Aufsichtsjurisdiktion. Die Art.-35(4)-Liste der zuständigen Aufsichtsbehörde ist manuell zu prüfen.',
      'dsk-checklist-incomplete': `Prüfung erforderlich: ${mussListeReview.reviewed}/${mussListeReview.total} Positionen der DSK-Muss-Liste wurden explizit mit Ja oder Nein bewertet.`,
      'muss-list-engine-disabled':
        'Prüfung erforderlich: Die automatisierte Art.-35(4)-Muss-Listen-Prüfung ist deaktiviert.',
      'muss-list-review-engine-unavailable':
        'Prüfung erforderlich: Der Vollständigkeitsnachweis für die Art.-35(4)-Muss-Liste ist nicht verfügbar.',
    };
    return withMussListeEvidence({
      status: 'review-required',
      reason: mussListeReview.reason,
      trigger: null,
      article: 'Art. 35 Abs. 1 und 4 DSGVO',
      explanation:
        explanations[mussListeReview.reason] ||
        'Prüfung erforderlich: Die Art.-35(4)-Muss-Listen-Prüfung ist nicht vollständig abgeschlossen.',
    });
  }

  // ── 8. Fully reviewed negative result ──
  const scoreDisplay =
    typeof wp248Score === 'number' && Number.isFinite(wp248Score) ? wp248Score : 0;
  return withMussListeEvidence({
    status: 'not-required',
    reason: 'no-trigger-identified',
    trigger: null,
    article: 'Art. 35(1) DSGVO',
    explanation:
      `Aus den vollständig geprüften Kriterien wurde kein automatischer DSFA-Pflichttatbestand abgeleitet. ` +
      `WP248-Score: ${scoreDisplay} (unterhalb Schwellwert ${DATA.WP248_DSFA_THRESHOLD}). ` +
      'Die dokumentierte Art.-35(1)-Einzelfallbewertung bleibt maßgeblich.',
  });
}

/** Format a DPIA status result for UI display. */
export function formatDpiaStatus(dpiaResult: { status?: string }): {
  label: string;
  color: string;
  icon: string;
} {
  const map: Record<string, { label: string; color: string; icon: string }> = {
    required: { label: 'DSFA erforderlich', color: '#dc2626', icon: '⚠' },
    'presumed-required': {
      label: 'DSFA regelmäßig erforderlich – Einzelfall dokumentieren',
      color: '#b45309',
      icon: '⚠',
    },
    recommended: { label: 'DSFA empfohlen', color: '#d97706', icon: '⚡' },
    'review-required': { label: 'DSFA-Pflichtprüfung offen', color: '#b45309', icon: '⚠' },
    'not-required': {
      label: 'Kein Pflichttatbestand aus geprüften Kriterien',
      color: '#6b7280',
      icon: 'ℹ',
    },
    'not-applicable': { label: 'DSGVO nicht anwendbar', color: '#6b7280', icon: 'ℹ' },
  };
  return map[dpiaResult?.status as string] ?? { label: 'Unbekannt', color: '#6b7280', icon: '?' };
}

/** Validate scoring inputs. */
export function validateScoringInput(answers: AnswerMap): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  if (!answers || typeof answers !== 'object' || Array.isArray(answers)) {
    errors.push('answers must be a plain object');
    return { valid: false, errors };
  }

  for (const [key, value] of Object.entries(answers)) {
    if (typeof key !== 'string') {
      errors.push(`Question ID must be a string, got: ${typeof key}`);
    }
    if (
      value !== null &&
      value !== undefined &&
      typeof value !== 'string' &&
      !Array.isArray(value)
    ) {
      errors.push(`Answer for '${key}' must be a string, array, or null`);
    }
  }

  return { valid: errors.length === 0, errors };
}
