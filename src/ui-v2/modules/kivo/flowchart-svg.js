// SVG export of the EU AI Act decision path in the design of the interface: one card with the
// numbered path like the view (ui.js decisionPath: grey number badge, question, "Antwort: ..."), the
// result in the tone of the risk class (display.js riskMeta: bad, high, info, ok, neutral), on the
// light page background. Input: the path steps and the risk class from the shared model.
import {
  TOKENS as K,
  FS,
  W,
  card,
  rect,
  text,
  wrapRuns,
  setSvgLanguage,
  svgDocument,
} from '../../lib/svg-export.js';

/** Result colours per tone of riskMeta() (.callout / .pill tones of the interface). */
export const RESULT_TONE = Object.freeze({
  bad: { bg: K.rKritBg, color: K.rKrit, line: K.rKritBg },
  high: { bg: K.rHighBg, color: K.rHigh, line: K.rHighLine },
  info: { bg: K.infoBg, color: K.info, line: K.infoLine },
  ok: { bg: K.okBg, color: K.ok, line: K.okLine },
  neutral: { bg: K.sunken, color: K.ink2, line: K.line },
});

const WIDTH = 720;
const OUTER = 20;
const PAD_X = 20;
const PAD_Y = 16;
const BADGE = 22;
const TEXT_X = BADGE + 12;
const STEP_GAP = 12;
const LINE = (size) => Math.round(size * 1.5);

/**
 * Pure serializer.
 * @param {object} a
 * @param {string} a.title
 * @param {Array<{num:string, question:string, answer:string}>} a.steps
 * @param {{label:string, tone:string}|null} a.result
 * @param {string} a.answerLabel  "Antwort" / "Answer"
 * @param {string} a.emptyNote
 * @param {string} a.locale
 */
export function decisionPathSvg({
  title = '',
  steps = [],
  result = null,
  answerLabel = '',
  emptyNote = '',
  locale,
} = {}) {
  setSvgLanguage(locale);
  const cardW = WIDTH - OUTER * 2;
  const innerW = cardW - PAD_X * 2;
  const textW = innerW - TEXT_X;
  const titleLines = wrapRuns([title], innerW, FS.l, W.heading);
  const laid = steps.map((s) => ({
    s,
    q: wrapRuns([s.question], textW, FS.base, W.label),
    a: s.answer
      ? wrapRuns([`${answerLabel ? `${answerLabel}: ` : ''}${s.answer}`], textW, FS.s)
      : [],
  }));
  const stepH = (l) => Math.max(BADGE, l.q.length * LINE(FS.base) + l.a.length * LINE(FS.s));
  const resultLines = result ? wrapRuns([result.label], innerW - 28, FS.base, W.title) : [];
  const resultH = result ? resultLines.length * LINE(FS.base) + 20 : 0;
  const listH = laid.length
    ? laid.reduce((sum, l) => sum + stepH(l), 0) + (laid.length - 1) * (STEP_GAP * 2 + 1)
    : LINE(FS.base);
  const cardH =
    PAD_Y + titleLines.length * LINE(FS.l) + 12 + listH + (result ? 16 + resultH : 0) + PAD_Y;
  const out = [card(OUTER, OUTER, cardW, cardH)];
  const x = OUTER + PAD_X;
  let y = OUTER + PAD_Y;
  titleLines.forEach((l) => {
    out.push(text(x, y + FS.l * 1.02, l, { size: FS.l, weight: W.heading }));
    y += LINE(FS.l);
  });
  y += 12;
  if (!laid.length) {
    out.push(text(x, y + FS.base * 1.05, emptyNote, { size: FS.base, color: K.muted }));
    y += LINE(FS.base);
  }
  laid.forEach((l, i) => {
    if (i) {
      y += STEP_GAP;
      out.push(rect(x + TEXT_X, y, innerW - TEXT_X, 1, { fill: K.lineSoft }));
      y += 1 + STEP_GAP;
    }
    out.push(
      `<circle cx="${x + BADGE / 2}" cy="${y + BADGE / 2}" r="${BADGE / 2}" fill="${K.sunken}"/>`,
    );
    out.push(
      text(x + BADGE / 2, y + BADGE / 2 + 4, l.s.num, {
        size: 11,
        weight: W.heading,
        anchor: 'middle',
      }),
    );
    let ty = y;
    l.q.forEach((line) => {
      out.push(text(x + TEXT_X, ty + FS.base * 1.05, line, { size: FS.base, weight: W.label }));
      ty += LINE(FS.base);
    });
    l.a.forEach((line) => {
      out.push(text(x + TEXT_X, ty + FS.s * 1.05, line, { size: FS.s, color: K.ink2 }));
      ty += LINE(FS.s);
    });
    y += stepH(l);
  });
  if (result) {
    y += 16;
    const tone = RESULT_TONE[result.tone] || RESULT_TONE.neutral;
    out.push(
      rect(x + 0.5, y + 0.5, innerW - 1, resultH - 1, { fill: tone.bg, stroke: tone.line, rx: 10 }),
    );
    let ry = y + 10;
    resultLines.forEach((line) => {
      out.push(
        text(x + 14, ry + FS.base * 1.05, line, {
          size: FS.base,
          color: tone.color,
          weight: W.title,
        }),
      );
      ry += LINE(FS.base);
    });
  }
  return svgDocument(WIDTH, cardH + OUTER * 2, out.join(''), { label: title });
}
