/**
 * @file data/risk-model/validate.js
 * @module data/risk-model/validate
 *
 * RE-EXPORT BRIDGE. The pure descriptor validator lives
 * in the headless domain core (@riskfant/domain-core/risk-model). This file
 * re-exports it for the build-time injection path (scripts/risk-model-resolve)
 * and the test gate.
 * Behaviour is byte-identical.
 *
 * Do NOT add logic here. Fix the core, rebuild, compare hashes.
 */

export { validateRiskModel, boundsForAxes } from '@riskfant/domain-core/risk-model';
