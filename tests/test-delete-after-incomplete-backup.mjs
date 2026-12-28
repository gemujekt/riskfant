#!/usr/bin/env node
/**
 * "Data inventory and deletion": a full backup that cannot bring every assessment back is not
 * reported as done. The dialog names the assessments, and the deletion needs a confirmation of its
 * own for them. It stays possible, otherwise a damaged assessment could never be removed.
 */
import assert from 'node:assert/strict';
import test from 'node:test';

import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';

installInterfaceLoader({
  'ui-v2/lib/release-files.js': `export const fullBackup = async () => globalThis.__backup;
    export const onWorkingFileLinksChanged = () => {};
    export const onWorkingFileAdoption = () => {};
    export const workingFileLinks = async () => [];
    export const encryptedKind = async () => '';`,
  'ui-v2/lib/release-deletion.js': `export const deleteAllLocalData = async () => {
    globalThis.__deleted += 1;
    return { ok: true };
  };`,
});
const body = installInterfaceDom();
globalThis.window = { addEventListener() {}, dispatchEvent() {} };

const { default: de } = await import('../src/i18n/de.js');
const { registerTranslations, setLanguage } = await import('../src/core/i18n.js');
const { deletionDialog } = await import('../src/ui-v2/shell/hubs.js');
registerTranslations('de', de);
setLanguage('de');

const settled = () => new Promise((resolve) => setTimeout(resolve, 20));
const dialogOpen = () => body.querySelectorAll('dialog[open]').at(-1);
const press = async (label) => {
  const button = dialogOpen()
    .querySelectorAll('button')
    .find((el) => el.textContent.includes(label));
  assert.ok(button, `button ${label} in: ${dialogOpen().textContent}`);
  await button.click();
  await settled();
};
const toasts = () => body.querySelectorAll('.toast').map((el) => el.textContent);
async function backUpAndContinue(result) {
  body.replaceChildren();
  globalThis.__deleted = 0;
  globalThis.__backup = { ok: true, filename: 'backup.json', fileCount: 1, count: 2, ...result };
  deletionDialog();
  await press('Vollsicherung herunterladen');
}
const tick = async (index) => {
  const box = dialogOpen().querySelectorAll('input[type="checkbox"]')[index];
  box.checked = true;
  await box.emit('change');
};

test('an assessment without a way back is named and needs its own confirmation', async () => {
  await backUpAndContinue({
    restorable: 1,
    complete: false,
    notRestorable: ['Großes Assessment'],
    message: '',
  });
  assert.doesNotMatch(toasts().join(), /Vollsicherung aller Assessments heruntergeladen/);
  assert.match(dialogOpen().textContent, /Großes Assessment/);

  await press('Weiter zur Bestätigung');
  assert.match(dialogOpen().textContent, /Großes Assessment/);
  await tick(0);
  await press('löschen');
  assert.equal(globalThis.__deleted, 0, 'the general confirmation is not enough');
  await tick(1);
  await press('löschen');
  assert.equal(globalThis.__deleted, 1, 'deleting stays possible');
});

test('after a complete backup one confirmation is enough', async () => {
  await backUpAndContinue({ restorable: 2, complete: true, notRestorable: [], message: '' });
  assert.match(toasts().join(), /Vollsicherung aller Assessments heruntergeladen/);
  await press('Weiter zur Bestätigung');
  assert.equal(dialogOpen().querySelectorAll('input[type="checkbox"]').length, 1);
  await tick(0);
  await press('löschen');
  assert.equal(globalThis.__deleted, 1);
});
