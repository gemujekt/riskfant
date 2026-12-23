#!/usr/bin/env node
/**
 * Writes the inventory of third-party components from the two lock files:
 *   src/data/third-party-overview.js  list shown in the application under "Legal information"
 *   docs/THIRD_PARTY_NOTICES.md       the same list for readers of the repository, with open-core
 *
 *   node scripts/third-party-notices.mjs           writes both files
 *   node scripts/third-party-notices.mjs --check   exit code 1 when one of them is out of date
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MANUAL_THIRD_PARTY_COMPONENTS } from './lib/manual-third-party-inventory.mjs';
import { thirdPartyInventory } from './release-compliance-kit.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(resolve(root, file), 'utf8');

const quote = (text) => `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/** One component as an object literal, wrapped after 100 columns like the rest of the source. */
function literal(component) {
  const fields = Object.entries(component).map(([key, value]) => `${key}: ${quote(value)}`);
  const line = `  { ${fields.join(', ')} },`;
  return line.length <= 100 ? line : `  {\n${fields.map((f) => `    ${f},`).join('\n')}\n  },`;
}

function applicationComponents() {
  const seen = new Set();
  const packages = thirdPartyInventory(root)
    .map(({ name, version, license, scope }) => ({ name, version, license, scope }))
    .filter(({ name, version }) => {
      const id = `${name}@${version}`;
      if (name.startsWith('@riskfant/') || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  const manual = MANUAL_THIRD_PARTY_COMPONENTS.map(({ name, version, license, scope, source }) => ({
    name,
    version,
    license,
    scope,
    source,
  }));
  return { packages, manual };
}

function overviewSource({ packages, manual }) {
  const file = 'src/data/third-party-overview.js';
  const current = read(file);
  const start = 'export const THIRD_PARTY_COMPONENTS = Object.freeze([\n';
  const head = current.slice(0, current.indexOf(start) + start.length);
  return [file, `${head}${[...packages, ...manual].map(literal).join('\n')}\n]);\n`];
}

function openCoreComponents() {
  const { packages } = JSON.parse(read('open-core/package-lock.json'));
  const runtime = Object.keys(packages[''].dependencies || {});
  return Object.entries(packages)
    .filter(([key]) => key.startsWith('node_modules/'))
    .map(([key, pkg]) => {
      const name = key.slice('node_modules/'.length);
      return {
        name,
        version: pkg.version,
        license: pkg.license,
        scope: runtime.includes(name)
          ? 'Runtime (command-line tool and MCP server, bundled in riskfant-mcp.mjs)'
          : 'Tests',
      };
    })
    .sort((a, b) => a.scope.localeCompare(b.scope) || a.name.localeCompare(b.name));
}

const table = (components) =>
  [
    '| Component | Version | License | Scope |',
    '|---|---|---|---|',
    ...components.map((c) => `| ${c.name} | ${c.version} | ${c.license} | ${c.scope} |`),
  ].join('\n');

function noticesSource({ packages, manual }) {
  return [
    'docs/THIRD_PARTY_NOTICES.md',
    `# Third-party components

Generated from \`package-lock.json\` and \`open-core/package-lock.json\` by \`scripts/third-party-notices.mjs\`; the tests compare this file with the lock files. The scope column says whether a component is part of the built application (Runtime-Bundle) or only used to build and test it (Build-Toolchain). Full license texts of every component inside the application are in \`THIRD_PARTY_LICENSES.md\` of each release package (\`npm run release\`); the license texts of all packages also ship with each package in \`node_modules\`. Inline assets with their own license files: \`scripts/lib/feather.LICENSE\` (Feather icons, MIT) and \`scripts/vite-plugins/singlefile.LICENSE\` (vite-plugin-singlefile, MIT).

License elections for dual-licensed components: dompurify (MPL-2.0 OR Apache-2.0) is used under Apache-2.0; rgbcolor (MIT OR SEE LICENSE IN FEEL-FREE.md) is used under MIT.

${table([...packages, ...manual])}

## Developer tools (\`open-core/\`)

The command-line tool and the MCP server in \`open-core/\` have their own lock file. \`yaml\` is loaded at runtime and is part of the single-file MCP server \`riskfant-mcp.mjs\` of the release package, which carries its license text; the other packages are only used by the tests.

${table(openCoreComponents())}
`,
  ];
}

const components = applicationComponents();
const outdated = [overviewSource(components), noticesSource(components)].filter(
  ([file, text]) => read(file) !== text,
);
if (process.argv.includes('--check')) {
  if (outdated.length) {
    console.error(
      `out of date: ${outdated.map(([file]) => file).join(', ')}. Run: node scripts/third-party-notices.mjs`,
    );
    process.exit(1);
  }
  console.log(`ok ${components.packages.length} packages match the lock files`);
} else {
  for (const [file, text] of outdated) writeFileSync(resolve(root, file), text);
  console.log(outdated.length ? `wrote ${outdated.map(([file]) => file).join(', ')}` : 'up to date');
}
