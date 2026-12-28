#!/usr/bin/env node
/**
 * Statements about when an obligation applies follow the legal calendar day. Before the day of
 * Art. 113 the texts announce it, afterwards they state it, without a change of the assessment.
 * Covers the PDF report, the fundamental rights impact assessment, systems under Annex I,
 * Section B, the open start date after the exception of Art. 6(3) and the replaced guidelines on
 * Art. 50.
 *
 * Usage: node tests/test-aiact-application-dates.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { registerTranslations } from '../src/core/i18n.js';
import { getState, resetState, setState } from '../src/core/state.js';
import {
  buildEuAiActComplianceViewState,
  setEuAiActComplianceEvidenceNote,
  toggleEuAiActComplianceRequirement,
} from '../src/core/eu-ai-act-compliance-state.js';
import { CONTENT_SOURCES } from '../src/data/content-sources.js';
import { AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN } from '../src/data/eu-ai-act/legal-status.js';
import {
  enrichAssessedObligationDeadline,
  resolveFriaStart,
  resolveHighRiskStart,
} from '../src/data/eu-ai-act/high-risk-start.js';
import { resolveAiActDeadline } from '../src/data/eu-ai-act/norm-calendar.js';
import { OBLIGATIONS_CATALOG } from '../src/data/eu-ai-act/obligations.js';
import { TRANSLATIONS_DE } from '../src/data/eu-ai-act/translations-de.js';
import { highRiskBody } from '../src/export/pdf/report-aiact-v2.js';
import { keySentence } from '../src/export/pdf/v3/aiact.js';
import { aiActReviewReasonsLabel, aiActTokenLabel } from '../src/export/xlsx/eu-ai-act-labels.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { classify } from './helpers/ai-act-answers.mjs';
import { DECEMBER_12_SOURCES } from './helpers/eu-ai-act-historical-source-stamps.mjs';

registerTranslations('de', de);
registerTranslations('en', en);

const ANNEX_III = 'Annex III (significant risk, profiling, or Art. 6(3) exception not fully documented)';
const ANNEX_I_A = 'Annex I, Section A (third-party conformity assessment required)';
const ANNEX_I_B =
  'Annex I, Section B (third-party conformity assessment required; Art. 2(2) limited scope)';
const PRODUCT_A =
  'Product with AI safety component (Annex I, Section A; third-party conformity assessment required)';

function body(basis, day, lang) {
  resetState('aiact');
  setState('aiact', { highRisk: true, highRiskBasis: basis });
  return highRiskBody(lang, 'X', day);
}

test('the result text of a high-risk system follows the day its obligations apply from', () => {
  for (const [basis, date, dayDe, dayEn] of [
    [[ANNEX_III], '2027-12-02', '2. Dezember 2027', '2 December 2027'],
    [[ANNEX_I_A], '2028-08-02', '2. August 2028', '2 August 2028'],
    [[PRODUCT_A], '2028-08-02', '2. August 2028', '2 August 2028'],
  ]) {
    const before = date.replace('-02', '-01').replace(/-02$/, '-01');
    for (const day of ['2026-12-22', before]) {
      assert.match(body(basis, day, 'de'), new RegExp(`gelten ab dem ${dayDe}\\.`), day);
      assert.match(body(basis, day, 'en'), new RegExp(`apply from ${dayEn}\\.`), day);
    }
    for (const day of [date, '2030-01-01']) {
      assert.match(body(basis, day, 'de'), new RegExp(`gelten seit dem ${dayDe}\\.`), day);
      assert.match(body(basis, day, 'en'), new RegExp(`have applied since ${dayEn}\\.`), day);
    }
  }
});

test('Annex III and Annex I in one assessment keep their own dates', () => {
  const between = body([ANNEX_III, ANNEX_I_A], '2028-01-10', 'de');
  assert.match(between, /Anhang III seit dem 2\. Dezember 2027/);
  assert.match(between, /Anhang I ab dem 2\. August 2028/);
  assert.match(
    body([ANNEX_III, ANNEX_I_A], '2028-01-10', 'en'),
    /have applied since 2 December 2027; .*they apply from 2 August 2028/,
  );
});

test('Annex I, Section B: no obligations of Chapter III, on any day', () => {
  for (const day of ['2026-12-22', '2028-08-02', '2030-01-01']) {
    const german = body([ANNEX_I_B], day, 'de');
    assert.match(german, /nur Art\. 6 Abs\. 1, Art\. 60a und Art\. 102 bis 112/);
    assert.match(german, /Pflichten aus Kapitel III gelten nicht unmittelbar/);
    const english = body([ANNEX_I_B], day, 'en');
    assert.match(english, /only Art\. 6\(1\), Art\. 60a and Arts\. 102 to 112/);
    assert.match(english, /Chapter III obligations do not apply directly/);
  }
  assert.equal(resolveHighRiskStart({ highRiskBasis: [ANNEX_I_B] }).sectionBOnly, true);
  assert.equal(resolveHighRiskStart({ highRiskBasis: [ANNEX_I_B, ANNEX_III] }).sectionBOnly, false);
});

test('Annex III beside Annex I: the date of Annex I counts for products under Section A only', () => {
  const EMPLOYMENT = { HR4: ['employment'], HR5: ['yes'], E4: ['additionalDeployerRole'] };
  const datesOf = (state) =>
    ['providerHighRisk', 'deployerHighRisk'].map((id) => {
      assert.ok([...state.obligations].some((entry) => (entry.id ?? entry) === id), id);
      const { deadlineInfo } = enrichAssessedObligationDeadline(OBLIGATIONS_CATALOG[id], state);
      return deadlineInfo.date ?? deadlineInfo.dualStatutoryBaselines.map((entry) => entry.date);
    });
  const both = ['2027-12-02', '2028-08-02'];
  for (const [laws, expected] of [
    [{}, '2027-12-02'],
    // Art. 2(2) names no obligation of Chapter III for Section B: they apply through Annex III.
    [{ HR1: ['motorVehicles'] }, '2027-12-02'],
    [{ HR2: ['lifts'] }, both],
    [{ HR1: ['motorVehicles'], HR2: ['lifts'] }, both],
  ])
    assert.deepEqual(datesOf(classify({ ...EMPLOYMENT, ...laws })), [expected, expected]);
});

test('the fundamental rights impact assessment applies from 2 December 2027', () => {
  assert.deepEqual(
    ['2026-12-22', '2027-12-01', '2027-12-02'].map((day) => resolveFriaStart(day).applies),
    [false, false, true],
  );
});

test('the key sentence separates obligations that apply now from later and undated ones', () => {
  const D = {
    classified: true,
    role: 'Anbieter',
    riskClassLabel: 'Hochrisiko',
    obligations: [
      { title: 'A', op: [0, 1], fut: [0, 0], from: '2. Februar 2025' },
      { title: 'B', op: [0, 0], fut: [0, 9], from: '2. Dezember 2027' },
      { title: 'C', op: [0, 0], fut: [0, 3], from: '' },
    ],
  };
  assert.equal(
    keySentence(D, 'de'),
    'Als Anbieter fällt das System in die Risikoklasse „Hochrisiko“. Derzeit gilt eine Pflichtgruppe: A. Ab dem 2. Dezember 2027 gilt die Pflichtgruppe B. Ohne festen Geltungsbeginn: C.',
  );
  assert.match(
    keySentence(D, 'en'),
    /One obligation group applies now: A\. From 2\. Dezember 2027, the obligation group B applies\. Without a fixed start date: C\./,
  );
  D.obligations[1] = { title: 'B', op: [0, 9], fut: [0, 0], from: '2. Dezember 2027' };
  assert.match(keySentence(D, 'de'), /Derzeit gelten 2 Pflichtgruppen: A und B\./);
});

test('exception of Art. 6(3): the start date is open, never a deadline, and blocks nothing', () => {
  const group = OBLIGATIONS_CATALOG.notifyNCA;
  for (const day of ['2026-12-22', '2027-12-02', '2030-01-01']) {
    const info = resolveAiActDeadline(group, {}, { asOfDate: day });
    assert.equal(info.labelDe, 'Geltungsbeginn offen');
    assert.equal(info.labelEn, 'Start date open');
    assert.equal(info.status, 'startDateOpen');
    assert.equal(info.date, null);
    assert.equal(info.operativeDeadlineDate, null);
    assert.equal(info.futureDeadlineDate, null);
    assert.equal(info.isLegallyEffective, false);
    assert.equal(info.legalStatus.reviewRequired, false);
  }
  assert.match(group.summary, /unclear whether it has applied since 2 August 2026 or applies only/);
  assert.match(
    TRANSLATIONS_DE.obligations.notifyNCA.summary,
    /Ob sie seit dem 2\. August 2026 oder erst ab dem 2\. Dezember 2027 gilt, ist nicht geklärt/,
  );

  resetState('aiact');
  setState('aiact', { obligations: ['notifyNCA'] });
  const view = () => buildEuAiActComplianceViewState(getState('aiact'));
  for (const item of view().obligations[0].items) {
    toggleEuAiActComplianceRequirement({
      key: item.key,
      obligationId: item.obligationId,
      checked: true,
    });
  }
  const done = view().obligations[0];
  assert.equal(done.items.length, 3);
  assert.ok(done.items.every((item) => item.complete));
  assert.equal(done.futureReadinessCheckedCount, 3);
  assert.equal(done.isDone, true);
  // Neither "applicable now" nor "applicable later" in the readable exports.
  assert.ok(done.items.every((item) => item.startDateOpen === true));
  assert.equal(aiActTokenLabel('completionLayer', 'start-date-open', 'de'), 'Geltungsbeginn offen');
  assert.equal(aiActTokenLabel('completionLayer', 'start-date-open', 'en'), 'Start date open');
});

test('guidelines on Art. 50: tick and evidence stay, the renewal names the reason', () => {
  const guidelines = 'ec-ai-act-art50-guidelines-2026';
  const earlier = {
    asOfDate: '2026-12-13',
    sources: DECEMBER_12_SOURCES,
    sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
  };
  resetState('aiact');
  setState('aiact', {
    obligations: ['aiLiteracy', 'transparencyNaturalPersons', 'transparencySyntheticContent'],
  });
  const items = (options) =>
    buildEuAiActComplianceViewState(getState('aiact'), options).obligations.flatMap((o) => o.items);
  for (const item of items({ legalStatusOptions: earlier })) {
    toggleEuAiActComplianceRequirement({
      key: item.key,
      obligationId: item.obligationId,
      checked: true,
      now: new Date('2026-12-13T10:00:00.000Z'),
      legalStatusOptions: earlier,
    });
    if (item.evidenceKey) {
      setEuAiActComplianceEvidenceNote({ evidenceKey: item.evidenceKey, value: 'Nachweis 7' });
    }
  }
  assert.ok(items({ legalStatusOptions: earlier }).every((item) => item.attestationCurrent));

  // The stored project is opened with the current sources, also after a file round trip.
  const stored = JSON.parse(JSON.stringify(getState('aiact')));
  resetState('aiact');
  setState('aiact', stored);
  const reason = `${guidelines}:legal-source-replaced`;
  const now = items({ legalStatusOptions: { asOfDate: '2026-12-23' } });
  const affected = now.filter((item) => item.relevantSourceRefs.includes(guidelines));
  assert.ok(affected.length > 5);
  for (const item of affected) {
    assert.equal(item.checked, true);
    assert.equal(item.attestationStatus, 'review-required');
    assert.ok(item.attestationReviewReasons.includes(reason), item.controlId);
    if (item.evidenceKey) assert.equal(item.evidenceNote, 'Nachweis 7');
    toggleEuAiActComplianceRequirement({
      key: item.key,
      obligationId: item.obligationId,
      checked: true,
      now: new Date('2026-12-23T10:00:00.000Z'),
      legalStatusOptions: { asOfDate: '2026-12-23' },
    });
  }
  for (const item of now.filter((entry) => !affected.includes(entry))) {
    assert.equal(item.attestationStatus, 'attested', item.controlId);
  }
  for (const item of items({ legalStatusOptions: { asOfDate: '2026-12-23' } })) {
    assert.equal(item.attestationStatus, 'attested', item.controlId);
  }
  // A confirmation written by a build whose fingerprint still included the review dates.
  const [first] = affected;
  setState('aiact', {
    complianceCheckAttestations: {
      [first.key]: { ...getState('aiact').complianceCheckAttestations[first.key] },
    },
  });
  const older = structuredClone(getState('aiact'));
  older.complianceCheckAttestations[first.key].sourceFingerprint = 'fnv1a64:24f6dc4ea161d297';
  resetState('aiact');
  setState('aiact', older);
  const [reopened] = items({ legalStatusOptions: { asOfDate: '2026-12-23' } }).filter(
    (item) => item.key === first.key,
  );
  assert.equal(reopened.checked, true);
  assert.ok(reopened.attestationReviewReasons.includes(reason));

  assert.match(aiActReviewReasonsLabel([reason], 'de'), /C\/2026\/6005 vom 12\. November 2026/);
  assert.match(aiActReviewReasonsLabel([reason], 'en'), /C\/2026\/6005 of 12 November 2026/);
  assert.equal(CONTENT_SOURCES[guidelines].adoptionDate, '2026-11-05');
  assert.equal(CONTENT_SOURCES[guidelines].ojPublicationDate, '2026-11-12');
});
