/**
 * @file src/portfolio/ai-system-validate.js
 * @module portfolio/ai-system-validate
 *
 * Hand-written validator for the canonical AI system contract
 * (ai-system.v1).
 *
 * Implemented without a JSON Schema library on purpose (no additional
 * dependencies). The checks mirror the contract: enum lists, required fields
 * and strictness (additionalProperties: false).
 *
 * The exported enum constants are also the single source for UI selects
 * (inventory and system record forms): display text comes only from i18n;
 * the tokens here are canonical keys (no language text in the data model,
 * consistent with src/core/system-data.js).
 */

// ── Canonical enum keys (same as the contract) ──────────────────────────────

/** Contract version of this validator. */
export const AI_SYSTEM_SCHEMA_VERSION = 'ai-system.v1';

/** Canonical system type keys (source: src/core/system-data.js, SYSTEM_TYPE_LABELS). */
export const SYSTEM_TYPE_KEYS = Object.freeze([
  'ragInternal', 'ragPublic', 'llmApi', 'agentic', 'mlClass', 'genImage', 'other',
]);

/** Lifecycle status in the inventory (the step-1 phases plus 'retired'). */
export const LIFECYCLE_KEYS = Object.freeze([
  'planning', 'development', 'pilot', 'production', 'retired',
]);

/** Canonical user group keys (source: src/core/system-data.js, USER_GROUP_LABELS). */
export const USER_GROUP_KEYS = Object.freeze([
  'internal', 'external', 'both', 'systems',
]);

/** Business criticality (cockpit dimension, independent of the residual risk). */
export const CRITICALITY_KEYS = Object.freeze([
  'low', 'medium', 'high', 'critical',
]);

/** Allowed provenance sources of an inventory entry ('migration': adopted from an assessment). */
export const PROVENANCE_SOURCES = Object.freeze([
  'manual', 'migration', 'import-file',
]);

/** Required fields of the contract (schema.required). */
export const REQUIRED_FIELDS = Object.freeze([
  'schemaVersion', 'id', 'name', 'createdAt', 'updatedAt',
]);

/** Allowed top-level properties (additionalProperties: false). */
export const KNOWN_TOP_LEVEL_KEYS = Object.freeze([
  'schemaVersion', 'id', 'name', 'description', 'systemTypes', 'lifecycleStatus',
  'userGroup', 'owner', 'ownership', 'orgUnit', 'criticality', 'industry',
  'tags', 'externalRefs', 'provenance', 'reviewIntervalMonths',
  'createdAt', 'updatedAt',
]);

/** Pattern of the system identity (stable and opaque). */
export const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{3,63}$/;

// ── Internal check helpers (pure functions, no I/O) ─────────────────────────

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkString(errors, path, value, { min = 0, max = Infinity } = {}) {
  if (typeof value !== 'string') {
    errors.push(`${path}: must be a string`);
    return;
  }
  if (value.length < min) errors.push(`${path}: must have at least ${min} character(s)`);
  if (value.length > max) errors.push(`${path}: must have at most ${max} character(s)`);
}

function checkEnum(errors, path, value, allowed) {
  if (!allowed.includes(value)) {
    errors.push(`${path}: must be one of [${allowed.join(', ')}]`);
  }
}

/**
 * Contract fields with "format": "date-time" are checked pragmatically:
 * string, basic ISO-8601 form, parseable. The store writes only
 * `new Date().toISOString()`; the check catches corrupt persisted data.
 */
function checkDateTime(errors, path, value) {
  if (typeof value !== 'string'
    || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)
    || Number.isNaN(Date.parse(value))) {
    errors.push(`${path}: must be an ISO-8601 date-time string`);
  }
}

function checkStrictKeys(errors, path, obj, allowed) {
  for (const key of Object.keys(obj)) {
    if (!allowed.includes(key)) {
      errors.push(`${path ? `${path}.` : ''}${key}: additional property not allowed`);
    }
  }
}

function checkUniqueItems(errors, path, arr) {
  const seen = new Set();
  for (const item of arr) {
    const token = typeof item === 'string' ? item : JSON.stringify(item);
    if (seen.has(token)) {
      errors.push(`${path}: items must be unique`);
      return;
    }
    seen.add(token);
  }
}

/** An ownership role is either a name string or an object { name, email }. */
function validateOwnershipRole(errors, path, value) {
  if (typeof value === 'string') {
    checkString(errors, path, value, { max: 200 });
    return;
  }
  if (!isPlainObject(value)) {
    errors.push(`${path}: must be a string or an object { name, email }`);
    return;
  }
  checkStrictKeys(errors, path, value, ['name', 'email']);
  if (typeof value.name !== 'string' || value.name.length < 1) {
    errors.push(`${path}.name: must be a non-empty string`);
  } else if (value.name.length > 200) {
    errors.push(`${path}.name: must have at most 200 character(s)`);
  }
  if (value.email !== undefined) checkString(errors, `${path}.email`, value.email, { max: 200 });
}

function validateOwnership(errors, value) {
  if (!isPlainObject(value)) {
    errors.push('ownership: must be an object');
    return;
  }
  const allowed = ['businessOwner', 'technicalOwner', 'riskOwner'];
  checkStrictKeys(errors, 'ownership', value, allowed);
  for (const field of allowed) {
    if (value[field] !== undefined) validateOwnershipRole(errors, `ownership.${field}`, value[field]);
  }
}

/**
 * Normalizes an ownership role to the object form. A name string becomes
 * { name: string }; an object keeps its trimmed name and email; anything else
 * returns null (no owner set).
 * @param {string|{name:string,email?:string}|null|undefined} value
 * @returns {{name:string,email?:string}|null}
 */
export function normalizeOwnershipRole(value) {
  if (typeof value === 'string') {
    const name = value.trim();
    return name ? { name } : null;
  }
  if (isPlainObject(value) && typeof value.name === 'string' && value.name.trim()) {
    const normalized = { name: value.name.trim() };
    if (typeof value.email === 'string' && value.email.trim()) normalized.email = value.email.trim();
    return normalized;
  }
  return null;
}

function validateExternalRefs(errors, value) {
  if (!isPlainObject(value)) {
    errors.push('externalRefs: must be an object');
    return;
  }
  const scalarFields = ['appId', 'grcRefId', 'cmdbCiSysId', 'cmdbCiName'];
  checkStrictKeys(errors, 'externalRefs', value, [...scalarFields, 'other']);
  for (const field of scalarFields) {
    if (value[field] !== undefined) checkString(errors, `externalRefs.${field}`, value[field], { max: 200 });
  }
  if (value.other !== undefined) {
    if (!Array.isArray(value.other)) {
      errors.push('externalRefs.other: must be an array');
    } else {
      if (value.other.length > 16) errors.push('externalRefs.other: must have at most 16 items');
      value.other.forEach((entry, idx) => {
        const path = `externalRefs.other[${idx}]`;
        if (!isPlainObject(entry)) {
          errors.push(`${path}: must be an object`);
          return;
        }
        checkStrictKeys(errors, path, entry, ['label', 'id']);
        if (entry.label === undefined) errors.push(`${path}.label: required`);
        else checkString(errors, `${path}.label`, entry.label, { min: 1, max: 100 });
        if (entry.id === undefined) errors.push(`${path}.id: required`);
        else checkString(errors, `${path}.id`, entry.id, { min: 1, max: 200 });
      });
    }
  }
}

function validateProvenance(errors, value) {
  if (!isPlainObject(value)) {
    errors.push('provenance: must be an object');
    return;
  }
  checkStrictKeys(errors, 'provenance', value, ['source', 'importedAt', 'sourceRef']);
  if (value.source === undefined) {
    errors.push('provenance.source: required');
  } else {
    checkEnum(errors, 'provenance.source', value.source, PROVENANCE_SOURCES);
  }
  if (value.importedAt !== undefined) checkDateTime(errors, 'provenance.importedAt', value.importedAt);
  if (value.sourceRef !== undefined) checkString(errors, 'provenance.sourceRef', value.sourceRef, { max: 500 });
}

// ── Public API ──────────────────────────────────────────────────────────────

/**
 * Validates an object against the AI system contract v1.
 *
 * Strict like the schema: unknown properties (on every level with
 * `additionalProperties: false`) are errors, as are enum, type and length
 * violations. The function never throws; all findings are collected in
 * `errors` (deterministic, one entry per violation, format `path: reason`).
 *
 * @param {unknown} obj candidate (typically a store entry or an import row)
 * @returns {{ ok: boolean, errors: string[] }}
 */
export function validateAiSystem(obj) {
  const errors = [];

  if (!isPlainObject(obj)) {
    return { ok: false, errors: ['system: must be a non-null object'] };
  }

  checkStrictKeys(errors, '', obj, KNOWN_TOP_LEVEL_KEYS);

  for (const field of REQUIRED_FIELDS) {
    if (obj[field] === undefined) errors.push(`${field}: required`);
  }

  if (obj.schemaVersion !== undefined && obj.schemaVersion !== AI_SYSTEM_SCHEMA_VERSION) {
    errors.push(`schemaVersion: must be the constant "${AI_SYSTEM_SCHEMA_VERSION}"`);
  }

  if (obj.id !== undefined) {
    if (typeof obj.id !== 'string' || !ID_PATTERN.test(obj.id)) {
      errors.push('id: must match ^[A-Za-z0-9][A-Za-z0-9._-]{3,63}$');
    }
  }

  if (obj.name !== undefined) checkString(errors, 'name', obj.name, { min: 1, max: 200 });
  if (obj.description !== undefined) checkString(errors, 'description', obj.description, { max: 4000 });

  if (obj.systemTypes !== undefined) {
    if (!Array.isArray(obj.systemTypes)) {
      errors.push('systemTypes: must be an array');
    } else {
      if (obj.systemTypes.length > 7) errors.push('systemTypes: must have at most 7 items');
      checkUniqueItems(errors, 'systemTypes', obj.systemTypes);
      obj.systemTypes.forEach((item, idx) => checkEnum(errors, `systemTypes[${idx}]`, item, SYSTEM_TYPE_KEYS));
    }
  }

  if (obj.lifecycleStatus !== undefined) checkEnum(errors, 'lifecycleStatus', obj.lifecycleStatus, LIFECYCLE_KEYS);
  if (obj.userGroup !== undefined) checkEnum(errors, 'userGroup', obj.userGroup, USER_GROUP_KEYS);
  if (obj.owner !== undefined) checkString(errors, 'owner', obj.owner, { max: 200 });
  if (obj.ownership !== undefined) validateOwnership(errors, obj.ownership);
  if (obj.orgUnit !== undefined) checkString(errors, 'orgUnit', obj.orgUnit, { max: 200 });
  if (obj.criticality !== undefined) checkEnum(errors, 'criticality', obj.criticality, CRITICALITY_KEYS);
  if (obj.industry !== undefined) checkString(errors, 'industry', obj.industry, { max: 200 });

  if (obj.tags !== undefined) {
    if (!Array.isArray(obj.tags)) {
      errors.push('tags: must be an array');
    } else {
      if (obj.tags.length > 32) errors.push('tags: must have at most 32 items');
      checkUniqueItems(errors, 'tags', obj.tags);
      obj.tags.forEach((tag, idx) => checkString(errors, `tags[${idx}]`, tag, { min: 1, max: 64 }));
    }
  }

  if (obj.externalRefs !== undefined) validateExternalRefs(errors, obj.externalRefs);
  if (obj.provenance !== undefined) validateProvenance(errors, obj.provenance);

  if (obj.reviewIntervalMonths !== undefined) {
    if (!Number.isInteger(obj.reviewIntervalMonths)
      || obj.reviewIntervalMonths < 1
      || obj.reviewIntervalMonths > 120) {
      errors.push('reviewIntervalMonths: must be an integer between 1 and 120');
    }
  }

  if (obj.createdAt !== undefined) checkDateTime(errors, 'createdAt', obj.createdAt);
  if (obj.updatedAt !== undefined) checkDateTime(errors, 'updatedAt', obj.updatedAt);

  return { ok: errors.length === 0, errors };
}
