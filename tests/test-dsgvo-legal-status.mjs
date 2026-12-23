#!/usr/bin/env node
/**
 * tests/test-dsgvo-legal-status.mjs
 *
 * Gate: DSGVO legal-status layer, norm calendar and the content-pack
 * gates built on them.
 *
 * Background: the DSGVO statements carry a legal state like the EU AI Act
 * track: every source has a binding level, a verification date and a
 * staleness bound. A DSGVO verdict that cannot say which state of the legal
 * material produced it is weaker evidence than the AI Act verdict beside it.
 *
 * Usage: node tests/test-dsgvo-legal-status.mjs
 * Exit: 0 on success, 1 on first failure.
 */

import assert from 'node:assert/strict';
import {
  GDPR_BINDING_LEVEL,
  GDPR_LEGAL_LAYER,
  GDPR_LEGAL_SOURCE_REFS,
  createGdprLegalSourceSnapshot,
  evaluateGdprSourceReleaseGate,
  isGdprBindingLevel,
  resolveGdprLegalStatus,
  toGdprLegalCalendarDate,
} from '../src/data/dsgvo/legal-status.js';
import {
  GDPR_NORM_CALENDAR,
  findGdprNormCalendarDateMismatches,
  findGdprNormCalendarSourceGaps,
  findGdprNormCalendarStatusGaps,
  listGdprNormEntries,
  resolveGdprNormEntry,
} from '../src/data/dsgvo/norm-calendar.js';
import { buildGdprEdpbContentPack } from '../src/core/content-assurance/dsgvo-edpb-pack.js';
import { CONTENT_SOURCES } from '../src/data/content-sources.js';
import { REGULATORY_CONTENT_PACK_VERSIONS } from '../src/data/regulatory-content-pack-versions.js';

let pass = 0;
function test(name, fn) {
  fn();
  pass++;
  console.log(`  ✓ ${name}`);
}

console.log('WP2/WP3 - DSGVO Rechtsstand, Normkalender und Pack-Gates');

// ── Source registry ────────────────────────────────────────────────────────

test('every declared legal source resolves in the register', () => {
  for (const ref of GDPR_LEGAL_SOURCE_REFS) {
    assert.ok(CONTENT_SOURCES[ref], `unknown source ref: ${ref}`);
  }
});

test('every legal source carries a known binding level and a verification date', () => {
  for (const ref of GDPR_LEGAL_SOURCE_REFS) {
    const snapshot = createGdprLegalSourceSnapshot(ref, '2026-07-28');
    assert.ok(
      isGdprBindingLevel(snapshot.bindingLevel),
      `${ref} has no valid binding level (${snapshot.bindingLevel})`,
    );
    assert.match(snapshot.verifiedAt, /^\d{4}-\d{2}-\d{2}$/, `${ref} has no verifiedAt`);
  }
});

test('the source release gate is green for the current register', () => {
  const gate = evaluateGdprSourceReleaseGate('2026-07-28');
  assert.ok(gate.passed, `release gate red: ${gate.failures.join(', ')}`);
});

test('court, national-law and AI-Act sources resolve to official records with exact force', () => {
  for (const [sourceRef, bindingLevel, urlPattern] of [
    ['cjeu-c-634-21-schufa', GDPR_BINDING_LEVEL.bindingCourtInterpretation, /curia\.europa\.eu/],
    [
      'cjeu-c-311-18-schrems-ii',
      GDPR_BINDING_LEVEL.bindingCourtInterpretation,
      /curia\.europa\.eu/,
    ],
    ['bdsg-2018', GDPR_BINDING_LEVEL.bindingPrimaryLaw, /gesetze-im-internet\.de/],
    ['eu-ai-act-2024-1689', GDPR_BINDING_LEVEL.bindingPrimaryLaw, /eur-lex\.europa\.eu/],
  ]) {
    const snapshot = createGdprLegalSourceSnapshot(sourceRef, '2026-07-28');
    assert.equal(snapshot.known, true, `${sourceRef}: official source record missing`);
    assert.equal(snapshot.bindingLevel, bindingLevel, `${sourceRef}: wrong binding level`);
    assert.match(snapshot.url, urlPattern, `${sourceRef}: not bound to the official authority`);
  }
});

// The whole point of a staleness bound is that it eventually bites. A gate that
// can never turn red is decoration.
test('the release gate turns red once verification ages out', () => {
  const future = evaluateGdprSourceReleaseGate('2035-01-01');
  assert.equal(future.passed, false, 'a decade-old verification must not pass');
  assert.ok(
    future.failures.some((entry) => entry.includes(':stale:')),
    'staleness must be the reported reason',
  );
});

// Supervisory authority lists are PDFs on authority servers and can be replaced
// in place. They carry the Art. 35(4) citations, so their bytes are pinned, and
// the source release gate fails closed on a missing or differing pin.
test('die Art.-35(4)-Aufsichtsliste ist als solche klassifiziert', () => {
  const snapshot = createGdprLegalSourceSnapshot('dsk-muss-liste-art35-4', '2026-07-28');
  assert.equal(snapshot.bindingLevel, GDPR_BINDING_LEVEL.supervisoryAuthorityList);
});

test('die offizielle DSK-Liste ist exakt byte-gepinnt', () => {
  const source = CONTENT_SOURCES['dsk-muss-liste-art35-4'];
  assert.equal(
    source.artifactUrl,
    'https://www.datenschutzkonferenz-online.de/media/ah/20181017_ah_DSK_DSFA_Muss-Liste_Version_1.1_Deutsch.pdf',
  );
  assert.equal(source.sha256, 'c42fa3bed399ab837a3fad9fd8790009c754d4583245a8d7f37464d48ef8b027');
  const snapshot = createGdprLegalSourceSnapshot('dsk-muss-liste-art35-4', '2026-07-28');
  assert.equal(snapshot.integrityPinned, true);
  assert.deepEqual(snapshot.integrityArtifacts, [
    {
      artifactUrl: source.artifactUrl,
      sha256: source.sha256,
    },
  ]);
  const gate = evaluateGdprSourceReleaseGate('2026-07-28');
  assert.deepEqual(gate.unpinnedAuthorityLists, []);
  assert.equal(gate.passed, true, gate.failures.join(', '));
});

test('ein fehlender oder abweichender DSK-Pin blockiert die Freigabe', () => {
  const source = CONTENT_SOURCES['dsk-muss-liste-art35-4'];
  const originalHash = source.sha256;
  try {
    source.sha256 = '0'.repeat(64);
    const mismatch = evaluateGdprSourceReleaseGate('2026-07-28');
    assert.equal(mismatch.passed, false);
    assert.ok(
      mismatch.failures.includes('dsk-muss-liste-art35-4:integrity-pin-mismatch'),
      mismatch.failures.join(', '),
    );

    source.sha256 = '';
    const missing = evaluateGdprSourceReleaseGate('2026-07-28');
    assert.equal(missing.passed, false);
    assert.ok(
      missing.failures.includes('dsk-muss-liste-art35-4:missing-integrity-pin'),
      missing.failures.join(', '),
    );
  } finally {
    source.sha256 = originalHash;
  }
});

test('the aggregate legal status reports the OLDEST verification, not the newest', () => {
  const status = resolveGdprLegalStatus('2026-07-28');
  const oldest = status.sources
    .map((entry) => entry.verifiedAt)
    .filter(Boolean)
    .sort()[0];
  assert.equal(
    status.lastVerifiedAt,
    oldest,
    'the register is only as current as its least recently checked source',
  );
});

test('no GDPR source is parked on the adopted-future planning layer', () => {
  for (const ref of GDPR_LEGAL_SOURCE_REFS) {
    const snapshot = createGdprLegalSourceSnapshot(ref, '2026-07-28');
    assert.equal(
      snapshot.legalLayer,
      GDPR_LEGAL_LAYER.currentLaw,
      `${ref}: proposals (e.g. the Data Omnibus) are not applicable law and must not ship as current`,
    );
  }
});

test('an unknown source ref degrades to a safe, explicit snapshot', () => {
  const snapshot = createGdprLegalSourceSnapshot('does-not-exist', '2026-07-28');
  assert.equal(snapshot.known, false);
  assert.equal(snapshot.integrityPinned, false);
});

test('calendar dates resolve on the Brussels civil day', () => {
  // 22:30 UTC on 27 July is already 28 July in Brussels (CEST, UTC+2).
  assert.equal(toGdprLegalCalendarDate(new Date('2026-07-27T22:30:00Z')), '2026-07-28');
});

// ── Norm calendar ──────────────────────────────────────────────────────────

test('every calendar entry resolves to a registered source', () => {
  assert.deepEqual(findGdprNormCalendarSourceGaps(), []);
});

test('publication dates in the calendar agree with the source register', () => {
  assert.deepEqual(findGdprNormCalendarDateMismatches(), []);
});

test('every calendar entry uses the approved status vocabulary', () => {
  assert.deepEqual(findGdprNormCalendarStatusGaps(), []);
});

test('the calendar states the GDPR application date, not its adoption date', () => {
  const entry = resolveGdprNormEntry('gdprApplicable');
  assert.ok(entry);
  assert.equal(entry.date, '2018-05-25');
  assert.equal(entry.dateKind, 'applicableFrom');
});

test('every calendar entry declares what kind of date it carries', () => {
  for (const entry of listGdprNormEntries()) {
    assert.ok(
      ['applicableFrom', 'publication', 'decision'].includes(entry.dateKind),
      `${entry.key}: an unlabelled date is how citation errors start`,
    );
    assert.match(entry.date, /^\d{4}-\d{2}-\d{2}$/);
  }
});

test('calendar keys match their map keys', () => {
  for (const [key, entry] of Object.entries(GDPR_NORM_CALENDAR)) {
    assert.equal(entry.key, key, `calendar key drift at ${key}`);
  }
});

test('EDPB adoption and publication dates are not conflated', () => {
  const breach = CONTENT_SOURCES['edpb-guidelines-9-2022-breach'];
  assert.equal(breach.version, 'Guidelines 9/2022, Version 2.0');
  assert.equal(breach.adoptionDate, '2023-03-28');
  assert.equal(breach.publicationDate, '2023-04-04');
  assert.equal(resolveGdprNormEntry('edpbBreachNotification').date, '2023-04-04');

  const aiModels = CONTENT_SOURCES['edpb-opinion-28-2024-ai-models'];
  assert.equal(aiModels.adoptionDate, '2024-12-17');
  assert.equal(aiModels.publicationDate, '2024-12-18');
  assert.equal(resolveGdprNormEntry('edpbAiModels').date, '2024-12-18');

  const consent = CONTENT_SOURCES['edpb-guidelines-05-2020-consent'];
  assert.equal(consent.version, 'Guidelines 05/2020, Version 1.1');
  assert.equal(consent.adoptionDate, '2020-05-04');
  assert.equal(consent.correctedAt, '2020-05-13');

  const pack = buildGdprEdpbContentPack();
  const breachSnapshot = pack.sourceRegistry.find(
    (source) => source.sourceRef === 'edpb-guidelines-9-2022-breach',
  );
  const consentSnapshot = pack.sourceRegistry.find(
    (source) => source.sourceRef === 'edpb-guidelines-05-2020-consent',
  );
  assert.equal(breachSnapshot.adoptionDate, '2023-03-28');
  assert.equal(breachSnapshot.publicationDate, '2023-04-04');
  assert.equal(consentSnapshot.correctedAt, '2020-05-13');
});

// ── Content pack ───────────────────────────────────────────────────────────

test('the GDPR pack carries its own content version, not a borrowed one', () => {
  const pack = buildGdprEdpbContentPack();
  assert.match(pack.packVersion, /^\d{4}\.\d{2}\.\d{2}\.\d+$/);
  assert.equal(REGULATORY_CONTENT_PACK_VERSIONS['gdpr-edpb'], pack.packVersion);
  assert.notEqual(
    REGULATORY_CONTENT_PACK_VERSIONS['gdpr-edpb'],
    REGULATORY_CONTENT_PACK_VERSIONS['threat-analysis'],
    'the GDPR pack must not be aliased to the shared source-registry version again',
  );
});

test('all GDPR content gates are green', () => {
  const pack = buildGdprEdpbContentPack();
  const red = pack.gates
    .map((gate) => ({ id: gate.id, failures: gate.failures || gate.violations || [] }))
    .filter((gate) => gate.failures.length);
  assert.deepEqual(
    red.map((gate) => `${gate.id}: ${gate.failures.slice(0, 3).join(', ')}`),
    [],
  );
});

test('the pack carries the gates WP3 added, by id', () => {
  const ids = new Set(buildGdprEdpbContentPack().gates.map((gate) => gate.id));
  for (const id of [
    'gdpr-edpb.source-release-contract',
    'gdpr-edpb.norm-calendar-contract',
    'gdpr-edpb.translation-contract',
    'gdpr-edpb.muss-liste-question-contract',
    'gdpr-edpb.source-usage-contract',
  ]) {
    assert.ok(ids.has(id), `missing gate: ${id}`);
  }
});

test('gate ids are unique (a shadowed gate reports nothing)', () => {
  const ids = buildGdprEdpbContentPack().gates.map((gate) => gate.id);
  assert.equal(new Set(ids).size, ids.length, `duplicate gate id in ${ids.join(', ')}`);
});

// Regression: the Art. 33/34 breach guidance is registered and a mapping rule
// points at it, so the four `meldung` questions cite it instead of falling back
// to the bare Regulation text.
test('Art. 33/34 questions cite the EDPB breach guidance', () => {
  const pack = buildGdprEdpbContentPack();
  const meldung = pack.items.filter((item) => item.id.startsWith('gdpr-edpb.question.meldung-'));
  assert.ok(meldung.length >= 4, 'the breach section must be represented in the pack');
  for (const item of meldung) {
    assert.ok(
      (item.sourceRefs || []).includes('edpb-guidelines-9-2022-breach'),
      `${item.id} must cite the breach guidance`,
    );
  }
});

test('court, BDSG and AI-Act claims carry their exact primary source refs', () => {
  const pack = buildGdprEdpbContentPack();
  const byId = (id) => {
    const item = pack.items.find((candidate) => candidate.id === id);
    assert.ok(item, `missing content item: ${id}`);
    return item;
  };
  const expectRefs = (id, refs) => {
    const actual = byId(id).sourceRefs || [];
    for (const ref of refs) {
      assert.ok(actual.includes(ref), `${id} must cite ${ref}; got ${actual.join(', ')}`);
    }
  };

  expectRefs('gdpr-edpb.question.rechte-4c', ['cjeu-c-634-21-schufa', 'bdsg-2018']);
  expectRefs('gdpr-edpb.action.act39t', ['cjeu-c-634-21-schufa', 'bdsg-2018']);
  expectRefs('gdpr-edpb.question.avv-3', ['cjeu-c-311-18-schrems-ii']);
  expectRefs('gdpr-edpb.question.daten-5', ['eu-ai-act-2024-1689']);
});

test('Art. 10 catalogue copy does not miscite section 22 BDSG', () => {
  const pack = buildGdprEdpbContentPack();
  const question = pack.items.find((item) => item.id === 'gdpr-edpb.question.daten-2c');
  const option = pack.items.find(
    (item) => item.id === 'gdpr-edpb.question.daten-2c.option.union-ms-law',
  );
  assert.ok(question && option);
  assert.doesNotMatch(`${question.text} ${option.title}`, /§\s*22|22\s*ff\.\s*BDSG/i);
  assert.match(`${question.text} ${option.title}`, /konkrete.*Befugnisnorm/i);
});

test('action items expose resolvable i18n keys, not raw catalogue keys', () => {
  const pack = buildGdprEdpbContentPack();
  const actions = pack.items.filter((item) => item.type === 'action');
  assert.ok(actions.length > 0);
  for (const item of actions) {
    assert.doesNotMatch(
      item.titleKey,
      /^act\d+[td]$/,
      `${item.id}: the short catalogue key is not an i18n key`,
    );
  }
});

console.log(`\nPassed: ${pass}`);
console.log('✅ DSGVO Legal-Status, Norm-Calendar & Pack-Gate: GREEN');
