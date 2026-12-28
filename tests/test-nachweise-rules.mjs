#!/usr/bin/env node
// Evidence in the measures register: form, state of a measure, status path of a result, order by the
// reduction a measure carries, figures, CSV columns and the checksum of a file.
// Run: node tests/test-nachweise-rules.mjs
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import * as E from '../src/oversight/evidence.js';
import { emptyOversight } from '../src/oversight/state.js';
import { canTransition, transitionGuards } from '../src/measures/measure-model.js';
import * as N from '../src/ui-v2/modules/nachweise/rules.js';
import { Sha256, hashBlob } from '../src/ui-v2/modules/nachweise/sha256.js';
import { CSV_KEYS, csvCell, csvText, evidenceCells } from '../src/ui-v2/modules/nachweise/csv.js';
import { countEvidence } from '../src/ui-v2/modules/risiko/measure-counts.js';
import nachweise from '../src/i18n/ui-v2/nachweise.js';

const ctx = { now: '2026-12-27T10:00:00.000Z', today: '2026-12-27' };
const panel = (n) => ({ status: n == null ? 'unassessed' : 'assessed', score: n });
const threat = (number, inherent, residual, relevant = true) => ({
  key: String(number), number, name: `Threat ${number}`, relevant, inherent: panel(inherent), residual: panel(residual),
});
const measure = (id, status, threatKeys = [], extra = {}) => ({ id, status, threatKeys, ...extra });
const record = { result: 'effective', method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 118', validUntil: '2027-12-20' };
const withRecord = (id, over = {}, block = emptyOversight()) => E.recordEvidence(block, id, { ...record, ...over }, ctx);
const ok = (name) => console.log('  ok', name);

{
  const form = N.newForm(null, ctx);
  assert.deepEqual(
    [form.result, form.method, form.months, form.checkedAt, form.checkedBy, form.touched],
    ['', 'test', '12', ctx.today, '', false],
  );
  assert.deepEqual(N.formErrors(form, ctx).map((x) => `${x.field}:${x.code}`), ['result:required', 'checkedBy:required', 'reference:required']);
  const filled = { ...form, result: 'effective', checkedBy: ' Audit ', reference: 'Case 118' };
  assert.deepEqual(N.formErrors(filled, ctx), []);
  assert.equal(N.formInput(filled).validUntil, '2027-12-27');
  assert.equal(N.formInput({ ...filled, checkedAt: '2026-08-31', months: '6' }).validUntil, '2027-02-28');
  // A wrong date is named once, at its own field, not a second time at the validity that follows from it.
  assert.deepEqual(N.formErrors({ ...filled, checkedAt: '2026-12-28' }, ctx), [{ field: 'checkedAt', code: 'future' }]);
  assert.deepEqual(N.formErrors({ ...filled, checkedAt: '' }, ctx), [{ field: 'checkedAt', code: 'required' }]);
  assert.deepEqual(N.formErrors({ ...filled, file: { name: 'a.pdf', state: 'reading' } }, ctx), [{ field: 'file', code: 'reading' }]);
  assert.deepEqual(N.formErrors({ ...filled, file: { name: 'a.pdf', state: 'failed' } }, ctx), [{ field: 'file', code: 'failed' }]);
  const stored = E.currentEvidence(withRecord('M', N.formInput({ ...filled, file: { name: 'a.pdf', state: 'done', sha256: 'a'.repeat(64) } })), 'M');
  assert.deepEqual([stored.checkedBy, stored.fileName, stored.sha256], ['Audit', 'a.pdf', 'a'.repeat(64)]);
  // A further check starts from the last one, without its result, note and file.
  const again = N.newForm({ ...stored, method: 'logs', note: 'x', checkedAt: '2026-01-31', validUntil: '2026-07-31' }, ctx);
  assert.deepEqual(
    [again.result, again.method, again.months, again.checkedAt, again.checkedBy, again.reference, again.note, again.file],
    ['', 'logs', '6', ctx.today, 'Audit', 'Case 118', '', null],
  );
  assert.equal(N.newForm({ ...stored, validUntil: '2027-01-05' }, ctx).months, '12');
  ok('form');
}
{
  const block = withRecord('M', { result: 'ineffective' });
  const state = (status, b = block, extra) =>
    N.evidenceStates(b, { ...ctx, threats: [], measures: [measure('M', status, [], extra)] }).get('M');
  // The result stays visible while the reopened measure is worked on, until the next check.
  for (const status of ['implemented', 'verified', 'in_progress', 'open', 'planned']) assert.equal(state(status), 'ineffective', status);
  for (const status of ['rejected', 'deferred', 'risk_accepted']) assert.equal(state(status), 'inactive', status);
  assert.equal(state('implemented', withRecord('M', {}, block)), 'effective');
  assert.equal(state('open', emptyOversight()), 'pending');
  assert.equal(state('implemented', emptyOversight()), 'open');
  assert.equal(state('verified', withRecord('M', { validUntil: '2026-12-26' })), 'expired');
  assert.equal(state('verified', withRecord('M', { validUntil: ctx.today })), 'effective');
  assert.equal(state('verified', E.markForRenewal(withRecord('M'), ['M'], ctx)), 'renew');
  const old = { verification: { method: 'Test', verifiedBy: 'A', verifiedAt: '2026-01-01', result: 'effective' } };
  assert.equal(state('verified', emptyOversight(), old), 'effective');
  assert.equal(N.confirmedWithoutEvidence(emptyOversight(), measure('M', 'verified', [], old)), true);
  assert.equal(N.confirmedWithoutEvidence(withRecord('M'), measure('M', 'verified', [], old)), false);
  assert.equal(N.confirmedWithoutEvidence(emptyOversight(), measure('M', 'implemented', [], old)), false);
  assert.equal(N.needsNewCheck(withRecord('M'), 'M'), true);
  assert.equal(N.needsNewCheck(emptyOversight(), 'M'), false);
  assert.equal(N.needsNewCheck(withRecord('M', { result: 'ineffective' }), 'M'), false);
  assert.equal(N.needsNewCheck(E.markForRenewal(withRecord('M'), ['M'], ctx), 'M'), false);
  // Given up after an ineffective check: it stays in sight while a lower residual risk rests on it alone.
  const facts = (status, others = [], residual = 8) => ({
    ...ctx,
    threats: [threat(10, 11, residual), threat(20, 11, 8)],
    measures: [measure('M', status, ['10', '20']), ...others],
  });
  const settle = (f) => N.reductionsToSettle(block, f.measures[0], f).map((x) => x.threat.key);
  const covers10 = measure('O', 'implemented', ['10']);
  const reopened = measure('P', 'in_progress', ['10']);
  const both = withRecord('P', { result: 'ineffective' }, block);
  for (const status of ['implemented', 'in_progress']) assert.deepEqual(settle(facts(status, [covers10])), ['10', '20'], status);
  for (const status of ['rejected', 'deferred', 'risk_accepted']) {
    assert.equal(N.evidenceStates(block, facts(status)).get('M'), 'ineffective', status);
    assert.deepEqual(settle(facts(status)), ['10', '20'], status);
    assert.deepEqual(settle(facts(status, [covers10])), ['20'], status);
    assert.deepEqual(settle(facts(status, [covers10], 11)), ['20'], status);
  }
  const f = facts('rejected', [covers10, reopened]);
  assert.deepEqual(N.reductionsToSettle(both, f.measures[0], f).map((x) => x.threat.key), ['20']);
  assert.deepEqual(N.reductionsToSettle(withRecord('M'), measure('M', 'verified', ['10']), facts('verified')), []);
  assert.equal(N.evidenceStates(block, facts('rejected', [measure('O', 'verified', ['10', '20'])])).get('M'), 'inactive');
  ok('state of a measure');
}
{
  const matches = (filter) => ['pending', 'inactive', 'open', 'effective', 'partial', 'ineffective', 'expired', 'renew'].filter((s) => N.matchesEvidence(s, filter));
  assert.equal(matches('all').length, 8);
  assert.deepEqual(matches('unproven'), ['open', 'partial', 'ineffective', 'expired', 'renew']);
  assert.deepEqual(matches('gaps'), ['partial', 'ineffective']);
  assert.deepEqual(matches('due'), ['expired', 'renew']);
  assert.deepEqual(matches('effective'), ['effective']);
  assert.ok(N.EVIDENCE_FILTERS.every((f) => matches(f).length));
  ok('filter');
}
{
  // Every path follows the transition rules of the register.
  const verification = { method: 'Test', verifiedBy: 'A', verifiedAt: '2026-12-20', result: 'effective' };
  for (const from of ['implemented', 'verified'])
    for (const result of ['effective', 'partial', 'ineffective']) {
      let at = from;
      for (const to of N.statusPath(from, result)) {
        assert.ok(canTransition(at, to), `${from}/${result}: ${at} to ${to}`);
        assert.deepEqual(transitionGuards(to, {}, { verification }), []);
        at = to;
      }
      assert.equal(at, { effective: 'verified', partial: 'implemented', ineffective: from === 'verified' ? 'open' : 'in_progress' }[result]);
    }
  ok('status path of a result');
}
{
  const facts = {
    ...ctx,
    threats: [threat(6, 10, 9), threat(10, 11, 8), threat(20, 11, 11), threat(31, 9, 6), threat(40, 11, 2, false), threat(50, 9, null)],
    measures: [],
  };
  const carried = (...keys) => N.carriedReductions(measure('M', 'implemented', keys), facts).map((x) => `${x.threat.number}:${x.by}`);
  assert.deepEqual(carried('6', '10', '20', '31', '40', '50', '404'), ['10:3', '31:3', '6:1']);
  assert.deepEqual(carried(), []);
  const list = [measure('A', 'implemented', ['6']), measure('B', 'implemented', ['31']), measure('C', 'implemented', []), measure('D', 'open', ['10']), measure('E', 'verified', ['10', '6'])];
  const order = [...list].sort((a, b) => N.compareByReduction(a, b, facts)).map((m) => m.id);
  assert.deepEqual(order.slice(2), ['B', 'A', 'C']);
  assert.deepEqual(order.slice(0, 2).sort(), ['D', 'E']);
  ok('order by the carried reduction');
}
{
  const states = ['effective', 'effective', 'open', 'partial', 'ineffective', 'expired', 'renew', 'pending', 'inactive'];
  const c = countEvidence(states.map((state, i) => ({ state, unrecorded: i === 0 })));
  assert.deepEqual(c, { checkable: 7, effective: 2, unrecorded: 1, open: 1, gaps: 2, due: 2, unproven: 5 });
  assert.deepEqual(countEvidence([]), { checkable: 0, effective: 0, unrecorded: 0, open: 0, gaps: 0, due: 0, unproven: 0 });
  ok('figures');
}
{
  for (const bad of ['=1+1', '+49', '-2', '@SUM(A1)', '\t=1', '\r=1', '\n=1', ' =1+1', '\u00a0=1', '\uff1d1+1'])
    assert.ok(/^"?'/.test(csvCell(bad)), JSON.stringify(bad));
  assert.equal(csvCell('a;b'), '"a;b"');
  assert.equal(csvCell('say "x"'), '"say ""x"""');
  assert.equal(csvCell('a\nb'), '"a\nb"');
  assert.equal(csvCell(null), '');
  assert.equal(csvCell('Case 118'), 'Case 118');
  assert.equal(csvText([['A', 'B'], ['1', '=2']]), "\ufeffA;B\r\n1;'=2");
  const label = (key) => key;
  const date = (value) => value;
  const block = withRecord('M', { reference: '=HYPERLINK("https://example.org")', fileName: 'a.pdf', sha256: 'b'.repeat(64) });
  const cells = evidenceCells(block, measure('M', 'verified'), { state: 'effective', label, date });
  assert.equal(cells.length, CSV_KEYS.length);
  assert.deepEqual(cells, ['state.effective', 'method.test', 'Audit', '2026-12-20', '2027-12-20', '=HYPERLINK("https://example.org")', 'a.pdf', 'b'.repeat(64), '']);
  const noted = withRecord('M', { note: 'Kept in the archive' });
  assert.equal(evidenceCells(noted, measure('M', 'verified'), { state: 'effective', label, date })[CSV_KEYS.indexOf('note')], 'Kept in the archive');
  assert.ok(csvCell(cells[5]).startsWith('"\'='));
  const old = measure('M', 'verified', [], { verification: { method: 'Workshop', verifiedBy: 'Audit', verifiedAt: '2026-01-01', result: 'effective' } });
  assert.deepEqual(evidenceCells(emptyOversight(), old, { state: 'effective', label, date }), ['csv.unrecorded', 'Workshop', 'Audit', '2026-01-01', '', '', '', '', '']);
  assert.deepEqual(evidenceCells(emptyOversight(), measure('M', 'rejected'), { state: 'inactive', label, date }), ['', '', '', '', '', '', '', '', '']);
  ok('CSV');
}
{
  const expected = (bytes) => createHash('sha256').update(bytes).digest('hex');
  const data = randomBytes(70_001);
  for (const size of [0, 1, 3, 55, 56, 57, 63, 64, 65, 119, 128, 1000, 70_001]) {
    const bytes = data.subarray(0, size);
    assert.equal(new Sha256().update(bytes).hex(), expected(bytes), `${size} bytes`);
    const parts = new Sha256();
    for (let at = 0; at < size; at += 37) parts.update(bytes.subarray(at, at + 37));
    assert.equal(parts.hex(), expected(bytes), `${size} bytes in parts`);
  }
  const steps = [];
  const blob = new Blob([data]);
  assert.equal(await hashBlob(blob, { chunk: 16_384, onProgress: (x) => steps.push(x) }), expected(data));
  assert.equal(steps.at(-1), 1);
  assert.ok(steps.length >= 5 && steps.every((x, i) => i === 0 || x > steps[i - 1]));
  assert.equal(await hashBlob(new Blob([])), expected(Buffer.alloc(0)));
  const stop = new AbortController();
  await assert.rejects(hashBlob(blob, { chunk: 1024, signal: stop.signal, onProgress: () => stop.abort() }), { name: 'AbortError' });
  // The length field counts bits beyond 32 bits: 600 MB without holding them.
  const many = new Sha256();
  const reference = createHash('sha256');
  const part = Buffer.alloc(8 * 1024 * 1024, 7);
  for (let i = 0; i < 75; i += 1) { many.update(part); reference.update(part); }
  assert.equal(many.hex(), reference.digest('hex'));
  ok('checksum of a file, in parts and beyond 512 MB');
}
{
  for (const lang of ['de', 'en']) {
    const texts = nachweise[lang];
    const has = (key) => assert.ok(texts[`v2.nachweise.${key}`], `${lang}: ${key}`);
    ['open', 'effective', 'partial', 'ineffective', 'expired', 'renew', 'pending'].forEach((s) => has(`state.${s}`));
    ['effective', 'partial', 'ineffective'].forEach((s) => (has(`result.${s}`), has(`result.${s}Text`), has(`saved.${s}`)));
    ['test', 'configuration', 'documents', 'logs', 'interview'].forEach((s) => has(`method.${s}`));
    N.EVIDENCE_FILTERS.forEach((s) => has(`filter.${s}`));
    CSV_KEYS.forEach((s) => has(`csv.${s}`));
    for (const text of Object.values(texts)) assert.doesNotMatch(text, / [·–—] /, text);
  }
  assert.deepEqual(Object.keys(nachweise.de), Object.keys(nachweise.en));
  ok('texts');
}
console.log('test-nachweise-rules: all checks green');
