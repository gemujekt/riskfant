#!/usr/bin/env node
// A comparison baseline keeps what identifies its threats: captured with an own catalogue, loaded from
// a project file, and carried through a project file whose catalogue is another one.
import assert from 'node:assert/strict';
import { baselineCatalogOfFile } from '../src/ui-v2/modules/risiko/baseline-catalog.js';
import { baselineCatalogOf } from '../src/ui-v2/lib/version-baseline.js';
import {
  buildRkfProjectFile,
  prepareRkfProjectImport,
  serializeRkfProjectFile,
  validateRkfProjectFile,
} from '../src/core/project-file.js';
import { isSameThreat } from '../src/data/threats/threat-identity.js';
import { projectCustomerCatalog } from '../src/export/customer-json-projection.js';
import * as TH from '../src/data/threats/state-shape.js';

const threat = (number, texts = {}) => {
  const id = `T-${String(number).padStart(3, '0')}`;
  return {
    id,
    number,
    nameKey: `threat.${id}.name`,
    descriptionKey: `threat.${id}.description`,
    phaseId: 'production',
    riskType: 'tech',
    recommendedMitigations: [{ id: `${id}.mit.1`, labelKey: `threat.${id}.mit.1` }],
    ...texts,
  };
};
const ownTexts = (n) => ({
  name: `Eigen ${n}`,
  nameKey: `catalog.own.${n}`,
  descriptionKey: `catalog.own.${n}.d`,
  texts: { name: { de: `Eigen ${n}`, en: `Own ${n}` } },
});
const shippedCatalog = {
  catalogId: 'riskfant.default',
  version: '2',
  threats: [threat(1), threat(2), { ...threat(3), status: 'retired' }],
};
const shipped = baselineCatalogOf(shippedCatalog, () => 'x');
assert.deepEqual(shipped.threats.map((t) => t.number), [1, 2]);
assert.ok(shipped.threats.every((t, i) => isSameThreat(t, shippedCatalog.threats[i])));
{
  // The JSON exports keep what identifies the threats of a stored baseline.
  const stored = shipped.threats.map((t) => ({ ...t, id: t.number }));
  const exported = projectCustomerCatalog(stored);
  assert.ok(exported.every((t, i) => isSameThreat(t, shippedCatalog.threats[i])));
}
void baselineCatalogOf({
  ...shippedCatalog,
  threats: [threat(1, ownTexts(1)), threat(2)],
});

{
  const of = (file, numbers = ['1', '2']) => baselineCatalogOfFile(file, { numbers, shipped });
  // Files of the shipped catalogue, this version or an older one, need nothing.
  assert.equal(of({ id: 'riskfant.default', version: '2' }), null);
  assert.equal(of({ id: 'riskfant.default', version: '2026.11.15.2' }), null);
  // An own catalogue: the file describes what differs from the shipped one, the ID may be the same.
  const own = { id: 'T-001', number: 1, name: 'Eigen 1', nameKey: 'catalog.own.1', descriptionKey: 'catalog.own.1.d' };
  for (const id of ['riskfant.default', 'kunde.eigen']) {
    const { threats } = of({ id, version: '2', threats: [own] });
    assert.deepEqual(threats.map((t) => t.nameKey), ['catalog.own.1', 'threat.T-002.name'], id);
    assert.equal(isSameThreat(threats[0], shipped.threats[0]), false);
  }
  // A number nobody describes.
  const unknown = of({ id: 'andere.quelle', version: '1' }, ['9']);
  assert.deepEqual(unknown.threats.map((t) => [t.number, t.contentUnknown]), [[9, true]]);
}
{
  const contextOf = (catalog) => ({
    catalog: { id: catalog.catalogId, version: catalog.version, fingerprint: 'f', threats: catalog.threats },
    riskModel: {
      id: 'riskfant-default',
      version: '1.0',
      schemaVersion: '1.0',
      canonicalHash: `sha256:${'a'.repeat(64)}`,
    },
  });
  // The project uses an own catalogue: other content under T-001, no T-002, T-009 only there.
  const own = {
    catalogId: 'kunde.eigen',
    version: '7',
    threats: [threat(1, ownTexts(1)), threat(9, ownTexts(9))],
  };
  const context = contextOf(own);
  const relevant = TH.withPlannedItems(TH.withRelevant(TH.blankEntry(), true), [
    { source: 'recommended', text: 'Vorhandene Maßnahme', controlId: 'T-001.mit.1' },
  ]);
  const project = (baselineCatalog) => ({
    docVersion: 'v1.0',
    system: { name: 'Baseline' },
    project: { name: 'Baseline', assessmentUid: 'ASMT-0123456789AB' },
    versioning: { major: 1, minor: 0, history: [] },
    assessments: { 1: TH.withRelevant(TH.blankEntry(), false) },
    customThreats: [],
    massnTrack: [],
    gdpr: {},
    fria: {},
    evidence: {},
    compare: {
      baselineData: {
        riskModel: context.riskModel,
        baselineCatalog,
        threats: { 1: relevant, 2: TH.withRelevant(TH.blankEntry(), false) },
      },
    },
  });
  const options = { ...context, appVersion: '1.0.0', exportedAt: '2026-01-02T10:00:00.000Z' };
  const file = await buildRkfProjectFile(project(shipped.threats), options);
  const { baseline } = file.comparison;
  assert.deepEqual(baseline.catalogThreatIds, []);
  assert.deepEqual(baseline.catalogThreats.map((t) => [t.id, t.nameKey]), [
    ['T-001', 'threat.T-001.name'],
    ['T-002', 'threat.T-002.name'],
  ]);
  const read = await prepareRkfProjectImport(serializeRkfProjectFile(file), context);
  assert.equal(read.ok, true, JSON.stringify(read.errors || read.compatibility));
  const restored = read.restorePayload.compare.baselineData;
  assert.ok(restored.baselineCatalog.every((t, i) => isSameThreat(t, shippedCatalog.threats[i])));
  assert.equal(restored.threats[1].relevant, true);
  assert.equal(TH.readPlannedItems(restored.threats[1])[0].text, 'Vorhandene Maßnahme');
  assert.equal(restored.threats[2].relevant, false);
  assert.equal(read.restorePayload.assessments[1].relevant, false);
  // Written again from what was read: the same baseline.
  const again = await buildRkfProjectFile({ ...project([]), compare: read.restorePayload.compare }, options);
  assert.deepEqual(again.comparison, file.comparison);

  // The same catalogue on both sides keeps the plain form without the optional field.
  const plainContext = contextOf({ ...shippedCatalog, threats: [threat(1), threat(2)] });
  const plain = await buildRkfProjectFile(project(shipped.threats), { ...options, ...plainContext });
  assert.equal('catalogThreats' in plain.comparison.baseline, false);
  assert.deepEqual(plain.comparison.baseline.catalogThreatIds, ['T-001', 'T-002']);

  for (const catalogThreats of [
    'x',
    [{ ...baseline.catalogThreats[0], id: 'x' }],
    [{ ...baseline.catalogThreats[0], html: '<b>' }],
    [baseline.catalogThreats[0], baseline.catalogThreats[0]],
    [{ ...baseline.catalogThreats[0], texts: { name: 'x' } }],
  ]) {
    const broken = { ...file, comparison: { baseline: { ...baseline, catalogThreats } } };
    assert.equal(validateRkfProjectFile(broken).valid, false);
  }
}
{
  // A project file refers to threats by ID and brings an own catalogue along: an evaluation never
  // lands on another threat, whatever catalogue the open assessment uses.
  const describe = (catalog) => ({
    id: catalog.catalogId,
    version: catalog.version,
    fingerprint: 'f',
    threats: catalog.threats,
  });
  const live = { ...shippedCatalog, threats: [threat(1), threat(2)] };
  // As exported and edited: same ID and version, another threat under T-001.
  const own = { ...live, threats: [threat(1, ownTexts(1)), threat(2), threat(9, ownTexts(9))] };
  const contextOf = (open) => ({
    catalog: describe(open),
    shippedCatalog,
    catalogFor: (raw) =>
      raw === null ? describe(live) : raw.threats ? { ...describe(raw), content: raw } : null,
    riskModel: {
      id: 'riskfant-default',
      version: '1.0',
      schemaVersion: '1.0',
      canonicalHash: `sha256:${'a'.repeat(64)}`,
    },
  });
  const write = async (catalog, open, numbers) =>
    serializeRkfProjectFile(
      await buildRkfProjectFile(
        {
          docVersion: 'v1.0',
          system: { name: 'S' },
          project: { name: 'P', assessmentUid: 'ASMT-0123456789AB' },
          versioning: { major: 1, minor: 0, history: [] },
          assessments: Object.fromEntries(
            numbers.map((n) => [n, TH.withRelevant(TH.blankEntry(), false)]),
          ),
          customThreats: [],
          massnTrack: [],
          gdpr: {},
          fria: {},
          evidence: {},
          ...(catalog ? { threatCatalog: catalog } : {}),
        },
        { ...contextOf(open), appVersion: '1.0.0', exportedAt: '2026-01-02T10:00:00.000Z' },
      ),
    );

  for (const open of [live, own]) {
    // The document decides, not the open assessment: a file from the portfolio is the same one.
    const plain = await write(null, open, [1, 2]);
    assert.deepEqual(Object.keys(JSON.parse(plain).catalog), ['id', 'version', 'fingerprint']);
    const custom = await write(own, open, [1, 2, 9]);
    const { catalog } = JSON.parse(custom);
    assert.deepEqual(catalog.content, own);
    assert.deepEqual(catalog.threats.map((t) => [t.id, t.name]), [
      ['T-001', 'Eigen 1'],
      ['T-009', 'Eigen 9'],
    ]);
    for (const reader of [live, own]) {
      const standard = await prepareRkfProjectImport(plain, contextOf(reader));
      assert.equal(standard.ok, true, JSON.stringify(standard.errors));
      assert.equal(standard.restorePayload.threatCatalog, undefined);
      const read = await prepareRkfProjectImport(custom, contextOf(reader));
      assert.equal(read.ok, true, JSON.stringify(read.errors));
      assert.deepEqual(read.restorePayload.threatCatalog, own);
      assert.deepEqual(Object.keys(read.restorePayload.assessments), ['1', '2', '9']);
    }
  }

  const file = JSON.parse(await write(own, live, [1, 2]));
  const unsigned = (catalog) => ({ ...file, catalog: { ...file.catalog, ...catalog } });
  // Without its catalogue such a file is refused, it is never read with another one.
  const { content: _content, ...rest } = file.catalog;
  const refused = await prepareRkfProjectImport({ ...file, catalog: rest }, contextOf(own));
  assert.equal(refused.ok, false);
  assert.equal(refused.compatibility.catalogCompatibility.reason, 'other-catalog');
  const unreadable = await prepareRkfProjectImport(unsigned({ content: {} }), contextOf(live));
  assert.match(unreadable.errors[0], /catalog in the file is not valid/);
  for (const broken of [
    { content: 'x' },
    { threats: 'x' },
    { threats: [{ ...file.catalog.threats[0], id: 'x' }] },
    { threats: [{ id: 'T-001' }] },
  ])
    assert.equal(validateRkfProjectFile(unsigned(broken)).valid, false);
}
console.log('Baseline catalogue: ok');
