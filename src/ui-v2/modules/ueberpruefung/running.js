// The running review: progress, points with the way to their place, points taken out, completion.
import { h, fmtDate } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { nowContext, writeOversight } from '../../lib/oversight.js';
import { lang } from '../../lib/lang.js';
import { dialog, toast } from '../../shell/services.js';
import { completeReview, discardReview, reviewProgress, setReviewItem } from '../../../oversight/review.js';
import { includeItem, itemKey, profileHolds } from '../../../oversight/review-rules.js';
import { isExcluded } from '../../../oversight/state.js';
import * as M from '../risiko/model.js';
import { markRequired } from '../risiko/ui.js';
import { addToProfile, optionName } from './context.js';
import { changeDraft } from './drafts.js';
import { SECTIONS, group, itemName, itemRoute, row } from './rows.js';

/** The changes a review is about: the one it was started with and those reported since. */
const changesOf = (review) => [review, ...(review.further || [])];
/** "New user group: minors" */
function nameOf(review, { kind: id, option: value }) {
  const kind = t(`v2.ueberpruefung.kind.${id}`);
  const incident =
    id === 'incident' &&
    review.items.find((item) => item.reason === 'incident' && item.ref === value);
  const option = incident ? itemName(incident) : id === 'catalogue' ? '' : optionName(id, value);
  return option ? `${kind}: ${option}` : kind;
}
/** All changes of a review in one line. */
export const changeName = (review) =>
  new Intl.ListFormat(lang() === 'en' ? 'en-US' : 'de-DE').format(
    changesOf(review).map((change) => nameOf(review, change)),
  );
/** When a change happened and was reported, and its note. */
export const changeDetails = ({ changedAt, startedAt, note }) => [
  h(
    'p',
    { class: 'muted' },
    changedAt
      ? t('v2.ueberpruefung.run.changed', {
          changed: fmtDate(`${changedAt}T12:00:00`),
          date: fmtDate(startedAt),
        })
      : t('v2.ueberpruefung.run.reported', { date: fmtDate(startedAt) }),
  ),
  note ? h('p', { class: 'ue-note' }, note) : null,
];

function profileHint({ kind, option: value }) {
  if (profileHolds(kind, value, M.systemProfile())) return null;
  const option = optionName(kind, value);
  return h(
    'div',
    { class: 'callout neutral ue-callout' },
    h('span', { class: 'grow' }, t('v2.ueberpruefung.profile.missing', { option })),
    h(
      'button',
      {
        class: 'btn s',
        type: 'button',
        onclick: () => {
          const undo = addToProfile(kind, value);
          toast(t('v2.ueberpruefung.profile.added'), { saved: true, undo, kind: 'success' });
        },
      },
      t('v2.ueberpruefung.profile.addNow'),
    ),
  );
}

function runningRow(review, item, index, ui, ctx) {
  const name = itemName(item);
  const route = itemRoute(item);
  const key = itemKey(item);
  return row(review, item, {
    attrs: { class: `ue-item${item.done ? ' done' : ''}`, 'data-ue-item': key },
    side: h(
      'div',
      { class: 'row ue-do' },
      route
        ? h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              'data-fk': `ue-go:${key}`,
              'aria-label': t('v2.ueberpruefung.run.openItem', { name }),
              onclick: () => {
                ui.last = key;
                ctx.go(route);
              },
            },
            t('v2.ueberpruefung.run.open'),
          )
        : null,
      h(
        'label',
        { class: 'check' },
        h('input', {
          type: 'checkbox',
          checked: item.done,
          'data-fk': `ue-done:${key}`,
          'aria-label': t('v2.ueberpruefung.run.checkedItem', { name }),
          onchange: (e) => {
            const done = e.target.checked;
            writeOversight((block) => setReviewItem(block, index, done, nowContext()));
          },
        }),
        h('span', {}, t('v2.ueberpruefung.run.checked')),
      ),
    ),
  });
}

function excludedRows(review, entries) {
  if (!entries.length) return null;
  return h(
    'details',
    { class: 'disc' },
    h('summary', {}, t('v2.ueberpruefung.section.excluded')),
    h(
      'ul',
      { class: 'disc-b ue-items' },
      entries.map(({ item, index }) => {
        const name = itemName(item);
        return h(
          'li',
          { class: 'ue-item' },
          h(
            'div',
            { class: 'stack-s ue-main' },
            h('b', {}, name),
            h(
              'p',
              { class: 'muted' },
              t('v2.ueberpruefung.run.excludedReason', { reason: item.params.excluded }),
            ),
          ),
          h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              'aria-label': t('v2.ueberpruefung.run.includeItem', { name }),
              onclick: () => writeOversight((block) => includeItem(block, index, nowContext())),
            },
            t('v2.ueberpruefung.run.include'),
          ),
        );
      }),
    ),
  );
}

/** Puts the focus on the point the user opened last, when they come back to the list. */
export function returnTo(root, ui) {
  const key = ui.last;
  ui.last = '';
  if (!key) return;
  requestAnimationFrame(() => {
    const el = root.querySelector(`[data-ue-item="${CSS.escape(key)}"]`);
    if (!el) return;
    el.scrollIntoView({ block: 'center' });
    el.querySelector('input[type="checkbox"]')?.focus({ preventScroll: true });
  });
}

function discardDialog() {
  // Another assessment can open while the dialog waits; its review is not the one meant here.
  const draft = changeDraft();
  let reason = '';
  const field = h('textarea', {
    class: 'input',
    id: 'ue-discard',
    rows: 2,
    maxlength: 2000,
    'aria-required': 'true',
    oninput: (e) => {
      reason = e.target.value;
    },
  });
  dialog({
    title: t('v2.ueberpruefung.discard.title'),
    body: h(
      'div',
      { class: 'stack' },
      h('p', {}, t('v2.ueberpruefung.discard.text')),
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'req', for: 'ue-discard' }, t('v2.ueberpruefung.discard.reason')),
        field,
      ),
    ),
    initialFocus: () => field,
    actions: [
      { label: t('v2.shell.common.cancel') },
      {
        label: t('v2.ueberpruefung.discard.confirm'),
        danger: true,
        close: false,
        run: ({ close }) => {
          if (!reason.trim()) {
            markRequired(field, t('v2.ueberpruefung.discard.required'));
            field.focus();
            return;
          }
          close();
          if (changeDraft() !== draft) return;
          const undo = writeOversight((block) => discardReview(block, reason, nowContext()));
          if (undo)
            toast(t('v2.ueberpruefung.toast.discarded'), { saved: true, undo, kind: 'success' });
        },
      },
    ],
  });
}

/** `more`: the form of a further change, null while none is reported; `report()` opens it. */
export function runningReview(review, ui, ctx, completed, { more, report }) {
  const entries = review.items.map((item, index) => ({ item, index }));
  const out = entries.filter(({ item }) => isExcluded(review, item));
  const asked = entries.filter((x) => !out.includes(x));
  const { total, done, open } = reviewProgress(review);
  const progress = total
    ? t('v2.ueberpruefung.run.progress', { done, total })
    : t('v2.ueberpruefung.run.none');
  return h(
    'section',
    { class: 'panel pad stack-l', 'aria-labelledby': 'ue-run-h' },
    h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'spread ue-head' },
        h(
          'div',
          { class: 'stack-s' },
          h('h2', { id: 'ue-run-h', tabindex: '-1' }, nameOf(review, review)),
          changeDetails(review),
          (review.further || []).map((change) =>
            h('div', { class: 'stack-s ue-further' }, h('h3', {}, nameOf(review, change)), changeDetails(change)),
          ),
        ),
        h(
          'button',
          {
            class: 'btn pri',
            type: 'button',
            disabled: open > 0,
            'data-fk': 'ue-complete',
            onclick: () => {
              const undo = writeOversight((block) => completeReview(block, nowContext()));
              if (!undo) return;
              toast(t('v2.ueberpruefung.toast.completed'), { saved: true, undo, kind: 'success' });
              completed(review.id);
            },
          },
          t('v2.ueberpruefung.run.complete'),
        ),
      ),
      h(
        'div',
        { class: 'stack-s' },
        h(
          'div',
          {
            class: 'bar',
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': String(total),
            'aria-valuenow': String(done),
            'aria-valuetext': progress,
            'aria-label': t('v2.ueberpruefung.title'),
          },
          h('i', { css: { width: `${total ? (100 * done) / total : 100}%` } }),
        ),
        h('b', { class: 'num' }, progress),
      ),
      h('p', { class: 'muted' }, t(`v2.ueberpruefung.run.${open ? 'text' : 'ready'}`)),
      changesOf(review).map(profileHint),
      h(
        'div',
        { class: 'row' },
        more
          ? null
          : h(
              'button',
              { class: 'btn', type: 'button', 'data-fk': 'ue-more', onclick: report },
              t('v2.ueberpruefung.run.more'),
            ),
        h(
          'button',
          { class: 'btn ghost', type: 'button', 'data-fk': 'ue-discard-open', onclick: discardDialog },
          t('v2.ueberpruefung.run.discard'),
        ),
      ),
    ),
    more,
    SECTIONS.map((type) =>
      group(
        type,
        review.kind,
        asked
          .filter(({ item }) => item.type === type)
          .map(({ item, index }) => runningRow(review, item, index, ui, ctx)),
      ),
    ),
    excludedRows(review, out),
  );
}
