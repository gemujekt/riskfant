/**
 * @file data/risk-models/riskfant-default.js
 * RE-EXPORT BRIDGE. The descriptor data lives in the
 * headless domain core (@riskfant/domain-core/risk-model). Re-exported here so the
 * build-time risk-model resolver (scripts/risk-model-resolve.mjs) and any
 * descriptor consumer keep working.
 */
import { RISKFANT_DEFAULT_RISK_MODEL } from '@riskfant/domain-core/risk-model';
export { RISKFANT_DEFAULT_RISK_MODEL };
export default RISKFANT_DEFAULT_RISK_MODEL;
