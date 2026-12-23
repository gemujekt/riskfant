/**
 * @file export/integrity.js
 * @module export/integrity
 *
 * Single source of truth for canonical hashing + integrity primitives used by
 * riskfant exports. New code MUST import them here.
 *
 * Runtime contract: browser + Node (>=18). Uses Web Crypto
 * (`globalThis.crypto.subtle`) where it exists, `TextEncoder`/`TextDecoder`
 * and `btoa`/`atob`. Browsers expose `crypto.subtle` only in a secure context
 * (https, localhost, file:// in Chromium); the app served over plain http in
 * an intranet has none. The asynchronous SHA-256 functions then fall back to
 * the portable implementation below, whose output is bit-identical.
 * This module is the one shared hash module of the exports and of the
 * offline assessment repository; new code MUST hash here.
 * No `eval`, no network: safe under the strict delivery CSP.
 */

export const INTEGRITY_HASH_PREFIX = 'sha256:';

/**
 * Deterministic JSON serialization with keys sorted on every object level.
 * Arrays keep their order (meaningful). `undefined`/function values are
 * dropped, mirroring `JSON.stringify`. This is what makes a SHA-256 over a
 * structure reproducible regardless of property insertion order.
 *
 * @param {unknown} value
 * @returns {string}
 */
export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return '[' + value.map(canonicalStringify).join(',') + ']';
  const keys = Object.keys(value).sort();
  const parts = keys
    .map((key) => {
      const v = value[key];
      if (typeof v === 'undefined' || typeof v === 'function') return null;
      return JSON.stringify(key) + ':' + canonicalStringify(v);
    })
    .filter((part) => part !== null);
  return '{' + parts.join(',') + '}';
}

// FIPS 180-4 round constants of the portable SHA-256. It serves fail-closed
// read paths that cannot become asynchronous (for example a portfolio
// aggregation over already persisted snapshots) and runtimes without
// crypto.subtle (insecure context). Where Web Crypto exists, the asynchronous
// functions keep using it.
const SHA256_K = Object.freeze([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

const SHA256_INITIAL = Object.freeze([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
]);

/** Bytes hashed per step of the asynchronous portable digest before it
 * yields to the event loop (a 24 MiB document does not freeze the page). */
export const PORTABLE_SHA256_CHUNK_BYTES = 1024 * 1024;

function rotateRight32(value, bits) {
  return (value >>> bits) | (value << (32 - bits));
}

/** Incremental SHA-256 state (FIPS 180-4) over bytes. */
function createSha256State() {
  return {
    hash: Uint32Array.from(SHA256_INITIAL),
    words: new Uint32Array(64),
    block: new Uint8Array(64),
    blockLength: 0,
    length: 0,
  };
}

function compressBlock(state, bytes, offset) {
  const { hash, words } = state;
  for (let index = 0; index < 16; index += 1) {
    const at = offset + index * 4;
    words[index] =
      ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
  }
  for (let index = 16; index < 64; index += 1) {
    const left = words[index - 15];
    const right = words[index - 2];
    const sigma0 = rotateRight32(left, 7) ^ rotateRight32(left, 18) ^ (left >>> 3);
    const sigma1 = rotateRight32(right, 17) ^ rotateRight32(right, 19) ^ (right >>> 10);
    words[index] = (words[index - 16] + sigma0 + words[index - 7] + sigma1) >>> 0;
  }
  let a = hash[0];
  let b = hash[1];
  let c = hash[2];
  let d = hash[3];
  let e = hash[4];
  let f = hash[5];
  let g = hash[6];
  let h = hash[7];
  for (let index = 0; index < 64; index += 1) {
    const sum1 = rotateRight32(e, 6) ^ rotateRight32(e, 11) ^ rotateRight32(e, 25);
    const choose = (e & f) ^ (~e & g);
    const temp1 = (h + sum1 + choose + SHA256_K[index] + words[index]) >>> 0;
    const sum0 = rotateRight32(a, 2) ^ rotateRight32(a, 13) ^ rotateRight32(a, 22);
    const majority = (a & b) ^ (a & c) ^ (b & c);
    const temp2 = (sum0 + majority) >>> 0;
    h = g;
    g = f;
    f = e;
    e = (d + temp1) >>> 0;
    d = c;
    c = b;
    b = a;
    a = (temp1 + temp2) >>> 0;
  }
  hash[0] = (hash[0] + a) >>> 0;
  hash[1] = (hash[1] + b) >>> 0;
  hash[2] = (hash[2] + c) >>> 0;
  hash[3] = (hash[3] + d) >>> 0;
  hash[4] = (hash[4] + e) >>> 0;
  hash[5] = (hash[5] + f) >>> 0;
  hash[6] = (hash[6] + g) >>> 0;
  hash[7] = (hash[7] + h) >>> 0;
}

function updateSha256(state, bytes) {
  let offset = 0;
  state.length += bytes.length;
  if (state.blockLength > 0) {
    const take = Math.min(64 - state.blockLength, bytes.length);
    state.block.set(bytes.subarray(0, take), state.blockLength);
    state.blockLength += take;
    offset = take;
    if (state.blockLength < 64) return;
    compressBlock(state, state.block, 0);
    state.blockLength = 0;
  }
  for (; offset + 64 <= bytes.length; offset += 64) compressBlock(state, bytes, offset);
  if (offset < bytes.length) {
    state.block.set(bytes.subarray(offset), 0);
    state.blockLength = bytes.length - offset;
  }
}

function finishSha256(state) {
  const length = state.length;
  const tail = new Uint8Array(state.blockLength + 9 <= 64 ? 64 : 128);
  tail.set(state.block.subarray(0, state.blockLength));
  tail[state.blockLength] = 0x80;
  const view = new DataView(tail.buffer);
  // Message length in bits as a 64-bit big-endian integer (lengths below
  // 2^53 bytes; the high word holds length / 2^29).
  view.setUint32(tail.length - 8, Math.floor(length / 0x20000000), false);
  view.setUint32(tail.length - 4, ((length % 0x20000000) * 8) >>> 0, false);
  for (let offset = 0; offset < tail.length; offset += 64) compressBlock(state, tail, offset);
  let hex = '';
  for (const word of state.hash) hex += word.toString(16).padStart(8, '0');
  return hex;
}

// Input contract: a Uint8Array is used as is; anything else (ArrayBuffer, byte array, nullish)
// goes through new Uint8Array().
function asBytes(bytes) {
  return bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
}

/**
 * Portable synchronous SHA-256 over bytes, without Web Crypto.
 * @param {Uint8Array|ArrayBuffer|number[]} bytes
 * @returns {string} 64 lowercase hexadecimal characters
 */
export function sha256HexOfBytesSync(bytes) {
  const state = createSha256State();
  updateSha256(state, asBytes(bytes));
  return finishSha256(state);
}

/**
 * Deterministic synchronous SHA-256 over a UTF-8 string.
 * @param {string} str
 * @returns {string} 64 lowercase hexadecimal characters
 */
export function sha256HexSync(str) {
  return sha256HexOfBytesSync(new TextEncoder().encode(String(str ?? '')));
}

/** Synchronous counterpart of canonicalHash() for bounded local read paths. */
export function canonicalHashSync(value) {
  return INTEGRITY_HASH_PREFIX + sha256HexSync(canonicalStringify(value));
}

function nextTask() {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * Portable asynchronous SHA-256 over bytes, without Web Crypto: hashes in
 * steps of `chunkBytes` and yields to the event loop between them.
 * @param {Uint8Array|ArrayBuffer|number[]} bytes
 * @returns {Promise<string>} 64 lowercase hexadecimal characters
 */
export async function sha256HexOfBytesPortable(
  bytes,
  { chunkBytes = PORTABLE_SHA256_CHUNK_BYTES } = {},
) {
  const view = asBytes(bytes);
  const step = Math.max(64, Math.floor(Number(chunkBytes) / 64) * 64 || 64);
  const state = createSha256State();
  for (let offset = 0; offset < view.length; offset += step) {
    if (offset > 0) await nextTask();
    updateSha256(state, view.subarray(offset, Math.min(view.length, offset + step)));
  }
  return finishSha256(state);
}

/** Web Crypto digest of this runtime (secure context), else null. */
function subtleDigest() {
  const c = (typeof globalThis !== 'undefined' && globalThis.crypto) || null;
  return c && c.subtle && typeof c.subtle.digest === 'function' ? c.subtle : null;
}

/** True when SHA-256 runs on Web Crypto, false when the portable code runs. */
export function hasWebCryptoDigest() {
  return subtleDigest() !== null;
}

/**
 * SHA-256 hex (64 chars, no prefix) over raw bytes. Web Crypto where it
 * exists, otherwise the bit-identical portable implementation.
 * @param {Uint8Array|ArrayBuffer|number[]} bytes
 * @returns {Promise<string>}
 */
export async function sha256HexOfBytes(bytes) {
  const view = asBytes(bytes);
  const subtle = subtleDigest();
  if (!subtle) return sha256HexOfBytesPortable(view);
  const buf = await subtle.digest('SHA-256', view);
  const out = new Uint8Array(buf);
  let hex = '';
  for (let i = 0; i < out.length; i++) hex += out[i].toString(16).padStart(2, '0');
  return hex;
}

/**
 * SHA-256 hex (64 chars, no prefix) over a UTF-8 string.
 * @param {string} str
 * @returns {Promise<string>}
 */
export async function sha256Hex(str) {
  return sha256HexOfBytes(new TextEncoder().encode(String(str ?? '')));
}

/**
 * Prefixed (`sha256:<hex>`) hash over a JSON-serializable value, via the
 * canonical (sorted-key) serialization.
 * @param {unknown} value
 * @returns {Promise<string>}
 */
export async function canonicalHash(value) {
  return INTEGRITY_HASH_PREFIX + (await sha256Hex(canonicalStringify(value)));
}

/**
 * Prefixed (`sha256:<hex>`) hash over raw bytes - for hashing file contents
 * (PDF/XLSX/JSON) inside a bundle manifest.
 * @param {Uint8Array} bytes
 * @returns {Promise<string>}
 */
export async function hashBytes(bytes) {
  return INTEGRITY_HASH_PREFIX + (await sha256HexOfBytes(bytes));
}

/** UTF-8 encode a string to bytes. */
export function utf8(str) {
  return new TextEncoder().encode(String(str ?? ''));
}

/** UTF-8 decode bytes to a string. */
export function fromUtf8(bytes) {
  return new TextDecoder().decode(
    bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []),
  );
}

/** Base64-encode bytes (chunked so large inputs do not blow the call stack). */
export function bytesToBase64(bytes) {
  const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < arr.length; i += chunk) {
    binary += String.fromCharCode.apply(null, arr.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Decode base64 to bytes; returns null on malformed input. */
export function base64ToBytes(value) {
  try {
    const binary = atob(String(value || ''));
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}
