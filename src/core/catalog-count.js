/**
 * @file core/catalog-count.js
 * @module core/catalog-count
 *
 * Number of active threats of the bundled standard catalogue for UI texts.
 * Texts name it through the placeholder `{n}` instead of a fixed number, so a
 * catalogue update cannot leave a stale count behind.
 *
 * Static markup in index.html reads it via `data-i18n-params-from="default-catalog"`
 * (registered below); code passes `defaultCatalogCountParams()` to `t()`.
 */

import { getDefaultCatalog, isRetiredThreat } from '../data/threats/index.js';
import { registerI18nParamSource } from './i18n.js';

export const DEFAULT_CATALOG_PARAM_SOURCE = 'default-catalog';

/** Active (not retired) threats of the bundled standard catalogue. */
export function defaultCatalogThreatCount() {
  const threats = getDefaultCatalog()?.threats;
  if (!Array.isArray(threats)) return 0;
  return threats.filter((threat) => !isRetiredThreat(threat)).length;
}

/** Interpolation params `{ n }` for texts that name the standard catalogue size. */
export function defaultCatalogCountParams() {
  return { n: defaultCatalogThreatCount() };
}

registerI18nParamSource(DEFAULT_CATALOG_PARAM_SOURCE, defaultCatalogCountParams);
