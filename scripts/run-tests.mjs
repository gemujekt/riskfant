#!/usr/bin/env node
// Runs the Node test set listed in tests/open-source-tests.json: each test in its own process,
// sequentially, with a time limit. Exit code 1 if any test fails.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const tests = JSON.parse(fs.readFileSync('tests/open-source-tests.json', 'utf8'));
const failed = [];
const t0 = Date.now();
for (const t of tests) {
  const args = t.endsWith('.ts') ? ['--import', 'tsx', t] : t.startsWith('packages/') || /\.test\.mjs$/.test(t) ? ['--test', t] : [t];
  const r = spawnSync(process.execPath, args, { encoding: 'utf8', timeout: 120000 });
  const ok = r.status === 0;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${t}`);
  if (!ok) {
    failed.push(t);
    process.stdout.write((r.stdout || '').slice(-2000) + (r.stderr || '').slice(-2000) + '\n');
  }
}
console.log(`\n${tests.length - failed.length}/${tests.length} tests passed in ${Math.round((Date.now() - t0) / 1000)} s`);
process.exit(failed.length ? 1 : 0);
