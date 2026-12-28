#!/usr/bin/env node
/**
 * Dry run of an example CI configuration: executes the shell steps of the
 * riskfant job the way a runner would, against a copy of an example repository.
 *
 * The installation step (git clone of a release tag) is skipped and the call
 * of the installed CLI is replaced by the local CLI of this checkout, so the
 * dry run tests the code at hand and needs no network. Steps that use a
 * marketplace action (checkout, upload-artifact, upload-sarif) are skipped and
 * listed. Exit code: the one of the first failing step, like the runner.
 *
 *   node open-core/scripts/ci-dry-run.mjs --config examples/ci/forgejo/riskfant.yml \
 *        --repo examples/kundenservice-assistent [--docker [--image node:24-bookworm-slim]]
 *
 * --docker runs the steps inside the job's container image (needs a local Docker).
 */
import { cpSync, mkdtempSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve, dirname, basename } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { parse } from 'yaml';

const openCore = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { values: a } = parseArgs({
  options: {
    config: { type: 'string' },
    repo: { type: 'string' },
    docker: { type: 'boolean', default: false },
    image: { type: 'string' },
    quiet: { type: 'boolean', default: false },
  },
});
if (!a.config || !a.repo) {
  console.error('usage: ci-dry-run.mjs --config <ci file> --repo <example dir> [--docker]');
  process.exit(2);
}

const config = parse(readFileSync(resolve(a.config), 'utf8'));
const steps = [];
let image = a.image;
if (config.jobs) {
  // Forgejo / GitHub Actions
  for (const job of Object.values(config.jobs)) {
    image ??= job.container?.image;
    for (const s of job.steps || [])
      steps.push(
        s.run
          ? { name: s.name || s.run, run: s.run, always: /^always\(\)/.test(s.if) }
          : { name: s.name || s.uses, uses: s.uses },
      );
  }
} else {
  // GitLab CI: every top-level job with a script
  for (const [name, job] of Object.entries(config)) {
    if (!job || !Array.isArray(job.script)) continue;
    image ??= job.image;
    for (const line of job.script) steps.push({ name, run: line });
  }
}
image ??= 'node:24-bookworm-slim';

const work = mkdtempSync(join(tmpdir(), 'riskfant-ci-'));
cpSync(resolve(a.repo), work, { recursive: true });
const summary = join(work, '.step-summary.md');
writeFileSync(summary, '');

const log = (s) => {
  if (!a.quiet) process.stdout.write(s);
};
log(
  `CI dry run ${basename(a.config)} against ${a.repo}\nWorking copy: ${work}\n${a.docker ? `Container: ${image}\n` : ''}`,
);

let exitCode = 0;
for (const step of steps) {
  if (step.uses) {
    log(`- skipped (action): ${step.name}\n`);
    continue;
  }
  if (exitCode !== 0 && !step.always) {
    log(`- skipped after failure: ${step.name}\n`);
    continue;
  }
  const local = a.docker
    ? 'node /opt/riskfant/bin/riskfant.mjs'
    : `node "${join(openCore, 'bin/riskfant.mjs')}"`;
  if (/^git clone /.test(step.run)) {
    log(`- skipped (installation): ${step.name}\n`);
    continue;
  }
  const cmd = step.run.replaceAll('node "$HOME/.riskfant/open-core/bin/riskfant.mjs"', local);
  log(`- ${step.name}\n  $ ${cmd}\n`);
  const env = {
    ...process.env,
    GITHUB_STEP_SUMMARY: a.docker ? '/work/.step-summary.md' : summary,
  };
  const res = a.docker
    ? spawnSync(
        'docker',
        [
          'run',
          '--rm',
          '--network',
          'none',
          '-v',
          `${work}:/work`,
          '-v',
          `${openCore}:/opt/riskfant:ro`,
          '-w',
          '/work',
          '-e',
          'GITHUB_STEP_SUMMARY=/work/.step-summary.md',
          image,
          'sh',
          '-ec',
          cmd,
        ],
        { encoding: 'utf8' },
      )
    : spawnSync('sh', ['-ec', cmd], { cwd: work, env, encoding: 'utf8' });
  log((res.stdout || '').replace(/^/gm, '  | '));
  if (res.stderr) log(res.stderr.replace(/^/gm, '  ! '));
  const code = res.status ?? 3;
  log(`  Exitcode ${code}\n`);
  if (code !== 0 && exitCode === 0) exitCode = code;
}
const reports = ['riskfant-report.json', 'riskfant.sarif', 'riskfant-report.md'].filter((f) =>
  existsSync(join(work, f)),
);
log(
  `Result: ${exitCode === 0 ? 'passed' : 'failed'} (exit code ${exitCode}); reports: ${reports.join(', ') || 'none'}\n`,
);
console.log(JSON.stringify({ config: a.config, repo: a.repo, exitCode, work, reports }));
process.exit(exitCode);
