/**
 * @file tests/test-content-version-pin.mjs
 * Content version pin: composeContentVersion combines sources/catalog/
 * riskModel with a stable, change-sensitive fingerprint. Pure module, no DOM needed.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { composeContentVersion, fnv1aHex } from '../src/data/content-version.js';
import { CONTENT_SOURCES_VERSION } from '../src/data/content-sources.js';
import { REGULATORY_CONTENT_RELEASE } from '../src/data/regulatory-content-release.js';

test('composeContentVersion: Pin aus sources/catalog/riskModel + Fingerprint', () => {
  const pin = composeContentVersion(
    { id: 'riskfant-core', version: '1.0.0' },
    { id: 'riskfant-default', schemaVersion: '1.0' },
  );
  assert.equal(pin.sources, CONTENT_SOURCES_VERSION);
  assert.equal(pin.catalog.id, 'riskfant-core');
  assert.equal(pin.catalog.version, '1.0.0');
  assert.equal(pin.riskModel.id, 'riskfant-default');
  assert.equal(pin.riskModel.schemaVersion, '1.0');
  assert.equal(pin.contentPacks.fingerprint, REGULATORY_CONTENT_RELEASE.fingerprint);
  assert.deepEqual(pin.contentPacks.runtimeModes, ['offline']);
  assert.equal(pin.contentPacks.policy.silentRecalculation, false);
  assert.match(pin.fingerprint, /^[0-9a-f]{8}$/);
});

test('composeContentVersion: deterministisch (gleiche Eingabe -> gleicher Fingerprint)', () => {
  const a = composeContentVersion({ id: 'c', version: '1' }, { id: 'm', schemaVersion: '1' });
  const b = composeContentVersion({ id: 'c', version: '1' }, { id: 'm', schemaVersion: '1' });
  assert.equal(a.fingerprint, b.fingerprint);
});

test('composeContentVersion: sensitiv (andere Katalog-Version -> anderer Fingerprint)', () => {
  const a = composeContentVersion({ id: 'c', version: '1' }, { id: 'm', schemaVersion: '1' });
  const c = composeContentVersion({ id: 'c', version: '2' }, { id: 'm', schemaVersion: '1' });
  assert.notEqual(a.fingerprint, c.fingerprint);
});

test('composeContentVersion: leere Eingabe -> null-Felder, gueltiger Fingerprint', () => {
  const pin = composeContentVersion();
  assert.equal(pin.catalog.id, null);
  assert.equal(pin.catalog.version, null);
  assert.equal(pin.riskModel.id, null);
  assert.equal(pin.riskModel.schemaVersion, null);
  assert.equal(pin.sources, CONTENT_SOURCES_VERSION);
  assert.match(pin.fingerprint, /^[0-9a-f]{8}$/);
});

test('composeContentVersion: catalogId-Alias wird als id erkannt', () => {
  const pin = composeContentVersion({ catalogId: 'x', version: '9' }, {});
  assert.equal(pin.catalog.id, 'x');
});

test('fnv1aHex: 8 Hex-Zeichen, stabil', () => {
  assert.match(fnv1aHex('abc'), /^[0-9a-f]{8}$/);
  assert.equal(fnv1aHex('abc'), fnv1aHex('abc'));
  assert.notEqual(fnv1aHex('abc'), fnv1aHex('abd'));
});
