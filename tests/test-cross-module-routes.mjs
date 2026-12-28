#!/usr/bin/env node
// Ways between the modules: every link, button and next step leads to a view that exists, every view can
// be reached, and every entry of the navigation has a view behind it.
// Run: node tests/test-cross-module-routes.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../src/', import.meta.url);
const files = readdirSync(root, { recursive: true })
  .filter((name) => /^(ui-v2|oversight)\/.*\.js$/.test(name))
  // Comments describe routes as examples.
  .map((name) => [name, readFileSync(new URL(name, root), 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')]);

const views = new Set();
for (const [, code] of files)
  for (const [, route] of code.matchAll(/registerView\(\{\s*route: '([^']+)'/g)) {
    assert.equal(views.has(route), false, `${route} is registered once`);
    views.add(route);
  }
assert.ok(views.size >= 16, `views found: ${views.size}`);

const ROUTE = "([a-z][a-z]*(?:/[a-z]+)?)(?=[?'`$])";
const WAYS = [`\\bgo\\([\`']${ROUTE}`, `\\broute: [\`']${ROUTE}`, `#/${ROUTE}`, `\\bown\\([^)]*?, \\{[^}]*\\}, [\`']${ROUTE}`];
const reached = new Map();
for (const [name, source] of files) {
  // In the export cards of the AI Risk Check, go() starts an export.
  const code = /const go = \(/.test(source) ? source.replace(/\bgo\(/g, 'start(') : source;
  for (const way of WAYS)
    for (const [, route] of code.matchAll(new RegExp(way, 'g'))) reached.set(route, [...(reached.get(route) || []), name]);
}
for (const [route, from] of reached) assert.ok(views.has(route), `${from[0]} leads to ${route}, which is no view`);
for (const route of views) assert.ok(reached.has(route), `${route} can be reached`);
console.log(`Ways between ${views.size} views: ok`);
