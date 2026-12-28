// Whether an entry of the workspace list may be removed or reused, with the profile of the portfolio.
import { exportCustomizationProfile } from '../../../controls/control-library-store.js';
import { isUntouched } from './rules.js';

/** isUntouched() of rules.js for an entry of store.assessments(). */
export async function isUntouchedAssessment(item) {
  if (!item?.doc?.customizationProfile) return isUntouched(item);
  const preset = await exportCustomizationProfile({ scope: 'portfolio' }).catch(() => null);
  return isUntouched(item, preset?.ok ? preset.profile : null);
}
