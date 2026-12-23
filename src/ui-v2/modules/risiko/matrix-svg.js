// SVG export of the risk matrices in the design of the interface (Auswertung, .rk-maps): two
// equally wide cards (inherent and residual risk), each with title, formula line, axis caption, the
// grid with count and risk value per cell, legend pills with ranges and the sentence what a cell shows.
// Content comes from the same model functions as the view (matrix.js: matrixAxes, matrixCells,
// cellTexts, legendEntries, cellNote; model.js: summary, formulaLong, texts); there is no second
// calculation. The serializer below is pure and gets the finished view data.
import * as M from './model.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import { matrixAxes, matrixCells, cellTexts, legendEntries, cellNote } from './matrix.js';
import {
  matrixExcludedCount,
  matrixExcludedNoteText,
} from '../../../services/threat-assessment-status.js';
import {
  TOKENS as K,
  FS,
  W,
  card,
  rect,
  text,
  pill,
  pillWidth,
  PILL_H,
  wrapRuns,
  textWidth,
  setSvgLanguage,
  svgDocument,
} from '../../lib/svg-export.js';

/** Cell colours of the view (.mx-cell.filled.b-*, empty cells var(--sunken)). */
const CELL = {
  low: { fill: K.rLowLine, ink: K.rLow },
  medium: { fill: K.rMedLine, ink: K.rMed },
  high: { fill: K.rHighLine, ink: K.rHigh },
  critical: { fill: K.rKritBg, ink: K.rKrit },
  neutral: { fill: K.sunken, ink: K.ink },
};
/** Solid colour of `ink` at opacity `a` over `bg` (both #rrggbb). */
function mix(ink, bg, a) {
  const c = (h, i) => parseInt(h.slice(1 + i * 2, 3 + i * 2), 16);
  const v = [0, 1, 2].map((i) => Math.round(c(ink, i) * a + c(bg, i) * (1 - a)));
  return `#${v.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}
/** Pill colours of the view (.pill.low ...). */
const PILL = {
  low: { bg: K.rLowBg, color: K.rLow, line: K.rLowLine },
  medium: { bg: K.rMedBg, color: K.rMed, line: K.rMedLine },
  high: { bg: K.rHighBg, color: K.rHigh, line: K.rHighLine },
  critical: { bg: K.rKritBg, color: K.rKrit, line: K.rKritBg },
  neutral: { bg: K.sunken, color: K.muted, line: K.sunken },
};

/** View data of both cards from the open assessment (same population as the Auswertung view). */
export function matrixExportData(model = M.model()) {
  const rel = M.summary().rel;
  const { x, y, type } = matrixAxes(model);
  const xs = x.levels.map((l) => Number(l.value));
  const ys = y.levels.map((l) => Number(l.value)).reverse();
  const legend = legendEntries(model);
  const note = cellNote(model);
  const subtitle = { lead: t('v2.risiko.aw.totalRiskFrom'), formula: M.formulaLong() };
  const caption = [
    t('v2.risiko.matrix.rows', { axis: M.axisLabel(y) }),
    t('v2.risiko.matrix.columns', { axis: M.axisLabel(x) }),
  ];
  const panel = (id, title) => {
    const cells = matrixCells(rel, id, model);
    const excl = matrixExcludedCount(
      rel.map((e) => ({ [`${id}Status`]: e[id].status })),
      id,
    );
    return {
      id,
      title,
      subtitle,
      caption,
      xLabels: xs.map(String),
      yLabels: ys.map(String),
      rows: ys.map((yv) =>
        xs.map((xv) => {
          const c = cells.get(`${xv}|${yv}`);
          const items = c?.items || [];
          const { label, range } = cellTexts(items, id, type);
          return { band: items.length ? M.bandClass(c.worst) : null, count: label, value: range };
        }),
      ),
      legend,
      note,
      excludedNote: excl ? matrixExcludedNoteText(id, excl, M.t) : '',
      emptyNote: rel.some((e) => e[id].status === 'assessed') ? '' : t('v2.risiko.aw.matrixEmpty'),
    };
  };
  return {
    label: t('v2.risiko.matrix.label'),
    panels: [
      panel('inherent', M.tt('summary.inherentMatrix', {}, 'Inhärentes-Risiko-Matrix')),
      panel('residual', M.tt('summary.residualMatrix', {}, 'Restrisiko-Matrix')),
    ],
  };
}

// Layout of the view at a wide window: .rk-maps gap 12, .rk-map padding 12/14, gap 8, .mx gap 3,
// cells at least 44 px high, radius --r-s (8).
const OUTER = 20;
const CARD_W = 560;
const GAP = 12;
const PAD_X = 14;
const PAD_Y = 14;
const BLOCK_GAP = 8;
const CELL_GAP = 3;
const CELL_H = 46;
const HEAD_H = 20;
const ROW_HEAD_W = 22;
const LINE = (size) => Math.round(size * 1.5);

function panelLayout(p, innerW) {
  const lines = {
    title: wrapRuns([p.title], innerW, FS.m, W.title),
    subtitle: wrapRuns(
      [p.subtitle.lead, { keep: true, text: p.subtitle.formula }],
      innerW,
      FS.base,
    ),
    note: wrapRuns([p.note], innerW, FS.base),
    excluded: p.excludedNote ? wrapRuns([p.excludedNote], innerW, FS.base) : [],
    empty: p.emptyNote ? wrapRuns([p.emptyNote], innerW, FS.base) : [],
  };
  // Legend pills wrap like the .row of the view (gap 6).
  const pillRows = [[]];
  let rowW = 0;
  for (const e of p.legend) {
    const w = pillWidth(e.text);
    if (rowW && rowW + 6 + w > innerW) {
      pillRows.push([]);
      rowW = 0;
    }
    pillRows[pillRows.length - 1].push(e);
    rowW += (rowW ? 6 : 0) + w;
  }
  const gridH = HEAD_H + p.rows.length * (CELL_H + CELL_GAP);
  const height =
    PAD_Y +
    lines.title.length * LINE(FS.m) +
    2 +
    lines.subtitle.length * LINE(FS.base) +
    BLOCK_GAP +
    LINE(FS.xs) +
    4 +
    gridH +
    BLOCK_GAP +
    pillRows.length * (PILL_H + 6) -
    6 +
    BLOCK_GAP +
    lines.note.length * LINE(FS.base) +
    (lines.excluded.length ? BLOCK_GAP + lines.excluded.length * LINE(FS.base) : 0) +
    (lines.empty.length ? BLOCK_GAP + lines.empty.length * LINE(FS.base) : 0) +
    PAD_Y;
  return { lines, pillRows, height };
}

function drawPanel(p, lay, x0, y0, w, h) {
  const out = [card(x0, y0, w, h)];
  const x = x0 + PAD_X;
  const innerW = w - PAD_X * 2;
  let y = y0 + PAD_Y;
  const para = (lines, size, color, weight = 400) => {
    for (const l of lines) {
      out.push(text(x, y + size * 1.05, l, { size, color, weight }));
      y += LINE(size);
    }
  };
  para(lay.lines.title, FS.m, K.ink, W.title);
  y += 2;
  para(lay.lines.subtitle, FS.base, K.faint);
  y += BLOCK_GAP;
  // Caption "Rows: ...   Columns: ..." (.mx-caption, gap 14)
  const [rows, cols] = p.caption;
  out.push(text(x, y + FS.xs * 1.05, rows, { size: FS.xs, color: K.faint }));
  out.push(
    text(x + textWidth(rows, FS.xs) + 14, y + FS.xs * 1.05, cols, { size: FS.xs, color: K.faint }),
  );
  y += LINE(FS.xs) + 4;
  // Grid: header row with the column values, row header with the row values.
  const n = p.xLabels.length || 1;
  const cellW = (innerW - ROW_HEAD_W - CELL_GAP * n) / n;
  const colX = (c) => x + ROW_HEAD_W + CELL_GAP + c * (cellW + CELL_GAP);
  p.xLabels.forEach((l, c) =>
    out.push(
      text(colX(c) + cellW / 2, y + 14, l, {
        size: FS.xs,
        color: K.muted,
        weight: W.title,
        anchor: 'middle',
      }),
    ),
  );
  y += HEAD_H + CELL_GAP;
  p.rows.forEach((row, ri) => {
    out.push(
      text(x + ROW_HEAD_W - 4, y + CELL_H / 2 + 4, p.yLabels[ri] || '', {
        size: FS.xs,
        color: K.muted,
        weight: W.title,
        anchor: 'end',
      }),
    );
    row.forEach((cell, c) => {
      const tone = CELL[cell.band] || CELL.neutral;
      const cx = colX(c);
      out.push(rect(cx, y, cellW, CELL_H, { fill: tone.fill, rx: 8 }));
      if (cell.count) {
        const mid = cx + cellW / 2;
        if (cell.value) {
          out.push(
            text(mid, y + 22, cell.count, {
              size: FS.m,
              color: tone.ink,
              weight: W.bold,
              anchor: 'middle',
            }),
          );
          // Small line of the view: 10 px at 85 % opacity (blended into a solid colour for Office
          // import), shrunk only if a long range would not fit the cell.
          const size = Math.min(10, (10 * (cellW - 8)) / textWidth(cell.value, 10));
          out.push(
            text(mid, y + 36, cell.value, {
              size: Math.round(size * 10) / 10,
              color: mix(tone.ink, tone.fill, 0.85),
              anchor: 'middle',
            }),
          );
        } else {
          out.push(
            text(mid, y + CELL_H / 2 + 5.5, cell.count, {
              size: FS.m,
              color: tone.ink,
              weight: W.bold,
              anchor: 'middle',
            }),
          );
        }
      }
    });
    y += CELL_H + CELL_GAP;
  });
  y += BLOCK_GAP - CELL_GAP;
  lay.pillRows.forEach((r) => {
    let px = x;
    r.forEach((e) => {
      const drawn = pill(px, y, e.text, PILL[e.cls] || PILL.neutral);
      out.push(drawn.svg);
      px += drawn.w + 6;
    });
    y += PILL_H + 6;
  });
  y += BLOCK_GAP - 6;
  para(lay.lines.note, FS.base, K.faint);
  if (lay.lines.excluded.length) {
    y += BLOCK_GAP;
    para(lay.lines.excluded, FS.base, K.faint);
  }
  if (lay.lines.empty.length) {
    y += BLOCK_GAP;
    para(lay.lines.empty, FS.base, K.muted);
  }
  return `<g>${out.join('')}</g>`;
}

/** Pure serializer: view data of the cards to a standalone SVG document. */
export function riskMatrixCardsSvg({ panels = [], label = '', locale } = {}) {
  setSvgLanguage(locale);
  const innerW = CARD_W - PAD_X * 2;
  const lays = panels.map((p) => panelLayout(p, innerW));
  const cardH = Math.max(0, ...lays.map((l) => l.height));
  const width = OUTER * 2 + panels.length * CARD_W + Math.max(0, panels.length - 1) * GAP;
  const height = OUTER * 2 + cardH;
  const body = panels
    .map((p, i) => drawPanel(p, lays[i], OUTER + i * (CARD_W + GAP), OUTER, CARD_W, cardH))
    .join('\n');
  return svgDocument(width, height, body, { label });
}

/** Risk matrix SVG of the open assessment in the interface language. */
export function matrixExportSvg() {
  return riskMatrixCardsSvg({ ...matrixExportData(), locale: lang() });
}
