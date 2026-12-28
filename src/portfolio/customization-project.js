/**
 * @file portfolio/customization-project.js
 * @module portfolio/customization-project
 *
 * Explicit bridge between the global offline customization profile and one
 * portfolio assessment snapshot. Nothing here updates projects implicitly:
 * callers must name the target project, and each write is a single atomic
 * project-snapshot replacement through projects-store.
 */

import {
  KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
  exportCustomizationProfile,
} from '../controls/control-library-store.js';
import {
  isValidCustomizationControlId,
  validateCustomizationProfile,
  verifyStoredCustomizationProfileSync,
} from '../controls/customization-profile.js';
import { customizationValidationIdentityContextForAutosave } from '../controls/customization-validation-identities.js';
import { AUTOSAVE_KEY } from '../contracts.js';
import { riskModelStamp, riskModelStampMatches } from '../data/risk-model/fingerprint.js';
import {
  getBuildDefaultRiskModelId,
  riskModelForProfile,
  riskModelForProfileStamp,
  riskModelIdForProfile,
} from '../data/risk-model/runtime-presets.js';
import { normalizeEntry } from '../data/threats/state-shape.js';
import { canonicalHashSync } from '../export/integrity.js';
import {
  createProjectWithSnapshot,
  getActiveProjectId,
  getProject,
  persistSnapshotObjectAndSyncMeta,
  readSnapshotForMutation,
} from './projects-store.js';

// A valid assessment snapshot may legitimately contain tens of thousands of
// evidence/measure nodes. Keep the traversal bounded against pathological
// payloads, but above the maximum realistic node density of the 4 MiB import
// budget (normal records consume far more than eight bytes per node).
const MAX_CUSTOMIZATION_REFERENCE_SCAN_NODES = 500_000;
const projectPinOperationEpochs = new Map();

// Project-store writes confirm asynchronously (a promise); an early failure
// returns synchronously. Both results go through `finish`.
function afterWrite(written, finish) {
  if (typeof written?.then === 'function') return written.then(finish);
  return finish(written);
}

function nextProjectPinOperationEpoch(projectId) {
  const next = (projectPinOperationEpochs.get(projectId) || 0) + 1;
  projectPinOperationEpochs.set(projectId, next);
  return next;
}

function staleProjectOperation(projectId) {
  return { ok: false, reason: 'stale-operation', projectId };
}

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * A stored score value that is neither unset (`null`, `undefined`, empty
 * string) nor a finite number is corrupt. Corrupt values lock fail-closed: the
 * project must not be reinterpreted under another model.
 */
function scoreValueIsCorrupt(value) {
  if (value === null || value === undefined) return false;
  if (typeof value === 'number') return !Number.isFinite(value);
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed !== '' && !Number.isFinite(Number(trimmed));
  }
  return true;
}

const RAW_PANEL_KEYS = ['brutto', 'inherent', 'netto', 'residual'];
const RAW_SCORE_AXES = ['lto', 'vf', 's', 'likelihood', 'impact', 'exploitability', 'score'];
// Axis names that are not part of the canonical shape (normalizeEntry drops
// them). A non-zero value there locks.
const RAW_NON_CANONICAL_AXES = ['likelihood', 'impact', 'exploitability', 'score'];

function rawEntryHasCorruptOrForeignScores(entry) {
  if (scoreValueIsCorrupt(entry.s)) return true;
  for (const panelName of RAW_PANEL_KEYS) {
    const panel = entry[panelName];
    if (!isRecord(panel)) continue;
    for (const axis of RAW_SCORE_AXES) {
      if (!Object.hasOwn(panel, axis)) continue;
      const value = panel[axis];
      if (scoreValueIsCorrupt(value)) return true;
      if (
        RAW_NON_CANONICAL_AXES.includes(axis) &&
        Number(value) !== 0 &&
        value !== null &&
        value !== ''
      ) {
        return true;
      }
    }
  }
  const modelValues = entry.modelValues;
  if (modelValues === undefined || modelValues === null) return false;
  if (!isRecord(modelValues)) return true;
  return ['shared', 'inherent', 'residual'].some((bucket) => {
    const values = modelValues[bucket];
    if (values === undefined || values === null) return false;
    if (!isRecord(values)) return true;
    return Object.values(values).some(scoreValueIsCorrupt);
  });
}

/** Does one storage of one panel lock a model change? A set own axis locks, a deliberate 0 included. */
function storageLocks(values) {
  return values.some(isFiniteNumber);
}

/**
 * An entry locks the risk model when an own axis of the classic or the
 * generic model storage is set (0 included) or a positive relevance decision
 * exists. Unassessed axes (`null`) and a shared S alone never lock, so a new
 * project (blankEntry for every catalogue threat) and a global S write keep
 * model and profile changes open. The entry is normalized first, so values
 * without a matching seal read as unassessed.
 */
function entryHasRiskValues(entry) {
  if (!isRecord(entry)) return false;
  if (Object.hasOwn(entry, 'relevant') && entry.relevant !== null && entry.relevant !== false) {
    return true;
  }
  if (rawEntryHasCorruptOrForeignScores(entry)) return true;
  const normalized = normalizeEntry(entry);
  return ['inherent', 'residual'].some((panel) => {
    const classic = panel === 'inherent' ? normalized.brutto : normalized.netto;
    return (
      storageLocks([classic.lto, classic.vf]) ||
      storageLocks(Object.values(normalized.modelValues[panel] || {}))
    );
  });
}

/**
 * Fail closed when an existing autosave cannot be inspected. Corrupt state must
 * never be reinterpreted under another risk model merely because JSON parsing
 * failed during the guard.
 */
function snapshotHasRiskValues(snapshot) {
  const raw = snapshot?.[AUTOSAVE_KEY];
  if (raw == null || raw === '') return false;
  let autosave;
  try {
    autosave = typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return true;
  }
  if (!isRecord(autosave)) return true;
  const assessments = autosave.assessments;
  if (assessments == null) return false;
  if (!isRecord(assessments) && !Array.isArray(assessments)) return true;
  return Object.values(assessments).some(entryHasRiskValues);
}

function snapshotHasGenericModelValues(snapshot) {
  const raw = snapshot?.[AUTOSAVE_KEY];
  if (raw == null || raw === '') return false;
  try {
    const autosave = typeof raw === 'string' ? JSON.parse(raw) : raw;
    // Explicit `null` keys are unassessed and carry no generic values.
    return Object.values(autosave?.assessments || {}).some((entry) =>
      ['shared', 'inherent', 'residual'].some(
        (bucket) =>
          isRecord(entry?.modelValues?.[bucket]) &&
          Object.values(entry.modelValues[bucket]).some(
            (value) => value !== null && value !== undefined,
          ),
      ),
    );
  } catch {
    return true;
  }
}

function storedProfile(snapshot) {
  const raw = snapshot?.[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE];
  if (raw == null || raw === '') return { present: false, profile: null };
  try {
    const profile = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return isRecord(profile) ? { present: true, profile } : { present: true, profile: null };
  } catch {
    return { present: true, profile: null };
  }
}

function profileIdentity(profile) {
  if (!profile || typeof profile !== 'object') return null;
  return {
    profileId: String(profile.profileId || ''),
    profileVersion: String(profile.profileVersion || ''),
    fingerprint: String(profile.provenance?.fingerprint || ''),
    riskModelId: riskModelIdForProfile(profile),
    controlCount: Array.isArray(profile.controls) ? profile.controls.length : 0,
  };
}

function storedProfileCopiesMatch(left, right) {
  if (!isRecord(left) || !isRecord(right)) return false;
  try {
    return canonicalHashSync(left) === canonicalHashSync(right);
  } catch {
    return false;
  }
}

function parsedAutosave(snapshot) {
  const raw = snapshot?.[AUTOSAVE_KEY];
  if (raw == null || raw === '') return { present: false, raw: null, value: null };
  try {
    const value = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!isRecord(value))
      return { present: true, raw, value: null, reason: 'invalid-assessment-autosave' };
    return { present: true, raw, value };
  } catch (error) {
    return { present: true, raw, value: null, reason: 'invalid-assessment-autosave', error };
  }
}

/** A profile the assessment already holds: a linked threat its catalogue lacks is no error. */
function verifyHeldProfile(raw, snapshot) {
  return verifyStoredCustomizationProfileSync(raw, {
    ...customizationValidationContextForSnapshot(snapshot),
    allowUnknownThreats: true,
  });
}

function verifiedProfileState(raw, snapshot, { present = true } = {}) {
  if (!present) return { present: false, valid: false, profile: null, identity: null };
  if (raw == null || raw === '') {
    return { present: true, valid: false, profile: null, identity: null };
  }
  const checked = verifyHeldProfile(raw, snapshot);
  return checked.ok
    ? {
        present: true,
        valid: true,
        profile: checked.profile,
        identity: profileIdentity(checked.profile),
      }
    : {
        present: true,
        valid: false,
        profile: null,
        identity: null,
        errors: checked.errors || [],
      };
}

function customizationDependencyForProfile(snapshot, profile) {
  const referenced = resolveCustomizationControlReferences(snapshot);
  if (!referenced.ok) {
    return {
      ok: false,
      reason: 'customization-reference-state-invalid',
      details: referenced.reason,
      controlIds: [],
    };
  }
  const profileControlIds = new Set((profile?.controls || []).map((control) => control.id));
  const missingControlIds = referenced.controlIds.filter(
    (controlId) => !profileControlIds.has(controlId),
  );
  if (missingControlIds.length) {
    return {
      ok: false,
      reason: 'customization-controls-outside-profile',
      controlIds: referenced.controlIds,
      missingControlIds,
    };
  }

  let currentModel;
  try {
    currentModel = riskModelForProfile(profile);
  } catch (error) {
    return {
      ok: false,
      reason: 'invalid-risk-model-preset',
      error,
      controlIds: referenced.controlIds,
    };
  }
  const hasRiskValues = snapshotHasRiskValues(snapshot);
  const hasGenericModelValues = snapshotHasGenericModelValues(snapshot);
  const stamp = autosaveRiskModelStamp(snapshot);
  let model = currentModel;
  let riskModelCompatible = true;
  let riskModelReason = '';
  if (hasRiskValues) {
    if (!stamp.present) {
      riskModelCompatible =
        !hasGenericModelValues && currentModel.id === getBuildDefaultRiskModelId();
      if (!riskModelCompatible) riskModelReason = 'missing-autosave-risk-model-stamp';
    } else if (stamp.invalid) {
      riskModelCompatible = false;
      riskModelReason = 'invalid-autosave-risk-model-stamp';
    } else {
      try {
        model = riskModelForProfileStamp(profile, stamp);
      } catch {
        riskModelCompatible = false;
        riskModelReason = 'risk-model-state-mismatch';
      }
    }
  } else if (stamp.present && !stamp.invalid) {
    // An unscored assessment may deliberately change model during an explicit
    // assignment, but an automatic repair must not infer that intent.
    try {
      model = riskModelForProfileStamp(profile, stamp);
    } catch {
      riskModelCompatible = false;
      riskModelReason = 'unscored-risk-model-mismatch';
    }
  }

  const nonDefaultScoredDependency = hasRiskValues && model.id !== getBuildDefaultRiskModelId();
  return {
    ok: riskModelCompatible,
    reason: riskModelCompatible ? '' : riskModelReason,
    controlIds: referenced.controlIds,
    missingControlIds: [],
    hasRiskValues,
    hasGenericModelValues,
    expectedRiskModelId: model.id,
    expectedRiskModelHash: riskModelStamp(model).canonicalHash,
    stampedRiskModelId: stamp.present ? stamp.id || null : null,
    stampedRiskModelHash: stamp.present ? stamp.canonicalHash || null : null,
    riskModel: model,
    hardDependency: referenced.controlIds.length > 0 || nonDefaultScoredDependency,
  };
}

function profileResolutionAction(snapshot, strategy, profile) {
  if (!profile) {
    return {
      strategy,
      allowed: false,
      reason: 'profile-not-available',
      requiresConfirmation: true,
      profile: null,
    };
  }
  const dependency = customizationDependencyForProfile(snapshot, profile);
  // An unscored assessment has no values whose meaning could be changed. In
  // that one case the user may explicitly choose either otherwise-valid model
  // pin. Scored data and referenced controls always remain hard blockers.
  const explicitUnscoredModelChoice =
    dependency.ok === false &&
    dependency.hasRiskValues === false &&
    !dependency.missingControlIds?.length &&
    dependency.reason === 'unscored-risk-model-mismatch';
  return {
    strategy,
    allowed: dependency.ok || explicitUnscoredModelChoice,
    reason: dependency.ok
      ? 'compatible-profile'
      : explicitUnscoredModelChoice
        ? 'unscored-risk-model-choice'
        : dependency.reason || 'customization-profile-dependency-mismatch',
    requiresConfirmation: true,
    profile: profileIdentity(profile),
  };
}

function clearResolutionAction(snapshot) {
  const modelBlocked = modelChangeBlock(snapshot, riskModelForProfile(null));
  const released = releaseProfileControls(snapshot, null);
  const blocked = modelBlocked || (released.ok ? null : released);
  return {
    strategy: 'clear',
    allowed: !blocked,
    reason: blocked?.reason || 'safe-to-clear-unassigned-state',
    requiresConfirmation: true,
    profile: null,
  };
}

function customizationResolutionActions(snapshot, pin, embedded) {
  return [
    profileResolutionAction(snapshot, 'use-pin', pin?.valid ? pin.profile : null),
    profileResolutionAction(snapshot, 'pin-embedded', embedded?.valid ? embedded.profile : null),
    clearResolutionAction(snapshot),
  ];
}

/**
 * Inspect the complete per-assessment customization contract without mutating
 * storage. The outer snapshot pin is canonical; the autosave copy is a derived
 * copy. Ambiguous states are never guessed.
 */
export function inspectProjectCustomizationSnapshot(snapshot) {
  if (!isRecord(snapshot)) {
    return {
      ok: false,
      state: 'invalid',
      openable: false,
      reason: 'invalid-project-snapshot',
    };
  }
  const autosave = parsedAutosave(snapshot);
  if (autosave.reason) {
    return {
      ok: false,
      state: 'invalid',
      openable: false,
      reason: autosave.reason,
      pin: { present: Object.hasOwn(snapshot, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE) },
      embedded: { present: false },
    };
  }

  const pinPresent = Object.hasOwn(snapshot, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE);
  const pin = verifiedProfileState(snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE], snapshot, {
    present: pinPresent,
  });
  const embeddedPresent = Boolean(
    autosave.present && Object.hasOwn(autosave.value, 'customizationProfile'),
  );
  const embedded = verifiedProfileState(autosave.value?.customizationProfile, snapshot, {
    present: embeddedPresent,
  });
  if (pin.present && !pin.valid) {
    return {
      ok: false,
      state: 'invalid',
      openable: false,
      reason: 'invalid-customization-profile-dependency',
      pin,
      embedded,
      resolutionActions: customizationResolutionActions(snapshot, pin, embedded),
    };
  }
  if (embedded.present && !embedded.valid) {
    return {
      ok: false,
      state: 'invalid',
      openable: false,
      reason: 'invalid-embedded-customization-profile',
      pin,
      embedded,
      resolutionActions: customizationResolutionActions(snapshot, pin, embedded),
    };
  }
  if (!pin.present && !embedded.present) {
    const dependency = customizationDependencyForProfile(snapshot, null);
    return {
      ok: dependency.ok,
      state: dependency.ok ? 'unassigned' : 'needs-resolution',
      openable: dependency.ok,
      reason: dependency.ok ? 'not-configured' : 'missing-customization-profile-dependency',
      pin,
      embedded,
      dependency,
      ...(!dependency.ok
        ? { resolutionActions: customizationResolutionActions(snapshot, pin, embedded) }
        : {}),
    };
  }

  if (!pin.present && embedded.valid) {
    const dependency = customizationDependencyForProfile(snapshot, embedded.profile);
    const autoRepairable = dependency.ok && dependency.hardDependency;
    return {
      ok: false,
      state: autoRepairable ? 'repairable' : 'needs-resolution',
      openable: false,
      reason: dependency.ok
        ? 'missing-customization-profile-dependency'
        : dependency.reason || 'risk-model-state-mismatch',
      pin,
      embedded,
      dependency,
      ...(autoRepairable ? { autoRepairAction: 'pin-embedded' } : {}),
      ...(!autoRepairable
        ? { resolutionActions: customizationResolutionActions(snapshot, pin, embedded) }
        : {}),
    };
  }

  if (pin.valid && !embedded.present) {
    const dependency = customizationDependencyForProfile(snapshot, pin.profile);
    return {
      ok: dependency.ok,
      state: dependency.ok ? (autosave.present ? 'repairable' : 'consistent') : 'invalid',
      openable: dependency.ok,
      reason: dependency.ok
        ? autosave.present
          ? 'missing-embedded-customization-profile'
          : 'consistent'
        : dependency.reason,
      pin,
      embedded,
      dependency,
      ...(dependency.ok && autosave.present ? { autoRepairAction: 'use-pin' } : {}),
      ...(!dependency.ok
        ? { resolutionActions: customizationResolutionActions(snapshot, pin, embedded) }
        : {}),
    };
  }

  if (storedProfileCopiesMatch(pin.profile, embedded.profile)) {
    const dependency = customizationDependencyForProfile(snapshot, pin.profile);
    return {
      ok: dependency.ok,
      state: dependency.ok ? 'consistent' : 'invalid',
      openable: dependency.ok,
      reason: dependency.ok ? 'consistent' : dependency.reason,
      pin,
      embedded,
      dependency,
      ...(!dependency.ok
        ? { resolutionActions: customizationResolutionActions(snapshot, pin, embedded) }
        : {}),
    };
  }

  return {
    ok: false,
    state: 'needs-resolution',
    openable: false,
    reason: 'customization-profile-dependency-mismatch',
    pin,
    embedded,
    dependency: customizationDependencyForProfile(snapshot, pin.profile),
    resolutionActions: customizationResolutionActions(snapshot, pin, embedded),
  };
}

function synchronizedCustomizationSnapshot(
  snapshot,
  profile,
  { preserveCompatibleRiskModel = false } = {},
) {
  const next = { ...(snapshot || {}) };
  if (profile) next[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE] = JSON.stringify(profile);
  else delete next[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE];

  const autosave = parsedAutosave(next);
  if (autosave.reason) return { ok: false, reason: autosave.reason };
  // A new profiled assessment must already carry the complete immutable
  // assessment contract before it is exposed in the project registry. The
  // outer pin alone is not sufficient: working-file and vault exporters verify
  // the embedded profile copy together with the exact risk-model stamp before
  // writing any assessment data.
  if (!autosave.present && !profile) return { ok: true, snapshot: next };
  let targetModel;
  try {
    targetModel = riskModelForProfile(profile);
    if (preserveCompatibleRiskModel) {
      const dependency = customizationDependencyForProfile(next, profile);
      if (dependency.ok && dependency.riskModel) targetModel = dependency.riskModel;
    }
  } catch (error) {
    return { ok: false, reason: 'invalid-risk-model-preset', error };
  }
  if (profile) {
    const exactProfileCopy = storedProfileCopiesMatch(
      autosave.value?.customizationProfile,
      profile,
    );
    let exactModel = false;
    try {
      exactModel = riskModelStampMatches(autosave.value?.riskModel, targetModel);
    } catch {
      exactModel = false;
    }
    // Missing-pin recovery only adds the canonical outer dependency. Preserve
    // the already matching autosave value byte-for-byte.
    if (exactProfileCopy && exactModel) {
      return { ok: true, snapshot: next };
    }
  }
  const nextAutosave = { ...(autosave.value || {}) };
  if (profile) nextAutosave.customizationProfile = profile;
  else delete nextAutosave.customizationProfile;
  try {
    nextAutosave.riskModel = riskModelStamp(targetModel);
    next[AUTOSAVE_KEY] = JSON.stringify(nextAutosave);
  } catch (error) {
    return { ok: false, reason: 'serialization-failed', error };
  }
  return { ok: true, snapshot: next };
}

function assignedProfileRawToken(raw) {
  if (raw == null || raw === '') return '';
  if (typeof raw === 'string') return raw;
  try {
    return JSON.stringify(raw);
  } catch {
    return String(raw);
  }
}

const STABLE_CUSTOMIZATION_CONTROL_REFERENCE_KEYS = Object.freeze([
  'controlId',
  'catalogMitigationId',
  'customControlId',
  'sourceControlId',
]);
const STABLE_CUSTOMIZATION_CONTROL_REFERENCE_LIST_KEYS = Object.freeze([
  'controlIds',
  'catalogMitigationIds',
  'customControlIds',
]);
const STABLE_CUSTOMIZATION_PLANNED_LIST_KEYS = Object.freeze([
  'plannedItems',
  'plannedMitigations',
  'mitigations',
]);

function collectDirectControlReferences(value, ids) {
  // `mitigations` may contain free-text strings. They carry no stable
  // identity and therefore no profile dependency.
  if (!isRecord(value)) return { ok: true };
  for (const key of STABLE_CUSTOMIZATION_CONTROL_REFERENCE_KEYS) {
    if (!Object.hasOwn(value, key)) continue;
    if (typeof value[key] !== 'string' || !value[key].trim()) {
      return { ok: false, reason: 'invalid-control-reference-value' };
    }
    ids.add(value[key].trim());
  }
  for (const key of STABLE_CUSTOMIZATION_CONTROL_REFERENCE_LIST_KEYS) {
    if (!Object.hasOwn(value, key)) continue;
    if (!Array.isArray(value[key])) {
      return { ok: false, reason: 'invalid-control-reference-list' };
    }
    for (const candidate of value[key]) {
      if (typeof candidate !== 'string' || !candidate.trim()) {
        return { ok: false, reason: 'invalid-control-reference-value' };
      }
      ids.add(candidate.trim());
    }
  }
  return { ok: true };
}

function customizationReferenceScanWithinBudget(value) {
  const seen = new WeakSet();
  const pending = [value];
  let scannedNodes = 0;
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    scannedNodes += 1;
    if (scannedNodes > MAX_CUSTOMIZATION_REFERENCE_SCAN_NODES) return false;
    for (const child of Object.values(item)) pending.push(child);
  }
  return true;
}

/**
 * Read only the two persisted domains that can own a customization-profile
 * control dependency:
 *
 *  - a direct reference on a planned threat measure, and
 *  - a direct reference on the origin of an adopted Measures-Register item.
 *
 * Framework state also contains fields named `controlId` (for example the
 * EU-AI-Act compliance attestations). Traversing arbitrary objects by field
 * name would therefore turn valid framework evidence into a false profile
 * dependency and could make the assessment impossible to reopen.
 */
function collectPlannedControlIds(value) {
  const ids = new Set();
  // Stack-safe, fail-closed budget for pathological but valid JSON. This traversal counts nodes only; it never infers dependencies from
  // arbitrary field names.
  if (!customizationReferenceScanWithinBudget(value)) {
    return { ok: false, reason: 'scan-budget-exceeded', ids };
  }
  let scannedNodes = 0;

  const scanRecord = (record) => {
    scannedNodes += 1;
    if (scannedNodes > MAX_CUSTOMIZATION_REFERENCE_SCAN_NODES) {
      return { ok: false, reason: 'scan-budget-exceeded' };
    }
    return collectDirectControlReferences(record, ids);
  };

  const assessments =
    isRecord(value?.assessments) || Array.isArray(value?.assessments)
      ? Object.values(value.assessments)
      : [];
  if (Array.isArray(value?.modules?.threats?.evaluations)) {
    assessments.push(...value.modules.threats.evaluations);
  }
  for (const assessment of assessments) {
    if (!isRecord(assessment)) continue;
    scannedNodes += 1;
    if (scannedNodes > MAX_CUSTOMIZATION_REFERENCE_SCAN_NODES) {
      return { ok: false, reason: 'scan-budget-exceeded', ids };
    }
    for (const listKey of STABLE_CUSTOMIZATION_PLANNED_LIST_KEYS) {
      if (!Object.hasOwn(assessment, listKey)) continue;
      const plannedItems = assessment[listKey];
      if (!Array.isArray(plannedItems)) {
        return { ok: false, reason: 'invalid-planned-control-reference-list', ids };
      }
      for (const plannedItem of plannedItems) {
        const scanned = scanRecord(plannedItem);
        if (!scanned.ok) return { ...scanned, ids };
      }
    }
  }

  const measures = [];
  for (const measureModule of [value?.measures, value?.modules?.measures]) {
    if (!isRecord(measureModule) || !Object.hasOwn(measureModule, 'items')) continue;
    if (!Array.isArray(measureModule.items)) {
      return { ok: false, reason: 'invalid-measure-control-reference-list', ids };
    }
    measures.push(...measureModule.items);
  }
  for (const measure of measures) {
    if (!isRecord(measure)) continue;
    scannedNodes += 1;
    if (scannedNodes > MAX_CUSTOMIZATION_REFERENCE_SCAN_NODES) {
      return { ok: false, reason: 'scan-budget-exceeded', ids };
    }
    const origin = measure.origin;
    if (!isRecord(origin)) continue;
    // Profile controls originate from the threat-control catalogue. An origin
    // without `type` but with a stable reference counts as a profile
    // dependency (fail closed). Explicit manual, EU-AI-Act and
    // GDPR origins have independent identity domains and are ignored here.
    if (Object.hasOwn(origin, 'type') && origin.type !== 'threat') {
      if (['manual', 'euAiAct', 'gdpr'].includes(origin.type)) continue;
      return { ok: false, reason: 'invalid-measure-origin-type', ids };
    }
    const scanned = scanRecord(origin);
    if (!scanned.ok) return { ...scanned, ids };
  }
  return { ok: true, ids };
}

/**
 * Resolve assessment-local consultant-control dependencies without consulting
 * the currently pinned profile. Exact controls from the persisted/shipped
 * threat catalogue are excluded; every remaining syntactically valid identity
 * is returned so callers can compare it with the intended profile.
 *
 * Optional additional roots are restricted to the same package domains
 * (`modules.threats.evaluations[].planned*` and
 * `modules.measures.items[].origin`). This lets import/export gates validate a
 * package projection without recursively interpreting framework modules.
 *
 * @param {object} snapshot
 * @param {{ additionalRoots?: object[] }} [options]
 * @returns {{ ok: true, controlIds: string[] } | { ok: false, reason: string, controlIds: [] }}
 */
export function resolveCustomizationControlReferences(snapshot, options = {}) {
  const raw = snapshot?.[AUTOSAVE_KEY];
  try {
    const additionalRoots = options?.additionalRoots || [];
    if (!Array.isArray(additionalRoots) || additionalRoots.length > 16) {
      return { ok: false, reason: 'invalid-additional-reference-roots', controlIds: [] };
    }
    const roots = [];
    if (raw != null && raw !== '') {
      const autosave = typeof raw === 'string' ? JSON.parse(raw) : raw;
      if (!isRecord(autosave)) {
        return { ok: false, reason: 'invalid-autosave', controlIds: [] };
      }
      roots.push(autosave);
    }
    for (const root of additionalRoots) {
      if (!isRecord(root)) {
        return { ok: false, reason: 'invalid-additional-reference-root', controlIds: [] };
      }
      roots.push(root);
    }

    const referencedIds = new Set();
    for (const root of roots) {
      const scanned = collectPlannedControlIds(root);
      if (!scanned.ok) return { ok: false, reason: scanned.reason, controlIds: [] };
      for (const controlId of scanned.ids) referencedIds.add(controlId);
    }
    // Resolve shipped/project-local catalogue controls by exact identity. The
    // currently verified profile is deliberately not part of this filter: an
    // A-reference stored beside a valid B pin is precisely the inconsistent
    // state this guard must surface.
    const builtInControlIds = customizationValidationContextForSnapshot(snapshot).builtInControlIds;
    const externalControlIds = [...referencedIds].filter(
      (controlId) => !builtInControlIds.has(controlId),
    );
    if (externalControlIds.some((controlId) => !isValidCustomizationControlId(controlId))) {
      return {
        ok: false,
        reason: 'invalid-customization-control-reference',
        controlIds: [],
      };
    }
    const controlIds = externalControlIds.sort();
    return { ok: true, controlIds };
  } catch {
    return { ok: false, reason: 'invalid-autosave', controlIds: [] };
  }
}

const releasedOrigin = (origin, gone) =>
  JSON.stringify(withoutReferences(origin, gone)) !== JSON.stringify(origin);

function withoutReferences(record, gone) {
  if (!isRecord(record)) return record;
  const next = { ...record };
  for (const key of STABLE_CUSTOMIZATION_CONTROL_REFERENCE_KEYS)
    if (typeof next[key] === 'string' && gone.has(next[key].trim())) delete next[key];
  for (const key of STABLE_CUSTOMIZATION_CONTROL_REFERENCE_LIST_KEYS)
    if (Array.isArray(next[key]))
      next[key] = next[key].filter((id) => !gone.has(String(id).trim()));
  return next;
}

/**
 * Measures taken over from the assigned profile outlive it: where the target profile does not hold a
 * measure, the planned item and the register entry stay with all their content as own measures and only
 * lose the reference. Register entries cannot be deleted, so refusing the change would be final.
 */
function releaseProfileControls(snapshot, targetProfile) {
  const referenced = resolveCustomizationControlReferences(snapshot);
  if (!referenced.ok) {
    return {
      ok: false,
      reason: 'customization-reference-state-invalid',
      details: referenced.reason,
    };
  }
  const kept = new Set((targetProfile?.controls || []).map((control) => control.id));
  const gone = new Set(referenced.controlIds.filter((controlId) => !kept.has(controlId)));
  if (!gone.size) return { ok: true, snapshot };
  const autosave = parsedAutosave(snapshot);
  if (autosave.reason) return { ok: false, reason: autosave.reason };
  const next = { ...autosave.value };
  const release = (entry) => {
    if (!isRecord(entry)) return entry;
    const copy = { ...entry };
    for (const key of STABLE_CUSTOMIZATION_PLANNED_LIST_KEYS)
      if (Array.isArray(copy[key]))
        copy[key] = copy[key].map((item) => withoutReferences(item, gone));
    return copy;
  };
  if (Array.isArray(next.assessments)) next.assessments = next.assessments.map(release);
  else if (isRecord(next.assessments))
    next.assessments = Object.fromEntries(
      Object.entries(next.assessments).map(([key, entry]) => [key, release(entry)]),
    );
  if (Array.isArray(next.measures?.items))
    next.measures = {
      ...next.measures,
      items: next.measures.items.map((item) =>
        isRecord(item?.origin) && releasedOrigin(item.origin, gone)
          ? { ...item, origin: { ...withoutReferences(item.origin, gone), type: 'manual' } }
          : item,
      ),
    };
  const released = { ...snapshot, [AUTOSAVE_KEY]: JSON.stringify(next) };
  // Nothing may keep pointing at a measure that no profile describes.
  const left = resolveCustomizationControlReferences(released);
  if (!left.ok || left.controlIds.some((controlId) => gone.has(controlId)))
    return { ok: false, reason: 'customization-reference-state-invalid', details: 'not-released' };
  return { ok: true, snapshot: released };
}

function autosaveRiskModelStamp(snapshot) {
  const raw = snapshot?.[AUTOSAVE_KEY];
  if (raw == null || raw === '') {
    return { present: false, id: '', schemaVersion: '', canonicalHash: '' };
  }
  try {
    const autosave = typeof raw === 'string' ? JSON.parse(raw) : raw;
    const stamp = autosave?.riskModel;
    if (!isRecord(stamp)) {
      return { present: false, id: '', schemaVersion: '', canonicalHash: '' };
    }
    const id = typeof stamp.id === 'string' ? stamp.id.trim() : '';
    const schemaVersion = typeof stamp.schemaVersion === 'string' ? stamp.schemaVersion.trim() : '';
    const canonicalHash = typeof stamp.canonicalHash === 'string' ? stamp.canonicalHash.trim() : '';
    return {
      present: true,
      id,
      schemaVersion,
      canonicalHash,
      invalid: !id || !schemaVersion,
    };
  } catch {
    return { present: true, id: '', schemaVersion: '', canonicalHash: '', invalid: true };
  }
}

/**
 * Inspect the two independent model pins of one project: the cryptographically
 * pinned consultant profile and the autosave provenance stamp. Consumers use
 * this pure result to avoid reinterpreting scored data under another model.
 */
export function inspectProjectRiskModelState(snapshot, options = {}) {
  const hasRiskValues = snapshotHasRiskValues(snapshot);
  const hasGenericModelValues = snapshotHasGenericModelValues(snapshot);
  const stored = storedProfile(snapshot);
  const stamp = autosaveRiskModelStamp(snapshot);
  let profile = null;
  let currentProfileModel = null;
  let effectiveModel = null;
  let profileRiskModelId = null;
  if (stored.present && stored.profile) {
    try {
      const verified = verifyHeldProfile(stored.profile, snapshot);
      if (!verified.ok) throw new Error('invalid-project-profile');
      profile = verified.profile;
      currentProfileModel = riskModelForProfile(profile);
      effectiveModel = currentProfileModel;
      profileRiskModelId = currentProfileModel.id;
    } catch {
      profileRiskModelId = null;
    }
  } else if (!stored.present) {
    currentProfileModel = riskModelForProfile(null);
    effectiveModel = currentProfileModel;
    profileRiskModelId = currentProfileModel.id;
  }

  let consistent = true;
  let reason = '';
  if (stored.present && !currentProfileModel) {
    consistent = false;
    reason = 'invalid-project-profile';
  } else if (hasGenericModelValues && !stamp.present) {
    consistent = false;
    reason = 'missing-autosave-risk-model-stamp';
  } else if (stamp.invalid) {
    consistent = false;
    reason = 'invalid-autosave-risk-model-stamp';
  } else if (stamp.present && currentProfileModel) {
    try {
      effectiveModel = riskModelForProfileStamp(
        profile,
        stamp,
        options.riskModelRegistry ? { registry: options.riskModelRegistry } : {},
      );
    } catch {
      effectiveModel = null;
      consistent = false;
      if (stamp.id !== profileRiskModelId) reason = 'risk-model-id-mismatch';
      else if (stamp.schemaVersion !== currentProfileModel.schemaVersion) {
        reason = 'risk-model-schema-mismatch';
      } else {
        reason = 'risk-model-descriptor-mismatch';
      }
    }
  }

  const effectiveStamp = effectiveModel ? riskModelStamp(effectiveModel) : null;
  return {
    hasRiskValues,
    hasGenericModelValues,
    consistent,
    reason,
    profilePresent: stored.present,
    profileRiskModelId,
    stampedRiskModelId: stamp.present ? stamp.id || null : null,
    stampedSchemaVersion: stamp.schemaVersion || null,
    stampedCanonicalHash: stamp.canonicalHash || null,
    currentProfileRiskModelHash: currentProfileModel
      ? riskModelStamp(currentProfileModel).canonicalHash
      : null,
    effectiveRiskModelId:
      effectiveModel?.id || (stamp.present ? stamp.id || null : profileRiskModelId),
    effectiveRiskModelHash: effectiveStamp?.canonicalHash || null,
    riskModel: consistent ? effectiveModel : null,
  };
}

function modelChangeBlock(snapshot, targetModel) {
  const state = inspectProjectRiskModelState(snapshot);
  if (!state.hasRiskValues) return null;
  const currentRiskModelId = state.effectiveRiskModelId;
  const targetRiskModelId = targetModel?.id || null;
  if (!state.consistent) {
    return {
      ok: false,
      reason: 'risk-model-state-mismatch',
      details: state.reason,
      currentRiskModelId,
      targetRiskModelId,
    };
  }
  if (
    state.effectiveRiskModelHash &&
    targetModel &&
    state.effectiveRiskModelHash === riskModelStamp(targetModel).canonicalHash
  ) {
    return null;
  }
  return {
    ok: false,
    reason: 'risk-model-change-requires-reset',
    currentRiskModelId,
    targetRiskModelId,
  };
}

/** Whether the preset would change the risk model of an assessment whose threats already rest on one. */
export function blocksRiskModel(snapshot, presetId) {
  try {
    const model = riskModelForProfile(presetId ? { riskConfiguration: { presetId } } : null);
    return Boolean(modelChangeBlock(snapshot, model));
  } catch {
    return false;
  }
}

export function customizationValidationContextForSnapshot(snapshot, options = {}) {
  let autosave = null;
  try {
    const raw = snapshot?.[AUTOSAVE_KEY];
    autosave = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : null;
  } catch {
    autosave = null;
  }
  return customizationValidationIdentityContextForAutosave(autosave, {
    defaultRegistry: options.defaultIdentityRegistry,
  });
}

/**
 * Pin an already verified profile to exactly one project snapshot.
 * The previous snapshot is left untouched when validation, serialization or
 * the storage write fails.
 */
async function pinCustomizationProfileToProjectAtEpoch(
  projectId,
  profile,
  operationEpoch,
  options = {},
) {
  if (operationEpoch !== projectPinOperationEpochs.get(projectId)) {
    return staleProjectOperation(projectId);
  }
  if (!projectId || !getProject(projectId)) return { ok: false, reason: 'no-project' };
  if (getActiveProjectId() === projectId) {
    return { ok: false, reason: 'active-project-requires-reopen', projectId };
  }
  const currentRead = readSnapshotForMutation(projectId);
  if (!currentRead.ok) {
    return {
      ok: false,
      reason: 'invalid-project-snapshot',
      details: currentRead.reason,
      projectId,
    };
  }
  const current = currentRead.snapshot;
  const checked = await validateCustomizationProfile(profile, {
    preserveImportedAt: true,
    ...customizationValidationContextForSnapshot(current),
  });
  if (operationEpoch !== projectPinOperationEpochs.get(projectId)) {
    return staleProjectOperation(projectId);
  }
  if (!checked.ok) {
    return { ok: false, reason: 'invalid-profile', errors: checked.errors || [] };
  }

  // Fingerprinting is asynchronous. Reload after it completes so a concurrent
  // autosave is never replaced by the stale snapshot captured before await.
  if (!getProject(projectId)) return { ok: false, reason: 'no-project' };
  if (getActiveProjectId() === projectId) {
    return { ok: false, reason: 'active-project-requires-reopen', projectId };
  }
  const latestRead = readSnapshotForMutation(projectId);
  if (!latestRead.ok) {
    return {
      ok: false,
      reason: 'invalid-project-snapshot',
      details: latestRead.reason,
      projectId,
    };
  }
  const latest = latestRead.snapshot;
  if (Object.hasOwn(options, 'expectedAssignedProfileRaw')) {
    const latestAssignedProfileRaw = Object.hasOwn(
      latest || {},
      KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
    )
      ? latest[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]
      : null;
    if (
      assignedProfileRawToken(latestAssignedProfileRaw) !==
      assignedProfileRawToken(options.expectedAssignedProfileRaw)
    ) {
      return { ok: false, reason: 'assignment-state-changed', projectId };
    }
  }
  const latestValidation = verifyStoredCustomizationProfileSync(checked.profile, {
    ...customizationValidationContextForSnapshot(latest),
  });
  if (!latestValidation.ok) {
    return {
      ok: false,
      reason: 'invalid-profile',
      errors: latestValidation.errors || [],
    };
  }
  const targetProfile = latestValidation.profile;

  let targetModel;
  try {
    targetModel = riskModelForProfile(targetProfile);
  } catch (error) {
    return { ok: false, reason: 'invalid-risk-model-preset', error };
  }

  const blocked = modelChangeBlock(latest, targetModel);
  if (blocked) return blocked;
  const released = releaseProfileControls(latest, targetProfile);
  if (!released.ok) return released;

  const currentStored = storedProfile(latest);
  const currentValidation = currentStored.profile
    ? verifyHeldProfile(currentStored.profile, latest)
    : null;
  const currentProfile = currentValidation?.ok ? currentValidation.profile : null;
  const currentFingerprint = String(currentProfile?.provenance?.fingerprint || '');
  const targetFingerprint = String(targetProfile?.provenance?.fingerprint || '');
  if (
    currentProfile &&
    currentFingerprint !== targetFingerprint &&
    currentProfile.profileId === targetProfile.profileId &&
    currentProfile.profileVersion === targetProfile.profileVersion
  ) {
    return {
      ok: false,
      reason: 'profile-version-conflict',
      projectId,
      profileId: targetProfile.profileId,
      profileVersion: targetProfile.profileVersion,
      currentFingerprint,
      targetFingerprint,
    };
  }
  const synchronized = synchronizedCustomizationSnapshot(released.snapshot, targetProfile);
  if (!synchronized.ok) return synchronized;
  const next = synchronized.snapshot;
  if (JSON.stringify(next) === JSON.stringify(latest)) {
    return { ok: true, changed: false, profile: targetProfile };
  }
  const finalRead = readSnapshotForMutation(projectId);
  if (!finalRead.ok) {
    return {
      ok: false,
      reason: 'invalid-project-snapshot',
      details: finalRead.reason,
      projectId,
    };
  }
  if (finalRead.raw !== latestRead.raw) {
    return { ok: false, reason: 'project-snapshot-changed', projectId };
  }
  return afterWrite(persistSnapshotObjectAndSyncMeta(projectId, next), (written) => {
    if (!written.ok) return { ...written, reason: written.reason || 'storage-write-failed' };
    return { ok: true, changed: true, profile: targetProfile };
  });
}

export async function pinCustomizationProfileToProject(projectId, profile, options = {}) {
  if (!projectId || !getProject(projectId)) return { ok: false, reason: 'no-project' };
  if (getActiveProjectId() === projectId) {
    return { ok: false, reason: 'active-project-requires-reopen', projectId };
  }
  const operationEpoch = nextProjectPinOperationEpoch(projectId);
  return pinCustomizationProfileToProjectAtEpoch(projectId, profile, operationEpoch, options);
}

/**
 * Remove the complete selected-project assignment. The canonical outer pin and
 * its derived autosave copy change in one project-snapshot replacement.
 */
export function clearCustomizationProfileFromProject(projectId, options = {}) {
  if (!projectId || !getProject(projectId)) return { ok: false, reason: 'no-project' };
  if (getActiveProjectId() === projectId) {
    return { ok: false, reason: 'active-project-requires-reopen', projectId };
  }
  nextProjectPinOperationEpoch(projectId);
  const currentRead = readSnapshotForMutation(projectId);
  if (!currentRead.ok) {
    return {
      ok: false,
      reason: 'invalid-project-snapshot',
      details: currentRead.reason,
      projectId,
    };
  }
  const current = currentRead.snapshot;
  if (Object.hasOwn(options, 'expectedAssignedProfileRaw')) {
    const currentAssignedProfileRaw = Object.hasOwn(current, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE)
      ? current[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]
      : null;
    if (
      assignedProfileRawToken(currentAssignedProfileRaw) !==
      assignedProfileRawToken(options.expectedAssignedProfileRaw)
    ) {
      return { ok: false, reason: 'assignment-state-changed', projectId };
    }
  }
  const hasPin = Object.hasOwn(current || {}, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE);
  let hasEmbedded = false;
  if (!hasPin) {
    const autosave = parsedAutosave(current);
    if (autosave.reason) return { ok: false, reason: autosave.reason, projectId };
    hasEmbedded = Boolean(
      autosave.present && Object.hasOwn(autosave.value, 'customizationProfile'),
    );
  }
  if (!hasPin && !hasEmbedded) {
    return { ok: true, changed: false };
  }
  const blocked = modelChangeBlock(current, riskModelForProfile(null));
  if (blocked) return blocked;
  const released = releaseProfileControls(current, null);
  if (!released.ok) return released;
  const synchronized = synchronizedCustomizationSnapshot(released.snapshot, null);
  if (!synchronized.ok) return { ...synchronized, projectId };
  const next = synchronized.snapshot;
  const finalRead = readSnapshotForMutation(projectId);
  if (!finalRead.ok) {
    return {
      ok: false,
      reason: 'invalid-project-snapshot',
      details: finalRead.reason,
      projectId,
    };
  }
  if (finalRead.raw !== currentRead.raw) {
    return { ok: false, reason: 'project-snapshot-changed', projectId };
  }
  return afterWrite(persistSnapshotObjectAndSyncMeta(projectId, next), (written) => {
    if (!written.ok) return { ...written, reason: written.reason || 'storage-write-failed' };
    return { ok: true, changed: true };
  });
}

/** Strict, non-mutating project-level wrapper for portfolio health/UX. */
export function inspectProjectCustomizationState(projectId) {
  if (!projectId || !getProject(projectId)) {
    return {
      ok: false,
      state: 'invalid',
      openable: false,
      reason: 'no-project',
      projectId,
    };
  }
  const read = readSnapshotForMutation(projectId);
  if (!read.ok) {
    return {
      ok: false,
      state: 'invalid',
      openable: false,
      reason: 'invalid-project-snapshot',
      details: read.reason,
      projectId,
    };
  }
  return {
    ...inspectProjectCustomizationSnapshot(read.snapshot),
    projectId,
    snapshotRaw: read.raw,
  };
}

/**
 * Resolve one classified project state. Ambiguous choices require explicit
 * confirmation; safe automatic repair actions are marked by the inspector.
 */
export function repairProjectCustomizationState(projectId, options = {}) {
  if (!projectId || !getProject(projectId)) return { ok: false, reason: 'no-project', projectId };
  if (getActiveProjectId() === projectId) {
    return { ok: false, reason: 'active-project-requires-reopen', projectId };
  }
  const strategy = String(options.strategy || '');
  if (!['pin-embedded', 'use-pin', 'clear'].includes(strategy)) {
    return { ok: false, reason: 'unsupported-customization-repair-strategy', projectId };
  }
  const read = readSnapshotForMutation(projectId);
  if (!read.ok) {
    return {
      ok: false,
      reason: 'invalid-project-snapshot',
      details: read.reason,
      projectId,
    };
  }
  if (Object.hasOwn(options, 'expectedSnapshotRaw') && options.expectedSnapshotRaw !== read.raw) {
    return { ok: false, reason: 'project-snapshot-changed', projectId };
  }
  const inspection = inspectProjectCustomizationSnapshot(read.snapshot);
  const isAutomatic = inspection.autoRepairAction === strategy;

  let targetProfile = null;
  if (strategy === 'pin-embedded') {
    if (!inspection.embedded?.valid || !inspection.embedded.profile) {
      return { ok: false, reason: 'invalid-embedded-customization-profile', projectId };
    }
    targetProfile = inspection.embedded.profile;
  } else if (strategy === 'use-pin') {
    if (!inspection.pin?.valid || !inspection.pin.profile) {
      return { ok: false, reason: 'invalid-customization-profile-dependency', projectId };
    }
    targetProfile = inspection.pin.profile;
  }

  const resolution = targetProfile
    ? profileResolutionAction(read.snapshot, strategy, targetProfile)
    : clearResolutionAction(read.snapshot);
  if (!resolution.allowed) {
    return {
      ok: false,
      reason: resolution.reason || 'customization-profile-dependency-mismatch',
      projectId,
      resolution,
      state: inspection,
    };
  }
  if (!isAutomatic && options.confirmed !== true) {
    return {
      ok: false,
      reason: 'customization-repair-requires-confirmation',
      projectId,
      resolution,
      state: inspection,
    };
  }

  const synchronized = synchronizedCustomizationSnapshot(read.snapshot, targetProfile, {
    preserveCompatibleRiskModel: true,
  });
  if (!synchronized.ok) return { ...synchronized, projectId };
  if (JSON.stringify(synchronized.snapshot) === JSON.stringify(read.snapshot)) {
    return {
      ok: true,
      changed: false,
      projectId,
      state: inspectProjectCustomizationSnapshot(read.snapshot),
    };
  }
  const finalRead = readSnapshotForMutation(projectId);
  if (!finalRead.ok) {
    return {
      ok: false,
      reason: 'invalid-project-snapshot',
      details: finalRead.reason,
      projectId,
    };
  }
  if (finalRead.raw !== read.raw) {
    return { ok: false, reason: 'project-snapshot-changed', projectId };
  }
  return afterWrite(
    persistSnapshotObjectAndSyncMeta(projectId, synchronized.snapshot),
    (written) => {
      if (!written.ok) {
        return {
          ...written,
          ok: false,
          reason: written.reason || 'storage-write-failed',
          projectId,
        };
      }
      return {
        ok: true,
        changed: true,
        projectId,
        strategy,
        state: inspectProjectCustomizationSnapshot(synchronized.snapshot),
      };
    },
  );
}

/**
 * Seed a newly created assessment from the current global profile. Existing
 * projects use the explicit function above and are never changed by this path.
 */
export async function seedProjectWithActiveCustomization(projectId) {
  if (!projectId || !getProject(projectId)) return { ok: false, reason: 'no-project' };
  const operationEpoch = nextProjectPinOperationEpoch(projectId);
  const exported = await exportCustomizationProfile({ scope: 'portfolio' });
  if (operationEpoch !== projectPinOperationEpochs.get(projectId)) {
    return staleProjectOperation(projectId);
  }
  if (!exported.ok) {
    if (exported.reason === 'not-configured')
      return { ok: true, changed: false, reason: 'not-configured' };
    return exported;
  }
  return pinCustomizationProfileToProjectAtEpoch(projectId, exported.profile, operationEpoch);
}

/**
 * Capture the portfolio template once and merge it into a not-yet-persisted
 * creation snapshot. No storage mutation happens here. A broken configured
 * profile is a hard failure; only the explicit `not-configured` state creates
 * a standard assessment.
 */
export async function prepareSnapshotWithActiveCustomization(snapshot = {}) {
  const source = { ...(snapshot || {}) };
  const exported = await exportCustomizationProfile({ scope: 'portfolio' });
  if (!exported.ok) {
    if (exported.reason === 'not-configured') {
      return {
        ok: true,
        changed: false,
        reason: 'not-configured',
        snapshot: source,
        profile: null,
      };
    }
    return { ...exported, ok: false, snapshot: null };
  }

  const verified = verifyStoredCustomizationProfileSync(exported.profile, {
    ...customizationValidationContextForSnapshot(source),
  });
  if (!verified.ok) {
    return {
      ok: false,
      reason: 'invalid-profile',
      errors: verified.errors || [],
      snapshot: null,
    };
  }
  const synchronized = synchronizedCustomizationSnapshot(source, verified.profile);
  if (!synchronized.ok) return { ...synchronized, ok: false, snapshot: null };
  const inspection = inspectProjectCustomizationSnapshot(synchronized.snapshot);
  if (!inspection.openable) {
    return {
      ok: false,
      reason: inspection.reason || 'customization-profile-dependency-mismatch',
      state: inspection,
      snapshot: null,
    };
  }
  return {
    ok: true,
    changed: true,
    snapshot: synchronized.snapshot,
    profile: verified.profile,
    identity: profileIdentity(verified.profile),
  };
}

/** Prepare profile + risk-model ownership before the registry commit point. */
export async function createProjectWithActiveCustomization(
  partial = {},
  snapshot = {},
  options = {},
) {
  const prepared = await prepareSnapshotWithActiveCustomization(snapshot);
  if (!prepared.ok) return prepared;
  let created = createProjectWithSnapshot(partial, prepared.snapshot, options);
  if (typeof created?.then === 'function') created = await created;
  return created.ok
    ? {
        ...created,
        customization: {
          configured: Boolean(prepared.profile),
          identity: prepared.identity || null,
        },
      }
    : created;
}
