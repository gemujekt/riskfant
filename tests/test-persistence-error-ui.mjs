#!/usr/bin/env node
/**
 * Persistence error classes of the IndexedDB working store:
 * every refused commit maps to one visible class; the text
 * never decides by `dataPreserved` alone, an unknown outcome is described as
 * unknown, a lost edit (`userEditLost`) is named, a raw IndexedDB
 * InvalidStateError is never taken for "another window", and the quota has
 * a second signal from estimate(). DE/EN texts exist for every class.
 * Loss report: interrupted actions are kept per key, input that exists
 * only in this window closes only after a confirmation, a download frees a
 * copy only once the file is confirmed as saved, and a release without such
 * a download names the missing copy.
 */
import assert from 'node:assert/strict';
import {
  classifyPersistenceFailure,
  confirmMemoryCopyRelease,
  lifecycleCopy,
  lossReportActionsForTests,
  persistenceFailureText,
  PERSISTENCE_ERROR_CLASSES as C,
  setPersistenceDialogForTests,
  showLossReport,
} from '../src/core/persistence/persistence-error-ui.js';
import {
  installFakeLossReportDom,
  lossReportHost,
  uninstallFakeLossReportDom,
} from './helpers/fake-loss-report-dom.mjs';

let passed = 0;
function test(name, run) {
  run();
  passed += 1;
  console.log(`  ok ${name}`);
}

const domError = (name) => Object.assign(new Error(name), { name });

console.log('Persistence error classes (S3b)');

test('each refusal maps to its class', () => {
  const cases = [
    [{ reason: 'quota', dataPreserved: true }, C.QUOTA],
    [{ reason: 'storage-failed', error: domError('QuotaExceededError') }, C.QUOTA],
    [{ reason: 'writer-conflict', dataPreserved: true }, C.OTHER_TAB],
    [{ reason: 'writer-conflict', foreignWriter: true, rehydrateRequired: true }, C.OTHER_TAB],
    [{ reason: 'superseded', landed: true, userEditLost: true }, C.OTHER_TAB],
    [{ reason: 'conflict', landed: false, dataPreserved: true }, C.OTHER_TAB],
    [{ reason: 'conflict', landed: 'unknown', dataPreserved: false }, C.OUTCOME_UNKNOWN],
    [{ reason: 'outcome-unknown', dataPreserved: false }, C.OUTCOME_UNKNOWN],
    [{ reason: 'rehydrate-required', dataPreserved: true }, C.OUTCOME_UNKNOWN],
    [{ reason: 'format-newer', dataPreserved: true }, C.NEWER_BUILD],
    [{ reason: 'schema-newer' }, C.NEWER_BUILD],
    [{ reason: 'document-too-large', maxBytes: 1 }, C.TOO_LARGE],
    [{ reason: 'unavailable' }, C.UNAVAILABLE],
    [{ reason: 'assessment-adapter-unavailable' }, C.UNAVAILABLE],
    [{ reason: 'autosave-protected', dataPreserved: true }, C.PROTECTED],
    [{ reason: 'transaction-timeout', landed: false, dataPreserved: true }, C.RETRY],
  ];
  for (const [result, expected] of cases) {
    assert.equal(classifyPersistenceFailure(result).errorClass, expected, JSON.stringify(result));
  }
});

test('a raw InvalidStateError is never taken for another window', () => {
  const result = { reason: 'storage-failed', error: domError('InvalidStateError') };
  assert.equal(classifyPersistenceFailure(result).errorClass, C.RETRY);
});

test('estimate() is the second quota signal', () => {
  const result = { reason: 'storage-failed', error: domError('UnknownError') };
  assert.equal(
    classifyPersistenceFailure(result, { estimate: { usage: 99, quota: 100 } }).errorClass,
    C.QUOTA,
  );
  assert.equal(
    classifyPersistenceFailure(result, { estimate: { usage: 10, quota: 100 } }).errorClass,
    C.RETRY,
  );
});

test('texts exist in DE and EN; a lost edit and the limit are named', () => {
  for (const errorClass of Object.values(C)) {
    for (const language of ['de', 'en']) {
      const text = persistenceFailureText({ errorClass }, language);
      assert.ok(text.title && text.body, `${errorClass} ${language}`);
      assert.doesNotMatch(text.body, /\{\w+\}/u, 'no unresolved placeholder');
    }
  }
  const lost = persistenceFailureText(
    classifyPersistenceFailure({ reason: 'superseded', landed: true, userEditLost: true }),
    'de',
  );
  assert.match(lost.body, /überschrieben/u);
  assert.match(persistenceFailureText({ errorClass: C.TOO_LARGE }, 'en').body, /24 MiB/u);
  const unknown = persistenceFailureText({ errorClass: C.OUTCOME_UNKNOWN }, 'de');
  assert.match(unknown.body, /nicht feststellbar/u, 'an unknown outcome is described as unknown');
});

// Loss report on a minimal DOM; the confirmations are answered by the
// test hook instead of the modal component.
const dom = installFakeLossReportDom({ lang: 'de' });
const dialogs = [];
let answer = () => true;
setPersistenceDialogForTests(async (options) => {
  dialogs.push(options);
  return answer(options);
});
const actions = lossReportActionsForTests();
const copy = lifecycleCopy('de');

async function testAsync(name, run) {
  await run();
  passed += 1;
  console.log(`  ok ${name}`);
}

/** Close a report left by an earlier case (confirming every question). */
async function resetReport() {
  answer = () => true;
  await actions.close();
  assert.equal(lossReportHost(dom), null, 'no report left over');
  dialogs.length = 0;
  // The event delegation's i18n setup may have set the page language.
  dom.document.documentElement.lang = 'de';
}

const continueKeys = () =>
  (lossReportHost(dom)?.querySelectorAll('[data-loss-continue]') || []).map(
    (button) => button.dataset.lossContinue,
  );

await testAsync('two interrupted actions are offered side by side and run by key', async () => {
  const ran = [];
  await showLossReport(
    [{ reason: 'rehydrate-pending', digest: 'pending-1', raw: '{"a":1}', persisted: false }],
    {
      continueAction: {
        key: 'reload-stored',
        label: copy.reloadStoredAction,
        run: async () => {
          ran.push('reload');
          return false;
        },
      },
    },
  );
  await showLossReport(
    [
      {
        reason: 'autosave-quarantine-memory',
        digest: 'memory-1',
        raw: '{broken',
        persisted: false,
        retained: true,
      },
    ],
    {
      continueAction: {
        key: 'autosave-release',
        label: copy.autosaveReleaseAction,
        run: async () => {
          ran.push('release');
          return true;
        },
      },
    },
  );
  assert.deepEqual(continueKeys().sort(), ['autosave-release', 'reload-stored'], 'both offered');
  await actions.continue('autosave-release');
  assert.deepEqual(ran, ['release']);
  assert.deepEqual(continueKeys(), ['reload-stored'], 'only the finished action leaves');
  await actions.continue('reload-stored');
  assert.deepEqual(ran, ['release', 'reload']);
  assert.deepEqual(continueKeys(), ['reload-stored'], 'a cancelled action stays offered');
  await resetReport();
});

await testAsync(
  'input only in this window: closing asks, a download counts once confirmed',
  async () => {
    await showLossReport(
      [
        {
          reason: 'rehydrate-pending',
          digest: 'pending-2',
          raw: '{"unsaved":2}',
          persisted: false,
        },
      ],
      { continueAction: { key: 'reload-stored', label: 'reload', run: async () => false } },
    );
    const text = lossReportHost(dom).text;
    assert.ok(text.includes(copy.lossRehydratePending));
    assert.ok(!text.includes(copy.lossMemoryOnly), 'its own text says where the bytes are');
    answer = () => false;
    await actions.close();
    assert.ok(lossReportHost(dom), 'cancelled: the report and its reload action stay');
    assert.equal(dialogs.at(-1).title, copy.lossCloseMemoryConfirmTitle);
    const downloads = dom.downloads.length;
    await actions.download(0);
    assert.equal(dom.downloads.length, downloads + 1, 'the download started');
    assert.equal(
      dialogs.at(-1).title,
      copy.lossDownloadConfirmTitle,
      '"Datei ist gespeichert" asked',
    );
    dialogs.length = 0;
    await actions.close();
    assert.equal(dialogs.length, 1, 'a started download alone frees nothing');
    assert.ok(lossReportHost(dom));
    answer = () => true;
    await actions.download(0);
    dialogs.length = 0;
    answer = () => false;
    await actions.close();
    assert.equal(dialogs.length, 0, 'after a confirmed download no further question');
    assert.equal(lossReportHost(dom), null);
  },
);

await testAsync('a stored copy freed by its download asks for the saved file first', async () => {
  const downloaded = [];
  await showLossReport(
    [
      {
        reason: 'journal-quarantine-unreadable',
        digest: 'unreadable-1',
        raw: '{damaged',
        persisted: true,
        confirmSave: true,
        discardable: true,
        quarantineCell: true,
      },
    ],
    { onDownload: (entry) => downloaded.push(entry.reason) },
  );
  assert.ok(lossReportHost(dom).text.includes(copy.lossJournalQuarantineUnreadable));
  answer = () => false;
  await actions.download(0);
  assert.deepEqual(downloaded, [], 'not freed before the file is confirmed as saved');
  answer = () => true;
  await actions.download(0);
  assert.deepEqual(downloaded, ['journal-quarantine-unreadable']);
  await resetReport();
});

await testAsync(
  'a memory copy is released with its own wording without a saved download',
  async () => {
    dialogs.length = 0;
    answer = () => true;
    assert.equal(await confirmMemoryCopyRelease({ kind: 'autosave', downloaded: false }), true);
    assert.equal(dialogs.at(-1).title, copy.releaseWithoutCopyTitle);
    assert.equal(dialogs.at(-1).confirmLabel, copy.releaseWithoutCopyConfirm);
    await confirmMemoryCopyRelease({ kind: 'mapping', downloaded: false });
    assert.ok(dialogs.at(-1).body.startsWith(copy.mappingReleaseConfirmBody));
    assert.ok(dialogs.at(-1).body.endsWith(copy.releaseWithoutCopyBody));
    await confirmMemoryCopyRelease({ kind: 'autosave', downloaded: true });
    assert.equal(dialogs.at(-1).title, copy.autosaveReleaseConfirmTitle);
    assert.equal(dialogs.at(-1).confirmLabel, copy.autosaveReleaseConfirm);
    answer = () => false;
    assert.equal(await confirmMemoryCopyRelease({ kind: 'mapping', downloaded: true }), false);
    assert.equal(dialogs.at(-1).title, copy.mappingReleaseConfirmTitle);
  },
);

setPersistenceDialogForTests(null);
uninstallFakeLossReportDom();

console.log(`\n${passed} persistence error checks passed.`);
