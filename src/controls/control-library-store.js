/**
 * @file src/controls/control-library-store.js
 * @module controls/control-library-store
 *
 * Local binding of the control library and the
 * threat ↔ control ↔ obligation ↔ evidence graph.
 *
 * ADDITIVE, LAZY VIEW. The default library and the default graph are derived
 * deterministically from the ACTIVE catalogue (@riskfant/domain-core/controls,
 * fed by buildMitigationControls/buildMappingRationales); there is NO second
 * source of truth for the default content. Only the curated overlay (user
 * edits to controls + mappingRationale overrides) is persisted in the
 * portfolio namespace (KEY_CONTROL_LIBRARY_OVERLAY), under the same isolation
 * contract as systems-store.js. An explicitly pinned profile is also stored in
 * an assessment key, so it travels with project snapshots and exports and
 * later global imports do not change the project.
 *
 * ISOLATION CONTRACT:
 *   1. This module reads/writes the portfolio overlay key and the dedicated
 *      assessment pin; default catalogue data is never persisted or mutated.
 *   2. It imports only the isomorphic core and the data tables (which stay
 *      in src/data).
 *   3. The core is loaded LAZILY (dynamic import), so the feature is pulled
 *      only into the chunks that actually use it (tree shaking/DCE).
 */

import { KEY_CONTROL_LIBRARY_OVERLAY } from '../portfolio/constants.js';
import { getActiveProjectId } from '../portfolio/projects-store.js';
import { KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../contracts.js';
import {
  currentPortfolioTransaction,
  readPortfolioCell,
  transactPortfolioCells,
} from '../portfolio/portfolio-repository-store.js';
import { captureWorkingCell, commitWorkingDocument } from '../core/persistence/assessment-store.js';

// The overlay lives in the repository document `__control-library__` (mirror
// read, buffered commit with CAS on the document revision) and the project pin
// in the active project's working document.
import { DEFAULT_CUSTOMIZATION_VALIDATION_IDENTITY_REGISTRY } from './customization-validation-identities.js';
import {
  GUIDANCE_OVERRIDE_IDS,
  readCustomizationProfileFile,
  validateCustomizationProfile,
  verifyStoredCustomizationProfileSync,
} from './customization-profile.js';
export {
  CUSTOMIZATION_PROFILE_LIMITS,
  CUSTOMIZATION_PROFILE_SCHEMA_VERSION,
  GUIDANCE_OVERRIDE_IDS,
} from './customization-profile.js';
export { KEY_ASSESSMENT_CUSTOMIZATION_PROFILE };
// Side-effect import: the threats audit bridge installs the threat-audit data
// tables (MAPPING_FRAMEWORKS, PHASES, content-sources, mitigation-info, review
// overlay) into the core, which the controls derivation reads. Mirrors how the
// SPA already installs the shipped catalogue + audit data at load.
import '../data/threats/audit-model.js';
import { OBLIGATIONS_CATALOG } from '../data/eu-ai-act/obligations.js';
import { ARTICLE_DB } from '../data/dsgvo/articles.js';
import { MUSS_LISTE } from '../data/dsgvo/muss-liste.js';

let _coreP = null;
let _obligationDataInstalled = false;
let _portfolioProfileOperationEpoch = 0;
let _assessmentPinOperationEpoch = 0;

function nextPortfolioProfileOperationEpoch() {
  _portfolioProfileOperationEpoch += 1;
  return _portfolioProfileOperationEpoch;
}

function staleOperation(source, extra = {}) {
  return {
    ok: false,
    source,
    reason: 'stale-operation',
    errors: [],
    warnings: [],
    ...extra,
  };
}

async function withOverlayMutationLock(operation) {
  // CAS on the overlay document's revision: a concurrent writer makes the
  // commit fail instead of overwriting.
  return transactPortfolioCells(() => operation());
}

const OVERLAY_CUSTOMIZATION_FIELD = 'customizationProfile';

/**
 * Lazily load the controls context of the isomorphic core and install the
 * obligation source tables once (EU-AI-Act + DSGVO), so the graph builder can
 * normalise them. Idempotent.
 * @returns {Promise<typeof import('@riskfant/domain-core/controls')>}
 */
async function core() {
  if (!_coreP) {
    _coreP = import('@riskfant/domain-core/controls');
  }
  const mod = await _coreP;
  if (!_obligationDataInstalled) {
    mod.installControlObligationData({
      OBLIGATIONS_CATALOG,
      ARTICLE_DB,
      MUSS_LISTE,
    });
    _obligationDataInstalled = true;
  }
  return mod;
}

// ── Overlay persistence (curated edits only; defensive against quota/JSON) ────

function emptyOverlay() {
  return { rationaleOverrides: [] };
}

/**
 * Read the portfolio overlay without normalising damaged bytes away.  A
 * malformed overlay must never be turned into an empty object on a subsequent
 * write: that would silently destroy both the profile and unrelated curator
 * overrides before the user has had a chance to recover the original data.
 */
function readOverlayStorage() {
  const raw = readPortfolioCell(KEY_CONTROL_LIBRARY_OVERLAY);
  if (raw == null || raw === '') {
    return { ok: true, present: false, raw: raw ?? '', overlay: emptyOverlay() };
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {
        ok: false,
        present: true,
        raw,
        reason: 'invalid-overlay-storage',
        error: new TypeError('The control-library overlay must be a JSON object.'),
      };
    }
    return { ok: true, present: true, raw, overlay: parsed };
  } catch (error) {
    return {
      ok: false,
      present: true,
      raw,
      reason: 'invalid-overlay-storage',
      error,
    };
  }
}

function readOverlay() {
  const state = readOverlayStorage();
  if (state.ok) return state.overlay;
  console.warn('[controls] readOverlay failed:', state.error);
  return emptyOverlay();
}

function readOverlayForMutation() {
  const state = readOverlayStorage();
  if (state.ok) return state;
  return {
    ok: false,
    reason: state.reason,
    error: state.error,
    recoveryAvailable: Boolean(state.present),
  };
}

function readPortfolioProfileMutationToken() {
  const state = readOverlayStorage();
  if (!state.ok) {
    return { ok: false, reason: state.reason, raw: state.raw };
  }
  const profile = state.overlay?.[OVERLAY_CUSTOMIZATION_FIELD];
  return {
    ok: true,
    present: profile != null,
    profileJson: profile == null ? '' : JSON.stringify(profile),
  };
}

function samePortfolioProfileMutationToken(left, right) {
  return (
    left?.ok === right?.ok &&
    left?.reason === right?.reason &&
    left?.raw === right?.raw &&
    left?.present === right?.present &&
    left?.profileJson === right?.profileJson
  );
}

function writeOverlay(overlay) {
  const tx = currentPortfolioTransaction();
  if (!tx) return { ok: false, reason: 'portfolio-transaction-required' };
  try {
    tx.write(KEY_CONTROL_LIBRARY_OVERLAY, JSON.stringify(overlay));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err };
  }
}

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function readPinnedProfileRaw() {
  const cell = captureWorkingCell(KEY_ASSESSMENT_CUSTOMIZATION_PROFILE);
  if (!cell.ok) return { present: true, value: null, error: new Error(cell.reason) };
  if (cell.raw == null || cell.raw === '') return { present: false, value: null };
  try {
    return { present: true, value: JSON.parse(cell.raw) };
  } catch (error) {
    return { present: true, value: null, error };
  }
}

function readGlobalProfileRaw() {
  const state = readOverlayStorage();
  if (!state.ok) {
    return {
      present: true,
      value: null,
      error: state.error,
      storageReason: state.reason,
      recoveryAvailable: state.present === true,
    };
  }
  const value = state.overlay?.[OVERLAY_CUSTOMIZATION_FIELD];
  return value == null ? { present: false, value: null } : { present: true, value };
}

/**
 * Checks of a profile that is already stored. The portfolio profile is a template for every assessment:
 * it is read against the shipped catalogue, not against the one of the assessment that is open.
 */
function storedProfileOptions(source, options) {
  return {
    ...(source === 'portfolio-profile'
      ? DEFAULT_CUSTOMIZATION_VALIDATION_IDENTITY_REGISTRY.context()
      : {}),
    ...options,
    allowUnknownThreats: true,
  };
}

function validateRawProfileSync(raw, source, options = {}) {
  if (!raw.present) return { ok: false, source, reason: 'not-configured' };
  if (raw.error || !raw.value) {
    return {
      ok: false,
      source,
      reason: raw.storageReason || 'invalid-stored-profile',
      error: raw.error,
      present: true,
      recoveryAvailable: raw.recoveryAvailable === true,
    };
  }
  const result = verifyStoredCustomizationProfileSync(
    raw.value,
    storedProfileOptions(source, options),
  );
  if (!result.ok) {
    return {
      ok: false,
      source,
      reason: 'invalid-stored-profile',
      errors: result.errors,
      present: true,
      recoveryAvailable: source === 'portfolio-profile',
    };
  }
  return { ok: true, source, profile: result.profile };
}

/**
 * Synchronous effective-profile read for Step 2. A present-but-invalid project
 * pin blocks global fallback: silently switching an existing project to a new
 * global profile would break assessment reproducibility.
 */
export function getEffectiveCustomizationProfileSync(options = {}) {
  const pinned = readPinnedProfileRaw();
  if (pinned.present) return validateRawProfileSync(pinned, 'project-pin', options);
  const activeProjectId = getActiveProjectId();
  if (activeProjectId) {
    return {
      ok: false,
      source: 'project-pin',
      reason: 'not-configured',
      projectId: activeProjectId,
    };
  }
  return validateRawProfileSync(readGlobalProfileRaw(), 'portfolio-profile', options);
}

/** Metadata-only status suitable for portfolio/runtime indicators. */
export function getCustomizationProfileStatus({ scope = 'effective', ...validationOptions } = {}) {
  const result =
    scope === 'portfolio'
      ? validateRawProfileSync(readGlobalProfileRaw(), 'portfolio-profile', validationOptions)
      : getEffectiveCustomizationProfileSync(validationOptions);
  if (!result.ok) return result;
  const profile = result.profile;
  return {
    ok: true,
    source: result.source,
    schemaVersion: profile.schemaVersion,
    profileId: profile.profileId,
    profileVersion: profile.profileVersion,
    displayName: clone(profile.displayName),
    publisher: clone(profile.publisher),
    controlCount: profile.controls.length,
    guidanceOverrideCount: Object.keys(profile.guidanceOverrides || {}).length,
    structuredGuidanceCount: Object.values(profile.guidanceOverrides || {}).filter(
      (entry) => entry && typeof entry === 'object' && entry.description,
    ).length,
    riskModelPresetId: profile.riskConfiguration?.presetId || '',
    importedAt: profile.provenance.importedAt,
    fingerprint: profile.provenance.fingerprint,
  };
}

function localizedText(value, language = 'de') {
  if (!value || typeof value !== 'object') return '';
  const locale = language === 'en' ? 'en' : 'de';
  const fallback = locale === 'en' ? 'de' : 'en';
  return typeof value[locale] === 'string'
    ? value[locale]
    : typeof value[fallback] === 'string'
      ? value[fallback]
      : '';
}

/**
 * Return one normalized, localized guidance document. Version-1 values
 * (`{de,en}`) become a description-only document; v2 may additionally carry
 * examples and assessment rules. Imported text stays plain and detached.
 */
export function getGuidanceContent(helpId, language = 'de') {
  if (!GUIDANCE_OVERRIDE_IDS.includes(helpId)) return null;
  const result = getEffectiveCustomizationProfileSync();
  if (!result.ok) return null;
  const entry = result.profile.guidanceOverrides?.[helpId];
  if (!entry || typeof entry !== 'object') return null;

  if (typeof entry.de === 'string' || typeof entry.en === 'string') {
    const description = localizedText(entry, language);
    return description
      ? {
          description,
          examples: [],
          assessmentRules: [],
          external: true,
          trustStatus: 'external-unreviewed',
        }
      : null;
  }

  const description = localizedText(entry.description, language);
  if (!description) return null;
  const localizeList = (items) =>
    (Array.isArray(items) ? items : [])
      .map((item) => localizedText(item, language))
      .filter(Boolean);
  return {
    description,
    examples: localizeList(entry.examples),
    assessmentRules: localizeList(entry.assessmentRules),
    external: true,
    trustStatus: 'external-unreviewed',
  };
}

/** Synchronous, pure read of additive custom controls linked to one threat. */
export function listCustomControlsForThreat(threatId) {
  const normalizedThreatId = typeof threatId === 'string' ? threatId : '';
  const result = getEffectiveCustomizationProfileSync();
  if (!result.ok || !normalizedThreatId) return [];
  return result.profile.controls
    .filter((control) => control.sourceThreatIds.includes(normalizedThreatId))
    .map(clone);
}

/** Synchronous custom-only lookup; never resolves or shadows a built-in. */
export function getCustomControl(id) {
  const normalizedId = typeof id === 'string' ? id : '';
  const result = getEffectiveCustomizationProfileSync();
  if (!result.ok || !normalizedId) return null;
  const control = result.profile.controls.find((item) => item.id === normalizedId);
  return control ? clone(control) : null;
}

/** Return one allowlisted DE/EN guidance override, or null. */
export function getGuidanceOverride(helpId, language = 'de') {
  return getGuidanceContent(helpId, language)?.description || null;
}

/** Resolve an override against a caller-owned bundled default. */
export function resolveGuidanceText(helpId, language = 'de', defaultText = '') {
  return getGuidanceOverride(helpId, language) ?? String(defaultText ?? '');
}

async function verifyRawProfile(raw, source, options = {}) {
  const structural = validateRawProfileSync(raw, source, options);
  if (!structural.ok) return structural;
  const verified = await validateCustomizationProfile(structural.profile, {
    ...storedProfileOptions(source, options),
    preserveImportedAt: true,
  });
  if (!verified.ok) {
    return { ok: false, source, reason: 'invalid-stored-profile', errors: verified.errors };
  }
  return { ok: true, source, profile: verified.profile, preview: verified.preview };
}

/** Validate-only import preview; performs no storage writes. */
export async function validateCustomizationProfileImport(input, options = {}) {
  return validateCustomizationProfile(input, options);
}

/** Alias using the product-facing "custom control catalog" terminology. */
export const validateCustomControlCatalog = validateCustomizationProfileImport;

/**
 * Atomically replace the global portfolio profile after complete validation.
 * The overlay commit is the only mutation; a failed commit preserves the
 * previous overlay. Existing project pins are not touched.
 */
async function replaceActiveCustomizationProfileAtEpoch(
  input,
  options,
  operationEpoch,
  expectedProfileState,
) {
  const validated = await validateCustomizationProfileImport(input, options);
  if (operationEpoch !== _portfolioProfileOperationEpoch) {
    return staleOperation('portfolio-profile');
  }
  if (!validated.ok) return validated;
  return withOverlayMutationLock(
    () => {
      if (operationEpoch !== _portfolioProfileOperationEpoch) {
        return staleOperation('portfolio-profile');
      }
      if (
        !samePortfolioProfileMutationToken(
          expectedProfileState,
          readPortfolioProfileMutationToken(),
        )
      ) {
        return {
          ok: false,
          source: 'portfolio-profile',
          reason: 'portfolio-profile-changed',
          errors: [],
          warnings: validated.warnings,
          preview: validated.preview,
        };
      }
      const overlayState = readOverlayForMutation();
      if (!overlayState.ok) {
        return {
          ...overlayState,
          source: 'portfolio-profile',
          errors: [],
          warnings: validated.warnings,
          preview: validated.preview,
        };
      }
      const overlay = overlayState.overlay;
      const written = writeOverlay({
        ...overlay,
        [OVERLAY_CUSTOMIZATION_FIELD]: validated.profile,
      });
      if (!written.ok) {
        return {
          ok: false,
          reason: 'storage-write-failed',
          error: written.error,
          errors: [],
          warnings: validated.warnings,
          preview: validated.preview,
        };
      }
      return validated;
    },
  );
}

export async function replaceActiveCustomizationProfile(input, options = {}) {
  const operationEpoch = nextPortfolioProfileOperationEpoch();
  const expectedProfileState = readPortfolioProfileMutationToken();
  return replaceActiveCustomizationProfileAtEpoch(
    input,
    options,
    operationEpoch,
    expectedProfileState,
  );
}

export const importCustomControlCatalog = replaceActiveCustomizationProfile;

/** File/Blob convenience importer with an early 2 MiB rejection. */
export async function replaceActiveCustomizationProfileFromFile(file, options = {}) {
  const operationEpoch = nextPortfolioProfileOperationEpoch();
  const expectedProfileState = readPortfolioProfileMutationToken();
  const read = await readCustomizationProfileFile(file);
  if (operationEpoch !== _portfolioProfileOperationEpoch) {
    return staleOperation('portfolio-profile');
  }
  if (!read.ok) return read;
  return replaceActiveCustomizationProfileAtEpoch(
    read.text,
    options,
    operationEpoch,
    expectedProfileState,
  );
}

export const importCustomControlCatalogFromFile = replaceActiveCustomizationProfileFromFile;

/** Clear only the global profile. Pinned projects remain reproducible. */
export async function clearActiveCustomizationProfile({ expectedOverlayRaw } = {}) {
  const operationEpoch = nextPortfolioProfileOperationEpoch();
  if (typeof expectedOverlayRaw !== 'string') {
    return { ok: false, reason: 'expected-overlay-state-required' };
  }
  return withOverlayMutationLock(
    () => {
      if (operationEpoch !== _portfolioProfileOperationEpoch) {
        return staleOperation('portfolio-profile');
      }
      const currentState = readOverlayStorage();
      if (!currentState.ok) {
        return {
          ok: false,
          reason: currentState.reason,
          recoveryAvailable: currentState.present === true,
        };
      }
      if (currentState.raw !== expectedOverlayRaw) {
        return { ok: false, reason: 'overlay-storage-changed' };
      }
      const overlayState = readOverlayForMutation();
      if (!overlayState.ok) return overlayState;
      const overlay = overlayState.overlay;
      const next = { ...overlay };
      delete next[OVERLAY_CUSTOMIZATION_FIELD];
      return writeOverlay(next);
    },
  );
}

export const clearCustomControlCatalog = clearActiveCustomizationProfile;

const CUSTOMIZATION_RECOVERY_SCHEMA = 'riskfant.portfolio-profile-recovery.v1';
const CUSTOMIZATION_RECOVERY_ENCODING = 'utf-16-code-units-hex';

function encodeCustomizationRecovery(raw) {
  const encodedCodeUnits = new Array(raw.length);
  for (let index = 0; index < raw.length; index += 1) {
    encodedCodeUnits[index] = raw.charCodeAt(index).toString(16).padStart(4, '0');
  }
  const rawCodeUnitsHex = encodedCodeUnits.join('');
  return JSON.stringify(
    {
      schemaVersion: CUSTOMIZATION_RECOVERY_SCHEMA,
      storageKey: KEY_CONTROL_LIBRARY_OVERLAY,
      encoding: CUSTOMIZATION_RECOVERY_ENCODING,
      codeUnitLength: raw.length,
      rawCodeUnitsHex,
    },
    null,
    2,
  );
}

/** Decode and validate a recovery envelope without writing to storage. */
export function decodeCustomizationProfileRecovery(input) {
  let envelope;
  try {
    envelope = typeof input === 'string' ? JSON.parse(input) : input;
  } catch (error) {
    return { ok: false, reason: 'invalid-recovery-json', error };
  }
  if (
    !envelope ||
    typeof envelope !== 'object' ||
    Array.isArray(envelope) ||
    envelope.schemaVersion !== CUSTOMIZATION_RECOVERY_SCHEMA ||
    envelope.storageKey !== KEY_CONTROL_LIBRARY_OVERLAY ||
    envelope.encoding !== CUSTOMIZATION_RECOVERY_ENCODING ||
    !Number.isSafeInteger(envelope.codeUnitLength) ||
    envelope.codeUnitLength < 0 ||
    envelope.codeUnitLength > 16 * 1024 * 1024 ||
    typeof envelope.rawCodeUnitsHex !== 'string' ||
    envelope.rawCodeUnitsHex.length !== envelope.codeUnitLength * 4 ||
    !/^[0-9a-f]*$/u.test(envelope.rawCodeUnitsHex)
  ) {
    return { ok: false, reason: 'invalid-recovery-envelope' };
  }
  const chunks = [];
  for (let offset = 0; offset < envelope.rawCodeUnitsHex.length; offset += 4 * 4096) {
    const codes = [];
    const end = Math.min(offset + 4 * 4096, envelope.rawCodeUnitsHex.length);
    for (let index = offset; index < end; index += 4) {
      codes.push(Number.parseInt(envelope.rawCodeUnitsHex.slice(index, index + 4), 16));
    }
    chunks.push(String.fromCharCode(...codes));
  }
  return { ok: true, raw: chunks.join('') };
}

/**
 * Preserve the exact stored overlay bytes for manual recovery.  This deliberately
 * exports the complete overlay rather than attempting to parse or normalise a
 * damaged profile.  It is therefore suitable as a support attachment and as a
 * last-resort backup before an explicit reset.
 */
export function exportCustomizationProfileRecovery() {
  const state = readOverlayStorage();
  if (!state.present) {
    return { ok: false, source: 'portfolio-profile', reason: 'not-configured' };
  }
  return {
    ok: true,
    source: 'portfolio-profile',
    raw: state.raw,
    json: encodeCustomizationRecovery(state.raw),
    storageValid: state.ok,
  };
}

/**
 * Explicit last-resort reset for a syntactically damaged overlay.  The caller
 * must bind the action to the exact bytes it presented to the user; if another
 * tab or operation changed the value meanwhile, nothing is removed.
 */
export async function resetCorruptedCustomizationProfileStorage({ expectedRaw } = {}) {
  const operationEpoch = nextPortfolioProfileOperationEpoch();
  return withOverlayMutationLock(
    () => {
      if (operationEpoch !== _portfolioProfileOperationEpoch) {
        return staleOperation('portfolio-profile');
      }
      const state = readOverlayStorage();
      if (state.ok) {
        return { ok: false, reason: 'overlay-storage-is-valid' };
      }
      if (state.reason !== 'invalid-overlay-storage' || !state.present) {
        return { ok: false, reason: 'overlay-storage-not-recoverable' };
      }
      if (typeof expectedRaw !== 'string' || state.raw !== expectedRaw) {
        return { ok: false, reason: 'overlay-storage-changed' };
      }
      const tx = currentPortfolioTransaction();
      if (!tx) return { ok: false, reason: 'portfolio-transaction-required' };
      tx.write(KEY_CONTROL_LIBRARY_OVERLAY, null);
      return { ok: true };
    },
  );
}

/**
 * Single-assessment helper: copy the verified global profile into the
 * live assessment key only when no portfolio project is active. Portfolio
 * callers must use pinCustomizationProfileToProject(), whose model/reference
 * guards and snapshot write cannot be bypassed by this compatibility API.
 */
export async function pinActiveCustomizationProfile() {
  const operationEpoch = ++_assessmentPinOperationEpoch;
  const activeProjectId = getActiveProjectId();
  if (activeProjectId) {
    return {
      ok: false,
      source: 'project-pin',
      reason: 'guarded-project-assignment-required',
      projectId: activeProjectId,
    };
  }
  const portfolioProfileEpoch = _portfolioProfileOperationEpoch;
  const verified = await verifyRawProfile(readGlobalProfileRaw(), 'portfolio-profile');
  if (
    operationEpoch !== _assessmentPinOperationEpoch ||
    portfolioProfileEpoch !== _portfolioProfileOperationEpoch
  ) {
    return staleOperation('project-pin');
  }
  const latestActiveProjectId = getActiveProjectId();
  if (latestActiveProjectId) {
    return {
      ok: false,
      source: 'project-pin',
      reason: 'guarded-project-assignment-required',
      projectId: latestActiveProjectId,
    };
  }
  if (!verified.ok) return verified;
  const committed = await commitWorkingDocument([
    { key: KEY_ASSESSMENT_CUSTOMIZATION_PROFILE, value: JSON.stringify(verified.profile) },
  ]);
  return committed.ok
    ? {
        ok: true,
        source: 'project-pin',
        profile: clone(verified.profile),
        preview: verified.preview,
      }
    : { ok: false, source: 'project-pin', reason: committed.reason || 'storage-write-failed' };
}

/**
 * Single-assessment counterpart to pinActiveCustomizationProfile(). Portfolio projects
 * must remove their snapshot pin through clearCustomizationProfileFromProject().
 */
export function clearPinnedCustomizationProfile() {
  _assessmentPinOperationEpoch += 1;
  const activeProjectId = getActiveProjectId();
  if (activeProjectId) {
    return {
      ok: false,
      reason: 'guarded-project-assignment-required',
      projectId: activeProjectId,
    };
  }
  return commitWorkingDocument([{ key: KEY_ASSESSMENT_CUSTOMIZATION_PROFILE, value: null }]).then(
    (committed) =>
      committed.ok ? { ok: true } : { ok: false, reason: committed.reason || 'storage-write-failed' },
  );
}

/**
 * Export one cryptographically verified profile. Returns both a detached object
 * and deterministic pretty JSON for download adapters.
 */
export async function exportCustomizationProfile(options = {}) {
  const { scope = 'effective', pretty = true, ...validationOptions } = options;
  let raw;
  let source;
  if (scope === 'project') {
    raw = readPinnedProfileRaw();
    source = 'project-pin';
  } else if (scope === 'portfolio') {
    raw = readGlobalProfileRaw();
    source = 'portfolio-profile';
  } else {
    const pinned = readPinnedProfileRaw();
    if (pinned.present) {
      raw = pinned;
      source = 'project-pin';
    } else if (getActiveProjectId()) {
      return {
        ok: false,
        source: 'project-pin',
        reason: 'not-configured',
        projectId: getActiveProjectId(),
      };
    } else {
      raw = readGlobalProfileRaw();
      source = 'portfolio-profile';
    }
  }
  const verified = await verifyRawProfile(raw, source, validationOptions);
  if (!verified.ok) return verified;
  const profile = clone(verified.profile);
  return {
    ok: true,
    source,
    profile,
    json: JSON.stringify(profile, null, pretty ? 2 : 0),
    preview: verified.preview,
  };
}

export const exportCustomControlCatalog = exportCustomizationProfile;

// ── Public view surface ───────────────────────────────────────────────────────

/**
 * The effective additive library: freshly derived built-ins followed by custom
 * controls from the project pin (preferred) or global profile. A malformed or
 * colliding custom profile fails closed; built-ins remain available unchanged.
 * @param {{ translate?: (key: string) => string }} [options]
 * @returns {Promise<object[]>}
 */
export async function getControlLibrary(options = {}) {
  const mod = await core();
  const builtIns = mod.buildControlLibrary(undefined, { translate: options.translate });
  const result = getEffectiveCustomizationProfileSync();
  if (!result.ok) return builtIns;
  const builtInIds = new Set(builtIns.map((control) => control.id));
  if (result.profile.controls.some((control) => builtInIds.has(control.id))) {
    console.warn('[controls] custom profile rejected because it collides with a built-in control');
    return builtIns;
  }
  return [...builtIns, ...result.profile.controls.map(clone)];
}

/** Explicit built-in-only view for audits and import collision diagnostics. */
export async function getBuiltInControlLibrary(options = {}) {
  const mod = await core();
  return mod.buildControlLibrary(undefined, { translate: options.translate });
}

/**
 * List controls from the effective additive library, optionally filtered.
 * @param {{ evidenceType?: string, ownerRole?: string, maturityLevel?: string, threatId?: string }} [filter]
 * @param {{ translate?: (key: string) => string }} [options]
 * @returns {Promise<object[]>}
 */
export async function listControls(filter = {}, options = {}) {
  let out = await getControlLibrary(options);
  if (filter.evidenceType)
    out = out.filter((control) => control.evidenceType === filter.evidenceType);
  if (filter.ownerRole) out = out.filter((control) => control.ownerRole === filter.ownerRole);
  if (filter.maturityLevel)
    out = out.filter((control) => control.maturityLevel === filter.maturityLevel);
  if (filter.threatId) {
    out = out.filter((control) => (control.sourceThreatIds || []).includes(filter.threatId));
  }
  return out;
}

/**
 * Resolve a single control by its stable id (the PlannedMitigationItem.controlId
 * resolution target). Returns null when unknown.
 * @param {string} id
 * @param {{ translate?: (key: string) => string }} [options]
 * @returns {Promise<object|null>}
 */
export async function getControl(id, options = {}) {
  if (!id) return null;
  return (await getControlLibrary(options)).find((control) => control.id === id) ?? null;
}

/**
 * The derived default control graph for the active catalogue (control-graph.v1).
 * @param {{ translate?: (key: string) => string }} [options]
 * @returns {Promise<object>}
 */
export async function getControlGraph(options = {}) {
  const mod = await core();
  return mod.buildControlGraph(undefined, { translate: options.translate });
}

/**
 * Navigate the derived graph: e.g. all obligations a threat maps to, or all
 * controls an obligation requires.
 * @param {{ from?: string, edge: 'mitigates'|'mapsTo'|'requires'|'evidencedBy', to?: string }} selector
 * @param {{ translate?: (key: string) => string }} [options]
 * @returns {Promise<object[]>}
 */
export async function queryControlGraph(selector, options = {}) {
  const mod = await core();
  const graph = mod.buildControlGraph(undefined, { translate: options.translate });
  return mod.queryGraph(graph, selector);
}

/**
 * The effective mapping rationales (derived seed + persisted curator overrides
 * from the overlay). The seed stays single-sourced from the catalogue; only the
 * curated delta is read from the overlay.
 * @param {{ language?: 'de'|'en', translate?: (key: string) => string }} [options]
 * @returns {Promise<object[]>}
 */
export async function getEffectiveMappingRationales(options = {}) {
  const mod = await core();
  const overlay = readOverlay();
  return mod.buildEffectiveMappingRationales(undefined, {
    language: options.language,
    translate: options.translate,
    overrides: Array.isArray(overlay.rationaleOverrides) ? overlay.rationaleOverrides : [],
  });
}

/**
 * Persist a curator override for one mapping rationale (additive, reversible).
 * The override is keyed by `mappingId`; passing an override with the same id
 * replaces the previous one. Returns { ok }.
 * @param {{ mappingId: string, rationale?: object, confidence?: string, reviewStatus?: string, reviewer?: string, reviewedAt?: string, sourceRef?: string }} override
 * @returns {Promise<{ ok: boolean, error?: Error }>}
 */
export async function setMappingRationaleOverride(override) {
  if (!override || typeof override.mappingId !== 'string' || !override.mappingId) {
    return { ok: false, error: new Error('override.mappingId is required') };
  }
  return withOverlayMutationLock(
    () => {
      const overlayState = readOverlayForMutation();
      if (!overlayState.ok) return overlayState;
      const overlay = overlayState.overlay;
      const list = Array.isArray(overlay.rationaleOverrides) ? overlay.rationaleOverrides : [];
      const next = list.filter((o) => o && o.mappingId !== override.mappingId);
      next.push(override);
      return writeOverlay({ ...overlay, rationaleOverrides: next });
    },
  );
}

/**
 * Remove a persisted curator override (revert to the derived seed). Returns { ok }.
 * @param {string} mappingId
 * @returns {Promise<{ ok: boolean, error?: Error }>}
 */
export async function clearMappingRationaleOverride(mappingId) {
  return withOverlayMutationLock(
    () => {
      const overlayState = readOverlayForMutation();
      if (!overlayState.ok) return overlayState;
      const overlay = overlayState.overlay;
      const list = Array.isArray(overlay.rationaleOverrides) ? overlay.rationaleOverrides : [];
      return writeOverlay({
        ...overlay,
        rationaleOverrides: list.filter((o) => o && o.mappingId !== mappingId),
      });
    },
  );
}
