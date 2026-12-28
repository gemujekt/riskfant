// Portfolio and files: what a package holds and says it holds, names, the filter for high risks, and what
// restoring a state does.
import { docOf, download, examplePath, expect, expectCleanLayout, go, openApp, openExample, saved, say, test } from './helpers.mjs';
import fs from 'node:fs';

const dialog = (page) => page.getByRole('dialog').last();
const EXAMPLE = /Autonomer Rechnungs|Autonomous Invoicing/;
const row = (page, name) => page.locator('.pf-row').filter({ has: page.locator('.pf-name', { hasText: name }) });
const names = (page) => page.evaluate(() => window.__rkfShell.ctx.store.assessments().map((a) => a.name));
const asFile = (file) => ({ name: file.name, mimeType: 'application/json', buffer: file.bytes });
async function menu(page, info, de, en) {
  await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
  await page.getByRole('menuitem', { name: say(info, de, en) }).click();
}
async function rowMenu(page, name, entry) {
  await row(page, name).locator('button.icon').click();
  await page.locator('.pop .menu-i').filter({ hasText: entry }).click();
}
async function emptyBrowser(browser, info) {
  const context = await browser.newContext({ locale: info.project.use.locale, acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await openApp(page);
  return page;
}
const release = { type: 'refused', decidedBy: 'Board', role: '', decidedAt: '2026-12-27T10:00:00.000Z', conditions: 'Open risks', nextReview: '', version: 'v1.5', fingerprint: 'abc' };
const giveRelease = (page) =>
  page.evaluate((r) => {
    const { store } = window.__rkfShell.ctx;
    store.set('oversight', { v: 1, release: r });
    return store.flush();
  }, release);

test('a package holds what was chosen, and the preview names it', async ({ page, browser }, info) => {
  await openExample(page, info);
  await giveRelease(page);
  await go(page, 'portfolio');
  const pack = async (...left) => {
    await rowMenu(page, EXAMPLE, say(info, 'Assessment-Paket', 'assessment package'));
    for (const part of left) await dialog(page).locator('.flow-opt').filter({ hasText: part }).locator('input').uncheck();
    const file = await download(page, () => dialog(page).locator('.flow-foot .btn.pri').click());
    while (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
    return file;
  };
  const [versions, threats, results, comparison, aiAct, gdpr, measures] = say(info,
    [/^Versionierung/, /^Bedrohungen/, /^Auswertung/, /^Vergleich/, /^EU-KI-VO/, /^DSGVO/, /^Maßnahmen/],
    [/^Versioning/, /^Threats/, /^Results/, /^Comparison/, /^EU AI Act/, /^GDPR/, /^Measures/]);
  const basis = await pack(versions, results, comparison, threats, aiAct, gdpr, measures);
  expect(JSON.parse(basis.text).scope.modules).toEqual(['basis']);
  const full = say(info, 'Vollständiges Assessment', 'Complete assessment');
  const refused = say(info, 'Nicht freigegeben am 27.12.2026 von Board', 'Not released on Dec 27, 2026 by Board');
  const none = say(info, 'keine enthalten', 'none included');
  for (const [file, has, lacks] of [
    [await pack(), [full, refused], []],
    [await pack(gdpr), [say(info, 'EU-KI-VO-Check, Maßnahmen', 'EU AI Act Check, Measures'), refused], [full]],
    [await pack(results, comparison, threats), [say(info, 'DSGVO-Check, Maßnahmen', 'GDPR Check, Measures'), none, say(info, 'Entschiedene Bedrohungen: 0', 'Decided threats: 0')], [full, 'measures,']],
  ]) {
    const other = await emptyBrowser(browser, info);
    await other.locator('main input[type=file]').first().setInputFiles(asFile(file));
    const preview = dialog(other).locator('.wiz-report');
    for (const text of has) await expect(preview).toContainText(text);
    for (const text of lacks) await expect(preview).not.toContainText(text);
    await expectCleanLayout(other);
    await other.context().close();
  }
});

test('a package without the threats leads the recipient to the check it holds', async ({ page, browser }, info) => {
  await openExample(page, info);
  // The GDPR Check is handed over to be finished.
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const gdpr = store.get('gdpr');
    const without = (map) => Object.fromEntries(Object.entries(map).filter(([id]) => !id.startsWith('tom-')));
    store.set('gdpr', { ...gdpr, finalizedAt: '', finalizedFingerprint: '', answers: without(gdpr.answers), sectionAnswers: { ...gdpr.sectionAnswers, tom: {} } });
    return store.flush();
  });
  await go(page, 'portfolio');
  await rowMenu(page, EXAMPLE, say(info, 'Assessment-Paket', 'assessment package'));
  for (const part of say(info, [/^Auswertung/, /^Vergleich/, /^Bedrohungen/, /^EU-KI-VO/, /^Maßnahmen/], [/^Results/, /^Comparison/, /^Threats/, /^EU AI Act/, /^Measures/]))
    await dialog(page).locator('.flow-opt').filter({ hasText: part }).locator('input').uncheck();
  const file = await download(page, () => dialog(page).locator('.flow-foot .btn.pri').click());
  const other = await emptyBrowser(browser, info);
  await other.locator('main input[type=file]').first().setInputFiles(asFile(file));
  await dialog(other).locator('[data-mode=browser]').click();
  await expect(other).toHaveURL(/uebersicht/, { timeout: 30_000 });
  await expect(other.locator('.next-step')).toHaveAttribute('data-stage', 'legal');
  await other.locator('.next-step').getByRole('button').click();
  await expect(other).toHaveURL(/#\/dsgvo\//);
  await other.context().close();
});

test('renaming keeps names apart, an unchanged name keeps the marker of an example', async ({ page }, info) => {
  await openApp(page);
  await page.locator('.st-examples .tile-btn').first().click();
  await expect(page).toHaveURL(/uebersicht/, { timeout: 30_000 });
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    return store.created(store.createAssessment({ name: 'Credit check', open: false }));
  });
  await go(page, 'portfolio');
  const rename = async (from, to) => {
    await rowMenu(page, from, say(info, 'Umbenennen', 'Rename'));
    if (to) await page.locator('#rn').fill(to);
    await page.locator('#rn').press('Enter');
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  };
  await rename(EXAMPLE);
  expect((await names(page))[0]).toMatch(/^(Fiktives Lernbeispiel|Fictional learning example)/);
  await rename(EXAMPLE, 'Credit check');
  await expect.poll(() => names(page)).toEqual(['Credit check (2)', 'Credit check']);
});

test('the filter for high risks lists a system with a prohibited practice', async ({ page }, info) => {
  await openApp(page);
  await go(page, 'system');
  await page.locator('#si-name').fill('Prohibited system');
  await go(page, 'kivo/einstufung');
  for (const value of ['yes', 'deployer', 'none', 'none', 'none', 'none', 'none', 'placeOnMarketAI', 'none', 'no', 'subliminal']) {
    await page.locator(`.kv-q .kv-opt-b[data-v="${value}"]`).click();
    await page.locator('.kv-q').getByRole('button', { name: say(info, /^(Weiter|Zum Ergebnis|Ergebnis)/, /^(Next|Continue|To the result|Show result|Result)/) }).first().click();
    await page.waitForTimeout(150);
  }
  await saved(page);
  await go(page, 'portfolio');
  await page.getByRole('button', { name: say(info, 'Hohe Risiken', 'High risks'), exact: true }).click();
  await expect(row(page, 'Prohibited system')).toHaveCount(1);
});

test('the restore says what becomes of a release, and work goes on right after a replacement', async ({ page, browser }, info) => {
  await openExample(page, info);
  await giveRelease(page);
  await menu(page, info, /Vollsicherung/, /full backup/);
  const backup = await download(page, () => dialog(page).locator('.flow-remind .btn.pri').click());
  const other = await emptyBrowser(browser, info);
  await other.locator('main input[type=file]').first().setInputFiles(asFile(backup));
  const cand = dialog(other).locator('.flow-cand');
  await expect(cand.filter({ hasText: EXAMPLE })).toContainText(say(info, 'sonst bleibt sie in Kraft', 'otherwise the release stays in force'));
  // The empty assessment beside it holds no module.
  await expect(cand.filter({ hasNotText: EXAMPLE })).not.toContainText(say(info, 'DSGVO-Check', 'GDPR Check'));
  await cand.filter({ hasText: EXAMPLE }).locator('input').check();
  await dialog(other).locator('.check').last().click();
  await dialog(other).locator('.flow-apply .btn.pri').click();
  await dialog(other).locator('.flow-result.on .btn.pri').click();
  await expect.poll(async () => (await docOf(other)).oversight?.release?.type).toBe('refused');

  await menu(other, info, /^Sichern & Wiederherstellen/, /^Back up & restore/);
  const steps = dialog(other);
  await steps.getByRole('tab').first().click();
  const raw = await download(other, () => steps.locator('.flow-step').first().locator('.btn').first().click());
  await steps.locator('#rst-verify').setInputFiles(asFile(raw));
  await expect(steps.locator('#rst-src')).toBeEnabled();
  await steps.locator('#rst-src').setInputFiles({ name: 'project.json', mimeType: 'application/json', buffer: fs.readFileSync(examplePath(info, 'kundenportal')) });
  await steps.locator('.flow-cand input').check();
  await steps.locator('.check').last().click();
  await steps.locator('.flow-apply .btn.pri').click();
  const result = steps.locator('.flow-result.on');
  await expect(result).toBeVisible();
  await expect(result).not.toContainText(say(info, /Neustart|neu laden|gesperrt/, /restart|reload|blocked/i));
  await expectCleanLayout(other);
  await result.locator('.btn.pri').click();
  await expect(other).toHaveURL(/uebersicht/);
  await go(other, 'system');
  await other.locator('#si-owner').fill('After the replacement');
  await saved(other);
  expect((await docOf(other)).project.owner).toBe('After the replacement');
  await other.context().close();
});
