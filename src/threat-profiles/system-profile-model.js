/**
 * @file threat-profiles/system-profile-model.js
 *
 * DOM-free model of the guided system profile (step 1) and the threat
 * recommendation derived from it (step 2).
 *
 * The profile has five questions (axes): architecture, purpose, users and
 * affected persons, role of the organisation and deployment phase. The
 * recommendation rules live in src/data/threats/system-profile-rules.json,
 * a versioned source file keyed by the stable threat IDs of the release
 * catalogue (src/data/threats/catalog.json). Rule semantics:
 *
 *   - Architecture: each option lists the threats it recommends and the
 *     threats that are not relevant for it; every other active threat is
 *     optional. With several architectures the strongest level wins
 *     (recommended > optional > not relevant). Some architectures imply
 *     another one (a coding agent is also a tool-using agent).
 *   - Purpose, users and role: each option lists threats it raises to
 *     "recommended". User groups can additionally mark threats whose possible
 *     severity increases.
 *   - Deployment phase: no influence on the recommendation; it only feeds the
 *     derived step-1 field "deployment phase".
 *
 * Without any answer on the first four axes there is no recommendation.
 *
 * The step-1 fields (system type, user group, deployment phase) are not
 * edited directly. They are derived from the profile (deriveStep1Fields)
 * and feed exports, reports and the portfolio.
 */

import RULES from '../data/threats/system-profile-rules.json' with { type: 'json' };
import { purposesWithoutAnswer } from './ai-act-purposes.js';

export const SYSTEM_PROFILE_SCHEMA_VERSION = 1;
export const SYSTEM_PROFILE_RULES = RULES;
export const SYSTEM_PROFILE_RULES_VERSION = RULES.version;

/** The five questions in their order. */
export const PROFILE_AXES = Object.freeze(['arch', 'purpose', 'users', 'roles', 'phase']);
/** Axes that drive the recommendation (the phase does not). */
export const RECOMMENDATION_AXES = Object.freeze(['arch', 'purpose', 'users', 'roles']);

export const LEVELS = Object.freeze({
  RECOMMENDED: 'recommended',
  OPTIONAL: 'optional',
  NOT_RELEVANT: 'notRelevant',
});
const LEVEL_RANK = Object.freeze({ notRelevant: 0, optional: 1, recommended: 2 });

export const ORIGINS = Object.freeze({ USER: 'user' });

const OPTIONS = Object.freeze(
  Object.fromEntries(
    PROFILE_AXES.map((axis) => [axis, Object.freeze((RULES.axes[axis] || []).slice())]),
  ),
);
const OPTION_BY_ID = Object.freeze(
  Object.fromEntries(
    PROFILE_AXES.map((axis) => [axis, new Map(OPTIONS[axis].map((opt) => [opt.id, opt]))]),
  ),
);
const ARCH_SETS = new Map(
  OPTIONS.arch.map((opt) => [
    opt.id,
    { recommended: new Set(opt.recommended || []), notRelevant: new Set(opt.notRelevant || []) },
  ]),
);

/** Options of one axis in display order. */
export function optionsFor(axis) {
  return OPTIONS[axis] || [];
}

export function optionById(axis, id) {
  return OPTION_BY_ID[axis]?.get(id) || null;
}

// ── Profile shape ──────────────────────────────────────────────────────────

export function emptySystemProfile() {
  return {
    schemaVersion: SYSTEM_PROFILE_SCHEMA_VERSION,
    rulesVersion: SYSTEM_PROFILE_RULES_VERSION,
    arch: [],
    purpose: [],
    users: [],
    roles: [],
    phase: [],
    origin: ORIGINS.USER,
  };
}

/**
 * Normalise a stored profile: known option IDs only, in rule order, no
 * duplicates. Returns null for anything that is not a profile object.
 */
export function normalizeSystemProfile(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const profile = emptySystemProfile();
  for (const axis of PROFILE_AXES) {
    const wanted = new Set(Array.isArray(raw[axis]) ? raw[axis].map(String) : []);
    profile[axis] = OPTIONS[axis].map((opt) => opt.id).filter((id) => wanted.has(id));
  }
  return profile;
}

export function isSameProfile(a, b) {
  return JSON.stringify(normalizeSystemProfile(a)) === JSON.stringify(normalizeSystemProfile(b));
}

/** True when at least one recommendation axis is answered. */
export function hasProfileSelection(profile) {
  const p = normalizeSystemProfile(profile);
  return Boolean(p && RECOMMENDATION_AXES.some((axis) => p[axis].length > 0));
}

export function answeredCount(profile) {
  const p = normalizeSystemProfile(profile) || emptySystemProfile();
  return PROFILE_AXES.filter((axis) => p[axis].length > 0).length;
}

/** Selected architectures plus the ones they imply. */
export function effectiveArch(profile) {
  const p = normalizeSystemProfile(profile) || emptySystemProfile();
  const out = new Set(p.arch);
  for (const id of p.arch)
    for (const implied of optionById('arch', id)?.implies || []) out.add(implied);
  return OPTIONS.arch.map((opt) => opt.id).filter((id) => out.has(id));
}

/** Architectures that are only included because another one implies them. */
export function impliedArch(profile) {
  const p = normalizeSystemProfile(profile) || emptySystemProfile();
  return effectiveArch(p).filter((id) => !p.arch.includes(id));
}

// ── Recommendation ─────────────────────────────────────────────────────────

/**
 * Recommendation of one threat for a profile.
 *
 * @returns {{level: string|null, reasons: Array<{axis:string, option:string, level:string}>, higherSeverity: boolean}}
 *   level is null without a profile and for threats the rules do not know
 *   (custom threats).
 */
export function recommendationFor(threatId, profile) {
  const p = normalizeSystemProfile(profile);
  if (!p || !hasProfileSelection(p) || !isKnownThreat(threatId)) {
    return { level: null, reasons: [], higherSeverity: false };
  }
  const reasons = [];
  const arch = effectiveArch(p);
  let level = arch.length ? LEVELS.NOT_RELEVANT : LEVELS.OPTIONAL;
  for (const id of arch) {
    const sets = ARCH_SETS.get(id);
    const lv = sets.recommended.has(threatId)
      ? LEVELS.RECOMMENDED
      : sets.notRelevant.has(threatId)
        ? LEVELS.NOT_RELEVANT
        : LEVELS.OPTIONAL;
    if (LEVEL_RANK[lv] > LEVEL_RANK[level]) level = lv;
    if (lv !== LEVELS.NOT_RELEVANT) reasons.push({ axis: 'arch', option: id, level: lv });
  }
  const raise = (axis, option) => {
    level = LEVELS.RECOMMENDED;
    reasons.push({ axis, option, level: LEVELS.RECOMMENDED });
  };
  for (const axis of ['purpose', 'users', 'roles']) {
    for (const id of p[axis]) {
      if ((optionById(axis, id)?.recommended || []).includes(threatId)) raise(axis, id);
    }
  }
  const higherSeverity = p.users.some((id) =>
    (optionById('users', id)?.higherSeverity || []).includes(threatId),
  );
  return { level, reasons, higherSeverity };
}

/** Counts per level over the given threat IDs. */
export function recommendationCounts(threatIds, profile) {
  const counts = { recommended: 0, optional: 0, notRelevant: 0, higherSeverity: 0 };
  for (const id of threatIds) {
    const rec = recommendationFor(id, profile);
    if (rec.level) counts[rec.level] += 1;
    if (rec.higherSeverity) counts.higherSeverity += 1;
  }
  return counts;
}

// Catalogue threats carry stable IDs (T-001); a catalogue threat no rule names
// is optional for every architecture. Custom threats have no stable catalogue
// ID and therefore no recommendation.
function isKnownThreat(threatId) {
  return /^T-\d{3,}$/.test(String(threatId || ''));
}

/** Every threat ID referenced anywhere in the rules (for integrity tests). */
export function referencedThreatIds() {
  const ids = new Set();
  for (const axis of PROFILE_AXES) {
    for (const opt of OPTIONS[axis]) {
      for (const key of ['recommended', 'notRelevant', 'higherSeverity']) {
        for (const id of opt[key] || []) ids.add(id);
      }
    }
  }
  return [...ids].sort();
}

// ── Step-1 fields ──────────────────────────────────────────────────────────

/** Step-1 system type keys (index.html #sys-type-<key>) and stored values. */
export const STEP1_SYSTEM_TYPES = Object.freeze({
  'rag-internal': 'RAG Chatbot (Internal)',
  'rag-public': 'RAG Chatbot (Public)',
  'llm-api': 'LLM API Integration',
  agentic: 'Agentic AI System',
  'ml-class': 'ML Classification Model',
  'gen-image': 'Generative Image Model',
  other: 'Other',
});
const INTERNAL_USERS = new Set(['employees', 'specialists', 'developers']);
const EXTERNAL_USERS = new Set([
  'customersPublic',
  'anonymousPublic',
  'businessPartners',
  'minors',
  'vulnerable',
]);
const SYSTEM_TYPE_BY_ARCH = Object.freeze({
  llmApp: 'llm-api',
  embeddedCopilot: 'llm-api',
  toolAgent: 'agentic',
  multiAgent: 'agentic',
  codingAgent: 'agentic',
  computerUseAgent: 'agentic',
  classicMl: 'ml-class',
  perception: 'ml-class',
  modelTraining: 'ml-class',
  edgeProduct: 'ml-class',
  genMedia: 'gen-image',
  other: 'other',
});
const PHASE_ORDER = Object.freeze(['planning', 'development', 'pilot', 'production']);

/**
 * Step-1 values derived from a profile.
 *
 * - System type: from the architecture; a knowledge-based assistant (RAG) is
 *   internal or public depending on the users (internal when no external
 *   users are selected).
 * - User group: internal, external or both by the selected users; systems
 *   only when nothing but machine clients is selected.
 * - Deployment phase: the furthest selected phase.
 *
 * @returns {{systemTypeKeys: string[], systemTypes: string[], userGroup: string, deploymentPhase: string}}
 */
export function deriveStep1Fields(profile) {
  const p = normalizeSystemProfile(profile) || emptySystemProfile();
  const internal = p.users.some((u) => INTERNAL_USERS.has(u));
  const external = p.users.some((u) => EXTERNAL_USERS.has(u));
  const keys = new Set();
  for (const a of p.arch) {
    if (a === 'rag') {
      if (internal || !external) keys.add('rag-internal');
      if (external) keys.add('rag-public');
    } else if (SYSTEM_TYPE_BY_ARCH[a]) {
      keys.add(SYSTEM_TYPE_BY_ARCH[a]);
    }
  }
  let userGroup = '';
  if (internal && external) userGroup = 'both';
  else if (internal) userGroup = 'internal';
  else if (external) userGroup = 'external';
  else if (p.users.includes('machineClients')) userGroup = 'systems';
  const furthest = [...PHASE_ORDER].reverse().find((id) => p.phase.includes(id)) || '';
  const systemTypeKeys = Object.keys(STEP1_SYSTEM_TYPES).filter((key) => keys.has(key));
  return {
    systemTypeKeys,
    systemTypes: systemTypeKeys.map((key) => STEP1_SYSTEM_TYPES[key]),
    userGroup,
    deploymentPhase: furthest,
  };
}

// ── Consistency hints ──────────────────────────────────────────────────────

/**
 * Hints instead of hard locks. Each hint names a likely gap or contradiction
 * and, where there is an obvious fix, offers it as a one-click addition.
 *
 * @param {object} profile
 * @param {{euAiActRole?: string, euAiActAnswers?: object}} [context] role and answers of the EU AI Act Check
 * @returns {Array<{id:string, axis:string, params?:object, fix?:{axis?:string, value?:string, section?:string, route?:string}}>}
 *   params carry option IDs; the UI resolves them to labels.
 */
export function profileHints(profile, { euAiActRole = '', euAiActAnswers = null } = {}) {
  const p = normalizeSystemProfile(profile) || emptySystemProfile();
  const hints = [];
  const add = (id, axis, params, fix) =>
    hints.push({ id, axis, ...(params ? { params } : {}), ...(fix ? { fix } : {}) });
  const has = (axis, id) => p[axis].includes(id);
  const implied = impliedArch(p);
  if (implied.length) add('implied', 'arch', { arch: implied });
  if (p.arch.length === 1 && has('arch', 'modelTraining')) add('trainingOnly', 'arch');
  if (p.arch.length === 1 && has('arch', 'other')) add('otherOnly', 'arch');
  if (has('arch', 'embeddedCopilot') && has('roles', 'provider') && !has('roles', 'deployer')) {
    add('copilotDeployer', 'roles', null, { axis: 'roles', value: 'deployer' });
  }
  if (has('roles', 'gpaiProvider') && !has('arch', 'modelTraining')) {
    add('gpaiTraining', 'arch', null, { axis: 'arch', value: 'modelTraining' });
  }
  if (has('purpose', 'decisionSupport') && !has('users', 'affectedDecisionSubjects')) {
    add('decisionSubjects', 'users', null, { axis: 'users', value: 'affectedDecisionSubjects' });
  }
  if (
    (has('purpose', 'biometricId') || has('purpose', 'emotionRecognition')) &&
    !has('users', 'bystanders')
  ) {
    add('bystanders', 'users', null, { axis: 'users', value: 'bystanders' });
  }
  if (has('purpose', 'contentGeneration') && !has('users', 'depictedPersons')) {
    add('depicted', 'users', null, { axis: 'users', value: 'depictedPersons' });
  }
  const publicFacing = ['customersPublic', 'anonymousPublic', 'minors', 'vulnerable'].some((u) =>
    has('users', u),
  );
  if (publicFacing && !has('purpose', 'directInteraction')) {
    add('directInteraction', 'purpose', null, { axis: 'purpose', value: 'directInteraction' });
  }
  for (const group of ['minors', 'vulnerable']) {
    if (!has('users', group)) continue;
    const opt = optionById('users', group);
    add('protectedGroup', 'users', {
      group,
      raise: (opt?.recommended || []).length,
      higher: (opt?.higherSeverity || []).length,
    });
  }
  const role = optionById('roles', euAiActRole) ? euAiActRole : '';
  if (role && !has('roles', role)) {
    add(
      p.roles.length ? 'roleMismatch' : 'roleFromStep5',
      'roles',
      { role },
      { axis: 'roles', value: role },
    );
  }
  for (const purpose of purposesWithoutAnswer(p, euAiActAnswers))
    add('purposeWithoutAnswer', 'purpose', { purpose }, { route: 'kivo/einstufung' });
  if (hasProfileSelection(p) && !p.phase.length)
    add('phaseMissing', 'phase', null, { section: 'phase' });
  return hints;
}
