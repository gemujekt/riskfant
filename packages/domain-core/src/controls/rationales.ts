/**
 * @file controls/rationales.ts — productizable mapping rationales.
 *
 * {@link buildMappingRationales} yields derived rationale rows with
 * `reviewStatus: 'needs-framework-review'` and empty reviewer fields — a seed,
 * not a curated relation. This module turns that seed into editable, persistable
 * relationships: a curator overrides `rationale` / `confidence` / `reviewStatus`
 * / `reviewer`, and the review status moves `needs-framework-review → reviewed`.
 *
 * The derivation stays the single source for the DEFAULT content; only the
 * OVERRIDE (the curated delta) is persisted by the adapter. This module is the
 * pure merge: derived seed + override →
 * effective rationale. It holds no state and reads no SPA data.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { getCatalog } from '../threats/catalog-queries.js';
import { buildMappingRationales } from '../threats/audit-model.js';

/** Curation confidence levels (contract `control-graph.v1` edge `confidence`). */
export type RationaleConfidence = 'high' | 'medium' | 'needs-review' | 'low';

/** A bilingual rationale text. */
export interface RationaleText {
  de?: string;
  en?: string;
}

/** A curator override for one mapping rationale, keyed by `mappingId`. */
export interface MappingRationaleOverride {
  mappingId: string;
  rationale?: RationaleText;
  confidence?: RationaleConfidence;
  reviewStatus?: string;
  reviewer?: string;
  reviewedAt?: string;
  sourceRef?: string;
}

/** The effective (seed + override) rationale for one mapping. */
export interface EffectiveMappingRationale {
  mappingId: string;
  threatId: string;
  frameworkId: string;
  clause: string;
  controlId: string;
  rationale: string | RationaleText;
  confidence: string;
  reviewStatus: string;
  reviewer: string;
  reviewedAt: string;
  sourceRef: string;
  /** True when a curator override changed the seed (provenance for the graph). */
  curated: boolean;
}

/** Options for {@link buildEffectiveMappingRationales}. */
export interface BuildRationalesOptions {
  language?: 'de' | 'en';
  translate?: (key: string) => string;
  /** Curator overrides keyed by `mappingId`, or an array of overrides. */
  overrides?: Record<string, MappingRationaleOverride> | MappingRationaleOverride[];
}

function overridesByMappingId(
  overrides: BuildRationalesOptions['overrides'],
): Map<string, MappingRationaleOverride> {
  const map = new Map<string, MappingRationaleOverride>();
  if (!overrides) return map;
  const list = Array.isArray(overrides) ? overrides : Object.values(overrides);
  for (const ov of list) {
    if (ov && typeof ov.mappingId === 'string') map.set(ov.mappingId, ov);
  }
  return map;
}

/**
 * Build the effective mapping rationales: the derived seed for every catalogue
 * mapping, with any curator override merged in. An override that sets a non-empty
 * field replaces the seed value for that field; a `reviewStatus` of `reviewed`
 * (or any override with a `reviewer`) flips `curated` to true.
 *
 * @param catalog the threat catalogue (active catalogue default)
 * @param options `{ language, translate, overrides }`
 */
export function buildEffectiveMappingRationales(
  catalog: any = getCatalog(),
  options: BuildRationalesOptions = {},
): EffectiveMappingRationale[] {
  const language = options.language === 'de' ? 'de' : 'en';
  const seeds = buildMappingRationales(catalog, { language, translate: options.translate });
  const overrides = overridesByMappingId(options.overrides);

  return seeds.map((seed: any) => {
    const ov = overrides.get(seed.mappingId);
    const curated = Boolean(ov && (ov.reviewer || ov.reviewStatus === 'reviewed' || ov.rationale || ov.confidence));
    return {
      mappingId: seed.mappingId,
      threatId: seed.threatId,
      frameworkId: seed.frameworkId,
      clause: seed.clause,
      controlId: seed.controlId,
      rationale: ov?.rationale ?? seed.rationale,
      confidence: ov?.confidence ?? seed.confidence,
      reviewStatus: ov?.reviewStatus ?? seed.reviewStatus,
      reviewer: ov?.reviewer ?? seed.reviewer ?? '',
      reviewedAt: ov?.reviewedAt ?? seed.reviewedAt ?? '',
      sourceRef: ov?.sourceRef ?? seed.sourceRef ?? '',
      curated,
    };
  });
}
