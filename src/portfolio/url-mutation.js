/**
 * Browser-URL mutations shared by the offline portfolio routers.
 *
 * `history.replaceState()` is not portable for `file://` documents. Safari/
 * WebKit treats every local file as a unique security origin and reports an
 * unsafe-navigation error even when the target only changes the hash of the
 * current document. Offline releases must therefore avoid the call entirely
 * instead of relying on a caught SecurityError.
 */

export function isFileLocation(locationRef) {
  if (!locationRef) return false;
  const explicit = String(locationRef.protocol || '').toLowerCase();
  if (explicit) return explicit === 'file:';
  try {
    return new URL(String(locationRef.href || '')).protocol.toLowerCase() === 'file:';
  } catch {
    return false;
  }
}

/**
 * Replaces the current URL without navigation when the browser origin permits
 * it. Returns false without touching History for local file documents.
 */
export function replaceUrlWithoutFileOriginAttempt(
  url,
  { locationRef = globalThis.window?.location, historyRef = globalThis.window?.history } = {},
) {
  if (!locationRef || !historyRef || typeof historyRef.replaceState !== 'function') return false;
  if (isFileLocation(locationRef)) return false;
  try {
    historyRef.replaceState(null, '', String(url));
    return true;
  } catch {
    return false;
  }
}

/**
 * Updates only the hash. HTTP(S) uses replaceState to avoid a history entry;
 * `file://` and rejected History mutations fall back to the hash setter.
 */
export function updateHashWithoutFileOriginAttempt(
  hash,
  { locationRef = globalThis.window?.location, historyRef = globalThis.window?.history } = {},
) {
  if (!locationRef) return false;
  const nextHash = String(hash || '');
  try {
    const url = new URL(String(locationRef.href || ''));
    url.hash = nextHash;
    if (replaceUrlWithoutFileOriginAttempt(url.toString(), { locationRef, historyRef }))
      return true;
  } catch {
    // Fall through to the hash-only mutation below.
  }
  try {
    locationRef.hash = nextHash;
    return true;
  } catch {
    return false;
  }
}

/**
 * Completes a portfolio snapshot transition without attempting a forbidden
 * same-file reload. Local `file://` deliveries rehydrate their in-memory
 * assessment runtime and commit the route in place; HTTP(S) keeps the proven
 * hard-reload path.
 *
 * The injectable references/callbacks keep the security boundary directly
 * testable without navigating a real browser document.
 */
export async function completeSnapshotUrlTransition(
  hash,
  {
    locationRef = globalThis.window?.location,
    historyRef = globalThis.window?.history,
    rehydrate = async () => {},
    commitRoute = () => {},
  } = {},
) {
  if (!locationRef) return { ok: false, reason: 'no-location' };

  if (isFileLocation(locationRef)) {
    await rehydrate();
    const updated = updateHashWithoutFileOriginAttempt(hash, { locationRef, historyRef });
    if (!updated) return { ok: false, reason: 'hash-update-failed' };
    commitRoute();
    return { ok: true, mode: 'in-process' };
  }

  const updated = updateHashWithoutFileOriginAttempt(hash, { locationRef, historyRef });
  if (!updated) return { ok: false, reason: 'hash-update-failed' };
  if (typeof locationRef.reload !== 'function') return { ok: false, reason: 'reload-unavailable' };
  locationRef.reload();
  return { ok: true, mode: 'reload' };
}
