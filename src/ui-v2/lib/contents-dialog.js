// Choice of the contents of a report: one group per module with its chapters that have content. The
// direct downloads of a card always contain everything; the choice is kept while the page is open.
import { h } from './dom.js';
import { lang as uiLang } from './lang.js';
import { t } from './rkf.js';
import { store } from './store.js';
import { dialog, toast } from '../shell/services.js';

/**
 * @param {object} options
 * @param {string} options.key       kind of report, for the memory of the choice
 * @param {string} options.title
 * @param {string} [options.sub]
 * @param {() => Promise<{ id: string, label?: string, sections: { id: string, label: string }[] }[]>} options.load
 * @param {boolean} [options.languages] whether the report language can be chosen
 * @param {(state: object) => Node[]} [options.extra] further controls, `state` is handed to run()
 * @param {string} options.confirm   text of the button
 * @param {(result: { lang: 'de'|'en', chosen: Record<string, string[]|null>, state: object }) => void} options.run
 *   chosen: per group the ids of the chosen chapters, null when nothing was left out, no entry for a
 *   group without a chosen chapter
 */
export async function contentsDialog({ key, title, sub, load, languages = true, extra, confirm, run }) {
  let groups;
  try {
    groups = (await load()).filter((g) => g.sections.length);
  } catch (e) {
    console.warn('[contents dialog]', e);
    toast(t('v2.berichte.dialog.failed'), { kind: 'error' });
    return;
  }
  if (!groups.length) {
    toast(t('v2.berichte.dialog.empty'), { kind: 'info' });
    return;
  }
  // The memory holds what was left out, so contents that arrive later are part of the report.
  const memory = store.ui(`contents.${key}`, () => ({ out: {}, lang: uiLang(), state: {} }));
  const outOf = (g) => (memory.out[g.id] ||= []);
  const isOn = (g, id) => !outOf(g).includes(id);
  const chosenOf = (g) => g.sections.filter((s) => isOn(g, s.id)).map((s) => s.id);

  const error = h('p', { class: 'field-err', role: 'alert' });
  const groupNode = (g) => {
    const boxes = g.sections.map((s) => {
      const input = h('input', {
        type: 'checkbox',
        name: `contents-${g.id}`,
        value: s.id,
        checked: isOn(g, s.id),
        onchange: (e) => {
          memory.out[g.id] = e.target.checked
            ? outOf(g).filter((x) => x !== s.id)
            : [...outOf(g), s.id];
          update();
        },
      });
      return { input, node: h('label', { class: 'check' }, input, h('span', {}, s.label)) };
    });
    const all = h('button', {
      class: 'linkbtn',
      type: 'button',
      onclick: () => {
        const on = chosenOf(g).length !== g.sections.length;
        memory.out[g.id] = on ? [] : g.sections.map((s) => s.id);
        for (const { input } of boxes) input.checked = on;
        update();
      },
    });
    const update = () => {
      error.textContent = '';
      all.textContent = t(
        chosenOf(g).length === g.sections.length
          ? 'v2.berichte.dialog.none'
          : 'v2.berichte.dialog.all',
      );
    };
    update();
    return h(
      'fieldset',
      { class: 'stack-s ct-group', 'data-contents': g.id },
      h(
        'legend',
        {},
        groups.length > 1
          ? t('v2.berichte.dialog.contentsOf', { module: g.label })
          : t('v2.berichte.dialog.contents'),
      ),
      h('div', { class: 'ct-list' }, boxes.map((b) => b.node)),
      h('div', {}, all),
    );
  };
  const languageNode = () =>
    h(
      'fieldset',
      { class: 'stack-s' },
      h('legend', {}, t('v2.berichte.dialog.language')),
      h(
        'div',
        { class: 'row' },
        [
          ['de', t('v2.risiko.exp.german')],
          ['en', t('v2.risiko.exp.english')],
        ].map(([value, label]) =>
          h(
            'label',
            { class: 'check' },
            h('input', {
              type: 'radio',
              name: 'contents-lang',
              value,
              checked: memory.lang === value,
              onchange: () => {
                memory.lang = value;
              },
            }),
            h('span', {}, label),
          ),
        ),
      ),
    );

  dialog({
    title,
    sub: sub || t('v2.berichte.dialog.sub'),
    body: h(
      'div',
      { class: 'stack' },
      groups.map(groupNode),
      extra ? extra(memory.state) : null,
      languages ? languageNode() : null,
      error,
    ),
    actions: [
      { label: t('v2.risiko.action.cancel') },
      {
        label: confirm,
        primary: true,
        run: () => {
          const chosen = {};
          for (const g of groups) {
            const ids = chosenOf(g);
            if (ids.length) chosen[g.id] = ids.length === g.sections.length ? null : ids;
          }
          if (!Object.keys(chosen).length) {
            error.textContent = t('v2.berichte.dialog.required');
            return false;
          }
          run({ lang: languages ? memory.lang : uiLang(), chosen, state: memory.state });
          return true;
        },
      },
    ],
  });
}
