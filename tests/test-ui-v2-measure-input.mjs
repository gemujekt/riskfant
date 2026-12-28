#!/usr/bin/env node
// Input about measures that is not saved yet: which of it counts, and what makes it go away.
import assert from 'node:assert/strict';
import { moveThreatDrafts } from '../src/ui-v2/lib/drafts.js';
import { store } from '../src/ui-v2/lib/store.js';
import {
  draftOf,
  editField,
  hasUnsavedMeasureInput,
  measureInput,
} from '../src/ui-v2/modules/risiko/measure-input.js';

const unsaved = (text, change) => {
  assert.equal(hasUnsavedMeasureInput(), false, `before: ${text}`);
  change();
  assert.equal(hasUnsavedMeasureInput(), true, text);
};
store.createAssessment({ name: 'First' });
const first = store.activeId;
const measure = (status) => ({ id: 'MSR-001', title: 'A', description: 'old', status });
store.set('measures.items', [measure('implemented')]);
store.set('assessments', { 1: { relevant: true }, 2: { relevant: false } });

const draft = draftOf('MSR-001');
draft.edit = {};
draft.status = { to: 'planned', errors: [] };
draft.check = { result: '', reference: '', touched: false };
measureInput().form = {};
assert.equal(hasUnsavedMeasureInput(), false, 'open forms alone are no input');

unsaved('edited field', () => editField(draft, 'description', 'new', 'old'));
editField(draft, 'description', 'old', 'old');
assert.deepEqual(draft.edit, {}, 'back at the stored value');
unsaved('emptied field', () => editField(draft, 'description', '', 'old'));
draft.edit = null;
unsaved('field of the status form', () => (draft.statusFields.note = 'n'));
draft.status = null;
unsaved('comment', () => (draft.comment = 'c'));
draft.comment = ' ';
unsaved('emptied ticket number', () => (draft.ticket = ''));
draft.ticket = null;
unsaved('check of the effectiveness', () => {
  draft.check.reference = 'Case 118';
  draft.check.touched = true;
});
store.set('measures.items', [measure('rejected')]);
assert.equal(hasUnsavedMeasureInput(), false, 'a rejected measure shows no form of a check');
store.set('measures.items', [measure('verified')]);
assert.equal(hasUnsavedMeasureInput(), true, 'the entries are there again with the form');
draft.check = null;
unsaved('threat of a new measure', () => (measureInput().form.threats = ['7']));
measureInput().form.threats = [];
unsaved('new measure', () => (measureInput().form.owner = 'Kim'));
measureInput().form = null;
unsaved('own measure at a relevant threat', () => (measureInput().own[1] = 'x'));
delete measureInput().own[1];
measureInput().own[2] = 'x';
draftOf('MSR-999').comment = 'x';
assert.equal(hasUnsavedMeasureInput(), false, 'no field shows this input any more');

// Another assessment shows its own input; the first one keeps what was typed there.
draft.comment = 'c';
draft.check = { reference: 'Case 118', touched: true };
store.createAssessment({ name: 'Second' });
assert.equal(draftOf('MSR-001').comment, '');
assert.equal(draftOf('MSR-001').check, null);
assert.equal(hasUnsavedMeasureInput(), true, 'the page still holds the input of the first one');
store.openAssessment(first);
assert.equal(draftOf('MSR-001').comment, 'c');
assert.equal(draftOf('MSR-001').check.reference, 'Case 118');

// Another catalogue: only what was typed at its threats goes, or moves with the threat.
measureInput().form = { title: 'New', threats: ['1', '101'] };
measureInput().own = { 1: 'x', 101: 'y' };
moveThreatDrafts((key) => ({ 101: '105' })[key] || null);
assert.deepEqual(measureInput().own, { 105: 'y' });
assert.deepEqual(measureInput().form, { title: 'New', threats: ['105'] });
moveThreatDrafts(() => null);
assert.deepEqual(measureInput().own, {});
assert.deepEqual(measureInput().form, { title: 'New', threats: [] });
assert.equal(draftOf('MSR-001').comment, 'c');

// Other content in the same assessment.
store.replaceDoc({ measures: { items: [{ id: 'MSR-001', title: 'Other' }] } });
assert.equal(draftOf('MSR-001').comment, '');
assert.equal(draftOf('MSR-001').check, null);
assert.equal(hasUnsavedMeasureInput(), false);
console.log('Unsaved input about measures: ok');
