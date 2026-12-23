/**
 * @file export/measure-export-snapshot.js
 * @module export/measure-export-snapshot
 *
 * Collects the canonical measures population once per export and derives all
 * module projections from that frozen population. Renderers receive this
 * object instead of independently reading mutable UI/store state.
 */

import { getMeasureProvider } from '../measures/measure-provider.js';
import {
  MEASURE_REPORT_POLICY_ID,
  MEASURE_REPORT_POLICY_VERSION,
  projectAssessmentMeasures,
} from '../measures/measure-report-scope.js';
import { canonicalHash } from './integrity.js';
import { projectMeasureItemForExport } from './measure-public-projection.js';

const MODULES = Object.freeze(['threat', 'euAiAct', 'gdpr']);

export class MeasureExportSnapshotError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'MeasureExportSnapshotError';
    this.code = code;
  }
}

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function iso(value) {
  const date = value instanceof Date ? value : new Date(value || Date.now());
  if (Number.isNaN(date.getTime())) throw new TypeError('A valid export asOf value is required.');
  return date.toISOString();
}

function scopeId(value) {
  if (value == null) return null;
  const normalized = String(value).trim();
  return normalized || null;
}

function asItems(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.measures?.items)) return value.measures.items;
  return null;
}

function canonicalItem(item) {
  const copy = clone(item);
  if (copy && typeof copy === 'object') delete copy.reportScope;
  return copy;
}

function mergeDiagnostics(...groups) {
  const byValue = new Map();
  for (const diagnostic of groups.flat()) {
    if (!diagnostic || typeof diagnostic !== 'object') continue;
    const key = JSON.stringify(diagnostic);
    if (!byValue.has(key)) byValue.set(key, diagnostic);
  }
  return Array.from(byValue.values()).sort((left, right) =>
    JSON.stringify(left).localeCompare(JSON.stringify(right)),
  );
}

// A provider signals missing read rights by throwing an error with this code.
function isPermissionDeniedReadError(error) {
  return error?.code === 'measure-read-permission-denied';
}

function unavailableSnapshot({ asOf, assessmentId, systemId, sourceMode, reason }) {
  return Object.freeze({
    policyId: MEASURE_REPORT_POLICY_ID,
    policyVersion: MEASURE_REPORT_POLICY_VERSION,
    asOf,
    assessmentId: assessmentId || null,
    systemId: systemId || null,
    sourceMode,
    complete: false,
    unavailableReason: reason,
    items: Object.freeze([]),
    byModule: Object.freeze({ threat: null, euAiAct: null, gdpr: null }),
    unscopedItems: Object.freeze([]),
    diagnostics: Object.freeze([{ code: `measure-read-${reason}`, severity: 'error' }]),
    projectionHash: null,
  });
}

/**
 * Build one immutable measures snapshot for all artifacts in an export run.
 * Explicit `items` are preferred by bundle/report orchestrators because they
 * already belong to the combined assessment snapshot. Without them, the
 * active measures provider (measure-provider.js) is read.
 *
 * @param {{items?:object[]|object,provider?:object,assessmentId?:string|null,systemId?:string|null,
 *   asOf?:Date|string|number,sourceMode?:string,strict?:boolean}} options
 */
export async function collectMeasureExportSnapshot(options = {}) {
  const asOf = iso(options.asOf);
  let items = asItems(options.items);
  let sourceMode = String(options.sourceMode || '').trim();
  const assessmentId = scopeId(options.assessmentId);
  const systemId = scopeId(options.systemId);

  if (!items) {
    const provider = options.provider || (await getMeasureProvider());
    sourceMode = sourceMode || 'offline';
    try {
      items = await provider.listMeasures({
        assessmentId: assessmentId || undefined,
        systemId: systemId || undefined,
        failClosed: true,
      });
    } catch (error) {
      if (isPermissionDeniedReadError(error)) {
        return unavailableSnapshot({
          asOf,
          assessmentId,
          systemId,
          sourceMode,
          reason: 'permission-denied',
        });
      }
      throw error;
    }
    if (!Array.isArray(items)) {
      return unavailableSnapshot({
        asOf,
        assessmentId,
        systemId,
        sourceMode,
        reason: 'invalid-list-response',
      });
    }
  } else {
    sourceMode = sourceMode || 'assessment-snapshot';
  }

  items = clone(items);

  const projection = projectAssessmentMeasures(items, {
    assessmentId,
    systemId,
    asOf,
    strict: options.strict !== false,
  });
  const canonicalItems = projection.items.map(canonicalItem);
  const diagnostics = mergeDiagnostics(projection.diagnostics || []);
  const byModule = Object.fromEntries(
    MODULES.map((module) => {
      const moduleProjection = projection.byModule[module];
      return [
        module,
        {
          ...moduleProjection,
          diagnostics: mergeDiagnostics(moduleProjection.diagnostics || []),
        },
      ];
    }),
  );
  const hashInput = {
    policyId: MEASURE_REPORT_POLICY_ID,
    policyVersion: MEASURE_REPORT_POLICY_VERSION,
    asOf,
    assessmentId,
    systemId,
    sourceMode,
    items: canonicalItems,
    moduleIds: Object.fromEntries(
      MODULES.map((module) => [module, byModule[module].items.map((item) => item.id)]),
    ),
    unscopedIds: projection.unscopedItems.map((item) => item.id),
    diagnostics,
  };
  const projectionHash = await canonicalHash(hashInput);

  return Object.freeze({
    policyId: MEASURE_REPORT_POLICY_ID,
    policyVersion: MEASURE_REPORT_POLICY_VERSION,
    asOf,
    assessmentId,
    systemId,
    sourceMode,
    complete: true,
    unavailableReason: null,
    items: Object.freeze(canonicalItems),
    byModule: Object.freeze(byModule),
    unscopedItems: Object.freeze(projection.unscopedItems),
    diagnostics: Object.freeze(diagnostics),
    projectionHash,
  });
}

/**
 * Register for a file the application reads back: every field of every measure of the snapshot, in
 * the order the assessment stores them (the snapshot itself is sorted for reports).
 */
export function completeRegisterItems(snapshot, storedItems = []) {
  const items = requireCompleteMeasureSnapshot(snapshot).items;
  const position = new Map(
    (Array.isArray(storedItems) ? storedItems : []).map((item, index) => [item?.id, index]),
  );
  return items
    .map((item, index) => ({ item, rank: position.get(item.id) ?? position.size + index }))
    .sort((left, right) => left.rank - right.rank)
    .map(({ item }) => clone(item));
}

/** Fail closed instead of representing an unavailable provider as zero data. */
export function requireCompleteMeasureSnapshot(snapshot) {
  if (snapshot?.complete === true) return snapshot;
  const reason = snapshot?.unavailableReason || 'incomplete';
  throw new MeasureExportSnapshotError(
    `measure-snapshot-${reason}`,
    `Canonical measures could not be collected completely (${reason}).`,
  );
}

/** A compact, machine-readable envelope safe to attach to Combined JSON. */
export function buildMeasureReportingMetadata(snapshot) {
  const byModule = snapshot?.byModule || {};
  return {
    policyId: snapshot?.policyId || MEASURE_REPORT_POLICY_ID,
    policyVersion: snapshot?.policyVersion || MEASURE_REPORT_POLICY_VERSION,
    scopeSource: 'typed-links',
    asOf: snapshot?.asOf || null,
    assessmentId: snapshot?.assessmentId || null,
    systemId: snapshot?.systemId || null,
    sourceMode: snapshot?.sourceMode || null,
    complete: snapshot?.complete === true,
    unavailableReason: snapshot?.unavailableReason || null,
    projectionHash: snapshot?.projectionHash || null,
    sourceCount: Array.isArray(snapshot?.items) ? snapshot.items.length : 0,
    modules: Object.fromEntries(
      MODULES.map((module) => {
        const projection = byModule[module];
        return [
          module,
          {
            count: Array.isArray(projection?.items) ? projection.items.length : 0,
            measureIds: Array.isArray(projection?.items)
              ? projection.items.map((item) => item.id)
              : [],
          },
        ];
      }),
    ),
    unscopedMeasureIds: Array.isArray(snapshot?.unscopedItems)
      ? snapshot.unscopedItems.map((item) => item.id)
      : [],
    diagnostics: Array.isArray(snapshot?.diagnostics) ? snapshot.diagnostics : [],
  };
}

/**
 * Machine-readable, module-scoped measures block for the standalone EU AI Act
 * and GDPR state exports. The canonical entities are not duplicated inside the
 * metadata envelope; consumers can verify membership through stable IDs and
 * the shared assessment-wide projection hash.
 */
export function buildModuleMeasureExportPayload(snapshot, module) {
  if (!MODULES.includes(module)) {
    throw new TypeError(`Unsupported measure report module: ${module}`);
  }
  const complete = requireCompleteMeasureSnapshot(snapshot);
  const projection = complete.byModule?.[module];
  if (!projection || !Array.isArray(projection.items)) {
    throw new MeasureExportSnapshotError(
      'measure-snapshot-module-projection-missing',
      `Canonical projection for ${module} is missing.`,
    );
  }
  const items = projection.items.map(projectMeasureItemForExport);
  return {
    measures: {
      schemaVersion: 1,
      module,
      items,
    },
    measureReporting: {
      policyId: complete.policyId,
      policyVersion: complete.policyVersion,
      scopeSource: 'typed-links',
      module,
      asOf: complete.asOf,
      assessmentId: complete.assessmentId,
      systemId: complete.systemId,
      sourceMode: complete.sourceMode,
      complete: true,
      unavailableReason: null,
      projectionHash: complete.projectionHash,
      sourceCount: complete.items.length,
      scopedSourceCount: projection.scope?.scopedSourceCount ?? complete.items.length,
      excludedCount: projection.scope?.excludedCount ?? 0,
      count: items.length,
      measureIds: items.map((item) => item.id),
      diagnostics: Array.isArray(projection.diagnostics) ? projection.diagnostics : [],
    },
  };
}

/** Collect and serialize one provider-first module state in one call. */
export async function collectModuleMeasureExportPayload(module, options = {}) {
  const snapshot = requireCompleteMeasureSnapshot(
    await collectMeasureExportSnapshot({
      ...options,
      strict: options.strict !== false,
    }),
  );
  return buildModuleMeasureExportPayload(snapshot, module);
}

/**
 * Replace the measures slice of a combined payload with one provider-first,
 * canonical snapshot and attach its machine-readable module projection.
 */
export async function enrichCombinedAssessmentMeasures(payload, options = {}) {
  const source = payload && typeof payload === 'object' ? payload : {};
  const measureSnapshot = requireCompleteMeasureSnapshot(
    await collectMeasureExportSnapshot({
      asOf: options.asOf || source.exportDate,
      assessmentId: options.assessmentId,
      systemId: options.systemId,
      strict: options.strict !== false,
      provider: options.provider,
    }),
  );
  return {
    payload: {
      ...source,
      measures: {
        ...(source.measures && typeof source.measures === 'object' ? source.measures : {}),
        items: measureSnapshot.items.map(projectMeasureItemForExport),
      },
      measureReporting: buildMeasureReportingMetadata(measureSnapshot),
    },
    measureSnapshot,
  };
}
