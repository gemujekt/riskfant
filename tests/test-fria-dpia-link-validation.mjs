#!/usr/bin/env node

import assert from 'node:assert/strict';

import { normalizeFriaDpiaLink } from '../src/data/eu-ai-act/fria.js';

console.log('FRIA/DPIA structured-link validation');

const link = normalizeFriaDpiaLink({
  dataProtectionImpactAssessment: {
    uri: 'javascript:alert(1)',
    lastReviewedAt: '19.07.2026',
    sectionReferences: [
      {
        id: 'same-id',
        title: 'First authoritative reference',
        uri: 'https://example.invalid/dpia#same-id',
        lastReviewedAt: '2026-07-19',
      },
      {
        id: 'same-id',
        title: 'Ambiguous duplicate',
        uri: 'data:text/html,unsafe',
      },
    ],
    gapMappings: [
      {
        friaFieldId: 'harms',
        status: 'partial',
        sectionReferenceIds: ['same-id', 'missing-id'],
        dueDate: '2026-02-30',
      },
      {
        friaFieldId: 'mitigation',
        status: 'covered',
        sectionReferenceIds: ['missing-id'],
        dueDate: '2026-08-15',
      },
    ],
  },
});

assert.equal(link.uri, '');
assert.equal(link.lastReviewedAt, '');
assert.equal(link.sectionReferences.length, 1);
assert.equal(link.sectionReferences[0].title, 'First authoritative reference');
assert.equal(link.sectionReferences[0].uri, 'https://example.invalid/dpia#same-id');
assert.equal(link.sectionReferences[0].lastReviewedAt, '2026-07-19');
assert.deepEqual(link.gapMappings[0].sectionReferenceIds, ['same-id']);
assert.equal(link.gapMappings[0].dueDate, '');
assert.deepEqual(link.gapMappings[1].sectionReferenceIds, []);
assert.equal(link.gapMappings[1].status, 'not-assessed');
assert.equal(link.gapMappings[1].dueDate, '2026-08-15');

const placeholderOnly = normalizeFriaDpiaLink({
  dataProtectionImpactAssessment: {
    documentId: 'DPIA-PLACEHOLDER',
    sectionReferences: [{ id: 'empty', documentId: 'DPIA-PLACEHOLDER' }],
    gapMappings: [
      { friaFieldId: 'processes', status: 'covered' },
      { friaFieldId: 'harms', status: 'partial', sectionReferenceIds: ['empty'] },
    ],
  },
});
assert.equal(placeholderOnly.sectionReferences.length, 0);
assert.deepEqual(
  placeholderOnly.gapMappings.map((mapping) => mapping.status),
  ['not-assessed', 'not-assessed'],
);
assert.deepEqual(placeholderOnly.gapMappings[1].sectionReferenceIds, []);

console.log('  ✓ duplicate section ids are de-duplicated deterministically');
console.log('  ✓ dangling references cannot substantiate covered/partial mappings');
console.log('  ✓ root document placeholders and reference-free coverage fail closed');
console.log('  ✓ malformed dates and unsafe URI schemes fail closed');
