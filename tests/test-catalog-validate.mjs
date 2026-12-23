#!/usr/bin/env node
/**
 * Unit tests for src/data/threats/catalog-validate.js
 *
 * Run:  node tests/test-catalog-validate.mjs
 */
import {
  validateBuiltInCatalogIdentity,
  validateCatalog,
} from '../src/data/threats/catalog-validate.js';
import { createHash } from 'node:crypto';
import fs from 'node:fs';

let pass = 0;
let fail = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    pass++;
    console.log(`  ✓ ${name}`);
  } catch (err) {
    fail++;
    failures.push({ name, err });
    console.log(`  ✗ ${name}\n    ${err.message}`);
  }
}

function assert(cond, msg) {
  if (!cond) throw new Error(msg || 'Assertion failed');
}

function assertEq(a, b, msg) {
  if (a !== b)
    throw new Error(
      `${msg || 'Not equal'}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`,
    );
}

// Load real catalog as baseline "valid" sample
const realCatalog = JSON.parse(fs.readFileSync('src/data/threats/catalog.json', 'utf-8'));

console.log('\n=== validateCatalog unit tests ===\n');

// ---------- Happy path ----------
test('real catalog.json validates successfully', () => {
  const r = validateCatalog(realCatalog);
  assert(r.ok, `expected ok, got errors: ${r.errors.join(', ')}`);
  assertEq(r.value.threats.length, 79, 'threat count');
  assertEq(r.errors.length, 0, 'no errors');
});

test('minimal valid catalog accepted', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'supply-chain',
        riskType: 'tech',
        nameKey: 'threat.T-001.name',
        descKey: 'threat.T-001.desc',
      },
    ],
  });
  assert(r.ok, `expected ok: ${r.errors.join(', ')}`);
});

test('keeps a visible fallback for an unknown explicit nameKey', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'supply-chain',
        riskType: 'tech',
        nameKey: 'vendor.unknown-threat-name',
        descKey: 'vendor.unknown-threat-description',
      },
    ],
  });
  assert(r.ok, `expected ok: ${r.errors.join(', ')}`);
  assertEq(r.value.threats[0].name, 'Threat #1');
});

test('normalizes flat BIML mappings and emits the compatible flat field', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
        biml: 'BIML78 raw:3; BIML-LLM inference:9',
      },
    ],
  });
  assert(r.ok, `expected ok: ${r.errors.join(', ')}`);
  const threat = r.value.threats[0];
  assertEq(threat.mappings.biml.length, 2, 'structured BIML mapping count');
  assertEq(threat.mappings.biml[0], 'BIML78 raw:3');
  assertEq(threat.mappings.biml[1], 'BIML-LLM inference:9');
  assertEq(threat.biml, 'BIML78 raw:3; BIML-LLM inference:9', 'compatible flat BIML field');
});

test('emits a compatible flat BIML field for structured catalog mappings', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
        mappings: { biml: ['BIML78 model:4'] },
      },
    ],
  });
  assert(r.ok, `expected ok: ${r.errors.join(', ')}`);
  assertEq(r.value.threats[0].biml, 'BIML78 model:4');
});

test('accepts the frameworks of reference evidence 4.0 without warnings and without flat fields', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
        mappings: {
          cosai: ['riskPromptInjection'],
          owaspAiExchange: ['2.1'],
          mitAiRisk: ['2.2'],
          etsi: ['5.2.3'],
          gpaiCop: ['Appendix 1.4'],
          dora: ['Article 28'],
          iasr: ['2.1.1'],
          enisa: ['3.2'],
        },
        // A flat field of a new framework is not an accepted flat input.
        dora: 'Article 30',
      },
    ],
  });
  assert(r.ok, `expected ok: ${r.errors.join(', ')}`);
  assertEq(
    r.warnings.filter((warning) => /not a recognised framework/.test(warning)).length,
    0,
    'no unknown-framework warning',
  );
  const threat = r.value.threats[0];
  assertEq(threat.mappings.dora.join('|'), 'Article 28', 'flat dora field is not merged');
  assertEq(threat.mappings.gpaiCop[0], 'Appendix 1.4');
  assertEq(threat.mappings.enisa[0], '3.2');
  assertEq(threat.cosai, undefined, 'no flat cosai field is emitted');
});

// ---------- Hard structural fails ----------
test('rejects non-object input', () => {
  const r = validateCatalog(null);
  assert(!r.ok);
  assert(r.errors.some((e) => /must be a JSON object/i.test(e)));
});

test('rejects array at top level', () => {
  const r = validateCatalog([]);
  assert(!r.ok);
});

test('accepts missing schemaVersion for custom imports', () => {
  const r = validateCatalog({
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok, `expected lenient import: ${r.errors.join(', ')}`);
});

test('rejects missing threats array', () => {
  const r = validateCatalog({ schemaVersion: 2 });
  assert(!r.ok);
  assert(r.errors.some((e) => /threats/.test(e)));
});

test('rejects empty threats array', () => {
  const r = validateCatalog({ schemaVersion: 2, threats: [] });
  assert(!r.ok);
  assert(r.errors.some((e) => /at least one entry/i.test(e)));
});

test('rejects >500 threats', () => {
  const bigThreats = Array.from({ length: 501 }, (_, i) => ({
    id: `T-${String(i + 1).padStart(3, '0')}`,
    number: i + 1,
    phaseId: 'production',
    riskType: 'tech',
    nameKey: `k${i}.name`,
    descKey: `k${i}.desc`,
  }));
  const r = validateCatalog({ schemaVersion: 2, threats: bigThreats });
  assert(!r.ok);
  assert(r.errors.some((e) => /within \[1\.\.500\]|exceeds hard limit of 500/i.test(e)));
});

// ---------- Lenient normalization ----------
test('normalizes invalid id format and preserves externalId', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'X-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].id, 'T-001');
  assertEq(r.value.threats[0].externalId, 'X-001');
  assert(r.warnings.some((e) => /not a riskfant stable id/i.test(e)));
});

test('rejects duplicate ids', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
      {
        id: 'T-001',
        number: 2,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(!r.ok);
  assert(r.errors.some((e) => /duplicated/i.test(e)));
});

test('normalizes duplicate numbers', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
      {
        id: 'T-002',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[1].number, 2);
  assert(r.warnings.some((e) => /number 1 duplicated/i.test(e)));
});

test('defaults invalid phaseId', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'deployment',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].phaseId, 'production');
  assert(r.warnings.some((e) => /phase missing or unknown/i.test(e)));
});

test('defaults invalid riskType', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'human',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].riskType, 'tech');
  assert(r.warnings.some((e) => /riskType\/type missing or unknown/i.test(e)));
});

test('defaults missing nameKey', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: '',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].nameKey, 'threat.T-001.name');
});

test('defaults missing descKey', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: '',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].descKey, 'threat.T-001.desc');
});

test('normalizes invalid number range when stable id is usable', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 0,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].number, 1);
});

// ---------- Warnings ----------
test('warns on unknown framework in mappings (non-strict)', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
        mappings: { customFramework: ['X-1'] },
      },
    ],
  });
  assert(r.ok, 'should still validate');
  assert(r.warnings.some((w) => /customFramework/.test(w)));
});

test('warns on schemaVersion out of range (non-strict)', () => {
  const r = validateCatalog({
    schemaVersion: 5,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assert(r.warnings.some((w) => /schemaVersion 5/.test(w)));
});

test('strict mode promotes warnings to errors', () => {
  const r = validateCatalog(
    {
      schemaVersion: 5,
      threats: [
        {
          id: 'T-001',
          number: 1,
          phaseId: 'production',
          riskType: 'tech',
          nameKey: 'a',
          descKey: 'b',
        },
      ],
    },
    { strict: true },
  );
  assert(!r.ok, 'strict should fail on warnings');
  assert(r.errors.some((e) => /strict:/.test(e)));
});

test('truncates oversized mitigations array (warns)', () => {
  const mits = Array.from({ length: 50 }, (_, i) => ({ id: `m${i}`, labelKey: `mit.${i}` }));
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
        recommendedMitigations: mits,
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].recommendedMitigations.length, 40);
  assert(r.warnings.some((w) => /truncated to 40/i.test(w)));
});

test('normalizes incomplete mitigations so custom catalogs still render', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
        recommendedMitigations: [
          { labelKey: 'valid' },
          null,
          { notLabelKey: 'x' },
          'string instead of object',
        ],
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.threats[0].recommendedMitigations.length, 4, 'all mitigation slots normalized');
  assertEq(r.value.threats[0].recommendedMitigations[1].labelKey, 'threat.T-001.mit.2');
  assertEq(r.value.threats[0].recommendedMitigations[3].label, 'string instead of object');
});

test('hydrates lossy baseCatalog rows back to riskfant i18n keys', () => {
  const r = validateCatalog([
    {
      id: 2,
      stableId: 'T-002',
      number: 2,
      name: 'Threat #2',
      desc: 'threat.T-002.desc',
      phase: 'Supply Chain',
      type: 'Technical',
      mit: ['threat.T-002.mit.1', 'threat.T-002.mit.2'],
    },
  ]);
  assert(r.ok, `expected ok: ${r.errors.join(', ')}`);
  const threat = r.value.threats[0];
  assertEq(threat.id, 'T-002');
  assertEq(threat.nameKey, 'threat.T-002.name');
  assertEq(threat.name, 'Threat #2');
  assertEq(threat.descKey, 'threat.T-002.desc');
  assertEq(threat.recommendedMitigations[0].labelKey, 'threat.T-002.mit.1');
  assertEq(threat.recommendedMitigations[0].label, '');
});

// ---------- Sanitization ----------
test('sanitizes long description (2000 char truncation)', () => {
  const long = 'x'.repeat(5000);
  const r = validateCatalog({
    schemaVersion: 2,
    description: long,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok);
  assertEq(r.value.description.length, 2000);
});

test('strips whitespace on id', () => {
  const r = validateCatalog({
    schemaVersion: 2,
    threats: [
      {
        id: '  T-001  ',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  });
  assert(r.ok, `errors: ${r.errors.join(', ')}`);
  assertEq(r.value.threats[0].id, 'T-001');
});

test('returns new cleaned object (immutable to caller mutation)', () => {
  const input = {
    schemaVersion: 2,
    threats: [
      {
        id: 'T-001',
        number: 1,
        phaseId: 'production',
        riskType: 'tech',
        nameKey: 'a',
        descKey: 'b',
      },
    ],
  };
  const r = validateCatalog(input);
  r.value.threats[0].nameKey = 'MUTATED';
  assertEq(input.threats[0].nameKey, 'a', 'original unchanged');
});

test('built-in catalogue: an unknown evidenceType is reported, the real catalogue is clean', () => {
  assertEq(validateBuiltInCatalogIdentity(realCatalog).length, 0, 'real catalogue errors');
  const typo = JSON.parse(JSON.stringify(realCatalog));
  typo.threats[0].recommendedMitigations[0].evidenceType = 'test-reports';
  const errors = validateBuiltInCatalogIdentity(typo);
  assertEq(errors.length, 1, 'error count');
  assertEq(
    errors[0],
    "threats[0].recommendedMitigations[0].evidenceType 'test-reports' is not a known evidence type.",
    'error text',
  );
});

test('built-in catalogue: an unknown ownerRole or maturityLevel is reported', () => {
  const typo = JSON.parse(JSON.stringify(realCatalog));
  typo.threats[0].recommendedMitigations[0].ownerRole = 'Security';
  typo.threats[0].recommendedMitigations[0].maturityLevel = 'managed-plus';
  assertEq(
    JSON.stringify(validateBuiltInCatalogIdentity(typo)),
    JSON.stringify([
      "threats[0].recommendedMitigations[0].ownerRole 'Security' is not a known owner role.",
      "threats[0].recommendedMitigations[0].maturityLevel 'managed-plus' is not a known maturity level.",
    ]),
    'error texts',
  );
});

// Every further mitigation whose owner role or
// maturity level was derived differently in DE and EN carries the German
// value (German is the leading catalogue language; users see one rating in
// both languages). Both fields are set together. Pinned like the pin below.
const DECISION_R_FIXED_IDS = new Set([
  'T-001.mit.6',
  'T-002.mit.5',
  'T-002.mit.7',
  'T-003.mit.5',
  'T-004.mit.5',
  'T-005.mit.5',
  'T-005.mit.6',
  'T-006.mit.5',
  'T-006.mit.11',
  'T-008.mit.5',
  'T-008.mit.6',
  'T-008.mit.7',
  'T-010.mit.7',
  'T-010.mit.14',
  'T-013.mit.6',
  'T-014.mit.7',
  'T-015.mit.7',
  'T-015.mit.8',
  'T-016.mit.6',
  'T-018.mit.7',
  'T-019.mit.7',
  'T-020.mit.6',
  'T-020.mit.10',
  'T-022.mit.8',
  'T-027.mit.7',
  'T-029.mit.6',
  'T-031.mit.7',
  'T-032.mit.8',
  'T-033.mit.7',
  'T-035.mit.6',
  'T-035.mit.9',
  'T-035.mit.10',
  'T-036.mit.9',
  'T-038.mit.8',
  'T-039.mit.10',
  'T-039.mit.11',
  'T-043.mit.4',
  'T-043.mit.5',
  'T-044.mit.8',
  'T-045.mit.9',
  'T-048.mit.4',
  'T-048.mit.7',
  'T-049.mit.5',
  'T-049.mit.6',
  'T-050.mit.4',
  'T-050.mit.5',
  'T-050.mit.6',
  'T-051.mit.5',
  'T-051.mit.6',
  'T-052.mit.4',
  'T-053.mit.6',
  'T-054.mit.3',
  'T-054.mit.5',
  'T-055.mit.2',
  'T-055.mit.4',
  'T-055.mit.5',
  'T-055.mit.7',
  'T-056.mit.3',
  'T-057.mit.5',
  'T-057.mit.6',
  'T-058.mit.2',
  'T-058.mit.4',
  'T-058.mit.5',
  'T-058.mit.6',
  'T-059.mit.4',
  'T-059.mit.6',
  'T-060.mit.5',
  'T-060.mit.6',
  'T-060.mit.7',
  'T-061.mit.2',
  'T-061.mit.6',
  'T-062.mit.1',
  'T-062.mit.6',
  'T-063.mit.4',
  'T-063.mit.5',
  'T-064.mit.1',
  'T-064.mit.4',
  'T-064.mit.6',
  'T-064.mit.8',
  'T-065.mit.5',
  'T-065.mit.6',
  'T-065.mit.8',
  'T-066.mit.2',
  'T-066.mit.6',
  'T-067.mit.2',
  'T-067.mit.5',
  'T-067.mit.6',
  'T-067.mit.7',
  'T-068.mit.2',
  'T-068.mit.4',
  'T-068.mit.7',
  'T-069.mit.4',
  'T-069.mit.5',
  'T-069.mit.7',
  'T-070.mit.1',
  'T-070.mit.3',
  'T-070.mit.5',
  'T-071.mit.1',
  'T-071.mit.2',
  'T-071.mit.4',
  'T-071.mit.5',
  'T-071.mit.6',
  'T-072.mit.2',
  'T-072.mit.4',
  'T-072.mit.5',
  'T-072.mit.7',
  'T-073.mit.3',
  'T-073.mit.4',
  'T-073.mit.6',
  'T-074.mit.8',
  'T-075.mit.1',
  'T-075.mit.6',
  'T-076.mit.1',
  'T-076.mit.2',
  'T-076.mit.3',
  'T-076.mit.5',
  'T-076.mit.6',
  'T-076.mit.7',
  'T-077.mit.6',
  'T-077.mit.8',
  'T-078.mit.5',
  'T-078.mit.7',
  'T-078.mit.8',
  'T-079.mit.5',
  'T-079.mit.6',
  'T-079.mit.7',
]);

// Owner role and maturity level of the reviewed mitigations
// are fixed at a reviewed state
// (derived from the German label of that state). The pin is
// the sha256 of the sorted [id, ownerRole, maturityLevel] list; changing a
// value needs a new decision.
test('built-in catalogue: fixed owner role and maturity level match the state of 2026-11-09', () => {
  const fixed = [];
  const fixedR = [];
  for (const threat of realCatalog.threats) {
    for (const mitigation of threat.recommendedMitigations || []) {
      const hasOwner = mitigation.ownerRole !== undefined;
      const hasMaturity = mitigation.maturityLevel !== undefined;
      assertEq(hasOwner, hasMaturity, `${mitigation.id} carries both fields or none`);
      if (!hasOwner) continue;
      const row = [mitigation.id, mitigation.ownerRole, mitigation.maturityLevel];
      (DECISION_R_FIXED_IDS.has(mitigation.id) ? fixedR : fixed).push(row);
    }
  }
  const byId = (a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
  fixed.sort(byId);
  fixedR.sort(byId);
  assertEq(fixed.length, 237, 'mitigations with fixed values');
  assertEq(
    createHash('sha256').update(JSON.stringify(fixed)).digest('hex'),
    'bbc7046142246b63fbe00cece150e945921f28b160b9466950f306469f31338c',
    'pinned values of 2026-11-09',
  );
  assertEq(
    fixedR.length,
    DECISION_R_FIXED_IDS.size,
    'decision R: every listed mitigation is fixed',
  );
  assertEq(
    createHash('sha256').update(JSON.stringify(fixedR)).digest('hex'),
    '36155fbd94a5a7c30b6aa217c6bd796b36a4f70fb80ff17c330f86e27c3f79bb',
    'pinned German values of decision R',
  );
});

console.log(`\n${pass}/${pass + fail} passed`);
if (fail > 0) {
  console.log(`\n❌ ${fail} failure(s):`);
  for (const f of failures) console.log(`  - ${f.name}: ${f.err.message}`);
  process.exit(1);
}
process.exit(0);
