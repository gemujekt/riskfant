#!/usr/bin/env node
// Multi-line fields store while typing. A field that stores only when it is left loses its text when
// the page closes with the cursor in it. The shared field does it right, and no other multi-line field
// of the interface may leave out the input event.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as espree from 'espree';

globalThis.document = {
  createElement: (tag) => ({
    tagName: tag.toUpperCase(),
    on: {},
    addEventListener(name, fn) {
      this.on[name] = fn;
    },
    setAttribute() {},
    append() {},
  }),
  createTextNode: (text) => ({ nodeType: 3, text }),
};
const { storedTextArea } = await import('../src/ui-v2/lib/stored-text.js');
const { store } = await import('../src/ui-v2/lib/store.js');
{
  const events = [];
  store.subscribe((e) => e.type === 'doc' && events.push(e.path));
  const write = (text) => store.set('gdpr.note', text, { silent: true });
  const field = storedTextArea({ value: '', path: 'gdpr.note', write });
  field.on.input({ target: { value: 'typed' } });
  assert.equal(store.get('gdpr.note'), 'typed', 'stored with the input');
  assert.deepEqual(events, [], 'without drawing the view again');
  field.on.change({ target: { value: 'typed' } });
  assert.deepEqual(events, [], 'the next field gets the focus first');
  await new Promise((resolve) => setTimeout(resolve));
  assert.deepEqual(events, ['gdpr.note'], 'drawn when the field is left');
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../src/ui-v2');
const files = fs
  .readdirSync(ROOT, { recursive: true })
  .filter((name) => name.endsWith('.js'))
  .map((name) => path.join(ROOT, name));
const missing = [];
let fields = 0;
for (const file of files) {
  const visit = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.forEach(visit);
    const [tag, attrs] = node.type === 'CallExpression' && node.callee.name === 'h' ? node.arguments : [];
    if (tag?.value === 'textarea') {
      fields += 1;
      if (!attrs?.properties?.some((p) => p.key?.name === 'oninput'))
        missing.push(`${path.relative(ROOT, file)}:${node.loc.start.line}`);
    }
    Object.values(node).forEach(visit);
  };
  visit(
    espree.parse(fs.readFileSync(file, 'utf8'), {
      ecmaVersion: 'latest',
      sourceType: 'module',
      loc: true,
    }),
  );
}
assert.ok(fields > 5, `multi-line fields found: ${fields}`);
assert.deepEqual(missing, [], 'multi-line fields that do not store or note the input');
console.log(`Multi-line fields store while typing (${fields} checked).`);
