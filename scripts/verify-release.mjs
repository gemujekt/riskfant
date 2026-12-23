#!/usr/bin/env node
/**
 * Compares the files of a published release with a package built from this checkout. Run
 * `npm run build` first; the release workflow does this for the tag of the release.
 *
 *   node scripts/verify-release.mjs <folder with the release files> [--out=<checksum file>]
 *
 * Every file that this repository can produce has to be identical, byte for byte. The HTML and PDF
 * editions of the manual come from the maintainers and are not rebuilt: they are named, not compared.
 * --out receives the SHA-256 list of the files that were compared, and of nothing else; only these
 * files are attested. Exit code 1 when a file differs or is missing.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const outFile = args.find((a) => a.startsWith('--out='))?.slice('--out='.length);
const folder = args.find((a) => !a.startsWith('--'));
if (!folder || !existsSync(folder)) {
  console.error('usage: node scripts/verify-release.mjs <folder with the release files> [--out=<file>]');
  process.exit(2);
}
const released = resolve(folder);
const MANUAL_EDITION = /^riskfant-(user-manual|benutzerhandbuch)\.(html|pdf)$/;
const isFile = (name) => !name.startsWith('.');
const manuals = readdirSync(released).filter((name) => MANUAL_EDITION.test(name));

// The package names the manual editions in its README and checksum list, so it is assembled with the
// released ones. They pass through unchanged and are therefore not part of the comparison.
const build = spawnSync(process.execPath, [resolve(root, 'scripts/package-release.mjs')], {
  cwd: root,
  encoding: 'utf8',
  env: { ...process.env, RISKFANT_MANUAL_EDITIONS: manuals.length ? released : '' },
});
if (build.status !== 0) {
  console.error(build.stdout + build.stderr);
  process.exit(1);
}
const { version } = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const rebuilt = resolve(root, 'dist/release', `riskfant-${version}`);

const sha256 = (path) => createHash('sha256').update(readFileSync(path)).digest('hex');
const expected = readdirSync(rebuilt).filter((name) => !MANUAL_EDITION.test(name));
const verified = [];
const problems = [];
for (const name of expected.sort()) {
  const theirs = resolve(released, name);
  if (!existsSync(theirs)) {
    problems.push(`${name} is missing in the release`);
    continue;
  }
  const hash = sha256(resolve(rebuilt, name));
  if (sha256(theirs) === hash) verified.push(`${hash}  ${name}`);
  else problems.push(`${name} differs: built ${hash}, released ${sha256(theirs)}`);
}
const others = readdirSync(released).filter((name) => isFile(name) && !expected.includes(name));

console.log(`identical to the build from the source (${verified.length}):`);
for (const line of verified) console.log(`  ${line}`);
if (others.length) console.log(`not built from the source, not compared: ${others.sort().join(', ')}`);
if (problems.length) {
  console.error(`release files that do not match:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
if (outFile) writeFileSync(resolve(outFile), `${verified.join('\n')}\n`);
