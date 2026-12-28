// A day the calendar does not have ("2026-31-12") in any text of the user: the application starts again,
// every view opens, and the text stays word for word, in the interface and in files.
import { docOf, download, expect, go, openExample, reload, say, saved, test } from './helpers.mjs';
import { paragraphs, pdfText, workbook } from './files.mjs';

const TODAY = '2026-12-27T10:00:00';
const REPORTED = 'Pentest accepted on 2026-31-12';
// Day and month swapped, past the end of a month, day or month 0, 29 February outside a leap year.
const DAYS = 'Go-live 12.31.2026, review 31.09.2026, 2026-00-17, 2026-02-30, 29.02.2026, 2099-99-99, end 31.12.2026';
const VIEWS = [
  'start', 'uebersicht', 'system', 'risiko/bedrohungen', 'risiko/auswertung', 'risiko/wirkungsketten', 'risiko/vergleich', 'massnahmen', 'freigabe',
  'ueberpruefung', 'kivo/einstufung', 'kivo/pflichten', 'dsgvo/bewertung', 'export', 'portfolio',
];
const FAILED = /Fehler in der Ansicht|Error in this view|Invalid time value|date value is not finite/;

async function everyViewOpens(page) {
  for (const view of VIEWS) {
    await go(page, view);
    expect(await page.locator('body').innerText(), `view ${view}`).not.toMatch(FAILED);
  }
}
const threat = async (page, key) => {
  await go(page, 'risiko/bedrohungen');
  await page.locator(`.wb-row[data-key="${key}"]`).click();
  return page.locator('main textarea[data-fk^="jus-"]').first();
};

test('an impossible day in the texts of every area: restart, views and project file', async ({ page }, info) => {
  test.setTimeout(120_000);
  await page.clock.setFixedTime(new Date(TODAY));
  await openExample(page, info, 'rechnungsagent', 'system');
  const main = page.locator('main');
  // Threat: the reported case, typed by hand
  const reason = await threat(page, '10');
  await reason.fill('');
  await reason.pressSequentially(REPORTED);
  await reason.blur();
  // Decision
  await go(page, 'freigabe');
  await main.getByRole('radio', { name: say(info, 'Risiko akzeptieren', 'Accept risk') }).check();
  await main.getByLabel(say(info, 'Entschieden von', 'Decided by'), { exact: true }).fill('Head of Finance');
  await main.getByLabel(say(info, 'Begründung', 'Justification'), { exact: true }).fill(DAYS);
  await main.getByRole('button', { name: say(info, 'Entscheidung festhalten', 'Record decision'), exact: true }).click();
  // Evidence
  await go(page, 'massnahmen?m=MSR-022');
  await page.locator('#ev-result input[value=effective]').check();
  await page.locator('#ev-checkedBy').fill('Internal audit');
  await page.locator('#ev-reference').fill('2026-31-12');
  await page.locator('#ev-note').fill(DAYS);
  await page.getByRole('button', { name: say(info, 'Nachweis speichern', 'Save evidence'), exact: true }).click();
  // Review
  await go(page, 'ueberpruefung');
  await page.locator('input[name="ue-kind"][value="model"]').check({ force: true });
  await page.locator('#ue-note').fill(DAYS);
  await page.getByRole('button', { name: say(info, 'Überprüfung starten', 'Start review') }).click();
  await everyViewOpens(page);
  await saved(page);

  const before = await docOf(page);
  const after = await reload(page);
  await everyViewOpens(page);
  expect(after.assessments).toEqual(before.assessments);
  expect(after.oversight).toEqual(before.oversight);
  const [[number, decision]] = Object.entries(after.oversight.decisions);
  expect([decision.reason, after.oversight.review.note]).toEqual([DAYS, DAYS]);
  expect(after.oversight.evidence['MSR-022'][0]).toMatchObject({ reference: '2026-31-12', note: DAYS });
  await expect(await threat(page, '10')).toHaveValue(REPORTED);
  // Shown and exported as written: nothing is taken for a date and changed.
  await go(page, 'uebersicht');
  await go(page, 'massnahmen?m=MSR-022');
  await expect(page.locator('section.ev')).toContainText('2026-31-12');
  await go(page, 'freigabe');
  await page.locator('.fg-list [role=option]').filter({ hasText: `#${number} ` }).click();
  await expect(main).toContainText('2026-00-17, 2026-02-30, 29.02.2026, 2099-99-99');
  const project = await download(page, async () => {
    await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
    await page.getByRole('menuitem', { name: say(info, /^Projektdatei exportieren/, /^Export project file/) }).click();
  });
  for (const text of [REPORTED, DAYS]) expect(project.text).toContain(text);

  // The reports name decision, evidence and review with the days as written, alone and in a sentence.
  await go(page, 'export');
  const button = (id, n) => page.locator(`[data-card="${id}"] .xc-actions .btn`).nth(n);
  const flat = (text) => text.replace(/[\s\u00a0]+/g, ' ');
  const report = await download(page, () => button('tr-pdf', say(info, 0, 1)).click());
  const book = await download(page, () => button('tr-xlsx', 0).click());
  await button('cross-docx', 0).click();
  const word = await download(page, () => page.getByRole('dialog').locator('.dlg-f .btn.pri').click());
  const files = { PDF: pdfText(report.bytes), Excel: Object.values(workbook(book.bytes)).flat(2).join(' | '), Word: paragraphs(word.bytes).join(' | ') };
  for (const [name, text] of Object.entries(files)) {
    // A line of the PDF may break after a hyphen of the day.
    const plain = name === 'PDF' ? flat(text).replace(/(\d-) (?=\d)/g, '$1') : flat(text);
    for (const part of ['2026-31-12', 'accepted on 2026-31-12', 'review 31.09.2026', '2026-00-17, 2026-02-30, 29.02.2026, 2099-99-99'])
      expect(plain, `${name}: ${part}`).toContain(part);
    expect(plain, name).not.toMatch(/Invalid Date|NaN/);
  }
});
