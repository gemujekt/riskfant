/**
 * @file export/pdf/v3/measures.js
 * Measure register of all PDF reports, on top of the canonical measures
 * projection of report-measures-v2.js.
 *
 * The report generators pass the same assessment snapshot into this module.
 * Module membership is derived centrally by measure-report-scope.js; this
 * renderer never reimplements scoping and never consumes the measures UI's
 * current filters. That keeps PDF, machine-readable and tabular exports on the
 * same stable measure IDs.
 */


import { exportEmptyValue, sealedExportText } from '../../export-text-rules.js';
import { localizedMeasureTitle } from '../../catalog-measure-text.js';
import {
  INK,
  MUTED,
  HAIR,
  PAGE,
  sanitizePdfText,
  setFont,
  hairline,
  drawSectionTitle,
  sectionStart,
} from './shared.js';
import {
  tFor3,
  TAG_STYLES,
  V2_GEOMETRY,
  drawInlineLink,
  drawParagraph,
  drawTag,
  makeDict,
  newPage,
  pdfDateUtc,
  pdfDateTimeLocal,
  v2FitLine,
  v2Lines,
  v2Wrap,
  v2WrapHyphen,
} from './shared.js';
import { logBox, setAnchor } from './layout.js';

import { verificationCode } from '../../provenance-labels.js';
import {
  MEASURE_REPORT_POLICY_ID,
  MEASURE_REPORT_POLICY_VERSION,
} from '../../../measures/measure-report-scope.js';
import { measureDiagnosticsText } from '../report-measures-v2.js';

// Projection and traceability lines come from report-measures-v2.js (not copied).
export {
  measureReportsEnabled,
  buildPdfMeasureProjection,
  measureDiagnosticsText,
} from '../report-measures-v2.js';

function M(key, locale, ...args) {
  const params = {};
  args.forEach((value, idx) => {
    // Normalized on its own, like the dictionaries of the reports.
    params[idx] = sealedExportText(String(value), locale === 'en' ? 'en' : 'de');
  });
  return sanitizePdfText(tFor3(`pdf.v3.measures.${key}`, locale, params));
}

/**
 * Key figures of the register: total and, per status that occurs, the count
 * with the status label, plus overdue measures. Implemented measures count
 * under their own status, not as "active".
 */
/** Status label of the reports (same in key figures and register). */
function measureStatusText(status, locale) {
  if (!status) return exportEmptyValue(locale);
  const key = `pdf.v3.measureStatus.${status}`;
  const pdfLabel = tFor3(key, locale);
  if (pdfLabel && pdfLabel !== key) return sanitizePdfText(pdfLabel);
  const appKey = `measures.status.${status}`;
  const label = tFor3(appKey, locale);
  return sanitizePdfText(label && label !== appKey ? label : String(status));
}

export function summaryCells(projection, locale) {
  const summary = projection?.summary || {};
  const items = Array.isArray(projection?.items) ? projection.items : [];
  const total = Number(summary.total ?? items.length ?? 0) || 0;
  const cells = [[M('summaryTotal', locale), total]];
  const byStatus = summary.byStatus || {};
  const order = [
    'open',
    'planned',
    'in_progress',
    'implemented',
    'verified',
    'deferred',
    'rejected',
    'risk_accepted',
  ];
  order.forEach((status) => {
    const count = Number(byStatus[status] || 0) || 0;
    if (count > 0) cells.push([measureStatusText(status, locale), count]);
  });
  const overdue = Number(summary.overdue || 0) || 0;
  if (overdue > 0) cells.push([M('summaryOverdue', locale), overdue, true]);
  return cells;
}

/** Diagnostic codes with a readable sentence (pdf.v3.measures.diagnostic.<code>). */

/**
 * Measure register of the EU AI Act and GDPR reports: same heading,
 * introduction and register as in the analysis report (drawMeasureRegisterBody).
 */
export function drawMeasuresSection(doc, config, locale, projection, toc, sectionNumber, module) {
  let y = drawSectionTitle(
    doc,
    config,
    sectionNumber,
    M(`sectionTitle.${module}`, locale),
    sectionStart(doc) + 4,
    {
      toc,
      minContentAfter: 32,
      key: `ch-measures-${module}`,
    },
  );
  y = drawParagraph(doc, y - 6.4 + 5, M(`intro.${module}`, locale), {
    size: 8,
    color: MUTED,
    after: 2,
  });
  return drawMeasureRegisterBody(doc, y, {
    locale,
    projection,
    module,
    accent: Array.isArray(config?.accentColor) ? config.accentColor : INK,
  });
}

// ============================================================================
// MEASURE REGISTER (one implementation for all reports)
// ============================================================================

const V3_STATUS_KIND = Object.freeze({
  implemented: 'ok',
  verified: 'ok',
  risk_accepted: 'neutral',
  rejected: 'neutral',
  deferred: 'warn',
  open: 'warn',
  planned: 'warn',
  in_progress: 'warn',
});

const LV3 = makeDict('pdf.v3');

/**
 * Register of the measures from y (after heading and introduction): not
 * available, key figures, empty note, note without due dates, then per
 * measure a header row and the description. `refs` (optional): reference column
 * with { label, of(measure) -> [{ text, key, pair }] } (analysis: threats).
 */
export function drawMeasureRegisterBody(
  doc,
  y,
  { locale, projection, module = 'threat', refs = null, accent = INK },
) {
  const L = LV3;
  const ML = V2_GEOMETRY.marginLeft;
  const CW = V2_GEOMETRY.contentWidth;
  const XR = ML + CW;
  const BOTTOM = PAGE.contentBottom;
  const TOP = PAGE.contentTop;
  const TAG_STATE = TAG_STYLES;
  const MEASURE_STATUS_KIND = V3_STATUS_KIND;
  const font = (d, size, weight = 'normal', color = INK) => setFont(d, weight, size, color);
  const paragraph = drawParagraph;
  const fitLine = v2FitLine;
  const wrapText = v2Wrap;
  const drawLines = v2Lines;
  const wrapHyphen = v2WrapHyphen;
  const newContentPage = (d) => newPage(d);
  const items0 = Array.isArray(projection?.items) ? projection.items : [];
  const measureIdWidth = (d, weight = 'normal') => {
    font(d, 8, weight);
    const widest = items0.reduce(
      (acc, measure) => Math.max(acc, d.getTextWidth(sanitizePdfText(String(measure.id || '')))),
      0,
    );
    return Math.min(40, Math.max(22, widest / 0.97 + 3.6));
  };
  const measureStatusLabel = (status) => measureStatusText(status, locale);
  const measurePriorityLabel = (priority) => {
    if (!priority) return '';
    const key = `measures.priority.${priority}`;
    const label = tFor3(key, locale);
    return sanitizePdfText(label && label !== key ? label : String(priority));
  };
  void TOP;
  if (projection?.availability?.complete === false) {
    const reason =
      projection.availability.unavailableReason === 'permission-denied'
        ? 'permission-denied'
        : 'unknown';
    y = paragraph(doc, y, tFor3('pdf.v3.measures.unavailableTitle', locale), {
      weight: 'bold',
      after: 1,
    });
    return paragraph(doc, y, tFor3(`pdf.v3.measures.unavailableBody.${reason}`, locale), {
      size: 8,
      color: MUTED,
    });
  }
  const items = Array.isArray(projection?.items) ? projection.items : [];
  // Key figures: total and per status that occurs
  const cells = summaryCells(projection, locale);
  const cw = CW / Math.max(4, cells.length);
  cells.forEach(([label, value, warn], idx) => {
    const cx = ML + idx * cw;
    font(doc, 13, 'bold', warn ? TAG_STATE.warn.text : INK);
    doc.text(String(value), cx, y + 5);
    font(doc, 8, 'normal', MUTED);
    doc.text(fitLine(doc, label, cw - 3), cx, y + 10);
    logBox(doc, 'kpi', cx, y, cw, 11);
  });
  y += 15;
  if (!items.length) {
    y = paragraph(doc, y, tFor3(`pdf.v3.measures.emptyTitle.${module}`, locale), {
      weight: 'bold',
      after: 1,
    });
    return paragraph(doc, y, tFor3('pdf.v3.measures.emptyBody', locale), { size: 8, color: MUTED });
  }
  const publicMode = projection?.disclosure === 'public';
  const hasDue = items.some((measure) => String(measure.dueDate || '').trim());
  if (!hasDue) y = paragraph(doc, y, L('msrNoDue', locale), { size: 8, color: MUTED, after: 2 });
  // Status and owner sit in one column, one below the other, so the description
  // gets the full width of the measure column.
  const cols = [
    { key: 'id', w: measureIdWidth(doc, 'bold'), label: L('msrColId', locale) },
    { key: 'title', w: 0, label: L('msrColTitle', locale) },
    {
      key: 'status',
      w: 38,
      label: publicMode ? L('msrColStatus', locale) : L('msrColStatusOwner', locale),
    },
    ...(hasDue ? [{ key: 'due', w: 24, label: L('msrColDue', locale) }] : []),
    ...(refs ? [{ key: 'threats', w: 18, label: refs.label }] : []),
  ];
  // Column headers unbroken: the ID column is at least as wide as its header
  // (otherwise "Maßnahmen-ID" breaks after the "I" for short IDs).
  font(doc, 8, 'bold');
  cols[0].w = Math.max(cols[0].w, doc.getTextWidth(sanitizePdfText(cols[0].label)) / 0.97 + 3.6);
  // The reference column is at least as wide as its header.
  if (refs) {
    font(doc, 8, 'bold');
    cols[cols.length - 1].w = Math.max(
      18,
      Number(refs.width) || 0,
      doc.getTextWidth(sanitizePdfText(refs.label)) / 0.97 + 3.6,
    );
  }
  cols.find((col) => col.key === 'title').w = CW - cols.reduce((acc, col) => acc + col.w, 0);
  const idx = Object.fromEntries(cols.map((col, i) => [col.key, i]));
  // Per measure one header row (ID, title, status and owner, due date, threat)
  // and below it the description from the title column to the right margin.
  // Set by hand instead of a table: the header row and the first three
  // description lines stay together; long descriptions continue on the next
  // page with a repeated column header.
  const refsOf = (measure) => (refs ? refs.of(measure) || [] : []);
  const detailTextOf = (measure) => {
    const parts = [];
    const extra = [];
    if (measure.priority)
      extra.push(L('msrPriority', locale, measurePriorityLabel(measure.priority)));
    if (measure.reportScope?.isOverdue)
      extra.push(sanitizePdfText(tFor3('pdf.v3.measures.overdue', locale)));
    if (extra.length) parts.push(extra.join(', '));
    if (measure.description) parts.push(sanitizePdfText(String(measure.description)));
    if (measure.riskAcceptance) {
      const accepted = measure.riskAcceptance;
      const details = [
        accepted.reason,
        accepted.acceptedBy,
        accepted.acceptedAt ? pdfDateUtc(accepted.acceptedAt, locale) : '',
      ]
        .map((value) => sanitizePdfText(String(value || '')))
        .filter(Boolean);
      parts.push(
        sanitizePdfText(
          tFor3('pdf.v3.measures.riskAcceptance', locale, {
            0: details.join(', ') || exportEmptyValue(locale),
          }),
        ),
      );
    }
    return parts;
  };
  const LH = 4;
  const PAD = 1.3;
  const colX = [];
  cols.reduce((x, col, i) => {
    colX[i] = x;
    return x + col.w;
  }, ML);
  const inner = (i) => cols[i].w - 3.2;
  const descX = colX[idx.title] + 1.6;
  const descW = XR - descX - 1.6;
  const drawHead = (yTop) => {
    let h = 0;
    cols.forEach((col, i) => {
      const lines = wrapText(doc, col.label, inner(i), 8, 'bold');
      drawLines(doc, lines, colX[i] + 1.6, yTop + PAD, 8, 'bold', MUTED, LH);
      h = Math.max(h, lines.length * LH);
    });
    const bottom = yTop + h + 2 * PAD;
    cols.forEach((col, i) => logBox(doc, 'cell', colX[i], yTop, col.w, bottom - yTop));
    hairline(doc, ML, bottom, XR, INK, 0.3);
    return bottom;
  };
  const continuedLine = (measure, yTop) => {
    font(doc, 8, 'bold', MUTED);
    doc.text(
      fitLine(doc, `${sanitizePdfText(measure.id || '')}, ${L('cardContinued', locale)}`, CW),
      ML + 1.6,
      yTop + PAD + LH * 0.74,
    );
    return yTop + LH + PAD;
  };
  const threatLayout = (measure) => {
    font(doc, 8, 'normal');
    const lines = [[]];
    let x = 0;
    refsOf(measure).forEach((ref) => {
      const w = doc.getTextWidth(ref.text);
      if (x > 0 && x + w > inner(idx.threats)) {
        lines.push([]);
        x = 0;
      }
      lines[lines.length - 1].push({ ref, x });
      x += w + 2;
    });
    return lines[0].length ? lines : [];
  };
  y = drawHead(y);
  items.forEach((measure) => {
    const idLines = wrapHyphen(doc, measure.id || '', inner(idx.id), 8, 'bold');
    const titleLines = wrapText(
      doc,
      localizedMeasureTitle(measure, locale) || L('measureUntitled', locale),
      inner(idx.title),
      8,
      'bold',
    );
    const ownerLines = publicMode
      ? []
      : wrapText(
          doc,
          measure.owner?.name || measure.owner?.email || measure.owner?.userId || '',
          inner(idx.status),
          8,
        );
    const dueText = hasDue && measure.dueDate ? pdfDateUtc(measure.dueDate, locale) : '';
    const dueLines = dueText ? wrapText(doc, dueText, inner(idx.due), 8) : [];
    const threatLines = threatLayout(measure);
    const descLines = detailTextOf(measure).flatMap((part) => wrapText(doc, part, descW, 8));
    const headH =
      Math.max(
        idLines.length,
        titleLines.length,
        1.25 + ownerLines.length,
        dueLines.length,
        threatLines.length,
        1,
      ) * LH;
    // Overlong header rows (very long titles) are not moved forward.
    const keep = Math.min(headH + 2 * PAD + Math.min(descLines.length, 3) * LH, BOTTOM - TOP - 20);
    if (y + keep > BOTTOM) y = drawHead(newContentPage(doc));
    const top = y;
    const base = (line) => top + PAD + LH * 0.74 + line * LH;
    setAnchor(doc, `msr:${measure.id}`, top);
    // Title and identifier: if the header row itself runs over the page, the
    // title lines continue on the next page.
    let lineTop = top;
    let lineNo = 0;
    const headLines = Math.max(idLines.length, titleLines.length);
    for (let k = 0; k < headLines; k += 1) {
      if (lineTop + PAD + (lineNo + 1) * LH > BOTTOM) {
        lineTop = continuedLine(measure, drawHead(newContentPage(doc)));
        lineNo = 0;
      }
      font(doc, 8, 'bold', INK);
      const yy = lineTop + PAD + LH * 0.74 + lineNo * LH;
      if (idLines[k]) doc.text(idLines[k], colX[idx.id] + 1.6, yy);
      if (titleLines[k]) doc.text(titleLines[k], colX[idx.title] + 1.6, yy);
      lineNo += 1;
    }
    drawTag(
      doc,
      colX[idx.status] + 1.6,
      top + PAD + 0.1,
      measureStatusLabel(measure.status),
      TAG_STATE[
        measure.reportScope?.isOverdue ? 'warn' : MEASURE_STATUS_KIND[measure.status] || 'neutral'
      ],
      inner(idx.status),
    );
    font(doc, 8, 'normal', MUTED);
    ownerLines.forEach((line, k) => doc.text(line, colX[idx.status] + 1.6, base(1.25 + k)));
    font(doc, 8, 'normal', INK);
    dueLines.forEach((line, k) => doc.text(line, colX[idx.due] + 1.6, base(k)));
    threatLines.forEach((line, k) =>
      line.forEach(({ ref, x }) =>
        drawInlineLink(doc, ref.text, colX[idx.threats] + 1.6 + x, base(k), ref.key, {
          pair: ref.pair,
          accent,
        }),
      ),
    );
    const sideH = Math.max(1.25 + ownerLines.length, dueLines.length, threatLines.length, 1) * LH;
    if (lineTop === top) {
      y = top + headH + PAD;
      cols.forEach((col, i) => logBox(doc, 'cell', colX[i], top, col.w, y - top));
    } else {
      y = lineTop + PAD + lineNo * LH + PAD;
      logBox(doc, 'cell', colX[idx.title], lineTop, cols[idx.title].w, y - lineTop);
      void sideH;
    }
    // Description, priority, overdue state, risk acceptance
    let rest = descLines;
    while (rest.length) {
      const fit = Math.max(0, Math.floor((BOTTOM - y) / LH));
      if (fit >= rest.length) {
        drawLines(doc, rest, descX, y, 8, 'normal', MUTED, LH);
        logBox(doc, 'text', descX, y, descW, rest.length * LH);
        y += rest.length * LH;
        break;
      }
      // Page break: never a single line before or after the break
      const take = Math.min(fit, rest.length - 2);
      if (take >= 2) {
        drawLines(doc, rest.slice(0, take), descX, y, 8, 'normal', MUTED, LH);
        logBox(doc, 'text', descX, y, descW, take * LH);
        rest = rest.slice(take);
      }
      y = continuedLine(measure, drawHead(newContentPage(doc)));
    }
    y += PAD;
    hairline(doc, ML, y, XR, HAIR, 0.2);
  });
  return y + 2;
}

// Traceability line of the register: time in the local time zone of the export
// with zone and offset (like all time values).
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
        (trace.asOf ? pdfDateTimeLocal(trace.asOf, locale) : '') || exportEmptyValue(locale),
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
