#!/usr/bin/env node
/**
 * Statements of the EU AI Act Check that must match the consolidated Regulation (EU) 2024/1689 as
 * of 27 July 2026, in German and English: Art. 2(4), 2(6), 3(14), 3(40), 5(1)(a) and (b), 6(3)(c),
 * 9(9), 27(1), 50(1), 50(2), Annex I point 20 and Annex III, and the tense of the prohibitions
 * that have applied since 2 December 2026.
 *
 * Usage: node tests/test-aiact-legal-wording.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import {
  getEuAiActLocalizedObligation,
  getEuAiActLocalizedQuestion,
  getEuAiActLocalizedQuestionField,
} from '../src/data/eu-ai-act/locale-apply.js';
import { AI_ACT_ARTICLE_INFO as ARTICLES_EN } from '../src/data/eu-ai-act/article-info.js';
import { TRANSLATIONS_DE } from '../src/data/eu-ai-act/translations-de.js';
import { getEuAiActHighRiskGuidanceBundle } from '../src/data/eu-ai-act/high-risk-content.js';
import { getEuAiActLocalizedEvidenceField } from '../src/data/eu-ai-act/evidence-i18n.js';
import { EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID } from '../src/data/eu-ai-act/requirement-translations-de.js';
import { EU_AI_ACT_REQUIREMENT_EN_BY_CONTROL_ID } from '../src/data/eu-ai-act/obligations.js';
import catalog from '../src/data/threats/catalog.json' with { type: 'json' };
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import guide from '../src/i18n/ui-v2/guide.js';

const ARTICLES_DE = TRANSLATIONS_DE.articleInfo;
const option = (qId, value, lang) =>
  getEuAiActLocalizedQuestion(qId, lang).options.find((o) => o.value === value)?.description || '';
const guidance = (lang, qId, value) => {
  const found = [];
  (function walk(node) {
    if (!node || typeof node !== 'object') return;
    if (node[qId]?.options?.[value]) found.push(node[qId].options[value]);
    Object.values(node).forEach(walk);
  })(getEuAiActHighRiskGuidanceBundle(lang));
  assert.ok(found.length, `${lang} ${qId}.${value}`);
  return Object.values(found[0]).join(' ');
};
const every = (texts, pattern) => {
  for (const [name, text] of Object.entries(texts)) assert.match(text, pattern, name);
};
const none = (texts, pattern) => {
  for (const [name, text] of Object.entries(texts)) assert.doesNotMatch(text, pattern, name);
};
/** Article text, answer option and help text of one Annex III area. */
const area = (ref, value, lang) => ({
  article: (lang === 'de' ? ARTICLES_DE : ARTICLES_EN)[ref].text,
  option: option('HR4', value, lang),
  guidance: guidance(lang, 'HR4', value),
});

test('Annex III points 1, 4, 5(d), 6, 7 and 8', () => {
  every(area('Annex III, 1', 'biometrics', 'de'), /Verifizierung/);
  every(area('Annex III, 1', 'biometrics', 'en'), /verification/i);
  every(area('Annex III, 4', 'employment', 'de'), /aufgrund des individuellen Verhaltens/);
  every(area('Annex III, 4', 'employment', 'en'), /based on individual behaviour/);
  none(area('Annex III, 4', 'employment', 'de'), /steuert Schichtplanung/);
  every(area('Annex III, 5(d)', 'emergencyServices', 'de'), /Triage von Patienten bei der Notfall/);
  every(area('Annex III, 5(d)', 'emergencyServices', 'en'), /patient triage/);
  every(area('Annex III, 6', 'lawEnforcement', 'de'), /Opfer von Straftaten/);
  every(area('Annex III, 6', 'lawEnforcement', 'en'), /victim of criminal offences/);
  none(area('Annex III, 6', 'lawEnforcement', 'de'), /Kriminalitäts(analyse|vorhersage)/);
  none(area('Annex III, 6', 'lawEnforcement', 'en'), /crime (analysis|prediction)/);
  const migrationDe = area('Annex III, 7', 'migration', 'de');
  const migrationEn = area('Annex III, 7', 'migration', 'en');
  every(migrationDe, /Lügendetektoren.*Aufdeckung, Anerkennung oder Identifizierung/s);
  every(migrationEn, /polygraphs.*detecting, recognising or identifying/s);
  every(migrationDe, /Überprüfung von Reisedokumenten/);
  every(migrationEn, /verification of travel documents/);
  none(migrationDe, /Echtheit|rechtliche Pflichten/);
  none(migrationEn, /authenticity/);
  const justiceDe = area('Annex III, 8', 'justice', 'de');
  none(justiceDe, /Profiling/);
  every(justiceDe, /nicht direkt ausgesetzt/);
  every(area('Annex III, 8', 'justice', 'en'), /not directly exposed/);
});

test('Annex I point 20 covers unmanned aircraft only', () => {
  const ref = 'Reg. (EU) 2018/1139';
  assert.match(ARTICLES_DE[ref].text, /nur auf, soweit unbemannte Luftfahrzeuge/);
  assert.match(ARTICLES_EN[ref].text, /only in so far as it concerns unmanned aircraft/);
  assert.match(guidance('de', 'HR1', 'civilAviationSafety'), /Bemannte Luftfahrzeuge erfasst Nr\. 20 nicht/);
  assert.match(guidance('en', 'HR1', 'civilAviationSafety'), /does not cover manned aircraft/);
});

test('Art. 5(1)(a) and (b): objective or effect, harm reasonably likely', () => {
  for (const [value, ref] of [
    ['subliminal', 'Art. 5(1)(a)'],
    ['vulnerability', 'Art. 5(1)(b)'],
  ]) {
    for (const text of [option('R3', value, 'de'), ARTICLES_DE[ref].text]) {
      assert.match(text, /mit dem Ziel oder der Wirkung/);
      assert.match(text, /mit hinreichender Wahrscheinlichkeit/);
    }
    for (const text of [option('R3', value, 'en'), ARTICLES_EN[ref].text]) {
      assert.match(text, /with the objective, or the effect,/);
      assert.match(text, /reasonably likely to cause/);
    }
  }
});

test('Art. 2(4), 2(6), 3(14) and 6(3)(c)', () => {
  for (const text of [ARTICLES_DE['Art. 2(4)'].text, option('R2', 'thirdCountryLawEnforcement', 'de')])
    assert.match(text, /angemessene Garantien/);
  for (const text of [ARTICLES_EN['Art. 2(4)'].text, option('R2', 'thirdCountryLawEnforcement', 'en')])
    assert.match(text, /adequate safeguards/);
  for (const text of [ARTICLES_DE['Art. 2(6)'].text, option('R2', 'research', 'de')])
    assert.match(text, /alleinigen Zweck der wissenschaftlichen Forschung und Entwicklung/);
  for (const text of [ARTICLES_EN['Art. 2(6)'].text, option('R2', 'research', 'en')])
    assert.match(text, /for the sole purpose of scientific research and development/);
  assert.match(ARTICLES_DE['Art. 3(14)'].text, /abzuwenden oder zu mindern/);
  assert.match(ARTICLES_EN['Art. 3(14)'].text, /to prevent or mitigate risks/);
  assert.match(guidance('de', 'HR5', 'patternDetection'), /Entscheidungsmuster/);
  assert.doesNotMatch(guidance('de', 'HR5', 'patternDetection'), /Dubletten/);
  assert.doesNotMatch(guidance('en', 'HR5', 'patternDetection'), /duplicates/);
});

test('Art. 9(9), Art. 27(1) and the evidence texts on Art. 50(1) and Art. 3(40)', () => {
  // The duty is the same, so a stored confirmation keeps its identity.
  const id = 'providerHighRisk.control.84c6642aeb707c42';
  assert.match(EU_AI_ACT_REQUIREMENT_EN_BY_CONTROL_ID[id], /likely to have an adverse impact/);
  assert.match(EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID[id], /wahrscheinlich nachteilige Auswirkungen/);
  const fria = getEuAiActLocalizedObligation('fundamentalRightsImpactAssessment', 'de').summary;
  assert.match(fria, /private Einrichtungen, die öffentliche Dienste erbringen/);
  const evidence = (key, lang) => getEuAiActLocalizedEvidenceField(key, 'placeholder', lang, '');
  assert.match(evidence('naturalPersonLawEnforcementException', 'de'), /zur Anzeige einer Straftat/);
  assert.match(
    evidence('naturalPersonLawEnforcementException', 'en'),
    /available for the public to report a criminal offence/,
  );
  assert.match(evidence('emotionBiometricScopeAssessment', 'de'), /nur Nebenfunktion eines anderen/);
  assert.match(evidence('emotionBiometricScopeAssessment', 'en'), /merely ancillary to another/);
});

test('prohibitions that have applied since 2 December 2026 are not announced', () => {
  const announced = /\b(?:ab|Ab) (?:dem )?2\. Dezember 2026|\b(?:from|From) 2 December 2026/;
  const texts = {
    guide: JSON.stringify(guide),
    hintDe: getEuAiActLocalizedQuestionField('R3', 'hint', 'de'),
    hintEn: getEuAiActLocalizedQuestionField('R3', 'hint', 'en'),
    'T-054': JSON.stringify(catalog.threats.find((threat) => threat.id === 'T-054')),
  };
  for (const [lang, map] of Object.entries({ de, en }))
    for (const [key, text] of Object.entries(map))
      if (/^(threat\.T-0(27|59)\.|euAiAct\.note\.)/.test(key)) texts[`${lang} ${key}`] = text;
  none(texts, announced);
});

test('Art. 50(2): marking does not depend on publication; guidelines in the adopted version', () => {
  assert.match(de['sysType.genImage.desc'], /maschinenlesbar kennzeichnen, auch ohne Veröffentlichung/);
  assert.match(en['sysType.genImage.desc'], /whether or not they are published/);
  assert.match(getEuAiActLocalizedQuestionField('R4', 'hint', 'de'), /C\/2026\/6005 vom 12\. November 2026/);
  assert.match(getEuAiActLocalizedQuestionField('R4', 'hint', 'en'), /C\/2026\/6005 of 12 November 2026/);
});
