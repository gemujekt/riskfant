/**
 * @file tests/test-release-consistency.mjs
 * Statements about the release that have to follow the files they describe: inventory of third-party
 * components, licence annotations, checksum pins, paths named in the documentation, compared files.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';
import { evidencePins, pinApprovals, evidenceApprovalIsCurrent } from '../scripts/content-pins.mjs';
import { rootYaml } from '../open-core/scripts/bundle-mcp.mjs';
import {
  createEmbeddedSupplyChainDocuments,
  createReleaseSupplyChainDocuments,
} from '../scripts/release-compliance-kit.mjs';
import { resolveReferenceEvidence } from '../src/data/threats/reference-evidence.js';
import { getDefaultCatalog } from '../src/data/threats/index.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(resolve(root, file), 'utf8');
const json = (file) => JSON.parse(read(file));
const run = (...args) => spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8' });

test('third-party inventory equals the lock files', () => {
  const res = run('scripts/third-party-notices.mjs', '--check');
  assert.equal(res.status, 0, res.stderr);
});

// scripts/content-pins.mjs --check covers the approval manifest as well; the CI runs it.
test('checksum pins of the reference evidence are current', async () => {
  const evidence = json('src/data/threats/reference-evidence.json');
  const pinned = await evidencePins(evidence, json('src/data/threats/catalog.json'));
  for (const key of ['relationSetSha256', 'evidenceApprovalBindingSha256'])
    assert.equal(evidence[key], pinned[key], `${key}: run node scripts/content-pins.mjs --write`);
  assert.deepEqual(evidence.catalogBinding, pinned.catalogBinding);
});

test('changed content loses its approval until the maintainers give a new one', () => {
  const manifest = {
    status: 'approved-for-customer-release',
    packApprovals: [
      {
        packId: 'p',
        status: 'approved',
        coverageFingerprint: 'a',
        validForContentSourcesVersion: '1',
        approvedAt: '2026-12-01',
        approvedBy: { 'release-approval': 'x' },
      },
    ],
  };
  const pack = { packId: 'p', fingerprint: 'a', version: '1', sourceRefs: [] };
  assert.equal(pinApprovals(manifest, [pack], '1').packApprovals[0].status, 'approved');
  const changed = pinApprovals(manifest, [{ ...pack, fingerprint: 'b' }], '1');
  assert.equal(changed.packApprovals[0].status, 'pending');
  assert.equal(changed.status, 'pending-reapproval');
  const approved = pinApprovals(changed, [{ ...pack, fingerprint: 'b' }], '1', '2026-12-23T09:00:00Z');
  assert.equal(approved.packApprovals[0].approvedAt, '2026-12-23');
  assert.equal(approved.status, 'approved-for-customer-release');
  assert.equal(
    evidenceApprovalIsCurrent({ version: '2', humanApproval: { status: 'approved', evidenceVersion: '1' } }),
    false,
  );
});

test('every framework reference of the catalogue resolves to its source, on any date', () => {
  const missing = [];
  for (const threat of getDefaultCatalog().threats)
    for (const [framework, clauses] of Object.entries(threat.mappings || {}))
      for (const clause of clauses) {
        const evidence = resolveReferenceEvidence(threat.id, framework, clause, { threat });
        if (!evidence?.sourceUrl) missing.push(`${threat.id} ${framework} ${clause}`);
        else assert.ok(!('nextReviewAt' in evidence));
      }
  assert.deepEqual(missing, []);
});

test('yaml has one version in both lock files, and the MCP server takes it from the root', () => {
  const version = (file) => json(file).packages['node_modules/yaml'].version;
  assert.equal(version('package-lock.json'), version('open-core/package-lock.json'));
  assert.ok(rootYaml().entry.startsWith(resolve(root, 'node_modules/yaml/')));
});

test('REUSE.toml: no license for the logo, and a text for every license it names', () => {
  const toml = read('REUSE.toml');
  for (const [, expression] of toml.matchAll(/SPDX-License-Identifier = "([^"]+)"/g))
    for (const id of expression.split(/ AND | OR /))
      assert.ok(existsSync(resolve(root, 'LICENSES', `${id}.txt`)), id);
  const logo = toml.split('[[annotations]]').find((b) => b.includes('LicenseRef-riskfant-logo'));
  for (const path of ['brands/riskfant/themes/riskfant/*.svg', 'riskfant-logo-*.svg', 'social-preview.png'])
    assert.ok(logo.includes(path), path);
});

test('files named in the documentation exist', () => {
  const docs = execFileSync('git', ['ls-files', '*.md'], { cwd: root, encoding: 'utf8' })
    .split('\n')
    .filter((f) => f && !f.startsWith('manual/') && existsSync(resolve(root, f)));
  const missing = [];
  for (const doc of docs)
    for (const [, path] of read(doc).matchAll(/`((?:src|scripts|open-core|tests|packages|docs|\.github)\/[\w./-]+\.\w+)`/g))
      if (
        !existsSync(resolve(root, path)) &&
        !existsSync(resolve(root, 'open-core', path)) &&
        path !== '.github/workflows/riskfant.yml' // the file a reader creates in the own repository
      )
        missing.push(`${doc}: ${path}`);
  assert.deepEqual(missing, []);
});

test('the release workflow attests the compared files only', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /scripts\/verify-release\.mjs package --out=verified\.sha256/);
  assert.match(workflow, /subject-checksums: verified\.sha256/);
  assert.doesNotMatch(workflow, /subject-checksums: .*SHA256SUMS/);
});

const embedded = createEmbeddedSupplyChainDocuments({
  projectRoot: root,
  brand: 'riskfant',
  version: '0.0.0',
  variant: 'test',
  builtAt: '2026-12-26T00:00:00.000Z',
  pre: { report: { npmAudit: { ran: false } } },
});
const released = createReleaseSupplyChainDocuments({
  ...embedded,
  htmlSha256: '0'.repeat(64),
  mcp: { version: '0.0.0', sha256: '1'.repeat(64), fileName: 'riskfant-mcp.mjs' },
});

test('SBOM and VEX conform to the CycloneDX 1.6 schema, in the application and in the package', () => {
  const schema = (name) => json(`tests/fixtures/cyclonedx-1.6/${name}.schema.json`);
  // Formats that Ajv 6 does not know.
  const ajv = new Ajv({
    allErrors: true,
    unknownFormats: ['idn-email', 'iri-reference'],
    logger: false,
  });
  const conforms = ajv
    .addSchema([schema('spdx'), schema('jsf-0.82')])
    .compile(schema('bom-1.6'));
  for (const [place, documents] of Object.entries({ embedded, released }))
    for (const [name, document] of Object.entries(documents))
      assert.ok(conforms(document), `${place} ${name}: ${ajv.errorsText(conforms.errors)}`);
});

test('the VEX of the package lists the components of its SBOM and names no other file', () => {
  const inventory = ({ components }) => components.map((c) => [c['bom-ref'], c.version, c.scope]);
  const figures = ({ metadata }) =>
    Object.fromEntries(metadata.component.properties.map((p) => [p.name, p.value]));
  for (const { sbom, vex } of [embedded, released]) {
    assert.deepEqual(inventory(vex), inventory(sbom));
    assert.equal(figures(vex)['riskfant:sbomComponentsTotal'], String(sbom.components.length));
    const files = JSON.stringify(vex).match(/\b[\w-]+(\.[\w-]+)*\.(json|txt|md|mjs|html)\b/g);
    assert.deepEqual([...new Set(files)], ['SBOM.cdx.json']);
  }
});

test('the MCP server and yaml are in the SBOM of the package, not in the application', () => {
  const refs = ({ sbom }) =>
    sbom.components.filter((c) => c.scope === 'required').map((c) => c['bom-ref']);
  const yaml = embedded.sbom.components.find((c) => c.name === 'yaml')['bom-ref'];
  const added = refs(released).filter((ref) => !refs(embedded).includes(ref));
  assert.deepEqual(added.sort(), ['application:riskfant-mcp@0.0.0', yaml]);
  // index.html is the root of the graph and does not contain them.
  const edges = new Map(released.sbom.dependencies.map((d) => [d.ref, d.dependsOn]));
  const seen = new Set();
  const visit = (ref) => {
    if (seen.has(ref)) return;
    seen.add(ref);
    (edges.get(ref) || []).forEach(visit);
  };
  visit(released.sbom.metadata.component['bom-ref']);
  assert.ok(!added.some((ref) => seen.has(ref)));
  assert.deepEqual(edges.get('application:riskfant-mcp@0.0.0'), [yaml]);
});

test('text files have the same line ends on every system', () => {
  assert.match(read('.gitattributes'), /^\* text=auto eol=lf$/m);
});
