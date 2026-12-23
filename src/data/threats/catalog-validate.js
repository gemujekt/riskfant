/**
 * @file data/threats/catalog-validate.js
 * @module data/threats/catalog-validate
 *
 * Validator and normalizer for uploaded threat catalogues.
 *
 * The importer accepts the catalogue schema, plain threat-array exports and the
 * open format of open-core/catalog. Texts may be a string or `{ de, en }`; they
 * get their own dictionary entry (catalog-texts.js). Normalization happens before validation so assessment-local custom
 * catalogues can replace the active basis without requiring every optional
 * field to be present.
 *
 * Contract
 * --------
 *   validateCatalog(value, { strict }) -> { ok, value, errors, warnings }
 *
 *   - ok       : overall pass/fail
 *   - value    : sanitized catalogue, safe to pass to setCatalog()
 *   - errors   : hard-fail messages
 *   - warnings : soft issues recovered during normalization/validation
 *
 * In strict mode warnings escalate to errors. Default import paths should use
 * lenient mode so incomplete custom catalogues still load and render cleanly.
 *
 * Schema 3.0 adds optional fields (lifecycle, cause, systemContexts,
 * relations, incidentEvidence, review, harm; type/status/successorIds per
 * mitigation). {@link validateCatalogSchemaV3Fields} checks them: a set
 * lifecycle.primaryPhase or cause.weakness that contradicts the operative
 * phaseId or riskType, and every other finding, is an error for the built-in
 * catalogue and a warning (strict mode: error) for custom catalogues, so a
 * copied built-in threat whose phase or risk type was edited stays importable.
 *
 * Schema 3.1 is additive to 3.0: a threat may
 * carry `status`
 * (`active` | `retired`), and a retired threat names its `successorThreatIds`
 * and `retiredIn` (catalogue version). A retired threat keeps its ID, number,
 * texts, mappings and mitigation IDs (nothing disappears); every mitigation of
 * it is retired and names its successor mitigations in active threats. It
 * carries no relations, and no active threat relates to it (relations move to
 * the successor). The runtime view (`catalogRuntimeView`, domain core) keeps
 * retired threats out of lists, profiles and counts for new assessments, while
 * ID lookups still resolve them for stored assessments.
 */

import { getDefaultCatalog } from '@riskfant/domain-core/threats';
import { getLifecyclePhase, projectLifecyclePhaseToPhaseId } from './phases.js';
import { catalogText, resolveCatalogTextKey } from './catalog-texts.js';

const ALLOWED_PHASES = new Set(['supply-chain', 'development', 'production']);
const ALLOWED_RISKTYPES = new Set(['tech', 'org']);
const KNOWN_FRAMEWORKS = new Set([
  'owasp',
  'nist',
  'mitre',
  'euAiAct',
  'gdpr',
  'iso42001',
  'iso27001',
  'bsi',
  'biml',
  // Structured `mappings` only, no flat top-level field.
  'cosai',
  'owaspAiExchange',
  'mitAiRisk',
  'etsi',
  'gpaiCop',
  'dora',
  'iasr',
  'enisa',
]);
const MAX_THREATS = 500;
// Custom threats of an assessment are numbered from 101 upwards
// (core/threat-runtime-state.js). `number` keys resolve against the catalogue
// first, so a shipped threat with number >= 101 would shadow a custom threat.
export const BUILT_IN_NUMBER_MAX = 100;
const MAX_MITIGATIONS = 40;
const MAX_MAPPING_ENTRIES = 20;
const ID_REGEX = /^T-[0-9]{3,4}$/;
const MITIGATION_ID_REGEX = /^T-[0-9]{3,4}\.mit\.[1-9][0-9]{0,2}$/;

// Schema 3.0 vocabularies (see catalog.schema.json).
const SUPPORTED_SCHEMA_VERSION_MIN = 2;
const SUPPORTED_SCHEMA_VERSION_LIMIT = 4;
const V3_CAUSE_ACTORS = new Set([
  'external-attacker',
  'malicious-user',
  'insider',
  'supplier',
  'ai-system',
  'organisation',
]);
const V3_CAUSE_INTENTS = new Set(['intentional', 'unintentional', 'both']);
const V3_WEAKNESS_TO_RISK_TYPE = Object.freeze({
  technical: 'tech',
  organisational: 'org',
  legal: 'org',
});
const V3_SYSTEM_CONTEXTS = new Set([
  'classic-ml',
  'llm-app',
  'rag',
  'agentic',
  'multimodal-generative',
  'gpai-model',
]);
const V3_DIRECTED_RELATION_TYPES = new Set(['specializes', 'enables', 'split-from']);
const V3_SYMMETRIC_RELATION_TYPES = new Set(['overlaps', 'see-also', 'shares-mitigation']);
const V3_MAX_RELATIONS = 20;
const V3_MAX_INCIDENT_EVIDENCE = 20;
const V3_INCIDENT_VERIFICATION = new Set([
  'confirmed',
  'corrected',
  'unconfirmed',
  'unreachable',
  'search-only',
  'knowledge-only',
]);
const V3_HARM_ASSETS = new Set([
  'confidentiality',
  'integrity',
  'availability',
  'health-safety',
  'financial',
  'legal-compliance',
  'reputation',
  'environment',
]);
const V3_HARM_PARTIES = new Set([
  'organisation',
  'users',
  'data-subjects',
  'third-parties',
  'minors-vulnerable-groups',
  'society',
]);
const V3_FUNDAMENTAL_RIGHT_REGEX = /^eu-charter-art-[0-9]{1,2}$/;
const V3_REVIEW_CADENCES = new Set(['quarterly', 'six-months', 'yearly', 'on-source-change']);
const V3_MITIGATION_TYPES = new Set(['preventive', 'detective', 'reactive']);
const V3_MITIGATION_STATUSES = new Set(['active', 'deprecated', 'retired']);
// Evidence types of the built-in catalogue (recommendedMitigations[].evidenceType):
// exactly the return values of the label heuristic in the domain-core audit
// model. A typo would otherwise fall back to the heuristic silently.
const BUILT_IN_EVIDENCE_TYPES = new Set([
  'policy',
  'log-monitoring',
  'test-report',
  'configuration',
  'scan-report',
  'training-record',
  'supplier-assessment',
  'security-telemetry',
  'control-evidence',
]);
// Owner roles and maturity levels of the built-in catalogue
// (recommendedMitigations[].ownerRole / .maturityLevel): exactly the return
// values of the label heuristics in the domain-core audit model. The fields
// hold the reviewed values of revised mitigations, so a reworded label cannot
// shift them; a typo would fall back silently.
const BUILT_IN_OWNER_ROLES = new Set([
  'Datenschutz / Security',
  'Procurement / Third-Party Risk',
  'AI Engineering / Model Owner',
  'AI Governance / Risk Owner',
  'Platform Engineering / Security',
  'Security Owner',
]);
const BUILT_IN_MATURITY_LEVELS = new Set(['managed', 'defined', 'repeatable']);
// Schema 3.1: threat status (absent means active).
const V31_THREAT_STATUSES = new Set(['active', 'retired']);
const V31_CATALOG_VERSION_REGEX = /^[0-9]{4}\.[0-9]{2}\.[0-9]{2}(\.[0-9]+)?$/;
const V31_MAX_SUCCESSOR_THREATS = 5;

// These keys are also read as flat top-level threat fields (`threat.owasp`).
// The structured-only frameworks (cosai, owaspAiExchange, mitAiRisk,
// etsi, gpaiCop, dora, iasr, enisa) are intentionally NOT listed: they exist
// only inside the structured `mappings` object and pass through the second
// loop of normalizeMappings() unchanged. Listing them here would accept new
// flat fields and change the key order of normalized catalogues.
const FLAT_MAPPING_KEYS = Object.freeze({
  owasp: 'owasp',
  nist: 'nist',
  mitre: 'mitre',
  eu_ai_act: 'euAiAct',
  euAiAct: 'euAiAct',
  gdpr: 'gdpr',
  dsgvo: 'gdpr',
  iso42001: 'iso42001',
  iso27001: 'iso27001',
  bsi: 'bsi',
  biml: 'biml',
});

const PHASE_ALIASES = Object.freeze({
  'supply-chain': 'supply-chain',
  'supply chain': 'supply-chain',
  supplychain: 'supply-chain',
  lieferkette: 'supply-chain',
  sc: 'supply-chain',
  development: 'development',
  dev: 'development',
  entwicklung: 'development',
  produktion: 'production',
  production: 'production',
  prod: 'production',
  betrieb: 'production',
});

const RISK_TYPE_ALIASES = Object.freeze({
  tech: 'tech',
  technical: 'tech',
  technisch: 'tech',
  technology: 'tech',
  org: 'org',
  organizational: 'org',
  organisational: 'org',
  organisatorisch: 'org',
  organization: 'org',
  organisation: 'org',
});

const PHASE_LABELS = Object.freeze({
  'supply-chain': 'Supply Chain',
  development: 'Development',
  production: 'Production',
});

const RISK_TYPE_LABELS = Object.freeze({
  tech: 'Technical',
  org: 'Organisational',
});

// Helpers ---------------------------------------------------------------------

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function asString(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  return '';
}

function safeString(v, maxLen) {
  const s = asString(v).trim();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

/** True for `{ de, en }` with a non-empty string of at most `maxLen` characters per language. */
function isBilingualText(v, maxLen) {
  return (
    isPlainObject(v) &&
    ['de', 'en'].every(
      (lang) => typeof v[lang] === 'string' && v[lang].trim() && v[lang].length <= maxLen,
    )
  );
}

function firstString(...values) {
  for (const value of values) {
    const s = safeString(value, 4000);
    if (s) return s;
  }
  return '';
}

function looksLikeI18nKey(value) {
  return /^[a-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)+$/.test(safeString(value, 400));
}

function looksLikeGeneratedThreatName(value, number) {
  const s = normalizeToken(value);
  if (!s) return false;
  if (number) {
    return s === `threat #${number}` || s === `threat ${number}`;
  }
  return /^threat\s+#?\d+$/.test(s);
}

/**
 * Text of a field in both languages. The stored catalogue keeps one language under the field name
 * and both under `texts`; a field that was edited afterwards wins over the stored pair.
 */
function ownCatalogText(source, fields, name, maxLength) {
  const raw = fields.map((field) => source[field]).find((v) => catalogText(v, maxLength));
  const given = catalogText(raw, maxLength);
  const stored = catalogText(isPlainObject(source.texts) ? source.texts[name] : null, maxLength);
  if (!stored) return given && !looksLikeI18nKey(given.de) ? given : null;
  const edited =
    given &&
    (typeof raw === 'string'
      ? ![stored.de, stored.en].includes(given.de)
      : given.de !== stored.de || given.en !== stored.en);
  return edited ? given : stored;
}

// Text fields of a threat: input fields, dictionary key fields and the length limit.
const THREAT_TEXTS = Object.freeze([
  { name: 'summary', from: ['summary'], keys: ['summaryKey'], max: 3000 },
  {
    name: 'description',
    from: ['description', 'desc', 'text'],
    keys: ['descriptionKey', 'descKey'],
    max: 3000,
  },
  { name: 'impact', from: ['impact'], keys: ['impactKey'], max: 3000 },
  { name: 'example', from: ['example'], keys: ['exampleKey'], max: 3000 },
  { name: 'assessmentNote', from: ['assessmentNote'], keys: ['assessmentNoteKey'], max: 3000 },
]);

/** Dictionary keys, literal texts and the stored language pairs of a threat with own texts. */
function resolveThreatTexts(rawThreat, id, nameText) {
  const texts = {};
  const out = {};
  const shipped = getDefaultCatalog()?.threats?.find((threat) => threat.id === id) || {};
  if (nameText) {
    const { key, own } = resolveCatalogTextKey(nameText, [
      safeString(rawThreat.nameKey, 200),
      `threat.${id}.name`,
    ]);
    out.nameKey = key;
    if (own) texts.name = nameText;
  }
  for (const { name, from, keys, max } of THREAT_TEXTS) {
    const text = ownCatalogText(rawThreat, from, name, max);
    if (!text) continue;
    const { key, own } = resolveCatalogTextKey(text, [
      ...keys.map((field) => safeString(rawThreat[field], 200)),
      ...keys.map((field) => safeString(shipped[field], 200)),
    ]);
    // A shipped text keeps the keys of the file; both description keys point to an own description.
    for (const field of keys) {
      out[field] = own ? key : safeString(rawThreat[field] || shipped[field], 200) || key;
    }
    if (name !== 'description') {
      const given = from.map((field) => rawThreat[field]).find((v) => typeof v === 'string');
      out[name] = given ? safeString(given, max) : text.de;
    }
    if (own) texts[name] = text;
  }
  return { ...out, ...(Object.keys(texts).length ? { texts } : {}) };
}

function maxSize(v, max) {
  return Array.isArray(v) ? v.length <= max : true;
}

function normalizeToken(value) {
  return safeString(value, 120).toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

function canonicalPhaseLabel(value, phaseId) {
  const raw = firstString(value);
  const token = normalizeToken(raw);
  const mappedPhaseId = PHASE_ALIASES[token] || PHASE_ALIASES[token.replace(/\s+/g, '')];
  if (!raw || mappedPhaseId === phaseId) return PHASE_LABELS[phaseId];
  return raw;
}

function stableIdFromNumber(number) {
  return `T-${String(number).padStart(3, '0')}`;
}

function numberFromStableId(id) {
  const m = safeString(id, 20).match(/^T-(\d{3,4})$/);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isInteger(n) && n >= 1 && n <= MAX_THREATS ? n : null;
}

function nextAvailableNumber(start, used) {
  let candidate = Number.isInteger(start) && start > 0 ? start : 1;
  while (candidate <= MAX_THREATS && used.has(candidate)) candidate += 1;
  if (candidate <= MAX_THREATS) return candidate;
  for (let i = 1; i <= MAX_THREATS; i += 1) {
    if (!used.has(i)) return i;
  }
  return null;
}

function parseNumberCandidate(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= MAX_THREATS ? n : null;
}

/** Open catalogue format (open-core/schema/catalog.schema.json) in the field names of the application. */
function fromOpenFormat(raw) {
  const meta = isPlainObject(raw.catalog) ? raw.catalog : {};
  const threats = (Array.isArray(raw.threats) ? raw.threats : []).map((threat) => {
    if (!isPlainObject(threat)) return threat;
    const {
      phase,
      group,
      status,
      successors,
      references,
      legalApplicability,
      relations,
      incidents,
      mitigations,
      ...rest
    } = threat;
    const applicability = {};
    for (const { framework, ...entry } of Array.isArray(legalApplicability)
      ? legalApplicability.filter(isPlainObject)
      : []) {
      if (framework) (applicability[framework] ||= []).push(entry);
    }
    return {
      ...rest,
      phaseId: phase,
      ...(group ? { groupId: group } : {}),
      ...(status === 'retired' ? { status, successorThreatIds: successors } : {}),
      ...(isPlainObject(references) ? { mappings: references } : {}),
      ...(Object.keys(applicability).length ? { mappingApplicability: applicability } : {}),
      ...(Array.isArray(relations)
        ? {
            relations: relations
              .filter(isPlainObject)
              .map(({ target, ...relation }) => ({ ...relation, targetId: target })),
          }
        : {}),
      ...(Array.isArray(incidents) ? { incidentEvidence: incidents } : {}),
      recommendedMitigations: (Array.isArray(mitigations) ? mitigations : []).map((entry) => {
        if (!isPlainObject(entry)) return entry;
        const { status: state, successors: next, ...mitigation } = entry;
        return {
          ...mitigation,
          ...(state && state !== 'active' ? { status: state } : {}),
          ...(Array.isArray(next) ? { successorIds: next } : {}),
        };
      }),
    };
  });
  return {
    schemaVersion: 3.1,
    catalogId: safeString(meta.id, 200),
    name: safeString(meta.name || meta.attribution, 200),
    version: safeString(meta.version, 50),
    ...(meta.released ? { updatedAt: safeString(meta.released, 40) } : {}),
    ...(meta.license ? { license: safeString(meta.license, 80) } : {}),
    ...(isPlainObject(meta.standards) ? { standards: meta.standards } : {}),
    threats,
  };
}

function extractCatalogPayload(raw, warnings) {
  if (isPlainObject(raw) && raw.format === 'riskfant-catalog') {
    return { payload: fromOpenFormat(raw), format: 'open-catalog' };
  }

  if (Array.isArray(raw)) {
    warnings.push('Threat catalogue array detected; normalized to schemaVersion 2.1.');
    return {
      payload: {
        schemaVersion: 2.1,
        name: 'Imported threat catalogue',
        version: '',
        description: 'Normalized from a riskfant threat catalogue array.',
        sourceFormat: 'array',
        threats: raw,
      },
      format: 'array',
    };
  }

  if (!isPlainObject(raw)) {
    return { payload: raw, format: 'unknown' };
  }

  const candidates = [
    raw.modules?.threats?.activeCatalog,
    raw.modules?.threats?.catalog,
    raw.modules?.threats?.baseCatalog,
    raw.threats?.activeCatalog,
    raw.activeCatalog,
    raw.catalog,
  ];
  const nested = candidates.find(isPlainObject);

  if (nested && Array.isArray(nested.threats)) {
    warnings.push('Nested threat catalog detected; using its active catalog payload.');
    return { payload: nested, format: 'nested-catalog' };
  }

  return { payload: raw, format: 'catalog-object' };
}

function normalizePhase(threat, idx, warnings) {
  const rawPhase = firstString(threat.phaseId, threat.phase_id, threat.phase, threat.phaseLabel);
  const token = normalizeToken(rawPhase);
  const phaseId = PHASE_ALIASES[token] || PHASE_ALIASES[token.replace(/\s+/g, '')];

  if (phaseId) {
    return {
      phaseId,
      phaseLabel: canonicalPhaseLabel(firstString(threat.phaseLabel, threat.phase), phaseId),
    };
  }

  warnings.push(`threats[${idx}].phase missing or unknown; defaulted to production.`);
  return {
    phaseId: 'production',
    phaseLabel: rawPhase || PHASE_LABELS.production,
  };
}

function normalizeRiskType(threat, idx, warnings) {
  const rawRiskType = firstString(threat.riskType, threat.risk_type, threat.type);
  const token = normalizeToken(rawRiskType);
  const riskType = RISK_TYPE_ALIASES[token] || RISK_TYPE_ALIASES[token.replace(/\s+/g, '')];
  if (riskType) return riskType;

  warnings.push(`threats[${idx}].riskType/type missing or unknown; defaulted to tech.`);
  return 'tech';
}

function normalizeMappingEntries(value) {
  const out = [];
  const pushString = (entry) => {
    const raw = safeString(entry, 4000);
    if (!raw) return;
    raw
      .split(/\s*;\s*/g)
      .map((s) => safeString(s, 400))
      .filter(Boolean)
      .forEach((s) => out.push(s));
  };

  if (Array.isArray(value)) {
    value.forEach((entry) => {
      if (Array.isArray(entry)) {
        entry.forEach(pushString);
      } else {
        pushString(entry);
      }
    });
  } else {
    pushString(value);
  }

  return out;
}

function normalizeMappings(threat) {
  const rawMappings = isPlainObject(threat.mappings) ? threat.mappings : {};
  const normalized = {};

  for (const [flatKey, frameworkId] of Object.entries(FLAT_MAPPING_KEYS)) {
    const value = rawMappings[frameworkId] ?? rawMappings[flatKey] ?? threat[flatKey];
    const entries = normalizeMappingEntries(value);
    if (entries.length > 0) normalized[frameworkId] = entries;
  }

  for (const [frameworkId, value] of Object.entries(rawMappings)) {
    if (normalized[frameworkId]) continue;
    const entries = normalizeMappingEntries(value);
    if (entries.length > 0) normalized[frameworkId] = entries;
  }

  return normalized;
}

function normalizeMitigationSource(threat) {
  if (Array.isArray(threat.recommendedMitigations)) return threat.recommendedMitigations;
  if (Array.isArray(threat.recommended_mitigations)) return threat.recommended_mitigations;
  if (Array.isArray(threat.mit)) return threat.mit;
  if (typeof threat.mit === 'string') return normalizeMappingEntries(threat.mit);
  return [];
}

function normalizeMitigations(threat, stableId, idx, warnings) {
  const source = normalizeMitigationSource(threat);
  if (!maxSize(source, MAX_MITIGATIONS)) {
    warnings.push(`threats[${idx}].recommendedMitigations truncated to ${MAX_MITIGATIONS}.`);
  }

  return source
    .slice(0, MAX_MITIGATIONS)
    .map((item, mIdx) => {
      const base = isPlainObject(item) ? { ...item } : {};
      const ownLabel = ownCatalogText(base, ['label', 'title', 'text', 'name'], 'label', 400);
      for (const field of ['label', 'title', 'text', 'name']) {
        if (isPlainObject(base[field])) delete base[field];
      }
      const label = firstString(base.label, base.title, base.text, base.name, item) || ownLabel?.de;
      const explicitLabelKey = firstString(base.labelKey, base.label_key, base.key);
      const hasLiteralLabel = label && !looksLikeI18nKey(label);
      const labelKey =
        explicitLabelKey ||
        (looksLikeI18nKey(label) ? label : '') ||
        (hasLiteralLabel
          ? `catalog.${stableId}.mit.${mIdx + 1}`
          : `threat.${stableId}.mit.${mIdx + 1}`);
      const id =
        firstString(base.id, base.controlId, base.control_id) || `${stableId}.mit.${mIdx + 1}`;
      const literalLabel = looksLikeI18nKey(label) ? '' : label;

      if (!label && !labelKey) {
        warnings.push(`threats[${idx}].recommendedMitigations[${mIdx}] empty; dropped.`);
        return null;
      }
      const text = ownLabel || (literalLabel ? catalogText(literalLabel, 400) : null);
      const resolved = text
        ? resolveCatalogTextKey(text, [labelKey, `threat.${safeString(id, 80)}`])
        : null;
      delete base.texts;

      return {
        ...base,
        ...(resolved?.own ? { texts: { label: text } } : {}),
        id: safeString(id, 80),
        labelKey: resolved?.key || safeString(labelKey, 200),
        label: safeString(literalLabel, 400),
        title: safeString(
          looksLikeI18nKey(base.title) ? '' : firstString(base.title, literalLabel),
          400,
        ),
      };
    })
    .filter(Boolean);
}

function normalizeThreat(rawThreat, idx, usedNumbers, warnings, errors) {
  if (!isPlainObject(rawThreat)) {
    errors.push(`threats[${idx}] is not an object.`);
    return null;
  }

  const rawId = firstString(
    rawThreat.stableId,
    rawThreat.stable_id,
    rawThreat.id,
    rawThreat.threatId,
    rawThreat.threat_id,
  );
  const stableNumber = numberFromStableId(rawId);
  let number =
    parseNumberCandidate(rawThreat.number) ??
    stableNumber ??
    (Number.isInteger(rawThreat.id) ? parseNumberCandidate(rawThreat.id) : null);

  if (!number || usedNumbers.has(number)) {
    const assigned = nextAvailableNumber(idx + 1, usedNumbers);
    if (!assigned) {
      errors.push(`threats[${idx}].number could not be assigned within [1..${MAX_THREATS}].`);
      return null;
    }
    if (number && usedNumbers.has(number)) {
      warnings.push(`threats[${idx}].number ${number} duplicated; assigned ${assigned}.`);
    } else {
      warnings.push(`threats[${idx}].number missing; assigned ${assigned}.`);
    }
    number = assigned;
  }
  usedNumbers.add(number);

  let id = safeString(rawId, 80);
  let externalId = safeString(rawThreat.externalId, 120);
  if (!ID_REGEX.test(id)) {
    if (id && !Number.isInteger(rawThreat.id)) externalId = externalId || id;
    id = stableIdFromNumber(number);
    if (externalId) {
      warnings.push(
        `threats[${idx}].id '${externalId}' is not a riskfant stable id; assigned ${id} and preserved externalId.`,
      );
    }
  }

  const { phaseId, phaseLabel } = normalizePhase(rawThreat, idx, warnings);
  const riskType = normalizeRiskType(rawThreat, idx, warnings);
  const bilingualName = ownCatalogText(rawThreat, ['name', 'title', 'label'], 'name', 300);
  const rawName =
    firstString(rawThreat.name, rawThreat.title, rawThreat.label) || bilingualName?.de || '';
  const hasLiteralName =
    rawName && !looksLikeI18nKey(rawName) && !looksLikeGeneratedThreatName(rawName, number);
  const explicitNameKey = firstString(rawThreat.nameKey, rawThreat.name_key, rawThreat.titleKey);
  const hasCanonicalBuiltInNameKey = explicitNameKey === `threat.${id}.name`;
  const name = hasLiteralName
    ? rawName
    : looksLikeGeneratedThreatName(rawName, number)
      ? rawName
      : hasCanonicalBuiltInNameKey && !rawName
        ? ''
        : `Threat #${number}`;
  const description = firstString(
    rawThreat.description,
    rawThreat.desc,
    rawThreat.summary,
    rawThreat.text,
    catalogText(rawThreat.description, 3000)?.de,
    catalogText(rawThreat.desc, 3000)?.de,
    catalogText(rawThreat.summary, 3000)?.de,
  );
  const hasLiteralDescription = description && !looksLikeI18nKey(description);
  const nameKey =
    explicitNameKey ||
    (looksLikeI18nKey(rawName) ? rawName : '') ||
    (hasLiteralName ? `catalog.${id}.name` : `threat.${id}.name`);
  const descKey =
    firstString(rawThreat.descKey, rawThreat.descriptionKey, rawThreat.desc_key) ||
    (looksLikeI18nKey(description) ? description : '') ||
    (hasLiteralDescription ? `catalog.${id}.desc` : `threat.${id}.desc`);
  const recommendedMitigations = normalizeMitigations(rawThreat, id, idx, warnings);
  const mappings = normalizeMappings(rawThreat);
  const ownTexts = resolveThreatTexts(rawThreat, id, hasLiteralName ? bilingualName : null);
  const { texts: _storedTexts, ...given } = rawThreat;

  if (
    !rawName &&
    !firstString(rawThreat.nameKey, rawThreat.name_key)
  ) {
    warnings.push(`threats[${idx}].name missing; rendered as '${name}'.`);
  }

  return {
    ...given,
    id,
    ...(externalId ? { externalId } : {}),
    number,
    nameKey: safeString(nameKey, 200),
    name: safeString(name, 300),
    descKey: safeString(descKey, 200),
    description: safeString(description, 3000),
    desc: safeString(description, 3000),
    phaseId,
    phase: phaseLabel,
    phaseLabel,
    riskType,
    type: RISK_TYPE_LABELS[riskType],
    riskTypeLabel: RISK_TYPE_LABELS[riskType],
    recommendedMitigations,
    mit: recommendedMitigations.map((m) => m.label || m.labelKey),
    mappings,
    owasp: (mappings.owasp || []).join('; '),
    nist: (mappings.nist || []).join('; '),
    mitre: (mappings.mitre || []).join('; '),
    eu_ai_act: (mappings.euAiAct || []).join('; '),
    iso42001: (mappings.iso42001 || []).join('; '),
    iso27001: (mappings.iso27001 || []).join('; '),
    bsi: (mappings.bsi || []).join('; '),
    biml: (mappings.biml || []).join('; '),
    ...ownTexts,
  };
}

/**
 * Normalize all accepted catalogue shapes into the modern threat schema.
 *
 * @param {*} raw
 * @returns {{ ok: boolean, value: object|null, errors: string[], warnings: string[], format: string }}
 */
export function normalizeCatalogInput(raw) {
  const errors = [];
  const warnings = [];
  const { payload, format } = extractCatalogPayload(raw, warnings);

  if (!isPlainObject(payload)) {
    errors.push('Catalog must be a JSON object or a threat array.');
    return { ok: false, value: null, errors, warnings, format };
  }

  if (!Array.isArray(payload.threats)) {
    errors.push('Missing required field: threats[] (must be an array).');
    return { ok: false, value: null, errors, warnings, format };
  }

  const usedNumbers = new Set();
  const threats = payload.threats
    .map((threat, idx) => normalizeThreat(threat, idx, usedNumbers, warnings, errors))
    .filter(Boolean);

  const schemaVersion = payload.schemaVersion ?? 2.1;
  const normalized = {
    ...payload,
    schemaVersion,
    name: safeString(payload.name, 200),
    version: safeString(payload.version, 50),
    description: safeString(payload.description, 2000),
    threats,
  };

  return { ok: errors.length === 0, value: normalized, errors, warnings, format };
}

// Validator -------------------------------------------------------------------

/**
 * Identity rules that apply only to the shipped base catalogue.
 * Custom and imported catalogues may legitimately use the
 * full number range and position-derived mitigation IDs.
 *
 * - every number is an integer in 1..100, because custom threats start at
 *   101; numbers are unique and equal the T-number of the threat ID;
 * - every mitigation carries an explicit ID with the own threat-ID prefix,
 *   unique within the catalogue (never position-derived).
 *
 * @param {*} catalog - raw (un-normalized) catalogue object
 * @returns {string[]} error messages; empty when the identity rules hold
 */
export function validateBuiltInCatalogIdentity(catalog) {
  const errors = [];
  const threats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  const seenNumbers = new Set();
  const seenThreatIds = new Set();
  const seenMitigationIds = new Set();
  threats.forEach((threat, idx) => {
    if (!isPlainObject(threat)) {
      errors.push(`threats[${idx}] must be an object.`);
      return;
    }
    const number = Number(threat.number);
    const threatId = safeString(threat.id, 20);
    if (!Number.isInteger(number) || number < 1 || number > BUILT_IN_NUMBER_MAX) {
      errors.push(
        `threats[${idx}].number ${threat.number} must be an integer in [1..${BUILT_IN_NUMBER_MAX}] for the built-in catalogue (custom threats start at ${BUILT_IN_NUMBER_MAX + 1}).`,
      );
    } else if (seenNumbers.has(number)) {
      errors.push(`threats[${idx}].number ${number} is duplicated.`);
    }
    seenNumbers.add(number);
    if (!ID_REGEX.test(threatId)) {
      errors.push(`threats[${idx}].id '${threatId}' must match T-NNN.`);
    } else {
      if (Number.isInteger(number) && Number(threatId.slice(2)) !== number) {
        errors.push(
          `threats[${idx}].number ${number} must equal the T-number of '${threatId}'.`,
        );
      }
      if (seenThreatIds.has(threatId))
        errors.push(`threats[${idx}].id '${threatId}' is duplicated.`);
      seenThreatIds.add(threatId);
    }
    const mitigations = Array.isArray(threat.recommendedMitigations)
      ? threat.recommendedMitigations
      : [];
    mitigations.forEach((mitigation, mIdx) => {
      const mitigationId = isPlainObject(mitigation) ? safeString(mitigation.id, 80) : '';
      if (!mitigationId) {
        errors.push(
          `threats[${idx}].recommendedMitigations[${mIdx}] has no explicit id (built-in mitigation IDs are never position-derived).`,
        );
        return;
      }
      if (!MITIGATION_ID_REGEX.test(mitigationId) || !mitigationId.startsWith(`${threatId}.mit.`)) {
        errors.push(
          `threats[${idx}].recommendedMitigations[${mIdx}].id '${mitigationId}' must match ${threatId}.mit.N.`,
        );
      }
      if (seenMitigationIds.has(mitigationId)) {
        errors.push(
          `threats[${idx}].recommendedMitigations[${mIdx}].id '${mitigationId}' is duplicated.`,
        );
      }
      seenMitigationIds.add(mitigationId);
      if (
        mitigation.evidenceType !== undefined &&
        !BUILT_IN_EVIDENCE_TYPES.has(mitigation.evidenceType)
      ) {
        errors.push(
          `threats[${idx}].recommendedMitigations[${mIdx}].evidenceType '${mitigation.evidenceType}' is not a known evidence type.`,
        );
      }
      if (mitigation.ownerRole !== undefined && !BUILT_IN_OWNER_ROLES.has(mitigation.ownerRole)) {
        errors.push(
          `threats[${idx}].recommendedMitigations[${mIdx}].ownerRole '${mitigation.ownerRole}' is not a known owner role.`,
        );
      }
      if (
        mitigation.maturityLevel !== undefined &&
        !BUILT_IN_MATURITY_LEVELS.has(mitigation.maturityLevel)
      ) {
        errors.push(
          `threats[${idx}].recommendedMitigations[${mIdx}].maturityLevel '${mitigation.maturityLevel}' is not a known maturity level.`,
        );
      }
    });
  });
  return errors;
}

function uniqueStringArray(value) {
  return (
    Array.isArray(value) &&
    value.every((entry) => typeof entry === 'string' && entry) &&
    new Set(value).size === value.length
  );
}

/**
 * Check the optional schema 3.0 fields of a list of threats.
 *
 * Projection rules:
 * - lifecycle.primaryPhase projects onto phaseId (phases.js LIFECYCLE_PHASES);
 * - cause.weakness projects onto riskType (technical -> tech, otherwise org).
 *
 * Projection contradictions and all other findings (vocabulary, primaryPhase
 * within originPhases, relation targets and symmetry, specializes cycles,
 * mitigation status and successors, incident evidence, harm, review) are
 * errors for the built-in catalogue and warnings for custom catalogues; strict
 * validation escalates the warnings to errors.
 *
 * @param {Array<object>} threats - threats with id, phaseId, riskType
 * @param {{ builtIn?: boolean }} [opts]
 * @returns {{ errors: string[], warnings: string[] }}
 */
export function validateCatalogSchemaV3Fields(threats, opts = {}) {
  const errors = [];
  const warnings = [];
  const issue = (message) => (opts.builtIn === true ? errors : warnings).push(message);
  const list = Array.isArray(threats) ? threats.filter(isPlainObject) : [];
  const threatIds = new Set(list.map((threat) => safeString(threat.id, 20)));
  const isRetired = (threat) => threat?.status === 'retired';
  const retiredThreatIds = new Set(
    list.filter(isRetired).map((threat) => safeString(threat.id, 20)),
  );
  // Schema 3.1: every mitigation of the catalogue, for successor checks of the
  // mitigations of a retired threat (their successors live in active threats).
  const mitigationOwner = new Map();
  for (const threat of list) {
    for (const mitigation of Array.isArray(threat.recommendedMitigations)
      ? threat.recommendedMitigations
      : []) {
      if (!isPlainObject(mitigation) || !mitigation.id) continue;
      mitigationOwner.set(String(mitigation.id), { threat, mitigation });
    }
  }
  const relationKeys = new Set();
  const specializes = new Map();
  for (const threat of list) {
    for (const relation of Array.isArray(threat.relations) ? threat.relations : []) {
      if (!isPlainObject(relation)) continue;
      relationKeys.add(`${threat.id}|${relation.type}|${relation.targetId}`);
      if (relation.type === 'specializes') {
        if (!specializes.has(threat.id)) specializes.set(threat.id, []);
        specializes.get(threat.id).push(relation.targetId);
      }
    }
  }

  list.forEach((threat, idx) => {
    const at = `threats[${idx}] (${safeString(threat.id, 20)})`;
    const phaseId = safeString(threat.phaseId, 50);
    const riskType = safeString(threat.riskType, 10);
    const retiredThreat = isRetired(threat);

    // Schema 3.1: threat status, successors and retirement version.
    // Custom catalogues may still carry a 2.x free-text review status (e.g.
    // 'needs-review'); it counts as active. Only 'retired' has a meaning
    // there. The built-in catalogue uses the schema 3.1 vocabulary only.
    if (
      opts.builtIn === true &&
      threat.status !== undefined &&
      !V31_THREAT_STATUSES.has(threat.status)
    ) {
      issue(`${at}.status '${threat.status}' must be active or retired.`);
    }
    if (retiredThreat) {
      const successors = threat.successorThreatIds;
      if (
        !uniqueStringArray(successors) ||
        !successors.length ||
        successors.length > V31_MAX_SUCCESSOR_THREATS
      ) {
        issue(
          `${at} is retired and must name 1 to ${V31_MAX_SUCCESSOR_THREATS} distinct successorThreatIds.`,
        );
      } else {
        successors.forEach((successorId) => {
          if (!ID_REGEX.test(successorId) || !threatIds.has(successorId)) {
            issue(`${at}.successorThreatIds '${successorId}' is not a threat of this catalogue.`);
          } else if (successorId === threat.id) {
            issue(`${at}.successorThreatIds must not name the retired threat itself.`);
          } else if (retiredThreatIds.has(successorId)) {
            issue(`${at}.successorThreatIds '${successorId}' must name an active threat.`);
          }
        });
      }
      if (!V31_CATALOG_VERSION_REGEX.test(safeString(threat.retiredIn, 40))) {
        issue(`${at} is retired and must name retiredIn as a catalogue version.`);
      }
      if (Array.isArray(threat.relations) && threat.relations.length) {
        issue(`${at} is retired and must not carry relations (they move to the successor).`);
      }
    } else if (threat.successorThreatIds !== undefined || threat.retiredIn !== undefined) {
      issue(`${at} is active and must not carry successorThreatIds or retiredIn.`);
    }

    if (threat.lifecycle !== undefined) {
      const lifecycle = threat.lifecycle;
      if (!isPlainObject(lifecycle)) {
        issue(`${at}.lifecycle must be an object.`);
      } else {
        const primary = safeString(lifecycle.primaryPhase, 40);
        if (!getLifecyclePhase(primary)) {
          issue(`${at}.lifecycle.primaryPhase '${primary}' is not a lifecycle phase.`);
        } else if (projectLifecyclePhaseToPhaseId(primary) !== phaseId) {
          issue(
            `${at}.lifecycle.primaryPhase '${primary}' projects to '${projectLifecyclePhaseToPhaseId(primary)}' but phaseId is '${phaseId}'.`,
          );
        }
        for (const field of ['originPhases', 'effectPhases']) {
          if (lifecycle[field] === undefined) continue;
          const phases = lifecycle[field];
          if (!uniqueStringArray(phases) || !phases.every((phase) => getLifecyclePhase(phase))) {
            issue(`${at}.lifecycle.${field} must be a list of distinct lifecycle phases.`);
          }
        }
        if (
          Array.isArray(lifecycle.originPhases) &&
          getLifecyclePhase(primary) &&
          !lifecycle.originPhases.includes(primary)
        ) {
          issue(`${at}.lifecycle.primaryPhase '${primary}' must be one of originPhases.`);
        }
        for (const key of Object.keys(lifecycle)) {
          if (!['primaryPhase', 'originPhases', 'effectPhases'].includes(key)) {
            issue(`${at}.lifecycle.${key} is not a schema 3.0 field.`);
          }
        }
      }
    }

    if (threat.cause !== undefined) {
      const cause = threat.cause;
      if (!isPlainObject(cause)) {
        issue(`${at}.cause must be an object.`);
      } else {
        if (
          !uniqueStringArray(cause.actors) ||
          !cause.actors.length ||
          !cause.actors.every((actor) => V3_CAUSE_ACTORS.has(actor))
        ) {
          issue(`${at}.cause.actors must be a non-empty list of distinct known actors.`);
        }
        if (!V3_CAUSE_INTENTS.has(cause.intent)) {
          issue(`${at}.cause.intent '${cause.intent}' is not a known intent.`);
        }
        const projected = V3_WEAKNESS_TO_RISK_TYPE[cause.weakness];
        if (!projected) {
          issue(`${at}.cause.weakness '${cause.weakness}' is not a known weakness.`);
        } else if (projected !== riskType) {
          issue(
            `${at}.cause.weakness '${cause.weakness}' projects to riskType '${projected}' but riskType is '${riskType}'.`,
          );
        }
      }
    }

    if (threat.systemContexts !== undefined) {
      const contexts = threat.systemContexts;
      if (
        !uniqueStringArray(contexts) ||
        !contexts.length ||
        !contexts.every((context) => V3_SYSTEM_CONTEXTS.has(context))
      ) {
        issue(`${at}.systemContexts must be a non-empty list of distinct known system contexts.`);
      }
    }

    if (threat.relations !== undefined) {
      const relations = threat.relations;
      if (!Array.isArray(relations) || relations.length > V3_MAX_RELATIONS) {
        issue(`${at}.relations must be a list of at most ${V3_MAX_RELATIONS} relations.`);
      } else {
        const seen = new Set();
        relations.forEach((relation, rIdx) => {
          const rel = `${at}.relations[${rIdx}]`;
          if (!isPlainObject(relation)) {
            issue(`${rel} must be an object.`);
            return;
          }
          const type = safeString(relation.type, 40);
          const targetId = safeString(relation.targetId, 20);
          const directed = V3_DIRECTED_RELATION_TYPES.has(type);
          if (!directed && !V3_SYMMETRIC_RELATION_TYPES.has(type)) {
            issue(`${rel}.type '${type}' is not a known relation type.`);
          }
          if (!ID_REGEX.test(targetId) || !threatIds.has(targetId)) {
            issue(`${rel}.targetId '${targetId}' is not a threat of this catalogue.`);
          } else if (targetId === threat.id) {
            issue(`${rel} must not reference its own threat.`);
          } else if (retiredThreatIds.has(targetId)) {
            issue(
              `${rel}.targetId '${targetId}' is a retired threat; relate to its successor instead.`,
            );
          }
          if (seen.has(`${type}|${targetId}`)) issue(`${rel} duplicates an earlier relation.`);
          seen.add(`${type}|${targetId}`);
          if (
            relation.strength !== undefined &&
            !(
              Number.isInteger(relation.strength) &&
              relation.strength >= 1 &&
              relation.strength <= 3
            )
          ) {
            issue(`${rel}.strength must be an integer from 1 to 3.`);
          }
          if (
            V3_SYMMETRIC_RELATION_TYPES.has(type) &&
            threatIds.has(targetId) &&
            !relationKeys.has(`${targetId}|${type}|${threat.id}`)
          ) {
            issue(`${rel} (${type}) must also be recorded on ${targetId}.`);
          }
          if (relation.mirroredFrom !== undefined && relation.mirroredFrom !== targetId) {
            issue(`${rel}.mirroredFrom must name the target threat ${targetId}.`);
          }
          for (const key of Object.keys(relation)) {
            if (!['type', 'targetId', 'strength', 'mirroredFrom'].includes(key)) {
              issue(`${rel}.${key} is not a schema 3.0 field.`);
            }
          }
        });
      }
    }

    if (threat.incidentEvidence !== undefined) {
      const evidence = threat.incidentEvidence;
      if (!Array.isArray(evidence) || evidence.length > V3_MAX_INCIDENT_EVIDENCE) {
        issue(
          `${at}.incidentEvidence must be a list of at most ${V3_MAX_INCIDENT_EVIDENCE} entries.`,
        );
      } else {
        evidence.forEach((entry, eIdx) => {
          const ev = `${at}.incidentEvidence[${eIdx}]`;
          if (
            !isPlainObject(entry) ||
            !isBilingualText(entry.what, 600) ||
            !/^https?:\/\//.test(safeString(entry.url, 600)) ||
            !V3_INCIDENT_VERIFICATION.has(entry.verification)
          ) {
            issue(
              `${ev} needs what as { de, en } text, an http(s) url and a known verification status.`,
            );
          }
        });
      }
    }

    if (threat.harm !== undefined) {
      const harm = threat.harm;
      const ok =
        isPlainObject(harm) &&
        (harm.assets === undefined ||
          (uniqueStringArray(harm.assets) && harm.assets.every((v) => V3_HARM_ASSETS.has(v)))) &&
        (harm.affectedParties === undefined ||
          (uniqueStringArray(harm.affectedParties) &&
            harm.affectedParties.every((v) => V3_HARM_PARTIES.has(v)))) &&
        (harm.fundamentalRights === undefined ||
          (uniqueStringArray(harm.fundamentalRights) &&
            harm.fundamentalRights.every((v) => V3_FUNDAMENTAL_RIGHT_REGEX.test(v))));
      if (!ok) issue(`${at}.harm uses unknown assets, affected parties or fundamental rights.`);
    }

    if (threat.review !== undefined) {
      const review = threat.review;
      if (
        !isPlainObject(review) ||
        (review.cadence !== undefined && !V3_REVIEW_CADENCES.has(review.cadence)) ||
        (review.contentVersion !== undefined &&
          !(Number.isInteger(review.contentVersion) && review.contentVersion >= 1))
      ) {
        issue(`${at}.review must be an object with a known cadence and a positive contentVersion.`);
      }
    }

    const mitigations = Array.isArray(threat.recommendedMitigations)
      ? threat.recommendedMitigations
      : [];
    const mitigationIds = new Set(mitigations.map((m) => safeString(m?.id, 80)));
    mitigations.forEach((mitigation, mIdx) => {
      if (!isPlainObject(mitigation)) return;
      const mit = `${at}.recommendedMitigations[${mIdx}]`;
      if (mitigation.type !== undefined && !V3_MITIGATION_TYPES.has(mitigation.type)) {
        issue(`${mit}.type '${mitigation.type}' must be preventive, detective or reactive.`);
      }
      if (mitigation.status !== undefined && !V3_MITIGATION_STATUSES.has(mitigation.status)) {
        issue(`${mit}.status '${mitigation.status}' must be active, deprecated or retired.`);
      }
      if (retiredThreat) {
        // Schema 3.1: a retired threat keeps every mitigation ID, but none of
        // them is offered any more; each names active successor mitigations,
        // usually in the successor threat.
        const successors = mitigation.successorIds;
        if (mitigation.status !== 'retired') {
          issue(`${mit} belongs to a retired threat and must be retired.`);
        }
        if (
          !uniqueStringArray(successors) ||
          !successors.length ||
          !successors.every((id) => {
            const owner = mitigationOwner.get(id);
            return (
              MITIGATION_ID_REGEX.test(id) &&
              owner &&
              !isRetired(owner.threat) &&
              owner.mitigation.status !== 'retired'
            );
          })
        ) {
          issue(
            `${mit}.successorIds must name active mitigations of active threats of this catalogue.`,
          );
        }
        return;
      }
      if (mitigation.successorIds !== undefined) {
        const successors = mitigation.successorIds;
        // Schema 3.1: a successor is another mitigation of the same threat or,
        // when a sharper boundary moves a control to a related threat, an
        // active mitigation of another active threat.
        const ownerOf = (id) =>
          mitigationIds.has(id)
            ? { threat, mitigation: mitigations.find((m) => isPlainObject(m) && m.id === id) }
            : mitigationOwner.get(id);
        if (
          !uniqueStringArray(successors) ||
          !successors.every(
            (id) =>
              MITIGATION_ID_REGEX.test(id) &&
              id !== mitigation.id &&
              ownerOf(id) &&
              !isRetired(ownerOf(id).threat),
          )
        ) {
          issue(
            `${mit}.successorIds must name other mitigations of the same threat or of another active threat.`,
          );
        } else if (successors.some((id) => ownerOf(id)?.mitigation?.status === 'retired')) {
          issue(`${mit}.successorIds must not name a retired mitigation.`);
        }
      }
      if (mitigation.status === 'retired' && !Array.isArray(mitigation.successorIds)) {
        issue(`${mit} is retired and must name its successorIds.`);
      }
    });
  });

  // specializes must stay acyclic.
  const state = new Map();
  const visit = (id) => {
    if (state.get(id) === 'done') return false;
    if (state.get(id) === 'active') return true;
    state.set(id, 'active');
    const cyclic = (specializes.get(id) || []).some((target) => visit(target));
    state.set(id, 'done');
    return cyclic;
  };
  for (const id of specializes.keys()) {
    if (visit(id)) {
      issue(`relations: specializes forms a cycle through ${id}.`);
      break;
    }
  }

  return { errors, warnings };
}

/**
 * @param {*} raw
 * @param {{ strict?: boolean, builtIn?: boolean }} [opts] - `builtIn` adds the
 *   identity rules of the shipped catalogue ({@link validateBuiltInCatalogIdentity})
 * @returns {{ ok: boolean, value: object|null, errors: string[], warnings: string[] }}
 */
export function validateCatalog(raw, opts = {}) {
  const strict = opts.strict === true;
  const builtIn = opts.builtIn === true;
  const normalized = normalizeCatalogInput(raw);
  const errors = [...normalized.errors];
  const warnings = [...normalized.warnings];

  if (!normalized.ok || !normalized.value) {
    return { ok: false, value: null, errors, warnings };
  }

  const catalog = normalized.value;

  const schemaVersion = catalog.schemaVersion;
  if (schemaVersion === undefined || schemaVersion === null) {
    errors.push('Missing required field: schemaVersion.');
  } else if (!(typeof schemaVersion === 'number' || typeof schemaVersion === 'string')) {
    errors.push('schemaVersion must be a number or string.');
  } else {
    const vnum = Number.parseFloat(schemaVersion);
    if (
      !Number.isFinite(vnum) ||
      vnum < SUPPORTED_SCHEMA_VERSION_MIN ||
      vnum >= SUPPORTED_SCHEMA_VERSION_LIMIT
    ) {
      warnings.push(
        `schemaVersion ${schemaVersion} not in supported range [${SUPPORTED_SCHEMA_VERSION_MIN}, ${SUPPORTED_SCHEMA_VERSION_LIMIT}). Will attempt to load anyway.`,
      );
    }
  }

  if (catalog.threats.length === 0) {
    errors.push('threats[] must contain at least one entry.');
  }
  if (catalog.threats.length > MAX_THREATS) {
    errors.push(
      `threats[] exceeds hard limit of ${MAX_THREATS} entries (got ${catalog.threats.length}).`,
    );
  }

  const cleanedThreats = [];
  const seenIds = new Set();
  const seenNumbers = new Set();

  catalog.threats.forEach((t, idx) => {
    const id = safeString(t.id, 10);
    if (!ID_REGEX.test(id)) {
      errors.push(`threats[${idx}].id '${t.id}' must match /T-\\d{3,4}/.`);
      return;
    }
    if (seenIds.has(id)) {
      errors.push(`threats[${idx}].id '${id}' is duplicated.`);
      return;
    }
    seenIds.add(id);

    const number = Number(t.number);
    if (!Number.isInteger(number) || number < 1 || number > MAX_THREATS) {
      errors.push(
        `threats[${idx}].number must be an integer in [1..${MAX_THREATS}] - got ${t.number}.`,
      );
      return;
    }
    if (seenNumbers.has(number)) {
      errors.push(`threats[${idx}].number ${number} is duplicated.`);
      return;
    }
    seenNumbers.add(number);

    const phaseId = safeString(t.phaseId, 50);
    if (!ALLOWED_PHASES.has(phaseId)) {
      errors.push(
        `threats[${idx}].phaseId '${t.phaseId}' must be one of ${[...ALLOWED_PHASES].join(', ')}.`,
      );
      return;
    }
    const riskType = safeString(t.riskType, 10);
    if (!ALLOWED_RISKTYPES.has(riskType)) {
      errors.push(
        `threats[${idx}].riskType '${t.riskType}' must be one of ${[...ALLOWED_RISKTYPES].join(', ')}.`,
      );
      return;
    }

    const nameKey = safeString(t.nameKey, 200);
    const descKey = safeString(t.descKey, 200);
    if (!nameKey) {
      errors.push(`threats[${idx}].nameKey is required.`);
      return;
    }
    if (!descKey) {
      errors.push(`threats[${idx}].descKey is required.`);
      return;
    }

    let recommendedMitigations = [];
    if (Array.isArray(t.recommendedMitigations)) {
      if (!maxSize(t.recommendedMitigations, MAX_MITIGATIONS)) {
        warnings.push(`threats[${idx}].recommendedMitigations truncated to ${MAX_MITIGATIONS}.`);
      }
      recommendedMitigations = t.recommendedMitigations
        .slice(0, MAX_MITIGATIONS)
        .map((m, mIdx) => {
          if (!isPlainObject(m)) {
            warnings.push(
              `threats[${idx}].recommendedMitigations[${mIdx}] is not a valid mitigation - dropped.`,
            );
            return null;
          }
          const labelKey = safeString(m.labelKey, 200);
          const label = safeString(m.label, 400);
          if (!labelKey && !label) {
            warnings.push(
              `threats[${idx}].recommendedMitigations[${mIdx}] has no labelKey/label - dropped.`,
            );
            return null;
          }
          return {
            ...m,
            id: safeString(m.id, 80) || `${id}.mit.${mIdx + 1}`,
            labelKey: labelKey || `${id}.mit.${mIdx + 1}`,
            label,
            title: safeString(firstString(m.title, label), 400),
          };
        })
        .filter(Boolean);
    }

    let mappings = {};
    if (isPlainObject(t.mappings)) {
      for (const [fw, arr] of Object.entries(t.mappings)) {
        if (!KNOWN_FRAMEWORKS.has(fw)) {
          warnings.push(`threats[${idx}].mappings.${fw} is not a recognised framework.`);
        }
        if (!Array.isArray(arr)) {
          warnings.push(`threats[${idx}].mappings.${fw} should be an array - dropped.`);
          continue;
        }
        if (!maxSize(arr, MAX_MAPPING_ENTRIES)) {
          warnings.push(`threats[${idx}].mappings.${fw} truncated to ${MAX_MAPPING_ENTRIES}.`);
        }
        mappings[fw] = arr
          .slice(0, MAX_MAPPING_ENTRIES)
          .map((s) => safeString(s, 400))
          .filter(Boolean);
      }
    }

    cleanedThreats.push({
      ...t,
      id,
      number,
      phaseId,
      riskType,
      nameKey,
      name: safeString(t.name, 300),
      descKey,
      description: safeString(t.description, 3000),
      desc: safeString(t.desc || t.description, 3000),
      phase: safeString(canonicalPhaseLabel(firstString(t.phase, t.phaseLabel), phaseId), 120),
      phaseLabel: safeString(canonicalPhaseLabel(firstString(t.phaseLabel, t.phase), phaseId), 120),
      riskTypeLabel: safeString(t.riskTypeLabel || RISK_TYPE_LABELS[riskType], 80),
      recommendedMitigations,
      mit: recommendedMitigations.map((m) => m.label || m.labelKey),
      mappings,
    });
  });

  if (cleanedThreats.length === 0 && errors.length === 0) {
    errors.push('No valid threats remained after validation.');
  }

  if (builtIn) errors.push(...validateBuiltInCatalogIdentity(raw));
  const v3 = validateCatalogSchemaV3Fields(cleanedThreats, { builtIn });
  errors.push(...v3.errors);
  warnings.push(...v3.warnings);

  if (strict && warnings.length > 0) {
    errors.push(...warnings.map((w) => `strict: ${w}`));
  }

  const ok = errors.length === 0;
  const value = ok
    ? {
        ...catalog,
        schemaVersion:
          typeof schemaVersion === 'number'
            ? schemaVersion
            : Number.parseFloat(schemaVersion) || 2.1,
        name: safeString(catalog.name, 200),
        version: safeString(catalog.version, 50),
        description: safeString(catalog.description, 2000),
        threats: cleanedThreats,
      }
    : null;

  return { ok, value, errors, warnings };
}
