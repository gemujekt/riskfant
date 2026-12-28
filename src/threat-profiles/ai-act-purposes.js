// Purposes of the system profile and the questions of the EU AI Act Check that ask about the same thing,
// as the info field of each purpose explains it (`legal` in src/i18n/system-profile-help.js). The links
// point to a question; the answer stays with the person. No DOM, no store.
import { SYSTEM_PROFILE_HELP } from '../i18n/system-profile-help.js';

const ANY = null; // any answer but "none"
// One entry per rule the info field names: { question: answers that take the purpose up }.
const LINKS = {
  directInteraction: [{ R4: ['interactNaturalPersons'] }],
  contentGeneration: [{ R4: ['syntheticContent', 'deepfake', 'publicInterestText'] }],
  decisionSupport: [{ HR4: ANY }],
  biometricId: [{ R3: ['biometricCategorisation', 'realTimeBiometrics'], HR4: ['biometrics'] }],
  emotionRecognition: [
    { R3: ['emotionRecognitionWork'], HR4: ['biometrics'] },
    { R4: ['emotionRecognition', 'emotionBiometric'] },
  ],
  safetyFunction: [{ HR1: ANY, HR2: ANY, HR4: ['criticalInfrastructure'] }],
};
const listOf = (value) => (Array.isArray(value) ? value : value == null ? [] : [value]);
const linkedPurposes = (profile) => listOf(profile?.purpose).filter((id) => LINKS[id]);
const takesUp = (wanted, answer) =>
  listOf(answer).some((value) => (wanted === ANY ? value !== 'none' : wanted.includes(value)));

/** Purposes an open question concerns while the selection does not take them up. `offered`: its options. */
export function purposesForQuestion(profile, questionId, selection, offered) {
  return linkedPurposes(profile).filter((id) =>
    LINKS[id].some((rule) => {
      const wanted = rule[questionId];
      return wanted !== undefined && takesUp(wanted, offered) && !takesUp(wanted, selection);
    }),
  );
}

/** Purposes none of whose answered questions takes them up. A question that was not asked says nothing. */
export function purposesWithoutAnswer(profile, answers) {
  return linkedPurposes(profile).filter((id) =>
    LINKS[id].some((rule) => {
      const asked = Object.keys(rule).filter((question) => answers?.[question] !== undefined);
      return asked.length > 0 && !asked.some((question) => takesUp(rule[question], answers[question]));
    }),
  );
}

/** What the info field of a purpose says about the law. */
export const purposeLegalText = (id, lang) =>
  SYSTEM_PROFILE_HELP[lang === 'en' ? 'en' : 'de'].options[`purpose.${id}`]?.legal || '';
