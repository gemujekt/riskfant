// Browser tests of the built single file (npm run test:e2e). They open dist/index.html from disk, or the
// file named in RKF_APP, in German and English.
import { defineConfig } from '@playwright/test';
import path from 'node:path';

export const APP = path.resolve(process.env.RKF_APP || new URL('../../dist/index.html', import.meta.url).pathname.replaceAll('%20', ' '));
const viewport = { width: 1440, height: 900 };

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.mjs',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: true,
  workers: Number(process.env.RKF_WORKERS || 2),
  reporter: [['list']],
  outputDir: process.env.RKF_OUT || '../../node_modules/.cache/e2e',
  use: { viewport, acceptDownloads: true, screenshot: 'only-on-failure', actionTimeout: 10_000 },
  projects: [
    { name: 'de', use: { locale: 'de-DE', colorScheme: 'light' } },
    { name: 'en', use: { locale: 'en-US', colorScheme: 'light' } },
    { name: 'de-dark', use: { locale: 'de-DE', colorScheme: 'dark' }, grep: /@dark/ },
  ],
});
