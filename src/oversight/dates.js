// Calendar dates of the oversight block: plain "YYYY-MM-DD" strings in local time, compared as text.
import { isCalendarDay } from '../utils/calendar-day.js';

const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** True for a date that exists in the calendar ("2027-02-30" does not). */
export function isCalendarDate(value) {
  const m = DATE.exec(String(value ?? ''));
  if (!m) return false;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return y >= 1900 && y <= 2999 && isCalendarDay(y, mo, d);
}

/** Today in the time zone of the user. */
export function localToday(now = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
}

/** The day `days` later. */
export function addDays(date, days) {
  if (!isCalendarDate(date)) return '';
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The same day `months` later; the last day of the month when the day does not exist there. */
export function addMonths(date, months) {
  if (!isCalendarDate(date)) return '';
  const [y, m, d] = date.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + months, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10);
}
