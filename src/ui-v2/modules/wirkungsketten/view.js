// Threat chains: the view. In the middle the selected threat, on the left the threats that enable it, on
// the right the threats it enables. The address names the selected threat (?t=number).
import { h, icon, clear } from '../../lib/dom.js';
import { afterPress, captureFocus, restoreFocus } from '../../lib/focus.js';
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import * as M from '../risiko/model.js';
import { chainState, shownChain, threatOfAddress, ui } from './data.js';
import {
  cardTexts,
  emptyColumn,
  measuresText,
  nameOf,
  orderText,
  residualPill,
  strengthNote,
  text,
} from './texts.js';
import { LINE_STYLES, wireRows } from './chain-svg.js';
import { exportChain } from './export.js';

const ROUTE = 'risiko/wirkungsketten';
const FIRST_ROWS = 8;

const pillNode = (threat, options) => {
  const p = residualPill(threat, options);
  return h('span', { class: `pill ${p.cls}`, title: p.title }, p.text);
};

/** Assessment and address of the last drawn view. */
let last = {};

/** The threat in the address belongs to the assessment it was chosen in: another one starts without it. */
function dropCarriedThreat(ctx) {
  if (ctx.params.t && last.address === location.hash && last.id !== store.activeId) {
    history.replaceState(history.state, '', `#/${ROUTE}`);
    delete ctx.params.t;
  }
  last = { id: store.activeId, address: location.hash };
}

export function render(el, ctx) {
  const root = h('div', { class: 'page wk' });
  el.append(root);
  dropCarriedThreat(ctx);
  const state = chainState();
  const asked = threatOfAddress(state, ctx.params.t);
  const unknown = Boolean(ctx.params.t) && !asked;
  if (asked) ui().key = asked;
  const draw = () => {
    const at = captureFocus();
    clear(root).append(...build(ctx, draw, { unknown }).filter(Boolean));
    restoreFocus(root, at);
  };
  const off = store.subscribe((e) => {
    if (!root.isConnected) off();
    else if (e.type === 'doc') afterPress(draw);
  });
  draw();
  // The shell moves the focus to the heading once the view is drawn. After a selection it belongs to the
  // threat that is now in the middle, or stays in the selection list. A timer, not a microtask: Safari
  // runs microtasks before the shell is done.
  const { focus } = ui();
  ui().focus = null;
  if (focus) setTimeout(() => root.querySelector(`[data-fk="${focus}"]`)?.focus());
}

/** Moves a threat to the middle; the address follows, so the browser goes back step by step. */
function select(ctx, key, focus = 'wk-center') {
  const target = `${ROUTE}?t=${key}`;
  if (location.hash === `#/${target}`) {
    document.querySelector('.outlet')?.scrollTo({ top: 0 });
    document.querySelector(`.wk [data-fk="${focus}"]`)?.focus({ preventScroll: true });
    return;
  }
  // An address without a threat gets the one it shows, so going back leads to it again.
  const shown = document.querySelector('.wk-center')?.dataset.key;
  if (!ctx.params.t && shown) history.replaceState(history.state, '', `#/${ROUTE}?t=${shown}`);
  ui().focus = focus;
  ctx.go(target);
}

function build(ctx, draw, { unknown }) {
  const state = chainState();
  const view = shownChain(state);
  const shown = Boolean(view);
  return [
    header(ctx, state, view),
    unknown && shown
      ? h('div', { class: 'callout info', role: 'status' }, icon('info', 15), h('span', {}, text('unknown')))
      : null,
    shown ? chainPanel(ctx, draw, state, view) : emptyPanel(ctx, state),
    shown ? leveragePanel(ctx, draw, state, view.key) : null,
  ];
}

function header(ctx, state, view) {
  return h(
    'div',
    { class: 'page-h' },
    h(
      'div',
      { class: 'stack-s' },
      h('div', { class: 'eyebrow' }, t('v2.shell.nav.group.threatAnalysis')),
      h('h1', {}, text('title')),
      h('p', {}, text('intro')),
    ),
    h(
      'div',
      { class: 'row wk-actions' },
      h(
        'button',
        { class: 'btn', type: 'button', 'data-fk': 'wk-back', onclick: () => ctx.go('risiko/auswertung') },
        icon('chevron', 12, 'flip'),
        t('comparison.backSummary'),
      ),
      h(
        'button',
        { class: 'btn', type: 'button', 'data-fk': 'wk-next', onclick: () => ctx.go('risiko/vergleich') },
        t('v2.risiko.nav.comparison'),
        icon('chevron', 12),
      ),
      view?.linked
        ? h(
            'span',
            { class: 'row wk-export' },
            ['svg', 'png'].map((format) =>
              h(
                'button',
                {
                  class: 'btn',
                  type: 'button',
                  'data-fk': `wk-${format}`,
                  onclick: () => exportChain(format, state, view.chain),
                },
                icon('download', 14),
                text(`exp.${format}`),
              ),
            ),
          )
        : null,
    ),
  );
}

function emptyPanel(ctx, state) {
  const kind = state.hasRelations ? 'empty' : 'noRelations';
  return h(
    'div',
    { class: 'empty panel', 'data-empty': kind },
    h('h2', {}, text(kind)),
    h('p', {}, text(`${kind}Text`)),
    state.hasRelations
      ? h(
          'button',
          { class: 'btn pri', type: 'button', onclick: () => ctx.go('risiko/bedrohungen') },
          text('emptyAction'),
        )
      : null,
  );
}

// ── Chain ──────────────────────────────────────────────────────────────────
function chainPanel(ctx, draw, state, view) {
  return h(
    'section',
    { class: 'panel pad stack-l', 'aria-label': text('title') },
    toolbar(ctx, draw, state, view),
    chainGrid(ctx, draw, state, view),
    view.linked || state.chains.leverage().length
      ? h('p', { class: 'muted wk-note' }, strengthNote(state))
      : null,
    h(
      'div',
      { class: 'wk-more' },
      measuresBlock(ctx, state.threats.get(view.key)),
      furtherBlock(ctx, state, view),
    ),
  );
}

/** Shows or hides threats that are not relevant and draws the view again. */
function showAll(draw, value) {
  ui().all = value;
  draw();
}

function toolbar(ctx, draw, state, { key, chain }) {
  const s = ui();
  const hidden = chain.hidden.before + chain.hidden.after;
  const groups = { linked: [], single: [], other: [] };
  for (const threat of state.threats.values()) {
    const c = state.chains.chain(threat.key);
    if (threat.relevant === true)
      groups[c.before.length + c.after.length ? 'linked' : 'single'].push(threat);
    else if (s.all || threat.key === key) groups.other.push(threat);
  }
  const select_ = h(
    'select',
    {
      class: 'input',
      id: 'wk-select',
      'data-fk': 'wk-select',
      onchange: (e) => select(ctx, e.target.value, 'wk-select'),
    },
    Object.entries(groups).map(([id, list]) =>
      list.length
        ? h(
            'optgroup',
            { label: text(`select.${id}`) },
            list.map((threat) =>
              h('option', { value: threat.key, selected: threat.key === key }, nameOf(threat)),
            ),
          )
        : null,
    ),
  );
  // A list with the shown threat alone offers no choice.
  const choice = Object.values(groups).flat().length > 1;
  return h(
    'div',
    { class: 'wk-tools' },
    choice
      ? h('div', { class: 'field' }, h('label', { for: 'wk-select' }, text('select')), select_)
      : null,
    h(
      'label',
      { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: s.all,
        'data-fk': 'wk-all',
        onchange: (e) => showAll(draw, e.target.checked),
      }),
      h('span', {}, hidden ? text('allHidden', { n: hidden }) : text('all')),
    ),
  );
}

const countText = (n) => (n ? text('count', { n }) : text('count.none'));

// Three columns on one grid. The cards of a row share its height, so the middle of every card is the
// middle of its row and the lines need no measuring: they stay right at every width, in every language
// and on paper. Each row draws its own part of the shared vertical line.
function chainGrid(ctx, draw, state, { key, chain }) {
  const threat = state.threats.get(key);
  const column = (side) => {
    const rows = chain[side];
    const hidden = chain.hidden[side];
    if (!rows.length)
      return h(
        'div',
        { class: `wk-none stack-s wk-${side}`, 'data-none': side },
        h('p', { class: 'muted' }, emptyColumn(threat, side, chain.hidden)),
        hidden
          ? h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                onclick: () => {
                  showAll(draw, true);
                  document.querySelector(`.wk-${side} .wk-name`)?.focus();
                },
              },
              text('showHidden', { n: hidden }),
            )
          : null,
      );
    const wires = wireRows(rows);
    return h(
      'ul',
      { class: 'wk-list', role: 'list', 'aria-labelledby': `wk-h-${side}` },
      rows.map((row, i) =>
        h(
          'li',
          {},
          neighbourCard(ctx, side, cardTexts(state, row)),
          wireNode(side, wires[i], i),
        ),
      ),
    );
  };
  return h(
    'div',
    { class: 'stack-s' },
    h(
      'div',
      { class: 'wk-heads' },
      h('h2', { id: 'wk-h-before' }, text('before')),
      h('h2', { id: 'wk-h-center' }, text('selected')),
      h('h2', { id: 'wk-h-after' }, text('after')),
    ),
    h(
      'div',
      { class: 'wk-chain' },
      column('before'),
      centerCard(ctx, threat, chain),
      column('after'),
    ),
  );
}

function centerCard(ctx, threat, chain) {
  return h(
    'div',
    {
      class: 'wk-card wk-center',
      role: 'group',
      tabindex: '-1',
      'data-fk': 'wk-center',
      'data-key': threat.key,
      'aria-labelledby': 'wk-h-center wk-name',
      'aria-describedby': 'wk-sentence',
    },
    h(
      'div',
      { class: 'row' },
      pillNode(threat),
      h(
        'button',
        {
          class: 'linkbtn',
          type: 'button',
          'data-fk': 'wk-open',
          onclick: () => ctx.go(`risiko/bedrohungen?t=${threat.key}`),
        },
        text('openThreat'),
      ),
    ),
    h('b', { class: 'wk-name', id: 'wk-name' }, nameOf(threat)),
    threat.summary ? h('p', {}, threat.summary) : null,
    h(
      'p',
      { class: 'sr-only', id: 'wk-sentence' },
      text('sentence', {
        before: countText(chain.before.length),
        after: countText(chain.after.length),
      }),
    ),
  );
}

function neighbourCard(ctx, side, { threat, strength, strengthText, reason }) {
  const id = `wk-${side}-${threat.key}`;
  return h(
    'div',
    {
      class: `wk-card wk-${side}${threat.relevant === true ? '' : ' wk-out'}`,
      'data-key': threat.key,
      'data-strength': strength,
    },
    h('div', { class: 'row' }, pillNode(threat), h('span', { class: 'wk-strength' }, strengthText)),
    h(
      'button',
      {
        class: 'wk-name',
        type: 'button',
        'data-fk': id,
        'aria-describedby': id,
        onclick: () => select(ctx, threat.key),
      },
      nameOf(threat),
    ),
    h('p', { id }, reason),
  );
}

/** Lines of one row between the columns; the direction is the reading direction on both sides. */
function wireNode(side, wire, i) {
  const first = i === 0;
  const part = (cls, style) => h('i', { class: `${cls} ${style}` });
  const reaches = side === 'after' || first; // an arrow ends in this row
  const incoming = side === 'before' ? wire.own : wire.through;
  const outgoing = side === 'before' ? wire.through : wire.own;
  return h(
    'span',
    { class: `wk-wire wk-wire-${side}`, 'aria-hidden': 'true' },
    // The stronger line is drawn after, and so above, the others.
    [
      first ? null : ['up', wire.through],
      wire.below === null ? null : ['down', wire.below],
      side === 'before' || first ? ['in', incoming] : null,
      reaches ? ['out', outgoing] : null,
      reaches ? ['tip', outgoing] : null,
    ]
      .filter(Boolean)
      .sort((a, b) => LINE_STYLES.indexOf(a[1]) - LINE_STYLES.indexOf(b[1]))
      .map(([cls, style]) => part(cls, style)),
  );
}

// ── Selected threat: measures and further steps ────────────────────────────
function measuresBlock(ctx, threat) {
  const list = M.linkedForThreat(threat.number);
  return h(
    'section',
    { class: 'stack-s', 'aria-labelledby': 'wk-measures' },
    h('h2', { id: 'wk-measures' }, text('measures')),
    list.length
      ? h(
          'ul',
          { class: 'plain-list wk-rows' },
          list.map((m) =>
            h(
              'li',
              {},
              h(
                'button',
                {
                  class: 'linkbtn',
                  type: 'button',
                  onclick: () => ctx.go(`massnahmen?m=${encodeURIComponent(m.id)}`),
                },
                M.titleOf(m),
              ),
              h('span', { class: 'chip' }, M.statusName(m.status)),
            ),
          ),
        )
      : [
          h('p', { class: 'muted' }, text('measuresNone')),
          h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              onclick: () => ctx.go(`risiko/bedrohungen?t=${threat.key}`),
            },
            text('measuresPlan'),
          ),
        ],
  );
}

function furtherBlock(ctx, state, { key, chain }) {
  const rows = state.chains.reach(key).filter((x) => x.path.length);
  // Without a threat enabled directly nothing can follow.
  if (!rows.length && !chain.after.length) return null;
  return h(
    'section',
    { class: 'stack-s', 'aria-labelledby': 'wk-further' },
    h('h2', { id: 'wk-further' }, text('further')),
    rows.length
      ? h(
          'ul',
          { class: 'plain-list wk-rows' },
          rows.map((x) =>
            h(
              'li',
              {},
              h(
                'button',
                { class: 'linkbtn', type: 'button', onclick: () => select(ctx, x.key) },
                nameOf(state.threats.get(x.key)),
              ),
              h(
                'span',
                { class: 'faint' },
                text('furtherVia', { threats: x.path.map((via) => `#${via}`).join(', ') }),
              ),
            ),
          ),
        )
      : h('p', { class: 'muted' }, text('furtherNone')),
  );
}

// ── Starting points ────────────────────────────────────────────────────────
const withRelevance = (state, value) =>
  [...state.threats.values()].filter((x) => x.relevant === value);

/** Why there is no starting point, and what is still open. */
function noLeverage(ctx, state) {
  const relevant = withRelevance(state, true);
  const undecided = withRelevance(state, null).length;
  const weak = relevant.some((x) => state.chains.chain(x.key).after.length);
  const reason = !relevant.length
    ? 'emptyText'
    : `leverageNone.${weak ? 'weak' : relevant.length === 1 ? 'one' : 'none'}`;
  return [
    h(
      'p',
      { class: 'muted' },
      [text(reason), undecided ? text('undecided', { n: undecided }) : '']
        .filter(Boolean)
        .join(' '),
    ),
    undecided
      ? h(
          'button',
          {
            class: 'btn s wk-toggle',
            type: 'button',
            onclick: () => ctx.go('risiko/bedrohungen'),
          },
          text('emptyAction'),
        )
      : null,
  ];
}

function leveragePanel(ctx, draw, state, key) {
  const s = ui();
  const list = state.chains.leverage();
  const col = (id, cls) => h('th', { scope: 'col', class: cls }, text(`col.${id}`));
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'wk-leverage' },
    h(
      'div',
      { class: 'stack-s' },
      h('h2', { id: 'wk-leverage' }, text('leverage')),
      list.length
        ? [
            h('p', { class: 'muted' }, text('leverageText')),
            h(
              'p',
              { class: 'muted' },
              [orderText(list), withRelevance(state, null).length ? text('leverageUndecided') : '']
                .filter(Boolean)
                .join(' '),
            ),
          ]
        : noLeverage(ctx, state),
    ),
    list.length
      ? h(
          'div',
          { class: 'tbl-wrap' },
          h(
            'table',
            { class: 'tbl wk-table', 'aria-labelledby': 'wk-leverage' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                col('rank', 'wk-num'),
                col('threat'),
                col('residual'),
                col('direct', 'wk-num'),
                col('indirect', 'wk-num'),
                col('measures'),
              ),
            ),
            h(
              'tbody',
              {},
              list.map((x, i) => {
                const threat = state.threats.get(x.key);
                return h(
                  'tr',
                  {
                    'data-key': x.key,
                    'aria-current': x.key === key ? 'true' : null,
                    // Only folded on screen: on paper nobody can unfold the rest.
                    class: i >= FIRST_ROWS && !s.more ? 'wk-rest' : null,
                  },
                  h('td', { class: 'num wk-num' }, String(x.rank)),
                  h(
                    'td',
                    {},
                    h(
                      'button',
                      { class: 'linkbtn', type: 'button', onclick: () => select(ctx, x.key) },
                      nameOf(threat),
                    ),
                  ),
                  h('td', {}, pillNode(threat, { bare: true })),
                  h('td', { class: 'num wk-num' }, String(x.direct)),
                  h('td', { class: 'num wk-num' }, String(x.indirect)),
                  h('td', {}, measuresText(threat)),
                );
              }),
            ),
          ),
        )
      : null,
    list.length > FIRST_ROWS
      ? h(
          'button',
          {
            class: 'btn s wk-toggle',
            type: 'button',
            'data-fk': 'wk-more',
            'aria-expanded': String(s.more),
            onclick: () => {
              s.more = !s.more;
              draw();
            },
          },
          text(s.more ? 'less' : 'more'),
        )
      : null,
  );
}
