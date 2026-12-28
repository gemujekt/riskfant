// Multi-line field whose text belongs to the open assessment. Every input is stored at once, without
// drawing the view again; leaving the field tells the views that show something derived from the text.
// A field that stores only when it is left loses its text when the page closes with the cursor in it.
import { h } from './dom.js';
import { store } from './store.js';

/**
 * @param {object} options any attribute of the field, and
 * @param {string} options.value stored text
 * @param {string} options.path document path the text belongs to
 * @param {(text: string) => void} options.write stores the text silently (store option `silent`)
 */
export function storedTextArea({ value, path, write, ...attrs }) {
  return h(
    'textarea',
    {
      class: 'input',
      ...attrs,
      oninput: (e) => write(e.target.value),
      // The next field has the focus only after this event. A view drawn before would take it away.
      onchange: () => setTimeout(() => store.emit({ type: 'doc', path }), 0),
    },
    value || '',
  );
}
