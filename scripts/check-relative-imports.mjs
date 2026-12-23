#!/usr/bin/env node
// Every relative import in the versioned code must point to a file in the repository.
// The production build removes branches that are switched off at build time, so a missing
// target would only show up in the development server; this check finds it beforehand.
// Usage: node scripts/check-relative-imports.mjs [repository root]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = path.resolve(process.argv[2] || '.');
const files = execFileSync('git', ['ls-files', '-z', '--', '*.js', '*.mjs', '*.ts'], { cwd: root, encoding: 'utf8' })
  .split('\0')
  .filter((f) => f && !f.startsWith('node_modules/') && !/(^|\/)dist\//.test(f) && fs.existsSync(path.join(root, f)));

// Returns two copies of the source with comments blanked: `code` keeps string contents, `masked`
// blanks them too, so that an import written as text inside a string never counts as an import.
function scan(src) {
  let code = '';
  let masked = '';
  let i = 0;
  const blank = (t) => t.replace(/[^\n]/g, ' ');
  while (i < src.length) {
    const c = src[i];
    const n = src[i + 1];
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1;
      while (j < src.length && src[j] !== c && !(c !== '`' && src[j] === '\n')) j += src[j] === '\\' ? 2 : 1;
      const body = src.slice(i + 1, j);
      code += c + (c === '`' ? blank(body) : body) + (src[j] === c ? c : '');
      masked += c + blank(body) + (src[j] === c ? c : '');
      i = src[j] === c ? j + 1 : j;
      continue;
    }
    if (c === '/' && n === '*') {
      const end = src.indexOf('*/', i + 2);
      const block = blank(src.slice(i, end < 0 ? src.length : end + 2));
      code += block;
      masked += block;
      i += block.length;
      continue;
    }
    if (c === '/' && n === '/') {
      while (i < src.length && src[i] !== '\n') i += 1;
      continue;
    }
    code += c;
    masked += c;
    i += 1;
  }
  return { code, masked };
}

// Targets that exist only after a build step.
const GENERATED = [/^packages\/[^/]+\/dist\//];

const keyword = /(?:\bimport\s*\(\s*|\bfrom\s+|\bimport\s+|\brequire\s*\(\s*)(['"])/g;
const missing = [];
for (const file of files) {
  const { code, masked } = scan(fs.readFileSync(path.join(root, file), 'utf8'));
  for (const match of masked.matchAll(keyword)) {
    const open = match.index + match[0].length;
    const close = code.indexOf(match[1], open);
    const spec = code.slice(open, close);
    if (!/^\.{1,2}\//.test(spec)) continue;
    const target = path.resolve(root, path.dirname(file), spec.split('?')[0]);
    const candidates = [target, target.replace(/\.js$/, '.ts'), `${target}.js`, `${target}.mjs`, `${target}.ts`, path.join(target, 'index.js')];
    const rel = path.relative(root, target).split(path.sep).join('/');
    if (GENERATED.some((re) => re.test(rel))) continue;
    if (!candidates.some((c) => fs.existsSync(c))) {
      const line = code.slice(0, match.index).split('\n').length;
      missing.push(`${file}:${line} -> ${spec}`);
    }
  }
}
if (missing.length) {
  console.error(`Relative imports without a target (${missing.length}):`);
  for (const m of missing) console.error(`  ${m}`);
  process.exit(1);
}
console.log(`Relative imports: ${files.length} files checked, every target exists.`);
