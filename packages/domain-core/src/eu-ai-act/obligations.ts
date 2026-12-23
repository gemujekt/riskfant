/**
 * @file eu-ai-act/obligations.ts — obligation resolution.
 *
 * Resolves accumulated obligation IDs (getApplicableObligations +
 * flattenRequirements + getObligationDetails) against the authoritative
 * OBLIGATIONS_CATALOG to full objects, flattens their requirements, and
 * attaches the Art.-99 priority / fine tier.
 *
 * INJECTION:
 *  - The OBLIGATIONS_CATALOG (data/eu-ai-act/obligations.js) stays PHYSICAL in the
 *    SPA and is INJECTED once via {@link installAiActObligationsCatalog}; the core
 *    never imports the raw catalogue.
 *  - The deadline enrichment `enrichAiActObligationDeadline` (data/eu-ai-act/
 *    norm-calendar.js) is clock-dependent and stays in the SPA. It is
 *    passed in as an OPTIONAL `enrichDeadline` decorator on the resolve options;
 *    the default is the identity (no enrichment), so the core stays clock-free.
 *    The SPA bridge binds the real enricher.
 *
 * The priority / fine-tier tables below are the Art.-99 severity maps; they are
 * regulatory facts and live with this logic (they carry no clock/DOM coupling).
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

type ObligationEntry = any;
type ObligationsCatalog = Record<string, ObligationEntry>;

/** Optional deadline-enrichment decorator (SPA binds norm-calendar's enricher). */
export type EnrichDeadlineFn = (obligation: ObligationEntry, context: any) => ObligationEntry;

/** Options for the resolution functions. */
export interface ResolveObligationsOptions {
  /** Context forwarded to the deadline enricher (e.g. `{ assessmentDate }`). */
  context?: any;
  /** Deadline-enrichment decorator. Default: identity (clock-free). */
  enrichDeadline?: EnrichDeadlineFn;
  /** Locale for human-readable fine labels. Default: English. */
  locale?: 'de' | 'en';
}

// ── Priority & penalty-tier maps (Art. 99 severity) ──────────────────────────
const OBLIGATION_PRIORITY: Readonly<Record<string, 'critical' | 'high' | 'medium' | 'low'>> =
  Object.freeze({
    prohibited: 'critical',
    nciiCsamFutureProhibitionReview: 'critical',
    aiLiteracy: 'critical',
    gpaiProvider: 'critical',
    gpaiProviderOpenSourceNonSystemic: 'critical',
    gpaiSystemicRisk: 'critical',

    providerHighRisk: 'high',
    deployerHighRisk: 'high',
    fundamentalRightsImpactAssessment: 'high',
    notifyNCA: 'high',
    specialCategoryBiasSafeguardsCurrent: 'high',
    specialCategoryBiasSafeguards: 'high',
    craArticle15Presumption: 'high',
    significantDesignChangeReview: 'high',
    authorityRouting: 'high',

    distributorHighRisk: 'medium',
    importerHighRisk: 'medium',
    productManufacturer: 'medium',
    handover: 'medium',
    authorisedRepresentative: 'medium',
    nationalAuthorityRouting: 'medium',
    transparencyNaturalPersons: 'medium',
    transparencySyntheticContent: 'medium',
    transparencyEmotionBiometric: 'medium',
    transparencyDeepfake: 'low',
    transparencyPublicInterestText: 'low',
    sectoralEquivalenceReview: 'medium',
    smeProportionality: 'low',
    smcProportionality: 'low',
  });

const OBLIGATION_FINE_TIER: Readonly<Record<string, 'tier1' | 'tier2' | 'tier3'>> = Object.freeze({
  prohibited: 'tier1',
  nciiCsamFutureProhibitionReview: 'tier1',
  providerHighRisk: 'tier2',
  gpaiProvider: 'tier2',
  gpaiProviderOpenSourceNonSystemic: 'tier2',
  gpaiSystemicRisk: 'tier2',
  deployerHighRisk: 'tier2',
  transparencyNaturalPersons: 'tier2',
  transparencySyntheticContent: 'tier2',
  transparencyEmotionBiometric: 'tier2',
  transparencyDeepfake: 'tier2',
  transparencyPublicInterestText: 'tier2',
  specialCategoryBiasSafeguardsCurrent: 'tier2',
});

const FINE_TIER_LABELS: Readonly<Record<'de' | 'en', Readonly<Record<string, string>>>> =
  Object.freeze({
    de: Object.freeze({
      tier1: 'Bis zu 35 Mio. € oder 7 % des weltweiten Jahresumsatzes (Art. 99(3))',
      tier2: 'Bis zu 15 Mio. € oder 3 % des weltweiten Jahresumsatzes (Art. 99(4))',
      tier3: 'Bis zu 7,5 Mio. € oder 1 % des weltweiten Jahresumsatzes (Art. 99(5))',
    }),
    en: Object.freeze({
      tier1: 'Up to €35 million or 7% of total worldwide annual turnover (Art. 99(3))',
      tier2: 'Up to €15 million or 3% of total worldwide annual turnover (Art. 99(4))',
      tier3: 'Up to €7.5 million or 1% of total worldwide annual turnover (Art. 99(5))',
    }),
  });

const GPAI_FINE_LABELS: Readonly<Record<'de' | 'en', string>> = Object.freeze({
  de: 'Bis zu 3 % des weltweiten Jahresumsatzes (Art. 101(1))',
  en: 'Up to 3% of total worldwide annual turnover (Art. 101(1))',
});

const GPAI_FINE_OBLIGATION_IDS = new Set([
  'gpaiProvider',
  'gpaiProviderOpenSourceNonSystemic',
  'gpaiSystemicRisk',
]);

/** Sort weight for the four priority levels (critical first → low last). */
const PRIORITY_ORDER: Readonly<Record<string, number>> = Object.freeze({
  critical: 0,
  high: 1,
  medium: 2,
  low: 3,
});

// ── Injected catalogue ───────────────────────────────────────────────────────
let CATALOG: ObligationsCatalog = {};

/**
 * Install the authoritative OBLIGATIONS_CATALOG from data/eu-ai-act/obligations.js
 * (adapter/bridge use). Idempotent.
 */
export function installAiActObligationsCatalog(catalog: ObligationsCatalog): void {
  if (!catalog || typeof catalog !== 'object') return;
  CATALOG = catalog;
}

function applyEnrich(entry: ObligationEntry, options: ResolveObligationsOptions): ObligationEntry {
  const enrich = options.enrichDeadline;
  return typeof enrich === 'function' ? enrich(entry, options.context ?? {}) : entry;
}

/**
 * Resolve a collection of obligation IDs to their full catalogue entries (in
 * input order). IDs not present in the catalogue are skipped with a warning.
 *
 * @param obligationIds a Set or array of obligation IDs (e.g. state.obligations)
 * @param options `{ context, enrichDeadline }`
 */
export function getApplicableObligations(
  obligationIds: Set<string> | string[],
  options: ResolveObligationsOptions = {},
): ObligationEntry[] {
  const ids =
    obligationIds instanceof Set
      ? [...obligationIds]
      : Array.isArray(obligationIds)
        ? obligationIds
        : [];

  const result: ObligationEntry[] = [];
  for (const id of ids) {
    const entry = CATALOG[id];
    if (entry) {
      result.push(applyEnrich(entry, options));
    } else {
      console.warn(
        `[RKF-Compliance] Unknown obligation ID: '${id}' - skipped (not in OBLIGATIONS_CATALOG)`,
      );
    }
  }
  return result;
}

/**
 * Flatten an obligation's requirements into a uniform list. Handles flat
 * (`requirements[]`) and sectioned (`sections[].requirements[]`) structures.
 */
export interface FlattenedAiActRequirement {
  controlId: string;
  text: string;
  article: string;
  section: string | null;
  sectionArticle: string | null;
  evidence: Record<string, unknown> | null;
  controlType: string;
  legalLayer: string;
  bindingLevel: string;
  activation: string;
  provisionApplicableFrom: string | null;
  supersededOnAmendmentEntryIntoForce: boolean;
}

function flattenRequirement(
  obligation: ObligationEntry,
  req: ObligationEntry,
  section: ObligationEntry | null,
): FlattenedAiActRequirement {
  return {
    controlId: req.controlId ?? '',
    text: req.text ?? '',
    article: req.article ?? section?.article ?? obligation.article ?? '',
    section: section?.title ?? null,
    sectionArticle: section?.article ?? null,
    evidence:
      req.evidence && typeof req.evidence === 'object' && !Array.isArray(req.evidence)
        ? { ...req.evidence }
        : null,
    controlType: req.controlType ?? '',
    legalLayer: req.legalLayer ?? obligation.legalLayer ?? 'current-law',
    bindingLevel: req.bindingLevel ?? obligation.bindingLevel ?? '',
    activation: req.activation ?? obligation.futureLayer?.activation ?? '',
    provisionApplicableFrom:
      req.provisionApplicableFrom ?? obligation.provisionApplicableFrom ?? null,
    supersededOnAmendmentEntryIntoForce:
      req.supersededOnAmendmentEntryIntoForce === true ||
      obligation.supersededOnAmendmentEntryIntoForce === true,
  };
}

export function flattenRequirements(obligation: ObligationEntry): FlattenedAiActRequirement[] {
  if (!obligation || typeof obligation !== 'object') return [];

  const requirements: FlattenedAiActRequirement[] = [];

  if (Array.isArray(obligation.requirements)) {
    for (const req of obligation.requirements) {
      requirements.push(flattenRequirement(obligation, req, null));
    }
  }

  if (Array.isArray(obligation.sections)) {
    for (const section of obligation.sections) {
      if (!Array.isArray(section.requirements)) continue;
      for (const req of section.requirements) {
        requirements.push(flattenRequirement(obligation, req, section));
      }
    }
  }

  return requirements;
}

/** The Art.-99 priority for an obligation id (default 'medium'). */
export function getObligationPriority(
  obligationId: string,
): 'critical' | 'high' | 'medium' | 'low' {
  return OBLIGATION_PRIORITY[obligationId] ?? 'medium';
}

/** The Art.-99 fine tier for an obligation id, or null if the id carries none. */
export function getObligationFineTier(obligationId: string): 'tier1' | 'tier2' | 'tier3' | null {
  return OBLIGATION_FINE_TIER[obligationId] ?? null;
}

/** The localized human-readable label for a fine tier, or null for an unknown tier. */
export function getFineTierLabel(
  fineTier: string | null | undefined,
  locale: 'de' | 'en' = 'en',
): string | null {
  return fineTier ? (FINE_TIER_LABELS[locale]?.[fineTier] ?? null) : null;
}

/**
 * Convenience: the fine-tier label for an obligation id directly (resolves the
 * id → tier → label chain), or null if the id carries no tier.
 */
export function getObligationFineTierLabel(
  obligationId: string,
  locale: 'de' | 'en' = 'en',
): string | null {
  if (GPAI_FINE_OBLIGATION_IDS.has(obligationId)) return GPAI_FINE_LABELS[locale];
  return getFineTierLabel(getObligationFineTier(obligationId), locale);
}

/** The sort weight for a priority level (unknown → 9, sorts last). */
export function getPriorityOrder(priority: string | null | undefined): number {
  return priority != null && PRIORITY_ORDER[priority] != null ? PRIORITY_ORDER[priority] : 9;
}

/**
 * Comparator for sorting by Art.-99 priority (critical → high → medium → low).
 * Compares the two priority strings; unknown priorities sort last. Stable on ties.
 */
export function compareObligationPriority(priorityA: string, priorityB: string): number {
  return getPriorityOrder(priorityA) - getPriorityOrder(priorityB);
}

/**
 * Get full details for a specific obligation, including all flattened
 * requirements + priority + fine tier. Returns null if the ID is unknown.
 */
export function getObligationDetails(
  obligationId: string,
  options: ResolveObligationsOptions = {},
): ObligationEntry | null {
  const obligation = CATALOG[obligationId];
  if (!obligation) return null;
  const resolvedObligation = applyEnrich(obligation, options);

  return {
    ...resolvedObligation,
    priority: getObligationPriority(obligationId),
    fineTier: getObligationFineTier(obligationId),
    fineTierLabel: getObligationFineTierLabel(obligationId, options.locale),
    requirements: flattenRequirements(resolvedObligation),
  };
}

/**
 * Resolve accumulated obligation IDs (e.g. `[...state.obligations]`) against the
 * catalogue to full detail objects. A thin
 * convenience over getObligationDetails for an id collection.
 *
 * @param obligationIds a Set or array of obligation IDs
 * @param options `{ context, enrichDeadline }`
 */
export function resolveObligations(
  obligationIds: Set<string> | string[],
  options: ResolveObligationsOptions = {},
): ObligationEntry[] {
  const ids =
    obligationIds instanceof Set
      ? [...obligationIds]
      : Array.isArray(obligationIds)
        ? obligationIds
        : [];
  const out: ObligationEntry[] = [];
  for (const id of ids) {
    const detail = getObligationDetails(id, options);
    if (detail) out.push(detail);
  }
  return out;
}
