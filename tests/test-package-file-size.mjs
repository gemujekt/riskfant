#!/usr/bin/env node
// A package, an encrypted package or a working file is written only while the import can read it again.
// The texts of an assessment stand in a package several times, so a large assessment that is stored
// without a problem can exceed the size the import accepts. It is then refused before anything is
// written: a readable state in the linked file stays, and the full backup is named as the way out.
import assert from 'node:assert/strict';
import { createIndexedDbDouble } from './helpers/indexeddb-double.mjs';
import { installInterfaceDom, installInterfaceLoader } from './helpers/interface-dom.mjs';
import { installPortfolioRepositoryDouble } from './helpers/portfolio-repository-double.mjs';

installInterfaceLoader();
installInterfaceDom();
const { createElement } = document;
document.createElement = (tag) => Object.assign(createElement(tag), { style: {} });
const double = createIndexedDbDouble();
let picks = [];
const picked = async () => {
  assert.ok(picks.length, 'asked for a location');
  return picks.shift();
};
Object.assign(globalThis, {
  indexedDB: double.indexedDB,
  IDBKeyRange: double.IDBKeyRange,
  showSaveFilePicker: picked,
  showOpenFilePicker: async () => [await picked()],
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
const downloads = [];
URL.createObjectURL = (blob) => {
  downloads.push(blob);
  return 'blob:test';
};
URL.revokeObjectURL = () => {};

const { AUTOSAVE_KEY } = await import('../src/contracts.js');
const { cellsOf } = await import('../src/ui-v2/lib/release-backend.js');
const { emptyDoc } = await import('../src/ui-v2/lib/store.js');
const Store = await import('../src/portfolio/projects-store.js');
const Files = await import('../src/portfolio/file-workspace.js');
const Links = await import('../src/portfolio/file-workspace-store.js');
const Package = await import('../src/portfolio/assessment-package.js');
const { preparePortfolioRepositoryFullBackup } =
  await import('../src/portfolio/portfolio-repository-full-backup.js');
await import('../src/export/measure-export-snapshot.js');
await import('../src/measures/measure-provider.js');
globalThis.window = globalThis;

const { repository } = await installPortfolioRepositoryDouble();
const messages = [];
Files.installFileWorkspaceHost({
  openProject: async () => ({ ok: true }),
  toast: (text) => messages.push(text),
  refreshStatus: async () => {},
  renderPortfolio: () => {},
});

const MB = 1024 * 1024;
const LIMIT = Package.ASSESSMENT_PACKAGE_IMPORT_MAX_BYTES;
const SENTENCE = 'Anlage aus dem "Betriebshandbuch", Abschnitt Betrieb. ';
const longText = (mb) => SENTENCE.repeat(Math.ceil((mb * MB) / SENTENCE.length));
const cells = (text) =>
  Object.fromEntries(
    cellsOf({
      ...emptyDoc(),
      system: { name: 'Portal', description: text },
      project: { name: 'Portal' },
    }).map((cell) => [cell.key, cell.value]),
  );
async function create(text) {
  const created = await Store.createProjectWithSnapshot({ name: 'Portal' }, cells(text));
  assert.equal(created.ok, true, created.reason);
  return created.project.id;
}
const edit = (id, text) => Store.persistSnapshotObjectAndSyncMeta(id, cells(text));
const descriptionOf = (payload) =>
  JSON.parse(payload.compat.snapshot[AUTOSAVE_KEY]).system.description;
/** What the import reads from these files, as a user would choose them. */
async function read(...texts) {
  const result = await Package.parseAssessmentImportLabFiles(
    ...texts.map((text) => new File([text], 'file.json')),
  );
  assert.equal(result.ok, true, result.reason);
  return descriptionOf(result.payload);
}
/** File on a drive; as in the browser, choosing it as a new location empties it. */
function driveFile(name, text = '') {
  const drive = { text, writes: 0 };
  drive.handle = {
    name,
    kind: 'file',
    queryPermission: async () => 'granted',
    isSameEntry: async (other) => other === drive.handle,
    getFile: async () => new File([drive.text], name, { lastModified: 1000 + drive.writes }),
    createWritable: async () => {
      let next = '';
      return {
        write: async (part) => (next += part),
        close: async () => {
          drive.text = next;
          drive.writes += 1;
        },
        abort: async () => {},
      };
    },
  };
  return drive;
}

let failed = 0;
async function check(name, run) {
  try {
    await run();
    console.log(`  ok ${name}`);
  } catch (error) {
    failed += 1;
    console.log(`  x  ${name}: ${error.message.split('\n').slice(0, 12).join(' ').slice(0, 300)}`);
  }
}

const usual = longText(1.5);
// Stored without a problem (24 MB are possible); its package has more than 32 MB.
const large = longText(12);
const small = await create(usual);
const big = await create(large);

await check('an assessment of usual size is exported and read back', async () => {
  assert.equal((await Package.exportAssessmentPackage(small)).ok, true);
  assert.equal(await read(await downloads.pop().text()), usual);
  assert.equal((await Package.exportEncryptedAssessmentVault(small)).ok, true);
  const [vault, key] = await Promise.all(downloads.splice(0).map((blob) => blob.text()));
  assert.equal(await read(vault, key), usual);
});

await check('no download for a package the import would refuse', async () => {
  for (const run of [Package.exportAssessmentPackage, Package.exportEncryptedAssessmentVault]) {
    const result = await run(big);
    assert.deepEqual(
      [result.ok, result.reason, result.details],
      [false, 'size-limit', { maxMb: String(LIMIT / MB) }],
    );
    assert.equal(downloads.length, 0, 'a file nobody can read was offered');
  }
});

await check('the full backup named as the way out holds the same assessment', async () => {
  const backup = await preparePortfolioRepositoryFullBackup({ settle: async () => ({ ok: true }) });
  assert.equal(backup.ok, true, backup.reason);
  assert.deepEqual(backup.notRestorable, []);
});

await check('the limit is the one of the import, to the byte', async () => {
  const envelope = Package.packageFileText({ text: '' }).text.length;
  const fits = Package.packageFileText({ text: 'x'.repeat(LIMIT - envelope) });
  assert.equal(fits.ok, true);
  // Not a package, but not too large either.
  const { reason } = await Package.parseAssessmentImportLabFiles(new File([fits.text], 'a.json'));
  assert.notEqual(reason, 'size-limit');
  assert.equal(Package.packageFileText({ text: 'x'.repeat(LIMIT - envelope + 1) }).ok, false);
  // Counted in bytes of the file, not in characters.
  assert.equal(Package.packageFileText({ text: 'ü'.repeat(LIMIT / 2) }).ok, false);
});

for (const encrypted of [false, true]) {
  const kind = encrypted ? 'encrypted working file' : 'working file';
  const link = encrypted
    ? Files.saveProjectAsEncryptedWorkspaceFile
    : Files.saveProjectAsWorkspaceFile;
  await check(`${kind}: a readable state is never replaced by one that is too large`, async () => {
    const id = await create(usual);
    const drive = driveFile('portal.json');
    const key = driveFile('key.json');
    picks = [drive.handle, key.handle];
    assert.equal((await link(id, { skipGuide: true })).ok, true);
    picks = [];
    const save = async () => {
      const record = await Links.readWorkspaceHandle(id);
      return Files.writePackageToHandle(id, record.handle, record);
    };
    const before = drive.text;
    await edit(id, large);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const refused = await save();
      assert.deepEqual([refused.ok, refused.reason], [false, 'size-limit']);
      assert.equal(drive.text === before, true, 'the state in the file was replaced');
    }
    assert.equal(await read(drive.text, ...(encrypted ? [key.text] : [])), usual);
    // Small enough again: continuous saving goes on without a question.
    await edit(id, `${usual}!`);
    assert.equal((await save()).ok, true);
    assert.equal(await read(drive.text, ...(encrypted ? [key.text] : [])), `${usual}!`);
  });

  await check(`${kind}: refused before a location is chosen, with the reason`, async () => {
    picks = [];
    messages.length = 0;
    const refused = await link(big, { skipGuide: true });
    assert.deepEqual([refused.ok, refused.reason], [false, 'size-limit']);
    assert.equal(await Links.readWorkspaceHandle(big), null);
    assert.match(messages.join(' '), /32 MB.*full backup/u);
  });
}

await check('an imported package is not linked to a working file it does not fit into', async () => {
  picks = [];
  const { payload } = await Package.buildAssessmentPackage(big);
  const before = Store.listProjects().length;
  for (const run of [
    Package.saveAssessmentPackagePayloadAsWorkspaceFile,
    Package.saveAssessmentPackagePayloadAsEncryptedVault,
  ]) {
    const refused = await run(payload, 'Import');
    assert.deepEqual([refused.ok, refused.reason], [false, 'size-limit']);
  }
  assert.equal(Store.listProjects().length, before);
});

await check('no location is asked for when only the envelope is too much', async () => {
  const id = await create('x');
  const over = async (count) => {
    await edit(id, 'x'.repeat(count));
    const { vault } = await Package.buildEncryptedAssessmentVault(id);
    return JSON.stringify(vault, null, 2).length - LIMIT;
  };
  const [less, more] = [await over(MB), await over(2 * MB)];
  const excess = await over(MB + Math.ceil(((300 - less) / (more - less)) * MB));
  assert.ok(excess > 0 && excess < 1000, `${excess} bytes too many`);
  assert.equal((await Package.checkWorkingFile(id, { encrypted: true })).ok, false);
});

await check('a chosen file holds the package again when the import cannot be stored', async () => {
  const { payload } = await Package.buildAssessmentPackage(small);
  for (const [run, files] of [
    [Package.saveAssessmentPackagePayloadAsWorkspaceFile, 1],
    [Package.saveAssessmentPackagePayloadAsEncryptedVault, 2],
  ]) {
    // Choosing an existing file has emptied it.
    const drives = Array.from({ length: files }, (_, i) => driveFile(`chosen-${i}.json`));
    picks = drives.map((drive) => drive.handle);
    repository.faults.batch = () => ({ ok: false, reason: 'storage-failed' });
    const refused = await run(payload, 'Import');
    repository.faults.batch = null;
    assert.equal(refused.ok, false);
    assert.equal(await read(...drives.map((drive) => drive.text)), usual);
  }
});

await check('entries that could not be saved: named before a location is chosen', async () => {
  picks = [];
  messages.length = 0;
  // Without a running interface nothing confirms that the open assessment is saved.
  assert.equal((await Store.setActiveProjectId(small)).ok, true);
  const refused = await Files.saveProjectAsWorkspaceFile(small, { skipGuide: true });
  assert.deepEqual([refused.ok, refused.reason], [false, 'active-snapshot-flush-not-confirmed']);
  assert.match(messages.join(' '), /nicht im Browser gesichert/u);
});

console.log(failed ? `\n${failed} failed` : '\nAll checks passed');
process.exit(failed ? 1 : 0);
