/**
 * @file src/portfolio/portfolio-working-journal.js
 * @module portfolio/portfolio-working-journal
 *
 * Emergency journal of the portfolio on the repository: the journal of the
 * lifecycle belongs to the document of the active project. Its record scope
 * names the repository scope and the document (`<scope>#document:<id>`);
 * hand-over and unsaved marker stay on the repository scope. Loaded by the
 * portfolio working boot.
 */

import {
  clearEmergencyJournal,
  readEmergencyJournal,
} from '../core/persistence/emergency-journal.js';
import { readRepositoryProjectSnapshot, repositoryProjects } from './portfolio-repository-store.js';

const DOCUMENT_SCOPE_SEPARATOR = '#document:';

/** Journal scope of one project document of a portfolio scope. */
export function portfolioJournalScope(scopeKey, documentId) {
  return `${scopeKey}${DOCUMENT_SCOPE_SEPARATOR}${documentId ?? ''}`;
}

/** Project id a portfolio journal scope names, or null (another scope). */
export function portfolioJournalDocument(scopeKey, journalScope) {
  const prefix = `${scopeKey}${DOCUMENT_SCOPE_SEPARATOR}`;
  if (typeof journalScope !== 'string' || !journalScope.startsWith(prefix)) return null;
  return journalScope.slice(prefix.length) || null;
}

/**
 * A journal written for another project's document is never replayed into
 * the active one. It is removed when that document's confirmed head holds
 * every journal cell (the early save or a later commit landed) or when the
 * project no longer exists (deleted); otherwise the reconciliation of
 * the start keeps it in the quarantine and reports it. Returns the decision.
 */
export function settleForeignDocumentJournal({
  scopeKey,
  activeScope,
  keys,
  storage,
  readSnapshot = readRepositoryProjectSnapshot,
  projects = repositoryProjects,
}) {
  const options = { keys, ...(storage ? { storage } : {}) };
  const current = readEmergencyJournal(options);
  if (!current.ok || !current.record) return { decision: 'none' };
  const scope = current.record.scope;
  if (scope === activeScope) return { decision: 'active-document' };
  const documentId = portfolioJournalDocument(scopeKey, scope);
  if (!documentId) return { decision: 'other-scope' };
  const read = readSnapshot(documentId);
  if (read?.ok === true && read.present === false) {
    const listed = (projects() || []).some((project) => project?.id === documentId);
    if (listed) return { decision: 'kept', documentId };
    clearEmergencyJournal({ ...options, expectedRaw: current.raw });
    return { decision: 'document-deleted', documentId };
  }
  if (read?.ok !== true) return { decision: 'kept', documentId, cause: read?.reason };
  const snapshot = read.snapshot || {};
  const covered = current.record.cells.every(([key, value]) =>
    value === null ? !Object.hasOwn(snapshot, key) : snapshot[key] === value,
  );
  if (!covered) return { decision: 'kept', documentId };
  clearEmergencyJournal({ ...options, expectedRaw: current.raw });
  return { decision: 'covered', documentId };
}
