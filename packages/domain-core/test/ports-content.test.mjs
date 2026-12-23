/**
 * Characterization tests for ports + content-pack model (skeleton wave).
 * Pure Node (node:test), no jsdom.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { systemClock } from '../dist/ports/index.js';
import { buildContentPack, createContentPackPort } from '../dist/content/index.js';

test('systemClock.now() returns a Date', () => {
  const d = systemClock.now();
  assert.ok(d instanceof Date);
  assert.ok(Number.isFinite(d.getTime()));
});

test('buildContentPack wraps payload in the canonical envelope', () => {
  const pack = buildContentPack(
    { packId: 'riskfant.test.1', kind: 'threat-catalog', schemaVersion: '2.2', version: '1.0.0' },
    { threats: [] },
  );
  assert.equal(pack.packId, 'riskfant.test.1');
  assert.equal(pack.kind, 'threat-catalog');
  assert.equal(pack.schemaVersion, '2.2');
  assert.equal(pack.version, '1.0.0');
  assert.deepEqual(pack.data, { threats: [] });
});

test('createContentPackPort serves packs by kind and throws on unknown', () => {
  const port = createContentPackPort([
    buildContentPack({ packId: 'p1', kind: 'gdpr', schemaVersion: '1', version: '1' }, { a: 1 }),
  ]);
  assert.equal(port.get('gdpr').packId, 'p1');
  assert.throws(() => port.get('eu-ai-act'), /no content pack registered/);
});
