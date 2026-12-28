#!/usr/bin/env node
/**
 * @file tests/test-deployer-dossier-edge-cases.mjs
 *
 * Edge-case gate for the readiness headline on buildAnnexIvDocument and the
 * deployer dossier. Pure Node, node:assert.
 *
 * Companion to test-deployer-dossier.mjs (the happy path). This is the adversarial
 * sweep: readiness level boundaries (empty checklist, over/under-count, clamping),
 * the dossier under degenerate and role-mismatched inputs, article-number accuracy,
 * and determinism. Each test states the property it pins.
 */
import assert from 'node:assert/strict';
import { buildDeployerDossier, buildAnnexIvDocument } from '../src/export/annex-export-engine.js';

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
const META = { generatedAt: '2026-06-27T00:00:00.000Z', documentVersion: 'v1' };
const sec = (doc, key) => doc.sections.find((s) => s.key === key);

// Coherent, market-ready provider (consistent + complete) for readiness boundaries.
const READY = {
  riskClass: 'high',
  highRisk: true,
  entityType: 'provider',
  compliance: { checkedCount: 12, totalCount: 12, pct: 100 },
  project: {
    deploymentPhase: 'production',
    contextModules: { aiSystem: { intendedPurpose: 'x' } },
  },
  aiact: { classificationFinalized: true },
  requirementRows: [
    { article: 'Art. 9', checked: true },
    { article: 'Art. 14', checked: true },
    { article: 'Art. 43', checked: true },
    { article: 'Art. 47', checked: true },
  ].map((row) => ({ ...row, attestationStatus: 'attested' })),
  evidence: {
    'annex:2': { refs: [{ id: 'a', kind: 'data-sheet', label: 'DS', reference: 'grc://x/2' }] },
    'annex:4': { refs: [{ id: 'b', kind: 'test-report', label: 'TR', reference: 'grc://x/4' }] },
  },
};

// ── Readiness level boundaries ──────────────────────────────────────────────────
test('readiness: complete + consistent -> on-track', () => {
  assert.equal(buildAnnexIvDocument(READY, META).readiness.level, 'on-track');
});
test('readiness: consistent but DOCUMENT checklist < 100 -> open-items (A2)', () => {
  // The level is driven by the document's own rows, not the assessment-wide
  // compliance. An open Art. 15 row makes the annex checklist 4/5, so: open-items.
  const doc = buildAnnexIvDocument(
    {
      ...READY,
      requirementRows: [...READY.requirementRows, { article: 'Art. 15', checked: false }],
    },
    META,
  );
  assert.equal(doc.integrity.status, 'consistent');
  assert.equal(doc.readiness.level, 'open-items');
  assert.ok(
    doc.readiness.measures.obligationFulfilment.pct < 100,
    'document checklist is incomplete',
  );
});
test('readiness: a blocking integrity -> blocked regardless of checklist', () => {
  const doc = buildAnnexIvDocument(
    {
      riskClass: '',
      highRisk: true,
      entityType: 'deployer',
      compliance: { checkedCount: 12, totalCount: 12, pct: 100 },
      project: { deploymentPhase: 'production', contextModules: { aiSystem: {} } },
      aiact: { classificationFinalized: false },
      requirementRows: [],
    },
    META,
  );
  assert.equal(doc.integrity.status, 'blocking');
  assert.equal(doc.readiness.level, 'blocked');
});
test('readiness: EMPTY checklist (total 0) must NOT read as on-track', () => {
  // A blank assessment has nothing assessed; claiming "on-track" overstates it.
  const doc = buildAnnexIvDocument({}, META);
  assert.equal(doc.readiness.measures.obligationFulfilment.total, 0);
  assert.equal(doc.readiness.level, 'open-items', 'an empty checklist is open, not on-track');
});
test('readiness: assessmentContext pct is clamped to [0,100] for corrupt counts (checked > total) (A2)', () => {
  // Corrupt model.compliance flows into assessmentContext; it must still clamp.
  const doc = buildAnnexIvDocument(
    { ...READY, compliance: { checkedCount: 15, totalCount: 12, pct: 125 } },
    META,
  );
  const pct = doc.readiness.assessmentContext.obligationFulfilment.pct;
  assert.ok(pct >= 0 && pct <= 100, `assessmentContext pct ${pct} must be within [0,100]`);
});
test('readiness: negative counts never produce a negative assessmentContext pct (A2)', () => {
  const doc = buildAnnexIvDocument(
    { ...READY, compliance: { checkedCount: -3, totalCount: 12 } },
    META,
  );
  assert.ok(doc.readiness.assessmentContext.obligationFulfilment.pct >= 0);
});
test('readiness: non-numeric compliance coerces safely in assessmentContext (no NaN) (A2)', () => {
  const doc = buildAnnexIvDocument(
    { ...READY, compliance: { checkedCount: 'x', totalCount: 'y' } },
    META,
  );
  assert.equal(doc.readiness.assessmentContext.obligationFulfilment.pct, 0);
  assert.equal(doc.readiness.assessmentContext.obligationFulfilment.total, 0);
  // The document checklist is unaffected: it reads the rows (4 present), not compliance.
  assert.equal(doc.readiness.measures.obligationFulfilment.total, 4);
});

// ── Deployer dossier edge cases ─────────────────────────────────────────────────
const DEPLOYER = {
  entityType: 'deployer',
  compliance: { checkedCount: 2, totalCount: 6, pct: 33 },
  project: {
    deploymentPhase: 'production',
    owner: 'Ops',
    description: 'd',
    contextModules: { aiSystem: { intendedPurpose: 'p' } },
  },
  requirementRows: [
    { article: 'Art. 4', requirement: 'literacy', checked: true },
    { article: 'Art. 26(1)', requirement: 'use', checked: true },
  ],
};

test('dossier: a deployer role does NOT get a role-mismatch note', () => {
  const d = buildDeployerDossier(DEPLOYER, META);
  assert.equal(d.role.entityType, 'deployer');
  assert.ok(!d.role.note, 'no mismatch note for a deployer');
});
test('dossier: distributor / importer are no deployers unless that role is recorded too', () => {
  for (const role of ['distributor', 'importer']) {
    const model = { ...DEPLOYER, entityType: role };
    assert.ok(buildDeployerDossier(model, META).role.note, `${role} should warn`);
    assert.ok(
      !buildDeployerDossier({ ...model, entityRoles: [role, 'deployer'] }, META).role.note,
      `${role} and deployer should not warn`,
    );
  }
});
test('dossier: a PROVIDER generating the deployer dossier is flagged as a role mismatch', () => {
  const d = buildDeployerDossier({ ...DEPLOYER, entityType: 'provider' }, META);
  assert.equal(d.role.entityType, 'provider');
  assert.ok(
    typeof d.role.note === 'string' && d.role.note.length > 0,
    'expected a role-mismatch note',
  );
  assert.ok(!d.role.note.startsWith('export.'), 'note must resolve, not leak the i18n key');
});
test('dossier: an unset role gets no mismatch note (cannot tell)', () => {
  assert.ok(!buildDeployerDossier({ ...DEPLOYER, entityType: '' }, META).role.note);
});
test('dossier: article-number accuracy - Art. 260 row is NOT routed to the Art. 26 section', () => {
  const d = buildDeployerDossier(
    {
      ...DEPLOYER,
      requirementRows: [{ article: 'Art. 260', requirement: 'noise', checked: true }],
    },
    META,
  );
  assert.deepEqual(sec(d, 'operation').content.requirements, []);
  assert.equal(sec(d, 'operation').dataAvailability, 'not-captured');
});
test('dossier: empty checklist -> readiness open-items (not on-track)', () => {
  const d = buildDeployerDossier(
    { entityType: 'deployer', project: {}, requirementRows: [] },
    META,
  );
  assert.equal(d.readiness.level, 'open-items');
});
test('dossier: defensive - null / {} / malformed rows never throw, always 5 sections', () => {
  for (const m of [
    null,
    undefined,
    {},
    { requirementRows: [null, { article: null }, 42] },
    { project: null },
  ]) {
    const d = buildDeployerDossier(m, META);
    assert.equal(d.sections.length, 5);
    assert.equal(d.documentType, 'eu-ai-act-deployer-dossier');
  }
});
test('dossier: determinism - two builds byte-identical (incl. mismatch note)', () => {
  const m = { ...DEPLOYER, entityType: 'provider' };
  assert.equal(
    JSON.stringify(buildDeployerDossier(m, META)),
    JSON.stringify(buildDeployerDossier(m, META)),
  );
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
