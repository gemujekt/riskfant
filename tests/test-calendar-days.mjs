#!/usr/bin/env node
// A due date is a calendar day at the place of the user. The interface shows this day in every time
// zone, a measure is overdue once the day has ended here, and the field-mapped export cuts the local
// day out of a point in time. Points in time keep reading as local time.
import assert from 'node:assert/strict';
import './helpers/interface-modules.mjs';

const { setLanguage } = await import('../src/core/i18n.js');
const { fmtDate } = await import('../src/ui-v2/lib/dom.js');
const { isOverdue } = await import('../src/measures/measure-model.js');
const { computeMeasuresSummary } = await import('../src/portfolio/progress-extract.js');
const { TRANSFORMS } = await import('../src/export/mapping-profile-engine.js');

const measure = { status: 'open', dueDate: '2026-12-26' };
const overdueAt = (stamp) => {
  const now = Date.parse(stamp);
  const counted = computeMeasuresSummary({ measures: { items: [measure] } }, now).overdue === 1;
  assert.equal(counted, isOverdue(measure, now), `portfolio and register at ${stamp}`);
  return counted;
};

// Zone, a stamp of the due day in the evening, a stamp shortly after midnight, day of 07:30 UTC.
const CASES = [
  ['America/Los_Angeles', '2026-12-26T16:30:00-08:00', '2026-12-27T00:30:00-08:00', '2026-12-25'],
  ['America/New_York', '2026-12-26T19:30:00-05:00', '2026-12-27T00:30:00-05:00', '2026-12-26'],
  ['Europe/Berlin', '2026-12-26T23:30:00+01:00', '2026-12-27T00:30:00+01:00', '2026-12-26'],
  ['Pacific/Auckland', '2026-12-26T23:30:00+13:00', '2026-12-27T00:30:00+13:00', '2026-12-26'],
];
for (const [zone, evening, nextDay, stampDay] of CASES) {
  process.env.TZ = zone;
  setLanguage('en');
  assert.equal(fmtDate('2026-12-26').replace(/\s/g, ' '), 'Dec 26, 2026', zone);
  setLanguage('de');
  assert.equal(fmtDate('2026-12-26'), '26.12.2026', zone);
  const stamp = '2026-12-26T07:30:00.000Z';
  assert.equal(fmtDate(stamp), stampDay.split('-').reverse().join('.'), zone);

  assert.equal(overdueAt(evening), false, `${zone}, evening of the due day`);
  assert.equal(overdueAt(nextDay), true, `${zone}, after the due day`);

  assert.equal(TRANSFORMS.dateOnly.apply(stamp), stampDay, zone);
  assert.equal(TRANSFORMS.dateOnly.apply('2026-12-26'), '2026-12-26', zone);
}
for (const dueDate of ['', undefined, 'soon'])
  assert.equal(isOverdue({ status: 'open', dueDate }, Date.now()), false);
assert.equal(isOverdue({ status: 'verified', dueDate: '2020-01-01' }, Date.now()), false);
assert.equal(TRANSFORMS.dateOnly.apply('soon'), 'soon');
// A day the calendar does not have stays as written; it is not moved into the next month.
for (const impossible of ['2026-02-30', '2026-31-12']) {
  assert.equal(fmtDate(impossible), impossible);
  assert.equal(isOverdue({ status: 'open', dueDate: impossible }, Date.parse('2030-01-01')), false);
}
console.log('Calendar days in four time zones: ok');
process.exit(0);
