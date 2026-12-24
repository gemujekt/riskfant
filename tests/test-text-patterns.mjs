#!/usr/bin/env node
// src/utils/text-patterns.js: the shared patterns of the text rules give the same result as the
// simple patterns they replace, on every text of the product and on all short strings of the
// characters they react to, and their run time grows linearly with the length of the text.
import assert from 'node:assert/strict';
import {
  INTERFACE_DASH,
  MIDDLE_DOT_SEPARATOR,
  PUNCTUATION_DASH,
  WORD_HYPHEN,
  cutEnd,
  listAfterColon,
  sentenceLeadReader,
  listEntries,
  trimEndOf,
} from '../src/utils/text-patterns.js';
import { assertLinear, longRun, productTexts, shortStrings } from './helpers/linear-time.mjs';

let failures = 0;
const check = (label, fn) => {
  try {
    fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures += 1;
    console.log(`FAIL ${label}\n     ${e.message.split('\n').join('\n     ')}`);
  }
};
const TEXTS = productTexts();
const SPACES = longRun(' ');
const sameEverywhere = (characters, length, before, after) => {
  for (const text of TEXTS) assert.deepEqual(after(text), before(text), JSON.stringify(text));
  for (const text of shortStrings(characters, length))
    assert.deepEqual(after(text), before(text), JSON.stringify(text));
};
// Marks every match, so that position and extent of each match are compared.
const marked = (pattern) => (text) => text.replace(pattern, (m) => `<${m.length}>`);

check('listEntries: separators with surrounding spaces, no empty entries', () => {
  const simple = (separator) => (text) =>
    text.split(new RegExp(`\\s*${separator}\\s*`)).map((part) => part.trim()).filter(Boolean);
  sameEverywhere('a ,\n', 7, simple(','), (text) => listEntries(text, ','));
  sameEverywhere('a |', 7, simple('\\|'), (text) => listEntries(text, '|'));
  assert.deepEqual(listEntries(null, ','), []);
  assertLinear('spaces', () => listEntries(`a${SPACES}b`, ','));
  assertLinear('separators', () => listEntries(longRun(' , '), ','));
});

check('trimEndOf: characters at the end', () => {
  sameEverywhere('a.', 9, (text) => text.replace(/\.+$/, ''), (text) => trimEndOf(text, '.'));
  assert.equal(trimEndOf('a, b;: \n', ',;: \n'), 'a, b');
  assert.equal(trimEndOf('...', '.'), '');
  assertLinear('dots', () => trimEndOf(`a${longRun('.')}b`, '.'));
});

check('cutEnd: a closing part with the spaces in front of it', () => {
  sameEverywhere('a (1)', 7, (text) => text.replace(/\s*\(\d+\)\s*$/, ''), (text) => cutEnd(text, /\(\d+\)\s*$/));
  assertLinear('spaces', () => cutEnd(`a${SPACES}b`, /\(\d+\)\s*$/));
});

check('listAfterColon: the entries of "Supported: a, b und c. More."', () => {
  const simple = (text) => {
    const m = /:\s*(.+?)\.\s/.exec(text);
    return m ? m[1].split(/,\s*|\s+(?:und|and)\s+/).map((x) => x.trim()).filter(Boolean) : [];
  };
  for (const text of TEXTS.filter((entry) => !entry.includes('\n')))
    assert.deepEqual(listAfterColon(text), simple(text), JSON.stringify(text));
  assert.deepEqual(listAfterColon('Unterstützt: Vollsicherung, Paket und Vault. Mehr.'), [
    'Vollsicherung',
    'Paket',
    'Vault',
  ]);
  assertLinear('spaces', () => listAfterColon(`a:${SPACES}b`));
  assertLinear('colons', () => listAfterColon(longRun(': ')));
  assertLinear('spaces in an entry', () => listAfterColon(`a: b${SPACES}c. d`));
});

check('MIDDLE_DOT_SEPARATOR: a middle dot with the spaces around it', () => {
  sameEverywhere('a \u00b7\n', 8, marked(/\s*\u00b7\s*/g), marked(MIDDLE_DOT_SEPARATOR));
  assertLinear('spaces', () => `a${SPACES}b`.replace(MIDDLE_DOT_SEPARATOR, ', '));
});

check('PUNCTUATION_DASH: em dash, spaced en dash, spaced hyphen', () => {
  sameEverywhere('a \u2014\u2013-', 7, marked(/\s*\u2014\s*|\s+\u2013\s+|\s+-\s+/g), marked(PUNCTUATION_DASH));
  assertLinear('spaces', () => `a${SPACES}b`.replace(PUNCTUATION_DASH, ', '));
});

check('INTERFACE_DASH: as PUNCTUATION_DASH, but not between two numbers', () => {
  const simple = /\s*\u2014\s*|\s+\u2013\s+|(?<!\d)\s+-\s+|\s+-\s+(?!\d)/g;
  sameEverywhere('a1 \u2014\u2013-', 6, marked(simple), marked(INTERFACE_DASH));
  sameEverywhere('1 -', 10, marked(simple), marked(INTERFACE_DASH));
  assertLinear('spaces', () => `a${SPACES}b`.replace(INTERFACE_DASH, ', '));
  assertLinear('spaces after a digit', () => `1${SPACES}b`.replace(INTERFACE_DASH, ', '));
});

check('WORD_HYPHEN: a spaced hyphen, but not between two numbers', () => {
  const simple = /(?<!\d)\s+-\s+|\s+-\s+(?!\d)/g;
  sameEverywhere('a1 -', 8, marked(simple), marked(WORD_HYPHEN));
  assertLinear('spaces', () => `a${SPACES}b`.replace(WORD_HYPHEN, ', '));
});

check('sentenceLeadReader: the part of the sentence in front of a position', () => {
  const START = /[.:;!?]\s+(?=[^.:;!?]*$)/;
  const everyPosition = (read) => (text) => Array.from(text, (_, at) => read(text, at));
  const simple = everyPosition((text, at) => {
    const before = text.slice(0, at);
    const start = before.search(START);
    return { start, lead: before.slice(start + 1).trim() };
  });
  const after = (text) => {
    const leadAt = sentenceLeadReader(text);
    return Array.from(text, (_, at) => leadAt(at));
  };
  for (const text of TEXTS.filter((entry) => entry.length < 400))
    assert.deepEqual(after(text), simple(text), JSON.stringify(text));
  for (const text of shortStrings('a .:\n', 6)) assert.deepEqual(after(text), simple(text), JSON.stringify(text));
  const readAll = (text) => {
    const leadAt = sentenceLeadReader(text);
    for (let at = 0; at < text.length; at += 1) leadAt(at);
  };
  assertLinear('spaces', () => readAll(`a.${SPACES}b`));
  assertLinear('leading spaces', () => readAll(`${SPACES}${longRun('b - ')}`));
  assertLinear('sentences', () => readAll(longRun('a. ')));
});

console.log(failures ? `\n${failures} checks failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
