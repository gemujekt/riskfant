/**
 * Fail-closed normalization of persisted EU AI Act compliance checks.
 *
 * Checks are keyed by stable control identities
 * (EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION). An entry that does not attest a
 * control of the current catalogue (unknown control ID, non-stable key,
 * non-boolean value, unsupported key schema) never becomes an operative
 * attestation; it is retained as a review orphan instead.
 */

import { OBLIGATIONS_CATALOG } from '../data/eu-ai-act/obligations.js';
import {
  EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
  isEuAiActStableComplianceKey,
  readEuAiActControlIdFromKey,
} from '../data/eu-ai-act/compliance-controls.js';

const MAX_ORPHANS = 2000;

function catalogControlIds(obligation) {
  if (!obligation || typeof obligation !== 'object') return [];
  const requirements = Array.isArray(obligation.sections)
    ? obligation.sections.flatMap((section) => section.requirements || [])
    : obligation.requirements || [];
  return requirements.map((requirement) => requirement.controlId || '');
}

const KNOWN_CONTROL_IDS = new Set(Object.values(OBLIGATIONS_CATALOG).flatMap(catalogControlIds));

function normalizeOrphan(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const key = String(value.key || '')
    .trim()
    .slice(0, 512);
  if (!key) return null;
  return {
    key,
    value: value.value === true,
    reason: String(value.reason || 'compliance-check-requires-review')
      .trim()
      .slice(0, 256),
    sourceSchemaVersion: String(value.sourceSchemaVersion || EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION)
      .trim()
      .slice(0, 128),
    candidateControlIds: Array.isArray(value.candidateControlIds)
      ? value.candidateControlIds
          .map((item) => String(item || '').trim())
          .filter((item) => KNOWN_CONTROL_IDS.has(item))
          .slice(0, 10)
      : [],
  };
}

function appendOrphan(target, value) {
  const orphan = normalizeOrphan(value);
  if (!orphan || target.length >= MAX_ORPHANS) return;
  const fingerprint = `${orphan.key}\u001f${orphan.reason}\u001f${orphan.value}`;
  if (
    target.some(
      (entry) => `${entry.key}\u001f${entry.reason}\u001f${entry.value}` === fingerprint,
    )
  ) {
    return;
  }
  target.push(orphan);
}

function rejectionReason(key, value, schemaSupported) {
  if (!schemaSupported) return 'unsupported-compliance-key-schema-version';
  if (typeof value !== 'boolean') return 'invalid-non-boolean-compliance-value';
  if (!isEuAiActStableComplianceKey(key)) return 'non-stable-compliance-key';
  if (!KNOWN_CONTROL_IDS.has(readEuAiActControlIdFromKey(key))) return 'unknown-stable-control-id';
  return '';
}

/**
 * @returns {{checks: object, orphans: object[], schemaVersion: string, migration: object}}
 */
export function migrateEuAiActComplianceChecks({
  checks = {},
  schemaVersion = '',
  orphans = [],
} = {}) {
  const sourceSchemaVersion = String(schemaVersion || '').trim();
  const schemaSupported =
    !sourceSchemaVersion || sourceSchemaVersion === EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION;
  const nextChecks = {};
  const nextOrphans = [];
  (Array.isArray(orphans) ? orphans : []).forEach((orphan) => appendOrphan(nextOrphans, orphan));
  const entries =
    checks && typeof checks === 'object' && !Array.isArray(checks) ? Object.entries(checks) : [];
  entries.forEach(([rawKey, value]) => {
    const key = String(rawKey || '').trim();
    const reason = rejectionReason(key, value, schemaSupported);
    if (!reason) {
      nextChecks[key] = value;
      return;
    }
    appendOrphan(nextOrphans, {
      key,
      value,
      reason,
      sourceSchemaVersion: sourceSchemaVersion || EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
    });
  });
  return {
    checks: nextChecks,
    orphans: nextOrphans,
    schemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
    migration: {
      from: sourceSchemaVersion || EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
      to: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
      mappedCount: 0,
      reviewCount: nextOrphans.length,
      mappings: [],
    },
  };
}

/**
 * Classify the requirement key of a measure link: a stable key of a current
 * control is 'current', a stable key of an unknown control needs review, any
 * other key is not managed by the EU AI Act checklist.
 */
export function migrateEuAiActRequirementLinkKey(requirementKey) {
  const normalizedKey = String(requirementKey || '').trim();
  if (!normalizedKey) return { status: 'invalid', requirementKey: '' };
  if (!isEuAiActStableComplianceKey(normalizedKey)) {
    return { status: 'unmanaged', requirementKey: normalizedKey };
  }
  const controlId = readEuAiActControlIdFromKey(normalizedKey);
  if (KNOWN_CONTROL_IDS.has(controlId)) {
    return { status: 'current', requirementKey: normalizedKey, controlId };
  }
  return {
    status: 'review-required',
    requirementKey: normalizedKey,
    reason: 'unknown-stable-control-id',
    candidateControlIds: [],
  };
}
