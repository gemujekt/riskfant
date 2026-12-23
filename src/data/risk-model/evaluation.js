/**
 * @file data/risk-model/evaluation.js
 * @module data/risk-model/evaluation
 *
 * RE-EXPORT BRIDGE. The model-agnostic evaluation logic lives in the headless
 * domain core (@riskfant/domain-core/risk-model). This file re-exports the full
 * evaluation surface so every importer (step2/step2-renderer/step3,
 * excel-export, threat-risk-matrix, pdf-report, guide quickstart/faq) uses the
 * same names. Behaviour is byte-identical.
 *
 * Do NOT add logic here. Fix the core, rebuild, compare hashes.
 */

export {
  axisByKey,
  panelAxisKeys,
  sharedAxisKeys,
  usesClassicStorage,
  usesClassicMarkup,
  clampToAxis,
  getAggregationOperator,
  scoringAxes,
  axisShortLabel,
  scoreFormulaLabel,
  bandRanges,
  evaluateValues,
  readPanelValues,
  evaluateEntryPanel,
  withPanelAxisValue,
  requiredAxes,
  resolvePanelAssessment,
  resolveThreatAssessment,
  copyInherentToResidual,
  clearPanel,
} from '@riskfant/domain-core/risk-model';
