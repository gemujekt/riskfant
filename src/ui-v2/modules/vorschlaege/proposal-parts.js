// Parts of a proposal that the detail of a threat and the review of the collective adoption both
// show: the label of the threat, the assessment as it stands and the body of a proposal.
//
// Texts of a proposal file are untrusted: they only ever reach the page as text nodes, never as
// markup, an attribute that is interpreted, or an address. They are also shown exactly as the file has
// them (fileText): the text rules of the interface (date formats, separators, dashes, spelling) are
// for texts of the application. A person has to read the same justification and the same evidence
// location that the file holds and that adopting writes.
import { h, icon } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import * as M from '../risiko/model.js';
import { valueSnapshot } from './doc.js';
import { evidenceKind, restsOnAssumptionsOnly } from './file.js';

/** A text of a proposal file as a plain text node, unchanged. */
export const fileText = (value) => document.createTextNode(String(value ?? ''));

/** "#12 Name" like the threat list; the catalog id when the threat is unknown here. */
export const threatLabel = (th, fallbackId) =>
  th ? (th.number != null ? `#${th.number} ${th.name}` : th.name) : fallbackId;

const valueText = (panel) =>
  t('v2.ai.detail.values', {
    lto: Number.isInteger(panel?.likelihood) ? panel.likelihood : t('v2.ai.detail.open'),
    vf: Number.isInteger(panel?.exploitability) ? panel.exploitability : t('v2.ai.detail.open'),
  });

/** The assessment as it stands, in the words of the proposal block, for the comparison. */
export function currentSummary(entry) {
  const s = valueSnapshot(entry, M.TH);
  if (s.relevant == null) return null;
  const panel = (p) => ({ likelihood: p.lto, exploitability: p.vf });
  return h(
    'dl',
    { class: 'kv ai-kv', 'data-ai': 'current' },
    h('dt', {}, t('v2.ai.detail.current')),
    h('dd', {}, t(s.relevant ? 'v2.ai.detail.currentRelevant' : 'v2.ai.detail.currentNotRelevant')),
    s.relevant
      ? [
          h('dt', {}, t('v2.ai.detail.inherent')),
          h('dd', {}, valueText(panel(s.brutto))),
          h('dt', {}, t('v2.ai.detail.residual')),
          h('dd', {}, valueText(panel(s.netto))),
        ]
      : null,
  );
}

/** One evidence entry: its kind, where it is found, what it shows. Texts of the file, shown as text. */
function evidenceRow(ev) {
  const kind = evidenceKind(ev);
  const where =
    kind === 'repository'
      ? ev.lines
        ? `${ev.path}:${ev.lines}`
        : ev.path
      : kind === 'document'
        ? ev.locator
          ? `${ev.source}, ${ev.locator}`
          : ev.source
        : kind === 'person'
          ? ev.date
            ? `${ev.source}, ${ev.date}`
            : ev.source
          : '';
  return h(
    'li',
    { 'data-ai': 'evidence', 'data-kind': kind },
    h(
      'span',
      { class: `chip${kind === 'assumption' ? ' ai-assumption' : ''}` },
      t(`v2.ai.evidence.${kind}`),
    ),
    where ? h('span', { class: 'ai-path' }, fileText(where)) : null,
    h('span', { class: 'faint ai-note' }, fileText(ev.note)),
  );
}

export function proposalBody(th, p, defaultNeed) {
  const need = p.protectionNeed ?? defaultNeed;
  const mits = Object.entries(p.mitigations || {});
  return h(
    'div',
    { class: 'stack-s ai-body' },
    h(
      'p',
      { class: 'ai-verdict' },
      h('b', {}, t(p.relevant ? 'v2.ai.detail.relevant' : 'v2.ai.detail.notRelevant')),
    ),
    p.relevant
      ? h(
          'dl',
          { class: 'kv ai-kv' },
          Number.isInteger(need)
            ? [
                h('dt', {}, M.tt('threat.panel.protectionLevel', {}, 'Schutzbedarf')),
                h('dd', {}, String(need)),
              ]
            : null,
          h('dt', {}, t('v2.ai.detail.inherent')),
          h('dd', {}, valueText(p.inherent)),
          h('dt', {}, t('v2.ai.detail.residual')),
          h('dd', {}, valueText(p.residual)),
        )
      : null,
    h('h5', {}, t('v2.ai.detail.justification')),
    h('p', { class: 'ai-text', 'data-ai': 'justification' }, fileText(p.justification)),
    mits.length
      ? [
          h('h5', {}, t('v2.ai.detail.mitigations')),
          h(
            'ul',
            { class: 'ai-list' },
            mits.map(([id, st]) =>
              h(
                'li',
                {},
                h('span', { class: 'grow' }, th?.mitigations.find((m) => m.id === id)?.label || id),
                h('span', { class: 'chip' }, t(`v2.ai.detail.mit.${st}`)),
              ),
            ),
          ),
        ]
      : null,
    h('h5', {}, t('v2.ai.detail.evidence')),
    h('ul', { class: 'ai-list ai-evidence' }, p.evidence.map(evidenceRow)),
    restsOnAssumptionsOnly(p)
      ? h(
          'div',
          { class: 'callout warn', 'data-ai': 'assumptions-only' },
          icon('warn', 14),
          h('span', {}, t('v2.ai.detail.assumptionsOnly')),
        )
      : null,
    h(
      'p',
      { class: 'faint' },
      `${t('v2.ai.detail.confidence')}: ${t(`v2.ai.detail.conf.${p.confidence}`)}`,
    ),
  );
}
