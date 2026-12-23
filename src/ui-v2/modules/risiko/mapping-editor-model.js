/**
 * @file ui-v2/modules/risiko/mapping-editor-model.js
 * @module ui-v2/modules/risiko/mapping-editor-model
 *
 * Working-copy model of the profile editor for the field-mapped export.
 * Pure and without DOM: every function leaves its input unchanged and
 * returns a new object. Validation, source paths, transforms and rendering
 * stay in the tested engine (export/mapping-profile-engine.js); this module
 * only keeps the working copy in a state the engine accepts (binding keys
 * always equal the column names).

 */

import {
  validateMappingProfile,
  buildMappedTable,
  isAllowedSourcePath,
  SOURCE_PATHS_BY_MODULE,
  TRANSFORMS,
  MAPPING_PROFILE_SCHEMA_VERSION,
  MAPPING_PROFILE_MODULES,
} from '../../../export/mapping-profile-engine.js';

export const TARGET_TYPES = Object.freeze([
  'string',
  'integer',
  'number',
  'boolean',
  'date',
  'enum',
  'json',
]);
export const MAX_PIPELINE_STEPS = 4;
export const PREVIEW_ROWS = 10;

const PROFILE_ID_MAX = 64;
const LABEL_MAX = 120;
// Defaults for new identifiers; the interface passes them per language (NAMING_BY_LANG).
const COLUMN_PREFIX = 'spalte_';
const BLANK_ID_ROOT = 'profil';
const COPY_ID_SUFFIX = '-kopie';

/** Identifiers of new columns, profiles and copies in the interface language. */
export const NAMING_BY_LANG = Object.freeze({
  de: Object.freeze({
    columnPrefix: COLUMN_PREFIX,
    idRoot: BLANK_ID_ROOT,
    copySuffix: COPY_ID_SUFFIX,
  }),
  en: Object.freeze({ columnPrefix: 'column_', idRoot: 'profile', copySuffix: '-copy' }),
});

/**
 * Start values for transforms with a required argument, so that a newly
 * added step is valid right away (adjustable in the editor).
 */
const DEFAULT_STEP_ARGS = Object.freeze({
  truncate: 255,
  defaultIfEmpty: '',
  prefix: '',
  suffix: '',
  mapValue: '{}',
});

// ── internal helpers ────────────────────────────────────────────────────────────

/** Deep, detached copy (also of frozen templates). */
function clone(value) {
  if (value == null || typeof value !== 'object') return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return null;
  }
}

function emptyBinding() {
  return { from: 'empty', pipeline: [], fallback: '' };
}

function schemaOf(profile) {
  return Array.isArray(profile?.targetSchema) ? profile.targetSchema : [];
}

function columnNames(profile) {
  return schemaOf(profile)
    .map((c) => (c && typeof c.name === 'string' ? c.name : null))
    .filter((n) => n !== null);
}

/**
 * Aligns the binding keys exactly with the column names (engine contract):
 * missing bindings are added empty, surplus ones are dropped.
 */
function syncBindings(working) {
  const old =
    working.bindings && typeof working.bindings === 'object' && !Array.isArray(working.bindings)
      ? working.bindings
      : {};
  const next = {};
  for (const name of columnNames(working)) {
    next[name] = old[name] && typeof old[name] === 'object' ? old[name] : emptyBinding();
  }
  working.bindings = next;
  return working;
}

/** Takes a working copy and aligns the bindings. */
function working(profile) {
  const w = clone(profile) || {};
  if (!Array.isArray(w.targetSchema)) w.targetSchema = [];
  return syncBindings(w);
}

/** Valid prefix for column names (engine: letter or underscore first). */
function columnPrefix(prefix) {
  return typeof prefix === 'string' && /^[A-Za-z_][A-Za-z0-9._-]*$/.test(prefix)
    ? prefix
    : COLUMN_PREFIX;
}

function uniqueColumnName(existing, prefix = COLUMN_PREFIX) {
  const pre = columnPrefix(prefix);
  let n = existing.length + 1;
  let candidate = `${pre}${n}`;
  while (existing.includes(candidate)) {
    n += 1;
    candidate = `${pre}${n}`;
  }
  return candidate;
}

function idRoot(baseId, fallback) {
  return (
    String(baseId || fallback)
      .toLowerCase()
      .replace(/[^a-z0-9._-]/g, '-')
      .replace(/^[^a-z0-9]+/, '') || fallback
  );
}

/** Unique identifier `<root><suffix>`, `<root><suffix>-2`, … within 64 characters. */
function uniqueId(root, suffix, existingIds) {
  const taken = new Set(Array.isArray(existingIds) ? existingIds : []);
  const make = (tail) => `${root.slice(0, PROFILE_ID_MAX - tail.length)}${tail}`;
  let candidate = make(suffix);
  let n = 2;
  while (taken.has(candidate)) {
    candidate = make(`${suffix}-${n}`);
    n += 1;
  }
  return candidate;
}

function cellText(value) {
  if (value == null) return '';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return String(value);
}

// ── creating profiles ───────────────────────────────────────────────────────────

/**
 * New valid profile with one column (CSV). Without a name it carries its
 * identifier as name until the editor sets one.
 * @param {{ module?: string, existingIds?: string[], label?: string, columnPrefix?: string, idRoot?: string }} [opts]
 */
export function blankProfile({
  module = 'euAiAct',
  existingIds = [],
  label = '',
  columnPrefix: prefix = COLUMN_PREFIX,
  idRoot: root = BLANK_ID_ROOT,
} = {}) {
  const profileId = uniqueId(idRoot(root, BLANK_ID_ROOT), '', existingIds);
  const name = `${columnPrefix(prefix)}1`;
  const text = typeof label === 'string' ? label.trim() : '';
  return {
    schemaVersion: MAPPING_PROFILE_SCHEMA_VERSION,
    profileId,
    label: (text || profileId).slice(0, LABEL_MAX),
    module,
    targetKind: 'csv',
    description: '',
    csv: { delimiter: ',', lineEnding: 'CRLF', bom: true, header: true, quoteAll: false },
    json: { rootKey: 'records', wrapEnvelope: true, pretty: true },
    targetSchema: [{ name, type: 'string', required: false }],
    bindings: { [name]: emptyBinding() },
  };
}

/**
 * Copy of a profile (also of a built-in template) as the user's own profile.
 * @param {object} profile
 * @param {{ existingIds?: string[], labelSuffix?: string, idSuffix?: string }} [opts]
 */
export function cloneForCopy(
  profile,
  { existingIds = [], labelSuffix = '', idSuffix = COPY_ID_SUFFIX } = {},
) {
  const w = working(profile);
  delete w.builtIn;
  const tail =
    typeof idSuffix === 'string' && /^[a-z0-9._-]+$/.test(idSuffix) ? idSuffix : COPY_ID_SUFFIX;
  w.profileId = uniqueId(idRoot(w.profileId, BLANK_ID_ROOT), tail, existingIds);
  const suffix = typeof labelSuffix === 'string' ? labelSuffix : '';
  const base = typeof w.label === 'string' ? w.label : '';
  w.label = `${base.slice(0, Math.max(0, LABEL_MAX - suffix.length))}${suffix}`;
  return w;
}

/** Allowed source paths of a module (empty for an unknown module). */
export function sourcePathsFor(module) {
  const paths = SOURCE_PATHS_BY_MODULE[module];
  return paths ? [...paths] : [];
}

// Result of the collection check per module and source-path set (pure function, so it can be cached).
const mixCache = new Map();
/** Do these item.* source paths use fields from different collections? (verdict of the engine) */
function mixesCollections(module, sources) {
  const key = `${module}|${[...sources].sort().join('|')}`;
  if (mixCache.has(key)) return mixCache.get(key);
  const names = sources.map((_, i) => `c${i}`);
  const probe = {
    schemaVersion: MAPPING_PROFILE_SCHEMA_VERSION,
    profileId: 'probe',
    label: 'probe',
    module,
    targetKind: 'csv',
    targetSchema: names.map((name) => ({ name, type: 'string', required: false })),
    bindings: Object.fromEntries(
      names.map((n, i) => [n, { from: 'field', source: sources[i], pipeline: [] }]),
    ),
  };
  const mixed = (validateMappingProfile(probe).issues || []).some(
    (i) => i.code === 'mixedCollections',
  );
  if (mixCache.size > 2000) mixCache.clear();
  mixCache.set(key, mixed);
  return mixed;
}

/**
 * Source paths for column `name` that fit the field bindings of the other columns: a profile
 * iterates exactly one collection, so item.* fields of other collections are left out. If the other
 * bindings already do not fit together, every path stays selectable.
 */
export function compatibleSourcePaths(profile, name) {
  const module = profile?.module;
  const all = sourcePathsFor(module);
  const bindings =
    profile?.bindings && typeof profile.bindings === 'object' ? profile.bindings : {};
  const others = [
    ...new Set(
      Object.entries(bindings)
        .filter(
          ([key, b]) =>
            key !== name &&
            b?.from === 'field' &&
            typeof b.source === 'string' &&
            b.source.startsWith('item.') &&
            isAllowedSourcePath(module, b.source),
        )
        .map(([, b]) => b.source),
    ),
  ];
  if (!others.length || mixesCollections(module, others)) return all;
  return all.filter((p) => !p.startsWith('item.') || !mixesCollections(module, [...others, p]));
}

// ── columns ─────────────────────────────────────────────────────────────────────

/** Appends a column: type text, empty binding, unique name (`<prefix>N`). */
export function addColumn(profile, { name, prefix } = {}) {
  const w = working(profile);
  const existing = columnNames(w);
  const wanted = typeof name === 'string' ? name.trim() : '';
  const finalName =
    wanted && !existing.includes(wanted) ? wanted : uniqueColumnName(existing, prefix);
  w.targetSchema.push({ name: finalName, type: 'string', required: false });
  w.bindings[finalName] = emptyBinding();
  return w;
}

/** Removes a column together with its binding. */
export function removeColumn(profile, name) {
  const w = working(profile);
  w.targetSchema = w.targetSchema.filter((c) => c?.name !== name);
  return syncBindings(w);
}

/**
 * Renames a column; the binding follows.
 * @returns {{ profile: object, error: 'duplicate'|'empty'|null }}
 */
export function renameColumn(profile, oldName, newName) {
  const w = working(profile);
  const next = typeof newName === 'string' ? newName.trim() : '';
  if (!next) return { profile: w, error: 'empty' };
  if (next === oldName) return { profile: w, error: null };
  if (columnNames(w).includes(next)) return { profile: w, error: 'duplicate' };
  const col = w.targetSchema.find((c) => c?.name === oldName);
  if (!col) return { profile: w, error: null };
  col.name = next;
  const bindings = {};
  for (const [key, value] of Object.entries(w.bindings)) {
    bindings[key === oldName ? next : key] = value;
  }
  w.bindings = bindings;
  return { profile: syncBindings(w), error: null };
}

/** Moves a column by one position (it stays put at either end). */
export function moveColumn(profile, name, delta) {
  const w = working(profile);
  const from = w.targetSchema.findIndex((c) => c?.name === name);
  const to = from + (delta < 0 ? -1 : 1);
  if (from < 0 || to < 0 || to >= w.targetSchema.length) return w;
  const [col] = w.targetSchema.splice(from, 1);
  w.targetSchema.splice(to, 0, col);
  return syncBindings(w);
}

/**
 * Changes the properties of a column. `maxLength` applies to text only,
 * `enumValues` to selection lists only; `maxLength: null` removes the limit.
 * @param {{ type?: string, required?: boolean, maxLength?: number|null, enumValues?: string[] }} patch
 */
export function updateColumn(profile, name, patch = {}) {
  const w = working(profile);
  const col = w.targetSchema.find((c) => c?.name === name);
  if (!col) return w;
  const p = patch && typeof patch === 'object' ? patch : {};
  if (p.type !== undefined) col.type = p.type;
  if (p.required !== undefined) col.required = p.required === true;
  if (p.maxLength !== undefined) {
    if (p.maxLength === null || p.maxLength === '') delete col.maxLength;
    else col.maxLength = p.maxLength;
  }
  if (p.enumValues !== undefined) {
    col.enumValues = Array.isArray(p.enumValues) ? [...p.enumValues] : p.enumValues;
  }
  if (col.type !== 'string') delete col.maxLength;
  if (col.type !== 'enum') delete col.enumValues;
  return w;
}

// ── bindings and transforms ─────────────────────────────────────────────────────

/**
 * Sets the binding of a column. Without `pipeline` the current transforms
 * are kept.
 * @param {{ from: 'field'|'const'|'empty', source?: string, value?: *, pipeline?: object[] }} binding
 */
export function setBinding(profile, name, binding = {}) {
  const w = working(profile);
  if (!Object.prototype.hasOwnProperty.call(w.bindings, name)) return w;
  const prev = w.bindings[name] || emptyBinding();
  const b = binding && typeof binding === 'object' ? binding : {};
  const next = {
    from: b.from,
    pipeline: clone(Array.isArray(b.pipeline) ? b.pipeline : prev.pipeline) || [],
    fallback: typeof prev.fallback === 'string' ? prev.fallback : '',
  };
  if (b.from === 'field') next.source = b.source;
  if (b.from === 'const') next.value = b.value;
  w.bindings[name] = next;
  return w;
}

/**
 * Appends a transform (at most MAX_PIPELINE_STEPS).
 * @returns {{ profile: object, error: 'limit'|null }}
 */
export function addPipelineStep(profile, name, op) {
  const w = working(profile);
  const b = w.bindings[name];
  if (!b) return { profile: w, error: null };
  const pipeline = Array.isArray(b.pipeline) ? b.pipeline : [];
  if (pipeline.length >= MAX_PIPELINE_STEPS) return { profile: w, error: 'limit' };
  const step = { op };
  if (TRANSFORMS[op] && Object.prototype.hasOwnProperty.call(DEFAULT_STEP_ARGS, op)) {
    step.arg = DEFAULT_STEP_ARGS[op];
  }
  b.pipeline = [...pipeline, step];
  return { profile: w, error: null };
}

/** Removes the transform at position `index`. */
export function removePipelineStep(profile, name, index) {
  const w = working(profile);
  const b = w.bindings[name];
  if (!b || !Array.isArray(b.pipeline)) return w;
  b.pipeline = b.pipeline.filter((_, i) => i !== index);
  return w;
}

/**
 * Switches the module. Field bindings whose source path is not allowed in
 * the new module become empty.
 */
export function setModule(profile, module) {
  const w = working(profile);
  w.module = module;
  for (const [name, b] of Object.entries(w.bindings)) {
    if (b?.from === 'field' && !isAllowedSourcePath(module, b.source)) {
      w.bindings[name] = emptyBinding();
    }
  }
  return w;
}

// ── validation and preview ──────────────────────────────────────────────────────

/** Thin wrapper around the validation of the engine. */
export function checkProfile(profile) {
  const res = validateMappingProfile(profile);
  return {
    ok: res.ok === true,
    issues: (res.issues || []).map((i) => ({
      code: i.code,
      params: { ...(i.params || {}) },
      ...(i.path ? { path: i.path } : {}),
    })),
  };
}

/**
 * Preview of the first PREVIEW_ROWS rows. Never throws.
 * @returns {{ ok: boolean, header: string[], rows: string[][], empty: boolean, issues: object[] }}
 */
export function previewTable(profile, model, meta) {
  const header = columnNames(profile);
  const check = checkProfile(profile);
  if (!check.ok) return { ok: false, header, rows: [], empty: true, issues: check.issues };
  try {
    const normalized = validateMappingProfile(profile).normalized;
    const table = buildMappedTable(normalized, model || {}, meta || {}, { strict: false });
    const rows = table.rows
      .slice(0, PREVIEW_ROWS)
      .map((row) => table.columns.map((c) => cellText(row[c])));
    return {
      ok: true,
      header: [...table.columns],
      rows,
      empty: table.rows.length === 0,
      issues: (table.issues || []).map((i) => ({ code: i.code, params: { ...(i.params || {}) } })),
    };
  } catch (err) {
    return {
      ok: false,
      header,
      rows: [],
      empty: true,
      issues: [
        {
          code: err && typeof err.code === 'string' && err.code ? err.code : 'previewFailed',
          params: { ...(err?.params || {}) },
        },
      ],
    };
  }
}

/** Allowed modules (for selection fields). */
export const EDITOR_MODULES = MAPPING_PROFILE_MODULES;
