/**
 * @file src/data/eu-ai-act/classification-context.js
 * @module data/eu-ai-act/classification-context
 *
 * Canonical, persistence-safe classification context for the EU AI Act flow.
 *
 * Product-law identity is deliberately independent from questionnaire IDs.
 * `HR1` and `HR2` are presentation/navigation details; persisted consumers use
 * stable legal-instrument IDs in `productLawContext.selectedLawIds`. Older
 * answer-only snapshots remain supported and are migrated on read.
 */

export const AI_ACT_LEGAL_LAYERS = Object.freeze({
  CURRENT_LAW: 'current-law',
  ADOPTED_FUTURE: 'adopted-future',
  IN_FORCE: 'in-force',
});

export const PRODUCT_LAW_CONTEXT_SCHEMA_VERSION = 'eu-ai-act-product-law-context/v1';

export const PRODUCT_LAW_IDS = Object.freeze({
  machinery: 'eu:regulation:2023/1230',
  toys: 'eu:directive:2009/48',
  recreationalCraft: 'eu:directive:2013/53',
  lifts: 'eu:directive:2014/33',
  atex: 'eu:directive:2014/34',
  radioEquipment: 'eu:directive:2014/53',
  pressureEquipment: 'eu:directive:2014/68',
  cablewayInstallations: 'eu:regulation:2016/424',
  ppe: 'eu:regulation:2016/425',
  gaseousAppliances: 'eu:regulation:2016/426',
  medicalDevices: 'eu:regulation:2017/745',
  ivdMedicalDevices: 'eu:regulation:2017/746',
  civilAviation: 'eu:regulation:300/2008',
  twoThreeWheelVehicles: 'eu:regulation:168/2013',
  agriculturalVehicles: 'eu:regulation:167/2013',
  marineEquipment: 'eu:directive:2014/90',
  railInteroperability: 'eu:directive:2016/797',
  motorVehicles: 'eu:regulation:2018/858',
  civilAviationSafety: 'eu:regulation:2018/1139',
});

const PRODUCT_LAW_VALUE_BY_ID = Object.freeze(
  Object.fromEntries(Object.entries(PRODUCT_LAW_IDS).map(([value, id]) => [id, value])),
);

const CURRENT_SECTION_B_VALUES = new Set([
  'civilAviation',
  'twoThreeWheelVehicles',
  'agriculturalVehicles',
  'marineEquipment',
  'railInteroperability',
  'motorVehicles',
  'civilAviationSafety',
]);

/** Normalise alias values found in imports to the public v2 values. */
export function normalizeAiActLegalLayer(value) {
  const raw = String(value || '').trim();
  if (['adopted-future', 'adopted', 'future', 'formally-adopted-pending-oj'].includes(raw)) {
    return AI_ACT_LEGAL_LAYERS.ADOPTED_FUTURE;
  }
  if (['in-force', 'inForce', 'effective', 'binding-omnibus'].includes(raw)) {
    return AI_ACT_LEGAL_LAYERS.IN_FORCE;
  }
  return AI_ACT_LEGAL_LAYERS.CURRENT_LAW;
}

export function productLawIdFromValue(value) {
  if (typeof value !== 'string') return null;
  if (PRODUCT_LAW_VALUE_BY_ID[value]) return value;
  return PRODUCT_LAW_IDS[value] ?? null;
}

export function productLawValueFromId(id) {
  return PRODUCT_LAW_VALUE_BY_ID[id] ?? null;
}

/**
 * Resolve the Annex-I section for a stable product-law ID at a legal layer.
 * Machinery is the only instrument moved by Regulation (EU) 2026/1744:
 * Section A in the historical Regulation (EU) 2024/1689 baseline and Section B
 * in the amended in-force layer. The older future-layer token is accepted on
 * import only.
 */
export function resolveProductLawSection(
  productLawId,
  legalLayer = AI_ACT_LEGAL_LAYERS.CURRENT_LAW,
) {
  const id = productLawIdFromValue(productLawId);
  const value = id ? productLawValueFromId(id) : null;
  if (!value) return null;
  if (value === 'machinery') {
    return normalizeAiActLegalLayer(legalLayer) === AI_ACT_LEGAL_LAYERS.CURRENT_LAW ? 'A' : 'B';
  }
  return CURRENT_SECTION_B_VALUES.has(value) ? 'B' : 'A';
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

// Arrays and Sets are unwrapped; malformed scalars are tolerated for imports.
function toArray(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (value instanceof Set) return [...value].filter(Boolean);
  if (value == null || value === '') return [];
  return [value];
}

/** Drop the terminal `none` sentinel used by multi-select questions. */
function selectedValues(value) {
  return toArray(value).filter((v) => v !== 'none');
}

function answersFromSlice(aiactSlice = {}) {
  const flowchart = aiactSlice?.flowchart ?? {};
  if (aiactSlice?.answers && typeof aiactSlice.answers === 'object') return aiactSlice.answers;
  if (flowchart?.answers && typeof flowchart.answers === 'object') return flowchart.answers;
  return {};
}

/**
 * Art. 50 transparency function -> role that the function establishes for the
 * assessed organisation. A role-specific function is an explicit fact that the
 * organisation acts in that role for the assessed AI system.
 */
export const ART_50_FUNCTION_ROLES = Object.freeze({
  interactNaturalPersons: 'provider',
  syntheticContent: 'provider',
  deepfake: 'deployer',
  publicInterestText: 'deployer',
  emotionBiometric: 'deployer',
  emotionRecognition: 'deployer',
  biometricCategorisation: 'deployer',
});

const ENTITY_ROLES = new Set(['provider', 'deployer']);

function roleValues(value) {
  return toArray(value).filter((role) => ENTITY_ROLES.has(role));
}

/**
 * Resolve the cumulative provider/deployer roles of the assessed organisation
 * without changing the backwards-compatible single-choice E1 answer.
 *
 * Single source of truth for every role-dependent obligation (the
 * `providerHighRisk`/`deployerHighRisk` catalogue entries in questions.js and
 * the Art. 27 FRIA resolver in fria.js). Accepts both the live flowchart engine
 * state (`answers`, `assessmentFacts`, `becomeProvider`,
 * `transparencyFunctions`) and a persisted `aiact` slice, which additionally
 * carries the exported `entityRoles`/`art50Roles` arrays. E1 remains the
 * fallback for stored states without the cumulative role facts.
 *
 * @param {object} state - flowchart engine state or `aiact` slice
 * @param {string[]} [functions] - Art. 50 functions to derive roles from
 * @returns {string[]} unique roles, subset of ['provider', 'deployer']
 */
export function resolveEntityRoles(state, functions = state?.transparencyFunctions) {
  const roles = new Set([
    ...roleValues(state?.entityRoles),
    ...roleValues(state?.art50Roles),
    ...roleValues(state?.assessmentFacts?.entityRoles),
    ...roleValues(state?.assessmentFacts?.art50?.roles),
  ]);
  const primaryRole = state?.answers?.E1 ?? state?.entityProps?.entityType ?? null;
  if (ENTITY_ROLES.has(primaryRole)) roles.add(primaryRole);
  if (state?.becomeProvider === true) roles.add('provider');
  for (const functionId of selectedValues(functions)) {
    const role = ART_50_FUNCTION_ROLES[functionId];
    if (role) roles.add(role);
  }
  return [...roles];
}

const ART_6_3_EXCEPTION_GROUNDS = new Set([
  'narrowProceduralTask',
  'humanOutputImprovement',
  'patternDetection',
  'preparatoryTask',
]);

/** Values of the HR5 answer; older single-choice answers are expanded. */
export function art63AnswerValues(answer) {
  if (Array.isArray(answer)) return answer.filter(Boolean);
  if (answer === 'yes') return ['yes'];
  if (answer === 'no') {
    return ['narrowProceduralTask', 'noSignificantRisk', 'noProfiling', 'documentedAssessment'];
  }
  return [];
}

/** True when the HR5 answer establishes every condition of the Art. 6(3) exception. */
export function isArt63ExceptionFullyDocumented(answer) {
  const values = art63AnswerValues(answer);
  return (
    values.some((value) => ART_6_3_EXCEPTION_GROUNDS.has(value)) &&
    values.includes('noSignificantRisk') &&
    values.includes('noProfiling') &&
    values.includes('documentedAssessment')
  );
}

/** Art. 50 functions that place the system in Annex III point 1(c). */
export function hasEmotionRecognitionFunction(functions) {
  return selectedValues(functions).some((value) =>
    ['emotionRecognition', 'emotionBiometric'].includes(value),
  );
}

/**
 * Annex III areas that make the system high-risk under Art. 6(2): the selected areas unless the
 * Art. 6(3) exception is documented, and point 1 when emotion recognition is recorded under Art. 50.
 *
 * @param {{annexIII?:string[], answers?:object, transparencyFunctions?:string[]}} facts
 * @returns {string[]}
 */
export function highRiskAnnexIIIAreas(facts = {}) {
  const selected = isArt63ExceptionFullyDocumented(facts.answers?.HR5)
    ? []
    : selectedValues(facts.annexIII);
  return unique([
    ...selected,
    ...(hasEmotionRecognitionFunction(facts.transparencyFunctions) ? ['biometrics'] : []),
  ]);
}

function persistedProductLawContext(aiactSlice = {}) {
  return aiactSlice?.productLawContext ?? aiactSlice?.flowchart?.productLawContext ?? null;
}

/**
 * Build the canonical persisted context. Accepts stable IDs and older option
 * values, making it suitable both for live question transitions and imports.
 */
export function createProductLawContext(input = {}) {
  const legalLayer = normalizeAiActLegalLayer(input.legalLayer);
  const selectedLawIds = unique(
    toArray(input.selectedLawIds ?? input.productLawIds)
      .map(productLawIdFromValue)
      .filter(Boolean),
  );
  const currentSectionAIds = selectedLawIds.filter(
    (id) => resolveProductLawSection(id, AI_ACT_LEGAL_LAYERS.CURRENT_LAW) === 'A',
  );
  const currentSectionBIds = selectedLawIds.filter(
    (id) => resolveProductLawSection(id, AI_ACT_LEGAL_LAYERS.CURRENT_LAW) === 'B',
  );
  const futureSectionAIds = selectedLawIds.filter(
    (id) => resolveProductLawSection(id, AI_ACT_LEGAL_LAYERS.ADOPTED_FUTURE) === 'A',
  );
  const futureSectionBIds = selectedLawIds.filter(
    (id) => resolveProductLawSection(id, AI_ACT_LEGAL_LAYERS.ADOPTED_FUTURE) === 'B',
  );
  const sectionAIds =
    legalLayer === AI_ACT_LEGAL_LAYERS.CURRENT_LAW ? currentSectionAIds : futureSectionAIds;
  const sectionBIds =
    legalLayer === AI_ACT_LEGAL_LAYERS.CURRENT_LAW ? currentSectionBIds : futureSectionBIds;

  return {
    schemaVersion: PRODUCT_LAW_CONTEXT_SCHEMA_VERSION,
    legalLayer,
    selectedLawIds,
    sectionAIds,
    sectionBIds,
    currentLaw: { sectionAIds: currentSectionAIds, sectionBIds: currentSectionBIds },
    adoptedFuture: { sectionAIds: futureSectionAIds, sectionBIds: futureSectionBIds },
    relationship: input.relationship ?? null,
    safetyFunction: input.safetyFunction ?? null,
    failureEndangersHealthSafety: input.failureEndangersHealthSafety ?? null,
    thirdPartyAssessmentReason: input.thirdPartyAssessmentReason ?? null,
    nciiCsamApplicable: input.nciiCsamApplicable === true,
    legalStatus: input.legalStatus ?? null,
    legalStatusVerifiedAt: input.legalStatusVerifiedAt ?? null,
    ojPublicationDate: input.ojPublicationDate ?? null,
    entryIntoForce: input.entryIntoForce ?? null,
    asOfDate: input.asOfDate ?? null,
    derivedFromAnswers: input.derivedFromAnswers === true,
  };
}

/**
 * Derive the product-law context with stable legal IDs from a slice that
 * holds only the HR1/HR2/HR6 answers.
 * The answer semantics are HR1 = Section B and HR2 = Section A; this function
 * is the authoritative mapping of those fields. Machinery is re-sectioned for
 * future/in-force views.
 */
export function productLawContextFromSlice(aiactSlice = {}, options = {}) {
  const answers = answersFromSlice(aiactSlice);
  const persisted = persistedProductLawContext(aiactSlice);
  const legalLayer = normalizeAiActLegalLayer(
    options.legalLayer ?? persisted?.legalLayer ?? aiactSlice?.legalLayer,
  );

  const answerSelectedLawIds = unique(
    [
      ...selectedValues(answers.HR1),
      ...selectedValues(answers.HR2),
      ...selectedValues(answers.HR6),
      ...selectedValues(aiactSlice?.annexISectionA),
      ...selectedValues(aiactSlice?.annexISectionB),
      ...selectedValues(aiactSlice?.flowchart?.annexISectionA),
      ...selectedValues(aiactSlice?.flowchart?.annexISectionB),
    ].map(productLawIdFromValue),
  );
  const hasCanonicalAnswerFacts = ['HR1', 'HR2', 'HR6'].some((key) =>
    Object.prototype.hasOwnProperty.call(answers, key),
  );
  if (persisted && Array.isArray(persisted.selectedLawIds)) {
    return createProductLawContext({
      ...persisted,
      legalLayer,
      selectedLawIds: hasCanonicalAnswerFacts ? answerSelectedLawIds : persisted.selectedLawIds,
    });
  }

  const selectedLawIds = answerSelectedLawIds;

  return createProductLawContext({
    legalLayer,
    selectedLawIds,
    relationship: answers.HR2R ?? answers.HR6R ?? null,
    safetyFunction: answers.HR7 ?? null,
    failureEndangersHealthSafety: answers.HR8 ?? null,
    thirdPartyAssessmentReason: answers.HR3 ?? null,
    derivedFromAnswers: selectedLawIds.length > 0,
  });
}

/** Resolve canonical classification facts from a persisted `aiact` slice. */
export function resolveClassificationContext(aiactSlice = {}, options = {}) {
  const flowchart = aiactSlice?.flowchart ?? {};
  const answers = answersFromSlice(aiactSlice);

  const annexIIIAreas = unique([
    ...selectedValues(answers.HR4 ?? []),
    ...selectedValues(aiactSlice?.annexIII ?? []),
    ...selectedValues(flowchart?.annexIII ?? []),
  ]);

  const productLawContext = productLawContextFromSlice(aiactSlice, options);
  const annexISectionA = productLawContext.sectionAIds.map(productLawValueFromId).filter(Boolean);
  const annexISectionB = productLawContext.sectionBIds.map(productLawValueFromId).filter(Boolean);
  const safetyComponentCategories = selectedValues(answers.HR6 ?? []);
  const productIntegrated =
    productLawContext.selectedLawIds.length > 0 || safetyComponentCategories.length > 0;
  const entityType = typeof answers.E1 === 'string' && answers.E1 ? answers.E1 : null;

  return {
    answers,
    riskClass: aiactSlice?.aiActRiskClass ?? flowchart?.aiActRiskClass ?? null,
    highRisk: aiactSlice?.highRisk === true || flowchart?.highRisk === true,
    prohibited: aiactSlice?.prohibited === true || flowchart?.prohibited === true,
    annexIIIAreas,
    productLawContext,
    annexIContext: {
      productIntegrated,
      legalLayer: productLawContext.legalLayer,
      selectedLawIds: productLawContext.selectedLawIds,
      annexISectionA,
      annexISectionB,
      annexISectionAIds: productLawContext.sectionAIds,
      annexISectionBIds: productLawContext.sectionBIds,
      safetyComponentCategories,
      relationship: productLawContext.relationship,
      safetyFunction: productLawContext.safetyFunction,
      failureEndangersHealthSafety: productLawContext.failureEndangersHealthSafety,
      thirdPartyAssessmentReason: productLawContext.thirdPartyAssessmentReason,
    },
    entityType,
  };
}

/**
 * Cumulative roles and Art. 2 exclusions read from a persisted `aiact` slice.
 *
 * Companion to `resolveClassificationContext()` for role-dependent consumers
 * (the Art. 27 FRIA resolver in fria.js). A persisted slice carries the
 * exported `entityRoles`/`art50Roles` arrays and the engine's
 * `assessmentFacts` either at the top level or inside the exported
 * `flowchart`; the primary E1 answer stays the fallback for snapshots without
 * role facts.
 * Kept out of the classification context itself so the context's shape (part
 * of the content-assurance identity of the EU AI Act pack) stays unchanged.
 *
 * @param {object} aiactSlice - getState('aiact')
 * @returns {{ entityRoles:string[], exclusions:string[] }}
 */
export function resolveEntityRolesFromSlice(aiactSlice = {}) {
  const flowchart = aiactSlice?.flowchart ?? {};
  const entityRoles = resolveEntityRoles({
    answers: answersFromSlice(aiactSlice),
    entityRoles: aiactSlice?.entityRoles,
    art50Roles: aiactSlice?.art50Roles ?? flowchart?.art50Roles,
    assessmentFacts: aiactSlice?.assessmentFacts ?? flowchart?.assessmentFacts,
    entityProps: aiactSlice?.entityProps ?? flowchart?.entityProps,
    becomeProvider: aiactSlice?.becomeProvider === true || flowchart?.becomeProvider === true,
    transparencyFunctions: aiactSlice?.transparencyFunctions ?? flowchart?.transparencyFunctions,
  });
  const exclusions = unique([
    ...toArray(aiactSlice?.exclusions ?? []),
    ...toArray(flowchart?.exclusions ?? []),
  ]);
  return { entityRoles, exclusions };
}
