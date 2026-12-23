#!/usr/bin/env node
/**
 * tests/test-csp-meta-parser.mjs
 *
 * Regression gate for scripts/lib/csp-meta.mjs.
 *
 * ROOT CAUSE guarded here: a call site that locates the delivered CSP
 * `<meta http-equiv="Content-Security-Policy" content="…">` tag with a
 * hand-rolled literal regex matches only one exact attribute order and quote
 * style. A Vite/Rolldown bump, HTML beautifier, or hand-edited fixture that
 * reorders attributes or swaps quote styles makes such a regex silently stop
 * matching — the CSP hardening step then no-ops with only a console.warn,
 * shipping an artefact whose CSP either keeps `'unsafe-inline'` or drifts
 * from the actual inline script/style hashes. Every call site therefore uses
 * the shared parser.
 *
 * This test asserts `findCspMeta`/`replaceCspMeta` correctly handle a
 * permutation matrix of attribute order, quoting and casing (the exact
 * fixture set every call site's own tests should also exercise — see
 * `CSP_META_TEST_FIXTURES`), plus edge cases (no CSP tag at all, multiple
 * `<meta>` tags, throwing on rewrite-without-a-tag).
 *
 * Run:
 *   node tests/test-csp-meta-parser.mjs
 */

import assert from 'node:assert/strict';
import {
  findCspMeta,
  renderCspMeta,
  replaceCspMeta,
  CSP_META_TEST_FIXTURES,
} from '../scripts/lib/csp-meta.mjs';

let pass = 0;

function ok(cond, label) {
  assert.ok(cond, label);
  console.log(`  ok ${label}`);
  pass++;
}

console.log('=== CSP-Meta-Parser Permutations ===');

// ── A. findCspMeta() must find + correctly extract every permutation ───────
for (const fx of CSP_META_TEST_FIXTURES) {
  const found = findCspMeta(fx.html);
  ok(found !== null, `findCspMeta finds tag: ${fx.label}`);
  ok(
    found && found.contentValue === fx.expectedContent,
    `findCspMeta extracts correct content value: ${fx.label}`,
  );
}

// ── B. replaceCspMeta() round-trips every permutation ───────────────────────
const NEW_DIRECTIVE = "default-src 'none'; script-src 'self' 'sha256-AAAA='";
for (const fx of CSP_META_TEST_FIXTURES) {
  const out = replaceCspMeta(fx.html, NEW_DIRECTIVE);
  ok(
    out.includes(renderCspMeta(NEW_DIRECTIVE)),
    `replaceCspMeta writes the new directive verbatim: ${fx.label}`,
  );
  ok(
    !out.includes(fx.expectedContent) || fx.expectedContent === NEW_DIRECTIVE,
    `replaceCspMeta removes the old content value: ${fx.label}`,
  );
  // Everything outside the tag must be untouched (head/body wrapper survives).
  ok(
    out.includes('<body></body></html>'),
    `replaceCspMeta preserves surrounding HTML: ${fx.label}`,
  );
  // Idempotent / re-parseable: the freshly rendered tag must itself be found again.
  const reFound = findCspMeta(out);
  ok(
    reFound !== null && reFound.contentValue === NEW_DIRECTIVE,
    `output of replaceCspMeta is itself parseable: ${fx.label}`,
  );
}

console.log('=== CSP-Meta-Parser Edge Cases ===');

// ── C. No CSP meta tag at all → findCspMeta returns null, no throw ─────────
{
  const html = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body></body></html>';
  ok(findCspMeta(html) === null, 'findCspMeta returns null when no CSP meta tag exists');
}

// ── D. A non-CSP <meta http-equiv> must not be mistaken for the CSP tag ────
{
  const html =
    '<!DOCTYPE html><html><head>' +
    '<meta http-equiv="X-UA-Compatible" content="IE=edge">' +
    '</head><body></body></html>';
  ok(findCspMeta(html) === null, 'findCspMeta ignores unrelated http-equiv meta tags');
}

// ── E. Multiple <meta> tags: CSP tag anywhere among others is still found ───
{
  const html =
    '<!DOCTYPE html><html><head>' +
    '<meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">' +
    '<meta name="referrer" content="no-referrer">' +
    '</head><body></body></html>';
  const found = findCspMeta(html);
  ok(found !== null, 'findCspMeta finds the CSP tag amongst unrelated meta tags');
  ok(
    found && found.contentValue === "default-src 'self'",
    'findCspMeta extracts the right content amongst siblings',
  );
}

// ── F. replaceCspMeta() throws (not silently no-ops) when no tag exists ────
{
  const html = '<!DOCTYPE html><html><head></head><body></body></html>';
  assert.throws(
    () => replaceCspMeta(html, "default-src 'none'"),
    /no <meta http-equiv="Content-Security-Policy"> tag found/,
    'replaceCspMeta throws (hard failure) instead of silently no-op-ing',
  );
  console.log('  ok replaceCspMeta throws (hard failure) instead of silently no-op-ing');
  pass++;
}

// ── G. renderCspMeta() produces the canonical, repo-wide serialization ─────
{
  const rendered = renderCspMeta("default-src 'self'");
  ok(
    rendered === '<meta http-equiv="Content-Security-Policy" content="default-src \'self\'">',
    'renderCspMeta serializes using the canonical http-equiv-then-content, double-quoted shape',
  );
}

console.log(`\nAll ${pass} CSP-meta-parser assertions passed.`);
