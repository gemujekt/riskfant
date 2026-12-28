// UI services handed to every view via ctx: toast, dialog, popover, confirm, navigation.
import { h, icon, append } from '../lib/dom.js';
import { css } from '../lib/css.js';
// Lightweight import: services.js also loads before the shell (lib/release-*.js); lib/rkf.js registers the texts.
import { t } from '../../core/i18n.js';

let toastHost;
const recentToasts = new Map(); // text -> {t, el}; identical messages within 1 s appear once
const toastShownAt = new WeakMap(); // toast element -> time it appeared
/**
 * Remove the toasts that have been showing for at least `minAgeMs`. The shell calls it on a
 * view change, so a confirmation never stays over the next view; a toast raised by the navigating
 * action itself (younger than the limit) stays.
 */
export function dismissToasts(minAgeMs = 0) {
  if (!toastHost) return;
  const now = Date.now();
  for (const el of [...toastHost.children])
    if (now - (toastShownAt.get(el) ?? 0) >= minAgeMs) el.remove();
}
/** An undo belongs to the assessment it was offered in: it goes when another one opens. */
export function dismissUndo() {
  for (const el of [...(toastHost?.children || [])]) if (el.dataset.undo != null) el.remove();
}
document.addEventListener('keydown', (e) => {
  // Esc closes the newest toast, but only when no dialog or popover is open (they have priority).
  if (
    e.key !== 'Escape' ||
    document.querySelector('dialog[open], .pop') ||
    !toastHost?.lastElementChild
  )
    return;
  toastHost.lastElementChild.remove();
});
// The shell provides the confirmation of the store; services.js also loads without one.
let confirmSaved = async () => true;
export function setSaveConfirmation(fn) {
  confirmSaved = fn;
}
/**
 * A message that claims a stored change ("created", "restored", "imported") is passed with
 * `saved: true`: it appears once the change is stored and not at all when that fails; the storage
 * warning then says so. tests/test-saved-messages.mjs finds messages that leave it out.
 */
export function toast(message, { saved = false, ...options } = {}) {
  if (!saved) return showToast(message, options);
  void Promise.resolve(confirmSaved()).then((ok) => {
    if (ok) showToast(message, options);
  });
  return null;
}
function showToast(message, { kind = 'info', undo, ms } = {}) {
  const key = typeof message === 'string' ? message : message?.textContent || '';
  const now = Date.now();
  const prev = recentToasts.get(key);
  if (key && prev && now - prev.t < 1000 && prev.el.isConnected) return prev.el;
  if (!toastHost) {
    toastHost = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(toastHost);
  }
  const el = h(
    'div',
    {
      class: `toast ${kind}`,
      role: kind === 'error' || kind === 'warning' ? 'alert' : 'status',
    },
    h('span', { class: 'grow' }, message),
    undo
      ? h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            onclick: () => {
              el.remove();
              // An undo that has to be stored first reports { ok }; its failure has a message already.
              void Promise.resolve(undo()).then((undone) => {
                if (undone === false) toast(t('v2.shell.toast.undoneKept'), { kind: 'warning' });
                else if (undone?.ok !== false) toast(t('v2.shell.toast.undone'));
              });
            },
          },
          t('v2.shell.toast.undo'),
        )
      : null,
    h(
      'button',
      {
        class: 'btn s ghost',
        type: 'button',
        'aria-label': t('v2.shell.common.close'),
        onclick: () => el.remove(),
      },
      icon('x', 12),
    ),
  );
  if (undo) el.dataset.undo = '';
  // Inside an open modal dialog the page is inert: the toast host moves into the topmost dialog so its buttons stay usable.
  const topDialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  (topDialog || document.body).append(toastHost);
  // One toast at a time: the newest message replaces the one showing, so stacked toasts never
  // cover the matrix and input fields.
  toastHost.replaceChildren(el);
  toastShownAt.set(el, now);
  if (key) recentToasts.set(key, { t: now, el });
  setTimeout(() => el.remove(), ms ?? (undo ? 6000 : 4000));
  return el;
}

// Control that opened the last popover; a menu entry removes its popover before it opens a dialog.
let lastPopAnchor = null;
const focusable = (el) =>
  el && el.isConnected && el !== document.body && el.getClientRects().length > 0 && !el.disabled;
function focusOrigin() {
  const a = document.activeElement;
  if (focusable(a) && !a.closest('.pop')) return a;
  if (lastPopAnchor && Date.now() - lastPopAnchor.at < 1500) return lastPopAnchor.el;
  return focusable(a) ? a : null;
}
function restoreFocus(opener) {
  // Only when nothing else took the focus meanwhile (another dialog, a new view heading).
  const cur = document.activeElement;
  if (cur && cur !== document.body && cur.isConnected && !cur.closest('dialog:not([open])')) return;
  if (focusable(opener)) opener.focus({ preventScroll: true });
}

// An opened selection list, in browsers that draw it inside the page.
const LIST_OPEN = globalThis.CSS?.supports?.('selector(select:open)') ? 'select:open' : null;

/** Modal dialog. body: node | () => node. actions: [{label, primary, danger, close=true, run}] */
/** persistent: no close by backdrop click (mandatory acceptance, running operations). */
export function dialog({
  title,
  sub,
  body,
  actions = [{ label: t('v2.shell.common.close'), primary: true }],
  wide = false,
  size = null, // 'full': across the whole window, for wide content such as reference tables
  persistent = false,
  initialFocus = null,
}) {
  const dlg = h('dialog', {
    class: `dlg${wide ? ' wide' : ''}${size === 'full' ? ' full' : ''}`,
    'aria-label': title,
  });
  // Focus returns to the control that opened the dialog (WCAG 2.4.3), also when that was a menu entry
  // that closed before the dialog opened: then to the button that opened the menu.
  const opener = focusOrigin();
  const close = () => {
    if (!dlg.isConnected) return;
    dlg.close();
    // Toasts shown inside this dialog stay visible: the host moves to the next open dialog or the page.
    if (toastHost && dlg.contains(toastHost)) {
      const below = [...document.querySelectorAll('dialog[open]')].filter((d) => d !== dlg).at(-1);
      (below || document.body).append(toastHost);
    }
    dlg.remove();
    restoreFocus(opener);
  };
  if (persistent) dlg.dataset.persistent = 'true';
  append(dlg, [
    h(
      'div',
      { class: 'dlg-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('h2', {}, title),
        sub ? h('p', { class: 'muted' }, sub) : null,
      ),
      persistent
        ? null
        : h(
            'button',
            {
              class: 'btn ghost icon',
              type: 'button',
              'aria-label': t('v2.shell.common.close'),
              onclick: close,
            },
            icon('x'),
          ),
    ),
    h('div', { class: 'dlg-b' }, typeof body === 'function' ? body({ close }) : body),
    actions.length
      ? h(
          'div',
          { class: 'dlg-f' },
          actions.map((a) =>
            h(
              'button',
              {
                class: `btn${a.primary ? ' pri' : ''}${a.danger ? ' danger' : ''}`,
                type: 'button',
                disabled: a.disabled,
                onclick: () => {
                  const keep = a.run?.({ close, dlg });
                  if (a.close !== false && keep !== false) close();
                },
              },
              a.label,
            ),
          ),
        )
      : null,
  ]);
  // Esc closes, except for mandatory dialogs (acceptance, running operations).
  dlg.addEventListener('cancel', (e) => {
    e.preventDefault();
    if (!persistent) close();
  });
  dlg.addEventListener('input', (e) => {
    if (e.target.type !== 'search') dlg.dataset.entered = '';
  });
  // Focus trap with wrap-around (Tab / Shift+Tab stay inside the dialog box).
  dlg.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [
      ...dlg.querySelectorAll(
        'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
      ),
    ].filter((x) => !x.disabled && x.getClientRects().length);
    if (!f.length) return;
    const first = f[0],
      last = f.at(-1);
    if (e.shiftKey && (document.activeElement === first || document.activeElement === dlg)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });
  // A click on the backdrop (outside the dialog box) closes it. Drags that start inside do not count.
  let downInside = false;
  dlg.addEventListener('pointerdown', (e) => {
    const r = dlg.getBoundingClientRect();
    // With a selection list open, the click only closes the list.
    downInside =
      Boolean(LIST_OPEN && dlg.querySelector(LIST_OPEN)) ||
      (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom);
  });
  dlg.addEventListener('click', (e) => {
    if (e.target !== dlg || downInside) return;
    const r = dlg.getBoundingClientRect();
    const out =
      e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    if (out && dlg.dataset.persistent !== 'true') close();
  });
  document.body.append(dlg);
  dlg.showModal();
  // Toasts already on screen stay above the new dialog (a modal dialog covers everything outside it).
  if (toastHost?.childElementCount) dlg.append(toastHost);
  // Initial focus: explicit target, else the first form field in the body, else the dialog itself (no ring on X).
  dlg.tabIndex = -1;
  const target =
    (typeof initialFocus === 'function' ? initialFocus(dlg) : initialFocus) ||
    dlg.querySelector(
      '.dlg-b input:not([type=hidden]):not([disabled]), .dlg-b select, .dlg-b textarea',
    );
  (target || dlg).focus({ preventScroll: true });
  // A scrollable body is itself a tab stop, so keyboard users can scroll long texts.
  const bodyEl = dlg.querySelector('.dlg-b');
  requestAnimationFrame(() => {
    if (bodyEl && bodyEl.scrollHeight > bodyEl.clientHeight + 4) {
      bodyEl.tabIndex = 0;
      bodyEl.setAttribute('role', 'region');
      bodyEl.setAttribute('aria-label', title);
    }
  });
  return { close, el: dlg };
}

/** Closes the open dialogs as Esc does, except those that hold input. */
export function closeDialogsWithoutInput() {
  for (const dlg of [...document.querySelectorAll('dialog[open]')].reverse())
    if (dlg.dataset.entered === undefined) dlg.dispatchEvent(new CustomEvent('cancel', { cancelable: true }));
}

export function confirmDialog({
  title,
  text,
  more = null, // further content below the text
  confirmLabel = t('v2.shell.common.confirm'),
  danger = false,
  requireNote = null,
  onConfirm,
}) {
  let note = '';
  return dialog({
    title,
    body: h(
      'div',
      { class: 'stack' },
      h('p', {}, text),
      more,
      requireNote
        ? h(
            'div',
            { class: 'field' },
            h('label', { class: 'req' }, requireNote),
            h('textarea', {
              class: 'input',
              oninput: (e) => {
                note = e.target.value;
              },
            }),
          )
        : null,
    ),
    actions: [
      { label: t('v2.shell.common.cancel') },
      {
        label: confirmLabel,
        primary: !danger,
        danger,
        run: () => {
          if (requireNote && !note.trim()) {
            toast(t('v2.shell.confirm.noteRequired'), { kind: 'warning' });
            return false;
          }
          onConfirm?.(note);
        },
      },
    ],
    // Safe start: the note field when one is required, otherwise „Abbrechen“.
    initialFocus: (d) => d.querySelector('.dlg-b textarea') || d.querySelector('.dlg-f .btn'),
  });
}

let openPop;
// Last input modality: a menu opened with the pointer gets no focus ring on its first entry; one opened
// with the keyboard moves the focus to the current choice (or the first entry).
let keyboardUsed = false;
document.addEventListener('keydown', () => (keyboardUsed = true), true);
document.addEventListener('pointerdown', () => (keyboardUsed = false), true);
/** Focusable controls inside a popover, in reading order. */
const popFocusables = (el) =>
  [
    ...el.querySelectorAll(
      'button, [href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])',
    ),
  ].filter((x) => !x.disabled && x.getClientRects().length && !x.closest('[hidden]'));
let popSeq = 0;
/**
 * Accessible name of a popover (role=dialog needs a name).
 * A content root that is a dialog itself hands its label to the popover and gives up its role (no
 * dialog inside a dialog); otherwise the first heading of the content names it; otherwise the label
 * of the content root or the name of the control that opened it.
 */
function namePopover(el, anchor) {
  const root = el.firstElementChild;
  if (root && el.children.length === 1 && root.getAttribute('role') === 'dialog') {
    root.removeAttribute('role');
    const label = root.getAttribute('aria-label');
    if (label) {
      root.removeAttribute('aria-label');
      el.setAttribute('aria-label', label);
      return;
    }
  }
  const heading = el.querySelector(
    'h2, h3, h4, .eyebrow, .pop-h, :scope > b:first-child, :scope > * > b:first-child, :scope > strong:first-child, :scope > * > strong:first-child',
  );
  if (heading && heading.textContent.trim()) {
    if (!heading.id) heading.id = `pop-h-${++popSeq}`;
    el.setAttribute('aria-labelledby', heading.id);
    return;
  }
  const label =
    root?.getAttribute('aria-label') ||
    anchor?.getAttribute?.('aria-label') ||
    anchor?.getAttribute?.('title') ||
    anchor?.textContent?.trim();
  if (label) el.setAttribute('aria-label', label);
}
/**
 * Anchored popover. Closes on outside click and Esc.
 * Keyboard: the popover is appended to the end of the page, so
 * it takes the focus when it opens (first control when opened by keyboard, otherwise the popover
 * itself), Tab and Shift+Tab stay inside, Esc and closing from inside return the focus to the control
 * that opened it. The opening control carries aria-expanded and aria-controls. Scrolling or resizing
 * moves the popover with its control; it closes only when the control left the view and the focus is
 * not inside the popover.
 */
export function popover(anchor, content, { width, label } = {}) {
  closePopover();
  const id = `pop-${++popSeq}`;
  // A control redrawn while its popover is open (a filter that applies at once) is found again by
  // its data-pop-key, so placement, aria-expanded and the returned focus follow the new control.
  const key = anchor?.dataset?.popKey || null;
  const liveAnchor = () =>
    anchor.isConnected || !key
      ? anchor
      : document.querySelector(`[data-pop-key="${CSS.escape(key)}"]`) || anchor;
  const markOpen = (a) => {
    if (!a?.setAttribute) return;
    if (!a.hasAttribute('aria-haspopup'))
      a.setAttribute('aria-haspopup', el.getAttribute('role') === 'menu' ? 'menu' : 'dialog');
    a.setAttribute('aria-expanded', 'true');
    a.setAttribute('aria-controls', id);
  };
  const el = h(
    'div',
    {
      class: 'pop',
      id,
      role: 'dialog',
      css: width ? { maxWidth: width + 'px', width: width + 'px' } : {},
    },
    content,
  );
  document.body.append(el);
  // An explicit label names the popover; otherwise it takes its name from its content or its anchor.
  if (label) el.setAttribute('aria-label', label);
  else namePopover(el, anchor);
  const place = () => {
    const r = liveAnchor().getBoundingClientRect();
    // Measured from the left edge: near the right edge the browser would squeeze the box first.
    css(el, { left: '0px', top: '0px' });
    const w = el.offsetWidth,
      hgt = el.offsetHeight;
    let left = Math.min(r.left, window.innerWidth - w - 12);
    left = Math.max(12, left);
    let top = r.bottom + 6;
    if (top + hgt > window.innerHeight - 12)
      top = Math.max(12, Math.min(r.top - hgt - 6, window.innerHeight - hgt - 12));
    css(el, { left: left + 'px', top: top + 'px' });
  };
  place();
  const onDoc = (e) => {
    const a = liveAnchor();
    if (!el.contains(e.target) && e.target !== a && !a.contains(e.target)) closePopover();
  };
  // Menus: first entry focused, ↑/↓ Home/End move, Tab stays inside, Esc returns focus.
  const items = () =>
    [...el.querySelectorAll('.menu-i, [role=menuitem]')].filter(
      (x) => !x.disabled && x.getClientRects().length,
    );
  const isMenu = items().length > 0;
  if (isMenu) {
    el.setAttribute('role', 'menu');
    items().forEach(
      (x) => x.getAttribute('role') !== 'menuitemradio' && x.setAttribute('role', 'menuitem'),
    );
  }
  markOpen(anchor);
  let shown = anchor;
  const redrawn = key
    ? new MutationObserver(() => {
        const a = liveAnchor();
        if (a !== shown) {
          shown = a;
          markOpen(a);
        }
      })
    : null;
  redrawn?.observe(document.body, { childList: true, subtree: true });
  const onKey = (e) => {
    if (e.key === 'Escape') {
      e.stopPropagation();
      const back = liveAnchor();
      closePopover();
      back.focus?.();
      return;
    }
    if (!el.contains(document.activeElement)) return;
    if (!isMenu) {
      // Dialog popover: Tab cycles through its controls instead of leaving for the end of the page.
      if (e.key !== 'Tab') return;
      const list = popFocusables(el);
      if (!list.length) {
        e.preventDefault();
        return;
      }
      const i = list.indexOf(document.activeElement);
      const j = e.shiftKey ? (i <= 0 ? list.length - 1 : i - 1) : i + 1 >= list.length ? 0 : i + 1;
      e.preventDefault();
      list[j].focus();
      return;
    }
    const list = items();
    const i = list.indexOf(document.activeElement);
    const to = (j) => {
      e.preventDefault();
      list[(j + list.length) % list.length]?.focus();
    };
    if (e.key === 'ArrowDown') to(i + 1);
    else if (e.key === 'ArrowUp') to(i - 1);
    else if (e.key === 'Home') to(0);
    else if (e.key === 'End') to(list.length - 1);
    else if (e.key === 'Tab') to(e.shiftKey ? i - 1 : i + 1);
  };
  // Scrolling the page or resizing: the popover follows its control while the control is in view.
  // It closes once the control left the view or the page, unless the focus is inside the popover.
  const onMove = (e) => {
    // The target of a resize event is the window, not a node.
    if (e?.target instanceof Node && e.target !== document && el.contains(e.target)) return;
    const a = liveAnchor();
    const r = a.isConnected ? a.getBoundingClientRect() : null;
    const inView =
      r && r.width + r.height > 0 && r.bottom > 0 && r.top < window.innerHeight && r.right > 0;
    const inUse = el.contains(document.activeElement);
    // A narrower window must not cut a popover in use, even if its control left the view.
    if (inView || (inUse && e?.type === 'resize')) place();
    else if (!inUse) closePopover();
  };
  // Escape closes the popover from the first moment; only the opening click must not close it again.
  document.addEventListener('keydown', onKey, true);
  setTimeout(() => {
    if (!el.isConnected) return;
    document.addEventListener('mousedown', onDoc);
    window.addEventListener('resize', onMove);
    document.addEventListener('scroll', onMove, true);
    if (isMenu) {
      if (keyboardUsed)
        (el.querySelector('.menu-i[aria-checked="true"]') || items()[0])?.focus({
          preventScroll: true,
        });
      else {
        // Arrow keys still reach the entries: the menu itself holds the focus without a ring.
        el.tabIndex = -1;
        el.focus({ preventScroll: true });
      }
      return;
    }
    // Dialog popover: opened by keyboard, the first control takes the focus; opened by pointer or
    // without controls, the popover itself does (no ring), so Tab continues inside it.
    const first = keyboardUsed ? popFocusables(el)[0] : null;
    if (first) first.focus({ preventScroll: true });
    else {
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
    }
  });
  openPop = {
    el,
    anchor: liveAnchor,
    off: () => {
      redrawn?.disconnect();
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('resize', onMove);
      document.removeEventListener('scroll', onMove, true);
    },
  };
  return el;
}
export function closePopover() {
  if (openPop) {
    const el = openPop.el;
    const anchor = openPop.anchor();
    if (anchor) lastPopAnchor = { el: anchor, at: Date.now() };
    const focusInside = el.contains(document.activeElement);
    openPop.off();
    openPop = null;
    el.remove();
    if (anchor?.setAttribute) {
      anchor.setAttribute('aria-expanded', 'false');
      anchor.removeAttribute('aria-controls');
    }
    // Closed from inside (an entry, a reset button): the focus goes back to the opening control
    // instead of falling to the start of the page.
    if (focusInside && focusable(anchor)) anchor.focus({ preventScroll: true });
  }
}

export function go(route) {
  location.hash = '#/' + route.replace(/^#?\/?/, '');
}

/**
 * Opens a view that belongs to an assessment once that one is open (`opened`: promise of { ok }).
 * Whoever went on to another view meanwhile stays there.
 */
export async function goWhenOpen(opened, route) {
  const from = location.hash;
  const result = await opened;
  if (result?.ok && location.hash === from) go(route);
}
