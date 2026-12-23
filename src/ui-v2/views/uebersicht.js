// System overview: the result of every bundled module at a glance and the next sensible step.
// The modules contribute the tiles (registerTile); a build with fewer modules shows only their tiles.
import { h, icon, fmtSavedAt } from '../lib/dom.js';
import { registerView, registry } from '../lib/registry.js';
import { store } from '../lib/store.js';
import { projectOf, requiredDone } from './systeminfo.js';
import { t } from '../lib/rkf.js';
import { displaySystemType } from '../../core/system-data.js';
import { displayAssessmentName, isFictionalDemoName } from '../lib/assessment-name.js';

export function register() {
  registerView({
    route: 'uebersicht',
    title: t('v2.views.overview.title'),
    nav: { group: 'Systemakte', label: t('v2.views.overview.title'), order: 1, railIcon: 'grid' },
    render,
  });
}

function render(el, ctx) {
  const p = projectOf();
  const tiles = registry.tiles.sort((a, b) => (a.order || 0) - (b.order || 0));
  const next = tiles
    .map((x) => {
      try {
        return x.next?.(ctx);
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => (a.priority || 9) - (b.priority || 9))[0];
  const incomplete = requiredDone() < 5;
  const step = incomplete
    ? {
        text: t('v2.views.overview.completeSystemInfo'),
        label: t('v2.views.overview.toSystemInfo'),
        route: 'system',
      }
    : next;
  el.append(
    h(
      'div',
      { class: 'page' },
      h(
        'div',
        { class: 'ov-hero' },
        h(
          'div',
          { class: 'stack-s' },
          h('div', { class: 'eyebrow' }, t('v2.views.common.systemRecord')),
          h('h1', {}, displayAssessmentName(p.name) || t('v2.views.common.newAssessment')),
          h(
            'div',
            { class: 'row muted' },
            isFictionalDemoName(p.name)
              ? h('span', { class: 'chip' }, t('v2.views.overview.fictionalDemo'))
              : null,
            p.systemTypes.length
              ? p.systemTypes.map((s) => h('span', { class: 'chip' }, sysTypeLabel(s)))
              : h('span', {}, t('v2.views.overview.systemTypeOpen')),
            // Phase, user group and owner as one sentence: commas sit at the word, never at a line start.
            (() => {
              const facts = [
                p.deploymentPhase ? t(`phase.${p.deploymentPhase}`) : '',
                p.userGroup ? t(`userGroup.${p.userGroup}`) : '',
                p.owner ? t('v2.views.overview.owner', { owner: p.owner }) : '',
              ].filter(Boolean);
              return facts.length ? h('span', {}, facts.join(', ')) : null;
            })(),
          ),
        ),
        h(
          'div',
          { class: 'row' },
          h('span', { class: 'chip mono' }, store.get('versioning.current', 'v1.0')),
          h(
            'span',
            { class: 'muted' },
            t('v2.views.common.savedAt', {
              time: fmtSavedAt(store.lastSavedAt),
            }),
          ),
        ),
      ),
      // The label sits above the step, so a step text with its own lead-in ("Hohe Priorität: …") never
      // reads as two colons in a row.
      step
        ? h(
            'div',
            { class: 'next-step' },
            icon('bolt', 18),
            h(
              'span',
              { class: 'stack-s' },
              h('b', { class: 'next-step-l' }, t('v2.views.overview.nextStep')),
              h('span', {}, step.text),
            ),
            step.route
              ? h(
                  'button',
                  {
                    class: 'btn',
                    type: 'button',
                    'data-next-step': '',
                    onclick: () => ctx.go(step.route),
                  },
                  step.label || t('v2.views.common.open'),
                )
              : null,
          )
        : null,
      h(
        'div',
        { class: 'legal-line' },
        icon('warn', 14),
        h('span', {}, t('v2.shell.common.orientationNotice')),
      ),
      tiles.length
        ? h(
            'div',
            { class: 'ov-tiles' },
            tiles.map((tile) => {
              const host = h('section', { class: 'panel pad ov-tile' });
              try {
                tile.render(host, ctx);
              } catch (e) {
                host.append(
                  h(
                    'p',
                    { class: 'muted' },
                    t('v2.views.overview.tileUnavailable', { message: e.message }),
                  ),
                );
              }
              return host;
            }),
          )
        : h('div', { class: 'empty panel' }, h('h3', {}, t('v2.views.overview.tilesPending'))),
    ),
  );
  // While required system details are missing, „Zur Systeminfo“ is the only primary button; the
  // module cards offer their start as secondary buttons.
  if (incomplete)
    el.querySelectorAll('.ov-tile .btn.pri').forEach((b) => b.classList.remove('pri'));
  // One label per target: when a module card already offers the same action, the banner button says
  // "Direkt öffnen" instead of repeating it.
  const go = el.querySelector('[data-next-step]');
  if (
    go &&
    [...el.querySelectorAll('.ov-tile .btn')].some(
      (b) => b.textContent.trim() === go.textContent.trim(),
    )
  )
    go.textContent = t('v2.views.overview.nextStepOpen');
}

// One label source for every stored spelling of a system type: the shared reader
// core/system-data.js displaySystemType, never a local table that falls back to the raw value.
export const sysTypeLabel = (v) => displaySystemType(v, t) || String(v || '');
