// DSGVO-Check · plausibility notes between sections (pure, DOM-free, node-testable).
// A note names two (or three) answers that cannot both hold by the wording of the questions
// themselves. Notes are hints only: they never block, never change an answer and never enter the
// DPIA threshold assessment (the engine does not read them).
//
// Rule shape: every question in `no` is answered "no" while the question in `yes` is answered
// "yes". Only rules whose contradiction follows from the question texts are listed:
//   - daten-1 asks for special categories and names biometric and genetic data (Art. 9(1)).
//   - daten-2 asks for data on criminal convictions or offences (Art. 10).
//   - daten-3 asks for vulnerable data subjects and names employees.
//   - The DSK must-list items 1, 2, 15, 16 and 17 name biometric, genetic, Art. 9 or Art. 9/10
//     data in their title; item 8 names employee conduct.
//   - The WP248 criterion 7 uses the wording of daten-3, criterion 2 the wording of rechte-4.
//   - dsfa-3b asks whether public areas are monitored on a large scale.
// Large scale (daten-4 against WP248 criterion 5) is not listed: the engine already reports that
// pair as its own checkpoint ("large-scale-inconsistent").
// The opposite direction (base question "yes", WP248 criterion "no") is no contradiction to report:
// the engine derives the criterion from the base answer and shows it as derived.
export const PLAUSIBILITY_RULES = Object.freeze([
  { id: 'art9-biometric', no: ['daten-1'], yes: 'dsfa-muss-1' },
  { id: 'art9-genetic', no: ['daten-1'], yes: 'dsfa-muss-2' },
  { id: 'art9-anonymisation', no: ['daten-1'], yes: 'dsfa-muss-15' },
  { id: 'art9-10-sensors', no: ['daten-1', 'daten-2'], yes: 'dsfa-muss-16' },
  { id: 'art9-10-performance', no: ['daten-1', 'daten-2'], yes: 'dsfa-muss-17' },
  { id: 'vulnerable-employees', no: ['daten-3'], yes: 'dsfa-muss-8' },
  { id: 'vulnerable-wp248', no: ['daten-3'], yes: 'dsfa-7' },
  { id: 'automated-decision-wp248', no: ['rechte-4', 'rechte-4c'], yes: 'dsfa-2' },
  { id: 'public-area-scale', no: ['daten-4'], yes: 'dsfa-3b' },
]);

// The same for the system profile: the questions in `no` are answered "no" while the profile names one
// of the listed groups or purposes. Only entries whose own description or legal note says so:
//   - persons in training and knowledge data, persons depicted in content: their data are personal data.
//   - minors, vulnerable persons, affected workers: daten-3 names children, employees and other groups.
//   - biometric identification: daten-1 names biometric data.
export const PROFILE_PLAUSIBILITY_RULES = Object.freeze([
  { id: 'profile-persons', no: ['scope-1'], axis: 'users', values: ['dataSubjectsTraining', 'depictedPersons'] },
  { id: 'profile-vulnerable', no: ['daten-3'], axis: 'users', values: ['minors', 'vulnerable', 'affectedWorkers'] },
  { id: 'profile-biometric', no: ['daten-1'], axis: 'purpose', values: ['biometricId'] },
]);

/**
 * Rules that fire for the given flat answers.
 *
 * @param {Object<string, *>} flat question id -> raw answer
 * @param {(qid: string) => boolean} [isActive] whether a question currently applies; answers of
 *   questions that do not apply (stale answers) never raise a note
 * @param {{ users?: string[], purpose?: string[] }} [profile] system profile of the assessment
 * @returns {Array<{ id: string, no: string[], yes?: string, profile?: string[] }>} `profile`: text keys
 *   of the entries of the system profile that do not fit
 */
export function plausibilityFindings(flat, isActive = () => true, profile = null) {
  const answers = flat && typeof flat === 'object' ? flat : {};
  const denied = (rule) => rule.no.every((qid) => answers[qid] === 'no' && isActive(qid));
  const named = (rule) =>
    (Array.isArray(profile?.[rule.axis]) ? profile[rule.axis] : []).filter((v) => rule.values.includes(v));
  return [
    ...PLAUSIBILITY_RULES.filter(
      (rule) => answers[rule.yes] === 'yes' && isActive(rule.yes) && denied(rule),
    ).map((rule) => ({ id: rule.id, no: [...rule.no], yes: rule.yes })),
    ...PROFILE_PLAUSIBILITY_RULES.filter((rule) => denied(rule) && named(rule).length).map((rule) => ({
      id: rule.id,
      no: [...rule.no],
      profile: named(rule).map((v) => `systemProfile.${rule.axis}.${v}`),
    })),
  ];
}

/** Question ids a finding refers to (base questions first). */
export const findingQuestions = (finding) => [...finding.no, finding.yes].filter(Boolean);
