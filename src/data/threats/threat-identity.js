/**
 * @file data/threats/threat-identity.js
 * @module data/threats/threat-identity
 *
 * Re-export bridge to the domain core (packages/domain-core/src/threats/threat-identity.ts): the one
 * rule for "the same threat in two catalogues".
 */
export { isSameThreat } from '@riskfant/domain-core';
