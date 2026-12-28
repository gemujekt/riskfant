#!/usr/bin/env node
// Undo takes back exactly one step: entries changed at other places in the meantime stay.
import assert from 'node:assert/strict';
import {
  recordStep,
  revertAdded,
  revertEntries,
  revertItems,
  revertValue,
} from '../src/ui-v2/lib/undo.js';
import { store } from '../src/ui-v2/lib/store.js';
import { oversight, writeOversight } from '../src/ui-v2/lib/oversight.js';
import { recordDecision } from '../src/oversight/decisions.js';
import { currentEvidence } from '../src/oversight/evidence.js';
import { saveCheck } from '../src/ui-v2/modules/nachweise/actions.js';
import * as M from '../src/ui-v2/modules/risiko/model.js';
import {
  changeCustomThreat,
  createCustomThreat,
  nextCustomNumber,
  removeCustomThreat,
} from '../src/ui-v2/modules/risiko/custom-threats.js';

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
{
  // A log loses the entries of the step and keeps the ones before and after it.
  const [first, step, later] = [1, 2, 3].map((version) => ({ version }));
  assert.deepEqual(revertAdded([first, step, later], [first], [first, step]), {
    next: [first, later],
    complete: true,
  });
  assert.deepEqual(revertAdded([first], [first], [first, step]).complete, false);
  assert.deepEqual(revertValue('b', 'a', 'b'), { next: 'a', complete: true });
  assert.deepEqual(revertValue('c', 'a', 'b'), { next: 'c', complete: false });
}
{
  // Several parts: each goes back on its own, or, when they belong together, none without the others.
  const step = (options) => {
    store.set('project', { name: 'A', owner: 'O' });
    store.set('system', { name: 'A' });
    const done = recordStep({ project: revertEntries, system: revertEntries }, options);
    store.set('project.name', 'B');
    store.set('system.name', 'B');
    const undo = done();
    store.set('project.owner', 'P');
    return undo;
  };
  assert.equal(step()(), true);
  assert.deepEqual(store.get('project'), { name: 'A', owner: 'P' });
  assert.deepEqual(store.get('system'), { name: 'A' });

  const single = step();
  store.set('project.name', 'C');
  assert.equal(single(), false);
  assert.equal(store.get('project.name'), 'C');
  assert.equal(store.get('system.name'), 'A');

  const together = step({ whole: true });
  store.set('project.name', 'C');
  assert.equal(together(), false);
  assert.equal(store.get('system.name'), 'B', 'nothing goes back');
}
{
  // Another assessment is open: the undo of the first one writes nothing there, not even when the
  // entry holds the same values.
  const undo = M.setEntry(3, (entry) => ({ ...entry, relevant: true }));
  const rated = M.snapshot('assessments');
  store.createAssessment({ name: 'Second' });
  store.set('assessments', rated);
  assert.equal(undo(), false);
  assert.equal(M.entryOf(3).relevant, true);
}
{
  // Own threats: later ratings stay, and a number is never given twice.
  store.createAssessment({ name: 'Own threats' });
  const own = (name) => {
    const number = nextCustomNumber();
    return { id: number, number, name, custom: true };
  };
  const names = () => store.get('customThreats').map((threat) => `${threat.id} ${threat.name}`);
  const log = () => (store.get('catalogVersions') || []).map((entry) => entry.type);

  const undoFirst = createCustomThreat(own('First'));
  M.setEntry(5, (entry) => ({ ...entry, relevant: true }));
  assert.equal(undoFirst(), true);
  assert.deepEqual([names(), log()], [[], []]);
  assert.deepEqual(Object.keys(store.get('assessments')), ['5']);

  const second = own('Second');
  assert.equal(second.number, 102, 'the number of the undone threat stays used');
  const undoSecond = createCustomThreat(second);
  M.setEntry(102, (entry) => ({ ...entry, relevant: true }));
  assert.equal(undoSecond(), false, 'rated since: threat and rating stay');
  assert.deepEqual([names(), log()], [['102 Second'], ['added']]);

  const undoChange = changeCustomThreat({ ...second, name: 'Renamed' }, 'note');
  createCustomThreat(own('Third'));
  assert.equal(undoChange(), true);
  assert.deepEqual([names(), log()], [['102 Second', '103 Third'], ['added', 'added']]);

  store.set('customIdCounter', undefined);
  const undoRemove = removeCustomThreat(M.threatByKey(103));
  assert.equal(nextCustomNumber(), 104, 'also without a stored counter');
  M.setEntry(6, (entry) => ({ ...entry, relevant: false }));
  assert.equal(undoRemove(), true);
  assert.deepEqual(names(), ['102 Second', '103 Third']);
  assert.equal(M.entryOf(6).relevant, false);
  assert.equal(nextCustomNumber(), 104);
}
{
  // The decision on the residual risk of an own threat ends and comes back with it.
  store.set('oversight', undefined);
  writeOversight((block) =>
    recordDecision(
      block,
      { key: '103', residual: { score: 9 } },
      { type: 'accept', decidedBy: 'Kim', reason: 'r', validUntil: '2027-03-01' },
      { modelId: 'm', now: '2026-12-27T10:00:00.000Z' },
    ),
  );
  const undoRemove = removeCustomThreat(M.threatByKey(103));
  assert.deepEqual([oversight().decisions, oversight().decisionHistory.length], [{}, 1]);
  assert.equal(undoRemove(), true);
  assert.deepEqual([oversight().decisions[103].decidedBy, oversight().decisionHistory], ['Kim', []]);
}
{
  // A check writes the evidence and the status of the measure: both go back, or none of them.
  store.set('oversight', undefined);
  const check = {
    result: 'effective',
    method: 'test',
    checkedBy: 'Kim',
    checkedAt: '2026-12-20',
    validUntil: '2027-12-20',
    reference: 'Case 118',
    note: '',
    fileName: '',
    sha256: '',
  };
  const states = () => [store.get('measures.items')[0].status, currentEvidence(oversight(), 'MSR-001')?.reference];
  store.set('measures.items', [{ id: 'MSR-001', title: 'A', status: 'implemented', links: [] }]);
  assert.equal(saveCheck('MSR-001', check)(), true);
  assert.deepEqual(states(), ['implemented', undefined]);
  assert.equal(store.get('oversight'), undefined, 'no empty block stays behind');
  const undo = saveCheck('MSR-001', check);
  M.writeMeasures((ms) => (ms.items[0].description = 'later'));
  assert.equal(undo(), false);
  assert.deepEqual(states(), ['verified', 'Case 118']);
}
console.log('Undo: ok');
