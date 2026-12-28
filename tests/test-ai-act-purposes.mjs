#!/usr/bin/env node
// Which purposes of the system profile a question of the EU AI Act Check concerns, and which ones the
// answers leave out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  purposeLegalText,
  purposesForQuestion,
  purposesWithoutAnswer,
} from '../src/threat-profiles/ai-act-purposes.js';
import { optionsFor, profileHints } from '../src/threat-profiles/system-profile-model.js';

const profile = (...purpose) => ({ purpose });
const NONE = { HR1: ['none'], HR2: ['none'], HR4: ['none'], R3: ['none'], R4: ['none'] };
const AI_ACT = ['directInteraction', 'contentGeneration', 'decisionSupport', 'biometricId', 'emotionRecognition', 'safetyFunction'];
const ALL = optionsFor('purpose').map((o) => o.id);

// Exactly the purposes whose info field names the EU AI Act are linked, and the text is that of the field.
assert.deepEqual(purposesWithoutAnswer(profile(...ALL), NONE).sort(), [...AI_ACT].sort());
for (const lang of ['de', 'en'])
  for (const id of ALL)
    assert.equal(/KI-VO|AI Act/.test(purposeLegalText(id, lang)), AI_ACT.includes(id), `${lang} ${id}`);

// A question names a purpose while its selection leaves it out, and only when it offers a matching answer.
const HR4 = ['biometrics', 'criticalInfrastructure', 'employment', 'none'];
const R4 = ['emotionRecognition', 'interactNaturalPersons', 'syntheticContent', 'none'];
const all = profile(...ALL);
assert.deepEqual(purposesForQuestion(all, 'HR4', [], HR4), ['decisionSupport', 'biometricId', 'emotionRecognition', 'safetyFunction']);
assert.deepEqual(purposesForQuestion(all, 'HR4', ['biometrics'], HR4), ['safetyFunction']);
assert.deepEqual(purposesForQuestion(all, 'R4', ['none'], R4), ['directInteraction', 'contentGeneration', 'emotionRecognition']);
assert.deepEqual(purposesForQuestion(all, 'R4', [], ['none']), []);
assert.deepEqual(purposesForQuestion(all, 'E1', [], ['provider']), []);

// Afterwards: one matching answer per rule is enough, a question that was not asked says nothing.
assert.deepEqual(purposesWithoutAnswer(profile('biometricId'), { ...NONE, HR4: ['biometrics'] }), []);
assert.deepEqual(purposesWithoutAnswer(profile('safetyFunction'), { ...NONE, HR2: ['machinery'] }), []);
assert.deepEqual(purposesWithoutAnswer(profile('emotionRecognition'), { ...NONE, HR4: ['biometrics'] }), ['emotionRecognition']);
assert.deepEqual(purposesWithoutAnswer(profile('emotionRecognition'), { HR4: ['biometrics'] }), []);
assert.deepEqual(purposesWithoutAnswer(profile('directInteraction'), { A0: 'no' }), []);
for (const answers of [undefined, null, {}]) assert.deepEqual(purposesWithoutAnswer(all, answers), []);
assert.deepEqual(purposesWithoutAnswer(null, NONE), []);

// The system profile offers the way to the classification; the examples agree with their profile.
const hints = profileHints(profile('emotionRecognition'), { euAiActAnswers: NONE });
assert.deepEqual(hints.find((h) => h.id === 'purposeWithoutAnswer'), {
  id: 'purposeWithoutAnswer', axis: 'purpose', params: { purpose: 'emotionRecognition' }, fix: { route: 'kivo/einstufung' },
});
for (const name of ['rechnungsagent', 'kundenportal']) {
  const file = JSON.parse(readFileSync(new URL(`../src/data/examples/${name}.de.json`, import.meta.url), 'utf8'));
  assert.deepEqual(purposesWithoutAnswer(file.project.systemProfile, file.euAiAct.answers), [], name);
}
console.log('Purposes and the EU AI Act Check: ok');
