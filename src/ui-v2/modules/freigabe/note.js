// Release note: one model for the view, the HTML file and the text file. It holds input of the user, so
// it is built from plain strings: the HTML writer escapes every one of them and writes no script, the
// text writer indents them, so an entry can never pass as a line of the note. Pure functions (no DOM).
import { releaseChanged, releaseStatus } from '../../../oversight/release.js';

// Characters that change the reading direction can show a text differently from what it says.
const DIRECTION = /[\u200e\u200f\u061c\u202a-\u202e\u2066-\u2069]/g;
/** User input as plain text: line breaks stay, control and direction characters go. */
export const plainText = (value) =>
  String(value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/\p{Cc}/gu, (c) => (c === '\n' ? c : ' '))
    .replace(DIRECTION, '')
    .trim();

const joined = (...parts) => parts.filter(Boolean).join(', ');

/** State of a condition in words: "6 von 6 ohne wirksamen Nachweis". `moduleText(id)`: state of a legal check. */
export function conditionState(check, { t, moduleText }) {
  if (check.ok) return t('v2.freigabe.check.met');
  if (check.detail === 'prohibited') return t('v2.freigabe.rest.prohibited');
  if (check.detail === 'duties') return t('v2.freigabe.rest.euAiAct.duties');
  if (check.id === 'euAiAct' || check.id === 'gdpr')
    return (
      moduleText?.(check.id) ||
      t(check.detail ? `v2.freigabe.rest.${check.id}.${check.detail}` : 'v2.freigabe.check.open')
    );
  return t(`v2.freigabe.rest.${check.id}`, { n: check.open, total: check.total });
}

/**
 * The note of the recorded release, from what was kept with it (basis of the release): later entries
 * never change what it says about its day. A cell of its tables is a text or a list of { label, value }.
 * data: { block, facts, system, app, createdAt }
 * texts: { t, day(iso), moment(iso), threatName(key, recorded), levelText(score, modelId), modelName(id),
 *   measureTitle(id), catalogueText(recorded) }
 */
export function noteModel({ block, facts, system, app, createdAt }, texts) {
  const { t, day, moment, threatName, levelText, modelName, measureTitle, catalogueText } = texts;
  const r = block.release;
  const { basis } = r;
  const status = releaseStatus(block, facts);
  const row = (label, value) => ({ label, value: plainText(value) });
  const decisionText = ({ decision, status: s }) =>
    t(`v2.freigabe.state.${s}`, { date: decision ? day(decision.validUntil) : '' });
  // Reason, measure and conditions stay apart, so an entry can not pass as one of the others.
  const detail = (d) =>
    [
      { label: '', value: plainText(d?.reason) },
      {
        label: t('v2.freigabe.field.measure'),
        value: d?.measureId ? plainText(measureTitle(d.measureId) || d.measureId) : '',
      },
      { label: t('v2.freigabe.field.conditions'), value: plainText(d?.conditions) },
    ].filter((x) => x.value);
  return {
    title: t('v2.freigabe.note.title'),
    system: plainText(system),
    notices: [
      releaseChanged(block, facts) ? t('v2.freigabe.note.changed') : '',
      status !== 'due'
        ? ''
        : r.nextReview <= facts.today
          ? t('v2.freigabe.note.due', { date: day(r.nextReview) })
          : t('v2.freigabe.note.lapsed'),
    ].filter(Boolean),
    rows: [
      row(t('v2.freigabe.note.decision'), t(`v2.freigabe.release.${r.type}`)),
      row(t('v2.freigabe.field.decidedBy'), joined(r.decidedBy, r.role)),
      row(t('v2.freigabe.note.decidedAt'), day(r.decidedAt)),
      // A version can be worked on further, so the time of the decision names the state it was made for.
      row(
        t('v2.freigabe.note.version'),
        r.version && t('v2.freigabe.note.versionAt', { version: r.version, at: moment(r.decidedAt) }),
      ),
      r.nextReview ? row(t('v2.freigabe.field.nextReview'), day(r.nextReview)) : null,
      r.conditions
        ? row(
            t(r.type === 'refused' ? 'v2.freigabe.field.reason' : 'v2.freigabe.field.conditions'),
            r.conditions,
          )
        : null,
      row(t('v2.freigabe.note.model'), modelName(basis.modelId)),
      row(t('v2.freigabe.note.catalogue'), basis.catalogue && catalogueText(basis.catalogue)),
    ].filter((x) => x?.value),
    sections: [
      {
        title: t('v2.freigabe.note.decisions'),
        empty: t('v2.freigabe.note.noDecisions'),
        columns: ['threat', 'residual', 'decision', 'decidedBy', 'reason'].map((c) =>
          t(`v2.freigabe.note.col.${c}`),
        ),
        rows: basis.decisions.map((x) => [
          plainText(`#${x.key} ${threatName(x.key, x.name)}`),
          plainText(levelText(x.score, basis.modelId)),
          decisionText(x),
          plainText(joined(x.decision?.decidedBy, x.decision?.role)),
          detail(x.decision),
        ]),
      },
      {
        title: t('v2.freigabe.checks.title'),
        columns: ['condition', 'state'].map((c) => t(`v2.freigabe.note.col.${c}`)),
        rows: basis.checks.map((c) => [
          t(`v2.freigabe.check.${c.id}`),
          plainText(conditionState(c, { t })),
        ]),
      },
    ],
    footer: [
      t('v2.freigabe.note.noSignature'),
      t('v2.shell.common.orientationNotice'),
      t('v2.freigabe.note.created', { date: day(createdAt), app }),
    ],
  };
}

// ── HTML file ───────────────────────────────────────────────────────────────
const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);
const cell = (tag, value) => `<${tag}>${escape(value)}</${tag}>`;
const tableCell = (value) =>
  Array.isArray(value)
    ? `<td>${value
        .map((x) => `<p>${x.label ? `<b>${escape(x.label)}:</b> ` : ''}${escape(x.value)}</p>`)
        .join('')}</td>`
    : cell('td', value);
const CSS = [
  'body{font:15px/1.5 -apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;color:#263244;background:#fff;max-width:1040px;margin:40px auto;padding:0 24px}',
  'h1{font-size:26px;line-height:1.25;margin:0 0 4px}h2{font-size:18px;margin:32px 0 8px}p{margin:0 0 8px}',
  'table{width:100%;border-collapse:collapse;table-layout:fixed}',
  'th,td{text-align:left;vertical-align:top;padding:8px 16px 8px 0;border-bottom:1px solid #dce2e9;overflow-wrap:break-word;white-space:pre-line}td p:last-child{margin:0}',
  'th{font-weight:600;color:#586578}.facts th{width:220px;font-weight:500}.decisions th:nth-child(1){width:24%}.decisions th:nth-child(2){width:11%}.decisions th:nth-child(3){width:17%}.decisions th:nth-child(4){width:20%}',
  '.notice{border:1px solid #f1d79c;background:#fdf3dc;color:#8a4b00;border-radius:12px;padding:12px 16px;margin:16px 0}',
  'footer{margin-top:32px;color:#586578}',
  '@media print{body{margin:0;max-width:none;padding:0}tr{break-inside:avoid}h2{break-after:avoid}}',
].join('\n');

/** The note as a file of its own: no script, nothing loaded, every entry escaped. */
export function noteHtml(note, lang) {
  const table = (s, i) =>
    s.rows.length
      ? `<table class="${i ? 'checks' : 'decisions'}"><thead><tr>${s.columns
          .map((c) => `<th scope="col">${escape(c)}</th>`)
          .join('')}</tr></thead><tbody>${s.rows
          .map((r) => `<tr>${r.map(tableCell).join('')}</tr>`)
          .join('\n')}</tbody></table>`
      : cell('p', s.empty);
  return `<!DOCTYPE html>
<html lang="${lang === 'en' ? 'en' : 'de'}">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(joined(note.title, note.system))}</title>
<style>${CSS}</style>
</head>
<body>
<h1>${escape(note.title)}</h1>
${cell('p', note.system)}
${note.notices.map((n) => `<p class="notice">${escape(n)}</p>`).join('\n')}
<table class="facts"><tbody>${note.rows
    .map((r) => `<tr><th scope="row">${escape(r.label)}</th>${cell('td', r.value)}</tr>`)
    .join('\n')}</tbody></table>
${note.sections.map((s, i) => `${cell('h2', s.title)}\n${table(s, i)}`).join('\n')}
<footer>${note.footer.map((f) => cell('p', f)).join('')}</footer>
</body>
</html>
`;
}

// ── Text file ───────────────────────────────────────────────────────────────
/** "Label: value"; further lines of a value are indented below it. */
const line = (indent, label, value) =>
  `${indent}${label}: ${String(value).split('\n').join(`\n${indent}    `)}`;

export function noteText(note) {
  const flat = (value) => value.replace(/\s*\n\s*/g, ' ');
  const out = [note.title, '='.repeat(note.title.length), '', flat(note.system)];
  for (const n of note.notices) out.push('', n);
  out.push('', ...note.rows.map((r) => line('', r.label, r.value)));
  for (const s of note.sections) {
    out.push('', s.title, '-'.repeat(s.title.length));
    if (!s.rows.length) out.push('', s.empty);
    for (const [head, ...rest] of s.rows) {
      if (s.columns.length === 2) out.push(line('', head, rest[0]));
      else
        out.push(
          '',
          flat(head),
          ...rest.flatMap((v, i) =>
            (Array.isArray(v) ? v : [{ value: v }])
              .filter((x) => x.value)
              .map((x) => line('  ', x.label || s.columns[i + 1], x.value)),
          ),
        );
    }
  }
  out.push('', ...note.footer);
  // No-break spaces only serve the line breaks of a page.
  return `${out.join('\n')}\n`.replace(/\u00a0/g, ' ');
}
