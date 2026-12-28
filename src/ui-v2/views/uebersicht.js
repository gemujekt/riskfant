// System overview: the state of the release, the one next step across all areas, the result of every
// bundled module and the way from the result to the release. Which step comes next and what the cards
// say is decided in src/oversight/next-step.js; the step in words comes from lib/next-step.js.
// The modules contribute the tiles (registerTile); a build with fewer modules shows only their tiles.
import { h, icon, fmtDate, fmtSavedAt } from '../lib/dom.js';
import { registerView, registry } from '../lib/registry.js';
import { store } from '../lib/store.js';
import { projectOf } from './systeminfo.js';
import { t } from '../lib/rkf.js';
import { displaySystemType } from '../../core/system-data.js';
import { displayAssessmentName, isFictionalDemoName } from '../lib/assessment-name.js';
import { afterPress, captureFocus, restoreFocus } from '../lib/focus.js';
import { facts, oversight } from '../lib/oversight.js';
import { currentStep } from '../lib/next-step.js';
import { pathCards, releaseState } from '../../oversight/next-step.js';

export function register() {
  registerView({
    route: 'uebersicht',
    title: t('v2.views.overview.title'),
    nav: { group: 'Systemakte', label: t('v2.views.overview.title'), order: 1, railIcon: 'grid' },
    render,
  });
}

const RELEASE_TONE = {
  none: 'neutral',
  refused: 'bad',
  changed: 'warn',
  decisionEnded: 'warn',
  evidenceEnded: 'warn',
  dutyOpen: 'warn',
  barred: 'bad',
  due: 'warn',
  conditional: 'ok',
  released: 'ok',
};
const day = (date) => fmtDate(`${date}T12:00:00`);

/** Name of the target of a card: the action while something is open there, otherwise the place. */
function cardAction({ id, code }) {
  if (id === 'decide') return t('v2.freigabe.title');
  if (id === 'prove')
    return t(
      ['open', 'weak'].includes(code)
        ? 'v2.uebersicht.card.prove.action'
        : 'v2.risiko.nav.measuresRegister',
    );
  return t(`v2.uebersicht.card.keep.${['open', 'complete'].includes(code) ? 'actionRunning' : 'action'}`);
}

function pathCard(card, ctx) {
  const { id, code, tone, route } = card;
  const params = { ...card.params, ...(card.params.date ? { date: day(card.params.date) } : {}) };
  const single =
    code === 'ineffective' ? params.open === 1 : code === 'open' && id !== 'keep' && params.total === 1;
  return h(
    'section',
    { class: 'panel pad ov-path-card', 'data-card': id, 'data-state': code },
    h(
      'div',
      { class: 'spread' },
      h('h3', {}, t(`v2.uebersicht.card.${id}.title`)),
      h('span', { class: `pill ${tone}` }, t(`v2.uebersicht.card.${id}.${code}.pill`, params)),
    ),
    h(
      'div',
      { class: 'stack-s' },
      h(
        'p',
        { class: route ? null : 'muted' },
        t(`v2.uebersicht.card.${id}.${code}.text${single ? 'One' : ''}`, params),
      ),
      route ? h('p', { class: 'muted' }, t(`v2.uebersicht.card.${id}.hint`)) : null,
    ),
    route
      ? h(
          'button',
          { class: 'btn s', type: 'button', onclick: () => ctx.go(route) },
          cardAction(card),
          icon('chevron', 12),
        )
      : null,
  );
}

function render(el, ctx) {
  let page = paint(el, ctx);
  // The view follows a change made while it is shown, for example an undo.
  const off = store.subscribe((e) => {
    if (!page.isConnected) {
      off();
      return;
    }
    if (e.type !== 'doc') return;
    afterPress(() => {
      const focus = captureFocus();
      page.remove();
      page = paint(el, ctx);
      restoreFocus(page, focus);
    });
  });
}

function paint(el, ctx) {
  const p = projectOf();
  const tiles = registry.tiles.sort((a, b) => (a.order || 0) - (b.order || 0));
  const block = oversight();
  const state = facts();
  const step = currentStep(ctx);
  const release = releaseState(block, state);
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
          h('h1', {}, displayAssessmentName(p.name).trim() || t('v2.views.common.newAssessment')),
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
            { class: `pill ${RELEASE_TONE[release]}`, 'data-release': release },
            t(`v2.uebersicht.release.${release}`),
          ),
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
      h(
        'div',
        { class: 'next-step', 'data-stage': step.stage },
        icon('bolt', 18),
        h(
          'span',
          { class: 'stack-s' },
          h('b', { class: 'next-step-l' }, t('v2.views.overview.nextStep')),
          h('span', {}, step.text),
        ),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            'data-next-step': '',
            'data-fk': 'ov-next',
            onclick: () => ctx.go(step.route),
          },
          step.label || t('v2.views.common.open'),
        ),
      ),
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
      h(
        'section',
        { class: 'stack', 'aria-labelledby': 'ov-path-title' },
        h('h2', { id: 'ov-path-title' }, t('v2.uebersicht.path.title')),
        h(
          'div',
          { class: 'ov-path' },
          pathCards(block, state).map((card) => pathCard(card, ctx)),
        ),
      ),
    ),
  );
  // The next step is the only primary button; the module cards offer their action as secondary buttons.
  el.querySelectorAll('.ov-tile .btn.pri').forEach((b) => b.classList.remove('pri'));
  // One label per target: when a card already offers the same action, the banner button says
  // "Direkt öffnen" instead of repeating it.
  const go = el.querySelector('[data-next-step]');
  if (
    [...el.querySelectorAll('.ov-tile .btn, .ov-path .btn')].some(
      (b) => b.textContent.trim() === go.textContent.trim(),
    )
  )
    go.textContent = t('v2.views.overview.nextStepOpen');
  return el.lastElementChild;
}

// One label source for every stored spelling of a system type: the shared reader
// core/system-data.js displaySystemType, never a local table that falls back to the raw value.
export const sysTypeLabel = (v) => displaySystemType(v, t) || String(v || '');
