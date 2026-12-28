#!/usr/bin/env node
// Field-mapped export: a missing value stays missing in a number column. It is neither written as 0
// nor accepted for a required column.
import assert from 'node:assert/strict';
import {
  TRANSFORMS,
  buildMappedTable,
  validateMappingProfile,
} from '../src/export/mapping-profile-engine.js';

const PRIORITY = { op: 'mapValue', arg: '{"low":1,"medium":2,"high":3}' };
const profile = (required, pipeline) => {
  const { ok, errors, normalized } = validateMappingProfile({
    schemaVersion: '1.0',
    profileId: 'priority',
    label: 'Priority',
    module: 'measures',
    targetKind: 'csv',
    targetSchema: [
      { name: 'id', type: 'string' },
      { name: 'priority', type: 'number', required },
    ],
    bindings: {
      id: { from: 'field', source: 'item.id' },
      priority: { from: 'field', source: 'item.priority', pipeline },
    },
  });
  assert.ok(ok, errors.join('\n'));
  return normalized;
};
const model = {
  measureItems: [
    { id: 'A', priority: 'high' },
    { id: 'B', priority: '' },
    { id: 'C', priority: null },
    { id: 'D', priority: '  ' },
    { id: 'E', priority: '0' },
  ],
};
for (const pipeline of [[PRIORITY], [PRIORITY, { op: 'toNumber' }]]) {
  const { rows } = buildMappedTable(profile(false, pipeline), model);
  assert.deepEqual(rows.map((row) => row.priority), [3, null, null, null, 0]);
  assert.throws(
    () => buildMappedTable(profile(true, pipeline), model, {}, { strict: true }),
    (error) => /required/i.test(error.message),
  );
}
assert.equal(TRANSFORMS.toNumber.apply('12.5'), 12.5);
assert.equal(TRANSFORMS.toNumber.apply(0), 0);
console.log('Missing numbers of the field-mapped export: ok');
