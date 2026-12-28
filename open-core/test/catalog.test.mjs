import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import Ajv2020 from 'ajv/dist/2020.js';
import { isCalendarDate } from '../src/schema.js';
import { OPEN_CORE, IN_APP_REPO, runCli } from './helpers.mjs';
import {
  loadCatalog,
  validateCatalog,
  catalogSchema,
  searchThreats,
  recommend,
} from '../src/index.js';
import { compileSchema } from '../src/schema.js';

const catalogPath = resolve(OPEN_CORE, 'catalog/riskfant-catalog.json');
const raw = JSON.parse(readFileSync(catalogPath, 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: false, formats: { date: isCalendarDate } });
const ajvCatalog = ajv.compile(catalogSchema());

test('bundled catalogue is valid (own validator and Ajv agree)', () => {
  assert.deepEqual(validateCatalog(raw).errors, []);
  assert.equal(ajvCatalog(raw), true, JSON.stringify(ajvCatalog.errors?.slice(0, 5)));
});

test(
  'catalogue export is reproducible and up to date with the application source',
  { skip: !IN_APP_REPO },
  () => {
    const res = spawnSync(
      process.execPath,
      [resolve(OPEN_CORE, 'scripts/export-catalog.mjs'), '--check'],
      { encoding: 'utf8' },
    );
    assert.equal(res.status, 0, res.stderr);
  },
);

test('stable identifiers, licence and provenance on every entry', () => {
  loadCatalog(catalogPath);
  const ids = raw.threats.map((t) => t.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const t of raw.threats) {
    assert.match(t.id, /^T-\d{3}$/);
    assert.ok(t.license, `${t.id} licence`);
    assert.equal(t.provenance.sourceId, t.id);
    for (const m of t.mitigations) assert.ok(m.id.startsWith(`${t.id}.mit.`));
    assert.ok(t.name.de && t.name.en, `${t.id} bilingual`);
  }
  assert.ok(
    raw.threats.every((t) => t.status === 'active'),
    'the catalogue holds active threats only',
  );
});

test('catalogue is complete: legal applicability, relations, incidents, EU AI Act status', () => {
  assert.equal(raw.catalog.edition, undefined);
  const legal = raw.threats.flatMap((t) => t.legalApplicability || []);
  const byFw = legal.reduce((m, a) => ({ ...m, [a.framework]: (m[a.framework] || 0) + 1 }), {});
  for (const fw of ['euAiAct', 'gdpr', 'dora', 'gpaiCop']) assert.ok(byFw[fw] > 0, fw);
  assert.ok(legal.every((a) => a.appliesWhen.de && a.appliesWhen.en));
  assert.ok(raw.threats.some((t) => t.relations?.length));
  assert.ok(raw.threats.some((t) => t.incidents?.length));
  const ai = raw.catalog.legalStatus.euAiAct.instruments.map((x) => x.id);
  assert.deepEqual(ai, ['eu-ai-act-2024-1689', 'eu-ai-act-digital-omnibus-oj']);
  assert.match(raw.catalog.legalStatus.verifiedAt, /^\d{4}-\d{2}-\d{2}$/);
});

test('replaced application dates of the AI Act name the date that applies instead', () => {
  const [original, amending] = raw.catalog.legalStatus.euAiAct.instruments;
  const milestone = (id) => original.applicationSchedule.find((m) => m.id === id);
  const annexIII = milestone('general-and-annex-iii');
  assert.equal(annexIII.applicableFrom, '2026-08-02');
  assert.equal(annexIII.replacedBy.applicableFrom, '2027-12-02');
  assert.match(annexIII.replacedBy.scope.en, /Annex III\..*original date applies/);
  const annexI = milestone('annex-i-product-systems');
  assert.equal(annexI.applicableFrom, '2027-08-02');
  assert.equal(annexI.replacedBy.applicableFrom, '2028-08-02');
  for (const { replacedBy } of [annexIII, annexI]) {
    assert.equal(replacedBy.instrument, amending.id);
    assert.ok(
      amending.applicationSchedule.some(
        (m) => m.id === replacedBy.id && m.applicableFrom === replacedBy.applicableFrom,
      ),
    );
    assert.ok(replacedBy.scope.de && replacedBy.scope.en);
  }
});

test(
  'legal applicability and relations equal the application source',
  { skip: !IN_APP_REPO },
  () => {
    const src = JSON.parse(
      readFileSync(resolve(OPEN_CORE, '../src/data/threats/catalog.json'), 'utf8'),
    );
    for (const t of src.threats) {
      const mine = raw.threats.find((x) => x.id === t.id);
      const expected = Object.entries(t.mappingApplicability || {}).flatMap(([fw, list]) =>
        list.map((a) => ({
          framework: fw,
          clause: a.clause,
          scope: a.scope,
          appliesWhen: a.appliesWhen,
          ...(a.legalBasis ? { legalBasis: a.legalBasis } : {}),
        })),
      );
      assert.deepEqual(mine.legalApplicability || [], expected, t.id);
      assert.deepEqual(
        (mine.relations || []).map((r) => r.target),
        (t.relations || []).map((r) => r.targetId),
        t.id,
      );
      assert.equal((mine.incidents || []).length, (t.incidentEvidence || []).length, t.id);
    }
  },
);

test('integrity rules reject broken references', () => {
  const broken = structuredClone(raw);
  broken.threats[0].successors = ['T-999'];
  broken.threats[1].mitigations[0].id = 'T-999.mit.1';
  broken.profile.axes.arch[0].recommended.push('T-998');
  broken.threats[2].group = 'nope';
  broken.threats.push(structuredClone(broken.threats[3]));
  broken.threats[4].relations = [{ type: 'overlaps', target: 'T-997' }];
  broken.threats[5].legalApplicability = [
    { framework: 'nope', clause: 'x', scope: 'y', appliesWhen: { de: 'a', en: 'b' } },
  ];
  const msgs = validateCatalog(broken)
    .errors.map((e) => e.message)
    .join('\n');
  for (const part of [
    'unknown successor T-999',
    'does not belong',
    'unknown threat T-998',
    'unknown group',
    'duplicate threat id',
    'unknown relation target T-997',
    'unknown framework nope',
  ]) {
    assert.ok(msgs.includes(part), part);
  }
});

test('risk levels: fixed ids in ascending order, the last one covers the highest score', () => {
  const withBands = (mutate) => {
    const c = structuredClone(raw);
    mutate(c.scoring.bands);
    return c;
  };
  for (const [name, mutate, message] of [
    ['reversed', (b) => b.reverse(), /low, medium, high, critical/],
    ['renamed', (b) => b.forEach((x, i) => (x.id = 'abcd'[i])), /low, medium, high, critical/],
    ['one missing', (b) => b.splice(1, 1), /low, medium, high, critical/],
    ['same limit twice', (b) => (b[1].max = b[0].max), /ascend/],
    ['no limit in the middle', (b) => (b[1].max = null), /ascend/],
    ['highest score not covered', (b) => (b[2].max = 9) && (b[3].max = 10), /highest score 11/],
  ]) {
    const { valid, errors } = validateCatalog(withBands(mutate));
    assert.equal(valid, false, name);
    assert.ok(
      errors.some((e) => e.path.startsWith('/scoring/bands') && message.test(e.message)),
      `${name}: ${JSON.stringify(errors)}`,
    );
  }
  assert.equal(validateCatalog(withBands((b) => (b[3].max = null))).valid, true);

  const dir = mkdtempSync(join(tmpdir(), 'riskfant-catalog-'));
  const path = join(dir, 'catalog.json');
  writeFileSync(path, JSON.stringify(withBands((b) => b.reverse())));
  assert.equal(runCli(['catalog', 'validate', path]).code, 2);
  const example = resolve(OPEN_CORE, 'examples/hr-knowledge-assistant/riskfant.yaml');
  assert.equal(runCli(['assess', example, '--catalog', path]).code, 3);
  rmSync(dir, { recursive: true });
});

test('schema violations are detected by both validators', () => {
  const variants = [
    (c) => delete c.threats[0].license,
    (c) => (c.threats[0].id = 'X-1'),
    (c) => (c.threats[0].name = { de: 'nur deutsch' }),
    (c) => (c.catalog.version = '4.0'),
    (c) => (c.threats[0].unknownField = 1),
    (c) => (c.format = 'other'),
  ];
  for (const mutate of variants) {
    const c = structuredClone(raw);
    mutate(c);
    assert.equal(validateCatalog(c).valid, false, mutate.toString());
    assert.equal(ajvCatalog(c), false, mutate.toString());
  }
});

test('validator refuses schema keywords it does not implement', () => {
  assert.throws(() => compileSchema({ type: 'object', patternProperties: {} }), /not supported/);
});

test('search by text, group and framework reference', () => {
  const idx = loadCatalog(catalogPath);
  assert.ok(searchThreats(idx, { query: 'prompt injection' }).some((t) => t.id === 'T-009'));
  assert.ok(searchThreats(idx, { framework: 'owasp', reference: 'LLM01' }).length > 0);
  assert.ok(
    searchThreats(idx, { group: 'G03-prompt-attacks' }).every(
      (t) => t.group === 'G03-prompt-attacks',
    ),
  );
  assert.ok(searchThreats(idx, {}).every((t) => t.status === 'active'));
});

test(
  'recommendation matches the assessment application for many profiles',
  { skip: !IN_APP_REPO },
  async () => {
    const app = await import(resolve(OPEN_CORE, '../src/threat-profiles/system-profile-model.js'));
    const idx = loadCatalog(catalogPath);
    const axes = Object.fromEntries(
      ['arch', 'purpose', 'users', 'roles', 'phase'].map((a) => [
        a,
        raw.profile.axes[a].map((o) => o.id),
      ]),
    );
    let seed = 7;
    const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const profiles = [{ arch: [], purpose: [], users: [], roles: [], phase: [] }];
    for (const [axis, ids] of Object.entries(axes))
      for (const id of ids)
        profiles.push({ arch: [], purpose: [], users: [], roles: [], phase: [], [axis]: [id] });
    for (let i = 0; i < 300; i++) {
      const p = {};
      for (const [axis, ids] of Object.entries(axes)) p[axis] = ids.filter(() => rnd() < 0.18);
      profiles.push(p);
    }
    const active = raw.threats.filter((t) => t.status === 'active').map((t) => t.id);
    for (const p of profiles) {
      const mine = recommend(idx, p);
      for (const id of active) {
        const theirs = app.recommendationFor(id, { ...p, schemaVersion: 1 });
        const level = mine.details[id]?.level ?? null;
        assert.equal(level, theirs.level, `${id} ${JSON.stringify(p)}`);
        if (level) {
          assert.deepEqual(mine.details[id].reasons, theirs.reasons, `${id} reasons`);
          assert.equal(
            mine.details[id].higherSeverity,
            theirs.higherSeverity,
            `${id} higherSeverity`,
          );
        }
      }
    }
  },
);

test('a knowledge assistant gets every recommendation of an LLM application', () => {
  const idx = loadCatalog(catalogPath);
  const recommended = (arch, purpose = []) =>
    recommend(idx, { arch, purpose, users: [], roles: [], phase: [] }).levels.recommended;
  const rag = recommended(['rag']);
  const own = raw.profile.axes.arch.find((o) => o.id === 'rag').recommended;
  for (const id of [...own, ...recommended(['llmApp'])]) assert.ok(rag.includes(id), id);
  assert.ok(recommended(['rag'], ['directInteraction']).includes('T-055'));
});

test('score bands match the assessment application', { skip: !IN_APP_REPO }, async () => {
  const app = await import(resolve(OPEN_CORE, '../src/data/threats/scoring.js')).catch((e) => {
    throw new Error(
      'The bands of the application could not be loaded, so they were not compared. Run npm ci and npm run build:domain-core in the repository root first.',
      { cause: e },
    );
  });
  const { scoreBand } = await import('../src/catalog.js');
  const idx = loadCatalog(catalogPath);
  for (let s = 0; s <= 11; s++)
    assert.equal(scoreBand(idx, s).id, app.riskBand(s).id, `score ${s}`);
});

test('licences: code Apache-2.0, every catalogue entry CC-BY-4.0, licence files shipped', () => {
  const pkg = JSON.parse(readFileSync(resolve(OPEN_CORE, 'package.json'), 'utf8'));
  assert.equal(pkg.license, 'Apache-2.0');
  assert.ok(pkg.files.includes('LICENSE'));
  assert.match(
    readFileSync(resolve(OPEN_CORE, 'LICENSE'), 'utf8'),
    /Apache License\s+Version 2\.0, January 2004/,
  );
  assert.match(readFileSync(resolve(OPEN_CORE, 'catalog/LICENSE.md'), 'utf8'), /CC BY 4\.0/);
  assert.equal(raw.catalog.license, 'CC-BY-4.0');
  assert.ok(raw.threats.every((t) => t.license === 'CC-BY-4.0'));
});

test('every incident carries a German and an English text', () => {
  for (const t of raw.threats) {
    for (const incident of t.incidents || []) {
      assert.equal(typeof incident.what.de, 'string', t.id);
      assert.equal(typeof incident.what.en, 'string', t.id);
      assert.ok(incident.what.de.trim() && incident.what.en.trim(), t.id);
    }
  }
});
