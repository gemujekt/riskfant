#!/usr/bin/env node
// A working file is continued on another device. Back on the first one, riskfant takes over the newer
// state or asks; it never replaces a state it does not know. Two assessments that are linked to the same
// file stand for the two devices: each keeps its own link and its own content.
import assert from 'node:assert/strict';
import { createIndexedDbDouble } from './helpers/indexeddb-double.mjs';
import { installPortfolioRepositoryDouble } from './helpers/portfolio-repository-double.mjs';

const double = createIndexedDbDouble();
Object.assign(globalThis, {
  indexedDB: double.indexedDB,
  IDBKeyRange: double.IDBKeyRange,
  showSaveFilePicker: async () => picked,
  showOpenFilePicker: async () => [picked],
  FileReader: class {
    readAsText(blob) {
      void blob.text().then((text) => {
        this.result = text;
        this.onload();
      });
    }
  },
});
console.warn = () => {};
let picked = null;

const { AUTOSAVE_KEY } = await import('../src/contracts.js');
const { cellsOf } = await import('../src/ui-v2/lib/release-backend.js');
const { emptyDoc } = await import('../src/ui-v2/lib/store.js');
const { createProjectWithSnapshot, listProjects, loadSnapshotFor, persistSnapshotObjectAndSyncMeta, updateProject } =
  await import('../src/portfolio/projects-store.js');
const files = await import('../src/portfolio/file-workspace.js');
const links = await import('../src/portfolio/file-workspace-store.js');
const {
  buildAssessmentPackage,
  saveAssessmentPackagePayloadAsWorkspaceFile,
  verifyEncryptedAssessmentVault,
} = await import('../src/portfolio/assessment-package.js');
// Loaded with the first package; it registers itself on a page if there is a window.
await import('../src/export/measure-export-snapshot.js');
await import('../src/measures/measure-provider.js');
globalThis.window = globalThis;
const { openWorkspaceFileNow } = files.__FILE_WORKSPACE_INTERNALS__;

await installPortfolioRepositoryDouble();
const CHANGED = 'workspace-file-changed';
let interrupted = '';
files.installFileWorkspaceHost({
  openProject: async () => ({ ok: true }),
  toast: () => {},
  refreshStatus: async () => {},
  renderPortfolio: () => {},
  editMark: () => 'saved',
  adoptSnapshot: async (id, { snapshot, mark, note }) => {
    assert.equal(mark, 'saved');
    await note(snapshot);
    if (interrupted === 'input') return { ok: false, reason: 'input' };
    if (interrupted === 'before') throw new Error('page gone');
    const taken = await persistSnapshotObjectAndSyncMeta(id, snapshot);
    if (interrupted === 'after') throw new Error('page gone');
    return taken;
  },
});

/** File on a drive both devices reach: replaced when the writer closes, as in the browser. */
let clock = Date.now();
function driveFile(name) {
  const drive = { text: '', time: ++clock, writes: 0, open: 0, mostOpen: 0, delay: null, afterClose: null };
  const handle = {
    name,
    kind: 'file',
    queryPermission: async () => 'granted',
    isSameEntry: async (other) => other === handle,
    getFile: async () => new File([drive.text], name, { lastModified: drive.time }),
    createWritable: async () => {
      let text = '';
      drive.open += 1;
      drive.mostOpen = Math.max(drive.mostOpen, drive.open);
      return {
        write: async (part) => {
          text += part;
          await drive.delay?.();
        },
        close: async () => {
          drive.put(text);
          drive.open -= 1;
          drive.afterClose?.();
        },
        abort: async () => {
          drive.open -= 1;
        },
      };
    },
  };
  drive.put = (text) => {
    drive.text = text;
    drive.time = ++clock;
    drive.writes += 1;
  };
  return { drive, handle };
}
const doc = (name, text) => ({
  ...emptyDoc(),
  system: { name },
  project: { name, description: text, assessmentUid: 'ASMT-0123456789ab' },
});
const cells = (value) => Object.fromEntries(cellsOf(value).map((c) => [c.key, c.value]));
const parsed = (text) => JSON.parse(JSON.parse(text).compat.snapshot[AUTOSAVE_KEY]).project.description;
const stored = (id) => JSON.parse(loadSnapshotFor(id)[AUTOSAVE_KEY]).project.description;
const edit = (id, text) =>
  persistSnapshotObjectAndSyncMeta(id, {
    ...loadSnapshotFor(id),
    ...cells({ ...JSON.parse(loadSnapshotFor(id)[AUTOSAVE_KEY]), ...doc('Portal', text) }),
  });
async function create(text) {
  const created = await createProjectWithSnapshot({ name: 'Portal' }, cells(doc('Portal', text)));
  assert.equal(created.ok, true, created.reason);
  return created.project.id;
}
const save = async (id) => {
  const record = await links.readWorkspaceHandle(id);
  return files.writePackageToHandle(id, record.handle, record);
};
/** First device creates the file, the second one opens it. */
async function twoDevices(name) {
  const { drive, handle } = driveFile(name);
  picked = handle;
  const a = await create('Stand 1');
  const linked = await files.saveProjectAsWorkspaceFile(a, { skipGuide: true });
  assert.equal(linked.ok, true, linked.reason);
  // The other browser profile knows nothing of the first link.
  const recordA = await links.readWorkspaceHandle(a);
  await links.deleteWorkspaceHandle(a);
  const opened = await openWorkspaceFileNow();
  assert.equal(opened.ok, true, opened.reason);
  await links.putWorkspaceHandle(a, recordA);
  return { a, b: opened.project.id, drive, handle };
}

let failed = 0;
async function check(name, run) {
  try {
    await run();
    console.log(`  ok ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  x  ${name}: ${error.message.split('\n')[0]}`);
  }
}

// The usual change of devices: the second one continued, the first one changed nothing.
await check('the newer state is taken over', async () => {
  const { a, b, drive } = await twoDevices('wechsel.json');
  await edit(b, 'Stand 2, ein Tag Arbeit');
  await save(b);
  const back = await save(a);
  assert.equal(parsed(drive.text), 'Stand 2, ein Tag Arbeit', 'the newer state in the file was replaced');
  assert.equal(back.adopted, true);
  assert.equal(stored(a), 'Stand 2, ein Tag Arbeit');
  // It continues there and back again.
  await edit(a, 'Stand 3');
  assert.equal((await save(a)).ok, true);
  assert.equal(parsed(drive.text), 'Stand 3');
  assert.equal((await save(b)).adopted, true);
  assert.equal(stored(b), 'Stand 3');
  const { writes } = drive;
  await save(b);
  await save(a);
  assert.equal(drive.writes, writes, 'without a change nothing is written');
});

// Both changed something: nothing is written until the user decides.
await check('both changed: open the state of the file', async () => {
  const { a, b, drive, handle } = await twoDevices('beide.json');
  await edit(b, 'Arbeit von B');
  await save(b);
  await edit(a, 'Arbeit von A');
  const asked = await save(a);
  assert.equal(asked.reason, CHANGED);
  assert.ok(asked.exportedAt);
  assert.equal((await save(a)).reason, CHANGED, 'asked again, not written');
  assert.equal(parsed(drive.text), 'Arbeit von B');

  // Way one: the state of the file opens as an assessment of its own and takes over the link.
  const before = listProjects().length;
  const opened = await files.openChangedWorkspaceFile(a, handle);
  assert.equal(opened.ok, true, opened.reason);
  assert.equal(listProjects().length, before + 1);
  assert.equal(stored(opened.project.id), 'Arbeit von B');
  assert.equal(stored(a), 'Arbeit von A', 'the own state stays');
  assert.equal(await links.readWorkspaceHandle(a), null);
  assert.equal((await save(opened.project.id)).unchanged, true);
  assert.equal(parsed(drive.text), 'Arbeit von B');
});
await check('both changed: replace the state of the file', async () => {
  const { a, b, drive, handle } = await twoDevices('ersetzen.json');
  await edit(b, 'Arbeit von B');
  await save(b);
  await edit(a, 'Arbeit von A');
  const asked = await save(a);
  // Way two: replace exactly the state the user was asked about, not a later one.
  const record = await links.readWorkspaceHandle(a);
  await edit(b, 'Arbeit von B, später');
  await save(b);
  const late = await files.writePackageToHandle(a, handle, record, { replace: asked.hash });
  assert.equal(late.reason, CHANGED);
  assert.equal(parsed(drive.text), 'Arbeit von B, später');
  assert.equal((await files.writePackageToHandle(a, handle, record, { replace: late.hash })).ok, true);
  assert.equal(parsed(drive.text), 'Arbeit von A');
  // B did not change anything since, but its work is not in the file: it is asked, not replaced.
  assert.equal((await save(b)).reason, CHANGED);
  assert.equal(stored(b), 'Arbeit von B, später');
});

// Input while the newer state is being taken over: a question instead of a loss.
await check('input while a state is taken over', async () => {
  const { a, b, drive } = await twoDevices('eingabe.json');
  await edit(b, 'Arbeit von B');
  await save(b);
  interrupted = 'input';
  assert.equal((await save(a)).reason, CHANGED);
  interrupted = '';
  assert.equal(stored(a), 'Stand 1');
  assert.equal(parsed(drive.text), 'Arbeit von B');
});

// The page ends right after the file was written: the own state is recognised at the next start.
await check('page ends after the write', async () => {
  const { a, drive, handle } = await twoDevices('abbruch.json');
  await edit(a, 'Stand 2');
  const { getFile } = handle;
  drive.afterClose = () => {
    handle.getFile = async () => {
      throw new DOMException('page gone', 'AbortError');
    };
  };
  assert.equal((await save(a)).ok, false);
  drive.afterClose = null;
  handle.getFile = getFile;
  assert.equal(parsed(drive.text), 'Stand 2');
  assert.equal((await save(a)).unchanged, true, 'the own file counts as unknown');
  await edit(a, 'Stand 3');
  assert.equal((await save(a)).ok, true);
  assert.equal(parsed(drive.text), 'Stand 3');
});

// The page ends while the newer state is being taken over, before or after it arrived.
await check('page ends while a state is taken over', async () => {
  const { a, b, drive } = await twoDevices('uebernahme.json');
  for (const [moment, text] of [['before', 'Runde 1'], ['after', 'Runde 2']]) {
    await edit(b, text);
    await save(b);
    interrupted = moment;
    await assert.rejects(save(a));
    interrupted = '';
    assert.equal((await save(a)).ok, true, `${moment}: asked although this browser changed nothing`);
    assert.equal(stored(a), text);
  }
  // Interrupted before it arrived, then changed here: the state in the file is not replaced.
  await edit(b, 'Arbeit von B');
  await save(b);
  interrupted = 'before';
  await assert.rejects(save(a));
  interrupted = '';
  await edit(a, 'Arbeit von A');
  assert.equal((await save(a)).reason, CHANGED);
  assert.equal(parsed(drive.text), 'Arbeit von B');
});

// A write that hangs: later requests follow it once, with the latest state.
await check('a hanging write is not overtaken', async () => {
  const { a, drive } = await twoDevices('langsam.json');
  const writes = drive.writes;
  await edit(a, 'Stand 2');
  let release;
  drive.delay = () => new Promise((resolve) => (release = resolve));
  const first = save(a);
  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  drive.delay = null;
  await edit(a, 'Stand 3');
  const record = await links.readWorkspaceHandle(a);
  const more = [1, 2, 3].map(() => files.writePackageToHandle(a, record.handle, record));
  await new Promise((resolve) => setTimeout(resolve, 30));
  release();
  await Promise.all([first, ...more]);
  assert.equal(parsed(drive.text), 'Stand 3', 'an older write finished last');
  assert.equal(drive.mostOpen, 1, 'two writes at a time');
  assert.equal(drive.writes, writes + 2);
});

// The other device saves while the own write hangs: its state is not replaced.
await check('the other device saves in between', async () => {
  const { a, b, drive } = await twoDevices('dazwischen.json');
  await edit(a, 'Arbeit von A');
  let release;
  drive.delay = () => new Promise((resolve) => (release = resolve));
  const own = save(a);
  while (!release) await new Promise((resolve) => setTimeout(resolve, 5));
  drive.delay = null;
  await edit(b, 'Arbeit von B');
  assert.equal((await save(b)).ok, true);
  release();
  assert.equal((await own).reason, CHANGED);
  assert.equal(parsed(drive.text), 'Arbeit von B');
});

// Links of version 1.0.1 know no state of the file.
await check('link of version 1.0.1, continued elsewhere', async () => {
  const { a, b, drive } = await twoDevices('vorher.json');
  const { states: _, ...old } = await links.readWorkspaceHandle(a);
  await links.putWorkspaceHandle(a, old);
  // Continued elsewhere since its own last save.
  await edit(b, 'Arbeit von B');
  await updateProject(a, { workspaceLastSavedAt: new Date(Date.now() - 3_600_000).toISOString() });
  await save(b);
  assert.equal((await save(a)).reason, CHANGED);
  assert.equal(parsed(drive.text), 'Arbeit von B');
});
await check('link of version 1.0.1, own file', async () => {
  const { a, drive } = await twoDevices('vorher-eigene.json');
  const { states: _, ...old } = await links.readWorkspaceHandle(a);
  await links.putWorkspaceHandle(a, old);
  // The own last save, noted right after the file was written.
  await edit(a, 'Stand 2');
  assert.equal((await save(a)).ok, true, 'own file of version 1.0.1');
  assert.equal(parsed(drive.text), 'Stand 2');
});

// Version 1.0.1 on the other device put its old state back: the newer own one is not given up for it.
await check('an older or damaged file', async () => {
  const { a, drive } = await twoDevices('zurueck.json');
  await edit(a, 'Arbeit von A');
  await save(a);
  const older = await create('Stand 1');
  const { payload } = await buildAssessmentPackage(older);
  assert.equal('workingFile' in payload, false, 'an ordinary export names no browsers');
  drive.put(JSON.stringify(payload));
  assert.equal((await save(a)).reason, CHANGED);
  assert.equal(stored(a), 'Arbeit von A');
  // A damaged file is no reason to write over it either.
  drive.put('{"exportType":');
  assert.equal((await save(a)).reason, CHANGED);
  assert.equal(drive.text, '{"exportType":');
});

// The same for a file of version 1.0.1 that was only opened here: it counts nothing, so another state is
// neither known to be newer nor to belong to the same assessment.
await check('another state in a file without counts', async () => {
  const packageOf = async (name, text) => {
    const created = await createProjectWithSnapshot({ name }, cells(doc(name, text)));
    return JSON.stringify((await buildAssessmentPackage(created.project.id)).payload);
  };
  for (const [name, text] of [['Portal', 'Stand 1'], ['Payroll', 'Anderes Assessment']]) {
    const { drive, handle } = driveFile(`${name}-101.json`);
    picked = handle;
    drive.put(await packageOf('Portal', 'Stand 2'));
    const opened = await openWorkspaceFileNow();
    assert.equal(opened.ok, true, opened.reason);
    drive.put(await packageOf(name, text));
    assert.equal((await save(opened.project.id)).reason, CHANGED, `${text}: taken over without a question`);
    assert.equal(stored(opened.project.id), 'Stand 2');
  }
});

// Importing a package as a working file links the file it has just written.
await check('package imported into a new working file', async () => {
  const { drive, handle } = driveFile('import.json');
  picked = handle;
  const { payload } = await buildAssessmentPackage(await create('Stand 1'));
  const imported = await saveAssessmentPackagePayloadAsWorkspaceFile(payload, 'Import');
  assert.equal(imported.ok, true, imported.reason);
  const { writes } = drive;
  assert.equal((await save(imported.project.id)).ok, true, 'the file just written counts as unknown');
  assert.equal(drive.writes, writes);
});

// The link was removed while a write was running: it does not come back.
await check('link removed during a write', async () => {
  const { a, drive, handle } = await twoDevices('geloest.json');
  await edit(a, 'Stand 2');
  drive.delay = async () => {
    await links.deleteWorkspaceHandle(a);
  };
  await save(a);
  assert.equal(await links.readWorkspaceHandle(a), null);
  assert.ok(handle);
});

// Encrypted working files behave the same; the key comes from the link.
await check('encrypted working file', async () => {
  const vault = driveFile('tresor.json');
  const key = driveFile('schluessel.json');
  const pick = [vault.handle, key.handle];
  globalThis.showSaveFilePicker = async () => pick.shift();
  const a = await create('Stand 1');
  const linked = await files.saveProjectAsEncryptedWorkspaceFile(a, { skipGuide: true });
  assert.equal(linked.ok, true, linked.reason);
  const recordA = await links.readWorkspaceHandle(a);
  await links.deleteWorkspaceHandle(a);
  const choose = [vault.handle, key.handle];
  globalThis.showOpenFilePicker = async () => [choose.shift()];
  const opened = await openWorkspaceFileNow();
  assert.equal(opened.ok, true, opened.reason);
  const b = opened.project.id;
  await links.putWorkspaceHandle(a, recordA);
  await edit(b, 'Vertraulich von B');
  assert.equal((await save(b)).ok, true);
  assert.equal((await save(a)).adopted, true);
  assert.equal(stored(a), 'Vertraulich von B');
  await edit(b, 'Wieder B');
  await save(b);
  await edit(a, 'Wieder A');
  assert.equal((await save(a)).reason, CHANGED);
  const inFile = await verifyEncryptedAssessmentVault(JSON.parse(vault.drive.text), JSON.parse(key.drive.text));
  assert.equal(JSON.parse(inFile.payload.compat.snapshot[AUTOSAVE_KEY]).project.description, 'Wieder B');
  // The key is not asked for again when the state of the file is opened.
  globalThis.showOpenFilePicker = async () => assert.fail('asked for a file');
  const own = await files.openChangedWorkspaceFile(a, vault.handle);
  assert.equal(own.ok, true, own.reason);
  assert.equal(stored(own.project.id), 'Wieder B');
});
console.log(failed ? `Working file states: ${failed} failed` : 'Working file states: ok');
process.exit(failed ? 1 : 0);
