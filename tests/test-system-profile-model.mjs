#!/usr/bin/env node
/**
 * Guided system profile: rule integrity against the bundled catalogue,
 * recommendation logic, derivation of the system-type fields of step 1 and
 * the one-time migration from them (src/threat-profiles/system-profile-model.js,
 * src/data/threats/system-profile-rules.json).
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  LEVELS,
  ORIGINS,
  PROFILE_AXES,
  SYSTEM_PROFILE_RULES,
  deriveStep1Fields,
  effectiveArch,
  emptySystemProfile,
  hasProfileSelection,
  impliedArch,
  normalizeSystemProfile,
  optionsFor,
  profileHints,
  recommendationCounts,
  recommendationFor,
  referencedThreatIds,
} from '../src/threat-profiles/system-profile-model.js';

const catalog = JSON.parse(
  readFileSync(new URL('../src/data/threats/catalog.json', import.meta.url), 'utf8'),
);
const allIds = new Set(catalog.threats.map((t) => t.id));
const activeIds = catalog.threats.filter((t) => !t.status).map((t) => t.id);
const retiredIds = new Set(catalog.threats.filter((t) => t.status).map((t) => t.id));

let failures = 0;
function test(name, fn) {
  try {
    fn();
    console.log(`  ok  ${name}`);
  } catch (err) {
    failures += 1;
    console.error(`  FAIL ${name}\n       ${err.message}`);
  }
}

const profile = (patch = {}) => ({ ...emptySystemProfile(), ...patch });

console.log('system profile model');

test('rules carry provenance and the five axes', () => {
  assert.equal(SYSTEM_PROFILE_RULES.id, 'riskfant.system-profile-rules');
  assert.equal(SYSTEM_PROFILE_RULES.schemaVersion, 1);
  assert.match(SYSTEM_PROFILE_RULES.version, /^\d{4}\.\d{2}\.\d{2}\.\d+$/);
  assert.equal(typeof SYSTEM_PROFILE_RULES.catalogVersion, 'string');
  assert.deepEqual(Object.keys(SYSTEM_PROFILE_RULES.axes), PROFILE_AXES);
  for (const axis of PROFILE_AXES) assert.ok(optionsFor(axis).length > 0, axis);
});

test('no rule points at an unknown or retired threat', () => {
  for (const id of referencedThreatIds()) {
    assert.ok(allIds.has(id), `${id} is not in the release catalogue`);
    assert.ok(!retiredIds.has(id), `${id} is retired`);
  }
});

test('option IDs are unique per axis and implications resolve', () => {
  for (const axis of PROFILE_AXES) {
    const ids = optionsFor(axis).map((o) => o.id);
    assert.equal(new Set(ids).size, ids.length, axis);
  }
  const archIds = new Set(optionsFor('arch').map((o) => o.id));
  for (const opt of optionsFor('arch')) {
    for (const id of opt.implies || []) assert.ok(archIds.has(id), `${opt.id} implies ${id}`);
    const overlap = (opt.recommended || []).filter((id) => (opt.notRelevant || []).includes(id));
    assert.deepEqual(overlap, [], `${opt.id}: recommended and not relevant at once`);
  }
});

test('every active threat can be recommended, or is listed as optional only', () => {
  const unreachable = activeIds.filter((id) =>
    PROFILE_AXES.every((axis) =>
      optionsFor(axis).every(
        (opt) => recommendationFor(id, profile({ [axis]: [opt.id] })).level !== LEVELS.RECOMMENDED,
      ),
    ),
  );
  // A new catalogue threat without a rule must be listed explicitly; a listed
  // threat that gets a rule must leave the list.
  assert.deepEqual(unreachable.sort(), [...SYSTEM_PROFILE_RULES.optionalOnly].sort());
  for (const id of SYSTEM_PROFILE_RULES.optionalOnly) {
    assert.ok(allIds.has(id) && !retiredIds.has(id), `${id} must be an active threat`);
  }
});

test('every active threat gets a level once a profile exists', () => {
  const p = profile({ purpose: ['processAutomation'] });
  for (const id of activeIds) assert.ok(recommendationFor(id, p).level, id);
});

test('no profile: no recommendation; custom threats never get one', () => {
  assert.equal(hasProfileSelection(emptySystemProfile()), false);
  assert.equal(recommendationFor('T-001', emptySystemProfile()).level, null);
  assert.equal(recommendationFor('T-001', profile({ phase: ['pilot'] })).level, null);
  assert.equal(recommendationFor('C-101', profile({ arch: ['llmApp'] })).level, null);
});

test('architecture levels: strongest wins, purpose raises', () => {
  const ml = optionsFor('arch').find((o) => o.id === 'classicMl');
  const nr = ml.notRelevant[0];
  assert.equal(recommendationFor(nr, profile({ arch: ['classicMl'] })).level, LEVELS.NOT_RELEVANT);
  const llm = optionsFor('arch').find((o) => o.id === 'llmApp');
  const expected = llm.recommended.includes(nr)
    ? LEVELS.RECOMMENDED
    : llm.notRelevant.includes(nr)
      ? LEVELS.NOT_RELEVANT
      : LEVELS.OPTIONAL;
  assert.equal(recommendationFor(nr, profile({ arch: ['classicMl', 'llmApp'] })).level, expected);
  const purpose = optionsFor('purpose')[0];
  const target = purpose.recommended[0];
  const rec = recommendationFor(target, profile({ arch: ['classicMl'], purpose: [purpose.id] }));
  assert.equal(rec.level, LEVELS.RECOMMENDED);
  assert.ok(rec.reasons.some((r) => r.axis === 'purpose' && r.option === purpose.id));
});

test('implied architectures count for the recommendation', () => {
  assert.deepEqual(effectiveArch(profile({ arch: ['codingAgent'] })), ['toolAgent', 'codingAgent']);
  assert.deepEqual(impliedArch(profile({ arch: ['codingAgent'] })), ['toolAgent']);
  const tool = optionsFor('arch').find((o) => o.id === 'toolAgent');
  const coding = optionsFor('arch').find((o) => o.id === 'codingAgent');
  const onlyTool = tool.recommended.find((id) => !coding.recommended.includes(id));
  if (onlyTool) {
    assert.equal(
      recommendationFor(onlyTool, profile({ arch: ['codingAgent'] })).level,
      LEVELS.RECOMMENDED,
    );
  }
});

test('user groups mark higher severity', () => {
  const minors = optionsFor('users').find((o) => o.id === 'minors');
  assert.ok(minors.higherSeverity.length > 0);
  const rec = recommendationFor(minors.higherSeverity[0], profile({ users: ['minors'] }));
  assert.equal(rec.higherSeverity, true);
  const counts = recommendationCounts(activeIds, profile({ users: ['minors'] }));
  assert.equal(counts.recommended + counts.optional + counts.notRelevant, activeIds.length);
  assert.equal(counts.higherSeverity, minors.higherSeverity.length);
});

test('normalisation drops unknown values and keeps rule order', () => {
  const p = normalizeSystemProfile({ arch: ['rag', 'bogus', 'classicMl', 'rag'], origin: 'x' });
  assert.deepEqual(p.arch, ['classicMl', 'rag']);
  assert.equal(p.origin, ORIGINS.USER);
  assert.equal(normalizeSystemProfile(null), null);
  assert.equal(normalizeSystemProfile([]), null);
});

test('step-1 fields are derived from the profile', () => {
  assert.deepEqual(
    deriveStep1Fields(profile({ arch: ['rag'], users: ['employees'], phase: ['pilot'] })),
    {
      systemTypeKeys: ['rag-internal'],
      systemTypes: ['RAG Chatbot (Internal)'],
      userGroup: 'internal',
      deploymentPhase: 'pilot',
    },
  );
  const both = deriveStep1Fields(
    profile({
      arch: ['rag', 'codingAgent', 'genMedia'],
      users: ['employees', 'anonymousPublic'],
      phase: ['planning', 'production'],
    }),
  );
  assert.deepEqual(both.systemTypeKeys, ['rag-internal', 'rag-public', 'agentic', 'gen-image']);
  assert.equal(both.userGroup, 'both');
  assert.equal(both.deploymentPhase, 'production');
  assert.equal(deriveStep1Fields(profile({ users: ['machineClients'] })).userGroup, 'systems');
  assert.equal(
    deriveStep1Fields(profile({ arch: ['rag'], users: ['minors'] })).systemTypeKeys[0],
    'rag-public',
  );
  assert.deepEqual(deriveStep1Fields(emptySystemProfile()), {
    systemTypeKeys: [],
    systemTypes: [],
    userGroup: '',
    deploymentPhase: '',
  });
});

test('hints name gaps and offer fixes', () => {
  const ids = (p, ctx) => profileHints(profile(p), ctx).map((h) => h.id);
  assert.ok(ids({ arch: ['codingAgent'] }).includes('implied'));
  assert.ok(ids({ arch: ['other'] }).includes('otherOnly'));
  assert.ok(ids({ arch: ['llmApp'] }).includes('phaseMissing'));
  assert.ok(!ids({ arch: ['llmApp'], phase: ['pilot'] }).includes('phaseMissing'));
  const fix = profileHints(profile({ purpose: ['decisionSupport'] })).find(
    (h) => h.id === 'decisionSubjects',
  ).fix;
  assert.deepEqual(fix, { axis: 'users', value: 'affectedDecisionSubjects' });
  assert.ok(ids({}, { euAiActRole: 'deployer' }).includes('roleFromStep5'));
  assert.ok(ids({ roles: ['provider'] }, { euAiActRole: 'deployer' }).includes('roleMismatch'));
  assert.ok(!ids({}, { euAiActRole: 'unknown-role' }).includes('roleFromStep5'));
});

// Rules for nine threats (T-063, T-065, T-071, T-072, T-074, T-075,
// T-076, T-077, T-078): 33 cases. Profile axes that are not named
// are empty.
const NINE_THREAT_CASES = [
  ['T-063', { arch: ['modelTraining'], roles: ['gpaiProvider'] }, 'recommended'],
  ['T-063', { arch: ['llmApp'], roles: ['deployer'] }, 'optional'],
  ['T-063', { arch: ['classicMl'] }, 'notRelevant'],
  ['T-063', { arch: ['genMedia', 'edgeProduct'], users: ['anonymousPublic'] }, 'notRelevant'],
  ['T-065', { arch: ['classicMl'], purpose: ['decisionSupport'] }, 'recommended'],
  ['T-065', { arch: ['rag'], users: ['employees'] }, 'optional'],
  ['T-065', { arch: ['genMedia'] }, 'optional'],
  ['T-065', { arch: ['genMedia'], users: ['dataSubjectsTraining'] }, 'recommended'],
  ['T-065', { users: ['affectedWorkers'] }, 'recommended'],
  ['T-071', { arch: ['codingAgent'] }, 'recommended'],
  ['T-071', { arch: ['llmApp'], roles: ['deployer'] }, 'optional'],
  ['T-071', { arch: ['llmApp'], roles: ['provider'] }, 'recommended'],
  ['T-071', { arch: ['classicMl'], users: ['dataSubjectsTraining'] }, 'recommended'],
  ['T-072', { arch: ['embeddedCopilot'] }, 'recommended'],
  ['T-072', { arch: ['rag'], roles: ['importer'] }, 'optional'],
  ['T-072', { arch: ['toolAgent'], roles: ['deployer'] }, 'recommended'],
  ['T-074', { arch: ['rag'], users: ['customersPublic'] }, 'recommended'],
  ['T-074', { arch: ['rag'], users: ['employees'], roles: ['deployer'] }, 'optional'],
  ['T-074', { arch: ['modelTraining'], roles: ['gpaiProvider'] }, 'recommended'],
  ['T-075', { arch: ['perception'], purpose: ['biometricId'] }, 'recommended'],
  ['T-075', { arch: ['llmApp'], roles: ['deployer'] }, 'optional'],
  ['T-075', { arch: ['classicMl'], roles: ['distributor'] }, 'recommended'],
  ['T-076', { arch: ['llmApp'], roles: ['deployer'] }, 'recommended'],
  ['T-076', { arch: ['codingAgent'], users: ['developers'] }, 'optional'],
  ['T-076', { arch: ['edgeProduct'], purpose: ['safetyFunction'] }, 'recommended'],
  ['T-077', { arch: ['rag'] }, 'recommended'],
  ['T-077', { arch: ['classicMl'] }, 'optional'],
  ['T-077', { arch: ['classicMl'], purpose: ['safetyFunction'] }, 'recommended'],
  ['T-077', { arch: ['embeddedCopilot'], roles: ['deployer'] }, 'optional'],
  ['T-078', { arch: ['toolAgent'], purpose: ['processAutomation'] }, 'recommended'],
  ['T-078', { arch: ['genMedia'], roles: ['deployer'] }, 'optional'],
  ['T-078', { arch: ['llmApp'], phase: ['planning', 'production'] }, 'optional'],
  ['T-078', { roles: ['provider'] }, 'recommended'],
];

// Further cases: T-065 for generative media and depicted persons, and no
// role raise of T-054 and T-055 regardless of the architecture.
const REVISION_CASES = [
  ['T-065', { arch: ['genMedia'], users: ['depictedPersons'] }, 'recommended'],
  ['T-062', { arch: ['genMedia'] }, 'optional'],
  ['T-066', { arch: ['classicMl'] }, 'optional'],
  ['T-054', { arch: ['toolAgent'] }, 'optional'],
  ['T-054', { arch: ['multiAgent'] }, 'optional'],
  ['T-054', { arch: ['codingAgent'] }, 'optional'],
  ['T-054', { arch: ['computerUseAgent'] }, 'optional'],
  ['T-054', { arch: ['embeddedCopilot'] }, 'optional'],
  ['T-064', { arch: ['toolAgent'] }, 'optional'],
  ['T-064', { arch: ['multiAgent'] }, 'optional'],
  ['T-064', { arch: ['codingAgent'] }, 'optional'],
  ['T-042', { arch: ['llmApp'] }, 'optional'],
  ['T-054', { arch: ['classicMl'], roles: ['provider'] }, 'notRelevant'],
  ['T-055', { arch: ['classicMl'], roles: ['provider'] }, 'notRelevant'],
  ['T-055', { arch: ['perception'], roles: ['deployer'] }, 'notRelevant'],
  ['T-055', { arch: ['llmApp'], roles: ['provider'] }, 'optional'],
  [
    'T-055',
    { arch: ['llmApp'], purpose: ['contentGeneration'], roles: ['provider'] },
    'recommended',
  ],
  ['T-055', { arch: ['genMedia'], roles: ['deployer'] }, 'recommended'],
  ['T-054', { arch: ['llmApp'], users: ['minors'] }, 'recommended'],
  ['T-054', { arch: ['modelTraining'], roles: ['gpaiProvider'] }, 'recommended'],
];

// T-079 is recommended for the eight architectures with language models and
// for providers and deployers, otherwise optional.
const T079_CASES = [
  ['T-079', { arch: ['llmApp'] }, 'recommended'],
  ['T-079', { arch: ['modelTraining'] }, 'recommended'],
  ['T-079', { arch: ['classicMl'] }, 'optional'],
  ['T-079', { arch: ['genMedia'] }, 'optional'],
  ['T-079', { arch: ['edgeProduct'], roles: ['provider'] }, 'recommended'],
  ['T-079', { arch: ['classicMl'], roles: ['importer'] }, 'optional'],
];

test('rules 2026.12.23.1: a knowledge assistant includes the LLM application', () => {
  assert.equal(SYSTEM_PROFILE_RULES.version, '2026.12.23.1');
  assert.deepEqual(effectiveArch(profile({ arch: ['rag'] })), ['llmApp', 'rag']);
  const recommended = (patch) =>
    activeIds.filter((id) => recommendationFor(id, profile(patch)).level === LEVELS.RECOMMENDED);
  const rag = optionsFor('arch').find((o) => o.id === 'rag').recommended;
  for (const other of optionsFor('arch').map((o) => o.id)) {
    const both = recommended({ arch: ['rag', other] });
    for (const id of [...rag, ...recommended({ arch: ['llmApp'] }), ...recommended({ arch: [other] })])
      assert.ok(both.includes(id), `rag with ${other}: ${id}`);
  }
});

test('rules 2026.12.23.1: direct interaction recommends the disclosure threat T-055', () => {
  for (const arch of optionsFor('arch').map((o) => o.id))
    assert.equal(
      recommendationFor('T-055', profile({ arch: [arch], purpose: ['directInteraction'] })).level,
      LEVELS.RECOMMENDED,
      arch,
    );
});

test('rules 2026.11.14.1: T-079 follows the cases of its supplement', () => {
  for (const [threatId, patch, expected] of T079_CASES) {
    assert.equal(
      recommendationFor(threatId, profile(patch)).level,
      expected,
      `${threatId} ${JSON.stringify(patch)}`,
    );
  }
});

test('rules 2026.11.08.2: corrections of the counter review', () => {
  // These cases hold for the current rules.
  for (const [threatId, patch, expected] of REVISION_CASES) {
    assert.equal(
      recommendationFor(threatId, profile(patch)).level,
      expected,
      `${threatId} ${JSON.stringify(patch)}`,
    );
  }
  for (const role of ['provider', 'deployer']) {
    const opt = optionsFor('roles').find((o) => o.id === role);
    assert.ok(!opt.recommended.includes('T-054') && !opt.recommended.includes('T-055'), role);
  }
});

test('rules 2026.11.08.1: the nine former optional-only threats follow the draft cases', () => {
  assert.equal(NINE_THREAT_CASES.length, 33);
  for (const [threatId, patch, expected] of NINE_THREAT_CASES) {
    assert.equal(
      recommendationFor(threatId, profile(patch)).level,
      expected,
      `${threatId} ${JSON.stringify(patch)}`,
    );
  }
  assert.deepEqual(SYSTEM_PROFILE_RULES.optionalOnly, []);
});

test('several deployment phases: the latest counts and the phase never changes a level', () => {
  const base = { arch: ['llmApp'], roles: ['provider'] };
  assert.equal(
    deriveStep1Fields(profile({ ...base, phase: ['production', 'planning', 'pilot'] }))
      .deploymentPhase,
    'production',
  );
  assert.equal(
    deriveStep1Fields(profile({ ...base, phase: ['development', 'planning'] })).deploymentPhase,
    'development',
  );
  for (const id of activeIds) {
    const without = recommendationFor(id, profile(base)).level;
    for (const phase of [['planning'], ['production'], ['planning', 'pilot', 'production']]) {
      assert.equal(recommendationFor(id, profile({ ...base, phase })).level, without, id);
    }
  }
});

if (failures) {
  console.error(`\n${failures} system profile model test(s) failed`);
  process.exit(1);
}
console.log('\nsystem profile model: all tests passed');
