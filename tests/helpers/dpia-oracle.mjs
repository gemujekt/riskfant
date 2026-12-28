/**
 * tests/helpers/dpia-oracle.mjs
 *
 * Expected result of the DPIA review, written from the texts and not from the implementation:
 *   Art. 35(3)(a) GDPR  systematic and extensive evaluation of personal aspects based on automated
 *                       processing, on which decisions with legal or similarly significant effects
 *                       are based
 *   Art. 35(3)(b) GDPR  processing on a large scale of special categories (Art. 9(1)) or of data on
 *                       criminal convictions and offences (Art. 10)
 *   Art. 35(3)(c) GDPR  systematic monitoring of a publicly accessible area on a large scale
 *   Art. 35(1), 36(1)   a high risk is likely, or remains according to the DPIA
 *   Art. 35(4)          the list of the supervisory authority names the processing
 *   WP 248 rev.01       two of the nine criteria: a DPIA in most cases
 *   docs/REGULATION.md  weighted value of a single criterion (product heuristic): 3 or more, or
 *                       special categories, recommends a DPIA
 *
 * A case holds, or could still hold: `holds` reads the answers "yes", `possible` also the missing
 * ones. No obligation is established only where no missing answer could bring one.
 */
const WEIGHT = { C1: 2, C2: 3, C3: 2, C4: 2, C5: 1, C6: 1, C7: 2, C8: 1, C9: 2 };
const LIST = Array.from({ length: 17 }, (_, i) => `dsfa-muss-${i + 1}`);

/** Strongest result while `is` tells whether an answer is, or may become, "yes". */
function strongest(answers, is, bonus) {
  const criterion = (n) => is(`dsfa-${n}`);
  // The question on scores used by a third party follows a denied automated decision.
  const automated =
    criterion(2) || is('rechte-4') || (answers['rechte-4'] === 'no' && is('rechte-4c'));
  const largeScale = criterion(5) || is('daten-4');
  const special = is('daten-1') || is('daten-2');
  const met = [
    criterion(1) && 'C1',
    automated && 'C2',
    criterion(3) && 'C3',
    (criterion(4) || special) && 'C4',
    largeScale && 'C5',
    criterion(6) && 'C6',
    (criterion(7) || is('daten-3')) && 'C7',
    criterion(8) && 'C8',
    criterion(9) && 'C9',
  ].filter(Boolean);
  const germanList =
    answers['scope-sector-type'] === 'non-public' && answers['scope-jurisdiction-country'] === 'de';
  const listed = germanList && LIST.some(is);

  const caseA = criterion(1) && (automated || is('dsfa-1b'));
  const caseB = special && largeScale;
  const caseC = criterion(3) && is('dsfa-3b');
  // Stated once, it counts whatever asked for it; while open, only where it is asked.
  const highRisk = answers['dsfa-10'] === 'yes' || ((met.length > 0 || listed) && is('dsfa-10'));
  if (caseA || caseB || caseC || highRisk || listed) return 'required';
  if (met.length >= 2) return 'presumed-required';
  const value = met.reduce((sum, id) => sum + WEIGHT[id] + (bonus[id] || 0), 0);
  return value >= 3 || special ? 'recommended' : 'none';
}

/**
 * @param {Record<string, string|undefined>} answers
 * @param {Record<string, number>} [bonus] weights the stated industry adds
 * @returns {'required'|'presumed-required'|'recommended'|'review-required'|'not-required'}
 */
export function expectedDpiaStatus(answers, bonus = {}) {
  const missing = (id) => answers[id] === undefined || answers[id] === 'unclear';
  // "Not applicable" is no answer to the question whether decisions are based on the evaluation.
  const open = (id) => missing(id) || (id === 'dsfa-1b' && answers[id] === 'na');
  const holds = strongest(answers, (id) => answers[id] === 'yes', bonus);
  if (holds !== 'none') return holds;
  // Without an industry its strongest addition counts as possible (two points).
  const anyBonus = missing('scope-industry')
    ? Object.fromEntries(Object.keys(WEIGHT).map((id) => [id, 2]))
    : bonus;
  const possible = strongest(answers, (id) => answers[id] === 'yes' || open(id), anyBonus);
  const listOfAnotherAuthority =
    answers['scope-sector-type'] !== 'non-public' || answers['scope-jurisdiction-country'] !== 'de';
  return possible !== 'none' || listOfAnotherAuthority ? 'review-required' : 'not-required';
}
