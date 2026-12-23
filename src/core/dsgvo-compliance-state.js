/**
 * @file core/dsgvo-compliance-state.js
 * @module src/core/dsgvo-compliance-state
 *
 * Evidence state per GDPR obligation.
 *
 * Each GDPR control carries a status, an evidence text and a note, like the
 * attestation state of the EU AI Act controls. It states whether an
 * obligation is fulfilled and what shows it.
 *
 * Design principle: attestations are bound to their obligation. Evidence is
 * stored under the stable control id (`gdpr__<controlId>`), not under an
 * index. An entry for an unknown control id is not dropped silently on read
 * but reported as orphaned: removing a catalogue entry requires handling its
 * attestation deliberately instead of losing it unnoticed.
 *
 * Pure and stateless: takes a slice and returns a new one.
 */

import {
  buildGdprComplianceKey,
  getGdprRequirement,
  listGdprRequirements,
  readGdprControlIdFromKey,
} from '../data/dsgvo/obligations.js';

export const GDPR_COMPLIANCE_SCHEMA_VERSION = 'gdpr-compliance/v1';

/** Fulfilment status of an obligation. */
export const GDPR_CONTROL_STATUS = Object.freeze({
  open: 'open',
  inProgress: 'in-progress',
  fulfilled: 'fulfilled',
  notApplicable: 'not-applicable',
});

const STATUSES = new Set(Object.values(GDPR_CONTROL_STATUS));

export function isGdprControlStatus(value) {
  return STATUSES.has(value);
}

function emptyState() {
  return { schemaVersion: GDPR_COMPLIANCE_SCHEMA_VERSION, controls: {} };
}

/**
 * Normalise the slice. Unknown statuses fall back to `open`; the mapping to a
 * control id is kept.
 */
export function normalizeGdprComplianceState(payload) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) return emptyState();
  const controls = {};
  const source = payload.controls && typeof payload.controls === 'object' ? payload.controls : {};
  for (const [key, value] of Object.entries(source)) {
    if (!readGdprControlIdFromKey(key)) continue;
    if (!value || typeof value !== 'object') continue;
    controls[key] = {
      status: isGdprControlStatus(value.status) ? value.status : GDPR_CONTROL_STATUS.open,
      evidence: typeof value.evidence === 'string' ? value.evidence : '',
      note: typeof value.note === 'string' ? value.note : '',
      updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : '',
    };
  }
  return { schemaVersion: GDPR_COMPLIANCE_SCHEMA_VERSION, controls };
}

/**
 * Set an attestation.
 * @param {object} state
 * @param {string} controlId
 * @param {{status?:string, evidence?:string, note?:string, updatedAt?:string}} patch
 * @returns {object} new slice
 */
export function setGdprControl(state, controlId, patch = {}) {
  const key = buildGdprComplianceKey(controlId);
  if (!key) return normalizeGdprComplianceState(state);
  const normalized = normalizeGdprComplianceState(state);
  const current = normalized.controls[key] || {
    status: GDPR_CONTROL_STATUS.open,
    evidence: '',
    note: '',
    updatedAt: '',
  };
  const next = {
    status: isGdprControlStatus(patch.status) ? patch.status : current.status,
    evidence: typeof patch.evidence === 'string' ? patch.evidence : current.evidence,
    note: typeof patch.note === 'string' ? patch.note : current.note,
    updatedAt: typeof patch.updatedAt === 'string' ? patch.updatedAt : current.updatedAt,
  };
  return {
    ...normalized,
    controls: { ...normalized.controls, [key]: next },
  };
}

/** Read an attestation (always defined). */
export function getGdprControl(state, controlId) {
  const normalized = normalizeGdprComplianceState(state);
  const key = buildGdprComplianceKey(controlId);
  return (
    normalized.controls[key] || {
      status: GDPR_CONTROL_STATUS.open,
      evidence: '',
      note: '',
      updatedAt: '',
    }
  );
}

/**
 * Attestations whose control id the catalogue does not contain.
 *
 * Deliberately not dropped silently: removing an obligation from the catalogue
 * shows which evidence entries lose their obligation.
 * @returns {string[]} control ids
 */
export function findOrphanedGdprControls(state) {
  const normalized = normalizeGdprComplianceState(state);
  return Object.keys(normalized.controls)
    .map((key) => readGdprControlIdFromKey(key))
    .filter((controlId) => controlId && !getGdprRequirement(controlId));
}

/**
 * Evidence state for one role.
 *
 * `coverage` counts only requirements that are fulfilled with evidence. For
 * requirements that need evidence, the status `fulfilled` alone is not
 * enough: without an evidence text the requirement stays a reported gap. A
 * pure review note of the catalogue may count as fulfilled without evidence.
 *
 * @param {object} state
 * @param {string} role
 * @returns {{total:number, applicable:number, counts:object, coverage:number,
 *   withEvidence:number, evidencedFulfilled:number, missingEvidence:string[]}}
 */
export function summarizeGdprCompliance(state, role, answers = null) {
  return summarizeGdprRequirements(
    state,
    listGdprRequirements(role, answers, { includeNotApplicable: false }),
  );
}

/**
 * Evidence state for any list of requirements, for example one obligation
 * block. Same counting as for the role: requirements with the status
 * "not applicable" are not in the denominator (`applicable`), and only
 * fulfilled-with-evidence counts as fulfilled. Block states therefore add up
 * exactly to the role state, and a report cannot contradict itself.
 *
 * @param {object} state
 * @param {Array<{controlId:string, controlType?:string}>} requirements
 */
export function summarizeGdprRequirements(state, requirements) {
  const list = Array.isArray(requirements) ? requirements : [];
  const counts = { open: 0, 'in-progress': 0, fulfilled: 0, 'not-applicable': 0 };
  const missingEvidence = [];
  let withEvidence = 0;
  let evidencedFulfilled = 0;

  for (const requirement of list) {
    const control = getGdprControl(state, requirement.controlId);
    const hasEvidence = Boolean(control.evidence.trim());
    const requiresEvidence = requirement.controlType === 'evidence';
    counts[control.status] = (counts[control.status] || 0) + 1;
    if (hasEvidence) withEvidence += 1;
    if (control.status === GDPR_CONTROL_STATUS.fulfilled && (!requiresEvidence || hasEvidence)) {
      evidencedFulfilled += 1;
    }
    // An obligation reported as fulfilled without evidence is a reported gap.
    if (control.status === GDPR_CONTROL_STATUS.fulfilled && requiresEvidence && !hasEvidence) {
      missingEvidence.push(requirement.controlId);
    }
  }

  const applicable = list.length - counts['not-applicable'];
  return {
    total: list.length,
    applicable,
    counts,
    coverage: applicable > 0 ? Math.round((evidencedFulfilled / applicable) * 100) : 0,
    withEvidence,
    evidencedFulfilled,
    missingEvidence,
  };
}
