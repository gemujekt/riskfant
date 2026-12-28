/**
 * Append-only identity basis for assessment-bound customization validation.
 *
 * Default-catalog text and ordering may evolve, but an already persisted
 * assessment must keep recognising the exact threat/control identities that
 * were built in when it was created. The baseline is therefore append-only:
 * never remove or reduce an entry. A project carrying its own
 * `threatCatalog` remains validated against that exact persisted catalog.
 */

import { getDefaultCatalog } from '../data/threats/index.js';
import { canonicalHashSync } from '../export/integrity.js';

// Identities of the default catalogue: the highest registered mitigation number
// per threat. Mitigation numbers are contiguous from 1, so every control ID up
// to that number is a released identity.
const DEFAULT_CATALOG_THREAT_CONTROL_COUNTS = Object.freeze({
  'T-001': 6,
  'T-002': 8,
  'T-003': 5,
  'T-004': 7,
  'T-005': 6,
  'T-006': 12,
  'T-007': 8,
  'T-008': 7,
  'T-009': 7,
  'T-010': 14,
  'T-011': 6,
  'T-012': 4,
  'T-013': 11,
  'T-014': 9,
  'T-015': 8,
  'T-016': 7,
  'T-017': 11,
  'T-018': 7,
  'T-019': 9,
  'T-020': 10,
  'T-021': 7,
  'T-022': 9,
  'T-023': 5,
  'T-024': 5,
  'T-025': 7,
  'T-026': 5,
  'T-027': 8,
  'T-028': 5,
  'T-029': 7,
  'T-030': 7,
  'T-031': 8,
  'T-032': 9,
  'T-033': 8,
  'T-034': 8,
  'T-035': 10,
  'T-036': 9,
  'T-037': 12,
  'T-038': 10,
  'T-039': 11,
  'T-040': 6,
  'T-041': 12,
  'T-042': 10,
  'T-043': 9,
  'T-044': 9,
  'T-045': 10,
  'T-046': 6,
  'T-047': 7,
  'T-048': 8,
  'T-049': 7,
  'T-050': 7,
  'T-051': 7,
  'T-052': 8,
  'T-053': 7,
  'T-054': 7,
  'T-055': 9,
  'T-056': 6,
  'T-057': 6,
  'T-058': 7,
  'T-059': 8,
  'T-060': 8,
  'T-061': 8,
  'T-062': 9,
  'T-063': 8,
  'T-064': 8,
  'T-065': 8,
  'T-066': 8,
  'T-067': 9,
  'T-068': 8,
  'T-069': 8,
  'T-070': 8,
  'T-071': 8,
  'T-072': 8,
  'T-073': 8,
  'T-074': 9,
  'T-075': 8,
  'T-076': 8,
  'T-077': 8,
  'T-078': 8,
  'T-079': 8,
});

export const HISTORICAL_DEFAULT_CATALOG_IDENTITY_BASELINES = Object.freeze([
  Object.freeze({
    schemaVersion: 'riskfant.default-catalog-identity-baseline.v1',
    release: '1.0.0',
    catalogVersion: '2026.12.23.1',
    threatControlCounts: DEFAULT_CATALOG_THREAT_CONTROL_COUNTS,
    additionalBuiltInControlIds: Object.freeze([]),
    canonicalHash: 'sha256:8f68170214138a065589bd69a2ca22e426008a879fba47caf6d0e26bc2294295',
  }),
  // Mitigations added with this catalogue version; every earlier identity stays registered above.
  Object.freeze({
    schemaVersion: 'riskfant.default-catalog-identity-baseline.v1',
    release: 'catalogue-2026.12.27.1',
    catalogVersion: '2026.12.27.1',
    threatControlCounts: Object.freeze({}),
    additionalBuiltInControlIds: Object.freeze(['T-004.mit.8', 'T-004.mit.9']),
    canonicalHash: 'sha256:979d38aae37686a5ed5363ae8069dc6c151a61add81c945f1bc96ebb20db0848',
  }),
]);

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function stableThreatId(threat, index) {
  const explicit = typeof threat?.id === 'string' ? threat.id.trim() : '';
  return explicit || `T-${String(threat?.number || index + 1).padStart(3, '0')}`;
}

export function customizationValidationIdentityContextForCatalog(catalog) {
  const knownThreatIds = new Set();
  const builtInControlIds = new Set();
  // Retired threats (catalogue schema 3.1) are deprecated, not removed: the
  // runtime view keeps them in `retiredThreats`, their threat and control IDs
  // stay known identities for persisted customizations.
  const threats = [
    ...(Array.isArray(catalog?.threats) ? catalog.threats : []),
    ...(Array.isArray(catalog?.retiredThreats) ? catalog.retiredThreats : []),
  ];
  for (const [threatIndex, threat] of threats.entries()) {
    const threatId = stableThreatId(threat, threatIndex);
    knownThreatIds.add(threatId);
    for (const [mitigationIndex, mitigation] of (threat?.recommendedMitigations || []).entries()) {
      const explicit = typeof mitigation?.id === 'string' ? mitigation.id.trim() : '';
      builtInControlIds.add(explicit || `${threatId}.mit.${mitigationIndex + 1}`);
    }
    // Retired mitigations (catalogue schema 3.0) are deprecated, not removed:
    // the runtime view keeps them in `retiredMitigations` and their IDs stay
    // known built-in controls for persisted customizations.
    for (const mitigation of Array.isArray(threat?.retiredMitigations)
      ? threat.retiredMitigations
      : []) {
      const explicit = typeof mitigation?.id === 'string' ? mitigation.id.trim() : '';
      if (explicit) builtInControlIds.add(explicit);
    }
  }
  return { knownThreatIds, builtInControlIds };
}

function verifiedHistoricalBaseline(baseline) {
  const payload = {
    schemaVersion: baseline?.schemaVersion,
    release: baseline?.release,
    catalogVersion: baseline?.catalogVersion,
    threatControlCounts: baseline?.threatControlCounts,
    additionalBuiltInControlIds: baseline?.additionalBuiltInControlIds,
  };
  if (
    baseline?.schemaVersion !== 'riskfant.default-catalog-identity-baseline.v1' ||
    canonicalHashSync(payload) !== baseline?.canonicalHash ||
    !isRecord(baseline?.threatControlCounts) ||
    !Array.isArray(baseline?.additionalBuiltInControlIds)
  ) {
    throw new Error(
      `[RKF] Historical catalog identity baseline '${String(baseline?.release || '')}' failed integrity validation.`,
    );
  }
  for (const [threatId, count] of Object.entries(baseline.threatControlCounts)) {
    if (!threatId.trim() || !Number.isSafeInteger(count) || count < 0 || count > 10_000) {
      throw new Error(
        `[RKF] Historical catalog identity baseline '${baseline.release}' contains an invalid identity count.`,
      );
    }
  }
  for (const controlId of baseline.additionalBuiltInControlIds) {
    if (typeof controlId !== 'string' || !controlId.trim()) {
      throw new Error(
        `[RKF] Historical catalog identity baseline '${baseline.release}' contains an invalid control id.`,
      );
    }
  }
  return baseline;
}

/**
 * Create an immutable registry whose returned contexts are fresh Sets. Tests
 * use the same factory with a simulated future catalog after removals.
 */
export function createCustomizationValidationIdentityRegistry({
  currentCatalog = getDefaultCatalog(),
  historicalBaselines = HISTORICAL_DEFAULT_CATALOG_IDENTITY_BASELINES,
  requireCurrentBaselineCoverage = false,
} = {}) {
  const current = customizationValidationIdentityContextForCatalog(currentCatalog);
  const knownThreatIds = new Set(current.knownThreatIds);
  const builtInControlIds = new Set(current.builtInControlIds);
  const historicalThreatIds = new Set();
  const historicalControlIds = new Set();

  for (const candidate of historicalBaselines) {
    const baseline = verifiedHistoricalBaseline(candidate);
    for (const [threatId, count] of Object.entries(baseline.threatControlCounts)) {
      knownThreatIds.add(threatId);
      historicalThreatIds.add(threatId);
      for (let index = 1; index <= count; index += 1) {
        const controlId = `${threatId}.mit.${index}`;
        builtInControlIds.add(controlId);
        historicalControlIds.add(controlId);
      }
    }
    for (const controlId of baseline.additionalBuiltInControlIds) {
      builtInControlIds.add(controlId.trim());
      historicalControlIds.add(controlId.trim());
    }
  }

  if (requireCurrentBaselineCoverage) {
    const missingThreatIds = [...current.knownThreatIds].filter(
      (threatId) => !historicalThreatIds.has(threatId),
    );
    const missingControlIds = [...current.builtInControlIds].filter(
      (controlId) => !historicalControlIds.has(controlId),
    );
    const physicallyRemovedThreatIds = [...historicalThreatIds].filter(
      (threatId) => !current.knownThreatIds.has(threatId),
    );
    const physicallyRemovedControlIds = [...historicalControlIds].filter(
      (controlId) => !current.builtInControlIds.has(controlId),
    );
    if (
      missingThreatIds.length ||
      missingControlIds.length ||
      physicallyRemovedThreatIds.length ||
      physicallyRemovedControlIds.length
    ) {
      throw new Error(
        `[RKF] The current default catalog and append-only identity archive differ (${missingThreatIds.length} current threat ids and ${missingControlIds.length} current control ids are not archived; ${physicallyRemovedThreatIds.length} archived threat ids and ${physicallyRemovedControlIds.length} archived control ids were physically removed). Released identities may be deprecated but must remain in the default catalog.`,
      );
    }
  }

  const frozenThreatIds = Object.freeze([...knownThreatIds].sort());
  const frozenControlIds = Object.freeze([...builtInControlIds].sort());
  return Object.freeze({
    knownThreatIds: frozenThreatIds,
    builtInControlIds: frozenControlIds,
    context() {
      return {
        knownThreatIds: new Set(frozenThreatIds),
        builtInControlIds: new Set(frozenControlIds),
      };
    },
  });
}


// The default registry keeps the strict append-only invariant: every
// identity of the current baseline must stay registered.
export const DEFAULT_CUSTOMIZATION_VALIDATION_IDENTITY_REGISTRY = createCustomizationValidationIdentityRegistry({ requireCurrentBaselineCoverage: true });

/**
 * A persisted custom catalog is self-contained and therefore exact. Only the
 * omitted shipped-default catalog uses the append-only identity registry.
 */
export function customizationValidationIdentityContextForAutosave(
  autosave,
  { defaultRegistry = DEFAULT_CUSTOMIZATION_VALIDATION_IDENTITY_REGISTRY } = {},
) {
  const persisted = autosave?.threatCatalog;
  if (isRecord(persisted) && Array.isArray(persisted.threats)) {
    return customizationValidationIdentityContextForCatalog(persisted);
  }
  return defaultRegistry.context();
}
