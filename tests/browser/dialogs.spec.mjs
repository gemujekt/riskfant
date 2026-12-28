// Dialogs and short messages: they follow the view and leave each other room.
import { expect, go, openExample, saved, say, test } from './helpers.mjs';

const dialog = (page) => page.locator('dialog[open]');

test('going back closes a dialog, one with input stays', async ({ page }, info) => {
  await openExample(page, info, 'kundenportal', 'massnahmen');
  await go(page, 'portfolio');
  await page.locator('.topbar').getByRole('button', { name: say(info, /^Hilfe/, /^Help/) }).click();
  await expect(dialog(page)).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/#\/massnahmen$/);
  await expect(dialog(page)).toHaveCount(0);
  await page.goForward();
  await expect(page).toHaveURL(/#\/portfolio$/);
  await page.locator('main .page-h').getByRole('button', { name: say(info, 'Neues Assessment', 'New assessment'), exact: true }).click();
  await page.locator('#na').fill('Credit check');
  await page.goBack();
  await expect(page).toHaveURL(/#\/massnahmen$/);
  await expect(page.locator('#na')).toHaveValue('Credit check');
});

test('a short message appears above the backup reminder', async ({ page }, info) => {
  const start = new Date('2026-12-27T10:00:00');
  await page.clock.setFixedTime(start);
  await openExample(page, info);
  await saved(page);
  await page.clock.setFixedTime(new Date(+start + 10 * 86_400_000));
  // Without a locator: the shared handler of the tests takes the reminder away.
  await page.waitForFunction(() => document.querySelector('.remind-card'), null, { timeout: 45_000 });
  const place = await page.evaluate(() => {
    window.__rkfShell.ctx.toast('Message');
    const box = (s) => document.querySelector(s).getBoundingClientRect();
    return { message: box('.toast').bottom, card: box('.remind-card').top };
  });
  expect(place.message).toBeLessThanOrEqual(place.card);
});
