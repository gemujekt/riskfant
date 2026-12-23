/**
 * @file data/content-version.js
 * @module data/content-version
 *
 * Content-version pin: composes the content/rule-set version an assessment was
 * created against from the existing version markers. Every persisted assessment
 * is thereby bound to its content state (audit integrity and content-aware
 * freshness): when the catalogue, the risk model or the source registry evolves,
 * it stays visible which state was assessed, instead of silently recomputing
 * results against whatever content is current.
 *
 * Pure module (no DOM or state dependency), reusable for persistence (autosave
 * blob) and export.
 */
import { CONTENT_SOURCES_VERSION } from './content-sources.js';
import { regulatoryContentReleaseSnapshot } from './regulatory-content-release.js';

/** FNV-1a (32-bit) hex: stable, compact fingerprint over the composition. */
export function fnv1aHex(str) {
  let h = 0x811c9dc5;
  const s = String(str);
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i) & 0xff;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Composes the content-version pin. `sources` (CONTENT_SOURCES_VERSION) is the
 * umbrella marker and the practical EU AI Act / GDPR proxy (these carry no
 * version constant of their own); catalogue and risk model are explicit. The
 * fingerprint makes pins comparable (content-aware freshness / delta).
 *
 * @param {{ catalogId?: string, id?: string, version?: string }} [catalog]
 * @param {{ id?: string, schemaVersion?: string, canonicalHash?: string }} [riskModel]
 * @returns {{ sources: string, catalog: {id: string|null, version: string|null}, riskModel: {id: string|null, schemaVersion: string|null, canonicalHash: string|null}, contentPacks: object, fingerprint: string }}
 */
export function composeContentVersion(catalog = {}, riskModel = {}) {
  const cat = catalog || {};
  const rm = riskModel || {};
  const parts = {
    sources: CONTENT_SOURCES_VERSION,
    catalog: { id: cat.catalogId || cat.id || null, version: cat.version || null },
    riskModel: {
      id: rm.id || null,
      schemaVersion: rm.schemaVersion || null,
      canonicalHash: rm.canonicalHash || null,
    },
    contentPacks: regulatoryContentReleaseSnapshot(),
  };
  return { ...parts, fingerprint: fnv1aHex(JSON.stringify(parts)) };
}
