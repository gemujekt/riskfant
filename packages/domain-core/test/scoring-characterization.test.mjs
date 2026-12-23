/**
 * Characterization test: the core GDPR scoring (src/services/scoring.js is a
 * thin pre-binding bridge). The test exercises the core directly with the REAL
 * legal-fact tables (loaded from src/data/dsgvo/*, pure and Node-loadable)
 * installed via installDsgvoScoringData, and pins:
 *   - the Art. 35 DPIA decision hierarchy (scope gate, hard triggers, Art. 35(4)
 *     list (Muss-Liste), two criteria, score thresholds, combination flags),
 *   - the two injected inputs: `{ mussListe }` toggles the Art. 35(4) step
 *     (default ON), and `{ clock }` controls `generatedAt` (default system clock),
 *   - the industry resolution invariant (live and export score identically).
 *
 * Pure Node (node:test). No globals, no `__RKF_DSFA_MUSS_LISTE__` read in the core.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

const core = await import('../dist/scoring/index.js');
const wp248 = await import(resolve(repoRoot, 'src/data/dsgvo/wp248-criteria.js'));
const sections = await import(resolve(repoRoot, 'src/data/dsgvo/sections.js'));
const questions = await import(resolve(repoRoot, 'src/data/dsgvo/questions.js'));
const mussListe = await import(resolve(repoRoot, 'src/data/dsgvo/muss-liste.js'));

core.installDsgvoScoringData({
  WP248_WEIGHTS: wp248.WP248_WEIGHTS,
  WP248_DSFA_THRESHOLD: wp248.WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND: wp248.WP248_DSFA_RECOMMEND,
  ART35_HARD_TRIGGERS: wp248.ART35_HARD_TRIGGERS,
  INDUSTRY_WEIGHT_MODS: wp248.INDUSTRY_WEIGHT_MODS,
  SECTIONS: questions.SECTIONS,
  SEC_META: sections.SEC_META,
  applicableMussListe: mussListe.applicableMussListe,
  mussListeReviewState: mussListe.mussListeReviewState,
});

function completeNonPublicMussListe(overrides = {}) {
  return {
    'scope-sector-type': 'non-public',
    // The DSK list applies automatically only for the German supervisory
    // jurisdiction; the core passes this fact through to the resolver.
    'scope-jurisdiction-country': 'de',
    ...Object.fromEntries(
      mussListe.MUSS_LISTE.map((entry) => [mussListe.mussListeQuestionId(entry.listNo), 'no']),
    ),
    ...overrides,
  };
}

test('scope gate: GDPR not applicable → not-applicable (no required/not-required verdict)', () => {
  const r = core.determineDpiaStatus(0, new Set(['gdpr-not-applicable']), new Set(), {});
  assert.equal(r.status, 'not-applicable');
  assert.equal(r.reason, 'gdpr-not-applicable');
});

test('Art. 35(3) hard trigger fires required (C1&&C2 evaluation/scoring + automated decision)', () => {
  // rechte-4=yes → art22 → C2; dsfa-1=yes → C1 (dsfa-N → CN fallback path)
  const b = core.generateScoreBreakdown({ 'rechte-4': 'yes', 'dsfa-1': 'yes' });
  assert.equal(b.dpia.status, 'required');
});

test('Art. 35(4) Muss-Liste: enabled by default → fires; disabled via { mussListe:false } → suppressed', () => {
  // DSK Nr. 16: Art.9/10 data (special-categories) + innovative tech (C8). Use
  // daten-1=yes (special-categories) + dsfa-8=yes (C8).
  const answers = completeNonPublicMussListe({
    'scope-industry': 'health',
    'daten-1': 'yes',
    'daten-1a': 'healthData',
    'dsfa-8': 'yes',
    [mussListe.mussListeQuestionId(16)]: 'yes',
  });
  const on = core.generateScoreBreakdown(answers); // default mussListe ON
  assert.ok(on.dpia.mussListe, 'muss-liste entry expected when gate is ON (default)');
  assert.equal(on.dpia.reason, 'muss-liste');
  assert.ok(on.dpia.mussListe.citation, 'muss-liste citation must be present for export');

  // With the gate OFF, the Muss-Liste step is skipped. The same facts still
  // trigger a DPIA via the remaining WP248 paths (C4 special + C8 → two criteria),
  // but the reason must NOT be 'muss-liste'.
  const off = core.generateScoreBreakdown(answers, 'none', { mussListe: false });
  assert.notEqual(off.dpia.reason, 'muss-liste');
  assert.equal(off.dpia.mussListe, null);
});

test('WP248 two-criteria rule → presumed-required (C5 + C6 via dsfa-5/dsfa-6)', () => {
  const r = core.determineDpiaStatus(2, new Set(), new Set(['C5', 'C6']));
  assert.equal(r.status, 'presumed-required');
  assert.equal(r.reason, 'wp248-two-criteria');
});

test('special-categories + large-scale → required (Art. 35(3)(b))', () => {
  const r = core.determineDpiaStatus(
    0,
    new Set(['special-categories', 'large-scale']),
    new Set(['C5']),
    {},
  );
  assert.equal(r.status, 'required');
});

test('incomplete assessment → review-required, not a negative verdict', () => {
  const r = core.determineDpiaStatus(0, new Set(), new Set(), {});
  assert.equal(r.status, 'review-required');
  assert.equal(r.reason, 'sector-jurisdiction-unresolved');
});

test('fully reviewed assessment without trigger → neutral negative result', () => {
  const r = core.determineDpiaStatus(0, new Set(), new Set(), completeNonPublicMussListe());
  assert.equal(r.status, 'not-required');
  assert.equal(r.reason, 'no-trigger-identified');
  assert.equal(r.mussListeReview.complete, true);
});

test('empty answers → not-evaluated risk + grey compliance light', () => {
  const b = core.generateScoreBreakdown({});
  assert.equal(b.overallRiskLevel, 'not-evaluated');
  assert.equal(b.processingRiskLevel, 'not-evaluated');
  assert.equal(b.complianceTrafficLight, 'grey');
});

test('F7 invariant: identical answers score identically regardless of industryCode arg when DSGVO field set', () => {
  const answers = { 'scope-industry': 'finance', 'daten-1': 'yes', 'daten-4': 'yes' };
  const live = core.generateScoreBreakdown(answers);
  const exp = core.generateScoreBreakdown(answers, 'health'); // export passes a different code
  // DSGVO answer 'scope-industry' wins → both resolve to 'finance'
  assert.equal(live.industry, 'finance');
  assert.equal(exp.industry, 'finance');
  assert.equal(live.dpia.wpScore, exp.dpia.wpScore);
  assert.equal(live.dpia.status, exp.dpia.status);
});

test('clock injection controls generatedAt; default clock yields a valid ISO timestamp', () => {
  const frozen = new Date('2020-01-02T03:04:05.000Z');
  const b = core.generateScoreBreakdown({ 'scope-1': 'yes' }, 'none', { clock: () => frozen });
  assert.equal(b.generatedAt, '2020-01-02T03:04:05.000Z');
  // default clock path
  const d = core.generateScoreBreakdown({ 'scope-1': 'yes' });
  assert.ok(!Number.isNaN(Date.parse(d.generatedAt)), 'default generatedAt must parse as a date');
});

// The score-only WP248 stages ('wp248-threshold' / 'wp248-recommend',
// hierarchy steps 3b/4) are pinned in isolation with criteria.size === 1. A single
// criterion CAN reach the mandatory threshold once an industry modifier is
// added on top of its base weight (C2 base weight 3 + finance modifier 1 = 4
// = WP248_DSFA_THRESHOLD), and reaches the recommend band with the base
// weight alone (C2 base weight 3 = WP248_DSFA_RECOMMEND). Both fixtures use
// ONLY dsfa-2 (C2) so no second WP248 criterion, Art. 35(3) hard trigger or
// Muss-Liste entry can also fire and mask the reason under test.
test('WP248 score-only threshold rule (single criterion + industry modifier) -> recommended, reason wp248-threshold', () => {
  // dsfa-2=yes -> C2 (base weight 3); scope-industry=finance adds the +1
  // finance modifier for C2 (see INDUSTRY_WEIGHT_MODS.finance.C2) -> score 4.
  const b = core.generateScoreBreakdown({ 'scope-industry': 'finance', 'dsfa-2': 'yes' });
  assert.deepEqual(b.dpia.criteria, ['C2'], 'exactly one WP248 criterion triggered');
  assert.equal(b.dpia.wpScore, wp248.WP248_DSFA_THRESHOLD, 'score lands exactly on the threshold');
  assert.equal(b.dpia.status, 'recommended');
  assert.equal(b.dpia.reason, 'wp248-threshold');
});

test('WP248 score-only recommend rule (single criterion, no industry modifier) -> recommended, reason wp248-recommend', () => {
  // dsfa-2=yes alone -> C2 base weight 3, no industry set -> score 3, which
  // is >= WP248_DSFA_RECOMMEND (3) but < WP248_DSFA_THRESHOLD (4).
  const b = core.generateScoreBreakdown({ 'dsfa-2': 'yes' });
  assert.deepEqual(b.dpia.criteria, ['C2'], 'exactly one WP248 criterion triggered');
  assert.equal(
    b.dpia.wpScore,
    wp248.WP248_DSFA_RECOMMEND,
    'score lands exactly on the recommend band',
  );
  assert.equal(b.dpia.status, 'recommended');
  assert.equal(b.dpia.reason, 'wp248-recommend');
});

test('resolveIndustryCode resolution order: answer > explicit > none', () => {
  assert.equal(core.resolveIndustryCode({ 'scope-industry': 'finance' }, 'health'), 'finance');
  assert.equal(core.resolveIndustryCode({}, 'health'), 'health');
  assert.equal(core.resolveIndustryCode({}, 'unknown-code'), 'none');
  assert.equal(core.resolveIndustryCode({}), 'none');
});
