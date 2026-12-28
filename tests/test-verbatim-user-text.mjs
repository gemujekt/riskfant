#!/usr/bin/env node
// Input of the user appears word for word in the interface and in every export. The text rules
// (dashes, middle dots, dates, percent signs, US spelling) apply to the texts of the product only.
import assert from 'node:assert/strict';
import { jsPDF } from 'jspdf';
import { setLanguage } from '../src/core/i18n.js';
import {
  invalidateVerbatimTexts,
  registerVerbatimSource,
  setProductTextLookup,
} from '../src/core/verbatim-text.js';
import { exportText, setExportTextLanguage } from '../src/export/export-text-rules.js';
import { normalizeExportText } from '../src/export/tabular-text.js';
import { installPdfTextGuard } from '../src/export/pdf/pdf-text-safety.js';
import { createDoc, writeDocxBytes } from '../src/export/docx-lite.js';
import { unzip } from '../src/export/zip-store.js';
import { noDots } from '../src/ui-v2/lib/dom.js';
import * as pdfShared from '../src/export/pdf/v3/shared.js';

const INPUTS = [
  'Tel. 069 - 4711',
  'DIN 27001 - 2022',
  'Rechnung 100 - 20 = 80',
  'Konto 12 – 34',
  'A. Müller - IT · Datenschutz',
  'Chatbot - Pilot · Phase 2 — Nord 2026-10-07',
  'Labour Dept - J. Organiser',
  'geprüft 01.12.2026 – keine externen Adapter',
  '10 - 20 % Ausfall, 5% Rest',
  '- Punkt eins',
  '-3 °C bis 4 °C',
  'Freigabe 2026-12-01 13:30 durch WP248-Gruppe',
  'Reviewed 2 August 2026 — unauthorised catalogue',
  'Art. 5 / §12 — Prüfung (a)(b)',
  '1 · Sicherung',
  'Checked on Dec 21, 2026 by the auditor',
];

const doc = { project: { name: INPUTS[0] }, notes: INPUTS.slice(1), due: '2026-12-01' };
let failures = 0;
const check = async (label, fn) => {
  try {
    await fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures += 1;
    console.log(`FAIL ${label}\n     ${String(e.message).split('\n').join('\n     ')}`);
  }
};

registerVerbatimSource(() => [doc]);

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  await check(`${lang}: interface, Word and SVG, Excel and CSV rules keep each input`, () => {
    for (const input of INPUTS) {
      for (const [name, rule] of [
        ['interface', noDots],
        ['document', (s) => exportText(s, lang)],
        ['table', (s) => normalizeExportText(s, lang)],
      ]) {
        assert.equal(rule(input), input, name);
        const own = rule(`Name: ${input} (x)`);
        assert.equal(own, `Name: ${input} (x)`, name);
      }
    }
  });
  await check(`${lang}: own text around an input still follows the rules`, () => {
    const to = lang === 'de' ? 'bis' : 'to';
    assert.equal(
      exportText(`Stufe 0–5 · ${INPUTS[0]} · Ende`, lang),
      `Stufe 0 ${to} 5, ${INPUTS[0]}, Ende`,
    );
    assert.equal(normalizeExportText(`A · ${INPUTS[3]} · B`, lang), `A, ${INPUTS[3]}, B`);
    assert.equal(noDots(`A · ${INPUTS[4]} · B`), `A, ${INPUTS[4]}, B`);
    assert.equal(exportText('Tel. 030 - 99', lang), `Tel. 030 ${to} 99`);
  });
  await check(`${lang}: a stored date field is no free text`, () => {
    assert.notEqual(exportText('2026-12-01', lang), '2026-12-01');
  });
  await check(`${lang}: PDF keeps the input through wrapping, shortening and measuring`, () => {
    installPdfTextGuard(jsPDF);
    setExportTextLanguage(lang);
    const pdf = new jsPDF({ compress: false });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    const long = `${INPUTS.join('; ')}. ${INPUTS.join('; ')}`;
    doc.notes.push(long);
    invalidateVerbatimTexts(doc);
    const joined = (lines) => lines.join(' ').replace(/\s+/g, ' ');
    for (const width of [30, 60, 90, 170]) {
      for (const wrap of [
        (t) => pdfShared.v2Wrap(pdf, t, width, 9),
        (t) => pdfShared.v2WrapHyphen(pdf, t, width, 9),
        (t) => pdf.splitTextToSize(t, width),
      ]) {
        const lines = wrap(long);
        // Drawing passes every line through the rules once more.
        const shown = lines.map((line) => drawnText(line));
        assert.equal(joined(shown).replace(/- /g, '-'), long.replace(/- /g, '-'));
      }
    }
    const fitted = drawnText(pdfShared.v2FitLine(pdf, INPUTS[5], 40));
    assert.ok(INPUTS[5].startsWith(fitted.replace(/…$/, '').trim()), fitted);
    assert.equal(pdf.getTextWidth(INPUTS[0]) > 0, true);
    doc.notes.pop();
    invalidateVerbatimTexts(doc);
    setExportTextLanguage(null);
  });
  await check(`${lang}: Word file`, async () => {
    const word = createDoc({ lang });
    INPUTS.forEach((text) => word.paragraph(text));
    const bytes = writeDocxBytes(word);
    const files = await unzip(bytes);
    const xml = new TextDecoder().decode(files.find((f) => f.path === 'word/document.xml').data);
    const text = xml.replace(/<[^>]+>/g, ' ');
    for (const input of INPUTS) assert.ok(text.includes(input), input);
  });
}

/** What the text guard hands to the drawing call. */
function drawnText(line) {
  const probe = new jsPDF({ compress: false });
  probe.text(line, 10, 10);
  const m = /\((.*)\) Tj/.exec(probe.output());
  return m
    ? m[1].replace(/\\([()\\])/g, '$1').replace(/\x96/g, '–').replace(/\x97/g, '—').replace(/\x85/g, '…')
    : '';
}

await check('copies of product texts in a document follow the rules', () => {
  doc.notes.push('Transparenz — Hinweis');
  invalidateVerbatimTexts(doc);
  setLanguage('de');
  assert.equal(noDots('Transparenz — Hinweis'), 'Transparenz — Hinweis');
  setProductTextLookup((text) => text === 'Transparenz — Hinweis');
  assert.equal(noDots('Transparenz — Hinweis'), 'Transparenz: Hinweis');
  setProductTextLookup(null);
});

process.exitCode = failures ? 1 : 0;
