// English texts of the product read in US spelling, in the interface and in every report. Official
// titles, German text and the input of the user keep their wording.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { usSpelling } from '../src/utils/us-spelling.js';
import { setLanguage } from '../src/core/i18n.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { registerVerbatimSource } from '../src/core/verbatim-text.js';
import { exportText, sealedExportText } from '../src/export/export-text-rules.js';
import { normalizeExportText } from '../src/export/tabular-text.js';
import { unsealVerbatim } from '../src/core/verbatim-text.js';
import { noDots } from '../src/ui-v2/lib/dom.js';

const rules = {
  interface: noDots,
  document: (s) => exportText(s, 'en'),
  pdf: (s) => unsealVerbatim(sealedExportText(sealedExportText(s, 'en'), 'en')),
  table: (s) => normalizeExportText(s, 'en'),
};
setLanguage('en');
const everywhere = (text, expected) => {
  assert.equal(usSpelling(text), expected);
  for (const [name, rule] of Object.entries(rules)) assert.equal(rule(text), expected, `${name}: ${text}`);
};

for (const [text, expected] of [
  ['Risk to the organisation', 'Risk to the organization'],
  ['Unauthorised access and misbehaviour', 'Unauthorized access and misbehavior'],
  ['Analysing and analysed artefacts', 'Analyzing and analyzed artifacts'],
  ['Randomised, unlabelled and mislabelled data', 'Randomized, unlabeled and mislabeled data'],
  ['A grey area that people practise', 'A gray area that people practice'],
  ['Recognisably neutralised; equalise, formalise, publicise', 'Recognizably neutralized; equalize, formalize, publicize'],
  ['It identifies and analyses known risks', 'It identifies and analyzes known risks'],
  ['Licence terms, data minimisation, behavioural data', 'License terms, data minimization, behavioral data'],
  ['Debt counselling is trialled by the labeller', 'Debt counseling is trialed by the labeler'],
])
  everywhere(text, expected);

// Words that only look alike.
for (const text of [
  'Exercise your expertise; revise, advise, supervise, compromise and otherwise raise promises',
  'Controlled, installed, filled and billed; a precise premise; four hours of our tour',
  'Risk analyses of the enterprise',
])
  everywhere(text, text);

// Official titles and proper names of the references.
const evidence = JSON.parse(
  fs.readFileSync(new URL('../src/data/threats/reference-evidence.json', import.meta.url), 'utf8'),
);
const titles = [
  ...Object.values(evidence.references).map((r) => r.officialTitle),
  ...Object.values(evidence.documents).map((d) => d.title),
  'Organisation for Economic Co-operation and Development',
  'EDPB Guidelines 02/2026 on anonymisation',
].filter((title) => typeof title === 'string' && title);
for (const title of titles) {
  assert.equal(usSpelling(title), title);
  const text = `See “${title}” and the organisation`;
  assert.equal(usSpelling(text), `See “${title}” and the organization`);
}

// German text in an English document.
const german = 'Die Organisation und das Programm der Analyse';
assert.equal(usSpelling(german), german);

// Input of the user, also inside a sentence and through the repeated passes of the PDF writer.
const inputs = ['Labour Authorisation Programme', 'organised by J. Organiser', 'Colour Centre'];
// The copy of the catalogue in a comparison baseline holds "organisation" as a technical value.
const baselineCatalog = [{ cause: { actors: ['organisation'], weakness: 'organisational' }, harm: { affectedParties: ['organisation'] } }];
registerVerbatimSource(() => [
  { project: { name: inputs[0] }, notes: inputs.slice(1), compare: { baselineData: { baselineCatalog } } },
]);
everywhere('Rules of the organisation', 'Rules of the organization');
for (const input of inputs)
  for (const [name, rule] of Object.entries(rules)) {
    assert.equal(rule(input), input, name);
    assert.equal(rule(`The organisation uses ${input} today`), `The organization uses ${input} today`, name);
  }

// No English text of the product is left in British spelling.
const texts = Object.entries(en);
const collect = (value, path, english) => {
  if (typeof value === 'string') english && texts.push([path, value]);
  else if (value && typeof value === 'object')
    for (const [key, entry] of Object.entries(value))
      collect(entry, `${path}.${key}`, key === 'en' || (english && key !== 'de'));
};
for (const file of [
  'catalog',
  'reference-evidence',
  'mitigation-info-details',
  'mitigation-former-labels',
  'threat-relation-rationales',
])
  collect(
    JSON.parse(fs.readFileSync(new URL(`../src/data/threats/${file}.json`, import.meta.url), 'utf8')),
    file,
    false,
  );
for (const area of Object.values(UI_V2_MESSAGES.en)) texts.push(['ui', area]);
assert.ok(texts.length > 10000, String(texts.length));
const BRITISH =
  /\b(?!compromis|enterpris|exercis|expertis|advis|revis|supervis|otherwis|likewis|stepwis|disguis|concis|precis|premis|promis|rais|aris|ris|comprom|advertis|surpris|franchis|cris|wis|nois|pris|paradis|merchandis|televis|improvis|compris|devis|excis|demis|despis|incis|treatis|noise|appris|chastis|circumcis|poise|dis|flow|unsupervis)[a-z]+is(?:e[sd]?|ing|ations?|able)\b|(?:behaviour|colour|favour|honour|labour|rigour|licence|defence|offence|catalogue|artefact|labell|modell(?!s?\b)|cancell(?!ation))|\bfulfil(?:s|ment)?\b|\bjudgement/i;
const TITLES =
  /Guidelines 02\/2026 on anonymisation|Governance and organisation|Monitor the system's behaviour|effects of unwanted behaviour|Cyber offence|criminal convictions and offences in training data/gi;
const left = texts.filter(([, v]) => typeof v === 'string' && BRITISH.test(rules.document(v).replace(TITLES, '')));
assert.deepEqual(left.map(([k, v]) => `${k}: ${rules.document(v).match(BRITISH)[0]}`), []);
console.log(`US spelling: ok (${titles.length} official titles)`);
