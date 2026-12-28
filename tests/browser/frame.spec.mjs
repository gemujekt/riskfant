// The frame around the views: built-in help, search, and what the export center offers.
import { download, expect, expectCleanLayout, go, openApp, openExample, say, test } from './helpers.mjs';

const main = (page) => page.locator('main');
const dialog = (page) => page.getByRole('dialog');
const header = (page, name) => page.locator('.topbar').getByRole('button', { name });
const card = (page, id) => main(page).locator(`[data-card="${id}"]`);

test('the help lists every area under the workflow and counts its hits @dark', async ({ page }, info) => {
  await openApp(page);
  await header(page, say(info, /^Hilfe/, /^Help/)).click();
  const workflow = dialog(page).locator('.help-nav-group').filter({ has: page.locator('.eyebrow', { hasText: say(info, 'Arbeitsablauf', 'Workflow') }) });
  await expect(workflow.getByRole('link')).toHaveText(
    say(
      info,
      ['KI-Risiko-Check', 'EU-KI-VO-Check', 'DSGVO-Check', 'Maßnahmen-Register', 'Entscheidung & Freigabe', 'Überprüfung', 'Portfolio'],
      ['AI Risk Check', 'EU AI Act Check', 'GDPR Check', 'Measures register', 'Decision & release', 'Review', 'Portfolio'],
    ),
  );
  const search = dialog(page).getByRole('searchbox');
  const hits = dialog(page).locator('.help-hits');
  // The terms of the areas after the assessment are explained, too.
  for (const term of say(info, ['Vorfall', 'Freigabevermerk', 'Wirkungskette'], ['incident', 'release note', 'threat chain'])) {
    await search.fill(term);
    await expect(hits, term).not.toHaveText(/^0 /);
  }
  await search.fill('SHA-1');
  await expect(hits).toHaveText(/^0 /);
  await search.fill('Berryville');
  await expect(hits).toHaveText(say(info, '1 Abschnitt mit Treffern', '1 section with hits'));
});

test('the search finds an area by what people look for there and leads on without a hit', async ({ page }, info) => {
  await openExample(page, info, 'kundenportal');
  const hits = page.locator('.cmd-i');
  const look = async (text) => {
    await page.keyboard.press('Control+k');
    await dialog(page).locator('input').fill(text);
  };
  for (const [text, route] of say(
    info,
    [['Vorfall', 'ueberpruefung'], ['Freigabevermerk', 'freigabe'], ['Neues Assessment', 'portfolio'], ['PDF', 'export']],
    [['incident', 'ueberpruefung'], ['release note', 'freigabe'], ['New assessment', 'portfolio'], ['PDF', 'export']],
  )) {
    await look(text);
    // The hit names the word it was found by.
    await expect(hits.first()).toContainText(new RegExp(text, 'i'));
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`#/${route}$`));
  }
  // An area whose name matches stays in front.
  await look(say(info, 'Bericht', 'report'));
  await expect(hits.first()).toContainText(say(info, 'Ergebnis & Bericht', 'Result & report'));
  await dialog(page).locator('input').fill('qwertz');
  await expect(hits).toHaveCount(0);
  await expect(dialog(page).getByRole('status').first()).toContainText(say(info, 'Keine Treffer.', 'No results.'));
  await dialog(page).getByRole('button', { name: say(info, 'Hilfe öffnen', 'Open the help') }).click();
  await expect(dialog(page)).toHaveCount(1);
  await expect(dialog(page).getByRole('searchbox')).toBeVisible();
});

test('the export center offers the release note and the threat chain once there are any @dark', async ({ page }, info) => {
  await openApp(page);
  await go(page, 'export');
  const note = card(page, 'cross-release-note');
  const chain = card(page, 'tr-chain');
  // Nothing recorded yet: both cards say so and lead to the place, the reports do not mention a release.
  await expect(note.getByRole('button')).toHaveText([say(info, 'Entscheidung & Freigabe öffnen', 'Open Decision & release')]);
  await expect(chain.getByRole('button')).toHaveText([say(info, 'Wirkungsketten öffnen', 'Open threat chains')]);
  const reference = main(page).locator('.xc-note').filter({ hasText: say(info, 'Der Export enthält auch die Freigabe des Systems.', 'The export also contains the release of the system.') });
  await expect(reference).toHaveCount(0);

  await openExample(page, info, 'kundenportal', 'freigabe?tab=release');
  await main(page).getByRole('radio', { name: say(info, /^Nicht freigeben/, /^Do not release/) }).check();
  await main(page).getByLabel(say(info, 'Entschieden von', 'Decided by'), { exact: true }).fill('Management board');
  await main(page).getByLabel(say(info, 'Begründung', 'Justification'), { exact: true }).fill('Two residual risks are open.');
  await main(page).getByRole('button', { name: say(info, 'Entscheidung festhalten', 'Record decision') }).click();
  await go(page, 'risiko/wirkungsketten?t=16');
  await go(page, 'export');

  // PDF and Excel of every module and the Word report contain the release.
  await expect(reference).toHaveCount(7);
  const html = await download(page, () => note.getByRole('button').nth(0).click());
  expect(html.name).toMatch(/\.html$/);
  expect(html.text).toContain('Management board');
  const text = await download(page, () => note.getByRole('button').nth(1).click());
  expect(text.name).toMatch(/\.txt$/);
  expect(text.text).toContain('Two residual risks are open.');
  // The chain is the one that was shown last.
  await expect(chain).toContainText('#16');
  const svg = await download(page, () => chain.getByRole('button').nth(0).click());
  expect(svg.name).toMatch(/-16_.*\.svg$/);
  expect(svg.text).toContain('#16');
  const png = await download(page, () => chain.getByRole('button').nth(1).click());
  expect(png.bytes.subarray(1, 4).toString()).toBe('PNG');
  await expectCleanLayout(page);
});

/** Contrast of the text of an element against everything painted behind it. */
const contrastOf = (locator) =>
  locator.evaluate((el) => {
    const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const layers = [];
    for (let e = el; e; e = e.parentElement) layers.unshift(getComputedStyle(e).backgroundColor);
    const paint = (colors) => {
      canvas.clearRect(0, 0, 1, 1);
      for (const color of colors) {
        canvas.fillStyle = color;
        canvas.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...canvas.getImageData(0, 0, 1, 1).data].map((v) => {
        const x = v / 255;
        return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const [a, b] = [paint(layers), paint([...layers, getComputedStyle(el).color])];
    return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  });

test('counters and warnings are readable @dark', async ({ page }, info) => {
  await openExample(page, info, 'kundenportal', 'freigabe');
  expect(await contrastOf(main(page).locator('.tabs [aria-selected=true] .count, .tabs [aria-current=true] .count').first())).toBeGreaterThanOrEqual(4.5);
  // An address that names no threat of this assessment is answered with a warning.
  await go(page, 'risiko/bedrohungen?t=999');
  await expect(page.locator('.toast.warning')).toBeVisible();
  expect(await contrastOf(page.locator('.toast.warning'))).toBeGreaterThanOrEqual(4.5);
});
