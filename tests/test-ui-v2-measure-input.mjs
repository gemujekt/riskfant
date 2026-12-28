#!/usr/bin/env node
// Input about measures that is not saved yet: which of it counts, and what makes it go away.
import assert from 'node:assert/strict';
import { store } from '../src/ui-v2/lib/store.js';
import {
  discardMeasureInput,
  draftOf,
  dropThreatInput,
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
store.set('measures.items', [{ id: 'MSR-001', title: 'A', description: 'old' }]);
store.set('assessments', { 1: { relevant: true }, 2: { relevant: false } });

const draft = draftOf('MSR-001');
draft.edit = {};
draft.status = { to: 'planned', errors: [] };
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
unsaved('new measure', () => (measureInput().form.owner = 'Kim'));
measureInput().form = null;
unsaved('own measure at a relevant threat', () => (measureInput().own[1] = 'x'));
delete measureInput().own[1];
measureInput().own[2] = 'x';
draftOf('MSR-999').comment = 'x';
assert.equal(hasUnsavedMeasureInput(), false, 'no field shows this input any more');

// Another assessment shows its own input; the first one keeps what was typed there.
draft.comment = 'c';
store.createAssessment({ name: 'Second' });
assert.equal(draftOf('MSR-001').comment, '');
assert.equal(hasUnsavedMeasureInput(), true, 'the page still holds the input of the first one');
store.openAssessment(first);
assert.equal(draftOf('MSR-001').comment, 'c');

// Another catalogue: only what was typed at its threats goes.
measureInput().own[1] = 'x';
dropThreatInput();
assert.deepEqual(measureInput().own, {});
assert.equal(draftOf('MSR-001').comment, 'c');

// Other content in the same assessment, or a confirmed reload.
store.replaceDoc({ measures: { items: [{ id: 'MSR-001', title: 'Other' }] } });
assert.equal(draftOf('MSR-001').comment, '');
draftOf('MSR-001').comment = 'c';
discardMeasureInput();
assert.equal(hasUnsavedMeasureInput(), false);
console.log('Unsaved input about measures: ok');
