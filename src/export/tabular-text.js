/**
 * @file export/tabular-text.js
 * @module export/tabular-text
 *
 * One text policy for every human-readable table export (XLSX workbooks and
 * CSV files of the three checks, the comparison workbook and the measures
 * register). The interface applies the same rules on screen
 * (src/ui-v2/lib/dom.js), so exported files show no middle dots, dashes,
 * English sheet names in German files or internal module names.
 *
 * The module offers three things:
 * - `normalizeExportText` rewrites punctuation the same way the interface does
 *   (middle dot to comma, sentence dash to colon or comma, numeric range to
 *   "bis"/"to", lone dash placeholder to a spoken empty value).
 * - `finalizeReportWorkbook` / `normalizeTableRows` apply it once at the end
 *   of a workbook or CSV build, so no single sheet can bypass the rule.
 * - `exportTextViolations` is the shared checker the export tests run against
 *   generated files (non-recurrence gate).
 *
 * Machine-readable integration formats (JSON status files, project files,
 * OSCAL payloads) never pass through here.
 */

import de from '../i18n/de.js';
import en from '../i18n/en.js';
import { exportInternalTerms } from './export-text-rules.js';
import { createVerbatimGuard } from '../core/verbatim-text.js';
import { isCalendarDay } from '../utils/calendar-day.js';
import {
  MIDDLE_DOT_SEPARATOR,
  PUNCTUATION_DASH,
  sentenceLeadReader,
} from '../utils/text-patterns.js';
import { usSpelling } from '../utils/us-spelling.js';

// The dictionaries are read directly (as data/risk-model/axis-label.js does),
// so the export language never depends on the boot order of the i18n system.
const DICTIONARIES = Object.freeze({ de, en });

function word(key, lang) {
  const dict = DICTIONARIES[lang === 'en' ? 'en' : 'de'];
  const value = dict?.[key];
  if (typeof value !== 'string' || !value) throw new Error(`[export] missing text ${key}`);
  return value;
}

const MODULE_KEYS = Object.freeze({
  threat: 'threat',
  threatAnalysis: 'threat',
  euAiAct: 'euAiAct',
  gdpr: 'gdpr',
  dsgvo: 'gdpr',
});

/** The one product name per module in every table export. */
export function exportModuleName(module, lang = 'de') {
  const key = MODULE_KEYS[String(module || '')];
  return key ? word(`export.table.module.${key}`, lang) : '';
}

/**
 * Sheet names in the export language. Sheet names are visible in
 * Excel, so they follow the report language like every other label. Excel
 * limits a sheet name to 31 characters; the gate test checks every entry.
 */
const SHEET_IDS = Object.freeze([
  'systemOverview',
  'decisionLog',
  'riskAssessment',
  'mitigationPlan',
  'frameworkReferences',
  'catalogContext',
  'auditContext',
  'rawMatrix',
  'measureScope',
  'measuresRegister',
  'unlinkedMeasures',
  'chainRelations',
  'overview',
  'userInputs',
  'decisionPath',
  'obligations',
  'requirements',
  'supersededHistory',
  'provenance',
  'fria',
  'dora',
  'rawState',
  'gdpr',
  'dpia',
  'recommendations',
  'ropa',
  'plausibility',
  'roles',
  'crosswalk',
  'documentInfo',
  'checkpoints',
  'comparison',
  'currentAssessment',
  'baselineAssessment',
]);

export function exportSheetName(id, lang = 'de') {
  if (!SHEET_IDS.includes(id)) throw new Error(`[export] unknown sheet name id: ${id}`);
  return word(`export.table.sheet.${id}`, lang);
}

/** All sheet names one language may use (test helper and gate). */
export function exportSheetNames(lang = 'de') {
  return SHEET_IDS.map((id) => exportSheetName(id, lang));
}

/** Spoken empty value instead of a dash placeholder. */
export function exportEmptyValue(lang = 'de') {
  return word('export.table.emptyValue', lang);
}

/** Whether a detail was entered: neither empty nor the dash that stands for "nothing". */
export function hasExportValue(value) {
  return value === true || (value !== false && !isMissing(value));
}

const STEP_NO = /^(\s*\d+)\s*\u00b7\s*/;
// Numeric range written with an en or em dash ("Art. 37\u201339", "0\u20135"): "bis"/"to".
const RANGE = /(\d)\s*[\u2013\u2014]\s*(?=\d)/g;
// Sentence dash: em dash, spaced en dash, spaced hyphen. A spaced hyphen
// between two numbers ("9 - 10") is a range and handled separately.
const DASH = PUNCTUATION_DASH;
const NUMERIC_HYPHEN_RANGE = /(\d)\s+-\s+(?=\d)/g;
// A calendar date written as ISO date ("2024-01-24") inside a text; not part
// of a longer token ("last-updated-2026-08-03", "2026-11-07T10:00").
const ISO_DATE = /(?<![\w-])(\d{4})-(\d{2})-(\d{2})(?![\w:-])/g;
const LONE_DASH = /^\s*[-\u2013\u2014]\s*$/;

function replaceDashes(text) {
  const leadAt = sentenceLeadReader(text);
  return text.replace(DASH, (match, at, all) => {
    const numericRange =
      match.trim() === '-' && /\d/.test(all.charAt(at - 1)) && /\d/.test(all.charAt(at + match.length));
    if (numericRange) return match;
    const { lead } = leadAt(at);
    if (!lead) return '';
    // A dash after a short label reads as a colon ("Lieferkette: Infrastruktur",
    // "Ja: KI-System"); inside a longer sentence it becomes a comma.
    return lead.length <= 48 && !lead.includes(',') && !lead.includes(':') ? ': ' : ', ';
  });
}

function localDate(year, month, day, lang) {
  return lang === 'en' ? `${day}/${month}/${year}` : `${day}.${month}.${year}`;
}

function applyTableRules(value, lang) {
  let text = value;
  if (text.includes('\u00b7')) {
    text = text.replace(STEP_NO, '$1. ').replace(MIDDLE_DOT_SEPARATOR, ', ');
  }
  if (/[\u2013\u2014]/.test(text)) {
    text = text.replace(RANGE, lang === 'en' ? '$1 to ' : '$1 bis ');
  }
  if (/\d\s+-\s+\d/.test(text)) {
    text = text.replace(NUMERIC_HYPHEN_RANGE, lang === 'en' ? '$1 to ' : '$1 bis ');
  }
  if (/\d{4}-\d{2}-\d{2}/.test(text)) {
    // A day the calendar does not have stays as written.
    text = text.replace(ISO_DATE, (m, year, month, day) =>
      isCalendarDay(+year, +month, +day) ? localDate(year, month, day, lang) : m,
    );
  }
  if (/[\u2013\u2014]|\s-\s/.test(text)) text = replaceDashes(text);
  // Any dash that is left over (unspaced between letters) reads as a hyphen.
  text = text.replace(/[\u2013\u2014]/g, '-');
  return lang === 'en' ? usSpelling(text) : text;
}

const verbatim = createVerbatimGuard((text) =>
  ['de', 'en'].some((lang) => applyTableRules(text, lang) !== text),
);

/**
 * Apply the interface text rules to one exported string. Non-strings are
 * returned unchanged (numbers stay numbers in the workbook). Input of the user
 * (core/verbatim-text.js) keeps its wording.
 */
export function normalizeExportText(value, lang = 'de', options = {}) {
  if (typeof value !== 'string' || value === '') return value;
  if (LONE_DASH.test(value)) return options.emptyValue || exportEmptyValue(lang);
  return verbatim.run(value, (text) => applyTableRules(text, lang));
}

function normalizeCellValue(value, lang, options) {
  if (typeof value === 'string') return normalizeExportText(value, lang, options);
  if (value && typeof value === 'object' && !(value instanceof Date) && 'v' in value) {
    if (typeof value.v !== 'string') return value;
    return { ...value, v: normalizeExportText(value.v, lang, options) };
  }
  return value;
}

/**
 * Normalize an array of rows (CSV tables, aoa sheets). `options.emptyValue`
 * replaces dash placeholders with a context-specific text ("nicht bewertet").
 */
export function normalizeTableRows(rows, lang = 'de', options = {}) {
  return (Array.isArray(rows) ? rows : []).map((row) =>
    Array.isArray(row) ? row.map((value) => normalizeCellValue(value, lang, options)) : row,
  );
}

/**
 * Final pass over a finished report workbook (xlsx-lite or SheetJS shape):
 * every text cell follows the export text rules. Returns the same workbook.
 */
export function finalizeReportWorkbook(workbook, lang = 'de', options = {}) {
  const sheets = workbook?.Sheets && typeof workbook.Sheets === 'object' ? workbook.Sheets : {};
  for (const sheet of Object.values(sheets)) {
    if (!sheet || typeof sheet !== 'object') continue;
    if (Array.isArray(sheet.__rkfRows)) {
      sheet.__rkfRows = normalizeTableRows(sheet.__rkfRows, lang, options);
      continue;
    }
    for (const [ref, cellValue] of Object.entries(sheet)) {
      if (ref.startsWith('!')) continue;
      sheet[ref] = normalizeCellValue(cellValue, lang, options);
    }
  }
  return workbook;
}

/** Spoken placeholder for a score that has no value (comparison tables). */
export function exportNotRatedValue(lang = 'de') {
  return word('export.table.notRated', lang);
}

/**
 * The one column set of the comparison workbook. Both interfaces take column
 * names, order and widths from here, so the same table never carries two names
 * for one column ("Residual old" next to "Restrisiko Basis", "Nummer" next to
 * "Kennung").
 */
const COMPARISON_COLUMNS = Object.freeze([
  ['id', 6],
  ['threat', 38],
  ['phase', 16],
  ['change', 22],
  ['statusBaseline', 22],
  ['statusCurrent', 22],
  ['residualBaseline', 12],
  ['residualCurrent', 12],
  ['residualChange', 18],
  ['inherentBaseline', 14],
  ['inherentCurrent', 14],
]);
const SCORE_COLUMNS = new Set([
  'residualBaseline',
  'residualCurrent',
  'inherentBaseline',
  'inherentCurrent',
  'residual',
  'inherent',
]);

/** Column name of a table column in the export language. */
export function exportColumnLabel(id, lang = 'de') {
  return word(`export.table.col.${id}`, lang);
}

function isMissing(value) {
  return value === null || value === undefined || value === '' || LONE_DASH.test(String(value));
}

/**
 * One comparison row in the shared column order. Missing scores read
 * "nicht bewertet".
 *
 * @param {Record<string, unknown>} values keyed by column id
 * @param {'de'|'en'} [lang]
 */
export function comparisonSheetRow(values = {}, lang = 'de') {
  return Object.fromEntries(
    COMPARISON_COLUMNS.map(([id]) => {
      let value = values[id];
      if (isMissing(value)) {
        if (SCORE_COLUMNS.has(id)) value = exportNotRatedValue(lang);
        else value = value ?? '';
      }
      return [exportColumnLabel(id, lang), value];
    }),
  );
}

/** Column widths (Excel `!cols`) matching `comparisonSheetRow`. */
export function comparisonSheetColumns() {
  return COMPARISON_COLUMNS.map(([, wch]) => ({ wch }));
}

/** Row of the "current assessment" sheet of the comparison workbook. */
export function comparisonCurrentSheetRow(values = {}, lang = 'de') {
  return Object.fromEntries(
    ['id', 'threat', 'phase', 'relevance', 'residual', 'inherent', 'references'].map((id) => {
      let value = values[id];
      if (id === 'references') value = word('export.table.seeReferences', lang);
      else if (isMissing(value)) value = SCORE_COLUMNS.has(id) ? exportNotRatedValue(lang) : '';
      return [exportColumnLabel(id, lang), value];
    }),
  );
}

/**
 * Header variants that must not appear as a whole cell in a table export of
 * the given language: anglicisms or second names for a
 * column the exports already name. Values are the one name to use instead.
 * Checked as whole cells only, so content titles ("NIST AI Risk Management
 * Framework") are not affected.
 */
export const EXPORT_TERM_VARIANTS = Object.freeze({
  de: Object.freeze({
    Framework: 'Rahmenwerk',
    'Framework-Version': 'Version',
    'Offizieller Identifier': 'Offizielle Kennung',
    Identifier: 'Kennung',
    'Bedrohungs-ID': 'Kennung',
    ID: 'Kennung',
    Nummer: 'Kennung',
    Publikation: 'Veröffentlichung',
    Baseline: 'Basis',
    Threat: 'Bedrohung',
    'Status old': 'Status Basis',
    'Status new': 'Status aktuell',
    'Residual old': 'Restrisiko Basis',
    'Residual new': 'Restrisiko aktuell',
  }),
  en: Object.freeze({
    Number: 'ID',
    Kennung: 'ID',
    Rahmenwerk: 'Framework',
    'Threat ID': 'ID',
    'Framework version': 'Version',
    'Residual old': 'Residual risk baseline',
    'Residual new': 'Residual risk current',
    'Residual baseline': 'Residual risk baseline',
  }),
});

/**
 * Rules every human-readable table cell must satisfy. Shared by the export
 * tests (unit and browser) so the checker and the normalizer cannot drift.
 * Each rule names what it protects; `exempt` lets a test skip a known,
 * documented exception.
 */
const INTERNAL_PREFIX = /\bv[a]r[a]\b|\bv[r][a]\b|v[a]r[a][.-][a-z]|v[r][a]-[a-z]/i;

/**
 * "Bedrohungsanalyse" used as a module name: matches unless it stands in running text after an
 * article or an adjective (eine, die, der, einer, jede, or a lower-case word ending in -e/-en/-er
 * such as "KI-spezifische").
 */
export const MODULE_NAME_THREAT_ANALYSIS =
  /(?<!(?:\b(?:[Ee]ine|[Dd]ie|[Dd]er|[Ee]iner|[Jj]ede|[Jj]eder)|\p{Ll}{2,}(?:e|en|er))\s)\bBedrohungsanalyse\b/u;
/** Labels written with the abbreviation instead of the words (shared with the document gate). */
export const ABBREVIATED_LABEL =
  /^(?:GRC[- ](?:Tool[- ])?(?:Referenz|Ref|[Rr]eference|Tool)(?:[- ]ID)?|Referenz im GRC-Werkzeug|Reference in the GRC tool)(?=$|:|\s)/;

export const EXPORT_TEXT_RULES = Object.freeze([
  { id: 'middle-dot', test: (v) => /\u00b7/.test(v) },
  { id: 'dash', test: (v) => /[\u2013\u2014]/.test(v) },
  { id: 'spaced-hyphen', test: (v) => /\s-\s/.test(v.replace(/\d\s+-\s+\d/g, '')) },
  // Internal name prefix (written with character classes so the
  // name-rights gate does not read the rule itself as a usage).
  { id: 'internal-brand', test: (v) => INTERNAL_PREFIX.test(v) },
  { id: 'source-path', test: (v) => /(^|[\s/])src\/|\.m?js\b|catalog\.json/.test(v) },
  { id: 'raw-json', test: (v) => /^\s*[[{]\s*["{[\]}]/.test(v) || /\{"[a-zA-Z_]+":/.test(v) },
  {
    id: 'raw-value',
    test: (v) =>
      /^(yes|no|true|false|null|undefined|NaN|none|in_force|inForce|in-force|done|confirmed|ready|needs-review|include|optional|hidden|current-law|superseded-history|review-required|typed-links)$/.test(
        v.trim(),
      ),
  },
  // Generic raw token: a whole cell that is a kebab, snake or
  // camel case identifier ("scope-1", "binding-amending-law",
  // "approved_by_manifest", "healthData") is an internal key or enum value,
  // never a readable text. Covers tokens no closed list knows yet.
  {
    id: 'raw-token',
    test: (v) =>
      /^[a-z][a-z0-9]*(?:[-_][a-z0-9]+)+$/.test(v.trim()) ||
      /^[a-z]{2,}(?:[A-Z][a-z0-9]+)+$/.test(v.trim()),
  },
  { id: 'iso-date', test: (v) => /(?<![\w-])\d{4}-\d{2}-\d{2}(?![\w-])/.test(v) },
  // A cell that is only a written-out date ("2. August 2026") next to the
  // numeric dates of the workbook.
  { id: 'long-date-cell', test: (v) => /^\d{1,2}\.?\s+\p{L}{3,}\s+\d{4}$/u.test(v.trim()) },
  { id: 'iso-timestamp', test: (v) => /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v) },
  { id: 'fingerprint', test: (v) => exportInternalTerms(v).includes('fingerprint') },
  // Content-package internals: a package version ("2026.11.07.1") instead of a
  // date, and the word "Pack" (shared with the document rules).
  { id: 'package-version', test: (v) => exportInternalTerms(v).includes('package-version') },
  { id: 'pack-term', test: (v) => exportInternalTerms(v).includes('pack-term') },
  // Module name variants used as a label. "Bedrohungsanalyse" after an article or an adjective is
  // the professional term in running catalogue text ("Eine Bedrohungsanalyse (Threat Modelling)",
  // "KI-spezifische Bedrohungsanalyse im Entwurf"), not a module name.
  // A label abbreviated to "GRC": the interface
  // writes "Referenz im Werkzeug für Governance, Risiko und Compliance".
  // Checked at the start of a cell or line, where a label stands; identifier
  // values such as "GRC-HR-7" and running text of the user stay.
  { id: 'abbreviated-label', test: (v) => ABBREVIATED_LABEL.test(v) },
  {
    id: 'module-name-variant',
    test: (v) =>
      /\b(Kernassessment|Analyse & Bedrohungen|Threat analysis)\b/.test(v) ||
      MODULE_NAME_THREAT_ANALYSIS.test(v),
  },
]);

/**
 * Return the ids of all rules a string violates (empty array when clean).
 * With `lang`, a whole-cell term variant of that language counts as well
 * ("term-variant").
 */
export function exportTextViolations(value, lang) {
  if (typeof value !== 'string' || !value.trim()) return [];
  const ids = EXPORT_TEXT_RULES.filter((rule) => rule.test(value)).map((rule) => rule.id);
  const variants = lang ? EXPORT_TERM_VARIANTS[lang === 'en' ? 'en' : 'de'] : null;
  if (variants && Object.hasOwn(variants, value.trim())) ids.push('term-variant');
  return ids;
}
