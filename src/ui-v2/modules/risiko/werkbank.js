import * as __rkfAi from '../vorschlaege/index.js';
// risiko/bedrohungen · Bewertungs-Werkbank: status strip (selection profile), work queue, search, combinable
// facets, sort, multi-select with bulk actions, dense list (left) and detail (right).
import { h, icon, clear, fill } from '../../lib/dom.js';
import { afterPress } from '../../lib/focus.js';
import { moduleName } from '../../lib/module-names.js';
import { store } from '../../lib/store.js';
import { toast, dialog, popover } from '../../shell/services.js';
import * as M from './model.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import {
  flow,
  phaseChip,
  facetButton,
  preserve,
  emptyState,
  revealHeading,
  scrollWithin,
} from './ui.js';
import { renderDetail, profileBadge } from './detail.js';
import { openLegend, openCatalogMenu } from './catalog.js';
import { matchesThreat, numberFirst } from './threat-search.js';
import { phaseFilterNote } from '../../../threat-profiles/system-profile-effect.js';

const st = () => {
  const s = store.ui('risiko.wb', () => ({}));
  for (const [k, v] of Object.entries({
    sel: null,
    q: '',
    f: {},
    sort: 'id',
    multi: [],
    queue: null,
    show: 'all',
  }))
    if (s[k] === undefined) s[k] = Array.isArray(v) ? [] : v && typeof v === 'object' ? {} : v;
  return s;
};

function haystack(th) {
  return [
    th.number,
    th.id,
    th.name,
    th.summary,
    th.description,
    th.impact,
    th.example,
    M.phaseText(th.phaseId),
    th.phaseId,
    M.typeText(th.riskType),
    th.riskType,
    M.groupText(th.groupId),
    ...Object.entries(th.mappings || {}).flatMap(([k, v]) => [k, ...(Array.isArray(v) ? v : [v])]),
    ...th.mitigations.map((x) => x.label),
  ]
    .join(' \u0001 ');
}
/** Search semantics of threat-search.js: number in any spelling, phrase, otherwise every term. */
const matches = (th, q) => !q.trim() || matchesThreat(th.number, haystack(th), q);

/** Values stored on a threat that is not relevant stay in the document but rate nothing. */
const isRated = (e, panel) => e.relevant === true && e[panel].status === 'assessed';

const FACETS = [
  {
    k: 'phase',
    l: t('v2.risiko.col.phase'),
    hint: () => phaseFilterNote(lang()),
    opts: () =>
      M.TH.listPhases().map((p) => ({
        v: p.id,
        l: M.phaseText(p.id),
      })),
    test: (e, v) => e.th.phaseId === v,
  },
  {
    k: 'type',
    l: t('v2.risiko.col.type'),
    opts: () => [
      {
        v: 'tech',
        l: M.tt('threat.filter.technical', {}, 'Technisch'),
      },
      {
        v: 'org',
        l: M.tt('threat.filter.organizational', {}, 'Organisatorisch'),
      },
    ],
    test: (e, v) =>
      e.th.riskType === v ||
      e.th.riskType === 'both' ||
      (v === 'tech' && e.th.riskType === 'technical') ||
      (v === 'org' && e.th.riskType === 'organizational'),
  },
  {
    k: 'status',
    l: t('v2.risiko.wb.status'),
    opts: () => [
      { v: 'rel', l: M.tt('threat.filter.relevant', {}, 'Relevant') },
      { v: 'open', l: M.tt('threat.filter.open', {}, 'Offen') },
      { v: 'notrel', l: M.tt('threat.filter.notRelevant', {}, 'Nicht relevant') },
      { v: 'assessed', l: t('v2.risiko.wb.fullyAssessed') },
    ],
    test: (e, v) =>
      v === 'rel'
        ? e.relevant === true
        : v === 'open'
          ? e.relevant === null
          : v === 'notrel'
            ? e.relevant === false
            : e.status === 'assessed',
  },
  {
    k: 'group',
    l: M.tt('threat.filter.groupLabel', {}, 'Risikogruppe'),
    opts: () =>
      M.TH.listGroups().map((g) => ({
        v: g.id,
        l: M.groupText(g.id),
      })),
    test: (e, v) => e.th.groupId === v,
  },
  {
    k: 'bandI',
    l: t('v2.risiko.pill.inherent'),
    opts: () => [
      ...(M.model().bands || []).map((b) => ({ v: b.id, l: M.bandLabel(b) })),
      { v: '_none', l: t('v2.risiko.wb.notAssessed') },
    ],
    test: (e, v) =>
      v === '_none'
        ? e.relevant === true && e.inherent.status !== 'assessed'
        : isRated(e, 'inherent') && e.inherent.band?.id === v,
  },
  {
    k: 'bandR',
    l: t('v2.risiko.tile.residualRisk'),
    opts: () => [
      ...(M.model().bands || []).map((b) => ({ v: b.id, l: M.bandLabel(b) })),
      { v: '_none', l: t('v2.risiko.wb.notAssessed') },
    ],
    test: (e, v) =>
      v === '_none'
        ? e.relevant === true && e.residual.status !== 'assessed'
        : isRated(e, 'residual') && e.residual.band?.id === v,
  },
  {
    k: 'origin',
    l: t('v2.risiko.wb.origin'),
    opts: () => [
      { v: 'base', l: M.tt('catalog.base', {}, 'Basis') },
      { v: 'custom', l: M.tt('catalog.custom', {}, 'Benutzerdefiniert') },
    ],
    test: (e, v) => (v === 'custom') === e.th.custom,
  },
  {
    k: 'fw',
    l: t('v2.risiko.wb.framework'),
    opts: () =>
      M.TH.listFrameworks()
        // Generic over MAPPING_FRAMEWORKS: only frameworks whose relations are withheld (ISO, licensed primary
        // source pending) stay out; every new framework appears without a list to maintain.
        .filter((f) => !String(f.verificationStatus || '').startsWith('withheld'))
        .map((f) => ({ v: f.id, l: M.TH.frameworkLabel(f.id, M.t) })),
    test: (e, v) => (e.th.mappings?.[v] || []).length > 0,
  },
  {
    k: 'measure',
    l: t('v2.risiko.col.measures'),
    opts: () => [
      { v: 'none', l: t('v2.risiko.wb.measNone') },
      { v: 'planned', l: t('v2.risiko.wb.measPlanned') },
      { v: 'implemented', l: t('v2.risiko.basis.implemented') },
    ],
    test: (e, v) => e.basis === v,
  },
];
const SORTS = [
  ['id', t('v2.risiko.col.number')],
  ['name', t('v2.risiko.wb.sortName')],
  ['res', t('v2.risiko.wb.sortRes')],
  ['inh', t('v2.risiko.wb.sortInh')],
  ['todo', t('v2.risiko.wb.sortTodo')],
];
const QUEUES = [
  ['missing', t('v2.risiko.wb.qMissing'), 'threat.review.missingHint'],
  ['inherentOpen', t('v2.risiko.wb.qInherentOpen'), 'threat.review.inherentOpenHint'],
  ['residualOpen', t('v2.risiko.wb.qResidualOpen'), null],
];

export function renderWerkbank(el, ctx) {
  const s = st();
  // A link to a merged threat (older bookmark, report or note) opens the threat it went into.
  const merged = ctx.params.t && !M.threatByKey(ctx.params.t) ? M.retiredByKey(ctx.params.t) : null;
  const target = merged ? String(M.openNo(merged)) : ctx.params.t;
  if (target && M.threatByKey(target)) {
    s.sel = String(target);
    s.q = '';
    s.f = {};
    s.show = 'all';
    s.queue = null;
  } // deep link
  const root = h('div', { class: 'page rk-wb' });
  el.append(root);
  // List and detail scroll on their own: the list always keeps its position, the detail only while the
  // same threat stays selected (another threat starts at its top).
  let drawnSel = s.sel;
  const draw = () => {
    const keep = s.sel === drawnSel ? ['.wb-list', '.wb-detail'] : ['.wb-list'];
    drawnSel = s.sel;
    preserve(root, keep, () => {
      clear(root);
      root.append(...build(ctx, draw).filter(Boolean));
    });
  };
  const off = store.subscribe((e) => {
    if (!root.isConnected) {
      off();
      return;
    }
    if (e.type === 'doc') afterPress(draw);
  });
  draw();
  if (ctx.params.t)
    setTimeout(
      () => scrollWithin(root.querySelector('.wb-row[aria-selected="true"]'), { block: 'center' }),
      50,
    );
}

function build(ctx, draw) {
  const s = st();
  const ps = M.profileState();
  const evsAll = M.evalAll(M.activeThreats(ps));
  const wq = M.workQueue(evsAll);
  const prog = M.progress(evsAll);
  // filter
  let evs = evsAll.filter((e) => matches(e.th, s.q));
  for (const fc of FACETS) {
    const sel = s.f[fc.k] || [];
    if (sel.length) evs = evs.filter((e) => sel.some((v) => fc.test(e, v, ps)));
  }
  if (s.queue) {
    const ids = new Set(wq[s.queue].map((e) => e.th.key));
    evs = evs.filter((e) => ids.has(e.th.key));
  }
  // View filter by the system profile: only changes what the list shows, never the work set.
  const show = ps.hasProfile && M.SHOW_FILTERS.includes(s.show) ? s.show : 'all';
  if (show !== 'all') evs = evs.filter((e) => M.matchesShow(e.th, show, ps));
  const scoreOf = (e, p) => (isRated(e, p) ? (e[p].score ?? 0) : -1);
  const sorters = {
    id: (a, b) => a.th.number - b.th.number,
    name: (a, b) => a.th.name.localeCompare(b.th.name, lang()),
    res: (a, b) => scoreOf(b, 'residual') - scoreOf(a, 'residual') || a.th.number - b.th.number,
    inh: (a, b) => scoreOf(b, 'inherent') - scoreOf(a, 'inherent') || a.th.number - b.th.number,
    todo: (a, b) =>
      Number(!(a.relevant === null || a.blocks)) - Number(!(b.relevant === null || b.blocks)) ||
      a.th.number - b.th.number,
  };
  evs.sort(sorters[s.sort] || sorters.id);
  if (!s.sel || !evsAll.some((e) => e.th.key === s.sel))
    s.sel = evs[0]?.th.key || evsAll[0]?.th.key || null;
  const selTh = s.sel ? M.threatByKey(s.sel) : null;
  const visibleKeys = evs.map((e) => e.th.key);
  const select = (k) => {
    s.sel = k;
    draw();
  };
  // From the list of AI proposals above the workbench: the detail can lie below the visible part.
  const selectAndShow = (k) => {
    select(k);
    const detail = document.querySelector('.wb-detail');
    revealHeading(detail, detail?.querySelector('h2'));
  };
  const step = (d) => {
    const list = visibleKeys.length ? visibleKeys : evsAll.map((e) => e.th.key);
    const i = list.indexOf(s.sel);
    const n = list[Math.max(0, Math.min(list.length - 1, i + d))];
    if (n) {
      s.sel = n;
      draw();
      setTimeout(() => scrollWithin(document.querySelector('.wb-row[aria-selected="true"]')), 0);
    }
  };

  const decidedText = prog.decided
    ? t('v2.risiko.nav.decidedStatus', {
        pct: prog.pct,
        decided: prog.decided,
        total: prog.total,
      })
    : t(prog.total === 1 ? 'v2.risiko.count.threatsOne' : 'v2.risiko.count.threatsOther', {
        n: prog.total,
      });
  const mmCount = M.measures().filter((m) => !M.isTerminal(m)).length;

  // ── page header
  const header = h(
    'div',
    { class: 'page-h' },
    h(
      'div',
      { class: 'stack-s' },
      h('div', { class: 'eyebrow' }, moduleName('threatAnalysis')),
      h('h1', {}, t('v2.risiko.wb.title')),
    ),
    h(
      'div',
      { class: 'row' },
      h(
        'span',
        {
          class: `pill ${wq.missing.length || wq.blocking.length ? 'warn' : 'ok'}`,
          title: M.tt('status.threatsTitle', { n: prog.decided, m: prog.total }, '')
            .replace('{n}', prog.decided)
            .replace('{m}', prog.total),
        },
        decidedText,
      ),
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          'data-probe': '',
          'aria-haspopup': 'dialog',
          'aria-expanded': 'false',
          'data-wb': 'legend',
          onclick: (ev) => openLegend(ev.currentTarget),
          title: M.formulaLong(),
        },
        icon('scale', 14),
        M.tt('threatCard.riskLevelsPrefix', {}, 'Risikostufen'),
      ),
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          'aria-haspopup': 'menu',
          'data-probe': '',
          onclick: (ev) => openCatalogMenu(ev.currentTarget, ctx),
        },
        icon('layers', 14),
        t('v2.risiko.catalog.menu'),
        M.customThreats().length
          ? h('span', { class: 'count-b' }, `+${M.customThreats().length}`)
          : null,
        icon('chevDown', 11),
      ),
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => ctx.go('massnahmen'),
        },
        icon('checkSq', 14),
        M.tt('measures.action.viewRegisterShort', {}, 'Maßnahmen-Register'),
        mmCount ? h('span', { class: 'count-b' }, String(mmCount)) : null,
      ),
      h(
        'button',
        {
          class: 'btn pri',
          type: 'button',
          onclick: () => ctx.go('risiko/auswertung'),
        },
        M.tt('threat.proceedSummary', {}, 'Zur Auswertung'),
        icon('chevron', 13),
      ),
    ),
  );

  return [
    header,
    __rkfAi.aiBanner({ select: selectAndShow }),
    h(
      'div',
      { class: 'panel rk-band' },
      profileStrip(ps, s, draw, ctx),
      queueBar(wq, prog, s, draw),
    ),
    toolbar(evsAll, evs, s, ps, draw, select),
    s.multi.length ? bulkBar(s, evs, draw) : null,
    h(
      'div',
      { class: `wb-grid${s.collapsed ? ' collapsed' : ''}` },
      s.collapsed
        ? h(
            'div',
            { class: 'wb-rail panel' },
            h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                'aria-expanded': 'false',
                'aria-controls': 'wb-listwrap',
                onclick: () => {
                  s.collapsed = false;
                  draw();
                },
              },
              icon('list', 14),
              h('span', { class: 'sr-only' }, t('v2.risiko.wb.showList')),
            ),
            h(
              'span',
              {
                class: 'wb-rail-n num',
                title: t(evs.length === 1 ? 'v2.risiko.wb.inListOne' : 'v2.risiko.wb.inListOther', {
                  n: evs.length,
                }),
              },
              String(evs.length),
            ),
            h(
              'button',
              {
                class: 'btn s ghost',
                type: 'button',
                'aria-label': t('v2.risiko.detail.prevThreat'),
                onclick: () => step(-1),
              },
              '↑',
            ),
            h(
              'button',
              {
                class: 'btn s ghost',
                type: 'button',
                'aria-label': t('v2.risiko.detail.nextThreat'),
                onclick: () => step(1),
              },
              '↓',
            ),
          )
        : listPane(evs, evsAll, s, ps, select, draw),
      h(
        'div',
        {
          class: 'wb-detail panel',
          role: 'region',
          'aria-label': t('v2.risiko.wb.detailAria'),
        },
        selTh
          ? renderDetail(selTh, ctx, { step })
          : emptyState(t('v2.risiko.wb.noSelection'), t('v2.risiko.wb.noSelectionText')),
      ),
    ),
  ];
}

// Threat selection by system profile: profile in words, recommendation split over the whole work set
// and the "show" filter. Nothing leaves the assessment; counts above the list always cover every threat.
function profileStrip(ps, s, draw, ctx) {
  if (!M.profileFeature()) return null;
  // Recommendation counts carry the meaning colour of their level (components.css .lv-*).
  const kpi = (l, n, title, lv) =>
    h(
      'span',
      { class: lv ? `rk-mk ${lv}` : 'rk-mk', title },
      lv ? h('span', { class: 'lv-dot', 'aria-hidden': 'true' }) : null,
      h('b', { class: 'num' }, String(n)),
      h('span', {}, l),
    );
  const show = ps.hasProfile && M.SHOW_FILTERS.includes(s.show) ? s.show : 'all';
  const SHOW = [
    ['all', t('systemProfile.filter.all')],
    ['recommended', t('systemProfile.filter.recommended')],
    ['relevant', t('systemProfile.filter.relevant')],
  ];
  return h(
    'div',
    {
      class: 'rk-profile',
      role: 'region',
      'aria-label': t('systemProfile.step2.title'),
    },
    h(
      'div',
      { class: 'row' },
      h('b', {}, t('systemProfile.step2.title')),
      h('span', { class: 'grow' }),
      ps.hasProfile
        ? [
            kpi(t('systemProfile.level.recommended'), ps.counts.recommended, null, 'lv-rec'),
            kpi(t('systemProfile.level.optional'), ps.counts.optional, null, 'lv-opt'),
            kpi(t('v2.sp.level.notRelevant'), ps.counts.notRelevant, null, 'lv-nr'),
            ps.counts.none
              ? kpi(t('v2.sp.level.none'), ps.counts.none, t('v2.sp.wb.noneTitle'))
              : null,
          ]
        : kpi(t('systemProfile.step2.total'), ps.total),
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          onclick: () => ctx.go('system'),
        },
        ps.hasProfile
          ? t('systemProfile.step2.editProfile')
          : t('systemProfile.step2.setProfile'),
        icon('chevron', 12),
      ),
    ),
    h(
      'p',
      { class: 'muted' },
      ps.hasProfile
        ? t('systemProfile.step2.profileText', { profile: ps.labels.join(', ') })
        : t('v2.sp.wb.noProfile', { total: ps.total }),
    ),
    ps.hasProfile
      ? h(
          'div',
          { class: 'row' },
          h('span', { class: 'muted', id: 'wb-show-l' }, t('systemProfile.step2.filter')),
          h(
            'div',
            { class: 'seg', role: 'group', 'aria-labelledby': 'wb-show-l' },
            SHOW.map(([k, l]) =>
              h(
                'button',
                {
                  type: 'button',
                  'aria-pressed': String(show === k),
                  'data-fk': `wb-show:${k}`,
                  onclick: () => {
                    s.show = k;
                    draw();
                  },
                },
                l,
              ),
            ),
          ),
          h('span', { class: 'faint' }, t('v2.sp.wb.filterNote')),
          ps.counts.higherSeverity
            ? h(
                'span',
                { class: 'rk-sev', role: 'note' },
                icon('warn', 13),
                h('span', {}, t('systemProfile.summaryHigher', { n: ps.counts.higherSeverity })),
              )
            : null,
        )
      : null,
  );
}

function queueBar(wq, prog, s, draw) {
  const done = !wq.missing.length && !wq.blocking.length;
  const doneText = !done
    ? null
    : wq.residualOpen.length
      ? M.tt('threat.review.completeResidualOpen', {}, '')
      : M.tt('threat.review.allEvaluated', {}, '');
  return h(
    'div',
    {
      class: 'rk-queue',
      role: 'group',
      'aria-label': t('v2.risiko.wb.queue'),
    },
    h('span', { class: 'eyebrow' }, t('v2.risiko.wb.queue')),
    QUEUES.map(([k, l, hint]) => {
      const n = wq[k].length;
      // Empty work-queue entries are left out (no zero chips); a selected one stays to be cleared.
      if (!n && s.queue !== k) return null;
      return h(
        'button',
        {
          class: `qchip${s.queue === k ? ' on' : ''}${n ? '' : ' zero'}${k === 'residualOpen' ? ' soft' : ''}`,
          type: 'button',
          'aria-pressed': String(s.queue === k),
          disabled: !n && s.queue !== k ? true : null,
          title: hint
            ? M.tt(hint, {}, '')
            : M.tt(
                n === 1 ? 'threat.review.residualOpenHintOne' : 'threat.review.residualOpenHint',
                { count: n },
                '',
              ).replace('{count}', n),
          onclick: () => {
            s.queue = s.queue === k ? null : k;
            draw();
          },
        },
        h('b', { class: 'num' }, String(n)),
        l,
      );
    }),
    h('span', { class: 'grow' }),
    done
      ? h(
          'span',
          { class: 'pill ok', title: M.tt('threat.review.completeHint', {}, '') },
          icon('check', 12),
          doneText,
        )
      : h(
          'span',
          { class: 'muted' },
          t('v2.risiko.wb.openUntilDone', { n: wq.blocking.length + wq.missing.length }),
        ),
    h(
      'span',
      {
        class: 'rk-phase',
        title: M.tt('threat.progressByPhase', {}, 'Fortschritt nach Phase'),
      },
      prog.phases.map((p) =>
        h(
          'span',
          { class: 'rk-ph' },
          h('small', {}, p.label),
          h(
            'span',
            { class: 'bar' },
            h('i', { css: { width: (p.total ? (p.reviewed / p.total) * 100 : 0) + '%' } }),
          ),
          h('small', { class: 'num faint' }, `${p.reviewed}/${p.total}`),
        ),
      ),
    ),
  );
}

function toolbar(evsAll, evs, s, ps, draw, select) {
  const input = h('input', {
    class: 'input',
    type: 'search',
    'data-search': '',
    'data-fk': 'wb-search',
    value: s.q,
    placeholder: t('v2.risiko.wb.searchPlh'),
    title: t('v2.risiko.wb.searchTitle'),
    'aria-label': M.tt('threat.searchAria', {}, 'Bedrohungssuche'),
    'aria-controls': 'wb-jump',
    'aria-expanded': 'false',
    role: 'combobox',
    'aria-autocomplete': 'list',
  });
  const jump = h('div', {
    class: 'rk-jump',
    id: 'wb-jump',
    role: 'listbox',
    hidden: true,
  });
  const fillJump = () => {
    const q = input.value;
    const hits = numberFirst(
      evsAll.filter((e) => matches(e.th, q)),
      q,
      (e) => e.th.number,
    );
    if (!q.trim()) {
      jump.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      return;
    }
    fill(
      jump,
      h('div', { class: 'faint rk-jump-h' }, t('v2.risiko.wb.hits', { n: hits.length })),
      hits.length
        ? hits.slice(0, 8).map((e, i) =>
            h(
              'button',
              {
                type: 'button',
                role: 'option',
                class: 'rk-jump-i',
                'aria-selected': String(i === 0),
                onmousedown: (ev) => ev.preventDefault(),
                onclick: () => {
                  s.q = '';
                  s.f = {};
                  s.show = 'all';
                  s.queue = null;
                  select(e.th.key);
                },
              },
              h('span', { class: 'mono' }, '#' + e.th.number),
              h('span', { class: 'grow' }, e.th.name),
              phaseChip(e.th.phaseId),
            ),
          )
        : h(
            'div',
            { class: 'muted' },
            M.tt('threat.searchNoResults', { query: q }, '').replace('{query}', q),
          ),
    );
    jump.hidden = false;
    input.setAttribute('aria-expanded', 'true');
  };
  let tmr;
  input.addEventListener('input', () => {
    fillJump();
    clearTimeout(tmr);
    tmr = setTimeout(() => {
      s.q = input.value;
      draw();
    }, 200);
  });
  input.addEventListener('focus', fillJump);
  setTimeout(() => {
    if (document.activeElement === input && input.value.trim()) fillJump();
  }, 0);
  input.addEventListener('blur', () =>
    setTimeout(() => {
      jump.hidden = true;
    }, 120),
  );
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      jump.hidden = true;
    }
    if (ev.key === 'Enter') {
      const first = jump.querySelector('.rk-jump-i');
      if (first) first.click();
    }
    if (ev.key === 'ArrowDown') {
      const first = jump.querySelector('.rk-jump-i');
      if (first) {
        ev.preventDefault();
        first.focus();
      }
    }
  });
  jump.addEventListener('keydown', (ev) => {
    const items = [...jump.querySelectorAll('.rk-jump-i')];
    const i = items.indexOf(document.activeElement);
    if (ev.key === 'ArrowDown') {
      ev.preventDefault();
      items[Math.min(items.length - 1, i + 1)]?.focus();
    }
    if (ev.key === 'ArrowUp') {
      ev.preventDefault();
      (i <= 0 ? input : items[i - 1]).focus();
    }
    if (ev.key === 'Escape') {
      input.focus();
      jump.hidden = true;
    }
  });
  const active = FACETS.filter((fc) => (s.f[fc.k] || []).length);
  const anyFilter = active.length || s.q || s.queue || (ps.hasProfile && s.show !== 'all');
  return h(
    'div',
    {
      class: 'rk-toolbar',
      role: 'search',
    },
    h(
      'div',
      { class: 'rk-search' },
      icon('search', 14),
      input,
      s.q
        ? h(
            'button',
            {
              class: 'btn ghost icon s',
              type: 'button',
              'aria-label': M.tt('threat.searchClear', {}, 'Bedrohungssuche löschen'),
              onclick: () => {
                s.q = '';
                draw();
              },
            },
            icon('x', 12),
          )
        : null,
      jump,
    ),
    h(
      'span',
      {
        class: 'row-nw rk-facets',
        'aria-label': M.tt('threat.filter.aria', {}, 'Bedrohungen filtern'),
      },
      icon('filter', 13),
      FACETS.map((fc) =>
        facetButton(
          fc.l,
          fc.opts().map((o) => ({ ...o, n: evsAll.filter((e) => fc.test(e, o.v, ps)).length })),
          s.f[fc.k] || [],
          (next) => {
            s.f[fc.k] = next;
            draw();
          },
          { hint: fc.hint?.() },
        ),
      ),
    ),
    h(
      'label',
      { class: 'row-nw' },
      h('span', { class: 'muted' }, t('v2.risiko.wb.sort')),
      h(
        'select',
        {
          class: 'input s',
          onchange: (e) => {
            s.sort = e.target.value;
            draw();
          },
        },
        SORTS.map(([v, l]) => h('option', { value: v, selected: s.sort === v ? true : null }, l)),
      ),
    ),
    anyFilter
      ? h(
          'button',
          {
            class: 'btn s ghost',
            type: 'button',
            onclick: () => {
              s.q = '';
              s.f = {};
              s.show = 'all';
              s.queue = null;
              draw();
            },
          },
          t('v2.risiko.wb.showAll'),
        )
      : null,
  );
}

function bulkBar(s, evs, draw) {
  const keys = s.multi.filter((k) => M.threatByKey(k));
  const m = M.model();
  const sAxis = M.EV.sharedAxisKeys(m).map((k) => M.EV.axisByKey(m, k))[0];
  const bar = h(
    'div',
    {
      class: `rk-bulk${keys.length ? ' on' : ''}`,
      role: 'toolbar',
      'aria-label': t('v2.risiko.wb.bulkActions'),
    },
    h(
      'b',
      {},
      keys.length ? t('v2.risiko.wb.selected', { n: keys.length }) : t('v2.risiko.wb.multiSelect'),
    ),
    h(
      'button',
      {
        class: 'btn s',
        type: 'button',
        onclick: () => {
          s.multi = evs.map((e) => e.th.key);
          draw();
        },
      },
      t('v2.risiko.wb.selectAllVisible', { n: evs.length }),
    ),
    keys.length
      ? [
          h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              onclick: () =>
                bulkWrite(
                  keys,
                  (en) => M.TH.withRelevant(en, true),
                  t(
                    keys.length === 1
                      ? 'v2.risiko.wb.markedRelevantOne'
                      : 'v2.risiko.wb.markedRelevantOther',
                    { n: keys.length },
                  ),
                ),
            },
            t('v2.risiko.wb.relevant'),
          ),
          h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              'data-probe': '',
              onclick: () => bulkNotRelevant(keys),
            },
            t('v2.risiko.wb.notRelevantMenu'),
          ),
          sAxis
            ? h(
                'label',
                { class: 'row-nw' },
                h('span', {}, t('v2.risiko.wb.setAxis', { axis: M.axisLabel(sAxis) })),
                h(
                  'select',
                  {
                    class: 'input s',
                    'aria-label': t('v2.risiko.wb.setProtectionAria'),
                    onchange: (e) => {
                      if (e.target.value === '') return;
                      const v = Number(e.target.value);
                      bulkWrite(
                        keys,
                        (en) => M.EV.withPanelAxisValue(en, 'inherent', sAxis.key, v, m),
                        M.tt('toast.globalProtApplied', {}, 'Globaler Schutzbedarf angewendet') +
                          ` (${keys.length})`,
                      );
                      e.target.value = '';
                    },
                  },
                  h(
                    'option',
                    { value: '' },
                    M.tt('threat.applyToAllChoose', {}, 'Schutzbedarf wählen'),
                  ),
                  sAxis.levels.map((l) =>
                    h('option', { value: l.value }, `${l.value} (${M.levelText(l)})`),
                  ),
                ),
              )
            : null,
          h(
            'button',
            {
              class: 'btn s ghost',
              type: 'button',
              onclick: () => {
                s.multi = [];
                draw();
              },
            },
            t('v2.risiko.wb.clearSelection'),
          ),
        ]
      : h('span', { class: 'faint' }, t('v2.risiko.wb.bulkHint')),
  );
  return bar;
}
function bulkWrite(keys, fn, msg) {
  const before = M.snapshot('assessments');
  store.update('assessments', (a) => {
    a = a || {};
    for (const k of keys) {
      const cur = M.TH.normalizeEntry(M.TH.readThreatEntry(a, k) || M.TH.blankEntry());
      a[k] = fn(cur);
    }
    return a;
  });
  toast(msg, { undo: M.undoAssessments(before), kind: 'success' });
}
function bulkNotRelevant(keys) {
  let note = '';
  dialog({
    title: t(keys.length === 1 ? 'v2.risiko.wb.markNrTitleOne' : 'v2.risiko.wb.markNrTitleOther', {
      n: keys.length,
    }),
    sub: t('v2.risiko.wb.markNrSub'),
    body: h(
      'div',
      { class: 'field' },
      h(
        'label',
        { for: 'bnr' },
        M.tt('threat.nonRelevantJustification', {}, 'Optionale Begründung zur Nicht-Relevanz'),
      ),
      h('textarea', {
        class: 'input',
        id: 'bnr',
        placeholder: M.tt('threat.nonRelevantPlaceholder', {}, ''),
        oninput: (e) => {
          note = e.target.value;
        },
      }),
    ),
    actions: [
      { label: t('v2.risiko.action.cancel') },
      {
        label: t('v2.risiko.wb.markNr'),
        primary: true,
        run: () =>
          bulkWrite(
            keys,
            (en) => {
              let x = M.TH.withRelevant(en, false);
              if (note.trim()) x = M.TH.withNonRelevanceJustification(x, note.trim());
              return x;
            },
            t(keys.length === 1 ? 'v2.risiko.wb.markedNrOne' : 'v2.risiko.wb.markedNrOther', {
              n: keys.length,
            }),
          ),
      },
    ],
  });
}

function listPane(evs, evsAll, s, ps, select, draw) {
  const list = h('div', {
    class: 'wb-list panel',
    role: 'listbox',
    'aria-label': t('v2.risiko.nav.threats'),
    'aria-multiselectable': 'true',
  });
  if (!evs.length) {
    list.append(
      h(
        'div',
        {},
        emptyState(
          t('v2.risiko.wb.noMatch'),
          s.q
            ? M.tt('threat.searchNoResults', { query: s.q }, '').replace('{query}', s.q)
            : t('v2.risiko.wb.noMatchFilters'),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                s.q = '';
                s.f = {};
                s.show = 'all';
                s.queue = null;
                draw();
              },
            },
            t('v2.risiko.wb.resetFilters'),
          ),
        ),
      ),
    );
    return list;
  }
  const rows = evs.map((e) => {
    const th = e.th;
    const on = th.key === s.sel;
    const multi = s.multi.includes(th.key);
    const linked = M.linkedForThreat(th.number).length;
    const relIcon =
      e.relevant === true
        ? e.status === 'assessed'
          ? 'check'
          : 'radar'
        : e.relevant === false
          ? 'x'
          : 'help';
    return h(
      'div',
      {
        class: `wb-row${on ? ' on' : ''}${multi ? ' multi' : ''}${th.custom ? ' custom' : ''}`,
        role: 'option',
        'aria-selected': String(on),
        'aria-checked': String(multi),
        tabindex: on ? '0' : '-1',
        'data-fk': 'row:' + th.key,
        'data-key': th.key,
        // No aria-label: the accessible name is the visible text of the row (number, name, rating
        // or relevance, recommendation, phase), so what is read out matches what is shown.
        onclick: (ev) => {
          if (ev.target.closest('.wb-check')) {
            s.multi = multi ? s.multi.filter((k) => k !== th.key) : [...s.multi, th.key];
            draw();
            return;
          }
          select(th.key);
        },
      },
      h(
        'span',
        { class: `wb-check${multi ? ' on' : ''}`, 'aria-hidden': 'true' },
        multi ? icon('check', 10) : null,
      ),
      h(
        'span',
        {
          class: `wb-st st-${e.relevant === true ? (e.blocks ? 'open' : e.status === 'assessed' ? 'ok' : 'part') : e.relevant === false ? 'na' : 'none'}`,
          'aria-hidden': 'true',
        },
        icon(relIcon, 11),
      ),
      h(
        'span',
        { class: 'wb-main' },
        h(
          'span',
          { class: 'wb-l1' },
          h('span', { class: 'mono wb-id' }, '#' + th.number),
          h('span', { class: 'wb-name' }, th.name),
          h('span', { class: 'wb-right' }, flow(e)),
        ),
        h(
          'span',
          { class: 'wb-meta' },
          th.custom
            ? h('span', { class: 'badge custom' }, M.tt('catalog.custom', {}, 'Benutzerdefiniert'))
            : null,
          profileBadge(th, ps),
          h('span', { class: 'faint grow' }, M.phaseGroupText(th)),
          e.relevant === true && (linked || e.planned.length)
            ? h(
                'span',
                {
                  class: 'chip',
                  title: t('v2.risiko.wb.plannedChipRegister', {
                    planned: e.planned.length,
                    linked,
                  }),
                },
                icon('checkSq', 11),
                String(linked || e.planned.length),
              )
            : null,
        ),
      ),
    );
  });
  list.append(...rows);
  list.addEventListener('keydown', (ev) => {
    const row = ev.target.closest('.wb-row');
    if (!row) return;
    const i = rows.indexOf(row);
    const key = ev.key.toLowerCase();
    let to = null;
    if (ev.key === 'ArrowDown' || (key === 'j' && !ev.ctrlKey && !ev.metaKey && !ev.altKey))
      to = i + 1;
    else if (ev.key === 'ArrowUp' || (key === 'k' && !ev.ctrlKey && !ev.metaKey && !ev.altKey))
      to = i - 1;
    else if (ev.key === 'Home') to = 0;
    else if (ev.key === 'End') to = rows.length - 1;
    else if (ev.key === ' ') {
      ev.preventDefault();
      const k = row.dataset.key;
      s.multi = s.multi.includes(k) ? s.multi.filter((x) => x !== k) : [...s.multi, k];
      draw();
      return;
    } else if (ev.key === 'Enter') {
      ev.preventDefault();
      document.querySelector('.wb-detail .rk-secnav button')?.focus();
      return;
    }
    if (to == null) return;
    ev.preventDefault();
    const r = rows[Math.max(0, Math.min(rows.length - 1, to))];
    select(r.dataset.key);
    // At once: a key pressed right after the arrow already belongs to the new row.
    const n = document.querySelector('.wb-row[aria-selected="true"]');
    n?.focus({ preventScroll: true });
    scrollWithin(n);
  });
  const lh = h(
    'div',
    { class: 'wb-lh' },
    h(
      'button',
      {
        class: 'btn s ghost icon',
        type: 'button',
        'aria-expanded': 'true',
        'aria-controls': 'wb-listwrap',
        title: t('v2.risiko.wb.collapseTitle'),
        onclick: () => {
          s.collapsed = true;
          draw();
        },
      },
      icon('chevron', 12, 'flip'),
      h('span', { class: 'sr-only' }, t('v2.risiko.wb.collapse')),
    ),
    h(
      'span',
      { class: 'muted num' },
      t('v2.risiko.cmp.visibleOf', { n: evs.length, total: evsAll.length }),
    ),
    h('span', { class: 'grow' }),
    s.multi.length
      ? null
      : h(
          'button',
          {
            class: 'btn s ghost',
            type: 'button',
            title: t('v2.risiko.wb.selectAllTitle'),
            onclick: () => {
              s.multi = evs.map((e) => e.th.key);
              draw();
            },
          },
          icon('checkSq', 12),
          t('v2.risiko.wb.selectAll'),
        ),
  );
  // Keyboard help on demand (not permanently on screen).
  const KEYS = [
    [t('v2.risiko.keys.upDownKey'), t('v2.risiko.keys.upDown')],
    [t('v2.risiko.keys.spaceKey'), t('v2.risiko.keys.space')],
    [t('v2.risiko.keys.enterKey'), t('v2.risiko.keys.enter')],
    [t('v2.risiko.keys.scaleKey'), t('v2.risiko.keys.scale')],
    [t('v2.risiko.keys.areaKey'), t('v2.risiko.keys.area')],
    [t('v2.risiko.keys.saveKey'), t('v2.risiko.keys.save')],
    [t('v2.risiko.keys.searchKey'), t('v2.risiko.keys.search')],
    ['?', t('v2.risiko.keys.help')],
    [t('v2.risiko.keys.escKey'), t('v2.risiko.keys.esc')],
  ];
  lh.append(
    h(
      'button',
      {
        class: 'btn s ghost',
        type: 'button',
        'data-probe': '',
        'aria-haspopup': 'dialog',
        'aria-expanded': 'false',
        'data-wb': 'keys',
        title: t('v2.risiko.keys.title'),
        onclick: (ev) =>
          popover(
            ev.currentTarget,
            h(
              'div',
              { class: 'stack-s', role: 'dialog', 'aria-label': t('v2.risiko.keys.title') },
              h('b', {}, t('v2.risiko.keys.heading')),
              h(
                'dl',
                { class: 'kv wb-keys' },
                KEYS.map(([k, l]) => [h('dt', {}, h('kbd', {}, k)), h('dd', {}, l)]),
              ),
            ),
            { width: 340 },
          ),
      },
      t('v2.risiko.keys.heading'),
    ),
  );
  // Gaps in the numbering are explained where they show: merged threats keep their number.
  const gapNote = M.retiredThreats().length
    ? h('p', { class: 'faint wb-gapnote', 'data-wb': 'gap-note' }, t('v2.risiko.wb.numberGaps'))
    : null;
  return h('div', { class: 'wb-listwrap', id: 'wb-listwrap' }, lh, list, gapNote);
}
