/**
 * @file Threat Phase Metadata
 * @module src/data/threats/phases
 * @description
 * Defines the 3 lifecycle phases into which all threats are classified.
 * Used for grouping, filtering, and colour coding.
 *
 * Catalogue schema 3.0 adds a finer, standards-based lifecycle model
 * with six phases (`LIFECYCLE_PHASES`, see the end of this file). A threat may
 * carry `lifecycle.primaryPhase`; the operative three-phase `phaseId` is then
 * its projection (`projectLifecyclePhaseToPhaseId`). The three phases below
 * stay the only phases used for grouping, filtering and state keys.
 *
 * Each phase carries:
 *  - id       : Stable identifier used as `threat.phaseId`
 *  - labelKey : i18n key - resolves via `t()` at render time
 *  - fallback : Default German label (used when i18n is not initialised)
 *  - shortTag : 2–3 character tag for dense UI contexts
 *  - cssClass : CSS class used by the threat-row styling
 *  - order    : Numeric ordering for sort/filter UI
 */

export const PHASES = Object.freeze({
  'supply-chain': {
    id: 'supply-chain',
    englishLabel: 'Supply Chain',
    labelKey: 'threat.phase.supplyChain',
    fallback: 'Lieferkette',
    shortTag: 'SC',
    cssClass: 'phase-SC',
    order: 1,
  },
  development: {
    id: 'development',
    englishLabel: 'Development',
    labelKey: 'threat.phase.development',
    fallback: 'Entwicklung',
    shortTag: 'DEV',
    cssClass: 'phase-DEV',
    order: 2,
  },
  production: {
    id: 'production',
    englishLabel: 'Production',
    labelKey: 'threat.phase.production',
    fallback: 'Produktion',
    shortTag: 'PROD',
    cssClass: 'phase-PROD',
    order: 3,
  },
});

/**
 * Get a phase definition by id.
 * @param {string} phaseId - Stable phase id.
 * @returns {Object|null} Phase record or null.
 */
export function getPhase(phaseId) {
  return PHASES[phaseId] || null;
}

/**
 * Normalize older labels, slugs, and translated phase names to a canonical id.
 * @param {string} value
 * @returns {string}
 */
export function normalizePhaseId(value) {
  const clean = String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[_\s]+/g, '-');
  if (!clean) return '';
  if (PHASES[clean]) return clean;
  if (clean === 'supplychain' || clean === 'supply') return 'supply-chain';
  if (clean === 'entwicklung' || clean === 'dev') return 'development';
  if (clean === 'produktion' || clean === 'prod') return 'production';
  for (const phase of Object.values(PHASES)) {
    const english = String(phase.englishLabel || '')
      .trim()
      .toLowerCase()
      .replace(/[_\s]+/g, '-');
    const fallback = String(phase.fallback || '')
      .trim()
      .toLowerCase()
      .replace(/[_\s]+/g, '-');
    if (clean === english || clean === fallback) return phase.id;
  }
  return '';
}

/**
 * Format an unknown phase-like value for display instead of leaking raw slugs.
 * @param {string} value
 * @returns {string}
 */
export function formatPhaseLabel(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((word) => {
      if (!word) return '';
      if (word === word.toUpperCase() && word.length <= 4) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

/**
 * Return all phases sorted by their `order` field.
 * @returns {Array<Object>}
 */
export function listPhases() {
  return Object.values(PHASES).sort((a, b) => a.order - b.order);
}

/**
 * Resolve the human-readable phase label.
 * @param {string} phaseId
 * @param {Function} [i18nFn] - Optional `t()` function.
 * @returns {string}
 */
export function phaseLabel(phaseId, i18nFn) {
  const p = getPhase(phaseId);
  if (!p) return phaseId || '';
  if (typeof i18nFn === 'function') {
    const translated = i18nFn(p.labelKey);
    if (translated && translated !== p.labelKey) return translated;
  }
  return p.fallback;
}

/**
 * Resolve one or more phase-like values to the localized display label.
 * @param {string|string[]} values
 * @param {Function} [i18nFn] - Optional `t()` function.
 * @param {string} [fallback] - Optional fallback phase id or label.
 * @returns {string}
 */
export function displayPhaseLabel(values, i18nFn, fallback = '') {
  const candidates = Array.isArray(values) ? values : [values];
  for (const value of candidates) {
    const phaseId = normalizePhaseId(value);
    if (phaseId) return phaseLabel(phaseId, i18nFn);
  }
  const raw = candidates.map((value) => String(value || '').trim()).find(Boolean);
  if (raw) return formatPhaseLabel(raw);
  const fallbackPhaseId = normalizePhaseId(fallback);
  if (fallbackPhaseId) return phaseLabel(fallbackPhaseId, i18nFn);
  return formatPhaseLabel(fallback);
}

/**
 * Six lifecycle phases of catalogue schema 3.0 (additive).
 *
 * Reference: lifecycle stages of NIST AI RMF, ISO/IEC 22989 and ISO/IEC 5338.
 * `projectsTo` is the operative three-phase id that a threat with this
 * `lifecycle.primaryPhase` must carry as `phaseId`:
 * planning, development, validation -> development; supply-chain ->
 * supply-chain; operation, retirement -> production.
 *
 * The phase ids `supply-chain` and `development` exist in both models with the
 * same meaning; the maps are kept apart so the operative filters and state keys
 * never see the finer phases.
 */
export const LIFECYCLE_PHASES = Object.freeze({
  planning: Object.freeze({
    id: 'planning',
    labelKey: 'threat.lifecyclePhase.planning',
    fallback: 'Planung und Konzeption',
    projectsTo: 'development',
    order: 1,
  }),
  'supply-chain': Object.freeze({
    id: 'supply-chain',
    labelKey: 'threat.lifecyclePhase.supplyChain',
    fallback: 'Lieferkette und Beschaffung',
    projectsTo: 'supply-chain',
    order: 2,
  }),
  development: Object.freeze({
    id: 'development',
    labelKey: 'threat.lifecyclePhase.development',
    fallback: 'Entwicklung und Training',
    projectsTo: 'development',
    order: 3,
  }),
  validation: Object.freeze({
    id: 'validation',
    labelKey: 'threat.lifecyclePhase.validation',
    fallback: 'Prüfung und Freigabe',
    projectsTo: 'development',
    order: 4,
  }),
  operation: Object.freeze({
    id: 'operation',
    labelKey: 'threat.lifecyclePhase.operation',
    fallback: 'Betrieb und Überwachung',
    projectsTo: 'production',
    order: 5,
  }),
  retirement: Object.freeze({
    id: 'retirement',
    labelKey: 'threat.lifecyclePhase.retirement',
    fallback: 'Außerbetriebnahme',
    projectsTo: 'production',
    order: 6,
  }),
});

/**
 * Get a lifecycle phase (schema 3.0) by id.
 * @param {string} lifecyclePhaseId
 * @returns {Object|null}
 */
export function getLifecyclePhase(lifecyclePhaseId) {
  return Object.prototype.hasOwnProperty.call(LIFECYCLE_PHASES, lifecyclePhaseId)
    ? LIFECYCLE_PHASES[lifecyclePhaseId]
    : null;
}

/**
 * Return all six lifecycle phases sorted by `order`.
 * @returns {Array<Object>}
 */
export function listLifecyclePhases() {
  return Object.values(LIFECYCLE_PHASES).sort((a, b) => a.order - b.order);
}

/**
 * Project a lifecycle phase (schema 3.0) onto the operative three-phase id.
 * @param {string} lifecyclePhaseId
 * @returns {string} `supply-chain`, `development`, `production` or `''` when unknown
 */
export function projectLifecyclePhaseToPhaseId(lifecyclePhaseId) {
  return getLifecyclePhase(lifecyclePhaseId)?.projectsTo || '';
}

/**
 * Resolve the human-readable label of a lifecycle phase (schema 3.0).
 * @param {string} lifecyclePhaseId
 * @param {Function} [i18nFn] - Optional `t()` function.
 * @returns {string}
 */
export function lifecyclePhaseLabel(lifecyclePhaseId, i18nFn) {
  const phase = getLifecyclePhase(lifecyclePhaseId);
  if (!phase) return lifecyclePhaseId || '';
  if (typeof i18nFn === 'function') {
    const translated = i18nFn(phase.labelKey);
    if (translated && translated !== phase.labelKey) return translated;
  }
  return phase.fallback;
}
