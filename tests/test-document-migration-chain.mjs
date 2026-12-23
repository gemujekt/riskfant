import assert from 'node:assert/strict';
import {
  CURRENT_DOCUMENT_VERSION,
  runDocumentMigrationChain,
} from '../src/core/persistence/document-migration-chain.js';

assert.equal(CURRENT_DOCUMENT_VERSION, 1);

const snapshot = Object.freeze({ cell: '{"system":{"phase":"pilot"}}' });

{
  const result = runDocumentMigrationChain({ snapshot });
  assert.equal(result.ok, true);
  assert.equal(result.changed, false);
  assert.equal(result.snapshot, snapshot);
  assert.deepEqual(result.applied, []);
}

{
  const metadata = Object.freeze({ documentVersion: 1, label: 'kept' });
  const result = runDocumentMigrationChain({ snapshot, metadata });
  assert.equal(result.ok, true);
  assert.equal(result.changed, false);
  assert.equal(result.snapshot, snapshot);
  assert.equal(result.metadata, metadata);
}

for (const documentVersion of [0, 2, '1', null, -1]) {
  const result = runDocumentMigrationChain({ snapshot, metadata: { documentVersion } });
  assert.deepEqual(result, { ok: false, reason: 'document-version-unsupported' }, String(documentVersion));
}

for (const bad of [undefined, null, [], 'text']) {
  const result = runDocumentMigrationChain({ snapshot: bad });
  assert.deepEqual(result, { ok: false, reason: 'document-snapshot-invalid' });
}

console.log('document migration chain: ok');
