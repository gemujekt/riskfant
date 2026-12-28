/**
 * @file eu-ai-act/flowchart-engine.ts — EU AI Act classification engine.
 *
 * Stateless business logic for navigating the EU AI Act classification wizard
 * (Step 5): question state, answer tracking, obligation accumulation, and the
 * normative risk classification (finalizeClassification).
 *
 * INJECTED QUESTION TREE: the question tree `rc` (from data/eu-ai-act/questions.js)
 * is not imported by the engine. It is a CONTENT PACK datum that the adapter
 * INJECTS once via {@link installAiActQuestions}. Each question's
 * `getNext(answer, state)` is a pure transition that mutates the working state
 * copy; the engine simply drives them. The catalogue stays physical in the SPA;
 * the global-free core reads the installed tree.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Normative EU AI Act risk class. */
export type AiActRiskClass =
  | 'prohibited' | 'high' | 'limited' | 'manufacturerOnly' | 'minimal'
  | 'gpaiModel' | 'gpaiModelSystemicRisk'
  | 'authorisedRepresentative' | 'outOfScope' | 'excluded';

/** The classification state threaded through the wizard (loose, duck-typed
 * shape). */
export interface ClassificationState {
  currentQuestion: string | null;
  answers: Record<string, any>;
  obligations: Set<string>;
  statusNotes: string[];
  history: string[];
  highRisk: boolean;
  highRiskBasis: string[];
  becomeProvider: boolean;
  art25ProviderHandoverCandidates: string[];
  prohibited: boolean;
  prohibitedPractices: string[];
  transparencyFunctions: string[];
  exclusions: string[];
  isGPAI: boolean;
  gpaiSystemicRisk: boolean;
  annexISectionBLimited: boolean;
  result: string | null;
  aiActRiskClass: AiActRiskClass | null;
  classificationFinalized: boolean;
  entityProps: Record<string, any>;
  productLawContext: Record<string, any>;
  assessmentFacts: Record<string, any>;
  futureProhibitionPractices: string[];
  [key: string]: any;
}

/** A single question in the `rc` tree. `getNext` is a pure transition. */
interface RcQuestion {
  getNext?: (answer: any, state: ClassificationState) => string | null;
  /** `leavesOpen`: choosing the option leaves a fact open, so the result is provisional. */
  options?: Array<{ value: string; leavesOpen?: boolean; [key: string]: any }>;
  migrationDefault?: any;
  [key: string]: any;
}

// ── Injected question tree ──────────────────────────────────────────────────
let RC: Record<string, RcQuestion> = {};

/**
 * Install the EU AI Act question tree `rc` from data/eu-ai-act/questions.js
 * (adapter/bridge use). Idempotent.
 */
export function installAiActQuestions(rc: Record<string, RcQuestion>): void {
  if (!rc || typeof rc !== 'object') return;
  RC = rc;
}

/** Create a fresh, empty classification state. */
export function createClassificationState(seed: Record<string, any> = {}): ClassificationState {
  return {
    currentQuestion: 'A0',
    answers: {},
    obligations: new Set(),
    statusNotes: [],
    history: [],
    highRisk: false,
    highRiskBasis: [],
    becomeProvider: false,
    art25ProviderHandoverCandidates: [],
    prohibited: false,
    prohibitedPractices: [],
    transparencyFunctions: [],
    exclusions: [],
    isGPAI: false,
    gpaiSystemicRisk: false,
    annexISectionBLimited: false,
    result: null,
    aiActRiskClass: null,
    classificationFinalized: false,
    entityProps: { ...(seed.entityProps ?? {}) },
    productLawContext: {
      schemaVersion: 'eu-ai-act-product-law-context/v1',
      legalLayer: seed.productLawContext?.legalLayer ?? seed.legalLayer ?? 'current-law',
      selectedLawIds: [],
      sectionAIds: [],
      sectionBIds: [],
      ...(seed.productLawContext ?? {}),
    },
    assessmentFacts: { ...(seed.assessmentFacts ?? {}) },
    futureProhibitionPractices: Array.isArray(seed.futureProhibitionPractices)
      ? [...seed.futureProhibitionPractices]
      : [],
  };
}

/** Reset an existing state object in-place to initial defaults. */
export function resetState(state: ClassificationState): ClassificationState {
  state.currentQuestion = 'A0';
  state.answers = {};
  state.obligations = new Set();
  state.statusNotes = [];
  state.history = [];
  state.highRisk = false;
  state.highRiskBasis = [];
  state.becomeProvider = false;
  state.art25ProviderHandoverCandidates = [];
  state.prohibited = false;
  state.prohibitedPractices = [];
  state.transparencyFunctions = [];
  state.exclusions = [];
  state.isGPAI = false;
  state.gpaiSystemicRisk = false;
  state.annexISectionBLimited = false;
  state.result = null;
  state.aiActRiskClass = null;
  state.classificationFinalized = false;
  state.entityProps = {};
  state.productLawContext = {
    schemaVersion: 'eu-ai-act-product-law-context/v1',
    legalLayer: 'current-law',
    selectedLawIds: [],
    sectionAIds: [],
    sectionBIds: [],
  };
  state.assessmentFacts = {};
  state.futureProhibitionPractices = [];
  return state;
}

function selectedValues(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item !== 'none')
    : [];
}

/**
 * High-risk solely under Art. 6(1) with Annex I Section B. Art. 2(2) then leaves Art. 16, 25 and 26
 * inapplicable. An Annex III area counts only when it makes the system high-risk: a documented
 * Art. 6(3) exception does not.
 */
export function isSectionBOnlyHighRisk(state: Record<string, any> | null | undefined): boolean {
  if (state?.annexISectionBLimited !== true) return false;
  const sectionA = state.annexISectionA ?? state.productLawContext?.sectionAIds;
  const sectionB = state.annexISectionB ?? state.productLawContext?.sectionBIds;
  if (selectedValues(sectionB).length === 0 || selectedValues(sectionA).length > 0) return false;
  const basis = selectedValues(state.highRiskBasis);
  return basis.length > 0
    ? !basis.some((entry) => entry.startsWith('Annex III'))
    : selectedValues(state.annexIII).length === 0;
}

/**
 * True when the organisation itself makes a modification under Art. 25(1) to a high-risk system and
 * thereby takes over the provider role.
 */
export function hasArt25ProviderHandover(state: Record<string, any> | null | undefined): boolean {
  return state?.highRisk === true
    && state.prohibited !== true
    && selectedValues(state.art25ProviderHandoverCandidates).length > 0
    && !isSectionBOnlyHighRisk(state);
}

/**
 * Process a user's answer and advance the classification state. Returns a NEW
 * state object (immutable update). Auto-finalizes on a terminal transition.
 */
export function processAnswer(
  state: ClassificationState,
  questionId: string,
  answer: any,
  options: { allowMigrationDefaults?: boolean } = {},
): ClassificationState {
  if (!questionId || typeof questionId !== 'string') {
    console.warn('[RKF-FlowEngine] processAnswer: questionId must be a non-empty string');
    return state;
  }

  if (!RC[questionId]) {
    console.warn(`[RKF-FlowEngine] processAnswer: unknown question '${questionId}'`);
    return state;
  }

  if (!state || typeof state !== 'object') {
    console.warn('[RKF-FlowEngine] processAnswer: state must be an object');
    return state;
  }

  if (state.classificationFinalized === true || state.currentQuestion === null) {
    console.warn('[RKF-FlowEngine] processAnswer: classification is already complete');
    return state;
  }

  // Replay with `migrationDefault` answers is opt-in (allowMigrationDefaults).
  // Without it, a caller cannot skip an unanswered question merely by naming a
  // later question ID.
  let replayState = state;
  if (options.allowMigrationDefaults === true) {
    const autoVisited = new Set<string>();
    while (
      replayState.currentQuestion !== questionId
      && replayState.currentQuestion
      && !autoVisited.has(replayState.currentQuestion)
    ) {
      const skippedQuestion = RC[replayState.currentQuestion];
      if (!skippedQuestion || !Object.prototype.hasOwnProperty.call(skippedQuestion, 'migrationDefault')) break;
      autoVisited.add(replayState.currentQuestion);
      const migrationAnswer = Array.isArray(skippedQuestion.migrationDefault)
        ? [...skippedQuestion.migrationDefault]
        : skippedQuestion.migrationDefault;
      replayState = processAnswer(
        replayState,
        replayState.currentQuestion,
        migrationAnswer,
        options,
      );
    }
  }

  if (replayState.currentQuestion !== questionId) {
    console.warn(`[RKF-FlowEngine] processAnswer: expected current question '${state.currentQuestion}', got '${questionId}'`);
    return state;
  }

  if (replayState !== state) {
    return processAnswer(replayState, questionId, answer, options);
  }

  const newState: ClassificationState = {
    ...state,
    answers: { ...state.answers, [questionId]: answer },
    history: [...state.history, questionId],
    obligations: new Set(state.obligations),
    statusNotes: [...state.statusNotes],
    highRiskBasis: [...state.highRiskBasis],
    art25ProviderHandoverCandidates: [...(state.art25ProviderHandoverCandidates ?? [])],
    prohibitedPractices: [...(state.prohibitedPractices ?? [])],
    transparencyFunctions: [...(state.transparencyFunctions ?? [])],
    exclusions: [...(state.exclusions ?? [])],
    productLawContext: {
      ...(state.productLawContext ?? {}),
      selectedLawIds: [...(state.productLawContext?.selectedLawIds ?? [])],
      sectionAIds: [...(state.productLawContext?.sectionAIds ?? [])],
      sectionBIds: [...(state.productLawContext?.sectionBIds ?? [])],
      currentLaw: state.productLawContext?.currentLaw
        ? {
            ...state.productLawContext.currentLaw,
            sectionAIds: [...(state.productLawContext.currentLaw.sectionAIds ?? [])],
            sectionBIds: [...(state.productLawContext.currentLaw.sectionBIds ?? [])],
          }
        : undefined,
      adoptedFuture: state.productLawContext?.adoptedFuture
        ? {
            ...state.productLawContext.adoptedFuture,
            sectionAIds: [...(state.productLawContext.adoptedFuture.sectionAIds ?? [])],
            sectionBIds: [...(state.productLawContext.adoptedFuture.sectionBIds ?? [])],
          }
        : undefined,
    },
    assessmentFacts: { ...(state.assessmentFacts ?? {}) },
    futureProhibitionPractices: [...(state.futureProhibitionPractices ?? [])],
  };

  const question = RC[questionId];
  if (typeof question.getNext === 'function') {
    try {
      const nextQId = question.getNext(answer, newState);
      newState.currentQuestion = (nextQId && typeof nextQId === 'string') ? nextQId : null;
    } catch (err) {
      console.error(`[RKF-FlowEngine] getNext() error for question '${questionId}':`, err);
      return state;
    }
  } else {
    newState.currentQuestion = null;
  }

  if (hasArt25ProviderHandover(newState)) {
    // Once both Art. 25 facts are established, subsequent role-scoped
    // questions must treat the modifying party as provider. Finalization still
    // owns the terminal obligation injection and prohibited-practice override.
    newState.becomeProvider = true;
  }

  if (newState.currentQuestion === null && !newState.classificationFinalized) {
    return finalizeClassification(newState);
  }

  return newState;
}

/** Provider that initially placed the assessed system on the market, not one by takeover under Art. 25. */
function isInitialProvider(state: ClassificationState): boolean {
  return state.answers?.E1 === 'provider'
    || selectedValues(state.answers?.E4).includes('additionalProviderRole')
    || selectedValues(state.answers?.S1).includes('placeOnMarketAI');
}

function cumulativeEntityRoles(state: ClassificationState): Set<string> {
  const roles = new Set<string>();
  const primaryRole = state.answers?.E1;
  // A product manufacturer that meets no criterion of E3 is assessed in its additional roles only.
  const outsideManufacturerRole = primaryRole === 'productManufacturer'
    && Array.isArray(state.answers?.E3)
    && selectedValues(state.answers.E3).length === 0;
  if (typeof primaryRole === 'string' && primaryRole && !outsideManufacturerRole) {
    roles.add(primaryRole);
  }
  for (const source of [
    state.assessmentFacts?.entityRoles,
    state.assessmentFacts?.art50?.roles,
  ]) {
    if (!Array.isArray(source)) continue;
    for (const role of source) {
      if (role === 'provider' || role === 'deployer') roles.add(role);
    }
  }
  if (state.becomeProvider === true) roles.add('provider');
  return roles;
}

/**
 * Result of a general-purpose AI model for which no class of an AI system applies. The risk classes
 * describe systems; the obligations of a model provider follow from Art. 53 and 55. Also maps
 * results stored as 'minimal'. Every other class is returned unchanged.
 */
export function gpaiModelClass<T>(
  riskClass: T,
  facts: { isGPAI?: unknown; gpaiSystemicRisk?: unknown } | null | undefined,
): T | 'gpaiModel' | 'gpaiModelSystemicRisk' {
  if (riskClass !== 'minimal' || facts?.isGPAI !== true) return riskClass;
  return facts.gpaiSystemicRisk === true ? 'gpaiModelSystemicRisk' : 'gpaiModel';
}

/**
 * Compute the normative EU AI Act risk class for a terminal state and inject
 * role-scoped obligation IDs. Precedence (strict, top-down): outOfScope →
 * excluded → authorisedRepresentative → prohibited → high → limited →
 * manufacturerOnly → general-purpose AI model → minimal. Pure: returns a NEW state object.
 */
export function finalizeClassification(state: ClassificationState): ClassificationState {
  if (!state || typeof state !== 'object') {
    console.warn('[RKF-FlowEngine] finalizeClassification: invalid state');
    return state;
  }

  const newState: ClassificationState = {
    ...state,
    obligations: new Set(state.obligations),
    statusNotes: [...(state.statusNotes ?? [])],
    highRiskBasis: [...(state.highRiskBasis ?? [])],
  };

  // ─── Precedence: scope / exclusion first ──
  if (newState.result === 'outOfScope') {
    newState.aiActRiskClass = 'outOfScope';
    newState.highRisk = false;
    newState.prohibited = false;
    newState.becomeProvider = false;
    newState.gpaiSystemicRisk = false;
    newState.obligations.clear();
    newState.highRiskBasis = [];
    newState.prohibitedPractices = [];
    newState.transparencyFunctions = [];
    newState.classificationFinalized = true;
    return newState;
  }
  if (newState.result === 'excluded') {
    newState.aiActRiskClass = 'excluded';
    newState.highRisk = false;
    newState.prohibited = false;
    newState.becomeProvider = false;
    newState.gpaiSystemicRisk = false;
    newState.obligations.clear();
    newState.highRiskBasis = [];
    newState.prohibitedPractices = [];
    newState.transparencyFunctions = [];
    newState.classificationFinalized = true;
    return newState;
  }

  if (newState.answers?.E1 === 'authorisedRepresentative') {
    newState.aiActRiskClass = 'authorisedRepresentative';
    newState.result = 'classified';
    newState.classificationFinalized = true;
    return newState;
  }

  // ─── In-scope risk class ──
  let riskClass: AiActRiskClass;
  if (newState.prohibited === true) {
    riskClass = 'prohibited';
  } else if (newState.highRisk === true) {
    riskClass = 'high';
  } else if (Array.isArray(newState.transparencyFunctions) && newState.transparencyFunctions.length > 0) {
    riskClass = 'limited';
  } else if (newState.obligations instanceof Set && newState.obligations.has('productManufacturer')) {
    riskClass = 'manufacturerOnly';
  } else {
    riskClass = gpaiModelClass('minimal', newState) as AiActRiskClass;
  }

  newState.aiActRiskClass = riskClass;

  const sectionBOnlyHighRisk = isSectionBOnlyHighRisk(newState);
  // Art. 2(2) does not list Art. 4a. One note replaces the group and its other notes.
  if (sectionBOnlyHighRisk && newState.obligations.delete('specialCategoryBiasSafeguards')) {
    newState.obligations.delete('specialCategoryBiasSafeguardsCurrent');
    newState.statusNotes = newState.statusNotes.filter((note: string) => !note.includes('Art. 4a'));
    newState.statusNotes.push('The system is high-risk only under Annex I, Section B. According to the wording of Art. 2(2), Art. 4a does not apply to it. Do not rely on Art. 4a for processing special categories of personal data; assess the processing under data protection law.');
  }
  const art25Candidates = selectedValues(newState.art25ProviderHandoverCandidates);
  if (riskClass === 'high' && art25Candidates.length > 0 && !sectionBOnlyHighRisk) {
    newState.becomeProvider = true;
    newState.obligations.add('handover');
    // While the modifying party is open, the note on the attribution recorded with E2A stands instead.
    if (!selectedValues(newState.answers?.E2A).includes('unknown')) {
      newState.statusNotes.push('Art. 25 provider handover confirmed for a high-risk AI system; provider obligations are assigned to the modifying party.');
    }
  } else if (art25Candidates.length > 0) {
    newState.statusNotes.push('Potential Art. 25 modification facts were recorded, but provider handover was not applied because no high-risk Art. 25 condition was established in this assessment.');
  }

  // Art. 4 binds every provider and deployer of an AI system, whichever question established the role.
  // Whether it binds a system under Annex I, Section B only is left open (Art. 2(2)): the group is
  // assigned there as well and carries that state instead of a start date.
  const entityRoles = cumulativeEntityRoles(newState);
  const deployerPersonalUseExcluded =
    Array.isArray(newState.exclusions) && newState.exclusions.includes('personalUse');
  if (entityRoles.has('provider') || (entityRoles.has('deployer') && !deployerPersonalUseExcluded)) {
    newState.obligations.add('aiLiteracy');
  }

  if (
    riskClass === 'high'
    && !sectionBOnlyHighRisk
    && selectedValues(newState.assessmentFacts?.ownProviderModifications).length > 0
  ) {
    newState.statusNotes.push('Your role as provider does not change when you modify your own system. A substantial modification requires a new conformity assessment (Art. 43(4)).');
  }

  // Art. 25(1)(c) concerns a system that was not high-risk before the change, so a changed intended
  // purpose counts irrespective of the class assessed here.
  const thirdPartyModifications = selectedValues(newState.assessmentFacts?.art25ThirdPartyModifications);
  if (
    thirdPartyModifications.length > 0
    && riskClass !== 'prohibited'
    && !sectionBOnlyHighRisk
    && (riskClass === 'high' || thirdPartyModifications.includes('repurpose'))
  ) {
    if (isInitialProvider(newState)) {
      newState.obligations.add('initialProviderCooperation');
      newState.statusNotes.push('A third party puts its name on the system, substantially modifies it or changes its intended purpose. Under Art. 25(1) and (2), it is considered the provider of that specific system, and you no longer are. You cooperate with it, unless you have clearly specified that your system is not to be changed into a high-risk AI system. Your obligations for the system you continue to offer unmodified remain.');
    } else {
      newState.statusNotes.push('A third party modifies the system. Under Art. 25(1) it is considered the provider of the modified high-risk system. Clarify who fulfils the provider obligations.');
    }
  }

  // Art. 2(12) also excludes a system in a product whose manufacturer has no high-risk system.
  if (
    (riskClass === 'minimal' || (riskClass === 'manufacturerOnly' && newState.isGPAI !== true))
    && Array.isArray(newState.exclusions)
    && newState.exclusions.includes('openSource')
  ) {
    newState.aiActRiskClass = 'excluded';
    newState.result = 'excluded';
    newState.classificationFinalized = true;
    newState.statusNotes.push('Free and open-source AI system exclusion applies under Art. 2(12) because no high-risk, prohibited-practice or Art. 50 transparency trigger was identified.');
    newState.obligations.clear();
    return newState;
  }

  // Art. 2(12) does not exclude high-risk systems or systems that fall under Art. 5 or Art. 50.
  if (newState.isGPAI !== true && Array.isArray(newState.exclusions) && newState.exclusions.includes('openSource')) {
    if (riskClass === 'prohibited') {
      newState.statusNotes.push('The open-source exclusion under Art. 2(12) does not apply because the system falls under Art. 5.');
    } else if (riskClass === 'high') {
      newState.statusNotes.push('The open-source exclusion under Art. 2(12) does not apply because the system is a high-risk AI system.');
    } else if (riskClass === 'limited') {
      newState.statusNotes.push('The open-source exclusion under Art. 2(12) does not apply because the system falls under Art. 50.');
    }
  }

  if (riskClass === 'prohibited') {
    newState.highRisk = false;
    newState.highRiskBasis = [];
    newState.becomeProvider = false;
    // Art. 5 concerns the AI system; Chapter V binds the provider of a model irrespective of it.
    const preserve = new Set([
      'aiLiteracy', 'gpaiProvider', 'gpaiProviderOpenSourceNonSystemic', 'gpaiSystemicRisk',
    ]);
    newState.obligations = new Set(
      [...newState.obligations].filter((obligationId) => preserve.has(obligationId)),
    );
    newState.obligations.add('prohibited');
  }

  // ─── Role-scoped obligation injection for high-risk systems ──
  if (riskClass === 'high' && !sectionBOnlyHighRisk) {
    if (entityRoles.has('provider') || entityRoles.has('productManufacturer')) {
      newState.obligations.add('providerHighRisk');
    }
    if (entityRoles.has('deployer') && !deployerPersonalUseExcluded) {
      newState.obligations.add('deployerHighRisk');
    }
    if (newState.becomeProvider !== true && entityRoles.has('distributor')) {
      newState.obligations.add('distributorHighRisk');
    }
    if (newState.becomeProvider !== true && entityRoles.has('importer')) {
      newState.obligations.add('importerHighRisk');
    }
  } else if (riskClass === 'high' && sectionBOnlyHighRisk) {
    newState.statusNotes.push('Annex I, Section B high-risk path detected: Art. 2(2) limits the AI Act provisions that apply. Sector-specific legal review remains required before treating Chapter III obligations as applicable.');
  }

  // E4 records regulatory facts before the risk classification is known.
  // High-risk-only controls must therefore be resolved here, never directly
  // from the user's context selection. Deleting first also removes these ids
  // when an imported snapshot already carries them.
  newState.obligations.delete('craArticle15Presumption');
  newState.obligations.delete('significantDesignChangeReview');
  const regulatoryFacts = Array.isArray(newState.assessmentFacts?.regulatoryContext)
    ? newState.assessmentFacts.regulatoryContext.filter((value: unknown) => typeof value === 'string')
    : [];
  if (riskClass === 'high') {
    const roles = cumulativeEntityRoles(newState);
    const entityType = newState.answers?.E1 ?? null;
    const effectiveRole = newState.becomeProvider === true
      ? 'provider'
      : roles.has(entityType) ? entityType : ([...roles][0] ?? null);
    if (
      regulatoryFacts.includes('craArticle12Satisfied')
      && ['provider', 'productManufacturer', 'importer', 'distributor'].includes(effectiveRole)
    ) {
      newState.obligations.add('craArticle15Presumption');
    }
    if (
      regulatoryFacts.some((value: string) =>
        value === 'article111LegacyTypeModel' || value === 'significantDesignChange')
      && ['provider', 'deployer', 'productManufacturer', 'importer', 'distributor'].includes(effectiveRole)
    ) {
      newState.obligations.add('significantDesignChangeReview');
    }
  }

  if (newState.result === null) {
    newState.result = 'classified';
  }
  newState.classificationFinalized = true;

  return newState;
}

/** Shallow accessor: read the normative EU AI Act risk class (null pre-finalize). */
export function getAiActRiskClass(state: ClassificationState): AiActRiskClass | null {
  return state?.aiActRiskClass ?? null;
}

function trustedLegalReplayContext(productLawContext: Record<string, any> | null | undefined) {
  const context = productLawContext && typeof productLawContext === 'object'
    ? productLawContext
    : {};
  return {
    schemaVersion: context.schemaVersion ?? 'eu-ai-act-product-law-context/v1',
    legalLayer: context.legalLayer ?? 'current-law',
    nciiCsamApplicable: context.nciiCsamApplicable === true,
    legalStatus: context.legalStatus,
    legalStatusVerifiedAt: context.legalStatusVerifiedAt,
    ojPublicationDate: context.ojPublicationDate,
    entryIntoForce: context.entryIntoForce,
    asOfDate: context.asOfDate,
  };
}

/**
 * Navigate back one step and replay the retained path. Replaying is required:
 * question transitions derive obligations and legal contexts, so merely moving
 * the pointer would leave stale downstream facts after an answer is changed.
 */
export function goBack(state: ClassificationState): ClassificationState {
  if (state.history.length === 0) return state;

  const targetQuestion = state.history[state.history.length - 1] ?? 'A0';
  const retainedIds = state.history.slice(0, -1);
  let replayed = createClassificationState({
    // Only externally verified legal provenance survives. Product selections,
    // relationships and section membership are derived again from retained
    // answers so navigating back cannot resurrect downstream facts.
    productLawContext: trustedLegalReplayContext(state.productLawContext),
  });
  for (const questionId of retainedIds) {
    if (replayed.currentQuestion !== questionId || !Object.prototype.hasOwnProperty.call(state.answers, questionId)) {
      return replayed;
    }
    replayed = processAnswer(replayed, questionId, state.answers[questionId]);
  }
  if (replayed.currentQuestion !== targetQuestion) return replayed;
  return {
    ...replayed,
    currentQuestion: targetQuestion,
    classificationFinalized: false,
    result: null,
    aiActRiskClass: null,
  };
}

/** Get a question definition from the installed catalog. */
export function getQuestion(questionId: string): RcQuestion | null {
  return RC[questionId] ?? null;
}

/** Get the total number of registered questions in the installed catalog. */
export function getQuestionCount(): number {
  return Object.keys(RC).length;
}

/** Calculate overall progress through the questionnaire. */
export function getProgress(state: ClassificationState): { current: number; total: number; percentage: number } {
  const answered = Object.keys(state.answers).length;
  const total = getQuestionCount();
  return {
    current: answered,
    total,
    percentage: total > 0 ? Math.min(100, Math.round((answered / total) * 100)) : 0,
  };
}

/** Calculate per-section progress (sections identified by question-ID prefix). */
export function getSectionProgress(state: ClassificationState): Array<{
  section: string; label: string; answered: number; estimated: number; percentage: number; completed: boolean;
}> {
  const catalogKeys = Object.keys(RC);

  const sections = [
    { section: 'gate', label: 'AI System Gate', prefix: 'A' },
    { section: 'entity', label: 'Entity Type', prefix: 'E' },
    { section: 'highRisk', label: 'High-Risk', prefix: 'HR' },
    { section: 'scope', label: 'Scope', prefix: 'S' },
    { section: 'rules', label: 'Rules', prefix: 'R' },
  ];

  return sections.map(({ section, label, prefix }) => {
    const catalogQs = catalogKeys.filter((id) => id.startsWith(prefix));
    const answered = Object.keys(state.answers).filter((id) => id.startsWith(prefix)).length;
    const estimated = catalogQs.length || 1;

    return {
      section,
      label,
      answered,
      estimated,
      percentage: Math.round((answered / estimated) * 100),
      completed: answered >= estimated,
    };
  });
}

/** Complete = currentQuestion is null and result is set. */
export function isComplete(state: ClassificationState): boolean {
  return state.currentQuestion === null && state.result !== null;
}

/** Get accumulated obligation IDs. */
export function getObligations(state: ClassificationState): string[] {
  return [...state.obligations];
}

/** Whether the system is classified as high-risk. */
export function isHighRisk(state: ClassificationState): boolean {
  return state.highRisk === true;
}

/** Reasons for high-risk classification. */
export function getHighRiskBasis(state: ClassificationState): string[] {
  return [...state.highRiskBasis];
}

/** Status notes accumulated during the flow. */
export function getStatusNotes(state: ClassificationState): string[] {
  return [...state.statusNotes];
}

/** Entries of an answer path whose answer leaves a fact open, as the chosen option states. */
export function openFacts<T extends { questionId?: string; answer?: any }>(answerPath: T[]): T[] {
  return (Array.isArray(answerPath) ? answerPath : []).filter((entry) => {
    const answers = [entry?.answer].flat();
    return (RC[entry?.questionId ?? '']?.options ?? []).some(
      (option) => option.leavesOpen === true && answers.includes(option.value),
    );
  });
}

/** The answer to a specific question. */
export function getAnswer(state: ClassificationState, questionId: string): any {
  return state.answers[questionId];
}

/** Export the classification state as a JSON-serializable object. */
export function exportAnswers(state: ClassificationState): Record<string, any> {
  return {
    currentQuestion: state.currentQuestion,
    answers: { ...state.answers },
    obligations: [...state.obligations],
    statusNotes: [...state.statusNotes],
    history: [...state.history],
    highRisk: state.highRisk,
    highRiskBasis: [...state.highRiskBasis],
    becomeProvider: state.becomeProvider,
    art25ProviderHandoverCandidates: [...(state.art25ProviderHandoverCandidates ?? [])],
    prohibited: state.prohibited === true,
    prohibitedPractices: [...(state.prohibitedPractices ?? [])],
    transparencyFunctions: [...(state.transparencyFunctions ?? [])],
    exclusions: [...(state.exclusions ?? [])],
    isGPAI: state.isGPAI === true,
    gpaiSystemicRisk: state.gpaiSystemicRisk === true,
    annexISectionBLimited: state.annexISectionBLimited === true,
    result: state.result,
    aiActRiskClass: state.aiActRiskClass ?? null,
    classificationFinalized: state.classificationFinalized === true,
    entityProps: { ...state.entityProps },
    productLawContext: {
      ...(state.productLawContext ?? {}),
      selectedLawIds: [...(state.productLawContext?.selectedLawIds ?? [])],
      sectionAIds: [...(state.productLawContext?.sectionAIds ?? [])],
      sectionBIds: [...(state.productLawContext?.sectionBIds ?? [])],
      currentLaw: state.productLawContext?.currentLaw
        ? {
            ...state.productLawContext.currentLaw,
            sectionAIds: [...(state.productLawContext.currentLaw.sectionAIds ?? [])],
            sectionBIds: [...(state.productLawContext.currentLaw.sectionBIds ?? [])],
          }
        : undefined,
      adoptedFuture: state.productLawContext?.adoptedFuture
        ? {
            ...state.productLawContext.adoptedFuture,
            sectionAIds: [...(state.productLawContext.adoptedFuture.sectionAIds ?? [])],
            sectionBIds: [...(state.productLawContext.adoptedFuture.sectionBIds ?? [])],
          }
        : undefined,
    },
    assessmentFacts: { ...(state.assessmentFacts ?? {}) },
    futureProhibitionPractices: [...(state.futureProhibitionPractices ?? [])],
  };
}

/** Reconstruct a ClassificationState from an exported object. */
export function importAnswers(exported: Record<string, any>): ClassificationState {
  if (!exported || typeof exported !== 'object') {
    return createClassificationState();
  }

  const VALID_RISK_CLASSES = new Set([
    'prohibited', 'high', 'limited', 'manufacturerOnly', 'minimal', 'gpaiModel', 'gpaiModelSystemicRisk',
    'authorisedRepresentative', 'outOfScope', 'excluded',
  ]);
  const importedRiskClass = typeof exported.aiActRiskClass === 'string'
    && VALID_RISK_CLASSES.has(exported.aiActRiskClass)
    ? (gpaiModelClass(exported.aiActRiskClass, exported) as AiActRiskClass)
    : null;

  return {
    currentQuestion: Object.prototype.hasOwnProperty.call(exported, 'currentQuestion')
      ? exported.currentQuestion
      : 'A0',
    answers: exported.answers ?? {},
    obligations: new Set(Array.isArray(exported.obligations) ? exported.obligations : []),
    statusNotes: Array.isArray(exported.statusNotes) ? exported.statusNotes : [],
    history: Array.isArray(exported.history) ? exported.history : [],
    highRisk: exported.highRisk === true,
    highRiskBasis: Array.isArray(exported.highRiskBasis) ? exported.highRiskBasis : [],
    becomeProvider: exported.becomeProvider === true,
    art25ProviderHandoverCandidates: Array.isArray(exported.art25ProviderHandoverCandidates)
      ? exported.art25ProviderHandoverCandidates
      : [],
    prohibited: exported.prohibited === true,
    prohibitedPractices: Array.isArray(exported.prohibitedPractices) ? exported.prohibitedPractices : [],
    transparencyFunctions: Array.isArray(exported.transparencyFunctions) ? exported.transparencyFunctions : [],
    exclusions: Array.isArray(exported.exclusions) ? exported.exclusions : [],
    isGPAI: exported.isGPAI === true,
    gpaiSystemicRisk: exported.gpaiSystemicRisk === true,
    annexISectionBLimited: exported.annexISectionBLimited === true,
    result: exported.result ?? null,
    aiActRiskClass: importedRiskClass,
    classificationFinalized: exported.classificationFinalized === true,
    entityProps: exported.entityProps ?? {},
    productLawContext: exported.productLawContext && typeof exported.productLawContext === 'object'
      ? {
          ...exported.productLawContext,
          selectedLawIds: Array.isArray(exported.productLawContext.selectedLawIds)
            ? [...exported.productLawContext.selectedLawIds]
            : [],
          sectionAIds: Array.isArray(exported.productLawContext.sectionAIds)
            ? [...exported.productLawContext.sectionAIds]
            : [],
          sectionBIds: Array.isArray(exported.productLawContext.sectionBIds)
            ? [...exported.productLawContext.sectionBIds]
            : [],
        }
      : createClassificationState().productLawContext,
    assessmentFacts: exported.assessmentFacts && typeof exported.assessmentFacts === 'object'
      ? { ...exported.assessmentFacts }
      : {},
    futureProhibitionPractices: Array.isArray(exported.futureProhibitionPractices)
      ? [...exported.futureProhibitionPractices]
      : [],
  };
}

/** Validate that a state object is structurally sound. */
export function validateState(state: ClassificationState): string[] {
  const errors: string[] = [];

  if (!state || typeof state !== 'object') {
    errors.push('State must be a non-null object');
    return errors;
  }

  if (typeof state.currentQuestion !== 'string' && state.currentQuestion !== null) {
    errors.push('currentQuestion must be a string or null');
  }

  if (!state.obligations || typeof (state.obligations as any).has !== 'function') {
    errors.push('obligations must be a Set');
  }

  if (!Array.isArray(state.history)) {
    errors.push('history must be an Array');
  }

  if (!Array.isArray(state.statusNotes)) {
    errors.push('statusNotes must be an Array');
  }

  if (!Array.isArray(state.highRiskBasis)) {
    errors.push('highRiskBasis must be an Array');
  }

  if (typeof state.highRisk !== 'boolean') {
    errors.push('highRisk must be a boolean');
  }

  if (typeof state.becomeProvider !== 'boolean') {
    errors.push('becomeProvider must be a boolean');
  }

  if (!state.answers || typeof state.answers !== 'object' || Array.isArray(state.answers)) {
    errors.push('answers must be a plain object');
  }

  if (!state.productLawContext || typeof state.productLawContext !== 'object' || Array.isArray(state.productLawContext)) {
    errors.push('productLawContext must be a plain object');
  }

  if (!state.assessmentFacts || typeof state.assessmentFacts !== 'object' || Array.isArray(state.assessmentFacts)) {
    errors.push('assessmentFacts must be a plain object');
  }

  return errors;
}
