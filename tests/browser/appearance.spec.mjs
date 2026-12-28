// Appearance: contrast of every view in the light and the dark scheme, and the selection lists that the
// application draws itself where the browser allows it.
import { contrastProblems } from './contrast.mjs';
import { docOf, expect, go, openApp, openExample, say, test } from './helpers.mjs';

const main = (page) => page.locator('main');
const size = (box) => box && [box.width, box.height];

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-27T10:00:00'));
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

/** Shows a view as high as its content and checks it in both schemes. */
async function expectReadable(page, name) {
  const height = await page.evaluate(() =>
    document.querySelector('dialog[open]') ? 1400 : document.querySelector('main').scrollHeight + 80,
  );
  await page.setViewportSize({ width: 1440, height: Math.min(Math.max(900, height), 8000) });
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    await page.evaluate(() => document.querySelectorAll('.toast').forEach((e) => e.remove()));
    expect(await contrastProblems(page), `${name}, ${colorScheme}`).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
}

for (const [area, routes] of Object.entries({
  risk: ['risiko/bedrohungen?t=10', 'risiko/auswertung', 'risiko/wirkungsketten', 'risiko/vergleich'],
  checks: ['kivo/einstufung', 'kivo/pflichten', 'dsgvo/bewertung', 'dsgvo/bericht'],
  management: ['freigabe', 'freigabe?tab=release', 'massnahmen', 'ueberpruefung', 'export', 'portfolio'],
  system: ['start', 'uebersicht', 'system'],
})) {
  test(`text and fields are readable: ${area}`, async ({ page }, info) => {
    await openExample(page, info);
    for (const route of routes) {
      await go(page, route);
      await expectReadable(page, route);
    }
  });
}

test('an empty assessment and its dialogs are readable', async ({ page }, info) => {
  await openApp(page);
  for (const route of ['uebersicht', 'risiko/auswertung', 'kivo/pflichten', 'dsgvo/bericht', 'freigabe', 'massnahmen']) {
    await go(page, route);
    await expectReadable(page, route);
  }
  await page.locator('#mr-create').click();
  await expectReadable(page, 'new measure');
  await go(page, 'portfolio');
  await main(page).getByRole('button', { name: say(info, 'Individualisierung', 'Customization') }).click();
  await expect(page.locator('.cust-dlg select').last()).toBeVisible();
  await expectReadable(page, 'customization');
});

test('a selection list is opaque, shows long names in full and is used with the keyboard', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'risiko/wirkungsketten?t=10');
  const field = page.locator('#wk-select');
  const isOpen = () => page.evaluate(() => Boolean(document.querySelector('select:open')));
  const closed = await field.boundingBox();
  await field.focus();
  await page.keyboard.press('Space');
  expect(await isOpen()).toBe(true);
  for (const colorScheme of ['light', 'dark']) {
    await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' });
    const list = await field.evaluate((select) => {
      const style = getComputedStyle(select, '::picker(select)');
      const page = getComputedStyle(document.documentElement);
      const probe = document.querySelector('main .panel');
      return {
        opaque: style.backgroundColor === getComputedStyle(probe).backgroundColor && !/, 0(\.\d+)?\)$/.test(style.backgroundColor),
        opacity: style.opacity,
        scheme: page.colorScheme,
        cut: [...select.options].filter((o) => o.scrollWidth > o.clientWidth + 1).map((o) => o.text),
      };
    });
    expect(list).toEqual({ opaque: true, opacity: '1', scheme: colorScheme, cut: [] });
  }
  await page.keyboard.press('Escape');
  expect(await isOpen()).toBe(false);
  await expect(field).toBeFocused();
  await expect(page).toHaveURL(/t=10$/);
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/t=11$/);
  await expect(field).toBeFocused();
  // Another choice does not change the measures of the closed field.
  await expect.poll(async () => size(await field.boundingBox())).toEqual(size(closed));
  // Letters look up an entry and never reach the shortcuts of the page.
  await field.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a filter field keeps its width, a list in a dialog closes without the dialog', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'risiko/bedrohungen');
  const sort = page.locator('.rk-toolbar select');
  const before = await sort.boundingBox();
  await sort.selectOption({ index: 3 });
  expect((await sort.boundingBox()).width).toBe(before.width);

  await main(page).getByRole('button', { name: say(info, /^Katalog/, /^Catalog/) }).click();
  await page.getByRole('menuitem', { name: say(info, /^Eigene Bedrohung anlegen/, /^Create own threat/) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('#ct-name').fill('Own threat');
  await dialog.locator('select').first().click();
  await page.keyboard.press('Escape');
  await dialog.locator('select').first().click();
  // Beside the dialog: the click closes the list only.
  await page.mouse.click(8, 450);
  await expect(dialog.locator('#ct-name')).toHaveValue('Own threat');
  await dialog.locator('select').first().click();
  await dialog.locator('select').first().locator('option').first().click();
  await dialog.locator('.btn.pri').click();
  await expect.poll(async () => (await docOf(page)).customThreats.map((x) => [x.name, x.phaseId])).toEqual([['Own threat', 'supply-chain']]);
});
