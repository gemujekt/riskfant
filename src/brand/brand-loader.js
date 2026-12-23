/**
 * @file brand/brand-loader.js
 * @module brand/brand-loader
 *
 * Product configuration (brands/riskfant/brand.config.js), injected by Vite at build time.
 * Access: import { brand } from './brand/brand-loader.js';
 *
 * vite.config.js inserts __RKF_BRAND__ as a global constant through
 * `define`. At runtime it is a plain JS object; no network request is
 * needed.
 */

/* global __RKF_BRAND__ */

/**
 * Complete product configuration (meta, colors, pdf, assets, _resolved*).
 * @type {import('../../brands/riskfant/brand.config.js').default}
 */
export const brand = typeof __RKF_BRAND__ !== 'undefined' ? __RKF_BRAND__ : null;

/**
 * Expose the configuration as window.__rkfBrand for modules that read it
 * without importing this file (export file names, standalone backup).
 * The fallback values apply when no configuration was injected (dev and Node
 * contexts).
 */
if (typeof window !== 'undefined') {
  window.__rkfBrand = brand || {
    meta: {
      id: 'riskfant',
      appName: 'riskfant',
      appTitle: 'riskfant',
      version: 'dev',
      brandProfileVersion: '1.0',
      logoText: 'riskfant',
    },
    // accentColor is the application green (#245846), as in
    // brands/riskfant/brand.config.js
    pdf: {
      headerTitle: null,
      filenamePrefix: 'riskfant',
      headerTextColor: [26, 26, 24],
      accentColor: [36, 88, 70],
    },
    _resolvedLogoPdfSvg: null,
    _resolvedLogoSvg: null,
  };

  if (brand?.meta?.id && typeof document !== 'undefined') {
    document.documentElement?.setAttribute('data-rkf-brand', brand.meta.id);
  }
}

/**
 * Shorthand accessor: application name (e.g. "riskfant").
 * @returns {string}
 */
export const brandName = () => brand?.meta?.appName ?? 'riskfant';

/**
 * Shorthand accessor: PDF configuration.
 * @returns {object}
 */
export const brandPdfConfig = () =>
  brand?.pdf ?? {
    headerTitle: null,
    filenamePrefix: 'riskfant',
    headerTextColor: [26, 26, 24],
    // Application green #245846 like the app buttons; applies to dev and Node
    // contexts without an injected configuration
    accentColor: [36, 88, 70],
  };

/**
 * Shorthand accessor: resolved PDF logo SVG (string).
 * Provided by the Vite plugin as brand._resolvedLogoPdfSvg.
 * @returns {string|null}
 */
export const brandLogoPdfSvg = () => brand?._resolvedLogoPdfSvg ?? null;

/**
 * Shorthand accessor: resolved header logo SVG (string).
 * @returns {string|null}
 */
export const brandLogoSvg = () => brand?._resolvedLogoSvg ?? null;

/**
 * Accessor for an optional threat catalogue from the configuration. vite.config.js
 * loads it at build time from `brand.config.js::threats.catalog` and embeds it
 * inline as a parsed JSON object. Returns `null` when the configuration names
 * no catalogue of its own; the application then uses the default catalogue
 * from `src/data/threats/catalog.json`.
 * @returns {object|null}
 */
export const brandThreatCatalog = () => brand?._resolvedThreatCatalog ?? null;
