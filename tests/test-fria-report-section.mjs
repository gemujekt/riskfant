/**
 * @file tests/test-fria-report-section.mjs
 * Unit gate for buildFriaReportSection (the pure FRIA report-model helper that
 * the DOCX and PDF reports embed). Framework-agnostic: no
 * jsPDF / docx-lite, so it runs as a plain Node ESM gate.
 */
import assert from 'node:assert/strict';
import { buildFriaReportSection, FRIA_FIELD_IDS, FRIA_FIELDS } from '../src/data/eu-ai-act/fria.js';

let passed = 0;
function ok(label, cond) {
  assert.ok(cond, label);
  console.log(`  ✓ ${label}`);
  passed += 1;
}

console.log('FRIA report section (buildFriaReportSection)');

// --- fully captured slice -----------------------------------------------------
const filled = {
  fields: {
    processes: 'Bonitaetsscoring im Kreditantragsprozess.',
    period: 'Dauerhaft, bei jedem Antrag.',
    affectedGroups: 'Kreditantragsteller.',
    harms: 'Diskriminierung, Kreditverweigerung.',
    oversight: 'Manuelle Nachpruefung ab Schwelle.',
    mitigation: 'Bias-Monitoring, Eskalation.',
  },
  dsfaComplement: true,
  updatedAt: '2026-07-04T00:00:00.000Z',
};
const section = buildFriaReportSection(filled);

ok('returns all six Art. 27(1) fields', section.fields.length === 6);
ok(
  'fields keep the statutory (a-f) order',
  section.fields.map((f) => f.id).join(',') === FRIA_FIELD_IDS.join(','),
);
ok('carries the Art. 27(4) dsfaComplement flag', section.dsfaComplement === true);
ok('reports hasContent for a captured slice', section.hasContent === true);
ok(
  'each field exposes an article ref and i18n label key',
  section.fields.every(
    (f) =>
      /^Art\. 27\(1\)\(/.test(f.article) && typeof f.labelKey === 'string' && f.labelKey.length > 0,
  ),
);
ok(
  'field values mirror the slice',
  section.fields.find((f) => f.id === 'processes').value ===
    'Bonitaetsscoring im Kreditantragsprozess.',
);
ok('letters run a..f', section.fields.map((f) => f.letter).join('') === 'abcdef');
ok(
  'mirrors FRIA_FIELDS label keys 1:1',
  section.fields.every((f, i) => f.labelKey === FRIA_FIELDS[i].labelKey),
);

// --- empty slice --------------------------------------------------------------
const empty = buildFriaReportSection({});
ok(
  'empty slice yields six fields with empty values',
  empty.fields.length === 6 && empty.fields.every((f) => f.value === ''),
);
ok('empty slice reports hasContent=false', empty.hasContent === false);
ok('empty slice defaults dsfaComplement=false', empty.dsfaComplement === false);

// --- flat field map (no nested `fields`) --------------------------------------
const flat = buildFriaReportSection({ processes: 'X' });
ok(
  'accepts a flat field map',
  flat.fields.find((f) => f.id === 'processes').value === 'X' && flat.hasContent === true,
);

// --- non-string coercion ------------------------------------------------------
const dirty = buildFriaReportSection({ fields: { processes: 42, period: null } });
ok(
  'coerces non-string field values to empty',
  dirty.fields.find((f) => f.id === 'processes').value === '' &&
    dirty.fields.find((f) => f.id === 'period').value === '',
);

console.log(`\n${passed} FRIA report-section assertions passed.`);
