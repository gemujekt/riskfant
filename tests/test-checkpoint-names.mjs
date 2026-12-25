// A GDPR checkpoint has one name: the checkpoint list, the register, PDF, Word and CSV show the same
// words. The reports read `gdpr.flag.*`; a second wording for the interface would drift apart from it.
// The same holds for the titles of the recommended actions (`gdpr.action.*`).
import assert from 'node:assert/strict';
import { measureLinkName } from '../src/measures/measure-link-name.js';
import { GDPR_CHECKPOINT_LABEL_KEYS } from '../src/export/gdpr-findings.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { ACTIONS, actionI18nKey } from '../src/data/dsgvo/actions.js';
import { noDots } from '../src/ui-v2/lib/dom.js';
import { setLanguage, t } from '../src/ui-v2/lib/rkf.js';

const plain = (text) => text.replace(/\u2060/g, '').replace(/[\u00a0\u202f]/g, ' ').replace(/\.$/, '');
const EXPECTED = {
  de: {
    'art22-safeguards-missing': 'Schutzmaßnahmen nach Art. 22 Abs. 2 lit. b oder Abs. 3 fehlen',
    'art6-no-basis': 'Keine Rechtsgrundlage nach Art. 6 identifiziert',
    'processor-role-gap': 'Pflichten als Auftragsverarbeiter nicht dokumentiert',
    'retention-deletion-gap': 'Speicher- und Löschfristen fehlen',
  },
  en: {
    'art22-safeguards-missing': 'Safeguards under Art. 22(2)(b) or (3) missing',
    'art6-no-basis': 'No legal basis under Art. 6 identified',
    'processor-role-gap': 'Processor duties not documented',
    'retention-deletion-gap': 'Retention and deletion periods missing',
  },
};
const ACTION_TITLES = {
  de: { 29: 'Sonderprüfung nach Art. 22 Abs. 4 durchführen', 30: 'Datenschutzfreundliche Voreinstellungen nachschärfen' },
  en: { 29: 'Perform the special check under Art. 22(4)', 30: 'Tighten privacy by default' },
};
for (const lang of ['de', 'en']) {
  setLanguage(lang);
  for (const action of ACTIONS) {
    const tKey = actionI18nKey(action, 't');
    assert.ok(tKey && t(tKey) !== tKey, `${lang}: ${tKey} has no text`);
    for (const second of [tKey, `v2.dsgvo.app.${tKey}`])
      assert.ok(!Object.hasOwn(UI_V2_MESSAGES[lang], second), `${lang}: second wording ${second}`);
  }
  for (const [n, title] of Object.entries(ACTION_TITLES[lang])) assert.equal(t(`gdpr.action.${n}t`), title);
  const { FLAG_BY_ID } = await import(`../src/ui-v2/modules/dsgvo/engine.js?names=${lang}`);
  const names = new Map();
  for (const [id, key] of Object.entries(GDPR_CHECKPOINT_LABEL_KEYS)) {
    const report = t(key);
    assert.notEqual(report, key, `${lang}: ${key} has no text`);
    assert.equal(plain(noDots(FLAG_BY_ID.get(id).label)), plain(report), `${lang}: list and report, ${id}`);
    assert.equal(plain(measureLinkName({ type: 'gdprCheckpoint', flagId: id }, { lang, translate: t })), plain(report));
    for (const second of [key, `v2.dsgvo.app.${key}`])
      assert.ok(!Object.hasOwn(UI_V2_MESSAGES[lang], second), `${lang}: second wording ${second}`);
    assert.ok(!names.has(report), `${lang}: ${id} and ${names.get(report)} share a name`);
    names.set(report, id);
  }
  for (const [id, name] of Object.entries(EXPECTED[lang]))
    assert.equal(t(GDPR_CHECKPOINT_LABEL_KEYS[id]), name);
}
console.log(`checkpoint names: ok (${Object.keys(GDPR_CHECKPOINT_LABEL_KEYS).length} checkpoints, ${ACTIONS.length} actions)`);

// Both languages ask the same about the retention periods, so the same answer means the same.
setLanguage('de');
assert.equal(t('gdpr.q.nachweis1b'), 'Sind konkrete Speicher- und Löschfristen definiert und technisch umgesetzt?');
setLanguage('en');
assert.equal(
  t('gdpr.q.nachweis1b'),
  'Are specific retention and deletion periods defined and technically implemented?',
);
