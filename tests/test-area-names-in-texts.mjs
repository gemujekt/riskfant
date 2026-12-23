#!/usr/bin/env node
// Texts of the application name its areas ("KI-Risiko-Check", "Systeminfo"), never a numbered step: the
// interface has no numbered steps, so such a reference leads nowhere.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';

const STEP = /\b(?:Schritt(?:e|en|s)?|[Ss]teps?)\s+(?:\d|\{n\})/;
// The step of an external method, the counter of a form and the numbered parts of a dialog.
const ALLOWED = /EDPB 01\/2020|\{n\} (?:von|of) \{total\}|dieses Dialogs|of this dialog/;
const problem = (text) => STEP.test(text) && !ALLOWED.test(text);

const hits = [];
for (const [name, dict] of [
  ['de', de],
  ['en', en],
  ['ui-de', UI_V2_MESSAGES.de],
  ['ui-en', UI_V2_MESSAGES.en],
]) {
  for (const [key, value] of Object.entries(dict)) {
    if (typeof value === 'string' && problem(value)) hits.push(`${name} ${key}: ${value}`);
  }
}

// Literal texts in the code (fallbacks and report texts written in English).
const LITERAL = /'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g;
function* sources(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* sources(file);
    else if (entry.name.endsWith('.js') && !file.startsWith(path.join('src', 'i18n'))) yield file;
  }
}
for (const file of sources('src')) {
  fs.readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      if (/^\s*(?:\/\/|\*|\/\*)/.test(line)) return;
      for (const literal of line.replace(/\s\/\/ .*$/, '').match(LITERAL) || [])
        if (problem(literal)) hits.push(`${file}:${index + 1}: ${literal}`);
    });
}
assert.deepEqual(hits, []);
console.log('No text refers to a numbered step.');
