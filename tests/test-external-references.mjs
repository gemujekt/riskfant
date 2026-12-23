#!/usr/bin/env node
// An imported catalogue keeps its references: shown as external and unreviewed, as text, and as a
// link only for a plain https address.
import assert from 'node:assert/strict';
import { markExternalReferenceEvidenceProvenance } from '../src/core/catalog-upload.js';
import { validateCatalog } from '../src/data/threats/catalog-validate.js';
import { getDefaultCatalog, listThreatReferenceEvidence } from '../src/data/threats/index.js';
import {
  externalReferenceGroups,
  httpsAddress,
} from '../src/ui-v2/modules/risiko/external-references.js';

assert.equal(httpsAddress(' https://example.org/a?b=1#c '), 'https://example.org/a?b=1#c');
for (const text of [
  'http://example.org',
  'javascript:alert(1)',
  'data:text/html,x',
  'https://user:pw@example.org',
  'https://',
  'siehe https://example.org',
  '//example.org',
  null,
])
  assert.equal(httpsAddress(text), '', String(text));

const [shipped] = getDefaultCatalog().threats;
assert.deepEqual(externalReferenceGroups(listThreatReferenceEvidence(shipped)), []);

const file = structuredClone({ ...getDefaultCatalog(), threats: [shipped] });
file.threats[0].mappings = {
  owasp: ['LLM03:2026', 'LLM03:2026', '<img src=x onerror=alert(1)>'],
  nist: ['https://example.org/x', 'javascript:alert(1)'],
};
const checked = validateCatalog(file);
assert.ok(checked.ok, checked.errors.join());
const [threat] = markExternalReferenceEvidenceProvenance(checked.value).threats;
const rows = listThreatReferenceEvidence(threat);
assert.equal(rows.some((r) => r.evidence), false, 'an imported catalogue is never shown as reviewed');
const groups = Object.fromEntries(
  externalReferenceGroups(rows).map((g) => [g.frameworkId, g.entries]),
);
assert.deepEqual(groups.owasp, [
  { text: 'LLM03:2026', href: '' },
  { text: '<img src=x onerror=alert(1)>', href: '' },
]);
assert.deepEqual(groups.nist, [
  { text: 'https://example.org/x', href: 'https://example.org/x' },
  { text: 'javascript:alert(1)', href: '' },
]);
console.log('External references: ok');
