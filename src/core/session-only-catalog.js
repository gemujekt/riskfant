// Session-only threat catalog. With customThreatCatalog: 'transient' an own catalog is
// imported for the session only. The reference identifies it as long as it is the active
// catalog; every other activation (restore, default, a later import) replaces it.
//
// Rule: a session-only catalog never reaches a stored state. Storage writers, recovery copies and the
// project file read storedCatalog() and keep the evaluations of the session catalog's own threats out
// (core/analysis-state-adapter.js buildAutosaveBlob). Reports of the open session use the session
// catalog as shown.
import { getCatalog, getDefaultCatalog } from '../data/threats/index.js';

let sessionOnlyCatalog = null;

/** Mark the given catalog as session-only (sessionOnly true) or clear the mark. */
export function markSessionOnlyCatalog(catalog, sessionOnly) {
  sessionOnlyCatalog = sessionOnly && catalog ? catalog : null;
}

/** True while the active catalog was imported for this session only (never stored). */
export function isSessionOnlyCatalogActive() {
  return sessionOnlyCatalog !== null && getCatalog() === sessionOnlyCatalog;
}

/** The catalog a stored state refers to: the shipped default while a session-only catalog is active. */
export function storedCatalog() {
  return isSessionOnlyCatalogActive() ? getDefaultCatalog() : getCatalog();
}
