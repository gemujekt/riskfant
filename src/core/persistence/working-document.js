/**
 * @file core/persistence/working-document.js
 * @module core/persistence/working-document
 *
 * In-memory working document (AD) of the assessment store.
 * The AD is the only synchronous read source for working-window cells.
 *
 * The AD holds the raw cells of the loaded document. It is replaced by
 * `hydrate` and only advanced by `applyCommitted` after a confirmed commit.
 * Before `hydrate` every plain read throws `WorkingDocumentNotHydratedError`:
 * an unloaded document must never look like an empty one, or a
 * read-modify-write caller would write a nearly empty blob back over the
 * stored document. The same holds per cell: the document remembers which
 * keys were loaded (present or known missing) and refuses reads of any other
 * key, so a cell outside the hydrated set never reads as missing.
 *
 * Cells are raw strings. Unknown keys and fields pass through unchanged.
 */

export const WORKING_DOCUMENT_MODES = Object.freeze({
  CACHE: 'cache',
});

export const WORKING_DOCUMENT_NOT_HYDRATED = 'working-document-not-hydrated';
export const WORKING_DOCUMENT_KEY_NOT_LOADED = 'working-document-key-not-loaded';

export class WorkingDocumentNotHydratedError extends Error {
  constructor(key = '', reason = WORKING_DOCUMENT_NOT_HYDRATED) {
    super(
      reason === WORKING_DOCUMENT_KEY_NOT_LOADED
        ? `Working document did not load ${key || 'this cell'}; refusing to read it as missing.`
        : `Working document is not hydrated; refusing to read ${key || 'a cell'}.`,
    );
    this.name = 'WorkingDocumentNotHydratedError';
    this.reason = reason;
  }
}

function toCellEntries(cells) {
  if (!cells) return [];
  if (cells instanceof Map) return [...cells.entries()];
  if (Array.isArray(cells)) {
    return cells.map((cell) => (Array.isArray(cell) ? cell : [cell?.key, cell?.value]));
  }
  if (typeof cells === 'object') return Object.entries(cells);
  return [];
}

function normalizeEntries(cells) {
  const out = [];
  for (const [key, value] of toCellEntries(cells)) {
    if (typeof key !== 'string' || !key) {
      throw new TypeError('Working document cells require string keys.');
    }
    out.push([key, value == null ? null : String(value)]);
  }
  return out;
}

/**
 * Parse one raw cell. Missing or malformed cells return `fallback`; with
 * `objectOnly` a non-object value (array, primitive) also returns `fallback`.
 */
export function parseWorkingCell(raw, { fallback = null, objectOnly = false } = {}) {
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (objectOnly && !(parsed && typeof parsed === 'object' && !Array.isArray(parsed))) {
      return fallback;
    }
    return parsed;
  } catch {
    return fallback;
  }
}

function createCachedDocument() {
  let cells = new Map();
  // Keys whose state is known: present in `cells` or loaded as missing.
  let loadedKeys = new Set();
  // A complete hydration holds the whole stored document: every key absent
  // from `cells` is known to be missing.
  let complete = false;
  let hydrated = false;

  function refusal(key) {
    if (!hydrated) return WORKING_DOCUMENT_NOT_HYDRATED;
    return complete || loadedKeys.has(key) ? '' : WORKING_DOCUMENT_KEY_NOT_LOADED;
  }

  function read(key) {
    const reason = refusal(key);
    if (reason) throw new WorkingDocumentNotHydratedError(key, reason);
    return cells.has(key) ? cells.get(key) : null;
  }

  return Object.freeze({
    mode: WORKING_DOCUMENT_MODES.CACHE,
    read,
    capture(key) {
      const reason = refusal(key);
      return reason ? { ok: false, reason } : { ok: true, raw: read(key) };
    },
    has: (key) => read(key) != null,
    readJson: (key, options) => parseWorkingCell(read(key), options),
    isHydrated: () => hydrated,
    isLoaded: (key) => hydrated && (complete || loadedKeys.has(key)),
    isComplete: () => hydrated && complete,
    /**
     * Replace the document. `keys` names the requested cells, so a requested
     * cell the adapter did not return is known to be missing. `complete`
     * (only when the adapter delivered its whole document) marks every other
     * key as known missing as well.
     */
    hydrate(nextCells, { keys = [], complete: whole = false } = {}) {
      const next = new Map();
      const loaded = new Set();
      for (const key of keys) {
        if (typeof key === 'string' && key) loaded.add(key);
      }
      for (const [key, value] of normalizeEntries(nextCells)) {
        loaded.add(key);
        if (value != null) next.set(key, value);
      }
      cells = next;
      loadedKeys = loaded;
      complete = whole === true;
      hydrated = true;
      return { ok: true, size: cells.size, loaded: loadedKeys.size, complete };
    },
    /** Advance the cache with cells of a confirmed commit (`null` removes). */
    applyCommitted(committed) {
      const entries = normalizeEntries(committed);
      for (const [key, value] of entries) {
        loadedKeys.add(key);
        if (value == null) cells.delete(key);
        else cells.set(key, value);
      }
      return { ok: true, applied: entries.length };
    },
    snapshot: () => new Map(cells),
  });
}

/** Create an empty, unhydrated working document. */
export function createWorkingDocument() {
  return createCachedDocument();
}
