import assert from 'node:assert/strict';
import { test } from 'node:test';

const { buildComparisonRows, normalizeCatalogList, validateBaselineImport } =
  await import('../dist/compare/index.js');

function compareContext() {
  return {
    getState: () => ({}),
    t: (key) => key,
    getActiveCatalog: () => ({
      threats: [
        {
          id: 'T-001',
          number: 1,
          name: 'Current BIML threat',
          phaseId: 'production',
          mappings: {
            biml: ['BIML78 raw:3'],
            cosai: ['riskPromptInjection'],
            dora: ['Article 28'],
          },
        },
      ],
    }),
    getDefaultCatalog: () => ({ threats: [] }),
    filterThreatsByActiveProfile: (threats) => threats,
    readRuntimeCustomThreats: () => [],
    displayPhaseLabel: (candidates, _t, fallback) => candidates.find(Boolean) || fallback,
    normalizePhaseId: (value) => String(value || 'production'),
  };
}

const iso3x3Stamp = {
  id: 'iso-3x3',
  schemaVersion: '1.0',
  canonicalHash: `sha256:${'a'.repeat(64)}`,
};
const defaultAdditiveStamp = {
  id: 'riskfant-default',
  schemaVersion: '1.0',
  canonicalHash: `sha256:${'c'.repeat(64)}`,
};

function compatWrappedBaseline({
  riskModel = iso3x3Stamp,
  contentRiskModel = riskModel,
  autosave,
} = {}) {
  return {
    exportType: 'assessment-package',
    schemaVersion: '2.1',
    compat: {
      snapshot: {
        riskfant_risk_assessment_autosave:
          autosave ??
          JSON.stringify({
            riskModel,
            contentVersion: { riskModel: contentRiskModel },
            assessments: {
              1: assessedEntry(ISO_3X3_RISK_MODEL, {
                inherent: { likelihood: 3, impact: 3 },
                residual: { likelihood: 2, impact: 2 },
              }),
            },
          }),
      },
    },
  };
}

test('BIML mapping propagates from catalog normalization into Step-4 comparison rows', () => {
  const ctx = compareContext();
  const normalized = normalizeCatalogList(ctx, ctx.getActiveCatalog());
  assert.equal(normalized[0].biml, 'BIML78 raw:3');

  const rows = buildComparisonRows(ctx, { baselineCatalog: [], threats: {} });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].mappings.biml, 'BIML78 raw:3');
  // Evidence 4.0 frameworks reach the row through the structured mappings only.
  assert.equal(rows[0].mappings.cosai, 'riskPromptInjection');
  assert.equal(rows[0].mappings.dora, 'Article 28');
  assert.equal(normalized[0].cosai, undefined);
  assert.equal(normalized[0].dora, undefined);
});

const { resolvePanelAssessment, withPanelAxisValue } =
  await import('../dist/risk-model/evaluation.js');
const { blankEntry, withRelevant } = await import('../dist/threats/state-shape.js');
const { ISO_3X3_RISK_MODEL, RISKFANT_DEFAULT_RISK_MODEL } =
  await import('../dist/risk-model/descriptors/index.js');

/** A sealed, assessed entry written through the domain writers. */
function assessedEntry(model, values) {
  let entry = withRelevant(blankEntry(), true);
  for (const [panel, axes] of Object.entries(values)) {
    for (const [key, value] of Object.entries(axes)) {
      entry = withPanelAxisValue(entry, panel, key, value, model);
    }
  }
  return entry;
}

function resolverCtx(model, extra = {}) {
  return {
    ...compareContext(),
    getRiskModelId: () => model.id,
    resolveRiskPanel: (entry, panel) => resolvePanelAssessment(entry, panel, model),
    ...extra,
  };
}

test('descriptor-driven comparison evaluates generic 3x3 modelValues', () => {
  const baselineEntry = assessedEntry(ISO_3X3_RISK_MODEL, {
    inherent: { likelihood: 2, impact: 3 },
    residual: { likelihood: 1, impact: 2 },
  });
  const currentEntry = assessedEntry(ISO_3X3_RISK_MODEL, {
    inherent: { likelihood: 3, impact: 3 },
    residual: { likelihood: 2, impact: 2 },
  });
  const ctx = resolverCtx(ISO_3X3_RISK_MODEL, { getState: () => ({ 1: currentEntry }) });

  const rows = buildComparisonRows(ctx, {
    riskModel: { id: 'iso-3x3' },
    baselineCatalog: ctx.getActiveCatalog().threats,
    threats: { 1: baselineEntry },
  });

  assert.equal(rows[0].current.score, 4);
  assert.equal(rows[0].baseline.score, 2);
  assert.equal(rows[0].current.inherentScore, 9);
  assert.equal(rows[0].baseline.inherentScore, 6);
  assert.equal(rows[0].delta, 2);
  assert.equal(rows[0].deltaType, 'worse');
  assert.equal(rows[0].current.residualStatus, 'assessed');
});

test('an open residual panel is a status change without score, band or delta', () => {
  const baselineEntry = assessedEntry(RISKFANT_DEFAULT_RISK_MODEL, {
    inherent: { lto: 3, vf: 3, s: 0 },
    residual: { lto: 1, vf: 1 },
  });
  // High inherent risk, residual left empty (null axes).
  const currentEntry = assessedEntry(RISKFANT_DEFAULT_RISK_MODEL, {
    inherent: { lto: 4, vf: 4, s: 0 },
  });
  const ctx = resolverCtx(RISKFANT_DEFAULT_RISK_MODEL, { getState: () => ({ 1: currentEntry }) });
  const rows = buildComparisonRows(ctx, {
    riskModel: { id: 'riskfant-default' },
    baselineCatalog: ctx.getActiveCatalog().threats,
    threats: { 1: baselineEntry },
  });
  assert.equal(rows[0].current.residualStatus, 'unassessed');
  assert.equal(rows[0].current.score, null, 'an empty residual is never scored as 0');
  assert.equal(rows[0].current.inherentScore, 8);
  assert.equal(rows[0].deltaType, 'status');
  assert.equal(rows[0].delta, null);
});

test('values without a sealed block are never compared, on either side', () => {
  const unsealed = { relevant: true, s: 1, brutto: { lto: 3, vf: 3 }, netto: { lto: 2, vf: 2 } };
  const sealed = assessedEntry(RISKFANT_DEFAULT_RISK_MODEL, {
    inherent: { lto: 3, vf: 3, s: 1 },
    residual: { lto: 1, vf: 1 },
  });
  for (const [current, baseline, side] of [
    [sealed, unsealed, 'baseline'],
    [unsealed, sealed, 'current'],
  ]) {
    const ctx = resolverCtx(RISKFANT_DEFAULT_RISK_MODEL, { getState: () => ({ 1: current }) });
    const [row] = buildComparisonRows(ctx, {
      riskModel: { id: 'riskfant-default' },
      baselineCatalog: ctx.getActiveCatalog().threats,
      threats: { 1: baseline },
    });
    assert.equal(row[side].residualStatus, 'unassessed');
    assert.equal(row[side].score, null);
    assert.equal(row.delta, null);
    assert.equal(row.deltaType, 'status');
  }
});

test('Step-4 accepts the canonical compat-wrapped 3x3 package as a matching baseline', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
    getRiskModelStamp: () => iso3x3Stamp,
  };
  const result = validateBaselineImport(ctx, compatWrappedBaseline());

  assert.equal(result.valid, true);
  assert.deepEqual(result.sanitized.riskModel, iso3x3Stamp);
  assert.deepEqual(result.sanitized.threats['1'].modelValues.residual, {
    likelihood: 2,
    impact: 2,
  });
});

test('a baseline without a risk-model stamp counts as the default model', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'riskfant-default',
    getRiskModelStamp: () => defaultAdditiveStamp,
  };
  const result = validateBaselineImport(ctx, {
    assessments: {
      1: { relevant: true, residual: { lto: 1, vf: 1, s: 1 } },
    },
  });

  assert.equal(result.valid, true);
  assert.deepEqual(result.sanitized.riskModel, {
    id: 'riskfant-default',
    schemaVersion: '',
    canonicalHash: '',
  });
});

test('comparison rejects a changed descriptor behind the same risk-model id', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
    getRiskModelStamp: () => iso3x3Stamp,
  };
  const changedDescriptorStamp = {
    ...iso3x3Stamp,
    schemaVersion: '2.0',
    canonicalHash: `sha256:${'f'.repeat(64)}`,
  };
  const result = validateBaselineImport(
    ctx,
    compatWrappedBaseline({
      riskModel: changedDescriptorStamp,
      contentRiskModel: changedDescriptorStamp,
    }),
  );

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /schemaVersion .*does not match active descriptor/);
  assert.match(result.errors.join('\n'), /canonicalHash .*does not match active descriptor/);
  assert.equal(result.sanitized, null);
});

test('comparison rejects an unstamped non-default baseline under an exact active descriptor', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
    getRiskModelStamp: () => iso3x3Stamp,
  };
  const result = validateBaselineImport(ctx, {
    riskModel: { id: 'iso-3x3' },
    assessments: {
      1: {
        relevant: true,
        modelValues: {
          inherent: { likelihood: 3, impact: 2 },
          residual: { likelihood: 2, impact: 1 },
        },
      },
    },
  });

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /missing schemaVersion/);
  assert.match(result.errors.join('\n'), /missing canonicalHash/);
  assert.equal(result.sanitized, null);
});

test('row construction fails closed when a same-id baseline stamp changed', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
    getRiskModelStamp: () => iso3x3Stamp,
  };

  assert.throws(
    () =>
      buildComparisonRows(ctx, {
        riskModel: {
          ...iso3x3Stamp,
          canonicalHash: `sha256:${'f'.repeat(64)}`,
        },
        baselineCatalog: [],
        threats: {},
      }),
    /canonicalHash .*does not match active descriptor/,
  );
});

test('comparison rejects a baseline from a different risk model', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
  };
  const result = validateBaselineImport(ctx, {
    riskModel: { id: 'riskfant-default' },
    assessments: {
      1: { relevant: true, residual: { lto: 1, vf: 1, s: 1 } },
    },
  });

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /does not match active model 'iso-3x3'/);
});

test('malformed compat autosave fails closed even when root assessments look importable', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'riskfant-default',
  };
  const baseline = compatWrappedBaseline({ autosave: '{"riskModel":' });
  baseline.assessments = {
    1: { relevant: true, residual: { lto: 1, vf: 1, s: 1 } },
  };
  const result = validateBaselineImport(ctx, baseline);

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /compatibility autosave is malformed/i);
  assert.equal(result.sanitized, null);
});

test('malformed risk-model stamp inside a valid compat autosave fails closed', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
  };
  const result = validateBaselineImport(
    ctx,
    compatWrappedBaseline({
      riskModel: 'iso-3x3',
      contentRiskModel: null,
    }),
  );

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /risk model stamp .*riskModel.* is malformed/i);
  assert.equal(result.sanitized, null);
});

test('conflicting root and compat risk-model stamps fail closed', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
  };
  const baseline = {
    ...compatWrappedBaseline({
      riskModel: { ...iso3x3Stamp, id: 'riskfant-default' },
      contentRiskModel: { ...iso3x3Stamp, id: 'riskfant-default' },
    }),
    riskModel: iso3x3Stamp,
  };
  const result = validateBaselineImport(ctx, baseline);

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /Conflicting baseline risk model stamps/);
  assert.equal(result.sanitized, null);
});

test('conflicting risk-model stamps inside the compat autosave fail closed', () => {
  const ctx = {
    ...compareContext(),
    getRiskModelId: () => 'iso-3x3',
  };
  const result = validateBaselineImport(
    ctx,
    compatWrappedBaseline({
      contentRiskModel: { ...iso3x3Stamp, canonicalHash: `sha256:${'b'.repeat(64)}` },
    }),
  );

  assert.equal(result.valid, false);
  assert.match(result.errors.join('\n'), /Conflicting baseline risk model stamps/);
  assert.match(result.errors.join('\n'), /canonicalHash/);
  assert.equal(result.sanitized, null);
});

test('F01: a blank entry and an omitted entry are the same undecided state', async () => {
  const { blankEntry } = await import('../dist/threats/state-shape.js');
  const ctxBlank = resolverCtx(RISKFANT_DEFAULT_RISK_MODEL, { getState: () => ({ 1: blankEntry() }) });
  const omitted = buildComparisonRows(ctxBlank, {
    riskModel: { id: 'riskfant-default' },
    baselineCatalog: ctxBlank.getActiveCatalog().threats,
    threats: {},
  });
  assert.equal(omitted[0].deltaType, 'same', 'blank current vs omitted baseline');
  const ctxEmpty = resolverCtx(RISKFANT_DEFAULT_RISK_MODEL, { getState: () => ({}) });
  const reverse = buildComparisonRows(ctxEmpty, {
    riskModel: { id: 'riskfant-default' },
    baselineCatalog: ctxEmpty.getActiveCatalog().threats,
    threats: { 1: blankEntry() },
  });
  assert.equal(reverse[0].deltaType, 'same', 'omitted current vs blank baseline');
});

test('F01: two identical open residual panels are no change, a differing one is', () => {
  const open = assessedEntry(RISKFANT_DEFAULT_RISK_MODEL, { inherent: { lto: 2, vf: 2, s: 1 } });
  const ctx = resolverCtx(RISKFANT_DEFAULT_RISK_MODEL, { getState: () => ({ 1: open }) });
  const same = buildComparisonRows(ctx, {
    riskModel: { id: 'riskfant-default' },
    baselineCatalog: ctx.getActiveCatalog().threats,
    threats: { 1: open },
  });
  assert.equal(same[0].deltaType, 'same', 'identical unassessed residual panels');
  const otherInherent = assessedEntry(RISKFANT_DEFAULT_RISK_MODEL, {
    inherent: { lto: 3, vf: 2, s: 1 },
  });
  const changed = buildComparisonRows(ctx, {
    riskModel: { id: 'riskfant-default' },
    baselineCatalog: ctx.getActiveCatalog().threats,
    threats: { 1: otherInherent },
  });
  assert.equal(changed[0].deltaType, 'status', 'a changed inherent value stays visible');
});

test('an equal residual score with other values is a change of its own', () => {
  const entry = (values, model = RISKFANT_DEFAULT_RISK_MODEL) => assessedEntry(model, values);
  const compare = (before, now, model = RISKFANT_DEFAULT_RISK_MODEL) => {
    const ctx = resolverCtx(model, { getState: () => ({ 1: now }) });
    const [row] = buildComparisonRows(ctx, {
      riskModel: { id: model.id },
      baselineCatalog: ctx.getActiveCatalog().threats,
      threats: { 1: before },
    });
    return [row.deltaType, row.valueChange, row.delta];
  };
  const residual = { lto: 1, vf: 1 };
  const base = entry({ inherent: { lto: 1, vf: 1, s: 2 }, residual });
  assert.deepEqual(compare(base, base), ['same', null, 0]);
  assert.deepEqual(compare(base, entry({ inherent: { lto: 4, vf: 4, s: 2 }, residual })), [
    'values',
    'inherent',
    0,
  ]);
  assert.deepEqual(
    compare(base, entry({ inherent: { lto: 1, vf: 0, s: 3 }, residual: { lto: 1, vf: 0 } })),
    ['values', 'protection', 0],
  );
  assert.deepEqual(
    compare(base, entry({ inherent: { lto: 2, vf: 0, s: 2 }, residual })),
    ['values', 'values', 0],
  );
  // A higher residual risk stays what the row says first.
  assert.deepEqual(
    compare(base, entry({ inherent: { lto: 4, vf: 4, s: 2 }, residual: { lto: 2, vf: 1 } })),
    ['worse', null, 1],
  );
  assert.deepEqual(compare(withRelevant(base, false), withRelevant(base, false)), [
    'same',
    null,
    null,
  ]);
  const iso = (likelihood) =>
    entry(
      { inherent: { likelihood, impact: 3 }, residual: { likelihood: 1, impact: 2 } },
      ISO_3X3_RISK_MODEL,
    );
  assert.deepEqual(compare(iso(2), iso(3), ISO_3X3_RISK_MODEL), ['values', 'inherent', 0]);
});

test('an own threat is never compared with the catalogue threat of the same number', () => {
  const rated = (lto) =>
    assessedEntry(RISKFANT_DEFAULT_RISK_MODEL, {
      inherent: { lto, vf: 1, s: 1 },
      residual: { lto, vf: 1 },
    });
  const own = (number, name) => ({ id: number, number, name });
  const catalog = {
    threats: [{ id: 'T-101', number: 101, name: 'Catalogue threat', phaseId: 'production' }],
  };
  const rowsFor = (customThreats) =>
    buildComparisonRows(
      resolverCtx(RISKFANT_DEFAULT_RISK_MODEL, {
        getState: () => ({ 101: rated(4), 102: rated(2) }),
        getActiveCatalog: () => catalog,
        readRuntimeCustomThreats: () => [own(102, 'Own threat')],
      }),
      {
        riskModel: { id: 'riskfant-default' },
        baselineCatalog: compareContext().getActiveCatalog().threats,
        customThreats,
        threats: { 101: rated(1) },
      },
    ).map((row) => [row.id, row.name, row.deltaType, row.baseline.score, row.current.score]);
  // Renumbered by a catalogue import: recognised by its name.
  assert.deepEqual(rowsFor([own(101, 'Own threat')]), [
    [1, 'Current BIML threat', 'removed', null, null],
    [101, 'Catalogue threat', 'added', null, 6],
    [102, 'Own threat', 'worse', 3, 4],
  ]);
  // Another own threat of the baseline is a removed row beside the catalogue threat.
  assert.deepEqual(rowsFor([own(101, 'Dropped threat')]).slice(1), [
    [101, 'Catalogue threat', 'added', null, 6],
    [101, 'Dropped threat', 'removed', 3, null],
    [102, 'Own threat', 'added', null, 4],
  ]);
});

test('another threat under the same number is a removed and an added row, corrected wording is not', () => {
  const rated = (lto) =>
    assessedEntry(RISKFANT_DEFAULT_RISK_MODEL, {
      inherent: { lto, vf: 1, s: 1 },
      residual: { lto, vf: 1 },
    });
  const shipped = (number, name) => ({
    id: `T-00${number}`,
    number,
    name,
    nameKey: `threat.T-00${number}.name`,
    summaryKey: `threat.T-00${number}.summary`,
    descKey: `threat.T-00${number}.desc`,
    descriptionKey: `threat.T-00${number}.description`,
    phaseId: 'production',
  });
  const own = (threat, name) => ({
    ...threat,
    name,
    nameKey: `catalog.own.${name}`,
    descKey: `catalog.own.${name}.d`,
    descriptionKey: `catalog.own.${name}.d`,
  });
  const before = [shipped(1, 'One'), shipped(2, 'Two')];
  const rows = (current, baselineCatalog, defaultCatalog = before) =>
    buildComparisonRows(
      resolverCtx(RISKFANT_DEFAULT_RISK_MODEL, {
        getState: () => Object.fromEntries(current.map((t) => [t.number, rated(4)])),
        getActiveCatalog: () => ({ threats: current }),
        getDefaultCatalog: () => ({ threats: defaultCatalog }),
      }),
      {
        riskModel: { id: 'riskfant-default' },
        baselineCatalog,
        threats: { 1: rated(1), 2: rated(1) },
      },
    ).map((r) => [r.id, r.name, r.deltaType, r.baseline.score, r.current.score, r.replaced]);

  const other = own(before[0], 'Data centre outage');
  for (const baselineCatalog of [before, []])
    assert.deepEqual(rows([other, before[1]], baselineCatalog), [
      [1, 'Data centre outage', 'added', null, 6, true],
      [1, 'One', 'removed', 3, null, true],
      [2, 'Two', 'worse', 3, 6, false],
    ]);
  // An older shipped catalogue: same keys, other wording.
  assert.deepEqual(rows([shipped(1, 'One, corrected'), shipped(2, 'Two')], before), [
    [1, 'One, corrected', 'worse', 3, 6, false],
    [2, 'Two', 'worse', 3, 6, false],
  ]);
  // The same threat under another number is still the same threat.
  assert.deepEqual(rows([{ ...before[0], number: 9 }, before[1]], before), [
    [2, 'Two', 'worse', 3, 6, false],
    [9, 'One', 'worse', 3, 6, false],
  ]);
  // Unknown content of the baseline is never set against a threat of today.
  const unknown = { id: 'T-001', number: 1, name: '', contentUnknown: true };
  const [first, second] = rows(before, [unknown, before[1]]);
  assert.deepEqual([first[2], second[2]], ['added', 'removed']);
});
