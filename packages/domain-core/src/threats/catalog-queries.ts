/**
 * @file threats/catalog-queries.ts
 *
 * The threat-catalogue query layer. All catalogue lookups (Step 2 rendering,
 * Step 4 comparison, runtime import/upload, profile resolution) read threats
 * exclusively through these functions.
 *
 * The core does not eagerly import the shipped `catalog.json`. An eager
 * `import defaultCatalog from "./catalog.json"` would (a) pull the full
 * catalogue into every bundle that touches this module — breaking
 * `sideEffects:false` tree-shaking — and (b) require a JSON loader the
 * isomorphic core deliberately does not assume. Instead the adapter owns the raw
 * catalogue (the SPA via Vite's JSON loader, the backend via its content pack)
 * and INJECTS it once through {@link installThreatCatalog}. The default-catalogue
 * reference and the runtime-active catalogue are held here.
 *
 * The SPA bridge injects the shipped catalogue at module load.
 *
 * Pure data operations, no side effects beyond the explicit installer state — the
 * functions never read DOM/globals/i18n.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

/** A threat catalogue: `{ schemaVersion, threats[], … }`. The shape stays loose;
 * the adapter validates the catalogue schema via catalog-validate before
 * injection. */
export type ThreatCatalog = any;

// ── Injected catalogue state ───────────────────────────────────────────────
//
// `_defaultCatalog` is the shipped baseline (fallback target for
// resolveThreatFromCatalogs + resetCatalog + getDefaultCatalog). `_activeCatalog`
// is the runtime-active catalogue (default until an upload replaces it).
// Both start as an empty-threats placeholder so a query made before injection
// fails soft (empty list) rather than throwing.
const EMPTY_CATALOG: ThreatCatalog = { schemaVersion: 0, threats: [] };

let _defaultCatalog: ThreatCatalog = EMPTY_CATALOG;
let _activeCatalog: ThreatCatalog = EMPTY_CATALOG;

// ── Retired mitigations (catalogue schema 3.0) ─────────────────────────────

function isRetiredMitigation(mitigation: any): boolean {
  return (
    mitigation !== null &&
    typeof mitigation === 'object' &&
    String(mitigation.status || '').trim() === 'retired'
  );
}

/**
 * Runtime view of a catalogue with retired mitigations taken out of the
 * recommendations (catalogue schema 3.0).
 *
 * In `catalog.json` a retired mitigation stays in `recommendedMitigations`
 * with `status: 'retired'`, so its stable ID is never lost. At runtime it is
 * no longer a recommendation: it moves to `threat.retiredMitigations`, where
 * the identity resolver, the project-file codec and the planned-item display
 * still find it, so stored assessments that planned it keep importing,
 * exporting and rendering.
 *
 * A catalogue without retired mitigations is returned unchanged (same object),
 * so catalogues, exports and comparisons without retired entries are unaffected.
 * Idempotent: a view passed again is returned unchanged.
 */
export function separateRetiredMitigations(catalog: ThreatCatalog): ThreatCatalog {
  if (!catalog || typeof catalog !== 'object' || !Array.isArray(catalog.threats)) return catalog;
  const hasRetired = catalog.threats.some(
    (threat: any) =>
      Array.isArray(threat?.recommendedMitigations) &&
      threat.recommendedMitigations.some(isRetiredMitigation),
  );
  if (!hasRetired) return catalog;
  return {
    ...catalog,
    threats: catalog.threats.map((threat: any) => {
      const mitigations = Array.isArray(threat?.recommendedMitigations)
        ? threat.recommendedMitigations
        : null;
      if (!mitigations || !mitigations.some(isRetiredMitigation)) return threat;
      const previous = Array.isArray(threat.retiredMitigations) ? threat.retiredMitigations : [];
      return {
        ...threat,
        recommendedMitigations: mitigations.filter((m: any) => !isRetiredMitigation(m)),
        retiredMitigations: [...previous, ...mitigations.filter(isRetiredMitigation)],
      };
    }),
  };
}

// ── Retired threats (catalogue schema 3.1) ────────────────────────────────

/**
 * Whether a catalogue threat is retired (catalogue schema 3.1): it was
 * merged into one or more successor threats (`successorThreatIds`). A missing
 * or `active` status means active.
 */
export function isRetiredThreat(threat: any): boolean {
  return (
    threat !== null &&
    typeof threat === 'object' &&
    String(threat.status || '').trim() === 'retired'
  );
}

/** Successor threat IDs of a retired threat (empty for an active threat). */
export function threatSuccessorIds(threat: any): string[] {
  if (!isRetiredThreat(threat) || !Array.isArray(threat.successorThreatIds)) return [];
  return threat.successorThreatIds
    .map((id: unknown) => (typeof id === 'string' ? id.trim() : ''))
    .filter(Boolean);
}

/**
 * Runtime view of a catalogue with retired threats taken out of the threat
 * list (catalogue schema 3.1).
 *
 * In `catalog.json` a retired threat stays in `threats` with
 * `status: 'retired'`, `successorThreatIds` and `retiredIn`, so its ID, texts
 * and mitigation IDs never disappear. At runtime it is no longer offered: it
 * moves to `catalog.retiredThreats`, where the ID lookups
 * ({@link findThreatInCatalogByNumber}, {@link getThreat}), the project-file
 * codec and the exports still find it, so stored assessments with a rating on
 * the retired ID keep importing, rendering and exporting. Lists and counts
 * ({@link listThreats}, {@link countThreats}) only see active threats.
 *
 * A catalogue without retired threats is returned unchanged (same object).
 * Idempotent: a view passed again is returned unchanged.
 */
export function separateRetiredThreats(catalog: ThreatCatalog): ThreatCatalog {
  if (!catalog || typeof catalog !== 'object' || !Array.isArray(catalog.threats)) return catalog;
  if (!catalog.threats.some(isRetiredThreat)) return catalog;
  const previous = Array.isArray(catalog.retiredThreats) ? catalog.retiredThreats : [];
  return {
    ...catalog,
    threats: catalog.threats.filter((threat: any) => !isRetiredThreat(threat)),
    retiredThreats: [...previous, ...catalog.threats.filter(isRetiredThreat)],
  };
}

/**
 * The runtime view installed by {@link installThreatCatalog} and
 * {@link setCatalog}: retired threats in `retiredThreats`, retired mitigations
 * of every threat (active or retired) in `retiredMitigations`. Unchanged (same
 * object) for a catalogue without retired entries.
 */
export function catalogRuntimeView(catalog: ThreatCatalog): ThreatCatalog {
  const withoutRetiredThreats = separateRetiredThreats(catalog);
  const view = separateRetiredMitigations(withoutRetiredThreats);
  if (!view || !Array.isArray(view.retiredThreats) || !view.retiredThreats.length) return view;
  const retired = separateRetiredMitigations({ threats: view.retiredThreats }).threats;
  if (retired === view.retiredThreats) return view;
  return { ...view, retiredThreats: retired };
}

/** Retired threats of a catalogue (raw catalogue or runtime view). */
export function listRetiredThreatsOf(catalog: ThreatCatalog): any[] {
  if (!catalog || typeof catalog !== 'object') return [];
  const fromView = Array.isArray(catalog.retiredThreats) ? catalog.retiredThreats : [];
  const fromRaw = Array.isArray(catalog.threats) ? catalog.threats.filter(isRetiredThreat) : [];
  return fromRaw.length ? [...fromView, ...fromRaw] : fromView;
}

/** Retired threats of the active catalogue. */
export function listRetiredThreats(): any[] {
  return listRetiredThreatsOf(_activeCatalog);
}

/**
 * Install the shipped default catalogue (adapter/bridge use). It sets BOTH the
 * default reference and the active catalogue, so the first query after install
 * reads the shipped default. Idempotent.
 *
 * @param catalog the shipped baseline catalogue the adapter already owns
 */
export function installThreatCatalog(catalog: ThreatCatalog): void {
  if (!catalog || typeof catalog !== 'object') return;
  const view = catalogRuntimeView(catalog);
  _defaultCatalog = view;
  _activeCatalog = view;
}

/**
 * Get the currently active catalog (defaults to the installed built-in one).
 * Runtime imports replace this via {@link setCatalog}.
 * @returns Catalog object (schemaVersion, threats[], …)
 */
export function getCatalog(): ThreatCatalog {
  return _activeCatalog;
}

/**
 * Get the built-in default catalogue regardless of runtime customisation.
 *
 * Step-4 comparison uses this as a fallback: a saved analysis without
 * `baseCatalog` is compared against the shipped default.
 * Do not use this for normal Step-2 rendering, where {@link getCatalog} is the
 * correct active catalogue surface.
 *
 * @returns Built-in catalogue object
 */
export function getDefaultCatalog(): ThreatCatalog {
  return _defaultCatalog;
}

function defaultCatalogNumber(value: unknown): number | null {
  const stable = String(value || '')
    .trim()
    .match(/^T-(\d{3,4})$/i);
  if (stable) return Number(stable[1]);
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Whether a catalogue is the built-in default threat basis or a derivative of it.
 *
 * A filtered default catalogue stored as `threatCatalog` carries default ids /
 * keys, but can miss hidden default threats. Downstream renderers use this
 * predicate before falling back to the shipped default catalogue, avoiding wrong
 * substitutions for custom catalogues whose numeric ids may mean something else.
 */
export function catalogLooksLikeDefaultThreatBasis(catalog: ThreatCatalog): boolean {
  if (!catalog || typeof catalog !== 'object') return false;
  if (String((catalog as any).referenceEvidenceProvenance || '').trim() === 'external-unreviewed') {
    return false;
  }
  const catalogThreats = Array.isArray(catalog.threats) ? catalog.threats : [];
  if (
    catalogThreats.some(
      (threat: any) =>
        String(threat?.referenceEvidenceProvenance || '').trim() === 'external-unreviewed',
    )
  ) {
    return false;
  }
  const catalogId = String(catalog.catalogId || '').trim();
  const baseCatalogId = String(catalog.baseCatalogId || '').trim();
  if (catalogId.startsWith('riskfant.default') || baseCatalogId.startsWith('riskfant.default')) return true;
  if (catalog.source?.from === 'src/data/threats/catalog.json') return true;

  const threats = catalogThreats;
  if (!threats.length) return false;
  const keyedLikeDefault = threats.filter((threat: any, idx: number) => {
    const id = threat?.id || `T-${String(threat?.number || idx + 1).padStart(3, '0')}`;
    return /^T-\d{3,4}$/.test(String(id)) && threat?.nameKey === `threat.${id}.name`;
  }).length;
  return keyedLikeDefault / threats.length >= 0.75;
}

/**
 * Find a threat by numeric id in a specific catalogue. Searches the active
 * threats first, then the retired threats of a runtime view (schema 3.1).
 */
export function findThreatInCatalogByNumber(
  catalog: ThreatCatalog,
  id: string | number,
): any | null {
  const number = defaultCatalogNumber(id);
  if (!number || !Array.isArray(catalog?.threats)) return null;
  const match = (threat: any) => Number(threat?.number) === number;
  return (
    catalog.threats.find(match) ||
    (Array.isArray(catalog.retiredThreats) ? catalog.retiredThreats.find(match) : null) ||
    null
  );
}

/**
 * Resolve a threat from one or more catalogues, with an optional safe fallback
 * to the shipped default catalogue when the active catalogue is recognisably a
 * riskfant.default derivative.
 *
 * @param id the threat id (stable "T-007" or numeric)
 * @param catalogs one catalogue or a list to search in order
 * @param opts `includeDefault`: `true` / `'always'` always falls back to the
 *   default catalogue; `'when-default-basis'` only when a searched catalogue
 *   looks like a default derivative.
 */
export function resolveThreatFromCatalogs(
  id: string | number,
  catalogs: ThreatCatalog | ThreatCatalog[] = [],
  opts: { includeDefault?: boolean | 'always' | 'when-default-basis' } = {},
): any | null {
  const number = defaultCatalogNumber(id);
  if (!number) return null;
  const cleanCatalogs = (Array.isArray(catalogs) ? catalogs : [catalogs]).filter(
    (catalog) => catalog && typeof catalog === 'object',
  );
  for (const catalog of cleanCatalogs) {
    const found = findThreatInCatalogByNumber(catalog, number);
    if (found) return found;
  }

  const includeDefault =
    opts.includeDefault === true ||
    opts.includeDefault === 'always' ||
    (opts.includeDefault === 'when-default-basis' &&
      cleanCatalogs.some(catalogLooksLikeDefaultThreatBasis));
  return includeDefault ? findThreatInCatalogByNumber(_defaultCatalog, number) : null;
}

/**
 * Replace the active catalog. Keeps the default as a fallback. Single
 * integration point for the catalogue upload pathway.
 */
export function setCatalog(catalog: ThreatCatalog): void {
  if (!catalog || !Array.isArray(catalog.threats)) {
    throw new Error('[threats] Invalid catalog: missing threats[] array');
  }
  _activeCatalog = catalogRuntimeView(catalog);
}

/**
 * Reset to the ship-default catalog.
 */
export function resetCatalog(): void {
  _activeCatalog = _defaultCatalog;
}

// ── Queries ────────────────────────────────────────────────────────────────

/**
 * List all threats in the active catalogue, optionally filtered by phase /
 * risk type. Retired threats (schema 3.1) are not listed.
 */
export function listThreats(opts: { phaseId?: string; riskType?: string } = {}): any[] {
  let out = _activeCatalog.threats as any[];
  if (opts.phaseId) out = out.filter((t: any) => t.phaseId === opts.phaseId);
  if (opts.riskType) out = out.filter((t: any) => t.riskType === opts.riskType);
  return out;
}

/**
 * Retrieve a threat by its stable id ("T-001") or its numeric id.
 * Retired threats (schema 3.1) are found as well, after the active ones, so a
 * stored rating on a retired ID still resolves its catalogue entry.
 */
export function getThreat(id: string | number): any | null {
  if (id == null) return null;
  const stable = String(id);
  const retired = Array.isArray(_activeCatalog.retiredThreats) ? _activeCatalog.retiredThreats : [];
  return (
    _activeCatalog.threats.find((t: any) => t.id === stable) ||
    _activeCatalog.threats.find((t: any) => String(t.number) === stable) ||
    retired.find((t: any) => t.id === stable) ||
    retired.find((t: any) => String(t.number) === stable) ||
    null
  );
}

/**
 * Find threats that reference a given framework entry. Useful for "show me all
 * threats that touch Art. 55 of the EU AI Act".
 *
 * @param frameworkId "owasp" | "nist" | "mitre" | "euAiAct" | ...
 * @param token case-insensitive substring to look for
 */
export function findThreatsByMapping(frameworkId: string, token: string): any[] {
  if (!frameworkId || !token) return [];
  const needle = token.toLowerCase();
  return _activeCatalog.threats.filter((t: any) => {
    const arr = (t.mappings && t.mappings[frameworkId]) || [];
    return arr.some((entry: string) => entry.toLowerCase().includes(needle));
  });
}

/**
 * Count threats in the active catalogue (active threats only; retired threats
 * of schema 3.1 are not counted).
 */
export function countThreats(): number {
  return _activeCatalog.threats.length;
}
