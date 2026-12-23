/**
 * @file src/utils/stable-uuid.js
 * Deterministic, RFC-4122 v4-FORMAT-valid UUID generator shared across
 * modules that need stable, content-derived identifiers (OSCAL/Annex-IV
 * export, measures). The same seed always yields the same UUID.
 */

/**
 * FNV-1a 32-bit hash of a string, returned as an unsigned 32-bit integer.
 * @param {string} str
 * @param {number} seed initial offset basis
 * @returns {number} uint32
 */
function fnv1a32(str, seed) {
  let hash = seed >>> 0;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i) & 0xff;
    // hash *= 16777619, kept in 32-bit range without BigInt
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/** Format a uint32 as 8 lowercase hex chars. */
function hex8(n) {
  return (n >>> 0).toString(16).padStart(8, '0');
}

/**
 * Build an RFC-4122 v4-FORMAT-valid UUID deterministically from a seed string.
 *
 * The 128 bits come from four FNV-1a passes, each over a DISTINCT salted seed
 * (a per-word printable salt token, e.g. #0..#3) AND a distinct offset basis, so the four words are
 * genuinely independent and a one-character change in the seed avalanches across
 * the whole UUID. The same seed always yields the same UUID; different seeds
 * practically never collide for our small, structured seed set. The version
 * nibble is forced to `4` and the variant nibble to `8..b`, matching the v4
 * textual format expected by OSCAL/UUID consumers - this is a stable IDENTIFIER,
 * not a cryptographically random value.
 *
 * @param {string} seed stable content seed, e.g. "comp:" + systemId
 * @returns {string} 36-char UUID, lowercase
 */
export function stableUuid(seed) {
  const s = String(seed == null ? '' : seed);
  const a = fnv1a32(`${s}#0a`, 0x811c9dc5);
  const b = fnv1a32(`${s}#1b`, 0x9e3779b9);
  const c = fnv1a32(`${s}#2c`, 0x85ebca6b);
  const d = fnv1a32(`${s}#3d`, 0xc2b2ae35);
  const h = hex8(a) + hex8(b) + hex8(c) + hex8(d); // 32 hex chars / 128 bits

  const timeLow = h.slice(0, 8);
  const timeMid = h.slice(8, 12);
  // version nibble -> 4
  const timeHiVer = '4' + h.slice(13, 16);
  // variant nibble -> one of 8,9,a,b (derived from the existing hash nibble)
  const variantNibble = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  const clockSeq = variantNibble + h.slice(17, 20);
  const node = h.slice(20, 32);
  return `${timeLow}-${timeMid}-${timeHiVer}-${clockSeq}-${node}`;
}
