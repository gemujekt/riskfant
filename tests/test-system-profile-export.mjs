// The guided system profile reaches the table exports: profile in words, recommendation counts over
// the active catalogue, and the recommendation per threat in the export language.
import assert from 'node:assert/strict';

import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import catalog from '../src/data/threats/catalog.json' with { type: 'json' };
import {
  systemProfileCountsText,
  systemProfileDecision,
  systemProfileExportView,
} from '../src/export/system-profile-export.js';
import {
  recommendationCounts,
  recommendationFor,
} from '../src/threat-profiles/system-profile-model.js';

let checks = 0;
const ok = (name) => {
  checks += 1;
  console.log(`  ok ${name}`);
};
const profile = {
  schemaVersion: 1,
  arch: ['rag'],
  purpose: ['directInteraction'],
  users: ['employees'],
  roles: ['deployer'],
  phase: ['pilot'],
  origin: 'user',
};
const active = catalog.threats.filter((threat) => threat.status !== 'retired');

assert.equal(systemProfileExportView(null, catalog, { lang: 'de' }), null);
assert.equal(systemProfileExportView({ arch: [] }, catalog, { lang: 'de' }), null);
ok('no view without an answered profile');

for (const [lang, dict] of [
  ['de', de],
  ['en', en],
]) {
  const view = systemProfileExportView(profile, catalog, {
    lang,
    translate: (k, p = {}) => String(dict[k] || '').replace(/\{(\w+)\}/g, (m, n) => p[n] ?? m),
  });
  assert.ok(view.labels.length >= 4, `${lang}: every answered option named`);
  for (const label of view.labels) {
    assert.doesNotMatch(
      label,
      /^[a-z][A-Za-z]+$/,
      `${lang}: readable label, not an option id (${label})`,
    );
  }
  const total = view.counts.recommended + view.counts.optional + view.counts.notRelevant;
  assert.equal(total, active.length, `${lang}: counts cover the 78 active threats`);
  assert.deepEqual(
    view.counts,
    recommendationCounts(
      active.map((threat) => threat.id),
      profile,
    ),
  );
  const text = systemProfileCountsText(view);
  assert.match(text, lang === 'en' ? /recommended, \d+ optional/ : /empfohlen, \d+ optional/);
  const levels = new Set();
  for (const threat of active) {
    const decision = systemProfileDecision(threat.id, view);
    assert.ok(decision, `${lang}: ${threat.id} has a recommendation`);
    levels.add(decision.raw);
    assert.doesNotMatch(`${decision.label} ${decision.reason}`, /undefined|null|·/);
    if (decision.raw === 'recommended')
      assert.ok(decision.reason, `${lang}: reason for ${threat.id}`);
  }
  assert.ok(levels.has('recommended') && levels.has('optional'), `${lang}: levels differ`);
  ok(`${lang}: labels, counts and per-threat recommendation`);
}
assert.equal(systemProfileDecision('', systemProfileExportView(profile, catalog, {})), null);
ok('no recommendation without a threat id');

// Texts that describe the effect of the profile match the recommendation model: the profile only
// recommends, it hides nothing, and the architecture "other" leaves no threat not relevant.
{
  const ids = active.map((threat) => threat.id);
  const other = recommendationCounts(ids, { arch: ['other'] });
  assert.equal(other.notRelevant, 0, 'other: nothing not relevant');
  const otherRecommended = active
    .filter((threat) => recommendationFor(threat.id, { arch: ['other'] }).level === 'recommended')
    .map((threat) => threat.id);
  assert.deepEqual(otherRecommended, ['T-068', 'T-069', 'T-070']);
  assert.equal(
    recommendationCounts(ids, { arch: ['other', 'classicMl'] }).notRelevant,
    0,
    'other with a second architecture: still nothing not relevant',
  );
  for (const dict of [de, en]) {
    const desc = dict['systemProfile.arch.other.desc'];
    assert.match(desc, /keine Bedrohung als nicht relevant|no threat counts as not relevant/);
    assert.doesNotMatch(desc, /Bedrohungsprofil angewendet|threat profile is applied/);
    const missing = dict['measures.link.targetMissing'];
    assert.doesNotMatch(missing, /Bedrohungsauswahl|threat selection/);
    assert.match(missing, /Filter|filter/);
  }
  ok('profile effect texts match the recommendation model');
}

console.log(`\n${checks} system profile export checks passed`);
