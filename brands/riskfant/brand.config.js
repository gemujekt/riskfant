/**
 * @file brands/riskfant/brand.config.js
 * Brand of riskfant: product name, palette, PDF settings and logo files.
 *
 * vite.config.js embeds this object, together with the logo files it names, in the bundle as
 * __RKF_BRAND__ (read by src/brand/brand-loader.js and the exports).
 */
import fs from 'node:fs';

const packageJson = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));

export default {
  // ── Metadata ───────────────────────────────────────────────────────────────
  meta: {
    id: 'riskfant',
    appName: 'riskfant',
    appTitle: 'riskfant',
    brandProfileVersion: '1.0',
    // Header text next to the wordmark: empty, the wordmark carries the name.
    logoText: '',
    // Version label of the application (footer, diagnostics, backups), from package.json.
    version: `v${String(packageJson.version).replace(/^v/i, '')}`,
    uiTheme: 'riskfant',
    // Accessible name of the logo.
    logoLabel: 'riskfant',
  },

  // ── Colour palette ─────────────────────────────────────────────────────────
  // Applied by the brand loader at start. Status colours keep their usual meaning.
  colors: {
    light: {
      accent: '#b64a1b',
      bgPrimary: '#ffffff',
      bgSecondary: '#f8f6f3',
      bgCard: '#ffffff',
      bgHover: '#f6f5f2',
      textPrimary: '#263244',
      textSecondary: '#586578',
      textTertiary: '#5c6878',
      infoText: '#374151',
      success: '#16a34a',
      warning: '#ca8a04',
      danger: '#dc2626',
      borderLight: '#dce2e9',
      borderMed: '#c4ccd6',
      borderDark: '#7d8796',
    },
    dark: {
      accent: '#f26b2e',
      bgPrimary: '#12161c',
      bgSecondary: '#171c23',
      bgCard: '#1c222b',
      bgHover: '#232a34',
      textPrimary: '#e8edf4',
      textSecondary: '#c3cbd6',
      textTertiary: '#aab4c1',
      infoText: '#e0e7ff',
      success: '#4ade80',
      warning: '#facc15',
      danger: '#f87171',
      borderLight: '#313a46',
      borderMed: '#46515f',
      borderDark: '#7f8b9b',
    },
  },

  // ── PDF exports ────────────────────────────────────────────────────────────
  pdf: {
    headerTitle: '', // Empty: no company name in the PDF, the wordmark carries the name
    filenamePrefix: 'riskfant',
    headerTextColor: [26, 26, 24], // #1a1a18
    accentColor: [182, 74, 27], // #b64a1b, riskfant accent
    logoHeight: 9.5, // mm, height of the logo in the PDF header
    logoAspectRatio: 390 / 106, // width / height of the riskfant wordmark (viewBox 390 x 106)
  },

  // ── Assets (paths relative to this folder) ─────────────────────────────────
  assets: {
    favicon: './themes/riskfant/favicon.svg',
    logo: './themes/riskfant/logo.svg',
    logoPdf: './themes/riskfant/logo-pdf.svg',
  },
};
