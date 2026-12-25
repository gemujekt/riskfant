// App-state bridge for the export generators of the shared modules.
// The generators read the shared runtime (core/state.js slices, the analysis-state adapter with
// measures/versioning/custom threats, the GDPR and EU AI Act runtimes). Before every export this
// bridge installs the open interface document there through the validated restore path of the
// shared modules (restoreCombinedAssessmentPayload, the same code a combined import runs), so the
// generators produce the files unchanged. Nothing here builds file content.
//
// Also central here:
//  - brand identity: window.__RKF__.brand names the brand for the shared export generators;
//  - the export freshness barrier (flushExportState): registered as "save the interface document";
//  - shared toasts: the generators report through components/toast.js; those messages are relayed
//    1:1 into the interface's toasts (same text, same kind), the shared toast layer stays hidden;
//  - Step-1 field shim: the combined-payload builder (DOCX, combined JSON, evidence bundle) reads
//    system name/IDs/types/ISO flags from Step-1 input elements (core/system-data.js
//    readSystemDataFlat, analysis-state-adapter readIsoState). The shared restore fills
//    those inputs itself (writeProjectToDom); the bridge only provides them as hidden elements.
import { store } from './store.js';
import { foldAiActCopies } from './ai-act-slice.js';
import { toast } from '../shell/services.js';
import { t } from './rkf.js';
import { registerAnalysisFlushHandler } from '../../core/analysis-flush-registry.js';
import {
  EU_AI_ACT_STATE_UNREADABLE,
  leaveSavingToInterface,
  restoreCombinedAssessmentPayload,
} from '../../core/analysis-state-adapter.js';
import { ensureWorkingDocumentReaderEnvelope } from '../../core/combined-assessment-contract.js';
import { getState } from '../../core/state.js';
import { withCurrentGdprRiskLevel } from '../../services/scoring.js';
import { buildFilename, registerExportIdentityProvider } from '../../export/utils.js';
import { ensureDocExportIdentity } from './export-identity.js';
import { getBuildInfo } from '../../core/build-info.js';
import { trimEndOf } from '../../utils/text-patterns.js';

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const BRAND = 'riskfant';

let relayInstalled = false;
function installToastRelay() {
  if (relayInstalled || typeof document === 'undefined') return;
  relayInstalled = true;
  // components/toast.js reuses an existing #rkf-toast-container; created here first and hidden.
  let host = document.getElementById('rkf-toast-container');
  if (!host) {
    host = document.createElement('div');
    host.id = 'rkf-toast-container';
    document.body.append(host);
  }
  host.hidden = true;
  host.setAttribute('aria-hidden', 'true');
  new MutationObserver((records) => {
    for (const r of records)
      for (const n of r.addedNodes) {
        if (!(n instanceof HTMLElement) || !n.classList.contains('rkf-toast')) continue;
        const msg = n.querySelector('.rkf-toast__body')?.textContent || n.textContent || '';
        const kind =
          ['success', 'error', 'warning', 'info'].find((k) =>
            n.classList.contains(`rkf-toast--${k}`),
          ) || 'info';
        if (msg.trim()) toast(msg, { kind, ms: kind === 'error' ? 8000 : 5500 });
      }
  }).observe(host, { childList: true });
  // Callers without an import of components/toast.js (export/utils.js safeToast) use this hook.
  window.__RKF_APP_TOAST__ = (m, type = 'info', ms) =>
    toast(String(m || ''), { kind: type, ms: ms || 5500 });
}

// Ids and values the shared Step-1 readers expect.
const SYS_TYPES = [
  'RAG Chatbot (Internal)',
  'RAG Chatbot (Public)',
  'LLM API Integration',
  'Agentic AI System',
  'ML Classification Model',
  'Generative Image Model',
  'Other',
];
function installStep1Shim() {
  if (document.getElementById('step1-shim')) return;
  const box = document.createElement('div');
  box.id = 'step1-shim';
  box.hidden = true;
  box.setAttribute('aria-hidden', 'true');
  const add = (tag, attrs) => {
    const el = document.createElement(tag);
    Object.assign(el, attrs);
    el.tabIndex = -1;
    box.append(el);
    return el;
  };
  for (const id of ['sys-name', 'sys-phase', 'sys-users', 'sys-owner', 'sys-app-id', 'sys-grc-id'])
    add('input', { id, type: 'text' });
  add('textarea', { id: 'sys-desc' });
  add('textarea', { id: 'ver-changelog' });
  for (const id of ['iso27001', 'iso42001', 'iso27701', 'iec62443'])
    add('input', { id, type: 'checkbox' });
  SYS_TYPES.forEach((value, i) =>
    add('input', { id: `shim-sys-type-${i}`, type: 'checkbox', name: 'sys-type', value }),
  );
  document.body.append(box);
}

function syncBrand() {
  window.__RKF__ = { ...(window.__RKF__ || {}), brand: BRAND };
}

/** Document of the open assessment in the shape the shared restore reads (autosave blob). */
function appBlob() {
  // The session view: evaluations made with a catalog imported for this session are reports'
  // content, never stored (store session overlay).
  const d = foldAiActCopies(clone(store.sessionDoc) || {});
  delete d.__projectMeta;
  d.system = d.system || {};
  d.project = d.project || {};
  if (!d.project.name && d.system.name) d.project.name = d.system.name;
  d.gdpr = withCurrentGdprRiskLevel(d.gdpr) || { sectionAnswers: {}, answers: {}, comments: {} };
  // An imported project file keeps schemaVersion 2.0 but not its reader envelope (flows.js
  // docFromCombined); the restore below requires it, so it is added here before every export.
  return ensureWorkingDocumentReaderEnvelope(d);
}

let lastError = null;
/**
 * Install the open document into the shared runtime. Returns true on success, or a promise of true
 * when the shared restore is asynchronous (IndexedDB working window: it waits for the checkpoint
 * before it replaces the runtime state). Callers await the result before a generator reads the
 * runtime: an export started right after the install would otherwise read the state of the previous
 * document, or none at all (the first export of a session would find no system data).
 */
export function installAppState() {
  installToastRelay();
  installStep1Shim();
  syncBrand();
  window.__RKF_MODERN_CUSTOM_THREATS__ = clone(store.doc.customThreats || []);
  const failed = (e) => {
    lastError = e;
    console.warn('[app-state-bridge] restore failed', e);
    throw e;
  };
  const finish = () => {
    lastError = null;
    // The shared runtime mints a stable assessment id once; keep it in the document so every
    // later export carries the same Assessment-ID.
    const uid = getState('project')?.assessmentUid;
    if (uid && store.doc.project?.assessmentUid !== uid)
      store.set('project.assessmentUid', uid, { silent: true });
    return true;
  };
  // Installed for the reports only: nothing is written and nothing in storage is replaced, so no
  // checkpoint is needed either. The document is saved by the store of the interface alone. That also
  // keeps the session view (evaluations made with a catalog imported for this session) out of storage.
  let restored;
  try {
    restored = restoreCombinedAssessmentPayload(appBlob(), { persist: false, checkpoint: false });
  } catch (e) {
    failed(e);
  }
  if (restored && typeof restored.then === 'function')
    return restored.then(() => {
      try {
        return finish();
      } catch (e) {
        return failed(e);
      }
    }, failed);
  try {
    return finish();
  } catch (e) {
    return failed(e);
  }
}
export const bridgeError = () => lastError;

// Export identity: file names and report headers read system name and Assessment-ID of the
// open document, not the shared runtime, which holds them only after the first export installed it.
registerExportIdentityProvider(() =>
  ensureDocExportIdentity(store.doc, (uid) =>
    store.set('project.assessmentUid', uid, { silent: true }),
  ),
);

leaveSavingToInterface();

// Export freshness barrier of the shared modules (flushExportState): save the interface document and
// install it into the runtime. Returns the commit receipt the shared modules expect.
// A backup copies the stored documents and reads nothing from the runtime, so a document the runtime
// refuses must still be backed up.
const STORED_STATE_REASONS = new Set(['full-backup', 'export-before-deletion']);
registerAnalysisFlushHandler(async (reason) => {
  try {
    store.markSaved();
    // The barrier holds only once the save is confirmed (working-document commit).
    const saved = await store.flush();
    if (saved?.ok === false) return { ok: false, reason: 'store-save-failed' };
    await installAppState();
    return { ok: true, reason: 'interface-store' };
  } catch (e) {
    if (e?.code === EU_AI_ACT_STATE_UNREADABLE && STORED_STATE_REASONS.has(reason))
      return { ok: true, reason: 'stored-state' };
    return { ok: false, reason: 'restore-failed', error: String(e?.message || e) };
  }
});

/** Build provenance (core/build-info.js getBuildInfo) reads the brand a build may define as
 *  __RKF_BRAND__ (default brand, meta.id 'riskfant'). The interface build defines none; it is provided only
 *  while a provenance-carrying export runs (evidence bundle), so no other code sees a changed brand. */
export async function withBuildBrand(fn) {
  const had = Object.prototype.hasOwnProperty.call(globalThis, '__RKF_BRAND__');
  const prev = globalThis.__RKF_BRAND__;
  if (!had)
    globalThis.__RKF_BRAND__ = Object.freeze({
      meta: Object.freeze({ id: 'riskfant', appName: BRAND, version: getBuildInfo().version }),
    });
  try {
    return await fn();
  } finally {
    if (!had) delete globalThis.__RKF_BRAND__;
    else globalThis.__RKF_BRAND__ = prev;
  }
}

/** Shared filename scheme (Brand_System_Module_Timestamp_AssessmentID.ext). */
export const releaseFileName = (module, ext, opts) => buildFilename(module, ext, opts);

export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.hidden = true;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

/** Run a shared export generator after installing the document. Generator failures toast themselves;
 *  a bridge failure (document not restorable) is reported here. */
export async function runReal(fn) {
  try {
    await installAppState();
  } catch (e) {
    toast(
      e?.code === EU_AI_ACT_STATE_UNREADABLE
        ? t('v2.views.bridge.aiActUnreadable')
        : t('v2.views.bridge.installFailed', {
            detail: trimEndOf(String(e?.message || e), '.'),
          }),
      { kind: 'error', ms: 8000 },
    );
    return undefined;
  }
  try {
    return await fn();
  } catch (e) {
    console.warn('[export]', e);
    toast(t('v2.views.bridge.exportFailed', { detail: e?.message || '' }).trim(), {
      kind: 'error',
      ms: 8000,
    });
    return undefined;
  }
}
