/**
 * @file US spelling of the English texts.
 * @module src/utils/us-spelling
 *
 * The interface and the reports show English in US spelling. Source texts in British spelling are
 * converted where they are shown: by the text rules of the interface (ui-v2/lib/dom.js) and of the
 * exports (export/export-text-rules.js, export/tabular-text.js). Those rules also keep the input of
 * the user (core/verbatim-text.js); this module keeps German text, official titles and proper names.
 * Machine-readable files carry the source texts unchanged.
 */

// -ise/-isation stems, with an optional prefix ("unauthorised", "reorganise").
const STEMS =
  'organis|authoris|recognis|prioritis|categoris|harmonis|minimis|maximis|optimis|summaris|visualis|normalis|characteris|anonymis|pseudonymis|standardis|utilis|finalis|materialis|jeopardis|legalis|memoris|customis|digitalis|centralis|modernis|penalis|realis|specialis|stabilis|synchronis|initialis|serialis|localis|personalis|rationalis|sanitis|neutralis|monetis|itemis|operationalis|contextualis|criticis|apologis|capitalis|familiaris|symbolis|criminalis|mobilis|randomis|equalis|formalis|publicis|polaris|homogenis|emphasis(?=e|ing)|analys(?=ed?\\b|ing\\b)';
const anyCase = (list) =>
  list
    .split('|')
    .map((word) => `[${word[0].toUpperCase()}${word[0]}]${word.slice(1)}`)
    .join('|');
const BRITISH_IS = new RegExp(
  `\\b((?:[Uu]n|[Rr]e|[Dd]e|[Pp]re|[Nn]on-)?(?:${anyCase(STEMS)}))(e|es|ed|ing|ation|ations|ational|ationally|er|ers|able|ably)\\b`,
  'g',
);
// "analyses" is the plural of "analysis" in both spellings; as a verb it reads "analyzes". The verb is
// recognised by the words around it in the texts of the product.
const VERB_ANALYSES =
  /(\b(?:(?:identifies|recogni[sz]es|documents|questions) and|AI) )analyses\b|\banalyses(?= and addresses\b)/g;
// Whole words (with simple endings) that differ between British and US spelling.
const US = {
  behaviour: 'behavior',
  misbehaviour: 'misbehavior',
  catalogue: 'catalog',
  licence: 'license',
  centre: 'center',
  colour: 'color',
  programme: 'program',
  favour: 'favor',
  honour: 'honor',
  labour: 'labor',
  endeavour: 'endeavor',
  rigour: 'rigor',
  vigour: 'vigor',
  humour: 'humor',
  neighbour: 'neighbor',
  harbour: 'harbor',
  defence: 'defense',
  offence: 'offense',
  pretence: 'pretense',
  artefact: 'artifact',
  grey: 'gray',
  practise: 'practice',
  practised: 'practiced',
  practising: 'practicing',
  judgement: 'judgment',
  acknowledgement: 'acknowledgment',
  labelling: 'labeling',
  labelled: 'labeled',
  unlabelled: 'unlabeled',
  mislabelled: 'mislabeled',
  labeller: 'labeler',
  modelling: 'modeling',
  modelled: 'modeled',
  travelling: 'traveling',
  trialled: 'trialed',
  counselling: 'counseling',
  cancelled: 'canceled',
  cancelling: 'canceling',
  fulfil: 'fulfill',
  fulfilment: 'fulfillment',
  enrol: 'enroll',
  enrolment: 'enrollment',
  instalment: 'installment',
  ageing: 'aging',
  favourable: 'favorable',
  unfavourable: 'unfavorable',
  favourite: 'favorite',
  sceptical: 'skeptical',
  'trade-mark': 'trademark',
};
const BRITISH_WORD = new RegExp(`\\b(${anyCase(Object.keys(US).join('|'))})(s|al|ed|ing|less)?\\b`, 'g');

// Official titles and proper names stay as published; tests/test-us-spelling.mjs checks the titles
// of the reference data against this list.
const OFFICIAL = new RegExp(
  [
    "Controls to limit the effects of unwanted behaviour",
    'Governance and organisation',
    "Monitor the system's behaviour",
    'Specified systemic risk: Cyber offence',
    'Unlawful processing of special categories of personal data and data relating to criminal convictions and offences in training data',
    'Guidelines 02/2026 on anonymisation',
    'Organisation for Economic Co-operation and Development',
    'International Labour Organi[sz]ation',
  ].join('|'),
  'gi',
);

const GERMAN_WORDS =
  /\b(der|die|das|und|nicht|ist|mit|für|eine?|wird|werden|oder|auf|bei|noch|keine|nach|den|dem|des|zu|von|im)\b/g;
/**
 * German text (own data, catalog quotes): two German function words, or an umlaut together with one.
 * A single German term inside an English sentence does not make it German.
 */
export function looksGerman(text) {
  const n = (text.match(GERMAN_WORDS) || []).length;
  return n >= 2 || (n >= 1 && /[äöüÄÖÜß]/.test(text));
}

const convert = (text) =>
  text
    .replace(VERB_ANALYSES, (m, before = '') => `${before}analyzes`)
    .replace(BRITISH_IS, (m, stem, ending) => `${stem.slice(0, -1)}z${ending}`)
    .replace(BRITISH_WORD, (m, word, ending) => {
      const us = US[word.toLowerCase()];
      const first = word[0] === word[0].toUpperCase() ? us[0].toUpperCase() : us[0];
      return first + us.slice(1) + (ending || '');
    });

/** True when the text holds a word in British spelling. Fast check in front of the rules. */
export function hasBritishSpelling(text) {
  return [BRITISH_IS, BRITISH_WORD, VERB_ANALYSES].some((pattern) => text.search(pattern) >= 0);
}

/** Replaces each word in British spelling by the result of `replace(word)`. */
export const replaceBritishWords = (text, replace) =>
  text.replace(BRITISH_IS, (m) => replace(m)).replace(BRITISH_WORD, (m) => replace(m));

function convertAroundTitles(text) {
  if (looksGerman(text)) return text;
  let out = '';
  let at = 0;
  for (const title of text.matchAll(OFFICIAL)) {
    out += convert(text.slice(at, title.index)) + title[0];
    at = title.index + title[0].length;
  }
  return out + convert(text.slice(at));
}

/**
 * The English text in US spelling. A quoted passage is judged on its own, so the German title of a
 * source inside an English sentence stays as it is and the sentence around it is converted.
 */
export function usSpelling(text) {
  if (!hasBritishSpelling(text)) return text;
  const parts = text.split(/(\u201c[^\u201c\u201d]*\u201d)/);
  const around = parts.filter((_, i) => i % 2 === 0).join(' ');
  if (looksGerman(around)) return text;
  return parts.map(convertAroundTitles).join('');
}
