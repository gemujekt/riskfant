/**
 * @file Threats Data Module - Barrel Export
 * @module src/data/threats
 * @description
 * Central entry point for the modular threat catalogue.
 *
 * Layout:
 *   catalog.json  - base threats (schema 3.x; i18n-keyed,
 *                   structured mappings; retired threats and retired mitigations
 *                   kept with status and successors, see catalogRuntimeView)
 *   phases.js     - lifecycle-phase metadata (supply-chain / development / production)
 *                   plus the six schema 3.0 lifecycle phases and their projection
 *   groups.js     - risk-group metadata (11 groups, orthogonal to phases)
 *   scoring.js    - LTO+VF+S formula and risk bands
 *   mappings.js   - framework vocabulary (OWASP, NIST, MITRE, EU AI Act, ISO, BSI)
 *   MANIFEST.json - version, source, statistics
 *
 * Texts (name / description / mitigation labels) are NOT stored in the catalogue.
 * They live under `threat.*` keys in `src/i18n/{de,en}.js`. The catalogue holds
 * the i18n keys; `t()` resolves them at render time.
 *
 * BRIDGE. The catalogue QUERY LAYER (listThreats, getThreat,
 * findThreatsByMapping, countThreats, resolveThreatFromCatalogs, setCatalog,
 * resetCatalog, getCatalog, getDefaultCatalog, + the default-basis predicates)
 * lives in the headless, isomorphic domain core
 * (@riskfant/domain-core/threats). This file is the SPA ADAPTER: it owns the raw
 * catalogue (imported via Vite's JSON loader) and INSTALLS it into the core once
 * at load via `installThreatCatalog`, then re-exports the core query surface.
 * The global-free, isomorphic core never imports catalogue JSON itself.
 *
 * The installed catalogue is the shipped `catalog.json`.
 *
 * The module is deliberately side-effect-free except for the one-time catalogue
 * install.
 */

// The catalogue JSON is imported via Vite's JSON loader - bundled at build time.
// The import attribute is required so plain `node` (test runners, scripts)
// can load this module too, matching Node's ESM JSON-import contract.
import defaultCatalog from './catalog.json' with { type: 'json' };
import {
  getCatalog as getActiveCatalog,
  installThreatCatalog,
  listThreatRelationsForDisplay as listThreatRelationsForDisplayIn,
} from '@riskfant/domain-core/threats';

// Install the shipped catalogue into the core (default): sets both the
// default reference and the active catalogue before any query runs.
installThreatCatalog(defaultCatalog);

// Re-exports
export {
  PHASES,
  getPhase,
  listPhases,
  normalizePhaseId,
  formatPhaseLabel,
  phaseLabel,
  displayPhaseLabel,
} from './phases.js';
export { GROUPS, getGroup, listGroups, normalizeGroupId, groupLabel } from './groups.js';
export {
  RISK_BANDS,
  SCORE_MIN,
  SCORE_MAX,
  calcScore,
  riskBand,
  riskLabel,
  riskCssClass,
} from './scoring.js';
export { MAPPING_FRAMEWORKS, listFrameworks, getFramework, frameworkLabel } from './mappings.js';
export {
  REFERENCE_EVIDENCE_SCHEMA_VERSION,
  EXTERNAL_REFERENCE_EVIDENCE_PROVENANCE,
  REFERENCE_RELATION_TYPES,
  getReferenceEvidenceDocument,
  getReferenceDocument,
  getOfficialReference,
  normalizeThreatReferenceMappings,
  resolveReferenceEvidence,
  listThreatReferenceEvidence,
  listUnresolvedBuiltInReferences,
  auditReferenceEvidenceIntegrity,
} from './reference-evidence.js';
export {
  THREAT_AUDIT_SCHEMA_VERSION,
  PRIVACY_RELEVANT_THREAT_IDS,
  SAFETY_RELEVANT_THREAT_IDS,
  SECURITY_RELEVANT_THREAT_IDS,
  countCatalogMappings,
  buildMappingReconciliation,
  buildMitigationControls,
  buildMappingRationales,
  buildProfileDecisionRows,
  buildThreatTextRows,
  buildThreatAuditFlags,
  buildCandidateProposals,
  buildThreatAuditModel,
  buildThreatPromotionReadiness,
} from './audit-model.js';
export {
  CANONICAL_STATE_VERSION,
  stableThreatIdFromNumber,
  numberFromStableThreatId,
  threatStateKeys,
  readThreatEntry,
  withThreatEntry,
  blankEntry,
  normalizeEntry,
  normalizeThreatsSlice,
  isAliasShape,
  isCanonicalShape,
  readRelevant,
  readS,
  readInherent,
  readResidual,
  readJustification,
  readNonRelevanceJustification,
  readPlannedItems,
  readMitigationTexts,
  hasThreatAssessmentData,
  withRelevant,
  withS,
  withInherentField,
  withResidualField,
  withJustification,
  withNonRelevanceJustification,
  withPlannedItems,
} from './state-shape.js';

// ─── Catalogue query layer + injected-catalogue state ──────────────────────────
// Implemented in @riskfant/domain-core/threats. Re-exported here so
// every importer (Step 2/3/4, exports, runtime import/upload, profile
// resolution) uses the same names.
export {
  getCatalog,
  getDefaultCatalog,
  catalogLooksLikeDefaultThreatBasis,
  findThreatInCatalogByNumber,
  resolveThreatFromCatalogs,
  setCatalog,
  resetCatalog,
  listThreats,
  getThreat,
  findThreatsByMapping,
  countThreats,
  isRetiredThreat,
  threatSuccessorIds,
  separateRetiredThreats,
  catalogRuntimeView,
  listRetiredThreats,
  listRetiredThreatsOf,
} from '@riskfant/domain-core/threats';

// ─── Threat relations (read-side view) ─────────────────────────────────────────
// Directed relations (specializes, enables, split-from) are stored only at
// their source; the view adds their reverse reading at the target ("Has
// specialization", "Enabled by", "Split into") without touching catalog.json.
// Undirected relations are listed once per threat; retired threats never
// appear. Machine-readable exports keep the stored edges (catalog.relations).
export {
  DIRECTED_THREAT_RELATION_TYPES,
  UNDIRECTED_THREAT_RELATION_TYPES,
  isDirectedThreatRelation,
  threatRelationLabelKey,
  deriveInverseThreatRelations,
  listThreatRelationsForDisplay,
} from '@riskfant/domain-core/threats';

/**
 * Display rows for one threat of the active catalogue. `notes` is the optional
 * threats map of threat-relation-notes.json (not bundled); a reverse row reuses
 * the rationale and boundary of the stored edge.
 */
export function listActiveThreatRelations(threatId, notes) {
  return listThreatRelationsForDisplayIn(getActiveCatalog(), threatId, notes);
}
