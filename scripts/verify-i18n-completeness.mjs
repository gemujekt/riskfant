#!/usr/bin/env node
/**
 * scripts/verify-i18n-completeness.mjs
 *
 * ════════════════════════════════════════════════════════════════════════════
 *  Translation Completeness Check for riskfant
 * ════════════════════════════════════════════════════════════════════════════
 *
 * Validates that the language files (de, en) — including the
 * optional portfolio translations — are fully synchronized:
 *
 *   A. Key parity        — every key present in ANY language must exist in ALL
 *   B. No empty values   — every translation value must be a non-empty string
 *   C. Placeholder parity — {param} placeholders must match across languages
 *   D. Portfolio parity  — same checks for portfolio translations (optional)
 *   E. Early-boot parity: the storage-authority screen dictionaries
 *                          (src/i18n/storage-authority.js: screen copy and the
 *                          IndexedDB-only repository rescue copy)
 *
 * Designed to run standalone (CI) AND as a reusable function importable by
 * the Vite build plugin (rkfI18nCheckPlugin in vite.config.js).
 *
 * ────────────────────────────────────────────────────────────────────────────
 *  Exit codes
 *      0  all checks passed
 *      1  at least one check failed — do NOT ship
 *      2  CLI misuse
 *
 *  CLI
 *      node scripts/verify-i18n-completeness.mjs
 *      node scripts/verify-i18n-completeness.mjs --json
 *      node scripts/verify-i18n-completeness.mjs --quiet
 *      node scripts/verify-i18n-completeness.mjs --skip-portfolio
 *      node scripts/verify-i18n-completeness.mjs --strict
 *          (strict mode: also warns about keys present in all languages
 *           but with identical values across DE/EN — likely untranslated)
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = resolve(__dirname, '..');

// ═══════════════════════════════════════════════════════════════════════════
//  Configuration
// ═══════════════════════════════════════════════════════════════════════════

const LANGUAGES = ['de', 'en'];
const REFERENCE_LANG = 'de'; // German is the primary / source language

const MAIN_I18N_DIR = resolve(PROJECT_ROOT, 'src/i18n');
const PORTFOLIO_I18N_PATH = resolve(PROJECT_ROOT, 'src/portfolio/i18n-portfolio.js');
// Early-boot storage-authority screen: its own DE/EN dictionaries, rendered
// before the regular i18n runtime. The rescue copy ships only in IndexedDB
// builds and is not part of the main dictionaries, so it is checked here.
const STORAGE_AUTHORITY_I18N_PATH = resolve(MAIN_I18N_DIR, 'storage-authority.js');
const STORAGE_AUTHORITY_EXPORTS = Object.freeze({
  STORAGE_AUTHORITY_COPY: 'storage-authority',
  STORAGE_AUTHORITY_RESCUE_COPY: 'storage-authority-rescue',
  STORAGE_LIFECYCLE_COPY: 'storage-lifecycle',
});
// Runtime-registered module dictionaries (registerTranslations), shipped only
// in the builds that load the module: DE/EN parity, and t() keys used in src/
// resolve from them like from the main locales.
const RUNTIME_MODULE_I18N = Object.freeze([
  {
    path: resolve(MAIN_I18N_DIR, 'storage-safeguard.js'),
    exportName: 'STORAGE_SAFEGUARD_MESSAGES',
    label: 'storage-safeguard',
  },
  // New interface (UI v2, src/ui-v2/): registered by src/ui-v2/lib/rkf.js.
  {
    path: resolve(MAIN_I18N_DIR, 'ui-v2.js'),
    exportName: 'UI_V2_MESSAGES',
    label: 'ui-v2',
  },
  // Assessment proposals of the riskfant theme: registered by src/ui-v2/modules/vorschlaege/index.js.
  {
    path: resolve(MAIN_I18N_DIR, 'ui-v2-vorschlaege.js'),
    exportName: 'AI_PROPOSALS_MESSAGES',
    label: 'ui-v2-vorschlaege',
  },
]);
// Strand modules (IndexedDB builds only): own DE/EN dictionaries
// per strand, checked like the storage-authority copy.
const STORAGE_STRAND_I18N = Object.freeze([
  {
    path: resolve(MAIN_I18N_DIR, 'storage-portfolio.js'),
    exportName: 'STORAGE_PORTFOLIO_COPY',
    label: 'storage-portfolio',
  },
  // Words of export file names: module name and artefact word per language.
  {
    path: resolve(MAIN_I18N_DIR, 'export-filenames.js'),
    exportName: 'EXPORT_FILENAME_WORDS',
    label: 'export-filenames',
  },
]);

const RUNTIME_I18N_HELPERS = [
  't',
  'tr',
  'translateMessage',
  'translated',
  'translatedMessage',
  '_eht',
  '_wt',
  'startupText',
];

// Keys that are intentionally identical across languages (no translation needed).
// These are excluded from the "identical value" strict-mode check.
const INTENTIONALLY_IDENTICAL = new Set([
  'app.title', // The product name is a proper noun
]);

// ═══════════════════════════════════════════════════════════════════════════
//  Locale loading
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Load a main locale file (src/i18n/<code>.js).
 * @param {string} code - Language code (de, en)
 * @returns {Promise<Record<string, string>>}
 */
async function loadMainLocale(code) {
  const file = resolve(MAIN_I18N_DIR, `${code}.js`);
  if (!existsSync(file)) throw new Error(`Main locale file missing: ${file}`);
  const mod = await import(pathToFileURL(file).href);
  return mod.default || {};
}

/**
 * Load portfolio locale maps (all three from a single file).
 * @returns {Promise<Record<string, Record<string, string>>|null>}
 */
async function loadPortfolioLocales() {
  if (!existsSync(PORTFOLIO_I18N_PATH)) return null;
  const mod = await import(pathToFileURL(PORTFOLIO_I18N_PATH).href);
  const bundle = mod.__PORTFOLIO_I18N__;
  if (!bundle) return null;
  return { de: bundle.DE || {}, en: bundle.EN || {} };
}

function isPlainStringMap(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Load the storage-authority dictionaries (screen + repository rescue).
 * @returns {Promise<Array<{label: string, locales: {de: object, en: object}}>|null>}
 * @throws when the file exists but an expected export is missing.
 */
export async function loadStorageAuthorityLocaleSets() {
  if (!existsSync(STORAGE_AUTHORITY_I18N_PATH)) return null;
  const mod = await import(pathToFileURL(STORAGE_AUTHORITY_I18N_PATH).href);
  const sets = [];
  for (const [name, label] of Object.entries(STORAGE_AUTHORITY_EXPORTS)) {
    const bundle = mod[name];
    if (!isPlainStringMap(bundle?.de) || !isPlainStringMap(bundle?.en)) {
      throw new Error(`src/i18n/storage-authority.js: export ${name} must provide { de, en }`);
    }
    sets.push({ label, locales: { de: bundle.de, en: bundle.en } });
  }
  for (const strand of STORAGE_STRAND_I18N) {
    if (!existsSync(strand.path)) continue;
    const strandModule = await import(pathToFileURL(strand.path).href);
    const bundle = strandModule[strand.exportName];
    if (!isPlainStringMap(bundle?.de) || !isPlainStringMap(bundle?.en)) {
      throw new Error(`${strand.label}: export ${strand.exportName} must provide { de, en }`);
    }
    sets.push({ label: strand.label, locales: { de: bundle.de, en: bundle.en } });
  }
  return sets;
}

/**
 * Load the runtime-registered module dictionaries.
 * @returns {Promise<Array<{label: string, locales: {de: object, en: object}}>>}
 * @throws when a listed file exists but its export is missing.
 */
export async function loadRuntimeModuleLocaleSets() {
  const sets = [];
  for (const { path, exportName, label } of RUNTIME_MODULE_I18N) {
    if (!existsSync(path)) continue;
    const bundle = (await import(pathToFileURL(path).href))[exportName];
    if (!isPlainStringMap(bundle?.de) || !isPlainStringMap(bundle?.en)) {
      throw new Error(`${label}: export ${exportName} must provide { de, en }`);
    }
    sets.push({ label, locales: { de: bundle.de, en: bundle.en } });
  }
  return sets;
}

function stripJsComments(source) {
  return String(source)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(^|[^:])\/\/.*$/gm, '$1');
}

function collectJsFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = resolve(dir, entry.name);
    if (entry.isDirectory()) {
      collectJsFiles(full, out);
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      out.push(full);
    }
  }
  return out;
}

function collectRuntimeI18nKeys(sourceRoot) {
  const keys = new Map();
  const helperPattern = RUNTIME_I18N_HELPERS.join('|');
  const callRe = new RegExp(`\\b(?:${helperPattern})\\(\\s*['"]([^'"]+)['"]`, 'g');

  for (const file of collectJsFiles(sourceRoot)) {
    const source = stripJsComments(readFileSync(file, 'utf8'));
    let match;
    while ((match = callRe.exec(source)) !== null) {
      const key = match[1];
      const line = source.slice(0, match.index).split('\n').length;
      const loc = `${fileURLToPath(pathToFileURL(file))}:${line}`;
      if (!keys.has(key)) keys.set(key, []);
      keys.get(key).push(loc);
    }
  }
  return keys;
}

// ═══════════════════════════════════════════════════════════════════════════
//  Core verification logic (importable by Vite plugin)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * Extract {placeholder} names from a translation string.
 * @param {string} value
 * @returns {Set<string>}
 */
function extractPlaceholders(value) {
  const set = new Set();
  const re = /\{(\w+)\}/g;
  let m;
  while ((m = re.exec(value)) !== null) set.add(m[1]);
  return set;
}

/**
 * Compare two sets and return { missing, extra }.
 * @param {Set<string>} expected
 * @param {Set<string>} actual
 * @returns {{ missing: string[], extra: string[] }}
 */
function diffSets(expected, actual) {
  const missing = [...expected].filter((k) => !actual.has(k));
  const extra = [...actual].filter((k) => !expected.has(k));
  return { missing, extra };
}

/**
 * @typedef {Object} I18nCheckResult
 * @property {boolean}  ok             - true if no errors
 * @property {number}   totalKeys      - union of all keys across languages
 * @property {number}   errors         - total error count
 * @property {number}   warnings       - total warning count
 * @property {Array<{severity: 'error'|'warning', check: string, lang?: string, key?: string, detail: string}>} issues
 */

/**
 * Run the full i18n completeness check.
 *
 * @param {Object} opts
 * @param {Record<string, Record<string, string>>} opts.mainLocales    - { de: {…}, en: {…} }
 * @param {Record<string, Record<string, string>>|null} opts.portfolioLocales - same shape, or null to skip
 * @param {boolean} [opts.strict=false] - enable "identical value" warnings
 * @param {string|null} [opts.sourceRoot=null] - optional src directory for runtime key usage checks
 * @param {Array<{label: string, locales: Record<string, Record<string, string>>}>|null} [opts.storageAuthorityLocaleSets=null]
 *   - storage-authority screen dictionaries (null = not checked).
 * @returns {I18nCheckResult}
 */
export function checkI18nCompleteness({
  mainLocales,
  portfolioLocales,
  strict = false,
  sourceRoot = null,
  storageAuthorityLocaleSets = null,
  runtimeModuleLocaleSets = null,
}) {
  /** @type {I18nCheckResult['issues']} */
  const issues = [];

  function error(check, detail, lang, key) {
    issues.push({ severity: 'error', check, detail, ...(lang && { lang }), ...(key && { key }) });
  }
  function warning(check, detail, lang, key) {
    issues.push({ severity: 'warning', check, detail, ...(lang && { lang }), ...(key && { key }) });
  }

  // ─── Helper: check a set of locale dicts ──────────────────────────────

  function checkLocaleSet(locales, label) {
    // Build the union of all keys across all languages
    const allKeys = new Set();
    for (const lang of LANGUAGES) {
      for (const key of Object.keys(locales[lang] || {})) allKeys.add(key);
    }

    // A. Key parity — every key in the union must exist in every language
    for (const key of allKeys) {
      for (const lang of LANGUAGES) {
        if (!(key in (locales[lang] || {}))) {
          error('key-missing', `[${label}] Key '${key}' is missing in '${lang}'`, lang, key);
        }
      }
    }

    // B. Empty values — every value must be a non-empty string
    for (const lang of LANGUAGES) {
      const dict = locales[lang] || {};
      for (const [key, value] of Object.entries(dict)) {
        if (typeof value !== 'string') {
          error(
            'non-string-value',
            `[${label}] Key '${key}' in '${lang}' is not a string (got ${typeof value})`,
            lang,
            key,
          );
        } else if (value.trim() === '') {
          error(
            'empty-value',
            `[${label}] Key '${key}' in '${lang}' has an empty value`,
            lang,
            key,
          );
        }
      }
    }

    // C. Placeholder parity — {param} patterns must match across languages
    //    Use the reference language (DE) as the source of truth.
    const refDict = locales[REFERENCE_LANG] || {};
    for (const [key, refValue] of Object.entries(refDict)) {
      if (typeof refValue !== 'string') continue;
      const refPlaceholders = extractPlaceholders(refValue);
      if (refPlaceholders.size === 0) continue;

      for (const lang of LANGUAGES) {
        if (lang === REFERENCE_LANG) continue;
        const targetDict = locales[lang] || {};
        if (!(key in targetDict)) continue; // already caught by key-missing
        const targetPlaceholders = extractPlaceholders(targetDict[key]);
        const { missing, extra } = diffSets(refPlaceholders, targetPlaceholders);

        if (missing.length > 0) {
          error(
            'placeholder-missing',
            `[${label}] Key '${key}' in '${lang}' is missing placeholder(s): {${missing.join('}, {')}}  (present in '${REFERENCE_LANG}')`,
            lang,
            key,
          );
        }
        if (extra.length > 0) {
          warning(
            'placeholder-extra',
            `[${label}] Key '${key}' in '${lang}' has extra placeholder(s): {${extra.join('}, {')}}  (not in '${REFERENCE_LANG}')`,
            lang,
            key,
          );
        }
      }
    }

    // Strict mode: flag keys where all languages have the EXACT same value
    // (likely copy-paste, untranslated)
    if (strict) {
      for (const key of allKeys) {
        if (INTENTIONALLY_IDENTICAL.has(key)) continue;
        const values = LANGUAGES.map((l) => (locales[l] || {})[key]).filter(Boolean);
        if (values.length === LANGUAGES.length && new Set(values).size === 1) {
          warning(
            'identical-value',
            `[${label}] Key '${key}' has identical value in all languages: "${values[0].substring(0, 60)}${values[0].length > 60 ? '…' : ''}"`,
            undefined,
            key,
          );
        }
      }
    }

    return allKeys.size;
  }

  // ─── Run checks ───────────────────────────────────────────────────────

  let totalKeys = 0;
  totalKeys += checkLocaleSet(mainLocales, 'main');

  if (portfolioLocales) {
    totalKeys += checkLocaleSet(portfolioLocales, 'portfolio');
  }

  // E. Storage-authority screen: each dictionary is complete in DE and EN.
  if (Array.isArray(storageAuthorityLocaleSets)) {
    for (const set of storageAuthorityLocaleSets) {
      totalKeys += checkLocaleSet(set.locales, set.label);
    }
  }

  // G. Runtime-registered module dictionaries: complete in DE and EN.
  const runtimeModuleMerged = { de: {}, en: {} };
  if (Array.isArray(runtimeModuleLocaleSets)) {
    for (const set of runtimeModuleLocaleSets) {
      totalKeys += checkLocaleSet(set.locales, set.label);
      for (const lang of LANGUAGES)
        Object.assign(runtimeModuleMerged[lang], set.locales[lang] || {});
    }
  }

  if (sourceRoot) {
    const runtimeKeys = collectRuntimeI18nKeys(sourceRoot);
    for (const [key, locations] of runtimeKeys) {
      for (const lang of LANGUAGES) {
        // A key used in the source must resolve from the main locales or a
        // runtime-registered module dictionary.
        if (!(key in (mainLocales[lang] || {})) && !(key in runtimeModuleMerged[lang])) {
          error(
            'runtime-key-missing',
            `[runtime] Key '${key}' is used in source but missing in '${lang}' (${locations.slice(0, 3).join(', ')}${locations.length > 3 ? ', ...' : ''})`,
            lang,
            key,
          );
        }
      }
    }
  }

  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;

  return { ok: errors === 0, totalKeys, errors, warnings, issues };
}

// ═══════════════════════════════════════════════════════════════════════════
//  CLI driver (only runs when executed directly, not when imported)
// ═══════════════════════════════════════════════════════════════════════════

const IS_MAIN =
  process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (IS_MAIN) {
  const args = process.argv.slice(2);
  const JSON_MODE = args.includes('--json');
  const QUIET = args.includes('--quiet');
  const STRICT = args.includes('--strict');
  const SKIP_PORTFOLIO = args.includes('--skip-portfolio');

  // Reject unknown flags
  for (const a of args) {
    if (!['--json', '--quiet', '--strict', '--skip-portfolio'].includes(a)) {
      console.error(`Unknown flag: ${a}`);
      console.error(
        'Usage: node scripts/verify-i18n-completeness.mjs [--json] [--quiet] [--strict] [--skip-portfolio]',
      );
      process.exit(2);
    }
  }

  function log(...parts) {
    if (!QUIET && !JSON_MODE) console.log(...parts);
  }

  (async () => {
    log('verify-i18n-completeness');
    log(`project root: ${PROJECT_ROOT}`);
    log(`languages: ${LANGUAGES.join(', ')}  |  reference: ${REFERENCE_LANG}`);
    log(`strict mode: ${STRICT ? 'ON' : 'OFF'}  |  portfolio: ${SKIP_PORTFOLIO ? 'SKIP' : 'AUTO'}`);

    // Load locales
    log('\n▌ Loading locale files…');
    const mainLocales = {};
    for (const lang of LANGUAGES) {
      try {
        mainLocales[lang] = await loadMainLocale(lang);
        log(`  ✓ ${lang}.js loaded (${Object.keys(mainLocales[lang]).length} keys)`);
      } catch (e) {
        console.error(`  ✖ Failed to load ${lang}.js: ${e.message}`);
        process.exit(1);
      }
    }

    let portfolioLocales = null;
    if (!SKIP_PORTFOLIO) {
      try {
        portfolioLocales = await loadPortfolioLocales();
        if (portfolioLocales) {
          log(
            `  ✓ portfolio i18n loaded (DE: ${Object.keys(portfolioLocales.de).length}, EN: ${Object.keys(portfolioLocales.en).length} keys)`,
          );
        } else {
          log('  ○ portfolio i18n not found — skipped (optional module)');
        }
      } catch (e) {
        console.error(`  ✖ Failed to load portfolio i18n: ${e.message}`);
        process.exit(1);
      }
    }

    let storageAuthorityLocaleSets = null;
    try {
      storageAuthorityLocaleSets = await loadStorageAuthorityLocaleSets();
      for (const set of storageAuthorityLocaleSets || []) {
        log(
          `  ✓ ${set.label} i18n loaded (DE: ${Object.keys(set.locales.de).length}, EN: ${Object.keys(set.locales.en).length} keys)`,
        );
      }
    } catch (e) {
      console.error(`  ✖ Failed to load storage-authority i18n: ${e.message}`);
      process.exit(1);
    }

    let runtimeModuleLocaleSets = null;
    try {
      runtimeModuleLocaleSets = await loadRuntimeModuleLocaleSets();
      for (const set of runtimeModuleLocaleSets) {
        log(
          `  ✓ ${set.label} i18n loaded (DE: ${Object.keys(set.locales.de).length}, EN: ${Object.keys(set.locales.en).length} keys)`,
        );
      }
    } catch (e) {
      console.error(`  ✖ Failed to load runtime module i18n: ${e.message}`);
      process.exit(1);
    }

    // Run checks
    log('\n▌ Running completeness checks…\n');
    const result = checkI18nCompleteness({
      mainLocales,
      portfolioLocales,
      strict: STRICT,
      sourceRoot: resolve(PROJECT_ROOT, 'src'),
      storageAuthorityLocaleSets,
      runtimeModuleLocaleSets,
    });

    // Output
    if (JSON_MODE) {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
    } else {
      // Group issues by check type for readable output
      if (result.issues.length > 0) {
        const byCheck = {};
        for (const issue of result.issues) {
          (byCheck[issue.check] ??= []).push(issue);
        }

        for (const [check, items] of Object.entries(byCheck)) {
          const icon = items[0].severity === 'error' ? '✖' : '⚠';
          console.log(`  ${icon} ${check} (${items.length}):`);
          // Show up to 20 items per check, then summarize
          const shown = items.slice(0, 20);
          for (const item of shown) {
            console.log(`      ${item.detail}`);
          }
          if (items.length > 20) {
            console.log(`      … and ${items.length - 20} more`);
          }
          console.log();
        }
      }

      // Summary
      const banner = result.ok ? '✅ ALL CHECKS PASSED' : `❌ ${result.errors} ERROR(S)`;
      const warnText = result.warnings > 0 ? `  |  ${result.warnings} warning(s)` : '';
      console.log('━'.repeat(72));
      console.log(`${banner}  —  ${result.totalKeys} total keys across all locales${warnText}`);
      console.log('━'.repeat(72));

      // Per-language key count summary
      if (!QUIET) {
        console.log();
        console.log('  Key counts:');
        for (const lang of LANGUAGES) {
          const mainCount = Object.keys(mainLocales[lang] || {}).length;
          const portCount = portfolioLocales ? Object.keys(portfolioLocales[lang] || {}).length : 0;
          const parts = [`${mainCount} main`];
          if (portCount > 0) parts.push(`${portCount} portfolio`);
          console.log(`    ${lang}: ${parts.join(' + ')} = ${mainCount + portCount} total`);
        }
      }
    }

    process.exit(result.ok ? 0 : 1);
  })().catch((e) => {
    console.error('FATAL', e);
    process.exit(1);
  });
}
