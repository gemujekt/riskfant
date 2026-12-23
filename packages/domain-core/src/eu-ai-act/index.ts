/**
 * @file eu-ai-act/index.ts
 *
 * Barrel for the EU AI Act bounded context. Reachable as
 * `@riskfant/domain-core/eu-ai-act` (see package.json `exports`).
 *
 * - flowchart-engine: the Step-5 classification wizard engine. The
 *   adapter installs the `rc` question tree via {@link installAiActQuestions}.
 * - obligations: obligation-ID resolution against the OBLIGATIONS_CATALOG.
 *   The adapter installs the catalogue via
 *   {@link installAiActObligationsCatalog} and binds the (clock-dependent)
 *   deadline enricher per call.
 *
 * No eager data load here — the module stays side-effect-free.
 */

export * from './flowchart-engine.js';
export * from './obligations.js';
