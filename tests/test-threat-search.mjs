#!/usr/bin/env node
// Search in the threat list: the shown number in every spelling, short terms as whole words.
import assert from 'node:assert/strict';
import {
  matchesText,
  matchesThreat,
  numberFirst,
} from '../src/ui-v2/modules/risiko/threat-search.js';

for (const q of ['#10', 'T-10', 't-010', 'T010', '10', '#010', ' #10 ']) {
  assert.equal(matchesThreat(10, 'Direkte Prompt Injection', q), true, q);
  assert.equal(matchesThreat(1, 'Lieferkette', q), false, q);
}
assert.equal(matchesThreat(100, '', '10'), false);
assert.equal(matchesThreat(3, 'Art. 10 DSGVO', '10'), true, 'a bare number is free text as well');
assert.equal(matchesThreat(3, 'Art. 10 DSGVO', '#10'), false);
assert.equal(matchesThreat(3, 'LLM10:2026, 2010', '10'), false);
assert.equal(matchesThreat(101, 'Eigene', '#101'), true);

for (const text of ['Fragen beantworten', 'Vertrag', 'Übertragung', 'storage']) {
  assert.equal(matchesText(text, 'RAG'), false, text);
}
for (const text of ['RAG-System', 'Assistent mit RAG', '(RAG)', 'rag']) {
  assert.equal(matchesText(text, 'RAG'), true, text);
}
assert.equal(matchesText('LLM01:2026', 'LLM'), true);
assert.equal(matchesText('KI-System', 'KI'), true);
assert.equal(matchesText('Kinder', 'KI'), false);
assert.equal(matchesText('Straße über Öl', 'öl'), true);
assert.equal(matchesText('Direct Prompt Injection by Users', 'prompt-injection'), true);
assert.equal(matchesText('Prompt Injection über RAG', 'rag prompt'), true);
assert.equal(matchesText('Prompt Injection, Fragen', 'rag prompt'), false);
assert.equal(matchesText('Jailbreak', 'jailb'), true, 'longer terms match inside a word');
assert.equal(matchesText('a+b (c)', '(c)'), true);
assert.equal(matchesText('anything', '  '), true);

assert.deepEqual(
  numberFirst([3, 10, 12], 'T-010', (n) => n),
  [10, 3, 12],
);
assert.deepEqual(
  numberFirst([3, 10], 'rag', (n) => n),
  [3, 10],
);
console.log('Threat search: ok');
