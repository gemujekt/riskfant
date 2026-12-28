#!/usr/bin/env node
// A reworded measure keeps its identity. Stored items without a control ID (the state in the evidence
// package drops it) carry only the title, so every title that was once published must still lead to its
// measure. The fixture holds the digests of the titles per published catalogue version.
//
// When a catalogue version is published, record its titles:
//   node tests/test-mitigation-former-labels.mjs --record
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { validateCombinedAssessmentPayload } from '../src/core/combined-assessment-contract.js';
import { registerTranslations } from '../src/core/i18n.js';
import { currentContractContext } from '../src/core/project-context.js';
import {
  buildRkfProjectFile,
  prepareRkfProjectImport,
  serializeRkfProjectFile,
} from '../src/core/project-file.js';
import {
  currentMitigationLabels,
  formerMitigationLabels,
  normalizeMitigationMatchText,
  resolveCatalogMitigationIdentity,
} from '../src/data/threats/mitigation-identity.js';
import { resolvePlannedMitigationDisplayText } from '../src/data/threats/planned-mitigation-display.js';
import { resolvePlannedMeasureText } from '../src/export/catalog-measure-text.js';
import { projectCustomerAssessmentJson } from '../src/export/customer-json-projection.js';
import { catalogMitigationOf, measureDisplayTitle } from '../src/measures/measure-display-title.js';

registerTranslations('de', de);
registerTranslations('en', en);
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const FIXTURE = './fixtures/published-mitigation-labels.json';
const { version, threats } = read('../src/data/threats/catalog.json');
const former = read('../src/data/threats/mitigation-former-labels.json').labels;
const TEXTS = { de, en };
const LANGS = ['de', 'en'];
const digest = (text) =>
  createHash('sha256').update(normalizeMitigationMatchText(text)).digest('hex').slice(0, 12);

if (process.argv.includes('--record')) {
  const all = read(FIXTURE);
  all.versions[version] = Object.fromEntries(
    threats.flatMap((threat) =>
      threat.recommendedMitigations.map(({ id, labelKey }) => [
        id,
        LANGS.map((lang) => digest(TEXTS[lang][labelKey])).join(' '),
      ]),
    ),
  );
  writeFileSync(new URL(FIXTURE, import.meta.url), `${JSON.stringify(all, null, 1)}\n`);
  console.log(`Titles of catalogue ${version} recorded`);
  process.exit(0);
}

const byId = new Map(
  threats.flatMap((threat) =>
    threat.recommendedMitigations.map((mitigation) => [mitigation.id, { threat, mitigation }]),
  ),
);
const resolveText = (key, lang) => TEXTS[lang || 'en'][key];
const identity = (threat, text) =>
  resolveCatalogMitigationIdentity(threat, { source: 'recommended', text }, { resolveText });

// Every published title is still the current one or stands in the list of former titles.
const { versions } = read(FIXTURE);
let reworded = 0;
for (const [published, titles] of Object.entries(versions))
  for (const [id, digests] of Object.entries(titles)) {
    const entry = byId.get(id);
    assert.ok(entry, `${id} of catalogue ${published} is missing`);
    digests.split(' ').forEach((expected, index) => {
      const lang = LANGS[index];
      if (digest(TEXTS[lang][entry.mitigation.labelKey]) === expected) return;
      reworded += 1;
      assert.ok(
        (former[id] || []).some((title) => digest(title[lang]) === expected),
        `${id} (${lang}): title changed since catalogue ${published}, former title missing`,
      );
    });
  }

// A former title belongs to one measure of the threat and never hides a current title.
for (const [id, titles] of Object.entries(former)) {
  const { threat, mitigation } = byId.get(id) || {};
  assert.ok(mitigation, `${id}: former title of an unknown measure`);
  const current = currentMitigationLabels(mitigation, resolveText);
  for (const title of titles) {
    assert.deepEqual(Object.keys(title), ['until', ...LANGS], id);
    assert.ok(LANGS.some((lang) => !current.includes(title[lang])), `${id}: title did not change`);
    for (const lang of LANGS)
      assert.equal(identity(threat, title[lang]).controlId, id, `${id} (${lang})`);
  }
}
// The measure of an own catalogue with the same ID has its own text and no former titles of ours.
{
  const own = { id: 'T-018.mit.3', labelKey: 'catalog.own.0123456789abcdef', label: 'Eigener Text' };
  assert.deepEqual(formerMitigationLabels(own), []);
}

// The way of an item through the evidence package: it names the control ID of a catalogue measure.
// Packages of version 1.0 do not; their state is read back and written as a project file, which names
// the control ID again.
const context = currentContractContext();
const stateWith = (threat, text, controlId) => ({
  exportType: 'riskfant-combined-assessment',
  docVersion: 'v1.0',
  system: { name: 'S' },
  project: { name: 'P', assessmentUid: 'ASMT-0123456789AB' },
  versioning: { major: 1, minor: 0, history: [] },
  assessments: {
    [threat.number]: {
      relevant: true,
      plannedItems: [{ source: 'recommended', text, controlId, status: 'done' }],
    },
  },
  customThreats: [],
  massnTrack: [],
  gdpr: {},
  fria: {},
  evidence: {},
});
for (const [id, titles] of Object.entries(former)) {
  const { threat, mitigation } = byId.get(id);
  for (const title of titles)
    for (const lang of LANGS) {
      const state = JSON.parse(
        JSON.stringify(projectCustomerAssessmentJson(stateWith(threat, title[lang], id))),
      );
      const [item] = state.assessments[threat.number].plannedItems;
      assert.equal(item.controlId, id, 'the evidence package carries the control ID');
      delete item.controlId;
      assert.equal(validateCombinedAssessmentPayload(state).valid, true);
      const file = await buildRkfProjectFile(state, {
        ...context,
        appVersion: '1.0.0',
        exportedAt: '2026-12-27T10:00:00.000Z',
      });
      assert.deepEqual(file.assessments[threat.id].plannedItems, [
        { source: 'recommended', controlId: id, status: 'done' },
      ]);
      const back = await prepareRkfProjectImport(serializeRkfProjectFile(file), context);
      assert.equal(back.ok, true, JSON.stringify(back.errors));

      // Interface and reports name the measure in the language of the reader.
      for (const reader of LANGS)
        assert.equal(resolvePlannedMeasureText(item, threat, reader), TEXTS[reader][mitigation.labelKey]);
      assert.equal(resolvePlannedMitigationDisplayText(threat, item), en[mitigation.labelKey]);

      // A register measure keeps the title it was created with, in the language of the reader.
      const measure = { title: title[lang], links: [{ type: 'threat', threatId: threat.number }] };
      for (const origin of [undefined, { type: 'threat', catalogMitigationId: id }]) {
        assert.equal(catalogMitigationOf({ ...measure, origin })?.id, id);
        for (const reader of LANGS) {
          const isCurrent = title[lang] === TEXTS[lang][mitigation.labelKey];
          assert.equal(
            measureDisplayTitle({ ...measure, origin }, reader),
            isCurrent ? TEXTS[reader][mitigation.labelKey] : title[reader],
          );
        }
      }
    }
}

console.log(`Former titles of measures: ok (${Object.keys(former).length} measures, ${reworded} titles)`);
