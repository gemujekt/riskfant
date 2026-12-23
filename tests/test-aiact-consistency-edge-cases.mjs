#!/usr/bin/env node
/**
 * @file tests/test-aiact-consistency-edge-cases.mjs
 *
 * COMPREHENSIVE edge-case gate for the EU AI Act Annex IV integrity layer
 * (src/export/annex-consistency.js) and its engine wiring (buildAnnexIvDocument,
 * isHighRiskModel, buildSection3/5). Pure Node, node:assert, no framework.
 *
 * Companion to test-aiact-consistency.mjs (the core/happy-path gate). This file
 * is the adversarial sweep: the full input space of `facts`, the complete
 * role x risk matrix, defensive/garbage inputs, normalization boundaries,
 * determinism, and degenerate engine models. Each group states the property it
 * pins and why.
 */
import assert from 'node:assert/strict';
import {
  evaluateAnnexConsistency,
  ANNEX_CONSISTENCY_STATUS,
  ANNEX_INVARIANTS as I,
  ANNEX_IV_DOCUMENT_TYPE,
} from '../src/export/annex-consistency.js';
import { buildAnnexIvDocument } from '../src/export/annex-export-engine.js';

let passed = 0;
let failed = 0;
function test(name, fn) {
  try { fn(); passed++; console.log(`  ok ${name}`); }
  catch (err) { failed++; console.error(`  FAIL ${name}\n    ${err.message}`); }
}
const ids = (r) => r.findings.map(f => f.id).sort();
const has = (r, id) => r.findings.some(f => f.id === id);
const META = { generatedAt: '2026-06-27T00:00:00.000Z', documentVersion: 'v1' };
const sectionNote = (doc, point) => (doc.sections.find(s => s.point === point).notes || []).join(' ');
const CONTRADICTION = /Contradiction|Widerspruch/;

// A high-risk provider whose Annex IV is internally coherent (the happy path).
const COHERENT = Object.freeze({
  documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'high', highRisk: true, prohibited: false,
  entityType: 'provider', deploymentPhase: 'production', intendedPurpose: 'Assess applicants',
  hasArt9: true, hasArt10: true, hasArt12: true, hasArt13: true, hasArt14: true, hasArt15: true,
  conformityAssessed: true, declarationOfConformity: true,
  evidencePoints: [2, 4],
  classificationFinalized: true,
});

// ── Group 1 · Happy path ────────────────────────────────────────────────────────
test('G1 happy: coherent high-risk provider -> consistent, 0 findings', () => {
  const r = evaluateAnnexConsistency(COHERENT);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
  assert.equal(r.findingCount, 0);
});
test('G1 happy: coherent high-risk with role not captured -> consistent (Annex IV assumes provider context)', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT, entityType: '' });
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
});

// ── Group 2 · Defensive / type robustness (must never throw) ─────────────────────
test('G2 defensive: junk top-level inputs degrade to consistent, never throw', () => {
  for (const junk of [undefined, null, 0, 1, 'x', [], NaN, true]) {
    assert.equal(evaluateAnnexConsistency(junk).status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
  }
});
test('G2 defensive: wrong field types coerce to the "absent" reading (no over/under-fire, no throw)', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    highRisk: 'true',         // string, not === true -> false
    prohibited: 1,            // number -> false
    riskClass: 42,            // -> ''
    entityType: {},           // -> ''
    deploymentPhase: ['production'], // -> ''
    intendedPurpose: 123,     // -> ''
    hasArt9: 1, hasArt14: 'y', // truthy non-true -> false
    classificationFinalized: 'yes',
    extraUnknownField: 'ignored',
  });
  // Nothing is a real boolean true and riskClass coerces to '', so no high-risk,
  // no production, no role -> no findings.
  assert.deepEqual(r.findings, []);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
});
test('G2 defensive: a genuine highRisk flag with empty class still fires C1 (sanity that defense is not over-broad)', () => {
  const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, highRisk: true, riskClass: '', entityType: 'provider' });
  assert.ok(has(r, I.RISK_CLASS_FLAG_DIVERGENCE));
});

// ── Group 3 · riskClass normalization boundaries ────────────────────────────────
test('G3 norm: whitespace-padded "high" variants are treated as high-risk', () => {
  for (const v of ['high ', ' high', ' high ', '\thigh\n']) {
    const r = evaluateAnnexConsistency({ ...COHERENT, riskClass: v, hasArt9: false, hasArt14: false });
    assert.ok(has(r, I.HIGH_RISK_OBLIGATIONS_MISSING), `"${JSON.stringify(v)}" should read as high-risk`);
  }
});
test('G3 norm: out-of-contract casing ("High") is handled WITHOUT a layer drift (integrity and sections agree)', () => {
  // riskClass is canonical-lowercase in the real pipeline; a direct caller passing
  // 'High' is garbage-in. The guarantee is only that the two layers stay consistent
  // with each other (no contradiction-in-artifact), not that they recognize it.
  const model = {
    riskClass: 'High', highRisk: false, entityType: 'provider', requirementRows: [],
    project: { deploymentPhase: 'pilot', contextModules: { aiSystem: { intendedPurpose: 'x' } } },
    aiact: { classificationFinalized: true },
  };
  const doc = buildAnnexIvDocument(model, META);
  assert.equal(doc.integrity.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT, 'integrity treats non-canonical class as non-high');
  assert.ok(!CONTRADICTION.test(sectionNote(doc, 5)), 'sections agree: no false contradiction');
});

// ── Group 4 · Role x high-risk matrix (the C2/C3 role-awareness) ───────────
const ROLE_MATRIX = [
  ['', [I.HIGH_RISK_OBLIGATIONS_MISSING]],                 // unknown -> provider context
  ['provider', [I.HIGH_RISK_OBLIGATIONS_MISSING]],
  ['productManufacturer', [I.HIGH_RISK_OBLIGATIONS_MISSING]], // Art. 25(3) provider-equivalent
  ['authorisedRepresentative', [I.HIGH_RISK_OBLIGATIONS_MISSING]], // Art. 22
  ['deployer', [I.ROLE_DOCTYPE_MISMATCH]],                 // Art. 26, NOT Art. 9/14 -> C3 only
  ['distributor', [I.ROLE_DOCTYPE_MISMATCH]],
  ['importer', [I.ROLE_DOCTYPE_MISMATCH]],
];
for (const [role, expected] of ROLE_MATRIX) {
  test(`G4 role-matrix: high-risk + no Art.9/14 + role "${role || '(unset)'}" -> ${expected.join(',')}`, () => {
    const r = evaluateAnnexConsistency({
      documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'high', highRisk: true, entityType: role,
      deploymentPhase: 'pilot', intendedPurpose: 'x', hasArt9: false, hasArt14: false,
      classificationFinalized: true,
    });
    assert.deepEqual(ids(r), expected.slice().sort());
  });
}

// ── Group 5 · Realistic high-risk DEPLOYER with its Art. 26 obligations present ──
test('G5 deployer-reality: high-risk deployer with Art. 26 rows -> C3 only, NO false C2, sections benign', () => {
  const model = {
    riskClass: 'high', highRisk: true, prohibited: false, entityType: 'deployer',
    project: { name: 'Ops Assistant', deploymentPhase: 'production', contextModules: { aiSystem: { intendedPurpose: 'Operate the system' } } },
    aiact: { classificationFinalized: true },
    requirementRows: [
      { obligationId: 'deployerHighRisk', article: 'Art. 26(1)', requirement: 'Use per instructions', checked: true },
      { obligationId: 'deployerHighRisk', article: 'Art. 26(5)', requirement: 'Monitor operation', checked: false },
    ],
    obligations: [],
  };
  const doc = buildAnnexIvDocument(model, META);
  assert.deepEqual(doc.integrity.findings.map(f => f.id).sort(), ['AIAC-C3']);
  assert.equal(doc.integrity.status, ANNEX_CONSISTENCY_STATUS.BLOCKING);
  assert.ok(!CONTRADICTION.test(sectionNote(doc, 3)), 'deployer: section 3 benign');
  assert.ok(!CONTRADICTION.test(sectionNote(doc, 5)), 'deployer: section 5 benign');
});
test('G5 unknown-role-reality: high-risk + unset role + no rows -> C2 + section contradiction (provider context)', () => {
  const model = {
    riskClass: 'high', highRisk: true, entityType: '', requirementRows: [],
    project: { deploymentPhase: 'pilot', contextModules: { aiSystem: { intendedPurpose: 'x' } } },
    aiact: { classificationFinalized: true },
  };
  const doc = buildAnnexIvDocument(model, META);
  assert.ok(doc.integrity.findings.some(f => f.id === 'AIAC-C2'));
  assert.ok(!doc.integrity.findings.some(f => f.id === 'AIAC-C3'), 'no role mismatch when role is unset');
  assert.match(sectionNote(doc, 5), CONTRADICTION);
});

// ── Group 6 · C2 co-bundling boundary (documented design limit) ─────────────────
test('G6 cobundle: provider high-risk with Art.9&14 present but 10/13/15 absent -> C2 does NOT fire (catalog co-bundles)', () => {
  const r = evaluateAnnexConsistency({
    ...COHERENT, hasArt9: true, hasArt14: true, hasArt10: false, hasArt13: false, hasArt15: false,
  });
  assert.ok(!has(r, I.HIGH_RISK_OBLIGATIONS_MISSING));
});
test('G6 cobundle: missing-article report lists the full actually-missing core set', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT, hasArt9: false, hasArt10: false, hasArt12: true, hasArt13: false, hasArt14: false, hasArt15: true });
  const c2 = r.findings.find(f => f.id === I.HIGH_RISK_OBLIGATIONS_MISSING);
  assert.deepEqual(c2.observed.missingArticles, ['Art. 9', 'Art. 10', 'Art. 13', 'Art. 14']);
});

// ── Group 7 · prohibited combinations ───────────────────────────────────────────
test('G7 prohibited: class prohibited + provider doc -> C6, no C1, no C2', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'prohibited', prohibited: true, entityType: 'provider',
    deploymentPhase: 'pilot', intendedPurpose: 'x', hasArt9: false, hasArt14: false, classificationFinalized: true,
  });
  assert.ok(has(r, I.PROHIBITED_DOCUMENTED));
  assert.ok(!has(r, I.RISK_CLASS_FLAG_DIVERGENCE));
  assert.ok(!has(r, I.HIGH_RISK_OBLIGATIONS_MISSING));
});
test('G7 prohibited: prohibited FLAG with empty class -> C1 (flag without resolving class) + C6', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE, prohibited: true, riskClass: '', entityType: 'provider', classificationFinalized: false,
  });
  assert.ok(has(r, I.RISK_CLASS_FLAG_DIVERGENCE));
  assert.ok(has(r, I.PROHIBITED_DOCUMENTED));
});
test('G7 prohibited: prohibited + deployer -> C6 + C3, still no C2', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'prohibited', prohibited: true, entityType: 'deployer',
    deploymentPhase: 'pilot', intendedPurpose: 'x', classificationFinalized: true,
  });
  assert.ok(has(r, I.PROHIBITED_DOCUMENTED));
  assert.ok(has(r, I.ROLE_DOCTYPE_MISMATCH));
  assert.ok(!has(r, I.HIGH_RISK_OBLIGATIONS_MISSING));
});
test('G7 prohibited: highRisk AND prohibited flags together never throw and surface C6', () => {
  const r = evaluateAnnexConsistency({
    documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'high', highRisk: true, prohibited: true, entityType: 'provider',
    hasArt9: false, hasArt14: false, classificationFinalized: true,
  });
  assert.ok(has(r, I.PROHIBITED_DOCUMENTED));
  assert.ok(has(r, I.HIGH_RISK_OBLIGATIONS_MISSING)); // high-risk provider missing duties
});

// ── Group 8 · C7 class variants ─────────────────────────────────────────────────
for (const cls of ['limited', 'minimal', 'outOfScope', 'excluded']) {
  test(`G8 c7: finalized "${cls}" + Annex IV -> C7 (high)`, () => {
    const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: cls, entityType: 'provider', deploymentPhase: 'pilot', intendedPurpose: 'x', classificationFinalized: true });
    const c7 = r.findings.find(f => f.id === I.ANNEX_IV_NOT_HIGH_RISK);
    assert.ok(c7 && c7.severity === 'high', `expected C7 for ${cls}`);
  });
}
for (const cls of ['high', 'prohibited', 'manufacturerOnly', 'authorisedRepresentative', '']) {
  test(`G8 c7: "${cls || '(empty)'}" does NOT trigger C7`, () => {
    const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: cls, entityType: 'provider', deploymentPhase: 'pilot', intendedPurpose: 'x', classificationFinalized: true, hasArt9: true, hasArt14: true });
    assert.ok(!has(r, I.ANNEX_IV_NOT_HIGH_RISK), `${cls} must not trigger C7`);
  });
}

// ── Group 9 · deploymentPhase variants (only canonical 'production' triggers C4/C5) ─
test('G9 phase: casing/whitespace variants of "production" still trigger C4/C5', () => {
  for (const phase of ['production', 'Production', 'PRODUCTION', ' production ']) {
    const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'manufacturerOnly', entityType: 'provider', deploymentPhase: phase, intendedPurpose: '', hasArt9: true, hasArt14: true, classificationFinalized: true });
    assert.ok(has(r, I.PRODUCTION_PURPOSE_MISSING), `"${phase}" should be production`);
  }
});
test('G9 phase: non-production phases (pilot/early/empty) do not trigger C4/C5', () => {
  for (const phase of ['pilot', 'early', '', 'poc']) {
    const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: '', entityType: 'provider', deploymentPhase: phase, intendedPurpose: '', classificationFinalized: false });
    assert.ok(!has(r, I.PRODUCTION_PURPOSE_MISSING) && !has(r, I.PRODUCTION_UNCLASSIFIED), `"${phase}" must not trigger C4/C5`);
  }
});
test('G9 phase: whitespace-only intendedPurpose in production -> C4 fires', () => {
  const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'manufacturerOnly', entityType: 'provider', deploymentPhase: 'production', intendedPurpose: '   ', hasArt9: true, hasArt14: true, classificationFinalized: true });
  assert.ok(has(r, I.PRODUCTION_PURPOSE_MISSING));
});

// ── Group 9b · C8 conformity readiness (production market-readiness) ─────────────
test('G9b c8: production high-risk provider with conformity not done -> C8 only (attention)', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT, conformityAssessed: false, declarationOfConformity: false });
  assert.deepEqual(ids(r), [I.PRODUCTION_CONFORMITY_INCOMPLETE]);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.ATTENTION);
});
test('G9b c8: reports exactly the missing conformity articles', () => {
  const onlyAssessment = evaluateAnnexConsistency({ ...COHERENT, conformityAssessed: false, declarationOfConformity: true });
  assert.deepEqual(onlyAssessment.findings.find(f => f.id === I.PRODUCTION_CONFORMITY_INCOMPLETE).observed.missing, ['Art. 43']);
  const onlyDoC = evaluateAnnexConsistency({ ...COHERENT, conformityAssessed: true, declarationOfConformity: false });
  assert.deepEqual(onlyDoC.findings.find(f => f.id === I.PRODUCTION_CONFORMITY_INCOMPLETE).observed.missing, ['Art. 47']);
});
test('G9b c8: not in production, or a deployer, or conformity done -> no C8', () => {
  assert.ok(!has(evaluateAnnexConsistency({ ...COHERENT, deploymentPhase: 'pilot', conformityAssessed: false, declarationOfConformity: false }), I.PRODUCTION_CONFORMITY_INCOMPLETE));
  assert.ok(!has(evaluateAnnexConsistency({ ...COHERENT, entityType: 'deployer', conformityAssessed: false, declarationOfConformity: false }), I.PRODUCTION_CONFORMITY_INCOMPLETE));
  assert.ok(!has(evaluateAnnexConsistency(COHERENT), I.PRODUCTION_CONFORMITY_INCOMPLETE));
});
test('G9b c8 E2E: production high-risk provider with Art.43/47 UNCHECKED -> integrity flags C8', () => {
  const model = {
    riskClass: 'high', highRisk: true, entityType: 'provider',
    project: { deploymentPhase: 'production', contextModules: { aiSystem: { intendedPurpose: 'x' } } },
    aiact: { classificationFinalized: true },
    requirementRows: [
      { article: 'Art. 9(1)',  requirement: 'RMS', checked: true },
      { article: 'Art. 14(1)', requirement: 'Oversight', checked: true },
      { article: 'Art. 43',    requirement: 'Conformity assessment', checked: false },
      { article: 'Art. 47',    requirement: 'Declaration of conformity', checked: false },
    ],
    obligations: [],
  };
  const doc = buildAnnexIvDocument(model, META);
  assert.ok(doc.integrity.findings.some(f => f.id === 'AIAC-C8'), 'expected C8 when conformity rows are unchecked in production');
});

// ── Group 9c · C9 substance evidence (production readiness) ─────────────────────
test('G9c c9: production high-risk provider with no §2/§4 evidence -> C9 only (attention)', () => {
  const r = evaluateAnnexConsistency({ ...COHERENT, evidencePoints: [] });
  assert.deepEqual(ids(r), [I.PRODUCTION_SUBSTANCE_UNEVIDENCED]);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.ATTENTION);
});
test('G9c c9: evidence at 2+4 clears it; deployer/non-production never trigger it', () => {
  assert.ok(!has(evaluateAnnexConsistency(COHERENT), I.PRODUCTION_SUBSTANCE_UNEVIDENCED));
  assert.ok(!has(evaluateAnnexConsistency({ ...COHERENT, entityType: 'deployer', evidencePoints: [] }), I.PRODUCTION_SUBSTANCE_UNEVIDENCED));
  assert.ok(!has(evaluateAnnexConsistency({ ...COHERENT, deploymentPhase: 'pilot', evidencePoints: [] }), I.PRODUCTION_SUBSTANCE_UNEVIDENCED));
});
test('G9c c9 E2E: linking evidence to §2 and §4 removes the finding end-to-end', () => {
  const base = {
    riskClass: 'high', highRisk: true, entityType: 'provider', compliance: { checkedCount: 12, totalCount: 12, pct: 100 },
    project: { deploymentPhase: 'production', contextModules: { aiSystem: { intendedPurpose: 'x' } } }, aiact: { classificationFinalized: true },
    requirementRows: [{ article: 'Art. 9', checked: true }, { article: 'Art. 14', checked: true }, { article: 'Art. 43', checked: true }, { article: 'Art. 47', checked: true }],
  };
  assert.ok(buildAnnexIvDocument(base, META).integrity.findings.some(f => f.id === 'AIAC-C9'), 'no evidence -> C9');
  const withEvidence = { ...base, evidence: { 'annex:2': { refs: [{ id: 'a', kind: 'data-sheet', label: 'DS', reference: 'grc://x/2' }] }, 'annex:4': { refs: [{ id: 'b', kind: 'test-report', label: 'TR', reference: 'grc://x/4' }] } } };
  assert.ok(!buildAnnexIvDocument(withEvidence, META).integrity.findings.some(f => f.id === 'AIAC-C9'), 'evidence at 2+4 -> no C9');
});

// ── Group 10 · status mapping ───────────────────────────────────────────────────
test('G10 status: only a high-severity finding -> attention', () => {
  const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'limited', entityType: 'provider', deploymentPhase: 'pilot', intendedPurpose: 'x', hasArt9: true, hasArt14: true, classificationFinalized: true });
  assert.deepEqual(ids(r), [I.ANNEX_IV_NOT_HIGH_RISK]);
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.ATTENTION);
});
test('G10 status: any critical finding -> blocking', () => {
  const r = evaluateAnnexConsistency({ documentType: ANNEX_IV_DOCUMENT_TYPE, riskClass: 'high', highRisk: true, entityType: 'provider', hasArt9: false, hasArt14: false });
  assert.equal(r.status, ANNEX_CONSISTENCY_STATUS.BLOCKING);
});

// ── Group 11 · engine determinism + degenerate models ───────────────────────────
test('G11 determinism: a findings-producing document is byte-identical across two builds', () => {
  const model = {
    riskClass: 'high', highRisk: true, entityType: 'deployer', requirementRows: [],
    project: { deploymentPhase: 'production', contextModules: { aiSystem: {} } }, aiact: { classificationFinalized: false },
  };
  assert.equal(JSON.stringify(buildAnnexIvDocument(model, META)), JSON.stringify(buildAnnexIvDocument(model, META)));
});
test('G11 degenerate: null / {} / missing-subtree models never throw and still carry an integrity block', () => {
  for (const model of [null, undefined, {}, { requirementRows: null }, { project: null }, { aiact: null, project: {} }]) {
    const doc = buildAnnexIvDocument(model, META);
    assert.ok(doc.integrity && typeof doc.integrity.status === 'string', 'integrity block present');
    assert.ok(Array.isArray(doc.integrity.findings));
  }
});
test('G11 degenerate: empty model -> consistent (a blank draft is not a contradiction)', () => {
  const doc = buildAnnexIvDocument({}, META);
  assert.equal(doc.integrity.status, ANNEX_CONSISTENCY_STATUS.CONSISTENT);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
