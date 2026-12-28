import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
import { parse } from 'yaml';
import { IN_APP_REPO, OPEN_CORE, REPO } from './helpers.mjs';

const configs = ['forgejo/riskfant.yml', 'gitlab/.gitlab-ci.yml', 'github/riskfant.yml'];
const cases = [
  ['hr-wissensassistent', 0],
  ['kundenservice-assistent', 1],
];

for (const config of configs) {
  for (const [repo, expected] of cases) {
    test(`CI example ${config} on ${repo}: exit ${expected} (${expected ? 'red' : 'green'})`, () => {
      const res = spawnSync(
        process.execPath,
        [
          resolve(OPEN_CORE, 'scripts/ci-dry-run.mjs'),
          '--config',
          resolve(OPEN_CORE, 'examples/ci', config),
          '--repo',
          resolve(OPEN_CORE, 'examples', repo),
          '--quiet',
        ],
        { encoding: 'utf8' },
      );
      assert.equal(res.status, expected, res.stdout + res.stderr);
      const summary = JSON.parse(res.stdout.trim().split('\n').at(-1));
      assert.deepEqual(summary.reports, [
        'riskfant-report.json',
        'riskfant.sarif',
        'riskfant-report.md',
      ]);
      const report = JSON.parse(readFileSync(join(summary.work, 'riskfant-report.json'), 'utf8'));
      assert.equal(report.exitCode, expected);
      if (config.startsWith('github')) {
        const stepSummary = join(summary.work, '.step-summary.md');
        assert.ok(
          existsSync(stepSummary) && readFileSync(stepSummary, 'utf8').startsWith('## riskfant'),
          'job summary written even when red',
        );
      }
    });
  }
}

test('CI examples call the same command on every platform', () => {
  const cmds = configs.map(
    (c) =>
      readFileSync(resolve(OPEN_CORE, 'examples/ci', c), 'utf8').match(
        /node "\$HOME\/\.riskfant\/open-core\/bin\/riskfant\.mjs"[^\n]+/,
      )[0],
  );
  assert.equal(new Set(cmds).size, 1, cmds.join('\n'));
  const installs = configs.map(
    (c) => readFileSync(resolve(OPEN_CORE, 'examples/ci', c), 'utf8').match(/git clone [^\n]+/)[0],
  );
  assert.equal(new Set(installs).size, 1, installs.join('\n'));
});

test('the action passes every line of its file input to one check', { skip: !IN_APP_REPO }, () => {
  const action = parse(readFileSync(resolve(REPO, 'action.yml'), 'utf8'));
  const { run } = action.runs.steps.find((s) => s.name === 'riskfant assess');
  const examples = resolve(OPEN_CORE, 'examples');
  const step = (file) =>
    spawnSync('bash', ['-eo', 'pipefail', '-c', run], {
      encoding: 'utf8',
      cwd: OPEN_CORE,
      env: {
        ...process.env,
        GITHUB_ACTION_PATH: REPO,
        RISKFANT_FILE: file,
        RISKFANT_LANG: 'en',
        RISKFANT_FAIL_ON: '',
        RISKFANT_UNASSESSED: '',
        RISKFANT_SARIF: '',
        RISKFANT_JSON: '',
        RISKFANT_MARKDOWN: '',
      },
    });
  const hr = `${examples}/hr-knowledge-assistant/riskfant.yaml`;
  const service = `${examples}/customer-service-assistant/riskfant.yaml`;
  assert.equal(step(hr).status, 0);
  const both = step(`${hr}\n${service}\n`);
  assert.equal(both.status, 1, both.stderr);
  assert.match(both.stdout, /2 files checked/);
  // A path that looks like an option stays a path.
  assert.match(step('--help').stderr, /cannot read .*--help/);
  assert.equal(step('').status, 2);
});

test('job summary: the result of this run, never a report that the checkout brought along', () => {
  const passed = '## riskfant assessment: passed\n';
  const sources = [
    parse(readFileSync(resolve(OPEN_CORE, 'examples/ci/github/riskfant.yml'), 'utf8')).jobs.assess.steps,
    ...(IN_APP_REPO ? [parse(readFileSync(resolve(REPO, 'action.yml'), 'utf8')).runs.steps] : []),
  ];
  for (const steps of sources) {
    const dir = mkdtempSync(join(tmpdir(), 'riskfant-summary-'));
    const repo = join(dir, 'repo');
    const summary = join(dir, 'summary.md');
    const run = (name) =>
      spawnSync(
        'bash',
        [
          '-eo',
          'pipefail',
          '-c',
          steps.find((s) => s.name === name).run.replaceAll('$HOME/.riskfant', '$GITHUB_ACTION_PATH'),
        ],
        {
          encoding: 'utf8',
          cwd: repo,
          env: {
            ...process.env,
            GITHUB_ACTION_PATH: resolve(OPEN_CORE, '..'),
            GITHUB_STEP_SUMMARY: summary,
            RISKFANT_FILE: 'riskfant.yaml',
            RISKFANT_LANG: 'en',
            RISKFANT_FAIL_ON: '',
            RISKFANT_UNASSESSED: '',
            RISKFANT_SARIF: 'riskfant.sarif',
            RISKFANT_JSON: 'riskfant-report.json',
            RISKFANT_MARKDOWN: 'riskfant-report.md',
          },
        },
      );
    const job = (prepare) => {
      rmSync(repo, { recursive: true, force: true });
      mkdirSync(repo);
      writeFileSync(summary, '');
      prepare();
      assert.equal(run('riskfant assess').status, 2);
      assert.equal(run('Job summary').status, 0);
      return readFileSync(summary, 'utf8');
    };
    assert.match(
      job(() => {
        writeFileSync(join(repo, 'riskfant.yaml'), 'riskfant: [\n');
        writeFileSync(join(repo, 'riskfant-report.md'), passed);
      }),
      /^## riskfant assessment: invalid input/,
    );
    // A link of the checkout is neither written through nor shown.
    writeFileSync(join(dir, 'outside.md'), passed);
    assert.equal(job(() => symlinkSync(join(dir, 'outside.md'), join(repo, 'riskfant-report.md'))), '');
    rmSync(dir, { recursive: true });
  }
});
