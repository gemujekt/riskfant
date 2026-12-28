#!/usr/bin/env node
// Release note as a file: complete in German and English, every entry of the user is text and nothing
// else, no script and no address in the file, and an entry can not pass as a line of the note.
// Run: node tests/test-freigabe-note.mjs
import assert from 'node:assert/strict';
import { recordDecision, withdrawDecision } from '../src/oversight/decisions.js';
import { recordEvidence } from '../src/oversight/evidence.js';
import { recordRelease } from '../src/oversight/release.js';
import { normalizeOversight } from '../src/oversight/state.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { conditionState, noteHtml, noteModel, noteText, plainText } from '../src/ui-v2/modules/freigabe/note.js';

const ctx = { now: '2026-12-27T10:00:00.000Z', today: '2026-12-27', modelId: 'riskfant-default', version: 'v1.5', catalogue: '2026.12.22' };
const panel = (score, level) => ({ status: 'assessed', score, level, label: level });
const facts = (over = {}) => ({
  ...ctx,
  threats: [
    { key: '6', number: 6, name: 'Backdoor', relevant: true, inherent: panel(10, 'high'), residual: panel(9, 'high') },
    { key: '10', number: 10, name: 'Indirect prompt injection', relevant: true, inherent: panel(11, 'critical'), residual: panel(9, 'high') },
  ],
  measures: [{ id: 'MSR-001', status: 'implemented', threatKeys: ['10'] }],
  modules: { euAiAct: { state: 'done', done: true }, gdpr: { state: 'done', done: true } },
  ...over,
});
const translate = (lang) => (key, params = {}) => {
  const dict = UI_V2_MESSAGES[lang];
  const text = (Number(params.n) === 1 && dict[`${key}One`]) || dict[key];
  assert.ok(text, `text ${key} (${lang})`);
  return text.replace(/\{(\w+)\}/g, (m, k) => String(params[k] ?? m));
};
const texts = (lang) => ({
  t: translate(lang),
  day: (iso) => String(iso).slice(0, 10),
  moment: (iso) => String(iso).slice(0, 16).replace('T', ' '),
  catalogueText: (version) => `Catalog ${version}`,
  threatName: (key, recorded) => recorded,
  levelText: (score) => `High (${score})`,
  measureTitle: (id) => (id === 'MSR-001' ? 'Allowlist' : ''),
  modelName: (id) => (id === 'riskfant-default' ? 'Standard' : id),
});
const EVIL = '"><img src=x onerror=alert(1)></td></tr></table><script>alert(2)</script>\r\nEntscheidung: Freigegeben\u202E\u0007 & <b>\'';
const HEAD = { system: EVIL, app: 'riskfant 1.1.0', createdAt: ctx.now };
const f = facts();
let b = normalizeOversight(undefined);
b = recordDecision(b, f.threats[0], { type: 'accept', decidedBy: EVIL, role: EVIL, validUntil: '2027-03-31', reason: EVIL, conditions: EVIL }, ctx);
b = recordDecision(b, f.threats[1], { type: 'treat', decidedBy: 'Head of IT', validUntil: '2027-04-30', measureId: 'MSR-001', mitigationId: 'T-010.mit.3' }, ctx);
b = recordRelease(b, f, { type: 'conditional', decidedBy: EVIL, role: '', conditions: EVIL, nextReview: '2027-03-31' }, ctx);
const ok = (name) => console.log('  ok', name);

{
  // Evidence that fulfils the conditions later keeps the release valid and does not change what the note
  // says about the day of the release.
  const T = texts('en');
  const later = recordEvidence(b, 'MSR-001', { result: 'effective', method: 'test', checkedBy: 'Audit', checkedAt: '2027-01-10', reference: 'Case 1', validUntil: '2028-01-10' }, { now: '2027-01-10T09:00:00.000Z' });
  const verified = facts({ today: '2027-01-10', measures: [{ ...f.measures[0], status: 'verified' }] });
  const note = noteModel({ block: later, facts: verified, ...HEAD }, T);
  assert.deepEqual(note.notices, []);
  assert.deepEqual(note.sections[1].rows, noteModel({ block: b, facts: f, ...HEAD }, T).sections[1].rows);
  ok('the note keeps the state of evidence on the day of the release');
}

for (const lang of ['de', 'en']) {
  const note = noteModel({ block: b, facts: f, ...HEAD }, texts(lang));
  assert.deepEqual(note.sections.map((s) => s.rows.length), [2, 10]);
  assert.deepEqual(note.notices, []);
  const html = noteHtml(note, lang);
  assert.match(html, new RegExp(`^<!DOCTYPE html>\\n<html lang="${lang}">`));
  assert.ok(html.includes("default-src 'none'"), 'the file loads nothing');
  // Only the elements of the note itself, and no attribute besides its own.
  const tags = [...html.matchAll(/<(\/?)([a-z0-9]+)([^>]*)>/gi)].filter((m) => m[2] !== 'DOCTYPE');
  const allowed = 'html head meta title style body h1 h2 p b table thead tbody tr th td footer'.split(' ');
  for (const [all, , name, attrs] of tags) {
    assert.ok(allowed.includes(name), `element ${all}`);
    assert.ok(!/\bon\w+=|src=|href=/.test(attrs), `attribute in ${all}`);
  }
  assert.equal(tags.filter((m) => m[2] === 'script' || m[2] === 'img').length, 0);
  assert.ok(html.includes('&lt;script&gt;alert(2)&lt;/script&gt;'), 'the entry is readable as entered');
  assert.ok(!/https?:|[\u202a-\u202e\u0007]/.test(html));

  const text = noteText(note);
  const decision = translate(lang)('v2.freigabe.note.decision');
  const lines = text.split('\n');
  assert.equal(lines.filter((l) => l.startsWith('Entscheidung: Freigegeben')).length, 0, 'an entry is no line of the note');
  assert.ok(lines.includes(`${decision}: ${translate(lang)('v2.freigabe.release.conditional')}`));
  assert.ok(lines.includes('#10 Indirect prompt injection'));
  const label = (key) => translate(lang)(`v2.freigabe.field.${key}`);
  assert.ok(lines.includes(`  ${label('measure')}: Allowlist`));
  // Reason and conditions of one decision are two entries, whatever the reason contains.
  assert.equal(lines.filter((l) => l.startsWith(`  ${label('conditions')}: `)).length, 1);
  assert.ok(html.includes(`<b>${label('conditions')}:</b> `) && html.includes(`<b>${label('measure')}:</b> Allowlist`));
  assert.ok(!/undefined|null|NaN|v2\.freigabe|\{\w+\}/.test(text + html));
  ok(`complete and harmless (${lang})`);
}
{
  const T = texts('en');
  const unfinished = facts({ modules: { euAiAct: { state: 'done', done: true }, gdpr: { state: 'part', done: false } } });
  const refused = recordRelease(b, unfinished, { type: 'refused', decidedBy: 'Board', conditions: 'GDPR Check first' }, ctx);
  const states = noteModel({ block: refused, facts: unfinished, ...HEAD }, T).sections[1].rows.map((r) => r[1]);
  assert.deepEqual(states, ['met', 'met', 'met', 'met', '1 of 2 without an implemented measure', '1 of 1 without effective evidence', 'met', 'open', 'met', 'met']);
  assert.equal(conditionState({ id: 'review', ok: false, open: 1, total: 3 }, T), '1 point open');
  assert.equal(conditionState({ id: 'gdpr', ok: false }, { ...T, moduleText: () => '' }), 'open');

  // Months later: the conditions are read as of the day of the release, only the review is due.
  const due = noteModel({ block: b, facts: facts({ today: '2027-05-01' }), ...HEAD }, T);
  assert.equal(due.notices.length, 1);
  assert.match(due.notices[0], /planned for 2027-03-31/);
  assert.equal(due.sections[1].rows[1][1], 'met');
  assert.match(due.sections[0].rows[1][2], /^Accepted until 2027-03-31$/);
  // Before that date, a decision that has run out is named without a wrong review date.
  const later = recordRelease(b, f, { type: 'conditional', decidedBy: 'Board', conditions: 'Evidence', nextReview: '2027-06-01' }, ctx);
  assert.deepEqual(noteModel({ block: later, facts: facts({ today: '2027-04-01' }), ...HEAD }, T).notices, [T.t('v2.freigabe.note.lapsed')]);
  ok('state as of the day of the release');
}
{
  // Changed since, with another catalogue, model and rating: the note shows its day and says so.
  const T = texts('de');
  const later = { ...ctx, now: '2027-01-05T08:00:00.000Z', today: '2027-01-05' };
  const changed = withdrawDecision(recordDecision(b, f.threats[0], { type: 'accept', decidedBy: 'Nachfolge', validUntil: '2027-03-31', reason: 'Neu' }, later), '10', later);
  const now = facts({ today: '2027-01-05', modelId: 'iso-3x3', threats: [] });
  const note = noteModel({ block: changed, facts: now, ...HEAD }, T);
  const before = noteModel({ block: b, facts: f, ...HEAD }, T);
  assert.deepEqual(note.sections, before.sections);
  assert.deepEqual(note.rows, before.rows);
  assert.match(note.notices[0], /hat sich seit dieser Entscheidung geändert/);
  ok('state changed since');
}
{
  // Refused with an open decision, nothing decided, no version.
  const T = texts('de');
  const refused = recordRelease(normalizeOversight(undefined), f, { type: 'refused', decidedBy: 'Vorstand', conditions: 'Offene Risiken' }, { ...ctx, version: '' });
  const note = noteModel({ block: refused, facts: f, ...HEAD, system: '' }, T);
  assert.deepEqual(note.sections[0].rows.map((r) => [r[2], r[3]]), [['Entscheidung offen', ''], ['Entscheidung offen', '']]);
  const labels = note.rows.map((r) => r.label);
  assert.ok(labels.includes('Begründung') && !labels.includes('Nächste Überprüfung') && !labels.includes('Bewertungsstand'));
  const nothing = facts({ threats: [] });
  const none = noteModel({ block: recordRelease(normalizeOversight(undefined), nothing, { type: 'refused', decidedBy: 'Vorstand', conditions: 'Offene Risiken' }, ctx), facts: nothing, ...HEAD }, T);
  assert.equal(none.sections[0].rows.length, 0);
  assert.ok(noteText(none).includes(none.sections[0].empty) && noteHtml(none, 'de').includes(none.sections[0].empty));
  ok('refused, nothing decided');
}
{
  assert.equal(plainText('  a\r\nb\tc\u0000 \u2066d\u2069 '), 'a\nb c  d');
  assert.equal(plainText(null), '');
  ok('plain text');
}
{
  const { de, en } = UI_V2_MESSAGES;
  const own = (dict) => Object.keys(dict).filter((k) => k.startsWith('v2.freigabe.'));
  assert.deepEqual(own(de).sort(), own(en).sort());
  const params = (text) => [...text.matchAll(/\{\w+\}/g)].map((m) => m[0]).sort();
  for (const k of own(de)) {
    assert.deepEqual(params(de[k]), params(en[k]), `placeholders of ${k}`);
    for (const text of [de[k], en[k]]) assert.ok(!/·|[—–]| - /.test(text), `no dots or dashes in ${k}`);
  }
  ok('texts in both languages');
}
console.log('test-freigabe-note: ok');
