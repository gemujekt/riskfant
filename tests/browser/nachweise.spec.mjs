// Evidence in the measures register: recording a check with every result, its errors, files and their
// checksums, validity, the way out of an ineffective measure, filter, figures, CSV, and the ways the
// register had before.
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { APP_URL, docOf, download, expect, expectCleanLayout, go, importProject, langOf, openApp, openExample, reload, say, test } from './helpers.mjs';

const TODAY = '2026-12-27';
const HITL = 'MSR-022'; // approval by a person: carries the reduction of threat #20 from 11 to 8
const sha = (text) => createHash('sha256').update(text).digest('hex');
const file = (name, text) => ({ name, mimeType: 'text/plain', buffer: Buffer.from(text) });
const status = (page, id) => docOf(page).then((d) => d.measures.items.find((m) => m.id === id).status);
const measureOf = (page, id) => docOf(page).then((d) => d.measures.items.find((m) => m.id === id));
const recordsOf = (page, id) => docOf(page).then((d) => d.oversight?.evidence[id] || []);
const button = (scope, info, de, en) => scope.getByRole('button', { name: say(info, de, en), exact: true });
const section = (page) => page.locator('section.ev');
const state = (page) => section(page).locator('h3 + .pill');
const statusButton = (page, info, de, en) => button(page.locator('.mr-detail'), info, de, en);
const undo = (page, info) => button(page.locator('.toasts'), info, 'Rückgängig', 'Undo').click();

/** Starts on a fixed day, so validity dates in the assertions are plain. */
async function register(page, info, { example = 'rechnungsagent', at = `${TODAY}T10:00:00` } = {}) {
  await page.clock.setFixedTime(new Date(at));
  await openExample(page, info, example, 'massnahmen');
  expect((await docOf(page)).measures.items.length, 'the imported example is the open assessment').toBeGreaterThan(30);
}
const select = async (page, id) => {
  await go(page, 'uebersicht');
  await go(page, `massnahmen?m=${id}`);
};
async function fill(page, { result, by = 'Internal audit', at, reference = 'Audit report 118', months, method, note } = {}) {
  if (result) await page.locator(`#ev-result input[value=${result}]`).check();
  if (by != null) await page.locator('#ev-checkedBy').fill(by);
  if (at != null) await page.locator('#ev-checkedAt').fill(at);
  if (reference != null) await page.locator('#ev-reference').fill(reference);
  if (months) await page.locator('#ev-months').selectOption(months);
  if (method) await page.locator('#ev-method').selectOption(method);
  if (note) await page.locator('#ev-note').fill(note);
}
const save = (page, info) => button(page, info, 'Nachweis speichern', 'Save evidence').click();
/** Changes stored data the way another area of the application does. */
const patch = (page, fn, arg) => page.evaluate(`(${fn})(window.__rkfShell.ctx.store, ${JSON.stringify(arg ?? null)})`);
const setMeasure = (page, id, values) =>
  patch(page, (store, a) => store.update('measures', (ms) => {
    Object.assign(ms.items.find((m) => m.id === a.id), a.values);
    return ms;
  }), { id, values });

test('an effective check confirms the measure in one step and can be undone', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await expect(state(page)).toHaveText(say(info, 'Wirksamkeit offen', 'Effectiveness not verified'));
  await expect(section(page)).toContainText(say(info, 'Geeigneter Nachweis laut Katalog: Liste kritischer Aktionen', 'Suitable evidence according to the catalog: List of critical actions'));
  await expect(section(page).locator('.rk-flow')).toHaveText(say(info, /Inhärent.*Kritisch \(11\).*Mittel \(8\)/, /Inherent.*Critical \(11\).*Medium \(8\)/));
  await fill(page, { result: 'effective', at: '2026-12-20', months: '6', method: 'logs', note: 'Sample of 40 payments' });
  await expect(page.locator('#ev-months-hint')).toHaveText(say(info, 'Gültig bis 20.06.2027.', 'Valid until Jun 20, 2027.'));
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  await expect(page.locator('#ev-title')).toBeFocused();
  const m = await measureOf(page, HITL);
  expect(m.status).toBe('verified');
  expect(m.verification).toEqual({ method: say(info, 'Protokolle ausgewertet', 'Logs evaluated'), verifiedBy: 'Internal audit', verifiedAt: '2026-12-20', result: 'effective' });
  expect(m.history.at(-1)).toMatchObject({ type: 'transition', from: 'implemented', to: 'verified' });
  expect(m.history.at(-1).note).toContain('Internal audit');
  expect(await recordsOf(page, HITL)).toEqual([
    expect.objectContaining({ result: 'effective', method: 'logs', checkedBy: 'Internal audit', checkedAt: '2026-12-20', validUntil: '2027-06-20', reference: 'Audit report 118', note: 'Sample of 40 payments', fileName: '', sha256: '' }),
  ]);
  await undo(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksamkeit offen', 'Effectiveness not verified'));
  // The entries return with the earlier state.
  await expect(page.locator('#ev-reference')).toHaveValue('Audit report 118');
  expect(await status(page, HITL)).toBe('implemented');
  expect((await docOf(page)).oversight).toBeUndefined();
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  const stored = await reload(page);
  expect(stored.oversight.evidence[HITL]).toHaveLength(1);
  await select(page, HITL);
  await expect(section(page)).toContainText('Audit report 118');
});

test('a partly effective check keeps the measure implemented, also after a confirmation', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await fill(page, { result: 'partial' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Teilweise wirksam', 'Partly effective'));
  expect(await status(page, HITL)).toBe('implemented');
  expect((await measureOf(page, HITL)).history.at(-1).type).toBe('updated');
  await button(page, info, 'Neue Prüfung erfassen', 'Record a new check').click();
  await expect(page.locator('#ev-checkedBy')).toHaveValue('Internal audit');
  await expect(page.locator('#ev-result input:checked')).toHaveCount(0);
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  await button(page, info, 'Neue Prüfung erfassen', 'Record a new check').click();
  await fill(page, { result: 'partial' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Teilweise wirksam', 'Partly effective'));
  const m = await measureOf(page, HITL);
  expect(m.status).toBe('implemented');
  expect(m.verification).toBeUndefined();
  expect(m.history.slice(-3).map((x) => x.to)).toEqual(['open', 'in_progress', 'implemented']);
  expect((await recordsOf(page, HITL)).map((x) => x.result)).toEqual(['partial', 'effective', 'partial']);
  await section(page).locator('details.disc summary').click();
  await expect(section(page).locator('details .ev-list > li')).toHaveCount(2);
  await expect(page.locator('.rk-kpi', { hasText: say(info, 'Teilweise oder nicht wirksam', 'Partly effective or ineffective') }).locator('b')).toHaveText('1');
});

test('an ineffective check reopens the measure and offers the way to a new rating', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  const before = (await docOf(page)).assessments;
  await fill(page, { result: 'ineffective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Nicht wirksam', 'Ineffective'));
  expect(await status(page, HITL)).toBe('in_progress');
  await expect(section(page).locator('.callout.bad')).toContainText(say(info, 'stützt sich auf diese Maßnahme', 'relies on this measure'));
  await expect(section(page)).toContainText(say(info, 'Nach der Umsetzung erfassen Sie eine neue Prüfung.', 'Record a new check once it is implemented.'));
  // Nothing changed on its own: the rating is untouched until the user decides.
  expect((await docOf(page)).assessments).toEqual(before);

  await page.locator('.toasts .btn.ghost').click();
  await section(page).getByRole('button', { name: say(info, /^Restrisiko von #20 .* zurücksetzen$/, /^Reset the residual risk of #20 /) }).click();
  await expect(section(page).locator('.callout.bad')).toHaveCount(0);
  const rating = async () => page.evaluate(() => {
    const e = window.__rkfShell.ctx.store.doc.assessments['20'];
    return JSON.stringify(e);
  });
  const reset = await rating();
  expect(reset).toContain('inherent-copy');
  await undo(page, info);
  await expect(section(page).locator('.callout.bad')).toHaveCount(1);
  expect((await docOf(page)).assessments).toEqual(before);

  await section(page).getByRole('button', { name: say(info, /^#20 .* neu bewerten$/, /^Rate #20 .* again$/) }).click();
  await expect(page).toHaveURL(/#\/risiko\/bedrohungen/);
  await expect(page.locator('.rk-detail, .wb-detail').first()).toContainText('#20');

  // Implemented again, it still counts as ineffective until it is checked anew.
  await select(page, HITL);
  await statusButton(page, info, 'Umgesetzt', 'Implemented').click();
  await button(page.locator('.mr-detail'), info, 'Speichern', 'Save').first().click();
  await expect(state(page)).toHaveText(say(info, 'Nicht wirksam', 'Ineffective'));
  await button(page, info, 'Neue Prüfung erfassen', 'Record a new check').click();
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  expect(await status(page, HITL)).toBe('verified');
  // A confirmed measure that turns out ineffective opens again as the register rules say.
  await button(page, info, 'Neue Prüfung erfassen', 'Record a new check').click();
  await fill(page, { result: 'ineffective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Nicht wirksam', 'Ineffective'));
  expect(await status(page, HITL)).toBe('open');
  expect((await measureOf(page, HITL)).history.at(-1).type).toBe('reopened');
});

test('an ineffective measure that is given up stays in sight until the rating is settled', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await fill(page, { result: 'ineffective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Nicht wirksam', 'Ineffective'));
  await statusButton(page, info, 'Verworfen', 'Rejected').click();
  await page.locator('.mr-detail textarea').first().fill('Replaced by another approach');
  await button(page.locator('.mr-detail'), info, 'Speichern', 'Save').first().click();
  expect(await status(page, HITL)).toBe('rejected');
  await expect(section(page).locator('.callout.bad')).toHaveCount(1);
  await expect(section(page)).not.toContainText(say(info, 'Nach der Umsetzung', 'once it is implemented'));
  await expect(button(page, info, 'Neue Prüfung erfassen', 'Record a new check')).toHaveCount(0);
  await expectCleanLayout(page, [1100, 1440]);
  await page.locator('#mr-filter-evidence').selectOption('gaps');
  await expect(page.locator('.mr-row')).toHaveCount(1);
  await expect(page.locator('.mr-row')).toContainText(say(info, 'Nicht wirksam', 'Ineffective'));
  // Another measure in place for the threat carries the reduction.
  await setMeasure(page, 'MSR-010', { links: [{ type: 'threat', threatId: 20 }] });
  await expect(section(page).locator('.callout.bad')).toHaveCount(0);
  await expect(section(page).locator('dl')).toContainText('Audit report 118');
  await setMeasure(page, 'MSR-010', { links: [{ type: 'threat', threatId: 10 }] });
  await expect(section(page).locator('.callout.bad')).toHaveCount(1);
  await section(page).getByRole('button', { name: say(info, /^Restrisiko von #20 /, /^Reset the residual risk of #20 /) }).click();
  await expect(section(page).locator('.callout.bad')).toHaveCount(0);
  await expect(page.locator('.mr-row')).toHaveCount(0);
});

test('every error is named at its field and goes with the correction', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await save(page, info);
  await expect(page.getByRole('alert')).toHaveText(say(info, 'Bitte prüfen Sie die markierten Angaben.', 'Please check the marked entries.'));
  await expect(page.locator('#ev-result-error')).toHaveText(say(info, 'Bitte wählen Sie ein Ergebnis.', 'Please select a result.'));
  for (const field of ['checkedBy', 'reference']) {
    await expect(page.locator(`#ev-${field}-error`)).toHaveText(say(info, 'Diese Angabe fehlt.', 'This entry is missing.'));
    await expect(page.locator(`#ev-${field}`)).toHaveAttribute('aria-describedby', `ev-${field}-error`);
  }
  await expect(page.locator('#ev-result input').first()).toBeFocused();
  await page.locator('#ev-result input[value=effective]').check();
  await expect(page.locator('#ev-result-error')).toHaveCount(0);
  await page.locator('#ev-checkedBy').fill('Internal audit');
  await expect(page.locator('#ev-checkedBy')).not.toHaveAttribute('aria-invalid', 'true');
  await page.locator('#ev-reference').fill('   ');
  await page.locator('#ev-checkedAt').fill('2026-12-28');
  await save(page, info);
  await expect(page.locator('#ev-checkedAt-error')).toHaveText(say(info, 'Das Datum darf nicht in der Zukunft liegen.', 'The date must not be in the future.'));
  await expect(page.locator('#ev-checkedAt')).toBeFocused();
  await expect(page.locator('#ev-reference-error')).toHaveCount(1);
  await page.locator('#ev-checkedAt').fill('');
  await page.locator('#ev-reference').fill('Case 118');
  await save(page, info);
  await expect(page.locator('#ev-checkedAt-error')).toHaveText(say(info, 'Bitte geben Sie das Datum der Prüfung an.', 'Please enter the date of the check.'));
  expect((await docOf(page)).oversight).toBeUndefined();
  // An old check with a short validity is stored as it is and named as expired beforehand.
  await page.locator('#ev-checkedAt').fill('2025-01-31');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.locator('#ev-months').selectOption('6');
  await expect(page.locator('#ev-months-hint')).toContainText(say(info, 'bereits abgelaufen', 'already expired'));
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Nachweis abgelaufen', 'Evidence expired'));
});

test('a file is stored as name and checksum and compared later', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  const name = 'Report - final · v2.txt';
  const input = section(page).locator('input[type=file]');
  await input.setInputFiles(file(name, 'first'));
  await expect(section(page).locator('.ev-hash')).toHaveText(`SHA-256: ${sha('first')}`);
  await button(section(page), info, 'Datei entfernen', 'Remove file').click();
  await expect(section(page).locator('.ev-hash')).toHaveCount(0);
  await expect(page.locator('#ev-file')).toBeFocused();
  await input.setInputFiles(file(name, 'content of the evidence'));
  await expect(section(page).locator('.ev-file b')).toHaveText(name);
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  expect(await recordsOf(page, HITL)).toEqual([expect.objectContaining({ fileName: name, sha256: sha('content of the evidence') })]);
  await expect(section(page).locator('dd', { hasText: 'SHA-256' })).toContainText(name);
  // The content of the file is stored nowhere.
  expect(JSON.stringify(await reload(page))).not.toContain('content of the evidence');

  await select(page, HITL);
  await input.setInputFiles(file('renamed.txt', 'content of the evidence'));
  await expect(section(page).getByRole('status')).toContainText(say(info, 'stimmt mit der gespeicherten Prüfsumme überein', 'matches the stored checksum'));
  await expect(section(page).locator('.callout.ok')).toContainText('renamed.txt');
  await input.setInputFiles(file(name, 'content of the evidencE'));
  await expect(section(page).locator('.callout.bad')).toContainText(say(info, 'stimmt nicht mit der gespeicherten Prüfsumme überein', 'does not match the stored checksum'));
  await input.setInputFiles(file('empty.txt', ''));
  await expect(section(page).locator('.callout.bad')).toContainText('empty.txt');
});

test('a large file keeps the page usable, can be cancelled, and an unreadable one is named', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  const size = 160 * 1024 * 1024;
  const choose = (failing = false) => page.evaluate(({ bytes, failing }) => {
    const part = new Uint8Array(4 * 1024 * 1024).fill(7);
    const big = new File(Array(bytes / part.length).fill(part), 'recording.bin');
    if (failing) Object.defineProperty(big, 'slice', { value: () => ({ arrayBuffer: () => Promise.reject(new DOMException('gone', 'NotReadableError')) }) });
    const input = document.querySelector('section.ev input[type=file]');
    const list = new DataTransfer();
    list.items.add(big);
    if (failing) Object.defineProperty(input, 'files', { value: [big], configurable: true });
    else input.files = list.files;
    input.dispatchEvent(new Event('change'));
  }, { bytes: size, failing });
  await choose();
  const bar = section(page).getByRole('progressbar');
  await expect(bar).toBeVisible();
  // Typing and saving are answered while the file is read.
  await page.locator('#ev-note').fill('typed meanwhile');
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(page.locator('#ev-file-error')).toHaveText(say(info, 'Bitte warten Sie, bis die Prüfsumme berechnet ist.', 'Please wait until the checksum is calculated.'));
  await button(section(page), info, 'Berechnung abbrechen', 'Cancel calculation').click();
  await expect(bar).toHaveCount(0);
  await expect(section(page).locator('.ev-file')).toHaveCount(0);
  await choose();
  // Input elsewhere in the detail stays when the result arrives.
  const comment = page.getByRole('textbox', { name: say(info, 'Kommentar', 'Comment'), exact: true });
  await comment.fill('Comment in progress');
  await expect(section(page).locator('.ev-hash')).toHaveCount(1, { timeout: 30_000 });
  await expect(comment).toHaveValue('Comment in progress');
  await expect(comment).toBeFocused();
  await choose();
  // Another view and back: the calculation goes on and the form is complete.
  await go(page, 'uebersicht');
  await go(page, 'massnahmen');
  const expected = createHash('sha256');
  const part = Buffer.alloc(4 * 1024 * 1024, 7);
  for (let at = 0; at < size; at += part.length) expected.update(part);
  await expect(section(page).locator('.ev-hash')).toHaveText(`SHA-256: ${expected.digest('hex')}`, { timeout: 30_000 });
  await expect(page.locator('#ev-note')).toHaveValue('typed meanwhile');
  await choose(true);
  await expect(page.locator('#ev-file-error')).toContainText(say(info, 'konnte nicht gelesen werden', 'could not be read'));
  await save(page, info);
  expect((await docOf(page)).oversight).toBeUndefined();
  await button(section(page), info, 'Datei entfernen', 'Remove file').click();
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
});

test('evidence expires with its date and is due again after a change @dark', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await fill(page, { result: 'effective', months: '6' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  await page.clock.setFixedTime(new Date('2027-06-27T10:00:00'));
  await reload(page);
  await select(page, HITL);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  await page.clock.setFixedTime(new Date('2027-06-28T10:00:00'));
  await reload(page);
  await select(page, HITL);
  await expect(state(page)).toHaveText(say(info, 'Nachweis abgelaufen', 'Evidence expired'));
  await expect(section(page)).toContainText(say(info, 'bis zum 27.06.2027 gültig', 'valid until Jun 27, 2027'));
  const due = page.locator('.rk-kpi', { hasText: say(info, 'Nachweis zu erneuern', 'Evidence to be renewed') });
  await expect(due.locator('b')).toHaveText('1');
  await due.click();
  await expect(page.locator('.mr-row')).toHaveCount(1);
  await expect(page.locator('.mr-row')).toContainText(say(info, 'Nachweis abgelaufen', 'Evidence expired'));
  await expectCleanLayout(page);
  await button(page, info, 'Neue Prüfung erfassen', 'Record a new check').click();
  await expect(page.locator('#ev-checkedAt')).toHaveValue('2027-06-28');
  await expect(page.locator('#ev-months')).toHaveValue('6');
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  // A reported change of the system asks for a new check.
  await patch(page, (store, id) => store.update('oversight', (o) => {
    o.evidence[id].at(-1).renewSince = '2027-06-28';
    return o;
  }), HITL);
  await expect(state(page)).toHaveText(say(info, 'Nachweis erneuern', 'Renew evidence'));
  await expect(section(page)).toContainText(say(info, 'eine Änderung, erfasst am 28.06.2027', 'a change after the check, recorded on Jun 28, 2027'));
  await expectCleanLayout(page);
});

test('a measure for several threats resets them one by one or together', async ({ page }, info) => {
  await register(page, info);
  await setMeasure(page, HITL, { links: [20, 39, 9].map((threatId) => ({ type: 'threat', threatId })) });
  await select(page, HITL);
  await expect(section(page).locator('.ev-list > li')).toHaveCount(3);
  await expect(page.locator('.mr-row[aria-selected=true]')).toContainText('#20: 11 → 8');
  await fill(page, { result: 'ineffective' });
  await save(page, info);
  const before = (await docOf(page)).assessments;
  await section(page).getByRole('button', { name: say(info, /^Restrisiko von #39 /, /^Reset the residual risk of #39 /) }).click();
  await expect(section(page).locator('.ev-list > li')).toHaveCount(2);
  const after = (await docOf(page)).assessments;
  expect(Object.keys(after).filter((k) => JSON.stringify(after[k]) !== JSON.stringify(before[k]))).toEqual(['39']);
  await button(section(page), info, 'Alle Restrisiken zurücksetzen', 'Reset all residual risks').click();
  await expect(section(page).locator('.ev-list')).toHaveCount(0);
  await expect(section(page)).toContainText(say(info, 'derzeit kein niedrigeres Restrisiko', 'currently have no lower residual risk'));
  await expect(page.locator('.toasts')).toContainText(say(info, 'Bei 2 Bedrohungen', 'of 2 threats'));
  await undo(page, info);
  await expect(section(page).locator('.ev-list > li')).toHaveCount(2);
  expect((await docOf(page)).assessments).toEqual(after);
});

test('a measure without a threat goes the whole way through the register', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await openApp(page, 'massnahmen');
  await button(page, info, 'Maßnahme anlegen', 'Create measure').click();
  await page.locator('#mf-t').fill('Restore exercise');
  await page.locator('#mf-save').click();
  await expect(page.locator('.mr-detail h2')).toHaveText('Restore exercise');
  await expect(section(page)).toContainText(say(info, 'Der Nachweis wird nach der Umsetzung erfasst.', 'Evidence is recorded once the measure is implemented.'));
  await expect(section(page).locator('.callout')).toHaveCount(0);
  await expectCleanLayout(page, [1100, 1440]);
  // The guards of the register stay: a planned measure needs an owner and a date.
  await statusButton(page, info, 'Geplant', 'Planned').click();
  await button(page.locator('.mr-detail'), info, 'Speichern', 'Save').first().click();
  await expect(page.locator('.mr-detail').getByRole('alert').locator('li')).toHaveCount(2);
  await button(page.locator('.mr-detail'), info, 'Abbrechen', 'Cancel').click();
  for (const [de, en] of [['In Umsetzung', 'In progress'], ['Umgesetzt', 'Implemented']]) {
    await statusButton(page, info, de, en).click();
    await button(page.locator('.mr-detail'), info, 'Speichern', 'Save').first().click();
  }
  await expect(state(page)).toHaveText(say(info, 'Wirksamkeit offen', 'Effectiveness not verified'));
  await expect(section(page).locator('.ev-list')).toHaveCount(0);
  await expect(section(page).getByRole('heading', { level: 4 })).toHaveCount(0);
  // The status change of the register opens the evidence with the result already chosen.
  await statusButton(page, info, 'Wirksamkeit bestätigt', 'Verified effective').click();
  await expect(page.locator('#ev-result input[value=effective]')).toBeChecked();
  await expect(page.locator('#ev-checkedBy')).toBeFocused();
  await fill(page, {});
  await save(page, info);
  await expect(page.locator('.mr-detail .pill').first()).toHaveText(say(info, 'Wirksamkeit bestätigt', 'Verified effective'));
  await statusButton(page, info, 'Offen', 'Open').click();
  await button(page.locator('.mr-detail'), info, 'Speichern', 'Save').first().click();
  const [m] = (await docOf(page)).measures.items;
  expect(m.status).toBe('open');
  expect(m.history.map((x) => x.to).filter(Boolean)).toEqual(['in_progress', 'implemented', 'verified', 'open']);
  await expect(section(page)).toContainText('Audit report 118');
  // Worked on again and implemented anew: the evidence from before no longer proves anything.
  for (const [de, en] of [['In Umsetzung', 'In progress'], ['Umgesetzt', 'Implemented']]) {
    await statusButton(page, info, de, en).click();
    await button(page.locator('.mr-detail'), info, 'Speichern', 'Save').first().click();
  }
  await expect(state(page)).toHaveText(say(info, 'Nachweis erneuern', 'Renew evidence'));
});

test('measures of a profile, own threats and another risk model work the same way', async ({ page }, info) => {
  await register(page, info);
  const control = 'consultant.example.monitoring-hardening';
  await page.evaluate((id) => {
    const runtime = window.__rkfCustomizationRuntime || {};
    const own = { getControlPresentation: (x) => (x === id ? { id, title: 'Monitoring hardening', what: '', implementation: [], evidence: 'Alert log of the last quarter' } : null) };
    window.__rkfCustomizationRuntime = new Proxy({}, { get: (_, key) => own[key] || (typeof runtime[key] === 'function' ? runtime[key].bind(runtime) : runtime[key]) });
  }, control);
  await patch(page, (store, id) => {
    store.set('customThreats', [{ id: 101, number: 101, name: 'Own threat', desc: 'x', phase: 'production', type: 'tech', mit: [] }]);
    store.update('measures', (ms) => {
      const base = { description: '', status: 'implemented', comments: [], history: [], createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z' };
      ms.items.push({ ...base, id: 'MSR-901', title: 'Monitoring hardening', origin: { type: 'threat', catalogMitigationId: id }, links: [{ type: 'threat', threatId: 101 }] });
      return ms;
    });
  }, control);
  // Rated in the 3x3 model through the interface: inherent 3 and 3, residual 1 and 1.
  await patch(page, (store) => (store.ui('risiko.cfg', {}).modelId = 'iso-3x3'));
  await go(page, 'risiko/bedrohungen?t=101');
  await button(page.locator('.wb-detail'), info, 'Ja', 'Yes').click();
  const scales = page.locator('.rk-panels .rk-scale');
  await expect(scales).toHaveCount(4);
  for (const [i, pick] of ['last', 'last', 'first', 'first'].entries()) await scales.nth(i).getByRole('radio')[pick]().click();
  await go(page, 'massnahmen?m=MSR-901');
  await expect(section(page)).toContainText(say(info, 'laut Portfolio-Profil: Alert log', 'according to the portfolio profile: Alert log'));
  await expect(section(page).locator('.ev-list > li')).toContainText('#101 Own threat');
  await fill(page, { result: 'ineffective' });
  await save(page, info);
  await section(page).getByRole('button', { name: say(info, /^Restrisiko von #101 /, /^Reset the residual risk of #101 /) }).click();
  await expect(section(page).locator('.callout.bad')).toHaveCount(0);
  await go(page, 'risiko/bedrohungen?t=101');
  for (const i of [2, 3]) await expect(scales.nth(i).getByRole('radio').last()).toHaveAttribute('aria-checked', 'true');
});

test('an own catalogue names evidence only where it is the text of the measure', async ({ page }, info) => {
  await register(page, info);
  const catalog = JSON.parse(fs.readFileSync(new URL('../../src/data/threats/catalog.json', import.meta.url), 'utf8'));
  const own = catalog.threats.find((th) => th.id === 'T-020').recommendedMitigations[0];
  delete own.labelKey;
  own.label = 'Own approval step';
  await patch(page, (store, value) => {
    store.set('threatCatalog', value);
    store.update('measures', (ms) => {
      Object.assign(ms.items.find((m) => m.id === 'MSR-022'), { title: 'Own approval step', origin: { type: 'threat', catalogMitigationId: 'T-020.mit.1' } });
      return ms;
    });
  }, catalog);
  await select(page, HITL);
  await expect(page.locator('.mr-detail h2')).toHaveText('Own approval step');
  await expect(section(page).locator('.ev-list > li')).toContainText('#20');
  await expect(section(page).locator('.callout')).toHaveCount(0);
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  await select(page, 'MSR-010');
  await expect(section(page).locator('.callout.neutral')).toHaveCount(1);
});

test('a confirmation without a record stays valid and recognizable', async ({ page }, info) => {
  await register(page, info);
  const verification = { method: 'Workshop', verifiedBy: 'Risk board', verifiedAt: '2026-05-04', result: 'effective' };
  await setMeasure(page, HITL, { status: 'verified', verification });
  await select(page, HITL);
  await expect(section(page).locator('.pill').first()).toHaveText(say(info, 'Wirksam', 'Effective'));
  await expect(section(page)).toContainText(say(info, 'Die Bestätigung bleibt gültig.', 'The verification remains valid.'));
  await expect(section(page).locator('.kv')).toContainText('Risk board');
  await expect(page.locator('.mr-detail').getByText('Workshop')).toHaveCount(1);
  await expect(page.locator('.rk-kpi', { hasText: say(info, 'Wirksamkeit bestätigt', 'Verified effective') })).toContainText(say(info, 'davon 1 ohne Nachweis', 'of which 1 without evidence'));
  await page.locator('#mr-filter-evidence').selectOption('effective');
  await expect(page.locator('.mr-row')).toHaveCount(1);
  await expect(page.locator('.mr-row')).toContainText(say(info, 'Ohne Nachweis bestätigt', 'Verified without evidence'));
  await expectCleanLayout(page, [1100, 1440]);
  await button(page, info, 'Nachweis erfassen', 'Record evidence').click();
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(section(page).locator('.pill.neutral')).toHaveCount(0);
  const m = await measureOf(page, HITL);
  expect(m.status).toBe('verified');
  // The earlier confirmation stays readable in the history of the measure.
  expect(m.history.at(-1).note).toMatch(/Workshop, Risk board/);
});

test('filter, order and entry point of the evidence', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await fill(page, { result: 'effective' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  const rows = page.locator('.mr-row');
  const filter = page.locator('#mr-filter-evidence');
  await expect(rows).toHaveCount(36);
  await filter.selectOption('effective');
  await expect(rows).toHaveCount(1);
  await filter.selectOption('unproven');
  await expect(rows).toHaveCount(36);
  await filter.selectOption('all');
  await expect(page.locator('.mr-filters select').first()).toHaveValue('active');
  await filter.selectOption('gaps');
  await expect(rows).toHaveCount(0);
  await expect(page.locator('.mr-list .empty')).toBeVisible();
  await button(page.locator('.mr-list'), info, 'Filter zurücksetzen', 'Reset filters').click();
  await expect(rows).toHaveCount(36);
  await expect(filter).toHaveValue('all');
  await page.locator('.mr-filters .field', { hasText: say(info, 'Sortierung', 'Sort') }).locator('select').selectOption('reduction');
  const by = (await rows.locator('.nw.num').allTextContents()).map((x) => x.match(/: (\d+) → (\d+)$/).slice(1).map(Number)).map(([a, b]) => a - b);
  expect(by.length).toBeGreaterThan(20);
  expect(by).toEqual([...by].sort((a, b) => b - a));
  await go(page, 'uebersicht');
  await go(page, 'massnahmen?nachweis=unproven');
  await expect(filter).toHaveValue('unproven');
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
});

test('CSV carries the evidence and no formula', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await section(page).locator('input[type=file]').setInputFiles(file('=cmd.txt', 'x'));
  await expect(section(page).locator('.ev-hash')).toHaveCount(1);
  await fill(page, { result: 'effective', by: '@Audit; "IT"', reference: '=HYPERLINK("https://example.org")' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
  await page.locator('#mr-filter-evidence').selectOption('effective');
  const csv = await download(page, () => button(page, info, 'Als CSV exportieren', 'Export as CSV').click());
  expect(csv.name).toMatch(/\.csv$/);
  expect(csv.text.charCodeAt(0)).toBe(0xfeff);
  const [head, line, ...rest] = csv.text.slice(1).split('\r\n');
  expect(rest).toEqual([]);
  expect(head.split(';')).toHaveLength(22);
  expect(head).toContain(say(info, 'Nachweisstand;Art der Prüfung;Geprüft von;Geprüft am;Nachweis gültig bis;Fundstelle;Datei;Prüfsumme (SHA-256)', 'State of evidence;Type of check;Checked by;Checked on;Evidence valid until;Location of the evidence;File;Checksum (SHA-256)'));
  expect(line).toContain(`"'@Audit; ""IT""";`);
  expect(line).toContain(`"'=HYPERLINK(""https://example.org"")";'=cmd.txt;${sha('x')}`);
  await page.locator('#mr-filter-evidence').selectOption('all');
  const all = await download(page, () => button(page, info, 'Als CSV exportieren', 'Export as CSV').click());
  const lines = all.text.split('\r\n');
  expect(lines).toHaveLength(37);
  expect(lines[1]).toContain(say(info, 'Wirksamkeit offen', 'Effectiveness not verified'));
});

test('evidence travels in the project file', async ({ page, browser }, info) => {
  await register(page, info);
  await select(page, HITL);
  await section(page).locator('input[type=file]').setInputFiles(file('report.txt', 'x'));
  await expect(section(page).locator('.ev-hash')).toHaveCount(1);
  await fill(page, { result: 'partial', note: 'Second line\nof the note' });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Teilweise wirksam', 'Partly effective'));
  const { oversight } = await reload(page);
  const exported = await download(page, async () => {
    await button(page, info, 'Projekt', 'Project').click();
    await page.getByRole('menuitem', { name: say(info, /^Projektdatei exportieren/, /^Export project file/) }).click();
  });
  const path = info.outputPath('evidence.ai-risk-project.json');
  fs.writeFileSync(path, exported.bytes);
  const context = await browser.newContext({ locale: info.project.use.locale });
  const other = await context.newPage();
  await other.clock.setFixedTime(new Date(`${TODAY}T10:00:00`));
  await other.goto(APP_URL);
  await importProject(other, info, path);
  expect((await docOf(other)).oversight).toEqual(oversight);
  await go(other, `massnahmen?m=${HITL}`);
  await expect(section(other)).toContainText('report.txt');
  await context.close();
});

test('entries of an open form survive another measure, another view and warn before a language change', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await fill(page, { result: 'partial', reference: 'Draft of this measure' });
  await page.locator('.mr-row[aria-selected=false]').first().click();
  await expect(page.locator('#ev-reference')).toHaveValue('');
  await go(page, 'uebersicht');
  await go(page, `massnahmen?m=${HITL}`);
  await expect(page.locator('#ev-reference')).toHaveValue('Draft of this measure');
  await expect(page.locator('#ev-result input[value=partial]')).toBeChecked();
  await page.getByRole('button', { name: say(info, /^Sprache/, /^Language/) }).click();
  await page.getByRole('menuitem', { name: langOf(info) === 'de' ? 'English' : 'Deutsch' }).or(page.locator('.pop button', { hasText: langOf(info) === 'de' ? 'English' : 'Deutsch' })).first().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await button(page.getByRole('dialog'), info, 'Abbrechen', 'Cancel').click();
  await button(page, info, 'Eingaben verwerfen', 'Discard entries').click();
  await expect(page.locator('#ev-reference')).toHaveValue('');
  expect((await docOf(page)).oversight).toBeUndefined();
});

test('entries of a check survive the switch to another assessment and stay out of it', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await fill(page, { result: 'partial', reference: 'Draft of this measure', note: 'Open point' });
  await go(page, 'uebersicht');
  await go(page, `massnahmen?m=${HITL}`);
  const pill = page.locator('.mr-row[aria-selected=true]').getByText(say(info, 'Eingabe nicht gespeichert', 'Unsaved input'));
  await expect(pill).toBeVisible();
  const open = (id) => page.evaluate((x) => void window.__rkfShell.ctx.store.openAssessment(x), id);
  const active = () => page.evaluate(() => window.__rkfShell.ctx.store.activeId);
  const first = await active();
  const measures = (await docOf(page)).measures;
  const second = await page.evaluate(async (ms) => {
    const { store } = window.__rkfShell.ctx;
    const id = store.createAssessment({ name: 'Second' });
    await store.created(id);
    store.set('measures', ms);
    return id;
  }, measures);
  await expect.poll(active).toBe(second);
  await select(page, HITL);
  await expect(page.locator('#ev-reference')).toHaveValue('');
  await open(first);
  await expect.poll(active).toBe(first);
  await select(page, HITL);
  await expect(page.locator('#ev-reference')).toHaveValue('Draft of this measure');
  await expect(page.locator('#ev-note')).toHaveValue('Open point');
  await expect(page.locator('#ev-result input[value=partial]')).toBeChecked();
  await save(page, info);
  expect(await recordsOf(page, HITL)).toHaveLength(1);
  await expect(pill).toHaveCount(0);
});

test('a check is recorded with the keyboard alone', async ({ page }, info) => {
  await register(page, info);
  await select(page, HITL);
  await statusButton(page, info, 'Wirksamkeit bestätigt', 'Verified effective').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#ev-checkedBy')).toBeFocused();
  await page.keyboard.type('Internal audit');
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Shift+Tab');
  // The arrow keys move through the results like through any group of options.
  await page.locator('#ev-result input:checked').focus();
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('#ev-result input[value=partial]')).toBeChecked();
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#ev-result input[value=effective]')).toBeFocused();
  await page.locator('#ev-reference').focus();
  await page.keyboard.type('Case 118');
  await page.keyboard.press('Tab');
  await expect(page.locator('#ev-file')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('#ev-note')).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.locator('#ev-title')).toBeFocused();
  await expect(state(page)).toHaveText(say(info, 'Wirksam', 'Effective'));
});

test('layout of every state in all widths @dark', async ({ page }, info) => {
  await register(page, info, { example: 'kundenportal' });
  const items = (await docOf(page)).measures.items;
  const id = items.find((m) => m.status === 'implemented').id;
  const shot = (name) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  await select(page, items.find((m) => m.status === 'in_progress').id);
  await expectCleanLayout(page);
  await setMeasure(page, id, { links: [20, 39, 9, 10].map((threatId) => ({ type: 'threat', threatId })) });
  await select(page, id);
  await expectCleanLayout(page);
  await save(page, info);
  await section(page).locator('input[type=file]').setInputFiles(file(`${'very-long-file-name-'.repeat(8)}.txt`, 'x'));
  await expect(section(page).locator('.ev-hash')).toHaveCount(1);
  await expectCleanLayout(page);
  await shot('form');
  await fill(page, { result: 'ineffective', by: 'Department of independent quality assurance and internal audit', reference: `https://records.example.org/${'evidence/'.repeat(20)}118`, note: 'word '.repeat(80) });
  await save(page, info);
  await expect(state(page)).toHaveText(say(info, 'Nicht wirksam', 'Ineffective'));
  await expectCleanLayout(page);
  await setMeasure(page, id, { status: 'implemented' });
  await button(page, info, 'Neue Prüfung erfassen', 'Record a new check').click();
  await section(page).locator('input[type=file]').first().setInputFiles(file('second.txt', 'y'));
  await expect(section(page).locator('.ev-hash')).toHaveCount(1);
  await fill(page, { result: 'effective' });
  await save(page, info);
  await section(page).locator('details.disc summary').click();
  await section(page).locator('input[type=file]').first().setInputFiles(file('other.txt', 'z'));
  await expect(section(page).locator('.callout.bad')).toHaveCount(1);
  await expectCleanLayout(page);
  await shot('record');
});
