// Places where the areas meet the rest of the application: links between views, input that is not
// saved yet, printing and the start after all data was deleted.
import {
  docOf, download, expect, expectCleanLayout, go, langOf, openApp, openExample, say, test,
} from './helpers.mjs';

const button = (scope, name) => scope.getByRole('button', { name, exact: true });

/** Chooses the other language in the header. */
async function switchLanguage(page, info) {
  await button(page, say(info, 'Sprache', 'Language')).click();
  await page.locator('.menu').getByText(say(info, 'English', 'Deutsch')).click();
}

test('a threat leads to its chain only when it is part of one', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'risiko/bedrohungen?t=13');
  const relations = page.locator('[data-relations]');
  await relations.locator('summary').click();
  await expect(relations).toHaveAttribute('open', '');
  await expect(page.locator('[data-chain-link]')).toHaveCount(0);
  await go(page, 'risiko/bedrohungen?t=17');
  await relations.locator('summary').click();
  await expectCleanLayout(page);
  await page.locator('[data-chain-link]').click();
  await expect(page).toHaveURL(/#\/risiko\/wirkungsketten\?t=17$/);
  await expect(page.locator('.wk-center')).toHaveAttribute('data-key', '17');
});

test('the basis of a decision names the first links of the chain with their strength', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'risiko/wirkungsketten?t=36');
  const chain = await page.locator('.wk-card.wk-after').evaluateAll((els) => els.slice(0, 2).map((e) => `${e.querySelector('.wk-name').textContent} (${e.querySelector('.wk-strength').textContent})`));
  expect(chain.length).toBeGreaterThan(0);
  await go(page, 'freigabe?t=36');
  const basis = page.locator('section[aria-labelledby="fg-basis-h"]');
  for (const text of chain) await expect(basis).toContainText(text);
  await basis.locator('[data-fk="fg-chain"]').click();
  await expect(page.locator('.wk-center')).toHaveAttribute('data-key', '36');
});

for (const [area, route, fill] of [
  ['decision', 'freigabe', async (page, info) => {
    await page.getByRole('radio', { name: say(info, 'Risiko akzeptieren', 'Accept risk') }).check();
    await page.getByLabel(say(info, 'Begründung', 'Justification'), { exact: true }).fill('Draft');
  }],
  ['review', 'ueberpruefung', async (page) => {
    await page.locator('input[name="ue-kind"][value="model"]').check({ force: true });
    await page.locator('#ue-note').fill('Draft');
  }],
  ['evidence', 'massnahmen', async (page) => {
    const { items } = (await docOf(page)).measures;
    await go(page, `massnahmen?m=${items.find((m) => m.status === 'implemented').id}`);
    await page.locator('#ev-reference').fill('Draft');
  }],
]) {
  test(`the change of the language warns about input that is not saved: ${area}`, async ({ page }, info) => {
    await openExample(page, info, 'rechnungsagent', route);
    await fill(page, info);
    await switchLanguage(page, info);
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText(say(info, 'noch nicht gespeichert', 'not saved yet'));
    await button(dialog, say(info, 'Abbrechen', 'Cancel')).click();
    await expect(page.locator('html')).toHaveAttribute('lang', langOf(info));
    await switchLanguage(page, info);
    await button(dialog, say(info, 'Sprache wechseln', 'Switch language')).click();
    await expect(page.locator('html')).toHaveAttribute('lang', say(info, 'en', 'de'));
  });
}

test('every area prints over the whole width and all its pages', async ({ page }, info) => {
  await openExample(page, info);
  for (const route of ['uebersicht', 'freigabe', 'freigabe?tab=release', 'ueberpruefung', 'massnahmen', 'risiko/wirkungsketten', 'risiko/bedrohungen', 'risiko/auswertung']) {
    await go(page, route);
    await page.emulateMedia({ media: 'print' });
    const size = await page.evaluate(() => {
      const box = (s) => document.querySelector(s).getBoundingClientRect();
      const main = document.querySelector('main');
      return { cut: main.scrollHeight - main.clientHeight, page: document.documentElement.scrollHeight, content: box('main').bottom, left: box('main').left, rail: box('.rail').width };
    });
    expect(size.cut, `${route}: nothing is cut off`).toBeLessThanOrEqual(1);
    expect(size.page, `${route}: the page is as long as its content`).toBeGreaterThanOrEqual(Math.floor(size.content) - 1);
    expect([size.left, size.rail], `${route}: no space for the navigation`).toEqual([0, 0]);
    await page.emulateMedia({ media: null });
  }
});

test('after all data was deleted, the start view opens', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  await button(page, say(info, 'Projekt', 'Project')).click();
  await page.getByRole('menuitem', { name: say(info, 'Datenbestand & Löschen', 'Data Inventory & Deletion') }).click();
  const dialog = page.getByRole('dialog');
  const backup = dialog.getByRole('checkbox');
  if ((await backup.count()) && (await backup.isChecked())) await backup.uncheck();
  await button(dialog, say(info, 'Weiter zur Bestätigung', 'Continue to confirmation')).click();
  await dialog.getByRole('checkbox').check();
  await button(dialog, say(info, 'Ja, endgültig löschen', 'Yes, delete permanently')).click();
  await button(dialog, say(info, 'Anwendung jetzt neu laden', 'Reload the application now')).click();
  await expect(page.getByRole('heading', { level: 1, name: say(info, 'Womit möchten Sie beginnen?', 'How would you like to start?') })).toBeVisible({ timeout: 30_000 });
  expect(await page.evaluate(() => window.__rkfShell.ctx.store.assessments().map((a) => Object.keys(a.doc.assessments || {}).length))).toEqual([0]);
  await openApp(page);
});

test('a control keeps its place while its section unfolds', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'freigabe');
  await page.getByRole('radio', { name: say(info, 'Risiko akzeptieren', 'Accept risk') }).check();
  // Half open, the last control lies below the edge of the section. The focus must not move the content:
  // the button would be released next to the control it was pressed on.
  const moved = await page.locator('details:has([data-fk="fg-several"])').evaluate((section) => {
    section.querySelector('summary').click();
    const [unfold] = section.getAnimations();
    unfold.pause();
    unfold.currentTime = 100;
    const control = section.querySelector('[data-fk="fg-all"]');
    control.focus();
    const { scrollTop } = section;
    unfold.play();
    return scrollTop;
  });
  expect(moved).toBe(0);
});

const projectMenu = async (page, info, de, en) => {
  await button(page, say(info, 'Projekt', 'Project')).click();
  await page.getByRole('menuitem', { name: say(info, de, en) }).click();
};

test('a measure from a checkpoint of an example gets a free id and the project file is written', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'dsgvo/bericht');
  const before = (await docOf(page)).measures.items.length;
  await page.locator('details:has([data-fk^="mc:"]) > summary').first().click();
  await page.locator('[data-fk^="mc:"]').first().click();
  await expect.poll(async () => (await docOf(page)).measures.items.length).toBe(before + 1);
  const ids = (await docOf(page)).measures.items.map((m) => m.id);
  expect(new Set(ids).size).toBe(ids.length);
  const file = await download(page, () => projectMenu(page, info, /^Projektdatei exportieren/, /^Export project file/));
  expect(JSON.parse(file.text).measures.items).toHaveLength(before + 1);
});

test('a package next to its original does not take the release over', async ({ page }, info) => {
  await openExample(page, info);
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const release = { type: 'refused', decidedBy: 'Board', role: '', decidedAt: '2026-12-27T10:00:00.000Z', conditions: 'Open risks', nextReview: '', version: 'v1.5', fingerprint: 'abc' };
    store.set('oversight', { v: 1, release });
    return store.flush();
  });
  const file = await download(page, async () => {
    await projectMenu(page, info, /Assessment-Paket/, /assessment package/i);
    await page.getByRole('dialog').locator('.btn.pri').last().click();
  });
  await go(page, 'portfolio');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await button(page.locator('main'), say(info, 'Importieren', 'Import')).click();
  const entry = page.getByRole('menuitem', { name: say(info, /paket/i, /package/i) });
  if (await entry.count()) await entry.first().click();
  await page.locator('input[type=file]').last().setInputFiles({ name: file.name, mimeType: 'application/json', buffer: file.bytes });
  await page.getByRole('dialog').getByRole('button', { name: say(info, /^Nur im Browser speichern/, /^Store in browser only/) }).click();
  const releases = () =>
    page.evaluate(() => window.__rkfShell.ctx.store.assessments().filter((a) => a.doc.oversight).map(({ doc: { oversight: o } }) => [o.release?.type || null, (o.releaseHistory || []).length]));
  await expect.poll(async () => (await releases()).sort((a, b) => a[1] - b[1]), { timeout: 20_000 }).toEqual([['refused', 0], [null, 1]]);
});

test('the overview waits until the chosen assessment is open', async ({ page }, info) => {
  await openExample(page, info);
  await page.evaluate(async () => {
    const { store } = window.__rkfShell.ctx;
    await store.created(store.createAssessment({ name: 'Second', open: false }));
    // The view that is shown and the assessment that is open at each change of the address.
    window.__seen = [];
    window.addEventListener('hashchange', () => window.__seen.push([location.hash, store.assessments().find((a) => a.active).name]));
  });
  await go(page, 'portfolio');
  await page.locator('main').getByRole('button', { name: /^Second/ }).or(page.locator('main tr', { hasText: 'Second' })).first().click();
  await expect(page).toHaveURL(/#\/uebersicht$/);
  expect(await page.evaluate(() => window.__seen.at(-1))).toEqual(['#/uebersicht', 'Second']);

  // Whoever goes on to another view right after the click stays there.
  await go(page, 'portfolio');
  const other = say(info, /^Autonomer Rechnungs/, /^Autonomous Invoicing/);
  await page.locator('main tr', { hasText: other }).getByRole('link').first().or(page.locator('main tr').getByRole('button', { name: other })).first().evaluate((row) => {
    row.click();
    location.hash = '#/system';
  });
  await expect.poll(() => page.evaluate(() => window.__rkfShell.ctx.store.assessments().find((a) => a.active).name)).toMatch(other);
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/#\/system$/);
});

test('the portfolio names the release and the next review of every assessment @dark', async ({ page }, info) => {
  await page.clock.setFixedTime(new Date('2027-01-22T10:00:00'));
  await openExample(page, info);
  await page.evaluate(async () => {
    const { store } = window.__rkfShell.ctx;
    const release = { type: 'conditional', decidedBy: 'Board', role: '', decidedAt: '2027-01-22T09:00:00.000Z', conditions: 'Evidence', nextReview: '2027-06-30', version: 'v1.5', fingerprint: 'x', basis: {} };
    store.set('oversight', { v: 1, decisions: {}, decisionHistory: [], evidence: {}, release, releaseHistory: [], review: null, reviewHistory: [] });
    await store.created(store.createAssessment({ name: 'Second', open: true }));
  });
  // It is read from the stored assessment, also while another one is open.
  const line = page.locator('main [data-release]');
  await go(page, 'portfolio');
  await expect(line).toHaveCount(1);
  await expect(line).toContainText(say(info, 'Mit Auflagen freigegeben am 22.01.2027, nächste Überprüfung 30.06.2027', 'Released with conditions on Jan 22, 2027, next review Jun 30, 2027'));
  await expectCleanLayout(page);
  const due = page.locator('main').getByRole('button', { name: say(info, 'Überprüfung fällig', 'Review due'), exact: true });
  await due.click();
  await expect(line).toHaveCount(0);
  await page.clock.setFixedTime(new Date('2027-07-01T10:00:00'));
  await go(page, 'system');
  await go(page, 'portfolio');
  await expect(page.locator('main tbody tr')).toHaveCount(1);
  await expect(line).toContainText(say(info, 'Überprüfung fällig seit 30.06.2027', 'Review due since Jun 30, 2027'));
  await expectCleanLayout(page);
});
