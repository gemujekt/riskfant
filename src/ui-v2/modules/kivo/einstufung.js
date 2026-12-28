// View kivo/einstufung: the question tree of the EU AI Act runtime with live result.
import { h, icon, append, normalizeTexts } from '../../lib/dom.js';
import { setSafeHtml } from '../../../utils/render-safe.js';
import { getAiActDeadlineStatusLabel } from '../../../data/eu-ai-act/norm-calendar.js';
import {
  purposeLegalText,
  purposesForQuestion,
  purposesWithoutAnswer,
} from '../../../threat-profiles/ai-act-purposes.js';
import {
  ensureRuntime,
  runtimeState,
  currentQuestion,
  visibleOptions,
  sectionProgress,
  actions,
  previewClass,
  compliance,
  QUESTIONS,
  getQuestion,
  aiact,
  replayTail,
  canCancelRevisit,
  formerRoleOf,
  preselectFromReplay,
  preselectRoleFromProfile,
  profileRole,
  resultBeforeRevisit,
  unaskedAnswers,
  activeMeasuresOf,
} from './runtime.js';
import {
  wt,
  riskMeta,
  PRECEDENCE,
  fixSubtitle,
  sectionLabel,
  noteText,
  roleLabel,
  localizeTree,
  qTitle,
  pathLabel,
  optionLabel,
} from './display.js';
import {
  footerNav,
  articleChip,
  legalLine,
  legalStatusChip,
  systemChip,
  classBadge,
  rolesRow,
  notesList,
  basisList,
  decisionPath,
} from './ui.js';
import { canContinue, hr5Parts } from './weiter.js';
import { openFacts, isRiskClass, prohibitionStarted } from './status-model.js';
import {
  isQuestionAddedToPath,
  onlyRulesChanged,
  ruleChangeOf,
} from '../../../core/eu-ai-act-questionnaire-revision.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';

const plural = (n) => (n === 1 ? 'one' : 'other');
const answersText = (n) => t(`v2.kivo.common.answers.${plural(n)}`, { n });

const SECTIONS = ['gate', 'entity', 'highRisk', 'scope', 'rules', 'result'];
const SECTION_ICON = {
  gate: 'radar',
  entity: 'user',
  highRisk: 'warn',
  scope: 'globe',
  rules: 'list',
  result: 'check',
};

function effectSnapshot(st) {
  return {
    cls: previewClass(st),
    obl: [...(st.obligations || [])].map((o) => (typeof o === 'string' ? o : o.id)),
    notes: [...(st.statusNotes || [])],
    roles: [...(st.entityRoles || [])],
    high: st.highRisk === true,
  };
}

const ap = (el, ...k) => append(el, k);

export function renderEinstufung(el, ctx) {
  const { store } = ctx;
  ensureRuntime(store);
  preselectFromReplay(store);
  preselectRoleFromProfile(store);
  const ui = store.ui('kivo.ein', () => ({ lastEffect: null, merk: {}, focusTitle: false }));
  const st = runtimeState();
  const q = currentQuestion();
  const comp = compliance(aiact());

  const doAndRender = (fn, { focus = false, effect = false } = {}) => {
    const before = effect ? effectSnapshot(runtimeState()) : null;
    const result = effect ? resultBeforeRevisit(store) : null;
    const qid = currentQuestion()?.id;
    fn();
    if (effect) {
      const now = runtimeState();
      ui.lastEffect = {
        qid,
        done: now.completed === true,
        // A correction is compared with the result it started from, once the check is complete again.
        result: result && now.completed ? effectSnapshot(result) : null,
        correcting: Boolean(result),
        before,
        after: effectSnapshot(now),
        unasked: unaskedAnswers(store).length,
      };
    }
    ui.focusTitle = focus;
  };

  const page = h('div', { class: 'page kv-page' });
  ap(
    page,
    h(
      'div',
      { class: 'page-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('div', { class: 'eyebrow' }, t('v2.kivo.ein.eyebrow')),
        h('h1', {}, t('v2.kivo.common.classification')),
        h('p', {}, t('v2.kivo.ein.intro')),
      ),
      // One main button per view: after the last answer it stands in the closing card (doneCard).
      h('div', { class: 'row' }, legalStatusChip(ctx, comp)),
    ),
    systemChip(ctx),
    legalLine(ctx),
    ruleChangeCard(st, () => doAndRender(() => actions.confirmRuleChange(store), { focus: true })),
    importReview(ctx, st),
    phaseBar(ctx, st, q, doAndRender),
  );

  const main = h('div', { class: 'stack' });
  if (!(st.answerPath || []).length) ap(main, introCard());
  if (ui.lastEffect) ap(main, effectCard(store, ui.lastEffect));
  if (q && !st.completed) ap(main, questionCard(ctx, st, q, ui, doAndRender));
  else ap(main, doneCard(ctx, st));
  ap(main, catalogue(ctx, st, q, comp));

  ap(page, h('div', { class: 'kv-ein' }, main, livePanel(ctx, st, comp, doAndRender)));
  ap(page, footerNav(ctx));
  localizeTree(page);
  el.append(page);

  if (ui.focusTitle) {
    ui.focusTitle = false;
    requestAnimationFrame(() => {
      const titleEl = page.querySelector('#kv-q-title');
      (page.querySelector('.kv-effect') || titleEl)?.scrollIntoView({ block: 'start' });
      titleEl?.focus({ preventScroll: true });
    });
  }
}

function introCard() {
  // One progress structure per page: the phase bar above. The card only says what the check does.
  return h(
    'div',
    { class: 'panel pad kv-intro' },
    h('h2', {}, t('v2.kivo.ein.wizardTitle')),
    h('p', { class: 'muted' }, t('v2.kivo.ein.wizardIntro')),
  );
}

/** Changed rules: what they change in the result of the unchanged answers, and one confirmation. */
function ruleChangeCard(st, confirm) {
  const change = ruleChangeOf(st);
  if (!change) return null;
  const label = (cls) => riskMeta(cls).label;
  return h(
    'section',
    { class: 'callout warn kv-review', role: 'status', 'aria-live': 'polite' },
    icon('warn'),
    h(
      'div',
      { class: 'stack-s grow' },
      h('b', {}, t('v2.kivo.ein.ruleChangeTitle')),
      h('span', {}, t('v2.kivo.ein.ruleChangeText')),
      h(
        'ul',
        {},
        change.classAfter
          ? h(
              'li',
              {},
              t('v2.kivo.ein.ruleChangeClass', {
                before: label(change.classBefore),
                after: label(change.classAfter),
              }),
            )
          : null,
        change.groupsAdded.map((id) => h('li', {}, t('v2.kivo.effect.groupAdded'), titleOf(id))),
        change.groupsRemoved.map((id) => h('li', {}, t('v2.kivo.effect.groupRemoved'), titleOf(id))),
      ),
    ),
    h(
      'button',
      { class: 'btn pri', type: 'button', onclick: confirm },
      t('v2.kivo.ein.ruleChangeConfirm'),
    ),
  );
}

function importReview(ctx, st) {
  const r = st.importedClassificationReview;
  if (!r?.reviewRequired || onlyRulesChanged(r)) {
    const qn = (r?.quarantinedAnswers || []).length;
    return qn
      ? h(
          'div',
          { class: 'callout neutral' },
          icon('info'),
          t(`v2.kivo.ein.quarantined.${plural(qn)}`, { n: qn }),
        )
      : null;
  }
  const label = (reason) =>
    ({
      'invalid-or-stale-imported-answer': wt('euAiAct.classificationReview.invalidAnswer', reason),
      'imported-derived-fields-ignored': wt('euAiAct.classificationReview.derivedIgnored', reason),
      'historical-legal-status-revalidated': wt(
        'euAiAct.classificationReview.legalStatusChanged',
        reason,
      ),
    })[reason] || String(reason || '').replaceAll('-', ' ');
  const mig = [
    ...new Set(
      (r.quarantinedAnswers || [])
        .filter((x) => x.reason === 'migration-default-requires-confirmation')
        .map((x) => x.questionId)
        .filter(Boolean),
    ),
  ];
  const started = prohibitionStarted(st);
  const answered = new Set((st.answerPath || []).map((x) => x.questionId));
  const firstQ = [
    ...(r.reconfirmationQuestionIds || []),
    ...(r.quarantinedAnswers || []).map((x) => x.questionId),
  ].find((id) => id && answered.has(id) && getQuestion(id));
  const section =
    getQuestion(firstQ)?.section || getQuestion(st.answerPath?.[0]?.questionId)?.section || 'gate';
  return h(
    'section',
    {
      class: 'callout warn kv-review',
      role: 'status',
      'aria-live': 'polite',
    },
    icon('warn'),
    h(
      'div',
      { class: 'stack-s grow' },
      h('b', {}, wt('euAiAct.classificationReview.title', 'Klassifikation muss geprüft werden')),
      h(
        'span',
        {},
        started
          ? t('v2.kivo.ein.prohibitionStarted')
          : wt('euAiAct.classificationReview.text', ''),
      ),
      started
        ? null
        : h(
            'ul',
            {},
            [...new Set(r.reasons || [])].slice(0, 6).map((x) => h('li', {}, label(x))),
            mig.length
              ? h(
                  'li',
                  {},
                  wt('euAiAct.classificationReview.migrationDefaults', '', {
                    questions: mig.map((id) => getQuestion(id)?.title || id).join('; '),
                  }),
                )
              : null,
          ),
    ),
    h(
      'button',
      {
        class: 'btn pri',
        type: 'button',
        onclick: () => {
          actions.revisit(ctx.store, { section });
          ctx.store.ui('kivo.ein').focusTitle = true;
        },
      },
      wt('euAiAct.classificationReview.action', 'Klassifikation prüfen'),
    ),
  );
}

function phaseBar(ctx, st, q, run) {
  const sp = sectionProgress(st);
  const done = st.completed === true;
  const openCount = done ? openFacts(st.answerPath).length : 0;
  const cur = q?.section ?? null;
  const tail = replayTail(ctx.store);
  const answeredSections = new Set(
    [...(st.answerPath || []), ...tail]
      .map((e) => getQuestion(e.questionId)?.section)
      .filter(Boolean),
  );
  const kept = (sec) => tail.filter((e) => getQuestion(e.questionId)?.section === sec).length;
  const rows = [
    ...sp.map((s) => ({ ...s, answered: s.answered + kept(s.section) })),
    { section: 'result', answered: done ? 1 : 0, estimated: 1, completed: done },
  ];
  return h(
    'nav',
    {
      class: 'kv-phases',
      'aria-label': t('v2.kivo.ein.phasesAria'),
    },
    rows.map((s) => {
      const pathDone = answeredSections.has(s.section) && s.section !== cur;
      const status =
        s.completed || pathDone ? 'completed' : s.section === cur ? 'current' : 'upcoming';
      // A finished classification with open facts is its own state (yellow), not a plain check.
      const openResult = s.section === 'result' && done && openCount > 0;
      const reopen = status === 'completed' && s.section !== 'result';
      const pathAware = status === 'completed' && pathDone && s.answered < s.estimated;
      const shown = pathAware ? Math.max(1, s.answered) : s.estimated;
      // Same basis as the counter: one dot per question of the shown total (at most 8).
      const dots = Array.from({ length: Math.max(1, Math.min(8, shown || 1)) }, (_, i) =>
        h('i', { class: i < s.answered ? 'd' : s.section === cur && i === s.answered ? 'c' : '' }),
      );
      const body = [
        h(
          'span',
          { class: 'kv-ph-ic' },
          icon(
            openResult ? 'warn' : status === 'completed' ? 'check' : SECTION_ICON[s.section],
            14,
          ),
        ),
        h(
          'span',
          { class: 'kv-ph-t' },
          h('b', {}, sectionLabel(s.section, s.label)),
          // In words, on the same basis as the question list below ("4 Fragen"): a finished phase
          // names the questions your answers skipped instead of "3/3".
          h(
            'span',
            { class: 'kv-ph-c' },
            s.section === 'result'
              ? done
                ? openCount
                  ? t(`v2.kivo.status.completedOpen.${plural(openCount)}`, { n: openCount })
                  : t('v2.kivo.live.completed')
                : t('v2.kivo.ein.phaseOpen')
              : pathAware
                ? t('v2.kivo.ein.phaseSkipped', {
                    answered: s.answered,
                    skipped: s.estimated - s.answered,
                  })
                : t(`v2.kivo.ein.phaseCount.${plural(s.estimated)}`, {
                    answered: s.answered,
                    total: s.estimated,
                  }),
          ),
          h('span', { class: 'kv-ph-dots', 'aria-hidden': 'true' }, dots),
        ),
      ];
      // The accessible name is the visible text plus the action, so it always contains what is shown.
      const action = (text) => h('span', { class: 'sr-only' }, text);
      if (s.section === 'result' && done)
        return h(
          'button',
          {
            class: `kv-ph ${status}${openResult ? ' open-facts' : ''}`,
            type: 'button',
            onclick: () => ctx.go('kivo/pflichten'),
          },
          [...body, action(t('v2.kivo.ein.openResult'))],
        );
      return reopen
        ? h(
            'button',
            {
              class: `kv-ph ${status}`,
              type: 'button',
              title: t('v2.kivo.ein.reopenPhaseTitle'),
              onclick: () => {
                run(() => actions.revisit(ctx.store, { section: s.section }), { focus: true });
              },
            },
            [...body, action(wt('euAiAct.reopenSection', 'erneut öffnen'))],
          )
        : h(
            'div',
            { class: `kv-ph ${status}`, 'aria-current': status === 'current' ? 'step' : null },
            body,
          );
    }),
  );
}

function questionCard(ctx, st, q, ui, run) {
  const sel = st.selectedAnswer;
  const selSet = new Set(
    q.type === 'multi' ? (Array.isArray(sel) ? sel : []) : sel == null ? [] : [sel],
  );
  const opts = visibleOptions(q);
  const multi = q.type === 'multi';
  const ok = canContinue(q, sel);
  const optRefs = [];
  const list = h(
    'div',
    { class: 'kv-opts', role: 'group', 'aria-labelledby': 'kv-q-title' },
    opts.map((o, i) => {
      const on = selSet.has(o.value);
      const chip = articleChip(ctx, o.articleRef);
      if (chip) chip.tabIndex = -1;
      const btn = h(
        'button',
        {
          class: `kv-opt-b${on ? ' on' : ''}`,
          type: 'button',
          'aria-pressed': String(on),
          'data-v': o.value,
          onclick: () =>
            run(() =>
              multi
                ? actions.toggle(ctx.store, o.value, o.exclusive === true)
                : actions.select(ctx.store, o.value),
            ),
          onkeydown: (e) => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              optRefs[
                (i + (e.key === 'ArrowDown' ? 1 : optRefs.length - 1)) % optRefs.length
              ]?.focus();
            }
            if (e.key === 'ArrowRight' && chip) {
              e.preventDefault();
              chip.focus();
            }
          },
        },
        h(
          'span',
          { class: `kv-ind ${multi ? 'm' : 's'}`, 'aria-hidden': 'true' },
          on ? icon('check', 11) : null,
        ),
        h(
          'span',
          { class: 'kv-opt-t' },
          h('b', {}, optionLabel(q.id, o)),
          o.description ? h('span', { class: 'kv-opt-d' }, o.description) : null,
          o.example
            ? h(
                'span',
                { class: 'kv-opt-x' },
                h('i', {}, `${wt('euAiAct.exampleLabel', 'Beispiel')}: `),
                o.example,
              )
            : null,
        ),
      );
      if (chip)
        chip.addEventListener('keydown', (e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            btn.focus();
          }
        });
      optRefs.push(btn);
      const status = o.legalStatus ? getAiActDeadlineStatusLabel(o.legalStatus, lang()) : '';
      return h(
        'div',
        { class: `kv-opt${on ? ' on' : ''}` },
        btn,
        h(
          'span',
          { class: 'kv-opt-m' },
          chip,
          o.exclusive || o.value === 'none'
            ? h('span', { class: 'faint kv-tag' }, t('v2.kivo.ein.clearsOthers'))
            : null,
          status ? h('span', { class: 'pill warn' }, status) : null,
        ),
      );
    }),
  );
  const noneLabel =
    optionLabel(
      q.id,
      opts.find((o) => o.value === 'none'),
    ) || wt('euAiAct.noneOfAbove', 'Keine der genannten');
  let note = null;
  if (q.id === 'HR5') {
    const p = hr5Parts(sel);
    const item = (okk, text) =>
      h('li', { class: okk ? 'ok' : '' }, icon(okk ? 'check' : 'dots', 12), text);
    note = h(
      'div',
      { class: 'callout info kv-hr5' },
      icon('info'),
      h(
        'div',
        { class: 'stack-s' },
        h('span', {}, wt('euAiAct.art63ExceptionNote', '')),
        p.yes
          ? h('b', {}, t('v2.kivo.ein.hr5YesSelected'))
          : h(
              'ul',
              { class: 'kv-hr5-l', 'aria-label': t('v2.kivo.ein.hr5ListAria') },
              item(p.ground, t('v2.kivo.ein.hr5Ground')),
              item(p.noSig, t('v2.kivo.ein.hr5NoSignificantRisk')),
              item(p.noProf, t('v2.kivo.ein.hr5NoProfiling')),
              item(p.doc, t('v2.kivo.ein.hr5Documented')),
            ),
      ),
    );
  } else if (multi && opts.some((o) => o.value === 'none'))
    note = h(
      'p',
      { class: 'muted kv-mnote' },
      wt('euAiAct.multiSelectNote', '', { none: noneLabel }),
    );
  // Cross-references to the system info. They point to an answer, they do not give it.
  let profileNote = null;
  if (q.id === 'E1' && sel != null && sel === profileRole(ctx.store))
    profileNote = h(
      'p',
      { class: 'muted kv-mnote', role: 'note' },
      t('v2.kivo.ein.roleFromProfile', { role: roleLabel(sel) }),
    );
  else {
    const offered = opts.map((o) => o.value);
    const purposes = purposesForQuestion(ctx.store.doc.project?.systemProfile, q.id, [...selSet], offered);
    if (purposes.length)
      profileNote = h(
        'div',
        { class: 'muted kv-mnote stack-s', role: 'note' },
        h('p', {}, t('v2.kivo.ein.purposeHint')),
        purposeList(purposes),
      );
  }

  const tail = replayTail(ctx.store).filter((e) => e.questionId !== q.id);
  const revisiting = canCancelRevisit(ctx.store);
  // Without an earlier state to return to, the question is new or a correction was left open.
  const isNew = isQuestionAddedToPath(st.flowchart) && tail.length === replayTail(ctx.store).length;
  const revisitTitle = revisiting ? 'revisitTitle' : isNew ? 'addedTitle' : 'keptTitle';
  const revisit = tail.length || revisiting
    ? h(
        'div',
        { class: 'callout info kv-revisit', role: 'status' },
        icon('history', 14),
        h(
          'div',
          { class: 'stack-s grow' },
          h('b', {}, t(`v2.kivo.ein.${revisitTitle}`)),
          tail.length
            ? h('span', {}, t(`v2.kivo.ein.revisitText.${plural(tail.length)}`, { n: tail.length }))
            : null,
        ),
        revisiting
          ? h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                onclick: () => run(() => actions.cancelRevisit(ctx.store), { focus: true }),
              },
              t('v2.kivo.ein.revisitCancel'),
            )
          : null,
      )
    : null;
  const formerRole = formerRoleOf(ctx.store, q.id);
  const merk = ui.merk[q.id];
  const card = h(
    'section',
    {
      class: 'panel kv-q',
      'aria-labelledby': 'kv-q-title',
    },
    h(
      'div',
      { class: 'kv-q-h' },
      h(
        'span',
        { class: `kv-badge s-${q.section}` },
        icon(SECTION_ICON[q.section] || 'info', 12),
        sectionLabel(q.section, q.sectionLabel),
        q.id.startsWith('HR') ? `, ${wt('euAiAct.annexCheck', 'Anhang-Prüfung')}` : '',
      ),

      h(
        'span',
        { class: 'faint' },
        multi ? t('v2.kivo.common.multiChoice') : t('v2.kivo.common.singleChoice'),
      ),
      h('span', { class: 'grow' }),
      h(
        'button',
        {
          class: `btn s ghost${merk ? ' on' : ''}`,
          type: 'button',
          'aria-pressed': String(Boolean(merk)),
          title: t('v2.kivo.ein.flagTitle'),
          onclick: () => {
            ui.merk[q.id] = !merk;
            ctx.rerender();
          },
        },
        icon('flag', 12),
        merk ? t('v2.kivo.ein.flagged') : t('v2.kivo.ein.flag'),
      ),
    ),
    revisit,
    (st.importedClassificationReview?.reconfirmationQuestionIds || []).includes(q.id) && selSet.size
      ? h('p', { class: 'callout warn kv-reconfirm' }, icon('warn', 14), t('v2.kivo.ein.reconfirm'))
      : null,
    formerRole
      ? h(
          'p',
          { class: 'callout warn kv-reconfirm' },
          icon('warn', 14),
          t('v2.kivo.ein.confirmRole', { role: roleLabel(formerRole) }),
        )
      : null,
    h('h2', { id: 'kv-q-title', tabindex: '-1' }, qTitle(q)),
    q.subtitle ? h('p', { class: 'muted' }, fixSubtitle(q.subtitle)) : null,
    hintBlock(ctx, q),
    profileNote,
    list,
    note,
    h(
      'div',
      { class: 'kv-q-nav' },
      (st.answerPath || []).length
        ? h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => run(() => actions.back(ctx.store), { focus: true }),
            },
            icon('undo', 12),
            wt('euAiAct.previous', 'Zurück'),
          )
        : h('span', {}),
      h('span', { class: 'grow' }),
      h(
        'button',
        {
          class: 'btn pri',
          type: 'button',
          disabled: ok ? null : true,
          'aria-disabled': String(!ok),
          title: ok ? null : t('v2.kivo.ein.selectFirst'),
          onclick: () =>
            run(
              () => {
                const n = actions.next(ctx.store);
                if (n)
                  ctx.toast(t(`v2.kivo.ein.replayed.${plural(n)}`, { n }), { kind: 'success' });
              },
              { focus: true, effect: true },
            ),
        },
        wt('euAiAct.next', 'Weiter'),
        icon('chevron', 12),
      ),
    ),
  );
  return card;
}

function hintBlock(ctx, q) {
  const cited = (q.citedArticles || []).filter(Boolean);
  if (!q.hint && !cited.length) return null;
  const body = h('div', { class: 'disc-b kv-hint' });
  if (q.hint) {
    const d = h('div', {});
    setSafeHtml(d, q.hint);
    normalizeTexts(d);
    ap(body, d);
  }
  if (cited.length)
    ap(
      body,
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'faint' }, t('v2.kivo.ein.citedNorms')),
        cited.map((c) => articleChip(ctx, c)),
      ),
    );
  return h(
    'details',
    { class: 'disc' },
    h(
      'summary',
      {},
      icon('info', 13),
      wt('euAiAct.legalContextDefinitions', 'Rechtlicher Kontext & Definitionen'),
    ),
    body,
  );
}

/** Purposes of the system profile with what their info field says about the law. */
const purposeList = (ids) =>
  h(
    'ul',
    { class: 'kv-mini' },
    ids.map((id) =>
      h('li', {}, h('b', {}, `${t(`systemProfile.purpose.${id}`)}: `), purposeLegalText(id, lang())),
    ),
  );

function doneCard(ctx, st) {
  // One source with rail, phase bar, overview tile, portfolio and reports.
  const open = openFacts(st.answerPath);
  const { project, euAiAct } = ctx.store.doc;
  const purposes = purposesWithoutAnswer(project?.systemProfile, euAiAct?.answers);
  return h(
    'section',
    { class: 'panel pad stack kv-done' },
    // The class and the roles stand once, in the result panel beside this card.
    h(
      'h2',
      { id: 'kv-q-title', tabindex: '-1' },
      open.length
        ? t(`v2.kivo.ein.doneOpenTitle.${plural(open.length)}`, { n: open.length })
        : wt('euAiAct.assessmentComplete', 'Bewertung abgeschlossen.'),
    ),
    open.length
      ? h(
          'div',
          { class: 'callout warn', role: 'note' },
          icon('warn', 14),
          h(
            'div',
            { class: 'stack-s' },
            h('b', {}, t(`v2.kivo.ein.undetermined.${plural(open.length)}`, { n: open.length })),
            h('span', {}, open.map((e) => pathLabel(e.questionId).text).join(', ')),
          ),
        )
      : null,
    purposes.length
      ? h(
          'div',
          { class: 'callout info', role: 'note', 'data-purposes': '' },
          icon('info', 14),
          h('div', { class: 'stack-s' }, h('b', {}, t('v2.kivo.ein.purposeUnanswered')), purposeList(purposes)),
        )
      : null,
    h('p', { class: 'muted' }, t('v2.kivo.ein.doneHint')),
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        { class: 'btn pri', type: 'button', onclick: () => ctx.go('kivo/pflichten') },
        t('v2.kivo.ein.openResultObligations'),
        icon('chevron', 12),
      ),
    ),
  );
}

function effectCard(store, eff) {
  const { after, qid, done, result, correcting, unasked } = eff;
  const before = result || eff.before;
  const add = (a, b) => b.filter((x) => !a.includes(x));
  const oblAdd = add(before.obl, after.obl),
    oblDel = add(after.obl, before.obl);
  const notesAdd = add(before.notes, after.notes),
    rolesAdd = add(before.roles, after.roles),
    rolesDel = add(after.roles, before.roles);
  const clsChanged = before.cls !== after.cls;
  const items = [];
  if (clsChanged && after.cls)
    items.push(
      h(
        'li',
        {},
        // A role result or an exclusion is not a risk class: it is named as a result.
        t(
          `v2.kivo.effect.${done ? 'final' : 'interim'}${isRiskClass(after.cls) ? 'Class' : 'Result'}`,
        ),
        before.cls && (result || !done) ? `${riskMeta(before.cls).label} → ` : '',
        h('b', {}, riskMeta(after.cls).label),
      ),
    );
  if (!before.high && after.high)
    items.push(
      h('li', {}, h('b', {}, t('v2.kivo.common.highRisk')), t('v2.kivo.effect.highRiskFound')),
    );
  rolesAdd.forEach((r) =>
    items.push(h('li', {}, t('v2.kivo.effect.roleAdded'), h('b', {}, roleLabel(r)))),
  );
  rolesDel.forEach((r) => items.push(h('li', {}, t('v2.kivo.effect.roleRemoved'), roleLabel(r))));
  oblAdd.forEach((o) =>
    items.push(h('li', {}, t('v2.kivo.effect.groupAdded'), h('b', {}, titleOf(o)))),
  );
  oblDel.forEach((o) => items.push(h('li', {}, t('v2.kivo.effect.groupRemoved'), titleOf(o))));
  notesAdd.forEach((n) => items.push(h('li', {}, t('v2.kivo.effect.note'), noteText(n).text)));
  const noChange = done ? 'noChangeDone' : correcting ? 'noChangeOpen' : 'noChange';
  const measures = done && oblDel.length ? activeMeasuresOf(store, oblDel).length : 0;
  return h(
    'div',
    { class: 'callout neutral kv-effect', role: 'status', 'aria-live': 'polite' },
    icon('bolt'),
    h(
      'div',
      { class: 'stack-s' },
      h(
        'b',
        {},
        getQuestion(qid)
          ? t('v2.kivo.effect.titleQuestion', { title: qTitle(getQuestion(qid)) })
          : t('v2.kivo.effect.titleId', { id: qid }),
      ),
      items.length ? h('ul', {}, items) : h('span', {}, t(`v2.kivo.effect.${noChange}`)),
      measures ? h('span', {}, t(`v2.kivo.effect.measures.${plural(measures)}`, { n: measures })) : null,
      unasked ? h('span', {}, t(`v2.kivo.effect.unasked.${plural(unasked)}`, { n: unasked })) : null,
    ),
  );
}
import { OBLIGATIONS_CATALOG } from '../../../data/eu-ai-act/obligations.js';
const titleOf = (id) => OBLIGATIONS_CATALOG[id]?.title || id;

function openSections(st) {
  return sectionProgress(st)
    .filter((s) => !s.completed && s.answered < s.estimated)
    .map((s) => sectionLabel(s.section, s.label));
}

function livePanel(ctx, st, comp, run) {
  const prev = previewClass(st);
  const active = st.completed ? st.aiActRiskClass || st.classification : prev;
  const model = String(active || '').startsWith('gpaiModel');
  const obls = (st.obligations || []).map((o) => (typeof o === 'string' ? o : o.id));
  const facts = [
    [st.highRisk, t('v2.kivo.common.highRisk')],
    [st.prohibited, t('v2.kivo.live.prohibitedPractice')],
    // The result of a model already names both.
    [st.isGPAI && !model, t('v2.kivo.common.gpai')],
    [st.gpaiSystemicRisk && !model, t('v2.kivo.live.systemicRisk')],
    [
      (st.transparencyFunctions || []).length,
      t('v2.kivo.live.art50Functions', { n: (st.transparencyFunctions || []).length }),
    ],
    [
      (st.exclusions || []).length,
      t('v2.kivo.live.art2Exclusions', { n: (st.exclusions || []).length }),
    ],
  ].filter(([v]) => v);
  return h(
    'aside',
    { class: 'kv-live', 'aria-label': t('v2.kivo.live.aria') },
    h(
      'section',
      { class: 'panel', 'aria-live': 'polite' },
      h(
        'div',
        { class: 'panel-h' },
        h('h3', {}, st.completed ? t('v2.kivo.common.result') : t('v2.kivo.live.provisional')),
        // Finished: the heading "Ergebnis" is the status; the closing card says it in words once.
        st.completed
          ? null
          : h('span', { class: 'pill neutral' }, answersText((st.answerPath || []).length)),
      ),
      h(
        'div',
        { class: 'panel-b stack' },
        active
          ? classBadge(active, { size: 'l', preview: !st.completed })
          : h('p', { class: 'muted' }, t('v2.kivo.live.emptyHint')),
        !st.completed && active
          ? h(
              'p',
              { class: 'kv-open' },
              t('v2.kivo.live.stillOpen', {
                sections: openSections(st).join(', ') || t('v2.kivo.common.result'),
              }),
            )
          : null,
        h(
          'details',
          { class: 'disc' },
          h('summary', {}, t('v2.kivo.live.precedence')),
          h(
            'ol',
            { class: 'disc-b kv-prec' },
            [...PRECEDENCE, 'classified'].map((k) =>
              h(
                'li',
                { class: k === active ? 'on' : '' },
                h('span', { class: `kv-dotc tone-${riskMeta(k).tone}` }),
                riskMeta(k).label,
                h(
                  'span',
                  { class: 'faint' },
                  ', ',
                  riskMeta(k)
                    .ref.split(' / ')
                    .flatMap((p, i) => [i ? ' / ' : null, h('span', { class: 'nw' }, p)]),
                ),
                k === 'classified'
                  ? h('span', { class: 'faint' }, t('v2.kivo.live.withoutClass'))
                  : null,
              ),
            ),
          ),
        ),
        h(
          'div',
          { class: 'stack-s' },
          h('div', { class: 'eyebrow' }, t('v2.kivo.live.rolesCumulative')),
          rolesRow(st),
        ),
        facts.length
          ? h(
              'div',
              { class: 'row' },
              facts.map(([, l]) => h('span', { class: 'pill info' }, l)),
            )
          : null,
        obls.length
          ? h(
              'div',
              { class: 'stack-s' },
              h('div', { class: 'eyebrow' }, t('v2.kivo.live.groupsSoFar', { n: obls.length })),
              h(
                'ul',
                { class: 'kv-mini' },
                obls.map((o) => h('li', {}, titleOf(o))),
              ),
            )
          : null,
        notesList(st),
        basisList(st),
      ),
    ),
    // Without answers there is no path yet: the hint above says what happens next.
    !(st.answerPath || []).length
      ? null
      : h(
          'section',
          { class: 'panel' },
          h(
            'div',
            { class: 'panel-h' },
            h('h3', {}, t('v2.kivo.live.pathSoFar')),
            h('span', { class: 'faint' }, t('v2.kivo.live.pathHint')),
          ),
          h(
            'div',
            { class: 'panel-b' },
            decisionPath(st, {
              compact: true,
              onJump: (qid) => run(() => actions.revisit(ctx.store, { qid }), { focus: true }),
            }),
          ),
        ),
  );
}

// ── Question tree overview: all questions and options with visibility rules ────────────────────
function catalogue(ctx, st, q, comp) {
  // Only the operative legal layer counts: options of the other layer are never offered, and a pill
  // "nur im Recht ohne Änderungsverordnung" would contradict "Änderungsverordnung in Kraft".
  const layer = comp?.legalStatus?.operativeLayer || null;
  const answered = new Set((st.answerPath || []).map((e) => e.questionId));
  const ids = Object.keys(QUESTIONS);
  const bySec = SECTIONS.slice(0, 5).map((s) => ({
    s,
    qs: ids.filter((id) => QUESTIONS[id].section === s),
  }));
  // Options the question tree never offers (import-only answers) are not part of the reference.
  const offered = (qq) =>
    qq.options.filter(
      (o) =>
        !o.hidden &&
        !(
          layer &&
          Array.isArray(o.visibleForLegalLayers) &&
          o.visibleForLegalLayers.length &&
          !o.visibleForLegalLayers.includes(layer)
        ),
    );
  const flag = (o) =>
    [
      o.requiresHighRisk ? t('v2.kivo.cat.highRiskOnly') : null,
      Array.isArray(o.visibleFor) && o.visibleFor.length
        ? t('v2.kivo.cat.roleOnly', { roles: o.visibleFor.map(roleLabel).join(', ') })
        : null,
      !layer && Array.isArray(o.visibleForLegalLayers) && o.visibleForLegalLayers.length
        ? o.visibleForLegalLayers
            .map((l) =>
              l === 'current-law'
                ? t('v2.kivo.cat.layerOnlyCurrentLaw')
                : l === 'in-force'
                  ? t('v2.kivo.cat.layerOnlyInForce')
                  : null,
            )
            .filter(Boolean)
            .join(', ') || null
        : null,
      o.art50Role === 'deployer' ? t('v2.kivo.cat.hiddenPersonalUse') : null,
      o.exclusive || o.value === 'none' ? t('v2.kivo.ein.clearsOthers') : null,
    ].filter(Boolean);
  return h(
    'details',
    { class: 'disc kv-cat' },
    h('summary', {}, icon('list', 13), t('v2.kivo.cat.summary', { n: ids.length })),
    h(
      'div',
      { class: 'disc-b stack' },
      h('p', { class: 'muted' }, t('v2.kivo.cat.intro')),
      bySec.map(({ s, qs }) =>
        h(
          'div',
          { class: 'stack-s' },
          h(
            'h4',
            {},
            sectionLabel(s),
            h(
              'span',
              { class: 'faint' },
              t(`v2.kivo.cat.questionCount.${plural(qs.length)}`, { n: qs.length }),
            ),
          ),
          qs.map((id) => {
            const qq = getQuestion(id);
            const state =
              q?.id === id
                ? [t('v2.kivo.cat.stateCurrent'), 'accent']
                : answered.has(id)
                  ? [t('v2.kivo.cat.stateAnswered'), 'ok']
                  : st.completed
                    ? [t('v2.kivo.cat.stateNotOnPath'), 'neutral']
                    : [t('v2.kivo.cat.stateNotReached'), 'neutral'];
            return h(
              'details',
              { class: 'kv-cat-q' },
              // Title on its own line, state and option count below it: the title keeps the full width.
              h(
                'summary',
                {},
                h(
                  'span',
                  { class: 'kv-cat-st' },
                  h('span', { class: 'kv-cat-tt' }, qTitle(qq)),
                  h(
                    'span',
                    { class: 'kv-cat-meta' },
                    h('span', { class: `pill ${state[1]}` }, state[0]),
                    h(
                      'span',
                      { class: 'faint' },
                      t('v2.kivo.cat.optionCount', {
                        type:
                          qq.type === 'multi'
                            ? t('v2.kivo.common.multiChoice')
                            : t('v2.kivo.common.singleChoice'),
                        n: offered(qq).length,
                      }),
                    ),
                  ),
                ),
              ),
              h(
                'div',
                { class: 'kv-cat-b' },
                qq.subtitle ? h('p', { class: 'muted' }, fixSubtitle(qq.subtitle)) : null,
                qq.hint ? hintBlock(ctx, qq) : null,
                h(
                  'ul',
                  { class: 'kv-cat-o' },
                  offered(qq).map((o) =>
                    h(
                      'li',
                      {},
                      h(
                        'span',
                        { class: 'grow' },
                        h('b', {}, optionLabel(id, o)),
                        o.description ? h('span', { class: 'muted' }, `: ${o.description}`) : null,
                      ),
                      o.articleRef || flag(o).length
                        ? h(
                            'span',
                            { class: 'kv-cat-tags' },
                            articleChip(ctx, o.articleRef),
                            flag(o).map((f) => h('span', { class: 'pill neutral' }, f)),
                          )
                        : null,
                    ),
                  ),
                ),
              ),
            );
          }),
        ),
      ),
    ),
  );
}
