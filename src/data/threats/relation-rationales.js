/**
 * Runtime rationales of threat-to-threat relations for Step 2 ("Related
 * threats"). Reads the slim generated sidecar threat-relation-rationales.json
 * (DE/EN rationale per stored catalogue relation); the review source
 * threat-relation-notes.json stays out of the bundle.
 *
 * A reverse reading (e.g. "Has specialization") reuses the rationale of the
 * stored edge it comes from.
 */
import sidecar from './threat-relation-rationales.json' with { type: 'json' };

const TEXTS = Array.isArray(sidecar?.texts) ? sidecar.texts : [];
const EDGES = sidecar?.edges && typeof sidecar.edges === 'object' ? sidecar.edges : {};

/**
 * Rationale of a stored edge `sourceId -type-> targetId` in the requested
 * language, falling back to the other language. Empty string when none.
 */
export function threatRelationRationale(storedEdge, language = 'de') {
  if (!storedEdge) return '';
  const key = `${storedEdge.sourceId}|${storedEdge.type}|${storedEdge.targetId}`;
  const text = TEXTS[EDGES[key]];
  if (!text) return '';
  const primary = language === 'en' ? text.en : text.de;
  const fallback = language === 'en' ? text.de : text.en;
  return String(primary || fallback || '').trim();
}

/** Number of stored edges with a rationale (tests and diagnostics). */
export function threatRelationRationaleCount() {
  return Object.keys(EDGES).length;
}
