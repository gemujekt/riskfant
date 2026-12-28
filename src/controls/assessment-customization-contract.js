/**
 * Assessment-bound customization contract.
 *
 * This module deliberately knows nothing about the portfolio template,
 * customization management UI or migrations. It validates only the immutable
 * dependency carried by one assessment:
 *
 *   snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE] ===
 *   autosave.customizationProfile
 *
 * Every supplied copy must be a complete stored profile with a valid canonical
 * SHA-256 fingerprint. A linked threat the assessment's own catalogue lacks is
 * no fault: the application keeps such an assessment, so its files are read as
 * well. Current snapshots carry both copies.
 * A predecessor snapshot with exactly one valid copy can be normalised by
 * deterministically cloning that immutable copy; no global profile or template
 * is consulted. The autosave risk-model stamp must identify the exact reviewed
 * descriptor selected by that profile.
 */

import { KEY_ASSESSMENT_CUSTOMIZATION_PROFILE, AUTOSAVE_KEY } from '../contracts.js';
import {
  getBuildDefaultRiskModel,
  riskModelForProfileStamp,
} from '../data/risk-model/runtime-presets.js';
import { canonicalHashSync } from '../export/integrity.js';
import { resolveAssessmentCustomizationControlReferences } from './assessment-customization-references.js';
import { customizationValidationIdentityContextForAutosave } from './customization-validation-identities.js';
import { verifyStoredCustomizationProfileSync } from './customization-profile.js';

function isRecord(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function parseJsonRecord(value, reason) {
  if (isRecord(value)) return { ok: true, value };
  if (typeof value !== 'string' || !value.trim()) return { ok: false, reason };
  try {
    const parsed = JSON.parse(value);
    return isRecord(parsed) ? { ok: true, value: parsed } : { ok: false, reason };
  } catch (error) {
    return { ok: false, reason, error };
  }
}

export function customizationValidationContextForAssessmentSnapshot(snapshot, options = {}) {
  const source = isRecord(snapshot) ? snapshot : {};
  const autosave = parseJsonRecord(source[AUTOSAVE_KEY], 'invalid-assessment-autosave');
  return customizationValidationIdentityContextForAutosave(
    autosave.ok ? autosave.value : null,
    options,
  );
}

function invalid(reason, details = {}) {
  return {
    ok: false,
    state: 'invalid',
    openable: false,
    reason,
    profile: null,
    ...details,
  };
}

function validateStoredCopy(raw, source, validationContext, present) {
  if (!present) return { present: false, ok: false, profile: null };
  const checked = verifyStoredCustomizationProfileSync(raw, validationContext);
  return checked.ok
    ? { present: true, ok: true, profile: checked.profile }
    : {
        present: true,
        ok: false,
        profile: null,
        source,
        errors: checked.errors || [],
      };
}

function normalizedAssignedSnapshot(
  snapshot,
  autosave,
  profile,
  { outerPresent, embeddedPresent },
) {
  if (outerPresent && embeddedPresent) {
    // Verification of an already complete snapshot is byte preserving. This
    // matters for deterministic fingerprints and ensures a read-only open does
    // not manufacture a local delta merely because JSON property order differs.
    return { snapshot: { ...snapshot }, autosave };
  }
  if (embeddedPresent) {
    return {
      snapshot: {
        ...snapshot,
        [KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]: JSON.stringify(profile),
      },
      autosave,
    };
  }
  const normalizedAutosave = {
    ...autosave,
    customizationProfile: profile,
  };
  return {
    snapshot: {
      ...snapshot,
      [AUTOSAVE_KEY]: JSON.stringify(normalizedAutosave),
    },
    autosave: normalizedAutosave,
  };
}

function verifyControlDependencies(autosave, profile, validationContext) {
  const referenced = resolveAssessmentCustomizationControlReferences(autosave, {
    builtInControlIds: validationContext.builtInControlIds,
  });
  if (!referenced.ok) {
    return invalid('customization-reference-state-invalid', {
      referenceReason: referenced.reason,
    });
  }
  const profileControlIds = new Set((profile?.controls || []).map((control) => control.id));
  const missingControlIds = referenced.controlIds.filter((id) => !profileControlIds.has(id));
  if (missingControlIds.length) {
    return invalid(
      profile
        ? 'customization-controls-outside-profile'
        : 'missing-customization-profile-dependency',
      {
        controlIds: referenced.controlIds,
        missingControlIds,
      },
    );
  }
  return { ok: true, controlIds: referenced.controlIds };
}

function autosaveHasGenericModelValues(autosave) {
  const assessments = autosave?.assessments;
  if (!isRecord(assessments) && !Array.isArray(assessments)) return false;
  return Object.values(assessments).some((entry) =>
    ['shared', 'inherent', 'residual'].some((bucket) => {
      const values = entry?.modelValues?.[bucket];
      // Clearing writes explicit `null` keys; only a finite value is a
      // generic-model value whose meaning depends on the descriptor stamp.
      return (
        isRecord(values) &&
        Object.values(values).some((value) => typeof value === 'number' && Number.isFinite(value))
      );
    }),
  );
}

/**
 * Read and verify the complete per-assessment dependency without mutating the
 * caller-owned snapshot. A predecessor with exactly one valid profile copy is
 * returned as a deterministic two-copy normalisation. Invalid copies, two
 * differing copies, risk-model drift and foreign control references fail
 * closed.
 */
export function verifyAssessmentCustomizationSnapshot(snapshot, options = {}) {
  if (!isRecord(snapshot)) return invalid('invalid-project-snapshot');
  const autosavePresent = Object.hasOwn(snapshot, AUTOSAVE_KEY);
  let autosave = {};
  if (autosavePresent) {
    const parsed = parseJsonRecord(snapshot[AUTOSAVE_KEY], 'invalid-assessment-autosave');
    if (!parsed.ok) return invalid(parsed.reason, { error: parsed.error });
    autosave = parsed.value;
  }

  const validationContext = {
    ...customizationValidationContextForAssessmentSnapshot(snapshot, {
      defaultRegistry: options.defaultIdentityRegistry,
    }),
    allowUnknownThreats: true,
  };
  const outerPresent = Object.hasOwn(snapshot, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE);
  const embeddedPresent = Object.hasOwn(autosave, 'customizationProfile');
  if (!outerPresent && !embeddedPresent) {
    const dependency = verifyControlDependencies(autosave, null, validationContext);
    if (!dependency.ok) return dependency;
    let model = getBuildDefaultRiskModel();
    if (
      autosavePresent &&
      !Object.hasOwn(autosave, 'riskModel') &&
      autosaveHasGenericModelValues(autosave)
    ) {
      // Generic axes are model-defined. Without their immutable descriptor
      // stamp, an existing score cannot safely be interpreted under today's
      // build default, so the read fails closed.
      return invalid('missing-autosave-risk-model-stamp', {
        expectedRiskModelId: model.id,
      });
    }
    if (autosavePresent && Object.hasOwn(autosave, 'riskModel')) {
      try {
        model = riskModelForProfileStamp(null, autosave.riskModel, {
          ...(options.riskModelRegistry ? { registry: options.riskModelRegistry } : {}),
        });
      } catch (error) {
        return invalid('unassigned-risk-model-state-mismatch', {
          expectedRiskModelId: model.id,
          riskModelReason: error?.code || 'risk-model-stamp-mismatch',
          error,
        });
      }
    }
    return {
      ok: true,
      state: 'unassigned',
      openable: true,
      profile: null,
      riskModel: model,
      fingerprint: '',
      snapshot: { ...snapshot },
      migratedSingleCopy: false,
      controlIds: dependency.controlIds,
      ...(options.includeAutosave === true ? { autosave } : {}),
    };
  }

  const outer = validateStoredCopy(
    snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE],
    'outer-profile',
    validationContext,
    outerPresent,
  );
  if (outerPresent && !outer.ok) {
    return invalid('invalid-customization-profile-dependency', {
      outer,
      embeddedPresent,
    });
  }
  const embedded = validateStoredCopy(
    autosave.customizationProfile,
    'embedded-profile',
    validationContext,
    embeddedPresent,
  );
  if (embeddedPresent && !embedded.ok) {
    return invalid('invalid-embedded-customization-profile', { outer, embedded });
  }

  let outerCanonical;
  let embeddedCanonical;
  try {
    outerCanonical = outerPresent ? canonicalHashSync(outer.profile) : '';
    embeddedCanonical = embeddedPresent ? canonicalHashSync(embedded.profile) : '';
  } catch (error) {
    return invalid('customization-profile-canonicalization-failed', { error });
  }
  if (outerPresent && embeddedPresent && outerCanonical !== embeddedCanonical) {
    return invalid('customization-profile-dependency-mismatch', {
      outerFingerprint: outer.profile.provenance?.fingerprint || '',
      embeddedFingerprint: embedded.profile.provenance?.fingerprint || '',
    });
  }

  const profile = outerPresent ? outer.profile : embedded.profile;
  let model;
  try {
    model = riskModelForProfileStamp(profile, autosave.riskModel, {
      ...(options.riskModelRegistry ? { registry: options.riskModelRegistry } : {}),
    });
  } catch (error) {
    return invalid('risk-model-state-mismatch', {
      expectedRiskModelId: profile?.riskConfiguration?.presetId || getBuildDefaultRiskModel().id,
      stampedRiskModelId: autosave.riskModel?.id || '',
      riskModelReason: error?.code || 'risk-model-stamp-mismatch',
      error,
    });
  }

  const dependency = verifyControlDependencies(autosave, profile, validationContext);
  if (!dependency.ok) return dependency;

  const normalized = normalizedAssignedSnapshot(snapshot, autosave, profile, {
    outerPresent,
    embeddedPresent,
  });
  const canonical = outerCanonical || embeddedCanonical;
  return {
    ok: true,
    state: 'assigned',
    openable: true,
    profile,
    riskModel: model,
    fingerprint: profile.provenance?.fingerprint || '',
    outerCanonical: canonical,
    embeddedCanonical: canonical,
    snapshot: normalized.snapshot,
    migratedSingleCopy: outerPresent !== embeddedPresent,
    migrationSource: outerPresent !== embeddedPresent ? (outerPresent ? 'outer' : 'embedded') : '',
    controlIds: dependency.controlIds,
    ...(options.includeAutosave === true ? { autosave: normalized.autosave } : {}),
  };
}

/**
 * Construct the canonical two-copy snapshot of a portable combined file. The
 * input profile is still fully verified by
 * verifyAssessmentCustomizationSnapshot; this function never enriches, repairs
 * or falls back to a global template.
 */
export function buildAssessmentCustomizationSnapshotPair(autosaveBlob, options = {}) {
  if (!isRecord(autosaveBlob)) return invalid('invalid-assessment-autosave');
  const autosave = { ...autosaveBlob };
  const snapshot = { [AUTOSAVE_KEY]: JSON.stringify(autosave) };
  if (Object.hasOwn(autosave, 'customizationProfile')) {
    snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE] = JSON.stringify(autosave.customizationProfile);
  }
  const verified = verifyAssessmentCustomizationSnapshot(snapshot, {
    ...options,
    includeAutosave: true,
  });
  return verified.ok
    ? { ...verified, snapshot: verified.snapshot, autosave: verified.autosave }
    : verified;
}
