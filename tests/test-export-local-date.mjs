// The date of a report is the calendar day at the place of the export, like in the interface. Shortly
// after midnight in Berlin and shortly before midnight west of UTC the day differs from the UTC day.
// Deadlines and other plain calendar days never move.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { exportText, formatExportDay } from '../src/export/export-text-rules.js';
import { pdfDay } from '../src/export/pdf/v3/shared.js';
import { formatExportTimestamp } from '../src/export/utils.js';

const CASES = [
  ['Europe/Berlin', '2026-12-24T23:30:00.500Z', '25. Dezember 2026', '25 December 2026', '00:30'],
  ['America/Los_Angeles', '2026-12-25T07:30:00.500Z', '24. Dezember 2026', '24 December 2026', '23:30'],
  ['UTC', '2026-12-24T23:30:00.500Z', '24. Dezember 2026', '24 December 2026', '23:30'],
];
const before = process.env.TZ;
try {
  for (const [zone, stamp, de, en, time] of CASES) {
    process.env.TZ = zone;
    for (const value of [stamp, new Date(stamp)]) {
      for (const day of [formatExportDay, pdfDay]) {
        assert.equal(day(value, 'de'), de, zone);
        assert.equal(day(value, 'en'), en, zone);
      }
    }
    // A stored timestamp inside a text.
    assert.equal(exportText(`Müller, ${stamp}, geprüft`, 'de'), `Müller, ${de}, ${time}, geprüft`);
    // Calendar days: written as a day, or as midnight UTC in the reference data.
    for (const value of ['2026-08-02', '2026-08-02T00:00:00Z', '2026-08-02T00:00:00.000Z', Date.UTC(2026, 7, 2)])
      assert.equal(formatExportDay(value, 'de'), '2. August 2026', `${zone} ${value}`);
    assert.equal(exportText('Frist 2026-08-02', 'de'), 'Frist 2. August 2026');
    // Names of the files.
    assert.equal(formatExportTimestamp(new Date(stamp)).slice(0, 10), zone === 'Europe/Berlin' ? '2026-12-25' : '2026-12-24');
  }
} finally {
  if (before === undefined) delete process.env.TZ;
  else process.env.TZ = before;
}
for (const value of ['', null, 'soon']) assert.equal(formatExportDay(value, 'en'), '');

// No report cuts the day out of a UTC timestamp or reads it in UTC.
const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const file = new URL(`${e.name}${e.isDirectory() ? '/' : ''}`, dir);
    return e.isDirectory() ? walk(file) : [file];
  });
for (const file of walk(new URL('../src/', import.meta.url)).filter((f) => f.pathname.endsWith('.js'))) {
  const code = fs.readFileSync(file, 'utf8');
  const name = file.pathname.split('/src/').pop();
  if (name === 'export/docx-report-build.js') assert.doesNotMatch(code, /\(\\d\{4\}\)-\(\\d\{2\}\)/, name);
  if (/^(export|ui-v2|components|portfolio)\//.test(name))
    assert.doesNotMatch(code, /toISOString\(\)\s*\.(?:slice|substring)\(0, ?10\)|\bpdfDateUtc\b/, name);
}
console.log('local date of the reports: ok');
