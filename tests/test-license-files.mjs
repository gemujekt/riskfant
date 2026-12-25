// The license texts of the package name each file once, with the name it has on disk. A file system
// that ignores letter case (macOS, Windows) must give the same list as one that does not.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { findPackageLicenseFiles, thirdPartyInventory } from '../scripts/release-compliance-kit.mjs';

const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rkf-license-'));
const files = (names) => {
  const key = `p${fs.readdirSync(root).length}`;
  fs.mkdirSync(path.join(root, key));
  for (const name of names) fs.writeFileSync(path.join(root, key, name), `text of ${name}\n`);
  return findPackageLicenseFiles(root, key).map((f) => `${f.name}: ${f.text}`);
};
try {
  assert.deepEqual(files(['license.txt', 'index.js']), ['license.txt: text of license.txt']);
  assert.deepEqual(files(['License']), ['License: text of License']);
  assert.deepEqual(files(['licence.md', 'notice.md']), [
    'licence.md: text of licence.md',
    'notice.md: text of notice.md',
  ]);
  assert.deepEqual(files(['feel-free.md', 'FEEL.md']), ['feel-free.md: text of feel-free.md']);
  assert.deepEqual(files(['LICENSE', 'LICENSE-MIT.txt', 'COPYING', 'license_header', 'README.md']), [
    'COPYING: text of COPYING',
    'LICENSE: text of LICENSE',
    'LICENSE-MIT.txt: text of LICENSE-MIT.txt',
  ]);
  assert.deepEqual(findPackageLicenseFiles(root, 'missing'), []);
} finally {
  fs.rmSync(root, { recursive: true, force: true });
}

// The installed packages: every name is a real directory entry and appears once.
const project = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let count = 0;
for (const { name, licenseFiles } of thirdPartyInventory(project)) {
  const seen = new Set();
  for (const file of licenseFiles) {
    const dir = path.dirname(path.join(project, file.path));
    assert.ok(fs.readdirSync(dir).includes(file.name), `${name}: ${file.name} is not the name on disk`);
    assert.ok(!seen.has(file.name.toLowerCase()), `${name}: ${file.name} is listed twice`);
    seen.add(file.name.toLowerCase());
    count += 1;
  }
}
console.log(`license files: ok (${count} files)`);
