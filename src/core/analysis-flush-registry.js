/**
 * @file core/analysis-flush-registry.js
 * @module core/analysis-flush-registry
 *
 * Small registry for the immediate analysis autosave flush. Export and
 * portfolio modules use this to avoid depending on the window globals
 * while also avoiding an import cycle with analysis-state-adapter.js.
 */

let analysisFlushHandler = null;
let analysisSaveRequestHandler = null;

export function registerAnalysisFlushHandler(handler) {
  analysisFlushHandler = typeof handler === 'function' ? handler : null;
}

export function registerAnalysisSaveRequestHandler(handler) {
  analysisSaveRequestHandler = typeof handler === 'function' ? handler : null;
}

export function hasAnalysisFlushHandler() {
  return typeof analysisFlushHandler === 'function';
}

export function hasAnalysisSaveRequestHandler() {
  return typeof analysisSaveRequestHandler === 'function';
}

/**
 * Mark the assessment dirty without forcing an immediate full snapshot. The
 * registered coordinator coalesces normal UI changes. A boolean return keeps
 * isolated modules able to fall back to their narrow compatibility store
 * when the analysis adapter is not present (for example in isolated tests).
 */
export function requestAnalysisStateSave(reason = 'state-change') {
  if (hasAnalysisSaveRequestHandler()) {
    return analysisSaveRequestHandler(reason) !== false;
  }
  if (typeof window === 'undefined') return false;
  if (typeof window.autoSaveToLocal === 'function') {
    window.autoSaveToLocal(reason);
    return true;
  }
  return false;
}

function confirmedFlushResult(result) {
  // A disposed/reset coordinator can safely skip its work, but that is not a
  // receipt authorizing an export, a workspace switch, or a remote PUT.
  if (result?.ok === true && result.skipped === true) {
    return { ...result, ok: false, reason: 'autosave-flush-skipped', skippedReason: result.reason };
  }
  return result;
}

export async function flushAnalysisStateNow(reason = 'manual') {
  if (!hasAnalysisFlushHandler()) {
    if (typeof window === 'undefined') {
      return { ok: true, skipped: true, reason: 'no-window' };
    }

    const windowFlush = window.__RKF_FLUSH_ANALYSIS_AUTOSAVE__;
    if (typeof windowFlush === 'function') {
      return confirmedFlushResult(await windowFlush(reason));
    }

    // requestAnalysisStateSave remains the non-blocking scheduling API. A
    // strict flush cannot substitute a queued request for a completed commit,
    // including when the window-level request happens to return a truthy value.
    // Do not start an unobserved write while reporting this unavailable barrier.
    return { ok: false, reason: 'autosave-flush-unavailable' };
  }
  return confirmedFlushResult(await analysisFlushHandler(reason));
}
