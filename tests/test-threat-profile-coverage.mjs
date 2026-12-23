#!/usr/bin/env node

/**
 * Threat-profile scope-gate coverage gate.
 *
 * Problem this guards against: `src/data/threats/profiles.js` decides, per system
 * profile, which of the 52 catalogue threats are `include`/`optional`; any
 * catalogue id NOT listed in either array silently defaults to HIDDEN
 * (`resolveThreatProfile`'s `useBaseCatalogRules` fallback) whenever a profile
 * is selected. Scope gates (`SCOPE_GATE_RULES`) can conditionally restore such
 * a threat when a concrete system-context signal makes it plausible; a profile
 * without such gates could otherwise permanently hide a structurally relevant
 * threat for an atypical system configuration with no way back short of a
 * manual override.
 *
 * This test builds a full 6-profile x 52-threat coverage inventory from the
 * operative rules, scope gates and explicit structural HIDDEN table and asserts every cell
 * falls into exactly one of four accounted-for buckets:
 *   - include      -> profile.rules[id] === 'include'
 *   - optional     -> profile.rules[id] === 'optional'
 *   - scope-gated  -> a SCOPE_GATE_RULES entry targets this (profile, id)
 *   - explicit hidden -> the no-scope HIDDEN cell is listed in
 *                       PROFILE_HIDDEN_BASELINE_IDS. This is structural
 *                       coverage only, not a domain-review approval.
 *
 * Any catalogue id that lands in none of the four buckets fails the test.
 * This is the non-regression mechanism: a future threat added to
 * catalog.json without an accompanying profile decision turns this gate red
 * instead of silently defaulting to an unreviewed HIDDEN.
 */

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

import {
  DECISIONS,
  PROFILE_HIDDEN_BASELINE_IDS,
  PROFILE_HIDDEN_BASELINE_VERSION,
  SCOPE_GATE_RULES,
  THREAT_PROFILES,
  resolveThreatProfile,
} from '../src/data/threats/profiles.js';

const KNOWN_SCOPE_FLAGS = new Set([
  'vector',
  'rag',
  'assistantStorage',
  'tenant',
  'graph',
  'userWritableRetrieval',
  'publicAgent',
]);

// These strings are not merely deprecated spellings: each one binds an
// official identifier to a nonexistent or materially wrong meaning. Profile
// reasons are rendered into the UI and exports, so none of these claims may
// enter through that secondary presentation layer while the canonical mapping
// catalogue states the correct meaning.
const STALE_REFERENCE_CLAIMS = Object.freeze([
  { label: 'nonexistent NIST AI RMF MAP 2.6', pattern: /\bMAP\s*2\.6\b/i },
  { label: 'MAP 3.4 as AI Supply Chain', pattern: /\bMAP\s*3\.4\b.{0,80}\bAI\s+Supply\s+Chain\b/i },
  {
    label: 'GOVERN 1.7 as Third-Party Risk',
    pattern: /\bGOVERN\s*1\.7\b.{0,80}\bThird[- ]Party(?:\s+Risk)?\b/i,
  },
  {
    label: 'GOVERN 6.2 as IP Protection or Data Governance',
    pattern: /\bGOVERN\s*6\.2\b.{0,80}\b(?:IP\s+Protection|Data\s+Governance)\b/i,
  },
  {
    label: 'MANAGE 2.2 as Authorization Boundaries',
    pattern: /\bMANAGE\s*2\.2\b.{0,80}\bAuthorization\s+Boundaries\b/i,
  },
  {
    label: 'MEASURE 2.5 as Data Quality or Application Security',
    pattern: /\bMEASURE\s*2\.5\b.{0,80}\b(?:Data\s+Quality|Application\s+Security)\b/i,
  },
  {
    label: 'fabricated BSI CON.11 Secure AI Systems',
    pattern: /\bCON\.11\b.{0,80}\bSecure\s+AI\s+Systems\b/i,
  },
  {
    label: 'unverified BSI Guide for Secure AI Usage',
    pattern: /\bBSI\s+Guide\s+for\s+Secure\s+AI\s+Usage\b/i,
  },
  {
    label: 'TR-03183 relabelled as Cyber Resilience',
    pattern: /\bTR-03183\b.{0,80}\bCyber\s+Resilience\b/i,
  },
]);

function nonEmpty(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

console.log('Threat profile scope-gate coverage');

const catalog = JSON.parse(readFileSync('src/data/threats/catalog.json', 'utf8'));
// Schema 3.1: retired (merged) threats are not part of any profile; coverage
// is checked for the active threats, and the retired ones must not appear in
// any rule, scope gate or hidden-baseline list.
const retiredIds = catalog.threats
  .filter((threat) => threat.status === 'retired')
  .map((threat) => threat.id);
const catalogIds = catalog.threats
  .filter((threat) => threat.status !== 'retired')
  .map((threat) => threat.id);
for (const [profileId, profile] of Object.entries(THREAT_PROFILES)) {
  for (const retiredId of retiredIds) {
    assert(
      !(retiredId in (profile.rules || {})),
      `${profileId} must not rule retired ${retiredId}`,
    );
    assert(
      !(PROFILE_HIDDEN_BASELINE_IDS[profileId] || []).includes(retiredId),
      `${profileId} hidden baseline must not list retired ${retiredId}`,
    );
  }
}
assert(
  SCOPE_GATE_RULES.every((rule) => !retiredIds.includes(rule.threatId)),
  'scope gates must not name a retired threat',
);
console.log(`  ok ${retiredIds.length} retired threats are in no profile, gate or hidden list`);
assert(catalogIds.length > 0, 'catalog.json must expose at least one threat id');
assert(new Set(catalogIds).size === catalogIds.length, 'catalog threat ids must be unique');
console.log(`  ok loaded ${catalogIds.length} canonical catalog threat ids`);

// --- Structural validity of SCOPE_GATE_RULES itself -------------------------
for (const rule of SCOPE_GATE_RULES) {
  assert(
    THREAT_PROFILES[rule.profileId],
    `scope gate references unknown profile "${rule.profileId}"`,
  );
  assert(
    catalogIds.includes(rule.threatId),
    `scope gate references unknown threat id "${rule.threatId}"`,
  );
  assert(
    Array.isArray(rule.flags) && rule.flags.length > 0,
    `scope gate ${rule.profileId}:${rule.threatId} must list at least one flag`,
  );
  for (const flag of rule.flags) {
    assert(
      KNOWN_SCOPE_FLAGS.has(flag),
      `scope gate ${rule.profileId}:${rule.threatId} references unknown scope flag "${flag}"`,
    );
  }
  assert(
    nonEmpty(rule.reason),
    `scope gate ${rule.profileId}:${rule.threatId} must carry a reason`,
  );
}
console.log(`  ok ${SCOPE_GATE_RULES.length} scope-gate rules are structurally valid`);

// Every profile.rules entry must reference a real catalog id (catches typos /
// stale ids left over from catalog edits).
for (const [profileId, profile] of Object.entries(THREAT_PROFILES)) {
  for (const id of Object.keys(profile.rules || {})) {
    assert(catalogIds.includes(id), `${profileId}.rules references unknown threat id "${id}"`);
  }
}
console.log('  ok every profile.rules entry references a real catalog id');

// HIDDEN cells are kept outside the approval store: removing an invalid review
// may not turn the same runtime decision into an untracked default. The table
// must be exhaustive and byte-for-byte match the resolver's no-scope result.
assert.equal(PROFILE_HIDDEN_BASELINE_VERSION, '2026.07-structural-hidden.1');
assert.deepEqual(
  Object.keys(PROFILE_HIDDEN_BASELINE_IDS).sort(),
  Object.keys(THREAT_PROFILES).sort(),
  'structural HIDDEN inventory must contain every profile exactly once',
);
for (const [profileId, hiddenIds] of Object.entries(PROFILE_HIDDEN_BASELINE_IDS)) {
  assert(Array.isArray(hiddenIds), `${profileId} structural HIDDEN inventory must be an array`);
  assert.equal(
    new Set(hiddenIds).size,
    hiddenIds.length,
    `${profileId} structural HIDDEN inventory must not contain duplicates`,
  );
  for (const id of hiddenIds) {
    assert(
      catalogIds.includes(id),
      `${profileId} structural HIDDEN inventory references unknown ${id}`,
    );
    assert.equal(
      THREAT_PROFILES[profileId].rules?.[id],
      undefined,
      `${profileId}:${id} cannot be both an include/optional rule and a HIDDEN baseline`,
    );
  }
  const resolved = resolveThreatProfile(catalog, [], { profileIds: [profileId], locale: 'en' });
  assert.deepEqual(
    resolved.hiddenThreatIds,
    [...hiddenIds],
    `${profileId} structural HIDDEN inventory must exactly mirror no-scope runtime behaviour`,
  );
}
console.log(
  '  ok structural HIDDEN inventory exactly mirrors runtime without claiming review approval',
);

// Scan the actual flat and structured UI reasons, not just source JSON. This
// covers every one of the 6 x 52 operative profile decisions in both supported
// languages while allowing valid bare identifiers such as MEASURE 2.5. The
// gate rejects only the known false identifier/meaning combinations above.
let scannedRuntimeReasonVariants = 0;
for (const locale of ['de', 'en']) {
  for (const profileId of Object.keys(THREAT_PROFILES)) {
    const resolved = resolveThreatProfile(catalog, [], { profileIds: [profileId], locale });
    assert.equal(
      resolved.items.length,
      catalogIds.length,
      `${profileId}/${locale} must render one reason for every catalog threat`,
    );
    for (const item of resolved.items) {
      const renderedReason = JSON.stringify({
        reason: item.reason,
        reasonParts: item.reasonParts,
      });
      for (const claim of STALE_REFERENCE_CLAIMS) {
        assert.doesNotMatch(
          renderedReason,
          claim.pattern,
          `${profileId}:${item.id}/${locale} repeats stale reference claim: ${claim.label}`,
        );
      }
      scannedRuntimeReasonVariants += 1;
    }
  }
}
assert.equal(
  scannedRuntimeReasonVariants,
  Object.keys(THREAT_PROFILES).length * catalogIds.length * 2,
  'runtime reason scan must cover all profile/threat cells in both languages',
);
console.log(
  `  ok ${scannedRuntimeReasonVariants} bilingual runtime reason variants contain no stale reference claims`,
);

// --- Full coverage inventory, computed per profile --------------------------
const summary = {};
const uncovered = [];

for (const profileId of Object.keys(THREAT_PROFILES)) {
  const profile = THREAT_PROFILES[profileId];
  const scopeGatedIds = new Set(
    SCOPE_GATE_RULES.filter((rule) => rule.profileId === profileId).map((rule) => rule.threatId),
  );

  const hiddenBaselineIds = new Set(PROFILE_HIDDEN_BASELINE_IDS[profileId] || []);
  const buckets = { include: [], optional: [], scopeGated: [], explicitHidden: [] };

  for (const id of catalogIds) {
    // Priority mirrors resolveThreatProfile itself: an explicit base-profile
    // rule (include/optional) always wins over a scope gate (a gate can only
    // ever raise an otherwise-HIDDEN threat to OPTIONAL - it never lowers an
    // already-visible one, see mergeDecision's weight comparison). A handful
    // of gates (agentic-ai:T-023/027/028) are redundant no-ops against an
    // already-OPTIONAL base rule; that is harmless and accepted here. New
    // redundant gates are a maintenance smell worth catching in review.
    const ruleDecision = profile.rules?.[id];
    if (ruleDecision === DECISIONS.INCLUDE) {
      buckets.include.push(id);
      continue;
    }
    if (ruleDecision === DECISIONS.OPTIONAL) {
      buckets.optional.push(id);
      continue;
    }
    assert(
      !ruleDecision,
      `${profileId}.rules["${id}"] carries an unexpected decision value "${ruleDecision}"`,
    );

    // Not include/optional: the id must be explicitly named in the structural
    // HIDDEN baseline. A review record cannot substitute for this coverage and
    // the structural entry itself is not evidence of domain approval.
    if (!hiddenBaselineIds.has(id)) {
      uncovered.push({ profileId, id });
      continue;
    }
    if (scopeGatedIds.has(id)) {
      buckets.scopeGated.push(id);
    } else {
      buckets.explicitHidden.push(id);
    }
  }

  summary[profileId] = {
    include: buckets.include.length,
    optional: buckets.optional.length,
    scopeGated: buckets.scopeGated.length,
    explicitHidden: buckets.explicitHidden.length,
    total:
      buckets.include.length +
      buckets.optional.length +
      buckets.scopeGated.length +
      buckets.explicitHidden.length,
  };
}

console.log('  Coverage inventory (include / optional / scope-gated / explicit hidden / total):');
for (const [profileId, counts] of Object.entries(summary)) {
  console.log(
    `    ${profileId.padEnd(18)} ${String(counts.include).padStart(3)} / ${String(counts.optional).padStart(3)}` +
      ` / ${String(counts.scopeGated).padStart(2)} / ${String(counts.explicitHidden).padStart(2)}` +
      ` = ${counts.total}`,
  );
}

if (uncovered.length) {
  console.error(
    '\n  x Uncovered profile/threat cells (no include/optional rule and no explicit structural HIDDEN baseline):',
  );
  for (const { profileId, id } of uncovered) {
    console.error(`    - ${profileId}:${id}`);
  }
}
assert.equal(
  uncovered.length,
  0,
  `${uncovered.length} profile/threat cell(s) are unaccounted for (see list above) - add an include/optional rule or an explicit structural HIDDEN baseline`,
);

for (const [profileId, counts] of Object.entries(summary)) {
  assert.equal(
    counts.total,
    catalogIds.length,
    `${profileId} coverage must equal the full catalog (${catalogIds.length}), got ${counts.total}`,
  );
}
console.log(
  `  ok all ${Object.keys(THREAT_PROFILES).length} profiles fully account for all ${catalogIds.length} catalog threats`,
);

// --- End-to-end sanity: new scope gates actually fire at runtime ------------
// Regression-proofs the declarative table against `resolveThreatProfile`
// itself (not just its own structure), against the real, unbaked catalog.

{
  const base = resolveThreatProfile(catalog, ['ML Classification Model'], { locale: 'en' });
  for (const id of ['T-037', 'T-042', 'T-046']) {
    assert.ok(
      base.hiddenThreatIds.includes(id),
      `ml-classification without RAG/memory scope should keep ${id} hidden by default`,
    );
  }

  const ragScoped = resolveThreatProfile(catalog, ['ML Classification Model'], {
    locale: 'en',
    project: {
      description: 'Classifier is extended with a retrieval augmented knowledge base lookup step.',
    },
  });
  assert.ok(
    ragScoped.optionalThreatIds.includes('T-037'),
    'ml-classification with RAG scope should gate T-037 into optional review',
  );

  const tenantScoped = resolveThreatProfile(catalog, ['ML Classification Model'], {
    locale: 'en',
    project: {
      contextModules: {
        deployment: { deploymentModel: 'multi-tenant SaaS with a shared vector store' },
      },
    },
  });
  assert.ok(
    tenantScoped.optionalThreatIds.includes('T-042'),
    'ml-classification with vector/tenant scope should gate T-042 into optional review',
  );

  const graphScoped = resolveThreatProfile(catalog, ['ML Classification Model'], {
    locale: 'en',
    project: { description: 'Classifier orchestrates a knowledge graph lookup step.' },
  });
  assert.ok(
    graphScoped.optionalThreatIds.includes('T-037'),
    'ml-classification with knowledge-graph scope should gate T-037 (merged with Graph-RAG poisoning) into optional review',
  );

  const memoryScoped = resolveThreatProfile(catalog, ['ML Classification Model'], {
    locale: 'en',
    project: {
      description: 'Classifier keeps persisted context / conversation memory across requests.',
    },
  });
  assert.ok(
    memoryScoped.optionalThreatIds.includes('T-046'),
    'ml-classification with persistent memory scope should gate T-046 into optional review',
  );
  assert.match(
    memoryScoped.items.find((item) => item.id === 'T-046')?.reason || '',
    /Scope gate/i,
    'scope-gated ml-classification threats should explain the scope decision in the reason text',
  );
  console.log(
    '  ok ml-classification scope gates restore RAG/tenant/graph/memory threats when the matching system context is present',
  );
}

{
  const base = resolveThreatProfile(catalog, ['Generative Image Model'], { locale: 'en' });
  for (const id of ['T-037', 'T-042', 'T-046']) {
    assert.ok(
      base.hiddenThreatIds.includes(id),
      `gen-image without RAG/memory scope should keep ${id} hidden by default`,
    );
  }

  const ragScoped = resolveThreatProfile(catalog, ['Generative Image Model'], {
    locale: 'en',
    project: {
      description:
        'Image generator retrieves reference assets from an uploaded document corpus (retrieval augmented).',
    },
  });
  assert.ok(
    ragScoped.optionalThreatIds.includes('T-037'),
    'gen-image with RAG/user-writable-retrieval scope should gate T-037 into optional review',
  );

  const tenantScoped = resolveThreatProfile(catalog, ['Generative Image Model'], {
    locale: 'en',
    project: {
      contextModules: {
        deployment: { deploymentModel: 'multi-tenant SaaS with a shared embedding store' },
      },
    },
  });
  assert.ok(
    tenantScoped.optionalThreatIds.includes('T-042'),
    'gen-image with vector/tenant scope should gate T-042 into optional review',
  );

  const graphScoped = resolveThreatProfile(catalog, ['Generative Image Model'], {
    locale: 'en',
    project: {
      description: 'Image generator orchestrates a knowledge graph for brand-asset relations.',
    },
  });
  assert.ok(
    graphScoped.optionalThreatIds.includes('T-037'),
    'gen-image with knowledge-graph scope should gate T-037 (merged with Graph-RAG poisoning) into optional review',
  );

  const memoryScoped = resolveThreatProfile(catalog, ['Generative Image Model'], {
    locale: 'en',
    project: {
      description:
        'Image generation assistant keeps persisted context / conversation memory across turns.',
    },
  });
  assert.ok(
    memoryScoped.optionalThreatIds.includes('T-046'),
    'gen-image with persistent memory scope should gate T-046 into optional review',
  );
  console.log(
    '  ok gen-image scope gates restore RAG/tenant/graph/memory threats when the matching system context is present',
  );
}

{
  const rp = resolveThreatProfile(catalog, ['RAG Chatbot public'], { locale: 'en' });
  assert.ok(
    rp.optionalThreatIds.includes('T-005'),
    'rag-public should keep T-005 (targeted/label poisoning) visible as optional',
  );
  const la = resolveThreatProfile(catalog, ['LLM API Integration'], { locale: 'en' });
  assert.ok(
    la.optionalThreatIds.includes('T-005'),
    'llm-api should keep T-005 (targeted/label poisoning) visible as optional, aligned with sibling T-004',
  );
  console.log('  ok rag-public and llm-api base-rule corrections for T-005 are live');
}

console.log('\nThreat profile scope-gate coverage passed');
