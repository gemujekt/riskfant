import { exportCard } from '../../views/export-center.js';
// risiko/auswertung · KPI bar, notices, two interactive heatmaps (cells filter the list), evaluated list with
// details, module export short list. Population and rules: shared resolvers (only `assessed` panels count).
import { h, icon, clear } from '../../lib/dom.js';
import { afterPress } from '../../lib/focus.js';
import { moduleName } from '../../lib/module-names.js';
import { store } from '../../lib/store.js';
import { registry } from '../../lib/registry.js';
import * as M from './model.js';
import { t } from '../../lib/rkf.js';
import { fmtNum } from '../../lib/lang.js';
import { pill, riskPill, phaseChip, preserve, emptyState, scrollWithin, kpiTile } from './ui.js';
import { renderMatrix, bandLegend, matrixAxes, cellNote } from './matrix.js';
import { registerColumnState } from './measure-counts.js';
import { resultState, residualAboveInherent } from './result-rules.js';
import { currentStep } from '../../lib/next-step.js';
import { facts, oversight } from '../../lib/oversight.js';
import { decisionProgress } from '../../../oversight/decisions.js';
import { byRisk } from '../../../oversight/risk-order.js';
import { matrixExcludedCount } from '../../../services/threat-assessment-status.js';

const ui = () => store.ui('risiko.aw', () => ({ cell: null, open: {}, band: null }));

/** Note on residual risks that no implemented measure explains, with a jump to each threat. */
function reductionNote(evs, kind, key, ctx) {
  if (!evs.length) return null;
  const text = M.tt(`${key}.text${evs.length === 1 ? 'One' : ''}`, { count: evs.length }, '');
  return h(
    'div',
    { class: `callout ${kind}` },
    icon(kind, 14),
    h(
      'div',
      {},
      text,
      evs.flatMap((e) => [
        ' ',
        h(
          'button',
          {
            class: 'chip',
            type: 'button',
            onclick: () => {
              store.ui('risiko.wb', {}).sel = e.th.key;
              ctx.go('risiko/bedrohungen');
            },
          },
          '#' + e.th.number,
        ),
      ]),
    ),
  );
}

export function renderAuswertung(el, ctx) {
  const root = h('div', { class: 'page rk-aw' });
  el.append(root);
  const draw = () =>
    preserve(root, [], () => {
      clear(root);
      root.append(...build(ctx, draw).filter(Boolean));
    });
  const off = store.subscribe((e) => {
    if (!root.isConnected) {
      off();
      return;
    }
    if (e.type === 'doc') afterPress(draw);
  });
  draw();
}

const REGISTER_TONE = {
  implemented: 'ok',
  verified: 'ok',
  open: 'info',
  planned: 'info',
  in_progress: 'info',
};

/**
 * Cell of the measure column, headed "Status im Register": it shows a status only for register
 * entries linked to the threat, worded as in the register; a measure that is only selected in the
 * assessment is named as that.
 */
function measureCell(e) {
  const state = registerColumnState(e.linked, e.planned.length);
  if (state.kind === 'register')
    return state.statuses.flatMap(({ status, n }, i) => [
      i ? ' ' : null,
      pill(
        REGISTER_TONE[status] || 'neutral',
        n > 1
          ? t('v2.risiko.aw.registerStatusCount', { status: M.statusName(status), n })
          : M.statusName(status),
      ),
    ]);
  return h(
    'span',
    { class: 'faint' },
    t(
      state.kind === 'selected' ? 'v2.risiko.aw.registerSelectedOnly' : 'v2.risiko.aw.registerNone',
    ),
  );
}

/** "Aufgegangen in #6 Name" for a merged threat (or a plain "zusammengeführt" without successor). */
function mergedLine(th) {
  const s = M.successorOf(th);
  return s
    ? t('v2.risiko.merged.mergedInto', { no: M.threatNo(s), name: s.name })
    : t('v2.risiko.merged.mergedPlain');
}

function build(ctx, draw) {
  const u = ui();
  const sm = M.summary();
  const m = M.model();
  const rel = sm.rel;
  const items = rel; // matrix population = relevant threats; resolver decides assessed
  const exclI = matrixExcludedCount(
    items.map((e) => ({ inherentStatus: e.inherent.status })),
    'inherent',
  );
  const exclR = matrixExcludedCount(
    items.map((e) => ({ residualStatus: e.residual.status })),
    'residual',
  );
  const bands = [...(m.bands || [])].reverse();
  const plausN = sm.plaus.length;
  // Both averages over the same threats (both areas assessed), otherwise the comparison would mislead.
  const both = rel.filter(
    (e) =>
      e.inherent.status === 'assessed' &&
      e.residual.status === 'assessed' &&
      e.inherent.score != null &&
      e.residual.score != null,
  );
  const avg = (p) => (both.length ? both.reduce((s, e) => s + e[p].score, 0) / both.length : null);
  const ai = avg('inherent');
  const ar = avg('residual');
  const inherentN = rel.length - exclI;
  const residualN = rel.length - exclR;
  // Without a single rating there is no result: neither figures nor matrices, only the way to them.
  const rated = inherentN + residualN > 0;

  // The primary button is the sensible next step: while threats still need a decision or a
  // residual risk, that is the threat list; only a finished assessment leads on to the comparison.
  // Without a rating the message below the header has this button.
  const workOpen = sm.wq.open.length > 0;
  const header = h(
    'div',
    { class: 'page-h' },
    h(
      'div',
      { class: 'stack-s' },
      h('div', { class: 'eyebrow' }, moduleName('threatAnalysis')),
      h('h1', {}, t('v2.risiko.nav.results')),
      h('p', {}, t('v2.risiko.aw.intro')),
    ),
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: workOpen && rated ? 'btn pri' : 'btn',
          type: 'button',
          'data-primary-next': workOpen && rated ? '' : null,
          onclick: () => ctx.go('risiko/bedrohungen'),
        },
        icon('chevron', 12, 'flip'),
        M.tt('summary.backAnalysis', {}, 'Zurück zur Bedrohungsanalyse'),
      ),
      h(
        'button',
        {
          class: workOpen ? 'btn' : 'btn pri',
          type: 'button',
          'data-primary-next': workOpen ? null : '',
          onclick: () => ctx.go('risiko/wirkungsketten'),
        },
        t('v2.wirkungsketten.title'),
        icon('chevron', 12),
      ),
    ),
  );

  // The tiles show the residual risk; as long as only the inherent risk is rated, they show that one
  // instead of zeros. Average and reductions compare both and appear once a threat has both.
  const panel = residualN ? 'residual' : 'inherent';
  const kpi = (label, value, opts = {}) => kpiTile({ value, label, ...opts });
  const figures = [
    kpi(M.tt('summary.relevantThreats', {}, 'Relevante Bedrohungen'), rel.length, {
      sub: sm.mergedRel.length
        ? t('v2.risiko.aw.ofActiveCatalogMerged', {
            n: sm.evs.length,
            merged: sm.mergedRel.length,
          })
        : t('v2.risiko.aw.ofActiveCatalog', { n: sm.evs.length }),
    }),
    // The population is part of the label: the comparison averages fewer threats (only those
    // assessed on both sides), so the two figures never read as a contradiction.
    both.length
      ? kpi(
          t(both.length === 1 ? 'v2.risiko.aw.averageOfOne' : 'v2.risiko.aw.averageOf', {
            n: both.length,
          }),
          `${fmtNum(ai, 1)} → ${fmtNum(ar, 1)}`,
          {
            cls: 'rk-kpi-wide',
            sub: t('v2.risiko.aw.averageSub'),
            hint: t('v2.risiko.aw.averageHint'),
          },
        )
      : null,
    rel.some((e) => e.inherent.status === 'assessed' && e.residual.status === 'assessed')
      ? kpi(t('v2.risiko.aw.reductionNoMeasure'), plausN, {
          cls: plausN ? 'tone-bad' : 'tone-ok',
          hint: t('v2.risiko.aw.reductionNoMeasureHint'),
        })
      : null,
  ].filter(Boolean);
  const bandTiles = bands.map((b) => {
    const n = (panel === 'residual' ? sm.res : sm.inh)[b.id] || 0;
    return kpi(
      t(panel === 'residual' ? 'v2.risiko.aw.bandResidual' : 'v2.risiko.aw.bandInherent', {
        band: M.bandLabel(b),
      }),
      n,
      {
        cls: n ? 'band-' + M.bandClass(b) : '',
        sub:
          panel === 'residual' && inherentN
            ? t('v2.risiko.aw.bandInherentCount', { n: sm.inh[b.id] || 0 })
            : null,
        onclick: () => {
          u.band = u.band === b.id ? null : b.id;
          u.cell = null;
          draw();
        },
        pressed: u.band === b.id,
      },
    );
  });
  const kpis = h(
    'div',
    {
      class: `rk-kpis rk-figures${figures.length > 1 ? ' is-split' : ''}`,
      role: 'group',
      'aria-label': t('v2.risiko.aw.kpis'),
      css: { '--bands': bandTiles.length, '--tiles': figures.length + bandTiles.length },
    },
    figures,
    bandTiles,
  );

  // Result in one sentence and the next step, as in the PDF report (high and critical residual
  // risks need a decision); the button limits the list to exactly these threats.
  const decide = rel.filter(
    (e) =>
      e.residual.status === 'assessed' &&
      ['high', 'critical'].includes(M.bandClass(e.residual.band)),
  );
  const crit = decide.filter((e) => M.bandClass(e.residual.band) === 'critical').length;
  // No all-clear while threats are undecided or relevant threats lack a rating: the sentence is
  // then neutral and marked as preliminary, with the open counts next to it.
  const undecidedN = sm.wq.missing.length;
  const unassessedN = rel.filter(
    (e) => e.inherent.status !== 'assessed' || e.residual.status !== 'assessed',
  ).length;
  const state = resultState({
    decide: decide.length,
    undecided: undecidedN,
    unassessed: unassessedN,
  });
  // Named decisions on these risks (view "Decision & release"). Ratings stored on merged threats are
  // no part of them: they are taken over at the successor first.
  const decisions = decisionProgress(oversight(), facts());
  const allDecided = decide.length > 0 && decisions.decided === decide.length;
  // Open ratings are named by the note below the result (rk-partial).
  const openParts = undecidedN ? [t('v2.risiko.aw.openUndecided', { n: undecidedN })] : [];
  const showList = () => {
    u.band = u.band === 'decide' ? null : 'decide';
    u.cell = null;
    draw();
    setTimeout(
      () =>
        scrollWithin(document.getElementById('aw-list'), { block: 'start', behavior: 'smooth' }),
      30,
    );
  };
  const listButton = () =>
    h(
      'button',
      {
        class: 'btn',
        type: 'button',
        'data-fk': 'aw-decide-list',
        'aria-pressed': String(u.band === 'decide'),
        onclick: showList,
      },
      t('v2.freigabe.results.filter'),
    );
  // The same step as in the overview. It leads somewhere else, or it is this view.
  const step = currentStep(ctx);
  const next =
    step.stage === 'decision'
      ? t('v2.freigabe.results.next')
      : `${t('v2.views.overview.nextStep')}: ${step.text}`;
  const goButton = (key, route, label, primary) =>
    h(
      'button',
      {
        class: primary ? 'btn pri' : 'btn',
        type: 'button',
        'data-fk': `aw-${key}`,
        onclick: () => ctx.go(route),
      },
      label,
      icon('chevron', 12),
    );
  const stepButton = () =>
    step.route === 'risiko/auswertung'
      ? null
      : goButton('next', step.route, step.label || t('v2.views.common.open'), true);
  const outcome = allDecided
    ? {
        tone: undecidedN || unassessedN ? 'neutral' : 'ok',
        title: t(
          decide.length === 1 ? 'v2.freigabe.results.decidedOne' : 'v2.freigabe.results.decided',
          { n: decide.length },
        ),
        text: [...openParts, next],
        actions: [listButton(), stepButton()],
      }
    : {
        decide: {
          tone: 'warn',
          title: t(
            decide.length === 1
              ? 'v2.risiko.aw.resultDecideOne'
              : crit
                ? 'v2.risiko.aw.resultDecideOther'
                : 'v2.risiko.aw.resultDecideHigh',
            { n: decide.length, crit },
          ),
          text: [
            decisions.decided
              ? t('v2.freigabe.results.progress', {
                  decided: decisions.decided,
                  total: decide.length,
                })
              : null,
            // They stay named: a high residual risk does not make the rest complete.
            ...openParts,
            next,
          ],
          actions: [
            listButton(),
            decisions.open.length
              ? goButton(
                  'decide',
                  `freigabe?t=${decisions.open[0].threat.number}`,
                  t('v2.freigabe.results.decide'),
                  step.stage === 'decision',
                )
              : null,
            step.stage === 'decision' ? null : stepButton(),
          ],
        },
        preliminary: {
          tone: 'neutral',
          title: t('v2.risiko.aw.resultPreliminary'),
          text: [...openParts, next],
          actions: [stepButton()],
        },
        clear: {
          tone: 'ok',
          title: t('v2.risiko.aw.resultNone'),
          text: [next],
          actions: [
            step.route === 'export'
              ? null
              : goButton('export', 'export', t('v2.risiko.aw.allExports'), false),
            stepButton(),
          ],
        },
      }[state];
  const result = residualN
    ? h(
        'div',
        {
          class: `callout ${outcome.tone} rk-result`,
          role: 'status',
          'data-result-state': allDecided ? 'decided' : state,
        },
        icon({ warn: 'warn', ok: 'check', neutral: 'info' }[outcome.tone], 14),
        h(
          'div',
          { class: 'stack-s' },
          h('b', {}, outcome.title),
          h('span', {}, outcome.text.filter(Boolean).join(' ')),
        ),
        h('div', { class: 'row fg-actions' }, outcome.actions),
      )
    : null;

  // Ratings that are still open: how many threats, and what is missing in the figures.
  const mergedOpen = sm.mergedRel.filter(
    (e) => e.inherent.status !== 'assessed' || e.residual.status !== 'assessed',
  );
  const openRatings = () => {
    const { inherentOpen, residualOpen } = sm.wq;
    if (inherentOpen.length || residualOpen.length) {
      store.ui('risiko.wb', {}).queue = inherentOpen.length ? 'inherentOpen' : 'residualOpen';
      ctx.go('risiko/bedrohungen');
      // Ratings of a merged threat are completed at the threat it became part of.
    } else ctx.go(`risiko/bedrohungen?t=${M.openNo(mergedOpen[0].th)}`);
  };
  const openButton = (cls) =>
    h(
      'button',
      { class: cls, type: 'button', 'data-fk': 'aw-open-ratings', onclick: openRatings },
      t('v2.risiko.aw.showOpenRatings'),
      icon('chevron', 12),
    );
  const partial =
    rated && unassessedN
      ? h(
          'div',
          { class: 'callout neutral rk-partial', 'data-open-ratings': unassessedN },
          icon('info', 14),
          h(
            'div',
            { class: 'stack-s' },
            h(
              'b',
              {},
              t(
                rel.length === 1
                  ? 'v2.risiko.aw.partialOnly'
                  : unassessedN === 1
                    ? 'v2.risiko.aw.partialOne'
                    : 'v2.risiko.aw.partial',
                { open: unassessedN, n: rel.length },
              ),
            ),
            h(
              'span',
              {},
              [
                t(
                  exclI && exclR
                    ? 'v2.risiko.aw.partialBoth'
                    : `v2.risiko.aw.partial${exclR ? 'Residual' : 'Inherent'}${(exclI || exclR) === rel.length ? 'All' : ''}`,
                  { inherent: exclI, residual: exclR },
                ),
                mergedOpen.length
                  ? t(
                      mergedOpen.length === 1
                        ? 'v2.risiko.aw.mergedOpenOne'
                        : 'v2.risiko.aw.mergedOpen',
                      { count: mergedOpen.length },
                    )
                  : null,
              ]
                .filter(Boolean)
                .join(' '),
            ),
          ),
          openButton('btn'),
        )
      : null;
  const reductions = [
    reductionNote(sm.plaus, 'warn', 'summary.plausibilityNotice', ctx),
    reductionNote(sm.plannedOnly, 'info', 'summary.plannedOnlyNotice', ctx),
  ].filter(Boolean);
  const notices = reductions.length ? h('div', { class: 'stack-s' }, reductions) : null;

  const mapCard = (panel, title) => {
    // Without a rating of this kind there is nothing to draw: the card says so, once.
    if (!rel.some((e) => e[panel].status === 'assessed'))
      return h(
        'div',
        { class: 'panel rk-map rk-map-none' },
        h('h2', { class: 'rk-h3' }, title),
        h('p', { class: 'muted' }, t(`v2.risiko.aw.mapNone.${panel}`)),
      );
    return h(
      'div',
      { class: 'panel rk-map' },
      // Title on its own line, the formula below it (a formula never breaks, so it gets the full width).
      h(
        'div',
        { class: 'stack-s' },
        h('h2', { class: 'rk-h3' }, title),
        h(
          'p',
          { class: 'faint' },
          t('v2.risiko.aw.totalRiskFrom') + ' ',
          h('span', { class: 'nw' }, M.formulaLong()),
        ),
      ),
      renderMatrix({
        id: 'aw-' + panel,
        panel,
        evs: rel,
        label: title,
        selected: u.cell?.panel === panel ? u.cell.key : null,
        onCell: (xv, yv, list) => {
          if (!list.length) return;
          const key = `${xv}|${yv}`;
          u.cell = u.cell?.panel === panel && u.cell.key === key ? null : { panel, key, xv, yv };
          u.band = null;
          draw();
          setTimeout(
            () =>
              scrollWithin(document.getElementById('aw-list'), {
                block: 'start',
                behavior: 'smooth',
              }),
            30,
          );
        },
      }),
      bandLegend(),
      h('p', { class: 'faint' }, cellNote(m)),
    );
  };

  // list
  let list = [...rel].sort(byRisk);
  let filterNote = null;
  if (u.cell) {
    const { x, y } = matrixAxes(m);
    list = list.filter(
      (e) =>
        e[u.cell.panel].status === 'assessed' &&
        String(e[u.cell.panel].values[x.key]) === String(u.cell.xv) &&
        String(e[u.cell.panel].values[y.key]) === String(u.cell.yv),
    );
    filterNote = t(
      u.cell.panel === 'inherent' ? 'v2.risiko.aw.filterInherent' : 'v2.risiko.aw.filterResidual',
      {
        yAxis: M.axisShort(matrixAxes(m).y),
        y: u.cell.yv,
        xAxis: M.axisShort(matrixAxes(m).x),
        x: u.cell.xv,
      },
    );
  }
  if (u.band === 'decide') {
    list = list.filter((e) => decide.includes(e));
    filterNote = t('v2.risiko.aw.filterDecide');
  } else if (u.band) {
    list = list.filter((e) => e[panel].status === 'assessed' && e[panel].band?.id === u.band);
    filterNote = t(`v2.risiko.aw.filterBand${panel === 'residual' ? '' : 'Inherent'}`, {
      band: M.bandLabel((m.bands || []).find((b) => b.id === u.band)) || u.band,
    });
  }
  const table = list.length
    ? h(
        'div',
        { class: 'tbl-wrap' },
        h(
          'table',
          { class: 'tbl rk-tbl rk-res' },
          // Fixed column widths: opening a row never moves a column.
          h(
            'colgroup',
            {},
            [
              'rk-c-tog',
              'rk-c-nr',
              'rk-c-name',
              'rk-c-phase',
              'rk-c-risk',
              'rk-c-risk',
              'rk-c-delta',
              'rk-c-meas',
              'rk-c-act',
            ].map((c) => h('col', { class: c })),
          ),
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              [
                '',
                t('v2.risiko.col.number'),
                t('v2.risiko.col.threat'),
                t('v2.risiko.col.phase'),
                t('v2.risiko.pill.inherent'),
                t('v2.risiko.tile.residualRisk'),
                t('v2.risiko.col.change'),
                t('v2.risiko.col.measuresRegister'),
                '',
              ].map((x, i) =>
                h(
                  'th',
                  { class: i === 3 || i === 6 ? 'rk-wide' : null },
                  // The toggle and the action column have no visible heading; they carry a
                  // heading for assistive technology only.
                  i === 0
                    ? h(
                        'span',
                        { class: 'sr-only' },
                        M.tt('common.toggleDetails', {}, 'Details ein- oder ausklappen'),
                      )
                    : i === 8
                      ? h('span', { class: 'sr-only' }, t('v2.risiko.aw.inWorkbench'))
                      : x,
                ),
              ),
            ),
          ),
          h(
            'tbody',
            {},
            list.flatMap((e) => {
              const open = !!u.open[e.th.key];
              const row = h(
                'tr',
                { class: open ? 'open' : '' },
                h(
                  'td',
                  {},
                  h('button', {
                    class: 'btn ghost icon s tog',
                    type: 'button',
                    'aria-expanded': String(open),
                    'aria-label': M.tt('common.toggleDetails', {}, 'Details ein- oder ausklappen'),
                    'data-fk': 'awx-' + e.th.key,
                    onclick: () => {
                      u.open[e.th.key] = !open;
                      draw();
                    },
                  }),
                ),
                h('td', { class: 'mono' }, '#' + e.th.number),
                h(
                  'td',
                  {},
                  e.th.name,
                  e.th.custom
                    ? [' ', h('span', { class: 'badge custom' }, t('v2.risiko.aw.ownThreat'))]
                    : null,
                  // Details stored on a merged threat: shown like the report does, with its successor.
                  e.th.retired ? h('div', { class: 'faint' }, mergedLine(e.th)) : null,
                ),
                h('td', { class: 'rk-wide' }, phaseChip(e.th.phaseId)),
                h('td', {}, riskPill(e, 'inherent', { bare: true })),
                h('td', {}, riskPill(e, 'residual', { bare: true })),
                h(
                  'td',
                  { class: 'rk-wide' },
                  e.delta == null ? t('v2.risiko.wb.notAssessed') : M.deltaText(e.delta),
                ),
                h(
                  'td',
                  {},
                  measureCell(e),
                  e.plausibility ? [' ', pill('warn', t('v2.risiko.aw.reviewNote'))] : null,
                  residualAboveInherent(e, M.TH.readJustification(e.entry))
                    ? [' ', pill('warn', t('v2.risiko.aw.aboveInherentNote'))]
                    : null,
                ),
                h(
                  'td',
                  {},
                  h(
                    'button',
                    {
                      class: 'btn s',
                      type: 'button',
                      onclick: () => {
                        store.ui('risiko.wb', {}).sel = String(M.openNo(e.th));
                        ctx.go('risiko/bedrohungen');
                      },
                    },
                    t('v2.risiko.aw.inWorkbench'),
                  ),
                ),
              );
              if (!open) return [row];
              const v = (p, k) => {
                const x = e[p].values[k];
                return x == null ? t('v2.risiko.wb.notAssessed') : String(x);
              };
              const own = M.EV.panelAxisKeys(m).map((k) => M.EV.axisByKey(m, k));
              const sA = M.EV.sharedAxisKeys(m)[0];
              const det = h(
                'tr',
                { class: 'rk-detailrow' },
                h('td', {}),
                h(
                  'td',
                  { colspan: '8' },
                  h(
                    'dl',
                    { class: 'kv' },
                    // Phase and change have their own columns only from 1440 px; below they are listed here.
                    h('dt', { class: 'rk-narrow' }, t('v2.risiko.col.phase')),
                    h('dd', { class: 'rk-narrow' }, phaseChip(e.th.phaseId)),
                    h('dt', { class: 'rk-narrow' }, t('v2.risiko.col.change')),
                    h(
                      'dd',
                      { class: 'rk-narrow' },
                      e.delta == null ? t('v2.risiko.wb.notAssessed') : M.deltaText(e.delta),
                    ),
                    h('dt', {}, M.tt('threat.detail.description', {}, 'Beschreibung')),
                    h(
                      'dd',
                      {},
                      e.th.summary || e.th.description || t('v2.shell.common.notAvailable'),
                    ),
                    sA
                      ? [
                          h('dt', {}, t('v2.risiko.aw.protectionNeed')),
                          h(
                            'dd',
                            {},
                            e.inherent.values[sA] == null
                              ? t('v2.risiko.wb.notAssessed')
                              : (() => {
                                  const l = M.EV.axisByKey(m, sA)?.levels?.find(
                                    (x) => Number(x.value) === Number(e.inherent.values[sA]),
                                  );
                                  return l
                                    ? `${l.value} (${M.levelText(l)})`
                                    : String(e.inherent.values[sA]);
                                })(),
                          ),
                        ]
                      : null,
                    h('dt', {}, t('v2.risiko.pill.inherent')),
                    h(
                      'dd',
                      {},
                      own.map((a) => `${M.axisShort(a)} ${v('inherent', a.key)}`).join(', '),
                      ', ',
                      `${M.tt('score.total', {}, 'Risikohöhe')} ${e.inherent.status === 'assessed' ? e.inherent.score : M.statusLabel(e.inherent.status)}`,
                    ),
                    h('dt', {}, t('v2.risiko.tile.residualRisk')),
                    h(
                      'dd',
                      {},
                      own.map((a) => `${M.axisShort(a)} ${v('residual', a.key)}`).join(', '),
                      ', ',
                      `${M.tt('score.total', {}, 'Risikohöhe')} ${e.residual.status === 'assessed' ? e.residual.score : M.statusLabel(e.residual.status)}`,
                    ),
                    h('dt', {}, t('v2.risiko.aw.plannedMeasures')),
                    h(
                      'dd',
                      {},
                      e.planned.length
                        ? e.planned.map((it) => M.plannedDisplay(e.th, it)).join(', ')
                        : e.entry.massnahmen || t('v2.risiko.aw.nonePlanned'),
                    ),
                    h('dt', {}, t('v2.risiko.aw.justification')),
                    h(
                      'dd',
                      { css: { whiteSpace: 'pre-line' } },
                      splitJustification(M.TH.readJustification(e.entry)) ||
                        t('v2.shell.common.notAvailable'),
                    ),
                  ),
                ),
              );
              return [row, det];
            }),
          ),
        ),
      )
    : h(
        'div',
        { class: 'panel' },
        emptyState(t('v2.risiko.aw.emptySelection'), t('v2.risiko.aw.emptySelectionText')),
      );

  const exportsList = registry.exports.filter(
    (c) => c.module === 'threatAnalysis' && (!c.visible || c.visible(ctx)),
  );
  const exportsPanel = h(
    'div',
    { class: 'panel pad stack' },
    h(
      'div',
      { class: 'spread' },
      h('h2', { class: 'rk-h3' }, M.tt('summary.export', {}, 'Exportieren')),
      h(
        'button',
        { class: 'btn', type: 'button', onclick: () => ctx.go('export') },
        t('v2.risiko.aw.allExports'),
        icon('chevron', 12),
      ),
    ),
    // Same cards as the Export-Center (views/export-center.js).
    h(
      'div',
      { class: 'xc-cards' },
      exportsList.map((c) => exportCard(c, ctx, { showModule: false })),
    ),
  );

  if (!rel.length)
    return [
      header,
      h(
        'div',
        { class: 'panel', 'data-aw-state': undecidedN ? 'undecided' : 'none' },
        emptyState(
          t(undecidedN ? 'v2.risiko.aw.emptyNone' : 'v2.risiko.nav.allNotRelevant'),
          undecidedN
            ? M.tt('summary.noRelevantThreats', {}, '')
            : t('v2.risiko.aw.allNotRelevantText'),
          h(
            'button',
            {
              class: undecidedN ? 'btn pri' : 'btn',
              type: 'button',
              'data-primary-next': undecidedN ? '' : null,
              onclick: () => ctx.go('risiko/bedrohungen'),
            },
            t('v2.risiko.aw.toWorkbench'),
          ),
        ),
      ),
      exportsPanel,
    ];

  return [
    header,
    ...(rated
      ? [
          result,
          partial,
          kpis,
          notices,
          h(
            'div',
            { class: 'rk-maps' },
            mapCard('inherent', M.tt('summary.inherentMatrix', {}, 'Inhärentes-Risiko-Matrix')),
            mapCard('residual', M.tt('summary.residualMatrix', {}, 'Restrisiko-Matrix')),
          ),
        ]
      : [
          h(
            'div',
            { class: 'panel', 'data-aw-state': 'unrated' },
            emptyState(
              t('v2.risiko.aw.unratedTitle'),
              t(rel.length === 1 ? 'v2.risiko.aw.unratedTextOne' : 'v2.risiko.aw.unratedText', {
                n: rel.length,
              }),
              openButton('btn pri'),
            ),
          ),
        ]),
    h(
      'div',
      { class: 'stack-s', id: 'aw-list' },
      h(
        'div',
        { class: 'spread' },
        h(
          'h2',
          { class: 'rk-h3' },
          rated
            ? t('v2.risiko.aw.listTitle')
            : M.tt('summary.relevantThreats', {}, 'Relevante Bedrohungen'),
        ),
        filterNote
          ? h(
              'span',
              { class: 'row' },
              pill('info', t('v2.risiko.aw.filtered', { note: filterNote, n: list.length })),
              h(
                'button',
                {
                  class: 'btn s',
                  type: 'button',
                  onclick: () => {
                    u.cell = null;
                    u.band = null;
                    draw();
                  },
                },
                t('v2.risiko.aw.clearFilter'),
              ),
            )
          : h(
              'span',
              { class: 'muted' },
              t(
                list.length === 1 ? 'v2.risiko.count.relevantOne' : 'v2.risiko.count.relevantOther',
                {
                  n: list.length,
                },
              ),
            ),
      ),
      table,
    ),
    exportsPanel,
  ];
}

/** Auto-generated justifications are split into paragraphs; own texts stay unchanged. */
function splitJustification(text) {
  if (!text) return '';
  if (!/ist im fiktiven Lernbeispiel relevant|Das inhärente Risiko wird mit/.test(text))
    return text;
  return text.replace(
    /\s(Das inhärente Risiko wird mit|Ausgewählte Katalogmaßnahme:|Ausgewählte Maßnahmen:|Diese Modellannahme|Verbleibende Restlücke:)/g,
    '\n$1',
  );
}
