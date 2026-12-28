// Export-Center: one place for all reports and data exports of all modules, grouped by audience.
// Cards are contributed by the modules (registerExport); visibleCards() keeps those the build offers.
import { h, icon, fill } from '../lib/dom.js';
import { moduleNamePairs } from '../lib/module-names.js';
import { exportProjectFile } from '../shell/flows.js';
import { registerView, registry, registerExport } from '../lib/registry.js';
import { formatChips } from '../lib/export-copy.js';
import { store } from '../lib/store.js';
import { t } from '../lib/rkf.js';

const AUDIENCES = () => [
  ['management', t('v2.views.exports.aud.management'), t('v2.views.exports.aud.managementSub')],
  ['audit', t('v2.views.exports.aud.audit'), t('v2.views.exports.aud.auditSub')],
  ['integration', t('v2.views.exports.aud.integration'), t('v2.views.exports.aud.integrationSub')],
  ['sicherung', t('v2.views.exports.aud.backup'), t('v2.views.exports.aud.backupSub')],
  // Reading files back in and backup points in the browser are no exports: own group, no contents.
  ['import', t('v2.views.exports.aud.import'), t('v2.views.exports.aud.importSub')],
];
const MODULES = () => [
  ['all', t('v2.views.exports.allModules')],
  ...moduleNamePairs(),
  ['cross', t('v2.views.exports.crossModule')],
];

export function register() {
  registerView({
    route: 'export',
    title: t('v2.views.exports.title'),
    nav: {
      group: 'Steuerung',
      label: t('v2.views.exports.title'),
      order: 5,
      railIcon: 'download',
      status: () => ({
        state: 'none',
        text: ((n) =>
          t(n === 1 ? 'v2.views.exports.formatCountOne' : 'v2.views.exports.formatCount', { n }))(
          visibleCards().filter((c) => c.audience !== 'import').length,
        ),
      }),
    },
    render,
  });
  // The data backup of the whole assessment belongs next to the other backups, not only in the
  // project menu (same action as „Projektdatei exportieren“ there).
  registerExport({
    id: 'cross-project',
    file: 'real',
    module: 'cross',
    audience: 'sicherung',
    feature: 'projectFileExport',
    actions: [
      {
        label: t('v2.copy.action.projectFile'),
        primary: true,
        feature: 'projectFileExport',
        run: () => exportProjectFile(),
      },
    ],
  });
}

// A module has data once one of its views reports more than "nothing entered" in the navigation.
function moduleHasData(m, ctx) {
  return [...registry.views.values()].some((v) => {
    if (v.module !== m || !v.nav?.status) return false;
    try {
      return (v.nav.status(ctx) || {}).state !== 'none';
    } catch {
      return true;
    }
  });
}
// Exports of a module without data are marked like the comparison report without a baseline; a
// cross-module export only when no module has data yet. Backups and imports are never marked, nor cards
// that say themselves what is missing.
const SELF_EXPLAINED = ['tr-compare', 'tr-chain', 'cross-release-note'];
function emptyNote(c, ctx) {
  if (['import', 'sicherung'].includes(c.audience) || SELF_EXPLAINED.includes(c.id)) return null;
  const mods = ['threatAnalysis', 'euAiAct', 'dsgvo'];
  if (c.module === 'cross')
    return mods.some((m) => moduleHasData(m, ctx)) ? null : t('v2.views.exports.noDataAny');
  if (!mods.includes(c.module) || moduleHasData(c.module, ctx)) return null;
  return t('v2.views.exports.noData', { module: labelOf(c.module) });
}

export function visibleCards() {
  return registry.exports.filter((c) => typeof c.visible !== 'function' || safeVisible(c));
}
function safeVisible(c) {
  try {
    return c.visible(window.__rkfShell?.ctx) !== false;
  } catch {
    return true;
  }
}

function render(el, ctx) {
  const ui = store.ui('xc', { module: ctx.params.modul || 'all', q: '' });
  if (ctx.params.modul) ui.module = ctx.params.modul;
  if (ui.module === 'cross' && !visibleCards().some((c) => c.module === 'cross')) ui.module = 'all';
  const cardsHost = h('div', { class: 'stack-l' });
  const draw = () => {
    const q = ui.q.trim().toLowerCase();
    const cards = visibleCards().filter(
      (c) =>
        (ui.module === 'all' || c.module === ui.module) &&
        (!q ||
          `${c.title} ${c.badge} ${c.desc} ${(c.bullets || []).join(' ')}`
            .toLowerCase()
            .includes(q)),
    );
    fill(
      cardsHost,
      AUDIENCES().map(([aud, title, sub]) => {
        const list = cards.filter((c) => (c.audience || 'management') === aud);
        if (!list.length) return null;
        return h(
          'section',
          { class: 'xc-group' },
          h('h2', {}, title),
          h('p', { class: 'muted' }, sub),
          h(
            'div',
            { class: 'xc-cards' },
            list.map((c) => exportCard(c, ctx)),
          ),
        );
      }),
      cards.length
        ? null
        : h(
            'div',
            { class: 'empty' },
            h(
              'h3',
              {},
              registry.exports.length
                ? t('v2.views.exports.emptyFilter')
                : t('v2.views.exports.emptyNone'),
            ),
            h('p', {}, t('v2.views.exports.emptyHint')),
          ),
    );
  };
  el.append(
    h(
      'div',
      { class: 'page' },
      h(
        'div',
        { class: 'page-h' },
        h(
          'div',
          { class: 'stack-s' },
          h('div', { class: 'eyebrow' }, t('v2.views.common.control')),
          h('h1', {}, t('v2.views.exports.title')),
          h('p', {}, t('v2.views.exports.intro')),
        ),
      ),
      h(
        'div',
        { class: 'xc-layout' },
        h(
          'aside',
          { class: 'xc-filter' },
          h(
            'div',
            { class: 'field' },
            h('label', { for: 'xc-q' }, t('v2.views.exports.search')),
            h('input', {
              id: 'xc-q',
              class: 'input',
              'data-search': '',
              // Example formats of this build only.
              placeholder: `${[
                ...new Set(visibleCards().flatMap((c) => String(c.badge || '').split(/\s*\/\s*/))),
              ]
                .filter(Boolean)
                .slice(0, 3)
                .join(', ')} …`,
              value: ui.q,
              oninput: (e) => {
                ui.q = e.target.value;
                draw();
              },
            }),
          ),
          h(
            'div',
            { class: 'field' },
            h('span', { class: 'label' }, t('v2.views.common.module')),
            h(
              'div',
              { class: 'stack-s' },
              // "Modulübergreifend" only when a cross-module card is visible (no empty filter).
              MODULES()
                .filter(
                  ([m]) => m !== 'cross' || visibleCards().some((c) => c.module === 'cross'),
                )
                .map(([m, l]) =>
                  h(
                    'label',
                    { class: 'check' },
                    h('input', {
                      type: 'radio',
                      name: 'xc-m',
                      checked: ui.module === m ? true : null,
                      onchange: () => {
                        ui.module = m;
                        draw();
                      },
                    }),
                    l,
                  ),
                ),
            ),
          ),
        ),
        cardsHost,
      ),
    ),
  );
  draw();
}

/**
 * Buttons of a card in a fixed order: exactly one primary button, always the first one. The card
 * copy may name which action is the main one (primaryAction, index of the registered actions);
 * otherwise the first action marked primary, else the first action. Actions with when() === false
 * are left out (e.g. „Sicherungen anzeigen“ without any backup point).
 */
function cardActions(c) {
  const all = c.actions || [];
  const shown = all.filter((a) => {
    try {
      return typeof a.when !== 'function' || a.when() !== false;
    } catch {
      return true;
    }
  });
  if (!shown.length) return [];
  const named = Number.isInteger(c.primaryAction) ? (c.actions || [])[c.primaryAction] : null;
  const main =
    (named && shown.includes(named) && named) || shown.find((a) => a.primary) || shown[0];
  return [main, ...shown.filter((a) => a !== main)].map((a) => ({ a, primary: a === main }));
}
// An action that opens a dialog first ("… öffnen", "Word-Bericht erstellen") carries no download arrow.
const actionIcon = (a) => (a.icon != null ? a.icon : a.dialog ? 'chevron' : 'download');

/**
 * One export card, shared by the Export-Center and the export sections of the modules. Four fixed
 * slots (head, text, contents, buttons) line up across the cards of a row (CSS subgrid), so the
 * contents disclosure and the buttons of neighbouring cards always sit at the same height.
 */
export function exportCard(c, ctx, { showModule = true } = {}) {
  const el = h(
    'article',
    { class: 'panel xc-card', 'data-card': c.id },
    h(
      'div',
      { class: 'spread' },
      h('span', { class: 'row-nw' }, formatChips(h, c.badge)),
      // A cross-module format that only reads one module names that module (field-mapped export).
      showModule && (c.module === 'cross' || !c.module)
        ? h('span', { class: 'faint' }, labelOf(c.labelModule || c.module))
        : null,
    ),
    h(
      'div',
      { class: 'xc-body' },
      // In the Export-Center the title names the module („PDF-Bericht zum DSGVO-Check“); in the
      // module's own export list the plain title suffices.
      h(
        'h3',
        {},
        showModule && c.module && c.module !== 'cross'
          ? t('v2.views.exports.cardTitle', { title: c.title, module: labelOf(c.module) })
          : c.title,
      ),
      c.desc ? h('p', { class: 'muted' }, c.desc) : null,
      c.bullets?.length
        ? h(
            'ul',
            {},
            c.bullets.map((b) => h('li', {}, b)),
          )
        : null,
      c.note ? h('p', { class: 'faint xc-note' }, c.note) : null,
      ((n) => (n ? h('p', { class: 'xc-empty' }, icon('info', 13), h('span', {}, n)) : null))(
        emptyNote(c, ctx),
      ),
    ),
    // Contents above the buttons.
    h(
      'div',
      { class: 'xc-foot' },
      c.contents?.length
        ? h(
            'details',
            { class: 'disc' },
            h(
              'summary',
              {},
              t(
                c.contentsLabel === 'import'
                  ? 'v2.views.exports.importContents'
                  : 'v2.views.exports.contents',
                {
                  n: c.contents.length,
                },
              ),
            ),
            h(
              'ul',
              { class: 'disc-b' },
              c.contents.map((x) =>
                h(
                  'li',
                  {},
                  typeof x === 'string'
                    ? x
                    : [x.title || x.label || '', x.detail ? ', ' + x.detail : ''],
                ),
              ),
            ),
            // What the file deliberately leaves out stands below the list, not counted as content.
            c.missing ? h('p', { class: 'disc-b faint xc-missing' }, c.missing) : null,
          )
        : null,
    ),
    h(
      'div',
      { class: 'row xc-actions' },
      cardActions(c).map(({ a, primary }) => {
        const ic = actionIcon(a);
        return h(
          'button',
          {
            'data-probe': a.probe || a.dialog ? '' : null,
            class: `btn${primary ? ' pri' : ''}`,
            type: 'button',
            onclick: () => {
              a.run(ctx);
              // Cards whose buttons depend on the result (backup points) are drawn again.
              if (c.refreshAfterRun) el.replaceWith(exportCard(c, ctx, { showModule }));
            },
          },
          ic !== false ? icon(ic, 13) : null,
          a.label,
        );
      }),
    ),
  );
  return el;
}
const labelOf = (m) => (MODULES().find(([k]) => k === m) || [null, ''])[1];
