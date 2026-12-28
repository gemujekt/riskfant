// Picture of a threat chain for reports and slides: the three columns of the view as a standalone SVG in
// the light design. Cards of one row share their height, so every line leaves and reaches a card on its
// middle and runs only sideways and downwards. Pure: gets the finished texts, no store, no DOM.
import {
  FS,
  PILL_H,
  TOKENS as K,
  W,
  pill,
  rect,
  setSvgLanguage,
  svgText,
  svgDocument,
  text,
  textWidth,
  wrapRuns,
} from '../../lib/svg-export.js';
import { weight } from '../../../oversight/chains.js';

const STYLE = { 1: 'weak', 2: 'medium', 3: 'strong' };
/** Styles of lines, the one drawn above the others last. */
export const LINE_STYLES = Object.values(STYLE);

/**
 * Styles of the lines of a column by row, for the shared vertical line between it and the selected
 * threat; a line that several relations share has the style of the strongest:
 *   own      the relation of this row
 *   through  this row and the rows below (line that reaches this row)
 *   below    the rows below, null when it is the last one (line that goes on)
 */
export function wireRows(rows) {
  const strongest = (from) => STYLE[Math.max(...rows.slice(from).map(weight))];
  return rows.map((x, i) => ({
    own: STYLE[weight(x)],
    through: strongest(i),
    below: i === rows.length - 1 ? null : strongest(i + 1),
  }));
}

/** Scale of the PNG: double size, smaller only where a browser could not draw the picture. */
export const MAX_SIDE = 16384;
export const pngScale = (width, height) => Math.min(2, MAX_SIDE / width, MAX_SIDE / height);

const OUTER = 28;
const COL_W = 380;
const GUTTER = 56;
const PAD = 16;
const ROW_GAP = 12;
const RADIUS = 14;
const line = (size) => Math.round(size * 1.45);
const PILLS = {
  low: { bg: K.rLowBg, color: K.rLow, line: K.rLowLine },
  medium: { bg: K.rMedBg, color: K.rMed, line: K.rMedLine },
  high: { bg: K.rHighBg, color: K.rHigh, line: K.rHighLine },
  critical: { bg: K.rKritBg, color: K.rKrit, line: K.rKritBg },
  neutral: { bg: K.sunken, color: K.muted, line: K.sunken },
};

// Lines of a text; a word wider than the card is divided, everything else breaks between words.
function wrap(value, width, size, weight) {
  const words = svgText(value)
    .split(/\s+/)
    .flatMap((word) => {
      const parts = [''];
      for (const ch of word) {
        if (textWidth(parts.at(-1) + ch, size, weight) > width) parts.push('');
        parts[parts.length - 1] += ch;
      }
      return parts;
    });
  return wrapRuns(words, width, size, weight);
}

function measure(card) {
  const width = COL_W - PAD * 2;
  const title = wrap(card.title, width, FS.base, W.title);
  const body = wrap(card.text, width, FS.s);
  const height =
    PAD * 2 +
    PILL_H +
    8 +
    title.length * line(FS.base) +
    (body.length ? 6 + body.length * line(FS.s) : 0);
  return { ...card, title, body, height };
}

function drawCard(card, x, y, height, selected) {
  const out = [
    rect(x + 0.5, y + 0.5, COL_W - 1, height - 1, {
      fill: selected ? '#fdf0e9' : card.out ? '#f8f6f3' : K.surface, // --accent-soft, --surface-2
      stroke: selected ? K.accent : K.line,
      strokeWidth: selected ? 2 : 1,
      dash: card.out && !selected ? '3 3' : '',
      rx: RADIUS,
    }),
  ];
  const left = x + PAD;
  let at = y + (height - card.height) / 2 + PAD;
  const badge = pill(left, at, card.pill.text, PILLS[card.pill.cls] || PILLS.neutral);
  out.push(badge.svg);
  if (card.strengthText)
    out.push(
      text(left + badge.w + 10, at + PILL_H / 2 + 4.2, card.strengthText, {
        size: FS.xs,
        color: K.muted,
      }),
    );
  at += PILL_H + 8;
  const lines = (list, size, options) => {
    for (const value of list) {
      out.push(text(left, at + size, value, { size, ...options }));
      at += line(size);
    }
  };
  lines(card.title, FS.base, { weight: W.title });
  at += 6;
  lines(card.body, FS.s, { color: K.muted });
  return out.join('');
}

const n = (value) => Math.round(value * 100) / 100;
const LINES = {
  weak: `stroke="${K.faint}" stroke-width="1.5" stroke-dasharray="4 4"`,
  medium: `stroke="${K.faint}" stroke-width="1.5" stroke-linecap="square"`,
  strong: `stroke="${K.accent}" stroke-width="2" stroke-linecap="square"`,
};
const path = (d, style) => ({ style, svg: `<path d="${d}" fill="none" ${LINES[style]}/>` });
const tip = (x, y, style) =>
  `<polygon points="${n(x)},${n(y)} ${n(x - 9)},${n(y - 5)} ${n(x - 9)},${n(y + 5)}" fill="${style === 'strong' ? K.accent : K.faint}"/>`;

/**
 * view: { title, subtitle, heads: [before, selected, after], center, before, after,
 *         empty: [before, after], note }
 * card: { pill: { cls, text }, title, text, strength, strengthText, out: threat that is not relevant }
 */
export function chainSvg(view, { locale } = {}) {
  setSvgLanguage(locale);
  const width = OUTER * 2 + COL_W * 3 + GUTTER * 2;
  const [beforeX, centerX, afterX] = [0, 1, 2].map((i) => OUTER + i * (COL_W + GUTTER));
  const center = measure(view.center);
  const before = view.before.map(measure);
  const after = view.after.map(measure);

  const head = [];
  let y = OUTER;
  const para = (value, size, options = {}) => {
    for (const row of wrap(value, width - OUTER * 2, size, options.weight)) {
      head.push(text(OUTER, y + size, row, { size, ...options }));
      y += line(size);
    }
  };
  para(view.title, FS.l, { weight: W.heading });
  para(view.subtitle, FS.s, { color: K.muted });
  para(view.note, FS.s, { color: K.muted });
  y += 14;
  view.heads.forEach((value, i) =>
    head.push(
      text([beforeX, centerX, afterX][i], y + FS.s, value, {
        size: FS.s,
        color: K.muted,
        weight: W.title,
      }),
    ),
  );
  y += line(FS.s) + 8;

  const rows = [];
  for (let i = 0; i < Math.max(1, before.length, after.length); i += 1) {
    const height = Math.max(
      ...[before[i], after[i], i ? null : center].filter(Boolean).map((x) => x.height),
    );
    rows.push({ y, height, middle: y + height / 2 });
    y += height + ROW_GAP;
  }
  const start = rows[0].middle;
  const wires = [];
  const tips = [];
  const trunk = (x, list, i) => {
    if (i) wires.push(path(`M${n(x)} ${n(rows[i - 1].middle)}V${n(rows[i].middle)}`, list[i].through));
  };

  const into = wireRows(before);
  into.forEach((wire, i) => {
    const from = beforeX + COL_W;
    const mid = from + GUTTER / 2;
    wires.push(path(`M${n(from)} ${n(rows[i].middle)}H${n(mid)}`, wire.own));
    trunk(mid, into, i);
    if (!i) {
      wires.push(path(`M${n(mid)} ${n(start)}H${n(centerX - 8)}`, wire.through));
      tips.push(tip(centerX, start, wire.through));
    }
  });
  const out = wireRows(after);
  out.forEach((wire, i) => {
    const from = centerX + COL_W;
    const mid = from + GUTTER / 2;
    if (!i) wires.push(path(`M${n(from)} ${n(start)}H${n(mid)}`, wire.through));
    trunk(mid, out, i);
    wires.push(path(`M${n(mid)} ${n(rows[i].middle)}H${n(afterX - 8)}`, wire.own));
    tips.push(tip(afterX, rows[i].middle, wire.own));
  });

  const cards = [drawCard(center, centerX, rows[0].y, rows[0].height, true)];
  before.forEach((card, i) => cards.push(drawCard(card, beforeX, rows[i].y, rows[i].height)));
  after.forEach((card, i) => cards.push(drawCard(card, afterX, rows[i].y, rows[i].height)));
  [
    [before, beforeX, view.empty[0]],
    [after, afterX, view.empty[1]],
  ].forEach(([list, x, value]) => {
    if (list.length) return;
    wrap(value, COL_W - PAD * 2, FS.s).forEach((row, i) =>
      cards.push(text(x, rows[0].y + PAD + FS.s + i * line(FS.s), row, { size: FS.s, color: K.muted })),
    );
  });
  const lines = LINE_STYLES.flatMap((style) => wires.filter((x) => x.style === style)).map((x) => x.svg);
  const body = [...head, ...lines, ...tips, ...cards].join('\n');
  return svgDocument(width, y - ROW_GAP + OUTER, body, { label: view.title });
}
