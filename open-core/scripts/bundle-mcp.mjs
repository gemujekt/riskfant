#!/usr/bin/env node
// Bundles the riskfant MCP server into one self-contained file. Run from the open-core folder, the
// server needs `npm ci`, network access and a developer setup; the bundle carries the catalogue, the
// JSON schemas and the one runtime dependency (yaml, ISC) and runs with Node.js alone, offline, from
// any folder.
//
// The output is byte-identical for identical sources: no timestamps, no absolute paths. The release
// package ships it next to index.html, the application names its file, version and SHA-256.
//
// Usage: node open-core/scripts/bundle-mcp.mjs [--out=<file>] [--check]
//   --out    target file (default open-core/dist/riskfant-mcp.mjs; writes <file>.sha256 next to it)
//   --check  build in memory only and print the manifest
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const OPEN_CORE_DIR = resolve(HERE, '..');
const ROOT_DIR = resolve(OPEN_CORE_DIR, '..');
export const MCP_BUNDLE_FILE_NAME = 'riskfant-mcp.mjs';

const read = (rel) => readFileSync(join(OPEN_CORE_DIR, rel), 'utf8');

/**
 * Exact source rewrites that embed the files the server reads next to its modules. Each needle has
 * to occur exactly once; a change in the sources stops the bundle instead of shipping a server that
 * looks for files that are not there.
 */
function embedEdits() {
  const schemaRead = (file) => [
    `readFileSync(new URL('../schema/${file}', import.meta.url), 'utf8')`,
    JSON.stringify(read(`schema/${file}`)),
  ];
  return {
    'src/catalog.js': [
      schemaRead('catalog.schema.json'),
      [
        'const raw = readFileSync(path);',
        // The embedded bytes are the catalogue file itself, so its SHA-256 (catalogue hash in every
        // result) is the same as from the open-core folder. --catalog still reads a file.
        `const raw = path === DEFAULT_CATALOG_PATH ? Buffer.from(${JSON.stringify(read('catalog/riskfant-catalog.json'))}, 'utf8') : readFileSync(path);`,
      ],
    ],
    'src/proposals.js': [schemaRead('proposals.schema.json')],
    'src/assess.js': [schemaRead('system.schema.json')],
    'src/report-schema.js': [schemaRead('report.schema.json')],
  };
}

/**
 * yaml of the repository root. open-core has a lock file and, after `npm ci` there, an installation
 * of its own; the bundle must not depend on whether that folder exists or what is in it.
 */
export function rootYaml() {
  const require = createRequire(join(ROOT_DIR, 'package.json'));
  let packageFile;
  try {
    packageFile = require.resolve('yaml/package.json');
  } catch {
    throw new Error('bundle-mcp: yaml not found; run npm ci in the repository root first');
  }
  const { version, license } = JSON.parse(readFileSync(packageFile, 'utf8'));
  const wanted = JSON.parse(read('package.json')).dependencies.yaml;
  if (version !== wanted)
    throw new Error(
      `bundle-mcp: the repository root has yaml ${version}, open-core/package.json names ${wanted}; use one version in both`,
    );
  return { version, license, entry: require.resolve('yaml'), dir: dirname(packageFile) };
}

function embedPlugin(yamlEntry) {
  const edits = embedEdits();
  const seen = new Set();
  return {
    name: 'riskfant-mcp-embed',
    resolveId: (source) => (source === 'yaml' ? yamlEntry : null),
    transform(code, id) {
      const rel = relative(OPEN_CORE_DIR, id).split('\\').join('/');
      const list = edits[rel];
      if (!list) return null;
      seen.add(rel);
      let out = code;
      for (const [needle, replacement] of list) {
        const n = out.split(needle).length - 1;
        if (n !== 1)
          throw new Error(`bundle-mcp: ${rel}: expected the text once, found ${n}x: ${needle}`);
        out = out.replace(needle, () => replacement);
      }
      return { code: out, map: null };
    },
    buildEnd(error) {
      if (error) return;
      const missing = Object.keys(edits).filter((f) => !seen.has(f));
      if (missing.length) throw new Error(`bundle-mcp: modules not bundled: ${missing.join(', ')}`);
    },
  };
}

/** rolldown is the bundler of the application's Vite; resolved through Vite so hoisting does not matter. */
async function loadRolldown() {
  const require = createRequire(join(OPEN_CORE_DIR, 'package.json'));
  let vitePath;
  try {
    vitePath = require.resolve('vite');
  } catch {
    throw new Error('bundle-mcp: Vite not found; run npm ci in the repository root first');
  }
  const viteRequire = createRequire(vitePath);
  return import(pathToFileURL(viteRequire.resolve('rolldown')).href);
}

function header(version, yaml) {
  const yamlLicense = readFileSync(join(yaml.dir, 'LICENSE'), 'utf8').trim();
  return [
    '#!/usr/bin/env node',
    `// riskfant MCP server ${version}, single file: read-only, stdio, no network, no files written.`,
    '// Contains the riskfant threat catalogue and its JSON schemas. Requires Node.js 22.12 or later.',
    '// Usage: node riskfant-mcp.mjs [--catalog <file>] [--modern-only]',
    '//',
    '// Copyright gemujekt UG (haftungsbeschränkt). Licensed under the Apache License, Version 2.0;',
    '// the catalogue content under CC BY 4.0. Source: the open-core folder of the riskfant repository.',
    '//',
    `// Bundled third-party code: yaml ${yaml.version} (${yaml.license}).`,
    ...yamlLicense.split('\n').map((line) => (line ? `//   ${line}` : '//')),
    '',
  ].join('\n');
}

/**
 * Builds the bundle in memory.
 * @returns {Promise<{code: string, sha256: string, bytes: number, version: string, fileName: string}>}
 */
export async function buildMcpBundle() {
  const { rolldown } = await loadRolldown();
  const pkg = JSON.parse(read('package.json'));
  const yaml = rootYaml();
  const bundle = await rolldown({
    input: join(OPEN_CORE_DIR, 'bin/riskfant-mcp.mjs'),
    platform: 'node',
    // Module ids relative to open-core and no `// <module id>` markers: the bundle must not depend on
    // the folder it was built in (same bytes in the export stage and in a clone) nor name local paths.
    cwd: OPEN_CORE_DIR,
    experimental: { attachDebugInfo: 'none' },
    plugins: [embedPlugin(yaml.entry)],
    logLevel: 'warn',
    onwarn(warning, warn) {
      warn(warning);
    },
  });
  const { output } = await bundle.generate({
    format: 'esm',
    codeSplitting: false,
    sourcemap: false,
    comments: { legal: false, annotation: false, jsdoc: false },
  });
  await bundle.close();
  const chunks = output.filter((o) => o.type === 'chunk');
  if (chunks.length !== 1) throw new Error(`bundle-mcp: ${chunks.length} chunks instead of 1`);
  const body = chunks[0].code.replace(/^#![^\n]*\n/, '');
  // No module paths and no local folders in the shipped file.
  const leak = body.match(/node_modules\/|\/Users\/|\/home\/|\b[A-Z]:\\\\Users\\\\/);
  if (leak) throw new Error(`bundle-mcp: local path in the bundle: ${leak[0]}`);
  const code = header(pkg.version, yaml) + body;
  const buf = Buffer.from(code, 'utf8');
  return {
    code,
    sha256: createHash('sha256').update(buf).digest('hex'),
    bytes: buf.length,
    version: pkg.version,
    fileName: MCP_BUNDLE_FILE_NAME,
  };
}

/**
 * Writes the bundle and, unless `sidecar: false` (release package: SHA256SUMS.txt covers it),
 * `<file>.sha256` in sha256sum format.
 */
export async function writeMcpBundle(
  outFile = join(OPEN_CORE_DIR, 'dist', MCP_BUNDLE_FILE_NAME),
  { sidecar = true } = {},
) {
  const result = await buildMcpBundle();
  mkdirSync(dirname(outFile), { recursive: true });
  writeFileSync(outFile, result.code, { mode: 0o755 });
  if (sidecar) writeFileSync(`${outFile}.sha256`, `${result.sha256}  ${MCP_BUNDLE_FILE_NAME}\n`);
  return { ...result, file: outFile };
}

/** SHA-256 of the MCP server that a built application names (the define of scripts/vite-plugins/ui-theme.mjs). */
export function mcpSha256NamedIn(html) {
  const m = String(html).match(
    /fileName:\s*[`"']riskfant-mcp\.mjs[`"'][^}]*?sha256:\s*[`"']([0-9a-f]{64})[`"']/,
  );
  return m ? m[1] : null;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outArg = process.argv.find((a) => a.startsWith('--out='));
  if (process.argv.includes('--check')) {
    const manifest = await buildMcpBundle();
    delete manifest.code;
    console.log(JSON.stringify(manifest, null, 2));
  } else {
    const r = await writeMcpBundle(outArg ? resolve(outArg.slice(6)) : undefined);
    console.log(`${r.file}: ${r.bytes} bytes, sha256 ${r.sha256}, riskfant ${r.version}`);
  }
}
