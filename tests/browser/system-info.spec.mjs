// System info: what is entered there shows in the reports, the questions are within reach, and its hints
// lead on.
import { docOf, download, examplePath, expect, expectCleanLayout, go, importProject, openApp, openExample, reload, say, saved, test } from './helpers.mjs';

const dialog = (page) => page.getByRole('dialog').last();
const button = (scope, info, de, en) => scope.getByRole('button', { name: say(info, de, en), exact: true });
/** Cells of a workbook as text; the application writes workbooks without compression. */
async function workbook(page, card) {
  await go(page, 'export');
  const file = await download(page, () => page.locator(`.xc-card[data-card="${card}"] .xc-actions button`).first().click());
  return file.text.replace(/<[^>]+>/g, '\u0001').replace(/\u0001+/g, '|');
}
const CERTIFICATIONS = ['ISO 27001', 'ISO 42001', 'ISO/IEC 27701:2025', 'ISA/IEC 62443'];
const cellsAfter = (text, names) => names.map((name) => text.split(`|${name}|`)[1]?.split('|')[0]);

test('reports carry the certifications, the description and the system type as entered', async ({ page }, info) => {
  await openApp(page);
  await go(page, 'system');
  await page.locator('#si-name').fill('Credit check');
  for (const box of await page.locator('.cert input').all()) await box.check();
  expect(cellsAfter(await workbook(page, 'tr-xlsx'), CERTIFICATIONS)).toEqual(Array(4).fill(say(info, 'Ja', 'Yes')));

  // An imported assessment holds these details in a second place.
  await importProject(page, info, examplePath(info, 'rechnungsagent'));
  await go(page, 'system');
  for (const box of await page.locator('.cert input').all()) await box.uncheck();
  await page.locator('#si-desc').fill('Screens applications.');
  await page.locator('[data-fk="sp:step:summary"]').click();
  await button(page, info, 'Auswahl zurücksetzen', 'Reset selection').click();
  for (const card of ['tr-xlsx', 'kivo-xlsx']) {
    const text = await workbook(page, card);
    expect(text, card).toContain('|Screens applications.|');
    // What was taken back is no longer in the file, neither with its old value nor as missing.
    for (const label of [...CERTIFICATIONS, say(info, 'Systemtyp', 'System type')]) expect(text, `${card}: ${label}`).not.toContain(`|${label}|`);
  }
});

test('the start leads to the questions, each missing detail to its own @dark', async ({ page }, info) => {
  await openApp(page);
  await button(page, info, 'Systemprofil ausfüllen', 'Fill in the system profile').click();
  await expect(page.locator('#si-sp')).toBeInViewport();
  const next = button(page, info, 'Zu den Bedrohungen', 'Go to threats');
  await expect(next).not.toHaveClass(/\bpri\b/);
  await expectCleanLayout(page);
  // Blanks are no name.
  await page.locator('#si-name').fill('   ');
  const count = page.locator('.page-h .pill').first();
  await expect(count).toHaveText(/^0 /);
  await expect(page.locator('.syschip')).toContainText(say(info, 'Neues Assessment', 'New assessment'));
  await page.locator('#si-name').fill('Credit check');
  await page.locator('#si-owner').fill('IT');
  for (const [axis, option, link] of [
    ['phase', 'pilot', say(info, 'Frage zur Bereitstellungsphase beantworten', 'Answer the deployment phase question')],
    ['users', 'employees', say(info, 'Frage zu Nutzenden beantworten', 'Answer the question about users')],
    ['arch', 'llmApp', say(info, 'Frage zur Architektur beantworten', 'Answer the architecture question')],
  ]) {
    await page.getByRole('button', { name: link }).click();
    await expect(page.locator('.si-sp-q')).toBeFocused();
    await expect(page.locator('.si-sp-q')).toBeInViewport();
    await page.locator(`[data-fk="sp:${axis}:${option}"]`).check();
    await expect(page.getByRole('button', { name: link })).toHaveCount(0);
  }
  await expect(count).toHaveText(/^5 /);
  await expect(next).toHaveClass(/\bpri\b/);
});

test('the version history records a system profile once per change', async ({ page }, info) => {
  await openExample(page, info);
  const visit = async (change) => {
    await go(page, 'system');
    await change?.();
    await page.locator('[data-fk="sp:step:summary"]').click();
    await button(page.locator('#si-sp'), info, 'Zur Bewertung', 'Go to assessment').click();
    return (await reload(page)).versioning.history.length;
  };
  const first = await visit();
  expect(await visit()).toBe(first);
  expect(await visit(async () => {
    await page.locator('[data-fk="sp:step:phase"]').click();
    await page.locator('[data-fk="sp:step:arch"]').click();
    await page.locator('[data-fk="sp:arch:rag"]').check();
  })).toBe(first + 1);
  await button(page, info, 'Projekt', 'Project').click();
  await page.getByRole('menuitem', { name: say(info, /^Versionsverlauf/, /^Version history/) }).click();
  await expect(dialog(page).locator('[data-current-version]')).toHaveCount(1);
  await expect(dialog(page).locator('tbody tr').first().locator('[data-current-version]')).toBeVisible();
});

test('the catalogue card manages own threats and leads back to the shipped catalogue', async ({ page }, info) => {
  await openApp(page);
  await go(page, 'system');
  await button(page, info, 'Eigene Bedrohungen verwalten', 'Manage custom threats').click();
  await expect(dialog(page)).toBeVisible();
  await page.keyboard.press('Escape');
  const shipped = JSON.parse((await download(page, () => button(page, info, 'Aktuellen Katalog exportieren', 'Export current catalog').click())).text);
  const back = button(page, info, 'Mitgelieferten Katalog verwenden', 'Use shipped catalog');
  await expect(back).toHaveCount(0);
  const own = { ...shipped, name: 'House catalogue', catalogId: 'house.catalogue', version: '1.0', threats: shipped.threats.filter((t) => t.status !== 'retired').slice(0, 5) };
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), button(page, info, 'Katalog importieren', 'Import catalog').click()]);
  await chooser.setFiles({ name: 'house.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(own)) });
  const card = page.locator('section[aria-labelledby=si-cat]');
  await expect(card).toContainText('House catalogue');
  await expectCleanLayout(page);
  await back.click();
  await expect(card).not.toContainText('House catalogue');
  expect((await reload(page)).threatCatalog).toBeUndefined();
});

test('a purpose and the answers of the EU AI Act Check are compared', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'system');
  await page.locator('[data-fk="sp:step:purpose"]').click();
  await page.locator('[data-fk="sp:purpose:emotionRecognition"]').check();
  const purpose = say(info, 'Emotionserkennung', 'Emotion recognition');
  const hint = page.locator('.si-hint').filter({ hasText: say(info, 'Im EU-KI-VO-Check fehlt', 'The EU AI Act Check has no') });
  await expect(hint).toContainText(purpose);
  await expectCleanLayout(page);
  await hint.getByRole('button').click();
  await expect(page).toHaveURL(/#\/kivo\/einstufung$/);
  await expect(page.locator('[data-purposes]')).toContainText(purpose);
  await expectCleanLayout(page);
  await go(page, 'system');
  await page.locator('[data-fk="sp:step:purpose"]').click();
  await page.locator('[data-fk="sp:purpose:emotionRecognition"]').uncheck();
  await expect(hint).toHaveCount(0);
  await saved(page);
  expect((await docOf(page)).euAiAct.answers.HR4).toEqual(['none']);
  await go(page, 'kivo/einstufung');
  await expect(page.locator('[data-purposes]')).toHaveCount(0);
});
