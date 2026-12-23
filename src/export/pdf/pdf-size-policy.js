/**
 * @file export/pdf/pdf-size-policy.js
 * Fail-closed size policy for every generated PDF.
 *
 * The raster policy (svg-raster.js) caps oversized logo rasters. This final
 * output guard is deliberately cause-independent: future charts, attachments,
 * or renderer changes cannot silently produce a 100+ MiB PDF.
 */

export const MAX_PDF_EXPORT_BYTES = 20 * 1024 * 1024;

function payloadByteLength(payload) {
  if (typeof payload === 'number') return payload;
  if (payload && Number.isFinite(payload.byteLength)) return payload.byteLength;
  if (payload && Number.isFinite(payload.size)) return payload.size;
  return 0;
}

/**
 * Assert that a complete PDF payload is non-empty and within the hard limit.
 *
 * @param {ArrayBuffer|ArrayBufferView|Blob|number} payload
 * @param {string} [label='PDF']
 * @returns {number} byte length
 */
export function assertPdfExportSize(payload, label = 'PDF') {
  const bytes = payloadByteLength(payload);
  if (!Number.isSafeInteger(bytes) || bytes <= 0) {
    throw new Error(`${label} rendering returned no valid bytes.`);
  }
  if (bytes > MAX_PDF_EXPORT_BYTES) {
    throw new Error(
      `${label} exceeds the hard export limit ` +
        `(${bytes} bytes > ${MAX_PDF_EXPORT_BYTES} bytes).`,
    );
  }
  return bytes;
}
