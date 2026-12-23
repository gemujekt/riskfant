/**
 * @file portfolio/customization-profile-draft.js
 * @module portfolio/customization-profile-draft
 *
 * Pure draft helpers for the offline application-individualisation editor.
 * The editor never mutates an imported/stored profile in place. It works on a
 * provenance-free v2 draft, normalises optional values deterministically and
 * emits an importable JSON document that still has to pass the trust-boundary
 * validator before it can be activated.
 */

import {
  CUSTOMIZATION_PROFILE_SCHEMA_VERSION,
  GUIDANCE_OVERRIDE_IDS,
} from '../controls/customization-profile.js';

export const PROJECT_RISK_MODEL_SCHEMA_VERSION = 'riskfant.project-risk-model.v1';
export const EDITABLE_RISK_MODEL_PRESET_IDS = Object.freeze([
  'riskfant-default',
  'iso-3x3',
  'riskfant-additive-0-3',
]);

const MAPPING_KEYS = Object.freeze([
  'owasp',
  'nist',
  'mitre',
  'euAiAct',
  'gdpr',
  'iso',
  'iso27001',
  'iso42001',
  'bsi',
]);

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function localized(value) {
  return {
    de: text(value?.de),
    en: text(value?.en),
  };
}

function localizedHasValue(value) {
  return Boolean(text(value?.de) || text(value?.en));
}

function localizedList(value) {
  if (!Array.isArray(value)) return [];
  return value.map(localized).filter((entry) => entry.de || entry.en);
}

function compareCodeUnits(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function uniqueTextList(value) {
  return [...new Set((Array.isArray(value) ? value : []).map(text).filter(Boolean))].sort(
    compareCodeUnits,
  );
}

function optionalLocalized(target, key, value) {
  if (localizedHasValue(value)) target[key] = localized(value);
}

function normaliseOffering(value) {
  const providerName = text(value?.providerName);
  const offerReference = text(value?.offerReference);
  const productName = localized(value?.productName);
  const note = localized(value?.note);
  if (
    !providerName &&
    !offerReference &&
    !productName.de &&
    !productName.en &&
    !note.de &&
    !note.en
  ) {
    return null;
  }
  const offering = {};
  if (providerName) offering.providerName = providerName;
  if (localizedHasValue(productName)) offering.productName = productName;
  if (offerReference) offering.offerReference = offerReference;
  if (localizedHasValue(note)) offering.note = note;
  return offering;
}

function normaliseMappings(value) {
  const mappings = {};
  for (const key of MAPPING_KEYS) {
    const entries = uniqueTextList(value?.[key]);
    if (entries.length) mappings[key] = entries;
  }
  return Object.keys(mappings).length ? mappings : null;
}

function normaliseControl(control = {}) {
  const normalised = {
    schemaVersion: 'control.v1',
    id: text(control.id),
    title: localized(control.title),
    controlObjective: localized(control.controlObjective),
  };

  optionalLocalized(normalised, 'applicabilityCondition', control.applicabilityCondition);
  const implementationSteps = localizedList(control.implementationSteps);
  if (implementationSteps.length) normalised.implementationSteps = implementationSteps;
  optionalLocalized(normalised, 'testProcedure', control.testProcedure);
  normalised.evidenceType = text(control.evidenceType);
  optionalLocalized(normalised, 'evidenceExample', control.evidenceExample);
  normalised.ownerRole = text(control.ownerRole);

  const frequency = text(control.frequency);
  if (frequency) normalised.frequency = frequency;
  optionalLocalized(normalised, 'residualRiskCriterion', control.residualRiskCriterion);

  if (control.controlStrength === 'preventive' || control.controlStrength === 'detective') {
    normalised.controlStrength = control.controlStrength;
  }
  const maturityLevel = text(control.maturityLevel);
  if (maturityLevel) normalised.maturityLevel = maturityLevel;

  normalised.sourceThreatIds = uniqueTextList(control.sourceThreatIds);
  const mappings = normaliseMappings(control.mappings);
  if (mappings) normalised.mappings = mappings;

  const version = text(control.version);
  if (version) normalised.version = version;
  const offering = normaliseOffering(control.offering);
  if (offering) normalised.offering = offering;
  return normalised;
}

function normaliseGuidanceEntry(value = {}) {
  const textOnly = typeof value.de === 'string' || typeof value.en === 'string';
  const description = localized(textOnly ? value : value.description);
  const examples = localizedList(textOnly ? [] : value.examples);
  const assessmentRules = localizedList(textOnly ? [] : value.assessmentRules);
  const result = { description };
  if (examples.length) result.examples = examples;
  if (assessmentRules.length) result.assessmentRules = assessmentRules;
  return result;
}

/** Create a deliberately incomplete, safe draft for a new profile. */
export function createEmptyCustomizationProfileDraft() {
  return {
    schemaVersion: CUSTOMIZATION_PROFILE_SCHEMA_VERSION,
    profileId: '',
    profileVersion: '1.0.0',
    displayName: localized(),
    publisher: { name: '', reference: '', contact: '' },
    controls: [],
    guidanceOverrides: {},
  };
}

/**
 * Convert a verified import/stored profile into an editable draft. Runtime
 * provenance and review status are system-owned and therefore removed.
 */
export function toEditableCustomizationProfile(profile) {
  const source = profile && typeof profile === 'object' ? clone(profile) : {};
  delete source.provenance;
  source.schemaVersion = CUSTOMIZATION_PROFILE_SCHEMA_VERSION;
  source.controls = (Array.isArray(source.controls) ? source.controls : []).map((control) => {
    const editable = { ...control };
    delete editable.provenance;
    delete editable.reviewStatus;
    return editable;
  });
  const guidance = {};
  for (const id of GUIDANCE_OVERRIDE_IDS) {
    if (source.guidanceOverrides?.[id]) {
      guidance[id] = normaliseGuidanceEntry(source.guidanceOverrides[id]);
    }
  }
  source.guidanceOverrides = guidance;
  return normaliseCustomizationProfileDraft(source);
}

/** Deterministically shape one editor draft as an importable profile. */
export function normaliseCustomizationProfileDraft(draft = {}) {
  const normalised = {
    schemaVersion: CUSTOMIZATION_PROFILE_SCHEMA_VERSION,
    profileId: text(draft.profileId),
    profileVersion: text(draft.profileVersion),
    displayName: localized(draft.displayName),
    publisher: {
      name: text(draft.publisher?.name),
    },
  };

  const publisherReference = text(draft.publisher?.reference);
  const publisherContact = text(draft.publisher?.contact);
  if (publisherReference) normalised.publisher.reference = publisherReference;
  if (publisherContact) normalised.publisher.contact = publisherContact;

  const presetId = text(draft.riskConfiguration?.presetId);
  if (EDITABLE_RISK_MODEL_PRESET_IDS.includes(presetId)) {
    normalised.riskConfiguration = {
      schemaVersion: PROJECT_RISK_MODEL_SCHEMA_VERSION,
      mode: 'preset',
      presetId,
    };
  }

  normalised.controls = (Array.isArray(draft.controls) ? draft.controls : []).map(normaliseControl);

  const guidanceOverrides = {};
  for (const id of GUIDANCE_OVERRIDE_IDS) {
    if (draft.guidanceOverrides?.[id]) {
      guidanceOverrides[id] = normaliseGuidanceEntry(draft.guidanceOverrides[id]);
    }
  }
  if (Object.keys(guidanceOverrides).length) normalised.guidanceOverrides = guidanceOverrides;
  return normalised;
}

/** Pretty, deterministic and newline-terminated JSON for file exchange. */
export function serializeCustomizationProfileDraft(draft) {
  return `${JSON.stringify(normaliseCustomizationProfileDraft(draft), null, 2)}\n`;
}

export function customizationProfileDraftFilename(draft) {
  const profile = normaliseCustomizationProfileDraft(draft);
  const safeId = profile.profileId.replace(/[^a-z0-9.-]+/gi, '-').replace(/^-+|-+$/g, '');
  const safeVersion = profile.profileVersion
    .replace(/[^a-z0-9._-]+/gi, '-')
    .replace(/^-+|-+$/g, '');
  return `${safeId || 'individualisation-profile'}-${safeVersion || 'draft'}.json`;
}
