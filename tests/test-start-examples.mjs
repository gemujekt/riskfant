#!/usr/bin/env node
// The packed examples of the application are the project files in src/data/examples/, complete, fictional
// by name and text, and made for the shipped catalog.
// Run: node tests/test-start-examples.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { EXAMPLES, exampleText } from '../src/ui-v2/modules/start/examples.js';
import { validateRkfProjectFile, verifyRkfProjectFileIntegrity } from '../src/core/project-file.js';
import { getDefaultCatalog } from '../src/data/threats/index.js';
import start from '../src/i18n/ui-v2/start.js';

const dir = new URL('../src/data/examples/', import.meta.url);
for (const example of EXAMPLES)
  for (const lang of ['de', 'en']) {
    const at = `${example.id}.${lang}`;
    const source = readFileSync(new URL(`${at}.json`, dir), 'utf8');
    const text = await exampleText(example.id, lang);
    assert.deepEqual(JSON.parse(text), JSON.parse(source), `${at}: run node src/data/examples/pack.mjs`);
    const file = JSON.parse(text);
    assert.equal(validateRkfProjectFile(file).valid, true, at);
    assert.equal((await verifyRkfProjectFileIntegrity(file)).valid, true, `${at}: checksum`);
    assert.equal(file.locale, lang, at);
    assert.equal(start[lang][`v2.start.example.${example.id}.title`], file.project.name, `${at}: the card names the assessment`);
    assert.match(file.project.description, lang === 'de' ? /^Fiktives Beispiel\. / : /^Fictional example\. /, `${at}: marked as fictional`);
    assert.equal(file.system.description, file.project.description, at);
    // Complete: every threat of the shipped catalog is decided, both legal checks are answered.
    const catalog = getDefaultCatalog();
    assert.equal(file.catalog.version, catalog.version, `${at}: catalog`);
    for (const threat of catalog.threats) assert.equal(typeof file.assessments[threat.id]?.relevant, 'boolean', `${at}: ${threat.id}`);
    assert.ok(file.euAiAct.answers.A0 && file.gdpr.finalizedAt, `${at}: legal checks`);
  }
await assert.rejects(exampleText('missing', 'de'), /unknown example/);
console.log('Start view, examples: ok');
