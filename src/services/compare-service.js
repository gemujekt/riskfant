/**
 * @file services/compare-service.js - SPA bridge
 * @module services/compare-service
 *
 * BRIDGE. The pure comparison service (baseline parsing,
 * catalog normalization, delta-row calculation) lives in the headless,
 * isomorphic domain core (@riskfant/domain-core/compare). This file is the SPA
 * ADAPTER. The core takes a single injected `ctx` object that supplies these
 * five SPA couplings:
 *
 *   1. getState('threats')                    -> ctx.getState
 *   2. t(key) (i18n)                           -> ctx.t
 *   3. globalThis.__RKF_GET_ACTIVE_CATALOG__   -> ctx.getActiveCatalog
 *      globalThis.__RKF_GET_DEFAULT_CATALOG__  -> ctx.getDefaultCatalog
 *   4. filterThreatsByActiveProfile(catalog)   -> ctx.filterThreatsByActiveProfile
 *   5. readRuntimeCustomThreats()              -> ctx.readRuntimeCustomThreats
 *
 * This bridge builds `ctx` from those live sources (read lazily, per call, so the
 * test harness can install globals/state after import) and re-exposes the public
 * functions with their SPA signatures (no ctx reaches callers). Step 4 owns
 * DOM rendering.
 *
 * Do NOT add logic here. Fix the core, rebuild, compare.
 */

import { getState } from '../core/state.js';
import { t } from '../core/i18n.js';
import { displayPhaseLabel, normalizePhaseId } from '../data/threats/phases.js';
import { filterThreatsByActiveProfile } from '../core/threat-profile-selection.js';
import { readRuntimeCustomThreats } from '../core/threat-runtime-state.js';
import { getActiveRiskModel, getRiskModelId } from '../data/risk-model/index.js';
import { resolvePanel } from './threat-assessment-status.js';
import { riskModelStamp } from '../data/risk-model/fingerprint.js';
import {
  firstString as coreFirstString,
  textFromKey as coreTextFromKey,
  label as coreLabel,
  normalizeCatalogList as coreNormalizeCatalogList,
  validateBaselineImport as coreValidateBaselineImport,
  buildComparisonRows as coreBuildComparisonRows,
} from '@riskfant/domain-core/compare';

/**
 * Build the injected context from the live SPA sources. Read lazily per call so
 * that runtime catalogs (globalThis.__RKF_GET_*_CATALOG__) and state installed
 * after module load are seen.
 */
function ctx() {
  return {
    getState,
    t,
    getActiveCatalog: () =>
      typeof globalThis !== 'undefined' &&
      typeof globalThis.__RKF_GET_ACTIVE_CATALOG__ === 'function'
        ? globalThis.__RKF_GET_ACTIVE_CATALOG__()
        : undefined,
    getDefaultCatalog: () =>
      typeof globalThis !== 'undefined' &&
      typeof globalThis.__RKF_GET_DEFAULT_CATALOG__ === 'function'
        ? globalThis.__RKF_GET_DEFAULT_CATALOG__()
        : undefined,
    filterThreatsByActiveProfile,
    readRuntimeCustomThreats,
    displayPhaseLabel,
    normalizePhaseId,
    getRiskModelId,
    getRiskModelStamp: () => riskModelStamp(getActiveRiskModel()),
    // The comparison reads results only through the status resolver.
    resolveRiskPanel: (entry, panel) => resolvePanel(entry, panel, getActiveRiskModel()),
  };
}

// firstString has no SPA coupling; re-export the core implementation directly.
export const firstString = coreFirstString;

/** Resolve an i18n key with fallbacks (SPA signature, ctx pre-bound). */
export function textFromKey(key, ...fallbacks) {
  return coreTextFromKey(ctx(), key, ...fallbacks);
}

/**
 * Version label with the state date, e.g. "v1.1 · 11.10.2026", so two states
 * saved under the same version label stay distinguishable in the comparison.
 * Invalid or missing dates keep the plain version.
 */
export function versionWithDate(version, date, locale = 'de') {
  const plain = String(version || '').trim() || '-';
  const parsed = date instanceof Date ? date : date ? new Date(date) : null;
  if (!parsed || Number.isNaN(parsed.getTime())) return plain;
  const formatted = parsed.toLocaleDateString(locale === 'en' ? 'en-GB' : 'de-DE', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return `${plain} · ${formatted}`;
}

/** Resolve an i18n key with a single fallback (SPA signature, ctx pre-bound). */
export function label(key, fallback) {
  return coreLabel(ctx(), key, fallback);
}

/** Normalize a catalog source to a clean threat list (SPA signature). */
export function normalizeCatalogList(source, opts = {}) {
  return coreNormalizeCatalogList(ctx(), source, opts);
}

/** Validate + sanitize a baseline export for comparison (SPA signature). */
export function validateBaselineImport(data) {
  return coreValidateBaselineImport(ctx(), data);
}

/** Build the Step-4 comparison delta rows from a sanitized baseline (SPA signature). */
export function buildComparisonRows(baseline) {
  return coreBuildComparisonRows(ctx(), baseline);
}
