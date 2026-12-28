/**
 * @file utils/calendar-day.js
 * Texts can hold a date the calendar does not have ("2026-31-12", "31.09.2026"). Every rule that rewrites
 * dates inside a text asks here first and leaves such a date as written.
 */

/**
 * @param {number} year four digits
 * @param {number} month 1-12
 * @param {number} day 1-31
 */
export const isCalendarDay = (year, month, day) =>
  // Day 0 of the next month is the last day of this one.
  month >= 1 && month <= 12 && day >= 1 && day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
