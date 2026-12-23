#!/usr/bin/env node
/**
 * tests/test-gdpr-ropa.mjs
 *
 * Gate: Art. 30 projection (record of processing activities, "Verzeichnis von
 * Verarbeitungstätigkeiten").
 *
 * The catalogue already collects the mandatory details of Art. 30(1); the
 * projection assembles them into a record. These tests secure two things: the
 * projection picks up the available signals correctly, and it claims nothing
 * the assessment does not support.
 *
 * Usage: node tests/test-gdpr-ropa.mjs
 */

import assert from 'node:assert/strict';
import {
  ROPA_FIELD_STATUS,
  ROPA_REGIME,
  buildRopaProjection,
  localizeRopaField,
  resolveRopaRegime,
} from '../src/services/gdpr-ropa.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

let pass = 0;
function test(name, fn) {
  fn();
  pass++;
  console.log(`  ✓ ${name}`);
}

console.log('WP4 - Art.-30-VVT-Projektion');

const byId = (projection, id) => projection.fields.find((entry) => entry.id === id);
const translator =
  (dictionary) =>
  (key, params = {}) => {
    const template = dictionary[key];
    if (template === undefined) return key;
    return String(template).replace(/\{(\w+)\}/g, (match, name) =>
      params[name] === undefined ? match : String(params[name]),
    );
  };
const localize = (entry, dictionary) => localizeRopaField(entry, translator(dictionary));

// ── Role narrowing ─────────────────────────────────────────────────────────
// The role captured in rolle-1 narrows the record here.

test('gemeinsam Verantwortliche fallen unter Art. 30 Abs. 1, nicht Abs. 2', () => {
  assert.equal(resolveRopaRegime({ 'rolle-1': 'joint' }), ROPA_REGIME.controller);
  assert.equal(resolveRopaRegime({ 'rolle-1': 'controller' }), ROPA_REGIME.controller);
  assert.equal(resolveRopaRegime({ 'rolle-1': 'processor' }), ROPA_REGIME.processor);
});

test('unklare Rolle wird nicht stillschweigend als Verantwortlicher behandelt', () => {
  assert.equal(resolveRopaRegime({ 'rolle-1': 'unclear' }), ROPA_REGIME.unresolved);
  assert.equal(resolveRopaRegime({}), ROPA_REGIME.unresolved);
});

test('der Auftragsverarbeiter bekommt den kuerzeren Pflichtenkreis des Abs. 2', () => {
  const controller = buildRopaProjection({ 'rolle-1': 'controller' });
  const processor = buildRopaProjection({ 'rolle-1': 'processor' });
  const ids = (p) => p.fields.map((entry) => entry.id);
  // Purposes, data categories, recipients and erasure periods are Art. 30(1) details.
  for (const id of ['purposes', 'data-categories', 'recipients', 'retention']) {
    assert.ok(ids(controller).includes(id), `Abs. 1 muss ${id} fuehren`);
    assert.ok(!ids(processor).includes(id), `Abs. 2 darf ${id} nicht fuehren`);
  }
  assert.ok(ids(processor).includes('processing-categories'));
  // Shared by both roles: controller/processor, third country, technical and organisational measures.
  for (const id of ['controller', 'transfers', 'security-measures']) {
    assert.ok(ids(controller).includes(id) && ids(processor).includes(id));
  }
});

test('Artikelzitate folgen dem jeweiligen Absatz', () => {
  assert.match(
    byId(buildRopaProjection({ 'rolle-1': 'controller' }), 'security-measures').article,
    /Abs\. 1 lit\. g/,
  );
  assert.match(
    byId(buildRopaProjection({ 'rolle-1': 'processor' }), 'security-measures').article,
    /Abs\. 2 lit\. d/,
  );
  assert.match(
    byId(buildRopaProjection({ 'rolle-1': 'controller' }), 'transfers').article,
    /Abs\. 1 lit\. e/,
  );
  assert.match(
    byId(buildRopaProjection({ 'rolle-1': 'processor' }), 'transfers').article,
    /Abs\. 2 lit\. c/,
  );
});

// ── Signal intake ──────────────────────────────────────────────────────────

test('Drittlandtransfer mit Instrument bleibt ein Teilhinweis, keine Belegung', () => {
  const p = buildRopaProjection({ 'rolle-1': 'controller', 'avv-2': 'yes', 'avv-3': 'scc' });
  const transfers = byId(p, 'transfers');
  assert.equal(transfers.status, ROPA_FIELD_STATUS.partial);
  assert.match(localize(transfers, en).value, /Standard Contractual Clauses/);
  assert.match(localize(transfers, de).value, /Standardvertragsklauseln/);
});

test('bejahter Transfer ohne Instrument ist eine Luecke, keine Belegung', () => {
  const p = buildRopaProjection({ 'rolle-1': 'controller', 'avv-2': 'yes' });
  const transfers = byId(p, 'transfers');
  assert.equal(transfers.status, ROPA_FIELD_STATUS.gap);
  assert.match(localize(transfers, de).note, /kein tragfähiges Transferinstrument/i);
  assert.match(localize(transfers, en).note, /no viable transfer instrument/i);
});

test('verneinter Transfer ist nicht einschlaegig, nicht offen', () => {
  const p = buildRopaProjection({ 'rolle-1': 'controller', 'avv-2': 'no' });
  assert.equal(byId(p, 'transfers').status, ROPA_FIELD_STATUS.notApplicable);
});

test('unbeantworteter Transfer bleibt offen', () => {
  assert.equal(
    byId(buildRopaProjection({ 'rolle-1': 'controller' }), 'transfers').status,
    ROPA_FIELD_STATUS.gap,
  );
});

test('Datenkategorien uebernehmen die Art.-9-Kategorie nur mit bejahter Elternfrage', () => {
  const affirmed = buildRopaProjection({
    'rolle-1': 'controller',
    'daten-1': 'yes',
    'daten-1a': 'healthData',
  });
  assert.match(localize(byId(affirmed, 'data-categories'), de).value, /Gesundheitsdaten/);
  assert.match(localize(byId(affirmed, 'data-categories'), en).value, /health data/i);

  // Same stale case as in the Muss-Liste: a withdrawn parent answer must not
  // carry the category into the record.
  const revoked = buildRopaProjection({
    'rolle-1': 'controller',
    'daten-1': 'no',
    'daten-1a': 'healthData',
  });
  assert.doesNotMatch(localize(byId(revoked, 'data-categories'), en).value, /health data/i);
});

test('TOM-Ja/Nein-Signale bleiben auch bei drei Treffern hoechstens teilweise', () => {
  const base = { 'rolle-1': 'controller' };
  const two = buildRopaProjection({ ...base, 'tom-1': 'yes', 'tom-2': 'yes' });
  assert.equal(byId(two, 'security-measures').status, ROPA_FIELD_STATUS.partial);
  const three = buildRopaProjection({
    ...base,
    'tom-1': 'yes',
    'tom-2': 'yes',
    'tom-2b': 'yes',
  });
  assert.equal(byId(three, 'security-measures').status, ROPA_FIELD_STATUS.partial);
  assert.equal(three.summary.counts.documented, 0);
});

test('Loeschfristen-Ja/Nein-Signal ersetzt keine konkreten Fristen', () => {
  const done = buildRopaProjection({ 'rolle-1': 'controller', 'nachweis-1b': 'yes' });
  assert.equal(byId(done, 'retention').status, ROPA_FIELD_STATUS.partial);
  assert.match(localize(byId(done, 'retention'), en).note, /specific envisaged time limits/);
  const missing = buildRopaProjection({ 'rolle-1': 'controller', 'nachweis-1b': 'no' });
  assert.equal(byId(missing, 'retention').status, ROPA_FIELD_STATUS.gap);
});

test('Systemname wird nie als Identitaet des Rechtstraegers ausgegeben', () => {
  const onlyName = buildRopaProjection(
    { 'rolle-1': 'controller' },
    { name: 'Scoring Engine Alpha' },
  );
  const identity = byId(onlyName, 'controller');
  assert.equal(identity.status, ROPA_FIELD_STATUS.gap);
  assert.equal(localize(identity, de).value, '');
  assert.doesNotMatch(JSON.stringify(identity), /Scoring Engine Alpha/);

  const withOwner = buildRopaProjection(
    { 'rolle-1': 'controller' },
    { name: 'Scoring Engine Alpha', owner: 'Privacy Team' },
  );
  assert.match(localize(byId(withOwner, 'controller'), en).value, /Project owner.*Privacy Team/);
  assert.match(localize(byId(withOwner, 'controller'), en).note, /not a substitute/i);
});

test('Weisungslage aus rolle-1c wird nicht als Verarbeitungskategorie ausgegeben', () => {
  const processor = buildRopaProjection({
    'rolle-1': 'processor',
    'rolle-1c': 'yes',
  });
  const categories = byId(processor, 'processing-categories');
  assert.equal(categories.status, ROPA_FIELD_STATUS.gap);
  assert.deepEqual(categories.valueRefs, []);
  assert.ok(!categories.sourceAnswers.includes('rolle-1c'));
  assert.match(localize(categories, en).note, /instruction status is not a substitute/i);
});

// ── Honesty limit ──────────────────────────────────────────────────────────
// The most important block: the projection must not pretend to be a complete record.

test('jedes Feld weist die Antwort-IDs aus, aus denen es stammt', () => {
  for (const entry of buildRopaProjection({ 'rolle-1': 'controller' }).fields) {
    assert.ok(
      Array.isArray(entry.sourceAnswers) && entry.sourceAnswers.length > 0,
      `${entry.id}: ohne Herkunftsangabe ist die Zeile nicht pruefbar`,
    );
    assert.match(entry.article, /^Art\. 30 Abs\. [12] lit\. [a-g]$/, `${entry.id}: Artikelzitat`);
  }
});

test('Felder mit Freitextanteil sagen das ausdruecklich', () => {
  const p = buildRopaProjection({ 'rolle-1': 'controller' });
  for (const id of ['controller', 'purposes', 'data-categories', 'recipients']) {
    assert.ok(byId(p, id).noteRef?.key, `${id}: die Grenze der Ableitbarkeit muss benannt sein`);
  }
});

test('ein leeres Assessment erzeugt keine Scheinbelegung', () => {
  const p = buildRopaProjection({ 'rolle-1': 'controller' });
  assert.equal(p.summary.counts.documented, 0, 'ohne Antworten ist nichts belegt');
  assert.equal(p.summary.coverage, 0);
  assert.equal(p.summary.registerDeclared, false);
});

test('nicht einschlaegige Felder senken die Abdeckung nicht', () => {
  const p = buildRopaProjection({
    'rolle-1': 'controller',
    'avv-2': 'no',
    'nachweis-1b': 'yes',
    'tom-1': 'yes',
    'tom-2': 'yes',
    'tom-2b': 'yes',
  });
  assert.equal(p.summary.counts['not-applicable'], 1);
  assert.equal(p.summary.relevant, p.summary.total - 1);
  assert.equal(p.summary.coverage, 0, 'reine Katalogsignale sind keine Inhaltsabdeckung');
  assert.ok(p.summary.signalCoverage > 0 && p.summary.signalCoverage <= 100);
});

test('die Selbstauskunft aus nachweis-1 wird getrennt gefuehrt, nicht verrechnet', () => {
  const declared = buildRopaProjection({ 'rolle-1': 'controller', 'nachweis-1': 'yes' });
  assert.equal(declared.summary.registerDeclared, true);
  assert.equal(
    declared.summary.counts.documented,
    0,
    'die Behauptung "im VVT erfasst" belegt keine einzige Pflichtangabe',
  );
});

test('auch ein maximal bejahtes Signal-Fixture erzeugt null dokumentierte Pflichtinhalte', () => {
  const p = buildRopaProjection(
    {
      'rolle-1': 'controller',
      'rolle-3': 'yes',
      'rechtsgrund-1': 'consent',
      'rechtsgrund-3': 'yes',
      'daten-1': 'yes',
      'daten-1a': 'healthData',
      'daten-2': 'yes',
      'daten-3': 'yes',
      'daten-5': 'yes',
      'avv-1': 'yes',
      'avv-2': 'yes',
      'avv-3': 'scc',
      'nachweis-1b': 'yes',
      'tom-1': 'yes',
      'tom-2': 'yes',
      'tom-2b': 'yes',
      'tom-4': 'yes',
    },
    { owner: 'Privacy Team', name: 'Must not appear' },
  );
  assert.equal(p.summary.counts.documented, 0);
  assert.equal(p.summary.coverage, 0);
  assert.ok(p.summary.counts.partial > 0);
  assert.ok(p.fields.every((entry) => entry.status !== ROPA_FIELD_STATUS.documented));
});

test('Modell enthaelt keine lokalisierten Rohtexte; DE und EN loesen alle Referenzen auf', () => {
  const fixtures = [
    buildRopaProjection(
      {
        'rolle-1': 'controller',
        'rolle-3': 'yes',
        'rechtsgrund-1': 'consent',
        'rechtsgrund-3': 'yes',
        'daten-1': 'yes',
        'daten-1a': 'healthData',
        'daten-2': 'yes',
        'daten-3': 'yes',
        'daten-5': 'yes',
        'avv-1': 'yes',
        'avv-2': 'yes',
        'avv-3': 'scc',
        'nachweis-1b': 'yes',
        'tom-1': 'yes',
      },
      { owner: 'Privacy Team' },
    ),
    buildRopaProjection({
      'rolle-1': 'processor',
      'rolle-1c': 'yes',
      'avv-2': 'yes',
      'avv-3': 'bcr',
      'tom-2': 'yes',
    }),
  ];

  for (const projection of fixtures) {
    for (const entry of projection.fields) {
      assert.ok(!Object.hasOwn(entry, 'label'), `${entry.id}: deutsches Fallback-Label im Modell`);
      assert.ok(!Object.hasOwn(entry, 'value'), `${entry.id}: Rohwert im Modell`);
      assert.ok(!Object.hasOwn(entry, 'note'), `${entry.id}: Rohhinweis im Modell`);
      for (const dictionary of [de, en]) {
        const localized = localize(entry, dictionary);
        assert.ok(localized.label, `${entry.id}: Label nicht lokalisiert`);
        assert.ok(!localized.label.startsWith('gdpr.'), `${entry.id}: roher Label-Key`);
        assert.ok(!localized.value.startsWith('gdpr.'), `${entry.id}: roher Value-Key`);
        assert.ok(!localized.note.startsWith('gdpr.'), `${entry.id}: roher Note-Key`);
      }
    }
  }
});

test('englische Projektion enthaelt keine deutschen Produkttexte', () => {
  const p = buildRopaProjection(
    {
      'rolle-1': 'controller',
      'rolle-3': 'yes',
      'rechtsgrund-1': 'legal',
      'rechtsgrund-3': 'yes',
      'daten-1': 'yes',
      'daten-1a': 'healthData',
      'avv-1': 'yes',
      'avv-2': 'yes',
      'avv-3': 'scc',
      'nachweis-1b': 'yes',
      'tom-1': 'yes',
      'tom-2': 'yes',
    },
    { owner: 'Privacy Team', name: 'System Name' },
  );
  const text = p.fields
    .flatMap((entry) => {
      const localized = localize(entry, en);
      return [localized.label, localized.value, localized.note];
    })
    .join(' ');
  assert.doesNotMatch(
    text,
    /\b(Verantwortlicher|Auftragsverarbeiter|Drittlandübermittlung|Löschfristen|Maßnahmen|bejaht|nicht erhoben|ergänzen)\b/i,
  );
  assert.match(text, /Project owner from system metadata/);
  assert.match(text, /Selected transfer instrument: Standard Contractual Clauses/);
});

console.log(`\nPassed: ${pass}`);
console.log('✅ Art.-30-VVT-Projektion: GREEN');
