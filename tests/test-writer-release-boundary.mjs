#!/usr/bin/env node
/** The boundary before the single writer releases its authority calls its callbacks directly and in order. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { onWriterRelease, runWriterRelease } from '../src/core/writer-release-boundary.js';

const calls = [];
const off = onWriterRelease((e) => calls.push(['a', e.detail.reason]));
onWriterRelease(() => {
  throw new Error('one failure does not stop the others');
});
onWriterRelease((e) => calls.push(['b', e.detail.reason]));
runWriterRelease({ reason: 'page-suspended' });
assert.deepEqual(calls, [
  ['a', 'page-suspended'],
  ['b', 'page-suspended'],
]);
off();
runWriterRelease({ reason: 'handover' });
assert.deepEqual(calls.slice(2), [['b', 'handover']]);

// Both places that give up the authority go through the direct call.
const source = fs.readFileSync(new URL('../src/core/single-writer-bootstrap.js', import.meta.url), 'utf8');
assert.equal(source.match(/announceRelease\(\{/g).length, 2);
assert.equal(source.match(/dispatchEvent\(new CustomEvent\('rkf:single-writer-before-release'/g).length, 1);
console.log('test-writer-release-boundary: all checks green');
