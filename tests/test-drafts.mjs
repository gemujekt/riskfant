#!/usr/bin/env node
// Input that is not saved yet stays with its assessment: it survives a switch, never shows in another one,
// follows a replaced catalogue and goes with a deleted assessment, but not when the deletion fails.
import assert from 'node:assert/strict';
import { assessmentDrafts, moveKeys, moveThreatDrafts } from '../src/ui-v2/lib/drafts.js';
import { store } from '../src/ui-v2/lib/store.js';
import { changeDraft, choiceOf, hasUnsavedReviewInput } from '../src/ui-v2/modules/ueberpruefung/drafts.js';
import { decisionDrafts, hasUnsavedDecisionInput, startDecision } from '../src/ui-v2/modules/freigabe/drafts.js';
import { decisionForm } from '../src/ui-v2/modules/freigabe/rules.js';

const settled = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  await store.confirmed();
  await new Promise((resolve) => setTimeout(resolve));
};
const drafts = assessmentDrafts({
  create: () => ({ text: '', own: {} }),
  hasInput: ({ text }, doc) => Boolean(text) && !doc.closed,
  moveThreats: (input, keyOf) => (input.own = moveKeys(input.own, keyOf)),
});

const first = store.createAssessment({ name: 'First' });
drafts.current().text = 'a';
const second = store.createAssessment({ name: 'Second' });
assert.equal(drafts.current().text, '');
assert.equal(drafts.unsaved(), true, 'the page still holds the input of the first one');
store.openAssessment(first);
assert.equal(drafts.current().text, 'a');
store.set('closed', true);
assert.equal(drafts.unsaved(), false, 'the assessment decides whether a field shows the input');
store.set('closed', false);

drafts.current().own = { 1: 'x', 101: 'y' };
moveThreatDrafts((key) => (key === '101' ? '105' : null));
assert.deepEqual(drafts.current().own, { 105: 'y' });

store.replaceDoc({ project: { name: 'Other content' } });
assert.equal(drafts.current().text, '');

// Deleted: gone, also when an assessment with this id comes back later (a restored backup).
drafts.current().text = 'b';
store.openAssessment(second);
const kept = store.assessments().find((a) => a.id === first);
store.deleteAssessment(first);
assert.equal(drafts.unsaved(), false);
await settled();
const { assessments } = store;
const listed = () => [...assessments.call(store), { ...kept, active: false }];
store.assessments = listed;
assert.equal(drafts.unsaved(), false);
store.assessments = assessments;

// A deletion that fails puts the assessment back into the list before it is confirmed.
drafts.current().text = 'c';
store.assessments = () => [];
store.emit({ type: 'workspace' });
store.assessments = assessments;
await settled();
assert.equal(drafts.current().text, 'c');

// Decision and release: only text counts, and only at a relevant threat.
store.set('assessments', { 6: { relevant: true }, 10: { relevant: false } });
const today = { today: '2026-12-27' };
startDecision(decisionDrafts(), '6', decisionForm(null, today));
startDecision(decisionDrafts(), '10', decisionForm(null, today));
decisionDrafts().decisions[6].values.type = 'accept';
decisionDrafts().decisions[10].values.reason = 'x';
assert.equal(hasUnsavedDecisionInput(), false);
decisionDrafts().decisions[6].values.reason = 'x';
assert.equal(hasUnsavedDecisionInput(), true);
decisionDrafts().decisions[6].values.others = ['10', '101'];
moveThreatDrafts((key) => ({ 6: '6', 101: '105' })[key] || null);
assert.deepEqual(Object.keys(decisionDrafts().decisions), ['6']);
assert.deepEqual(decisionDrafts().decisions[6].values.others, ['105']);
decisionDrafts().decisions = {};
assert.equal(hasUnsavedDecisionInput(), false);

// A reported change: the note and the reasons count, and points follow their threat.
const { form } = changeDraft();
Object.assign(form, { kind: 'incident', option: '101' });
assert.equal(hasUnsavedReviewInput(), false);
Object.assign(choiceOf(form), {
  out: { 'assessment:101': 'Known', 'relevance:7': 'Gone', 'legal:gdpr.breach': 'Reported' },
  added: ['101', '7'],
});
assert.equal(hasUnsavedReviewInput(), true);
moveThreatDrafts((key) => (key === '101' ? '105' : null));
assert.equal(form.option, '105');
assert.deepEqual(choiceOf(form).out, { 'assessment:105': 'Known', 'legal:gdpr.breach': 'Reported' });
assert.deepEqual(choiceOf(form).added, ['105']);
moveThreatDrafts(() => null);
assert.deepEqual([form.kind, form.option, form.choices], ['incident', '', {}]);
console.log('Drafts per assessment: ok');
