/**
 * Small IndexedDB in memory for Node tests that run the real persistence modules: databases, version
 * change, serial atomic transactions, array keys, key ranges, cursors and the `scope` index. Values are
 * cloned like in the browser; an object with functions (a file handle stand-in) is kept by reference.
 */
const rank = (key) => (Array.isArray(key) ? 2 : typeof key === 'string' ? 1 : 0);
function compare(a, b) {
  if (rank(a) !== rank(b)) return rank(a) - rank(b);
  if (!Array.isArray(a)) return a < b ? -1 : a > b ? 1 : 0;
  for (let i = 0; i < Math.min(a.length, b.length); i += 1) {
    const order = compare(a[i], b[i]);
    if (order) return order;
  }
  return a.length - b.length;
}
function clone(value) {
  try {
    return structuredClone(value);
  } catch {
    return { ...value };
  }
}

class KeyRange {
  constructor(lower, upper, lowerOpen, upperOpen) {
    Object.assign(this, { lower, upper, lowerOpen, upperOpen });
  }
  includes(key) {
    const low = compare(key, this.lower);
    const high = compare(key, this.upper);
    return (this.lowerOpen ? low > 0 : low >= 0) && (this.upperOpen ? high < 0 : high <= 0);
  }
  static bound(lower, upper, lowerOpen = false, upperOpen = false) {
    return new KeyRange(lower, upper, lowerOpen, upperOpen);
  }
}
const matches = (query, key) =>
  query === undefined || (query instanceof KeyRange ? query.includes(key) : compare(query, key) === 0);

function createDatabase() {
  const stores = new Map(); // name -> Map(JSON key -> { key, value })
  let turn = Promise.resolve();
  const sorted = (store) => [...store.values()].sort((a, b) => compare(a.key, b.key));

  function transaction(names, mode) {
    const list = [names].flat();
    for (const name of list)
      if (!stores.has(name)) throw new DOMException(`No store ${name}`, 'NotFoundError');
    const tx = { error: null, oncomplete: null, onabort: null, onerror: null };
    const queue = [];
    let state = 'active';
    let backup = null;
    const request = (run) => {
      if (state !== 'active') throw new DOMException('finished', 'TransactionInactiveError');
      const req = { result: undefined, error: null, onsuccess: null, onerror: null };
      queue.push({ req, run });
      return req;
    };
    const write = (run) => {
      if (mode !== 'readwrite') throw new DOMException('read only', 'ReadOnlyError');
      return request(run);
    };
    tx.abort = () => {
      if (state === 'done') throw new DOMException('finished', 'InvalidStateError');
      state = 'aborted';
    };
    tx.objectStore = (name) => {
      const store = () => stores.get(name);
      const rows = (query) => sorted(store()).filter((row) => matches(query, row.key));
      const cursor = (query, withValue) => {
        const req = { result: undefined, onsuccess: null, onerror: null };
        const step = (after) => {
          queue.push({
            req,
            run: () => {
              const row = rows(query).find((r) => after === undefined || compare(r.key, after) > 0);
              if (!row) return null;
              return {
                key: row.key,
                primaryKey: row.key,
                ...(withValue ? { value: clone(row.value) } : {}),
                continue: () => step(row.key),
              };
            },
          });
        };
        step();
        return req;
      };
      return {
        get: (key) => request(() => clone(store().get(JSON.stringify(key))?.value)),
        getAll: (query) => request(() => rows(query).map((row) => clone(row.value))),
        getAllKeys: (query) => request(() => rows(query).map((row) => row.key)),
        count: (query) => request(() => rows(query).length),
        put: (value, key) => {
          const row = { key, value: clone(value) };
          return write(() => void store().set(JSON.stringify(key), row));
        },
        add: (value, key) => {
          const row = { key, value: clone(value) };
          return write(() => {
            if (store().has(JSON.stringify(key))) throw new DOMException('exists', 'ConstraintError');
            store().set(JSON.stringify(key), row);
          });
        },
        delete: (query) =>
          write(() => rows(query).forEach((row) => store().delete(JSON.stringify(row.key)))),
        clear: () => write(() => store().clear()),
        openCursor: (query) => cursor(query, true),
        openKeyCursor: (query) => cursor(query, false),
        index: (field) => ({
          count: (value) => request(() => rows().filter((row) => row.value?.[field] === value).length),
        }),
      };
    };
    const run = async () => {
      await null;
      if (mode === 'readwrite') backup = new Map(list.map((name) => [name, new Map(stores.get(name))]));
      while (queue.length && state === 'active') {
        const { req, run: job } = queue.shift();
        try {
          req.result = job();
          req.onsuccess?.({ target: req });
        } catch (error) {
          tx.error = req.error = error;
          req.onerror?.({ target: req });
          tx.onerror?.({ target: req });
          state = 'aborted';
        }
        await null;
      }
      const aborted = state === 'aborted';
      state = 'done';
      if (aborted && backup) for (const [name, rows] of backup) stores.set(name, rows);
      if (aborted) tx.onabort?.();
      else tx.oncomplete?.();
    };
    turn = turn.then(run);
    return tx;
  }
  return {
    version: 0,
    stores,
    handle: () => ({
      objectStoreNames: { contains: (name) => stores.has(name) },
      createObjectStore(name) {
        stores.set(name, new Map());
        return { createIndex() {} };
      },
      close() {},
      transaction,
    }),
  };
}

/** `{ indexedDB, IDBKeyRange, databases }`; install the first two as globals or pass them as options. */
export function createIndexedDbDouble() {
  const databases = new Map();
  return {
    databases,
    IDBKeyRange: KeyRange,
    indexedDB: {
      databases: async () => [...databases].map(([name, db]) => ({ name, version: db.version })),
      open(name, version) {
        const req = { result: undefined, error: null };
        queueMicrotask(() => {
          const db = databases.get(name) || createDatabase();
          req.result = db.handle();
          let aborted = false;
          if (db.version < version) {
            req.transaction = { abort: () => (aborted = true) };
            req.onupgradeneeded?.({ oldVersion: db.version, newVersion: version });
            if (aborted) {
              req.error = new DOMException('aborted', 'AbortError');
              req.onerror?.({ preventDefault() {} });
              return;
            }
            db.version = version;
            databases.set(name, db);
          }
          req.onsuccess?.();
        });
        return req;
      },
    },
  };
}
