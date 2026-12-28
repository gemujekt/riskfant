// massnahmen: Maßnahmen-Register across all modules. Model, transitions, guards, overdue: shared
// measure-model.js. Display rule: "Umgesetzt" past the date shows "Wirksamkeitsprüfung fällig".
import { h, icon, clear, fmtDate } from '../../lib/dom.js';
import { afterPress } from '../../lib/focus.js';
import { moduleNamePairs } from '../../lib/module-names.js';
import { store } from '../../lib/store.js';
import { registry } from '../../lib/registry.js';
import { toast } from '../../shell/services.js';
import * as M from './model.js';
import { OVERDUE_TONE, countEvidence, overdueTone } from './measure-counts.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import { facts, oversight } from '../../lib/oversight.js';
import { currentEvidence } from '../../../oversight/evidence.js';
import { buildMeasureListCsvRows, formatMeasureDate } from '../../../export/measure-report-tabular.js';
import { buildFilename, resolveExportAssessmentId } from '../../../export/utils.js';
import { exportFileLabel } from '../../../export/export-file-names.js';
import { measureLinkName } from '../../../measures/measure-link-name.js';
import { pill, preserve, emptyState, kpiGrid, kpiTile, markRequired, revealHeading, unknownTarget } from './ui.js';
import {
  draftOf,
  editField,
  hasDraftInput,
  hasEditInput,
  hasFormInput,
  hasStatusInput,
  measureInput,
} from './measure-input.js';
import { emptyText } from '../../lib/empty.js';
import { implementedAgain } from '../nachweise/actions.js';
import { CSV_KEYS, csvText, evidenceCells } from '../nachweise/csv.js';
import {
  evidenceSection,
  focusCheck,
  openCheck,
  statePill,
} from '../nachweise/panel.js';
import {
  EVIDENCE_FILTERS,
  carriedReductions,
  compareByReduction,
  confirmedWithoutEvidence,
  evidenceStates,
  matchesEvidence,
} from '../nachweise/rules.js';

const ui = () =>
  store.ui('risiko.mr', () => ({
    status: 'active',
    origin: 'all',
    system: '',
    assessment: '',
    sort: 'default',
    q: '',
    overdue: false,
    evidence: 'all',
    kpi: null,
    // The evidence filter has set the status filter from "active" to "all".
    widened: false,
    sel: null,
    openItems: false,
    dup: null,
    // Compared files by record of the evidence (modules/nachweise/panel.js).
    fileChecks: {},
  }));
const NO_FILTER = {
  status: 'active',
  origin: 'all',
  system: '',
  assessment: '',
  q: '',
  overdue: false,
  evidence: 'all',
  kpi: null,
  widened: false,
};
const PRIO = { high: 0, medium: 1, low: 2 };
// Entries written in this interface store the actor "Sie" (data value); the display follows the language.
const actorName = (a) => (a === 'Sie' ? t('v2.risiko.mr.you') : a);
const STATUS_CLS = {
  open: 'neutral',
  planned: 'info',
  in_progress: 'info',
  implemented: 'ok',
  verified: 'ok',
  deferred: 'warn',
  rejected: 'neutral',
  risk_accepted: 'warn',
};

// The shared dictionary labels the system reference "KI-Inventar-Objekt"; the interface has no AI
// inventory, so it calls the same field "System".
function systemFieldLabel() {
  return t('v2.risiko.mr.systemField');
}

// System and assessment references are internal identifiers ("APP-FINAGENT-DE"): the open system shows
// its name instead; measure numbers drop the internal prefix of the learning example ("DEMO-").
function refName(v) {
  const d = store.doc || {};
  const sys = d.system || {};
  const pr = d.project || {};
  const ids = [sys.appId, pr.appId, sys.id, pr.id].filter(Boolean);
  return v && ids.includes(v) ? sys.name || pr.name || v : v;
}
const measureNo = (id) => String(id || '').replace(/^DEMO-/, '');

// Overdue keeps the shared counting rule; an implemented measure that is overdue is waiting for its
// effectiveness review, so its pill says so instead of a bare "overdue" next to "implemented".
function overduePill(m) {
  return pill(
    M.verificationDue(m) ? OVERDUE_TONE.review : OVERDUE_TONE.open,
    M.verificationDue(m)
      ? t('v2.risiko.mr.verifyOverdue')
      : M.tt('measures.status.overdue', {}, 'Überfällig'),
  );
}

// Evidence state of every measure and the facts it rests on, once per drawing.
function evidenceOf() {
  const f = facts();
  const block = oversight();
  const byId = new Map(f.measures.map((m) => [m.id, m]));
  const states = evidenceStates(block, f);
  return {
    state: (m) => states.get(m.id),
    unrecorded: (m) => confirmedWithoutEvidence(block, m),
    reductions: (m) => carriedReductions(byId.get(m.id), f),
    byReduction: (a, b) => compareByReduction(byId.get(a.id), byId.get(b.id), f),
  };
}
// The pill of the evidence stands next to the status where the status does not say it already.
function evidencePill(m, ev, overdue) {
  const state = ev.state(m);
  if (ev.unrecorded(m) && state === 'effective')
    return pill('neutral', t('v2.nachweise.unrecorded'));
  if (['inactive', 'pending', 'effective'].includes(state) || (state === 'open' && overdue))
    return null;
  return statePill(state);
}

function defaultSort(a, b) {
  return (
    M.MM.MEASURE_STATUSES.indexOf(a.status) - M.MM.MEASURE_STATUSES.indexOf(b.status) ||
    (PRIO[a.priority] ?? 3) - (PRIO[b.priority] ?? 3) ||
    String(a.dueDate || '9999').localeCompare(String(b.dueDate || '9999')) ||
    M.titleOf(a).localeCompare(M.titleOf(b), lang()) ||
    a.id.localeCompare(b.id)
  );
}
function filtered(all, u, ev) {
  let l = all;
  if (u.status === 'active') l = l.filter((m) => !M.isTerminal(m));
  else if (u.status !== 'all') l = l.filter((m) => m.status === u.status);
  if (u.origin !== 'all') l = l.filter((m) => M.originOf(m) === u.origin);
  if (u.system) l = l.filter((m) => m.systemId === u.system);
  if (u.assessment) l = l.filter((m) => m.assessmentId === u.assessment);
  if (u.q.trim()) {
    const q = u.q.trim().toLowerCase();
    l = l.filter((m) =>
      `${m.title} ${M.titleOf(m)} ${m.description || ''}`.toLowerCase().includes(q),
    );
  }
  if (u.overdue) l = l.filter(M.displayOverdue);
  if (u.evidence !== 'all') l = l.filter((m) => matchesEvidence(ev.state(m), u.evidence));
  if (u.kpi === 'verify') l = l.filter(M.verificationDue);
  if (u.kpi === 'pending') l = l.filter(M.isPending);
  if (u.kpi === 'closedOther') l = l.filter((m) => M.isTerminal(m) && m.status !== 'verified');
  const s =
    {
      default: defaultSort,
      due: (a, b) =>
        (a.dueDate ? 0 : 1) - (b.dueDate ? 0 : 1) ||
        String(a.dueDate).localeCompare(String(b.dueDate)),
      title: (a, b) => M.titleOf(a).localeCompare(M.titleOf(b), lang()),
      updated: (a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')),
      reduction: (a, b) => ev.byReduction(a, b) || defaultSort(a, b),
    }[u.sort] || defaultSort;
  return [...l].sort(s);
}

export function renderMassnahmen(el, ctx) {
  const root = h('div', { class: 'page rk-mr' });
  el.append(root);

  if (ctx.params.m && !M.measures().some((m) => m.id === ctx.params.m))
    unknownTarget(ctx, 'massnahmen', 'm', 'v2.risiko.mr.unknownMeasure');
  if (ctx.params.m) ui().sel = ctx.params.m;
  // Entry of other views to the measures without valid evidence: massnahmen?nachweis=unproven
  if (EVIDENCE_FILTERS.includes(ctx.params.nachweis))
    Object.assign(ui(), NO_FILTER, {
      status: 'all',
      evidence: ctx.params.nachweis,
      sort: 'reduction',
      sel: ctx.params.m || null,
    });
  // List and detail scroll on their own: the list keeps its position, the detail only while the same
  // measure stays selected (another measure starts at its top).
  let drawnSel = ui().sel;
  const draw = () => {
    const keep = ui().sel === drawnSel ? ['.mr-list', '.mr-detail'] : ['.mr-list'];
    drawnSel = ui().sel;
    preserve(root, keep, () => {
      clear(root);
      root.append(...build(ctx, draw).filter(Boolean));
      linkFieldLabels(root);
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
}

// Every form field is a .field with one label and one control. A label without a for= is tied to
// its control here, so assistive technology announces each field by its visible label.
let fieldSeq = 0;
function linkFieldLabels(scope) {
  for (const field of scope.querySelectorAll('.field')) {
    const label = field.querySelector(':scope > label:not([for])');
    const controls = field.querySelectorAll('input, select, textarea');
    if (!label || controls.length !== 1) continue;
    const control = controls[0];
    if (!control.id) control.id = `mr-f-${++fieldSeq}`;
    label.htmlFor = control.id;
  }
}

function build(ctx, draw) {
  const u = ui();
  const input = measureInput();
  const all = M.measures();
  const ev = evidenceOf();
  const list = filtered(all, u, ev);
  if (!u.sel || !all.some((m) => m.id === u.sel)) u.sel = list[0]?.id || null;
  const sel = all.find((m) => m.id === u.sel) || null;
  // One counting rule for tile, filter, pills and PDF (measure-counts.js): the overdue figure is
  // implementation overdue plus effectiveness review overdue (shared rule), the review part named below
  // the number and coloured like everywhere else (OVERDUE_TONE).
  const f = M.measureFigures();
  const k = {
    open: f.open,
    prog: f.inProgress,
    impl: f.implemented,
    over: f.overdue,
    verify: f.reviewOverdue,
    verified: f.verified,
    closedOther: f.closedOther,
  };
  const proof = countEvidence(
    all.map((m) => ({ state: ev.state(m), unrecorded: ev.unrecorded(m) })),
  );
  const setKpi = (patch) => {
    Object.assign(u, { status: 'active', overdue: false, evidence: 'all', kpi: null }, patch);
    draw();
  };
  const kpi = (l, n, patch, cls, pressed, extra, hint) =>
    kpiTile({
      value: n,
      label: l,
      cls,
      pressed,
      extra,
      hint,
      onclick: () => setKpi(pressed ? {} : patch),
    });
  const mods = moduleNamePairs()
    // Non-breaking hyphens: a module name never breaks at its hyphen inside running text.
    .map(([, l]) => l.replace(/-/g, '\u2011'));
  const header = h(
    'div',
    { class: 'page-h' },
    h(
      'div',
      { class: 'stack-s' },
      // Area line as in every other view; the way back is the navigation and the browser history.
      h('div', { class: 'eyebrow' }, t('v2.risiko.mr.governance')),
      h('h1', {}, t('v2.risiko.nav.measuresRegister')),
      h(
        'p',
        {},
        t('v2.risiko.mr.intro', {
          modules: mods.join(', ').replace(/, ([^,]*)$/, ` ${t('v2.risiko.mr.and')} $1`),
        }),
      ),
    ),
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: `btn${u.openItems ? ' pri' : ''}`,
          type: 'button',
          'aria-expanded': String(u.openItems),
          onclick: () => {
            u.openItems = !u.openItems;
            if (!hasFormInput()) input.form = null;
            draw();
          },
        },
        icon('list', 14),
        M.tt('measures.openItems.action', {}, 'Aus offenen Prüfpunkten'),
      ),
      h(
        'button',
        {
          class: `btn${input.form ? ' pri' : ''}`,
          type: 'button',
          id: 'mr-create',
          'aria-expanded': String(Boolean(input.form)),
          onclick: () => {
            // A form with input stays open; "Cancel" in the form discards it.
            if (!hasFormInput()) input.form = input.form ? null : {};
            u.openItems = false;
            u.dup = null;
            draw();
            focusId(input.form ? 'mf-t' : 'mr-create');
          },
        },
        icon('plus', 14),
        M.tt('measures.action.create', {}, 'Maßnahme anlegen'),
      ),
    ),
  );

  const kpis = kpiGrid(
    kpi(
      t('v2.risiko.mr.kpiOpen'),
      k.open,
      { kpi: 'pending' },
      k.open ? 'tone-warn' : '',
      u.kpi === 'pending',
    ),
    kpi(
      t('v2.risiko.mr.kpiInProgress'),
      k.prog,
      { status: 'in_progress' },
      k.prog ? 'tone-info' : '',
      u.status === 'in_progress',
    ),
    kpi(
      t('v2.risiko.mr.kpiImplemented'),
      k.impl,
      { status: 'implemented' },
      k.verify ? `tone-${OVERDUE_TONE.review}` : '',
      u.status === 'implemented' && !u.kpi,
      null,
      t('v2.risiko.mr.kpiImplementedHint'),
    ),
    kpi(
      M.tt('measures.status.overdue', {}, 'Überfällig'),
      k.over,
      { overdue: true },
      // Never green while anything (also an effectiveness review) is overdue.
      overdueTone(f) ? `tone-${overdueTone(f)}` : all.length ? 'tone-ok' : '',
      u.overdue && !u.kpi,
      k.verify ? h('small', {}, t('v2.risiko.mr.kpiVerify', { n: k.verify })) : null,
      t('v2.risiko.mr.kpiOverdueHint'),
    ),
    kpi(
      t('v2.risiko.mr.kpiVerified'),
      k.verified,
      { status: 'verified' },
      k.verified ? 'tone-ok' : '',
      u.status === 'verified',
      proof.unrecorded
        ? h('small', {}, t('v2.nachweise.kpi.unrecorded', { n: proof.unrecorded }))
        : null,
    ),
    // Results that need attention appear with the first one.
    ...['gaps', 'due']
      .filter((id) => proof[id] || u.evidence === id)
      .map((id) =>
        kpi(
          t(`v2.nachweise.kpi.${id}`),
          proof[id],
          { status: 'all', evidence: id },
          proof[id] ? (id === 'gaps' ? 'tone-bad' : 'tone-warn') : '',
          u.evidence === id,
          null,
          t(`v2.nachweise.kpi.${id}Hint`),
        ),
      ),
    kpi(
      t('v2.risiko.mr.kpiClosedOther'),
      k.closedOther,
      { status: 'all', kpi: 'closedOther' },
      '',
      u.kpi === 'closedOther',
    ),
    kpi(
      M.tt('measures.metrics.total', {}, 'Maßnahmen gesamt'),
      all.length,
      { status: 'all' },
      '',
      u.status === 'all' && !u.kpi && u.evidence === 'all',
    ),
  );

  // governance + plausibility notices
  const gov = store.doc.project?.governance;
  const govNotice = gov?.diverged
    ? h(
        'div',
        { class: 'callout warn' },
        icon('warn', 14),
        h(
          'div',
          { class: 'stack-s' },
          M.tt('measures.governance.diverged', {}, ''),
          h(
            'label',
            { class: 'check' },
            h('input', { type: 'checkbox', id: 'gov-casc' }),
            M.tt('measures.governance.alsoUpdateMeasures', {}, ''),
          ),
          h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              onclick: () => toast(M.tt('measures.governance.cascadeNone', {}, '')),
            },
            M.tt('measures.governance.adopt', {}, 'Aktuelle Verantwortlichkeiten übernehmen'),
          ),
        ),
      )
    : null;
  const evs = M.evalAll().filter((e) => e.relevant === true);
  const plaus = M.NP.detectNettoPlausibilityFindings(
    evs.map((e) => ({
      threatId: e.th.number,
      inherentStatus: e.inherent.status,
      residualStatus: e.residual.status,
      inherentScore: e.inherent.score,
      residualScore: e.residual.score,
      plannedItems: e.planned,
    })),
    all,
  );
  const plausBox = plaus.length
    ? h(
        'details',
        { class: 'disc' },
        h(
          'summary',
          {},
          M.tt('measures.plausibility.heading', {}, ''),
          h('span', { class: 'count-b' }, String(plaus.length)),
        ),
        h(
          'div',
          { class: 'disc-b stack-s' },
          plaus.map((f) =>
            h(
              'div',
              { class: 'row' },
              icon('warn', 13),
              h(
                'span',
                { class: 'grow' },
                M.tt(
                  f.type === 'netto_reduced_without_measure'
                    ? 'measures.plausibility.nettoReducedWithoutMeasure'
                    : f.type === 'netto_reduced_only_planned'
                      ? 'measures.plausibility.nettoReducedOnlyPlanned'
                      : 'measures.plausibility.measureVerifiedWithoutNettoEffect',
                  { threatId: f.threatId },
                  '',
                ).replace('{threatId}', f.threatId),
              ),
              h(
                'button',
                {
                  class: 'btn s',
                  type: 'button',
                  onclick: () => {
                    store.ui('risiko.wb', {}).sel = String(f.threatId);
                    ctx.go('risiko/bedrohungen');
                  },
                },
                t('v2.risiko.mr.toThreat'),
              ),
            ),
          ),
        ),
      )
    : null;

  // filters
  const systems = [...new Set(all.map((m) => m.systemId).filter(Boolean))];
  const assessments = [...new Set(all.map((m) => m.assessmentId).filter(Boolean))];
  // Each filter label is tied to its select (accessible name), with an id that is stable across redraws.
  let filterNo = 0;
  const filterId = () => `mr-filter-${(filterNo += 1)}`;
  const sel_ = (label, value, opts, on, id = filterId()) =>
    h(
      'div',
      { class: 'field' },
      h('label', { for: id }, label),
      h(
        'select',
        { class: 'input s', id, onchange: (e) => on(e.target.value) },
        opts.map(([v, l]) => h('option', { value: v, selected: value === v ? true : null }, l)),
      ),
    );
  const combo = (label, value, values, on, disabledText) => {
    const counts = Object.fromEntries(
      values.map((v) => [v, all.filter((m) => m.systemId === v || m.assessmentId === v).length]),
    );
    const id = filterId();
    return h(
      'div',
      { class: 'field rk-combo' },
      h('label', { for: id }, label),
      h(
        'select',
        {
          class: 'input s',
          id,
          disabled: values.length ? null : true,
          title: values.length ? null : disabledText,
          onchange: (e) => on(e.target.value),
        },
        h('option', { value: '' }, M.tt('measures.filter.all', {}, 'Alle')),
        values.map((v) =>
          h(
            'option',
            { value: v, selected: value === v ? true : null },
            `${refName(v)} (${counts[v]})`,
          ),
        ),
      ),
    );
  };
  const visibleCount = M.tt(
    'measures.list.visibleCount',
    { visible: list.length, total: all.length },
    '',
  )
    .replace('{visible}', list.length)
    .replace('{total}', all.length);
  const filters = h(
    'div',
    { class: 'mr-filters panel pad', role: 'search' },
    sel_(
      M.tt('measures.field.status', {}, 'Status'),
      u.status,
      [
        ['active', M.tt('measures.filter.active', {}, 'Aktiv')],
        ['all', M.tt('measures.filter.all', {}, 'Alle')],
        ...M.MM.MEASURE_STATUSES.map((s) => [s, M.statusName(s)]),
      ],
      (v) => {
        u.status = v;
        u.kpi = null;
        u.widened = false;
        draw();
      },
    ),
    sel_(
      M.tt('measures.field.origin', {}, 'Herkunft'),
      u.origin,
      [
        ['all', M.tt('measures.filter.all', {}, 'Alle')],
        ...M.MM.MEASURE_ORIGIN_TYPES.map((o) => [o, M.originName(o)]),
        ...(all.some((m) => M.originOf(m) === 'profile')
          ? [['profile', M.originName('profile')]]
          : []),
      ],
      (v) => {
        u.origin = v;
        draw();
      },
    ),
    systems.length
      ? combo(systemFieldLabel(), u.system, systems, (v) => {
          u.system = v;
          draw();
        })
      : null,
    assessments.length
      ? combo(
          M.tt('measures.field.assessment', {}, 'Assessment'),
          u.assessment,
          assessments,
          (v) => {
            u.assessment = v;
            const m0 = all.find((m) => m.assessmentId === v);
            if (m0?.systemId) u.system = m0.systemId;
            draw();
          },
        )
      : null,
    sel_(
      t('v2.nachweise.filter.label'),
      u.evidence,
      EVIDENCE_FILTERS.map((x) => [x, t(`v2.nachweise.filter.${x}`)]),
      (v) => {
        // Measures with a confirmed effectiveness are completed, so "active" would hide them.
        const widen = v !== 'all' && u.status === 'active';
        if (widen) u.status = 'all';
        else if (v === 'all' && u.widened) u.status = 'active';
        Object.assign(u, { evidence: v, kpi: null, widened: widen || (u.widened && v !== 'all') });
        draw();
      },
      'mr-filter-evidence',
    ),
    sel_(
      M.tt('measures.field.sort', {}, 'Sortierung'),
      u.sort,
      [
        ['default', M.tt('measures.sort.default', {}, '')],
        ['due', M.tt('measures.sort.dueDate', {}, '')],
        ['title', M.tt('measures.sort.title', {}, '')],
        ['updated', M.tt('measures.sort.updatedAt', {}, '')],
        ['reduction', t('v2.nachweise.sort.reduction')],
      ],
      (v) => {
        u.sort = v;
        draw();
      },
    ),
    h(
      'div',
      { class: 'field', css: { flex: '1 1 200px' } },
      h('label', { for: 'mr-q' }, M.tt('measures.filter.search', {}, 'Suche')),
      h('input', {
        class: 'input s',
        id: 'mr-q',
        type: 'search',
        'data-fk': 'mr-q',
        value: u.q,
        placeholder: M.tt('measures.filter.searchMeasuresPlaceholder', {}, ''),
        css: { width: '100%' },
        oninput: (e) => {
          u.q = e.target.value;
          clearTimeout(filters._t);
          filters._t = setTimeout(draw, 160);
        },
      }),
    ),
    h(
      'label',
      { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: u.overdue ? true : null,
        onchange: (e) => {
          u.overdue = e.target.checked;
          draw();
        },
      }),
      M.tt('measures.status.overdue', {}, 'Überfällig'),
    ),
    h(
      'div',
      { class: 'mr-factions' },
      h('span', { class: 'muted num' }, visibleCount),
      h('span', { class: 'grow' }),
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          onclick: () => {
            Object.assign(u, NO_FILTER);
            draw();
          },
        },
        M.tt('measures.action.resetFilters', {}, 'Filter zurücksetzen'),
      ),
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          title:
            list.length === all.length
              ? M.tt('measures.export.scopeAll', { total: all.length }, '').replace(
                  '{total}',
                  all.length,
                )
              : M.tt(
                  'measures.export.scopeFiltered',
                  { visible: list.length, total: all.length },
                  '',
                )
                  .replace('{visible}', list.length)
                  .replace('{total}', all.length),
          onclick: () => exportCsv(list),
        },
        icon('download', 13),
        M.tt('measures.action.exportCsv', {}, 'Als CSV exportieren'),
      ),
    ),
  );

  const listEl = h(
    'div',
    // A listbox needs options: the empty states are plain content without the role.
    {
      class: 'mr-list panel',
      role: list.length ? 'listbox' : null,
      'aria-label': list.length ? t('v2.risiko.col.measures') : null,
    },
    list.length
      ? list.map((m) => {
          const od = M.displayOverdue(m);
          return h(
            'button',
            {
              class: 'mr-row',
              type: 'button',
              role: 'option',
              'aria-selected': String(m.id === u.sel),
              'data-fk': 'mr:' + m.id,
              onclick: () => {
                u.sel = m.id;
                draw();
              },
            },
            h(
              'span',
              { class: 'row-nw' },
              pill(STATUS_CLS[m.status], M.statusName(m.status)),
              h('b', { class: 'grow' }, M.titleOf(m)),
            ),
            h(
              'span',
              { class: 'wb-meta' },
              pill('neutral', M.originName(M.originOf(m))),
              // Missing owner and due date name what is missing ("nicht zugewiesen", "keine Frist").
              h('span', { class: 'faint' }, m.owner?.name || emptyText('person')),
              h(
                'span',
                { class: 'faint num' },
                m.dueDate ? fmtDate(m.dueDate) : emptyText('deadline'),
              ),
              od ? overduePill(m) : null,
              evidencePill(m, ev, od),
              reductionText(ev.reductions(m)[0]),
              hasDraftInput(input.measures[m.id], m) ? pill('warn', t('v2.risiko.mr.unsaved')) : null,
              (m.links || []).length
                ? h(
                    'span',
                    { class: 'faint' },
                    t(m.links.length === 1 ? 'v2.risiko.mr.linksOne' : 'v2.risiko.mr.linksOther', {
                      n: m.links.length,
                    }),
                  )
                : null,
              m.external?.number ? h('span', { class: 'faint' }, m.external.number) : null,
            ),
          );
        })
      : all.length
        ? h(
            'div',
            {},
            emptyState(
              M.tt('measures.emptyState.noMatches', {}, ''),
              null,
              h(
                'button',
                {
                  class: 'btn',
                  type: 'button',
                  onclick: () => {
                    Object.assign(u, NO_FILTER);
                    draw();
                  },
                },
                M.tt('measures.action.resetFilters', {}, ''),
              ),
            ),
          )
        : h(
            'div',
            {},
            emptyState(
              t('v2.risiko.nav.noMeasures'),
              t('v2.risiko.mr.emptyRegister', {
                modules: mods.join(', ').replace(/, ([^,]*)$/, ` ${t('v2.risiko.mr.and')} $1`),
              }),
            ),
          ),
  );

  // Empty register: only the empty state with the ways to start (header buttons); key figures,
  // filters and the CSV export appear with the first measure.
  return [
    header,
    all.length ? kpis : null,
    govNotice,
    plausBox,
    u.openItems ? openItemsPanel(all, draw, ctx) : null,
    input.form ? createForm(all, u, input, draw) : null,
    all.length ? filters : null,
    h(
      'div',
      { class: `mr-grid${!all.length ? ' is-none' : !list.length && !sel ? ' is-empty' : ''}` },
      // Sticky list column reaching the lower window edge; the detail scrolls with the work area.
      list.length ? h('div', { class: 'mr-listwrap' }, listEl) : listEl,
      // Without any measure there is nothing to select: the list (with its empty state) takes the full width.
      all.length
        ? h(
            'div',
            {
              class: 'mr-detail panel',
              role: 'region',
              'aria-label': t('v2.risiko.mr.detailAria'),
            },
            sel
              ? detail(sel, ctx, u, draw)
              : h('div', {}, emptyState(t('v2.risiko.mr.noSelection'))),
          )
        : null,
    ),
  ];
}

/** "#20: 11 → 8": the largest reduction that rests on a measure. */
const reductionText = (x) =>
  x
    ? h(
        'span',
        { class: 'faint num nw' },
        t('v2.nachweise.reductionRow', {
          no: x.threat.number,
          inherent: x.threat.inherent.score,
          residual: x.threat.residual.score,
        }),
      )
    : null;

/** All checkpoint sources of bundled modules (registry.checkpointSources), preselected per module. */
function openItemsPanel(all, draw, ctx) {
  const sources = registry.checkpointSources || [];
  const hasActive = (link) =>
    all.some(
      (m) =>
        m.status !== 'rejected' &&
        (m.links || []).some(
          (l) =>
            l.type === link.type &&
            ((link.type === 'threat' && Number(l.threatId) === Number(link.threatId)) ||
              (link.type === 'gdprCheckpoint' && l.flagId === link.flagId) ||
              (link.type === 'euAiActObligation' &&
                (l.requirementKey === link.requirementKey ||
                  (!link.requirementKey && l.obligationId === link.obligationId)))),
        ),
    );
  let rawTotal = 0;
  const groups = sources.map((src) => {
    let items = [];
    try {
      const raw = src.list(ctx) || [];
      rawTotal += raw.length;
      items = raw
        .map((it) => ({ ...it, measureLink: toMeasureLink(it.link) }))
        .filter((it) => it.measureLink && !hasActive(it.measureLink));
    } catch (e) {
      console.warn('[risiko] checkpoint source failed', src.module, e);
    }
    return { src, items };
  });
  const ui = store.ui('risiko.mrOpen', () => ({}));
  const chosen = ui.chosen || (ui.chosen = new Map());
  // Operative points are preselected; points that only prepare future obligations stay optional (same count as the obligations page).
  for (const g of groups)
    for (const it of g.items) if (!chosen.has(it.key)) chosen.set(it.key, !it.readiness);
  const total = groups.reduce((n, g) => n + g.items.length, 0);
  return h(
    'div',
    { class: 'panel pad stack' },
    h(
      'h2',
      { class: 'rk-h3' },
      M.tt('measures.openItems.title', { count: total }, '').replace('{count}', total),
    ),
    total
      ? h('p', { class: 'muted' }, M.tt('measures.openItems.hint', {}, ''))
      : rawTotal
        ? h('p', { class: 'muted' }, M.tt('measures.openItems.none', {}, ''))
        : h('p', { class: 'muted' }, t('v2.risiko.mr.noOpenItems'), ' ', null),
    groups.map((g) => {
      if (!g.items.length)
        return h(
          'div',
          { class: 'subtle row' },
          h('b', {}, g.src.label || g.src.module),
          h('span', { class: 'faint' }, t('v2.risiko.mr.groupNone')),
        );
      const allOn = g.items.every((it) => chosen.get(it.key));
      return h(
        'fieldset',
        { class: 'subtle stack-s' },
        h(
          'legend',
          { class: 'row-nw' },
          h('b', {}, g.src.label || g.src.module),
          h(
            'span',
            { class: 'faint' },
            g.items.some((it) => it.readiness)
              ? t('v2.risiko.mr.groupSplit', {
                  op: g.items.filter((it) => !it.readiness).length,
                  prep: g.items.filter((it) => it.readiness).length,
                })
              : `, ${g.items.length}`,
          ),
          h(
            'button',
            {
              class: 'btn s ghost',
              type: 'button',
              onclick: () => {
                for (const it of g.items) chosen.set(it.key, !allOn);
                draw();
              },
            },
            allOn ? t('v2.risiko.mr.selectNone') : t('v2.risiko.mr.selectAll'),
          ),
        ),
        h(
          'div',
          { class: 'stack-s' },
          g.items.map((it) =>
            h(
              'label',
              { class: 'check' },
              h('input', {
                type: 'checkbox',
                checked: chosen.get(it.key) ? true : null,
                onchange: (e) => chosen.set(it.key, e.target.checked),
              }),
              h(
                'span',
                {},
                it.title,
                it.detail ? h('small', { class: 'faint' }, ', ' + it.detail) : null,
              ),
            ),
          ),
        ),
      );
    }),
    total
      ? h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn pri',
              type: 'button',
              onclick: () => {
                const pick = groups.flatMap((g) =>
                  g.items
                    .filter((it) => chosen.get(it.key))
                    .map((it) => ({ ...it, module: g.src.module })),
                );
                if (!pick.length) return;
                M.writeMeasures((ms) => {
                  for (const it of pick)
                    M.createMeasure(ms, {
                      title: it.title,
                      description: it.detail || '',
                      origin: {
                        type:
                          it.origin ||
                          { threatAnalysis: 'threat', euAiAct: 'euAiAct', dsgvo: 'gdpr' }[
                            it.module
                          ] ||
                          'manual',
                      },
                      links: [it.measureLink],
                    });
                });
                ui.chosen = new Map();
                toast(
                  pick.length === 1
                    ? M.tt('measures.openItems.createdOne', {}, '')
                    : M.tt('measures.openItems.created', { count: pick.length }, '').replace(
                        '{count}',
                        pick.length,
                      ),
                  { saved: true, kind: 'success' },
                );
              },
            },
            M.tt('measures.openItems.create', {}, 'Ausgewählte Maßnahmen anlegen'),
          ),
        )
      : null,
  );
}
/** Source link {type, id, …} → measure link of the shared measure model. */
function toMeasureLink(l) {
  if (!l) return null;
  if (l.type === 'threat') return { type: 'threat', threatId: Number(l.threatId ?? l.id) };
  if (l.type === 'gdprCheckpoint' || l.type === 'gdpr')
    return { type: 'gdprCheckpoint', flagId: l.flagId ?? l.id };
  if (l.type === 'euAiActObligation' || l.type === 'euAiAct')
    return {
      type: 'euAiActObligation',
      obligationId: l.obligationId ?? l.id,
      requirementKey: l.requirementKey ?? l.key ?? l.id,
    };
  return M.MM.normalizeMeasureLink ? M.MM.normalizeMeasureLink(l) : null;
}

const focusId = (id) => document.getElementById(id)?.focus();

/** Threats the new measure is linked to: none, one or several. */
function threatChoice(f, draw) {
  const known = M.allThreats();
  const linked = f.threats || [];
  const chosen = linked.map((key) => known.find((th) => th.key === key)).filter(Boolean);
  const name = (th) => `${M.threatNo(th)} ${th.name}`;
  const change = (threats) => {
    f.threats = threats;
    draw();
    focusId('mf-threat');
  };
  const relevant = new Set(
    M.evalAll(known)
      .filter((e) => e.relevant === true)
      .map((e) => e.th.key),
  );
  const group = (label, list) =>
    list.length
      ? h('optgroup', { label }, list.map((th) => h('option', { value: th.key }, name(th))))
      : null;
  const open = known.filter((th) => !linked.includes(th.key));
  return h(
    'div',
    { class: 'field' },
    h('label', { for: 'mf-threat' }, t('v2.risiko.mr.threats')),
    h(
      'select',
      {
        class: 'input',
        id: 'mf-threat',
        onchange: (e) => e.target.value && change([...linked, e.target.value]),
      },
      h('option', { value: '' }, t(chosen.length ? 'v2.risiko.mr.threatsMore' : 'v2.risiko.mr.threatsNone')),
      group(t('v2.risiko.mr.threatsRelevant'), open.filter((th) => relevant.has(th.key))),
      group(t('v2.risiko.mr.threatsOther'), open.filter((th) => !relevant.has(th.key))),
    ),
    chosen.length
      ? h(
          'ul',
          { class: 'rk-planned', 'data-linked-threats': '' },
          chosen.map((th) =>
            h(
              'li',
              { class: 'rk-pl' },
              h('span', { class: 'grow' }, name(th)),
              h(
                'button',
                {
                  class: 'btn ghost icon s',
                  type: 'button',
                  'aria-label': t('v2.risiko.mr.threatsRemove', { name: name(th) }),
                  title: M.tt('common.remove', {}, 'Entfernen'),
                  onclick: () => change(linked.filter((key) => key !== th.key)),
                },
                icon('x', 12),
              ),
            ),
          ),
        )
      : null,
    h('span', { class: 'hint' }, t('v2.risiko.mr.threatsHint')),
  );
}

function createForm(all, u, input, draw) {
  const f = input.form;
  const gov = M.governanceOwner();
  // The responsible person of the assessment is a suggestion, not input.
  const owner = () => f.owner ?? gov?.name ?? '';
  const inp = (k, attrs = {}) =>
    h('input', {
      class: 'input',
      value: f[k] || '',
      oninput: (e) => {
        f[k] = e.target.value;
        if (k === 'title') u.dup = null;
      },
      ...attrs,
    });
  return h(
    'div',
    { class: 'panel pad stack' },
    h('h2', { class: 'rk-h3' }, M.tt('measures.action.create', {}, 'Maßnahme anlegen')),
    h(
      'div',
      { class: 'rk-2col' },
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'req', for: 'mf-t' }, M.tt('measures.field.title', {}, 'Titel')),
        inp('title', { id: 'mf-t', required: true }),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', {}, M.tt('measures.field.owner', {}, 'Verantwortliche Person')),
        inp('owner', { value: owner(), placeholder: t('v2.risiko.mr.ownerPlh') }),
      ),
    ),
    h(
      'div',
      { class: 'field' },
      h('label', {}, M.tt('measures.field.description', {}, 'Beschreibung')),
      h(
        'textarea',
        {
          class: 'input',
          oninput: (e) => {
            f.description = e.target.value;
          },
        },
        f.description,
      ),
    ),
    h(
      'div',
      { class: 'rk-2col' },
      h(
        'div',
        { class: 'field' },
        h('label', {}, M.tt('measures.field.dueDate', {}, 'Termin')),
        inp('dueDate', { type: 'date' }),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', {}, M.tt('measures.field.priority', {}, 'Priorität')),
        h(
          'select',
          {
            class: 'input',
            onchange: (e) => {
              f.priority = e.target.value;
            },
          },
          h('option', { value: '' }, emptyText('choice')),
          M.MM.MEASURE_PRIORITIES.map((p) =>
            h('option', { value: p, selected: f.priority === p ? true : null }, M.prioName(p)),
          ),
        ),
      ),
    ),
    threatChoice(f, draw),
    u.dup
      ? h(
          'div',
          { class: 'callout warn' },
          icon('warn', 14),
          M.tt('measures.notice.duplicateTitle', {}, ''),
        )
      : null,
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: 'btn pri',
          type: 'button',
          id: 'mf-save',
          onclick: () => {
            if (!f.title?.trim()) {
              markRequired(
                document.getElementById('mf-t'),
                M.tt('measures.toast.titleRequired', {}, ''),
              );
              return;
            }
            const norm = f.title.trim().toLowerCase();
            if (!u.dup && all.some((m) => m.status !== 'rejected' && M.hasTitle(m, norm))) {
              u.dup = norm;
              draw();
              focusId('mf-save');
              return;
            }
            let created;
            M.writeMeasures((ms) => {
              created = M.createMeasure(ms, {
                title: f.title.trim(),
                description: f.description,
                origin: { type: 'manual' },
                links: (f.threats || [])
                  .filter((key) => M.threatByKey(key))
                  .map((key) => ({ type: 'threat', threatId: Number(key) })),
                owner: owner()
                  ? { name: owner(), role: gov && gov.name === owner() ? 'riskOwner' : 'custom' }
                  : undefined,
                dueDate: f.dueDate || undefined,
                priority: f.priority || undefined,
              });
            });
            u.sel = created.id;
            input.form = null;
            u.dup = null;
            toast(t('v2.risiko.mr.createdToast'), { saved: true, kind: 'success' });
            draw();
            const box = document.querySelector('.mr-detail');
            revealHeading(box, box?.querySelector('h2'));
          },
        },
        M.tt('measures.action.save', {}, 'Speichern'),
      ),
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => {
            input.form = null;
            draw();
            focusId('mr-create');
          },
        },
        M.tt('measures.action.cancel', {}, 'Abbrechen'),
      ),
    ),
  );
}

// Kind and name of a link to an obligation or a checkpoint; without a known name the kind alone.
const linkName = (l) => measureLinkName(l, { lang: lang(), translate: t });
const linkKind = (l) =>
  l.type === 'gdprCheckpoint'
    ? M.tt('measures.linkType.gdprCheckpoint', {}, 'DSGVO-Prüfpunkt')
    : M.tt('measures.linkType.euAiActObligation', {}, 'EU-KI-VO-Pflicht');
const linkKindAndName = (l) => [linkKind(l), linkName(l)].filter(Boolean).join(': ');

function linkChip(l, ctx) {
  let text = '';
  let go = null;
  if (l.type === 'threat') {
    // A link to a merged threat stays readable and leads to the threat it was merged into.
    const merged = M.threatByKey(l.threatId) ? null : M.retiredByKey(l.threatId);
    const th = merged ? M.successorOf(merged) : M.threatByKey(l.threatId);
    text = merged
      ? `${M.tt('measures.linkType.threat', {}, 'Bedrohung')} #${l.threatId} ${merged.name}, ${
          th
            ? t('v2.risiko.merged.mergedInto', { no: M.threatNo(th), name: th.name })
            : t('v2.risiko.merged.mergedPlain')
        }`
      : `${M.tt('measures.linkType.threat', {}, 'Bedrohung')} #${l.threatId}${th ? ' ' + th.name : ''}`;
    go = () => {
      if (!th) {
        toast(M.tt('measures.link.targetMissing', {}, ''), { kind: 'info' });
        return;
      }
      store.ui('risiko.wb', {}).sel = th.key;
      ctx.go('risiko/bedrohungen');
    };
  } else if (l.type === 'euAiActObligation') {
    text = `${linkKindAndName(l)}${l.linkMigrationStatus === 'review-required' ? ', ' + M.tt('measures.linkMigration.reviewRequired', {}, '') : l.linkMigrationStatus === 'mapped' ? ', ' + M.tt('measures.linkMigration.mapped', {}, '') : ''}`;
    // A new classification can drop the obligation; the measure stays and says so.
    const { completed, obligations = [] } = store.doc.euAiAct || {};
    const dropped = completed === true && l.obligationId && !obligations.includes(l.obligationId);
    if (dropped) text += `, ${t('v2.kivo.link.dropped')}`;
    const target = `?o=${encodeURIComponent(l.obligationId)}&r=${encodeURIComponent(l.requirementKey || '')}`;
    go = () => ctx.go(`kivo/pflichten${dropped || !l.obligationId ? '' : target}`);
  } else if (l.type === 'gdprCheckpoint') {
    text = linkKindAndName(l);
    go = () => ctx.go(`dsgvo/bewertung?flag=${encodeURIComponent(l.flagId)}`);
  }
  return h(
    'button',
    {
      class: 'chip',
      type: 'button',
      title: M.tt('measures.link.openTarget', {}, 'Verknüpften Prüfpunkt öffnen'),
      onclick: go,
    },
    icon('link', 11),
    text,
  );
}

function detail(m, ctx, u, draw) {
  const od = M.displayOverdue(m);
  const targets = M.MM.MEASURE_TRANSITIONS[m.status] || [];
  const T = (k) =>
    k === 'system'
      ? systemFieldLabel()
      : k === 'externalReference'
        ? t('v2.risiko.mr.externalReference')
        : M.tt('measures.field.' + k, {}, k);
  const write = (fn, msg) => {
    M.writeMeasures((ms) => {
      const x = ms.items.find((y) => y.id === m.id);
      fn(x, ms);
      x.updatedAt = new Date().toISOString();
    });
    if (msg) toast(msg, { kind: 'success' });
  };
  const draft = draftOf(m.id);
  const d = draft.statusFields;
  let editBox = null;
  if (draft.edit) {
    // The draft holds the changed fields; every other field shows and keeps the stored value. The form
    // shows the title as the register does.
    const e = draft.edit;
    const shown = {
      title: M.titleOf(m),
      description: m.description || '',
      owner: m.owner?.name || '',
      dueDate: m.dueDate || '',
      priority: m.priority || '',
    };
    const value = (k) => e[k] ?? shown[k];
    const onEdit = (k) => (ev) => editField(draft, k, ev.target.value, shown[k]);
    const inp = (k, attrs = {}) =>
      h('input', { class: 'input', value: value(k), oninput: onEdit(k), ...attrs });
    editBox = h(
      'div',
      { class: 'subtle stack' },
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'req', for: 'me-t' }, T('title')),
        inp('title', { id: 'me-t', required: true }),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', {}, T('description')),
        h(
          'textarea',
          { class: 'input', oninput: onEdit('description') },
          value('description'),
        ),
      ),
      h(
        'div',
        { class: 'rk-2col' },
        h('div', { class: 'field' }, h('label', {}, T('owner')), inp('owner')),
        h(
          'div',
          { class: 'field' },
          h('label', {}, T('dueDate')),
          inp('dueDate', { type: 'date' }),
        ),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', {}, T('priority')),
        h(
          'select',
          { class: 'input', onchange: onEdit('priority') },
          h('option', { value: '' }, emptyText('choice')),
          M.MM.MEASURE_PRIORITIES.map((p) =>
            h('option', { value: p, selected: value('priority') === p ? true : null }, M.prioName(p)),
          ),
        ),
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn pri',
            type: 'button',
            onclick: () => {
              if (!value('title').trim()) {
                markRequired(
                  document.getElementById('me-t'),
                  M.tt('measures.toast.titleRequired', {}, ''),
                );
                return;
              }
              // Closed before the write, which draws the view again.
              draft.edit = null;
              write((x) => {
                const title = value('title').trim();
                if (title !== shown.title.trim()) x.title = title;
                if ('description' in e) x.description = e.description;
                if ('owner' in e)
                  x.owner = e.owner
                    ? {
                        ...(x.owner || {}),
                        name: e.owner,
                        role: x.owner?.name === e.owner ? x.owner.role : 'custom',
                      }
                    : null;
                if ('dueDate' in e) x.dueDate = e.dueDate || undefined;
                if ('priority' in e) x.priority = e.priority || undefined;
                x.history = [
                  ...(x.history || []),
                  { at: new Date().toISOString(), type: 'updated', actor: 'Sie' },
                ];
              }, t('v2.risiko.mr.savedToast'));
              focusId('me-edit');
            },
          },
          M.tt('measures.action.save', {}, 'Speichern'),
        ),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              draft.edit = null;
              draw();
              focusId('me-edit');
            },
          },
          M.tt('measures.action.cancel', {}, 'Abbrechen'),
        ),
      ),
    );
  }
  const closeStatus = () => {
    draft.status = null;
    draft.statusFields = {};
    draw();
  };
  let transBox = null;
  if (draft.status) {
    const { to, errors } = draft.status;
    const inp = (k, attrs = {}) =>
      h('input', {
        class: 'input',
        value: d[k] || '',
        oninput: (ev) => {
          d[k] = ev.target.value;
        },
        ...attrs,
      });
    const fields = [];
    if (to === 'planned')
      fields.push(
        h(
          'div',
          { class: 'rk-2col' },
          h(
            'div',
            { class: 'field' },
            h('label', { class: 'req' }, T('owner')),
            inp('owner', { value: d.owner ?? m.owner?.name ?? '' }),
          ),
          h(
            'div',
            { class: 'field' },
            h('label', { class: 'req' }, T('dueDate')),
            inp('dueDate', { type: 'date', value: d.dueDate ?? m.dueDate ?? '' }),
          ),
        ),
      );
    if (to === 'risk_accepted')
      fields.push(
        h(
          'div',
          { class: 'rk-2col' },
          h(
            'div',
            { class: 'field' },
            h('label', { class: 'req' }, T('riskAcceptedBy')),
            inp('acceptedBy'),
          ),
          h(
            'div',
            { class: 'field' },
            h('label', { class: 'req' }, T('riskAcceptanceReason')),
            inp('reason'),
          ),
        ),
      );
    fields.push(
      h(
        'div',
        { class: 'field' },
        h(
          'label',
          { class: to === 'rejected' ? 'req' : '' },
          to === 'rejected' ? t('v2.risiko.mr.rejectReason') : t('v2.risiko.mr.transitionNote'),
        ),
        h(
          'textarea',
          {
            class: 'input',
            oninput: (ev) => {
              d.note = ev.target.value;
            },
          },
          d.note || '',
        ),
      ),
    );
    transBox = h(
      'div',
      {
        class: 'subtle stack',
      },
      h('b', {}, `${M.statusName(m.status)} → ${M.statusName(to)}`),
      ...fields,
      errors.length
        ? h(
            'div',
            { class: 'callout bad', role: 'alert' },
            icon('warn', 14),
            h(
              'ul',
              { css: { margin: 0, paddingLeft: '18px' } },
              errors.map((c) => h('li', {}, M.tt('measures.guard.' + c, {}, c))),
            ),
          )
        : null,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn pri',
            type: 'button',
            onclick: () => {
              const input = { note: d.note };
              if (to === 'planned') {
                input.owner =
                  (d.owner ?? m.owner?.name)
                    ? { ...(m.owner || {}), name: d.owner ?? m.owner?.name }
                    : null;
                input.dueDate = d.dueDate ?? m.dueDate;
              }
              if (to === 'risk_accepted')
                input.riskAcceptance = { acceptedBy: d.acceptedBy, reason: d.reason };
              let errs = [];
              M.writeMeasures((ms) => {
                errs = M.transition(ms, m.id, to, input);
              });
              if (errs.length) {
                draft.status.errors = errs;
                draw();
                return;
              }
              if (to === 'implemented') implementedAgain(m.id);
              // The store write already redrew the panel with the transition still open; close it.
              closeStatus();
              toast(t('v2.risiko.mr.statusToast', { status: M.statusName(to) }), {
                kind: 'success',
              });
            },
          },
          M.tt('measures.action.save', {}, 'Speichern'),
        ),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: closeStatus,
          },
          M.tt('measures.action.cancel', {}, 'Abbrechen'),
        ),
      ),
    );
  }
  const ticket = m.external?.number || '';
  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'stack-s' },
      h(
        'div',
        { class: 'row' },
        pill(STATUS_CLS[m.status], M.statusName(m.status)),
        od ? overduePill(m) : null,
        h('span', { class: 'grow' }),
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            id: 'me-edit',
            'aria-expanded': String(Boolean(draft.edit)),
            onclick: () => {
              // A form with input stays open; "Cancel" in the form discards it.
              if (!hasEditInput(draft)) draft.edit = draft.edit ? null : {};
              if (!hasStatusInput(draft)) draft.status = null;
              draw();
              if (draft.edit) focusId('me-t');
            },
          },
          M.tt('measures.action.edit', {}, 'Bearbeiten'),
        ),
      ),
      h('h2', {}, M.titleOf(m)),
      m.description
        ? h('p', { class: 'muted', css: { whiteSpace: 'pre-line' } }, m.description)
        : null,
    ),
    editBox,
    h(
      'dl',
      { class: 'kv' },
      h('dt', {}, T('owner')),
      h(
        'dd',
        {},
        m.owner?.name
          ? `${m.owner.name}${m.owner.role && m.owner.role !== 'custom' ? ', ' + M.tt('measures.ownerRole.' + m.owner.role, {}, m.owner.role) : ''}`
          : emptyText('person'),
      ),
      h('dt', {}, T('dueDate')),
      h('dd', {}, m.dueDate ? fmtDate(m.dueDate) : emptyText('deadline')),
      h('dt', {}, T('priority')),
      h('dd', {}, M.prioName(m.priority)),
      h('dt', {}, T('origin')),
      h('dd', {}, M.originName(M.originOf(m))),
      h('dt', {}, T('system')),
      h('dd', {}, refName(m.systemId) || emptyText('link')),
      m.assessmentId && refName(m.assessmentId) !== refName(m.systemId)
        ? [h('dt', {}, T('assessment')), h('dd', {}, refName(m.assessmentId))]
        : null,
      h('dt', {}, t('v2.risiko.col.number')),
      h('dd', {}, measureNo(m.id)),
      // The section "Effectiveness" below shows the check of an implemented measure in full.
      m.verification && m.status !== 'verified' && !currentEvidence(oversight(), m.id)
        ? [
            h('dt', {}, t('v2.risiko.mr.verification')),
            h(
              'dd',
              {},
              `${m.verification.method || ''}, ${m.verification.verifiedBy || ''}, ${m.verification.verifiedAt || ''}, ${M.tt('measures.verificationResult.' + m.verification.result, {}, m.verification.result || '')}`,
            ),
          ]
        : null,
      m.riskAcceptance
        ? [
            h('dt', {}, t('v2.risiko.mr.riskAcceptance')),
            h('dd', {}, `${m.riskAcceptance.acceptedBy || ''}: ${m.riskAcceptance.reason || ''}`),
          ]
        : null,
    ),
    h(
      'div',
      { class: 'stack-s' },
      h('h3', { class: 'mr-sec-h' }, T('links')),
      (m.links || []).length
        ? h(
            'div',
            { class: 'row' },
            m.links.map((l) => linkChip(l, ctx)),
          )
        : h('p', { class: 'faint' }, t('v2.risiko.mr.noLinks')),
    ),
    evidenceSection(m, u, { ctx, draw }),
    h(
      'div',
      { class: 'stack-s' },
      h('h3', { class: 'mr-sec-h' }, M.tt('measures.action.changeStatus', {}, 'Status ändern')),
      h(
        'div',
        { class: 'row' },
        targets.map((to) =>
          h(
            'button',
            {
              class: `btn s${draft.status?.to === to ? ' pri' : ''}`,
              type: 'button',
              onclick: () => {
                // Confirming the effectiveness and recording its evidence are one step.
                const confirming = to === 'verified';
                if (!confirming) draft.status = { to, errors: [] };
                else if (!hasStatusInput(draft)) draft.status = null;
                if (!hasEditInput(draft)) draft.edit = null;
                if (confirming) openCheck(m, { result: 'effective' });
                draw();
                if (confirming) focusCheck(m);
              },
            },
            M.statusName(to),
          ),
        ),
      ),
      transBox,
    ),
    // The responsible person above is the only assignment the interface edits; a separate
    // "assigned to" block would contradict it, so it appears only for an imported assignment.
    m.assigneeDisplay
      ? h(
          'div',
          { class: 'stack-s' },
          h('h3', { class: 'mr-sec-h' }, M.tt('measures.field.assignee', {}, 'Zugewiesen an')),
          h('span', { class: 'muted' }, m.assigneeDisplay),
        )
      : null,
    h(
      'div',
      { class: 'row-nw' },
      h('label', { class: 'muted', for: 'itsm-' + m.id }, T('externalReference')),
      h('input', {
        class: 'input s',
        id: 'itsm-' + m.id,
        'data-fk': 'itsm',
        value: draft.ticket ?? ticket,
        placeholder: t('v2.risiko.mr.itsmPlh'),
        oninput: (e) => {
          draft.ticket = e.target.value === ticket ? null : e.target.value;
        },
      }),
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          onclick: () => {
            const number = (draft.ticket ?? ticket).trim();
            draft.ticket = null;
            write((x) => {
              x.external = {
                system: x.external?.system || 'itsm',
                ...(x.external || {}),
                number,
              };
            }, t('v2.risiko.mr.itsmSaved'));
          },
        },
        M.tt('measures.action.save', {}, 'Speichern'),
      ),
    ),
    h(
      'div',
      { class: 'stack-s' },
      h('h3', { class: 'mr-sec-h' }, T('comments')),
      (m.comments || []).length
        ? h(
            'ul',
            { class: 'mr-hist' },
            m.comments.map((c) =>
              h(
                'li',
                {},
                h(
                  'span',
                  { class: 'faint' },
                  `${actorName(c.author) || emptyText('person')}, ${fmtDate(c.createdAt, { dateStyle: 'medium', timeStyle: 'short' })}`,
                ),
                h('div', {}, c.body),
              ),
            ),
          )
        : h('p', { class: 'faint' }, M.tt('measures.history.empty', {}, 'Noch keine Einträge.')),
      h(
        'div',
        { class: 'row-nw' },
        h('input', {
          class: 'input',
          'data-fk': 'comment',
          value: draft.comment,
          placeholder: t('v2.risiko.mr.commentPlh'),
          'aria-label': t('v2.risiko.mr.comment'),
          oninput: (e) => {
            draft.comment = e.target.value;
          },
        }),
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            onclick: () => {
              const body = draft.comment.trim();
              if (!body) return;
              draft.comment = '';
              write((x) => {
                const n = (x.comments || []).length + 1;
                x.comments = [
                  ...(x.comments || []),
                  {
                    id: 'cmt-' + n,
                    author: 'Sie',
                    body,
                    createdAt: new Date().toISOString(),
                  },
                ];
                x.history = [
                  ...(x.history || []),
                  { at: new Date().toISOString(), type: 'comment_ref', actor: 'Sie' },
                ];
              });
            },
          },
          M.tt('measures.action.addComment', {}, 'Kommentar hinzufügen'),
        ),
      ),
    ),
    h(
      'div',
      { class: 'stack-s' },
      h('h3', { class: 'mr-sec-h' }, T('history')),
      h(
        'ul',
        { class: 'mr-hist' },
        [...(m.history || [])]
          .reverse()
          .map((ev) =>
            h(
              'li',
              {},
              h(
                'span',
                { class: 'faint' },
                `${fmtDate(ev.at, { dateStyle: 'medium', timeStyle: 'short' })}, ${actorName(ev.actor) || emptyText('person')}`,
              ),
              h(
                'div',
                {},
                M.tt('measures.history.' + ev.type, {}, ev.type),
                ev.type === 'transition' || ev.type === 'reopened'
                  ? ` (${M.statusName(ev.from)} → ${M.statusName(ev.to)})`
                  : '',
                ev.note ? ': ' + ev.note : '',
              ),
            ),
          ),
      ),
    ),
    // The note names "Verworfen": only where that status can be chosen from the current status.
    targets.includes('rejected') ? h('p', { class: 'faint' }, t('v2.risiko.mr.noDelete')) : null,
  );
}

function exportCsv(list) {
  // Shared table builder of the exports: translated headers,
  // status and priority texts, dates in the interface language; the title as
  // shown in the register (M.titleOf).
  const rows = buildMeasureListCsvRows(list, {
    lang: lang(),
    titleOf: (m) => M.titleOf(m),
    originOf: (m) => M.originOf(m),
    linksText: (m) =>
      (m.links || [])
        .map((l) =>
          l.type === 'threat'
            ? t('v2.risiko.checkpoint.detail', { id: l.threatId })
            : linkName(l) || linkKind(l),
        )
        .join(' | '),
    // The open assessment and its system, as in the file name and the reports.
    assessmentId: resolveExportAssessmentId({ now: new Date() }),
    systemId: store.doc.project?.appId || store.doc.system?.appId || '',
  });
  // The state of the evidence follows the columns of the register, one row per measure.
  const label = (key) => t(`v2.nachweise.${key}`);
  const date = (value) => formatMeasureDate(value, lang());
  const states = evidenceStates(oversight(), facts());
  const evidence = [
    CSV_KEYS.map((key) => label(`csv.${key}`)),
    ...list.map((m) => evidenceCells(oversight(), m, { state: states.get(m.id), label, date })),
  ];
  const table = rows.map((row, i) => [...row, ...evidence[i]]);
  const blob = new Blob([csvText(table)], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  // Same file name scheme (local time, system name) as every other table
  // export of the same run.
  a.download = buildFilename(exportFileLabel(null, 'measuresRegister', lang()), 'csv', {
    systemName: store.get('system.name') || store.get('project.name') || '',
  });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  toast(
    t(list.length === 1 ? 'v2.risiko.mr.csvToastOne' : 'v2.risiko.mr.csvToastOther', {
      n: list.length,
    }),
    {
      kind: 'success',
    },
  );
}
