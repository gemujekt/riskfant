/**
 * @file Name of the obligation or GDPR checkpoint a measure is linked to.
 * @module src/measures/measure-link-name
 */

import { getEuAiActLocalizedObligation } from '../data/eu-ai-act/locale-apply.js';
import { gdprCheckpointLabelKey } from '../export/gdpr-findings.js';
import { noDots } from '../ui-v2/lib/dom.js';
import { uiText } from '../ui-v2/modules/kivo/display.js';

/**
 * Register and CSV file show the name that the EU AI Act Check and the GDPR Check show, so their text
 * rules apply here as well. Unknown ids have no name; the caller then shows the kind of link only,
 * never the id.
 * @param {{type: string, obligationId?: string, flagId?: string}} link
 * @param {{lang: string, translate: (key: string) => string}} options
 * @returns {string}
 */
export function measureLinkName(link, { lang, translate }) {
  let name = '';
  if (link?.type === 'euAiActObligation')
    name = uiText(noDots(getEuAiActLocalizedObligation(link.obligationId, lang)?.title || ''), lang);
  else if (link?.type === 'gdprCheckpoint') name = checkpointName(link.flagId, translate);
  // The CSV file takes plain spaces; the interface sets its own no-break spaces.
  return name.replace(/\u2060/g, '').replace(/[\u00a0\u202f]/g, ' ');
}

/** `gdpr.flag.*` is the one wording: checkpoint list, register, PDF, Word and CSV read it. */
function checkpointName(flagId, translate) {
  const key = gdprCheckpointLabelKey(flagId);
  const text = key ? translate(key) : '';
  return text && text !== key ? noDots(text.replace(/\.$/, '')) : '';
}
