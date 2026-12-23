/**
 * @file src/portfolio/systems-store.js
 * @module portfolio/systems-store
 *
 * Persistence of the AI inventory. The cells live in the repository document
 * `__systems__` of the portfolio namespace:
 *
 *   - KEY_SYSTEMS:                  list of every AISystem object
 *                                   (contract: contracts/ai-system.v1.schema.json)
 *   - KEY_SYSTEM_LINKS:             map { projectId: systemId } that links
 *                                   assessments to systems
 *   - KEY_SYSTEM_MERGE_SUGGESTIONS: persisted deduplication suggestions
 *
 * Contract:
 *   1. This module reads and writes only portfolio cells.
 *   2. Every write path validates against the AISystem contract v1
 *      (ai-system-validate.js); invalid objects never reach the store.
 *   3. Reads come from the synchronous mirror of the repository store; every
 *      exported mutation runs once as a buffered portfolio transaction (one
 *      commit, CAS on the document revision) and returns a promise.
 */

import {
  KEY_SYSTEMS,
  KEY_SYSTEM_LINKS,
  KEY_SYSTEM_MERGE_SUGGESTIONS,
} from './constants.js';
import {
  validateAiSystem,
  AI_SYSTEM_SCHEMA_VERSION,
  normalizeOwnershipRole,
} from './ai-system-validate.js';
import { randomUuidV4 } from '../utils/random-uuid.js';
import { getProject, assertSingleWriterOwnership } from './projects-store.js';
import { computeReviewDueState } from './governing-assessment.js';
import {
  capturePortfolioCell,
  currentPortfolioTransaction,
  inPortfolioTransaction,
  readPortfolioCell,
  transactPortfolioCells,
} from './portfolio-repository-store.js';

/**
 * Run `mutation` as one portfolio transaction; inside a running transaction
 * (the mutation itself, or a caller that composes several) the mutation
 * runs directly and buffers its writes.
 */
function repositoryMutation(mutation) {
  if (!inPortfolioTransaction()) return transactPortfolioCells(() => mutation());
  return null;
}

// ── Low-level helpers (defensive against JSON failures) ─────────────────────

function readJson(key, fallback) {
  const raw = readPortfolioCell(key);
  if (raw == null || raw === '') return fallback;
  try {
    return JSON.parse(raw);
  } catch (err) {
    console.warn(`[portfolio] readJson(${key}) failed:`, err);
    return fallback;
  }
}

/** Buffer one cell; outside a portfolio transaction nothing is written. */
function writeJson(key, value) {
  return writeCellsAtomic([{ key, value }]);
}

function readJsonForMutation(key, fallback, validate) {
  const cell = capturePortfolioCell(key);
  if (!cell.ok) return { ok: false, reason: 'storage-read-failed', key };
  const { raw } = cell;
  if (raw == null) return { ok: true, raw: null, value: fallback };
  if (raw === '') return { ok: false, reason: 'storage-json-invalid', key, raw };
  let value;
  try {
    value = JSON.parse(raw);
  } catch (error) {
    return { ok: false, reason: 'storage-json-invalid', key, raw, error };
  }
  if (!validate(value)) return { ok: false, reason: 'storage-shape-invalid', key, raw };
  return { ok: true, raw, value };
}

const isArray = (value) => Array.isArray(value);
const isObjectMap = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);

function readSystemsForMutation() {
  const read = readJsonForMutation(KEY_SYSTEMS, [], isArray);
  if (!read.ok) return read;
  const ids = new Set();
  for (const entry of read.value) {
    const verdict = validateAiSystem(entry);
    if (!verdict.ok) {
      return {
        ok: false,
        reason: 'systems-authority-entry-invalid',
        key: KEY_SYSTEMS,
        detail: verdict.errors.join('; '),
      };
    }
    if (ids.has(entry.id)) {
      return {
        ok: false,
        reason: 'systems-authority-duplicate-id',
        key: KEY_SYSTEMS,
        detail: entry.id,
      };
    }
    ids.add(entry.id);
  }
  return read;
}

function readLinksForMutation() {
  const read = readJsonForMutation(KEY_SYSTEM_LINKS, {}, isObjectMap);
  if (!read.ok) return read;
  for (const [projectId, systemId] of Object.entries(read.value)) {
    if (!projectId || typeof systemId !== 'string' || !systemId) {
      return { ok: false, reason: 'system-links-authority-entry-invalid', key: KEY_SYSTEM_LINKS };
    }
  }
  return read;
}

function readSuggestionsForMutation() {
  const read = readJsonForMutation(KEY_SYSTEM_MERGE_SUGGESTIONS, [], isArray);
  if (!read.ok) return read;
  const ids = new Set();
  for (const entry of read.value) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      Array.isArray(entry) ||
      typeof entry.id !== 'string' ||
      !entry.id ||
      ids.has(entry.id) ||
      typeof entry.keepId !== 'string' ||
      !entry.keepId ||
      typeof entry.dropId !== 'string' ||
      !entry.dropId ||
      entry.keepId === entry.dropId ||
      !['appId', 'name'].includes(entry.reason)
    ) {
      return {
        ok: false,
        reason: ids.has(entry?.id)
          ? 'system-suggestions-authority-duplicate-id'
          : 'system-suggestions-authority-entry-invalid',
        key: KEY_SYSTEM_MERGE_SUGGESTIONS,
      };
    }
    ids.add(entry.id);
  }
  return read;
}

function validateRelatedAuthority(systems, links, suggestions = null) {
  const ids = new Set(systems.map((entry) => entry.id));
  for (const systemId of Object.values(links)) {
    if (!ids.has(systemId)) return { ok: false, reason: 'system-links-authority-orphan' };
  }
  if (suggestions) {
    for (const entry of suggestions) {
      if (!ids.has(entry.keepId) || !ids.has(entry.dropId)) {
        return { ok: false, reason: 'system-suggestions-authority-orphan' };
      }
    }
  }
  return { ok: true };
}

/**
 * Buffer one or more JSON cells in the running portfolio transaction after
 * the ownership check. The transaction commits every cell of the mutation at
 * once; a refused commit leaves the mirror (and thus every read) unchanged.
 */
function writeCellsAtomic(cells) {
  const owner = assertSingleWriterOwnership();
  if (!owner.ok) return owner;
  const prepared = [];
  try {
    for (const cell of cells) {
      prepared.push({ key: cell.key, raw: JSON.stringify(cell.value) });
    }
  } catch (error) {
    return { ok: false, reason: 'storage-serialization-failed', error };
  }
  const tx = currentPortfolioTransaction();
  if (!tx) return { ok: false, reason: 'portfolio-transaction-required' };
  for (const cell of prepared) tx.write(cell.key, cell.raw);
  return { ok: true, buffered: true };
}

// UUID v4 also outside a secure context (plain http has no randomUUID):
// crypto.getRandomValues, never Math.random or a timestamp.
// Callers still name a kind prefix ('s', 'ms'); UUIDs carry none.
function makeId() {
  return randomUuidV4();
}

function nowIso() {
  return new Date().toISOString();
}

function rawSystems() {
  const arr = readJson(KEY_SYSTEMS, []);
  return Array.isArray(arr) ? arr : [];
}

function rawLinks() {
  const map = readJson(KEY_SYSTEM_LINKS, {});
  return map !== null && typeof map === 'object' && !Array.isArray(map) ? map : {};
}

function rawSuggestions() {
  const arr = readJson(KEY_SYSTEM_MERGE_SUGGESTIONS, []);
  return Array.isArray(arr) ? arr : [];
}

function byNameAsc(a, b) {
  return (
    String(a?.name || '').localeCompare(String(b?.name || ''), undefined, {
      sensitivity: 'base',
      numeric: true,
    }) || String(a?.id || '').localeCompare(String(b?.id || ''))
  );
}

// ── System CRUD ─────────────────────────────────────────────────────────────

/**
 * Every system, sorted by name ascending.
 * @returns {Array<object>} AISystem[]
 */
export function listSystems() {
  return rawSystems().slice().sort(byNameAsc);
}

/**
 * One system (or null).
 * @param {string} id
 * @returns {object | null}
 */
export function getSystem(id) {
  return rawSystems().find((s) => s.id === id) || null;
}

/**
 * Normalised ownership of a system (every role as { name, email? } or null,
 * never a plain string): basis of the governance snapshot when an assessment
 * is created and of the owner defaults when measures are created.
 * @param {object|null} system
 * @returns {{ businessOwner: object|null, technicalOwner: object|null, riskOwner: object|null }}
 */
export function getSystemOwnership(system) {
  const ownership = system && typeof system === 'object' ? system.ownership || {} : {};
  return {
    businessOwner: normalizeOwnershipRole(ownership.businessOwner),
    technicalOwner: normalizeOwnershipRole(ownership.technicalOwner),
    riskOwner: normalizeOwnershipRole(ownership.riskOwner),
  };
}

/**
 * Number of systems in the inventory (including 'retired').
 * @returns {number}
 */
export function countSystems() {
  return rawSystems().length;
}

/**
 * Create a system. Fills schemaVersion/id/createdAt/updatedAt and validates
 * against the contract.
 *
 * @param {object} partial contract-conforming partial (at least name)
 * @returns {{ ok: true, system: object } | { ok: false, error: 'invalid'|'storage', detail?: string }}
 */
export function createSystem(partial = {}) {
  const inRepository = repositoryMutation(() => createSystem(partial));
  if (inRepository) return inRepository;
  const current = readSystemsForMutation();
  if (!current.ok) {
    return { ok: false, error: 'storage', detail: current.reason };
  }
  const system = {
    ...partial,
    schemaVersion: AI_SYSTEM_SCHEMA_VERSION,
    id: typeof partial.id === 'string' && partial.id ? partial.id : makeId('s'),
    createdAt:
      typeof partial.createdAt === 'string' && partial.createdAt ? partial.createdAt : nowIso(),
    updatedAt:
      typeof partial.updatedAt === 'string' && partial.updatedAt ? partial.updatedAt : nowIso(),
  };

  const verdict = validateAiSystem(system);
  if (!verdict.ok) {
    return { ok: false, error: 'invalid', detail: verdict.errors.join('; ') };
  }
  if (current.value.some((entry) => entry?.id === system.id)) {
    return { ok: false, error: 'invalid', detail: `id: duplicate "${system.id}"` };
  }

  const all = current.value.slice();
  all.push(system);
  const write = writeCellsAtomic([{ key: KEY_SYSTEMS, value: all }]);
  if (!write.ok) return { ok: false, error: 'storage', detail: String(write.error) };
  return { ok: true, system };
}

/**
 * Patch a system; id/schemaVersion/createdAt are immutable, updatedAt is set
 * automatically. Every patch is fully validated.
 *
 * @param {string} id
 * @param {object} patch
 * @returns {{ ok: true, system: object } | { ok: false, error: 'not-found'|'invalid'|'storage', detail?: string }}
 */
export function updateSystem(id, patch = {}) {
  const inRepository = repositoryMutation(() => updateSystem(id, patch));
  if (inRepository) return inRepository;
  const currentRead = readSystemsForMutation();
  if (!currentRead.ok) {
    return { ok: false, error: 'storage', detail: currentRead.reason };
  }
  const all = currentRead.value.slice();
  const idx = all.findIndex((s) => s.id === id);
  if (idx < 0) return { ok: false, error: 'not-found', detail: `id: unknown "${id}"` };

  const current = all[idx];
  const next = {
    ...current,
    ...patch,
    schemaVersion: AI_SYSTEM_SCHEMA_VERSION,
    id: current.id,
    createdAt: current.createdAt,
    updatedAt: nowIso(),
  };

  const verdict = validateAiSystem(next);
  if (!verdict.ok) {
    return { ok: false, error: 'invalid', detail: verdict.errors.join('; ') };
  }

  all[idx] = next;
  const write = writeCellsAtomic([{ key: KEY_SYSTEMS, value: all }]);
  if (!write.ok) return { ok: false, error: 'storage', detail: String(write.error) };
  return { ok: true, system: next };
}

/**
 * Delete a system together with every project link to it and every merge
 * suggestion that references it. Irreversible.
 *
 * @param {string} id
 * @returns {{ ok: boolean }}
 */
export function deleteSystem(id) {
  const inRepository = repositoryMutation(() => deleteSystem(id));
  if (inRepository) return inRepository;
  const systemsRead = readSystemsForMutation();
  const linksRead = readLinksForMutation();
  const suggestionsRead = readSuggestionsForMutation();
  if (!systemsRead.ok || !linksRead.ok || !suggestionsRead.ok) {
    return {
      ok: false,
      error: 'storage',
      detail:
        systemsRead.reason || linksRead.reason || suggestionsRead.reason || 'storage-read-failed',
    };
  }
  const authority = validateRelatedAuthority(
    systemsRead.value,
    linksRead.value,
    suggestionsRead.value,
  );
  if (!authority.ok) return { ok: false, error: 'storage', detail: authority.reason };
  const all = systemsRead.value;
  const next = all.filter((s) => s.id !== id);
  if (next.length === all.length) return { ok: false };

  const links = { ...linksRead.value };
  for (const [projectId, systemId] of Object.entries(links)) {
    if (systemId === id) {
      delete links[projectId];
    }
  }

  const suggestions = suggestionsRead.value;
  const keptSuggestions = suggestions.filter((s) => s.keepId !== id && s.dropId !== id);
  const write = writeCellsAtomic([
    { key: KEY_SYSTEMS, value: next },
    { key: KEY_SYSTEM_LINKS, value: links },
    {
      key: KEY_SYSTEM_MERGE_SUGGESTIONS,
      value: keptSuggestions,
    },
  ]);
  if (!write.ok) return { ok: false, error: 'storage', detail: write.reason };
  return { ok: true };
}

// ── Project links ───────────────────────────────────────────────────────────

/**
 * Link a project (assessment) to a system. A project belongs to exactly one
 * system; a second call moves it.
 *
 * @param {string} projectId
 * @param {string} systemId
 * @returns {{ ok: boolean, detail?: string }}
 */
export function linkProjectToSystem(projectId, systemId) {
  const inRepository = repositoryMutation(() => linkProjectToSystem(projectId, systemId));
  if (inRepository) return inRepository;
  if (typeof projectId !== 'string' || !projectId) {
    return { ok: false, detail: 'projectId: required' };
  }
  const systemsRead = readSystemsForMutation();
  const linksRead = readLinksForMutation();
  if (!systemsRead.ok || !linksRead.ok) {
    return { ok: false, detail: systemsRead.reason || linksRead.reason };
  }
  const authority = validateRelatedAuthority(systemsRead.value, linksRead.value);
  if (!authority.ok) return { ok: false, detail: authority.reason };
  if (!systemsRead.value.some((entry) => entry?.id === systemId)) {
    return { ok: false, detail: `systemId: unknown "${systemId}"` };
  }
  const links = { ...linksRead.value };
  links[projectId] = systemId;
  const write = writeCellsAtomic([
    { key: KEY_SYSTEM_LINKS, value: links },
  ]);
  return { ok: write.ok };
}

/**
 * Remove the system link of a project.
 * @param {string} projectId
 * @returns {{ ok: boolean }}
 */
export function unlinkProject(projectId) {
  const inRepository = repositoryMutation(() => unlinkProject(projectId));
  if (inRepository) return inRepository;
  const systemsRead = readSystemsForMutation();
  const linksRead = readLinksForMutation();
  if (!systemsRead.ok || !linksRead.ok) {
    return { ok: false, detail: systemsRead.reason || linksRead.reason };
  }
  const authority = validateRelatedAuthority(systemsRead.value, linksRead.value);
  if (!authority.ok) return { ok: false, detail: authority.reason };
  const links = { ...linksRead.value };
  if (!(projectId in links)) return { ok: false };
  delete links[projectId];
  const write = writeCellsAtomic([
    { key: KEY_SYSTEM_LINKS, value: links },
  ]);
  return { ok: write.ok };
}

/**
 * System id a project is linked to (or null).
 * @param {string} projectId
 * @returns {string | null}
 */
export function systemIdForProject(projectId) {
  const links = rawLinks();
  const systemId = links[projectId];
  return typeof systemId === 'string' && systemId ? systemId : null;
}

/**
 * Every project id linked to a system.
 * @param {string} systemId
 * @returns {string[]}
 */
export function projectIdsForSystem(systemId) {
  const out = [];
  for (const [projectId, sid] of Object.entries(rawLinks())) {
    if (sid === systemId) out.push(projectId);
  }
  return out;
}

// ── Inventory overview with freshness ───────────────────────────────────────

function toTime(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  const parsed = Date.parse(String(value || ''));
  return Number.isNaN(parsed) ? Date.now() : parsed;
}

/**
 * Freshness: interval = system.reviewIntervalMonths (default 12 months) from
 * the freshness anchor of the governing assessment. A thin wrapper around the
 * one canonical computation in governing-assessment.js::computeReviewDueState
 * (UTC month addition, 80 %/100 % thresholds, constants). The anchor is
 * `lastReviewedAt ?? updatedAt`; project metadata carries only `updatedAt`.
 *
 * @param {object} system
 * @param {object | null} latest assessment/project metadata (anchor) or null
 * @param {number} nowMs time source (epoch ms)
 * @returns {'fresh'|'dueSoon'|'overdue'|'never'}
 */
export function computeFreshness(system, latest, nowMs) {
  return computeReviewDueState(system, latest, nowMs).state;
}

/**
 * Inventory overview: per system the linked projects (metadata only), the
 * most recent project (max updatedAt) and the freshness state.
 *
 * @param {Date | number | string} [now] injectable time source
 *   (default: current system time) for deterministic tests
 * @returns {Array<{ system: object, projects: object[], latest: object|null, freshness: 'fresh'|'dueSoon'|'overdue'|'never' }>}
 */
export function systemsOverview(now = Date.now()) {
  const nowMs = toTime(now);
  return listSystems().map((system) => {
    const projects = projectIdsForSystem(system.id)
      .map((projectId) => getProject(projectId))
      .filter((p) => p !== null);
    let latest = null;
    for (const p of projects) {
      const t = Date.parse(String(p.updatedAt || ''));
      if (Number.isNaN(t)) continue;
      const latestT = latest ? Date.parse(String(latest.updatedAt || '')) : NaN;
      if (!latest || Number.isNaN(latestT) || t > latestT) latest = p;
    }
    return {
      system,
      projects,
      latest,
      freshness: computeFreshness(system, latest, nowMs),
    };
  });
}

// ── Merge suggestions (persisted until confirmed or dismissed) ─────────────

/**
 * @typedef {Object} MergeSuggestion
 * @property {string} id
 * @property {string} keepId system that stays
 * @property {string} dropId system that would be merged into keepId
 * @property {'appId'|'name'} reason match reason (exact appId > normalised name)
 * @property {string} detail human-readable finding (e.g. the matched value)
 */

/**
 * Every open merge suggestion. Suggestions whose systems were deleted are
 * filtered out (and dropped from storage inside a portfolio transaction).
 * @returns {MergeSuggestion[]}
 */
export function listMergeSuggestions() {
  const suggestions = rawSuggestions();
  const valid = suggestions.filter((s) => getSystem(s?.keepId) && getSystem(s?.dropId));
  if (valid.length !== suggestions.length) {
    writeJson(KEY_SYSTEM_MERGE_SUGGESTIONS, valid);
  }
  return valid.map((s) => ({ ...s }));
}

/**
 * Confirm a merge suggestion: runs mergeSystems(keepId, dropId) and removes
 * the suggestion.
 * @param {string} suggestionId
 * @returns {{ ok: boolean, detail?: string }}
 */
export function confirmMerge(suggestionId) {
  const inRepository = repositoryMutation(() => confirmMerge(suggestionId));
  if (inRepository) return inRepository;
  const read = readSuggestionsForMutation();
  if (!read.ok) return { ok: false, detail: read.reason };
  const suggestion = read.value.find((s) => s?.id === suggestionId) || null;
  if (!suggestion) return { ok: false, detail: 'suggestion: unknown' };
  const merged = mergeSystems(suggestion.keepId, suggestion.dropId);
  if (!merged.ok) return merged;
  // mergeSystems() deletes dropId and with it every suggestion that
  // references the merged system, this one included.
  return { ok: true };
}

/**
 * Dismiss a merge suggestion without touching any system.
 * @param {string} suggestionId
 * @returns {{ ok: boolean }}
 */
export function dismissMergeSuggestion(suggestionId) {
  const inRepository = repositoryMutation(() => dismissMergeSuggestion(suggestionId));
  if (inRepository) return inRepository;
  const read = readSuggestionsForMutation();
  if (!read.ok) return { ok: false, detail: read.reason };
  const suggestions = read.value;
  const next = suggestions.filter((s) => s?.id !== suggestionId);
  if (next.length === suggestions.length) return { ok: false };
  const write = writeCellsAtomic([
    { key: KEY_SYSTEM_MERGE_SUGGESTIONS, value: next },
  ]);
  return { ok: write.ok };
}

function unionTags(keep, drop) {
  const out = [];
  for (const tag of [...(keep || []), ...(drop || [])]) {
    if (typeof tag !== 'string' || !tag) continue;
    if (!out.includes(tag)) out.push(tag);
  }
  return out.slice(0, 32);
}

function unionExternalRefs(keep, drop) {
  const a = keep || {};
  const b = drop || {};
  const merged = {};
  for (const field of ['appId', 'grcRefId', 'cmdbCiSysId', 'cmdbCiName']) {
    const value = a[field] !== undefined && a[field] !== '' ? a[field] : b[field];
    if (value !== undefined && value !== '') merged[field] = value;
  }
  const other = [];
  const seen = new Set();
  for (const entry of [
    ...(Array.isArray(a.other) ? a.other : []),
    ...(Array.isArray(b.other) ? b.other : []),
  ]) {
    if (!entry || typeof entry !== 'object') continue;
    // Collision-free dedupe token: a JSON-encoded tuple (label and id may
    // contain any character, a string separator could collide).
    const token = JSON.stringify([entry.label, entry.id]);
    if (seen.has(token)) continue;
    seen.add(token);
    other.push(entry);
  }
  if (other.length > 0) merged.other = other.slice(0, 16);
  return Object.keys(merged).length > 0 ? merged : undefined;
}

/**
 * Merge two systems: projects of dropId move to keepId, externalRefs and tags
 * are united (values of keepId win on conflicts), dropId is deleted. Only
 * called from user-confirmed paths (confirmMerge or an explicit UI action),
 * never silently.
 *
 * @param {string} keepId
 * @param {string} dropId
 * @returns {{ ok: boolean, detail?: string }}
 */
export function mergeSystems(keepId, dropId) {
  const inRepository = repositoryMutation(() => mergeSystems(keepId, dropId));
  if (inRepository) return inRepository;
  if (keepId === dropId) return { ok: false, detail: 'merge: keepId equals dropId' };
  const systemsRead = readSystemsForMutation();
  const linksRead = readLinksForMutation();
  const suggestionsRead = readSuggestionsForMutation();
  if (!systemsRead.ok || !linksRead.ok || !suggestionsRead.ok) {
    return {
      ok: false,
      detail: systemsRead.reason || linksRead.reason || suggestionsRead.reason,
    };
  }
  const authority = validateRelatedAuthority(
    systemsRead.value,
    linksRead.value,
    suggestionsRead.value,
  );
  if (!authority.ok) return { ok: false, detail: authority.reason };
  const keep = systemsRead.value.find((entry) => entry?.id === keepId) || null;
  const drop = systemsRead.value.find((entry) => entry?.id === dropId) || null;
  if (!keep || !drop) return { ok: false, detail: 'merge: unknown system id' };

  const patch = {};
  const tags = unionTags(keep.tags, drop.tags);
  if (tags.length > 0) patch.tags = tags;
  const externalRefs = unionExternalRefs(keep.externalRefs, drop.externalRefs);
  if (externalRefs) patch.externalRefs = externalRefs;

  const mergedKeep = {
    ...keep,
    ...patch,
    schemaVersion: AI_SYSTEM_SCHEMA_VERSION,
    id: keep.id,
    createdAt: keep.createdAt,
    updatedAt: nowIso(),
  };
  const verdict = validateAiSystem(mergedKeep);
  if (!verdict.ok) return { ok: false, detail: verdict.errors.join('; ') };

  const systems = systemsRead.value
    .filter((entry) => entry?.id !== dropId)
    .map((entry) => (entry?.id === keepId ? mergedKeep : entry));
  const links = { ...linksRead.value };
  for (const [projectId, systemId] of Object.entries(links)) {
    if (systemId === dropId) links[projectId] = keepId;
  }
  const suggestions = suggestionsRead.value.filter(
    (entry) => entry?.keepId !== dropId && entry?.dropId !== dropId,
  );
  const written = writeCellsAtomic([
    { key: KEY_SYSTEMS, value: systems },
    { key: KEY_SYSTEM_LINKS, value: links },
    {
      key: KEY_SYSTEM_MERGE_SUGGESTIONS,
      value: suggestions,
    },
  ]);
  if (!written.ok) return { ok: false, detail: written.reason };
  return { ok: true };
}
