// Decision on residual risks and release of the system: page, tabs, address and focus.
// Addresses: freigabe, freigabe?t=<number>, freigabe?tab=release.
import { clear, h } from '../../lib/dom.js';
import { afterPress } from '../../lib/focus.js';
import { facts, oversight } from '../../lib/oversight.js';
import { t } from '../../lib/rkf.js';
import { store } from '../../lib/store.js';
import { decisionProgress } from '../../../oversight/decisions.js';
import { preserve, scrollWithin, unknownTarget } from '../risiko/ui.js';
import { NO_RELEASE, decisionDrafts } from './drafts.js';
import { isReleaseTyped } from './rules.js';
import { risksPanel } from './risks.js';
import { releasePanel } from './release.js';

const TABS = ['risks', 'release'];
// What is shown, kept while the assessment is open. The entries of the forms are kept apart (drafts.js).
const state = () =>
  store.ui('freigabe', () => ({
    tab: 'risks',
    sel: null, // key of the selected threat
    asked: null, // key named in the address
    open: {}, // folded parts
  }));

export function render(el, ctx) {
  const root = h('div', { class: 'page fg' });
  el.append(root);
  const ui = state();
  const draft = decisionDrafts();
  ui.tab = ctx.params.tab === 'release' ? 'release' : 'risks';
  ui.asked = ctx.params.t ? String(ctx.params.t) : null;
  if (ui.asked && !facts().threats.some((th) => th.key === ui.asked)) {
    unknownTarget(ctx, 'freigabe', 't', 'v2.freigabe.unknownThreat');
    ui.asked = null;
  }
  if (ui.asked) ui.sel = ui.asked;
  // An opened form without input does not hide the release note on the next visit.
  if (draft.again && !isReleaseTyped(draft)) Object.assign(draft, NO_RELEASE);

  // The entries belong to the assessment the view was opened for; nothing reaches another one.
  const isOpen = () => decisionDrafts() === draft;
  const focusDetail = () => focusHeading('fg-h');
  const view = { ui, draft, isOpen, draw, select, openTab, focusHeading, focusDetail };
  function draw() {
    if (!isOpen()) return;
    view.facts = facts();
    view.block = oversight();
    preserve(root, [], () => {
      clear(root);
      root.append(...page(view));
    });
  }
  /** The address follows without opening the view anew. */
  const address = (query) => {
    ctx.params = Object.fromEntries(new URLSearchParams(query));
    history.replaceState(history.state, '', `#/freigabe${query ? `?${query}` : ''}`);
  };
  function select(key, from) {
    ui.sel = key;
    ui.asked = null;
    address(`t=${key}`);
    draw();
    if (from === 'list') root.querySelector('.fg-list [aria-selected="true"]')?.focus();
    // Another risk starts at the top of its detail.
    const detail = root.querySelector('.fg-detail');
    const top = root.closest('.outlet')?.getBoundingClientRect().top ?? 0;
    if (detail && detail.getBoundingClientRect().top < top) scrollWithin(detail, { block: 'start' });
  }
  function openTab(tab, { focus = 'heading' } = {}) {
    ui.tab = tab;
    ui.asked = null;
    address(tab === 'release' ? 'tab=release' : '');
    draw();
    if (focus === 'tab') document.getElementById(`fg-tab-${tab}`)?.focus();
    else focusHeading(draft.again || !view.block.release ? 'fg-release-h' : 'fg-note-h');
  }
  function focusHeading(id) {
    draw();
    // The heading of the detail is missing when nothing is left to decide.
    const heading = document.getElementById(id) || root.querySelector('h1');
    heading.focus({ preventScroll: true });
    scrollWithin(heading.closest('.panel') || heading, { block: 'start' });
  }
  const off = store.subscribe((e) => {
    if (!root.isConnected) {
      off();
      return;
    }
    if (e.type === 'doc') afterPress(draw);
  });
  draw();
}

function page(view) {
  const { ui, facts: now, block, openTab } = view;
  const progress = decisionProgress(block, now);
  const tab = (id) =>
    h(
      'button',
      {
        type: 'button',
        role: 'tab',
        id: `fg-tab-${id}`,
        'aria-selected': String(ui.tab === id),
        'aria-controls': 'fg-panel',
        tabindex: ui.tab === id ? '0' : '-1',
        'data-fk': `fg-tab-${id}`,
        onclick: () => openTab(id, { focus: 'tab' }),
      },
      t(`v2.freigabe.tab.${id}`),
      id === 'risks' && progress.total
        ? h(
            'span',
            { class: 'count' },
            t('v2.freigabe.tab.progress', { decided: progress.decided, total: progress.total }),
          )
        : null,
    );
  return [
    h(
      'div',
      { class: 'page-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('div', { class: 'eyebrow' }, t('v2.shell.nav.group.management')),
        h('h1', { class: 'route-focus', tabindex: '-1' }, t('v2.freigabe.title')),
        h('p', {}, t('v2.freigabe.intro')),
      ),
    ),
    h(
      'div',
      {
        class: 'tabs',
        role: 'tablist',
        'aria-label': t('v2.freigabe.tabs'),
        onkeydown: (e) => {
          const at = TABS.indexOf(ui.tab);
          const to = {
            ArrowRight: (at + 1) % TABS.length,
            ArrowLeft: (at + TABS.length - 1) % TABS.length,
            Home: 0,
            End: TABS.length - 1,
          }[e.key];
          if (to === undefined) return;
          e.preventDefault();
          openTab(TABS[to], { focus: 'tab' });
        },
      },
      TABS.map(tab),
    ),
    h(
      'div',
      {
        class: 'stack-l',
        id: 'fg-panel',
        role: 'tabpanel',
        'aria-labelledby': `fg-tab-${ui.tab}`,
      },
      ui.tab === 'release' ? releasePanel(view) : risksPanel(view),
    ),
  ];
}
