/**
 * Assessment state: resolver matrix, seal and writers of the
 * threat-assessment-state.v1 contract.
 *
 * Runs against the built core (dist), like the other characterization tests.
 * The fixtures under fixtures/assessment-state/ describe input, optional
 * writer operations and the expected per-panel status, values and origins.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const core = await import('../dist/index.js');
const { ISO_3X3_RISK_MODEL, RISKFANT_DEFAULT_RISK_MODEL } =
  await import('../dist/risk-model/descriptors/index.js');

const MODELS = { 'riskfant-default': RISKFANT_DEFAULT_RISK_MODEL, 'iso-3x3': ISO_3X3_RISK_MODEL };
const fixtureDir = resolve(__dirname, 'fixtures/assessment-state');
const FIXTURES = readdirSync(fixtureDir)
  .filter((name) => name.endsWith('.json'))
  .sort()
  .map((name) => JSON.parse(readFileSync(resolve(fixtureDir, name), 'utf8')));

const clone = (value) => JSON.parse(JSON.stringify(value));

function deepAssign(target, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype')
      throw new Error(`fixture key not allowed: ${key}`);
    if (value && typeof value === 'object' && !Array.isArray(value) && target[key]) {
      deepAssign(target[key], value);
    } else {
      target[key] = value;
    }
  }
}

function applyOps(fx) {
  const model = MODELS[fx.model];
  let entry = fx.input === null ? core.blankEntry() : clone(fx.input);
  for (const op of fx.ops || []) {
    if (op.fn === 'withRelevant') entry = core.withRelevant(entry, op.value);
    else if (op.fn === 'withPanelAxisValue') {
      entry = core.withPanelAxisValue(entry, op.panel, op.axis, op.value, MODELS[op.model] || model);
    } else if (op.fn === 'tamper') {
      // Write that bypasses the writers (hand edit / another writer): values change, block stays.
      entry = clone(entry);
      deepAssign(entry, op.set);
    } else if (op.fn === 'reseal') {
      // A sealed entry whose values come from another scale.
      entry = clone(entry);
      entry.assessmentState.seal = core.computeAssessmentSeal(entry);
    } else {
      throw new Error(`${fx.id}: unknown op ${op.fn}`);
    }
  }
  return { entry, model };
}

test('fixture inventory: 15 cases incl. the named key cases', () => {
  assert.equal(FIXTURES.length, 15);
  const ids = FIXTURES.map((fx) => fx.id);
  for (const needle of ['unsealed-full-values', 'seal-mismatch-rewrite', 'out-of-scale-sealed']) {
    assert.ok(
      ids.some((id) => id.endsWith(needle)),
      `missing fixture ${needle}`,
    );
  }
});

for (const fx of FIXTURES) {
  test(`fixture ${fx.id}`, () => {
    const { entry, model } = applyOps(fx);
    const normalized = core.normalizeEntry(entry);
    const threat = core.resolveThreatAssessment(entry, model);
    assert.equal(threat.status, fx.expect.threat, `${fx.id}: threat status`);

    for (const panel of ['inherent', 'residual']) {
      const exp = fx.expect[panel];
      const got = core.resolvePanelAssessment(entry, panel, model);
      assert.equal(got.status, exp.status, `${fx.id}/${panel}: status`);
      if ('score' in exp) assert.equal(got.score, exp.score, `${fx.id}/${panel}: score`);
      if ('origin' in exp) assert.equal(got.origin, exp.origin, `${fx.id}/${panel}: origin`);
      if ('missingAxes' in exp) assert.deepEqual(got.missingAxes, exp.missingAxes);
      if ('invalidAxes' in exp) assert.deepEqual(got.invalidAxes, exp.invalidAxes);
      if (got.status !== 'assessed') assert.equal(got.score, null, 'only assessed has a score');
    }

    if (fx.expect.values) {
      assert.deepEqual(
        { s: normalized.s, brutto: normalized.brutto, netto: normalized.netto },
        fx.expect.values,
        `${fx.id}: canonical values`,
      );
    }
    if (fx.expect.modelValues) {
      assert.deepEqual(normalized.modelValues, fx.expect.modelValues, `${fx.id}: model values`);
    }
    assert.equal(normalized.begruendung, fx.expect.justification, `${fx.id}: justification`);
    const { seal, ...block } = normalized.assessmentState;
    assert.deepEqual(
      { inherent: block.inherent, residual: block.residual },
      fx.expect.origins,
      `${fx.id}: origin per panel`,
    );
    assert.equal(block.v, 1);
    assert.equal(seal, core.computeAssessmentSeal(normalized), `${fx.id}: block sealed`);
    if (fx.expect.seal) assert.equal(seal, fx.expect.seal, `${fx.id}: seal golden (FNV-1a-32)`);
    assert.equal(core.validateAssessmentStateBlock(normalized.assessmentState), true);
    assert.equal(core.hasThreatAssessmentData(entry), fx.expect.hasThreatAssessmentData);

    // Idempotency: normalizing the canonical form changes nothing.
    assert.deepEqual(core.normalizeEntry(normalized), normalized, `${fx.id}: idempotent`);
    assert.deepEqual(
      core.normalizeEntry(clone(normalized)),
      normalized,
      `${fx.id}: idempotent after JSON round-trip`,
    );

    if (fx.expect.classicUnderDefault) {
      for (const [panel, status] of Object.entries(fx.expect.classicUnderDefault)) {
        assert.equal(
          core.resolvePanelAssessment(entry, panel, RISKFANT_DEFAULT_RISK_MODEL).status,
          status,
          `${fx.id}/${panel}: the classic storage resolves on its own`,
        );
      }
    }
  });
}

test('blankEntry: both panels unassessed, score null, block complete and sealed', () => {
  const blank = core.blankEntry();
  for (const panel of ['inherent', 'residual']) {
    const r = core.resolvePanelAssessment(blank, panel, RISKFANT_DEFAULT_RISK_MODEL);
    assert.equal(r.status, 'unassessed');
    assert.equal(r.score, null);
    assert.equal(r.band, null);
  }
  assert.equal(core.validateAssessmentStateBlock(blank.assessmentState), true);
  assert.equal(blank.assessmentState.seal, core.computeAssessmentSeal(blank));
});

test('explicit {s:0,lto:0,vf:0} set through the writers is assessed with score 0', () => {
  let e = core.blankEntry();
  for (const axis of ['s', 'lto', 'vf']) {
    e = core.withPanelAxisValue(e, 'inherent', axis, 0, RISKFANT_DEFAULT_RISK_MODEL);
  }
  const r = core.resolvePanelAssessment(e, 'inherent', RISKFANT_DEFAULT_RISK_MODEL);
  assert.equal(r.status, 'assessed');
  assert.equal(r.score, 0);
  assert.equal(r.band.id, RISKFANT_DEFAULT_RISK_MODEL.bands[0].id);
});

test('resolver normalizes raw data itself: values without a block are never assessed', () => {
  const raw = { relevant: true, s: 2, brutto: { lto: 3, vf: 1 }, netto: { lto: 0, vf: 0 } };
  for (const panel of ['inherent', 'residual']) {
    const r = core.resolvePanelAssessment(raw, panel, RISKFANT_DEFAULT_RISK_MODEL);
    assert.equal(r.status, 'unassessed');
    assert.equal(r.score, null);
  }
});

test('seal mismatch: the scoring values are not trusted, texts stay, the result is sealed', () => {
  let e = core.blankEntry();
  e = core.withRelevant(e, true);
  e = core.withJustification(e, 'reason');
  for (const [axis, value] of [
    ['s', 2],
    ['lto', 3],
    ['vf', 1],
  ]) {
    e = core.withPanelAxisValue(e, 'inherent', axis, value, RISKFANT_DEFAULT_RISK_MODEL);
  }
  assert.equal(
    core.resolvePanelAssessment(e, 'inherent', RISKFANT_DEFAULT_RISK_MODEL).status,
    'assessed',
  );
  const foreign = clone(e);
  foreign.brutto.lto = 4; // hand edit, block and seal untouched
  const n = core.normalizeEntry(foreign);
  assert.deepEqual(n.brutto, { lto: null, vf: null }, 'no value of the edited entry is adopted');
  assert.equal(n.s, null);
  assert.equal(n.relevant, true);
  assert.equal(n.begruendung, 'reason');
  assert.equal(n.assessmentState.inherent.origin, null, 'the origin of the block is not adopted');
  assert.equal(n.assessmentState.seal, core.computeAssessmentSeal(n));
  assert.equal(
    core.resolvePanelAssessment(foreign, 'inherent', RISKFANT_DEFAULT_RISK_MODEL).status,
    'unassessed',
  );
  // A trusted entry keeps its seal byte for byte (no silent recomputation path).
  assert.equal(core.normalizeEntry(e).assessmentState.seal, e.assessmentState.seal);
});

test('an entry without a matching seal never resolves to assessed', () => {
  const axisValues = [undefined, null, 0, 2, 3, ''];
  const inputs = [];
  for (const relevant of [true, false, null, undefined]) {
    for (const bl of axisValues) {
      for (const nv of axisValues) {
        for (const s of [undefined, 0, 2]) {
          for (const modelInherent of [
            undefined,
            {},
            { likelihood: 0 },
            { likelihood: 2, impact: null },
          ]) {
            const raw = { brutto: { lto: bl, vf: 0 }, netto: { lto: nv, vf: nv } };
            if (relevant !== undefined) raw.relevant = relevant;
            if (s !== undefined) raw.s = s;
            if (modelInherent !== undefined) raw.modelValues = { inherent: modelInherent };
            inputs.push(raw);
          }
        }
      }
    }
  }
  // Writes on sealed entries that bypass the writers (hand edit / raw S write).
  let sealed = core.withRelevant(core.blankEntry(), true);
  for (const [axis, value] of [
    ['s', 1],
    ['lto', 2],
    ['vf', 3],
  ]) {
    sealed = core.withPanelAxisValue(sealed, 'inherent', axis, value, RISKFANT_DEFAULT_RISK_MODEL);
  }
  sealed = core.withPanelAxisValue(sealed, 'residual', 'lto', 1, RISKFANT_DEFAULT_RISK_MODEL);
  sealed = core.withPanelAxisValue(sealed, 'residual', 'vf', 1, RISKFANT_DEFAULT_RISK_MODEL);
  for (const patch of [
    { s: 3 },
    { brutto: { lto: 0 } },
    { netto: { vf: 0 } },
    { modelValues: { residual: { impact: 2 } } },
  ]) {
    const foreign = clone(sealed);
    deepAssign(foreign, patch);
    inputs.push(foreign);
  }
  for (const fx of FIXTURES) if (fx.input) inputs.push(clone(fx.input));

  const finite = (v) => typeof v === 'number' && Number.isFinite(v);
  let untrustedCount = 0;
  for (const raw of inputs) {
    const n = core.normalizeEntry(raw);
    const trusted =
      core.validateAssessmentStateBlock(raw.assessmentState) &&
      n.assessmentState.seal === raw.assessmentState.seal;
    if (trusted) continue;
    untrustedCount += 1;
    const label = JSON.stringify(raw);
    assert.equal(finite(n.s), false, `${label}: S`);
    for (const [panel, classicKey] of [
      ['inherent', 'brutto'],
      ['residual', 'netto'],
    ]) {
      assert.equal(finite(n[classicKey].lto) || finite(n[classicKey].vf), false, `${label}: classic ${panel}`);
      assert.equal(Object.values(n.modelValues[panel]).some(finite), false, `${label}: model ${panel}`);
      assert.equal(n.assessmentState[panel].origin, null, `${label}: origin ${panel}`);
      for (const model of Object.values(MODELS)) {
        assert.equal(
          core.resolvePanelAssessment(n, panel, model).status,
          'unassessed',
          `${label}: ${panel} must resolve to unassessed`,
        );
      }
    }
    assert.deepEqual(core.normalizeEntry(n), n, `${label}: normalization is idempotent`);
  }
  assert.ok(untrustedCount > inputs.length / 2, 'the corpus exercises the untrusted path');
});

test('alias precedence with a valid block: a present empty string stops the alias fallback', () => {
  const block = core.blankEntry().assessmentState;
  const present = { relevant: true, brutto: { lto: '', vf: 2 }, inherent: { lto: 4, vf: 1 } };
  const n = core.normalizeEntry({
    ...present,
    assessmentState: { ...block, seal: core.computeAssessmentSeal({ brutto: { lto: null, vf: 2 } }) },
  });
  assert.equal(n.brutto.lto, null, 'a present "" wins against inherent.lto, no alias value');
  assert.equal(n.brutto.vf, 2);
  const absent = core.normalizeEntry({
    relevant: true,
    brutto: { vf: 2 },
    inherent: { lto: 4 },
    assessmentState: { ...block, seal: core.computeAssessmentSeal({ brutto: { lto: 4, vf: 2 } }) },
  });
  assert.equal(absent.brutto.lto, 4, 'an absent own key still falls back to the alias');
});

test('readS follows the own-key rule when a valid block is present', () => {
  const e = { ...core.withS(core.blankEntry(), null), residual: { s: 3 }, inherent: { s: 2 } };
  assert.equal(core.readS(e), 0, 'own s:null wins against leftover alias values');
  const plain = { residual: { s: 3 } };
  assert.equal(core.readS(plain), 3, 'without a block the first present value is read');
});

test('a JSON own key __proto__ in modelValues is rejected, never rewires the interface', () => {
  const raw = JSON.parse(
    '{"modelValues":{"inherent":{"__proto__":{"polluted":1},"likelihood":2}}}',
  );
  const n = core.normalizeEntry(raw);
  assert.equal(Object.getPrototypeOf(n.modelValues.inherent), Object.prototype);
  assert.deepEqual(Object.keys(n.modelValues.inherent), ['likelihood']);
  assert.equal(n.modelValues.inherent.polluted, undefined);
  const w = core.withPanelAxisValue(
    core.blankEntry(),
    'inherent',
    '__proto__',
    2,
    ISO_3X3_RISK_MODEL,
  );
  assert.equal(Object.getPrototypeOf(w.modelValues.inherent), Object.prototype);
  assert.deepEqual(w.modelValues.inherent, {});
});

test('writers accept null and clear explicitly (no delete)', () => {
  let e = core.withPanelAxisValue(core.blankEntry(), 'inherent', 'lto', 3, RISKFANT_DEFAULT_RISK_MODEL);
  e = core.withPanelAxisValue(e, 'inherent', 'lto', null, RISKFANT_DEFAULT_RISK_MODEL);
  assert.ok(Object.hasOwn(e.brutto, 'lto'));
  assert.equal(e.brutto.lto, null);
  e = core.withS(core.withS(e, 2), null);
  assert.equal(e.s, null);

  let iso = core.withPanelAxisValue(
    core.blankEntry(),
    'inherent',
    'likelihood',
    2,
    ISO_3X3_RISK_MODEL,
  );
  iso = core.withPanelAxisValue(iso, 'inherent', 'likelihood', null, ISO_3X3_RISK_MODEL);
  assert.ok(Object.hasOwn(iso.modelValues.inherent, 'likelihood'));
  assert.equal(iso.modelValues.inherent.likelihood, null);
  assert.equal(
    core.resolvePanelAssessment(iso, 'inherent', ISO_3X3_RISK_MODEL).status,
    'unassessed',
  );
});

test('withS touches no origin; an own-axis write sets the origin of its panel', () => {
  const blank = core.blankEntry();
  const withGlobalS = core.withS(blank, 1);
  assert.equal(withGlobalS.assessmentState.inherent.origin, null);
  assert.equal(withGlobalS.assessmentState.residual.origin, null);
  const classicWrite = core.withInherentField(blank, 'lto', 2);
  assert.equal(classicWrite.assessmentState.inherent.origin, 'user');
  assert.equal(classicWrite.assessmentState.residual.origin, null);
  const modelWrite = core.withPanelAxisValue(blank, 'residual', 'impact', 1, ISO_3X3_RISK_MODEL);
  assert.equal(modelWrite.assessmentState.residual.origin, 'user');
  assert.equal(modelWrite.assessmentState.inherent.origin, null);
});

test('a write to one axis keeps the other axes of the panel', () => {
  let e = core.withRelevant(core.blankEntry(), true);
  for (const [axis, value] of [
    ['s', 0],
    ['lto', 3],
    ['vf', 0],
  ]) {
    e = core.withPanelAxisValue(e, 'inherent', axis, value, RISKFANT_DEFAULT_RISK_MODEL);
  }
  const edited = core.withPanelAxisValue(e, 'inherent', 'lto', 2, RISKFANT_DEFAULT_RISK_MODEL);
  assert.deepEqual(edited.brutto, { lto: 2, vf: 0 }, 'an explicitly chosen 0 stays 0');
  assert.equal(edited.s, 0);
  assert.equal(
    core.resolvePanelAssessment(edited, 'inherent', RISKFANT_DEFAULT_RISK_MODEL).status,
    'assessed',
  );
  // The writes are sealed: a fresh normalization keeps the result unchanged.
  assert.deepEqual(core.normalizeEntry(clone(edited)), edited);

  // The generic store keeps values of other axes in the bucket, including
  // an axis key that belongs to another risk model.
  let iso = core.withModelAxisValue(core.blankEntry(), 'inherent', 'foreignAxis', 4);
  iso = core.withPanelAxisValue(iso, 'inherent', 'likelihood', 1, ISO_3X3_RISK_MODEL);
  iso = core.withPanelAxisValue(iso, 'inherent', 'impact', 3, ISO_3X3_RISK_MODEL);
  assert.deepEqual(iso.modelValues.inherent, { foreignAxis: 4, likelihood: 1, impact: 3 });
});

test('shared S alone never makes a panel assessed or partial', () => {
  const e = core.withPanelAxisValue(core.blankEntry(), 'inherent', 's', 3, RISKFANT_DEFAULT_RISK_MODEL);
  for (const panel of ['inherent', 'residual']) {
    assert.equal(
      core.resolvePanelAssessment(e, panel, RISKFANT_DEFAULT_RISK_MODEL).status,
      'unassessed',
    );
  }
  assert.equal(core.hasThreatAssessmentData(e), false);
});

test('ISO 3x3: S is not a required axis', () => {
  assert.deepEqual(core.requiredAxes(ISO_3X3_RISK_MODEL), ['likelihood', 'impact']);
  assert.deepEqual(core.requiredAxes(RISKFANT_DEFAULT_RISK_MODEL), ['lto', 'vf', 's']);
  let e = core.blankEntry();
  e = core.withPanelAxisValue(e, 'inherent', 'likelihood', 1, ISO_3X3_RISK_MODEL);
  e = core.withPanelAxisValue(e, 'inherent', 'impact', 3, ISO_3X3_RISK_MODEL);
  const r = core.resolvePanelAssessment(e, 'inherent', ISO_3X3_RISK_MODEL);
  assert.equal(r.status, 'assessed');
  assert.equal(r.score, 3);
});

test('copyInherentToResidual only copies an assessed inherent panel', () => {
  const blocked = core.copyInherentToResidual(core.blankEntry(), RISKFANT_DEFAULT_RISK_MODEL);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.reason, 'inherent-not-assessed');
  const unsealedBlocked = core.copyInherentToResidual(
    { relevant: true, s: 1, brutto: { lto: 2, vf: 2 } },
    RISKFANT_DEFAULT_RISK_MODEL,
  );
  assert.equal(unsealedBlocked.ok, false, 'values without a block are not assessed');

  let e = core.blankEntry();
  for (const [axis, value] of [
    ['s', 1],
    ['lto', 2],
    ['vf', 3],
  ]) {
    e = core.withPanelAxisValue(e, 'inherent', axis, value, RISKFANT_DEFAULT_RISK_MODEL);
  }
  const copied = core.copyInherentToResidual(e, RISKFANT_DEFAULT_RISK_MODEL);
  assert.equal(copied.ok, true);
  assert.deepEqual(copied.entry.netto, { lto: 2, vf: 3 });
  const r = core.resolvePanelAssessment(copied.entry, 'residual', RISKFANT_DEFAULT_RISK_MODEL);
  assert.equal(r.status, 'assessed');
  assert.equal(r.origin, 'inherent-copy');
});

test('clearPanel writes explicit null and resets the origin', () => {
  let e = core.withRelevant(core.blankEntry(), true);
  for (const [panel, axis, value] of [
    ['inherent', 's', 2],
    ['inherent', 'lto', 3],
    ['inherent', 'vf', 2],
    ['residual', 'lto', 1],
    ['residual', 'vf', 1],
  ]) {
    e = core.withPanelAxisValue(e, panel, axis, value, RISKFANT_DEFAULT_RISK_MODEL);
  }
  const cleared = core.clearPanel(e, 'residual', RISKFANT_DEFAULT_RISK_MODEL);
  assert.deepEqual(cleared.netto, { lto: null, vf: null });
  assert.deepEqual(cleared.assessmentState.residual, { origin: null });
  assert.equal(cleared.s, 2, 'shared S untouched');
  assert.deepEqual(cleared.brutto, { lto: 3, vf: 2 }, 'the other panel is untouched');
  assert.equal(
    core.resolvePanelAssessment(cleared, 'residual', RISKFANT_DEFAULT_RISK_MODEL).status,
    'unassessed',
  );
});

test('withPanelOrigin accepts only the allowed origins', () => {
  const copied = core.withPanelOrigin(core.blankEntry(), 'inherent', 'inherent-copy');
  assert.equal(copied.assessmentState.inherent.origin, 'inherent-copy');
  const rejected = core.withPanelOrigin(core.blankEntry(), 'inherent', 'confirmed');
  assert.equal(rejected.assessmentState.inherent.origin, null);
});

test('validateAssessmentStateBlock is strict (additionalProperties:false, all fields present)', () => {
  const block = core.blankEntry().assessmentState;
  assert.equal(core.validateAssessmentStateBlock(block), true);
  assert.equal(core.validateAssessmentStateBlock({ ...block, extra: 1 }), false);
  const { seal, ...withoutSeal } = block;
  assert.equal(core.validateAssessmentStateBlock(withoutSeal), false);
  assert.equal(core.validateAssessmentStateBlock({ ...block, inherent: {} }), false);
  assert.equal(
    core.validateAssessmentStateBlock({ ...block, inherent: { origin: null, extra: false } }),
    false,
  );
  assert.equal(
    core.validateAssessmentStateBlock({ ...block, residual: { origin: 'confirmed' } }),
    false,
  );
  assert.equal(core.validateAssessmentStateBlock({ ...block, v: 2 }), false);
  assert.equal(seal.length, 8);
});

test('seal is isomorphic and covers null (null differs from 0)', () => {
  const base = { s: null, brutto: { lto: null, vf: null }, netto: { lto: null, vf: null } };
  const zero = { s: 0, brutto: { lto: 0, vf: 0 }, netto: { lto: 0, vf: 0 } };
  assert.notEqual(core.computeAssessmentSeal(base), core.computeAssessmentSeal(zero));
  const a = { ...base, modelValues: { inherent: { impact: 1, likelihood: 2 } } };
  const b = { ...base, modelValues: { inherent: { likelihood: 2, impact: 1 } } };
  assert.equal(
    core.computeAssessmentSeal(a),
    core.computeAssessmentSeal(b),
    'key order irrelevant',
  );
});
