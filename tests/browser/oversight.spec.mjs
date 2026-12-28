// Foundation of the oversight block: it is stored, survives a reload, travels in project file, package
// and full export, and an assessment without it stays as it was.
import { APP_URL, docOf, download, expect, go, importProject, openApp, openExample, reload, say, test } from './helpers.mjs';
import fs from 'node:fs';

const decision = { type: 'accept', decidedBy: 'Head of Finance', role: 'Risk owner', decidedAt: '2026-12-27T10:00:00.000Z', validUntil: '2027-06-30', reason: 'Limited effect', conditions: '', score: 9, modelId: 'riskfant-default' };
const block = { v: 1, decisions: { 10: decision }, decisionHistory: [], evidence: {}, release: null, releaseHistory: [], review: null, reviewHistory: [] };

test('every new view opens and the examples load', async ({ page }, info) => {
  await openExample(page, info);
  for (const route of ['uebersicht', 'risiko/wirkungsketten', 'freigabe', 'ueberpruefung', 'massnahmen']) {
    await go(page, route);
    expect(await page.evaluate(() => location.hash)).toBe(`#/${route}`);
  }
  expect((await docOf(page)).oversight).toBeUndefined();
});

test('the block is stored and travels in the project file', async ({ page, browser }, info) => {
  await openExample(page, info);
  await page.evaluate((o) => window.__rkfShell.ctx.store.set('oversight', o), block);
  expect((await reload(page)).oversight).toEqual(block);
  const file = await download(page, async () => {
    await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
    await page.getByRole('menuitem', { name: say(info, /^Projektdatei exportieren/, /^Export project file/) }).click();
  });
  expect(JSON.parse(file.text).capabilities).toContain('assessment-oversight.v1');
  const path = info.outputPath('project.ai-risk-project.json');
  fs.writeFileSync(path, file.bytes);
  const other = await (await browser.newContext({ locale: info.project.use.locale })).newPage();
  await other.goto(APP_URL);
  await importProject(other, info, path);
  expect((await docOf(other)).oversight).toEqual(block);
  await other.context().close();
});

test('an empty application starts without the block', async ({ page }) => {
  await openApp(page);
  expect((await docOf(page)).oversight).toBeUndefined();
});
