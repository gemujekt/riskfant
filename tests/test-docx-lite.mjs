/**
 * @file tests/test-docx-lite.mjs
 *
 * Unit gate for the dependency-free OOXML (.docx) writer in
 * src/export/docx-lite.js. Pure Node ESM, no framework - mirrors the repo's
 * plain-.mjs test convention.
 *
 * Covers:
 *   - the package contains exactly the 7 required parts;
 *   - document.xml parses (balanced tags) and carries one <w:body> + <w:sectPr>;
 *   - styles.xml has docDefaults, a default Normal, Heading1-3 with w:outlineLvl,
 *     and a RkfTable style with real w:tblBorders;
 *   - a colour run emits <w:color w:val="...">;
 *   - a table emits <w:tbl> + per-column <w:gridCol> (count === header count)
 *     + per-cell <w:shd> shading; an empty table emits exactly ONE <w:tr>;
 *   - the real Word TOC field is present (w:fldChar begin + instrText TOC);
 *   - deterministic byte-identical output for a fixed `now` (TZ pinned UTC);
 *   - the STRICTER cleaner strips C0/C1 controls AND unpaired surrogates while
 *     keeping valid surrogate pairs, escapes XML metacharacters, and the
 *     resulting bytes round-trip through unzipStored and parse.
 *
 * Run: node tests/test-docx-lite.mjs
 */

// Determinism over the DOS timestamp + ISO core-props is only guaranteed for a
// fixed TZ; pin it before importing anything that may read the clock.
process.env.TZ = 'UTC';

import assert from 'node:assert/strict';
import {
  createDoc,
  docxParts,
  writeDocxBytes,
  DOCX_MIME_TYPE,
  cleanXmlText,
} from '../src/export/docx-lite.js';
import { unzipStored } from '../src/export/zip-store.js';

const txt = (bytes) => Buffer.from(bytes).toString('utf-8');
const FIXED_NOW = new Date('2026-06-17T00:00:00.000Z');

let pass = 0;
let fail = 0;
async function test(name, fn) {
  try {
    await fn();
    pass++;
    console.log('  ✓', name);
  } catch (err) {
    fail++;
    console.error('  ✗', name, '\n     ', err && err.message);
  }
}

/**
 * Minimal strict well-formedness check for the XML we emit: verifies that
 * every start tag is matched by an end tag in the right nesting order, while
 * ignoring the XML declaration, self-closing tags, and attribute contents.
 * This is deliberately dependency-free (no DOMParser in Node).
 */
function assertBalancedXml(xmlText, label) {
  const stack = [];
  const tagRe = /<(\/?)([A-Za-z_][\w:.-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
  let m;
  while ((m = tagRe.exec(xmlText)) !== null) {
    const closing = m[1] === '/';
    const name = m[2];
    const selfClose = m[4] === '/';
    if (name.startsWith('?') || name.toLowerCase() === 'xml') continue;
    if (selfClose) continue;
    if (closing) {
      const top = stack.pop();
      assert.equal(top, name, `${label}: mismatched </${name}> (open was <${top}>)`);
    } else {
      stack.push(name);
    }
  }
  assert.equal(stack.length, 0, `${label}: unclosed tags ${stack.join(',')}`);
}

/** Build a representative document exercising every block type. */
function sampleDoc() {
  const doc = createDoc();
  doc
    .cover({
      title: 'riskfant',
      subtitle: 'EU AI Act and GDPR',
      reportTitle: 'Risk Assessment Report',
      meta: [
        ['System', 'Payment Agent'],
        ['Version', 'v1.0'],
        ['Created', '2026-06-17'],
      ],
    })
    .pageBreak()
    .tableOfContents()
    .pageBreak()
    .heading('Analysis', 1, { bookmark: 'analysis' })
    .paragraph('Highest residual risk band: high.')
    .paragraph([
      { text: 'Coloured ', color: 'C62828', bold: true },
      { text: 'run.', color: '2E7D32' },
    ])
    .landscapeSection()
    .table({
      headers: ['Threat', 'Residual'],
      rows: [
        ['Prompt injection', { text: 'high', fill: 'C62828', color: 'FFFFFF' }],
        ['Data poisoning', { text: 'medium', fill: 'F5A623', color: '1A1A18' }],
      ],
    })
    .heading('GDPR', 1, { bookmark: 'dsgvo' })
    .keyValue([
      ['DPIA status', 'DPIA Required'],
      ['WP248 score', '5'],
    ])
    .legalNotice(['This tool is an aid and does not constitute legal advice.']);
  return doc;
}

console.log('docx-lite OOXML writer');

await test('package contains exactly the 9 required parts', async () => {
  const parts = docxParts(sampleDoc(), { now: FIXED_NOW });
  const paths = parts.map((p) => p.path);
  for (const required of [
    '[Content_Types].xml',
    '_rels/.rels',
    'word/document.xml',
    'word/_rels/document.xml.rels',
    'word/styles.xml',
    'word/settings.xml',
    'word/footer1.xml',
    'docProps/core.xml',
    'docProps/app.xml',
  ]) {
    assert.ok(paths.includes(required), `missing part ${required}`);
  }
  assert.equal(paths.length, 9, `expected 9 parts, got ${paths.length}`);
});

await test('document.xml parses (balanced) with one body + one sectPr', async () => {
  const docXml = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  assertBalancedXml(docXml, 'document.xml');
  assert.equal((docXml.match(/<w:body>/g) || []).length, 1, 'exactly one <w:body>');
  // One final portrait sectPr in the body + one landscape sectPr inside a pPr.
  assert.ok(/<w:sectPr>/.test(docXml), 'has a <w:sectPr>');
  assert.ok(/w:orient="landscape"/.test(docXml), 'landscape section emitted');
});

await test('all 9 parts are individually well-formed XML', async () => {
  for (const part of docxParts(sampleDoc(), { now: FIXED_NOW })) {
    assertBalancedXml(part.data, part.path);
    assert.ok(part.data.startsWith('<?xml'), `${part.path} has an XML declaration`);
  }
});

await test('styles.xml: docDefaults + default Normal + Heading1-3 outlineLvl + RkfTable borders', async () => {
  const styles = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/styles.xml',
  ).data;
  assert.ok(/<w:docDefaults>/.test(styles), 'docDefaults present');
  assert.ok(
    /<w:style w:type="paragraph" w:default="1" w:styleId="Normal">/.test(styles),
    'default Normal style present',
  );
  for (const lvl of [1, 2, 3]) {
    const re = new RegExp(`w:styleId="Heading${lvl}"[\\s\\S]*?<w:outlineLvl w:val="${lvl - 1}"/>`);
    assert.ok(re.test(styles), `Heading${lvl} carries outlineLvl ${lvl - 1}`);
  }
  assert.ok(/w:styleId="RkfTable"/.test(styles), 'RkfTable style present');
  const rkfTable = styles.slice(styles.indexOf('w:styleId="RkfTable"'));
  assert.ok(/<w:tblBorders>/.test(rkfTable), 'RkfTable carries real w:tblBorders');
});

await test('a colour run emits <w:color w:val="...">', async () => {
  const docXml = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  assert.ok(/<w:color w:val="C62828"\/>/.test(docXml), 'red run colour present');
  assert.ok(/<w:color w:val="2E7D32"\/>/.test(docXml), 'green run colour present');
});

await test('a table emits <w:tbl> + gridCol(count==headers) + <w:shd> fills', async () => {
  const docXml = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  assert.ok(/<w:tbl>/.test(docXml), '<w:tbl> present');
  // The 2-column threat table -> a <w:tblGrid> with exactly two <w:gridCol>.
  const gridBlock = docXml.slice(docXml.indexOf('<w:tblGrid>'), docXml.indexOf('</w:tblGrid>'));
  assert.equal((gridBlock.match(/<w:gridCol /g) || []).length, 2, 'two gridCols for a 2-col table');
  // Per-cell risk shading present.
  assert.ok(
    /<w:shd w:val="clear" w:color="auto" w:fill="C62828"\/>/.test(docXml),
    'red risk cell shaded',
  );
  assert.ok(
    /<w:shd w:val="clear" w:color="auto" w:fill="F5A623"\/>/.test(docXml),
    'amber risk cell shaded',
  );
});

await test('table header repeats (w:tblHeader) and uses the PDF header fill + dark ink', async () => {
  const docXml = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  assert.ok(/<w:tblHeader\/>/.test(docXml), 'header row marked to repeat');
  // PDF parity: header is the accent mixed 16 % into white (#F3E2DB, brand theme)
  // with dark INK text - NOT a solid accent header.
  assert.ok(
    /<w:shd w:val="clear" w:color="auto" w:fill="F3E2DB"\/>/.test(docXml),
    'header row carries the PDF header fill',
  );
  // Header text is the dark PDF ink (a 1A1A18 run sits inside the header row).
  const headerRow = docXml.slice(docXml.indexOf('<w:tr><w:trPr><w:tblHeader/>'));
  assert.ok(/<w:color w:val="1A1A18"\/>/.test(headerRow), 'header text is dark ink (1A1A18)');
  // A solid accent header fill must NOT be emitted anywhere.
  assert.ok(
    !/<w:shd w:val="clear" w:color="auto" w:fill="B64A1B"\/>/.test(docXml),
    'no solid accent (B64A1B) header shd is emitted',
  );
});

await test('cells use <w:tcMar> (valid OOXML) and never <w:tcMargin>', async () => {
  const docXml = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  // CT_TcMar is the per-cell margins element; <w:tcMargin> is not in the schema.
  assert.ok(/<w:tcMar>/.test(docXml), 'cells emit <w:tcMar>');
  assert.ok(!/<w:tcMargin>/.test(docXml), 'cells never emit the invalid <w:tcMargin>');
});

await test('empty-table is handled: header-only -> exactly one <w:tr>', async () => {
  const doc = createDoc();
  doc.table({ headers: ['A', 'B', 'C'], rows: [] });
  const docXml = docxParts(doc, { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  assert.equal((docXml.match(/<w:tr>/g) || []).length, 1, 'exactly one row (the header)');
  const gridBlock = docXml.slice(docXml.indexOf('<w:tblGrid>'), docXml.indexOf('</w:tblGrid>'));
  assert.equal((gridBlock.match(/<w:gridCol /g) || []).length, 3, 'three gridCols');
  assertBalancedXml(docXml, 'empty-table document.xml');
  // Must still round-trip through the STORED ZIP.
  const bytes = writeDocxBytes(doc, { now: FIXED_NOW });
  const back = unzipStored(bytes);
  assert.ok(
    back.some((e) => e.path === 'word/document.xml'),
    'round-trips through unzipStored',
  );
});

await test('a table with NO headers still emits a header <w:tr> (zero-tr is invalid OOXML)', async () => {
  const doc = createDoc();
  doc.table({ headers: [], rows: [['x', 'y']] });
  const docXml = docxParts(doc, { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  // header (blank) + one body row = two <w:tr>; never zero.
  assert.equal((docXml.match(/<w:tr>/g) || []).length, 2, 'header + one body row');
});

await test('real Word TOC field present (fldChar begin + instrText TOC)', async () => {
  const docXml = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  assert.ok(/<w:fldChar w:fldCharType="begin"\/>/.test(docXml), 'fldChar begin present');
  assert.ok(/<w:fldChar w:fldCharType="separate"\/>/.test(docXml), 'fldChar separate present');
  assert.ok(/<w:fldChar w:fldCharType="end"\/>/.test(docXml), 'fldChar end present');
  assert.ok(
    /<w:instrText xml:space="preserve"> TOC \\o "1-2" \\h \\z \\u <\/w:instrText>/.test(docXml),
    'instrText TOC field code present',
  );
  // The cached field result lists the chapters as links
  // to their headings instead of an "update field" hint.
  assert.ok(/<w:hyperlink w:anchor="analysis"/.test(docXml), 'toc entry links to its heading');
  assert.ok(!/Update field|Feld aktualisieren/.test(docXml), 'no update hint');
});

await test('headings carry navigation bookmarks resolvable by the TOC field', async () => {
  const docXml = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  assert.ok(/<w:bookmarkStart w:id="\d+" w:name="analysis"\/>/.test(docXml), 'analysis bookmark');
  assert.ok(/<w:bookmarkStart w:id="\d+" w:name="dsgvo"\/>/.test(docXml), 'dsgvo bookmark');
  // bookmark ids are unique across headings
  const ids = [...docXml.matchAll(/<w:bookmarkStart w:id="(\d+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, 'bookmark ids are unique');
});

await test('[Content_Types].xml Overrides reference document/styles/core/app', async () => {
  const ct = docxParts(sampleDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === '[Content_Types].xml',
  ).data;
  for (const part of [
    '/word/document.xml',
    '/word/styles.xml',
    '/word/settings.xml',
    '/word/footer1.xml',
    '/docProps/core.xml',
    '/docProps/app.xml',
  ]) {
    assert.ok(ct.includes(`PartName="${part}"`), `Override for ${part}`);
  }
});

await test('docProps reuse the approved "riskfant" creator strings', async () => {
  const parts = docxParts(sampleDoc(), { now: FIXED_NOW });
  const core = parts.find((p) => p.path === 'docProps/core.xml').data;
  const app = parts.find((p) => p.path === 'docProps/app.xml').data;
  assert.ok(
    /<dc:creator>riskfant<\/dc:creator>/.test(core),
    'core creator string',
  );
  assert.ok(
    /<Application>riskfant<\/Application>/.test(app),
    'app Application string',
  );
  // the injected `now` lands in the core ISO timestamps.
  assert.ok(core.includes('2026-06-17T00:00:00.000Z'), 'now stamped into core props');
});

await test('determinism: identical doc + identical now (TZ=UTC) -> byte-identical', async () => {
  const a = writeDocxBytes(sampleDoc(), { now: FIXED_NOW });
  const b = writeDocxBytes(sampleDoc(), { now: FIXED_NOW });
  assert.ok(Buffer.from(a).equals(Buffer.from(b)), 'same now -> identical bytes');
  const c = writeDocxBytes(sampleDoc(), { now: new Date('2026-06-18T09:30:00.000Z') });
  assert.ok(!Buffer.from(a).equals(Buffer.from(c)), 'different now -> different bytes');
});

await test('writeDocxBytes output round-trips through unzipStored to the 9 parts', async () => {
  const bytes = writeDocxBytes(sampleDoc(), { now: FIXED_NOW });
  const back = unzipStored(bytes);
  const paths = back.map((e) => e.path).sort();
  assert.deepEqual(
    paths,
    [
      '[Content_Types].xml',
      '_rels/.rels',
      'docProps/app.xml',
      'docProps/core.xml',
      'word/_rels/document.xml.rels',
      'word/document.xml',
      'word/settings.xml',
      'word/footer1.xml',
      'word/styles.xml',
    ].sort(),
  );
  // The unzipped document.xml is still well-formed.
  assertBalancedXml(
    txt(back.find((e) => e.path === 'word/document.xml').data),
    'unzipped document.xml',
  );
});

await test('cleaner: strips C0/C1 controls AND unpaired surrogates, keeps valid pairs', async () => {
  // A lone high surrogate, a lone low surrogate, and C0/C1 controls -> gone.
  const loneHigh = '\uD800';
  const loneLow = '\uDC00';
  const dirty = `a${loneHigh}bcdefg${loneLow}h`;
  const cleaned = cleanXmlText(dirty);
  assert.ok(!/[\uD800-\uDBFF]/.test(cleaned), 'no lone high surrogate remains');
  assert.ok(!/[\uDC00-\uDFFF]/.test(cleaned), 'no lone low surrogate remains');
  const isControl = (code) =>
    (code < 0x20 && ![0x09, 0x0a, 0x0d].includes(code)) || (code >= 0x7f && code <= 0x9f);
  assert.ok(isControl(0x00) && isControl(0x1f) && isControl(0x9f) && !isControl(0x0a) && !isControl(0x41));
  assert.ok(![...cleaned].some((ch) => isControl(ch.codePointAt(0))), 'no C0/C1 controls remain');
  // A valid astral pair (emoji) survives intact.
  const emoji = '\u{1F600}'; // grinning face
  assert.equal(cleanXmlText(`x${emoji}y`), `x${emoji}y`, 'valid surrogate pair preserved');
});

await test('cleaner + escaping: metacharacters and surrogates are safe; bytes parse + round-trip', async () => {
  const doc = createDoc();
  // Mix XML metacharacters, a lone surrogate, a C0 byte, and a valid emoji.
  doc.heading('A & B < C > D " E \' F \uD800  \u{1F600}', 1, { bookmark: 'h' });
  doc.paragraph('row & < > " \' \uDC00 end');
  const docXml = docxParts(doc, { now: FIXED_NOW }).find(
    (p) => p.path === 'word/document.xml',
  ).data;
  // No raw metacharacters inside text (all escaped); no lone surrogate left.
  assert.ok(docXml.includes('A &amp; B &lt; C &gt; D &quot; E &apos; F'), 'metacharacters escaped');
  assert.ok(
    !/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(docXml),
    'no lone surrogate survived into the part',
  );
  assert.ok(docXml.includes('\u{1F600}'), 'valid emoji preserved in output');
  assertBalancedXml(docXml, 'metachar document.xml');
  // Round-trips through the STORED ZIP and parses again.
  const back = unzipStored(writeDocxBytes(doc, { now: FIXED_NOW }));
  assertBalancedXml(
    txt(back.find((e) => e.path === 'word/document.xml').data),
    'round-tripped metachar document.xml',
  );
});

await test('MIME type is the WordprocessingML document type', async () => {
  assert.equal(
    DOCX_MIME_TYPE,
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  );
});

await test('empty document still produces a valid 9-part package with a body + sectPr', async () => {
  const doc = createDoc();
  const parts = docxParts(doc, { now: FIXED_NOW });
  assert.equal(parts.length, 9, '9 parts even for an empty doc');
  const docXml = parts.find((p) => p.path === 'word/document.xml').data;
  assert.ok(/<w:body>[\s\S]*<w:sectPr>[\s\S]*<\/w:body>/.test(docXml), 'body wraps a final sectPr');
  assertBalancedXml(docXml, 'empty document.xml');
});

// A 1x1 transparent PNG (fixed bytes) to exercise image embedding deterministically.
const PNG_1x1 = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
  0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
  0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae,
  0x42, 0x60, 0x82,
]);

await test('cover logo embeds a media part + png content-type + image rel + inline drawing', async () => {
  const doc = createDoc();
  doc.cover({
    title: 'Brand',
    reportTitle: 'Report',
    logo: { bytes: PNG_1x1, widthEmu: 400000, heightEmu: 400000 },
  });
  const parts = docxParts(doc, { now: FIXED_NOW });
  assert.equal(parts.length, 10, '9 fixed parts + 1 media image');
  const media = parts.find((p) => p.path === 'word/media/image1.png');
  assert.ok(media, 'media image part present');
  assert.ok(
    media.data instanceof Uint8Array && media.data.length === PNG_1x1.length,
    'media carries the raw PNG bytes',
  );
  const ct = parts.find((p) => p.path === '[Content_Types].xml').data;
  assert.ok(/Extension="png" ContentType="image\/png"/.test(ct), 'content-types declares png');
  const rels = parts.find((p) => p.path === 'word/_rels/document.xml.rels').data;
  const relMatch = rels.match(
    /Relationship Id="(rId\d+)" Type="[^"]*relationships\/image"[^>]*Target="media\/image1\.png"/,
  );
  assert.ok(relMatch, 'document rels reference the image with the relative media target');
  const docXml = parts.find((p) => p.path === 'word/document.xml').data;
  assert.ok(
    docXml.includes('<w:drawing>') && docXml.includes('a:blip'),
    'document carries an inline drawing',
  );
  assert.ok(
    docXml.includes(`r:embed="${relMatch[1]}"`),
    'the drawing embeds the image relationship id',
  );
  assertBalancedXml(docXml, 'cover-with-logo document.xml');
  // The bytes round-trip through the STORED zip (the image survives packaging).
  const bytes = writeDocxBytes(doc, { now: FIXED_NOW });
  const back = unzipStored(bytes).find((e) => e.path === 'word/media/image1.png');
  assert.ok(
    back && back.data.length === PNG_1x1.length,
    'image part round-trips through unzipStored',
  );
});

await test('logo-less cover stays a 9-part package (no media/png drift)', async () => {
  const doc = createDoc();
  doc.cover({ title: 'Brand', reportTitle: 'Report' });
  const parts = docxParts(doc, { now: FIXED_NOW });
  assert.equal(parts.length, 9, 'no media part without a logo');
  assert.ok(
    !/Extension="png"/.test(parts.find((p) => p.path === '[Content_Types].xml').data),
    'no png content-type without a logo',
  );
});

await test('pages change their orientation without a blank page; tables stay apart; lines break', async () => {
  const doc = createDoc();
  doc.paragraph('cover').startPage().startPage({ landscape: true });
  doc.table({ headers: ['A'], rows: [['one\ntwo']] }).keyValue([['K', { text: 'V', bold: true }]]);
  doc.startPage().startPage().paragraph('text').startPage().paragraph('end');
  assert.deepEqual(
    doc.blocks.map((b) => b.t),
    ['p', 'sect-portrait', 'table', 'kv', 'sect-landscape', 'p', 'pb', 'p'],
  );
  assert.equal(doc.landscape, false);
  const docXml = docxParts(doc, { now: FIXED_NOW }).find((p) => p.path === 'word/document.xml').data;
  assertBalancedXml(docXml, 'document.xml');
  // A table takes the width of its page; Word would join two tables without a paragraph between them.
  assert.equal((docXml.match(/<w:tblW w:w="14600"/g) || []).length, 2);
  assert.ok(!docXml.includes('</w:tbl><w:tbl>'), 'paragraph between the tables');
  assert.ok(docXml.includes('one</w:t><w:br/><w:t xml:space="preserve">two'), 'line break in a cell');
  const last = createDoc().startPage({ landscape: true }).paragraph('x');
  assert.ok(/orient="landscape"/.test(docxParts(last, { now: FIXED_NOW })[2].data), 'last pages');
});

await test('E2: settings.xml triggers updateFields, footer carries PAGE/NUMPAGES + Kennung', async () => {
  const doc = createDoc({ footerText: 'ASMT-4711' });
  doc.paragraph('x');
  const parts = docxParts(doc, { now: FIXED_NOW });
  const settings = parts.find((p) => p.path === 'word/settings.xml').data;
  assert.ok(settings.includes('<w:updateFields w:val="true"/>'), 'updateFields set');
  const footer = parts.find((p) => p.path === 'word/footer1.xml').data;
  assertBalancedXml(footer, 'footer1.xml');
  // Comma instead of the middle dot.
  assert.ok(footer.includes('ASMT-4711, '), 'footer carries the Kennung');
  assert.ok(/<w:instrText xml:space="preserve"> PAGE <\/w:instrText>/.test(footer), 'PAGE field');
  assert.ok(
    /<w:instrText xml:space="preserve"> NUMPAGES <\/w:instrText>/.test(footer),
    'NUMPAGES field',
  );
  const rels = parts.find((p) => p.path === 'word/_rels/document.xml.rels').data;
  assert.ok(/relationships\/settings" Target="settings\.xml"/.test(rels), 'settings rel');
  assert.ok(/relationships\/footer" Target="footer1\.xml"/.test(rels), 'footer rel');
  const docXml = parts.find((p) => p.path === 'word/document.xml').data;
  assert.ok(
    docXml.includes('<w:footerReference w:type="default" r:id="rId3"/>'),
    'sectPr references the footer',
  );
});

await test('E2: coreProps land as dc:title/dc:subject/cp:keywords in schema order', async () => {
  const doc = createDoc({
    coreProps: { title: 'EU AI Act Report', subject: 'Risk & Compliance', keywords: 'ASMT-4711' },
  });
  doc.paragraph('x');
  const core = docxParts(doc, { now: FIXED_NOW }).find((p) => p.path === 'docProps/core.xml').data;
  assertBalancedXml(core, 'core.xml');
  assert.ok(core.includes('<dc:title>EU AI Act Report</dc:title>'), 'dc:title');
  assert.ok(core.includes('<dc:subject>Risk &amp; Compliance</dc:subject>'), 'dc:subject escaped');
  assert.ok(core.includes('<cp:keywords>ASMT-4711</cp:keywords>'), 'cp:keywords');
  assert.ok(core.indexOf('<dc:title>') < core.indexOf('<dc:subject>'), 'title before subject');
  assert.ok(core.indexOf('<dc:subject>') < core.indexOf('<dc:creator>'), 'subject before creator');
  assert.ok(
    core.indexOf('<dc:creator>') < core.indexOf('<cp:keywords>'),
    'creator before keywords',
  );
  // Without coreProps, core.xml stays minimal (no empty title tag).
  const bare = docxParts(createDoc(), { now: FIXED_NOW }).find(
    (p) => p.path === 'docProps/core.xml',
  ).data;
  assert.ok(!bare.includes('<dc:title>'), 'no empty dc:title without coreProps');
});

await test('styles.xml: borders of a header cell stand before its shading, as the schema requires', async () => {
  const styles = docxParts(createDoc(), { now: FIXED_NOW }).find((p) => p.path === 'word/styles.xml').data;
  const cell = styles.match(/<w:tblStylePr w:type="firstRow">.*?<w:tcPr>(.*?)<\/w:tcPr>/s)[1];
  assert.ok(cell.indexOf('<w:tcBorders>') < cell.indexOf('<w:shd '), 'w:tcBorders before w:shd');
});

await test('E2: RkfFriaNote named style exists and is usable via paragraph styleId', async () => {
  const doc = createDoc();
  doc.paragraph('Hinweis', { styleId: 'RkfFriaNote' });
  const parts = docxParts(doc, { now: FIXED_NOW });
  const styles = parts.find((p) => p.path === 'word/styles.xml').data;
  assert.ok(/w:styleId="RkfFriaNote"/.test(styles), 'style defined');
  const docXml = parts.find((p) => p.path === 'word/document.xml').data;
  assert.ok(docXml.includes('<w:pStyle w:val="RkfFriaNote"/>'), 'paragraph consumes the style');
});

await test('document text: product texts carry no dash, the XML cleaner itself keeps every character', () => {
  const word = createDoc({ lang: 'de' });
  word.paragraph('Word—Gegenstück a–b‒c―d');
  const xml = docxParts(word).find((p) => p.path === 'word/document.xml').data;
  assert.ok(!/[‒-―]/.test(String(xml)), 'no typographic dash in a product text');
  assert.equal(cleanXmlText('Inhärentes Risiko — Maßnahmen'), 'Inhärentes Risiko — Maßnahmen');
});

await test('document text: line breaks of an entry become <w:br/> in paragraphs and tables', () => {
  const word = createDoc({ lang: 'de' });
  word.paragraph('Eins\nZwei\r\nDrei\rVier');
  word.table({ headers: ['Spalte'], rows: [['Punkt A\n\nPunkt B']] });
  const xml = String(docxParts(word).find((p) => p.path === 'word/document.xml').data);
  assertBalancedXml(xml, 'document.xml');
  const runs = xml.match(/<w:t [^>]*>[^<]*<\/w:t>(?:<w:br\/><w:t [^>]*>[^<]*<\/w:t>)*/g);
  const lines = runs.map((run) => run.replaceAll('<w:br/>', '|').split(/<[^<>]+>/).join(''));
  assert.ok(lines.includes('Eins|Zwei|Drei|Vier'), lines.join(' / '));
  assert.ok(lines.includes('Punkt A||Punkt B'), lines.join(' / '));
  assert.ok(!/<w:t [^>]*>[^<]*[\r\n]/.test(xml), 'no raw line break inside w:t');
});

console.log(`\ndocx-lite: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
