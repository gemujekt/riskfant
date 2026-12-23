/**
 * @file core/module-state-json-size-policy.js
 * @module core/module-state-json-size-policy
 *
 * Shared size policy for module state JSON exports/imports.
 *
 * Module exports may carry a potentially sizeable, audit-only `measures`
 * projection. That projection is never restored by a module import, so it must
 * not consume the size budget of the state slices that are restored.
 * The complete JSON document still has a hard upper bound to limit parser and
 * memory pressure. Exporters apply the same policy before creating a file;
 * therefore every successfully created first-party module state export is
 * accepted by the corresponding size gates on re-import.
 */

export const MODULE_STATE_JSON_TOTAL_MAX_BYTES = 32 * 1024 * 1024;
export const EU_AI_ACT_IMPORTED_STATE_MAX_BYTES = 10 * 1024 * 1024;
export const GDPR_IMPORTED_STATE_MAX_BYTES = 5 * 1024 * 1024;

/**
 * Return the UTF-8 byte length of JSON, or Infinity for unserializable input.
 *
 * @param {*} value
 * @param {{ serializedText?: string }} [options]
 * @returns {number}
 */
export function jsonUtf8ByteLength(value, options = {}) {
  try {
    const serialized =
      typeof options.serializedText === 'string' ? options.serializedText : JSON.stringify(value);
    if (typeof serialized !== 'string') return Number.POSITIVE_INFINITY;
    if (typeof TextEncoder === 'function') {
      return new TextEncoder().encode(serialized).byteLength;
    }
    if (typeof Blob === 'function') return new Blob([serialized]).size;
    // Conservative fallback for runtimes without either Web API. It may reject
    // early for non-ASCII input, but can never undercount UTF-8 bytes.
    return serialized.length * 4;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/**
 * Evaluate a module state document against the two-tier size policy.
 * `importedSlices` represents alternative restore paths; the largest path is
 * compared with the existing per-module state limit.
 *
 * @param {object} options
 * @param {*} options.payload Complete parsed/exported document.
 * @param {*[]} [options.importedSlices]
 * @param {number} options.importedStateMaxBytes
 * @param {number} [options.totalMaxBytes]
 * @param {string} [options.serializedText] Exact export text, when available.
 * @returns {{valid: boolean, totalBytes: number, importedStateBytes: number, totalExceeded: boolean, importedStateExceeded: boolean}}
 */
export function evaluateModuleStateJsonSize(options) {
  const totalMaxBytes =
    Number(options?.totalMaxBytes) > 0
      ? Number(options.totalMaxBytes)
      : MODULE_STATE_JSON_TOTAL_MAX_BYTES;
  const importedStateMaxBytes = Number(options?.importedStateMaxBytes);
  const importedSlices = Array.isArray(options?.importedSlices) ? options.importedSlices : [];
  const totalBytes = jsonUtf8ByteLength(options?.payload, {
    serializedText: options?.serializedText,
  });
  const importedStateBytes = importedSlices.reduce(
    (largest, slice) => Math.max(largest, jsonUtf8ByteLength(slice)),
    0,
  );
  const totalExceeded = totalBytes > totalMaxBytes;
  const importedStateExceeded =
    !Number.isFinite(importedStateMaxBytes) || importedStateBytes > importedStateMaxBytes;

  return {
    valid: !totalExceeded && !importedStateExceeded,
    totalBytes,
    importedStateBytes,
    totalExceeded,
    importedStateExceeded,
  };
}

/**
 * Fail before a first-party export writes a file that its importer would reject.
 *
 * @param {Parameters<typeof evaluateModuleStateJsonSize>[0]} options
 * @returns {ReturnType<typeof evaluateModuleStateJsonSize>}
 */
export function assertModuleStateJsonExportSize(options) {
  const result = evaluateModuleStateJsonSize(options);
  if (result.valid) return result;
  const error = new RangeError(
    result.totalExceeded
      ? 'Module state JSON exceeds the safe total file-size limit.'
      : 'Module state JSON exceeds the imported state-slice size limit.',
  );
  error.code = result.totalExceeded
    ? 'module-state-json-total-too-large'
    : 'module-state-json-slice-too-large';
  error.sizePolicy = result;
  throw error;
}
