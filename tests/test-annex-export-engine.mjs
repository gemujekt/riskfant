#!/usr/bin/env node
/**
 * @file tests/test-annex-export-engine.mjs
 * Unit gate for the pure compliance engine (Annex IV + OSCAL). Pure Node,
 * node:assert, no framework. Self-contained: the fixture model + meta are built
 * inline here (buildAiActModel is NOT imported), so the engine is exercised in
 * isolation and deterministically.
 *
 * The fixture is PRODUCTION-SHAPED: the real EU AI Act catalog bundles all
 * high-risk requirements into ONE role obligation whose top-level `article` is
 * "Art. 16", with the real articles (Art. 9/10/12/13/14/15/47/...) living on the
 * per-requirement `items[].article` and surfaced flat on `model.requirementRows`.
 * These tests assert the engine selects at the requirement-row level (so the
 * high-risk-provider case is fully reported and never emits a false "obligation
 * not present" note), and that OSCAL emits one control per REAL article rather
 * than collapsing nine articles into a single "art-16" control.
 */
import assert from 'node:assert/strict';
import {
  buildAnnexIvDocument,
  buildDeployerDossier,
  buildOscalComponentDefinition,
  buildEuAiActCatalog,
  buildOscalAssessmentResults,
  buildOscalPoam,
  buildOscalBundle,
  buildOscalMemberDocuments,
  buildNonApplicabilityStub,
  slug,
  classifyAvailability,
  implementationStatus,
  ANNEX_IV_SCHEMA_VERSION,
  ANNEX_IV_DOCUMENT_TYPE,
  NON_APPLICABILITY_DOCUMENT_TYPE,
  OSCAL_VERSION,
  OSCAL_BUNDLE_TYPE,
  OSCAL_BUNDLE_SCHEMA_URI,
  NIST_OSCAL_NS,
  ANNEX_OSCAL_NS,
} from '../src/export/annex-export-engine.js';
import { stableUuid } from '../src/utils/stable-uuid.js';
import { ANNEX_INVARIANTS } from '../src/export/annex-consistency.js';

const findingControlId = (finding) =>
  finding?.props?.find((prop) => prop.name === 'control-id')?.value || '';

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

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

// ── Fixture model (PRODUCTION-SHAPED, deliberately gappy) ───────────────────────
// One bundling obligation `providerHighRisk` with top-level article "Art. 16"
// (exactly as src/data/eu-ai-act/obligations.js emits it), plus the flat
// requirementRows the real workbook derives from its items - the granular article
// lives on the ROWS, not the obligation. Designed so the Annex IV sections span
// all three availability states and the OSCAL control mapping is per-article:
//   - Sections 2,3,4,5,8 -> captured (rows present, top-level article is "Art. 16")
//   - Sections 1,7       -> partial
//   - Section 9 (Art. 72) -> not-captured (genuinely absent)
// No Art. 72 row anywhere -> Section 9's "not present" note is TRUE, not invented.
const REQUIREMENT_ROWS = [
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 9(1)',
    requirement: 'Establish a documented risk management process',
    checked: true,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 9(2)(a)',
    requirement: 'Identify and analyse known risks',
    checked: false,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 10(2)',
    requirement: 'Apply data governance practices',
    checked: false,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Annex IV, 2',
    requirement: 'Describe development process elements',
    checked: false,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 12',
    requirement: 'Enable automatic logging',
    checked: true,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 13',
    requirement: 'Provide instructions for use',
    checked: false,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 13',
    requirement: 'Disclose limitations',
    checked: false,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 14',
    requirement: 'Define human oversight measures',
    checked: true,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 15',
    requirement: 'Ensure accuracy and robustness',
    checked: true,
  },
  // Real catalog shape: the conformity duties are MULTI-ARTICLE strings (the
  // Art. 16 umbrella + the specific article). The OSCAL grouping must surface BOTH
  // eu-ai-act-art-16 AND eu-ai-act-art-47 - not collapse them into art-16.
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 16(f), Art. 47',
    requirement: 'Draw up the EU declaration of conformity',
    checked: false,
  },
  // Annex IV(1) general-description item + the Art. 11 technical-documentation
  // duty must be surfaced in §1, not orphaned.
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Annex IV, 1',
    requirement: 'Include general description of the AI system',
    checked: true,
  },
  {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Provider obligations (high-risk)',
    article: 'Art. 11(1)',
    requirement: 'Draw up the technical documentation',
    checked: false,
  },
].map((row) => ({
  ...row,
  complete: row.checked === true,
  attestationStatus: row.checked === true ? 'attested' : 'not-attested',
  attestationCurrent: row.checked === true,
}));

const MODEL = {
  schemaVersion: 'eu-ai-act-xlsx/v1',
  createdAt: '2026-06-20T09:00:00.000Z',
  riskClass: 'high',
  riskClassRaw: 'high',
  riskClassLabel: 'High-risk AI system',
  entityType: 'provider',
  entityTypeRaw: 'provider',
  entityTypeLabel: 'Provider',
  highRisk: true,
  prohibited: false,
  highRiskBasis: ['Annex III (significant risk confirmed)'],
  statusNotes: [],
  compliance: { checkedCount: 4, totalCount: 10, remainingCount: 6, pct: 40 },
  project: {
    name: 'Credit Scoring',
    owner: 'Risk Ops',
    deploymentPhase: 'production',
    userGroup: 'internal',
    systemTypes: ['classifier'],
    description: 'Scores credit applications',
    appId: 'APP-77',
    grcRefId: 'GRC-12',
    industry: 'finance',
    iso27001: true,
    iso42001: false,
    contextModules: {
      aiSystem: {
        aiProvider: 'In-house',
        modelVersion: 'm-2026-04',
        intendedPurpose: 'Assess creditworthiness of applicants',
      },
      complianceRefs: {
        // Intentionally NO controlFrameworks: with iso27001=true this leaves
        // Section 7 in a "partial" state (some-but-not-all core fields present).
      },
    },
  },
  // The bundling obligation: top-level article is "Art. 16" - the granular
  // articles are ONLY on the rows below. A naive top-level-article filter would
  // see "no Art. 9/12/13/14/15/47 obligation" and emit false notes.
  obligations: [
    {
      id: 'providerHighRisk',
      title: 'Provider obligations (high-risk)',
      article: 'Art. 16',
      appliesTo: ['provider'],
      pct: 40,
      checkedCount: 4,
      totalCount: 10,
      isDone: false,
      summary: 'High-risk provider obligations',
      items: REQUIREMENT_ROWS.map((r, i) => ({
        text: r.requirement,
        article: r.article,
        checked: r.checked,
        step: i,
      })),
    },
  ],
  requirementRows: REQUIREMENT_ROWS,
};

const META = {
  generatedAt: '2026-06-20T09:00:00.000Z',
  documentVersion: 'v1.0',
  lang: 'en',
  system: { id: 'APP-77', name: 'Credit Scoring', appId: 'APP-77', grcRefId: 'GRC-12' },
};

// A second fixture with a hard gap in Section 1 so its partial classification is
// pinned (deploymentPhase + description blank) without depending on the main one.
function gappyModel() {
  return {
    ...MODEL,
    project: { ...MODEL.project, deploymentPhase: '', description: '' },
  };
}

// ── stableUuid ──────────────────────────────────────────────────────────────────
test('stableUuid is deterministic (same seed -> identical)', () => {
  assert.equal(stableUuid('comp:APP-77'), stableUuid('comp:APP-77'));
  assert.equal(stableUuid(''), stableUuid(''));
});

test('stableUuid differs for different seeds (incl. sequential ones)', () => {
  assert.notEqual(stableUuid('comp:APP-77'), stableUuid('comp:APP-78'));
  assert.notEqual(stableUuid('ci:APP-77'), stableUuid('comp:APP-77'));
  // sequential statement seeds must not collide
  assert.notEqual(
    stableUuid('smt:APP-77:eu-ai-act-art-9:0'),
    stableUuid('smt:APP-77:eu-ai-act-art-9:1'),
  );
  assert.notEqual(
    stableUuid('smt:APP-77:eu-ai-act-art-9:1'),
    stableUuid('smt:APP-77:eu-ai-act-art-9:2'),
  );
});

test('stableUuid is RFC-4122 v4 FORMAT valid (version + variant nibbles)', () => {
  for (const seed of ['', 'a', 'comp:APP-77', 'ir:APP-77:eu-ai-act-art-9', 'party:Risk Ops']) {
    const u = stableUuid(seed);
    assert.match(u, UUID_V4_RE, `bad uuid for seed "${seed}": ${u}`);
  }
});

// ── slug + classifier + status mapping (helpers) ────────────────────────────────
test('slug is lower-kebab restricted to [a-z0-9-]', () => {
  assert.equal(slug('Art. 9'), 'art-9');
  assert.equal(slug('Annex IV, 2'), 'annex-iv-2');
  assert.equal(slug('  Art.  47 '), 'art-47');
  assert.equal(slug(''), '');
});

test('classifyAvailability: all/some/none', () => {
  assert.equal(classifyAvailability(['a', 'b']), 'fields-present');
  assert.equal(classifyAvailability(['a', '']), 'partial');
  assert.equal(classifyAvailability(['', '']), 'not-captured');
  assert.equal(classifyAvailability([]), 'not-captured');
  assert.equal(classifyAvailability(['x', [], 'y']), 'partial', 'empty array is absent');
});

test('implementationStatus mapping (isDone/pct rule)', () => {
  assert.equal(implementationStatus({ isDone: true, pct: 100 }), 'implemented');
  assert.equal(implementationStatus({ isDone: false, pct: 50 }), 'partial');
  assert.equal(implementationStatus({ isDone: false, pct: 0 }), 'planned');
  assert.equal(implementationStatus({}), 'planned');
  assert.equal(implementationStatus({ isDone: true, pct: 0 }), 'implemented');
});

// ── Annex IV document ───────────────────────────────────────────────────────────
test('Annex IV: top-level shape + 9 ordered sections', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  assert.equal(doc.schemaVersion, ANNEX_IV_SCHEMA_VERSION);
  assert.equal(doc.documentType, ANNEX_IV_DOCUMENT_TYPE);
  assert.equal(doc.generatedAt, META.generatedAt);
  assert.equal(doc.language, 'en', 'threaded report language wins');
  assert.equal(doc.system.name, 'Credit Scoring');
  assert.equal(doc.system.appId, 'APP-77');
  assert.equal(doc.system.documentVersion, 'v1.0');
  assert.equal(doc.classification.riskClass, 'high');
  assert.equal(doc.classification.highRisk, true);
  assert.equal(doc.sections.length, 9, 'exactly 9 sections');
  doc.sections.forEach((s, i) => {
    assert.equal(s.point, i + 1, `section ${i} has point ${i + 1}`);
    assert.equal(s.article, `Annex IV(${i + 1})`);
    assert.ok(typeof s.title === 'string' && s.title.length > 0, 'section has a title');
    assert.ok(
      ['fields-present', 'partial', 'not-captured', 'evidence-backed'].includes(s.dataAvailability),
    );
    assert.ok(Array.isArray(s.sourceObligations));
    assert.ok(Array.isArray(s.notes));
    assert.ok(s.content && typeof s.content === 'object');
  });
});

test('Annex IV: completeness counts equal the section tally (sum = 9)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const c = doc.completeness;
  assert.equal(c.totalPoints, 9);
  assert.equal(c.fieldsPresent + c.evidenceBacked + c.partial + c.notCaptured, 9);
  const fieldsPresent = doc.sections.filter((s) => s.dataAvailability === 'fields-present').length;
  const partial = doc.sections.filter((s) => s.dataAvailability === 'partial').length;
  const notCaptured = doc.sections.filter((s) => s.dataAvailability === 'not-captured').length;
  assert.equal(c.fieldsPresent, fieldsPresent);
  assert.equal(c.partial, partial);
  assert.equal(c.notCaptured, notCaptured);
});

test('Annex IV: the model exercises all three availability states', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const states = new Set(doc.sections.map((s) => s.dataAvailability));
  assert.ok(states.has('fields-present'), 'expected a fields-present section');
  assert.ok(states.has('partial'), 'expected a partial section');
  assert.ok(states.has('not-captured'), 'expected a not-captured section');
});

test('Annex IV obligation fulfilment is DOCUMENT-scoped, not the assessment-wide compliance', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  // The 12 annex requirement rows, 5 checked (Art. 9(1)/12/14/15 + Annex IV,1) -> 42%.
  // Deliberately NOT the model.compliance figure (4/10 = 40%), which is retained as context.
  const of = doc.readiness.measures.obligationFulfilment;
  assert.deepEqual(
    { checked: of.checked, total: of.total, pct: of.pct },
    { checked: 5, total: 12, pct: 42 },
  );
  assert.deepEqual(doc.readiness.assessmentContext.obligationFulfilment, {
    checked: 4,
    total: 10,
    pct: 40,
  });
  assert.equal(doc.readiness.conformityMeasure, false, 'no measure is a conformity attestation');
});

// ── REGRESSION: the high-risk-provider case must be fully reported even
//    though the bundling obligation's top-level article is "Art. 16" ────────────
test('C-1: Sections 3/4/5/8 are captured from item-level rows (not the "Art. 16" bundle)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const byPoint = Object.fromEntries(doc.sections.map((s) => [s.point, s]));
  for (const pt of [3, 4, 5, 8]) {
    assert.equal(
      byPoint[pt].dataAvailability,
      'fields-present',
      `Section ${pt} must be fields-present`,
    );
    assert.ok(
      byPoint[pt].sourceObligations.includes('providerHighRisk'),
      `Section ${pt} must cite the bundling obligation as its source`,
    );
  }
});

test('C-1: no FALSE "not present" note where the article IS present (Art. 9/12/13/14/15/47)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const byPoint = Object.fromEntries(doc.sections.map((s) => [s.point, s]));
  // Section 3/5 emit a "no ... present" note ONLY when their rows are empty.
  // Here rows exist, so that specific note must be absent.
  const s5notes = byPoint[5].notes.join(' ');
  assert.ok(
    !/no art\. 9 .*requirement is present/i.test(s5notes),
    'Section 5 must not claim Art. 9 absent',
  );
  const s3 = byPoint[3];
  assert.ok(
    !s3.notes.some((n) => /no requirements on monitoring/i.test(n)),
    'Section 3 must not claim Art. 12/13/14 absent',
  );
});

test('Annex IV: Section 5 (Art. 9) partial status + still flags the missing threat summary', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s5 = doc.sections[4];
  assert.equal(s5.content.obligationStatus.pct, 50, 'Art. 9 rows 1/2 checked');
  assert.equal(s5.content.highRisk, true);
  // The threat-summary gap note is honest (the model carries none).
  assert.ok(s5.notes.some((n) => /threat .*residual-risk summary/i.test(n)));
});

test('Annex IV: Section 5 carries the risk-management measures when the model supplies them (Art. 9(2)(d))', () => {
  // Annex IV point 3 requires the description of the risk management system
  // under Art. 9; Art. 9(2)(d) names the adopted measures explicitly.
  // The engine stays pure: it reads ONLY what the run layer projected and
  // invents no prose.
  const withMeasures = {
    ...MODEL,
    measureSummary: {
      items: [
        {
          title: 'Eingabevalidierung haerten',
          status: 'verified',
          owner: 'AI Governance',
          dueDate: '2026-09-01',
          verificationResult: 'effective',
        },
        { title: 'Protokollierung ergaenzen', status: 'in_progress' },
        { title: 'Ohne Titel wird verworfen', status: 'open' },
      ],
    },
  };
  const doc = buildAnnexIvDocument(withMeasures, META);
  const s5 = doc.sections[4];
  assert.ok(s5.content.measures, 'section 5 carries a measures block');
  assert.equal(s5.content.measures.total, 3);
  assert.deepEqual(s5.content.measures.byStatus, { verified: 1, in_progress: 1, open: 1 });
  const first = s5.content.measures.items[0];
  assert.equal(first.title, 'Eingabevalidierung haerten');
  assert.equal(
    first.verificationResult,
    'effective',
    'effectiveness is the load-bearing Art. 9 statement',
  );
  assert.equal(first.owner, 'AI Governance');
  // Optional fields are left out when missing - no empty placeholder.
  assert.ok(!('owner' in s5.content.measures.items[1]), 'absent fields are omitted, not blanked');
  assert.ok(
    !s5.notes.some((n) => /no risk-management measures are recorded/i.test(n)),
    'the measures gap note disappears once measures are present',
  );
});

test('Annex IV: Section 5 flags the missing measures as its own gap, and never invents them', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s5 = doc.sections[4];
  assert.ok(!('measures' in s5.content), 'no measures block is fabricated when the model has none');
  assert.ok(
    s5.notes.some((n) => /no risk-management measures are recorded/i.test(n)),
    'the gap is named concretely, separate from the threat-summary gap',
  );
  // An empty or unusable field must not produce an empty block.
  for (const bad of [{ items: [] }, { items: [{ title: '  ' }] }, {}, null, 'x']) {
    const s = buildAnnexIvDocument({ ...MODEL, measureSummary: bad }, META).sections[4];
    assert.ok(
      !('measures' in s.content),
      `unusable measureSummary (${JSON.stringify(bad)}) stays absent`,
    );
  }
});

test('Annex IV: Section 7 is partial (ISO set, controlFrameworks blank)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s7 = doc.sections[6];
  assert.equal(s7.point, 7);
  assert.equal(s7.dataAvailability, 'partial');
  assert.equal(s7.content.iso27001, true);
  assert.equal(s7.content.controlFrameworks, '', 'blank gap is not invented');
});

test('Annex IV: Section 6 is fields-present (deploymentPhase + documentVersion present)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s6 = doc.sections[5];
  assert.equal(s6.dataAvailability, 'fields-present');
  assert.equal(s6.content.deploymentPhase, 'production');
  assert.equal(s6.content.documentVersion, 'v1.0');
});

test('Annex IV: Section 9 (Art. 72) is not-captured + has a concrete (true) note', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s9 = doc.sections[8];
  assert.equal(s9.dataAvailability, 'not-captured');
  assert.equal(s9.sourceObligations.length, 0);
  assert.ok(s9.notes.length >= 1, 'not-captured section names where to supply the data');
});

test('Annex IV: Section 1 never reads as fully captured (hardware/UI/IFU out of scope)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s1 = doc.sections[0];
  // All "soft" core fields present, yet the always-out-of-scope element caps it.
  assert.equal(s1.dataAvailability, 'partial');
  assert.equal(s1.content.intendedPurpose, 'Assess creditworthiness of applicants');
  assert.equal(s1.content.systemVersion, 'm-2026-04');
  assert.ok(
    s1.notes.some((n) => /hardware/i.test(n)),
    'hardware/UI/IFU note always present',
  );
});

test('Annex IV: Section 1 stays partial (not not-captured) when soft gaps appear', () => {
  const doc = buildAnnexIvDocument(gappyModel(), META);
  const s1 = doc.sections[0];
  assert.equal(s1.dataAvailability, 'partial');
  assert.equal(s1.content.intendedPurpose, 'Assess creditworthiness of applicants');
  assert.equal(s1.content.deploymentPhase, '', 'gap is left empty, not invented');
});

test('Annex IV: not-captured content fields are empty - no fabricated prose', () => {
  const doc = buildAnnexIvDocument({}, {});
  for (const s of doc.sections) {
    if (s.dataAvailability !== 'not-captured') continue;
    assert.ok(s.notes.length >= 1, `not-captured section ${s.point} must have a note`);
    for (const [k, v] of Object.entries(s.content)) {
      if (typeof v === 'string') {
        assert.equal(v, '', `not-captured section ${s.point}.content.${k} must be empty`);
      } else if (Array.isArray(v)) {
        assert.equal(v.length, 0, `not-captured section ${s.point}.content.${k} must be empty`);
      }
      // object values (e.g. obligationStatus) are structural counters, allowed.
    }
  }
});

test('Annex IV: Section 2 cites the item-tagged "Annex IV, 2" + Art. 10 rows', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s2 = doc.sections[1];
  assert.equal(s2.point, 2);
  assert.ok(s2.sourceObligations.includes('providerHighRisk'));
  assert.equal(s2.content.iso27001, true);
});

test('Annex IV: a disclaimer is always present', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  assert.ok(typeof doc.disclaimer === 'string' && doc.disclaimer.length > 10);
});

test('Annex IV is robust to empty model/meta (no throw, still 9 sections, nothing present)', () => {
  const doc = buildAnnexIvDocument({}, {});
  assert.equal(doc.sections.length, 9);
  assert.equal(
    doc.completeness.fieldsPresent +
      doc.completeness.evidenceBacked +
      doc.completeness.partial +
      doc.completeness.notCaptured,
    9,
  );
  assert.equal(doc.completeness.fieldsPresent, 0);
});

// ── OSCAL component-definition ──────────────────────────────────────────────────
test('OSCAL: base schema shape + oscal-version 1.1.3', () => {
  const oscal = buildOscalComponentDefinition(MODEL, META);
  const cd = oscal['component-definition'];
  assert.ok(cd, 'component-definition present');
  assert.match(cd.uuid, UUID_V4_RE);
  assert.equal(cd.metadata['oscal-version'], OSCAL_VERSION);
  assert.equal(cd.metadata['last-modified'], META.generatedAt);
  assert.equal(cd.metadata.version, 'v1.0');
  assert.ok(Array.isArray(cd.components) && cd.components.length === 1);
  const comp = cd.components[0];
  assert.match(comp.uuid, UUID_V4_RE);
  assert.equal(comp.type, 'service');
  assert.ok(
    Array.isArray(comp['control-implementations']) && comp['control-implementations'].length === 1,
  );
  const ci = comp['control-implementations'][0];
  assert.match(ci.uuid, UUID_V4_RE);
  assert.ok(Array.isArray(ci['implemented-requirements']));
});

test('C-A: OSCAL emits one control PER REAL ARTICLE; multi-article rows are NOT collapsed', () => {
  const oscal = buildOscalComponentDefinition(MODEL, META);
  const irs =
    oscal['component-definition'].components[0]['control-implementations'][0][
      'implemented-requirements'
    ];
  const ids = irs.map((ir) => ir['control-id']);
  // 11 distinct controls: art-9/10/11/12/13/14/15/16/47 + annex-iv-1/-2.
  assert.equal(
    ids.length,
    11,
    `expected 11 per-article controls, got ${ids.length}: ${ids.join(',')}`,
  );
  for (const want of [
    'eu-ai-act-art-9',
    'eu-ai-act-art-10',
    'eu-ai-act-art-11',
    'eu-ai-act-art-12',
    'eu-ai-act-art-13',
    'eu-ai-act-art-14',
    'eu-ai-act-art-15',
    'eu-ai-act-annex-iv-1',
    'eu-ai-act-annex-iv-2',
  ]) {
    assert.ok(ids.includes(want), `missing control-id ${want}`);
  }
  // The CRITICAL regression: the single "Art. 16(f), Art. 47" row must produce
  // BOTH controls - the umbrella Art. 16 AND the EU-declaration-of-conformity
  // Art. 47 - so the conformity duty is addressable and not hidden under art-16.
  assert.ok(ids.includes('eu-ai-act-art-16'), 'umbrella Art. 16 control present');
  assert.ok(
    ids.includes('eu-ai-act-art-47'),
    'Art. 47 (EU declaration of conformity) must be its OWN control, not collapsed',
  );
  assert.equal(new Set(ids).size, ids.length, 'control-ids stay unique');
});

test('OSCAL: control-ids are unique and slug-shaped', () => {
  const oscal = buildOscalComponentDefinition(MODEL, META);
  const irs =
    oscal['component-definition'].components[0]['control-implementations'][0][
      'implemented-requirements'
    ];
  const ids = irs.map((ir) => ir['control-id']);
  assert.equal(new Set(ids).size, ids.length, 'control-ids are unique');
  for (const id of ids) assert.match(id, /^eu-ai-act-[a-z0-9-]+$/, `bad control-id slug: ${id}`);
});

test('OSCAL: every uuid anywhere is a valid v4 FORMAT', () => {
  const oscal = buildOscalComponentDefinition(MODEL, META);
  const uuids = [];
  (function walk(node) {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node && typeof node === 'object') {
      for (const [k, v] of Object.entries(node)) {
        if (k === 'uuid' && typeof v === 'string') uuids.push(v);
        else walk(v);
      }
    }
  })(oscal);
  assert.ok(uuids.length >= 5, `expected several uuids, got ${uuids.length}`);
  for (const u of uuids) assert.match(u, UUID_V4_RE, `invalid uuid: ${u}`);
});

test('implementation-status mapping lives in assessment-results findings (not the component)', () => {
  const sar = buildOscalAssessmentResults(MODEL, META)['assessment-results'];
  const findings = sar.results[0].findings;
  const byControl = Object.fromEntries(findings.map((f) => [findingControlId(f), f]));
  const statusOf = (f) => f.props.find((p) => p.name === 'implementation-status');

  const art9 = statusOf(byControl['eu-ai-act-art-9']); // 1/2 -> partial
  assert.equal(art9.value, 'partial');
  assert.equal(art9.ns, NIST_OSCAL_NS);
  assert.equal(statusOf(byControl['eu-ai-act-art-14']).value, 'implemented'); // 1/1
  assert.equal(statusOf(byControl['eu-ai-act-art-13']).value, 'planned'); // 0/2
  assert.equal(statusOf(byControl['eu-ai-act-art-15']).value, 'implemented'); // 1/1
  // The finding target status mirrors done-ness.
  assert.equal(byControl['eu-ai-act-art-14'].target.status.state, 'satisfied');
  assert.equal(byControl['eu-ai-act-art-13'].target.status.state, 'not-satisfied');
});

test('completion-pct + checked-count are on findings; article stays on the component', () => {
  const sar = buildOscalAssessmentResults(MODEL, META)['assessment-results'];
  const f9 = sar.results[0].findings.find((f) => findingControlId(f) === 'eu-ai-act-art-9');
  assert.equal(f9.props.find((p) => p.name === 'completion-pct').value, '50');
  assert.equal(f9.props.find((p) => p.name === 'completion-pct').ns, ANNEX_OSCAL_NS);
  assert.equal(f9.props.find((p) => p.name === 'checked-count').value, '1/2');
  assert.equal(f9.props.find((p) => p.name === 'checked-count').ns, ANNEX_OSCAL_NS);
  // The STABLE component-definition keeps the article descriptor and carries NO run status.
  const ir9 = buildOscalComponentDefinition(MODEL, META)['component-definition'].components[0][
    'control-implementations'
  ][0]['implemented-requirements'].find((ir) => ir['control-id'] === 'eu-ai-act-art-9');
  assert.equal(ir9.props.find((p) => p.name === 'article').value, 'Art. 9');
  assert.equal(ir9.props.find((p) => p.name === 'article').ns, ANNEX_OSCAL_NS);
  assert.equal(
    ir9.props.find((p) => p.name === 'implementation-status'),
    undefined,
    'no run status in the component-definition',
  );
});

test('non-standard OSCAL props are namespaced; only implementation-status uses the NIST NS', () => {
  const cd = buildOscalComponentDefinition(MODEL, META)['component-definition'];
  const comp = cd.components[0];
  for (const name of ['asset-id', 'deployment-phase']) {
    const p = comp.props.find((x) => x.name === name);
    assert.ok(p, `component prop ${name} present`);
    assert.equal(p.ns, ANNEX_OSCAL_NS, `${name} must carry the tool namespace`);
  }
  for (const name of ['ai-act-risk-class', 'ai-act-entity-type']) {
    const p = cd.metadata.props.find((x) => x.name === name);
    assert.ok(p && p.ns === ANNEX_OSCAL_NS, `${name} must carry the tool namespace`);
  }
  // Every implemented-requirement prop must be namespaced; only implementation-status
  // uses the reserved NIST NS, every other (tool-specific) prop uses our NS.
  const irs = comp['control-implementations'][0]['implemented-requirements'];
  for (const ir of irs) {
    for (const p of ir.props) {
      assert.ok(typeof p.ns === 'string' && p.ns.length > 0, `prop ${p.name} must carry a ns`);
      if (p.name === 'implementation-status') assert.equal(p.ns, NIST_OSCAL_NS);
      else assert.equal(p.ns, ANNEX_OSCAL_NS, `non-standard prop ${p.name} must use the tool NS`);
    }
  }
});

test('C-A: a completed Art. 47 control reads implemented in assessment-results (not masked by Art. 16)', () => {
  // Same multi-article row, but checked -> the Art. 47 finding must read its OWN status,
  // independent of the umbrella Art. 16.
  const rows = MODEL.requirementRows.map((r) =>
    r.article === 'Art. 16(f), Art. 47'
      ? {
          ...r,
          checked: true,
          complete: true,
          attestationStatus: 'attested',
          attestationCurrent: true,
        }
      : r,
  );
  const sar = buildOscalAssessmentResults({ ...MODEL, requirementRows: rows }, META)[
    'assessment-results'
  ];
  const f47 = sar.results[0].findings.find((f) => findingControlId(f) === 'eu-ai-act-art-47');
  assert.ok(f47, 'Art. 47 finding exists');
  assert.equal(f47.props.find((p) => p.name === 'implementation-status').value, 'implemented');
  assert.equal(f47.target.status.state, 'satisfied');
});

test('H-A: Annex IV §1 surfaces the "Annex IV, 1" + Art. 11 rows (not orphaned)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  const s1 = doc.sections[0];
  assert.ok(
    s1.sourceObligations.includes('providerHighRisk'),
    '§1 cites the rows that bear its requirements',
  );
  const articles = (s1.content.requirements || []).map((r) => r.article);
  assert.ok(
    articles.includes('Annex IV, 1'),
    '§1 includes the Annex IV(1) general-description item',
  );
  assert.ok(
    articles.some((a) => /art\.?\s*11/i.test(a)),
    '§1 includes the Art. 11 technical-documentation duty',
  );
});

test('OSCAL: props never carry an empty @value', () => {
  const oscal = buildOscalComponentDefinition(MODEL, META);
  const collected = [];
  (function walk(node) {
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (node && typeof node === 'object') {
      if (typeof node.name === 'string' && 'value' in node) collected.push(node);
      for (const v of Object.values(node)) walk(v);
    }
  })(oscal);
  assert.ok(collected.length > 0, 'sanity: props exist');
  for (const p of collected)
    assert.notEqual(String(p.value).trim(), '', `empty prop @value for ${p.name}`);
});

test('OSCAL: statements carry the requirement text per checklist row (no run tick mark)', () => {
  const oscal = buildOscalComponentDefinition(MODEL, META);
  const irs =
    oscal['component-definition'].components[0]['control-implementations'][0][
      'implemented-requirements'
    ];
  const art9 = irs.find((ir) => ir['control-id'] === 'eu-ai-act-art-9');
  assert.ok(Array.isArray(art9.statements) && art9.statements.length === 3);
  const art9Rows = art9.statements.filter((statement) =>
    statement['statement-id'].includes('_smt.'),
  );
  // The component-definition is stable - statements are the requirement text itself,
  // WITHOUT a run tick mark (the checked/unchecked state lives in assessment-results).
  assert.equal(art9Rows[0].description, 'Establish a documented risk management process');
  assert.equal(art9Rows[1].description, 'Identify and analyse known risks');
  art9.statements.forEach((smt) => assert.match(smt.uuid, UUID_V4_RE));
  // Art. 13 group merges its two rows into one control with two statements.
  const art13 = irs.find((ir) => ir['control-id'] === 'eu-ai-act-art-13');
  assert.equal(
    art13.statements.filter((statement) => statement['statement-id'].includes('_smt.')).length,
    2,
  );
});

test('OSCAL: responsible party is wired and references a real party uuid', () => {
  const oscal = buildOscalComponentDefinition(MODEL, META);
  const md = oscal['component-definition'].metadata;
  assert.equal(md.parties[0].name, 'Risk Ops');
  assert.match(md.parties[0].uuid, UUID_V4_RE);
  assert.deepEqual(md['responsible-parties'][0]['party-uuids'], [md.parties[0].uuid]);
  assert.equal(md['responsible-parties'][0]['role-id'], 'provider');
  // The single declared role IS the provider role (no contradictory second role).
  assert.equal(md.roles.length, 1);
  assert.equal(md.roles[0].id, 'provider');
  assert.ok(typeof md.roles[0].title === 'string' && md.roles[0].title.length > 0);
  // No "uncaptured" remark when the actor role is present.
  assert.equal(md.remarks, undefined, 'a captured actor role must not emit the uncaptured remark');
});

// ── ROLE-CONFLICT REGRESSION ("Rollenkonflikt") ─────────────────────────────────
// The OSCAL actor role MUST be derived from the assessed entityType, not
// hardcoded to "provider". A deployer assessment that emits a "provider"
// responsible-party while the ai-act-entity-type prop says "deployer"
// contradicts itself. These tests pin the derivation.
test('a DEPLOYER assessment emits the deployer role, not provider', () => {
  const model = {
    ...MODEL,
    entityType: 'deployer',
    entityTypeRaw: 'deployer',
    entityTypeLabel: 'Deployer',
  };
  const md = buildOscalComponentDefinition(model, META)['component-definition'].metadata;
  assert.equal(md.roles.length, 1, 'exactly one actor role');
  assert.equal(md.roles[0].id, 'deployer', 'role id is derived from entityType');
  assert.equal(md['responsible-parties'][0]['role-id'], 'deployer');
  assert.deepEqual(md['responsible-parties'][0]['party-uuids'], [md.parties[0].uuid]);
  // CONSISTENCY: the role id matches what the ai-act-entity-type prop declares.
  const entityProp = md.props.find((p) => p.name === 'ai-act-entity-type');
  assert.equal(entityProp.value, 'deployer');
  assert.equal(md.remarks, undefined);
  assert.ok(/art\.?\s*3/i.test(md.roles[0].title), 'deployer title carries its legal reference');
});

test('every recognised actor maps to its own stable OSCAL role id', () => {
  const cases = {
    provider: 'provider',
    deployer: 'deployer',
    distributor: 'distributor',
    importer: 'importer',
    productManufacturer: 'product-manufacturer',
    authorisedRepresentative: 'authorised-representative',
  };
  for (const [entityType, roleId] of Object.entries(cases)) {
    const md = buildOscalComponentDefinition({ ...MODEL, entityType }, META)['component-definition']
      .metadata;
    assert.equal(md.roles[0].id, roleId, `${entityType} -> ${roleId}`);
    assert.equal(md['responsible-parties'][0]['role-id'], roleId);
    assert.equal(md.remarks, undefined, `${entityType} is a recognised actor (no remark)`);
  }
});

test('an uncaptured/unknown actor falls back to system-owner + explicit remark (never a false provider)', () => {
  for (const entityType of ['', undefined, 'somethingUnknown']) {
    const model = { ...MODEL, entityType };
    const md = buildOscalComponentDefinition(model, META)['component-definition'].metadata;
    assert.equal(
      md.roles[0].id,
      'system-owner',
      `entityType ${JSON.stringify(entityType)} -> system-owner`,
    );
    assert.notEqual(md.roles[0].id, 'provider', 'must NOT silently claim provider');
    assert.equal(md['responsible-parties'][0]['role-id'], 'system-owner');
    assert.ok(
      typeof md.remarks === 'string' && md.remarks.length > 10,
      'uncaptured role is explained by a remark',
    );
    // The party (owner org) is still listed and wired.
    assert.deepEqual(md['responsible-parties'][0]['party-uuids'], [md.parties[0].uuid]);
  }
});

test('role derivation keeps the document byte-deterministic (deployer case)', () => {
  const model = { ...MODEL, entityType: 'deployer' };
  assert.equal(
    JSON.stringify(buildOscalComponentDefinition(model, META)),
    JSON.stringify(buildOscalComponentDefinition(model, META)),
  );
});

test('OSCAL is robust to a model with no requirementRows (empty + explained + schema-valid)', () => {
  const comp = buildOscalComponentDefinition({ project: { name: 'X' } }, META)[
    'component-definition'
  ].components[0];
  // OSCAL requires >=1 implemented-requirement per control-implementation, so an
  // empty set emits NO control-implementations at all; the empty set is explained on
  // the component instead, keeping the output schema-valid.
  assert.equal(
    comp['control-implementations'],
    undefined,
    'no empty control-implementation is emitted',
  );
  assert.ok(
    typeof comp.remarks === 'string' && comp.remarks.length > 10,
    'the empty component carries an explanatory remark',
  );
});

// ── Non-applicability stub for an inapplicable (riskClass x entityType) ──────
test('a fitting provider high-risk Annex IV yields NO stub (null)', () => {
  const doc = buildAnnexIvDocument(MODEL, META);
  assert.equal(buildNonApplicabilityStub('annex-iv', MODEL, META, doc), null);
});
test('Annex IV for a DEPLOYER role -> stub (C3), recommends the deployer dossier', () => {
  const model = { ...MODEL, entityType: 'deployer' };
  const doc = buildAnnexIvDocument(model, META);
  const stub = buildNonApplicabilityStub('annex-iv', model, META, doc);
  assert.ok(stub, 'stub emitted');
  assert.equal(stub.documentType, NON_APPLICABILITY_DOCUMENT_TYPE);
  assert.equal(stub.documentKind, 'non-applicability-record');
  assert.equal(stub.requestedFormat, 'annex-iv');
  assert.equal(stub.verdict.applies, false);
  assert.equal(stub.verdict.invariant, 'AIAC-C3');
  assert.ok(stub.verdict.reason && !stub.verdict.reason.startsWith('export.'), 'localized reason');
  assert.equal(stub.recommendedFormat, 'operator-dossier');
  assert.ok(
    stub.recommendation && !stub.recommendation.startsWith('export.'),
    'localized recommendation',
  );
});
test('Annex IV for a finalized non-high-risk class -> stub (C7), no alternative artifact', () => {
  const model = { ...MODEL, riskClass: 'limited', highRisk: false };
  const doc = buildAnnexIvDocument(model, META);
  const stub = buildNonApplicabilityStub('annex-iv', model, META, doc);
  assert.ok(stub);
  assert.equal(stub.verdict.invariant, 'AIAC-C7');
  assert.equal(
    stub.recommendedFormat,
    null,
    'no alternative artifact for a provider at a non-high-risk class',
  );
});
test('deployer dossier for a PROVIDER role -> stub (D2), recommends Annex IV', () => {
  const model = { ...MODEL, entityType: 'provider', riskClass: 'high' };
  const doc = buildDeployerDossier(model, META);
  const stub = buildNonApplicabilityStub('operator-dossier', model, META, doc);
  assert.ok(stub);
  assert.equal(stub.verdict.invariant, 'AIAC-D2');
  assert.equal(stub.recommendedFormat, 'annex-iv');
});
test('a prohibited practice -> stub, no alternative (resolve the classification)', () => {
  const model = { ...MODEL, prohibited: true, riskClass: 'prohibited' };
  const doc = buildAnnexIvDocument(model, META);
  const stub = buildNonApplicabilityStub('annex-iv', model, META, doc);
  assert.ok(stub);
  assert.equal(stub.verdict.invariant, 'AIAC-C6');
  assert.equal(stub.recommendedFormat, null);
  assert.ok(stub.recommendation && !stub.recommendation.startsWith('export.'));
});
test('OSCAL never yields a stub (neutral mapping, no integrity block)', () => {
  const model = { ...MODEL, entityType: 'deployer' };
  const oscal = buildOscalComponentDefinition(model, META);
  assert.equal(buildNonApplicabilityStub('oscal', model, META, oscal), null);
});
test('stub is byte-deterministic', () => {
  const model = { ...MODEL, entityType: 'deployer' };
  const doc = buildAnnexIvDocument(model, META);
  assert.equal(
    JSON.stringify(buildNonApplicabilityStub('annex-iv', model, META, doc)),
    JSON.stringify(buildNonApplicabilityStub('annex-iv', model, META, doc)),
  );
});

// ── Published EU AI Act catalog + control-id resolution ─────────────────────
test('catalog publishes controls and every model control-id resolves', () => {
  const cat = buildEuAiActCatalog(MODEL, META).catalog;
  assert.match(cat.uuid, UUID_V4_RE);
  assert.ok(cat.metadata && cat.metadata['oscal-version'] === OSCAL_VERSION);
  const ids = new Set(cat.groups.flatMap((g) => g.controls.map((c) => c.id)));
  for (const want of ['eu-ai-act-art-9', 'eu-ai-act-art-47', 'eu-ai-act-annex-iv-2']) {
    assert.ok(ids.has(want), `catalog must define ${want}`);
  }
  // Every implemented-requirement control-id in the component-definition resolves here.
  const irs = buildOscalComponentDefinition(MODEL, META)['component-definition'].components[0][
    'control-implementations'
  ][0]['implemented-requirements'];
  for (const ir of irs)
    assert.ok(ids.has(ir['control-id']), `catalog must resolve ${ir['control-id']}`);
});
test('every component statement and assessment finding target resolves to a catalog statement part', () => {
  const bundle = buildOscalBundle(MODEL, META)['oscal-bundle'];
  const statementIds = new Set(
    bundle.catalog.groups.flatMap((group) =>
      group.controls.flatMap((control) =>
        (control.parts || []).filter((part) => part.name === 'statement').map((part) => part.id),
      ),
    ),
  );
  const implemented =
    bundle['component-definition'].components[0]['control-implementations'][0][
      'implemented-requirements'
    ];
  for (const requirement of implemented) {
    for (const statement of requirement.statements || []) {
      assert.ok(statementIds.has(statement['statement-id']), statement['statement-id']);
    }
  }
  for (const finding of bundle['assessment-results'].results[0].findings || []) {
    assert.equal(finding.target.type, 'statement-id');
    assert.ok(statementIds.has(finding.target['target-id']), finding.target['target-id']);
  }
});
test('control-implementation.source resolves to a catalog resource that references the bundled catalog', () => {
  const bundle = buildOscalBundle(MODEL, META)['oscal-bundle'];
  const cd = bundle['component-definition'];
  const source = cd.components[0]['control-implementations'][0].source;
  assert.match(source, /^#[0-9a-f-]{36}$/, 'source is a fragment reference');
  const res = cd['back-matter'].resources.find((r) => `#${r.uuid}` === source);
  assert.ok(res, 'the source fragment points at a real back-matter resource');
  // The catalog resource resolves to the bundled catalog document (urn:uuid == catalog.uuid)
  // AND names the authoritative legal source.
  const hrefs = res.rlinks.map((rl) => rl.href);
  assert.ok(
    hrefs.includes(`urn:uuid:${bundle.catalog.uuid}`),
    'catalog resource resolves to the bundled catalog document',
  );
  assert.ok(
    hrefs.some((href) => href === 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj'),
    'catalog resource names the legal source',
  );
});

// ── Evidence as OSCAL-native back-matter (rlink + hash) ──────────────────────
const EVIDENCE_MODEL = {
  ...MODEL,
  evidence: {
    'annex:4': {
      refs: [
        {
          id: 'm',
          kind: 'test-report',
          label: 'Metrics report',
          reference: 'grc://dms/REP-1',
          hash: `sha256:${'a'.repeat(64)}`,
        },
      ],
    }, // hash-pinned -> resource (Art. 15)
    'annex:2': {
      refs: [
        { id: 'd', kind: 'data-sheet', label: 'Data sheet', reference: 'grc://dms/DS-1', hash: '' },
      ],
    }, // referenced-only -> NOT a resource
  },
};
test('a hash-pinned reference becomes a back-matter resource with rlink + hash', () => {
  const cd = buildOscalComponentDefinition(EVIDENCE_MODEL, META)['component-definition'];
  const evRes = cd['back-matter'].resources.filter(
    (r) => Array.isArray(r.rlinks) && r.rlinks[0].hashes,
  );
  assert.equal(evRes.length, 1, 'only the hash-pinned ref becomes an evidence resource');
  const r = evRes[0];
  assert.equal(r.rlinks[0].href, 'grc://dms/REP-1');
  assert.equal(r.rlinks[0].hashes[0].algorithm, 'SHA-256');
  assert.equal(r.rlinks[0].hashes[0].value, 'a'.repeat(64));
  // The Art. 15 implemented-requirement links to the evidence resource.
  const ir15 = cd.components[0]['control-implementations'][0]['implemented-requirements'].find(
    (ir) => ir['control-id'] === 'eu-ai-act-art-15',
  );
  assert.ok(
    ir15.links && ir15.links.some((l) => l.href === `#${r.uuid}`),
    'Art. 15 requirement links to its evidence',
  );
});
test('a referenced-only reference (no hash) is NOT promoted to an OSCAL resource', () => {
  const cd = buildOscalComponentDefinition(EVIDENCE_MODEL, META)['component-definition'];
  const evRes = cd['back-matter'].resources.filter(
    (r) => Array.isArray(r.rlinks) && r.rlinks[0].hashes,
  );
  assert.ok(
    evRes.every((r) => r.rlinks[0].href !== 'grc://dms/DS-1'),
    'the hash-less ref must not become a resource',
  );
});

// ── Assessment-results + POA&M split ────────────────────────────────────────
test('assessment-results carries a valid result with findings and import-ap', () => {
  const sar = buildOscalAssessmentResults(MODEL, META)['assessment-results'];
  assert.match(sar.uuid, UUID_V4_RE);
  assert.ok(
    sar['import-ap'] &&
      typeof sar['import-ap'].href === 'string' &&
      sar['import-ap'].href.length > 0,
  );
  assert.ok(Array.isArray(sar.results) && sar.results.length === 1, 'results has minItems 1');
  const result = sar.results[0];
  assert.equal(result.start, META.generatedAt);
  assert.ok(result.findings.length >= 5, 'a finding per control');
  result.findings.forEach((f) => {
    assert.match(f.uuid, UUID_V4_RE);
    assert.ok(
      f.target && f.target.type === 'statement-id' && typeof f.target['target-id'] === 'string',
    );
    assert.ok(['satisfied', 'not-satisfied'].includes(f.target.status.state));
  });
});
test('POA&M lists open controls; a fully-done model yields no POA&M (null)', () => {
  const poam = buildOscalPoam(MODEL, META);
  assert.ok(poam, 'MODEL has open items -> a POA&M');
  const poamRoot = poam['plan-of-action-and-milestones'];
  assert.deepEqual(poamRoot['system-id'], {
    'identifier-type': 'https://riskfant.com/ns/system-id',
    id: META.system.id,
  });
  const items = poamRoot['poam-items'];
  assert.ok(items.length >= 1, 'poam-items has minItems 1');
  // A model where every row is checked has no open items -> null POA&M.
  const doneRows = MODEL.requirementRows.map((r) => ({
    ...r,
    checked: true,
    complete: true,
    attestationStatus: 'attested',
    attestationCurrent: true,
  }));
  assert.equal(buildOscalPoam({ ...MODEL, requirementRows: doneRows }, META), null);
});

test('legal-layer scope: optional/future rows never create operative findings or POA&M items', () => {
  const layeredRows = [
    {
      obligationId: 'transparencySyntheticContent',
      obligationTitle: 'Synthetic-content transparency',
      article: 'Art. 50(2)',
      requirement: 'Apply the binding machine-readable marking',
      checked: true,
      complete: true,
      attestationStatus: 'attested',
      attestationCurrent: true,
      completionRequired: true,
      completionLayer: 'operative-compliance',
      bindingLevel: 'binding-current-law',
    },
    {
      obligationId: 'transparencySyntheticContent',
      obligationTitle: 'Synthetic-content transparency',
      article: 'Art. 50(2)',
      requirement: 'Voluntarily apply the code of practice',
      checked: false,
      complete: false,
      completionRequired: false,
      completionLayer: 'optional-implementation-support',
      bindingLevel: 'voluntary-non-conclusive',
    },
    {
      obligationId: 'handover',
      obligationTitle: 'Value-chain handover',
      article: 'Art. 25(2)',
      requirement: 'Prepare adopted-future model limitation documentation',
      checked: false,
      complete: false,
      completionRequired: true,
      completionLayer: 'future-readiness',
      bindingLevel: 'adopted-pending-oj',
      legalLayer: 'adopted-future',
    },
  ];
  const layered = { ...MODEL, requirementRows: layeredRows };
  const sar = buildOscalAssessmentResults(layered, META)['assessment-results'].results[0];
  const art50 = sar.findings.find((finding) => findingControlId(finding) === 'eu-ai-act-art-50');
  assert.equal(art50.target.status.state, 'satisfied');
  assert.equal(art50.props.find((prop) => prop.name === 'checked-count').value, '1/1');
  assert.equal(
    sar.findings.some((finding) => findingControlId(finding) === 'eu-ai-act-art-25'),
    false,
  );
  assert.equal(
    sar.props.find((prop) => prop.name === 'future-readiness-items-excluded').value,
    '1',
  );
  assert.equal(sar.props.find((prop) => prop.name === 'optional-items-excluded').value, '1');
  assert.equal(buildOscalPoam(layered, META), null);

  const dossier = buildDeployerDossier({ ...layered, entityType: 'deployer' }, META);
  assert.equal(dossier.planningContext.futureReadiness.count, 1);
  assert.equal(dossier.planningContext.optionalImplementationSupport.count, 1);
  const art50Component = buildOscalComponentDefinition(layered, META)[
    'component-definition'
  ].components[0]['control-implementations'][0]['implemented-requirements'].find(
    (entry) => entry['control-id'] === 'eu-ai-act-art-50',
  );
  assert.ok(
    art50Component.props
      .find((prop) => prop.name === 'completion-scopes')
      .value.includes('optional-implementation-support'),
  );
});

test('reattestation and separate superseded history stay explicit without entering operative findings', () => {
  const rows = [
    {
      obligationId: 'providerHighRisk',
      obligationTitle: 'Risk management',
      article: 'Art. 9(1)',
      requirement: 'Re-attest the changed risk control',
      controlId: 'CONTROL-STALE',
      checked: true,
      complete: false,
      completionLayer: 'operative-compliance',
      attestationStatus: 'review-required',
      attestationReviewRequired: true,
      attestationReviewReasons: ['completion-layer-changed'],
      sourceReviewRequired: true,
      sourceReviewFindings: [{ sourceRef: 'oj', reason: 'source-updated' }],
    },
    {
      obligationId: 'providerHighRisk',
      obligationTitle: 'Risk management',
      article: 'Art. 9(2)',
      requirement: 'Start the second risk control',
      controlId: 'CONTROL-NEVER',
      checked: false,
      complete: false,
      completionLayer: 'operative-compliance',
      attestationStatus: 'not-attested',
    },
    {
      obligationId: 'providerHighRisk',
      obligationTitle: 'Human oversight',
      article: 'Art. 14',
      requirement: 'Current attested control',
      controlId: 'CONTROL-CURRENT',
      checked: true,
      complete: true,
      completionLayer: 'operative-compliance',
      attestationStatus: 'attested',
      attestationCurrent: true,
    },
  ];
  const history = [
    {
      obligationId: 'handover',
      obligationTitle: 'Historical value-chain control',
      article: 'Art. 25(2)',
      requirement: 'Superseded historical control',
      controlId: 'CONTROL-SUPERSEDED',
      checked: true,
      complete: true,
      attestationStatus: 'attested',
      attestationCurrent: true,
    },
  ];
  const model = { ...MODEL, requirementRows: rows, supersededRequirementRows: history };

  const annex = buildAnnexIvDocument(model, META);
  assert.equal(annex.planningContext.supersededHistory.count, 1);
  assert.equal(
    annex.planningContext.supersededHistory.requirements[0].completionLayer,
    'superseded-history',
  );
  assert.equal(annex.attestationSummary.reattestationRequiredCount, 1);
  assert.equal(annex.attestationSummary.neverStartedCount, 1);

  const component = buildOscalComponentDefinition(model, META)['component-definition'];
  const implemented =
    component.components[0]['control-implementations'][0]['implemented-requirements'];
  const historicalControl = implemented.find((entry) => entry['control-id'] === 'eu-ai-act-art-25');
  assert.ok(historicalControl);
  assert.match(
    historicalControl.props.find((prop) => prop.name === 'completion-scopes').value,
    /superseded-history/,
  );

  const result = buildOscalAssessmentResults(model, META)['assessment-results'].results[0];
  assert.equal(
    result.findings.some((finding) => findingControlId(finding) === 'eu-ai-act-art-25'),
    false,
  );
  assert.equal(result.props.find((prop) => prop.name === 'superseded-items-excluded').value, '1');
  assert.equal(
    result.props.find((prop) => prop.name === 'reattestation-required-items').value,
    '1',
  );
  assert.equal(
    result.props.find((prop) => prop.name === 'attestation-not-started-items').value,
    '1',
  );
  const art9Finding = result.findings.find(
    (finding) => findingControlId(finding) === 'eu-ai-act-art-9',
  );
  const art9Observation = result.observations.find(
    (observation) =>
      observation.uuid === art9Finding['related-observations'][0]['observation-uuid'],
  );
  for (const projection of [art9Finding, art9Observation]) {
    assert.equal(
      projection.props.find((prop) => prop.name === 'reattestation-required-count').value,
      '1',
    );
    assert.equal(
      projection.props.find((prop) => prop.name === 'attestation-not-started-count').value,
      '1',
    );
    assert.match(
      projection.props.find((prop) => prop.name === 'attestation-review-reasons').value,
      /completion-layer-changed/,
    );
  }

  const poamItems = buildOscalPoam(model, META)['plan-of-action-and-milestones']['poam-items'];
  assert.equal(
    poamItems.some((item) => item.props.some((prop) => prop.value === 'eu-ai-act-art-25')),
    false,
  );
  assert.equal(
    poamItems
      .find((item) => item.props.some((prop) => prop.value === 'eu-ai-act-art-9'))
      .props.find((prop) => prop.name === 'reattestation-required-count').value,
    '1',
  );

  const first = JSON.stringify(buildOscalAssessmentResults(model, META));
  assert.equal(first, JSON.stringify(buildOscalAssessmentResults(model, META)));
  const changed = {
    ...model,
    requirementRows: rows.map((row) =>
      row.controlId === 'CONTROL-NEVER'
        ? {
            ...row,
            checked: true,
            attestationStatus: 'review-required',
            attestationReviewReasons: ['missing-attestation-metadata'],
          }
        : row,
    ),
  };
  assert.notEqual(first, JSON.stringify(buildOscalAssessmentResults(changed, META)));
});

test('checked controls without a current attestation remain open even without an explicit complete flag', () => {
  const staleRow = {
    obligationId: 'providerHighRisk',
    obligationTitle: 'Risk management',
    article: 'Art. 9',
    requirement: 'Re-attest this checked control',
    checked: true,
    attestationStatus: 'review-required',
    attestationReviewReasons: ['legal-layer-changed'],
  };
  const staleModel = { ...MODEL, requirementRows: [staleRow] };
  const staleFinding = buildOscalAssessmentResults(staleModel, META)['assessment-results']
    .results[0].findings[0];
  assert.equal(staleFinding.target.status.state, 'not-satisfied');
  assert.equal(staleFinding.props.find((prop) => prop.name === 'checked-count').value, '0/1');
  assert.ok(buildOscalPoam(staleModel, META));

  const unattestedModel = {
    ...MODEL,
    requirementRows: [{ ...staleRow, attestationStatus: undefined, attestationReviewReasons: [] }],
  };
  const unattestedFinding = buildOscalAssessmentResults(unattestedModel, META)['assessment-results']
    .results[0].findings[0];
  assert.equal(unattestedFinding.target.status.state, 'not-satisfied');
  assert.equal(unattestedFinding.props.find((prop) => prop.name === 'checked-count').value, '0/1');
  assert.ok(buildOscalPoam(unattestedModel, META));
});

test('C8: stale/review-required checked conformity rows do not count as completed conformity', () => {
  const current = (article) => ({
    obligationId: 'providerHighRisk',
    article,
    requirement: `Current ${article}`,
    checked: true,
    complete: true,
    attestationStatus: 'attested',
    attestationCurrent: true,
  });
  const staleArt43 = {
    ...current('Art. 43'),
    complete: false,
    attestationStatus: 'review-required',
    attestationCurrent: false,
    attestationReviewRequired: true,
    attestationReviewReasons: ['legal-source-changed'],
  };
  const doc = buildAnnexIvDocument(
    {
      ...MODEL,
      project: {
        ...MODEL.project,
        deploymentPhase: 'production',
        contextModules: {
          ...MODEL.project.contextModules,
          aiSystem: {
            ...MODEL.project.contextModules.aiSystem,
            intendedPurpose: 'Assess creditworthiness of applicants',
          },
        },
      },
      aiact: { classificationFinalized: true },
      requirementRows: [current('Art. 9'), current('Art. 14'), staleArt43, current('Art. 47')],
    },
    META,
  );
  const c8 = doc.integrity.findings.find(
    (finding) => finding.id === ANNEX_INVARIANTS.PRODUCTION_CONFORMITY_INCOMPLETE,
  );
  assert.ok(c8, 'C8 must stay open until the checked Art. 43 row is re-attested');
  assert.deepEqual(c8.observed.missing, ['Art. 43']);

  const staleDeclaration = buildAnnexIvDocument(
    {
      ...MODEL,
      project: {
        ...MODEL.project,
        deploymentPhase: 'production',
        contextModules: {
          ...MODEL.project.contextModules,
          aiSystem: {
            ...MODEL.project.contextModules.aiSystem,
            intendedPurpose: 'Assess creditworthiness of applicants',
          },
        },
      },
      aiact: { classificationFinalized: true },
      requirementRows: [
        current('Art. 9'),
        current('Art. 14'),
        current('Art. 43'),
        { ...staleArt43, article: 'Art. 47', requirement: 'Re-attest declaration' },
      ],
    },
    META,
  );
  const staleDeclarationC8 = staleDeclaration.integrity.findings.find(
    (finding) => finding.id === ANNEX_INVARIANTS.PRODUCTION_CONFORMITY_INCOMPLETE,
  );
  assert.deepEqual(staleDeclarationC8.observed.missing, ['Art. 47']);
});

// ── Bundle ──────────────────────────────────────────────────────────────────────
test('Bundle: buildOscalBundle assembles catalog + component-definition + assessment-results (+ POA&M)', () => {
  const b = buildOscalBundle(MODEL, META)['oscal-bundle'];
  assert.equal(b.bundleType, OSCAL_BUNDLE_TYPE);
  assert.equal(b.bundleType, 'eu-ai-act-oscal-bundle/v1');
  assert.equal(b.oscalVersion, OSCAL_VERSION);
  assert.ok(b.catalog && b['component-definition'] && b['assessment-results']);
  assert.ok(b['plan-of-action-and-milestones'], 'MODEL has open items -> POA&M present');
});
test('Bundle: the envelope is self-describing ($schema + members map to native OSCAL docs)', () => {
  const b = buildOscalBundle(MODEL, META)['oscal-bundle'];
  assert.equal(b.$schema, OSCAL_BUNDLE_SCHEMA_URI, 'envelope points at the published contract');
  assert.ok(Array.isArray(b.members), 'members[] present');
  // members must exactly describe the payload keys that are actually present.
  const payloadKeys = [
    'catalog',
    'component-definition',
    'assessment-results',
    'plan-of-action-and-milestones',
  ].filter((k) => b[k] !== undefined);
  assert.deepEqual(
    b.members.map((m) => m.key),
    payloadKeys,
    'members enumerate exactly the present payloads',
  );
  for (const m of b.members) {
    assert.equal(m.model, m.key, 'member model == its native OSCAL root key');
    assert.equal(m['oscal-version'], OSCAL_VERSION);
    assert.equal(m.native, true, 'each member is a native OSCAL document');
    assert.equal(m.jsonPath, `$.oscal-bundle.${m.key}`, 'jsonPath locates the native doc');
    // The described member actually resolves to a native single-root OSCAL doc.
    assert.ok(b[m.key] && typeof b[m.key] === 'object', `payload for ${m.key} exists`);
  }
});
test('Bundle: omits POA&M when there are no open items (members shrink with it)', () => {
  const doneRows = MODEL.requirementRows.map((r) => ({
    ...r,
    checked: true,
    complete: true,
    attestationStatus: 'attested',
    attestationCurrent: true,
  }));
  const b = buildOscalBundle({ ...MODEL, requirementRows: doneRows }, META)['oscal-bundle'];
  assert.equal(b['plan-of-action-and-milestones'], undefined);
  assert.ok(
    !b.members.some((m) => m.key === 'plan-of-action-and-milestones'),
    'no POA&M member descriptor',
  );
  assert.equal(b.members.length, 3);
});
test('Bundle: two builds are byte-identical (deterministic)', () => {
  assert.equal(
    JSON.stringify(buildOscalBundle(MODEL, META)),
    JSON.stringify(buildOscalBundle(MODEL, META)),
  );
});

// ── Split members: the shared source for the bundle AND the ZIP export ──────
test('Split: buildOscalMemberDocuments returns native single-root OSCAL wrappers', () => {
  const members = buildOscalMemberDocuments(MODEL, META);
  assert.deepEqual(
    members.map((m) => m.model),
    ['catalog', 'component-definition', 'assessment-results', 'plan-of-action-and-milestones'],
  );
  for (const m of members) {
    const keys = Object.keys(m.doc);
    assert.deepEqual(keys, [m.model], `member doc has exactly one root key === ${m.model}`);
    assert.ok(m.doc[m.model] && typeof m.doc[m.model] === 'object');
  }
});
test('Split: members are byte-identical to the corresponding bundle payloads (no divergence)', () => {
  const members = buildOscalMemberDocuments(MODEL, META);
  const b = buildOscalBundle(MODEL, META)['oscal-bundle'];
  for (const m of members) {
    assert.equal(
      JSON.stringify(m.doc[m.model]),
      JSON.stringify(b[m.model]),
      `${m.model} split == bundle payload`,
    );
  }
});
test('Split: a fully-done model yields no POA&M member', () => {
  const doneRows = MODEL.requirementRows.map((r) => ({
    ...r,
    checked: true,
    complete: true,
    attestationStatus: 'attested',
    attestationCurrent: true,
  }));
  const members = buildOscalMemberDocuments({ ...MODEL, requirementRows: doneRows }, META);
  assert.deepEqual(
    members.map((m) => m.model),
    ['catalog', 'component-definition', 'assessment-results'],
  );
});
test('Split: two builds are byte-identical (deterministic)', () => {
  assert.equal(
    JSON.stringify(buildOscalMemberDocuments(MODEL, META)),
    JSON.stringify(buildOscalMemberDocuments(MODEL, META)),
  );
});

// ── Whole-document determinism (spec section 3) ─────────────────────────────────
test('OSCAL: two builds of the whole document are byte-identical', () => {
  assert.equal(
    JSON.stringify(buildOscalComponentDefinition(MODEL, META)),
    JSON.stringify(buildOscalComponentDefinition(MODEL, META)),
  );
});

test('Annex IV: two builds of the whole document are byte-identical', () => {
  assert.equal(
    JSON.stringify(buildAnnexIvDocument(MODEL, META)),
    JSON.stringify(buildAnnexIvDocument(MODEL, META)),
  );
});

test('Annex IV: core obligations that apply from a later date are captured, not missing', () => {
  const scheduled = {
    ...MODEL,
    requirementRows: REQUIREMENT_ROWS.map((row) => ({
      ...row,
      completionLayer: 'future-readiness',
      provisionApplicableFrom: '2027-12-02',
    })),
  };
  const doc = buildAnnexIvDocument(scheduled, META);
  const ids = doc.integrity.findings.map((finding) => finding.id);
  assert.ok(!ids.includes('AIAC-C2'), 'captured obligations must not be reported as missing');
  assert.ok(!ids.includes('AIAC-C8'), 'conformity is not overdue before the duties apply');
  assert.notEqual(doc.integrity.status, 'blocking');
  assert.notEqual(doc.readiness.level, 'blocked');
  assert.ok(doc.planningContext.futureReadiness.count > 0);
  const notes = doc.sections.flatMap((section) => section.notes);
  assert.ok(!notes.some((note) => /Contradiction|Widerspruch/.test(note)));
  assert.ok(notes.some((note) => /apply from a later date|erst ab einem späteren/.test(note)));

  // Without any captured obligation the contradiction is still reported.
  const missing = buildAnnexIvDocument({ ...MODEL, requirementRows: [] }, META);
  assert.ok(missing.integrity.findings.some((finding) => finding.id === 'AIAC-C2'));
  assert.equal(missing.readiness.level, 'blocked');
});

console.log(`\n${passed}/${passed + failed} passed`);
process.exit(failed ? 1 : 0);
