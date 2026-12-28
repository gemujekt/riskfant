/**
 * tests/helpers/gdpr-answers.mjs
 *
 * A completely answered GDPR assessment without a gap: controller, private sector, Germany.
 */
const numbered = (prefix, count, value) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`${prefix}${i + 1}`, value]));

export const COMPLETE = Object.freeze({
  'scope-1': 'yes',
  'scope-2': 'yes',
  'scope-3': 'no',
  'scope-industry': 'none',
  'scope-sector-type': 'non-public',
  'scope-jurisdiction-country': 'de',
  'rolle-1': 'controller',
  'rolle-2': 'no',
  'rolle-3': 'yes',
  ...numbered('daten-', 4, 'no'),
  'daten-5': 'yes',
  'rechtsgrund-1': 'contract',
  'rechtsgrund-1-training': 'notApplicable',
  'rechtsgrund-1-output': 'notApplicable',
  'rechtsgrund-3': 'yes',
  'rechte-1': 'yes',
  'rechte-1b': 'yes',
  'rechte-2': 'yes',
  'rechte-2b': 'yes',
  'rechte-3': 'yes',
  'rechte-4': 'no',
  'rechte-4c': 'no',
  'tom-1': 'yes',
  'tom-1b': 'yes',
  'tom-2': 'yes',
  'tom-2b': 'yes',
  'tom-3': 'yes',
  'tom-4': 'yes',
  'avv-2': 'no',
  ...numbered('dsfa-', 9, 'no'),
  ...numbered('dsfa-muss-', 17, 'no'),
  'meldung-1': 'yes',
  'meldung-1b': 'yes',
  'meldung-2': 'yes',
  'meldung-3': 'yes',
  'nachweis-1': 'yes',
  'nachweis-1b': 'yes',
  'nachweis-2': 'yes',
  'nachweis-3': 'yes',
});

/** The questions asked once a DPIA can be indicated, answered with a complete DPIA. */
export const DPIA_IN_PLACE = Object.freeze({
  'dsfa-10': 'no',
  'dsfa-content-a': 'yes',
  'dsfa-content-b': 'yes',
  'dsfa-content-c': 'yes',
  'dsfa-content-d': 'yes',
  'dsfa-11': 'yes',
});

/** Health data with a stated exception (Art. 9(2)(h)). */
export const HEALTH = Object.freeze({
  'daten-1': 'yes',
  'daten-1a': 'healthData',
  'rechtsgrund-2': 'art9-2-h',
  'rechtsgrund-2c': 'yes',
});

/** The answers without the questions whose id matches. */
export const without = (answers, pattern) =>
  Object.fromEntries(Object.entries(answers).filter(([id]) => !pattern.test(id)));
