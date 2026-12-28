// EU-KI-VO-Check: routes kivo/einstufung and kivo/pflichten, nav status, export cards, search
// provider and the „Systemübersicht“ tile. All content and rules come from the shared modules.
import './style.css';
import { h, icon, clear } from '../../lib/dom.js';
import { afterPress } from '../../lib/focus.js';
import { moduleName } from '../../lib/module-names.js';
import {
  registerView,
  registerSearch,
  registerTile,
  registerCheckpointSource,
} from '../../lib/registry.js';
import { OBLIGATIONS_CATALOG } from '../../../data/eu-ai-act/obligations.js';
import { AI_ACT_ARTICLE_INFO, getAiActArticleInfo } from '../../../data/eu-ai-act/article-info.js';
import { renderEinstufung } from './einstufung.js';
import { renderPflichten } from './pflichten.js';
import { registerKivoExports } from './exports.js';
import {
  ensureRuntime,
  runtimeState,
  aiact,
  compliance,
  QUESTIONS,
  getQuestion,
  progress,
} from './runtime.js';
import {
  riskMeta,
  riskKeyOf,
  deadlineLabel,
  isOverdue,
  sectionLabel,
  uiText,
  qTitle,
} from './display.js';
import { classBadge, rolesRow } from './ui.js';
import { openFacts, classificationState, railStatus } from './status-model.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';

const plural = (n) => (n === 1 ? 'one' : 'other');

/** Mount a view and re-render it on document changes (deferred so actions finish first). */
function live(renderFn) {
  return (el, shellCtx) => {
    let queued = false;
    const draw = () => {
      const y = el.scrollTop;
      clear(el);
      renderFn(el, ctx);
      el.scrollTop = y;
    };
    // Local re-render keeps scroll position and focus handling inside the view (shell rerender resets both).
    const ctx = Object.assign(Object.create(shellCtx), {
      rerender: draw,
      params: shellCtx.params,
      route: shellCtx.route,
    });
    const drawQueued = () => {
      queued = false;
      if (el.isConnected) draw();
    };
    const off = ctx.store.subscribe((e) => {
      if (!el.isConnected) {
        off();
        return;
      }
      if (e.type !== 'doc' || queued) return;
      queued = true;
      queueMicrotask(() => afterPress(drawQueued));
    });
    renderFn(el, ctx);
  };
}

function einStatus(ctx) {
  ensureRuntime(ctx.store);
  const st = runtimeState();
  const n = (st.answerPath || []).length;
  // One derivation with the closing card and the overview tile: open facts keep the rail yellow.
  const rs = railStatus(st);
  if (rs.kind === 'review') return { state: rs.state, text: t('v2.kivo.nav.reviewImport') };
  if (rs.kind === 'rules') return { state: rs.state, text: t('v2.kivo.ein.ruleChangeConfirm') };
  if (rs.kind === 'open')
    return {
      state: rs.state,
      text: t(`v2.kivo.nav.classifiedOpen.${plural(rs.open)}`, {
        label: riskMeta(riskKeyOf(st)).label,
        n: rs.open,
      }),
    };
  if (rs.kind === 'done') return { state: rs.state, text: `${riskMeta(riskKeyOf(st)).label}` };
  if (rs.kind === 'none') return { state: rs.state, text: t('v2.kivo.nav.notStarted') };
  const p = progress();
  const q = getQuestion(st.currentQuestion);
  return {
    state: 'part',
    p: Math.max(8, Math.min(92, p.percentage || 0)),
    text: t(`v2.kivo.nav.answersInSection.${plural(n)}`, {
      n,
      section: sectionLabel(q?.section || 'gate'),
    }),
  };
}

function pflStatus(ctx) {
  ensureRuntime(ctx.store);
  const st = aiact();
  if (!st.completed) return { state: 'none', text: t('v2.kivo.nav.afterClassification') };
  const c = compliance(st);
  if (!c.obligations.length) return { state: 'done', text: t('v2.kivo.nav.noObligations') };
  const attn =
    c.obligations.some((o) => o.items.length && isOverdue(o)) ||
    c.attestationReviewRequiredCount > 0;
  if (!c.totalCount && !attn) return { state: 'none', text: t('v2.kivo.nav.noOperativeItems') };
  if (c.remainingCount === 0 && !attn)
    return {
      state: 'done',
      text: t(`v2.kivo.nav.groupsMet.${plural(c.obligations.length)}`, { n: c.obligations.length }),
    };
  return {
    state: attn ? 'attn' : 'part',
    p: c.pct,
    text: t('v2.kivo.nav.pctOpen', { pct: c.pct, n: c.remainingCount }),
  };
}

export function register() {
  registerView({
    route: 'kivo/einstufung',
    module: 'euAiAct',
    title: t('v2.kivo.nav.titleClassification'),
    nav: {
      group: 'EU-KI-VO-Check',
      label: t('v2.kivo.common.classification'),
      order: 1,
      icon: 'para',
      status: einStatus,
    },
    render: live(renderEinstufung),
  });
  registerView({
    route: 'kivo/pflichten',
    module: 'euAiAct',
    title: t('v2.kivo.nav.titleResult'),
    nav: {
      group: 'EU-KI-VO-Check',
      label: t('v2.kivo.common.resultObligations'),
      order: 2,
      icon: 'checkSq',
      status: pflStatus,
    },
    render: live(renderPflichten),
  });
  registerKivoExports();

  // Open EU AI Act checklist points for the measures register ("Aus offenen Prüfpunkten").
  // Same source as the shared open-items detector (measures/open-items.js → buildEuAiActComplianceViewState).
  registerCheckpointSource({
    module: 'euAiAct',
    label: t('v2.kivo.checkpoint.label'),
    list(ctx) {
      ensureRuntime(ctx.store);
      const st = aiact();
      if (!st.completed) return [];
      return compliance(st).obligations.flatMap((o) =>
        o.items
          .filter((it) => !it.complete && it.completionRequired !== false)
          .map((it) => ({
            key: `euAiAct:${it.key}`,
            title: uiText(it.text),
            detail: [
              uiText(o.article),
              o.title,
              deadlineLabel(o.deadlineInfo),
              // The state of the transition rule says itself that the duty does not apply now.
              it.designChangeOnly
                ? null
                : it.completionLayer === 'future-readiness'
                  ? t('v2.kivo.checkpoint.preparation')
                  : t('v2.kivo.checkpoint.operative'),
            ]
              .filter(Boolean)
              .join(', '),
            readiness: it.completionLayer === 'future-readiness',
            origin: 'euAiAct',
            link: {
              type: 'euAiActObligation',
              id: it.key,
              obligationId: o.id,
              requirementKey: it.key,
            },
            route: `kivo/pflichten?o=${encodeURIComponent(o.id)}&r=${encodeURIComponent(it.key)}`,
          })),
      );
    },
  });

  registerSearch((q, ctx) => {
    ensureRuntime(ctx.store);
    const res = [];
    for (const id of Object.keys(QUESTIONS)) {
      const qq = getQuestion(id);
      if (`${id} ${qq.title} ${qq.subtitle || ''}`.toLowerCase().includes(q))
        res.push({
          label: uiText(qTitle(qq)),
          sub: `${moduleName('euAiAct')}, ${sectionLabel(qq.section)}`,
          route: 'kivo/einstufung',
          kind: t('v2.kivo.search.kindQuestion'),
        });
    }
    const mine = new Set(aiact().obligations || []);
    for (const o of Object.values(OBLIGATIONS_CATALOG)) {
      if (`${o.title} ${o.article}`.toLowerCase().includes(q))
        res.push({
          label: o.title,
          sub: t(
            mine.has(o.id) ? 'v2.kivo.search.obligationSubMine' : 'v2.kivo.search.obligationSub',
            { article: uiText(o.article) },
          ),
          route: mine.has(o.id) ? `kivo/pflichten?o=${o.id}` : 'kivo/pflichten',
          kind: t('v2.kivo.search.kindObligation'),
        });
    }
    for (const ref of Object.keys(AI_ACT_ARTICLE_INFO)) {
      const info = getAiActArticleInfo(ref, lang());
      if (info && `${ref} ${info.title}`.toLowerCase().includes(q))
        res.push({
          label: uiText(info.title || ref),
          sub: t('v2.kivo.search.articleSub', { ref: uiText(ref) }),
          route: 'kivo/einstufung',
          kind: t('v2.kivo.search.kindArticle'),
        });
    }
    return res.slice(0, 30);
  });

  registerTile({
    module: 'euAiAct',
    order: 2,
    render(el, ctx) {
      ensureRuntime(ctx.store);
      const st = aiact();
      const c = st.completed ? compliance(st) : null;
      const next = c ? nextDeadline(c) : null;
      const openN = st.completed ? openFacts(st.answerPath).length : 0;
      el.append(
        h(
          'div',
          { class: 'stack-s kv-tile' },
          h(
            'div',
            { class: 'spread' },
            h('h3', {}, moduleName('euAiAct')),
            st.completed
              ? openN
                ? h(
                    'span',
                    { class: 'pill warn' },
                    t(`v2.kivo.tile.classifiedOpen.${plural(openN)}`, { n: openN }),
                  )
                : h('span', { class: 'pill ok' }, t('v2.kivo.tile.classified'))
              : h(
                  'span',
                  { class: 'pill neutral' },
                  (st.answerPath || []).length
                    ? t(`v2.kivo.tile.running.${plural(st.answerPath.length)}`, {
                        n: st.answerPath.length,
                      })
                    : t('v2.kivo.tile.notClassified'),
                ),
          ),
          st.completed ? classBadge(riskKeyOf(st)) : null,
          st.completed ? rolesRow(st) : null,
          c
            ? h(
                'span',
                { class: 'kv-small' },
                t('v2.kivo.tile.summary', {
                  groups: t(`v2.kivo.tile.groups.${plural(c.obligations.length)}`, {
                    n: c.obligations.length,
                  }),
                  open: t(`v2.kivo.head.sumOpen.${plural(c.remainingCount)}`, {
                    n: c.remainingCount,
                  }),
                  pct: c.pct,
                }),
              )
            : null,
          next
            ? h(
                'span',
                { class: 'kv-small faint' },
                // A date in the past is not a "next deadline": the duty applies since that day.
                t(next.past ? 'v2.kivo.tile.appliesSince' : 'v2.kivo.tile.nextDeadline', {
                  title: next.title,
                  label: next.label,
                }),
              )
            : null,
          (() => {
            const n = tileNext(ctx);
            return h(
              'button',
              { class: 'btn s pri', type: 'button', onclick: () => ctx.go(n.route) },
              n.label,
              icon('chevron', 12),
            );
          })(),
        ),
      );
    },
    next: tileNext,
  });
}

function nextDeadline(c) {
  const today = c.currentLegalAsOf;
  const open = c.obligations.filter((o) => !o.isDone && o.items.length);
  const dated = open
    .map((o) => ({ o, d: o.deadlineInfo?.date || o.deadlineInfo?.operativeDeadlineDate }))
    .filter((x) => x.d);
  const future = dated.filter((x) => x.d >= today).sort((a, b) => a.d.localeCompare(b.d))[0];
  const pick = future || dated.sort((a, b) => a.d.localeCompare(b.d))[0];
  return pick
    ? {
        title: pick.o.title,
        label: deadlineLabel(pick.o.deadlineInfo) || pick.d,
        past: pick.d < today,
      }
    : null;
}

function tileNext(ctx) {
  ensureRuntime(ctx.store);
  const st = aiact();
  const state = classificationState(st);
  if (state === 'review' || state === 'rules')
    return {
      text: t(state === 'rules' ? 'v2.kivo.next.ruleChangeText' : 'v2.kivo.next.reviewImportText'),
      label: t('v2.kivo.next.reviewImportLabel'),
      route: 'kivo/einstufung',
      priority: 1,
    };
  if (!(st.answerPath || []).length)
    return {
      text: t('v2.kivo.next.startText'),
      label: t('v2.kivo.common.startClassification'),
      route: 'kivo/einstufung',
      priority: 3,
    };
  if (!st.completed)
    return {
      text: t('v2.kivo.next.continueText'),
      label: t('v2.kivo.common.continueClassification'),
      route: 'kivo/einstufung',
      priority: 3,
    };
  const c = compliance(st);
  const overdue = c.obligations.find((o) => o.items.length && isOverdue(o));
  if (overdue)
    return {
      text: t('v2.kivo.next.overdueText', { title: overdue.title }),
      label: t('v2.kivo.next.overdueLabel'),
      route: `kivo/pflichten?o=${overdue.id}`,
      priority: 1,
    };
  if (state === 'open') {
    const n = openFacts(st.answerPath).length;
    return {
      text: t(`v2.kivo.next.openFactsText.${plural(n)}`, { n }),
      label: t('v2.kivo.next.openFactsLabel'),
      route: 'kivo/einstufung',
      priority: 2,
    };
  }
  if (c.attestationReviewRequiredCount)
    return {
      text: t(`v2.kivo.next.reattestText.${plural(c.attestationReviewRequiredCount)}`, {
        n: c.attestationReviewRequiredCount,
      }),
      label: t('v2.kivo.next.reattestLabel'),
      route: 'kivo/pflichten',
      priority: 2,
    };
  const first = c.nextItems[0];
  if (first)
    return {
      text: t('v2.kivo.next.itemText', { text: uiText(first.text) }),
      label: t('v2.kivo.next.itemLabel'),
      route: `kivo/pflichten?o=${first.obligationId}&r=${encodeURIComponent(first.key)}`,
      priority: 4,
    };
  return {
    text: !c.obligations.length
      ? t('v2.kivo.next.noObligationsText')
      : c.totalCount
        ? t('v2.kivo.next.noOpenText')
        : t('v2.kivo.next.noOperativeText'),
    label: t('v2.kivo.next.exportsLabel'),
    route: 'export',
    priority: 8,
  };
}
