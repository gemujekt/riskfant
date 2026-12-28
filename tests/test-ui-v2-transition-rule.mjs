/**
 * Transition rule of Art. 111(2) in the interface: obligations page and overview tile show the state
 * instead of a start date, before and after the dates of Chapter III.
 *
 * Usage: node --test tests/test-ui-v2-transition-rule.mjs
 */
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';

mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-26T10:00:00Z') });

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

const { setLanguage } = await import('../src/ui-v2/lib/rkf.js');
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const { registry } = await import('../src/ui-v2/lib/registry.js');
const { classify } = await import('./helpers/ai-act-answers.mjs');
const { deadlineDetails } = await import('../src/ui-v2/modules/kivo/display.js');
const { compliance } = await import('../src/ui-v2/modules/kivo/runtime.js');
(await import('../src/ui-v2/modules/kivo/index.js')).register();

const STATE = {
  de: 'erst bei erheblicher Änderung der Konzeption (Art. 111 Abs. 2)',
  en: 'only after a significant design change (Art. 111(2))',
};
const RULE = { de: 'Übergangsregel nach Art. 111', en: 'Transition rule under Art. 111' };
/** The replaced start dates; the English interface writes "December 2, 2027". */
const START = /2\. Dezember 2027|2\. August 2028|December 2, 2027|August 2, 2028|(02\.12\.2027|02\.08\.2028)/;

/** Text with plain spaces; the interface keeps citations and dates on one line. */
const textOf = (el) => el.textContent.replace(/\s/g, ' ');

function shown(answers, day, lang, id) {
  mock.timers.setTime(Date.parse(`${day}T10:00:00Z`));
  setLanguage(lang);
  store.replaceDoc({ ...emptyDoc(), euAiAct: structuredClone(classify(answers)) });
  const page = document.createElement('div');
  // The group opens as after a link to it.
  const ctx = { store, registry, params: { o: id }, go() {}, rerender() {}, toast() {} };
  registry.views.get('kivo/pflichten').render(page, ctx);
  const tile = document.createElement('div');
  registry.tiles.find((entry) => entry.module === 'euAiAct').render(tile, ctx);
  const checkpoints = registry.checkpointSources
    .find((entry) => entry.module === 'euAiAct')
    .list(ctx);
  return { page, tile: textOf(tile), checkpoints };
}
const E4 = ['article111LegacyTypeModel'];
const CREDIT = { E1: 'deployer', HR4: ['essentialCredit'], R5: ['annexIII5bCredit'] };

for (const [name, answers, id] of [
  ['deployer, Annex III', CREDIT, 'deployerHighRisk'],
  ['provider, Annex I', { HR2: ['lifts'] }, 'providerHighRisk'],
  ['provider, both', { HR2: ['lifts'], HR4: ['employment'] }, 'providerHighRisk'],
]) {
  test(`${name}: the obligations page shows the state instead of a date`, () => {
    for (const day of ['2026-12-26', '2028-08-15']) {
      for (const lang of ['de', 'en']) {
        const { page, tile, checkpoints } = shown({ ...answers, E4 }, day, lang, id);
        const card = textOf(page.querySelector(`#kv-obl-${id}`));
        assert.ok(card.includes(STATE[lang]), card.slice(0, 300));
        assert.ok(card.includes(RULE[lang]), 'each requirement names the rule');
        assert.doesNotMatch(card, START);
        assert.doesNotMatch(tile, START);
        // The public-authority date stands beside the deadline timeline, for the roles Art. 111(2) names.
        assert.match(
          textOf(page.querySelector('.kv-tl-panel')),
          lang === 'de'
            ? /müssen Anbieter und Betreiber .* bis zum 2\. August 2030/
            : /providers and deployers must .* by August 2, 2030/,
        );
        // The reference list of all groups stands on the same page.
        for (const entry of page.querySelectorAll('.kv-cat-q')) {
          if (/gilt für Sie|applies to you/i.test(textOf(entry))) assert.doesNotMatch(textOf(entry), START);
        }
        const points = checkpoints.filter((entry) => entry.link.obligationId === id);
        assert.ok(points.length > 5);
        for (const { detail } of points) {
          assert.ok(detail.replace(/\s/g, ' ').includes(STATE[lang]), detail);
          assert.doesNotMatch(detail, /anwendbar|applicable/);
        }
        if (id === 'deployerHighRisk') {
          const fria = textOf(page.querySelector('.kv-fria'));
          assert.match(fria, lang === 'de' ? /erst, wenn seine Konzeption/ : /only if its design/);
          assert.doesNotMatch(fria, START);
        }
      }
    }
  });
}

test('without the rule the obligations page keeps the date', () => {
  const { page } = shown(CREDIT, '2026-12-26', 'de', 'deployerHighRisk');
  assert.match(textOf(page.querySelector('#kv-obl-deployerHighRisk')), /Bis 2\. Dezember 2027/);
  const changed = { ...CREDIT, E4: [...E4, 'significantDesignChange'] };
  const later = shown(changed, '2028-08-15', 'de', 'deployerHighRisk').page;
  assert.match(
    textOf(later.querySelector('#kv-obl-deployerHighRisk')),
    /Gilt seit 2\. Dezember 2027/,
  );
});

test('the details of a deadline ask for nothing the assessment already states', () => {
  const reviews = (answers) => {
    shown(answers, '2026-12-26', 'de', 'providerHighRisk');
    return compliance().obligations.flatMap((group) =>
      deadlineDetails(group.deadlineInfo)
        .filter(([label]) => label === 'Prüfung')
        .map(([, value]) => value),
    );
  };
  assert.deepEqual(reviews(CREDIT), []);
  assert.deepEqual(reviews({ HR2: ['lifts'] }), []);
  const both = reviews({ HR2: ['lifts'], HR4: ['employment'] });
  assert.equal(both.length, 1);
  assert.match(both[0], /^Dieses Assessment verbindet Hochrisiko-Pfade nach Anhang I und Anhang III/);
});

test('the details of a deadline do not name a replaced date as current law (Art. 113(c))', () => {
  for (const answers of [CREDIT, { HR2: ['lifts'] }]) {
    shown(answers, '2026-12-26', 'de', 'providerHighRisk');
    const group = compliance().obligations.find((entry) => /HighRisk$/.test(entry.id));
    const text = deadlineDetails(group.deadlineInfo).flat().join(' ');
    assert.match(text, /Verordnung \(EU\) 2026\/1744/);
    assert.doesNotMatch(text, /Gesetzlich derzeit|2\. August 2026|2\. August 2027/);
  }
});
