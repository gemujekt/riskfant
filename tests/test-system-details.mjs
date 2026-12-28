#!/usr/bin/env node
// Reports and files read the description, the system type and the certifications where the system info
// does not write them. What is exported or reported carries the values of the system info, and what is
// stored is the document as it is.
import assert from 'node:assert/strict';
import { AUTOSAVE_KEY } from '../src/contracts.js';
import { buildFilename } from '../src/export/utils.js';
import { cellsOf } from '../src/ui-v2/lib/release-backend.js';
import { alignSystemDetails } from '../src/ui-v2/lib/system-details.js';

const imported = {
  system: { name: 'A', desc: 'Old', type: 'Agentic AI System', owner: 'IT' },
  iso: { iso27001: true, iso42001: true },
  project: { name: 'A', description: 'New', systemTypes: ['Other'], iso27001: false, iec62443: true },
};
const before = JSON.stringify(imported);
const aligned = alignSystemDetails(imported);
assert.deepEqual(aligned.system, { name: 'A', desc: 'New', description: 'New', type: 'Other', owner: 'IT' });
// A certification the system info never touched stays as the file brought it.
assert.deepEqual(aligned.iso, { iso27001: false, iso42001: true, iec62443: true });
assert.equal(JSON.stringify(imported), before, 'the document itself is not changed');
assert.equal(alignSystemDetails({ ...imported, project: { description: '', systemTypes: [] } }).system.desc, '');
assert.deepEqual(alignSystemDetails({ system: { desc: 'Only here' } }), { system: { desc: 'Only here' } });

const stored = JSON.parse(cellsOf({ ...imported, gdpr: {} }).find((c) => c.key === AUTOSAVE_KEY).value);
assert.deepEqual([stored.system, stored.iso], [imported.system, imported.iso]);

// Names of files: Latin letters as before, other scripts keep their own, a placeholder only without any.
const file = (name) => buildFilename('Report', 'pdf', { system: { name }, assessmentUid: 'ASMT-000000000000' }).split('_')[1];
assert.equal(file('Müller & Söhne: KI'), 'Muller-and-Sohne-KI');
assert.equal(file('Система Alpha'), 'Sistema-Alpha');
assert.equal(file('نظام تقييم المخاطر'), 'نظام-تقييم-المخاطر');
assert.equal(file('系统 2/3'), '系统-2-3');
assert.equal([...file('系'.repeat(200))].length, 72);
assert.notEqual(file('🙂'), '');
console.log('Details of the system info: ok');
process.exit(0);
