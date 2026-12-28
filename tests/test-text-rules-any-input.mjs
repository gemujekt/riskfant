#!/usr/bin/env node
// The text rules of the interface run over every text of the open assessment when the application
// starts (src/core/verbatim-text.js). No input may stop them: a day the calendar does not have stays as
// written, in the interface and in the reports; a failing rule leaves the text as it is; a text full of
// dates needs no more date formatters than a short one.
import assert from 'node:assert/strict';
import { setLanguage } from '../src/core/i18n.js';
import { createVerbatimGuard, registerVerbatimSource } from '../src/core/verbatim-text.js';
import { exportText } from '../src/export/export-text-rules.js';
import { normalizeExportText } from '../src/export/tabular-text.js';
import { noDots } from '../src/ui-v2/lib/dom.js';

// West of UTC, where a day read as midnight UTC would be the day before.
const START_ZONE = 'America/Los_Angeles';
process.env.TZ = START_ZONE;

let failures = 0;
const check = (label, fn) => {
  try {
    fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures += 1;
    console.log(`FAIL ${label}\n     ${String(e.message).split('\n').join('\n     ')}`);
  }
};
const plain = (s) => noDots(s).replace(/\u00a0/g, ' ');

// Swapped day and month, days past the end of a month, a day or month 0, 29 February outside a leap year.
const IMPOSSIBLE = [
  '2026-31-12',
  '2026-13-05',
  '12.31.2026',
  '2026-00-17',
  '2026-04-00',
  '31.09.2026',
  '2026-02-30',
  '2026-02-29',
  '29.02.2026',
  '2099-99-99',
];

for (const lang of ['de', 'en']) {
  setLanguage(lang);
  check(`${lang}: a day the calendar does not have stays as written`, () => {
    for (const date of IMPOSSIBLE)
      for (const text of [date, `Audit ${date}`, `Pentest ${date}, Review ${date}.`])
        assert.equal(plain(text), text);
  });
}
check('real days still follow the date format of the interface', () => {
  setLanguage('de');
  assert.equal(plain('Audit 2026-12-31'), 'Audit 31.12.2026');
  assert.equal(plain('Audit 2028-02-29'), 'Audit 29.02.2028');
  setLanguage('en');
  assert.equal(plain('Audit 31.12.2026'), 'Audit Dec 31, 2026');
  assert.equal(plain('Audit 2028-02-29, 2026-31-12'), 'Audit Feb 29, 2028, 2026-31-12');
});

check('a date keeps its day when the time zone of the computer changes while the tab is open', () => {
  setLanguage('de');
  for (const zone of ['Asia/Singapore', 'Pacific/Kiritimati', START_ZONE]) {
    process.env.TZ = zone;
    assert.equal(plain('Audit 2026-12-31'), 'Audit 31.12.2026', zone);
  }
});

// A text that is nothing but a date is a value, so the reports format it (core/verbatim-text.js).
check('reports and tables leave a day the calendar does not have as written', () => {
  for (const lang of ['de', 'en'])
    for (const date of [...IMPOSSIBLE, '2026-31-12 10:00', '2026-31-12T10:00:00Z', '2026-02-30T00:00:00Z', '2026-12-31T25:00:00Z']) {
      assert.equal(exportText(date, lang), date);
      assert.equal(normalizeExportText(date, lang), date);
    }
  assert.equal(exportText('2026-12-31', 'de'), '31. Dezember 2026');
  assert.equal(exportText('31.12.2026', 'en'), '31 December 2026');
  assert.equal(normalizeExportText('2026-12-31', 'de'), '31.12.2026');
  assert.equal(normalizeExportText('2028-02-29', 'en'), '29/02/2028');
});

// The start of the application: the guard reads the documents, then the first text is shown.
check('an impossible day in a stored text does not stop any text of the interface', () => {
  const release = registerVerbatimSource(() => [
    { assessments: { 1: { begruendung: 'Pentest abgenommen am 2026-31-12' } }, system: { desc: 'Go-Live 12.31.2026' } },
  ]);
  try {
    setLanguage('de');
    assert.equal(noDots('Eins, zwei — drei'), 'Eins, zwei, drei');
    assert.equal(noDots('Pentest abgenommen am 2026-31-12'), 'Pentest abgenommen am 2026-31-12');
  } finally {
    release();
  }
});

check('a failing rule leaves the text as it is and the other texts follow the rules', () => {
  const release = registerVerbatimSource(() => [{ note: 'broken - input', other: 'a - b' }]);
  const rule = (text) => {
    if (text.includes('broken')) throw new RangeError('rule failed');
    return text.replaceAll(' - ', ', ');
  };
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args.map(String).join(' '));
  try {
    const guard = createVerbatimGuard((text) => rule(text) !== text);
    assert.equal(guard.run('x - y', rule), 'x, y');
    assert.equal(guard.run('a - b', rule), 'a - b', 'user input stays word for word');
    assert.equal(guard.run('broken - text', rule), 'broken - text');
    assert.equal(guard.seal('x - y'), 'x - y');
    assert.notEqual(guard.seal('broken - input'), 'broken - input', 'input a rule fails on is protected as well');
    assert.equal(warnings.length, 1, 'the failure is reported once');
    assert.ok(!/broken|input/.test(warnings[0]), 'without the text of the user');
  } finally {
    console.warn = warn;
    release();
  }
});

check('100,000 dates need no more than one formatter for each language', () => {
  const Original = Intl.DateTimeFormat;
  let created = 0;
  Intl.DateTimeFormat = class extends Original {
    constructor(...args) {
      super(...args);
      created += 1;
    }
  };
  try {
    setLanguage('en');
    const out = noDots('Audit 2026-01-01 '.repeat(100_000));
    assert.equal(out.slice(0, 18).replace(/\u00a0/g, ' '), 'Audit Jan 1, 2026 ');
  } finally {
    Intl.DateTimeFormat = Original;
  }
  assert.ok(created <= 2, `${created} formatters`);
});

console.log(failures ? `\n${failures} checks failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
