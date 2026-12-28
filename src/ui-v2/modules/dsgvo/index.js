// DSGVO-Check module. Routes dsgvo/bewertung, dsgvo/bericht.
import './style.css';
import { h, icon } from '../../lib/dom.js';
import { moduleName } from '../../lib/module-names.js';
import { store } from '../../lib/store.js';
import {
  registerView,
  registerSearch,
  registerTile,
  registerCheckpointSource,
} from '../../lib/registry.js';
import { t } from '../../lib/rkf.js';
import { measureForFlag } from './actions.js';
import { renderBewertung } from './bewertung.js';
import { renderBericht } from './bericht.js';
import { openAuthorityQuestion } from '../../../data/dsgvo/muss-liste.js';
import { registerDsgvoExports } from './exports.js';
import {
  model,
  QUESTIONS,
  Q_BY_ID,
  qText,
  qHelp,
  secTag,
  qRef,
  secTitle,
  FLAGS,
  FLAG_BY_ID,
  activeTriggers,
  artRef,
  articleInfo,
  answerLabel,
  G,
  riskLabel,
  riskTone,
  SECTION_KEYS,
  finalState,
} from './engine.js';

const m = () => model(store.doc);
/** Completion state with the answer changes of this session (one source, engine.finalState). */
const fstate = (x) => finalState(x, Number(store.ui('dsgvo', {}).editedAfterFinal || 0));
/** Obligations of the role not yet fulfilled with evidence (0 without a role). */
const evidenceOpen = (x) =>
  x.role && x.oblSummary
    ? Math.max(0, x.oblSummary.applicable - x.oblSummary.evidencedFulfilled)
    : 0;

export function register() {
  registerView({
    route: 'dsgvo/bewertung',
    module: 'dsgvo',
    title: t('v2.dsgvo.route.assessmentTitle'),
    nav: {
      group: 'DSGVO-Check',
      label: t('v2.dsgvo.nav.assessment'),
      icon: 'para',
      order: 1,
      status(ctx) {
        const x = m(ctx);
        const o = x.overall;
        // Same wording as the other modules' first step ("Noch nicht begonnen").
        if (!o.answered) return { state: 'none', text: t('v2.dsgvo.nav.notStarted') };
        // Answered completely but changed since the completion: attention, not a done tick.
        if (o.answered === o.total && fstate(x).changed)
          return {
            state: 'attn',
            p: 100,
            text: t('v2.dsgvo.nav.answered', { answered: o.answered, total: o.total }),
          };
        if (o.answered === o.total)
          return {
            state: 'done',
            p: 100,
            text: t('v2.dsgvo.nav.answered', { answered: o.answered, total: o.total }),
          };
        return {
          state: 'part',
          p: o.percent,
          text: t('v2.dsgvo.nav.answered', { answered: o.answered, total: o.total }),
        };
      },
    },
    render: renderBewertung,
  });
  registerView({
    route: 'dsgvo/bericht',
    module: 'dsgvo',
    title: t('v2.dsgvo.route.reportTitle'),
    nav: {
      group: 'DSGVO-Check',
      label: t('v2.dsgvo.nav.report'),
      icon: 'doc',
      order: 2,
      status(ctx) {
        const x = m(ctx);
        if (!x.answeredAny) return { state: 'none', text: t('v2.dsgvo.nav.noInput') };
        // Recommendations of high priority: gaps that the check itself found.
        const findings = x.recs.items.filter((r) => r.priority === 'high').length;
        if (x.finalizedAt) {
          if (fstate(x).changed) return { state: 'attn', text: t('v2.dsgvo.nav.changedSinceFinal') };
          // The rules changed and give another level for the same answers: completed again to confirm it.
          if (fstate(x).levelThen) return { state: 'attn', text: t('v2.dsgvo.nav.confirmResult') };
          // Outside the scope of the GDPR, the other questions and the obligations do not apply.
          if (x.ev.status === 'not-applicable')
            return { state: 'done', text: t('v2.dsgvo.nav.finalizedNotApplicable') };
          if (x.overall.answered < x.overall.total)
            return { state: 'attn', text: t('v2.dsgvo.nav.finalizedWithOpen') };
          // Completed, but not a plain "done": the DPIA check or evidence of an obligation is open.
          if (x.banner.status === 'review-required')
            return { state: 'attn', done: true, open: 'dpia', findings, text: t('v2.dsgvo.nav.finalizedDpiaOpen') };
          if (evidenceOpen(x))
            return {
              state: 'attn',
              done: true,
              open: 'evidence',
              findings,
              text: t('v2.dsgvo.nav.finalizedEvidenceOpen', { n: evidenceOpen(x) }),
            };
          return { state: 'done', findings, text: t('v2.dsgvo.nav.finalized') };
        }
        return {
          state: x.banner.tone === 'danger' || x.banner.tone === 'warning' ? 'attn' : 'part',
          p: x.overall.percent,
          text: t('v2.dsgvo.nav.notFinalized'),
        };
      },
    },
    render: renderBericht,
  });
  registerDsgvoExports();

  // Open GDPR checkpoints (with checkpoint label, including „DSFA erforderlich“) without an active
  // measure go to the measure register („Aus offenen Prüfpunkten“), which creates them with the link
  // gdprCheckpoint.
  registerCheckpointSource({
    module: 'dsgvo',
    label: t('v2.dsgvo.checkpoints.sourceLabel'),
    list(ctx) {
      const x = m(ctx);
      return x.checkpoints
        .filter((f) => !measureForFlag(f))
        .map((f) => {
          const F = FLAG_BY_ID.get(f);
          const trig = activeTriggers(F, x.flat).map((tg) => {
            const e = Q_BY_ID.get(tg.qid);
            return `${qRef(e)}: ${answerLabel(e.q, tg.ans)}`;
          });
          return {
            key: `dsgvo:${f}`,
            title: F?.label || f,
            detail: trig.length
              ? t('v2.dsgvo.checkpoints.detailTriggered', { triggers: trig.join(', ') })
              : t('v2.dsgvo.checkpoints.detailVerdict', { verdict: x.banner.label }),
            origin: 'gdpr',
            link: { type: 'gdprCheckpoint', id: f, flagId: f },
            route: `dsgvo/bewertung?flag=${encodeURIComponent(f)}`,
          };
        });
    },
  });

  registerSearch((q, ctx) => {
    const out = [];
    for (const e of QUESTIONS) {
      const text = qText(e.q);
      if (
        text.toLowerCase().includes(q) ||
        e.q.id.includes(q) ||
        qHelp(e.q).toLowerCase().includes(q)
      )
        out.push({
          label: text.length > 90 ? text.slice(0, 88) + '…' : text,
          sub: t('v2.dsgvo.search.questionSub', {
            section: secTag(e.sec),
            no: e.no,
            article: artRef(e.q.article),
          }),
          route: `dsgvo/bewertung?q=${e.q.id}`,
          kind: t('v2.dsgvo.search.kindQuestion'),
        });
      if (out.length > 12) break;
    }
    const x = m(ctx);
    for (const f of FLAGS)
      if (f.label.toLowerCase().includes(q))
        out.push({
          label: f.label,
          sub: t('v2.dsgvo.search.flagSub', {
            state: t(x.ev.flags.has(f.id) ? 'v2.dsgvo.flag.active' : 'v2.dsgvo.flag.inactive'),
            kind: t(f.live ? 'v2.dsgvo.flag.kindCheckpoint' : 'v2.dsgvo.flag.kindInternal'),
          }),
          route: `dsgvo/bewertung?flag=${f.id}`,
          kind: t('v2.dsgvo.search.kindCheckpoint'),
        });
    const seen = new Set();
    for (const e of QUESTIONS) {
      const info = articleInfo(e.q.article);
      if (!info || seen.has(info.key)) continue;
      if (info.key.toLowerCase().includes(q) || info.title.toLowerCase().includes(q)) {
        seen.add(info.key);
        out.push({
          label: `${artRef(info.key)}: ${info.title}`,
          sub: t('v2.dsgvo.search.articleSub', { section: secTag(e.sec), no: e.no }),
          route: `dsgvo/bewertung?q=${e.q.id}`,
          kind: t('v2.dsgvo.search.kindArticle'),
        });
      }
    }
    return out.slice(0, 24);
  });

  registerTile({
    module: 'dsgvo',
    order: 3,
    render(el, ctx) {
      const x = m(ctx);
      const nx = nextStep(x);
      el.append(
        h(
          'div',
          { class: 'stack-s ds-tile' },
          h(
            'div',
            { class: 'spread' },
            h('h3', {}, moduleName('dsgvo')),
            h(
              'span',
              { class: `pill num ${x.overall.percent >= 100 ? 'ok' : 'neutral'}` },
              t('v2.dsgvo.tile.progress', { percent: x.overall.percent }),
            ),
          ),
          h(
            'div',
            { class: `ds-tile-v tone-${x.answeredAny ? x.banner.tone : 'neutral'}` },
            x.answeredAny ? x.banner.label : t('v2.dsgvo.verdict.none'),
          ),
          x.answeredAny && x.dsfa ? h('span', { class: 'faint' }, x.dsfa.text) : null,
          // No separate reasoning-stage line: the verdict already names its basis ("Muss-Liste,
          // Art. 35 Abs. 4"), a second line would repeat it. The stage stays in the verdict tab and report.
          // Without answers there are no checkpoints and no risk yet: no pills on the empty card.
          !x.answeredAny
            ? null
            : h(
                'div',
                { class: 'row' },
                h(
                  'span',
                  { class: `pill ${x.checkpoints.length ? 'warn' : 'neutral'}` },
                  t(
                    x.checkpoints.length === 1
                      ? 'v2.dsgvo.count.checkpoints.one'
                      : 'v2.dsgvo.count.checkpoints.other',
                    { n: x.checkpoints.length },
                  ),
                ),
                // Changed since the completion: the card says so, like rail and report.
                fstate(x).changed
                  ? h('span', { class: 'pill warn' }, t('v2.dsgvo.nav.changedSinceFinal'))
                  : fstate(x).levelThen
                    ? h('span', { class: 'pill warn' }, t('v2.dsgvo.nav.confirmResult'))
                    : null,
                // Background signals are internal rule state: not counted on the card. Open evidence of
                // the obligations status is, so "abgeschlossen" never stands alone next to it.
                evidenceOpen(x)
                  ? h(
                      'span',
                      { class: 'pill warn' },
                      t('v2.dsgvo.report.evidenceOpen', { n: evidenceOpen(x) }),
                    )
                  : null,
                x.overall.answered < x.overall.total
                  ? h(
                      'span',
                      {
                        class: 'pill none',
                        title: [t('v2.dsgvo.risk.provisionalHint'), ...x.riskNotes].join('. '),
                      },
                      t('v2.dsgvo.risk.provisional', { level: riskLabel(x.ev.riskLevel) }),
                    )
                  : h(
                      'span',
                      {
                        class: `pill ${riskTone(x.ev.riskLevel)}`,
                        title: x.riskNotes.join(' ') || null,
                      },
                      t('v2.dsgvo.risk.tile', { level: riskLabel(x.ev.riskLevel) }),
                    ),
              ),
          h(
            'button',
            { class: 'btn s pri', type: 'button', onclick: () => ctx.go(nx.route) },
            nx.label,
            icon('chevron', 12),
          ),
        ),
      );
    },
    next: (ctx) => nextStep(m(ctx)),
  });
}

/** Next sensible step of the module (priority 1 = urgent … 9 = optional). */
function nextStep(x) {
  if (!x.answeredAny)
    return {
      text: t('v2.dsgvo.next.start.text'),
      label: t('v2.dsgvo.next.start.label'),
      route: 'dsgvo/bewertung?q=scope-1',
      priority: 3,
    };
  if (x.ev.status === 'not-applicable' && (!x.finalizedAt || fstate(x).changed))
    return {
      text: t('v2.dsgvo.next.notApplicable.text'),
      label: t('v2.dsgvo.next.notApplicable.label'),
      route: 'dsgvo/bericht',
      priority: 5,
    };
  const review = x.banner.review;
  if (x.banner.status === 'review-required') {
    if (x.banner.reason === 'art35-3-evaluation-open')
      return {
        text: t('v2.dsgvo.next.evaluation.text'),
        label: t('v2.dsgvo.next.evaluation.label'),
        route: 'dsgvo/bewertung?q=dsfa-1b',
        priority: 2,
      };
    const authority = openAuthorityQuestion(x.flat);
    if (review?.manualRequired && authority) {
      const key = authority === 'scope-sector-type' ? 'manual' : 'country';
      return {
        text: t(`v2.dsgvo.next.${key}.text`),
        label: t(`v2.dsgvo.next.${key}.label`),
        route: `dsgvo/bewertung?q=${authority}`,
        priority: 2,
      };
    }
    const facts = x.ev.dpia.openFacts;
    if (facts.length)
      return {
        text: t(facts.length === 1 ? 'v2.dsgvo.next.facts.textOne' : 'v2.dsgvo.next.facts.text', {
          n: facts.length,
        }),
        label: t('v2.dsgvo.next.facts.label'),
        route: `dsgvo/bewertung?q=${facts[0]}`,
        priority: 2,
      };
    // Public body or another jurisdiction: the list is checked outside the application, so the
    // steps below lead to what is open here (recommendations, questions, completion).
    if (!review?.manualRequired) {
      const open = (review?.total || 0) - (review?.reviewed || 0);
      return {
        text: t('v2.dsgvo.next.muss.text', { n: open }),
        label: t('v2.dsgvo.next.muss.label'),
        route: 'dsgvo/bewertung?sec=dsfa',
        priority: 2,
      };
    }
  }
  const high = x.recs.items.find((a) => a.priority === 'high');
  if (high)
    return {
      text: t('v2.dsgvo.next.high.text', { title: high.title }),
      label: t('v2.dsgvo.next.high.label'),
      route: 'dsgvo/bewertung?tab=pruef',
      priority: 2,
    };
  const firstOpen = x.sections.find((s) => s.answered < s.total);
  if (firstOpen)
    return {
      text: t(
        firstOpen.total - firstOpen.answered === 1
          ? 'v2.dsgvo.next.open.text.one'
          : 'v2.dsgvo.next.open.text.other',
        { n: firstOpen.total - firstOpen.answered, section: secTitle(firstOpen.key) },
      ),
      label: t('v2.dsgvo.next.open.label'),
      route: `dsgvo/bewertung?sec=${firstOpen.key}`,
      priority: 4,
    };
  if (x.oblSummary?.applicable && x.oblSummary.coverage < 100)
    return {
      text: t('v2.dsgvo.next.obl.text', { coverage: x.oblSummary.coverage }),
      label: t('v2.dsgvo.next.obl.label'),
      route: 'dsgvo/bewertung?tab=nachweis',
      priority: 6,
    };
  if (fstate(x).changed)
    return {
      text: t('v2.dsgvo.next.changed.text'),
      label: t('v2.dsgvo.next.finalize.label'),
      route: 'dsgvo/bericht',
      priority: 5,
    };
  const { levelThen } = fstate(x);
  if (levelThen)
    return {
      text: t('v2.dsgvo.final.rulesChanged', {
        then: riskLabel(levelThen),
        now: riskLabel(x.ev.riskLevel),
      }),
      label: t('v2.dsgvo.next.finalize.label'),
      route: 'dsgvo/bericht',
      priority: 5,
    };
  if (!x.finalizedAt)
    return {
      text: t('v2.dsgvo.next.finalize.text'),
      label: t('v2.dsgvo.next.finalize.label'),
      route: 'dsgvo/bericht',
      priority: 6,
    };
  return {
    text: t('v2.dsgvo.next.done.text'),
    label: t('v2.dsgvo.nav.report'),
    route: 'dsgvo/bericht',
    priority: 9,
  };
}

export { SECTION_KEYS, G };
