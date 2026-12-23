import assert from 'node:assert/strict';

import { getState, resetState, setState } from '../src/core/state.js';
import {
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  buildEuAiActComplianceViewState,
  readEuAiActComplianceCheckAttestations,
  toggleEuAiActComplianceRequirement,
} from '../src/core/eu-ai-act-compliance-state.js';
import { EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION } from '../src/data/eu-ai-act/compliance-controls.js';
import { OBLIGATIONS_CATALOG } from '../src/data/eu-ai-act/obligations.js';
import { applyEuAiActLocale } from '../src/data/eu-ai-act/locale-apply.js';
import {
  AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
  AI_ACT_OMNIBUS_OJ_SOURCE_REF,
} from '../src/data/eu-ai-act/legal-status.js';
import {
  resolveAiActDeadline,
  resolveAiActOperativeApplicationDate,
} from '../src/data/eu-ai-act/norm-calendar.js';
import {
  JULY_SOURCES,
  NOVEMBER_3_SOURCES,
  OCTOBER_24_SOURCES,
} from './helpers/eu-ai-act-historical-source-stamps.mjs';

// Historical scenarios use the source-review evidence available at that time,
// not later confirmations (see tests/helpers/eu-ai-act-historical-source-stamps.mjs).
const JULY_STATIC_OPTIONS = {
  asOfDate: '2026-07-24',
  sources: JULY_SOURCES,
  sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
};
const HISTORICAL_TRANSITION_SOURCES = {
  ...JULY_SOURCES,
  [AI_ACT_OMNIBUS_OJ_SOURCE_REF]: {
    ...JULY_SOURCES[AI_ACT_OMNIBUS_OJ_SOURCE_REF],
    activationMode: undefined,
  },
};
const historicalOptions = (asOfDate) => ({
  asOfDate,
  sources: HISTORICAL_TRANSITION_SOURCES,
  sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
});
const JULY_19 = historicalOptions('2026-07-19');
const JULY_23 = historicalOptions('2026-07-23');
const AUGUST_2 = historicalOptions('2026-08-02');

function resetAiAct(state = {}) {
  resetState('aiact');
  setState('aiact', state);
}

function view(state, legalStatusOptions) {
  return buildEuAiActComplianceViewState(state, { legalStatusOptions });
}

console.log('EU AI Act application layers and compliance re-attestation');

// Current law can be in force while a provision is not applicable yet. Art. 50
// therefore remains readiness-only on 23 July and becomes operative on 2 Aug.
resetAiAct({ obligations: ['transparencyNaturalPersons'] });
let julyView = view(getState('aiact'), JULY_23);
let naturalPersons = julyView.obligations[0];
assert.equal(naturalPersons.operativeTotalCount, 0);
assert.equal(naturalPersons.futureReadinessTotalCount, 8);
assert.ok(naturalPersons.items.every((item) => item.provisionApplicableFrom === '2026-08-02'));
assert.ok(naturalPersons.items.every((item) => item.completionLayer === 'future-readiness'));

const timingControl = naturalPersons.items.find((item) => item.evidenceKey === '');
assert.ok(timingControl);
toggleEuAiActComplianceRequirement({
  key: timingControl.key,
  checked: true,
  actor: 'test-reviewer',
  now: new Date('2026-07-23T12:00:00.000Z'),
  legalStatusOptions: JULY_23,
});

const storedAttestation = readEuAiActComplianceCheckAttestations()[timingControl.key];
assert.equal(
  getState('aiact').complianceAttestationSchemaVersion,
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
);
assert.equal(storedAttestation.controlId, timingControl.controlId);
assert.equal(storedAttestation.actor, 'test-reviewer');
assert.equal(storedAttestation.attestedLegalLayer, 'current-law');
assert.equal(storedAttestation.attestedCompletionLayer, 'future-readiness');
assert.equal(storedAttestation.attestedApplicableFrom, '2026-08-02');
assert.match(storedAttestation.sourceFingerprint, /^fnv1a64:[0-9a-f]{16}$/);

julyView = view(getState('aiact'), JULY_23);
assert.equal(julyView.obligations[0].futureReadinessCheckedCount, 1);
assert.equal(
  julyView.obligations[0].items.find((item) => item.key === timingControl.key).complete,
  true,
);

let augustView = view(getState('aiact'), AUGUST_2);
naturalPersons = augustView.obligations[0];
const carriedForward = naturalPersons.items.find((item) => item.key === timingControl.key);
assert.equal(naturalPersons.operativeTotalCount, 8);
assert.equal(naturalPersons.futureReadinessTotalCount, 0);
assert.equal(
  augustView.sourceReviewGate.reviewRequired,
  false,
  'the completed post-application source review must not remain globally open',
);
assert.equal(
  carriedForward.sourceReviewRequired,
  false,
  'irrelevant high-risk/Code source milestones must not block an Art. 50 statutory control',
);
assert.equal(carriedForward.checked, true, 'the historical boolean is retained for auditability');
// Between 23 July and 2 August the amending Regulation entered into force: the version of the law
// changed, so the confirmation needs renewal. The application date alone is no reason.
assert.equal(carriedForward.complete, false);
assert.equal(carriedForward.attestationStatus, 'review-required');
assert.equal(carriedForward.carriedForwardReviewRequired, true);
assert.deepEqual(carriedForward.attestationReviewReasons, ['legal-source-fingerprint-changed']);
assert.equal(augustView.attestationReviewRequiredCount, 1);
assert.equal(augustView.reattestationRequired, true);

// Checking the control again in the new layer is an explicit re-attestation.
toggleEuAiActComplianceRequirement({
  key: timingControl.key,
  checked: true,
  actor: 'test-reviewer',
  now: new Date('2026-08-02T12:00:00.000Z'),
  legalStatusOptions: AUGUST_2,
});
augustView = view(getState('aiact'), AUGUST_2);
const reattested = augustView.obligations[0].items.find((item) => item.key === timingControl.key);
assert.equal(reattested.complete, true);
assert.equal(reattested.attestationStatus, 'attested');
assert.equal(reattested.attestation.attestedCompletionLayer, 'operative-compliance');
assert.equal(augustView.reattestationRequired, false);

// Under one and the same law the application date passing keeps the confirmation valid, while a
// confirmation given for another application date needs renewal.
const staticOn = (asOfDate) => ({ ...JULY_STATIC_OPTIONS, asOfDate });
toggleEuAiActComplianceRequirement({
  key: timingControl.key,
  checked: true,
  now: new Date('2026-07-28T12:00:00.000Z'),
  legalStatusOptions: staticOn('2026-07-28'),
});
const beforeApplication = structuredClone(getState('aiact'));
assert.equal(
  beforeApplication.complianceCheckAttestations[timingControl.key].attestedCompletionLayer,
  'future-readiness',
);
const onApplication = view(beforeApplication, staticOn('2026-08-02'));
const applied = onApplication.obligations[0].items.find((item) => item.key === timingControl.key);
assert.equal(applied.completionLayer, 'operative-compliance');
assert.equal(applied.complete, true);
assert.equal(applied.attestationStatus, 'attested');
assert.equal(onApplication.reattestationRequired, false);

const otherDateState = structuredClone(beforeApplication);
otherDateState.complianceCheckAttestations[timingControl.key].attestedApplicableFrom = '2026-09-01';
resetAiAct(otherDateState);
const otherDate = view(getState('aiact'), staticOn('2026-08-02')).obligations[0].items.find(
  (item) => item.key === timingControl.key,
);
assert.equal(otherDate.complete, false);
assert.deepEqual(otherDate.attestationReviewReasons, [
  'completion-layer-changed',
  'application-date-changed',
]);

// 2 November 2026 is evaluated on the register as it stood that day,
// when the Article 50 review milestone was reached.
const NOVEMBER_2 = {
  asOfDate: '2026-11-02',
  sources: OCTOBER_24_SOURCES,
  sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
};
// A due source review is a maintenance date. It never blocks a confirmation.
toggleEuAiActComplianceRequirement({
  key: timingControl.key,
  checked: true,
  now: new Date('2026-11-02T12:00:00.000Z'),
  legalStatusOptions: NOVEMBER_2,
});
const dueArticle50 = view(getState('aiact'), NOVEMBER_2).obligations[0].items.find(
  (item) => item.key === timingControl.key,
);
assert.equal(dueArticle50.sourceReviewRequired, false);
assert.equal(dueArticle50.complete, true);
assert.deepEqual(dueArticle50.attestationReviewReasons, []);

// A bare stable boolean without metadata is never accepted as operative
// compliance. It remains visible and explicitly requires review.
resetAiAct({
  obligations: ['transparencyNaturalPersons'],
  complianceKeySchemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
  complianceChecks: { [timingControl.key]: true },
});
const bareBoolean = view(getState('aiact'), AUGUST_2).obligations[0].items.find(
  (item) => item.key === timingControl.key,
);
assert.equal(bareBoolean.checked, true);
assert.equal(bareBoolean.complete, false);
assert.deepEqual(bareBoolean.attestationReviewReasons, ['missing-attestation-metadata']);

// A later verification of an unchanged source is not a source revision and
// must not invalidate an earlier attestation whose fingerprint still matches.
// The publication/revision chronology remains an independent, deterministic
// lower bound that rejects genuinely impossible historical attestations.
resetAiAct({ obligations: ['aiLiteracy'] });
const literacyPreview = view(getState('aiact'), JULY_19);
const literacyControl = literacyPreview.obligations[0].items.find(
  (item) => item.declaredLegalLayer === 'current-law',
);
assert.ok(literacyControl);
assert.equal(literacyControl.sourceBaselineAt, '2025-11-19T00:00:00.000Z');
resetAiAct({
  obligations: ['aiLiteracy'],
  complianceKeySchemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
  complianceChecks: { [literacyControl.key]: true },
  complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  complianceCheckAttestations: {
    [literacyControl.key]: {
      controlId: literacyControl.controlId,
      attestedAt: '2026-07-19T12:00:00.000Z',
      attestedLegalLayer: literacyControl.legalLayer,
      attestedCompletionLayer: literacyControl.completionLayer,
      attestedApplicableFrom: literacyControl.provisionApplicableFrom,
      sourceFingerprint: literacyControl.sourceFingerprint,
    },
  },
});
const unchangedSourceReverification = view(getState('aiact'), JULY_23).obligations[0].items.find(
  (item) => item.key === literacyControl.key,
);
assert.equal(unchangedSourceReverification.sourceBaselineAt, '2025-11-19T00:00:00.000Z');
assert.equal(unchangedSourceReverification.complete, true);
assert.equal(unchangedSourceReverification.attestationStatus, 'attested');

resetAiAct({
  obligations: ['aiLiteracy'],
  complianceKeySchemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
  complianceChecks: { [literacyControl.key]: true },
  complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  complianceCheckAttestations: {
    [literacyControl.key]: {
      controlId: literacyControl.controlId,
      attestedAt: '2020-01-01T00:00:00.000Z',
      attestedLegalLayer: literacyControl.legalLayer,
      attestedCompletionLayer: literacyControl.completionLayer,
      attestedApplicableFrom: literacyControl.provisionApplicableFrom,
      sourceFingerprint: literacyControl.sourceFingerprint,
    },
  },
});
const impossibleHistoricalAttestation = view(getState('aiact'), JULY_19).obligations[0].items.find(
  (item) => item.key === literacyControl.key,
);
assert.equal(impossibleHistoricalAttestation.checked, true);
assert.equal(impossibleHistoricalAttestation.complete, false);
assert.equal(impossibleHistoricalAttestation.attestationStatus, 'review-required');
assert.ok(
  impossibleHistoricalAttestation.attestationReviewReasons.includes(
    'attestation-predates-legal-source-baseline',
  ),
);

// A byte-level source revision changes the per-control fingerprint and forces
// re-attestation even when all display metadata and legal dates are unchanged.
resetAiAct({ obligations: ['prohibited'] });
const prohibitedPreview = view(getState('aiact'), JULY_23);
const hashBoundControl = prohibitedPreview.obligations[0].items[0];
assert.ok(
  hashBoundControl.relevantSourceRefs.includes('ec-ai-act-prohibited-practices-guidelines-2025'),
);
toggleEuAiActComplianceRequirement({
  key: hashBoundControl.key,
  checked: true,
  actor: 'hash-reviewer',
  now: new Date('2026-07-23T12:00:00.000Z'),
  legalStatusOptions: JULY_23,
});
assert.equal(view(getState('aiact'), JULY_23).obligations[0].items[0].complete, true);
const mutatedHashSources = {
  ...JULY_SOURCES,
  'ec-ai-act-prohibited-practices-guidelines-2025': {
    // Isolate the hash change: every other field keeps its July evidence.
    ...JULY_SOURCES['ec-ai-act-prohibited-practices-guidelines-2025'],
    sha256: '0'.repeat(64),
  },
};
const hashChangedControl = view(getState('aiact'), {
  asOfDate: '2026-07-23',
  sources: mutatedHashSources,
  sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
}).obligations[0].items[0];
assert.equal(hashChangedControl.checked, true);
assert.equal(hashChangedControl.complete, false);
assert.ok(hashChangedControl.attestationReviewReasons.includes('legal-source-fingerprint-changed'));

// The checklist must not stay frozen on a stored assessment date. Supplying a
// current clock recomputes the Brussels legal date while preserving assessmentAsOf.
const reopened = buildEuAiActComplianceViewState(
  {
    obligations: ['transparencyNaturalPersons'],
    assessmentAsOf: '2026-07-19',
    productLawContext: { asOfDate: '2026-07-19' },
  },
  { legalStatusOptions: { now: new Date('2026-08-02T10:00:00.000Z') } },
);
assert.equal(reopened.assessmentAsOf, '2026-07-19');
assert.equal(reopened.currentLegalAsOf, '2026-08-02');
assert.equal(reopened.obligations[0].operativeTotalCount, 8);

// Historical simulation preserves the pre-publication baseline, while the
// static published product applies the binding 2027 Annex III schedule.
const annexIIIContext = {
  answers: { HR4: ['employment'], HR5: 'yes' },
  highRisk: true,
  highRiskBasis: ['Annex III (significant risk confirmed)'],
};
const annexIIIDeadline = resolveAiActDeadline(
  OBLIGATIONS_CATALOG.providerHighRisk,
  annexIIIContext,
  JULY_19,
);
assert.equal(annexIIIDeadline.date, '2027-12-02');
assert.equal(annexIIIDeadline.operativeDeadlineDate, '2026-08-02');
assert.equal(resolveAiActOperativeApplicationDate(annexIIIDeadline), '2026-08-02');
const annexIIIView = view({ ...annexIIIContext, obligations: ['providerHighRisk'] }, AUGUST_2);
assert.equal(annexIIIView.obligations[0].operativeTotalCount, 0);
assert.ok(annexIIIView.obligations[0].futureReadinessTotalCount > 0);

// Historical simulation retains the pre-amendment mixed baselines. Once
// Regulation (EU) 2026/1744 is in force, the same mixed assessment must move to
// the current 2027/2028 dates while remaining flagged for case-specific review.
const mixedContext = {
  answers: { HR2: ['lifts'], HR3: 'yes', HR4: ['employment'], HR5: 'yes' },
  highRisk: true,
  highRiskBasis: [
    'Annex I, Section A (third-party conformity assessment required)',
    'Annex III (significant risk confirmed)',
  ],
};
const mixedDeadline = resolveAiActDeadline(
  OBLIGATIONS_CATALOG.providerHighRisk,
  mixedContext,
  JULY_19,
);
assert.equal(mixedDeadline.status, 'requiresLegalReview');
assert.equal(resolveAiActOperativeApplicationDate(mixedDeadline), '2026-08-02');
const currentMixedDeadline = resolveAiActDeadline(
  OBLIGATIONS_CATALOG.providerHighRisk,
  mixedContext,
  AUGUST_2,
);
assert.equal(currentMixedDeadline.status, 'requiresLegalReview');
assert.deepEqual(
  currentMixedDeadline.dualStatutoryBaselines.map((baseline) => baseline.date),
  ['2027-12-02', '2028-08-02'],
);
assert.equal(resolveAiActOperativeApplicationDate(currentMixedDeadline), '2027-12-02');
const mixedView = view({ ...mixedContext, obligations: ['providerHighRisk'] }, AUGUST_2);
assert.equal(mixedView.obligations[0].operativeTotalCount, 0);
assert.ok(mixedView.obligations[0].futureReadinessTotalCount > 0);
assert.ok(mixedView.obligations[0].items.every((item) => item.applicationReviewRequired === true));

const unresolvedView = view(
  {
    highRisk: true,
    highRiskBasis: ['High-risk AI system'],
    obligations: ['providerHighRisk'],
  },
  AUGUST_2,
);
assert.equal(unresolvedView.obligations[0].deadlineInfo.status, 'classificationRequired');
assert.equal(unresolvedView.obligations[0].deadlineInfo.statutoryBaseline, null);
assert.equal(unresolvedView.obligations[0].operativeTotalCount, 0);
assert.ok(
  unresolvedView.obligations[0].items.every(
    (item) => item.applicationBaselineReviewRequired === true,
  ),
);

// The published product uses a static in-force layer: the amended control is
// operative immediately in the release model and unknown controls are review orphans.
resetAiAct({ obligations: ['aiLiteracy'] });
let amendedView = view(getState('aiact'), JULY_STATIC_OPTIONS);
let amendedLiteracy = amendedView.obligations[0].items.find(
  (item) => item.declaredLegalLayer === 'in-force',
);
assert.ok(amendedLiteracy);
assert.equal(amendedView.obligations[0].supersededTotalCount, 5);
assert.equal(
  amendedView.obligations[0].items.some((item) => item.legalLayer === 'adopted-future'),
  false,
);
toggleEuAiActComplianceRequirement({
  key: amendedLiteracy.key,
  checked: true,
  now: new Date('2026-07-24T12:00:00.000Z'),
  legalStatusOptions: JULY_STATIC_OPTIONS,
});
amendedView = view(getState('aiact'), JULY_STATIC_OPTIONS);
amendedLiteracy = amendedView.obligations[0].items.find(
  (item) => item.declaredLegalLayer === 'in-force',
);
assert.equal(amendedLiteracy.legalLayer, 'in-force');
assert.equal(amendedLiteracy.completionLayer, 'operative-compliance');
assert.equal(amendedLiteracy.complete, true);
assert.equal(amendedLiteracy.attestation.attestedLegalLayer, 'in-force');

// Display localization must not alter the legal-source set or its attestation
// fingerprint. Otherwise switching the UI language creates false re-attestation
// requirements without any legal or source change.
const localeInvariantState = {
  obligations: ['aiLiteracy', 'transparencyNaturalPersons', 'transparencySyntheticContent'],
};
function localeFingerprintRows(locale) {
  applyEuAiActLocale(locale);
  return view(localeInvariantState, JULY_STATIC_OPTIONS).obligations.flatMap((obligation) =>
    obligation.items.map((item) => ({
      controlId: item.controlId,
      text: item.text,
      sourceFingerprint: item.sourceFingerprint,
      relevantSourceRefs: item.relevantSourceRefs,
    })),
  );
}
const englishLocaleRows = localeFingerprintRows('en');
const germanLocaleRows = localeFingerprintRows('de');
assert.ok(
  englishLocaleRows.some((item, index) => item.text !== germanLocaleRows[index].text),
  'fixture must exercise localized requirement prose',
);
assert.deepEqual(
  germanLocaleRows.map(({ controlId, sourceFingerprint, relevantSourceRefs }) => ({
    controlId,
    sourceFingerprint,
    relevantSourceRefs,
  })),
  englishLocaleRows.map(({ controlId, sourceFingerprint, relevantSourceRefs }) => ({
    controlId,
    sourceFingerprint,
    relevantSourceRefs,
  })),
  'UI language changes must leave legal source routing and fingerprints invariant',
);
applyEuAiActLocale('en');

// Wording of the prohibition re-review control (stable
// ID a842c92c61bbe188): it targets the additional Art. 5 prohibitions from
// 2 December 2026. An attestation given before Official Journal publication
// (24 July 2026) could not have reviewed the final prohibitions and must be
// re-attested; one given afterwards stays valid. This relies on the existing
// source-baseline rule, not on a control-specific exception.
const PROHIBITION_REVIEW_CONTROL = 'nciiCsamFutureProhibitionReview.control.a842c92c61bbe188';
// Evaluated before the prohibition applies (2 December 2026), on the register as it stood at that time.
const LIVE_REVIEW = {
  asOfDate: '2026-11-03',
  sources: NOVEMBER_3_SOURCES,
  sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
};
for (const [attestedAt, expectedStatus] of [
  ['2026-07-20T12:00:00.000Z', 'review-required'],
  ['2026-07-25T12:00:00.000Z', 'attested'],
]) {
  resetAiAct({ obligations: ['nciiCsamFutureProhibitionReview'] });
  const control = view(getState('aiact'), LIVE_REVIEW).obligations[0].items.find(
    (item) => item.controlId === PROHIBITION_REVIEW_CONTROL,
  );
  assert.ok(control, 'prohibition re-review control must keep its stable ID');
  assert.match(control.article, /Art\. 5\(1\)\(ba\).*Art\. 113 third para\. \(a\)/);
  toggleEuAiActComplianceRequirement({
    key: control.key,
    checked: true,
    now: new Date(attestedAt),
    legalStatusOptions: { asOfDate: attestedAt.slice(0, 10) },
  });
  const reviewed = view(getState('aiact'), LIVE_REVIEW).obligations[0].items.find(
    (item) => item.controlId === PROHIBITION_REVIEW_CONTROL,
  );
  assert.equal(reviewed.attestationStatus, expectedStatus, `attestation of ${attestedAt}`);
  assert.equal(
    reviewed.attestationReviewReasons.includes('attestation-predates-legal-source-baseline'),
    expectedStatus === 'review-required',
  );
}

console.log('  ✓ applicability, baseline fallback and static in-force attestation are fail-closed');
console.log('  ✓ legal-source fingerprints are invariant across DE/EN display localization');
console.log('  ✓ pre-publication prohibition re-review attestations require re-attestation');
