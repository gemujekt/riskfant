/**
 * Annex IV report and deployer dossier of the EU AI Act module: the picker preview, the exported
 * file and the obligations the classification assigns state the same for every combination of
 * roles, risk class and annex. Obligations that apply later are named, not reported as missing.
 *
 * Usage: node --test tests/test-aiact-export-applicability.mjs
 */
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { registerTranslations, setLanguage } from '../src/core/i18n.js';
import {
  buildEuAiActComplianceViewState,
  toggleEuAiActComplianceRequirement,
} from '../src/core/eu-ai-act-compliance-state.js';
import { getState, resetState, setState } from '../src/core/state.js';
import { FRIA_FIELD_IDS } from '../src/data/eu-ai-act/fria.js';
import {
  buildAnnexIvDocument,
  buildDeployerDossier,
  buildNonApplicabilityStub,
} from '../src/export/annex-export-engine.js';
import { classificationFacts, formatApplicability } from '../src/export/annex-consistency.js';
import { previewAnnexFormats } from '../src/export/annex-export-run.js';
import { defaultAnnexFormat } from '../src/export/annex-format-choice.js';
import { buildAiActModel } from '../src/export/xlsx/eu-ai-act-workbook.js';
import { annexReasonKey } from '../src/ui-v2/modules/kivo/status-model.js';
import uiKivo from '../src/i18n/ui-v2/kivo.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { classify } from './helpers/ai-act-answers.mjs';

// Before the start dates of Chapter III, on whatever day the test runs.
mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-26T10:00:00Z') });
registerTranslations('de', de);
registerTranslations('en', en);

const META = { generatedAt: '2026-12-26T10:00:00.000Z', documentVersion: 'v1.0' };
const BUILD = { 'annex-iv': buildAnnexIvDocument, 'operator-dossier': buildDeployerDossier };
const EXCEPTION = [
  'narrowProceduralTask',
  'noSignificantRisk',
  'noProfiling',
  'documentedAssessment',
];

function exported(format, lang = 'de', model = buildAiActModel({ lang })) {
  setLanguage(lang);
  const doc = BUILD[format](model, { ...META, lang });
  return { doc, stub: buildNonApplicabilityStub(format, model, { ...META, lang }, doc) };
}

const ROLES = {
  provider: { E1: 'provider' },
  deployer: { E1: 'deployer' },
  importer: { E1: 'importer' },
  distributor: { E1: 'distributor' },
  manufacturer: { E1: 'productManufacturer' },
  'provider and deployer': { E1: 'provider', E4: ['additionalDeployerRole'] },
  'deployer and provider': { E1: 'deployer', E4: ['additionalProviderRole'] },
  'importer and provider': { E1: 'importer', E4: ['additionalProviderRole'] },
  'distributor and deployer': { E1: 'distributor', E4: ['additionalDeployerRole'] },
  'manufacturer and deployer': { E1: 'productManufacturer', E4: ['additionalDeployerRole'] },
  'manufacturer outside Art. 2(1)(e), deployer': {
    E1: 'productManufacturer',
    E3: ['none'],
    E4: ['additionalDeployerRole'],
    S1: ['establishedInEU'],
  },
  'deployer that takes over under Art. 25': { E1: 'deployer', E2: ['repurpose'] },
  'distributor that takes over under Art. 25': { E1: 'distributor', E2: ['repurpose'] },
};
const product = (role, law, section) =>
  role.E1 === 'productManufacturer' ? { HR6: [law] } : { [section]: [law] };
const SYSTEMS = {
  'Annex III': () => ({ HR4: ['education'] }),
  'Annex I, Section A': (role) => product(role, 'lifts', 'HR2'),
  'Annex I, Section B': (role) => product(role, 'motorVehicles', 'HR1'),
  'Section B (machinery)': (role) => product(role, 'machinery', 'HR1'),
  'Section B and Annex III': (role) => ({
    ...product(role, 'marineEquipment', 'HR1'),
    HR4: ['education'],
  }),
  'Section B, Art. 6(3) exception': (role) => ({
    ...product(role, 'motorVehicles', 'HR1'),
    HR4: ['education'],
    HR5: EXCEPTION,
  }),
  limited: () => ({ R4: ['deepfake'] }),
  minimal: () => ({}),
  prohibited: () => ({ R3: ['socialScoring'] }),
  'prohibited, Section B': (role) => ({
    ...product(role, 'motorVehicles', 'HR1'),
    R3: ['socialScoring'],
  }),
};

test('preview, file and assigned obligations agree for every role, class and annex', () => {
  // The provenance of an export does not depend on the role; building it once keeps the table fast.
  classify(ROLES.provider);
  const { provenance } = buildAiActModel({ lang: 'de' });
  const deviations = [];
  let highRisk = 0;
  for (const [roleName, role] of Object.entries(ROLES)) {
    for (const [systemName, system] of Object.entries(SYSTEMS)) {
      const state = classify({ ...role, ...system(role) });
      const name = `${roleName}, ${systemName}`;
      const model = buildAiActModel({ lang: 'de', provenance });
      const preview = formatApplicability(classificationFacts(model));
      const assigned = {
        'annex-iv': state.obligations.includes('providerHighRisk'),
        'operator-dossier': state.obligations.includes('deployerHighRisk'),
      };
      for (const format of Object.keys(BUILD)) {
        const { doc, stub } = exported(format, 'de', model);
        const applies = stub === null;
        const report = (text) => deviations.push(`${name}, ${format}: ${text}`);
        if (preview[format].applies !== applies) report('preview and file differ');
        if ((preview[format].finding?.id ?? null) !== (stub?.verdict.invariant ?? null)) {
          report('preview and file name different reasons');
        }
        if (state.aiActRiskClass === 'high') {
          highRisk += 1;
          if (assigned[format] !== applies) report(`assigned ${assigned[format]}, file ${applies}`);
        }
        if (state.aiActRiskClass === 'prohibited' && (applies || stub.recommendedFormat)) {
          report('a prohibited practice has no document');
        }
        if (stub?.recommendedFormat && !preview[stub.recommendedFormat].applies) {
          report(`recommends ${stub.recommendedFormat}, which does not apply`);
        }
        if (applies && doc.integrity.findings.some((finding) => finding.severity === 'critical')) {
          report('an applicable document contradicts itself');
        }
      }
    }
  }
  assert.deepEqual(deviations, []);
  assert.ok(highRisk > 100, `${highRisk} high-risk cases`);
});

test('Annex I, Section B: both documents name Art. 2(2) and no missing obligations', async () => {
  for (const [role, format, id] of [
    ['provider', 'annex-iv', 'AIAC-C10'],
    ['deployer', 'annex-iv', 'AIAC-C10'],
    ['deployer', 'operator-dossier', 'AIAC-D4'],
    ['provider', 'operator-dossier', 'AIAC-D4'],
  ]) {
    classify({ E1: role, HR1: ['motorVehicles'] });
    setState('project', { deploymentPhase: 'production' });
    const preview = await previewAnnexFormats();
    assert.equal(preview[format].applies, false);
    assert.equal(defaultAnnexFormat(preview), 'oscal');
    const key = annexReasonKey(preview[format].finding);
    for (const lang of ['de', 'en']) {
      assert.match(uiKivo[lang][key], /(Anhang|Annex) I/, `${lang} ${key}`);
      const { doc, stub } = exported(format, lang);
      // In production, without a recorded purpose: C4 is the only other finding.
      const findings = doc.integrity.findings.map((finding) => finding.id);
      assert.deepEqual(findings.filter((finding) => finding !== 'AIAC-C4'), [id]);
      assert.doesNotMatch(JSON.stringify(doc.sections), /Widerspruch|Contradiction/);
      assert.equal(stub.verdict.invariant, id);
      assert.match(stub.verdict.detail, lang === 'de' ? /Art\. 2 Abs\. 2/ : /Art\. 2\(2\)/);
      assert.equal(stub.recommendedFormat, 'oscal');
    }
  }
  resetState('project');
});

test('the dialog offers both documents to a provider that is also the deployer', async () => {
  for (const [E1, extra] of [
    ['provider', 'additionalDeployerRole'],
    ['deployer', 'additionalProviderRole'],
  ]) {
    classify({ E1, E4: [extra], HR4: ['essentialCredit'], R5: ['annexIII5bCredit'] });
    const preview = await previewAnnexFormats();
    for (const format of Object.keys(BUILD)) {
      assert.equal(preview[format].applies, true, `${E1}: ${format}`);
      const { doc, stub } = exported(format);
      assert.equal(stub, null);
      const { entityRoles } = doc.role ?? doc.classification;
      assert.deepEqual(entityRoles.toSorted(), ['deployer', 'provider']);
    }
  }
});

test('personal, non-professional use establishes no deployer role', () => {
  classify({
    E1: 'deployer',
    E4: ['additionalProviderRole'],
    HR4: ['education'],
    R2: ['personalUse'],
  });
  assert.equal(exported('annex-iv').stub, null);
  assert.equal(exported('operator-dossier').stub.verdict.invariant, 'AIAC-D2');
});

test('importers and distributors are not referred to the deployer dossier', () => {
  for (const E1 of ['importer', 'distributor']) {
    classify({ E1, HR4: ['education'] });
    for (const format of Object.keys(BUILD)) {
      const { stub } = exported(format);
      assert.equal(stub.verdict.applies, false, `${E1} ${format}`);
      assert.equal(stub.recommendedFormat, 'oscal');
      assert.match(stub.recommendation, /OSCAL/);
    }
  }
});

test('a missing deployer role is explained with Art. 3, not with Art. 25', () => {
  classify({ E1: 'provider', HR4: ['education'] });
  for (const lang of ['de', 'en']) {
    const { stub } = exported('operator-dossier', lang);
    assert.equal(stub.recommendedFormat, 'annex-iv');
    const { detail, regulatoryReference } = stub.verdict;
    for (const text of [detail, regulatoryReference, stub.recommendation]) {
      assert.doesNotMatch(text, /Art\. 25/);
    }
    assert.match(detail, lang === 'de' ? /Art\. 3 Nr\. 4/ : /Art\. 3\(4\)/);
  }
});

const section = (doc, key) => doc.sections.find((entry) => entry.key === key);

test('dossier: later obligations under Art. 26 and 27 are named with their state', () => {
  classify({ E1: 'deployer', HR4: ['education'], R5: ['publicBodyOrService'] });
  const state = getState('aiact');
  const items = buildEuAiActComplianceViewState(state).obligations.flatMap((group) => group.items);
  for (const item of items.filter((entry) => /^Art\. 26/.test(entry.article)).slice(0, 2)) {
    toggleEuAiActComplianceRequirement({
      key: item.key,
      obligationId: item.obligationId,
      checked: true,
    });
  }
  for (const lang of ['de', 'en']) {
    const { doc, stub } = exported('operator-dossier', lang);
    assert.equal(stub, null);
    const planned = doc.planningContext.futureReadiness.requirements;
    for (const [key, article, done] of [
      ['operation', /^Art\. 26/, 2],
      ['fria', /^Art\. 27/, 0],
    ]) {
      const { content, notes } = section(doc, key);
      const count = planned.filter((row) => article.test(row.article)).length;
      assert.ok(count > 5, `${key}: ${count}`);
      assert.deepEqual(content.requirements, [], 'nothing counts as applicable today');
      assert.equal(content.scheduledObligationStatus.count, count);
      assert.equal(content.scheduledObligationStatus.checkedCount, done);
      assert.equal(notes.length, 1);
      assert.match(notes[0], lang === 'de' ? /späteren Datum/ : /later date/);
      assert.notEqual(section(doc, key).dataAvailability, 'not-captured');
    }
  }
});

test('dossier: captured elements of the impact assessment are never reported as missing', () => {
  const fields = Object.fromEntries(FRIA_FIELD_IDS.map((id) => [id, `T ${id}`]));
  const gap = /Keine Grundrechte-Folgenabschätzung \(Art\. 27\) vorhanden/;
  classify({ E1: 'deployer', HR4: ['education'], R5: ['publicBodyOrService'] });
  assert.equal(section(exported('operator-dossier').doc, 'fria').dataAvailability, 'partial');
  setState('fria', { fields });
  let fria = section(exported('operator-dossier').doc, 'fria');
  assert.equal(fria.dataAvailability, 'fields-present');
  assert.doesNotMatch(fria.notes.join(' '), gap);

  // Captured earlier, no longer required: the texts stay in the dossier with a note.
  classify({ E1: 'deployer', HR4: ['education'], R5: ['none'] });
  setState('fria', { fields });
  fria = section(exported('operator-dossier').doc, 'fria');
  assert.equal(fria.content.friaFields[0].value, 'T processes');
  assert.equal(fria.dataAvailability, 'partial');
  assert.doesNotMatch(fria.notes.join(' '), gap);
  resetState('fria');
  assert.match(section(exported('operator-dossier').doc, 'fria').notes.join(' '), gap);
});

test('a declared trigger under Annex III 5(b) assigns the impact assessment', () => {
  const state = classify({ E1: 'deployer', HR4: ['education'], R5: ['annexIII5bCredit'] });
  assert.ok(state.obligations.includes('fundamentalRightsImpactAssessment'));
  assert.doesNotMatch(state.statusNotes.join(' '), /FRIA is not applicable/);
  const fria = section(exported('operator-dossier').doc, 'fria');
  assert.ok(fria.content.scheduledObligationStatus.count > 5);
});

test('Annex IV: a point whose obligations apply later counts as captured', () => {
  classify({ E1: 'provider', HR4: ['education'] });
  const { doc } = exported('annex-iv');
  for (const point of [3, 9]) {
    const entry = doc.sections.find((item) => item.point === point);
    assert.match(entry.notes[0], /späteren Datum/);
    assert.equal(entry.dataAvailability, 'fields-present', `point ${point}`);
  }
});
