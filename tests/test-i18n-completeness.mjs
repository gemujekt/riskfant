// Every text exists in German and English with the same placeholders. The build only reports a gap
// and continues; this test fails.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { checkI18nCompleteness } from '../scripts/verify-i18n-completeness.mjs';

const run = spawnSync(process.execPath, ['scripts/verify-i18n-completeness.mjs', '--quiet'], {
  encoding: 'utf8',
});
assert.equal(run.status, 0, run.stdout + run.stderr);

// The check itself notices a key that one language lacks.
const gap = checkI18nCompleteness({ mainLocales: { de: { a: 'A', b: 'B' }, en: { a: 'A' } } });
assert.equal(gap.ok, false);
assert.ok(gap.issues.some((issue) => issue.severity === 'error' && issue.detail.includes("'b'")));
console.log('i18n completeness: ok');
