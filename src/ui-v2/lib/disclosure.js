// Animated disclosures with a plus that turns into a cross. One delegated listener for
// every <details> of the shell: the plus turns into a cross (CSS, components.css) and the content
// folds open and shut through the Web Animations API. No inline
// style is written (strict CSP): overflow is clipped by the class is-animating while the height runs.
// Without the listener the <details> stay natively usable; prefers-reduced-motion switches at once.
function setOpen(detail, open) {
  const summary = detail.querySelector(':scope > summary');
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  detail.getAnimations?.().forEach((a) => a.cancel());
  detail.classList.toggle('is-closing', !open);
  if (reduce || !summary || typeof detail.animate !== 'function') {
    detail.open = open;
    detail.classList.remove('is-closing');
    return;
  }
  const start = detail.getBoundingClientRect().height;
  detail.open = true; // measure with the content rendered; closing keeps [open] until the end
  const end = open
    ? detail.getBoundingClientRect().height
    : summary.getBoundingClientRect().height + (detail.offsetHeight - detail.clientHeight);
  if (Math.abs(end - start) < 1) {
    detail.open = open;
    detail.classList.remove('is-closing');
    return;
  }
  detail.classList.add('is-animating');
  const anim = detail.animate(
    { height: [`${start}px`, `${end}px`] },
    { duration: 380, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
  );
  anim.onfinish = () => {
    detail.classList.remove('is-animating');
    detail.open = open;
    detail.classList.remove('is-closing');
  };
  anim.oncancel = () => detail.classList.remove('is-animating');
}

let installed = false;
export function installDisclosures(root = document) {
  if (installed) return;
  installed = true;
  root.addEventListener('click', (event) => {
    const summary = event.target instanceof Element ? event.target.closest('summary') : null;
    const detail = summary?.parentElement;
    if (!detail || detail.tagName !== 'DETAILS' || detail.dataset.native != null) return;
    // Links and buttons inside a summary keep their own action.
    const control = event.target.closest('a, button, input, select, textarea, label');
    if (control && summary.contains(control)) return;
    event.preventDefault();
    setOpen(detail, !detail.open || detail.classList.contains('is-closing'));
  });
}
