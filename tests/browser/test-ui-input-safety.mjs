#!/usr/bin/env node
// Browser test of the built application: input is never lost. Texts are stored while typing, drafts of
// the measures register outlive every other action, an undo takes back its own step only, and an own
// catalogue gets no recommendation made for other threats.
// Usage: node tests/browser/test-ui-input-safety.mjs [index.html]   (after npm run build)
//   RKF_BROWSER=chromium|firefox|webkit   RKF_BROWSER_PATH=<executable>   RKF_ONLY=<part of a name>
import * as playwright from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const APP = pathToFileURL(path.resolve(process.argv[2] || path.join(ROOT, 'dist/index.html'))).href;
const NAME = process.env.RKF_BROWSER || 'chromium';
// Firefox gives the keyboard to one page at a time.
const PARALLEL = NAME === 'firefox' ? 1 : 4;

const checks = [];
const check = (name, run) => checks.push({ name, run });

// ── Helpers ─────────────────────────────────────────────────────────────────
async function load(page) {
  await page.goto(APP);
  await page.waitForFunction(() => window.__rkfShell?.ctx?.store?.doc);
  await page.waitForTimeout(300);
}
const go = async (page, route) => {
  await page.evaluate((r) => (location.hash = '#/' + r), route);
  await page.waitForTimeout(250);
};
const read = (page, key) =>
  page.evaluate((k) => JSON.parse(JSON.stringify(window.__rkfShell.ctx.store.get(k) ?? null)), key);
const write = (page, key, value) =>
  page.evaluate(([k, v]) => window.__rkfShell.ctx.store.set(k, v), [key, value]);
const saved = (page) => page.evaluate(() => window.__rkfShell.ctx.store.confirmed());
const undoButton = (page) => page.locator('.toast button', { hasText: 'Rückgängig' });
const undo = async (page) => {
  await undoButton(page).click();
  await page.waitForTimeout(300);
};
const unfold = async (page) => {
  for (let i = 0; i < 2; i += 1) {
    await page.evaluate(() => {
      document.querySelectorAll('main details').forEach((d) => (d.open = true));
      document
        .querySelectorAll('main button[aria-expanded=false]')
        .forEach((b) => b.getAttribute('aria-haspopup') || b.click());
    });
    await page.waitForTimeout(150);
  }
};
/** Answers the EU AI Act questions; rules: [value the question offers, values to choose]. */
async function classify(page, rules) {
  await go(page, 'kivo/einstufung');
  for (let i = 0; i < 60; i += 1) {
    const offered = await page
      .locator('.kv-opt-b')
      .evaluateAll((list) => list.map((el) => el.dataset.v));
    if (!offered.length) return;
    const rule = rules.find(([has, take]) => offered.includes(has) && take.every((v) => offered.includes(v)));
    const fallback = ['none', 'no', 'exceptionDoesNotApply', 'notRequired'].find((v) => offered.includes(v));
    for (const value of rule ? rule[1] : [fallback ?? offered[0]]) {
      const option = page.locator(`.kv-opt-b[data-v="${value}"]`);
      if ((await option.getAttribute('aria-pressed')) !== 'true') await option.click();
    }
    await page.waitForTimeout(50);
    await page.locator('.kv-q-nav .btn.pri').click();
    await page.waitForTimeout(100);
  }
}
const CREDIT_DEPLOYER = [
  ['unclear', ['yes']],
  ['authorisedRepresentative', ['deployer']],
  ['employment', ['essentialCredit']],
  ['establishedInEU', ['establishedInEU']],
  ['narrowProceduralTask', ['yes']],
];
const CHATBOT_PROVIDER = [
  ['unclear', ['yes']],
  ['authorisedRepresentative', ['provider']],
  ['establishedInEU', ['establishedInEU']],
  ['narrowProceduralTask', ['yes']],
  ['deepfake', ['interactNaturalPersons']],
];
/** Counts the questions of the browser before the page closes, and leaves. */
const countQuestions = (page) => {
  const seen = { n: 0 };
  page.on('dialog', (d) => {
    if (d.type() === 'beforeunload') seen.n += 1;
    void d.accept();
  });
  return seen;
};
const TEXT = 'Protokoll der Abnahme 4711';
/** Types into a field and leaves the page with the cursor still in it: the text is there again. */
async function keepsText({ page, context }, route, selector) {
  await go(page, route);
  await unfold(page);
  const id = await page.locator(selector).first().getAttribute('id');
  const field = (p) => p.locator(`[id="${id}"]`);
  await field(page).click();
  await page.keyboard.type(TEXT);
  await page.reload();
  await page.waitForFunction(() => window.__rkfShell?.ctx?.store?.doc);
  await go(page, 'uebersicht');
  await go(page, route);
  await unfold(page);
  assert.equal(await field(page).inputValue(), TEXT, 'after a reload');
  await field(page).click();
  await page.keyboard.press('End');
  await page.keyboard.type(' und 4712');
  await page.close({ runBeforeUnload: true });
  await new Promise((r) => setTimeout(r, 800));
  const next = await context.newPage();
  await load(next);
  await go(next, 'uebersicht');
  await go(next, route);
  await unfold(next);
  assert.equal(await field(next).inputValue(), `${TEXT} und 4712`, 'after closing the tab');
}
const detail = (page) => page.locator('.mr-detail');
const editForm = (page) => detail(page).locator('.subtle:has(#me-t)');
const description = (page) => editForm(page).locator('textarea');
const button = (scope, name) => scope.getByRole('button', { name, exact: true });
const row = (page, title) => page.locator('.mr-row', { hasText: title });
async function openEdit(page) {
  if (!(await editForm(page).count())) await button(detail(page), 'Bearbeiten').click();
}
async function createMeasures(page, titles) {
  await go(page, 'massnahmen');
  for (const title of titles) {
    await page.locator('#mr-create').click();
    await page.locator('#mf-t').fill(title);
    await page.locator('#mf-save').click();
    await page.waitForTimeout(150);
  }
}
async function ownThreat(page, name) {
  await page.getByRole('button', { name: /^Katalog/ }).click();
  await page.locator('.pop .menu-i', { hasText: 'Eigene Bedrohung anlegen' }).click();
  await page.locator('#ct-name').fill(name);
  await page.locator('dialog[open] .dlg-f .btn.pri').click();
  await undoButton(page).waitFor();
}
const rating = async (page, number) => {
  const entry = (await read(page, 'assessments'))?.[number];
  return [entry?.s, entry?.brutto?.lto, entry?.brutto?.vf];
};
async function rate(page, number) {
  await page.locator(`.wb-row[data-key="${number}"]`).click();
  await page.locator(`[data-fk="sc:${number}:s:2"]`).click();
  await page.locator(`[data-fk="sc:${number}:inherent:lto:3"]`).click();
  await page.locator(`[data-fk="sc:${number}:inherent:vf:3"]`).click();
}
const RELEVANT = { relevant: true };

// ── Texts are stored while typing ───────────────────────────────────────────
check('evidence of an EU AI Act duty', async (t) => {
  await classify(t.page, CHATBOT_PROVIDER);
  await keepsText(t, 'kivo/pflichten', 'textarea[data-fkey^="ev:"]');
});
check('text of the fundamental rights impact assessment', async (t) => {
  await classify(t.page, CREDIT_DEPLOYER);
  await keepsText(t, 'kivo/pflichten', 'textarea[id^="kv-fria-"]');
});
check('evidence of a GDPR duty', async (t) => {
  await go(t.page, 'dsgvo/bewertung');
  for (const key of ['scope-1:yes', 'scope-2:yes'])
    await t.page.locator(`[data-fk="a:${key}"]`).check({ force: true });
  await t.page.locator('[data-fk="sec:1"]').click();
  await t.page.locator('[data-fk="a:rolle-1:controller"]').check({ force: true });
  await keepsText(t, 'dsgvo/bericht', 'textarea.ds-ev');
});
check('justification of a threat', async (t) => {
  await write(t.page, 'assessments', { 1: RELEVANT });
  await keepsText(t, 'risiko/bedrohungen', 'textarea[id^="jus-"]');
});

// ── Drafts of the measures register ─────────────────────────────────────────
check('drafts of a measure outlive every other action', async ({ page }) => {
  await createMeasures(page, ['Freigabe', 'Protokoll', 'Schulung']);
  const comment = detail(page).getByLabel('Kommentar', { exact: true });
  const ticket = detail(page).locator('input[id^=itsm-]');
  const kept = async (after) => {
    await page.waitForTimeout(250);
    assert.equal(await description(page).inputValue(), TEXT, after);
  };
  await row(page, 'Freigabe').click();
  await openEdit(page);
  await description(page).fill(TEXT);
  await row(page, 'Protokoll').click();
  assert.equal(await editForm(page).count(), 0, 'the form belongs to its measure');
  const marked = await row(page, 'Freigabe').innerText();
  await row(page, 'Freigabe').click();
  await kept('another measure');
  assert.match(marked, /Eingabe nicht gespeichert/);
  await page.locator('#mr-q').fill('Protokoll');
  await kept('search');
  await page.locator('#mr-q').fill('');
  await page.waitForTimeout(250);
  await comment.fill('Bitte prüfen');
  await button(detail(page), 'Kommentar hinzufügen').click();
  await kept('comment');
  assert.equal(await comment.inputValue(), '', 'a comment that was added leaves the field');
  await ticket.fill('CHG-1');
  await button(ticket.locator('..'), 'Speichern').click();
  await kept('ticket number');
  await comment.fill('Noch nicht hinzugefügt');
  await ticket.fill('CHG-2');
  await button(detail(page), 'Geplant').click();
  await kept('status');
  assert.equal(await comment.inputValue(), 'Noch nicht hinzugefügt');
  assert.equal(await ticket.inputValue(), 'CHG-2');
  await button(detail(page).locator('.subtle', { hasNot: page.locator('#me-t') }), 'Abbrechen').click();
  await kept('cancelled status');
  await page.locator('.rk-kpi').first().click();
  await kept('key figure');
  await button(detail(page), 'Bearbeiten').click();
  await kept('second click on "Bearbeiten"');
  await go(page, 'uebersicht');
  await go(page, 'massnahmen');
  await kept('another view');
  assert.equal(await comment.inputValue(), 'Noch nicht hinzugefügt');
});
check('the form of a new measure outlives the open checkpoints', async ({ page }) => {
  await go(page, 'massnahmen');
  await page.locator('#mr-create').click();
  await page.locator('#mf-t').fill('Vier Augen');
  await button(page, 'Aus offenen Prüfpunkten').click();
  await page.locator('#mr-create').click();
  assert.equal(await page.locator('#mf-t').inputValue(), 'Vier Augen');
});
check('saving closes the form and writes the changed fields only', async ({ page }) => {
  await createMeasures(page, ['Freigabe']);
  await openEdit(page);
  await description(page).fill(TEXT);
  // The status change below sets owner and due date while the form is open.
  await button(detail(page), 'Geplant').click();
  const status = detail(page).locator('.subtle', { hasNot: page.locator('#me-t') });
  await status.locator('input').first().fill('Kim Beispiel');
  await status.locator('input[type=date]').fill('2027-03-31');
  await button(status, 'Speichern').click();
  await page.waitForTimeout(200);
  await button(editForm(page), 'Speichern').click();
  await page.waitForTimeout(200);
  assert.equal(await editForm(page).count(), 0, 'form closed');
  const [measure] = await read(page, 'measures.items');
  assert.equal(measure.description, TEXT);
  assert.equal(measure.owner?.name, 'Kim Beispiel');
  assert.equal(measure.dueDate, '2027-03-31');
  assert.equal(measure.title, 'Freigabe');
  await button(detail(page), 'Bearbeiten').click();
  assert.equal(await editForm(page).count(), 1, 'one click opens it again');
});
check('the browser asks before unsaved input is lost, and only then', async ({ page }) => {
  const asked = countQuestions(page);
  const reload = async () => {
    asked.n = 0;
    await page.reload();
    await page.waitForFunction(() => window.__rkfShell?.ctx?.store?.doc);
    await go(page, 'massnahmen');
    return asked.n;
  };
  await createMeasures(page, ['Freigabe']);
  await saved(page);
  assert.equal(await reload(), 0, 'nothing open');
  await openEdit(page);
  await button(detail(page), 'Geplant').click();
  assert.equal(await reload(), 0, 'open forms without input');
  await openEdit(page);
  await description(page).fill(TEXT);
  assert.equal(await reload(), 1, 'edited field');
  // Typed, not filled in: a browser asks only on a page the user has worked in.
  await detail(page).getByLabel('Kommentar', { exact: true }).click();
  await page.keyboard.type('Frage');
  assert.equal(await reload(), 1, 'comment');
  await openEdit(page);
  await description(page).fill(TEXT);
  await button(editForm(page), 'Speichern').click();
  await saved(page);
  assert.equal(await reload(), 0, 'saved');
});
check('a confirmed change of the language asks once', async ({ page }) => {
  const asked = countQuestions(page);
  await createMeasures(page, ['Freigabe']);
  await detail(page).getByLabel('Kommentar', { exact: true }).click();
  await page.keyboard.type('Frage');
  const english = async () => {
    await page.getByRole('button', { name: 'Sprache' }).click();
    await page.locator('.pop .menu-i', { hasText: 'English' }).click();
  };
  await english();
  await button(page.locator('dialog[open]'), 'Abbrechen').click();
  assert.equal(
    await detail(page).getByLabel('Kommentar', { exact: true }).inputValue(),
    'Frage',
    'cancelled: nothing is lost',
  );
  await english();
  await button(page.locator('dialog[open]'), 'Sprache wechseln').click();
  await page.waitForFunction(() => document.documentElement.lang === 'en');
  assert.equal(asked.n, 0, 'no second question by the browser');
});
check('drafts outlive the switch to another assessment', async ({ page }) => {
  await createMeasures(page, ['Freigabe']);
  await openEdit(page);
  await description(page).fill(TEXT);
  const [first, second] = await page.evaluate(async () => {
    const { store } = window.__rkfShell.ctx;
    const before = store.activeId;
    const id = store.createAssessment({ name: 'Zweites' });
    await store.created(id);
    return [before, id];
  });
  await page.waitForFunction((id) => window.__rkfShell.ctx.store.activeId === id, second);
  await createMeasures(page, ['Andere']);
  assert.equal(await editForm(page).count(), 0, 'nothing of the first assessment shows here');
  const asked = countQuestions(page);
  await page.evaluate((id) => window.__rkfShell.ctx.store.openAssessment(id), first);
  await page.waitForFunction((id) => window.__rkfShell.ctx.store.activeId === id, first);
  await go(page, 'uebersicht');
  await go(page, 'massnahmen');
  assert.equal(await description(page).inputValue(), TEXT);
  await page.reload();
  assert.equal(asked.n, 1, 'still asked for when the page closes');
});
check('own measure at a threat', async ({ page }) => {
  await write(page, 'assessments', { 1: RELEVANT });
  await go(page, 'risiko/bedrohungen');
  const field = page.locator('#own-1');
  await field.fill('Vier Augen vor dem Versand');
  await page.locator('.rk-mit-add').first().click();
  await page.waitForTimeout(200);
  assert.equal(await field.inputValue(), 'Vier Augen vor dem Versand');
  await field.press('Enter');
  await page.waitForTimeout(200);
  assert.equal(await field.inputValue(), '');
  const texts = (await read(page, 'assessments'))[1].plannedItems.map((x) => x.text);
  assert.ok(texts.includes('Vier Augen vor dem Versand'));
});

// ── Undo takes back its own step only ───────────────────────────────────────
check('undo of a new own threat keeps later ratings and never frees its number', async ({ page }) => {
  await write(page, 'assessments', { 2: RELEVANT });
  await go(page, 'risiko/bedrohungen');
  await ownThreat(page, 'Eigene A');
  await rate(page, 2);
  await undo(page);
  assert.deepEqual(await rating(page, 2), [2, 3, 3]);
  assert.deepEqual(await read(page, 'customThreats'), []);
  assert.equal((await read(page, 'assessments'))[101], undefined);
  await ownThreat(page, 'Eigene B');
  assert.deepEqual((await read(page, 'customThreats')).map((x) => x.id), [102]);
  // Rated since: the threat and its rating stay together, and the message says so.
  await page.evaluate(() => {
    const { store } = window.__rkfShell.ctx;
    store.update('assessments', (all) => ({ ...all, 102: { ...all[102], relevant: true } }));
  });
  await undo(page);
  assert.deepEqual((await read(page, 'customThreats')).map((x) => x.id), [102]);
  assert.equal((await read(page, 'assessments'))[102].relevant, true);
  assert.match(await page.locator('.toast').innerText(), /Nicht rückgängig gemacht/);
});
check('undo of a removed own threat keeps later ratings', async ({ page }) => {
  await write(page, 'customThreats', [{ id: 101, number: 101, name: 'Eigene', custom: true }]);
  await write(page, 'assessments', { 2: RELEVANT, 101: { ...RELEVANT, begruendung: 'Grund' } });
  await go(page, 'risiko/bedrohungen');
  await page.locator('.wb-row[data-key="101"]').click();
  await button(page.locator('.rk-dnav'), 'Entfernen').click();
  await undoButton(page).waitFor();
  await rate(page, 2);
  await undo(page);
  assert.deepEqual(await rating(page, 2), [2, 3, 3]);
  assert.equal((await read(page, 'customThreats')).length, 1);
  assert.equal((await read(page, 'assessments'))[101].begruendung, 'Grund');
});
check('undo of the profile reset keeps the other project fields', async ({ page }) => {
  await write(page, 'project.systemProfile', {
    schemaVersion: 1, arch: ['llmApp'], purpose: [], users: [], roles: [], phase: [], origin: 'user',
  });
  await go(page, 'system');
  await page.getByRole('button', { name: /Zusammenfassung/ }).first().click();
  await page.getByRole('button', { name: 'Auswahl zurücksetzen' }).first().click();
  await undoButton(page).waitFor();
  await page.locator('#si-owner').fill('Neue Verantwortliche');
  await undo(page);
  const project = await read(page, 'project');
  assert.equal(project.owner, 'Neue Verantwortliche');
  assert.deepEqual(project.systemProfile.arch, ['llmApp']);
});

check('undo of an adopted AI proposal and its profile keeps later input', async ({ page }) => {
  await page.getByRole('button', { name: /^Projekt$/ }).first().click();
  await page.getByRole('menuitem', { name: 'KI-Vorschläge öffnen' }).click();
  const file = 'recherche-assistent/recherche-assistent.riskfant-proposals.json';
  await page.locator('#ai-file').setInputFiles(path.join(ROOT, 'open-core/examples', file));
  await page.locator('dialog[open] .dlg-f .btn.pri:not([disabled])').click();
  await page.locator('[data-ai=profile-adopt]').click();
  await undoButton(page).waitFor();
  await write(page, 'project.owner', 'Kim Beispiel');
  await undo(page);
  const project = await read(page, 'project');
  assert.equal(project.owner, 'Kim Beispiel');
  assert.equal(project.systemProfile, undefined);
  assert.equal(await read(page, 'aiProposals.profileState'), 'proposed');

  await page.locator('[data-ai=profile-adopt]').click();
  await page.locator('[data-ai=next]').click();
  await page.locator('[data-ai=adopt]').click();
  await undoButton(page).waitFor();
  const items = Object.entries(await read(page, 'aiProposals.items'));
  const [key] = items.find(([, item]) => item.state === 'adopted');
  await page.locator(`#jus-${key}, #nr-${key}`).fill('Eigene Begründung');
  await undo(page);
  assert.match(JSON.stringify((await read(page, 'assessments'))[key]), /Eigene Begründung/);
  assert.equal((await read(page, 'aiProposals.items'))[key].state, 'adopted');
  assert.match(await page.locator('.toast').innerText(), /Nicht rückgängig gemacht/);
});

// ── Recommendation, basis of measures, missing level ────────────────────────
check('an own catalogue gets no recommendation made for other threats', async ({ page }, tmp) => {
  const open = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'open-core/catalog/riskfant-catalog.json'), 'utf8'),
  );
  const both = (text) => ({ de: text, en: text });
  for (const [id, name] of [['T-009', 'Ausfall der Stromversorgung'], ['T-051', 'Verlust der Mandantendaten']])
    Object.assign(open.threats.find((x) => x.id === id), {
      name: both(name), summary: both(name), description: both(`${name} im Betrieb`),
    });
  open.threats.find((x) => x.id === 'T-010').name = both('Hausbezeichnung');
  const file = path.join(tmp, 'katalog.json');
  fs.writeFileSync(file, JSON.stringify(open));
  await write(page, 'project.systemProfile', {
    schemaVersion: 1, arch: ['llmApp'], purpose: [], users: [], roles: [], phase: [], origin: 'user',
  });
  await go(page, 'risiko/bedrohungen');
  const level = async (number) => {
    await page.locator(`.wb-row[data-key="${number}"]`).click();
    return page.locator('.rk-dh .pill[class*="lv-"]').allInnerTexts();
  };
  assert.deepEqual(await level(9), ['Empfohlen']);
  const [renamed] = await level(10);
  await page.getByRole('button', { name: /^Katalog/ }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.locator('.pop .menu-i', { hasText: 'Katalog importieren' }).click();
  await (await chooser).setFiles(file);
  await page.locator('.toast', { hasText: 'Katalog importiert' }).waitFor();
  const message = await page.locator('.toast').innerText();
  await page.locator('.rk-profile .seg button').nth(2).click();
  assert.deepEqual(await level(9), [], 'another threat under a shipped identifier');
  assert.deepEqual(await level(51), [], 'and it stays in the filtered list');
  assert.deepEqual(await level(10), [renamed], 'the same threat with another name');
  assert.match(message, /Profilregeln der Datei gelten .* nicht/);
});
check('the filter on measures follows the shared rule', async ({ page }) => {
  const measure = (threatId, status) => ({
    id: `MSR-00${threatId}`, title: status, origin: { type: 'manual' }, status,
    links: [{ type: 'threat', threatId }], comments: [], history: [],
  });
  await write(page, 'assessments', {
    1: { ...RELEVANT, plannedItems: [{ source: 'custom', text: 'M', status: 'done' }] },
    2: RELEVANT, 3: RELEVANT, 4: RELEVANT, 5: RELEVANT,
  });
  await write(page, 'measures.items', [
    measure(2, 'rejected'), measure(3, 'deferred'), measure(4, 'risk_accepted'), measure(5, 'open'),
  ]);
  await go(page, 'risiko/bedrohungen');
  await page.locator('.rk-facets button[data-pop-key="facet:Maßnahmen"]').click();
  const boxes = (await page.locator('.facet-pop label.check').allInnerTexts()).map((x) =>
    Number(x.match(/\d+\s*$/)?.[0]),
  );
  const total = await page.locator('.wb-row').count();
  assert.deepEqual(boxes, [total - 2, 1, 1]);
});
check('a protection need that was not chosen shows no level', async ({ page }) => {
  await go(page, 'risiko/bedrohungen');
  await page.locator('[data-fk=rel-yes]').click();
  const box = page.locator('.rk-sbbox');
  assert.match(await box.innerText(), /Keine Stufe gewählt/);
  await page.locator('[data-fk="sc:1:s:0"]').click();
  assert.match(await box.innerText(), /^0\s/);
});

// ── Shortcuts, link, import ─────────────────────────────────────────────────
check('Alt and an arrow key inside a field stay in the field', async ({ page }) => {
  await go(page, 'system');
  await page.locator('#si-desc').click();
  await page.keyboard.type('Erster Satz');
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => location.hash), '#/system');
  await page.locator('h1').first().click();
  await page.keyboard.press('Alt+ArrowRight');
  await page.waitForTimeout(250);
  assert.notEqual(await page.evaluate(() => location.hash), '#/system', 'outside it changes the view');
});
check('a shortcut opens no second dialog', async ({ page }) => {
  await page.keyboard.press('Control+s');
  await page.keyboard.press('Control+s');
  await page.keyboard.press('Control+k');
  assert.equal(await page.locator('dialog[open]').count(), 1);
  await page.locator('#vnote').fill('Stand');
  await page.locator('dialog[open] .dlg-f .btn.pri').click();
  await page.waitForTimeout(300);
  assert.equal((await read(page, 'versioning.history')).length, 1);
});
check('the copied link of a threat opens it', async ({ page }) => {
  await page.evaluate(() =>
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async (text) => void (window.copied = text) },
      configurable: true,
    }),
  );
  await go(page, 'risiko/bedrohungen?t=10');
  await button(page.locator('.rk-dnav'), 'Link').click();
  assert.equal(await page.evaluate(() => window.copied), `${APP}#/risiko/bedrohungen?t=10`);
});
check('a double click imports a file once', async ({ page }, tmp) => {
  await write(page, 'project.name', 'Kundenportal');
  await go(page, 'uebersicht');
  const menu = async (entry) => {
    await page.getByRole('button', { name: /^Projekt$/ }).first().click();
    await page.getByRole('menuitem', { name: entry }).click();
  };
  const download = page.waitForEvent('download');
  await menu(/^Projektdatei exportieren/);
  const file = path.join(tmp, (await download).suggestedFilename());
  await (await download).saveAs(file);
  const files = [];
  page.on('download', (d) => files.push(d.suggestedFilename()));
  await menu(/^Projektdatei importieren/);
  const dialog = page.locator('dialog[open]');
  await dialog.locator('input[type=file]').setInputFiles(file);
  await dialog.locator('.flow-foot .btn.pri:not([disabled])').waitFor();
  await dialog.locator('[role=radio]').nth(1).click();
  await dialog.locator('.flow-foot .btn.pri').dblclick();
  await page.waitForTimeout(2500);
  assert.equal(await page.evaluate(() => window.__rkfShell.ctx.store.assessments().length), 2);
  assert.equal(files.length, 1, 'one backup file');
});
check('a message of the shared modules is visible before the first export', async ({ page }) => {
  await page.evaluate(() => window.dispatchEvent(new Event('rkf:portfolio-writer-lost')));
  const message = page
    .locator('.toast:visible, .rkf-toast:visible', { hasText: 'speichert gerade in einem anderen Tab' })
    .first();
  await message.waitFor();
  const { y, height } = await message.boundingBox();
  assert.ok(y >= 0 && y + height <= 1000, `inside the window: ${y}`);
});

// ── Run ─────────────────────────────────────────────────────────────────────
const executablePath = process.env.RKF_BROWSER_PATH || undefined;
const browser = await playwright[NAME].launch({ executablePath });
const tmp = fs.mkdtempSync(path.join(process.env.RUNNER_TEMP || (await import('node:os')).tmpdir(), 'rkf-ui-'));
const queue = checks.filter((c) => c.name.includes(process.env.RKF_ONLY || ''));
const total = queue.length;
const failed = [];
async function worker() {
  for (let c = queue.shift(); c; c = queue.shift()) {
    const context = await browser.newContext({
      locale: 'de-DE',
      viewport: { width: 1440, height: 1000 },
      acceptDownloads: true,
    });
    const errors = [];
    context.on('page', (page) => page.on('pageerror', (e) => errors.push(e.message)));
    try {
      const page = await context.newPage();
      page.setDefaultTimeout(8000);
      await load(page);
      const dir = fs.mkdtempSync(path.join(tmp, 'c-'));
      await c.run({ page, context }, dir);
      assert.deepEqual(errors, [], 'page errors');
      console.log(`ok   ${c.name}`);
    } catch (error) {
      failed.push(c.name);
      console.log(`FAIL ${c.name}\n       ${String(error.message).split('\n').slice(0, 12).join('\n       ')}`);
    }
    await context.close();
  }
}
try {
  await Promise.all(Array.from({ length: PARALLEL }, worker));
} finally {
  await browser.close();
  fs.rmSync(tmp, { recursive: true, force: true });
}
console.log(`\n${NAME}: ${total - failed.length}/${total} checks passed`);
process.exit(failed.length ? 1 : 0);
