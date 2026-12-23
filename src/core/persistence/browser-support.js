/** Browser support of the IndexedDB storage.
 *
 * Officially supported is the Chromium family (Google Chrome, Microsoft
 * Edge). Firefox and Safari run best effort: the application starts, and a
 * permanent hint recommends a backup file.
 *
 * Mandatory is a usable IndexedDB only: `indexedDB` itself and the read-only
 * enumeration `indexedDB.databases()`, without which the repository refuses to
 * open (indexed-db.js; an aborted open of a missing database would leave a
 * version-0 entry in WebKit). A browser where IndexedDB is missing, lacks the
 * enumeration or rejects it gets the "browser not supported" screen.
 *
 * Not mandatory: `crypto.subtle` and
 * `crypto.randomUUID()`. Both exist only in a secure context, and the
 * application served over plain http in an intranet must keep running. SHA-256
 * falls back to the bit-identical portable implementation of
 * export/integrity.js, UUIDs to crypto.getRandomValues()
 * (utils/random-uuid.js). Their presence is reported for diagnosis only.
 * `secureContext === false` is a signal of its own: the
 * storage cannot be made persistent (navigator.storage is [SecureContext]),
 * so the runtime shows a hint in every engine, marks the persistence in the
 * storage status and uses the strict backup reminder.
 *
 * Loaded by a dynamic import in src/bootstrap.js. The check opens no
 * database and writes no storage; the probe calls databases() only (read
 * only). The screen lives in browser-unsupported-screen.js and is loaded only
 * when needed.
 */

export const MANDATORY_BROWSER_FUNCTIONS = Object.freeze(['indexedDB', 'indexedDB.databases()']);

/** Reported, not required (fallbacks exist outside a secure context). */
export const OPTIONAL_BROWSER_FUNCTIONS = Object.freeze([
  'crypto.subtle',
  'crypto.randomUUID()',
  'crypto.getRandomValues()',
]);

/** How long the read-only databases() probe may take before the boot goes
 * on (a slow answer is not a refusal; the repository keeps its own timeouts). */
export const INDEXEDDB_PROBE_TIMEOUT_MS = 5_000;

function present(read) {
  try {
    return read() === true;
  } catch {
    return false;
  }
}

/** Rendering engine family from client hints or the user agent string. */
export function detectBrowserEngine(nav = globalThis.navigator) {
  try {
    const agent = String(nav?.userAgent || '');
    // Every browser on iOS/iPadOS runs on WebKit, whatever its brand (Chrome
    // CriOS, Edge EdgiOS, Firefox FxiOS): same engine and limits as Safari.
    if (/(?:CriOS|EdgiOS|FxiOS)\//u.test(agent)) return 'webkit';
    const brands = nav?.userAgentData?.brands;
    if (Array.isArray(brands) && brands.some((entry) => /Chromium/iu.test(entry?.brand || '')))
      return 'chromium';
    if (/Firefox\//u.test(agent)) return 'firefox';
    if (/(?:Chrome|Chromium|Edg|EdgA)\//u.test(agent)) return 'chromium';
    if (/AppleWebKit\//u.test(agent)) return 'webkit';
  } catch {
    // An unreadable navigator is an unknown engine, never an assumed one.
  }
  return 'unknown';
}

/**
 * Feature presence and official support of the current browser.
 * @returns {{ ok: boolean, missing: string[], optionalMissing: string[],
 *   secureContext: boolean|null, engine: string, officiallySupported: boolean }}
 */
export function checkBrowserSupport(env = globalThis) {
  const idb = present(() => Boolean(env.indexedDB));
  const checks = {
    indexedDB: idb,
    'indexedDB.databases()': idb && present(() => typeof env.indexedDB.databases === 'function'),
  };
  const optional = {
    'crypto.subtle': present(() => typeof env.crypto?.subtle?.digest === 'function'),
    'crypto.randomUUID()': present(() => typeof env.crypto?.randomUUID === 'function'),
    'crypto.getRandomValues()': present(() => typeof env.crypto?.getRandomValues === 'function'),
  };
  const missing = MANDATORY_BROWSER_FUNCTIONS.filter((name) => !checks[name]);
  const engine = detectBrowserEngine(env.navigator);
  let secureContext = null;
  try {
    if (typeof env.isSecureContext === 'boolean') secureContext = env.isSecureContext;
  } catch {
    secureContext = null;
  }
  return {
    ok: missing.length === 0,
    missing,
    optionalMissing: OPTIONAL_BROWSER_FUNCTIONS.filter((name) => !optional[name]),
    secureContext,
    engine,
    officiallySupported: missing.length === 0 && engine === 'chromium',
  };
}

/** Reasons for the permanent browser hint of the runtime: a missing secure
 * context (plain http: navigator.storage and persist() are missing, the
 * origin stays best effort and the connection has no transport protection;
 * in every engine, Chromium included) and an engine outside the Chromium
 * family. Empty: no hint. */
export function browserHintReasons(support) {
  const reasons = [];
  if (support?.secureContext === false) reasons.push('insecure-context');
  if (support?.officiallySupported !== true) reasons.push('engine');
  return reasons;
}

/**
 * Read-only usability probe: IndexedDB that rejects the enumeration (for
 * example a SecurityError of a blocked storage) is unusable. A slow answer
 * is not a refusal; the boot goes on and the repository keeps its timeouts.
 * @returns {Promise<{ ok: boolean, reason?: string }>}
 */
export async function probeIndexedDbUsable(
  env = globalThis,
  { timeoutMs = INDEXEDDB_PROBE_TIMEOUT_MS } = {},
) {
  let timer = null;
  try {
    const enumeration = Promise.resolve(env.indexedDB.databases()).then((databases) =>
      Array.isArray(databases)
        ? { ok: true }
        : { ok: false, reason: 'indexedDB.databases()-invalid' },
    );
    const timeout = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ ok: true, reason: 'probe-timeout' }), timeoutMs);
    });
    return await Promise.race([enumeration, timeout]);
  } catch (error) {
    return { ok: false, reason: String(error?.name || 'indexedDB-unusable').slice(0, 80) };
  } finally {
    if (timer !== null) clearTimeout(timer);
  }
}

/**
 * Full verdict of the boot hook: feature presence plus the usability probe.
 * @returns {Promise<object>} checkBrowserSupport() result; `unusable` names
 *   the refusal of a present IndexedDB.
 */
export async function evaluateIndexedDbSupport(env = globalThis, options = {}) {
  const verdict = checkBrowserSupport(env);
  if (!verdict.ok) return verdict;
  const probe = await probeIndexedDbUsable(env, options);
  if (probe.ok) return verdict;
  return { ...verdict, ok: false, officiallySupported: false, unusable: probe.reason };
}

let startRequested = false;

/**
 * Boot hook, called before the working window is bound.
 * Missing or unusable IndexedDB mounts the unsupported screen and stops the
 * boot (`ok:false`). Otherwise the storage safeguard runtime (status entry
 * point, browser hint, backup reminder) starts once the
 * application is visible; it never delays or blocks the boot.
 */
export async function guardIndexedDbBrowserSupport(env = globalThis, options = {}) {
  const verdict = await evaluateIndexedDbSupport(env, options);
  if (!verdict.ok) {
    globalThis.__RKF_APP_BOOTED__ = false;
    const screen = await import('./browser-unsupported-screen.js');
    screen.mountBrowserUnsupportedScreen(verdict);
    return { ...verdict, ok: false, reason: 'browser-unsupported' };
  }
  if (!startRequested && typeof document !== 'undefined') {
    startRequested = true;
    document.addEventListener(
      'riskfant:application-visible',
      () => {
        void import('./storage-safeguard.js')
          .then((runtime) => runtime.startStorageSafeguard({ support: verdict }))
          .catch((error) => console.warn('[RKF] Storage safeguard unavailable:', error));
      },
      { once: true },
    );
  }
  return verdict;
}
