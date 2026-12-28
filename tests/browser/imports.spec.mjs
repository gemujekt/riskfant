// Files that the application writes for a single area and reads back: the content comes back as it was,
// in an assessment that did not hold it.
import { docOf, download, expect, go, importProject, examplePath, openApp, openExample, say, test } from './helpers.mjs';

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-27T10:00:00')));

const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const card = (page, id) => page.locator(`[data-card="${id}"]`);
/** Chooses a file for a button that opens the file dialog. */
async function choose(page, opener, name, text) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), opener.click()]);
  await chooser.setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
}
async function anotherPage(browser, info) {
  const context = await browser.newContext({ locale: info.project.use.locale, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.clock.setFixedTime(new Date('2026-12-27T10:00:00'));
  await openApp(page);
  return page;
}

test('status file of the EU AI Act Check: answers, result, evidence and confirmations come back', async ({ page, browser }, info) => {
  await openExample(page, info, 'rechnungsagent', 'export');
  const file = await download(page, () => card(page, 'kivo-json').locator('.xc-actions .btn').first().click());
  const before = (await docOf(page)).euAiAct;
  const other = await anotherPage(browser, info);
  await go(other, 'export');
  await choose(other, card(other, 'kivo-import').locator('.xc-actions .btn').first(), 'status.json', file.text);
  const dialog = other.getByRole('dialog');
  if (await dialog.count()) await dialog.locator('.btn.pri, .btn.danger').last().click();
  await expect.poll(async () => (await docOf(other)).euAiAct?.answers?.E1).toBe(before.answers.E1);
  const after = (await docOf(other)).euAiAct;
  for (const part of ['answers', 'riskClass', 'complianceEvidence', 'complianceCheckAttestations']) expect(after[part], part).toEqual(before[part]);
  await go(other, 'kivo/pflichten');
  await go(page, 'kivo/pflichten');
  expect(await other.locator('main h2').allInnerTexts()).toEqual(await page.locator('main h2').allInnerTexts());
});

test('status file of the GDPR Check: answers, notes and completion come back', async ({ page, browser }, info) => {
  await openExample(page, info, 'kundenportal', 'export');
  const file = await download(page, () => card(page, 'dsgvo-json').locator('.xc-actions .btn').first().click());
  const before = (await docOf(page)).gdpr;
  const other = await anotherPage(browser, info);
  await go(other, 'export');
  await choose(other, card(other, 'dsgvo-import').locator('.xc-actions .btn').first(), 'status.json', file.text);
  await other.getByRole('dialog').locator('.dlg-f .btn').last().click();
  await expect.poll(async () => Object.keys((await docOf(other)).gdpr?.answers || {}).length).toBe(Object.keys(before.answers).length);
  const after = (await docOf(other)).gdpr;
  for (const part of ['answers', 'comments']) expect(after[part], part).toEqual(before[part]);
});

test('the threat catalog as a file is the same catalog when it is read back, a warning comes before ratings start again', async ({ page }, info) => {
  await openApp(page, 'risiko/bedrohungen');
  const menu = async (name) => {
    await page.locator('main').getByRole('button').filter({ hasText: say(info, /^Katalog/, /^Catalog/) }).first().click();
    return page.getByRole('menuitem', { name });
  };
  const write = async () => {
    const item = await menu(say(info, /^Aktuellen Katalog exportieren/, /^Export current catalog/));
    return download(page, () => item.click());
  };
  const read = async (text) => choose(page, await menu(say(info, /^Katalog importieren/, /^Import catalog/)), 'catalog.json', text);
  const content = ({ text }) => (JSON.parse(text).catalog || JSON.parse(text)).threats;
  const file = await write();
  expect(content(file).find((th) => th.id === 'T-010').relations.some((r) => r.type === 'enables' && r.targetId === 'T-036')).toBe(true);
  // Nothing is rated yet: no question.
  await read(file.text);
  await expect(page.locator('.toasts')).toContainText(say(info, 'Katalog', 'atalog'));
  await expect(page.locator('.wb-row')).toHaveCount(79);
  expect(content(await write())).toEqual(content(file));

  await page.locator('[data-fk=rel-yes]').click();
  const before = (await docOf(page)).assessments;
  await read(file.text);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(say(info, /Bewertung/, /[Rr]ating|[Aa]ssessment|[Ee]valuation/));
  await dialog.locator('.dlg-f .btn').first().click();
  expect((await docOf(page)).assessments, 'cancelled: nothing changed').toEqual(before);
});

test('a project file as the baseline of the comparison names what changed since', async ({ page, browser }, info) => {
  await openExample(page, info, 'kundenportal', 'export');
  const file = await download(page, () => card(page, 'cross-project').locator('.xc-actions .btn').first().click());
  const other = await anotherPage(browser, info);
  await importProject(other, info, examplePath(info, 'kundenportal'));
  await other.evaluate(() => window.__rkfShell.ctx.store.set('compare', {}));
  const key = Object.entries((await docOf(other)).assessments).find(([, e]) => e.relevant && e.netto?.lto > 0)[0];
  await other.evaluate((k) => {
    const { store } = window.__rkfShell.ctx;
    const all = structuredClone(store.get('assessments'));
    all[k].netto.lto -= 1;
    store.set('assessments', all);
  }, key);
  await go(other, 'risiko/vergleich');
  await other.locator('main input[type=file]').setInputFiles({ name: 'baseline.ai-risk-project.json', mimeType: 'application/json', buffer: file.bytes });
  await expect.poll(async () => Boolean((await docOf(other)).compare?.baselineData)).toBe(true);
  await expect(other.locator('main table tbody tr').first()).toContainText(`#${Number(key.replace(/\D/g, ''))}`);
});

test('a profile of the field-mapped export is saved as a file and read back', async ({ page, browser }, info) => {
  await openExample(page, info, 'rechnungsagent', 'export');
  await card(page, 'cross-mapping').locator('.xc-actions .btn').first().click();
  // A profile of one's own, copied from the one that is offered.
  const dialog = page.getByRole('dialog').first();
  if (await dialog.locator('[data-role=mapping-clone]').isEnabled()) await dialog.locator('[data-role=mapping-clone]').click();
  else await dialog.locator('[data-role=mapping-new]').click();
  const editor = page.getByRole('dialog').last();
  const nameField = editor.getByRole('textbox', { name: /^Name/ });
  await nameField.fill('Audit columns');
  await nameField.press('Tab');
  const column = editor.getByRole('textbox', { name: say(info, 'Spaltenname', 'Column name') }).first();
  await column.fill('answer');
  await column.press('Tab');
  await button(editor, say(info, 'Speichern', 'Save')).click();
  await expect(dialog.getByRole('combobox').first()).toContainText('Audit columns');
  const file = await download(page, () => page.locator('[data-role=mapping-export]').click());
  const other = await anotherPage(browser, info);
  await go(other, 'export');
  await card(other, 'cross-mapping').locator('.xc-actions .btn').first().click();
  await other.locator('[data-role=mapping-import-file]').setInputFiles({ name: 'profile.json', mimeType: 'application/json', buffer: file.bytes });
  await expect(other.getByRole('dialog').last()).toContainText('Audit columns');
  const again = await download(other, () => other.locator('[data-role=mapping-export]').click());
  const plain = ({ text }) => JSON.stringify(JSON.parse(text), (key, value) => (/^(id|.*At|checksum|hash|profileId)$/.test(key) ? undefined : value));
  expect(plain(again)).toBe(plain(file));
});
