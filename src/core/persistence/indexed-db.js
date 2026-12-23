/** IndexedDB lifecycle owner. Requests are not commits; never resolve a write
 * before transaction.oncomplete. No automatic write retry or fallback store.
 */
export class PersistenceError extends Error {
  constructor(reason, cause = null) {
    super(reason, cause ? { cause } : undefined);
    this.name = 'PersistenceError';
    this.reason = reason;
  }
}

export function classifyPersistenceError(error) {
  if (error?.reason) return error.reason;
  switch (error?.name) {
    case 'QuotaExceededError':
      return 'quota';
    case 'SecurityError':
      return 'unavailable';
    case 'VersionError':
      return 'schema-newer';
    case 'AbortError':
      return 'aborted';
    case 'DataCloneError':
      return 'invalid-data';
    default:
      return 'storage-failed';
  }
}

export function createIndexedDbConnection({
  name,
  version,
  upgrade,
  factory = () => globalThis.indexedDB,
  timeoutMs = 10_000,
  onState = () => {},
  allowUpgrade = true,
}) {
  if (!name || !Number.isInteger(version) || version < 1 || typeof upgrade !== 'function') {
    throw new TypeError('A database name, positive version and upgrade callback are required.');
  }
  let database = null;
  let pending = null;
  let generation = 0;
  const notify = (state) => {
    try {
      onState(state);
    } catch {
      /* diagnostics cannot affect commits */
    }
  };

  function close() {
    generation += 1;
    database?.close();
    database = null;
    pending = null;
  }

  function open() {
    if (database) return Promise.resolve(database);
    if (pending) return pending;
    const epoch = generation;
    const opening = new Promise((resolve, reject) => {
      let settled = false;
      let timer;
      let upgradeError;
      const fail = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        notify({ state: 'unavailable', reason: classifyPersistenceError(error) });
        reject(error);
      };
      let request, idb;
      const issueOpen = () => {
        if (settled || epoch !== generation) {
          fail(new PersistenceError('connection-closed'));
          return;
        }
        try {
          request = idb.open(name, version);
        } catch (error) {
          fail(error);
          return;
        }
        request.onblocked = () => fail(new PersistenceError('upgrade-blocked'));
        request.onerror = () =>
          fail(upgradeError || request.error || new PersistenceError('open-failed'));
        request.onupgradeneeded = (event) => {
          if (settled || epoch !== generation) {
            request.transaction.abort();
            fail(new PersistenceError('connection-closed'));
            return;
          }
          try {
            // Authority checks must not recreate an evicted database or upgrade
            // an older one just by asking whether a migration already committed.
            if (!allowUpgrade)
              throw new PersistenceError(
                event.oldVersion === 0 ? 'database-missing' : 'schema-older',
              );
            upgrade(request.result, event.oldVersion, event.newVersion, request.transaction);
          } catch (error) {
            // Reject only after the open request reaches its terminal error.
            // Keep the original reason while the versionchange transaction
            // finishes rolling back. Request success alone is not completion.
            upgradeError = error;
            try {
              request.transaction.abort();
            } catch {
              fail(error);
            }
          }
        };
        request.onsuccess = () => {
          const opened = request.result;
          if (settled || epoch !== generation) {
            opened.close();
            fail(new PersistenceError('connection-closed'));
            return;
          }
          settled = true;
          clearTimeout(timer);
          database = opened;
          opened.onversionchange = () => {
            opened.close();
            if (database === opened) close();
            notify({ state: 'versionchange', reason: 'reload-required' });
          };
          opened.onclose = () => {
            if (database === opened) close();
            notify({ state: 'closed', reason: 'connection-closed' });
          };
          notify({ state: 'ready' });
          resolve(opened);
        };
      };
      timer = setTimeout(() => fail(new PersistenceError('open-timeout')), timeoutMs);
      try {
        idb = factory();
        if (!idb) throw new PersistenceError('unsupported');
        if (allowUpgrade) issueOpen();
        else {
          // An aborted open of a missing file:// DB leaves a version-0 entry
          // in WebKit. Do not issue that request merely to test for absence.
          // Enumeration is read-only; errors/unsupported APIs are not absence.
          if (typeof idb.databases !== 'function')
            throw new PersistenceError('database-enumeration-unsupported');
          void Promise.resolve(idb.databases())
            .then((databases) => {
              if (!Array.isArray(databases))
                throw new PersistenceError('database-enumeration-failed');
              if (!databases.some((entry) => entry.name === name))
                throw new PersistenceError('database-missing');
              // Deletion can still race enumeration. The upgrade guard above
              // remains mandatory and never publishes an empty repository.
              issueOpen();
            })
            .catch(fail);
        }
      } catch (error) {
        fail(error);
      }
    });
    pending = opening;
    // Both rejected and resolved opening attempts leave the pending slot free.
    // Compare identity: an old, late completion must not clear a newer attempt.
    void opening.then(
      () => {
        if (pending === opening) pending = null;
      },
      () => {
        if (pending === opening) pending = null;
      },
    );
    return opening;
  }

  // No IDBTransaction.commit(): in Gecko a request failing after commit()
  // (e.g. a ConstraintError of add) does not abort the transaction when
  // further requests follow, so the remaining writes would commit partially.
  // Auto-commit keeps every engine atomic (measured in Firefox as well).
  async function transaction(stores, mode, enqueue, { durability = 'strict' } = {}) {
    const db = await open();
    return new Promise((resolve, reject) => {
      let tx;
      try {
        tx =
          mode === 'readonly'
            ? db.transaction(stores, mode)
            : db.transaction(stores, mode, { durability });
      } catch (error) {
        reject(error);
        return;
      }
      let result;
      let cause;
      let settled = false;
      const timer = setTimeout(() => {
        cause = new PersistenceError('transaction-timeout');
        try {
          tx.abort();
        } catch {
          /* completion may already be queued */
        }
        finish(false, cause);
      }, timeoutMs);
      function finish(ok, error) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (ok) resolve(result);
        else reject(error || new PersistenceError('aborted'));
      }
      tx.oncomplete = () => finish(true);
      tx.onerror = (event) => {
        cause ||= tx.error || event.target?.error;
      };
      tx.onabort = () => finish(false, cause || tx.error);
      try {
        const queued = enqueue(tx, (value) => {
          result = value;
        });
        if (queued && typeof queued.then === 'function') {
          // Network/files/hash work must finish before opening a transaction.
          void Promise.resolve(queued).catch(() => {});
          throw new PersistenceError('async-transaction-callback');
        }
      } catch (error) {
        cause = error;
        try {
          tx.abort();
        } catch {
          finish(false, cause);
        }
      }
    });
  }

  return { open, close, transaction };
}
