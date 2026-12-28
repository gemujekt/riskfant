#!/usr/bin/env node
// Texts of the system overview (keys v2.uebersicht.*): every code of the next step, of the cards and of
// the release state has its wording in both languages, with the values the rules hand over.
// Run: node tests/test-uebersicht-texts.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import messages from '../src/i18n/ui-v2/uebersicht.js';
import dsgvo from '../src/i18n/ui-v2/dsgvo.js';
import kivo from '../src/i18n/ui-v2/kivo.js';

const rules = readFileSync(new URL('../src/oversight/next-step.js', import.meta.url), 'utf8');
const N = ['one', 'other'];
const STEPS = {
  assessment: N, ineffective: N, review: N, evidence: N, evidenceExpired: N, decisionExpired: N, decisionSuperseded: N,
  decision: ['high.one', 'high.other', 'critical.one', 'critical.other', 'mixed.other'],
  reviewComplete: null, euAiAct: null, gdpr: null, release: null, releaseConditional: null, releaseChanged: null, releaseFree: null, prohibited: null, rating: N,
  releaseDue: null, releaseReviewed: null, refused: null, refusedChanged: null, report: null, reportConditional: null,
};
const CARDS = {
  decide: ['later', 'open', 'done', 'none'],
  prove: ['later', 'ineffective', 'open', 'weak', 'done', 'none'],
  keep: ['later', 'open', 'complete', 'due', 'date', 'none'],
};
// A new code of the rules needs its entry above.
const codes = new Set([...rules.matchAll(/own\(\s*'([A-Za-z]+)'/g)].map((m) => m[1]));
for (const code of codes) assert.ok(code in STEPS, `step code ${code} is covered`);
for (const [, id, code] of rules.matchAll(/card\('(\w+)', '(\w+)'/g)) assert.ok(CARDS[id].includes(code), `card ${id}.${code} is covered`);

const { de, en } = messages;
assert.deepEqual(Object.keys(de).sort(), Object.keys(en).sort(), 'same keys in both languages');
const wanted = ['v2.uebersicht.path.title', 'v2.uebersicht.tile.results'];
for (const [code, forms] of Object.entries(STEPS)) {
  wanted.push(`v2.uebersicht.label.${code}`);
  for (const form of forms || ['']) wanted.push(`v2.uebersicht.step.${code}${form && `.${form}`}`);
}
for (const [id, list] of Object.entries(CARDS)) {
  wanted.push(`v2.uebersicht.card.${id}.title`, `v2.uebersicht.card.${id}.hint`);
  for (const code of list) wanted.push(`v2.uebersicht.card.${id}.${code}.pill`, `v2.uebersicht.card.${id}.${code}.text`);
}
wanted.push(...['decide.open', 'prove.open', 'prove.ineffective'].map((x) => `v2.uebersicht.card.${x}.textOne`));
for (const state of ['none', 'refused', 'changed', 'barred', 'decisionEnded', 'dutyOpen', 'evidenceEnded', 'due', 'conditional', 'released']) wanted.push(`v2.uebersicht.release.${state}`);
for (const [lang, dict] of Object.entries({ de, en })) {
  for (const key of wanted) assert.ok(dict[key], `${lang}: ${key}`);
  for (const [key, text] of Object.entries(dict)) {
    assert.doesNotMatch(text, /·| [–—] |!|\bneu(es|e)? Funktion/, `${lang}: ${key} follows the text rules`);
    const values = (text.match(/\{\w+\}/g) || []).sort();
    assert.deepEqual(values, ((lang === 'de' ? en : de)[key].match(/\{\w+\}/g) || []).sort(), `${key}: same values in both languages`);
  }
  // A count in the plural is named; the title of the measure is named when there is one measure.
  for (const [code, forms] of Object.entries(STEPS))
    for (const form of forms || []) assert.equal(dict[`v2.uebersicht.step.${code}.${form}`].includes('{n}'), form.endsWith('other') && code !== 'assessment', `${lang}: ${code}.${form}`);
  assert.match(dict['v2.uebersicht.step.ineffective.one'], /\{title\}/);
  for (const code of ['report', 'reportConditional']) assert.match(dict[`v2.uebersicht.step.${code}`], /\{date\}/);
}
// The report is only named where the ranking ends.
for (const [key, text] of Object.entries(de)) if (/Bericht/.test(text)) assert.match(key, /\.report/, `${key} does not propose the report`);
// Nor do the legal modules propose it as their own next step.
for (const [lang, word] of [['de', /Bericht (exportieren|erstellen)|Erstellen Sie .*Bericht/], ['en', /(export|create) the report/i]])
  for (const [key, text] of Object.entries({ ...kivo[lang], ...dsgvo[lang] }))
    if (/^v2\.(kivo|dsgvo)\.next\./.test(key)) assert.doesNotMatch(text, word, `${lang}: ${key} does not propose the report`);
console.log(`Texts of the overview: ${wanted.length} keys in two languages ok`);
