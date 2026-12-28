/**
 * @file export/pdf/report-measures-v2.js
 * Shared canonical measures projection for the PDF reports.
 *
 * The report generators pass the same assessment snapshot into this module.
 * Module membership is derived centrally by measure-report-scope.js; this
 * module never reimplements scoping and never consumes the measures UI's
 * current filters. That keeps PDF, machine-readable and tabular exports on the
 * same stable measure IDs. The register itself is drawn by pdf/v3/measures.js,
 * which uses the projection, trace rows and diagnostics text from here;
 * drawMeasuresSection() below is not on an export path.
 *
 * buildPdfMeasureProjection() returns `null` when measureReportsEnabled() is
 * false; the function is a constant `true`, so the projection is always built.
 */


import { exportEmptyValue, sealedExportText, formatExportDateTime } from '../export-text-rules.js';
import { localizedMeasureTitle } from '../catalog-measure-text.js';
import { verificationCode } from '../provenance-labels.js';
import { tFor } from '../../core/i18n.js';
import { readMeasures } from '../../measures/measure-store.js';
import { projectMeasureReportForDisclosure } from '../measure-public-projection.js';
import { buildUnlinkedMeasureReport } from '../measure-report-tabular.js';
import {
  MEASURE_REPORT_POLICY_ID,
  MEASURE_REPORT_POLICY_VERSION,
  projectMeasuresForModule,
} from '../../measures/measure-report-scope.js';
import { pdfNow } from './report-shared.js';
import {
  INK,
  MUTED,
  FAINT,
  HAIR,
  CHIP_STYLES,
  PAGE,
  contentWidth,
  sanitizePdfText,
  setFont,
  hairline,
  newPage,
  ensureRoom,
  drawLinesPaged,
  pageCapacity,
  drawWrapped,
  drawSectionTitle,
} from './report-v2-shared.js';


const STATUS_KIND = Object.freeze({
  open: 'neutral',
  planned: 'acc',
  in_progress: 'warn',
  implemented: 'acc',
  verified: 'ok',
  deferred: 'neutral',
  rejected: 'bad',
  risk_accepted: 'warn',
});

function M(key, locale, ...args) {
  const params = {};
  args.forEach((value, idx) => {
    // Normalized on its own, like the dictionaries of the reports.
    params[idx] = sealedExportText(String(value), locale === 'en' ? 'en' : 'de');
  });
  return sanitizePdfText(tFor(`pdf.v2.measures.${key}`, locale, params));
}

function translated(key, locale, fallback) {
  const value = tFor(key, locale);
  return sanitizePdfText(value && value !== key ? value : fallback);
}

/** Measure reports are always enabled; kept as the single gate of buildPdfMeasureProjection(). */
export function measureReportsEnabled() {
  return true;
}

/** Measures of the report run with all fields; the public projection carries no links. */
export function snapshotItems(options = {}) {
  if (Array.isArray(options.measureItems)) return options.measureItems;
  const snapshot = options.measureSnapshot;
  if (Array.isArray(snapshot)) return snapshot;
  if (Array.isArray(snapshot?.items)) return snapshot.items;
  if (Array.isArray(snapshot?.measures)) return snapshot.measures;
  if (Array.isArray(snapshot?.measures?.items)) return snapshot.measures.items;
  return readMeasures();
}

function snapshotValue(options, key) {
  if (options?.[key] != null && options[key] !== '') return options[key];
  const snapshot = options?.measureSnapshot;
  if (snapshot?.[key] != null && snapshot[key] !== '') return snapshot[key];
  if (snapshot?.scope?.[key] != null && snapshot.scope[key] !== '') return snapshot.scope[key];
  if (snapshot?.measures?.scope?.[key] != null && snapshot.measures.scope[key] !== '')
    return snapshot.measures.scope[key];
  return undefined;
}

function snapshotScopeValue(options, key) {
  const explicitKey = key === 'assessmentId' ? 'measureAssessmentId' : 'measureSystemId';
  if (options?.[explicitKey] != null && options[explicitKey] !== '') return options[explicitKey];
  const snapshot = options?.measureSnapshot;
  if (snapshot?.[key] != null && snapshot[key] !== '') return snapshot[key];
  if (snapshot?.scope?.[key] != null && snapshot.scope[key] !== '') return snapshot.scope[key];
  if (snapshot?.measures?.scope?.[key] != null && snapshot.measures.scope[key] !== '')
    return snapshot.measures.scope[key];
  return undefined;
}

/**
 * Builds a deterministic, module-scoped PDF projection. Passing explicit
 * measureItems/measureSnapshot freezes the population for bundle exports;
 * standalone exports read the canonical store after the report flush.
 *
 * @param {'threat'|'euAiAct'|'gdpr'} module
 * @param {{measureItems?:object[],measureSnapshot?:object|object[],measureAssessmentId?:string,measureSystemId?:string,measureStrict?:boolean,asOf?:Date|string|number,now?:Date}} options
 * @returns {object|null} projectMeasuresForModule result, or null when gated
 */
export function buildPdfMeasureProjection(module, options = {}) {
  if (!measureReportsEnabled()) return null;
  const explicitAsOf = snapshotValue(options, 'asOf');
  const asOf =
    explicitAsOf ??
    (options.now instanceof Date ? options.now.toISOString() : pdfNow().toISOString());
  const snapshot = options.measureSnapshot;
  const frozenProjection = snapshot?.byModule?.[module];
  const projection =
    frozenProjection && Array.isArray(frozenProjection.items)
      ? frozenProjection
      : projectMeasuresForModule(snapshotItems(options), {
          module,
          // Never use the report cover's display/RUN ID as a filter. Standalone
          // readMeasures() is already scoped to the active assessment; only an
          // explicit measure-snapshot scope may narrow a mixed population.
          assessmentId: snapshotScopeValue(options, 'assessmentId'),
          systemId: snapshotScopeValue(options, 'systemId'),
          asOf,
          strict: options.measureStrict !== false,
        });
  const report = {
    ...projection,
    traceability: {
      policyId: snapshot?.policyId || MEASURE_REPORT_POLICY_ID,
      policyVersion: snapshot?.policyVersion || MEASURE_REPORT_POLICY_VERSION,
      asOf: snapshot?.asOf || projection.scope?.asOf || asOf,
      sourceCount: Array.isArray(snapshot?.items) ? snapshot.items.length : projection.sourceCount,
      projectionHash: snapshot?.projectionHash || '',
    },
    availability: {
      complete: snapshot?.complete !== false,
      unavailableReason:
        snapshot?.complete === false ? snapshot.unavailableReason || 'unknown' : null,
    },
  };
  return projectMeasureReportForDisclosure(report, options);
}

/** Measures without a link, in the same frozen population as buildPdfMeasureProjection(). */
export function buildPdfUnlinkedMeasures(options = {}) {
  const report = buildUnlinkedMeasureReport({
    ...options,
    asOf:
      snapshotValue(options, 'asOf') ??
      (options.now instanceof Date ? options.now.toISOString() : pdfNow().toISOString()),
  });
  return projectMeasureReportForDisclosure(report, options);
}

function formatIsoDate(value, locale) {
  // Dates in words like the cover, in both languages.
  return (
    formatExportDateTime(value, locale, { time: false }) ||
    String(value || '').trim() ||
    exportEmptyValue(locale)
  );
}

function statusLabel(status, locale) {
  return status
    ? translated(`measures.status.${status}`, locale, String(status))
    : exportEmptyValue(locale);
}

function priorityLabel(priority, locale) {
  if (!priority) return exportEmptyValue(locale);
  return translated(`measures.priority.${priority}`, locale, String(priority));
}

function pillWidth(doc, label) {
  setFont(doc, 'bold', 7.2, INK);
  return doc.getTextWidth(String(label || '')) + 7;
}

function drawPill(doc, config, label, kind, x, y) {
  const palette =
    kind === 'acc'
      ? {
          bg: config.accentSoft || [232, 243, 237],
          text: config.accentColor || CHIP_STYLES.acc.text,
        }
      : CHIP_STYLES[kind] || CHIP_STYLES.neutral;
  const width = pillWidth(doc, label);
  doc.setFillColor(...palette.bg);
  doc.roundedRect(x, y - 4.2, width, 6.2, 3.1, 3.1, 'F');
  setFont(doc, 'bold', 7.2, palette.text);
  doc.text(String(label), x + 3.5, y);
  return width;
}

function summaryValues(projection) {
  const summary = projection?.summary || {};
  const total = Number(summary.total ?? projection?.items?.length ?? 0) || 0;
  const terminal = Number(summary.terminal || 0) || 0;
  return {
    total,
    active: Math.max(0, total - terminal),
    terminal,
    overdue: Number(summary.overdue || 0) || 0,
  };
}

function drawSummaryBand(doc, config, locale, projection, y) {
  const values = summaryValues(projection);
  const cells = [
    [M('summaryTotal', locale), values.total],
    [M('summaryActive', locale), values.active],
    [M('summaryTerminal', locale), values.terminal],
    [M('summaryOverdue', locale), values.overdue],
  ];
  y = ensureRoom(doc, y, 19);
  const width = contentWidth() / cells.length;
  const right = PAGE.width - PAGE.marginRight;
  hairline(doc, PAGE.marginLeft, y - 2, right, INK, 0.55);
  cells.forEach(([label, value], idx) => {
    const x = PAGE.marginLeft + idx * width;
    setFont(doc, 'bold', 13, idx === 3 && value > 0 ? CHIP_STYLES.warn.text : INK);
    doc.text(String(value), x, y + 6);
    setFont(doc, 'bold', 7.1, FAINT);
    doc.text(String(label), x, y + 11.2);
  });
  hairline(doc, PAGE.marginLeft, y + 14.2, right, HAIR, 0.25);
  return y + 20;
}

function drawEmptyState(doc, config, locale, module, y) {
  y = ensureRoom(doc, y, 28);
  doc.setFillColor(...(config.accentSoft || CHIP_STYLES.neutral.bg));
  doc.setDrawColor(...(config.accentColor || CHIP_STYLES.neutral.dot));
  doc.setLineWidth(0.25);
  doc.roundedRect(PAGE.marginLeft, y, contentWidth(), 23, 2, 2, 'FD');
  setFont(doc, 'bold', 9.5, INK);
  doc.text(M(`emptyTitle.${module}`, locale), PAGE.marginLeft + 6, y + 8);
  drawWrapped(doc, M('emptyBody', locale), PAGE.marginLeft + 6, y + 13.5, contentWidth() - 12, {
    size: 8,
    color: MUTED,
    lineHeight: 3.8,
  });
  return y + 28;
}

function drawUnavailableState(doc, locale, projection, y) {
  y = ensureRoom(doc, y, 32);
  doc.setFillColor(...CHIP_STYLES.warn.bg);
  doc.setDrawColor(...CHIP_STYLES.warn.dot);
  doc.setLineWidth(0.3);
  doc.roundedRect(PAGE.marginLeft, y, contentWidth(), 27, 2, 2, 'FD');
  setFont(doc, 'bold', 9.5, CHIP_STYLES.warn.text);
  doc.text(M('unavailableTitle', locale), PAGE.marginLeft + 6, y + 8);
  const reason =
    projection?.availability?.unavailableReason === 'permission-denied'
      ? 'permission-denied'
      : 'unknown';
  drawWrapped(
    doc,
    M(`unavailableBody.${reason}`, locale),
    PAGE.marginLeft + 6,
    y + 13.5,
    contentWidth() - 12,
    { size: 8, color: MUTED, lineHeight: 3.8 },
  );
  return y + 32;
}

function drawMeasure(doc, config, locale, module, measure, index, y, publicMode = false) {
  const right = PAGE.width - PAGE.marginRight;
  const title = sanitizePdfText(localizedMeasureTitle(measure, locale) || M('untitled', locale));
  const id = sanitizePdfText(measure?.id || exportEmptyValue(locale));
  const status = statusLabel(measure?.status, locale);
  const priority = priorityLabel(measure?.priority, locale);
  const statusKind = measure?.reportScope?.isOverdue
    ? 'warn'
    : STATUS_KIND[measure?.status] || 'neutral';

  const statusW = pillWidth(doc, status);
  const titleWidth = Math.max(48, contentWidth() - statusW - 10);
  // Measure in the font the title is drawn with (pillWidth switches to the
  // 7.2 pt pill font; splitting at that size let long titles overflow).
  setFont(doc, 'bold', 9.7, INK);
  const titleLines = doc.splitTextToSize(title, titleWidth);
  // Keep a normal measure header together; a title taller than a third of a
  // page only needs room for its first lines and then flows.
  const headerHeight = Math.max(24, titleLines.length * 4.7 + 18);
  y = ensureRoom(doc, y, headerHeight <= pageCapacity() / 3 ? headerHeight : 32);

  if (index > 0) {
    hairline(doc, PAGE.marginLeft, y - 4, right, HAIR, 0.25);
  }
  setFont(doc, 'bold', 7.2, config.accentColor);
  doc.text(M('idLabel', locale, id), PAGE.marginLeft, y);
  y += 4.8;
  // The status pill sits on the first title line; the title itself flows
  // line by line across pages.
  drawPill(doc, config, status, statusKind, right - statusW, y);
  setFont(doc, 'bold', 9.7, INK);
  y = drawLinesPaged(doc, titleLines, {
    x: PAGE.marginLeft,
    y,
    lineHeight: 4.7,
    beforeLine: () => setFont(doc, 'bold', 9.7, INK),
  });
  y += 2;

  const facts = [M('factPriority', locale, priority)];
  if (!publicMode) {
    facts.push(
      M(
        'factOwner',
        locale,
        sanitizePdfText(
          measure?.owner?.name ||
            measure?.owner?.email ||
            measure?.owner?.userId ||
            exportEmptyValue(locale),
        ),
      ),
    );
  }
  facts.push(M('factDue', locale, formatIsoDate(measure?.dueDate, locale)));
  if (measure?.reportScope?.isOverdue) facts.push(M('overdue', locale));
  y = drawWrapped(doc, facts.join(', '), PAGE.marginLeft, y, contentWidth(), {
    size: 7.7,
    color: MUTED,
    lineHeight: 3.7,
  });

  if (measure?.description) {
    y = drawWrapped(
      doc,
      sanitizePdfText(measure.description),
      PAGE.marginLeft,
      y + 1,
      contentWidth(),
      { size: 8.2, color: INK, lineHeight: 4 },
    );
  }

  if (measure?.riskAcceptance) {
    const accepted = measure.riskAcceptance;
    const details = [
      accepted.reason,
      accepted.acceptedBy,
      accepted.acceptedAt ? formatIsoDate(accepted.acceptedAt, locale) : '',
    ]
      .map((value) => sanitizePdfText(value))
      .filter(Boolean);
    y = drawWrapped(
      doc,
      M('riskAcceptance', locale, details.join(', ') || exportEmptyValue(locale)),
      PAGE.marginLeft,
      y + 0.6,
      contentWidth(),
      { size: 7.6, color: MUTED, lineHeight: 3.6 },
    );
  }
  return y + 6;
}

/** Traceability line of a measure projection (shared by the section and the appendix rows). */
export function measureTraceText(projection, locale) {
  const trace = projection?.traceability || {};
  const publicMode = projection?.disclosure === 'public';
  return publicMode
    ? M(
        'traceabilityPublic',
        locale,
        trace.policyId || MEASURE_REPORT_POLICY_ID,
        trace.policyVersion || MEASURE_REPORT_POLICY_VERSION,
        Number(trace.sourceCount) || 0,
        Array.isArray(projection?.items) ? projection.items.length : 0,
      )
    : M(
        // Without a checksum the sentence ends after the module count; an
        // empty value is never drawn as a dash.
        trace.projectionHash ? 'traceability' : 'traceabilityNoChecksum',
        locale,
        trace.policyId || MEASURE_REPORT_POLICY_ID,
        trace.policyVersion || MEASURE_REPORT_POLICY_VERSION,
        formatExportDateTime(trace.asOf, locale) || exportEmptyValue(locale),
        Number(trace.sourceCount) || 0,
        Array.isArray(projection?.items) ? projection.items.length : 0,
        verificationCode(trace.projectionHash),
      );
}

/**
 * Rows of the document-information appendix for a measure projection: the
 * traceability line and, when present, the assignment notes. Empty without a
 * projection. Every report (threat, EU AI Act, GDPR) uses this, so the
 * verification code of the measures register only stands in the appendix.
 * @param {object|null} projection
 * @param {'de'|'en'} locale
 * @param {string} label row label
 * @returns {Array<[string, string]>}
 */
export function measureTraceRows(projection, locale, label) {
  if (!projection) return [];
  const rows = [[label, measureTraceText(projection, locale)]];
  const diagnostics = measureDiagnosticsText(projection, locale);
  if (diagnostics) rows.push([label, diagnostics]);
  return rows;
}

/** Diagnostic codes with a readable sentence (pdf.v2.measures.diagnostic.<code>). */
const DIAGNOSTIC_CODES = new Set([
  'audit_entries_after_as_of_excluded',
  'duplicate_measure_id_conflict',
  'duplicate_measure_id_deduplicated',
  'eu_ai_act_link_review_required',
  'invalid_measure',
  'missing_measure_id',
  'origin_link_mismatch',
  'origin_without_typed_link',
  'unresolved_typed_link',
  'unscoped_measure',
]);

/**
 * Notes line of a measure projection, or '' without diagnostics. Every code
 * reads as a sentence with the measure ID; the internal code itself never
 * reaches the document.
 */
export function measureDiagnosticsText(projection, locale) {
  const seen = new Set();
  const notes = (Array.isArray(projection?.diagnostics) ? projection.diagnostics : [])
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => {
      const code = DIAGNOSTIC_CODES.has(entry.code) ? entry.code : 'other';
      const subject = entry.measureId
        ? sanitizePdfText(String(entry.measureId))
        : M('diagnosticSubjectNone', locale);
      return M(`diagnostic.${code}`, locale, subject);
    })
    .filter((text) => text && !seen.has(text) && seen.add(text));
  return notes.length ? M('diagnostics', locale, notes.join('; ')) : '';
}

/**
 * Draws the canonical module register. The caller only invokes this when the
 * model carries a non-null projection; an empty projection still renders an
 * explicit zero-state for auditability.
 */
export function drawMeasuresSection(doc, config, locale, projection, toc, sectionNumber, module) {
  let y = drawSectionTitle(
    doc,
    config,
    sectionNumber,
    M(`sectionTitle.${module}`, locale),
    newPage(doc),
    { toc, minContentAfter: 32 },
  );
  y = drawWrapped(doc, M(`intro.${module}`, locale), PAGE.marginLeft, y, contentWidth(), {
    size: 8.4,
    color: MUTED,
    lineHeight: 4.1,
  });
  const publicMode = projection?.disclosure === 'public';
  // The traceability line (as-of time, counts, verification code) and the
  // assignment notes never stand in the running text; every report lists them in its
  // document-information appendix through measureTraceRows().
  if (projection?.availability?.complete === false) {
    return drawUnavailableState(doc, locale, projection, y + 4);
  }
  y = drawSummaryBand(doc, config, locale, projection, y + 3);
  const items = Array.isArray(projection?.items) ? projection.items : [];
  if (!items.length) return drawEmptyState(doc, config, locale, module, y);
  items.forEach((measure, index) => {
    y = drawMeasure(doc, config, locale, module, measure, index, y, publicMode);
  });
  return y;
}
