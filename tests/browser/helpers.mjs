// Shared helpers of the browser tests. Every test starts with an empty browser profile and fails on any
// page error, console error or network request.
import { test as base, expect } from '@playwright/test';
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { APP } from './playwright.config.mjs';

export { expect };
export const APP_URL = pathToFileURL(APP).href;
export const test = base.extend({
  page: async ({ page }, use) => {
    const problems = [];
    page.on('pageerror', (e) => problems.push(`page error: ${e.message}`));
    page.on('console', (m) => m.type() === 'error' && problems.push(`console error: ${m.text()}`));
    page.on('request', (r) => /^https?:/.test(r.url()) && problems.push(`request: ${r.url()}`));
    // The reminder of a backup comes with a jump of the clock. It is taken away without a click, which
    // would move the focus and does not reach it behind a dialog.
    await page.addLocatorHandler(page.locator('.remind-card'), (card) => card.evaluate((e) => e.remove()));
    await use(page);
    expect(problems, 'no page errors, console errors or requests').toEqual([]);
  },
});

/** Language of the running project: 'de' or 'en'. */
export const langOf = (info) => (String(info.project.use.locale).startsWith('de') ? 'de' : 'en');
/** Picks the text of the running language: say(info, 'Weiter', 'Next'). */
export const say = (info, de, en) => (langOf(info) === 'de' ? de : en);

export async function openApp(page, route = '') {
  await page.goto(APP_URL + (route ? `#/${route}` : ''));
  await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
}
/** Changes the view the way a link does and waits for its heading. */
export async function go(page, route) {
  await page.evaluate((r) => (location.hash = `#/${r}`), route);
  await expect(page.locator('main h1').first()).toBeVisible();
}
/** The open assessment document (read only). */
export const docOf = (page) => page.evaluate(() => JSON.parse(JSON.stringify(window.__rkfShell.ctx.store.doc)));
/** Waits until every change is stored. */
export const saved = (page) => page.evaluate(() => window.__rkfShell.ctx.store.flush());

/** Path of an example project file in the running language: 'rechnungsagent' or 'kundenportal'. */
export const examplePath = (info, name) =>
  fileURLToPath(new URL(`../../src/data/examples/${name}.${langOf(info)}.json`, import.meta.url));

/** Imports a project file through the dialog of the project menu, as a new assessment. */
export async function importProject(page, info, file) {
  await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
  await page.getByRole('menuitem', { name: say(info, /^Projektdatei importieren/, /^Import project file/) }).click();
  const dialog = page.getByRole('dialog');
  // The dialog accepts the ending of project files only; the examples in src/ are plain .json.
  const name = file.split('/').pop().replace(/(\.ai-risk-project)?\.json$/, '.ai-risk-project.json');
  await dialog
    .locator('input[type=file]')
    .setInputFiles({ name, mimeType: 'application/json', buffer: fs.readFileSync(file) });
  await dialog.getByText(say(info, 'Als neues Assessment anlegen', 'Create as new assessment')).click();
  const backup = dialog.getByRole('checkbox');
  if (await backup.isChecked()) await backup.uncheck();
  await dialog.locator('.flow-foot .btn.pri').click();
  await expect(dialog).toHaveCount(0, { timeout: 20_000 });
}
/** Opens the application with one of the two complete, fictional examples. */
export async function openExample(page, info, name = 'rechnungsagent', route = 'uebersicht') {
  await openApp(page);
  await importProject(page, info, examplePath(info, name));
  await go(page, route);
}

/** Id of the open assessment. */
export const activeId = (page) => page.evaluate(() => window.__rkfShell.ctx.store.activeId);
/** Opens an assessment of the portfolio; without an id a copy of the open one. Returns its id. */
export async function openAssessment(page, id = null) {
  const opened = await page.evaluate(async (known) => {
    const { store } = window.__rkfShell.ctx;
    if (known) return (await store.openAssessmentNow(known)).ok && known;
    const { project: _project, ...doc } = JSON.parse(JSON.stringify(store.doc));
    const made = store.createAssessment({ name: 'Second', doc });
    return (await store.created(made)).ok && made;
  }, id);
  expect(await activeId(page)).toBe(opened);
  return opened;
}

/** Reloads the page and returns the stored document. */
export async function reload(page) {
  await saved(page);
  await page.reload();
  await expect(page.locator('main h1').first()).toBeVisible({ timeout: 30_000 });
  return docOf(page);
}
/** Runs an action that downloads a file; returns { name, text, bytes }. */
export async function download(page, action) {
  const [d] = await Promise.all([page.waitForEvent('download'), action()]);
  const bytes = fs.readFileSync(await d.path());
  return { name: d.suggestedFilename(), bytes, text: bytes.toString('utf8') };
}

/**
 * Layout and text rules of the interface for the visible state: nothing scrolls sideways or leaves its
 * box, one font family, no separator dots or dashes, no raw values, no text keys.
 */
export async function layoutProblems(page) {
  return page.evaluate(() => {
    const out = [];
    const root = document.querySelector('dialog[open]') || document.querySelector('main');
    const text = root.innerText;
    const show = (re) => text.match(new RegExp(`.{0,30}(?:${re.source}).{0,30}`))?.[0];
    for (const re of [/ [·—–] /, /\bnull\b|\bundefined\b|\bNaN\b|\[object/, /\bv2\.[a-z]+\.[A-Za-z.]+/])
      if (re.test(text)) out.push(`text: ${show(re)}`);
    const fonts = new Set();
    for (const e of root.querySelectorAll('*')) {
      const c = getComputedStyle(e);
      if (c.display === 'none' || c.visibility === 'hidden' || e.closest('svg, .sr-only, .visually-hidden, option')) continue;
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      fonts.add(c.fontFamily);
      const name = `${e.tagName.toLowerCase()}.${String(e.className).split(' ')[0]}`;
      const field = ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.tagName);
      // The footer of an import dialog reaches to its edge on purpose.
      if (!field && !e.querySelector(':scope > .flow-foot') && c.display !== 'inline' && c.textOverflow !== 'ellipsis' && e.clientWidth && e.scrollWidth > e.clientWidth + 1)
        out.push(`overflow ${name}: ${e.scrollWidth} > ${e.clientWidth}`);
      if (r.right > innerWidth + 1) out.push(`outside the window: ${name}`);
      const box = e.parentElement?.closest('.panel, .subtle, .callout, .kpi');
      if (box) {
        const b = box.getBoundingClientRect();
        if (r.right > b.right + 1 || r.left < b.left - 1) out.push(`leaves its box: ${name} "${e.textContent.slice(0, 30)}"`);
      }
    }
    if (fonts.size > 1) out.push(`fonts: ${[...fonts].join(' | ').slice(0, 200)}`);
    return [...new Set(out)].slice(0, 12);
  });
}
/** Checks the rules at the supported window widths. */
export async function expectCleanLayout(page, widths = [1100, 1280, 1440, 1920]) {
  for (const width of widths) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(60);
    expect(await layoutProblems(page), `layout at ${width} px`).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}
