// Keeps the focus and the caret of a field while its view is rendered again.
// A field that is replaced and only focused starts with the caret at the first position; the next
// character typed would land in front of the text.

const isTextField = (el) => el?.tagName === 'INPUT' || el?.tagName === 'TEXTAREA';

/** Position of the focus: the data-fk key of the focused element and the selection of a text field. */
export function captureFocus() {
  const el = document.activeElement?.closest?.('[data-fk]');
  if (!el) return null;
  const at = { fk: el.getAttribute('data-fk'), start: null, end: null, direction: 'none' };
  const field = document.activeElement;
  if (field === el && isTextField(field)) {
    // Fields without a text selection (number, date) report null or throw.
    try {
      at.start = field.selectionStart;
      at.end = field.selectionEnd;
      at.direction = field.selectionDirection || 'none';
    } catch {
      at.start = null;
    }
  }
  return at;
}

/** Puts the focus and the selection back into the element with the same data-fk key. */
export function restoreFocus(root, at) {
  if (!at) return;
  const el = root.querySelector(`[data-fk="${CSS.escape(at.fk)}"]`);
  if (!el) return;
  el.focus({ preventScroll: true });
  if (at.start == null || !isTextField(el)) return;
  try {
    el.setSelectionRange(at.start, at.end, at.direction);
  } catch {
    // The field type does not support a selection.
  }
}

// A field reports its change when it loses the focus, that is, while the mouse button is already
// pressed on the next target. Rendering the view at this moment would replace the target, and the
// click or the new focus would be lost. Such a rendering waits until the button is released.
let pressed = false;
const waiting = new Set();

function flush() {
  pressed = false;
  const jobs = [...waiting];
  waiting.clear();
  jobs.forEach((job) => job());
}

if (typeof window !== 'undefined') {
  document.addEventListener('pointerdown', () => (pressed = true), true);
  // The click has reached its target: its handlers render at once, as with the keyboard.
  window.addEventListener('click', () => (pressed = false), true);
  const later = () => setTimeout(flush, 0);
  // What no handler has rendered follows after the click. A checkbox reports its change only then, and
  // not at all once a rendering has replaced it.
  window.addEventListener('click', later);
  // A release without a click (drag, text selection, a handler that ends the event).
  document.addEventListener('pointerup', later, true);
  document.addEventListener('pointercancel', later, true);
  // The button was released outside the window.
  document.addEventListener('pointermove', (e) => pressed && e.buttons === 0 && later(), true);
  window.addEventListener('blur', later);
}

/** Runs a rendering now, or once after the pressed mouse button is released. */
export function afterPress(render) {
  if (pressed) {
    waiting.add(render);
    return;
  }
  // This rendering covers one that was waiting.
  waiting.delete(render);
  render();
}
