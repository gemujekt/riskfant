/**
 * @file core/calendar.js
 * Calendar days at the place where the application runs. A plain day ("2026-12-25", for example a due
 * date) belongs to no time zone. Date reads it as midnight UTC, which west of UTC is still the day
 * before; a point in time ("2026-12-25T07:30:00Z") reads as the local day. A day the calendar does not
 * have ("2026-02-30") is unreadable: Date would move it into the next month.
 */

import { isCalendarDay } from '../utils/calendar-day.js';

const PLAIN_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
/** [year, month, day] of a plain day, null for any other value. */
const plainDay = (value) =>
  (typeof value === 'string' && PLAIN_DAY.exec(value.trim())?.slice(1).map(Number)) || null;
const two = (n) => String(n).padStart(2, '0');

/** Date of a stored value to format in local time; invalid for an unreadable value. */
export function localDate(value) {
  const day = plainDay(value);
  if (!day) return new Date(value);
  return new Date(isCalendarDay(...day) ? `${value.trim()}T00:00:00` : NaN);
}

/** Epoch ms at which a plain day has ended here, NaN for any other value. */
export function endOfLocalDay(value) {
  const day = plainDay(value);
  if (!day || !isCalendarDay(...day)) return NaN;
  const [year, month, date] = day;
  return new Date(year, month - 1, date + 1).getTime();
}

/** Local day of a stored value as YYYY-MM-DD, '' for an unreadable value. */
export function localDay(value) {
  const date = localDate(value);
  return Number.isNaN(date.getTime())
    ? ''
    : `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
