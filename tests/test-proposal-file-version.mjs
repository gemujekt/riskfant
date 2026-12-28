/**
 * @file tests/test-proposal-file-version.mjs
 *
 * Unit gate for the format version check of the proposal file reader
 * (src/ui-v2/modules/vorschlaege/file.js). The reader accepts exactly formatVersion 1.0.0,
 * evidence kinds included, and refuses every other version before anything else is checked. The
 * example files of open-core serve as input, so reader and writer are checked against each other.
 *
 * Run: node tests/test-proposal-file-version.mjs
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  PROPOSALS_FORMAT_VERSION,
  canonicalJson,
  evidenceKind,
  parseProposalFile,
  sha256Hex,
} from '../src/ui-v2/modules/vorschlaege/file.js';
import { normalizeBlock, proposalsBlock } from '../src/ui-v2/modules/vorschlaege/doc.js';
import { loadCatalog } from '../open-core/src/catalog.js';
import { buildProposalFile } from '../open-core/src/proposals.js';

const example = (name) =>
  JSON.parse(
    readFileSync(
      new URL(`../open-core/examples/${name}/${name}.riskfant-proposals.json`, import.meta.url),
      'utf8',
    ),
  );

/** Catalogue context that knows exactly what the file names. */
function contextFor(file) {
  return {
    threats: new Map(
      file.proposals.map((p) => [
        p.threatId,
        { key: p.threatId, mitigationIds: new Set(Object.keys(p.mitigations || {})) },
      ]),
    ),
    profileOptions: Object.fromEntries(
      Object.entries(file.profile).map(([axis, ids]) => [axis, new Set(ids)]),
    ),
    riskModelId: 'riskfant-default',
    catalogVersion: file.catalog.version,
    rulesVersion: file.rulesVersion,
  };
}

/** The file with another format version and a matching checksum. */
async function withVersion(file, formatVersion) {
  const { integrity, ...payload } = structuredClone(file);
  payload.formatVersion = formatVersion;
  const payloadHash = await sha256Hex(canonicalJson(payload));
  return { ...payload, integrity: { ...integrity, payloadHash } };
}

let pass = 0;
let fail = 0;
async function test(name, fn) {
  try {
    await fn();
    pass++;
    console.log('  ✓', name);
  } catch (err) {
    fail++;
    console.error('  ✗', name, '\n     ', err && err.message);
  }
}

console.log('proposal file version');

await test('the reader knows format version 1.0.0', () => {
  assert.equal(PROPOSALS_FORMAT_VERSION, '1.0.0');
});

await test('a 1.0.0 file with evidence kinds is accepted', async () => {
  const file = example('recherche-assistent');
  assert.equal(file.formatVersion, '1.0.0');
  const kinds = new Set(file.proposals.flatMap((p) => p.evidence.map(evidenceKind)));
  assert.ok(kinds.has('document') && kinds.has('person') && kinds.has('assumption'));
  const r = await parseProposalFile(JSON.stringify(file), contextFor(file));
  assert.equal(r.ok, true, `${r.code}: ${r.errors.join(', ')}`);
  assert.deepEqual(r.warnings, []);
});

await test('a 1.0.0 file without evidence kinds is accepted; no kind means repository', async () => {
  const file = example('kundenservice-assistent');
  assert.ok(file.proposals.every((p) => p.evidence.every((e) => e.kind === undefined)));
  const r = await parseProposalFile(JSON.stringify(file), contextFor(file));
  assert.equal(r.ok, true, `${r.code}: ${r.errors.join(', ')}`);
  assert.equal(evidenceKind(r.file.proposals[0].evidence[0]), 'repository');
});

await test('a 1.1.0 file is refused as an unknown format version', async () => {
  for (const name of ['recherche-assistent', 'kundenservice-assistent']) {
    const file = await withVersion(example(name), '1.1.0');
    const r = await parseProposalFile(JSON.stringify(file), contextFor(file));
    assert.equal(r.ok, false, name);
    assert.equal(r.code, 'format-version', name);
    assert.deepEqual(r.errors, ['formatVersion 1.1.0'], name);
  }
});

await test('other versions are refused', async () => {
  const base = example('recherche-assistent');
  for (const [version, code] of [
    ['1.0.1', 'format-version'],
    ['1.2.0', 'format-version'],
    ['1.0', 'format-version'],
    ['2.0.0', 'wrong-format'],
    ['0.9.0', 'wrong-format'],
  ]) {
    const file = await withVersion(base, version);
    const r = await parseProposalFile(JSON.stringify(file), contextFor(file));
    assert.equal(r.ok, false, version);
    assert.equal(r.code, code, version);
  }
});

await test('text lengths count characters, as in the schema and in the builder of open-core', async () => {
  const symbol = String.fromCodePoint(0x1f512);
  const idx = loadCatalog();
  const build = (length) =>
    buildProposalFile(idx, {
      generator: 'g'.repeat(199) + symbol,
      system: { id: 'x', name: 'n'.repeat(199) + symbol },
      profile: { arch: ['rag'] },
      proposals: [
        {
          threatId: 'T-009',
          relevant: true,
          justification: 'j'.repeat(length - 1) + symbol,
          evidence: [{ path: 'a.md', note: 'n'.repeat(999) + symbol }],
          confidence: 'low',
        },
      ],
    });
  const { file } = build(4000);
  const r = await parseProposalFile(JSON.stringify(file), contextFor(file));
  assert.equal(r.ok, true, `${r.code}: ${r.errors.join(', ')}`);
  const threats = new Map([['T-009', { key: '9', mitigationIds: new Set() }]]);
  const stored = normalizeBlock(proposalsBlock(r.file, r.fileHash, () => '9'), threats);
  assert.equal(stored.items[9].proposal.justification, file.proposals[0].justification);
  assert.equal(stored.source.generator, file.generator);

  assert.equal(build(4001).ok, false);
  file.proposals[0].justification = `j${file.proposals[0].justification}`;
  const long = await withVersion(file, PROPOSALS_FORMAT_VERSION);
  assert.deepEqual((await parseProposalFile(JSON.stringify(long), contextFor(long))).errors, [
    '/proposals/0/justification',
  ]);
});

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
