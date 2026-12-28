import * as __rkfAi from '../vorschlaege/index.js';
// KI-Risiko-Check module: routes risiko/bedrohungen, risiko/auswertung, risiko/vergleich and massnahmen,
// navigation with content-derived status, export cards, search providers and the Systemübersicht tile.
// Framework colour tokens from the shared stylesheet (one rule per framework).
import '../../../styles/framework-colors.css';
import './style.css';
import { h, icon } from '../../lib/dom.js';
import { moduleName } from '../../lib/module-names.js';
import {
  registerView,
  registerSearch,
  registerTile,
  registerCheckpointSource,
} from '../../lib/registry.js';
import { facts, oversight } from '../../lib/oversight.js';
import { evidenceStatus } from '../../../oversight/evidence.js';
import { store } from '../../lib/store.js';
import * as M from './model.js';
import { t } from '../../lib/rkf.js';
import { renderWerkbank } from './werkbank.js';
import { renderAuswertung } from './auswertung.js';
import { renderVergleich, comparison } from './vergleich.js';
import { renderMassnahmen } from './massnahmen.js';
import { registerExports } from './exports.js';
import { pill, riskPill } from './ui.js';
import { OVERDUE_TONE, measureHeadline, reviewsOverdueKey } from './measure-counts.js';
import { emptyText } from '../../lib/empty.js';
import { matchesThreat, numberFirst } from './threat-search.js';
import { byRisk } from '../../../oversight/risk-order.js';

const topBand = (s) => {
  const bands = [...(M.model().bands || [])].reverse();
  return bands.find((b) => s.res[b.id]) || null;
};

export function register() {
  M.syncRuntimeCatalog();
  store.subscribe((evt) => {
    if (evt?.type === 'dataset') M.syncRuntimeCatalog();
  });
  registerView({
    route: 'risiko/bedrohungen',
    title: t('v2.risiko.nav.threats'),
    module: 'threatAnalysis',
    render: renderWerkbank,
    nav: {
      group: 'KI-Risiko-Check',
      label: t('v2.risiko.nav.threats'),
      icon: 'radar',
      order: 1,
      status: () => {
        const s = M.summary();
        const p = s.prog;
        const done = !s.wq.open.length;
        return {
          state: done ? 'done' : p.decided ? 'part' : 'none',
          p: p.pct,
          text: p.decided
            ? t('v2.risiko.nav.decidedStatus', { pct: p.pct, decided: p.decided, total: p.total })
            : t(p.total === 1 ? 'v2.risiko.count.threatsOne' : 'v2.risiko.count.threatsOther', {
                n: p.total,
              }),
        };
      },
    },
  });
  registerView({
    route: 'risiko/auswertung',
    title: t('v2.risiko.nav.results'),
    module: 'threatAnalysis',
    render: renderAuswertung,
    nav: {
      group: 'KI-Risiko-Check',
      label: t('v2.risiko.nav.results'),
      icon: 'chart',
      order: 2,
      status: () => {
        const s = M.summary();
        const undecided = s.wq.missing.length;
        if (!s.rel.length)
          return undecided
            ? { state: 'none', text: t('v2.risiko.nav.noRelevantThreats') }
            : { state: 'done', text: t('v2.risiko.nav.allNotRelevant') };
        const tb = topBand(s);
        const openR = s.rel.filter(
          (e) => e.inherent.status !== 'assessed' || e.residual.status !== 'assessed',
        ).length;
        const rated = s.rel.filter((e) => e.residual.status === 'assessed').length;
        const band = tb ? M.bandLabel(tb) : emptyText('rating');
        const key = !rated
          ? 'v2.risiko.nav.resultsUnrated'
          : !s.plaus.length
            ? 'v2.risiko.nav.resultsStatus'
            : s.plaus.length === 1
              ? 'v2.risiko.nav.resultsStatusNoteOne'
              : 'v2.risiko.nav.resultsStatusNoteOther';
        const text = t(key, {
          n: s.rel.length,
          // Ratings are still open: another threat can turn out higher.
          band: rated < s.rel.length ? t('v2.risiko.nav.bandSoFar', { band }) : band,
          notes: s.plaus.length,
        });
        // Results of a part of the threats are not complete, however well that part is rated.
        return {
          state: s.plaus.length || openR ? 'attn' : undecided ? 'part' : 'done',
          p: s.prog.pct,
          text: undecided ? t('v2.risiko.nav.resultsUndecided', { text, open: undecided }) : text,
        };
      },
    },
  });
  registerView({
    route: 'risiko/vergleich',
    title: t('v2.risiko.nav.comparison'),
    module: 'threatAnalysis',
    render: renderVergleich,
    nav: {
      group: 'KI-Risiko-Check',
      label: t('v2.risiko.nav.comparison'),
      icon: 'compare',
      order: 3,
      status: () => {
        const c = comparison();
        if (!c.baseline) return { state: 'none', text: t('v2.risiko.nav.noBaseline') };
        if (c.error) return { state: 'attn', text: t('v2.risiko.nav.baselineNotComparable') };
        const n = c.rows.filter((r) => r.deltaType !== 'same').length;
        return {
          state: 'done',
          text: t(n === 1 ? 'v2.risiko.nav.baselineDiffOne' : 'v2.risiko.nav.baselineDiffOther', {
            version: c.baseline.version || '',
            n,
          }),
        };
      },
    },
  });
  registerView({
    route: 'massnahmen',
    title: t('v2.risiko.nav.measuresRegister'),
    module: null,
    render: renderMassnahmen,
    nav: {
      group: 'Steuerung',
      label: t('v2.risiko.nav.measuresRegister'),
      icon: 'checkSq',
      order: 3,
      feature: 'measureManagement',
      status: () => {
        // One counting rule everywhere (measure-counts.js): "offen" = not yet implemented; implemented
        // measures wait for the effectiveness review and are named as such, never as "offen".
        const c = M.measureFigures();
        const active = c.open + c.implemented;
        // Same headline as the header counter (measureHeadline): one figure, one wording, one tone.
        const hl = measureHeadline(c);
        // Evidence that ran out is open work, also when every measure is confirmed.
        const block = oversight();
        const expired = facts().measures.filter((m) => evidenceStatus(block, m, facts()) === 'expired').length;
        if (expired && ['done', 'implemented'].includes(hl.kind))
          return { state: 'attn', text: t(expired === 1 ? 'v2.risiko.nav.evidenceExpiredOne' : 'v2.risiko.nav.evidenceExpired', { n: expired }) };
        return {
          state: !c.total ? 'none' : c.overdue ? 'attn' : active ? 'part' : 'done',
          p: c.total ? Math.round(((c.total - active) / c.total) * 100) : 0,
          text: t(hl.key, hl.vars),
        };
      },
    },
  });

  registerExports();

  // Open checkpoints of this module for the register: relevant threats without an active linked measure.
  registerCheckpointSource({
    module: 'threatAnalysis',
    label: t('v2.risiko.checkpoint.label'),
    list: () =>
      M.evalAll()
        .filter((e) => e.relevant === true)
        .map((e) => ({
          key: `threat:${e.th.number}`,
          title: e.th.name,
          detail:
            e.residual.status === 'assessed'
              ? t('v2.risiko.checkpoint.detailResidual', {
                  id: e.th.number,
                  score: e.residual.score,
                  band: M.bandLabel(e.residual.band),
                })
              : t('v2.risiko.checkpoint.detail', { id: e.th.number }),
          origin: 'threat',
          link: { type: 'threat', id: e.th.number },
          route: `risiko/bedrohungen?t=${e.th.number}`,
        })),
  });

  registerSearch((q) => {
    const text = (th) =>
      [th.id, th.name, th.summary, M.referenceText(th)].join(' \u0001 ');
    const hits = M.allThreats().filter((th) => matchesThreat(th.number, text(th), q));
    return numberFirst(hits, q, (th) => th.number)
      .slice(0, 8)
      .map((th) => ({
        label: `#${th.number} ${th.name}`,
        sub: t(th.custom ? 'v2.risiko.search.threatSubCustom' : 'v2.risiko.search.threatSub', {
          phase: M.phaseText(th.phaseId),
        }),
        route: `risiko/bedrohungen?t=${th.number}`,
        kind: t('v2.risiko.search.threatKind'),
      }));
  });
  registerSearch((q) => {
    const s = q.toLowerCase();
    return M.measures()
      .filter((m) =>
        `${m.id} ${m.title} ${M.titleOf(m)} ${m.description || ''}`.toLowerCase().includes(s),
      )
      .slice(0, 6)
      .map((m) => ({
        label: M.titleOf(m),
        sub: m.owner?.name
          ? t('v2.risiko.search.measureSubOwner', {
              status: M.statusName(m.status),
              owner: m.owner.name,
            })
          : t('v2.risiko.search.measureSub', { status: M.statusName(m.status) }),
        route: `massnahmen?m=${m.id}`,
        kind: t('v2.risiko.search.measureKind'),
      }));
  });

  registerTile({
    module: 'threatAnalysis',
    order: 1,
    render(el, ctx) {
      const s = M.summary();
      const top = [...s.rel]
        .filter((e) => e.residual.status === 'assessed')
        .sort(byRisk)
        .slice(0, 5);
      const open = s.wq.open.length;
      const unrated = s.rel.filter((e) => e.residual.status !== 'assessed').length;
      // Its own open work, otherwise the way to its result: what follows across all areas is the next
      // step of the overview.
      const action = openWork() || {
        label: t('v2.uebersicht.tile.results'),
        route: 'risiko/auswertung',
      };
      el.append(
        h(
          'div',
          { class: 'rk-tile' },
          h(
            'div',
            { class: 'spread' },
            h('h2', { class: 'rk-h3' }, moduleName('threatAnalysis')),
            pill(
              open ? 'neutral' : 'ok',
              open
                ? t('v2.risiko.tile.open', { n: open })
                : t('v2.risiko.tile.decided', { pct: s.prog.pct }),
            ),
          ),
          __rkfAi.aiOverviewLine(),
          top.length
            ? h(
                'div',
                { class: 'row' },
                // The label leads the band counts it describes.
                h('span', { class: 'faint' }, t('v2.risiko.tile.residualRisk')),
                [...(M.model().bands || [])]
                  .reverse()
                  .map((b) =>
                    pill(
                      s.res[b.id] ? M.bandClass(b) : 'neutral',
                      `${s.res[b.id] || 0} ${M.bandLabel(b)}`,
                    ),
                  ),
                unrated ? pill('none', t('v2.risiko.tile.unrated', { n: unrated })) : null,
              )
            : null,
          top.length
            ? h(
                'div',
                { class: 'stack-s' },
                h('div', { class: 'eyebrow' }, t('v2.risiko.tile.topResidual')),
                top.map((e) =>
                  h(
                    'button',
                    {
                      class: 'rk-top',
                      type: 'button',
                      onclick: () => ctx.go(`risiko/bedrohungen?t=${M.openNo(e.th)}`),
                    },
                    riskPill(e, 'residual', { bare: true }), // the list is headed "Höchste Restrisiken"
                    h('span', {}, `#${e.th.number} ${e.th.name}`),
                  ),
                ),
              )
            : h(
                'p',
                { class: 'muted' },
                t(
                  s.rel.length || s.wq.missing.length
                    ? 'v2.risiko.tile.noResidual'
                    : 'v2.risiko.nav.allNotRelevant',
                ),
              ),
          s.plaus.length
            ? h(
                'p',
                { class: 'muted' },
                icon('warn', 12),
                ' ' +
                  t(
                    s.plaus.length === 1
                      ? 'v2.risiko.tile.reductionsOne'
                      : 'v2.risiko.tile.reductionsOther',
                    { n: s.plaus.length },
                  ),
              )
            : null,
          (() => {
            const c = M.measureFigures();
            const d = c.verified + c.implemented - c.reviewOverdue;
            return h(
              'div',
              { class: 'row' },
              h(
                'button',
                {
                  class: 'linkbtn nw',
                  type: 'button',
                  onclick: () => ctx.go('massnahmen'),
                },
                icon('checkSq', 12),
                ' ',
                t(c.total === 1 ? 'v2.risiko.count.measuresOne' : 'v2.risiko.count.measuresOther', {
                  n: c.total,
                }),
              ),
              // Each overdue measure is named once, in the colour of its state (OVERDUE_TONE): open ones
              // as "überfällig", implemented ones as "Wirksamkeitsprüfung überfällig".
              c.openOverdue
                ? pill(OVERDUE_TONE.open, t('v2.risiko.measures.openOverdue', { n: c.openOverdue }))
                : null,
              c.reviewOverdue
                ? pill(
                    `${OVERDUE_TONE.review} wrap`,
                    t(reviewsOverdueKey(c.reviewOverdue), { n: c.reviewOverdue }),
                  )
                : null,
              d ? pill('ok', t('v2.risiko.tile.doneOrVerified', { n: d })) : null,
            );
          })(),
          h(
            'button',
            { class: 'btn pri s', type: 'button', onclick: () => ctx.go(action.route) },
            action.label,
            icon('chevron', 12),
          ),
        ),
      );
    },
    next,
  });
}

/**
 * Open work of the module, most urgent first, or null. `stage` is its place in the ranking of the
 * overview (src/oversight/next-step.js), priority 1 = urgent … 9 = optional.
 */
function openWork() {
  const s = M.summary();
  if (s.wq.missing.length)
    return {
      stage: 'assessment',
      priority: 2,
      text: t(
        s.wq.missing.length === 1 ? 'v2.risiko.next.missingOne' : 'v2.risiko.next.missingOther',
        { n: s.wq.missing.length },
      ),
      label: t('v2.risiko.next.missingAction'),
      route: 'risiko/bedrohungen',
    };
  if (s.wq.blocking.length)
    return {
      stage: 'assessment',
      priority: 3,
      text: t(
        s.wq.blocking.length === 1 ? 'v2.risiko.next.blockingOne' : 'v2.risiko.next.blockingOther',
        { n: s.wq.blocking.length },
      ),
      label: t('v2.risiko.next.blockingAction'),
      route: 'risiko/bedrohungen',
    };
  if (s.plaus.length)
    return {
      stage: 'assessment',
      priority: 3,
      text: t(s.plaus.length === 1 ? 'v2.risiko.next.plausOne' : 'v2.risiko.next.plausOther', {
        n: s.plaus.length,
      }),
      label: t('v2.risiko.next.plausAction'),
      route: 'risiko/auswertung',
    };
  if (s.wq.residualOpen.length)
    return {
      stage: 'assessment',
      priority: 4,
      text: t(
        s.wq.residualOpen.length === 1
          ? 'v2.risiko.next.residualOne'
          : 'v2.risiko.next.residualOther',
        { n: s.wq.residualOpen.length },
      ),
      label: t('v2.risiko.next.residualAction'),
      route: 'risiko/bedrohungen',
    };
  // An implemented measure past its date is implemented; only its effectiveness review is overdue.
  const c = M.measureFigures();
  if (c.openOverdue)
    return {
      stage: 'overdue',
      priority: 3,
      text: t(c.openOverdue === 1 ? 'v2.risiko.next.overdueOne' : 'v2.risiko.next.overdueOther', {
        n: c.openOverdue,
      }),
      label: t('v2.risiko.nav.measuresRegister'),
      route: `massnahmen?m=${encodeURIComponent(M.oldestOverdue().id)}`,
    };
  if (c.reviewOverdue)
    return {
      stage: 'evidence',
      priority: 4,
      text: t(reviewsOverdueKey(c.reviewOverdue), { n: c.reviewOverdue }),
      label: t('v2.risiko.nav.measuresRegister'),
      route: 'massnahmen',
    };
  return null;
}

/** Proposal of the module for the next step of the overview. */
const next = () =>
  openWork() ||
  (store.get('compare.baselineData')
    ? null
    : {
        stage: 'baseline',
        priority: 8,
        text: t('v2.risiko.next.baseline'),
        label: t('v2.risiko.next.baselineAction'),
        route: 'risiko/vergleich',
      });
