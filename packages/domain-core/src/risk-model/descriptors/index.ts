/**
 * @file risk-model/descriptors/index.ts
 *
 * Explicit barrel of ALL shipped risk-model descriptors (default + demo).
 *
 * Deliberately SEPARATE from risk-model/index.ts: the risk-model entry that the
 * SPA runtime graph consumes re-exports ONLY the default descriptor, so the
 * three demo descriptors never leak into the offline bundle.
 * This barrel is consumed only by build-time tooling and the non-runtime
 * descriptor bridges (src/data/risk-models/*), which Node resolves via dist.
 */

export { RISKFANT_DEFAULT_RISK_MODEL } from './riskfant-default.js';
export { ISO_3X3_RISK_MODEL } from './iso-3x3.js';
export { RISKFANT_ADDITIVE_0_3_RISK_MODEL } from './riskfant-additive-0-3.js';
export { RISKFANT_ADDITIVE_DEMO_RISK_MODEL } from './riskfant-additive-demo.js';
