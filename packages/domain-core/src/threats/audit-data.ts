/**
 * @file threats/audit-data.ts — injected data bundle for the threat-audit
 * derivation (buildMitigationControls / buildMappingRationales).
 *
 * The audit-model derivation depends on regulatory data tables and a few pure
 * data-layer helpers that stay PHYSICAL in src/data (the core never imports SPA
 * data — that would re-couple the package to src/). The adapter
 * bridge installs the live tables once via {@link installThreatAuditData}; the
 * core reads the installed bundle.
 *
 * Until installed, a fail-closed empty bundle is used so the functions yield
 * neutral/empty results rather than throwing. Same pattern as ./data.ts in the
 * gdpr context.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

/** A mapping-framework descriptor (the subset the derivation reads). */
export interface MappingFramework {
  id?: string;
  fallback?: string;
  version?: string;
  sourceRefs?: string[];
  [key: string]: any;
}

/** A lifecycle-phase descriptor (the subset the derivation reads). */
export interface PhaseDescriptor {
  labelKey?: string;
  fallback?: string;
  [key: string]: any;
}

/** A pinned content-source record (the subset the derivation reads). */
export interface ContentSource {
  authority?: string;
  title?: string;
  version?: string;
  publicationDate?: string;
  url?: string;
  modules?: string[];
  evidence?: string[];
  [key: string]: any;
}

/** The mitigation prose-guidance record (src/data/threats/mitigation-info.js). */
export interface MitigationInfo {
  what?: string;
  when?: string;
  implementation?: string[] | string;
  evidence?: string;
  focus?: string;
  [key: string]: any;
}

/**
 * The complete data surface the threat-audit derivation needs injected (the
 * tables and helpers of src/data/**).
 */
export interface ThreatAuditData {
  /** Framework vocabulary keyed by framework id (src/data/threats/mappings.js). */
  MAPPING_FRAMEWORKS: Record<string, MappingFramework>;
  /** Lifecycle-phase metadata keyed by phase id (src/data/threats/phases.js). */
  PHASES: Record<string, PhaseDescriptor>;
  /** Pinned content-source registry version (src/data/content-sources.js). */
  CONTENT_SOURCES_VERSION: string;
  /** Resolve a single pinned content source (src/data/content-sources.js). */
  getContentSource: (sourceRef: string) => ContentSource | null;
  /** List the full pinned content-source registry (src/data/content-sources.js). */
  listContentSources: () => Array<{ id: string } & ContentSource>;
  /** Resolve mitigation prose guidance (src/data/threats/mitigation-info.js). */
  getMitigationInfo: (id: string, opts?: { language?: string; label?: string }) => MitigationInfo | null;
  /**
   * Resolve an exact catalogue mapping to independently checked primary-source
   * evidence (src/data/threats/reference-evidence.js). Returning null is
   * intentional and fail-closed: parseable-looking strings are not evidence.
   */
  resolveReferenceEvidence: (
    threatId: string,
    frameworkId: string,
    clause: string,
    opts?: { language?: string; threat?: any },
  ) => any | null;
  /**
   * Apply a persisted review overlay to a derived row
   * (src/data/threats/audit-reviews-overlay.js). Fail-closed identity when the
   * reviews document is absent (the runtime/export default).
   */
  applyReview: (area: string, key: string, row: any, language: string, reviews?: any) => any;
}

const EMPTY_DATA: ThreatAuditData = {
  MAPPING_FRAMEWORKS: {},
  PHASES: {},
  CONTENT_SOURCES_VERSION: '',
  getContentSource: () => null,
  listContentSources: () => [],
  getMitigationInfo: () => null,
  resolveReferenceEvidence: () => null,
  applyReview: (_area, _key, row) => row,
};

let DATA: ThreatAuditData = EMPTY_DATA;

/**
 * Install the threat-audit data tables + pure data-layer helpers (adapter/bridge
 * use). Idempotent. The core reads the installed bundle so it never imports SPA
 * data.
 */
export function installThreatAuditData(data: Partial<ThreatAuditData>): void {
  if (!data || typeof data !== 'object') return;
  DATA = { ...EMPTY_DATA, ...data };
}

/** Read the currently installed data bundle (fail-closed empty until installed). */
export function getThreatAuditData(): ThreatAuditData {
  return DATA;
}
