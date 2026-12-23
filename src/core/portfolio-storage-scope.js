/**
 * @file core/portfolio-storage-scope.js
 * @module core/portfolio-storage-scope
 *
 * Single derivation of the portfolio storage namespace and the reader of the
 * active-project pointer outside the portfolio layer.
 *
 * Brands with `isolatedPortfolioStorage` use an isolated
 * `riskfant_<brand>_portfolio_*` namespace, every other brand the shared `riskfant_portfolio_*` namespace. portfolio/constants.js derives its keys
 * from here, so export readers and the portfolio store can never disagree.
 *
 * The pointer is a portfolio cell (P class), never part of the assessment
 * working document: the repository registry answers once its reader is
 * registered, otherwise it is read here directly, not through the assessment
 * store. Callers get
 * `ok: false` for a read failure and must fail closed instead of treating it
 * as "no project".
 *
 * Brand resolution: `resolvePortfolioBrandConfig` is the one resolver of the
 * build brand for the portfolio namespace. Every function below uses it when
 * called without a brand (`undefined`; `null` means no brand), and
 * portfolio/constants.js derives KEY_PREFIX from it, so the portfolio
 * store and the export readers never resolve the brand differently.
 */

/* global __RKF_BRAND__ */

/** Build brand (Vite define), falling back to the global in tests; or null. */
export function resolvePortfolioBrandConfig() {
  try {
    if (typeof __RKF_BRAND__ !== 'undefined') return __RKF_BRAND__;
  } catch {
    /* build-time define unavailable in tests */
  }
  try {
    return globalThis.__RKF_BRAND__ || null;
  } catch {
    return null;
  }
}

function safeStorageScope(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

// `undefined` means "the build brand"; an explicit `null` means no brand.
function brandOrBuild(brandConfig) {
  return brandConfig === undefined ? resolvePortfolioBrandConfig() : brandConfig;
}

/** Isolated scope of the portfolio namespace (`''` for the shared namespace). */
export function portfolioStorageScope(brandConfigArg) {
  const brandConfig = brandOrBuild(brandConfigArg);
  const brandId = String(brandConfig?.meta?.id || brandConfig?.id || '').trim();
  const isolated = brandConfig?.features?.isolatedPortfolioStorage === true;
  return isolated && brandId ? safeStorageScope(brandId) : '';
}

// Single-return helpers on purpose: the storage-access gate
// follows them and still
// classifies every key derived from KEY_PREFIX as a portfolio key.
export function portfolioStorageKeyPrefixForScope(scope) {
  return scope ? `riskfant_${scope}_portfolio_` : 'riskfant_portfolio_';
}

export function portfolioStorageKeyPrefix(brandConfig) {
  return portfolioStorageKeyPrefixForScope(portfolioStorageScope(brandConfig));
}

export function activePortfolioProjectKey(brandConfig) {
  return `${portfolioStorageKeyPrefix(brandConfig)}active_project`;
}

// The pointer lives in the repository
// registry. The portfolio repository store registers its synchronous reader
// here at install (core never imports the portfolio layer); it answers for
// the build's own namespace only.
let repositoryPointerReader = null;
let repositoryPointerAuthority = false;

/**
 * The portfolio repository registers its pointer reader (install) or `null`
 * (authority declared, store not installed). Once registered, the pointer
 * of this build's portfolio is answered by the repository only, never by a
 * localStorage cell; without a reader it is unavailable.
 * `{ authority: false }` only for test resets.
 */
export function registerRepositoryActivePortfolioPointer(reader, { authority = true } = {}) {
  repositoryPointerReader = typeof reader === 'function' ? reader : null;
  repositoryPointerAuthority = authority === true;
}

function repositoryPointerRoute() {
  return repositoryPointerAuthority;
}

/**
 * Read the active-project pointer of the brand's portfolio namespace (this
 * build's brand; on the repository the registry pointer).
 * @returns {{ ok: true, id: string } | { ok: false, reason: string, error?: unknown }}
 */
export function captureActivePortfolioProjectId(brandConfig) {
  if (repositoryPointerRoute()) {
    if (!repositoryPointerReader) return { ok: false, reason: 'portfolio-repository-unavailable' };
    try {
      return { ok: true, id: String(repositoryPointerReader() || '').trim() };
    } catch (error) {
      return { ok: false, reason: 'storage-read-failed', error };
    }
  }
  try {
    const storage = globalThis.localStorage;
    // Without Web Storage there is no portfolio and therefore no pointer.
    if (!storage) return { ok: true, id: '' };
    return {
      ok: true,
      id: String(storage.getItem(activePortfolioProjectKey(brandConfig)) || '').trim(),
    };
  } catch (error) {
    return { ok: false, reason: 'storage-read-failed', error };
  }
}
