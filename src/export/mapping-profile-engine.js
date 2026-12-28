/**
 * @file export/mapping-profile-engine.js
 * @module export/mapping-profile-engine
 *
 * Pure engine for user-definable EA/GRC export MAPPING PROFILES, scoped
 * to the EU AI Act model. A profile declares a TARGET SCHEMA (the columns of the
 * target import system, with types/required/enum domains) plus BINDINGS that
 * map each target column to a whitelisted source path of the export model, through an
 * ordered, whitelisted transform pipeline. The engine validates a profile, then
 * renders the export model into CSV or JSON shaped by the profile.
 *
 * SECURITY / PURITY:
 *   - No DOM, no window, no I/O, no Date.now() - deterministic, identical in Node
 *     and the browser; only the day of a point in time depends on the time zone.
 *     Only the CSV cell helpers and the calendar helpers are imported.
 *   - Transforms are a FROZEN registry; `applyPipeline` does only registry lookup
 *     (no eval / Function / dynamic dispatch). A throwing transform is caught.
 *   - `source` paths must be in SOURCE_PATHS (a profile can never read arbitrary
 *     object paths); validation rejects anything else at author/import time.
 */

import { localDay } from '../core/calendar.js';
import { isCalendarDay } from '../utils/calendar-day.js';
import { escapeCSV, neutralizeCsvFormula } from './utils.js';

export const MAPPING_PROFILE_SCHEMA_VERSION = '1.0';
// Name of the EU AI Act module, exported as a shorthand constant.
export const MAPPING_PROFILE_MODULE = 'euAiAct';
const MAX_TARGET_COLUMNS = 200;
const MAX_PIPELINE_STEPS = 4;

// ── Typed issues ────────────────────────────────────────────────────────
// Every validation error, render error and render warning carries a stable CODE
// plus PARAMS. The English `message`/`errors[]`/`warnings[]` strings remain for
// logs and plain-text callers; the UI/run layer translate the typed issue
// via i18n (export.mapping.error.<code>, mapping-profile-messages.js) instead of
// concatenating English text.
const MAPPING_ISSUE_TEMPLATES_EN = Object.freeze({
  profileNotObject: 'Profile must be a JSON object.',
  schemaVersion: 'schemaVersion must be "{expected}".',
  profileId: 'profileId must match /^[a-z0-9][a-z0-9._-]{1,63}$/.',
  label: 'label must be a non-empty string up to 120 chars.',
  module: 'module must be one of: {modules}.',
  targetKind: 'targetKind must be "csv" or "json".',
  description: 'description must be a string up to 500 chars.',
  csvDelimiter: 'csv.delimiter must be ",", ";" or tab.',
  csvLineEnding: 'csv.lineEnding must be CRLF or LF.',
  jsonRootKey: 'json.rootKey must match /^[A-Za-z_]\\w*$/.',
  targetSchemaSize: 'targetSchema must be an array of 1..{max} columns.',
  columnNotObject: 'targetSchema[{index}] must be an object.',
  columnName: 'targetSchema[{index}].name is invalid.',
  columnNameDuplicate: 'targetSchema[{index}].name "{name}" is duplicated.',
  columnType: 'targetSchema[{index}].type is invalid.',
  enumValues: 'targetSchema[{index}].enumValues must be a non-empty string array for enum.',
  maxLength:
    'targetSchema[{index}].maxLength is only valid as a positive integer on a string column.',
  bindingsNotObject: 'bindings must be an object.',
  bindingMissing: 'bindings is missing an entry for column "{column}".',
  bindingExtra: 'bindings has an extra entry "{column}" with no matching column.',
  bindingNotObject: 'bindings["{column}"] must be an object.',
  bindingFrom: 'bindings["{column}"].from must be field|const|empty.',
  bindingSource: 'bindings["{column}"].source "{source}" is not an allowed source path.',
  bindingConst: 'bindings["{column}"].value must be a JSON scalar for from:"const".',
  pipelineNotArray: 'bindings["{column}"].pipeline must be an array.',
  pipelineTooLong: 'bindings["{column}"].pipeline exceeds {max} steps.',
  pipelineOpUnknown: 'bindings["{column}"].pipeline[{step}].op is not a known transform.',
  pipelineArg: 'bindings["{column}"].pipeline[{step}] ({op}) {reasonText}.',
  mixedCollections:
    'bindings mix item.* sources from different collections (each profile iterates exactly one of: {collections}).',
  sourcePathNotAllowed: 'Source path not allowed: {path}',
  enumDomain: 'Value "{value}" is not in the enum domain (column "{column}", row {row}).',
  requiredEmpty: 'Required value is empty (column "{column}", row {row}).',
  truncated: 'Value truncated to {max} chars (column "{column}", row {row}).',
  rowDropped: 'Row {row} dropped: Required value is empty (column "{column}", row {row}).',
});

/** Stable issue codes (keys of the i18n family export.mapping.error.<code>). */
export const MAPPING_ISSUE_CODES = Object.freeze(Object.keys(MAPPING_ISSUE_TEMPLATES_EN));

// Reason codes of a rejected transform argument (export.mapping.argReason.<code>).
const ARG_REASON_TEMPLATES_EN = Object.freeze({
  noArgument: 'takes no argument',
  separatorString: 'separator must be a string',
  positiveInteger: 'requires a positive integer length',
  argumentRequired: 'requires an argument',
  stringArgument: 'requires a string argument',
  flatJsonString: 'requires a flat JSON object string',
  invalidJson: 'argument is not valid JSON',
  flatJsonObject: 'argument must be a flat JSON object',
  mapValuesScalar: 'map values must be strings or numbers',
});

/** Stable transform-argument reason codes. */
export const MAPPING_ARG_REASON_CODES = Object.freeze(Object.keys(ARG_REASON_TEMPLATES_EN));

function fillTemplate(template, params = {}) {
  return String(template).replace(/\{(\w+)\}/g, (match, name) =>
    params[name] !== undefined && params[name] !== null ? String(params[name]) : match,
  );
}

/** English text of a typed issue (logs, plain-text errors[]/warnings[]). */
export function formatMappingIssueEn(code, params = {}) {
  const values = { ...params };
  if (code === 'pipelineArg') values.reasonText = ARG_REASON_TEMPLATES_EN[params.reason] || '';
  const template = MAPPING_ISSUE_TEMPLATES_EN[code];
  return template ? fillTemplate(template, values) : String(code || '');
}

function makeIssue(code, params = {}) {
  return Object.freeze({
    code,
    params: Object.freeze({ ...params }),
    message: formatMappingIssueEn(code, params),
  });
}

export class MappingProfileError extends Error {
  /**
   * @param {string} message English message (for logs / plain-text callers)
   * @param {{code?: string, params?: object}} [typed] stable code + params
   */
  constructor(message, typed = {}) {
    super(message);
    this.name = 'MappingProfileError';
    this.code = typed.code || '';
    this.params = typed.params ? { ...typed.params } : {};
  }
}

function issueError(code, params) {
  return new MappingProfileError(formatMappingIssueEn(code, params), { code, params });
}

// ── Source paths (bound to per-module export models) ────────────────────────────
// The engine serves a small,
// explicit registry of modules, each with its own scalar/collection paths -
// `MAPPING_PROFILE_MODULES` is the allowlist `profile.module` is checked
// against; every other module-scoped structure below is keyed the same way.
// `SOURCE_PATHS` (bare) and `MAPPING_PROFILE_MODULE` are shorthand exports for
// the euAiAct set / 'euAiAct'.

// Scalar model.* paths (resolved against the model, repeated on every row).
const EUAIACT_SCALAR_PATHS = [
  'model.schemaVersion',
  'model.createdAt',
  'model.riskClass',
  'model.riskClassRaw',
  'model.riskClassLabel',
  'model.entityType',
  'model.entityTypeRaw',
  'model.entityTypeLabel',
  'model.highRisk',
  'model.prohibited',
  'model.highRiskBasis',
  'model.statusNotes',
  'model.compliance.checkedCount',
  'model.compliance.totalCount',
  'model.compliance.remainingCount',
  'model.compliance.pct',
  // Field names of the export project shape (xlsx/eu-ai-act-workbook.js
  // readExportProjectData -> core/system-data.js readSystemData).
  'model.project.name',
  'model.project.description',
  'model.project.owner',
  'model.project.appId',
  'model.project.grcRefId',
  'model.project.deploymentPhase',
  'model.project.userGroup',
];
// Iterator-relative item.* paths, grouped by the model collection they iterate.
const EUAIACT_ITEM_PATHS_BY_COLLECTION = Object.freeze({
  obligations: [
    'item.id',
    'item.title',
    'item.article',
    'item.appliesTo',
    'item.deadline',
    'item.deadlineKey',
    'item.deadlineDate',
    'item.deadlineStatus',
    'item.deadlineBasis',
    'item.deadlineSourceRefs',
    'item.summary',
    'item.pct',
    'item.checkedCount',
    'item.totalCount',
    'item.isDone',
    // Derived by aiact-mapping-model.js (open | in_progress | done).
    'item.progressStatus',
  ],
  decisionRows: [
    'item.number',
    'item.stepLabel',
    'item.questionId',
    'item.section',
    'item.question',
    'item.answerLabel',
    'item.rawAnswer',
    'item.articleRefs',
  ],
  inputRows: [
    'item.questionId',
    'item.section',
    'item.type',
    'item.question',
    'item.answerLabel',
    'item.rawAnswer',
    'item.articleRefs',
    'item.optionDescriptions',
  ],
  requirementRows: [
    'item.obligationId',
    'item.obligationTitle',
    'item.article',
    'item.sectionTitle',
    'item.requirement',
    'item.checked',
    'item.status',
    'item.key',
  ],
});

// Measures register model (buildMeasuresMappingModel(), mapping-profile-run.js):
// one flat collection projected through the public-export whitelist. Links,
// evidence, verification and external-reference metadata are intentionally not
// selectable source paths.
const MEASURES_SCALAR_PATHS = [
  'model.schemaVersion',
  'model.generatedAt',
  'model.total',
  'model.open',
  'model.overdue',
];
const MEASURES_ITEM_PATHS_BY_COLLECTION = Object.freeze({
  measureItems: [
    'item.id',
    'item.title',
    'item.description',
    'item.status',
    'item.statusLabel',
    'item.originType',
    'item.ownerName',
    'item.ownerRole',
    'item.ownerEmail',
    'item.dueDate',
    'item.priority',
    'item.riskAcceptedBy',
    'item.riskAcceptanceReason',
    'item.riskAcceptedAt',
    'item.createdAt',
    'item.updatedAt',
  ],
});

// Synthetic per-export meta.* paths (supplied by the run layer) - shared by every module.
const META_PATHS = [
  'meta.externalId',
  'meta.appVersion',
  'meta.documentVersion',
  'meta.brand',
  'meta.exportLanguage',
  'meta.generatedAt',
];

export const MAPPING_PROFILE_MODULES = Object.freeze(['euAiAct', 'measures']);

const MODULE_REGISTRY = Object.freeze({
  euAiAct: Object.freeze({
    scalarPaths: EUAIACT_SCALAR_PATHS,
    itemPathsByCollection: EUAIACT_ITEM_PATHS_BY_COLLECTION,
    collections: Object.keys(EUAIACT_ITEM_PATHS_BY_COLLECTION),
  }),
  measures: Object.freeze({
    scalarPaths: MEASURES_SCALAR_PATHS,
    itemPathsByCollection: MEASURES_ITEM_PATHS_BY_COLLECTION,
    collections: Object.keys(MEASURES_ITEM_PATHS_BY_COLLECTION),
  }),
});

function sourcePathsForModule(moduleName) {
  const reg = MODULE_REGISTRY[moduleName];
  if (!reg) return new Set();
  return new Set([
    ...reg.scalarPaths,
    ...META_PATHS,
    ...reg.collections.flatMap((c) => reg.itemPathsByCollection[c]),
  ]);
}

export const SOURCE_PATHS_BY_MODULE = Object.freeze(
  Object.fromEntries(
    MAPPING_PROFILE_MODULES.map((m) => [m, Object.freeze(sourcePathsForModule(m))]),
  ),
);

// Shorthand export: the euAiAct source-path set.
export const SOURCE_PATHS = SOURCE_PATHS_BY_MODULE.euAiAct;

/** Is `path` a valid source of `moduleName`? */
export function isAllowedSourcePath(moduleName, path) {
  const paths = SOURCE_PATHS_BY_MODULE[moduleName];
  if (!paths || typeof path !== 'string') return false;
  return paths.has(path);
}

// Union of every module's paths - used ONLY by resolveSourcePath()'s internal
// allowlist check (a secondary, defense-in-depth guard; the real per-module
// gate is validateMappingProfile()'s bindings["x"].source check below, which
// a profile must already have passed before buildMappedTable()/
// resolveSourcePath() ever run against real data).
const ALL_SOURCE_PATHS = new Set(
  MAPPING_PROFILE_MODULES.flatMap((m) => [...SOURCE_PATHS_BY_MODULE[m]]),
);

/** Which collections (within one module) contain an item.* path. */
function collectionsForItemPath(moduleName, path) {
  const reg = MODULE_REGISTRY[moduleName];
  if (!reg) return [];
  return reg.collections.filter((c) => reg.itemPathsByCollection[c].includes(path));
}

// ── Transform registry (frozen, no eval) ────────────────────────────────────────
function expectNoArg(arg) {
  return arg === undefined || arg === null ? null : 'noArgument';
}
function asString(v) {
  return v == null ? '' : String(v);
}
/** Number of a value, null for a missing one: Number('') would turn an empty field into 0. */
function numberOrNull(v) {
  const n = asString(v).trim() === '' ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
}
/**
 * Day of a date: a point in time gives the local day like every report, anything else its text, also a
 * date the calendar does not have.
 */
function dayOf(v) {
  const text = asString(v);
  const [, year, month, day] = /^(\d{4})-(\d{2})-(\d{2})T/.exec(text) || [];
  return (day && isCalendarDay(+year, +month, +day) && localDay(text)) || text.slice(0, 10);
}

// Transform definitions. `validateArg` here returns a REASON CODE (or null);
// the exported TRANSFORMS wrap it into `checkArg` (code) + `validateArg`
// (English text, public contract).
const TRANSFORM_DEFS = Object.freeze({
  trim: { validateArg: expectNoArg, apply: (v) => asString(v).trim() },
  upper: { validateArg: expectNoArg, apply: (v) => asString(v).toUpperCase() },
  lower: { validateArg: expectNoArg, apply: (v) => asString(v).toLowerCase() },
  toInteger: {
    validateArg: expectNoArg,
    apply: (v) => {
      const n = parseInt(v, 10);
      return Number.isFinite(n) ? n : null;
    },
  },
  toNumber: { validateArg: expectNoArg, apply: numberOrNull },
  toBoolean: {
    validateArg: expectNoArg,
    apply: (v) =>
      v === true || ['true', '1', 'yes', 'ja'].includes(asString(v).trim().toLowerCase()),
  },
  booleanToYesNo: {
    validateArg: expectNoArg,
    apply: (v) =>
      v === true || ['true', '1', 'yes', 'ja'].includes(asString(v).trim().toLowerCase())
        ? 'Yes'
        : 'No',
  },
  joinList: {
    validateArg: (arg) => (arg === undefined || typeof arg === 'string' ? null : 'separatorString'),
    apply: (v, arg) =>
      Array.isArray(v) ? v.map(asString).join(typeof arg === 'string' ? arg : '; ') : asString(v),
  },
  firstItem: {
    validateArg: expectNoArg,
    apply: (v) => (Array.isArray(v) ? (v.length ? v[0] : null) : v),
  },
  count: {
    validateArg: expectNoArg,
    apply: (v) => (Array.isArray(v) ? v.length : v == null || v === '' ? 0 : 1),
  },
  dateOnly: { validateArg: expectNoArg, apply: dayOf },
  truncate: {
    validateArg: (arg) =>
      Number.isInteger(Number(arg)) && Number(arg) > 0 ? null : 'positiveInteger',
    apply: (v, arg) => asString(v).slice(0, Number(arg)),
  },
  defaultIfEmpty: {
    validateArg: (arg) => (arg === undefined ? 'argumentRequired' : null),
    apply: (v, arg) => (v == null || v === '' ? arg : v),
  },
  prefix: {
    validateArg: (arg) => (typeof arg === 'string' ? null : 'stringArgument'),
    apply: (v, arg) => `${arg}${asString(v)}`,
  },
  suffix: {
    validateArg: (arg) => (typeof arg === 'string' ? null : 'stringArgument'),
    apply: (v, arg) => `${asString(v)}${arg}`,
  },
  mapValue: {
    validateArg: (arg) => {
      if (typeof arg !== 'string') return 'flatJsonString';
      let parsed;
      try {
        parsed = JSON.parse(arg);
      } catch {
        return 'invalidJson';
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return 'flatJsonObject';
      for (const val of Object.values(parsed)) {
        if (typeof val !== 'string' && typeof val !== 'number') return 'mapValuesScalar';
      }
      return null;
    },
    apply: (v, arg) => {
      let map = {};
      try {
        map = JSON.parse(arg);
      } catch {
        map = {};
      }
      const key = asString(v);
      return Object.prototype.hasOwnProperty.call(map, key) ? map[key] : v;
    },
  },
});

export const TRANSFORMS = Object.freeze(
  Object.fromEntries(
    Object.entries(TRANSFORM_DEFS).map(([op, def]) => [
      op,
      Object.freeze({
        checkArg: def.validateArg,
        validateArg: (arg) => {
          const reason = def.validateArg(arg);
          return reason ? ARG_REASON_TEMPLATES_EN[reason] || reason : null;
        },
        apply: def.apply,
      }),
    ]),
  ),
);

// ── Validation ──────────────────────────────────────────────────────────────────
const NAME_RE = /^[A-Za-z_][A-Za-z0-9_.-]{0,127}$/;
const PROFILE_ID_RE = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const ROOT_KEY_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;
const TARGET_TYPES = new Set(['string', 'integer', 'number', 'boolean', 'date', 'enum', 'json']);
const TARGET_KINDS = new Set(['csv', 'json']);
const BINDING_FROMS = new Set(['field', 'const', 'empty']);

function isScalar(v) {
  return v === null || ['string', 'number', 'boolean'].includes(typeof v);
}

/**
 * Validate a mapping profile. Collect-all errors; returns a frozen normalized copy
 * when valid. `errors[]` holds the English texts; `issues[]`
 * holds the same findings typed ({code, params, message}) for translation.
 * @param {object} profile
 * @returns {{ ok: boolean, errors: string[], issues: object[], normalized?: object }}
 */
export function validateMappingProfile(profile) {
  const errors = [];
  const issues = [];
  const E = (code, params = {}) => {
    const issue = makeIssue(code, params);
    issues.push(issue);
    errors.push(issue.message);
  };

  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    E('profileNotObject');
    return { ok: false, errors, issues };
  }
  if (profile.schemaVersion !== MAPPING_PROFILE_SCHEMA_VERSION) {
    E('schemaVersion', { expected: MAPPING_PROFILE_SCHEMA_VERSION });
  }
  if (typeof profile.profileId !== 'string' || !PROFILE_ID_RE.test(profile.profileId)) {
    E('profileId');
  }
  if (typeof profile.label !== 'string' || !profile.label.trim() || profile.label.length > 120) {
    E('label');
  }
  if (!MAPPING_PROFILE_MODULES.includes(profile.module)) {
    E('module', { modules: MAPPING_PROFILE_MODULES.join(', ') });
  }
  const moduleCollections = MODULE_REGISTRY[profile.module]?.collections || [];
  if (!TARGET_KINDS.has(profile.targetKind)) {
    E('targetKind');
  }
  if (
    profile.description != null &&
    (typeof profile.description !== 'string' || profile.description.length > 500)
  ) {
    E('description');
  }

  // csv / json option blocks
  const csv = normalizeCsvOpts(profile.csv, E);
  const json = normalizeJsonOpts(profile.json, E);

  // targetSchema
  const schema = Array.isArray(profile.targetSchema) ? profile.targetSchema : null;
  if (!schema || schema.length < 1 || schema.length > MAX_TARGET_COLUMNS) {
    E('targetSchemaSize', { max: MAX_TARGET_COLUMNS });
  }
  const names = [];
  const normSchema = [];
  for (const [i, col] of (schema || []).entries()) {
    if (!col || typeof col !== 'object') {
      E('columnNotObject', { index: i, position: i + 1 });
      continue;
    }
    if (typeof col.name !== 'string' || !NAME_RE.test(col.name))
      E('columnName', { index: i, position: i + 1 });
    else if (names.includes(col.name))
      E('columnNameDuplicate', { index: i, position: i + 1, name: col.name });
    else names.push(col.name);
    if (!TARGET_TYPES.has(col.type)) E('columnType', { index: i, position: i + 1 });
    if (
      col.type === 'enum' &&
      !(
        Array.isArray(col.enumValues) &&
        col.enumValues.length &&
        col.enumValues.every((x) => typeof x === 'string')
      )
    ) {
      E('enumValues', { index: i, position: i + 1 });
    }
    if (
      col.maxLength != null &&
      (col.type !== 'string' || !Number.isInteger(col.maxLength) || col.maxLength <= 0)
    ) {
      E('maxLength', { index: i, position: i + 1 });
    }
    normSchema.push({
      name: col.name,
      type: col.type,
      required: col.required === true,
      ...(col.maxLength != null ? { maxLength: col.maxLength } : {}),
      ...(col.type === 'enum' ? { enumValues: [...(col.enumValues || [])] } : {}),
      ...(col.description ? { description: String(col.description) } : {}),
    });
  }

  // bindings - key-set must EXACTLY equal the target name-set
  const bindings =
    profile.bindings && typeof profile.bindings === 'object' && !Array.isArray(profile.bindings)
      ? profile.bindings
      : null;
  if (!bindings) E('bindingsNotObject');
  const normBindings = {};
  const usedItemCollections = new Set();
  let usesItem = false;
  if (bindings && names.length) {
    const bKeys = Object.keys(bindings);
    for (const n of names) if (!bKeys.includes(n)) E('bindingMissing', { column: n });
    for (const k of bKeys) if (!names.includes(k)) E('bindingExtra', { column: k });
    for (const n of names) {
      const b = bindings[n];
      if (!b || typeof b !== 'object') {
        E('bindingNotObject', { column: n });
        continue;
      }
      if (!BINDING_FROMS.has(b.from)) {
        E('bindingFrom', { column: n });
        continue;
      }
      if (b.from === 'field') {
        if (!isAllowedSourcePath(profile.module, b.source)) {
          E('bindingSource', { column: n, source: String(b.source) });
        } else if (b.source.startsWith('item.')) {
          usesItem = true;
          collectionsForItemPath(
            profile.module,
            b.source,
          ).forEach((c) => usedItemCollections.add(c));
        }
      }
      if (b.from === 'const' && !isScalar(b.value)) E('bindingConst', { column: n });
      const pipeline = validatePipeline(b.pipeline, n, E);
      normBindings[n] = {
        from: b.from,
        ...(b.from === 'field' ? { source: b.source } : {}),
        ...(b.from === 'const' ? { value: b.value } : {}),
        pipeline,
        fallback: typeof b.fallback === 'string' ? b.fallback : '',
      };
    }
  }

  // Granularity coherence: every item.* source must agree on ONE collection.
  if (usesItem) {
    const candidate = resolveCollection(profile.module, normBindings);
    if (!candidate) {
      E('mixedCollections', { collections: moduleCollections.join(', ') });
    }
  }

  if (errors.length) return { ok: false, errors, issues };

  const normalized = deepFreeze({
    schemaVersion: MAPPING_PROFILE_SCHEMA_VERSION,
    profileId: profile.profileId,
    label: profile.label.trim(),
    module: profile.module,
    targetKind: profile.targetKind,
    description: typeof profile.description === 'string' ? profile.description : '',
    builtIn: profile.builtIn === true,
    csv,
    json,
    targetSchema: normSchema,
    bindings: normBindings,
  });
  return { ok: true, errors: [], issues: [], normalized };
}

function normalizeCsvOpts(csv, E) {
  const c = csv && typeof csv === 'object' ? csv : {};
  if (c.delimiter != null && ![',', ';', '\t'].includes(c.delimiter)) E('csvDelimiter');
  if (c.lineEnding != null && !['CRLF', 'LF'].includes(c.lineEnding)) E('csvLineEnding');
  return {
    delimiter: [',', ';', '\t'].includes(c.delimiter) ? c.delimiter : ',',
    lineEnding: c.lineEnding === 'LF' ? 'LF' : 'CRLF',
    bom: c.bom !== false,
    header: c.header !== false,
    quoteAll: c.quoteAll === true,
  };
}
function normalizeJsonOpts(json, E) {
  const j = json && typeof json === 'object' ? json : {};
  if (j.rootKey != null && (typeof j.rootKey !== 'string' || !ROOT_KEY_RE.test(j.rootKey)))
    E('jsonRootKey');
  return {
    rootKey: typeof j.rootKey === 'string' && ROOT_KEY_RE.test(j.rootKey) ? j.rootKey : 'records',
    wrapEnvelope: j.wrapEnvelope !== false,
    pretty: j.pretty !== false,
  };
}
function validatePipeline(pipeline, colName, E) {
  if (pipeline == null) return [];
  if (!Array.isArray(pipeline)) {
    E('pipelineNotArray', { column: colName });
    return [];
  }
  if (pipeline.length > MAX_PIPELINE_STEPS)
    E('pipelineTooLong', { column: colName, max: MAX_PIPELINE_STEPS });
  const out = [];
  for (const [i, step] of pipeline.slice(0, MAX_PIPELINE_STEPS).entries()) {
    if (!step || typeof step !== 'object' || !TRANSFORMS[step.op]) {
      E('pipelineOpUnknown', { column: colName, step: i, stepPosition: i + 1 });
      continue;
    }
    const reason = TRANSFORMS[step.op].checkArg(step.arg);
    if (reason)
      E('pipelineArg', { column: colName, step: i, stepPosition: i + 1, op: step.op, reason });
    out.push(step.arg === undefined ? { op: step.op } : { op: step.op, arg: step.arg });
  }
  return out;
}
/** Resolve the single collection a (normalized) binding set iterates, or null if mixed. */
function resolveCollection(moduleName, bindings) {
  let candidate = null; // null = undecided
  for (const b of Object.values(bindings)) {
    if (b.from !== 'field' || !b.source.startsWith('item.')) continue;
    const cols = collectionsForItemPath(moduleName, b.source);
    if (candidate === null) {
      candidate = new Set(cols);
      continue;
    }
    candidate = new Set([...candidate].filter((c) => cols.includes(c)));
    if (!candidate.size) return null; // no common collection -> mixed
  }
  if (candidate === null) return null; // no item.* sources at all
  return [...candidate][0];
}
function deepFreeze(obj) {
  if (obj && typeof obj === 'object') {
    Object.values(obj).forEach(deepFreeze);
    Object.freeze(obj);
  }
  return obj;
}

// ── Resolve + pipeline ──────────────────────────────────────────────────────────
/**
 * Resolve a whitelisted source path against the export context. Checked
 * against the UNION of every module's paths (ALL_SOURCE_PATHS) - a secondary,
 * defense-in-depth guard; the real per-module gate is
 * validateMappingProfile()'s bindings["x"].source check, which a profile must
 * already have passed before this ever runs against real data (see
 * buildMappedTable()).
 * @param {string} path  must be in the combined source-path allowlist
 * @param {{model?:object, item?:object, meta?:object}} ctx
 * @returns {*} resolved value, or null when the data is absent
 */
export function resolveSourcePath(path, ctx = {}) {
  if (!ALL_SOURCE_PATHS.has(path)) throw issueError('sourcePathNotAllowed', { path });
  const segs = path.split('.');
  const root = segs[0] === 'item' ? ctx.item : segs[0] === 'meta' ? ctx.meta : ctx.model;
  let cur = root;
  for (let i = 1; i < segs.length; i += 1) {
    if (cur == null || typeof cur !== 'object') return null;
    cur = cur[segs[i]];
  }
  return cur === undefined ? null : cur;
}

/**
 * Apply an ordered transform pipeline. Total: a throwing transform is caught and
 * the last good value is kept.
 */
export function applyPipeline(value, pipeline, ctx = {}) {
  let v = value;
  for (const step of Array.isArray(pipeline) ? pipeline : []) {
    const t = TRANSFORMS[step.op];
    if (!t) continue;
    try {
      v = t.apply(v, step.arg, ctx);
    } catch {
      /* keep last good value */
    }
  }
  return v;
}

// ── Build table + render ────────────────────────────────────────────────────────
function coerceCell(raw, col, rowIndex, opts, warn) {
  let v = raw;
  const where = { column: col.name, row: rowIndex };
  const fail = (code, params) => {
    if (opts.strict) throw issueError(code, { ...params, ...where });
    warn(code, { ...params, ...where });
  };
  switch (col.type) {
    case 'integer': {
      const n = parseInt(v, 10);
      v = Number.isFinite(n) ? n : null;
      break;
    }
    case 'number':
      v = numberOrNull(v);
      break;
    case 'boolean':
      v = v === true || ['true', '1', 'yes', 'ja'].includes(asString(v).trim().toLowerCase());
      break;
    case 'date':
      v = v == null ? null : asString(v);
      break;
    case 'enum':
      v = v == null ? null : asString(v);
      if (v != null && v !== '' && !(col.enumValues || []).includes(v))
        fail('enumDomain', { value: v });
      break;
    case 'json':
      v = v && typeof v === 'object' ? JSON.stringify(v) : v == null ? '' : asString(v);
      break;
    default: // string
      v = v == null ? '' : Array.isArray(v) ? v.map(asString).join('; ') : asString(v);
      if (col.maxLength && v.length > col.maxLength) {
        v = v.slice(0, col.maxLength);
        warn('truncated', { max: col.maxLength, ...where });
      }
  }
  // Required-empty ALWAYS throws; buildMappedTable's catch decides strict
  // (propagate) vs non-strict (drop the row + warn). Enum-miss above only warns.
  if (col.required && (v == null || v === '')) {
    throw issueError('requiredEmpty', where);
  }
  return v;
}

/**
 * Build the mapped table from a (normalized) profile + the export model + meta.
 * `warnings[]` holds English texts; `issues[]` the same
 * findings typed ({code, params, message}) for translation.
 * @returns {{ columns:string[], rows:Array<Record<string,*>>, rowSource:string, warnings:string[], issues:object[] }}
 */
export function buildMappedTable(profile, model, meta = {}, opts = {}) {
  const warnings = [];
  const issues = [];
  const warn = (code, params) => {
    const issue = makeIssue(code, params);
    issues.push(issue);
    warnings.push(issue.message);
  };
  const columns = profile.targetSchema.map((c) => c.name);
  const collection = resolveCollection(profile.module, profile.bindings);
  const rowSource = collection || 'single';
  const items = collection ? (Array.isArray(model?.[collection]) ? model[collection] : []) : [null];

  const rows = [];
  for (const [rawIndex, item] of items.entries()) {
    const ctx = { model: model || {}, item: item || {}, meta: meta || {} };
    const row = {};
    let dropRow = false;
    for (const col of profile.targetSchema) {
      const b = profile.bindings[col.name];
      let raw = null;
      if (b.from === 'field') raw = resolveSourcePath(b.source, ctx);
      else if (b.from === 'const') raw = b.value;
      raw = applyPipeline(raw, b.pipeline, ctx);
      if ((raw == null || raw === '') && b.fallback) raw = b.fallback;
      try {
        row[col.name] = coerceCell(raw, col, rawIndex + 1, opts, warn);
      } catch (err) {
        if (col.required && !opts.strict) {
          dropRow = true;
          warn('rowDropped', { row: rawIndex + 1, column: col.name });
          break;
        }
        throw err;
      }
    }
    if (!dropRow) rows.push(row);
  }
  return { columns, rows, rowSource, warnings, issues };
}

function csvCell(value, quoteAll, delimiter) {
  // A spreadsheet evaluates a formula in a quoted cell as well, so the prefix comes first.
  const s = neutralizeCsvFormula(value == null ? '' : String(value));
  if (quoteAll) return `"${s.replace(/"/g, '""')}"`;
  const escaped = escapeCSV(s);
  // escapeCSV only quotes for the standard set (" , ; CR LF). If the profile
  // uses another delimiter (e.g. TAB or |) and the value embeds it, escapeCSV
  // leaves it unquoted - force-quote here so a delimiter inside a field can't
  // break the column structure. The shared escapeCSV stays as is so the
  // other (comma) exporters keep their exact byte output.
  if (escaped === s && delimiter && delimiter !== ',' && s.includes(delimiter)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return escaped;
}

/** Render the mapped table as a CSV string (no BOM; the action layer adds it). */
export function renderMappingProfileCsv(profile, model, meta = {}, opts = {}) {
  const { columns, rows, rowSource, warnings, issues } = buildMappedTable(
    profile,
    model,
    meta,
    opts,
  );
  const { delimiter, lineEnding, header, quoteAll } = profile.csv;
  const eol = lineEnding === 'LF' ? '\n' : '\r\n';
  const lines = [];
  if (header) lines.push(columns.map((c) => csvCell(c, quoteAll, delimiter)).join(delimiter));
  for (const row of rows)
    lines.push(columns.map((c) => csvCell(row[c], quoteAll, delimiter)).join(delimiter));
  return {
    csv: lines.join(eol) + (lines.length ? eol : ''),
    warnings,
    issues,
    rowCount: rows.length,
    rowSource,
  };
}

/** Render the mapped table as JSON (envelope or bare array). */
export function renderMappingProfileJson(profile, model, meta = {}, opts = {}) {
  const { rows, rowSource, warnings, issues } = buildMappedTable(profile, model, meta, opts);
  const { rootKey, wrapEnvelope } = profile.json;
  const stats = { warnings, issues, rowCount: rows.length, rowSource };
  if (!wrapEnvelope) return { json: rows, ...stats };
  return {
    json: {
      schemaVersion: MAPPING_PROFILE_SCHEMA_VERSION,
      profileId: profile.profileId,
      module: profile.module,
      generatedAt: meta.generatedAt || null,
      meta: { count: rows.length },
      [rootKey]: rows,
    },
    ...stats,
  };
}
