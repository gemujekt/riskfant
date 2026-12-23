/**
 * @file export/measures-mapping-model.js
 * @module export/measures-mapping-model
 *
 * Builds the measures source model consumed by the mapping-profile
 * engine's `measures` module (mapping-profile-engine.js SOURCE_PATHS_BY_MODULE.
 * measures). Mirrors `xlsx/eu-ai-act-workbook.js::buildAiActModel` for the
 * euAiAct module: a small, dedicated model-builder file the run layer
 * (mapping-profile-run.js) calls, keeping the model-shaping logic out of both
 * the pure engine and the impure action layer.
 *
 * PURITY: reads live measures via readMeasures() (impure - runtime state), but
 * takes `nowMs` as an explicit parameter for the overdue derivation rather than
 * reading the wall clock itself, so every OTHER computation here stays a
 * deterministic function of its inputs (mirrors measure-model.js's own
 * isOverdue(measure, nowMs) contract).
 */

import { readMeasures } from '../measures/measure-store.js';
import { computeMeasuresSummary } from '../portfolio/progress-extract.js';
import { tFor } from '../core/i18n.js';
import { projectMeasureItemForExport } from './measure-public-projection.js';

const MEASURE_STATUS_I18N_KEY = Object.freeze({
  open: 'pdf.measures.status.open',
  planned: 'pdf.measures.status.planned',
  in_progress: 'pdf.measures.status.inProgress',
  implemented: 'pdf.measures.status.implemented',
  verified: 'pdf.measures.status.verified',
  deferred: 'pdf.measures.status.deferred',
  rejected: 'pdf.measures.status.rejected',
  risk_accepted: 'pdf.measures.status.riskAccepted',
});

function measureStatusLabel(status, lang) {
  const key = MEASURE_STATUS_I18N_KEY[status];
  if (!key) return status || '';
  try {
    return tFor(key, lang) || status || '';
  } catch {
    return status || '';
  }
}

/**
 * @param {{ lang?: 'de'|'en', nowMs?: number }} [ctx]
 * @returns {object} `{ schemaVersion, generatedAt, total, open, overdue, measureItems }`
 */
export function buildMeasuresMappingModel({ lang, nowMs } = {}) {
  const items = readMeasures();
  const measureItems = items.map(projectMeasureItemForExport).map((m) => ({
    id: m.id,
    title: m.title,
    description: m.description || '',
    status: m.status,
    statusLabel: measureStatusLabel(m.status, lang),
    originType: m.origin?.type || '',
    ownerName: m.owner?.name || '',
    ownerRole: m.owner?.role || '',
    ownerEmail: m.owner?.email || '',
    dueDate: m.dueDate || '',
    priority: m.priority || '',
    riskAcceptedBy: m.riskAcceptance?.acceptedBy || '',
    riskAcceptanceReason: m.riskAcceptance?.reason || '',
    riskAcceptedAt: m.riskAcceptance?.acceptedAt || '',
    createdAt: m.createdAt || '',
    updatedAt: m.updatedAt || '',
  }));
  const summary = computeMeasuresSummary({ measures: { items } }, nowMs);
  return {
    schemaVersion: 1,
    // Derived from the explicit clock, so the whitelisted path model.generatedAt
    // delivers a value - deterministic for a given nowMs.
    generatedAt: Number.isFinite(nowMs) ? new Date(nowMs).toISOString() : null,
    total: summary.total,
    open: summary.open,
    overdue: summary.overdue,
    measureItems,
  };
}
