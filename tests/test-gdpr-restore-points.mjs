#!/usr/bin/env node
/**
 * Restore points of the GDPR Check are part of the assessment: they are written to the browser
 * cells, come back with the project file, the full state export and the assessment package, and
 * stay out of reports. Their number and size are limited; states without restore points stay as
 * they are.
 *
 * Usage: node tests/test-gdpr-restore-points.mjs
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { registerHooks } from 'node:module';

// The interface modules import catalogue data as plain JSON, as the bundler reads it.
registerHooks({
  load: (url, context, next) =>
    next(url, url.endsWith('.json') ? { ...context, importAttributes: { type: 'json' } } : context),
});

const {
  GDPR_RESTORE_POINTS_MAX_CHARS,
  GDPR_RESTORE_POINT_MAX,
  normalizeGdprRestorePoints,
  withGdprRestorePoint,
} = await import('../src/core/gdpr-restore-points.js');
const { GDPR_STORAGE_KEY, normalizeGdprState } = await import('../src/core/dsgvo-state.js');
const { cellsOf } = await import('../src/ui-v2/lib/release-backend.js');
const { emptyDoc, store } = await import('../src/ui-v2/lib/store.js');
const Gdpr = await import('../src/ui-v2/modules/dsgvo/actions.js');
const { backups, createBackup, resetAssessment, restoreBackup, applyImport } = Gdpr;
const { rejectMeasure } = await import('../src/ui-v2/modules/kivo/runtime.js');
const { projectCustomerAssessmentJson } =
  await import('../src/export/customer-json-projection.js');
const { repairImportedValues } = await import('../src/core/import/import-value-check.js');
const { assessmentContentSlices } = await import('../src/core/combined-assessment-contract.js');

const STATE = {
  sectionAnswers: { scope: { 'scope-1': 'yes' }, rechtsgrund: { 'rechtsgrund-1-li-check': ['a'] } },
  answers: { 'scope-1': 'yes' },
  comments: { 'scope-1': 'Comment' },
  currentSection: 2,
};

function open(gdpr) {
  store.replaceDoc({ ...emptyDoc(), ...(gdpr ? { gdpr } : {}) });
}
const reload = () => {
  const cell = cellsOf(store.doc).find((entry) => entry.key === GDPR_STORAGE_KEY);
  open(JSON.parse(cell.value));
};

test('reset: the answers are kept in the document, survive a reload and can be restored', () => {
  open(structuredClone(STATE));
  resetAssessment();
  assert.deepEqual(store.doc.gdpr.answers, {});
  reload();
  assert.equal(backups().length, 1);
  assert.equal(backups()[0].reason, 'reset');
  assert.equal(restoreBackup(0), true);
  assert.deepEqual(store.doc.gdpr.sectionAnswers, STATE.sectionAnswers);
  assert.equal(store.doc.gdpr.answers['scope-1'], 'yes');
  assert.deepEqual(store.doc.gdpr.comments, STATE.comments);
  reload();
  assert.equal(backups().length, 1, 'restoring keeps the list');
});

test('answers, comments and import keep the restore points', () => {
  open(structuredClone(STATE));
  createBackup('manual');
  Gdpr.setAnswer('scope-2', 'yes');
  Gdpr.setComment('scope-2', 'x');
  assert.equal(backups().length, 1);
  assert.equal(applyImport({ gdpr: { sectionAnswers: { scope: { 'scope-1': 'no' } } } }), true);
  assert.deepEqual(
    backups().map((point) => point.reason),
    ['pre-import', 'manual'],
  );
  assert.equal(backups()[0].gdpr.sectionAnswers.scope['scope-2'], 'yes');
});

test('an empty state adds no restore point on reset and import', () => {
  open();
  resetAssessment();
  assert.equal(applyImport({ gdpr: { sectionAnswers: {} } }), false);
  assert.equal(backups().length, 0);
  assert.ok(!('restorePoints' in store.doc.gdpr));
});

test('restore points belong to their assessment', () => {
  open(structuredClone(STATE));
  createBackup('manual');
  const first = structuredClone(store.doc);
  open();
  assert.equal(backups().length, 0);
  open(first.gdpr);
  assert.equal(backups().length, 1);
});

test('number and size are limited, the newest point stays', () => {
  let state = structuredClone(STATE);
  for (let i = 0; i < GDPR_RESTORE_POINT_MAX + 3; i += 1)
    state = {
      ...state,
      restorePoints: withGdprRestorePoint(
        { ...state, currentSection: i },
        'manual',
        new Date(Date.UTC(2026, 0, i + 1)).toISOString(),
      ),
    };
  assert.equal(state.restorePoints.length, GDPR_RESTORE_POINT_MAX);
  assert.equal(state.restorePoints[0].gdpr.currentSection, GDPR_RESTORE_POINT_MAX + 2);
  assert.ok(
    state.restorePoints.every((point) => !('restorePoints' in point.gdpr)),
    'points are not nested',
  );
  const big = (n) => ({ ...STATE, comments: { 'scope-1': 'x'.repeat(n) } });
  let points = [];
  for (let i = 0; i < 4; i += 1)
    points = withGdprRestorePoint({ ...big(100_000), restorePoints: points }, 'manual');
  assert.ok(JSON.stringify(points).length <= GDPR_RESTORE_POINTS_MAX_CHARS);
  assert.equal(points.length, 2);
  assert.equal(withGdprRestorePoint(big(GDPR_RESTORE_POINTS_MAX_CHARS), 'manual').length, 1);
});

test('states without restore points and unreadable entries', () => {
  assert.deepEqual(normalizeGdprRestorePoints(undefined), []);
  assert.ok(!('restorePoints' in normalizeGdprState(STATE)));
  assert.ok(!('restorePoints' in normalizeGdprState({ ...STATE, restorePoints: 'x' })));
  const readable = { at: '2026-12-01T00:00:00.000Z', reason: 'manual', gdpr: STATE };
  assert.equal(
    normalizeGdprRestorePoints([null, { at: 'x' }, { at: readable.at }, readable]).length,
    1,
  );
});

test('an unreadable answer inside a restore point is dropped on import, the open state is kept', () => {
  const doc = {
    gdpr: {
      sectionAnswers: { scope: { 'scope-1': 'yes' } },
      restorePoints: [
        {
          at: '2026-12-01T00:00:00.000Z',
          reason: 'manual',
          gdpr: { sectionAnswers: { scope: { 'scope-1': 'maybe', 'scope-2': 'no' } } },
        },
      ],
    },
  };
  assert.deepEqual(repairImportedValues(doc), []);
  assert.deepEqual(doc.gdpr.restorePoints[0].gdpr.sectionAnswers.scope, { 'scope-2': 'no' });
  assert.deepEqual(doc.gdpr.sectionAnswers.scope, { 'scope-1': 'yes' });
});

test('restore points count as content and stay out of reports', () => {
  const gdpr = { answers: {}, restorePoints: withGdprRestorePoint(STATE, 'reset') };
  assert.equal(assessmentContentSlices({ gdpr }).gdpr, true);
  assert.ok(!('restorePoints' in projectCustomerAssessmentJson({ gdpr }).gdpr));
});

test('rejecting a measure from the checks writes a transition with its reason', () => {
  for (const reject of [
    (id) => Gdpr.rejectMeasure(id, 'Checkpoint'),
    (id) => rejectMeasure(store, id, 'Reason'),
  ]) {
    store.replaceDoc({
      ...emptyDoc(),
      measures: { schemaVersion: 1, idCounter: 1, items: [{ id: 'MSR-001', status: 'open' }] },
    });
    reject('MSR-001');
    const [measure] = store.doc.measures.items;
    assert.equal(measure.status, 'rejected');
    const entry = measure.history.at(-1);
    assert.equal(entry.type, 'transition');
    assert.equal(entry.from, 'open');
    assert.equal(entry.to, 'rejected');
    assert.ok(entry.note);
    assert.ok(entry.at);
  }
});
