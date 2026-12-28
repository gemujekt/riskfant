// Entry of a new assessment: when the start view appears, the examples, every kind of file, dropping,
// keyboard, and what stays in the portfolio. The files are written by the application itself.
import { docOf, download, examplePath, expect, expectCleanLayout, go, langOf, openApp, reload, say, saved, test, APP_URL } from './helpers.mjs';
import fs from 'node:fs';
import http from 'node:http';
import { APP } from './playwright.config.mjs';
import { buildPortfolioExportPayload } from '../../src/portfolio/export-import.js';

const EXAMPLES = {
  rechnungsagent: ['Autonomer Rechnungs- & Zahlungs-Agent', 'Autonomous Invoicing & Payment Agent'],
  kundenportal: ['KI-Serviceassistent Kundenportal (Energieversorger)', 'AI Service Assistant Customer Portal (Energy Utility)'],
};
const heading = (page, info) => page.getByRole('heading', { level: 1, name: say(info, 'Womit möchten Sie beginnen?', 'How would you like to start?') });
const card = (page, info, id) => page.getByRole('button', { name: say(info, ...EXAMPLES[id]), exact: true });
const dropzone = (page, info) => page.getByRole('button', { name: say(info, /^Vorhandene Datei öffnen/, /^Open an existing file/) });
const portfolio = (page) =>
  page.evaluate(() => window.__rkfShell.ctx.store.assessments().map(({ name, active, doc }) => ({ name, active, threats: Object.keys(doc.assessments || {}).length })));
const hash = (page) => page.evaluate(() => location.hash);
const menu = async (page, info, de, en) => {
  await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
  await page.getByRole('menuitem', { name: say(info, de, en) }).click();
};
/** Chooses files in the file window of the start view. */
async function choose(page, info, files) {
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), dropzone(page, info).click()]);
  await chooser.setFiles(files);
}
const asFile = (name, content) => ({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
async function openedExample(page, info, id) {
  await expect(page.getByRole('heading', { level: 1, name: say(info, ...EXAMPLES[id]) })).toBeVisible({ timeout: 30_000 });
  await expect.poll(() => hash(page)).toBe('#/uebersicht');
}

// Files the application writes for the example, once per worker.
let written = null;
async function writtenFiles(browser, info) {
  if (written) return written;
  const context = await browser.newContext({ locale: info.project.use.locale, acceptDownloads: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await openApp(page);
  await card(page, info, 'rechnungsagent').click();
  await openedExample(page, info, 'rechnungsagent');
  await saved(page);
  const out = {};
  out.project = await download(page, () => menu(page, info, /^Projektdatei exportieren/, /^Export project file/));
  const pack = async (encrypted) => {
    await menu(page, info, /^Assessment-Paket exportieren/, /^Export assessment package/);
    const dialog = page.getByRole('dialog');
    if (encrypted) await dialog.locator('input[name=pkg-fmt][value=vault]').check();
    const files = [];
    page.on('download', (d) => files.push(d));
    await dialog.getByRole('button', { name: say(info, 'Ausgewählte Module exportieren', 'Export selected modules') }).click();
    await expect.poll(() => files.length, { timeout: 30_000 }).toBe(encrypted ? 2 : 1);
    page.removeAllListeners('download');
    const read = [];
    for (const d of files) read.push({ name: d.suggestedFilename(), bytes: fs.readFileSync(await d.path()) });
    await dialog.locator('.flow-foot .btn').first().click();
    return read;
  };
  [out.package] = await pack(false);
  const pair = await pack(true);
  out.key = pair.find((f) => f.bytes.includes('vault-private-key'));
  out.vault = pair.find((f) => f !== out.key);
  await go(page, 'export');
  const full = page.locator('.xc-card').filter({ has: page.getByRole('heading', { name: say(info, 'Gesamtexport (JSON)', 'Full export (JSON)') }) });
  out.combined = await download(page, () => full.locator('.xc-actions .btn').first().click());
  await menu(page, info, /Vollsicherung/, /full backup/);
  out.backup = await download(page, () => page.getByRole('dialog').getByRole('button', { name: say(info, /^Vollsicherung/, /^(Download )?full backup/i) }).first().click());
  await page.getByRole('dialog').locator('.dlg-h .btn').click();
  await menu(page, info, /^Sichern & Wiederherstellen/, /^Back up & restore/);
  out.raw = await download(page, () => page.getByRole('dialog').getByRole('button', { name: say(info, /^Notfallsicherung/, /emergency backup/i) }).click());
  // The export of a single portfolio project, built by the exporter from the state in the package.
  const { snapshot } = JSON.parse(out.package.bytes.toString('utf8')).compat;
  const single = await buildPortfolioExportPayload({ name: say(info, ...EXAMPLES.rechnungsagent) }, snapshot);
  out.portfolio = { name: 'portfolio-project.json', bytes: Buffer.from(JSON.stringify(single)) };
  await context.close();
  written = out;
  return out;
}
const upload = (file) => ({ name: file.name, mimeType: 'application/json', buffer: file.bytes });

test('the first start opens the start view, with the way to the system profile', async ({ page }, info) => {
  await openApp(page);
  await expect(heading(page, info)).toBeVisible();
  await expect(page).toHaveTitle(say(info, 'Neues Assessment | riskfant', 'New assessment | riskfant'));
  await expect(page.getByRole('listitem').filter({ hasText: say(info, /Schritt \d von 5/, /Step \d of 5/) })).toHaveCount(5);
  // Looking at the overview enters nothing; the start view stays available.
  await go(page, 'uebersicht');
  expect(await hash(page)).toBe('#/uebersicht');
  await page.goBack();
  await expect(heading(page, info)).toBeFocused();
  await page.getByRole('button', { name: say(info, 'Systemprofil ausfüllen', 'Fill in the system profile') }).click();
  await expect(page.getByRole('heading', { level: 1, name: say(info, 'Systeminfo', 'System info') })).toBeVisible();
  expect(await portfolio(page)).toHaveLength(1);
});

test('the start view ends with the first input and a new window opens the overview', async ({ page, context }, info) => {
  await openApp(page);
  await go(page, 'system');
  await page.evaluate(() => window.__rkfShell.ctx.store.set('project.name', 'Credit check'));
  await go(page, 'start');
  await expect(heading(page, info)).toBeVisible();
  await page.evaluate(() => window.__rkfShell.ctx.store.set('project.owner', 'IT'));
  await saved(page);
  await page.evaluate(() => (location.hash = '#/system'));
  await page.evaluate(() => (location.hash = '#/start'));
  await expect.poll(() => hash(page)).toBe('#/uebersicht');
  await expect(page.getByRole('heading', { level: 1, name: 'Credit check' })).toBeVisible();
  await reload(page);
  expect(await hash(page)).toBe('#/uebersicht');
  const other = await context.newPage();
  await page.close();
  await other.goto(APP_URL);
  await expect(other.getByRole('heading', { level: 1, name: 'Credit check' })).toBeVisible({ timeout: 30_000 });
});

for (const id of Object.keys(EXAMPLES))
  test(`example ${id}: complete, marked as fictional, nothing left over`, async ({ page }, info) => {
    await openApp(page);
    await card(page, info, id).click();
    await openedExample(page, info, id);
    await expect(page.locator('main')).toContainText(say(info, 'Fiktives Lernbeispiel', 'Fictional learning example'));
    await expect(page.locator('.toast').filter({ hasText: say(info, ...EXAMPLES[id]) })).toBeVisible();
    await expect.poll(() => portfolio(page)).toHaveLength(1);
    const doc = await reload(page);
    const [item] = await portfolio(page);
    expect(item.name).toContain(say(info, ...EXAMPLES[id]));
    expect(doc.project.description).toMatch(say(info, /^Fiktives Beispiel\./, /^Fictional example\./));
    expect(Object.values(doc.assessments).every((a) => typeof a.relevant === 'boolean')).toBe(true);
    // Every step of the navigation with a progress of its own is done, except what follows the assessment.
    for (const route of ['system', 'risiko/bedrohungen', 'risiko/auswertung', 'kivo/einstufung', 'dsgvo/bericht'])
      await expect(page.locator(`.rail-item[href="#/${route}"] .sti`), route).toHaveClass(/\bdone\b/);
    // The start view does not come back for a filled assessment.
    await page.evaluate(() => (location.hash = '#/start'));
    await expect.poll(() => hash(page)).toBe('#/uebersicht');
  });

// Content of an example as its project file holds it, and of a stored document.
const contentOf = (doc) => ({
  ratings: Object.keys(doc.assessments || {}).length,
  measures: doc.measures?.items?.length || 0,
  gdpr: Object.keys(doc.gdpr?.answers || {}).length,
});
const exampleContent = (info, id) => contentOf(JSON.parse(fs.readFileSync(examplePath(info, id), 'utf8')));
/**
 * The interface completes a loaded document once, 800 ms after the load. Here that write waits and runs
 * at the worst moment: the next assessment is selected in the storage, the previous one still shown.
 * Returns how many of these writes ran during a switch.
 */
async function lateWritesDuringSwitch(page) {
  await page.addInitScript(() => {
    const later = window.setTimeout;
    const held = [];
    window.__ran = 0;
    window.setTimeout = (fn, ms, ...args) => (ms === 800 ? held.push(() => fn(...args)) && 0 : later(fn, ms, ...args));
    let runtime;
    Object.defineProperty(window, '__rkfCustomizationRuntime', {
      get: () => runtime,
      set(value) {
        runtime = Object.fromEntries(Object.getOwnPropertyNames(value).map((k) => [k, value[k]]));
        runtime.rehydrateCurrentAssessmentSnapshot = async (...args) => {
          window.__ran += held.length;
          for (const fn of held.splice(0)) fn();
          await new Promise((r) => later(r, 100));
          return value.rehydrateCurrentAssessmentSnapshot(...args);
        };
      },
    });
  });
  return () => page.evaluate(() => window.__ran);
}
/** Content of every stored assessment by name, each one opened and read back after a reload. */
async function storedContent(page) {
  await reload(page);
  const ids = await page.evaluate(() => window.__rkfShell.ctx.store.assessments().map((a) => a.id));
  const out = {};
  for (const id of ids) {
    expect((await page.evaluate((i) => window.__rkfShell.ctx.store.openAssessmentNow(i), id)).ok).toBe(true);
    const doc = await docOf(page);
    out[doc.project.name.replace(/^[^,]+, /, '')] = contentOf(doc);
  }
  return out;
}

for (const late of [false, true])
  test(`an example opened at once keeps its content${late ? ', also with a late write' : ''}`, async ({ page }, info) => {
    const ran = late ? await lateWritesDuringSwitch(page) : null;
    // The click falls into the moment the card appears.
    await page.addInitScript(() => {
      new MutationObserver((_, observer) => {
        const card = document.querySelector('.st-examples .tile-btn');
        if (!card) return;
        observer.disconnect();
        card.click();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto(APP_URL);
    await openedExample(page, info, 'rechnungsagent');
    if (late) expect(await ran(), 'a write ran during the switch').toBeGreaterThan(0);
    const expected = exampleContent(info, 'rechnungsagent');
    await expect.poll(async () => contentOf(await docOf(page))).toEqual(expected);
    expect(contentOf(await reload(page))).toEqual(expected);
    expect(await portfolio(page)).toHaveLength(1);
  });

test('two examples opened right after each other are both complete', async ({ page }, info) => {
  const ran = await lateWritesDuringSwitch(page);
  await openApp(page);
  await card(page, info, 'rechnungsagent').click();
  await openedExample(page, info, 'rechnungsagent');
  await menu(page, info, /^Neues Assessment/, /^New assessment/);
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Ohne Sicherung weiter', 'Continue without backup') }).click();
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Neues Assessment starten', 'Start new assessment') }).click();
  await card(page, info, 'kundenportal').click();
  await openedExample(page, info, 'kundenportal');
  expect(await ran(), 'writes ran during the switches').toBeGreaterThan(1);
  await expect.poll(() => portfolio(page)).toHaveLength(2);
  // The empty assessment in between leaves the storage right after the second example is open.
  await expect.poll(() => storedContent(page)).toEqual(
    Object.fromEntries(Object.keys(EXAMPLES).map((id) => [say(info, ...EXAMPLES[id]), exampleContent(info, id)])),
  );
});

test('an example and a package open again when the browser lost localStorage', async ({ page, browser }, info) => {
  test.slow();
  // As after a crash in the first seconds: the browser writes localStorage to disk later than the database.
  const losesLocalStorage = async (where) => {
    await expect.poll(async () => (await portfolio(where)).length).toBe(1);
    // The empty assessment has left the storage as well.
    await where.evaluate(() => window.__rkfShell.ctx.store.confirmed());
    const before = await docOf(where);
    // Before the next start, not in the running page: that one writes to localStorage when it is left.
    await where.addInitScript(() => localStorage.clear());
    await where.reload();
    // The page that keeps the storage locked has a heading as well, but no portfolio.
    await expect.poll(() => where.evaluate(() => Boolean(window.__rkfShell)), { timeout: 30_000 }).toBe(true);
    expect(contentOf(await docOf(where))).toEqual(contentOf(before));
    expect(await portfolio(where)).toHaveLength(1);
  };
  await openApp(page);
  await card(page, info, 'rechnungsagent').click();
  await openedExample(page, info, 'rechnungsagent');
  await losesLocalStorage(page);
  expect(contentOf(await docOf(page))).toEqual(exampleContent(info, 'rechnungsagent'));

  const files = await writtenFiles(browser, info);
  const context = await browser.newContext({ locale: info.project.use.locale });
  const second = await context.newPage();
  await openApp(second);
  await choose(second, info, upload(files.package));
  await importPackage(second, info);
  await losesLocalStorage(second);
  await context.close();
});

/** Lets the next `times` attempts to open an assessment fail after it was stored. */
const failOpening = (page, times) =>
  page.evaluate((n) => {
    window.__original ||= window.__rkfCustomizationRuntime;
    const original = window.__original;
    let left = n;
    const copy = Object.fromEntries(Object.getOwnPropertyNames(original).map((k) => [k, original[k]]));
    copy.rehydrateCurrentAssessmentSnapshot = async (...args) => {
      if (left > 0) {
        left -= 1;
        throw new Error('risk model not installed');
      }
      return original.rehydrateCurrentAssessmentSnapshot(...args);
    };
    window.__rkfCustomizationRuntime = copy;
  }, times);

test('an example that is stored but does not open leaves everything as it was', async ({ page }, info) => {
  await openApp(page);
  // The completed first document is written 800 ms after the load; from then on its id is fixed.
  await page.waitForTimeout(1200);
  await saved(page);
  const before = await docOf(page);
  await failOpening(page, 1000);
  await card(page, info, 'rechnungsagent').click();
  await expect(page.locator('main').getByRole('alert')).toContainText(say(info, 'Das Beispiel konnte nicht geöffnet werden', 'The example could not be opened'));
  await expect(heading(page, info)).toBeVisible();
  await expect.poll(() => portfolio(page)).toHaveLength(1);
  expect(await docOf(page)).toEqual(before);
  await failOpening(page, 0);
  await card(page, info, 'rechnungsagent').click();
  await openedExample(page, info, 'rechnungsagent');
  await expect.poll(() => portfolio(page)).toHaveLength(1);
  expect(contentOf(await reload(page))).toEqual(exampleContent(info, 'rechnungsagent'));
});

test('an example opens at the second attempt when the first one fails', async ({ page }, info) => {
  await openApp(page);
  await failOpening(page, 1);
  await card(page, info, 'kundenportal').click();
  await openedExample(page, info, 'kundenportal');
  await expect.poll(() => portfolio(page)).toHaveLength(1);
  expect(contentOf(await reload(page))).toEqual(exampleContent(info, 'kundenportal'));
});

test('a new assessment that does not open keeps the current one and its view', async ({ page }, info) => {
  await openApp(page);
  await card(page, info, 'kundenportal').click();
  await openedExample(page, info, 'kundenportal');
  await go(page, 'system');
  await failOpening(page, 1000);
  await menu(page, info, /^Neues Assessment/, /^New assessment/);
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Ohne Sicherung weiter', 'Continue without backup') }).click();
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Neues Assessment starten', 'Start new assessment') }).click();
  await expect.poll(() => portfolio(page)).toHaveLength(2);
  await page.waitForTimeout(1500);
  expect(await hash(page)).toBe('#/system');
  expect(contentOf(await docOf(page))).toEqual(exampleContent(info, 'kundenportal'));
});

test('an example opened twice gets a name of its own and can be deleted', async ({ page }, info) => {
  await openApp(page);
  await card(page, info, 'kundenportal').click();
  await openedExample(page, info, 'kundenportal');
  await menu(page, info, /^Neues Assessment/, /^New assessment/);
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Ohne Sicherung weiter', 'Continue without backup') }).click();
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Neues Assessment starten', 'Start new assessment') }).click();
  await expect(heading(page, info)).toBeVisible();
  expect(await portfolio(page)).toHaveLength(2);
  await card(page, info, 'kundenportal').click();
  await expect(page.getByRole('heading', { level: 1, name: `${say(info, ...EXAMPLES.kundenportal)} (2)` })).toBeVisible({ timeout: 30_000 });
  await expect.poll(async () => (await portfolio(page)).map((a) => a.threats > 0)).toEqual([true, true]);
});

test('existing assessments stay as they are, a named one is never removed', async ({ page }, info) => {
  await openApp(page);
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    store.set('project.name', 'Credit check');
    store.set('project.owner', 'IT');
  });
  await saved(page);
  const before = await docOf(page);
  const start = async (name) => {
    await menu(page, info, /^Neues Assessment/, /^New assessment/);
    const skip = page.getByRole('dialog').getByRole('button', { name: say(info, 'Ohne Sicherung weiter', 'Continue without backup') });
    const field = page.locator('#new-analysis-name');
    await expect(skip.or(field)).toBeVisible();
    if (await skip.isVisible()) await skip.click();
    if (name) await field.fill(name);
    await page.getByRole('dialog').getByRole('button', { name: say(info, 'Neues Assessment starten', 'Start new assessment') }).click();
    await expect.poll(() => hash(page)).toBe(name ? '#/system' : '#/start');
  };
  await start('Archive search');
  await go(page, 'start');
  await card(page, info, 'rechnungsagent').click();
  await openedExample(page, info, 'rechnungsagent');
  await saved(page);
  const names = (await portfolio(page)).map((a) => a.name);
  expect(names).toHaveLength(3);
  expect(names).toEqual(expect.arrayContaining(['Credit check', 'Archive search']));
  const stored = await page.evaluate(() => window.__rkfShell.ctx.store.assessments().find((a) => a.name === 'Credit check').doc);
  for (const part of ['project', 'system', 'assessments', 'measures', 'euAiAct', 'versioning']) expect(stored[part], part).toEqual(before[part]);
});

test('"New assessment" on an untouched assessment creates no second one', async ({ page }, info) => {
  await openApp(page);
  await go(page, 'risiko/bedrohungen');
  await menu(page, info, /^Neues Assessment/, /^New assessment/);
  await expect(heading(page, info)).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await portfolio(page)).toHaveLength(1);
});

test('after the stored state was deleted the start view opens again', async ({ page }, info) => {
  await openApp(page);
  await card(page, info, 'rechnungsagent').click();
  await openedExample(page, info, 'rechnungsagent');
  await menu(page, info, /^Automatisch gespeicherten Stand löschen/, /^Delete automatically saved state/);
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Endgültig löschen', 'Delete permanently') }).click();
  await expect(heading(page, info)).toBeVisible();
});

test('the example follows the language of the interface', async ({ page }, info) => {
  await openApp(page);
  const other = langOf(info) === 'de' ? 'en' : 'de';
  await page.getByRole('button', { name: say(info, 'Sprache', 'Language'), exact: true }).click();
  await page.getByRole('menuitemradio', { name: other === 'en' ? /^English/ : /^Deutsch/ }).click();
  const title = (names) => names[other === 'de' ? 0 : 1];
  await expect(page.getByRole('heading', { level: 1, name: title(['Womit möchten Sie beginnen?', 'How would you like to start?']) })).toBeVisible({ timeout: 30_000 });
  await page.getByRole('button', { name: title(EXAMPLES.rechnungsagent), exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: title(EXAMPLES.rechnungsagent) })).toBeVisible({ timeout: 30_000 });
  // The first assessment was named in the other language and is still recognized as unnamed.
  await expect.poll(() => portfolio(page)).toHaveLength(1);
});

test('everything works with the keyboard', async ({ page }, info) => {
  await openApp(page);
  const reach = async (target) => {
    for (let i = 0; i < 6 && !(await target.evaluate((el) => el === document.activeElement)); i += 1) await page.keyboard.press('Tab');
    await expect(target).toBeFocused();
  };
  // The skip link leads past navigation and header.
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await reach(page.getByRole('button', { name: say(info, 'Systemprofil ausfüllen', 'Fill in the system profile') }));
  await reach(dropzone(page, info));
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Enter')]);
  await chooser.setFiles(asFile('note.json', '{"hello":"world"}'));
  await expect(page.getByRole('alert')).toBeVisible();
  await expect(dropzone(page, info)).toBeFocused();
  await reach(card(page, info, 'rechnungsagent'));
  await reach(card(page, info, 'kundenportal'));
  await page.keyboard.press('Space');
  await openedExample(page, info, 'kundenportal');
});

test('files that do not open are explained and change nothing', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  const before = await docOf(page);
  const cases = [
    [asFile('note.json', '{"hello":"world"}'), /erkennt diese Datei nicht/, /does not recognize this file/],
    [asFile('empty.json', ''), /Datei ist leer/, /file is empty/],
    [asFile('half.ai-risk-project.json', files.project.bytes.subarray(0, 5000)), /lässt sich nicht lesen/, /cannot be read/],
    [asFile('Report 2026-12-27.pdf', '%PDF-1.7'), /Berichte und Tabellen/, /Reports and tables/],
    [asFile('evidence.zip', 'PK\u0003\u0004'), /ZIP-Archiv/, /ZIP archive/],
    [upload(files.key), /Schlüsseldatei/, /key file/],
    [asFile('catalog.json', '{"threats":[{"id":"T-001","name":"x"}]}'), /Katalog importieren/, /Import catalog/],
    [asFile('gdpr.json', '{"exportType":"dsgvo-state"}'), /Statusdatei einlesen/, /Import status file/],
    [asFile('SBOM.cdx.json', '{"bomFormat":"CycloneDX"}'), /Lieferkettennachweis/, /supply-chain evidence/],
  ];
  for (const [file, de, en] of cases) {
    await choose(page, info, file);
    const alert = page.getByRole('alert');
    await expect(alert).toContainText(say(info, de, en));
    await expect(alert).toContainText(file.name);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
  await choose(page, info, asFile('Report.pdf', '%PDF-1.7'));
  const ending = page.getByRole('alert').getByText('.ai-risk-project.json', { exact: true });
  await expect(ending).toBeVisible();
  expect(await ending.evaluate((el) => el.getClientRects().length), 'the ending stays on one line').toBe(1);
  await expectCleanLayout(page);
  expect(await docOf(page)).toEqual(before);
  expect(await portfolio(page)).toHaveLength(1);
});

test('a project file, also a second download of it, replaces the empty assessment', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  await choose(page, info, { ...upload(files.project), name: files.project.name.replace('.json', ' (1).json') });
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(say(info, ...EXAMPLES.rechnungsagent));
  await expect(dialog.getByRole('checkbox')).not.toBeChecked();
  await dialog.locator('.flow-foot .btn.pri').click();
  await openedExample(page, info, 'rechnungsagent');
  await saved(page);
  expect((await portfolio(page)).map((a) => a.threats > 0)).toEqual([true]);
});

test('files are recognized by their content, whatever their name', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  await choose(page, info, { ...upload(files.project), name: 'copy from mail.json' });
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.flow-foot .btn.pri')).toBeEnabled();
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await choose(page, info, { ...upload(files.package), name: 'package.txt' });
  await expect(dialog).toContainText(say(info, 'SHA-256 geprüft', 'SHA-256 verified'));
  await expect(dialog.getByRole('alert')).toHaveCount(0);
  expect(await portfolio(page)).toHaveLength(1);
});

test('from the project menu the dialogs offer the backup as before', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  await menu(page, info, /^Projektdatei importieren/, /^Import project file/);
  await expect(page.getByRole('dialog').getByRole('checkbox')).toBeChecked();
  await page.keyboard.press('Escape');
  await menu(page, info, /^Gesamtexport \(JSON\) importieren/, /^Import full export/);
  await page.locator('#cj-in').setInputFiles(upload(files.combined));
  await expect(page.getByRole('dialog').last().getByRole('button', { name: say(info, 'Sichern und importieren', 'Back up and import') })).toBeVisible();
});

test('project file as a new assessment leaves no empty one behind', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  await choose(page, info, upload(files.project));
  const dialog = page.getByRole('dialog');
  await dialog.getByText(say(info, 'Als neues Assessment anlegen', 'Create as new assessment')).click();
  await dialog.locator('.flow-foot .btn.pri').click();
  await openedExample(page, info, 'rechnungsagent');
  await expect.poll(async () => (await portfolio(page)).map((a) => a.threats > 0)).toEqual([true]);
});

test('a changed project file is refused in its dialog, cancelling keeps everything', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  const changed = files.project.bytes.toString('utf8').replace('"production"', '"development"');
  await openApp(page);
  await choose(page, info, asFile('changed.ai-risk-project.json', changed));
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('alert')).toContainText(say(info, /Integritätsprüfung/, /integrity check/));
  await expect(dialog.locator('.flow-foot .btn.pri')).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(heading(page, info)).toBeVisible();
  expect(await portfolio(page)).toHaveLength(1);
});

test('full export replaces the empty assessment without a backup of nothing', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  await choose(page, info, upload(files.combined));
  const dialog = page.getByRole('dialog').last();
  await expect(dialog).toContainText(say(info, 'Offene Daten ersetzen?', 'Replace open data?'));
  await expect(dialog.getByRole('button', { name: say(info, 'Sichern und importieren', 'Back up and import') })).toHaveCount(0);
  await dialog.getByRole('button', { name: say(info, 'Ersetzen', 'Replace'), exact: true }).click();
  await openedExample(page, info, 'rechnungsagent');
  await expect.poll(async () => (await portfolio(page)).map((a) => a.threats > 0)).toEqual([true]);
});

test('a package opens in its import dialog', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  await choose(page, info, upload(files.package));
  await importPackage(page, info);
});

test('an encrypted file asks for its key file', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  await choose(page, info, upload(files.vault));
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(files.vault.name);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    dialog.getByRole('button', { name: say(info, 'Schlüsseldatei auswählen', 'Choose key file') }).first().click(),
  ]);
  await chooser.setFiles(upload(files.key));
  await importPackage(page, info);
});
async function importPackage(page, info) {
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.wiz-report')).toBeVisible({ timeout: 30_000 });
  await expectCleanLayout(page);
  await dialog.locator('[data-mode=browser]').click();
  await openedExample(page, info, 'rechnungsagent');
  await expect.poll(async () => (await portfolio(page)).map((a) => a.threats > 0)).toEqual([true]);
}

for (const [kind, label] of [['backup', 'full backup'], ['raw', 'emergency backup'], ['portfolio', 'portfolio project export']])
  test(`${label} opens with the file already chosen`, async ({ page, browser }, info) => {
    test.slow();
    const files = await writtenFiles(browser, info);
    await openApp(page);
    await choose(page, info, upload(files[kind]));
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(files[kind].name);
    const records = dialog.getByRole('radio');
    await expect(records.first()).toBeVisible({ timeout: 30_000 });
    // A single record is chosen already; with several the person decides.
    if ((await records.count()) === 1) await expect(records).toBeChecked();
    else {
      expect(kind).toBe('raw');
      await expect(dialog.getByRole('radio', { checked: true })).toHaveCount(0);
      // The emergency backup lists earlier states as well, the latest one first.
      await dialog.getByRole('radio', { name: say(info, ...EXAMPLES.rechnungsagent) }).first().check();
    }
    const confirm = dialog.getByRole('checkbox');
    await confirm.check();
    await dialog.locator('.flow-apply .btn.pri').click();
    await dialog.locator('.flow-result .btn.pri').click();
    await openedExample(page, info, 'rechnungsagent');
    await expect.poll(async () => (await portfolio(page)).map((a) => a.threats > 0)).toEqual([true]);
  });

test('a new assessment with a name of its own begins with the system info', async ({ page }, info) => {
  await openApp(page);
  await card(page, info, 'kundenportal').click();
  await openedExample(page, info, 'kundenportal');
  await go(page, 'portfolio');
  await page.locator('main').getByRole('button', { name: say(info, 'Neues Assessment', 'New assessment'), exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input.input').first().fill('Credit check');
  await dialog.getByRole('button', { name: say(info, /^Nur in diesem Browser/, /^Only in this browser/) }).click();
  await dialog.locator('.dlg-f .btn.pri').click();
  await expect.poll(() => hash(page)).toBe('#/system');
  expect((await portfolio(page)).find((a) => a.active).name).toBe('Credit check');
});

test('with a portfolio profile and another risk model the example keeps the standard model', async ({ page }, info) => {
  await openApp(page);
  await go(page, 'portfolio');
  await page.getByRole('button', { name: say(info, 'Individualisierung', 'Customization') }).click();
  const template = await download(page, () => page.locator('.cust-dlg').getByRole('button', { name: say(info, 'JSON-Vorlage speichern', 'Save JSON template') }).click());
  const profile = JSON.parse(template.text);
  profile.riskConfiguration.presetId = 'iso-3x3';
  profile.controls = [];
  await page.locator('#rkf-customization-file-input').setInputFiles(asFile('profile.json', JSON.stringify(profile)));
  await page.locator('.cust-dlg').getByRole('button', { name: say(info, 'Datei vorprüfen', 'Validate file') }).click();
  await page.locator('.cust-dlg').getByRole('button', { name: say(info, 'Als Portfolio-Profil übernehmen', 'Set as portfolio profile') }).click();
  await expect(page.locator('.cust-dlg')).toContainText(say(info, 'Aktives Portfolio-Profil', 'Active portfolio profile'));
  await page.keyboard.press('Escape');
  const model = () => page.evaluate(() => window.__rkfShell.ctx.store.doc.riskModel?.id);
  // The first assessment is filled, so the next one is created with the profile of the portfolio.
  await page.evaluate(() => window.__rkfShell.ctx.store.set('project.owner', 'IT'));
  await menu(page, info, /^Neues Assessment/, /^New assessment/);
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Ohne Sicherung weiter', 'Continue without backup') }).click();
  await page.getByRole('dialog').getByRole('button', { name: say(info, 'Neues Assessment starten', 'Start new assessment') }).click();
  await expect(heading(page, info)).toBeVisible();
  await expect.poll(model).toBe('iso-3x3');
  await choose(page, info, asFile('proposals.json', '{"format":"riskfant-proposals"}'));
  await expect(page.getByRole('alert')).toContainText(say(info, /Standardmodell/, /standard risk model/));
  await card(page, info, 'rechnungsagent').click();
  await openedExample(page, info, 'rechnungsagent');
  expect(await model()).toBe('riskfant-default');
  // The profile came from the portfolio, so the empty assessment is not kept for it.
  await expect.poll(async () => (await portfolio(page)).map((a) => a.threats > 0)).toEqual([false, true]);
});

test('an assessment with a catalog of its own starts here and is kept', async ({ page }, info) => {
  const { threats, ...catalog } = JSON.parse(fs.readFileSync(new URL('../../src/data/threats/catalog.json', import.meta.url), 'utf8'));
  await openApp(page);
  await page.evaluate((own) => window.__rkfShell.ctx.store.set('threatCatalog', own), { ...catalog, catalogId: 'own.catalog', version: '1.0', threats: threats.slice(0, 5) });
  await saved(page);
  await go(page, 'start');
  await expect(heading(page, info)).toBeVisible();
  await card(page, info, 'kundenportal').click();
  await openedExample(page, info, 'kundenportal');
  await saved(page);
  expect((await portfolio(page)).map((a) => a.threats > 0)).toEqual([false, true]);
  expect((await docOf(page)).threatCatalog).toBeFalsy();
});

test('a new assessment with a working file and a name begins with the system info', async ({ browser }, info) => {
  // The browser hands out file handles only to a page from a server, so this one is served locally.
  const server = http.createServer((_, res) => res.setHeader('content-type', 'text/html').end(fs.readFileSync(APP)));
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  const context = await browser.newContext({ locale: info.project.use.locale });
  try {
    const page = await context.newPage();
    await page.addInitScript(() => {
      window.showSaveFilePicker = async ({ suggestedName }) =>
        (await navigator.storage.getDirectory()).getFileHandle(suggestedName, { create: true });
    });
    await page.goto(`http://localhost:${server.address().port}/`);
    await card(page, info, 'kundenportal').click();
    await openedExample(page, info, 'kundenportal');
    await go(page, 'portfolio');
    await page.locator('main').getByRole('button', { name: say(info, 'Neues Assessment', 'New assessment'), exact: true }).click();
    await page.locator('#na').fill('Credit check');
    await page.getByRole('dialog').locator('.dlg-f .btn.pri').click();
    await expect.poll(() => hash(page), { timeout: 30_000 }).toBe('#/system');
    expect((await portfolio(page)).find((a) => a.active).name).toBe('Credit check');
  } finally {
    await context.close();
    server.close();
  }
});

test('AI proposals open as an assessment of their own', async ({ page }, info) => {
  const file = fs.readFileSync(new URL('../../open-core/examples/kundenservice-assistent/kundenservice-assistent.riskfant-proposals.json', import.meta.url));
  await openApp(page);
  await choose(page, info, asFile('proposals.json', file));
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-ai=result]')).toContainText('proposals.json');
  await expectCleanLayout(page);
  await dialog.locator('.dlg-f .btn.pri').click();
  await expect.poll(() => hash(page)).toBe('#/risiko/bedrohungen');
  await expect.poll(async () => (await portfolio(page)).map((a) => a.name)).toEqual([JSON.parse(file).system.name]);
});

test('files can be dropped anywhere on the start view', async ({ page, browser }, info) => {
  test.slow();
  const files = await writtenFiles(browser, info);
  await openApp(page);
  const drop = async (list, target = 'main h1') => {
    const data = await page.evaluateHandle((items) => {
      const transfer = new DataTransfer();
      for (const { name, text } of items) transfer.items.add(new File([text], name, { type: 'application/json' }));
      return transfer;
    }, list);
    await page.dispatchEvent(target, 'dragover', { dataTransfer: data });
    await expect(dropzone(page, info)).toHaveClass(/\bon\b/);
    await page.dispatchEvent(target, 'drop', { dataTransfer: data });
    await expect(dropzone(page, info)).not.toHaveClass(/\bon\b/);
  };
  await drop([{ name: 'a.json', text: '{}' }, { name: 'b.json', text: '{}' }]);
  await expect(page.getByRole('alert')).toContainText(say(info, /nur eine Datei/, /Only one file/));
  await drop([{ name: 'a.json', text: '{}' }]);
  await expect(page.getByRole('alert')).toContainText('a.json');
  await drop([{ name: files.project.name, text: files.project.bytes.toString('utf8') }], '.st-drop');
  await expect(page.getByRole('dialog')).toContainText(say(info, ...EXAMPLES.rechnungsagent));
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('layout in every width @dark', async ({ page }, info) => {
  await openApp(page);
  await expectCleanLayout(page);
  await choose(page, info, asFile('a file with a rather long name that does not fit into one line of the panel.json', '{}'));
  await expect(page.getByRole('alert')).toBeVisible();
  await expectCleanLayout(page);
});
