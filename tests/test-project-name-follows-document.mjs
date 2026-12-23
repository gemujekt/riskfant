#!/usr/bin/env node
// The name the portfolio, the dialogs and the files show is the name the document carries.
import assert from 'node:assert/strict';
import {
  documentProjectName,
  effectiveProjectName,
  isPlaceholderProjectName,
  withDocumentProjectName,
} from '../src/portfolio/project-name.js';
import { assessmentListName } from '../src/ui-v2/lib/assessment-name.js';

// Renamed in the system info or replaced by an import: the registry still has the old name.
assert.equal(effectiveProjectName('Bewerber-Screening', 'Kundenportal'), 'Kundenportal');
assert.equal(
  assessmentListName('Bewerber-Screening', { project: { name: 'Kundenportal' } }),
  'Kundenportal',
);
assert.equal(
  assessmentListName('Bewerber-Screening', { system: { name: 'Kundenportal' } }),
  'Kundenportal',
);
// Without a name of its own the document is listed under the stored one.
assert.equal(effectiveProjectName('Kundenportal', ''), 'Kundenportal');
assert.equal(effectiveProjectName('Kundenportal', 'Neues Assessment'), 'Kundenportal');
assert.equal(effectiveProjectName('Neues Assessment', ''), 'Neues Assessment');
assert.equal(effectiveProjectName('', 'New assessment'), 'New assessment');
assert.equal(isPlaceholderProjectName('Neues Assessment (2)'), false);

const named = withDocumentProjectName({ system: { owner: 'x' }, assessments: { 1: {} } }, 'Neu');
assert.deepEqual(named, {
  system: { owner: 'x', name: 'Neu' },
  project: { name: 'Neu' },
  assessments: { 1: {} },
});
assert.equal(documentProjectName(named), 'Neu');
assert.equal(documentProjectName(null), '');
console.log('Assessment name: ok');
