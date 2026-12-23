/**
 * @file export/diagram-svg.js
 * @module export/diagram-svg
 * @description
 * Pure, dependency-free SVG generators for the two visual analysis artifacts
 * also embedded in the PDF/DOCX reports:
 *   - the threat risk matrix (heatmap), inherent and residual, and
 *   - the EU AI Act classification flowchart (the answered decision path).
 *
 * Design contract:
 *   - NO DOM, NO app state, NO browser globals. Every input is injected, so the
 *     generators are deterministic and unit-testable in plain Node.
 *   - The model-aware helpers imported from `../data/risk-model/*` are pure
 *     (math + descriptor lookups) and Node-safe.
 *   - Colours mirror the PDF/DOCX report palette for visual parity (see
 *     RISK_BAND_RGB below). PNG rasterisation and the file download happen in the
 *     browser-side action handler (`steps/step3-diagram-export-actions.js`),
 *     never here.
 *   - Output uses SVG presentation attributes (fill, font-size, ...), never an
 *     inline style attribute, to stay clear of the inline-style gate and
 *     the delivery CSP.
 */

import {
  getActiveRiskModel,
  getRiskBands,
  getRiskVisualization,
  resolveBandLabel,
} from '../data/risk-model/index.js';
import { axisByKey, clampToAxis, usesClassicStorage } from '../data/risk-model/evaluation.js';
import { exportText } from './export-text-rules.js';
import { axisExportLabel } from './risk-axis-text.js';
import {
  matrixExcludedCount,
  matrixExcludedNoteText,
} from '../services/threat-assessment-status.js';

// ---------------------------------------------------------------------------
// Palette - mirror of ANALYSIS_RISK_STYLES in pdf-report.js (band.id -> RGB).
// Keep in sync so the SVG/PNG export matches the PDF/DOCX risk colours exactly.
// Unknown band ids fall back to `low`, identical to the PDF behaviour.
// ---------------------------------------------------------------------------
const RISK_BAND_RGB = Object.freeze({
  low: { fill: [226, 232, 240], text: [51, 65, 85] },
  medium: { fill: [253, 230, 138], text: [180, 83, 9] },
  high: { fill: [254, 202, 202], text: [185, 28, 28] },
  critical: { fill: [153, 27, 27], text: [255, 255, 255] },
});
const EMPTY_CELL_RGB = [238, 237, 232];
const EMPTY_TEXT_RGB = [148, 148, 148];
const INK_RGB = [26, 26, 24];
const MUTED_RGB = [120, 120, 120];
const ACCENT_RGB = [59, 130, 246];

const FONT_FAMILY = "Arial, 'Helvetica Neue', Helvetica, sans-serif";

// ---------------------------------------------------------------------------
// Primitives
// ---------------------------------------------------------------------------

/** Render an [r,g,b] triple as a CSS rgb() string. */
export function rgb(triple) {
  const [r, g, b] = Array.isArray(triple) ? triple : [0, 0, 0];
  return `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
}

/** Escape a string for safe inclusion in SVG/XML text or attribute values. */
export function escapeXml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

/**
 * Resolve the fill/text colour for a band of an assessed panel (resolver
 * band). Unknown ids fall back to `low`, identical to the PDF behaviour.
 */
function colorForBand(band) {
  const id = band && typeof band.id === 'string' ? band.id : 'low';
  return RISK_BAND_RGB[id] || RISK_BAND_RGB.low;
}

/**
 * Worst band among assessed panels, by the ascending band order of the
 * active model (same rule as the on-screen heatmap in step3-summary.js).
 */
function worstBand(bands) {
  const order = getRiskBands().map((band) => band.id);
  let worst = null;
  for (const band of bands) {
    if (!band) continue;
    if (!worst || order.indexOf(band.id) > order.indexOf(worst.id)) worst = band;
  }
  return worst;
}

function num(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

// ---------------------------------------------------------------------------
// Risk matrix - view model
// ---------------------------------------------------------------------------

/**
 * Resolve a human axis title (full label) for a configurable risk model.
 * Mirrors `riskAxisTitle()` in steps/step3-summary.js.
 */
function axisTitle(axis, t, locale) {
  if (!axis) return '';
  if (axis.labelKey && typeof t === 'function') {
    const tr = t(axis.labelKey);
    if (tr && tr !== axis.labelKey) return tr;
  }
  if (axis.label) return axis.label[locale] || axis.label.de || axis.label.en || axis.key;
  return axis.short || axis.key || '';
}

/**
 * Build a normalized matrix view model for one panel (inherent or residual).
 * Mirrors the grouping/colour logic of renderRiskMatrix()/renderMatrixGrid()
 * in steps/step3-summary.js so the SVG matches the on-screen heatmap and the
 * PDF report.
 *
 * @param {object} args
 * @param {Array}  args.evaluated  Items from evaluatedSummaryThreats()
 * @param {'inherent'|'residual'} args.kind
 * @param {object} [args.model]    Active risk model (defaults to getActiveRiskModel())
 * @param {Function} [args.t]      Translate function (key[, params]) -> string
 * @param {string} [args.locale]   'de' | 'en'
 * @returns {{ xTitle, yTitle, xLabels, yLabels, rows, excluded, excludedNote }}
 */
export function buildRiskMatrixViewModel({
  evaluated = [],
  kind = 'inherent',
  model,
  t,
  locale = 'de',
} = {}) {
  const activeModel = model || getActiveRiskModel();
  const viz = getRiskVisualization() || {};
  const isMatrixMode = !usesClassicStorage(activeModel) && viz.type === 'matrix';
  // Only panels the resolver reports as `assessed` are drawn (the item
  // carries a non-null panel view); the rest is counted and named in the
  // legend note, with the same text the on-screen heatmap shows.
  const excluded = matrixExcludedCount(evaluated, kind);
  const excludedNote = matrixExcludedNoteText(kind, excluded, t);

  if (isMatrixMode) {
    const xAxis = axisByKey(activeModel, viz.x);
    const yAxis = axisByKey(activeModel, viz.y);
    if (!xAxis || !yAxis) return { ...emptyMatrixViewModel(), excluded, excludedNote };
    const xVals = xAxis.levels.map((l) => num(l.value));
    const yVals = yAxis.levels.map((l) => num(l.value));

    const groups = {};
    evaluated.forEach((item) => {
      // The panel view is null unless the resolver reports it as
      // assessed; such panels are not drawn.
      const view = kind === 'inherent' ? item.inherent : item.residual;
      if (!view) return;
      const key = `${num(view.values?.[viz.x])}-${num(view.values?.[viz.y])}`;
      (groups[key] || (groups[key] = [])).push(view);
    });

    const rows = [...yVals].reverse().map((yv) =>
      xVals.map((xv) => {
        const entries = groups[`${xv}-${yv}`] || [];
        if (!entries.length) return emptyCell();
        const color = colorForBand(worstBand(entries.map((view) => view.band)));
        return { empty: false, label: String(entries.length), fill: color.fill, text: color.text };
      }),
    );

    return {
      // Axis names written out as titles, the ticks carry the level.
      xTitle: axisTitle(xAxis, t, locale),
      yTitle: axisTitle(yAxis, t, locale),
      xLabels: xVals.map((v) => String(v)),
      yLabels: [...yVals].reverse().map((v) => String(v)),
      rows,
      excluded,
      excludedNote,
    };
  }

  // Default LTO x VF model (usesClassicStorage). x-axis = VF, y-axis = LTO.
  const ltoAxis = axisByKey(activeModel, 'lto');
  const vfAxis = axisByKey(activeModel, 'vf');
  // Written-out axis names, never the short codes (EW/AN, LTO/VF).
  const ltoTitle = ltoAxis
    ? axisExportLabel(ltoAxis, locale)
    : locale === 'de'
      ? 'Eintrittswahrscheinlichkeit'
      : 'Likelihood to Occur';
  const vfTitle = vfAxis
    ? axisExportLabel(vfAxis, locale)
    : locale === 'de'
      ? 'Ausnutzbarkeit'
      : 'Exploitability';
  const ltoVals = ltoAxis ? ltoAxis.levels.map((l) => num(l.value)) : [0, 1, 2, 3, 4];
  const vfVals = vfAxis ? vfAxis.levels.map((l) => num(l.value)) : [0, 1, 2, 3, 4];

  const groups = {};
  for (const lto of ltoVals) for (const vf of vfVals) groups[`${lto}-${vf}`] = [];
  evaluated.forEach((item) => {
    const risk = kind === 'inherent' ? item.inherent : item.residual;
    if (!risk) return;
    const lto = ltoAxis ? clampToAxis(ltoAxis, risk.lto) : num(risk.lto);
    const vf = vfAxis ? clampToAxis(vfAxis, risk.vf) : num(risk.vf);
    (groups[`${lto}-${vf}`] || (groups[`${lto}-${vf}`] = [])).push(risk);
  });

  const rows = [...ltoVals].reverse().map((lto) =>
    vfVals.map((vf) => {
      const risks = groups[`${lto}-${vf}`] || [];
      if (!risks.length) return emptyCell();
      const scores = risks.map((risk) => num(risk.score));
      const max = Math.max(...scores);
      const color = colorForBand(worstBand(risks.map((risk) => risk.band)));
      // Report parity: the PDF/DOCX matrix shows "Nx" for cells with more than one
      // threat and the bare score for a single threat (drawSingleRiskMatrix).
      const label = scores.length > 1 ? `${scores.length}x` : String(max);
      return { empty: false, label, fill: color.fill, text: color.text };
    }),
  );

  return {
    xTitle: vfTitle,
    yTitle: ltoTitle,
    xLabels: vfVals.map((v) => String(v)),
    yLabels: [...ltoVals].reverse().map((v) => String(v)),
    rows,
    excluded,
    excludedNote,
  };
}

function emptyCell() {
  return { empty: true, label: '', fill: EMPTY_CELL_RGB, text: EMPTY_TEXT_RGB };
}

function emptyMatrixViewModel() {
  return { xTitle: '', yTitle: '', xLabels: [], yLabels: [], rows: [] };
}

/** Build the legend chips from the active risk-model bands. */
export function buildRiskLegend({ t, locale = 'de' } = {}) {
  return getRiskBands().map((band) => {
    const color = RISK_BAND_RGB[band.id] || RISK_BAND_RGB.low;
    return { label: resolveBandLabel(band, t, locale), fill: color.fill };
  });
}

// ---------------------------------------------------------------------------
// Risk matrix - SVG serializer
// ---------------------------------------------------------------------------

const CELL = 46;
const X_LABEL_H = 22;
const Y_LABEL_W = 64;
const PANEL_TITLE_H = 26;
const PANEL_GAP = 36;
const PAD = 28;
const TITLE_H = 34;
const LEGEND_H = 30;

function panelWidth(vm) {
  return Y_LABEL_W + vm.xLabels.length * CELL;
}
function panelHeight(vm) {
  return PANEL_TITLE_H + X_LABEL_H + vm.yLabels.length * CELL;
}

// Document language of the SVG being serialized (export text rules).
let svgLang = null;

function svgText(
  x,
  y,
  text,
  { size = 12, color = INK_RGB, anchor = 'start', bold = false, rotate = 0 } = {},
) {
  const weight = bold ? ' font-weight="700"' : '';
  const turn = rotate ? ` transform="rotate(${rotate} ${x} ${y})"` : '';
  return (
    `<text x="${x}" y="${y}" font-family="${FONT_FAMILY}" font-size="${size}" ` +
    `fill="${rgb(color)}" text-anchor="${anchor}"${weight}${turn}>${escapeXml(exportText(text, svgLang || undefined))}</text>`
  );
}

function drawPanel(vm, originX, originY) {
  const parts = [];
  if (vm.subtitle) {
    parts.push(
      svgText(originX + panelWidth(vm) / 2, originY + 16, vm.subtitle, {
        size: 13,
        anchor: 'middle',
        bold: true,
      }),
    );
  }
  const gridTop = originY + PANEL_TITLE_H;
  // X axis labels
  vm.xLabels.forEach((label, col) => {
    const cx = originX + Y_LABEL_W + col * CELL + CELL / 2;
    parts.push(svgText(cx, gridTop + 14, label, { size: 10, color: MUTED_RGB, anchor: 'middle' }));
  });
  const cellsTop = gridTop + X_LABEL_H;
  // Rows
  vm.rows.forEach((row, r) => {
    const cy = cellsTop + r * CELL;
    parts.push(
      svgText(originX + Y_LABEL_W - 6, cy + CELL / 2 + 3, vm.yLabels[r] || '', {
        size: 10,
        color: MUTED_RGB,
        anchor: 'end',
      }),
    );
    row.forEach((cell, c) => {
      const cx = originX + Y_LABEL_W + c * CELL;
      parts.push(
        `<rect x="${cx}" y="${cy}" width="${CELL - 2}" height="${CELL - 2}" rx="3" fill="${rgb(cell.fill)}"/>`,
      );
      if (!cell.empty && cell.label) {
        parts.push(
          svgText(cx + (CELL - 2) / 2, cy + CELL / 2 + 4, cell.label, {
            size: 12,
            color: cell.text,
            anchor: 'middle',
            bold: true,
          }),
        );
      }
    });
  });
  // Axis title (y), written out and turned along the rows.
  if (vm.yTitle && vm.rows.length) {
    const midY = cellsTop + (vm.rows.length * CELL) / 2;
    parts.push(
      svgText(originX + 14, midY, vm.yTitle, {
        size: 10,
        color: MUTED_RGB,
        anchor: 'middle',
        rotate: -90,
      }),
    );
  }
  // Axis title (x) under the grid
  const axisY = cellsTop + vm.rows.length * CELL + 14;
  if (vm.xTitle) {
    parts.push(
      svgText(originX + Y_LABEL_W + (vm.xLabels.length * CELL) / 2, axisY, vm.xTitle, {
        size: 10,
        color: MUTED_RGB,
        anchor: 'middle',
      }),
    );
  }
  return parts.join('');
}

/**
 * Serialize one or more matrix panels into a standalone SVG document.
 *
 * @param {object} args
 * @param {string} args.title
 * @param {Array}  args.matrices  Panel view models (with optional `subtitle`)
 * @param {Array}  args.legend    [{ label, fill }]
 * @param {string} [args.note]
 * @returns {string} SVG markup
 */
export function riskMatrixSvg({ title = '', matrices = [], legend = [], note = '', locale } = {}) {
  svgLang = locale === 'en' || locale === 'de' ? locale : null;
  const panels = matrices.filter(Boolean);
  // One line per panel that leaves applicable threats out (same text as
  // the on-screen heatmap legend), prefixed with the panel subtitle.
  const excludedLines = panels
    .filter((vm) => vm.excludedNote)
    .map((vm) => (vm.subtitle ? `${vm.subtitle}: ${vm.excludedNote}` : vm.excludedNote));
  const panelW = panels.length ? Math.max(...panels.map(panelWidth)) : 0;
  const panelH = panels.length ? Math.max(...panels.map(panelHeight)) : 0;
  // Reserve a full row below each panel: the x-axis title ("VF") sits at
  // panelBottom + 14 (see drawPanel), so the legend must start well below it.
  // A gap of 20 lets the legend chips collide with the "VF" label; 46 gives the
  // axis title its own row and a clean gap before the legend.
  const axisExtra = 46;
  const width = PAD * 2 + panels.length * panelW + Math.max(0, panels.length - 1) * PANEL_GAP;
  const height =
    PAD +
    TITLE_H +
    panelH +
    axisExtra +
    (legend.length ? LEGEND_H : 0) +
    excludedLines.length * 16 +
    (note ? 18 : 0) +
    PAD;

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img">`,
  );
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="rgb(255,255,255)"/>`);
  if (title) parts.push(svgText(PAD, PAD + 12, title, { size: 16, color: INK_RGB, bold: true }));

  let x = PAD;
  const panelsTop = PAD + TITLE_H;
  panels.forEach((vm) => {
    parts.push(`<g>${drawPanel(vm, x, panelsTop)}</g>`);
    x += panelW + PANEL_GAP;
  });

  let cursorY = panelsTop + panelH + axisExtra;
  if (legend.length) {
    let lx = PAD;
    legend.forEach((band) => {
      parts.push(
        `<rect x="${lx}" y="${cursorY - 9}" width="11" height="11" rx="2" fill="${rgb(band.fill)}"/>`,
      );
      parts.push(svgText(lx + 16, cursorY, band.label, { size: 10, color: INK_RGB }));
      lx += 26 + estimateTextWidth(band.label, 10);
    });
    cursorY += LEGEND_H;
  }
  excludedLines.forEach((line) => {
    parts.push(svgText(PAD, cursorY, line, { size: 10, color: INK_RGB }));
    cursorY += 16;
  });
  if (note) parts.push(svgText(PAD, cursorY, note, { size: 9, color: MUTED_RGB }));

  parts.push('</svg>');
  return parts.join('\n');
}

/** Coarse monospace-ish width estimate so legend chips do not overlap. */
function estimateTextWidth(text, size) {
  return String(text || '').length * size * 0.6;
}

/**
 * Convenience: build the full inherent+residual risk-matrix SVG from the live
 * evaluated threats. Pure given its inputs.
 *
 * @param {object} args
 * @param {Array} args.evaluated
 * @param {object} [args.model]
 * @param {Function} args.t
 * @param {string} args.locale
 * @param {string} args.title
 * @param {string} args.inherentLabel
 * @param {string} args.residualLabel
 * @param {string} [args.note]
 * @returns {string} SVG markup
 */
export function buildRiskMatrixDiagramSvg({
  evaluated = [],
  model,
  t,
  locale = 'de',
  title = '',
  inherentLabel = 'Inherent',
  residualLabel = 'Residual',
  note = '',
} = {}) {
  const inherent = buildRiskMatrixViewModel({ evaluated, kind: 'inherent', model, t, locale });
  inherent.subtitle = inherentLabel;
  const residual = buildRiskMatrixViewModel({ evaluated, kind: 'residual', model, t, locale });
  residual.subtitle = residualLabel;
  return riskMatrixSvg({
    title,
    matrices: [inherent, residual],
    legend: buildRiskLegend({ t, locale }),
    note,
    locale,
  });
}

// ---------------------------------------------------------------------------
// EU AI Act classification flowchart - the answered decision path
// ---------------------------------------------------------------------------

// Risk-class -> colour. Maps the EU AI Act outcome onto the report risk tiers so
// the terminal box reads at a glance (prohibited = critical, high = high,
// limited = medium, everything benign/out-of-scope = neutral slate).
const RISK_CLASS_RGB = Object.freeze({
  prohibited: { fill: [153, 27, 27], text: [255, 255, 255] },
  high: { fill: [254, 202, 202], text: [185, 28, 28] },
  limited: { fill: [253, 230, 138], text: [180, 83, 9] },
  manufacturerOnly: { fill: [219, 234, 254], text: [3, 105, 161] },
  gpaiModelSystemicRisk: { fill: [219, 234, 254], text: [3, 105, 161] },
  gpaiModel: { fill: [219, 234, 254], text: [3, 105, 161] },
  minimal: { fill: [220, 252, 231], text: [22, 101, 52] },
  authorisedRepresentative: { fill: [219, 234, 254], text: [3, 105, 161] },
  outOfScope: { fill: [226, 232, 240], text: [51, 65, 85] },
  excluded: { fill: [226, 232, 240], text: [51, 65, 85] },
});

/** Resolve the terminal-box colour for an EU AI Act risk class. */
export function flowchartRiskClassColor(riskClass) {
  return RISK_CLASS_RGB[riskClass] || RISK_CLASS_RGB.outOfScope;
}

/** Greedy word-wrap into at most a few lines of roughly maxChars characters. */
function wrapText(text, maxChars) {
  const words = String(text == null ? '' : text)
    .split(/\s+/)
    .filter(Boolean);
  const lines = [];
  let line = '';
  for (const word of words) {
    if (!line) {
      line = word;
      continue;
    }
    if ((line + ' ' + word).length <= maxChars) line += ' ' + word;
    else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}

const FC_WIDTH = 600;
const FC_BOX_W = FC_WIDTH - PAD * 2;
const FC_TEXT_X = 46;
const FC_MAX_CHARS = 74;
const FC_LINE_H = 16;
const FC_GAP = 26; // arrow gap between boxes
const FC_PAD_Y = 12;

function flowStepHeight(step) {
  const qLines = wrapText(step.question, FC_MAX_CHARS).length;
  const aLines = step.answer ? wrapText(step.answer, FC_MAX_CHARS).length : 0;
  return FC_PAD_Y * 2 + qLines * FC_LINE_H + (aLines ? aLines * FC_LINE_H + 4 : 0);
}

function drawFlowStep(step, x, y, w) {
  const parts = [];
  const h = flowStepHeight(step);
  parts.push(
    `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="rgb(248,250,252)" stroke="${rgb([226, 232, 240])}" stroke-width="1"/>`,
  );
  // Number badge
  const badgeCx = x + 22;
  const badgeCy = y + 20;
  parts.push(`<circle cx="${badgeCx}" cy="${badgeCy}" r="12" fill="${rgb(ACCENT_RGB)}"/>`);
  parts.push(
    svgText(badgeCx, badgeCy + 4, String(step.num || ''), {
      size: 11,
      color: [255, 255, 255],
      anchor: 'middle',
      bold: true,
    }),
  );
  // Question (bold) wrapped
  let ty = y + FC_PAD_Y + 11;
  wrapText(step.question, FC_MAX_CHARS).forEach((line) => {
    parts.push(svgText(x + FC_TEXT_X, ty, line, { size: 12, color: INK_RGB, bold: true }));
    ty += FC_LINE_H;
  });
  // Answer (accent) wrapped
  if (step.answer) {
    ty += 4;
    wrapText(step.answer, FC_MAX_CHARS).forEach((line) => {
      parts.push(svgText(x + FC_TEXT_X, ty, line, { size: 11, color: ACCENT_RGB }));
      ty += FC_LINE_H;
    });
  }
  return { svg: parts.join(''), height: h };
}

function drawArrow(x, y) {
  // Short vertical connector with an arrow head, centred at x, starting at y.
  return (
    `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + FC_GAP - 8}" stroke="${rgb(MUTED_RGB)}" stroke-width="1.5"/>` +
    `<path d="M ${x - 4} ${y + FC_GAP - 10} L ${x} ${y + FC_GAP - 3} L ${x + 4} ${y + FC_GAP - 10} Z" fill="${rgb(MUTED_RGB)}"/>`
  );
}

/**
 * Serialize the answered EU AI Act decision path into a standalone SVG.
 *
 * @param {object} args
 * @param {string} args.title
 * @param {Array}  args.steps   [{ num, question, answer }]
 * @param {object} args.result  { label, fill:[r,g,b], text:[r,g,b] }
 * @param {string} [args.emptyNote] Shown when there are no answered steps.
 * @returns {string} SVG markup
 */
export function classificationFlowchartSvg({
  title = '',
  steps = [],
  result = null,
  emptyNote = '',
  locale,
} = {}) {
  svgLang = locale === 'en' || locale === 'de' ? locale : null;
  // Whole texts through the export rules before they are wrapped, so a dash
  // or a range is never split across two lines.
  steps = steps.map((step) => ({
    ...step,
    question: exportText(step.question, svgLang || undefined),
    answer: step.answer ? exportText(step.answer, svgLang || undefined) : step.answer,
  }));
  const x = PAD;
  const cx = x + FC_BOX_W / 2;
  const parts = [];
  const body = [];

  let y = PAD + TITLE_H;
  if (!steps.length) {
    const noteH = 48;
    body.push(
      `<rect x="${x}" y="${y}" width="${FC_BOX_W}" height="${noteH}" rx="8" fill="rgb(248,250,252)" stroke="${rgb([226, 232, 240])}" stroke-width="1"/>`,
    );
    body.push(
      svgText(cx, y + 28, emptyNote || 'No classification yet', {
        size: 12,
        color: MUTED_RGB,
        anchor: 'middle',
      }),
    );
    y += noteH;
  } else {
    steps.forEach((step, idx) => {
      const drawn = drawFlowStep(step, x, y, FC_BOX_W);
      body.push(drawn.svg);
      y += drawn.height;
      if (idx < steps.length - 1 || result) {
        body.push(drawArrow(cx, y));
        y += FC_GAP;
      }
    });
  }

  if (result) {
    const rh = 44;
    body.push(
      `<rect x="${x}" y="${y}" width="${FC_BOX_W}" height="${rh}" rx="8" fill="${rgb(result.fill)}"/>`,
    );
    body.push(
      svgText(cx, y + 27, result.label, {
        size: 13,
        color: result.text,
        anchor: 'middle',
        bold: true,
      }),
    );
    y += rh;
  }

  const height = y + PAD;
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FC_WIDTH} ${height}" width="${FC_WIDTH}" height="${height}" role="img">`,
  );
  parts.push(`<rect x="0" y="0" width="${FC_WIDTH}" height="${height}" fill="rgb(255,255,255)"/>`);
  if (title) parts.push(svgText(PAD, PAD + 12, title, { size: 16, color: INK_RGB, bold: true }));
  parts.push(body.join(''));
  parts.push('</svg>');
  return parts.join('\n');
}

/**
 * Convenience: build the classification flowchart SVG from extracted path steps
 * and the resolved risk class. Pure given its inputs.
 *
 * @param {object} args
 * @param {Array} args.steps           [{ num, question, answer }]
 * @param {string} args.riskClass      EU AI Act risk-class id
 * @param {string} args.riskClassLabel Localized risk-class label
 * @param {string} args.title
 * @param {string} [args.resultPrefix] e.g. "Result: "
 * @param {string} [args.emptyNote]
 * @returns {string} SVG markup
 */
export function buildClassificationFlowchartSvg({
  steps = [],
  riskClass = '',
  riskClassLabel = '',
  title = '',
  resultPrefix = '',
  emptyNote = '',
  locale,
} = {}) {
  const color = flowchartRiskClassColor(riskClass);
  const result = riskClassLabel
    ? { label: `${resultPrefix}${riskClassLabel}`, fill: color.fill, text: color.text }
    : null;
  return classificationFlowchartSvg({ title, steps, result, emptyNote, locale });
}
