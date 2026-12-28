#!/usr/bin/env node
/**
 * @file tests/test-aiact-consistency.mjs
 *
 * Gate for the EU AI Act Annex IV INTEGRITY layer (src/export/annex-consistency.js)
 * and its end-to-end wiring into the Annex IV document engine. Pure Node,
 * node:assert, no framework.
 *
 * WHAT THIS LOCKS (root cause):
 *   The Annex IV model is assembled from independent state reads, so a partial /
 *   not-finalized assessment can produce a document that contradicts itself
 *   unless the reads are reconciled. This gate proves the invariant layer DETECTS each
 *   contradiction/readiness class (C1..C9), does NOT over-fire on a coherent assessment,
 *   and that the integrity verdict and the per-section notes ALWAYS AGREE about
 *   whether a "no obligation" gap is benign or a contradiction (for both the
 *   prohibited and the class-high paths).
 *
 *   The contradiction fixture reproduces a contradiction set: highRisk
 *   with an empty class, a high-risk system with no Art. 9/14 duties, an Annex IV
 *   (provider) document for a deployer, and a production system with neither an
 *   intended purpose nor a finalized class.
 */
import assert from 'node:assert/strict';
import {
  evaluateAnnexConsistency,
  evaluateDeployerConsistency,
  exportConfirmationFinding,
  formatApplicability,
  isFinalizedNonHighRiskClass,
  ANNEX_CONSISTENCY_STATUS,
  ANNEX_INVARIANTS,
  DEPLOYER_INVARIANTS,
  ANNEX_IV_DOCUMENT_TYPE,
} from '../src/export/annex-consistency.js';
import { buildAnnexIvDocument } from '../src/export/annex-export-engine.js';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ok ${name}`);
  } catch (err) {
    failed++;
    console.error(`  FAIL ${name}\n    ${err.message}`);
  }
}

/** Sorted finding ids of an evaluation result. */
function ids(result) {
  return result.findings.map((f) => f.id).sort();
}
function has(result, id) {
  return result.findings.some((f) => f.id === id);
}
function find(result, id) {
  return result.findings.find((f) => f.id === id);
}

// ── Facts-level unit tests (input-independent invariants) ───────────────────────

const COHERENT_PROVIDER = Object.freeze({
  documentType: ANNEX_IV_DOCUMENT_TYPE,
  riskClass: 'high',
  highRisk: true,
  prohibited: false,
  entityType: 'provider',
  deploymentPhase: 'production',
  intendedPurpose: 'Assess creditworthiness of applicants',
  hasArt9: true,
  hasArt10: true,
  hasArt12: true,
  hasArt13: true,
  hasArt14: true,
  hasArt15: true,
  conformityAssessed: true,
  declarationOfConformity: true,
  evidencePoints: [2, 4],
  classificationFinalized: true,
});

test('coherent high-risk provider in production -> no findings, consistent', () => {
  const r = evaluateAnnexConsistency(COHERENT_PROVIDER);
  assert.deepEqual(r.findings, []);
  assert.equal(r.findingCount, 0);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
});

test('non-high-risk system does NOT over-fire C2 (but C7 flags Annex IV for non-high-risk)', () => {
  // A finalized minimal-risk provider with no Art. 9/14 rows is CORRECT - the
  // core-obligation gate (C2) must only apply to high-risk systems. Producing an
  // Annex IV document for it is, however, exactly the C7 case.
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    riskClass: 'minimal',
    highRisk: false,
    prohibited: false,
    entityType: 'provider',
    deploymentPhase: 'pilot',
    intendedPurpose: 'Internal helper',
    hasArt9: false,
    hasArt14: false,
    classificationFinalized: true,
  });
  assert.ok(
    !has(r, ANNEX_INVARIANTS.HIGH_RISK_OBLIGATIONS_MISSING),
    'C2 must not fire for non-high-risk',
  );
  assert.deepEqual(ids(r), [ANNEX_INVARIANTS.ANNEX_IV_NOT_HIGH_RISK]);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.ATTENTION);
});

test('C1 fires when the high-risk flag has no matching finalized class', () => {
  const r = evaluateAnnexConsistency({
    ...COHERENT_PROVIDER,
    riskClass: '',
    classificationFinalized: false,
  });
  const c1 = find(r, ANNEX_INVARIANTS.RISK_CLASS_FLAG_DIVERGENCE);
  assert.ok(c1, 'expected C1');
  assert.equal(c1.severity, 'critical');
  assert.equal(c1.observed.riskClass, null);
  assert.equal(c1.observed.highRisk, true);
});

test('C2 fires and NAMES the full mandatory core set when high-risk has no rows', () => {
  const r = evaluateAnnexConsistency({
    ...COHERENT_PROVIDER,
    hasArt9: false,
    hasArt10: false,
    hasArt12: false,
    hasArt13: false,
    hasArt14: false,
    hasArt15: false,
  });
  const c2 = find(r, ANNEX_INVARIANTS.HIGH_RISK_OBLIGATIONS_MISSING);
  assert.ok(c2, 'expected C2');
  assert.equal(c2.severity, 'critical');
  assert.deepEqual(c2.observed.missingArticles, [
    'Art. 9',
    'Art. 10',
    'Art. 12',
    'Art. 13',
    'Art. 14',
    'Art. 15',
  ]);
});

test('C2 fires when only Art. 14 is missing', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT_PROVIDER, hasArt14: false });
  const c2 = find(r, ANNEX_INVARIANTS.HIGH_RISK_OBLIGATIONS_MISSING);
  assert.ok(c2, 'expected C2');
  assert.deepEqual(c2.observed.missingArticles, ['Art. 14']);
});

test('C3 fires (critical) for an Annex IV document classified as deployer', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT_PROVIDER, entityType: 'deployer' });
  const c3 = find(r, ANNEX_INVARIANTS.ROLE_DOCTYPE_MISMATCH);
  assert.ok(c3, 'expected C3');
  assert.equal(c3.severity, 'critical');
  assert.equal(c3.observed.entityType, 'deployer');
});

test('C3 does NOT fire for provider-equivalent roles (productManufacturer, authorisedRepresentative)', () => {
  for (const role of ['provider', 'productManufacturer', 'authorisedRepresentative']) {
    const r = evaluateAnnexConsistency({ ...COHERENT_PROVIDER, entityType: role });
    assert.ok(!has(r, ANNEX_INVARIANTS.ROLE_DOCTYPE_MISMATCH), `C3 must not fire for ${role}`);
  }
});

test('C3 does NOT fire when the role is not captured (separate concern)', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT_PROVIDER, entityType: '' });
  assert.ok(!has(r, ANNEX_INVARIANTS.ROLE_DOCTYPE_MISMATCH));
});

test('C4 fires for a production system without an intended purpose (isolated, attention)', () => {
  // authorisedRepresentative is finalized and NOT in the C7 inapplicable set, so C4 stands alone.
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    riskClass: 'authorisedRepresentative',
    highRisk: false,
    entityType: 'authorisedRepresentative',
    deploymentPhase: 'production',
    intendedPurpose: '',
    hasArt9: true,
    hasArt14: true,
    classificationFinalized: true,
  });
  assert.deepEqual(ids(r), [ANNEX_INVARIANTS.PRODUCTION_PURPOSE_MISSING]);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.ATTENTION);
});

test('C5 fires for a production system without a finalized class', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    riskClass: '',
    highRisk: false,
    entityType: 'provider',
    deploymentPhase: 'production',
    intendedPurpose: 'x',
    hasArt9: true,
    hasArt14: true,
    classificationFinalized: false,
  });
  assert.ok(has(r, ANNEX_INVARIANTS.PRODUCTION_UNCLASSIFIED));
});

test('C6 fires (critical) for an Annex IV document of a prohibited practice', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    riskClass: 'prohibited',
    prohibited: true,
    highRisk: false,
    entityType: 'provider',
    deploymentPhase: 'pilot',
    intendedPurpose: 'x',
    hasArt9: false,
    hasArt14: false,
    classificationFinalized: true,
  });
  const c6 = find(r, ANNEX_INVARIANTS.PROHIBITED_DOCUMENTED);
  assert.ok(c6, 'expected C6');
  assert.equal(c6.severity, 'critical');
  // A prohibited system must NOT also trip the high-risk-obligation gate (C2).
  assert.ok(
    !has(r, ANNEX_INVARIANTS.HIGH_RISK_OBLIGATIONS_MISSING),
    'C2 must not fire for prohibited',
  );
});

test('C7 fires (high) for an Annex IV document of a finalized limited-risk system', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    riskClass: 'limited',
    highRisk: false,
    entityType: 'provider',
    deploymentPhase: 'pilot',
    intendedPurpose: 'x',
    hasArt9: false,
    hasArt14: false,
    classificationFinalized: true,
  });
  const c7 = find(r, ANNEX_INVARIANTS.ANNEX_IV_NOT_HIGH_RISK);
  assert.ok(c7, 'expected C7');
  assert.equal(c7.severity, 'high');
});

test('every finding carries a stable id, severity, regulatory reference and resolved i18n text', () => {
  const r = evaluateAnnexConsistency({
    ...COHERENT_PROVIDER,
    riskClass: '',
    entityType: 'deployer',
    intendedPurpose: '',
    hasArt9: false,
    hasArt14: false,
    classificationFinalized: false,
  });
  assert.ok(r.findings.length >= 4);
  for (const f of r.findings) {
    assert.match(f.id, /^AIAC-C\d$/);
    assert.ok(f.severity === 'critical' || f.severity === 'high');
    assert.ok(typeof f.title === 'string' && f.title.length > 0);
    assert.ok(typeof f.detail === 'string' && f.detail.length > 0);
    assert.match(f.regulatoryReference, /Art\./);
    assert.ok(!f.title.startsWith('export.annex.integrity.'), 'raw i18n key leaked into title');
    assert.ok(!f.detail.startsWith('export.annex.integrity.'), 'raw i18n key leaked into detail');
  }
});

test('defensive: junk / empty facts never throw and report consistent', () => {
  assert.equal(evaluateAnnexConsistency().status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
  assert.equal(evaluateAnnexConsistency(null).status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
  assert.equal(
    evaluateAnnexConsistency({ highRisk: 'yes', riskClass: 42 }).status,
    ANNEX_CONSISTENCY_STATUS.CONSISTENT,
  );
});

// ── End-to-end: buildAnnexIvDocument embeds integrity + section notes agree ─────

// Reproduction: highRisk=true with empty class, no Art. 9/12/13/14 rows,
// deployer role, production phase, no intended purpose, classification not final.
const F01_MODEL = {
  schemaVersion: 'eu-ai-act-xlsx/v1',
  createdAt: '2026-06-27T00:00:00.000Z',
  riskClass: '',
  riskClassLabel: 'Nicht klassifiziert',
  entityType: 'deployer',
  highRisk: true,
  prohibited: false,
  compliance: { checkedCount: 0, totalCount: 0, remainingCount: 0, pct: 0 },
  project: {
    name: 'Agentic IT Ops Assistant (Advanced)',
    deploymentPhase: 'production',
    contextModules: { aiSystem: {/* intendedPurpose intentionally absent */} },
  },
  aiact: { classificationFinalized: false },
  obligations: [],
  requirementRows: [],
};

test('E2E: contradiction fixture (deployer) -> integrity blocking with role-aware ids C1/C3/C4/C5 (C2 suppressed)', () => {
  // This fixture is a DEPLOYER. Art. 9/14 are provider duties a deployer does not bear,
  // so C2 is suppressed and the role mismatch (C3) is the headline. The artifact
  // still fails hard (blocking) - nothing is under-detected.
  const doc = buildAnnexIvDocument(F01_MODEL, {
    generatedAt: '2026-06-27T00:00:00.000Z',
    documentVersion: 'v1.6',
  });
  assert.ok(doc.integrity, 'document must carry an integrity block');
  assert.equal(doc.integrity.status, ANNEX_CONSISTENCY_STATUS.BLOCKING);
  assert.equal(doc.integrity.findingCount, 4);
  assert.deepEqual(doc.integrity.findings.map((f) => f.id).sort(), [
    'AIAC-C1',
    'AIAC-C3',
    'AIAC-C4',
    'AIAC-C5',
  ]);
});

test('E2E: contradiction fixture (deployer) -> sections 3 & 5 stay benign; the role mismatch (C3) carries it', () => {
  const doc = buildAnnexIvDocument(F01_MODEL, { generatedAt: '2026-06-27T00:00:00.000Z' });
  assert.ok(
    doc.integrity.findings.some((f) => f.id === 'AIAC-C3'),
    'role mismatch is the headline finding',
  );
  const note3 = (doc.sections.find((s) => s.point === 3).notes || []).join(' ');
  const note5 = (doc.sections.find((s) => s.point === 5).notes || []).join(' ');
  assert.ok(
    !/Contradiction|Widerspruch/.test(note3),
    'a deployer must not get a false high-risk contradiction in section 3',
  );
  assert.ok(
    !/Contradiction|Widerspruch/.test(note5),
    'a deployer must not get a false high-risk contradiction in section 5',
  );
});

test('E2E (drift lock A): class-high with highRisk flag false -> C2 AND section contradiction', () => {
  // The integrity layer and the section notes must AGREE: both treat riskClass
  // 'high' as high-risk even when the boolean flag is false.
  const model = {
    riskClass: 'high',
    highRisk: false,
    prohibited: false,
    entityType: 'provider',
    project: {
      name: 'X',
      deploymentPhase: 'pilot',
      contextModules: { aiSystem: { intendedPurpose: 'x' } },
    },
    aiact: { classificationFinalized: true },
    requirementRows: [],
    obligations: [],
  };
  const doc = buildAnnexIvDocument(model, { generatedAt: '2026-06-27T00:00:00.000Z' });
  assert.ok(
    doc.integrity.findings.some((f) => f.id === 'AIAC-C2'),
    'integrity must flag C2',
  );
  const note3 = (doc.sections.find((s) => s.point === 3).notes || []).join(' ');
  const note5 = (doc.sections.find((s) => s.point === 5).notes || []).join(' ');
  assert.match(note3, /Contradiction|Widerspruch/);
  assert.match(note5, /Contradiction|Widerspruch/);
});

test('E2E (drift lock B): prohibited-only -> integrity C6, sections stay benign (no false contradiction)', () => {
  // For a prohibited system the dominant finding is C6; it has no Art. 9/14 duties,
  // so the sections must NOT claim a high-risk contradiction. Integrity and
  // sections agree: C6 critical + benign section notes.
  const model = {
    riskClass: 'prohibited',
    highRisk: false,
    prohibited: true,
    entityType: 'provider',
    project: {
      name: 'X',
      deploymentPhase: 'pilot',
      contextModules: { aiSystem: { intendedPurpose: 'x' } },
    },
    aiact: { classificationFinalized: true },
    requirementRows: [],
    obligations: [],
  };
  const doc = buildAnnexIvDocument(model, { generatedAt: '2026-06-27T00:00:00.000Z' });
  assert.equal(doc.integrity.status, ANNEX_CONSISTENCY_STATUS.BLOCKING);
  assert.ok(
    doc.integrity.findings.some((f) => f.id === 'AIAC-C6'),
    'integrity must flag C6',
  );
  assert.ok(
    !doc.integrity.findings.some((f) => f.id === 'AIAC-C2'),
    'C2 must not fire for prohibited',
  );
  const note3 = (doc.sections.find((s) => s.point === 3).notes || []).join(' ');
  assert.ok(
    !/Contradiction|Widerspruch/.test(note3),
    'section 3 must stay benign for a prohibited (non-high-risk) system',
  );
});

test('E2E (drift lock C): non-canonical riskClass "high " -> integrity AND sections agree', () => {
  // The section predicate (isHighRiskModel) trims riskClass exactly like the
  // integrity facts do, so a whitespace-padded class cannot make the integrity
  // block say BLOCKING while the sections stay benign.
  const model = {
    riskClass: 'high ',
    highRisk: false,
    prohibited: false,
    entityType: 'provider',
    project: {
      name: 'X',
      deploymentPhase: 'pilot',
      contextModules: { aiSystem: { intendedPurpose: 'x' } },
    },
    aiact: { classificationFinalized: true },
    requirementRows: [],
    obligations: [],
  };
  const doc = buildAnnexIvDocument(model, { generatedAt: '2026-06-27T00:00:00.000Z' });
  assert.ok(
    doc.integrity.findings.some((f) => f.id === 'AIAC-C2'),
    'integrity must flag C2 for "high "',
  );
  const note3 = (doc.sections.find((s) => s.point === 3).notes || []).join(' ');
  const note5 = (doc.sections.find((s) => s.point === 5).notes || []).join(' ');
  assert.match(note3, /Contradiction|Widerspruch/);
  assert.match(note5, /Contradiction|Widerspruch/);
});

test('E2E: a coherent high-risk provider model -> integrity consistent', () => {
  const model = {
    riskClass: 'high',
    highRisk: true,
    prohibited: false,
    entityType: 'provider',
    project: {
      name: 'Credit Scoring',
      deploymentPhase: 'production',
      contextModules: { aiSystem: { intendedPurpose: 'Assess creditworthiness' } },
    },
    aiact: { classificationFinalized: true },
    requirementRows: [
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 9(1)',
        requirement: 'Risk management',
        checked: true,
      },
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 10(2)',
        requirement: 'Data governance',
        checked: true,
      },
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 12',
        requirement: 'Logging',
        checked: true,
      },
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 13',
        requirement: 'Transparency',
        checked: true,
      },
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 14',
        requirement: 'Human oversight',
        checked: true,
      },
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 15',
        requirement: 'Accuracy',
        checked: true,
      },
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 43',
        requirement: 'Conformity assessment',
        checked: true,
      },
      {
        obligationId: 'providerHighRisk',
        article: 'Art. 47',
        requirement: 'EU declaration of conformity',
        checked: true,
      },
    ].map((row) => ({ ...row, attestationStatus: 'attested' })),
    obligations: [],
    evidence: {
      'annex:2': {
        refs: [{ id: 'd1', kind: 'data-sheet', label: 'Datasheet', reference: 'grc://dms/DS-1' }],
      },
      'annex:4': {
        refs: [{ id: 'm1', kind: 'test-report', label: 'Metrics', reference: 'grc://dms/REP-1' }],
      },
    },
  };
  const doc = buildAnnexIvDocument(model, { generatedAt: '2026-06-27T00:00:00.000Z' });
  assert.equal(doc.integrity.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
  assert.equal(doc.integrity.findingCount, 0);
});

test('C9 fires for a production high-risk system with no evidence for §2/§4', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT_PROVIDER, evidencePoints: [] });
  const c9 = find(r, ANNEX_INVARIANTS.PRODUCTION_SUBSTANCE_UNEVIDENCED);
  assert.ok(c9, 'expected C9');
  assert.equal(c9.severity, 'high');
  assert.deepEqual(c9.observed.missingEvidencePoints, [2, 4]);
});

test('C9 is cleared by linking evidence to §2 and §4; partial evidence still flags the rest', () => {
  assert.ok(
    !has(
      evaluateAnnexConsistency(COHERENT_PROVIDER),
      ANNEX_INVARIANTS.PRODUCTION_SUBSTANCE_UNEVIDENCED,
    ),
    'evidence at 2+4 -> no C9',
  );
  const partial = evaluateAnnexConsistency({ ...COHERENT_PROVIDER, evidencePoints: [4] });
  assert.deepEqual(
    find(partial, ANNEX_INVARIANTS.PRODUCTION_SUBSTANCE_UNEVIDENCED).observed.missingEvidencePoints,
    [2],
  );
});

test('C9 does NOT fire outside production, nor for a deployer', () => {
  assert.ok(
    !has(
      evaluateAnnexConsistency({
        ...COHERENT_PROVIDER,
        deploymentPhase: 'pilot',
        evidencePoints: [],
      }),
      ANNEX_INVARIANTS.PRODUCTION_SUBSTANCE_UNEVIDENCED,
    ),
  );
  assert.ok(
    !has(
      evaluateAnnexConsistency({
        ...COHERENT_PROVIDER,
        entityType: 'deployer',
        evidencePoints: [],
      }),
      ANNEX_INVARIANTS.PRODUCTION_SUBSTANCE_UNEVIDENCED,
    ),
  );
});

test('C8 fires for a production high-risk system whose conformity (Art. 43/47) is not done', () => {
  const r = evaluateAnnexConsistency({
    ...COHERENT_PROVIDER,
    conformityAssessed: false,
    declarationOfConformity: false,
  });
  const c8 = find(r, ANNEX_INVARIANTS.PRODUCTION_CONFORMITY_INCOMPLETE);
  assert.ok(c8, 'expected C8');
  assert.equal(c8.severity, 'high');
  assert.deepEqual(c8.observed.missing, ['Art. 43', 'Art. 47']);
});

test('C8 does NOT fire when conformity is done, nor outside production, nor for a deployer', () => {
  assert.ok(
    !has(
      evaluateAnnexConsistency(COHERENT_PROVIDER),
      ANNEX_INVARIANTS.PRODUCTION_CONFORMITY_INCOMPLETE,
    ),
    'done -> no C8',
  );
  assert.ok(
    !has(
      evaluateAnnexConsistency({
        ...COHERENT_PROVIDER,
        deploymentPhase: 'pilot',
        conformityAssessed: false,
        declarationOfConformity: false,
      }),
      ANNEX_INVARIANTS.PRODUCTION_CONFORMITY_INCOMPLETE,
    ),
    'pilot -> no C8',
  );
  assert.ok(
    !has(
      evaluateAnnexConsistency({
        ...COHERENT_PROVIDER,
        entityType: 'deployer',
        conformityAssessed: false,
        declarationOfConformity: false,
      }),
      ANNEX_INVARIANTS.PRODUCTION_CONFORMITY_INCOMPLETE,
    ),
    'deployer -> no C8 (Art. 26, not provider conformity)',
  );
});

// ── Deployer-dossier integrity (D-series) ───────────────────────────────────────

test('coherent high-risk deployer -> no D-findings, consistent', () => {
  const r = evaluateDeployerConsistency({ riskClass: 'high', entityType: 'deployer' });
  assert.deepEqual(r.findings, []);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
});

test('D1: a finalized non-high-risk class flags the Art. 26/27 core as out of scope (high, NOT critical)', () => {
  for (const riskClass of ['limited', 'minimal', 'outOfScope', 'excluded']) {
    const r = evaluateDeployerConsistency({ riskClass, entityType: 'deployer' });
    const d1 = find(r, DEPLOYER_INVARIANTS.DOSSIER_CORE_NOT_HIGH_RISK);
    assert.ok(d1, `${riskClass} -> D1`);
    assert.equal(d1.severity, 'high');
    assert.equal(
      r.status,
      ANNEX_CONSISTENCY_STATUS.ATTENTION,
      `${riskClass} -> attention, never blocking`,
    );
  }
});

test('D1 does NOT fire for an empty class (not finalized) nor for high/prohibited', () => {
  assert.ok(
    !has(
      evaluateDeployerConsistency({ riskClass: '', entityType: 'deployer' }),
      DEPLOYER_INVARIANTS.DOSSIER_CORE_NOT_HIGH_RISK,
    ),
  );
  assert.ok(
    !has(
      evaluateDeployerConsistency({ riskClass: 'high', entityType: 'deployer' }),
      DEPLOYER_INVARIANTS.DOSSIER_CORE_NOT_HIGH_RISK,
    ),
  );
  assert.ok(
    !has(
      evaluateDeployerConsistency({ riskClass: 'prohibited', entityType: 'deployer' }),
      DEPLOYER_INVARIANTS.DOSSIER_CORE_NOT_HIGH_RISK,
    ),
  );
});

test('D2: a non-deployer role producing the deployer dossier is flagged (high)', () => {
  for (const entityType of [
    'provider',
    'productManufacturer',
    'authorisedRepresentative',
    'distributor',
    'importer',
  ]) {
    const r = evaluateDeployerConsistency({ riskClass: 'high', entityType });
    const d2 = find(r, DEPLOYER_INVARIANTS.DOSSIER_ROLE_MISMATCH);
    assert.ok(d2, `${entityType} -> D2`);
    assert.equal(d2.severity, 'high', 'D2 is high, not critical');
  }
});

test('D2 does NOT fire for a recorded deployer role or an empty role', () => {
  for (const facts of [
    { entityType: 'deployer' },
    { entityType: 'provider', entityRoles: ['provider', 'deployer'] },
    { entityType: 'distributor', entityRoles: ['distributor', 'deployer'] },
    { entityType: '' },
  ]) {
    assert.ok(
      !has(
        evaluateDeployerConsistency({ riskClass: 'high', ...facts }),
        DEPLOYER_INVARIANTS.DOSSIER_ROLE_MISMATCH,
      ),
      `${JSON.stringify(facts)} -> no D2`,
    );
  }
});

test('D3: a prohibited practice makes the deployer dossier contradictory (critical, blocking)', () => {
  const byFlag = evaluateDeployerConsistency({ prohibited: true, entityType: 'deployer' });
  const byClass = evaluateDeployerConsistency({ riskClass: 'prohibited', entityType: 'deployer' });
  for (const r of [byFlag, byClass]) {
    const d3 = find(r, DEPLOYER_INVARIANTS.DOSSIER_PROHIBITED);
    assert.ok(d3 && d3.severity === 'critical');
    assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.BLOCKING);
  }
});

test('isFinalizedNonHighRiskClass: only the finalized non-high-risk classes, trim-safe', () => {
  assert.ok(isFinalizedNonHighRiskClass('limited') && isFinalizedNonHighRiskClass(' minimal '));
  assert.ok(
    !isFinalizedNonHighRiskClass('high') &&
      !isFinalizedNonHighRiskClass('prohibited') &&
      !isFinalizedNonHighRiskClass(''),
  );
});

// ── Pre-export confirmation predicate ────────────────────────────────────────────

test('exportConfirmationFinding: fires for C3/C6/C7 and D2/D3, NOT for D1 or readiness gaps', () => {
  // C7 (annex non-high-risk) is a trigger; D1 (dossier non-high-risk) is NOT.
  assert.ok(
    exportConfirmationFinding(
      evaluateAnnexConsistency({
        documentType: ANNEX_IV_DOCUMENT_TYPE,
        riskClass: 'limited',
        entityType: 'provider',
      }),
    ),
    'C7 triggers',
  );
  assert.equal(
    exportConfirmationFinding(
      evaluateDeployerConsistency({ riskClass: 'limited', entityType: 'deployer' }),
    ),
    null,
    'D1 alone does not trigger',
  );
  // D2 / D3 trigger.
  assert.ok(
    exportConfirmationFinding(
      evaluateDeployerConsistency({ riskClass: 'high', entityType: 'provider' }),
    ),
    'D2 triggers',
  );
  assert.ok(
    exportConfirmationFinding(
      evaluateDeployerConsistency({ prohibited: true, entityType: 'deployer' }),
    ),
    'D3 triggers',
  );
  // Pure readiness gaps (production C4/C5) never trigger.
  const readinessOnly = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    riskClass: 'high',
    highRisk: true,
    entityType: 'provider',
    deploymentPhase: 'production',
  });
  assert.equal(
    exportConfirmationFinding(readinessOnly),
    null,
    'C4/C5/C8/C9-style gaps do not trigger a confirmation',
  );
});

test('exportConfirmationFinding: prefers a critical finding and tolerates junk input', () => {
  const mixed = {
    findings: [
      { id: ANNEX_INVARIANTS.ANNEX_IV_NOT_HIGH_RISK, severity: 'high' },
      { id: ANNEX_INVARIANTS.ROLE_DOCTYPE_MISMATCH, severity: 'critical' },
    ],
  };
  assert.equal(exportConfirmationFinding(mixed).severity, 'critical');
  assert.equal(exportConfirmationFinding(null), null);
  assert.equal(exportConfirmationFinding({}), null);
});

// ── Picker applicability (drives the dialog annotation) ──────────────────────────

test('formatApplicability: provider + limited -> Annex IV and dossier flagged, OSCAL neutral', () => {
  const map = formatApplicability({ riskClass: 'limited', entityType: 'provider' });
  assert.equal(map['annex-iv'].applies, false, 'C7: Annex IV not for limited');
  assert.equal(map['operator-dossier'].applies, false, 'D2: deployer dossier not for a provider');
  assert.equal(map.oscal.applies, true, 'OSCAL always applies');
});

test('formatApplicability: a high-risk DEPLOYER -> dossier applies, Annex IV flagged (C3 role)', () => {
  const map = formatApplicability({ riskClass: 'high', highRisk: true, entityType: 'deployer' });
  assert.equal(map['operator-dossier'].applies, true);
  assert.equal(map['annex-iv'].applies, false, 'a deployer should not draw up Annex IV');
});

test('formatApplicability: a high-risk PROVIDER -> Annex IV applies, dossier flagged (D2)', () => {
  const map = formatApplicability({ riskClass: 'high', highRisk: true, entityType: 'provider' });
  assert.equal(map['annex-iv'].applies, true);
  assert.equal(map['operator-dossier'].applies, false);
});

test('formatApplicability: a limited DEPLOYER -> dossier still applies (D1 is not a blocker)', () => {
  const map = formatApplicability({ riskClass: 'limited', entityType: 'deployer' });
  assert.equal(
    map['operator-dossier'].applies,
    true,
    'a limited-risk deployer may still use the dossier (Art. 4 / Art. 50)',
  );
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
