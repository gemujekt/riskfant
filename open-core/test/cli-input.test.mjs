import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { runCli, mcpSession, req, OPEN_CORE } from './helpers.mjs';
import { InputError, parseSystemText } from '../src/system-file.js';
import { compileSchema } from '../src/schema.js';
import { schemaErrorMessage } from '../src/messages.js';

const GREEN_DE = resolve(OPEN_CORE, 'examples/hr-wissensassistent/riskfant.yaml');
const EN_EXAMPLE = resolve(OPEN_CORE, 'examples/hr-knowledge-assistant/riskfant.yaml');
const ANCHOR_YAML = 'riskfant: 1\nsystem: &s {id: x, name: X}\nprofile: {arch: [rag]}\nalias: *s\n';
const STACK = /^\s+at .+:\d+:\d+\)?$/m;
const ENGLISH_IN_GERMAN =
  /\b(passed|failed|invalid input|Error|Warning|Threshold|none|must be|missing required|unknown property|cannot read|cannot write|not allowed|wrote|recommended|valid:)\b/;

function tmp() {
  // realpath: the CLI resolves paths against its working directory, which is the resolved path.
  return realpathSync(mkdtempSync(join(tmpdir(), 'riskfant-input-')));
}

function oneThreat({ likelihood = 2, field = 'protectionNeed', language = 'en' } = {}) {
  return [
    'riskfant: 1',
    'system:',
    '  id: test-system',
    '  name: Test system',
    `  language: ${language}`,
    'profile:',
    '  arch: [rag]',
    `${field}: 2`,
    'threats:',
    '  T-009:',
    `    inherent: { likelihood: ${likelihood}, exploitability: 2 }`,
    `    residual: { likelihood: ${likelihood}, exploitability: 2 }`,
    '',
  ].join('\n');
}

test('YAML anchors and aliases: input error with the line, exit 2, no stack trace', () => {
  assert.throws(
    () => parseSystemText(ANCHOR_YAML),
    (e) => e instanceof InputError && e.line === 4 && /anchors and aliases/.test(e.message),
  );
  const dir = tmp();
  writeFileSync(join(dir, 'riskfant.yaml'), ANCHOR_YAML);
  const en = runCli(['assess'], { cwd: dir });
  assert.equal(en.code, 2, en.stderr);
  assert.match(en.stderr, /aliases are not allowed.*\(line 4\)/);
  assert.doesNotMatch(en.stderr, /unexpected error/);
  assert.doesNotMatch(en.stderr, STACK);
  const de = runCli(['assess', '--lang', 'de'], { cwd: dir });
  assert.equal(de.code, 2);
  assert.match(de.stderr, /Aliase sind .* nicht erlaubt.*\(Zeile 4\)/);
});

test('MCP assess_system with YAML aliases answers with a tool error, not an internal error', async () => {
  const { responses } = await mcpSession(
    [req(1, 'tools/call', { name: 'assess_system', arguments: { systemYaml: ANCHOR_YAML } })],
    { expect: 1 },
  );
  const r = responses[0];
  assert.equal(r.error, undefined, JSON.stringify(r.error));
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /cannot be parsed: .*aliases.*\(line 4\)/);
});

test('empty system description: clear message naming the required fields, exit 2', () => {
  const dir = tmp();
  for (const text of ['', '# only a comment\n']) {
    writeFileSync(join(dir, 'riskfant.yaml'), text);
    const r = runCli(['assess'], { cwd: dir });
    assert.equal(r.code, 2);
    assert.match(r.stderr, /empty.*riskfant, system and profile/);
    const de = runCli(['assess', '--lang', 'de'], { cwd: dir });
    assert.match(de.stderr, /leer.*riskfant, system und profile/);
  }
});

test('--lang de: messages about a broken file are German, English stays the default', () => {
  const dir = tmp();
  const cases = {
    'value out of range': oneThreat({ likelihood: 5, language: 'de' }),
    'unknown field': oneThreat({ field: 'schutzbedarf', language: 'de' }),
    'YAML syntax': 'riskfant: 1\nsystem:\n  id: x\n   name: X\n',
    'duplicate key': 'riskfant: 1\nriskfant: 1\n',
  };
  for (const [name, text] of Object.entries(cases)) {
    writeFileSync(join(dir, 'riskfant.yaml'), text);
    const r = runCli(['assess', '--lang', 'de'], { cwd: dir });
    assert.equal(r.code, 2, name);
    assert.doesNotMatch(r.stdout + r.stderr, ENGLISH_IN_GERMAN, `${name}: ${r.stdout}${r.stderr}`);
  }
  writeFileSync(join(dir, 'riskfant.yaml'), cases['value out of range']);
  assert.match(runCli(['assess', '--lang', 'de'], { cwd: dir }).stdout, /darf höchstens 4 sein/);
  writeFileSync(join(dir, 'riskfant.yaml'), cases['unknown field']);
  assert.match(runCli(['assess', '--lang', 'de'], { cwd: dir }).stdout, /schutzbedarf: unbekanntes Feld/);
  writeFileSync(join(dir, 'riskfant.yaml'), cases['YAML syntax']);
  const syntaxDe = runCli(['assess', '--lang', 'de'], { cwd: dir });
  assert.match(syntaxDe.stderr, /YAML-Syntaxfehler: .*\(Zeile 3\)/);
  const syntaxEn = runCli(['assess'], { cwd: dir });
  assert.match(syntaxEn.stderr, /Nested mappings are not allowed in compact mappings \(line 3\)/);

  const missingDe = runCli(['assess', join(dir, 'fehlt.yaml'), '--lang', 'de']);
  assert.equal(missingDe.code, 2);
  assert.match(missingDe.stderr, /fehlt\.yaml kann nicht gelesen werden: nicht vorhanden \(ENOENT\)/);
  const missingEn = runCli(['assess', join(dir, 'fehlt.yaml')]);
  assert.match(missingEn.stderr, /cannot read .*fehlt\.yaml: not found \(ENOENT\)/);
});

test('--lang de: init, validate and recommend report in German', () => {
  const dir = tmp();
  const init = runCli(['init', '--lang', 'de', '--profile', 'arch=rag'], { cwd: dir });
  assert.equal(init.code, 0, init.stderr);
  assert.match(init.stdout, /^riskfant\.yaml geschrieben \(\d+ empfohlene Bedrohungen\)/);
  const val = runCli(['validate', '--lang', 'de'], { cwd: dir });
  assert.equal(val.code, 0);
  assert.equal(val.stdout, 'gültig: riskfant.yaml\n');
  const rec = runCli(['recommend', '--profile', 'arch=rag', '--lang', 'de']);
  assert.match(rec.stdout, /^Empfohlen \(\d+\)$/m);
  assert.match(rec.stdout, /^Nicht relevant \(\d+\)$/m);
  assert.doesNotMatch(rec.stdout, /^(recommended|optional|notRelevant) \(/m);
  const en = runCli(['recommend', '--profile', 'arch=rag']);
  assert.match(en.stdout, /^recommended \(\d+\)$/m);
  assert.match(runCli(['init', '--profile', 'arch=rag', '--out', join(dir, 'en.yaml')]).stdout, /^wrote /);
});

test('schema messages: English unchanged, German for every keyword the validator reports', () => {
  const validate = compileSchema({
    type: 'object',
    required: ['a'],
    additionalProperties: false,
    properties: {
      a: { type: 'integer', minimum: 0, maximum: 4 },
      b: { type: 'string', minLength: 2, pattern: '^x' },
      c: { enum: ['p', 'q'] },
    },
  });
  const { errors } = validate({ a: 7, b: 'y', c: 'r', d: 1 });
  const en = errors.map((e) => schemaErrorMessage(e, 'en'));
  assert.deepEqual(en, errors.map((e) => e.message));
  const de = errors.map((e) => schemaErrorMessage(e, 'de'));
  for (const m of de) assert.doesNotMatch(m, /must|unknown|missing/, m);
  assert.ok(de.includes('darf höchstens 4 sein'));
  assert.ok(de.includes('unbekanntes Feld'));
  assert.equal(schemaErrorMessage(validate({}).errors[0], 'de'), 'Pflichtfeld „a“ fehlt');
});

test('German Markdown report names no English threshold with --fail-on none', () => {
  const de = runCli(['assess', GREEN_DE, '--fail-on', 'none', '--format', 'markdown']);
  assert.match(de.stdout, /^- Schwelle: keine$/m);
  const en = runCli(['assess', EN_EXAMPLE, '--fail-on', 'none', '--format', 'markdown']);
  assert.match(en.stdout, /^- Threshold: none$/m);
});

test('--max-score accepts digits only', () => {
  for (const v of ['3.5', '4abc', '-1', 'many', '', '1e1']) {
    const r = runCli(['assess', EN_EXAMPLE, `--max-score=${v}`]);
    assert.equal(r.code, 2, `--max-score ${v}: exit ${r.code}`);
    assert.match(r.stderr, /--max-score must be a non-negative integer/);
  }
  assert.notEqual(runCli(['assess', EN_EXAMPLE, '--max-score', '12']).code, 2);
});

test('--unassessed and --fail-on refuse an empty value, as from a variable that is not set', () => {
  for (const [option, message] of [
    ['--unassessed', /--unassessed must be fail, warn or ignore/],
    ['--fail-on', /--fail-on must be low, medium, high, critical or none/],
  ]) {
    const r = runCli(['assess', EN_EXAMPLE, option, '']);
    assert.equal(r.code, 2, `${option} "": exit ${r.code}`);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, message);
  }
});

test('recommend without --profile is a usage error with a hint', () => {
  for (const args of [['recommend'], ['recommend', '--profile', '']]) {
    const r = runCli(args);
    assert.equal(r.code, 2);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /--profile axis=a,b;axis=c.*riskfant profile/);
  }
});

test('catalog show without an id names the expected argument', () => {
  const r = runCli(['catalog', 'show']);
  assert.equal(r.code, 2);
  assert.equal(r.stderr, 'riskfant: catalog show expects a threat id (T-NNN)\n');
  assert.match(runCli(['catalog', 'show', 'T-999']).stderr, /unknown threat T-999/);
});

test('--output to a directory or an impossible path: short message with the path, exit 2', () => {
  const dir = tmp();
  mkdirSync(join(dir, 'reports'));
  writeFileSync(join(dir, 'file'), '');
  const targets = [
    ['json=reports', join(dir, 'reports'), /is a directory \(EISDIR\)/],
    ['json=file/report.json', join(dir, 'file', 'report.json'), /not a directory/],
  ];
  for (const [spec, path, reason] of targets) {
    const r = runCli(['assess', EN_EXAMPLE, '--output', spec], { cwd: dir });
    assert.equal(r.code, 2, `${spec}: exit ${r.code} ${r.stderr}`);
    assert.ok(r.stderr.includes(`cannot write ${path}`), r.stderr);
    assert.match(r.stderr, reason);
    assert.doesNotMatch(r.stderr, /unexpected error/);
    assert.doesNotMatch(r.stderr, STACK);
  }
  const de = runCli(['assess', EN_EXAMPLE, '--output', 'json=reports', '--lang', 'de'], { cwd: dir });
  assert.match(de.stderr, /reports kann nicht geschrieben werden: ist ein Ordner \(EISDIR\)/);
  const exp = runCli(['catalog', 'export', '--out', 'reports'], { cwd: dir });
  assert.equal(exp.code, 2);
  assert.ok(!existsSync(join(dir, 'reports', 'riskfant-catalog.json')));
});
