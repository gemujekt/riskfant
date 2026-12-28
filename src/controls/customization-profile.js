/**
 * @file src/controls/customization-profile.js
 * @module controls/customization-profile
 *
 * Trust-boundary validator for additive, offline consultant customization.
 * The profile contains canonical `control.v1` entities plus an allowlisted set
 * of risk-help overrides and may select one shipped, reviewed
 * project-risk-model preset. It never replaces the shipped control catalogue,
 * performs no network access and accepts imported copy as plain text only.
 */

import { getCatalog } from '../data/threats/index.js';
import { riskModelIdForProfile } from '../data/risk-model/runtime-presets.js';
import { canonicalHash, canonicalHashSync } from '../export/integrity.js';
import {
  MAX_CUSTOMIZATION_CONTROL_ID_LENGTH,
  isValidCustomizationProfileId,
  isValidCustomizationControlId,
} from './customization-identifiers.js';
export { isValidCustomizationProfileId, isValidCustomizationControlId };

export const CUSTOMIZATION_PROFILE_SCHEMA_VERSION = 'riskfant.customization-profile.v1';
export const CUSTOM_CONTROL_SCHEMA_VERSION = 'control.v1';

export const GUIDANCE_OVERRIDE_IDS = Object.freeze([
  'risk.likelihood',
  'risk.impact',
  'risk.exploitability',
  'risk.protectionNeed',
  'risk.inherent',
  'risk.residual',
]);

export const CUSTOMIZATION_PROFILE_LIMITS = Object.freeze({
  maxBytes: 2 * 1024 * 1024,
  // Portfolio project imports cap every single snapshot value at 512 KiB.
  // The enriched profile (including provenance) must therefore fit this cap.
  maxStoredBytes: 512 * 1024,
  maxControls: 500,
  maxControlIdLength: MAX_CUSTOMIZATION_CONTROL_ID_LENGTH,
  maxProfileIdLength: 100,
  maxShortTextLength: 240,
  maxLocalizedTextLength: 4000,
  maxImplementationSteps: 64,
  maxThreatLinksPerControl: 64,
  maxMappingValues: 64,
  maxGuidanceListItems: 12,
});

const PROFILE_KEYS = new Set([
  'schemaVersion',
  'profileId',
  'profileVersion',
  'displayName',
  'publisher',
  'controls',
  'guidanceOverrides',
  'riskConfiguration',
  'provenance',
]);
const PUBLISHER_KEYS = new Set(['name', 'reference', 'contact']);
const STRUCTURED_GUIDANCE_KEYS = new Set(['description', 'examples', 'assessmentRules']);
const RISK_CONFIGURATION_KEYS = new Set(['schemaVersion', 'mode', 'presetId']);
const PROJECT_RISK_MODEL_SCHEMA_VERSION = 'riskfant.project-risk-model.v1';
const PROJECT_RISK_MODEL_PRESET_IDS = new Set(['riskfant-default', 'iso-3x3', 'riskfant-additive-0-3']);
const GUIDANCE_IDS_BY_RISK_MODEL = Object.freeze({
  'riskfant-default': new Set([
    'risk.likelihood',
    'risk.exploitability',
    'risk.protectionNeed',
    'risk.inherent',
    'risk.residual',
  ]),
  'riskfant-additive-0-3': new Set([
    'risk.likelihood',
    'risk.exploitability',
    'risk.protectionNeed',
    'risk.inherent',
    'risk.residual',
  ]),
  'iso-3x3': new Set([
    'risk.likelihood',
    'risk.impact',
    'risk.protectionNeed',
    'risk.inherent',
    'risk.residual',
  ]),
});
const CONTROL_KEYS = new Set([
  'schemaVersion',
  'id',
  'title',
  'controlObjective',
  'applicabilityCondition',
  'implementationSteps',
  'testProcedure',
  'evidenceType',
  'evidenceExample',
  'ownerRole',
  'frequency',
  'residualRiskCriterion',
  'controlStrength',
  'maturityLevel',
  'reviewStatus',
  'sourceThreatIds',
  'mappings',
  'version',
  'provenance',
  'offering',
]);
const REQUIRED_CONTROL_KEYS = [
  'schemaVersion',
  'id',
  'title',
  'controlObjective',
  'evidenceType',
  'ownerRole',
  'sourceThreatIds',
];
const LOCALIZED_CONTROL_KEYS = [
  'title',
  'controlObjective',
  'applicabilityCondition',
  'testProcedure',
  'evidenceExample',
  'residualRiskCriterion',
];
const OFFERING_KEYS = new Set(['providerName', 'productName', 'offerReference', 'note']);
const MAPPING_KEYS = new Set([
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
const PROFILE_PROVENANCE_KEYS = new Set(['source', 'importedAt', 'fingerprint', 'trustStatus']);
const CONTROL_PROVENANCE_KEYS = new Set([
  'derivedFrom',
  'profileId',
  'profileVersion',
  'publisher',
  'importedAt',
  'fingerprint',
  'trustStatus',
]);
const PROFILE_VERSION_RE = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,78}[A-Za-z0-9])?$/;
const THREAT_ID_RE = /^T-[0-9]{3,4}$/;
const FINGERPRINT_RE = /^sha256:[0-9a-f]{64}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/;
const CONTROL_CHARS_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const DEFAULT_FINGERPRINT_TIMEOUT_MS = 15_000;
const DEFAULT_PROFILE_FILE_READ_TIMEOUT_MS = 15_000;

async function canonicalHashWithTimeout(value, configuredTimeout) {
  const requestedTimeout = Number(configuredTimeout);
  const timeoutMs =
    Number.isFinite(requestedTimeout) && requestedTimeout > 0
      ? requestedTimeout
      : DEFAULT_FINGERPRINT_TIMEOUT_MS;
  let timeoutId = null;
  try {
    return await Promise.race([
      canonicalHash(value),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          reject(new Error(`Profile fingerprinting exceeded ${timeoutMs} ms.`));
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timeoutId != null) clearTimeout(timeoutId);
  }
}

/**
 * Date.parse() normalises impossible calendar dates in some runtimes (for
 * example 31 February becomes a March timestamp). Provenance must retain an
 * exact, portable UTC instant, so require a canonical round-trip as well as
 * the deliberately narrow wire format.
 */
function validImportedAt(value) {
  if (typeof value !== 'string' || !ISO_DATE_RE.test(value)) return false;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return false;
  const canonicalInput = value.includes('.') ? value : value.replace(/Z$/, '.000Z');
  return date.toISOString() === canonicalInput;
}

function issue(errors, code, path, message) {
  errors.push({ code, path, message });
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function bytesOf(value) {
  return new TextEncoder().encode(value).byteLength;
}

function isStrictJsonData(value, seen = new WeakSet()) {
  if (value === null) return true;
  const type = typeof value;
  if (type === 'string' || type === 'boolean') return true;
  if (type === 'number') return Number.isFinite(value);
  if (type !== 'object' || seen.has(value)) return false;

  const valueProto = Object.getPrototypeOf(value);
  if (!Array.isArray(value) && valueProto !== Object.prototype && valueProto !== null) return false;
  seen.add(value);
  try {
    const keys = Reflect.ownKeys(value);
    if (keys.some((key) => typeof key !== 'string')) return false;
    if (Array.isArray(value)) {
      for (let index = 0; index < value.length; index += 1) {
        if (!Object.hasOwn(value, index)) return false;
      }
      if (
        keys.some(
          (key) =>
            key !== 'length' && (!/^(?:0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length),
        )
      ) {
        return false;
      }
    }
    for (const key of keys) {
      if (Array.isArray(value) && key === 'length') continue;
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return false;
      if (!isStrictJsonData(descriptor.value, seen)) return false;
    }
    return true;
  } finally {
    seen.delete(value);
  }
}

function hasPlainTextViolation(value) {
  return CONTROL_CHARS_RE.test(value) || value.includes('<') || value.includes('>');
}

function validateText(
  value,
  path,
  errors,
  { required = false, max = CUSTOMIZATION_PROFILE_LIMITS.maxShortTextLength } = {},
) {
  if (typeof value !== 'string') {
    issue(errors, 'invalid-type', path, 'Expected a string.');
    return false;
  }
  if (required && value.trim() === '') {
    issue(errors, 'empty-text', path, 'The text must not be empty.');
    return false;
  }
  if (value.length > max) {
    issue(errors, 'text-too-long', path, `Text exceeds the ${max} character limit.`);
    return false;
  }
  if (hasPlainTextViolation(value)) {
    issue(errors, 'plain-text-only', path, 'Markup and control characters are not allowed.');
    return false;
  }
  return true;
}

function rejectUnknownKeys(value, allowed, path, errors) {
  if (!isRecord(value)) {
    issue(errors, 'invalid-type', path, 'Expected an object.');
    return false;
  }
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      issue(errors, 'unknown-property', `${path}.${key}`, 'Unknown properties are rejected.');
    }
  }
  return true;
}

function validateLocalizedText(value, path, errors, { required = true } = {}) {
  if (!rejectUnknownKeys(value, new Set(['de', 'en']), path, errors)) return;
  for (const language of ['de', 'en']) {
    if (!Object.hasOwn(value, language)) {
      issue(errors, 'missing-language', `${path}.${language}`, 'DE and EN are both required.');
      continue;
    }
    validateText(value[language], `${path}.${language}`, errors, {
      required,
      max: CUSTOMIZATION_PROFILE_LIMITS.maxLocalizedTextLength,
    });
  }
}

function validatePublisher(value, path, errors) {
  if (!rejectUnknownKeys(value, PUBLISHER_KEYS, path, errors)) return;
  if (!Object.hasOwn(value, 'name')) {
    issue(errors, 'missing-property', `${path}.name`, 'Publisher name is required.');
  } else {
    validateText(value.name, `${path}.name`, errors, { required: true, max: 160 });
  }
  for (const key of ['reference', 'contact']) {
    if (Object.hasOwn(value, key)) validateText(value[key], `${path}.${key}`, errors);
  }
}

function validateOffering(value, path, errors) {
  if (!rejectUnknownKeys(value, OFFERING_KEYS, path, errors)) return;
  if (Object.hasOwn(value, 'providerName')) {
    validateText(value.providerName, `${path}.providerName`, errors, { max: 160 });
  }
  if (Object.hasOwn(value, 'offerReference')) {
    validateText(value.offerReference, `${path}.offerReference`, errors);
  }
  for (const key of ['productName', 'note']) {
    if (Object.hasOwn(value, key)) validateLocalizedText(value[key], `${path}.${key}`, errors);
  }
}

function validateMappings(value, path, errors) {
  if (!rejectUnknownKeys(value, MAPPING_KEYS, path, errors)) return;
  for (const [key, refs] of Object.entries(value)) {
    if (!Array.isArray(refs)) {
      issue(errors, 'invalid-type', `${path}.${key}`, 'Framework references must be an array.');
      continue;
    }
    if (refs.length > CUSTOMIZATION_PROFILE_LIMITS.maxMappingValues) {
      issue(errors, 'too-many-items', `${path}.${key}`, 'Too many framework references.');
      continue;
    }
    const seen = new Set();
    refs.forEach((ref, index) => {
      const refPath = `${path}.${key}[${index}]`;
      if (validateText(ref, refPath, errors, { required: true, max: 160 })) {
        if (seen.has(ref)) issue(errors, 'duplicate-value', refPath, 'Duplicate reference.');
        seen.add(ref);
      }
    });
  }
}

function validateProfileProvenance(value, path, errors) {
  if (!rejectUnknownKeys(value, PROFILE_PROVENANCE_KEYS, path, errors)) return;
  const required = ['source', 'importedAt', 'fingerprint', 'trustStatus'];
  for (const key of required) {
    if (!Object.hasOwn(value, key)) {
      issue(errors, 'missing-property', `${path}.${key}`, 'Provenance field is required.');
    }
  }
  if (value.source !== 'offline-consultant-import') {
    issue(errors, 'invalid-provenance', `${path}.source`, 'Unsupported provenance source.');
  }
  if (!validImportedAt(value.importedAt)) {
    issue(errors, 'invalid-date', `${path}.importedAt`, 'A UTC ISO-8601 timestamp is required.');
  }
  if (typeof value.fingerprint !== 'string' || !FINGERPRINT_RE.test(value.fingerprint)) {
    issue(
      errors,
      'invalid-fingerprint',
      `${path}.fingerprint`,
      'A SHA-256 fingerprint is required.',
    );
  }
  if (value.trustStatus !== 'external-unreviewed') {
    issue(
      errors,
      'invalid-provenance',
      `${path}.trustStatus`,
      'Imported content stays unreviewed.',
    );
  }
}

function validateControlProvenance(value, path, errors) {
  if (!rejectUnknownKeys(value, CONTROL_PROVENANCE_KEYS, path, errors)) return;
  if (value.derivedFrom !== 'customization-profile') {
    issue(errors, 'invalid-provenance', `${path}.derivedFrom`, 'Unsupported control provenance.');
  }
  for (const key of ['profileId', 'profileVersion', 'publisher', 'importedAt', 'fingerprint']) {
    if (!Object.hasOwn(value, key)) {
      issue(errors, 'missing-property', `${path}.${key}`, 'Control provenance field is required.');
    }
  }
  if (value.trustStatus !== 'external-unreviewed') {
    issue(
      errors,
      'invalid-provenance',
      `${path}.trustStatus`,
      'Imported content stays unreviewed.',
    );
  }
  if (typeof value.fingerprint !== 'string' || !FINGERPRINT_RE.test(value.fingerprint)) {
    issue(
      errors,
      'invalid-fingerprint',
      `${path}.fingerprint`,
      'A SHA-256 fingerprint is required.',
    );
  }
  if (!validImportedAt(value.importedAt)) {
    issue(errors, 'invalid-date', `${path}.importedAt`, 'A UTC ISO-8601 timestamp is required.');
  }
}

function validateControl(control, index, context, errors) {
  const path = `$.controls[${index}]`;
  if (!rejectUnknownKeys(control, CONTROL_KEYS, path, errors)) return;
  for (const key of REQUIRED_CONTROL_KEYS) {
    if (!Object.hasOwn(control, key)) {
      issue(errors, 'missing-property', `${path}.${key}`, 'Required control property is missing.');
    }
  }

  if (control.schemaVersion !== CUSTOM_CONTROL_SCHEMA_VERSION) {
    issue(errors, 'unsupported-version', `${path}.schemaVersion`, 'Expected control.v1.');
  }
  if (
    !validateText(control.id, `${path}.id`, errors, {
      required: true,
      max: CUSTOMIZATION_PROFILE_LIMITS.maxControlIdLength,
    })
  ) {
    // Type/length error already recorded.
  } else if (!isValidCustomizationControlId(control.id, context.profileId)) {
    issue(
      errors,
      'invalid-control-id',
      `${path}.id`,
      `Control IDs must be lowercase and start with "${context.profileId}.".`,
    );
  } else {
    if (context.controlIds.has(control.id)) {
      issue(errors, 'duplicate-control-id', `${path}.id`, 'Control ID occurs more than once.');
    }
    if (context.builtInControlIds.has(control.id)) {
      issue(errors, 'built-in-collision', `${path}.id`, 'Built-in controls cannot be replaced.');
    }
    context.controlIds.add(control.id);
  }

  for (const key of LOCALIZED_CONTROL_KEYS) {
    if (Object.hasOwn(control, key)) {
      validateLocalizedText(control[key], `${path}.${key}`, errors);
    }
  }
  for (const key of ['evidenceType', 'ownerRole']) {
    if (Object.hasOwn(control, key)) {
      validateText(control[key], `${path}.${key}`, errors, { required: true, max: 160 });
    }
  }
  for (const key of ['frequency', 'maturityLevel', 'reviewStatus', 'version']) {
    if (Object.hasOwn(control, key)) {
      validateText(control[key], `${path}.${key}`, errors, { max: 80 });
    }
  }
  if (Object.hasOwn(control, 'controlStrength')) {
    if (!['preventive', 'detective'].includes(control.controlStrength)) {
      issue(errors, 'invalid-enum', `${path}.controlStrength`, 'Use preventive or detective.');
    }
  }

  if (!Array.isArray(control.sourceThreatIds)) {
    issue(errors, 'invalid-type', `${path}.sourceThreatIds`, 'At least one threat ID is required.');
  } else if (
    control.sourceThreatIds.length < 1 ||
    control.sourceThreatIds.length > CUSTOMIZATION_PROFILE_LIMITS.maxThreatLinksPerControl
  ) {
    issue(
      errors,
      'invalid-item-count',
      `${path}.sourceThreatIds`,
      'Use between 1 and 64 threat IDs.',
    );
  } else {
    const seen = new Set();
    control.sourceThreatIds.forEach((threatId, threatIndex) => {
      const threatPath = `${path}.sourceThreatIds[${threatIndex}]`;
      if (typeof threatId !== 'string' || !THREAT_ID_RE.test(threatId)) {
        issue(
          errors,
          'invalid-threat-id',
          threatPath,
          'Expected a stable threat ID such as T-001.',
        );
      } else if (!context.knownThreatIds.has(threatId)) {
        issue(
          context.unknownThreatIssues,
          'unknown-threat-id',
          threatPath,
          'Threat ID is not in the active catalogue.',
        );
      }
      if (seen.has(threatId)) issue(errors, 'duplicate-value', threatPath, 'Duplicate threat ID.');
      seen.add(threatId);
    });
  }

  if (Object.hasOwn(control, 'implementationSteps')) {
    if (!Array.isArray(control.implementationSteps)) {
      issue(errors, 'invalid-type', `${path}.implementationSteps`, 'Expected an array.');
    } else if (
      control.implementationSteps.length > CUSTOMIZATION_PROFILE_LIMITS.maxImplementationSteps
    ) {
      issue(
        errors,
        'too-many-items',
        `${path}.implementationSteps`,
        'Too many implementation steps.',
      );
    } else {
      control.implementationSteps.forEach((step, stepIndex) => {
        validateLocalizedText(step, `${path}.implementationSteps[${stepIndex}]`, errors);
      });
    }
  }
  if (Object.hasOwn(control, 'mappings')) {
    validateMappings(control.mappings, `${path}.mappings`, errors);
  }
  if (Object.hasOwn(control, 'offering')) {
    validateOffering(control.offering, `${path}.offering`, errors);
  }
  if (Object.hasOwn(control, 'provenance')) {
    validateControlProvenance(control.provenance, `${path}.provenance`, errors);
  }
}

function validateLocalizedTextList(value, path, errors) {
  if (!Array.isArray(value)) {
    issue(errors, 'invalid-type', path, 'Expected an array.');
    return;
  }
  if (value.length > CUSTOMIZATION_PROFILE_LIMITS.maxGuidanceListItems) {
    issue(
      errors,
      'too-many-items',
      path,
      `At most ${CUSTOMIZATION_PROFILE_LIMITS.maxGuidanceListItems} entries are allowed.`,
    );
    return;
  }
  value.forEach((entry, index) => validateLocalizedText(entry, `${path}[${index}]`, errors));
}

function looksLikeStructuredGuidance(value) {
  if (!isRecord(value)) return false;
  return [...STRUCTURED_GUIDANCE_KEYS].some((key) => Object.hasOwn(value, key));
}

function validateStructuredGuidance(value, path, errors) {
  if (!rejectUnknownKeys(value, STRUCTURED_GUIDANCE_KEYS, path, errors)) return;
  if (!Object.hasOwn(value, 'description')) {
    issue(errors, 'missing-property', `${path}.description`, 'Description is required.');
  } else {
    validateLocalizedText(value.description, `${path}.description`, errors);
  }
  for (const key of ['examples', 'assessmentRules']) {
    if (Object.hasOwn(value, key)) {
      validateLocalizedTextList(value[key], `${path}.${key}`, errors);
    }
  }
}

function validateGuidanceOverrides(value, errors) {
  const path = '$.guidanceOverrides';
  if (!rejectUnknownKeys(value, new Set(GUIDANCE_OVERRIDE_IDS), path, errors)) return;
  for (const [helpId, guidance] of Object.entries(value)) {
    const guidancePath = `${path}.${helpId}`;
    if (looksLikeStructuredGuidance(guidance)) {
      validateStructuredGuidance(guidance, guidancePath, errors);
    } else {
      validateLocalizedText(guidance, guidancePath, errors);
    }
  }
}

function validateRiskConfiguration(value, errors) {
  const path = '$.riskConfiguration';
  if (!rejectUnknownKeys(value, RISK_CONFIGURATION_KEYS, path, errors)) return;
  for (const key of RISK_CONFIGURATION_KEYS) {
    if (!Object.hasOwn(value, key)) {
      issue(errors, 'missing-property', `${path}.${key}`, 'Risk configuration field is required.');
    }
  }
  if (value.schemaVersion !== PROJECT_RISK_MODEL_SCHEMA_VERSION) {
    issue(
      errors,
      'unsupported-version',
      `${path}.schemaVersion`,
      `Expected ${PROJECT_RISK_MODEL_SCHEMA_VERSION}.`,
    );
  }
  if (value.mode !== 'preset') {
    issue(errors, 'invalid-enum', `${path}.mode`, 'Only preset mode is supported.');
  }
  if (!PROJECT_RISK_MODEL_PRESET_IDS.has(value.presetId)) {
    issue(errors, 'invalid-enum', `${path}.presetId`, 'Unsupported project risk-model preset.');
  }
}

function deriveCatalogueContext() {
  const catalog = getCatalog();
  const knownThreatIds = new Set();
  const builtInControlIds = new Set();
  (catalog?.threats || []).forEach((threat, threatIndex) => {
    const threatId =
      threat?.id || `T-${String(threat?.number || threatIndex + 1).padStart(3, '0')}`;
    knownThreatIds.add(threatId);
    (threat?.recommendedMitigations || []).forEach((mitigation, mitigationIndex) => {
      builtInControlIds.add(mitigation?.id || `${threatId}.mit.${mitigationIndex + 1}`);
    });
  });
  // Catalogue schema 3.1: retired (merged) threats stay known threat IDs, so a
  // stored or exported profile that links a control to one keeps validating.
  for (const threat of Array.isArray(catalog?.retiredThreats) ? catalog.retiredThreats : []) {
    if (threat?.id) knownThreatIds.add(threat.id);
  }
  return { knownThreatIds, builtInControlIds };
}

function parseInput(input) {
  let value = input;
  let serialized;
  let inputBytes = 0;
  if (typeof input === 'string') {
    inputBytes = bytesOf(input);
    if (inputBytes > CUSTOMIZATION_PROFILE_LIMITS.maxBytes) {
      return {
        ok: false,
        errors: [{ code: 'size-limit', path: '$', message: 'Profile exceeds the 2 MiB limit.' }],
      };
    }
    // RFC 8259 permits parsers to ignore a leading UTF-8 BOM for
    // interoperability. Keep its bytes in the preview/limit accounting while
    // parsing the JSON document itself without that transport marker.
    serialized = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
    try {
      value = JSON.parse(serialized);
    } catch {
      return {
        ok: false,
        errors: [{ code: 'invalid-json', path: '$', message: 'Profile is not valid JSON.' }],
      };
    }
  } else {
    try {
      if (!isStrictJsonData(input)) {
        return {
          ok: false,
          errors: [
            {
              code: 'not-serializable',
              path: '$',
              message: 'Profile must contain JSON data only.',
            },
          ],
        };
      }
    } catch {
      return {
        ok: false,
        errors: [
          {
            code: 'not-serializable',
            path: '$',
            message: 'Profile must contain JSON data only.',
          },
        ],
      };
    }
    try {
      serialized = JSON.stringify(input);
    } catch {
      return {
        ok: false,
        errors: [{ code: 'not-serializable', path: '$', message: 'Profile must be JSON data.' }],
      };
    }
    if (serialized === undefined) {
      return {
        ok: false,
        errors: [{ code: 'not-serializable', path: '$', message: 'Profile must be JSON data.' }],
      };
    }
    if (bytesOf(serialized) > CUSTOMIZATION_PROFILE_LIMITS.maxBytes) {
      return {
        ok: false,
        errors: [{ code: 'size-limit', path: '$', message: 'Profile exceeds the 2 MiB limit.' }],
      };
    }
    try {
      value = JSON.parse(serialized);
    } catch {
      return {
        ok: false,
        errors: [{ code: 'not-serializable', path: '$', message: 'Profile must be JSON data.' }],
      };
    }
    inputBytes = bytesOf(serialized);
  }
  return { ok: true, value, bytes: inputBytes };
}

function validateShape(profile, options = {}) {
  const errors = [];
  const warnings = [];
  if (!rejectUnknownKeys(profile, PROFILE_KEYS, '$', errors)) {
    return { ok: false, errors, warnings };
  }
  for (const key of [
    'schemaVersion',
    'profileId',
    'profileVersion',
    'displayName',
    'publisher',
    'controls',
  ]) {
    if (!Object.hasOwn(profile, key)) {
      issue(errors, 'missing-property', `$.${key}`, 'Required profile property is missing.');
    }
  }
  if (profile.schemaVersion !== CUSTOMIZATION_PROFILE_SCHEMA_VERSION) {
    issue(
      errors,
      'unsupported-version',
      '$.schemaVersion',
      `Expected ${CUSTOMIZATION_PROFILE_SCHEMA_VERSION}.`,
    );
  }

  validateText(profile.profileId, '$.profileId', errors, {
    required: true,
    max: CUSTOMIZATION_PROFILE_LIMITS.maxProfileIdLength,
  });
  if (typeof profile.profileId === 'string' && !isValidCustomizationProfileId(profile.profileId)) {
    issue(
      errors,
      'invalid-profile-id',
      '$.profileId',
      'Start with a lowercase letter, include at least one dot and use a lowercase letter or digit after each dot, e.g. example-consulting.ai-governance.',
    );
  }
  validateText(profile.profileVersion, '$.profileVersion', errors, { required: true, max: 80 });
  if (
    typeof profile.profileVersion === 'string' &&
    !PROFILE_VERSION_RE.test(profile.profileVersion)
  ) {
    issue(
      errors,
      'invalid-profile-version',
      '$.profileVersion',
      'Use an unambiguous ASCII version without spaces or invisible characters, e.g. 1.0.0.',
    );
  }
  if (Object.hasOwn(profile, 'displayName')) {
    validateLocalizedText(profile.displayName, '$.displayName', errors);
  }
  if (Object.hasOwn(profile, 'publisher'))
    validatePublisher(profile.publisher, '$.publisher', errors);

  if (!Array.isArray(profile.controls)) {
    issue(errors, 'invalid-type', '$.controls', 'Controls must be an array.');
  } else if (profile.controls.length > CUSTOMIZATION_PROFILE_LIMITS.maxControls) {
    issue(errors, 'too-many-controls', '$.controls', 'At most 500 custom controls are allowed.');
  } else {
    const derived = deriveCatalogueContext();
    const context = {
      profileId: typeof profile.profileId === 'string' ? profile.profileId : '',
      knownThreatIds: options.knownThreatIds || derived.knownThreatIds,
      builtInControlIds: options.builtInControlIds || derived.builtInControlIds,
      controlIds: new Set(),
      unknownThreatIssues: options.allowUnknownThreats === true ? warnings : errors,
    };
    profile.controls.forEach((control, index) => validateControl(control, index, context, errors));
  }

  if (Object.hasOwn(profile, 'guidanceOverrides')) {
    validateGuidanceOverrides(profile.guidanceOverrides, errors);
  }
  if (Object.hasOwn(profile, 'riskConfiguration')) {
    validateRiskConfiguration(profile.riskConfiguration, errors);
  }
  if (Object.hasOwn(profile, 'provenance')) {
    validateProfileProvenance(profile.provenance, '$.provenance', errors);
  }
  return { ok: errors.length === 0, errors, warnings };
}

export function customizationProfileFingerprintPayload(profile) {
  const copy = clone(profile);
  delete copy.provenance;
  copy.controls = (copy.controls || []).map((control) => {
    const next = { ...control, reviewStatus: 'external-unreviewed' };
    delete next.provenance;
    return next;
  });
  return copy;
}

/**
 * Synchronous integrity check for already enriched project snapshots. Import
 * still uses the asynchronous Web-Crypto path below; this bounded read helper
 * exists for synchronous portfolio aggregation and never mutates the profile.
 *
 * `allowUnknownThreats: true` is for reading a profile together with its whole
 * assessment, stored or from a file of the assessment: the catalogue may lack a
 * linked threat by now. The measure is then not offered, and the threat ID is a
 * warning. The editor, a profile file and a new assignment are checked without it.
 */
export function verifyStoredCustomizationProfileSync(input, options = {}) {
  const stored = validateStoredCustomizationProfileSync(input, options);
  if (!stored.ok) return stored;
  const expected = canonicalHashSync(customizationProfileFingerprintPayload(stored.profile));
  if (stored.profile.provenance?.fingerprint !== expected) {
    return {
      ok: false,
      errors: [
        {
          code: 'fingerprint-mismatch',
          path: '$.provenance.fingerprint',
          message: 'Profile content does not match its SHA-256 fingerprint.',
        },
      ],
      warnings: [],
    };
  }
  return { ok: true, profile: stored.profile, errors: [], warnings: stored.warnings || [] };
}

function enrichProfile(profile, { fingerprint, importedAt }) {
  const baseProvenance = {
    source: 'offline-consultant-import',
    importedAt,
    fingerprint,
    trustStatus: 'external-unreviewed',
  };
  const controls = profile.controls.map((control) => ({
    ...control,
    reviewStatus: 'external-unreviewed',
    provenance: {
      derivedFrom: 'customization-profile',
      profileId: profile.profileId,
      profileVersion: profile.profileVersion,
      publisher: profile.publisher.name,
      importedAt,
      fingerprint,
      trustStatus: 'external-unreviewed',
    },
  }));
  return { ...profile, controls, provenance: baseProvenance };
}

function buildPreview(profile, inputBytes, storedBytes) {
  const guidanceEntries = Object.values(profile.guidanceOverrides || {});
  const presetId = riskModelIdForProfile(profile);
  const usedGuidanceIds = GUIDANCE_IDS_BY_RISK_MODEL[presetId] || new Set();
  const unusedGuidanceIds = Object.keys(profile.guidanceOverrides || {}).filter(
    (helpId) => !usedGuidanceIds.has(helpId),
  );
  return {
    schemaVersion: profile.schemaVersion,
    profileId: profile.profileId,
    profileVersion: profile.profileVersion,
    displayName: clone(profile.displayName),
    publisher: clone(profile.publisher),
    controlCount: profile.controls.length,
    threatLinkCount: profile.controls.reduce(
      (sum, control) => sum + (control.sourceThreatIds?.length || 0),
      0,
    ),
    guidanceOverrideCount: guidanceEntries.length,
    structuredGuidanceCount: guidanceEntries.filter(looksLikeStructuredGuidance).length,
    riskModelPresetId: profile.riskConfiguration?.presetId || null,
    unusedGuidanceIds,
    fingerprint: profile.provenance.fingerprint,
    importedAt: profile.provenance.importedAt,
    bytes: storedBytes,
    inputBytes,
    storedBytes,
  };
}

/**
 * Validate and normalize an import without mutating storage.
 *
 * @param {string|object} input JSON text or parsed object
 * @param {{ now?: string, preserveImportedAt?: boolean, allowUnknownThreats?: boolean, knownThreatIds?: Set<string>, builtInControlIds?: Set<string>, fingerprintTimeoutMs?: number }} [options]
 * @returns {Promise<{ok:boolean, profile?:object, preview?:object, errors:object[], warnings:object[]}>}
 */
export async function validateCustomizationProfile(input, options = {}) {
  const parsed = parseInput(input);
  if (!parsed.ok) return { ...parsed, warnings: [] };
  const shape = validateShape(parsed.value, options);
  if (!shape.ok) return shape;

  let fingerprint;
  try {
    fingerprint = await canonicalHashWithTimeout(
      customizationProfileFingerprintPayload(parsed.value),
      options.fingerprintTimeoutMs,
    );
  } catch {
    return {
      ok: false,
      errors: [
        {
          code: 'fingerprint-failed',
          path: '$',
          message: 'The local SHA-256 fingerprint could not be created.',
        },
      ],
      warnings: [],
    };
  }
  const suppliedFingerprint = parsed.value.provenance?.fingerprint;
  if (suppliedFingerprint && suppliedFingerprint !== fingerprint) {
    return {
      ok: false,
      errors: [
        {
          code: 'fingerprint-mismatch',
          path: '$.provenance.fingerprint',
          message: 'Profile content does not match its SHA-256 fingerprint.',
        },
      ],
      warnings: [],
    };
  }

  let importedAt = options.now || new Date().toISOString();
  if (options.preserveImportedAt && validImportedAt(parsed.value.provenance?.importedAt)) {
    importedAt = parsed.value.provenance.importedAt;
  }
  if (!validImportedAt(importedAt)) {
    return {
      ok: false,
      errors: [
        { code: 'invalid-date', path: '$', message: 'Import timestamp must be UTC ISO-8601.' },
      ],
      warnings: [],
    };
  }

  const profile = enrichProfile(customizationProfileFingerprintPayload(parsed.value), {
    fingerprint,
    importedAt,
  });
  const storedBytes = bytesOf(JSON.stringify(profile));
  if (storedBytes > CUSTOMIZATION_PROFILE_LIMITS.maxStoredBytes) {
    return {
      ok: false,
      errors: [
        {
          code: 'snapshot-size-limit',
          path: '$',
          message: 'Enriched profile exceeds the 512 KiB project-snapshot value limit.',
        },
      ],
      warnings: [],
    };
  }
  return {
    ok: true,
    profile,
    preview: buildPreview(profile, parsed.bytes, storedBytes),
    errors: [],
    warnings: shape.warnings,
  };
}

/**
 * Synchronous fail-closed structural check for render-time reads. It validates
 * the strict schema, current threat IDs, built-in collision boundary and stored
 * provenance shape. Cryptographic verification remains available through the
 * async validator above.
 *
 * @param {unknown} input
 * @returns {{ok:boolean, profile?:object, errors:object[], warnings:object[]}}
 */
export function validateStoredCustomizationProfileSync(input, options = {}) {
  const parsed = parseInput(input);
  if (!parsed.ok) return { ...parsed, warnings: [] };
  if (parsed.bytes > CUSTOMIZATION_PROFILE_LIMITS.maxStoredBytes) {
    return {
      ok: false,
      errors: [
        {
          code: 'snapshot-size-limit',
          path: '$',
          message: 'Stored profile exceeds the 512 KiB project-snapshot value limit.',
        },
      ],
      warnings: [],
    };
  }
  const shape = validateShape(parsed.value, options);
  if (!shape.ok) return shape;
  if (!Object.hasOwn(parsed.value, 'provenance')) {
    return {
      ok: false,
      errors: [
        {
          code: 'missing-provenance',
          path: '$.provenance',
          message: 'Stored profile has no provenance.',
        },
      ],
      warnings: [],
    };
  }
  const profileProvenance = parsed.value.provenance;
  for (const [index, control] of parsed.value.controls.entries()) {
    const provenance = control.provenance;
    if (
      !provenance ||
      provenance.profileId !== parsed.value.profileId ||
      provenance.profileVersion !== parsed.value.profileVersion ||
      provenance.publisher !== parsed.value.publisher?.name ||
      provenance.fingerprint !== profileProvenance.fingerprint ||
      provenance.importedAt !== profileProvenance.importedAt ||
      control.reviewStatus !== 'external-unreviewed'
    ) {
      return {
        ok: false,
        errors: [
          {
            code: 'inconsistent-provenance',
            path: `$.controls[${index}].provenance`,
            message: 'Control provenance does not match the containing profile.',
          },
        ],
        warnings: [],
      };
    }
  }
  return {
    ok: true,
    profile: clone(parsed.value),
    errors: [],
    warnings: shape.warnings || [],
  };
}

/** Read a File/Blob without parsing content above the hard size cap. */
export async function readCustomizationProfileFile(file, options = {}) {
  if (!file || typeof file.text !== 'function') {
    return {
      ok: false,
      errors: [{ code: 'invalid-file', path: '$', message: 'A JSON File or Blob is required.' }],
      warnings: [],
    };
  }
  if (Number(file.size) > CUSTOMIZATION_PROFILE_LIMITS.maxBytes) {
    return {
      ok: false,
      errors: [{ code: 'size-limit', path: '$', message: 'Profile exceeds the 2 MiB limit.' }],
      warnings: [],
    };
  }
  let timeoutId = null;
  let timedOut = false;
  try {
    const requestedTimeout = Number(options.timeoutMs);
    const timeoutMs =
      Number.isFinite(requestedTimeout) && requestedTimeout > 0
        ? requestedTimeout
        : DEFAULT_PROFILE_FILE_READ_TIMEOUT_MS;
    const text = await Promise.race([
      file.text(),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => {
          timedOut = true;
          reject(new Error(`Profile file read exceeded ${timeoutMs} ms.`));
        }, timeoutMs);
      }),
    ]);
    return { ok: true, text, errors: [], warnings: [] };
  } catch {
    return {
      ok: false,
      errors: [
        {
          code: timedOut ? 'file-read-timeout' : 'file-read-failed',
          path: '$',
          message: timedOut
            ? 'Reading the profile file timed out. Retry or select a local copy of the file.'
            : 'The profile file could not be read.',
        },
      ],
      warnings: [],
    };
  } finally {
    if (timeoutId != null) clearTimeout(timeoutId);
  }
}
