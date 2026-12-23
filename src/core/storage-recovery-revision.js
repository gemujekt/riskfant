/**
 * Volatile revision binding for emergency recovery downloads.
 *
 * A browser download event proves only that a file was offered to the browser.
 * It becomes an acknowledged recovery point only when the user explicitly
 * confirms that the exact candidate file was saved while the working revision
 * is still unchanged.
 */

function asRevision(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function asHash(value) {
  const normalized = String(value || '')
    .trim()
    .toLowerCase();
  return /^[a-f0-9]{64}$/.test(normalized) ? normalized : '';
}

export function shouldBlockStorageRecovery({ consecutiveFailures = 0, confirmed = false } = {}) {
  const failures = Number.isFinite(Number(consecutiveFailures))
    ? Math.max(0, Math.trunc(Number(consecutiveFailures)))
    : 0;
  return failures >= 3 && confirmed !== true;
}

export function createStorageRecoveryRevisionTracker({ initialRevision = 0 } = {}) {
  let workingRevision = asRevision(initialRevision) ?? 0;
  let exportSequence = 0;
  let candidate = null;
  let confirmedCandidate = null;

  function currentRevision() {
    return workingRevision;
  }

  function markChanged() {
    workingRevision += 1;
    const result = {
      revision: workingRevision,
      invalidatedCandidate: candidate !== null,
      invalidatedConfirmation: confirmedCandidate !== null,
    };
    candidate = null;
    confirmedCandidate = null;
    return result;
  }

  /**
   * `startedAt` (epoch ms): taken by the caller before the state snapshot of
   * the export. The backup reminder counts a confirmed file from this time
   * (a change recorded since may be missing from it); `exportedAt` is taken
   * after the snapshot and never serves for that.
   */
  function recordDownload({
    workingRevision: exportedRevision,
    payloadHash,
    filename = '',
    exportedAt = '',
    startedAt = null,
  } = {}) {
    const revision = asRevision(exportedRevision);
    const hash = asHash(payloadHash);
    if (revision === null || revision !== workingRevision || !hash) {
      candidate = null;
      confirmedCandidate = null;
      return {
        ok: false,
        reason: revision !== workingRevision ? 'working-revision-changed' : 'invalid-export-proof',
        workingRevision,
      };
    }
    exportSequence += 1;
    candidate = Object.freeze({
      id: `${revision}:${exportSequence}:${hash}`,
      revision,
      payloadHash: hash,
      filename: String(filename || ''),
      exportedAt: String(exportedAt || ''),
      startedAt: Number.isSafeInteger(startedAt) && startedAt > 0 ? startedAt : null,
    });
    confirmedCandidate = null;
    return { ok: true, candidate, workingRevision };
  }

  function confirmSaved(input) {
    const candidateId = String(input?.id || '');
    if (
      !candidate ||
      !candidateId ||
      candidate.id !== candidateId ||
      candidate.revision !== workingRevision
    ) {
      confirmedCandidate = null;
      return { ok: false, reason: 'recovery-candidate-stale', workingRevision };
    }
    confirmedCandidate = candidate;
    return { ok: true, candidate: confirmedCandidate, workingRevision };
  }

  function isCurrentConfirmed() {
    return Boolean(
      confirmedCandidate &&
      candidate &&
      confirmedCandidate.id === candidate.id &&
      confirmedCandidate.revision === workingRevision,
    );
  }

  function currentCandidate() {
    return candidate;
  }

  function clearRecovery() {
    candidate = null;
    confirmedCandidate = null;
  }

  function snapshot() {
    return Object.freeze({
      workingRevision,
      candidate,
      confirmedCandidate,
      awaitingConfirmation: Boolean(candidate && !isCurrentConfirmed()),
      confirmed: isCurrentConfirmed(),
    });
  }

  return Object.freeze({
    currentRevision,
    markChanged,
    recordDownload,
    confirmSaved,
    isCurrentConfirmed,
    currentCandidate,
    clearRecovery,
    snapshot,
  });
}
