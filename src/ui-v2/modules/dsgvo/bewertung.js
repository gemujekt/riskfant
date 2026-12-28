// DSGVO-Check · route dsgvo/bewertung - workspace with live verdict.
// Left: sections with content-derived status. Middle: all questions of the section with direct input,
// help on demand, article popover, comment, reset, consequence line from the engine. Right (sticky):
// tabs for verdict, checkpoints and recommendations, evidence and double regulation.
import { h, icon } from '../../lib/dom.js';
import { moduleName } from '../../lib/module-names.js';
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import {
  tr,
  fb,
  SECTION_KEYS,
  SECTION_BY_KEY,
  QUESTIONS,
  Q_BY_ID,
  secTag,
  qRef,
  secTitle,
  secIntro,
  qText,
  qTitle,
  qHelp,
  optText,
  conditionHint,
  answerLabel,
  answerTone,
  offeredOptions,
  isVisible,
  model,
  consequences,
  FLAG_BY_ID,
  activeTriggers,
  riskLabel,
  DSFA_STATUS_LABEL,
  APPLIC_LABEL,
  ROLE_LABEL,
  finalizeAction,
  pctText,
  dispText,
  crosswalkView,
} from './engine.js';
import {
  setAnswer,
  setComment,
  setCurrentSection,
  requestFinalize,
  resetAssessment,
  createBackup,
} from './actions.js';
import { mount, legalLine, newAssessmentDialog, articleChip, reveal } from './common.js';
import {
  urteilPanel,
  pruefPanel,
  nachweisPanel,
  crosswalkPanel,
  outOfScopeNote,
  mussReview,
  plausNotes,
} from './panels.js';
import { backupsDialog } from './exports.js';
import { emptyText } from '../../lib/empty.js';

/** Option text with a break chance after the slash between two long words, so it stays in its frame. */
const optionLabel = (text) =>
  dispText(text)
    .split(/(?<=[^\s/]{8}\/)(?=[^\s/]{8})/)
    .flatMap((part, i) => (i ? [h('wbr'), part] : [part]));

const TABS = [
  ['urteil', t('v2.dsgvo.tab.verdict')],
  ['pruef', t('v2.dsgvo.tab.checkpoints')],
  ['nachweis', t('v2.dsgvo.tab.evidence')],
  ['cw', t('v2.dsgvo.tab.crosswalk')],
];
const TAB_TITLE = {
  urteil: t('v2.dsgvo.tab.verdictTitle'),
  pruef: t('v2.dsgvo.tab.checkpointsTitle'),
  nachweis: t('v2.dsgvo.tab.evidenceTitle'),
  cw: t('v2.dsgvo.tab.crosswalkTitle'),
};
const UI_DEFAULTS = () => ({
  sec: null,
  tab: 'urteil',
  filter: 'all',
  helpAll: false,
  openHelp: [],
  openComments: [],
  showInactive: false,
  flagFilter: 'all',
});
export const uiState = () => {
  const u = store.ui('dsgvo', {});
  for (const [k, v] of Object.entries(UI_DEFAULTS())) if (!(k in u)) u[k] = v;
  return u;
};

export function renderBewertung(el, ctx) {
  const st = uiState();
  if (st.sec == null)
    st.sec = Math.min(9, Math.max(0, Number(store.get('gdpr.currentSection', 0)) || 0));
  const p = ctx.params || {};
  let focusQ = null;
  if (p.q && Q_BY_ID.has(p.q)) {
    st.sec = SECTION_KEYS.indexOf(Q_BY_ID.get(p.q).sec);
    focusQ = p.q;
    if (!isVisible(Q_BY_ID.get(p.q).q, model(store.doc).flat)) st.showInactive = true;
    st.filter = 'all';
  }
  if (p.sec && SECTION_KEYS.includes(p.sec)) st.sec = SECTION_KEYS.indexOf(p.sec);
  if (p.tab && TABS.some(([k]) => k === p.tab)) st.tab = p.tab;
  if (p.flag) {
    st.tab = 'pruef';
    st.hiFlag = p.flag;
  }
  const { root, draw } = mount(el, () => build(ctx, st));
  st.redraw = draw;
  if (focusQ) requestAnimationFrame(() => flashQuestion(root, focusQ));
  if (p.flag)
    requestAnimationFrame(() => reveal(root.querySelector(`#ds-flag-${CSS.escape(p.flag)}`)));
}

function flashQuestion(root, qid) {
  const card = root.querySelector(`[data-qid="${CSS.escape(qid)}"]`);
  if (!card) return;
  reveal(card);
  card.classList.add('flash');
  setTimeout(() => card.classList.remove('flash'), 1600);
  (
    card.querySelector('input:checked') ||
    card.querySelector('input, select, button.chip, textarea')
  )?.focus({ preventScroll: true });
}

function build(ctx, st) {
  const m = model(store.doc);
  const secKey = SECTION_KEYS[st.sec];
  const page = h('div', { class: 'page ds-page' });
  page.append(
    h(
      'div',
      { class: 'page-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('span', { class: 'eyebrow' }, moduleName('dsgvo')),
        h(
          'h1',
          {},
          // Page title as the navigation entry.
          t('v2.dsgvo.nav.assessment'),
        ),
        h(
          'p',
          {},
          tr(
            'gdpr.intro',
            fb(
              'Strukturierte DSGVO-Bewertung nach VO (EU) 2016/679 … Deterministische Auswertung, kein Rechtsrat.',
              '',
            ),
          ),
        ),
      ),
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => ctx.go('dsgvo/bericht'),
          },
          icon('doc'),
          t('v2.dsgvo.action.liveReport'),
        ),
        m.answeredAny
          ? h(
              'button',
              {
                class: 'btn',
                type: 'button',
                onclick: () => ctx.go('dsgvo/bericht?exp=1'),
              },
              icon('download'),
              t('v2.dsgvo.action.exports'),
            )
          : null,
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            'aria-haspopup': 'menu',
            'data-probe': '',
            onclick: (e) => moreMenu(ctx, e.currentTarget),
          },
          icon('dots'),
          t('v2.dsgvo.action.more'),
        ),
        m.answeredAny ? finalizeButton(ctx, st, m) : null,
      ),
    ),
  );
  page.append(legalLine(ctx));
  page.append(
    h(
      'div',
      { class: 'ds-work' },
      sidebar(ctx, st, m),
      center(ctx, st, m, secKey),
      side(ctx, st, m),
    ),
  );
  return page;
}

function moreMenu(ctx, anchor) {
  const item = (label, ic, run, probe) =>
    h(
      'button',
      {
        class: 'menu-i',
        type: 'button',
        role: 'menuitem',
        'data-probe': probe ? '' : null,
        onclick: () => {
          ctx.closePopover();
          run();
        },
      },
      icon(ic, 15),
      h('span', { class: 'grow' }, label),
    );
  ctx.popover(
    anchor,
    h(
      'div',
      { class: 'menu', role: 'menu', 'aria-label': t('v2.dsgvo.menu.label') },
      item(t('v2.dsgvo.menu.createBackupNow'), 'save', () => {
        createBackup('manual');
        ctx.toast(t('v2.dsgvo.backup.created'), { saved: true });
      }),
      item(t('v2.dsgvo.menu.showBackups'), 'history', () => backupsDialog(ctx), true),
      // Completed and unchanged: confirming again only refreshes the completion date.
      finalizeAction(model(store.doc), Number(store.ui('dsgvo', {}).editedAfterFinal || 0)).show
        ? null
        : item(t('v2.dsgvo.menu.confirmFinal'), 'check', () => requestFinalize(ctx)),
      item(
        t('v2.dsgvo.menu.newAssessment'),
        'undo',
        () =>
          newAssessmentDialog(ctx, () => {
            resetAssessment();
            uiState().sec = 0;
            ctx.toast(t('v2.dsgvo.menu.newAssessmentDone'), { saved: true });
          }),
        true,
      ),
    ),
  );
}

// Primary only once every applicable question is answered; before that secondary, with the reason.
function finalizeButton(ctx, st, m) {
  const f = finalizeAction(m, Number(store.ui('dsgvo', {}).editedAfterFinal || 0));
  if (!f.show) return null;
  return h(
    'button',
    {
      class: f.primary ? 'btn pri' : 'btn',
      type: 'button',
      title: f.hint || null,
      onclick: () => doFinalize(ctx, st),
    },
    icon('check'),
    f.label,
  );
}

function doFinalize(ctx, st) {
  requestFinalize(ctx, () => {
    st.tab = 'urteil';
    st.redraw?.();
  });
}

// ── Left: sections ────────────────────────────────────────────────────────
function sidebar(ctx, st, m) {
  const o = m.overall;
  return h(
    'nav',
    { class: 'ds-nav', 'aria-label': t('v2.dsgvo.sidebar.label'), 'data-scroll': 'nav' },
    h(
      'div',
      { class: 'stack-s ds-nav-h' },
      h(
        'div',
        { class: 'spread' },
        h('b', {}, t('v2.dsgvo.sidebar.progress')),
        h('span', { class: 'num' }, pctText(o.percent)),
      ),
      h('div', { class: 'bar' }, h('i', { css: { width: o.percent + '%' } })),
      h(
        'span',
        { class: 'faint num' },
        t('v2.dsgvo.sidebar.applicable', { answered: o.answered, total: o.total }),
      ),
      // Why the total can rise while answering: follow-up questions count once they apply.
      h('span', { class: 'faint ds-nav-note' }, t('v2.dsgvo.sidebar.applicableHint')),
    ),
    h(
      'ol',
      { class: 'ds-secs' },
      m.sections.map((s, i) => {
        const state = s.total && s.answered === s.total ? 'done' : s.answered ? 'part' : 'none';
        const flagsHere = [...m.ev.flags].filter((f) =>
          activeTriggers(FLAG_BY_ID.get(f), m.flat).some(
            (tg) => Q_BY_ID.get(tg.qid)?.sec === s.key,
          ),
        ).length;
        return h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: `ds-sec${i === st.sec ? ' on' : ''}`,
              'aria-current': i === st.sec ? 'step' : null,
              'data-fk': `sec:${i}`,
              onclick: () => goSection(st, i),
            },
            h(
              'span',
              { class: `sti ${state}`, css: { '--p': s.percent + '%' }, 'aria-hidden': 'true' },
              state === 'done' ? icon('check', 11) : null,
            ),
            h(
              'span',
              { class: 'grow' },
              h('span', { class: 'ds-sec-l' }, secTitle(s.key)),
              h(
                'span',
                { class: 'ds-sec-s' },
                h(
                  'span',
                  { class: 'num' },
                  s.total
                    ? t('v2.dsgvo.sidebar.sectionAnswered', { answered: s.answered, total: s.total })
                    : t('v2.dsgvo.answers.notApplicableNow'),
                ),
                flagsHere
                  ? h(
                      'span',
                      {
                        class: 'ds-flagdot',
                        title: t(
                          flagsHere === 1
                            ? 'v2.dsgvo.sidebar.flagsTitle.one'
                            : 'v2.dsgvo.sidebar.flagsTitle.other',
                          { n: flagsHere },
                        ),
                      },
                      `, ${t(flagsHere > 1 ? 'v2.dsgvo.sidebar.signals.other' : 'v2.dsgvo.sidebar.signals.one', { n: flagsHere })}`,
                    )
                  : null,
              ),
            ),
            h(
              'span',
              { class: 'sr-only' },
              state === 'done'
                ? t('v2.dsgvo.nav.finalized')
                : !s.total
                  ? ''
                  : state === 'none'
                    ? t('v2.dsgvo.state.open')
                    : t('v2.dsgvo.sidebar.inProgress'),
            ),
          ),
          s.key === 'dsfa' && m.banner.review
            ? h(
                'div',
                { class: 'ds-sec-muss' },
                `${t('v2.dsgvo.sidebar.mussList')} `,
                h(
                  'b',
                  { class: 'num' },
                  m.banner.review.total > 0
                    ? `${m.banner.review.reviewed}/${m.banner.review.total}`
                    : t('v2.dsgvo.sidebar.manual'),
                ),
              )
            : null,
        );
      }),
    ),
  );
}

function goSection(st, i) {
  st.sec = i;
  setCurrentSection(i);
  st.redraw?.();
  document.getElementById('ds-sec-h')?.focus({ preventScroll: true });
  const o = document.querySelector('.outlet');
  const c = document.querySelector('.ds-center');
  if (o && c) o.scrollTop = Math.max(0, c.offsetTop - 12);
}

// ── Middle: questions ─────────────────────────────────────────────────────
function center(ctx, st, m, secKey) {
  const sec = SECTION_BY_KEY.get(secKey);
  const prog = m.sections[st.sec];
  const entries = QUESTIONS.filter((e) => e.sec === secKey);
  const active = entries.filter((e) => isVisible(e.q, m.flat));
  const inactive = entries.filter((e) => !isVisible(e.q, m.flat));
  const comments = m.g.comments || {};
  const hasComment = (e) => Boolean(String(comments[e.q.id] || '').trim());
  const hasEffect = (e) => m.flat[e.q.id] !== undefined && !consequences(e.q.id, m.flat).empty;
  const matches = (e) =>
    st.filter === 'all' ||
    (st.filter === 'open'
      ? m.flat[e.q.id] === undefined
      : st.filter === 'comment'
        ? hasComment(e)
        : hasEffect(e));
  const shown = active.filter(matches);
  const col = h('section', { class: 'ds-center', 'aria-labelledby': 'ds-sec-h' });
  col.append(
    h(
      'header',
      { class: 'ds-sec-head' },
      h(
        'div',
        { class: 'spread' },
        h(
          'span',
          { class: 'chip' },
          t('v2.dsgvo.section.ofTotal', { section: secTag(secKey), total: SECTION_KEYS.length }),
        ),
        h(
          'span',
          {
            class: `pill num ${prog.total && prog.answered >= prog.total ? 'ok' : 'neutral'}`,
          },
          prog.total
            ? `${prog.answered} / ${prog.total} ${tr('gdpr.answered', 'beantwortet')}`
            : t('v2.dsgvo.answers.notApplicableNow'),
        ),
      ),
      h('h2', { id: 'ds-sec-h', tabindex: '-1' }, `${st.sec + 1}. ${secTitle(secKey)}`),
      h('p', { class: 'muted' }, secIntro(sec)),
      secKey === 'dsfa' && m.banner.review ? mussReview(m.banner.review) : null,
    ),
  );
  const notes = plausNotes(m, ctx, { secKey });
  if (notes) col.append(notes);
  col.append(
    h(
      'div',
      { class: 'ds-tools' },
      h(
        'div',
        { class: 'seg', role: 'group', 'aria-label': t('v2.dsgvo.filter.label') },
        [
          ['all', t('v2.dsgvo.filter.all', { n: active.length })],
          [
            'open',
            t('v2.dsgvo.filter.open', {
              n: active.filter((e) => m.flat[e.q.id] === undefined).length,
            }),
          ],
          ['effect', t('v2.dsgvo.filter.withEffect', { n: active.filter(hasEffect).length })],
          ['comment', t('v2.dsgvo.filter.withComment', { n: active.filter(hasComment).length })],
        ].map(([k, l]) =>
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(st.filter === k),
              'data-fk': `flt:${k}`,
              onclick: () => {
                st.filter = k;
                st.redraw();
              },
            },
            l,
          ),
        ),
      ),
      h('span', { class: 'grow' }),
      h(
        'label',
        { class: 'check' },
        h('input', {
          type: 'checkbox',
          checked: st.helpAll ? true : null,
          'data-fk': 'helpall',
          onchange: (e) => {
            st.helpAll = e.target.checked;
            st.redraw();
          },
        }),
        t('v2.dsgvo.filter.helpAll'),
      ),
    ),
  );
  const list = h('div', { class: 'ds-qlist' });
  for (const e of shown) list.append(questionCard(ctx, st, m, e, true));
  if (!entries.length)
    list.append(
      h(
        'p',
        { class: 'muted' },
        tr('dsgvo.noQuestionsVisible', fb('Keine Fragen für den aktuellen Kontext.', '')),
      ),
    );
  if (entries.length && !active.length) list.append(outOfScopeNote());
  else if (entries.length && !shown.length)
    list.append(
      h(
        'div',
        { class: 'empty' },
        h(
          'p',
          {},
          st.filter === 'open' ? t('v2.dsgvo.filter.emptyOpen') : t('v2.dsgvo.filter.emptyOther'),
        ),
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            onclick: () => {
              st.filter = 'all';
              st.redraw();
            },
          },
          t('v2.dsgvo.filter.showAll'),
        ),
      ),
    );
  col.append(list);
  if (inactive.length) {
    const det = h(
      'details',
      { class: 'disc ds-inactive', open: st.showInactive ? true : null },
      h(
        'summary',
        {},
        // One flowing sentence pair: the summary is a flex row, two separate children would stand
        // side by side as two columns.
        h(
          'span',
          {},
          t(
            inactive.length > 1
              ? 'v2.dsgvo.inactive.summary.other'
              : 'v2.dsgvo.inactive.summary.one',
            { n: inactive.length },
          ),
          ' ',
          h('span', { class: 'faint' }, t('v2.dsgvo.inactive.hint')),
        ),
      ),
      h(
        'div',
        { class: 'disc-b ds-qlist' },
        inactive.map((e) => questionCard(ctx, st, m, e, false)),
      ),
    );
    det.addEventListener('toggle', () => {
      st.showInactive = det.open;
    });
    col.append(det);
  }
  const prev = SECTION_KEYS[st.sec - 1];
  const next = SECTION_KEYS[st.sec + 1];
  col.append(
    h(
      'div',
      { class: 'ds-navbar' },
      prev
        ? h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => goSection(st, st.sec - 1),
            },
            t('v2.dsgvo.section.prev', { section: secTitle(prev) }),
          )
        : h('span'),
      next
        ? h(
            'button',
            {
              class: 'btn pri',
              type: 'button',
              onclick: () => goSection(st, st.sec + 1),
            },
            t('v2.dsgvo.section.next', { section: secTitle(next) }),
          )
        : h(
            'button',
            {
              class: 'btn pri',
              type: 'button',
              onclick: () => doFinalize(ctx, st),
            },
            icon('check'),
            t('v2.dsgvo.action.finalize'),
          ),
    ),
  );
  return col;
}

function questionCard(ctx, st, m, e, relevant) {
  const { q, sec, no } = e;
  const val = m.flat[q.id];
  const answered =
    relevant && val !== undefined && val !== '' && !(Array.isArray(val) && !val.length);
  const tone = answerTone(q, sec, val, relevant, m.flat);
  const helpText = qHelp(q);
  const helpOpen = st.helpAll || st.openHelp.includes(q.id);
  const comment = (m.g.comments || {})[q.id] || '';
  const cOpen = Boolean(String(comment).trim()) || st.openComments.includes(q.id);
  const textId = `dsq-${q.id}`;
  const card = h('article', {
    class: `ds-q${answered ? ' answered' : ''}${relevant ? '' : ' inactive'}${tone ? ' tone-' + tone : ''}${st.lastChanged === q.id ? ' last' : ''}`,
    'data-qid': q.id,
    'aria-labelledby': textId,
  });
  card.append(
    h(
      'div',
      { class: 'ds-q-h' },
      h('span', { class: 'ds-q-no num', 'aria-hidden': 'true' }, String(no)),
      h(
        'p',
        { class: 'ds-q-t', id: textId },
        h('span', { class: 'sr-only' }, `${t('v2.dsgvo.question.srLabel', { no })} `),
        // The reference chip below carries the must-list number; the title does not repeat it.
        dispText(qTitle(q)),
      ),
      h(
        'span',
        { class: 'row-nw ds-q-meta' },
        articleChip(ctx, q),
        answered
          ? h(
              'span',
              { class: 'ds-q-ok', title: t('v2.dsgvo.question.answered') },
              icon('check', 13),
              h('span', { class: 'sr-only' }, t('v2.dsgvo.question.answered')),
            )
          : null,
      ),
    ),
  );
  if (!relevant) {
    card.append(
      h(
        'div',
        { class: 'ds-q-na' },
        h('span', { class: 'pill neutral' }, tr('gdpr.notApplicable', fb('Nicht anwendbar', ''))),
        h('span', { class: 'faint' }, conditionHint(q)),
      ),
    );
    if (val !== undefined)
      card.append(
        h(
          'div',
          { class: 'row ds-stale' },
          h('span', { class: 'faint' }, `${t('v2.dsgvo.question.staleAnswer')} `),
          h('b', {}, answerLabel(q, val)),
          resetBtn(ctx, q, val),
        ),
      );
  }
  if (helpText) {
    card.append(
      h(
        'button',
        {
          class: 'linkbtn ds-help-t',
          type: 'button',
          'aria-expanded': String(helpOpen),
          'aria-controls': `dsh-${q.id}`,
          'data-fk': `help:${q.id}`,
          onclick: () => {
            toggleIn(st.openHelp, q.id);
            st.redraw();
          },
        },
        helpOpen ? t('v2.dsgvo.question.hideHelp') : t('v2.dsgvo.question.showHelp'),
      ),
    );
    if (helpOpen) card.append(h('p', { class: 'ds-help', id: `dsh-${q.id}` }, dispText(helpText)));
  }
  card.append(controls(q, val, relevant, sec, m.flat));
  const consequence = relevant && answered ? consequenceLine(ctx, st, m, q, val) : null;
  if (consequence) card.append(consequence);
  card.append(
    h(
      'div',
      { class: 'row ds-q-f' },
      relevant && answered ? resetBtn(ctx, q, val) : null,
      relevant
        ? h(
            'button',
            {
              class: 'btn s ghost',
              type: 'button',
              'data-fk': `wif:${q.id}`,
              'data-probe': '',
              onclick: (ev) => whatIf(ctx, ev.currentTarget, m, q),
              title: t('v2.dsgvo.whatIf.buttonTitle'),
            },
            icon('compare', 12),
            t('v2.dsgvo.whatIf.title'),
          )
        : null,
      h('span', { class: 'grow' }),
      h(
        'button',
        {
          class: 'btn s ghost',
          type: 'button',
          'aria-expanded': String(cOpen),
          'aria-controls': `dsc-${q.id}`,
          'data-fk': `ct:${q.id}`,
          onclick: () => {
            toggleIn(st.openComments, q.id);
            st.redraw();
            if (st.openComments.includes(q.id))
              setTimeout(() => document.getElementById(`dsc-${q.id}`)?.focus());
          },
        },
        icon('plus', 12),
        String(comment).trim()
          ? tr('gdpr.editComment', fb('Kommentar bearbeiten', ''))
          : tr('gdpr.comment', fb('Kommentar', '')),
      ),
    ),
  );
  if (cOpen)
    card.append(
      h(
        'textarea',
        {
          class: 'input ds-comment',
          id: `dsc-${q.id}`,
          'data-fk': `c:${q.id}`,
          rows: String(Math.min(8, Math.ceil(String(comment).length / 80) + 1)),
          placeholder: tr('gdpr.comment', 'Kommentar'),
          'aria-label': tr('gdpr.commentForQuestion', fb('Kommentar zu: {question}', ''), {
            question: qText(q),
          }),
          oninput: (ev) => {
            setComment(q.id, ev.target.value);
          },
        },
        comment,
      ),
    );
  return card;
}

const toggleIn = (arr, v) => {
  const i = arr.indexOf(v);
  if (i >= 0) arr.splice(i, 1);
  else arr.push(v);
};

function resetBtn(ctx, q, val) {
  return h(
    'button',
    {
      class: 'btn s ghost',
      type: 'button',
      'data-fk': `rst:${q.id}`,
      onclick: () => {
        setAnswer(q.id, undefined);
        ctx.toast(t('v2.dsgvo.question.resetToast', { question: qText(q).slice(0, 60) }), {
          // An answer given since stays.
          undo: () => store.get(`gdpr.answers.${q.id}`) === undefined && setAnswer(q.id, val),
        });
      },
    },
    icon('undo', 12),
    t('v2.dsgvo.question.reset'),
  );
}

function controls(q, val, relevant, sec, flat) {
  const name = `dsa-${q.id}`;
  const dis = relevant ? null : true;
  if (q.type === 'multi') {
    const arr = Array.isArray(val) ? val : [];
    return h(
      'fieldset',
      { class: 'ds-multi', disabled: dis },
      h('legend', { class: 'sr-only' }, qText(q)),
      (q.options || []).map((o) =>
        h(
          // Same tile as single choice (one choice style in the whole assessment).
          'label',
          { class: `ds-opt${arr.includes(o.v) ? ' on' : ''}` },
          h('input', {
            type: 'checkbox',
            value: o.v,
            checked: arr.includes(o.v) ? true : null,
            'data-fk': `a:${q.id}:${o.v}`,
            onchange: (ev) => {
              const next = ev.target.checked ? [...arr, o.v] : arr.filter((x) => x !== o.v);
              setAnswer(
                q.id,
                (q.options || []).map((x) => x.v).filter((v) => next.includes(v)),
              );
            },
          }),
          h('span', {}, optionLabel(optText(o))),
        ),
      ),
      h(
        'span',
        { class: 'faint num' },
        t('v2.dsgvo.question.multiCount', { n: arr.length, total: (q.options || []).length }),
      ),
    );
  }
  const opts =
    q.type === 'yesno'
      ? [
          ['yes', tr('gdpr.yes', fb('Ja', 'Yes'))],
          ['no', tr('gdpr.no', fb('Nein', 'No'))],
          ['na', tr('gdpr.notApplicable', fb('Nicht anwendbar', ''))],
        ]
      : offeredOptions(q, flat).map((o) => [o.v, optText(o)]);
  const many = opts.length > 4;
  return h(
    'fieldset',
    {
      class: `ds-opts${many ? ' many' : ''}`,
      disabled: dis,
    },
    h('legend', { class: 'sr-only' }, qText(q)),
    opts.map(([v, l]) => {
      const on = val === v;
      const tn = on ? answerTone(q, sec, v, relevant, flat) : '';
      return h(
        'label',
        { class: `ds-opt${on ? ' on' : ''}${tn ? ' tone-' + tn : ''}` },
        h('input', {
          type: 'radio',
          name,
          value: v,
          checked: on ? true : null,
          'data-fk': `a:${q.id}:${v}`,
          onchange: () => setAnswer(q.id, v),
        }),
        h('span', {}, optionLabel(l)),
      );
    }),
    q.type === 'select' && val === undefined
      ? h(
          'span',
          { class: 'faint ds-opt-hint' },
          tr('gdpr.pleaseSelect', fb('Bitte auswählen', '')),
        )
      : null,
  );
}

// ── Consequence line (engine diff) ────────────────────────────────────────
function consequenceLine(ctx, st, m, q, val) {
  const c = consequences(q.id, m.flat, val);
  return h(
    'div',
    { class: 'ds-conseq', 'aria-label': t('v2.dsgvo.effect.label') },
    h('span', { class: 'ds-conseq-l' }, t('v2.dsgvo.effect.short')),
    conseqChips(ctx, st, c),
  );
}

function conseqChips(ctx, st, c, { compact = false } = {}) {
  if (c.empty)
    return h(
      'span',
      { class: 'faint' },
      t(c.otherRole ? 'v2.dsgvo.effect.otherRole' : 'v2.dsgvo.effect.none'),
    );
  const toFlag = (f) => () => {
    ctx.closePopover?.();
    st.tab = 'pruef';
    st.hiFlag = f;
    st.redraw();
    setTimeout(() => reveal(document.getElementById(`ds-flag-${f}`)), 30);
  };
  const chips = [];
  // The DSFA verdict appears once: as the change "DSFA: from → to" (or the must-list item). The DSFA
  // state signals ("DSFA erforderlich", "zwingend erforderlich (Muss-Liste)") would repeat it.
  const dsfaShown = Boolean(c.status) || c.muss.length > 0;
  const keep = (f) => !(dsfaShown && DSFA_FLAGS.has(f));
  for (const f of c.flagsOn.filter(keep)) {
    const F = FLAG_BY_ID.get(f);
    chips.push(
      h(
        'button',
        {
          class: `cq ${F.live ? 'bad' : 'info'}`,
          type: 'button',
          onclick: toFlag(f),
          title: F.live ? t('v2.dsgvo.flag.checkpoint') : t('v2.dsgvo.flag.internal'),
        },
        F.live ? icon('flag', 11) : icon('eye', 11),
        F.label,
      ),
    );
  }
  const { kept } = c;
  for (const f of kept?.flags || [])
    chips.push(
      h(
        'button',
        { class: 'cq bad', type: 'button', onclick: toFlag(f), title: t('v2.dsgvo.flag.checkpoint') },
        icon('flag', 11),
        t('v2.dsgvo.effect.keeps', { title: FLAG_BY_ID.get(f).label }),
      ),
    );
  for (const a of kept?.actions || [])
    chips.push(
      h(
        'span',
        { class: 'cq warn', title: a.desc },
        t('v2.dsgvo.effect.recommendationKeeps', { title: a.title }),
      ),
    );
  if (kept?.review) chips.push(h('span', { class: 'cq strong' }, t('v2.dsgvo.effect.dpiaKeeps')));
  for (const f of c.flagsOff.filter(keep))
    chips.push(
      h('span', { class: 'cq ok' }, `${t('v2.dsgvo.effect.clears')} `, FLAG_BY_ID.get(f).label),
    );
  for (const a of c.actionsOn)
    chips.push(
      h(
        'button',
        {
          class: `cq ${a.priority === 'high' ? 'bad' : 'warn'}`,
          type: 'button',
          onclick: () => {
            st.tab = 'pruef';
            st.redraw();
          },
          title: a.desc,
        },
        t('v2.dsgvo.effect.recommendation', { title: a.title }),
      ),
    );
  for (const a of c.actionsOff)
    chips.push(
      h('span', { class: 'cq ok' }, t('v2.dsgvo.effect.recommendationOff', { title: a.title })),
    );
  for (const k of c.critOn)
    chips.push(
      h(
        'span',
        { class: 'cq warn' },
        t('v2.dsgvo.effect.criterionOn', { n: String(k).replace(/^C/i, '') }),
      ),
    );
  for (const k of c.critOff)
    chips.push(
      h(
        'span',
        { class: 'cq ok' },
        t('v2.dsgvo.effect.criterionOff', { n: String(k).replace(/^C/i, '') }),
      ),
    );
  for (const mm of c.muss)
    chips.push(h('span', { class: 'cq bad' }, t('v2.dsgvo.effect.muss', { no: mm.listNo })));
  if (c.wpScore)
    chips.push(
      h(
        'span',
        { class: 'cq neutral num' },
        t('v2.dsgvo.effect.wpScore', { from: c.wpScore.from, to: c.wpScore.to }),
      ),
    );
  if (c.status)
    chips.push(
      h(
        'span',
        { class: 'cq strong' },
        t('v2.dsgvo.effect.dpia', {
          from: shortStatus(c.status.from),
          to: shortStatus(c.status.to),
        }),
      ),
    );
  if (c.risk)
    chips.push(
      h(
        'span',
        { class: 'cq neutral' },
        t('v2.dsgvo.effect.risk', { from: riskLabel(c.risk.from), to: riskLabel(c.risk.to) }),
      ),
    );
  if (c.roleChange)
    chips.push(
      h(
        'span',
        { class: 'cq neutral' },
        t('v2.dsgvo.effect.role', { role: ROLE_LABEL[c.roleChange]() }),
      ),
    );
  for (const o of c.obl)
    chips.push(
      h(
        'span',
        { class: 'cq neutral' },
        t('v2.dsgvo.effect.obligation', { title: o.title, state: APPLIC_LABEL[o.to]() }),
      ),
    );
  if (c.unlocked.length)
    chips.push(
      h(
        'span',
        {
          class: 'cq neutral',
          title: c.unlocked.map((e) => qRef(e)).join(', '),
        },
        t(c.unlocked.length > 1 ? 'v2.dsgvo.effect.unlocks.other' : 'v2.dsgvo.effect.unlocks.one', {
          n: c.unlocked.length,
        }),
      ),
    );
  if (c.locked.length)
    chips.push(
      h(
        'span',
        {
          class: 'cq neutral',
          title: c.locked.map((e) => qRef(e)).join(', '),
        },
        t(c.locked.length > 1 ? 'v2.dsgvo.effect.locks.other' : 'v2.dsgvo.effect.locks.one', {
          n: c.locked.length,
        }),
      ),
    );
  // Identical texts appear once (e.g. a signal and a recommendation with the same wording).
  const seen = new Set();
  const unique = chips.filter((el) => {
    const k = el.textContent.trim();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return h('span', { class: `row ds-cq${compact ? ' compact' : ''}` }, unique);
}
const DSFA_FLAGS = new Set([
  'dsfa-required',
  'dsfa-presumed-required',
  'dsfa-recommended',
  'dsfa-review-required',
  'dsfa-muss-liste',
]);

const SHORT = {
  required: t('v2.dsgvo.dpiaShort.required'),
  'presumed-required': t('v2.dsgvo.dpiaShort.presumedRequired'),
  recommended: t('v2.dsgvo.dpiaShort.recommended'),
  'review-required': t('v2.dsgvo.dpiaShort.reviewRequired'),
  'not-required': t('v2.dsgvo.dpiaShort.notRequired'),
  'not-applicable': t('v2.dsgvo.dpiaShort.notApplicable'),
  'not-evaluated': t('v2.dsgvo.dpiaShort.notEvaluated'),
};
const shortStatus = (s) => SHORT[s] || DSFA_STATUS_LABEL(s);

function whatIf(ctx, anchor, m, q) {
  const opts =
    q.type === 'yesno'
      ? ['yes', 'no', 'na']
      : q.type === 'multi'
        ? [(q.options || []).map((o) => o.v)]
        : offeredOptions(q, m.flat).map((o) => o.v);
  const cur = m.flat[q.id];
  const st = uiState();
  ctx.popover(
    anchor,
    h(
      'div',
      { class: 'stack-s ds-wif' },
      h('b', {}, t('v2.dsgvo.whatIf.title')),
      h('p', { class: 'faint' }, t('v2.dsgvo.whatIf.text')),
      h(
        'ul',
        {},
        opts.map((v) =>
          h(
            'li',
            { class: JSON.stringify(v) === JSON.stringify(cur) ? 'on' : '' },
            h(
              'div',
              { class: 'row' },
              h('b', {}, answerLabel(q, v) || emptyText('answer')),
              JSON.stringify(v) === JSON.stringify(cur)
                ? h('span', { class: 'pill accent' }, t('v2.dsgvo.state.current'))
                : h(
                    'button',
                    {
                      class: 'btn s',
                      type: 'button',
                      onclick: () => {
                        ctx.closePopover();
                        setAnswer(q.id, v);
                      },
                    },
                    t('v2.dsgvo.whatIf.apply'),
                  ),
            ),
            conseqChips(ctx, st, consequences(q.id, m.flat, v), { compact: true }),
          ),
        ),
      ),
    ),
    { width: 460 },
  );
}

// ── Right: tabs ───────────────────────────────────────────────────────────
function side(ctx, st, m) {
  // Double regulation needs the EU-KI-VO-Check: without it in the build the tab does not exist.
  const tabs_ = m.aiOn ? TABS : TABS.filter(([k]) => k !== 'cw');
  if (!tabs_.some(([k]) => k === st.tab)) st.tab = 'urteil';
  const counts = {
    pruef: m.answeredAny ? m.checkpoints.length : '',
    nachweis: '',
    // Areas that concern both regulations (same model as the panel and the EU-KI-VO page).
    cw: m.answeredAny ? String(crosswalkView(m, store.doc).summary.both) : '',
  };
  const body =
    st.tab === 'pruef'
      ? pruefPanel(m, ctx, st)
      : st.tab === 'nachweis'
        ? nachweisPanel(m, ctx, st)
        : st.tab === 'cw'
          ? crosswalkPanel(m, ctx)
          : urteilPanel(m, ctx);
  const tabs = h(
    'div',
    {
      class: `tabs${tabs_.length === 3 ? ' three' : ''}`,
      role: 'tablist',
      'aria-label': t('v2.dsgvo.tab.label'),
    },
    tabs_.map(([k, l]) =>
      h(
        'button',
        {
          type: 'button',
          role: 'tab',
          id: `dst-${k}`,
          'aria-selected': String(st.tab === k),
          'aria-controls': 'ds-tabpanel',
          tabindex: st.tab === k ? '0' : '-1',
          'data-fk': `tab:${k}`,
          title: TAB_TITLE[k],
          onclick: () => {
            st.tab = k;
            st.redraw();
          },
          onkeydown: (ev) => {
            if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
            const i = tabs_.findIndex(([x]) => x === st.tab);
            const n =
              tabs_[(i + (ev.key === 'ArrowRight' ? 1 : tabs_.length - 1)) % tabs_.length][0];
            st.tab = n;
            st.redraw();
            document.getElementById(`dst-${n}`)?.focus();
          },
        },
        l,
        counts[k] !== undefined && counts[k] !== ''
          ? h('span', { class: 'count' }, String(counts[k]))
          : null,
      ),
    ),
  );
  return h(
    'aside',
    { class: 'ds-side', 'aria-label': t('v2.dsgvo.tab.sideLabel') },
    tabs,
    h(
      'div',
      {
        class: 'ds-side-b',
        id: 'ds-tabpanel',
        role: 'tabpanel',
        'aria-labelledby': `dst-${st.tab}`,
        'data-scroll': `side-${st.tab}`,
      },
      body,
    ),
  );
}
