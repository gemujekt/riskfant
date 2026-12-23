#!/usr/bin/env node
/**
 * The age of a legal source must never influence an assessment: confirmations, progress, deadlines,
 * legal status and export provenance stay the same on every later day. A confirmation lapses only
 * when the version or the content of its requirement changes.
 *
 * Usage: node tests/test-legal-source-age-neutral.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { getState, resetState, setState } from '../src/core/state.js';
import {
  EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
  buildEuAiActComplianceSourceFingerprint,
  buildEuAiActComplianceViewState,
  toggleEuAiActComplianceRequirement,
} from '../src/core/eu-ai-act-compliance-state.js';
import { CONTENT_SOURCES } from '../src/data/content-sources.js';
import { buildEuAiActControlManifestKey } from '../src/data/eu-ai-act/compliance-controls.js';
import { EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION } from '../src/data/eu-ai-act/compliance-controls.js';
import {
  AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
  createAiActLegalSourceSnapshot,
} from '../src/data/eu-ai-act/legal-status.js';
import { resolveAiActDeadline } from '../src/data/eu-ai-act/norm-calendar.js';
import { buildEuAiActExportProvenance } from '../src/export/eu-ai-act-provenance.js';
import { resolveGdprLegalStatus } from '../src/data/dsgvo/legal-status.js';
import { buildGdprEdpbContentPack } from '../src/core/content-assurance/dsgvo-edpb-pack.js';
import { packApprovalFingerprint } from '../src/core/content-assurance/approval.js';
import {
  readModernEuAiActRuntimeState,
  restartModernAiActRuntime,
  restoreModernAiActRuntime,
  selectModernAiActOption,
  nextModernAiActQuestion,
} from '../src/core/eu-ai-act-runtime.js';
import { dsfaMethodModel } from '../src/steps/dsfa-presentation.js';

const FIRST_DAY = '2026-12-23';
const DAYS = [FIRST_DAY, '2026-12-26', '2027-02-10', '2027-03-22', '2028-01-26', '2035-01-01'];
const SCHEDULE_FIELDS = /"(?:reviewBy|maxAgeDays|ageDays|staleSourceRefs|stale)"/;

const CASES = {
  'high-risk provider (Annex III)': {
    answers: { HR4: ['employment'], HR5: 'yes' },
    highRisk: true,
    highRiskBasis: ['Annex III (significant risk confirmed)'],
    obligations: ['aiLiteracy', 'providerHighRisk'],
  },
  'general-purpose AI model with systemic risk': {
    obligations: ['aiLiteracy', 'gpaiProvider', 'gpaiSystemicRisk'],
  },
  'limited risk': {
    obligations: ['aiLiteracy', 'transparencyNaturalPersons', 'transparencySyntheticContent'],
  },
  'prohibitions from 2 December 2026': { obligations: ['nciiCsamFutureProhibitionReview'] },
};

/** Runs fn with the clock of the process set to a day. */
function onDay(day, fn) {
  const RealDate = globalThis.Date;
  const shift = RealDate.parse(`${day}T10:00:00Z`) - RealDate.now();
  globalThis.Date = class extends RealDate {
    constructor(...args) {
      if (args.length) super(...args);
      else super(RealDate.now() + shift);
    }
    static now() {
      return RealDate.now() + shift;
    }
  };
  try {
    return fn();
  } finally {
    globalThis.Date = RealDate;
  }
}

const at = (day) => ({ legalStatusOptions: { asOfDate: day } });
const rows = (view) => view.obligations.flatMap((o) => o.items);

function confirmAll(state, day) {
  resetState('aiact');
  setState('aiact', state);
  for (const item of rows(buildEuAiActComplianceViewState(getState('aiact'), at(day)))) {
    toggleEuAiActComplianceRequirement({
      key: item.key,
      obligationId: item.obligationId,
      checked: true,
      now: new Date(`${day}T10:00:00.000Z`),
      legalStatusOptions: { asOfDate: day },
    });
  }
}

for (const [name, state] of Object.entries(CASES)) {
  test(`${name}: requirements can be confirmed on every day`, () => {
    for (const day of DAYS) {
      confirmAll(state, day);
      const view = buildEuAiActComplianceViewState(getState('aiact'), at(day));
      assert.ok(rows(view).length > 0);
      for (const item of rows(view)) {
        assert.equal(item.attestationStatus, 'attested', `${day} ${item.controlId}`);
      }
      assert.equal(view.sourceReviewRequiredCount, 0, day);
      assert.equal(view.sourceReviewGate.reviewRequired, false, day);
      assert.equal(view.reattestationRequired, false, day);
    }
  });

  test(`${name}: confirmations and progress survive the passing of time`, () => {
    confirmAll(state, FIRST_DAY);
    const stored = getState('aiact');
    const first = buildEuAiActComplianceViewState(stored, at(FIRST_DAY));
    for (const day of DAYS) {
      const view = buildEuAiActComplianceViewState(stored, at(day));
      assert.deepEqual(
        rows(view).map((i) => [i.controlId, i.complete, i.attestationReviewReasons]),
        rows(first).map((i) => [i.controlId, i.complete, []]),
        day,
      );
      assert.equal(view.reattestationRequired, false, day);
    }
  });
}

test('deadlines never turn into an open legal review with time', () => {
  const high = CASES['high-risk provider (Annex III)'];
  for (const [obligation, context] of [
    [{ deadlineKey: 'highRiskContextual' }, high],
    [{ deadlineKey: 'transparencyMarkingContextual' }, {}],
    [{ deadlineKey: 'omnibusEntryIntoForce' }, {}],
    [{ deadlineKey: 'gpaiObligations' }, {}],
  ]) {
    for (const day of DAYS) {
      const deadline = resolveAiActDeadline(obligation, context, { asOfDate: day });
      assert.equal(deadline.status, deadline.date <= day ? 'inForce' : 'scheduled', day);
      assert.equal(deadline.legalStatus.reviewRequired, false, day);
      assert.equal(deadline.review, null, day);
    }
  }
});

test('legal source snapshot and export provenance carry no review schedule and no finding', () => {
  const reference = buildEuAiActExportProvenance({ legalAsOf: FIRST_DAY });
  for (const day of DAYS) {
    const snapshot = createAiActLegalSourceSnapshot({ asOfDate: day });
    assert.equal(snapshot.releaseGate.status, 'ready', day);
    assert.deepEqual(snapshot.releaseGate.findings, [], day);
    assert.ok(snapshot.sources.every((s) => s.verification.reviewRequired === false));
    const provenance = buildEuAiActExportProvenance({ legalAsOf: day });
    assert.equal(provenance.legalStatus.reviewRequired, false, day);
    assert.equal(provenance.approvalStatus, reference.approvalStatus, day);
    assert.doesNotMatch(JSON.stringify(provenance), SCHEDULE_FIELDS, day);
  }
});

test('a stored classification is reopened without a review when only time or a source check passed', () => {
  restartModernAiActRuntime();
  selectModernAiActOption('yes');
  nextModernAiActQuestion();
  const stored = JSON.parse(JSON.stringify(readModernEuAiActRuntimeState({ includeEmpty: true })));
  const reviewed = (change, options) => {
    const copy = structuredClone(stored);
    Object.assign(copy.legalStatusVerification, change);
    copy.assessmentAsOf = copy.legalStatusVerification.asOfDate;
    return onDay('2026-12-20', () => restoreModernAiActRuntime(copy, options))
      .importedClassificationReview.reviewRequired;
  };
  // Assessed before a date of the norm calendar passed; sources checked on another day.
  assert.equal(reviewed({ asOfDate: '2026-11-15' }), false);
  assert.equal(reviewed({ asOfDate: '2026-12-13', verifiedAt: '2026-01-01' }), false);
  assert.equal(
    reviewed({ asOfDate: '2026-12-13', verifiedAt: '2026-01-01' }, { imported: true }),
    false,
  );
  // An import from before an application date, or one made under another law, is reviewed.
  assert.equal(reviewed({ asOfDate: '2026-11-15' }, { imported: true }), true);
  assert.equal(reviewed({ ojPublicationDate: '2026-01-01' }), true);
});

test('GDPR legal status and content pack do not depend on the day', () => {
  const runs = DAYS.map((day) =>
    onDay(day, () => ({
      fingerprint: packApprovalFingerprint(buildGdprEdpbContentPack()),
      line: dsfaMethodModel((_key, fallback) => fallback).legalStatus,
    })),
  );
  for (const run of runs) assert.deepEqual(run, runs[0]);
  for (const day of DAYS)
    assert.doesNotMatch(JSON.stringify(resolveGdprLegalStatus(day)), SCHEDULE_FIELDS);
});

test('a new version or publication of a source asks for a new confirmation', () => {
  confirmAll(CASES['limited risk'], FIRST_DAY);
  const stored = getState('aiact');
  const ref = 'ec-ai-act-art50-guidelines-2026';
  for (const change of [
    { version: 'C(2027) 1 final' },
    { publicationDate: '2027-03-01' },
    { sha256: '0'.repeat(64) },
  ]) {
    const view = buildEuAiActComplianceViewState(stored, {
      legalStatusOptions: {
        asOfDate: '2027-03-22',
        sources: { ...CONTENT_SOURCES, [ref]: { ...CONTENT_SOURCES[ref], ...change } },
        sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
      },
    });
    const affected = rows(view).filter((i) => i.relevantSourceRefs.includes(ref));
    assert.ok(affected.length > 0);
    for (const item of affected) {
      assert.equal(item.checked, true);
      assert.equal(item.complete, false);
      assert.ok(item.attestationReviewReasons.includes('legal-source-fingerprint-changed'));
    }
  }
});

test('a changed requirement text gets a new identity, so no confirmation carries over', () => {
  const base = { obligationId: 'x', article: 'Art. 4', text: 'Take measures.' };
  assert.notEqual(
    buildEuAiActControlManifestKey(base),
    buildEuAiActControlManifestKey({ ...base, text: 'Take other measures.' }),
  );
});

test('a changed review date or a later verification does not touch confirmations', () => {
  confirmAll(CASES['limited risk'], FIRST_DAY);
  const sources = Object.fromEntries(
    Object.entries(CONTENT_SOURCES).map(([id, source]) => [
      id,
      source.reviewBy
        ? { ...source, reviewBy: '2029-01-01', verifiedAt: '2027-03-20', maxAgeDays: 5 }
        : source,
    ]),
  );
  const view = buildEuAiActComplianceViewState(getState('aiact'), {
    legalStatusOptions: {
      asOfDate: '2027-03-22',
      sources,
      sourceRegistryToken: AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN,
    },
  });
  assert.equal(view.reattestationRequired, false);
});

test('confirmations stored with the earlier fingerprint format stay valid', () => {
  resetState('aiact');
  const state = { obligations: ['aiLiteracy'] };
  const [item] = rows(buildEuAiActComplianceViewState(state, at(FIRST_DAY)));
  const earlier = buildEuAiActComplianceSourceFingerprint(
    createAiActLegalSourceSnapshot({ asOfDate: FIRST_DAY }),
    item.relevantSourceRefs,
    { withStoredReviewDates: true },
  );
  // Written by a build that still included the review dates.
  assert.equal(earlier, 'fnv1a64:210dc14934746302');
  assert.notEqual(earlier, item.sourceFingerprint);
  setState('aiact', {
    ...state,
    complianceKeySchemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
    complianceChecks: { [item.key]: true },
    complianceAttestationSchemaVersion: EU_AI_ACT_COMPLIANCE_ATTESTATION_SCHEMA_VERSION,
    complianceCheckAttestations: {
      [item.key]: {
        controlId: item.controlId,
        attestedAt: '2026-12-20T10:00:00.000Z',
        attestedLegalLayer: item.legalLayer,
        attestedCompletionLayer: item.completionLayer,
        attestedApplicableFrom: item.provisionApplicableFrom,
        sourceFingerprint: earlier,
      },
    },
  });
  const view = buildEuAiActComplianceViewState(getState('aiact'), at('2027-02-10'));
  assert.equal(rows(view).find((i) => i.key === item.key).attestationStatus, 'attested');
});
