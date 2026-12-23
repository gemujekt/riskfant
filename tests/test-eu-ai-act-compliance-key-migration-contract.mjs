/**
 * Stable EU AI Act control identities and the fail-closed normalization of
 * persisted compliance checks and measure-link requirement keys.
 *
 * Plain Node ESM, no test runner. This deliberately pins the persisted
 * identity set: changing a control ID changes what stored checks attest.
 */

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

import {
  migrateEuAiActComplianceChecks,
  migrateEuAiActRequirementLinkKey,
} from '../src/core/eu-ai-act-compliance-migration.js';
import { EU_AI_ACT_CONTROL_ID_MANIFEST } from '../src/data/eu-ai-act/compliance-control-id-manifest.js';
import {
  EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
  applyEuAiActControlIds,
  buildEuAiActRequirementSemanticSignature,
  buildEuAiActStableComplianceKey,
  deriveEuAiActControlId,
  isEuAiActStableComplianceKey,
  readEuAiActControlIdFromKey,
} from '../src/data/eu-ai-act/compliance-controls.js';
import { OBLIGATIONS_CATALOG } from '../src/data/eu-ai-act/obligations.js';
import { EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID } from '../src/data/eu-ai-act/requirement-translations-de.js';
import { normalizeMeasure, normalizeMeasureLink } from '../src/measures/measure-model.js';

const EXPECTED_CONTROL_COUNT = 279;
const EXPECTED_MANIFEST_SHA256 = '6682fe8f27edc27afac3f8e7d23924a354bb9c892a457afd39d76a3e440c1ff3';

let passed = 0;
function ok(name) {
  console.log(`  ok ${name}`);
  passed += 1;
}

function compareStrings(left, right) {
  return left < right ? -1 : left > right ? 1 : 0;
}

function requirementRows(catalog) {
  return Object.values(catalog).flatMap((obligation) => {
    if (Array.isArray(obligation.sections)) {
      return obligation.sections.flatMap((section, sectionIndex) => {
        const sectionArticle = section.article || `section-${sectionIndex}`;
        return (section.requirements || []).map((requirement) => ({
          obligationId: obligation.id,
          sectionArticle,
          article: requirement.article || sectionArticle || obligation.article || '',
          text: requirement.text || '',
          evidenceKey: requirement.evidence?.key || '',
          controlType: requirement.controlType || '',
          controlId: requirement.controlId || '',
        }));
      });
    }
    return (obligation.requirements || []).map((requirement) => ({
      obligationId: obligation.id,
      sectionArticle: '_',
      article: requirement.article || '_' || obligation.article || '',
      text: requirement.text || '',
      evidenceKey: requirement.evidence?.key || '',
      controlType: requirement.controlType || '',
      controlId: requirement.controlId || '',
    }));
  });
}

function semanticSignature(row) {
  return buildEuAiActRequirementSemanticSignature(row);
}

function withoutControlId(requirement) {
  const copy = { ...requirement };
  delete copy.controlId;
  return copy;
}

function reorderedCatalogWithoutControlIds(catalog) {
  return Object.fromEntries(
    Object.entries(catalog)
      .reverse()
      .map(([key, obligation]) => {
        const copy = { ...obligation };
        if (Array.isArray(obligation.sections)) {
          copy.sections = obligation.sections
            .map((section) => ({
              ...section,
              requirements: [...(section.requirements || [])].reverse().map(withoutControlId),
            }))
            .reverse();
        }
        if (Array.isArray(obligation.requirements)) {
          copy.requirements = [...obligation.requirements].reverse().map(withoutControlId);
        }
        return [key, copy];
      }),
  );
}

function sortedEntries(map) {
  return [...map.entries()].sort(([left], [right]) => compareStrings(left, right));
}
console.log('EU AI Act compliance key contract');

// Manifest and catalog must expose exactly one immutable ID per requirement.
const rows = requirementRows(OBLIGATIONS_CATALOG);
const manifestEntries = Object.entries(EU_AI_ACT_CONTROL_ID_MANIFEST).sort(([left], [right]) =>
  compareStrings(left, right),
);
const manifestControlIds = manifestEntries.map(([, controlId]) => controlId);
const catalogControlIds = rows.map((row) => row.controlId);

assert.equal(rows.length, EXPECTED_CONTROL_COUNT, 'catalog requirement count drifted');
assert.equal(manifestEntries.length, EXPECTED_CONTROL_COUNT, 'manifest entry count drifted');
assert.equal(
  new Set(manifestControlIds).size,
  EXPECTED_CONTROL_COUNT,
  'manifest control IDs must be unique',
);
assert.equal(
  new Set(catalogControlIds).size,
  EXPECTED_CONTROL_COUNT,
  'catalog control IDs must be unique',
);
assert.deepEqual(
  [...catalogControlIds].sort(compareStrings),
  [...manifestControlIds].sort(compareStrings),
  'catalog and manifest must expose the same control ID set',
);
assert.equal(Object.isFrozen(EU_AI_ACT_CONTROL_ID_MANIFEST), true, 'manifest must be frozen');

const manifestFingerprint = createHash('sha256')
  .update(manifestEntries.map(([key, value]) => `${key}=${value}`).join('\n'))
  .digest('hex');
assert.equal(
  manifestFingerprint,
  EXPECTED_MANIFEST_SHA256,
  'persisted control IDs changed without an explicit contract update',
);

for (const row of rows) {
  assert.equal(
    deriveEuAiActControlId(row),
    row.controlId,
    `manifest derivation changed for ${row.controlId}`,
  );
  const stableKey = buildEuAiActStableComplianceKey(row.controlId);
  assert.equal(isEuAiActStableComplianceKey(stableKey), true);
  assert.equal(readEuAiActControlIdFromKey(stableKey), row.controlId);
}
ok('279 manifest IDs are complete, unique, round-trippable and fingerprint-pinned');

// A corrected citation or wording of the same duty keeps the identity and with it the stored
// confirmation; a duty with another content gets a new one, so the old confirmation needs review.
const byId = new Map(rows.map((row) => [row.controlId, row]));
for (const [controlId, article] of [
  ['providerHighRisk.control.196e81cc7c002536', 'Art. 12(2)'],
  ['providerHighRisk.control.89eb3834aa3f0b34', 'Art. 14(4)(a)'],
  ['distributorHighRisk.control.6f251db566c0d235', 'Art. 24(5), Art. 24(6)'],
  ['smeProportionality.control.80a64043435cc82f', 'Art. 3(14a), Recommendation 2003/361/EC'],
  ['smeProportionality.control.f4b931714c3df12d', 'Art. 17(2)'],
  ['providerHighRisk.control.84c6642aeb707c42', 'Art. 9(9)'],
]) {
  assert.equal(byId.get(controlId)?.article, article, controlId);
}
const replacedKey = buildEuAiActStableComplianceKey(
  'nationalAuthorityRouting.control.99bd3e170c713623',
);
const replaced = migrateEuAiActComplianceChecks({
  checks: { [replacedKey]: true },
  schemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
});
assert.deepEqual(replaced.checks, {});
assert.equal(replaced.orphans[0]?.key, replacedKey);
assert.equal(replaced.orphans[0]?.value, true);
ok('corrected citations keep confirmations; a changed duty turns them into a review orphan');

// Reordering obligations, sections and controls must not alter derived IDs.
const baselineBySemanticMeaning = new Map(
  rows.map((row) => [semanticSignature(row), row.controlId]),
);
assert.equal(
  baselineBySemanticMeaning.size,
  EXPECTED_CONTROL_COUNT,
  'semantic signatures must be unique before the reorder check',
);
const reordered = applyEuAiActControlIds(reorderedCatalogWithoutControlIds(OBLIGATIONS_CATALOG));
const reorderedBySemanticMeaning = new Map(
  requirementRows(reordered).map((row) => [semanticSignature(row), row.controlId]),
);
assert.deepEqual(
  sortedEntries(reorderedBySemanticMeaning),
  sortedEntries(baselineBySemanticMeaning),
  'control IDs must be independent of catalog display order',
);
ok('control ID derivation remains stable when catalog display order is reversed');

// Current stable keys pass; every other entry becomes a review orphan.
const knownKey = buildEuAiActStableComplianceKey(rows[0].controlId);
const secondKey = buildEuAiActStableComplianceKey(rows[1].controlId);
const unknownKey = buildEuAiActStableComplianceKey('aiLiteracy.control.0000000000000000');
const normalized = migrateEuAiActComplianceChecks({
  checks: {
    [knownKey]: true,
    [secondKey]: false,
    [unknownKey]: true,
    aiLiteracy__0: true,
    [buildEuAiActStableComplianceKey(rows[2].controlId)]: 'yes',
  },
  schemaVersion: EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION,
});
assert.deepEqual(normalized.checks, { [knownKey]: true, [secondKey]: false });
assert.equal(normalized.schemaVersion, EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION);
assert.deepEqual(normalized.orphans.map((orphan) => orphan.reason).sort(), [
  'invalid-non-boolean-compliance-value',
  'non-stable-compliance-key',
  'unknown-stable-control-id',
]);
assert.equal(normalized.migration.mappedCount, 0);
assert.equal(normalized.migration.reviewCount, 3);
ok('current stable keys pass; unknown, non-stable and non-boolean entries become orphans');

// Another key schema fails closed even for current-looking keys.
const otherSchema = 'eu-ai-act-compliance-keys/v999';
const failedClosed = migrateEuAiActComplianceChecks({
  checks: { [knownKey]: true },
  schemaVersion: otherSchema,
});
assert.deepEqual(failedClosed.checks, {});
assert.equal(failedClosed.orphans.length, 1);
assert.equal(failedClosed.orphans[0].reason, 'unsupported-compliance-key-schema-version');
assert.equal(failedClosed.orphans[0].sourceSchemaVersion, otherSchema);
ok('another compliance-key schema fails closed');

const empty = migrateEuAiActComplianceChecks({ checks: {}, schemaVersion: '' });
assert.deepEqual(empty.checks, {});
assert.deepEqual(empty.orphans, []);
assert.equal(empty.schemaVersion, EU_AI_ACT_COMPLIANCE_KEY_SCHEMA_VERSION);
const again = migrateEuAiActComplianceChecks(normalized);
assert.deepEqual(again.checks, normalized.checks);
assert.deepEqual(again.orphans, normalized.orphans);
assert.deepEqual(migrateEuAiActComplianceChecks(again), again);
ok('normalization is a no-op for empty state and idempotent on its own output');

// The German requirement map is keyed by exactly the persisted control ID set.
const translatedControlIds = Object.keys(EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID);
assert.equal(Object.isFrozen(EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID), true);
assert.equal(translatedControlIds.length, EXPECTED_CONTROL_COUNT);
assert.equal(new Set(translatedControlIds).size, EXPECTED_CONTROL_COUNT);
assert.deepEqual(
  [...translatedControlIds].sort(compareStrings),
  [...manifestControlIds].sort(compareStrings),
  'German translations must have exact control-ID parity with the manifest',
);
for (const [controlId, translation] of Object.entries(EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID)) {
  assert.equal(typeof translation, 'string', `${controlId} translation must be text`);
  assert.ok(translation.trim(), `${controlId} translation must not be blank`);
}
ok('German requirement translations have exact 265-control manifest parity');

// Measure links: a current stable key stays current, an unknown stable key
// needs review, any other key is unmanaged; normalization is idempotent.
assert.deepEqual(migrateEuAiActRequirementLinkKey(knownKey), {
  status: 'current',
  requirementKey: knownKey,
  controlId: rows[0].controlId,
});
assert.equal(migrateEuAiActRequirementLinkKey('free-text').status, 'unmanaged');
assert.equal(migrateEuAiActRequirementLinkKey('').status, 'invalid');
const currentLink = normalizeMeasureLink({
  type: 'euAiActObligation',
  obligationId: rows[0].obligationId,
  requirementKey: knownKey,
});
assert.deepEqual(currentLink, {
  type: 'euAiActObligation',
  obligationId: rows[0].obligationId,
  requirementKey: knownKey,
});
const reviewLink = normalizeMeasureLink({
  type: 'euAiActObligation',
  obligationId: 'aiLiteracy',
  requirementKey: unknownKey,
});
assert.deepEqual(reviewLink, {
  type: 'euAiActObligation',
  obligationId: 'aiLiteracy',
  requirementKey: unknownKey,
  linkMigrationStatus: 'review-required',
  linkMigrationReason: 'unknown-stable-control-id',
});
assert.deepEqual(normalizeMeasureLink(reviewLink), reviewLink);
const measure = normalizeMeasure({
  id: 'measure-link-contract',
  title: 'EU AI Act link contract',
  origin: { type: 'euAiAct' },
  links: [currentLink, reviewLink],
});
assert.deepEqual(measure.links, [currentLink, reviewLink]);
assert.deepEqual(normalizeMeasure(measure), measure);
ok('measure-link keys are classified and normalization is idempotent');

console.log(`\n${passed} compliance-key contract groups passed`);
