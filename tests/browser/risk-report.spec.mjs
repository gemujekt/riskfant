// PDF reports on the risk assessment and its comparison: choice of the chapters in the dialog, chapters
// about decisions and release, and an assessment that uses neither measures nor decisions.
import { docOf, download, expect, go, openExample, say, test } from './helpers.mjs';
import { pdfText } from './files.mjs';

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-27T10:00:00')));

const dialog = (page) => page.getByRole('dialog');
const choose = async (page, info, id) => {
  await go(page, 'export');
  await page.locator(`[data-card="${id}"]`).getByRole('button', { name: say(info, 'Inhalte auswählen', 'Select contents'), exact: true }).click();
  await expect(dialog(page).getByRole('checkbox').first()).toBeVisible();
};
const names = (page) => dialog(page).getByRole('checkbox').evaluateAll((all) => all.map((x) => x.closest('label').textContent.trim()));
const create = async (page, info) => {
  const file = await download(page, () => dialog(page).getByRole('button', { name: say(info, 'Erstellen', 'Create'), exact: true }).click());
  return { name: file.name, text: pdfText(file.bytes) };
};
const set = (page, path, value) => page.evaluate(([p, v]) => window.__rkfShell.ctx.store.set(p, v), [path, value]);

const AT = '2026-12-27T09:00:00.000Z';
/** One decision, a release of the example and an earlier one without conditions. */
async function recordDecisions(page) {
  const { oversight, versioning } = await docOf(page);
  const basis = { modelId: 'riskfant-default', catalogVersion: '2026.12.23.1', checks: [], inherent: {}, residual: {}, controls: {} };
  await set(page, 'oversight', {
    ...oversight,
    v: 1,
    decisions: { 'T-010': { type: 'accept', decidedBy: 'Head of Finance', role: '', decidedAt: AT, validUntil: '2027-06-27', reason: 'Payments need the approval of two people.', conditions: '', score: 9, modelId: 'riskfant-default' } },
    release: { type: 'conditional', decidedBy: 'Management board', role: '', decidedAt: AT, nextReview: '2027-06-27', conditions: 'Evidence by the end of January', version: versioning.current, basis },
    releaseHistory: [{ type: 'released', decidedBy: 'Former board', role: '', decidedAt: '2026-06-24T09:00:00.000Z', nextReview: '2026-12-24', conditions: '', version: 'v1.0', basis }],
  });
  expect((await docOf(page)).oversight.release?.decidedBy).toBe('Management board');
}

test('the report has the chosen chapters only, in both languages of the report', async ({ page }, info) => {
  await openExample(page, info);
  await recordDecisions(page);
  await choose(page, info, 'tr-pdf');
  const decisions = say(info, 'Entscheidungen über Restrisiken', 'Decisions on residual risks');
  const release = say(info, 'Freigabe des Systems', 'Release of the system');
  const form = say(info, 'Formular für Stellungnahme und Unterschrift', 'Form for statement and signature');
  const offered = await names(page);
  for (const name of [decisions, release, form]) expect(offered).toContain(name);
  // Nothing was checked or reviewed: the dialog does not offer these chapters.
  expect(offered).not.toContain(say(info, 'Nachweise der Wirksamkeit', 'Evidence of effectiveness'));

  await dialog(page).getByRole('button', { name: say(info, 'Auswahl aufheben', 'Clear selection') }).click();
  for (const name of [decisions, release]) await dialog(page).getByRole('checkbox', { name, exact: true }).check();
  // The report is written in the language that is not the one of the interface.
  await dialog(page).getByRole('radio', { name: say(info, 'Englisch', 'German') }).check();
  const other = say(info, 'en', 'de');
  const words = {
    de: ['Kapitel 1 Entscheidungen über Restrisiken', 'Kapitel 2 Freigabe des Systems', 'Enthaltene Kapitel Entscheidungen über Restrisiken, Freigabe des Systems', 'Einzelheiten stehen in Kapitel 2.', 'Standardmodell'],
    en: ['Chapter 1 Decisions on residual risks', 'Chapter 2 Release of the system', 'Chapters included Decisions on residual risks, Release of the system', 'Chapter 2 contains the details.', 'Standard model'],
  };
  const { text } = await create(page, info);
  for (const part of [...words[other], 'Payments need the approval of two people.', 'Evidence by the end of January', 'Former board']) expect(text).toContain(part);
  // The table of earlier releases has no column for the conditions, there were none.
  expect(text).not.toMatch(/Auflagen oder Begründung|Conditions or justification/);
  // Risk model of the release: named in the language of the report.
  expect(text).not.toContain(words[other === 'de' ? 'en' : 'de'].at(-1));
  expect(text).not.toMatch(/Risikoregister|Risk register|Maßnahmenregister|Measure register|Unterschrift|Signature/);

  // The direct download always contains everything.
  const all = pdfText((await download(page, () => page.locator('[data-card="tr-pdf"] .xc-actions .btn').nth(say(info, 0, 1)).click())).bytes);
  for (const name of [decisions, release, form, say(info, 'Risikoregister', 'Risk register')]) expect(all).toContain(name);
  expect(all).not.toContain(say(info, 'Enthaltene Kapitel', 'Chapters included'));
});

test('the comparison report offers its chapters, without the comparison it is the risk report', async ({ page }, info) => {
  await openExample(page, info);
  const comparison = say(info, 'Versionsvergleich', 'Version comparison');
  await choose(page, info, 'tr-compare');
  await dialog(page).getByRole('button', { name: say(info, 'Auswahl aufheben', 'Clear selection') }).click();
  await dialog(page).getByRole('checkbox', { name: comparison }).check();
  const only = await create(page, info);
  expect(only.text).toContain(say(info, `Kapitel 1 ${comparison}`, `Chapter 1 ${comparison}`));
  expect(only.text).not.toContain(say(info, 'Risikoregister', 'Risk register'));

  await choose(page, info, 'tr-compare');
  await dialog(page).getByRole('checkbox', { name: comparison }).uncheck();
  await dialog(page).getByRole('checkbox', { name: say(info, 'Risikoregister', 'Risk register') }).check();
  const without = await create(page, info);
  expect(without.text).not.toContain(comparison);
  expect(without.name).not.toBe(only.name);
});

test('an assessment without measures and decisions gets a report that misses nothing', async ({ page }, info) => {
  await openExample(page, info);
  const { assessments, measures } = await docOf(page);
  await set(page, 'measures', { ...measures, items: [] });
  await set(page, 'massnTrack', []);
  await set(page, 'assessments', Object.fromEntries(Object.entries(assessments).map(([id, a]) => [id, { ...a, plannedItems: [], massnahmen: '' }])));
  await choose(page, info, 'tr-pdf');
  expect(await names(page)).not.toContain(say(info, 'Maßnahmenregister', 'Measure register'));
  await dialog(page).getByRole('checkbox', { name: say(info, 'Formular', 'Form') }).uncheck();
  const { text } = await create(page, info);
  expect(text).toContain(say(info, 'Die Absenkung beruht auf der Einschätzung im Assessment.', 'The reduction rests on the judgment recorded in the assessment.'));
  expect(text).toContain(say(info, 'Restrisiken der Stufe Kritisch: 0, der Stufe Hoch: 6.', 'Critical residual risks: 0, high residual risks: 6.'));
  expect(text).not.toMatch(say(info, /Entscheidungsbedarf|erfordern eine Entscheidung|formal akzeptieren|Maßnahmenregister|noch nicht dokumentiert|[Kk]eine Maßnahme|Maßnahmenbeleg|Prüfung erforderlich/, /Decisions needed|require a decision|[Ff]ormally accept|[Mm]easure register|not yet documented|[Nn]o (?:mitigation|measure)|mitigation evidence|Review required/));
});
