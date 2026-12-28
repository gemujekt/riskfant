// DSGVO-Check · route dsgvo/bericht - live report in full width: verdict, four key figures, the report
// accordions (section progress, checkpoints, ROPA, obligations, crosswalk, recommendations), answers
// with comments, completion note and the module's export cards.
import { h, icon } from '../../lib/dom.js';
import { moduleName } from '../../lib/module-names.js';
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import {
  tr,
  fb,
  model,
  riskLabel,
  riskTone,
  SECTION_KEYS,
  QUESTIONS,
  qText,
  answerLabel,
  isVisible,
  qRef,
  APPLIC_LABEL,
  dsfaStateKey,
  artRef,
  conditionHint,
  finalizeAction,
  finalState,
  pctText,
  dispText,
} from './engine.js';
import { WP248 } from '../../../data/dsgvo/wp248-criteria.js';
import { mount, legalLine, reveal } from './common.js';
import {
  dsfaBanner,
  finalNote,
  pruefPanel,
  ropaBlock,
  oblBlock,
  outOfScope,
  crosswalkPanel,
  sectionProgressList,
  urteilPanel,
  keepHyphens,
  plausNotes,
} from './panels.js';
import { exportCards } from './exports.js';
import { uiState } from './bewertung.js';
import { requestFinalize } from './actions.js';

// All report sections start closed (the intro says "expand for details"); the user's choice per
// section is remembered.
const acc = (id, title, body, open) => {
  const st = store.ui('dsgvo.acc', {});
  const isOpen = st[id] ?? open;
  const d = h(
    'details',
    {
      class: 'disc ds-acc',
      open: isOpen ? true : null,
      id,
    },
    h('summary', {}, title),
    h('div', { class: 'disc-b' }, body),
  );
  d.addEventListener('toggle', () => {
    st[id] = d.open;
  });
  return d;
};

export function renderBericht(el, ctx) {
  const st = uiState();
  const { root, draw } = mount(el, () => build(ctx, st));
  st.redraw = draw;
  if (ctx.params?.exp)
    requestAnimationFrame(() => reveal(root.querySelector('#ds-exports'), 'start'));
}

function build(ctx, st) {
  const m = model(store.doc);
  const page = h('div', { class: 'page ds-report' });
  const rl = m.ev.riskLevel;
  page.append(
    h(
      'div',
      { class: 'page-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('span', { class: 'eyebrow' }, moduleName('dsgvo')),
        h('h1', {}, t('v2.dsgvo.nav.report')),
        m.answeredAny ? h('p', {}, t('v2.dsgvo.report.intro')) : null,
        m.riskNotes.map((note, i) =>
          h(
            'p',
            { class: 'faint' },
            // The first note of a level that is not evaluated is its reason.
            i === 0 && rl === 'not-evaluated' ? t('v2.dsgvo.risk.label', { level: note }) : note,
          ),
        ),
      ),
      h(
        'div',
        { class: 'row' },
        // Without answers there is no risk statement in the header (the key figure says "Nicht bewertet").
        !m.answeredAny
          ? null
          : m.overall.answered < m.overall.total
            ? h(
                'span',
                {
                  class: 'pill none',
                  title: t('v2.dsgvo.risk.provisionalHint'),
                },
                t('v2.dsgvo.risk.provisional', { level: riskLabel(rl) }),
              )
            : h(
                'span',
                { class: `pill ${riskTone(rl)}` },
                t('v2.dsgvo.risk.label', { level: riskLabel(rl) }),
              ),
        h(
          'button',
          { class: 'btn', type: 'button', onclick: () => ctx.go('dsgvo/bewertung') },
          icon('list'),
          t('v2.dsgvo.report.toAssessment'),
        ),
        // No export entry without answers (the page then shows only the empty notice).
        m.answeredAny
          ? h(
              'button',
              {
                class: 'btn',
                type: 'button',
                onclick: () => reveal(document.getElementById('ds-exports'), 'start'),
              },
              icon('download'),
              t('v2.dsgvo.action.exports'),
            )
          : null,
        // Nothing to complete without answers.
        m.answeredAny ? finalizeButton(ctx, m) : null,
        // Completed and unchanged: the way on. Before that, completing is the next step.
        completed(m)
          ? h(
              'button',
              { class: 'btn pri', type: 'button', onclick: () => ctx.go('freigabe') },
              t('v2.dsgvo.report.toRelease'),
              icon('chevron', 12),
            )
          : null,
      ),
    ),
  );
  page.append(legalLine(ctx));
  // Without answers the page says only that and offers the first step: no key figures, sections or
  // export cards full of empty values.
  if (!m.answeredAny) {
    page.append(
      h(
        'div',
        { class: 'empty panel' },
        h('h3', {}, t('v2.dsgvo.report.emptyTitle')),
        h('p', {}, t('v2.dsgvo.report.emptyText')),
        h(
          'button',
          { class: 'btn pri', type: 'button', onclick: () => ctx.go('dsgvo/bewertung?q=scope-1') },
          t('v2.dsgvo.next.start.label'),
        ),
      ),
    );
    return page;
  }
  page.append(dsfaBanner(m, { fill: false }));
  if (m.finalizedAt) page.append(finalNote(m));
  // Plausibility notes stand open below the verdict (hints only, the verdict is unchanged).
  const notes = plausNotes(m, ctx);
  if (notes) page.append(notes);
  // Four key figures
  const tone = m.banner.tone;
  const muss = m.banner.review;
  page.append(
    h(
      'div',
      { class: 'kpi-row ds-kpis' },
      h(
        'div',
        {
          class: `kpi ${m.overall.percent >= 100 ? 'tone-ok' : m.overall.percent > 0 ? 'tone-info' : ''}`,
          // Explanations of the key figures are hover texts, no text wall inside the tile.
          title: tr('gdpr.assessmentProgressHint', '') || null,
        },
        h('span', {}, tr('gdpr.complianceScore', 'Bearbeitungsstand')),
        h('b', {}, pctText(m.overall.percent)),
      ),
      h(
        'div',
        // Without answers there is no verdict yet: neutral, not a warning colour.
        {
          class: `kpi${m.answeredAny ? ` ds-kpi-${tone}` : ''}`,
          title: m.answeredAny ? t('v2.dsgvo.kpi.dpiaHint') : null,
        },
        h('span', {}, tr('gdpr.dpia', fb('DSFA erforderlich?', ''))),
        h(
          'b',
          { class: 'ds-kpi-txt' },
          m.answeredAny ? keepHyphens(dpiaShort(m)) : t('v2.dsgvo.verdict.none'),
        ),
        m.answeredAny && m.dsfa ? h('span', { class: 'ds-kpi-core' }, m.dsfa.text) : null,
        !m.answeredAny || outOfScope(m)
          ? null
          : h(
              'span',
              {},
              muss?.total > 0
                ? `${tr('gdpr.muss.reviewTitle', 'Prüfstand Muss-Liste (Art. 35 Abs. 4)')}: ${muss.reviewed} / ${muss.total}`
                : muss?.manualRequired
                  ? tr('gdpr.muss.manualReview', '')
                  : `${m.ev.criteria.length} / 9 ${tr('gdpr.wp248Criteria', 'WP248-Risikokriterien')}`,
            ),
      ),
      h(
        'div',
        {
          class: `kpi ${m.ev.criteria.length >= 2 ? 'tone-warn' : m.ev.criteria.length ? 'tone-info' : m.ev.status === 'not-required' ? 'tone-ok' : ''}`,
          title:
            [m.ev.criteria.length ? criteriaNames(m.ev.criteria) : '', tr('gdpr.wp248Hint', '')]
              .filter(Boolean)
              .join('. ') || null,
        },
        h('span', {}, tr('gdpr.wp248Criteria', 'WP248-Risikokriterien')),
        h('b', {}, `${m.ev.criteria.length} / 9`),
      ),
      h(
        'div',
        {
          class: `kpi risk-${riskTone(rl)}`,
          title: tr('gdpr.riskTrafficLightHint', '') || null,
        },
        h('span', {}, tr('gdpr.riskTrafficLight', 'Risiko-Ampel')),
        h('b', {}, riskLabel(rl)),
        rl === 'not-evaluated' && m.riskNotes.length
          ? h('span', { class: 'faint' }, m.riskNotes[0])
          : null,
      ),
    ),
  );
  const two = h('div', { class: 'ds-report-grid' });
  const left = h('div', { class: 'stack' });
  const right = h('div', { class: 'stack' });
  left.append(
    acc(
      'rpt-progress',
      tr('gdpr.sectionProgress', fb('Abschnittlicher Fortschritt', '')),
      sectionProgressList(m, ctx, (i) => {
        uiState().sec = i;
        ctx.go(`dsgvo/bewertung?sec=${SECTION_KEYS[i]}`);
      }),
      false,
    ),
  );
  left.append(
    acc(
      'rpt-checkpoints',
      `${tr('gdpr.complianceFlags', 'Datenschutz-Prüfpunkte')} (${m.checkpoints.length}), ${tr('gdpr.actionRecs', 'Handlungsempfehlungen')} (${m.recs.items.length})`,
      pruefPanel(m, ctx, st),
      false,
    ),
  );
  right.append(
    acc('rpt-verdict', t('v2.dsgvo.report.accVerdict'), urteilPanel(m, ctx, { full: true }), false),
  );
  right.append(acc('rpt-ropa', ropaTitle(m), ropaBlock(m, ctx, { heading: false }), false));
  right.append(acc('rpt-obl', oblTitle(m), oblBlock(m, ctx, st, { heading: false }), false));
  // Double regulation with the EU AI Act: only where the EU-KI-VO-Check is part of the build.
  if (m.aiOn)
    right.append(
      acc(
        'rpt-cw',
        t('v2.dsgvo.report.accCrosswalk'),
        crosswalkPanel(m, ctx, { heading: false }),
        false,
      ),
    );
  // Expandable sections stack in one column: two columns of accordions leave one side empty once a long
  // section is open. The overall verdict leads, followed by progress and checkpoints.
  const [verdict, ...rest] = [...right.childNodes];
  two.append(verdict, ...left.childNodes, ...rest);
  page.append(two);
  // The questionnaire has five columns: full width below the two columns, never scrolled sideways.
  page.append(
    acc(
      'rpt-answers',
      t('v2.dsgvo.report.accAnswers', { n: QUESTIONS.length, applicable: m.overall.total }),
      answersTable(m, ctx),
      false,
    ),
  );
  page.append(
    h(
      'section',
      { id: 'ds-exports', class: 'stack', 'aria-labelledby': 'ds-exp-h' },
      h(
        'div',
        { class: 'spread' },
        h('h2', { id: 'ds-exp-h' }, tr('gdpr.exp.sectionTitle', 'Exporte')),
        h(
          'button',
          { class: 'btn s', type: 'button', onclick: () => ctx.go('export') },
          t('v2.dsgvo.report.allExports'),
        ),
      ),
      exportCards(ctx),
    ),
  );
  return page;
}

function completed(m) {
  const final = finalState(m, Number(store.ui('dsgvo', {}).editedAfterFinal || 0));
  return Boolean(m.finalizedAt) && !final.changed && !final.levelThen;
}

function finalizeButton(ctx, m) {
  const f = finalizeAction(m, Number(store.ui('dsgvo', {}).editedAfterFinal || 0));
  if (!f.show) return null;
  return h(
    'button',
    {
      class: f.primary ? 'btn pri' : 'btn',
      type: 'button',
      title: f.hint || null,
      onclick: () => requestFinalize(ctx),
    },
    icon('check'),
    f.label,
  );
}

/** Short DSFA verdict for the key figure (the full sentence stays in the banner above). */
function dpiaShort(m) {
  // DPIA in place: the settled verdict itself is short enough ("DSFA erforderlich und vorhanden").
  if (m.dsfa?.state === 'present') return m.banner.label;
  const v = t(`v2.dsgvo.kpi.dpia.${dsfaStateKey(m)}`);
  return v && !v.startsWith('v2.') ? v : m.banner.label;
}

/** WP248 criteria in words, not as codes. */
function criteriaNames(ids) {
  return ids
    .map((id) => {
      const k = `v2.dsgvo.wp.short.${id}`;
      const v = t(k);
      if (v && v !== k) return v;
      const c = WP248.find((x) => x.id === id);
      return c ? t(c.labelKey) || c.label : id;
    })
    .join(', ');
}

// Section title plus one status pill in counts, never a second percentage next to the completed
// assessment: evidence is maintained separately from the questionnaire ("12 von 14 Angaben belegt",
// "Nachweise offen: 31", "Rolle noch offen").
function coverageTitle(m, title, resolved, text, tone, pillTitle) {
  if (outOfScope(m))
    return [
      h('span', { class: 'grow' }, title),
      h('span', { class: 'pill neutral' }, APPLIC_LABEL['not-applicable']()),
    ];
  const pill = !resolved
    ? h('span', { class: 'pill neutral' }, t('v2.dsgvo.report.roleOpen'))
    : h('span', { class: `pill ${tone} num`, title: pillTitle }, text);
  return [h('span', { class: 'grow' }, title), pill];
}

const ropaTitle = (m) => {
  const s = m.ropa?.summary;
  const resolved = Boolean(m.ropa && m.ropa.regime !== 'unresolved' && s);
  const done = s?.counts?.documented || 0;
  return coverageTitle(
    m,
    tr('gdpr.ropa.title', 'Verzeichnis von Verarbeitungstätigkeiten (Art. 30)'),
    resolved,
    resolved ? t('v2.dsgvo.report.ropaCount', { n: done, total: s.relevant }) : '',
    resolved && done >= s.relevant ? 'ok' : 'neutral',
    t('v2.dsgvo.ropa.coverageTitle'),
  );
};

const oblTitle = (m) => {
  const s = m.oblSummary;
  const resolved = Boolean(m.role && s);
  const open = resolved ? Math.max(0, s.applicable - s.evidencedFulfilled) : 0;
  return coverageTitle(
    m,
    tr('gdpr.obl.title', 'Pflichtenstand nach Rolle'),
    resolved,
    open ? t('v2.dsgvo.report.evidenceOpen', { n: open }) : t('v2.dsgvo.report.evidenceDone'),
    open ? 'neutral' : 'ok',
    t('v2.dsgvo.obl.coverageTitle'),
  );
};

/** Compact question number "3.6" (section 3, question 6); the words stay in the tooltip. */
const qNo = (e) => `${SECTION_KEYS.indexOf(e.sec) + 1}.${e.no}`;

function answersTable(m, ctx) {
  const c = m.g.comments || {};
  const st = uiState();
  const filter = st.ansFilter || 'all';
  const hasComment = (e) => Boolean(String(c[e.q.id] || '').trim());
  const visibleCount = QUESTIONS.filter((e) => isVisible(e.q, m.flat)).length;
  const openCount = QUESTIONS.filter(
    (e) => isVisible(e.q, m.flat) && m.flat[e.q.id] === undefined,
  ).length;
  const commentCount = QUESTIONS.filter(hasComment).length;
  const rows = QUESTIONS.filter(
    (e) =>
      filter === 'all' ||
      (filter === 'visible'
        ? isVisible(e.q, m.flat)
        : filter === 'open'
          ? isVisible(e.q, m.flat) && m.flat[e.q.id] === undefined
          : Boolean(String(c[e.q.id] || '').trim())),
  );
  return h(
    'div',
    { class: 'stack-s' },
    h(
      'div',
      { class: 'seg', role: 'group', 'aria-label': t('v2.dsgvo.answers.filterLabel') },
      // Every filter shows its count, like the filters in the assessment.
      [
        ['all', t('v2.dsgvo.answers.filterAll', { n: QUESTIONS.length })],
        ['visible', t('v2.dsgvo.answers.filterVisible', { n: visibleCount })],
        ['open', t('v2.dsgvo.answers.filterOpen', { n: openCount })],
        ['comment', t('v2.dsgvo.filter.withComment', { n: commentCount })],
      ].map(([k, l]) =>
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(filter === k),
            'data-fk': `af:${k}`,
            onclick: () => {
              st.ansFilter = k;
              st.redraw?.();
            },
          },
          l,
        ),
      ),
    ),
    h(
      'div',
      { class: 'tbl-wrap ds-ans', 'data-scroll': 'ans' },
      h(
        'table',
        { class: 'tbl ds-ans-t' },
        h(
          'colgroup',
          {},
          h('col', { class: 'ds-ans-no' }),
          h('col', {}),
          h('col', { class: 'ds-ans-art' }),
          h('col', { class: 'ds-ans-a' }),
          h('col', { class: 'ds-ans-c' }),
        ),
        h(
          'thead',
          {},
          h(
            'tr',
            {},
            h('th', {}, t('v2.dsgvo.answers.colNo')),
            h('th', {}, t('v2.dsgvo.answers.colQuestion')),
            h('th', {}, t('v2.dsgvo.answers.colArticle')),
            h('th', {}, t('v2.dsgvo.answers.colAnswer')),
            h('th', {}, t('v2.dsgvo.answers.colComment')),
          ),
        ),
        h(
          'tbody',
          {},
          rows.map((e) => {
            const vis = isVisible(e.q, m.flat);
            return h(
              'tr',
              { class: vis ? '' : 'faint' },
              h('td', { class: 'num', title: qRef(e) }, qNo(e)),
              h(
                'td',
                {},
                h(
                  'button',
                  {
                    class: 'linkbtn ds-ans-q',
                    type: 'button',
                    onclick: () => ctx.go(`dsgvo/bewertung?q=${e.q.id}`),
                  },
                  dispText(qText(e.q)),
                ),
              ),
              h('td', { class: 'mono faint' }, artRef(e.q.article)),
              h(
                'td',
                {},
                vis
                  ? answerLabel(e.q, m.flat[e.q.id]) ||
                      h('span', { class: 'pill none' }, t('v2.dsgvo.state.open'))
                  : h(
                      'span',
                      { class: 'pill neutral', title: conditionHint(e.q) },
                      t('v2.dsgvo.answers.notApplicableNow'),
                    ),
              ),
              // Slash chains ("Löschung/Einschränkung") may wrap after the slash, never inside a word.
              h('td', { class: 'faint' }, String(c[e.q.id] || '').replace(/\//g, '/\u200b')),
            );
          }),
        ),
      ),
    ),
  );
}
