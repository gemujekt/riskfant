// Reads exported files in the browser tests: text of a PDF, sheets of a workbook, paragraphs of a Word
// document and entries of a ZIP file. Node built-ins only.
import zlib from 'node:zlib';

/** Entries of a ZIP file: Map(name → Buffer). */
export function unzip(bytes) {
  const out = new Map();
  let end = bytes.length - 22;
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end -= 1;
  let at = bytes.readUInt32LE(end + 16);
  for (let n = bytes.readUInt16LE(end + 10); n > 0; n -= 1) {
    const method = bytes.readUInt16LE(at + 10);
    const size = bytes.readUInt32LE(at + 20);
    const [name, extra, comment] = [28, 30, 32].map((o) => bytes.readUInt16LE(at + o));
    const local = bytes.readUInt32LE(at + 42);
    const start = local + 30 + bytes.readUInt16LE(local + 26) + bytes.readUInt16LE(local + 28);
    const data = bytes.subarray(start, start + size);
    out.set(bytes.toString('utf8', at + 46, at + 46 + name), method === 8 ? zlib.inflateRawSync(data) : data);
    at += 46 + name + extra + comment;
  }
  return out;
}

const plain = (xml) =>
  xml
    .split(/<[^<>]+>/)
    .join('')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

/** Sheets of a workbook: { sheet name: [[cell, …], …] }. */
export function workbook(bytes) {
  const files = unzip(bytes);
  const read = (name) => files.get(name)?.toString('utf8') || '';
  const shared = [...read('xl/sharedStrings.xml').matchAll(/<si>(.*?)<\/si>/gs)].map((m) => plain(m[1]));
  const rels = Object.fromEntries([...read('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*>/g)].map(([r]) => [r.match(/Id="([^"]+)"/)[1], r.match(/Target="([^"]+)"/)[1].replace(/^\/?(xl\/)?/, '')]));
  const sheets = {};
  for (const [tag] of read('xl/workbook.xml').matchAll(/<sheet [^>]*>/g)) {
    const xml = read(`xl/${rels[tag.match(/r:id="([^"]+)"/)[1]]}`);
    sheets[plain(tag.match(/name="([^"]+)"/)[1])] = [...xml.matchAll(/<row [^>]*>(.*?)<\/row>/gs)].map(([, row]) => {
      const cells = [];
      for (const [, attrs, body = ''] of row.matchAll(/<c ([^>]*?)(?:\/>|>(.*?)<\/c>)/gs)) {
        const col = [...attrs.match(/r="([A-Z]+)/)[1]].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
        const value = plain(body.match(/<(?:v|is)>(.*?)<\/(?:v|is)>/s)?.[1] || '');
        cells[col] = /t="s"/.test(attrs) ? shared[Number(value)] : value;
      }
      return Array.from(cells, (c) => c ?? '');
    });
  }
  return sheets;
}
/** Second cell of the row that starts with this label. */
export const valueOf = (rows, label) => rows.find((r) => r[0] === label)?.[1];

/** Paragraphs of a Word document, cells of a table one after the other; "\n" for a line break. */
export const paragraphs = (bytes) =>
  [...unzip(bytes).get('word/document.xml').toString('utf8').matchAll(/<w:p[ >].*?<\/w:p>/gs)]
    .map(([p]) => [...p.matchAll(/<w:br\/>|<w:t[ >].*?<\/w:t>/gs)].map(([t]) => (t === '<w:br/>' ? '\n' : plain(t))).join(''))
    .filter(Boolean);
/** The paragraph after a label: value of a two-column table. */
export const after = (list, label) => list[list.indexOf(label) + 1];

const WIN = { 0x80: '€', 0x82: '‚', 0x84: '„', 0x85: '…', 0x91: '‘', 0x92: '’', 0x93: '“', 0x94: '”', 0x95: '•', 0x96: '–', 0x97: '—' };
/** Text of a PDF written with the standard fonts; line breaks and hyphens of the layout are joined. */
export function pdfText(bytes) {
  const raw = bytes.toString('latin1');
  const out = [];
  for (const m of raw.matchAll(/stream\r?\n/g)) {
    const start = m.index + m[0].length;
    const data = bytes.subarray(start, raw.indexOf('endstream', start));
    let page;
    try {
      page = zlib.inflateSync(data).toString('latin1');
    } catch {
      page = data.toString('latin1');
    }
    if (!/\bBT\b/.test(page)) continue;
    for (const [, s] of page.matchAll(/\(((?:\\.|[^\\()])*)\)\s*Tj/gs))
      out.push(s.replace(/\\([0-7]{3})/g, (_, o) => String.fromCharCode(parseInt(o, 8))).replace(/\\(.)/gs, '$1').replace(/[\x80-\x9f]/g, (c) => WIN[c.charCodeAt(0)] || c));
  }
  return out.join(' ').replace(/\s+/g, ' ');
}
