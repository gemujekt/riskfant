/**
 * @file data/evidence/state-shape.js
 * @module data/evidence/state-shape
 *
 * Pure, deterministic state-shape helpers for EVIDENCE references attached to the
 * EU AI Act Annex IV points (1..9). Evidence links the readiness/scaffold report to
 * the real external artifacts that carry the substance Annex IV requires (test
 * reports, data sheets, architecture, conformity files, declaration of conformity).
 *
 * DESIGN:
 *   - REFERENCE, never embed: an evidence entry is a pointer (URI / path / GRC id)
 *     plus an optional integrity hash, a kind and a human label. The actual file
 *     stays in the provider's DMS/GRC; the hash allows out-of-band verification.
 *     This keeps the single-file export small and never leaks confidential content.
 *   - Bound to the Annex IV POINT (1..9) - the stable, user-meaningful export unit.
 *   - Pure: no DOM, no window, no Date/random, no I/O. Normalizers never mutate
 *     their input and always return a complete, type-correct value (coercion over
 *     rejection), so a hostile or outdated blob degrades safely instead of throwing.
 *
 * Slice shape:  { "<point>": { refs: EvidenceRef[] }, ... }  for point in "1".."9".
 * EvidenceRef:  { id, kind, label, reference, hash }  (hash optional, '' when none)
 */

/** The Annex IV points evidence can attach to (stable export units). */
export const EVIDENCE_POINTS = Object.freeze(['1', '2', '3', '4', '5', '6', '7', '8', '9']);

/** Recognised evidence kinds (map to the kinds of Annex IV content). */
export const EVIDENCE_KINDS = Object.freeze([
  'test-report', // accuracy / robustness / cybersecurity test results (Art. 15)
  'data-sheet', // training / validation / test data datasheets (Art. 10)
  'architecture', // system architecture / algorithm description
  'risk-management', // risk management system documentation (Art. 9)
  'oversight', // human oversight measures (Art. 14)
  'conformity', // conformity assessment file (Art. 43)
  'declaration', // EU declaration of conformity (Art. 47)
  'standard', // applied harmonised standards
  'change-log', // lifecycle change log
  'other',
]);

/** The deployer-dossier sections evidence can attach to. */
export const EVIDENCE_DOSSIER_SECTIONS = Object.freeze([
  'context',
  'literacy',
  'operation',
  'fria',
  'transparency',
]);

/** Anchor helpers: a unified key space shared by both export artifacts. */
export function annexAnchor(point) {
  return `annex:${point}`;
}
export function dossierAnchor(sectionKey) {
  return `dossier:${sectionKey}`;
}

const KIND_SET = new Set(EVIDENCE_KINDS);
const POINT_SET = new Set(EVIDENCE_POINTS);
const DOSSIER_SET = new Set(EVIDENCE_DOSSIER_SECTIONS);
/** Every valid anchor: annex:1..9 plus dossier:<sectionKey>. */
export const EVIDENCE_ANCHORS = Object.freeze([
  ...EVIDENCE_POINTS.map(annexAnchor),
  ...EVIDENCE_DOSSIER_SECTIONS.map(dossierAnchor),
]);
const ANCHOR_SET = new Set(EVIDENCE_ANCHORS);

/** Trim a value to a string, coercing non-strings to ''. */
function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * Normalize an anchor to its canonical form, or '' if invalid. Accepts a full
 * anchor ("annex:4" / "dossier:operation") AND - for the v1 bare-point slice -
 * a bare point ("4" or 4), which migrates to "annex:4".
 * @param {string|number} anchor
 */
export function normalizeEvidenceAnchor(anchor) {
  const key = typeof anchor === 'number' ? String(anchor) : str(anchor);
  if (POINT_SET.has(key)) return annexAnchor(key); // v1 bare point -> annex:N
  if (ANCHOR_SET.has(key)) return key;
  // tolerate "annex:N" / "dossier:<key>" whose tail is valid even if not pre-listed
  const [scope, tail] = key.split(':');
  if (scope === 'annex' && POINT_SET.has(tail)) return key;
  if (scope === 'dossier' && DOSSIER_SET.has(tail)) return key;
  return '';
}

/**
 * Normalize one evidence reference. Defensive: returns null only when there is no
 * usable reference at all (a ref without a target is meaningless and is dropped).
 * @param {object} raw
 * @returns {{id:string,kind:string,label:string,reference:string,hash:string}|null}
 */
export function normalizeEvidenceRef(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const reference = str(r.reference) || str(r.uri) || str(r.ref);
  if (!reference) return null;
  const kindRaw = str(r.kind);
  return {
    id: str(r.id),
    kind: KIND_SET.has(kindRaw) ? kindRaw : 'other',
    label: str(r.label),
    reference,
    hash: str(r.hash),
  };
}

/** A blank evidence entry for one point. */
export function blankEvidenceEntry() {
  return { refs: [] };
}

/** Normalize one point's entry to { refs: EvidenceRef[] }, dropping unusable refs. */
export function normalizeEvidenceEntry(raw) {
  const refsIn = raw && Array.isArray(raw.refs) ? raw.refs : [];
  const refs = refsIn.map(normalizeEvidenceRef).filter(Boolean);
  return { refs };
}

/**
 * Normalize a whole evidence slice to canonical anchor keys, migrating v1
 * bare-point keys ("4" -> "annex:4"), dropping unusable refs and empty anchors.
 * @param {object} raw
 * @returns {object} { "<anchor>": { refs: [...] } }
 */
export function normalizeEvidenceSlice(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  for (const key of Object.keys(src)) {
    const anchor = normalizeEvidenceAnchor(key);
    if (!anchor) continue;
    const entry = normalizeEvidenceEntry(src[key]);
    if (entry.refs.length === 0) continue;
    // Merge if two v1 keys map to the same anchor (defensive).
    const existing = out[anchor] ? out[anchor].refs : [];
    out[anchor] = { refs: existing.concat(entry.refs) };
  }
  return out;
}

/** Pure reader: the normalized refs for one anchor ("annex:4" / "dossier:operation"). */
export function evidenceRefsForAnchor(slice, anchor) {
  const key = normalizeEvidenceAnchor(anchor);
  if (!key) return [];
  return normalizeEvidenceSlice(slice)[key]?.refs ?? [];
}

/** Reader by Annex IV point (1..9), via the annex: anchor. */
export function evidenceRefsForPoint(slice, point) {
  return evidenceRefsForAnchor(
    slice,
    annexAnchor(typeof point === 'number' ? String(point) : str(point)),
  );
}

/**
 * Pure writer: return a NEW slice with `ref` appended to `anchor` (a full anchor or
 * a v1 bare point). Never mutates the input. An unusable ref is ignored.
 */
export function addEvidenceRef(slice, anchor, ref) {
  const key = normalizeEvidenceAnchor(anchor);
  const normalized = normalizeEvidenceRef(ref);
  if (!key || !normalized) return normalizeEvidenceSlice(slice);
  const next = normalizeEvidenceSlice(slice);
  const refs = next[key] ? next[key].refs.slice() : [];
  refs.push(normalized);
  next[key] = { refs };
  return next;
}

/** Pure writer: return a NEW slice with the ref `id` removed from `anchor`. */
export function removeEvidenceRef(slice, anchor, id) {
  const key = normalizeEvidenceAnchor(anchor);
  const next = normalizeEvidenceSlice(slice);
  if (!key || !next[key]) return next;
  const wantId = str(id);
  const refs = next[key].refs.filter((r) => r.id !== wantId);
  if (refs.length > 0) next[key] = { refs };
  else delete next[key];
  return next;
}

/** Total ref count across all anchors (for readiness/summary). */
export function evidenceRefCount(slice) {
  const norm = normalizeEvidenceSlice(slice);
  return Object.values(norm).reduce((n, e) => n + e.refs.length, 0);
}

/**
 * VERIFIABILITY of a single reference. The offline SPA cannot resolve a
 * URI / GRC id LIVE (strict delivery CSP, no egress), so "verified = live
 * resolution" is not reachable here. The honestly reachable bar is HASH PINNING:
 * a reference that carries a complete, supported digest can be verified out-of-band
 * against the pinned artifact. Only a syntactically valid hash-pinned reference therefore counts as
 * substantiating evidence; a reference-only entry (no hash) is a CLAIM that is not
 * yet verifiable and must be reported as such, never counted as a backed nachweis.
 * @param {object} ref a normalized or raw evidence ref
 * @returns {boolean}
 */
export function isHashPinned(ref) {
  if (!ref || typeof ref !== 'object') return false;
  const raw = str(ref.hash);
  const match = raw.match(/^(?:(sha(?:1|256|384|512))\s*:\s*)?([0-9a-f]+)$/i);
  if (!match) return false;
  const algorithm = (match[1] || 'sha256').toLowerCase();
  const expectedHexLength = { sha1: 40, sha256: 64, sha384: 96, sha512: 128 }[algorithm];
  return match[2].length === expectedHexLength;
}

/** Count of HASH-PINNED (verifiable) refs across all anchors (backed evidence). */
export function evidenceBackedCount(slice) {
  const norm = normalizeEvidenceSlice(slice);
  return Object.values(norm).reduce((n, e) => n + e.refs.filter(isHashPinned).length, 0);
}

/**
 * Count of REFERENCED-ONLY refs across all anchors: a target is named but no
 * integrity hash pins it, so the claim cannot be verified out-of-band. Reported
 * separately as "claimed, unverified" and never folded into the backed count.
 */
export function evidenceReferencedOnlyCount(slice) {
  const norm = normalizeEvidenceSlice(slice);
  return Object.values(norm).reduce((n, e) => n + e.refs.filter((r) => !isHashPinned(r)).length, 0);
}
