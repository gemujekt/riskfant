// Links of a measure to an obligation or a GDPR checkpoint carry the name that the EU AI Act Check and
// the GDPR Check show. A link the application does not know has no name, so its internal id never
// appears.
import assert from 'node:assert/strict';
import { measureLinkName } from '../src/measures/measure-link-name.js';
import { OBLIGATIONS_CATALOG } from '../src/data/eu-ai-act/obligations.js';
import { getEuAiActLocalizedObligation } from '../src/data/eu-ai-act/locale-apply.js';
import { GDPR_CHECKPOINT_LABEL_KEYS } from '../src/export/gdpr-findings.js';
import { noDots } from '../src/ui-v2/lib/dom.js';
import { setLanguage, t } from '../src/ui-v2/lib/rkf.js';
import { uiText } from '../src/ui-v2/modules/kivo/display.js';

const obligation = (obligationId) => ({ type: 'euAiActObligation', obligationId });
const checkpoint = (flagId) => ({ type: 'gdprCheckpoint', flagId });
const obligationIds = Object.keys(OBLIGATIONS_CATALOG);
const checkpointIds = Object.keys(GDPR_CHECKPOINT_LABEL_KEYS);
assert.ok(obligationIds.length && checkpointIds.length);

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  // The GDPR Check builds its labels once, in the language set at that time.
  const { FLAG_BY_ID } = await import(`../src/ui-v2/modules/dsgvo/engine.js?lang=${lang}`);
  const name = (link) => measureLinkName(link, { lang, translate: t });
  // The interface applies its text rules to every text it shows.
  const same = (link, shown) => {
    assert.ok(name(link), `${lang}: ${JSON.stringify(link)} has no name`);
    assert.equal(noDots(name(link)), shown);
    assert.doesNotMatch(name(link), /[\u00a0\u202f\u2060\u2014]|\.$/);
  };
  for (const id of obligationIds)
    same(obligation(id), noDots(uiText(noDots(getEuAiActLocalizedObligation(id, lang).title), lang)));
  for (const id of checkpointIds) same(checkpoint(id), noDots(FLAG_BY_ID.get(id).label));

  for (const link of [
    obligation('notInTheCatalogue'),
    obligation('constructor'),
    checkpoint('not-a-checkpoint'),
    checkpoint('constructor'),
    { type: 'threat', threatId: 9 },
  ])
    assert.equal(name(link), '');
}

setLanguage('de');
const de = { lang: 'de', translate: t };
assert.equal(measureLinkName(obligation('providerHighRisk'), de), 'Anbieterpflichten: Hochrisiko-KI-System');
assert.equal(measureLinkName(checkpoint('art6-no-basis'), de), 'Keine Rechtsgrundlage nach Art. 6 identifiziert');
setLanguage('en');
const en = { lang: 'en', translate: t };
assert.equal(measureLinkName(checkpoint('art6-no-basis'), en), 'No legal basis under Art. 6 identified');
console.log(`measure link names: ok (${obligationIds.length} obligations, ${checkpointIds.length} checkpoints)`);
