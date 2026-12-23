/**
 * @file scripts/vite-plugins/i18n-check.mjs
 * Vite plugin: i18n completeness check.
 *
 * Runs at buildStart — validates that all locale files (de, en) have
 * identical key sets, no empty values, and consistent {placeholder}
 * patterns. Reuses the core logic from scripts/verify-i18n-completeness.mjs
 * so the CLI and the build share a single source of truth.
 *
 * Behaviour:
 *   • NEVER aborts the build — always warn-only (non-blocking)
 *   • RISKFANT_SKIP_I18N_CHECK=1 → skips entirely (escape hatch for hotfixes)
 */
import fs from 'fs';
import path from 'path';

/**
 * @param {{ __dirname: string }} ctx
 */
export function rkfI18nCheckPlugin({ __dirname }) {
  return {
    name: 'rkf-i18n-check',
    async buildStart() {
      if (process.env.RISKFANT_SKIP_I18N_CHECK === '1') {
        console.log('[rkf-i18n-check] Skipped (RISKFANT_SKIP_I18N_CHECK=1).');
        return;
      }

      const isBuild = this?.meta?.watchMode === false || process.argv.includes('build');

      try {
        const { pathToFileURL } = await import('node:url');

        // Load main locales
        const mainLocales = {};
        for (const lang of ['de', 'en']) {
          const file = path.resolve(__dirname, `src/i18n/${lang}.js`);
          if (!fs.existsSync(file)) {
            console.warn(`[rkf-i18n-check] Locale file missing: ${file}`);
            return;
          }
          const mod = await import(pathToFileURL(file).href);
          mainLocales[lang] = mod.default || {};
        }

        // Load portfolio locales (optional — not all brands ship portfolio)
        let portfolioLocales = null;
        const portfolioPath = path.resolve(__dirname, 'src/portfolio/i18n-portfolio.js');
        if (fs.existsSync(portfolioPath)) {
          try {
            const mod = await import(pathToFileURL(portfolioPath).href);
            const bundle = mod.__PORTFOLIO_I18N__;
            if (bundle) {
              portfolioLocales = { de: bundle.DE || {}, en: bundle.EN || {} };
            }
          } catch {
            /* portfolio unavailable — fine */
          }
        }

        // Import and run the check function
        const checkModule = await import(
          pathToFileURL(path.resolve(__dirname, 'scripts/verify-i18n-completeness.mjs')).href
        );
        // These dictionaries are registered by their runtime modules rather
        // than copied into the main locales. Match the CLI's complete inputs.
        const runtimeModuleLocaleSets = await checkModule.loadRuntimeModuleLocaleSets();
        const storageAuthorityLocaleSets = await checkModule.loadStorageAuthorityLocaleSets();
        const result = checkModule.checkI18nCompleteness({
          mainLocales,
          portfolioLocales,
          runtimeModuleLocaleSets,
          storageAuthorityLocaleSets,
          strict: false,
          sourceRoot: path.resolve(__dirname, 'src'),
        });

        if (result.ok) {
          console.log(
            `[rkf-i18n-check] ✓ All ${result.totalKeys} translation keys complete across DE/EN.` +
              (result.warnings > 0 ? ` (${result.warnings} warning(s))` : ''),
          );
        } else {
          // Show up to 10 errors for quick diagnosis
          const errors = result.issues.filter((i) => i.severity === 'error');
          console.error(`[rkf-i18n-check] ✖ ${result.errors} i18n error(s) detected:`);
          for (const issue of errors.slice(0, 10)) {
            console.error(`  ${issue.detail}`);
          }
          if (errors.length > 10) {
            console.error(`  … and ${errors.length - 10} more. Run: node scripts/verify-i18n-completeness.mjs`);
          }

          if (isBuild) {
            console.warn(
              '[rkf-i18n-check] ⚠ Build continues despite i18n errors. Run: node scripts/verify-i18n-completeness.mjs',
            );
          }
        }
      } catch (err) {
        console.warn(`[rkf-i18n-check] Could not run i18n check: ${err.message}`);
        // Non-fatal — never abort the build due to i18n check issues
      }
    },
  };
}
