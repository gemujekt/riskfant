// Residual risks that need a decision: list, basis, recorded decision with history, and the form.
import { h } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { go, toast } from '../../shell/services.js';
import { writeOversight, nowContext } from '../../lib/oversight.js';
import {
  decisionList,
  isDecided,
  needsDecision,
  withdrawDecision,
} from '../../../oversight/decisions.js';
import { evidenceStatus, unsupportedReductions } from '../../../oversight/evidence.js';
import * as M from '../risiko/model.js';
import { flow } from '../risiko/ui.js';
import { chainState } from '../wirkungsketten/data.js';
import { nameOf, strengthText } from '../wirkungsketten/texts.js';
import { decisionFormView } from './decision-form.js';
import { startDecision } from './drafts.js';
import { registerMatch } from './measures.js';
import {
  button,
  callout,
  day,
  decisionPill,
  evidencePill,
  factRows,
  history,
  link,
  pill,
  riskPill,
  threatTitle,
} from './parts.js';
import { decisionForm, otherDecisions } from './rules.js';

export const threatName = (key) => {
  const th = M.threatOrMerged(key);
  return th ? th.name : '';
};

/** The tab "Residual risks". `view`: { ui, facts, block, draw, select, openTab }. */
export function risksPanel(view) {
  const { ui, facts, block } = view;
  const items = decisionList(block, facts);
  const asked = ui.asked && facts.threats.find((th) => th.key === ui.asked);
  const notListed =
    asked && !needsDecision(asked)
      ? callout('neutral', h('span', {}, t('v2.freigabe.notListed', { name: threatTitle(asked) })))
      : null;
  const other = otherList(view);
  if (!items.length) return [notListed, nothingToDecide(view), other];
  if (!items.some((x) => x.threat.key === ui.sel))
    ui.sel = (items.find((x) => !isDecided(x.status)) || items[0]).threat.key;
  const current = items.find((x) => x.threat.key === ui.sel);
  return [
    notListed,
    h(
      'div',
      { class: 'si-grid fg-grid' },
      h('div', { class: 'stack' }, riskList(items, view), other),
      detail(current, items, view),
    ),
  ];
}

function nothingToDecide({ facts, openTab }) {
  const open = facts.threats.some(
    (th) => th.relevant == null || (th.relevant && th.residual.status !== 'assessed'),
  );
  // No all-clear while ratings are missing.
  const title = !open
    ? 'v2.freigabe.none.title'
    : facts.threats.some((th) => th.relevant && th.residual.status === 'assessed')
      ? 'v2.freigabe.none.soFar'
      : 'v2.freigabe.none.unrated';
  return h(
    'div',
    { class: 'empty panel' },
    h('h2', { class: 'rk-h3' }, t(title)),
    h('p', {}, t(open ? 'v2.freigabe.none.open' : 'v2.freigabe.none.rated')),
    open
      ? button(t('v2.freigabe.none.toThreats'), () => go('risiko/bedrohungen'), { cls: 'pri' })
      : button(t('v2.freigabe.none.toRelease'), () => openTab('release'), { cls: 'pri' }),
  );
}

/** One tab stop; the arrow keys, Home and End move the selection. */
function riskList(items, { ui, facts, block, select }) {
  const keys = items.map((x) => x.threat.key);
  const onkeydown = (e) => {
    const at = keys.indexOf(ui.sel);
    const to = {
      ArrowDown: Math.min(at + 1, keys.length - 1),
      ArrowUp: Math.max(at - 1, 0),
      Home: 0,
      End: keys.length - 1,
    }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to !== at) select(keys[to], 'list');
  };
  return h(
    'div',
    { class: 'panel fg-list', role: 'listbox', 'aria-label': t('v2.freigabe.list.label'), onkeydown },
    items.map(({ threat }) =>
      h(
        'button',
        {
          class: 'mr-row',
          type: 'button',
          role: 'option',
          'aria-selected': String(threat.key === ui.sel),
          tabindex: threat.key === ui.sel ? '0' : '-1',
          'data-fk': `risk:${threat.key}`,
          onclick: () => select(threat.key, 'list'),
        },
        h('b', {}, threatTitle(threat)),
        h('span', { class: 'row' }, riskPill(threat.residual), decisionPill(block, threat, facts)),
      ),
    ),
  );
}

// ── Detail ──────────────────────────────────────────────────────────────────
function detail({ threat, status }, items, view) {
  const { draft, block } = view;
  const decision = block.decisions[threat.key];
  // Without a decision the form is open at once; an existing one is changed on request.
  if (!decision && !draft.decisions[threat.key])
    startDecision(draft, threat.key, decisionForm(null, view.facts));
  return h(
    'section',
    { class: 'panel pad stack-l fg-detail', 'aria-labelledby': 'fg-h' },
    h(
      'div',
      { class: 'stack-s' },
      h('div', { class: 'row' }, flow(threat.source)),
      h('h2', { id: 'fg-h', tabindex: '-1', class: 'route-focus' }, threatTitle(threat)),
      threat.summary ? h('p', { class: 'muted' }, threat.summary) : null,
    ),
    basis(threat, view),
    h(
      'section',
      { class: 'stack fg-part', 'aria-labelledby': 'fg-decision-h' },
      h(
        'div',
        { class: 'spread' },
        h('h3', { id: 'fg-decision-h' }, t('v2.freigabe.decision.title')),
        decision ? decisionPill(block, threat, view.facts) : null,
      ),
      draft.decisions[threat.key]
        ? [decision ? staleNote(threat, status, decision, view) : null, decisionFormView(threat, items, view)]
        : recorded(threat, status, decision, items, view),
    ),
    earlier(threat.key, view),
  );
}

/** Values of a rating in the order of the risk model: "Eintrittswahrscheinlichkeit 3, …". */
function valuesText(e, panel) {
  const model = M.model();
  const axes = [...M.EV.panelAxisKeys(model), ...M.EV.sharedAxisKeys(model)]
    .map((key) => M.EV.axisByKey(model, key))
    .filter((axis) => axis && axis.scoring !== false);
  const values = axes.map((axis) => `${M.axisLabel(axis)} ${e[panel].values[axis.key]}`).join(', ');
  return t('v2.freigabe.basis.score', { values, score: e[panel].score });
}

function basis(threat, { block, facts, ui }) {
  const e = threat.source;
  const linked = facts.measures.filter((m) => m.threatKeys.includes(threat.key));
  // Selected in the assessment without an entry in the register: nothing can prove its effect.
  const selected = threat.source.planned.filter(
    (item) => !linked.some((m) => registerMatch(e.th, item, m.source)),
  );
  const enables = chainState().chains.chain(threat.key)?.after || [];
  const more = enables.length - 2;
  const unsupported = unsupportedReductions(block, facts).some((th) => th.key === threat.key);
  return h(
    'section',
    { class: 'stack fg-part', 'aria-labelledby': 'fg-basis-h' },
    h(
      'div',
      { class: 'spread' },
      h('h3', { id: 'fg-basis-h' }, t('v2.freigabe.basis.title')),
      button(t('v2.freigabe.basis.openRating'), () => go(`risiko/bedrohungen?t=${threat.number}`), {
        cls: 's',
        fk: 'fg-rating',
      }),
    ),
    unsupported ? callout('bad', h('span', {}, t('v2.freigabe.basis.unsupported'))) : null,
    factRows([
      threat.inherent.status === 'assessed'
        ? [t('v2.freigabe.basis.inherent'), valuesText(e, 'inherent')]
        : null,
      [t('v2.freigabe.basis.residual'), valuesText(e, 'residual')],
      [
        t('v2.freigabe.basis.measures'),
        linked.length || selected.length
          ? h(
              'ul',
              { class: 'plain-list' },
              linked.map((m) =>
                h(
                  'li',
                  { class: 'stack-s' },
                  link(m.title, () => go(`massnahmen?m=${m.id}`), `fg-m-${m.id}`),
                  h('span', { class: 'row' }, evidencePill(block, m, facts)),
                ),
              ),
              selected.map((item) =>
                h(
                  'li',
                  { class: 'stack-s' },
                  h('span', {}, M.plannedDisplay(e.th, item)),
                  h('span', {}, pill('neutral', t('v2.freigabe.basis.planned'))),
                ),
              ),
            )
          : t('v2.freigabe.basis.noMeasures'),
      ],
      e.th.custom
        ? null
        : [
            t('v2.freigabe.basis.enables'),
            enables.length
              ? h(
                  'div',
                  { class: 'stack-s' },
                  enables
                    .slice(0, 2)
                    .map((r) =>
                      h(
                        'span',
                        {},
                        `${nameOf(r.threat)} `,
                        h('span', { class: 'faint' }, `(${strengthText(r.strength)})`),
                      ),
                    ),
                  link(
                    more > 0
                      ? t('v2.freigabe.basis.chainMore', { n: more })
                      : t('v2.freigabe.basis.chain'),
                    () => go(`risiko/wirkungsketten?t=${threat.number}`),
                    'fg-chain',
                  ),
                )
              : t('v2.freigabe.basis.enablesNone'),
          ],
    ]),
    threat.justification
      ? h(
          'details',
          {
            class: 'disc',
            open: ui.open.justification ? true : null,
            ontoggle: (ev) => {
              ui.open.justification = ev.target.open;
            },
          },
          h('summary', { 'data-fk': 'fg-justification' }, t('v2.freigabe.basis.justification')),
          h('div', { class: 'disc-b' }, h('p', { class: 'fg-text' }, threat.justification)),
        )
      : null,
  );
}

/** Measures of the threat whose effect is meant to be there already but is not proven. */
export const unproven = (threat, { block, facts }) =>
  facts.measures.some(
    (m) =>
      m.threatKeys.includes(threat.key) &&
      !['inactive', 'pending', 'effective'].includes(evidenceStatus(block, m, facts)),
  );

// ── Recorded decision ───────────────────────────────────────────────────────
function staleNote(threat, status, decision, { block, facts }) {
  const measure = status === 'treat' && facts.measures.find((m) => m.id === decision.measureId);
  if (measure && evidenceStatus(block, measure, facts) === 'effective')
    return callout('ok', h('span', {}, t('v2.freigabe.rateAgainNote')));
  const text =
    status === 'expired'
      ? t('v2.freigabe.expiredNote', { date: day(decision.validUntil) })
      : status === 'abandoned'
        ? t('v2.freigabe.abandonedNote')
        : status !== 'superseded'
        ? ''
        : decision.modelId && decision.modelId !== facts.modelId
          ? t('v2.freigabe.supersededModelNote')
          : t('v2.freigabe.supersededNote', { from: decision.score, to: threat.residual.score });
  return text ? callout('warn', h('span', {}, text)) : null;
}

const measureOf = (id) => {
  const m = id && M.measures().find((x) => x.id === id);
  return m
    ? h(
        'span',
        { class: 'stack-s' },
        link(M.titleOf(m), () => go(`massnahmen?m=${id}`), `fg-dm-${id}`),
        h('span', {}, pill('neutral', M.statusName(m.status))),
      )
    : t('v2.freigabe.measureGone');
};
/** Rows of a decision, the same for the current one and for earlier ones. */
const decisionRows = (d) => [
  d.type === 'treat' ? [t('v2.freigabe.field.measure'), measureOf(d.measureId)] : null,
  [
    t(d.type === 'accept' ? 'v2.freigabe.field.validUntil' : 'v2.freigabe.field.dueDate'),
    day(d.validUntil),
  ],
  [
    t(d.type === 'restrict' ? 'v2.freigabe.field.limits' : 'v2.freigabe.field.reason'),
    d.reason && h('span', { class: 'fg-text' }, d.reason),
  ],
  [
    t('v2.freigabe.field.conditions'),
    d.conditions && h('span', { class: 'fg-text' }, d.conditions),
  ],
];

function recorded(threat, status, decision, items, view) {
  const { draft, draw, facts, openTab, focusDetail } = view;
  const stale = !isDecided(status);
  const done = items.every((x) => isDecided(x.status));
  const change = () => {
    startDecision(draft, threat.key, decisionForm(decision, facts));
    draw();
    document.querySelector('.fg-choice input:checked')?.focus();
  };
  const withdraw = () => {
    const undo = writeOversight((block) => withdrawDecision(block, threat.key, nowContext()));
    toast(
      t(decision.measureId ? 'v2.freigabe.toast.withdrawnMeasure' : 'v2.freigabe.toast.withdrawn'),
      { saved: true, undo },
    );
    focusDetail();
  };
  return [
    staleNote(threat, status, decision, view),
    h('b', {}, t(`v2.freigabe.type.${decision.type}`)),
    factRows([
      [
        t('v2.freigabe.field.decidedBy'),
        [decision.decidedBy, decision.role].filter(Boolean).join(', '),
      ],
      [t('v2.freigabe.note.decidedAt'), day(decision.decidedAt)],
      ...decisionRows(decision),
    ]),
    h(
      'div',
      { class: 'row' },
      button(t(stale ? 'v2.freigabe.action.again' : 'v2.freigabe.action.change'), change, {
        cls: stale ? 'pri' : '',
        fk: 'fg-change',
      }),
      button(t('v2.freigabe.action.withdraw'), withdraw, { fk: 'fg-withdraw' }),
    ),
    done
      ? h(
          'div',
          { class: 'callout ok fg-done' },
          h('span', { class: 'grow' }, t('v2.freigabe.allDecided')),
          button(t('v2.freigabe.none.toRelease'), () => openTab('release'), {
            cls: 'pri',
            fk: 'fg-to-release',
          }),
        )
      : null,
  ];
}

// ── History ─────────────────────────────────────────────────────────────────
function earlier(key, { block, ui }) {
  const entries = block.decisionHistory
    .filter((d) => d.threatKey === key)
    .reverse()
    .map((d) => ({
      head: [
        h('b', {}, t(`v2.freigabe.type.${d.type}`)),
        pill('neutral', t(`v2.freigabe.history.${d.endedBy}`, { date: day(d.endedAt) })),
      ],
      rows: [
        [
          t('v2.freigabe.decision.title'),
          t('v2.freigabe.history.by', {
            date: day(d.decidedAt),
            name: [d.decidedBy, d.role].filter(Boolean).join(', '),
          }),
        ],
        [t('v2.freigabe.basis.residual'), t('v2.freigabe.history.score', { score: d.score })],
        ...decisionRows(d),
      ],
    }));
  return history(t('v2.freigabe.history.title'), entries, { key: 'fg-history', state: ui.open });
}

/** Decisions on risks that need none any more stay readable. */
function otherList(view) {
  const { block, facts, ui } = view;
  const entries = otherDecisions(block, facts);
  if (!entries.length) return null;
  return h(
    'details',
    {
      class: 'disc',
      open: ui.open.other ? true : null,
      ontoggle: (e) => {
        ui.open.other = e.target.open;
      },
    },
    h(
      'summary',
      { 'data-fk': 'fg-other' },
      t('v2.freigabe.other.title'),
      h('span', { class: 'count-b' }, String(entries.length)),
    ),
    h(
      'div',
      { class: 'disc-b stack' },
      h('p', { class: 'muted' }, t('v2.freigabe.other.text')),
      entries.map(({ key, decision }) =>
        h(
          'div',
          { class: 'subtle stack-s' },
          link(`#${key} ${threatName(key)}`, () => go(`risiko/bedrohungen?t=${key}`), `fg-o-${key}`),
          h('b', {}, t(`v2.freigabe.type.${decision.type}`)),
          factRows([
            [
              t('v2.freigabe.field.decidedBy'),
              [decision.decidedBy, decision.role].filter(Boolean).join(', '),
            ],
            ...decisionRows(decision),
          ]),
        ),
      ),
    ),
  );
}
