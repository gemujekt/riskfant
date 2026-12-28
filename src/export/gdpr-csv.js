/**
 * @file export/gdpr-csv.js
 * @module export/gdpr-csv
 * @description
 * CSV export of the GDPR assessment (questionnaire snapshot, semicolon-separated,
 * UTF-8 BOM, traceable filename).
 *
 * Format:
 *   - 6 columns: No., Section, Question, Answer, Article, Comment
 *   - Header keys: expQuestionId, expSection, expQuestion, expAnswer, expArticle, expComment
 *   - Section filter: `!q.condition || q.condition(answers)`, only visible questions
 *   - Cell escaping: every cell is double-quoted, embedded `"` doubled
 *   - Delimiter: `;`
 *   - Line terminator: `\r\n` (GDPR_CSV_EOL), one blank line between tables
 *   - BOM: `\uFEFF` prepended (Excel UTF-8 detection on Windows)
 *   - Filename: `<Prefix>_<System>_<Module>_<Timestamp>_<AssessmentID-or-RunID>.csv`
 *
 * Recommendations block: if
 * at least one action recommendation fires (same `getApplicableActions()` set
 * the PDF export renders), a second logical table is appended after a blank
 * separator row: a 4-column header (Priority, Recommendation, Description,
 * Article) followed by one row per fired action. This keeps the 6-column
 * questionnaire table unchanged for parsers that only read the first block.
 *
 * DPIA status block: a third logical
 * table (verdict required/recommended/not required/not applicable,
 * reasoning and the WP248 score) appended after the recommendations block.
 * Reuses `buildGdprDsfaVerdictRows()`
 * (xlsx/gdpr-workbook.js), the same shared row builder the XLSX WP-248
 * sheet header uses, which in turn reuses the exact same DPIA model
 * and the exact same label/explanation text the PDF export renders, so the
 * verdict never diverges by export format. The obligations by role with their status and evidence and
 * the measure tables follow, if there are any, then the checkpoints and,
 * with the identity of the file, the risk level, the progress and the completion.
 *
 * State source: same priority chain as `excel-export.js::_collectGdprAnswers`:
 *   1. `getState('gdpr').sectionAnswers`: state store
 *   2. GDPR runtime facade (core/dsgvo-runtime-state.js): persisted state
 *
 * Why a dedicated file (vs. extending `excel-export.js`)?
 *   - The CSV format is a 6-column snapshot of the questionnaire, distinct from
 *     `excel-export.js::exportGdprToExcel()` which produces an 8-column XLSX
 *     with Bereich + Quelle. Different shape, different module.
 *   - Keeps the module small and focused.
 *
 * Helper duplication note (intentional):
 *   `_collectGdprAnswers`, `_answerLabel`, `_questionText` are private to
 *   `excel-export.js`. This module re-implements the *minimal* helpers it needs
 *   in about 20 lines.
 *
 * @see src/export/excel-export.js::exportGdprToExcel - sibling exporter (XLSX)
 */

import { exportFileLabel } from './export-file-names.js';
import { getCurrentLanguage, t, tFor } from '../core/i18n.js';
import { getState } from '../core/state.js';
import { migrateGdprAnswers } from '../core/dsgvo-state.js';
import { readGdprRuntimeBundle } from '../core/dsgvo-runtime-state.js';
import { SECTIONS, qText } from '../data/dsgvo/questions.js';
import { visibleGdprAnswers } from '../data/dsgvo/visible-answers.js';
import { secTitle } from '../data/dsgvo/sections.js';
import { localizeDsgvoArticleRef } from '../data/dsgvo/article-ref-i18n.js';
import {
  buildFilename,
  csvToBlob,
  downloadBlob,
  neutralizeCsvFormula,
  resolveExportAssessmentId,
  safeToast,
  flushExportState,
} from './utils.js';
import { readSystemData } from '../core/system-data.js';
import {
  buildGdprActionRows,
  buildGdprDsfaVerdictRows,
  buildGdprExtraRows,
  buildGdprKeyFigureRows,
  gdprAnswerLabel,
} from './xlsx/gdpr-workbook.js';
import { normalizeTableRows } from './tabular-text.js';
import { buildMeasureCsvRows, buildModuleMeasureReport } from './measure-report-tabular.js';
import { resolvePublicMeasureDisclosure } from './measure-public-projection.js';
import { exportFailureMessage } from './export-failure-message.js';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function currentLang() {
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

/** Translated text with an English fallback and `{name}` placeholders. */
function translateOr(key, fallback, params = {}) {
  const value = t(key, params);
  if (value && value !== key) return value;
  return fallback.replace(/\{(\w+)\}/g, (match, name) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}

/**
 * Collect GDPR answers + comments from all known sources.
 *
 * Priority chain (matches `excel-export.js::_collectGdprAnswers`):
 *   1. getState('gdpr').sectionAnswers     - state store, flattened,
 *      authoritative even when currently empty/reset
 *   2. GDPR runtime facade                - persisted GDPR state
 *
 * Returns empty objects if no source has data; the export then produces
 * a CSV with header only (a valid, if uninformative, document).
 *
 * @returns {{ answers: Object, comments: Object }}
 * @private
 */
function _collectGdprAnswers() {
  // 1. State store. If present, it represents the current UI and must win even
  // when empty, otherwise stale persisted answers would reach the export after a
  // reset or a new assessment.
  try {
    const gdprState = getState('gdpr') || {};
    if (gdprState.sectionAnswers && typeof gdprState.sectionAnswers === 'object') {
      const flatAnswers = Object.values(gdprState.sectionAnswers).reduce(
        (acc, sec) => Object.assign(acc, sec || {}),
        {},
      );
      const answers = migrateGdprAnswers(flatAnswers);
      return { answers, comments: gdprState.comments || {} };
    }
  } catch (e) {
    console.warn('[RKF CSV] Failed to read modern GDPR state:', e);
  }

  // 2. Runtime facade: persisted state when the state store holds no answers.
  const fallbackBundle = readGdprRuntimeBundle({
    includeModernState: false,
    persistedWarnMessage: '[RKF CSV] Failed to read persisted GDPR state:',
  });
  if (fallbackBundle) {
    const { answers, comments } = fallbackBundle;
    if (Object.keys(answers).length > 0) {
      return { answers, comments };
    }
  }

  return { answers: {}, comments: {} };
}

/**
 * Escape a single CSV cell: every cell unconditionally double-quoted,
 * embedded `"` doubled. The shared `escapeCSV()` from utils.js only quotes
 * when delimiters are present; this CSV quotes unconditionally for maximum
 * Excel compatibility.
 *
 * @param {*} value
 * @returns {string}
 * @private
 */
function _csvCell(value) {
  return '"' + neutralizeCsvFormula(value).replace(/"/g, '""') + '"';
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * The human-readable tables of the GDPR CSV, every cell already following
 * the export text rules: the questionnaire (running number,
 * translated answer, no internal question key), the fired recommendations and
 * the DPIA status block. Synchronous and free of DOM access, so the unit gate
 * checks exactly the rows the download writes.
 *
 * @param {Object} [opts]
 * @param {'de'|'en'} [opts.lang]
 * @param {object} [opts.system] system data; default: the open assessment's system
 * @param {Date} [opts.now] export time for the assessment ID
 * @param {object} [opts.v2Extras] tables of the interface, the same hand-over as for the PDF
 * @returns {{ identity: string[][], questionnaire: string[][], actions: string[][], dsfa: string[][],
 *   roles: string[][], checkpoints: string[][] }} a table without content is empty
 */
export function buildGdprCsvTables(opts = {}) {
  const lang = opts.lang === 'en' ? 'en' : opts.lang === 'de' ? 'de' : currentLang();
  const { answers: allAnswers, comments } = _collectGdprAnswers();
  const answers = visibleGdprAnswers(allAnswers);
  const used = Object.keys(answers).length > 0;
  const L = (de, en) => (lang === 'en' ? en : de);
  const text = (key) => tFor(key, lang);
  // The file names its system and assessment like the GDPR workbook, so it stays attributable
  // once it has left the download folder.
  const system = opts.system && typeof opts.system === 'object' ? opts.system : readSystemData();
  const identity = [
    [L('Systemname', 'System name'), system?.name || ''],
    [
      L('Assessment-Kennung', 'Assessment ID'),
      resolveExportAssessmentId({ system, now: opts.now instanceof Date ? opts.now : new Date() }),
    ],
  ];
  const rows = [
    [
      L('Nr.', 'No.'),
      L('Abschnitt', 'Section'),
      L('Frage', 'Question'),
      L('Antwort', 'Answer'),
      L('Artikel', 'Article'),
      L('Kommentar', 'Comment'),
    ],
  ];
  let number = 0;
  SECTIONS.forEach((sec) => {
    const visibleQs = (sec.questions || []).filter((q) => !q.condition || q.condition(answers));
    visibleQs.forEach((q) => {
      number += 1;
      rows.push([
        String(number),
        secTitle(sec.key, text),
        qText(q, text),
        gdprAnswerLabel(answers[q.id], q, lang),
        localizeDsgvoArticleRef(q.article || '', lang),
        comments[q.id] || '',
      ]);
    });
  });

  // Recommendations block: same fired-action set the PDF export renders. Only
  // added when at least one action actually fired (mirrors the PDF's guard).
  let actions = [];
  try {
    const { rows: actionRows, actions: fired } = buildGdprActionRows({ lang });
    if (fired.length > 0) actions = actionRows;
  } catch (e) {
    console.warn('[RKF CSV] Failed to append GDPR action recommendations:', e);
  }

  // DSFA status block from the single shared row builder of the XLSX
  // WP-248 sheet, so both formats state the same verdict.
  let dsfa = [];
  try {
    if (used) dsfa = buildGdprDsfaVerdictRows({ lang }).rows;
  } catch (e) {
    console.warn('[RKF CSV] Failed to append DSFA status block:', e);
  }

  // Risk level, progress and completion close the file with its identity; the checkpoints stand above.
  let checkpoints = [];
  try {
    const keyFigures = buildGdprKeyFigureRows({ lang, v2Extras: opts.v2Extras });
    if (used) identity.push(keyFigures.risk, ...keyFigures.completion);
    checkpoints = keyFigures.checkpoints;
  } catch (e) {
    console.warn('[RKF CSV] Failed to append GDPR key figures:', e);
  }

  const { roles } = buildGdprExtraRows(opts.v2Extras, lang);
  return {
    identity: normalizeTableRows(identity, lang),
    questionnaire: normalizeTableRows(rows, lang),
    actions: normalizeTableRows(actions, lang),
    dsfa: normalizeTableRows(dsfa, lang),
    roles: roles.length > 1 ? normalizeTableRows(roles, lang) : [],
    checkpoints: normalizeTableRows(checkpoints, lang),
  };
}

/**
 * Row and table terminator of the GDPR CSV (RFC 4180, same as the threat CSV).
 */
export const GDPR_CSV_EOL = '\r\n';

/**
 * Serialise the logical tables into one CSV text: cells quoted and separated
 * by `;`, rows ended by CRLF, one blank line between tables. Empty tables are
 * left out. Pure, so the unit gate checks exactly the text the download writes.
 *
 * @param {string[][][]} tables
 * @returns {string}
 */
export function serializeGdprCsvTables(tables) {
  return (tables || [])
    .filter((table) => Array.isArray(table) && table.length)
    .map((table) => table.map((row) => row.map(_csvCell).join(';')).join(GDPR_CSV_EOL))
    .join(GDPR_CSV_EOL + GDPR_CSV_EOL);
}

/**
 * Export the GDPR questionnaire to CSV (semicolon-separated, UTF-8 BOM).
 *
 * Produces a 6-column row per visible (condition-passing) question:
 *   No. | Section | Question | Answer | Article | Comment
 *
 * The CSV is a human-readable table like the XLSX and
 * the PDF, so the answer column carries the translated label ("Ja", "Nein",
 * the option text) and the first column a running number instead of the
 * internal question key. Machine-stable raw values stay in the GDPR status
 * file (JSON) and the project file.
 *
 * @param {{ v2Extras?: object, lang?: 'de'|'en' }} [options] `lang`: language of `v2Extras` and of the
 *   file, without it the one of the interface
 * @returns {Promise<void>}
 */
export async function exportGdprCsv(options = {}) {
  try {
    await flushExportState('gdpr-csv-export');
    const lang = options.lang || currentLang();
    const tables = buildGdprCsvTables({ ...options, lang });
    const measureTables = [];

    const module = await import('./measure-export-snapshot.js');
    const measureSnapshot = module.requireCompleteMeasureSnapshot(
      await module.collectMeasureExportSnapshot({
        asOf: new Date(),
        strict: true,
      }),
    );
    const measureReport = buildModuleMeasureReport('gdpr', { measureSnapshot });
    const measureRows = buildMeasureCsvRows(measureReport, {
      module: 'gdpr',
      lang,
      measureSnapshot,
      public: resolvePublicMeasureDisclosure(),
    });
    measureTables.push(normalizeTableRows(measureRows, lang));

    // The questionnaire comes first, so the file opens with the main table; the identity
    // table closes the file.
    const csv = serializeGdprCsvTables([
      tables.questionnaire,
      tables.actions,
      tables.dsfa,
      tables.roles,
      ...measureTables,
      tables.checkpoints,
      tables.identity,
    ]);

    const blob = csvToBlob(csv); // utils.js handles BOM + content-type
    const filename = buildFilename(exportFileLabel('gdpr', 'table', lang), 'csv');
    downloadBlob(blob, filename);

    safeToast(
      translateOr(
        'export.success.gdprCsv',
        'CSV file for the GDPR is ready for download: {filename}',
        { filename },
      ),
      'success',
    );
  } catch (error) {
    // The raw error stays in the console; the toast names the export, the
    // data situation and the next step.
    console.error('[RKF] GDPR CSV export failed:', error);
    safeToast(exportFailureMessage('csv', error), 'error');
    throw error;
  }
}

// ─── No window registration ───────────────────────────────────────────────────
//
// `exportGdprCsv` is not registered on `window`. The interface loads this module
// via dynamic import when the CSV export is requested (ui-v2/lib/real-exports.js).
