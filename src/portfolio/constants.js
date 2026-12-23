/**
 * @file src/portfolio/constants.js
 * @module portfolio/constants
 *
 * Single source of truth for portfolio identifiers. A plain constant
 * collection: no imports from the assessment runtime.
 *
 * Namespace convention:
 *   - `riskfant_portfolio_*` (or a scoped `riskfant_<scope>_portfolio_*`):
 *     portfolio layer (project registry, active pointer, AI inventory,
 *     control-library overlay). The assessment runtime never reads or writes
 *     these keys. Projects of one portfolio namespace never read or overwrite
 *     those of another.
 *   - other `riskfant_*` keys: project-owned assessment cells (autosave,
 *     versions, GDPR state) that belong to exactly one project document.
 *   - UI preferences such as language and dark mode stay global. They never
 *     enter a project document, otherwise switching between projects would
 *     overwrite the current user setting.
 */

import {
  GLOBAL_UI_PREFERENCE_KEYS,
  GLOBAL_NON_PROJECT_STORAGE_KEYS,
  NON_PREFIX_PROJECT_KEY_PATTERNS,
  PROJECT_SNAPSHOT_EXCLUDED_KEYS,
  isAssessmentStorageKey,
} from '../core/storage-key-policy.js';
import {
  portfolioStorageKeyPrefix,
  resolvePortfolioBrandConfig,
} from '../core/portfolio-storage-scope.js';

export {
  GLOBAL_UI_PREFERENCE_KEYS,
  GLOBAL_NON_PROJECT_STORAGE_KEYS,
  PROJECT_SNAPSHOT_EXCLUDED_KEYS,
};

// The namespace comes from core/portfolio-storage-scope.js (one resolver),
// shared with the export readers.
const PORTFOLIO_BRAND = resolvePortfolioBrandConfig();

// ── Portfolio cell keys ─────────────────────────────────────────────────────
export const KEY_PREFIX = portfolioStorageKeyPrefix(PORTFOLIO_BRAND);
export const KEY_PROJECTS = `${KEY_PREFIX}projects`;
export const KEY_ACTIVE_PROJECT = `${KEY_PREFIX}active_project`;
export const KEY_SNAPSHOT_FOR = (id) => `${KEY_PREFIX}project_${id}_snapshot`;

// AI inventory (ai-system.v1), stored in the `__systems__` document:
//   - KEY_SYSTEMS:                  JSON array of every AISystem object
//   - KEY_SYSTEM_LINKS:             JSON map { projectId: systemId }
//   - KEY_SYSTEM_MERGE_SUGGESTIONS: persisted deduplication suggestions
export const KEY_SYSTEMS = `${KEY_PREFIX}systems`;
export const KEY_SYSTEM_LINKS = `${KEY_PREFIX}system_links`;
export const KEY_SYSTEM_MERGE_SUGGESTIONS = `${KEY_PREFIX}system_merge_suggestions`;

// Control library: the default library and graph derive deterministically
// from the active catalog (not persisted). Only the curated overlay (control
// edits and mappingRationale overrides) is persisted, in the
// `__control-library__` document.
export const KEY_CONTROL_LIBRARY_OVERLAY = `${KEY_PREFIX}control_library_overlay`;

export const PORTFOLIO_STORAGE_KEY_PATTERN = /^riskfant_(?:[a-z0-9_]+_)?portfolio_/i;

export function isPortfolioStorageKey(key) {
  return typeof key === 'string' && PORTFOLIO_STORAGE_KEY_PATTERN.test(key);
}

// ── Project-owned key patterns ──────────────────────────────────────────────
// Every key whose value belongs to one project. Portfolio namespaces are
// excluded explicitly, so portfolio metadata never enters a project document.
export const PROJECT_KEY_PATTERNS = [
  /^riskfant_(?!(?:[a-z0-9_]+_)?portfolio_)/i, // every riskfant_* key except portfolio namespaces
  ...NON_PREFIX_PROJECT_KEY_PATTERNS,
];

/**
 * True when a storage key is a project-owned assessment cell (part of a
 * project document).
 * @param {string} key
 * @returns {boolean}
 */
export function isProjectStorageKey(key) {
  if (typeof key !== 'string') return false;
  if (isPortfolioStorageKey(key)) return false;
  if (GLOBAL_NON_PROJECT_STORAGE_KEYS.has(key)) return false;
  return isAssessmentStorageKey(key);
}

// Confirmed delete of a project on the repository: the lifecycle of the
// working document discards the emergency journal of that document.
export const PORTFOLIO_PROJECT_DELETED_EVENT = 'rkf:portfolio:project-deleted';

// ── Provenance tags (kept by metadata synchronisation) ──────────────────────
// Free-form tags that carry origin information instead of assessment state.
// Metadata synchronisation never overwrites them; assessment-derived badges
// are merged in the render layer (portfolio-page.js). The list holds the
// DE/EN/FR variants registered in `i18n-portfolio.js::portfolio.tags.migrated`.
export const PROVENANCE_TAG_VALUES = Object.freeze([
  'migriert', // DE
  'migrated', // EN
  'migré', // FR
]);

/**
 * Case-insensitive check whether a tag is a provenance marker. Provenance
 * markers are never removed from `project.tags` by metadata synchronisation.
 * @param {string} tag
 * @returns {boolean}
 */
export function isProvenanceTag(tag) {
  if (typeof tag !== 'string') return false;
  const low = tag.trim().toLowerCase();
  return PROVENANCE_TAG_VALUES.some((p) => p.toLowerCase() === low);
}

// ── Pack status (project row in the portfolio) ──────────────────────────────
// `UNKNOWN` covers projects without a pinned catalog version
// (project.catalogVersion missing). Missing information is never an alarm:
// no outdated badge, a neutral state instead. `INCOMPATIBLE` is a reserved
// value that no derivation produces.
export const PACK_STATUS = Object.freeze({
  CURRENT: 'current',
  OUTDATED: 'outdated',
  INCOMPATIBLE: 'incompatible',
  UNKNOWN: 'unknown',
});

/**
 * Compare the catalog version pinned on an assessment (`project.catalogVersion`,
 * see progress-extract.js::computeProjectMeta) with the bundled catalog
 * version (`getDefaultCatalog().version` from data/threats/index.js) and
 * derive the pack status for the portfolio overview.
 *
 * When either version is missing the result is `unknown` (neutral state),
 * never `outdated`. Only an explicit difference of two known versions is
 * `outdated`; equality is `current`.
 *
 * @param {string|null|undefined} storedCatalogVersion  project.catalogVersion
 * @param {string|null|undefined} bundledCatalogVersion  bundled catalog.json
 *   version (independent of a custom catalog uploaded at runtime, see
 *   getDefaultCatalog() vs. getCatalog())
 * @returns {'current'|'outdated'|'unknown'}
 */
export function derivePackStatus(storedCatalogVersion, bundledCatalogVersion) {
  const stored = typeof storedCatalogVersion === 'string' ? storedCatalogVersion.trim() : '';
  const bundled = typeof bundledCatalogVersion === 'string' ? bundledCatalogVersion.trim() : '';
  if (!stored || !bundled) return PACK_STATUS.UNKNOWN;
  return stored === bundled ? PACK_STATUS.CURRENT : PACK_STATUS.OUTDATED;
}
