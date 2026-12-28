// AI risk check: rating at the limits of the risk models, results, comparison, own catalogue, own threats,
// links between threats and measures, and the risk model of a portfolio profile.
import {
  docOf, download, expect, expectCleanLayout, go, openApp, openExample, reload, say, test,
} from './helpers.mjs';

const main = (page) => page.locator('main');
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const row = (page, no) => page.locator(`.wb-row[data-key="${no}"]`);
const toast = (page) => page.locator('.toast');
const json = (name, value) => ({ name, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(value)) });
const both = (s, axes) => ({ s, ...Object.fromEntries(['inherent', 'residual'].flatMap((p) => Object.entries(axes).map(([k, v]) => [`${p}:${k}`, v]))) });
const CRITICAL = both(3, { lto: 4, vf: 4 });

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-27T10:00:00'));
});

/** Marks a threat as relevant and picks levels: { s: 3, 'inherent:lto': 4, … }. */
async function rate(page, no, levels) {
  await go(page, `risiko/bedrohungen?t=${no}`);
  await page.locator('[data-fk=rel-yes]').click();
  for (const [axis, value] of Object.entries(levels)) await page.locator(`[data-fk="sc:${no}:${axis}:${value}"]`).click();
}
async function catalogMenu(page, info, item) {
  await go(page, 'risiko/bedrohungen');
  await main(page).getByRole('button', { name: say(info, /^Katalog/, /^Catalog/) }).click();
  const entry = page.getByRole('menuitem', { name: item });
  if (item) await entry.click();
}
async function importCatalog(page, info, threats) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser'),
    catalogMenu(page, info, say(info, /^Katalog importieren/, /^Import catalog/i)),
  ]);
  await chooser.setFiles(json('catalog.json', { schemaVersion: '3.1', catalogId: 'acme.catalog', name: 'Acme', version: '1.0', threats }));
}
const own = (number, name, more = {}) => ({ id: `T-${String(number).padStart(3, '0')}`, number, name, phaseId: 'production', riskType: 'tech', ...more });
async function addOwnThreat(page, info, name) {
  await catalogMenu(page, info, say(info, /^Eigene Bedrohung anlegen/, /^Create own threat/));
  const dialog = page.getByRole('dialog');
  await dialog.locator('#ct-name').fill(name);
  await dialog.locator('.btn.pri').click();
  await expect(dialog).toHaveCount(0);
}
async function accept(page, info, no) {
  await go(page, `freigabe?t=${no}`);
  await page.getByRole('radio', { name: say(info, 'Risiko akzeptieren', 'Accept risk') }).check();
  await main(page).getByLabel(say(info, 'Entschieden von', 'Decided by'), { exact: true }).fill('Board');
  await main(page).getByLabel(say(info, 'Begründung', 'Justification'), { exact: true }).fill('Limited');
  await button(main(page), say(info, 'Entscheidung festhalten', 'Record decision')).click();
}
/** Sets a portfolio profile with the 3 × 3 matrix; returns the open manager. */
async function matrixProfile(page, info) {
  await go(page, 'portfolio');
  await button(main(page), say(info, 'Individualisierung', 'Customization')).click();
  const dialog = page.locator('.cust-dlg');
  const template = await download(page, () => button(dialog, say(info, 'JSON-Vorlage speichern', 'Save JSON template')).click());
  const profile = JSON.parse(template.text);
  profile.riskConfiguration.presetId = 'iso-3x3';
  await page.locator('#rkf-customization-file-input').setInputFiles(json('profile.json', profile));
  await button(dialog, say(info, 'Datei vorprüfen', 'Validate file')).click();
  await button(dialog, say(info, 'Als Portfolio-Profil übernehmen', 'Set as portfolio profile')).click();
  await expect(dialog).toContainText(say(info, 'Aktives Portfolio-Profil', 'Active portfolio profile'));
  return dialog;
}

test('results and overview name the same next step, open ratings stay named', async ({ page }, info) => {
  await openApp(page);
  await rate(page, 1, CRITICAL);
  await go(page, 'uebersicht');
  const step = await page.locator('.next-step .stack-s > span').innerText();
  await go(page, 'risiko/auswertung');
  const result = page.locator('.rk-result');
  await expect(result).toHaveAttribute('data-result-state', 'decide');
  await expect(result).toContainText(say(info, 'Ohne Entscheidung zur Relevanz: 78.', 'Without a decision on relevance: 78.'));
  await expect(result).toContainText(step);
  // From the results over the chains to the comparison and back.
  const head = main(page).locator('.page-h');
  await button(head, say(info, 'Wirkungsketten', 'Threat chains')).click();
  await expect(page).toHaveURL(/wirkungsketten$/);
  await button(head, say(info, 'Vergleich', 'Comparison')).click();
  await expect(page).toHaveURL(/vergleich$/);
  await button(head, say(info, 'Zurück zu den Wirkungsketten', 'Back to threat chains')).click();
  await button(head, say(info, 'Zurück zur Auswertung', 'Back to results')).click();
  await expect(page).toHaveURL(/auswertung$/);
});

/** Labels, values and line heights of the key figures of the results. */
const figures = (page) =>
  page.locator('.rk-kpi').evaluateAll((tiles) =>
    tiles.map((e) => {
      const [b, label] = [e.querySelector('b'), e.querySelector('span')];
      const top = e.getBoundingClientRect().top;
      return { value: b.innerText, label: label.innerText, row: Math.round(top), line: Math.round(label.getBoundingClientRect().top - top) };
    }),
  );

test('results show figures only where there are ratings', async ({ page }, info) => {
  await openApp(page);
  const state = page.locator('[data-aw-state]');
  const nav = page.locator('.rail-item[href="#/risiko/auswertung"]');
  const open = say(info, 'Offene Bewertungen zeigen', 'Show open ratings');
  const none = async (id) => {
    await go(page, 'risiko/auswertung');
    await expect(state).toHaveAttribute('data-aw-state', id);
    await expect(page.locator('.rk-kpi, .rk-map, .rk-result, .rk-partial')).toHaveCount(0);
    await expect(main(page).locator('.btn.pri:visible').first()).toBeVisible();
  };
  await none('undecided');

  // Relevant, but not rated: no zeros, the way to the open ratings.
  await rate(page, 1, {});
  await none('unrated');
  await expect(nav).toContainText(say(info, '1 relevant, Restrisiko noch nicht bewertet', '1 relevant, residual risk not rated yet'));
  await expectCleanLayout(page);
  await go(page, 'freigabe');
  await expect(main(page)).toContainText(say(info, 'Noch ist kein Restrisiko bewertet.', 'No residual risk is rated yet.'));
  await go(page, 'risiko/auswertung');
  await button(state, open).click();
  await expect(page).toHaveURL(/bedrohungen$/);
  await expect(page.locator('.wb-row')).toHaveCount(1);

  // Only the inherent risk: its levels, one matrix.
  await rate(page, 1, { s: 3, 'inherent:lto': 4, 'inherent:vf': 4 });
  await go(page, 'risiko/auswertung');
  const inherent = say(info, 'Kritisch (inhärent)', 'Critical (inherent\u00a0risk)');
  expect((await figures(page)).map((f) => [f.value, f.label]).slice(0, 2)).toEqual([['1', say(info, 'Relevante Bedrohungen', 'Relevant threats')], ['1', inherent]]);
  await expect(page.locator('.rk-partial')).toContainText(say(info, 'Das Restrisiko ist noch nicht bewertet.', 'The residual risk is not rated yet.'));
  await expect(page.locator('.rk-map .mx')).toHaveCount(1);
  await expect(page.locator('.rk-map-none')).toContainText(say(info, 'Noch kein Restrisiko bewertet.', 'No residual risk rated yet.'));
  await page.locator('.rk-kpi', { hasText: inherent }).click();
  await expect(page.locator('.rk-res tbody tr')).toHaveCount(1);

  // One of two is rated: the note names the other one, once, and a favorable level is not final.
  await rate(page, 1, { 'residual:lto': 1, 'residual:vf': 1 });
  await rate(page, 2, {});
  await go(page, 'risiko/auswertung');
  const note = page.locator('.rk-partial');
  await expect(note).toHaveAttribute('data-open-ratings', '1');
  await expect(note).toContainText(say(info, '1 von 2 relevanten Bedrohungen ist noch nicht vollständig bewertet.', '1 of 2 relevant threats is not fully rated yet.'));
  await expect(button(note, open)).toBeVisible();
  const tiles = await figures(page);
  expect(tiles.map((f) => f.value)).toEqual(['2', say(info, '11,0 → 5,0', '11.0 → 5.0'), '1', '0', '0', '0', '1']);
  for (const row of new Set(tiles.map((f) => f.row))) expect(new Set(tiles.filter((f) => f.row === row).map((f) => f.line)).size).toBe(1);
  await expect(nav).toContainText(say(info, 'höchstes Restrisiko bisher Niedrig', 'highest residual risk Low so far'));
  await expectCleanLayout(page);
  await go(page, 'freigabe');
  await expect(main(page)).toContainText(say(info, 'Bisher ist kein Restrisiko hoch oder kritisch.', 'No residual risk is high or critical so far.'));
  await go(page, 'uebersicht');
  await expect(page.locator('.ov-tile').first()).toContainText(say(info, '1 noch nicht bewertet', '1 not rated yet'));
  await go(page, 'portfolio');
  await expect(main(page)).toContainText(say(info, 'bisher kein Hoch oder Kritisch', 'no high or critical so far'));

  // Every threat is decided as not relevant: a result of its own, no missing rating.
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const no = { ...store.get('assessments')[1], relevant: false };
    store.set('assessments', Object.fromEntries(Array.from({ length: 79 }, (_, i) => [i + 1, no])));
  });
  await none('none');
  await go(page, 'portfolio');
  await expect(main(page)).toContainText(say(info, 'keine relevante Bedrohung', 'no relevant threat'));
});

test('open ratings of a merged threat lead to the threat it became part of', async ({ page }, info) => {
  await openApp(page);
  await importCatalog(page, info, [own(1, 'First'), own(2, 'Second'), own(3, 'Former', { status: 'retired', retiredIn: '1.0', successorThreatIds: ['T-002'] })]);
  await expect(page.locator('.wb-row')).toHaveCount(2);
  await rate(page, 1, { s: 3, 'inherent:lto': 4, 'inherent:vf': 4 });
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const all = store.get('assessments');
    store.set('assessments', { ...all, 3: all[1] });
  });
  await rate(page, 1, { 'residual:lto': 1, 'residual:vf': 1 });
  await go(page, 'risiko/auswertung');
  const note = page.locator('.rk-partial');
  await expect(note).toContainText(say(info, '1 von 2 relevanten Bedrohungen ist', '1 of 2 relevant threats is'));
  await expect(note).toContainText(say(info, 'eine zusammengeführte Bedrohung', 'merged threat'));
  await expectCleanLayout(page);
  await note.getByRole('button').click();
  await expect(page.locator('.rk-dt')).toHaveText('Second');
});

test('a missing residual risk keeps the threats open everywhere', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'risiko/bedrohungen?t=1');
  const state = page.locator('.rail-item[href="#/risiko/bedrohungen"] .sr-only');
  await expect(state).toHaveText(say(info, 'abgeschlossen', 'completed'));
  await page.locator('.rk-panel.residual').getByRole('button', { name: say(info, 'Auswahl leeren', 'Clear selection') }).click();
  await expect(state).toHaveText(say(info, 'in Bearbeitung', 'in progress'));
  const one = say(info, '1 offen bis zum Abschluss', '1 open until completion');
  await expect(page.locator('.rk-queue')).toContainText(one);
  await go(page, 'uebersicht');
  await expect(page.locator('.ov-tile').first()).toContainText(one);
  await go(page, 'portfolio');
  await expect(main(page)).toContainText(say(info, '0 abgeschlossen', '0 completed'));
});

test('an address with an unknown threat or measure says so once', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'uebersicht');
  for (const [route, id] of [['risiko/bedrohungen?t=999', '#999'], ['freigabe?t=999', '#999'], ['massnahmen?m=MSR-999', 'MSR-999']]) {
    await go(page, route);
    await expect(toast(page)).toContainText(`${id} ${say(info, 'gibt es in diesem Assessment nicht', 'does not exist in this assessment')}`);
    await expect(page).toHaveURL(new RegExp(`#/${route.split('?')[0]}$`));
  }
});

test('an own catalogue: reasons, adaptations, information, history and the way back', async ({ page }, info) => {
  await openApp(page);
  await importCatalog(page, info, [own(1, 'First'), own(1, 'Same identifier')]);
  await expect(toast(page)).toContainText(say(info, 'Die Kennung T-001 kommt mehrfach vor (Eintrag 2).', 'The identifier T-001 occurs more than once (entry 2).'));
  await expect(page.locator('.wb-row')).toHaveCount(79);

  // What is adapted stands in the dialog before anything is applied.
  await importCatalog(page, info, [own(1, 'First', { phaseId: 'mars', groupId: 'none' }), own(2, 'Second')]);
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('[data-catalog-change=adapted]')).toContainText(say(info, 'übernommen als „Produktion“ (Eintrag 1)', 'applied as “Production” (entry 1)'));
  await expectCleanLayout(page);
  await button(dialog, say(info, 'Katalog übernehmen', 'Apply catalog')).click();
  await expect(page.locator('.wb-row')).toHaveCount(2);
  await expect(row(page, 1).locator('.wb-meta')).toHaveText(say(info, 'Produktion', 'Production'));

  await catalogMenu(page, info, say(info, /^Basis und Benutzerdefiniert/, /^Base and custom/i));
  await expect(dialog).toContainText(say(info, '2 Bedrohungen im eigenen Katalog', '2 threats in the own catalog'));
  await expect(dialog).not.toContainText(say(info, 'Datenschutzrelevant', 'Privacy relevant'));
  await page.keyboard.press('Escape');
  await catalogMenu(page, info, say(info, /^Mitgelieferten Katalog verwenden/, /^Use shipped catalog/));
  await expect(page.locator('.wb-row')).toHaveCount(79);
  expect((await reload(page)).threatCatalog).toBeUndefined();
  await catalogMenu(page, info, say(info, /^Katalog-Versionsverlauf/, /^Catalog version history/));
  await expect(dialog.locator('.subtle')).toHaveText([
    new RegExp(say(info, 'Katalog importiert: Mitgelieferter', 'Catalog imported: Shipped')),
    new RegExp(say(info, 'Katalog importiert: Acme 1.0', 'Catalog imported: Acme 1.0')),
  ]);
  await page.keyboard.press('Escape');
  await page.locator('[data-wb=legend]').click();
  await expect(page.locator('.pop').last()).toContainText(say(info, 'blendet keine aus', 'hides none'));
});

test('a removed own threat ends its decision, and undo brings both back', async ({ page }, info) => {
  await openApp(page);
  await addOwnThreat(page, info, 'Own threat');
  await rate(page, 101, CRITICAL);
  await accept(page, info, 101);
  await go(page, 'risiko/bedrohungen?t=101');
  await button(page.locator('.rk-dnav'), say(info, 'Entfernen', 'Remove')).click();
  await expect.poll(async () => (await docOf(page)).customThreats).toHaveLength(0);
  const { oversight } = await docOf(page);
  expect(oversight.decisions).toEqual({});
  expect(oversight.decisionHistory.map((d) => d.threatKey)).toEqual(['101']);
  await toast(page).getByRole('button', { name: say(info, 'Rückgängig', 'Undo') }).click();
  await expect.poll(async () => Object.keys((await docOf(page)).oversight.decisions)).toEqual(['101']);
  expect((await docOf(page)).customThreats.map((x) => x.name)).toEqual(['Own threat']);
});

test('the search finds regulations by the name and reference shown', async ({ page }, info) => {
  await openExample(page, info, 'rechnungsagent', 'risiko/bedrohungen?t=10');
  const search = main(page).locator('input[data-search]');
  for (const text of say(info, ['EU-KI-VO', 'Art. 15 Abs. 5'], ['EU AI Act', 'Article 15(5)'])) {
    await expect(page.locator('#rk-referenzen')).toContainText(text);
    await search.fill(text);
    await expect.poll(() => page.locator('.wb-row').count()).toBeLessThan(79);
    await expect(row(page, 10)).toHaveCount(1);
    await search.fill('');
    await expect(page.locator('.wb-row')).toHaveCount(79);
  }
});

test('the baseline: an empty state is explained, a saved version names its date once', async ({ page }, info) => {
  await openApp(page);
  await go(page, 'risiko/vergleich');
  await main(page).locator('.btn.pri').click();
  await expect(toast(page)).toContainText(say(info, 'Noch ist keine Bedrohung entschieden.', 'No threat is decided yet.'));
  await rate(page, 1, CRITICAL);
  await page.keyboard.press('Control+s');
  const dialog = page.getByRole('dialog');
  await dialog.locator('textarea').fill('First rating');
  await download(page, () => dialog.locator('.btn.pri').click());
  await go(page, 'risiko/vergleich');
  const summary = main(page).locator('details.disc > summary').first();
  await expect(summary).toContainText(say(info, 'gegenüber v1.1, 27.12.2026', 'v1.1, Dec 27, 2026'));
  expect((await summary.innerText()).match(/2026/g)).toHaveLength(1);
});

test('a new measure in the register is linked to threats', async ({ page }, info) => {
  await openApp(page);
  await rate(page, 2, { s: 2, 'inherent:lto': 4, 'inherent:vf': 4, 'residual:lto': 1, 'residual:vf': 1 });
  await go(page, 'massnahmen');
  await page.locator('#mr-create').click();
  await main(page).getByLabel(say(info, /^Titel/, /^Title/)).fill('Signed models only');
  const choice = page.locator('#mf-threat');
  await expect(choice.locator('optgroup').first().locator('option')).toHaveCount(1);
  for (const key of ['2', '1', '3']) await choice.selectOption(key);
  await expect(choice).toBeFocused();
  const linked = page.locator('[data-linked-threats] li');
  await expect(linked).toHaveCount(3);
  await expectCleanLayout(page);
  await linked.nth(1).getByRole('button').click();
  await expect(linked).toHaveCount(2);
  await expect(main(page).getByLabel(say(info, /^Titel/, /^Title/))).toHaveValue('Signed models only');
  await page.locator('#mf-save').click();
  await expect(page.locator('.mr-detail')).toContainText('#2 ');
  expect((await docOf(page)).measures.items.map((m) => [m.origin.type, m.links])).toEqual([
    ['manual', [{ type: 'threat', threatId: 2 }, { type: 'threat', threatId: 3 }]],
  ]);
  // The measure counts at the threat: the reduction rests on a planned measure now.
  await go(page, 'risiko/bedrohungen?t=2');
  await expect(page.locator('[data-note=residual-only-planned]')).toBeVisible();
  await expect(page.locator('#rk-massnahmen')).toContainText(say(info, '1 im Maßnahmen-Register', '1 in the measures register'));
});

test('long names without a space stay inside their frame', async ({ page }, info) => {
  const name = `https://intranet.example.org/${'a'.repeat(120)}`;
  await openApp(page);
  await addOwnThreat(page, info, name);
  await rate(page, 101, CRITICAL);
  await page.locator('#own-101').fill(name);
  await page.locator('#own-101').press('Enter');
  for (const route of ['risiko/bedrohungen?t=101', 'risiko/auswertung', 'risiko/wirkungsketten?t=101', 'risiko/vergleich']) {
    await go(page, route);
    if (route.endsWith('vergleich')) await main(page).locator('.btn.pri').click();
    await expect(main(page)).toContainText(route.endsWith('vergleich') ? 'v1.0' : name);
    await expectCleanLayout(page);
  }
  await go(page, 'risiko/bedrohungen');
  await main(page).locator('input[data-search]').fill('x'.repeat(400));
  await expect(page.locator('.wb-row')).toHaveCount(0);
  await expectCleanLayout(page, [1440]);
});

test('a profile with another risk model: refused with its reason, otherwise the proposals say why not', async ({ page }, info) => {
  await openApp(page);
  let dialog = await matrixProfile(page, info);
  const target = dialog.locator('.rkf-customization-assignment-panel--target');
  // The only assessment is open: the way on is a new one, which gets the profile.
  await dialog.locator('select').last().selectOption({ index: 1 });
  await expect(dialog).toContainText(say(info, 'oder legen Sie ein neues an', 'or create a new one'));
  await page.keyboard.press('Escape');
  await rate(page, 1, {});
  await page.evaluate(() => window.__rkfShell.ctx.store.renameAssessment(window.__rkfShell.ctx.store.activeId, 'Begun'));
  await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
  await page.getByRole('menuitem', { name: say(info, /^Neues Assessment/, /^New assessment/) }).click();
  await button(page.getByRole('dialog'), say(info, 'Ohne Sicherung weiter', 'Continue without backup')).click();
  await button(page.getByRole('dialog'), say(info, 'Neues Assessment starten', 'Start new assessment')).click();
  await expect.poll(() => page.evaluate(() => window.__rkfShell.ctx.store.doc.riskModel?.id)).toBe('iso-3x3');

  await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
  const entry = page.getByRole('menuitem', { name: say(info, /^KI-Vorschläge öffnen/, /^Open AI proposals/) });
  await expect(entry).toHaveAttribute('aria-disabled', 'true');
  await expect(entry).toContainText(say(info, 'Nur mit dem Standardmodell', 'Only with the standard model'));
  await page.keyboard.press('Escape');

  await go(page, 'portfolio');
  await button(main(page), say(info, 'Individualisierung', 'Customization')).click();
  dialog = page.locator('.cust-dlg');
  // The first assessment has a relevant threat, so its risk model is fixed.
  await dialog.locator('select').last().selectOption({ label: 'Begun' });
  await expect(target).toContainText(say(info, 'Zuweisung nicht möglich', 'Assignment not possible'));
  await expect(target).toContainText(say(info, 'Sein Risikomodell steht deshalb fest', 'so its risk model is fixed'));
  await expect(button(dialog, say(info, 'Zuweisung bestätigen', 'Confirm assignment'))).toBeDisabled();
});
