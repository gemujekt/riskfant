// Cross-cutting content: guide, FAQ, glossary, keyboard shortcuts, licence notice, imprint,
// privacy notice, third-party notices, legal notes of the modules and the texts of the exception
// and lock states.
import { h, icon, fill, append } from '../lib/dom.js';
import { dialog } from './services.js';
import { deletionDialog } from './hubs.js';
import { t } from '../lib/rkf.js';
import { moduleName, MODULE_IDS } from '../lib/module-names.js';
import GUIDE from '../../i18n/ui-v2/guide.js';
import { visibleCards } from '../views/export-center.js';
import { licenseNoticeFor, LICENSE_NOTICE_VERSION } from '../../components/license-notice.js';
import {
  buildImprintContent,
  buildPrivacyContent,
  hasWorkingFileLegalCopy,
} from '../../components/legal-imprint-privacy.js';
import LEGAL from '../../i18n/ui-v2/legal.js';
import {
  THIRD_PARTY_COMPONENTS,
  THIRD_PARTY_OVERVIEW_META,
} from '../../data/third-party-overview.js';
import { lang, pick } from '../lib/lang.js';
import { rangeWord } from '../lib/range.js';

// Quick start and FAQ (i18n/ui-v2/guide.js).
const fillIn = (s) => String(s || '').replaceAll('{product}', 'riskfant');
// Help texts are built for scanning: short paragraphs with an optional bold lead, lists whose items may
// carry a lead, numbered steps, term lists and notes.
const leadText = (x) =>
  typeof x === 'string'
    ? fillIn(x)
    : [x.lead ? h('b', {}, `${fillIn(x.lead)} `) : null, fillIn(x.text)];
function guideBlocks(list = []) {
  return list.map((b) => {
    if (b.type === 'h4') return h('h4', { class: 'guide-h4' }, fillIn(b.text));
    if (b.type === 'ul' || b.type === 'steps')
      return h(
        b.type === 'steps' ? 'ol' : 'ul',
        { class: b.type === 'steps' ? 'guide-steps' : 'guide-list' },
        (b.items || []).map((x) => h('li', {}, h('span', {}, leadText(x)))),
      );
    if (b.type === 'kv')
      return h(
        'dl',
        { class: 'guide-kv' },
        (b.rows || []).flatMap((r) => {
          const [k, v] = Array.isArray(r) ? r : [r.term, r.text];
          return [h('dt', {}, fillIn(k)), h('dd', {}, fillIn(v))];
        }),
      );
    // Notes read like the hints of the application: an icon and a bold lead, no coloured box.
    if (b.type === 'note')
      return h(
        'p',
        { class: `guide-note${b.tone === 'warn' ? ' warn' : ''}` },
        icon(b.tone === 'warn' ? 'warn' : 'info', 14),
        h('span', {}, leadText(b)),
      );
    return h('p', { class: 'guide-p' }, leadText(b));
  });
}
// Same order in every group: reports first, then data files, images and packages.
const FORMAT_ORDER = ['PDF', 'DOCX', 'XLSX', 'CSV', 'JSON', 'SVG', 'PNG', 'ZIP', 'OSCAL'];
const formatRank = (c) => {
  const first = String(c.badge || '').split(/\s*\/\s*/)[0];
  const i = FORMAT_ORDER.indexOf(first);
  return i < 0 ? FORMAT_ORDER.length : i;
};
function exportList() {
  // Exports only: reading a status file back in is no export.
  const cards = visibleCards().filter(
    (c) => c.audience !== 'import' && !/-import$/.test(c.id || ''),
  );
  const order = [...MODULE_IDS, 'cross'];
  const groups = [...new Set(cards.map((c) => c.module || 'cross'))].sort(
    (a, b) => order.indexOf(a) - order.indexOf(b),
  );
  // One plain table per module: the export and its formats as text (no format badges).
  const formats = (badge) =>
    String(badge || '')
      .split(/\s*\/\s*/u)
      .filter(Boolean)
      .join(', ');
  return h(
    'div',
    { class: 'stack guide-exports' },
    groups.map((g) =>
      h(
        'div',
        { class: 'stack-s' },
        h('h4', { class: 'guide-h4' }, moduleName(g) || t('v2.shell.help.exportsAcross')),
        h(
          'table',
          { class: 'guide-table' },
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              h('th', { scope: 'col' }, t('v2.shell.help.colExport')),
              h('th', { scope: 'col' }, t('v2.shell.help.colFormat')),
            ),
          ),
          h(
            'tbody',
            {},
            cards
              .filter((c) => (c.module || 'cross') === g)
              .sort((a, b) => formatRank(a) - formatRank(b))
              .map((c) =>
                h('tr', {}, h('td', {}, c.title), h('td', { class: 'nw' }, formats(c.badge))),
              ),
          ),
        ),
      ),
    ),
  );
}

// ── Help centre ───────────────────────────────────────────────────
// One large view instead of a small dialog with tabs: a fixed navigation on the left (search and
// the sections in groups), the content as the one scrolling area on the right. Quick start,
// workflows per module, saving and exports, FAQ, glossary and keyboard shortcuts are sections of
// one document, so there is one navigation and one scroll position. Esc closes (dialog), focus
// returns to the opener (services.dialog).

// Groups of the navigation, by section id of i18n/ui-v2/guide.js; unknown ids join the first group.
const HELP_GROUPS = [
  ['start', ['leistung', 'oberflaeche', 'ablauf']],
  [
    'workflow',
    ['ablauf-risiko', 'ablauf-kivo', 'ablauf-dsgvo', 'ablauf-massnahmen', 'ablauf-portfolio'],
  ],
  ['data', ['speichern', 'versionen', 'exportieren']],
];
const groupOf = (id) => (HELP_GROUPS.find(([, ids]) => ids.includes(id)) || HELP_GROUPS[0])[0];

// FAQ entries of one category as disclosure blocks (answers start with a one-sentence short answer).
function faqEntries(list) {
  return list.map((x) =>
    h(
      'details',
      { class: 'disc help-item' },
      h('summary', {}, fillIn(x.q)),
      h('div', { class: 'disc-b' }, guideBlocks(x.a)),
    ),
  );
}

function glossarySection() {
  const terms = pick(GUIDE)
    .glossary
    .map((x) => ({ ...x, term: fillIn(x.term), definition: fillIn(x.definition) }))
    .sort((a, b) => a.term.localeCompare(b.term, lang()));
  return h(
    'dl',
    { class: 'gloss' },
    terms.map((x) =>
      h('div', { class: 'help-item gloss-row' }, h('dt', {}, x.term), h('dd', {}, x.definition)),
    ),
  );
}

function shortcutsSection(prefsToggle) {
  // The keys the interface handles (shell/shell.js installShortcuts, risiko/werkbank.js,
  // risiko/ui.js); "Strg" is "Cmd" on a Mac.
  const K = (...keys) =>
    keys
      .map((x) => h('span', { class: 'kbd' }, x))
      .flatMap((node, i) => (i ? [' + ', node] : [node]));
  const ctrl = t('v2.shell.help.keyCtrl');
  const rows = [
    [K(ctrl, 'K'), t('v2.shell.keys.search')],
    [K(ctrl, 'B'), t('v2.shell.keys.layout')],
    [K(ctrl, 'S'), t('v2.shell.keys.version')],
    [[...K('Alt', '←'), ' / ', ...K('Alt', '→')], t('v2.shell.keys.views')],
    [K('Esc'), t('v2.shell.keys.esc')],
    [K('?'), t('v2.shell.keys.help')],
    [[...K('↑'), ' / ', ...K('↓')], t('v2.shell.keys.threatList')],
    [K(t('v2.shell.keys.space')), t('v2.shell.keys.multi')],
    [K(t('v2.shell.keys.enter')), t('v2.shell.keys.toDetail')],
    [
      [
        ...K('0'),
        ` ${rangeWord()} `,
        ...K('4'),
        ', ',
        ...K(t('v2.shell.help.keyDelete')),
        ', ',
        ...K('←→'),
      ],
      t('v2.shell.help.scaleKeys'),
    ],
  ].filter(Boolean);
  return [
    h('p', { class: 'guide-p' }, t('v2.shell.keys.intro')),
    h(
      'table',
      { class: 'guide-table' },
      h(
        'tbody',
        {},
        rows.map(([keys, text]) =>
          h('tr', { class: 'help-item' }, h('td', { class: 'nw' }, keys), h('td', {}, text)),
        ),
      ),
    ),
    prefsToggle,
  ];
}

/**
 * The help centre.
 * @param {{start?: string, prefsToggle?: Node}} opts start: a section id
 *   or one of 'guide', 'faq', 'glossary', 'keys'.
 */
export function helpCenter({ start = 'guide', prefsToggle = null } = {}) {
  const q = pick(GUIDE);
  const secs = q.sections.map((s) => ({
    id: s.id,
    group: groupOf(s.id),
    heading: fillIn(s.heading),
    body: () => [guideBlocks(s.blocks), s.id === 'exportieren' ? exportList() : null],
  }));
  // Every FAQ category is a section of its own, listed in the navigation group of the FAQ.
  const faq = q.faq;
  [...new Set(faq.map((x) => x.category))].forEach((c, i) =>
    secs.push({
      id: `faq-${i + 1}`,
      group: 'faq',
      heading: c,
      body: () =>
        h('div', { class: 'stack-s help-faq' }, faqEntries(faq.filter((x) => x.category === c))),
    }),
  );
  secs.push(
    {
      id: 'glossar',
      group: 'reference',
      heading: t('v2.shell.help.tabGlossary'),
      body: glossarySection,
    },
    {
      id: 'tasten',
      group: 'reference',
      heading: t('v2.shell.help.tabKeys'),
      body: () => shortcutsSection(prefsToggle),
    },
  );

  const main = h('div', {
    class: 'help-main',
    tabindex: '0',
    role: 'region',
    'aria-label': t('v2.shell.help.title'),
  });
  const sectionNodes = secs.map((s) =>
    h(
      'section',
      { class: 'guide-sec help-sec', id: `guide-${s.id}`, 'data-sec': s.id },
      h('h3', { tabindex: '-1' }, s.heading),
      s.body(),
    ),
  );
  const empty = h('p', { class: 'muted help-empty', hidden: true }, t('v2.shell.help.noHits'));
  append(main, [
    h(
      'div',
      { class: 'guide-body help-doc' },
      h('p', { class: 'muted guide-meta' }, fillIn(q.meta)),
      sectionNodes,
      empty,
    ),
  ]);

  // Jump to a section: scroll the content (the only scrolling area) and move the focus to its
  // heading, so keyboard and screen reader users land where they asked to go.
  // The heading lands 16 px below the top edge of the content; until the scroll has come to rest
  // the clicked section stays marked (no intermediate sections flicker through the navigation).
  let pinned = null;
  let unpin = 0;
  const release = () => {
    pinned = null;
    spy();
  };
  const jump = (id, { smooth = true, focus = false } = {}) => {
    const sec = main.querySelector(`#guide-${CSS.escape(id)}`);
    const head = sec?.querySelector('h3');
    if (!sec || !head) return;
    const top =
      head.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop - 16;
    pinned = id;
    mark(id);
    clearTimeout(unpin);
    unpin = setTimeout(release, smooth ? 900 : 50);
    main.scrollTo({ top: Math.max(0, top), behavior: smooth ? 'smooth' : 'auto' });
    // Keyboard use (Enter on a link) moves the focus to the heading; a mouse click leaves it.
    if (focus) head.focus({ preventScroll: true });
  };
  const links = secs.map((s) =>
    h(
      'a',
      {
        href: `#guide-${s.id}`,
        'data-sec': s.id,
        onclick: (e) => {
          e.preventDefault();
          jump(s.id, { focus: e.detail === 0 });
        },
      },
      s.heading,
    ),
  );
  const mark = (id) =>
    links.forEach((a) => a.setAttribute('aria-current', String(a.dataset.sec === id)));
  const groupLabel = (g) => t(`v2.shell.help.group.${g}`);
  const groups = [...new Set(secs.map((s) => s.group))];
  const nav = h(
    'nav',
    { class: 'guide-toc help-nav', 'aria-label': t('v2.shell.help.contents') },
    groups.map((g) =>
      h(
        'div',
        { class: 'help-nav-group' },
        h('div', { class: 'eyebrow' }, groupLabel(g)),
        links.filter((a) => secs.find((s) => s.id === a.dataset.sec).group === g),
      ),
    ),
  );

  // Search over the whole help: sections, FAQ entries, glossary terms and keys that do not match
  // are hidden, matching FAQ answers open; the navigation keeps only sections with a hit.
  const hits = h('p', { class: 'faint help-hits', 'aria-live': 'polite' });
  const opened = new Set();
  const search = h('input', {
    class: 'input help-search',
    type: 'search',
    placeholder: t('v2.shell.help.search'),
    'aria-label': t('v2.shell.help.search'),
    oninput: (e) => filter(e.target.value),
    onkeydown: (e) => {
      // Esc first empties the search, a second Esc closes the help.
      if (e.key === 'Escape' && e.target.value) {
        e.preventDefault();
        e.stopPropagation();
        e.target.value = '';
        filter('');
      }
    },
  });
  const norm = (x) => String(x || '').toLocaleLowerCase(lang());
  function filter(raw) {
    const term = norm(raw).trim();
    opened.forEach((d) => (d.open = false));
    opened.clear();
    let shown = 0;
    sectionNodes.forEach((sec, i) => {
      const items = [...sec.querySelectorAll('.help-item')];
      let any;
      if (!term) {
        items.forEach((x) => (x.hidden = false));
        any = true;
      } else if (items.length) {
        const head = norm(sec.querySelector('h3').textContent).includes(term);
        items.forEach((x) => {
          const m = head || norm(x.textContent).includes(term);
          x.hidden = !m;
          if (m && x.tagName === 'DETAILS' && !head && !x.open) {
            x.open = true;
            opened.add(x);
          }
        });
        any = items.some((x) => !x.hidden);
      } else any = norm(sec.textContent).includes(term);
      sec.hidden = !any;
      links[i].hidden = !any;
      if (any) shown += 1;
    });
    nav.querySelectorAll('.help-nav-group').forEach((g) => {
      g.hidden = ![...g.querySelectorAll('a')].some((a) => !a.hidden);
    });
    empty.hidden = shown > 0;
    hits.textContent = term ? t('v2.shell.help.hits', { n: shown }) : '';
    main.scrollTo({ top: 0 });
    spy();
  }

  // Scroll spy: the section at the top of the content is marked in the navigation; at the end of
  // the content the last visible section counts, even if it is short.
  // Active section: the one whose heading last passed the top edge of the content.
  function spy() {
    if (pinned) return;
    const edge = main.getBoundingClientRect().top + 24;
    const visible = sectionNodes.filter((x) => !x.hidden);
    let cur = visible[0];
    for (const sec of visible)
      if ((sec.querySelector('h3') || sec).getBoundingClientRect().top <= edge) cur = sec;
    if (main.scrollTop + main.clientHeight >= main.scrollHeight - 4) cur = visible.at(-1);
    if (cur) mark(cur.dataset.sec);
  }
  main.addEventListener('scroll', spy, { passive: true });
  main.addEventListener('scrollend', () => {
    if (!pinned) return;
    clearTimeout(unpin);
    unpin = setTimeout(release, 60);
  });

  const alias = {
    guide: secs[0]?.id,
    faq: 'faq-1',
    glossary: 'glossar',
    keys: 'tasten',
  };
  const startId = alias[start] || start;
  requestAnimationFrame(() => {
    if (startId && startId !== secs[0]?.id) jump(startId, { smooth: false });
    else spy();
  });
  return h('div', { class: 'help' }, h('div', { class: 'help-side' }, search, hits, nav), main);
}

export function licenseNoticeContent() {
  const e = licenseNoticeFor(lang());
  return {
    title: e.title,
    intro: e.intro,
    meta: e.meta,
    version: LICENSE_NOTICE_VERSION,
    sections: e.sections,
  };
}

// Legal sections as calm blocks: heading, short lead sentence, then lists with a bold lead.
const legalSection = (heading, ...children) =>
  h(
    'section',
    { class: 'rkf-legal-section' },
    h('h4', { class: 'rkf-legal-section-heading' }, heading),
    children,
  );

export function imprintNode() {
  try {
    const node = buildImprintContent(lang());
    // The operator note is read as three short points (offline, publisher, own operation).
    const last = node.querySelector('.rkf-legal-section:last-child');
    last?.querySelectorAll('.rkf-legal-para').forEach((x) => x.remove());
    last?.append(...guideBlocks(pick(LEGAL).operator));
    return node;
  } catch (err) {
    return h(
      'p',
      { class: 'muted' },
      t('v2.shell.legal.imprintUnavailable', { message: err.message }),
    );
  }
}
// The privacy notice is structured for reading (i18n/ui-v2/legal.js). From the shared privacy content
// (buildPrivacyContent) it takes the label of the button „Datenbestand anzeigen & löschen“ and the
// heading of the deletion section; the button opens the deletion dialog of the interface.
export function privacyNode() {
  try {
    const release = buildPrivacyContent(lang());
    const old = release.querySelector('.rkf-deletion-btn');
    const btn = h(
      'button',
      {
        class: 'btn',
        type: 'button',
        'data-probe': '',
        onclick: () => deletionDialog(),
      },
      icon('eye', 13),
      old ? old.textContent : t('v2.shell.legal.privacy'),
    );
    const delHeading = release.querySelector(
      '.rkf-legal-section:last-child .rkf-legal-section-heading',
    );
    return h(
      'div',
      { class: 'rkf-legal-content' },
      pick(LEGAL)
        .privacy.filter((sec) => !sec.workingFiles || hasWorkingFileLegalCopy())
        .map((sec) => legalSection(sec.heading, guideBlocks(sec.blocks))),
      legalSection(delHeading ? delHeading.textContent : '', h('div', { class: 'row' }, btn)),
    );
  } catch (err) {
    return h(
      'p',
      { class: 'muted' },
      t('v2.shell.legal.privacyUnavailable', { message: err.message }),
    );
  }
}

// One row per component and version, sorted by name (the source list repeats some entries).
const thirdPartyRows = () => {
  const seen = new Set();
  return THIRD_PARTY_COMPONENTS.filter((c) => {
    const k = `${String(c.name).toLowerCase()}@${c.version}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  }).sort((a, b) => String(a.name).localeCompare(String(b.name), lang(), { sensitivity: 'base' }));
};
export function thirdPartyNode() {
  let q = '';
  const rows = thirdPartyRows();
  const body = h('tbody', {});
  const draw = () =>
    fill(
      body,
      rows
        .filter((c) => !q || `${c.name} ${c.license} ${c.scope}`.toLowerCase().includes(q))
        .map((c) =>
          h(
            'tr',
            {},
            h('td', { class: 'mono' }, c.name),
            h('td', {}, c.version),
            h('td', {}, c.license),
            h('td', {}, c.scope),
          ),
        ),
    );
  draw();
  const m = THIRD_PARTY_OVERVIEW_META;
  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'row' },
      h('input', {
        class: 'input',
        placeholder: t('v2.shell.legal.searchComponents', { n: rows.length }),
        css: { maxWidth: '320px' },
        oninput: (e) => {
          q = e.target.value.toLowerCase();
          draw();
        },
      }),
      // The supplied files by what they contain; the file name stays in the tooltip.
      [
        ['notice', m.noticeFile],
        ['license', m.licenseFile],
        ['sbom', m.sbomFile],
        ['vex', m.vexFile],
      ]
        .filter(([, f]) => f)
        .map(([k, f]) =>
          h('span', { class: 'pill neutral', title: f }, t(`v2.shell.legal.file.${k}`)),
        ),
    ),
    h(
      'div',
      { class: 'tbl-wrap' },
      h(
        'table',
        { class: 'tbl' },
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            ['colComponent', 'colVersion', 'colLicense', 'colScope'].map((x) =>
              h('th', {}, t(`v2.shell.legal.${x}`)),
            ),
          ),
        ),
        body,
      ),
    ),
    h(
      'div',
      { class: 'row' },
      [
        ['sbom', sc().sbomDownload, m.sbomFile],
        ['vex', sc().vexDownload, m.vexFile],
      ].map(([kind, label, file]) =>
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            'data-probe': '',
            onclick: () => supplyChainDialog(kind, file),
          },
          icon('download', 13),
          label,
        ),
      ),
    ),
  );
}

// APP_TEXT: components/third-party-notices.js (STRINGS, not exported; DOM module). Texts in i18n/ui-v2/shell.js.
const sc = () =>
  Object.fromEntries(
    [
      'docsPrefix',
      'docsMiddle',
      'docsSuffix',
      'embeddedDocs',
      'sbomDownload',
      'vexDownload',
      'embeddedMissing',
      'integrityHint',
    ].map((k) => [k, t(`v2.shell.supplyChain.${k}`)]),
  );
function supplyChainDialog(kind, file) {
  const m = THIRD_PARTY_OVERVIEW_META;
  const SC = sc();
  dialog({
    title: kind === 'sbom' ? SC.sbomDownload : SC.vexDownload,
    body: h(
      'div',
      { class: 'stack' },
      h(
        'p',
        {},
        SC.docsPrefix,
        h('span', { class: 'chip mono' }, m.noticeFile),
        SC.docsMiddle,
        h('span', { class: 'chip mono' }, m.licenseFile),
        SC.docsSuffix,
        h('span', { class: 'chip mono' }, m.sbomFile),
        ' / ',
        h('span', { class: 'chip mono' }, m.vexFile),
        '.',
      ),
      h(
        'dl',
        { class: 'kv' },
        h('dt', {}, t('v2.shell.legal.file')),
        h('dd', { class: 'mono' }, file),
        h('dt', {}, t('v2.shell.legal.format')),
        h('dd', {}, 'CycloneDX 1.6 (JSON)'),
        h('dt', {}, t('v2.shell.legal.reference')),
        h(
          'dd',
          {},
          kind === 'vex'
            ? t('v2.shell.legal.vexReference', { file: m.sbomFile })
            : t('v2.shell.legal.componentCount', { n: THIRD_PARTY_COMPONENTS.length }),
        ),
      ),
      h('p', { class: 'faint' }, SC.integrityHint),
    ),
  });
}

export function moduleDisclaimer(module) {
  const pre = {
    threatAnalysis: 'threat.discl',
    euAiAct: 'euAiAct.disclaimer',
    dsgvo: 'gdpr.discl',
  }[module];
  // One title pattern for all modules: „Rechtlicher Hinweis: <Modulname>“.
  const title = t('v2.shell.module.disclaimerTitle', { module: moduleName(module) });
  const sub = {
    threatAnalysis: t('threat.disclaimerSub'),
    euAiAct: t('euAiAct.disclaimerSub'),
    dsgvo: t('gdpr.disclaimerSub'),
  }[module];
  return {
    title,
    sub,
    points: [1, 2, 3, 4].map((n) => ({ title: t(`${pre}${n}Title`), text: t(`${pre}${n}Text`) })),
  };
}
