/** Pure identity grammar. Shared scanners must not load profile-management
 * or risk-preset runtimes just to recognise a persisted control reference. */
export const MAX_CUSTOMIZATION_CONTROL_ID_LENGTH = 120;
const NAMESPACED_ID_RE = /^[a-z][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)+$/;

export function isValidCustomizationProfileId(value) {
  return typeof value === 'string' && NAMESPACED_ID_RE.test(value);
}

export function isValidCustomizationControlId(value, profileId = '') {
  if (
    typeof value !== 'string' ||
    value.length > MAX_CUSTOMIZATION_CONTROL_ID_LENGTH ||
    !NAMESPACED_ID_RE.test(value)
  )
    return false;
  const expected = String(profileId || '').trim();
  if (expected)
    return (
      isValidCustomizationProfileId(expected) &&
      value.startsWith(`${expected}.`) &&
      value.length > expected.length + 1
    );
  const boundary = value.lastIndexOf('.');
  return boundary > 0 && isValidCustomizationProfileId(value.slice(0, boundary));
}
