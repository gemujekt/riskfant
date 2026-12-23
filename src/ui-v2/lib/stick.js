// Columns side by side: one scroll bar per window and no empty column area. Exception: the master and detail panes of the threat list and the measures register each scroll on
// their own at the height of the work area, so reading the detail never moves the list and vice versa.
// A column shorter than the work area stays at the top while the page scrolls. A longer one scrolls
// with the page until its end reaches the lower window edge and then stays there (its sticky top becomes
// the negative difference). No column gets a scroll bar of its own.
import { css } from './css.js';

// Both columns of a pair are watched: whichever is shorter stays, the longer one drives the page.
export const SIDES = [
  '.kv-ein > *',
  '.kv-work > *',
  '.si-grid > *',
  '.ds-work > *',
  '.xc-layout > .xc-filter',
].join(', ');

// Master and detail panes with a scroll bar of their own (threat list, measures register).
export const PANES = ['.wb-grid > *', '.mr-grid > *'].join(', ');

function update(outlet) {
  const room = outlet.clientHeight - 12;
  // The panes fill the room below the view head (status strip, search, filters), so the head stays in
  // view and only list and detail scroll; on a very low window they keep a usable minimum height.
  // Written as a variable on the lasting work area, so a pane drawn anew has its height at once and the
  // view can restore its scroll positions (list, detail) right away.
  const pane = outlet.querySelector(PANES);
  if (pane) {
    const box = outlet.getBoundingClientRect();
    const grid = pane.parentElement.getBoundingClientRect();
    const below = Math.round(outlet.clientHeight - (grid.top - box.top + outlet.scrollTop) - 12);
    css(outlet, { '--pane-h': `${Math.max(360, below)}px` });
  }
  for (const el of outlet.querySelectorAll(SIDES)) {
    const top = Math.min(0, Math.round(room - el.offsetHeight));
    css(el, { top: `${top}px` });
  }
}

/** Keep the sticky offsets of side columns in line with their height (content changes, window size). */
export function watchSideColumns(outlet) {
  let queued = false;
  const run = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      update(outlet);
    });
  };
  const sizes = new ResizeObserver(run);
  new MutationObserver(() => {
    sizes.disconnect();
    sizes.observe(outlet);
    outlet.querySelectorAll(SIDES).forEach((el) => sizes.observe(el));
    outlet.querySelectorAll(PANES).forEach((el) => sizes.observe(el));
    run();
  }).observe(outlet, { childList: true, subtree: true });
  sizes.observe(outlet);
  run();
}
