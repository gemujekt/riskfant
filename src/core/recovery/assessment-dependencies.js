/** Recovery dependency verification is always available. Only the
 * immutable profile playback contract is optional; management UI is never
 * imported. A fixed model/module configuration rejects unsupported dependencies without
 * pulling in alternate model presets or silently stripping their content. */
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../../contracts.js';
import { getActiveRiskModel } from '../../data/risk-model/index.js';
import { riskModelStampMatches } from '../../data/risk-model/fingerprint.js';
import { customizationValidationIdentityContextForAutosave } from '../../controls/customization-validation-identities.js';
import { resolveAssessmentCustomizationControlReferences } from '../../controls/assessment-customization-references.js';


export function verifyFixedRecoveryDependencies(snapshot, model = getActiveRiskModel()) {
  let autosave;
  try {
    autosave = JSON.parse(snapshot[AUTOSAVE_KEY] || '{}');
  } catch {
    return { ok: false, reason: 'invalid-assessment-autosave' };
  }
  if (
    Object.hasOwn(snapshot, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE) ||
    Object.hasOwn(autosave, 'customizationProfile')
  ) {
    return { ok: false, reason: 'recovery-profile-not-supported' };
  }
  const context = customizationValidationIdentityContextForAutosave(autosave);
  const references = resolveAssessmentCustomizationControlReferences(autosave, {
    builtInControlIds: context.builtInControlIds,
  });
  if (!references.ok || references.controlIds.length)
    return { ok: false, reason: 'recovery-control-dependency-invalid' };
  const evaluations = Object.values(autosave.assessments || {});
  const genericValues = evaluations.some((entry) =>
    ['shared', 'inherent', 'residual'].some(
      // Explicit `null` keys (cleared axes) are no generic-model values.
      (bucket) =>
        entry?.modelValues?.[bucket] &&
        typeof entry.modelValues[bucket] === 'object' &&
        Object.values(entry.modelValues[bucket]).some(
          (value) => typeof value === 'number' && Number.isFinite(value),
        ),
    ),
  );
  if (Object.hasOwn(autosave, 'riskModel')) {
    if (!riskModelStampMatches(autosave.riskModel, model)) {
      return { ok: false, reason: 'recovery-risk-model-incompatible' };
    }
  } else if (genericValues || (evaluations.length && model.id !== 'riskfant-default')) {
    return { ok: false, reason: 'missing-autosave-risk-model-stamp' };
  }
  return { ok: true, snapshot: { ...snapshot }, migratedSingleCopy: false };
}

/** Caller first bounds and validates the snapshot's JSON and module content. */
export async function verifyRecoveryDependencies(snapshot) {
  const { verifyAssessmentCustomizationSnapshot } =
    await import('../../controls/assessment-customization-contract.js');
  return verifyAssessmentCustomizationSnapshot(snapshot);
}
