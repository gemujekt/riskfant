import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { isCalendarDate } from '../src/schema.js';
import { assess, loadCatalog, systemSchema, reportSchema, parseSystemText } from '../src/index.js';
import { compileSchema } from '../src/schema.js';
import { DEFAULT_CATALOG_PATH } from '../src/catalog.js';

const idx = loadCatalog();
const ajv = new Ajv2020({ allErrors: true, strict: false, formats: { date: isCalendarDate } });
const ajvReport = ajv.compile(reportSchema());
const ownReport = compileSchema(reportSchema());
const ajvSystem = ajv.compile(systemSchema());

const base = () => ({
  riskfant: 1,
  system: { id: 'demo', name: 'Demo' },
  profile: { arch: ['rag'], users: ['employees'], roles: ['deployer'] },
  protectionNeed: 2,
  policy: { failOn: 'high', unassessed: 'ignore' },
  threats: {},
});

function run(system, opts) {
  const r = assess(idx, system, { date: '2026-12-01', ...opts });
  assert.equal(ajvReport(r), true, JSON.stringify(ajvReport.errors?.slice(0, 3)));
  assert.deepEqual(ownReport(r).errors, []);
  return r;
}
const rules = (r) => r.findings.map((f) => `${f.level}:${f.ruleId}:${f.threatId ?? ''}`);

test('residual risk below the threshold passes', () => {
  const s = base();
  s.threats['T-009'] = {
    inherent: { likelihood: 3, exploitability: 3 },
    residual: { likelihood: 1, exploitability: 1 },
  };
  const r = run(s);
  assert.equal(r.status, 'passed');
  assert.equal(r.exitCode, 0);
  const row = r.threats.find((t) => t.threatId === 'T-009');
  assert.equal(row.inherent.score, 8);
  assert.equal(row.inherent.band, 'medium');
  assert.equal(row.residual.score, 4);
  assert.equal(row.residual.band, 'low');
});

test('residual risk at the threshold fails with exit code 1', () => {
  const s = base();
  s.threats['T-009'] = {
    inherent: { likelihood: 4, exploitability: 4 },
    residual: { likelihood: 4, exploitability: 3 },
  };
  const r = run(s);
  assert.equal(r.status, 'failed');
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rules(r), ['error:threshold-exceeded:T-009']);
  assert.equal(run(s, { policy: { failOn: 'critical' } }).status, 'passed');
  assert.equal(run(s, { policy: { failOn: 'medium' } }).status, 'failed');
  assert.equal(run(s, { policy: { failOn: 'none' } }).status, 'passed');
});

test('maxScore applies on top of the band threshold', () => {
  const s = base();
  s.threats['T-009'] = {
    inherent: { likelihood: 3, exploitability: 3 },
    residual: { likelihood: 2, exploitability: 2 },
  };
  assert.equal(run(s).status, 'passed');
  const r = run(s, { policy: { maxScore: 5 } });
  assert.deepEqual(rules(r), ['error:score-exceeded:T-009']);
});

test('missing residual counts the inherent risk and warns', () => {
  const s = base();
  s.threats['T-009'] = { inherent: { likelihood: 4, exploitability: 3 } };
  const r = run(s);
  assert.deepEqual(rules(r), ['error:threshold-exceeded:T-009', 'warning:residual-missing:T-009']);
  assert.equal(r.threats.find((t) => t.threatId === 'T-009').residual.derived, true);
});

test('unassessed recommended threats: fail, warn, ignore', () => {
  const s = base();
  delete s.policy.unassessed; // default fail
  const failed = run(s);
  assert.equal(failed.status, 'failed');
  assert.equal(failed.summary.unassessed, failed.summary.recommended);
  assert.ok(failed.findings.every((f) => f.ruleId === 'unassessed' && f.level === 'error'));
  const warned = run(s, { policy: { unassessed: 'warn' } });
  assert.equal(warned.status, 'passed');
  assert.ok(warned.findings.every((f) => f.level === 'warning'));
  assert.equal(run(s, { policy: { unassessed: 'ignore' } }).findings.length, 0);
});

test('not relevant needs a justification', () => {
  const s = base();
  s.threats['T-046'] = { relevant: false };
  assert.deepEqual(rules(run(s)), ['error:missing-justification:T-046']);
  s.threats['T-046'].justification = 'Kein dauerhaftes Gedächtnis.';
  const r = run(s);
  assert.equal(r.status, 'passed');
  assert.equal(r.threats.find((t) => t.threatId === 'T-046').status, 'not-relevant');
});

test('risk acceptance holds until its date, then fails again', () => {
  const s = base();
  s.threats['T-009'] = {
    inherent: { likelihood: 4, exploitability: 4 },
    residual: { likelihood: 4, exploitability: 4 },
    acceptedUntil: '2026-12-31',
  };
  const ok = run(s);
  assert.equal(ok.status, 'passed');
  assert.deepEqual(rules(ok), ['note:risk-accepted:T-009']);
  assert.equal(ok.evaluationDate, '2026-12-01');
  const late = run(s, { date: '2027-01-01' });
  assert.deepEqual(rules(late), [
    'error:threshold-exceeded:T-009',
    'warning:acceptance-expired:T-009',
  ]);
});

test('protection need per threat overrides the system value', () => {
  const s = base();
  s.threats['T-012'] = { inherent: { likelihood: 2, exploitability: 2 }, protectionNeed: 0 };
  assert.equal(run(s).threats.find((t) => t.threatId === 'T-012').inherent.score, 4);
  delete s.protectionNeed;
  delete s.threats['T-012'].protectionNeed;
  assert.deepEqual(rules(run(s)), ['error:missing-protection-need:T-012']);
});

test('input errors give status invalid and exit code 2', () => {
  const cases = [
    [(s) => (s.threats['T-999'] = { relevant: false, justification: 'x' }), 'unknown-threat'],
    [
      (s) =>
        (s.threats['T-009'] = {
          inherent: { likelihood: 1, exploitability: 1 },
          mitigations: { 'T-009.mit.99': 'implemented' },
        }),
      'unknown-mitigation',
    ],
    [
      (s) =>
        (s.threats['T-009'] = {
          inherent: { likelihood: 1, exploitability: 1 },
          mitigations: { 'T-010.mit.1': 'implemented' },
        }),
      'foreign-mitigation',
    ],
    [
      (s) => (s.threats['T-009'] = { residual: { likelihood: 1, exploitability: 1 } }),
      'missing-inherent',
    ],
    [(s) => (s.profile.arch = ['quantum']), 'unknown-profile-option'],
    [(s) => (s.profile = {}), 'no-profile'],
    [(s) => (s.policy.minCatalogVersion = '2099.01.01.1'), 'catalog-too-old'],
    [
      (s) => (s.threats['T-009'] = { inherent: { likelihood: 7, exploitability: 1 } }),
      'schema-violation',
    ],
    [(s) => (s.extra = true), 'schema-violation'],
  ];
  for (const [mutate, ruleId] of cases) {
    const s = base();
    mutate(s);
    const r = run(s);
    assert.equal(r.status, 'invalid', ruleId);
    assert.equal(r.exitCode, 2);
    assert.ok(
      r.errors.some((e) => e.ruleId === ruleId),
      `${ruleId}: ${JSON.stringify(r.errors)}`,
    );
  }
});

test('retired catalogue threats are accepted with a warning naming the successor', () => {
  const own = JSON.parse(readFileSync(DEFAULT_CATALOG_PATH, 'utf8'));
  Object.assign(
    own.threats.find((t) => t.id === 'T-079'),
    { status: 'retired', successors: ['T-006'] },
  );
  const path = join(mkdtempSync(join(tmpdir(), 'riskfant-assess-')), 'catalog.json');
  writeFileSync(path, JSON.stringify(own));
  const s = base();
  s.threats['T-079'] = { relevant: false, justification: 'Merged into T-006' };
  const r = assess(loadCatalog(path), s, { date: '2026-12-01' });
  assert.equal(ajvReport(r), true, JSON.stringify(ajvReport.errors?.slice(0, 3)));
  const f = r.findings.find((x) => x.ruleId === 'retired-threat');
  assert.ok(f && f.message.includes('T-006'));
});

test('report is deterministic and bilingual', () => {
  const s = base();
  s.threats['T-009'] = {
    inherent: { likelihood: 4, exploitability: 4 },
    residual: { likelihood: 4, exploitability: 3 },
  };
  assert.equal(JSON.stringify(run(s)), JSON.stringify(run(s)));
  const en = run(s, { lang: 'en' });
  assert.match(en.findings[0].message, /Residual risk High/);
  assert.match(run(s, { lang: 'de' }).findings[0].message, /Restrisiko Hoch/);
  assert.match(run(s).findings[0].message, /Residual risk High/);
});

test('examples conform to the system schema (Ajv) and parse from YAML', async () => {
  const { readFileSync } = await import('node:fs');
  for (const name of ['hr-wissensassistent', 'kundenservice-assistent', 'hr-knowledge-assistant', 'customer-service-assistant']) {
    const text = readFileSync(
      new URL(`../examples/${name}/riskfant.yaml`, import.meta.url),
      'utf8',
    );
    const { data } = parseSystemText(text);
    assert.equal(ajvSystem(data), true, `${name}: ${JSON.stringify(ajvSystem.errors)}`);
  }
});

test('YAML hardening: duplicate keys and aliases are rejected', () => {
  assert.throws(() => parseSystemText('riskfant: 1\nriskfant: 1\n'), /unique|duplicate/i);
  assert.throws(() => parseSystemText('a: &x [1]\nb: *x\n'), /alias/i);
});
