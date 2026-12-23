/**
 * @file data/risk-model/runtime-presets.js
 * @module data/risk-model/runtime-presets
 *
 * Small, closed runtime registry for project-bound offline risk-model presets.
 * This module deliberately does not accept arbitrary descriptors: a consultant
 * profile may only reference one of the reviewed presets below.
 *
 * The descriptor installed by the build is captured exactly once, during this
 * module's initial evaluation. `resetRiskModelToBuildDefault()` therefore never
 * depends on the mutable active-model singleton after a project preset has been
 * applied.
 */

import { getActiveRiskModel, setActiveRiskModel } from './index.js';
import { validateRiskModel } from './validate.js';
import { registerRiskModelTranslations } from './i18n.js';
import { riskModelStamp } from './fingerprint.js';
import { HISTORICAL_RISK_MODEL_DESCRIPTORS } from './historical-descriptors.js';
import RISKFANT_DEFAULT_RISK_MODEL from '../risk-models/riskfant-default.js';
import ISO_3X3_RISK_MODEL from '../risk-models/iso-3x3.js';
import RISKFANT_ADDITIVE_0_3_RISK_MODEL from '../risk-models/riskfant-additive-0-3.js';

export const RISK_MODEL_PRESET_IDS = Object.freeze([
  'riskfant-default',
  'iso-3x3',
  'riskfant-additive-0-3',
]);

const PRESET_LABELS = Object.freeze({
  'riskfant-default': Object.freeze({
    de: 'Standardmodell (SB 0–3, EW 0–4, AN 0–4)',
    en: 'Standard model (S 0–3, LTO 0–4, VF 0–4)',
  }),
  'iso-3x3': Object.freeze({
    de: '3×3-Matrix (Eintrittswahrscheinlichkeit × Auswirkung)',
    en: '3×3 matrix (likelihood × impact)',
  }),
  'riskfant-additive-0-3': Object.freeze({
    de: 'Kompakt additiv (EW, AN und SB jeweils 0–3)',
    en: 'Compact additive (LTO, VF and S each 0–3)',
  }),
});

const PRESET_DESCRIPTORS = Object.freeze({
  'riskfant-default': RISKFANT_DEFAULT_RISK_MODEL,
  'iso-3x3': ISO_3X3_RISK_MODEL,
  'riskfant-additive-0-3': RISKFANT_ADDITIVE_0_3_RISK_MODEL,
});

function assertValidDescriptor(descriptor, source) {
  const verdict = validateRiskModel(descriptor);
  if (!verdict.ok) {
    throw new Error(
      `[RKF] Invalid risk-model descriptor '${source}': ${verdict.errors.join('; ')}`,
    );
  }
  return descriptor;
}

function deepFreeze(value) {
  if (!value || typeof value !== 'object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function immutableDescriptorCopy(descriptor) {
  return deepFreeze(JSON.parse(JSON.stringify(descriptor)));
}

function riskModelRegistryError(code, message, details = {}) {
  return Object.assign(new RangeError(message), { code, ...details });
}

/**
 * Build an immutable, hash-addressed descriptor registry.
 *
 * `currentDescriptors` selects the descriptor used for a newly created
 * assessment. `historicalDescriptors` extends the hash lookup only; it can
 * never replace the current descriptor for an id. Both collections are copied
 * and frozen so callers cannot change scoring semantics after registration.
 */
export function createRiskModelDescriptorRegistry({
  currentDescriptors = [],
  historicalDescriptors = [],
} = {}) {
  const currentById = new Map();
  const descriptorByHash = new Map();

  const register = (rawDescriptor, source, { current = false } = {}) => {
    const descriptor = assertValidDescriptor(
      immutableDescriptorCopy(rawDescriptor),
      `registry:${source}`,
    );
    const stamp = riskModelStamp(descriptor);
    const existing = descriptorByHash.get(stamp.canonicalHash);
    if (
      existing &&
      (existing.id !== descriptor.id || existing.schemaVersion !== descriptor.schemaVersion)
    ) {
      throw riskModelRegistryError(
        'risk-model-registry-hash-collision',
        `[RKF] Risk-model descriptor hash '${stamp.canonicalHash}' is registered with conflicting identities.`,
      );
    }
    if (!existing) descriptorByHash.set(stamp.canonicalHash, descriptor);

    if (current) {
      const previous = currentById.get(descriptor.id);
      if (previous && riskModelStamp(previous).canonicalHash !== stamp.canonicalHash) {
        throw riskModelRegistryError(
          'risk-model-registry-current-conflict',
          `[RKF] Multiple current descriptors are registered for risk-model id '${descriptor.id}'.`,
        );
      }
      currentById.set(descriptor.id, descriptor);
    }
    return descriptor;
  };

  for (const [index, descriptor] of currentDescriptors.entries()) {
    register(descriptor, `current:${index}`, { current: true });
  }
  for (const [index, descriptor] of historicalDescriptors.entries()) {
    register(descriptor, `historical:${index}`);
  }

  const resolveByHash = (canonicalHash) => {
    const hash = typeof canonicalHash === 'string' ? canonicalHash.trim() : '';
    const descriptor = descriptorByHash.get(hash);
    if (!descriptor) {
      throw riskModelRegistryError(
        'unknown-risk-model-descriptor',
        `[RKF] Risk-model descriptor '${hash || '(missing hash)'}' is not registered.`,
        { canonicalHash: hash },
      );
    }
    return descriptor;
  };

  return Object.freeze({
    resolveCurrent(modelId) {
      const id = typeof modelId === 'string' ? modelId.trim() : '';
      const descriptor = currentById.get(id);
      if (!descriptor) {
        throw riskModelRegistryError(
          'unknown-current-risk-model',
          `[RKF] No current risk-model descriptor is registered for '${id}'.`,
          { modelId: id },
        );
      }
      return descriptor;
    },
    resolveByHash,
    resolveStamp(expectedModelId, stamp) {
      const expectedId = typeof expectedModelId === 'string' ? expectedModelId.trim() : '';
      const id = typeof stamp?.id === 'string' ? stamp.id.trim() : '';
      const schemaVersion =
        typeof stamp?.schemaVersion === 'string' ? stamp.schemaVersion.trim() : '';
      const canonicalHash =
        typeof stamp?.canonicalHash === 'string' ? stamp.canonicalHash.trim() : '';
      if (!expectedId || !id || !schemaVersion || id !== expectedId) {
        throw riskModelRegistryError(
          'risk-model-stamp-identity-mismatch',
          `[RKF] Risk-model stamp '${id || '(missing id)'}' does not match expected id '${expectedId}'.`,
          { expectedModelId: expectedId, stampedModelId: id },
        );
      }
      if (!canonicalHash) {
        throw riskModelRegistryError(
          'missing-risk-model-descriptor-hash',
          `[RKF] Risk-model stamp '${id}' has no canonical descriptor hash.`,
          { expectedModelId: expectedId },
        );
      }
      const descriptor = resolveByHash(canonicalHash);
      if (descriptor.id !== id || descriptor.schemaVersion !== schemaVersion) {
        throw riskModelRegistryError(
          'risk-model-stamp-descriptor-mismatch',
          `[RKF] Risk-model stamp metadata does not match descriptor '${canonicalHash}'.`,
          {
            expectedModelId: expectedId,
            stampedModelId: id,
            stampedSchemaVersion: schemaVersion,
            descriptorModelId: descriptor.id,
            descriptorSchemaVersion: descriptor.schemaVersion,
          },
        );
      }
      return descriptor;
    },
    hasHash(canonicalHash) {
      return descriptorByHash.has(String(canonicalHash || '').trim());
    },
    hashes() {
      return Object.freeze([...descriptorByHash.keys()].sort());
    },
  });
}

// Capture before any function exported by this module can mutate the singleton.
// The build resolver has already validated this descriptor, but the runtime
// assertion keeps direct/test imports fail-closed as well.
const BUILD_DEFAULT_RISK_MODEL = assertValidDescriptor(
  immutableDescriptorCopy(getActiveRiskModel()),
  'build-default',
);

for (const presetId of RISK_MODEL_PRESET_IDS) {
  const descriptor = assertValidDescriptor(PRESET_DESCRIPTORS[presetId], presetId);
  if (descriptor.id !== presetId) {
    throw new Error(
      `[RKF] Risk-model preset '${presetId}' carries the mismatching id '${descriptor.id}'.`,
    );
  }
}

// Every current descriptor is also addressable by hash. The build-injected
// default may differ per build; register it as a historical lookup target
// when its id already has another reviewed current preset.
export const RISK_MODEL_DESCRIPTOR_REGISTRY = createRiskModelDescriptorRegistry({
  currentDescriptors: RISK_MODEL_PRESET_IDS.map((presetId) => PRESET_DESCRIPTORS[presetId]),
  historicalDescriptors: [BUILD_DEFAULT_RISK_MODEL, ...HISTORICAL_RISK_MODEL_DESCRIPTORS],
});

function normalizeLanguage(language) {
  return String(language || '').toLowerCase() === 'de' ? 'de' : 'en';
}

/** Strictly resolve one reviewed preset. Unknown, empty and non-string ids fail. */
export function resolveRiskModelPreset(presetId) {
  if (typeof presetId !== 'string' || !Object.hasOwn(PRESET_DESCRIPTORS, presetId)) {
    throw new RangeError(
      `[RKF] Unsupported risk-model preset '${String(presetId)}'. Allowed: ${RISK_MODEL_PRESET_IDS.join(', ')}.`,
    );
  }
  return PRESET_DESCRIPTORS[presetId];
}

/** Immutable metadata for a reviewed preset, suitable for a UI/select surface. */
export function getRiskModelPresetMetadata(presetId) {
  const descriptor = resolveRiskModelPreset(presetId);
  return Object.freeze({
    id: presetId,
    label: PRESET_LABELS[presetId],
    kind: descriptor.kind || descriptor.aggregation?.type || '',
    schemaVersion: descriptor.schemaVersion || '',
    aggregation: descriptor.aggregation?.type || 'sum',
    axisCount: Array.isArray(descriptor.axes) ? descriptor.axes.length : 0,
  });
}

/** List all reviewed presets in stable product order. */
export function listRiskModelPresets() {
  return RISK_MODEL_PRESET_IDS.map((presetId) => getRiskModelPresetMetadata(presetId));
}

/** Localized human-readable preset label. */
export function getRiskModelPresetLabel(presetId, language = 'en') {
  const metadata = getRiskModelPresetMetadata(presetId);
  return metadata.label[normalizeLanguage(language)];
}

/** Build-injected reset target captured before the first runtime switch. */
export function getBuildDefaultRiskModel() {
  return BUILD_DEFAULT_RISK_MODEL;
}

export function getBuildDefaultRiskModelId() {
  return BUILD_DEFAULT_RISK_MODEL.id;
}

/**
 * Resolve the effective model id represented by a customization profile.
 * Profiles without a risk configuration intentionally mean "build default".
 */
export function riskModelIdForProfile(profile) {
  if (!profile || typeof profile !== 'object' || !Object.hasOwn(profile, 'riskConfiguration')) {
    return getBuildDefaultRiskModelId();
  }
  return resolveRiskModelPreset(profile.riskConfiguration?.presetId).id;
}

/**
 * Resolve a profile to one descriptor without changing the active singleton.
 * Portfolio-wide readers use this pure path when they compare projects that
 * intentionally carry different pinned models in the same session.
 */
export function riskModelForProfile(profile) {
  if (!profile || typeof profile !== 'object' || !Object.hasOwn(profile, 'riskConfiguration')) {
    return getBuildDefaultRiskModel();
  }
  return resolveRiskModelPreset(profile.riskConfiguration?.presetId);
}

/**
 * Resolve the exact descriptor persisted by one assessment.
 *
 * The canonical hash of the stamp selects the descriptor; a stamp without a
 * hash is rejected.
 */
export function riskModelForProfileStamp(
  profile,
  stamp,
  { registry = RISK_MODEL_DESCRIPTOR_REGISTRY } = {},
) {
  const current = riskModelForProfile(profile);
  return registry.resolveStamp(current.id, stamp);
}

function install(descriptor) {
  assertValidDescriptor(descriptor, descriptor?.id || 'runtime');
  setActiveRiskModel(descriptor);
  registerRiskModelTranslations();
  return descriptor;
}

/** Install only a descriptor already present in the immutable registry. */
export function applyRegisteredRiskModelDescriptor(
  descriptor,
  { registry = RISK_MODEL_DESCRIPTOR_REGISTRY } = {},
) {
  const registered = registry.resolveByHash(riskModelStamp(descriptor).canonicalHash);
  return install(registered);
}

/** Resolve and install one assessment's exact current or historical model. */
export function applyRiskModelForProfileStamp(profile, stamp, options = {}) {
  const descriptor = riskModelForProfileStamp(profile, stamp, options);
  return applyRegisteredRiskModelDescriptor(descriptor, options);
}

/** Apply one reviewed project preset and refresh its dynamic i18n entries. */
export function applyRiskModelPreset(presetId) {
  return install(resolveRiskModelPreset(presetId));
}

/** Apply a profile's preset, or the captured build default when it has none. */
export function applyRiskModelForProfile(profile) {
  if (!profile || typeof profile !== 'object' || !Object.hasOwn(profile, 'riskConfiguration')) {
    return resetRiskModelToBuildDefault();
  }
  return applyRiskModelPreset(profile.riskConfiguration?.presetId);
}

/** Restore the immutable build-injected descriptor, never the current singleton. */
export function resetRiskModelToBuildDefault() {
  return install(BUILD_DEFAULT_RISK_MODEL);
}
