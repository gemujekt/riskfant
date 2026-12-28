// Review after changes, from the report of a change to its completion: every kind of change, points taken
// out with a reason, the way to each place, reload, undo, project file, own catalogue and keyboard.
import { APP_URL, activeId, docOf, download, examplePath, expect, expectCleanLayout, go, importProject, openApp, openAssessment, openExample, reload, saved, say, test } from './helpers.mjs';
import fs from 'node:fs';
import * as TH from '../../src/data/threats/state-shape.js';
import { withPanelAxisValue } from '../../src/data/risk-model/evaluation.js';
import { ISO_3X3_RISK_MODEL } from '../../src/data/risk-models/iso-3x3.js';

const EXAMPLE = 'rechnungsagent';
const kind = (page, id) => page.locator(`input[name="ue-kind"][value="${id}"]`);
const pick = (page, id) => kind(page, id).check({ force: true });
const inBox = (page, key) => page.locator(`[data-fk="ue-in:${key}"]`);
const doneBox = (page, key) => page.locator(`[data-fk="ue-done:${key}"]`);
const start = (page, info) => page.getByRole('button', { name: say(info, 'Überprüfung starten', 'Start review') });
const complete = (page, info) => page.getByRole('button', { name: say(info, 'Überprüfung abschließen', 'Complete review') });
const note = (page) => page.locator('#ue-note');
const undo = (page, info) => page.locator('.toast').getByRole('button', { name: say(info, 'Rückgängig', 'Undo') }).click();
const review = async (page) => (await docOf(page)).oversight?.review;
const set = (page, path, value) => page.evaluate(([p, v]) => window.__rkfShell.ctx.store.set(p, v), [path, value]);
const points = (page) => page.locator('[data-fk^="ue-in:"]').evaluateAll((l) => l.map((e) => e.dataset.fk.slice(6)));

async function begin(page, info, id, { option, text = 'Neue Fassung seit 20.12.2026' } = {}) {
  await pick(page, id);
  if (option) await page.locator('#ue-option').selectOption(option);
  await note(page).fill(text);
  await start(page, info).click();
  await expect(page.locator('#ue-run-h')).toBeFocused();
}
async function checkAll(page) {
  for (const box of await page.locator('[data-fk^="ue-done:"]').all()) await box.check();
}

/** A complete rating as the interface stores it: protection need, inherent and residual pair. */
function rated(s, inherent, residual) {
  let e = TH.withS(TH.withRelevant(TH.blankEntry(), true), s);
  ['lto', 'vf'].forEach((field, i) => {
    e = TH.withResidualField(TH.withInherentField(e, field, inherent[i]), field, residual[i]);
  });
  return e;
}
const notRelevant = (text) => TH.withNonRelevanceJustification(TH.withRelevant(TH.blankEntry(), false), text);
/** Writes ratings by threat number and keeps the others. */
const rate = (page, entries) =>
  page.evaluate((list) => {
    const { store } = window.__rkfShell.ctx;
    const a = JSON.parse(JSON.stringify(store.get('assessments')));
    for (const [number, entry] of Object.entries(list)) {
      delete a[`T-${number.padStart(3, '0')}`];
      delete a[number];
      if (entry) a[number] = entry;
    }
    store.set('assessments', a);
  }, entries);

const block = {
  v: 1, decisions: {
    10: { type: 'accept', decidedBy: 'Head of Finance', role: '', decidedAt: '2026-12-01T10:00:00.000Z', validUntil: '2020-06-30', reason: 'x', conditions: '', score: 9, modelId: 'riskfant-default' },
  }, decisionHistory: [], evidence: {},
  release: { type: 'released', decidedBy: 'Board', role: '', decidedAt: '2026-12-01T10:00:00.000Z', conditions: '', nextReview: '2099-06-30', version: 'v1.5', fingerprint: 'earlier' },
  releaseHistory: [], review: null, reviewHistory: [],
};
const proof = (id) => ({ id: `${id}.1`, result: 'effective', method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-01', reference: 'Case 1', fileName: '', sha256: '', validUntil: '2099-12-01', note: '', recordedAt: '2026-12-01T10:00:00.000Z' });
/** A measure of the example that belongs to the given threat. */
const measureFor = async (page, number) =>
  (await docOf(page)).measures.items.find((m) => m.links.some((l) => l.type === 'threat' && Number(l.threatId) === number)).id;

test('every kind of change shows its points @dark', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await expect(start(page, info)).toHaveCount(0);
  await expectCleanLayout(page);
  const expected = {
    model: { has: ['relevance:67', 'assessment:10', 'legal:gdpr.processors'], not: ['assessment:20'] },
    tool: { has: ['assessment:20', 'relevance:47', 'legal:gdpr.processors'], not: ['legal:euAiAct.role'] },
    data: { has: ['assessment:10', 'legal:gdpr.data', 'legal:gdpr.dpia'], not: ['assessment:20'] },
    architecture: { option: 'multiAgent', has: ['relevance:47', 'relevance:59', 'assessment:36', 'legal:euAiAct.role'], not: ['assessment:1'] },
    users: { option: 'customersPublic', has: ['legal:euAiAct.transparency', 'legal:gdpr.information'], not: ['legal:gdpr.breach'] },
    purpose: { option: 'decisionSupport', has: ['legal:euAiAct.classification', 'legal:gdpr.purpose'], not: ['legal:gdpr.breach'] },
    incident: { option: '17', has: ['assessment:17', 'assessment:10', 'legal:gdpr.breach'], not: ['legal:gdpr.dpia'] },
  };
  for (const [id, { option, has, not }] of Object.entries(expected)) {
    await pick(page, id);
    if (option) {
      // Without the choice there is nothing to preview or start yet.
      await expect(start(page, info)).toHaveCount(0);
      expect(await points(page)).toEqual([]);
      await page.locator('#ue-option').selectOption(option);
    }
    await expect(start(page, info)).toBeVisible();
    const list = await points(page);
    for (const key of has) expect(list, `${id} asks for ${key}`).toContain(key);
    for (const key of not) expect(list, `${id} leaves out ${key}`).not.toContain(key);
    expect(new Set(list).size).toBe(list.length);
    await expectCleanLayout(page);
  }
  await pick(page, 'catalogue');
  // A project file brings no recorded state; the next change of the assessment records one.
  await expect(page.getByText(say(info, /kein früherer Katalogstand festgehalten/, /No earlier catalog state is recorded/))).toBeVisible();
  await set(page, 'project.owner', 'Finance');
  await expect(page.getByText(say(info, /zuletzt mit dem Katalog dieser Anwendung bearbeitet/, /last edited with the catalog of this application/))).toBeVisible();
  await expect(page.getByText(say(info, /lässt sich daran nicht feststellen/, /does not show whether/))).toBeVisible();
  await expect(start(page, info)).toHaveCount(0);
  await expectCleanLayout(page);
  // Looking at a change stores nothing.
  expect((await docOf(page)).oversight).toBeUndefined();
});

test('the preview shows the earlier justification word for word', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await pick(page, 'architecture');
  await page.locator('#ue-option').selectOption('multiAgent');
  // The example says itself that #59 has to be assessed again with a multi-agent architecture.
  const { assessments } = JSON.parse(fs.readFileSync(examplePath(info, EXAMPLE), 'utf8'));
  for (const number of [47, 59]) {
    const text = assessments[`T-0${number}`].nonRelevanceJustification;
    expect(text).toMatch(say(info, /Agent/, /agent/));
    await expect(page.locator('.ue-item', { has: inBox(page, `relevance:${number}`) }).locator('.ue-earlier p')).toHaveText(text);
  }
});

test('from the report to completion, with reload and a second change @dark', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await pick(page, 'tool');
  // The description is required; the field says so and gets the focus.
  await start(page, info).click();
  await expect(note(page)).toBeFocused();
  await expect(note(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByRole('alert').filter({ hasText: say(info, 'Beschreiben Sie die Änderung', 'Describe the change') })).toBeVisible();
  await expectCleanLayout(page);
  await note(page).fill('ERP-Schnittstelle 4.2, <b>Schreibzugriff</b> seit 20.12.2026');
  // A point goes out only with a reason. The next one starts with the same reason.
  await inBox(page, 'legal:gdpr.processors').uncheck();
  await start(page, info).click();
  await expect(page.locator('[data-ue-reason]')).toBeFocused();
  await page.locator('[data-ue-reason]').fill('Kein neuer Empfänger');
  await inBox(page, 'relevance:47').uncheck();
  await expect(page.locator('[data-fk="ue-why:relevance:47"]')).toHaveValue('Kein neuer Empfänger');
  await inBox(page, 'relevance:47').check();
  const before = await docOf(page);
  const asked = (await points(page)).length - 1;
  await start(page, info).click();
  await expect(page.locator('#ue-run-h')).toBeFocused();
  await expect(page.locator('.ue-note')).toHaveText('ERP-Schnittstelle 4.2, <b>Schreibzugriff</b> seit 20.12.2026');
  let r = await review(page);
  expect(r.kind).toBe('tool');
  expect(r.items.filter((x) => x.params.excluded).map((x) => [x.ref, x.params.excluded])).toEqual([['gdpr.processors', 'Kein neuer Empfänger']]);
  // Nothing but the review was written.
  expect((await docOf(page)).assessments).toEqual(before.assessments);
  expect((await docOf(page)).project.systemProfile).toEqual(before.project.systemProfile);
  await expect(complete(page, info)).toBeDisabled();
  await expect(page.locator('.rail')).toContainText(say(info, `${asked} Punkte offen`, `${asked} points open`));
  await expectCleanLayout(page);

  // Check off, keep the focus, reload in between.
  await doneBox(page, 'assessment:10').check();
  await expect(doneBox(page, 'assessment:10')).toBeFocused();
  await reload(page);
  await expect(doneBox(page, 'assessment:10')).toBeChecked();
  await expect(page.getByText(say(info, `1 von ${asked} Punkten geprüft`, `1 of ${asked} points checked`))).toBeVisible();
  await expect(page.locator('input[name="ue-kind"]')).toHaveCount(0);
  // A point taken out comes back.
  await page.getByText(say(info, 'Herausgenommene Punkte', 'Points taken out')).click();
  await page.getByRole('button', { name: say(info, /^Doch prüfen/, /^Check after all/) }).click();
  await expect(doneBox(page, 'legal:gdpr.processors')).not.toBeChecked();

  await checkAll(page);
  await expect(complete(page, info)).toBeEnabled();
  await expectCleanLayout(page);
  await complete(page, info).click();
  await expect(page.locator('[data-ue-result]')).toBeFocused();
  await expect(page.locator('[data-ue-result]')).toContainText(say(info, 'liegt keine Freigabe vor', 'There is no release'));
  r = await review(page);
  expect(r.completedAt).toBeTruthy();
  await page.locator('details.disc', { hasText: say(info, 'Neues Werkzeug', 'New tool') }).locator('summary').click();
  await expect(page.locator('.disc .ue-note')).toContainText('ERP-Schnittstelle');
  await expectCleanLayout(page);

  // The next change starts from scratch; the first review stays in the history.
  await begin(page, info, 'data', { text: 'Archiv angebunden' });
  const doc = await reload(page);
  expect(doc.oversight.review.kind).toBe('data');
  expect(doc.oversight.reviewHistory.map((x) => x.kind)).toEqual(['tool']);
  await expect(page.locator('details.disc summary')).toHaveCount(1);
});

test('a further change during a review, and a review started by mistake @dark', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  const id = await measureFor(page, 10);
  await set(page, 'oversight', { ...block, release: null, evidence: { [id]: [proof(id)] } });
  await pick(page, 'tool');
  await note(page).fill('ERP');
  await start(page, info).click();
  const before = (await review(page)).items;
  await page.locator('[data-fk="ue-done:assessment:10"]').check();

  // An incident does not wait for the end of the review.
  const more = page.getByRole('button', { name: say(info, 'Weitere Änderung melden', 'Report another change') });
  await more.click();
  await expect(page.locator('.ue-kind', { hasText: say(info, 'Regelmäßige Überprüfung', 'Regular review') })).toHaveCount(0);
  await pick(page, 'incident');
  await page.locator('#ue-option').selectOption('10');
  await note(page).fill('Gefälschte Rechnung');
  await expectCleanLayout(page);
  await page.getByRole('button', { name: say(info, 'Punkte hinzufügen', 'Add points') }).click();
  await expect(page.locator('#ue-run-h')).toBeFocused();
  await expect(more).toBeVisible();
  await expect(page.locator('main')).toContainText('Gefälschte Rechnung');
  await expect(page.locator('[data-ue-item="legal:gdpr.breach"]')).toContainText(say(info, '72 Stunden', '72 hours'));
  await expect(page.locator('[data-fk="ue-done:assessment:10"]')).not.toBeChecked();
  const joined = await review(page);
  expect(joined.items.length).toBeGreaterThan(before.length);
  expect(joined.further.map((x) => [x.kind, x.option])).toEqual([['incident', '10']]);
  await expectCleanLayout(page);

  // Discarding needs a reason; the evidence counts again and the history says why.
  await page.getByRole('button', { name: say(info, /^Überprüfung verwerfen/, /^Discard review/) }).click();
  const dialog = page.getByRole('dialog');
  const confirm = dialog.getByRole('button', { name: say(info, 'Verwerfen', 'Discard'), exact: true });
  await confirm.click();
  await expect(dialog.locator('textarea')).toHaveAttribute('aria-invalid', 'true');
  await expectCleanLayout(page);
  await dialog.locator('textarea').fill('Versehentlich gestartet');
  await confirm.click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('details', { hasText: 'Versehentlich gestartet' }).locator('.pill').first()).toHaveText(say(info, 'Verworfen', 'Discarded'));
  const stored = (await reload(page)).oversight;
  expect(stored.review).toBe(null);
  expect(stored.evidence[id][0].renewSince).toBeUndefined();
  await expect(page.locator('.ue-kind').first()).toBeVisible();
});

test('the way to a place and back', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await begin(page, info, 'incident', { option: '17', text: 'Abfluss über ein Protokoll' });
  const open = (key) => page.locator(`[data-fk="ue-go:${key}"]`).click();
  const hash = () => page.evaluate(() => location.hash);
  await open('assessment:20');
  await expect(page.locator('.wb-row[aria-selected="true"]')).toContainText('20');
  await page.locator('.rail a[href="#/ueberpruefung"]').click();
  await expect(doneBox(page, 'assessment:20')).toBeFocused();
  await expect(doneBox(page, 'assessment:20')).toBeInViewport();
  await open('legal:gdpr.breach');
  expect(await hash()).toBe('#/dsgvo/bewertung?sec=meldung');
  await expect(page.locator('#ds-sec-h')).toContainText(say(info, 'Meldepflichten', 'Breach'));
  await go(page, 'ueberpruefung');
  await open('legal:euAiAct.incident');
  expect(await hash()).toBe('#/kivo/pflichten');
  // A rating changed in between shows up at its point, with the value at the start.
  const score = (await review(page)).items.find((x) => x.ref === '20').params.score;
  await rate(page, { 20: rated(3, [4, 4], [4, 4]) });
  await go(page, 'ueberpruefung');
  await expect(page.locator('[data-ue-item="assessment:20"]')).toContainText(say(info, `Zu Beginn ${score}`, `${score} at the start`));
  await expect(page.locator('[data-ue-item="assessment:20"]')).toContainText('(11)');
  await expect(page.locator('[data-ue-item="assessment:10"]')).not.toContainText(say(info, 'Zu Beginn', 'at the start'));
});

test('effect on evidence, release and dates @dark', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  const id = await measureFor(page, 10);
  const other = await measureFor(page, 20);
  await set(page, 'oversight', { ...block, evidence: { [id]: [proof(id)], [other]: [proof(other)] } });
  await expect(page.getByText(say(info, 'Nächste Überprüfung laut Freigabe', 'Next review according to the release'))).toBeVisible();
  await expect(page.locator('.ue-dates li').first()).toContainText(say(info, 'Überschritten', 'Passed'));
  await expect(page.locator('.rail')).toContainText(say(info, 'Termin fällig', 'Date due'));
  await expectCleanLayout(page);
  // Evidence a release rests on has its date here as well; #20 needs no decision, so its measure has none.
  const evidence = page.getByRole('button', { name: say(info, /^Nachweis öffnen/, /^Open evidence/) });
  await expect(evidence).toHaveCount(1);
  await evidence.click();
  expect(await page.evaluate(() => location.hash)).toBe(`#/massnahmen?m=${id}`);
  await go(page, 'ueberpruefung');
  await page.getByRole('button', { name: say(info, /^Entscheidung öffnen/, /^Open decision/) }).click();
  expect(await page.evaluate(() => location.hash)).toBe('#/freigabe?t=10');
  await go(page, 'ueberpruefung');

  await pick(page, 'tool');
  await expect(inBox(page, `evidence:${id}`)).toBeChecked();
  // The evidence goes with its threat, and comes back with it.
  await inBox(page, 'assessment:10').uncheck();
  await expect(inBox(page, `evidence:${id}`)).toHaveCount(0);
  await inBox(page, 'assessment:10').check();
  await inBox(page, `evidence:${other}`).uncheck();
  await page.locator('[data-ue-reason]').fill('Unabhängig vom Werkzeug');
  await note(page).fill('Neue Schnittstelle');
  await start(page, info).click();
  let o = (await docOf(page)).oversight;
  expect(o.evidence[id][0].renewSince).toBeTruthy();
  expect(o.evidence[other][0].renewSince).toBeUndefined();
  await expect(page.locator(`[data-ue-item="evidence:${id}"]`)).toContainText(say(info, 'Zu erneuern', 'Due for renewal'));
  // Undo takes back the review and its marks, and the draft is there again.
  await undo(page, info);
  o = (await docOf(page)).oversight;
  expect(o.review).toBeNull();
  expect(o.evidence[id][0].renewSince).toBeUndefined();
  await expect(note(page)).toHaveValue('Neue Schnittstelle');
  await expect(page.locator('[data-ue-reason]')).toHaveValue('Unabhängig vom Werkzeug');
  await start(page, info).click();
  await checkAll(page);
  await complete(page, info).click();
  await expect(page.locator('[data-ue-result]')).toContainText(say(info, 'ist zu erneuern', 'has to be renewed'));
  await expectCleanLayout(page);
  await undo(page, info);
  await expect(complete(page, info)).toBeEnabled();
  await complete(page, info).click();
  await page.locator('[data-ue-result] button').click();
  expect(await page.evaluate(() => location.hash)).toBe('#/freigabe?tab=release');
});

test('the system profile follows on request', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  const before = (await docOf(page)).project;
  await pick(page, 'users');
  await page.locator('#ue-option').selectOption('minors');
  await expect(page.locator('[data-fk="ue-profile"]')).toBeChecked();
  await note(page).fill('Schulprojekt');
  await start(page, info).click();
  let p = (await docOf(page)).project;
  expect(p.systemProfile.users).toEqual([...before.systemProfile.users.filter((x) => x !== 'dataSubjectsTraining'), 'minors', 'dataSubjectsTraining']);
  expect(p.userGroup).toBe('both');
  await undo(page, info);
  expect((await docOf(page)).project).toEqual(before);
  await page.locator('[data-fk="ue-profile"]').uncheck();
  await start(page, info).click();
  expect((await docOf(page)).project).toEqual(before);
  await page.getByRole('button', { name: say(info, 'Im Systemprofil ergänzen', 'Add to the system profile') }).click();
  await expect(page.getByRole('button', { name: say(info, 'Im Systemprofil ergänzen', 'Add to the system profile') })).toHaveCount(0);
  p = (await docOf(page)).project;
  expect(p.systemProfile.users).toContain('minors');
  // An answer entered in the profile beforehand can still be reported.
  await checkAll(page);
  await complete(page, info).click();
  await pick(page, 'users');
  await page.locator('#ue-option').selectOption('minors');
  await expect(page.getByText(say(info, 'steht bereits im Systemprofil', 'is already part of the system profile'))).toBeVisible();
  expect(await points(page)).toContain('relevance:27');
});

test('without a system profile the preview says what it compares with', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await set(page, 'project.systemProfile', undefined);
  const { systemTypes } = (await docOf(page)).project;
  await pick(page, 'users');
  await page.locator('#ue-option').selectOption('minors');
  await expect(page.getByText(say(info, 'Das Systemprofil ist noch leer', 'The system profile is still empty'))).toBeVisible();
  await expectCleanLayout(page);
  await note(page).fill('Schulprojekt');
  await start(page, info).click();
  const p = (await docOf(page)).project;
  expect(p.systemProfile.users).toEqual(['minors']);
  // A field whose question is still open keeps its value.
  expect(p.systemTypes).toEqual(systemTypes);
});

test('a running review travels in the project file', async ({ page, browser }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await begin(page, info, 'architecture', { option: 'multiAgent' });
  await doneBox(page, 'relevance:47').check();
  await saved(page);
  const file = await download(page, async () => {
    await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
    await page.getByRole('menuitem', { name: say(info, /^Projektdatei exportieren/, /^Export project file/) }).click();
  });
  const path = info.outputPath('review.ai-risk-project.json');
  fs.writeFileSync(path, file.bytes);
  const other = await (await browser.newContext({ locale: info.project.use.locale })).newPage();
  await other.goto(APP_URL);
  await importProject(other, info, path);
  await go(other, 'ueberpruefung');
  expect(await review(other)).toEqual(await review(page));
  await expect(doneBox(other, 'relevance:47')).toBeChecked();
  await checkAll(other);
  await complete(other, info).click();
  expect((await review(other)).completedAt).toBeTruthy();
  await other.context().close();
});

test('an empty assessment waits, a started one names what is open anyway @dark', async ({ page }, info) => {
  await openApp(page, 'ueberpruefung');
  await expect(page.getByText(say(info, 'Noch nichts zu überprüfen', 'Nothing to review yet'))).toBeVisible();
  await expect(kind(page, 'model')).toHaveCount(0);
  await expectCleanLayout(page);
  // The first decision opens the area. Everything else is still open, so it is no point of a review.
  await rate(page, { 20: notRelevant('Kein Agent') });
  await pick(page, 'tool');
  expect(await points(page)).toEqual(['relevance:20']);
  await expect(page.getByText(say(info, /ohnehin offen: #1 /, /open anyway: #1 /))).toBeVisible();
  await expect(page.getByText(say(info, 'Der DSGVO-Check ist noch nicht begonnen', 'The GDPR Check has not been started'))).toBeVisible();
  await expectCleanLayout(page);
  await pick(page, 'data');
  await expect(page.getByText(say(info, 'keinen beantworteten Punkt', 'does not affect any point'))).toBeVisible();
  await expect(start(page, info)).toHaveCount(0);
  await expectCleanLayout(page);
});

test('own threats are left to the user', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  const own = (n, name) => ({ id: n, number: n, name, phaseId: 'production', phase: 'production', type: 'tech', riskType: 'tech', desc: 'x', mit: [], custom: true });
  await set(page, 'customThreats', [own(101, 'Ausfall der <i>Bankschnittstelle</i>'), own(102, 'Noch offen')]);
  await rate(page, { 101: rated(2, [4, 4], [3, 3]) });
  await pick(page, 'tool');
  await expect(page.locator('.ue-own li')).toHaveText(['#101 Ausfall der <i>Bankschnittstelle</i>']);
  await expectCleanLayout(page);
  await page.locator('[data-fk="ue-add:101"]').check();
  await note(page).fill('Neue Schnittstelle');
  await start(page, info).click();
  await expect(page.locator('[data-ue-item="assessment:101"]')).toContainText(say(info, 'Von Ihnen ausgewählt', 'Selected by you'));
  // A threat that is deleted while the review runs stays as a point that can be checked off.
  await set(page, 'customThreats', []);
  const row = page.locator('[data-ue-item="assessment:101"]');
  await expect(row).toContainText(say(info, 'Nicht mehr vorhanden', 'No longer available'));
  await expect(row.getByRole('button')).toHaveCount(0);
  await doneBox(page, 'assessment:101').check();
  await expectCleanLayout(page);
});

test('an own catalogue without the known groups', async ({ page }, info) => {
  await openApp(page, 'risiko/bedrohungen');
  const threat = (n) => ({ id: `T-${String(n).padStart(3, '0')}`, number: n, name: `Eigene Gefahr ${n}`, description: `Beschreibung ${n}`, phaseId: 'production', riskType: 'tech', recommendedMitigations: [{ id: `T-${String(n).padStart(3, '0')}.mit.1`, label: `Maßnahme ${n}`, type: 'preventive' }], mappings: {} });
  const catalog = { schemaVersion: '3.1', catalogId: 'own.catalogue', version: '1.0', name: 'Hauskatalog', threats: [10, 20, 47].map(threat) };
  await page.getByRole('button', { name: say(info, /^Katalog/, /^Catalog/) }).first().click();
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('menuitem', { name: say(info, /importieren/, /[Ii]mport/) }).click(),
  ]);
  await chooser.setFiles({ name: 'catalog.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(catalog)) });
  await expect.poll(async () => (await docOf(page)).threatCatalog?.catalogId).toBe('own.catalogue');
  await rate(page, { 10: rated(3, [4, 4], [3, 3]), 20: notRelevant('Entfällt'), 47: rated(1, [1, 1], [1, 1]) });
  await go(page, 'ueberpruefung');
  // The same numbers as in the shipped catalogue, other threats: no rule applies.
  for (const id of ['model', 'tool', 'data']) {
    await pick(page, id);
    expect(await points(page)).toEqual([]);
    await expect(page.locator('.ue-own li')).toHaveText(['#10 Eigene Gefahr 10', '#20 Eigene Gefahr 20', '#47 Eigene Gefahr 47']);
  }
  await pick(page, 'architecture');
  await page.locator('#ue-option').selectOption('multiAgent');
  await expect(page.locator('.ue-own li')).toHaveCount(3);
  await expectCleanLayout(page);
  await pick(page, 'catalogue');
  await expect(page.getByText(say(info, 'verwendet einen eigenen Katalog', 'uses its own catalog'))).toBeVisible();
  await expect(start(page, info)).toHaveCount(0);
  await pick(page, 'incident');
  await page.locator('#ue-option').selectOption('47');
  expect(await points(page)).toEqual(['assessment:47']);
  await note(page).fill('Vorfall');
  await start(page, info).click();
  await expect(page.locator('#ue-run-h')).toContainText('#47 Eigene Gefahr 47');
});

test('the history keeps the names after another catalogue was imported', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  const nameOf = (number) => page.locator(`#ue-option option[value="${number}"]`).textContent();
  await pick(page, 'incident');
  const names = [await nameOf(17), await nameOf(10)];
  await begin(page, info, 'incident', { option: '17' });
  await checkAll(page);
  await complete(page, info).click();
  const threat = (n) => ({ id: `T-0${n}`, number: n, name: `Eigene Gefahr ${n}`, description: `Beschreibung ${n}`, phaseId: 'production', riskType: 'tech', recommendedMitigations: [{ id: `T-0${n}.mit.1`, label: `Maßnahme ${n}`, type: 'preventive' }], mappings: {} });
  await set(page, 'threatCatalog', { schemaVersion: '3.1', catalogId: 'own.catalogue', version: '1.0', name: 'Hauskatalog', threats: [10, 17].map(threat) });
  await go(page, 'ueberpruefung');
  const entry = page.locator('details.disc', { hasText: say(info, 'Sicherheitsvorfall', 'Security incident') });
  await expect(entry.locator('summary')).toContainText(names[0]);
  await entry.locator('summary').click();
  for (const name of names) await expect(entry.locator('li b', { hasText: name })).toHaveCount(1);
  await expect(entry).not.toContainText('Eigene Gefahr');
});

test('a new catalogue after an update', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await rate(page, { 79: null });
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const cv = JSON.parse(JSON.stringify(store.get('contentVersion')));
    cv.catalog.version = '2026.11.14.2';
    store.set('contentVersion', cv);
  });
  await pick(page, 'catalogue');
  await expect(page.getByText(say(info, 'mit dem Katalog vom 14. November 2026 bearbeitet', 'with the catalog of November 14, 2026'))).toBeVisible();
  expect(await points(page)).toEqual(['relevance:79']);
  await expectCleanLayout(page);
  await start(page, info).click();
  expect((await review(page)).option).toBe('2026.11.14.2');
  await expect(page.locator('[data-ue-item="relevance:79"]')).toContainText(say(info, 'Relevanz offen', 'elevance'));
});

test('a recommendation that asks for something different in a new catalogue is listed until its status is renewed', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  const add = (updatedAt) =>
    page.evaluate((at) => {
      const { store } = window.__rkfShell.ctx;
      const items = store.get('measures.items').filter((m) => m.id !== 'MSR-900');
      const measure = { ...structuredClone(items[0]), id: 'MSR-900', title: 'Output for display', status: 'implemented', origin: { type: 'catalog', catalogMitigationId: 'T-018.mit.3' }, links: [{ type: 'threat', threatId: 18 }], history: [{ at, type: 'transition', from: 'open', to: 'implemented' }], createdAt: at, updatedAt: at };
      store.set('measures.items', [...items, measure]);
    }, updatedAt);
  await add('2026-12-01T08:00:00.000Z');
  await pick(page, 'catalogue');
  expect(await points(page)).toContain('assessment:18');
  await expect(page.locator('main')).toContainText(say(info, 'verlangt im neuen Katalog etwas anderes', 'asks for something different in the new catalog'));
  await add('2026-12-27T09:00:00.000Z');
  await expect.poll(() => points(page)).not.toContain('assessment:18');
});

test('another risk model keeps its own words', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await page.evaluate(() => {
    const { ctx } = window.__rkfShell;
    ctx.store.ui('risiko.cfg', () => ({})).modelId = 'iso-3x3';
    ctx.store.set('assessments', {});
    ctx.rerender();
  });
  let matrix = TH.withRelevant(TH.blankEntry(), true);
  for (const panel of ['inherent', 'residual'])
    for (const axis of ISO_3X3_RISK_MODEL.axes)
      matrix = withPanelAxisValue(matrix, panel, axis.key, axis.levels.at(-1).value, ISO_3X3_RISK_MODEL);
  await rate(page, { 10: TH.withRelevant(TH.blankEntry(), true), 20: notRelevant('Entfällt'), 36: matrix });
  await pick(page, 'tool');
  expect((await points(page)).filter((x) => !x.startsWith('legal'))).toEqual(['relevance:20', 'assessment:36']);
  await expect(page.locator('.ue-item', { has: inBox(page, 'assessment:36') }).locator('.pill')).toContainText('(9)');
  await expect(page.getByText(say(info, /ohnehin offen: .*#10 /, /open anyway: .*#10 /))).toBeVisible();
  await expectCleanLayout(page);
});

test('a check between the change and its report counts, an earlier one does not', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2027-01-15T10:00:00'));
  await openExample(page, info, EXAMPLE, 'uebersicht');
  const id = await measureFor(page, 10);
  await set(page, 'oversight', { v: 1, evidence: { [id]: [{ id: `${id}.1`, result: 'effective', method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 1', validUntil: '2027-12-20', recordedAt: '2026-12-20T10:00:00.000Z' }] } });
  await go(page, 'ueberpruefung');
  await pick(page, 'tool');
  await note(page).fill('New interface');
  await page.locator('#ue-date').fill('2027-01-16');
  await start(page, info).click();
  await expect(page.locator('#ue-date')).toBeFocused();
  await expect(page.locator('main')).toContainText(say(info, 'spätestens heute', 'today at the latest'));
  await page.locator('#ue-date').fill('2027-01-08');
  await start(page, info).click();
  await expect(page.locator('main')).toContainText(say(info, 'Geändert am 08.01.2027, gemeldet am 15.01.2027', 'Changed on Jan 8, 2027, reported on Jan 15, 2027'));
  await go(page, `massnahmen?m=${id}`);
  const form = page.locator('section.ev');
  if (!(await form.locator('#ev-result').count())) await form.getByRole('button').first().click();
  await form.locator('#ev-result input[value=effective]').check();
  await form.locator('#ev-checkedBy').fill('Audit');
  await form.locator('#ev-reference').fill('Case 2');
  await form.locator('#ev-checkedAt').fill('2027-01-07');
  await form.locator('[data-fk="ev-save"]').click();
  await expect(page.locator('#ev-checkedAt-error')).toContainText(say(info, 'Seit dem 08.01.2027', 'since Jan 8, 2027'));
  await form.locator('#ev-checkedAt').fill('2027-01-08');
  await form.locator('[data-fk="ev-save"]').click();
  await expect(form.locator('h3 + .pill')).toHaveText(say(info, 'Wirksam', 'Effective'));
});

test('everything works with the keyboard', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await page.locator('main h1').focus();
  await page.keyboard.press('Tab');
  await expect(kind(page, 'model')).toBeFocused();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await expect(kind(page, 'data')).toBeFocused();
  await expect(kind(page, 'data')).toBeChecked();
  const outline = await page.locator('input[name="ue-kind"]:checked + .ue-tile').evaluate((e) => getComputedStyle(e).outlineStyle);
  expect(outline).toBe('solid');
  await page.keyboard.press('Tab');
  await expect(note(page)).toBeFocused();
  await page.keyboard.type('Archiv angebunden');
  await page.keyboard.press('Tab');
  await expect(page.locator('#ue-date')).toBeFocused();
  // A date field has a stop for each of its parts.
  for (let i = 0; i < 6 && (await page.locator('#ue-date').evaluate((e) => e === document.activeElement)); i += 1) await page.keyboard.press('Tab');
  await expect(start(page, info)).toBeFocused();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(page.locator('[data-ue-reason]')).toBeFocused();
  await page.keyboard.type('Nicht betroffen');
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(start(page, info)).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#ue-run-h')).toBeFocused();
  // The button for completion is not reachable yet: another change, discard, the way to the first point, its box.
  for (let i = 0; i < 4; i += 1) await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  expect((await review(page)).items.filter((x) => x.done && !x.params.excluded)).toHaveLength(1);
  await expect(page.locator('[data-fk^="ue-done:"]').first()).toBeFocused();
});

test('a reported change stays with its assessment', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  const first = await activeId(page);
  await pick(page, 'tool');
  await note(page).fill('Neue Schnittstelle');
  await page.locator('#ue-date').fill('2026-12-01');
  await inBox(page, 'relevance:47').uncheck();
  await page.locator('[data-ue-reason]').fill('Kein weiterer Agent');
  const draft = async () => {
    await go(page, 'ueberpruefung');
    await expect(kind(page, 'tool')).toBeChecked();
    await expect(note(page)).toHaveValue('Neue Schnittstelle');
    await expect(page.locator('#ue-date')).toHaveValue('2026-12-01');
    await expect(page.locator('[data-ue-reason]')).toHaveValue('Kein weiterer Agent');
  };
  const second = await openAssessment(page);
  await go(page, 'ueberpruefung');
  await expect(page.locator('input[name="ue-kind"]:checked')).toHaveCount(0);
  await begin(page, info, 'users', { option: 'minors', text: 'Neue Gruppe' });
  // A further change is reported while this review is running.
  await page.locator('[data-fk="ue-more"]').click();
  await pick(page, 'incident');
  await page.locator('#ue-option').selectOption('10');
  await note(page).fill('Gefälschte Rechnung');

  await openAssessment(page, first);
  await draft();
  expect(await review(page)).toBeUndefined();
  await start(page, info).click();
  await expect(page.locator('#ue-run-h')).toBeFocused();
  const started = await review(page);
  expect([started.kind, started.note, started.changedAt]).toEqual(['tool', 'Neue Schnittstelle', '2026-12-01']);
  expect(started.items.find((x) => x.ref === '47').params.excluded).toBe('Kein weiterer Agent');
  await go(page, 'uebersicht');
  await go(page, 'ueberpruefung');
  await expect(note(page)).toHaveCount(0);

  await openAssessment(page, second);
  await go(page, 'ueberpruefung');
  await expect(note(page)).toHaveValue('Gefälschte Rechnung');
  await expect(page.locator('#ue-option')).toHaveValue('10');
  await page.locator('[data-fk="ue-more-cancel"]').click();
  await expect(note(page)).toHaveCount(0);
  expect((await review(page)).further || []).toEqual([]);
});

test('a draft survives a look at another view', async ({ page }, info) => {
  await openExample(page, info, EXAMPLE, 'ueberpruefung');
  await pick(page, 'tool');
  await note(page).fill('Neue Schnittstelle');
  await inBox(page, 'relevance:47').uncheck();
  await page.locator('[data-ue-reason]').fill('Kein weiterer Agent');
  await go(page, 'uebersicht');
  await go(page, 'ueberpruefung');
  await expect(kind(page, 'tool')).toBeChecked();
  await expect(note(page)).toHaveValue('Neue Schnittstelle');
  await expect(page.locator('[data-ue-reason]')).toHaveValue('Kein weiterer Agent');
  // Choices belong to their change: another kind starts with every point.
  await pick(page, 'data');
  await expect(page.locator('[data-ue-reason]')).toHaveCount(0);
});
