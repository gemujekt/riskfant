/**
 * @file steps/step5-evidence-bundle-actions.js
 * @module steps/step5-evidence-bundle-actions
 *
 * Registers the Evidence-Bundle export + verify actions against the modern
 * dispatcher and installs a small window seam used by the browser E2E and
 * programmatic verification.
 *
 * - exportEvidenceBundle: lazy-loads the heavy build module, collects the
 *   existing exports' bytes, assembles the verifiable bundle and downloads one
 *   .zip.
 * - verifyEvidenceBundle: opens a file picker, reads the .zip and recomputes the
 *   manifest hashes.
 *
 * Sibling of step5-classic-exports-actions.js / step5-aiact-export.js: same
 * src/steps/ side-effect-registration pattern, different physical buttons.
 */

import { registerAction } from '../core/event-delegation.js';
import { t, getCurrentLanguage } from '../core/i18n.js';
import { toast } from '../components/toast.js';

function uiLang() {
  return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
}

function loadBuildModule() {
  return import('../export/evidence-bundle-build.js');
}

async function exportEvidenceBundle() {
  try {
    const module = await loadBuildModule();
    await module.downloadEvidenceBundle({ lang: uiLang() });
    toast(t('toast.evidenceBundleExported'), 'success');
  } catch (err) {
    console.error('[RKF] Evidence bundle export failed:', err);
    toast(exportErrorMessage(err), 'error');
  }
}

/** Localized, specific reason for a fail-closed export abort. */
function exportErrorMessage(err) {
  if (err?.name !== 'EvidenceBundleArtifactError') return t('toast.evidenceBundleError');
  // Provenance aborts share one plain-language sentence; the internal field
  // names only appear as a trailing support code.
  if (err.code === 'provenance-incomplete') {
    const fields = Array.isArray(err.details?.missing) ? err.details.missing.join(', ') : '';
    return t('toast.evidenceBundleProvenanceIncomplete', { fields: fields || err.code });
  }
  if (err.code === 'provenance-state-mismatch') {
    return t('toast.evidenceBundleProvenanceMismatch', { field: err.details?.field || err.code });
  }
  if (err.path) return t('toast.evidenceBundleArtifactError', { path: err.path });
  return t('toast.evidenceBundleError');
}

const VERIFY_OK_KEYS = Object.freeze({
  none: 'toast.evidenceBundleVerifyOkUnsigned',
  verified: 'toast.evidenceBundleVerifyOkSigned',
  'present-unverified': 'toast.evidenceBundleVerifyPresentUnverified',
});
const PROVENANCE_FAIL_REASONS = new Set([
  'provenance-incomplete',
  'provenance-state-mismatch',
  'provenance-signature-mismatch',
]);

/**
 * Verify reason code -> plain-language detail key. Several technical codes
 * share one user sentence; the message shows that sentence, not the code.
 */
const VERIFY_REASON_KEYS = Object.freeze({
  'missing-manifest': 'toast.evidenceBundleVerifyReason.notABundle',
  'invalid-manifest': 'toast.evidenceBundleVerifyReason.notABundle',
  'file-missing': 'toast.evidenceBundleVerifyReason.fileMissing',
  'required-file-missing': 'toast.evidenceBundleVerifyReason.fileMissing',
  'checksum-fail': 'toast.evidenceBundleVerifyReason.modified',
  'sums-fail': 'toast.evidenceBundleVerifyReason.modified',
  'bundlehash-fail': 'toast.evidenceBundleVerifyReason.modified',
  'provenancehash-fail': 'toast.evidenceBundleVerifyReason.modified',
  'unlisted-file': 'toast.evidenceBundleVerifyReason.unlisted',
  'duplicate-file': 'toast.evidenceBundleVerifyReason.duplicate',
  'unsafe-path': 'toast.evidenceBundleVerifyReason.unsafePath',
  'too-large': 'toast.evidenceBundleVerifyReason.tooLarge',
  'unsupported-schema': 'toast.evidenceBundleVerifyReason.newerVersion',
  'unsupported-completeness-profile': 'toast.evidenceBundleVerifyReason.newerVersion',
  'signature-fail': 'toast.evidenceBundleVerifyReason.signatureInvalid',
  'read-error': 'toast.evidenceBundleVerifyReason.readError',
});

// Sentences that name the affected file, used when the verifier reports its path.
const VERIFY_REASON_PATH_KEYS = Object.freeze({
  'toast.evidenceBundleVerifyReason.fileMissing':
    'toast.evidenceBundleVerifyReason.fileMissingPath',
  'toast.evidenceBundleVerifyReason.modified': 'toast.evidenceBundleVerifyReason.modifiedPath',
});

/** File name from a foreign archive for a message: no control characters, limited length. */
function shownPath(path) {
  const text = path.replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, ' ');
  return text.length > 120 ? `${text.slice(0, 117)} ...` : text;
}

function verifyFailMessage(reason, details = null) {
  const detailKey = VERIFY_REASON_KEYS[reason] || 'toast.evidenceBundleVerifyReason.unknown';
  const path = typeof details?.path === 'string' ? details.path : '';
  const pathKey = path ? VERIFY_REASON_PATH_KEYS[detailKey] : null;
  const detail = t(pathKey || detailKey, { path: shownPath(path) });
  return t('toast.evidenceBundleVerifyFail', { detail, reason });
}

/**
 * Toast for a verify result: always states the signature status honestly
 * (an offline bundle is SHA-256 integrity only) and the producing app version.
 */
export function verifyResultToast(result) {
  if (result?.ok) {
    const key = VERIFY_OK_KEYS[result.signature] || VERIFY_OK_KEYS.none;
    return {
      message: t(key, {
        version: result.provenance?.appVersion || '-',
        hash: String(result.bundleHash || '').replace(/^sha256:/, ''),
      }),
      type: 'success',
    };
  }
  const reason = result?.reason || 'unknown';
  if (PROVENANCE_FAIL_REASONS.has(reason)) {
    return { message: t('toast.evidenceBundleVerifyProvenanceFail', { reason }), type: 'error' };
  }
  return { message: verifyFailMessage(reason, result?.details), type: 'error' };
}

function pickBundleFile() {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.zip,application/zip';
    input.className = 'rkf-evidence-bundle-file-input';
    input.addEventListener(
      'change',
      () => {
        const file = input.files && input.files[0] ? input.files[0] : null;
        input.remove();
        resolve(file);
      },
      { once: true },
    );
    document.body.appendChild(input);
    input.click();
  });
}

async function verifyEvidenceBundle() {
  try {
    const file = await pickBundleFile();
    if (!file) return;
    const bytes = new Uint8Array(await file.arrayBuffer());
    const module = await loadBuildModule();
    const result = await module.verifyEvidenceBundleBytes(bytes);
    const { message, type } = verifyResultToast(result);
    toast(message, type);
  } catch (err) {
    console.error('[RKF] Evidence bundle verify failed:', err);
    toast(verifyFailMessage('read-error'), 'error');
  }
}

export function registerEvidenceBundleActions() {
  registerAction('exportEvidenceBundle', exportEvidenceBundle);
  registerAction('verifyEvidenceBundle', verifyEvidenceBundle);

  if (typeof window !== 'undefined') {
    // Seam for the browser E2E + programmatic verification. Lazy so the heavy
    // build module only loads when actually used.
    window.__RKF_EVIDENCE_BUNDLE__ = Object.freeze({
      build: async (opts) => (await loadBuildModule()).buildEvidenceBundle(opts),
      download: async (opts) => (await loadBuildModule()).downloadEvidenceBundle(opts),
      verifyBytes: async (bytes, opts) =>
        (await loadBuildModule()).verifyEvidenceBundleBytes(bytes, opts),
    });
  }
}

registerEvidenceBundleActions();
