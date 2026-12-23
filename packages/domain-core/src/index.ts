/**
 * @file index.ts — public aggregation facade for @riskfant/domain-core.
 *
 * The headless, isomorphic riskfant domain core. Pure business logic (DOM-free,
 * global-free) shared by the SPA and headless callers. Each bounded
 * context is also reachable through its own subpath export (see package.json
 * `exports`): `@riskfant/domain-core/risk-model`, `/threats`, `/scoring`,
 * `/eu-ai-act`, `/gdpr`, `/compare`.
 *
 * Ports (i18n, content packs, clock) live under `@riskfant/domain-core/ports`; the
 * content-pack model under `@riskfant/domain-core/content`.
 */

export * from './ports/index.js';
export * from './content/index.js';

// ── threats (canonical state-shape + catalogue query layer + audit) ──
export * from './threats/index.js';

// ── controls (Control-Library + Threat↔Control↔Obligation↔Evidence graph) ──
export * from './controls/index.js';

// ── risk-model (descriptor engine + evaluation + descriptors) ──
export * from './risk-model/index.js';

// ── scoring (GDPR WP248 / DPIA requirement check) ──
export * from './scoring/index.js';

// ── eu-ai-act (classification engine + obligation resolution) ──
export * from './eu-ai-act/index.js';

// ── compare (Step-4 baseline parsing + delta rows; ctx-injected) ──
export * from './compare/index.js';

// ── gdpr (compliance calc + DSGVO information-graph; data-injected) ──
export * from './gdpr/index.js';
