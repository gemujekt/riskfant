/**
 * @file tests/test-aiact-dsgvo-crosswalk.mjs
 * Unit gate for the AI Act x GDPR crosswalk: the four overlap
 * areas and the pure resolver/summary. Framework-agnostic Node ESM gate.
 */
import assert from 'node:assert/strict';
import {
  CROSSWALK_AREAS,
  CROSSWALK_AREA_KEYS,
  resolveCrosswalk,
  summarizeCrosswalk,
  extractCoverageFromObligations,
} from '../src/data/crosswalk/aiact-dsgvo.js';

let passed = 0;
function ok(label, cond) {
  assert.ok(cond, label);
  console.log(`  ✓ ${label}`);
  passed += 1;
}

console.log('AI Act x GDPR crosswalk (Feld 2)');

// --- mapping integrity --------------------------------------------------------
ok('covers the four overlapping areas', CROSSWALK_AREAS.length === 4);
ok(
  'area keys are stable and ordered',
  CROSSWALK_AREA_KEYS.join(',') === 'human-oversight,transparency,traceability,security',
);
ok(
  'every area pairs at least one AI Act and one GDPR article',
  CROSSWALK_AREAS.every((a) => a.aiAct.length >= 1 && a.dsgvo.length >= 1),
);
ok(
  'every area carries an i18n key plus English fallback',
  CROSSWALK_AREAS.every(
    (a) =>
      typeof a.labelKey === 'string' &&
      a.labelKey.length > 0 &&
      typeof a.labelFallback === 'string' &&
      a.labelFallback.length > 0,
  ),
);

const byKey = Object.fromEntries(CROSSWALK_AREAS.map((a) => [a.key, a]));
ok(
  'human oversight maps AI Act 14 to GDPR 22',
  byKey['human-oversight'].aiAct[0].article === '14' &&
    byKey['human-oversight'].dsgvo[0].article === '22',
);
ok(
  'transparency maps AI Act 26(11) to GDPR 13-15',
  byKey.transparency.aiAct[0].article === '26(11)' &&
    byKey.transparency.dsgvo.map((r) => r.article).join(',') === '13,14,15',
);
ok(
  'traceability maps AI Act 11/12/26(6) to GDPR 30',
  byKey.traceability.aiAct.map((r) => r.article).join(',') === '11,12,26(6)' &&
    byKey.traceability.dsgvo[0].article === '30',
);
ok(
  'security maps AI Act 15(5) to GDPR 32',
  byKey.security.aiAct[0].article === '15(5)' && byKey.security.dsgvo[0].article === '32',
);

// --- resolver -----------------------------------------------------------------
const empty = resolveCrosswalk();
ok(
  'empty coverage yields four rows, all gaps',
  empty.length === 4 &&
    empty.every((r) => r.gap === true) &&
    empty.every((r) => r.consolidatable === false),
);

const mixed = resolveCrosswalk({
  'human-oversight': { aiAct: true, dsgvo: true },
  transparency: { aiAct: true, dsgvo: false },
  traceability: { aiAct: false, dsgvo: true },
  security: {},
});
const m = Object.fromEntries(mixed.map((r) => [r.key, r]));
ok(
  'both sides covered -> consolidatable, no gap',
  m['human-oversight'].consolidatable === true && m['human-oversight'].gap === false,
);
ok(
  'one side covered -> gap, not consolidatable',
  m.transparency.gap === true &&
    m.transparency.consolidatable === false &&
    m.traceability.gap === true,
);
ok(
  'resolver exposes the article lists per side',
  m.transparency.aiActArticles.join(',') === '26(11)' &&
    m.traceability.dsgvoArticles.join(',') === '30',
);
ok(
  'resolver carries the consolidation guidance',
  typeof m.security.consolidationFallback === 'string' &&
    m.security.consolidationFallback.length > 0,
);

// --- summary ------------------------------------------------------------------
const sum = summarizeCrosswalk(mixed);
ok(
  'summary counts total/gaps/consolidatable/fullyCovered',
  sum.total === 4 && sum.gaps === 3 && sum.consolidatable === 1 && sum.fullyCovered === 1,
);
ok(
  'summary of empty register: all gaps, none consolidatable',
  (() => {
    const s = summarizeCrosswalk(empty);
    return s.total === 4 && s.gaps === 4 && s.consolidatable === 0;
  })(),
);

// --- coverage extraction -----------------------------------------------------
ok(
  'every area carries its umbrella obligation ids',
  CROSSWALK_AREAS.every(
    (a) => Array.isArray(a.aiActObligationIds) && a.aiActObligationIds.length >= 1,
  ),
);

// A deployer high-risk assessment: deployer obligations present, DSGVO answered
// for Art. 22 (automated decisions) and Art. 30 (records).
const cov = extractCoverageFromObligations(
  ['deployerHighRisk', 'fundamentalRightsImpactAssessment', 'aiLiteracy'],
  ['22', '30'],
);
ok(
  'deployer obligation covers human-oversight and transparency on the AI Act side',
  cov['human-oversight'].aiAct === true &&
    cov.transparency.aiAct === true &&
    cov.traceability.aiAct === true,
);
ok(
  'security needs a provider obligation, so it is uncovered for a pure deployer',
  cov.security.aiAct === false,
);
ok(
  'DSGVO side covered where the area article was addressed',
  cov['human-oversight'].dsgvo === true && cov.traceability.dsgvo === true,
);
ok(
  'DSGVO side uncovered where the area article was not addressed',
  cov.transparency.dsgvo === false && cov.security.dsgvo === false,
);

// Provider + deployer obligations, all four DSGVO articles addressed.
const full = extractCoverageFromObligations(
  ['providerHighRisk', 'deployerHighRisk'],
  ['22', '13', '30', '32'],
);
ok('provider obligation covers the security AI Act side', full.security.aiAct === true);
ok(
  'a single transparency article (13) covers the transparency DSGVO side',
  full.transparency.dsgvo === true,
);

// Composition: extraction -> resolver -> register.
const register = resolveCrosswalk(
  extractCoverageFromObligations(
    ['providerHighRisk', 'deployerHighRisk'],
    ['22', '13', '14', '15', '30', '32'],
  ),
);
ok(
  'full coverage composes to zero gaps, four consolidatable',
  summarizeCrosswalk(register).gaps === 0 && summarizeCrosswalk(register).consolidatable === 4,
);

const none = extractCoverageFromObligations([], []);
ok(
  'empty signals yield no coverage on either side',
  Object.values(none).every((c) => c.aiAct === false && c.dsgvo === false),
);
ok(
  'empty extraction composes to four full gaps',
  summarizeCrosswalk(resolveCrosswalk(none)).gaps === 4,
);

console.log(`\n${passed} crosswalk assertions passed.`);
