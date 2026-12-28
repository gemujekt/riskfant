// GDPR Check: completion with an open DPIA check, measures of checkpoints and recommendations, the
// obligations status while evidence is entered, notes on contradictions, and the way on to the release.
import { docOf, download, expect, expectCleanLayout, go, openExample, reload, say, test } from './helpers.mjs';

const card = (page, id) => page.locator(`[data-qid="${id}"]`);
async function answer(page, id, value) {
  await go(page, `dsgvo/bewertung?q=${id}`);
  const option = page.locator(`[data-fk="a:${id}:${value}"]`);
  await option.check();
  await expect(option).toBeChecked();
}
const reset = (page, info, id) => card(page, id).getByRole('button', { name: say(info, 'Antwort zurücksetzen', /^Reset/) }).click();
const report = (page) => page.locator('a.rail-item[href="#/dsgvo/bericht"]');
const finish = (page, info) => page.getByRole('button', { name: say(info, 'Erneut abschließen', 'Complete again') }).click();
const measures = async (page) => (await docOf(page)).measures.items;

test('a completion with an open DPIA check is confirmed, marked and named in the files @dark', async ({ page }, info) => {
  await openExample(page, info);
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const g = JSON.parse(JSON.stringify(store.doc.gdpr));
    // No criterion and no fact that requires a DPIA; one item of the must-list stays unclear.
    for (const id of Object.keys(g.answers)) if (/^(dsfa-\d|dsfa-muss-|daten-[1-4]$|avv-2)/.test(id)) g.answers[id] = 'no';
    g.answers['dsfa-muss-3'] = 'unclear';
    g.sectionAnswers = Object.fromEntries(Object.entries(g.sectionAnswers).map(([s, a]) => [s, Object.fromEntries(Object.keys(a).map((id) => [id, g.answers[id]]))]));
    store.set('gdpr', g);
  });
  await go(page, 'dsgvo/bericht');
  const onward = page.getByRole('button', { name: say(info, 'Weiter zu Entscheidung & Freigabe', 'Continue to decision & release') });
  await expect(onward).toHaveCount(0);
  await finish(page, info);
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText(say(info, 'offener DSFA-Prüfung', 'open DPIA check'));
  await page.keyboard.press('Escape');
  await expect(report(page)).toContainText(say(info, 'Seit Abschluss geändert', 'Changed since'));
  await finish(page, info);
  await dialog.locator('.btn.pri').click();
  await expect(page.locator('.ds-report .callout.warn').first()).toContainText(say(info, 'mit offener DSFA-Prüfung abgeschlossen', 'completed with an open DPIA check'));
  await expect(report(page)).toContainText(say(info, 'DSFA-Prüfung offen', 'DPIA check open'));
  await expectCleanLayout(page);
  const csv = await download(page, () => page.locator('#ds-exports').getByRole('button', { name: /CSV/ }).click());
  expect(csv.text).toMatch(say(info, /"Abschluss der Bewertung";"Am .* abgeschlossen, DSFA-Prüfung offen"/, /"Completion of the assessment";"Completed on .*, DPIA check open"/));
  await go(page, 'portfolio');
  await go(page, 'dsgvo/bericht');
  await onward.click();
  await expect(page).toHaveURL(/#\/freigabe/);
});

test('checkpoints and recommendations lead to one measure and back', async ({ page }, info) => {
  await openExample(page, info);
  const before = (await measures(page)).length;
  await answer(page, 'tom-2', 'no');
  await answer(page, 'rolle-1', 'unclear');
  await page.locator('[data-fk="tab:pruef"]').click();
  await page.locator('[data-fk="mc:security-measures-gap"]').click();
  // The recommendation without a checkpoint of its own.
  const own = page.locator('.ds-rec').filter({ hasText: say(info, 'Rollenklärung durchführen', 'Perform role clarification') });
  await own.getByRole('button', { name: say(info, 'Maßnahme anlegen', 'Create measure') }).click();
  await expect(own.getByRole('button', { name: say(info, 'Maßnahme öffnen', 'Open measure') })).toBeVisible();
  const [checkpoint, recommendation] = (await measures(page)).slice(before);
  expect(checkpoint.links).toEqual([{ type: 'gdprCheckpoint', flagId: 'security-measures-gap' }]);
  expect([recommendation.origin.type, recommendation.links]).toEqual(['gdpr', []]);

  // A confirmed measure stays at its checkpoint until the answer changes.
  await page.evaluate((id) => window.__rkfShell.ctx.store.update('measures', (ms) => ({ ...ms, items: ms.items.map((m) => (m.id === id ? { ...m, status: 'verified' } : m)) })), checkpoint.id);
  const flag = page.locator('#ds-flag-security-measures-gap');
  await expect(flag).toContainText(say(info, 'Wirksamkeit bestätigt', 'Verified effective'));
  await flag.getByRole('button', { name: say(info, 'Maßnahme öffnen', 'Open measure') }).click();
  await reload(page);
  const link = page.locator('main button.chip').filter({ hasText: say(info, 'DSGVO-Prüfpunkt', 'GDPR checkpoint') });
  await link.click();
  await expect(flag).toBeVisible();
  await answer(page, 'tom-2', 'yes');
  await go(page, `massnahmen?m=${checkpoint.id}`);
  await link.click();
  await expect(page.locator('.ds-side .callout.info')).toContainText(say(info, 'ergibt sich aus den jetzigen Antworten nicht mehr', 'no longer lead to the checkpoint'));
});

test('obligation blocks stay as they are left, name their duty and show answers against them', async ({ page }, info) => {
  await openExample(page, info);
  await answer(page, 'rechtsgrund-1', 'none');
  await page.locator('[data-fk="tab:nachweis"]').click();
  const block = page.locator('.ds-blk').first();
  const open = (b = block) => b.evaluate((e) => e.open);
  expect(await open(), 'a block with a contradiction is open').toBe(true);
  await expect(block.locator('.callout.warn')).toContainText(say(info, 'als erfüllt gemeldet', 'reported as fulfilled'));
  const status = block.getByRole('group', { name: say(info, 'Status: Rechtsgrundlage je Verarbeitungszweck bestimmt und dokumentiert', 'Status: Legal basis determined and documented for each processing purpose') });
  await status.locator('[value="in-progress"]').check();
  await status.locator('[value=fulfilled]').check();
  await expect(status.locator('[value=fulfilled]')).toBeFocused();
  await block.locator('.ds-ev').first().fill('Contract file 17');
  await page.keyboard.press('Tab');
  await expect(block.locator('.ds-req').nth(1).locator('input:checked')).toBeFocused();
  await expect.poll(async () => JSON.stringify((await docOf(page)).gdpr.compliance)).toContain('Contract file 17');
  expect(await open()).toBe(true);
  await block.locator(':scope > summary').click();
  const other = page.locator('.ds-blk').nth(2);
  await other.locator(':scope > summary').click();
  await other.locator('[value=open]').first().check();
  expect([await open(), await open(other)]).toEqual([false, true]);
  await expectCleanLayout(page);
  await block.locator(':scope > summary').click();
  await block.locator('.callout.warn .chip').click();
  await expect(page.locator('#ds-flag-art6-no-basis')).toBeVisible();
});

for (const where of ['bewertung?tab=nachweis', 'bericht'])
  test(`after typing evidence, the next click and the next field get their input: ${where}`, async ({ page }, info) => {
    await openExample(page, info);
    await go(page, `dsgvo/${where}`);
    if (where === 'bericht') await page.locator('#rpt-obl > summary').click();
    const block = page.locator('.ds-blk').first();
    await block.locator(':scope > summary').click();
    const [first, second] = [0, 1].map((n) => block.locator('.ds-req').nth(n));
    const controls = async () => {
      const all = (await docOf(page)).gdpr.compliance.controls;
      const ids = await block.locator('.ds-ev').evaluateAll((list) => list.map((e) => e.getAttribute('data-fk').slice(3)));
      return ids.slice(0, 2).map((id) => all[Object.keys(all).find((key) => key.endsWith(id))]);
    };
    const type = async (req, text) => {
      await req.locator('.ds-ev').click();
      await page.keyboard.type(text);
    };
    // Stored while typing: closing the page with the cursor in the field loses nothing.
    await type(first, 'AAA');
    expect((await controls())[0].evidence).toContain('AAA');
    await first.locator('[data-st="in-progress"]').click();
    await expect(first.locator('[value="in-progress"]')).toBeChecked();
    await type(first, 'BBB');
    await second.locator('[data-st=open]').click();
    await expect(second.locator('[value=open]')).toBeChecked();
    await type(first, 'CCC');
    await type(second, 'DDD');
    await expect(second.locator('.ds-ev')).toBeFocused();
    await type(first, 'EEE');
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    await page.keyboard.type('FFF');
    const [one, two] = await controls();
    expect([one.status, two.status]).toEqual(['in-progress', 'open']);
    for (const text of ['AAA', 'BBB', 'CCC', 'EEE']) expect(one.evidence).toContain(text);
    for (const text of ['DDD', 'FFF']) expect(two.evidence).toContain(text);
    await type(first, 'GGG');
    const filter = page.locator('label').filter({ hasText: say(info, 'Nur noch nicht erfüllte', 'Show only requirements not yet') });
    await filter.click();
    await expect(filter.locator('input')).toBeChecked();
  });

test('contradictions and effects are visible where they arise, undo keeps a later answer', async ({ page }, info) => {
  await openExample(page, info);
  await page.evaluate(() => window.__rkfShell.ctx.store.update('project', (p) => ({ ...p, systemProfile: { ...p.systemProfile, users: ['minors', 'vulnerable'] } })));
  await answer(page, 'dsfa-7', 'no');
  await answer(page, 'daten-3', 'no');
  const note = page.locator('[data-plaus-rule=profile-vulnerable]');
  await expect(note).toContainText(say(info, 'Angabe „Minderjährige“, „Schutzbedürftige Personen“ im Systemprofil', 'entry “Minors”, “Vulnerable persons” in the system profile'));
  await expectCleanLayout(page);
  await note.getByRole('button', { name: say(info, 'Zur Systeminfo', /system info/i) }).click();
  await expect(page).toHaveURL(/#\/system$/);

  await answer(page, 'avv-4', 'no');
  await card(page, 'avv-4').locator('.ds-conseq').getByRole('button', { name: say(info, 'bleibt: Transferprüfung fehlt', /^remains: /) }).click();
  await expect(page.locator('#ds-flag-transfer-assessment-missing')).toBeVisible();

  await go(page, 'dsgvo/bewertung?q=scope-industry');
  await reset(page, info, 'scope-industry');
  await page.locator('[data-fk="a:scope-industry:finance"]').check();
  await page.locator('.toast').getByRole('button', { name: say(info, 'Rückgängig', 'Undo') }).click();
  await expect(page.locator('.toast')).toContainText(say(info, 'Nicht rückgängig gemacht', 'Not undone'));
  expect((await docOf(page)).gdpr.answers['scope-industry']).toBe('finance');
  await reset(page, info, 'scope-industry');
  await page.locator('.toast').getByRole('button', { name: say(info, 'Rückgängig', 'Undo') }).click();
  expect((await docOf(page)).gdpr.answers['scope-industry']).toBe('finance');
});
