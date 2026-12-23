/**
 * Human-readable labels for EU AI Act decision path nodes.
 *
 * The question IDs (E1, HR4, R3, ...) are useful for developers and export
 * traceability, but they are too cryptic as primary UI labels.
 */

export const DECISION_PATH_STEP_LABELS = Object.freeze({
  A0: { key: 'euAiAct.pathStep.A0', fallback: 'AI system gate' },
  E1: { key: 'euAiAct.pathStep.E1', fallback: 'Organisation role' },
  E1A: { key: 'euAiAct.pathStep.E1A', fallback: 'Subject of the mandate' },
  E1B: { key: 'euAiAct.pathStep.E1B', fallback: 'Open-source exception for representatives' },
  E2A: { key: 'euAiAct.pathStep.E2A', fallback: 'Who modifies the system' },
  E2: { key: 'euAiAct.pathStep.E2', fallback: 'Provider status via modification' },
  E3: { key: 'euAiAct.pathStep.E3', fallback: 'Product integration' },
  E4: { key: 'euAiAct.pathStep.E4', fallback: 'Organisation & regulatory facts' },
  HR1: { key: 'euAiAct.pathStep.HR1', fallback: 'Annex I B sector law' },
  HR2: { key: 'euAiAct.pathStep.HR2', fallback: 'Annex I A product law' },
  HR3: { key: 'euAiAct.pathStep.HR3', fallback: 'Third-party conformity assessment' },
  HR4: { key: 'euAiAct.pathStep.HR4', fallback: 'Annex III use area' },
  HR5: { key: 'euAiAct.pathStep.HR5', fallback: 'Significant-risk exception' },
  HR6: { key: 'euAiAct.pathStep.HR6', fallback: 'Safety component check' },
  HR2R: { key: 'euAiAct.pathStep.HR2R', fallback: 'Product relationship' },
  HR7: { key: 'euAiAct.pathStep.HR7', fallback: 'Intended safety function' },
  HR8: { key: 'euAiAct.pathStep.HR8', fallback: 'Failure consequence' },
  S1: { key: 'euAiAct.pathStep.S1', fallback: 'Territorial scope' },
  R1: { key: 'euAiAct.pathStep.R1', fallback: 'GPAI systemic risk' },
  R2: { key: 'euAiAct.pathStep.R2', fallback: 'Scope exclusions' },
  R2A: { key: 'euAiAct.pathStep.R2A', fallback: 'Special-category data use' },
  R2B: { key: 'euAiAct.pathStep.R2B', fallback: 'Art. 4a role and scope' },
  R2C: { key: 'euAiAct.pathStep.R2C', fallback: 'Necessity and alternatives' },
  R2D: { key: 'euAiAct.pathStep.R2D', fallback: 'Art. 4a safeguards' },
  R3: { key: 'euAiAct.pathStep.R3', fallback: 'Prohibited practices' },
  R3A: { key: 'euAiAct.pathStep.R3A', fallback: 'NCII/CSAM material' },
  R3B: { key: 'euAiAct.pathStep.R3B', fallback: 'NCII/CSAM actor and trigger' },
  R3C: { key: 'euAiAct.pathStep.R3C', fallback: 'NCII/CSAM safeguards' },
  R3D: { key: 'euAiAct.pathStep.R3D', fallback: 'NCII/CSAM exclusions' },
  R4: { key: 'euAiAct.pathStep.R4', fallback: 'Transparency duties' },
  R4B: { key: 'euAiAct.pathStep.R4B', fallback: 'Art. 50 obviousness exception' },
  R4C: { key: 'euAiAct.pathStep.R4C', fallback: 'Art. 50 law-enforcement exception' },
  R4D: { key: 'euAiAct.pathStep.R4D', fallback: 'Art. 50 obviousness evidence' },
  R5: { key: 'euAiAct.pathStep.R5', fallback: 'Fundamental-rights impact assessment' },
});

/**
 * Resolve the user-facing label for a decision-path question node.
 *
 * @param {string} questionId
 * @param {(key: string, fallback: string) => string} [translate]
 * @returns {string}
 */
export function getDecisionPathStepLabel(questionId, translate = null) {
  const id = String(questionId || '');
  const entry = DECISION_PATH_STEP_LABELS[id];
  if (!entry) return id;

  if (typeof translate === 'function') {
    const translated = translate(entry.key, entry.fallback);
    if (translated && translated !== entry.key) return translated;
  }

  return entry.fallback;
}
