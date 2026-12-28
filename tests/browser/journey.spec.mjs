// The way through all areas, only with the controls a person uses: first start, example, decision,
// release with conditions, evidence, change of the system, review, renewed release, project file in
// another browser. Every step starts where the overview leads to.
import fs from 'node:fs';
import { APP_URL, docOf, download, expect, expectCleanLayout, go, importProject, openApp, reload, say, test } from './helpers.mjs';

const at = (page, time) => page.clock.setFixedTime(new Date(time));
const main = (page) => page.locator('main');
const step = (page) => page.locator('.next-step');
const field = (page, label) => main(page).getByLabel(label, { exact: true });
const press = (page, name, scope = main(page)) => scope.getByRole('button', { name }).first().click();
/** Opens the overview, expects a stage of the next step and follows it. */
async function follow(page, stage, hash) {
  await go(page, 'uebersicht');
  await expect(step(page)).toHaveAttribute('data-stage', stage);
  await step(page).getByRole('button').click();
  await expect(page).toHaveURL(hash);
}
async function decide(page, info, by) {
  await main(page).getByRole('radio', { name: say(info, 'Risiko akzeptieren', 'Accept risk') }).check();
  await field(page, say(info, 'Entschieden von', 'Decided by')).fill(by);
  await field(page, say(info, 'Begründung', 'Justification')).fill(say(info, 'Zahlungen brauchen eine Freigabe durch zwei Personen.', 'Payments need the approval of two people.'));
}
async function release(page, info, choice, conditions) {
  await main(page).getByRole('radio', { name: choice }).check();
  await field(page, say(info, 'Entschieden von', 'Decided by')).fill(say(info, 'Geschäftsleitung', 'Management board'));
  if (conditions) await field(page, say(info, 'Auflagen', 'Conditions')).fill(conditions);
  await press(page, say(info, 'Entscheidung festhalten', 'Record decision'));
  await expect(page.locator('#fg-note-h')).toBeFocused();
}
async function prove(page, info, id) {
  await go(page, `massnahmen?m=${id}`);
  await page.locator('#ev-result input[value=effective]').check();
  await page.locator('#ev-checkedBy').fill('Internal audit');
  await page.locator('#ev-reference').fill(`Audit report ${id}`);
  await press(page, say(info, 'Nachweis speichern', 'Save evidence'));
}

test('from the first start to a renewed release @dark', async ({ page, browser }, info) => {
  test.setTimeout(150_000);
  await at(page, '2026-12-27T10:00:00');

  await test.step('first start: an example', async () => {
    await openApp(page);
    await expect(page).toHaveURL(/#\/start$|index\.html$|app\.html$/);
    await press(page, say(info, /Rechnungs- & Zahlungs-Agent/, /Invoicing & Payment Agent/));
    await expect(step(page)).toHaveAttribute('data-stage', 'decision', { timeout: 20_000 });
    // The untouched empty assessment goes once the example is stored.
    await expect.poll(() => page.evaluate(() => window.__rkfShell.ctx.store.assessments().length)).toBe(1);
  });

  const before = (await docOf(page)).assessments;
  await test.step('decide on all high residual risks', async () => {
    await follow(page, 'decision', /#\/freigabe\?t=\d+$/);
    await decide(page, info, say(info, 'Leitung Finanzen', 'Head of Finance'));
    await main(page).getByText(say(info, 'Auch für weitere Restrisiken festhalten', 'Record for other residual risks as well')).click();
    await press(page, say(info, 'Alle offenen auswählen', 'Select all open ones'));
    await press(page, say(info, /^Vorschau für/, /^Preview for/));
    await press(page, say(info, /^Für 6 Restrisiken festhalten$/, /^Record for 6 residual risks$/), page.getByRole('dialog'));
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(Object.keys((await docOf(page)).oversight.decisions)).toHaveLength(6);
  });

  const freigabe = say(info, /^Mit Auflagen freigeben/, /^Release with conditions/);
  await test.step('release with conditions while evidence is missing', async () => {
    await follow(page, 'release', /#\/freigabe\?tab=release$/);
    await expect(main(page).getByRole('radio', { name: say(info, /^Freigeben/, /^Release Use/) })).toBeDisabled();
    await release(page, info, freigabe, say(info, 'Nachweise bis Ende Januar', 'Evidence by the end of January'));
    await go(page, 'uebersicht');
    await expect(page.locator('[data-release]')).toHaveText(say(info, 'Mit Auflagen freigegeben', 'Released with conditions'));
  });

  let measures;
  await at(page, '2027-01-11T09:00:00');
  await test.step('evidence fulfils the conditions and does not outdate the release', async () => {
    await follow(page, 'evidence', /#\/massnahmen/);
    const doc = await docOf(page);
    const keys = Object.keys(doc.oversight.decisions).map(Number);
    measures = doc.measures.items.filter((m) => m.links.some((l) => keys.includes(Number(l.threatId)))).map((m) => m.id);
    expect(measures).toHaveLength(6);
    for (const id of measures) await prove(page, info, id);
    expect((await docOf(page)).measures.items.filter((m) => m.status === 'verified')).toHaveLength(6);
    // The overview now leads to a release without conditions; the present one stays valid until then.
    await follow(page, 'release', /#\/freigabe\?tab=release$/);
    await expect(page.locator('[data-release-status=conditional] .callout.ok')).toContainText(say(info, 'ohne Auflagen', 'without conditions'));
  });

  await at(page, '2027-02-08T09:00:00');
  await test.step('a new tool starts a review and makes the release due for renewal', async () => {
    await go(page, 'ueberpruefung');
    await page.locator('input[name="ue-kind"][value="tool"]').check({ force: true });
    await page.locator('#ue-note').fill(say(info, 'Zugriff auf das Bankportal', 'Access to the bank portal'));
    await press(page, say(info, 'Überprüfung starten', 'Start review'));
    await expect(page.locator('#ue-run-h')).toBeFocused();
    await follow(page, 'review', /#\/ueberpruefung/);
    await go(page, 'freigabe?tab=release');
    await expect(page.locator('[data-check=review]')).toHaveAttribute('data-ok', 'false');
    // Threat #10 is affected: its evidence is from before the change.
    const doc = await docOf(page);
    const affected = doc.oversight.review.items.filter((x) => x.type === 'evidence').map((x) => x.ref);
    expect(affected.length).toBeGreaterThan(0);
    await reload(page);
    for (const id of affected) {
      await go(page, `massnahmen?m=${id}`);
      await expect(page.locator('section.ev h3 + .pill')).toHaveText(say(info, 'Nachweis erneuern', 'Renew evidence'));
      const again = page.locator('section.ev').getByRole('button', { name: say(info, /Neue Prüfung|Erneut prüfen|erneuern/i, /new check|check again|renew/i) }).first();
      if (await again.isVisible()) await again.click();
      await prove(page, info, id);
    }
    await go(page, 'ueberpruefung');
    for (const box of await page.locator('[data-fk^="ue-done:"]').all()) await box.check();
    await press(page, say(info, 'Überprüfung abschließen', 'Complete review'));
    expect((await docOf(page)).oversight.review.completedAt).toBeTruthy();
  });

  await test.step('renewed release, now without conditions', async () => {
    await follow(page, 'release', /#\/freigabe\?tab=release$/);
    const renew = page.locator('main').getByRole('button', { name: say(info, /Freigabe erneuern|Neu entscheiden/, /Renew release|Decide again/) }).first();
    if (await renew.isVisible()) await renew.click();
    await release(page, info, say(info, /^Freigeben/, /^Release Use/));
    await go(page, 'uebersicht');
    await expect(page.locator('[data-release]')).toHaveText(say(info, 'Freigegeben', 'Released'));
    await expectCleanLayout(page);
  });

  expect((await docOf(page)).assessments, 'no rating changed on the way').toEqual(before);

  await test.step('the threat leads to its chain', async () => {
    await go(page, 'risiko/bedrohungen?t=17');
    const relations = page.locator('[data-relations] > summary');
    if (!(await relations.isVisible())) await page.getByRole('tab', { name: say(info, 'Beschreibung', 'Description') }).or(page.getByRole('button', { name: say(info, 'Beschreibung', 'Description'), exact: true })).first().click();
    await relations.click();
    await page.locator('[data-chain-link]').click();
    await expect(page.locator('.wk-center')).toHaveAttribute('data-key', '17');
  });

  await test.step('the project file carries everything to another browser', async () => {
    const file = await download(page, async () => {
      await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
      await page.getByRole('menuitem', { name: say(info, /^Projektdatei exportieren/, /^Export project file/) }).click();
    });
    const path = info.outputPath('journey.ai-risk-project.json');
    fs.writeFileSync(path, file.bytes);
    const { oversight } = await docOf(page);
    const context = await browser.newContext({ locale: info.project.use.locale });
    const other = await context.newPage();
    await at(other, '2027-02-09T09:00:00');
    await other.goto(APP_URL);
    await expect(other.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
    await importProject(other, info, path);
    expect((await docOf(other)).oversight).toEqual(oversight);
    await go(other, 'uebersicht');
    await expect(other.locator('[data-release]')).toHaveText(say(info, 'Freigegeben', 'Released'));
    await context.close();
  });
});
