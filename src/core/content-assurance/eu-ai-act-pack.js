/**
 * @file core/content-assurance/eu-ai-act-pack.js
 * @module src/core/content-assurance/eu-ai-act-pack
 */

import { rc } from '../../data/eu-ai-act/questions.js';
import { OBLIGATIONS_CATALOG } from '../../data/eu-ai-act/obligations.js';
import {
  AI_ACT_DEADLINE_STATUS,
  AI_ACT_NORM_CALENDAR,
  AI_ACT_NORM_CALENDAR_SOURCES,
} from '../../data/eu-ai-act/norm-calendar.js';
import { AI_ACT_ARTICLE_INFO } from '../../data/eu-ai-act/article-info.js';
import { CONTENT_SOURCES } from '../../data/content-sources.js';
import {
  AI_ACT_LEGAL_INSTRUMENTS,
  AI_ACT_LEGAL_SOURCE_REFS,
  AI_ACT_LEGAL_STATUS_SCHEMA_VERSION,
  AI_ACT_OMNIBUS_OJ_SOURCE_REF,
  AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS,
} from '../../data/eu-ai-act/legal-status.js';
import { CA } from '../../data/eu-ai-act/definitions.js';
import { TRANSLATIONS_DE } from '../../data/eu-ai-act/translations-de.js';
import { EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID } from '../../data/eu-ai-act/requirement-translations-de.js';
import {
  getEuAiActLocalizedObligation,
  getEuAiActLocalizedQuestion,
} from '../../data/eu-ai-act/locale-apply.js';
import {
  FRIA_DPIA_GAP_STATUSES,
  FRIA_DPIA_LINK_SCHEMA_VERSION,
  FRIA_ELIGIBLE_ANNEX_III_AREAS,
  FRIA_FIELDS,
  FRIA_OBLIGATION_ID,
  FRIA_TRIGGER_VALUES,
  normalizeFriaDpiaLink,
  resolveFriaApplicability,
} from '../../data/eu-ai-act/fria.js';
import {
  AI_ACT_LEGAL_LAYERS,
  PRODUCT_LAW_CONTEXT_SCHEMA_VERSION,
  PRODUCT_LAW_IDS,
  createProductLawContext,
  productLawContextFromSlice,
  resolveClassificationContext,
  resolveProductLawSection,
} from '../../data/eu-ai-act/classification-context.js';
import {
  createClassificationState,
  finalizeClassification,
  getFineTierLabel,
  getObligationFineTier,
  getObligationPriority,
  getPriorityOrder,
} from '@riskfant/domain-core/eu-ai-act';
import { createContentPack, createGate, stripHtml, uniqueValues } from './contract.js';
import { EU_AI_ACT_CONTENT_PACK_VERSION } from '../../data/regulatory-content-pack-versions.js';

export { EU_AI_ACT_CONTENT_PACK_VERSION } from '../../data/regulatory-content-pack-versions.js';

const EU_AI_ACT_SOURCE_REF = 'eu-ai-act-2024-1689';
const CONTEXTUAL_DEADLINE_KEYS = new Set([
  'highRiskContextual',
  'transparencyMarkingContextual',
  'prohibitedPracticesContextual',
]);
const NOT_YET_FINAL_DEADLINE_STATUSES = new Set([
  'politicalAgreementPendingFormalAdoption',
  'formallyAdoptedPendingOJPublication',
]);

export const EU_AI_ACT_REGULATORY_CONTENT_IDENTITY_VERSION =
  'eu-ai-act-regulatory-content-identity/v2';

function requirementEvidenceMetadata(requirement) {
  const evidence = requirement?.evidence;
  if (!evidence || typeof evidence !== 'object' || Array.isArray(evidence)) return null;
  return {
    key: String(evidence.key || '').trim(),
    label: String(evidence.label || '').trim(),
    placeholder: String(evidence.placeholder || '').trim(),
  };
}

function obligationRequirements(obligation) {
  return [
    ...(obligation.requirements || []).map((requirement) => ({
      ...requirement,
      sectionTitle: '',
      sectionArticle: '',
    })),
    ...(obligation.sections || []).flatMap((section) =>
      (section.requirements || []).map((requirement) => ({
        ...requirement,
        sectionTitle: section.title || '',
        sectionArticle: section.article || '',
      })),
    ),
  ];
}

function canonicalEnglishObligation(obligation) {
  const id = String(obligation?.id || '').trim();
  const localized = id ? getEuAiActLocalizedObligation(id, 'en') : null;
  if (!localized) return obligation;
  return {
    ...obligation,
    title: localized.title || obligation.title,
    summary: localized.summary || obligation.summary,
    requirements: (obligation.requirements || []).map((requirement, index) => ({
      ...requirement,
      text: localized.requirements?.[index] || requirement.text,
    })),
    sections: (obligation.sections || []).map((section, sectionIndex) => ({
      ...section,
      title: localized.sections?.[sectionIndex]?.title || section.title,
      requirements: (section.requirements || []).map((requirement, requirementIndex) => ({
        ...requirement,
        text:
          localized.sections?.[sectionIndex]?.requirements?.[requirementIndex] || requirement.text,
      })),
    })),
  };
}

function finalizedRuleFixture(id, patch = {}) {
  const initial = createClassificationState();
  const state = {
    ...initial,
    ...patch,
    answers: { ...(initial.answers || {}), ...(patch.answers || {}) },
    obligations: new Set(patch.obligations || []),
    statusNotes: [...(patch.statusNotes || [])],
    highRiskBasis: [...(patch.highRiskBasis || [])],
    art25ProviderHandoverCandidates: [...(patch.art25ProviderHandoverCandidates || [])],
    prohibitedPractices: [...(patch.prohibitedPractices || [])],
    transparencyFunctions: [...(patch.transparencyFunctions || [])],
    exclusions: [...(patch.exclusions || [])],
    annexISectionA: [...(patch.annexISectionA || [])],
    annexISectionB: [...(patch.annexISectionB || [])],
    annexIII: [...(patch.annexIII || [])],
  };
  const result = finalizeClassification(state);
  return {
    id,
    riskClass: result.aiActRiskClass,
    result: result.result,
    highRisk: result.highRisk === true,
    prohibited: result.prohibited === true,
    becomeProvider: result.becomeProvider === true,
    obligations: [...(result.obligations || [])].sort(),
    highRiskBasis: [...(result.highRiskBasis || [])],
    statusNotes: [...(result.statusNotes || [])],
  };
}

function domainCoreRuleIdentity() {
  const obligationIds = Object.keys(OBLIGATIONS_CATALOG).sort();
  return {
    priorityOrder: ['critical', 'high', 'medium', 'low', 'unknown'].map((priority) => ({
      priority,
      order: getPriorityOrder(priority),
    })),
    fineTierLabels: ['tier1', 'tier2', 'tier3', 'unknown'].map((tier) => ({
      tier,
      label: getFineTierLabel(tier),
    })),
    obligations: obligationIds.map((id) => {
      const obligation = canonicalEnglishObligation(OBLIGATIONS_CATALOG[id]);
      return {
        id,
        priority: getObligationPriority(id),
        fineTier: getObligationFineTier(id),
        legalLayer: obligation.legalLayer || 'current-law',
        bindingLevel: obligation.bindingLevel || '',
        activation: obligation.futureLayer?.activation || '',
        provisionApplicableFrom: obligation.provisionApplicableFrom || null,
        supersededOnAmendmentEntryIntoForce:
          obligation.supersededOnAmendmentEntryIntoForce === true,
        requirements: obligationRequirements(obligation).map((requirement) => ({
          controlId: requirement.controlId || '',
          text: requirement.text || '',
          article: requirement.article || requirement.sectionArticle || obligation.article || '',
          sectionTitle: requirement.sectionTitle || '',
          evidence: requirementEvidenceMetadata(requirement),
          legalLayer: requirement.legalLayer || obligation.legalLayer || 'current-law',
          bindingLevel: requirement.bindingLevel || obligation.bindingLevel || '',
          controlType: requirement.controlType || '',
          activation: requirement.activation || obligation.futureLayer?.activation || '',
          provisionApplicableFrom:
            requirement.provisionApplicableFrom || obligation.provisionApplicableFrom || null,
          supersededOnAmendmentEntryIntoForce:
            requirement.supersededOnAmendmentEntryIntoForce === true ||
            obligation.supersededOnAmendmentEntryIntoForce === true,
        })),
      };
    }),
    finalizationFixtures: [
      finalizedRuleFixture('out-of-scope-precedence', {
        result: 'outOfScope',
        highRisk: true,
        prohibited: true,
        obligations: ['providerHighRisk', 'prohibited'],
      }),
      finalizedRuleFixture('authorised-representative-precedence', {
        answers: { E1: 'authorisedRepresentative' },
        highRisk: true,
        prohibited: true,
        obligations: ['authorisedRepresentative'],
      }),
      finalizedRuleFixture('prohibited-practice-precedence', {
        answers: { E1: 'provider' },
        highRisk: true,
        prohibited: true,
        obligations: ['aiLiteracy', 'providerHighRisk'],
      }),
      finalizedRuleFixture('provider-high-risk', {
        answers: { E1: 'provider' },
        highRisk: true,
      }),
      finalizedRuleFixture('deployer-high-risk', {
        answers: { E1: 'deployer' },
        highRisk: true,
      }),
      finalizedRuleFixture('article-25-provider-handover', {
        answers: { E1: 'deployer' },
        highRisk: true,
        art25ProviderHandoverCandidates: ['substantialModification'],
      }),
      finalizedRuleFixture('annex-i-section-b-limiter', {
        answers: { E1: 'provider' },
        highRisk: true,
        annexISectionBLimited: true,
        annexISectionB: ['civilAviation'],
      }),
      finalizedRuleFixture('transparency-limited-risk', {
        answers: { E1: 'provider' },
        transparencyFunctions: ['naturalPersons'],
      }),
      finalizedRuleFixture('manufacturer-only', {
        answers: { E1: 'productManufacturer' },
        obligations: ['productManufacturer'],
      }),
      finalizedRuleFixture('open-source-exclusion', {
        answers: { E1: 'provider' },
        exclusions: ['openSource'],
      }),
    ],
  };
}

function classificationContextIdentity() {
  const lawIds = Object.values(PRODUCT_LAW_IDS).sort();
  const selectedLawIds = [PRODUCT_LAW_IDS.machinery, PRODUCT_LAW_IDS.civilAviation];
  return {
    schemaVersion: PRODUCT_LAW_CONTEXT_SCHEMA_VERSION,
    legalLayers: AI_ACT_LEGAL_LAYERS,
    productLawIds: PRODUCT_LAW_IDS,
    sectionResolution: Object.values(AI_ACT_LEGAL_LAYERS).flatMap((legalLayer) =>
      lawIds.map((productLawId) => ({
        legalLayer,
        productLawId,
        section: resolveProductLawSection(productLawId, legalLayer),
      })),
    ),
    canonicalFixtures: Object.values(AI_ACT_LEGAL_LAYERS).map((legalLayer) =>
      createProductLawContext({ legalLayer, selectedLawIds }),
    ),
    answerDerivedFixture: productLawContextFromSlice({
      answers: {
        E1: 'provider',
        HR1: ['civilAviation'],
        HR2: ['machinery'],
        HR4: ['education'],
        HR6: ['medicalDevices'],
      },
    }),
    resolvedSliceFixture: resolveClassificationContext({
      answers: {
        E1: 'deployer',
        HR2: ['machinery'],
        HR4: ['essentialCredit'],
      },
      highRisk: true,
    }),
  };
}

function friaRegulatoryIdentity() {
  const base = { answers: { E1: 'deployer' }, highRisk: true, prohibited: false };
  return {
    obligationId: FRIA_OBLIGATION_ID,
    dpiaLinkSchemaVersion: FRIA_DPIA_LINK_SCHEMA_VERSION,
    gapStatuses: FRIA_DPIA_GAP_STATUSES,
    fields: FRIA_FIELDS,
    triggerValues: FRIA_TRIGGER_VALUES,
    eligibleAnnexIIIAreas: FRIA_ELIGIBLE_ANNEX_III_AREAS,
    applicabilityFixtures: [
      {
        id: 'credit-objective-trigger',
        result: resolveFriaApplicability({ ...base, annexIII: ['essentialCredit'] }),
      },
      {
        id: 'insurance-objective-trigger',
        result: resolveFriaApplicability({ ...base, annexIII: ['essentialInsurance'] }),
      },
      {
        id: 'public-body-pending',
        result: resolveFriaApplicability({ ...base, annexIII: ['education'] }),
      },
      {
        id: 'public-body-declared',
        result: resolveFriaApplicability({
          ...base,
          answers: { E1: 'deployer', R5: ['publicBodyOrService'] },
          annexIII: ['education'],
        }),
      },
      {
        id: 'provider-negative-gate',
        result: resolveFriaApplicability({
          ...base,
          answers: { E1: 'provider' },
          annexIII: ['essentialCredit'],
        }),
      },
    ],
    dpiaNormalizationFixtures: [
      {
        id: 'duplicate-dangling-date-uri-fail-closed',
        result: normalizeFriaDpiaLink({
          dataProtectionImpactAssessment: {
            uri: 'javascript:alert(1)',
            lastReviewedAt: '19.07.2026',
            sectionReferences: [
              {
                id: 'section-1',
                title: 'Canonical section',
                uri: 'https://example.invalid/dpia#section-1',
                lastReviewedAt: '2026-07-19',
              },
              { id: 'section-1', title: 'Duplicate section' },
            ],
            gapMappings: [
              {
                friaFieldId: 'harms',
                status: 'covered',
                sectionReferenceIds: ['missing-section'],
                dueDate: '2026-02-30',
              },
            ],
          },
        }),
      },
    ],
  };
}

function legalStatusRegulatoryIdentity() {
  const sourceRefs = [...new Set([...AI_ACT_LEGAL_SOURCE_REFS, AI_ACT_OMNIBUS_OJ_SOURCE_REF])];
  return {
    schemaVersion: AI_ACT_LEGAL_STATUS_SCHEMA_VERSION,
    officialJournalSourceRef: AI_ACT_OMNIBUS_OJ_SOURCE_REF,
    primarySourceMaxAgeDays: AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS,
    legalSourceRefs: [...AI_ACT_LEGAL_SOURCE_REFS],
    instruments: AI_ACT_LEGAL_INSTRUMENTS,
    trustedSourceProjection: sourceRefs.map((id) => {
      const source = CONTENT_SOURCES[id] || {};
      return {
        id,
        configured: Boolean(CONTENT_SOURCES[id]),
        authority: source.authority || '',
        title: source.title || '',
        version: source.version || '',
        publicationDate: source.publicationDate || '',
        url: source.url || '',
        artifactUrl: source.artifactUrl || '',
        sha256: source.sha256 || '',
        artifacts: Array.isArray(source.artifacts)
          ? source.artifacts.map((artifact) => ({ ...artifact }))
          : [],
        evidence: Array.isArray(source.evidence) ? [...source.evidence] : [],
        sourceClass: source.sourceClass || '',
        sourceStatus: source.sourceStatus || '',
        releaseUse: source.releaseUse || '',
        bindingLevel: source.bindingLevel || '',
        procedure: source.procedure || '',
        ojPublicationDate: source.ojPublicationDate ?? null,
        ojPublicationVerified: source.ojPublicationVerified === true,
        entryIntoForce: source.entryIntoForce ?? null,
        applicableFrom: source.applicableFrom ?? null,
        activationMode: source.activationMode || '',
        verifiedAt: source.verifiedAt || '',
        initialSignatoryListDeadline: source.initialSignatoryListDeadline ?? null,
        signingRemainsOpenAfterDeadline: source.signingRemainsOpenAfterDeadline === true,
        consultationEndDate: source.consultationEndDate ?? null,
        reviewBy: source.reviewBy ?? null,
        retiredAt: source.retiredAt ?? null,
        supersededBy: source.supersededBy ?? null,
        supersededVersions: Array.isArray(source.supersededVersions)
          ? source.supersededVersions.map((entry) => ({ ...entry }))
          : [],
        maxAgeDays: source.maxAgeDays ?? null,
        codeSections: Array.isArray(source.codeSections) ? [...source.codeSections] : [],
      };
    }),
  };
}

/** Complete legal/semantic identity covered by the EU AI Act approval hash. */
export function buildEuAiActRegulatoryContentIdentity() {
  return {
    schemaVersion: EU_AI_ACT_REGULATORY_CONTENT_IDENTITY_VERSION,
    definitions: CA,
    translationsDe: TRANSLATIONS_DE,
    requirementTranslationsDeByControlId: EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID,
    fria: friaRegulatoryIdentity(),
    classificationContext: classificationContextIdentity(),
    domainCore: domainCoreRuleIdentity(),
    legalStatus: legalStatusRegulatoryIdentity(),
  };
}

function splitLegalRefs(value) {
  return uniqueValues(
    String(value || '')
      .split(/\s*,\s*(?=(?:Art\.|Annex\b|Recital\b))/i)
      .map((part) => part.trim())
      .filter(Boolean),
  );
}

function sourceRefsForLegalRefs(refs, context = {}) {
  const legalRefsJoined = refs.join(' ');
  const joined = [
    ...refs,
    context.bindingLevel || '',
    context.text || '',
    context.summary || '',
    context.title || '',
    context.subtitle || '',
    stripHtml(context.hint || ''),
  ].join(' ');
  const out = [EU_AI_ACT_SOURCE_REF];
  const amendingLaw = /binding-amending-law|Regulation \(EU\) 2026\/1744|Digital Omnibus/i.test(
    joined,
  );
  const finalTransparencyCode =
    /EU Code of Practice on marking and labelling|Transparency Code Section/i.test(joined);
  if (amendingLaw) out.push('eu-ai-act-digital-omnibus-oj');
  if (finalTransparencyCode) {
    out.push(
      'ec-ai-act-transparency-code-2026',
      'ec-ai-act-transparency-code-signing-faq-2026',
      'ec-ai-act-transparency-code-opinion-2026',
      'ai-board-transparency-code-assessment-2026',
    );
  }
  if (/EU transparency icon/i.test(joined)) {
    out.push('ec-ai-act-transparency-eu-icons-2026');
  }
  if (/Art\.\s*3\(1\)|AI system/i.test(joined)) out.push('ec-ai-system-definition-guidelines-2025');
  // Attribute article-specific guidance from the cited legal references, not
  // incidental prose (for example, "where not prohibited" in an Art. 50
  // option or "prohibited behaviour" in an Annex III description).
  if (/Art\.\s*5(?!\d)/i.test(legalRefsJoined))
    out.push('ec-ai-act-prohibited-practices-guidelines-2025');
  if (/AI literacy|Art\.\s*4(?!\d)/i.test(joined)) out.push('ec-ai-act-ai-literacy-faq-2025');
  if (/GPAI|Art\.\s*53|Art\.\s*55|Art\.\s*56/i.test(joined))
    out.push('ec-ai-act-gpai-guidelines-2025');
  if (/GPAI Code|codes? of practice|Art\.\s*55|Art\.\s*56/i.test(joined)) {
    out.push(
      'ec-ai-act-gpai-code-2025',
      'ec-ai-act-gpai-code-adequacy-2025',
      'ec-ai-act-gpai-code-faq-2026',
    );
  }
  if (/training[- ]content summary|Art\.\s*53/i.test(joined))
    out.push('ec-ai-act-gpai-training-summary-template-2025');
  if (/Art\.\s*50/i.test(legalRefsJoined)) {
    out.push('ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026');
  }
  if (/Art\.\s*6(?!\d)/i.test(legalRefsJoined)) {
    out.push(
      'ec-ai-act-high-risk-draft-guidelines-2026',
      'ec-ai-act-article-112-review-report-2026',
    );
  }
  if (/NCII|CSAM|non-consensual intimate|child sexual abuse/i.test(joined)) {
    out.push('ec-ai-act-article-112-review-report-2026');
  }
  return uniqueValues(out);
}

function questionItems() {
  return Object.values(rc).flatMap((question) => {
    const canonicalQuestion = getEuAiActLocalizedQuestion(question.id, 'en') || question;
    const optionLegalRefs = (canonicalQuestion.options || []).flatMap((option) =>
      splitLegalRefs(option.articleRef),
    );
    const legalRefs = uniqueValues([
      ...splitLegalRefs(canonicalQuestion.articleRef),
      ...optionLegalRefs,
    ]);
    const sourceRefs = sourceRefsForLegalRefs(legalRefs, canonicalQuestion);
    const base = {
      id: `eu-ai-act.question.${question.id}`,
      type: 'question',
      moduleId: 'eu-ai-act',
      frameworkTrack: 'eu-ai-act',
      bindingLevel: canonicalQuestion.bindingLevel || '',
      title: canonicalQuestion.title,
      text: [canonicalQuestion.subtitle, stripHtml(canonicalQuestion.hint)]
        .filter(Boolean)
        .join(' '),
      value: canonicalQuestion.title,
      legalRefs,
      affectedIds: [question.id],
      runtimeRef: `eu-ai-act.questions.${question.id}.getNext`,
      sourceRefs,
      reviewStatus: 'needs-legal-review',
    };
    const options = (canonicalQuestion.options || []).map((option) => {
      const optionRefs = splitLegalRefs(option.articleRef);
      return {
        id: `eu-ai-act.question.${question.id}.option.${option.value}`,
        type: 'option',
        moduleId: 'eu-ai-act',
        frameworkTrack: 'eu-ai-act',
        bindingLevel: option.bindingLevel || canonicalQuestion.bindingLevel || '',
        title: option.label,
        text: option.description,
        value: `${option.value}: ${option.label}`,
        legalRefs: optionRefs,
        affectedIds: [question.id, option.value],
        runtimeRef: `eu-ai-act.questions.${question.id}.options.${option.value}`,
        sourceRefs: sourceRefsForLegalRefs(optionRefs.length ? optionRefs : legalRefs, {
          bindingLevel: option.bindingLevel || canonicalQuestion.bindingLevel,
          text: option.description,
          title: option.label,
        }),
        reviewStatus: option.articleRef ? 'needs-legal-review' : 'scope-option-no-article-ref',
      };
    });
    return [base, ...options];
  });
}

function obligationRequirementItems(obligation) {
  const requirements = obligationRequirements(obligation);
  return requirements.map((requirement) => {
    const legalRefs = splitLegalRefs(
      requirement.article || requirement.sectionArticle || obligation.article,
    );
    return {
      id: `eu-ai-act.obligation.${obligation.id}.control.${requirement.controlId}`,
      type: 'obligation-requirement',
      moduleId: 'eu-ai-act',
      frameworkTrack: 'eu-ai-act',
      bindingLevel: requirement.bindingLevel || obligation.bindingLevel || '',
      title: requirement.sectionTitle || obligation.title,
      text: requirement.text,
      value: requirement.text,
      legalRefs,
      affectedIds: [obligation.id, requirement.controlId],
      runtimeRef: `eu-ai-act.obligations.${obligation.id}.controls.${requirement.controlId}`,
      sourceRefs: sourceRefsForLegalRefs(legalRefs, {
        bindingLevel: requirement.bindingLevel || obligation.bindingLevel,
        text: requirement.text,
        title: requirement.sectionTitle || obligation.title,
      }),
      reviewStatus: 'needs-legal-review',
      evidence: requirementEvidenceMetadata(requirement),
    };
  });
}

function obligationItems() {
  return Object.values(OBLIGATIONS_CATALOG).flatMap((rawObligation) => {
    const obligation = canonicalEnglishObligation(rawObligation);
    const legalRefs = splitLegalRefs(obligation.article);
    return [
      {
        id: `eu-ai-act.obligation.${obligation.id}`,
        type: 'obligation',
        moduleId: 'eu-ai-act',
        frameworkTrack: 'eu-ai-act',
        bindingLevel: obligation.bindingLevel || '',
        title: obligation.title,
        text: obligation.summary,
        value: obligation.article,
        legalRefs,
        affectedIds: [obligation.id],
        runtimeRef: `eu-ai-act.obligations.${obligation.id}`,
        sourceRefs: sourceRefsForLegalRefs(legalRefs, obligation),
        reviewStatus: obligation.deadlineInfo?.review ? 'requires-legal-review' : 'needs-legal-review',
      },
      ...obligationRequirementItems(obligation),
    ];
  });
}

function deadlineItems() {
  return Object.entries(AI_ACT_NORM_CALENDAR).map(([id, deadline]) => ({
    id: `eu-ai-act.deadline.${id}`,
    type: 'deadline',
    moduleId: 'eu-ai-act',
    frameworkTrack: 'eu-ai-act',
    bindingLevel: deadline.bindingLevel || '',
    title: deadline.labelEn || deadline.labelDe || id,
    text: [deadline.basis, deadline.review?.reason].filter(Boolean).join(' '),
    value: `${deadline.date || 'classification-required'}; ${deadline.status}`,
    legalRefs: splitLegalRefs(deadline.basis),
    affectedIds: [id, ...(deadline.scope || [])],
    runtimeRef: `eu-ai-act.norm-calendar.${id}`,
    sourceRefs: deadline.sourceRefs || [EU_AI_ACT_SOURCE_REF],
    reviewStatus:
      deadline.status === 'politicalAgreementPendingFormalAdoption'
        ? 'pending-formal-adoption-review'
        : deadline.reviewStatus || 'needs-legal-review',
  }));
}

function articleInfoItems() {
  return Object.entries(AI_ACT_ARTICLE_INFO).map(([id, info]) => ({
    id: `eu-ai-act.article-info.${id}`,
    type: 'articleInfo',
    moduleId: 'eu-ai-act',
    frameworkTrack: 'eu-ai-act',
    title: info.title || id,
    text: info.text || '',
    value: info.title || id,
    legalRefs: splitLegalRefs(id),
    affectedIds: [id],
    runtimeRef: `eu-ai-act.article-info.${id}`,
    sourceRefs: sourceRefsForLegalRefs(splitLegalRefs(id)),
    reviewStatus: 'needs-legal-review',
  }));
}

export function buildEuAiActContentPack() {
  const questions = Object.values(rc);
  const obligations = Object.values(OBLIGATIONS_CATALOG);
  const deadlines = Object.entries(AI_ACT_NORM_CALENDAR);
  const items = [
    ...questionItems(),
    ...obligationItems(),
    ...deadlineItems(),
    ...articleInfoItems(),
  ];
  const missingDeadlineSources = deadlines.flatMap(([id, deadline]) =>
    (deadline.sourceRefs || [])
      .filter((ref) => !AI_ACT_NORM_CALENDAR_SOURCES[ref])
      .map((ref) => `${id}:${ref}`),
  );
  const missingDeadlineKeys = obligations
    .filter(
      (obligation) =>
        obligation.deadlineKey &&
        !AI_ACT_NORM_CALENDAR[obligation.deadlineKey] &&
        !CONTEXTUAL_DEADLINE_KEYS.has(obligation.deadlineKey),
    )
    .map((obligation) => `${obligation.id}:${obligation.deadlineKey}`);
  const politicalAsFinal = deadlines
    .filter(
      ([, deadline]) =>
        NOT_YET_FINAL_DEADLINE_STATUSES.has(deadline.status) &&
        !/pending|review/i.test(deadline.reviewStatus || ''),
    )
    .map(([id]) => id);
  const unknownDeadlineStatuses = deadlines
    .filter(([, deadline]) => !AI_ACT_DEADLINE_STATUS[deadline.status])
    .map(([id, deadline]) => `${id}:${deadline.status}`);
  const incompleteEvidenceMetadata = obligations.flatMap((obligation) =>
    obligationRequirements(obligation).flatMap((requirement, index) => {
      const evidence = requirementEvidenceMetadata(requirement);
      return evidence && (!evidence.key || !evidence.label || !evidence.placeholder)
        ? [`${obligation.id}:${index + 1}`]
        : [];
    }),
  );
  const amendingLawSourceFailures = items
    .filter((item) => item.bindingLevel === 'binding-amending-law')
    .filter((item) => !item.sourceRefs.includes('eu-ai-act-digital-omnibus-oj'))
    .map((item) => item.id);
  const transparencyCodeSourceFailures = items
    .filter((item) =>
      /EU Code of Practice on marking and labelling|Transparency Code Section/i.test(
        `${item.text || ''} ${item.value || ''} ${(item.legalRefs || []).join(' ')}`,
      ),
    )
    .filter(
      (item) =>
        ![
          'ec-ai-act-transparency-code-2026',
          'ec-ai-act-transparency-code-signing-faq-2026',
          'ec-ai-act-transparency-code-opinion-2026',
          'ai-board-transparency-code-assessment-2026',
        ].every((sourceRef) => item.sourceRefs.includes(sourceRef)),
    )
    .map((item) => item.id);
  const article50FinalGuidanceSourceFailures = items
    .filter((item) => item.legalRefs.some((ref) => /Art\.\s*50/i.test(ref)))
    .filter(
      (item) =>
        !['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026'].every((sourceRef) =>
          item.sourceRefs.includes(sourceRef),
        ) || item.sourceRefs.includes('ec-ai-act-art50-draft-guidelines-2026'),
    )
    .map((item) => item.id);
  const staticFinalGuidanceSourceFailures = [
    'ec-ai-system-definition-guidelines-2025',
    'ec-ai-act-prohibited-practices-guidelines-2025',
    'ec-ai-act-gpai-guidelines-2025',
    'ec-ai-act-gpai-training-summary-template-2025',
    'ec-ai-act-art50-guidelines-2026',
    'ec-ai-act-transparency-code-2026',
    'ec-ai-act-transparency-code-opinion-2026',
    'ai-board-transparency-code-assessment-2026',
    'ec-ai-act-article-112-review-report-2026',
  ].flatMap((sourceRef) => {
    const source = CONTENT_SOURCES[sourceRef];
    if (!source) return [`${sourceRef}:missing`];
    const failures = [];
    if (!/^[0-9a-f]{64}$/.test(source.sha256 || '')) failures.push(`${sourceRef}:sha256`);
    if (
      !/^https:\/\/ec\.europa\.eu\/newsroom\/dae\/redirection\/document\/\d+$/i.test(
        source.artifactUrl || '',
      )
    ) {
      failures.push(`${sourceRef}:artifact-url`);
    }
    if (!/^(?:final|current)-(?:official-|voluntary-)/.test(source.sourceStatus || '')) {
      failures.push(`${sourceRef}:source-status`);
    }
    if (
      source.retiredAt ||
      source.releaseUse === 'historical-context-only' ||
      source.releaseUse === 'review-only-context'
    ) {
      failures.push(`${sourceRef}:retired-or-review-only`);
    }
    return failures;
  });
  const gpaiCodeSourceFailures = items
    .filter((item) => item.sourceRefs.includes('ec-ai-act-gpai-code-2025'))
    .filter(
      (item) =>
        !['ec-ai-act-gpai-code-adequacy-2025', 'ec-ai-act-gpai-code-faq-2026'].every((sourceRef) =>
          item.sourceRefs.includes(sourceRef),
        ),
    )
    .map((item) => item.id);
  const gpaiCodeArtifacts = CONTENT_SOURCES['ec-ai-act-gpai-code-2025']?.artifacts || [];
  const gpaiCodeArtifactFailures = [
    ...(gpaiCodeArtifacts.map((artifact) => artifact.id).join(',') ===
    'copyright,safety-security,transparency'
      ? []
      : ['ec-ai-act-gpai-code-2025:artifact-order']),
    ...gpaiCodeArtifacts.flatMap((artifact) => [
      ...(/^[0-9a-f]{64}$/.test(artifact.sha256 || '')
        ? []
        : [`ec-ai-act-gpai-code-2025:${artifact.id}:sha256`]),
      ...(/^https:\/\/ec\.europa\.eu\/newsroom\/dae\/redirection\/document\/\d+$/i.test(
        artifact.artifactUrl || '',
      )
        ? []
        : [`ec-ai-act-gpai-code-2025:${artifact.id}:artifact-url`]),
    ]),
  ];
  const controlIds = obligations.flatMap((obligation) =>
    obligationRequirements(obligation).map((requirement) => requirement.controlId || ''),
  );
  const controlIdentityFailures = [
    ...controlIds.filter((controlId) => !controlId).map((_, index) => `missing:${index}`),
    ...controlIds.filter((controlId, index) => controlIds.indexOf(controlId) !== index),
  ];
  const translatedControlIds = Object.keys(EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID);
  const translationIdentityFailures = [
    ...controlIds
      .filter((controlId) => !EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID[controlId])
      .map((controlId) => `missing:${controlId}`),
    ...translatedControlIds
      .filter((controlId) => !controlIds.includes(controlId))
      .map((controlId) => `extra:${controlId}`),
  ];

  return createContentPack({
    packId: 'eu-ai-act',
    moduleId: 'eu-ai-act',
    label: 'EU AI Act',
    packVersion: EU_AI_ACT_CONTENT_PACK_VERSION,
    updatedAt: '2026-07-23',
    sourceRegistryVersion: EU_AI_ACT_CONTENT_PACK_VERSION,
    items,
    gates: [
      createGate(
        'eu-ai-act.deadline-source-contract',
        'EU AI Act norm-calendar sourceRefs resolve to the norm-calendar source registry.',
        missingDeadlineSources,
      ),
      createGate(
        'eu-ai-act.obligation-deadline-contract',
        'Every EU AI Act obligation deadlineKey resolves to the norm calendar.',
        missingDeadlineKeys,
      ),
      createGate(
        'eu-ai-act.political-status-guard',
        'Political-agreement deadlines must remain review-marked and must not be represented as final law.',
        politicalAsFinal,
      ),
      createGate(
        'eu-ai-act.deadline-status-contract',
        'Every EU AI Act deadline status uses the approved status vocabulary.',
        unknownDeadlineStatuses,
      ),
      createGate(
        'eu-ai-act.requirement-evidence-metadata-contract',
        'Every configured requirement evidence field has a stable key, label and placeholder.',
        incompleteEvidenceMetadata,
      ),
      createGate(
        'eu-ai-act.amending-law-source-contract',
        'Every binding amending-law statement cites Regulation (EU) 2026/1744 in the Official Journal.',
        amendingLawSourceFailures,
      ),
      createGate(
        'eu-ai-act.transparency-code-source-contract',
        'Every final transparency-code control cites the Code, signing FAQ, Commission opinion and AI Board assessment.',
        transparencyCodeSourceFailures,
      ),
      createGate(
        'eu-ai-act.article-50-final-guidance-source-contract',
        'Every Article 50 item cites the final Commission guidelines and accompanying FAQ, never the superseded draft.',
        article50FinalGuidanceSourceFailures,
      ),
      createGate(
        'eu-ai-act.static-final-guidance-integrity-contract',
        'Every static final Commission guidance artifact is current, active, official and byte-integrity pinned.',
        staticFinalGuidanceSourceFailures,
      ),
      createGate(
        'eu-ai-act.gpai-code-source-contract',
        'Every GPAI Code item cites the official adequacy assessment and supplementary FAQ.',
        gpaiCodeSourceFailures,
      ),
      createGate(
        'eu-ai-act.gpai-code-artifact-integrity-contract',
        'The final GPAI Code chapters remain byte-integrity pinned in stable order.',
        gpaiCodeArtifactFailures,
      ),
      createGate(
        'eu-ai-act.control-identity-contract',
        'Every requirement has one immutable and globally unique controlId.',
        controlIdentityFailures,
      ),
      createGate(
        'eu-ai-act.control-translation-contract',
        'The authoritative German requirement map has exact controlId parity with the catalog.',
        translationIdentityFailures,
      ),
    ],
    counts: {
      questions: questions.length,
      options: questions.reduce((sum, question) => sum + (question.options || []).length, 0),
      obligations: obligations.length,
      deadlines: deadlines.length,
      articleInfo: Object.keys(AI_ACT_ARTICLE_INFO).length,
      definitions: Object.keys(CA).length,
      translationsDe: Object.keys(TRANSLATIONS_DE).length,
      requirementTranslationsDe: translatedControlIds.length,
      friaFields: FRIA_FIELDS.length,
    },
    regulatoryContentIdentity: buildEuAiActRegulatoryContentIdentity(),
    review: {
      status: 'external-approval-required',
      approvalRef: '',
    },
  });
}
