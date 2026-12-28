/**
 * Art. 4 and Art. 50 for a system that is high-risk only under Annex I, Section B: Art. 2(2) does not
 * name them among the provisions that apply. The groups are shown with that open question, whichever
 * answer states the role, and no output counts them as applying now.
 *
 * Usage: node --test tests/test-aiact-section-b-scope.mjs
 */
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { installInterfaceLoader } from './helpers/interface-dom.mjs';

const DAYS = ['2026-12-27', '2027-12-02', '2028-08-02', '2030-09-01'];
mock.timers.enable({ apis: ['Date'], now: new Date(`${DAYS[0]}T10:00:00Z`) });
const at = (day) => mock.timers.setTime(Date.parse(`${day}T10:00:00Z`));

// Catalogue data are plain JSON imports, as the bundler reads them.
installInterfaceLoader();

const { registerTranslations } = await import('../src/core/i18n.js');
const { default: de } = await import('../src/i18n/de.js');
const { default: en } = await import('../src/i18n/en.js');
const { UI_V2_MESSAGES } = await import('../src/i18n/ui-v2.js');
const { getState } = await import('../src/core/state.js');
const { buildEuAiActComplianceViewState, toggleEuAiActComplianceRequirement } =
  await import('../src/core/eu-ai-act-compliance-state.js');
const { classify } = await import('./helpers/ai-act-answers.mjs');
const { outputs } = await import('./helpers/ai-act-outputs.mjs');
registerTranslations('de', { ...de, ...UI_V2_MESSAGES.de });
registerTranslations('en', { ...en, ...UI_V2_MESSAGES.en });

const STATE = { de: 'Geltung offen (Art. 2 Abs. 2)', en: 'applicability open (Art. 2(2))' };
const QUESTION = {
  de: 'Ob diese Pflichten trotzdem gelten, ist eine offene Auslegungsfrage.',
  en: 'Whether these obligations apply nevertheless is an open question of interpretation.',
};
const has = (text, part) =>
  text.replace(/\s+/g, ' ').toLowerCase().includes(part.toLowerCase());
const GROUPS = ['aiLiteracy', 'transparencyNaturalPersons', 'transparencyDeepfake'];
const VEHICLE = { HR1: ['motorVehicles'], R4: ['interactNaturalPersons', 'deepfake'] };
const view = () => buildEuAiActComplianceViewState(getState('aiact'));
const groupOf = (id) => view().obligations.find((group) => group.id === id);

test('main role, additional role and territorial scope lead to the same groups and counts', () => {
  const stated = {
    deployer: [
      { E1: 'deployer' },
      { E1: 'distributor', E4: ['additionalDeployerRole'] },
      { E1: 'distributor', S1: ['distributorPlaceOnMarket', 'establishedInEU'] },
    ],
    provider: [
      { E1: 'provider' },
      { E1: 'importer', E4: ['additionalProviderRole'] },
      { E1: 'importer', S1: ['importerInEU', 'placeOnMarketAI'] },
    ],
  };
  for (const [role, ways] of Object.entries(stated)) {
    const results = ways.map((map) => {
      const { aiActRiskClass, obligations } = classify({ ...map, HR1: ['motorVehicles'] });
      assert.equal(aiActRiskClass, 'high');
      const literacy = groupOf('aiLiteracy');
      return [
        [...obligations].sort(),
        literacy?.deadlineInfo.labelDe,
        literacy?.operativeTotalCount,
        literacy?.futureReadinessTotalCount,
        view().totalCount,
      ];
    });
    assert.equal(results[0][1], STATE.de, role);
    assert.equal(results[0][2], 0);
    assert.ok(results[0][3] > 0);
    for (const other of results.slice(1)) assert.deepEqual(other, results[0], role);
  }
  // Without a provider or deployer role there is no question to leave open.
  assert.ok(!classify({ E1: 'importer', HR1: ['motorVehicles'] }).obligations.includes('aiLiteracy'));
});

test('the groups are shown and never count as applying, on any day', () => {
  for (const day of DAYS) {
    at(day);
    classify({ E1: 'provider', ...VEHICLE });
    for (const id of GROUPS) {
      const group = groupOf(id);
      assert.equal(group.deadlineInfo.labelEn, STATE.en, `${id} ${day}`);
      assert.equal(group.deadlineDate, null);
      assert.equal(group.operativeTotalCount, 0, `${id} ${day}`);
      assert.ok(group.items.length > 0);
      assert.ok(group.items.every((item) => item.isApplicable !== true));
    }
    assert.equal(view().totalCount, 0, day);
  }
  at(DAYS[0]);
});

test('beside Annex III or Section A the obligations apply as for every system', () => {
  for (const more of [{ HR4: ['employment'] }, { HR2: ['lifts'] }]) {
    classify({ E1: 'provider', ...VEHICLE, ...more });
    for (const id of GROUPS) assert.ok(groupOf(id).operativeTotalCount > 0, id);
  }
  classify({ E1: 'provider', R4: VEHICLE.R4 });
  for (const id of GROUPS) assert.ok(groupOf(id).operativeTotalCount > 0, id);
});

test('a confirmation from the time the requirement counted as applicable stays valid', () => {
  classify({ E1: 'provider', ...VEHICLE });
  const [item] = groupOf('aiLiteracy').items;
  toggleEuAiActComplianceRequirement({ key: item.key, obligationId: item.obligationId, checked: true });
  const slice = structuredClone(getState('aiact'));
  slice.complianceCheckAttestations[item.key].attestedCompletionLayer = 'operative-compliance';
  assert.equal(slice.complianceCheckAttestations[item.key].attestedApplicableFrom, '2025-02-02');
  const after = buildEuAiActComplianceViewState(slice)
    .obligations.find((group) => group.id === 'aiLiteracy')
    .items.find((entry) => entry.key === item.key);
  assert.equal(after.carriedForwardReviewRequired, false);
});

for (const E1 of ['provider', 'deployer'])
  test(`${E1}: every output states the open question, none counts the groups as applicable`, async () => {
    classify({ E1, ...VEHICLE });
    for (const lang of ['de', 'en']) {
      const out = await outputs(lang);
      for (const kind of ['pdf', 'word', 'excel']) {
        assert.ok(has(out[kind], STATE[lang]), `${kind} ${lang}: state`);
        assert.ok(has(out[kind], QUESTION[lang]), `${kind} ${lang}: question`);
      }
      assert.ok(has(out.csv, STATE[lang]), out.csv);
      assert.doesNotMatch(out.csv, /2025|2026-08-02|02\.08\.2026|2\. August 2026|2 August 2026/);
      assert.doesNotMatch(
        out.pdf,
        lang === 'de'
          ? /Derzeit gelten|Derzeit gilt|jetzt anwendbar|Jetzt anwendbar, erfüllt/
          : /currently apply|currently applies|applicable now are|Applicable now, fulfilled/,
      );
      assert.doesNotMatch(out.word, /heute anwendbare Pflicht|duty applicable today/i);
      assert.doesNotMatch(out.excel, /heute anwendbare Pflicht|duty applicable today/i);

      const [component] = out.oscal['oscal-bundle']['component-definition'].components;
      const requirements = component['control-implementations'][0]['implemented-requirements'];
      const marked = requirements.filter((entry) =>
        entry.props.some((prop) => prop.name === 'applicability' && has(prop.remarks, QUESTION[lang])),
      );
      assert.ok(marked.length >= 3, 'oscal');
      for (const { props } of marked)
        assert.doesNotMatch(props.find((prop) => prop.name === 'completion-scopes').value, /operative/);

      const literacy = out.json.obligations.find((entry) => entry.id === 'aiLiteracy');
      assert.equal(literacy.deadlineStatus, 'scopeOpen');
      assert.equal(literacy.deadlineInfo.operativeDeadlineDate, null);
    }
  });
