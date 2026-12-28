/**
 * @file core/project-file.js
 *
 * DOM-free contract for the portable project file. The file carries
 * user-authored assessment state and stable application IDs, never a copy of
 * the bundled threat catalogue, mappings, legal references, or report output.
 */

import {
  OVERSIGHT_CAPABILITY,
  OVERSIGHT_KEY,
  checkOversight,
  hasOversight,
  mapThreatKeys,
  normalizeOversight,
} from '../oversight/state.js';
import { moveDecisions } from '../oversight/decisions.js';
import {
  COMBINED_ASSESSMENT_CAPABILITIES,
  COMBINED_ASSESSMENT_EXPORT_TYPE,
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
  THREAT_ASSESSMENT_STATE_CAPABILITY,
} from '../contracts.js';
import { normalizeEntry, validateAssessmentStateBlock } from '../data/threats/state-shape.js';
import { isSameThreat } from '../data/threats/threat-identity.js';
import { normalizeFriaSlice } from '../data/eu-ai-act/fria.js';
import { EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION } from '../data/eu-ai-act/compliance-controls.js';
import { migrateEuAiActComplianceChecks } from './eu-ai-act-compliance-migration.js';
import {
  questionToConfirmAgain,
  questionnaireRevisionOf,
} from './eu-ai-act-questionnaire-revision.js';
import {
  EU_AI_ACT_COMPLIANCE_ATTESTATION_CLOCK_SKEW_MS,
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  normalizeEuAiActComplianceCheckAttestations,
} from './eu-ai-act-compliance-state.js';
import { readEuAiActControlIdFromKey } from '../data/eu-ai-act/compliance-controls.js';
import { PORTABLE_CUSTOM_THREAT_SAFETY_LIMIT } from './custom-threat-policy.js';
import { isValidCustomizationControlId } from '../controls/customization-identifiers.js';
import { sha256Hex as sha256HexShared } from '../export/integrity.js';
import { isAssessmentUid } from './assessment-uid.js';
import {
  SYSTEM_PROFILE_STATE_KEY,
  sanitizeStoredSystemProfile,
  systemProfileValidationErrors,
} from './system-profile-state.js';
import { resolveCatalogPlannedControlId } from '../data/threats/mitigation-identity.js';
import { isGdprFingerprint } from './gdpr-completion.js';
import { GDPR_RESTORE_POINT_MAX, normalizeGdprRestorePoints } from './gdpr-restore-points.js';
import { MEASURE_STATUSES, normalizeMeasure } from '../measures/measure-model.js';

export const RKF_PROJECT_FORMAT = 'rkf-project';
// Schema 1.0.0 is the only project-file version. Assessment axes are
// `number | null` and every exported assessment carries the sealed
// `assessmentState` block (threat-assessment-state.v1). Optional parts:
//   - project.assessmentUid: the stable assessment identity (ASMT- plus 12 hex
//     digits) printed as the Assessment-ID of every report;
//   - project.systemProfile: the guided step-1 system profile from which system
//     type, user group and deployment phase are derived;
//   - gdpr completion: finalizedAt plus the values frozen at completion
//     (totalScore, riskLevel, sectionScores) and the optional
//     finalizedFingerprint of the answers, so "changed since completion"
//     survives export and import;
//   - gdpr.restorePoints: the restore points of the GDPR Check;
//   - measures: the measure register of the canonical measure model. The
//     `trackedMitigations` list stays in every file.
// Readers accept exactly this version; any other version is rejected.
export const RKF_PROJECT_SCHEMA_VERSION = '1.0.0';
const RKF_PROJECT_READER_VERSION = RKF_PROJECT_SCHEMA_VERSION;
// Minimum project-file schema version a reader must implement to open a
// current file, expressed on the file's own schema axis (not the app version).
const RKF_PROJECT_MIN_READER_VERSION = RKF_PROJECT_SCHEMA_VERSION;
export const RKF_PROJECT_CAPABILITIES = Object.freeze([THREAT_ASSESSMENT_STATE_CAPABILITY]);
// An own catalog in the file takes one to two megabytes.
export const RKF_PROJECT_FILE_MAX_BYTES = 10 * 1024 * 1024;

const MAX_DEPTH = 32;
const MAX_NODES = 300_000;
// Keep the structural per-string ceiling aligned with the aggregate contract
// ceiling. The serialized UTF-8 byte limit below remains the authoritative
// denial-of-service boundary for the complete project file.
const MAX_STRING_LENGTH = RKF_PROJECT_FILE_MAX_BYTES;
const MAX_ARRAY_LENGTH = 10_000;
const MAX_OBJECT_KEYS = 10_000;
const MAX_ASSESSMENTS = 500;
const MAX_PLANNED_ITEMS = 250;
const MAX_TRACKED_MITIGATIONS = 1_000;
const MAX_VERSION_HISTORY = 1_000;

const DANGEROUS_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const TOP_LEVEL_KEYS = new Set([
  'format',
  'schemaVersion',
  'minReaderVersion',
  'capabilities',
  'exportedAt',
  'appVersion',
  'locale',
  'projectVersion',
  'catalog',
  'riskModel',
  'system',
  'project',
  'iso',
  'versioning',
  'threatProfile',
  'comparison',
  'assessments',
  'customThreats',
  'trackedMitigations',
  'measures',
  'euAiAct',
  'euComplianceChecks',
  'euComplianceKeySchemaVersion',
  'euComplianceCheckOrphans',
  'euComplianceEvidence',
  'euComplianceAttestationSchemaVersion',
  'euComplianceCheckAttestations',
  'gdpr',
  'fria',
  'evidence',
  'counters',
  'integrity',
  'aiProposals',
  'oversight',
  // Only with a customization profile: it carries the risk model, own measures and notes.
  'customizationProfile',
]);

const SYSTEM_KEYS = new Set([
  'name',
  'type',
  'phase',
  'users',
  'owner',
  'appId',
  'grcId',
  'desc',
  'description',
  'systemTypes',
  'language',
]);
const PROJECT_KEYS = new Set([
  'name',
  'owner',
  'deploymentPhase',
  'userGroup',
  'systemTypes',
  'description',
  'appId',
  'grcRefId',
  'iso27001',
  'iso42001',
  'iso27701',
  'iec62443',
  'changelogNote',
  'assessmentUid',
  SYSTEM_PROFILE_STATE_KEY,
]);
const ASSESSMENT_KEYS = new Set([
  'relevant',
  's',
  'brutto',
  'netto',
  'justification',
  'nonRelevanceJustification',
  'plannedItems',
  'mitigationNote',
  'modelValues',
  'assessmentState',
]);
const MODEL_VALUE_BUCKETS = Object.freeze(['shared', 'inherent', 'residual']);
const PLANNED_ITEM_KEYS = new Set([
  'source',
  'controlId',
  'text',
  'status',
  'owner',
  'dueDate',
  'evidence',
]);
const CUSTOM_THREAT_KEYS = new Set([
  'id',
  'name',
  'phaseId',
  'type',
  'desc',
  'mit',
  'owasp',
  'nist',
  'mitre',
  'eu_ai_act',
  'iso42001',
  'iso27001',
  'bsi',
  'biml',
]);
const TRACKED_MITIGATION_KEYS = new Set(['id', 'name', 'owner', 'dueDate', 'status', 'threatIds']);
// Portable measure register. Item fields are those of the
// canonical measure model; threat links carry stable threat IDs in the file.
const MEASURES_KEYS = new Set(['schemaVersion', 'idCounter', 'items']);
const MEASURES_BLOCK_SCHEMA_VERSION = 1;
const MEASURE_ITEM_KEYS = new Set([
  'id',
  'title',
  'description',
  'origin',
  'links',
  'assessmentId',
  'systemId',
  'status',
  'owner',
  'dueDate',
  'priority',
  'verification',
  'riskAcceptance',
  'external',
  'comments',
  'history',
  'createdAt',
  'createdBy',
  'updatedAt',
]);
const MEASURE_THREAT_LINK_ID = /^(?:T-\d{3,}|custom:[1-9]\d*)$/u;
const VERSIONING_KEYS = new Set(['major', 'minor', 'current', 'history']);
const VERSION_HISTORY_KEYS = new Set(['num', 'date', 'note']);
// Only with an own catalog: `content` is that catalog, `threats` describes the referenced threats it
// holds differently from the shipped one. The file refers to threats by ID; without them an ID could
// mean another threat on import.
const CATALOG_KEYS = new Set(['id', 'version', 'fingerprint', 'threats', 'content']);
const RISK_MODEL_KEYS = new Set(['id', 'version', 'schemaVersion', 'canonicalHash']);
const INTEGRITY_KEYS = new Set(['algorithm', 'payloadHash']);
const COUNTER_KEYS = new Set(['customThreat', 'trackedMitigation']);
const GDPR_KEYS = new Set([
  'answers',
  'sectionAnswers',
  'comments',
  'currentSection',
  'section',
  'compliance',
  'restorePoints',
]);
// GDPR completion: date of completion plus the values frozen at
// that moment. Only written when the GDPR Check was completed.
const GDPR_COMPLETION_KEYS = Object.freeze([
  'finalizedAt',
  'finalizedFingerprint',
  'totalScore',
  'riskLevel',
  'sectionScores',
]);
const GDPR_KEYS_WITH_COMPLETION = new Set([...GDPR_KEYS, ...GDPR_COMPLETION_KEYS]);
const GDPR_RISK_LEVELS = new Set([
  'not-evaluated',
  'neutral',
  'low',
  'medium',
  'high',
  'green',
  'yellow',
  'orange',
  'red',
  'grey',
  'gray',
]);
const GDPR_SECTION_SCORE_KEYS = new Set(['score', 'weight', 'status']);
const FRIA_KEYS = new Set([
  'fields',
  'updatedAt',
  'dsfaComplement',
  'dataProtectionImpactAssessment',
]);
const EU_AI_ACT_KEYS = new Set([
  'answers',
  'assessmentAsOf',
  'productLawContext',
  'questionnaireRevision',
]);
const EU_AI_ACT_PRODUCT_LAW_CONTEXT_KEYS = new Set([
  'schemaVersion',
  'selectedLawIds',
  'relationship',
  'safetyFunction',
  'failureEndangersHealthSafety',
  'thirdPartyAssessmentReason',
]);
const COMPLIANCE_ORPHAN_KEYS = new Set([
  'key',
  'value',
  'reason',
  'sourceSchemaVersion',
  'candidateControlIds',
]);
const COMPLIANCE_ATTESTATION_KEYS = new Set([
  'controlId',
  'attestedAt',
  'actor',
  'attestedLegalLayer',
  'attestedCompletionLayer',
  'attestedApplicableFrom',
  'sourceFingerprint',
  'carriedForwardReviewRequired',
]);
const THREAT_PROFILE_KEYS = new Set([
  'applied',
  'appliedAt',
  'systemTypes',
  'profileIds',
  'overrides',
  'includedThreatIds',
  'optionalThreatIds',
  'hiddenThreatIds',
]);
const COMPARISON_KEYS = new Set(['baseline']);
const COMPARISON_BASELINE_KEYS = new Set([
  'riskModel',
  'projectName',
  'version',
  'systemType',
  'deploymentPhase',
  'userGroup',
  'owner',
  'appId',
  'grcId',
  'description',
  'exportDate',
  'catalogVersion',
  'catalogThreatIds',
  // Optional: threats of the baseline that the catalogue of the project does not hold as such.
  'catalogThreats',
  'assessments',
  'customThreats',
  'threatProfile',
]);
const COMPARISON_THREAT_KEYS = new Set([
  'id',
  'number',
  'name',
  'nameKey',
  'descriptionKey',
  'phaseId',
  'riskType',
  'texts',
]);
const PROFILE_DECISIONS = new Set(['include', 'optional', 'hidden']);

function isRecord(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const valueProto = Object.getPrototypeOf(value);
  return valueProto === Object.prototype || valueProto === null;
}

function hasOwn(value, key) {
  return value != null && Object.prototype.hasOwnProperty.call(value, key);
}

function utf8Length(value) {
  return new TextEncoder().encode(String(value)).byteLength;
}

function asString(value, fallback = '') {
  return typeof value === 'string' ? value : fallback;
}

function optionalString(value) {
  return typeof value === 'string' ? value : '';
}

function positiveInteger(value, fallback) {
  const number = Number(value);
  return Number.isInteger(number) && number > 0 ? number : fallback;
}

function jsonClone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

function inspectJsonValue(value) {
  const errors = [];
  let nodes = 0;

  function visit(current, path, depth) {
    nodes += 1;
    if (nodes > MAX_NODES) {
      errors.push('Project file contains too many values.');
      return;
    }
    if (depth > MAX_DEPTH) {
      errors.push('Project file exceeds the maximum nesting depth.');
      return;
    }
    if (current === null || typeof current === 'boolean') return;
    if (typeof current === 'string') {
      if (current.length > MAX_STRING_LENGTH) {
        errors.push(path + ' exceeds the maximum text length.');
      }
      return;
    }
    if (typeof current === 'number') {
      if (!Number.isFinite(current)) errors.push(path + ' must be a finite number.');
      return;
    }
    if (Array.isArray(current)) {
      if (current.length > MAX_ARRAY_LENGTH) {
        errors.push(path + ' exceeds the maximum array length.');
        return;
      }
      current.forEach((item, index) => visit(item, path + '[' + index + ']', depth + 1));
      return;
    }
    if (!isRecord(current)) {
      errors.push(path + ' must contain plain JSON values only.');
      return;
    }
    const keys = Object.keys(current);
    if (keys.length > MAX_OBJECT_KEYS) {
      errors.push(path + ' contains too many object keys.');
      return;
    }
    for (const key of keys) {
      if (DANGEROUS_KEYS.has(key)) {
        errors.push(path + ' contains a prohibited object key: ' + key + '.');
        continue;
      }
      visit(current[key], path + '.' + key, depth + 1);
    }
  }

  visit(value, '$', 0);
  return [...new Set(errors)];
}

function assertAllowedKeys(value, allowed, path, errors) {
  if (!isRecord(value)) return;
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) errors.push(path + ' contains unsupported field: ' + key + '.');
  }
}

function canonicalJson(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalJson).join(',') + ']';
  const keys = Object.keys(value).sort();
  return (
    '{' + keys.map((key) => JSON.stringify(key) + ':' + canonicalJson(value[key])).join(',') + '}'
  );
}

// Shared hash module: Web Crypto where available, the bit-identical portable
// SHA-256 outside a secure context (application served over plain http).
async function sha256Hex(text) {
  return sha256HexShared(text);
}

/** Risk model of a customization profile (null: the standard model), null when it is not usable. */
function riskModelOfProfile(context, profile) {
  if (typeof context.riskModelFor !== 'function') return context.riskModel || null;
  return context.riskModelFor(profile || null) || null;
}

/**
 * Context with the catalog a document or a file brings along (null: the shipped one), whatever the
 * open assessment uses. `context.catalogFor` reads and checks it, null when it is not usable.
 */
function contextForCatalog(context, content) {
  if (typeof context.catalogFor !== 'function') return context;
  return { ...context, catalog: context.catalogFor(content || null) || null };
}

function withoutIntegrity(file) {
  const copy = {};
  for (const key of Object.keys(file)) {
    if (key !== 'integrity') copy[key] = file[key];
  }
  return copy;
}

function createCatalogIndex(context = {}) {
  const catalog = isRecord(context.catalog) ? context.catalog : {};
  const threats = Array.isArray(catalog.threats) ? catalog.threats : [];
  // Retired threats (catalogue schema 3.1) stay known threat IDs: in the
  // runtime view they sit in `retiredThreats`, in a raw catalogue in `threats`
  // with `status: 'retired'`. A stored file that rated one keeps importing and
  // exporting; it is never re-mapped to the successor here.
  const retiredThreats = Array.isArray(catalog.retiredThreats) ? catalog.retiredThreats : [];
  const threatByAnyId = new Map();
  const threatByStableId = new Map();
  const controlById = new Map();

  for (const rawThreat of retiredThreats.length ? [...threats, ...retiredThreats] : threats) {
    if (!isRecord(rawThreat)) continue;
    const stableId = asString(rawThreat.id).trim();
    if (!stableId || threatByStableId.has(stableId)) continue;
    const number = positiveInteger(rawThreat.number, null);
    const threat = {
      raw: rawThreat,
      stableId,
      number,
      controls: [],
      retired: asString(rawThreat.status).trim() === 'retired',
    };
    threatByStableId.set(stableId, threat);
    threatByAnyId.set(stableId, threat);
    if (number) threatByAnyId.set(String(number), threat);

    const recommendedControls = Array.isArray(rawThreat.recommendedMitigations)
      ? rawThreat.recommendedMitigations
      : [];
    // Retired catalogue mitigations (schema 3.0) stay known control IDs, so a
    // stored file that planned one keeps importing and exporting.
    const retiredControls = Array.isArray(rawThreat.retiredMitigations)
      ? rawThreat.retiredMitigations
      : [];
    const controls = retiredControls.length
      ? [...recommendedControls, ...retiredControls]
      : recommendedControls;
    for (const rawControl of controls) {
      if (!isRecord(rawControl)) continue;
      const id = asString(rawControl.id).trim();
      if (!id) continue;
      const control = {
        id,
        threatId: stableId,
        labelKey: asString(rawControl.labelKey).trim(),
      };
      threat.controls.push(control);
      controlById.set(id, control);
    }
  }
  return { catalog, threats, threatByAnyId, threatByStableId, controlById };
}

function resolveControlLabel(control, context) {
  if (!control) return '';
  if (typeof context.resolveCatalogText !== 'function') return '';
  const value = context.resolveCatalogText(control.labelKey);
  return typeof value === 'string' ? value : '';
}

function exportProjectFields(project) {
  const output = copySelectedFields(project, PROJECT_KEYS);
  const profile = sanitizeStoredSystemProfile(
    isRecord(project) ? project[SYSTEM_PROFILE_STATE_KEY] : null,
  );
  if (profile) output[SYSTEM_PROFILE_STATE_KEY] = profile;
  return output;
}

function copySelectedFields(source, keys) {
  const output = {};
  const raw = isRecord(source) ? source : {};
  for (const key of keys) {
    if (!hasOwn(raw, key)) continue;
    const value = raw[key];
    if (typeof value === 'string' || typeof value === 'boolean') output[key] = value;
    else if (Array.isArray(value)) output[key] = jsonClone(value);
  }
  return output;
}

function isFiniteNumberValue(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function numberOrNull(value) {
  return isFiniteNumberValue(value) ? value : null;
}

// The decision whether an entry is user input is taken on the CANONICAL
// entry (normalizeEntry). Unsealed factory zeros without a positive relevance
// decision normalize to `null` and stay out of the file, while an explicit,
// sealed 0 (for example an assessed {s:0,lto:0,vf:0}) is input and must survive
// the round trip. Clearing writes explicit `null` keys; they are not input.
function hasAssessmentInput(raw, canonical) {
  if (!isRecord(raw)) return false;
  if (typeof canonical.relevant === 'boolean') return true;
  if (isFiniteNumberValue(canonical.s)) return true;
  for (const panelName of ['brutto', 'netto']) {
    const panel = isRecord(canonical[panelName]) ? canonical[panelName] : {};
    if (Object.values(panel).some(isFiniteNumberValue)) return true;
  }
  if (hasFiniteModelValue(canonical.modelValues)) return true;
  if (optionalString(raw.begruendung || raw.justification)) return true;
  if (optionalString(raw.neinBegruendung || raw.nonRelevanceJustification)) return true;
  if (optionalString(raw.massnahmen)) return true;
  if (Array.isArray(raw.plannedItems) && raw.plannedItems.length > 0) return true;
  return false;
}

// Canonical entries always carry `modelValues:{shared:{},inherent:{},residual:{}}`
// and clearing writes explicit `null` keys. Only a finite number (0 included) is input.
function hasFiniteModelValue(modelValues) {
  if (!isRecord(modelValues)) return false;
  return Object.values(modelValues).some(
    (bucket) => isRecord(bucket) && Object.values(bucket).some(isFiniteNumberValue),
  );
}

function copyGovernanceFields(raw, output) {
  for (const key of ['status', 'owner', 'dueDate']) {
    if (typeof raw[key] === 'string' && raw[key]) output[key] = raw[key];
  }
  if (typeof raw.evidence === 'string' && raw.evidence) output.evidence = raw.evidence;
  if (Array.isArray(raw.evidence)) {
    output.evidence = raw.evidence
      .filter((value) => typeof value === 'string' && value)
      .map(String);
  }
}

function exportPlannedItems(rawItems, threat, context, errors) {
  const items = Array.isArray(rawItems) ? rawItems : [];
  if (items.length > MAX_PLANNED_ITEMS) {
    errors.push(threat.stableId + ' contains too many planned mitigations.');
    return [];
  }
  return items
    .map((rawItem, index) => {
      const raw = isRecord(rawItem) ? rawItem : {};
      const source = raw.source === 'recommended' ? 'recommended' : 'custom';
      // A threat of another catalogue: its recommendations are not known here, their text is.
      if (source === 'custom' || threat.foreign || threat.stableId.startsWith('custom:')) {
        const text = optionalString(raw.text || raw.name || raw.title || raw.label);
        if (!text) return null;
        const output = { source: 'custom', text };
        if (typeof raw.controlId === 'string' && raw.controlId) output.controlId = raw.controlId;
        copyGovernanceFields(raw, output);
        return output;
      }

      // One resolver for every planned catalogue item:
      // controlId of the own threat, current DE/EN label, former label
      // (mitigation-former-labels.json), otherwise no resolution. Items
      // saved under a reworded label therefore still
      // export with their stable control ID instead of aborting the export.
      const resolvedId = resolveCatalogPlannedControlId(threat.raw, raw, {
        resolveText:
          typeof context.resolveCatalogText === 'function' ? context.resolveCatalogText : undefined,
      });
      const control = resolvedId
        ? threat.controls.find((candidate) => candidate.id === resolvedId) || null
        : null;
      if (!control) {
        errors.push(
          threat.stableId +
            ' planned mitigation #' +
            (index + 1) +
            ' cannot be resolved to a stable control ID.',
        );
        return null;
      }
      const output = { source: 'recommended', controlId: control.id };
      copyGovernanceFields(raw, output);
      return output;
    })
    .filter(Boolean);
}

// The seal of the assessment-state block covers every model-value key,
// including explicit `null` keys. The export therefore keeps all three buckets
// and every key verbatim (number | null); dropping a null key would break the
// seal and silently degrade an assessed entry on the next import.
function exportModelValues(canonicalModelValues) {
  const source = isRecord(canonicalModelValues) ? canonicalModelValues : {};
  const output = {};
  for (const bucketName of MODEL_VALUE_BUCKETS) {
    const bucket = isRecord(source[bucketName]) ? source[bucketName] : {};
    output[bucketName] = {};
    for (const [key, value] of Object.entries(bucket)) {
      output[bucketName][key] = numberOrNull(value);
    }
  }
  return output;
}

function exportAssessment(raw, canonical, threat, context, errors) {
  const input = isRecord(raw) ? raw : {};
  const output = {
    relevant: typeof canonical.relevant === 'boolean' ? canonical.relevant : null,
    s: numberOrNull(canonical.s),
    brutto: {
      lto: numberOrNull(canonical.brutto?.lto),
      vf: numberOrNull(canonical.brutto?.vf),
    },
    netto: {
      lto: numberOrNull(canonical.netto?.lto),
      vf: numberOrNull(canonical.netto?.vf),
    },
    justification: optionalString(input.begruendung ?? input.justification),
    nonRelevanceJustification: optionalString(
      input.neinBegruendung ?? input.nonRelevanceJustification,
    ),
    plannedItems: exportPlannedItems(input.plannedItems, threat, context, errors),
  };
  const mitigationNote = optionalString(input.massnahmen);
  if (mitigationNote) output.mitigationNote = mitigationNote;
  output.modelValues = exportModelValues(canonical.modelValues);
  output.assessmentState = jsonClone(canonical.assessmentState);
  return output;
}

function exportCustomThreats(rawThreats) {
  const source = Array.isArray(rawThreats) ? rawThreats : [];
  if (source.length > PORTABLE_CUSTOM_THREAT_SAFETY_LIMIT) {
    throw new Error(
      `Project file exceeds the safety limit of ${PORTABLE_CUSTOM_THREAT_SAFETY_LIMIT} custom threats.`,
    );
  }
  return source.map((rawThreat) => {
    const raw = isRecord(rawThreat) ? rawThreat : {};
    const id = positiveInteger(raw.id || raw.number, null);
    if (!id) throw new Error('A custom threat is missing its numeric ID.');
    const output = {
      id,
      name: optionalString(raw.name),
      phaseId: optionalString(raw.phaseId || raw.phase),
      type: optionalString(raw.type || raw.riskType) || 'tech',
      desc: optionalString(raw.desc || raw.description),
      mit: Array.isArray(raw.mit)
        ? raw.mit.filter((value) => typeof value === 'string' && value).map(String)
        : [],
    };
    for (const key of [
      'owasp',
      'nist',
      'mitre',
      'eu_ai_act',
      'iso42001',
      'iso27001',
      'bsi',
      'biml',
    ]) {
      const value = optionalString(raw[key]);
      if (value && value !== 'N/A') output[key] = value;
    }
    return output;
  });
}

function stableThreatIdFor(rawId, index, customThreatIds) {
  const key = String(rawId || '').trim();
  const threat = index.threatByAnyId.get(key);
  if (threat) return threat.stableId;
  const numeric = positiveInteger(key, null);
  if (numeric && customThreatIds.has(numeric)) return 'custom:' + numeric;
  return '';
}

function exportAssessments(combinedState, index, customThreats, context) {
  const source = isRecord(combinedState.assessments) ? combinedState.assessments : {};
  const customIds = new Set(customThreats.map((item) => item.id));
  const output = {};
  const errors = [];

  for (const [rawId, rawAssessment] of Object.entries(source)) {
    // normalizeEntry applies the alias rule, the seal check and the fail-closed
    // migration; the exported values and block are exactly what the resolver
    // reads, so the file round trip is status-identical.
    const canonical = isRecord(rawAssessment) ? normalizeEntry(rawAssessment) : null;
    if (!canonical || !hasAssessmentInput(rawAssessment, canonical)) continue;
    const stableId = stableThreatIdFor(rawId, index, customIds);
    if (!stableId) {
      errors.push('Assessment references an unknown threat ID: ' + rawId + '.');
      continue;
    }
    const threat = stableId.startsWith('custom:')
      ? { stableId, controls: [] }
      : index.threatByStableId.get(stableId);
    output[stableId] = exportAssessment(rawAssessment, canonical, threat, context, errors);
  }
  if (Object.keys(output).length > MAX_ASSESSMENTS) {
    errors.push('Project contains too many threat assessments.');
  }
  if (errors.length) throw new Error(errors.join(' '));
  return output;
}

function exportTrackedMitigations(items, index, customThreatIds) {
  const source = Array.isArray(items) ? items : [];
  if (source.length > MAX_TRACKED_MITIGATIONS) {
    throw new Error('Project contains too many tracked mitigations.');
  }
  return source.map((rawItem) => {
    const raw = isRecord(rawItem) ? rawItem : {};
    const threatIds = (Array.isArray(raw.threats) ? raw.threats : [])
      .map((id) => stableThreatIdFor(id, index, customThreatIds))
      .filter(Boolean);
    return {
      id: optionalString(raw.id),
      name: optionalString(raw.name),
      owner: optionalString(raw.verantwortlich || raw.owner),
      dueDate: optionalString(raw.faellig || raw.fällig || raw.dueDate),
      status: optionalString(raw.status) || 'offen',
      threatIds: [...new Set(threatIds)],
    };
  });
}

// The measure register (canonical measure model). Returns null for an empty
// register so such a project keeps its previous file form. Threat links are
// written with stable threat IDs, like every other threat reference in the
// file; a link to a threat this catalogue does not know is left out.
function exportMeasures(rawMeasures, index, customThreatIds) {
  const raw = isRecord(rawMeasures) ? rawMeasures : {};
  const source = Array.isArray(raw.items) ? raw.items : [];
  if (!source.length) return null;
  if (source.length > MAX_TRACKED_MITIGATIONS) {
    throw new Error('Project contains too many measures.');
  }
  const items = source.map((rawItem) => {
    const measure = normalizeMeasure(rawItem);
    measure.links = measure.links
      .map((link) => {
        if (link.type !== 'threat') return link;
        const stableId = stableThreatIdFor(link.threatId, index, customThreatIds);
        return stableId ? { type: 'threat', threatId: stableId } : null;
      })
      .filter(Boolean);
    return measure;
  });
  const idCounter = Number(raw.idCounter);
  return jsonClone({
    schemaVersion: MEASURES_BLOCK_SCHEMA_VERSION,
    idCounter: Number.isInteger(idCounter) && idCounter >= 0 ? idCounter : 0,
    items,
  });
}

function exportVersioning(rawVersioning) {
  const raw = isRecord(rawVersioning) ? rawVersioning : {};
  const history = Array.isArray(raw.history) ? raw.history : [];
  if (history.length > MAX_VERSION_HISTORY) throw new Error('Version history is too long.');
  return {
    major: positiveInteger(raw.major, 1),
    minor: Math.max(0, Number.isInteger(Number(raw.minor)) ? Number(raw.minor) : 0),
    current: optionalString(raw.current),
    history: history.map((rawItem) => ({
      num: optionalString(rawItem?.num),
      date: optionalString(rawItem?.date),
      note: optionalString(rawItem?.note),
    })),
  };
}

function exportEuAiAct(rawState) {
  const raw = isRecord(rawState) ? rawState : {};
  const flowchart = isRecord(raw.flowchart) ? raw.flowchart : {};
  const answers = isRecord(raw.answers)
    ? raw.answers
    : isRecord(raw.classificationQuestions)
      ? raw.classificationQuestions
      : isRecord(flowchart.answers)
        ? flowchart.answers
        : {};
  const rawProductLawContext = isRecord(raw.productLawContext)
    ? raw.productLawContext
    : isRecord(flowchart.productLawContext)
      ? flowchart.productLawContext
      : {};
  const productLawContext = {
    schemaVersion: optionalString(rawProductLawContext.schemaVersion),
    selectedLawIds: (Array.isArray(rawProductLawContext.selectedLawIds)
      ? rawProductLawContext.selectedLawIds
      : []
    )
      .filter((value) => typeof value === 'string' && value.trim())
      .map((value) => value.trim()),
    relationship:
      typeof rawProductLawContext.relationship === 'string'
        ? rawProductLawContext.relationship
        : null,
    safetyFunction:
      typeof rawProductLawContext.safetyFunction === 'string'
        ? rawProductLawContext.safetyFunction
        : null,
    failureEndangersHealthSafety:
      typeof rawProductLawContext.failureEndangersHealthSafety === 'string'
        ? rawProductLawContext.failureEndangersHealthSafety
        : null,
    thirdPartyAssessmentReason:
      typeof rawProductLawContext.thirdPartyAssessmentReason === 'string'
        ? rawProductLawContext.thirdPartyAssessmentReason
        : null,
  };
  const assessmentAsOf = optionalString(raw.assessmentAsOf || raw.legalAsOf);
  // Later answers kept while the check is open at an added question travel with the others.
  const keptAnswers = Object.fromEntries(
    (Array.isArray(raw.retainedAnswers) ? raw.retainedAnswers : [])
      .filter((entry) => entry && !hasOwn(answers, entry.questionId))
      .map((entry) => [entry.questionId, entry.answer]),
  );
  const allAnswers = { ...keptAnswers, ...answers };
  // The revision is stated only where it decides how an answer is read.
  const answerNeedsRevision =
    questionToConfirmAgain(
      Object.entries(allAnswers).map(([questionId, answer]) => ({ questionId, answer })),
      1,
    ) !== null;
  const questionnaireRevision = questionnaireRevisionOf(raw);
  return {
    answers: jsonClone(allAnswers),
    ...(answerNeedsRevision && questionnaireRevision > 1 ? { questionnaireRevision } : {}),
    ...(assessmentAsOf ? { assessmentAsOf } : {}),
    ...(productLawContext.selectedLawIds.length > 0 ||
    Object.values(productLawContext).some((value) => typeof value === 'string' && value)
      ? { productLawContext }
      : {}),
  };
}

function exportEuAiActCompliance(combinedState, options = {}) {
  const aiact = isRecord(combinedState.euAiAct)
    ? combinedState.euAiAct
    : isRecord(combinedState.aiact)
      ? combinedState.aiact
      : {};
  const checks = isRecord(combinedState.euComplianceChecks)
    ? combinedState.euComplianceChecks
    : isRecord(combinedState.euCompliance)
      ? combinedState.euCompliance
      : isRecord(aiact.complianceChecks)
        ? aiact.complianceChecks
        : {};
  const schemaVersion = optionalString(
    combinedState.euComplianceKeySchemaVersion || aiact.complianceKeySchemaVersion,
  );
  const orphans = Array.isArray(combinedState.euComplianceCheckOrphans)
    ? combinedState.euComplianceCheckOrphans
    : Array.isArray(aiact.complianceCheckOrphans)
      ? aiact.complianceCheckOrphans
      : [];
  const migrated = migrateEuAiActComplianceChecks({ checks, schemaVersion, orphans });
  const evidenceSource = isRecord(combinedState.euComplianceEvidence)
    ? combinedState.euComplianceEvidence
    : isRecord(aiact.complianceEvidence)
      ? aiact.complianceEvidence
      : {};
  const evidence = Object.fromEntries(
    Object.entries(evidenceSource)
      .slice(0, 2000)
      .map(([key, value]) => [
        String(key || '')
          .trim()
          .slice(0, 256),
        typeof value === 'string' ? value.slice(0, 20000) : '',
      ])
      .filter(([key, value]) => key && value.trim()),
  );
  const declaredAttestationSchema = optionalString(
    combinedState.euComplianceAttestationSchemaVersion ||
      combinedState.complianceAttestationSchemaVersion ||
      aiact.complianceAttestationSchemaVersion,
  );
  const attestationSource = isRecord(combinedState.euComplianceCheckAttestations)
    ? combinedState.euComplianceCheckAttestations
    : isRecord(combinedState.complianceCheckAttestations)
      ? combinedState.complianceCheckAttestations
      : isRecord(aiact.complianceCheckAttestations)
        ? aiact.complianceCheckAttestations
        : {};
  const attestations =
    declaredAttestationSchema === EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
      ? Object.fromEntries(
          Object.entries(
            normalizeEuAiActComplianceCheckAttestations(attestationSource, {
              now: resolveComplianceAttestationClock(options.now),
            }),
          ).filter(([key]) => migrated.checks[key] === true),
        )
      : {};
  return {
    checks: jsonClone(migrated.checks),
    schemaVersion: migrated.schemaVersion,
    orphans: jsonClone(migrated.orphans),
    evidence,
    attestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    attestations: jsonClone(attestations),
  };
}

function exportGdpr(rawState) {
  const raw = isRecord(rawState) ? rawState : {};
  const exported = {
    answers: jsonClone(isRecord(raw.answers) ? raw.answers : {}),
    sectionAnswers: jsonClone(isRecord(raw.sectionAnswers) ? raw.sectionAnswers : {}),
    comments: jsonClone(isRecord(raw.comments) ? raw.comments : {}),
    currentSection:
      typeof raw.currentSection === 'string' || typeof raw.currentSection === 'number'
        ? raw.currentSection
        : '',
    section: optionalString(raw.section),
  };
  // GDPR obligation attestations (gdpr__ controls with status and evidence
  // text) travel like the EU AI Act compliance checks; the block is written
  // only when it has entries.
  const compliance = isRecord(raw.compliance) ? raw.compliance : null;
  if (compliance && Object.keys(isRecord(compliance.controls) ? compliance.controls : {}).length) {
    exported.compliance = jsonClone(compliance);
  }
  const restorePoints = normalizeGdprRestorePoints(raw.restorePoints);
  if (restorePoints.length) exported.restorePoints = restorePoints;
  // Completion values travel only for a completed check, so a completed GDPR
  // Check stays completed after export and import.
  const finalizedAt = optionalString(raw.finalizedAt);
  if (finalizedAt && !Number.isNaN(Date.parse(finalizedAt))) {
    exported.finalizedAt = finalizedAt;
    if (isGdprFingerprint(raw.finalizedFingerprint)) {
      exported.finalizedFingerprint = raw.finalizedFingerprint;
    }
    if (
      Number.isFinite(Number(raw.totalScore)) &&
      raw.totalScore !== null &&
      raw.totalScore !== ''
    ) {
      exported.totalScore = Math.max(0, Math.min(100, Number(raw.totalScore)));
    }
    if (GDPR_RISK_LEVELS.has(optionalString(raw.riskLevel))) {
      exported.riskLevel = optionalString(raw.riskLevel);
    }
    if (isRecord(raw.sectionScores)) {
      const sectionScores = {};
      for (const [sectionId, entry] of Object.entries(raw.sectionScores)) {
        if (!isRecord(entry) || DANGEROUS_KEYS.has(sectionId)) continue;
        const score = Number(entry.score);
        if (!Number.isFinite(score)) continue;
        const normalized = { score: Math.max(0, Math.min(100, score)) };
        if (Number.isFinite(Number(entry.weight))) normalized.weight = Number(entry.weight);
        if (entry.status === 'complete' || entry.status === 'incomplete') {
          normalized.status = entry.status;
        }
        sectionScores[sectionId] = normalized;
      }
      if (Object.keys(sectionScores).length) exported.sectionScores = sectionScores;
    }
  }
  return exported;
}

function validateGdprCompletion(gdpr, errors) {
  if (!isRecord(gdpr)) return;
  const hasAnyCompletionKey = GDPR_COMPLETION_KEYS.some((key) => hasOwn(gdpr, key));
  if (!hasAnyCompletionKey) return;
  if (!optionalString(gdpr.finalizedAt) || Number.isNaN(Date.parse(gdpr.finalizedAt))) {
    errors.push('gdpr.finalizedAt must be a valid ISO-8601 timestamp.');
  }
  if (hasOwn(gdpr, 'totalScore')) {
    const value = gdpr.totalScore;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
      errors.push('gdpr.totalScore must be a number from 0 to 100.');
    }
  }
  if (hasOwn(gdpr, 'finalizedFingerprint') && !isGdprFingerprint(gdpr.finalizedFingerprint)) {
    errors.push('gdpr.finalizedFingerprint must be a1: followed by 16 hexadecimal digits.');
  }
  if (hasOwn(gdpr, 'riskLevel') && !GDPR_RISK_LEVELS.has(gdpr.riskLevel)) {
    errors.push('gdpr.riskLevel is not a supported value.');
  }
  if (hasOwn(gdpr, 'sectionScores')) {
    if (!isRecord(gdpr.sectionScores)) {
      errors.push('gdpr.sectionScores must be an object.');
      return;
    }
    for (const [sectionId, entry] of Object.entries(gdpr.sectionScores)) {
      const path = 'gdpr.sectionScores.' + sectionId;
      if (!isRecord(entry)) {
        errors.push(path + ' must be an object.');
        continue;
      }
      assertAllowedKeys(entry, GDPR_SECTION_SCORE_KEYS, path, errors);
      if (typeof entry.score !== 'number' || !Number.isFinite(entry.score)) {
        errors.push(path + '.score must be a finite number.');
      }
      if (
        hasOwn(entry, 'weight') &&
        (typeof entry.weight !== 'number' || !Number.isFinite(entry.weight))
      ) {
        errors.push(path + '.weight must be a finite number.');
      }
      if (hasOwn(entry, 'status') && entry.status !== 'complete' && entry.status !== 'incomplete') {
        errors.push(path + '.status must be complete or incomplete.');
      }
    }
  }
}

function validateGdprRestorePoints(gdpr, errors) {
  if (!isRecord(gdpr) || !hasOwn(gdpr, 'restorePoints')) return;
  if (
    !Array.isArray(gdpr.restorePoints) ||
    gdpr.restorePoints.length > GDPR_RESTORE_POINT_MAX ||
    !gdpr.restorePoints.every(isRecord)
  ) {
    errors.push(`gdpr.restorePoints must be a list of at most ${GDPR_RESTORE_POINT_MAX} objects.`);
  }
}

function exportFria(rawState) {
  const normalized = normalizeFriaSlice(isRecord(rawState) ? rawState : {});
  return {
    fields: normalized.fields,
    updatedAt: normalized.updatedAt,
    dsfaComplement: normalized.dsfaComplement,
    dataProtectionImpactAssessment: normalized.dataProtectionImpactAssessment,
  };
}

function exportEvidence(rawState) {
  const raw = isRecord(rawState) ? rawState : {};
  const output = {};
  for (const [anchor, rawEntry] of Object.entries(raw)) {
    const refs = Array.isArray(rawEntry?.refs) ? rawEntry.refs : [];
    const normalized = refs
      .map((rawRef) => {
        if (!isRecord(rawRef)) return null;
        const reference = optionalString(rawRef.reference || rawRef.uri || rawRef.ref);
        if (!reference) return null;
        return {
          id: optionalString(rawRef.id),
          kind: optionalString(rawRef.kind) || 'other',
          label: optionalString(rawRef.label),
          reference,
          hash: optionalString(rawRef.hash),
        };
      })
      .filter(Boolean);
    if (normalized.length) output[anchor] = { refs: normalized };
  }
  return output;
}

function stableProfileThreatId(rawId, index) {
  const key = String(rawId || '').trim();
  if (!key) return '';
  const threat = index.threatByAnyId.get(key);
  return threat ? threat.stableId : '';
}

function stableProfileThreatIds(values, index, errors, path) {
  const output = [];
  for (const value of Array.isArray(values) ? values : []) {
    const stableId = stableProfileThreatId(value, index);
    if (!stableId) {
      errors.push(path + ' references an unknown threat ID: ' + String(value) + '.');
      continue;
    }
    if (!output.includes(stableId)) output.push(stableId);
  }
  return output;
}

function exportThreatProfile(rawState, index, path = 'threatProfile') {
  const raw = isRecord(rawState) ? rawState : {};
  const selection = isRecord(raw.selection) ? raw.selection : {};
  const result = isRecord(raw.result) ? raw.result : raw;
  const errors = [];
  const includedThreatIds = stableProfileThreatIds(
    result.includedThreatIds,
    index,
    errors,
    path + '.includedThreatIds',
  );
  const optionalThreatIds = stableProfileThreatIds(
    result.optionalThreatIds,
    index,
    errors,
    path + '.optionalThreatIds',
  );
  const hiddenThreatIds = stableProfileThreatIds(
    result.hiddenThreatIds,
    index,
    errors,
    path + '.hiddenThreatIds',
  );
  const hasSelection =
    includedThreatIds.length > 0 || optionalThreatIds.length > 0 || hiddenThreatIds.length > 0;
  const applied =
    hasSelection &&
    (raw.applied === true || selection.applied === true || raw.status === 'applied');
  const overrides = {};
  const rawOverrides = isRecord(selection.overrides)
    ? selection.overrides
    : isRecord(result.manualOverrides)
      ? result.manualOverrides
      : {};
  for (const [rawId, decision] of Object.entries(rawOverrides)) {
    const stableId = stableProfileThreatId(rawId, index);
    if (!stableId) {
      errors.push(path + '.overrides references an unknown threat ID: ' + rawId + '.');
      continue;
    }
    if (!PROFILE_DECISIONS.has(decision)) {
      errors.push(path + '.overrides.' + stableId + ' has an unsupported decision.');
      continue;
    }
    overrides[stableId] = decision;
  }
  if (errors.length) throw new Error(errors.join(' '));
  return {
    applied,
    appliedAt: applied
      ? optionalString(raw.appliedAt || selection.appliedAt || result.appliedAt || raw.updatedAt)
      : '',
    systemTypes: (Array.isArray(selection.systemTypes)
      ? selection.systemTypes
      : Array.isArray(result.selectedSystemTypes)
        ? result.selectedSystemTypes
        : []
    )
      .filter((value) => typeof value === 'string' && value)
      .map(String),
    profileIds: (Array.isArray(result.profileIds) ? result.profileIds : [])
      .filter((value) => typeof value === 'string' && value)
      .map(String),
    overrides,
    includedThreatIds,
    optionalThreatIds,
    hiddenThreatIds,
  };
}

function exportComparisonCustomThreats(rawThreats) {
  return exportCustomThreats(rawThreats).map(({ id, name, phaseId, type, desc, mit, biml }) => ({
    id,
    name,
    phaseId,
    type,
    desc,
    mit,
    ...(biml ? { biml } : {}),
  }));
}

/** Own copy of the index in which the threats of a baseline stand under their own numbers. */
function comparisonIndex(index, entries) {
  const threatByAnyId = new Map(index.threatByAnyId);
  const threatByStableId = new Map(index.threatByStableId);
  for (const { stableId, number, raw, foreign } of entries) {
    const threat = foreign
      ? { raw, stableId, number, controls: [], retired: false, foreign: true }
      : index.threatByStableId.get(stableId);
    threatByStableId.set(stableId, threat);
    threatByAnyId.set(stableId, threat);
    if (number) threatByAnyId.set(String(number), threat);
  }
  return { ...index, threatByAnyId, threatByStableId };
}

function exportComparisonThreat({ raw, stableId, number }) {
  const texts = isRecord(raw.texts?.name)
    ? { name: { de: optionalString(raw.texts.name.de), en: optionalString(raw.texts.name.en) } }
    : null;
  return {
    id: stableId,
    number,
    name: optionalString(raw.name),
    nameKey: optionalString(raw.nameKey),
    descriptionKey: optionalString(raw.descriptionKey || raw.descKey),
    phaseId: optionalString(raw.phaseId),
    riskType: optionalString(raw.riskType),
    ...(texts ? { texts } : {}),
  };
}

/** Threats of the current catalog among the given IDs that are not the shipped ones. */
function threatsUnlikeShipped(threatIds, index, context) {
  if (!isRecord(context.shippedCatalog)) return [];
  const shipped = createCatalogIndex({ catalog: context.shippedCatalog });
  return threatIds
    .map((id) => index.threatByStableId.get(id))
    .filter((threat) => {
      const known = threat && shipped.threatByStableId.get(threat.stableId);
      return threat && (!known || !isSameThreat(known.raw, threat.raw));
    })
    .sort((a, b) => (a.stableId < b.stableId ? -1 : 1));
}

/** The threats a file describes itself, as index entries. */
function describedThreats(threats) {
  return (Array.isArray(threats) ? threats : []).filter(isRecord).map((raw) => ({
    stableId: raw.id,
    number: raw.number,
    raw: { ...jsonClone(raw), stableId: raw.id },
    foreign: true,
  }));
}

/**
 * IDs that mean another threat in this catalog than in the file. A threat the file does not describe
 * is the shipped one.
 */
function threatsOfAnotherCatalog(file, threatIds, index, context) {
  const described = new Map(describedThreats(file.catalog?.threats).map((x) => [x.stableId, x]));
  const shipped = isRecord(context.shippedCatalog)
    ? createCatalogIndex({ catalog: context.shippedCatalog })
    : null;
  return threatIds.filter((id) => {
    const here = index.threatByStableId.get(id);
    const there = described.get(id) || shipped?.threatByStableId.get(id);
    return here && there && !isSameThreat(here.raw, there.raw);
  });
}

function exportComparison(rawState, fullIndex, context) {
  const compare = isRecord(rawState) ? rawState : {};
  const baseline = isRecord(compare.baselineData) ? compare.baselineData : null;
  if (!baseline || !isRecord(baseline.threats)) return { baseline: null };

  const customThreats = exportComparisonCustomThreats(baseline.customThreats);
  const baselineCatalog = Array.isArray(baseline.baselineCatalog) ? baseline.baselineCatalog : [];
  const entries = new Map();
  for (const raw of baselineCatalog) {
    if (!isRecord(raw) || raw.custom === true) continue;
    const number = positiveInteger(raw.number, null) || positiveInteger(raw.id, null);
    const stableId =
      [raw.stableId, raw.id].map(optionalString).find((id) => /^T-\d{3,}$/.test(id)) ||
      (number ? 'T-' + String(number).padStart(3, '0') : '');
    if (!stableId) {
      throw new Error('comparison.baseline.catalogThreatIds references an invalid threat ID.');
    }
    if (entries.has(stableId)) continue;
    const known = fullIndex.threatByStableId.get(stableId);
    entries.set(stableId, {
      stableId,
      number: number || known?.number || Number(stableId.slice(2)),
      raw,
      foreign: !known || !isSameThreat(known.raw, raw),
    });
  }
  const index = comparisonIndex(fullIndex, entries.values());
  const catalogThreats = [...entries.values()].filter((entry) => entry.foreign);
  const assessments = exportAssessments(
    { assessments: baseline.threats },
    index,
    customThreats,
    context,
  );
  if (!Object.keys(assessments).length) return { baseline: null };

  const profile = exportThreatProfile(
    baseline.threatProfileSelection,
    index,
    'comparison.baseline.threatProfile',
  );
  const catalogThreatIds = [...entries.values()]
    .filter((entry) => !entry.foreign)
    .map((entry) => entry.stableId);
  if (!entries.size) {
    const selectedIds = [
      ...profile.includedThreatIds,
      ...profile.optionalThreatIds,
      ...profile.hiddenThreatIds,
    ];
    const fallbackIds = selectedIds.length
      ? selectedIds
      : [...index.threatByStableId.values()]
          .filter((threat) => !threat.retired)
          .map((threat) => threat.stableId);
    catalogThreatIds.push(...new Set(fallbackIds));
  }

  const baselineRiskModel = isRecord(baseline.riskModel) ? baseline.riskModel : context.riskModel;
  const riskModel = {
    id: optionalString(baselineRiskModel?.id),
    version: optionalString(baselineRiskModel?.version || baselineRiskModel?.schemaVersion),
    schemaVersion: optionalString(baselineRiskModel?.schemaVersion || baselineRiskModel?.version),
    canonicalHash: optionalString(baselineRiskModel?.canonicalHash),
  };

  return {
    baseline: {
      riskModel,
      projectName: optionalString(baseline.projectName),
      version: optionalString(baseline.version),
      systemType: optionalString(baseline.systemType),
      deploymentPhase: optionalString(baseline.deploymentPhase),
      userGroup: optionalString(baseline.userGroup),
      owner: optionalString(baseline.owner),
      appId: optionalString(baseline.appId),
      grcId: optionalString(baseline.grcId),
      description: optionalString(baseline.description),
      exportDate: optionalString(baseline.exportDate),
      catalogVersion: optionalString(baseline.catalogVersion),
      catalogThreatIds,
      ...(catalogThreats.length
        ? { catalogThreats: catalogThreats.map(exportComparisonThreat) }
        : {}),
      assessments,
      customThreats,
      threatProfile: profile,
    },
  };
}

function resolveProjectVersion(combinedState) {
  const direct = optionalString(combinedState.docVersion);
  if (direct) return direct;
  const versioning = isRecord(combinedState.versioning) ? combinedState.versioning : {};
  if (optionalString(versioning.current)) return versioning.current;
  return (
    'v' + positiveInteger(versioning.major, 1) + '.' + Math.max(0, Number(versioning.minor) || 0)
  );
}

function metadataFromOptions(options) {
  const catalog = isRecord(options.catalog) ? options.catalog : {};
  const riskModel = isRecord(options.riskModel) ? options.riskModel : {};
  return {
    catalog: {
      id: optionalString(catalog.id || catalog.catalogId),
      version: optionalString(catalog.version),
      fingerprint: optionalString(catalog.fingerprint),
    },
    riskModel: {
      id: optionalString(riskModel.id),
      version: optionalString(riskModel.version || riskModel.schemaVersion),
      schemaVersion: optionalString(riskModel.schemaVersion || riskModel.version),
      canonicalHash: optionalString(riskModel.canonicalHash),
    },
  };
}

export async function buildRkfProjectFile(combinedState, options = {}) {
  if (!isRecord(combinedState)) throw new TypeError('Combined assessment state must be an object.');
  const securityErrors = inspectJsonValue(combinedState);
  if (securityErrors.length) throw new Error(securityErrors[0]);

  let ownCatalog = combinedState.threatCatalog || combinedState.baseCatalog || null;
  let { catalog } = contextForCatalog(options, ownCatalog);
  if (ownCatalog && !catalog) {
    // Not readable: the application shows the shipped catalog then, and the file follows it.
    ownCatalog = null;
    catalog = contextForCatalog(options, null).catalog;
  }
  const context = {
    catalog: isRecord(catalog) ? catalog : {},
    riskModel: isRecord(options.riskModel) ? options.riskModel : {},
    resolveCatalogText: options.resolveCatalogText,
  };
  const index = createCatalogIndex(context);
  // The profile travels when it is the one behind the risk model of the assessment.
  const profile = combinedState.customizationProfile || null;
  const profileModel = profile && riskModelOfProfile(options, profile);
  const ownProfile =
    profileModel && profileModel.canonicalHash === options.riskModel?.canonicalHash ? profile : null;
  const customThreats = exportCustomThreats(combinedState.customThreats);
  const customThreatIds = new Set(customThreats.map((item) => item.id));
  const metadata = metadataFromOptions({ ...options, catalog });
  const exportedAt = optionalString(options.exportedAt) || new Date().toISOString();
  const euCompliance = exportEuAiActCompliance(combinedState, { now: exportedAt });
  const gdpr = exportGdpr(combinedState.gdpr);
  const measures = exportMeasures(combinedState.measures, index, customThreatIds);

  const file = {
    format: RKF_PROJECT_FORMAT,
    schemaVersion: RKF_PROJECT_SCHEMA_VERSION,
    minReaderVersion: RKF_PROJECT_MIN_READER_VERSION,
    capabilities: [...RKF_PROJECT_CAPABILITIES],
    exportedAt,
    appVersion: optionalString(options.appVersion || combinedState.appVersion) || 'unknown',
    locale: optionalString(options.locale) || 'en',
    projectVersion: resolveProjectVersion(combinedState),
    catalog: metadata.catalog,
    riskModel: metadata.riskModel,
    system: copySelectedFields(combinedState.system, SYSTEM_KEYS),
    project: exportProjectFields(combinedState.project),
    iso: {
      iso27001: combinedState.iso?.iso27001 === true,
      iso42001: combinedState.iso?.iso42001 === true,
      ...(Object.prototype.hasOwnProperty.call(combinedState.iso || {}, 'iso27701')
        ? { iso27701: combinedState.iso.iso27701 === true }
        : {}),
      ...(Object.prototype.hasOwnProperty.call(combinedState.iso || {}, 'iec62443')
        ? { iec62443: combinedState.iso.iec62443 === true }
        : {}),
    },
    versioning: exportVersioning(combinedState.versioning),
    threatProfile: exportThreatProfile(
      isRecord(combinedState.threatProfileState)
        ? combinedState.threatProfileState
        : combinedState.threatProfileSelection,
      index,
    ),
    comparison: exportComparison(combinedState.compare, index, context),
    assessments: exportAssessments(combinedState, index, customThreats, context),
    customThreats,
    trackedMitigations: exportTrackedMitigations(combinedState.massnTrack, index, customThreatIds),
    ...(measures ? { measures } : {}),
    euAiAct: exportEuAiAct(combinedState.euAiAct),
    euComplianceChecks: euCompliance.checks,
    euComplianceKeySchemaVersion: euCompliance.schemaVersion,
    euComplianceCheckOrphans: euCompliance.orphans,
    euComplianceEvidence: euCompliance.evidence,
    euComplianceAttestationSchemaVersion: euCompliance.attestationSchemaVersion,
    euComplianceCheckAttestations: euCompliance.attestations,
    gdpr,
    fria: exportFria(combinedState.fria),
    evidence: exportEvidence(combinedState.evidence),
    counters: {
      customThreat: positiveInteger(combinedState.customIdCounter, 101),
      trackedMitigation: positiveInteger(combinedState.massnIdCounter, 1),
    },
  };

  const ownThreats = threatsUnlikeShipped(collectFileReferences(file).threatIds, index, options);
  if (ownThreats.length) file.catalog.threats = ownThreats.map(exportComparisonThreat);
  if (ownCatalog && options.catalogFor) file.catalog.content = jsonClone(ownCatalog);

  if (ownProfile) file.customizationProfile = jsonClone(ownProfile);

  if (isRecord(combinedState.aiProposals)) {
    file.aiProposals = jsonClone(combinedState.aiProposals);
    file.capabilities.push('threat-proposals.v1');
  }
  // An application without this capability refuses the file instead of losing decisions silently.
  if (hasOversight(combinedState.oversight)) {
    // Like ratings and measures, the block refers to threats by their stable IDs in a file.
    // A decision on a threat that is gone stays readable in the history.
    file.oversight = moveDecisions(
      normalizeOversight(combinedState.oversight),
      (key) => stableThreatIdFor(key, index, customThreatIds),
      { now: file.exportedAt },
    );
    file.capabilities.push(OVERSIGHT_CAPABILITY);
  }
  const validationBeforeHash = validateRkfProjectFile({
    ...file,
    integrity: { algorithm: 'SHA-256', payloadHash: '0'.repeat(64) },
  });
  if (!validationBeforeHash.valid) throw new Error(validationBeforeHash.errors.join(' '));
  file.integrity = {
    algorithm: 'SHA-256',
    payloadHash: await sha256Hex(canonicalJson(file)),
  };
  if (utf8Length(JSON.stringify(file)) > RKF_PROJECT_FILE_MAX_BYTES) {
    throw new Error('Project file exceeds the maximum supported size.');
  }
  return file;
}

function validateMetadata(value, allowedKeys, path, errors) {
  if (!isRecord(value)) {
    errors.push(path + ' must be an object.');
    return;
  }
  assertAllowedKeys(value, allowedKeys, path, errors);
}

function isAxisValue(value) {
  return isFiniteNumberValue(value) || value === null;
}

function validateModelValues(value, path, errors) {
  if (!isRecord(value)) {
    errors.push(path + ' must be an object.');
    return;
  }
  assertAllowedKeys(value, new Set(MODEL_VALUE_BUCKETS), path, errors);
  for (const bucketName of MODEL_VALUE_BUCKETS) {
    const bucket = value[bucketName];
    if (!isRecord(bucket)) {
      errors.push(path + '.' + bucketName + ' must be an object.');
      continue;
    }
    for (const [key, axisValue] of Object.entries(bucket)) {
      if (!isAxisValue(axisValue)) {
        errors.push(path + '.' + bucketName + '.' + key + ' must be a finite number or null.');
      }
    }
  }
}

function validateAssessmentEntry(id, entry, errors, basePath = 'assessments') {
  const entryPath = basePath + '.' + id;
  if (!isRecord(entry)) {
    errors.push(entryPath + ' must be an object.');
    return;
  }
  // Every entry carries the assessment-state block and `number | null` axes.
  assertAllowedKeys(entry, ASSESSMENT_KEYS, entryPath, errors);
  if (!(entry.relevant === null || typeof entry.relevant === 'boolean')) {
    errors.push(entryPath + '.relevant must be boolean or null.');
  }
  if (!isAxisValue(entry.s)) {
    errors.push(entryPath + '.s must be a finite number or null.');
  }
  for (const panelName of ['brutto', 'netto']) {
    const panel = entry[panelName];
    if (!isRecord(panel)) {
      errors.push(entryPath + '.' + panelName + ' must be an object.');
      continue;
    }
    assertAllowedKeys(panel, new Set(['lto', 'vf']), entryPath + '.' + panelName, errors);
    for (const axis of ['lto', 'vf']) {
      if (!isAxisValue(panel[axis])) {
        errors.push(entryPath + '.' + panelName + '.' + axis + ' must be numeric or null.');
      }
    }
  }
  validateModelValues(entry.modelValues, entryPath + '.modelValues', errors);
  if (!validateAssessmentStateBlock(entry.assessmentState)) {
    errors.push(
      entryPath + '.assessmentState must be a complete threat-assessment-state.v1 block.',
    );
  }
  if (!Array.isArray(entry.plannedItems)) {
    errors.push(entryPath + '.plannedItems must be an array.');
  } else {
    if (entry.plannedItems.length > MAX_PLANNED_ITEMS) {
      errors.push(entryPath + ' contains too many planned mitigations.');
    }
    entry.plannedItems.forEach((item, index) => {
      const path = entryPath + '.plannedItems[' + index + ']';
      if (!isRecord(item)) {
        errors.push(path + ' must be an object.');
        return;
      }
      assertAllowedKeys(item, PLANNED_ITEM_KEYS, path, errors);
      if (item.source === 'recommended') {
        if (!optionalString(item.controlId)) errors.push(path + ' requires controlId.');
        if (hasOwn(item, 'text')) errors.push(path + ' must not duplicate bundled control text.');
      } else if (item.source === 'custom') {
        if (!optionalString(item.text)) errors.push(path + ' requires custom text.');
      } else {
        errors.push(path + ' has an unsupported source.');
      }
    });
  }
}

function validateCustomThreats(items, errors, basePath = 'customThreats') {
  if (!Array.isArray(items)) {
    errors.push(basePath + ' must be an array.');
    return;
  }
  if (items.length > PORTABLE_CUSTOM_THREAT_SAFETY_LIMIT) {
    errors.push(
      `${basePath} exceeds the project-file safety limit of ${PORTABLE_CUSTOM_THREAT_SAFETY_LIMIT}.`,
    );
  }
  const ids = new Set();
  items.forEach((item, index) => {
    const path = basePath + '[' + index + ']';
    if (!isRecord(item)) {
      errors.push(path + ' must be an object.');
      return;
    }
    assertAllowedKeys(item, CUSTOM_THREAT_KEYS, path, errors);
    if (!positiveInteger(item.id, null)) errors.push(path + '.id must be a positive integer.');
    if (ids.has(item.id)) errors.push(path + '.id is duplicated.');
    ids.add(item.id);
    if (!optionalString(item.name)) errors.push(path + '.name is required.');
    if (!Array.isArray(item.mit)) errors.push(path + '.mit must be an array.');
  });
}

function validateTrackedMitigations(items, errors) {
  if (!Array.isArray(items)) {
    errors.push('trackedMitigations must be an array.');
    return;
  }
  if (items.length > MAX_TRACKED_MITIGATIONS) {
    errors.push('trackedMitigations exceeds the supported limit.');
  }
  items.forEach((item, index) => {
    const path = 'trackedMitigations[' + index + ']';
    if (!isRecord(item)) {
      errors.push(path + ' must be an object.');
      return;
    }
    assertAllowedKeys(item, TRACKED_MITIGATION_KEYS, path, errors);
    if (!Array.isArray(item.threatIds)) errors.push(path + '.threatIds must be an array.');
  });
}

function validateMeasures(file, errors) {
  if (!hasOwn(file, 'measures')) return;
  const value = file.measures;
  if (!isRecord(value)) {
    errors.push('measures must be an object.');
    return;
  }
  assertAllowedKeys(value, MEASURES_KEYS, 'measures', errors);
  if (value.schemaVersion !== MEASURES_BLOCK_SCHEMA_VERSION) {
    errors.push('measures.schemaVersion must be ' + MEASURES_BLOCK_SCHEMA_VERSION + '.');
  }
  if (!Number.isInteger(value.idCounter) || value.idCounter < 0) {
    errors.push('measures.idCounter must be a non-negative integer.');
  }
  if (!Array.isArray(value.items)) {
    errors.push('measures.items must be an array.');
    return;
  }
  if (value.items.length > MAX_TRACKED_MITIGATIONS) {
    errors.push('measures.items exceeds the supported limit.');
  }
  const ids = new Set();
  value.items.forEach((item, index) => {
    const path = 'measures.items[' + index + ']';
    if (!isRecord(item)) {
      errors.push(path + ' must be an object.');
      return;
    }
    assertAllowedKeys(item, MEASURE_ITEM_KEYS, path, errors);
    const id = optionalString(item.id);
    if (!id) errors.push(path + '.id is required.');
    else if (ids.has(id)) errors.push(path + '.id is duplicated.');
    ids.add(id);
    if (typeof item.title !== 'string') errors.push(path + '.title must be a string.');
    if (!MEASURE_STATUSES.includes(item.status)) {
      errors.push(path + '.status is not a supported measure status.');
    }
    if (!Array.isArray(item.links)) {
      errors.push(path + '.links must be an array.');
      return;
    }
    item.links.forEach((link, linkIndex) => {
      const linkPath = path + '.links[' + linkIndex + ']';
      if (!isRecord(link) || typeof link.type !== 'string') {
        errors.push(linkPath + ' must be a typed link object.');
      } else if (
        link.type === 'threat' &&
        !(typeof link.threatId === 'string' && MEASURE_THREAT_LINK_ID.test(link.threatId))
      ) {
        errors.push(linkPath + '.threatId must be a stable threat ID.');
      }
    });
  });
}

function validateStableThreatIdArray(value, path, errors) {
  if (!Array.isArray(value)) {
    errors.push(path + ' must be an array.');
    return;
  }
  const seen = new Set();
  for (const id of value) {
    if (typeof id !== 'string' || !/^T-\d{3,}$/.test(id)) {
      errors.push(path + ' contains an invalid stable threat ID.');
      continue;
    }
    if (seen.has(id)) errors.push(path + ' contains a duplicate threat ID: ' + id + '.');
    seen.add(id);
  }
}

function validateThreatProfile(value, path, errors) {
  if (!isRecord(value)) {
    errors.push(path + ' must be an object.');
    return;
  }
  assertAllowedKeys(value, THREAT_PROFILE_KEYS, path, errors);
  if (typeof value.applied !== 'boolean') errors.push(path + '.applied must be boolean.');
  if (typeof value.appliedAt !== 'string') errors.push(path + '.appliedAt must be a string.');
  if (
    !Array.isArray(value.systemTypes) ||
    value.systemTypes.some((item) => typeof item !== 'string')
  ) {
    errors.push(path + '.systemTypes must be a string array.');
  }
  if (
    !Array.isArray(value.profileIds) ||
    value.profileIds.some((item) => typeof item !== 'string')
  ) {
    errors.push(path + '.profileIds must be a string array.');
  }
  if (!isRecord(value.overrides)) {
    errors.push(path + '.overrides must be an object.');
  } else {
    for (const [id, decision] of Object.entries(value.overrides)) {
      if (!/^T-\d{3,}$/.test(id))
        errors.push(path + '.overrides contains an invalid stable threat ID: ' + id + '.');
      if (!PROFILE_DECISIONS.has(decision)) {
        errors.push(path + '.overrides.' + id + ' has an unsupported decision.');
      }
    }
  }
  const groups = ['includedThreatIds', 'optionalThreatIds', 'hiddenThreatIds'];
  groups.forEach((key) => validateStableThreatIdArray(value[key], path + '.' + key, errors));
  const memberships = new Map();
  for (const key of groups) {
    for (const id of Array.isArray(value[key]) ? value[key] : []) {
      if (memberships.has(id)) {
        errors.push(path + ' assigns threat ' + id + ' to multiple visibility groups.');
      } else {
        memberships.set(id, key);
      }
    }
  }
  if (
    value.applied === true &&
    !groups.some((key) => Array.isArray(value[key]) && value[key].length > 0)
  ) {
    errors.push(path + ' cannot be applied without a visible selection result.');
  }
}

function validateAssessmentMap(value, path, errors, customIds = new Set()) {
  if (!isRecord(value)) {
    errors.push(path + ' must be an object.');
    return;
  }
  const entries = Object.entries(value);
  if (entries.length > MAX_ASSESSMENTS) errors.push(path + ' exceeds the supported limit.');
  for (const [id, entry] of entries) {
    if (!/^T-\d{3,}$/.test(id) && !/^custom:\d+$/.test(id)) {
      errors.push(path + ' contains an invalid stable threat ID: ' + id + '.');
    }
    if (id.startsWith('custom:') && !customIds.has(Number(id.slice('custom:'.length)))) {
      errors.push(path + ' references an unknown custom threat ID: ' + id + '.');
    }
    validateAssessmentEntry(id, entry, errors, path);
  }
}

function validateDescribedThreats(threats, path, errors, knownIds = []) {
  if (!Array.isArray(threats) || threats.length > MAX_ASSESSMENTS) {
    errors.push(path + ' must be an array within the supported limit.');
    return;
  }
  const known = new Set(Array.isArray(knownIds) ? knownIds : []);
  for (const threat of threats) {
    if (!isRecord(threat)) {
      errors.push(path + ' must contain objects.');
      continue;
    }
    assertAllowedKeys(threat, COMPARISON_THREAT_KEYS, path, errors);
    if (typeof threat.id !== 'string' || !/^T-\d{3,}$/.test(threat.id)) {
      errors.push(path + ' contains an invalid stable threat ID.');
      continue;
    }
    if (known.has(threat.id)) errors.push(path + ' contains a duplicate threat ID: ' + threat.id + '.');
    known.add(threat.id);
    if (!positiveInteger(threat.number, null)) errors.push(path + ' requires a threat number.');
    for (const key of ['name', 'nameKey', 'descriptionKey', 'phaseId', 'riskType']) {
      if (typeof threat[key] !== 'string') errors.push(path + '.' + key + ' must be a string.');
    }
    const name = threat.texts?.name;
    if (
      hasOwn(threat, 'texts') &&
      !(isRecord(name) && typeof name.de === 'string' && typeof name.en === 'string')
    ) {
      errors.push(path + '.texts.name must hold a German and an English text.');
    }
  }
}

function validateComparison(value, errors, options = {}) {
  const path = 'comparison';
  if (!isRecord(value)) {
    errors.push(path + ' must be an object.');
    return;
  }
  assertAllowedKeys(value, COMPARISON_KEYS, path, errors);
  if (value.baseline === null) return;
  const baseline = value.baseline;
  const baselinePath = path + '.baseline';
  if (!isRecord(baseline)) {
    errors.push(baselinePath + ' must be an object or null.');
    return;
  }
  assertAllowedKeys(baseline, COMPARISON_BASELINE_KEYS, baselinePath, errors);
  const riskModel = baseline.riskModel;
  if (isRecord(riskModel)) {
    validateMetadata(riskModel, RISK_MODEL_KEYS, baselinePath + '.riskModel', errors);
    const projectRiskModel = isRecord(options.projectRiskModel) ? options.projectRiskModel : {};
    for (const key of ['id', 'version', 'schemaVersion', 'canonicalHash']) {
      if (!optionalString(riskModel[key])) {
        errors.push(baselinePath + '.riskModel.' + key + ' is required.');
      }
    }
    if (
      optionalString(riskModel.canonicalHash) &&
      !/^sha256:[a-f0-9]{64}$/u.test(optionalString(riskModel.canonicalHash))
    ) {
      errors.push(
        baselinePath + '.riskModel.canonicalHash must be a SHA-256 descriptor fingerprint.',
      );
    }
    for (const key of ['id', 'schemaVersion', 'canonicalHash']) {
      if (
        optionalString(projectRiskModel[key]) &&
        optionalString(riskModel[key]) !== optionalString(projectRiskModel[key])
      ) {
        errors.push(baselinePath + '.riskModel.' + key + ' must match the project risk model.');
      }
    }
  } else {
    errors.push(baselinePath + '.riskModel is required.');
  }
  for (const key of [
    'projectName',
    'version',
    'systemType',
    'deploymentPhase',
    'userGroup',
    'owner',
    'appId',
    'grcId',
    'description',
    'exportDate',
    'catalogVersion',
  ]) {
    if (typeof baseline[key] !== 'string')
      errors.push(baselinePath + '.' + key + ' must be a string.');
  }
  validateStableThreatIdArray(
    baseline.catalogThreatIds,
    baselinePath + '.catalogThreatIds',
    errors,
  );
  if (hasOwn(baseline, 'catalogThreats')) {
    validateDescribedThreats(
      baseline.catalogThreats,
      baselinePath + '.catalogThreats',
      errors,
      baseline.catalogThreatIds,
    );
  }
  validateCustomThreats(baseline.customThreats, errors, baselinePath + '.customThreats');
  const customIds = new Set(
    (Array.isArray(baseline.customThreats) ? baseline.customThreats : [])
      .map((item) => positiveInteger(item?.id, null))
      .filter(Boolean),
  );
  validateAssessmentMap(baseline.assessments, baselinePath + '.assessments', errors, customIds);
  validateThreatProfile(baseline.threatProfile, baselinePath + '.threatProfile', errors);
}

function validateReaderRequirements(value, errors) {
  const minReaderVersion = optionalString(value.minReaderVersion);
  const readerComparison = compareVersionStrings(minReaderVersion, RKF_PROJECT_READER_VERSION);
  if (readerComparison === null) {
    errors.push('minReaderVersion must be a semantic version.');
  } else if (readerComparison > 0) {
    errors.push(
      'Project file requires reader version ' +
        minReaderVersion +
        '; this application reads ' +
        RKF_PROJECT_READER_VERSION +
        '.',
    );
  }
  if (!Array.isArray(value.capabilities)) {
    errors.push('capabilities must be an array.');
    return;
  }
  for (const capability of value.capabilities) {
    if (capability === 'threat-proposals.v1' || capability === OVERSIGHT_CAPABILITY) continue;
    if (typeof capability !== 'string' || !RKF_PROJECT_CAPABILITIES.includes(capability)) {
      errors.push('Unsupported project capability: ' + String(capability) + '.');
    }
  }
  if (hasOwn(value, 'aiProposals') !== value.capabilities.includes('threat-proposals.v1'))
    errors.push('aiProposals and capability threat-proposals.v1 belong together.');
  if (hasOwn(value, 'aiProposals') && !isRecord(value.aiProposals))
    errors.push('aiProposals must be an object.');
  if (hasOwn(value, OVERSIGHT_KEY) !== value.capabilities.includes(OVERSIGHT_CAPABILITY))
    errors.push('oversight and capability ' + OVERSIGHT_CAPABILITY + ' belong together.');
  if (hasOwn(value, OVERSIGHT_KEY)) errors.push(...checkOversight(value.oversight));
  for (const capability of RKF_PROJECT_CAPABILITIES) {
    if (!value.capabilities.includes(capability)) {
      errors.push('capabilities must declare ' + capability + '.');
    }
  }
}

function validateBooleanRecord(value, path, errors) {
  if (!isRecord(value)) {
    errors.push(path + ' must be an object.');
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (!key || typeof entry !== 'boolean') {
      errors.push(path + '.' + key + ' must be a boolean.');
    }
  }
}

function validateStringRecord(value, path, errors) {
  if (!isRecord(value)) {
    errors.push(path + ' must be an object.');
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (!key || typeof entry !== 'string') errors.push(path + '.' + key + ' must be a string.');
  }
}

function validateComplianceOrphans(value, errors) {
  if (!Array.isArray(value)) {
    errors.push('euComplianceCheckOrphans must be an array.');
    return;
  }
  if (value.length > 2000) errors.push('euComplianceCheckOrphans exceeds the supported limit.');
  value.forEach((entry, index) => {
    const path = `euComplianceCheckOrphans[${index}]`;
    if (!isRecord(entry)) {
      errors.push(path + ' must be an object.');
      return;
    }
    assertAllowedKeys(entry, COMPLIANCE_ORPHAN_KEYS, path, errors);
    if (!optionalString(entry.key)) errors.push(path + '.key is required.');
    if (typeof entry.value !== 'boolean') errors.push(path + '.value must be boolean.');
    if (!Array.isArray(entry.candidateControlIds)) {
      errors.push(path + '.candidateControlIds must be an array.');
    }
  });
}

function resolveComplianceAttestationClock(value) {
  const timestamp = value instanceof Date ? value.getTime() : Date.parse(String(value || ''));
  return new Date(Number.isFinite(timestamp) ? timestamp : Date.now());
}

function resolveComplianceAttestationBoundary(now, exportedAt) {
  const validationNow = resolveComplianceAttestationClock(now);
  const exportedTimestamp = Date.parse(String(exportedAt || ''));
  return new Date(
    Number.isFinite(exportedTimestamp)
      ? Math.min(validationNow.getTime(), exportedTimestamp)
      : validationNow.getTime(),
  );
}

function validateComplianceAttestations(value, checks, errors, options = {}) {
  if (!isRecord(value)) {
    errors.push('euComplianceCheckAttestations must be an object.');
    return;
  }
  const validationNow = resolveComplianceAttestationClock(options.now);
  const maxAttestationTimestamp =
    validationNow.getTime() + EU_AI_ACT_COMPLIANCE_ATTESTATION_CLOCK_SKEW_MS;
  // Keep portable-file validation on the same normalization policy as the
  // live checklist and JSON state importer. Detailed errors below make the
  // fail-closed reason actionable instead of silently dropping metadata.
  const normalizedAttestations = normalizeEuAiActComplianceCheckAttestations(value, {
    now: validationNow,
  });
  if (Object.keys(value).length > 2000) {
    errors.push('euComplianceCheckAttestations exceeds the supported limit.');
  }
  for (const [key, entry] of Object.entries(value)) {
    const path = `euComplianceCheckAttestations.${key}`;
    if (!isRecord(entry)) {
      errors.push(path + ' must be an object.');
      continue;
    }
    assertAllowedKeys(entry, COMPLIANCE_ATTESTATION_KEYS, path, errors);
    const expectedControlId = readEuAiActControlIdFromKey(key);
    if (!expectedControlId || entry.controlId !== expectedControlId) {
      errors.push(path + '.controlId must match the stable compliance key.');
    }
    if (checks?.[key] !== true) {
      errors.push(path + ' must reference a checked compliance control.');
    }
    const attestedAtTimestamp = Date.parse(optionalString(entry.attestedAt));
    if (!optionalString(entry.attestedAt) || Number.isNaN(attestedAtTimestamp)) {
      errors.push(path + '.attestedAt must be a valid ISO-8601 timestamp.');
    } else if (
      !Object.prototype.hasOwnProperty.call(normalizedAttestations, key) &&
      attestedAtTimestamp > maxAttestationTimestamp
    ) {
      errors.push(path + '.attestedAt must not be in the future or after exportedAt.');
    }
    if (!['current-law', 'adopted-future', 'in-force'].includes(entry.attestedLegalLayer)) {
      errors.push(path + '.attestedLegalLayer is invalid.');
    }
    if (
      !['operative-compliance', 'future-readiness', 'optional-implementation-support'].includes(
        entry.attestedCompletionLayer,
      )
    ) {
      errors.push(path + '.attestedCompletionLayer is invalid.');
    }
    if (
      entry.attestedApplicableFrom !== null &&
      !/^\d{4}-\d{2}-\d{2}$/.test(optionalString(entry.attestedApplicableFrom))
    ) {
      errors.push(path + '.attestedApplicableFrom must be YYYY-MM-DD or null.');
    }
    if (!/^fnv1a64:[0-9a-f]{16}$/.test(optionalString(entry.sourceFingerprint))) {
      errors.push(path + '.sourceFingerprint is invalid.');
    }
    if (hasOwn(entry, 'actor') && typeof entry.actor !== 'string') {
      errors.push(path + '.actor must be a string.');
    }
    if (
      hasOwn(entry, 'carriedForwardReviewRequired') &&
      typeof entry.carriedForwardReviewRequired !== 'boolean'
    ) {
      errors.push(path + '.carriedForwardReviewRequired must be boolean.');
    }
  }
}

function validateEuAiActPortableState(value, errors) {
  if (!isRecord(value)) return;
  if (!isRecord(value.answers)) errors.push('euAiAct.answers must be an object.');
  if (hasOwn(value, 'assessmentAsOf') && typeof value.assessmentAsOf !== 'string') {
    errors.push('euAiAct.assessmentAsOf must be a string.');
  }
  if (
    hasOwn(value, 'questionnaireRevision') &&
    !(Number.isInteger(value.questionnaireRevision) && value.questionnaireRevision > 0)
  ) {
    errors.push('euAiAct.questionnaireRevision must be a positive integer.');
  }
  if (hasOwn(value, 'productLawContext')) {
    validateMetadata(
      value.productLawContext,
      EU_AI_ACT_PRODUCT_LAW_CONTEXT_KEYS,
      'euAiAct.productLawContext',
      errors,
    );
    if (!Array.isArray(value.productLawContext?.selectedLawIds)) {
      errors.push('euAiAct.productLawContext.selectedLawIds must be an array.');
    }
  }
}

function validateFriaPortableState(value, errors) {
  if (!isRecord(value)) return;
  if (!isRecord(value.fields)) errors.push('fria.fields must be an object.');
  if (
    hasOwn(value, 'updatedAt') &&
    value.updatedAt !== null &&
    typeof value.updatedAt !== 'string'
  ) {
    errors.push('fria.updatedAt must be a string or null.');
  }
  if (hasOwn(value, 'dsfaComplement') && typeof value.dsfaComplement !== 'boolean') {
    errors.push('fria.dsfaComplement must be boolean.');
  }
  if (
    hasOwn(value, 'dataProtectionImpactAssessment') &&
    !isRecord(value.dataProtectionImpactAssessment)
  ) {
    errors.push('fria.dataProtectionImpactAssessment must be an object.');
  }
}

export function validateRkfProjectFile(value, options = {}) {
  const errors = inspectJsonValue(value);
  const warnings = [];
  if (!isRecord(value)) {
    return { valid: false, errors: [...errors, 'Project file must be a JSON object.'], warnings };
  }
  assertAllowedKeys(value, TOP_LEVEL_KEYS, '$', errors);

  if (value.format !== RKF_PROJECT_FORMAT) errors.push('Unsupported project file format.');
  if (value.schemaVersion !== RKF_PROJECT_SCHEMA_VERSION) {
    errors.push(
      'Unsupported project schema version: ' +
        optionalString(value.schemaVersion) +
        ' (supported ' +
        RKF_PROJECT_SCHEMA_VERSION +
        ').',
    );
  }
  validateReaderRequirements(value, errors);
  if (!optionalString(value.exportedAt) || Number.isNaN(Date.parse(value.exportedAt))) {
    errors.push('exportedAt must be a valid ISO-8601 timestamp.');
  }
  for (const key of ['appVersion', 'locale', 'projectVersion']) {
    if (!optionalString(value[key])) errors.push(key + ' is required.');
  }

  validateMetadata(value.catalog, CATALOG_KEYS, 'catalog', errors);
  validateMetadata(value.riskModel, RISK_MODEL_KEYS, 'riskModel', errors);
  validateMetadata(value.system, SYSTEM_KEYS, 'system', errors);
  validateMetadata(value.project, PROJECT_KEYS, 'project', errors);
  if (isRecord(value.project) && hasOwn(value.project, SYSTEM_PROFILE_STATE_KEY)) {
    errors.push(...systemProfileValidationErrors(value.project[SYSTEM_PROFILE_STATE_KEY]));
  }
  if (
    isRecord(value.project) &&
    hasOwn(value.project, 'assessmentUid') &&
    !isAssessmentUid(value.project.assessmentUid)
  ) {
    errors.push('project.assessmentUid must be ASMT- followed by 12 hexadecimal digits.');
  }
  validateMetadata(
    value.iso,
    new Set(['iso27001', 'iso42001', 'iso27701', 'iec62443']),
    'iso',
    errors,
  );
  validateMetadata(value.versioning, VERSIONING_KEYS, 'versioning', errors);
  validateThreatProfile(value.threatProfile, 'threatProfile', errors);
  validateComparison(value.comparison, errors, { projectRiskModel: value.riskModel });
  validateMetadata(value.euAiAct, EU_AI_ACT_KEYS, 'euAiAct', errors);
  validateMetadata(value.gdpr, GDPR_KEYS_WITH_COMPLETION, 'gdpr', errors);
  validateGdprCompletion(value.gdpr, errors);
  validateGdprRestorePoints(value.gdpr, errors);
  validateMetadata(value.fria, FRIA_KEYS, 'fria', errors);
  validateMetadata(value.counters, COUNTER_KEYS, 'counters', errors);
  validateMetadata(value.integrity, INTEGRITY_KEYS, 'integrity', errors);

  if (isRecord(value.catalog) && hasOwn(value.catalog, 'threats')) {
    validateDescribedThreats(value.catalog.threats, 'catalog.threats', errors);
  }
  if (hasOwn(value, 'customizationProfile') && !isRecord(value.customizationProfile)) {
    errors.push('customizationProfile must be an object.');
  }
  const content = value.catalog?.content;
  if (content !== undefined && !isRecord(content) && !Array.isArray(content)) {
    errors.push('catalog.content must be a threat catalog.');
  }
  if (!optionalString(value.catalog?.id)) errors.push('catalog.id is required.');
  if (!optionalString(value.catalog?.version)) errors.push('catalog.version is required.');
  if (!optionalString(value.riskModel?.id)) errors.push('riskModel.id is required.');
  if (!optionalString(value.riskModel?.version)) errors.push('riskModel.version is required.');
  if (
    hasOwn(value.riskModel, 'canonicalHash') &&
    !/^sha256:[a-f0-9]{64}$/u.test(optionalString(value.riskModel?.canonicalHash))
  ) {
    errors.push('riskModel.canonicalHash must be a SHA-256 descriptor fingerprint.');
  }
  if (!optionalString(value.riskModel?.canonicalHash)) {
    errors.push('riskModel.canonicalHash is required.');
  }

  validateCustomThreats(value.customThreats, errors);
  const customIds = new Set(
    (Array.isArray(value.customThreats) ? value.customThreats : [])
      .map((item) => positiveInteger(item?.id, null))
      .filter(Boolean),
  );
  validateAssessmentMap(value.assessments, 'assessments', errors, customIds);
  validateTrackedMitigations(value.trackedMitigations, errors);
  validateMeasures(value, errors);
  validateEuAiActPortableState(value.euAiAct, errors);
  validateFriaPortableState(value.fria, errors);
  validateBooleanRecord(value.euComplianceChecks, 'euComplianceChecks', errors);
  if (value.euComplianceKeySchemaVersion !== EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION) {
    errors.push(
      'euComplianceKeySchemaVersion must be ' + EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION + '.',
    );
  }
  if (!hasOwn(value, 'euComplianceCheckOrphans')) {
    errors.push('euComplianceCheckOrphans is required.');
  } else {
    validateComplianceOrphans(value.euComplianceCheckOrphans, errors);
  }
  if (!hasOwn(value, 'euComplianceEvidence')) {
    errors.push('euComplianceEvidence is required.');
  } else {
    validateStringRecord(value.euComplianceEvidence, 'euComplianceEvidence', errors);
  }
  if (
    value.euComplianceAttestationSchemaVersion !== EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION
  ) {
    errors.push(
      'euComplianceAttestationSchemaVersion must be ' +
        EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION +
        '.',
    );
  }
  if (!hasOwn(value, 'euComplianceCheckAttestations')) {
    errors.push('euComplianceCheckAttestations is required.');
  } else {
    validateComplianceAttestations(
      value.euComplianceCheckAttestations,
      value.euComplianceChecks,
      errors,
      {
        ...options,
        now: resolveComplianceAttestationBoundary(options.now, value.exportedAt),
      },
    );
  }
  if (!isRecord(value.evidence)) errors.push('evidence must be an object.');

  if (isRecord(value.versioning)) {
    if (!Array.isArray(value.versioning.history)) {
      errors.push('versioning.history must be an array.');
    } else {
      if (value.versioning.history.length > MAX_VERSION_HISTORY) {
        errors.push('versioning.history exceeds the supported limit.');
      }
      value.versioning.history.forEach((item, index) => {
        const path = 'versioning.history[' + index + ']';
        if (!isRecord(item)) {
          errors.push(path + ' must be an object.');
          return;
        }
        assertAllowedKeys(item, VERSION_HISTORY_KEYS, path, errors);
      });
    }
  }

  if (value.integrity?.algorithm !== 'SHA-256') {
    errors.push('integrity.algorithm must be SHA-256.');
  }
  if (!/^[a-f0-9]{64}$/.test(optionalString(value.integrity?.payloadHash))) {
    errors.push('integrity.payloadHash must be a SHA-256 hex digest.');
  }

  return { valid: errors.length === 0, errors: [...new Set(errors)], warnings };
}

export function parseRkfProjectFile(input) {
  let parsed;
  if (typeof input === 'string') {
    if (utf8Length(input) > RKF_PROJECT_FILE_MAX_BYTES) {
      throw new Error('Project file exceeds the maximum supported size.');
    }
    try {
      parsed = JSON.parse(input);
    } catch {
      throw new Error('Project file is not valid JSON.');
    }
  } else {
    parsed = input;
  }
  const securityErrors = inspectJsonValue(parsed);
  if (securityErrors.length) throw new Error(securityErrors[0]);
  const cloned = jsonClone(parsed);
  if (utf8Length(JSON.stringify(cloned)) > RKF_PROJECT_FILE_MAX_BYTES) {
    throw new Error('Project file exceeds the maximum supported size.');
  }
  return cloned;
}

export async function verifyRkfProjectFileIntegrity(value) {
  const file = parseRkfProjectFile(value);
  if (file.integrity?.algorithm !== 'SHA-256') {
    return { valid: false, expected: '', actual: '', error: 'Unsupported integrity algorithm.' };
  }
  const expected = optionalString(file.integrity.payloadHash).toLowerCase();
  const actual = await sha256Hex(canonicalJson(withoutIntegrity(file)));
  return {
    valid: expected === actual,
    expected,
    actual,
    error: expected === actual ? '' : 'Project file integrity check failed.',
  };
}

function compareVersionStrings(left, right) {
  const parse = (value) => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(optionalString(value));
    return match ? match.slice(1).map(Number) : null;
  };
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return null;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] > b[index] ? 1 : -1;
  }
  return 0;
}

// Catalogue versions are dotted numbers of any length (e.g. 1.2.3.4).
function compareCatalogVersions(left, right) {
  const parse = (value) => {
    const text = optionalString(value);
    return /^\d+(\.\d+)*$/.test(text) ? text.split('.').map(Number) : null;
  };
  const a = parse(left);
  const b = parse(right);
  if (!a || !b) return null;
  for (let index = 0; index < Math.max(a.length, b.length); index += 1) {
    const x = a[index] || 0;
    const y = b[index] || 0;
    if (x !== y) return x > y ? 1 : -1;
  }
  return 0;
}

function collectFileReferences(file) {
  const threatIds = new Set();
  const controlRefs = [];
  const collectAssessments = (assessments) => {
    for (const [threatId, assessment] of Object.entries(assessments || {})) {
      if (threatId.startsWith('T-')) threatIds.add(threatId);
      for (const item of assessment?.plannedItems || []) {
        if (item.source === 'recommended') {
          controlRefs.push({ threatId, controlId: optionalString(item.controlId) });
        }
      }
    }
  };
  const collectProfile = (profile, described = new Set()) => {
    const value = isRecord(profile) ? profile : {};
    for (const key of ['includedThreatIds', 'optionalThreatIds', 'hiddenThreatIds']) {
      for (const threatId of Array.isArray(value[key]) ? value[key] : []) {
        if (described.has(threatId)) continue;
        if (String(threatId).startsWith('T-')) threatIds.add(String(threatId));
      }
    }
    for (const threatId of Object.keys(isRecord(value.overrides) ? value.overrides : {})) {
      if (described.has(threatId)) continue;
      if (threatId.startsWith('T-')) threatIds.add(threatId);
    }
  };

  collectAssessments(file.assessments);
  for (const threatId of Object.keys(file.oversight?.decisions || {}))
    if (threatId.startsWith('T-')) threatIds.add(threatId);
  collectProfile(file.threatProfile);
  const comparison = isRecord(file.comparison?.baseline) ? file.comparison.baseline : null;
  if (comparison) {
    // Threats of another catalogue are described in the file and need no entry in this one.
    const described = new Set(
      (Array.isArray(comparison.catalogThreats) ? comparison.catalogThreats : []).map(
        (threat) => threat?.id,
      ),
    );
    collectAssessments(
      Object.fromEntries(
        Object.entries(comparison.assessments || {}).filter(([id]) => !described.has(id)),
      ),
    );
    collectProfile(comparison.threatProfile, described);
    for (const threatId of comparison.catalogThreatIds || []) {
      if (String(threatId).startsWith('T-')) threatIds.add(String(threatId));
    }
  }
  for (const item of file.trackedMitigations || []) {
    for (const threatId of item.threatIds || []) {
      if (String(threatId).startsWith('T-')) threatIds.add(String(threatId));
    }
  }
  for (const item of isRecord(file.measures) && Array.isArray(file.measures.items)
    ? file.measures.items
    : []) {
    for (const link of Array.isArray(item?.links) ? item.links : []) {
      if (link?.type === 'threat' && String(link.threatId).startsWith('T-')) {
        threatIds.add(String(link.threatId));
      }
    }
  }
  return { threatIds: [...threatIds], controlRefs };
}

/**
 * Which assessment modules have meaningful data in a RKF project file. Every
 * file carries the cross-module envelope (empty euCompliance/gdpr/fria
 * containers are mandatory), so the detection keys on CONTENT, not key
 * presence. The preview and the recovery restore read it.
 */
export function detectRkfProjectModules(value) {
  const file = isRecord(value) ? value : {};
  const record = (candidate) => (isRecord(candidate) ? candidate : {});
  const hasEntries = (candidate) => Object.keys(record(candidate)).length > 0;
  const references = collectFileReferences(file);
  const gdpr = record(file.gdpr);
  const profile = record(file.threatProfile);
  const eu = record(file.euAiAct);
  const fria = record(file.fria);
  // Version labels/default empty containers are not user content. Explicit
  // false answers, references and historical orphans are content.
  const filled = (candidate) => {
    if (candidate == null || candidate === '') return false;
    if (Array.isArray(candidate)) return candidate.length > 0;
    if (typeof candidate === 'object') return Object.values(candidate).some(filled);
    return true;
  };
  const withoutSchema = (candidate) =>
    Object.fromEntries(
      Object.entries(record(candidate)).filter(([key]) => key !== 'schemaVersion'),
    );
  return {
    threatAnalysis:
      references.threatIds.length > 0 ||
      hasEntries(file.assessments) ||
      (Array.isArray(file.customThreats) && file.customThreats.length > 0) ||
      filled(profile.systemTypes) ||
      filled(profile.profileIds) ||
      profile.applied === true ||
      file.comparison?.baseline != null,
    euAiAct:
      hasEntries(record(file.euAiAct).answers) ||
      hasEntries(file.euComplianceChecks) ||
      hasEntries(file.euComplianceEvidence) ||
      filled(file.euComplianceCheckOrphans) ||
      hasEntries(file.euComplianceCheckAttestations) ||
      filled(eu.assessmentAsOf) ||
      filled(withoutSchema(eu.productLawContext)) ||
      fria.dsfaComplement === true ||
      filled(withoutSchema(fria.dataProtectionImpactAssessment)) ||
      Object.values(record(record(file.fria).fields)).some((entry) => String(entry || '').trim()) ||
      hasEntries(file.evidence),
    dsgvo:
      hasEntries(gdpr.answers) ||
      hasEntries(gdpr.sectionAnswers) ||
      hasEntries(gdpr.comments) ||
      filled(gdpr.currentSection) ||
      filled(gdpr.section) ||
      hasEntries(record(gdpr.compliance).controls) ||
      filled(gdpr.restorePoints) ||
      filled(gdpr.finalizedAt),
  };
}

/**
 * Measures of a portfolio profile count only together with the profile: the file has to hold the one that
 * describes them. The comparison baseline is left out, it may stem from an earlier profile.
 */
function unknownProfileControlIds(file, index) {
  const known = new Set(
    (Array.isArray(file.customizationProfile?.controls)
      ? file.customizationProfile.controls
      : []
    ).map((control) => control?.id),
  );
  const ids = [];
  for (const [threatId, entry] of Object.entries(file.assessments || {})) {
    if (index.threatByStableId.get(threatId)?.foreign) continue;
    for (const item of Array.isArray(entry?.plannedItems) ? entry.plannedItems : [])
      if (item?.source !== 'recommended') ids.push(item?.controlId);
  }
  for (const measure of Array.isArray(file.measures?.items) ? file.measures.items : [])
    if (measure?.origin?.type === 'threat') ids.push(measure.origin.catalogMitigationId);
  return ids.filter(
    (id) => isValidCustomizationControlId(id) && !known.has(id) && !index.controlById.has(id),
  );
}

export function checkRkfProjectCompatibility(value, context = {}) {
  const file = isRecord(value) ? value : {};
  const warnings = [];
  // Machine-readable twin of `warnings`: { code, params } per notice, so an interface can
  // show it in its own language instead of the English diagnostic text.
  const notices = [];
  const blockingErrors = [];
  const index = importIndex(file, context);
  const versionComparison = compareVersionStrings(
    optionalString(file.schemaVersion),
    RKF_PROJECT_READER_VERSION,
  );
  // A current-schema file may still demand a newer reader (minReaderVersion);
  // it is reported like a future schema so the UI asks for an update.
  const readerTooNew =
    compareVersionStrings(optionalString(file.minReaderVersion), RKF_PROJECT_READER_VERSION) === 1;
  const supportedSchema = file.schemaVersion === RKF_PROJECT_SCHEMA_VERSION;
  if (file.format !== RKF_PROJECT_FORMAT) blockingErrors.push('Unknown project file format.');
  if (!supportedSchema) {
    blockingErrors.push(
      'Project schema ' +
        optionalString(file.schemaVersion) +
        ' is not supported; this build supports ' +
        RKF_PROJECT_SCHEMA_VERSION +
        '.',
    );
  } else if (readerTooNew) {
    blockingErrors.push(
      'Project file requires reader version ' +
        optionalString(file.minReaderVersion) +
        '; this application reads ' +
        RKF_PROJECT_READER_VERSION +
        '.',
    );
  }

  const detectedModules = detectRkfProjectModules(file);

  const references = collectFileReferences(file);
  const missingThreatIds = references.threatIds.filter((id) => !index.threatByStableId.has(id));
  const missingControlIds = references.controlRefs
    .filter(({ threatId, controlId }) => {
      if (index.threatByStableId.get(threatId)?.foreign) return false;
      const control = index.controlById.get(controlId);
      return !control || control.threatId !== threatId;
    })
    .map(({ controlId }) => controlId);
  const otherThreatIds = context.keepDescribedThreats
    ? []
    : threatsOfAnotherCatalog(file, references.threatIds, index, context);
  if (otherThreatIds.length) {
    blockingErrors.push(
      'The catalog in use holds other threats under these IDs: ' + otherThreatIds.join(', ') + '.',
    );
  }
  // Unknown IDs from a newer version of the same catalogue:
  // the import stays blocked (fail-closed), but the UI can say
  // "update the application" instead of a generic model mismatch.
  const newerCatalog =
    (missingThreatIds.length > 0 || missingControlIds.length > 0) &&
    optionalString(file.catalog?.id) !== '' &&
    optionalString(file.catalog?.id) ===
      optionalString(context.catalog?.id || context.catalog?.catalogId) &&
    compareCatalogVersions(file.catalog?.version, context.catalog?.version) === 1;
  if (missingThreatIds.length) {
    blockingErrors.push('Unknown threat IDs: ' + missingThreatIds.join(', ') + '.');
  }
  if (missingControlIds.length) {
    blockingErrors.push(
      'Unknown mitigation IDs: ' + [...new Set(missingControlIds)].join(', ') + '.',
    );
  }

  // Kept apart from the catalogue: the file is incomplete, not made for another catalogue.
  const unknownProfileIds = unknownProfileControlIds(file, index);
  if (unknownProfileIds.length) {
    blockingErrors.push(
      'Measures without the portfolio profile that describes them: ' +
        [...new Set(unknownProfileIds)].join(', ') +
        '.',
    );
  }

  const currentCatalog = isRecord(context.catalog) ? context.catalog : {};
  if (
    optionalString(file.catalog?.id) !==
    optionalString(currentCatalog.id || currentCatalog.catalogId)
  ) {
    notices.push({ code: 'catalogIdDiffers', params: {} });
    warnings.push('Project and application use different catalog IDs.');
  }
  if (optionalString(file.catalog?.version) !== optionalString(currentCatalog.version)) {
    notices.push({
      code: 'catalogVersionDiffers',
      params: {
        fileVersion: optionalString(file.catalog?.version),
        currentVersion: optionalString(currentCatalog.version),
      },
    });
    warnings.push(
      'Project catalog version ' +
        optionalString(file.catalog?.version) +
        ' differs from installed version ' +
        optionalString(currentCatalog.version) +
        '; existing assessments remain attached to stable IDs.',
    );
  }
  // No notice for another `fingerprint`: it also covers sources, risk model and legal status. Whether the
  // threats are the same ones is checked above.

  const currentRiskModel = isRecord(context.riskModel) ? context.riskModel : {};
  const fileRiskId = optionalString(file.riskModel?.id);
  const currentRiskId = optionalString(currentRiskModel.id);
  let riskModelCompatible = false;
  if (!fileRiskId || !currentRiskId || fileRiskId !== currentRiskId) {
    blockingErrors.push(
      'Project risk model ' +
        (fileRiskId || '(missing)') +
        ' is not available in this application.',
    );
  } else {
    const fileRiskVersion = optionalString(
      file.riskModel?.version || file.riskModel?.schemaVersion,
    );
    const currentRiskVersion = optionalString(
      currentRiskModel.version || currentRiskModel.schemaVersion,
    );
    if (fileRiskVersion !== currentRiskVersion) {
      blockingErrors.push(
        'Project risk model version ' +
          fileRiskVersion +
          ' differs from installed version ' +
          currentRiskVersion +
          '.',
      );
    } else {
      const fileRiskHash = optionalString(file.riskModel?.canonicalHash);
      const currentRiskHash = optionalString(currentRiskModel.canonicalHash);
      if (!currentRiskHash) {
        blockingErrors.push('Installed risk model descriptor fingerprint is unavailable.');
      } else if (fileRiskHash && fileRiskHash !== currentRiskHash) {
        blockingErrors.push(
          'Project risk model descriptor fingerprint does not match the installed application.',
        );
      } else if (!fileRiskHash) {
        blockingErrors.push('Project risk model descriptor fingerprint is missing.');
      } else {
        riskModelCompatible = true;
      }
    }
  }

  let status = 'compatible';
  if (blockingErrors.length) {
    status =
      (versionComparison === 1 || readerTooNew) && file.format === RKF_PROJECT_FORMAT
        ? 'futureVersion'
        : 'incompatible';
  } else if (warnings.length) {
    status = 'compatibleWithWarnings';
  }
  return {
    status,
    schemaCompatibility: {
      supported: supportedSchema,
      incoming: optionalString(file.schemaVersion),
      current: RKF_PROJECT_SCHEMA_VERSION,
    },
    catalogCompatibility: {
      compatible:
        missingThreatIds.length === 0 &&
        missingControlIds.length === 0 &&
        otherThreatIds.length === 0,
      incomingId: optionalString(file.catalog?.id),
      incomingVersion: optionalString(file.catalog?.version),
      currentId: optionalString(currentCatalog.id || currentCatalog.catalogId),
      currentVersion: optionalString(currentCatalog.version),
      missingThreatIds,
      missingControlIds: [...new Set(missingControlIds)],
      ...(otherThreatIds.length || (missingThreatIds.length && file.catalog?.threats)
        ? { reason: 'other-catalog' }
        : newerCatalog
          ? { reason: 'newer-catalog' }
          : {}),
    },
    riskModelCompatibility: {
      compatible: riskModelCompatible,
      incomingId: fileRiskId,
      incomingVersion: optionalString(file.riskModel?.version || file.riskModel?.schemaVersion),
      incomingCanonicalHash: optionalString(file.riskModel?.canonicalHash),
      currentId: currentRiskId,
      currentVersion: optionalString(currentRiskModel.version || currentRiskModel.schemaVersion),
      currentCanonicalHash: optionalString(currentRiskModel.canonicalHash),
    },
    moduleCompatibility: { detectedModules },
    warnings,
    notices,
    blockingErrors,
  };
}

/**
 * With `keepDescribedThreats` the threats the file describes stand under their numbers, whatever the
 * catalog in use holds there. For a comparison baseline, which keeps its own threats.
 */
function importIndex(file, context) {
  const index = createCatalogIndex(context);
  return context.keepDescribedThreats
    ? comparisonIndex(index, describedThreats(file.catalog?.threats))
    : index;
}

function currentThreatKey(stableId, index, customIds) {
  if (stableId.startsWith('custom:')) {
    const id = positiveInteger(stableId.slice('custom:'.length), null);
    return id && customIds.has(id) ? String(id) : '';
  }
  const threat = index.threatByStableId.get(stableId);
  return threat ? String(threat.number || threat.stableId) : '';
}

function restorePlannedItems(items, stableThreatId, index, context) {
  return (Array.isArray(items) ? items : []).map((item) => {
    const output = { source: item.source };
    if (item.source === 'recommended') {
      const control = index.controlById.get(item.controlId);
      output.text = resolveControlLabel(control, context) || item.controlId;
      output.controlId = item.controlId;
    } else {
      output.text = item.text;
      if (item.controlId) output.controlId = item.controlId;
    }
    copyGovernanceFields(item, output);
    return output;
  });
}

function restoreAssessments(entries, index, customIds, context) {
  const assessments = {};
  for (const [stableId, entry] of Object.entries(entries || {})) {
    const key = currentThreatKey(stableId, index, customIds);
    if (!key) throw new Error('Cannot restore unknown threat ID: ' + stableId + '.');
    assessments[key] = {
      relevant: entry.relevant,
      s: entry.s,
      brutto: jsonClone(entry.brutto),
      netto: jsonClone(entry.netto),
      begruendung: entry.justification,
      neinBegruendung: entry.nonRelevanceJustification,
      plannedItems: restorePlannedItems(entry.plannedItems, stableId, index, context),
      ...(entry.mitigationNote ? { massnahmen: entry.mitigationNote } : {}),
      ...(entry.modelValues ? { modelValues: jsonClone(entry.modelValues) } : {}),
      // The sealed block travels verbatim; normalizeEntry trusts it only while
      // the seal matches the restored values.
      ...(entry.assessmentState ? { assessmentState: jsonClone(entry.assessmentState) } : {}),
    };
  }
  return assessments;
}

function restoreThreatProfile(profile, file) {
  const source = isRecord(profile) ? profile : {};
  const applied = source.applied === true;
  const appliedAt = applied ? optionalString(source.appliedAt) : null;
  const includedThreatIds = jsonClone(source.includedThreatIds || []);
  const optionalThreatIds = jsonClone(source.optionalThreatIds || []);
  const hiddenThreatIds = jsonClone(source.hiddenThreatIds || []);
  const overrides = jsonClone(source.overrides || {});
  const systemTypes = jsonClone(source.systemTypes || []);
  const profileIds = jsonClone(source.profileIds || []);
  const result = applied
    ? {
        schemaVersion: 1,
        version: optionalString(file.catalog?.version),
        source: 'project-file',
        selectedSystemTypes: systemTypes,
        profileIds,
        profileLabels: [],
        counts: {
          total: includedThreatIds.length + optionalThreatIds.length + hiddenThreatIds.length,
          included: includedThreatIds.length,
          optional: optionalThreatIds.length,
          hidden: hiddenThreatIds.length,
        },
        includedThreatIds,
        optionalThreatIds,
        hiddenThreatIds,
        threatDecisions: [],
        manualOverrides: overrides,
        appliedAt,
      }
    : null;
  return {
    schemaVersion: 1,
    version: optionalString(file.catalog?.version),
    source: 'project-file',
    applied,
    appliedAt,
    sourceCatalog: {
      catalogId: optionalString(file.catalog?.id),
      version: optionalString(file.catalog?.version),
      threatCount: includedThreatIds.length + optionalThreatIds.length + hiddenThreatIds.length,
      defaultCatalog: true,
    },
    selection: {
      systemTypes,
      overrides,
      applied,
      appliedAt,
      reviewAcknowledged: applied,
    },
    result,
    updatedAt: appliedAt,
  };
}

function restoreComparison(comparison, file, fullIndex, context) {
  const baseline = isRecord(comparison?.baseline) ? comparison.baseline : null;
  if (!baseline) return {};
  const customThreats = jsonClone(baseline.customThreats || []);
  const customIds = new Set(customThreats.map((item) => item.id));
  const foreign = describedThreats(baseline.catalogThreats);
  const index = comparisonIndex(fullIndex, foreign);
  const baselineCatalog = (baseline.catalogThreatIds || []).map((stableId) => {
    const threat = fullIndex.threatByStableId.get(stableId);
    if (!threat) throw new Error('Cannot restore unknown comparison threat ID: ' + stableId + '.');
    return jsonClone(threat.raw);
  });
  baselineCatalog.push(...foreign.map((entry) => entry.raw));
  const profileRuntime = restoreThreatProfile(baseline.threatProfile, file);
  return {
    baselineData: {
      riskModel: jsonClone(isRecord(baseline.riskModel) ? baseline.riskModel : file.riskModel),
      projectName: baseline.projectName,
      version: baseline.version,
      systemType: baseline.systemType,
      deploymentPhase: baseline.deploymentPhase,
      userGroup: baseline.userGroup,
      owner: baseline.owner,
      appId: baseline.appId,
      grcId: baseline.grcId,
      description: baseline.description,
      exportDate: baseline.exportDate,
      catalogName: '',
      catalogVersion: baseline.catalogVersion,
      baselineCatalog,
      customThreats,
      threatProfileSelection: profileRuntime.result,
      threats: restoreAssessments(baseline.assessments, index, customIds, context),
    },
  };
}

function buildRestorePayload(file, context, options = {}) {
  const index = importIndex(file, context);
  const customIds = new Set((file.customThreats || []).map((item) => item.id));
  const assessments = restoreAssessments(file.assessments, index, customIds, context);
  const migratedCompliance = migrateEuAiActComplianceChecks({
    checks: file.euComplianceChecks || {},
    schemaVersion: file.euComplianceKeySchemaVersion,
    orphans: file.euComplianceCheckOrphans || [],
  });
  const complianceEvidence = isRecord(file.euComplianceEvidence)
    ? jsonClone(file.euComplianceEvidence)
    : {};
  const complianceAttestations = normalizeEuAiActComplianceCheckAttestations(
    file.euComplianceCheckAttestations || {},
    { now: resolveComplianceAttestationBoundary(options.now, file.exportedAt) },
  );
  const euAiAct = {
    ...jsonClone(file.euAiAct),
    complianceChecks: jsonClone(migratedCompliance.checks),
    complianceKeySchemaVersion: migratedCompliance.schemaVersion,
    complianceCheckOrphans: jsonClone(migratedCompliance.orphans),
    complianceCheckMigration: jsonClone(migratedCompliance.migration),
    complianceEvidence,
    complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    complianceCheckAttestations: jsonClone(complianceAttestations),
  };

  const massnTrack = (file.trackedMitigations || []).map((item) => ({
    id: item.id,
    name: item.name,
    verantwortlich: item.owner,
    faellig: item.dueDate,
    status: item.status,
    threats: (item.threatIds || [])
      .map((id) => currentThreatKey(id, index, customIds))
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0),
  }));

  // The measure register travels in the canonical measure model. Threat links
  // return to the threat keys of this catalogue.
  const measureItems = isRecord(file.measures) ? file.measures.items || [] : [];
  const measures = measureItems.length
    ? {
        schemaVersion: MEASURES_BLOCK_SCHEMA_VERSION,
        items: measureItems.map((item) =>
          normalizeMeasure({
            ...jsonClone(item),
            links: (item.links || []).map((link) =>
              link?.type === 'threat'
                ? {
                    type: 'threat',
                    threatId: Number(currentThreatKey(String(link.threatId), index, customIds)),
                  }
                : link,
            ),
          }),
        ),
        idCounter: file.measures.idCounter,
      }
    : null;

  return {
    exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    minReaderVersion: COMBINED_ASSESSMENT_MIN_READER_VERSION,
    capabilities: [...COMBINED_ASSESSMENT_CAPABILITIES],
    appVersion: file.appVersion,
    docVersion: file.projectVersion,
    exportDate: file.exportedAt,
    riskModel: {
      id: file.riskModel.id,
      schemaVersion: file.riskModel.schemaVersion || file.riskModel.version,
      canonicalHash: optionalString(file.riskModel.canonicalHash),
    },
    system: jsonClone(file.system),
    project: jsonClone(file.project),
    iso: jsonClone(file.iso),
    versioning: jsonClone(file.versioning),
    threatProfileSelection: restoreThreatProfile(file.threatProfile, file),
    threatProfileState: restoreThreatProfile(file.threatProfile, file),
    compare: restoreComparison(file.comparison, file, index, context),
    summary: {},
    assessments,
    customThreats: jsonClone(file.customThreats),
    massnTrack,
    ...(measures ? { measures } : {}),
    customIdCounter: file.counters.customThreat,
    massnIdCounter: file.counters.trackedMitigation,
    euAiAct,
    euComplianceChecks: jsonClone(migratedCompliance.checks),
    euComplianceKeySchemaVersion: migratedCompliance.schemaVersion,
    euComplianceCheckOrphans: jsonClone(migratedCompliance.orphans),
    euComplianceEvidence: complianceEvidence,
    euComplianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    euComplianceCheckAttestations: jsonClone(complianceAttestations),
    gdpr: jsonClone(file.gdpr),
    fria: normalizeFriaSlice(file.fria),
    evidence: jsonClone(file.evidence),
    ...(isRecord(file.aiProposals) ? { aiProposals: jsonClone(file.aiProposals) } : {}),
    ...(hasOversight(file.oversight)
      ? {
          oversight: mapThreatKeys(normalizeOversight(file.oversight), (id) =>
            currentThreatKey(id, index, customIds),
          ).block,
        }
      : {}),
  };
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const child of Object.values(value)) deepFreeze(child);
  return value;
}

export async function prepareRkfProjectImport(input, context = {}) {
  let file;
  try {
    file = parseRkfProjectFile(input);
  } catch (error) {
    return {
      ok: false,
      file: null,
      errors: [error.message],
      warnings: [],
      compatibility: {
        status: 'incompatible',
        warnings: [],
        blockingErrors: [error.message],
      },
    };
  }

  const attestationNow = resolveComplianceAttestationClock(context.now);
  const validation = validateRkfProjectFile(file, { now: attestationNow });
  // The file brings its own catalog; without one it belongs to the shipped catalog.
  const content = isRecord(file.catalog) ? file.catalog.content : null;
  // The same for the risk model: it comes with the profile, without one it is the standard model.
  const profile = isRecord(file.customizationProfile) ? file.customizationProfile : null;
  const riskModel = riskModelOfProfile(context, profile);
  const readContext = { ...contextForCatalog(context, content), riskModel };
  const compatibility = checkRkfProjectCompatibility(file, readContext);
  const errors = [...validation.errors, ...compatibility.blockingErrors];
  if (content && !readContext.catalog?.content) errors.unshift('The threat catalog in the file is not valid.');
  if (validation.valid) {
    const integrity = await verifyRkfProjectFileIntegrity(file);
    if (!integrity.valid) errors.push(integrity.error);
  }
  const uniqueErrors = [...new Set(errors.filter(Boolean))];
  if (uniqueErrors.length) {
    return {
      ok: false,
      file: deepFreeze(file),
      errors: uniqueErrors,
      warnings: [...new Set([...validation.warnings, ...compatibility.warnings])],
      compatibility,
    };
  }

  const restorePayload = {
    ...(profile ? { customizationProfile: jsonClone(profile) } : {}),
    ...buildRestorePayload(file, readContext, { now: attestationNow }),
    // Never the raw content of the file.
    ...(content ? { threatCatalog: jsonClone(readContext.catalog.content) } : {}),
  };
  return deepFreeze({
    ok: true,
    status: compatibility.status,
    file,
    restorePayload,
    errors: [],
    warnings: [...new Set([...validation.warnings, ...compatibility.warnings])],
    compatibility,
  });
}

export async function commitPreparedRkfProjectImport(prepared, handlers = {}) {
  if (!prepared?.ok || !isRecord(prepared.restorePayload)) {
    return { ok: false, reason: 'not-prepared', error: new Error('Import is not prepared.') };
  }
  if (
    typeof handlers.captureCurrentState !== 'function' ||
    typeof handlers.applyRestore !== 'function' ||
    typeof handlers.rollbackRestore !== 'function'
  ) {
    return {
      ok: false,
      reason: 'invalid-handlers',
      error: new TypeError('Transactional import handlers are incomplete.'),
    };
  }

  let snapshot;
  try {
    snapshot = await handlers.captureCurrentState();
  } catch (error) {
    return { ok: false, reason: 'capture-failed', error, rolledBack: false };
  }

  try {
    const result = await handlers.applyRestore(jsonClone(prepared.restorePayload));
    if (result && result.ok === false) {
      throw result.error || new Error(result.reason || 'Restore handler failed.');
    }
    return { ok: true, result, rolledBack: false };
  } catch (error) {
    try {
      const rollbackResult = await handlers.rollbackRestore(snapshot);
      if (rollbackResult && rollbackResult.ok === false) {
        throw Object.assign(
          new Error(rollbackResult.reason || 'Rollback handler reported a persistence failure.'),
          { result: rollbackResult },
        );
      }
      return { ok: false, reason: 'restore-failed', error, rolledBack: true };
    } catch (rollbackError) {
      return {
        ok: false,
        reason: 'rollback-failed',
        error,
        rollbackError,
        rolledBack: false,
      };
    }
  }
}

export function serializeRkfProjectFile(value) {
  const validation = validateRkfProjectFile(value);
  if (!validation.valid) throw new Error(validation.errors.join(' '));
  const serialized = JSON.stringify(value, null, 2) + '\n';
  if (utf8Length(serialized) > RKF_PROJECT_FILE_MAX_BYTES) {
    throw new Error('Project file exceeds the maximum supported size.');
  }
  return serialized;
}
