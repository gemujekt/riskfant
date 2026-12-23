// User input in the interface stays word for word (core/verbatim-text.js). The store registers its
// documents itself; this module adds what is not (yet) part of a document: text typed into a form or
// dialog that is still open. Copies of dictionary texts in a document follow the rules of the interface.
import { registerVerbatimSource, invalidateVerbatimTexts, setProductTextLookup } from '../../core/verbatim-text.js';
import { typesetMessages } from '../../i18n/ui-v2/typography.js';
import de from '../../i18n/de.js';
import en from '../../i18n/en.js';
import { UI_V2_MESSAGES } from '../../i18n/ui-v2.js';

const MAX_DRAFTS = 40;
const drafts = new Map();
let dictionary = null;

function isDictionaryText(text) {
  if (!dictionary) {
    dictionary = new Set();
    for (const map of [de, en, UI_V2_MESSAGES.de, UI_V2_MESSAGES.en])
      for (const value of Object.values(typesetMessages(map)))
        if (typeof value === 'string') dictionary.add(value);
  }
  return dictionary.has(text);
}

/** A text that a view shows before it is part of the document (preview of a file, typed name). */
export function keepVerbatim(key, value) {
  drafts.delete(key);
  if (value) drafts.set(key, value);
  while (drafts.size > MAX_DRAFTS) drafts.delete(drafts.keys().next().value);
  invalidateVerbatimTexts(value);
}

let installed = false;
export function installUserTextTracking() {
  if (installed) return;
  installed = true;
  setProductTextLookup(isDictionaryText);
  registerVerbatimSource(() => [...drafts.values()]);
  document.addEventListener(
    'input',
    (e) => {
      const el = e.target;
      if (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && el.type === 'text'))
        keepVerbatim(el, el.value);
    },
    true,
  );
}
