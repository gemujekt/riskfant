/**
 * @file core/persistence/portfolio-working-store.js
 * @module core/persistence/portfolio-working-store
 *
 * Working document of the portfolio on the repository. The assessment
 * store keeps ONE adapter for its lifetime (sealed after use); a portfolio needs the working document of the active project, which
 * changes. This module owns that adapter: the document adapter
 * (createIndexedDbAssessmentAdapter) of the selected project behind a stable
 * identity. The portfolio layer never reaches the adapter; it uses the facade
 * returned by openPortfolioWorkingStore:
 * - `store`: the assessment store (AD in cache mode, commits FIFO),
 * - `switchDocument(id, keys)`: head switch. Waits until no commit is
 *   pending, selects the document and hydrates the AD with all of its cells
 *   (plus `keys` as known-missing). Nothing stored changes; a failed load
 *   leaves the caller to switch back (rollback = the head stays),
 * - `selectedDocument()`, `confirmedCells()`: the selected document and its
 *   confirmed cells (only advanced by confirmed commits),
 * - `onCommitted(listener)`: confirmed commits of the working document.
 * Without a selection (overview) the AD is empty and commits are refused.
 *
 * Document binding: a commit names the document it was composed
 * for (`documentId`). The store stamps the binding when the caller ISSUES the
 * commit (`commitBinding`), not when the queue runs it; an explicit
 * `documentId` of the caller wins. The adapter refuses a commit whose
 * binding is not the selected, hydrated document (`working-document-switched`,
 * `working-document-not-ready`) and a commit without binding
 * (`working-document-unbound`). Between `select` and the confirmed hydrate
 * the binding is "not ready", so a commit queued in that window can never
 * land in the newly selected document.
 */

import { createIndexedDbAssessmentAdapter } from './indexeddb-assessment-adapter.js';
import { openAssessmentStore } from './assessment-store.js';

export const WORKING_NO_DOCUMENT = 'portfolio-no-active-project';
export const WORKING_DOCUMENT_BUSY = 'working-document-busy';
export const WORKING_DOCUMENT_SWITCHED = 'working-document-switched';
export const WORKING_DOCUMENT_NOT_READY = 'working-document-not-ready';
export const WORKING_DOCUMENT_UNBOUND = 'working-document-unbound';
// Binding of a commit issued while no document is ready (never a valid id).
const NOT_READY_BINDING = '\u0000not-ready';

function documentId(id) {
  return (
    typeof id === 'string' &&
    id.length > 0 &&
    id.length <= 200 &&
    !/^__[a-z0-9-]*__$/u.test(id) &&
    !/[\u0000-\u001f]/u.test(id)
  );
}

/**
 * Adapter with a selectable document (exported for the contract tests; the
 * application opens it through openPortfolioWorkingStore).
 */
export function createPortfolioWorkingAdapter({
  repository,
  createDocumentAdapter = ({ repository: documentRepository, documentId: id }) =>
    createIndexedDbAssessmentAdapter({ repository: documentRepository, documentId: id }),
  onCommitted = () => {},
} = {}) {
  if (!repository || typeof repository.load !== 'function')
    throw new TypeError('The portfolio working adapter needs the assessment repository.');
  let selected = null;
  let inner = null;
  let confirmed = {};
  let lastLoaded = null;
  // The selection whose hydration the store confirmed (markReady); undefined
  // while none is confirmed (null is the confirmed overview).
  let ready;
  // Owner check of every commit before anything is written (installed by the
  // portfolio layer: mirror bound and writer state). A result
  // with `ok: false` refuses the commit, verified (nothing written).
  let commitGuard = null;
  // The document adapter loads through this view; the snapshot of the last
  // head load of the selected document tells which cells it has.
  const view = Object.freeze({
    ...repository,
    async load(id, options) {
      const result = await repository.load(id, options);
      if (id === selected && !options?.revision) {
        if (result?.ok) lastLoaded = { ...result.snapshot };
        else if (result?.reason === 'missing') lastLoaded = {};
      }
      return result;
    },
  });

  function select(id) {
    if (id != null && !documentId(id))
      throw new TypeError('The portfolio working adapter needs a project document id.');
    selected = id || null;
    inner = selected ? createDocumentAdapter({ repository: view, documentId: selected }) : null;
    confirmed = {};
    lastLoaded = null;
    ready = undefined;
  }

  /** The store confirmed the hydration of `id` (still the selection). */
  function markReady(id) {
    ready = (id ?? null) === selected ? selected : undefined;
  }

  /** Binding stamped when a commit is issued: the ready document or "not ready". */
  function commitBinding() {
    if (selected === null) return null;
    return ready === selected ? selected : NOT_READY_BINDING;
  }

  async function load(keys = []) {
    const requested = keys.filter((key) => typeof key === 'string' && key);
    if (!inner) {
      confirmed = {};
      return {
        ok: true,
        cells: new Map(requested.map((key) => [key, null])),
        revision: 0,
        complete: true,
      };
    }
    lastLoaded = null;
    const result = await inner.load(requested);
    if (!result?.ok) return result;
    confirmed = { ...(lastLoaded || {}) };
    const cells = new Map(requested.map((key) => [key, null]));
    for (const [key, value] of Object.entries(confirmed)) cells.set(key, value);
    // The whole document was delivered (store option `complete`).
    return { ok: true, cells, revision: result.revision, complete: true };
  }

  async function commit(cells, options = {}) {
    const refuse = (reason) => ({
      ok: false,
      reason,
      operationId: options.operationId || '',
      dataPreserved: true,
      documentId: selected,
      expectedDocumentId: options.documentId ?? null,
    });
    if (!inner) return refuse(WORKING_NO_DOCUMENT);
    // Mandatory binding: the document the cells were composed for.
    if (!Object.hasOwn(options, 'documentId')) return refuse(WORKING_DOCUMENT_UNBOUND);
    if (options.documentId === NOT_READY_BINDING) return refuse(WORKING_DOCUMENT_NOT_READY);
    if (options.documentId !== selected) return refuse(WORKING_DOCUMENT_SWITCHED);
    if (ready !== selected) return refuse(WORKING_DOCUMENT_NOT_READY);
    if (typeof commitGuard === 'function') {
      let gate;
      try {
        gate = commitGuard({ id: selected, cells, confirmed: { ...confirmed } });
      } catch {
        gate = { ok: false, reason: 'working-document-guard-failed' };
      }
      if (gate?.ok === false)
        return {
          ...refuse(gate.reason || 'working-document-guard-refused'),
          ...(Number.isFinite(gate.limitBytes) ? { limitBytes: gate.limitBytes } : {}),
        };
    }
    const id = selected;
    const result = await inner.commit(cells, {
      operationId: options.operationId,
      lifecycle: options.lifecycle === true,
      checkpoint: options.checkpoint === true,
    });
    if (result?.ok && id === selected) {
      for (const cell of cells) {
        if (cell.value === null) delete confirmed[cell.key];
        else confirmed[cell.key] = cell.value;
      }
      try {
        onCommitted({
          id,
          revision: result.revision,
          ...(typeof result.digest === 'string' ? { digest: result.digest } : {}),
          cells: { ...confirmed },
        });
      } catch (error) {
        console.warn('[persistence/portfolio] commit listener failed:', error);
      }
    }
    return result;
  }

  return Object.freeze({
    kind: 'indexeddb',
    durability: 'asynchronous',
    get documentId() {
      return selected;
    },
    selected: () => selected,
    select,
    markReady,
    commitBinding,
    setCommitGuard(guard) {
      commitGuard = typeof guard === 'function' ? guard : null;
    },
    isReady: () => ready !== undefined && ready === selected,
    read: (key) => (inner ? inner.read(key) : null),
    capture: (key) => (inner ? inner.capture(key) : { ok: true, raw: null }),
    load,
    commit,
    /** Confirmed cells of the selected document (copy). */
    snapshot: () => ({ ...confirmed }),
    describe() {
      return Object.freeze({
        ...(inner ? inner.describe() : { loaded: true, revision: 0 }),
        documentId: selected,
      });
    },
  });
}

/**
 * Install the portfolio working document as the process-wide assessment
 * store (before its first use) and return the facade for the portfolio layer.
 */
export function openPortfolioWorkingStore({ repository, createDocumentAdapter } = {}) {
  const listeners = new Set();
  const adapter = createPortfolioWorkingAdapter({
    repository,
    ...(createDocumentAdapter ? { createDocumentAdapter } : {}),
    onCommitted(event) {
      for (const listener of [...listeners]) listener(event);
    },
  });
  const store = openAssessmentStore({ adapter });

  // Between `select` and a successful hydrate the AD holds no cells of the
  // new document: readers must not take that window for an empty project,
  // and commits issued in it are refused (binding "not ready").
  async function switchDocument(id, keys = []) {
    await store.whenIdle();
    // No commit may still target the previous document (checked right before
    // the selection, without an await in between).
    if (store.lifecycleProbe().pending) return { ok: false, reason: WORKING_DOCUMENT_BUSY };
    adapter.select(id ?? null);
    const target = adapter.selected();
    const hydrated = await store.hydrate(keys, { complete: true });
    if (hydrated?.ok && adapter.selected() === target) adapter.markReady(target);
    return hydrated;
  }

  return Object.freeze({
    store,
    switchDocument,
    selectedDocument: () => adapter.selected(),
    /** True once the selected document's cells are hydrated and confirmed. */
    documentReady: () => adapter.isReady(),
    /**
     * Commit to the working document, bound to `documentId` (the document the
     * cells were composed for). Without it the store binds the document that
     * is ready when the commit is issued.
     */
    commit: (cells, options = {}) => store.commit(cells, options),
    confirmedCells: () => adapter.snapshot(),
    /** Owner check of every commit (portfolio: mirror bound, writer state). */
    setCommitGuard: (guard) => adapter.setCommitGuard(guard),
    onCommitted(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  });
}
