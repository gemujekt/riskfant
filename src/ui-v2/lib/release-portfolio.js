// Portfolio of the interface.
// The projects live in the app's assessment repository: the boot (src/bootstrap.js,
// portfolio-working-boot) has bound the working document of the active project, the project registry
// and the lifecycle. The shell's portfolio actions call the app's project store
// (portfolio/projects-store.js) instead of keeping a workspace of its own:
//   open      flush the shell, sync the source project's metadata, switch the active project in
//             process (selectAndHydrate of the repository), reload the shell from the new document;
//   create    project with snapshot (with the active customizing profile, if any);
//   rename, delete, duplicate: the registry operations of the app.
// Loaded by app.js through a dynamic import.
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../../contracts.js';
import { GDPR_STORAGE_KEY } from '../../core/dsgvo-state.js';
import {
  deleteProject,
  getActiveProjectId,
  getProject,
  listProjects,
  loadSnapshotFor,
  persistSnapshotAndSyncMeta,
  persistSnapshotObjectAndSyncMeta,
  readSnapshotForMutation,
  setActiveProjectId,
  updateProject,
  createProjectWithSnapshot,
} from '../../portfolio/projects-store.js';
import {
  inspectProjectCustomizationSnapshot,
  inspectProjectRiskModelState,
} from '../../portfolio/customization-project.js';
import { withDocumentProjectName } from '../../portfolio/project-name.js';
import { toast } from '../shell/services.js';
import { foldAiActCopies } from './ai-act-slice.js';
import { t } from './rkf.js';

const parse = (raw) => {
  try {
    const v = JSON.parse(raw);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
};
const newId = () =>
  globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
const reasonText = (r) => r?.reason || r?.code || 'unknown';
function report(action, result) {
  console.warn(`[ui-v2/portfolio] ${action} failed`, result);
  toast(t('v2.views.release.failed', { action, reason: reasonText(result) }), {
    kind: 'error',
    ms: 8000,
  });
  return result;
}

/**
 * Write a new name into the stored document of a project that is not open: project and system name,
 * as the store does for the open one. A project without a document keeps only the registry name.
 */
export async function renameStoredDocument(id, name) {
  const read = readSnapshotForMutation(id);
  if (!read.ok) return read;
  if (!read.present) return { ok: true };
  const doc = parse(read.snapshot[AUTOSAVE_KEY]);
  if (!doc) return { ok: true };
  return persistSnapshotObjectAndSyncMeta(
    id,
    {
      ...read.snapshot,
      [AUTOSAVE_KEY]: JSON.stringify(withDocumentProjectName(doc, name)),
    },
    { projectPatch: { name } },
  );
}

/**
 * Install the risk model and the customization profile of the project that is open now. Ratings,
 * scales and exports read the installed model, so it changes together with the project.
 */
async function installProjectModel() {
  try {
    await globalThis.__rkfCustomizationRuntime?.rehydrateCurrentAssessmentSnapshot?.();
    return { ok: true };
  } catch (error) {
    return { ok: false, reason: error?.reason || 'risk-model-not-installed', error };
  }
}

export function createPortfolioApi({ getStore, cellsOf, emptyDoc }) {
  const snapshotOf = (doc) => Object.fromEntries(cellsOf(doc).map((c) => [c.key, c.value]));
  function docOf(id) {
    const snap = loadSnapshotFor(id) || {};
    const doc = foldAiActCopies({ ...emptyDoc(), ...(parse(snap[AUTOSAVE_KEY]) || {}) });
    doc.gdpr = parse(snap[GDPR_STORAGE_KEY]) || doc.gdpr;
    return doc;
  }
  let syncTimer = null;
  const api = {
    activeId: () => getActiveProjectId(),
    projects: () => listProjects(),
    allProjects: () => listProjects(),
    docOf,
    newId,
    /**
     * Boot: the shell always works on a project. Picks the first project of the registry or
     * creates an empty one.
     */
    async ensureActive() {
      const active = getActiveProjectId();
      if (active && getProject(active)) return { ok: true, id: active };
      let target = listProjects()[0]?.id;
      if (!target) {
        const created = await api.createRaw({
          id: newId(),
          name: t('v2.shell.common.newAssessment'),
          doc: emptyDoc(),
        });
        if (created?.ok === false) return created;
        target = created?.project?.id || created?.id || listProjects()[0]?.id;
      }
      const switched = await setActiveProjectId(target);
      if (switched?.ok === false) return switched;
      const model = await installProjectModel();
      return model.ok ? { ok: true, id: target } : model;
    },
    /** Risk model of a stored project, null when it cannot be determined. */
    riskModelOf(id) {
      const state = inspectProjectRiskModelState(loadSnapshotFor(id));
      return state.consistent ? state.riskModel || null : null;
    },
    async createWithContent({ id, name, doc }) {
      const snapshot = snapshotOf(doc);
      if (doc.customizationProfile)
        snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE] = JSON.stringify(doc.customizationProfile);
      const state = inspectProjectCustomizationSnapshot(snapshot);
      if (!state.openable) return { ok: false, reason: state.reason };
      return createProjectWithSnapshot({ id, name }, snapshot);
    },
    async createRaw({ id, name, doc }) {
      const partial = { id, name };
      const customization = await import('../../portfolio/customization-project.js');
      return customization.createProjectWithActiveCustomization(partial, snapshotOf(doc), {});
    },
    /** Only an `empty` assessment gets the profile preset of the portfolio. */
    async create({ empty = false, ...spec }) {
      const result = empty ? await api.createRaw(spec) : await api.createWithContent(spec);
      return result?.ok === false
        ? report(t('v2.views.release.action.create'), result)
        : { ok: true };
    },
    async open(id) {
      const store = getStore();
      clearTimeout(syncTimer);
      const flushed = await store.flush();
      if (flushed?.ok === false)
        return report(t('v2.views.release.action.saveBeforeSwitch'), flushed);
      const source = getActiveProjectId();
      if (source) {
        const meta = await persistSnapshotAndSyncMeta(source);
        if (meta?.ok === false) return report(t('v2.views.release.action.updateOverview'), meta);
      }
      // The repository refuses a switch while a commit is still in flight ('working-document-busy');
      // the switch waits for it instead of failing.
      const switchTo = async (target) => {
        let switched;
        for (let attempt = 0; attempt < 8; attempt += 1) {
          switched = await setActiveProjectId(target);
          if (switched?.ok !== false || switched.reason !== 'working-document-busy') break;
          await new Promise((r) => setTimeout(r, 250));
        }
        return switched;
      };
      const switched = await switchTo(id);
      if (switched?.ok === false) return report(t('v2.views.release.action.open'), switched);
      const model = await installProjectModel();
      if (model.ok) return { ok: true };
      // An assessment without its risk model would show wrong scales: the previous one stays open.
      if (source && source !== id) {
        await switchTo(source);
        await installProjectModel();
      }
      return report(t('v2.views.release.action.open'), model);
    },
    async rename(id, name) {
      // Header, overview, system info and reports read the name from the document. The store saves
      // the open project's document before this call; a project that is not open gets the name
      // written into its stored document here, together with the registry row.
      if (id !== getActiveProjectId()) {
        const written = await renameStoredDocument(id, name);
        if (written?.ok === false) return report(t('v2.views.release.action.rename'), written);
      }
      const result = await updateProject(id, { name });
      return result == null || result?.ok === false
        ? report(t('v2.views.release.action.rename'), result || { reason: 'project-not-updated' })
        : { ok: true };
    },
    /** Registry name of a project whose open document was replaced. */
    async nameFollows(id, name) {
      if (!getProject(id) || getProject(id).name === name) return;
      const result = await updateProject(id, { name });
      if (result == null) console.warn('[ui-v2/portfolio] list name not updated', id);
    },
    async remove(id) {
      const result = await deleteProject(id);
      return result?.ok === false
        ? report(t('v2.views.release.action.delete'), result)
        : { ok: true };
    },
    /** Keep the registry metadata (name, progress, last change) in step with the open project. */
    syncSoon() {
      clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        const id = getActiveProjectId();
        if (id) void persistSnapshotAndSyncMeta(id);
      }, 2500);
    },
  };
  return api;
}
