/**
 * @file core/persistence/assessment-lifecycle.js
 * @module core/persistence/assessment-lifecycle
 *
 * Page lifecycle of the IndexedDB working store; installed by the portfolio working boot.
 *
 * Unsaved state is what the analysis adapter has not committed yet plus the
 * cells of refused submitted commits (no awaiting caller); a refused cell
 * stays unsaved until a later commit confirmed its key.
 *
 * - visibilitychange:hidden: the emergency journal of the unsaved deltas is
 *   written synchronously and exactly these deltas are committed at once
 *   (early save). The early save does not depend on the journal: a state too
 *   large for the journal, or a localStorage without room, is committed all
 *   the same.
 * - Before the single writer is released (pagehide, freeze): the journal is
 *   written synchronously, the writer identity is left for a reload, and a
 *   lifecycle commit of the deltas (lease expiresAt 0 in the same
 *   transaction) is started, with or without a journal. It is not expected to
 *   finish; journal, marker and leave prompt carry the loss window.
 *   Because journal and commit hold the same bytes, a commit that landed
 *   before the page died is recognised at the next start (journal covered),
 *   never reported as a loss. No IDBTransaction.commit().
 * - beforeunload: the analysis adapter asks `isUnsafeToLeave()` and prompts
 *   while anything is unsaved.
 * - Quarantine: an unreadable autosave cell is
 *   copied byte-exactly (with its SHA-256) into the quarantine cell of the
 *   document before anything may replace it. Until the copy is confirmed the
 *   cell is protected in the store itself (`protectKey`): every commit that
 *   would write it is refused (`autosave-protected`), and the early save,
 *   the lifecycle commit and the journal replay leave it out (the journal
 *   itself may hold it). The quarantine cell never drops an entry: when it
 *   is full or the copy does not fit the document, the copy stays in memory,
 *   the loss report offers it for download and the cell stays protected
 *   until the user explicitly allows the replacement.
 * - Only the writer journals and commits: outside the binding states WRITER
 *   and RELEASING no journal is written and no delta committed (the leave
 *   prompt stays); a window that lost the writer keeps its unsaved deltas in
 *   the journal quarantine when it is left. A journal the start could not
 *   quarantine holds the slot until the user confirmed its download as saved
 *   or, after a confirmation, discarded it.
 * - Loss report: quarantined or replayed unsaved changes are shown once the
 *   application is visible. "Remind me later" keeps the journal quarantine
 *   entries for the next start; only "Discard copies", after a confirmation,
 *   removes them (this scope's namespace only). An unreadable journal
 *   quarantine cell is reported with its bytes and replaced only after its
 *   download was confirmed as saved or it was discarded.
 * - Marker: written once per unsaved episode and again after a journal was
 *   written, so a start can tell input that continued after that journal.
 */

import { getWorkingStateSource, installAssessmentLifecycle } from './assessment-store.js';
import {
  buildEmergencyJournal,
  clearEmergencyJournal,
  clearUnreadableJournalQuarantine,
  clearUnsavedMarker,
  discardJournalQuarantine,
  LIFECYCLE_ONLY_CELL_KEYS,
  quarantineEmergencyJournal,
  readEmergencyJournal,
  readJournalQuarantine,
  readUnreadableJournalQuarantine,
  WORKING_QUARANTINE_KEY,
  writeEmergencyJournal,
  writeUnsavedMarker,
} from './emergency-journal.js';
import { WRITER_BINDING_STATES, writeWriterHandoff } from './repository-writer-binding.js';
import { canonicalHash, canonicalHashSync } from '../../export/integrity.js';
import { AUTOSAVE_KEY } from '../../contracts.js';
import { reloadAfterWorkingWindowHandoff } from '../working-window-handoff.js';
import { onWriterRelease } from '../writer-release-boundary.js';

// Quarantine cell of the working document: byte-exact copies of cells that
// could not be read, each with reason, time and SHA-256 (lifecycle only).
export { WORKING_QUARANTINE_KEY };
const WORKING_QUARANTINE_MAX_ENTRIES = 5;

function newOperationId() {
  try {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
      return `journal-${globalThis.crypto.randomUUID()}`;
    }
  } catch {
    // Fall back below.
  }
  return `journal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseQuarantine(raw) {
  if (raw == null) return [];
  try {
    const value = JSON.parse(raw);
    return Array.isArray(value)
      ? value.filter((entry) => entry && typeof entry === 'object')
      : null;
  } catch {
    return null;
  }
}

/**
 * @param {{
 *   store: object,
 *   binding: object,
 *   scopeKey: string,
 *   build: string,
 *   target?: Window,
 *   doc?: Document,
 *   storage?: Storage,
 * }} options
 */
/**
 * Refused cells that still have to be written. The working state source knows the current state of its
 * own cells: a refused value it has taken back since (an import that could not be stored) must not be
 * written when the page is left.
 */
export function refusedCellsOfOthers(failedCells, ownedKeys = []) {
  const owned = new Set(ownedKeys);
  return [...failedCells].filter(([key]) => !owned.has(key)).map(([key, cell]) => [key, cell.value]);
}

export function createAssessmentLifecycle({
  store,
  binding,
  scopeKey,
  build,
  target = globalThis.window,
  doc = globalThis.document,
  storage,
  journalKeys,
  // The journal belongs to the document of the active
  // project. `journalScope()` names the scope a journal record is written
  // for and matched against (default: the repository scope); hand-over and
  // marker stay on `scopeKey`. Its argument is the document the unsaved
  // cells were composed for, when the working state source names it.
  journalScope = null,
  // Portfolio: decides about a journal of another document ({ decision }), see settleJournalOfOthers().
  settleForeign = null,
  // While the working document is locked (restart
  // lock, a runtime that may mix two projects) no delta is journalled for a
  // replay, committed early or marked; deltas left at the release are kept
  // in the journal quarantine (reported, never replayed).
  commitsLocked = () => false,
  // The portfolio overview has no editable assessment. Ignore a detached
  // coordinator's stale RAM there, while keeping failed submitted commits.
  workingContextActive = () => true,
} = {}) {
  let releasing = false;
  let rehydrating = false;
  let lastJournal = { ok: true, skipped: 'not-run' };
  let unsavedMarked = false;
  // After a journal was written while a marker exists, the next change
  // rewrites the marker naming that journal (`after`).
  let markerAfter = null;
  let markerRefresh = false;
  // State of the autosave quarantine copy (duty (c)); while it is pending or
  // failed the store refuses every write of the cell.
  let autosaveProtection = null;
  let autosaveMemoryNotice = null;
  // Raw bytes of the autosave cell whose replacement the user allowed.
  const releasedAutosaveRaws = new Set();
  // Raw journal the start could not quarantine: it keeps the slot until its
  // download was confirmed as saved or it was explicitly discarded.
  let heldJournalRaw = null;
  let quarantineChain = Promise.resolve();
  let noticesShown = false;
  const queuedNotices = [];
  const noticeDigests = new Set();
  const journalOptions = { ...(storage ? { storage } : {}), keys: journalKeys };
  const scoped = { ...journalOptions, scopeKey };
  // Cells of refused submitted commits: unsaved until a later commit
  // confirmed the key.
  const failedCells = new Map();
  const confirmedCellSequences = new Map();

  const source = () => (workingContextActive() ? getWorkingStateSource() : null);
  const pendingCommits = () => store.lifecycleProbe().pendingCommits > 0;

  /** Commit option with the document of the unsaved cells; empty when the source names none. */
  function unsavedDocument() {
    const current = source();
    return typeof current?.documentId === 'function' ? { documentId: current.documentId() } : {};
  }

  /** Scope of a journal record written now (the active document's in a portfolio). */
  function recordScope() {
    if (typeof journalScope !== 'function') return scopeKey;
    try {
      return String(journalScope(unsavedDocument().documentId) || scopeKey);
    } catch {
      return scopeKey;
    }
  }

  function locked() {
    try {
      return commitsLocked() === true;
    } catch {
      return true;
    }
  }

  function writerAllowed() {
    const state = binding.state;
    return state === WRITER_BINDING_STATES.WRITER || state === WRITER_BINDING_STATES.RELEASING;
  }

  function protectAutosave() {
    store.protectKey(AUTOSAVE_KEY, 'autosave-protected');
  }

  function unprotectAutosave() {
    store.unprotectKey(AUTOSAVE_KEY);
  }

  function readConfirmed(key) {
    try {
      return store.document.read(key);
    } catch {
      return undefined;
    }
  }

  store.subscribeSettled?.((settled) => {
    if (!settled.ok) return;
    // An older successful commit of the same key cannot confirm a newer
    // refused value. Retire only the exact bytes now held by the document.
    for (const key of settled.keys || []) {
      if (Number.isSafeInteger(settled.submissionSequence))
        confirmedCellSequences.set(
          key,
          Math.max(confirmedCellSequences.get(key) ?? 0, settled.submissionSequence),
        );
      const failed = failedCells.get(key);
      if (
        failed &&
        (readConfirmed(key) === failed.value ||
          settled.submissionSequence > failed.submissionSequence)
      )
        failedCells.delete(key);
    }
    // The assessment receipt may arrive while restored auxiliary cells are
    // still queued. Keep the marker until every commit has settled, then
    // re-evaluate the same unsaved guards. A cold process close need not run
    // pagehide, so cleanup cannot depend on the release continuation alone.
    void store
      .whenIdle()
      .then(onCommitConfirmed)
      .catch(() => {});
  });

  function pendingFailedCells() {
    for (const [key, cell] of failedCells) {
      if (readConfirmed(key) === cell.value) failedCells.delete(key);
    }
    return refusedCellsOfOthers(failedCells, source()?.ownedKeys?.());
  }

  function hasUnsaved() {
    try {
      return (
        Boolean(source()?.hasPending?.()) || pendingCommits() || pendingFailedCells().length > 0
      );
    } catch {
      return true;
    }
  }

  /**
   * Unsaved deltas: the analysis state, then refused cells of other keys.
   * Cells only the lifecycle writes (the document quarantine) are never
   * deltas.
   */
  function captureDeltas() {
    const cells = [...(source()?.captureUnsavedCells?.() || [])];
    const keys = new Set(cells.map(([key]) => key));
    for (const [key, value] of pendingFailedCells()) if (!keys.has(key)) cells.push([key, value]);
    return cells.filter(([key]) => !LIFECYCLE_ONLY_CELL_KEYS.includes(key));
  }

  /**
   * Synchronous journal of the unsaved cells (deltas only). The returned
   * record also carries the deltas when the journal could not be written
   * (too large, no room, slot of another scope); the early save and the
   * lifecycle commit use them in any case.
   */
  function writeJournal(trigger) {
    if (rehydrating) {
      lastJournal = { ok: true, skipped: 'rehydrating', trigger };
      return lastJournal;
    }
    if (!writerAllowed()) {
      lastJournal = { ok: false, reason: 'journal-not-writer', trigger };
      return lastJournal;
    }
    if (locked()) {
      // The runtime may mix two projects: never a journal for a replay.
      lastJournal = { ok: true, skipped: 'commits-locked', trigger };
      return lastJournal;
    }
    if (!source() && !failedCells.size) {
      lastJournal = { ok: true, skipped: 'no-source', trigger };
      return lastJournal;
    }
    if (!hasUnsaved()) {
      lastJournal = { ok: true, skipped: 'clean', trigger };
      return lastJournal;
    }
    let cells;
    try {
      cells = captureDeltas();
    } catch (error) {
      lastJournal = { ok: false, reason: 'journal-capture-failed', error, trigger };
      return lastJournal;
    }
    if (!cells.length) {
      lastJournal = { ok: true, skipped: 'no-delta', trigger };
      return lastJournal;
    }
    const head = store.lifecycleProbe().adapter || {};
    // The in-flight commit (if any) lets the next start recognise that it
    // landed; the journal itself has its own operation (its replay is the
    // retry with the same operationId). Cells protected now stay protected
    // for the next start, whatever its own state is (duty (c)).
    const record = buildEmergencyJournal({
      scopeKey: recordScope(),
      build,
      writerId: binding.writerId,
      fence: binding.fence,
      base: { revision: head.revision ?? 0, digest: head.digest ?? null },
      inflight: head.inflight || null,
      operationId: newOperationId(),
      cells,
      protectedKeys: cells.map(([key]) => key).filter((key) => store.isProtected(key)),
    });
    lastJournal = {
      ...writeEmergencyJournal(record, { ...journalOptions, heldRaw: currentHeldJournal() }),
      trigger,
      record,
      binding: unsavedDocument(),
    };
    if (lastJournal.written === true && unsavedMarked) {
      markerAfter = record.operationId;
      markerRefresh = true;
    }
    return lastJournal;
  }

  /**
   * Commit the captured deltas (the bytes of the journal when it was
   * written) except protected cells, which stay unsaved (journal, prompt).
   * A confirmed commit of every journal cell removes that journal. Only the
   * writer commits.
   */
  function commitDeltas(journal, { lifecycle = false } = {}) {
    const record = journal?.record;
    if (!record?.cells?.length || !writerAllowed() || locked()) return null;
    const cells = record.cells
      .filter(([key]) => !store.isProtected(key))
      .map(([key, value]) => ({ key, value }));
    if (!cells.length) return null;
    const complete = cells.length === record.cells.length;
    return store
      .commit(cells, {
        operationId: record.operationId,
        // The document the cells belong to: the storage refuses them once another one is selected.
        ...journal.binding,
        ...(lifecycle ? { lifecycle } : {}),
      })
      .then((result) => {
        if (result?.ok === true && journal.written && complete) {
          clearEmergencyJournal({ ...journalOptions, expectedRaw: journal.raw });
        }
        return result;
      });
  }

  /** Unsaved cells as a journal quarantine entry (raw, digest, scope). */
  function keepUnsavedCells(cells, reason) {
    const scope = recordScope();
    return quarantineEmergencyJournal({
      ...scoped,
      scopeKey: scope,
      raw: JSON.stringify({
        format: 'riskfant.unsaved-cells.v1',
        scope,
        build,
        at: new Date().toISOString(),
        cells,
      }),
      reason,
    });
  }

  /** The held journal while it is still in the slot (else the hold ends). */
  function currentHeldJournal() {
    if (heldJournalRaw === null) return null;
    const current = readEmergencyJournal(journalOptions);
    if (current.raw !== heldJournalRaw) heldJournalRaw = null;
    return heldJournalRaw;
  }

  /** Called by the start for a journal it could not quarantine. */
  function holdJournalSlot(raw) {
    heldJournalRaw = typeof raw === 'string' ? raw : null;
  }

  /** The held journal was saved (confirmed download) or discarded: the slot is free. */
  function releaseHeldJournal(raw) {
    if (heldJournalRaw === null || raw !== heldJournalRaw) return;
    clearEmergencyJournal({ ...journalOptions, expectedRaw: heldJournalRaw });
    heldJournalRaw = null;
  }

  /**
   * First change of an unsaved episode, or the first change after a journal
   * was written: leave the small marker (naming that journal).
   */
  function markUnsaved() {
    if ((unsavedMarked && !markerRefresh) || releasing || rehydrating || locked()) return;
    if (!workingContextActive() && !pendingCommits() && !failedCells.size) return;
    // The marker belongs to the writer's episode; another window keeps its
    // input in the quarantine when it is left.
    if (binding.state !== WRITER_BINDING_STATES.WRITER) return;
    const head = store.lifecycleProbe().adapter || {};
    const written = writeUnsavedMarker({
      ...scoped,
      writerId: binding.writerId,
      base: head.revision ?? 0,
      after: markerAfter,
    }).ok;
    if (written) {
      unsavedMarked = true;
      markerRefresh = false;
    }
  }

  function clearMarker() {
    clearUnsavedMarker(scoped);
    unsavedMarked = false;
    markerRefresh = false;
  }

  /**
   * After a confirmed commit with nothing unsaved left: the confirmed state
   * was built after every journal of this page, so the journal is covered.
   */
  function onCommitConfirmed() {
    if (hasUnsaved()) return;
    if (unsavedMarked) clearMarker();
    const current = readEmergencyJournal(journalOptions);
    if (!current.ok || !current.record || current.record.scope !== recordScope()) return;
    const ownJournal =
      current.record.writerId === binding.writerId && current.record.fence === binding.fence;
    const covered = current.record.cells.every(([key, value]) => readConfirmed(key) === value);
    if (!covered && !ownJournal) return;
    // Bytes of a cell that is still protected were refused, not superseded:
    // they are kept, never removed with the journal (duty (c)).
    const refused = (current.record.protectedKeys || []).some(
      (key) => store.isProtected(key) && readConfirmed(key) !== journalValue(current.record, key),
    );
    if (covered || !refused) {
      clearEmergencyJournal({ ...journalOptions, expectedRaw: current.raw });
      return;
    }
    keepRefusedJournal(current.raw);
  }

  /**
   * After a switch of the document: the own journal of the document before holds input that no commit
   * took. It is kept and reported like at a start, so the slot is free for the document that is open.
   */
  function settleJournalOfOthers() {
    // Everything stored already, or the document is gone: the journal is removed without a notice.
    if (settleForeign?.().decision !== 'kept') return;
    const current = readEmergencyJournal(journalOptions);
    if (!current.ok || !current.record || current.raw === currentHeldJournal()) return;
    const reason = 'journal-scope-changed';
    const kept = quarantineEmergencyJournal({
      ...scoped,
      scopeKey: current.record.scope,
      raw: current.raw,
      reason,
    });
    if (kept.persisted) clearEmergencyJournal({ ...journalOptions, expectedRaw: current.raw });
    else holdJournalSlot(current.raw);
    addNotice({
      ...kept.entry,
      reason,
      persisted: kept.persisted,
      held: !kept.persisted,
      discardable: true,
    });
  }

  function journalValue(record, key) {
    return record.cells.find(([cellKey]) => cellKey === key)?.[1];
  }

  /** The own journal with refused protected bytes goes into the quarantine. */
  function keepRefusedJournal(raw) {
    const reason = 'journal-autosave-protected';
    const kept = quarantineEmergencyJournal({ ...scoped, scopeKey: recordScope(), raw, reason });
    if (kept.persisted) clearEmergencyJournal({ ...journalOptions, expectedRaw: raw });
    else holdJournalSlot(raw);
    addNotice({
      ...kept.entry,
      reason,
      persisted: kept.persisted,
      held: !kept.persisted,
      discardable: true,
    });
  }

  /**
   * After an early save or before the release: when no delta is left (the
   * analysis adapter may not have run its own commit yet), the marker of the
   * episode is removed, so the next start does not report a loss.
   */
  function clearMarkerIfNoDelta() {
    if (!unsavedMarked || pendingCommits()) return;
    let deltas;
    try {
      deltas = captureDeltas();
    } catch {
      return;
    }
    if (deltas.length) return;
    clearMarker();
  }

  /**
   * A submitted commit without an awaiting caller was refused (the refusal
   * itself is shown by persistence-error-ui). Its cells stay unsaved: leave
   * prompt, journal and marker cover them until a later commit confirmed
   * their keys.
   */
  function onSubmittedCommitFailure(_result, { cells = [], submissionSequence } = {}) {
    if (rehydrating) return;
    for (const cell of cells) {
      if (cell && typeof cell.key === 'string') {
        const sequence = Number.isSafeInteger(submissionSequence)
          ? submissionSequence
          : store.lifecycleProbe().submittedSequence;
        const previous = failedCells.get(cell.key);
        if ((confirmedCellSequences.get(cell.key) ?? 0) > sequence) continue;
        if (!previous || sequence >= previous.submissionSequence) {
          failedCells.set(cell.key, { value: cell.value ?? null, submissionSequence: sequence });
        }
      }
    }
    if (failedCells.size) markUnsaved();
  }

  function onVisibilityChange() {
    if (doc?.visibilityState === 'hidden') {
      // Early save of the deltas while the page is alive, journalled or not.
      const journal = writeJournal('hidden');
      void commitDeltas(journal)
        ?.then((result) => {
          if (result?.ok === true) clearMarkerIfNoDelta();
        })
        .catch(() => {});
      return;
    }
    if (doc?.visibilityState === 'visible') void binding.check();
  }

  function onBeforeRelease(event) {
    if (releasing) return;
    releasing = true;
    // Hand-over to another tab (single-writer-bootstrap): the page stays
    // open, so no reload hand-over of the writer identity is left behind,
    // and the boundary waits for the lifecycle commit (`waitUntil`).
    const handover = event?.detail?.reason === 'handover';
    const waitUntil =
      typeof event?.detail?.waitUntil === 'function' ? event.detail.waitUntil : null;
    let journal = null;
    try {
      journal = rehydrating ? null : writeJournal('release');
    } catch (error) {
      // The hand-over and the release below must happen in any case.
      lastJournal = { ok: false, reason: 'journal-failed', error, trigger: 'release' };
    }
    if (journal?.reason === 'journal-not-writer') keepNonWriterDeltas();
    else if (journal?.skipped === 'commits-locked') keepNonWriterDeltas('unsaved-commits-locked');
    // A closing page may never run the asynchronous release continuation.
    // Retire an already confirmed, delta-free episode before handing over;
    // pending commits and unsaved cells retain their marker below.
    clearMarkerIfNoDelta();
    if (!handover) {
      writeWriterHandoff({ scopeKey, writerId: binding.writerId, fence: binding.fence });
    }
    binding.beginRelease();
    // The lifecycle commit hands the lease over in its transaction; a
    // refused one releases it without a commit.
    const committing = commitDeltas(journal, { lifecycle: true });
    const handedOver = committing
      ? committing.then((result) => {
          if (result?.ok !== true) return binding.release();
          clearMarkerIfNoDelta();
          return result;
        })
      : store.whenIdle().then(() => {
          clearMarkerIfNoDelta();
          return binding.release();
        });
    void handedOver.catch(() => {});
    // The hand-over completes once the commit was confirmed (or refused and
    // the lease released) and no other commit is still running.
    waitUntil?.(handedOver.then(() => store.whenIdle()).catch(() => {}));
  }

  /**
   * A window without the writer cannot save: when it is left, its unsaved
   * deltas are kept in the journal quarantine and reported at the next start
   * (never written over the writer's state, never dropped silently).
   */
  function keepNonWriterDeltas(reason = 'unsaved-not-writer') {
    try {
      const cells = captureDeltas();
      if (cells.length) {
        lastJournal = {
          ...lastJournal,
          kept: keepUnsavedCells(cells, reason).persisted === true,
        };
      }
    } catch {
      // The leave prompt still covers the input.
    }
  }

  function onPageHide() {
    // Hosts without the single-writer event still journal on pagehide.
    onBeforeRelease();
  }

  function onPageShow(event) {
    // A restored page is reloaded by the single writer; nothing to resume.
    if (event?.persisted) releasing = true;
  }

  async function releaseWriter() {
    return binding.release();
  }

  /**
   * Portfolio: a confirmed delete removes the emergency journal,
   * its quarantine entries and the unsaved marker of the deleted document's
   * journal scope from this namespace. Another document's journal stays.
   */
  function discardJournalFor(scope) {
    const wanted = String(scope || '');
    if (!wanted) return { ok: false, reason: 'journal-scope-required' };
    let journalCleared = false;
    const current = readEmergencyJournal(journalOptions);
    if (current.ok && current.record?.scope === wanted) {
      journalCleared = clearEmergencyJournal({ ...journalOptions, expectedRaw: current.raw }).ok;
      if (heldJournalRaw === current.raw) heldJournalRaw = null;
    }
    const scopeOf = (entry) => {
      if (entry?.scope === wanted) return wanted;
      try {
        return JSON.parse(entry?.raw || 'null')?.scope ?? null;
      } catch {
        return null;
      }
    };
    const digests = readJournalQuarantine(journalOptions)
      .filter((entry) => entry.digest && scopeOf(entry) === wanted)
      .map((entry) => entry.digest);
    const discarded = digests.length
      ? discardJournalQuarantine(digests, journalOptions)
      : { ok: true, changed: false };
    if (unsavedMarked && !hasUnsaved()) clearMarker();
    return { ok: discarded.ok !== false, journalCleared, quarantined: digests.length };
  }

  /** Every current delta is held, with the same bytes, by `cells`. */
  function deltasCoveredBy(cells) {
    let current;
    try {
      current = captureDeltas();
    } catch {
      return false;
    }
    const journalled = new Map(cells);
    return current.every(([key, value]) => journalled.has(key) && journalled.get(key) === value);
  }

  function isUnsafeToLeave() {
    if (rehydrating) return false;
    // After the writer was released (freeze, pagehide) this page cannot save
    // any more; the reload that resumes it must not be blocked while the
    // journal of that release still holds every unsaved delta (or nothing
    // was unsaved then and nothing is now). Input after that journal, or any
    // other outcome, still prompts.
    if (releasing && lastJournal.trigger === 'release' && lastJournal.ok === true) {
      const covered =
        lastJournal.written === true
          ? lastJournal.record?.cells
          : lastJournal.skipped === 'clean' || lastJournal.skipped === 'no-delta'
            ? []
            : null;
      if (covered && deltasCoveredBy(covered)) return false;
    }
    return hasUnsaved();
  }

  /**
   * Asked before the page is left: true when nothing is unsaved or the emergency copy holds all of it.
   * Without room for that copy the browser has to ask, or the last input is lost without a word.
   */
  function keepBeforeLeaving() {
    if (!isUnsafeToLeave()) return true;
    try {
      writeJournal('before-unload');
    } catch {
      return false;
    }
    return lastJournal.ok === true;
  }

  function reloadNow() {
    rehydrating = true;
    return reloadAfterWorkingWindowHandoff();
  }

  /**
   * Keep the unsaved state as an emergency-journal quarantine entry, then
   * reload the stored state (stale store, foreign writer). Never silent: the
   * entry is reported after the reload. When it cannot be kept in browser
   * storage, the reload waits: the loss report offers the download first and
   * loads the stored state only when the user continues.
   */
  function reloadStoredState() {
    let cells = [];
    try {
      cells = captureDeltas();
    } catch {
      cells = [];
    }
    const memoryOnly = [];
    if (cells.length) {
      const kept = keepUnsavedCells(cells, 'rehydrated');
      if (!kept.persisted) {
        // Only in the memory of this window: closing the report without a
        // confirmed download asks first (the reload action goes with it).
        memoryOnly.push({
          ...kept.entry,
          reason: 'rehydrate-pending',
          persisted: false,
        });
      }
    }
    // Only this writer's own journal is taken along (the slot rule): the
    // journal of the active writer of another window stays in its slot for
    // that writer and the next start. A journal that cannot be moved into the
    // quarantine stays as well and is handled by the next start.
    const journal = readEmergencyJournal(journalOptions);
    const own =
      journal.ok &&
      journal.record?.scope === recordScope() &&
      journal.record.writerId === binding.writerId &&
      Number.isSafeInteger(binding.fence) &&
      journal.record.fence <= binding.fence;
    if (own) {
      const kept = quarantineEmergencyJournal({
        ...scoped,
        raw: journal.raw,
        reason: 'rehydrated',
      });
      if (kept.persisted) clearEmergencyJournal({ ...journalOptions, expectedRaw: journal.raw });
    }
    // The unsaved episode is kept (quarantine, or the download before the
    // reload): the next start must not report it as lost.
    if (!memoryOnly.length) {
      clearMarker();
      return reloadNow();
    }
    void import('./persistence-error-ui.js').then((ui) =>
      ui.showLossReport(memoryOnly, {
        continueAction: {
          key: 'reload-stored',
          label: ui.lifecycleCopy().reloadStoredAction,
          run: async () => {
            // Input that exists only here goes only after its download was
            // confirmed as saved, or after an explicit confirmation.
            const unsaved = memoryOnly.some((entry) => entry.downloaded !== true);
            if (unsaved && (await ui.confirmCloseMemoryCopies()) !== true) return false;
            clearMarker();
            return reloadNow();
          },
        },
      }),
    );
    return { ok: false, reason: 'rehydrate-download-pending' };
  }

  /**
   * Byte-exact copy of one cell into the quarantine cell of the document
   * (duty (a)). Idempotent per digest; resolves `ok` only after the commit
   * was confirmed. Never evicts an entry: a full quarantine cell or a copy
   * that does not fit the document bound resolves `ok: false` with
   * `memoryOnly: true` and the entry, which then exists only in memory.
   * The lifecycle is the only writer of the quarantine cell, and its copies
   * run one after another: each reads the cell after the previous commit
   * settled, so concurrent copies never start from the same old list.
   */
  function quarantineWorkingCell(key, reason) {
    const run = quarantineChain.then(() => copyIntoQuarantine(key, reason));
    quarantineChain = run.catch(() => {});
    return run;
  }

  async function copyIntoQuarantine(key, reason) {
    const cell = store.document.capture(key);
    if (!cell.ok) return { ok: false, reason: cell.reason || 'quarantine-read-failed' };
    if (cell.raw == null) return { ok: true, skipped: 'missing' };
    const digest = await canonicalHash({ raw: cell.raw });
    const existingCell = store.document.capture(WORKING_QUARANTINE_KEY);
    if (!existingCell.ok) return { ok: false, reason: existingCell.reason };
    const existing = parseQuarantine(existingCell.raw);
    // An unreadable quarantine cell is itself kept as an entry.
    const entries =
      existing === null
        ? [
            {
              key: WORKING_QUARANTINE_KEY,
              reason: 'quarantine-unreadable',
              at: new Date().toISOString(),
              digest: await canonicalHash({ raw: existingCell.raw }),
              raw: existingCell.raw,
            },
          ]
        : existing;
    const known = entries.find((entry) => entry.digest === digest && entry.key === key);
    if (known) return { ok: true, entry: known, alreadyQuarantined: true };
    const entry = {
      key,
      reason: String(reason || 'unreadable'),
      at: new Date().toISOString(),
      digest,
      raw: cell.raw,
    };
    if (entries.length >= WORKING_QUARANTINE_MAX_ENTRIES) {
      return { ok: false, reason: 'quarantine-full', memoryOnly: true, entry };
    }
    const result = await store.commit([
      { key: WORKING_QUARANTINE_KEY, value: JSON.stringify([...entries, entry]) },
    ]);
    if (result.ok) return { ok: true, entry };
    if (result.reason === 'document-too-large') {
      return { ok: false, reason: 'quarantine-too-large', memoryOnly: true, entry, result };
    }
    return { ok: false, reason: result.reason, result };
  }

  /** One memory notice object per copy: the report holds this very object. */
  function autosaveMemoryEntry(entry) {
    if (autosaveMemoryNotice?.digest !== entry.digest) {
      autosaveMemoryNotice = {
        ...entry,
        reason: 'autosave-quarantine-memory',
        persisted: false,
        retained: true,
      };
    }
    return autosaveMemoryNotice;
  }

  /**
   * Duties (a), (c), (d): quarantine the autosave cell before it is replaced.
   * Bytes whose replacement the user already allowed are not protected
   * again (a later read-modify-write on the still unreadable base must not
   * take the confirmed release back). A copy that could not be stored keeps
   * the cell protected and is offered for download with the release, also
   * after a failed or thrown copy, so the protection never ends up without
   * a way out.
   */
  function quarantineAutosave(reason) {
    if (autosaveProtection?.pending) return autosaveProtection.promise;
    const current = store.document.capture(AUTOSAVE_KEY);
    const raw = current.ok && typeof current.raw === 'string' ? current.raw : null;
    if (raw !== null && releasedAutosaveRaws.has(raw)) {
      return Promise.resolve({
        ok: true,
        released: true,
        entry: { key: AUTOSAVE_KEY, raw },
      });
    }
    // Protected from the start of the copy until it is confirmed.
    protectAutosave();
    const fallbackEntry = () =>
      raw === null
        ? null
        : {
            key: AUTOSAVE_KEY,
            reason: String(reason || 'unreadable'),
            at: new Date().toISOString(),
            digest: canonicalHashSync({ raw }),
            raw,
          };
    const settle = (result) => {
      const kept = result.ok === true;
      const entry = kept ? result.entry : result.entry || fallbackEntry();
      autosaveProtection = {
        pending: false,
        ok: kept,
        memoryOnly: !kept && Boolean(entry),
        result,
      };
      if (kept) {
        unprotectAutosave();
        if (entry && !result.alreadyQuarantined) {
          addNotice({ ...entry, reason: 'autosave-quarantined', persisted: true });
        }
      } else if (entry) {
        // The bytes stay in the protected cell until the release; shown again
        // when an earlier report with it was already closed.
        addNotice(autosaveMemoryEntry(entry), { again: true });
      }
      return result;
    };
    const promise = quarantineWorkingCell(AUTOSAVE_KEY, reason).then(settle, (error) =>
      settle({ ok: false, reason: 'quarantine-failed', error }),
    );
    autosaveProtection = { pending: true, ok: false, promise };
    return promise;
  }

  function autosaveWriteAllowed() {
    return (
      (!autosaveProtection || autosaveProtection.ok === true) &&
      !store.isProtected(AUTOSAVE_KEY)
    );
  }

  /**
   * Duty (c) for a copy that exists only in memory: the protection ends only
   * when the user, after the download was offered, confirms the replacement.
   * Resolves false (the report keeps the action) when the user cancels.
   */
  async function confirmAutosaveRelease() {
    if (autosaveProtection?.pending) await autosaveProtection.promise;
    if (!autosaveProtection?.memoryOnly || autosaveProtection.ok === true) return true;
    if ((await confirmMemoryCopyRelease(autosaveMemoryNotice, { kind: 'autosave' })) !== true) {
      return false;
    }
    autosaveProtection = { pending: false, ok: true, released: true };
    if (typeof autosaveMemoryNotice?.raw === 'string') {
      releasedAutosaveRaws.add(autosaveMemoryNotice.raw);
    }
    unprotectAutosave();
    // From here the downloaded file may be the only copy of those bytes.
    if (autosaveMemoryNotice) autosaveMemoryNotice.retained = false;
    if (source()?.hasPending?.()) void source().flush?.('autosave-protection-released');
    return true;
  }

  /**
   * Ask before a cell whose copy exists only in memory (`entry`, the
   * loss-report entry of that copy) is replaced. Without a download confirmed
   * as saved the dialog says that no saved copy exists. Resolves true to
   * allow it.
   */
  async function confirmMemoryCopyRelease(entry, { kind = 'autosave' } = {}) {
    const ui = await import('./persistence-error-ui.js');
    return ui.confirmMemoryCopyRelease({ kind, downloaded: entry?.downloaded === true });
  }

  /**
   * Queue a loss-report entry; an entry with a digest is shown once.
   * `again` shows it once more when it is not queued (a report that
   * held it was closed, the situation recurred).
   */
  function addNotice(entry, { again = false } = {}) {
    if (!entry) return;
    if (entry.digest) {
      if (noticeDigests.has(entry.digest) && !(again && !queuedNotices.includes(entry))) return;
      noticeDigests.add(entry.digest);
    }
    queuedNotices.push(entry);
    if (noticesShown) void showNotices();
  }

  /**
   * Journal quarantine entries the user explicitly discarded (after a
   * confirmation) are removed; "remind me later" keeps them.
   */
  function discardShown(entries, { discard = false } = {}) {
    if (!discard) return;
    for (const entry of entries) {
      if (entry.held === true) releaseHeldJournal(entry.raw);
      if (entry.quarantineCell === true) releaseUnreadableQuarantine(entry.raw);
    }
    const digests = entries
      .filter((entry) => entry.discardable === true && entry.digest)
      .map((entry) => entry.digest);
    if (digests.length) discardJournalQuarantine(digests, journalOptions);
  }

  /** The unreadable journal quarantine was saved (confirmed) or discarded. */
  function releaseUnreadableQuarantine(raw) {
    clearUnreadableJournalQuarantine({ ...journalOptions, expectedRaw: raw });
  }

  /**
   * An unreadable journal quarantine cell is reported with its bytes; until
   * its download was confirmed as saved or it was discarded, no quarantine
   * write replaces it (every new copy is held or offered in memory).
   */
  function unreadableQuarantineEntry() {
    const unreadable = readUnreadableJournalQuarantine(journalOptions);
    if (!unreadable) return [];
    return [
      {
        reason: 'journal-quarantine-unreadable',
        at: null,
        digest: unreadable.digest,
        raw: unreadable.raw,
        persisted: true,
        confirmSave: true,
        discardable: true,
        quarantineCell: true,
      },
    ];
  }

  async function showNotices() {
    noticesShown = true;
    const stored = [
      ...unreadableQuarantineEntry(),
      ...readJournalQuarantine(journalOptions).map((entry) => ({
        ...entry,
        persisted: true,
        discardable: true,
      })),
    ].filter((entry) => entry.digest && !noticeDigests.has(entry.digest));
    for (const entry of stored) noticeDigests.add(entry.digest);
    const entries = [...queuedNotices.splice(0), ...stored];
    if (!entries.length) return;
    const ui = await import('./persistence-error-ui.js');
    // A copy still in progress (a second start-up trigger) decides whether
    // the release is offered; never decide on its pending state.
    if (autosaveProtection?.pending) await autosaveProtection.promise;
    const release =
      autosaveProtection?.memoryOnly === true &&
      autosaveProtection.ok !== true &&
      entries.some((entry) => entry.reason === 'autosave-quarantine-memory');
    await ui.showLossReport(entries, {
      onClose: discardShown,
      onDownload: (entry) => {
        if (entry?.held === true) releaseHeldJournal(entry.raw);
        if (entry?.quarantineCell === true) releaseUnreadableQuarantine(entry.raw);
      },
      ...(release
        ? {
            continueAction: {
              key: 'autosave-release',
              label: ui.lifecycleCopy().autosaveReleaseAction,
              run: confirmAutosaveRelease,
            },
          }
        : {}),
    });
  }

  const controller = Object.freeze({
    writeJournal,
    markUnsaved,
    onCommitConfirmed,
    onSubmittedCommitFailure,
    releaseWriter,
    isUnsafeToLeave,
    keepBeforeLeaving,
    reloadStoredState,
    quarantineAutosave,
    quarantineWorkingCell,
    autosaveWriteAllowed,
    confirmAutosaveRelease,
    confirmMemoryCopyRelease,
    holdJournalSlot,
    addNotice,
    showNotices,
    discardJournalFor,
    settleJournalOfOthers,
    recordScope,
    get lastJournal() {
      return lastJournal;
    },
    get binding() {
      return binding;
    },
    /** Count only; no assessment contents exposed by the boot diagnostics. */
    get pendingCommits() {
      return store.lifecycleProbe().pendingCommits;
    },
    /** A journal the start could not quarantine still holds the slot. */
    get journalSlotHeld() {
      return currentHeldJournal() !== null;
    },
    /** Keys of refused submitted cells that are still unsaved (diagnostics). */
    get unsavedSubmittedKeys() {
      return pendingFailedCells().map(([key]) => key);
    },
  });

  function install() {
    // Called directly before the writer is released; the event below reaches the same handler, which
    // runs once per release.
    onWriterRelease(onBeforeRelease);
    if (target?.addEventListener) {
      target.addEventListener('rkf:single-writer-before-release', onBeforeRelease);
      target.addEventListener('pagehide', onPageHide, { capture: true });
      target.addEventListener('pageshow', onPageShow, { capture: true });
    }
    doc?.addEventListener?.('visibilitychange', onVisibilityChange, { capture: true });
    doc?.addEventListener?.('riskfant:application-visible', () => void showNotices(), { once: true });
    installAssessmentLifecycle(controller);
    return controller;
  }

  return { controller, install };
}
