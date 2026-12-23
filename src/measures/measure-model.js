/**
 * @file src/measures/measure-model.js
 * Pure, node-testable canonical model for the `measure` entity (measure
 * management). No DOM, no window, no Date.now()/Math.random() - callers pass
 * in identity (`id`) and time (`nowIso`) explicitly so this module stays a
 * deterministic function of its inputs.
 */

import { migrateEuAiActRequirementLinkKey } from '../core/eu-ai-act-compliance-migration.js';

// ── enums (mirror the canonical schema) ─────────────────────────────────────────

export const MEASURE_STATUSES = Object.freeze([
  'open',
  'planned',
  'in_progress',
  'implemented',
  'verified',
  'deferred',
  'rejected',
  'risk_accepted',
]);

export const MEASURE_TERMINAL_STATUSES = Object.freeze(['verified', 'rejected', 'risk_accepted']);

export const MEASURE_ORIGIN_TYPES = Object.freeze(['threat', 'euAiAct', 'gdpr', 'manual']);

export const MEASURE_LINK_TYPES = Object.freeze(['threat', 'euAiActObligation', 'gdprCheckpoint']);

export const MEASURE_OWNER_ROLES = Object.freeze([
  'businessOwner',
  'technicalOwner',
  'riskOwner',
  'custom',
]);

export const MEASURE_PRIORITIES = Object.freeze(['low', 'medium', 'high']);

export const MEASURE_VERIFICATION_RESULTS = Object.freeze(['effective', 'ineffective']);

export const MEASURE_EXTERNAL_RECORD_TYPES = Object.freeze([
  'x_riskfant_action',
  'incident',
  'change_request',
]);

export const MEASURE_EXTERNAL_SYNC_STATUSES = Object.freeze([
  'none',
  'pending',
  'linked',
  'conflict',
  'detached',
]);

export const MEASURE_HISTORY_EVENT_TYPES = Object.freeze([
  'created',
  'transition',
  'assigned',
  'updated',
  'comment_ref',
  'itsm_push',
  'itsm_inbound',
  'sync_conflict',
  'reopened',
  'migrated',
]);

/**
 * Status transition matrix. Key = source status, value = list of allowed
 * target statuses. Reopening from any of the three terminal states always
 * leads to `open`.
 */
export const MEASURE_TRANSITIONS = Object.freeze({
  open: Object.freeze(['planned', 'in_progress', 'deferred', 'rejected', 'risk_accepted']),
  planned: Object.freeze(['in_progress', 'deferred', 'rejected', 'risk_accepted', 'open']),
  in_progress: Object.freeze(['planned', 'implemented', 'deferred', 'rejected', 'risk_accepted']),
  implemented: Object.freeze(['in_progress', 'verified']),
  deferred: Object.freeze(['planned', 'rejected', 'risk_accepted', 'open']),
  verified: Object.freeze(['open']),
  rejected: Object.freeze(['open']),
  risk_accepted: Object.freeze(['open']),
});

/**
 * @param {string} from
 * @param {string} to
 * @returns {boolean} true when the matrix structurally allows the transition.
 */
export function canTransition(from, to) {
  const targets = MEASURE_TRANSITIONS[from];
  return Array.isArray(targets) && targets.includes(to);
}

// ── guards ───────────────────────────────────────────────────────────────────────

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function effectiveOwner(measure, input) {
  return (input && input.owner) || (measure && measure.owner) || null;
}

function effectiveDueDate(measure, input) {
  const fromInput = input && isNonEmptyString(input.dueDate) ? input.dueDate : '';
  if (fromInput) return fromInput;
  return measure && isNonEmptyString(measure.dueDate) ? measure.dueDate : '';
}

function effectiveVerification(measure, input) {
  return (input && input.verification) || (measure && measure.verification) || null;
}

function effectiveRiskAcceptance(measure, input) {
  return (input && input.riskAcceptance) || (measure && measure.riskAcceptance) || null;
}

/**
 * Checks the required fields of a status transition (guards), INDEPENDENT of
 * the structural check by canTransition(). `input` carries fields that arrive
 * with the transition itself (transition request:
 * `{ note, verification, riskAcceptance }`, possibly also `owner`/`dueDate`)
 * and takes precedence over values already set on `measure`.
 *
 * @param {string} to target status
 * @param {object} measure current measure (before the transition)
 * @param {{ note?: string, owner?: object, dueDate?: string, verification?: object, riskAcceptance?: object }} [input]
 * @returns {string[]} violation codes; empty array = required fields present.
 */
export function transitionGuards(to, measure, input = {}) {
  const violations = [];

  if (to === 'planned') {
    const owner = effectiveOwner(measure, input);
    if (!owner || !isNonEmptyString(owner.name)) violations.push('owner_required');
    if (!isNonEmptyString(effectiveDueDate(measure, input))) violations.push('due_date_required');
  }

  if (to === 'verified') {
    const verification = effectiveVerification(measure, input);
    const hasFullBlock =
      !!verification &&
      isNonEmptyString(verification.method) &&
      isNonEmptyString(verification.verifiedBy) &&
      isNonEmptyString(verification.verifiedAt) &&
      MEASURE_VERIFICATION_RESULTS.includes(verification.result);
    if (!hasFullBlock) violations.push('verification_required');
  }

  if (to === 'risk_accepted') {
    const riskAcceptance = effectiveRiskAcceptance(measure, input);
    const hasFullBlock =
      !!riskAcceptance &&
      isNonEmptyString(riskAcceptance.acceptedBy) &&
      isNonEmptyString(riskAcceptance.reason);
    if (!hasFullBlock) violations.push('risk_acceptance_required');
  }

  if (to === 'rejected') {
    if (!isNonEmptyString(input && input.note)) violations.push('rejection_note_required');
  }

  return violations;
}

// ── overdue (derived, not a status of its own) ─────────────────────────────────

/**
 * @param {object} measure
 * @param {number} nowMs epoch ms of the reference time (injected by the caller)
 * @returns {boolean} true when dueDate has passed and the status is not terminal.
 */
export function isOverdue(measure, nowMs) {
  if (!measure || MEASURE_TERMINAL_STATUSES.includes(measure.status)) return false;
  const due = isNonEmptyString(measure.dueDate) ? measure.dueDate.trim() : '';
  if (!due) return false;
  const dueEndOfDayMs = Date.parse(`${due}T23:59:59.999Z`);
  if (!Number.isFinite(dueEndOfDayMs) || !Number.isFinite(nowMs)) return false;
  return nowMs > dueEndOfDayMs;
}

// ── normalization (whitelist, never throws) ─────────────────────────────────────

function asTrimmedString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function asPlainString(value) {
  return typeof value === 'string' ? value : '';
}

function normalizeOwner(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const owner = {};
  const name = asTrimmedString(raw.name);
  if (name) owner.name = name;
  if (MEASURE_OWNER_ROLES.includes(raw.role)) owner.role = raw.role;
  const email = asTrimmedString(raw.email);
  if (email) owner.email = email;
  owner.userId = typeof raw.userId === 'string' && raw.userId.trim() ? raw.userId.trim() : null;
  return owner;
}

function normalizeVerification(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const method = asTrimmedString(raw.method);
  const verifiedBy = asTrimmedString(raw.verifiedBy);
  const verifiedAt = asTrimmedString(raw.verifiedAt);
  const result = MEASURE_VERIFICATION_RESULTS.includes(raw.result) ? raw.result : '';
  if (!method && !verifiedBy && !verifiedAt && !result) return null;
  return { method, verifiedBy, verifiedAt, result: result || undefined };
}

function normalizeRiskAcceptance(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const acceptedBy = asTrimmedString(raw.acceptedBy);
  const reason = asTrimmedString(raw.reason);
  const acceptedAt = asTrimmedString(raw.acceptedAt);
  if (!acceptedBy && !reason && !acceptedAt) return null;
  return { acceptedBy, reason, acceptedAt };
}

function normalizeExternal(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const system = asTrimmedString(raw.system);
  const recordType = MEASURE_EXTERNAL_RECORD_TYPES.includes(raw.recordType)
    ? raw.recordType
    : undefined;
  const id = asPlainString(raw.id);
  const number = asTrimmedString(raw.number);
  const url = asTrimmedString(raw.url);
  const syncStatus = MEASURE_EXTERNAL_SYNC_STATUSES.includes(raw.syncStatus)
    ? raw.syncStatus
    : 'none';
  const lastSyncAt = asPlainString(raw.lastSyncAt);
  const lastInboundStatus = asPlainString(raw.lastInboundStatus);
  if (
    !system &&
    !recordType &&
    !id &&
    !number &&
    !url &&
    lastSyncAt === '' &&
    lastInboundStatus === '' &&
    syncStatus === 'none'
  ) {
    return null;
  }
  return { system, recordType, id, number, url, syncStatus, lastSyncAt, lastInboundStatus };
}

/**
 * Normalizes a single link object. Unknown or incomplete links are dropped
 * (cleaned instead of thrown).
 * @param {object} raw
 * @returns {object|null}
 */
export function normalizeMeasureLink(raw) {
  if (!raw || typeof raw !== 'object' || !MEASURE_LINK_TYPES.includes(raw.type)) return null;
  if (raw.type === 'threat') {
    const threatId = Number(raw.threatId);
    if (!Number.isInteger(threatId) || threatId <= 0) return null;
    return { type: 'threat', threatId };
  }
  if (raw.type === 'euAiActObligation') {
    const obligationId = asTrimmedString(raw.obligationId);
    const requirementKey = asTrimmedString(raw.requirementKey);
    if (!obligationId || !requirementKey) return null;
    // The link status is derived from the requirement key on every
    // normalization and never trusted from the imported object, so a forged
    // status cannot survive.
    const auditMigration = migrateEuAiActRequirementLinkKey(requirementKey);
    return {
      type: 'euAiActObligation',
      obligationId,
      requirementKey: auditMigration.requirementKey,
      ...(auditMigration.status !== 'current' && auditMigration.status !== 'unmanaged'
        ? { linkMigrationStatus: auditMigration.status }
        : {}),
      ...(auditMigration.reason ? { linkMigrationReason: auditMigration.reason } : {}),
      ...(Array.isArray(auditMigration.candidateControlIds) &&
      auditMigration.candidateControlIds.length > 0
        ? { candidateControlIds: auditMigration.candidateControlIds }
        : {}),
    };
  }
  // gdprCheckpoint
  const flagId = asTrimmedString(raw.flagId);
  if (!flagId) return null;
  return { type: 'gdprCheckpoint', flagId };
}

function normalizeLinks(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeMeasureLink).filter(Boolean);
}

function normalizeComment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const body = asTrimmedString(raw.body);
  if (!body) return null;
  return {
    id: asPlainString(raw.id),
    author: asTrimmedString(raw.author),
    body,
    createdAt: asPlainString(raw.createdAt),
  };
}

function normalizeComments(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeComment).filter(Boolean);
}

// Names of a status change in the documents of earlier writers.
const TRANSITION_ALIASES = Object.freeze(['status', 'statusChanged']);

function normalizeHistoryEntry(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const type = TRANSITION_ALIASES.includes(raw.type) ? 'transition' : raw.type;
  if (!MEASURE_HISTORY_EVENT_TYPES.includes(type)) return null;
  const at = asPlainString(raw.at);
  if (!at) return null;
  const entry = { at, type };
  const actor = asTrimmedString(raw.actor);
  if (actor) entry.actor = actor;
  const from = asTrimmedString(raw.from);
  if (from) entry.from = from;
  const to = asTrimmedString(raw.to);
  if (to) entry.to = to;
  const note = asTrimmedString(raw.note);
  if (note) entry.note = note;
  return entry;
}

function normalizeHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.map(normalizeHistoryEntry).filter(Boolean);
}

/**
 * Whitelist normalization of a measure, analogous to normalizeTrackedMitigation()
 * (src/steps/step2-threats.js). Never throws; unknown or broken subfields are
 * cleaned instead of adopted. Creates neither an `id` nor timestamps
 * (identity and time belong to the store caller; the same pattern applies to
 * normalizeTrackedMitigation, whose `id` comes from nextTrackedMitigationId()).
 *
 * @param {object} raw
 * @returns {object} fully normalized measure
 */
export function normalizeMeasure(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const origin = src.origin && typeof src.origin === 'object' ? src.origin : {};
  const originType = MEASURE_ORIGIN_TYPES.includes(origin.type) ? origin.type : 'manual';
  const catalogMitigationId = asTrimmedString(origin.catalogMitigationId);

  const measure = {
    id: asTrimmedString(src.id),
    title: asTrimmedString(src.title),
    description: asPlainString(src.description),
    origin: catalogMitigationId ? { type: originType, catalogMitigationId } : { type: originType },
    links: normalizeLinks(src.links),
    assessmentId: asTrimmedString(src.assessmentId),
    systemId: asTrimmedString(src.systemId),
    status: MEASURE_STATUSES.includes(src.status) ? src.status : 'open',
    comments: normalizeComments(src.comments),
    history: normalizeHistory(src.history),
    createdAt: asPlainString(src.createdAt),
    createdBy: asTrimmedString(src.createdBy),
    updatedAt: asPlainString(src.updatedAt),
  };

  const owner = normalizeOwner(src.owner);
  if (owner) measure.owner = owner;

  const dueDate = asTrimmedString(src.dueDate);
  if (/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) measure.dueDate = dueDate;

  if (MEASURE_PRIORITIES.includes(src.priority)) measure.priority = src.priority;

  const verification = normalizeVerification(src.verification);
  if (verification) measure.verification = verification;

  const riskAcceptance = normalizeRiskAcceptance(src.riskAcceptance);
  if (riskAcceptance) measure.riskAcceptance = riskAcceptance;

  const external = normalizeExternal(src.external);
  if (external) measure.external = external;

  if (!measure.assessmentId) delete measure.assessmentId;
  if (!measure.systemId) delete measure.systemId;
  if (!measure.createdBy) delete measure.createdBy;

  return measure;
}

// ── massnTrack conversion ───────────────────────────────────────────────────────

const MASSNTRACK_STATUS_MAP = Object.freeze({
  offen: 'open',
  umsetzung: 'in_progress',
  done: 'implemented',
});

/**
 * Maps a single `massnTrack` entry
 * (`{ id, name, verantwortlich, faellig, status, threats[] }`) losslessly onto
 * a normalized measure. Pure function: identity (`id`) and timestamp
 * (`nowIso`) come from the caller (store facade), so this module stays
 * deterministic.
 *
 * @param {object} alt massnTrack entry
 * @param {{ id: string, nowIso: string }} ctx
 * @returns {object} normalized measure with origin.type 'manual' and a
 *   `migrated` history entry.
 */
export function migrateMassnTrackItem(alt, ctx = {}) {
  const src = alt && typeof alt === 'object' ? alt : {};
  const id = asTrimmedString(ctx.id);
  const nowIso = asPlainString(ctx.nowIso);
  const oldId = asTrimmedString(src.id);
  const status = MASSNTRACK_STATUS_MAP[src.status] || 'open';
  const links = Array.isArray(src.threats)
    ? src.threats
        .map(Number)
        .filter((n) => Number.isInteger(n) && n > 0)
        .map((threatId) => ({ type: 'threat', threatId }))
    : [];

  return normalizeMeasure({
    id,
    title: asTrimmedString(src.name),
    origin: { type: 'manual' },
    links,
    owner: asTrimmedString(src.verantwortlich)
      ? { name: src.verantwortlich, role: 'custom' }
      : undefined,
    dueDate: asTrimmedString(src.faellig),
    status,
    createdAt: nowIso,
    updatedAt: nowIso,
    history: [
      {
        at: nowIso,
        actor: 'system',
        type: 'migrated',
        note: oldId
          ? `Migriert aus Gegenmaßnahmen-Verfolgung (massnTrack #${oldId})`
          : 'Migriert aus Gegenmaßnahmen-Verfolgung (massnTrack)',
      },
    ],
  });
}

// ── planned-item adoption status mapping ────────────

/**
 * Maps the status of a PLANNED item (PlannedMitigationItem.status,
 * packages/domain-core/src/threats/state-shape.ts - 'open'|'in_progress'|
 * 'done'|'blocked') to the target status of a measure adopted from it
 * (step2-adoption.js::adoptMeasureFromPlannedItem). Analogous to
 * MASSNTRACK_STATUS_MAP above, for the adoption path instead of the massnTrack
 * conversion; both map a foreign status vocabulary losslessly onto
 * MEASURE_STATUSES.
 */
export const PLANNED_ITEM_STATUS_TO_MEASURE_STATUS = Object.freeze({
  open: 'open',
  in_progress: 'in_progress',
  done: 'implemented',
  blocked: 'deferred',
});

/**
 * Transition chain that brings a NEWLY created measure (measure-store.js's
 * upsertMeasure() ALWAYS forces status:'open' on creation, regardless of the
 * input) to the target status derived via PLANNED_ITEM_STATUS_TO_MEASURE_STATUS.
 * No generic graph search is needed: MEASURE_TRANSITIONS allows 'in_progress'
 * and 'deferred' directly from 'open', but NOT 'implemented' (only via
 * 'in_progress', see MEASURE_TRANSITIONS.open/.in_progress above), so the
 * 'done' entry carries two steps. 'open' itself needs no transition (empty
 * chain).
 */
export const PLANNED_ITEM_ADOPTION_TRANSITION_PATH = Object.freeze({
  open: Object.freeze([]),
  in_progress: Object.freeze(['in_progress']),
  done: Object.freeze(['in_progress', 'implemented']),
  blocked: Object.freeze(['deferred']),
});
