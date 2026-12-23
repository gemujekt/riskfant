#!/usr/bin/env node
// Project file (rkf-project) format version: the writer stamps schema 1.0.0,
// a written file round-trips through prepare/restore, and every other schema
// version is rejected through the regular validation and compatibility path.
//
// Run: node tests/test-project-file-version.mjs
import assert from 'node:assert/strict';

import {
  RKF_PROJECT_SCHEMA_VERSION,
  buildRkfProjectFile,
  checkRkfProjectCompatibility,
  prepareRkfProjectImport,
  serializeRkfProjectFile,
  validateRkfProjectFile,
} from '../src/core/project-file.js';

console.log('Project file version');

const context = {
  catalog: {
    id: 'test-catalog',
    version: '2026.01.01.1',
    fingerprint: 'test-fingerprint',
    threats: [{ id: 'T-001', number: 1, recommendedMitigations: [] }],
  },
  riskModel: {
    id: 'riskfant-default',
    version: '1.0',
    schemaVersion: '1.0',
    canonicalHash: `sha256:${'a'.repeat(64)}`,
  },
};

const combinedState = {
  docVersion: 'v1.0',
  system: { name: 'Version test' },
  project: { name: 'Version test', assessmentUid: 'ASMT-0123456789AB' },
  versioning: { major: 1, minor: 0, history: [] },
  assessments: {},
  customThreats: [],
  massnTrack: [],
  gdpr: {},
  fria: {},
  evidence: {},
};

async function writtenFile() {
  return buildRkfProjectFile(combinedState, {
    ...context,
    appVersion: '1.0.0',
    exportedAt: '2026-01-02T10:00:00.000Z',
  });
}

{
  const file = await writtenFile();
  assert.equal(RKF_PROJECT_SCHEMA_VERSION, '1.0.0');
  assert.equal(file.schemaVersion, '1.0.0');
  assert.equal(file.minReaderVersion, '1.0.0');
  const validation = validateRkfProjectFile(file);
  assert.equal(validation.valid, true, JSON.stringify(validation.errors));
  const prepared = await prepareRkfProjectImport(serializeRkfProjectFile(file), context);
  assert.equal(prepared.ok, true, JSON.stringify(prepared.errors));
  assert.equal(prepared.compatibility.schemaCompatibility.supported, true);
  assert.equal(prepared.restorePayload.project.assessmentUid, 'ASMT-0123456789AB');
  assert.equal(prepared.restorePayload.system.name, 'Version test');
  console.log('  ok export and import round trip at schema 1.0.0');
}

{
  // Optional parts (system profile, measure register, GDPR completion) keep
  // schema 1.0.0.
  const systemProfile = {
    schemaVersion: 1,
    rulesVersion: 'r1',
    arch: ['rag'],
    purpose: [],
    users: ['employees'],
    roles: [],
    phase: [],
    origin: 'user',
  };
  const file = await buildRkfProjectFile(
    {
      ...combinedState,
      project: { ...combinedState.project, systemProfile },
      measures: {
        schemaVersion: 1,
        idCounter: 2,
        items: [{ id: 'msr-1', title: 'Access review', status: 'planned', links: [] }],
      },
      gdpr: { finalizedAt: '2026-01-01T09:00:00.000Z', totalScore: 80 },
    },
    { ...context, appVersion: '1.0.0', exportedAt: '2026-01-02T10:00:00.000Z' },
  );
  assert.equal(file.schemaVersion, '1.0.0');
  assert.equal(file.measures.schemaVersion, 1);
  assert.equal(file.gdpr.finalizedAt, '2026-01-01T09:00:00.000Z');
  const prepared = await prepareRkfProjectImport(serializeRkfProjectFile(file), context);
  assert.equal(prepared.ok, true, JSON.stringify(prepared.errors));
  assert.equal(prepared.restorePayload.measures.items[0].title, 'Access review');
  assert.equal(prepared.restorePayload.gdpr.totalScore, 80);
  assert.deepEqual(prepared.restorePayload.project.systemProfile, systemProfile);
  const otherProfile = {
    ...file,
    project: { ...file.project, systemProfile: { ...systemProfile, schemaVersion: 2 } },
  };
  assert.equal(validateRkfProjectFile(otherProfile).valid, false);
  console.log('  ok optional profile, measure register and GDPR completion stay at 1.0.0');
}

{
  // Restore points of the GDPR Check travel with the file; files without them stay readable.
  const point = {
    at: '2026-01-01T09:00:00.000Z',
    reason: 'reset',
    gdpr: {
      sectionAnswers: { scope: { 'scope-1': 'yes' } },
      comments: { 'scope-1': 'Comment' },
      currentSection: 0,
    },
  };
  const options = { ...context, appVersion: '1.0.0', exportedAt: '2026-01-02T10:00:00.000Z' };
  const file = await buildRkfProjectFile(
    { ...combinedState, gdpr: { restorePoints: [point] } },
    options,
  );
  const prepared = await prepareRkfProjectImport(serializeRkfProjectFile(file), context);
  assert.equal(prepared.ok, true, JSON.stringify(prepared.errors));
  assert.deepEqual(prepared.restorePayload.gdpr.restorePoints, [point]);
  assert.ok(!('restorePoints' in (await writtenFile()).gdpr));
  for (const restorePoints of ['x', ['x'], Array(6).fill(point)])
    assert.equal(
      validateRkfProjectFile({ ...file, gdpr: { ...file.gdpr, restorePoints } }).valid,
      false,
    );
  console.log('  ok GDPR restore points round trip');
}

{
  const file = await writtenFile();
  for (const version of ['2.3.0', '2.1.0', '1.1.0', '2.0.0', '1.0', '']) {
    const candidate = { ...file, schemaVersion: version };
    const validation = validateRkfProjectFile(candidate);
    assert.equal(validation.valid, false, `schema ${version} must be rejected`);
    assert.ok(
      validation.errors.some((error) => error.startsWith('Unsupported project schema version')),
      `schema ${version}: ${validation.errors.join(' | ')}`,
    );
    const compatibility = checkRkfProjectCompatibility(candidate, context);
    assert.equal(compatibility.schemaCompatibility.supported, false, version);
    assert.notEqual(compatibility.status, 'compatible', version);
    const prepared = await prepareRkfProjectImport(JSON.stringify(candidate), context);
    assert.equal(prepared.ok, false, `prepare must refuse schema ${version}`);
  }
  const future = checkRkfProjectCompatibility({ ...file, schemaVersion: '2.3.0' }, context);
  assert.equal(future.status, 'futureVersion');
  const older = checkRkfProjectCompatibility({ ...file, schemaVersion: '0.9.0' }, context);
  assert.equal(older.status, 'incompatible');
  console.log('  ok every other schema version is rejected');
}

console.log('\nProject file version passed');
