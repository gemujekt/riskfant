import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import Ajv2020 from 'ajv/dist/2020.js';
import { isCalendarDate } from '../src/schema.js';
import { runCli, OPEN_CORE } from './helpers.mjs';
import { reportSchema } from '../src/index.js';

const GREEN = resolve(OPEN_CORE, 'examples/hr-wissensassistent/riskfant.yaml');
const RED = resolve(OPEN_CORE, 'examples/kundenservice-assistent/riskfant.yaml');
const ajvReport = new Ajv2020({ strict: false, formats: { date: isCalendarDate } }).compile(reportSchema());

test('assess: exit code 0 when passed, 1 when the threshold is reached', () => {
  const g = runCli(['assess', GREEN]);
  assert.equal(g.code, 0, g.stderr);
  assert.match(g.stdout, /bestanden/);
  const r = runCli(['assess', RED]);
  assert.equal(r.code, 1);
  assert.match(r.stdout, /nicht bestanden/);
  assert.match(r.stdout, /T-009/);
});

test('assess: command line flags override the file policy', () => {
  assert.equal(runCli(['assess', RED, '--fail-on', 'critical']).code, 0);
  assert.equal(runCli(['assess', GREEN, '--unassessed', 'fail']).code, 1);
  assert.equal(runCli(['assess', GREEN, '--max-score', '4']).code, 1);
});

test('assess: writes json, sarif and markdown reports', () => {
  const dir = mkdtempSync(join(tmpdir(), 'riskfant-cli-'));
  const res = runCli([
    'assess',
    RED,
    '--format',
    'json',
    '--output',
    `sarif=${dir}/r.sarif`,
    '--output',
    `markdown=${dir}/r.md`,
    '--output',
    `json=${dir}/r.json`,
  ]);
  assert.equal(res.code, 1);
  const report = JSON.parse(res.stdout);
  assert.equal(ajvReport(report), true);
  assert.deepEqual(JSON.parse(readFileSync(`${dir}/r.json`, 'utf8')), report);
  const sarif = JSON.parse(readFileSync(`${dir}/r.sarif`, 'utf8'));
  assert.equal(sarif.version, '2.1.0');
  const run = sarif.runs[0];
  assert.equal(run.tool.driver.name, 'riskfant');
  const hit = run.results.find((x) => x.ruleId === 'riskfant/threshold-exceeded');
  assert.equal(hit.level, 'error');
  const lines = readFileSync(RED, 'utf8').split('\n');
  const line = hit.locations[0].physicalLocation.region.startLine;
  assert.match(lines[line - 1], /^\s*T-009:/, 'SARIF points at the threat line');
  for (const r of run.results) assert.equal(run.tool.driver.rules[r.ruleIndex].id, r.ruleId);
  assert.match(readFileSync(`${dir}/r.md`, 'utf8'), /^## riskfant Bewertung: nicht bestanden/);
});

test('assess: invalid input gives exit code 2 with the line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'riskfant-cli-'));
  writeFileSync(
    join(dir, 'riskfant.yaml'),
    'riskfant: 1\nsystem: { id: x, name: X }\nprofile:\n  arch: [rag\n',
  );
  const res = runCli(['assess'], { cwd: dir });
  assert.equal(res.code, 2);
  assert.match(res.stderr, /line/);
  writeFileSync(
    join(dir, 'riskfant.yaml'),
    'riskfant: 1\nsystem: { id: x, name: X }\nprofile: { arch: [rag] }\nthreats:\n  T-999: { relevant: false, justification: x }\n',
  );
  const unknown = runCli(['assess'], { cwd: dir });
  assert.equal(unknown.code, 2);
  assert.match(unknown.stdout, /T-999/);
  assert.equal(runCli(['assess', join(dir, 'missing.yaml')]).code, 2);
  assert.equal(runCli(['assess', GREEN, '--fail-on', 'extreme']).code, 2);
  assert.equal(runCli(['frobnicate']).code, 2);
});

test('init writes a skeleton that is valid and honest about open threats', () => {
  const dir = mkdtempSync(join(tmpdir(), 'riskfant-cli-'));
  const res = runCli(
    [
      'init',
      '--profile',
      'arch=toolAgent;users=developers;roles=deployer',
      '--id',
      'coding-helfer',
      '--name',
      'Coding-Helfer',
    ],
    { cwd: dir },
  );
  assert.equal(res.code, 0, res.stderr);
  assert.ok(existsSync(join(dir, 'riskfant.yaml')));
  assert.equal(runCli(['validate'], { cwd: dir }).code, 0);
  const a = runCli(['assess', '--format', 'json'], { cwd: dir });
  assert.equal(a.code, 1, 'nothing is pre-assessed, unassessed fails by default');
  const report = JSON.parse(a.stdout);
  assert.equal(report.summary.assessed, 0);
  assert.equal(report.summary.unassessed, report.summary.recommended);
  assert.equal(runCli(['init'], { cwd: dir }).code, 2, 'does not overwrite without --force');
  assert.equal(runCli(['init', '--profile', 'arch=nope'], { cwd: dir }).code, 2);
});

test('catalog commands', () => {
  assert.match(runCli(['catalog', 'list', '--query', 'jailbreak']).stdout, /T-011/);
  const show = JSON.parse(
    runCli(['catalog', 'show', 'T-009', '--format', 'json', '--lang', 'en']).stdout,
  );
  assert.equal(show.id, 'T-009');
  assert.match(show.name, /Prompt Injection/);
  // Text output: a retired threat names its status in the head line, an active one does not.
  const own = JSON.parse(readFileSync(resolve(OPEN_CORE, 'catalog/riskfant-catalog.json'), 'utf8'));
  Object.assign(
    own.threats.find((t) => t.id === 'T-079'),
    { status: 'retired', successors: ['T-006'] },
  );
  const ownPath = join(mkdtempSync(join(tmpdir(), 'riskfant-cli-')), 'catalog.json');
  writeFileSync(ownPath, JSON.stringify(own));
  const retiredHead = runCli(['catalog', 'show', 'T-079', '--catalog', ownPath]).stdout.split(
    '\n',
  )[0];
  assert.match(retiredHead, /^T-079 {2}.+ \[retired, successors: T-006\]$/);
  assert.doesNotMatch(runCli(['catalog', 'show', 'T-009']).stdout.split('\n')[0], /retired/);
  assert.equal(runCli(['catalog', 'validate']).code, 0);
  const dir = mkdtempSync(join(tmpdir(), 'riskfant-cli-'));
  assert.equal(runCli(['catalog', 'export', '--out', join(dir, 'c.json')]).code, 0);
  const broken = JSON.parse(readFileSync(join(dir, 'c.json'), 'utf8'));
  delete broken.threats[0].license;
  writeFileSync(join(dir, 'c.json'), JSON.stringify(broken));
  assert.equal(runCli(['catalog', 'validate', join(dir, 'c.json')]).code, 2);
  assert.equal(
    runCli(['assess', GREEN, '--catalog', join(dir, 'c.json')]).code,
    3,
    'an invalid catalogue is a tool error',
  );
});

test('profile lists the option ids', () => {
  const res = runCli(['profile', '--format', 'json']);
  assert.equal(res.code, 0);
  const axes = JSON.parse(res.stdout);
  assert.ok(axes.arch.some((o) => o.id === 'rag'));
  assert.deepEqual(Object.keys(axes), ['arch', 'purpose', 'users', 'roles', 'phase']);
});

test('version and help', () => {
  assert.equal(
    runCli(['--version']).stdout.trim(),
    JSON.parse(readFileSync(resolve(OPEN_CORE, 'package.json'), 'utf8')).version,
  );
  assert.match(runCli(['--help']).stdout, /Exit codes/);
});

test('runs under the Node permission model: reads only its own files, writes only the requested output', () => {
  const dir = mkdtempSync(join(tmpdir(), 'riskfant-cli-'));
  const res = spawnSync(
    process.execPath,
    [
      '--permission',
      `--allow-fs-read=${OPEN_CORE}`,
      `--allow-fs-write=${dir}`,
      resolve(OPEN_CORE, 'bin/riskfant.mjs'),
      'assess',
      RED,
      '--output',
      `json=${dir}/r.json`,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(res.status, 1, res.stderr);
  assert.ok(existsSync(join(dir, 'r.json')));
});
