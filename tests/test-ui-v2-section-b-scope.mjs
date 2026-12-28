/**
 * Interface for a system that is high-risk only under Annex I, Section B: navigation, tile,
 * obligations page, dual regulation and release leave open whether Art. 4 and Art. 50 apply.
 *
 * Usage: node --test tests/test-ui-v2-section-b-scope.mjs
 */
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';
import { COMPLETE } from './helpers/gdpr-answers.mjs';

mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-27T10:00:00Z') });

// The interface modules import catalogue data as plain JSON and touch the page when they load.
installInterfaceLoader();
installInterfaceDom();
document.createDocumentFragment = () => document.createElement('span');
document.createTreeWalker = () => ({ nextNode: () => null });
globalThis.NodeFilter = { SHOW_TEXT: 4 };
globalThis.CSS = { escape: String };
globalThis.window = new EventTarget();
globalThis.requestAnimationFrame = () => {};
globalThis.matchMedia = window.matchMedia = () => ({ matches: false, addEventListener() {} });

const { classify } = await import('./helpers/ai-act-answers.mjs');
const { gdprSectionAnswersFromFlatAnswers } = await import('../src/core/dsgvo-state.js');
const { setLanguage } = await import('../src/ui-v2/lib/rkf.js');
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { registry } = await import('../src/ui-v2/lib/registry.js');
const { facts } = await import('../src/ui-v2/lib/oversight.js');
const { normalizeOversight } = await import('../src/oversight/state.js');
const { releaseChecks } = await import('../src/oversight/release.js');
const Gdpr = await import('../src/ui-v2/modules/dsgvo/engine.js');
(await import('../src/ui-v2/modules/kivo/index.js')).register();

const STATE = { de: 'Geltung offen (Art. 2 Abs. 2)', en: 'applicability open (Art. 2(2))' };
const QUESTION = {
  de: 'Ob diese Pflichten trotzdem gelten, ist eine offene Auslegungsfrage.',
  en: 'Whether these obligations apply nevertheless is an open question of interpretation.',
};
const textOf = (el) => el.textContent.replace(/\s+/g, ' ');
const has = (el, part) => textOf(el).toLowerCase().includes(part.toLowerCase());
const ctx = { store, registry, params: {}, go() {}, rerender() {}, toast() {} };
const VEHICLE = { E1: 'provider', HR1: ['motorVehicles'], R4: ['interactNaturalPersons', 'deepfake'] };

for (const lang of ['de', 'en'])
  test(`the views leave the question open (${lang})`, () => {
    setLanguage(lang);
    store.replaceDoc({
      ...emptyDoc(),
      euAiAct: structuredClone(classify(VEHICLE)),
      gdpr: { answers: COMPLETE, sectionAnswers: gdprSectionAnswersFromFlatAnswers(COMPLETE) },
    });
    const nav = registry.views.get('kivo/pflichten').nav.status(ctx);
    assert.deepEqual([nav.state, nav.text], ['none', STATE[lang]]);

    const tile = document.createElement('div');
    registry.tiles.find((entry) => entry.module === 'euAiAct').render(tile, ctx);
    assert.ok(has(tile, STATE[lang]), textOf(tile));

    const page = document.createElement('div');
    registry.views.get('kivo/pflichten').render(page, ctx);
    assert.ok(has(page, QUESTION[lang]));
    const catalogue = page.querySelectorAll('.kv-cat-q').filter((el) => has(el, STATE[lang]));
    assert.equal(catalogue.length, 3);
    for (const entry of catalogue) assert.doesNotMatch(textOf(entry), /gilt für Sie|applies to you/);

    const { rows, summary } = Gdpr.crosswalkView(Gdpr.model(store.doc), store.doc);
    assert.equal(rows.find((row) => row.key === 'transparency').ai, 'scopeOpen');
    assert.equal(summary.both, 0);
  });

test('the release names no obligation that applies and is open', () => {
  store.replaceDoc({ ...emptyDoc(), euAiAct: structuredClone(classify(VEHICLE)) });
  const check = releaseChecks(normalizeOversight(undefined), facts()).find(({ id }) => id === 'euAiAct');
  assert.deepEqual([check.ok, check.detail], [true, '']);
  // The same obligations count for a system outside Annex I.
  store.replaceDoc({ ...emptyDoc(), euAiAct: structuredClone(classify({ ...VEHICLE, HR1: ['none'] })) });
  const open = releaseChecks(normalizeOversight(undefined), facts()).find(({ id }) => id === 'euAiAct');
  assert.deepEqual([open.ok, open.detail], [false, 'duties']);
});

for (const lang of ['de', 'en'])
  test(`tile and obligations page name the dates of the annexes that count (${lang})`, () => {
    setLanguage(lang);
    const [FIRST, SECOND] =
      lang === 'de'
        ? ['2. Dezember 2027', '2. August 2028']
        : ['December 2, 2027', 'August 2, 2028'];
    const next = lang === 'de' ? 'Nächste Frist: ' : 'Next deadline: ';
    for (const [laws, both] of [
      [{ HR2: ['lifts'] }, true],
      [{ HR1: ['motorVehicles'] }, false],
      [{}, false],
    ]) {
      const answers = { E1: 'provider', HR4: ['employment'], HR5: ['yes'], ...laws };
      store.replaceDoc({ ...emptyDoc(), euAiAct: structuredClone(classify(answers)) });
      const tile = document.createElement('div');
      registry.tiles.find((entry) => entry.module === 'euAiAct').render(tile, ctx);
      assert.ok(has(tile, next) && has(tile, FIRST), textOf(tile));

      const page = document.createElement('div');
      registry.views.get('kivo/pflichten').render(page, ctx);
      const dates = page.querySelectorAll('.kv-dl').map(textOf).join(' | ');
      assert.ok(dates.includes(FIRST), dates);
      assert.equal(dates.includes(SECOND), both, dates);
    }
  });
