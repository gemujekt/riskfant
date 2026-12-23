/**
 * Start date of the registration duty when an Annex III system is not high-risk under Art. 6(3).
 * Art. 113 does not settle whether Art. 49(2) applies since 2 August 2026 or from 2 December 2027,
 * so the application states the date as open and never derives a deadline from it.
 */

export const START_DATE_OPEN_STATUS = 'startDateOpen';
export const ANNEX_III_EXCEPTION_DEADLINE_KEY = 'annexIIIExceptionStartOpen';

const LABEL_EN = 'Start date open';
const LABEL_DE = 'Geltungsbeginn offen';

export const ANNEX_III_EXCEPTION_START_NOTE_EN =
  'The registration obligation in Art. 49(2) is not mentioned in the postponement to 2 December 2027. It is unclear whether it has applied since 2 August 2026 or applies only from 2 December 2027. Seek legal advice on the date for your case.';
export const ANNEX_III_EXCEPTION_START_NOTE_DE =
  'Die Registrierungspflicht nach Art. 49 Abs. 2 ist in der Verschiebung auf den 2. Dezember 2027 nicht genannt. Ob sie seit dem 2. August 2026 oder erst ab dem 2. Dezember 2027 gilt, ist nicht geklärt. Lassen Sie den Termin für Ihren Fall rechtlich prüfen.';

export const START_DATE_OPEN_LABELS = Object.freeze({ labelEn: LABEL_EN, labelDe: LABEL_DE });

export const ANNEX_III_EXCEPTION_CALENDAR_ENTRY = Object.freeze({
  date: null,
  labelEn: LABEL_EN,
  labelDe: LABEL_DE,
  status: START_DATE_OPEN_STATUS,
  basis: ANNEX_III_EXCEPTION_START_NOTE_EN,
  basisDe: ANNEX_III_EXCEPTION_START_NOTE_DE,
  scope: ['notifyNCA'],
  sourceRefs: ['eu-ai-act-2024-1689', 'eu-ai-act-art-113', 'eu-ai-act-digital-omnibus-oj'],
  reviewStatus: 'start-date-open',
  statutoryBaseline: null,
});
