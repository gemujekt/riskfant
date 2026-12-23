#!/usr/bin/env node
// Smoke test of the development server: starts Vite as `npm run dev` does on a free port,
// loads the start page in headless Chromium (Playwright) and fails on a module that cannot be served,
// on page errors, console errors or the storage error screen. The production build removes branches
// that are switched off at build time; the development server does not, so it is checked on its own.
// Usage: node scripts/smoke-dev-server.mjs
import { createServer as createNetServer } from 'node:net';
import { chromium } from '@playwright/test';

const freePort = () =>
  new Promise((resolve, reject) => {
    const srv = createNetServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
  });

const { createServer } = await import('vite');
const port = await freePort();
const server = await createServer({
  configFile: 'vite.config.js',
  logLevel: 'error',
  server: { host: '127.0.0.1', port, strictPort: true, open: false },
});
await server.listen();
const base = `http://127.0.0.1:${port}`;
const problems = [];
let browser;
try {
  for (const p of ['/', '/src/bootstrap.js', '/src/ui-v2/app.js']) {
    const res = await fetch(base + p);
    if (res.status !== 200) problems.push(`${p}: HTTP ${res.status}`);
  }
  browser = await chromium.launch();
  for (const locale of ['de-DE', 'en-US']) {
    const context = await browser.newContext({ locale });
    const page = await context.newPage();
    page.on('pageerror', (e) => problems.push(`${locale} pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`${locale} console: ${m.text()}`);
    });
    page.on('response', (r) => {
      if (r.url().startsWith(base) && r.status() >= 400) problems.push(`${locale} ${r.status()} ${r.url().slice(base.length)}`);
    });
    await page.goto(base + '/');
    // The unbundled modules load one by one; a busy machine needs longer than a fixed pause.
    await page.locator('main button').first().waitFor({ timeout: 90_000 }).catch(() => {});
    await page.waitForTimeout(500);
    const text = await page.locator('body').innerText();
    if (/Fehlercode|Error code|is not defined/i.test(text)) problems.push(`${locale} error screen: ${text.slice(0, 200)}`);
    const title = await page.title();
    if (!/riskfant/i.test(title)) problems.push(`${locale} unexpected title: ${title}`);
    const interactive = await page.locator('button, a[href], [role="button"]').count();
    if (interactive < 5) problems.push(`${locale} interface did not render (${interactive} controls)`);
    console.log(`${locale}: title "${title}", ${interactive} controls`);
    await context.close();
  }
} finally {
  await browser?.close();
  await server.close();
}
if (problems.length) {
  console.error('FAIL dev server smoke\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('ok dev server smoke (de-DE, en-US)');
