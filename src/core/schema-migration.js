/**
 * @file core/schema-migration.js
 * @module core/schema-migration
 *
 * Pure version helpers for versioned import payloads: parse a version marker
 * ("1.0" / 1 / "v2.3" -> {major, minor}) and compare two parsed versions.
 * Readers use them to tell a payload from a newer writer (forward-incompatible,
 * rejected as a future version) from an unsupported one.
 */

/** Parse a version marker into { major, minor }, or null if unparseable. */
export function parseSchemaVersion(value) {
  if (value == null || value === '') return null;
  const match = String(value).match(/(\d+)(?:\.(\d+))?/);
  if (!match) return null;
  return { major: parseInt(match[1], 10), minor: match[2] ? parseInt(match[2], 10) : 0 };
}

/** Compare two parsed versions: -1 (a<b), 0 (equal), 1 (a>b). */
export function compareSchemaVersion(a, b) {
  if (!a || !b) return 0;
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  return 0;
}
