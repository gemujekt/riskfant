#!/usr/bin/env node
/**
 * GDPR recommendations follow the requested language. Every action of the catalogue has a title and
 * a description in German and English, found by its fixed key, not by its German title.
 *
 * Usage: node tests/test-dsgvo-recommendations-language.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { SECTIONS } from '../src/data/dsgvo/questions.js';
import { ACTIONS, actionI18nKey } from '../src/data/dsgvo/actions.js';
import { deriveGdprFindings } from '../src/export/gdpr-findings.js';
import { localizedGdprAction } from '../src/services/gdpr-calc.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

const GERMAN =
  /[äöüß]|\b(und|oder|der|die|das|nicht|ist|sind|muss|müssen|prüfen|sicherstellen|nach|bei|für|ohne|Abs|Nr)\b/i;

test('every action has a fixed key and complete texts in both languages', () => {
  const keys = new Set();
  for (const action of ACTIONS) {
    for (const suffix of ['t', 'd']) {
      const key = actionI18nKey(action, suffix);
      assert.match(key, /^gdpr\.action\.\d+[td]$/, action.t);
      assert.ok(!keys.has(key), `${key} is used once`);
      keys.add(key);
      assert.ok(String(de[key] || '').trim(), `${key} German`);
      assert.ok(String(en[key] || '').trim(), `${key} English`);
      assert.doesNotMatch(en[key], GERMAN, `${key} English text`);
    }
  }
});

test('all recommendations are returned in the requested language', () => {
  const questions = SECTIONS.flatMap((section) => section.questions);
  // Answer combinations that reach as many actions as possible.
  const reached = new Set();
  const variants = [];
  for (const question of questions) {
    const values = question.options?.map((option) => option.v ?? option.value) || ['yes', 'no'];
    for (const value of values) variants.push({ [question.id]: value });
  }
  const all = (value) => Object.fromEntries(questions.map((question) => [question.id, value]));
  variants.push(all('yes'), all('no'), { ...all('no'), 'scope-1': 'yes', 'scope-2': 'yes' });
  for (const answers of variants) {
    const { actions } = deriveGdprFindings(answers, generateScoreBreakdown(answers));
    const inEnglish = actions.map((action) => localizedGdprAction(action, 'en'));
    const inGerman = actions.map((action) => localizedGdprAction(action, 'de'));
    inEnglish.forEach((entry, index) => {
      assert.doesNotMatch(`${entry.title} ${entry.description}`, GERMAN, entry.title);
      assert.notEqual(entry.title, inGerman[index].title);
      assert.ok(entry.description);
      reached.add(entry.title);
    });
  }
  assert.ok(reached.size >= 30, `${reached.size} different recommendations checked`);
});
