/**
 * Semantic comparison for the explicit assessment-profile assignment dialog.
 * Import-time provenance is deliberately excluded: a profile version,
 * publisher or guidance-only update re-stamps every control with the profile
 * fingerprint but does not change the control's professional content.
 */

function semanticControlPayload(control) {
  if (!control || typeof control !== 'object') return control;
  const { provenance: _provenance, reviewStatus: _reviewStatus, ...content } = control;
  return content;
}

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.keys(value)
      .sort()
      .map((key) => [key, canonicalize(value[key])]),
  );
}

function semanticallyEqual(left, right) {
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right));
}

function changedEntryCount(beforeEntries, afterEntries) {
  const before = new Map(beforeEntries);
  const after = new Map(afterEntries);
  let added = 0;
  let removed = 0;
  let changed = 0;
  for (const [id, value] of after) {
    if (!before.has(id)) added += 1;
    else if (!semanticallyEqual(before.get(id), value)) changed += 1;
  }
  for (const id of before.keys()) {
    if (!after.has(id)) removed += 1;
  }
  return { added, removed, changed };
}

export function summarizeCustomizationProfileChanges(currentProfile, targetProfile) {
  const before = currentProfile && typeof currentProfile === 'object' ? currentProfile : null;
  const target = targetProfile && typeof targetProfile === 'object' ? targetProfile : {};
  const controls = changedEntryCount(
    (Array.isArray(before?.controls) ? before.controls : []).map((control) => [
      String(control?.id || ''),
      semanticControlPayload(control),
    ]),
    (Array.isArray(target.controls) ? target.controls : []).map((control) => [
      String(control?.id || ''),
      semanticControlPayload(control),
    ]),
  );
  const guidance = changedEntryCount(
    Object.entries(before?.guidanceOverrides || {}),
    Object.entries(target.guidanceOverrides || {}),
  );
  const beforeRiskModelId = before?.riskConfiguration?.presetId || '';
  const targetRiskModelId = target.riskConfiguration?.presetId || '';
  return {
    controls,
    guidance,
    beforeRiskModelId,
    targetRiskModelId,
    riskModelChanged: beforeRiskModelId !== targetRiskModelId,
  };
}
