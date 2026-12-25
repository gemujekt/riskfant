#!/usr/bin/env node
// The logo of a custom brand is parsed without its <style> blocks, because the delivery CSP refuses
// them; their rules move into an adopted stylesheet. No style element may remain in the markup.
import assert from 'node:assert/strict';
import { splitLogoStyles } from '../src/ui-v2/lib/brand.js';

assert.deepEqual(
  splitLogoStyles(
    '<svg><style>.a{fill:red}</style><path class="a"/><STYLE type="text/css"><![CDATA[.b{fill:blue}]]></STYLE></svg>',
  ),
  { markup: '<svg><path class="a"/></svg>', rules: ['.a{fill:red}', '.b{fill:blue}'] },
);
assert.deepEqual(splitLogoStyles('<svg><path/></svg>'), { markup: '<svg><path/></svg>', rules: [] });

// Cutting one block must not leave a new one behind.
const nested = splitLogoStyles('<svg><sty<style>.a{}</style>le>.b{}</style><path/></svg>');
assert.doesNotMatch(nested.markup, /<style\b/i);
assert.match(nested.markup, /<path\/>/);

console.log('Brand logo styles: ok');
