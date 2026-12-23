// Error log of the interface: one bounded buffer for the header button „Fehler“ (it appears after
// the first logged error), the storage status and the log dialog (flows.js), fed by uncaught errors,
// rejected promises and views that fail to render.

const MAX_ENTRIES = 100;
// Browser notices that are no application errors (Chrome reports them as error events).
const BENIGN = [/^ResizeObserver loop/i, /^Script error\.?$/i];

/** Logged entries: {level: 'error'|'warn'|'info', message, detail?, stack?, source?, count, at}. */
export const errLog = [];
const listeners = new Set();
const notify = () => {
  for (const fn of [...listeners]) {
    try {
      fn(errLog);
    } catch {
      /* a failing listener never breaks logging */
    }
  }
};

/** Add an entry; an identical message of the same level is counted instead of repeated. */
function logEntry(e) {
  const same = errLog.find((x) => x.level === e.level && x.message === e.message);
  if (same) {
    same.count += 1;
    same.at = new Date().toISOString();
  } else {
    errLog.push({ ...e, count: 1, at: new Date().toISOString() });
    while (errLog.length > MAX_ENTRIES) errLog.shift();
  }
  notify();
}

/** Empty the log (button „Protokoll leeren“). */
export function clearErrorLog() {
  errLog.length = 0;
  notify();
}

/** Subscribe to changes of the log; returns the unsubscribe function. */
export function onErrorLogChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Log an error object or message caught by the interface itself. */
export function logError(error, { level = 'error' } = {}) {
  const message = String(error?.message || error || '').trim();
  if (!message || BENIGN.some((re) => re.test(message))) return;
  logEntry({ level, message, stack: error?.stack || null });
}

let installed = false;
/** Capture uncaught errors and unhandled rejections of the page (once). */
export function installErrorCapture(target = window) {
  if (installed) return;
  installed = true;
  target.addEventListener('error', (ev) => {
    // Resource load errors (img, script) carry no message; they are not application errors.
    if (!ev || (!ev.message && !ev.error)) return;
    logError(ev.error || ev.message);
  });
  target.addEventListener('unhandledrejection', (ev) => logError(ev?.reason));
}
