// The boundary before the single writer gives up its authority. What still has to be written must be
// written here, synchronously: afterwards the storage refuses every write of this page.
//
// The callbacks are called directly. A DOM event is not enough: while a page closes, Firefox does not
// always deliver an event that is dispatched inside another event handler.
// The registry lives on the global object, so it is shared even if this module is loaded twice.
const KEY = Symbol.for('riskfant.writer-release-boundary');

const callbacks = () => (globalThis[KEY] ||= new Set());

/** Registers a synchronous callback `(event) => void`; returns the function that removes it. */
export function onWriterRelease(callback) {
  callbacks().add(callback);
  return () => callbacks().delete(callback);
}

/** Calls every registered callback in the order of registration. One failure does not stop the others. */
export function runWriterRelease(detail) {
  for (const callback of [...callbacks()]) {
    try {
      callback({ detail });
    } catch {
      // The marker of unsaved input stays and is reported at the next start.
    }
  }
}
