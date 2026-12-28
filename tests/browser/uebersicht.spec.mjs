// System overview: one next step across all areas, the state of the release and the three cards that
// lead from the result to the release. States are written with the record functions of src/oversight/,
// the same ones the views use.
import fs from 'node:fs';
import {
  APP_URL, docOf, download, expect, expectCleanLayout, go, importProject, openApp, openExample, reload, say, test,
} from './helpers.mjs';
import { addMonths, localToday } from '../../src/oversight/dates.js';
import { recordDecision } from '../../src/oversight/decisions.js';
import { recordEvidence } from '../../src/oversight/evidence.js';
import { legalAnswers } from '../../src/oversight/digest.js';
import { assessmentFingerprint, recordRelease } from '../../src/oversight/release.js';
import { completeReview, setReviewItem, startReview } from '../../src/oversight/review.js';
import { byRisk } from '../../src/oversight/risk-order.js';
import { emptyOversight } from '../../src/oversight/state.js';
import { ISO_3X3_RISK_MODEL } from '../../src/data/risk-models/iso-3x3.js';
import { withPanelAxisValue } from '../../src/data/risk-model/evaluation.js';

// ── State ──────────────────────────────────────────────────────────────────
const today = localToday();
const ctx = { now: new Date().toISOString(), today, modelId: 'riskfant-default', version: 'v1.5' };
const LATER = addMonths(today, 5);

const banner = (page) => page.locator('.next-step');
const go2 = (page) => banner(page).getByRole('button');
const card = (page, id) => page.locator(`[data-card="${id}"]`);
const releaseState = (page) => page.locator('[data-release]');

/** The facts of the open example, read from its document (standard risk model, both checks done). */
async function factsOf(page) {
  const doc = await docOf(page);
  const panel = (s, p) => {
    const score = s + p.lto + p.vf;
    return { status: 'assessed', score, level: score > 10 ? 'critical' : score > 8 ? 'high' : 'medium' };
  };
  const none = { status: 'unassessed', score: null, level: null };
  const answers = legalAnswers(doc);
  return {
    ...ctx,
    threats: Object.entries(doc.assessments).map(([key, a]) => ({
      key, number: Number(key), relevant: a.relevant,
      inherent: a.relevant ? panel(a.s, a.brutto) : none,
      residual: a.relevant ? panel(a.s, a.netto) : none,
    })),
    measures: doc.measures.items.map((m) => ({ id: m.id, title: m.title, status: m.status, threatKeys: m.links.map((l) => String(l.threatId)) })),
    modules: {
      euAiAct: { state: 'done', done: true, result: 'limited', answers: answers.euAiAct },
      gdpr: { state: 'done', done: true, result: '', answers: answers.gdpr },
      system: { state: 'done', done: true, result: '', answers: answers.system },
    },
  };
}
const highRisks = (facts) => facts.threats.filter((th) => ['high', 'critical'].includes(th.residual.level)).sort(byRisk);
const decide = (block, facts, threats = highRisks(facts), input = {}) =>
  threats.reduce((b, th) => recordDecision(b, th, { type: 'accept', decidedBy: 'Head of Finance', role: '', reason: 'Limited effect', validUntil: LATER, ...input }, ctx), block);
const evidence = (result = 'effective') => ({ result, method: 'test', checkedBy: 'Audit', checkedAt: today, reference: 'Case 118', validUntil: addMonths(today, 12) });
const prove = (block, facts) => facts.measures.reduce((b, m) => recordEvidence(b, m.id, evidence(), ctx), block);
const release = (block, facts, input = {}) =>
  recordRelease(block, facts, { type: 'released', decidedBy: 'Board', nextReview: LATER, ...input }, ctx);
/** Decided, proven and released. */
const complete = (facts, input) => release(prove(decide(emptyOversight(), facts), facts), facts, input);

/** Writes values into the open assessment and draws the overview again. */
async function show(page, values) {
  await page.evaluate((v) => {
    const { store } = window.__rkfShell.ctx;
    for (const [path, value] of Object.entries(v)) store.set(path, value);
  }, values);
  await go(page, 'portfolio');
  await go(page, 'uebersicht');
}
async function expectStep(page, stage, text, label, route) {
  await expect(banner(page)).toHaveAttribute('data-stage', stage);
  await expect(banner(page)).toContainText(text);
  await expect(go2(page)).toHaveText(label);
  await go2(page).click();
  await expect.poll(() => page.evaluate(() => location.hash)).toBe(`#/${route}`);
  await go(page, 'uebersicht');
}
const noReport = (page, info) =>
  expect(page.locator('main')).not.toContainText(say(info, 'Erstellen Sie jetzt den Bericht', 'Create the report now'));

// ── Start of an assessment ─────────────────────────────────────────────────
test('an empty assessment asks for the system details and explains the later steps', async ({ page }, info) => {
  await openApp(page, 'uebersicht');
  await expect(releaseState(page)).toHaveText(say(info, 'Noch nicht freigegeben', 'Not released yet'));
  for (const id of ['decide', 'prove', 'keep']) {
    await expect(card(page, id)).toHaveAttribute('data-state', 'later');
    await expect(card(page, id).locator('.pill')).toHaveClass(/neutral/);
    await expect(card(page, id).getByRole('button')).toHaveCount(0);
  }
  await expect(card(page, 'decide')).toContainText(say(info, 'Nach der Bewertung entscheiden Sie', 'After the assessment you decide'));
  // The next step is the one highlighted button of the page.
  await expect(page.locator('main .btn.pri')).toHaveCount(0);
  await expectStep(page, 'details', say(info, 'Pflichtangaben fehlen noch', 'required details are still missing'), say(info, 'Zur Systeminfo', 'Go to system info'), 'system');
  await expectCleanLayout(page);
});

test('a started assessment leads through the open ratings', async ({ page }, info) => {
  await openApp(page, 'uebersicht');
  await show(page, {
    'project.name': 'Claims assistant', 'project.owner': 'Claims', 'project.deploymentPhase': 'production',
    'project.userGroup': 'internal', 'project.systemTypes': ['Agentic AI System'],
  });
  await expect(page.locator('main h1')).toHaveText('Claims assistant');
  // The card of the module offers the same action, so the banner does not repeat its label.
  const open = say(info, 'Direkt öffnen', 'Open now');
  await expectStep(page, 'assessment', say(info, 'Bedrohungen ohne Relevanzentscheidung', 'threats without a relevance decision'), open, 'risiko/bedrohungen');
  // One high rating: the cards stay quiet, the step names the threats that are left.
  await show(page, { assessments: { 1: { relevant: true, s: 3, brutto: { lto: 4, vf: 4 }, netto: { lto: 4, vf: 4 } } } });
  await expect(banner(page)).toHaveAttribute('data-stage', 'assessment');
  await expect(card(page, 'decide')).toHaveAttribute('data-state', 'later');
  await expect(card(page, 'keep')).toHaveAttribute('data-state', 'later');
  await expectCleanLayout(page);
});

// ── The ranking ────────────────────────────────────────────────────────────
test('open decisions come before the report', async ({ page }, info) => {
  await openExample(page, info);
  await noReport(page, info);
  await expect(card(page, 'decide')).toContainText(say(info, '0 von 6 hohen und kritischen Restrisiken sind entschieden.', '0 of 6 high and critical residual risks are decided.'));
  await expect(card(page, 'decide').locator('.pill')).toHaveText(say(info, '6 offen', '6 open'));
  await expect(card(page, 'prove').locator('.pill')).toHaveText(say(info, '37 ohne Nachweis', '37 without evidence'));
  await expect(card(page, 'keep').locator('.pill')).toHaveText(say(info, 'Kein Termin', 'No date set'));
  // No card leads to the export while a decision is open; the risk check leads to its result.
  await expect(page.locator('.ov-tile, .ov-path-card').getByRole('button', { name: say(info, 'Exporte & Berichte', 'Exports & reports') })).toHaveCount(0);
  await page.locator('.ov-tile').first().getByRole('button', { name: say(info, 'Auswertung öffnen', 'Open results') }).click();
  await expect(page).toHaveURL(/#\/risiko\/auswertung$/);
  // The GDPR check leads to its result, not to its exports.
  await go(page, 'uebersicht');
  await page.locator('.ov-tile').getByRole('button', { name: say(info, 'Ergebnis & Bericht', 'Result & report') }).click();
  await expect(page).toHaveURL(/#\/dsgvo\/bericht$/);
  await go(page, 'uebersicht');
  await expect(page.locator('main .btn.pri')).toHaveCount(0);
  await expectStep(page, 'decision', say(info, '6 hohe Restrisiken warten auf eine Entscheidung.', '6 high residual risks are waiting for a decision.'), say(info, 'Restrisiken entscheiden', 'Decide on residual risks'), 'freigabe?t=10');
});

test('every stage of the ranking shows its step and leads to its place', async ({ page }, info) => {
  test.setTimeout(120_000);
  await openExample(page, info);
  const doc = await docOf(page);
  const facts = await factsOf(page);
  const s = (de, en) => say(info, de, en);
  const done = complete(facts);
  const high = highRisks(facts);
  const lowered = facts.threats.find((th) => th.residual.level === 'medium' && th.residual.score < th.inherent.score && facts.measures.some((m) => m.threatKeys.includes(th.key)));
  const carrier = facts.measures.find((m) => m.threatKeys.includes(lowered.key));

  await test.step('report', async () => {
    await show(page, { oversight: done });
    await expect(releaseState(page)).toHaveText(s('Freigegeben', 'Released'));
    for (const id of ['decide', 'prove']) await expect(card(page, id)).toHaveAttribute('data-state', 'done');
    await expect(card(page, 'keep')).toHaveAttribute('data-state', 'date');
    await expectStep(page, 'report', s('Das System ist freigegeben. Die nächste Überprüfung ist für den', 'The system is released. The next review is planned for'), s('Bericht erstellen', 'Create report'), 'export');
    await show(page, { oversight: complete(facts, { type: 'conditional', conditions: 'Repeat the test' }) });
    await expect(releaseState(page)).toHaveText(s('Mit Auflagen freigegeben', 'Released with conditions'));
    await expect(banner(page)).toContainText(s('mit Auflagen freigegeben', 'released with conditions'));
  });
  await test.step('baseline', async () => {
    await show(page, { 'compare.baselineData': null });
    await expectStep(page, 'baseline', s('Vergleichsbasis festhalten', 'Capture a comparison baseline'), s('Zum Vergleich', 'Go to comparison'), 'risiko/vergleich');
    await show(page, { 'compare.baselineData': doc.compare.baselineData });
  });
  await test.step('evidence', async () => {
    const some = decide(emptyOversight(), facts);
    await show(page, { oversight: release(some, facts, { type: 'conditional', conditions: 'Record the evidence' }) });
    await expect(card(page, 'prove').locator('.pill')).toHaveText(s('37 ohne Nachweis', '37 without evidence'));
    await expectStep(page, 'evidence', s('Für 37 umgesetzte Maßnahmen fehlt ein gültiger Nachweis', '37 implemented measures have no valid evidence'), s('Direkt öffnen', 'Open now'), 'massnahmen?nachweis=unproven');
  });
  await test.step('release', async () => {
    const goTo = s('Zur Freigabe', 'Go to release');
    const place = 'freigabe?tab=release';
    await show(page, { oversight: decide(emptyOversight(), facts) });
    await expectStep(page, 'release', s('Eine Freigabe mit Auflagen ist jetzt möglich.', 'A release with conditions is possible now.'), goTo, place);
    await show(page, { oversight: { ...done, release: null } });
    await expectStep(page, 'release', s('Die Voraussetzungen der Freigabe sind erfüllt.', 'The conditions for the release are met.'), goTo, place);
    await show(page, { oversight: { ...done, release: { ...done.release, fingerprint: 'other' } } });
    await expect(releaseState(page)).toHaveText(s('Freigabe erneuern', 'Renew release'));
    await expectStep(page, 'release', s('seit der Freigabe geändert', 'changed since the release'), s('Freigabe erneuern', 'Renew release'), place);
    await show(page, { oversight: complete(facts, { nextReview: today }) });
    await expect(releaseState(page)).toHaveText(s('Überprüfung fällig', 'Review due'));
    await expect(card(page, 'keep')).toHaveAttribute('data-state', 'due');
    await expectStep(page, 'release', s('Der Termin für die nächste Überprüfung ist erreicht.', 'The date of the next review has been reached.'), s('Überprüfung starten', 'Start review'), 'ueberpruefung');
    await show(page, { oversight: complete(facts, { type: 'refused', conditions: 'No test' }) });
    await expect(releaseState(page)).toHaveText(s('Nicht freigegeben', 'Not released'));
    await expectStep(page, 'release', s('Die Gründe stehen im Vermerk.', 'The record states the reasons.'), s('Vermerk ansehen', 'View record'), place);
    await noReport(page, info);
  });
  await test.step('evidence ran out before the review date', async () => {
    const old = structuredClone(done);
    old.evidence[facts.measures.find((m) => m.threatKeys.includes(high[0].key)).id][0].validUntil = '2026-01-15';
    await show(page, { oversight: old });
    await expect(releaseState(page)).toHaveText(s('Nachweis abgelaufen', 'Evidence expired'));
    await expectStep(page, 'evidence', s('Der Nachweis einer umgesetzten Maßnahme ist abgelaufen.', 'The evidence of one implemented measure has expired.'), s('Direkt öffnen', 'Open now'), 'massnahmen?nachweis=due');
  });
  await test.step('legal modules', async () => {
    await show(page, { oversight: done, 'gdpr.finalizedAt': null });
    await expectStep(page, 'legal', s('Alle Fragen sind beantwortet. Schließen Sie die Bewertung ab.', 'All questions are answered. Complete the assessment.'), s('Direkt öffnen', 'Open now'), 'dsgvo/bericht');
    await show(page, { 'gdpr.finalizedAt': doc.gdpr.finalizedAt });
    await expect(banner(page)).toHaveAttribute('data-stage', 'report');
  });
  await test.step('overdue measure', async () => {
    const items = structuredClone(doc.measures.items);
    Object.assign(items[0], { status: 'planned', dueDate: '2026-01-15' });
    await show(page, { 'measures.items': items });
    await expectStep(page, 'overdue', s('1 überfällige Maßnahme', '1 overdue measure'), s('Direkt öffnen', 'Open now'), `massnahmen?m=${items[0].id}`);
    await show(page, { 'measures.items': doc.measures.items });
  });
  await test.step('decision', async () => {
    const [first, ...others] = high;
    await show(page, { oversight: decide(emptyOversight(), facts, others) });
    await expect(card(page, 'decide')).toContainText(s('5 von 6', '5 of 6'));
    await expectStep(page, 'decision', s('Ein hohes Restrisiko wartet auf eine Entscheidung.', 'One high residual risk is waiting for a decision.'), s('Restrisiken entscheiden', 'Decide on residual risks'), `freigabe?t=${first.number}`);
    const again = s('Erneut entscheiden', 'Decide again');
    const ended = { validUntil: '2026-01-15' };
    const expired = release(prove(decide(decide(emptyOversight(), facts, others), facts, [first], ended), facts), facts);
    await show(page, { oversight: expired });
    await expect(releaseState(page)).toHaveText(s('Restrisiko wieder offen', 'Residual risk open again'));
    await expectStep(page, 'decision', s('Die Frist einer Entscheidung ist abgelaufen.', 'The period of one decision has ended.'), again, `freigabe?t=${first.number}`);
    const superseded = structuredClone(done);
    for (const th of [first, others[0]]) superseded.decisions[th.key].score = 10;
    await show(page, { oversight: superseded });
    await expectStep(page, 'decision', s('Die Bewertung von 2 Restrisiken hat sich', 'The rating of 2 residual risks has changed'), again, `freigabe?t=${first.number}`);
    await noReport(page, info);
  });
  await test.step('running review', async () => {
    const running = startReview(done, { kind: 'tool', items: [{ type: 'assessment', ref: high[0].key }, { type: 'legal', ref: 'gdpr' }] }, ctx);
    await show(page, { oversight: running });
    await expect(card(page, 'keep')).toContainText(s('sind 0 von 2 Punkten erledigt', '0 of 2 points are done'));
    await expectStep(page, 'review', s('2 Punkte sind noch offen.', '2 points are still open.'), s('Überprüfung fortsetzen', 'Continue review'), 'ueberpruefung');
    const checked = [0, 1].reduce((b, i) => setReviewItem(b, i, true, ctx), running);
    await show(page, { oversight: checked });
    await expectStep(page, 'review', s('Schließen Sie die Überprüfung ab.', 'Complete the review.'), s('Überprüfung abschließen', 'Complete review'), 'ueberpruefung');
    await show(page, { oversight: completeReview(checked, ctx) });
    await expect(banner(page)).toHaveAttribute('data-stage', 'report');
  });
  await test.step('measure checked as ineffective', async () => {
    const hostile = structuredClone(doc.measures.items);
    hostile.find((m) => m.id === carrier.id).title = '<img src=x onerror="document.title=1"> Filter';
    await show(page, { 'measures.items': hostile, oversight: recordEvidence(done, carrier.id, evidence('ineffective'), ctx) });
    await expect(banner(page).locator('img')).toHaveCount(0);
    await expectStep(page, 'ineffective', '<img src=x onerror="document.title=1"> Filter', s('Maßnahme öffnen', 'Open measure'), `massnahmen?m=${carrier.id}`);
    const named = say(info, 'Eine Maßnahme ist als unwirksam geprüft.', 'One measure was checked as ineffective.');
    await expect(card(page, 'prove')).toContainText(named);
    // Reopened after the check: step and card still name it.
    hostile.find((m) => m.id === carrier.id).status = 'in_progress';
    await show(page, { 'measures.items': hostile });
    await expect(banner(page)).toHaveAttribute('data-stage', 'ineffective');
    await expect(card(page, 'prove').locator('.pill')).toHaveText(say(info, '1 unwirksam', '1 ineffective'));
    await expect(card(page, 'prove')).toContainText(named);
    await show(page, { 'measures.items': doc.measures.items });
  });
  await test.step('open ratings and missing details win over everything else', async () => {
    const { [high[0].key]: _gone, ...assessments } = doc.assessments;
    await show(page, { assessments });
    await expect(banner(page)).toHaveAttribute('data-stage', 'assessment');
    await show(page, { 'project.owner': '' });
    await expect(banner(page)).toHaveAttribute('data-stage', 'details');
  });
});

test('a duty that already applies and is open again ends a release without conditions', async ({ page }, info) => {
  await openExample(page, info);
  await show(page, { oversight: complete(await factsOf(page)) });
  await expect(banner(page)).toHaveAttribute('data-stage', 'report');
  await go(page, 'kivo/pflichten?o=transparencyNaturalPersons');
  await page.locator('main input[type=checkbox]:checked').first().click();
  await go(page, 'uebersicht');
  await expect(banner(page)).toHaveAttribute('data-stage', 'duties');
  await expect(releaseState(page)).toHaveText(say(info, 'Pflicht offen', 'Obligation open'));
  await expect(banner(page)).toContainText(say(info, 'Frist gilt bereits, Erfüllung offen', 'deadline already applies, not yet met'));
  await go2(page).click();
  await expect(page).toHaveURL(/#\/kivo\/pflichten\?o=transparencyNaturalPersons/);
});

// ── Other models, language, files, keyboard ────────────────────────────────
test('another risk model uses its own levels and reopens earlier decisions', async ({ page }, info) => {
  await openExample(page, info);
  const facts = await factsOf(page);
  const rate = (values) => ['inherent', 'residual'].reduce((entry, panel) => Object.entries(values).reduce((e, [axis, v]) => withPanelAxisValue(e, panel, axis, v, ISO_3X3_RISK_MODEL), entry), { relevant: true });
  const assessments = Object.fromEntries(facts.threats.map((th) => [th.key, { relevant: false }]));
  assessments[1] = rate({ s: 2, likelihood: 3, impact: 3 });
  assessments[2] = rate({ s: 2, likelihood: 1, impact: 2 });
  await page.evaluate(() => (window.__rkfShell.ctx.store.ui('risiko.cfg', {}).modelId = 'iso-3x3'));
  await show(page, { assessments, 'measures.items': [], oversight: undefined });
  await expect(card(page, 'decide').locator('.pill')).toHaveText(say(info, '1 offen', '1 open'));
  await expect(card(page, 'prove')).toHaveAttribute('data-state', 'none');
  await expectStep(page, 'decision', say(info, 'Ein kritisches Restrisiko wartet auf eine Entscheidung.', 'One critical residual risk is waiting for a decision.'), say(info, 'Restrisiken entscheiden', 'Decide on residual risks'), 'freigabe?t=1');
  await expectCleanLayout(page);
  // A decision made under the standard model does not carry a value of this one.
  const threat = { key: '1', residual: { score: 9 } };
  await show(page, { oversight: recordDecision(emptyOversight(), threat, { type: 'accept', decidedBy: 'Owner', reason: 'x', validUntil: LATER }, ctx) });
  await expect(go2(page)).toHaveText(say(info, 'Erneut entscheiden', 'Decide again'));
  await show(page, { oversight: recordDecision(emptyOversight(), threat, { type: 'accept', decidedBy: 'Owner', reason: 'x', validUntil: LATER }, { ...ctx, modelId: 'iso-3x3' }) });
  await expect(card(page, 'decide')).toHaveAttribute('data-state', 'done');
});

test('the release survives reload, export and import', async ({ page, browser }, info) => {
  await openExample(page, info);
  const facts = await factsOf(page);
  const block = complete(facts);
  expect(block.release.fingerprint).toBe(assessmentFingerprint(block, facts));
  await show(page, { oversight: block });
  await reload(page);
  await expect(releaseState(page)).toHaveAttribute('data-release', 'released');
  await expect(banner(page)).toHaveAttribute('data-stage', 'report');
  const file = await download(page, async () => {
    await page.getByRole('button', { name: say(info, 'Projekt', 'Project'), exact: true }).click();
    await page.getByRole('menuitem', { name: say(info, /^Projektdatei exportieren/, /^Export project file/) }).click();
  });
  const path = info.outputPath('released.ai-risk-project.json');
  fs.writeFileSync(path, file.bytes);
  const other = await (await browser.newContext({ locale: info.project.use.locale })).newPage();
  await other.goto(APP_URL);
  await importProject(other, info, path);
  await go(other, 'uebersicht');
  await expect(releaseState(other)).toHaveAttribute('data-release', 'released');
  await expect(banner(other)).toHaveAttribute('data-stage', 'report');
  await other.context().close();
});

test('switching the language keeps step and cards', async ({ page }, info) => {
  await openExample(page, info);
  await page.getByRole('button', { name: say(info, 'Sprache', 'Language'), exact: true }).click();
  await Promise.all([page.waitForEvent('load'), page.getByRole('menuitem', { name: say(info, 'English', 'Deutsch') }).or(page.getByRole('menuitemradio', { name: say(info, 'English', 'Deutsch') })).click()]);
  await expect(banner(page)).toContainText(say(info, '6 high residual risks are waiting for a decision.', '6 hohe Restrisiken warten auf eine Entscheidung.'));
  await expect(card(page, 'decide')).toContainText(say(info, 'Decide', 'Entscheiden'));
  await expect(releaseState(page)).toHaveText(say(info, 'Not released yet', 'Noch nicht freigegeben'));
});

test('step and cards work with the keyboard', async ({ page }, info) => {
  await openExample(page, info);
  await page.locator('main h1').focus();
  await page.keyboard.press('Tab');
  await expect(go2(page)).toBeFocused();
  expect(await go2(page).evaluate((b) => getComputedStyle(b).outlineStyle)).not.toBe('none');
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/freigabe\?t=10$/);
  await go(page, 'uebersicht');
  const last = page.locator('.ov-tile .btn').last();
  await last.focus();
  for (const [id, route] of [['decide', 'freigabe'], ['prove', 'massnahmen'], ['keep', 'ueberpruefung']]) {
    await page.keyboard.press('Tab');
    const button = card(page, id).getByRole('button');
    await expect(button).toBeFocused();
    expect(await button.evaluate((b) => getComputedStyle(b).outlineStyle)).not.toBe('none');
    if (id !== 'keep') continue;
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(new RegExp(`#/${route}$`));
  }
});

// ── Layout ─────────────────────────────────────────────────────────────────
test('layout of every state in all widths @dark', async ({ page }, info) => {
  test.setTimeout(120_000);
  await openExample(page, info);
  const facts = await factsOf(page);
  const done = complete(facts);
  const states = {
    open: undefined,
    released: done,
    conditional: complete(facts, { type: 'conditional', conditions: 'Repeat the test' }),
    refused: complete(facts, { type: 'refused', conditions: 'No test' }),
    review: startReview(done, { kind: 'model', items: [{ type: 'assessment', ref: '6' }] }, ctx),
    ineffective: recordEvidence(done, facts.measures[0].id, evidence('ineffective'), ctx),
  };
  for (const [name, oversight] of Object.entries(states)) {
    await test.step(name, async () => {
      await show(page, { oversight });
      await expectCleanLayout(page);
      // The symbol keeps its size next to a text of several lines.
      expect(await banner(page).locator('svg').first().evaluate((e) => e.getBoundingClientRect().width)).toBe(18);
    });
  }
  await show(page, { 'project.name': 'Rechnungsprüfungsunterstützungssystem der Kreditorenbuchhaltung für mehrere Gesellschaften' });
  await expectCleanLayout(page);
  // Three cards of one height whose buttons share a line.
  const boxes = await page.locator('.ov-path-card').evaluateAll((els) => els.map((e) => [e.getBoundingClientRect().height, e.querySelector('.btn').getBoundingClientRect().top].map(Math.round)));
  expect(new Set(boxes.map(String)).size).toBe(1);
});
