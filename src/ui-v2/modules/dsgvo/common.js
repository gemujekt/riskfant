// DSGVO-Check · shared view helpers: re-render mount with focus/scroll retention, legal notice,
// article popover, disclaimer modal.
import { h, icon, clear } from '../../lib/dom.js';
import { afterPress, captureFocus, restoreFocus } from '../../lib/focus.js';
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import { tr, fb, artRef, articleInfo, QUESTIONS, qText, qRef } from './engine.js';

/** Renders into a child root and re-renders on document changes while attached. Keeps scroll + focus. */
export function mount(el, build) {
  const root = h('div', { class: 'ds-root' });
  el.append(root);
  const outlet = el.closest('.outlet') || el;
  const draw = () => {
    const top = outlet.scrollTop;
    const scrollers = [...root.querySelectorAll('[data-scroll]')].map((n) => [
      n.dataset.scroll,
      n.scrollTop,
    ]);
    const focus = captureFocus();
    clear(root).append(build(draw));
    outlet.scrollTop = top;
    for (const [k, v] of scrollers) {
      const n = root.querySelector(`[data-scroll="${k}"]`);
      if (n) n.scrollTop = v;
    }
    restoreFocus(root, focus);
  };
  const off = store.subscribe((e) => {
    if (!root.isConnected) {
      off();
      return;
    }
    if (e.type === 'doc') afterPress(draw);
  });
  draw();
  return { root, draw };
}

/** One-line legal notice on every section; the full text opens on demand. */
export function legalLine(ctx) {
  return h(
    'div',
    { class: 'legal-line' },
    icon('warn', 14),
    // One notice line for all modules (shared key); the full module notice stays behind the link.
    h('span', {}, t('v2.shell.common.orientationNotice')),
    h(
      'button',
      {
        class: 'linkbtn',
        type: 'button',
        'data-probe': '',
        onclick: () => legalDialog(ctx),
      },
      tr('gdpr.disclaimerTitle', 'Wichtiger rechtlicher Hinweis'),
    ),
  );
}

const disclBody = () =>
  h(
    'div',
    { class: 'stack' },
    [1, 2, 3, 4].map((n) =>
      h(
        'div',
        {
          class: 'stack-s',
        },
        h('b', {}, tr(`gdpr.discl${n}Title`, '')),
        h('p', {}, tr(`gdpr.discl${n}Text`, '')),
      ),
    ),
  );

export function legalDialog(ctx) {
  ctx.dialog({
    title: tr('gdpr.disclaimerTitle', 'Wichtiger rechtlicher Hinweis'),
    body: disclBody(),
  });
}

/** Disclaimer modal before resetting the assessment (menu entry for a new GDPR assessment). */
export function newAssessmentDialog(ctx, onAccept) {
  ctx.dialog({
    title: tr('gdpr.disclaimerTitle', 'Wichtiger rechtlicher Hinweis'),
    sub: tr(
      'gdpr.disclaimerSub',
      'Bitte lesen und bestätigen Sie den Hinweis, bevor Sie eine neue DSGVO-Bewertung starten.',
    ),
    body: h(
      'div',
      { class: 'stack' },
      disclBody(),
      h('p', { class: 'callout info' }, t('v2.dsgvo.reset.backupNote')),
    ),
    actions: [
      { label: tr('gdpr.disclCancelBtn', 'Abbrechen') },
      {
        label: tr('gdpr.disclAcceptBtn', 'Hinweis gelesen & Neue Bewertung starten'),
        primary: true,
        run: onAccept,
      },
    ],
  });
}

/** Article chip: clickable with popover when the article register knows it, otherwise static. */
export function articleChip(ctx, q) {
  const raw = String(q.article || '').trim();
  if (!raw) return null;
  const shown = artRef(raw);
  const info = articleInfo(raw);
  if (!info)
    return h(
      'span',
      {
        class: 'chip mono ds-art static',
        title: t('v2.dsgvo.article.noEntry'),
      },
      shown,
    );
  const label = tr('gdprShowArticle', fb('Rechtskontext anzeigen', 'Show legal context'));
  return h(
    'button',
    {
      class: 'chip mono ds-art',
      type: 'button',
      title: label,
      'aria-label': `${label}: ${shown}`,
      'aria-haspopup': 'dialog',
      'data-probe': '',
      'data-fk': `art:${q.id}`,
      onclick: (e) => articlePopover(ctx, e.currentTarget, raw, q.id),
    },
    shown,
    icon('info', 11),
  );
}

export function articlePopover(ctx, anchor, raw, fromQid) {
  const info = articleInfo(raw);
  if (!info) return;
  const related = QUESTIONS.filter(
    (e) => e.q.id !== fromQid && articleInfo(e.q.article)?.key === info.key,
  ).slice(0, 8);
  const pop = ctx.popover(
    anchor,
    h(
      'div',
      { class: 'stack-s ds-artpop' },
      h(
        'div',
        { class: 'spread' },
        h('b', {}, `${artRef(info.key)}: ${info.title}`),
        h(
          'button',
          {
            class: 'btn ghost icon s',
            type: 'button',
            'aria-label': t('v2.dsgvo.article.close'),
            onclick: () => {
              ctx.closePopover();
              anchor.focus();
            },
          },
          icon('x', 12),
        ),
      ),
      h('p', {}, info.text),
      related.length
        ? h(
            'div',
            { class: 'stack-s' },
            h('small', { class: 'faint' }, t('v2.dsgvo.article.related')),
            h(
              'div',
              { class: 'row' },
              related.map((e) =>
                h(
                  'button',
                  {
                    class: 'chip',
                    type: 'button',
                    onclick: () => {
                      ctx.closePopover();
                      ctx.go(`dsgvo/bewertung?q=${e.q.id}`);
                    },
                  },
                  qRef(e),
                ),
              ),
            ),
          )
        : null,
    ),
    { width: 340 },
  );
  return pop;
}

/** Scroll an element into view inside its nearest scrolling ancestor only (never the page). */
export function reveal(node, where = 'center') {
  if (!node) return;
  let sc = node.parentElement;
  while (
    sc &&
    !(sc.scrollHeight > sc.clientHeight && /auto|scroll/.test(getComputedStyle(sc).overflowY))
  )
    sc = sc.parentElement;
  if (!sc) return;
  const r = node.getBoundingClientRect();
  const s = sc.getBoundingClientRect();
  const delta = where === 'start' ? r.top - s.top - 12 : r.top - s.top - (s.height - r.height) / 2;
  sc.scrollTop += delta;
}
export const fmtSec = (key) => key;
export { qText };
