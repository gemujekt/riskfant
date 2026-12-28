/**
 * @file export/utils.js
 * @module export/utils
 * @description
 * Shared utilities for all export modules (excel-export.js and others).
 * This module is the single source of `downloadBlob()`, `getXLSX()` and the
 * other helpers below.
 *
 * Exports:
 *   downloadBlob(blob, filename)   - trigger a file download
 *   csvToBlob(csv)                 - UTF-8 CSV with BOM for Excel compatibility
 *   getXLSX()                      - resolve the product's dependency-free XLSX writer
 *   getJsPDF()                     - resolve jsPDF + AutoTable from npm
 *   escapeCSV(value)               - CSV cell escaping with formula neutralisation
 *   buildFilename(module, ext)     - riskfant_<System>_<Module>_<Timestamp>_<AssessmentID-or-RunID>.<ext>
 *   resolveDocumentVersionLabel()  - resolve analysis document version without window globals
 *   safeToast(msg, type)           - call the modular toast or console.log() safely
 *   flushExportState(reason)       - force the live assessment state into the
 *                                    autosave/portfolio snapshot before export
 */

import { toast as rkfToast } from '../components/toast.js';
import { readSystemData } from '../core/system-data.js';
import { getState } from '../core/state.js';
import { isAssessmentUid } from '../core/assessment-uid.js';
import { flushAnalysisStateNow } from '../core/analysis-flush-registry.js';
import { captureActivePortfolioProjectId } from '../core/portfolio-storage-scope.js';
import { installPdfTextGuard } from './pdf/pdf-text-safety.js';
import { foldToAsciiLetters } from '../utils/latin-transliteration.js';
import { unnamedSystemFileSegment } from './export-file-names.js';

const CSV_FORMULA_PREFIX = /^[=+\-@\t\r\n]/;
const KNOWN_ID_PREFIX_RE = /^(ASMT|RUN|APP|GRC|PKG|VAULT)-/;

/**
 * Flush the live assessment state before an export reads data.
 *
 * Most app modules persist through a debounced autosave. That is good for
 * typing, but unsafe for "change value and immediately click export" flows.
 * The analysis-state adapter exposes an immediate bridge that writes the
 * current DOM/state-store data into the autosave blob and syncs the active
 * portfolio snapshot. Exporters use this as a strict freshness barrier before
 * collecting their payload. A failed or ambiguous flush must stop the export;
 * otherwise a perfectly valid, signed artifact could silently omit the user's
 * latest changes.
 *
 * @param {string} [reason='export'] Diagnostic reason passed to the autosave bridge.
 * @returns {Promise<object>} The verified bridge result (`ok === true`).
 * @throws {ExportFreshnessError} When the bridge throws or does not explicitly
 *   confirm success.
 */
export class ExportFreshnessError extends Error {
  constructor(reason, { result = null, cause = null } = {}) {
    super(`Export freshness could not be confirmed: ${reason}`);
    this.name = 'ExportFreshnessError';
    this.code = 'export-freshness-unconfirmed';
    this.reason = reason;
    this.result = result;
    if (cause) this.cause = cause;
  }
}

export async function flushExportState(reason = 'export') {
  let result;
  try {
    result = await flushAnalysisStateNow(reason);
  } catch (err) {
    throw new ExportFreshnessError('flush-threw', { cause: err });
  }
  if (!result || result.ok !== true) {
    throw new ExportFreshnessError('flush-not-confirmed', { result });
  }
  return result;
}

// ─── File Download ────────────────────────────────────────────────────────────

/**
 * Trigger a browser file download for the given Blob.
 * Creates a temporary `<a>` element, clicks it, then removes it.
 * Object URL is revoked after 30 s to allow the browser time to initiate
 * the download while not leaking memory indefinitely.
 *
 * @param {Blob} blob - File content
 * @param {string} filename - Desired download filename
 */
export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoke after 30 s: long enough for slow connections to start the download
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

// ─── CSV ──────────────────────────────────────────────────────────────────────

/**
 * Wrap a CSV string in a Blob with a UTF-8 BOM prefix.
 * The BOM (`\uFEFF`) is required for spreadsheet programs to detect UTF-8 encoding
 * correctly on Windows without manual encoding selection.
 *
 * @param {string} csv - Raw CSV content
 * @returns {Blob} UTF-8 CSV blob with BOM
 */
export function csvToBlob(csv) {
  const BOM = '\uFEFF';
  return new Blob([BOM + csv], { type: 'text/csv;charset=utf-8' });
}

/**
 * Prefix spreadsheet formula-like CSV values with an apostrophe.
 *
 * Excel, Numbers and Sheets can evaluate CSV cells that start with formula
 * metacharacters. The apostrophe keeps the visible value but forces text
 * interpretation in common spreadsheet tools.
 *
 * @param {*} value - Cell value (any type)
 * @returns {string} Text safe for CSV spreadsheet import
 */
export function neutralizeCsvFormula(value) {
  const str = String(value == null ? '' : value);
  if (CSV_FORMULA_PREFIX.test(str)) return `'${str}`;
  return str;
}

/**
 * Escape a single CSV cell value per RFC 4180 and neutralize spreadsheet
 * formula injection.
 * - Wraps in double-quotes if the value contains a quote, semicolon,
 *   comma, or newline character.
 * - Escapes embedded double-quotes by doubling them ("").
 * - Converts null/undefined to empty string.
 *
 * @param {*} value - Cell value (any type)
 * @returns {string} Escaped cell string
 */
export function escapeCSV(value) {
  const str = neutralizeCsvFormula(value);
  if (/[";,\n\r]/.test(str)) {
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

// ─── SheetJS (XLSX) ───────────────────────────────────────────────────────────

/**
 * Resolve the XLSX writer.
 *
 * Dynamic import of the product's dependency-free XLSX writer. It implements the
 * small SheetJS-compatible surface used by the exports
 * (`book_new`, `aoa_to_sheet`, `json_to_sheet`, `book_append_sheet`,
 * `writeFile`) and avoids pulling the npm `xlsx` package into the bundle.
 * This path also preserves the product's workbook layout metadata (freeze panes,
 * filters, row heights and style ids).
 *
 * @returns {Promise<object>} SheetJS-compatible XLSX writer instance
 * @throws {Error} If SheetJS is not available through either path
 */
export async function getXLSX() {
  try {
    const { createXlsxApi } = await import('./xlsx-lite.js');
    return createXlsxApi(downloadBlob);
  } catch (err) {
    console.error('[RKF Export] XLSX writer import failed:', err);
    throw new Error('XLSX-Writer konnte nicht geladen werden.');
  }
}

// ─── jsPDF ───────────────────────────────────────────────────────────────────

/**
 * Resolve the jsPDF toolchain from npm.
 *
 * This intentionally does NOT read the window global `window._riskfantJsPDF`.
 * Keeping the PDF loader here gives smaller report modules one shared,
 * testable import path.
 *
 * @returns {Promise<{ jsPDF: Function, autoTable: Function }>}
 * @throws {Error} If jsPDF or AutoTable cannot be imported
 */
export async function getJsPDF() {
  try {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import('jspdf'),
      import('jspdf-autotable'),
    ]);
    if (typeof jsPDF !== 'function' || typeof autoTable !== 'function') {
      throw new Error('Invalid jsPDF module shape');
    }
    // Every document built from this jsPDF class gets the WinAnsi text guard.
    installPdfTextGuard(jsPDF);
    return { jsPDF, autoTable };
  } catch (err) {
    console.error('[RKF Export] jsPDF import failed:', err);
    throw new Error('PDF-Bibliothek konnte nicht geladen werden.');
  }
}

// ─── Filename ─────────────────────────────────────────────────────────────────

function pad2(value) {
  return String(value).padStart(2, '0');
}

function pad3(value) {
  return String(value).padStart(3, '0');
}

function coerceDate(value) {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (value) {
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) return parsed;
  }
  return new Date();
}

export function formatExportTimestamp(value = new Date()) {
  const date = coerceDate(value);
  return (
    [date.getFullYear(), pad2(date.getMonth() + 1), pad2(date.getDate())].join('-') +
    '_' +
    [pad2(date.getHours()), pad2(date.getMinutes()), pad2(date.getSeconds())].join('-')
  );
}

function compactExportTimestamp(value = new Date()) {
  const date = coerceDate(value);
  return [
    date.getFullYear(),
    pad2(date.getMonth() + 1),
    pad2(date.getDate()),
    pad2(date.getHours()),
    pad2(date.getMinutes()),
    pad2(date.getSeconds()),
    pad3(date.getMilliseconds()),
  ].join('');
}

function stripDiacritics(value) {
  return foldToAsciiLetters(String(value || ''));
}

export function sanitizeFilenameSegment(value, fallback = 'export', maxLength = 80) {
  const normalized = stripDiacritics(value)
    .trim()
    .replace(/&/g, ' and ')
    .replace(/[^a-zA-Z0-9_]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');

  const fallbackText = String(fallback || 'export').trim() || 'export';
  const safe =
    normalized ||
    stripDiacritics(fallbackText)
      .trim()
      .replace(/&/g, ' and ')
      .replace(/[^a-zA-Z0-9_]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-') ||
    'export';
  return safe.length > maxLength ? safe.slice(0, maxLength).replace(/-+$/g, '') : safe;
}

// The pointer is read in the build's own portfolio namespace (isolated namespaces use
// `riskfant_<namespace>_portfolio_active_project`); the namespace comes from the same
// resolver as portfolio/constants.js.
function readActiveAssessmentId() {
  const pointer = captureActivePortfolioProjectId();
  return pointer.ok ? pointer.id : '';
}

function readProjectAssessmentUid() {
  try {
    const uid = getState('project')?.assessmentUid;
    return isAssessmentUid(uid) ? uid : '';
  } catch {
    return '';
  }
}

// Export identity of the open assessment. An interface that keeps its own
// document (src/ui-v2) registers a provider returning { system, assessmentUid, documentVersion }:
// every file name and report header then reads the identity of that document
// instead of the shared runtime state, which is only filled once an export has
// installed the document there. Without the provider the first export after
// loading would name the file RUN-<timestamp> or "Unnamed-System" and the next
// one the real Assessment-ID.
let exportIdentityProvider = null;

export function registerExportIdentityProvider(provider) {
  exportIdentityProvider = typeof provider === 'function' ? provider : null;
}

function providedExportIdentity() {
  if (!exportIdentityProvider) return null;
  try {
    const identity = exportIdentityProvider();
    return identity && typeof identity === 'object' ? identity : null;
  } catch {
    return null;
  }
}

function readDefaultSystemData() {
  const provided = providedExportIdentity();
  if (provided?.system && typeof provided.system === 'object' && !Array.isArray(provided.system)) {
    return provided.system;
  }
  try {
    return readSystemData();
  } catch {
    return {};
  }
}

/**
 * Export identity of a stored assessment snapshot (portfolio exports).
 * Reads system data and assessmentUid from the autosave cell of the snapshot so the
 * file name carries the same Assessment-ID as the assessment's own reports.
 *
 * @param {object} snapshot Portfolio snapshot (storage-key map)
 * @param {{projectName?: string, projectId?: string}} [fallback]
 * @returns {{systemName: string, system: object, assessmentUid: string, fallbackAssessmentId: string}}
 */
export function snapshotExportIdentity(snapshot, fallback = {}) {
  let autosave = snapshot?.riskfant_risk_assessment_autosave;
  if (typeof autosave === 'string') {
    try {
      autosave = JSON.parse(autosave);
    } catch {
      autosave = null;
    }
  }
  const system =
    autosave?.system && typeof autosave.system === 'object' && !Array.isArray(autosave.system)
      ? autosave.system
      : {};
  const uid = autosave?.project?.assessmentUid;
  return {
    systemName: stringValue(system.name) || stringValue(fallback.projectName),
    system,
    assessmentUid: isAssessmentUid(uid) ? uid : '',
    fallbackAssessmentId: stringValue(fallback.projectId),
  };
}

export function resolveExportSystemName(systemOrName) {
  if (typeof systemOrName === 'string') return systemOrName;
  const system =
    systemOrName && typeof systemOrName === 'object' ? systemOrName : readDefaultSystemData();
  return (
    system?.name ||
    system?.systemName ||
    system?.appName ||
    system?.appId ||
    system?.grcRefId ||
    system?.grcId ||
    unnamedSystemFileSegment()
  );
}

function prefixedIdentifier(value, prefix, fallback, maxLength = 72) {
  const safe = sanitizeFilenameSegment(value, fallback, maxLength);
  if (KNOWN_ID_PREFIX_RE.test(safe)) return safe;
  return `${prefix}-${safe}`;
}

export function resolveExportAssessmentId(options = {}) {
  const now = coerceDate(options.now);
  const system =
    options.system && typeof options.system === 'object' ? options.system : readDefaultSystemData();
  if (options.assessmentId) {
    return prefixedIdentifier(
      options.assessmentId,
      options.assessmentIdPrefix || 'ASMT',
      'assessment-id',
    );
  }
  if (options.runId) {
    return prefixedIdentifier(options.runId, options.runIdPrefix || 'RUN', 'run-id');
  }
  const grcRef = system?.grcRefId || system?.grcId;
  if (grcRef) return prefixedIdentifier(grcRef, 'GRC', 'grc-id');

  const appId = system?.appId;
  if (appId) return prefixedIdentifier(appId, 'APP', 'app-id');

  // Stored assessments exported from the portfolio (package, vault, project
  // export) pass their own identity: the open assessment's state must not leak
  // into another assessment's file name.
  if (Object.prototype.hasOwnProperty.call(options, 'assessmentUid')) {
    if (isAssessmentUid(options.assessmentUid)) return options.assessmentUid;
    if (options.fallbackAssessmentId) {
      return prefixedIdentifier(options.fallbackAssessmentId, 'ASMT', 'assessment-id');
    }
    return prefixedIdentifier(compactExportTimestamp(now), 'RUN', 'run-id');
  }

  // Stable identity of the open assessment: without a user-given GRC
  // or App ID every export of the same assessment carries the same id, instead
  // of a new RUN-<timestamp> each time. It also wins over the portfolio's
  // internal project pointer, so a report matches the assessmentUid of its
  // project file in every build.
  const providedUid = providedExportIdentity()?.assessmentUid;
  if (isAssessmentUid(providedUid)) return providedUid;
  const assessmentUid = readProjectAssessmentUid();
  if (assessmentUid) return assessmentUid;

  // Integration packages (ITSM tool) name a technical id only as fallback.
  if (options.fallbackAssessmentId) {
    return prefixedIdentifier(options.fallbackAssessmentId, 'ASMT', 'assessment-id');
  }

  // Portfolio assessments without an assessmentUid keep a stable id from the project pointer.
  const activeAssessmentId = readActiveAssessmentId();
  if (activeAssessmentId)
    return prefixedIdentifier(
      activeAssessmentId,
      options.assessmentIdPrefix || 'ASMT',
      'assessment-id',
    );

  return prefixedIdentifier(compactExportTimestamp(now), 'RUN', 'run-id');
}

function normalizeExtension(ext) {
  return (
    String(ext || 'bin')
      .trim()
      .replace(/^\.+/, '')
      .replace(/[^a-zA-Z0-9.]+/g, '-')
      .replace(/\.{2,}/g, '.')
      .replace(/^-+|-+$/g, '') || 'bin'
  );
}

// A build may inject a configuration as window.__rkfBrand; its
// pdf.filenamePrefix (e.g. "Example") names every export. Read at call time
// without importing the brand module, so Node consumers keep the default.
function brandFilenamePrefix() {
  try {
    const value = typeof window !== 'undefined' ? window.__rkfBrand?.pdf?.filenamePrefix : '';
    return typeof value === 'string' ? value.trim() : '';
  } catch {
    return '';
  }
}

/** System name in a file name. A name without Latin letters keeps its own ones. */
function systemFileSegment(name) {
  const own = String(name)
    .normalize('NFC')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '');
  if (!own || /[a-zA-Z]/.test(stripDiacritics(name)))
    return sanitizeFilenameSegment(name, unnamedSystemFileSegment(), 72);
  return [...own].slice(0, 72).join('');
}

export function buildAssessmentFilename(options = {}, extArg) {
  const opts =
    typeof options === 'string' ? { module: options, ext: extArg } : { ...(options || {}) };
  const now = coerceDate(opts.now);
  const prefix = sanitizeFilenameSegment(
    opts.prefix || brandFilenamePrefix() || 'riskfant',
    'riskfant',
    32,
  );
  const systemName = systemFileSegment(resolveExportSystemName(opts.systemName || opts.system));
  const moduleName = sanitizeFilenameSegment(
    opts.module || opts.reportType || opts.prefixLabel,
    'Export',
    72,
  );
  const timestamp = formatExportTimestamp(now);
  const identifier = sanitizeFilenameSegment(
    resolveExportAssessmentId({ ...opts, now }),
    'RUN',
    80,
  );
  const ext = normalizeExtension(opts.ext);
  return `${prefix}_${systemName}_${moduleName}_${timestamp}_${identifier}.${ext}`;
}

/**
 * Build a traceable export filename.
 * Format: `<Prefix>_<Systemname>_<Exportmodul>_<YYYY-MM-DD_HH-mm-ss>_<AssessmentID-or-RunID>.<ext>`
 *
 * @param {string} module - Public export module label, e.g. `Threat-Risk-Workbook`
 * @param {string} ext - File extension without dot, e.g. `xlsx`, `json`
 * @param {object} [options] Optional system, timestamp or assessment identifier overrides
 * @returns {string} Filename
 */
export function buildFilename(module, ext, options = {}) {
  return buildAssessmentFilename({ ...options, module, ext });
}

/**
 * File name of a file that belongs to the whole portfolio rather than one system (full backup, raw
 * backup): `<Prefix>_<Label>_<YYYY-MM-DD_HH-mm-ss>.<ext>`, the scheme of buildFilename() without
 * system name and Assessment-ID.
 *
 * @param {string} label - Public label, e.g. `Full-Backup` (export/export-file-names.js)
 * @param {string} ext - File extension without dot
 * @param {{now?: Date|string|number, prefix?: string}} [options]
 * @returns {string} Filename
 */
export function buildPortfolioFilename(label, ext, options = {}) {
  const prefix = sanitizeFilenameSegment(
    options.prefix || brandFilenamePrefix() || 'riskfant',
    'riskfant',
    32,
  );
  const name = sanitizeFilenameSegment(label, 'Export', 72);
  return `${prefix}_${name}_${formatExportTimestamp(options.now)}.${normalizeExtension(ext)}`;
}

function stringValue(value) {
  if (value === undefined || value === null) return '';
  return String(value).trim();
}

/**
 * Resolve the current assessment document version from the state surfaces.
 *
 * An empty source means the open assessment, whose version the interface provides
 * (registerExportIdentityProvider). Any other assessment names its version itself: the
 * version of the open one never stands in for it.
 *
 * @param {object} [source={}] Autosave snapshot, project metadata, or export model
 * @param {string} [fallback=''] Value used when no version is known
 * @returns {string} Resolved version label, e.g. `v1.11`
 */
export function resolveDocumentVersionLabel(source = {}, fallback = '') {
  const versioning = source && typeof source === 'object' ? source.versioning || {} : {};
  if (versioning && (versioning.major || versioning.minor != null)) {
    return `v${Number(versioning.major) || 1}.${Number(versioning.minor) || 0}`;
  }

  const candidates = [
    source?.docVersion,
    source?.documentVersion,
    source?.version,
    source?.analysisVersion,
    versioning?.current,
    versioning?.num,
    versioning?.label,
    Object.keys(source || {}).length ? '' : providedExportIdentity()?.documentVersion,
    fallback,
  ];

  for (const candidate of candidates) {
    const value = stringValue(candidate);
    if (value) return value;
  }
  return '';
}

// ─── Toast ────────────────────────────────────────────────────────────────────

/**
 * Show a toast notification safely.
 * Prefers the modular `toast()` function.
 * Falls back to `window.__RKF_APP_TOAST__` if needed.
 * As a last resort, logs to console so export errors are never silent.
 *
 * @param {string} message - Toast message
 * @param {'success'|'error'|'warning'|'info'} [type='info'] - Toast type
 * @param {number} [duration=4000] - Auto-dismiss delay in ms (0 = persistent)
 */
export function safeToast(message, type = 'info', duration = 4000) {
  try {
    rkfToast(message, type, duration);
    return;
  } catch {
    // rkfToast not available yet (e.g. during early init)
  }
  if (typeof window !== 'undefined' && typeof window.__RKF_APP_TOAST__ === 'function') {
    try {
      window.__RKF_APP_TOAST__(message, type, duration);
      return;
    } catch {
      // window.__RKF_APP_TOAST__ unavailable
    }
  }
  // Last resort
  if (type === 'error') {
    console.error('[RKF Export]', message);
  } else {
    console.log('[RKF Export]', message);
  }
}

// ─── Excel Column Widths ──────────────────────────────────────────────────────

/**
 * Generate SheetJS column width specs.
 * Pass an array of column widths in characters or a count for uniform widths.
 *
 * @param {number[]|number} widths - Array of widths per column, or a single width for all
 * @param {number} [count] - Number of columns (required when widths is a number)
 * @returns {Array<{wch: number}>}
 */
export function colWidths(widths, count) {
  if (typeof widths === 'number') {
    return Array.from({ length: count ?? 1 }, () => ({ wch: widths }));
  }
  return widths.map((w) => ({ wch: w }));
}
