// EU AI Act Check in the browser: corrections of the classification, the work list of obligations and
// its links to the measures register, and the days on which obligations start to apply.
import { docOf, expect, expectCleanLayout, go, openApp, reload, say, test } from './helpers.mjs';

const at = (page, time) => page.clock.setFixedTime(new Date(time));
test.beforeEach(async ({ page }) => {
  await at(page, '2026-12-27T10:00:00+01:00');
});

const main = (page) => page.locator('main');
const group = (page, id) => page.locator(`#kv-obl-${id}`);
const items = (page, id) => group(page, id).locator('.kv-item[data-rkey]');
const option = (page, value) => page.locator(`.kv-opt-b[data-v="${value}"]`);
const next = (page) => page.locator('.kv-q-nav .btn.pri');
const effect = (page) => page.locator('.kv-effect');
const tile = (page) => page.locator('.kv-tile');
const check = async (page) => (await docOf(page)).euAiAct;
const pathOf = async (page) => (await check(page)).answerPath;
const button = (page, info, de, en) => main(page).getByRole('button', { name: say(info, de, en), exact: true });

/** Classifies a system by clicking: { questionId: value or values }, other questions "none" or "no". */
async function classify(page, answers, route = 'kivo/pflichten') {
  await openApp(page, 'kivo/einstufung');
  await answer(page, { A0: 'yes', ...answers });
  await go(page, route);
}
async function answer(page, answers) {
  await expect(page.locator('.kv-page')).toBeVisible();
  for (let i = 0; i < 45 && (await page.locator('.kv-q').count()); i += 1) {
    const { id, values } = await page.evaluate(() => ({
      id: window.__rkfShell.ctx.store.doc.euAiAct?.currentQuestion || 'A0',
      values: [...document.querySelectorAll('.kv-opt-b')].map((e) => e.dataset.v),
    }));
    const fallback = ['none', 'no'].find((v) => values.includes(v)) || values.at(-1);
    for (const value of [answers[id] ?? fallback].flat()) await option(page, value).click();
    const before = (await pathOf(page)).length;
    await next(page).click();
    await expect.poll(async () => (await pathOf(page)).length).toBeGreaterThan(before);
  }
}
/** Opens an answer of the finished path, picks another one and continues. */
async function change(page, questionId, value) {
  await go(page, 'kivo/einstufung');
  const index = (await pathOf(page)).findIndex((e) => e.questionId === questionId);
  await page.locator('.kv-path-btn').nth(index).click();
  await option(page, value).click();
  await next(page).click();
}
const open = (page, id) => go(page, `kivo/pflichten?o=${id}`);

const CREDIT = { E1: 'deployer', HR4: 'essentialCredit', HR5: 'yes', S1: 'establishedInEU' };
const TRANSPARENCY = {
  E1: 'provider', S1: 'placeOnMarketAI', R4: ['interactNaturalPersons', 'syntheticContent'],
  R4B: 'notObvious', R4C: 'exceptionDoesNotApply', R4A: 'no',
};
const INTIMATE_IMAGERY = {
  E1: 'provider', S1: 'placeOnMarketAI', R3: 'nciiCsamGeneration', R3A: 'ncii', R3B: 'providerIntendedPurpose', R3D: 'none',
};

test('typed evidence is kept and the next control takes the click', async ({ page }) => {
  await classify(page, TRANSPARENCY);
  await open(page, 'transparencySyntheticContent');
  const withField = items(page, 'transparencySyntheticContent').filter({ has: page.locator('textarea') });
  const [first, second] = [withField.nth(0), withField.nth(1)];
  await first.locator('textarea').click();
  await page.keyboard.type('Record 7');
  await first.getByRole('checkbox').click();
  await expect(first.getByRole('checkbox')).toBeChecked();
  await expect(first).toHaveClass(/done/);
  // From field to field, with the mouse and with the keyboard.
  await first.locator('textarea').click();
  await page.keyboard.type(', page 2');
  await second.locator('textarea').click();
  await page.keyboard.type('Record 8');
  await expect(second.locator('textarea')).toBeFocused();
  // Stored while the cursor is still in the field.
  await reload(page);
  await go(page, 'kivo/pflichten?o=transparencySyntheticContent');
  await expect(first.locator('textarea')).toHaveValue(/Record 7.*page 2|page 2.*Record 7/);
  await expect(second.locator('textarea')).toHaveValue('Record 8');
});

test('the impact assessment can be filled in with the keyboard', async ({ page }) => {
  await classify(page, CREDIT);
  const fields = page.locator('.kv-fria textarea');
  await fields.first().focus();
  for (const text of ['one', 'two', 'three']) {
    await page.keyboard.type(text);
    await page.keyboard.press('Tab');
  }
  await expect(fields.nth(3)).toBeFocused();
  expect(Object.values((await docOf(page)).fria.fields)).toEqual(['one', 'two', 'three', '', '', '']);
  await expect(page.locator('.kv-fria')).toContainText('3/6');
});

test('a correction shows what it changes and brings unused answers back @dark', async ({ page }, info) => {
  await classify(page, CREDIT);
  await open(page, 'deployerHighRisk');
  await items(page, 'deployerHighRisk').nth(4).getByRole('button', { name: say(info, 'Maßnahme anlegen', 'Create measure') }).click();
  const before = await pathOf(page);
  await change(page, 'HR4', 'none');
  await expect(effect(page)).toContainText(say(info, 'Hochrisiko-KI-System → Minimales Risiko', 'High-risk AI system → Minimal risk'));
  await expect(effect(page).locator('li')).toHaveCount(3);
  await expect(effect(page)).toContainText(say(info, 'Eine Maßnahme im Register', 'One measure in the register'));
  await expect(effect(page)).toContainText(say(info, '2 frühere Antworten', '2 earlier answers'));
  await expectCleanLayout(page, [1100, 1920]);

  // The register says that the obligation is gone; its link leads to the requirement once it is back.
  await go(page, 'massnahmen');
  const link = main(page).locator('button.chip', { hasText: say(info, 'EU-KI-VO-Pflicht', 'EU AI Act obligation') });
  await expect(link).toContainText(say(info, 'gilt nach der jetzigen Einstufung nicht mehr', 'no longer applies'));
  await expectCleanLayout(page, [1100]);
  await reload(page);
  await change(page, 'HR4', 'essentialCredit');
  await expect.poll(() => pathOf(page)).toEqual(before);
  await expect(effect(page)).toContainText(say(info, 'Minimales Risiko → Hochrisiko-KI-System', 'Minimal risk → High-risk AI system'));
  await go(page, 'massnahmen');
  await expect(link).not.toContainText(say(info, 'nicht mehr', 'no longer'));
  await link.click();
  await expect(items(page, 'deployerHighRisk').nth(4)).toBeInViewport();
});

test('leaving a correction restores the result with its unused answers', async ({ page }, info) => {
  await classify(page, TRANSPARENCY, 'kivo/einstufung');
  const full = await pathOf(page);
  await change(page, 'S1', 'none');
  await expect.poll(async () => (await check(page)).aiActRiskClass).toBe('outOfScope');
  // The last question of the path is open: the way back stays available.
  await page.locator('.kv-path-btn').last().click();
  await page.getByRole('button', { name: say(info, /^Prüfung beenden/, /^End review/) }).click();
  await expect.poll(async () => (await check(page)).aiActRiskClass).toBe('outOfScope');
  await change(page, 'S1', 'placeOnMarketAI');
  await expect.poll(() => pathOf(page)).toEqual(full);
});

test('a requirement leads to its measure as long as it is not rejected', async ({ page }, info) => {
  await classify(page, { E1: 'deployer', S1: 'establishedInEU' });
  await open(page, 'aiLiteracy');
  const create = items(page, 'aiLiteracy').getByRole('button', { name: say(info, 'Maßnahme anlegen', 'Create measure') });
  const show = items(page, 'aiLiteracy').getByRole('button', { name: say(info, 'Maßnahme öffnen', 'Open measure') });
  const setStatus = (status) =>
    page.evaluate((s) => {
      window.__rkfShell.ctx.store.update('measures', (m) => ({ ...m, items: m.items.map((x) => ({ ...x, status: s })) }));
    }, status);
  await create.click();
  await setStatus('verified');
  await expect(items(page, 'aiLiteracy')).toContainText(say(info, 'Wirksamkeit bestätigt', 'Verified effective'));
  await expect(show).toBeVisible();
  await expect(create).toHaveCount(0);
  await items(page, 'aiLiteracy').getByRole('checkbox').check();
  await expect(show).toBeVisible();
  await items(page, 'aiLiteracy').getByRole('checkbox').uncheck();
  await setStatus('rejected');
  await expect(create).toBeVisible();
});

test('the work list names open answers, finds citations as shown and sets aside what does not count', async ({ page }, info) => {
  await classify(page, { ...TRANSPARENCY, R4A: 'unknown' });
  const note = page.locator('.kv-head [role=note]');
  await expect(note).toContainText(say(info, '1 Angabe ist noch nicht bestimmt', '1 answer is not yet determined'));
  await expectCleanLayout(page, [1100, 1920]);
  // The answers rule out both exceptions of Art. 50(1).
  await open(page, 'transparencyNaturalPersons');
  const ruledOut = group(page, 'transparencyNaturalPersons').locator('.kv-item.sup');
  await expect(ruledOut).toHaveCount(2);
  await expect(ruledOut.first()).toContainText(say(info, 'nicht einschlägig', 'not applicable'));
  await expect(ruledOut.getByRole('checkbox')).toHaveCount(0);
  await expect(items(page, 'transparencyNaturalPersons')).toHaveCount(6);

  const search = page.locator('.kv-search');
  await search.fill(say(info, 'Art. 50 Abs. 5', 'Art. 50(5)'));
  await expect(group(page, 'aiLiteracy')).toHaveCount(0);
  await expect(items(page, 'transparencyNaturalPersons').first()).toBeVisible();
  await expect(search).toBeFocused();
  await search.fill('');
  const filter = (de, en) => page.locator('.kv-filters').getByRole('radio', { name: say(info, de, en), exact: true });
  await filter('Offen', 'Open').click();
  await filter('Abgelöst', 'Superseded').click();
  await expect(filter('Offen', 'Open')).toBeDisabled();
  await expect(page.locator('.kv-obl')).toHaveCount(1);

  await button(page, info, 'Offene Angaben klären', 'Clarify open answers').click();
  await expect(page).toHaveURL(/#\/kivo\/einstufung$/);
  await expect(option(page, 'unknown')).toHaveAttribute('aria-pressed', 'true');
});

test('the overview card puts a prohibition first and shows no percentage without obligations', async ({ page }, info) => {
  await classify(page, { E1: 'deployer', S1: 'establishedInEU', R3: 'socialScoring' });
  await expect(page.locator('.kv-obl').first()).toHaveAttribute('id', 'kv-obl-prohibited');
  await go(page, 'uebersicht');
  await tile(page).getByRole('button').click();
  await expect(page).toHaveURL(/kivo\/pflichten\?o=prohibited$/);
  await change(page, 'S1', 'none');
  await go(page, 'uebersicht');
  await expect(tile(page)).toContainText(say(info, 'Keine Pflichten', 'No obligations'));
  await expect(tile(page)).not.toContainText('%');
});

test('a prohibition that starts to apply changes the result everywhere', async ({ page }, info) => {
  await at(page, '2026-12-01T12:00:00+01:00');
  await classify(page, INTIMATE_IMAGERY, 'portfolio');
  const portfolioClass = main(page).locator('.kv-class').first();
  await expect(portfolioClass).toHaveText(say(info, 'Minimales Risiko', 'Minimal risk'));
  await at(page, '2026-12-02T00:30:00+01:00');
  await reload(page);
  await expect(portfolioClass).toHaveText(say(info, 'Verbotene KI-Praxis', 'Prohibited AI practice'));
  await go(page, 'kivo/einstufung');
  const review = page.locator('.kv-review');
  await expect(review).toContainText(say(info, 'Seit Ihrer Einstufung gelten Verbote', 'prohibitions have started to apply'));
  await expect(review).not.toContainText(/import/i);
  await expect(page.locator('nav, aside').first()).not.toContainText(say(info, 'Import prüfen', 'Review import'));
});

const VEHICLE = {
  HR1: 'motorVehicles', HR7: 'yes', HR8: 'yes', HR3: 'requiredHealthSafety',
  R4: 'interactNaturalPersons', R4B: 'notObvious', R4C: 'exceptionDoesNotApply',
};
test('Annex I, Section B only: Art. 4 and Art. 50 are shown and left open, wherever the role is stated', async ({ page }, info) => {
  const state = say(info, 'Geltung offen (Art. 2 Abs. 2)', 'applicability open (Art. 2(2))');
  const plain = (text) => new RegExp(text.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&').replaceAll(' ', '\\s'), 'i');
  await classify(page, { ...VEHICLE, E1: 'distributor', S1: ['distributorPlaceOnMarket', 'establishedInEU'] });
  await expect(page.locator('.kv-obl')).toHaveCount(3);
  for (const id of ['aiLiteracy', 'transparencyNaturalPersons'])
    await expect(group(page, id).locator('.kv-dl')).toContainText(plain(state));
  await expect(page.locator('.kv-sum')).not.toContainText(say(info, 'Frist bereits', 'already applies'));
  await expect(page.locator('.kv-tl-panel')).toContainText(
    say(info, 'ist eine offene Auslegungsfrage', 'is an open question of interpretation'),
  );
  await open(page, 'aiLiteracy');
  await expect(items(page, 'aiLiteracy').first()).toContainText(plain(state));
  await expectCleanLayout(page, [1100, 1920]);
  await go(page, 'uebersicht');
  await expect(tile(page)).toContainText(plain(state));
  await expect(tile(page)).not.toContainText('%');
  // The same role as an additional one instead of an answer on the territorial scope.
  const groups = (await check(page)).obligations;
  await change(page, 'S1', 'establishedInEU');
  await change(page, 'E4', 'additionalDeployerRole');
  await expect.poll(async () => (await check(page)).answers.E4).toEqual(['additionalDeployerRole']);
  await expect.poll(async () => (await check(page)).obligations.toSorted()).toEqual(groups.toSorted());
  await go(page, 'kivo/pflichten');
  await expect(group(page, 'aiLiteracy').locator('.kv-dl')).toContainText(plain(state));
});

test('a legacy system under both annexes: the earlier date counts, an older answer is asked again', async ({ page }, info) => {
  await at(page, '2028-03-10T10:00:00+01:00');
  const both = { E1: 'provider', HR2: 'lifts', HR2R: 'regulatedProduct', HR7: 'yes', HR8: 'yes', HR3: 'requiredHealthSafety', HR4: 'employment', HR5: 'yes', S1: 'placeOnMarketAI' };
  const provider = group(page, 'providerHighRisk').locator('.kv-dl');
  // Placed on the market after 2 December 2027: no legacy system, nothing is held back.
  await classify(page, both);
  const review = say(info, 'juristische Prüfung erforderlich', 'legal review required');
  await expect(provider).toContainText(review);
  await expect(page.locator('.kpi-row').first()).toContainText(/5\d/);

  await go(page, 'kivo/einstufung');
  await page.locator('.kv-path-btn').nth((await pathOf(page)).findIndex((e) => e.questionId === 'E4')).click();
  await expect(option(page, 'article111LegacyTypeModel')).toContainText(
    say(info, 'zählt der frühere Termin, der 2.\u00a0Dezember 2027', 'the earlier date counts: December\u00a02, 2027'),
  );
  await expectCleanLayout(page, [1100, 1920]);
  await option(page, 'article111LegacyTypeModel').click();
  await next(page).click();
  await go(page, 'kivo/pflichten');
  await expect(provider).toContainText(say(info, 'erst bei erheblicher Änderung', 'only after a significant design change'));
  await expect(provider).toContainText(review);
  await expect(page.locator('.kv-tl-panel')).toContainText(say(info, 'muss juristisch geprüft werden', 'Legal review is required'));

  // As stored by an earlier version, whose answer did not name the date.
  const answers = (await pathOf(page)).length;
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const slice = JSON.parse(JSON.stringify(store.doc.euAiAct));
    slice.questionnaireRevision = 2;
    slice.flowchart.questionnaireRevision = 2;
    store.set('euAiAct', slice);
  });
  await reload(page);
  await go(page, 'kivo/einstufung');
  await expect(option(page, 'article111LegacyTypeModel')).toHaveAttribute('aria-pressed', 'true');
  expect((await check(page)).completed).toBe(false);
  await next(page).click();
  await expect.poll(async () => (await pathOf(page)).length).toBe(answers);
});

test.describe('west of Brussels', () => {
  test.use({ timezoneId: 'America/New_York' });
  test('an obligation starts on the same day in every view', async ({ page }, info) => {
    await classify(page, CREDIT);
    const cell = group(page, 'deployerHighRisk').locator('.kv-dl');
    // Evening of 1 December in New York, 2 December in Brussels.
    for (const [time, started] of [['2027-12-01T12:00:00-05:00', false], ['2027-12-01T19:00:00-05:00', true]]) {
      await at(page, time);
      await reload(page);
      await go(page, 'kivo/pflichten');
      await expect(cell).toContainText(started ? say(info, 'Gilt seit', 'Applies since') : say(info, 'Bis', 'By'));
      await expect(page.locator('.kv-sum')).toContainText(
        started
          ? say(info, 'für 3 Pflichtgruppen gilt die Frist bereits', 'already applies to 3 obligation groups')
          : say(info, 'für 1 Pflichtgruppe gilt die Frist bereits', 'already applies to 1 obligation group'),
      );
      await go(page, 'uebersicht');
      const upcoming = say(info, 'Nächste Frist', 'Next deadline');
      if (started) await expect(tile(page)).not.toContainText(upcoming);
      else await expect(tile(page)).toContainText(upcoming);
    }
  });
});
