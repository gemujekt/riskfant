// Small UI building blocks of the KI-Risiko-Check module (no domain logic).
import { h, icon, clear } from '../../lib/dom.js';
import { captureFocus, restoreFocus } from '../../lib/focus.js';
import { popover, closePopover, toast } from '../../shell/services.js';
import * as M from './model.js';
import { t } from '../../lib/rkf.js';

/**
 * Scrolls `el` into view inside its nearest scrolling container only. Element.scrollIntoView also
 * scrolls every ancestor, including the document, which shifts the whole shell (header and
 * navigation) upwards. block: 'start' honours scroll-margin-top, 'center' centres, 'nearest' moves
 * only as far as needed.
 */
export function scrollWithin(el, { block = 'nearest', behavior = 'auto' } = {}) {
  if (!el) return;
  let box = el.parentElement;
  while (box && box !== document.body && box !== document.documentElement) {
    const oy = getComputedStyle(box).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && box.scrollHeight > box.clientHeight) break;
    box = box.parentElement;
  }
  if (!box || box === document.body || box === document.documentElement) return;
  const br = box.getBoundingClientRect();
  const er = el.getBoundingClientRect();
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const top = er.top - br.top + box.scrollTop;
  let to = box.scrollTop;
  if (block === 'start') to = top - margin;
  else if (block === 'center') to = top - (box.clientHeight - er.height) / 2;
  else if (er.top < br.top + margin) to = top - margin;
  else if (er.bottom > br.bottom) to = top + er.height - box.clientHeight;
  box.scrollTo({ top: Math.max(0, to), behavior });
}

export const pill = (cls, text, attrs = {}) => h('span', { class: `pill ${cls}`, ...attrs }, text);

/**
 * Key figure tile of the KI-Risiko-Check and the register: value, a short label, at most one short
 * line below; the explanation (population, rule) is the hover text of the tile, never a text wall inside.
 * A missing value reads as a spoken text ("noch offen"), never as a dash.
 */
export function kpiTile({ value, label, sub, hint, cls = '', onclick, pressed, extra }) {
  const none = value == null || value === '';
  return h(
    onclick ? 'button' : 'div',
    {
      class: `rk-kpi ${cls}`.trim(),
      title: hint || null,
      type: onclick ? 'button' : null,
      onclick: onclick || null,
      'aria-pressed': onclick ? String(Boolean(pressed)) : null,
      css: onclick ? { cursor: 'pointer', textAlign: 'left', font: 'inherit' } : null,
    },
    h(
      'b',
      { class: none ? 'rk-kpi-txt' : 'num' },
      none ? t('v2.risiko.kpi.noValue') : String(value),
    ),
    h('span', {}, label),
    sub ? h('small', {}, sub) : null,
    extra || null,
  );
}

/**
 * Key figures on one grid: equal columns, one row on a wide window, and the last tile fills its row, so
 * no tile is wider by chance and no gap remains.
 */
export function kpiGrid(...tiles) {
  const list = tiles.flat().filter(Boolean);
  const cols = list.length > 8 ? 5 : 4;
  return h(
    'div',
    {
      class: `rk-kpis rk-grid${list.length > 8 ? '' : ' is-row'}`,
      css: {
        '--tiles': list.length,
        '--cols': cols,
        '--rest': cols * Math.ceil(list.length / cols) - list.length + 1,
      },
    },
    list,
  );
}

export function riskPill(e, panel, attrs = {}) {
  const p = M.pillFor(e, panel);
  // In a column headed "Inhärent" or "Restrisiko" the pill carries no second label (bare: true).
  const { bare, ...rest } = attrs;
  attrs = rest;
  // A risk label ("Inhärent", "Rest") only where a risk exists: a non-relevant or undecided threat has no inherent risk.
  return h(
    'span',
    { class: `pill ${p.cls} rk-pill`, title: p.title, 'aria-label': p.title, ...attrs },
    e.relevant === true && !bare
      ? h(
          'b',
          {},
          panel === 'inherent' ? t('v2.risiko.pill.inherent') : t('v2.risiko.pill.residual'),
        )
      : null,
    p.text,
  );
}

/** "Inhärent 11 → Rest 9" compact flow; without relevance only the decision state. */
export function flow(e) {
  return h(
    'span',
    { class: 'rk-flow' },
    riskPill(e, 'inherent'),
    e.relevant === true
      ? [h('span', { class: 'faint', 'aria-hidden': 'true' }, '→'), riskPill(e, 'residual')]
      : null,
  );
}

export function phaseChip(id) {
  return h('span', { class: `chip ph ph-${id}` }, M.phaseText(id));
}

/** (i) button opening help text as popover (also by keyboard). */
const noteList = (title, items) =>
  items.length
    ? [
        h('h5', {}, title),
        h(
          'ul',
          {},
          items.map((x) => h('li', {}, x)),
        ),
      ]
    : null;
function profileNote(note) {
  return h(
    'div',
    { class: 'subtle stack-s rk-mitpop', 'data-profile-note': '' },
    h('b', {}, t('v2.risiko.profile.note')),
    h('p', {}, note.description),
    noteList(t('v2.risiko.profile.examples'), note.examples),
    noteList(t('v2.risiko.profile.rules'), note.assessmentRules),
  );
}

/** Help of a factor; `note` is the note of the assigned portfolio profile, shown below the general help. */
export function infoBtn(title, text, { label = t('v2.risiko.ui.showHelp'), note = null } = {}) {
  return h(
    'button',
    {
      class: 'btn ghost icon s rk-i',
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'data-probe': '',
      'aria-label': `${label}: ${title}`,
      onclick: (ev) =>
        popover(
          ev.currentTarget,
          h(
            'div',
            { class: 'stack-s', css: { maxWidth: '380px' } },
            h('b', {}, title),
            h('p', {}, text),
            note ? profileNote(note) : null,
          ),
          { width: 400 },
        ),
    },
    icon('info', 13),
  );
}

export function section(id, title, body, { extra, sub, fold } = {}) {
  // fold: { open, onToggle(open) } turns the heading into a switch that folds the body away. The
  // state belongs to the caller, so that it holds while the user moves from threat to threat.
  const bodyEl = fold
    ? h('div', { class: 'rk-sec-b', id: id + '-b', hidden: !fold.open }, body)
    : body;
  const heading = fold
    ? h(
        'button',
        {
          class: 'rk-fold',
          type: 'button',
          'aria-expanded': String(!!fold.open),
          'aria-controls': id + '-b',
          onclick: (ev) => {
            const btn = ev.currentTarget;
            const open = btn.getAttribute('aria-expanded') !== 'true';
            btn.setAttribute('aria-expanded', String(open));
            bodyEl.hidden = !open;
            fold.onToggle?.(open);
          },
        },
        icon('chevron', 14),
        h('span', {}, title),
      )
    : title;
  return h(
    'section',
    { class: 'rk-sec', id, 'aria-labelledby': id + '-h' },
    h(
      'div',
      { class: 'rk-sec-h' },
      h('h3', { id: id + '-h' }, heading),
      sub ? h('span', { class: 'muted' }, sub) : null,
      h('span', { class: 'grow' }),
      extra || null,
    ),
    bodyEl,
  );
}

/** Opens a folded section (no effect on an open one or on a section without a fold). */
export function unfoldSection(sec) {
  sec?.querySelector(':scope > .rk-sec-h .rk-fold[aria-expanded="false"]')?.click();
}

/** Facet popover with checkboxes (combinable within and across facets). */
export function facetButton(label, options, selected, onChange, { hint } = {}) {
  const n = selected.length;
  const btn = h(
    'button',
    {
      class: `btn s facet${n ? ' on' : ''}`,
      type: 'button',
      'aria-haspopup': 'dialog',
      'aria-expanded': 'false',
      'data-probe': '',
      'data-pop-key': `facet:${label}`,
      onclick: (ev) => {
        const anchor = ev.currentTarget;
        const body = h(
          'div',
          { class: 'stack-s facet-pop', role: 'group', 'aria-label': label },
          h('div', { class: 'eyebrow' }, label),
          // A short explanation of the facet stays readable in the pop-over (never hover only).
          hint ? h('p', { class: 'muted facet-hint' }, hint) : null,
          options.map((o) =>
            h(
              'label',
              { class: 'check' },
              h('input', {
                type: 'checkbox',
                checked: selected.includes(o.v) ? true : null,
                onchange: (e) => {
                  const next = e.target.checked
                    ? [...selected, o.v]
                    : selected.filter((x) => x !== o.v);
                  selected = next;
                  onChange(next);
                },
              }),
              h('span', { class: 'grow' }, o.l),
              o.n != null ? h('span', { class: 'faint num' }, String(o.n)) : null,
            ),
          ),
          n
            ? h(
                'button',
                {
                  class: 'btn s ghost',
                  type: 'button',
                  onclick: () => {
                    onChange([]);
                    closePopover();
                  },
                },
                t('v2.risiko.ui.resetFacet'),
              )
            : null,
        );
        popover(anchor, body, { width: 300 });
      },
    },
    label,
    n ? h('span', { class: 'count-b' }, String(n)) : null,
    icon('chevDown', 11),
  );
  return btn;
}

/**
 * Segment scale as radiogroup with every level text.
 * Keyboard: arrows/Home/End move focus and select only when the group has a value and the panel is
 * partial/assessed (shared rule); Enter/Space select; Delete/Backspace clears; digits select directly.
 */
export function scale({
  axis,
  value,
  onPick,
  panelStatus,
  fk,
  vertical = false,
  describedBy,
  disabled,
}) {
  const levels = axis.levels || [];
  const group = h('div', {
    class: `seg scale rk-scale${vertical ? ' vert' : ''}`,
    role: 'radiogroup',
    'aria-label': M.axisLabel(axis),
    'aria-describedby': describedBy,
  });
  // Colour tier per level position (higher level = higher risk on every axis of the bundled risk models)
  const tier = (i) => {
    const n = levels.length;
    if (n < 2) return 'med';
    const f = i / (n - 1);
    return f === 1 && n >= 4 ? 'krit' : f > 0.6 ? 'high' : f > 0.25 ? 'med' : 'low';
  };
  const btns = levels.map((l, i) => {
    const on = Number(value) === Number(l.value) && value !== null && value !== undefined;
    const txt = M.levelText(l);
    return h(
      'button',
      {
        type: 'button',
        role: 'radio',
        'aria-checked': String(on),
        tabindex: '-1',
        disabled: disabled ? true : null,
        'data-fk': `${fk}:${l.value}`,
        'data-v': l.value,
        'data-tier': tier(i),
        title: `${M.axisLabel(axis)} ${l.value}, ${txt}`,
        onclick: () => onPick(Number(l.value)),
      },
      h('b', { class: 'num' }, String(l.value)),
      h('small', {}, txt),
    );
  });
  const hasValue =
    value !== null && value !== undefined && levels.some((l) => Number(l.value) === Number(value));
  const active = Math.max(
    0,
    levels.findIndex((l) => Number(l.value) === Number(value)),
  );
  if (btns[active]) btns[active].setAttribute('tabindex', '0');
  group.append(...btns);
  group.addEventListener('keydown', (e) => {
    const idx = btns.indexOf(document.activeElement);
    if (idx < 0) return;
    const move = (to) => {
      e.preventDefault();
      const j = Math.max(0, Math.min(btns.length - 1, to));
      btns.forEach((b) => b.setAttribute('tabindex', '-1'));
      btns[j].setAttribute('tabindex', '0');
      btns[j].focus();
      if (hasValue && (panelStatus === 'partial' || panelStatus === 'assessed'))
        onPick(Number(levels[j].value));
    };
    const next = vertical ? ['ArrowDown', 'ArrowRight'] : ['ArrowRight', 'ArrowDown'];
    const prev = vertical ? ['ArrowUp', 'ArrowLeft'] : ['ArrowLeft', 'ArrowUp'];
    if (next.includes(e.key)) move(idx + 1);
    else if (prev.includes(e.key)) move(idx - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(btns.length - 1);
    else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      onPick(null);
    } else if (/^[0-9]$/.test(e.key)) {
      const j = levels.findIndex((x) => Number(x.value) === Number(e.key));
      if (j >= 0) {
        e.preventDefault();
        // Focus follows the chosen level, so arrow keys continue from the value just set.
        btns.forEach((b) => b.setAttribute('tabindex', '-1'));
        btns[j].setAttribute('tabindex', '0');
        btns[j].focus();
        onPick(Number(levels[j].value));
      }
    }
  });
  return group;
}

/** Restores focus by data-fk after a re-render and keeps scroll positions of given selectors. */
export function preserve(root, selectors, fn) {
  const focus = captureFocus();
  const scrolls = selectors.map((s) => root.querySelector(s)?.scrollTop || 0);
  fn();
  selectors.forEach((s, i) => {
    const el = root.querySelector(s);
    if (el) el.scrollTop = scrolls[i];
  });
  restoreFocus(root, focus);
}

/** Bring a region into view and put the focus on its heading (after an action that opened it). */
export function revealHeading(region, heading) {
  if (!region || !heading) return;
  heading.tabIndex = -1;
  region.scrollIntoView({ block: 'start' });
  heading.focus({ preventScroll: true });
}

/**
 * Mark a required field that was left empty: error state, message under the field, focus. The state
 * ends with the next input.
 */
export function markRequired(input, message) {
  const id = `${input.id || 'field'}-error`;
  let note = document.getElementById(id);
  if (!note) {
    note = h('p', { class: 'rk-field-error', id, role: 'alert' }, message);
    input.after(note);
    input.setAttribute('aria-invalid', 'true');
    input.setAttribute('aria-describedby', id);
    input.addEventListener(
      'input',
      () => {
        note.remove();
        input.removeAttribute('aria-invalid');
        input.removeAttribute('aria-describedby');
      },
      { once: true },
    );
  }
  input.focus();
}

export function emptyState(title, text, action) {
  return h(
    'div',
    { class: 'empty' },
    icon('info', 22),
    // Empty states stand directly under the page title: h2 in the size of an h3.
    h('h2', { class: 'rk-h3' }, title),
    text ? h('p', {}, text) : null,
    action || null,
  );
}

export { h, icon, clear };

/**
 * The address names a threat or measure this assessment does not hold: says so and takes it out of the
 * address, so the view that is shown instead is not reported again.
 * @param {string} name parameter of the address
 * @param {string} key text with the placeholder {id}
 */
export function unknownTarget(ctx, route, name, key) {
  const { [name]: id, ...rest } = ctx.params;
  ctx.params = rest;
  const query = new URLSearchParams(rest).toString();
  history.replaceState(history.state, '', `#/${route}${query ? `?${query}` : ''}`);
  toast(t(key, { id: String(id).slice(0, 20) }), { kind: 'warning', ms: 8000 });
}
