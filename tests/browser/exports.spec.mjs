// Exported files read back: they agree with the view, name what is still open and lose nothing that was
// recorded.
import { docOf, download, expect, expectCleanLayout, go, openApp, openExample, say, test } from './helpers.mjs';
import { after, paragraphs, pdfText, unzip, valueOf, workbook } from './files.mjs';

test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-27T10:00:00')));

const main = (page) => page.locator('main');
const labelled = (page, info, de, en) => main(page).getByLabel(say(info, de, en), { exact: true });
const button = (scope, info, de, en) => scope.getByRole('button', { name: say(info, de, en), exact: true });
/** Downloads the file behind a button of a card in "Exports & reports"; `n`: position of the button. */
async function card(page, id, n = 0) {
  await go(page, 'export');
  return download(page, () => page.locator(`[data-card="${id}"] .xc-actions .btn`).nth(n).click());
}
/** Report in the language of the interface: the first button is German, the second English. */
const pdf = async (page, info, id) => pdfText((await card(page, id, say(info, 0, 1))).bytes);
const sheets = async (page, id) => workbook((await card(page, id)).bytes);
/** Opens the dialog of the Word report. */
async function wordDialog(page) {
  await go(page, 'export');
  await page.locator('[data-card="cross-docx"] .xc-actions .btn').click();
  return page.getByRole('dialog');
}
async function word(page, info) {
  const dialog = await wordDialog(page);
  return paragraphs((await download(page, () => button(dialog, info, 'Erstellen', 'Create').click())).bytes);
}
async function nameSystem(page) {
  await go(page, 'system');
  await page.locator('#si-name').fill('Chatbot');
  await page.locator('#si-name').blur();
}
async function rate(page, no, levels) {
  await go(page, `risiko/bedrohungen?t=${no}`);
  await page.locator('[data-fk=rel-yes]').click();
  for (const level of levels) await page.locator(`[data-fk="sc:${no}:${level}"]`).click();
}
const HIGH = ['s:3', 'inherent:lto:4', 'inherent:vf:4', 'residual:lto:4', 'residual:vf:4'];
async function recordCheck(page, info, id, result) {
  await go(page, `massnahmen?m=${id}`);
  await page.locator(`#ev-result input[value=${result}]`).check();
  await page.locator('#ev-checkedBy').fill('Internal audit');
  await page.locator('#ev-reference').fill('Audit report 118');
  await button(main(page), info, 'Nachweis speichern', 'Save evidence').click();
  await expect.poll(async () => (await docOf(page)).oversight?.evidence[id]?.length).toBe(1);
}
/** Decides on the high residual risks of the example, all or the first only. */
async function decide(page, info, { all = true } = {}) {
  await go(page, 'freigabe');
  await main(page).getByRole('radio', { name: say(info, 'Risiko akzeptieren', 'Accept risk') }).check();
  await labelled(page, info, 'Entschieden von', 'Decided by').fill('Head of Finance');
  await labelled(page, info, 'Begründung', 'Justification').fill('Payments need the approval of two people.');
  if (!all) return button(main(page), info, 'Entscheidung festhalten', 'Record decision').click();
  await main(page).getByText(say(info, 'Auch für weitere Restrisiken festhalten', 'Record for other residual risks as well')).click();
  await button(main(page), info, 'Alle offenen auswählen', 'Select all open ones').click();
  await main(page).getByRole('button', { name: say(info, /^Vorschau für/, /^Preview for/) }).click();
  await page.getByRole('dialog').locator('.btn.pri').click();
  return expect(page.getByRole('dialog')).toHaveCount(0);
}
async function release(page, info) {
  await go(page, 'freigabe?tab=release');
  await main(page).getByRole('radio', { name: say(info, /^Mit Auflagen freigeben/, /^Release with conditions/) }).check();
  await labelled(page, info, 'Entschieden von', 'Decided by').fill('Management board');
  await labelled(page, info, 'Auflagen', 'Conditions').fill('Evidence by the end of January');
  await button(main(page), info, 'Entscheidung festhalten', 'Record decision').click();
  await expect(page.locator('#fg-note-h')).toBeFocused();
}

test('a measure without effect or a rejected one carries no reduction, in the view, the release and every report', async ({ page }, info) => {
  await openExample(page, info);
  const claim = say(info, 'Jede Absenkung ist durch umgesetzte Maßnahmen belegt', 'Every reduction is supported by implemented mitigations');
  const planned = say(info, /Bei 1 Bedrohung liegt das Restrisiko .* noch nicht umgesetzt/, /for 1 threat the residual risk .* not implemented yet/);
  await go(page, 'risiko/auswertung');
  await expect(main(page)).not.toContainText(planned);
  expect(await pdf(page, info, 'tr-pdf')).toContain(claim);

  await recordCheck(page, info, 'MSR-022', 'ineffective');
  await go(page, 'risiko/auswertung');
  await expect(main(page)).toContainText(planned);
  const text = await pdf(page, info, 'tr-pdf');
  expect(text).not.toContain(claim);
  expect(text).toContain(say(info, 'deren letzte Prüfung keine Wirkung ergab', 'whose last check found no effect'));
  expect((await word(page, info)).some((x) => say(info, /^Hinweis: Bei 1 Bewertung/, /^Note: for 1 evaluation/).test(x))).toBe(true);

  // The only measure of another threat is given up: its item in the rating still says "done".
  await page.evaluate(() => window.__rkfShell.ctx.store.update('measures', (ms) => {
    ms.items.find((m) => m.id === 'MSR-010').status = 'rejected';
    return ms;
  }));
  expect(await pdf(page, info, 'tr-pdf')).toMatch(say(info, /ohne dass eine Maßnahme dokumentiert ist|ist keine Maßnahme dokumentiert/, /no mitigation is documented|without a documented mitigation/));
});

test('reports name the decisions and the release, and say when the release is outdated', async ({ page }, info) => {
  test.setTimeout(90_000);
  await openExample(page, info);
  const [need, noRecord] = [say(info, /erfordern eine Entscheidung/, /require a decision/), say(info, /keinen Freigabevermerk|entschieden am/, /no approval record|decided on/)];
  expect(await pdf(page, info, 'tr-pdf')).not.toMatch(need);
  // Without a release the report does not speak of one.
  expect(await pdf(page, info, 'kivo-pdf')).not.toMatch(noRecord);

  await decide(page, info, { all: false });
  await expect.poll(async () => Object.keys((await docOf(page)).oversight?.decisions || {}).length).toBe(1);
  expect(await pdf(page, info, 'tr-pdf')).toContain(say(info, 'Hohe und kritische Restrisiken: 6, davon 1 entschieden und 5 offen.', 'High and critical residual risks: 6, of which 1 decided and 5 open.'));

  await decide(page, info);
  await release(page, info);
  const decisions = say(info, 'Hohe und kritische Restrisiken: 6, davon 6 entschieden und 0 offen.', 'High and critical residual risks: 6, of which 6 decided and 0 open.');
  const recorded = say(info, 'Mit Auflagen freigegeben, entschieden am 27. Dezember 2026 von Management board. Nächste Überprüfung am 27. Juni 2027. Einzelheiten enthält der Freigabevermerk.', 'Released with conditions, decided on 27 December 2026 by Management board. Next review on 27 June 2027. The release note contains the details.');
  const risk = await pdf(page, info, 'tr-pdf');
  expect(risk).toContain(decisions);
  // The report has the release as a chapter and refers to it instead of the note.
  const inNote = say(info, ' Einzelheiten enthält der Freigabevermerk.', ' The release note contains the details.');
  expect(risk).toContain(recorded.replace(inNote, ''));
  expect(risk).not.toContain(inNote);
  expect(risk).not.toMatch(need);
  const legal = await pdf(page, info, 'kivo-pdf');
  expect(legal).toContain(recorded);
  const report = await word(page, info);
  expect(report).toContain(decisions);
  expect(after(report, say(info, 'Freigabe', 'Release'))).toBe(recorded);
  for (const id of ['tr-xlsx', 'kivo-xlsx']) expect(valueOf(Object.values(await sheets(page, id))[0], say(info, 'Freigabe', 'Release')), id).toBe(recorded);

  await rate(page, 9, ['residual:lto:1']);
  expect(await pdf(page, info, 'kivo-pdf')).toContain(say(info, 'Die Bewertung hat sich seit dieser Entscheidung geändert, die Freigabe ist zu erneuern.', 'The assessment has changed since this decision, the release has to be renewed.'));
});

test('the state of the evidence package brings back decisions, evidence, release and links', async ({ page }, info) => {
  await openExample(page, info);
  // The example was written by an earlier version; a file names the one that writes it.
  const full = JSON.parse((await card(page, 'cross-json')).text);
  expect(full.appVersion).toBe(`v${full.generator.version}`);
  await decide(page, info);
  await recordCheck(page, info, 'MSR-010', 'effective');
  await release(page, info);
  const before = await docOf(page);
  const status = async () => {
    await go(page, 'freigabe?tab=release');
    return main(page).innerText();
  };
  const shown = await status();
  const state = unzip((await card(page, 'cross-evidence')).bytes).get('data/assessment-state.json');

  await button(page, info, 'Projekt', 'Project').click();
  await page.getByRole('menuitem', { name: say(info, /^Gesamtexport \(JSON\) importieren/, /^Import full export/) }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('input[type=file]').setInputFiles({ name: 'assessment-state.json', mimeType: 'application/json', buffer: state });
  await button(dialog, info, 'Ersetzen', 'Replace').click();
  await expect(dialog).toHaveCount(0);

  const back = await docOf(page);
  expect(back.oversight).toEqual(before.oversight);
  const kept = (doc) => doc.measures.items.map((m) => [m.id, m.status, m.links, m.verification]);
  expect(kept(back)).toEqual(kept(before));
  expect(await status()).toBe(shown);
});

test('an unfinished classification is open in every file and denies nothing it lists', async ({ page }, info) => {
  await openApp(page);
  await nameSystem(page);
  await go(page, 'kivo/einstufung');
  for (const answer of [say(info, /^Ja: KI-System/, /^Yes: AI system/), say(info, /^Betreiber/, /^Deployer/)]) {
    await main(page).getByRole('button').filter({ hasText: answer }).first().click();
    await button(main(page), info, 'Weiter', 'Next').first().click();
  }
  await expect.poll(async () => Object.keys((await docOf(page)).euAiAct?.answers || {}).length).toBe(2);
  const open = say(info, 'Offen', 'Open');
  const book = await sheets(page, 'kivo-xlsx');
  const overview = Object.values(book)[0];
  expect(valueOf(overview, say(info, 'Risikoklasse', 'Risk class'))).toBe(say(info, 'Noch nicht eingestuft', 'Not yet classified'));
  for (const label of say(info, ['Hochrisiko-System', 'Verbotene Praxis'], ['High-risk system', 'Prohibited practice'])) expect(valueOf(overview, label), label).toBe(open);
  const [head, ...rows] = book[say(info, 'Anforderungen', 'Requirements')];
  const evidence = head.indexOf(say(info, 'Nachweis vollständig', 'Evidence complete'));
  expect(rows.map((r) => r[evidence])).toEqual([say(info, 'Kein Nachweisfeld', 'No evidence field')]);

  const report = await word(page, info);
  expect(after(report, say(info, 'Hochrisiko-System', 'High-risk system'))).toBe(open);
  expect(after(report, say(info, 'Verbotene Praxis (Art. 5)', 'Prohibited practice (Art. 5)'))).toBe(open);

  const text = await pdf(page, info, 'kivo-pdf');
  expect(text).toContain(say(info, 'Bisher zugeordnet: KI-Kompetenz.', 'Assigned so far: AI Literacy.'));
  expect(text).not.toContain(say(info, 'sind keine Pflichten abgeleitet', 'no obligations are derived'));
});

test('the risk report counts measures of the register and shows the recommendations of an own threat', async ({ page }, info) => {
  await openApp(page);
  await nameSystem(page);
  await go(page, 'risiko/bedrohungen');
  await main(page).getByRole('button').filter({ hasText: say(info, /^Katalog/, /^Catalog/) }).first().click();
  await page.getByRole('menuitem', { name: say(info, /Eigene Bedrohung anlegen/, /Create own threat/) }).click();
  const dialog = page.getByRole('dialog');
  // The dialog puts the focus into this field once it is open.
  await expect(dialog.locator('#ct-name')).toBeFocused();
  await dialog.locator('#ct-name').fill('Own threat');
  await dialog.locator('input').last().fill('Second reviewer, Daily limit');
  await dialog.locator('.btn.pri').click();
  await expect(dialog).toHaveCount(0);
  const { id } = (await docOf(page)).customThreats[0];
  await rate(page, id, HIGH);
  await rate(page, 10, HIGH);
  const without = say(info, /geplante Maßnahmen mit Verantwortlichen und Terminen dokumentieren/, /Document planned (?:measures|mitigations) with owners and deadlines/);
  // Without any measure the report does not ask for one.
  const first = await pdf(page, info, 'tr-pdf');
  expect(first).not.toMatch(without);
  for (const text of [say(info, 'Empfohlene Maßnahmen', 'Recommended measures'), 'Second reviewer', 'Daily limit']) expect(first).toContain(text);

  await page.evaluate((own) => window.__rkfShell.ctx.store.set('measures', { schemaVersion: 1, idCounter: 1, items: [{ id: 'MSR-001', title: 'Spending limit', status: 'planned', origin: { type: 'manual' }, links: [10, own].map((threatId) => ({ type: 'threat', threatId })), createdAt: '2026-12-01T08:00:00.000Z', updatedAt: '2026-12-01T08:00:00.000Z', history: [], comments: [] }] }), id);
  const second = await pdf(page, info, 'tr-pdf');
  expect(second).not.toMatch(without);
  expect(second).not.toMatch(say(info, /noch nicht verknüpft|Keine Maßnahmen dokumentiert/, /not yet (?:linked|documented)|No (?:measures|mitigations) documented/));
});

test('reports on the EU AI Act and the GDPR contain what was chosen, in the chosen language', async ({ page }, info) => {
  test.setTimeout(90_000);
  await openExample(page, info);
  const dialog = page.getByRole('dialog');
  const check = (de, en) => dialog.getByRole('checkbox', { name: say(info, de, en), exact: true });
  const create = async () => pdfText((await download(page, () => button(dialog, info, 'Erstellen', 'Create').click())).bytes);
  const choose = async (route, id) => {
    await go(page, route);
    await button(page.locator(`[data-card="${id}"]`), info, 'Inhalte auswählen', 'Select contents').click();
    await expect(dialog.getByRole('checkbox').first()).toBeChecked();
  };

  // Offered is what the assessment holds: no release, no impact assessment, no linked measures yet.
  await choose('kivo/pflichten', 'kivo-pdf');
  const summary = check('Zusammenfassung', 'Summary');
  await expect(summary).toBeVisible();
  for (const absent of [check('Stand der Freigabe', 'Status of the release'), check('Grundrechte-Folgenabschätzung (Art. 27)', 'Fundamental rights impact assessment (Art. 27)'), check('Maßnahmen zu den Pflichten', 'Measures for the obligations')]) await expect(absent).toHaveCount(0);
  await expectCleanLayout(page, [1100, 1440]);
  await button(dialog, info, 'Auswahl aufheben', 'Clear selection').click();
  await button(dialog, info, 'Erstellen', 'Create').click();
  await expect(dialog.getByRole('alert')).toHaveText(say(info, 'Wählen Sie mindestens einen Inhalt aus.', 'Select at least one item.'));
  await check('Einstufung und Entscheidungspfad', 'Classification and decision path').check();
  // The report in the other language than the interface.
  await dialog.getByRole('radio', { name: say(info, 'Englisch', 'German'), exact: true }).check();
  const legal = await create();
  expect(legal).toContain(say(info, 'Chapters included Classification and decision path', 'Enthaltene Kapitel Einstufung und Entscheidungspfad'));
  expect(legal).toContain(say(info, 'Chapter 1 Classification and decision path', 'Kapitel 1 Einstufung und Entscheidungspfad'));
  expect(legal).not.toMatch(say(info, /Chapter 2|Obligation review|Legal sources/, /Kapitel 2|Pflichtenprüfung|Rechtsquellen/));

  await choose('dsgvo/bericht', 'dsgvo-pdf');
  await button(dialog, info, 'Auswahl aufheben', 'Clear selection').click();
  await check('Pflichtenstand nach Rolle', 'Obligations by role').check();
  await dialog.getByRole('radio', { name: say(info, 'Englisch', 'German'), exact: true }).check();
  const gdpr = await create();
  // The obligations come from the interface and follow the language of the report.
  expect(gdpr).toContain(say(info, 'Chapter 1 Obligations by role', 'Kapitel 1 Pflichtenstand nach Rolle'));
  expect(gdpr).toMatch(say(info, /Requirement Reference Status/, /Anforderung Bezug Stand/));
  expect(gdpr).not.toMatch(say(info, /Chapter 2|Detailed answers|Pflichtenstand/, /Kapitel 2|Detailantworten|Obligations by role/));

  // The direct download keeps containing everything.
  const all = await pdf(page, info, 'dsgvo-pdf');
  for (const title of say(info, ['Detailantworten', 'DSFA-Bestimmung nach Art. 35', 'Doppelregulierung: EU-KI-VO und DSGVO'], ['Detailed answers', 'DPIA determination under Art. 35', 'Dual regulation: EU AI Act and GDPR'])) expect(all).toContain(title);
  expect(all).not.toContain(say(info, 'Enthaltene Kapitel', 'Chapters included'));
});

/** Opens the choice of the contents of a card and keeps only the given chapters, as `group.chapter`. */
async function choose(page, info, id, keep) {
  await go(page, 'export');
  await button(page.locator(`[data-card="${id}"]`), info, 'Inhalte auswählen', 'Select contents').click();
  const dialog = page.getByRole('dialog');
  const boxes = await dialog.locator('.ct-group input').all();
  const offered = [];
  for (const box of boxes) {
    const chapter = `${(await box.getAttribute('name')).replace('contents-', '')}.${await box.getAttribute('value')}`;
    offered.push(chapter);
    if (!keep.includes(chapter)) await box.uncheck();
  }
  return { offered, file: await download(page, () => button(dialog, info, 'Erstellen', 'Create').click()) };
}

test('workbooks and the evidence package hold what was chosen and name it', async ({ page }, info) => {
  await openExample(page, info);
  await recordCheck(page, info, 'MSR-010', 'effective');
  await decide(page, info, { all: false });
  await expect.poll(async () => Object.keys((await docOf(page)).oversight?.decisions || {}).length).toBe(1);
  const decisions = say(info, 'Entscheidungen über Restrisiken', 'Decisions on residual risks');
  const all = await sheets(page, 'tr-xlsx');
  for (const name of [decisions, say(info, 'Nachweise der Wirksamkeit', 'Evidence of effectiveness'), say(info, 'Wirkungsketten', 'Threat chains')]) expect(Object.keys(all)).toContain(name);
  expect(all[decisions].flat().join('|')).toContain('Payments need the approval of two people.');
  expect(all[say(info, 'Nachweise der Wirksamkeit', 'Evidence of effectiveness')].flat().join('|')).toContain('Audit report 118');

  const { offered, file } = await choose(page, info, 'tr-xlsx', ['analysis.decisions']);
  expect(offered).toEqual(['register', 'cards', 'measures', 'decisions', 'evidence', 'chains', 'notRelevant', 'norms'].map((id) => `analysis.${id}`));
  const some = workbook(file.bytes);
  expect(Object.keys(some)).toEqual([say(info, 'Systemübersicht', 'System overview'), decisions]);
  expect(valueOf(Object.values(some)[0], say(info, 'Enthaltene Kapitel', 'Chapters included'))).toBe(decisions);

  const pack = await choose(page, info, 'cross-evidence', ['analysis.decisions', 'gdpr.answers']);
  expect([...new Set(pack.offered.map((x) => x.split('.')[0]))]).toEqual(['analysis', 'aiact', 'gdpr']);
  const files = unzip(pack.file.bytes);
  expect([...files.keys()].filter((x) => x.startsWith('reports/')).sort()).toEqual(['dsgvo.pdf', 'dsgvo.xlsx', 'threats.pdf', 'threats.xlsx'].map((x) => `reports/${x}`));
  expect(Object.keys(workbook(files.get('reports/threats.xlsx')))).toEqual(Object.keys(some));
  expect(files.get('README.txt').toString()).toContain(decisions);
  // The state is complete whatever was chosen.
  const state = JSON.parse(files.get('data/assessment-state.json').toString());
  expect([Object.keys(state.oversight.evidence), state.euAiAct.answers.E1]).toEqual([['MSR-010'], 'provider']);
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.locator('[data-card="cross-evidence"] .xc-actions .btn').last().click()]);
  await chooser.setFiles({ name: pack.file.name, mimeType: 'application/zip', buffer: pack.file.bytes });
  await expect(page.locator('body')).toContainText(say(info, 'Nachweispaket geprüft', 'Evidence package checked'));
});

test('the PDF report on the EU AI Act names who confirmed a requirement, as Word and Excel do', async ({ page }, info) => {
  await openExample(page, info);
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    const aiAct = structuredClone(store.get('euAiAct'));
    Object.values(aiAct.complianceCheckAttestations)[0].actor = 'Compliance office';
    store.set('euAiAct', aiAct);
  });
  expect(await pdf(page, info, 'kivo-pdf')).toContain(say(info, 'Bestätigt von Compliance office am', 'Confirmed by Compliance office on'));
  expect((await word(page, info)).join('\n')).toContain('Compliance office');
  expect(Object.values(await sheets(page, 'kivo-xlsx')).flat(2).join('|')).toContain('Compliance office');
});

test('files of an assessment with the GDPR Check only say nothing about the other checks', async ({ page }, info) => {
  await openApp(page);
  await nameSystem(page);
  await go(page, 'export');
  await button(page.locator('[data-card="dsgvo-xlsx"]'), info, 'Inhalte auswählen', 'Select contents').click();
  await expect(page.locator('body')).toContainText(say(info, 'noch keine Inhalte zur Auswahl', 'no contents to select yet'));
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    store.set('gdpr', { ...store.get('gdpr'), answers: { 'scope-1': 'yes' }, sectionAnswers: { scope: { 'scope-1': 'yes' } }, comments: { 'scope-1': 'Names of customers' } });
  });
  const files = unzip((await card(page, 'cross-evidence')).bytes);
  expect([...files.keys()].filter((x) => x.startsWith('reports/')).sort()).toEqual(['reports/dsgvo.pdf', 'reports/dsgvo.xlsx']);
  expect(files.get('README.txt').toString()).not.toMatch(/threats|eu-ai-act/);
  const book = workbook(files.get('reports/dsgvo.xlsx'));
  expect(Object.values(book).flat(2).join('|')).toContain('Names of customers');
  expect(Object.keys(book)).not.toContain(say(info, 'Maßnahmen-Register', 'Measures register'));
  const csv = (await card(page, 'dsgvo-csv')).text;
  expect(csv).toContain('Names of customers');
  expect(csv).not.toMatch(say(info, /Umfang der Maßnahmen|Keine angelegten/, /Scope of the measures|No registered/));
});

test('Word report: only used checks and their contents can be selected, the file holds exactly the choice', async ({ page }, info) => {
  await openApp(page);
  let dialog = await wordDialog(page);
  await expect(dialog).toContainText(say(info, 'noch keine Inhalte für einen Bericht', 'no contents for a report yet'));
  await expect(dialog.locator('input')).toHaveCount(0);
  await page.keyboard.press('Escape');

  await rate(page, 10, HIGH);
  dialog = await wordDialog(page);
  // One check: no question about the output.
  await expect(dialog.locator('fieldset[data-contents]')).toHaveCount(1);
  await expect(dialog.locator('input[name=docx-output]')).toHaveCount(0);
  await page.keyboard.press('Escape');
  expect((await word(page, info)).join('\n')).not.toMatch(say(info, /DSGVO-Check|EU-KI-VO-Check|Maßnahmenregister/, /GDPR Check|EU AI Act Check|Measure register/));

  await openExample(page, info);
  dialog = await wordDialog(page);
  await expect(dialog.locator('fieldset[data-contents]')).toHaveCount(3);
  await expectCleanLayout(page, [1100, 1920]);
  const all = (group) => dialog.locator(`[data-contents=${group}] .linkbtn`);
  const box = (group, id) => dialog.locator(`input[name=contents-${group}][value=${id}]`);
  await all('gdpr').click();
  await all('analysis').click();
  await box('analysis', 'register').check();
  const text = await paragraphs((await download(page, () => button(dialog, info, 'Erstellen', 'Create').click())).bytes);
  const chapters = text.filter((x) => /^\d\.\d+ \D/.test(x));
  // Table of contents and headings name the same chapters.
  expect(chapters.slice(chapters.length / 2)).toEqual(chapters.slice(0, chapters.length / 2));
  expect(chapters.slice(0, 2)).toEqual(say(info, ['1.1 Risikoregister', '2.1 Zusammenfassung'], ['1.1 Risk register', '2.1 Summary']));
  expect(text.join('\n')).not.toContain(say(info, 'DSGVO-Check', 'GDPR Check'));
  expect(after(text, say(info, 'Enthaltene Kapitel (KI-Risiko-Check)', 'Chapters included (AI Risk Check)'))).toBe(say(info, 'Risikoregister', 'Risk register'));

  // The choice is kept; the output makes one file per check.
  dialog = await wordDialog(page);
  await expect(box('analysis', 'register')).toBeChecked();
  await expect(box('analysis', 'cards')).not.toBeChecked();
  await dialog.locator('input[name=docx-output][value=per-module]').check();
  const names = [];
  page.on('download', (d) => names.push(d.suggestedFilename()));
  await button(dialog, info, 'Erstellen', 'Create').click();
  await expect.poll(() => names.length).toBe(2);
  expect(names[0]).toContain(say(info, 'KI-Risiko-Check-Bericht', 'AI-Risk-Check-Report'));
  expect(names[1]).toContain(say(info, 'EU-KI-VO-Check-Bericht', 'EU-AI-Act-Check-Report'));
});

test('Word report: decisions, evidence, threat chains and release are part of it', async ({ page }, info) => {
  await openExample(page, info);
  await decide(page, info);
  await recordCheck(page, info, 'MSR-010', 'effective');
  await release(page, info);
  const text = (await word(page, info)).join('\n');
  for (const part of say(info,
    ['Entscheidungen über Restrisiken', 'Nachweise der Wirksamkeit', 'Wirkungsketten', 'Freigabe des Systems', 'Akzeptiert bis'],
    ['Decisions on residual risks', 'Evidence of effectiveness', 'Threat chains', 'Release of the system', 'Accepted until'])) expect(text).toContain(part);
  for (const part of ['Head of Finance', 'Audit report 118', 'Evidence by the end of January']) expect(text).toContain(part);
  // Without a review there is no chapter about it.
  expect(text).not.toContain(say(info, 'Überprüfungen nach Änderungen', 'Reviews after changes'));
});
