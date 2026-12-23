/**
 * Fail-safe disclosure projection for measures in public/shareable artifacts.
 *
 * The canonical measure remains untouched. Public renderers receive a new,
 * allow-listed object that contains only stable measure identity and core
 * workflow fields. Free-form history/comments and all reference/evidence
 * metadata remain exclusive to the lossless project backup.
 * Keeping this projection format-neutral prevents XLSX, CSV, PDF and DOCX from
 * drifting into different redaction policies.
 */

import { isProfileMeasure } from '../data/threats/profile-control.js';
import {
  MEASURE_REPORT_POLICY_ID,
  MEASURE_REPORT_POLICY_VERSION,
} from '../measures/measure-report-scope.js';

const PUBLIC_STATUSES = new Set([
  'open',
  'planned',
  'in_progress',
  'implemented',
  'verified',
  'deferred',
  'rejected',
  'risk_accepted',
]);
const PUBLIC_PRIORITIES = new Set(['low', 'medium', 'high']);
const PUBLIC_ORIGINS = new Set(['threat', 'euAiAct', 'gdpr', 'manual']);
const PUBLIC_MODULES = new Set(['threat', 'euAiAct', 'gdpr']);

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function finiteCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : 0;
}

/**
 * Remove structured measure evidence and reference metadata for every
 * export while leaving the canonical measure store untouched.
 */
export function projectMeasureItemForExport(item) {
  const source = item && typeof item === 'object' ? item : {};
  const projected = {
    id: text(source.id),
    title: text(source.title),
    description: text(source.description),
    status: PUBLIC_STATUSES.has(source.status) ? source.status : '',
    priority: PUBLIC_PRIORITIES.has(source.priority) ? source.priority : '',
    dueDate: text(source.dueDate),
    assessmentId: text(source.assessmentId),
    systemId: text(source.systemId),
    createdAt: text(source.createdAt),
    createdBy: text(source.createdBy),
    updatedAt: text(source.updatedAt),
  };
  if (source.owner && typeof source.owner === 'object') {
    projected.owner = Object.fromEntries(
      ['name', 'role', 'email', 'userId']
        .map((key) => [key, text(source.owner[key])])
        .filter(([, value]) => value),
    );
  }
  if (source.origin && typeof source.origin === 'object') {
    const originType = text(source.origin.type);
    if (PUBLIC_ORIGINS.has(originType)) projected.origin = { type: originType };
    // The ID stays private; that the measure stems from a portfolio profile does not.
    if (originType === 'threat' && isProfileMeasure(source)) projected.origin.profile = true;
  }
  if (source.riskAcceptance && typeof source.riskAcceptance === 'object') {
    projected.riskAcceptance = Object.fromEntries(
      ['acceptedBy', 'acceptedAt', 'reason']
        .map((key) => [key, text(source.riskAcceptance[key])])
        .filter(([, value]) => value),
    );
  }
  if (source.reportScope && typeof source.reportScope === 'object') {
    projected.reportScope = {
      module: PUBLIC_MODULES.has(source.reportScope.module) ? source.reportScope.module : null,
      isOverdue: source.reportScope.isOverdue === true,
    };
  }
  return projected;
}

function publicItem(item) {
  const source = item && typeof item === 'object' ? item : {};
  const projected = {
    id: text(source.id),
    title: text(source.title),
    status: PUBLIC_STATUSES.has(source.status) ? source.status : '',
    priority: PUBLIC_PRIORITIES.has(source.priority) ? source.priority : '',
    reportScope: {
      module: PUBLIC_MODULES.has(source.reportScope?.module) ? source.reportScope.module : null,
      isOverdue: source.reportScope?.isOverdue === true,
    },
  };
  const dueDate = text(source.dueDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) projected.dueDate = dueDate;
  const originType = text(source.origin?.type);
  if (PUBLIC_ORIGINS.has(originType)) projected.origin = { type: originType };
  if (originType === 'threat' && isProfileMeasure(source)) projected.origin.profile = true;
  return projected;
}

function publicSummary(summary, itemCount) {
  const source = summary && typeof summary === 'object' ? summary : {};
  const byStatus = {};
  for (const status of PUBLIC_STATUSES) byStatus[status] = finiteCount(source.byStatus?.[status]);
  return {
    total: finiteCount(source.total ?? itemCount),
    active: finiteCount(source.active),
    terminal: finiteCount(source.terminal),
    overdue: finiteCount(source.overdue),
    unknownStatus: finiteCount(source.unknownStatus),
    byStatus,
  };
}

/** Every export is made to be shared, so measures are always disclosed in their public form. */
export function resolvePublicMeasureDisclosure() {
  return true;
}

/**
 * Return an allow-listed public report. Sensitive fields are absent rather
 * than blanked, so future renderers cannot accidentally reveal their values.
 */
export function projectMeasureReportForPublic(report) {
  const source = report && typeof report === 'object' ? report : {};
  const items = (Array.isArray(source.items) ? source.items : []).map(publicItem);
  const scope = source.scope && typeof source.scope === 'object' ? source.scope : {};
  const unavailableReason =
    source.availability?.complete === false
      ? source.availability?.unavailableReason === 'permission-denied'
        ? 'permission-denied'
        : 'unknown'
      : null;

  return {
    disclosure: 'public',
    items,
    summary: publicSummary(source.summary, items.length),
    diagnostics: [],
    sourceCount: finiteCount(source.sourceCount),
    projectedCount: items.length,
    scope: {
      policyVersion: MEASURE_REPORT_POLICY_VERSION,
      scopeBasis: 'typed-links',
      module: PUBLIC_MODULES.has(scope.module) ? scope.module : null,
      scopedSourceCount: finiteCount(scope.scopedSourceCount),
      excludedCount: finiteCount(scope.excludedCount),
    },
    traceability: {
      policyId: MEASURE_REPORT_POLICY_ID,
      policyVersion: MEASURE_REPORT_POLICY_VERSION,
      sourceCount: finiteCount(source.traceability?.sourceCount ?? source.sourceCount),
    },
    availability: {
      complete: source.availability?.complete !== false,
      unavailableReason,
    },
  };
}

export function projectMeasureReportForExport(report) {
  const source = report && typeof report === 'object' ? report : {};
  return {
    ...source,
    items: (Array.isArray(source.items) ? source.items : []).map(projectMeasureItemForExport),
  };
}

/** Every report is redacted; public reports additionally use the smaller whitelist. */
export function projectMeasureReportForDisclosure(report, options = {}) {
  const exportSafe = projectMeasureReportForExport(report);
  return resolvePublicMeasureDisclosure(options)
    ? projectMeasureReportForPublic(exportSafe)
    : exportSafe;
}
