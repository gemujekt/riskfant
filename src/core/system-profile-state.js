/**
 * @file core/system-profile-state.js
 *
 * Storage contract of the guided system profile (step 1). The profile lives
 * in the regular `project` state slice as `project.systemProfile`, so
 * autosave, versions, the combined JSON export/import, portfolio snapshots
 * and the project file carry it like every other step-1 field.
 *
 * This module is rule-free on purpose: it only checks the structure, so the
 * core restore and file paths do not bundle the recommendation rules. Option
 * IDs are validated against the rules by threat-profiles/system-profile-model.js.
 */

export const SYSTEM_PROFILE_STATE_KEY = 'systemProfile';
export const SYSTEM_PROFILE_STORED_AXES = Object.freeze([
  'arch',
  'purpose',
  'users',
  'roles',
  'phase',
]);
// Version of the stored profile shape; readers accept exactly this version.
export const SYSTEM_PROFILE_STORED_SCHEMA_VERSION = 1;
const ORIGINS = new Set(['user']);
const MAX_VALUES_PER_AXIS = 64;
const MAX_VALUE_LENGTH = 64;
const VALUE_PATTERN = /^[A-Za-z][A-Za-z0-9-]*$/;

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Structural copy of a stored profile, or null when the value is not a
 * profile of the stored schema version. Unknown keys are dropped; values must
 * be short identifier strings.
 */
export function sanitizeStoredSystemProfile(raw) {
  if (!isRecord(raw) || raw.schemaVersion !== SYSTEM_PROFILE_STORED_SCHEMA_VERSION) return null;
  const out = {
    schemaVersion: SYSTEM_PROFILE_STORED_SCHEMA_VERSION,
    rulesVersion: typeof raw.rulesVersion === 'string' ? raw.rulesVersion.slice(0, 32) : '',
  };
  for (const axis of SYSTEM_PROFILE_STORED_AXES) {
    const values = Array.isArray(raw[axis]) ? raw[axis] : [];
    out[axis] = [
      ...new Set(
        values.filter(
          (value) =>
            typeof value === 'string' &&
            value.length <= MAX_VALUE_LENGTH &&
            VALUE_PATTERN.test(value),
        ),
      ),
    ].slice(0, MAX_VALUES_PER_AXIS);
  }
  out.origin = ORIGINS.has(raw.origin) ? raw.origin : 'user';
  return out;
}

/**
 * Validation errors for a stored profile (file import paths). An absent
 * profile is valid; a present one must be structurally exact.
 */
export function systemProfileValidationErrors(value, path = 'project.systemProfile') {
  if (value === undefined) return [];
  const errors = [];
  if (!isRecord(value)) return [path + ' must be an object.'];
  const allowed = new Set([
    'schemaVersion',
    'rulesVersion',
    'origin',
    ...SYSTEM_PROFILE_STORED_AXES,
  ]);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) errors.push(path + ' contains an unsupported key: ' + key + '.');
  }
  if (value.schemaVersion !== SYSTEM_PROFILE_STORED_SCHEMA_VERSION) {
    errors.push(path + '.schemaVersion must be ' + SYSTEM_PROFILE_STORED_SCHEMA_VERSION + '.');
  }
  if (typeof value.rulesVersion !== 'string') errors.push(path + '.rulesVersion must be a string.');
  if (!ORIGINS.has(value.origin)) errors.push(path + '.origin must be user.');
  for (const axis of SYSTEM_PROFILE_STORED_AXES) {
    const values = value[axis];
    if (
      !Array.isArray(values) ||
      values.length > MAX_VALUES_PER_AXIS ||
      values.some(
        (item) =>
          typeof item !== 'string' || item.length > MAX_VALUE_LENGTH || !VALUE_PATTERN.test(item),
      )
    ) {
      errors.push(path + '.' + axis + ' must be an array of option identifiers.');
    }
  }
  return errors;
}
