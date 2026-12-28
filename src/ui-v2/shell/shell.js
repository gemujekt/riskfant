// Application frame of the interface: top bar, navigation rail, outlet.
import { watchSideColumns } from '../lib/stick.js';
import { brandLogoNode, customBrandLabel, customBrandName } from '../lib/brand.js';
import { h, icon, fill, clear, fmtSavedAt } from '../lib/dom.js';
import { afterPress } from '../lib/focus.js';
import { installDisclosures } from '../lib/disclosure.js';
import { store } from '../lib/store.js';
import { registry } from '../lib/registry.js';
import { measureFigures } from '../modules/risiko/model.js';
import { measureHeadline } from '../modules/risiko/measure-counts.js';
import { t } from '../lib/rkf.js';
import { getBuildInfo } from '../../core/build-info.js';
import {
  toast,
  closeDialogsWithoutInput,
  dismissToasts,
  dismissUndo,
  dialog,
  popover,
  closePopover,
  confirmDialog,
  go,
  setSaveConfirmation,
} from './services.js';
import {
  openProjectMenu,
  openStatusCenter,
  openHelpHub,
  openLegalHub,
  openLanguage,
  openCommandPalette,
} from './menus.js';
import { errorLogDialog } from './flows.js';
import { errLog, installErrorCapture, logError, onErrorLogChange } from './error-log.js';
import { displayAssessmentName } from '../lib/assessment-name.js';
import { documentProjectName } from '../../portfolio/project-name.js';
import { defaultRoute } from '../modules/start/default-route.js';


const GROUPS = ['Systemakte', 'KI-Risiko-Check', 'EU-KI-VO-Check', 'DSGVO-Check', 'Steuerung'];
// Group keys are the German group names the modules register (view.nav.group); only the heading is translated.
const GROUP_LABEL = {
  Systemakte: 'v2.shell.nav.group.systemRecord',
  'KI-Risiko-Check': 'v2.shell.nav.group.threatAnalysis',
  'EU-KI-VO-Check': 'v2.shell.nav.group.euAiAct',
  'DSGVO-Check': 'v2.shell.nav.group.dsgvo',
  Steuerung: 'v2.shell.nav.group.management',
};
/** Displayed heading of a navigation group key. */
export const navGroupLabel = (g) => (GROUP_LABEL[g] ? t(GROUP_LABEL[g]) : g || '');
/** Position of a navigation group in the rail (unknown groups last). */
export const navGroupOrder = (g) => (GROUPS.includes(g) ? GROUPS.indexOf(g) : GROUPS.length);

export function createShell(root) {
  setSaveConfirmation(() => store.confirmed());
  installDisclosures();
  installErrorCapture();
  const ctx = makeCtx();
  // A click on free header space scrolls the view back to the top
  const top = h('header', {
    class: 'topbar',
    onclick: (e) => {
      if (e.target === e.currentTarget || e.target.classList?.contains('grow'))
        document.querySelector('.outlet')?.scrollTo({ top: 0, behavior: 'smooth' });
    },
  });
  const rail = h('nav', { class: 'rail', 'aria-label': 'Navigation' });
  const main = h('main', { class: 'outlet', id: 'rkf-main', tabindex: '-1' });
  watchSideColumns(main);
  const skip = h(
    'a',
    {
      class: 'skip',
      href: '#rkf-main',
      onclick: (e) => {
        e.preventDefault();
        main.focus();
      },
    },
    t('v2.shell.frame.skipToContent'),
  );
  // Larger work area: navigation and header can be hidden; the floating button brings both back.
  const restore = h(
    'button',
    {
      class: 'btn s focus-exit',
      type: 'button',
      title: t('v2.shell.layout.restoreTitle'),
      onclick: () => setLayout({ nav: true, top: true }),
    },
    icon('collapse', 13),
    t('v2.shell.layout.restore'),
  );
  fill(
    root,
    skip,
    h('div', { class: 'frame' }, rail, h('div', { class: 'content' }, top, main)),
    restore,
  );
  watchTopbar(top);
  loadLayout();
  applyLayout();
  applyStoredTheme();
  root.removeAttribute('aria-busy');

  const renderAll = () => {
    renderTop(top, ctx);
    renderRail(rail, ctx);
  };
  // Scroll positions per route: restored on browser back/forward, reset on new navigation.
  const scrollMem = new Map();
  let lastKey = null;
  let popNav = false;
  // Only real back/forward (traverse) restores; fragment changes by links count as new navigation.
  window.navigation?.addEventListener?.('navigate', (e) => {
    popNav = e.navigationType === 'traverse';
  });
  const resumeKey = () => `${store.activeId}:route`;
  const route = () => {
    if (lastKey) scrollMem.set(lastKey, main.scrollTop);
    // Resume: without a hash the last view of this assessment opens again (history.replaceState).
    if (!location.hash) {
      const r = store.kv.get(resumeKey());
      if (r) history.replaceState(null, '', '#/' + r);
    }
    let raw = location.hash.replace(/^#\/?/, '') || defaultRoute();
    // Without an open assessment only the portfolio has something to show. The address keeps the view
    // that was asked for; it appears with the next assessment.
    if (store.activeId === null) raw = 'portfolio';
    const [path, query] = raw.split('?');
    let view =
      registry.views.get(path) ||
      [...registry.views.values()].find((v) => path.startsWith(v.route + '/'));

    let fallback = false;
    if (!view) {
      view = registry.views.get('uebersicht');
      fallback = true;
    }
    // A confirmation of the previous view does not stay over the next one. A toast the
    // navigating action raised itself (within the last second) stays.
    if (lastKey && lastKey.split('?')[0] !== (fallback ? view.route : path)) dismissToasts(1000);
    // A route this build does not offer (missing module or feature, unknown path) shows the
    // overview and the address names the overview too, without a new history entry, so the address
    // never names a function the build lacks and reload or bookmark land consistently.
    if (fallback) {
      // The address named a view this build does not have; say so instead of switching silently.
      if (path && path !== view.route)
        toast(t('v2.shell.frame.unknownAddress', { path: path.slice(0, 60) }), {
          kind: 'warning',
          ms: 6000,
        });
      raw = view.route;
      if (location.hash !== '#/' + raw) history.replaceState(history.state, '', '#/' + raw);
    }
    ctx.route = view.route;
    ctx.params = fallback ? {} : Object.fromEntries(new URLSearchParams(query || ''));
    ctx.subpath = fallback ? '' : path.slice(view.route.length + 1);
    // Document title per view
    document.title = `${view.title} | ${customBrandName() || 'riskfant'}${''}`;
    closePopover();
    clear(main);
    // Each view renders into its own host. When the route changes the host leaves the document, so store
    // subscriptions of the previous view (they check el.isConnected) end instead of drawing into the outlet.
    const host = h('div', { class: 'view-host' });
    main.append(host);
    try {
      view.render(host, ctx);
    } catch (e) {
      console.error(e);
      logError(e);
      host.append(
        h('div', { class: 'callout bad' }, t('v2.shell.frame.viewError', { message: e.message })),
      );
    }
    renderRail(rail, ctx);
    renderTop(top, ctx);
    // Scroll to top on new navigation, restore on back; focus the view heading for screen readers
    main.scrollTop = popNav && scrollMem.has(raw) ? scrollMem.get(raw) : 0;
    popNav = false;
    lastKey = raw;
    store.kv.set(resumeKey(), raw);
    const h1 = main.querySelector('h1');
    if (h1) {
      h1.tabIndex = -1;
      h1.classList.add('route-focus');
      h1.focus({ preventScroll: true });
    } else main.focus({ preventScroll: true });
  };
  ctx.rerender = route;
  const drawRail = () => renderRail(rail, ctx);
  window.addEventListener('hashchange', () => {
    // A dialog belongs to the view it was opened in: going back or forward leaves both.
    if (popNav) closeDialogsWithoutInput();
    route();
  });
  let openId = store.activeId;
  store.subscribe((e) => {
    if (store.activeId !== openId) {
      openId = store.activeId;
      dismissUndo();
    }
    if (e.type === 'save') {
      renderStatusDot(top);
      return;
    }
    // Every document change can rename the assessment: the system chip follows the input at once.
    renderSysChip(top);
    if (e.type === 'dataset' || e.type === 'plan') {
      renderAll();
      route();
      return;
    }
    afterPress(drawRail);
    // The header counter follows every change like the rail entry, without re-rendering the
    // header (search field and menus keep their focus).
    refreshMeasureCounter(top);
  });
  onErrorLogChange(() => renderErrorButton(top));
  installShortcuts(ctx, main);
  renderAll();
  route();
  return ctx;
}

function makeCtx() {
  return {
    store,
    t,
    h,
    icon,
    toast,
    dialog,
    popover,
    closePopover,
    confirm: confirmDialog,
    go,
    registry,
  };
}

// ── Top bar ────────────────────────────────────────────────────────────────
// A configured brand shows its own logo and name (brands/<brand>/brand.config.js); otherwise the product mark shows.
function brandMark(productName) {
  if (!customBrandName()) { const mark = brandLogoNode(30); if (mark) return [mark]; return [h('span', { class: 'brand-name' }, productName)]; }
  const mark = brandLogoNode(26);
  const label = customBrandLabel(Boolean(mark));
  return [mark, label ? h('span', { class: 'brand-name' }, label) : null];
}
function renderTop(el, ctx) {

  const productName = 'riskfant';
  // Name, search, save status and measures belong to the open assessment.
  const open = store.activeId !== null;
  fill(
    el,
    h(
      'button',
      {
        class: 'btn ghost icon',
        type: 'button',
        'data-layout-nav': '',
        'aria-pressed': String(!layout.nav),
        title: navToggleTitle(),
        onclick: () => setLayout({ nav: !layout.nav }),
      },
      icon('sidebar'),
      h('span', { class: 'sr-only' }, navToggleLabel()),
    ),
    h('div', { class: 'brand' }, ...brandMark(productName)),
    open && h(
      'button',
      {
        class: 'syschip',
        type: 'button',
        title: sysChipTitle(),
        onclick: () => go('system'),
      },
      ...sysChipContent(),
    ),
    open && h(
      'button',
      {
        class: 'search-btn',
        type: 'button',
        'data-probe': '',
        onclick: () => openCommandPalette(ctx),
        'aria-label': t('v2.shell.search.title'),
        'aria-keyshortcuts': 'Control+K',
      },
      icon('search', 14),
      h('span', { class: 'search-label search-full' }, t('v2.shell.top.searchHint')),
      h('span', { class: 'search-label search-short' }, t('v2.shell.top.searchHintShort')),
    ),
    h('span', { class: 'grow' }),
    h('span', { class: 'error-slot' }),
    h('span', { class: 'status-slot' }),
    open && h(
          'button',
          {
            class: 'btn ghost top-measures',
            type: 'button',
            onclick: () => go('massnahmen'),
            'aria-label': measuresAria(),
            title: t('v2.shell.top.measuresRegister'),
            'aria-current': ctx.route === 'massnahmen' ? 'page' : null,
          },
          icon('checkSq'),
          h('span', { class: 'lbl-wide' }, t('v2.shell.top.measures')),
          headerCounter(),
        ),
    h(
      'button',
      {
        class: 'btn',
        type: 'button',
        'data-probe': '',
        onclick: (e) => openProjectMenu(e.currentTarget, ctx),
        'aria-haspopup': 'menu',
        'aria-label': t('v2.shell.top.project'),
        title: t('v2.shell.top.project'),
      },
      icon('folder'),
      h('span', { class: 'lbl-wide' }, t('v2.shell.top.project')),
      icon('chevDown', 12),
    ),
    h(
      'button',
      {
        class: 'btn ghost icon',
        type: 'button',
        title: t('v2.shell.top.language'),
        'data-probe': '',
        onclick: (e) => openLanguage(e.currentTarget),
      },
      icon('globe'),
      h('span', { class: 'sr-only' }, t('v2.shell.top.language')),
    ),
    h(
      'button',
      {
        class: 'btn ghost icon',
        type: 'button',
        title: t('v2.shell.top.theme'),
        'data-theme-toggle': '',
        'aria-pressed': String(
          (document.documentElement.dataset.theme ||
            (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark',
        ),
        onclick: toggleTheme,
      },
      icon('sun'),
    ),
    h(
      'button',
      {
        class: 'btn ghost icon',
        type: 'button',
        title: t('v2.shell.legal.title'),
        'data-probe': '',
        onclick: () => openLegalHub(ctx),
      },
      icon('info'),
    ),
    h(
      'button',
      {
        class: 'btn ghost icon',
        type: 'button',
        title: t('v2.shell.top.helpShortcut'),
        'data-probe': '',
        onclick: () => openHelpHub(ctx),
      },
      icon('help'),
    ),
    h(
      'button',
      {
        class: 'btn ghost icon',
        type: 'button',
        title: t('v2.shell.layout.maximizeTitle'),
        onclick: () => setLayout({ nav: false, top: false }),
      },
      icon('expand'),
      h('span', { class: 'sr-only' }, t('v2.shell.layout.maximize')),
    ),
  );
  renderStatusDot(el);
  renderErrorButton(el);
  fitTopbar(el);
}

// The header uses the width it has. The system name and the search hint are never cut
// while there is room. The header tries its forms from the widest down and keeps the first one that
// leaves both texts whole. The search hint comes before the button labels: full hint with labels,
// full hint with the labels folded (status, register, project and error button keep their icon,
// accessible name and hover text), short hint with labels, short hint folded, and only then the
// search icon alone. So the full hint shows wherever it can, in both languages. The fit runs again
// whenever the header or its content changes (error button, save status, measure counter, system
// name), not only on a resize. No fixed maximum width cuts the texts on a wide desktop. Guarded by
// the header check of a test (all widths for overflow; 1440 and 1920 px for
// the forms, also with the error button shown).
const TOPBAR_FORMS = Object.freeze([
  { search: 'full', labels: 'wide' },
  { search: 'full', labels: 'compact' },
  { search: 'short', labels: 'wide' },
  { search: 'short', labels: 'compact' },
  { search: 'icon', labels: 'compact' },
  // Last resort on narrow desktops (1024 px with an open rail): the system chip may shrink below its
  // usual minimum, so the header never pushes the page wider than the window.
  { search: 'icon', labels: 'compact', chip: 'narrow' },
]);
function fitTopbar(top) {
  const search = top.querySelector('.search-btn');
  if (!search || !top.isConnected) return;
  const name = top.querySelector('.syschip b');
  const cut = (el) => Boolean(el) && el.scrollWidth > el.clientWidth + 1;
  for (const form of TOPBAR_FORMS) {
    top.dataset.search = form.search;
    top.dataset.labels = form.labels;
    if (form.chip) top.dataset.chip = form.chip;
    else delete top.dataset.chip;
    const label = search.querySelector(`.search-${form.search}`);
    if (!cut(label) && !cut(name) && !cut(top)) return;
  }
}
const fitted = new WeakSet();
function watchTopbar(top) {
  if (fitted.has(top)) return;
  fitted.add(top);
  let queued = false;
  const refit = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      fitTopbar(top);
    });
  };
  if (typeof ResizeObserver === 'function') new ResizeObserver(refit).observe(top);
  // The slots change the width of their neighbours without resizing the header itself. The fit only
  // writes data attributes, which this observer does not watch, so it cannot loop.
  if (typeof MutationObserver === 'function')
    new MutationObserver(refit).observe(top, {
      childList: true,
      subtree: true,
      characterData: true,
    });
  // Web fonts change the text widths after the first layout.
  document.fonts?.ready?.then(() => fitTopbar(top));
}

// Name of the open assessment as the system information shows it (project first, then the system
// record for files without a project name); one source for the header chip on every render and input.
const assessmentName = (doc) => documentProjectName(doc) || t('v2.shell.common.newAssessment');
function sysChipContent() {
  const doc = store.doc;
  return [
    h('span', { class: 'muted' }, t('v2.shell.top.system')),
    h('b', {}, shortName(assessmentName(doc))),
    h('span', { class: 'chip mono' }, doc.versioning?.current || doc.docVersion || 'v1.0'),
  ];
}
// The chip may cut a long name; the hover text names it in full and follows a rename.
const sysChipTitle = () =>
  t('v2.shell.top.openSystemInfoFor', { name: displayAssessmentName(assessmentName(store.doc)) });
function renderSysChip(top) {
  const chip = top.querySelector('.syschip');
  if (!chip) return;
  fill(chip, ...sysChipContent());
  chip.title = sysChipTitle();
  fitTopbar(top);
}

// The error button appears with the first logged error and opens the log.
function renderErrorButton(top) {
  const slot = top.querySelector('.error-slot');
  if (!slot) return;
  const n = errLog.reduce((a, e) => a + (e.level === 'info' ? 0 : e.count), 0);
  fill(
    slot,
    n
      ? h(
          'button',
          {
            class: 'btn ghost err-btn',
            type: 'button',
            title: t('errLog.buttonTitle'),
            'aria-label': `${t('errLog.buttonLabel')} (${n})`,
            onclick: () => errorLogDialog(() => renderErrorButton(top)),
          },
          icon('warn', 14),
          // Folded header (fitTopbar): the count alone; the accessible name keeps label and count.
          h(
            'span',
            { class: 'lbl-wide', 'aria-hidden': 'true' },
            `${t('errLog.buttonLabel')} (${n})`,
          ),
          h('span', { class: 'lbl-compact', 'aria-hidden': 'true' }, String(n)),
        )
      : null,
  );
}

function renderStatusDot(top) {
  const slot = top.querySelector('.status-slot');
  if (!slot || store.activeId === null) return;
  const s = store.saveState;
  const label =
    s === 'saving'
      ? t('v2.shell.save.saving')
      : s === 'error'
        ? t('v2.shell.save.failed')
        : t('v2.shell.save.saved');
  const time = s === 'saving' ? '' : fmtSavedAt(store.lastSavedAt);
  // The visible label and time hide on narrow windows: the accessible name always carries both.
  const name = [label, time].filter(Boolean).join(', ');
  fill(
    slot,
    h(
      'button',
      {
        class: 'status-btn',
        type: 'button',
        'data-probe': '',
        'aria-label': name,
        title: name,
        'aria-haspopup': 'dialog',
        onclick: (e) => openStatusCenter(e.currentTarget),
      },
      h('span', {
        class: `dot ${s === 'saving' ? 'saving' : s === 'error' ? 'error' : ''}`,
        'aria-hidden': 'true',
      }),
      h('span', { class: 'lbl-wide', 'aria-hidden': 'true' }, label),
      time ? h('span', { class: 'faint', 'aria-hidden': 'true' }, time) : null,
    ),
  );
}

// Same headline as the rail entry of the register: figure, tooltip and tone come from
// measureHeadline (modules/risiko/measure-counts.js). With nothing waiting there is no counter at all,
// so a coloured "0" can never stand next to overdue effectiveness reviews.
function headerCounter() {
  const hl = measureHeadline(measureFigures());
  // Without a figure the counter keeps its place (invisible, not read out), so the header does
  // not change its form (search hint, button labels) the moment the first measure appears.
  if (hl.n == null) return h('span', { class: 'count-reserve', 'aria-hidden': 'true' }, '0');
  return h(
    'span',
    { class: `count-b${hl.tone ? ` ${hl.tone}` : ''}`, title: measuresAria(hl) },
    String(hl.n),
  );
}
function refreshMeasureCounter(top) {
  const btn = top.querySelector('.top-measures');
  if (!btn) return;
  btn.querySelector('.count-b, .count-reserve')?.remove();
  const counter = headerCounter();
  if (counter) btn.append(counter);
  btn.setAttribute('aria-label', measuresAria());
}
function measuresAria(hl = measureHeadline(measureFigures())) {
  return t('v2.shell.top.measuresAria', { status: t(hl.key, hl.vars) });
}

const shortName = (s) => displayAssessmentName(s).slice(0, 60);

// ── Rail ───────────────────────────────────────────────────────────────────
function renderRail(el, ctx) {
  const views = [...registry.views.values()].filter(
    (v) => v.nav && (store.activeId !== null || v.route === 'portfolio'),
  );
  const groups = GROUPS.map((g) => ({
    g,
    items: views
      .filter((v) => v.nav.group === g)
      .sort((a, b) => (a.nav.order || 0) - (b.nav.order || 0)),
  })).filter((x) => x.items.length);
  fill(
    el,
    h(
      'div',
      { class: 'rail-scroll' },
      groups.map(({ g, items }) =>
        h(
          'div',
          { class: 'rail-group' },
          h('div', { class: 'rail-g' }, navGroupLabel(g)),
          items.map((v) => {
            const st = safeStatus(v, ctx);
            const railIcon = safeRailIcon(v);
            return h(
              'a',
              {
                class: `rail-item${ctx.route === v.route ? ' on' : ''}`,
                href: '#/' + v.route,
                'aria-current': ctx.route === v.route ? 'page' : null,
              },
              // Views without a progress of their own (overview, exports, portfolio) carry an icon,
              // never a status circle that could not turn green.
              railIcon
                ? h(
                    'span',
                    { class: 'sti sti-icon', 'aria-hidden': 'true' },
                    icon(railIcon, 14),
                  )
                : h(
                    'span',
                    {
                      class: `sti ${st.state}`,
                      css: st.p != null ? { '--p': st.p + '%' } : {},
                      'aria-hidden': 'true',
                    },
                    st.state === 'done' ? icon('check', 11) : null,
                  ),
              h(
                'span',
                { class: 'grow' },
                h('span', { class: 'ri-l' }, v.nav.label),
                st.text ? h('span', { class: 'ri-s' }, st.text) : null,
              ),
              railIcon
                ? null
                : h(
                    'span',
                    { class: 'sr-only' },
                    st.state === 'done'
                      ? t('v2.shell.nav.state.done')
                      : st.state === 'part'
                        ? t('v2.shell.nav.state.part')
                        : st.state === 'attn'
                          ? t('v2.shell.nav.state.attn')
                          : t('v2.shell.nav.state.open'),
                  ),
            );
          }),
        ),
      ),
    ),
    h(
      'footer',
      { class: 'rail-foot', 'aria-label': t('v2.shell.footer.label') },
      h(
        'div',
        { class: 'rail-foot-l' },
        h('span', {}, 'riskfant'),
        ', ',
        h('span', {}, t('v2.shell.footer.version', { version: getBuildInfo().version })),
      ),
      h(
        'button',
        {
          class: 'linkbtn',
          type: 'button',
          'data-probe': '',
          onclick: () => openLegalHub(ctx),
        },
        t('v2.shell.footer.legal'),
      ),
    ),
  );
  // In a low window the rail scrolls: the active entry stays fully visible above the footer.
  requestAnimationFrame(() =>
    el.querySelector('.rail-item.on')?.scrollIntoView({ block: 'nearest' }),
  );
}

/** The icon of an entry may depend on its state; a failure there never stops the navigation. */
function safeRailIcon(v) {
  try {
    return v.nav.railIcon;
  } catch {
    return null;
  }
}
function safeStatus(v, ctx) {
  try {
    return v.nav.status ? v.nav.status(ctx) || { state: 'none' } : { state: 'none' };
  } catch {
    return { state: 'none' };
  }
}

// ── Layout (navigation and header visibility, remembered per browser) ──────
const LAYOUT_KEY = 'layout';
const layout = { nav: true, top: true };
const navToggleTitle = () =>
  layout.nav ? t('v2.shell.layout.hideNavShortcut') : t('v2.shell.layout.showNavShortcut');
const navToggleLabel = () =>
  layout.nav ? t('v2.shell.layout.hideNav') : t('v2.shell.layout.showNav');
function loadLayout() {
  try {
    Object.assign(layout, JSON.parse(store.kv.get(LAYOUT_KEY) || '{}'));
  } catch {
    /* keep defaults */
  }
}
function applyLayout() {
  const r = document.documentElement;
  r.classList.toggle('nav-hidden', !layout.nav);
  r.classList.toggle('top-hidden', !layout.top);
  document.querySelectorAll('[data-layout-nav]').forEach((b) => {
    b.setAttribute('aria-pressed', String(!layout.nav));
    b.title = navToggleTitle();
    const sr = b.querySelector('.sr-only');
    if (sr) sr.textContent = navToggleLabel();
  });
}
function setLayout(next) {
  Object.assign(layout, next);
  store.kv.set(LAYOUT_KEY, JSON.stringify(layout));
  applyLayout();
  toastLayout();
}
let layoutToastAt = 0;
function toastLayout() {
  if (Date.now() - layoutToastAt < 800) return;
  layoutToastAt = Date.now();
  if (!layout.top) toast(t('v2.shell.layout.hiddenToast'));
}

// ── Theme + shortcuts ──────────────────────────────────────────────────────
// Theme choice is remembered (store.kv 'theme') and applied on start.
const THEME_KEY = 'theme';
function applyStoredTheme() {
  const th = store.kv.get(THEME_KEY);
  if (th) document.documentElement.dataset.theme = th;
}
function toggleTheme() {
  const cur =
    document.documentElement.dataset.theme ||
    (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  store.kv.set(THEME_KEY, next);
  document
    .querySelectorAll('[data-theme-toggle]')
    .forEach((b) => b.setAttribute('aria-pressed', String(next === 'dark')));
}

export const shortcutPrefs = { singleKey: false };

function installShortcuts(ctx, main) {
  document.addEventListener('keydown', (e) => {
    // In an opened selection list the entry has the focus, not the field.
    const inField = e.target.closest?.('input, textarea, select') || e.target.isContentEditable;
    const modalOpen = document.querySelector('dialog[open]');
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if (!modalOpen) openCommandPalette(ctx);
      return;
    }
    if (
      (e.ctrlKey || e.metaKey) &&
      !e.shiftKey &&
      !e.altKey &&
      e.key.toLowerCase() === 'b' &&
      !inField
    ) {
      e.preventDefault();
      setLayout(layout.top ? { nav: !layout.nav } : { nav: true, top: true });
      return;
    }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      // The shortcut opens the save-version dialog of the project menu.
      if (!modalOpen) openProjectMenu(null, ctx, 'version');
      return;
    }
    if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !modalOpen && !inField) {
      const order = [...registry.views.values()]
        .filter((v) => v.nav)
        .sort(
          (a, b) =>
            GROUPS.indexOf(a.nav.group) - GROUPS.indexOf(b.nav.group) ||
            (a.nav.order || 0) - (b.nav.order || 0),
        );
      const i = order.findIndex((v) => v.route === ctx.route);
      const n = order[i + (e.key === 'ArrowRight' ? 1 : -1)];
      if (n) {
        e.preventDefault();
        go(n.route);
      }
      return;
    }
    if (inField || modalOpen) return;
    if (e.key === '?') {
      e.preventDefault();
      openHelpHub(ctx, 'keys');
      return;
    }
    if (!shortcutPrefs.singleKey) return;
    if (e.key === '/') {
      const s = main.querySelector('[data-search]');
      if (s) {
        e.preventDefault();
        s.focus();
        s.select?.();
      }
    }
    if (e.key.toLowerCase() === 'd' && !e.ctrlKey && !e.metaKey && !e.altKey) toggleTheme();
  });
}
