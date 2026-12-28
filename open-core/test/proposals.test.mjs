import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Ajv2020 from 'ajv/dist/2020.js';
import { isCalendarDate } from '../src/schema.js';
import { loadCatalog } from '../src/catalog.js';
import {
  buildProposalFile,
  canonicalJson,
  evidenceKind,
  proposalsSchema,
  verifyProposalIntegrity,
} from '../src/proposals.js';
import { compileSchema } from '../src/schema.js';
import { createServer } from '../src/mcp/server.js';
import { META } from './helpers.mjs';

const idx = loadCatalog();
const NOW = new Date('2026-12-03T10:00:00.000Z');

export function sampleInput() {
  return {
    generator: 'Example agent (test)',
    system: {
      id: 'kundenservice-assistent',
      name: 'Kundenservice-Assistent',
      description: 'Chat auf der Website',
      language: 'de',
    },
    profile: {
      arch: ['rag'],
      purpose: ['directInteraction'],
      users: ['customersPublic'],
      roles: ['deployer'],
      phase: ['production'],
    },
    protectionNeed: 2,
    proposals: [
      {
        threatId: 'T-009',
        relevant: true,
        inherent: { likelihood: 4, exploitability: 4 },
        residual: { likelihood: 3, exploitability: 3 },
        justification: 'Öffentlich erreichbar; feste Prompt-Vorlage in src/prompt.ts.',
        mitigations: { 'T-009.mit.2': 'implemented', 'T-009.mit.1': 'planned' },
        evidence: [{ path: 'src/prompt.ts', lines: '1-40', note: 'Prompt-Vorlage' }],
        confidence: 'medium',
      },
      {
        threatId: 'T-046',
        relevant: false,
        justification: 'Kein dauerhaftes Gedächtnis.',
        evidence: [{ path: 'src/session.ts', note: 'Sitzung wird verworfen' }],
        confidence: 'high',
      },
    ],
  };
}

const withProposal = (patch) => {
  const input = sampleInput();
  input.proposals[0] = { ...input.proposals[0], ...patch };
  return input;
};
const rules = (r) => r.errors.map((e) => e.rule);

test('valid draft becomes a proposal file with catalogue stamp and integrity', () => {
  const r = buildProposalFile(idx, sampleInput(), { now: NOW });
  assert.equal(r.ok, true, JSON.stringify(r.errors));
  assert.equal(r.file.format, 'riskfant-proposals');
  assert.equal(r.file.formatVersion, '1.0.0');
  assert.equal(r.file.catalog.id, idx.data.catalog.id);
  assert.equal(r.file.catalog.sha256, idx.sha256);
  assert.equal(r.file.rulesVersion, idx.data.profile.rulesVersion);
  assert.equal(r.file.createdAt, '2026-12-03T10:00:00.000Z');
  assert.equal(r.fileName, 'kundenservice-assistent.riskfant-proposals.json');
  assert.equal(r.count, 2);
  assert.equal(verifyProposalIntegrity(r.file), true);
  const damaged = structuredClone(r.file);
  damaged.proposals[0].justification += ' x';
  assert.equal(verifyProposalIntegrity(damaged), false);
});

test('the file validates against the published schema (Ajv)', () => {
  const r = buildProposalFile(idx, sampleInput(), { now: NOW });
  const ajv = new Ajv2020({ strict: false, formats: { date: isCalendarDate }, allErrors: true });
  const ok = ajv.validate(proposalsSchema(), r.file);
  assert.equal(ok, true, JSON.stringify(ajv.errors));
});

test('canonical JSON sorts keys and drops whitespace', () => {
  assert.equal(
    canonicalJson({ b: 1, a: [true, { d: 'x', c: null }] }),
    '{"a":[true,{"c":null,"d":"x"}],"b":1}',
  );
});

test('rejections: unknown threat, mitigation, profile option, range, justification, evidence', () => {
  assert.deepEqual(rules(buildProposalFile(idx, withProposal({ threatId: 'T-999' }))), [
    'unknown-threat',
  ]);
  assert.deepEqual(
    rules(buildProposalFile(idx, withProposal({ mitigations: { 'T-010.mit.1': 'open' } }))),
    ['unknown-mitigation'],
  );
  const badProfile = sampleInput();
  badProfile.profile.arch = ['quantumOracle'];
  assert.deepEqual(rules(buildProposalFile(idx, badProfile)), ['unknown-profile-option']);
  assert.ok(
    rules(
      buildProposalFile(idx, withProposal({ inherent: { likelihood: 5, exploitability: 1 } })),
    ).every((x) => x === 'schema'),
  );
  assert.equal(buildProposalFile(idx, withProposal({ justification: '' })).ok, false);
  assert.equal(buildProposalFile(idx, withProposal({ evidence: [] })).ok, false);
  const twice = sampleInput();
  twice.proposals.push(structuredClone(twice.proposals[0]));
  assert.deepEqual(rules(buildProposalFile(idx, twice)), ['duplicate-threat']);
});

test('residual above inherent is rejected, values on not relevant are rejected', () => {
  const up = buildProposalFile(
    idx,
    withProposal({
      residual: { likelihood: 4, exploitability: 4 },
      inherent: { likelihood: 2, exploitability: 2 },
    }),
  );
  assert.deepEqual(rules(up), ['residual-above-inherent']);
  const nr = sampleInput();
  nr.proposals[1].inherent = { likelihood: 1, exploitability: 1 };
  assert.deepEqual(rules(buildProposalFile(idx, nr)), ['not-relevant-with-values']);
});

test('open values are allowed and produce no score check', () => {
  const r = buildProposalFile(idx, withProposal({ inherent: {}, residual: { likelihood: 1 } }));
  assert.equal(r.ok, true, JSON.stringify(r.errors));
});

test('warnings: implemented without effect, recommended threat without proposal', () => {
  const r = buildProposalFile(
    idx,
    withProposal({ residual: { likelihood: 4, exploitability: 4 } }),
  );
  assert.equal(r.ok, true);
  const w = r.warnings.map((x) => x.rule);
  assert.ok(w.includes('implemented-without-effect'));
  assert.ok(w.includes('recommended-without-proposal'));
});

test('a reduction that rests on planned mitigations only is pointed out, not refused', () => {
  const hits = (patch) =>
    buildProposalFile(idx, withProposal(patch), { now: NOW }).warnings.filter(
      (w) => w.rule === 'residual-reduced-only-planned',
    );
  const [hit, ...more] = hits({ mitigations: { 'T-009.mit.1': 'planned', 'T-009.mit.2': 'open' } });
  assert.deepEqual(more, []);
  assert.equal(hit.path, '/proposals/0');
  assert.match(hit.message, /^T-009: /);
  assert.deepEqual(hits({}), []);
  assert.deepEqual(hits({ mitigations: { 'T-009.mit.2': 'open' } }), []);
  const same = { likelihood: 4, exploitability: 4 };
  assert.deepEqual(hits({ mitigations: { 'T-009.mit.1': 'planned' }, residual: same }), []);
});

test('MCP tool build_proposal_file returns the file text and refuses invalid drafts', () => {
  const server = createServer();
  const call = (id, args) =>
    server.handle({
      jsonrpc: '2.0',
      id,
      method: 'tools/call',
      params: { name: 'build_proposal_file', arguments: args, _meta: META },
    });
  const good = call(1, sampleInput()).result;
  assert.notEqual(good.isError, true, JSON.stringify(good));
  const out = good.structuredContent;
  assert.equal(out.ok, true);
  const file = JSON.parse(out.text);
  assert.equal(file.format, 'riskfant-proposals');
  assert.equal(verifyProposalIntegrity(file), true);
  const bad = call(2, withProposal({ threatId: 'T-999' })).result;
  assert.equal(bad.isError, true);
  assert.match(bad.content[0].text, /T-999/);
  const schema = server.handle({
    jsonrpc: '2.0',
    id: 3,
    method: 'resources/read',
    params: { uri: 'riskfant://schema/proposals', _meta: META },
  }).result;
  assert.equal(JSON.parse(schema.contents[0].text).$id, 'urn:riskfant:schema:proposals:1');
});

// ── evidence kinds ──
const EVIDENCE = {
  repository: { path: 'src/prompt.ts', lines: '1-40', note: 'Prompt-Vorlage' },
  document: { kind: 'document', source: 'Vertrag', locator: 'Abschnitt 5', note: 'Zusage' },
  person: {
    kind: 'person',
    source: 'Datenschutzbeauftragte',
    date: '2026-12-01',
    note: 'Auskunft',
  },
  assumption: { kind: 'assumption', note: 'Nicht bestätigt' },
};
const ajvValid = (file) =>
  new Ajv2020({ strict: false, formats: { date: isCalendarDate }, allErrors: true }).validate(proposalsSchema(), file);

test('format version: a built file is 1.0.0, with and without evidence kinds', () => {
  assert.equal(buildProposalFile(idx, sampleInput(), { now: NOW }).file.formatVersion, '1.0.0');
  for (const kind of ['document', 'person', 'assumption']) {
    const r = buildProposalFile(idx, withProposal({ evidence: [EVIDENCE[kind]] }), { now: NOW });
    assert.equal(r.ok, true, `${kind}: ${JSON.stringify(r.errors)}`);
    assert.equal(r.file.formatVersion, '1.0.0', kind);
    assert.equal(verifyProposalIntegrity(r.file), true);
    assert.equal(ajvValid(r.file), true, kind);
    assert.equal(evidenceKind(r.file.proposals[0].evidence[0]), kind);
  }
  const named = buildProposalFile(
    idx,
    withProposal({ evidence: [{ kind: 'repository', ...EVIDENCE.repository }] }),
    { now: NOW },
  );
  assert.equal(named.ok, true, JSON.stringify(named.errors));
  assert.equal(named.file.formatVersion, '1.0.0');
  assert.equal(evidenceKind(EVIDENCE.repository), 'repository', 'no kind means repository');
});

test('format version: the schema accepts 1.0.0 with evidence kinds and refuses any other version', () => {
  const file = buildProposalFile(
    idx,
    withProposal({ evidence: [EVIDENCE.repository, EVIDENCE.document, EVIDENCE.assumption] }),
    { now: NOW },
  ).file;
  assert.equal(ajvValid(file), true);
  for (const version of ['1.1.0', '1.2.0', '2.0.0', '0.9.0', '1.0']) {
    assert.equal(ajvValid({ ...file, formatVersion: version }), false, version);
    const own = compileSchema(proposalsSchema())({ ...file, formatVersion: version });
    assert.equal(own.valid, false, `own validator: ${version}`);
  }
});

test('evidence kinds: wrong combinations are refused, by the own validator and by Ajv alike', () => {
  const bad = [
    { kind: 'document', note: 'ohne Quelle' },
    { kind: 'person', note: 'ohne Rolle' },
    { kind: 'assumption', path: 'src/x.ts', note: 'Annahme mit Pfad' },
    { kind: 'assumption', source: 'Vertrag', note: 'Annahme mit Quelle' },
    { kind: 'document', source: 'Vertrag', path: 'src/x.ts', note: 'beides' },
    { kind: 'document', source: 'Vertrag', url: 'https://example.org', note: 'Verweis nach außen' },
    { kind: 'person', source: 'Rolle', date: 'gestern', note: 'Datum' },
    { kind: 'website', source: 'x', note: 'unbekannte Art' },
    { kind: 'repository', note: 'ohne Pfad' },
    { source: 'Vertrag', note: 'ohne Art' },
    { kind: 'assumption' },
    { kind: 'assumption', note: '' },
    { kind: 'document', source: 'x'.repeat(501), note: 'zu lang' },
    { kind: 'assumption', note: 'x'.repeat(1001) },
  ];
  const good = buildProposalFile(idx, sampleInput(), { now: NOW }).file;
  for (const ev of bad) {
    const r = buildProposalFile(idx, withProposal({ evidence: [ev] }), { now: NOW });
    assert.equal(r.ok, false, JSON.stringify(ev).slice(0, 80));
    assert.ok(r.errors.every((e) => e.rule === 'schema'));
    const file = structuredClone(good);
    file.proposals[0].evidence = [ev];
    assert.equal(ajvValid(file), false, `Ajv: ${JSON.stringify(ev).slice(0, 80)}`);
  }
});

test('warning when a proposal rests on assumptions only', () => {
  const only = buildProposalFile(
    idx,
    withProposal({ evidence: [EVIDENCE.assumption, EVIDENCE.assumption] }),
    { now: NOW },
  );
  assert.equal(only.ok, true);
  const hit = only.warnings.filter((w) => w.rule === 'assumptions-only');
  assert.equal(hit.length, 1);
  assert.equal(hit[0].path, '/proposals/0');
  assert.match(hit[0].message, /^T-009: /);
  for (const evidence of [
    [EVIDENCE.assumption, EVIDENCE.document],
    [EVIDENCE.repository],
    [EVIDENCE.person],
  ]) {
    const r = buildProposalFile(idx, withProposal({ evidence }), { now: NOW });
    assert.ok(!r.warnings.some((w) => w.rule === 'assumptions-only'));
  }
});

test('MCP: the warning for assumptions reaches the answer of build_proposal_file', () => {
  const server = createServer();
  const out = server.handle({
    jsonrpc: '2.0',
    id: 1,
    method: 'tools/call',
    params: {
      name: 'build_proposal_file',
      arguments: withProposal({ evidence: [EVIDENCE.assumption] }),
      _meta: META,
    },
  }).result;
  assert.equal(out.isError, false);
  assert.ok(out.structuredContent.warnings.some((w) => w.rule === 'assumptions-only'));
  assert.equal(JSON.parse(out.structuredContent.text).formatVersion, '1.0.0');
});

test('example files are intact proposal files of format version 1.0.0', () => {
  for (const rel of [
    'examples/kundenservice-assistent/kundenservice-assistent.riskfant-proposals.json',
    'examples/recherche-assistent/recherche-assistent.riskfant-proposals.json',
  ]) {
    const file = JSON.parse(readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8'));
    assert.equal(file.formatVersion, '1.0.0', rel);
    assert.equal(verifyProposalIntegrity(file), true, rel);
    assert.equal(ajvValid(file), true, rel);
  }
});

test('texts with hidden characters are refused, with the place named', () => {
  for (const [name, ch] of [
    ['right-to-left override', '‮'],
    ['isolate', '⁦'],
    ['zero-width space', '​'],
    ['zero-width joiner', '‍'],
    ['word joiner', '⁠'],
    ['byte order mark', '﻿'],
    ['soft hyphen', '­'],
    ['control character', '\u0007'],
    ['null', '\u0000'],
    ['next line', '\u0085'],
    ['line separator', ' '],
    ['tag character', '\u{E0041}'],
    ['language tag', '\u{E0001}'],
    ['variation selector 16', '️'],
    ['mongolian variation selector', '᠋'],
    ['variation selector supplement', '\u{E0100}'],
    ['hangul filler', 'ㅤ'],
    ['halfwidth hangul filler', 'ﾠ'],
    ['combining grapheme joiner', '͏'],
    ['blank braille pattern', '⠀'],
    ['private use', ''],
    ['private use plane 15', '\u{F0000}'],
    ['unassigned code point', '͸'],
    ['noncharacter', '￿'],
    ['lone surrogate', '\uD800'],
  ]) {
    const inJustification = buildProposalFile(
      idx,
      withProposal({ justification: `Betroffen${ch}.` }),
    );
    assert.equal(inJustification.ok, false, name);
    assert.deepEqual(rules(inJustification), ['hidden-character'], name);
    assert.match(inJustification.errors[0].path, /\/proposals\/0\/justification$/);
    // The message names the threat and never repeats the character.
    assert.match(inJustification.errors[0].message, /T-\d{3}/, name);
    assert.equal(inJustification.errors[0].message.includes(ch), false, name);
    const inPath = buildProposalFile(
      idx,
      withProposal({ evidence: [{ path: `src/${ch}gpj.exe`, note: 'Aufruf' }] }),
    );
    assert.deepEqual(rules(inPath), ['hidden-character'], name);
    assert.match(inPath.errors[0].path, /\/evidence\/0\/path$/);
  }
  // Line break and tab are ordinary text.
  const plain = buildProposalFile(
    idx,
    withProposal({ justification: 'Zeile eins\r\n\tZeile zwei, Größe 5 µm, 日本語, العربية, 😀' }),
  );
  assert.equal(plain.ok, true, JSON.stringify(plain.errors));
});
