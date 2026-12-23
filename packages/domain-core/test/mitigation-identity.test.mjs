/**
 * Planned-mitigation identity resolver .
 *
 * Pins the resolution order (control ID of the own threat, current label,
 * former label, none), the single text normalisation (NFC, whitespace, case),
 * the ambiguity rule (no resolution) and the numeric ID order used for
 * C-proposal mitigation IDs. Pure Node (node:test) against the built dist.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

const core = await import('../dist/threats/mitigation-identity.js');
const barrel = await import('../dist/threats/index.js');

const threat = {
  id: 'T-008',
  recommendedMitigations: [
    { id: 'T-008.mit.1', labelKey: 'threat.T-008.mit.1' },
    { id: 'T-008.mit.2', labelKey: 'threat.T-008.mit.2' },
    { id: 'T-008.mit.3', labelKey: 'threat.T-008.mit.3' },
  ],
};
const labels = {
  'T-008.mit.1': ['Adversarial Training', 'Adversarial training'],
  'T-008.mit.2': ['Eingabevalidierung', 'Input validation'],
  'T-008.mit.3': ['Zertifizierte Robustheit', 'Certified robustness'],
};
const former = { 'T-008.mit.3': ['Defensive Distillation', 'Defensive distillation'] };
const options = {
  labelCandidates: (mitigation) => labels[mitigation.id] || [],
  formerLabelCandidates: (mitigation) => former[mitigation.id] || [],
};

test('the barrel exports the resolver', () => {
  for (const name of [
    'normalizeMitigationMatchText',
    'resolvePlannedRecommendationIdentity',
    'resolvePlannedRecommendationControlId',
    'sortMitigationIdsByNumber',
    'mitigationIdNumber',
  ]) {
    assert.equal(typeof barrel[name], 'function', name);
  }
});

test('a control ID of the own threat wins over any text', () => {
  const result = core.resolvePlannedRecommendationIdentity(
    threat,
    { source: 'recommended', text: 'Input validation', controlId: 'T-008.mit.3' },
    options,
  );
  assert.deepEqual(
    { ...result },
    { controlId: 'T-008.mit.3', via: 'control-id', ambiguous: false },
  );
});

test('historic control-ID spellings are honoured', () => {
  for (const field of ['controlID', 'control_id', 'controlRef']) {
    assert.equal(
      core.resolvePlannedRecommendationControlId(threat, { [field]: ' T-008.mit.2 ' }, options),
      'T-008.mit.2',
    );
  }
});

test('a control ID of another threat falls back to the text', () => {
  const result = core.resolvePlannedRecommendationIdentity(
    threat,
    { text: 'Adversarial training', controlId: 'T-004.mit.1' },
    options,
  );
  assert.equal(result.controlId, 'T-008.mit.1');
  assert.equal(result.via, 'current-label');
});

test('current labels resolve in every supplied language with one normalisation', () => {
  assert.equal(
    core.resolvePlannedRecommendationControlId(threat, { text: 'Eingabevalidierung' }, options),
    'T-008.mit.2',
  );
  assert.equal(
    core.resolvePlannedRecommendationControlId(threat, { text: '  input   VALIDATION ' }, options),
    'T-008.mit.2',
  );
  // NFD input (decomposed umlaut) matches the NFC label.
  const nfcThreat = { recommendedMitigations: [{ id: 'X.mit.1' }] };
  const nfcOptions = { labelCandidates: () => ['Prüfung'] };
  assert.equal(
    core.resolvePlannedRecommendationControlId(nfcThreat, { text: 'Prüfung' }, nfcOptions),
    'X.mit.1',
  );
});

test('former labels resolve only after current labels', () => {
  const result = core.resolvePlannedRecommendationIdentity(
    threat,
    { text: 'Defensive Distillation' },
    options,
  );
  assert.deepEqual(
    { ...result },
    { controlId: 'T-008.mit.3', via: 'former-label', ambiguous: false },
  );
  // A former label that equals the current label of a sibling never steals it.
  const stealing = {
    ...options,
    formerLabelCandidates: (mitigation) =>
      mitigation.id === 'T-008.mit.3' ? ['Input validation'] : [],
  };
  assert.equal(
    core.resolvePlannedRecommendationControlId(threat, { text: 'Input validation' }, stealing),
    'T-008.mit.2',
  );
  // Without a former-label source the old text does not resolve.
  assert.equal(
    core.resolvePlannedRecommendationControlId(
      threat,
      { text: 'Defensive Distillation' },
      { labelCandidates: options.labelCandidates },
    ),
    '',
  );
});

test('ambiguous texts never resolve', () => {
  const twin = {
    labelCandidates: (mitigation) =>
      mitigation.id === 'T-008.mit.3' ? ['Adversarial training'] : labels[mitigation.id] || [],
  };
  const result = core.resolvePlannedRecommendationIdentity(
    threat,
    { text: 'adversarial training' },
    twin,
  );
  assert.deepEqual({ ...result }, { controlId: '', via: 'none', ambiguous: true });
  const formerTwin = {
    labelCandidates: options.labelCandidates,
    formerLabelCandidates: () => ['Old shared label'],
  };
  assert.equal(
    core.resolvePlannedRecommendationIdentity(threat, { text: 'Old shared label' }, formerTwin)
      .ambiguous,
    true,
  );
});

test('unknown texts, empty items and threats without IDs do not resolve', () => {
  assert.equal(
    core.resolvePlannedRecommendationControlId(threat, { text: 'Something else' }, options),
    '',
  );
  assert.equal(core.resolvePlannedRecommendationControlId(threat, { text: '   ' }, options), '');
  assert.equal(core.resolvePlannedRecommendationControlId(threat, null, options), '');
  assert.equal(
    core.resolvePlannedRecommendationControlId(null, { text: 'Input validation' }, options),
    '',
  );
  assert.equal(
    core.resolvePlannedRecommendationControlId(
      { mit: ['Input validation'] },
      { text: 'Input validation' },
    ),
    '',
  );
});

test('default label candidates are the literal label, title and text', () => {
  const literal = { recommendedMitigations: [{ id: 'C.mit.1', title: 'Literal title' }] };
  assert.equal(
    core.resolvePlannedRecommendationControlId(literal, { label: 'literal TITLE' }),
    'C.mit.1',
  );
});

test('a throwing label source is treated as no labels', () => {
  const throwing = {
    labelCandidates: () => {
      throw new Error('boom');
    },
  };
  assert.equal(
    core.resolvePlannedRecommendationControlId(threat, { text: 'Input validation' }, throwing),
    '',
  );
});

test('the resolver never mutates the planned item', () => {
  const item = Object.freeze({ source: 'recommended', text: 'Defensive Distillation' });
  core.resolvePlannedRecommendationIdentity(threat, item, options);
  assert.deepEqual(item, { source: 'recommended', text: 'Defensive Distillation' });
});

test('mitigation IDs sort by their numeric suffix', () => {
  assert.equal(core.mitigationIdNumber('T-004.mit.12'), 12);
  assert.equal(core.mitigationIdNumber('custom-control'), null);
  assert.deepEqual(
    core.sortMitigationIdsByNumber(['T-001.mit.10', 'T-001.mit.2', 'x', 'T-001.mit.1']),
    ['T-001.mit.1', 'T-001.mit.2', 'T-001.mit.10', 'x'],
  );
});
