// Dates set by the release, by decisions and by evidence, and the completed reviews.
import { h, fmtDate } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { facts, oversight } from '../../lib/oversight.js';
import { isExcluded } from '../../../oversight/state.js';
import { pill } from '../risiko/ui.js';
import * as M from '../risiko/model.js';
import { dates, measureOf, reasonName, threatName } from './context.js';
import { SECTIONS, itemName } from './rows.js';
import { changeDetails, changeName } from './running.js';

/** A calendar day in the format of the interface, the same day in every time zone. */
const fmtDay = (day) => fmtDate(`${day}T12:00:00`);

/** What a date is about, and the place where it is renewed. */
function dateEntry({ type, ref }) {
  if (type === 'release')
    return {
      text: t('v2.ueberpruefung.dates.release'),
      action: t('v2.ueberpruefung.dates.openRelease'),
      route: 'freigabe?tab=release',
    };
  if (type === 'decision')
    return {
      text: t('v2.ueberpruefung.dates.decision', { threat: threatName(ref) }),
      action: t('v2.ueberpruefung.dates.openDecision'),
      route: `freigabe?t=${encodeURIComponent(ref)}`,
    };
  return {
    text: t('v2.ueberpruefung.dates.evidence', { measure: M.titleOf(measureOf(ref).source) }),
    action: t('v2.ueberpruefung.dates.openEvidence'),
    route: `massnahmen?m=${encodeURIComponent(ref)}`,
  };
}

export function datesPanel(ctx) {
  const rows = dates();
  const { today } = facts();
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'ue-dates-h' },
    h('h2', { id: 'ue-dates-h' }, t('v2.ueberpruefung.dates.title')),
    rows.length
      ? h(
          'ul',
          { class: 'ue-items ue-dates' },
          rows.map((x) => {
            const { text, action, route } = dateEntry(x);
            return h(
              'li',
              { class: 'ue-item' },
              h(
                'div',
                { class: 'ue-date' },
                h('time', { datetime: x.date, class: 'num' }, fmtDay(x.date)),
                h('span', {}, text),
              ),
              h(
                'div',
                { class: 'ue-side row' },
                x.due
                  ? pill('warn', t(`v2.ueberpruefung.dates.${x.date === today ? 'dueToday' : 'due'}`))
                  : null,
                h(
                  'button',
                  {
                    class: 'btn s',
                    type: 'button',
                    'aria-label': `${action}: ${text}`,
                    onclick: () => ctx.go(route),
                  },
                  action,
                ),
              ),
            );
          }),
        )
      : h('p', { class: 'muted' }, t('v2.ueberpruefung.dates.none')),
  );
}

const endOf = (review) => review.completedAt || review.discardedAt || review.startedAt;
const itemMark = (review, item, out) =>
  out ? 'out' : item.done || !review.discardedAt ? 'checked' : 'unchecked';

function historyEntry(review) {
  const items = SECTIONS.flatMap((type) => review.items.filter((item) => item.type === type));
  return h(
    'details',
    { class: 'disc' },
    h(
      'summary',
      {},
      h('span', { class: 'num ue-when' }, fmtDate(endOf(review))),
      h('span', { class: 'grow' }, changeName(review)),
      review.discardedAt ? pill('neutral', t('v2.ueberpruefung.history.discarded')) : null,
    ),
    h(
      'div',
      { class: 'disc-b stack' },
      h(
        'p',
        { class: 'muted' },
        t(`v2.ueberpruefung.history.${review.discardedAt ? 'discardedPeriod' : 'period'}`, {
          start: fmtDate(review.startedAt),
          end: fmtDate(endOf(review)),
        }),
      ),
      review.note ? h('p', { class: 'ue-note' }, review.note) : null,
      review.discardReason
        ? h(
            'p',
            { class: 'ue-note' },
            t('v2.ueberpruefung.run.excludedReason', { reason: review.discardReason }),
          )
        : null,
      (review.further || []).map(changeDetails),
      items.length
        ? h(
            'ul',
            { class: 'ue-items' },
            items.map((item) => {
              const out = isExcluded(review, item);
              return h(
                'li',
                { class: 'ue-item' },
                h(
                  'div',
                  { class: 'stack-s ue-main' },
                  h('b', {}, itemName(item)),
                  h(
                    'p',
                    { class: 'muted' },
                    out
                      ? t('v2.ueberpruefung.run.excludedReason', { reason: item.params.excluded })
                      : reasonName(review, item),
                  ),
                ),
                pill('neutral', t(`v2.ueberpruefung.history.${itemMark(review, item, out)}`)),
              );
            }),
          )
        : null,
    ),
  );
}

export function historyPanel() {
  const { review, reviewHistory } = oversight();
  const done = [...reviewHistory, ...(review?.completedAt ? [review] : [])].reverse();
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'ue-history-h' },
    h('h2', { id: 'ue-history-h' }, t('v2.ueberpruefung.history.title')),
    done.length
      ? done.map(historyEntry)
      : h('p', { class: 'muted' }, t('v2.ueberpruefung.history.none')),
  );
}
