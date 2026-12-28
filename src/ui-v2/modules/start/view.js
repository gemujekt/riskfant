// Entry of a new assessment: the view. Three ways in (own system, example, file) and the course of an
// assessment. It belongs to an empty assessment; with a filled one the address leads to the overview.
import { h, icon, fill } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import { EXAMPLES } from './examples.js';
import { openExample, openFiles } from './open-file.js';
import { isEmptyAssessment } from './rules.js';

const ARCHITECTURE = { rechnungsagent: 'toolAgent', kundenportal: 'rag' };
const STEPS = ['describe', 'assess', 'treat', 'decide', 'review'];

/** Text of the user (a file name), never rewritten by the text rules of the interface. */
const verbatim = (tag, text) => {
  const el = h(tag);
  el.textContent = text;
  return el;
};

/** The ending of a project file never breaks at one of its hyphens. */
const withEnding = (text) =>
  text.split(/(\.ai-risk-project\.json)/).map((part, i) => (i % 2 ? h('span', { class: 'nw' }, part) : part));

export function render(el, ctx) {
  if (!isEmptyAssessment(store.doc)) {
    history.replaceState(history.state, '', '#/uebersicht');
    queueMicrotask(ctx.rerender);
    return;
  }
  // An address without a view resumes the last one; with its own address the way back leads here.
  if (!location.hash) history.replaceState(history.state, '', '#/start');
  let busy = false;
  const fileNote = h('div', { class: 'st-note', id: 'st-file-note' });
  const exampleNote = h('div', { class: 'st-note' });
  const bad = (name, text) =>
    h(
      'div',
      { class: 'callout bad', role: 'alert' },
      icon('warn', 14),
      h('div', { class: 'stack-s' }, name ? verbatim('b', name) : null, h('span', {}, withEnding(text))),
    );
  const progress = (text) => h('p', { class: 'muted', role: 'status' }, text);
  /** One action at a time; `note` shows its progress and what went wrong. */
  async function run(note, text, action) {
    if (busy) return;
    busy = true;
    fill(fileNote);
    fill(exampleNote);
    fill(note, progress(text));
    const message = await action();
    busy = false;
    if (el.isConnected) fill(note, message);
  }
  const open = (files) =>
    files.length &&
    run(fileNote, t('v2.start.file.reading'), async () => {
      const problem = await openFiles(files, ctx);
      return problem ? bad(files.length === 1 ? files[0].name : '', problem) : null;
    });

  const input = h('input', {
    type: 'file',
    class: 'sr-only',
    accept: '.json,application/json',
    tabindex: '-1',
    'aria-hidden': 'true',
    onchange: (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      void open(files);
    },
  });
  const zone = h(
    'button',
    {
      class: 'dropzone st-drop',
      type: 'button',
      'aria-describedby': 'st-file-note',
      onclick: () => input.click(),
    },
    icon('upload', 20),
    h('b', {}, t('v2.start.file.title')),
    h('span', { class: 'muted' }, t('v2.start.file.hint')),
  );
  watchDrops(el, zone, open);

  const exampleCard = ({ id }) =>
    h(
      'button',
      {
        class: 'tile-btn',
        type: 'button',
        'aria-labelledby': `st-${id}-title`,
        'aria-describedby': `st-${id}-kind st-${id}-text`,
        onclick: () =>
          run(exampleNote, t('v2.start.example.opening'), async () => {
            const out = await openExample(id);
            if (!out.ok) return bad('', out.message);
            // The opened example has replaced this view already, unless the change is still running.
            if (el.isConnected) ctx.go('uebersicht');
            ctx.toast(t('v2.start.example.opened', { name: out.name }), {
              saved: true,
              kind: 'success',
            });
            return null;
          }),
      },
      h('b', { id: `st-${id}-title` }, t(`v2.start.example.${id}.title`)),
      h('span', { class: 'faint', id: `st-${id}-kind` }, t(`systemProfile.arch.${ARCHITECTURE[id]}`)),
      h('span', { class: 'muted', id: `st-${id}-text` }, t(`v2.start.example.${id}.text`)),
    );

  el.append(
    h(
      'div',
      { class: 'page' },
      h(
        'div',
        { class: 'page-h' },
        h(
          'div',
          { class: 'stack-s' },
          h('div', { class: 'eyebrow' }, t('v2.start.title')),
          h('h1', {}, t('v2.start.heading')),
          h('p', {}, t('v2.start.intro')),
        ),
      ),
      h(
        'div',
        { class: 'st-ways' },
        h(
          'section',
          { class: 'panel pad stack', 'aria-labelledby': 'st-own' },
          h('h2', { id: 'st-own' }, t('v2.start.own.title')),
          h('p', { class: 'muted' }, t('v2.start.own.text')),
          h(
            'div',
            {},
            h(
              'button',
              { class: 'btn pri', type: 'button', onclick: () => ctx.go('system') },
              t('v2.start.own.button'),
            ),
          ),
          zone,
          input,
          fileNote,
        ),
        h(
          'section',
          { class: 'panel pad stack st-example', 'aria-labelledby': 'st-examples' },
          h('h2', { id: 'st-examples' }, t('v2.start.example.heading')),
          h('p', { class: 'muted' }, t('v2.start.example.intro')),
          h('div', { class: 'st-examples' }, EXAMPLES.map(exampleCard)),
          exampleNote,
        ),
      ),
      h(
        'section',
        { class: 'panel pad stack', 'aria-labelledby': 'st-course' },
        h('h2', { id: 'st-course' }, t('v2.start.course.title')),
        h(
          'ol',
          { class: 'st-course' },
          STEPS.map((step, i) =>
            h(
              'li',
              { class: 'stack-s' },
              h('span', { class: 'eyebrow' }, t('v2.start.course.step', { n: i + 1, total: STEPS.length })),
              h('b', {}, t(`v2.start.course.${step}.title`)),
              h('span', { class: 'muted' }, t(`v2.start.course.${step}.text`)),
            ),
          ),
        ),
      ),
    ),
  );
}

/**
 * Files may be dropped anywhere while the start view is shown. Without this the browser would leave the
 * application and show a file that misses the marked area.
 */
function watchDrops(el, zone, open) {
  const on = (type, handle) => {
    const listener = (e) => {
      if (!el.isConnected) {
        document.removeEventListener(type, listener);
        return;
      }
      if (!e.dataTransfer?.types.includes('Files')) return;
      e.preventDefault();
      if (!document.querySelector('dialog[open]')) handle(e);
    };
    document.addEventListener(type, listener);
  };
  const mark = (active) => zone.classList.toggle('on', active);
  on('dragover', (e) => {
    e.dataTransfer.dropEffect = 'copy';
    mark(true);
  });
  // Leaving the window has no related target.
  on('dragleave', (e) => !e.relatedTarget && mark(false));
  on('drop', (e) => {
    mark(false);
    void open([...e.dataTransfer.files]);
  });
}
