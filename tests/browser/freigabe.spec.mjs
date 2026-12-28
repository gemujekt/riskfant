// Decision on residual risks and release of the system, from the results of the AI risk check to the
// release note. The clock stands still, so dates and end dates are the same on every day.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { validateCustomizationProfile } from '../../src/controls/customization-profile.js';
import { createCustomizationProfileTemplate } from '../../src/data/customization-profile-template.js';
import { riskModelStamp } from '../../src/data/risk-model/fingerprint.js';
import { ISO_3X3_RISK_MODEL } from '../../src/data/risk-models/iso-3x3.js';
import {
  APP_URL, activeId, docOf, download, expect, expectCleanLayout, go, importProject, langOf, openApp, openAssessment, openExample, reload, say, test,
} from './helpers.mjs';

const TODAY = '2026-12-27T10:00:00';
const at = (page, time) => page.clock.setFixedTime(new Date(time));
test.beforeEach(async ({ page }) => {
  await at(page, TODAY);
});

const L = (info) => ({
  accept: say(info, 'Risiko akzeptieren', 'Accept risk'),
  treat: say(info, 'Weitere Maßnahme', 'Further measure'),
  restrict: say(info, 'Einsatz begrenzen', 'Restrict use'),
  by: say(info, 'Entschieden von', 'Decided by'),
  role: say(info, 'Funktion', 'Role'),
  until: say(info, 'Gültig bis', 'Valid until'),
  due: say(info, 'Umsetzung bis', 'Implementation by'),
  reason: say(info, 'Begründung', 'Justification'),
  conditions: say(info, 'Auflagen', 'Conditions'),
  limits: say(info, 'Was entfällt oder wird eingeschränkt?', 'What is dropped or restricted?'),
  measure: say(info, 'Maßnahme', 'Measure'),
  owner: say(info, 'Verantwortlich für die Umsetzung', 'Responsible for implementation'),
  record: say(info, 'Entscheidung festhalten', 'Record decision'),
  undo: say(info, 'Rückgängig', 'Undo'),
  next: say(info, 'Nächste Überprüfung', 'Next review'),
});
const main = (page) => page.locator('main');
const field = (page, label) => main(page).getByLabel(label, { exact: true });
const button = (page, name) => main(page).getByRole('button', { name, exact: true });
const choose = (page, name) => main(page).getByRole('radio', { name }).check();
const row = (page, no) => page.locator('.fg-list [role=option]').filter({ hasText: `#${no} ` });
const heading = (page) => page.locator('#fg-h');
const oversightOf = async (page) => (await docOf(page)).oversight;
const scores = async (page) =>
  page.evaluate(() => Object.fromEntries(Object.entries(window.__rkfShell.ctx.store.doc.assessments).map(([k, v]) => [k, JSON.stringify([v.relevant, v.s, v.brutto, v.netto])])));
const undo = async (page, info) => page.locator('.toast').getByRole('button', { name: L(info).undo }).click();
const errors = (page) => page.locator('.fg-error').allTextContents();

async function fillAccept(page, info, { by = 'Head of Finance', reason = 'Two-person approval limits the effect.' } = {}) {
  const l = L(info);
  await choose(page, l.accept);
  await field(page, l.by).fill(by);
  await field(page, l.reason).fill(reason);
}
const openSeveral = (page, info) =>
  main(page).getByText(say(info, 'Auch für weitere Restrisiken festhalten', 'Record for other residual risks as well')).click();
/** Accepts every residual risk of the example at once. */
async function decideAll(page, info, options) {
  await go(page, 'freigabe');
  await fillAccept(page, info, options);
  await openSeveral(page, info);
  await button(page, say(info, 'Alle offenen auswählen', 'Select all open ones')).click();
  await main(page).getByRole('button', { name: say(info, /^Vorschau für/, /^Preview for/) }).click();
  await page.getByRole('dialog').getByRole('button', { name: say(info, /^Für \d+ Restrisiken festhalten$/, /^Record for \d+ residual risks$/) }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
}
/** Evidence for every measure, as the measures register records it. */
const proveAll = (page, until = '2027-12-20') =>
  page.evaluate((validUntil) => {
    const { store } = window.__rkfShell.ctx;
    const record = { result: 'effective', method: 'test', checkedBy: 'Audit', checkedAt: '2026-12-20', reference: 'Case 1', fileName: '', sha256: '', validUntil, note: '', recordedAt: new Date().toISOString() };
    const o = store.get('oversight') || { v: 1 };
    store.set('oversight', { ...o, evidence: Object.fromEntries(store.doc.measures.items.map((m) => [m.id, [{ ...record, id: `${m.id}.1` }]])) });
  }, until);
/** Rates the residual risk of a threat anew: exploitability, as in the detail of the threat. */
async function rate(page, no, exploitability) {
  await go(page, `risiko/bedrohungen?t=${no}`);
  const level = page.locator(`[data-fk="sc:${no}:residual:vf:${exploitability}"]`);
  await level.click();
  await expect(level).toHaveAttribute('aria-checked', 'true');
}
async function recordRelease(page, info, choice, { by = 'Management board', conditions } = {}) {
  await go(page, 'freigabe?tab=release');
  await choose(page, choice);
  await field(page, L(info).by).fill(by);
  if (conditions) await field(page, L(info).conditions).fill(conditions);
  await button(page, L(info).record).click();
  await expect(page.locator('#fg-note-h')).toBeFocused();
}
const freeRelease = (info) => say(info, /^Freigeben/, /^Release Use/);
const withConditions = (info) => say(info, /^Mit Auflagen freigeben/, /^Release with conditions/);
const refuse = (info) => say(info, /^Nicht freigeben/, /^Do not release/);

test('results lead to the decision, a risk is accepted @dark', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'risiko/auswertung');
  await expect(page.locator('[data-result-state=decide]')).toBeVisible();
  await expectCleanLayout(page);
  await button(page, say(info, 'Zur Entscheidung', 'Go to decision')).click();
  await expect(page).toHaveURL(/#\/freigabe\?t=10$/);
  await expect(page.locator('.fg-list [role=option]')).toHaveCount(6);
  await expect(heading(page)).toContainText('#10 ');
  await expectCleanLayout(page);

  // Every error at its field, read out once, the first field focused.
  await choose(page, l.accept);
  await expect(page.locator('.fg-detail .callout.warn')).toBeVisible();
  await field(page, l.until).fill('');
  await button(page, l.record).click();
  await expect(page.locator('main [role=alert]')).toHaveCount(1);
  expect(await errors(page)).toEqual([
    say(info, 'Bitte nennen Sie die Person, die entscheidet.', 'Please name the person who decides.'),
    say(info, 'Bitte geben Sie ein Datum an.', 'Please enter a date.'),
    say(info, 'Bitte begründen Sie, warum das Risiko getragen wird.', 'Please explain why the risk is carried.'),
  ]);
  await expect(field(page, l.by)).toBeFocused();
  await expect(field(page, l.by)).toHaveAttribute('aria-invalid', 'true');
  await expectCleanLayout(page);
  await field(page, l.by).fill('Head of Finance');
  expect(await errors(page)).toHaveLength(2);
  await field(page, l.reason).fill('Two-person approval - limits the effect.');
  for (const [date, text] of [
    ['2026-12-27', say(info, 'Das Datum muss in der Zukunft liegen.', 'The date must be in the future.')],
    ['2027-12-28', say(info, 'höchstens zwölf Monate, also bis 27.12.2027', 'twelve months at most, that is until Dec 27, 2027')],
  ]) {
    await field(page, l.until).fill(date);
    await button(page, l.record).click();
    expect(await errors(page)).toHaveLength(1);
    await expect(page.locator('.fg-error')).toContainText(text);
    await expect(field(page, l.until)).toBeFocused();
  }
  await field(page, l.until).fill('2027-06-30');
  await field(page, l.role).fill('Risk owner');
  await field(page, l.conditions).fill('Evidence by January');
  await expect(page.locator('main [role=alert]')).toHaveCount(0);

  // Recorded, the next open risk follows, nothing about the rating changed.
  const before = await scores(page);
  await button(page, l.record).click();
  await expect(heading(page)).toContainText('#31 ');
  await expect(heading(page)).toBeFocused();
  await expect(row(page, 10)).toContainText(say(info, 'Akzeptiert bis 30.06.2027', 'Accepted until Jun 30, 2027'));
  await expect(page.locator('.rail-item.on')).toContainText(say(info, '1 von 6 entschieden', '1 of 6 decided'));
  expect(await scores(page)).toEqual(before);
  await undo(page, info);
  await expect(row(page, 10)).toContainText(say(info, 'Entscheidung offen', 'Decision open'));
  expect(await oversightOf(page)).toBeUndefined();

  await row(page, 10).click();
  await fillAccept(page, info, { reason: 'Two-person approval - limits the effect.' });
  await button(page, l.record).click();
  await expect(heading(page)).toContainText('#31 ');
  expect((await reload(page)).oversight.decisions[10]).toEqual({
    type: 'accept', decidedBy: 'Head of Finance', role: '', decidedAt: new Date(TODAY).toISOString(), validUntil: '2027-06-27',
    reason: 'Two-person approval - limits the effect.', conditions: '', score: 9, modelId: 'riskfant-default',
  });
  await go(page, 'freigabe?t=10');
  await expect(main(page)).toContainText('Two-person approval - limits the effect.');
  await expectCleanLayout(page);
  await go(page, 'risiko/auswertung');
  await expect(page.locator('.rk-result')).toContainText(say(info, '1 von 6 sind entschieden.', '1 of 6 are decided.'));

  // The state stands next to the rating of the threat, with the way back.
  await go(page, 'risiko/bedrohungen?t=10');
  const line = page.locator('#rk-bewertung [data-decision-line]');
  await expect(line).toContainText(say(info, 'Akzeptiert bis 27.06.2027', 'Accepted until Jun 27, 2027'));
  await line.getByRole('button').click();
  await expect(page).toHaveURL(/#\/freigabe\?t=10$/);
  await go(page, 'risiko/bedrohungen?t=20');
  await expect(page.locator('[data-decision-line]')).toHaveCount(0);
});

test('a further measure gets into the register', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe?t=10');
  await choose(page, l.treat);
  await button(page, l.record).click();
  expect(await errors(page)).toEqual([
    say(info, 'Bitte wählen Sie eine Maßnahme.', 'Please choose a measure.'),
    say(info, 'Bitte nennen Sie die Person, die entscheidet.', 'Please name the person who decides.'),
  ]);
  const before = await docOf(page);
  const rated = await scores(page);
  const select = field(page, l.measure);
  const options = await select.locator('option').evaluateAll((o) => o.map((x) => x.value));
  const taken = before.assessments[10].plannedItems[0].controlId;
  expect(options).toContain('cat:T-010.mit.1');
  expect(options).not.toContain(`cat:${taken}`);
  await select.selectOption('cat:T-010.mit.1');
  const name = await select.locator('option:checked').textContent();
  await field(page, l.by).fill('Head of IT');
  await field(page, l.owner).fill('Platform team');
  await field(page, l.due).fill('2027-03-31');
  await expectCleanLayout(page);
  const save = async () => {
    await button(page, l.record).click();
    await expect(row(page, 10)).toContainText(say(info, 'Weitere Maßnahme bis 31.03.2027', 'Further measure by Mar 31, 2027'));
  };
  await save();
  const doc = await docOf(page);
  const measure = doc.measures.items.at(-1);
  expect(doc.measures.items).toHaveLength(before.measures.items.length + 1);
  expect(measure).toMatchObject({ title: name, status: 'planned', dueDate: '2027-03-31', owner: { name: 'Platform team' }, links: [{ type: 'threat', threatId: 10 }], origin: { catalogMitigationId: 'T-010.mit.1' } });
  expect(doc.oversight.decisions[10]).toMatchObject({ type: 'treat', measureId: measure.id, mitigationId: 'T-010.mit.1', reason: '' });
  expect(doc.assessments[10].plannedItems).toHaveLength(2);
  expect(await scores(page)).toEqual(rated);

  // One undo takes back decision, measure and selection together.
  await undo(page, info);
  await expect(row(page, 10)).toContainText(say(info, 'Entscheidung offen', 'Decision open'));
  const undone = await docOf(page);
  expect([undone.oversight, undone.measures.items, undone.assessments[10]]).toEqual([undefined, before.measures.items, before.assessments[10]]);

  // Again; the measure is then part of the basis and opens in the register.
  await row(page, 10).click();
  await choose(page, l.treat);
  await field(page, l.measure).selectOption('cat:T-010.mit.1');
  await field(page, l.by).fill('Head of IT');
  await field(page, l.due).fill('2027-03-31');
  await save();
  expect((await docOf(page)).measures.items.at(-1).owner.name, 'without an entry the deciding person').toBe('Head of IT');
  await row(page, 10).click();
  await expect(page.locator('.fg-detail')).toContainText(say(info, 'Noch nicht umgesetzt', 'Not implemented yet'));
  await expectCleanLayout(page);

  // Another risk takes the same measure from the register: owner and date come along, one entry stays.
  await row(page, 36).click();
  await choose(page, l.treat);
  const id = (await docOf(page)).measures.items.at(-1).id;
  await field(page, l.measure).selectOption(`reg:${id}`);
  await expect(field(page, l.owner)).toHaveValue('Head of IT');
  await expect(field(page, l.due)).toHaveValue('2027-03-31');
  await field(page, l.by).fill('Head of IT');
  await button(page, l.record).click();
  await expect(row(page, 36)).toContainText('2027');
  const shared = await docOf(page);
  expect(shared.measures.items).toHaveLength(before.measures.items.length + 1);
  expect(shared.measures.items.at(-1).links).toEqual([{ type: 'threat', threatId: 10 }, { type: 'threat', threatId: 36 }]);
  expect(shared.oversight.decisions[36]).toMatchObject({ measureId: id });
  expect(shared.oversight.decisions[36].mitigationId).toBeUndefined();
  await row(page, 36).click();
  await page.locator('.fg-detail').getByRole('button', { name, exact: true }).first().click();
  await expect(page).toHaveURL(new RegExp(`#/massnahmen\\?m=${id}$`));
});

test('restriction, change, history and withdrawal', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe?t=31');
  await choose(page, l.restrict);
  await button(page, l.record).click();
  expect(await errors(page)).toEqual([
    say(info, 'Bitte beschreiben Sie, was entfällt oder eingeschränkt wird.', 'Please describe what is dropped or restricted.'),
    say(info, 'Bitte nennen Sie die Person, die entscheidet.', 'Please name the person who decides.'),
  ]);
  // A form that was begun survives a change of the view, each kind keeps its own text.
  await field(page, l.limits).fill('No payments abroad');
  await field(page, l.by).fill('Head of Payments');
  await go(page, 'risiko/auswertung');
  await go(page, 'freigabe?t=31');
  await expect(field(page, l.limits)).toHaveValue('No payments abroad');
  await choose(page, l.accept);
  await expect(field(page, l.reason)).toHaveValue('');
  await choose(page, l.restrict);
  await button(page, l.record).click();
  await expect(row(page, 31)).toContainText(say(info, 'Begrenzung bis 27.06.2027', 'Restriction by Jun 27, 2027'));
  await row(page, 31).click();
  await expect(page.locator('.fg-detail')).toContainText('No payments abroad');

  // Changing starts from what is recorded; cancel leaves everything as it is.
  await button(page, say(info, 'Entscheidung ändern', 'Change decision')).click();
  await expect(main(page).getByRole('radio', { name: l.restrict })).toBeFocused();
  await expect(field(page, l.limits)).toHaveValue('No payments abroad');
  await button(page, say(info, 'Abbrechen', 'Cancel')).click();
  await button(page, say(info, 'Entscheidung ändern', 'Change decision')).click();
  await at(page, '2026-12-27T10:05:00');
  await fillAccept(page, info, { reason: 'Second control in place' });
  await button(page, l.record).click();
  await row(page, 31).click();
  const history = page.locator('.fg-detail details').filter({ hasText: say(info, 'Frühere Entscheidungen', 'Earlier decisions') });
  await history.locator('summary').click();
  await expect(history).toContainText(say(info, 'Ersetzt am 27.12.2026', 'Replaced on Dec 27, 2026'));
  await expect(history).toContainText('No payments abroad');
  await expectCleanLayout(page);

  await button(page, say(info, 'Widerrufen', 'Withdraw')).click();
  await expect(row(page, 31)).toContainText(say(info, 'Entscheidung offen', 'Decision open'));
  await expect(heading(page)).toBeFocused();
  let o = await oversightOf(page);
  expect([o.decisions, o.decisionHistory.map((d) => d.endedBy)]).toEqual([{}, ['replaced', 'withdrawn']]);
  await undo(page, info);
  await expect(row(page, 31)).toContainText(say(info, 'Akzeptiert bis', 'Accepted until'));
  o = await oversightOf(page);
  expect([Object.keys(o.decisions), o.decisionHistory.length]).toEqual([['31'], 1]);
});

test('one decision for several risks @dark', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  await fillAccept(page, info);
  await openSeveral(page, info);
  await main(page).getByRole('checkbox', { name: /^#31 / }).check();
  await main(page).getByRole('checkbox', { name: /^#36 / }).check();
  await expectCleanLayout(page);
  await button(page, say(info, 'Vorschau für 3 Restrisiken', 'Preview for 3 residual risks')).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('tbody tr')).toHaveCount(3);
  await expectCleanLayout(page);
  await dialog.getByRole('button', { name: say(info, 'Zurück', 'Back') }).click();
  expect(await oversightOf(page)).toBeUndefined();
  await button(page, say(info, 'Vorschau für 3 Restrisiken', 'Preview for 3 residual risks')).click();
  await dialog.getByRole('button', { name: say(info, 'Für 3 Restrisiken festhalten', 'Record for 3 residual risks') }).click();
  await expect(heading(page)).toContainText('#6 ');
  expect(Object.keys((await oversightOf(page)).decisions)).toEqual(['10', '31', '36']);
  await undo(page, info);
  expect(await oversightOf(page)).toBeUndefined();

  // One measure for several threats: one entry in the register, linked to all of them.
  await go(page, 'freigabe?t=10');
  await choose(page, l.treat);
  await field(page, l.measure).selectOption('cat:T-010.mit.1');
  await field(page, l.by).fill('Head of IT');
  await openSeveral(page, info);
  await button(page, say(info, 'Alle offenen auswählen', 'Select all open ones')).click();
  await button(page, say(info, 'Vorschau für 6 Restrisiken', 'Preview for 6 residual risks')).click();
  await dialog.locator('.dlg-f .btn.pri').click();
  await expect(page.locator('.fg-done')).toBeVisible();
  const doc = await docOf(page);
  expect(doc.measures.items.at(-1).links.map((x) => x.threatId)).toEqual([10, 31, 36, 6, 35, 37]);
  expect(Object.values(doc.oversight.decisions).map((d) => d.measureId)).toEqual(Array(6).fill(doc.measures.items.at(-1).id));
  expect(Object.values(doc.oversight.decisions).filter((d) => d.mitigationId)).toHaveLength(1);
  await expectCleanLayout(page);
  await button(page, say(info, 'Zur Freigabe', 'Go to release')).click();
  await expect(page).toHaveURL(/#\/freigabe\?tab=release$/);
  await expect(page.locator('#fg-release-h')).toBeFocused();
  await go(page, 'risiko/auswertung');
  await expect(page.locator('[data-result-state=decided]')).toBeVisible();
  await expectCleanLayout(page);
  await button(page, say(info, 'Zur Freigabe', 'Go to release')).click();
  await expect(page).toHaveURL(/#\/freigabe\?tab=release$/);
});

test('a decision ends with its date and with the rating it was made for', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  await decideAll(page, info);
  await expect(page.locator('.rail-item.on')).toContainText(say(info, 'Freigabe offen', 'Release open'));

  // The last day counts, the day after it is open again.
  await at(page, '2027-06-27T23:00:00');
  await go(page, 'uebersicht');
  await go(page, 'freigabe?t=6');
  await expect(row(page, 6)).toContainText(say(info, 'Akzeptiert bis', 'Accepted until'));
  await at(page, '2027-06-28T00:10:00');
  await reload(page);
  await expect(row(page, 6)).toContainText(say(info, 'Frist abgelaufen', 'End date passed'));
  await expect(page.locator('.fg-detail .callout.warn')).toContainText(say(info, 'galt bis 27.06.2027', 'valid until Jun 27, 2027'));
  await expect(page.locator('.rail-item.on')).toContainText(say(info, '0 von 6 entschieden', '0 of 6 decided'));
  await expectCleanLayout(page);
  await button(page, say(info, 'Neu entscheiden', 'Decide again')).click();
  await expect(field(page, L(info).until)).toHaveValue('2027-12-28');
  await button(page, L(info).record).click();
  await expect(row(page, 6)).toContainText(say(info, 'Akzeptiert bis 28.12.2027', 'Accepted until Dec 28, 2027'));

  // Another value reopens it, the earlier value makes it valid again, a lower one needs no decision.
  await at(page, TODAY);
  const line = page.locator('[data-decision-line]');
  await rate(page, 10, 4);
  await expect(line).toContainText(say(info, 'Bewertung geändert, erneut entscheiden', 'Rating changed, decide again'));
  await line.getByRole('button').click();
  await expect(row(page, 10)).toContainText(say(info, 'Bewertung geändert, erneut entscheiden', 'Rating changed, decide again'));
  await expect(page.locator('.fg-detail .callout.warn')).toContainText(say(info, 'Risikohöhe 10', 'risk value 10'));
  await expectCleanLayout(page);
  await rate(page, 10, 3);
  await expect(line).toContainText(say(info, 'Akzeptiert bis', 'Accepted until'));
  await rate(page, 10, 0);
  await expect(line).toHaveCount(0);
  await go(page, 'freigabe');
  await expect(row(page, 6)).toBeVisible();
  await expect(row(page, 10)).toHaveCount(0);
  await main(page).getByText(say(info, 'Weitere Entscheidungen', 'Other decisions')).click();
  await expect(page.locator('details').filter({ hasText: say(info, 'Weitere Entscheidungen', 'Other decisions') })).toContainText('#10 ');
  await expectCleanLayout(page);
  await go(page, 'freigabe?t=20');
  await expect(main(page)).toContainText(say(info, 'ist keine Entscheidung erforderlich', 'needs no decision'));
});

test('release: blocked, with conditions, free, changed and due @dark', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe?tab=release');
  const radio = (name) => main(page).getByRole('radio', { name });
  await expect(radio(freeRelease(info))).toBeDisabled();
  await expect(radio(withConditions(info))).toBeDisabled();
  await expectCleanLayout(page);

  // Each open condition leads to its place.
  const way = (id) => page.locator(`[data-check=${id}] button`);
  await expect(way('threats')).toHaveCount(0);
  await way('decisions').click();
  await expect(page).toHaveURL(/freigabe\?t=10$/);
  await go(page, 'freigabe?tab=release');
  await way('evidence').click();
  await expect(page).toHaveURL(/massnahmen\?m=MSR-\d+$/);

  // Refusing is always possible and needs a reason, no review date.
  await go(page, 'freigabe?tab=release');
  await choose(page, refuse(info));
  await button(page, l.record).click();
  expect(await errors(page)).toEqual([
    say(info, 'Bitte nennen Sie die Person, die entscheidet.', 'Please name the person who decides.'),
    say(info, 'Bitte begründen Sie, warum das System nicht freigegeben wird.', 'Please explain why the system is not released.'),
  ]);
  await expectCleanLayout(page);
  await field(page, l.by).fill('Management board');
  await field(page, l.reason).fill('Six risks are open');
  await button(page, l.record).click();
  await expect(page.locator('[data-release-status=refused]')).toBeVisible();
  await undo(page, info);
  expect(await oversightOf(page)).toBeUndefined();

  // Decisions without evidence allow a release with conditions only.
  await decideAll(page, info);
  await go(page, 'freigabe?tab=release');
  await expect(radio(freeRelease(info))).toBeDisabled();
  await choose(page, withConditions(info));
  await expect(field(page, l.next)).toHaveValue('2027-06-27');
  const hint = page.locator('#fg-r-nextReview-hint');
  await expect(hint).toHaveText(say(info, 'Die erste Entscheidung endet am 27.06.2027.', 'The first decision ends on Jun 27, 2027.'));
  await field(page, l.next).fill('2027-06-28');
  await expect(hint).toContainText(say(info, 'Danach ist die Freigabe fällig', 'After that, the release is due'));
  await expectCleanLayout(page);
  for (const [date, text] of [
    ['', say(info, 'Bitte geben Sie ein Datum an.', 'Please enter a date.')],
    ['2026-12-27', say(info, 'Das Datum muss in der Zukunft liegen.', 'The date must be in the future.')],
  ]) {
    await field(page, l.next).fill(date);
    await button(page, l.record).click();
    expect(await errors(page)).toHaveLength(3);
    await expect(page.locator('#fg-r-nextReview-error')).toHaveText(text);
  }
  await field(page, l.next).fill('2027-03-31');
  await field(page, l.by).fill('Management board');
  await field(page, l.conditions).fill('Evidence by the end of January');
  await button(page, l.record).click();
  await expect(page.locator('[data-release-status=conditional]')).toBeVisible();
  await expect(page.locator('.rail-item.on')).toContainText(say(info, 'Mit Auflagen, fällig am 31.03.2027', 'With conditions, due on Mar 31, 2027'));
  await expectCleanLayout(page);

  // The evidence fulfils the conditions: the release stays valid and can be renewed, now without any.
  await at(page, '2026-12-28T10:00:00');
  await proveAll(page);
  await expect(page.locator('[data-release-status=conditional] .callout.ok')).toContainText(say(info, 'Eine Freigabe ohne Auflagen ist jetzt möglich.', 'A release without conditions is possible now.'));
  await expectCleanLayout(page);
  await button(page, say(info, 'Freigabe erneuern', 'Renew release')).click();
  await expect(field(page, l.by)).toHaveCount(0);
  await choose(page, freeRelease(info));
  await expect(field(page, l.by)).toHaveValue('Management board');
  await expect(field(page, l.conditions)).toHaveCount(0);
  await button(page, l.record).click();
  await expect(page.locator('[data-release-status=released]')).toBeVisible();
  const { oversight: o, versioning } = await reload(page);
  expect([o.release.type, o.release.conditions, o.release.version, o.releaseHistory.map((r) => r.type)]).toEqual(['released', '', versioning.current, ['conditional']]);
  await main(page).getByText(say(info, 'Frühere Entscheidungen über das System', 'Earlier decisions on the system')).click();
  await expect(main(page)).toContainText('Evidence by the end of January');
  await expectCleanLayout(page);

  // Evidence that has run out makes it due before the review date.
  await proveAll(page, '2027-03-01');
  await expect(page.locator('[data-release-status=released]')).toBeVisible();
  await at(page, '2027-03-02T08:00:00');
  await reload(page);
  await expect(page.locator('[data-release-status=due] .callout')).toContainText(say(info, 'mindestens ein Nachweis abgelaufen', 'one piece of evidence has expired'));
  await expectCleanLayout(page);

  // On the review date it is due.
  await at(page, '2027-06-27T08:00:00');
  await reload(page);
  await expect(page.locator('[data-release-status=due]')).toBeVisible();
  await expect(page.locator('.rail-item.on')).toContainText(say(info, 'Überprüfung fällig', 'Review due'));
  await at(page, '2027-06-28T08:00:00');
  await reload(page);
  await expect(page.locator('[data-release-status=due] .callout')).toContainText(say(info, 'wieder offen', 'open again'));
  await expectCleanLayout(page);
});

test('an ineffective measure and a running review block the release', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  await decideAll(page, info);
  await proveAll(page);
  await go(page, 'freigabe?tab=release');
  await expect(main(page).getByRole('radio', { name: freeRelease(info) })).toBeEnabled();
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const o = JSON.parse(JSON.stringify(store.get('oversight')));
    const measure = store.doc.measures.items.find((m) => m.links.some((x) => Number(x.threatId) === 10));
    o.evidence[measure.id][0].result = 'ineffective';
    const item = (done) => ({ type: 'assessment', ref: '10', reason: 'model', params: {}, done, doneAt: '' });
    o.review = { id: 'r1', kind: 'model', option: '', note: '', startedAt: '2026-12-27T09:00:00.000Z', completedAt: '', items: [item(false), item(true)] };
    store.set('oversight', o);
  });
  await expect(main(page).getByRole('radio', { name: withConditions(info) })).toBeDisabled();
  const check = (id) => page.locator(`[data-check=${id}]`);
  await expect(check('reductions')).toContainText(say(info, '1 betroffen', '1 affected'));
  await expect(check('review')).toContainText(say(info, '1 Punkt offen', '1 point open'));
  await expectCleanLayout(page);
  await check('review').getByRole('button').click();
  await expect(page).toHaveURL(/#\/ueberpruefung$/);
  await go(page, 'freigabe?tab=release');
  await check('reductions').getByRole('button').click();
  await expect(page).toHaveURL(/#\/risiko\/bedrohungen\?t=10$/);
  await go(page, 'freigabe?t=10');
  await expect(page.locator('.fg-detail .callout.bad')).toContainText(say(info, 'als nicht wirksam geprüft', 'checked as not effective'));
  const measures = page.locator('.fg-detail .plain-list');
  await expect(measures).toContainText(say(info, 'Nicht wirksam', 'Ineffective'));
  await expectCleanLayout(page);

  // Opened again or given up without another one in place, the measure still blocks the release.
  for (const [status, shown] of [['open', ''], ['rejected', say(info, 'Verworfen', 'Rejected')]]) {
    await page.evaluate((to) => {
      const { store } = window.__rkfShell.ctx;
      const failed = Object.entries(store.get('oversight.evidence')).find(([, e]) => e[0].result === 'ineffective')[0];
      store.update('measures.items', (items) => void (items.find((m) => m.id === failed).status = to));
    }, status);
    await go(page, 'freigabe?t=10');
    await expect(page.locator('.fg-detail .callout.bad')).toBeVisible();
    await expect(measures).toContainText(say(info, 'Nicht wirksam', 'Ineffective'));
    await expect(measures).toContainText(shown);
    await go(page, 'freigabe?tab=release');
    await expect(check('reductions')).toHaveAttribute('data-ok', 'false');
    await expect(main(page).getByRole('radio', { name: withConditions(info) })).toBeDisabled();
  }
});

const EVIL = '"><img src=x onerror=alert(1)></td><script>alert(2)</script>\' & {n} A - B';
test('drafts of decisions and of the release stay with their assessment', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe?t=10');
  await decideAll(page, info);
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const { decisions, ...rest } = store.get('oversight');
    store.set('oversight', { ...rest, decisions: Object.fromEntries(Object.entries(decisions).filter(([key]) => ['35', '37'].includes(key))) });
  });
  const first = await activeId(page);
  const stored = await oversightOf(page);

  // One decision, one for several risks, and the release with its conditions.
  await go(page, 'freigabe?t=10');
  await fillAccept(page, info, { by: 'Kim', reason: 'Draft for one risk' });
  await field(page, l.conditions).fill('Monthly report');
  await go(page, 'freigabe?t=31');
  await choose(page, l.restrict);
  await field(page, l.limits).fill('No export');
  await openSeveral(page, info);
  await main(page).getByRole('checkbox', { name: /^#36 / }).check();
  await go(page, 'freigabe?tab=release');
  await choose(page, refuse(info));
  await field(page, l.by).fill('Board');
  await field(page, l.reason).fill('Two risks are open');

  // The copy has the same risks, but shows nothing of the first assessment.
  const second = await openAssessment(page);
  await go(page, 'freigabe?t=10');
  await expect(main(page).locator('.fg-choice input:checked')).toHaveCount(0);
  await choose(page, l.accept);
  await expect(field(page, l.by)).toHaveValue('');
  await field(page, l.reason).fill('Draft of the copy');
  await go(page, 'freigabe?tab=release');
  await expect(main(page).locator('.fg-choice input:checked')).toHaveCount(0);

  const drafts = async () => {
    await go(page, 'freigabe?t=10');
    await expect(field(page, l.by)).toHaveValue('Kim');
    await expect(field(page, l.reason)).toHaveValue('Draft for one risk');
    await expect(field(page, l.conditions)).toHaveValue('Monthly report');
    await go(page, 'freigabe?t=31');
    await expect(field(page, l.limits)).toHaveValue('No export');
    await expect(button(page, say(info, 'Vorschau für 2 Restrisiken', 'Preview for 2 residual risks'))).toBeVisible();
    await go(page, 'freigabe?tab=release');
    await expect(field(page, l.by)).toHaveValue('Board');
    await expect(field(page, l.reason)).toHaveValue('Two risks are open');
  };
  await openAssessment(page, first);
  await drafts();
  expect(await oversightOf(page), 'nothing is recorded by a switch').toEqual(stored);

  // The question before the page reloads counts the drafts of every assessment.
  await openAssessment(page, second);
  await go(page, 'freigabe?t=10');
  await field(page, l.reason).fill('');
  await page.getByRole('button', { name: say(info, /^Sprache/, /^Language/) }).click();
  await page.locator('.pop button', { hasText: langOf(info) === 'de' ? 'English' : 'Deutsch' }).click();
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Abbrechen', 'Cancel') }).click();
  await field(page, l.reason).fill('Draft of the copy');

  // Recorded once, in its own assessment; afterwards the draft is gone.
  await openAssessment(page, first);
  await drafts();
  await go(page, 'freigabe?t=10');
  await button(page, l.record).click();
  await expect(row(page, 10)).toContainText(say(info, 'Akzeptiert bis', 'Accepted until'));
  expect((await oversightOf(page)).decisions[10]).toMatchObject({ decidedBy: 'Kim', reason: 'Draft for one risk' });
  await row(page, 10).click();
  const change = button(page, say(info, 'Entscheidung ändern', 'Change decision'));
  await change.click();
  await field(page, l.by).fill('Not Kim');
  await button(page, say(info, 'Abbrechen', 'Cancel')).click();
  await change.click();
  await expect(field(page, l.by)).toHaveValue('Kim');
  await button(page, say(info, 'Abbrechen', 'Cancel')).click();
  await openAssessment(page, second);
  await go(page, 'freigabe?t=10');
  await expect(field(page, l.reason)).toHaveValue('Draft of the copy');
  expect((await oversightOf(page)).decisions[10]).toBeUndefined();

  // A deleted assessment takes its drafts along, and nobody is asked about them any more.
  await page.evaluate(async (id) => {
    const { store } = window.__rkfShell.ctx;
    store.deleteAssessment(id);
    await store.confirmed();
  }, second);
  await openAssessment(page, first);
  await go(page, 'freigabe?tab=release');
  await field(page, l.reason).fill('');
  await field(page, l.by).fill('');
  await go(page, 'freigabe?t=31');
  await expect(field(page, l.limits)).toHaveValue('No export');
  await field(page, l.limits).fill('');
  await page.getByRole('button', { name: say(info, /^Sprache/, /^Language/) }).click();
  await Promise.all([
    page.waitForEvent('load'),
    page.locator('.pop button', { hasText: langOf(info) === 'de' ? 'English' : 'Deutsch' }).click(),
  ]);
  await expect(main(page).locator('h1').first()).toBeVisible();
});

test('undoing a deletion brings the same assessment back, with its release', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe?tab=release');
  await choose(page, refuse(info));
  await field(page, l.by).fill('Board');
  await field(page, l.reason).fill('Checks are open');
  await button(page, l.record).click();
  await expect.poll(async () => (await oversightOf(page))?.release?.decidedBy).toBe('Board');
  // Two states of one assessment, as after opening the state of a working file: both hold the release.
  await page.evaluate(async () => {
    const { store } = window.__rkfShell.ctx;
    const { oversight } = store.doc;
    const id = store.createAssessment({ name: 'Other state', doc: store.doc, open: true });
    await store.created(id);
    store.set('oversight', oversight);
    await store.flush();
  });
  const stateOf = () =>
    page.evaluate(() => {
      const { doc } = window.__rkfShell.ctx.store.assessments().find((a) => a.name === 'Other state') || {};
      return doc && JSON.parse(JSON.stringify([doc.oversight, doc.project.assessmentUid]));
    });
  const before = await stateOf();
  expect(before[0].release.decidedBy).toBe('Board');
  await go(page, 'portfolio');
  const entry = page.locator('.pf-row').filter({ hasText: 'Other state' });
  await entry.locator('button.icon').click();
  await page.locator('.pop .menu-i').filter({ hasText: say(info, 'Löschen', 'Delete') }).click();
  await page.getByRole('dialog').locator('.dlg-f .btn').last().click();
  await expect(entry).toHaveCount(0);
  await undo(page, info);
  await expect(entry).toHaveCount(1);
  await expect.poll(stateOf).toEqual(before);
  await reload(page);
  expect(await stateOf()).toEqual(before);
});

test('entries made for an earlier rating are not recorded for the new one unnoticed', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe?t=10');
  await fillAccept(page, info, { reason: 'Made for risk value 9' });
  await openSeveral(page, info);
  await main(page).getByRole('checkbox', { name: /^#31 / }).check();
  const preview = button(page, say(info, 'Vorschau für 2 Restrisiken', 'Preview for 2 residual risks'));
  const notice = page.locator('.fg-detail .callout', { hasText: say(info, 'Die Bewertung hat sich seit diesen Eingaben geändert.', 'The rating has changed since these entries were made.') });
  const keep = button(page, say(info, 'Eingaben beibehalten', 'Keep entries'));
  await expect(notice).toHaveCount(0);

  await rate(page, 10, 4);
  await go(page, 'freigabe?t=10');
  await expect(notice).toContainText(say(info, 'Risikohöhe bisher 9, jetzt 10', 'risk value was 9, now 10'));
  await expect(notice.locator('li')).toHaveCount(1);
  await expect(field(page, l.reason)).toHaveValue('Made for risk value 9');
  await expectCleanLayout(page);
  await preview.click();
  await expect(keep).toBeFocused();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await oversightOf(page)).toBeUndefined();

  // The earlier rating needs no question; with the new one the entries are kept or discarded on request.
  await rate(page, 10, 3);
  await go(page, 'freigabe?t=10');
  await expect(notice).toHaveCount(0);
  await rate(page, 10, 4);
  await go(page, 'freigabe?t=10');
  await keep.click();
  await expect(notice).toHaveCount(0);
  await expect(preview).toBeFocused();
  await main(page).getByRole('checkbox', { name: /^#31 / }).uncheck();
  await button(page, l.record).click();
  await expect(row(page, 10)).toContainText(say(info, 'Akzeptiert bis', 'Accepted until'));
  expect((await oversightOf(page)).decisions[10]).toMatchObject({ score: 10, reason: 'Made for risk value 9' });

  // The rating of a risk that was only selected counts as well, also after a switch of the assessment.
  const first = await activeId(page);
  await go(page, 'freigabe?t=36');
  await fillAccept(page, info, { reason: 'For both' });
  await openSeveral(page, info);
  await main(page).getByRole('checkbox', { name: /^#10 / }).check();
  const second = await openAssessment(page);
  await openAssessment(page, first);
  await rate(page, 10, 3);
  await go(page, 'freigabe?t=36');
  await expect(notice.locator('li')).toContainText('#10 ');
  await button(page, say(info, 'Eingaben verwerfen', 'Discard entries')).click();
  await expect(notice).toHaveCount(0);
  await choose(page, l.accept);
  await expect(field(page, l.reason)).toHaveValue('');
  expect(second).not.toBe(first);
});

test('release note as view and file, whatever was entered', async ({ page, context }, info) => {
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  await page.evaluate((name) => {
    const { store } = window.__rkfShell.ctx;
    store.set('project.name', name);
    store.set('system.name', name);
  }, EVIL);
  await decideAll(page, info, { by: EVIL, reason: `${EVIL}\nEntscheidung: Freigegeben` });
  await recordRelease(page, info, withConditions(info), { by: EVIL, conditions: EVIL });
  await expect(main(page).locator('img, script')).toHaveCount(0);
  await expect(main(page)).toContainText(EVIL);
  await expectCleanLayout(page, [1100, 1440]);

  await button(page, say(info, 'Vermerk ansehen', 'View note')).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(EVIL);
  await expect(dialog.locator('tbody').first().locator('tr')).toHaveCount(6);
  await expect(dialog.locator('img, script')).toHaveCount(0);
  await expect(dialog).toContainText(say(info, 'Er ist keine Unterschrift.', 'It is not a signature.'));

  const html = await download(page, () => dialog.getByRole('button', { name: say(info, 'Als HTML herunterladen', 'Download as HTML') }).click());
  expect(html.name).toMatch(say(info, /^riskfant_[A-Za-z0-9-]+_Freigabevermerk_2026-12-27_[\d-]+_[A-Za-z0-9-]+\.html$/, /^riskfant_[A-Za-z0-9-]+_Release-Note_2026-12-27_[\d-]+_[A-Za-z0-9-]+\.html$/));
  const markup = html.text.toLowerCase();
  for (const tag of ['<script', '<img']) expect(markup).not.toContain(tag);
  const text = await download(page, () => dialog.getByRole('button', { name: say(info, 'Als Text herunterladen', 'Download as text') }).click());
  expect(text.name).toMatch(/\.txt$/);
  expect(text.text).toContain(EVIL);
  expect(text.text.split('\n').filter((line) => line === 'Entscheidung: Freigegeben')).toEqual([]);
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);

  // The file opens on its own: the entries are text, nothing runs, nothing is loaded.
  const path = info.outputPath('note.html');
  fs.writeFileSync(path, html.bytes);
  const file = await context.newPage();
  const seen = [];
  file.on('dialog', (d) => (seen.push(d.message()), d.dismiss()));
  file.on('request', (r) => r.url().startsWith('file:') || seen.push(r.url()));
  await file.goto(pathToFileURL(path).href);
  await expect(file.locator('h1')).toHaveText(say(info, 'Freigabevermerk', 'Release note'));
  await expect(file.locator('html')).toHaveAttribute('lang', langOf(info));
  await expect(file.locator('body')).toContainText(EVIL);
  await expect(file.locator('table.decisions tbody tr')).toHaveCount(6);
  await expect(file.locator('table.checks tbody tr')).toHaveCount(10);
  expect(await file.locator('img, script, iframe, a').count()).toBe(0);
  expect(await file.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(seen).toEqual([]);
  await file.close();

  // After a change the note says so and still names the decisions of that day.
  await go(page, 'freigabe?t=10');
  await at(page, '2026-12-27T10:05:00');
  await button(page, say(info, 'Widerrufen', 'Withdraw')).click();
  await go(page, 'freigabe?tab=release');
  await button(page, say(info, 'Vermerk ansehen', 'View note')).click();
  await expect(dialog.locator('.callout.warn')).toContainText(say(info, 'hat sich seit dieser Entscheidung geändert', 'has changed since this decision'));
  await expect(dialog.locator('tbody').first().locator('tr')).toHaveCount(6);
  await expect(dialog.locator('tbody').nth(1).locator('tr')).toHaveCount(10);
});

test('project file, copy and reload keep decisions; a copy needs its own release', async ({ page, browser }, info) => {
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  await decideAll(page, info);
  await recordRelease(page, info, withConditions(info), { conditions: 'Evidence by January' });
  const block = (await reload(page)).oversight;
  await expect(page.locator('[data-release-status=conditional]')).toBeVisible();

  const file = await download(page, async () => {
    await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
    await page.getByRole('menuitem', { name: say(info, /^Projektdatei exportieren/, /^Export project file/) }).click();
  });
  const path = info.outputPath('project.ai-risk-project.json');
  fs.writeFileSync(path, file.bytes);
  const other = await (await browser.newContext({ locale: info.project.use.locale })).newPage();
  await at(other, TODAY);
  await other.goto(APP_URL);
  await importProject(other, info, path);
  await go(other, 'freigabe?tab=release');
  await expect(other.locator('[data-release-status=conditional]')).toBeVisible();
  expect((await docOf(other)).oversight).toEqual(block);
  await other.context().close();

  // Copy in the portfolio: decisions stay with the ratings, the release does not.
  await go(page, 'portfolio');
  const name = (await docOf(page)).project.name;
  await page.evaluate(() => window.__rkfShell.ctx.store.flush());
  const id = await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    return store.duplicateAssessment(store.activeId);
  });
  expect(await page.evaluate((x) => window.__rkfShell.ctx.store.created(x), id)).toEqual({ ok: true });
  expect(await page.evaluate((x) => window.__rkfShell.ctx.store.openAssessmentNow(x), id)).toEqual({ ok: true });
  await go(page, 'freigabe?tab=release');
  const copy = await docOf(page);
  expect(copy.project.name).not.toBe(name);
  expect([copy.oversight.release, copy.oversight.releaseHistory.length, copy.oversight.decisions]).toEqual([null, 1, block.decisions]);
  await expect(page.locator('#fg-release-h')).toBeVisible();
  await expect(page.locator('.rail-item.on')).toContainText(say(info, 'Freigabe offen', 'Release open'));
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    return store.openAssessmentNow(store.assessments().find((a) => !a.active && a.doc.oversight?.release).id);
  });
  await go(page, 'freigabe?tab=release');
  await expect(page.locator('[data-release-status=conditional]')).toBeVisible();
});

test('keyboard only', async ({ page }, info) => {
  const l = L(info);
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  const press = (key) => page.keyboard.press(key);
  const focusVisible = () => page.evaluate(() => {
    const box = document.activeElement.closest('.fg-opt') || document.activeElement;
    return getComputedStyle(box).outlineStyle !== 'none';
  });
  await press('Tab');
  await expect(page.getByRole('tab', { selected: true })).toBeFocused();
  await press('ArrowRight');
  await expect(page.locator('#fg-tab-release')).toBeFocused();
  await expect(page).toHaveURL(/tab=release$/);
  await press('ArrowLeft');
  await press('Tab');
  await expect(row(page, 10)).toBeFocused();
  await press('ArrowDown');
  await expect(row(page, 31)).toBeFocused();
  await expect(heading(page)).toContainText('#31 ');
  await press('End');
  await expect(row(page, 37)).toBeFocused();
  await press('Home');
  await expect(row(page, 10)).toBeFocused();
  expect(await focusVisible()).toBe(true);

  const first = main(page).getByRole('radio', { name: l.accept });
  for (let i = 0; i < 12 && !(await first.evaluate((e) => e === document.activeElement)); i += 1) await press('Tab');
  await expect(first).toBeFocused();
  await press('ArrowDown');
  await expect(main(page).getByRole('radio', { name: l.treat })).toBeFocused();
  await expect(main(page).getByRole('radio', { name: l.treat })).toBeChecked();
  expect(await focusVisible()).toBe(true);
  await press('ArrowUp');
  await expect(first).toBeFocused();
  await press('Tab');
  await expect(field(page, l.by)).toBeFocused();
  await page.keyboard.type('Head of Finance');
  // Enter in a field records; the focus goes to what is missing, afterwards to the next risk.
  await press('Enter');
  await expect(field(page, l.reason)).toBeFocused();
  await page.keyboard.type('Limited effect');
  for (let i = 0; i < 4 && !(await button(page, l.record).evaluate((e) => e === document.activeElement)); i += 1) await press('Tab');
  await press('Enter');
  await expect(heading(page)).toContainText('#31 ');
  await expect(heading(page)).toBeFocused();
});

test('nothing to decide yet, and an assessment without any rating', async ({ page }, info) => {
  await openApp(page, 'freigabe');
  await expect(main(page)).toContainText(say(info, 'Noch sind nicht alle Bedrohungen bewertet.', 'Not all threats are assessed yet.'));
  await expect(page.locator('.rail-item.on')).toContainText(say(info, 'Nach der Bewertung', 'After the assessment'));
  await expectCleanLayout(page);
  await go(page, 'freigabe?tab=release');
  await expect(page.locator('[data-ok=false]')).toHaveCount(4);
  await expectCleanLayout(page);
  for (const [id, route] of [['system', 'system'], ['threats', 'risiko/bedrohungen'], ['euAiAct', 'kivo/einstufung'], ['gdpr', 'dsgvo/bericht']]) {
    await go(page, 'freigabe?tab=release');
    await page.locator(`[data-check=${id}] button`).click();
    await expect(page).toHaveURL(new RegExp(`#/${route}$`));
  }
  expect((await docOf(page)).oversight).toBeUndefined();

  // Everything rated and nothing high: straight on to the release.
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  for (const no of [6, 10, 31, 35, 36, 37]) await rate(page, no, 0);
  await go(page, 'freigabe');
  await expect(main(page)).toContainText(say(info, 'Kein Restrisiko ist hoch oder kritisch.', 'No residual risk is high or critical.'));
  await expectCleanLayout(page);
  await button(page, say(info, 'Zur Freigabe', 'Go to release')).click();
  await choose(page, freeRelease(info));
  await expect(field(page, L(info).next)).toHaveValue('2027-06-27');
  // No measure stands behind a high residual risk, so there is no effectiveness to prove.
  await expect(page.locator('[data-check=evidence]')).toHaveCount(0);
  await go(page, 'risiko/auswertung');
  await expect(page.locator('[data-result-state=clear]')).toContainText(say(info, 'Nächster Schritt: Die Voraussetzungen der Freigabe sind erfüllt.', 'Next step: The conditions for the release are met.'));
  await expectCleanLayout(page);
});

test('own threats, another risk model and measures of a portfolio profile', async ({ page }, info) => {
  const l = L(info);
  const template = createCustomizationProfileTemplate();
  template.riskConfiguration.presetId = 'iso-3x3';
  template.controls[0].sourceThreatIds = ['T-010'];
  const { profile, errors: invalid } = await validateCustomizationProfile(template);
  expect(invalid).toEqual([]);
  await openApp(page);
  const created = await page.evaluate(async ([customizationProfile, riskModel]) => {
    const { store } = window.__rkfShell.ctx;
    const doc = { ...JSON.parse(JSON.stringify(store.doc)), customizationProfile, riskModel };
    doc.customThreats = [
      { id: 80, number: 80, name: 'Own threat with measures', desc: '', phase: 'production', type: 'tech', mit: ['Second reviewer', 'Daily limit'] },
      { id: 81, number: 81, name: 'Own threat without measures', desc: '', phase: 'production', type: 'org', mit: [] },
    ];
    const id = store.createAssessment({ name: 'Own model', doc });
    const result = await store.created(id);
    await store.openAssessmentNow(id);
    return result;
  }, [profile, riskModelStamp(ISO_3X3_RISK_MODEL)]);
  expect(created).toEqual({ ok: true });
  for (const no of [10, 80, 81]) {
    await go(page, `risiko/bedrohungen?t=${no}`);
    await page.locator('[data-fk=rel-yes]').click();
    for (const level of ['s:2', 'inherent:likelihood:3', 'inherent:impact:3', 'residual:likelihood:3', 'residual:impact:3'])
      await page.locator(`[data-fk="sc:${no}:${level}"]`).click();
  }
  await go(page, 'freigabe?t=81');
  await expect(page.locator('.fg-list [role=option]')).toHaveCount(3);
  await expect(page.locator('.fg-detail')).toContainText(say(info, 'Eintrittswahrscheinlichkeit 3, Auswirkung 3, Risikohöhe 9', 'Likelihood 3, Impact 3, risk value 9'));
  await choose(page, l.treat);
  await expect(page.locator('.fg-detail')).toContainText(say(info, 'ist keine weitere Maßnahme verfügbar', 'No further measure is available'));
  await expectCleanLayout(page);

  await row(page, 80).click();
  await choose(page, l.treat);
  await expect(field(page, l.measure).locator('option')).toHaveCount(3);
  await field(page, l.measure).selectOption({ label: 'Daily limit' });
  await field(page, l.by).fill('Head of IT');
  await button(page, l.record).click();
  await row(page, 10).click();
  await choose(page, l.treat);
  await field(page, l.measure).selectOption('own:consultant.example.monitoring-hardening');
  await field(page, l.by).fill('Head of IT');
  await button(page, l.record).click();
  await expect(heading(page)).toContainText('#81 ');
  const doc = await docOf(page);
  expect(doc.measures.items.map((m) => [m.title, m.status, m.links[0].threatId])).toEqual([['Daily limit', 'planned', 80], [say(info, 'Monitoring-Härtung', 'Monitoring hardening'), 'planned', 10]]);
  expect(Object.values(doc.oversight.decisions).map((d) => [d.modelId, d.score, d.mitigationId])).toEqual([['iso-3x3', 9, 'consultant.example.monitoring-hardening'], ['iso-3x3', 9, undefined]]);

  // A measure of the register can follow for a threat without any of its own.
  await choose(page, l.treat);
  await field(page, l.measure).selectOption('reg:MSR-001');
  await field(page, l.by).fill('Head of IT');
  await button(page, l.record).click();
  await expect(page.locator('.fg-done')).toBeVisible();
  await reload(page);
  await expect(page.locator('.fg-list')).toContainText(say(info, 'Weitere Maßnahme bis', 'Further measure by'));
  await expectCleanLayout(page);
  await go(page, 'freigabe?tab=release');
  await choose(page, refuse(info));
  await field(page, l.by).fill('Board');
  await field(page, l.reason).fill('Checks are open');
  await button(page, l.record).click();
  await button(page, say(info, 'Vermerk ansehen', 'View note')).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(say(info, 'Matrix 3 × 3', '3 × 3 matrix'));
  await expect(dialog.locator('tbody').first()).toContainText('#80 Own threat with measures');
  await expect(dialog.locator('tbody').first()).toContainText(say(info, /(Hoch|Kritisch) \(9\)/, /(High|Critical) \(9\)/));
  await expectCleanLayout(page);
});

test.describe('west of Greenwich', () => {
  test.use({ timezoneId: 'America/Los_Angeles' });
  test('a date is the day that was entered', async ({ page }, info) => {
    await openExample(page, info, 'rechnungsagent', 'freigabe?t=6');
    await fillAccept(page, info);
    await field(page, L(info).until).fill('2027-03-31');
    await button(page, L(info).record).click();
    const valid = say(info, 'Akzeptiert bis 31.03.2027', 'Accepted until Mar 31, 2027');
    await expect(row(page, 6)).toContainText(valid);
    await at(page, '2027-03-31T23:30:00-07:00');
    await reload(page);
    await expect(row(page, 6)).toContainText(valid);
    await at(page, '2027-04-01T00:30:00-07:00');
    await reload(page);
    await expect(row(page, 6)).toContainText(say(info, 'Frist abgelaufen', 'End date passed'));
  });
});
