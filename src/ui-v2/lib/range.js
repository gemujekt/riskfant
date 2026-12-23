// Ranges the interface composes from numbers ("Niedrig 0 bis 5", "Risikohöhe 6 bis 7") read in words,
// never with an en dash. Literal legal citations from the content packages
// ("Art. 15–18") are a documented exception and stay as the package writes them.
// Guarded by tests.
import { t } from '../../core/i18n.js';

/** The connecting word of a range in the interface language ("bis" / "to"). */
export const rangeWord = () => t('v2.views.range.word');

/** "0 bis 5" / "0 to 5"; a single value when both ends are equal. */
export const rangeText = (min, max) => (min === max ? String(min) : `${min} ${rangeWord()} ${max}`);
