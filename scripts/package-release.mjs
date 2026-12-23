#!/usr/bin/env node
// Assembles the release package of riskfant from the built application (npm run build):
// dist/release/riskfant-<version>/ with the application, license and
// attribution files, full license texts of every third-party component inside the application,
// SBOM and VEX as separate files and SHA-256 checksums. Run it through `npm run release`.
// The package is reproducible: all content derives from the build and the repository.
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { assertRuntimeLicenseEvidence, thirdPartyInventory } from './release-compliance-kit.mjs';
import { MANUAL_THIRD_PARTY_COMPONENTS } from './lib/manual-third-party-inventory.mjs';
import { pendingApprovals } from './content-pins.mjs';

const root = resolve(import.meta.dirname, '..');
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));
const buildDir = resolve(root, 'dist');
const name = `riskfant-${pkg.version}`;
const out = resolve(root, 'dist/release', name);

const fail = (message) => {
  console.error(`[release] ${message}`);
  process.exit(1);
};
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// A package carries only content the maintainers have approved in the state it is in.
const pending = pendingApprovals();
if (pending.length)
  fail(`approval pending for ${pending.join(', ')}; see scripts/content-pins.mjs --approve.`);

const htmlPath = resolve(buildDir, 'index.html');
if (!existsSync(htmlPath)) fail('dist/index.html is missing; run npm run build first.');
const html = readFileSync(htmlPath);

// SBOM and VEX are the documents embedded in the application, so both forms carry the same serial
// numbers. The external SBOM adds the SHA-256 of the HTML file, which the embedded form cannot hold.
const embedded = /<script id="riskfant-supply-chain" type="application\/json">([\s\S]*?)<\/script>/.exec(html.toString('utf8'));
if (!embedded) fail('index.html carries no embedded SBOM/VEX.');
const supplyChain = JSON.parse(embedded[1]);
const { sbom, vex } = supplyChain;
if (sbom?.bomFormat !== 'CycloneDX' || vex?.bomFormat !== 'CycloneDX') fail('embedded SBOM/VEX are not CycloneDX.');
const component = sbom.metadata.component;
component.hashes = [{ alg: 'SHA-256', content: sha256(html) }];
component.properties = (component.properties || []).filter((p) => p.name !== 'riskfant:embeddedIntegrity');
const builtAt = String(sbom.metadata.timestamp || '').slice(0, 10);

// Single-file MCP server for the AI proposals: built from
// open-core with the function the application build used, so the SHA-256 that the guide in the
// application names is the one of this file. A mismatch stops the release.
const { buildMcpBundle, mcpSha256NamedIn } = await import(
  pathToFileURL(resolve(root, 'open-core/scripts/bundle-mcp.mjs')).href
);
const mcp = await buildMcpBundle();
const mcpNamed = mcpSha256NamedIn(html.toString('utf8'));
if (mcpNamed !== mcp.sha256)
  fail(`riskfant-mcp.mjs: the application names ${mcpNamed || 'no checksum'}, the bundle is ${mcp.sha256}.`);
sbom.components = [
  ...(sbom.components || []),
  {
    type: 'application',
    'bom-ref': `application:riskfant-mcp@${mcp.version}`,
    name: 'riskfant-mcp',
    version: mcp.version,
    description: 'riskfant MCP server as a single file (catalogue, schemas and yaml included)',
    hashes: [{ alg: 'SHA-256', content: mcp.sha256 }],
    licenses: [{ expression: 'Apache-2.0 AND CC-BY-4.0 AND ISC' }],
    properties: [{ name: 'riskfant:file', value: mcp.fileName }],
  },
];

// yaml only builds and tests the application, but it is inside riskfant-mcp.mjs and therefore shipped.
const yamlComponent = sbom.components.find((c) => c.name === 'yaml');
if (!yamlComponent) fail('the SBOM does not list yaml, which riskfant-mcp.mjs contains.');
yamlComponent.scope = 'required';
yamlComponent.description = `npm package yaml@${yamlComponent.version}, bundled in riskfant-mcp.mjs; not part of index.html.`;
yamlComponent.properties = [
  ...(yamlComponent.properties || []).filter(
    (p) => !['riskfant:dependencyScope', 'riskfant:classificationReason'].includes(p.name),
  ),
  { name: 'riskfant:dependencyScope', value: 'runtime-bundle' },
  { name: 'riskfant:classificationReason', value: 'bundled-in-riskfant-mcp' },
];
sbom.dependencies = [
  ...(sbom.dependencies || []),
  { ref: `application:riskfant-mcp@${mcp.version}`, dependsOn: [yamlComponent['bom-ref']] },
];

// Full license texts of everything inside the application: npm packages of the runtime bundle and
// inline assets. Build tools are not distributed; they stay listed in the SBOM with scope "excluded".
assertRuntimeLicenseEvidence(root);
const runtime = thirdPartyInventory(root).filter((e) => e.dependencyScope === 'runtime-bundle');

// Some packages bundle code of other authors and keep their notices only as comments in the built
// file. These notices are collected from the locked package so that the license texts are complete.
const EMBEDDED_NOTICE_SOURCES = { jspdf: 'node_modules/jspdf/dist/jspdf.es.js' };
for (const entry of runtime) {
  const rel = EMBEDDED_NOTICE_SOURCES[entry.name];
  if (!rel) continue;
  const file = resolve(root, rel);
  if (!existsSync(file)) fail(`${rel} is missing; run npm ci first.`);
  const seen = new Set();
  const notices = [];
  for (const [block] of readFileSync(file, 'utf8').matchAll(/\/\*\*?[\s\S]*?\*\//g)) {
    if (!/@license|copyright|permission is hereby granted/i.test(block)) continue;
    const text = block
      .replace(/^\/\*\*?\s*/, '')
      .replace(/\s*\*\/$/, '')
      .split('\n')
      .map((line) => line.replace(/^\s*\* ?/, '').replace(/\s+$/, ''))
      .join('\n')
      .replace(/^@license\s*/, '')
      .trim();
    const key = text.replace(/\s+/g, ' ');
    if (!text || seen.has(key)) continue;
    seen.add(key);
    notices.push(text);
  }
  entry.licenseFiles = entry.licenseFiles.concat([
    { name: `Notices embedded in ${rel.split('/').pop()}`, text: notices.join('\n\n---\n\n') },
  ]);
}
const inline = MANUAL_THIRD_PARTY_COMPONENTS.filter((a) => a.scope !== 'Build-Toolchain').map((a) => ({
  name: a.name,
  version: a.version,
  license: a.license,
  homepage: a.source,
  licenseFiles: [{ name: a.licenseFile.split('/').pop(), text: readFileSync(resolve(root, a.licenseFile), 'utf8').replace(/\s+$/, '') }],
}));
const entries = runtime.concat(inline);
const table = [
  '| Component | Version | License | License files |',
  '|---|---|---|---|',
  ...entries.map((e) => `| ${e.name} | ${e.version} | ${e.license} | ${e.licenseFiles.map((f) => f.name).join(', ')} |`),
].join('\n');
const sections = entries
  .map((e) => {
    const source = e.homepage || e.repository || 'npm registry';
    const files = e.licenseFiles.map((f) => `### ${f.name}\n\n\`\`\`text\n${f.text}\n\`\`\``).join('\n\n');
    return `## ${e.name} ${e.version}\n\nLicense: ${e.license}. Source: ${source}\n\n${files}`;
  })
  .join('\n\n');
const thirdPartyLicenses = `# Third-party licenses

riskfant ${pkg.version}

This file contains the full license texts of every third-party component inside the application
(\`index.html\`): the npm packages of the runtime bundle and inline assets. Tools that are only used to
build the application are not part of it; they are listed in \`SBOM.cdx.json\` with scope \`excluded\`.

riskfant itself is licensed under the Apache License 2.0 (\`LICENSE\`); its threat catalogue content
under CC BY 4.0 (\`LICENSE-CONTENT.md\`). The licenses below apply to the third-party components only.

License elections for dual-licensed components: dompurify (MPL-2.0 OR Apache-2.0) is used under
Apache-2.0; rgbcolor (MIT OR SEE LICENSE IN FEEL-FREE.md) is used under MIT. Both elections are also
recorded as \`riskfant:concludedLicense\` in \`SBOM.cdx.json\`.

${table}

${sections}
`;

const MANUAL_FILES = ['riskfant-user-manual.html', 'riskfant-user-manual.pdf', 'riskfant-benutzerhandbuch.html', 'riskfant-benutzerhandbuch.pdf'];
const manualDir = process.env.RISKFANT_MANUAL_EDITIONS ? resolve(process.env.RISKFANT_MANUAL_EDITIONS) : null;
const manualRows = manualDir
  ? `| \`riskfant-user-manual.html\`, \`riskfant-user-manual.pdf\` | User manual (English), as a single HTML file and as PDF |
| \`riskfant-benutzerhandbuch.html\`, \`riskfant-benutzerhandbuch.pdf\` | User manual (German), as a single HTML file and as PDF |
`
  : '';
const manualDe = manualDir
  ? ', das Benutzerhandbuch als HTML-Datei und als PDF (\`riskfant-benutzerhandbuch\`, englisch \`riskfant-user-manual\`)'
  : '';
const readme = `# riskfant ${pkg.version}

**English** below. **Deutsch** weiter unten.

riskfant is structured AI risk assessment along the EU AI Act, GDPR/DPIA and an AI threat catalogue.
Open \`index.html\` in a current desktop browser (Chrome, Edge, Firefox or Safari). The application runs
locally, without a server, account or network connection. Assessments stay in your browser and leave it
only when you export them. riskfant supports your own professional judgement; it is not legal advice.

| File | Content |
|---|---|
| \`index.html\` | The application as a single file |
| \`favicon.svg\` | Browser tab icon |
| \`riskfant-mcp.mjs\` | MCP server for AI tools as a single file: Node.js 22.12 or later, no installation, no network; setup in the application under **Set up and use the MCP server** |
${manualRows}| \`LICENSE\` | Apache License 2.0 |
| \`NOTICE\` | Copyright and attribution notices; pass it on with every copy |
| \`LICENSE-CONTENT.md\` | License of the threat catalogue content (CC BY 4.0) |
| \`TRADEMARKS.md\` | How the name and logo may be used |
| \`THIRD_PARTY_LICENSES.md\` | Full license texts of all third-party components inside the application |
| \`SBOM.cdx.json\` | Component list (CycloneDX 1.6) of \`index.html\` and \`riskfant-mcp.mjs\` with their SHA-256 |
| \`VEX.cdx.json\` | Vulnerability assessment for this release (CycloneDX 1.6) |
| \`SHA256SUMS.txt\` | SHA-256 checksums of all files above |

Verify the package: \`shasum -a 256 -c SHA256SUMS.txt\` (macOS, Linux) or
\`Get-FileHash -Algorithm SHA256 index.html\` (Windows) and compare with \`SHA256SUMS.txt\`.
The application shows license, components and vulnerability assessment under **Legal information**.

If you pass the application on, include \`LICENSE\`, \`NOTICE\`, \`LICENSE-CONTENT.md\` and \`THIRD_PARTY_LICENSES.md\`, and mark
any changes you made. Modified versions need their own name (see \`TRADEMARKS.md\`).

Build date: ${builtAt}.${pkg.homepage ? ` Source code: ${pkg.homepage}.` : ''} Security reports: Patrick.Thoma@gemujekt.de, never in public issues.

---

riskfant ist eine strukturierte KI-Risikobewertung entlang EU AI Act, DSGVO/DSFA und eines
KI-Bedrohungskatalogs. Öffnen Sie \`index.html\` in einem aktuellen Desktop-Browser (Chrome, Edge,
Firefox oder Safari). Die Anwendung läuft lokal, ohne Server, Konto oder Netzverbindung. Bewertungen
bleiben im Browser und verlassen ihn nur, wenn Sie sie exportieren. riskfant unterstützt Ihre eigene
fachliche Bewertung und ersetzt keine Rechtsberatung.

Das Paket enthält die Anwendung, die Apache-Lizenz 2.0 (\`LICENSE\`), die Urheberhinweise (\`NOTICE\`),
die Lizenz der Kataloginhalte (\`LICENSE-CONTENT.md\`, CC BY 4.0), die Markenregeln (\`TRADEMARKS.md\`),
die vollständigen Lizenztexte der Komponenten Dritter (\`THIRD_PARTY_LICENSES.md\`), Komponentenliste
und Schwachstellenbewertung (\`SBOM.cdx.json\`, \`VEX.cdx.json\`)${manualDe}, den MCP-Server für
KI-Werkzeuge als einzelne Datei (\`riskfant-mcp.mjs\`, Node.js ab 22.12, ohne Installation) und die Prüfsummen
(\`SHA256SUMS.txt\`).

Prüfen Sie das Paket mit \`shasum -a 256 -c SHA256SUMS.txt\`. Wer die Anwendung weitergibt, legt
\`LICENSE\`, \`NOTICE\`, \`LICENSE-CONTENT.md\` und \`THIRD_PARTY_LICENSES.md\` bei und kennzeichnet eigene Änderungen. Veränderte
Fassungen brauchen einen eigenen Namen (siehe \`TRADEMARKS.md\`). Maßgeblich sind die englischen
Lizenztexte.

Baudatum: ${builtAt}.${pkg.homepage ? ` Quellcode: ${pkg.homepage}.` : ''} Sicherheitsmeldungen: Patrick.Thoma@gemujekt.de, nie über öffentliche Issues.
`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
writeFileSync(resolve(out, 'index.html'), html);
copyFileSync(resolve(buildDir, 'favicon.svg'), resolve(out, 'favicon.svg'));
writeFileSync(resolve(out, mcp.fileName), mcp.code, { mode: 0o755 });
for (const file of ['LICENSE', 'NOTICE', 'LICENSE-CONTENT.md', 'TRADEMARKS.md']) {
  if (!existsSync(resolve(root, file))) fail(`${file} is missing in the repository.`);
  copyFileSync(resolve(root, file), resolve(out, file));
}
// User manual: the repository keeps the Markdown version in manual/. The single-file HTML and PDF
// versions are release attachments only; the maintainers pass their folder in RISKFANT_MANUAL_EDITIONS.
// Without it the package is complete except for these four files.
for (const file of MANUAL_FILES) {
  if (!manualDir) break;
  if (!existsSync(resolve(manualDir, file))) fail(`${file} is missing in ${manualDir}.`);
  copyFileSync(resolve(manualDir, file), resolve(out, file));
}
writeFileSync(resolve(out, 'README.md'), readme);
writeFileSync(resolve(out, 'THIRD_PARTY_LICENSES.md'), thirdPartyLicenses);
writeFileSync(resolve(out, 'SBOM.cdx.json'), JSON.stringify(sbom, null, 2) + '\n');
writeFileSync(resolve(out, 'VEX.cdx.json'), JSON.stringify(vex, null, 2) + '\n');
const files = readdirSync(out).sort();
const sums = files.map((f) => `${sha256(readFileSync(resolve(out, f)))}  ${f}`).join('\n') + '\n';
writeFileSync(resolve(out, 'SHA256SUMS.txt'), sums);
console.log(`[release] ${name}: ${files.length + 1} files, ${entries.length} third-party components with license texts`);
console.log(`[release] ${out}`);
