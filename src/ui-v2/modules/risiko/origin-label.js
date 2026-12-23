// Origin label of an assessment panel ("Herkunft: …").
// ONE mapping from the stored value origin (domain-core ASSESSMENT_ORIGINS) to the visible label.
// A value without origin is the user's own entry; an unknown value never reaches the interface as
// a raw internal key.
import { t } from '../../lib/rkf.js';

/** i18n key per stored origin. Guarded by a test against ASSESSMENT_ORIGINS. */
export const ORIGIN_LABEL_KEYS = Object.freeze({
  user: 'v2.risiko.origin.user',
  'inherent-copy': 'v2.risiko.origin.inherentCopy',
});

/** Visible label of a stored origin (the user's own entry for none or an unknown value). */
export function originLabel(origin) {
  return t(ORIGIN_LABEL_KEYS[origin] || ORIGIN_LABEL_KEYS.user);
}
