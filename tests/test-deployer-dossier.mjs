#!/usr/bin/env node
/**
 * @file tests/test-deployer-dossier.mjs
 *
 * Gate for the EU AI Act DEPLOYER dossier and the readiness headline of
 * buildAnnexIvDocument. Pure Node, node:assert, no framework.
 *
 * Annex IV is a provider duty (Art. 11); a deployer's duties live under Art. 26 ff.
 * The dossier gives a deployer a role-appropriate artifact instead of a provider
 * document. This gate pins its structure, honest gap-marking, role advisory,
 * determinism and defensive behavior; plus the readiness block's level mapping.
 */
import assert from 'node:assert/strict';
import {
  buildDeployerDossier,
  buildAnnexIvDocument,
  DEPLOYER_DOSSIER_DOCUMENT_TYPE,
  DEPLOYER_DOSSIER_SCHEMA_VERSION,
} from '../src/export/annex-export-engine.js';
import { DEPLOYER_INVARIANTS } from '../src/export/annex-consistency.js';

const hasFinding = (doc, id) =>
  Array.isArray(doc.integrity?.findings) && doc.integrity.findings.some((f) => f.id === id);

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
const withCurrentAttestations = (rows) =>
  rows.map((row) => ({
    ...row,
    complete: row.checked === true,
    attestationStatus: row.checked === true ? 'attested' : 'not-attested',
    attestationCurrent: row.checked === true,
  }));

// A realistic deployer model: Art. 26 + Art. 27 + Art. 4 + Art. 50 rows present.
const DEPLOYER = {
  entityType: 'deployer',
  entityTypeLabel: 'Betreiber',
  compliance: { checkedCount: 4, totalCount: 10, pct: 40 },
  project: {
    name: 'Ops Assistant',
    appId: 'APP-1',
    deploymentPhase: 'production',
    userGroup: 'internal',
    owner: 'IT Operations',
    description: 'Agentic IT ops assistant',
    contextModules: { aiSystem: { intendedPurpose: 'Autonomous IT triage with human approval' } },
  },
  requirementRows: withCurrentAttestations([
    { obligationId: 'aiLiteracy', article: 'Art. 4', requirement: 'AI literacy', checked: true },
    {
      obligationId: 'deployerHighRisk',
      article: 'Art. 26(1)',
      requirement: 'Use per instructions',
      checked: true,
    },
    {
      obligationId: 'deployerHighRisk',
      article: 'Art. 26(5)',
      requirement: 'Monitoring',
      checked: false,
    },
    {
      obligationId: 'fundamentalRightsImpactAssessment',
      article: 'Art. 27(1)(a)',
      requirement: 'FRIA',
      checked: false,
    },
    {
      obligationId: 'transparencyDeepfake',
      article: 'Art. 50(4)',
      requirement: 'Disclose deepfakes',
      checked: false,
    },
  ]),
};

test('document identity: type, schema, kind, localized title/scope', () => {
  const d = buildDeployerDossier(DEPLOYER, META);
  assert.equal(d.documentType, DEPLOYER_DOSSIER_DOCUMENT_TYPE);
  assert.equal(d.schemaVersion, DEPLOYER_DOSSIER_SCHEMA_VERSION);
  assert.equal(d.documentKind, 'readiness-report');
  assert.ok(typeof d.title === 'string' && d.title.length > 0 && !d.title.startsWith('export.'));
  assert.ok(typeof d.scope === 'string' && d.scope.length > 0);
});

test('exactly five sections in fixed order, each mapped to its article', () => {
  const d = buildDeployerDossier(DEPLOYER, META);
  assert.deepEqual(
    d.sections.map((s) => s.key),
    ['context', 'literacy', 'operation', 'fria', 'transparency'],
  );
  assert.equal(sec(d, 'literacy').article, 'Art. 4');
  assert.equal(sec(d, 'operation').article, 'Art. 26');
  assert.equal(sec(d, 'fria').article, 'Art. 27');
  assert.equal(sec(d, 'transparency').article, 'Art. 50');
});

test('obligation rows are routed to the right section by article number', () => {
  const d = buildDeployerDossier(DEPLOYER, META);
  const arts = (key) => sec(d, key).content.requirements.map((r) => r.article);
  assert.deepEqual(arts('literacy'), ['Art. 4']);
  assert.deepEqual(arts('operation'), ['Art. 26(1)', 'Art. 26(5)']);
  assert.deepEqual(arts('fria'), ['Art. 27(1)(a)']);
  assert.deepEqual(arts('transparency'), ['Art. 50(4)']);
});

test('honest gap-marking: an absent obligation is not-captured with a note, never fabricated', () => {
  // A deployer with NO obligation rows at all (e.g. nothing finalized).
  const d = buildDeployerDossier(
    { entityType: 'deployer', project: { deploymentPhase: 'pilot' }, requirementRows: [] },
    META,
  );
  for (const key of ['literacy', 'operation', 'fria', 'transparency']) {
    assert.equal(sec(d, key).dataAvailability, 'not-captured', `${key} should be not-captured`);
    assert.ok(sec(d, key).notes.length >= 1, `${key} should carry a gap note`);
    assert.ok(
      !sec(d, key).notes[0].startsWith('export.'),
      'note must resolve, not leak the i18n key',
    );
  }
});

test('role advisory is present and names the Art. 25 provider-handover condition', () => {
  const d = buildDeployerDossier(DEPLOYER, META);
  assert.equal(d.role.entityType, 'deployer');
  assert.ok(/Art\. 25/.test(d.role.advisory), 'advisory must reference Art. 25');
  assert.ok(typeof d.disclaimer === 'string' && /deployer|Betreiber/i.test(d.disclaimer));
});

test('readiness block is present and reflects the DOCUMENT checklist (A2), not the assessment-wide compliance', () => {
  const d = buildDeployerDossier(DEPLOYER, META);
  assert.ok(d.readiness && typeof d.readiness === 'object');
  // A2/A3: obligation fulfilment counts the dossier's own Art. 4/26/27/50 rows: 5 rows,
  // 2 checked (Art. 4 + Art. 26(1)) -> 40%. NOT the assessment-wide compliance 4/10.
  const of = d.readiness.measures.obligationFulfilment;
  assert.deepEqual(
    { checked: of.checked, total: of.total, pct: of.pct },
    { checked: 2, total: 5, pct: 40 },
  );
  // The assessment-wide figure is retained, but labelled as context, never the doc metric.
  assert.deepEqual(d.readiness.assessmentContext.obligationFulfilment, {
    checked: 4,
    total: 10,
    pct: 40,
  });
  assert.equal(d.readiness.level, 'open-items');
});

test('determinism: two builds are byte-identical', () => {
  assert.equal(
    JSON.stringify(buildDeployerDossier(DEPLOYER, META)),
    JSON.stringify(buildDeployerDossier(DEPLOYER, META)),
  );
});

test('defensive: null / {} / missing-subtree models never throw', () => {
  for (const m of [null, undefined, {}, { requirementRows: null }, { project: null }]) {
    const d = buildDeployerDossier(m, META);
    assert.equal(d.documentType, DEPLOYER_DOSSIER_DOCUMENT_TYPE);
    assert.equal(d.sections.length, 5);
  }
});

// ── Readiness headline on buildAnnexIvDocument ──────────────────────────────────
test('readiness level: blocked when integrity is blocking', () => {
  const doc = buildAnnexIvDocument(
    {
      riskClass: '',
      highRisk: true,
      entityType: 'deployer',
      project: { deploymentPhase: 'production', contextModules: { aiSystem: {} } },
      aiact: { classificationFinalized: false },
      requirementRows: [],
    },
    META,
  );
  assert.equal(doc.integrity.status, 'blocking');
  assert.equal(doc.readiness.level, 'blocked');
});
test('readiness level: open-items when consistent but DOCUMENT checklist incomplete (A2)', () => {
  const doc = buildAnnexIvDocument(
    {
      riskClass: 'high',
      highRisk: true,
      entityType: 'provider',
      compliance: { checkedCount: 9, totalCount: 12, pct: 75 },
      project: {
        deploymentPhase: 'production',
        contextModules: { aiSystem: { intendedPurpose: 'x' } },
      },
      aiact: { classificationFinalized: true },
      // 5 annex rows, 4 checked (Art. 15 open) -> the DOCUMENT checklist is 80%, incomplete.
      requirementRows: withCurrentAttestations([
        { article: 'Art. 9', checked: true },
        { article: 'Art. 14', checked: true },
        { article: 'Art. 43', checked: true },
        { article: 'Art. 47', checked: true },
        { article: 'Art. 15', checked: false },
      ]),
      evidence: {
        'annex:2': { refs: [{ id: 'a', kind: 'data-sheet', label: 'DS', reference: 'grc://x/2' }] },
        'annex:4': {
          refs: [{ id: 'b', kind: 'test-report', label: 'TR', reference: 'grc://x/4' }],
        },
      },
    },
    META,
  );
  assert.equal(doc.integrity.status, 'consistent');
  assert.equal(doc.readiness.level, 'open-items');
  assert.equal(
    doc.readiness.measures.obligationFulfilment.pct,
    80,
    'document-scoped: 4/5 annex rows checked',
  );
  assert.equal(
    doc.readiness.assessmentContext.obligationFulfilment.pct,
    75,
    'assessment-wide compliance kept as context',
  );
});
test('readiness level: on-track when consistent and checklist complete', () => {
  const doc = buildAnnexIvDocument(
    {
      riskClass: 'high',
      highRisk: true,
      entityType: 'provider',
      compliance: { checkedCount: 12, totalCount: 12, pct: 100 },
      project: {
        deploymentPhase: 'production',
        contextModules: { aiSystem: { intendedPurpose: 'x' } },
      },
      aiact: { classificationFinalized: true },
      requirementRows: withCurrentAttestations([
        { article: 'Art. 9', checked: true },
        { article: 'Art. 14', checked: true },
        { article: 'Art. 43', checked: true },
        { article: 'Art. 47', checked: true },
      ]),
      evidence: {
        'annex:2': { refs: [{ id: 'a', kind: 'data-sheet', label: 'DS', reference: 'grc://x/2' }] },
        'annex:4': {
          refs: [{ id: 'b', kind: 'test-report', label: 'TR', reference: 'grc://x/4' }],
        },
      },
    },
    META,
  );
  assert.equal(doc.integrity.status, 'consistent');
  assert.equal(doc.readiness.level, 'on-track');
});
test('document carries documentKind + scope (reposition step A)', () => {
  const doc = buildAnnexIvDocument({ project: {} }, META);
  assert.equal(doc.documentKind, 'readiness-report');
  assert.ok(
    /Art\. 11/.test(doc.scope),
    'scope must clarify it is not the finished Art. 11 documentation',
  );
});

// ── Integrity block on the dossier (symmetric to the Annex IV document) ──────────
test('dossier carries an integrity block with a status verdict', () => {
  const d = buildDeployerDossier(DEPLOYER, META);
  assert.ok(d.integrity && typeof d.integrity === 'object', 'integrity block present');
  assert.ok(['consistent', 'attention', 'blocking'].includes(d.integrity.status));
});

test('coherent high-risk deployer -> integrity consistent, no findings', () => {
  const d = buildDeployerDossier({ ...DEPLOYER, riskClass: 'high' }, META);
  assert.equal(d.integrity.status, 'consistent');
  assert.equal(d.integrity.findingCount, 0);
});

test('a PROVIDER role -> D2 in the integrity block, attention (not blocked), readiness open-items', () => {
  const d = buildDeployerDossier({ ...DEPLOYER, riskClass: 'high', entityType: 'provider' }, META);
  assert.ok(hasFinding(d, DEPLOYER_INVARIANTS.DOSSIER_ROLE_MISMATCH), 'D2 present');
  assert.equal(d.integrity.status, 'attention', 'D2 is high, so attention not blocking');
  assert.notEqual(d.readiness.level, 'blocked');
});

test('a finalized non-high-risk class -> D1 plus scope notes on operation/fria, dossier still usable', () => {
  const d = buildDeployerDossier({ ...DEPLOYER, riskClass: 'limited' }, META);
  assert.ok(hasFinding(d, DEPLOYER_INVARIANTS.DOSSIER_CORE_NOT_HIGH_RISK), 'D1 present');
  assert.equal(d.integrity.status, 'attention');
  const noteText = (key) => sec(d, key).notes.join(' ');
  assert.ok(
    /Art\. 26/.test(noteText('operation')),
    'operation section carries an out-of-scope note',
  );
  assert.ok(/Art\. 27/.test(noteText('fria')), 'fria section carries an out-of-scope note');
});

test('a prohibited practice -> D3 critical, integrity blocking, readiness blocked', () => {
  const d = buildDeployerDossier(
    { ...DEPLOYER, riskClass: 'prohibited', prohibited: true, entityType: 'deployer' },
    META,
  );
  assert.ok(hasFinding(d, DEPLOYER_INVARIANTS.DOSSIER_PROHIBITED), 'D3 present');
  assert.equal(d.integrity.status, 'blocking');
  assert.equal(d.readiness.level, 'blocked');
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
