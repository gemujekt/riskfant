#!/usr/bin/env node
// Chapter "Threat chains" of the reports (src/ui-v2/lib/report-chapters.js): the same threats, order,
// words and numbers as the view, in the report language, and nothing about parts that were not used.
// Run: node tests/test-wirkungsketten-report.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';

// Modules of the interface register themselves with the window while they load.
const none = () =>
  new Proxy(function () {}, { get: (_, k) => (k === Symbol.toPrimitive ? () => '' : none()), set: () => true, apply: () => none() });
globalThis.document = none();
globalThis.window = globalThis;
globalThis.addEventListener = globalThis.dispatchEvent = () => {};
await import('../src/ui-v2/lib/report-chapters.js');
const { reportChapters } = await import('../src/export/report-chapters.js');
const { store } = await import('../src/ui-v2/lib/store.js');
const { chainState } = await import('../src/ui-v2/modules/wirkungsketten/data.js');

const ok = (name) => console.log('  ok', name);
const shipped = () => JSON.parse(fs.readFileSync(new URL('../src/data/threats/catalog.json', import.meta.url), 'utf8'));
const relevant = (...numbers) => store.set('assessments', Object.fromEntries(numbers.map((n) => [n, { relevant: true }])));
const chapter = (lang) => reportChapters(lang).find((c) => c.id === 'chains');
const table = (c, id) => c.tables.find((x) => x.id === id);
const labels = (c, id) => table(c, id).columns.map((x) => x.label);

{
  relevant();
  assert.equal(chapter('de'), undefined);
  relevant(13);
  assert.equal(chapter('de'), undefined);
  relevant(13, 10);
  assert.equal(chapter('de'), undefined, 'a threat with links to threats that are not relevant');
  ok('no chapter without a link between relevant threats');
}
{
  relevant(6, 20);
  const c = chapter('en');
  assert.deepEqual(c.tables.map((x) => x.id), ['relations'], 'a weak link is shown, but no starting point');
  assert.equal(table(c, 'relations').rows[0][2], 'Weak');
  assert.equal(c.lead.length, 1);
  ok('only weak links');
}
{
  relevant(10, 17, 20, 36, 37);
  for (const [lang, words] of [
    ['de', { residual: 'Restrisiko', direct: 'Direkt begünstigt', indirect: 'Mittelbar begünstigt', rated: 'Nicht bewertet', strong: 'Stark', register: 'Maßnahmen im Register', open: '1 offen', last: 'stehen am Ende' }],
    ['en', { residual: 'Residual risk', direct: 'Enables directly', indirect: 'Enables indirectly', rated: 'Not assessed', strong: 'Strong', register: 'Measures in the register', open: '1 open', last: 'come last' }],
  ]) {
    store.set('measures', { schemaVersion: 1, idCounter: 0, items: [] });
    const c = chapter(lang);
    const { chains } = chainState();
    const points = table(c, 'points');
    assert.deepEqual(labels(c, 'points').slice(2), [words.residual, words.direct, words.indirect], 'no column about an unused register');
    assert.deepEqual(
      points.rows.map((r) => [Number(r[0]), r[1].match(/^#(\d+) /)[1], Number(r[3]), Number(r[4])]),
      chains.leverage().map((x) => [x.rank, x.key, x.direct, x.indirect]),
    );
    assert.ok(points.rows.every((r) => r[2] === words.rated));
    assert.ok(c.lead.join(' ').includes(words.last), 'unrated threats are explained');
    const rows = table(c, 'relations').rows;
    assert.equal(rows.length, [...chainState().threats.values()].filter((x) => x.relevant).flatMap((x) => chains.chain(x.key).after).length);
    assert.ok(rows.some((r) => r[0].startsWith('#37 ') && r[1].startsWith('#10 ') && r[2] === words.strong && r[3].length > 20));
    for (const x of c.tables) {
      assert.equal(Math.round(x.columns.reduce((sum, y) => sum + y.width, 0)), 100);
      for (const row of x.rows) assert.equal(row.length, x.columns.length);
    }
    store.set('measures', { schemaVersion: 1, idCounter: 1, items: [{ id: 'MSR-001', title: 'Sandbox', status: 'open', links: [{ type: 'threat', threatId: 10 }] }] });
    const used = chapter(lang);
    assert.equal(labels(used, 'points').at(-1), words.register);
    assert.equal(table(used, 'points').rows.find((r) => r[1].startsWith('#10 ')).at(-1), words.open);
    assert.equal(Math.round(table(used, 'points').columns.reduce((sum, y) => sum + y.width, 0)), 100);
  }
  ok('order, numbers and words of the view in both languages');
}
{
  // Other threats under known identifiers: the reasons of the shipped catalogue do not belong to them.
  const own = shipped();
  for (const th of own.threats) {
    delete th.nameKey;
    th.name = `Own threat ${th.number}`;
  }
  store.set('threatCatalog', own);
  relevant(10, 20);
  assert.equal(labels(chapter('en'), 'relations').length, 3, 'no column for reasons that do not exist');
  store.set('threatCatalog', null);
  relevant(...shipped().threats.map((th) => th.number));
  assert.equal(table(chapter('de'), 'relations').rows.length, shipped().threats.flatMap((th) => th.relations.filter((r) => r.type === 'enables')).length);
  ok('own catalogue and every threat relevant');
}
console.log('test-wirkungsketten-report: all checks passed');
