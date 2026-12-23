/**
 * @file data/risk-model/index.js
 * @module data/risk-model
 *
 * RE-EXPORT BRIDGE. The descriptor engine lives in the
 * headless, isomorphic domain core (@riskfant/domain-core/risk-model). This file is
 * the SPA ADAPTER: it reads the build-time descriptor define
 * (`__RKF_RISK_MODEL__`, DCE-substituted by Vite) and installs it as the core's
 * active model BEFORE re-exporting the full accessor surface. Every
 * importer (scoring, step 2/3 UI, exports) uses the same names.
 *
 * The global define read lives ONLY here (adapter boundary) - the core itself is
 * global-free and isomorphic. Without an injected descriptor the define
 * resolves to the riskfant-default descriptor.
 *
 * Do NOT add logic here. Fix the core, rebuild, compare hashes.
 */

import { setActiveRiskModel, RISKFANT_DEFAULT_RISK_MODEL } from '@riskfant/domain-core/risk-model';

/* global __RKF_RISK_MODEL__ */

// Install the build-injected descriptor or keep the built-in default.
setActiveRiskModel(
  typeof __RKF_RISK_MODEL__ !== 'undefined' && __RKF_RISK_MODEL__
    ? __RKF_RISK_MODEL__
    : RISKFANT_DEFAULT_RISK_MODEL,
);

export {
  setActiveRiskModel,
  getActiveRiskModel,
  getRiskModelId,
  getRiskModelKind,
  getAggregationType,
  hasThresholdBands,
  getRiskAxes,
  getRiskAxis,
  getRiskBands,
  getRiskVisualization,
  getScoreBounds,
  additiveScore,
  computeScore,
  bandForLookupCell,
  bandForScore,
  bandById,
  resolveBandLabel,
} from '@riskfant/domain-core/risk-model';
