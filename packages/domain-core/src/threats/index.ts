/**
 * @file threats/index.ts
 *
 * Barrel for the threats bounded context. Reachable as
 * `@riskfant/domain-core/threats` (see package.json `exports`).
 *
 * - state-shape: the canonical threat-entry shape + normalisation.
 * - catalog-queries: the catalogue query layer + injected-catalogue state.
 *   The adapter installs the shipped catalogue via
 *   {@link installThreatCatalog}; the core never imports raw catalogue JSON.
 * - audit-data / audit-model: the control & mapping-rationale derivation.
 *   The adapter installs the data tables via
 *   {@link installThreatAuditData}; the core never imports SPA data.
 * - mitigation-identity: the resolver of planned catalogue mitigations to
 *   their stable control ID; labels and former labels are injected by the
 *   caller.
 * - threat-identity: the rule for "the same threat in two catalogues".
 *
 * No eager data load here — the module stays side-effect-free so tree-shaking
 * is preserved.
 */

export * from './state-shape.js';
export * from './catalog-queries.js';
export * from './audit-data.js';
export * from './audit-model.js';
export * from './mitigation-identity.js';
export * from './relation-view.js';
export * from './threat-identity.js';
