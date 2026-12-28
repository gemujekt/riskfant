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
import { IN_APP_REPO, REPO } from './helpers.mjs';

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
  assert.deepEqual(rules(r), [
    'error:threshold-exceeded:T-009',
    'warning:residual-reduced-without-mitigation:T-009',
  ]);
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
  assert.deepEqual(rules(r), [
    'error:score-exceeded:T-009',
    'warning:residual-reduced-without-mitigation:T-009',
  ]);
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

test('a policy value that does not exist is refused, it never switches a check off', () => {
  for (const field of ['failOn', 'unassessed', 'missingJustification'])
    for (const value of ['', 'x', null])
      assert.throws(
        () => assess(idx, base(), { policy: { [field]: value } }),
        new RegExp(`policy\\.${field} must be one of`),
        `${field}: ${JSON.stringify(value)}`,
      );
  assert.equal(run(base(), { policy: { failOn: undefined, maxScore: null } }).status, 'passed');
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

test('white space is no justification', () => {
  const s = base();
  s.threats['T-046'] = { relevant: false, justification: ' \n' };
  const zero = { likelihood: 0, exploitability: 0 };
  s.threats['T-009'] = { inherent: zero, residual: zero, justification: '\t' };
  const r = run(s);
  assert.equal(r.exitCode, 1);
  assert.deepEqual(rules(r), [
    'error:missing-justification:T-046',
    'warning:placeholder-values:T-009',
  ]);
});

test('risk values of a threat that is not relevant are pointed out, not failed', () => {
  const s = base();
  s.threats['T-046'] = { relevant: false, justification: 'No memory.' };
  for (const values of [
    { inherent: { likelihood: 4, exploitability: 4 } },
    { residual: { likelihood: 4, exploitability: 4 } },
    { protectionNeed: 3 },
  ]) {
    s.threats['T-046'] = { relevant: false, justification: 'No memory.', ...values };
    const r = run(s);
    assert.equal(r.status, 'passed');
    assert.deepEqual(rules(r), ['warning:not-relevant-with-values:T-046']);
  }
});

const reduced = (extra = {}) => ({
  inherent: { likelihood: 4, exploitability: 4 },
  residual: { likelihood: 1, exploitability: 1 },
  ...extra,
});

test('a residual risk reduced without an implemented mitigation is pointed out, not failed', () => {
  const planned = 'warning:residual-reduced-only-planned:T-009';
  const without = 'warning:residual-reduced-without-mitigation:T-009';
  for (const [entry, expected] of [
    [reduced({ mitigations: { 'T-009.mit.1': 'planned' } }), [planned]],
    [reduced({ mitigations: { 'T-009.mit.1': 'planned' }, justification: 'Planned.' }), [planned]],
    [reduced(), [without]],
    [reduced({ mitigations: { 'T-009.mit.1': 'open', 'T-009.mit.2': 'not-applicable' } }), [without]],
    [reduced({ justification: ' ' }), [without]],
    // The file names mitigations of the catalogue only; an own one is stated in the justification.
    [reduced({ justification: 'Own filter in front of the model.' }), []],
    [reduced({ mitigations: { 'T-009.mit.1': 'planned', 'T-009.mit.2': 'implemented' } }), []],
    [{ ...reduced(), residual: { likelihood: 4, exploitability: 4 } }, ['error:threshold-exceeded:T-009']],
  ]) {
    const s = base();
    s.threats['T-009'] = entry;
    const r = run(s);
    assert.deepEqual(rules(r), expected, JSON.stringify(entry));
    assert.equal(r.exitCode, expected[0]?.startsWith('error') ? 1 : 0);
  }
});

test(
  'reductions without an implemented mitigation: same finding as in the application',
  { skip: !IN_APP_REPO },
  async () => {
    const { detectNettoPlausibilityFindings } = await import(
      join(REPO, 'src/measures/netto-plausibility.js')
    );
    const RULE = {
      netto_reduced_only_planned: 'residual-reduced-only-planned',
      netto_reduced_without_measure: 'residual-reduced-without-mitigation',
    };
    const ITEM = { implemented: 'done', planned: 'open' };
    for (const residual of [0, 3, 4])
      for (const first of ['implemented', 'planned', null])
        for (const second of ['implemented', 'planned', null]) {
          const statuses = [first, second];
          const s = base();
          s.policy.failOn = 'none';
          s.threats['T-009'] = {
            inherent: { likelihood: 3, exploitability: 3 },
            residual: { likelihood: residual, exploitability: 3 },
            mitigations: Object.fromEntries(
              statuses.flatMap((status, i) => (status ? [[`T-009.mit.${i + 1}`, status]] : [])),
            ),
          };
          const theirs = detectNettoPlausibilityFindings(
            [
              {
                threatId: 9,
                inherentScore: 8,
                residualScore: 5 + residual,
                plannedItems: statuses.filter(Boolean).map((x) => ({ text: 'x', status: ITEM[x] })),
              },
            ],
            [],
          ).map((f) => RULE[f.type]);
          const mine = run(s)
            .findings.map((f) => f.ruleId)
            .filter((id) => Object.values(RULE).includes(id));
          assert.deepEqual(mine, theirs, `${residual} ${statuses}`);
        }
  },
);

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

test('the commented example in the documentation equals the example file', { skip: !IN_APP_REPO }, () => {
  const section = readFileSync(join(REPO, 'docs/AUTOMATION.md'), 'utf8').split('### Commented example')[1];
  const [, path] = /From `(open-core\/examples\/[\w./-]+)`/.exec(section);
  const [, text] = /```yaml\n([\s\S]*?)```/.exec(section);
  assert.deepEqual(
    parseSystemText(text).data,
    parseSystemText(readFileSync(join(REPO, path), 'utf8')).data,
  );
});

test('YAML hardening: duplicate keys and aliases are rejected', () => {
  assert.throws(() => parseSystemText('riskfant: 1\nriskfant: 1\n'), /unique|duplicate/i);
  assert.throws(() => parseSystemText('a: &x [1]\nb: *x\n'), /alias/i);
});
