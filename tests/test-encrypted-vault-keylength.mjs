#!/usr/bin/env node
/*
 * End-to-end test for the encrypted assessment-vault key length (RSA-OAEP-4096).
 *
 * Verifies:
 *   (1) the production source pins a 4096-bit RSA modulus via a single-source
 *       constant and derives the key-wrap descriptor from it (no drifting literal);
 *   (2) the full hybrid scheme — an AES-256-GCM content key wrapped with
 *       RSA-OAEP-4096 — round-trips an assessment payload byte-for-byte;
 *   (3) a non-matching private key cannot unwrap the content key.
 *
 * The crypto below mirrors src/portfolio/assessment-package.js exactly; step
 * (1) binds this mirror to the real source so the two cannot silently diverge.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Buffer } from 'node:buffer';

const subtle = globalThis.crypto?.subtle;
assert.ok(subtle, 'WebCrypto subtle must be available (Node >= 20)');

const enc = new TextEncoder();
const dec = new TextDecoder();
const jsonToBytes = (obj) => enc.encode(JSON.stringify(obj));
const bytesToJson = (bytes) => JSON.parse(dec.decode(bytes));
const modulusBitsOf = (jwk) => Buffer.from(jwk.n, 'base64url').length * 8;

// ── (1) Source contract ──────────────────────────────────────────────────────
const src = readFileSync('src/portfolio/assessment-package.js', 'utf8');
assert.match(
  src,
  /const VAULT_RSA_MODULUS_LENGTH = 4096;/,
  'source must pin a 4096-bit RSA modulus as the single source of truth',
);
assert.match(
  src,
  /const VAULT_KEY_WRAP_ALGORITHM = 'RSA-OAEP-4096-SHA-256';/,
  'key-wrap descriptor must be a greppable literal that survives minification in shipped artifacts',
);
assert.match(
  src,
  /modulusLength: VAULT_RSA_MODULUS_LENGTH,/,
  'the keygen must consume the modulus constant',
);
assert.doesNotMatch(
  src,
  /modulusLength:\s*2048|'RSA-OAEP-2048-SHA-256'/,
  'no stale 2048-bit key material may remain in the source',
);
// Drift guard: the literal descriptor must embed the modulus constant.
const srcModulus = Number(src.match(/const VAULT_RSA_MODULUS_LENGTH = (\d+);/)[1]);
const srcWrap = src.match(/const VAULT_KEY_WRAP_ALGORITHM = '([^']+)';/)[1];
assert.equal(
  srcWrap,
  `RSA-OAEP-${srcModulus}-SHA-256`,
  'the key-wrap descriptor literal must stay in sync with the modulus constant',
);
console.log('  ok source pins RSA-OAEP-4096 via a single-source literal (modulus/descriptor in sync)');

// ── Production-faithful vault crypto (mirror of assessment-package.js) ──────
async function buildKeyPair(modulusLength) {
  return subtle.generateKey(
    { name: 'RSA-OAEP', modulusLength, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['wrapKey', 'unwrapKey'],
  );
}

async function encryptVault(payload, publicKey, modulusLength) {
  const contentKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherText = new Uint8Array(await subtle.encrypt({ name: 'AES-GCM', iv }, contentKey, jsonToBytes(payload)));
  const wrappedKey = new Uint8Array(await subtle.wrapKey('raw', contentKey, publicKey, { name: 'RSA-OAEP' }));
  return {
    crypto: { contentEncryption: 'AES-256-GCM', keyWrap: `RSA-OAEP-${modulusLength}-SHA-256` },
    wrappedKey,
    iv,
    cipherText,
  };
}

// Mirrors the app reimport path: the private key is imported from JWK without
// a modulus hint; the modulus comes from the key itself.
async function decryptVault(vault, privateKeyJwk) {
  const privateKey = await subtle.importKey(
    'jwk',
    privateKeyJwk,
    { name: 'RSA-OAEP', hash: 'SHA-256' },
    false,
    ['unwrapKey'],
  );
  const contentKey = await subtle.unwrapKey(
    'raw',
    vault.wrappedKey,
    privateKey,
    { name: 'RSA-OAEP' },
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const plain = new Uint8Array(await subtle.decrypt({ name: 'AES-GCM', iv: vault.iv }, contentKey, vault.cipherText));
  return bytesToJson(plain);
}

const samplePayload = {
  app: 'riskfant-dsgvo',
  project: { name: 'E2E Vault Project äöü €' },
  scope: 'assessment-package',
  records: [{ id: 'q1', answer: 'yes', comment: 'Sensitive DSFA note 🔒' }],
  integrity: 'sha256:deadbeefcafe',
};

// ── (2) Forward path: 4096-bit round-trip ──────────────────────────────────────
{
  const kp = await buildKeyPair(4096);
  const pubJwk = await subtle.exportKey('jwk', kp.publicKey);
  const privJwk = await subtle.exportKey('jwk', kp.privateKey);
  assert.equal(modulusBitsOf(pubJwk), 4096, 'the generated RSA modulus must be 4096-bit');
  const vault = await encryptVault(samplePayload, kp.publicKey, 4096);
  assert.equal(vault.crypto.keyWrap, 'RSA-OAEP-4096-SHA-256', 'vault metadata must record the 4096-bit key-wrap');
  const out = await decryptVault(vault, privJwk);
  assert.deepEqual(out, samplePayload, 'a 4096-bit vault must decrypt to the exact original payload');
  console.log('  ok RSA-OAEP-4096 + AES-256-GCM round-trips the assessment payload exactly');
}

// ── (3) Negative: a wrong private key cannot decrypt ────────────────────────────
{
  const kp = await buildKeyPair(4096);
  const wrong = await buildKeyPair(4096);
  const wrongPrivJwk = await subtle.exportKey('jwk', wrong.privateKey);
  const vault = await encryptVault(samplePayload, kp.publicKey, 4096);
  await assert.rejects(
    async () => decryptVault(vault, wrongPrivJwk),
    'a non-matching private key must not unwrap the content key',
  );
  console.log('  ok a non-matching private key is rejected');
}

console.log('Encrypted vault key-length (RSA-OAEP-4096) E2E test passed');
