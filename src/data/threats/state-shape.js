/**
 * @file data/threats/state-shape.js
 * @module data/threats/state-shape
 *
 * RE-EXPORT BRIDGE. The canonical threat-entry shape +
 * normalisation layer lives in the headless, isomorphic domain core
 * (@riskfant/domain-core, packages/domain-core/src/threats/state-shape.ts). This
 * file re-exports the full public surface from the core so every SPA
 * importer (step2/step3/step4, excel-export, compare-service, cockpit-data,
 * threat-profile UI, assessment-package) keeps working unchanged.
 *
 * Behaviour is byte-identical (characterization gate:
 * packages/domain-core/test/state-shape-characterization.test.mjs). Pure
 * functions, no side effects - the bridge stays tree-shake-able
 * (`sideEffects:false`).
 *
 * Do NOT add logic here. Fix the core, rebuild, compare hashes.
 */

export {
  CANONICAL_STATE_VERSION,
  stableThreatIdFromNumber,
  numberFromStableThreatId,
  threatStateKeys,
  readThreatEntry,
  withThreatEntry,
  blankEntry,
  isAliasShape,
  isCanonicalShape,
  normalizePlannedItem,
  normalizeEntry,
  normalizeThreatsSlice,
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
  withModelAxisValue,
  withPanelOrigin,
  computeAssessmentSeal,
  validateAssessmentStateBlock,
  ASSESSMENT_STATE_BLOCK_VERSION,
  ASSESSMENT_ORIGINS,
} from '@riskfant/domain-core';
