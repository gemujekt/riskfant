/**
 * @file core/threat-profile-selection.js
 *
 * Runtime-only view state for system-type based threat selection.
 *
 * The selection intentionally lives outside the catalogue basis: applying a
 * profile changes which threats are active in the assessment UI, but must not
 * replace `threatCatalog` / `baseCatalog` in autosave or exports.
 */

let activeSelection = null;

function cloneJson(value) {
  if (value == null) return value;
  try { return JSON.parse(JSON.stringify(value)); } catch { return value; }
}

function threatStableId(threat, idx = 0) {
  // Prefer a stable string id (e.g. "T-001"). Normalized catalog threats (see
  // compare-service.normalizeCatalogThreat) carry the numeric number in `id`
  // and the stable id in `stableId`; without this fallback the profile-visibility
  // check would compare a number against the "T-xxx" selection set and hide every
  // threat (breaking the comparison's current side).
  if (typeof threat?.id === 'string' && threat.id) return threat.id;
  if (typeof threat?.stableId === 'string' && threat.stableId) return threat.stableId;
  const number = Number(threat?.number) || (typeof threat?.id === 'number' ? threat.id : 0) || (idx + 1);
  return `T-${String(number).padStart(3, '0')}`;
}

function compactResult(profileResult) {
  if (!profileResult || typeof profileResult !== 'object') return null;
  const result = profileResult.result && typeof profileResult.result === 'object'
    ? profileResult.result
    : profileResult;
  const included = Array.isArray(result.includedThreatIds)
    ? result.includedThreatIds
    : [];
  const optional = Array.isArray(result.optionalThreatIds)
    ? result.optionalThreatIds
    : [];
  const hidden = Array.isArray(result.hiddenThreatIds)
    ? result.hiddenThreatIds
    : [];
  if (!included.length && !optional.length && !hidden.length) return null;

  return {
    schemaVersion: result.schemaVersion || 1,
    version: result.version || profileResult.version || '',
    source: result.source || profileResult.source || 'threat-profile-selection',
    selectedSystemTypes: Array.isArray(result.selectedSystemTypes)
      ? result.selectedSystemTypes.slice()
      : [],
    profileIds: Array.isArray(result.profileIds) ? result.profileIds.slice() : [],
    profileLabels: Array.isArray(result.profileLabels) ? result.profileLabels.slice() : [],
    counts: result.counts ? cloneJson(result.counts) : null,
    includedThreatIds: included.slice(),
    optionalThreatIds: optional.slice(),
    hiddenThreatIds: hidden.slice(),
    threatDecisions: Array.isArray(result.threatDecisions) ? cloneJson(result.threatDecisions) : [],
    manualOverrides: result.manualOverrides && typeof result.manualOverrides === 'object'
      ? cloneJson(result.manualOverrides)
      : {},
  };
}

function normalizeSelection(profileDto) {
  if (!profileDto || typeof profileDto !== 'object') return null;
  const result = compactResult(profileDto);
  if (!result) return null;
  const applied = profileDto.applied === false ? false : true;
  const appliedAt = profileDto.appliedAt
    || profileDto.selection?.appliedAt
    || profileDto.result?.appliedAt
    || profileDto.updatedAt
    || (applied ? new Date().toISOString() : null);

  return {
    schemaVersion: Math.max(2, Number(profileDto.schemaVersion) || 2),
    version: result.version,
    source: profileDto.source || result.source || 'threat-profile-selection',
    applied,
    appliedAt,
    sourceCatalog: profileDto.sourceCatalog ? cloneJson(profileDto.sourceCatalog) : null,
    result,
    // Flat shape for export and filter call sites.
    selectedSystemTypes: result.selectedSystemTypes.slice(),
    profileIds: result.profileIds.slice(),
    profileLabels: result.profileLabels.slice(),
    counts: result.counts ? cloneJson(result.counts) : null,
    includedThreatIds: result.includedThreatIds.slice(),
    optionalThreatIds: result.optionalThreatIds.slice(),
    hiddenThreatIds: result.hiddenThreatIds.slice(),
    threatDecisions: Array.isArray(result.threatDecisions) ? cloneJson(result.threatDecisions) : [],
    manualOverrides: cloneJson(result.manualOverrides || {}),
  };
}

export function setActiveThreatProfileSelection(profileDto) {
  activeSelection = normalizeSelection(profileDto);
  return getActiveThreatProfileSelection();
}

export function clearActiveThreatProfileSelection() {
  activeSelection = null;
}

export function getActiveThreatProfileSelection() {
  return activeSelection ? cloneJson(activeSelection) : null;
}

export function isThreatVisibleByActiveProfile(threat, idx = 0, selection = activeSelection) {
  if (!selection?.applied) return true;
  const result = selection.result && typeof selection.result === 'object'
    ? selection.result
    : selection;
  const visibleIds = new Set([
    ...(result.includedThreatIds || []),
    ...(result.optionalThreatIds || []),
  ]);
  return visibleIds.has(threatStableId(threat, idx));
}

export function filterThreatsByActiveProfile(threats, selection = activeSelection) {
  if (!Array.isArray(threats)) return [];
  if (!selection?.applied) return threats.slice();
  return threats.filter((threat, idx) => isThreatVisibleByActiveProfile(threat, idx, selection));
}
