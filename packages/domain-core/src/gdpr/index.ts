/**
 * @file gdpr/index.ts — public entry for the GDPR bounded context.
 *
 * Re-exports the GDPR compliance calculation logic (./calc) and the
 * deterministic DSGVO information-graph projection (./graph), plus the
 * {@link installGdprData} hook the adapter uses to inject the DSGVO data tables.
 *
 * Note: the compliance-check service of the application is an eu-ai-act bridge
 * and is NOT part of this context.
 */

export * from './data.js';
export * from './calc.js';
export * from './graph.js';
