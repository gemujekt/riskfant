#!/usr/bin/env node

import assert from 'node:assert/strict';

import { CONTENT_SOURCES } from '../src/data/content-sources.js';
import {
  AI_ACT_BINDING_LEVEL,
  AI_ACT_LEGAL_LAYER,
  AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
  AI_ACT_LEGAL_SOURCE_REFS,
  AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN,
  AI_ACT_OMNIBUS_OJ_SOURCE_REF,
  createAiActLegalSourceSnapshot,
  deriveAiActEntryIntoForce,
  evaluateAiActSourceReleaseGate,
  resolveAiActLegalStatus,
} from '../src/data/eu-ai-act/legal-status.js';
import { resolveAiActDeadline } from '../src/data/eu-ai-act/norm-calendar.js';
import {
  EU_AI_ACT_ASSESSMENT_TIME_ZONE,
  toEuAiActLegalCalendarDate,
} from '../src/data/eu-ai-act/legal-date.js';
import {
  NOVEMBER_3_SOURCES,
  JULY_SOURCES,
  OCTOBER_7_SOURCES,
  OCTOBER_24_SOURCES,
  SEPTEMBER_21_SOURCES,
} from './helpers/eu-ai-act-historical-source-stamps.mjs';

console.log('EU AI Act legal status and source gate');

// Historical scenarios must use the review evidence available at that time.
const julySources = JULY_SOURCES;
const september21Sources = SEPTEMBER_21_SOURCES;

assert.equal(EU_AI_ACT_ASSESSMENT_TIME_ZONE, 'Europe/Brussels');
assert.equal(
  toEuAiActLegalCalendarDate(new Date('2026-07-18T21:59:59.999Z')),
  '2026-07-18',
  'summer legal day must not advance before Brussels midnight',
);
assert.equal(
  toEuAiActLegalCalendarDate(new Date('2026-07-18T22:00:00.000Z')),
  '2026-07-19',
  'summer legal day must advance at Brussels midnight',
);
assert.equal(
  toEuAiActLegalCalendarDate(new Date('2026-12-31T22:59:59.999Z')),
  '2026-12-31',
  'winter legal day must retain the Brussels calendar year before midnight',
);
assert.equal(
  toEuAiActLegalCalendarDate(new Date('2026-12-31T23:00:00.000Z')),
  '2027-01-01',
  'winter legal day must roll over at Brussels midnight',
);

function ojSourceFixture(overrides = {}) {
  return {
    authority: 'Publications Office of the European Union',
    title: 'Digital Omnibus on AI — Official Journal publication',
    version: 'OJ fixture',
    procedure: '2025/0359(COD)',
    publicationDate: '2026-07-31',
    url: 'https://eur-lex.europa.eu/eli/reg/2026/fixture/oj/eng',
    sourceClass: 'primary-legal-text',
    sourceStatus: 'official-journal-publication',
    releaseUse: 'binding-amending-law',
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    ojPublicationDate: '2026-07-31',
    ojPublicationVerified: true,
    entryIntoForce: '2026-08-03',
    applicableFrom: '2026-08-03',
    verifiedAt: '2026-08-01',
    evidence: ['Deterministic test fixture.'],
    ...overrides,
  };
}

function trustedOjOptions(overrides = {}) {
  const signedFinalRef = 'eu-ai-act-digital-omnibus-signed-final-2026';
  const procedureRef = 'ep-oeil-digital-omnibus-ai-2026';
  return {
    sources: {
      ...julySources,
      // A verified OJ fixture represents the completed monitoring action that
      // retires the prior daily pending-publication milestones.
      [signedFinalRef]: {
        ...CONTENT_SOURCES[signedFinalRef],
        reviewBy: null,
        maxAgeDays: 1000,
      },
      [procedureRef]: {
        ...CONTENT_SOURCES[procedureRef],
        reviewBy: null,
        maxAgeDays: 1000,
      },
      [AI_ACT_OMNIBUS_OJ_SOURCE_REF]: ojSourceFixture(),
    },
    sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
    officialJournalSourceRef: AI_ACT_OMNIBUS_OJ_SOURCE_REF,
    ...overrides,
  };
}

const signedFinal = CONTENT_SOURCES['eu-ai-act-digital-omnibus-signed-final-2026'];
assert.equal(signedFinal.version, 'PE-CONS 30/1/26 REV 1');
assert.equal(signedFinal.sourceClass, 'primary-legal-text');
assert.equal(signedFinal.sourceStatus, 'superseded-signed-final-text');
assert.equal(signedFinal.bindingLevel, AI_ACT_BINDING_LEVEL.informationalOfficial);
assert.equal(signedFinal.releaseUse, 'historical-context-only');
assert.equal(signedFinal.ojPublicationDate, '2026-07-24');
assert.equal(signedFinal.entryIntoForce, '2026-07-27');
assert.equal(signedFinal.applicableFrom, '2026-07-27');
assert.equal(signedFinal.verifiedAt, '2026-07-24');
assert.equal(signedFinal.retiredAt, '2026-07-24');
assert.equal(signedFinal.supersededBy, AI_ACT_OMNIBUS_OJ_SOURCE_REF);
assert.match(signedFinal.url, /^https:\/\/eur-lex\.europa\.eu\//);

const officialJournal = CONTENT_SOURCES[AI_ACT_OMNIBUS_OJ_SOURCE_REF];
assert.equal(officialJournal.version, 'Regulation (EU) 2026/1744; CELEX 32026R1744');
assert.equal(officialJournal.sourceStatus, 'official-journal-publication');
assert.equal(officialJournal.bindingLevel, AI_ACT_BINDING_LEVEL.bindingAmendingLaw);
assert.equal(officialJournal.ojPublicationDate, '2026-07-24');
assert.equal(officialJournal.entryIntoForce, '2026-07-27');
assert.equal(officialJournal.activationMode, 'static-in-force');
assert.deepEqual(
  officialJournal.artifacts.map(({ language, sha256 }) => [language, sha256]),
  [
    ['de', 'cbb0793bae7751c7ee94176a20e893039708762ea021e367317c18ce021df1d1'],
    ['en', '0bea4d808256b08275777949ba9cb3c70b7d02e4ebb3ac9b205671b1f552d386'],
  ],
);
assert.ok(AI_ACT_LEGAL_SOURCE_REFS.includes(AI_ACT_OMNIBUS_OJ_SOURCE_REF));
assert.equal(
  AI_ACT_LEGAL_SOURCE_REFS.includes('eu-ai-act-digital-omnibus-signed-final-2026'),
  false,
);
assert.equal(AI_ACT_LEGAL_SOURCE_REFS.includes('ep-oeil-digital-omnibus-ai-2026'), false);

for (const sourceRef of [
  'ec-ai-act-transparency-code-2026',
  'ec-ai-act-transparency-code-signing-faq-2026',
  'ec-ai-act-transparency-code-opinion-2026',
  'ai-board-transparency-code-assessment-2026',
]) {
  const source = CONTENT_SOURCES[sourceRef];
  assert.ok(source, `${sourceRef} must be registered`);
  assert.equal(source.bindingLevel, AI_ACT_BINDING_LEVEL.voluntaryNonConclusive);
  assert.equal(source.releaseUse, 'implementation-support-only');
  assert.notEqual(source.sourceStatus, 'draft');
  assert.match(source.evidence.join(' '), /voluntary|does not.*conclusive/i);
}

for (const sourceRef of ['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026']) {
  const source = CONTENT_SOURCES[sourceRef];
  assert.ok(source, `${sourceRef} must be registered`);
  assert.equal(source.bindingLevel, AI_ACT_BINDING_LEVEL.informationalOfficial);
  assert.equal(source.releaseUse, 'implementation-support-only');
  assert.notEqual(source.sourceStatus, 'draft');
  assert.equal(source.reviewBy, '2027-02-01');
  assert.ok(AI_ACT_LEGAL_SOURCE_REFS.includes(sourceRef));
}
for (const sourceRef of [
  'ec-ai-system-definition-guidelines-2025',
  'ec-ai-act-prohibited-practices-guidelines-2025',
  'ec-ai-act-gpai-guidelines-2025',
  'ec-ai-act-gpai-code-2025',
  'ec-ai-act-gpai-code-adequacy-2025',
  'ec-ai-act-gpai-code-faq-2026',
  'ec-ai-act-gpai-training-summary-template-2025',
]) {
  assert.ok(
    AI_ACT_LEGAL_SOURCE_REFS.includes(sourceRef),
    `${sourceRef} must be bound into legal snapshots and approval identity`,
  );
}
assert.equal(
  AI_ACT_LEGAL_SOURCE_REFS.includes('ec-ai-act-art50-draft-guidelines-2026'),
  false,
  'the superseded Article 50 draft must not remain an active legal source',
);
const retiredArticle50Draft = CONTENT_SOURCES['ec-ai-act-art50-draft-guidelines-2026'];
assert.equal(retiredArticle50Draft.sourceStatus, 'superseded-draft');
assert.equal(retiredArticle50Draft.releaseUse, 'historical-context-only');
assert.equal(retiredArticle50Draft.retiredAt, '2026-07-20');
assert.equal(retiredArticle50Draft.supersededBy, 'ec-ai-act-art50-guidelines-2026');

const highRiskDraft = CONTENT_SOURCES['ec-ai-act-high-risk-draft-guidelines-2026'];
assert.equal(highRiskDraft.sourceStatus, 'draft');
assert.equal(highRiskDraft.releaseUse, 'review-only-context');
assert.equal(highRiskDraft.bindingLevel, AI_ACT_BINDING_LEVEL.draftReviewOnly);
assert.equal(highRiskDraft.applicableFrom, null);
assert.equal(highRiskDraft.consultationEndDate, '2026-07-23');
// Still a draft; final adoption planned by the end of 2026. The 14-day draft review cadence
// continues (next review 26 December 2026).
assert.equal(highRiskDraft.verifiedAt, '2026-12-12');
assert.equal(highRiskDraft.reviewBy, '2026-12-26');
assert.equal(highRiskDraft.maxAgeDays, 14);

const retiredSourceGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-07-23',
  sourceRefs: ['ec-ai-act-art50-draft-guidelines-2026'],
});
assert.equal(retiredSourceGate.reviewRequired, true);
assert.deepEqual(retiredSourceGate.findings.map((finding) => finding.reason).sort(), [
  'retired-source-active',
  'source-review-milestone-reached',
]);

// Scenario on the register as reviewed on 4 August 2026:
// both the 90-day age and the milestone fire.
const article50PostApplicationGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-11-02',
  sourceRefs: ['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026'],
  sources: september21Sources,
});
assert.equal(article50PostApplicationGate.reviewRequired, true);
assert.deepEqual(
  article50PostApplicationGate.findings.map((finding) => [finding.sourceRef, finding.reason]),
  [
    ['ec-ai-act-art50-guidelines-2026', 'stale-volatile-official-source'],
    ['ec-ai-act-art50-guidelines-2026', 'source-review-milestone-reached'],
    ['ec-ai-act-art50-faq-2026', 'stale-volatile-official-source'],
    ['ec-ai-act-art50-faq-2026', 'source-review-milestone-reached'],
  ],
);
// The fixed 2 November review milestone still forces a review.
// Renewal never removes a milestone; only the next source round sets a new one.
const article50RenewedGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-11-02',
  sourceRefs: ['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026'],
  sources: OCTOBER_24_SOURCES,
});
assert.deepEqual(
  article50RenewedGate.findings.map((finding) => [finding.sourceRef, finding.reason]),
  [
    ['ec-ai-act-art50-guidelines-2026', 'source-review-milestone-reached'],
    ['ec-ai-act-art50-faq-2026', 'source-review-milestone-reached'],
  ],
);
assert.equal(
  evaluateAiActSourceReleaseGate({
    asOfDate: '2026-11-01',
    sourceRefs: ['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026'],
    sources: OCTOBER_24_SOURCES,
  }).reviewRequired,
  false,
);
// Register before the latest source round: ready until 31 January 2027, the
// review milestone 1 February 2027 forces the next review.
for (const asOfDate of ['2026-11-03', '2027-01-31']) {
  assert.equal(
    evaluateAiActSourceReleaseGate({
      asOfDate,
      sourceRefs: ['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026'],
      sources: NOVEMBER_3_SOURCES,
    }).reviewRequired,
    false,
    asOfDate,
  );
}
// Live register: the review milestone stays 1 February 2027.
for (const asOfDate of ['2026-12-12', '2027-01-31']) {
  assert.equal(
    evaluateAiActSourceReleaseGate({
      asOfDate,
      sourceRefs: ['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026'],
    }).reviewRequired,
    false,
    asOfDate,
  );
}
assert.ok(
  evaluateAiActSourceReleaseGate({
    asOfDate: '2027-02-01',
    sourceRefs: ['ec-ai-act-art50-guidelines-2026', 'ec-ai-act-art50-faq-2026'],
  }).findings.some((finding) => finding.reason === 'source-review-milestone-reached'),
);

const active = resolveAiActLegalStatus();
assert.equal(active.legalStatus, 'in_force');
assert.equal(active.operativeLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(active.current.id, AI_ACT_OMNIBUS_OJ_SOURCE_REF);
assert.equal(active.current.bindingLevel, AI_ACT_BINDING_LEVEL.bindingAmendingLaw);
assert.equal(active.current.version, 'Regulation (EU) 2026/1744; CELEX 32026R1744');
assert.equal(active.ojPublicationDate, '2026-07-24');
assert.equal(active.entryIntoForce, '2026-07-27');
assert.equal(active.applicableFrom, '2026-07-27');
assert.equal(active.activationMode, 'static-in-force');
assert.equal(active.adoptedPendingOj, null);

assert.equal(deriveAiActEntryIntoForce('2026-07-31'), '2026-08-03');
assert.equal(deriveAiActEntryIntoForce('2027-12-30'), '2028-01-02');
assert.equal(deriveAiActEntryIntoForce('2028-02-27'), '2028-03-01');

// A caller-provided OJ date without verification must fail closed.
const unverifiedOj = resolveAiActLegalStatus({
  asOfDate: '2026-08-10',
  verifiedAt: '2026-08-10',
  ojPublicationDate: '2026-07-31',
});
assert.equal(unverifiedOj.legalStatus, 'review_required');
assert.equal(unverifiedOj.operativeLayer, AI_ACT_LEGAL_LAYER.currentLaw);
assert.equal(unverifiedOj.ojPublicationDate, null);
assert.equal(unverifiedOj.entryIntoForce, null);
assert.equal(unverifiedOj.proposedOjPublicationDate, '2026-07-31');
assert.deepEqual(unverifiedOj.reviewReasons, [
  'official-journal-date-mismatch',
  'official-journal-source-unverified',
]);

// A serializable caller boolean and an injected source registry are both
// insufficient without the non-serializable registry capability.
const fabricatedCallerEvidence = resolveAiActLegalStatus({
  asOfDate: '2026-08-10',
  ojPublicationDate: '2026-07-31',
  ojPublicationVerified: true,
  sources: {
    [AI_ACT_OMNIBUS_OJ_SOURCE_REF]: ojSourceFixture(),
  },
});
assert.equal(fabricatedCallerEvidence.operativeLayer, AI_ACT_LEGAL_LAYER.currentLaw);
assert.deepEqual(fabricatedCallerEvidence.reviewReasons, [
  'official-journal-date-mismatch',
  'official-journal-source-unverified',
]);

const mismatchedOjDate = resolveAiActLegalStatus(
  trustedOjOptions({
    asOfDate: '2026-08-10',
    ojPublicationDate: '2026-08-01',
  }),
);
assert.equal(mismatchedOjDate.operativeLayer, AI_ACT_LEGAL_LAYER.currentLaw);
assert.ok(mismatchedOjDate.reviewReasons.includes('official-journal-date-mismatch'));
assert.ok(mismatchedOjDate.reviewReasons.includes('official-journal-source-unverified'));

const untrustedOjHost = resolveAiActLegalStatus(
  trustedOjOptions({
    asOfDate: '2026-08-10',
    sources: {
      ...CONTENT_SOURCES,
      [AI_ACT_OMNIBUS_OJ_SOURCE_REF]: ojSourceFixture({
        url: 'https://example.invalid/fabricated-oj',
      }),
    },
  }),
);
assert.equal(untrustedOjHost.operativeLayer, AI_ACT_LEGAL_LAYER.currentLaw);
assert.ok(untrustedOjHost.reviewReasons.includes('official-journal-source-unverified'));

const verificationPredatesOj = resolveAiActLegalStatus({
  ...trustedOjOptions({
    sources: {
      ...CONTENT_SOURCES,
      [AI_ACT_OMNIBUS_OJ_SOURCE_REF]: ojSourceFixture({ verifiedAt: '2026-07-30' }),
    },
  }),
  asOfDate: '2026-08-10',
  ojPublicationDate: '2026-07-31',
});
assert.equal(verificationPredatesOj.legalStatus, 'review_required');
assert.equal(verificationPredatesOj.operativeLayer, AI_ACT_LEGAL_LAYER.currentLaw);
assert.deepEqual(verificationPredatesOj.reviewReasons, ['oj-verification-predates-publication']);

const historicalBeforePublication = resolveAiActLegalStatus({
  ...trustedOjOptions(),
  asOfDate: '2026-07-30',
  ojPublicationDate: '2026-07-31',
});
assert.equal(historicalBeforePublication.legalStatus, 'adopted_pending_oj');
assert.equal(historicalBeforePublication.ojPublicationDate, null);
assert.equal(historicalBeforePublication.proposedOjPublicationDate, '2026-07-31');

const publishedNotEffective = resolveAiActLegalStatus({
  asOfDate: '2026-08-02',
  verifiedAt: '2026-08-02',
  ojPublicationDate: '2026-07-31',
  simulation: true,
  simulationToken: AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN,
});
assert.equal(publishedNotEffective.entryIntoForce, '2026-08-03');
assert.equal(publishedNotEffective.operativeLayer, AI_ACT_LEGAL_LAYER.currentLaw);
assert.equal(publishedNotEffective.legalStatus, 'published_pending_entry_into_force');
assert.equal(
  publishedNotEffective.publishedPendingEntryIntoForce.bindingLevel,
  AI_ACT_BINDING_LEVEL.publishedPendingEntryIntoForce,
);
assert.equal(publishedNotEffective.simulation, true);

const effective = resolveAiActLegalStatus({
  ...trustedOjOptions(),
  asOfDate: '2026-08-03',
  ojPublicationDate: '2026-07-31',
});
assert.equal(effective.legalStatus, 'in_force');
assert.equal(effective.operativeLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(effective.current.entryIntoForce, '2026-08-03');
assert.equal(effective.current.applicableFrom, '2026-08-03');
assert.equal(effective.current.bindingLevel, AI_ACT_BINDING_LEVEL.bindingAmendingLaw);
assert.equal(effective.adoptedPendingOj, null);
assert.equal(effective.previousLaw.id, 'eu-ai-act-2024-1689');

const defaultCommencement = resolveAiActDeadline({ deadlineKey: 'omnibusEntryIntoForce' });
assert.equal(defaultCommencement.date, '2026-07-27');
assert.equal(defaultCommencement.applicableFrom, '2026-07-27');
assert.equal(defaultCommencement.entryIntoForce, '2026-07-27');
assert.equal(defaultCommencement.legalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(defaultCommencement.activeLegalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(defaultCommencement.isLegallyEffective, true);
assert.equal(defaultCommencement.operativeDeadline.date, '2026-07-27');
assert.equal(defaultCommencement.operativeDeadlineDate, '2026-07-27');
assert.equal(defaultCommencement.futureDeadline, null);

const unverifiedCommencement = resolveAiActDeadline(
  { deadlineKey: 'omnibusEntryIntoForce' },
  {},
  {
    asOfDate: '2026-08-10',
    verifiedAt: '2026-08-10',
    ojPublicationDate: '2026-07-31',
  },
);
assert.equal(unverifiedCommencement.date, null);
assert.equal(unverifiedCommencement.status, 'requiresLegalReview');
assert.equal(unverifiedCommencement.activeLegalLayer, null);

const importedContextCannotSwitchLaw = resolveAiActDeadline(
  { deadlineKey: 'omnibusEntryIntoForce' },
  {
    legalStatusOptions: {
      asOfDate: '2026-08-03',
      ojPublicationDate: '2026-07-31',
      simulation: true,
      simulationToken: AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN,
    },
  },
);
assert.equal(importedContextCannotSwitchLaw.date, '2026-07-27');
assert.equal(importedContextCannotSwitchLaw.legalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(importedContextCannotSwitchLaw.isLegallyEffective, true);

const simulatedCommencement = resolveAiActDeadline(
  { deadlineKey: 'omnibusEntryIntoForce' },
  {},
  {
    ...trustedOjOptions(),
    asOfDate: '2026-08-03',
    verifiedAt: '2026-08-03',
    ojPublicationDate: '2026-07-31',
    simulation: true,
    simulationToken: AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN,
  },
);
assert.equal(simulatedCommencement.date, '2026-08-03');
assert.equal(simulatedCommencement.labelEn, '3 August 2026');
assert.equal(simulatedCommencement.labelDe, '3. August 2026');
assert.equal(simulatedCommencement.status, 'inForce');
assert.equal(simulatedCommencement.legalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(simulatedCommencement.activeLegalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(simulatedCommencement.isLegallyEffective, true);
assert.equal(simulatedCommencement.isApplicable, true);

const scheduledAnnexIII = resolveAiActDeadline(
  { deadlineKey: 'highRiskContextual' },
  {
    answers: { HR4: ['employment'], HR5: 'yes' },
    highRisk: true,
  },
  { asOfDate: '2026-12-12' },
);
assert.equal(scheduledAnnexIII.date, '2027-12-02');
assert.equal(scheduledAnnexIII.status, 'scheduled');
assert.equal(scheduledAnnexIII.legalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(scheduledAnnexIII.isLegallyEffective, true);
assert.equal(scheduledAnnexIII.isApplicable, false);
assert.equal(scheduledAnnexIII.operativeDeadline.date, '2027-12-02');
assert.equal(scheduledAnnexIII.operativeDeadlineDate, '2027-12-02');
assert.equal(scheduledAnnexIII.futureDeadline, null);
assert.equal(scheduledAnnexIII.activeLegalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(scheduledAnnexIII.legalLayers[AI_ACT_LEGAL_LAYER.inForce].date, '2027-12-02');

const effectiveAnnexIII = resolveAiActDeadline(
  { deadlineKey: 'highRiskContextual' },
  {
    answers: { HR4: ['employment'], HR5: 'yes' },
    highRisk: true,
  },
  {
    ...trustedOjOptions(),
    asOfDate: '2026-08-03',
    ojPublicationDate: '2026-07-31',
  },
);
assert.equal(effectiveAnnexIII.legalLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(effectiveAnnexIII.isLegallyEffective, true);
assert.equal(effectiveAnnexIII.isApplicable, false);
assert.equal(effectiveAnnexIII.operativeDeadline.date, '2027-12-02');
assert.equal(effectiveAnnexIII.legalLayers[AI_ACT_LEGAL_LAYER.currentLaw], null);

// The additional Art. 5 prohibitions carry their own date, whatever name the finding has.
for (const practices of [
  ['nciiCsamGeneration'],
  ['nciiGenerationOrManipulation'],
  ['csamGenerationOrManipulation'],
  ['nciiGenerationOrManipulation', 'csamGenerationOrManipulation'],
]) {
  const deadline = resolveAiActDeadline(
    { deadlineKey: 'prohibitedPracticesContextual' },
    { answers: { R3: ['nciiCsamGeneration'] }, prohibitedPractices: practices },
    { asOfDate: '2026-12-23' },
  );
  assert.equal(deadline.date, '2026-12-02', practices.join());
  assert.equal(deadline.status, 'inForce', practices.join());
}
assert.equal(
  resolveAiActDeadline(
    { deadlineKey: 'prohibitedPracticesContextual' },
    { prohibitedPractices: ['socialScoring', 'nciiGenerationOrManipulation'] },
    { asOfDate: '2026-12-23' },
  ).date,
  '2025-02-02',
  'a practice prohibited since 2 February 2025 next to it governs',
);

const latePublicationCannotCreateRetroactiveDeadline = resolveAiActDeadline(
  { deadlineKey: 'prohibitedNciiCsamTransition' },
  {},
  {
    ...trustedOjOptions(),
    asOfDate: '2027-01-04',
    verifiedAt: '2027-01-04',
    ojPublicationDate: '2027-01-01',
    simulation: true,
    simulationToken: AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN,
    // Isolate legal-date behaviour from the deliberately stale-source gate.
    maxAgeDays: 1000,
  },
);
assert.equal(latePublicationCannotCreateRetroactiveDeadline.entryIntoForce, '2027-01-04');
assert.equal(latePublicationCannotCreateRetroactiveDeadline.date, '2027-01-04');
assert.equal(latePublicationCannotCreateRetroactiveDeadline.applicableFrom, '2027-01-04');
assert.equal(latePublicationCannotCreateRetroactiveDeadline.labelEn, '4 January 2027');

// Historical July scenarios keep their historical review stamps. The live
// register's September renewal must not masquerade as evidence available then.
const currentGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-07-24',
  sources: julySources,
});
assert.equal(currentGate.status, 'ready');
assert.equal(currentGate.reviewRequired, false);
assert.deepEqual(
  currentGate.sources.map((source) => source.id),
  AI_ACT_LEGAL_SOURCE_REFS,
);
const operativeOjSnapshot = currentGate.sources.find(
  (source) => source.id === 'eu-ai-act-2024-1689',
);
assert.equal(operativeOjSnapshot.isPrimary, true);
assert.equal(operativeOjSnapshot.verification.status, 'verified');

const staleGate = evaluateAiActSourceReleaseGate({ asOfDate: '2026-09-21', sources: julySources });
assert.equal(staleGate.status, 'review-required');
assert.ok(staleGate.findings.some((finding) => finding.reason === 'stale-primary-source'));
assert.ok(
  staleGate.sources
    .filter((source) => source.isPrimary)
    .some((source) => source.verification.reviewRequired),
);

// Renewed review is date-bound too: no future-dated trust and no permanent
// freshness exemption. The unchanged 60-day boundary still fails closed.
// Historical scenario of 2026-09-21, evaluated on the register of that day.
const renewedRefs = ['eu-ai-act-2024-1689'];
for (const asOfDate of ['2026-09-21', '2026-11-19']) {
  assert.equal(
    evaluateAiActSourceReleaseGate({
      asOfDate,
      sourceRefs: renewedRefs,
      sources: september21Sources,
    }).status,
    'ready',
  );
}
const renewedExpired = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-11-20',
  sourceRefs: renewedRefs,
  sources: september21Sources,
});
assert(renewedExpired.findings.some((finding) => finding.reason === 'stale-primary-source'));
const renewedFuture = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-09-20',
  sourceRefs: renewedRefs,
  sources: september21Sources,
});
assert(
  renewedFuture.findings.some(
    (finding) => finding.reason === 'primary-verification-date-in-future',
  ),
);

// The same 60-day boundary applies from the review date (last ready day 5 Dec).
for (const asOfDate of ['2026-10-07', '2026-12-05']) {
  assert.equal(
    evaluateAiActSourceReleaseGate({
      asOfDate,
      sourceRefs: renewedRefs,
      sources: OCTOBER_7_SOURCES,
    }).status,
    'ready',
  );
}
assert(
  evaluateAiActSourceReleaseGate({
    asOfDate: '2026-12-06',
    sourceRefs: renewedRefs,
    sources: OCTOBER_7_SOURCES,
  }).findings.some((finding) => finding.reason === 'stale-primary-source'),
);

// Register as reviewed on 24 October (primary Regulation): last ready day 22 Dec.
for (const asOfDate of ['2026-10-24', '2026-12-22']) {
  assert.equal(
    evaluateAiActSourceReleaseGate({
      asOfDate,
      sourceRefs: renewedRefs,
      sources: NOVEMBER_3_SOURCES,
    }).status,
    'ready',
  );
}
assert(
  evaluateAiActSourceReleaseGate({
    asOfDate: '2026-12-23',
    sourceRefs: renewedRefs,
    sources: NOVEMBER_3_SOURCES,
  }).findings.some((finding) => finding.reason === 'stale-primary-source'),
);
assert(
  evaluateAiActSourceReleaseGate({
    asOfDate: '2026-10-23',
    sourceRefs: renewedRefs,
    sources: NOVEMBER_3_SOURCES,
  }).findings.some((finding) => finding.reason === 'primary-verification-date-in-future'),
);
// Live register: last ready day 9 February 2027.
for (const asOfDate of ['2026-12-12', '2027-02-09']) {
  assert.equal(
    evaluateAiActSourceReleaseGate({ asOfDate, sourceRefs: renewedRefs }).status,
    'ready',
  );
}
assert(
  evaluateAiActSourceReleaseGate({ asOfDate: '2027-02-10', sourceRefs: renewedRefs }).findings.some(
    (finding) => finding.reason === 'stale-primary-source',
  ),
);
assert(
  evaluateAiActSourceReleaseGate({ asOfDate: '2026-12-11', sourceRefs: renewedRefs }).findings.some(
    (finding) => finding.reason === 'primary-verification-date-in-future',
  ),
);

const unverifiedPrimaryGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-07-19',
  sourceRefs: ['unverified-primary'],
  sources: {
    'unverified-primary': {
      authority: 'Test authority',
      title: 'Unverified primary text',
      version: 'test',
      publicationDate: '2026-07-01',
      url: 'https://example.invalid/primary',
      sourceClass: 'primary-legal-text',
      sourceStatus: 'official-primary-source',
      bindingLevel: AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
      evidence: ['Fixture only.'],
    },
  },
});
assert.equal(unverifiedPrimaryGate.status, 'review-required');
assert.deepEqual(unverifiedPrimaryGate.findings, [
  {
    severity: 'review-required',
    reason: 'unverified-primary-source',
    sourceRef: 'unverified-primary',
  },
]);

const unverifiedNonPrimaryGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-07-19',
  sourceRefs: ['voluntary'],
  sources: {
    voluntary: {
      title: 'Voluntary fixture',
      sourceClass: 'voluntary-compliance-instrument',
      bindingLevel: AI_ACT_BINDING_LEVEL.voluntaryNonConclusive,
    },
  },
});
assert.equal(unverifiedNonPrimaryGate.status, 'ready');
assert.equal(unverifiedNonPrimaryGate.sources[0].verification.status, 'not-required');

const futureDatedVerificationGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-07-19',
  sourceRefs: ['future-primary'],
  sources: {
    'future-primary': {
      title: 'Future-dated fixture',
      sourceClass: 'primary-legal-text',
      sourceStatus: 'official-primary-source',
      verifiedAt: '2026-07-20',
    },
  },
});
assert.equal(futureDatedVerificationGate.status, 'review-required');
assert.equal(futureDatedVerificationGate.findings[0].reason, 'primary-verification-date-in-future');

const snapshot = createAiActLegalSourceSnapshot({
  asOfDate: '2026-07-24',
  sources: julySources,
  sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
});
assert.equal(snapshot.snapshotType, 'eu-ai-act-legal-source-snapshot');
assert.equal(snapshot.legalStatus.operativeLayer, AI_ACT_LEGAL_LAYER.inForce);
assert.equal(snapshot.legalStatus.adoptedPendingOj, null);
assert.equal(snapshot.legalStatus.officialJournalSourceRef, AI_ACT_OMNIBUS_OJ_SOURCE_REF);
assert.equal(snapshot.releaseGate.status, 'ready');
assert.ok(snapshot.sources.every((source) => 'verification' in source));
const definitionSnapshot = snapshot.sources.find(
  (source) => source.id === 'ec-ai-system-definition-guidelines-2025',
);
assert.equal(definitionSnapshot?.version, 'C(2025) 5053 final');
assert.equal(
  definitionSnapshot?.artifactUrl,
  'https://ec.europa.eu/newsroom/dae/redirection/document/112455',
);
assert.equal(
  definitionSnapshot?.sha256,
  'fe39f41d061184a913c32f1f92aaaa30a096858fa168c6053e22a19eef58910e',
);
const gpaiCodeSnapshot = snapshot.sources.find(
  (source) => source.id === 'ec-ai-act-gpai-code-2025',
);
assert.deepEqual(
  gpaiCodeSnapshot?.artifacts.map(({ id, sha256 }) => [id, sha256]),
  [
    ['copyright', 'cdb3c117e8e51282ab61fad8af9d5cd1acaf1773a5eadce178c3d10498ca864a'],
    ['safety-security', 'd879f9b54c6068aae57ebaead9d90ddaa46f2503312b9185367a724fa8da2f4a'],
    ['transparency', '407e3a0a66327847a4bddb811fe619c8a588892ec451d23435d06485c20a4cf8'],
  ],
);
assert.deepEqual(
  JSON.parse(JSON.stringify(snapshot)),
  snapshot,
  'snapshot must be JSON-exportable',
);

const retiredPrePublicationSourcesGate = evaluateAiActSourceReleaseGate({
  asOfDate: '2026-07-25',
  sourceRefs: ['eu-ai-act-digital-omnibus-signed-final-2026', 'ep-oeil-digital-omnibus-ai-2026'],
});
assert.equal(retiredPrePublicationSourcesGate.reviewRequired, true);
assert.deepEqual(
  retiredPrePublicationSourcesGate.findings.map((finding) => [finding.sourceRef, finding.reason]),
  [['eu-ai-act-digital-omnibus-signed-final-2026', 'retired-source-active']],
);

const publishedSnapshot = createAiActLegalSourceSnapshot({
  ...trustedOjOptions(),
  asOfDate: '2026-08-03',
  ojPublicationDate: '2026-07-31',
});
assert.equal(publishedSnapshot.legalStatus.operativeLayer, AI_ACT_LEGAL_LAYER.inForce);
const ojSnapshot = publishedSnapshot.sources.find(
  (source) => source.id === AI_ACT_OMNIBUS_OJ_SOURCE_REF,
);
assert.ok(ojSnapshot, 'the decisive OJ source must travel in the exported snapshot');
assert.equal(ojSnapshot.procedure, '2025/0359(COD)');
assert.equal(ojSnapshot.ojPublicationVerified, true);
assert.equal(ojSnapshot.verification.status, 'verified');
assert.equal(publishedSnapshot.releaseGate.reviewRequired, false);
assert.deepEqual(publishedSnapshot.releaseGate.findings, []);

const serializedSimulation = JSON.parse(
  JSON.stringify({
    asOfDate: '2026-08-03',
    ojPublicationDate: '2026-07-31',
    simulation: true,
    simulationToken: AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN,
    sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
  }),
);
const importedSimulation = resolveAiActLegalStatus(serializedSimulation);
assert.equal(importedSimulation.operativeLayer, AI_ACT_LEGAL_LAYER.currentLaw);
assert.equal(importedSimulation.simulation, false);
assert.equal(importedSimulation.reviewRequired, true);

console.log('\nEU AI Act legal status and source gate tests passed');
