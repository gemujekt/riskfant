/**
 * @file core/calendar.js
 * Calendar days at the place where the application runs. A plain day ("2026-12-25", for example a due
 * date) belongs to no time zone. Date reads it as midnight UTC, which west of UTC is still the day
 * before; a point in time ("2026-12-25T07:30:00Z") reads as the local day.
 */

const PLAIN_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const plainDay = (value) => (typeof value === 'string' ? PLAIN_DAY.exec(value.trim()) : null);
const two = (n) => String(n).padStart(2, '0');

/** Date of a stored value to format in local time; invalid for an unreadable value. */
export const localDate = (value) =>
  new Date(plainDay(value) ? `${value.trim()}T00:00:00` : value);

/** Epoch ms at which a plain day has ended here, NaN for any other value. */
export function endOfLocalDay(day) {
  const match = plainDay(day);
  if (!match) return NaN;
  const [, year, month, date] = match.map(Number);
  return new Date(year, month - 1, date + 1).getTime();
}

/** Local day of a stored value as YYYY-MM-DD, '' for an unreadable value. */
export function localDay(value) {
  const date = localDate(value);
  return Number.isNaN(date.getTime())
    ? ''
    : `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}
