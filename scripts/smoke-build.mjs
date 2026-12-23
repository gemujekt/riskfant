#!/usr/bin/env node
// Browser smoke test of the built single file: loads dist/index.html in
// headless Chromium (Playwright), waits for the interface and fails on page errors, console errors or
// the storage error screen, and checks that the page area of the main routes fills the window. Usage: node scripts/smoke-build.mjs [path-to-index.html]
import { chromium } from '@playwright/test';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const file = path.resolve(process.argv[2] || 'dist/index.html');
const browser = await chromium.launch();
const problems = [];
try {
  for (const locale of ['de-DE', 'en-US']) {
    const context = await browser.newContext({ locale, viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('pageerror', (e) => problems.push(`${locale} pageerror: ${e.message}`));
    page.on('console', (m) => {
      if (m.type() === 'error') problems.push(`${locale} console: ${m.text()}`);
    });
    await page.goto(pathToFileURL(file).href);
    await page.waitForTimeout(2500);
    const text = await page.locator('body').innerText();
    if (/Fehlercode|Error code|is not defined/i.test(text)) problems.push(`${locale} error screen: ${text.slice(0, 200)}`);
    const title = await page.title();
    if (!/riskfant/i.test(title)) problems.push(`${locale} unexpected title: ${title}`);
    const interactive = await page.locator('button, a[href], [role="button"]').count();
    if (interactive < 5) problems.push(`${locale} interface did not render (${interactive} controls)`);
    // Layout: the page area of every main route fills the window below the header.
    for (const route of ['uebersicht', 'risiko/bedrohungen', 'massnahmen', 'export', 'portfolio']) {
      await page.evaluate((r) => (location.hash = '#/' + r), route);
      await page.waitForTimeout(400);
      const box = await page.locator('main').first().boundingBox();
      if (!box || box.height < 600) problems.push(`${locale} #/${route}: page area ${box ? Math.round(box.height) : 0}px high`);
    }
    console.log(`${locale}: title "${title}", ${interactive} controls`);
    await context.close();
  }
} finally {
  await browser.close();
}
if (problems.length) {
  console.error('FAIL smoke\n  ' + problems.join('\n  '));
  process.exit(1);
}
console.log('ok smoke (de-DE, en-US)');
