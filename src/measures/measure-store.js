/**
 * @file src/measures/measure-store.js
 * @module measures/measure-store
 *
 * Facade over the offline `measures` state slice (src/core/analysis-state-adapter.js).
 * UI modules (Step 2/5/6 anlage-actions, the register) never reach into the
 * adapter directly - they go through readMeasures/writeMeasures/upsertMeasure/
 * transitionMeasure/addComment, which own normalization and autosave.
 */

import {
  normalizeMeasure,
  canTransition,
  transitionGuards,
  MEASURE_TERMINAL_STATUSES,
  MEASURE_HISTORY_EVENT_TYPES,
} from './measure-model.js';
import {
  readAnalysisRuntimeMeasures,
  writeAnalysisRuntimeMeasures,
  nextAnalysisRuntimeMeasureId,
} from '../core/analysis-state-adapter.js';

function nowIso() {
  return new Date().toISOString();
}

function findIndexById(items, id) {
  return items.findIndex((measure) => measure.id === id);
}

/** @returns {object[]} all measures of the current assessment, normalized. */
export function readMeasures() {
  return readAnalysisRuntimeMeasures();
}

/**
 * Replaces the whole list (e.g. batch creation from a suggestion list).
 * @param {object[]} items
 * @returns {object[]}
 */
export function writeMeasures(items) {
  return writeAnalysisRuntimeMeasures(items);
}

const PATCHABLE_FIELDS = Object.freeze([
  'title',
  'description',
  'owner',
  'dueDate',
  'priority',
  'links',
  'systemId',
  'assessmentId',
  'external',
]);

/**
 * Creates a new measure (no `id`) or updates fields of an existing one (with
 * `id`). No status change; use transitionMeasure() for that.
 * @param {object} input
 * @returns {object} the created or updated measure
 */
export function upsertMeasure(input) {
  const raw = input && typeof input === 'object' ? input : {};
  const items = readMeasures();
  const existingIndex = raw.id ? findIndexById(items, raw.id) : -1;

  if (existingIndex === -1) {
    const now = nowIso();
    const id = nextAnalysisRuntimeMeasureId(
      raw.title || (raw.origin && raw.origin.type) || 'manual',
    );
    const created = normalizeMeasure({
      ...raw,
      id,
      status: 'open',
      createdAt: now,
      updatedAt: now,
      history: [{ at: now, actor: raw.createdBy || 'user', type: 'created' }],
    });
    writeMeasures([...items, created]);
    return created;
  }

  const current = items[existingIndex];
  const patch = {};
  for (const field of PATCHABLE_FIELDS) {
    if (Object.prototype.hasOwnProperty.call(raw, field)) patch[field] = raw[field];
  }
  // Optional history entry: bulk operations (e.g. updating owners after an
  // inventory change) alter existing data without a status change. Without an
  // entry the only trace would be a transient toast, too little for an EU AI
  // Act / GDPR tool with an append-only claim. The caller decides whether the
  // change is worth recording; single edits in the form are not recorded.
  const historyEntry =
    raw.__historyEntry && typeof raw.__historyEntry === 'object'
      ? {
          at: nowIso(),
          actor: raw.__historyEntry.actor || 'user',
          type: MEASURE_HISTORY_EVENT_TYPES.includes(raw.__historyEntry.type)
            ? raw.__historyEntry.type
            : 'updated',
          ...(raw.__historyEntry.note ? { note: raw.__historyEntry.note } : {}),
        }
      : null;
  const updated = normalizeMeasure({
    ...current,
    ...patch,
    updatedAt: nowIso(),
    ...(historyEntry ? { history: [...(current.history || []), historyEntry] } : {}),
  });
  const next = [...items];
  next[existingIndex] = updated;
  writeMeasures(next);
  return updated;
}

/**
 * Performs a status change: checks structure (canTransition) AND required
 * fields (transitionGuards) before any change. Reopening from a terminal state
 * is recorded as its own event type `reopened`.
 * @param {string} id
 * @param {string} to target status
 * @param {{ note?: string, owner?: object, dueDate?: string, verification?: object, riskAcceptance?: object, actor?: string }} [input]
 * @returns {{ ok: boolean, measure: object|null, violations: string[] }}
 */
export function transitionMeasure(id, to, input = {}) {
  const items = readMeasures();
  const index = findIndexById(items, id);
  if (index === -1) return { ok: false, measure: null, violations: ['not_found'] };

  const current = items[index];
  if (!canTransition(current.status, to)) {
    return { ok: false, measure: current, violations: ['transition_not_allowed'] };
  }
  const violations = transitionGuards(to, current, input);
  if (violations.length > 0) {
    return { ok: false, measure: current, violations };
  }

  const now = nowIso();
  const patch = { status: to, updatedAt: now };
  if (input.owner) patch.owner = input.owner;
  if (input.dueDate) patch.dueDate = input.dueDate;
  if (input.verification) patch.verification = input.verification;
  if (input.riskAcceptance) patch.riskAcceptance = input.riskAcceptance;

  const eventType =
    to === 'open' && MEASURE_TERMINAL_STATUSES.includes(current.status) ? 'reopened' : 'transition';
  const historyEntry = {
    at: now,
    actor: input.actor || 'user',
    type: eventType,
    from: current.status,
    to,
    ...(input.note ? { note: input.note } : {}),
  };

  const updated = normalizeMeasure({
    ...current,
    ...patch,
    history: [...current.history, historyEntry],
  });
  const next = [...items];
  next[index] = updated;
  writeMeasures(next);
  return { ok: true, measure: updated, violations: [] };
}

/**
 * Appends a comment (append-only, never editable or deletable).
 * @param {string} id
 * @param {{ author?: string, body: string }} comment
 * @returns {object|null} the updated measure, or null when `id` is unknown
 */
export function addComment(id, comment) {
  const items = readMeasures();
  const index = findIndexById(items, id);
  if (index === -1) return null;

  const body = comment && typeof comment.body === 'string' ? comment.body.trim() : '';
  if (!body) return items[index];

  const current = items[index];
  const entry = {
    id: `cmt-${current.comments.length + 1}`,
    author: (comment && comment.author) || '',
    body,
    createdAt: nowIso(),
  };
  const updated = normalizeMeasure({ ...current, comments: [...current.comments, entry] });
  const next = [...items];
  next[index] = updated;
  writeMeasures(next);
  return updated;
}
