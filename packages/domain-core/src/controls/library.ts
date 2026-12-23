/**
 * @file controls/library.ts — Control-Library derivation.
 *
 * Promotes the embedded `recommendedMitigations` of the threat catalogue to a
 * standalone, machine-readable, versioned Control entity (contract
 * `control.v1`). The library is DERIVED deterministically from the active
 * catalogue via {@link buildMitigationControls}; it is not a second source of
 * truth. User edits and curation live in an overlay persisted by the adapter,
 * never duplicated here.
 *
 * Each derived control carries DE+EN `localizedText` so the entity is renderable
 * in either report language without a re-derivation: the builder derives the
 * mitigation rows in BOTH languages once and zips matching fields into
 * `{ de, en }`. Field names map 1:1 onto the `control.v1` schema.
 *
 * Stable control IDs: the canonical control id IS the existing
 * `mitigationId` (`<threatId>.mit.<n>` or the mitigation's own id), which
 * `PlannedMitigationItem.controlId` references — so the library is the
 * resolution target for assessment mitigations.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { getCatalog } from '../threats/catalog-queries.js';
import { buildMitigationControls } from '../threats/audit-model.js';

/** Contract version of the canonical Control entity (contracts/control.v1). */
export const CONTROL_SCHEMA_VERSION = 'control.v1';

/**
 * Bilingual text (mirrors catalog.schema.json `localizedText`). Both languages
 * are required on a control entity (DE/EN parity); named distinctly from the
 * risk-model `LocalizedText` (optional fields) to avoid a facade collision.
 */
export interface ControlLocalizedText {
  de: string;
  en: string;
}

/** A canonical Control entity per contracts/control.v1.schema.json. */
export interface Control {
  schemaVersion: 'control.v1';
  id: string;
  title: ControlLocalizedText;
  controlObjective: ControlLocalizedText;
  applicabilityCondition?: ControlLocalizedText;
  implementationSteps?: ControlLocalizedText[];
  testProcedure?: ControlLocalizedText;
  evidenceType: string;
  evidenceExample?: ControlLocalizedText;
  ownerRole: string;
  frequency?: string;
  residualRiskCriterion?: ControlLocalizedText;
  controlStrength?: 'preventive' | 'detective';
  maturityLevel?: string;
  reviewStatus?: string;
  sourceThreatIds?: string[];
  mappings?: Record<string, unknown>;
  version?: string;
  provenance?: Record<string, unknown>;
  /** Optional plain-text product/offer reference for additive controls. */
  offering?: {
    providerName?: string;
    productName?: ControlLocalizedText;
    offerReference?: string;
    note?: ControlLocalizedText;
  };
}

/** Options for {@link buildControlLibrary}. */
export interface BuildControlLibraryOptions {
  /** i18n translator forwarded to the derivation (resolves labelKey/nameKey). */
  translate?: (key: string) => string;
  /** Persisted review overlay forwarded to the derivation (default: none). */
  reviews?: any;
}

/** Filter for {@link listControls}. */
export interface ControlFilter {
  evidenceType?: string;
  ownerRole?: string;
  maturityLevel?: string;
  threatId?: string;
}

function bilingual(de: any, en: any): ControlLocalizedText {
  return { de: String(de ?? ''), en: String(en ?? '') };
}

/**
 * Split a single-language implementation anchor string into discrete steps. The
 * derivation joins guidance bullets with " | "; we recover them so
 * `implementationSteps` is a `localizedTextArray` per the contract.
 */
function splitSteps(value: any): string[] {
  return String(value ?? '')
    .split('|')
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Zip two equal-length step lists into a `localizedTextArray`. */
function zipSteps(deSteps: string[], enSteps: string[]): ControlLocalizedText[] {
  const length = Math.max(deSteps.length, enSteps.length);
  const out: ControlLocalizedText[] = [];
  for (let i = 0; i < length; i += 1) {
    out.push({ de: deSteps[i] ?? '', en: enSteps[i] ?? '' });
  }
  return out;
}

/**
 * Map a DE-row + matching EN-row from {@link buildMitigationControls} into one
 * canonical `control.v1` entity. Field names are the contract's; both rows share
 * the same `mitigationId`, so the merge is a per-field DE/EN zip.
 */
function controlFromRows(deRow: any, enRow: any): Control {
  const control: Control = {
    schemaVersion: CONTROL_SCHEMA_VERSION,
    id: deRow.mitigationId,
    title: bilingual(deRow.label, enRow.label),
    controlObjective: bilingual(deRow.controlObjective, enRow.controlObjective),
    applicabilityCondition: bilingual(deRow.applicabilityCondition, enRow.applicabilityCondition),
    implementationSteps: zipSteps(
      splitSteps(deRow.implementationAnchor),
      splitSteps(enRow.implementationAnchor),
    ),
    testProcedure: bilingual(deRow.testProcedure, enRow.testProcedure),
    evidenceType: deRow.evidenceType,
    evidenceExample: bilingual(deRow.evidenceExample, enRow.evidenceExample),
    ownerRole: deRow.ownerRole,
    frequency: deRow.frequency,
    residualRiskCriterion: bilingual(deRow.residualRiskCriterion, enRow.residualRiskCriterion),
    controlStrength: deRow.controlStrength,
    maturityLevel: deRow.maturityLevel,
    reviewStatus: deRow.reviewStatus,
    sourceThreatIds: [deRow.threatId],
    version: CONTROL_SCHEMA_VERSION,
    provenance: {
      derivedFrom: 'catalog.recommendedMitigations',
      mitigationId: deRow.mitigationId,
      labelKey: deRow.labelKey || '',
    },
  };
  return control;
}

/**
 * Build the default Control-Library from a catalogue (default: the active
 * catalogue). Derives the mitigation rows once in DE and once in EN, then zips
 * matching rows (by `mitigationId`) into bilingual `control.v1` entities.
 *
 * @param catalog the threat catalogue to derive from (active catalogue default)
 * @param options `{ translate, reviews }`
 */
export function buildControlLibrary(
  catalog: any = getCatalog(),
  options: BuildControlLibraryOptions = {},
): Control[] {
  const translate = options.translate;
  const deRows = buildMitigationControls(catalog, {
    language: 'de',
    translate,
    reviews: options.reviews,
  });
  const enRows = buildMitigationControls(catalog, {
    language: 'en',
    translate,
    reviews: options.reviews,
  });
  const enById = new Map<string, any>(enRows.map((row: any) => [row.mitigationId, row]));
  return deRows.map((deRow: any) =>
    controlFromRows(deRow, enById.get(deRow.mitigationId) ?? deRow),
  );
}

/**
 * List controls from the (derived) default library, optionally filtered. A thin
 * query over {@link buildControlLibrary}; the adapter passes its merged
 * library+overlay when it has one.
 *
 * @param filter `{ evidenceType?, ownerRole?, maturityLevel?, threatId? }`
 * @param options forwarded to {@link buildControlLibrary}
 */
export function listControls(
  filter: ControlFilter = {},
  options: BuildControlLibraryOptions = {},
): Control[] {
  let out = buildControlLibrary(getCatalog(), options);
  if (filter.evidenceType) out = out.filter((c) => c.evidenceType === filter.evidenceType);
  if (filter.ownerRole) out = out.filter((c) => c.ownerRole === filter.ownerRole);
  if (filter.maturityLevel) out = out.filter((c) => c.maturityLevel === filter.maturityLevel);
  if (filter.threatId)
    out = out.filter((c) => (c.sourceThreatIds || []).includes(filter.threatId as string));
  return out;
}

/**
 * Get a single control by its stable id from the (derived) default library.
 * Returns null when unknown. This is the resolution target for
 * `PlannedMitigationItem.controlId`.
 *
 * @param id the stable control id (`<threatId>.mit.<n>` or the mitigation id)
 * @param options forwarded to {@link buildControlLibrary}
 */
export function getControl(id: string, options: BuildControlLibraryOptions = {}): Control | null {
  if (!id) return null;
  return buildControlLibrary(getCatalog(), options).find((c) => c.id === id) ?? null;
}
