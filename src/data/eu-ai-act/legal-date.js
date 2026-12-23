/** EU legal calendar dates use the Europe/Brussels civil day, not UTC slicing. */

export const EU_AI_ACT_ASSESSMENT_TIME_ZONE = 'Europe/Brussels';

export function toEuAiActLegalCalendarDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const safeDate = Number.isFinite(date.getTime()) ? date : new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: EU_AI_ACT_ASSESSMENT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(safeDate);
  const read = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}
