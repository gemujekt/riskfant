/**
 * @file core/import/guarded-import.js
 * @module core/import/guarded-import
 *
 * One flow for every import that REPLACES data of the open assessment:
 *
 *   preflight (size) -> read (with onerror) -> parse -> validate
 *     -> [pre-confirm, e.g. restart-lock warning]
 *     -> confirmation, only when the open assessment has content
 *     -> optional backup (the import continues only after a confirmed backup)
 *     -> commit -> typed notification
 *
 * An invalid file therefore never opens a confirmation dialog, and a
 * cancelled confirmation never touches the open assessment. All side effects
 * are injected, so the flow is unit-testable without DOM.
 */

import {
  IMPORT_ERROR_CODES,
  classifyImportFailure,
  parseImportText,
  preflightImportFile,
} from './import-error-taxonomy.js';

/** Decisions a replace confirmation can return. */
export const REPLACE_DECISIONS = Object.freeze({
  CANCEL: 'cancel',
  REPLACE: 'replace',
  BACKUP_AND_REPLACE: 'backup-and-replace',
});

/**
 * Read a File/Blob as text. Uses FileReader with onerror when available and
 * falls back to Blob.text(). Rejects with `{ code: 'read-failed' }`.
 * @param {Blob} file
 * @returns {Promise<string>}
 */
export function readImportFileText(file) {
  const readFailed = (cause) =>
    Object.assign(new Error('The file could not be read.'), {
      code: IMPORT_ERROR_CODES.READ_FAILED,
      cause,
    });
  if (typeof FileReader !== 'undefined') {
    return new Promise((resolve, reject) => {
      let reader;
      try {
        reader = new FileReader();
      } catch (error) {
        reject(readFailed(error));
        return;
      }
      reader.onerror = () => reject(readFailed(reader.error));
      reader.onabort = () => reject(readFailed(reader.error));
      reader.onload = (event) => resolve(String(event?.target?.result ?? reader.result ?? ''));
      try {
        reader.readAsText(file, 'utf-8');
      } catch (error) {
        reject(readFailed(error));
      }
    });
  }
  if (file && typeof file.text === 'function') {
    return Promise.resolve()
      .then(() => file.text())
      .then(
        (text) => String(text ?? ''),
        (error) => {
          throw readFailed(error);
        },
      );
  }
  return Promise.reject(readFailed(new Error('No file reader available.')));
}

function failure(code, detail, params, error) {
  return {
    ok: false,
    code,
    detail: detail || '',
    params: params || {},
    ...(error ? { error } : {}),
  };
}

function normalizeValidation(result) {
  if (result === true || result === undefined) return { ok: true };
  if (result && result.ok === true) return result;
  if (result && result.valid === true) {
    return Object.prototype.hasOwnProperty.call(result, 'prepared')
      ? { ok: true, prepared: result.prepared }
      : { ok: true };
  }
  const classified = classifyImportFailure(result || {});
  return failure(classified.code, classified.detail, classified.params);
}

/**
 * @param {object} options
 * @param {Blob} options.file selected file
 * @param {number} [options.maxBytes] size limit before reading and of the text
 * @param {(file: Blob) => Promise<string>} [options.readText]
 * @param {(text: string, opts: { maxBytes?: number }) => { ok: boolean, value?: unknown, code?: string }} [options.parse]
 * @param {(value: unknown) => any} options.validate returns { ok:true, prepared? } or a
 *   failure ({ ok:false, code } / validation with primaryCode / errors)
 * @param {(prepared: any, value: unknown) => Promise<boolean>|boolean} [options.preConfirm]
 *   additional check before the replace dialog; false cancels
 * @param {() => Promise<boolean>|boolean} options.hasCurrentContent
 * @param {(prepared: any, value: unknown) => object} [options.describeIncoming]
 * @param {(context: { incoming: object }) => Promise<string>} options.confirmReplace
 *   resolves to one of REPLACE_DECISIONS
 * @param {() => Promise<{ ok: boolean }>} [options.backup]
 * @param {(prepared: any, value: unknown) => Promise<any>} options.commit
 * @param {(event: { type: string, code?: string, params?: object, detail?: string, error?: unknown, result?: any }) => void} [options.notify]
 * @returns {Promise<{ ok: boolean, code?: string, result?: any, confirmed?: boolean }>}
 */
export async function runGuardedReplaceImport({
  file,
  maxBytes,
  readText = readImportFileText,
  parse = parseImportText,
  validate,
  preConfirm,
  hasCurrentContent,
  describeIncoming,
  confirmReplace,
  backup,
  commit,
  notify = () => {},
} = {}) {
  const report = (outcome) => {
    if (outcome.ok === false) {
      try {
        notify({
          type: outcome.code === IMPORT_ERROR_CODES.CANCELLED ? 'cancelled' : 'error',
          code: outcome.code,
          params: outcome.params || {},
          detail: outcome.detail || '',
          error: outcome.error,
        });
      } catch (error) {
        console.error('[RKF import] notification failed:', error);
      }
    }
    return outcome;
  };

  const preflight = preflightImportFile(file, { maxBytes });
  if (!preflight.ok) return report(failure(preflight.code, preflight.detail, preflight.params));

  let text;
  try {
    text = await readText(file);
  } catch (error) {
    return report(
      failure(IMPORT_ERROR_CODES.READ_FAILED, error?.message || 'File read failed.', {}, error),
    );
  }

  const parsed = parse(text, { maxBytes });
  if (!parsed?.ok) {
    return report(
      failure(parsed?.code || IMPORT_ERROR_CODES.NOT_JSON, parsed?.detail, parsed?.params),
    );
  }

  let validation;
  try {
    validation = normalizeValidation(await validate(parsed.value));
  } catch (error) {
    const classified = classifyImportFailure(error);
    return report(failure(classified.code, classified.detail, classified.params, error));
  }
  if (!validation.ok) return report(validation);
  const prepared = Object.prototype.hasOwnProperty.call(validation, 'prepared')
    ? validation.prepared
    : parsed.value;

  if (typeof preConfirm === 'function' && (await preConfirm(prepared, parsed.value)) !== true) {
    return report(failure(IMPORT_ERROR_CODES.CANCELLED, 'Import cancelled before replace.'));
  }

  let confirmed = false;
  let hasContent = false;
  try {
    hasContent =
      typeof hasCurrentContent === 'function' ? Boolean(await hasCurrentContent()) : true;
  } catch (error) {
    // Unknown state counts as content: ask rather than overwrite silently.
    console.warn('[RKF import] content check failed, asking before replace:', error);
    hasContent = true;
  }
  if (hasContent) {
    const incoming =
      typeof describeIncoming === 'function' ? describeIncoming(prepared, parsed.value) || {} : {};
    let decision;
    try {
      decision = await confirmReplace({ incoming });
    } catch (error) {
      console.error('[RKF import] replace confirmation failed:', error);
      decision = REPLACE_DECISIONS.CANCEL;
    }
    if (decision === REPLACE_DECISIONS.BACKUP_AND_REPLACE) {
      let backedUp;
      try {
        backedUp = typeof backup === 'function' ? await backup() : { ok: false };
      } catch (error) {
        backedUp = { ok: false, error };
      }
      if (backedUp?.ok !== true) {
        const outcome = failure(
          IMPORT_ERROR_CODES.CANCELLED,
          'Backup before import failed; nothing was replaced.',
          { backupFailed: true },
          backedUp?.error,
        );
        try {
          notify({ type: 'backup-failed', code: outcome.code, params: outcome.params });
        } catch (error) {
          console.error('[RKF import] notification failed:', error);
        }
        return outcome;
      }
    } else if (decision !== REPLACE_DECISIONS.REPLACE) {
      return report(failure(IMPORT_ERROR_CODES.CANCELLED, 'Import cancelled by the user.'));
    }
    confirmed = true;
  }

  let result;
  try {
    result = await commit(prepared, parsed.value);
  } catch (error) {
    const classified = classifyImportFailure(error);
    return report(failure(classified.code, classified.detail, classified.params, error));
  }
  if (result && result.ok === false) {
    const classified = classifyImportFailure(result);
    return report(failure(classified.code, classified.detail, classified.params, result.error));
  }
  try {
    notify({ type: 'success', result, confirmed });
  } catch (error) {
    console.error('[RKF import] notification failed:', error);
  }
  return { ok: true, result, confirmed };
}
