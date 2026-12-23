/**
 * @file export/zip-store.js
 * @module export/zip-store
 *
 * Generic, dependency-free STORED (uncompressed) ZIP writer + reader, plus a
 * reader for archives a standard tool repacked (`unzip`: STORED and DEFLATE
 * through the central directory).
 *
 * The evidence bundle needs both directions: write the file set into one .zip
 * for download, and read a .zip back into entries for the in-tool / CLI
 * verifier. The repo already ships a stored-ZIP *writer*
 * (src/export/zip-package.js); this module keeps a generic
 * read+write pair inside the export domain so the bundle does not import across
 * a module boundary and so verification has a paired reader.
 * The byte layout is the standard ZIP local-file/central-directory format with
 * method 0 (stored), so archives also round-trip through any external unzip.
 *
 * Deterministic: pass `opts.now` (Date) to pin the DOS timestamp; identical
 * entries + identical `now` produce a byte-identical archive.
 */

const encoder = new TextEncoder();
const decoder = new TextDecoder();

let crcTable = null;
function getCrcTable() {
  if (crcTable) return crcTable;
  crcTable = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    crcTable[n] = c >>> 0;
  }
  return crcTable;
}

export function crc32(bytes) {
  const table = getCrcTable();
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function toBytes(data) {
  if (data instanceof Uint8Array) return data;
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  return encoder.encode(String(data ?? ''));
}

function dosDateTime(date) {
  const d = date instanceof Date ? date : new Date();
  const year = Math.max(1980, d.getFullYear());
  const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const dosDate = ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { dosDate, dosTime };
}

function sanitizePath(path) {
  return String(path || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '')
    .split('/')
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');
}

/**
 * Write entries `[{ path, data }]` to a stored (uncompressed) ZIP.
 * @param {Array<{path:string,data:Uint8Array|ArrayBuffer|string}>} entries
 * @param {{now?:Date}} [opts]
 * @returns {Uint8Array}
 */
export function zipStored(entries, opts = {}) {
  const { dosDate, dosTime } = dosDateTime(opts.now instanceof Date ? opts.now : new Date());
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  let count = 0;

  for (const entry of entries || []) {
    const path = sanitizePath(entry.path);
    if (!path) continue;
    const nameBytes = encoder.encode(path);
    const data = toBytes(entry.data);
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true);
    lv.setUint16(4, 20, true);
    lv.setUint16(6, 0x0800, true);
    lv.setUint16(10, dosTime, true);
    lv.setUint16(12, dosDate, true);
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    local.set(nameBytes, 30);
    localParts.push(local, data);

    const central = new Uint8Array(46 + nameBytes.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true);
    cv.setUint16(4, 20, true);
    cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true);
    cv.setUint16(12, dosTime, true);
    cv.setUint16(14, dosDate, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint32(42, offset, true);
    central.set(nameBytes, 46);
    centralParts.push(central);

    offset += local.length + data.length;
    count += 1;
  }

  const centralSize = centralParts.reduce((s, p) => s + p.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true);
  ev.setUint16(8, count, true);
  ev.setUint16(10, count, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);

  const out = new Uint8Array(offset + centralSize + eocd.length);
  let p = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, p);
    p += part.length;
  }
  return out;
}

/**
 * Read a stored ZIP back into entries. Throws on a compressed (non-stored)
 * member rather than returning corrupt bytes.
 * @param {Uint8Array|ArrayBuffer} bytes
 * @returns {Array<{path:string,data:Uint8Array}>}
 */
export function unzipStored(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const entries = [];
  let off = 0;
  while (off + 30 <= u8.length && view.getUint32(off, true) === 0x04034b50) {
    const method = view.getUint16(off + 8, true);
    const size = view.getUint32(off + 18, true);
    const nameLen = view.getUint16(off + 26, true);
    const extraLen = view.getUint16(off + 28, true);
    const nameStart = off + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (method !== 0)
      throw new Error('[rkf zip-store] only STORED (method 0) entries are supported');
    const path = decoder.decode(u8.subarray(nameStart, nameStart + nameLen));
    entries.push({ path, data: u8.slice(dataStart, dataStart + size) });
    off = dataStart + size;
  }
  return entries;
}

const EOCD_SIG = 0x06054b50;
const CENTRAL_SIG = 0x02014b50;
const LOCAL_SIG = 0x04034b50;

/** Position of the end-of-central-directory record, or -1 (searched from the end, comment allowed). */
function findEocd(u8, view) {
  const min = Math.max(0, u8.length - 22 - 0xffff);
  for (let i = u8.length - 22; i >= min; i -= 1) {
    if (view.getUint32(i, true) === EOCD_SIG) return i;
  }
  return -1;
}

/** Limits for reading an archive from outside: members and unpacked size of the whole archive. */
export const UNZIP_LIMITS = Object.freeze({ maxEntries: 1000, maxTotalBytes: 256 * 1024 * 1024 });

/** The archive holds more members or unpacks to more data than the reader accepts. */
export class ZipLimitError extends Error {
  constructor(message) {
    super(`[rkf zip-store] ${message}`);
    this.name = 'ZipLimitError';
    this.code = 'zip-limit';
  }
}

/**
 * Inflate raw deflate data with the platform stream (browsers and Node 18+); no dependency. Stops as
 * soon as the data exceeds the size stated in the archive, so a small member cannot fill the memory.
 */
async function inflateRaw(data, size) {
  if (typeof DecompressionStream !== 'function') {
    throw new Error('[rkf zip-store] deflate is not supported in this environment');
  }
  const reader = new Blob([data])
    .stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))
    .getReader();
  const out = new Uint8Array(size);
  let at = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (at + value.length > size) {
      await reader.cancel().catch(() => {});
      throw new ZipLimitError('a member unpacks to more data than stated');
    }
    out.set(value, at);
    at += value.length;
  }
  return at === size ? out : out.subarray(0, at);
}

/**
 * Read a ZIP into entries through its central directory: STORED (method 0) and DEFLATE (method 8)
 * members, as written by this module or by a standard tool that repacked the archive (mail gateway,
 * archiver, operating system). Sizes and offsets come from the central directory, so members written
 * with a data descriptor (sizes zero in the local header) are read correctly. Directory members are
 * skipped. The CRC-32 of every member is checked. Throws on an archive without a central directory,
 * on ZIP64, encryption, an unknown method or a CRC mismatch rather than returning corrupt bytes, and
 * a ZipLimitError on more members or more unpacked data than the limits allow.
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {{maxEntries?:number,maxTotalBytes?:number}} [limits]
 * @returns {Promise<Array<{path:string,data:Uint8Array}>>}
 */
export async function unzip(bytes, limits = {}) {
  const { maxEntries, maxTotalBytes } = { ...UNZIP_LIMITS, ...limits };
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  const view = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const eocd = u8.length >= 22 ? findEocd(u8, view) : -1;
  if (eocd < 0) throw new Error('[rkf zip-store] not a ZIP archive (no central directory)');
  const count = view.getUint16(eocd + 10, true);
  const centralOffset = view.getUint32(eocd + 16, true);
  if (count === 0xffff || centralOffset === 0xffffffff) {
    throw new Error('[rkf zip-store] ZIP64 archives are not supported');
  }
  if (count > maxEntries) throw new ZipLimitError(`more than ${maxEntries} members`);
  const entries = [];
  let total = 0;
  let off = centralOffset;
  for (let i = 0; i < count; i += 1) {
    if (off + 46 > u8.length || view.getUint32(off, true) !== CENTRAL_SIG) {
      throw new Error('[rkf zip-store] damaged central directory');
    }
    const flags = view.getUint16(off + 8, true);
    const method = view.getUint16(off + 10, true);
    const crc = view.getUint32(off + 16, true);
    const compressedSize = view.getUint32(off + 20, true);
    const size = view.getUint32(off + 24, true);
    const nameLen = view.getUint16(off + 28, true);
    const extraLen = view.getUint16(off + 30, true);
    const commentLen = view.getUint16(off + 32, true);
    const localOffset = view.getUint32(off + 42, true);
    const path = decoder.decode(u8.subarray(off + 46, off + 46 + nameLen));
    off += 46 + nameLen + extraLen + commentLen;
    if (path.endsWith('/') && size === 0) continue;
    if (flags & 0x1) throw new Error('[rkf zip-store] encrypted entries are not supported');
    if (compressedSize === 0xffffffff || size === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error('[rkf zip-store] ZIP64 archives are not supported');
    }
    total += size;
    if (total > maxTotalBytes) throw new ZipLimitError(`more than ${maxTotalBytes} bytes unpacked`);
    if (localOffset + 30 > u8.length || view.getUint32(localOffset, true) !== LOCAL_SIG) {
      throw new Error('[rkf zip-store] damaged local file header');
    }
    const dataStart =
      localOffset +
      30 +
      view.getUint16(localOffset + 26, true) +
      view.getUint16(localOffset + 28, true);
    if (dataStart + compressedSize > u8.length) {
      throw new Error('[rkf zip-store] truncated archive');
    }
    const raw = u8.subarray(dataStart, dataStart + compressedSize);
    let data;
    if (method === 0) data = raw.slice();
    else if (method === 8) data = await inflateRaw(raw, size);
    else throw new Error(`[rkf zip-store] unsupported compression method ${method}`);
    if (data.length !== size || crc32(data) !== crc) {
      throw new Error(`[rkf zip-store] CRC or size mismatch in ${path}`);
    }
    entries.push({ path, data });
  }
  return entries;
}
