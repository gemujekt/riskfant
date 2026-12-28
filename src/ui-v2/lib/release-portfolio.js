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
import { updateRepositoryProjects } from '../../portfolio/portfolio-repository-store.js';
import { withDocumentProjectName } from '../../portfolio/project-name.js';
import {
  forgetStartAttempts,
  heldBackAssessment,
  noteStartAttempt,
} from '../../core/start-guard.js';
import { toast } from '../shell/services.js';
import { withoutCopiedRelease } from '../../oversight/copies.js';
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

// Refusals that say nothing about the assessment itself: another writer, a commit that still runs.
const NO_DAMAGE = ['writer-conflict', 'working-document-busy'];

/**
 * Open a stored assessment at the start. `damaged: true`: its document or its structure cannot be
 * used, so another assessment may be opened instead; any other failure ends the start.
 */
async function openStored(id) {
  if (getActiveProjectId() !== id) {
    const switched = await setActiveProjectId(id);
    if (switched?.ok === false)
      return {
        ...switched,
        damaged: switched.reason === 'target-load-failed' && !NO_DAMAGE.includes(switched.details),
      };
  }
  const model = await installProjectModel();
  // A refused commit is a storage problem, not a damaged assessment.
  return model.ok ? model : { ...model, damaged: !model.error?.commit };
}

/** No assessment is open: no working document, the standard risk model, no profile. */
async function closeAssessment() {
  const closed = getActiveProjectId() === null ? { ok: true } : await setActiveProjectId(null);
  return closed?.ok === false ? closed : installProjectModel();
}

export function createPortfolioApi({ getStore, cellsOf, emptyDoc }) {
  const snapshotOf = (doc) => Object.fromEntries(cellsOf(doc).map((c) => [c.key, c.value]));
  // Assessment this start left closed; its content is read again only when the user opens it.
  let heldBack = null;
  /**
   * Stored document of a project that is not open: `{ doc }`. One that cannot be read is never an empty
   * one: `{ doc: null, unreadable }` with 'damaged' (document or structure) or 'not-loaded' (left closed
   * by the start, or a read error that may pass).
   */
  function readDoc(id) {
    const unreadable = (state) => ({ doc: null, unreadable: state });
    if (id === heldBack) return unreadable('not-loaded');
    const read = readSnapshotForMutation(id);
    if (!read.ok) return unreadable(read.retryable ? 'not-loaded' : 'damaged');
    const stored = read.snapshot[AUTOSAVE_KEY];
    const content = stored ? parse(stored) : {};
    if (!content) return unreadable('damaged');
    try {
      const doc = foldAiActCopies({ ...emptyDoc(), ...content });
      doc.gdpr = parse(read.snapshot[GDPR_STORAGE_KEY]) || doc.gdpr;
      return { doc };
    } catch {
      return unreadable('damaged');
    }
  }
  let syncTimer = null;
  let switches = 0;
  let lastSwitch = Promise.resolve();
  async function openNow(id, load) {
    const store = getStore();
    clearTimeout(syncTimer);
    const source = getActiveProjectId();
    const flushed = source ? await store.flush() : null;
    if (flushed?.ok === false)
      return report(t('v2.views.release.action.saveBeforeSwitch'), flushed);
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
    // Input during the switch still belongs to the assessment that is left: back, save it, once more.
    const input = Boolean(source) && (store.hasPending || store.saveState === 'error');
    if (model.ok && !input && load() !== false) {
      if (id === heldBack) heldBack = null;
      forgetStartAttempts();
      return { ok: true };
    }
    // An assessment without its risk model would show wrong scales, and one that cannot be loaded would
    // leave the previous one on screen over it: what was open before is open again, also none.
    if (source !== id) {
      await switchTo(source);
      await installProjectModel();
      if (model.ok && input) return openNow(id, load);
    }
    return report(
      t('v2.views.release.action.open'),
      model.ok ? { ok: false, reason: 'assessment-not-loaded' } : model,
    );
  }
  const api = {
    activeId: () => getActiveProjectId(),
    projects: () => listProjects(),
    allProjects: () => listProjects(),
    readDoc,
    newId,
    /**
     * Boot: opens the project that was open last, else the first one of the registry, and creates an
     * empty one when there is none. A project that cannot be opened keeps no other one closed: the next
     * one opens. `{ ok, id, skipped, heldBack }`; `id: null`: none could be opened, or the starts with
     * the last one were aborted (`heldBack`), and the portfolio is shown without an open assessment.
     */
    async ensureActive() {
      const pointer = getActiveProjectId();
      const held = heldBackAssessment();
      if (held && getProject(held) && (pointer === held || !pointer)) {
        heldBack = held;
        const closed = await closeAssessment();
        return closed.ok ? { ok: true, id: null, skipped: [], heldBack } : closed;
      }
      if (!listProjects().length) {
        const created = await api.createRaw({
          id: newId(),
          name: t('v2.shell.common.newAssessment'),
          doc: emptyDoc(),
        });
        if (created?.ok === false) return created;
      }
      const ids = listProjects().map(({ id }) => id);
      const skipped = [];
      for (const id of ids.includes(pointer) ? new Set([pointer, ...ids]) : ids) {
        noteStartAttempt(id);
        const opened = await openStored(id);
        if (opened.ok) return { ok: true, id, skipped };
        if (!opened.damaged) return opened;
        console.warn('[ui-v2/portfolio] assessment not opened at the start', id, opened);
        skipped.push(id);
      }
      forgetStartAttempts();
      const closed = await closeAssessment();
      return closed.ok ? { ok: true, id: null, skipped } : closed;
    },
    /** Risk model of a stored project, null when it cannot be determined. */
    riskModelOf(id) {
      const state = inspectProjectRiskModelState(loadSnapshotFor(id));
      return state.consistent ? state.riskModel || null : null;
    },
    async createWithContent({ id, name, doc: source, restored = false }) {
      // The release of an assessment that stays in the portfolio is not taken over by its copy. An
      // assessment that comes back after its deletion is no copy.
      const others = getStore()
        .assessments()
        .filter((a) => a.id !== id);
      const doc = restored
        ? source
        : withoutCopiedRelease(
            source,
            others.map((a) => a.doc),
          );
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
    /** A switch is running or waiting: the repository may name another assessment than the shell shows. */
    get switching() {
      return switches > 0;
    },
    /**
     * Opens a project. Switches run one after the other, so the last one that was asked for stays open.
     * `load` shows the opened document and returns false when it cannot.
     */
    open(id, load) {
      switches += 1;
      const turn = lastSwitch
        .then(() =>
          getActiveProjectId() === id && getStore().activeId === id ? { ok: true } : openNow(id, load),
        )
        .finally(() => {
          switches -= 1;
        });
      lastSwitch = turn.catch(() => {});
      return turn;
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
    /** Kept with the registry entry; neither the date of the assessment nor the backup reminder moves. */
    async setLastExport(id, lastExport) {
      const result = await updateRepositoryProjects(
        (projects) =>
          projects.some((p) => p.id === id)
            ? projects.map((p) => (p.id === id ? { ...p, lastExport } : p))
            : null,
        { contentChanged: false },
      );
      if (result?.ok === false) console.warn('[ui-v2/portfolio] last export not stored', result);
    },
    async remove(id, options) {
      if (id === heldBack) forgetStartAttempts();
      const result = await deleteProject(id, options);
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
