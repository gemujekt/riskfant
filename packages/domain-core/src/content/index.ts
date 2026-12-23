/**
 * @file content/index.ts
 *
 * Content-pack types + loader contract + LAZY default-pack builders.
 *
 * A content pack is a versioned, injectable data bundle (regulatory facts,
 * threat catalog, controls, risk-model descriptor). The core consumes packs via
 * the {@link ContentPackPort}; it never imports raw data files itself.
 *
 * IMPORTANT — tree-shaking: there is NO eager top-level data
 * load here. Default packs are built lazily through explicit builder functions
 * that the adapter (SPA/backend) calls with the data it already owns. This keeps
 * the re-export bridges side-effect-free (`sideEffects:false`) so no content is
 * pulled into bundles that do not use it.
 */

import type {
  ContentPack,
  ContentPackKind,
  ContentPackPort,
} from '../ports/index.js';

export type { ContentPack, ContentPackKind, ContentPackPort };

/**
 * Builds a {@link ContentPack} from an already-loaded payload. The adapter owns
 * the raw data (catalog.json, OBLIGATIONS_CATALOG, descriptor, …) and the
 * versioning metadata (from MANIFEST.json / norm-calendar); this helper just
 * wraps it in the canonical pack envelope. No I/O, no eager import.
 *
 * @param meta pack identity + versioning (packId, kind, schemaVersion, version)
 * @param data the validated, kind-specific payload
 */
export function buildContentPack(
  meta: Omit<ContentPack, 'data'>,
  data: unknown,
): ContentPack {
  return {
    packId: meta.packId,
    kind: meta.kind,
    schemaVersion: meta.schemaVersion,
    version: meta.version,
    data,
  };
}

/**
 * Minimal in-memory {@link ContentPackPort} over a fixed set of packs. The
 * adapter constructs this once with the packs it has built; the core reads from
 * it. Throws on an unknown kind so a missing pack fails loud rather than
 * silently returning stale data.
 *
 * @param packs the packs to serve, keyed implicitly by their `kind`
 */
export function createContentPackPort(packs: ContentPack[]): ContentPackPort {
  const byKind = new Map<ContentPackKind, ContentPack>();
  for (const pack of packs) {
    byKind.set(pack.kind, pack);
  }
  return {
    get(kind: ContentPackKind): ContentPack {
      const pack = byKind.get(kind);
      if (!pack) {
        throw new Error(`[domain-core] no content pack registered for kind "${kind}"`);
      }
      return pack;
    },
  };
}
