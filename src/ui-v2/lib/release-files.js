// File formats of the interface. Every file the shell writes or reads comes from the builders,
// readers and checks below, with their file names; the shell only presents them.
//   full backup    core/persistence/full-backup.js runFullBackup (every assessment of the repository,
//                  built by portfolio/portfolio-repository-full-backup.js)
//   raw backup     core/persistence/offline-repository-rescue.js (read-only export of the repository
//                  records of this build's scope)
//   reading        core/recovery/format-router.js inspectRecoveryFile (every recovery format, package,
//                  vault with private key, project file, Combined state); restore as a copy:
//                  portfolio/project-recovery-backup.js restoreRecoveryFileAsCopy
//   package        portfolio/assessment-package.js (riskfant-assessment-package 1.0, vault 1.0 with
//                  private-key file): export, check and import
//   working file   portfolio/file-workspace.js: create (createProjectAsWorkspaceFile,
//                  createProjectAsEncryptedWorkspaceFile), link, continuous writing, open
// shell/flows.js and views/portfolio.js import it dynamically.
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../../contracts.js';
import { GDPR_STORAGE_KEY } from '../../core/dsgvo-state.js';
import { emptyDoc, store } from './store.js';
import { toast } from '../shell/services.js';
import { foldAiActCopies } from './ai-act-slice.js';
import { hasUnsavedInput } from '../shell/unsaved.js';
import { t } from './rkf.js';
import { sourceKindOfFormat } from './source-kinds.js';
import { buildPortfolioFilename } from '../../export/utils.js';
import { exportFileLabel } from '../../export/export-file-names.js';
// Registers the export freshness barrier (flushAnalysisStateNow) the app's builders call first.
import './app-state-bridge.js';

const parse = (raw) => {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};

/** Assessment cells of the app (snapshot) → document of the shell (as release-backend.js loads it). */
export function docOfSnapshot(snapshot) {
  const snap = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const doc = foldAiActCopies({ ...emptyDoc(), ...(parse(snap[AUTOSAVE_KEY]) || {}) });
  doc.gdpr = parse(snap[GDPR_STORAGE_KEY]) || doc.gdpr;
  doc.project = doc.project || {};
  return doc;
}

async function saved() {
  const r = await store.flush();
  if (r?.ok === false) return false;
  // Files and dialogs of the app name an assessment by its registry row.
  const { getActiveProjectId, persistSnapshotAndSyncMeta } =
    await import('../../portfolio/projects-store.js');
  const id = getActiveProjectId();
  if (id) await persistSnapshotAndSyncMeta(id);
  return true;
}

// ── Full backup and raw backup ──────────────────────────────────────────────
/**
 * Full backup of the app: `{ ok, filename, fileCount, count, restorable, complete, notRestorable,
 * message }`. `complete`: every assessment can be restored from it; `notRestorable`: the names of
 * those that cannot; `message`: the result in words.
 */
export async function fullBackup() {
  if (!(await saved())) return { ok: false, reason: 'save-failed' };
  const { holdsEveryAssessment, runFullBackup } =
    await import('../../core/persistence/full-backup.js');
  const r = await runFullBackup();
  if (!r?.ok) return { ok: false, reason: r?.reason || 'portfolio-backup-failed' };
  const { describeBackupResult } = await import('../../core/persistence/storage-safeguard-panel.js');
  const count = r.assessmentCount ?? store.assessments().length;
  return {
    ok: true,
    filename: r.filename || '',
    fileCount: r.fileCount || 1,
    count,
    restorable: r.restorableCount ?? count,
    complete: holdsEveryAssessment(r),
    notRestorable: (r.notRestorable || []).map(({ name }) => name),
    message: describeBackupResult(r),
  };
}

/**
 * Raw backup of the app: `{ ok, filename, text, omitted, missing }`. `text`: exactly the downloaded
 * bytes; `omitted`: number of records left out; `missing`: `{ id, name }` of the assessments whose
 * current state is not in the file.
 */
export async function rawBackup() {
  if (!(await saved())) return { ok: false, reason: 'save-failed' };
  const { ownOfflineAssessmentScope } = await import('../../core/persistence/full-backup.js');
  const scope = await ownOfflineAssessmentScope();
  if (!scope) return { ok: false, reason: 'repository-backup-scope-required' };
  const { exportOfflineRepositoryRescue } =
    await import('../../core/persistence/offline-repository-rescue.js');
  const r = await exportOfflineRepositoryRescue({ scope, appVersion: appVersion() });
  if (!r?.ok) return { ok: false, reason: r?.reason || 'raw-backup-failed' };
  const filename = buildPortfolioFilename(exportFileLabel(null, 'rawBackup'), 'json');
  downloadText(r.text, filename);
  const names = new Map(store.allAssessments().map(({ id, name }) => [id, name]));
  return {
    ok: true,
    filename,
    text: r.text,
    omitted: r.omitted,
    missing: r.missing.map((id) => ({ id, name: names.get(id) || id })),
  };
}

function appVersion() {
  /* global __RKF_BRAND__ */
  return typeof __RKF_BRAND__ !== 'undefined'
    ? String(__RKF_BRAND__?.meta?.version || 'unknown')
    : 'unknown';
}

function downloadText(text, filename) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  try {
    link.href = url;
    link.download = filename;
    link.hidden = true;
    document.body.appendChild(link);
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}

// ── Reading recovery sources and restoring ──────────────────────────────────
/** Read-only context of the app's recovery dialogs (catalog, risk model, own repository scope). */
async function recoveryContext(extra = {}) {
  const { currentContractContext } = await import('../../core/project-context.js');
  return { ...currentContractContext(), ...extra };
}

/**
 * Check a file with the app's recovery reader. `{ ok: true, kind, inspection, context }`,
 * `{ ok: false, needsKey: true }` for a vault without private key, or `{ ok: false, reason, details }`.
 */
export async function inspectSource(text, { privateKey = '' } = {}) {
  const { inspectRecoveryFile } = await import('../../core/recovery/format-router.js');
  const context = await recoveryContext({
    ...(privateKey ? { privateKey } : {}),
    partialRecovery: false,
  });
  let inspection;
  try {
    inspection = await inspectRecoveryFile(text, context);
  } catch {
    inspection = { ok: false, reason: 'recovery-file-check-failed' };
  }
  if (!inspection?.ok) {
    if (!privateKey && inspection?.reason === 'recovery-private-key-required')
      return { ok: false, needsKey: true, reason: inspection.reason };
    return {
      ok: false,
      reason: inspection?.reason || 'recovery-file-check-failed',
      details: inspection,
    };
  }
  return { ok: true, kind: sourceKindOfFormat(inspection.format), inspection, context };
}

/** Restore one checked entry as a new assessment of the portfolio (the app's copy restore). */
export async function restoreAsCopy(text, { entryId, context, name }) {
  if (!(await saved())) return { ok: false, reason: 'save-failed' };
  const { restoreRecoveryFileAsCopy } = await import('../../portfolio/project-recovery-backup.js');
  const r = await restoreRecoveryFileAsCopy(text, { entryId, context, target: 'copy', name });
  // The copy is stored and verified under the name of its source; the document then gets the name of
  // the copy, so original and copy stay distinguishable everywhere.
  if (r?.ok && name && r.projectId) {
    const { renameStoredDocument } = await import('./release-portfolio.js');
    const renamed = await renameStoredDocument(r.projectId, name);
    if (renamed?.ok === false) console.warn('[ui-v2/files] name of the copy not written', renamed);
  }
  if (r?.ok || r?.committed) store.syncFromBackend('workspace');
  return r || { ok: false, reason: 'recovery-copy-failed' };
}

// ── Assessment package and vault ────────────────────────────────────────────
const exportUnit = () =>
  import('../../portfolio/assessment-package.js');

/** Package or vault of a portfolio assessment with the app's export (files and names of the app). */
export async function exportPackage({
  projectId,
  modules = null,
  vault = false,
  registerNotes = true,
}) {
  if (!store.repositoryPortfolio) return { ok: false, reason: 'portfolio-required' };
  if (!(await saved())) return { ok: false, reason: 'save-failed' };
  const mod = await exportUnit();
  const r = vault
    ? await mod.exportEncryptedAssessmentVault(projectId, { modules, registerNotes })
    : await mod.exportAssessmentPackage(projectId, { modules, registerNotes });
  if (!r?.ok)
    return { ok: false, reason: r?.reason || 'package-export-failed', details: r?.details };
  return { ok: true, files: vault ? [r.filenames.vault, r.filenames.privateKey] : [r.filename] };
}

/** Check a package or vault file (vault: with its private-key file) with the app's import check. */
export async function readPackage(file, privateKeyFile = null) {
  const mod = await exportUnit();
  let r;
  try {
    r = await mod.parseAssessmentImportLabFiles(file, privateKeyFile);
  } catch (error) {
    r = { ok: false, reason: error?.reason || 'read-failed' };
  }
  if (!r?.ok)
    return {
      ok: false,
      reason: r?.reason || 'read-failed',
      needsKey: r?.reason === 'private-key-required',
    };
  const payload = r.payload;
  return {
    ok: true,
    vault: Boolean(r.vault),
    pkg: {
      app: true,
      payload,
      report: r.report,
      name: payload?.project?.name || '',
      exportedAt: payload?.exportedAt,
      source: payload?.app?.version
        ? t('v2.views.pkg.sourceVersion', { version: payload.app.version })
        : '',
      modules: Array.isArray(payload?.scope?.modules) ? payload.scope.modules : [],
      withoutRegisterNotes: payload?.scope?.registerNotes === 'omitted',
      integrity: { value: payload?.integrity?.canonicalHash || '' },
      doc: docOfSnapshot(payload?.compat?.snapshot),
    },
  };
}

/**
 * Import a checked package: 'browser' creates the assessment, 'file' and 'vault' create it with a
 * linked working file (the app picks the locations and writes the files).
 */
export async function importPackage(payload, name, mode = 'browser') {
  const mod = await exportUnit();
  let r;
  if (mode === 'file') r = await mod.saveAssessmentPackagePayloadAsWorkspaceFile(payload, name);
  else if (mode === 'vault')
    r = await mod.saveAssessmentPackagePayloadAsEncryptedVault(payload, name);
  else r = await mod.commitAssessmentPackageImport(payload, name);
  if (r?.ok) {
    store.syncFromBackend('workspace');
    linksChanged();
  }
  return r || { ok: false, reason: 'import-failed' };
}

// ── Working files ───────────────────────────────────────────────────────────
let onLinks = null;
const linksChanged = () => {
  try {
    onLinks?.();
  } catch (e) {
    console.error(e);
  }
};
/** Callback of the shell for changed working-file links (reload the link list). */
export function onWorkingFileLinksChanged(fn) {
  onLinks = typeof fn === 'function' ? fn : null;
}
let onAdoption = null;
/** Callback of the shell that replaces the open assessment by a newer state of its working file. */
export function onWorkingFileAdoption(fn) {
  onAdoption = typeof fn === 'function' ? fn : null;
}

/**
 * Names the open assessment and its stored state, null while it holds input. The input of a form or a
 * dialog that is typed but not saved belongs to the content it was made for.
 */
const editMark = () =>
  hasUnsavedInput() || document.querySelector('dialog[open][data-entered]') ? null : store.editMark;

// Presentation of the app's working-file flows in this shell: its toasts, its portfolio, its opening.
const HOST = Object.freeze({
  toast: (text, tone = 'info', ms) =>
    toast(String(text || ''), {
      kind: ['success', 'error', 'warning', 'info'].includes(tone) ? tone : 'info',
      ms: ms === 0 ? 10000 : ms || (tone === 'error' ? 8000 : 5500),
    }),
  renderPortfolio: () => store.syncFromBackend('workspace'),
  refreshStatus: () => linksChanged(),
  showUnsupported: () => toast(t('v2.flows.wf.browser'), { kind: 'warning', ms: 8000 }),
  openProject: async (id) => {
    store.syncFromBackend('workspace');
    return store.openAssessmentNow(id);
  },
  // Without a mark the user is asked. Reading the file takes time in which somebody can start to type, so
  // the mark is compared again right before the content is replaced.
  editMark,
  adoptSnapshot: async (id, { snapshot, mark, ...rest }) =>
    (await onAdoption?.(id, {
      doc: docOfSnapshot(snapshot),
      profile: parse(snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]),
      isUnchanged: () => editMark() === mark,
      ...rest,
    })) || { ok: false },
});
let hostInstalled = false;
async function workspaceUnit() {
  const mod = await import('../../portfolio/file-workspace.js');
  if (!hostInstalled) {
    mod.installFileWorkspaceHost(HOST);
    hostInstalled = true;
  }
  return mod;
}
const workspaceStore = () =>
  import('../../portfolio/file-workspace-store.js');

/** New assessment with a working file (encrypted: vault and private-key file) in the app's flow. */
export async function createWithWorkingFile(name, { encrypted = false } = {}) {
  const mod = await workspaceUnit();
  const r = encrypted
    ? await mod.createProjectAsEncryptedWorkspaceFile(name, { skipGuide: true })
    : await mod.createProjectAsWorkspaceFile(name, { skipGuide: true });
  store.syncFromBackend('workspace');
  linksChanged();
  return r || { ok: false };
}

/** Save an existing assessment as working file (encrypted: vault and private key) in the app's flow. */
export async function saveAsWorkingFile(projectId, { encrypted = false } = {}) {
  if (!(await saved())) return { ok: false, reason: 'save-failed' };
  const mod = await workspaceUnit();
  const r = encrypted
    ? await mod.saveProjectAsEncryptedWorkspaceFile(projectId, { skipGuide: true })
    : await mod.saveProjectAsWorkspaceFile(projectId, { skipGuide: true });
  linksChanged();
  return r || { ok: false };
}

/** Open a working file (vault: the app asks for its private key) as an assessment, the app's flow. */
export async function openWorkingFile() {
  if (!(await saved())) return { ok: false, reason: 'save-failed' };
  const mod = await workspaceUnit();
  const r = await mod.openWorkspaceFileFromPicker({ skipGuide: true });
  store.syncFromBackend('workspace');
  linksChanged();
  return r || { ok: false };
}

/**
 * Continuous saving: write the linked file of a project (package or vault) like the app does, or take
 * over a newer state of it. `changed`: the file holds an unknown state (`hash`), nothing was written;
 * `replace` with that hash replaces it.
 */
export async function writeWorkingFile(projectId, record, { replace } = {}) {
  const mod = await workspaceUnit();
  const r = await mod.writePackageToHandle(projectId, record.handle, record, { replace });
  return r?.reason === mod.WORKSPACE_FILE_CHANGED ? { ...r, changed: true } : r;
}

/** Open the unknown state of a linked file as an assessment of its own, which takes over the link. */
export async function openChangedWorkingFile(projectId, record) {
  if (!(await saved())) return { ok: false, reason: 'save-failed' };
  const mod = await workspaceUnit();
  const r = await mod.openChangedWorkspaceFile(projectId, record.handle);
  store.syncFromBackend('workspace');
  linksChanged();
  return r || { ok: false };
}

export async function workingFileLinks() {
  const m = await workspaceStore();
  return m.listWorkspaceHandles();
}
export async function encryptedKind() {
  return (await workspaceStore()).ENCRYPTED_HANDLE_KIND;
}
export async function forgetWorkingFile(projectId) {
  return (await workspaceStore()).deleteWorkspaceHandle(projectId);
}
