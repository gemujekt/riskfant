/**
 * @file vite.config.js
 * Vite configuration of riskfant, used by `npm run dev` and `npm run build`.
 * The build yields one self-contained HTML file, dist/index.html, plus dist/favicon.svg.
 */
import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import brand from './brands/riskfant/brand.config.js';
import { ensureDomainCoreBuilt } from './scripts/ensure-domain-core-built.mjs';
import { buildTimestamp } from './scripts/lib/build-timestamp.mjs';
import { viteSingleFile } from './scripts/vite-plugins/singlefile.mjs';
import { rkfFaviconPlugin } from './scripts/vite-plugins/favicon.mjs';
import { rkfCspHashPlugin } from './scripts/vite-plugins/csp-hash.mjs';
import { rkfProductionHygienePlugin } from './scripts/vite-plugins/production-hygiene.mjs';
import { rkfSupplyChainPlugin } from './scripts/vite-plugins/supply-chain.mjs';
import { rkfI18nCheckPlugin } from './scripts/vite-plugins/i18n-check.mjs';
import { rkfBundleDataProjectionPlugin } from './scripts/vite-plugins/bundle-data-projection.mjs';
import { rkfDropConsolePlugin } from './scripts/vite-plugins/drop-console.mjs';
import { assertBrandPdfLogoBuildSafety } from './src/export/pdf/svg-raster.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const packageJson = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));
const version = String(packageJson.version).replace(/^v/i, '');

// Build date recorded in the embedded SBOM/VEX, as a Unix timestamp: the date of the published
// release, so every build of a checkout yields the same file. SOURCE_DATE_EPOCH overrides it.
// 2026-12-28, 00:00 UTC. The two manuals name the same day below their title.
const RELEASE_DATE_EPOCH = '1798416000';
const builtAt = buildTimestamp({ SOURCE_DATE_EPOCH: process.env.SOURCE_DATE_EPOCH ?? RELEASE_DATE_EPOCH });

// Release version for the client bundle as import.meta.env.VITE_RKF_VERSION (footer, diagnostics,
// PDF version stamp), without a leading "v".
process.env.VITE_RKF_VERSION = version;

// Brand: brands/riskfant/brand.config.js plus the SVG files it names, embedded as strings.
const brandDir = path.resolve(__dirname, 'brands/riskfant');
const readBrandAsset = (relPath) => fs.readFileSync(path.resolve(brandDir, relPath), 'utf8');
const logoPdfSvg = readBrandAsset(brand.assets.logoPdf);
assertBrandPdfLogoBuildSafety(
  logoPdfSvg,
  Buffer.byteLength(logoPdfSvg, 'utf8'),
  `[RKF] PDF brand logo ${brand.assets.logoPdf}`,
);
const brandConfig = {
  ...brand,
  _resolvedLogoSvg: readBrandAsset(brand.assets.logo),
  _resolvedLogoPdfSvg: logoPdfSvg,
  _resolvedFaviconSvg: readBrandAsset(brand.assets.favicon),
  // The brand carries no layout CSS of its own and no threat catalogue of its own; the brand loader
  // then applies the base styles and src/data/threats/catalog.json.
  _resolvedBrandCss: null,
  _resolvedThreatCatalog: null,
};

// Risk model descriptor, read by src/data/risk-model/index.js. Node resolves the domain core through
// its compiled dist/, so it is built first when missing or stale.
ensureDomainCoreBuilt();
const { RISKFANT_DEFAULT_RISK_MODEL: riskModel, validateRiskModel } = await import(
  '@riskfant/domain-core/risk-model'
);
const riskModelCheck = validateRiskModel(riskModel);
if (!riskModelCheck.ok) {
  throw new Error(`[RKF] Risk model '${riskModel.id}' is inconsistent:\n  - ${riskModelCheck.errors.join('\n  - ')}`);
}

// Single-file MCP server of the release package: the in-app guide names its file, version and
// SHA-256. scripts/package-release.mjs bundles the same sources and stops on a different checksum.
const { buildMcpBundle } = await import(
  pathToFileURL(path.resolve(__dirname, 'open-core/scripts/bundle-mcp.mjs')).href
);
const { fileName, version: mcpVersion, sha256, bytes } = await buildMcpBundle();
const mcpServer = { fileName, version: mcpVersion, sha256, bytes };

export default defineConfig({
  plugins: [
    // Repository data files reach the bundle as reduced views (scripts/lib/data-projections.mjs).
    rkfBundleDataProjectionPlugin({ rootDir: __dirname }),
    rkfDropConsolePlugin(),
    rkfI18nCheckPlugin({ __dirname }),
    rkfFaviconPlugin({ source: path.resolve(brandDir, brand.assets.favicon) }),
    viteSingleFile(),
    // The three closeBundle steps run in this order on the written index.html: remove console.log
    // and debugger, embed SBOM/VEX, then pin the inline script and styles in the CSP.
    rkfProductionHygienePlugin(),
    rkfSupplyChainPlugin({ projectRoot: __dirname, version: packageJson.version, builtAt }),
    rkfCspHashPlugin(),
  ],
  // Build-time values the source reads as free identifiers.
  define: {
    __RKF_BRAND__: JSON.stringify(brandConfig),
    __RKF_RISK_MODEL__: JSON.stringify(riskModel),
    __RISKFANT_MCP_SERVER__: JSON.stringify(mcpServer),
  },
  resolve: {
    // Domain core (@riskfant/domain-core): the app consumes the TypeScript source directly. Each
    // subpath maps to its own source entry, the bare specifier to the facade.
    alias: [
      {
        find: /^@riskfant\/domain-core\/(.+)$/,
        replacement: path.resolve(__dirname, 'packages/domain-core/src/$1/index.ts'),
      },
      {
        find: /^@riskfant\/domain-core$/,
        replacement: path.resolve(__dirname, 'packages/domain-core/src/index.ts'),
      },
    ],
  },
  root: __dirname,
  build: {
    target: 'es2020',
    outDir: 'dist',
    cssCodeSplit: false,
    assetsInlineLimit: Infinity,
    emptyOutDir: true,
    // `rolldownOptions` is shared with the drop-console plugin, so its output.minify contribution
    // is merged.
    rolldownOptions: {
      input: path.resolve(__dirname, 'index.html'),
      // The app writes XLSX files with its own writer and never imports 'xlsx'. Marking the
      // specifier external keeps the bundler from resolving it at build time.
      external: ['xlsx'],
      output: {
        manualChunks: undefined,
        // Keep licence and attribution comment blocks (`@license`, `@preserve`, `/*!`) in the
        // artifact when minifying.
        comments: { legal: true },
      },
    },
  },
  server: {
    open: false,
    watch: {
      ignored: ['**/.git/**', '**/node_modules/**', '**/dist/**'],
    },
  },
  optimizeDeps: {
    // SheetJS is not resolved by Vite (see build.rolldownOptions.external). Excluding it keeps the
    // dependency scanner from treating the bare fallback import as a startup blocker.
    exclude: ['xlsx'],
    // jsPDF is imported dynamically only. Pre-bundling keeps the first PDF export after a cold
    // start of the development server from aborting the running import.
    include: ['jspdf', 'jspdf-autotable'],
    // Explicit target for the dependency pre-bundling of the development server.
    rolldownOptions: {
      transform: {
        target: 'es2020',
      },
    },
  },
});
