/**
 * Pure report scoping/projection for canonical measures.
 *
 * A measure belongs to a module exclusively through a typed `links[]` entry.
 * `origin` remains provenance and is only used to emit diagnostics. Callers
 * inject `asOf`; this module never reads the clock or UI filter state.
 */

import { MEASURE_STATUSES, MEASURE_TERMINAL_STATUSES, isOverdue } from './measure-model.js';

export const MEASURE_REPORT_MODULES = Object.freeze(['threat', 'euAiAct', 'gdpr']);

export const MEASURE_REPORT_LINK_MODULE = Object.freeze({
  threat: 'threat',
  euAiActObligation: 'euAiAct',
  gdprCheckpoint: 'gdpr',
});

export const MEASURE_REPORT_ORIGIN_MODULE = Object.freeze({
  threat: 'threat',
  euAiAct: 'euAiAct',
  gdpr: 'gdpr',
});

export const MEASURE_REPORT_SCOPE_POLICY = Object.freeze({
  version: '1.0.0',
  scopeBasis: 'typed-links',
  modules: MEASURE_REPORT_MODULES,
  linkModule: MEASURE_REPORT_LINK_MODULE,
  originIsScope: false,
  includeTerminalStatuses: true,
  unlinkedModuleMembership: false,
});

export const MEASURE_REPORT_POLICY_ID = 'riskfant.measure-report-scope';
export const MEASURE_REPORT_POLICY_VERSION = MEASURE_REPORT_SCOPE_POLICY.version;

export class MeasureReportScopeError extends Error {
  constructor(code, message, diagnostics = []) {
    super(message);
    this.name = 'MeasureReportScopeError';
    this.code = code;
    this.diagnostics = diagnostics;
  }
}

const PRIORITY_ORDER = Object.freeze({ high: 0, medium: 1, low: 2 });
const STATUS_ORDER = new Map(MEASURE_STATUSES.map((status, index) => [status, index]));

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function clone(value) {
  if (Array.isArray(value)) return value.map(clone);
  if (!value || typeof value !== 'object') return value;
  const result = {};
  Object.keys(value).forEach((key) => {
    result[key] = clone(value[key]);
  });
  return result;
}

function stableSerialize(value) {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`)
      .join(',')}}`;
  }
  const encoded = JSON.stringify(value);
  return encoded === undefined ? String(value) : encoded;
}

function compareText(left, right) {
  const a = text(left).toLowerCase();
  const b = text(right).toLowerCase();
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

/**
 * Canonical order of a measure list: status, then priority, then due date,
 * then title/ID as stable tiebreakers. Exported so the register shows the same
 * default order as report and export; a second order would contradict screen
 * and evidence.
 */
export function compareMeasures(left, right) {
  const status =
    (STATUS_ORDER.get(left.status) ?? MEASURE_STATUSES.length) -
    (STATUS_ORDER.get(right.status) ?? MEASURE_STATUSES.length);
  if (status) return status;
  const priority = (PRIORITY_ORDER[left.priority] ?? 3) - (PRIORITY_ORDER[right.priority] ?? 3);
  if (priority) return priority;
  const leftDue = /^\d{4}-\d{2}-\d{2}$/.test(text(left.dueDate))
    ? text(left.dueDate)
    : '9999-99-99';
  const rightDue = /^\d{4}-\d{2}-\d{2}$/.test(text(right.dueDate))
    ? text(right.dueDate)
    : '9999-99-99';
  if (leftDue < rightDue) return -1;
  if (leftDue > rightDue) return 1;
  return (
    compareText(left.title, right.title) ||
    compareText(left.id, right.id) ||
    compareText(stableSerialize(left), stableSerialize(right))
  );
}

function compareDiagnostics(left, right) {
  return (
    compareText(left.measureId, right.measureId) ||
    compareText(left.code, right.code) ||
    compareText(left.module, right.module) ||
    Number(left.linkIndex ?? -1) - Number(right.linkIndex ?? -1) ||
    compareText(stableSerialize(left), stableSerialize(right))
  );
}

function isResolvedLink(link) {
  if (!link || typeof link !== 'object') return false;
  if (link.type === 'threat') {
    const threatId = Number(link.threatId);
    return Number.isInteger(threatId) && threatId > 0;
  }
  if (link.type === 'euAiActObligation') {
    return Boolean(text(link.obligationId) && text(link.requirementKey));
  }
  if (link.type === 'gdprCheckpoint') return Boolean(text(link.flagId));
  return false;
}

/**
 * Derive report memberships from typed links. Origin never grants membership.
 * Structurally unresolved supported links still grant membership, with a
 * diagnostic so the reference remains visible instead of disappearing.
 */
export function deriveMeasureScopes(measure) {
  const source = measure && typeof measure === 'object' ? measure : {};
  const measureId = text(source.id);
  const diagnostics = [];
  const linksByModule = { threat: [], euAiAct: [], gdpr: [] };

  if (!measure || typeof measure !== 'object' || Array.isArray(measure)) {
    diagnostics.push({ code: 'invalid_measure', severity: 'error', measureId });
  }

  const links = Array.isArray(source.links) ? source.links : [];
  links.forEach((link, linkIndex) => {
    const module = link && MEASURE_REPORT_LINK_MODULE[link.type];
    if (!module) return;
    linksByModule[module].push(clone(link));
    if (!isResolvedLink(link)) {
      diagnostics.push({
        code: 'unresolved_typed_link',
        severity: 'warning',
        measureId,
        module,
        linkType: link.type,
        linkIndex,
      });
    }
    if (link?.type === 'euAiActObligation' && link.linkMigrationStatus === 'review-required') {
      diagnostics.push({
        code: 'eu_ai_act_link_review_required',
        severity: 'warning',
        measureId,
        module,
        linkType: link.type,
        linkIndex,
        requirementKey: text(link.requirementKey),
        reason: text(link.linkMigrationReason),
        candidateControlIds: Array.isArray(link.candidateControlIds)
          ? [...link.candidateControlIds]
          : [],
      });
    }
  });

  MEASURE_REPORT_MODULES.forEach((module) => {
    linksByModule[module].sort((a, b) => compareText(stableSerialize(a), stableSerialize(b)));
  });
  const modules = MEASURE_REPORT_MODULES.filter((module) => linksByModule[module].length > 0);
  if (modules.length === 0) {
    diagnostics.push({ code: 'unscoped_measure', severity: 'info', measureId });
  }

  const originType = text(source.origin?.type);
  const originModule = MEASURE_REPORT_ORIGIN_MODULE[originType] || null;
  if (originModule && modules.length > 0 && !modules.includes(originModule)) {
    diagnostics.push({
      code: 'origin_link_mismatch',
      severity: 'warning',
      measureId,
      originType,
      originModule,
      linkedModules: [...modules],
    });
  } else if (originModule && modules.length === 0) {
    diagnostics.push({
      code: 'origin_without_typed_link',
      severity: 'warning',
      measureId,
      originType,
      originModule,
    });
  }

  return {
    modules,
    linkTypes: [
      ...new Set(modules.flatMap((module) => linksByModule[module].map((link) => link.type))),
    ],
    linksByModule,
    scopeBasis: modules.length ? 'typed-links' : 'unscoped',
    originType: originType || null,
    originModule,
    diagnostics: diagnostics.sort(compareDiagnostics),
  };
}

function parseAsOf(value) {
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

function parseOptions(options, requireModule) {
  const source = options && typeof options === 'object' ? options : {};
  const module = text(source.module);
  if (requireModule && !MEASURE_REPORT_MODULES.includes(module)) {
    throw new MeasureReportScopeError(
      'invalid_module',
      `module must be one of: ${MEASURE_REPORT_MODULES.join(', ')}`,
    );
  }
  const asOfMs = parseAsOf(source.asOf);
  return {
    module: module || null,
    assessmentId: text(source.assessmentId) || null,
    systemId: text(source.systemId) || null,
    asOfMs,
    asOf: asOfMs === null ? null : new Date(asOfMs).toISOString(),
    strict: source.strict === true,
  };
}

function inRequestedScope(measure, options) {
  if (!measure || typeof measure !== 'object' || Array.isArray(measure)) return false;
  if (options.assessmentId && text(measure.assessmentId) !== options.assessmentId) return false;
  if (options.systemId && text(measure.systemId) !== options.systemId) return false;
  return true;
}

function groupScopedMeasures(measures, options) {
  const source = Array.isArray(measures) ? measures : [];
  const scoped = source.filter((measure) => inRequestedScope(measure, options));
  const groups = new Map();
  const anonymous = [];

  scoped.forEach((measure) => {
    const id = text(measure.id);
    if (!id) {
      anonymous.push([measure]);
      return;
    }
    const group = groups.get(id) || [];
    group.push(measure);
    groups.set(id, group);
  });

  const orderedGroups = [
    ...[...groups.entries()].sort(([a], [b]) => compareText(a, b)).map(([, group]) => group),
    ...anonymous.sort((a, b) => compareText(stableSerialize(a[0]), stableSerialize(b[0]))),
  ];
  return { source, scoped, groups: orderedGroups };
}

function duplicateDiagnostics(group) {
  if (group.length < 2) return [];
  const measureId = text(group[0]?.id);
  const variants = [...new Set(group.map(stableSerialize))];
  if (variants.length === 1) {
    return [
      {
        code: 'duplicate_measure_id_deduplicated',
        severity: 'info',
        measureId,
        occurrences: group.length,
      },
    ];
  }
  return [
    {
      code: 'duplicate_measure_id_conflict',
      severity: 'error',
      measureId,
      occurrences: group.length,
      variants: variants.length,
    },
  ];
}

function chooseVariant(group, module = null) {
  const candidates = module
    ? group.filter((measure) => deriveMeasureScopes(measure).modules.includes(module))
    : group;
  if (!candidates.length) return null;
  return [...candidates].sort((a, b) => compareText(stableSerialize(a), stableSerialize(b)))[0];
}

function projectItem(measure, scopes, options, module = null) {
  const result = clone(measure);
  const relevantLinks = module
    ? scopes.linksByModule[module]
    : MEASURE_REPORT_MODULES.flatMap((name) => scopes.linksByModule[name]);
  result.reportScope = {
    policyVersion: MEASURE_REPORT_SCOPE_POLICY.version,
    scopeBasis: scopes.scopeBasis,
    module,
    modules: [...scopes.modules],
    linkTypes: [...scopes.linkTypes],
    links: clone(relevantLinks),
    unresolvedLinkCount: scopes.diagnostics.filter(
      (entry) => entry.code === 'unresolved_typed_link',
    ).length,
    isOverdue: options.asOfMs === null ? false : isOverdue(measure, options.asOfMs),
  };
  return result;
}

/** Counts of a list of projected measures by status, with overdue and terminal totals. */
export function buildSummary(items) {
  const byStatus = Object.fromEntries(MEASURE_STATUSES.map((status) => [status, 0]));
  let unknownStatus = 0;
  let overdue = 0;
  let terminal = 0;
  items.forEach((item) => {
    if (Object.hasOwn(byStatus, item.status)) byStatus[item.status] += 1;
    else unknownStatus += 1;
    if (item.reportScope.isOverdue) overdue += 1;
    if (MEASURE_TERMINAL_STATUSES.includes(item.status)) terminal += 1;
  });
  return {
    total: items.length,
    overdue,
    terminal,
    active: items.length - terminal,
    unknownStatus,
    byStatus,
  };
}

function scopeMetadata(options, scopedSourceCount, excludedCount) {
  return {
    policyVersion: MEASURE_REPORT_SCOPE_POLICY.version,
    scopeBasis: MEASURE_REPORT_SCOPE_POLICY.scopeBasis,
    module: options.module,
    assessmentId: options.assessmentId,
    systemId: options.systemId,
    asOf: options.asOf,
    scopedSourceCount,
    excludedCount,
  };
}

/**
 * Project an assessment/system-scoped source list for exactly one report
 * module. The function is synchronous and does not mutate its arguments.
 */
export function projectMeasuresForModule(measures, rawOptions = {}) {
  const options = parseOptions(rawOptions, true);
  const grouped = groupScopedMeasures(measures, options);
  const diagnostics = [];
  const items = [];

  grouped.groups.forEach((group) => {
    const moduleGroup = group.filter((measure) =>
      deriveMeasureScopes(measure).modules.includes(options.module),
    );
    if (!moduleGroup.length) return;

    if (!text(moduleGroup[0]?.id) && options.strict) {
      const missing = [{ code: 'missing_measure_id', severity: 'error', measureId: '' }];
      throw new MeasureReportScopeError(
        'missing_measure_id',
        'A canonical measure without a stable id cannot be exported.',
        missing,
      );
    }
    const duplicate = duplicateDiagnostics(moduleGroup);
    diagnostics.push(...duplicate);
    if (
      options.strict &&
      duplicate.some((entry) => entry.code === 'duplicate_measure_id_conflict')
    ) {
      throw new MeasureReportScopeError(
        'duplicate_measure_id_conflict',
        `Conflicting measures use id ${text(moduleGroup[0]?.id)}`,
        duplicate,
      );
    }
    const measure = chooseVariant(moduleGroup, options.module);
    const scopes = deriveMeasureScopes(measure);
    diagnostics.push(...scopes.diagnostics);
    if (!text(measure.id)) {
      diagnostics.push({ code: 'missing_measure_id', severity: 'error', measureId: '' });
    }
    items.push(projectItem(measure, scopes, options, options.module));
  });

  items.sort(compareMeasures);
  diagnostics.sort(compareDiagnostics);
  return {
    items,
    summary: buildSummary(items),
    diagnostics,
    sourceCount: grouped.source.length,
    projectedCount: items.length,
    scope: scopeMetadata(
      options,
      grouped.scoped.length,
      grouped.source.length - grouped.scoped.length,
    ),
  };
}

/**
 * Project the complete assessment/system measure register. Unlinked measures
 * remain in `items`/`unscopedItems`, while `byModule` contains only typed-link
 * memberships and therefore drives the three formal reports.
 */
export function projectAssessmentMeasures(measures, rawOptions = {}) {
  const options = parseOptions(rawOptions, false);
  const grouped = groupScopedMeasures(measures, options);
  const diagnostics = [];
  const items = [];

  grouped.groups.forEach((group) => {
    if (!text(group[0]?.id) && options.strict) {
      const missing = [{ code: 'missing_measure_id', severity: 'error', measureId: '' }];
      throw new MeasureReportScopeError(
        'missing_measure_id',
        'A canonical measure without a stable id cannot be exported.',
        missing,
      );
    }
    const duplicate = duplicateDiagnostics(group);
    diagnostics.push(...duplicate);
    if (
      options.strict &&
      duplicate.some((entry) => entry.code === 'duplicate_measure_id_conflict')
    ) {
      throw new MeasureReportScopeError(
        'duplicate_measure_id_conflict',
        `Conflicting measures use id ${text(group[0]?.id)}`,
        duplicate,
      );
    }
    const measure = chooseVariant(group);
    const scopes = deriveMeasureScopes(measure);
    diagnostics.push(...scopes.diagnostics);
    if (!text(measure.id)) {
      diagnostics.push({ code: 'missing_measure_id', severity: 'error', measureId: '' });
    }
    items.push(projectItem(measure, scopes, options));
  });

  items.sort(compareMeasures);
  diagnostics.sort(compareDiagnostics);
  const byModule = Object.fromEntries(
    MEASURE_REPORT_MODULES.map((module) => {
      const result = projectMeasuresForModule(measures, { ...rawOptions, module });
      return [module, result];
    }),
  );
  const unscopedItems = items.filter((item) => item.reportScope.modules.length === 0);
  return {
    items,
    unscopedItems,
    byModule,
    summary: buildSummary(items),
    diagnostics,
    sourceCount: grouped.source.length,
    projectedCount: items.length,
    scope: scopeMetadata(
      options,
      grouped.scoped.length,
      grouped.source.length - grouped.scoped.length,
    ),
  };
}
