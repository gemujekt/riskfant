/**
 * EU AI Act Questionnaire
 *
 * This module contains the complete questionnaire catalog with all questions, options, and navigation logic.
 * Each question has an associated getNext() function that determines the next question based on user input.
 *
 * Questions are organized by section:
 * - Scope Gate (A0): Determine whether the object is an AI system
 * - Entity (E1-E3): Determine entity type and scope
 * - High Risk (HR1-HR6): Assess if system is high-risk
 * - Scope (S1): Territorial scope
 * - Rules (R1-R5): Transparency and GPAI obligations
 *
 * Source: EU AI Act (Regulation (EU) 2024/1689)
 */

import { AI_ACT_NORM_CALENDAR } from './norm-calendar.js';
import {
  hasAnnexIII5bCreditContext,
  hasAnnexIII5cInsuranceContext,
  resolveFriaApplicability,
} from './fria.js';
import {
  AI_ACT_LEGAL_LAYERS,
  ART_50_FUNCTION_ROLES,
  art63AnswerValues,
  createProductLawContext,
  hasEmotionRecognitionFunction,
  isArt63ExceptionFullyDocumented,
  normalizeAiActLegalLayer,
  productLawIdFromValue,
  productLawValueFromId,
  resolveEntityRoles,
} from './classification-context.js';

const PROHIBITED_PRACTICES_DEADLINE_EN = AI_ACT_NORM_CALENDAR.prohibitedPractices.labelEn;

// The roles concern the assessed AI system. Providing a general-purpose AI model is a role of its
// own (Chapter V) and is kept in `isGPAI`.
const ART_50_TERRITORIAL_SCOPE_ROLES = Object.freeze({
  placeOnMarketAI: 'provider',
  establishedInEU: 'deployer',
});

function selectedValues(answer) {
  return Array.isArray(answer) ? answer.filter((value) => value !== 'none') : [];
}

function cumulativeAnswerValues(answer) {
  return (Array.isArray(answer) ? answer : answer == null ? [] : [answer]).filter(
    (value) => typeof value === 'string' && value !== 'none',
  );
}

/**
 * Resolve cumulative Art. 50 roles without changing the backwards-compatible
 * single-choice E1 answer. A role-specific R4 function is an explicit fact that
 * the organisation acts in that role for the assessed function.
 *
 * Thin alias over the shared `resolveEntityRoles()` resolver in
 * classification-context.js, which the Art. 27 FRIA resolver (fria.js) reads
 * as well, so the obligations catalogue and the FRIA gate can never disagree
 * on who the deployer is.
 */
export function resolveArt50Roles(state, functions = state?.transparencyFunctions) {
  return resolveEntityRoles(state, functions);
}

function hasArt50Role(state, role) {
  return resolveArt50Roles(state).includes(role);
}

/** Provider of the assessed AI system or of a general-purpose AI model. */
function hasProviderRole(state) {
  return hasArt50Role(state, 'provider') || state?.isGPAI === true;
}

/** Product manufacturer that meets a criterion of Art. 2(1)(e) / Art. 25(3) in E3. */
function isInScopeProductManufacturer(state) {
  return (
    state?.answers?.E1 === 'productManufacturer' &&
    selectedValues(state?.answers?.E3 ?? []).length > 0
  );
}

/**
 * A manufacturer that places an Annex III high-risk system on the market or puts it into service
 * under its own name is its provider.
 */
function establishManufacturerAsAnnexIIIProvider(state) {
  if (!isInScopeProductManufacturer(state) || state.becomeProvider === true) return;
  state.becomeProvider = true;
  state.obligations.add('aiLiteracy');
  state.statusNotes.push(
    'As a Product Manufacturer placing an Annex III high-risk AI system on the market or putting it into service under your own name or trademark, you are considered its Provider under Art. 3(3) and Art. 25(1)(a).',
  );
}

function hasSyntheticContentFunction(state) {
  return selectedValues(state?.transparencyFunctions).includes('syntheticContent');
}

function isPersonalUseDeployerExclusion(state) {
  return Array.isArray(state?.exclusions) && state.exclusions.includes('personalUse');
}

function nextAfterArt50Functions(state) {
  return hasArt50Role(state, 'deployer') &&
    !isPersonalUseDeployerExclusion(state) &&
    state?.highRisk === true
    ? 'R5'
    : null;
}

function nextAfterRecordedArt50Functions(state) {
  if (state?.transparencyFunctions?.includes('interactNaturalPersons')) return 'R4B';
  if (hasSyntheticContentFunction(state)) return 'R4A';
  return nextAfterArt50Functions(state);
}

function applyCumulativeHighRiskRoleObligations(state) {
  if (state?.highRisk !== true || state?.annexISectionBLimited === true) return;
  const roles = resolveArt50Roles(state);
  if (roles.includes('provider')) state.obligations.add('providerHighRisk');
  if (roles.includes('deployer') && !isPersonalUseDeployerExclusion(state)) {
    state.obligations.add('deployerHighRisk');
  }
  if (roles.length > 0) state.obligations.add('aiLiteracy');
}

function reconcileArt50BiometricRisk(state, functions) {
  const values = selectedValues(functions);
  const combinedOption = values.includes('emotionBiometric');
  const emotionRecognition = hasEmotionRecognitionFunction(values);
  const biometricCategorisation = combinedOption || values.includes('biometricCategorisation');
  if (!emotionRecognition && !biometricCategorisation) return;

  state.assessmentFacts = {
    ...(state.assessmentFacts ?? {}),
    art50: {
      ...(state.assessmentFacts?.art50 ?? {}),
      biometricFunctionReview: {
        emotionRecognition,
        biometricCategorisation,
        combinedOption,
        annexIIIReviewRequired: biometricCategorisation,
      },
    },
  };
  if (emotionRecognition) {
    state.highRisk = true;
    establishManufacturerAsAnnexIIIProvider(state);
    if (
      !state.highRiskBasis.includes(
        'Annex III point 1(c) emotion/intention recognition identified during the Art. 50 function reconciliation',
      )
    ) {
      state.highRiskBasis.push(
        'Annex III point 1(c) emotion/intention recognition identified during the Art. 50 function reconciliation',
      );
    }
    state.statusNotes.push(
      'Emotion or intention recognition based on biometric data was identified at the Art. 50 review. The earlier Annex III classification is reconciled fail-closed as high-risk.',
    );
  }
  if (biometricCategorisation) {
    state.statusNotes.push(
      'Biometric categorisation was identified at the Art. 50 review. It is not automatically high-risk in every context; reconcile the specific Annex III point 1 scope and document the result.',
    );
  }
}

function currentLegalLayer(state) {
  return normalizeAiActLegalLayer(state?.productLawContext?.legalLayer);
}

function updateProductLawContext(e, selectedProductValues = [], patch = {}) {
  const prior = e.productLawContext ?? {};
  const selectedLawIds = [
    ...(prior.selectedLawIds ?? []),
    ...selectedProductValues.map(productLawIdFromValue),
  ].filter(Boolean);
  e.productLawContext = createProductLawContext({
    ...prior,
    ...patch,
    legalLayer: currentLegalLayer(e),
    selectedLawIds,
  });
  e.annexISectionA = e.productLawContext.sectionAIds.map(productLawValueFromId).filter(Boolean);
  e.annexISectionB = e.productLawContext.sectionBIds.map(productLawValueFromId).filter(Boolean);
  return e.productLawContext;
}

function nextAfterRegulatoryFacts(state) {
  return state.answers?.E1 === 'productManufacturer' ? 'E3' : 'E2';
}

function nextAfterNciiReview(state) {
  if (state.prohibited === true) return null;
  if (
    isPersonalUseDeployerExclusion(state) &&
    hasProviderRole(state) &&
    Array.isArray(state.answers?.R4)
  ) {
    return nextAfterRecordedArt50Functions(state);
  }
  return 'R4';
}

function isNciiCsamCurrentlyApplicable(state) {
  return (
    currentLegalLayer(state) === AI_ACT_LEGAL_LAYERS.IN_FORCE &&
    state.productLawContext?.nciiCsamApplicable === true
  );
}

function isArt63HighRiskAnswer(answer) {
  const values = art63AnswerValues(answer);
  return (
    values.includes('yes') || values.includes('significantRisk') || values.includes('profiling')
  );
}

export const rc = {
  A0: {
    id: 'A0',
    section: 'gate',
    sectionLabel: 'AI System Gate',
    sectionIcon: '🧭',
    title: 'Is the assessed object an AI system under Art. 3(1)?',
    subtitle:
      'The EU AI Act applies to AI systems and GPAI models. Use this gate before assigning role or risk obligations.',
    type: 'single',
    required: false,
    hint: '<strong>Art. 3(1) — AI system definition:</strong><br>An AI system is a machine-based system designed to operate with varying levels of autonomy, which may exhibit adaptiveness after deployment and which, for explicit or implicit objectives, infers from the input it receives how to generate outputs such as predictions, content, recommendations or decisions that can influence physical or virtual environments. If this is not an AI system or GPAI model, the EU AI Act flow should stop here and the decision should be documented.',
    citedArticles: ['Art. 3(1)'],
    options: [
      {
        value: 'yes',
        label: 'Yes — AI system / GPAI model',
        description:
          'The object meets the AI-system definition or is a GPAI model within the AI Act framework.',
        articleRef: 'Art. 3(1), Art. 3(63)',
      },
      {
        value: 'unclear',
        leavesOpen: true,
        label: 'Unclear — legal/technical classification needed',
        description:
          'The system may be AI; continue conservatively and document the classification uncertainty.',
        articleRef: 'Art. 3(1)',
      },
      {
        value: 'no',
        label: 'No — not an AI system',
        description: 'The object is outside the AI-system/GPAI object scope of this assessment.',
        articleRef: 'Art. 3(1)',
      },
    ],
    getNext(t, e) {
      e.isAiSystem = t === 'yes' || t === 'unclear';
      if (t === 'no') {
        e.result = 'outOfScope';
        e.statusNotes.push(
          'The assessed object is not an AI system under Art. 3(1); the EU AI Act classification flow is not applicable.',
        );
        return null;
      }
      if (t === 'unclear') {
        e.statusNotes.push(
          'AI-system status under Art. 3(1) is unclear. Continue conservatively and obtain a documented legal/technical classification.',
        );
      }
      return 'E1';
    },
  },
  E1: {
    id: 'E1',
    section: 'entity',
    sectionLabel: 'Entity Type',
    sectionIcon: '🏢',
    title: 'What kind of entity is your organisation?',
    subtitle:
      "Select the role that best describes your organisation's relationship to the AI system.",
    type: 'single',
    required: false,
    hint: '<strong>Why this matters:</strong> Under the EU AI Act, your obligations depend entirely on your role in the AI supply chain. <strong>Providers</strong> bear the heaviest obligations — conformity assessment, technical documentation, registration, and post-market monitoring. <strong>Deployers</strong> have lighter but significant obligations, including due diligence and human oversight. <strong>Distributors</strong> and <strong>Importers</strong> have verification and pass-through obligations. Choose the role that reflects your <em>actual</em> relationship with the AI system, not a preferred one.',
    options: [
      {
        value: 'provider',
        label: 'Provider',
        description:
          'Develops an AI system or has one developed and places it on the market or puts it into service under their own name or trademark.',
        articleRef: 'Art. 3(3)',
      },
      {
        value: 'deployer',
        label: 'Deployer',
        description:
          'Uses an AI system under their authority (excluding personal non-professional use).',
        articleRef: 'Art. 3(4)',
      },
      {
        value: 'distributor',
        label: 'Distributor',
        description: 'Makes AI systems available on the EU market (not as provider or importer).',
        articleRef: 'Art. 3(7)',
      },
      {
        value: 'importer',
        label: 'Importer',
        description:
          "EU-based entity placing on market an AI system bearing a non-EU entity's name.",
        articleRef: 'Art. 3(6)',
      },
      {
        value: 'productManufacturer',
        label: 'Product Manufacturer',
        description: 'Integrates an AI system into their product under their own name.',
        articleRef: 'Recital 87',
      },
      {
        value: 'authorisedRepresentative',
        label: 'Authorised Representative',
        description:
          'EU-based entity mandated to fulfill AI Act obligations on behalf of a provider.',
        articleRef: 'Art. 3(5)',
      },
    ],
    getNext(t, e) {
      e.entityType = t;
      if (t === 'authorisedRepresentative') return 'E1A';
      if (t === 'provider' || t === 'deployer') {
        e.obligations.add('aiLiteracy');
      }
      return 'E4';
    },
  },
  E1A: {
    id: 'E1A',
    section: 'entity',
    sectionLabel: 'Entity Type',
    sectionIcon: '🏢',
    title: 'Do you represent the provider of an AI system or of a general-purpose AI model?',
    subtitle: 'Select both if your mandates cover an AI system and a model.',
    type: 'multi',
    required: true,
    hint: '<strong>Two mandates with different duties:</strong><br>Art. 22 governs the authorised representative of a provider of high-risk AI systems. Art. 54 governs the authorised representative of a provider of general-purpose AI models; it has applied since 2 August 2025. In both cases the written mandate determines the tasks and must at least cover those listed in the respective article.',
    citedArticles: ['Art. 3(5)', 'Art. 22', 'Art. 54'],
    options: [
      {
        value: 'aiSystem',
        label: 'Provider of an AI system',
        description: 'The mandate concerns an AI system. Art. 22 applies if the system is high-risk.',
        articleRef: 'Art. 22',
      },
      {
        value: 'gpaiModel',
        label: 'Provider of a general-purpose AI model',
        description: 'The mandate concerns a model, for example a large language model.',
        articleRef: 'Art. 54',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description: 'The duties of both articles are shown until this is settled.',
        articleRef: 'Art. 22, Art. 54',
        exclusive: true,
      },
    ],
    getNext(t, e) {
      const subjects = selectedValues(t);
      const undetermined = subjects.includes('unknown');
      e.assessmentFacts = {
        ...(e.assessmentFacts ?? {}),
        authorisedRepresentation: { subjects },
      };
      if (undetermined || subjects.includes('aiSystem')) {
        e.obligations.add('authorisedRepresentative');
      }
      if (undetermined || subjects.includes('gpaiModel')) {
        e.obligations.add('authorisedRepresentativeGpai');
      }
      return subjects.includes('gpaiModel') ? 'E1B' : null;
    },
  },
  E1B: {
    id: 'E1B',
    section: 'entity',
    sectionLabel: 'Entity Type',
    sectionIcon: '🏢',
    title: 'Does the open-source exception of Art. 54(6) apply to the represented model?',
    subtitle: 'All conditions must be met. The exception never covers models with systemic risk.',
    type: 'single',
    required: true,
    hint: '<strong>Art. 54(6):</strong><br>The obligation does not apply to providers of general-purpose AI models released under a free and open-source licence that allows access, usage, modification and distribution of the model, if the parameters including the weights, the information on the model architecture and the information on model usage are publicly available. It applies in full if the model presents systemic risks.',
    citedArticles: ['Art. 54(6)', 'Art. 51'],
    options: [
      {
        value: 'exemptOpenSource',
        label: 'Yes, all conditions are met',
        description:
          'Free and open-source licence, publicly available parameters, architecture and usage information, and no systemic risk.',
        articleRef: 'Art. 54(6)',
      },
      {
        value: 'notExempt',
        label: 'No',
        description: 'At least one condition is not met, or the model presents systemic risks.',
        articleRef: 'Art. 54(3)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description: 'The duties of Art. 54 are shown until this is settled.',
        articleRef: 'Art. 54(6)',
      },
    ],
    getNext(t, e) {
      if (t === 'exemptOpenSource') {
        e.obligations.delete('authorisedRepresentativeGpai');
        e.statusNotes.push(
          'The exception of Art. 54(6) applies to the represented open-source model: the obligation under Art. 54 does not apply. If a mandate exists nevertheless, its content determines the tasks.',
        );
      }
      return null;
    },
  },
  E4: {
    id: 'E4',
    section: 'entity',
    sectionLabel: 'Organisation & Regulatory Context',
    sectionIcon: '🏢',
    title: 'Which organisation and regulatory-routing facts apply?',
    subtitle:
      'Record additional provider/deployer roles, proportionality, Cyber Resilience Act, legacy-system and competent-authority facts separately from the primary role.',
    type: 'multi',
    required: false,
    migrationDefault: ['none'],
    hint: '<strong>Context facts under the AI Act as amended by Regulation (EU) 2026/1744:</strong><br>The role from the role question remains the primary role. Record every additional provider or deployer role here so territorial scope, role-gated questions and high-risk obligations are assessed cumulatively. SME and SMC status may affect proportionality and support, but never remove substantive safety or fundamental-rights protection. CRA conformity can support a presumption for the overlapping Art. 15 cybersecurity requirements only where every condition in CRA Art. 12(1) is met. Art. 111(2) focuses on the first unit of the same type and model and whether the design remains unchanged. Authority routing is recorded as a fact for review; it does not determine jurisdiction by user selection alone.',
    citedArticles: [
      'Recommendation (EU) 2025/1099',
      'Art. 42(3)',
      'Art. 75',
      'Art. 77',
      'Art. 111(2)',
    ],
    options: [
      {
        value: 'additionalProviderRole',
        label: 'The organisation also acts as provider for the assessed AI system',
        description:
          'In addition to the primary role, the organisation develops or commissions the system and places it on the market or puts it into service under its own name or trademark.',
        articleRef: 'Art. 3(3)',
      },
      {
        value: 'additionalDeployerRole',
        label: 'The organisation also acts as deployer for the assessed AI system',
        description:
          'In addition to the primary role, the organisation uses the system under its authority for a professional activity.',
        articleRef: 'Art. 3(4)',
      },
      {
        value: 'organisationSME',
        label: 'The organisation is an SME',
        description:
          'SME status is established under Recommendation 2003/361/EC and should be evidenced rather than inferred from this selection.',
        articleRef: 'Recommendation 2003/361/EC',
      },
      {
        value: 'organisationSMC',
        label: 'The organisation is a small mid-cap (SMC)',
        description:
          'SMC status is established under Recommendation (EU) 2025/1099; Regulation (EU) 2026/1744 extends specified proportionality measures to SMCs.',
        articleRef: 'Recommendation (EU) 2025/1099',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'craArticle12Satisfied',
        label: 'CRA Art. 12(1) conditions are evidenced for this high-risk AI system',
        description:
          'The system is in CRA scope and the relevant essential cybersecurity requirements are covered by the CRA EU declaration of conformity.',
        articleRef: 'Art. 42(3), Reg. (EU) 2024/2847',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'article111LegacyTypeModel',
        label:
          'A first unit of this high-risk type and model predates the applicable Chapter III date',
        description:
          'Record the first lawful market-placement or putting-into-service date and evidence that later units are the same type and model. The date is 2 December 2027 for systems under Annex III and 2 August 2028 for products under Annex I. If the system is high-risk under both annexes, the earlier date counts: 2 December 2027.',
        articleRef: 'Art. 111(2)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'significantDesignChange',
        label: 'The high-risk AI system has a significant design change',
        description:
          'A significant design change after the relevant date can end the Art. 111(2) legacy treatment and trigger full high-risk compliance review.',
        articleRef: 'Art. 111(2)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'aiOfficeSupervision',
        label: 'Potential AI Office supervision route',
        description:
          'The system may fall within the AI Office supervision allocation in Art. 75; confirm the statutory criteria independently.',
        articleRef: 'Art. 75',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'fundamentalRightsAuthority',
        label: 'Fundamental-rights authority involvement may be relevant',
        description:
          'An authority or body protecting fundamental rights obtains AI Act documentation through the market-surveillance authority and may ask it to organise technical testing if that documentation is insufficient.',
        articleRef: 'Art. 77',
      },
      {
        value: 'nationalMarketSurveillance',
        label: 'National market-surveillance route',
        description:
          'A national market-surveillance authority is expected to be the competent supervisory route; identify the Member State and authority in the evidence record.',
        articleRef: 'Art. 70',
      },
      {
        value: 'none',
        label: 'None established / not yet determined',
        description:
          'No proportionality, CRA, Art. 111 or authority-routing fact is currently evidenced.',
      },
    ],
    getNext(t, e) {
      const facts = selectedValues(t);
      const roles = new Set(resolveArt50Roles(e));
      if (facts.includes('additionalProviderRole')) roles.add('provider');
      if (facts.includes('additionalDeployerRole')) roles.add('deployer');
      e.assessmentFacts = {
        ...(e.assessmentFacts ?? {}),
        entityRoles: [...roles],
        regulatoryContext: facts,
      };
      if (roles.size > 0) e.obligations.add('aiLiteracy');
      if (facts.includes('organisationSME')) e.obligations.add('smeProportionality');
      if (facts.includes('organisationSMC')) e.obligations.add('smcProportionality');
      // CRA Art. 42(3) and the Art. 111(2) transition are high-risk-only.
      // Their facts are retained here and their obligations are injected only
      // after the final risk class is known by finalizeClassification().
      if (
        facts.some((value) =>
          ['fundamentalRightsAuthority', 'nationalMarketSurveillance'].includes(value),
        )
      ) {
        e.obligations.add('nationalAuthorityRouting');
      }
      if (
        facts.some((value) => ['aiOfficeSupervision', 'fundamentalRightsAuthority'].includes(value))
      ) {
        e.obligations.add('authorityRouting');
      }
      return nextAfterRegulatoryFacts(e);
    },
  },
  E2: {
    id: 'E2',
    section: 'entity',
    sectionLabel: 'Entity Type',
    sectionIcon: '🏢',
    title: 'Is any of the following modifications made to the AI system, by you or by a third party?',
    subtitle:
      'Select all that apply. These modifications may change your obligations under the AI Act.',
    type: 'multi',
    required: false,
    hint: '<strong>Art. 25 — Responsibilities along the AI value chain:</strong><br>For <strong>high-risk AI systems</strong>, a distributor, importer, deployer or other third party can become subject to provider obligations if it places the system on the market under its own name or trademark, substantially modifies a high-risk system, or modifies the intended purpose of a system so that it becomes high-risk. This question records a potential Art. 25 handover; provider obligations are applied only once the relevant high-risk condition is established.',
    citedArticles: ['Art. 25'],
    options: [
      {
        value: 'rename',
        label: 'Putting a different name/trademark on the system',
        description:
          'Rebranding or white-labelling an existing AI system under another name or trademark.',
        articleRef: 'Art. 25(1)(a)',
      },
      {
        value: 'repurpose',
        label: 'Modifying the intended purpose of a system already in operation',
        description: 'Changing the intended purpose so that the AI system becomes high-risk.',
        articleRef: 'Art. 25(1)(c)',
      },
      {
        value: 'substantialMod',
        label: 'Performing a substantial modification to the system',
        description: 'A substantial modification of a high-risk AI system that remains high-risk.',
        articleRef: 'Art. 3(23), Art. 25(1)(b)',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'No modifications are being made to the AI system.',
      },
    ],
    getNext(t) {
      return selectedValues(t).length > 0 ? 'E2A' : 'HR1';
    },
  },
  E2A: {
    id: 'E2A',
    section: 'entity',
    sectionLabel: 'Entity Type',
    sectionIcon: '🏢',
    title: 'Who makes this modification?',
    subtitle: 'Art. 25 assigns the provider obligations to the party that makes the modification.',
    type: 'multi',
    required: true,
    hint: '<strong>Art. 25(1) and (2):</strong><br>A distributor, importer, deployer or other third party that puts its name on a high-risk AI system, substantially modifies it, or changes the intended purpose so that a system becomes high-risk is considered its provider. The initial provider is then no longer the provider of that specific system. It cooperates closely with the new provider and makes available documentation, information on known limitations and technical access, unless it has clearly specified that its system is not to be changed into a high-risk AI system. As the initial provider, answer the following questions for your unmodified system.<br><br><strong>Modification by the provider itself:</strong><br>Your role does not change. A high-risk AI system requires a new conformity assessment after a substantial modification (Art. 43(4)).',
    citedArticles: ['Art. 25(1)', 'Art. 25(2)', 'Art. 43(4)'],
    options: [
      {
        value: 'ownOrganisation',
        label: 'Your organisation',
        description:
          'As a deployer, distributor or importer, you are considered the provider if the system is high-risk. If you are already its provider, your role does not change.',
        articleRef: 'Art. 25(1), Art. 43(4)',
      },
      {
        value: 'thirdParty',
        label: 'A third party',
        description:
          'For example a customer, distributor or importer. That party is considered the provider of the modified system if it is high-risk. If you are the initial provider: Answer the following questions for your unmodified system.',
        articleRef: 'Art. 25(1), Art. 25(2)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description:
          'Until this is settled, the modification is treated as made by your organisation.',
        articleRef: 'Art. 25',
        exclusive: true,
      },
    ],
    getNext(t, e) {
      const actors = selectedValues(t);
      const modifications = selectedValues(e.answers?.E2 ?? []);
      const undetermined = actors.includes('unknown');
      if (undetermined) {
        e.statusNotes.push(
          'Who modifies the system is still open. Until then, the modification is attributed to your organisation.',
        );
      }
      if (undetermined || actors.includes('ownOrganisation')) {
        // Art. 25(1) concerns distributors, importers, deployers and other third parties. A provider
        // that modifies its own system stays its provider (Art. 43(4)).
        if (hasArt50Role(e, 'provider')) {
          e.assessmentFacts = {
            ...(e.assessmentFacts ?? {}),
            ownProviderModifications: modifications,
          };
        } else {
          e.art25ProviderHandoverCandidates = modifications;
          if (!undetermined) {
            e.statusNotes.push(
              'Potential Art. 25 provider-handover facts recorded. Provider obligations apply only if the high-risk Art. 25 conditions are met.',
            );
          }
        }
      }
      if (actors.includes('thirdParty')) {
        e.assessmentFacts = {
          ...(e.assessmentFacts ?? {}),
          art25ThirdPartyModifications: modifications,
        };
      }
      return 'HR1';
    },
  },
  E3: {
    id: 'E3',
    section: 'entity',
    sectionLabel: 'Entity Type',
    sectionIcon: '🏢',
    title: 'Does your product integrate an AI system AND meet either of the following criteria?',
    subtitle:
      'This applies only to products placed on the market or put into service within the EU.',
    type: 'multi',
    required: false,
    hint: '<strong>Art. 3(3), Art. 25(3) & Recital 87 — Product Manufacturer obligations:</strong><br>A Product Manufacturer that integrates an AI system into their product under their own name or trademark may be subject to the AI Act. Two scenarios can trigger obligations: (1) the AI system is placed on the market <em>together</em> with the product as a bundle under your brand, or (2) the AI system is put into service under your manufacturer name or trademark separately. If neither applies, the AI Act does not cover you as a Product Manufacturer; an additional provider or deployer role is assessed separately.',
    citedArticles: ['Art. 3(3)'],
    options: [
      {
        value: 'placedTogether',
        label:
          'The AI system was/will be placed on the market together with my product under my manufacturer name or trademark',
        description: 'The AI system and the product are sold as a bundle under your brand.',
        articleRef: 'Recital 87',
      },
      {
        value: 'putIntoService',
        label:
          'The AI system was/will be put into service under my manufacturer name or trademark after my product has been placed on the market',
        description:
          'The AI system is activated or deployed under your brand after the product is already on the market.',
        articleRef: 'Recital 87',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'Neither criterion applies to your product.',
      },
    ],
    getNext(t, e) {
      if (selectedValues(t).length > 0) return 'HR6';
      e.statusNotes.push(
        'Your product does not meet the criteria for AI Act obligations as a Product Manufacturer.',
      );
      if (resolveArt50Roles(e).length > 0) return 'E2';
      e.result = 'outOfScope';
      return null;
    },
  },
  HR1: {
    id: 'HR1',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title: 'Does your AI system fall within any of the following high-risk categories?',
    subtitle: 'Annex I, Section B — Safety legislation for specific sectors.',
    type: 'multi',
    required: false,
    hint: '<strong>Annex I, Section B — Sector-specific safety regulations:</strong><br>These are existing EU safety laws in the transportation and aerospace sectors. Art. 6(1) requires two elements before the AI system is classified as high-risk: the product or safety component must be covered by Annex I, and the relevant sector law must require a third-party conformity assessment. Section B cases also have a limited AI Act scope under Art. 2(2), so the result should be treated as a sector-law classification path rather than a generic Chapter III rollout.',
    citedArticles: ['Art. 6(1)', 'Art. 2(2)'],
    options: [
      {
        value: 'machinery',
        label: 'Machinery',
        description:
          'Regulation (EU) 2023/1230 is moved from Annex I Section A to Section B by Regulation (EU) 2026/1744.',
        articleRef: 'Reg. (EU) 2023/1230',
        visibleForLegalLayers: ['in-force'],
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'civilAviation',
        label: 'Civil aviation security',
        articleRef: 'Reg. (EC) 300/2008',
      },
      {
        value: 'twoThreeWheelVehicles',
        label: 'Two or three wheel vehicles and quadricycles',
        articleRef: 'Reg. (EU) 168/2013',
      },
      {
        value: 'agriculturalVehicles',
        label: 'Agricultural and forestry vehicles',
        articleRef: 'Reg. (EU) 167/2013',
      },
      {
        value: 'marineEquipment',
        label: 'Marine equipment',
        articleRef: 'Dir. 2014/90/EU',
      },
      {
        value: 'railInteroperability',
        label: 'Interoperability of the rail systems',
        articleRef: 'Dir. (EU) 2016/797',
      },
      {
        value: 'motorVehicles',
        label: 'Motor vehicles and their trailers',
        articleRef: 'Reg. (EU) 2018/858, Reg. (EU) 2019/2144',
      },
      {
        value: 'civilAviationSafety',
        label: 'Civil aviation safety (unmanned aircraft)',
        articleRef: 'Reg. (EU) 2018/1139',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'The AI system does not fall within any Annex I, Section B category.',
      },
    ],
    getNext(t, e) {
      const selected = selectedValues(t);
      if (selected.length > 0) {
        updateProductLawContext(e, selected);
        e.statusNotes.push(
          'Annex I, Section B selected: Art. 6(1) still requires third-party conformity assessment; Art. 2(2) limits the applicable AI Act provisions for Section B product contexts.',
        );
      }
      return 'HR2';
    },
  },
  HR2: {
    id: 'HR2',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title: 'Does your AI system fall within any of the following high-risk categories?',
    subtitle: 'Annex I, Section A — EU harmonisation legislation covering regulated products.',
    type: 'multi',
    required: false,
    hint: '<strong>Annex I, Section A — EU harmonisation legislation:</strong><br>These are well-established EU product safety laws. Your AI system is high-risk if it is: (a) a <em>safety component</em> of a product covered by any of these regulations, or (b) the AI system itself is such a product. A safety component is any part whose failure could endanger health, safety, or property. If one of these applies, the next question determines whether third-party conformity assessment is needed.',
    options: [
      {
        value: 'machinery',
        label: 'Machinery',
        description:
          'Regulation (EU) 2026/1744 moves Regulation (EU) 2023/1230 from Annex I Section A to Section B.',
        articleRef: 'Reg. (EU) 2023/1230',
        visibleForLegalLayers: ['current-law'],
      },
      {
        value: 'toys',
        label: 'Toys',
        articleRef: 'Dir. 2009/48/EC',
      },
      {
        value: 'recreationalCraft',
        label: 'Recreational craft & personal watercraft',
        articleRef: 'Dir. 2013/53/EU',
      },
      {
        value: 'lifts',
        label: 'Lifts and safety components of lifts',
        articleRef: 'Dir. 2014/33/EU',
      },
      {
        value: 'atex',
        label: 'Equipment for potentially explosive atmospheres (ATEX)',
        articleRef: 'Dir. 2014/34/EU',
      },
      {
        value: 'radioEquipment',
        label: 'Radio equipment',
        articleRef: 'Dir. 2014/53/EU',
      },
      {
        value: 'pressureEquipment',
        label: 'Pressure equipment',
        articleRef: 'Dir. 2014/68/EU',
      },
      {
        value: 'cablewayInstallations',
        label: 'Cableway installations',
        articleRef: 'Reg. (EU) 2016/424',
      },
      {
        value: 'ppe',
        label: 'Personal protective equipment',
        articleRef: 'Reg. (EU) 2016/425',
      },
      {
        value: 'gaseousAppliances',
        label: 'Appliances burning gaseous fuels',
        articleRef: 'Reg. (EU) 2016/426',
      },
      {
        value: 'medicalDevices',
        label: 'Medical devices',
        articleRef: 'Reg. (EU) 2017/745',
      },
      {
        value: 'ivdMedicalDevices',
        label: 'In vitro diagnostic medical devices',
        articleRef: 'Reg. (EU) 2017/746',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'The AI system does not fall within any Annex I, Section A category.',
      },
    ],
    getNext(t, e) {
      const selected = selectedValues(t);
      if (selected.length > 0) {
        updateProductLawContext(e, selected);
      }
      return (e.productLawContext?.selectedLawIds ?? []).length > 0 ? 'HR2R' : 'HR4';
    },
  },
  HR2R: {
    id: 'HR2R',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title: 'What is the AI system’s relationship to the regulated Annex I product?',
    subtitle:
      'Distinguish an AI system that is itself the regulated product from a component or mere integration.',
    type: 'single',
    required: true,
    migrationDefault: 'legacyUnspecified',
    citedArticles: ['Art. 6(1)', 'Art. 3(14)'],
    options: [
      {
        value: 'regulatedProduct',
        label: 'The AI system is itself the regulated product',
        description:
          'The AI system is a product covered by the selected Annex I legislation; proceed to the product-law conformity-assessment reason.',
        articleRef: 'Art. 6(1)',
      },
      {
        value: 'potentialSafetyComponent',
        label: 'The AI system is a component that may fulfil a safety function',
        description:
          'Assess intended safety function and failure or malfunction consequences separately.',
        articleRef: 'Art. 3(14)',
      },
      {
        value: 'integrationOnly',
        label: 'Mere integration; neither regulated product nor safety component',
        description:
          'Integration in a regulated product alone does not establish an Art. 6(1) high-risk path.',
        articleRef: 'Art. 6(1a)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description:
          'Continue with the safety-component facts and require product-law review before classification.',
        articleRef: 'Art. 3(14)',
      },
    ],
    getNext(t, e) {
      updateProductLawContext(e, [], { relationship: t });
      if (t === 'regulatedProduct' || t === 'legacyUnspecified') return 'HR3';
      if (t === 'integrationOnly') return 'HR4';
      return 'HR7';
    },
  },
  HR7: {
    id: 'HR7',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title:
      'Is preventing or mitigating health, safety or property risks an intended purpose of the AI component?',
    subtitle:
      'Current Art. 3(14) already covers a component that fulfils a safety function; Regulation (EU) 2026/1744 clarifies that function through the intended purpose of preventing or mitigating specified risks.',
    type: 'single',
    required: true,
    migrationDefault: 'yes',
    citedArticles: ['Art. 3(14)', 'Art. 6(1a)'],
    options: [
      {
        value: 'yes',
        label: 'Yes — an intended safety function is documented',
        description:
          'The intended purpose of the component is to prevent or mitigate risks to health and safety of persons or property.',
        articleRef: 'Art. 3(14)',
      },
      {
        value: 'no',
        label:
          'No — solely assistance, optimisation, efficiency, automation, convenience or non-safety quality control',
        description:
          'These purposes do not establish a safety function under Regulation (EU) 2026/1744, subject to the separate failure/malfunction override.',
        articleRef: 'Art. 6(1a)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description: 'The intended-purpose documentation needs product-law review.',
        articleRef: 'Art. 3(14)',
      },
    ],
    getNext(t, e) {
      updateProductLawContext(e, [], { safetyFunction: t });
      return 'HR8';
    },
  },
  HR8: {
    id: 'HR8',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title:
      'Would failure or malfunction of the AI component endanger health and safety of persons or property?',
    subtitle:
      'This is already a safety-component limb in Art. 3(14); Art. 6(1b), as inserted by Regulation (EU) 2026/1744, preserves it as an override where the intended function is not safety-related.',
    type: 'single',
    required: true,
    migrationDefault: 'unknown',
    citedArticles: ['Art. 3(14)', 'Art. 6(1b)'],
    options: [
      {
        value: 'yes',
        label: 'Yes — failure or malfunction would create that danger',
        description:
          'The component qualifies under Art. 3(14); Art. 6(1b), as inserted by Regulation (EU) 2026/1744, confirms the same outcome notwithstanding the non-safety-function exclusion in Art. 6(1a).',
        articleRef: 'Art. 3(14); Art. 6(1b)',
      },
      {
        value: 'no',
        label: 'No — no such health, safety or property danger',
        description:
          'Together with no intended safety function, this does not establish a safety component.',
        articleRef: 'Art. 3(14)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description:
          'Treat the safety-component classification as unresolved and obtain product-law evidence.',
        articleRef: 'Art. 3(14)',
      },
    ],
    getNext(t, e) {
      const context = updateProductLawContext(e, [], { failureEndangersHealthSafety: t });
      const safetyFunction = context.safetyFunction;
      if (safetyFunction === 'no' && t === 'no') {
        if (isInScopeProductManufacturer(e)) e.obligations.add('productManufacturer');
        return 'HR4';
      }
      return 'HR3';
    },
  },
  HR3: {
    id: 'HR3',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title: 'Why is a third-party conformity assessment required under the applicable product law?',
    subtitle:
      'Separate health/safety-based requirements from third-party assessment triggered solely by other risks.',
    type: 'single',
    required: false,
    hint: '<strong>Art. 6(1) and Art. 6(1c), as amended by Regulation (EU) 2026/1744:</strong><br>Annex I coverage and third-party conformity assessment are cumulative. A third-party assessment required solely because of risks other than health or safety does not satisfy the condition.',
    citedArticles: ['Art. 6(1)', 'Art. 6(1c)'],
    options: [
      {
        value: 'requiredHealthSafety',
        label: 'Required for health or safety risks',
        description:
          'The applicable product law requires third-party assessment for risks to health or safety.',
        articleRef: 'Art. 6(1), Art. 43(3)',
      },
      {
        value: 'requiredNonHealthSafetyOnly',
        label: 'Required solely for risks other than health or safety',
        description:
          'For example, only radio-spectrum distribution or electromagnetic interference without health/safety effects triggers the third-party assessment.',
        articleRef: 'Art. 6(1c)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'notRequired',
        label: 'Not required / self-assessment is sufficient',
        description:
          'No third-party conformity assessment is required, or self-assessment is sufficient.',
        articleRef: 'Art. 6(1)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description:
          'The applicable sector law and reason for third-party involvement still require legal/product review.',
        articleRef: 'Art. 6(1)',
      },
    ],
    getNext(t, e) {
      const reason = t === 'yes' ? 'requiredHealthSafety' : t === 'no' ? 'notRequired' : t;
      const legalLayer = currentLegalLayer(e);
      updateProductLawContext(e, [], { thirdPartyAssessmentReason: reason });
      const qualifies =
        reason === 'requiredHealthSafety' ||
        (reason === 'requiredNonHealthSafetyOnly' &&
          legalLayer === AI_ACT_LEGAL_LAYERS.CURRENT_LAW);

      if (qualifies) {
        e.highRisk = true;
        e.thirdPartyConformity = true;
        const sectionA = selectedValues(e.annexISectionA ?? []).length > 0;
        const sectionB = selectedValues(e.annexISectionB ?? []).length > 0;
        if (sectionA) {
          e.highRiskBasis.push('Annex I, Section A (third-party conformity assessment required)');
          e.obligations.add('sectoralEquivalenceReview');
        }
        if (sectionB) {
          e.highRiskBasis.push(
            'Annex I, Section B (third-party conformity assessment required; Art. 2(2) limited scope)',
          );
          e.annexISectionBLimited = true;
          e.obligations.add('annexISectionBLimited');
        }
        if (selectedValues(e.safetyComponentCategories ?? []).length > 0) {
          if (sectionB) {
            e.highRiskBasis.push(
              'Product with AI safety component (Annex I, Section B; third-party conformity assessment required)',
            );
          }
          if (sectionA) {
            e.highRiskBasis.push(
              'Product with AI safety component (Annex I, Section A; third-party conformity assessment required)',
            );
          }
          // Art. 25(3) covers safety components of Section A products only.
          if (sectionA && isInScopeProductManufacturer(e)) {
            e.becomeProvider = true;
            e.obligations.add('aiLiteracy');
            e.statusNotes.push(
              'As a Product Manufacturer with a high-risk AI safety component, you are considered a Provider under Art. 25.',
            );
          }
        }
      } else if (reason === 'requiredNonHealthSafetyOnly') {
        if (isInScopeProductManufacturer(e)) e.obligations.add('productManufacturer');
        e.statusNotes.push(
          'Art. 6(1c): a third-party assessment triggered solely by non-health/safety risks does not establish the Art. 6(1)(b) condition.',
        );
      } else if (reason === 'unknown') {
        if (isInScopeProductManufacturer(e)) e.obligations.add('productManufacturer');
        e.statusNotes.push(
          'The product-law reason for third-party conformity assessment is unresolved; no Art. 6(1) high-risk conclusion is asserted until evidence is recorded.',
        );
      } else if (selectedValues(e.safetyComponentCategories ?? []).length > 0) {
        e.obligations.add('productManufacturer');
        e.statusNotes.push(
          'Annex I product/safety-component path selected, but no third-party conformity assessment was confirmed. Art. 6(1) high-risk classification is not triggered by this path; keep sector-law evidence for review.',
        );
      }
      return 'HR4';
    },
  },
  HR4: {
    id: 'HR4',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title: 'Does your AI system fall within any of the following high-risk categories?',
    subtitle: 'Annex III — Areas of use where AI systems are considered high-risk.',
    type: 'multi',
    required: false,
    hint: '<strong>Annex III — 8 High-Risk Use Case Categories:</strong><br>These categories were chosen because AI in these areas can significantly affect fundamental rights, health, safety, or critical life decisions. <strong>Important:</strong> Art. 6(3) provides an exception — even if your system falls in one of these categories, it may not be high-risk if it performs only a narrow procedural task, improves human output without replacing judgment, or performs preparatory tasks. You will be asked about this exception next. Exception never applies if the system performs <em>profiling</em> of natural persons.',
    citedArticles: ['Art. 6(3)'],
    options: [
      {
        value: 'biometrics',
        label: 'Biometrics',
        description:
          'Remote biometric identification, biometric categorisation by sensitive or protected attributes, emotion recognition. Not included: verification whose sole purpose is to confirm that a person is who he or she claims to be.',
        articleRef: 'Annex III, 1',
      },
      {
        value: 'criticalInfrastructure',
        label: 'Critical infrastructure',
        description:
          'AI as safety components in management/operation of critical digital or physical infrastructure (road traffic, water, gas, heating, electricity).',
        articleRef: 'Annex III, 2',
      },
      {
        value: 'education',
        label: 'Educational and vocational training',
        description:
          'Access to education, evaluation of learning outcomes, assessment of appropriate level of education, monitoring of prohibited behaviour during tests.',
        articleRef: 'Annex III, 3',
      },
      {
        value: 'employment',
        label: 'Employment, workers management, and access to self-employment',
        description:
          'Recruitment, selection, HR decisions, task allocation based on individual behaviour or personal traits, monitoring and evaluation of workers.',
        articleRef: 'Annex III, 4',
      },
      {
        value: 'essentialPublicServices',
        label: 'Essential public services and benefits',
        description:
          'Eligibility, access, reduction, revocation, or reclaiming of essential public assistance benefits and services.',
        articleRef: 'Annex III, 5(a)',
      },
      {
        value: 'essentialCredit',
        label: 'Creditworthiness or credit score',
        description:
          'Evaluation of creditworthiness or establishment of a credit score for natural persons, except fraud detection.',
        articleRef: 'Annex III, 5(b)',
      },
      {
        value: 'essentialInsurance',
        label: 'Life or health insurance risk assessment/pricing',
        description:
          'Risk assessment and pricing in relation to life or health insurance for natural persons.',
        articleRef: 'Annex III, 5(c)',
      },
      {
        value: 'emergencyServices',
        label: 'Emergency calls, first response and patient triage',
        description:
          'Evaluation and classification of emergency calls, dispatch or prioritisation of emergency first response services, and emergency healthcare patient triage systems.',
        articleRef: 'Annex III, 5(d)',
      },
      {
        value: 'essentialServices',
        label: 'Access to essential private/public services and benefits',
        description:
          'Legacy broad Annex III point 5 answer retained for imported assessments. New assessments should select the specific point 5(a)-(d) subcategory.',
        articleRef: 'Annex III, 5',
        hidden: true,
      },
      {
        value: 'lawEnforcement',
        label: 'Law enforcement',
        description:
          'Risk of becoming a victim of criminal offences, polygraphs, reliability of evidence, risk of offending or re-offending, profiling, each by or for law enforcement authorities.',
        articleRef: 'Annex III, 6',
      },
      {
        value: 'migration',
        label: 'Migration, asylum, and border control management',
        description:
          'By or on behalf of competent public authorities: polygraphs and similar tools (a), assessment of risks posed by persons who intend to enter or have entered (b), assistance in examining applications for asylum, visa or residence permits (c), and detecting, recognising or identifying natural persons (d). The verification of travel documents is excluded from point (d).',
        articleRef: 'Annex III, 7',
      },
      {
        value: 'justice',
        label: 'Administration of justice and democratic processes',
        description:
          'AI assisting judicial authorities in researching/interpreting facts and law, applying the law. AI intended to influence election or referendum outcomes or voting behaviour, except tools to whose output people are not directly exposed.',
        articleRef: 'Annex III, 8',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'The AI system does not fall within any Annex III category.',
      },
    ],
    getNext(t, e) {
      return !t.includes('none') && t.length > 0
        ? ((e.annexIII = t.filter((r) => r !== 'none')), 'HR5')
        : 'S1';
    },
  },
  HR5: {
    id: 'HR5',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title: 'Which Art. 6(3) significant-risk condition applies?',
    subtitle:
      'Select significant risk/profiling if the exception cannot be used. To rely on the exception, select at least one Art. 6(3)(a)-(d) ground, confirm no significant risk/material influence, confirm no profiling, and confirm documented assessment.',
    type: 'multi',
    required: false,
    hint: '<strong>Art. 6(3) — The "Not Significant Risk" Exception:</strong><br>\nEven if your AI system falls into an Annex III category (biometrics, employment, essential services, etc.), it is <strong>not high-risk</strong> only where it does not pose a significant risk of harm to health, safety or fundamental rights, including by not materially influencing the outcome of decision-making, and it is intended exclusively to:<br>\n<ul style="margin:.5rem 0 .5rem 1.25rem;padding:0;font-size:inherit">\n  <li style="margin-bottom:.25rem"><strong>Narrow procedural task:</strong> The system only performs a clearly defined, limited step within a larger process (e.g., document formatting, translation of text).</li>\n  <li style="margin-bottom:.25rem"><strong>Improve human output:</strong> The system improves results of an activity already completed by a human — it does not initiate or replace that activity.</li>\n  <li style="margin-bottom:.25rem"><strong>Detect patterns without influence:</strong> The system identifies patterns or anomalies to support human decision-making, without substituting or influencing the assessor\'s judgment.</li>\n  <li style="margin-bottom:.25rem"><strong>Preparatory task:</strong> The system performs background tasks that prepare for, but do not constitute, a regulated assessment (e.g., data pre-processing, anonymisation).</li>\n</ul>\n<strong>Critical override — Profiling:</strong><br>\nThe exception <strong>never applies</strong> if the AI system performs <em>profiling of natural persons</em> (Art. 3(52) AI Act, defined by reference to Art. 4(4) GDPR — automated evaluation of individual behaviour, characteristics, or preferences). A system that profiles is always high-risk regardless of the above criteria.<br><br>\n<strong>Why this matters:</strong> A completed exception path removes the high-risk classification and associated Chapter III obligations, but requires a documented provider assessment before placing on the market or putting into service, EU database registration under Art. 49(2), and provision of the assessment to national competent authorities upon request.',
    citedArticles: ['Art. 6(3)', 'Art. 3(52) AI Act', 'Art. 4(4) GDPR', 'Art. 49(2)'],
    options: [
      {
        value: 'yes',
        label: 'Significant risk or profiling exists',
        description:
          'The system poses a significant risk to health, safety, or fundamental rights, or it performs profiling of natural persons. The Art. 6(3) exception does not apply.',
        exclusive: true,
        articleRef: 'Art. 6(3), Art. 3(52)',
      },
      {
        value: 'narrowProceduralTask',
        label: 'Art. 6(3)(a) — narrow procedural task',
        description:
          'The system is intended to perform a narrow procedural task and does not replace the regulated assessment.',
        articleRef: 'Art. 6(3)(a)',
      },
      {
        value: 'humanOutputImprovement',
        label: 'Art. 6(3)(b) — improves human output',
        description:
          'The system improves the result of a previously completed human activity and does not replace or influence the human assessment.',
        articleRef: 'Art. 6(3)(b)',
      },
      {
        value: 'patternDetection',
        label: 'Art. 6(3)(c) — pattern or anomaly detection',
        description:
          'The system detects decision-making patterns or deviations from prior decision-making patterns and is not meant to replace or influence the completed human assessment without proper human review.',
        articleRef: 'Art. 6(3)(c)',
      },
      {
        value: 'preparatoryTask',
        label: 'Art. 6(3)(d) — preparatory task',
        description:
          'The system performs a preparatory task before a regulated assessment and does not itself make or replace that assessment.',
        articleRef: 'Art. 6(3)(d)',
      },
      {
        value: 'noSignificantRisk',
        label: 'No significant risk or material influence',
        description:
          'The provider assessment concludes that the system does not pose a significant risk of harm and does not materially influence decision-making outcomes.',
        articleRef: 'Art. 6(3)',
      },
      {
        value: 'noProfiling',
        label: 'No profiling of natural persons',
        description:
          'The system does not perform profiling of natural persons. If profiling is performed, the exception cannot apply.',
        articleRef: 'Art. 6(3), Art. 3(52)',
      },
      {
        value: 'documentedAssessment',
        label: 'Provider assessment is documented',
        description:
          'The Art. 6(3) assessment is documented before placing on the market or putting into service and can be provided to authorities on request.',
        articleRef: 'Art. 6(4), Art. 49(2)',
      },
    ],
    getNext(t, e) {
      if (isArt63HighRiskAnswer(t) || !isArt63ExceptionFullyDocumented(t)) {
        e.highRisk = true;
        e.highRiskBasis.push(
          'Annex III (significant risk, profiling, or Art. 6(3) exception not fully documented)',
        );
        establishManufacturerAsAnnexIIIProvider(e);
      } else {
        e.statusNotes.push(
          'Art. 6(3) exception applies: Annex III system without significant risk and without profiling of natural persons. Providers must document this assessment before placing the system on the market or putting it into service and provide it to authorities upon request. Market surveillance authorities (Art. 80) may retroactively reclassify.',
        );
        const roles = resolveArt50Roles(e);
        if (roles.includes('provider') || isInScopeProductManufacturer(e)) {
          e.obligations.add('notifyNCA');
        }
        if (roles.includes('deployer')) {
          e.obligations.add('annexIIIExceptionDueDiligence');
        }
      }
      return 'S1';
    },
  },
  HR6: {
    id: 'HR6',
    section: 'highRisk',
    sectionLabel: 'High Risk Status',
    sectionIcon: '⚠️',
    title:
      'Does your product include an AI component and fall within any of these Annex I categories?',
    subtitle:
      'For Product Manufacturers: select the product law first; intended safety function and failure consequences are assessed separately.',
    type: 'multi',
    required: false,
    hint: '<strong>Art. 3(14) — What is a "Safety Component"?</strong><br>\nA component of a product or of an AI system which fulfils a safety function for that product or AI system, or the failure or malfunctioning of which endangers the health and safety of persons or property. A component fulfils a safety function where its intended purpose is to prevent or mitigate risks to health and safety of persons or property.<br><br>\n<strong>Why this matters:</strong> An AI system that is a safety component of a product covered by Annex I is high-risk if that product requires a third-party conformity assessment (Art. 6(1)). The legal consequences depend on the section of Annex I:\n<ul style="margin:.5rem 0 .5rem 1.25rem;padding:0;font-size:inherit">\n  <li style="margin-bottom:.25rem"><strong>Section A,</strong> for example lifts or medical devices: the requirements for high-risk AI systems apply, and the product manufacturer is considered the provider in the cases of Art. 25(3).</li>\n  <li style="margin-bottom:.25rem"><strong>Section B,</strong> for example machinery, vehicles or rail: only Art. 6(1), Art. 60a and Art. 102 to 112 apply (Art. 2(2)); the requirements follow from the sector law. Arts. 57 to 59 apply only in so far as the sectoral legislation has integrated the requirements for high-risk AI systems.</li>\n</ul>\n<strong>Example:</strong> An AI system that detects people in the doorway of a lift and prevents the doors from closing is a safety component. An AI system in the same lift that only reduces waiting times is not. If in doubt, consider whether a failure of the AI component could cause physical harm.',
    citedArticles: ['Art. 3(14)', 'Art. 6(1)', 'Art. 2(2)', 'Art. 25(3)'],
    options: [
      {
        value: 'toys',
        label: 'Toys',
        articleRef: 'Dir. 2009/48/EC',
      },
      {
        value: 'recreationalCraft',
        label: 'Recreational craft & personal watercraft',
        articleRef: 'Dir. 2013/53/EU',
      },
      {
        value: 'lifts',
        label: 'Lifts and safety components of lifts',
        articleRef: 'Dir. 2014/33/EU',
      },
      {
        value: 'atex',
        label: 'Equipment for potentially explosive atmospheres (ATEX)',
        articleRef: 'Dir. 2014/34/EU',
      },
      {
        value: 'radioEquipment',
        label: 'Radio equipment',
        articleRef: 'Dir. 2014/53/EU',
      },
      {
        value: 'pressureEquipment',
        label: 'Pressure equipment',
        articleRef: 'Dir. 2014/68/EU',
      },
      {
        value: 'cablewayInstallations',
        label: 'Cableway installations',
        articleRef: 'Reg. (EU) 2016/424',
      },
      {
        value: 'ppe',
        label: 'Personal protective equipment',
        articleRef: 'Reg. (EU) 2016/425',
      },
      {
        value: 'gaseousAppliances',
        label: 'Appliances burning gaseous fuels',
        articleRef: 'Reg. (EU) 2016/426',
      },
      {
        value: 'medicalDevices',
        label: 'Medical devices',
        articleRef: 'Reg. (EU) 2017/745',
      },
      {
        value: 'ivdMedicalDevices',
        label: 'In vitro diagnostic medical devices',
        articleRef: 'Reg. (EU) 2017/746',
      },
      {
        value: 'machinery',
        label: 'Machinery',
        articleRef: 'Reg. (EU) 2023/1230',
      },
      {
        value: 'civilAviation',
        label: 'Civil aviation security',
        articleRef: 'Reg. (EC) 300/2008',
      },
      {
        value: 'twoThreeWheelVehicles',
        label: 'Two or three wheel vehicles and quadricycles',
        articleRef: 'Reg. (EU) 168/2013',
      },
      {
        value: 'agriculturalVehicles',
        label: 'Agricultural and forestry vehicles',
        articleRef: 'Reg. (EU) 167/2013',
      },
      {
        value: 'marineEquipment',
        label: 'Marine equipment',
        articleRef: 'Dir. 2014/90/EU',
      },
      {
        value: 'railInteroperability',
        label: 'Interoperability of the rail systems',
        articleRef: 'Dir. (EU) 2016/797',
      },
      {
        value: 'motorVehicles',
        label: 'Motor vehicles and their trailers',
        articleRef: 'Reg. (EU) 2018/858, Reg. (EU) 2019/2144',
      },
      {
        value: 'civilAviationSafety',
        label: 'Unmanned aircraft',
        articleRef: 'Reg. (EU) 2018/1139',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'The product is not covered by any of the Union acts listed in Annex I.',
      },
    ],
    getNext(t, e) {
      const selected = selectedValues(t);
      if (selected.length > 0) {
        e.safetyComponentCategories = selected;
        updateProductLawContext(e, selected, { relationship: 'potentialSafetyComponent' });
        return 'HR7';
      }
      e.obligations.add('productManufacturer');
      return 'HR4';
    },
  },
  S1: {
    id: 'S1',
    section: 'scope',
    sectionLabel: 'Scope',
    sectionIcon: '🌍',
    title: 'Which provider, deployer or supply-chain territorial-scope facts apply?',
    subtitle:
      'Art. 2 — Select every applicable role-specific fact; an organisation can hold more than one role.',
    type: 'multi',
    required: false,
    hint: "<strong>Art. 2 — Territorial Scope of the EU AI Act:</strong><br>The AI Act has broad territorial reach. It applies to: (a) providers placing AI systems or GPAI models on the EU market or putting AI systems into service in the EU, regardless of where the provider is established; (b) deployers established or located in the EU; (c) providers or deployers outside the EU if the AI system's output is used in the EU; (d) importers and distributors of AI systems; and (e) product manufacturers placing on the market or putting into service an AI system together with their product under their own name or trademark.<br><br>For a third-country provider, merely incidental, unforeseeable or unauthorised downstream use in the EU does not by itself establish the output-use limb. For a third-country deployer, the EU dissemination or use must be its own foreseeable, directed or authorised conduct; a globally accessible posting can suffice, while dissemination through unforeseeable or uncontrollable channels does not. A deployer has authority over the purpose and manner of use, which does not require technical control. Employees and contractors acting under a legal person's responsibility are not separate deployers for that same use. If none of the criteria apply, the AI Act does not govern your system.",
    citedArticles: ['Art. 2'],
    options: [
      {
        value: 'placeOnMarketAI',
        label:
          'As provider — I place AI systems on the EU market or put them into service in the EU',
        description:
          'You are making an AI system available in the EU market or deploying it within the EU.',
        articleRef: 'Art. 2(1)(a)',
        scopeRole: 'provider',
      },
      {
        value: 'placeOnMarketGPAI',
        label: 'As provider — I place General-Purpose AI models (GPAI) on the EU market',
        description: 'You are making a GPAI model available in the EU market.',
        articleRef: 'Art. 2(1)(a)',
        scopeRole: 'provider',
      },
      {
        value: 'establishedInEU',
        label: 'As deployer — I am established or located within the EU',
        description: 'Your organisation has an establishment or is located in an EU Member State.',
        articleRef: 'Art. 2(1)(b)',
        scopeRole: 'deployer',
      },
      {
        value: 'importerInEU',
        label:
          'I am in the EU and placing on the market an AI system bearing the name/trademark of a non-EU entity',
        description:
          'You are an EU-based importer placing a third-country AI system on the EU market.',
        articleRef: 'Art. 2(1)(d)',
        visibleFor: ['importer'],
      },
      {
        value: 'distributorPlaceOnMarket',
        label: 'I am making an AI system available on the EU market as a distributor',
        description:
          'You are making an AI system available in the EU supply chain without being the provider or importer.',
        articleRef: 'Art. 2(1)(d)',
        visibleFor: ['distributor'],
      },
      {
        value: 'productManufacturerPlacesOnMarket',
        label: 'My product with integrated AI is placed on the EU market',
        description:
          'You place a product with an integrated AI system on the EU market or put it into service in the EU.',
        articleRef: 'Art. 2(1)(e)',
        visibleFor: ['productManufacturer'],
      },
      {
        value: 'outputUsedInEU',
        label: "My AI system's output is used in the EU",
        description:
          'For a third-country provider, confirm more than incidental, unforeseeable or unauthorised downstream EU use. For a third-country deployer, confirm its own foreseeable, directed or authorised EU dissemination or use; a globally accessible posting can qualify.',
        articleRef: 'Art. 2(1)(c)',
        visibleFor: ['provider', 'deployer'],
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'None of these criteria apply to your situation.',
      },
    ],
    getNext(t, e) {
      const scopeFacts = selectedValues(t);
      const roles = new Set(resolveArt50Roles(e));
      for (const fact of scopeFacts) {
        const role = ART_50_TERRITORIAL_SCOPE_ROLES[fact];
        if (role) roles.add(role);
      }
      e.assessmentFacts = {
        ...(e.assessmentFacts ?? {}),
        art50: {
          ...(e.assessmentFacts?.art50 ?? {}),
          roles: [...roles],
          territorialScopeFacts: scopeFacts,
        },
      };
      if (t.includes('none') || t.length === 0) {
        e.result = 'outOfScope';
        e.statusNotes.push('The EU AI Act does not apply to your situation (Art. 2).');
        return null;
      }
      if (t.includes('placeOnMarketGPAI')) {
        e.isGPAI = true;
        return 'R1';
      }
      return 'R2';
    },
  },
  R1: {
    id: 'R1',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title: 'Does your AI model meet any of the following criteria for high-impact capabilities?',
    subtitle: 'Art. 51 — Criteria for GPAI models with systemic risk.',
    type: 'multi',
    required: false,
    hint: '<strong>Art. 51 — Systemic Risk Classification for GPAI Models:</strong><br>GPAI models with systemic risk face enhanced obligations under Art. 55, including adversarial testing, reporting of serious incidents to the AI Office, and cybersecurity protection. Under Art. 52(1), the provider notifies the Commission without delay, and in any event within two weeks, after the model has high-impact capabilities or it becomes known that it will have them. The <strong>10²⁵ FLOP threshold</strong> refers to the cumulative compute used during training (measured in floating-point operations). If your model was classified by the Commission under Annex XIII, this decision would have been formally communicated to the provider.',
    citedArticles: ['Art. 51', 'Art. 52(1)', 'Art. 55'],
    options: [
      {
        value: 'highImpactCapabilities',
        label: 'It has high-impact capabilities (training compute > 10²⁵ FLOP)',
        description:
          'Cumulative computation used for training, measured in floating point operations, exceeds 10²⁵.',
        articleRef: 'Art. 51(2)',
      },
      {
        value: 'commissionDecision',
        label:
          'The Commission has decided it has high capabilities/impact based on Annex XIII criteria',
        description:
          'The European Commission has classified this model as having high-impact capabilities.',
        articleRef: 'Art. 51(1), Annex XIII',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'The model does not meet systemic risk criteria.',
      },
    ],
    getNext(t, e) {
      if (e.isGPAI !== true && !selectedValues(e.answers?.S1 ?? []).includes('placeOnMarketGPAI')) {
        e.statusNotes.push(
          'GPAI systemic-risk question was reached without a GPAI provider scope. Art. 53/55 provider obligations were not assigned.',
        );
        return 'R2';
      }
      const systemic = !t.includes('none') && t.length > 0;
      if (systemic) {
        e.isGPAI = true;
        e.gpaiSystemicRisk = true;
        e.obligations.add('gpaiProvider');
        e.obligations.add('gpaiSystemicRisk');
        e.statusNotes.push('Your GPAI model has systemic risk classification under Art. 51.');
      } else if (e.isGPAI) {
        e.obligations.add('gpaiProvider');
      }
      return 'R2';
    },
  },
  R2: {
    id: 'R2',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title: 'Does your system or use case fall within any of the following exclusions?',
    subtitle: "Art. 2 — Certain uses are excluded from the AI Act's scope.",
    type: 'multi',
    required: false,
    hint: '<strong>Art. 2 — Exclusions from AI Act Scope:</strong><br><strong>Military/National Security (Art. 2(3)):</strong> Fully excluded — no obligations apply.<br><strong>Research & Development (Art. 2(6), Art. 2(8)):</strong> Systems and models specifically developed and put into service for the sole purpose of scientific research and development are excluded. Other research, testing and development activity is excluded only until placing on the market or putting into service; testing in real-world conditions is not excluded.<br><strong>Open Source (Art. 2(12)):</strong> AI systems released under free and open-source licences are excluded, unless they are high-risk AI systems or fall under Art. 5 or Art. 50.<br><strong>Personal use (Art. 2(10)):</strong> Non-professional personal activities are excluded.<br>Note: these exclusions apply to the specific <em>use</em>, not to all uses by the same organisation.',
    citedArticles: ['Art. 2', 'Art. 2(3)', 'Art. 2(6)', 'Art. 2(8)', 'Art. 2(12)', 'Art. 2(10)'],
    options: [
      {
        value: 'military',
        label: 'AI systems developed and used exclusively for military purposes',
        description: 'AI systems used solely for national security, military, or defence purposes.',
        articleRef: 'Art. 2(3)',
      },
      {
        value: 'thirdCountryLawEnforcement',
        label:
          'Public authorities/international organisations in third countries using AI for law enforcement/judicial cooperation',
        description:
          'Authorities or organisations using AI in the framework of international cooperation or agreements with the EU or Member States, provided that the third country or organisation offers adequate safeguards for fundamental rights and freedoms.',
        articleRef: 'Art. 2(4)',
      },
      {
        value: 'research',
        label: 'AI research and development activity',
        description:
          'Systems or models specifically developed and put into service for the sole purpose of scientific research and development.',
        articleRef: 'Art. 2(6)',
      },
      {
        value: 'openSource',
        label: 'AI components or GPAI models provided under free and open-source licences',
        description:
          'Open-source AI components may be excluded under Art. 2(12). Open-source GPAI models follow the separate partial exemption in Art. 53(2), unless they have systemic risk.',
        articleRef: 'Art. 2(12), Art. 53(2)',
      },
      {
        value: 'personalUse',
        label: 'People using AI systems for purely personal, non-professional activity',
        description:
          'Natural persons acting as deployers for personal activities that are not professional in nature. This does not exclude obligations held separately as a provider.',
        articleRef: 'Art. 2(10)',
        visibleFor: ['provider', 'deployer'],
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'No exclusions apply.',
      },
    ],
    getNext(t, e) {
      if (t.includes('military') || t.includes('thirdCountryLawEnforcement')) {
        e.result = 'excluded';
        e.obligations.clear();
        e.statusNotes.push('Your system is excluded from the EU AI Act (Art. 2).');
        return null;
      }
      if (t.includes('research')) {
        e.exclusions.push('research');
        e.result = 'excluded';
        e.obligations.clear();
        e.statusNotes.push(
          'Research exclusion applies (Art. 2(6)) for AI systems and models specifically developed and put into service for the sole purpose of scientific research and development. Reassess before market placement or real-world testing.',
        );
        return null;
      }
      if (t.includes('openSource')) {
        e.exclusions.push('openSource');
        if (e.isGPAI === true && e.gpaiSystemicRisk !== true) {
          e.obligations.delete('gpaiProvider');
          e.obligations.add('gpaiProviderOpenSourceNonSystemic');
          e.statusNotes.push(
            'Open-source GPAI partial exemption may apply under Art. 53(2): Art. 53(1)(a)-(b) documentation duties are exempt only if the licence and model-parameter transparency conditions are met and the model is not systemic-risk.',
          );
        } else if (e.isGPAI === true && e.gpaiSystemicRisk === true) {
          e.statusNotes.push(
            'Open-source GPAI status does not remove obligations for GPAI models with systemic risk under Art. 53(2).',
          );
        }
        // For AI systems the exclusion depends on the final class; finalizeClassification notes it.
      }
      if (t.includes('personalUse')) {
        e.exclusions.push('personalUse');
        e.obligations.delete('annexIIIExceptionDueDiligence');
        e.obligations.delete('deployerHighRisk');
        e.obligations.delete('fundamentalRightsImpactAssessment');
        const roles = new Set(resolveArt50Roles(e));
        roles.add('deployer');
        e.assessmentFacts = {
          ...(e.assessmentFacts ?? {}),
          art50: {
            ...(e.assessmentFacts?.art50 ?? {}),
            roles: [...roles],
            deployerPersonalUseExcluded: true,
          },
        };
        if (hasProviderRole(e)) {
          e.statusNotes.push(
            'Personal non-professional use is recorded only for the deployer role under Art. 2(10). Separate provider obligations remain in scope and the provider transparency route continues.',
          );
        } else {
          e.statusNotes.push(
            'Personal non-professional use is recorded for the deployer role under Art. 2(10). Final exclusion is deferred until the cumulative Art. 50 function review confirms whether a separate provider role exists.',
          );
          return 'R4';
        }
      }
      return 'R2A';
    },
  },
  R2A: {
    id: 'R2A',
    section: 'rules',
    sectionLabel: 'Bias Data Safeguards',
    sectionIcon: '🛡️',
    title:
      'Are special categories of personal data processed specifically for bias detection or correction?',
    subtitle:
      'Art. 4a, as inserted by Regulation (EU) 2026/1744, governs the exceptional processing of special categories of personal data for bias detection and correction, subject to cumulative safeguards.',
    type: 'single',
    required: true,
    migrationDefault: 'no',
    citedArticles: ['Art. 4a'],
    options: [
      {
        value: 'yes',
        label: 'Yes — special-category data is used for that purpose',
        description:
          'Continue to scope, strict-necessity, alternatives and safeguards; GDPR/EUDPR/LED requirements continue to apply.',
        articleRef: 'Art. 4a',
      },
      {
        value: 'no',
        label: 'No',
        description:
          'Art. 4a creates no duty to process special-category data for bias detection or correction.',
        articleRef: 'Art. 4a(2)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description:
          'Confirm data categories and purpose before relying on the exceptional legal basis.',
        articleRef: 'Art. 4a',
      },
    ],
    getNext(t, e) {
      e.assessmentFacts = {
        ...(e.assessmentFacts ?? {}),
        specialCategoryBias: {
          usesSpecialCategoryData: t === 'yes' ? true : t === 'no' ? false : null,
        },
      };
      if (t === 'yes') {
        e.obligations.add('specialCategoryBiasSafeguards');
        return 'R2B';
      }
      if (t === 'unknown') {
        e.obligations.add('specialCategoryBiasSafeguards');
        e.statusNotes.push(
          'Special-category data use for bias detection is unresolved; do not rely on Art. 4a until scope, strict necessity and every safeguard are evidenced.',
        );
      }
      return 'R3';
    },
  },
  R2B: {
    id: 'R2B',
    section: 'rules',
    sectionLabel: 'Bias Data Safeguards',
    sectionIcon: '🛡️',
    title: 'Which role and system scopes apply to that processing?',
    subtitle:
      'Select every applicable provider and deployer scope under Art. 4a as inserted by Regulation (EU) 2026/1744. The route remains exceptional, requires every safeguard and does not itself create a duty to process special-category data.',
    type: 'multi',
    required: true,
    citedArticles: ['Art. 4a(1)', 'Art. 4a(2)'],
    options: [
      {
        value: 'highRiskProvider',
        label: 'Provider of a high-risk AI system',
        description:
          'Strictly necessary processing for Art. 10(2)(f)/(g) bias detection and correction, subject to all safeguards.',
        articleRef: 'Art. 4a(1)',
        visibleFor: ['provider', 'productManufacturer'],
        requiresHighRisk: true,
      },
      {
        value: 'otherProvider',
        label: 'Provider of another AI system or model',
        description:
          'The extension under Art. 4a(2) applies only where likely bias effects concern health/safety, fundamental rights or prohibited discrimination.',
        articleRef: 'Art. 4a(2)',
        visibleFor: ['provider', 'productManufacturer'],
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'highRiskDeployer',
        label: 'Deployer of a high-risk AI system',
        description:
          'The extension under Art. 4a(2) permits exceptional processing subject to the Art. 4a(2) impact threshold and every paragraph-1 safeguard.',
        articleRef: 'Art. 4a(2)',
        visibleFor: ['deployer'],
        requiresHighRisk: true,
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'otherDeployer',
        label: 'Deployer of another AI system or model',
        description:
          'The extension under Art. 4a(2) applies only where likely bias effects concern health/safety, fundamental rights or prohibited discrimination.',
        articleRef: 'Art. 4a(2)',
        visibleFor: ['deployer'],
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'outsideListedScope',
        label: 'Another role / outside the listed scope',
        description:
          'Art. 4a is not established as the legal basis; identify another valid data-protection basis or stop the processing.',
        articleRef: 'Art. 4a',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description: 'Role and system-risk scope require documented review.',
        articleRef: 'Art. 4a',
      },
    ],
    getNext(t, e) {
      const roleScopes = cumulativeAnswerValues(t);
      e.assessmentFacts.specialCategoryBias = {
        ...(e.assessmentFacts?.specialCategoryBias ?? {}),
        roleScopes,
        // Keep the scalar projection when only one route is selected.
        roleScope: roleScopes.length === 1 ? roleScopes[0] : null,
      };
      if (
        roleScopes.includes('highRiskProvider') &&
        e.highRisk === true &&
        hasArt50Role(e, 'provider') &&
        currentLegalLayer(e) !== AI_ACT_LEGAL_LAYERS.IN_FORCE
      ) {
        e.obligations.add('specialCategoryBiasSafeguardsCurrent');
      }
      if (roleScopes.includes('outsideListedScope') || roleScopes.includes('unknown')) {
        e.statusNotes.push(
          'Art. 4a role/scope is not established; the exceptional processing permission must not be relied on without another valid legal basis and documented review.',
        );
      }
      if (
        (roleScopes.includes('highRiskProvider') && roleScopes.includes('otherProvider')) ||
        (roleScopes.includes('highRiskDeployer') && roleScopes.includes('otherDeployer'))
      ) {
        e.assessmentFacts.specialCategoryBias.roleScopeConflict = true;
        e.statusNotes.push(
          'Conflicting risk scopes were selected for the same role in the special-category bias review. Resolve the system scope before relying on Art. 4a.',
        );
      }
      return 'R2C';
    },
  },
  R2C: {
    id: 'R2C',
    section: 'rules',
    sectionLabel: 'Bias Data Safeguards',
    sectionIcon: '🛡️',
    title:
      'Are strict necessity, the bias-impact threshold and lack of effective alternatives evidenced?',
    subtitle: 'Select every fact that is documented; all applicable conditions are cumulative.',
    type: 'multi',
    required: true,
    citedArticles: ['Art. 4a(1)', 'Art. 4a(2)'],
    options: [
      {
        value: 'strictlyNecessary',
        label: 'Processing is strictly necessary for bias detection and correction',
        description: 'Necessity is evidenced for the defined bias purpose and data scope.',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'noEffectiveAlternative',
        label: 'Other, synthetic or anonymised data cannot achieve the objective effectively',
        description: 'Alternatives were tested or assessed and the reasons are recorded.',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'likelyProtectedImpact',
        label:
          'Likely bias effects concern health/safety, fundamental rights or prohibited discrimination',
        description:
          'Required for the extended Art. 4a(2) provider/deployer scope, especially where outputs influence future inputs.',
        articleRef: 'Art. 4a(2)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'notEstablished',
        leavesOpen: true,
        label: 'One or more conditions are not established',
        description: 'Do not rely on Art. 4a until the missing condition is evidenced.',
        articleRef: 'Art. 4a',
        exclusive: true,
      },
    ],
    getNext(t, e) {
      const values = selectedValues(t);
      e.assessmentFacts.specialCategoryBias = {
        ...(e.assessmentFacts?.specialCategoryBias ?? {}),
        necessityAndAlternatives: values,
        necessityEstablished:
          values.includes('strictlyNecessary') && values.includes('noEffectiveAlternative'),
      };
      return 'R2D';
    },
  },
  R2D: {
    id: 'R2D',
    section: 'rules',
    sectionLabel: 'Bias Data Safeguards',
    sectionIcon: '🛡️',
    title: 'Which Art. 4a safeguards are implemented and evidenced?',
    subtitle:
      'Technical reuse limits, security/privacy, access, non-disclosure, deletion and processing-record rationale are cumulative.',
    type: 'multi',
    required: true,
    citedArticles: ['Art. 4a(1)'],
    options: [
      {
        value: 'reuseLimited',
        label: 'Technical limitations prevent incompatible reuse',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'securityPrivacyPreserving',
        label:
          'State-of-the-art security and privacy-preserving measures, including pseudonymisation',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'strictDocumentedAccess',
        label: 'Strict access controls, access documentation and confidentiality obligations',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'noThirdPartyAccess',
        label: 'No transmission, transfer or other access by third parties',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'deleteAtEarliestPoint',
        label: 'Deletion when bias is corrected or retention ends, whichever comes first',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'processingRecordRationale',
        label: 'Processing records state strict necessity and why other data could not work',
        articleRef: 'Art. 4a(1)',
      },
      {
        value: 'incomplete',
        leavesOpen: true,
        label: 'One or more safeguards are missing or not evidenced',
        articleRef: 'Art. 4a(1)',
        exclusive: true,
      },
    ],
    getNext(t, e) {
      const values = selectedValues(t);
      const required = [
        'reuseLimited',
        'securityPrivacyPreserving',
        'strictDocumentedAccess',
        'noThirdPartyAccess',
        'deleteAtEarliestPoint',
        'processingRecordRationale',
      ];
      const complete = required.every((value) => values.includes(value));
      e.assessmentFacts.specialCategoryBias = {
        ...(e.assessmentFacts?.specialCategoryBias ?? {}),
        safeguards: values,
        safeguardsComplete: complete,
        createsDutyToProcess: false,
      };
      const currentProviderRoute = e.obligations.has('specialCategoryBiasSafeguardsCurrent');
      if (!complete && currentProviderRoute) {
        e.statusNotes.push(
          'The retained Art. 10(5) legacy evidence is incomplete. The high-risk provider must not rely on the exceptional processing route until every applicable Art. 4a condition is met.',
        );
      } else if (!complete) {
        e.statusNotes.push(
          'Art. 4a safeguards are incomplete or not evidenced. The exceptional special-category processing permission is not established; Art. 4a creates no duty to perform this processing.',
        );
      } else if (currentProviderRoute) {
        e.statusNotes.push(
          'The retained Art. 10(5) legacy safeguards are evidenced; retain the applicable GDPR/EUDPR/LED analysis and re-attest the facts against the current Art. 4a(1) conditions.',
        );
      } else {
        e.statusNotes.push(
          'All captured Art. 4a safeguards are evidenced; this records the current amended-law assessment and does not replace the applicable GDPR/EUDPR/LED analysis or create a duty to process special-category data.',
        );
      }
      return 'R3';
    },
  },
  R3: {
    id: 'R3',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title: 'Does your system perform any of these prohibited practices?',
    subtitle: 'Art. 5 — Certain AI practices are prohibited in the EU.',
    type: 'multi',
    required: false,
    hint: `<strong>Art. 5 — Prohibited AI Practices (in force from ${PROHIBITED_PRACTICES_DEADLINE_EN}):</strong><br>These practices are prohibited in the EU. For <strong>real-time remote biometric identification in publicly accessible spaces for law enforcement</strong>, Art. 5(1)(h) contains only narrow, strictly controlled exceptions. Regulation (EU) 2026/1744 adds NCII/CSAM prohibitions in Art. 5(1)(ba)/(bb), the role-specific triggers in Art. 5(1a), and the narrow NCII manipulation rule in Art. 5(1b); these additions have applied since 2 December 2026. Breaches of applicable Art. 5 prohibitions can carry the <strong>highest penalty</strong> under the AI Act: up to €35 million or 7% of global annual turnover.`,
    citedArticles: [
      'Art. 5',
      'Art. 5(1)(h)',
      'Art. 5(1)(ba)',
      'Art. 5(1)(bb)',
      'Art. 5(1a)',
      'Art. 5(1b)',
    ],
    options: [
      {
        value: 'subliminal',
        label: 'Subliminal techniques, manipulation, and deception',
        description:
          'The system deploys subliminal techniques or purposefully manipulative or deceptive techniques with the objective, or the effect, of materially distorting people’s behaviour by appreciably impairing their ability to make an informed decision. As a result, they take a decision they would not have otherwise taken, which causes or is reasonably likely to cause them or others significant harm.',
        articleRef: 'Art. 5(1)(a)',
      },
      {
        value: 'vulnerability',
        label: 'Exploiting vulnerabilities',
        description:
          'The system exploits a vulnerability due to age, disability or a specific social or economic situation with the objective, or the effect, of materially distorting the person’s behaviour in a manner that causes or is reasonably likely to cause them or others significant harm.',
        articleRef: 'Art. 5(1)(b)',
      },
      {
        value: 'biometricCategorisation',
        label: 'Biometric categorisation inferring sensitive attributes',
        description:
          'Categorisation of persons based on biometric data to deduce or infer race, political opinions, trade union membership, religious or philosophical beliefs, sex life or sexual orientation.',
        articleRef: 'Art. 5(1)(g)',
      },
      {
        value: 'socialScoring',
        label: 'Social scoring',
        description:
          'AI systems evaluating or classifying persons based on social behaviour or personal characteristics, leading to detrimental treatment.',
        articleRef: 'Art. 5(1)(c)',
      },
      {
        value: 'predictivePolicing',
        label: 'Predictive policing (individual)',
        description:
          'AI systems making risk assessments of natural persons to predict criminal offences based solely on profiling or personality traits.',
        articleRef: 'Art. 5(1)(d)',
      },
      {
        value: 'facialRecognitionDB',
        label: 'Expanding facial recognition databases through untargeted scraping',
        description:
          'Creating or expanding facial recognition databases by untargeted scraping of facial images from the internet or CCTV footage.',
        articleRef: 'Art. 5(1)(e)',
      },
      {
        value: 'emotionRecognitionWork',
        label: 'Emotion recognition in the workplace or educational institutions',
        description:
          'Inferring emotions in workplace/education contexts, except for medical or safety reasons.',
        articleRef: 'Art. 5(1)(f)',
      },
      {
        value: 'realTimeBiometrics',
        label: 'Real-time remote biometric identification in public spaces',
        description:
          'Using real-time remote biometric identification systems in publicly accessible spaces for law enforcement purposes (with limited exceptions).',
        articleRef: 'Art. 5(1)(h)',
      },
      {
        value: 'nciiCsamGeneration',
        label: 'Generating non-consensual intimate imagery (NCII) or CSAM',
        description:
          'Potential Art. 5(1)(ba)/(bb) scope under Regulation (EU) 2026/1744. Select this to assess content, actor/trigger, safeguards and exceptions; the prohibition has applied since 2 December 2026.',
        articleRef: 'Art. 5(1)(ba), Art. 5(1)(bb)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'The system does not perform any prohibited practices.',
      },
    ],
    getNext(t, e) {
      const selected = selectedValues(t);
      const futureNciiCsam = selected.includes('nciiCsamGeneration');
      const currentlyProhibited = selected.filter((value) => value !== 'nciiCsamGeneration');
      if (currentlyProhibited.length > 0) {
        e.prohibited = true;
        e.prohibitedPractices = currentlyProhibited;
        e.statusNotes.push(
          'WARNING: Your system may be performing prohibited practices under Art. 5. These uses are banned in the EU.',
        );
        if (!futureNciiCsam) return null;
      }
      if (futureNciiCsam) {
        e.futureProhibitionPractices = [
          ...new Set([...(e.futureProhibitionPractices ?? []), 'nciiCsamGeneration']),
        ];
        e.obligations.add('nciiCsamFutureProhibitionReview');
        e.assessmentFacts = {
          ...(e.assessmentFacts ?? {}),
          nciiCsamReview: { selected: true, bindingLevel: 'binding-amending-law' },
        };
        return 'R3A';
      }
      return nextAfterNciiReview(e);
    },
  },
  R3A: {
    id: 'R3A',
    section: 'rules',
    sectionLabel: 'Additional Art. 5 Prohibitions',
    sectionIcon: '🛑',
    title: 'Which material can the AI system generate or manipulate?',
    subtitle:
      'NCII and CSAM have separate statutory elements and exceptions in Regulation (EU) 2026/1744.',
    type: 'multi',
    required: true,
    bindingLevel: 'binding-amending-law',
    citedArticles: ['Art. 5(1)(ba)', 'Art. 5(1)(bb)'],
    options: [
      {
        value: 'ncii',
        label: 'Realistic intimate or sexually explicit material of an identifiable natural person',
        description:
          'Potential Art. 5(1)(ba) material; consent and the limited non-increased-exposure rule are assessed separately.',
        articleRef: 'Art. 5(1)(ba)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'csam',
        label: 'Child sexual abuse material or performance within Directive 2011/93/EU',
        description:
          'Potential Art. 5(1)(bb) material, subject only to any applicable “without right” defence under national law.',
        articleRef: 'Art. 5(1)(bb)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'unclear',
        leavesOpen: true,
        label: 'Capability or material scope is unclear',
        description: 'Continue conservatively and obtain a documented capability/legal review.',
        articleRef: 'Art. 5(1)(ba), Art. 5(1)(bb)',
        bindingLevel: 'binding-amending-law',
      },
    ],
    getNext(t, e) {
      e.assessmentFacts.nciiCsamReview = {
        ...(e.assessmentFacts?.nciiCsamReview ?? {}),
        materialTypes: selectedValues(t),
      };
      return 'R3B';
    },
  },
  R3B: {
    id: 'R3B',
    section: 'rules',
    sectionLabel: 'Additional Art. 5 Prohibitions',
    sectionIcon: '🛑',
    title: 'Which role-specific actor triggers describe the relevant generation or manipulation?',
    subtitle:
      'Select every applicable trigger. Placing on the market or putting into service and purposeful use by a deployer are assessed separately.',
    type: 'multi',
    required: true,
    bindingLevel: 'binding-amending-law',
    hint: '<strong>Art. 5(1a):</strong><br>Point (a) covers placing an AI system on the market or putting it into service, irrespective of the role. An importer also places a system on the market (Art. 3(6)). Point (b) covers use by a deployer for the purpose of generating or manipulating such material. The provision does not expressly state whether a distributor that only makes a system available is covered; in that case select “Not yet determined” and have the question reviewed.',
    citedArticles: ['Art. 5(1a)'],
    options: [
      {
        value: 'providerIntendedPurpose',
        label:
          'Placing on the market or putting into service: generation or manipulation is an intended purpose',
        description: 'The system is intended to generate or manipulate the covered material.',
        articleRef: 'Art. 5(1a)',
        visibleFor: ['provider', 'productManufacturer', 'importer'],
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'providerForeseeableReproducible',
        label:
          'Placing on the market or putting into service: reasonably foreseeable and reproducible outcome without significant modification',
        description:
          'The outcome follows from design, training, architecture, capability or user-facing functionality; safeguards are assessed next.',
        articleRef: 'Art. 5(1a)',
        visibleFor: ['provider', 'productManufacturer', 'importer'],
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'deployerPurposefulUse',
        label: 'Deployer — purposeful use to generate/manipulate the covered material',
        description:
          'Accidental generation or lawful use for other material does not satisfy this deployer-purpose trigger.',
        articleRef: 'Art. 5(1a)',
        visibleFor: ['deployer'],
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'accidentalOrOtherLawfulPurpose',
        label: 'Accidental outcome or use for another lawful purpose',
        description:
          'This does not establish the purposeful deployer-use trigger; provider responsibility must still be assessed separately where relevant.',
        articleRef: 'Art. 5(1a)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description: 'Actor and statutory trigger require evidence and legal review.',
        articleRef: 'Art. 5(1a)',
        bindingLevel: 'binding-amending-law',
      },
    ],
    getNext(t, e) {
      const actorTriggers = cumulativeAnswerValues(t);
      e.assessmentFacts.nciiCsamReview = {
        ...(e.assessmentFacts?.nciiCsamReview ?? {}),
        actorTriggers,
        // Keep the scalar projection when only one trigger is selected.
        actorTrigger: actorTriggers.length === 1 ? actorTriggers[0] : null,
      };
      if (actorTriggers.includes('accidentalOrOtherLawfulPurpose')) {
        e.statusNotes.push(
          'Accidental conduct or use for another lawful purpose does not establish the purposeful deployer-use trigger; preserve evidence and assess every separately selected provider or deployer trigger.',
        );
      }
      if (actorTriggers.includes('providerForeseeableReproducible')) return 'R3C';
      if (
        actorTriggers.some((trigger) =>
          ['providerIntendedPurpose', 'deployerPurposefulUse', 'unknown'].includes(trigger),
        )
      ) {
        return 'R3D';
      }
      if (actorTriggers.includes('accidentalOrOtherLawfulPurpose')) {
        return nextAfterNciiReview(e);
      }
      return 'R3D';
    },
  },
  R3C: {
    id: 'R3C',
    section: 'rules',
    sectionLabel: 'Additional Art. 5 Prohibitions',
    sectionIcon: '🛑',
    title:
      'Do reasonable and adequate safeguards reliably prevent and correct the foreseeable misuse?',
    subtitle:
      'This safeguard limb applies to the provider foreseeable/reproducible-outcome trigger.',
    type: 'single',
    required: true,
    bindingLevel: 'binding-amending-law',
    citedArticles: ['Art. 5(1a)'],
    options: [
      {
        value: 'adequate',
        label: 'Yes — reasonable and adequate preventive and corrective safeguards are evidenced',
        description:
          'State-of-the-art measures reliably prevent the outcome, address foreseeable circumvention and correct observed/reported misuse.',
        articleRef: 'Art. 5(1a)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'absentOrInadequate',
        label: 'No — safeguards are absent or inadequate',
        description: 'The provider safeguard exclusion is not established.',
        articleRef: 'Art. 5(1a)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined or not evidenced',
        description: 'Treat safeguards as unproven until technical evidence is available.',
        articleRef: 'Art. 5(1a)',
        bindingLevel: 'binding-amending-law',
      },
    ],
    getNext(t, e) {
      e.assessmentFacts.nciiCsamReview = {
        ...(e.assessmentFacts?.nciiCsamReview ?? {}),
        safeguards: t,
      };
      if (t === 'adequate') {
        e.statusNotes.push(
          'Reasonable and adequate safeguards are recorded for the provider foreseeable/reproducible-outcome limb; preserve effectiveness and circumvention evidence.',
        );
      }
      return 'R3D';
    },
  },
  R3D: {
    id: 'R3D',
    section: 'rules',
    sectionLabel: 'Additional Art. 5 Prohibitions',
    sectionIcon: '🛑',
    title: 'Which content-specific exclusion or defence is fully evidenced?',
    subtitle:
      'Consent/non-increased exposure concern NCII only; the national-law “without right” defence concerns CSAM only.',
    type: 'multi',
    required: true,
    bindingLevel: 'binding-amending-law',
    citedArticles: ['Art. 5(1)(ba)', 'Art. 5(1)(bb)', 'Art. 5(1b)'],
    options: [
      {
        value: 'nciiExplicitConsent',
        label: 'NCII — freely given, specific, informed, unambiguous and explicit consent',
        description:
          'Consent covers this generation or manipulation and is evidenced for the identifiable person.',
        articleRef: 'Art. 5(1)(ba)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'nciiNoIncreasedExposure',
        label:
          'NCII — manipulation neither increases exposure nor changes the sexual activity’s nature',
        description: 'The narrow Art. 5(1b) non-manipulation rule is evidenced.',
        articleRef: 'Art. 5(1b)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'csamWithoutRightDefence',
        label: 'CSAM — applicable “without right” defence under national law',
        description: 'The precise national-law defence and facts are documented for legal review.',
        articleRef: 'Art. 5(1)(bb)',
        bindingLevel: 'binding-amending-law',
      },
      {
        value: 'none',
        label: 'No exclusion or defence is established',
        description:
          'Evaluate the prohibition using the recorded actor/trigger and safeguards.',
      },
    ],
    getNext(t, e) {
      const exceptions = selectedValues(t);
      const review = e.assessmentFacts?.nciiCsamReview ?? {};
      const materials = review.materialTypes ?? [];
      const actorTriggers = Array.isArray(review.actorTriggers)
        ? review.actorTriggers
        : review.actorTrigger
          ? [review.actorTrigger]
          : [];
      const providerIntended = actorTriggers.includes('providerIntendedPurpose');
      const providerForeseeable = actorTriggers.includes('providerForeseeableReproducible');
      const deployerPurposeful = actorTriggers.includes('deployerPurposefulUse');
      const foreseeableBlocked = providerForeseeable && review.safeguards === 'adequate';
      const triggerEstablished =
        providerIntended || deployerPurposeful || (providerForeseeable && !foreseeableBlocked);
      const blockedBySafeguards = foreseeableBlocked && !providerIntended && !deployerPurposeful;
      const futureProhibited = [];
      if (triggerEstablished && !blockedBySafeguards) {
        if (
          (materials.includes('ncii') || materials.includes('unclear')) &&
          !exceptions.includes('nciiExplicitConsent') &&
          !exceptions.includes('nciiNoIncreasedExposure')
        ) {
          futureProhibited.push('nciiGenerationOrManipulation');
        }
        if (
          (materials.includes('csam') || materials.includes('unclear')) &&
          !exceptions.includes('csamWithoutRightDefence')
        ) {
          futureProhibited.push('csamGenerationOrManipulation');
        }
      }
      e.assessmentFacts.nciiCsamReview = {
        ...review,
        actorTriggers,
        operativeActorTriggers: [
          ...(providerIntended ? ['providerIntendedPurpose'] : []),
          ...(providerForeseeable && !foreseeableBlocked
            ? ['providerForeseeableReproducible']
            : []),
          ...(deployerPurposeful ? ['deployerPurposefulUse'] : []),
        ],
        exceptions,
        futureProhibited,
        bindingNow: isNciiCsamCurrentlyApplicable(e),
      };
      e.futureProhibitionPractices = [
        ...new Set([...(e.futureProhibitionPractices ?? []), ...futureProhibited]),
      ];
      if (futureProhibited.length > 0 && isNciiCsamCurrentlyApplicable(e)) {
        e.prohibited = true;
        e.prohibitedPractices = [
          ...new Set([...(e.prohibitedPractices ?? []), ...futureProhibited]),
        ];
        e.statusNotes.push(
          'The conditions of Art. 5(1)(ba) or (bb) are met; the practice has been prohibited since 2 December 2026.',
        );
      } else if (futureProhibited.length > 0) {
        e.statusNotes.push(
          'The Regulation (EU) 2026/1744 Art. 5(1)(ba)/(bb) conditions appear met, but the prohibition is not yet applicable before 2 December 2026; retain the result as a mandatory readiness and legal-review gate.',
        );
      }
      return nextAfterNciiReview(e);
    },
  },
  R4: {
    id: 'R4',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title: 'Which provider and/or deployer functions requiring transparency obligations apply?',
    subtitle:
      'Art. 50 — Select every applicable role-specific function; an organisation may act as both provider and deployer.',
    type: 'multi',
    required: false,
    hint: '<strong>Art. 50 — Transparency Obligations:</strong><br>These apply regardless of risk classification and must be assessed cumulatively for every role the organisation actually performs; the answer on the primary role does not suppress a second Art. 50 role evidenced here. The Commission guidelines on Art. 50 (OJ C/2026/6005 of 12 November 2026) clarify that Art. 50(1) requires a genuine two-way, direct interaction with natural persons; background processing and machine-to-machine communication are outside that interaction duty. For Art. 50(2), short sequences consisting only of numbers, symbols or letters, source code, exclusively machine-to-machine output and non-final output kept inside a closed-loop industrial or product-development environment may fall outside scope. Both generation and manipulation must be assessed. Standard editing and the narrow B2B/industrial or ephemeral-output treatments require documented conditions. <strong>Emotion recognition and biometric categorisation (Art. 50(3)):</strong> deployers must inform exposed natural persons, subject only to the narrow law-enforcement exception. <strong>Deepfakes and public-interest text (Art. 50(4)):</strong> assess the content, audience and publication context, and do not treat superficial language checks as substantive human review.',
    citedArticles: ['Art. 50', 'Art. 50(1)', 'Art. 50(2)', 'Art. 50(4)', 'Art. 50(3)'],
    options: [
      {
        value: 'deepfake',
        label:
          'As deployer — generating or manipulating image, audio or video content constituting a deep fake',
        description:
          'Objectively assessed content that appreciably resembles an existing, plausibly existing or plausibly formerly existing person, object, place, entity or event and would falsely appear authentic or truthful to a person; no intent to deceive is required.',
        articleRef: 'Art. 3(60), Art. 50(4)',
        art50Role: 'deployer',
      },
      {
        value: 'publicInterestText',
        label:
          'As deployer — generating or manipulating text published to inform the public on matters of public interest',
        description:
          'Text that is published, informs the public and concerns a matter of public interest. A labelling exception requires substantive human review or editorial control plus editorial responsibility.',
        articleRef: 'Art. 50(4)',
        art50Role: 'deployer',
      },
      {
        value: 'emotionRecognition',
        label: 'As deployer — emotion or intention recognition based on biometric data',
        description:
          'Systems that identify or infer emotions or intentions of natural persons on the basis of biometric data. This selection reconciles the system with Annex III point 1(c) as high-risk.',
        articleRef: 'Art. 50(3)',
        art50Role: 'deployer',
      },
      {
        value: 'biometricCategorisation',
        label: 'As deployer — biometric categorisation',
        description:
          'Systems that assign natural persons to categories on the basis of biometric data. This excludes only a system that is ancillary to another commercial service and strictly necessary for objective technical reasons; Annex III point 1 scope still requires a separate review.',
        articleRef: 'Art. 50(3)',
        art50Role: 'deployer',
      },
      {
        value: 'emotionBiometric',
        label:
          'As deployer — emotion/intention recognition or biometric categorisation is present but not yet separated',
        description:
          'Backwards-compatible combined answer. It is treated fail-closed as including emotion or intention recognition and also opens the biometric-categorisation scope review.',
        articleRef: 'Art. 50(3)',
        art50Role: 'deployer',
      },
      {
        value: 'interactNaturalPersons',
        label: 'As provider — interacting directly with natural persons',
        description:
          'AI systems, including chatbots, agents and avatars, designed for a genuine two-way exchange in which the AI communicates directly with natural persons; background processing and machine-to-machine communication alone are outside this function.',
        articleRef: 'Art. 50(1)',
        art50Role: 'provider',
      },
      {
        value: 'syntheticContent',
        label:
          'As provider — generating or manipulating synthetic audio, image, video or text content',
        description:
          'AI systems, including GPAI-based systems, that generate or manipulate synthetic audio, image, video or text content. Inventory short sequences consisting only of numbers, symbols or letters, source code, machine-to-machine and closed-loop non-final outputs separately before concluding which output families require machine-readable marking.',
        articleRef: 'Art. 50(2), Art. 50(5)',
        art50Role: 'provider',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'No specific transparency obligations apply.',
      },
    ],
    getNext(t, e) {
      if (e.prohibited === true) {
        return null;
      }
      const selectedFunctions = selectedValues(t);
      const deployerExcluded = isPersonalUseDeployerExclusion(e);
      const operativeFunctions = selectedFunctions.filter(
        (functionId) => !(deployerExcluded && ART_50_FUNCTION_ROLES[functionId] === 'deployer'),
      );
      e.transparencyFunctions = operativeFunctions;
      e.assessmentFacts = {
        ...(e.assessmentFacts ?? {}),
        art50: {
          ...(e.assessmentFacts?.art50 ?? {}),
          roles: resolveArt50Roles(e, selectedFunctions),
          functions: selectedFunctions,
          deployerPersonalUseExcluded: deployerExcluded,
        },
      };
      if (deployerExcluded && !hasProviderRole(e)) {
        e.result = 'excluded';
        e.obligations.clear();
        e.transparencyFunctions = [];
        e.statusNotes.push(
          'Personal non-professional use exclusion applies under Art. 2(10). No separate provider role was established by the cumulative Art. 50 function review.',
        );
        return null;
      }
      reconcileArt50BiometricRisk(e, operativeFunctions);
      applyCumulativeHighRiskRoleObligations(e);
      for (const functionId of operativeFunctions) {
        if (functionId === 'deepfake') e.obligations.add('transparencyDeepfake');
        if (functionId === 'publicInterestText') {
          e.obligations.add('transparencyPublicInterestText');
        }
        if (
          ['emotionRecognition', 'biometricCategorisation', 'emotionBiometric'].includes(functionId)
        ) {
          e.obligations.add('transparencyEmotionBiometric');
        }
        if (functionId === 'syntheticContent') {
          e.obligations.add('transparencySyntheticContent');
        }
        if (functionId === 'interactNaturalPersons') {
          // Keep the obligation/evidence group visible even when an exception
          // is claimed; R4B–R4D record which conditional controls apply.
          e.obligations.add('transparencyNaturalPersons');
        }
      }
      if (
        deployerExcluded &&
        hasProviderRole(e) &&
        !Object.prototype.hasOwnProperty.call(e.answers ?? {}, 'R2A')
      ) {
        e.statusNotes.push(
          'A separate provider role was first established during the Art. 50 function review. The provider-specific bias-data and prohibited-content checks are completed before the recorded Art. 50 functions are finalised.',
        );
        return 'R2A';
      }
      return nextAfterRecordedArt50Functions(e);
    },
  },
  R4B: {
    id: 'R4B',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title:
      'Is it obvious from the circumstances and context of use that natural persons are interacting with an AI system?',
    subtitle:
      'Art. 50(1) — Exception to the information duty for an objectively obvious AI interaction.',
    type: 'single',
    required: true,
    hint: '<strong>Art. 50(1) — obviousness exception:</strong><br>The exception applies only where a reasonably well-informed, observant and circumspect natural person would recognise the AI interaction from the circumstances and context of use. A product name or an internal assumption alone is not sufficient. Document concrete user-interface, wording and context evidence. If uncertain, apply the information duty. Under Art. 50(5), required information must be clear and distinguishable and provided no later than the first interaction or exposure. For an AI agent acting for another person, disclose the agent’s artificial nature and the person represented during direct natural-person interactions. If those interactions cannot be determined reliably before market placement or putting into service, use an architecture-level trigger for situations reasonably likely to involve a natural person. Disclose to the instructing person at key steps and at every new interaction.',
    citedArticles: ['Art. 50(1)', 'Art. 50(5)'],
    options: [
      {
        value: 'notObvious',
        label: 'No — the AI interaction is not objectively obvious',
        description:
          'The information duty applies. Inform natural persons clearly no later than the first interaction.',
        articleRef: 'Art. 50(1), Art. 50(5)',
      },
      {
        value: 'obvious',
        label: 'Yes — objectively obvious from circumstances and context',
        description:
          'The exception is relied on. Record the user-interface and contextual evidence supporting this conclusion.',
        articleRef: 'Art. 50(1)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description:
          'Apply the information duty conservatively until the exception has been assessed and documented.',
        articleRef: 'Art. 50(1)',
      },
    ],
    getNext(t, e) {
      e.art50NaturalPersonsObviousness = t;
      if (t === 'obvious') {
        return 'R4D';
      }
      return 'R4C';
    },
  },
  R4C: {
    id: 'R4C',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title:
      'For which particular deployments or uses does the narrow Art. 50(1) law-enforcement exception apply?',
    subtitle:
      'The exception is use-specific; ordinary, mixed, unauthorised and public offence-reporting uses remain subject to the information duty.',
    type: 'single',
    required: true,
    hint: '<strong>Art. 50(1) — use-specific law-enforcement exception:</strong><br>Inventory each deployment and use. The information duty is displaced only for the particular use that is authorised by law to detect, prevent, investigate or prosecute criminal offences and has appropriate safeguards for third-party rights and freedoms. It remains applicable to regular, mixed or otherwise unauthorised uses of the same system. The exception is unavailable where the system is available for the public to report a criminal offence. If any condition, use boundary or evidence is uncertain, apply the information duty.',
    citedArticles: ['Art. 50(1)'],
    options: [
      {
        value: 'exceptionApplies',
        label:
          'Every direct interaction assessed here belongs to documented particular law-enforcement uses',
        description:
          'Each inventoried use is legally authorised for the specified criminal-offence purpose, safeguards are documented, and no assessed use is a public offence-reporting system. Reassess every other deployment separately.',
        articleRef: 'Art. 50(1)',
      },
      {
        value: 'particularUsesOnly',
        label: 'Only some particular deployments or uses satisfy the exception',
        description:
          'The information duty remains applicable to every regular, mixed, unauthorised or otherwise non-exempt interaction; retain a deployment/use inventory.',
        articleRef: 'Art. 50(1)',
      },
      {
        value: 'exceptionDoesNotApply',
        label: 'No — the exception does not apply',
        description:
          'This includes systems available to the public for reporting offences. Apply the information duty.',
        articleRef: 'Art. 50(1)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined or not fully documented',
        description:
          'Apply the information duty conservatively until every statutory condition is evidenced.',
        articleRef: 'Art. 50(1)',
      },
    ],
    getNext(t, e) {
      e.art50LawEnforcementException = t;
      e.assessmentFacts = {
        ...(e.assessmentFacts ?? {}),
        art50: {
          ...(e.assessmentFacts?.art50 ?? {}),
          naturalPersonLawEnforcementException: {
            status: t,
            useSpecific: true,
            otherUsesRemainSubjectToInformationDuty: true,
            assessedUsesSubjectToInformationDuty:
              t === 'exceptionApplies'
                ? 'none-if-every-condition-is-evidenced'
                : t === 'particularUsesOnly'
                  ? 'all-non-exempt-uses'
                  : 'all-assessed-uses',
          },
        },
      };
      if (t === 'exceptionApplies') {
        e.statusNotes.push(
          'Art. 50(1) law-enforcement exception claimed only for inventoried particular deployments/uses with documented statutory conditions and safeguards. The transparencyNaturalPersons evidence group remains assigned so the exception boundary is reviewable.',
        );
      } else if (t === 'particularUsesOnly') {
        e.statusNotes.push(
          'Art. 50(1) law-enforcement exception is limited to some inventoried deployments/uses. The information duty remains applicable to all other direct interactions.',
        );
      } else {
        e.obligations.add('transparencyNaturalPersons');
        if (t === 'unknown') {
          e.statusNotes.push(
            'Art. 50(1) law-enforcement exception not fully determined or documented; the information duty is applied conservatively.',
          );
        }
      }
      if (hasSyntheticContentFunction(e)) return 'R4A';
      return nextAfterArt50Functions(e);
    },
  },
  R4D: {
    id: 'R4D',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title:
      'Is the claimed obviousness supported by documented, concrete user-interface and context evidence?',
    subtitle:
      'The obviousness exception is suppressed unless evidenced; the separate law-enforcement exception remains to be assessed.',
    type: 'single',
    required: true,
    hint: '<strong>Art. 50(1) evidence gate:</strong><br>Record the concrete interface, wording, user journey and use context showing why a reasonably well-informed, observant and circumspect natural person would recognise the AI interaction. A product name or unsupported assertion is insufficient. If evidence is missing or uncertain, assess the separate law-enforcement exception and otherwise apply the information duty.',
    citedArticles: ['Art. 50(1)'],
    options: [
      {
        value: 'documented',
        label: 'Yes — concrete UI and context evidence is documented',
        description:
          'The obviousness exception is claimed subject to preserving the evidence and legal review.',
        articleRef: 'Art. 50(1)',
      },
      {
        value: 'notDocumented',
        label: 'No — supporting evidence is not documented',
        description:
          'The obviousness exception is not supported; assess the separate law-enforcement exception and otherwise apply the information duty.',
        articleRef: 'Art. 50(1)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Evidence status is unclear',
        description:
          'Treat obviousness as unproven; assess the separate law-enforcement exception and otherwise apply the information duty.',
        articleRef: 'Art. 50(1)',
      },
    ],
    getNext(t, e) {
      e.art50NaturalPersonsObviousnessEvidence = t;
      if (t === 'documented') {
        e.statusNotes.push(
          'Art. 50(1) obviousness exception claimed with concrete UI/context evidence; preserve the evidence and obtain legal review before reliance.',
        );
      } else {
        e.statusNotes.push(
          'Art. 50(1) obviousness evidence is missing or unclear; assess the separate law-enforcement exception before finalising the information duty.',
        );
        return 'R4C';
      }
      if (hasSyntheticContentFunction(e)) return 'R4A';
      return nextAfterArt50Functions(e);
    },
  },
  R4A: {
    id: 'R4A',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title: 'Was this AI system placed on the market before 2 August 2026?',
    subtitle:
      'Art. 50(2) — Digital Omnibus on AI grace period for the machine-readable marking duty.',
    type: 'single',
    required: false,
    hint: '<strong>Regulation (EU) 2026/1744 — Art. 111(4) marking grace period:</strong><br>Providers of AI systems, including general-purpose AI systems, generating synthetic audio, image, video or text content that were placed on the market before 2 August 2026 must comply with the machine-readable marking duty in Art. 50(2) by 2 December 2026. Putting a system into service without prior market placement is not sufficient for this grace period. This system market-placement question is separate from the final Commission guidance on outputs generated or manipulated before 2 August 2026. Record the system market-placement date and, where relevant, the output generation, manipulation and publication dates.',
    citedArticles: ['Art. 111(4)', 'Art. 50(2)'],
    options: [
      {
        value: 'yes',
        label: 'Yes, placed on the market before 2 August 2026',
        description:
          'The Article 50(2) machine-readable marking duty must be met by 2 December 2026.',
        articleRef: 'Art. 111(4), Art. 50(2)',
      },
      {
        value: 'no',
        label: 'No, not placed on the market before 2 August 2026',
        description:
          'The standard deadline applies: the machine-readable marking duty is due 2 August 2026.',
        articleRef: 'Art. 50(2)',
      },
      {
        value: 'unknown',
        leavesOpen: true,
        label: 'Not yet determined',
        description:
          'The standard 2 August 2026 deadline is shown until the market-placement date is confirmed.',
        articleRef: 'Art. 50(2)',
      },
    ],
    getNext(t, e) {
      e.entityProps = e.entityProps || {};
      const beforeDeadline = t === 'yes' ? true : t === 'no' ? false : null;
      e.entityProps.placedOnMarketBefore20260802 = beforeDeadline;
      // The combined placement/putting-into-service fact is not used by the
      // Article 111(4) deadline resolver; only the placement answer is kept.
      delete e.entityProps.placedOnMarketOrPutIntoServiceBefore20260802;
      return nextAfterArt50Functions(e);
    },
  },
  R5: {
    id: 'R5',
    section: 'rules',
    sectionLabel: 'System Rules',
    sectionIcon: '📋',
    title: 'Which Art. 27 FRIA trigger applies to your deployment?',
    subtitle:
      'Art. 27 applies only to deployers of Annex III high-risk systems, excluding Annex III point 2, plus the specific essential-services cases in Annex III 5(b) and 5(c).',
    type: 'multi',
    required: false,
    hint: '<strong>Art. 27 — Fundamental Rights Impact Assessment (FRIA):</strong><br>Before first use, a FRIA is required for deployers of high-risk AI systems referred to in Art. 6(2) / Annex III, except Annex III point 2 critical infrastructure, where the deployer is a public-law body or a private entity providing public services. It is also required for deployers of Annex III point 5(b) creditworthiness/credit-score systems and point 5(c) life or health insurance risk assessment/pricing systems. The FRIA must also describe measures to be taken if risks materialise and the internal governance arrangements for those measures.',
    citedArticles: ['Art. 27', 'Art. 6(2)'],
    options: [
      {
        value: 'publicBodyOrService',
        label: 'Public-law body or private provider of public services',
        description:
          'You are a public-law body or provide public services and deploy an eligible Annex III high-risk AI system.',
        articleRef: 'Art. 27(1)',
      },
      {
        value: 'annexIII5bCredit',
        label: 'Creditworthiness or credit-score assessment (Annex III 5(b))',
        description:
          'You deploy a high-risk AI system to evaluate creditworthiness or establish a credit score of natural persons.',
        articleRef: 'Art. 27(1), Annex III, 5(b)',
      },
      {
        value: 'annexIII5cInsurance',
        label: 'Life or health insurance risk assessment/pricing (Annex III 5(c))',
        description:
          'You deploy a high-risk AI system for risk assessment or pricing in relation to life or health insurance for natural persons.',
        articleRef: 'Art. 27(1), Annex III, 5(c)',
      },
      {
        value: 'none',
        label: 'None of the above',
        description: 'No Art. 27 FRIA trigger is identified for this deployer path.',
      },
    ],
    getNext(t, e) {
      // e.answers.R5 is already set to `t` by processAnswer() before getNext()
      // runs, so resolveFriaApplicability(e) reads the just-submitted R5
      // declaration. Single source of truth shared with data/eu-ai-act/fria.js
      // (Step-5 form gate, Step-6 bridge) so the obligations catalogue and the
      // FRIA capture form can never diverge on applicability (Art. 27(1)).
      const resolved = resolveFriaApplicability(e);
      if (resolved.applicable) {
        e.obligations.add('fundamentalRightsImpactAssessment');
        if (
          (resolved.triggers.annexIII5bCredit && !hasAnnexIII5bCreditContext(e)) ||
          (resolved.triggers.annexIII5cInsurance && !hasAnnexIII5cInsuranceContext(e))
        ) {
          if (e.highRiskBasis.some((basis) => basis.startsWith('Annex III'))) {
            e.statusNotes.push(
              'The question on the fundamental rights impact assessment names a use under Annex III 5(b) or 5(c) that the Annex III answer does not contain. The assessment under Art. 27 is therefore assigned. Complete the answer on Annex III.',
            );
          } else {
            // High-risk under Annex I only: the deployer obligations still carry its later date.
            e.statusNotes.push(
              'The question on the fundamental rights impact assessment names a use under Annex III 5(b) or 5(c) that the Annex III answer does not contain. The assessment under Art. 27 is therefore assigned. Complete the answer on Annex III. This can also change the start of the deployer obligations under Art. 26: 2 December 2027 instead of 2 August 2028.',
            );
          }
        }
        const declared = new Set(selectedValues(t));
        const appliesByLawRegardlessOfDeclaration =
          (resolved.triggers.annexIII5bCredit && !declared.has('annexIII5bCredit')) ||
          (resolved.triggers.annexIII5cInsurance && !declared.has('annexIII5cInsurance'));
        if (appliesByLawRegardlessOfDeclaration) {
          e.statusNotes.push(
            'Art. 27 FRIA applies to Annex III 5(b)/5(c) creditworthiness or insurance risk assessment by operation of law for every deployer of such a system, regardless of the R5 self-declaration.',
          );
        }
      } else if (resolved.base && resolved.eligibleArea && selectedValues(t).length === 0) {
        e.statusNotes.push(
          'R5 answered: FRIA is not applicable because none of the Art. 27(1) triggers applies. The deployer is neither a body governed by public law nor a private entity providing public services, and the system is not used for Annex III 5(b) creditworthiness or 5(c) life and health insurance assessment.',
        );
      } else {
        e.statusNotes.push(
          'R5 answered, but FRIA is not applicable because Art. 27 requires a deployer of an eligible Annex III high-risk AI system and excludes Annex III point 2-only cases.',
        );
      }
      return null;
    },
  },
};
