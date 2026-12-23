/**
 * Characterization test: the core EU AI Act classification engine + obligation
 * resolution (src/services/flowchart-engine.js + the obligation-resolution
 * functions of the application, which are thin BRIDGES). We
 * exercise the core directly with the REAL `rc` question tree and the REAL
 * OBLIGATIONS_CATALOG (loaded from src/data/eu-ai-act/* - pure, Node-loadable),
 * installed via installAiActQuestions / installAiActObligationsCatalog.
 *
 * We pin: the full provider-high-risk classification path, the Art. 5
 * prohibited-practice override (roadmap stripped to prohibited+aiLiteracy), the
 * authorised-representative path, the out-of-scope reset, serialization
 * round-trip, and obligation resolution (resolveObligations / getObligationDetails
 * with the enrichDeadline decorator default = identity, so the core stays
 * clock-free).
 *
 * Pure Node (node:test). The core reads injected packs; no SPA data import in core.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(__dirname, '../../..');

const core = await import('../dist/eu-ai-act/index.js');
const questions = await import(resolve(repoRoot, 'src/data/eu-ai-act/questions.js'));
const obligations = await import(resolve(repoRoot, 'src/data/eu-ai-act/obligations.js'));

core.installAiActQuestions(questions.rc);
core.installAiActObligationsCatalog(obligations.OBLIGATIONS_CATALOG);

test('engine installs the real rc tree; question count is positive and A0 is the entry', () => {
  assert.ok(core.getQuestionCount() > 0, 'rc must be installed');
  const s = core.createClassificationState();
  assert.equal(s.currentQuestion, 'A0');
  assert.equal(s.classificationFinalized, false);
});

test('out-of-scope finalization resets all risk flags and clears obligations', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    result: 'outOfScope',
    highRisk: true,
    obligations: new Set(['providerHighRisk']),
  });
  assert.equal(terminal.aiActRiskClass, 'outOfScope');
  assert.equal(terminal.highRisk, false);
  assert.equal([...terminal.obligations].length, 0);
  assert.equal(terminal.classificationFinalized, true);
});

test('authorised-representative path keeps a dedicated class (cannot relabel to minimal)', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    answers: { E1: 'authorisedRepresentative' },
  });
  assert.equal(terminal.aiActRiskClass, 'authorisedRepresentative');
  assert.equal(terminal.result, 'classified');
});

test('high-risk provider gets role-scoped providerHighRisk obligation', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    highRisk: true,
    answers: { E1: 'provider' },
    annexIII: ['annexIII-x'],
  });
  assert.equal(terminal.aiActRiskClass, 'high');
  assert.ok(terminal.obligations.has('providerHighRisk'));
});

test('high-risk provider and deployer roles are cumulative', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    highRisk: true,
    answers: { E1: 'provider' },
    assessmentFacts: { entityRoles: ['provider', 'deployer'] },
    annexIII: ['annexIII-x'],
  });
  assert.equal(terminal.aiActRiskClass, 'high');
  assert.ok(terminal.obligations.has('providerHighRisk'));
  assert.ok(terminal.obligations.has('deployerHighRisk'));
});

test('personal use suppresses only the cumulative deployer high-risk obligation', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    highRisk: true,
    answers: { E1: 'deployer' },
    assessmentFacts: { entityRoles: ['deployer', 'provider'] },
    exclusions: ['personalUse'],
    annexIII: ['annexIII-x'],
  });
  assert.equal(terminal.aiActRiskClass, 'high');
  assert.ok(terminal.obligations.has('providerHighRisk'));
  assert.ok(!terminal.obligations.has('deployerHighRisk'));
});

test('prohibited override strips the roadmap to prohibited (+ preserved aiLiteracy)', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    prohibited: true,
    highRisk: true, // must be cleared by the override
    obligations: new Set(['providerHighRisk', 'aiLiteracy', 'deployerHighRisk']),
  });
  assert.equal(terminal.aiActRiskClass, 'prohibited');
  assert.equal(terminal.highRisk, false);
  assert.ok(terminal.obligations.has('prohibited'));
  assert.ok(terminal.obligations.has('aiLiteracy'), 'aiLiteracy is preserved');
  assert.ok(!terminal.obligations.has('providerHighRisk'), 'other obligations stripped');
});

test('open-source minimal exclusion applies (non-GPAI, no other trigger)', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    exclusions: ['openSource'],
    isGPAI: false,
  });
  assert.equal(terminal.aiActRiskClass, 'excluded');
  assert.equal(terminal.result, 'excluded');
});

test('processAnswer rejects an off-turn / unknown question without mutating', () => {
  const s = core.createClassificationState(); // on A0
  const same = core.processAnswer(s, 'E1', 'provider'); // not the current question
  assert.equal(same, s, 'off-turn answer returns the same state unchanged');
  const unknown = core.processAnswer(s, 'ZZ-not-real', 'x');
  assert.equal(unknown, s, 'unknown question returns the same state unchanged');
});

test('exportAnswers/importAnswers round-trip preserves the Set + flags', () => {
  const terminal = core.finalizeClassification({
    ...core.createClassificationState(),
    currentQuestion: null,
    highRisk: true,
    answers: { E1: 'provider' },
    annexIII: ['x'],
  });
  const exported = core.exportAnswers(terminal);
  assert.ok(Array.isArray(exported.obligations), 'Set serialized to Array');
  const rebuilt = core.importAnswers(exported);
  assert.ok(rebuilt.obligations instanceof Set, 'Array restored to Set');
  assert.equal(rebuilt.aiActRiskClass, 'high');
  assert.deepEqual([...rebuilt.obligations].sort(), [...terminal.obligations].sort());
});

test('resolveObligations resolves ids to full detail objects with priority + flattened requirements', () => {
  const details = core.resolveObligations(
    new Set(['providerHighRisk', 'aiLiteracy', 'unknown-id']),
  );
  // unknown-id is skipped
  assert.equal(details.length, 2);
  const provider = details.find((d) => d.id === 'providerHighRisk') || details[0];
  assert.equal(typeof provider.priority, 'string');
  assert.ok(Array.isArray(provider.requirements), 'requirements flattened to an array');
  assert.ok(provider.requirements.length > 0, 'providerHighRisk has requirements');
});

test('getObligationDetails: unknown id → null; known id → priority + fineTier', () => {
  assert.equal(core.getObligationDetails('does-not-exist'), null);
  const d = core.getObligationDetails('prohibited');
  assert.ok(d, 'known obligation resolves');
  assert.equal(d.priority, 'critical');
  assert.equal(d.fineTier, 'tier1');
  assert.ok(d.fineTierLabel && d.fineTierLabel.includes('Art. 99'));
  assert.match(d.fineTierLabel, /^Up to /);
});

test('Art.-99 accessors are the single source of truth (agree with getObligationDetails + tier chain)', () => {
  // Pin the obligation ids that carry a non-default priority / a fine tier.
  // These mirror the canonical OBLIGATION_PRIORITY / OBLIGATION_FINE_TIER tables.
  const expectedPriority = {
    prohibited: 'critical',
    aiLiteracy: 'critical',
    gpaiProvider: 'critical',
    gpaiProviderOpenSourceNonSystemic: 'critical',
    gpaiSystemicRisk: 'critical',
    providerHighRisk: 'high',
    deployerHighRisk: 'high',
    fundamentalRightsImpactAssessment: 'high',
    notifyNCA: 'high',
    distributorHighRisk: 'medium',
    importerHighRisk: 'medium',
    productManufacturer: 'medium',
    handover: 'medium',
    authorisedRepresentative: 'medium',
    transparencyNaturalPersons: 'medium',
    transparencySyntheticContent: 'medium',
    transparencyEmotionBiometric: 'medium',
    transparencyDeepfake: 'low',
    transparencyPublicInterestText: 'low',
  };
  const expectedTier = {
    prohibited: 'tier1',
    providerHighRisk: 'tier2',
    gpaiProvider: 'tier2',
    gpaiProviderOpenSourceNonSystemic: 'tier2',
    gpaiSystemicRisk: 'tier2',
    deployerHighRisk: 'tier2',
    transparencyNaturalPersons: 'tier2',
    transparencySyntheticContent: 'tier2',
    transparencyEmotionBiometric: 'tier2',
    transparencyDeepfake: 'tier2',
    transparencyPublicInterestText: 'tier2',
  };

  for (const [id, prio] of Object.entries(expectedPriority)) {
    assert.equal(core.getObligationPriority(id), prio, `priority(${id})`);
  }
  for (const [id, tier] of Object.entries(expectedTier)) {
    assert.equal(core.getObligationFineTier(id), tier, `fineTier(${id})`);
    if (!id.startsWith('gpai')) {
      assert.equal(
        core.getObligationFineTierLabel(id),
        core.getFineTierLabel(tier),
        `tierLabel chain(${id})`,
      );
    }
    const expectedArticle = id.startsWith('gpai') ? 'Art. 101(1)' : 'Art. 99';
    assert.ok(core.getObligationFineTierLabel(id).includes(expectedArticle));
  }

  assert.equal(core.getObligationFineTier('aiLiteracy'), null);
  assert.equal(core.getObligationFineTier('fundamentalRightsImpactAssessment'), null);
  assert.equal(core.getObligationFineTier('notifyNCA'), null);

  assert.equal(
    core.getObligationFineTierLabel('deployerHighRisk', 'en'),
    'Up to €15 million or 3% of total worldwide annual turnover (Art. 99(4))',
  );
  assert.equal(
    core.getObligationFineTierLabel('deployerHighRisk', 'de'),
    'Bis zu 15 Mio. € oder 3 % des weltweiten Jahresumsatzes (Art. 99(4))',
  );
  assert.equal(
    core.getObligationFineTierLabel('gpaiProvider', 'en'),
    'Up to 3% of total worldwide annual turnover (Art. 101(1))',
  );
  assert.match(core.getFineTierLabel('tier3', 'en'), /1%/);
  assert.doesNotMatch(core.getFineTierLabel('tier3', 'en'), /1\.5%/);
  assert.match(core.getFineTierLabel('tier3', 'de'), /1 %/);
  assert.doesNotMatch(core.getFineTierLabel('tier3', 'de'), /1,5 %/);

  // Accessors must agree with the baked getObligationDetails projection.
  for (const id of Object.keys(expectedTier)) {
    const d = core.getObligationDetails(id);
    assert.equal(d.priority, core.getObligationPriority(id), `details.priority(${id})`);
    assert.equal(d.fineTier, core.getObligationFineTier(id), `details.fineTier(${id})`);
    assert.equal(
      d.fineTierLabel,
      core.getObligationFineTierLabel(id, 'en'),
      `details.fineTierLabel(${id})`,
    );
  }

  // Defaults for unknown ids.
  assert.equal(core.getObligationPriority('nope'), 'medium');
  assert.equal(core.getObligationFineTier('nope'), null);
  assert.equal(core.getObligationFineTierLabel('nope'), null);
  assert.equal(core.getFineTierLabel(null), null);
  assert.equal(core.getFineTierLabel('tierX'), null);

  // Comparator sorts critical → high → medium → low; unknown priorities sort last.
  const order = ['low', 'critical', 'medium', 'high', 'bogus'];
  const sorted = [...order].sort(core.compareObligationPriority);
  assert.deepEqual(sorted, ['critical', 'high', 'medium', 'low', 'bogus']);
});

test('enrichDeadline decorator is applied when provided (clock-free default = identity)', () => {
  let called = 0;
  const enrichDeadline = (entry) => {
    called += 1;
    return { ...entry, __enriched: true };
  };
  const out = core.getApplicableObligations(['prohibited'], { enrichDeadline });
  assert.equal(called, 1);
  assert.equal(out[0].__enriched, true);
  // Default (no enricher) leaves the entry untouched
  const plain = core.getApplicableObligations(['prohibited']);
  assert.equal(plain[0].__enriched, undefined);
});
