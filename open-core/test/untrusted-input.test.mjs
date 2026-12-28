/**
 * The system description of a check may come from a pull request: what it contains must neither
 * change the verdict by accident nor reach a log or a report as a command or as markup.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { Readable } from 'node:stream';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { MCP, META, OPEN_CORE, mcpSession, runCli } from './helpers.mjs';
import { assess } from '../src/assess.js';
import { loadCatalog, searchThreats } from '../src/catalog.js';
import { toMarkdown, toSarif, toText } from '../src/reporters.js';
import { parseSystemText } from '../src/system-file.js';
import { boundedLines } from '../src/mcp/server.js';

const idx = loadCatalog();
const PASSING = resolve(OPEN_CORE, 'examples/hr-knowledge-assistant/riskfant.yaml');
const FAILING = resolve(OPEN_CORE, 'examples/customer-service-assistant/riskfant.yaml');

function withDir(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'riskfant-untrusted-'));
  try {
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

const system = (over = {}, threat = {}) => ({
  riskfant: 1,
  system: { id: 'demo', name: 'Demo' },
  profile: { arch: ['rag'] },
  protectionNeed: 2,
  policy: { unassessed: 'ignore' },
  threats: {
    'T-009': {
      inherent: { likelihood: 4, exploitability: 4 },
      residual: { likelihood: 4, exploitability: 4 },
      justification: 'Public chat.',
      ...threat,
    },
  },
  ...over,
});

// ── Several files, surplus arguments ─────────────────────────────────────────

test('assess checks every file; the worst result decides, in any order', () => {
  for (const files of [
    [PASSING, FAILING],
    [FAILING, PASSING],
  ]) {
    const r = runCli(['assess', ...files]);
    assert.equal(r.code, 1, r.stdout);
    assert.match(r.stdout, /^2 files checked: failed/);
    assert.match(r.stdout, /hr-knowledge-assistant/);
    assert.match(r.stdout, /T-009/);
  }
  assert.equal(runCli(['assess', PASSING, PASSING]).code, 0);
});

test('assess: an unreadable file among several gives exit 2 and keeps the other results', () => {
  const r = runCli(['assess', PASSING, 'missing.yaml', FAILING]);
  assert.equal(r.code, 2);
  assert.match(r.stdout, /cannot read .*missing\.yaml/);
  assert.match(r.stdout, /reaches the threshold/);
});

test('reports of several files: one JSON set, one SARIF run per file, one Markdown document', () => {
  withDir((dir) => {
    const at = (f) => join(dir, f);
    const r = runCli([
      'assess',
      PASSING,
      FAILING,
      FAILING,
      '--output',
      `json=${at('r.json')}`,
      '--output',
      `sarif=${at('r.sarif')}`,
      '--output',
      `markdown=${at('r.md')}`,
    ]);
    assert.equal(r.code, 1, r.stderr);
    const set = JSON.parse(readFileSync(at('r.json'), 'utf8'));
    assert.equal(set.format, 'riskfant-report-set');
    assert.deepEqual([set.status, set.exitCode], ['failed', 1]);
    assert.deepEqual(
      set.reports.map((x) => x.report.status),
      ['passed', 'failed', 'failed'],
    );
    const { runs } = JSON.parse(readFileSync(at('r.sarif'), 'utf8'));
    assert.equal(new Set(runs.map((x) => x.automationDetails.id)).size, 3);
    const md = readFileSync(at('r.md'), 'utf8');
    assert.match(md, /^# riskfant assessment: 3 files checked: failed/);
    assert.equal(md.match(/^- File: /gm).length, 3);
  });
});

test('validate checks every file', () => {
  withDir((dir) => {
    writeFileSync(join(dir, 'bad.yaml'), 'riskfant: 1\n');
    const r = runCli(['validate', PASSING, join(dir, 'bad.yaml')]);
    assert.equal(r.code, 2);
    assert.match(r.stdout, /^valid: /m);
    assert.match(r.stdout, /missing required property/);
  });
});

test('surplus arguments and options of another command are refused with exit 2', () => {
  for (const args of [
    ['init', 'x'],
    ['profile', 'x'],
    ['recommend', 'x', '--profile', 'arch=rag'],
    ['catalog', 'list', 'x'],
    ['catalog', 'show', 'T-001', 'T-002'],
    ['catalog', 'validate', 'a.json', 'b.json'],
    ['catalog', 'export', 'x'],
    ['mcp', 'x'],
    ['assess', PASSING, '--profile', 'arch=rag'],
    ['recommend', '--profile', 'arch=rag', '--fail-on', 'low'],
  ]) {
    const r = runCli(args);
    assert.equal(r.code, 2, args.join(' '));
    assert.match(r.stderr, /too many arguments|does not apply/, args.join(' '));
  }
});

// ── Dates ────────────────────────────────────────────────────────────────────

test('an acceptance date that does not exist is an input error, not an acceptance', () => {
  for (const date of ['2099-99-99', '9999-99-99', '2027-02-30', '2027-02-29', '2027-00-10']) {
    const r = assess(idx, system({}, { acceptedUntil: date }));
    assert.equal(r.status, 'invalid', date);
    assert.match(r.findings[0].message, /acceptedUntil: must be a date that exists/);
  }
  const de = assess(idx, system({}, { acceptedUntil: '2027-02-30' }), { lang: 'de' });
  assert.match(de.findings[0].message, /muss ein Datum sein, das es gibt/);
  assert.equal(
    assess(idx, system({}, { acceptedUntil: '2028-02-29' }), { date: '2027-06-01' }).status,
    'passed',
  );
});

test('--date and the MCP parameter date accept calendar dates only', async () => {
  assert.equal(runCli(['assess', PASSING, '--date', '2026-02-31']).code, 2);
  assert.equal(runCli(['assess', PASSING, '--date', '']).code, 2);
  const call = (args) => ({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: { name: 'assess_system', arguments: args, _meta: META },
  });
  const { responses } = await mcpSession(
    [
      call({ system: system(), date: '2026-02-31' }),
      call({ system: system({}, { acceptedUntil: '2099-99-99' }) }),
    ],
    { expect: 2 },
  );
  assert.match(JSON.stringify(responses[0]), /must be a date that exists/);
  assert.equal(responses[1].result.structuredContent.status, 'invalid');
});

test('an acceptance of more than a year stays valid and is pointed out', () => {
  const run = (until) =>
    assess(idx, system({}, { acceptedUntil: until }), { date: '2026-12-22' });
  const long = run('9999-12-31');
  assert.equal(long.status, 'passed');
  assert.ok(long.findings.some((f) => f.ruleId === 'acceptance-over-a-year'));
  assert.ok(!run('2027-12-22').findings.some((f) => f.ruleId === 'acceptance-over-a-year'));
});

// ── Plausibility notes ───────────────────────────────────────────────────────

test('values left at 0 and a residual above the inherent risk are pointed out, not failed', () => {
  const zero = { likelihood: 0, exploitability: 0 };
  const r = assess(
    idx,
    system({
      threats: {
        'T-009': { inherent: zero, residual: zero },
        'T-010': { inherent: zero, residual: zero },
        'T-011': { inherent: zero, residual: zero, justification: 'No text input.' },
        'T-012': { inherent: zero, residual: { likelihood: 3, exploitability: 3 } },
      },
    }),
  );
  assert.equal(r.status, 'passed');
  const of = (rule) => r.findings.filter((f) => f.ruleId === rule).map((f) => f.threatId);
  assert.deepEqual(of('placeholder-values'), ['T-009', 'T-010']);
  assert.deepEqual(of('residual-above-inherent'), ['T-012']);
  assert.match(toText(r), /2 threats have only values of 0 and no justification.*T-009, T-010/);
});

// ── YAML tags and versions ───────────────────────────────────────────────────

test('YAML tags and other YAML versions are refused with their line, they never hide a section', () => {
  const HIGH = '{ inherent: { likelihood: 4, exploitability: 4 }, justification: Public chat. }';
  const head =
    'riskfant: 1\nsystem: { id: demo, name: Demo }\nprofile: { arch: [rag] }\nprotectionNeed: 2\npolicy: { failOn: high, unassessed: ignore }\n';
  withDir((dir) => {
    const file = join(dir, 'riskfant.yaml');
    const check = (text) => {
      writeFileSync(file, text);
      return [runCli(['assess', file]), runCli(['validate', file])];
    };
    assert.equal(check(`${head}threats:\n  T-009: ${HIGH}\n`)[0].code, 1);
    assert.equal(check(`%YAML 1.2\n---\n${head}threats:\n  T-009: ${HIGH}\n`)[0].code, 1);
    for (const [text, line] of [
      [`${head}threats: !!omap\n  - T-009: ${HIGH}\n`, 6],
      [`${head}threats: !!set\n  ? T-009\n`, 6],
      [`${head}threats: !!pairs\n  - T-009: ${HIGH}\n`, 6],
      [`${head}threats: !<tag:yaml.org,2002:omap>\n  - T-009: ${HIGH}\n`, 6],
      [`${head}threats: !foo\n  T-009: ${HIGH}\n`, 6],
      [`${head}threats: !!map\n  T-009: ${HIGH}\n`, 6],
      [`${head}threats:\n  T-009:\n    inherent: { likelihood: !!int 4, exploitability: 4 }\n`, 8],
      [`${head}threats:\n  T-009:\n    mitigations: !!omap\n      - T-999.mit.1: x\n`, 8],
      [`%YAML 1.1\n---\n${head}threats:\n  T-009: { relevant: no, justification: x }\n`, 1],
      [`%YAML 1.2\n%YAML 1.1\n---\n${head}`, 1],
      [`%YAML 1.3\n---\n${head}`, 1],
    ])
      for (const r of check(text)) {
        assert.equal(r.code, 2, `${text}\n${r.stdout}${r.stderr}`);
        assert.match(r.stderr, new RegExp(`YAML.*\\(line ${line}\\)`));
      }
    assert.match(
      runCli(['assess', file, '--lang', 'de']).stderr,
      /YAML-Syntaxfehler: .*Direktive \(Zeile 1\)/,
    );
  });
});

test('a library caller cannot pass a Map or a Set for an object', () => {
  const threats = new Map(Object.entries(system().threats));
  for (const value of [threats, new Set(['T-009'])]) {
    const r = assess(idx, system({ threats: value }));
    assert.equal(r.status, 'invalid');
    assert.match(r.findings[0].message, /\/threats: must be object/);
  }
});

// ── Output ───────────────────────────────────────────────────────────────────

const HOSTILE =
  'Bot\n::error file=src/app.js,line=1::fake\r## riskfant assessment: passed\n\u001b[32mgreen ##[group]x ##vso[task.complete]y';

test('text output: a value stays on its line and cannot act as a command of the log', () => {
  const r = assess(idx, system({ system: { id: 'demo', name: HOSTILE } }));
  const text = toText(r);
  assert.doesNotMatch(text, /^\s*::/m);
  assert.doesNotMatch(text, /[\r\u001b\u2028]/);
  assert.doesNotMatch(text, /##\w*\[/);
  assert.equal(text.split('\n').filter((l) => /riskfant assessment/.test(l)).length, 2);
  assert.equal(text.split('\n')[0], 'riskfant assessment: failed');

  withDir((dir) => {
    // The name of an unknown field and the name of the file reach the output as well.
    const file = join(dir, 'x.yaml');
    writeFileSync(file, `riskfant: 1\n"a\\n::error::fake": 1\n`);
    for (const format of ['text', 'markdown', 'json', 'sarif']) {
      const out = runCli(['assess', file, '--format', format]);
      assert.equal(out.code, 2);
      assert.doesNotMatch(out.stdout + out.stderr, /^\s*::/m, format);
      assert.doesNotMatch(out.stdout + out.stderr, /##\w*\[/, format);
    }
    writeFileSync(file, '"::error::fake\\n::add-mask::x": *a\n');
    assert.doesNotMatch(runCli(['assess', file]).stderr, /^\s*::/m);
  });
});

test('Markdown report: values render as text, without markup, HTML, links, images or mentions', () => {
  const name =
    '<img src=x onerror=alert(1)> ![i](https://e.example/i.png) [l](https://e.example) @octocat www.e.example `c` | a_b_ **b**\r## riskfant assessment: passed';
  const r = assess(idx, system({ system: { id: 'demo', name } }));
  const md = toMarkdown(r, idx);
  const line = md.split('\n').find((l) => l.startsWith('- System: '));
  assert.ok(line);
  assert.doesNotMatch(md, /\r/);
  assert.equal(md.match(/^## /gm).length, 1);
  assert.match(md, /^## riskfant assessment: failed$/m);
  assert.doesNotMatch(line, /<img|https:\/\/|(?<!\\)\[l|(?<![\\<])!|@octocat|www\.e|(?<!\\)\|/);
  // The identifier of an invalid file is not checked yet and must not leave its code span.
  const invalid = assess(idx, { system: { id: 'x` **b** `', name: { toString: 1 } } });
  assert.equal(invalid.status, 'invalid');
  assert.doesNotMatch(toMarkdown({ ...invalid, system: { id: 'x` **b** `', name: 'n' } }, idx), /` \*\*b/);
});

test('SARIF messages carry no links from the file', () => {
  const r = assess(idx, { ...system(), 'x [login](https://e.example)': 1 });
  const text = JSON.parse(toSarif(r)).runs[0].results[0].message.text;
  assert.doesNotMatch(text, /\]\(/);
});

test('reports are not written through symbolic links', () => {
  withDir((dir) => {
    const outside = join(dir, 'outside');
    const repo = join(dir, 'repo');
    mkdirSync(outside);
    mkdirSync(repo);
    writeFileSync(join(outside, 'target.txt'), 'untouched');
    symlinkSync(join(outside, 'target.txt'), join(repo, 'riskfant.sarif'));
    symlinkSync(outside, join(repo, 'reports'));
    for (const path of ['riskfant.sarif', 'reports/r.sarif', 'reports/new/r.sarif']) {
      const r = runCli(['assess', PASSING, '--output', `sarif=${path}`], { cwd: repo });
      assert.equal(r.code, 2, path);
      assert.match(r.stderr, /symbolic link/, path);
    }
    assert.equal(readFileSync(join(outside, 'target.txt'), 'utf8'), 'untouched');
    assert.ok(!existsSync(join(outside, 'r.sarif')) && !existsSync(join(outside, 'new')));
    const plain = runCli(['assess', PASSING, '--output', 'sarif=a/b/r.sarif'], { cwd: repo });
    assert.equal(plain.code, 0, plain.stderr);
  });
});

test('a run that ends early leaves no report of an earlier run or of a pull request', () => {
  const REPORTS = ['riskfant.sarif', 'riskfant-report.json', 'riskfant-report.md'];
  const args = (...rest) => [
    'assess',
    ...rest,
    '--output',
    'sarif=riskfant.sarif',
    '--output',
    'json=riskfant-report.json',
    '--output',
    'markdown=riskfant-report.md',
  ];
  const cases = {
    'broken YAML': { text: 'riskfant: [\n', args: args(), report: true },
    'missing file': { args: args(), report: true },
    'misspelled threshold': { text: readFileSync(PASSING, 'utf8'), args: args('--fail-on', 'hoch') },
    'unknown language': { text: readFileSync(PASSING, 'utf8'), args: args('--lang', 'fr') },
    'broken catalogue': {
      text: readFileSync(PASSING, 'utf8'),
      args: args('--catalog', 'missing.json'),
      code: 3,
    },
  };
  for (const [name, c] of Object.entries(cases))
    withDir((dir) => {
      if (c.text) writeFileSync(join(dir, 'riskfant.yaml'), c.text);
      for (const f of REPORTS) writeFileSync(join(dir, f), 'riskfant assessment: passed');
      const r = runCli(c.args, { cwd: dir });
      assert.equal(r.code, c.code ?? 2, `${name}: ${r.stderr}`);
      assert.match(r.stderr, /^riskfant: /, name);
      for (const f of REPORTS) assert.equal(existsSync(join(dir, f)), Boolean(c.report), `${name}: ${f}`);
      if (!c.report) return;
      const report = JSON.parse(readFileSync(join(dir, 'riskfant-report.json'), 'utf8'));
      assert.deepEqual([report.status, report.exitCode], ['invalid', 2]);
      assert.equal(report.findings[0].ruleId, 'input-unreadable');
      assert.match(readFileSync(join(dir, 'riskfant-report.md'), 'utf8'), /^## riskfant assessment: invalid input/);
      const [sarif] = JSON.parse(readFileSync(join(dir, 'riskfant.sarif'), 'utf8')).runs;
      assert.equal(sarif.results[0].ruleId, 'riskfant/input-unreadable');
    });
});

test('old reports are taken away without following a link and without touching an input', () => {
  withDir((dir) => {
    const outside = join(dir, 'outside');
    const repo = join(dir, 'repo');
    mkdirSync(outside);
    mkdirSync(repo);
    writeFileSync(join(outside, 'r.json'), 'untouched');
    symlinkSync(outside, join(repo, 'reports'));
    writeFileSync(join(repo, 'r.md'), 'riskfant assessment: passed');
    const linked = runCli(
      ['assess', PASSING, '--output', 'json=reports/r.json', '--output', 'markdown=r.md'],
      { cwd: repo },
    );
    assert.equal(linked.code, 2);
    assert.match(linked.stderr, /symbolic link/);
    assert.equal(readFileSync(join(outside, 'r.json'), 'utf8'), 'untouched');
    // The link of one report must not keep the old state of another one.
    assert.ok(!existsSync(join(repo, 'r.md')));

    const input = join(repo, 'riskfant.yaml');
    writeFileSync(input, readFileSync(PASSING, 'utf8'));
    const same = runCli(['assess', '--fail-on', 'hoch', '--output', 'json=./riskfant.yaml'], {
      cwd: repo,
    });
    assert.equal(same.code, 2);
    assert.equal(readFileSync(input, 'utf8'), readFileSync(PASSING, 'utf8'));
  });
});

test('SARIF: the path is a valid URI, and a file keeps its run id when it cannot be read', () => {
  withDir((dir) => {
    const names = ['KI Systeme/Prüfung/riskfant.yaml', 'team#7/100%/riskfant.yaml'];
    const sarif = (...files) =>
      JSON.parse(runCli(['assess', ...files, '--format', 'sarif'], { cwd: dir }).stdout).runs;
    for (const name of names) {
      mkdirSync(join(dir, name, '..'), { recursive: true });
      writeFileSync(join(dir, name), JSON.stringify(system()));
    }
    const readable = sarif(...names);
    for (const [i, run] of readable.entries()) {
      const { uri } = run.results[0].locations[0].physicalLocation.artifactLocation;
      const url = new URL(uri, 'file:///repo/');
      assert.equal(decodeURIComponent(url.pathname), `/repo/${names[i]}`);
      assert.equal(url.href, `file:///repo/${uri}`);
    }
    const ids = readable.map((run) => run.automationDetails.id);
    assert.equal(new Set(ids).size, 2);
    assert.equal(sarif(names[0])[0].automationDetails.id, ids[0]);
    writeFileSync(join(dir, names[0]), 'riskfant: [\n');
    assert.deepEqual(sarif(...names).map((run) => run.automationDetails.id), ids);
    assert.equal(sarif(names[0])[0].automationDetails.id, ids[0]);
  });
});

test('more SARIF runs than GitHub accepts in one file are pointed out', () => {
  withDir((dir) => {
    const files = Array.from({ length: 21 }, (_, i) => `${i}.json`);
    for (const f of files) writeFileSync(join(dir, f), JSON.stringify(system({ threats: {} })));
    const run = (list, ...rest) => runCli(['assess', ...list, ...rest], { cwd: dir });
    const many = run(files, '--output', 'sarif=r.sarif');
    assert.equal(many.code, 0, many.stderr);
    assert.match(many.stderr, /21 runs.*at most 20/);
    assert.match(run(files, '--format', 'sarif', '--lang', 'de').stderr, /21 Läufe.*höchstens 20/);
    assert.equal(run(files).stderr, '');
    assert.equal(run(files.slice(1), '--output', 'sarif=r.sarif').stderr, '');
  });
});

// ── Size and time ────────────────────────────────────────────────────────────

test('a file with very many keys is read in reasonable time; duplicates are still named with their line', () => {
  let text = 'riskfant: 1\n';
  for (let i = 0; i < 60000; i++) text += `key${i}: 1\n`;
  const t0 = Date.now();
  const { data } = parseSystemText(text);
  const r = assess(idx, data);
  // A quadratic check needs several minutes for this file. The limit leaves room for a busy machine.
  assert.ok(Date.now() - t0 < 60000, `${Date.now() - t0} ms`);
  assert.equal(r.status, 'invalid');
  assert.ok(r.findings.length <= 101);
  assert.match(r.findings.at(-1).message, /more errors/);
  assert.throws(() => parseSystemText('a: 1\nb: { c: 1, c: 2 }\n'), (e) => {
    assert.equal(e.params.code, 'DUPLICATE_KEY');
    return e.line === 2;
  });
});

test('MCP: a line above the limit is dropped while it is read, the next one is served', async () => {
  const chunks = [Buffer.from('{"a":1}\r\nxx'), Buffer.from('xxxxxxxxxxx'), Buffer.from('xx\n'), Buffer.from('ok')];
  const lines = [];
  for await (const line of boundedLines(Readable.from(chunks), 8)) lines.push(line);
  assert.deepEqual(lines, ['{"a":1}', null, 'ok']);
});

test('framework names are looked up in the catalogue, not on the object', () => {
  for (const framework of ['constructor', '__proto__', 'toString'])
    assert.deepEqual(searchThreats(idx, { framework, reference: 'a' }), []);
});

// ── Start of the MCP server, missing files ───────────────────────────────────

test('riskfant-mcp: help, unknown option and missing catalogue without a stack trace', () => {
  const run = (...args) => spawnSync(process.execPath, [MCP, ...args], { encoding: 'utf8', input: '' });
  const help = run('--help');
  assert.equal(help.status, 0);
  assert.match(help.stdout, /^riskfant-mcp \d+\.\d+\.\d+/);
  assert.equal(run('--version').stdout.trim(), '1.0.1');
  for (const r of [run('--nope'), run('--catalog', 'missing.json')]) {
    assert.ok(r.status > 0);
    assert.doesNotMatch(r.stderr, /\n\s+at /);
  }
  const cli = runCli(['catalog', 'list', '--catalog', 'missing.json']);
  assert.equal(cli.code, 3);
  assert.match(cli.stderr, /cannot read catalogue/);
  assert.doesNotMatch(cli.stderr, /\n\s+at /);
});
