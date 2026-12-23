// A planned measure of the portfolio profile: recognised by its ID, titled in the active language while
// the profile holds it, afterwards with the stored text; catalogue measures are never mistaken for one.
import assert from 'node:assert/strict';
import { profileControlIdOf, profileControlTitle } from '../src/data/threats/profile-control.js';
import { resolvePlannedMeasureText } from '../src/export/catalog-measure-text.js';
import { measureDisplayTitle } from '../src/measures/measure-display-title.js';

const ID = 'consultant.example.monitoring-hardening';
const item = { source: 'custom', text: 'Gespeichert', controlId: ID };
const threat = { id: 'T-001', recommendedMitigations: [] };
const measure = { title: 'Monitoring-Härtung', origin: { type: 'threat', catalogMitigationId: ID } };

assert.equal(profileControlIdOf(item), ID);
assert.equal(profileControlIdOf({ source: 'custom', text: 'x', controlId: 'T-001.mit.1' }), '');
assert.equal(profileControlIdOf({ source: 'recommended', text: 'x', controlId: ID }), '');
assert.equal(profileControlIdOf({ source: 'custom', text: 'x' }), '');

// no profile: the stored text stays
assert.equal(profileControlTitle(ID, 'de'), '');
assert.equal(resolvePlannedMeasureText(item, threat, 'en'), 'Gespeichert');
assert.equal(measureDisplayTitle(measure, 'en'), 'Monitoring-Härtung');

const titles = { de: 'Monitoring-Härtung', en: 'Monitoring hardening' };
globalThis.__rkfCustomizationRuntime = {
  getControlPresentation: (id, lang) => (id === ID ? { id, title: titles[lang] } : null),
};
assert.equal(resolvePlannedMeasureText(item, threat, 'de'), titles.de);
assert.equal(resolvePlannedMeasureText(item, threat, 'en'), titles.en);
assert.equal(measureDisplayTitle(measure, 'en'), titles.en);
assert.equal(measureDisplayTitle({ ...measure, title: 'Eigener Titel' }, 'en'), 'Eigener Titel');
delete globalThis.__rkfCustomizationRuntime;
console.log('test-profile-measures: ok');
