/**
 * @file export/aiact-mapping-model.js
 * @module export/aiact-mapping-model
 *
 * Builds the EU AI Act source model consumed by the mapping-profile engine's
 * `euAiAct` module. Sibling of measures-mapping-model.js: the shared export
 * model (xlsx/eu-ai-act-workbook.js::buildAiActModel) stays untouched for the
 * XLSX/PDF/DOCX exporters; this layer only ADDS the derived fields that mapping
 * profiles bind against, so they are computed exactly once and identically for
 * the export run, the editor preview and the Node gates.
 *
 * Derived fields:
 *   - obligations[].progressStatus  open | in_progress | done
 *     (mapping-profile-vocabulary.js::deriveObligationProgressStatus)
 */

import { buildAiActModel } from './xlsx/eu-ai-act-workbook.js';
import { deriveObligationProgressStatus } from './mapping-profile-vocabulary.js';

/**
 * Add the mapping-only derived fields to an already built EU AI Act model.
 * Pure (no state reads); the input model is not mutated.
 * @param {object} model result of buildAiActModel()
 * @returns {object}
 */
export function toAiActMappingModel(model) {
  const base = model && typeof model === 'object' ? model : {};
  const obligations = Array.isArray(base.obligations) ? base.obligations : [];
  return {
    ...base,
    obligations: obligations.map((obligation) => ({
      ...obligation,
      progressStatus: deriveObligationProgressStatus(obligation),
    })),
  };
}

/**
 * Build the EU AI Act mapping model from the live assessment state.
 * @param {object} [opts] forwarded to buildAiActModel (e.g. `{ lang }`)
 * @returns {object}
 */
export function buildAiActMappingModel(opts = {}) {
  return toAiActMappingModel(buildAiActModel(opts));
}
