// Review after changes: report a change, work through the affected points, dates and history.
import { h, clear, icon } from '../../lib/dom.js';
import { afterPress } from '../../lib/focus.js';
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import { facts, oversight } from '../../lib/oversight.js';
import { reviewRunning } from '../../../oversight/review.js';
import { hasAnswers } from '../../../oversight/review-rules.js';
import { releaseStatus } from '../../../oversight/release.js';
import { reviewDue } from '../../../oversight/review-rules.js';
import { preserve } from '../risiko/ui.js';
import { changeDraft, newForm } from './drafts.js';
import { changeForm } from './form.js';
import { returnTo, runningReview } from './running.js';
import { datesPanel, historyPanel } from './history.js';

export { hasUnsavedReviewInput } from './drafts.js';

const session = () => store.ui('ueberpruefung', () => ({ last: '', completed: '' }));

const RESULT = {
  none: 'none',
  refused: 'none',
  changed: 'changed',
  due: 'due',
  released: 'valid',
  conditional: 'valid',
};
/** What a completed review means for the release. */
function resultNote(ui, ctx) {
  const block = oversight();
  if (!block.review?.completedAt) return null;
  const result = RESULT[releaseStatus(block, facts())];
  // Nothing to do: said once, right after the completion.
  if (result === 'valid' && ui.completed !== block.review.id) return null;
  return h(
    'div',
    { class: 'callout ok ue-callout', 'data-ue-result': '', tabindex: '-1' },
    icon('check', 15),
    h('span', { class: 'grow' }, t(`v2.ueberpruefung.done.${result}`)),
    h(
      'button',
      { class: 'btn s', type: 'button', onclick: () => ctx.go('freigabe?tab=release') },
      t('v2.ueberpruefung.done.action'),
    ),
  );
}

function emptyState(ctx) {
  return h(
    'section',
    { class: 'panel empty' },
    h('h3', {}, t('v2.ueberpruefung.empty.title')),
    h('p', { class: 'ue-empty' }, t('v2.ueberpruefung.empty.text')),
    h(
      'button',
      { class: 'btn', type: 'button', onclick: () => ctx.go('risiko/bedrohungen') },
      t('v2.ueberpruefung.empty.action'),
    ),
  );
}

export function render(el, ctx) {
  const ui = session();
  const draft = changeDraft();
  const root = h('div', { class: 'page ue' });
  el.append(root);
  const focus = (selector) => {
    const target = root.querySelector(selector);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'nearest' });
  };
  const furtherChange = () => {
    const done = (form = newForm()) => {
      draft.more = !!form.kind;
      draft.form = form;
      draw();
      focus(draft.more ? '[data-fk="ue-start"]' : '#ue-run-h');
    };
    return h(
      'section',
      { class: 'subtle stack-l', 'data-ue-more': '', 'aria-labelledby': 'ue-more-h' },
      h(
        'div',
        { class: 'spread ue-head' },
        h(
          'div',
          { class: 'stack-s' },
          h('h3', { id: 'ue-more-h' }, t('v2.ueberpruefung.more.title')),
          h('p', { class: 'muted' }, t('v2.ueberpruefung.more.text')),
        ),
        h(
          'button',
          { class: 'btn', type: 'button', 'data-fk': 'ue-more-cancel', onclick: () => done() },
          t('v2.shell.common.cancel'),
        ),
      ),
      changeForm(root, draft.form, ctx, draw, done, { further: true }),
    );
  };
  const build = () => {
    const block = oversight();
    const running = reviewRunning(block);
    const head = h(
      'div',
      { class: 'page-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('div', { class: 'eyebrow' }, t('v2.shell.nav.group.management')),
        h('h1', {}, t('v2.ueberpruefung.title')),
        h('p', {}, t('v2.ueberpruefung.intro')),
      ),
    );
    if (!running && !block.review && !hasAnswers(facts())) return [head, emptyState(ctx)];
    // The date of the release has come: a review without a change is the likely one.
    if (!running && !draft.form.asked && !draft.form.kind && reviewDue(block, facts()))
      draft.form.kind = 'regular';
    return [
      head,
      running
        ? runningReview(
            block.review,
            ui,
            ctx,
            (id) => {
              ui.completed = id;
              draw();
              focus('[data-ue-result]');
            },
            {
              more: draft.more ? furtherChange() : null,
              report: () => {
                draft.more = true;
                draft.form = newForm();
                draw();
                focus('[data-ue-more] input');
              },
            },
          )
        : [
            resultNote(ui, ctx),
            changeForm(root, draft.form, ctx, draw, (form) => {
              draft.form = form;
              draw();
              focus(reviewRunning(oversight()) ? '#ue-run-h' : '[data-fk="ue-start"]');
            }),
          ],
      datesPanel(ctx),
      historyPanel(),
    ];
  };
  const draw = () => {
    // The draft belongs to the assessment the view was opened for; nothing reaches another one.
    if (changeDraft() !== draft) return;
    preserve(root, [], () => {
      const open = new Set(
        [...root.querySelectorAll('details[open]')].map((d) => d.querySelector('summary').textContent),
      );
      clear(root).append(...build().flat(Infinity).filter(Boolean));
      for (const d of root.querySelectorAll('details'))
        if (open.has(d.querySelector('summary').textContent)) d.open = true;
    });
  };
  const off = store.subscribe((e) => {
    if (!root.isConnected) off();
    else if (e.type === 'doc') afterPress(draw);
  });
  draw();
  returnTo(root, ui);
}
