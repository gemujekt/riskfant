/**
 * @file controls/index.ts — public entry for the controls bounded context.
 *
 * Reachable as `@riskfant/domain-core/controls` (see package.json `exports`). The
 * Control-Library and the Threat↔Control↔Obligation↔Evidence graph, derived
 * from the threat catalogue via the threats context (`buildMitigationControls`
 * / `buildMappingRationales`).
 *
 * - data:       the injected obligation tables (EU-AI-Act + DSGVO) for the graph.
 * - library:    `buildControlLibrary` / `getControl` / `listControls` (control.v1).
 * - graph:      `buildControlGraph` / `queryGraph` (control-graph.v1).
 * - rationales: productizable mapping rationales (seed + curator override).
 *
 * No eager data load here — the module stays side-effect-free.
 */

export * from './data.js';
export * from './library.js';
export * from './graph.js';
export * from './rationales.js';
