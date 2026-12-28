#!/usr/bin/env node
// Input of the open assessment that could not be stored stays while other assessments change, and
// nothing claims that it is stored before it is.
import assert from 'node:assert/strict';
import { installStoreBackend, store } from '../src/ui-v2/lib/store.js';

const clone = (value) => JSON.parse(JSON.stringify(value));
const named = (id) => ({ project: { name: id }, system: { name: id } });
/** A portfolio in memory. `full`: documents find no room; `refuse`: changes of the portfolio fail. */
function start() {
  const stored = new Map(['One', 'Two', 'Three'].map((id) => [id, named(id)]));
  const at = { active: 'Two', full: true, refuse: false, foreign: [] };
  const change = async (apply) => {
    if (at.refuse) return { ok: false, reason: 'quota' };
    apply();
    return { ok: true };
  };
  installStoreBackend({
    loadWorkspace: () => ({
      version: 1,
      activeId: at.active,
      items: [...stored].map(([id, doc]) => ({ id, name: doc.project.name, updatedAt: '2026-01-01T00:00:00.000Z', doc: clone(doc) })),
    }),
    async saveWorkspace(ws) {
      const open = ws.items.find((item) => item.id === ws.activeId);
      if (!open) return { ok: true, unchanged: true };
      if (JSON.stringify(open.doc) === JSON.stringify(stored.get(open.id))) return { ok: true, unchanged: true };
      if (at.full) return { ok: false, reason: 'quota' };
      if (open.id !== at.active) at.foreign.push(open.id);
      stored.set(open.id, clone(open.doc));
      return { ok: true };
    },
    kv: { get: () => null, set: () => true, del: () => {} },
    portfolio: {
      newId: () => 'New',
      create: ({ id, doc }) => change(() => stored.set(id, clone(doc))),
      open: async (id, load) => {
        const flushed = await store.flush();
        if (flushed?.ok === false) return flushed;
        const opened = await change(() => (at.active = id));
        return opened.ok && load() === false ? { ok: false, reason: 'assessment-not-loaded' } : opened;
      },
      rename: (id, name) => change(() => (stored.get(id).project.name = name)),
      remove: (id) => change(() => stored.delete(id)),
    },
  });
  return { at, stored };
}

const others = {
  'another one is deleted': () => store.deleteAssessment('One'),
  'another one is renamed': () => store.renameAssessment('One', 'Uno'),
  'the open one is copied': () => store.duplicateAssessment('Two', 'Copy'),
};
for (const refuse of [false, true])
  for (const [name, run] of Object.entries(others)) {
    const label = `${name}, ${refuse ? 'refused' : 'done'}`;
    const { at, stored } = start();
    store.set('project.owner', 'Input');
    assert.equal((await store.flush()).ok, false);
    at.refuse = refuse;
    run();
    assert.equal(await store.confirmed(), false, `${label}: not reported as stored`);
    assert.deepEqual([store.activeId, store.doc.project.owner, store.storageOk], ['Two', 'Input', false], label);
    at.full = false;
    assert.equal((await store.flush()).ok, true, label);
    assert.equal(stored.get('Two').project.owner, 'Input', label);
  }

// Input that is about to be saved is no different.
{
  const { at, stored } = start();
  at.full = false;
  store.set('project.owner', 'Just typed');
  store.deleteAssessment('One');
  assert.equal(await store.confirmed(), true);
  assert.deepEqual([store.doc.project.owner, stored.get('Two').project.owner], ['Just typed', 'Just typed']);
}

// The open assessment itself is deleted: that needs no room, and a failure gives its input back.
{
  const { at, stored } = start();
  store.set('project.owner', 'Input');
  await store.flush();
  store.deleteAssessment('Two');
  await store.confirmed();
  assert.deepEqual([store.activeId, [...stored.keys()], at.foreign], ['One', ['One', 'Three'], []]);
  assert.equal(store.doc.project.owner, undefined, 'its input does not move to another assessment');
}
{
  const { at, stored } = start();
  store.set('project.owner', 'Input');
  await store.flush();
  at.refuse = true;
  store.deleteAssessment('Two');
  await store.confirmed();
  assert.deepEqual([store.activeId, store.doc.project.owner, stored.get('Two').project.owner], ['Two', 'Input', undefined]);
}
console.log('Input that is not stored: ok');
process.exit(0);
