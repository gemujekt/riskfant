/**
 * @file utils/random-uuid.js
 * @module utils/random-uuid
 *
 * RFC 4122 version 4 UUIDs in secure and insecure contexts.
 * `crypto.randomUUID()` exists only in a secure context (https, localhost,
 * file:// in Chromium); a build served over plain http in an intranet lacks
 * it. `crypto.getRandomValues()` is available in both, so the
 * fallback draws the same 122 random bits from it and sets the version and
 * variant bits like randomUUID() does. Never Math.random(): the identifiers
 * name database incarnations and write operations across tabs.
 */

/**
 * @param {Crypto|undefined} [cryptoRef]
 * @returns {string} lowercase UUID v4
 * @throws {Error} when the runtime has no cryptographic random source
 */
export function randomUuidV4(cryptoRef = globalThis.crypto) {
  if (typeof cryptoRef?.randomUUID === 'function') return cryptoRef.randomUUID();
  if (typeof cryptoRef?.getRandomValues !== 'function')
    throw new Error('[rkf uuid] crypto.getRandomValues is unavailable in this runtime.');
  const bytes = cryptoRef.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  let hex = '';
  for (const byte of bytes) hex += byte.toString(16).padStart(2, '0');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/** randomUuidV4() or null instead of an exception (fail-closed callers). */
export function randomUuidV4OrNull(cryptoRef = globalThis.crypto) {
  try {
    return randomUuidV4(cryptoRef);
  } catch {
    return null;
  }
}
