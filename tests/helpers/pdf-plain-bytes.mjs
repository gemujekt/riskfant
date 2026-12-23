/**
 * tests/helpers/pdf-plain-bytes.mjs
 *
 * The content streams of the PDF reports are compressed (FlateDecode).
 * Tests that look for text or structural features in the bytes therefore
 * read this form: every compressed stream is replaced by its inflated
 * content, everything else stays unchanged (latin1).
 */
import { inflateSync } from 'node:zlib';

/**
 * @param {Uint8Array|Buffer} bytes PDF bytes
 * @returns {string} latin1 text with inflated streams
 */
export function pdfPlainText(bytes) {
  const buffer = Buffer.from(bytes);
  const latin = buffer.toString('latin1');
  const parts = [];
  let cursor = 0;
  const re = /(?<!end)stream\r?\n/g;
  let match;
  while ((match = re.exec(latin))) {
    const start = match.index + match[0].length;
    const end = latin.indexOf('endstream', start);
    if (end < 0) break;
    const dict = latin.slice(latin.lastIndexOf('<<', match.index), match.index);
    parts.push(latin.slice(cursor, start));
    let content = buffer.subarray(start, end);
    if (/FlateDecode/.test(dict)) {
      try {
        content = inflateSync(content);
      } catch {
        // Not inflatable: keep the raw bytes.
      }
    }
    parts.push(Buffer.from(content).toString('latin1'));
    cursor = end;
    re.lastIndex = end;
  }
  parts.push(latin.slice(cursor));
  return parts.join('');
}
