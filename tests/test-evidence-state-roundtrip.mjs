#!/usr/bin/env node
// The state file of the evidence package can be read back: measures keep links, effectiveness review,
// risk acceptance and catalogue reference, planned measures their control, tracker entries their
// threats. Comments, history, ticket reference and backup points stay out, the file names them and
// the import tells the user.
import assert from 'node:assert/strict';
import test from 'node:test';
import './helpers/interface-modules.mjs';

const { projectCustomerAssessmentJson } =
  await import('../src/export/customer-json-projection.js');
const { normalizeMeasure } = await import('../src/measures/measure-model.js');
const { readCombinedText } = await import('../src/ui-v2/shell/flows.js');
const { emptyDoc } = await import('../src/ui-v2/lib/store.js');
const { COMBINED_ASSESSMENT_EXPORT_TYPE, COMBINED_ASSESSMENT_SCHEMA_VERSION } =
  await import('../src/contracts.js');
const { combinedAssessmentReaderEnvelope } =
  await import('../src/core/combined-assessment-contract.js');

const PROFILE_CONTROL = 'acme.portfolio.control-one';
const measure = (id, fields) => ({
  id,
  title: `Measure ${id}`,
  description: '',
  status: 'open',
  createdAt: '2026-12-01T08:00:00.000Z',
  updatedAt: '2026-12-02T08:00:00.000Z',
  origin: { type: 'manual' },
  links: [],
  comments: [],
  history: [],
  ...fields,
});
const MEASURES = [
  measure('MSR-001', {
    status: 'verified',
    dueDate: '2027-01-29',
    origin: { type: 'threat', catalogMitigationId: 'T-009.mit.1' },
    links: [{ type: 'threat', threatId: 9 }],
    verification: {
      method: 'Sample of 30 cases',
      verifiedBy: 'Reviewer',
      verifiedAt: '2026-12-20',
      result: 'effective',
    },
    comments: [{ id: 'c1', author: 'A', body: 'INTERNAL-COMMENT', createdAt: '2026-12-02' }],
    history: [{ at: '2026-12-01T08:00:00.000Z', type: 'created', note: 'INTERNAL-HISTORY' }],
    external: { system: 'Tracker', number: 'INTERNAL-TICKET', syncStatus: 'linked' },
  }),
  measure('MSR-002', {
    status: 'risk_accepted',
    origin: { type: 'euAiAct' },
    links: [
      { type: 'euAiActObligation', obligationId: 'riskManagement', requirementKey: 'x.y' },
      { type: 'gdprCheckpoint', flagId: 'missing-retention-policy' },
    ],
    riskAcceptance: { acceptedBy: 'Board', reason: 'Acceptable', acceptedAt: '2026-12-21' },
  }),
  measure('MSR-003', { origin: { type: 'threat', catalogMitigationId: PROFILE_CONTROL } }),
];
const state = (extra = {}) => ({
  ...emptyDoc(),
  exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
  schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
  ...combinedAssessmentReaderEnvelope(),
  generator: { name: 'riskfant', version: '1.0.1' },
  assessments: {
    9: {
      relevant: true,
      plannedItems: [
        { source: 'recommended', text: 'Planned', controlId: 'T-009.mit.1', status: 'done' },
        { source: 'custom', text: 'From the profile', controlId: PROFILE_CONTROL },
      ],
    },
  },
  massnTrack: [{ id: 'M1', name: 'Tracked', status: 'offen', threats: [9, 12] }],
  measures: { schemaVersion: 1, idCounter: 3, items: structuredClone(MEASURES) },
  gdpr: { sectionAnswers: {}, answers: {}, comments: {}, restorePoints: [{ at: '2026-12-01' }] },
  ...extra,
});
const read = async (value) => {
  const out = await readCombinedText(JSON.stringify(value));
  assert.equal(out.ok, true, out.msg);
  return out;
};
const PUBLIC = (item) => {
  const { comments: _c, history: _h, external: _e, ...rest } = normalizeMeasure(item);
  return rest;
};

test('measures come back with links, review, acceptance and catalogue reference', async () => {
  const { doc } = await read(projectCustomerAssessmentJson(state(), {
    measureControlIds: new Set([PROFILE_CONTROL]),
    plannedControlIds: new Set([PROFILE_CONTROL]),
  }));
  assert.deepEqual(doc.measures.items.map(PUBLIC), MEASURES.map(PUBLIC));
  assert.deepEqual(
    doc.assessments[9].plannedItems.map((item) => item.controlId),
    ['T-009.mit.1', PROFILE_CONTROL],
  );
  assert.deepEqual(doc.massnTrack[0].threats, [9, 12]);
});

test('internal details, broken links and unverified profile controls stay out', () => {
  const source = state();
  source.measures.items[0].links.push({ type: 'threat', threatId: 'x' }, { type: 'foreign', a: 1 });
  source.measures.items[0].links[0].note = 'INTERNAL-LINK';
  const file = projectCustomerAssessmentJson(source);
  assert.deepEqual(file.measures.items[0].links, [{ type: 'threat', threatId: 9 }]);
  assert.doesNotMatch(JSON.stringify(file), /INTERNAL-|acme\.portfolio/);
  assert.ok(!('restorePoints' in file.gdpr));
});

test('the file names what it leaves out, the import passes it on and stores nothing of it', async () => {
  const file = projectCustomerAssessmentJson(state());
  const parts = [
    'measures.comments',
    'measures.history',
    'measures.external',
    'gdpr.restorePoints',
  ];
  assert.deepEqual(file.generator, { name: 'riskfant', version: '1.0.1', omitted: parts });
  const { omitted, doc } = await read(file);
  assert.deepEqual(omitted, parts);
  assert.ok(!('generator' in doc));

  const plain = state({ measures: { schemaVersion: 1, items: [measure('MSR-001')] }, gdpr: {} });
  assert.deepEqual((await read(projectCustomerAssessmentJson(plain))).omitted, []);
});

test('complete files raise no notice, packages of version 1.0 do', async () => {
  assert.deepEqual((await read(state())).omitted, []);
  const old = state();
  for (const item of old.measures.items)
    for (const key of ['links', 'comments', 'history', 'verification', 'external']) delete item[key];
  assert.equal((await read(old)).omitted[0], 'measures.links');
  const foreign = state({ generator: { omitted: ['measures.comments', '<b>', 7] } });
  assert.deepEqual((await read(foreign)).omitted, ['measures.comments']);
});
