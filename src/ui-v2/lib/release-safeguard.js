// Backup reminder of the app (core/persistence/storage-safeguard.js) inside the interface. The
// app's runtime decides when a reminder is due, keeps its state and runs the full backup; the shell
// only presents it, as a non-modal card at the bottom right (never in the header bar), and reports
// its own confirmed saves as the working revision.
import { css } from './css.js';
import { h, icon } from './dom.js';
import { store } from './store.js';
import { toast } from '../shell/services.js';
import { nothingEntered } from '../views/portfolio-status.js';

let card = null;
function hide() {
  if (!card) return;
  card.remove();
  card = null;
  css(document.body, {});
}

function show({ title, text, actionLabel, laterLabel, run, later }) {
  hide();
  const status = h('p', { class: 'muted' }, text);
  const runBtn = h(
    'button',
    {
      class: 'btn s pri',
      type: 'button',
      'data-storage-action': 'reminder-full-backup',
      onclick: async () => {
        runBtn.disabled = true;
        const r = await run();
        runBtn.disabled = false;
        if (r?.ok) {
          toast(r.message, { kind: 'success', ms: 7000 });
          hide();
        } else status.textContent = r?.message || text;
      },
    },
    icon('download', 13),
    actionLabel,
  );
  card = h(
    'section',
    {
      class: 'remind-card',
      role: 'region',
      'aria-label': title,
      onkeydown: (e) => {
        if (e.key === 'Escape') {
          e.stopPropagation();
          later();
        }
      },
    },
    h('div', { class: 'row-nw' }, icon('warn', 15), h('b', {}, title)),
    status,
    h(
      'div',
      { class: 'row' },
      runBtn,
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          'data-storage-action': 'reminder-later',
          onclick: () => later(),
        },
        laterLabel,
      ),
    ),
  );
  document.body.append(card);
  // Short messages appear above the card, so its buttons stay usable.
  css(document.body, { '--remind-space': `${card.offsetHeight + 12}px` });
}

export async function installReleaseSafeguard() {
  // The storage safeguard modules are only ever loaded dynamically.
  const runtime = await import('../../core/persistence/storage-safeguard.js');
  runtime.registerWorkingRevisionSource(() => store.revision);
  runtime.registerBackupReminderPresenter({
    show,
    hide,
    visible: () => Boolean(card?.isConnected),
    nothingEntered: () => nothingEntered(store.assessments()),
  });
}
