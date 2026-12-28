#!/usr/bin/env node
// References and framework names as the interface shows them, and the words a search finds them by.
import assert from 'node:assert/strict';
import { setLanguage } from '../src/core/i18n.js';
import { deCite, fwName, referenceWords, refId } from '../src/ui-v2/modules/risiko/reference-text.js';

const mappings = { euAiAct: ['Article 15(5)', 'Annex III, point 4(a)'], owasp: ['LLM01:2026'], nist: [] };
const label = (id) => ({ euAiAct: 'EU AI Act', owasp: 'OWASP', nist: 'NIST' })[id];
setLanguage('de');
assert.equal(deCite('Article 53(1)(a)'), 'Art. 53 Abs. 1 Buchst. a');
assert.equal(refId('euAiAct', 'Annex III, point 4(a)'), 'Anhang III Nr. 4 Buchst. a');
assert.equal(fwName('gdpr', 'GDPR'), 'DSGVO');
assert.deepEqual(referenceWords(mappings, label), [
  'EU-KI-VO', 'Article 15(5)', 'Annex III, point 4(a)', 'Art. 15 Abs. 5', 'Anhang III Nr. 4 Buchst. a',
  'OWASP', 'LLM01:2026', 'LLM01:2026',
]);
setLanguage('en');
assert.equal(deCite('Article 53(1)(a)'), 'Article 53(1)(a)');
assert.equal(referenceWords(mappings, label)[0], 'EU AI Act');
assert.deepEqual(referenceWords(undefined, label), []);
console.log('Reference text: ok');
