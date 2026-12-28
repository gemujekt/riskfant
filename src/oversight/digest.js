// Fingerprint of plain data, for recognizing a change. It is no proof of origin.
import { visibleGdprAnswers } from '../data/dsgvo/visible-answers.js';

/** JSON with sorted keys: equal data has equal text, whatever order it was entered in. */
const canonical = (value) =>
  JSON.stringify(value ?? null, (_, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1)))
      : v,
  );

/** FNV-1a (64 bit) over data, as 16 hexadecimal digits. */
export function digest(value) {
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(canonical(value)))
    h = ((h ^ BigInt(byte)) * 0x100000001b3n) & 0xffffffffffffffffn;
  return h.toString(16).padStart(16, '0');
}

// The context of the EU AI Act Check also holds the day and the legal state of its last evaluation. They
// move on without any entry, so only what a person answered counts.
const PRODUCT_LAW_ANSWERS = [
  'selectedLawIds',
  'relationship',
  'safetyFunction',
  'failureEndangersHealthSafety',
  'thirdPartyAssessmentReason',
];
const PROFILE_ANSWERS = ['arch', 'purpose', 'users', 'roles', 'phase'];
/** Fingerprints of the answers in the legal checks and the system profile: { euAiAct, gdpr, system }. */
export const legalAnswers = (doc) => ({
  euAiAct: digest([
    doc?.euAiAct?.answers,
    PRODUCT_LAW_ANSWERS.map((key) => doc?.euAiAct?.productLawContext?.[key] ?? null),
  ]),
  // An answer whose question is no longer asked does not count.
  gdpr: digest(visibleGdprAnswers(doc?.gdpr?.answers || {})),
  system: digest(
    PROFILE_ANSWERS.map((axis) => {
      const value = doc?.project?.systemProfile?.[axis] ?? null;
      return Array.isArray(value) ? [...value].sort() : value;
    }),
  ),
});
