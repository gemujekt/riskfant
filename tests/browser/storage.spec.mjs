// What is stored stays: input while the storage is full, the working file when the content of its
// assessment is replaced, the time of the last export, and own changes a project file lacks.
import fs from 'node:fs';
import http from 'node:http';
import { docOf, download, examplePath, expect, expectCleanLayout, go, importProject, openApp, openExample, reload, say, saved, test } from './helpers.mjs';
import { APP } from './playwright.config.mjs';

const dialog = (page) => page.getByRole('dialog').last();
const EXAMPLE = /Autonomer Rechnungs|Autonomous Invoicing/;
const row = (page, name) => page.locator('.pf-row').filter({ has: page.locator('.pf-name', { hasText: name }) });
async function menu(page, info, de, en) {
  await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
  await page.getByRole('menuitem', { name: say(info, de, en) }).click();
}
async function rowMenu(page, name, entry) {
  await row(page, name).locator('button.icon').click();
  await page.locator('.pop .menu-i').filter({ hasText: entry }).click();
}
const exportProject = (page, info) => download(page, () => menu(page, info, /^Projektdatei exportieren/, /^Export project file/));

/** While on, every write to the browser database ends like one that finds no space. */
const refuseWrites = (page, on) =>
  page.evaluate((refuse) => {
    window.__refuse = refuse;
    if (window.__patched) return;
    window.__patched = true;
    const reason = new DOMException('Quota exceeded', 'QuotaExceededError');
    for (const method of ['put', 'add']) {
      const original = IDBObjectStore.prototype[method];
      IDBObjectStore.prototype[method] = function (...args) {
        const request = original.apply(this, args);
        const { transaction } = this;
        if (window.__refuse && !transaction.__refused) {
          transaction.__refused = true;
          Object.defineProperty(transaction, 'error', { get: () => reason });
          request.addEventListener('success', () => transaction.abort());
        }
        return request;
      };
    }
  }, on);

test('input that finds no room stays while another assessment is renamed and deleted to make some', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'system');
  await saved(page);
  await refuseWrites(page, true);
  await page.locator('#si-owner').fill('Entered while the storage is full');
  const notice = page.locator('.save-banner');
  await expect(notice).toBeVisible();
  await go(page, 'portfolio');
  const other = /^(Neues Assessment|New assessment)/;
  await rowMenu(page, other, say(info, 'Umbenennen', 'Rename'));
  await page.locator('#rn').fill('Other');
  await page.locator('#rn').press('Enter');
  await page.waitForTimeout(500);
  await expect(notice).toBeVisible();
  expect((await docOf(page)).project.owner).toBe('Entered while the storage is full');
  await rowMenu(page, other, say(info, 'Löschen', 'Delete'));
  await refuseWrites(page, false);
  await dialog(page).locator('.dlg-f .btn').last().click();
  await expect(notice).toHaveCount(0);
  await expect(row(page, other)).toHaveCount(0);
  expect((await reload(page)).project.owner).toBe('Entered while the storage is full');
});

// The browser hands out file handles only to a page from a server, so the application is served locally.
// The picker returns a file of the private file system of the page.
async function served(browser, info, run) {
  const server = http.createServer((_, res) => res.setHeader('content-type', 'text/html').end(fs.readFileSync(APP)));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const context = await browser.newContext({ locale: info.project.use.locale, acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  await context.addInitScript(() => {
    window.showSaveFilePicker = async ({ suggestedName }) =>
      (await navigator.storage.getDirectory()).getFileHandle(suggestedName, { create: true });
  });
  const others = [];
  const start = async (where) => {
    const page = await where.newPage();
    await page.goto(`http://localhost:${server.address().port}/`);
    await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
    return page;
  };
  /** The application on another device. */
  const another = async () => {
    others.push(await browser.newContext({ locale: info.project.use.locale, viewport: { width: 1440, height: 900 } }));
    return start(others.at(-1));
  };
  try {
    const page = await start(context);
    await importProject(page, info, examplePath(info, 'rechnungsagent'));
    await go(page, 'system');
    await run(page, another);
  } finally {
    for (const other of others) await other.close();
    await context.close();
    server.close();
  }
}
const fileText = (page) =>
  page.evaluate(async () => {
    try {
      for await (const [, handle] of (await navigator.storage.getDirectory()).entries()) return await (await handle.getFile()).text();
    } catch {
      /* the file is being replaced */
    }
    return '';
  });
async function link(page, info) {
  await menu(page, info, /Vollsicherung/, /full backup/);
  await dialog(page).getByRole('button', { name: say(info, 'Ablageort wählen', 'Choose location') }).click();
  await dialog(page).locator('.dlg-f .btn.pri').click();
  await expect(page.locator('.flow-wf-bar .dot.off')).toHaveCount(0, { timeout: 20_000 });
  while (await page.locator('dialog[open]').count()) await page.keyboard.press('Escape');
}
const kept = (info) => say(info, /Arbeitsdatei „.+“ bleibt unverändert/, /working file “.+” stays unchanged/);

for (const [name, replace] of [
  ['the saved state is deleted', async (page, info) => {
    await menu(page, info, /^Automatisch gespeicherten Stand löschen/, /^Delete automatically saved state/);
    await expect(dialog(page)).toContainText(kept(info));
    await dialog(page).locator('.dlg-f .btn').last().click();
    await expect(page.locator('.st-ways')).toBeVisible();
  }],
  ['an import replaces the assessment', async (page, info) => {
    await menu(page, info, /^Projektdatei importieren/, /^Import project file/);
    await dialog(page).locator('input[type=file]').setInputFiles({ name: 'other.ai-risk-project.json', mimeType: 'application/json', buffer: fs.readFileSync(examplePath(info, 'kundenportal')) });
    await expect(dialog(page).locator('.flow-foot .btn.pri')).toBeEnabled();
    await expect(dialog(page)).toContainText(kept(info));
    await expectCleanLayout(page);
    // Nothing is said about the file when the import does not touch the open assessment.
    await dialog(page).getByRole('radio').last().click();
    await expect(dialog(page)).not.toContainText(kept(info));
    await dialog(page).getByRole('radio').first().click();
    await dialog(page).locator('.flow-foot .btn.pri').click();
    await expect(page.locator('dialog[open]')).toHaveCount(0);
  }],
])
  test(`the working file keeps the last state when ${name}`, async ({ browser }, info) => {
    await served(browser, info, async (page) => {
      await link(page, info);
      // The last change is not written yet when the content is replaced.
      await page.locator('#si-owner').fill('Last change before');
      await replace(page, info);
      await page.waitForTimeout(3000);
      expect(await fileText(page)).toContain('Last change before');
      await go(page, 'system');
      await page.locator('#si-owner').fill('Another system');
      await page.waitForTimeout(3000);
      expect(await fileText(page)).not.toContain('Another system');
    });
  });

test('input that starts while a newer state of the working file is read is kept', async ({ browser }, info) => {
  await served(browser, info, async (page, another) => {
    await link(page, info);
    // Another device opens the file, continues and saves it.
    const device = await another();
    const content = await fileText(page);
    await device.evaluate(async (text) => {
      const handle = await (await navigator.storage.getDirectory()).getFileHandle('shared.json', { create: true });
      const writable = await handle.createWritable();
      await writable.write(text);
      await writable.close();
      window.showOpenFilePicker = async () => [handle];
    }, content);
    await go(device, 'portfolio');
    await device.locator('main .page-h').getByRole('button', { name: say(info, /^Importieren/, /^Import/) }).click();
    await device.locator('.pop .menu-i').filter({ hasText: say(info, 'Arbeitsdatei öffnen', 'Open working file') }).click();
    await dialog(device).locator('.btn.pri').last().click();
    await expect(row(device, EXAMPLE)).toHaveCount(1);
    await expect(device.locator('dialog[open]')).toHaveCount(0);
    await device.waitForTimeout(1000);
    await go(device, 'system');
    await device.locator('#si-owner').fill('Other device');
    await expect.poll(() => fileText(device), { timeout: 10_000 }).toContain('Other device');
    const newer = await fileText(device);

    // Here a decision form is open without any input. Coming back to the window starts reading the file.
    await go(page, 'freigabe?t=6');
    await page.locator('main').getByRole('radio', { name: say(info, 'Risiko akzeptieren', 'Accept risk') }).check();
    const by = page.locator('main').getByLabel(say(info, 'Entschieden von', 'Decided by'), { exact: true });
    await expect(by).toHaveValue('');
    await page.evaluate(async (text) => {
      for await (const [, handle] of (await navigator.storage.getDirectory()).entries()) {
        const writable = await handle.createWritable();
        await writable.write(text);
        await writable.close();
      }
      const { getFile } = FileSystemFileHandle.prototype;
      FileSystemFileHandle.prototype.getFile = async function () {
        await new Promise((done) => setTimeout(done, 400));
        return getFile.call(this);
      };
    }, newer);
    await by.focus();
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await page.keyboard.type('Head of Finance', { delay: 40 });
    await expect(page.locator('.save-banner[data-workfile]')).toContainText(say(info, 'liegt ein anderer Stand', 'holds a different state'), { timeout: 15_000 });
    await expect(by).toHaveValue('Head of Finance');
    expect((await docOf(page)).project.owner).not.toBe('Other device');
    expect(await fileText(page), 'the file keeps the newer state').toBe(newer);

    // Without input the newer state is taken over.
    await by.fill('');
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect.poll(async () => (await docOf(page)).project.owner, { timeout: 15_000 }).toBe('Other device');
  });
});

test('undoing a deletion brings the working file back, a cancelled choice of a file keeps the dialog', async ({ browser }, info) => {
  await served(browser, info, async (page) => {
    await link(page, info);
    // The file was written again since it was linked: it is still recognized as the own one afterwards.
    await go(page, 'system');
    await page.locator('#si-owner').fill('Before the deletion');
    await expect.poll(() => fileText(page), { timeout: 10_000 }).toContain('Before the deletion');
    await go(page, 'portfolio');
    await rowMenu(page, EXAMPLE, say(info, 'Löschen', 'Delete'));
    await dialog(page).locator('.dlg-f .btn').last().click();
    await page.locator('.toast').getByRole('button', { name: say(info, 'Rückgängig', 'Undo') }).click();
    await expect(row(page, EXAMPLE)).toContainText(say(info, 'Arbeitsdatei', 'Working file'));
    await row(page, EXAMPLE).locator('.pf-name').click();
    await expect(page).toHaveURL(/uebersicht/);
    await go(page, 'system');
    await page.locator('#si-owner').fill('After the undo');
    await expect.poll(() => fileText(page), { timeout: 10_000 }).toContain('After the undo');

    await page.evaluate(() => {
      window.showSaveFilePicker = async () => {
        throw new DOMException('cancelled', 'AbortError');
      };
    });
    await go(page, 'portfolio');
    await page.locator('main .page-h').getByRole('button', { name: say(info, 'Neues Assessment', 'New assessment'), exact: true }).click();
    await page.locator('#na').fill('Credit check');
    await page.locator('#na').press('Enter');
    await expect(dialog(page).locator('.dlg-f .btn.pri')).toBeEnabled();
    await expect(page.locator('#na')).toHaveValue('Credit check');
  });
});

test('the last export is known in the next window and moves neither date nor backup reminder', async ({ page, context }, info) => {
  await openExample(page, info);
  await saved(page);
  await page.waitForTimeout(3000);
  const changed = () => page.evaluate(() => window.__rkfShell.ctx.store.assessments().find((a) => a.active).updatedAt);
  await reload(page);
  const before = await changed();
  await exportProject(page, info);
  await reload(page);
  expect(await changed()).toBe(before);
  await page.close();
  const next = await context.newPage();
  await openApp(next);
  await menu(next, info, /Vollsicherung/, /full backup/);
  await expect(next.locator('.status-center dl.kv').first()).not.toContainText(say(info, 'noch nie', 'never'));
});

test('a project file that lacks own changes says so and is opened as a new assessment', async ({ page }, info) => {
  const at = (time) => page.clock.setFixedTime(new Date(time));
  await at('2026-12-28T10:00:00');
  await openExample(page, info, 'rechnungsagent', 'system');
  await at('2026-12-28T11:00:00');
  const sent = await exportProject(page, info);
  const choose = async (file) => {
    await menu(page, info, /^Projektdatei importieren/, /^Import project file/);
    await dialog(page).locator('input[type=file]').setInputFiles({ name: 'back.ai-risk-project.json', mimeType: 'application/json', buffer: file });
    await expect(dialog(page).locator('.flow-foot .btn.pri')).toBeEnabled();
  };
  const notice = dialog(page).locator('.flow-warn');
  const other = say(info, 'anderen Stand des geöffneten Assessments', 'another state of the open assessment');
  // Unchanged since the export.
  await choose(sent.bytes);
  await expect(dialog(page).getByRole('radio').first()).toBeChecked();
  await expect(dialog(page)).not.toContainText(other);
  await page.keyboard.press('Escape');

  await at('2026-12-29T10:00:00');
  await page.locator('#si-owner').fill('Changed meanwhile');
  await saved(page);
  await choose(sent.bytes);
  await expect(notice).toContainText(other);
  await expect(dialog(page).getByRole('radio').last()).toBeChecked();
  await expectCleanLayout(page);
  await page.keyboard.press('Escape');

  // Replaced with the file, the assessment holds what the file holds, also in a later window.
  await choose(sent.bytes);
  await dialog(page).getByRole('radio').first().click();
  const backup = dialog(page).getByRole('checkbox');
  if (await backup.isChecked()) await backup.uncheck();
  await dialog(page).locator('.flow-foot .btn.pri').click();
  await expect(page.locator('dialog[open]')).toHaveCount(0);
  await at('2026-12-30T10:00:00');
  await reload(page);
  await choose(sent.bytes);
  await expect(dialog(page)).not.toContainText(other);
  await expect(dialog(page).getByRole('radio').first()).toBeChecked();
  await page.keyboard.press('Escape');

  // Another assessment is no other state of this one.
  await choose(fs.readFileSync(examplePath(info, 'kundenportal')));
  await expect(dialog(page)).not.toContainText(other);
  await expect(dialog(page).getByRole('radio').first()).toBeChecked();
});
