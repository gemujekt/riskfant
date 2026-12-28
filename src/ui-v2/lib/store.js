import { classifyPersistenceFailure } from '../../core/persistence/persistence-error-ui.js';
import { t } from './rkf.js';
import { assessmentListName } from './assessment-name.js';
import { invalidateVerbatimTexts, registerVerbatimSource } from '../../core/verbatim-text.js';

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const listeners = new Set();

/** Empty assessment document (autosave blob shape), also the base document of lib/release-backend.js. */
export function emptyDoc() {
  return {
    // Format marker of the autosave blob (core/analysis-state-adapter.js), not the build version.
    docVersion: 'v1.0',
    system: {},
    project: {},
    iso: {},
    versioning: { major: 1, minor: 0, current: 'v1.0', history: [] },
    assessments: {},
    customThreats: [],
    measures: { schemaVersion: 1, items: [], idCounter: 0 },
    threatProfile: null,
    threatProfileState: null,
    compare: {},
    euAiAct: {},
    gdpr: { sectionAnswers: {}, answers: {}, comments: {} },
    summary: {},
  };
}


// ── Persistent workspace ────────────────────────────────────────────────────
// The store never touches browser storage itself. A backend is installed before the shell mounts:
// lib/release-backend.js (installed by ui-v2/app.js), the adapter to the shared working-document port
// (core/persistence/assessment-store.js) with storage authority, writer binding and journal.
// Backend contract: loadWorkspace() -> workspace | null; saveWorkspace(ws) -> { ok } or a promise of
// it; resetWorkspace(); storageBytes(); kv { get, set, del } for UI state (resume route, layout,
// replay, draft metadata); optional portfolio (repository portfolio operations). A workspace with
// `activeId: null` has no open assessment.

const uid = () => 'a-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
const docName = (d) => d?.project?.name || d?.system?.name || t('v2.views.common.newAssessment');
const memoryKv = new Map();
const MEMORY_BACKEND = Object.freeze({
  loadWorkspace: () => null,
  saveWorkspace: () => ({ ok: true }),
  resetWorkspace: () => {},
  storageBytes: () => 0,
  kv: {
    get: (k) => (memoryKv.has(k) ? memoryKv.get(k) : null),
    set: (k, v) => {
      memoryKv.set(k, String(v));
      return true;
    },
    del: (k) => {
      memoryKv.delete(k);
    },
  },
});
let backend = MEMORY_BACKEND;

// A fresh workspace holds one empty assessment.
function freshWorkspace() {
  const id = uid();
  const now = new Date().toISOString();
  return {
    version: 1,
    activeId: id,
    items: [
      {
        id,
        name: t('v2.views.common.newAssessment'),
        createdAt: now,
        updatedAt: now,
        dataset: 'leer',
        doc: emptyDoc(),
      },
    ],
  };
}
function loadWorkspace() {
  const ws = backend.loadWorkspace();
  if (ws?.activeId === null || ws?.items?.some((i) => i.id === ws.activeId)) return ws;
  return freshWorkspace();
}

const state = {
  ws: null,
  ui: {}, // free per-view UI state (filters, selection, open panels) - not part of the document
  saveState: 'idle', // idle | saving | error
  lastSavedAt: null,
  storageOk: true,
};
state.ws = freshWorkspace();
// What the shell reads while no assessment is open: an empty document that belongs to none of them and
// is never stored (the backend refuses to save it).
const NONE_OPEN = { id: null, name: '', dataset: 'leer', doc: emptyDoc() };
// The open one is missing from the list while it is being deleted; no other one stands in for it.
const active = () => state.ws.items.find((i) => i.id === state.ws.activeId) || NONE_OPEN;
const storedModels = new WeakMap();
/** Creations of assessments that are still being stored, by id. */
const creations = new Map();
/** Running changes of the portfolio (create, rename, delete), until their result is known. */
const operations = new Set();
function track(operation) {
  const result = Promise.resolve(operation).catch((error) => ({ ok: false, error }));
  operations.add(result);
  void result.then(() => operations.delete(result));
  return result;
}
/** Session entries (`kv`, key "<assessment>:<entry>") that hold content of the assessment. */
const CONTENT_ENTRIES = ['kivo-replay', 'kivo-before-import'];
/** They end with the document they were written for: it is replaced, emptied or deleted. */
const dropSessionContent = (id) => {
  for (const entry of CONTENT_ENTRIES) backend.kv.del(`${id}:${entry}`);
};
const SESSION_OVERLAY = '@session-overlay';
/** Root object for a path's first key: the session overlay when the key is overlaid, else the document. */
const rootFor = (key) => {
  const o = state.ui[SESSION_OVERLAY];
  return o && Object.hasOwn(o, key) ? o : active().doc;
};
state.lastSavedAt = active()?.updatedAt || new Date().toISOString();
// The open document and the names in the portfolio hold the input of the user (shown word for word).
registerVerbatimSource(() => [
  active()?.doc,
  state.ui[SESSION_OVERLAY],
  ...state.ws.items.flatMap((it) => [it.name, it.doc?.system, it.doc?.project]),
]);

/** The open assessment while it holds input that is not stored (yet, or because saving failed). */
const unsavedInput = () =>
  state.ws.activeId !== null && (store.hasPending || state.saveState === 'error') ? active() : null;
/**
 * Reload the workspace from the backend (after a repository portfolio operation). False when it cannot
 * be loaded: the state shown before stays. `without`: an assessment that is being deleted. `input`: the
 * assessment whose input is not stored. While it stays open its input stays as well and is saved again.
 */
function reloadFromBackend(type, { without = null, input = unsavedInput() } = {}) {
  let kept = null;
  try {
    // During a switch the repository may name the next assessment already: only the list is read again,
    // the one on screen stays with its document until the switch shows the next one.
    if (type === 'workspace' && backend.portfolio?.switching) {
      const { id, doc } = input || active();
      const items = backend.listProjects(id, doc);
      state.ws = { ...state.ws, items: items.filter((it) => it.id !== without) };
      emit({ type });
      return true;
    }
    const ws = loadWorkspace();
    if (input && type === 'workspace' && ws.activeId === input.id)
      kept = ws.items.find((it) => it.id === input.id);
    if (kept) kept.doc = input.doc;
    state.ws = without ? { ...ws, items: ws.items.filter((it) => it.id !== without) } : ws;
  } catch (e) {
    console.error('[ui-v2/store] reload failed', e);
    return false;
  }
  if (type === 'dataset') state.ui = {};
  state.lastSavedAt = active()?.updatedAt || state.lastSavedAt;
  emit({ type });
  // Only a failure that is on screen already is not reported once more.
  if (kept) saveNow({ repeated: state.saveState === 'error' });
  return true;
}
const loadOpened = () => reloadFromBackend('dataset');

/** Install the storage backend and load its workspace. Called once, before the shell mounts. */
export function installStoreBackend(next) {
  backend = next || MEMORY_BACKEND;
  state.ws = loadWorkspace();
  state.ui = {};
  invalidateVerbatimTexts();
  state.lastSavedAt = active()?.updatedAt || new Date().toISOString();
  return store;
}

export const store = {
  get doc() {
    return active().doc;
  },
  get dataset() {
    return active().dataset || 'eigen';
  },
  get saveState() {
    return state.saveState;
  },
  get lastSavedAt() {
    return state.lastSavedAt;
  },
  get storageOk() {
    return state.storageOk;
  },
  get activeId() {
    return state.ws.activeId;
  },
  ui(key, init) {
    if (!(key in state.ui)) state.ui[key] = typeof init === 'function' ? init() : init;
    return state.ui[key];
  },

  /**
   * Session overlay: top-level document keys whose values belong to this session only. While a
   * key is overlaid, get/set/update on it read and write the overlay, never the document: nothing is
   * saved, the stored value stays untouched. The overlay lives in the session state (state.ui) and
   * ends with it (reload, dataset switch, replaced or other document). null clears the key.
   */
  setSessionOverlay(key, value) {
    const o = (state.ui[SESSION_OVERLAY] ||= {});
    if (value === null || value === undefined) delete o[key];
    else o[key] = value;
    emit({ type: 'doc', path: key });
  },
  hasSessionOverlay(key) {
    return Object.hasOwn(state.ui[SESSION_OVERLAY] || {}, key);
  },
  /** The open document as this session shows it (overlaid keys replace the stored values): reports. */
  get sessionDoc() {
    const o = state.ui[SESSION_OVERLAY];
    return o && Object.keys(o).length ? { ...active().doc, ...o } : active().doc;
  },
  /** Read a dotted path from the document (or from the session overlay of its first key). */
  get(path, fallback) {
    let cur = rootFor(String(path).split('.')[0]);
    for (const p of String(path).split('.')) {
      if (cur == null) return fallback;
      cur = cur[p];
    }
    return cur === undefined ? fallback : cur;
  },
  /** Write a dotted path, autosave, notify listeners. */
  set(path, value, { silent = false } = {}) {
    const parts = String(path).split('.');
    const overlaid = store.hasSessionOverlay(parts[0]);
    let cur = rootFor(parts[0]);
    for (const p of parts.slice(0, -1)) {
      if (cur[p] == null || typeof cur[p] !== 'object') cur[p] = {};
      cur = cur[p];
    }
    cur[parts.at(-1)] = value;
    invalidateVerbatimTexts(overlaid ? state.ui[SESSION_OVERLAY] : active().doc);
    if (!overlaid) scheduleSave();
    if (!silent) emit({ type: 'doc', path });
  },
  /** Mutate via callback (for arrays/objects), then notify. */
  update(path, fn) {
    const v = clone(store.get(path));
    const next = fn(v);
    store.set(path, next === undefined ? v : next);
  },
  /** Replace the content of the open assessment with an empty assessment. */
  resetActiveToEmpty() {
    const it = active();
    it.doc = emptyDoc();
    it.dataset = 'leer';
    it.name = docName(it.doc);
    state.ui = {};
    dropSessionContent(it.id);
    saveNow();
    listNameFollows(it);
    emit({ type: 'dataset' });
  },
  /** Replace the whole open document (project file import, restore). */
  replaceDoc(doc, { name } = {}) {
    const it = active();
    it.doc = clone(doc);
    it.dataset = 'eigen';
    it.name = name || docName(it.doc);
    state.ui = {};
    dropSessionContent(it.id);
    saveNow();
    listNameFollows(it);
    emit({ type: 'dataset' });
  },
  markSaved() {
    saveNow();
  },

  // ── Portfolio: several assessments in the workspace ──
  assessments() {
    return state.ws.items.map(({ doc, ...meta }) => ({
      ...meta,
      // The name the document carries now, before the one stored at creation.
      name: assessmentListName(meta.name, doc) || docName(doc),
      active: meta.id === state.ws.activeId,
      doc,
    }));
  },
  /**
   * Last project file of an assessment ({ at, version }, null: none). It stays with the list entry and
   * is no change of the assessment.
   */
  setLastExport(id, lastExport) {
    const it = state.ws.items.find((i) => i.id === id);
    if (!it) return;
    it.lastExport = lastExport;
    void backend.portfolio?.setLastExport?.(id, lastExport);
  },
  /** Risk model an assessment of the list is rated with; undefined: the installed one applies. */
  riskModelOf(id) {
    const it = id === state.ws.activeId ? null : state.ws.items.find((i) => i.id === id);
    if (!it?.doc) return undefined;
    // The document of a project that is not open is replaced as a whole when it changes.
    if (!storedModels.has(it.doc))
      storedModels.set(it.doc, backend.portfolio?.riskModelOf?.(id) || undefined);
    return storedModels.get(it.doc);
  },
  /** Every assessment as { id, name } with the name the lists show, for unique names. */
  allAssessments() {
    const shown = store.assessments().map(({ id, name }) => ({ id, name }));
    const all = backend.portfolio?.allProjects?.();
    if (!Array.isArray(all)) return shown;
    const known = new Set(shown.map((a) => a.id));
    return [
      ...shown,
      ...all.filter((p) => !known.has(p.id)).map((p) => ({ id: p.id, name: p.name || '' })),
    ];
  },
  // Portfolio operations. With a repository portfolio (lib/release-backend.js) every
  // operation goes to the shared project store; the local list follows at once so the views stay
  // responsive, and is reloaded from the registry when the operation settled.
  openAssessment(id) {
    const pf = backend.portfolio;
    if (!state.ws.items.some((i) => i.id === id)) return false;
    // While a switch to another one is under way, the open one can be asked for again.
    if (id === state.ws.activeId && !pf?.switching) return false;
    if (pf) {
      void pf.open(id, loadOpened);
      return true;
    }
    saveNow();
    state.ws.activeId = id;
    state.ui = {};
    saveNow();
    emit({ type: 'dataset' });
    return true;
  },
  /** Open an assessment and resolve when the switch settled ({ ok }). */
  async openAssessmentNow(id) {
    if (!state.ws.items.some((i) => i.id === id))
      return { ok: false, reason: 'unknown-assessment' };
    const pf = backend.portfolio;
    if (id === state.ws.activeId && !pf?.switching) return { ok: true };
    if (!pf) return { ok: store.openAssessment(id) };
    const r = await pf.open(id, loadOpened);
    return r?.ok ? { ok: true } : r || { ok: false };
  },
  /** Reload the workspace after a portfolio operation of the shared modules (repository portfolio). */
  syncFromBackend(type = 'workspace') {
    if (backend.portfolio) reloadFromBackend(type);
  },
  /**
   * A document that is passed keeps the risk model and profile it brings (none: the standard model). The
   * profile preset of the portfolio is for new, empty assessments only: no document, or `empty` for one
   * that holds nothing but a catalog. `restored`: the document of a deleted assessment that comes back,
   * with its release and its assessment id. `created(id)` tells when the assessment is stored.
   */
  createAssessment({ name, doc = null, open = true, empty = !doc, restored = false } = {}) {
    const now = new Date().toISOString();
    const d = doc ? clone(doc) : emptyDoc();
    if (name) {
      d.project = { ...(d.project || {}), name };
      d.system = { ...(d.system || {}), name };
    }
    const pf = backend.portfolio;
    const it = {
      id: pf ? pf.newId() : uid(),
      name: name || docName(d),
      createdAt: now,
      updatedAt: now,
      dataset: doc ? 'eigen' : 'leer',
      doc: d,
    };
    if (pf) {
      if (!restored) delete d.project?.assessmentUid; // every project gets its own stable assessment id
      state.ws.items.push(it);
      emit({ type: 'workspace' });
      const spec = { id: it.id, name: it.name, doc: d, empty, restored };
      const created = pf.create(spec).then(async (r) => {
        if (!r?.ok) {
          state.ws.items = state.ws.items.filter((x) => x.id !== it.id);
          emit({ type: 'workspace' });
          return { ok: false, reason: r?.reason };
        }
        if (open) await store.openAssessmentNow(it.id);
        else reloadFromBackend('workspace');
        return { ok: true };
      });
      track(created);
      creations.set(it.id, created);
      void created.finally(() => creations.delete(it.id)).catch(() => {});
      return it.id;
    }
    state.ws.items.push(it);
    if (open) {
      state.ws.activeId = it.id;
      state.ui = {};
    }
    saveNow();
    emit({ type: open ? 'dataset' : 'workspace' });
    return it.id;
  },
  /** Result of a creation that is still running; afterwards whether there is such an assessment. */
  created(id) {
    return creations.get(id) || Promise.resolve({ ok: state.ws.items.some((i) => i.id === id) });
  },
  renameAssessment(id, name) {
    const it = state.ws.items.find((i) => i.id === id);
    if (!it?.doc || !name) return;
    it.name = name;
    it.doc.project = { ...(it.doc.project || {}), name };
    it.doc.system = { ...(it.doc.system || {}), name };
    it.updatedAt = new Date().toISOString();
    const pf = backend.portfolio;
    if (pf) {
      // The open project's document is saved before the registry rename: the reload that follows
      // reads the workspace back from storage and would otherwise bring back the old name.
      const saved = id === state.ws.activeId ? Promise.resolve(saveNow()) : Promise.resolve();
      track(
        saved
          .then(() => pf.rename(id, name))
          .then((r) => {
            reloadFromBackend('workspace');
            return r;
          }),
      );
      emit({ type: 'workspace' });
      return;
    }
    saveNow();
    emit({ type: 'workspace' });
  },
  /** Copy an assessment under the given name (default: "<name> (copy)"), set before it is created. */
  duplicateAssessment(id, name) {
    const it = state.ws.items.find((i) => i.id === id);
    if (!it?.doc) return null; // an assessment that cannot be read has no content to copy
    return store.createAssessment({
      name:
        name || t('v2.views.store.copyName', { name: assessmentListName(it.name, it.doc) }),
      doc: it.doc,
      open: false,
    });
  },
  /** `untouched`: an empty assessment nobody worked on is given up for another one. */
  deleteAssessment(id, { untouched = false } = {}) {
    const i = state.ws.items.findIndex((x) => x.id === id);
    if (i < 0) return false;
    dropSessionContent(id);
    const pf = backend.portfolio;
    if (pf) {
      const wasActive = id === state.ws.activeId;
      // Input that is not saved yet belongs to this one: a deletion that fails must not lose it.
      const input = wasActive ? unsavedInput() : undefined;
      if (wasActive && store.hasPending) saveNow();
      // One that cannot be read cannot take its place.
      const others = state.ws.items.filter((x) => x.id !== id && x.doc);
      const run = async () => {
        // The open project is never deleted under the shell: switch first (or create an empty one).
        if (wasActive) {
          const shown = () => reloadFromBackend('dataset', { without: id });
          let opened = null;
          for (const other of others) {
            opened = await pf.open(other.id, shown);
            if (opened?.ok) break;
          }
          if (!opened?.ok) {
            const nid = pf.newId();
            const r = await pf.create({
              id: nid,
              name: t('v2.views.common.newAssessment'),
              doc: emptyDoc(),
            });
            if (!r?.ok) return { ok: false };
            opened = await pf.open(nid, shown);
          }
          if (!opened?.ok) return opened;
        }
        return pf.remove(id, { untouched });
      };
      state.ws.items.splice(i, 1);
      emit({ type: 'workspace' });
      // Also after a failure: the assessment that is still stored returns to the list.
      track(
        run().then((r) => {
          // The switch has announced the other assessment already (a second time would drop its drafts).
          reloadFromBackend('workspace', { input });
          return r;
        }),
      );
      return true;
    }
    state.ws.items.splice(i, 1);
    if (!state.ws.items.length) state.ws = freshWorkspace();
    if (!state.ws.items.some((x) => x.id === state.ws.activeId))
      state.ws.activeId = state.ws.items[0].id;
    state.ui = {};
    saveNow();
    emit({ type: 'dataset' });
    return true;
  },
  /** True when assessments live in the shared repository portfolio. */
  get repositoryPortfolio() {
    return Boolean(backend.portfolio);
  },
  /** Wipe the stored workspace (data deletion) and start again with an empty assessment. */
  resetWorkspace() {
    backend.resetWorkspace();
    for (const it of state.ws.items) dropSessionContent(it.id);
    state.ws = freshWorkspace();
    state.ui = {};
    saveNow();
    emit({ type: 'dataset' });
  },
  storageBytes() {
    return backend.storageBytes();
  },
  /** UI state outside the assessment (resume route, layout, replay, draft metadata). */
  kv: {
    get: (k) => backend.kv.get(k),
    set: (k, v) => backend.kv.set(k, v),
    del: (k) => backend.kv.del(k),
  },
  /** Await every pending save (lifecycle flush, exports). */
  flush: () => flushNow(),
  /**
   * Whether everything done so far is stored: the changes of the portfolio that are still running and
   * the open assessment. For messages that claim a stored change (toast option `saved`).
   */
  async confirmed() {
    const results = await Promise.all([...operations]);
    const saved = await flushNow();
    return saved?.ok !== false && results.every((r) => r?.ok !== false);
  },
  /** Stop all writes for good (data deletion: the page reloads afterwards). */
  async quiesce() {
    await flushNow();
    quiesced = true;
    clearTimeout(saveTimer);
    saveTimer = null;
    return { ok: true };
  },
  /** Counter of confirmed saves (working revision for the backup reminder). */
  get revision() {
    return revision;
  },
  /** True while a change is not yet confirmed by the backend. */
  get hasPending() {
    return state.saveState === 'saving' || saveTimer != null || inflight > 0;
  },
  /** Names the open assessment with its confirmed state; null while it holds input that is not saved. */
  get editMark() {
    return store.hasPending || !state.storageOk ? null : `${state.ws.activeId}:${revision}`;
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  emit,
};

function emit(evt) {
  if (evt?.type !== 'save') invalidateVerbatimTexts(evt?.type === 'doc' ? active()?.doc : undefined);
  for (const fn of [...listeners]) {
    try {
      fn(evt);
    } catch (e) {
      console.error(e);
    }
  }
}

/** The list name of a replaced document follows once the document is stored. */
function listNameFollows(it) {
  const { id, name } = it;
  const pf = backend.portfolio;
  if (!pf?.nameFollows) return;
  void lastSave.then((r) => (r?.ok === false ? null : pf.nameFollows(id, name)));
}

let saveTimer = null;
let inflight = 0;
let lastSave = Promise.resolve({ ok: true });
let revision = 0;
function settle(result) {
  state.storageOk = result?.ok === true;
  if (state.storageOk && result?.unchanged !== true) revision += 1;
  state.saveState = state.storageOk
    ? inflight > 0 || saveTimer != null
      ? 'saving'
      : 'idle'
    : 'error';
  if (state.storageOk) state.lastSavedAt = new Date().toISOString();
  if (state.saveState === 'idle' && result?.unchanged === true) backend.confirmUnchanged?.();
  emit({ type: 'save' });
  return result;
}
// A save refused for lack of space or by a passing fault is repeated until it succeeds, always with the
// state of that moment. Other refusals (another window, a newer version) need a decision instead.
const RETRY_FIRST_MS = 3000;
const RETRY_LAST_MS = 30_000;
let retryTimer = null;
let retryDelay = RETRY_FIRST_MS;
function planRetry(result) {
  clearTimeout(retryTimer);
  retryTimer = null;
  if (result?.ok === true) {
    retryDelay = RETRY_FIRST_MS;
    return;
  }
  const { errorClass } = classifyPersistenceFailure(result);
  if (quiesced || !['quota', 'retry'].includes(errorClass)) return;
  retryTimer = setTimeout(() => {
    retryTimer = null;
    if (saveTimer == null && inflight === 0) saveNow({ repeated: true });
  }, retryDelay);
  retryDelay = Math.min(retryDelay * 2, RETRY_LAST_MS);
}
let quiesced = false;
function saveNow({ repeated = false } = {}) {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (quiesced) return lastSave;
  const it = active();
  if (it) {
    it.updatedAt = new Date().toISOString();
    it.name = it.name || docName(it.doc);
  }
  let result;
  try {
    result = backend.saveWorkspace(state.ws, { report: !repeated });
  } catch (error) {
    result = { ok: false, reason: 'save-threw', error };
  }
  if (result && typeof result.then === 'function') {
    inflight += 1;
    // A repeated attempt keeps the error on screen until it succeeds.
    if (!repeated) state.saveState = 'saving';
    lastSave = result
      .catch((error) => ({ ok: false, reason: 'save-rejected', error }))
      .then((r) => {
        inflight -= 1;
        planRetry(r);
        return settle(r);
      });
    return lastSave;
  }
  planRetry(result);
  lastSave = Promise.resolve(settle(result));
  return lastSave;
}
function scheduleSave() {
  if (quiesced) return;
  state.saveState = 'saving';
  backend.markUnsaved?.();
  emit({ type: 'save' });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow();
  }, 450);
}
async function flushNow() {
  if (saveTimer != null) saveNow();
  // The failure is on screen already; what the user does now gets a message of its own.
  else if (state.saveState === 'error' && inflight === 0) saveNow({ repeated: true });
  return lastSave;
}
