// Storage backend of the interface.
// The shell keeps no storage of its own: it reads and writes the cells of the app's working document
// through the persistence port (core/persistence/assessment-store.js). The boot in src/bootstrap.js
// has already published and bound the repository, bound the single writer and installed the
// lifecycle (writer handoff, emergency journal, leave prompt). This backend registers the shell as
// the source of unsaved state for that lifecycle, so a hidden tab, a writer handoff or a closed
// window flush or journal the shell's changes.
//
// Cells: the assessment autosave blob (AUTOSAVE_KEY) and the GDPR state (riskfant.gdpr.v1) of
// one assessment. Every commit goes through submitWorkingCells: a refused commit is reported to the
// persistence error UI and the lifecycle.
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../../contracts.js';
import { GDPR_STORAGE_KEY, normalizeGdprState } from '../../core/dsgvo-state.js';
import { isWorkingWindowHandoffActive } from '../../core/working-window-handoff.js';
import { encodeAssessmentAutosaveBlob } from '../../core/assessment-persistence-port.js';
import {
  captureWorkingAssessmentAutosave,
  readWorkingCell,
  readWorkingJson,
  registerWorkingStateSource,
  submitWorkingCells,
} from '../../core/persistence/assessment-store.js';
import { getAssessmentLifecycle } from '../../core/persistence/assessment-store.js';
import { createAssessmentUid } from '../../core/assessment-uid.js';
import { isPlaceholderProjectName } from '../../portfolio/project-name.js';
import { withCurrentGdprRiskLevel } from '../../services/scoring.js';
import { emptyDoc } from './store.js';
import { foldAiActCopies } from './ai-act-slice.js';
import { t } from './rkf.js';

const WORKING_ID = 'working-document';
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const docName = (d) => d?.project?.name || d?.system?.name || t('v2.views.common.newAssessment');

/** Cells of one assessment document.
 * The assessment cell goes through the shared encoder, so it carries the Combined reader
 * requirements. A document that declares the schema without them (state after a project file
 * import) is refused by the recovery validation.
 */
export function cellsOf(doc) {
  const blob = clone(doc) || {};
  delete blob.__projectMeta;
  return [
    { key: AUTOSAVE_KEY, value: encodeAssessmentAutosaveBlob(blob) },
    { key: GDPR_STORAGE_KEY, value: JSON.stringify(normalizeGdprState(doc?.gdpr)) },
  ];
}

// Working-document port of the app; tests pass their own.
const APP_PORT = Object.freeze({
  captureWorkingAssessmentAutosave,
  readWorkingCell,
  readWorkingJson,
  registerWorkingStateSource,
  submitWorkingCells,
  lifecycle: getAssessmentLifecycle,
});
// Delay of the write-back after a load: the boot settles first; a reload inside this window is
// still covered by the emergency journal.
const WRITE_BACK_DELAY_MS = 800;

export function createReleaseBackend({
  getStore,
  portfolio = null,
  port = APP_PORT,
  schedule = (fn, ms) => setTimeout(fn, ms),
}) {
  const {
    captureWorkingAssessmentAutosave,
    readWorkingCell,
    readWorkingJson,
    registerWorkingStateSource,
    submitWorkingCells,
  } = port;
  const confirmed = new Map();
  const memory = new Map();
  let current = null;
  // The stored document `current` was loaded from. Every commit names it, so the storage refuses the
  // cells of one assessment while another one is selected.
  let documentId = null;
  const binding = () => (portfolio ? { documentId } : {});
  const session = {
    get(k) {
      try {
        return globalThis.sessionStorage?.getItem(`ui-v2:${k}`) ?? memory.get(k) ?? null;
      } catch {
        return memory.get(k) ?? null;
      }
    },
    set(k, v) {
      memory.set(k, String(v));
      try {
        globalThis.sessionStorage?.setItem(`ui-v2:${k}`, String(v));
      } catch {
        /* memory only */
      }
      return true;
    },
    del(k) {
      memory.delete(k);
      try {
        globalThis.sessionStorage?.removeItem(`ui-v2:${k}`);
      } catch {
        /* memory only */
      }
    },
  };
  /**
   * The profile of an assessment is stored twice, and both copies must match. An import that replaces it
   * writes the separate copy first: when the rest and the way back fail, that copy is still to be saved.
   */
  const unsavedProfile = () => {
    const own = current.customizationProfile;
    if (!own?.provenance?.fingerprint || (portfolio && portfolio.activeId() !== documentId)) return [];
    const stored = readWorkingCell(KEY_ASSESSMENT_CUSTOMIZATION_PROFILE);
    return stored && !stored.includes(own.provenance.fingerprint)
      ? [{ key: KEY_ASSESSMENT_CUSTOMIZATION_PROFILE, value: JSON.stringify(own) }]
      : [];
  };
  const unsavedCells = () =>
    current
      ? [...cellsOf(current).filter((c) => confirmed.get(c.key) !== c.value), ...unsavedProfile()]
      : [];
  // Loading completes a document (assessment id of a first start or a new project, reader
  // envelope, normalized GDPR state), so its cells can differ from the stored ones although the
  // user changed nothing. Left unsaved, the lifecycle would treat that difference as unsaved work
  // and journal it. The completed document is therefore written once, shortly after the load,
  // through the same commit as every save. A refusal stays silent here (report: false); the next
  // regular save reports it.
  let writeBackToken = 0;
  function writeBackAfterLoad() {
    const token = (writeBackToken += 1);
    schedule(() => {
      if (token !== writeBackToken) return;
      let pendingSave = false;
      try {
        pendingSave = getStore()?.hasPending === true;
      } catch {
        pendingSave = false;
      }
      // A pending save of the store writes every differing cell itself.
      if (pendingSave) return;
      const changed = unsavedCells();
      if (!changed.length) return;
      Promise.resolve()
        .then(() =>
          submitWorkingCells(changed, { source: 'ui-v2-store', report: false, ...binding() }),
        )
        .then((result) => {
          if (result?.ok === true) for (const c of changed) confirmed.set(c.key, c.value);
        })
        .catch(() => {
          /* the next regular save writes and reports */
        });
    }, WRITE_BACK_DELAY_MS);
  }

  /** Unsaved input the document before left in its emergency copy is kept and reported. */
  const settleJournalOfOthers = () => port.lifecycle?.()?.settleJournalOfOthers?.();

  /**
   * Every project of the registry. The open one keeps the document that is passed, the others are read
   * from their stored snapshots (read only, for the overview).
   */
  const listProjects = (openId, doc, stamp = new Date().toISOString()) =>
    portfolio.projects().map((p) => ({
      id: p.id,
      name: p.name || t('v2.views.common.newAssessment'),
      createdAt: p.createdAt || stamp,
      updatedAt: p.updatedAt || p.lastModified || p.createdAt || stamp,
      lastExport: p.lastExport || null,
      dataset: 'eigen',
      ...(p.id === openId ? { doc } : portfolio.readDoc(p.id)),
    }));

  const backend = {
    listProjects,
    loadWorkspace() {
      const activeId = portfolio ? portfolio.activeId() : WORKING_ID;
      // No project is open: there is no working document to read or to complete.
      if (!activeId) {
        const list = listProjects(null, null);
        current = null;
        documentId = null;
        settleJournalOfOthers();
        return { version: 1, activeId: null, items: list };
      }
      // Never mistake an unreadable document for an empty one: the boot fails into the recovery screen.
      const autosave = captureWorkingAssessmentAutosave();
      if (!autosave.ok)
        throw Object.assign(new Error('ui-v2-working-document-unreadable'), { details: autosave });
      const gdpr = readWorkingJson(GDPR_STORAGE_KEY, { fallback: null, objectOnly: true });
      const doc = foldAiActCopies({ ...emptyDoc(), ...(autosave.missing ? {} : autosave.blob) });
      // The write-back after the load also renews a risk level stored by an earlier version. The level
      // frozen at a completion stays: it shows that a rule has changed the result since then.
      const check = gdpr || doc.gdpr || emptyDoc().gdpr;
      doc.gdpr = check.finalizedAt ? check : withCurrentGdprRiskLevel(check);
      doc.project = doc.project || {};
      // The first start mints the stable assessment id.
      if (!doc.project.assessmentUid) doc.project.assessmentUid = createAssessmentUid();
      // A project created without a document (working file) is named in the registry only.
      if (autosave.missing && portfolio) {
        const active = portfolio.projects().find((p) => p.id === portfolio.activeId());
        if (active?.name && !isPlaceholderProjectName(active.name)) {
          doc.project = { ...doc.project, name: active.name };
          doc.system = { ...doc.system, name: active.name };
        }
      }
      // Only a complete load replaces the state of the previous document.
      const loaded = (activeId) => {
        for (const key of [AUTOSAVE_KEY, GDPR_STORAGE_KEY])
          confirmed.set(key, readWorkingCell(key) ?? null);
        current = doc;
        documentId = activeId;
        settleJournalOfOthers();
        writeBackAfterLoad();
      };
      const now = new Date().toISOString();
      const stamp = doc.lastSaved || doc.savedAt || doc.updatedAt || now;
      if (!portfolio) {
        loaded(null);
        return {
          version: 1,
          activeId: WORKING_ID,
          items: [
            {
              id: WORKING_ID,
              name: docName(doc),
              createdAt: doc.createdAt || stamp,
              updatedAt: stamp,
              dataset: autosave.missing ? 'leer' : 'eigen',
              doc,
            },
          ],
        };
      }
      const list = listProjects(activeId, doc, stamp);
      loaded(activeId);
      return { version: 1, activeId, items: list };
    },
    /** `report: false` for a repeated attempt: the first failure is already shown. */
    saveWorkspace(ws, { report = true } = {}) {
      if (ws.activeId === null) return { ok: false, reason: 'portfolio-no-active-project' };
      const item = ws.items.find((i) => i.id === ws.activeId);
      // The open one is being deleted: its content is not replaced by the one of another assessment.
      if (!item) return { ok: true, unchanged: true };
      current = item.doc;
      const changed = unsavedCells();
      if (!changed.length) return { ok: true, unchanged: true };
      return submitWorkingCells(changed, {
        source: 'ui-v2-store',
        report,
        ...binding(),
      }).then((result) => {
        if (result?.ok === true) {
          for (const c of changed) confirmed.set(c.key, c.value);
          portfolio?.syncSoon();
        }
        return result;
      });
    },
    // A small marker in localStorage from the first unsaved input until the save is confirmed. If the
    // page ends without its closing events, the next start reports the loss instead of hiding it.
    markUnsaved() {
      port.lifecycle?.()?.markUnsaved?.();
    },
    // A change that was taken back before the save leaves nothing to write: the marker ends here.
    confirmUnchanged() {
      port.lifecycle?.()?.onCommitConfirmed?.();
    },
    resetWorkspace() {
      /* the data deletion of the app clears the working document itself */
    },
    storageBytes() {
      return cellsOf(current || emptyDoc()).reduce((n, c) => n + c.value.length * 2, 0);
    },
    kv: session,
    portfolio,
  };

  // Source of unsaved working state for the IndexedDB lifecycle (journal deltas, leave prompt,
  // flush before the writer is released). `documentId` names the document these cells belong to: while a
  // switch runs, the interface still holds the one before.
  registerWorkingStateSource({
    hasPending: () => getStore().hasPending || unsavedCells().length > 0,
    captureUnsavedCells: () => unsavedCells().map((c) => [c.key, c.value]),
    ownedKeys: () => [AUTOSAVE_KEY, GDPR_STORAGE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE],
    ...(portfolio ? { documentId: () => documentId } : {}),
    flush: () => getStore().flush(),
  });
  globalThis.addEventListener?.('beforeunload', (event) => {
    if (isWorkingWindowHandoffActive() || port.lifecycle?.()?.keepBeforeLeaving?.() !== false)
      return;
    event.preventDefault();
    event.returnValue = true;
  });
  return backend;
}
