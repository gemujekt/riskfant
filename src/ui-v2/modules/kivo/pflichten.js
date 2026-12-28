import { exportCard } from '../../views/export-center.js';
// View kivo/pflichten: result head + obligations as a work list (compliance projection).
import { h, icon, append } from '../../lib/dom.js';
import { moduleName } from '../../lib/module-names.js';
import { dsfaCitation } from '../../lib/article-ref.js';
import { OBLIGATIONS_CATALOG } from '../../../data/eu-ai-act/obligations.js';
import {
  AI_ACT_NORM_CALENDAR,
  resolveAiActDeadline,
  getAiActDeadlineLabel,
  getAiActDeadlineStatusLabel,
} from '../../../data/eu-ai-act/norm-calendar.js';
import { START_DATE_OPEN_STATUS } from '../../../data/eu-ai-act/annex-iii-exception-start.js';
import { DESIGN_CHANGE_STATUS, bothAnnexesNote } from '../../../data/eu-ai-act/transition-rule.js';
import { toEuAiActLegalCalendarDate } from '../../../data/eu-ai-act/legal-date.js';
import { isSectionBOnly, resolveFriaStart } from '../../../data/eu-ai-act/high-risk-start.js';
import { scopeOpenNote } from '../../../data/eu-ai-act/section-b-scope.js';
import { openFacts } from './status-model.js';
import { SOURCE_REPLACED_REASON } from '../../../core/eu-ai-act-compliance-state.js';
import { getEuAiActLocalizedEvidenceField } from '../../../data/eu-ai-act/evidence-i18n.js';
import { buildEuAiActExportProvenance } from '../../../export/eu-ai-act-provenance.js';
import {
  buildDoraEvidenceReportModel,
  isDoraFinancialContext,
  DORA_PANEL_I18N,
  DORA_TOPIC_DE,
  DORA_EVIDENCE_LABEL_DE,
  pickDoraLang,
} from '../../../data/crosswalk/aiact-dora.js';
import { CROSSWALK_AREAS } from '../../../data/crosswalk/aiact-dsgvo.js';
import { t, gdprScoring, dsfaBannerModel } from '../../lib/rkf.js';
import { aiActSide, obligationIdsOf } from '../dsgvo/crosswalk-ai.js';
import {
  ensureRuntime,
  aiact,
  compliance,
  actions,
  friaState,
  friaSlice,
  friaHasContent,
  normalizeFriaSlice,
  FRIA_FIELDS,
  findMeasure,
  isActive,
  createMeasure,
  canReject,
  rejectMeasure,
  getQuestion,
  EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_LENGTH,
} from './runtime.js';
import {
  wt,
  riskKeyOf,
  riskMeta,
  isOverdue,
  isScopeOpen,
  scopeOpenLabel,
  deadlineLabel,
  withPrefix,
  pathLabel,
  fmtIso,
  localizeTree,
  basisOf,
  plainTitle,
  uiText,
  searchText,
  answerLabelFor,
} from './display.js';
import {
  referenceCatalog,
  footerNav,
  legalLine,
  legalStatusChip,
  systemChip,
  classBadge,
  rolesRow,
  notesList,
  basisList,
  decisionPath,
  deadlineCell,
  articleChip,
  pctBar,
  normChain,
  codeText,
} from './ui.js';
import { lang } from '../../lib/lang.js';
import { emptyText } from '../../lib/empty.js';
import { storedTextArea } from '../../lib/stored-text.js';

const plural = (n) => (n === 1 ? 'one' : 'other');
const pctText = (n) => t('v2.kivo.common.percent', { n });
const LAYERS = [
  ['all', t('v2.kivo.layer.all')],
  ['operative-compliance', t('v2.kivo.layer.operative')],
  ['future-readiness', t('v2.kivo.layer.readiness')],
  ['optional-implementation-support', t('v2.kivo.layer.optional')],
  ['superseded-history', t('v2.kivo.layer.superseded')],
];
const LAYER_LABEL = {
  'operative-compliance': t('v2.kivo.layerLabel.operative'),
  'future-readiness': t('v2.kivo.layerLabel.readiness'),
  'optional-implementation-support': t('v2.kivo.layerLabel.optional'),
  'superseded-history': t('v2.kivo.layerLabel.superseded'),
};

const ap = (el, ...k) => append(el, k);

export function renderPflichten(el, ctx) {
  const { store } = ctx;
  ensureRuntime(store);
  const st = aiact();
  const comp = compliance(st);
  const ui = store.ui('kivo.pfl', () => ({
    open: {},
    status: 'all',
    layer: 'all',
    q: '',
    focus: null,
    flash: null,
  }));
  if (ctx.params?.o) {
    ui.open[ctx.params.o] = true;
    ui.flash = ctx.params.r || `o:${ctx.params.o}`;
    ctx.params = {};
  }
  let provenance = null;
  try {
    provenance = buildEuAiActExportProvenance({
      complianceView: comp,
      assessmentState: st,
      assessmentAsOf: comp.assessmentAsOf,
    });
  } catch (e) {
    console.warn('[kivo] provenance', e);
  }

  const page = h('div', { class: 'page kv-page' });
  ap(
    page,
    h(
      'div',
      { class: 'page-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('div', { class: 'eyebrow' }, moduleName('euAiAct')),
        h('h1', {}, t('v2.kivo.common.resultObligations')),
        h('p', {}, t('v2.kivo.pfl.intro')),
      ),
      h('div', { class: 'row' }, legalStatusChip(ctx, comp, provenance)),
    ),
  );

  if (!st.completed) {
    ap(
      page,
      legalLine(ctx),
      h(
        'div',
        { class: 'panel empty' },
        icon('list', 28),
        h('h3', {}, t('v2.kivo.pfl.noResult')),
        h(
          'p',
          {},
          (st.answerPath || []).length
            ? t(`v2.kivo.pfl.running.${plural(st.answerPath.length)}`, { n: st.answerPath.length })
            : t('v2.kivo.pfl.startHint'),
        ),
        h(
          'button',
          { class: 'btn pri', type: 'button', onclick: () => ctx.go('kivo/einstufung') },
          (st.answerPath || []).length
            ? t('v2.kivo.common.continueClassification')
            : t('v2.kivo.common.startClassification'),
        ),
      ),
      catalogueAll(ctx, st, comp),
      referenceCatalog(),
    );
    localizeTree(page);
    el.append(page);
    return;
  }

  ap(
    page,
    resultHead(ctx, st, comp),
    legalLine(ctx),
    kpis(comp),
    reviewDetails(comp),
  );
  const list = h('div', { class: 'stack' });
  ap(list, filters(ctx, ui), obligationList(ctx, st, comp, ui));
  const side = h('aside', { class: 'kv-side stack' }, tracker(ctx, comp));
  ap(page, h('div', { class: 'kv-work' }, list, side));
  // The deadline timeline spans the full width below the work list: in the side column it would leave
  // an empty area of a screen height beside the closed obligation cards.
  ap(page, timeline(ctx, comp, st));
  ap(
    page,
    h(
      'div',
      { class: 'kv-below' },
      dsfaBridge(ctx),
      friaBlock(ctx),
      doraBlock(ctx, st),
      crosswalk(ctx, st),
    ),
    pathBlock(ctx, st),
    exportsShort(ctx),
    restartBlock(ctx),
    catalogueAll(ctx, st, comp),
    referenceCatalog(),
    footerNav(ctx, { prev: ['kivo/einstufung', t('v2.kivo.pfl.toClassification')] }),
  );
  localizeTree(page);
  el.append(page);

  if (ui.focus) {
    page.querySelector(`[data-fk="${CSS.escape(ui.focus)}"]`)?.focus();
    ui.focus = null;
  }
  requestAnimationFrame(() => {
    if (ui.flash) {
      const n = ui.flash.startsWith('o:')
        ? page.querySelector(`#kv-obl-${CSS.escape(ui.flash.slice(2))}`)
        : page.querySelector(`[data-rkey="${CSS.escape(ui.flash)}"]`);
      if (n) {
        n.scrollIntoView({ block: 'center' });
        n.classList.add('flash');
        setTimeout(() => n.classList.remove('flash'), 1600);
      }
      ui.flash = null;
    }
  });
}

// ── Result head ───────────────────────────────────────────────────────────────
function resultHead(ctx, st, comp) {
  const key = riskKeyOf(st);
  const m = riskMeta(key);
  const obls = st.obligations || [];
  const r3 = getQuestion('R3');
  const lbl = (q, v) =>
    (q && answerLabelFor(q.id, v)) || q?.options?.find((o) => o.value === v)?.label || v;
  const e4 = Array.isArray(st.answers?.E4) ? st.answers.E4 : [];
  const facts = [
    // The result of a model already names it.
    st.isGPAI && !key.startsWith('gpaiModel')
      ? h(
          'span',
          { class: 'pill info' },
          t('v2.kivo.common.gpai'),
          st.gpaiSystemicRisk ? t('v2.kivo.head.systemicRisk') : '',
        )
      : null,
    obls.includes('notifyNCA') || obls.includes('annexIIIExceptionDueDiligence')
      ? h('span', { class: 'pill info' }, t('v2.kivo.head.art63Exception'))
      : null,
    e4.includes('organisationSME')
      ? h('span', { class: 'pill neutral' }, t('v2.kivo.head.sme'))
      : null,
    e4.includes('organisationSMC')
      ? h('span', { class: 'pill neutral' }, t('v2.kivo.head.smc'))
      : null,
    obls.includes('nationalAuthorityRouting') || obls.includes('authorityRouting')
      ? h('span', { class: 'pill neutral' }, t('v2.kivo.head.authorityRouting'))
      : null,
    obls.includes('craArticle15Presumption')
      ? h('span', { class: 'pill neutral' }, t('v2.kivo.head.craPresumption'))
      : null,
    // The Art. 111 transition concerns deadlines: it stands at the deadline timeline (timeline()).
  ].filter(Boolean);
  const prohib = st.prohibitedPractices || [],
    // Selecting the topic alone ('nciiCsamGeneration') is no finding, and a prohibition that already
    // applies stands in the first list.
    future = (st.futureProhibitionPractices || []).filter(
      (v) => v !== 'nciiCsamGeneration' && !prohib.includes(v),
    );
  const practice = (v) => {
    const key = `v2.kivo.practice.${v}`;
    const text = t(key);
    return text && text !== key ? text : lbl(r3, v);
  };
  return h(
    'section',
    { class: `panel kv-head tone-${m.tone}` },
    h(
      'div',
      { class: 'kv-head-main' },
      h(
        'div',
        { class: 'stack-s' },
        h(
          'div',
          { class: 'row' },
          classBadge(key, { size: 'l' }),
          h(
            'span',
            {
              class: 'kv-ref',
            },
            m.ref,
            ' ',
            null,
          ),
        ),
        h(
          'div',
          { class: 'row' },
          h('span', { class: 'faint' }, t('v2.kivo.common.roles')),
          rolesRow(st, {}),
        ),
        facts.length ? h('div', { class: 'row' }, facts) : null,
        resultSentence(comp),
        openFactsNote(ctx, st),
        prohib.length || future.length
          ? h(
              'div',
              { class: 'callout bad' },
              icon('warn'),
              h(
                'div',
                {},
                prohib.length
                  ? h(
                      'div',
                      {},
                      h('b', {}, wt('euAiAct.prohibitedCategories', 'Verbotene KI-Kategorien')),
                      ': ',
                      prohib.map(practice).join(', '),
                    )
                  : null,
                future.length
                  ? h(
                      'div',
                      {},
                      h('b', {}, t('v2.kivo.head.futureProhibited')),
                      ': ',
                      future.map(practice).join(', '),
                    )
                  : null,
              ),
            )
          : null,
      ),
      h(
        'div',
        { class: 'kv-head-kpi' },
        comp.totalCount
          ? [
              h('b', { class: 'num' }, pctText(comp.pct)),
              h(
                'span',
                {},
                t('v2.kivo.head.operativeDone', {
                  checked: comp.checkedCount,
                  total: comp.totalCount,
                }),
              ),
            ]
          : [
              h('b', {}, t('v2.kivo.common.none')),
              h('span', {}, t('v2.kivo.head.noOperativeCurrentLaw')),
            ],
      ),
    ),
    h('div', { class: 'kv-head-notes' }, notesList(st), basisList(st)),
    systemChip(ctx),
  );
}

/** Answers that are still open: the result is only as reliable as they are. */
function openFactsNote(ctx, st) {
  const open = openFacts(st.answerPath);
  if (!open.length) return null;
  return h(
    'div',
    { class: 'callout warn', role: 'note' },
    icon('warn', 14),
    h(
      'div',
      { class: 'stack-s' },
      h('b', {}, t(`v2.kivo.ein.undetermined.${plural(open.length)}`, { n: open.length })),
      h('span', {}, open.map((e) => pathLabel(e.questionId).text).join(', ')),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          { class: 'btn s', type: 'button', onclick: () => reopen(ctx, open[0].questionId) },
          t('v2.kivo.next.openFactsLabel'),
          icon('chevron', 11),
        ),
      ),
    ),
  );
}
/** Opens an answer of the path in the classification. */
function reopen(ctx, qid) {
  actions.revisit(ctx.store, { qid });
  ctx.store.ui('kivo.ein', () => ({})).focusTitle = true;
  ctx.go('kivo/einstufung');
}

/** The start date of the group is open: neither applicable now nor from a named day. */
const isStartOpen = (o) => o.deadlineInfo?.status === START_DATE_OPEN_STATUS;
/** The transition rule of Art. 111(2) replaces the start date of the group. */
const isDesignChangeOnly = (o) => o.deadlineInfo?.status === DESIGN_CHANGE_STATUS;
const hasNoStartDate = (o) => isStartOpen(o) || isDesignChangeOnly(o) || isScopeOpen(o);

// Groups whose legally effective deadline has passed while requirements are still open.
const overdueGroups = (comp) =>
  comp.obligations.filter((o) => o.items.length && isOverdue(o)).length;

/** One sentence with the result: groups, open requirements, passed deadlines. */
function resultSentence(comp) {
  const g = comp.obligations.length;
  const open = comp.remainingCount;
  const late = overdueGroups(comp);
  const parts = [
    t(`v2.kivo.head.sumGroups.${plural(g)}`, {
      n: g,
      now: comp.obligations.filter((o) => o.operativeTotalCount > 0).length,
    }),
    open
      ? t(`v2.kivo.head.sumOpen.${plural(open)}`, { n: open })
      : comp.totalCount
        ? t('v2.kivo.head.sumNoneOpen')
        : null,
    late ? t(`v2.kivo.head.sumLate.${plural(late)}`, { n: late }) : null,
  ].filter(Boolean);
  return h('p', { class: 'kv-sum' }, `${parts.join(', ')}.`);
}

function kpis(comp) {
  const overdue = overdueGroups(comp);
  const k = (b, s, cls) =>
    h('div', { class: `kpi${cls ? ' ' + cls : ''}` }, h('b', {}, b), h('span', {}, s));
  // The completion rate stands once, in the result head above; tiles without a value are left out.
  return h(
    'div',
    { class: 'kpi-row' },
    k(`${comp.obligations.length}`, t(`v2.kivo.kpi.groups.${plural(comp.obligations.length)}`), ''),
    comp.remainingCount
      ? k(
          `${comp.remainingCount}`,
          t(`v2.kivo.kpi.open.${plural(comp.remainingCount)}`),
          'tone-warn',
        )
      : comp.totalCount
        ? h(
            'div',
            { class: 'kpi tone-ok' },
            h('b', { class: 'ds-kpi-txt' }, t('v2.kivo.kpi.noneOpen')),
          )
        : null,
    comp.futureReadinessTotalCount
      ? k(
          `${comp.futureReadinessCheckedCount}/${comp.futureReadinessTotalCount}`,
          t(
            comp.obligations.some(hasNoStartDate)
              ? 'v2.kivo.kpi.readinessOrOpen'
              : 'v2.kivo.kpi.readiness',
          ),
          '',
        )
      : null,
    comp.optionalTotalCount
      ? k(
          `${comp.optionalCompletedCount}/${comp.optionalTotalCount}`,
          t('v2.kivo.kpi.optional'),
          '',
        )
      : null,
    // A duty that already applies and is still open: a task (same tone as the open requirements),
    // not an alarm. The date since when it applies stands on the group itself.
    overdue ? k(`${overdue}`, t(`v2.kivo.kpi.overdue.${plural(overdue)}`), 'tone-warn') : null,
  );
}

/** Confirmations to renew: in a collapsed block, not as an equal-ranking tile. */
function reviewDetails(comp) {
  const a = comp.attestationReviewRequiredCount || 0;
  if (!a) return null;
  return h(
    'details',
    { class: 'disc kv-review-d' },
    h('summary', {}, icon('warn', 13), t('v2.kivo.review.summary', { n: a })),
    h(
      'ul',
      { class: 'disc-b' },
      h('li', {}, t(`v2.kivo.review.reattest.${plural(a)}`, { n: a })),
      comp.obligations.some((o) => o.items.some(guidelinesReplaced))
        ? h('li', {}, t('v2.kivo.item.reattestGuidelines'))
        : null,
    ),
  );
}

function filters(ctx, ui) {
  const seg = (key, opts, label, disabled = false) =>
    h(
      'div',
      { class: 'seg', role: 'radiogroup', 'aria-label': label },
      opts.map(([v, l]) =>
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(ui[key] === v),
            disabled: disabled ? true : null,
            onclick: () => {
              ui[key] = v;
              // Replaced requirements are neither open nor done.
              if (ui.layer === 'superseded-history') ui.status = 'all';
              ctx.rerender();
            },
          },
          l,
        ),
      ),
    );
  return h(
    'div',
    { class: 'stack-s kv-filters' },
    h('h2', {}, wt('euAiAct.yourRequirements', 'Ihre Anforderungen')),
    h(
      'div',
      { class: 'row kv-filter-row' },
      seg(
        'status',
        [
          ['all', t('v2.kivo.filter.all')],
          ['open', t('v2.kivo.filter.open')],
          ['done', t('v2.kivo.filter.done')],
        ],
        t('v2.kivo.filter.status'),
        ui.layer === 'superseded-history',
      ),
      seg('layer', LAYERS, t('v2.kivo.filter.layer')),
      h('input', {
        class: 'input s kv-search',
        type: 'search',
        placeholder: t('v2.kivo.filter.searchPlaceholder'),
        value: ui.q,
        'data-search': '',
        'aria-label': t('v2.kivo.filter.searchAria'),
        oninput: (e) => {
          ui.q = e.target.value;
          clearTimeout(ui._t);
          ui._t = setTimeout(ctx.rerender, 250);
        },
        'data-fk': 'search',
      }),
    ),
  );
}

function obligationList(ctx, st, comp, ui) {
  if (!comp.obligations.length) {
    return h(
      'div',
      { class: 'panel empty' },
      icon('checkSq', 24),
      h('h3', {}, wt('step5.noObligations', 'Keine Pflichten anwendbar.')),
      h('p', {}, t('v2.kivo.obl.noGroups')),
    );
  }
  const q = ui.q.trim().replace(/\u00a0/g, ' ').toLowerCase();
  const found = (...texts) => !q || searchText(...texts).includes(q);
  const wrap = h('div', {
    class: 'stack',
  });
  for (const o of comp.obligations) {
    const match = (it) =>
      (ui.status === 'all' || (ui.status === 'open' ? !it.complete : it.complete)) &&
      (ui.layer === 'all' || it.completionLayer === ui.layer) &&
      found(it.text, it.article, o.title, o.article);
    const items = ui.layer === 'superseded-history' ? [] : o.items.filter(match);
    // Replaced requirements are history, neither open nor done: a status filter leaves them out,
    // so a group whose requirements are all done disappears under "open".
    const sup =
      (ui.layer === 'all' && ui.status === 'all') || ui.layer === 'superseded-history'
        ? o.supersededItems.filter((it) => found(it.text, it.article, o.title))
        : [];
    const groupHit = found(o.title, o.article);
    if (!items.length && !sup.length && !(groupHit && ui.status === 'all' && ui.layer === 'all'))
      continue;
    ap(
      wrap,
      obligationCard(
        ctx,
        o,
        items,
        sup,
        ui,
        Boolean(q) || ui.status !== 'all' || ui.layer !== 'all',
      ),
    );
  }
  // Only when no group is shown at all (a single visible group does not trigger the message).
  if (!wrap.children.length)
    ap(
      wrap,
      h(
        'div',
        { class: 'empty' },
        t('v2.kivo.filter.noMatch'),
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            onclick: () => {
              ui.status = 'all';
              ui.layer = 'all';
              ui.q = '';
              ctx.rerender();
            },
          },
          t('v2.kivo.filter.reset'),
        ),
      ),
    );
  return wrap;
}

function obligationCard(ctx, o, items, sup, ui, forceOpen) {
  const open = forceOpen || ui.open[o.id] === true;
  const noItems = o.items.length === 0;
  // Only voluntary points: the compliance projection reports isDone with 0 %, which must not read as fulfilled.
  const voluntaryOnly = !noItems && !o.totalCount;
  const state = noItems
    ? 'na'
    : voluntaryOnly
      ? 'na'
      : o.isDone
        ? 'done'
        : o.checkedCount
          ? 'part'
          : 'open';
  const bodyId = `kv-obl-b-${o.id}`;
  const layerSummary = [
    o.operativeTotalCount
      ? t('v2.kivo.obl.layerOperative', {
          checked: o.operativeCheckedCount,
          total: o.operativeTotalCount,
        })
      : null,
    o.futureReadinessTotalCount
      ? t(hasNoStartDate(o) ? 'v2.kivo.obl.layerStartOpen' : 'v2.kivo.obl.layerReadiness', {
          checked: o.futureReadinessCheckedCount,
          total: o.futureReadinessTotalCount,
        })
      : null,
    o.optionalTotalCount
      ? t('v2.kivo.obl.layerOptional', {
          checked: o.optionalCompletedCount,
          total: o.optionalTotalCount,
        })
      : null,
  ]
    .filter(Boolean)
    .join(', ');
  // Superseded items are history, not work: own wording with an explanation on hover.
  const supersededNote = o.supersededTotalCount
    ? h(
        'span',
        { class: 'faint', title: t('v2.kivo.obl.layerSupersededTitle') },
        t(`v2.kivo.obl.layerSuperseded.${plural(o.supersededTotalCount)}`, {
          n: o.supersededTotalCount,
        }),
      )
    : null;
  const toggle = () => {
    ui.open[o.id] = !open;
    ctx.rerender();
  };
  const head = h(
    'div',
    { class: 'kv-obl-h' },
    h(
      'button',
      {
        class: 'kv-obl-tg',
        type: 'button',
        'aria-expanded': String(open),
        'aria-controls': bodyId,
        onclick: toggle,
      },
      h(
        'span',
        {
          class: `sti ${state === 'done' ? 'done' : state === 'part' ? 'part' : ''}`,
          css: { '--p': `${o.pct}%` },
          'aria-hidden': 'true',
        },
        state === 'done' ? icon('check', 11) : null,
      ),
      h(
        'span',
        { class: 'grow stack-s' },
        h('b', { class: 'kv-obl-title' }, o.title),
        h(
          'span',
          { class: 'row kv-small' },
          h('span', { class: 'chip kv-wrap' }, normChain(o.article)),
          layerSummary ? h('span', { class: 'faint' }, layerSummary) : null,
          supersededNote,
        ),
      ),
    ),
    deadlineCell(ctx, o),
    voluntaryOnly
      ? h(
          'span',
          {
            class: 'pill neutral',
            title: t('v2.kivo.obl.voluntaryOnlyTitle'),
          },
          t('v2.kivo.obl.voluntaryOnly', {
            checked: o.optionalCompletedCount || 0,
            total: o.optionalTotalCount || o.items.length,
          }),
        )
      : noItems
        ? h(
            'span',
            {
              class: 'pill neutral',
              title: t('v2.kivo.obl.noItemsTitle'),
            },
            t('v2.kivo.obl.noItems'),
          )
        : h(
            'span',
            { class: 'kv-obl-p' },
            pctBar(o.pct, o.pct >= 100 ? '' : o.pct ? '' : 'warn'),
            h('b', { class: 'num' }, pctText(o.pct)),
            h('span', { class: 'faint num' }, `${o.checkedCount}/${o.totalCount}`),
          ),
    // Expand sign at the far right of the card head (same toggle as the title button).
    h(
      'span',
      { class: `kv-obl-pl${open ? ' open' : ''}`, 'aria-hidden': 'true', onclick: toggle },
      h('span', { class: 'tog-sign' }),
    ),
  );
  const card = h(
    'article',
    {
      class: `panel kv-obl ${state}`,
      id: `kv-obl-${o.id}`,
    },
    head,
  );
  if (o.summary) ap(card, h('p', { class: 'kv-obl-sum' }, o.summary));
  if (!open) return card;
  const body = h('div', { class: 'kv-obl-b', id: bodyId });
  const grouped = new Map();
  for (const it of items) {
    const k = `${it.sectionArticle}::${it.sectionTitle}`;
    if (!grouped.has(k)) grouped.set(k, { a: it.sectionArticle, t: it.sectionTitle, items: [] });
    grouped.get(k).items.push(it);
  }
  for (const g of grouped.values()) {
    const sec = h('div', { class: 'kv-sec' });
    if (g.t || (g.a && g.a !== '_'))
      sec.append(h('h4', {}, [g.a !== '_' ? g.a : '', g.t].filter(Boolean).join(': ')));
    sec.append(
      h(
        'ul',
        { class: 'kv-items' },
        g.items.map((it) => itemRow(ctx, it, ui)),
      ),
    );
    ap(body, sec);
  }
  // The answers rule out the exception these requirements are about: named, but nothing to do.
  if (!forceOpen && o.notApplicableItems?.length)
    ap(
      body,
      h(
        'ul',
        { class: 'kv-items sup' },
        o.notApplicableItems.map((it) =>
          h(
            'li',
            { class: 'kv-item sup' },
            h('span', { class: 'kv-it-t' }, it.text),
            h('span', { class: 'chip' }, it.article),
            h(
              'span',
              { class: 'pill neutral', title: t('v2.kivo.obl.ruledOutTitle') },
              t('v2.kivo.common.notApplicable'),
            ),
          ),
        ),
      ),
    );
  if (noItems) ap(body, h('p', { class: 'muted' }, t('v2.kivo.obl.allSuperseded')));
  if (sup.length)
    ap(
      body,
      h(
        'details',
        { class: 'disc' },
        h('summary', {}, t('v2.kivo.obl.supersededSummary', { n: sup.length })),
        h(
          'ul',
          { class: 'disc-b kv-items sup' },
          sup.map((it) =>
            h(
              'li',
              { class: 'kv-item sup' },
              h('span', { class: 'kv-it-t' }, it.text),
              h('span', { class: 'chip' }, it.article),
              h('span', { class: 'pill neutral' }, t('v2.kivo.obl.supersededSince')),
              it.checked ? h('span', { class: 'faint' }, t('v2.kivo.obl.previouslyChecked')) : null,
            ),
          ),
        ),
      ),
    );
  ap(card, body);
  return card;
}

/** The confirmation was given under the earlier version of the guidelines on Art. 50. */
const guidelinesReplaced = (it) =>
  (it.attestationReviewReasons || []).includes(
    `ec-ai-act-art50-guidelines-2026:${SOURCE_REPLACED_REASON}`,
  );

function itemRow(ctx, it, ui) {
  const { store } = ctx;
  const reattest = it.checked === true && it.carriedForwardReviewRequired === true;
  const checked = it.checked === true;
  const cbId = `kv-cb-${it.controlId}`;
  const layer = it.startDateOpen
    ? wt('euAiAct.deadlineStatus.startDateOpen', 'Geltungsbeginn offen')
    : it.designChangeOnly
      ? t('v2.kivo.head.art111Transition')
      : it.scopeOpen
        ? scopeOpenLabel()
        : LAYER_LABEL[it.completionLayer] || it.completionLayer;
  const laterFrom =
    it.completionLayer === 'future-readiness' &&
    !it.startDateOpen &&
    !it.designChangeOnly &&
    !it.scopeOpen;
  const att = it.attestation && it.attestationCurrent ? it.attestation : null;
  const row = h(
    'li',
    {
      class: `kv-item${it.complete ? ' done' : ''}${it.evidenceKey && !it.evidenceComplete ? ' ev-open' : ''}`,
      'data-rkey': it.key,
    },
    h(
      'div',
      { class: 'kv-it-main' },
      h('input', {
        type: 'checkbox',
        id: cbId,
        checked: checked ? true : null,
        'data-fk': `cb:${it.key}`,
        'aria-describedby': `${cbId}-m`,
        onchange: (e) => actions.toggleCheck(store, it, e.target.checked),
      }),
      h(
        'label',
        { for: cbId, class: 'kv-it-t' },
        reattest ? h('span', { class: 'kv-re', 'aria-hidden': 'true' }, '↻ ') : null,
        it.text,
      ),
      h(
        'span',
        { class: 'kv-it-m', id: `${cbId}-m` },
        articleChip(ctx, it.article),
        h(
          'span',
          {
            class: `pill ${it.completionLayer === 'operative-compliance' ? 'accent' : it.completionLayer === 'future-readiness' ? 'info' : 'neutral'}`,
            title: laterFrom
              ? wt('euAiAct.futureReadiness.badge', '') +
                (it.provisionApplicableFrom ? ` (${fmtIso(it.provisionApplicableFrom)})` : '')
              : null,
          },
          layer,
          laterFrom && it.provisionApplicableFrom
            ? t('v2.kivo.item.from', { date: fmtIso(it.provisionApplicableFrom) })
            : '',
        ),
        reattest
          ? h(
              'span',
              { class: 'pill warn' },
              wt('euAiAct.reattestation.badge', 'Erneut bestätigen'),
            )
          : null,
        att
          ? h(
              'span',
              {
                class: 'faint kv-small',
                title: t('v2.kivo.item.attestationTitle', {
                  legalLayer: codeText(att.attestedLegalLayer),
                  layer:
                    LAYER_LABEL[att.attestedCompletionLayer] ||
                    codeText(att.attestedCompletionLayer),
                  from: att.attestedApplicableFrom
                    ? fmtIso(att.attestedApplicableFrom)
                    : emptyText('date'),
                }),
              },
              att.actor
                ? t('v2.kivo.item.attestedBy', { date: fmtIso(att.attestedAt), actor: att.actor })
                : t('v2.kivo.item.attested', { date: fmtIso(att.attestedAt) }),
            )
          : null,
        measureActions(ctx, it),
      ),
    ),
    reattest
      ? h(
          'div',
          { class: 'kv-it-re' },
          guidelinesReplaced(it)
            ? h('p', { class: 'kv-small' }, t('v2.kivo.item.reattestGuidelines'))
            : null,
          h(
            'button',
            {
              type: 'button',
              class: 'btn s',
              'data-fk': `re:${it.key}`,
              onclick: () => {
                ui.focus = `cb:${it.key}`;
                actions.toggleCheck(store, it, true);
              },
            },
            t('v2.kivo.item.reattestButton'),
          ),
        )
      : null,
  );
  if (it.evidenceKey) {
    const evId = `kv-ev-${encodeURIComponent(it.evidenceKey)}`;
    const vol = it.bindingLevel === 'voluntary-non-conclusive';
    row.append(
      h(
        'div',
        { class: 'kv-ev' },
        h(
          'label',
          { for: evId },
          getEuAiActLocalizedEvidenceField(
            it.evidenceKey,
            'label',
            lang(),
            wt('euAiAct.evidence.label', 'Nachweis'),
          ),
          h(
            'span',
            { class: `pill ${vol ? 'neutral' : 'warn'}` },
            vol
              ? wt('euAiAct.evidence.voluntaryBadge', 'Freiwillig')
              : wt('euAiAct.evidence.requiredBadge', 'Nachweis erforderlich'),
          ),
        ),
        storedTextArea({
          id: evId,
          rows: '2',
          maxlength: String(EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_LENGTH),
          'data-fk': `ev:${it.evidenceKey}`,
          // Field hints are not text nodes: plain words applied here (localizeTree skips fields).
          placeholder: uiText(
            getEuAiActLocalizedEvidenceField(
              it.evidenceKey,
              'placeholder',
              lang(),
              wt('euAiAct.evidence.placeholder', ''),
            ),
          ),
          value: it.evidenceNote,
          path: 'euAiAct',
          write: (text) => actions.evidence(store, it.evidenceKey, text),
        }),
        h(
          'span',
          { class: `kv-small ${it.checked && !it.evidenceComplete ? 'kv-warn' : 'faint'}` },
          it.checked && !it.evidenceComplete
            ? wt('euAiAct.evidence.missingHint', '')
            : wt('euAiAct.evidence.persistenceHint', ''),
        ),
      ),
    );
  }
  return row;
}

function measureActions(ctx, it) {
  const { store } = ctx;

  const m = findMeasure(store, it.obligationId, it.key);
  if (!m && it.complete) return null;
  if (!m)
    return h(
      'button',
      {
        class: 'btn s',
        type: 'button',
        onclick: () => {
          const r = createMeasure(store, it);
          ctx.toast(r.duplicate ? t('measures.toast.alreadyExists') : t('measures.toast.created'), {
            saved: true,
            kind: 'info',
          });
        },
      },
      icon('plus', 11),
      t('measures.action.create'),
    );
  return h(
    'span',
    { class: 'row-nw' },
    h(
      'button',
      {
        class: 'btn s',
        type: 'button',
        onclick: () => ctx.go(`massnahmen?m=${encodeURIComponent(m.id)}`),
      },
      t('measures.action.openMeasure'),
    ),
    isActive(m) ? null : h('span', { class: 'pill ok' }, t(`measures.status.${m.status}`)),
    canReject(m) && !it.complete
      ? h(
          'button',
          {
            class: 'btn s ghost danger',
            type: 'button',
            'data-probe': '',
            onclick: () =>
              ctx.confirm({
                title: t('measures.action.rejectDlgTitle'),
                text: t('measures.action.rejectDlgBody', { title: it.text }),
                confirmLabel: t('measures.action.reject'),
                danger: true,
                onConfirm: () => {
                  rejectMeasure(store, m.id, t('measures.action.rejectNote', { title: it.text }));
                  ctx.toast(t('measures.toast.rejected'));
                },
              }),
          },
          t('measures.action.reject'),
        )
      : null,
  );
}

// ── Right column: tracker + timeline ─────────────────────────────────────────
function tracker(ctx, comp) {
  const jump = (oid, rkey) =>
    ctx.go(
      `kivo/pflichten?o=${encodeURIComponent(oid)}${rkey ? `&r=${encodeURIComponent(rkey)}` : ''}`,
    );
  return h(
    'section',
    { class: 'panel' },
    h(
      'div',
      { class: 'panel-h' },
      h('h3', {}, wt('euAiAct.complianceTracker', 'Compliance-Tracker')),
      // The percentage stands in the result head; here the bar and the count in words.
      comp.totalCount
        ? null
        : h(
            'span',
            { class: 'pill neutral' },
            comp.obligations.some(isScopeOpen) ? scopeOpenLabel() : t('v2.kivo.tracker.noOperative'),
          ),
    ),
    h(
      'div',
      { class: 'panel-b stack' },
      comp.totalCount
        ? h(
            'div',
            { class: 'stack-s' },
            pctBar(comp.pct),
            h(
              'span',
              { class: 'faint kv-small' },
              t('v2.kivo.tracker.progress', {
                checked: comp.checkedCount,
                total: comp.totalCount,
                open: t(`v2.kivo.head.sumOpen.${plural(comp.remainingCount)}`, {
                  n: comp.remainingCount,
                }),
              }),
            ),
          )
        : h(
            'p',
            { class: 'muted kv-small' },
            comp.obligations.some(isScopeOpen)
              ? scopeOpenNote(lang())
              : t('v2.kivo.tracker.noOperativeText'),
          ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            onclick: () => ctx.go('massnahmen'),
          },
          icon('checkSq', 12),
          t('measures.action.viewRegister'),
        ),
        comp.remainingCount
          ? h(
              'button',
              {
                class: 'btn s ghost',
                type: 'button',
                title: t('v2.kivo.tracker.transferTitle'),
                onclick: () => ctx.go('massnahmen'),
              },
              t('v2.kivo.tracker.transfer'),
            )
          : null,
      ),
      comp.nextItems.length
        ? h(
            'div',
            { class: 'stack-s' },
            h(
              'div',
              { class: 'eyebrow' },
              `${wt('euAiAct.nextActions', 'Nächste Aktionen')} (${comp.nextItems.length})`,
            ),
            h(
              'ul',
              { class: 'kv-next' },
              comp.nextItems.map((it) => {
                const info = it.deadlineInfo;
                const dueLabel = deadlineLabel(info);
                const dl = info?.date ? withPrefix(dueLabel, info.date) : dueLabel;
                return h(
                  'li',
                  {},
                  h(
                    'button',
                    {
                      type: 'button',
                      class: 'kv-next-b',
                      onclick: () => jump(it.obligationId, it.key),
                    },
                    h(
                      'span',
                      { class: 'grow stack-s' },
                      h('span', { class: 'faint kv-small' }, normChain(it.article)),
                      h('span', {}, it.text),
                      dl ? h('span', { class: 'faint kv-small' }, dl) : null,
                    ),
                    icon('chevron', 12),
                  ),
                );
              }),
            ),
          )
        : h('p', { class: 'muted kv-small' }, t('v2.kivo.tracker.noOpen')),
      h(
        'div',
        { class: 'stack-s' },
        h(
          'div',
          { class: 'eyebrow' },
          wt('euAiAct.progressByRequirementArea', 'Fortschritt nach Anforderungsbereich'),
        ),
        h(
          'ul',
          { class: 'kv-areas' },
          comp.obligations.map((o) =>
            h(
              'li',
              {},
              h(
                'button',
                { type: 'button', onclick: () => jump(o.id), class: 'kv-area-b' },
                h(
                  'span',
                  { class: 'grow kv-area-l' },
                  h('span', { class: 'faint kv-area-a' }, normChain(o.article)),
                  h('span', { class: 'kv-area-t' }, o.title),
                ),
                o.items.length && o.totalCount
                  ? [
                      pctBar(o.pct),
                      h('span', { class: 'num faint' }, `${o.checkedCount}/${o.totalCount}`),
                    ]
                  : h(
                      'span',
                      { class: 'faint kv-small' },
                      o.items.length
                        ? t('v2.kivo.tracker.voluntaryOnly')
                        : t('v2.kivo.common.notApplicable'),
                    ),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

// Topic of a norm-calendar entry; entries of the same date and legal basis are shown as one line.
const TL_TOPICS = new Set([
  'prohibitedPractices',
  'prohibitedNciiCsamTransition',
  'aiLiteracy',
  'gpaiObligations',
  'governanceAuthorities',
  'transparencyRules',
  'generalApplication',
  'omnibusEntryIntoForce',
  'highRiskArticle6OneCurrentLaw',
  'highRiskCertainAreasPoliticalAgreement',
  'highRiskProductIntegratedPoliticalAgreement',
  'transparencyMarkingGracePeriod',
]);
const tlTopic = (k) => (TL_TOPICS.has(k) ? t(`v2.kivo.timeline.topic.${k}`) : '');

function timeline(ctx, comp, st = {}) {
  const art111 =
    (st.obligations || []).includes('significantDesignChangeReview') ||
    st.entityProps?.placedOnMarketBefore20260802;
  // With the amending regulation in force, a calendar entry it replaced (e.g. 2 August 2027 for
  // Art. 6(1), now 2 August 2028) is history: shown as superseded, never as a current deadline.
  const inForce = comp.legalStatus?.operativeLayer === 'in-force';
  const supersededEntry = (v) => inForce && /^superseded/.test(String(v.reviewStatus || ''));
  const dated = comp.obligations.filter((o) => !isDesignChangeOnly(o) && !isScopeOpen(o));
  const relevant = new Set(
    dated.flatMap((o) =>
      [o.deadlineKey, o.deadlineInfo?.key, o.deadlineInfo?.statutoryBaseline?.key].filter(Boolean),
    ),
  );
  const today = comp.currentLegalAsOf || toEuAiActLegalCalendarDate();
  const statusOf = (v) =>
    supersededEntry(v)
      ? 'superseded'
      : v.status === 'scheduled' && v.date <= today
        ? 'inForce'
        : v.status;
  // One row per date and legal basis: the norm calendar lists e.g. prohibitions and AI literacy
  // separately with the same date and basis.
  const groups = [];
  for (const [k, v] of Object.entries(AI_ACT_NORM_CALENDAR)
    .filter(([, x]) => x.date)
    .sort((a, b) => a[1].date.localeCompare(b[1].date))) {
    const basis = basisOf(v, { short: true });
    const id = `${v.date}|${basis}|${statusOf(v)}`;
    let g = groups.find((x) => x.id === id);
    if (!g) groups.push((g = { id, date: v.date, basis, status: statusOf(v), keys: [] }));
    g.keys.push([k, v]);
  }
  let todayPlaced = false;
  const todayLi = () =>
    h(
      'li',
      { class: 'kv-tl-today' },
      h('b', {}, t('v2.kivo.timeline.today', { date: fmtIso(today) })),
    );
  const li = [];
  for (const g of groups) {
    if (!todayPlaced && g.date > today) {
      li.push(todayLi());
      todayPlaced = true;
    }
    const mineHere = dated.filter((o) =>
      g.keys.some(
        ([k, v]) =>
          o.deadlineKey === k || o.deadlineInfo?.key === k || (v.scope || []).includes(o.id),
      ),
    );
    const sup = g.status === 'superseded';
    const rel = !sup && (g.keys.some(([k]) => relevant.has(k)) || mineHere.length > 0);
    const topics = [...new Set(g.keys.map(([k]) => tlTopic(k)).filter(Boolean))];
    li.push(
      h(
        'li',
        {
          class: `${g.date <= today ? 'past' : 'future'}${rel ? ' rel' : ''}${sup ? ' sup' : ''}`,
        },
        h('span', { class: 'kv-tl-d num' }, fmtIso(g.date)),
        h(
          'span',
          { class: 'stack-s' },
          mineHere.length && !sup
            ? h('b', {}, [...new Set(mineHere.map((o) => plainTitle(o.title)))].join(', '))
            : null,
          topics.length ? h('span', { class: rel ? '' : 'muted' }, topics.join(', ')) : null,
          g.basis ? h('span', { class: 'faint kv-small' }, normChain(g.basis)) : null,
          h(
            'span',
            { class: 'faint kv-small' },
            sup ? t('v2.kivo.timeline.superseded') : getAiActDeadlineStatusLabel(g.status, lang()),
          ),
        ),
      ),
    );
  }
  if (!todayPlaced) li.push(todayLi());
  const cls = comp.obligations.filter((o) =>
    ['classificationRequired', 'requiresLegalReview'].includes(o.deadlineInfo?.status),
  );
  const startOpen = comp.obligations.filter(isStartOpen);
  const designChange = comp.obligations.filter(isDesignChangeOnly);
  const scopeOpen = comp.obligations.filter(isScopeOpen);
  return h(
    'section',
    { class: 'panel kv-tl-panel' },
    h(
      'div',
      { class: 'panel-h' },
      h('h3', {}, t('v2.kivo.timeline.title')),
      h('span', { class: 'faint kv-small' }, t('v2.kivo.timeline.calendar')),
    ),
    h(
      'div',
      { class: 'panel-b stack' },
      art111
        ? h(
            'p',
            { class: 'callout neutral' },
            icon('clock', 14),
            h(
              'span',
              {},
              h('b', {}, t('v2.kivo.head.art111Transition')),
              ': ',
              t('v2.kivo.timeline.art111Note'),
            ),
          )
        : null,
      h('ol', { class: 'kv-tl' }, li),
      cls.length
        ? h(
            'p',
            { class: 'kv-small muted' },
            t(`v2.kivo.timeline.noDeadline.${plural(cls.length)}`, {
              n: cls.length,
              status: wt(
                'euAiAct.deadlineStatus.classificationRequired',
                'Klassifikation erforderlich',
              ),
            }),
          )
        : null,
      startOpen.length
        ? h(
            'p',
            { class: 'kv-small muted' },
            t('v2.kivo.timeline.startOpen', { groups: startOpen.map((o) => o.title).join(', ') }),
          )
        : null,
      designChange.length
        ? h(
            'p',
            { class: 'kv-small muted' },
            `${designChange.map((o) => o.title).join(', ')}: ${deadlineLabel(designChange[0].deadlineInfo)}.`,
            // The public authorities are named above; the date that counts under both annexes is not.
            designChange[0].deadlineInfo.transition.bothAnnexes ? ` ${bothAnnexesNote(lang())}` : '',
          )
        : null,
      scopeOpen.length
        ? h(
            'p',
            { class: 'callout neutral' },
            icon('info', 14),
            h(
              'span',
              {},
              h('b', {}, `${scopeOpen.map((o) => o.title).join(', ')}: ${scopeOpenLabel()}. `),
              scopeOpenNote(lang()),
            ),
          )
        : null,
    ),
  );
}
// ── Below: DSFA, FRIA, DORA, crosswalk, path, exports, restart, catalogue ───────
function dsfaBridge(ctx) {
  const g = ctx.store.doc.gdpr || {};
  const has = Object.keys(g.answers || {}).length > 0 || Object.keys(g.comments || {}).length > 0;
  let model;
  try {
    // With the answers the shared verdict also says whether the DPIA is in place.
    model = dsfaBannerModel(has ? gdprScoring.generateScoreBreakdown(g.answers || {}) : null, wt, {
      answers: g.answers || {},
    });
  } catch {
    model = { tone: 'neutral', label: t('v2.kivo.dsfa.notAssessed'), status: 'not-evaluated' };
  }
  // Same card head as the other bridges: eyebrow with a status pill.
  const DSFA_STATUS = {
    required: ['bad', 'v2.kivo.dsfa.status.required'],
    'presumed-required': ['warn', 'v2.kivo.dsfa.status.presumedRequired'],
    recommended: ['warn', 'v2.kivo.dsfa.status.recommended'],
    'review-required': ['warn', 'v2.kivo.dsfa.status.reviewRequired'],
    'not-required': ['neutral', 'v2.kivo.dsfa.status.notRequired'],
    'not-applicable': ['neutral', 'v2.kivo.common.notApplicable'],
  };
  const [pillTone, pillKey] = model.inPlace
    ? ['ok', 'v2.kivo.dsfa.status.inPlace']
    : DSFA_STATUS[model.status] || ['neutral', 'v2.kivo.dsfa.notAssessed'];
  return h(
    'section',
    { class: `panel pad stack-s kv-bridge kv-dsfa tone-${model.tone}` },
    h(
      'div',
      { class: 'spread' },
      h('div', { class: 'eyebrow' }, t('v2.kivo.dsfa.eyebrow')),
      h('span', { class: `pill ${pillTone}` }, t(pillKey)),
    ),
    h('p', {}, h('b', {}, `${wt('gdpr.dsfaObligation', 'DSFA-Pflicht')}: `), model.label),
    model.citation || model.mussListe
      ? h('p', { class: 'faint kv-small' }, dsfaCitation(model))
      : null,
    h(
      'button',
      { class: 'btn s', type: 'button', onclick: () => ctx.go('dsgvo/bewertung') },
      t('v2.kivo.dsfa.view'),
      icon('chevron', 11),
    ),
  );
}

function friaBlock(ctx) {
  const { applicable, pending } = friaState();
  const start = resolveFriaStart(undefined, aiact());
  const startLabel = lang() === 'en' ? start.labelEn : start.labelDe;
  const slice = friaSlice();
  const has = friaHasContent(slice);
  const { fields, dataProtectionImpactAssessment: dpia } = normalizeFriaSlice(slice);
  const head = () =>
    h(
      'div',
      { class: 'spread' },
      h('div', { class: 'eyebrow' }, t('v2.kivo.fria.eyebrow')),
      h(
        'span',
        { class: `pill ${applicable && start.applies ? 'warn' : applicable || pending ? 'info' : 'neutral'}` },
        applicable
          ? start.designChangeOnly
            ? t('v2.kivo.head.art111Transition')
            : t(start.applies ? 'v2.kivo.fria.applicable' : 'v2.kivo.fria.applicableLater', {
                date: startLabel,
              })
          : pending
            ? t('v2.kivo.fria.pending')
            : t('v2.kivo.common.notApplicable'),
      ),
    );
  if (pending) {
    return h(
      'section',
      { class: 'panel pad stack-s kv-bridge' },
      head(),
      h('h3', {}, t('fria.pending.title')),
      h('p', { class: 'muted' }, t('fria.pending.intro')),
      has ? h('p', { class: 'faint' }, t('fria.pending.retainedContentNote')) : null,
      h(
        'button',
        { class: 'btn s', type: 'button', onclick: () => ctx.go('kivo/einstufung') },
        t('v2.kivo.fria.answerQuestion'),
        icon('chevron', 11),
      ),
    );
  }
  if (!applicable) {
    if (!has)
      return h(
        'section',
        { class: 'panel pad stack-s kv-bridge' },
        head(),
        h('p', { class: 'muted' }, t('v2.kivo.fria.notRequired')),
      );
    return h(
      'section',
      { class: 'panel pad stack-s kv-bridge' },
      head(),
      h('h3', {}, t('fria.stale.title')),
      h('p', { class: 'muted' }, t('fria.stale.intro')),
      h(
        'details',
        { class: 'disc' },
        h('summary', {}, t('fria.stale.viewToggle')),
        h(
          'dl',
          { class: 'disc-b kv' },
          FRIA_FIELDS.filter((f) => fields[f.id]).map((f) => [
            h('dt', {}, `${f.article}, ${t(f.labelKey)}`),
            h('dd', {}, fields[f.id]),
          ]),
        ),
      ),
    );
  }
  const filled = FRIA_FIELDS.filter((f) => fields[f.id].trim()).length;
  return h(
    'section',
    { class: 'panel pad stack kv-fria' },
    head(),
    h(
      'div',
      { class: 'spread' },
      h('h3', {}, t('fria.form.title')),
      h('span', { class: 'faint num' }, t('v2.kivo.fria.elements', { n: filled })),
    ),
    h(
      'p',
      { class: 'muted' },
      start.designChangeOnly
        ? t('fria.transition')
        : t('fria.form.intro', {
            start: t(start.applies ? 'fria.form.startSince' : 'fria.form.startLater', {
              date: startLabel,
            }),
          }),
    ),
    h('p', { class: 'callout info', role: 'note' }, t('fria.dsfa.note')),
    FRIA_FIELDS.map((f) =>
      h(
        'div',
        { class: 'field' },
        h(
          'label',
          { for: `kv-fria-${f.id}` },
          h('span', { class: 'chip' }, f.article),
          t(f.labelKey) || f.fallback,
        ),
        t(f.hintKey) ? h('span', { class: 'hint' }, t(f.hintKey)) : null,
        storedTextArea({
          id: `kv-fria-${f.id}`,
          rows: '3',
          'data-fk': `fria:${f.id}`,
          placeholder: t('fria.form.placeholder'),
          value: fields[f.id],
          path: 'fria',
          write: (text) => actions.friaField(ctx.store, f.id, text),
        }),
      ),
    ),
    h(
      'p',
      { class: 'faint kv-small' },
      t('v2.kivo.fria.dpiaLink'),
      dpia.documentId || dpia.title
        ? `${dpia.title || dpia.documentId} ${dpia.version || ''}`
        : t('v2.kivo.fria.dpiaNoLink'),
    ),
  );
}

function doraBlock(ctx, st) {
  if (!isDoraFinancialContext(st))
    return h(
      'section',
      { class: 'panel pad stack-s kv-bridge' },
      h(
        'div',
        { class: 'spread' },
        h('div', { class: 'eyebrow' }, t('v2.kivo.dora.eyebrow')),
        h('span', { class: 'pill neutral' }, t('v2.kivo.common.notApplicable')),
      ),
      h('p', { class: 'muted kv-small' }, t('v2.kivo.dora.notApplicableText')),
    );
  // Evidence blocks this view reports on (the blocks of availableDoraEvidenceBlocks() that the interface provides).
  const blocks = ['structured-assessment', 'content-version-pin'];

  const model = buildDoraEvidenceReportModel(blocks);
  const T = DORA_PANEL_I18N;
  const de = lang() === 'de';
  return h(
    'section',
    { class: 'panel pad stack' },
    h('div', { class: 'eyebrow' }, t('v2.kivo.dora.eyebrow')),
    h('h3', {}, pickDoraLang(T.title, lang())),
    h('p', { class: 'muted' }, pickDoraLang(T.intro, lang())),
    h('p', { class: 'callout neutral', role: 'note' }, pickDoraLang(T.disclaimer, lang())),
    h(
      'ul',
      { class: 'kv-dora' },
      model.topics.map((tp) =>
        h(
          'li',
          {},
          h(
            'div',
            { class: 'row-nw' },
            h('span', { class: 'chip' }, tp.doraArticle),
            h('b', { class: 'grow' }, (de && DORA_TOPIC_DE[tp.key]?.title) || tp.titleFallback),
            h(
              'span',
              {
                class: `pill ${tp.status === 'covered' ? 'ok' : tp.status === 'partial' ? 'warn' : 'neutral'}`,
              },
              pickDoraLang(T.status[tp.status], lang()),
            ),
          ),
          h(
            'p',
            { class: 'muted kv-small' },
            // Without present evidence the shared note would name blocks this build does not provide; a neutral text instead.
            tp.evidence.length && !tp.evidence.some((ev) => ev.present)
              ? t('v2.kivo.dora.noEvidenceHere')
              : (de && DORA_TOPIC_DE[tp.key]?.note) || tp.noteFallback,
          ),
          // Only evidence this build provides; no reference to other blocks.
          tp.evidence.some((ev) => ev.present)
            ? h(
                'div',
                { class: 'row' },
                tp.evidence
                  .filter((ev) => ev.present)
                  .map((ev) =>
                    h(
                      'span',
                      { class: 'pill ok' },
                      (de && DORA_EVIDENCE_LABEL_DE[ev.id]) || ev.labelFallback,
                    ),
                  ),
              )
            : null,
        ),
      ),
    ),
  );
}

function crosswalk(ctx, st) {
  // Same EU AI Act side as the DSGVO report (dsgvo/crosswalk-ai.js), including Art. 50 transparency.
  const side = aiActSide(obligationIdsOf(st.obligations), {
    classified: true,
    scopeOpen: isSectionBOnly(st),
  });
  return h(
    'section',
    { class: 'panel pad stack-s kv-bridge' },
    h('div', { class: 'eyebrow' }, t('v2.kivo.crosswalk.eyebrow')),
    h(
      'ul',
      { class: 'kv-cw kv-cwx' },
      CROSSWALK_AREAS.map((a) =>
        h(
          'li',
          {},
          h('span', { class: 'grow' }, wt(a.labelKey, a.labelFallback)),
          h(
            'span',
            { class: 'faint kv-small kv-cw-n' },
            normChain(
              t('v2.kivo.crosswalk.articles', {
                aiAct: side[a.key].articles.join(', '),
                gdpr: a.dsgvo.map((x) => x.article).join(', '),
              }),
            ),
          ),
          h(
            'span',
            { class: `pill ${side[a.key].state === 'applies' ? 'accent' : 'neutral'}` },
            side[a.key].state === 'applies'
              ? t('v2.dsgvo.cw.aiApplies')
              : side[a.key].state === 'scopeOpen'
                ? scopeOpenLabel()
                : t('v2.dsgvo.crosswalk.na'),
          ),
        ),
      ),
    ),
    h(
      'button',
      { class: 'btn s', type: 'button', onclick: () => ctx.go('dsgvo/bewertung') },
      t('v2.kivo.crosswalk.compare'),
      icon('chevron', 11),
    ),
  );
}

function pathBlock(ctx, st) {
  return h(
    'details',
    { class: 'disc' },
    h(
      'summary',
      {},
      icon('list', 13),
      t(`v2.kivo.path.summary.${plural((st.answerPath || []).length)}`, {
        label: wt('euAiAct.assessmentDecisionPath', 'Bewertungs-Entscheidungspfad'),
        n: (st.answerPath || []).length,
      }),
    ),
    h(
      'div',
      { class: 'disc-b' },
      decisionPath(st, {
        onJump: (qid) => reopen(ctx, qid),
      }),
    ),
  );
}

function exportsShort(ctx) {
  const cards = ctx.registry.exports.filter((c) => c.module === 'euAiAct');
  return h(
    'section',
    { class: 'stack-s' },
    h(
      'div',
      { class: 'spread' },
      // Same name as the navigation entry of the export area.
      h('h2', {}, t('v2.views.exports.title')),
      h(
        'button',
        { class: 'btn s', type: 'button', onclick: () => ctx.go('export') },
        t('v2.kivo.exports.all'),
      ),
    ),
    // Same cards as the Export-Center (views/export-center.js).
    h(
      'div',
      { class: 'xc-cards' },
      cards.map((c) => exportCard(c, ctx, { showModule: false })),
    ),
    moreFormats(),
  );
}

/** EU-KI-VO content in cross-module formats (cards of the Export-Center, project menu). */
function moreFormats() {
  // Every cross-module format, each described with what it contains from this module.
  const shown = [
    t('v2.kivo.formats.docxMm'),
    t('v2.kivo.formats.mapping'),
    t('v2.kivo.formats.annex'),
    t('v2.kivo.formats.annexEvidence'),
    t('v2.kivo.formats.combinedJson'),
    t('v2.kivo.formats.evidenceBundle'),
    t('v2.kivo.formats.projectFilePackage'),
  ];
  return h(
    'details',
    { class: 'disc' },
    h('summary', {}, t('v2.kivo.formats.summary')),
    h(
      'ul',
      { class: 'disc-b kv-formats' },
      shown.map((label) => h('li', {}, label)),
    ),
  );
}

function restartBlock(ctx) {
  return h(
    'div',
    { class: 'row kv-restart' },
    h(
      'button',
      {
        class: 'btn danger',
        type: 'button',
        'data-probe': '',
        onclick: () =>
          ctx.confirm({
            title: wt('euAiAct.restartTitle', 'EU AI Act-Bewertung zurücksetzen'),
            text: wt('euAiAct.restartBody', ''),
            confirmLabel: wt('euAiAct.restartConfirmLabel', 'Neu starten'),
            danger: true,
            onConfirm: () => {
              actions.restart(ctx.store);
              ctx.toast(wt('euAiAct.restartToast', ''), { saved: true, kind: 'info' });
              ctx.go('kivo/einstufung');
            },
          }),
      },
      icon('undo', 12),
      wt('euAiAct.restartAssessment', 'Bewertung neu starten'),
    ),
    h('span', { class: 'faint kv-small' }, t('v2.kivo.restart.hint')),
  );
}

/** All obligation groups with all checklist points (reference, read-only). */
function catalogueAll(ctx, st, comp) {
  const mine = new Set(st.obligations || []);
  // With the amending regulation in force, groups and points it replaced are history, not reference:
  // they would stand twice beside their successors (Art. 10(5) and Art. 4a, AI literacy).
  const inForce = comp?.legalStatus?.operativeLayer === 'in-force';
  const groups = Object.values(OBLIGATIONS_CATALOG).filter(
    (o) => !(inForce && o.supersededOnAmendmentEntryIntoForce && !mine.has(o.id)),
  );
  const rows = (o) => [
    ...(o.sections || []).flatMap((s) =>
      (s.requirements || []).map((r) => ({
        ...r,
        sec: [s.article, s.title].filter(Boolean).join(': '),
      })),
    ),
    ...(o.requirements || []),
  ];
  const pub = (o) =>
    rows(o).filter(
      (r) =>
        !r.hiddenFromPublishedAssessment && !(inForce && r.supersededOnAmendmentEntryIntoForce),
    );
  const shown = groups.reduce((n, o) => n + pub(o).length, 0);
  return h(
    'details',
    { class: 'disc kv-cat' },
    h(
      'summary',
      {},
      icon('layers', 13),
      t('v2.kivo.catalog.summary', { groups: groups.length, n: shown }),
    ),
    h(
      'div',
      { class: 'disc-b stack-s' },
      // The work list exists only after the classification; the intro says so instead of pointing to it.
      h(
        'p',
        { class: 'muted' },
        t(st.completed ? 'v2.kivo.catalog.intro' : 'v2.kivo.catalog.introEmpty'),
      ),
      groups.map((o) => {
        // Deadline keys such as prohibitedPracticesContextual/highRiskContextual resolve via the norm calendar.
        // Art. 111(2) and Art. 2(2) hold for the assessed system, here as in the work list.
        const assessed = comp?.obligations.find((entry) => entry.id === o.id);
        const dl =
          assessed && (isDesignChangeOnly(assessed) || isScopeOpen(assessed))
            ? assessed.deadlineInfo
            : resolveAiActDeadline(o, {});
        // Without a date the label already is the status text: name it once.
        // Case-insensitive: "Classification required" and "classification required" are one text.
        // Without a date the deadline follows from the classification: said in words, not as a status.
        const byClass =
          !dl?.date && ['classificationRequired', 'requiresLegalReview'].includes(dl?.status);
        const dlText = byClass
          ? t('v2.kivo.catalog.deadlineByClass')
          : [
              getAiActDeadlineLabel(dl, lang()) || dl?.labelDe,
              dl?.status ? getAiActDeadlineStatusLabel(dl.status, lang()) : '',
            ]
              .filter(Boolean)
              .filter(
                (x, i, all) => all.findIndex((y) => y.toLowerCase() === x.toLowerCase()) === i,
              )
              .join(', ');
        const rs = pub(o);
        return h(
          'details',
          { class: 'kv-cat-q' },
          // Title first, norm, state and count directly below it (not at the far right edge).
          h(
            'summary',
            {},
            h(
              'span',
              { class: 'kv-cat-st' },
              h('span', { class: 'kv-cat-tt' }, o.title),
              h(
                'span',
                { class: 'kv-cat-meta' },
                h('span', { class: 'chip kv-wrap' }, normChain(o.article)),
                // The deadline below names the open applicability: no "applies to you" beside it.
                mine.has(o.id) && !isScopeOpen(assessed)
                  ? h('span', { class: 'pill accent' }, t('v2.kivo.common.appliesToYou'))
                  : null,
                h(
                  'span',
                  { class: 'faint kv-small' },
                  (() => {
                    const ev = rs.filter((r) => r.evidence).length;
                    // No "0 mit Nachweis": the evidence share is named only when there is one.
                    return ev
                      ? t(`v2.kivo.catalog.groupCount.${plural(rs.length)}`, {
                          n: rs.length,
                          evidence: ev,
                        })
                      : t(`v2.kivo.catalog.groupCountPlain.${plural(rs.length)}`, { n: rs.length });
                  })(),
                ),
              ),
            ),
          ),
          h(
            'div',
            { class: 'kv-cat-b stack-s' },
            h('p', { class: 'muted kv-small' }, o.summary),
            h(
              'p',
              { class: 'faint kv-small' },
              t('v2.kivo.catalog.appliesTo', {
                roles: (o.appliesTo || []).map((r) => wt(`euAiAct.entity.${r}`, r)).join(', '),
                deadline: dlText || emptyText('deadline'),
              }),
            ),
            h(
              'ol',
              { class: 'kv-cat-o' },
              rs.map((r) =>
                h(
                  'li',
                  { class: r.supersededOnAmendmentEntryIntoForce ? 'sup' : '' },
                  h(
                    'span',
                    { class: 'grow' },
                    r.sec ? h('span', { class: 'faint' }, `${r.sec}: `) : null,
                    r.text,
                  ),
                  h(
                    'span',
                    { class: 'kv-cat-tags' },
                    h('span', { class: 'chip kv-wrap' }, normChain(r.article || o.article)),
                    r.supersededOnAmendmentEntryIntoForce
                      ? h('span', { class: 'pill neutral' }, t('v2.kivo.catalog.superseded'))
                      : null,
                    r.bindingLevel === 'voluntary-non-conclusive'
                      ? h('span', { class: 'pill neutral' }, t('v2.kivo.catalog.voluntary'))
                      : null,
                    r.evidence
                      ? h('span', { class: 'pill info' }, t('v2.kivo.catalog.evidence'))
                      : null,
                  ),
                ),
              ),
            ),
          ),
        );
      }),
    ),
  );
}
