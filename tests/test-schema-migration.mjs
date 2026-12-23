/**
 * @file tests/test-schema-migration.mjs
 * Unit gate for the schema version helpers and the combined-assessment
 * version guard that consumes them. Plain Node.
 */
import assert from 'node:assert/strict';
import { parseSchemaVersion, compareSchemaVersion } from '../src/core/schema-migration.js';
import {
  combinedAssessmentReaderEnvelope,
  validateCombinedAssessmentPayload,
} from '../src/core/combined-assessment-contract.js';
import {
  COMBINED_ASSESSMENT_EXPORT_TYPE,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
} from '../src/contracts.js';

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

// ── Version parsing / comparison ──────────────────────────────────────────────
test('parseSchemaVersion handles strings, numbers, prefixes, and blanks', () => {
  assert.deepEqual(parseSchemaVersion('1.0'), { major: 1, minor: 0 });
  assert.deepEqual(parseSchemaVersion('2.3'), { major: 2, minor: 3 });
  assert.deepEqual(parseSchemaVersion(1), { major: 1, minor: 0 });
  assert.deepEqual(parseSchemaVersion('eu-ai-act-state/v2'), { major: 2, minor: 0 });
  assert.equal(parseSchemaVersion(''), null);
  assert.equal(parseSchemaVersion(null), null);
});

test('compareSchemaVersion orders by major then minor', () => {
  assert.equal(compareSchemaVersion(parseSchemaVersion('1.0'), parseSchemaVersion('2.0')), -1);
  assert.equal(compareSchemaVersion(parseSchemaVersion('2.0'), parseSchemaVersion('1.9')), 1);
  assert.equal(compareSchemaVersion(parseSchemaVersion('1.1'), parseSchemaVersion('1.1')), 0);
});

// ── Combined-assessment version guard ─────────────────────────────────────────
// Every versioned payload declares its reader requirements; readers accept
// exactly COMBINED_ASSESSMENT_SCHEMA_VERSION.
function combined(schemaVersion) {
  return validateCombinedAssessmentPayload({
    exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
    schemaVersion,
    ...combinedAssessmentReaderEnvelope(),
    system: { name: 'x' },
  });
}
const current = parseSchemaVersion(COMBINED_ASSESSMENT_SCHEMA_VERSION);

test('the current combined schema validates with no version warning', () => {
  const r = combined(COMBINED_ASSESSMENT_SCHEMA_VERSION);
  assert.equal(r.valid, true, JSON.stringify(r.errors));
  assert.deepEqual(r.warnings, []);
});

test('a newer major or minor combined schema is rejected as a future version', () => {
  for (const newer of [`${current.major + 1}.0`, `${current.major}.${current.minor + 1}`]) {
    const r = combined(newer);
    assert.equal(r.valid, false, newer);
    assert.equal(r.primaryCode, 'unsupported-future-version', newer);
  }
});

test('an older combined schema is rejected as unsupported', () => {
  for (const older of ['0.9', '0.1']) {
    const r = combined(older);
    assert.equal(r.valid, false, older);
    assert.equal(r.primaryCode, 'schema-invalid', older);
  }
});

test('a versioned payload without reader requirements is rejected', () => {
  const r = validateCombinedAssessmentPayload({
    exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    system: { name: 'x' },
  });
  assert.equal(r.valid, false);
  assert.equal(r.primaryCode, 'schema-invalid');
});

console.log(`\n${passed}/${passed + failed} passed`);
if (failed > 0) process.exit(1);
