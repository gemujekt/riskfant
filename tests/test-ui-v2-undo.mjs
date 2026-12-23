#!/usr/bin/env node
// Undo takes back exactly one step: entries changed at other places in the meantime stay.
import assert from 'node:assert/strict';
import { revertEntries, revertItems } from '../src/ui-v2/lib/undo.js';

const before = { 10: { text: 'a' }, 12: { relevant: null } };
const after = { 10: { text: 'a' }, 12: { relevant: false } };
{
  const current = { 10: { text: 'later entry' }, 12: { relevant: false }, 13: { relevant: true } };
  assert.deepEqual(revertEntries(current, before, after), {
    next: { 10: { text: 'later entry' }, 12: { relevant: null }, 13: { relevant: true } },
    complete: true,
  });
}
{
  // The entry itself was changed since: it stays, and the caller learns it.
  const current = { 10: { text: 'a' }, 12: { relevant: false, note: 'n' } };
  assert.deepEqual(revertEntries(current, before, after), { next: current, complete: false });
}
{
  // An entry the step created goes away again.
  assert.deepEqual(revertEntries({ 1: 'x', 2: 'y' }, { 1: 'x' }, { 1: 'x', 2: 'y' }).next, {
    1: 'x',
  });
}
{
  const a = { id: 'A', status: 'open' };
  const b = { id: 'B', status: 'open' };
  const c = { id: 'C', status: 'open' };
  assert.deepEqual(revertItems([{ ...a, status: 'done' }, b, c], [a], [a, b]), {
    next: [{ ...a, status: 'done' }, c],
    complete: true,
  });
  assert.deepEqual(revertItems([b], [a, b], [b]).next, [b, a]);
}
console.log('Undo: ok');
