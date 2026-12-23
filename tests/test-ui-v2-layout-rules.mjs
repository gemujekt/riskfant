#!/usr/bin/env node
/**
 * Layout rules of the interface that the browser suite checks, pinned at
 * the style source so a regression shows without a build.
 */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = (name) =>
  readFileSync(new URL(`../src/ui-v2/styles/${name}.css`, import.meta.url), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );

// One scroll area per window: text areas in the work area
// grow with their content, the pane scrolls; only dialogs and popovers cap them.
{
  const components = css('components');
  const rules = [...components.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({
    selector: m[1].trim(),
    body: m[2],
  }));
  const textarea = rules.filter((r) => /textarea\.input\b/.test(r.selector));
  assert.ok(textarea.length > 0, 'text area rules present');
  for (const rule of textarea) {
    if (/max-height/.test(rule.body)) {
      assert.match(
        rule.selector,
        /^:is\(dialog, \.pop\) textarea\.input$/,
        `max-height only inside dialogs and popovers (${rule.selector})`,
      );
    }
  }
  assert.ok(
    textarea.some((r) => r.selector === 'textarea.input' && /field-sizing:\s*content/.test(r.body)),
    'text areas grow with their content',
  );
}

// Overview: with three module cards the long KI-Risiko-Check
// card stands left and the two compact cards stack right from laptop width on
// (1280 px included), so no card leaves an empty area next to a longer one.
{
  const views = css('views');
  const media = views.match(
    /@media \(min-width: (\d+)px\) \{\s*\.ov-tiles:has\(> \.ov-tile:nth-child\(3\):last-child\) \{ grid-template-columns: minmax\(0, 1\.25fr\) minmax\(0, 1fr\); \}/,
  );
  assert.ok(media, 'two-column overview rule present');
  assert.ok(Number(media[1]) <= 1200, `two columns from 1200 px at the latest (${media[1]} px)`);
}

console.log('UI v2 layout rules: passed');
