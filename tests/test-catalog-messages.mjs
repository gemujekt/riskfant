#!/usr/bin/env node
// What the check of a catalogue file found, in words: reasons of a refusal and adaptations.
import assert from 'node:assert/strict';
import { validateCatalog } from '../src/data/threats/catalog-validate.js';
import { getDefaultCatalog } from '../src/data/threats/index.js';
import texts from '../src/i18n/ui-v2/risiko.js';
import { catalogErrors, catalogSentence, catalogWarnings } from '../src/ui-v2/modules/risiko/catalog-messages.js';

const say = (lang) => (key, params = {}) => {
  const text = texts[lang][key];
  assert.ok(text, `${lang}: ${key}`);
  return text.replace(/\{(\w+)\}/g, (_, name) => params[name]);
};
const threat = (number, more = {}) => ({ id: `T-${String(number).padStart(3, '0')}`, number, name: `Threat ${number}`, phaseId: 'production', riskType: 'tech', ...more });
const check = (threats) => validateCatalog({ schemaVersion: '3.1', catalogId: 'own', version: '1', threats }, { strict: false });
const reasons = (threats, lang = 'en') => {
  const { items, other } = catalogErrors(check(threats).errors);
  assert.equal(other, 0);
  return items.map((item) => catalogSentence(item, say(lang)));
};
const adapted = (threats, lang = 'en') => catalogWarnings(check(threats).warnings).map((item) => catalogSentence(item, say(lang)));

assert.deepEqual(reasons([threat(1), threat(1)]), ['The identifier T-001 occurs more than once (entry 2).']);
assert.deepEqual(reasons([threat(1), threat(1)], 'de'), ['Die Kennung T-001 kommt mehrfach vor (Eintrag 2).']);
assert.deepEqual(reasons([]), ['The file contains no threat.']);
assert.deepEqual(catalogErrors(validateCatalog('x', { strict: false }).errors).items.map((x) => x.code), ['noCatalog']);
assert.deepEqual(catalogErrors(['Missing required field: schemaVersion.']), { items: [], other: 1 });

const odd = [threat(1, { phaseId: 'mars' }), threat(2), threat(3, { phaseId: 'venus', riskType: 'x' }), threat(0), threat(99999)];
assert.deepEqual(adapted(odd), [
  'Unknown or missing phase, applied as “Production” (entries 1, 3)',
  'Unknown or missing risk type, applied as “Technical” (entry 3)',
  'Number missing, invalid or used twice (entries 4, 5), newly assigned: 4, 5',
]);
assert.match(adapted(Array.from({ length: 8 }, (_, i) => threat(i + 1, { phaseId: '' })), 'de')[0], /Einträge 1, 2, 3, 4, 5 und 3 weitere/);
assert.deepEqual(adapted([threat(1)]), [], 'nothing to say about a complete entry');
assert.deepEqual(catalogWarnings(validateCatalog(structuredClone(getDefaultCatalog()), { strict: false }).warnings), []);
// Every wording exists in both languages.
for (const lang of ['de', 'en'])
  for (const code of ['duplicateId', 'duplicateNumber', 'noObject', 'noThreats', 'noCatalog', 'tooMany', 'phase', 'type', 'number', 'name', 'measures', 'references'])
    assert.doesNotMatch(catalogSentence({ code, entries: [1], values: ['7'] }, say(lang)), /undefined|[{}]/);
console.log('Catalogue messages: ok');
