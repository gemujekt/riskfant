#!/usr/bin/env node
/**
 * tests/test-csp-hash-inline-styles.mjs
 *
 * Regression gate for scripts/vite-plugins/csp-hash.mjs.
 *
 * The bundled JavaScript contains the string
 * `/<style\b[^>]*>([\s\S]*?)<\/style>/gi` (src/ui-v2/lib/brand.js). A flat regex
 * over the whole document would start a "style element" inside the inline
 * `<script>` and run on to the `</style>` of the real stylesheet behind the
 * script, so the hash of the real CSS would never be pinned and the browser
 * would block it under the strict CSP.
 *
 * The plugin reads inline elements the way the HTML parser does
 * (`collectInlineElements`): comments are skipped, script text is raw text up
 * to the first `</script>` and is never searched for further tags.
 *
 * Run:
 *   node tests/test-csp-hash-inline-styles.mjs
 */

import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectInlineElements,
  collectStyleAttributes,
  rkfCspHashPlugin,
} from '../scripts/vite-plugins/csp-hash.mjs';
import { findCspMeta } from '../scripts/lib/csp-meta.mjs';

const sha = (body) =>
  `'sha256-${crypto.createHash('sha256').update(body, 'utf8').digest('base64')}'`;

const BOOT_STYLE = 'html.rkf-boot-pending body{visibility:hidden}';
const REAL_STYLE = '.rkf-real{color:#0a6b4f}body{margin:0}';
// Script text exactly in the shape the bundler emits: a regex literal and a
// string literal that both look like style elements, plus a `<styleSheet>`
// workbook XML string. None of them is a style element of the document.
const SCRIPT_BODY = [
  'const strip=t=>t.replace(/<style\\b[^>]*>([\\s\\S]*?)<\\/style>/gi,"");',
  // Bundlers escape `</` in strings as `<\/`, so this style text has no
  // closing tag a flat regex could stop at: it ran on to the real stylesheet.
  'const fake="<style>.rkf-fake{color:red}<\\/style>";',
  'const xml="<styleSheet><fonts/></styleSheet>";',
  'console.info(strip, fake, xml);',
].join('');

const FIXTURE = `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:">
  <!-- <style>.rkf-comment{}</style> -->
  <style>${BOOT_STYLE}</style>
  <script type="module" crossorigin>${SCRIPT_BODY}</script>
  <style rel="stylesheet" crossorigin>${REAL_STYLE}</style>
</head>
<body><div class="rkf-real">x</div></body>
</html>
`;

// 1) Tokenizer: exactly the two real style elements and the one script.
{
  const { scripts, styles } = collectInlineElements(FIXTURE);
  assert.equal(scripts.length, 1, 'exactly one inline script');
  assert.equal(scripts[0].body, SCRIPT_BODY, 'script body is the raw text up to </script>');
  assert.deepEqual(
    styles.map((s) => s.body),
    [BOOT_STYLE, REAL_STYLE],
    'only real <style> elements of the document, none from the script or the comment',
  );
  const withSrc = collectInlineElements('<script src="./a.js"></script><style>a{}</style>');
  assert.equal(withSrc.scripts.length, 0, 'scripts with src= are not inline scripts');
  assert.deepEqual(
    withSrc.styles.map((s) => s.body),
    ['a{}'],
  );
  assert.deepEqual(
    collectInlineElements('<STYLE>b{}</STYLE ><styleSheet>c</styleSheet>').styles.map(
      (s) => s.body,
    ),
    ['b{}'],
    'tag names are case-insensitive, <styleSheet> is not a style element',
  );
  console.log('  ok collectInlineElements reads script text as raw text');
}

// 2) Plugin end-to-end on the fixture: the hash of the real style is pinned.
{
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rkf-csp-hash-'));
  try {
    fs.writeFileSync(path.join(dir, 'index.html'), FIXTURE, 'utf8');
    const plugin = rkfCspHashPlugin();
    plugin.configResolved({ root: dir, build: { outDir: '.' } });
    const log = console.log;
    console.log = () => {};
    try {
      await plugin.closeBundle.handler();
    } finally {
      console.log = log;
    }
    const out = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');
    const csp = findCspMeta(out)?.contentValue || '';
    const directive = (name) =>
      (csp.match(new RegExp(`${name}\\s+([^;]*)`)) || [])[1]?.trim().split(/\s+/) || [];
    const styleSrc = directive('style-src');
    const scriptSrc = directive('script-src');

    assert.ok(!csp.includes("'unsafe-inline'"), `CSP must not keep 'unsafe-inline': ${csp}`);
    assert.ok(styleSrc.includes(sha(REAL_STYLE)), `real stylesheet hash missing: ${styleSrc}`);
    assert.ok(styleSrc.includes(sha(BOOT_STYLE)), `boot style hash missing: ${styleSrc}`);
    const styleHashes = styleSrc.filter((t) => t.startsWith("'sha256-"));
    assert.deepEqual(
      [...styleHashes].sort(),
      [sha(BOOT_STYLE), sha(REAL_STYLE)].sort(),
      'exactly the real style elements are hashed (no fake from the script)',
    );
    assert.ok(
      !styleSrc.includes(sha('.rkf-fake{color:red}')),
      'style text in the script is not hashed',
    );
    assert.deepEqual(
      scriptSrc.filter((t) => t.startsWith("'sha256-")),
      [sha(SCRIPT_BODY)],
      'the inline script is hashed from its raw text',
    );
    assert.ok(scriptSrc.includes("'self'"), 'other script-src tokens are kept');
    assert.match(csp, /img-src 'self' data:/, 'other directives stay unchanged');
    console.log('  ok plugin pins exactly the real style elements');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

// 3) style="..." attributes: values as the browser reads them, none from comments.
{
  assert.deepEqual(
    collectStyleAttributes(
      `<p style="color:red"><p style='margin:0'><p STYLE = "a:b"><!-- <p style="x:y"> --><p style="">`,
    ),
    ['color:red', 'margin:0', 'a:b'],
    'double and single quotes, any case, no comments, no empty values',
  );
  assert.deepEqual(
    collectStyleAttributes(
      '<p style="font-family:&quot;A&#34;,&apos;B&#39;,&#x27;C&#X22;;content:&lt;&amp;&gt;">',
    ),
    [`font-family:"A",'B','C";content:<&>`],
    'character references are decoded',
  );
  assert.deepEqual(
    collectStyleAttributes('<p style="content:&amp;quot;&amp;lt;">'),
    ['content:&quot;&lt;'],
    'each character reference is decoded once, as the HTML parser does',
  );
  assert.deepEqual(
    collectStyleAttributes('<!-- a --><p <!-- b --> style="top:0"><!-<!-- c -->- <p style="left:0"> -->'),
    ['top:0', 'left:0'],
    'text around a comment is never joined to a new comment',
  );
  console.log('  ok style attributes are read as the browser reads them');
}

console.log('CSP hash inline styles: ok');
