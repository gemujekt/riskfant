#!/usr/bin/env node
// An import names every value it cannot read and never keeps such a value in the document.
import assert from 'node:assert/strict';
import { repairImportedValues } from '../src/core/import/import-value-check.js';
import {
  blankEntry,
  withInherentField,
  withRelevant,
  withResidualField,
  withS,
} from '../src/data/threats/state-shape.js';

const rated = () => {
  let entry = withS(withRelevant(blankEntry(), true), 2);
  for (const axis of ['lto', 'vf']) {
    entry = withInherentField(entry, axis, 3);
    entry = withResidualField(entry, axis, 1);
  }
  return { ...entry, begruendung: 'Text' };
};

{
  const doc = {
    assessments: { 1: rated(), 2: withRelevant(blankEntry(), false), 3: blankEntry() },
    gdpr: { answers: { 'scope-1': 'yes' }, sectionAnswers: { scope: { 'scope-1': 'yes' } } },
  };
  const before = structuredClone(doc);
  assert.deepEqual(
    repairImportedValues(doc, [{ title: 'A', status: 'open', dueDate: '2027-01-01' }]),
    [],
  );
  assert.deepEqual(doc, before, 'readable values stay untouched');
}
{
  const changed = rated();
  changed.netto = { lto: 'abc', vf: 99 };
  const unsealed = rated();
  delete unsealed.assessmentState;
  const doc = {
    assessments: { 1: changed, 2: unsealed, 3: { ...rated(), relevant: 'vielleicht' }, 4: 'x' },
    gdpr: {
      answers: { 'scope-1': 'vielleicht', 'scope-2': 'no' },
      sectionAnswers: { scope: { 'scope-1': 'vielleicht' } },
    },
  };
  const issues = repairImportedValues(doc, [
    { title: 'M', status: 'FERTIG', priority: 'mega', dueDate: 'gestern' },
  ]);
  assert.deepEqual(
    issues.map((i) => `${i.kind}:${i.id}`),
    [
      'rating:1',
      'rating:2',
      'relevance:3',
      'rating:4',
      'measure-status:M',
      'measure-priority:M',
      'measure-dueDate:M',
      'gdpr:scope-1',
    ],
  );
  assert.equal(doc.assessments[1].netto.vf, null);
  assert.equal(doc.assessments[1].begruendung, 'Text', 'the text of the entry stays');
  assert.equal(doc.assessments[3].relevant, null);
  assert.equal(doc.assessments[3].brutto.lto, 3, 'a readable rating stays');
  assert.equal(doc.assessments[4], undefined);
  assert.deepEqual(doc.gdpr.answers, { 'scope-2': 'no' });
  assert.deepEqual(doc.gdpr.sectionAnswers, { scope: {} });
}
console.log('Import value check: ok');
