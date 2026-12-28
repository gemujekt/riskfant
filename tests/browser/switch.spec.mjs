// Opening another assessment never writes the previous one into it. The interface completes a loaded
// document once, 800 ms after the load. These tests let that write run at the worst moment: the new
// assessment is selected in the storage, the interface still holds the previous one.
import { docOf, examplePath, expect, importProject, openApp, reload, test } from './helpers.mjs';

const contentOf = (doc) => ({
  ratings: Object.keys(doc.assessments || {}).length,
  measures: doc.measures?.items?.length || 0,
  gdpr: Object.keys(doc.gdpr?.answers || {}).length,
});

test('an import right after the start keeps its content', async ({ page }, info) => {
  await page.addInitScript(() => {
    const later = window.setTimeout;
    const held = [];
    window.setTimeout = (fn, ms, ...args) => (ms === 800 ? held.push(() => fn(...args)) && 0 : later(fn, ms, ...args));
    window.__runHeld = async () => {
      const count = held.length;
      for (const fn of held.splice(0)) fn();
      await new Promise((r) => later(r, 100));
      return count;
    };
  });
  await openApp(page);
  // The risk model of the new assessment is installed between its selection and its display.
  await page.evaluate(() => {
    const runtime = window.__rkfCustomizationRuntime;
    const copy = Object.fromEntries(Object.getOwnPropertyNames(runtime).map((k) => [k, runtime[k]]));
    copy.rehydrateCurrentAssessmentSnapshot = async (...args) => {
      window.__ran = (window.__ran || 0) + (await window.__runHeld());
      return runtime.rehydrateCurrentAssessmentSnapshot(...args);
    };
    window.__rkfCustomizationRuntime = copy;
  });
  await importProject(page, info, examplePath(info, 'rechnungsagent'));
  expect(await page.evaluate(() => window.__ran), 'the held write ran during the switch').toBeGreaterThan(0);
  const expected = { ratings: 79, measures: 37, gdpr: 80 };
  await expect.poll(async () => contentOf(await docOf(page))).toEqual(expected);
  expect(contentOf(await reload(page))).toEqual(expected);
});

for (const [name, leave] of [['the late write is', ''], ['hiding the page is', 'hide'], ['hiding and leaving the page is', 'leave']]) test(`${name} harmless at every storage step of a switch`, async ({ browser }, info) => {
  const lost = [];
  for (let step = 1; step <= 9; step += 1) {
    const context = await browser.newContext({ locale: info.project.use.locale });
    const page = await context.newPage();
    await page.addInitScript((leaving) => {
      const later = window.setTimeout;
      const held = [];
      window.setTimeout = (fn, ms, ...args) => (ms === 800 ? held.push(fn) && 0 : later(fn, ms, ...args));
      // The events of a page that is hidden and left, while the interface still holds the assessment before.
      const hide = () => {
        Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
        document.dispatchEvent(new Event('visibilitychange'));
        if (leaving === 'leave') window.dispatchEvent(new PageTransitionEvent('pagehide', { persisted: false }));
        delete document.visibilityState;
      };
      const open = IDBDatabase.prototype.transaction;
      IDBDatabase.prototype.transaction = function (...args) {
        const transaction = open.apply(this, args);
        transaction.addEventListener('complete', () => {
          window.__steps = (window.__steps || 0) + 1;
          if (window.__steps !== window.__runAt) return;
          if (leaving) hide();
          else held[0]?.();
        });
        return transaction;
      };
    }, leave);
    await openApp(page);
    await page.waitForTimeout(150);
    await page.evaluate(async (runAt) => {
      const { store } = window.__rkfShell.ctx;
      const { project: _project, riskModel: _model, ...doc } = JSON.parse(JSON.stringify(store.doc));
      Object.assign(window, { __steps: 0, __runAt: runAt });
      await store.created(store.createAssessment({ name: 'Second', doc: { ...doc, customThreats: [{ id: 101, number: 101, name: 'Own', mit: [] }] } }));
    }, step);
    await page.waitForTimeout(200);
    // Input of the assessment before does not block the emergency copy of the one that is open.
    const blocked = leave === 'hide' && Object.keys(await page.evaluate(() => ({ ...localStorage }))).some((key) => key.includes('emergency_journal_v1') && !key.includes('quarantine'));
    const after = await reload(page);
    // A page that is left may not have opened the new assessment yet, but it never mixes the two.
    const stored = await page.evaluate(() =>
      window.__rkfShell.ctx.store.assessments().map((a) => ({ second: a.name === 'Second', own: a.doc.customThreats?.length || 0, title: a.doc.project?.name === 'Second' })));
    const mixed = stored.some((a) => a.second !== (a.own === 1) || a.second !== a.title);
    if (mixed || blocked || (leave !== 'leave' && (after.project?.name !== 'Second' || after.customThreats?.length !== 1))) lost.push(step);
    await context.close();
  }
  expect(lost, 'steps at which the content was lost').toEqual([]);
});
