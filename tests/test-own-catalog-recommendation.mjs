#!/usr/bin/env node
// The recommendation rules describe the shipped threats by their identifier. In an own catalogue the
// identifier can stand for another threat: that one has no recommendation, in the threat list and in
// the reports, and is never filtered away. A shipped threat with a new name keeps its recommendation.
import assert from 'node:assert/strict';
import fs from 'node:fs';

import catalog from '../src/data/threats/catalog.json' with { type: 'json' };
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';
import { prepareCatalogImport } from '../src/core/catalog-upload.js';
import {
  systemProfileCountsText,
  systemProfileDecision,
  systemProfileExportView,
} from '../src/export/system-profile-export.js';
import { store } from '../src/ui-v2/lib/store.js';
import * as M from '../src/ui-v2/modules/risiko/model.js';

const profile = { schemaVersion: 1, arch: ['llmApp'], origin: 'user' };
const both = (text) => ({ de: text, en: text });
const file = JSON.parse(
  fs.readFileSync(new URL('../open-core/catalog/riskfant-catalog.json', import.meta.url), 'utf8'),
);
const inFile = (id) => file.threats.find((threat) => threat.id === id);
for (const [id, text] of [['T-009', 'Power failure'], ['T-051', 'Loss of client data']])
  Object.assign(inFile(id), { name: both(text), summary: both(text), description: both(`${text}.`) });
inFile('T-010').name = both('House name');
inFile('T-011').description = both('Described in our own words.');
const prepared = await prepareCatalogImport(file);
assert.ok(prepared.ok, prepared.detail);
const own = prepared.catalog;

const levels = (threats) => {
  store.set('threatCatalog', threats);
  store.set('project.systemProfile', profile);
  const state = M.profileState();
  return { state, of: (number) => state.recs.get(String(number))?.level ?? null };
};
const shipped = levels(null);
assert.equal(shipped.of(9), 'recommended');
assert.equal(shipped.of(51), 'notRelevant');
assert.equal(shipped.state.counts.none, 0);

const mine = levels(own);
assert.deepEqual([mine.of(9), mine.of(51)], [null, null], 'other threats');
assert.equal(mine.state.counts.none, 2);
for (const number of [10, 11, 12]) {
  assert.equal(mine.of(number), shipped.of(number), `#${number} is still the shipped threat`);
  assert.equal(M.isOtherThreatThanShipped(M.threatByKey(number)), false);
}
for (const number of [9, 51]) {
  assert.equal(M.isOtherThreatThanShipped(M.threatByKey(number)), true);
  for (const show of M.SHOW_FILTERS)
    assert.ok(M.matchesShow(M.threatByKey(number), show, mine.state), `#${number} shown: ${show}`);
}

// Reports: the same figures and the same decision per threat.
for (const [lang, dict, text] of [
  ['de', de, /, 2 ohne Empfehlung$/],
  ['en', en, /, 2 without a recommendation$/],
]) {
  const translate = (key, params = {}) =>
    String(dict[key] || '').replace(/\{(\w+)\}/g, (m, name) => params[name] ?? m);
  const view = systemProfileExportView(profile, own, { lang, translate });
  const { recommended, optional, notRelevant, higherSeverity } = mine.state.counts;
  assert.deepEqual(view.counts, { recommended, optional, notRelevant, higherSeverity });
  assert.match(systemProfileCountsText(view), text);
  assert.equal(systemProfileDecision('T-009', view), null);
  assert.equal(systemProfileDecision('T-010', view).raw, mine.of(10));
  assert.doesNotMatch(
    systemProfileCountsText(systemProfileExportView(profile, catalog, { lang, translate })),
    /ohne|without/,
  );
}
console.log('Own catalogue: recommendation only for the shipped threats.');
