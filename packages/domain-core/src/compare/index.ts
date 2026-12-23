/**
 * @file compare/index.ts — Step-4 comparison service.
 *
 * Pure comparison logic: baseline parsing, catalog normalization and delta-row
 * calculation. Step 4 owns DOM rendering; this module owns the data contract.
 *
 * INJECTED CONTEXT: instead of reaching directly for five SPA couplings, the
 * core takes a single injected {@link CompareCtx} object passed to the public
 * entry functions:
 *   1. getState('threats')                     → ctx.getState
 *   2. t(key) (i18n)                            → ctx.t
 *   3. globalThis.__RKF_GET_ACTIVE_CATALOG__    → ctx.getActiveCatalog
 *      globalThis.__RKF_GET_DEFAULT_CATALOG__   → ctx.getDefaultCatalog
 *   4. filterThreatsByActiveProfile(catalog)    → ctx.filterThreatsByActiveProfile
 *   5. readRuntimeCustomThreats()               → ctx.readRuntimeCustomThreats
 *
 * The SPA adapter fills ctx from those sources and calls the core; the
 * global-free core never touches state/i18n/globals. The state-shape + phase
 * helpers are imported from the core contexts.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import {
  numberFromStableThreatId,
  normalizeThreatsSlice,
  normalizeEntry,
  readRelevant,
  readThreatEntry,
  stableThreatIdFromNumber,
} from '../threats/state-shape.js';
import { isSameThreat } from '../threats/threat-identity.js';
import { resolvePanelAssessment } from '../risk-model/evaluation.js';
import type { PanelAssessment } from '../risk-model/evaluation.js';

/** i18n resolver: key → localized string (returns the key when unresolved). */
type TFn = (key: string) => string;
/** Phase-label resolver, mirrors data/threats/phases.js displayPhaseLabel. */
type DisplayPhaseLabelFn = (candidates: any[], t: TFn, fallback: string) => string;
/** Phase-id normalizer, mirrors data/threats/phases.js normalizePhaseId. */
type NormalizePhaseIdFn = (value: any) => string;

/**
 * Injected context for the SPA couplings. The adapter binds each member; the
 * core stays global-free.
 */
export interface CompareCtx {
  /** Reads a state slice (`getState`). Only 'threats' is used. */
  getState: (slice: string) => any;
  /** i18n key resolver (`t`). */
  t: TFn;
  /** The active runtime catalog (`globalThis.__RKF_GET_ACTIVE_CATALOG__` in the SPA). */
  getActiveCatalog: () => any;
  /** The default runtime catalog (`globalThis.__RKF_GET_DEFAULT_CATALOG__` in the SPA). */
  getDefaultCatalog: () => any;
  /** Filters a catalog by the active threat profile. */
  filterThreatsByActiveProfile: (catalog: any[]) => any[];
  /** The runtime custom-threats list (`readRuntimeCustomThreats`). */
  readRuntimeCustomThreats: () => any;
  /** Phase-label + phase-id helpers (pure; from data/threats/phases.js). */
  displayPhaseLabel: DisplayPhaseLabelFn;
  normalizePhaseId: NormalizePhaseIdFn;
  /** Active build/project model id; optional for headless callers. */
  getRiskModelId?: () => string;
  /** Exact active descriptor provenance; production adapters must provide it. */
  getRiskModelStamp?: () => {
    id?: string;
    schemaVersion?: string;
    canonicalHash?: string;
  } | null;
  /**
   * Status resolver supplied by the SPA adapter (bound to the active
   * descriptor). Headless callers without it use the core's active model.
   * The comparison reads results exclusively through this resolver.
   */
  resolveRiskPanel?: (entry: any, panel: 'inherent' | 'residual') => PanelAssessment;
}

// ── Pure helpers (no ctx) ────────────────────────────────────────────────────
function isPlainObject(value: any): boolean {
  return value && typeof value === 'object' && !Array.isArray(value);
}

function cloneJson(value: any): any {
  if (value == null) return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch {
    return value;
  }
}

function safeParseJson(value: any): any {
  if (typeof value !== 'string' || !value) return null;
  try {
    const parsed = JSON.parse(value);
    return isPlainObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function safeStr(val: any, maxLen = 1000): string {
  if (typeof val !== 'string' && typeof val !== 'number') return '';
  return String(val).substring(0, maxLen);
}

export function firstString(...values: any[]): string {
  for (const value of values) {
    if (Array.isArray(value)) {
      const joined = value
        .map((item) => safeStr(item, 120).trim())
        .filter(Boolean)
        .join(', ');
      if (joined) return joined;
      continue;
    }
    const text = safeStr(value, 5000).trim();
    if (text) return text;
  }
  return '';
}

function hasOwn(value: any, key: string): boolean {
  return isPlainObject(value) && Object.prototype.hasOwnProperty.call(value, key);
}

/** Resolve an i18n key with fallbacks (ctx-bound). */
export function textFromKey(ctx: CompareCtx, key: string, ...fallbacks: any[]): string {
  const cleanKey = String(key || '').trim();
  if (cleanKey) {
    const translated = ctx.t(cleanKey);
    if (translated && translated !== cleanKey) return translated;
  }
  for (const fallback of fallbacks) {
    const text = String(fallback ?? '').trim();
    if (text && text !== cleanKey) return text;
  }
  return cleanKey;
}

/** Resolve an i18n key with a single fallback (ctx-bound). */
export function label(ctx: CompareCtx, key: string, fallback: string): string {
  const translated = ctx.t(key);
  return translated && translated !== key ? translated : fallback;
}

function asArray(value: any): any[] {
  return Array.isArray(value) ? value : [];
}

function numericId(value: any): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function threatNumber(threat: any, idx = 0): number {
  if (!threat || typeof threat !== 'object') return idx + 1;
  const direct = numericId(threat.number);
  if (direct) return direct;
  const fromStable = numberFromStableThreatId(threat.id);
  if (fromStable) return fromStable;
  const fromId = numericId(threat.id);
  if (fromId) return fromId;
  return idx + 1;
}

function stableIdForThreat(threat: any, number: number): string {
  const explicit = String(threat?.stableId || '').trim();
  if (explicit) return explicit;
  if (typeof threat?.id === 'string' && /^T-\d{1,4}$/i.test(threat.id)) {
    return threat.id.toUpperCase();
  }
  // number is always a positive integer here (from threatNumber), so
  // stableThreatIdFromNumber never returns null; the assertion keeps the
  // `string` return type.
  return stableThreatIdFromNumber(number) as string;
}

function mappingValue(threat: any, key: string, fallbackKey = key): string {
  const mappings = isPlainObject(threat?.mappings) ? threat.mappings : {};
  const value = mappings[key] ?? threat?.[fallbackKey];
  if (Array.isArray(value)) return value.filter(Boolean).join('; ');
  return firstString(value);
}

// Framework keys that the comparison row already carries as flat fields.
const COMPARE_FLAT_MAPPING_KEYS = new Set([
  'owasp',
  'nist',
  'mitre',
  'euAiAct',
  'eu_ai_act',
  'gdpr',
  'iso42001',
  'iso27001',
  'bsi',
  'biml',
]);

/**
 * Structured framework mappings without a flat field (for example cosai,
 * owaspAiExchange, mitAiRisk, etsi, gpaiCop, dora, iasr, enisa). They are passed through into the
 * comparison row so search and display see them, without adding new flat
 * fields to the normalized threat.
 */
function structuredExtraMappings(threat: any): Record<string, string> {
  const mappings = isPlainObject(threat?.mappings) ? threat.mappings : {};
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(mappings)) {
    if (COMPARE_FLAT_MAPPING_KEYS.has(key)) continue;
    const text = Array.isArray(value)
      ? (value as unknown[])
          .flat(Infinity)
          .map((entry) => String(entry ?? '').trim())
          .filter(Boolean)
          .join('; ')
      : firstString(value);
    if (text) out[key] = text;
  }
  return out;
}

function defaultThreatI18nKey(
  source: any,
  number: number,
  field: string,
  defaultBasis = false,
): string {
  const explicit = String(source?.[`${field}Key`] || '').trim();
  if (explicit) return explicit;
  if (source?.custom === true || source?.contentUnknown === true || !defaultBasis) return '';
  const stableId = stableIdForThreat(source, number);
  return /^T-\d{3,4}$/i.test(stableId) ? `threat.${stableId.toUpperCase()}.${field}` : '';
}

function normalizeMitigations(ctx: CompareCtx, threat: any): string[] {
  const raw = Array.isArray(threat?.recommendedMitigations)
    ? threat.recommendedMitigations
    : asArray(threat?.mit);
  return raw
    .map((item: any) => {
      if (typeof item === 'string') return item.trim();
      return textFromKey(ctx, item?.labelKey, item?.label, item?.title, item?.text);
    })
    .filter(Boolean);
}

function normalizeCatalogThreat(
  ctx: CompareCtx,
  threat: any,
  idx = 0,
  opts: { defaultBasis?: boolean } = {},
): any {
  const source = isPlainObject(threat) ? threat : {};
  const number = threatNumber(source, idx);
  const stableId = stableIdForThreat(source, number);
  const nameKey = defaultThreatI18nKey(source, number, 'name', opts.defaultBasis === true);
  const descKey = defaultThreatI18nKey(source, number, 'desc', opts.defaultBasis === true);
  const name = textFromKey(
    ctx,
    nameKey,
    source.name,
    source.title,
    `${label(ctx, 'threat.label', 'Threat')} ${number}`,
  );
  const description = textFromKey(ctx, descKey, source.description, source.desc, source.summary);
  const phaseId = ctx.normalizePhaseId(source.phaseId || source.phase || source.phaseLabel);
  const phase = ctx.displayPhaseLabel(
    [source.phaseId, source.phaseLabel, source.phase],
    ctx.t,
    'production',
  );
  const type = firstString(source.type, source.riskTypeLabel, source.riskType, 'Technical');
  return {
    ...cloneJson(source),
    id: number,
    number,
    stableId,
    nameKey,
    descKey,
    name,
    title: name,
    desc: description,
    description,
    phaseId: phaseId || source.phaseId || '',
    phase,
    phaseLabel: phase,
    type,
    riskType: source.riskType || type,
    mit: normalizeMitigations(ctx, source),
    owasp: mappingValue(source, 'owasp') || 'N/A',
    nist: mappingValue(source, 'nist') || 'N/A',
    mitre: mappingValue(source, 'mitre') || 'N/A',
    eu_ai_act: mappingValue(source, 'euAiAct', 'eu_ai_act') || 'N/A',
    gdpr: mappingValue(source, 'gdpr') || 'N/A',
    iso42001: mappingValue(source, 'iso42001') || 'N/A',
    iso27001: mappingValue(source, 'iso27001') || 'N/A',
    bsi: mappingValue(source, 'bsi') || 'N/A',
    biml: mappingValue(source, 'biml') || 'N/A',
    custom: source.custom === true,
  };
}

/** Normalize a catalog source (string/object/array) to a clean threat list. */
export function normalizeCatalogList(
  ctx: CompareCtx,
  source: any,
  opts: { defaultBasis?: boolean } = {},
): any[] {
  let raw = source;
  if (typeof raw === 'string') raw = safeParseJson(raw) || [];
  const threats = Array.isArray(raw) ? raw : Array.isArray(raw?.threats) ? raw.threats : [];
  const defaultBasis =
    opts.defaultBasis === false ? false : catalogSourceLooksLikeDefaultBasis(raw, threats);
  return threats
    .map((item: any, idx: number) => normalizeCatalogThreat(ctx, item, idx, { defaultBasis }))
    .filter((item: any) => item.id > 0);
}

function catalogSourceLooksLikeDefaultBasis(raw: any, threats: any[] = []): boolean {
  if (isPlainObject(raw)) {
    const catalogId = String(raw.catalogId || '').trim();
    const baseCatalogId = String(raw.baseCatalogId || '').trim();
    if (catalogId.startsWith('riskfant.default') || baseCatalogId.startsWith('riskfant.default'))
      return true;
    if (raw.source?.from === 'src/data/threats/catalog.json') return true;
  }

  const list = asArray(threats).filter(isPlainObject);
  if (!list.length) return false;

  const keyedLikeDefault = list.filter((threat: any, idx: number) => {
    const number = threatNumber(threat, idx);
    const stableId = stableIdForThreat(threat, number);
    return (
      /^T-\d{3,4}$/i.test(stableId) && threat?.nameKey === `threat.${stableId.toUpperCase()}.name`
    );
  }).length;
  if (keyedLikeDefault / list.length >= 0.75) return true;

  const sequentialIds = list.filter((threat: any, idx: number) => {
    const number = threatNumber(threat, idx);
    const stableId = stableIdForThreat(threat, number);
    return number >= 1 && number <= 50 && stableId === stableThreatIdFromNumber(number);
  }).length;
  return list.length >= 40 && sequentialIds / list.length >= 0.9;
}

const COMPAT_AUTOSAVE_KEY = 'riskfant_risk_assessment_autosave';

function inspectCompatAutosave(data: any): { autosave: any; errors: string[] } {
  const errors: string[] = [];
  if (!hasOwn(data, 'compat')) return { autosave: {}, errors };
  if (!isPlainObject(data.compat)) {
    return {
      autosave: {},
      errors: ['Baseline compatibility container is malformed'],
    };
  }
  if (!hasOwn(data.compat, 'snapshot')) return { autosave: {}, errors };
  if (!isPlainObject(data.compat.snapshot)) {
    return {
      autosave: {},
      errors: ['Baseline compatibility snapshot is malformed'],
    };
  }

  const snapshot = data.compat.snapshot;
  if (!hasOwn(snapshot, COMPAT_AUTOSAVE_KEY)) return { autosave: {}, errors };
  const rawAutosave = snapshot[COMPAT_AUTOSAVE_KEY];
  const autosave = safeParseJson(rawAutosave);
  if (!autosave) {
    return {
      autosave: {},
      errors: ['Baseline compatibility autosave is malformed'],
    };
  }
  return { autosave, errors };
}

function readCompatAutosave(data: any): any {
  return inspectCompatAutosave(data).autosave;
}

function extractBaselineThreatSource(data: any, compatAutosave = readCompatAutosave(data)): any {
  const modulesThreats = isPlainObject(data?.modules?.threats) ? data.modules.threats : {};

  if (isPlainObject(data?.threats)) return data.threats;
  if (isPlainObject(data?.assessments)) return data.assessments;
  if (isPlainObject(modulesThreats.assessments)) return modulesThreats.assessments;
  if (Array.isArray(modulesThreats.evaluations)) {
    return {
      ...threatEntriesFromEvaluationList(modulesThreats.evaluations),
      ...threatEntriesFromEvaluationList(modulesThreats.customEvaluations),
      ...threatEntriesFromEvaluationList(modulesThreats.orphanEvaluations),
    };
  }
  if (isPlainObject(compatAutosave?.assessments)) return compatAutosave.assessments;
  return null;
}

function extractBaselineCatalog(
  ctx: CompareCtx,
  data: any,
  compatAutosave = readCompatAutosave(data),
): any[] {
  const modulesThreats = isPlainObject(data?.modules?.threats) ? data.modules.threats : {};
  return normalizeCatalogList(
    ctx,
    data?.threatCatalog ||
      data?.baseCatalog ||
      modulesThreats.threatCatalog ||
      modulesThreats.baseCatalog ||
      compatAutosave.threatCatalog ||
      compatAutosave.baseCatalog,
  );
}

function extractBaselineThreatProfileSelection(
  data: any,
  compatAutosave = readCompatAutosave(data),
): any {
  const modulesThreats = isPlainObject(data?.modules?.threats) ? data.modules.threats : {};
  const candidates = [
    data?.threatProfileState,
    modulesThreats.threatProfileState,
    compatAutosave?.threatProfileState,
  ];
  for (const candidate of candidates) {
    if (!isPlainObject(candidate)) continue;
    if (candidate.selection?.applied !== true) continue;
    const result = isPlainObject(candidate.result) ? candidate.result : null;
    if (!result) continue;
    if (
      Array.isArray(result.includedThreatIds) ||
      Array.isArray(result.optionalThreatIds) ||
      Array.isArray(result.hiddenThreatIds)
    ) {
      return cloneJson(result);
    }
  }
  return null;
}

function visibleStableIdsFromSelection(selection: any): Set<string> | null {
  if (!selection || typeof selection !== 'object') return null;
  const ids = [
    ...(Array.isArray(selection.includedThreatIds) ? selection.includedThreatIds : []),
    ...(Array.isArray(selection.optionalThreatIds) ? selection.optionalThreatIds : []),
  ]
    .map((id: any) => String(id || '').trim())
    .filter(Boolean);
  return ids.length ? new Set(ids) : null;
}

function visibleNumbersFromSelection(selection: any): Set<number> | null {
  const stableIds = visibleStableIdsFromSelection(selection);
  if (!stableIds) return null;
  const numbers = new Set<number>();
  for (const id of stableIds) {
    const number = numberFromStableThreatId(id) || numericId(id);
    if (number) numbers.add(number);
  }
  return numbers;
}

function filterCatalogByThreatProfile(catalog: any[], selection: any): any[] {
  const visible = visibleStableIdsFromSelection(selection);
  if (!visible) return catalog;
  return asArray(catalog).filter((threat: any) => {
    const number = threatNumber(threat);
    const stableId = stableIdForThreat(threat, number);
    return visible.has(stableId);
  });
}

function extractBaselineCustomThreats(
  ctx: CompareCtx,
  data: any,
  compatAutosave = readCompatAutosave(data),
): any[] {
  const modulesThreats = isPlainObject(data?.modules?.threats) ? data.modules.threats : {};
  return normalizeCatalogList(
    ctx,
    data?.customThreats || modulesThreats.customThreats || compatAutosave.customThreats || [],
    { defaultBasis: false },
  ).map((item: any) => ({ ...item, custom: true }));
}

type RiskModelStamp = {
  id: string;
  schemaVersion: string;
  canonicalHash: string;
};

type RiskModelStampCandidate = {
  source: string;
  stamp: RiskModelStamp;
};

function activeRiskModelStamp(ctx: CompareCtx): RiskModelStamp {
  const supplied = typeof ctx.getRiskModelStamp === 'function' ? ctx.getRiskModelStamp() : null;
  return {
    id: firstString(supplied?.id, ctx.getRiskModelId?.()),
    schemaVersion: firstString(supplied?.schemaVersion),
    canonicalHash: firstString(supplied?.canonicalHash),
  };
}

function riskModelCompatibilityErrors(ctx: CompareCtx, baseline: RiskModelStamp): string[] {
  const active = activeRiskModelStamp(ctx);
  if (!active.id) return [];
  if (baseline.id !== active.id) {
    return [`Baseline risk model '${baseline.id}' does not match active model '${active.id}'`];
  }

  // A riskfant-default baseline without schemaVersion and canonicalHash is
  // accepted as the default model.
  const unstampedDefault =
    baseline.id === 'riskfant-default' && !baseline.schemaVersion && !baseline.canonicalHash;
  if (unstampedDefault || (!active.schemaVersion && !active.canonicalHash)) return [];

  const errors: string[] = [];
  for (const field of ['schemaVersion', 'canonicalHash'] as const) {
    if (!baseline[field]) {
      errors.push(
        `Baseline risk model '${baseline.id}' is missing ${field} required by the active descriptor`,
      );
    } else if (active[field] && baseline[field] !== active[field]) {
      errors.push(
        `Baseline risk model '${baseline.id}' ${field} '${baseline[field]}' does not match active descriptor '${active[field]}'`,
      );
    }
  }
  return errors;
}

function riskModelScalar(source: string, field: string, value: any, errors: string[]): string {
  if (value == null || value === '') return '';
  if (typeof value !== 'string' && typeof value !== 'number') {
    errors.push(`Baseline risk model stamp '${source}.${field}' is malformed`);
    return '';
  }
  return String(value).trim();
}

function readRiskModelStamp(
  source: string,
  value: any,
  errors: string[],
): RiskModelStampCandidate | null {
  if (value == null) return null;
  if (!isPlainObject(value)) {
    errors.push(`Baseline risk model stamp '${source}' is malformed`);
    return null;
  }

  const id = riskModelScalar(source, 'id', value.id, errors);
  const schemaVersion = riskModelScalar(source, 'schemaVersion', value.schemaVersion, errors);
  const canonicalHash = riskModelScalar(source, 'canonicalHash', value.canonicalHash, errors);
  if (!id) {
    errors.push(`Baseline risk model stamp '${source}.id' is missing`);
    return null;
  }
  return { source, stamp: { id, schemaVersion, canonicalHash } };
}

function extractBaselineRiskModel(
  data: any,
  compatAutosave: any,
  errors: string[],
): RiskModelStamp {
  const candidates: RiskModelStampCandidate[] = [];
  const rootStamp = readRiskModelStamp('riskModel', data?.riskModel, errors);
  if (rootStamp) candidates.push(rootStamp);

  if (data?.riskModelId != null) {
    const id = riskModelScalar('riskModelId', 'id', data.riskModelId, errors);
    if (id) {
      candidates.push({
        source: 'riskModelId',
        stamp: { id, schemaVersion: '', canonicalHash: '' },
      });
    } else {
      errors.push("Baseline risk model stamp 'riskModelId' is missing");
    }
  }

  const compatSource = `compat.snapshot.${COMPAT_AUTOSAVE_KEY}`;
  const compatStamp = readRiskModelStamp(
    `${compatSource}.riskModel`,
    compatAutosave?.riskModel,
    errors,
  );
  if (compatStamp) candidates.push(compatStamp);
  const compatContentStamp = readRiskModelStamp(
    `${compatSource}.contentVersion.riskModel`,
    compatAutosave?.contentVersion?.riskModel,
    errors,
  );
  if (compatContentStamp) candidates.push(compatContentStamp);

  if (!candidates.length) {
    return { id: 'riskfant-default', schemaVersion: '', canonicalHash: '' };
  }

  const resolved: RiskModelStamp = { ...candidates[0].stamp };
  const resolvedSources: Record<keyof RiskModelStamp, string> = {
    id: candidates[0].source,
    schemaVersion: candidates[0].source,
    canonicalHash: candidates[0].source,
  };
  for (const candidate of candidates.slice(1)) {
    for (const field of ['id', 'schemaVersion', 'canonicalHash'] as const) {
      const current = resolved[field];
      const next = candidate.stamp[field];
      if (current && next && current !== next) {
        errors.push(
          `Conflicting baseline risk model stamps: '${resolvedSources[field]}.${field}' is '${current}' but '${candidate.source}.${field}' is '${next}'`,
        );
        continue;
      }
      if (!current && next) {
        resolved[field] = next;
        resolvedSources[field] = candidate.source;
      }
    }
  }
  return resolved;
}

function extractBaselineMeta(data: any, compatAutosave: any, errors: string[]): any {
  const system = isPlainObject(data?.system) ? data.system : {};
  const project = isPlainObject(data?.project) ? data.project : {};
  const basisSystem = isPlainObject(data?.modules?.basis?.system) ? data.modules.basis.system : {};
  const basisModule = isPlainObject(data?.modules?.basis) ? data.modules.basis : {};
  const progress = isPlainObject(data?.modules?.versioning) ? data.modules.versioning : {};
  const progressRuntime = isPlainObject(progress.versioning) ? progress.versioning : {};
  const rootVersioning = isPlainObject(data?.versioning) ? data.versioning : {};
  const catalog = isPlainObject(data?.threatCatalog) ? data.threatCatalog : {};
  const riskModel = extractBaselineRiskModel(data, compatAutosave, errors);

  return {
    projectName: firstString(
      data?.projectName,
      project.name,
      system.name,
      basisSystem.name,
      data?.name,
    ),
    version: firstString(
      data?.docVersion,
      progress.documentVersion,
      basisModule.documentVersion,
      rootVersioning.current,
      rootVersioning.num,
      progressRuntime.current,
      progressRuntime.num,
      progress.currentVersion,
      data?.version,
      data?.appVersion,
    ),
    systemType: firstString(data?.systemType, system.type, project.systemTypes, basisSystem.type),
    deploymentPhase: firstString(
      data?.deploymentPhase,
      system.phase,
      project.deploymentPhase,
      basisSystem.phase,
    ),
    userGroup: firstString(data?.userGroup, system.users, project.userGroup, basisSystem.users),
    owner: firstString(data?.owner, system.owner, project.owner, basisSystem.owner),
    appId: firstString(data?.appId, system.appId, project.appId, basisSystem.appId),
    grcId: firstString(data?.grcId, system.grcId, project.grcRefId, basisSystem.grcId),
    description: firstString(
      data?.description,
      system.desc,
      system.description,
      project.description,
      basisSystem.desc,
    ),
    exportDate: firstString(data?.exportDate),
    catalogName: firstString(catalog.name, data?.catalogName),
    catalogVersion: firstString(catalog.version, catalog.schemaVersion, data?.catalogVersion),
    riskModel,
  };
}

function hasThreatAssessmentSignal(value: any): boolean {
  return (
    isPlainObject(value) &&
    ('relevant' in value ||
      's' in value ||
      isPlainObject(value.brutto) ||
      isPlainObject(value.netto) ||
      isPlainObject(value.inherent) ||
      isPlainObject(value.residual) ||
      isPlainObject(value.modelValues) ||
      typeof value.begruendung === 'string' ||
      typeof value.justification === 'string' ||
      typeof value.neinBegruendung === 'string' ||
      typeof value.nonRelevanceJustification === 'string' ||
      Array.isArray(value.plannedItems) ||
      Array.isArray(value.mitigations))
  );
}

// Plain decimal notation only: '0x10', '1e1', booleans and other non-numeric
// values stay unassessed (null) instead of being coerced by Number().
const PROTECTION_LEVEL_PATTERN = /^\s*-?\d+(\.\d+)?\s*$/;

function finiteProtectionLevel(value: any): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !PROTECTION_LEVEL_PATTERN.test(value)) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function threatEntriesFromEvaluationList(evaluations: any): any {
  const out: Record<string, any> = {};
  if (!Array.isArray(evaluations)) return out;
  evaluations.forEach((item: any) => {
    if (!isPlainObject(item)) return;
    const key = firstString(item.stateKey, item.number, item.id);
    if (!key) return;
    out[key] = isPlainObject(item.rawCanonical)
      ? item.rawCanonical
      : {
          relevant: typeof item.relevant === 'boolean' ? item.relevant : null,
          // A record without the sealed canonical entry contributes relevance
          // and texts; normalizeEntry reads its scoring values as unassessed.
          s: finiteProtectionLevel(item.protectionLevel),
          brutto: item.inherent,
          netto: item.residual,
          begruendung: item.justification,
          neinBegruendung: item.nonRelevanceJustification,
          plannedItems: item.plannedMitigations,
        };
  });
  return out;
}

function sanitizeBaselineThreats(source: any): any {
  if (!isPlainObject(source)) return {};
  const normalized = normalizeThreatsSlice(source);
  const cleanThreats: Record<string, any> = {};
  for (const [tid, tval] of Object.entries(normalized)) {
    if (typeof tid !== 'string' || tid.length > 20) continue;
    if (!hasThreatAssessmentSignal(tval)) continue;
    cleanThreats[tid] = normalizeEntry(tval);
  }
  return cleanThreats;
}

/** Validate + sanitize a baseline export for comparison. */
export function validateBaselineImport(
  ctx: CompareCtx,
  data: any,
): { valid: boolean; errors: string[]; sanitized: any } {
  const errors: string[] = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { valid: false, errors: ['Baseline must be a JSON object'], sanitized: null };
  }

  try {
    if (JSON.stringify(data).length > 5 * 1024 * 1024) {
      return { valid: false, errors: ['Baseline exceeds 5 MB'], sanitized: null };
    }
  } catch {
    return { valid: false, errors: ['Baseline contains circular references'], sanitized: null };
  }

  const compat = inspectCompatAutosave(data);
  errors.push(...compat.errors);
  const meta = extractBaselineMeta(data, compat.autosave, errors);
  const baselineThreatProfileSelection = extractBaselineThreatProfileSelection(
    data,
    compat.autosave,
  );
  const baselineCatalog = filterCatalogByThreatProfile(
    extractBaselineCatalog(ctx, data, compat.autosave),
    baselineThreatProfileSelection,
  );
  const customThreats = extractBaselineCustomThreats(ctx, data, compat.autosave);
  const threatSource = extractBaselineThreatSource(data, compat.autosave);
  const threats = sanitizeBaselineThreats(threatSource);
  errors.push(...riskModelCompatibilityErrors(ctx, meta.riskModel));

  if (!Object.keys(threats).length) {
    errors.push('No baseline threat assessments found in file');
  }
  if (errors.length) {
    return { valid: false, errors, sanitized: null };
  }

  const sanitized = {
    projectName: safeStr(meta.projectName, 500),
    version: safeStr(meta.version, 50),
    systemType: safeStr(meta.systemType, 200),
    deploymentPhase: safeStr(meta.deploymentPhase, 200),
    userGroup: safeStr(meta.userGroup, 200),
    owner: safeStr(meta.owner, 500),
    appId: safeStr(meta.appId, 200),
    grcId: safeStr(meta.grcId, 200),
    description: safeStr(meta.description, 5000),
    exportDate: safeStr(meta.exportDate, 100),
    catalogName: safeStr(meta.catalogName, 300),
    catalogVersion: safeStr(meta.catalogVersion, 100),
    riskModel: {
      id: safeStr(meta.riskModel.id, 100),
      schemaVersion: safeStr(meta.riskModel.schemaVersion, 100),
      canonicalHash: safeStr(meta.riskModel.canonicalHash, 200),
    },
    baselineCatalog,
    customThreats,
    threatProfileSelection: baselineThreatProfileSelection,
    threats,
  };

  return { valid: true, errors, sanitized };
}

function readCurrentCustomThreats(ctx: CompareCtx): any[] {
  const raw = ctx.readRuntimeCustomThreats();
  return normalizeCatalogList(ctx, raw, { defaultBasis: false }).map((item: any) => ({
    ...item,
    custom: true,
  }));
}

function readRuntimeCatalog(ctx: CompareCtx, kind: 'active' | 'default' = 'active'): any[] {
  const fn = kind === 'default' ? ctx.getDefaultCatalog : ctx.getActiveCatalog;
  if (typeof fn !== 'function') return [];
  try {
    return normalizeCatalogList(ctx, fn());
  } catch (err) {
    console.warn(`[RKF-Compare] Could not read ${kind} threat catalog:`, err);
    return [];
  }
}

function readCurrentComparisonCatalog(ctx: CompareCtx): any[] {
  const activeCatalog = readRuntimeCatalog(ctx, 'active');
  let visibleCatalog = activeCatalog;
  try {
    visibleCatalog = ctx.filterThreatsByActiveProfile(activeCatalog);
  } catch (err) {
    console.warn('[RKF-Compare] Could not apply current threat profile filter:', err);
  }
  return [...visibleCatalog, ...readCurrentCustomThreats(ctx)];
}

type CompareSide = {
  relevant: boolean | null | undefined;
  inherent: PanelAssessment | null;
  residual: PanelAssessment | null;
};

function resolveSide(ctx: CompareCtx, entry: any): CompareSide {
  if (!entry) return { relevant: undefined, inherent: null, residual: null };
  const relevant = readRelevant(entry);
  if (relevant !== true) return { relevant, inherent: null, residual: null };
  const resolve =
    typeof ctx.resolveRiskPanel === 'function'
      ? ctx.resolveRiskPanel
      : (e: any, panel: 'inherent' | 'residual') => resolvePanelAssessment(e, panel);
  return { relevant, inherent: resolve(entry, 'inherent'), residual: resolve(entry, 'residual') };
}

/** Score of an assessed panel; every other status yields null (never 0). */
function assessedScore(panel: PanelAssessment | null): number | null {
  if (!panel || panel.status !== 'assessed') return null;
  return typeof panel.score === 'number' && Number.isFinite(panel.score) ? panel.score : null;
}

function panelStatus(panel: PanelAssessment | null): string | null {
  return panel ? panel.status : null;
}

function samePanel(a: PanelAssessment | null, b: PanelAssessment | null): boolean {
  return (
    panelStatus(a) === panelStatus(b) &&
    JSON.stringify(a?.values ?? null) === JSON.stringify(b?.values ?? null)
  );
}

/** Both panels of two sides carry the same status and the same values. */
function samePanels(a: CompareSide, b: CompareSide): boolean {
  return samePanel(a.inherent, b.inherent) && samePanel(a.residual, b.residual);
}

export type ValueChange = 'inherent' | 'protection' | 'values';

/**
 * What changed between two relevant sides with an equal, assessed residual score: the inherent
 * risk, else the shared axis (protection need), else single axis values that add up to the same
 * score. Null when both sides carry the same values.
 */
function valueChange(a: CompareSide, b: CompareSide): ValueChange | null {
  if (samePanels(a, b)) return null;
  if (
    panelStatus(a.inherent) !== panelStatus(b.inherent) ||
    assessedScore(a.inherent) !== assessedScore(b.inherent)
  )
    return 'inherent';
  const own = new Set(a.residual?.ownAxes ?? []);
  const shared = Object.keys(a.residual?.values ?? {}).filter((key) => !own.has(key));
  return shared.some((key) => a.residual?.values?.[key] !== b.residual?.values?.[key])
    ? 'protection'
    : 'values';
}

function sortById(a: any, b: any): number {
  return Number(a.displayId) - Number(b.displayId);
}

function defaultThreatMeta(ctx: CompareCtx, id: number): any {
  return normalizeCatalogThreat(
    ctx,
    { id, name: `${label(ctx, 'threat.label', 'Threat')} ${id}` },
    Number(id) - 1,
  );
}

function catalogThreatById(catalog: any[], id: number): any {
  return asArray(catalog).find((threat: any) => threatNumber(threat) === id) || null;
}

/** A row is one threat: an own threat and a catalogue threat with the same number are two. */
const rowKey = (id: number, custom: boolean): string => `${custom ? 'own' : 'catalog'}:${id}`;

function putThreat(
  map: Map<string, any>,
  threat: any,
  side: 'current' | 'baseline',
  id = threatNumber(threat),
  key = rowKey(id, threat?.custom === true),
): void {
  if (!id) return;
  const existing = map.get(key) || { id, current: null, baseline: null, baselineId: id };
  existing[side] = threat;
  if (side === 'baseline') existing.baselineId = threatNumber(threat);
  map.set(key, existing);
}

/**
 * Number of an own threat of the baseline in the current assessment. Replacing the catalogue can
 * renumber an own threat; it is recognised by its name, when that name is unambiguous.
 */
function currentOwnNumber(threat: any, currentOwn: any[], baselineOwn: any[]): number {
  const id = threatNumber(threat);
  if (currentOwn.some((item) => threatNumber(item) === id)) return id;
  const name = String(threat?.name || '').trim();
  const named = (list: any[]) => list.filter((item) => String(item?.name || '').trim() === name);
  const candidates = named(currentOwn).filter(
    (item) => !baselineOwn.some((other) => threatNumber(other) === threatNumber(item)),
  );
  return name && candidates.length === 1 && named(baselineOwn).length === 1
    ? threatNumber(candidates[0])
    : id;
}

/**
 * Put a catalogue threat of the baseline next to the same threat of today (threat-identity.ts). When
 * the current catalogue has another threat under its number, the two become a removed and an added
 * row, both marked `replaced`: their ratings are never set against each other.
 */
function putBaselineCatalogThreat(map: Map<string, any>, threat: any, current: any[]): void {
  const same = current.find((item: any) => isSameThreat(item, threat));
  if (same) {
    putThreat(map, threat, 'baseline', threatNumber(same), rowKey(threatNumber(same), false));
    return;
  }
  const id = threatNumber(threat);
  const taken = map.get(rowKey(id, false));
  if (!taken?.current) {
    putThreat(map, threat, 'baseline');
    return;
  }
  taken.replaced = true;
  putThreat(map, threat, 'baseline', id, `replaced:${id}`);
  map.get(`replaced:${id}`).replaced = true;
}

/** Build the Step-4 comparison delta rows from a sanitized baseline. */
export function buildComparisonRows(ctx: CompareCtx, baseline: any): any[] {
  const baselineRiskModel: RiskModelStamp = {
    id: firstString(baseline?.riskModel?.id, baseline?.riskModelId, 'riskfant-default'),
    schemaVersion: firstString(baseline?.riskModel?.schemaVersion),
    canonicalHash: firstString(baseline?.riskModel?.canonicalHash),
  };
  const modelErrors = riskModelCompatibilityErrors(ctx, baselineRiskModel);
  if (modelErrors.length) throw new Error(modelErrors.join('; '));
  const currentThreats = normalizeThreatsSlice(ctx.getState('threats') || {});
  const baselineThreats = normalizeThreatsSlice(baseline?.threats || {});
  const defaultCatalog = readRuntimeCatalog(ctx, 'default');
  const baselineCatalog = baseline?.baselineCatalog?.length
    ? baseline.baselineCatalog
    : defaultCatalog;
  const currentCatalog = readCurrentComparisonCatalog(ctx);
  const baselineOwn = normalizeCatalogList(ctx, baseline?.customThreats || [], {
    defaultBasis: false,
  }).map((item: any) => ({ ...item, custom: true }));
  const currentOwn = currentCatalog.filter((item: any) => item?.custom === true);
  const currentBase = currentCatalog.filter((item: any) => item?.custom !== true);
  const baselineVisibleIds = visibleNumbersFromSelection(baseline?.threatProfileSelection);

  const byId = new Map<string, any>();
  currentCatalog.forEach((threat) => putThreat(byId, threat, 'current'));
  baselineCatalog.forEach((threat: any) => putBaselineCatalogThreat(byId, threat, currentBase));
  // Numbers of the baseline that already have their row.
  const placed = new Set(baselineCatalog.map((threat: any) => threatNumber(threat)));
  baselineOwn.forEach((threat: any) =>
    putThreat(byId, threat, 'baseline', currentOwnNumber(threat, currentOwn, baselineOwn)),
  );
  const baselineOwnNumbers = new Set(baselineOwn.map((threat: any) => threatNumber(threat)));

  for (const key of Object.keys(baselineThreats)) {
    const id = numberFromStableThreatId(key) || numericId(key);
    if (id && baselineVisibleIds && !baselineVisibleIds.has(id)) continue;
    if (!id || baselineOwnNumbers.has(id) || placed.has(id)) continue;
    const known = catalogThreatById(defaultCatalog, id);
    // Without any catalogue of the baseline the number is all there is to go by.
    if (known || baselineCatalog.length)
      putBaselineCatalogThreat(byId, known || defaultThreatMeta(ctx, id), currentBase);
    else putThreat(byId, defaultThreatMeta(ctx, id), 'baseline', id, rowKey(id, false));
  }

  return Array.from(byId.values())
    .map(({ id, baselineId, current, baseline: old, replaced }) => {
      const threat = current || old || defaultThreatMeta(ctx, id);
      const currentEntry = current ? readThreatEntry(currentThreats, id) : undefined;
      const baselineEntry = old ? readThreatEntry(baselineThreats, baselineId) : undefined;
      // A threat listed in a side's catalog without an entry
      // is undecided (null), exactly like a blank entry; `undefined` stays
      // reserved for threats missing from that side's catalog (added/removed).
      const currentRelevant = current
        ? currentEntry
          ? readRelevant(currentEntry)
          : null
        : undefined;
      const baselineRelevant = old
        ? baselineEntry
          ? readRelevant(baselineEntry)
          : null
        : undefined;
      const currentSide = resolveSide(ctx, currentEntry);
      const baselineSide = resolveSide(ctx, baselineEntry);
      const currentScore = assessedScore(currentSide.residual);
      const baselineScore = assessedScore(baselineSide.residual);
      const currentInherent = assessedScore(currentSide.inherent);
      const baselineInherent = assessedScore(baselineSide.inherent);
      // Once either applicable side has a residual panel that is not
      // assessed, the row is a status change; scores are compared only
      // between two assessed panels.
      // Two sides that are both not assessed are a change only when their
      // panel status or values differ (an identical open panel is no delta).
      const assessmentStatusChanged =
        currentRelevant === true &&
        baselineRelevant === true &&
        (currentScore === null || baselineScore === null) &&
        !samePanels(currentSide, baselineSide);

      let deltaType = 'same';
      if (!old && current) deltaType = 'added';
      else if (old && !current) deltaType = 'removed';
      else if (currentRelevant !== baselineRelevant) deltaType = 'status';
      else if (assessmentStatusChanged) deltaType = 'status';
      else if (currentScore !== null && baselineScore !== null) {
        if (currentScore < baselineScore) deltaType = 'better';
        if (currentScore > baselineScore) deltaType = 'worse';
      }
      // An equal residual score does not mean an unchanged assessment.
      const change = deltaType === 'same' ? valueChange(currentSide, baselineSide) : null;
      if (change) deltaType = 'values';

      let delta: number | null = null;
      if (currentScore !== null && baselineScore !== null) delta = currentScore - baselineScore;

      return {
        id,
        threatId: String(id),
        stableId: threat.stableId || stableThreatIdFromNumber(id),
        displayId: id,
        nameKey: threat.nameKey || '',
        descKey: threat.descKey || '',
        name: threat.name,
        description: threat.description || threat.desc || '',
        phaseId: ctx.normalizePhaseId(threat.phaseId || threat.phase || threat.phaseLabel),
        phaseLabel: ctx.displayPhaseLabel(
          [threat.phaseId, threat.phaseLabel, threat.phase],
          ctx.t,
          'production',
        ),
        phase: ctx.displayPhaseLabel(
          [threat.phaseId, threat.phaseLabel, threat.phase],
          ctx.t,
          'production',
        ),
        custom: threat.custom === true,
        mappings: {
          ...structuredExtraMappings(threat),
          owasp: threat.owasp || '',
          mitre: threat.mitre || '',
          nist: threat.nist || '',
          euAiAct: threat.eu_ai_act || '',
          gdpr: threat.gdpr || '',
          iso42001: threat.iso42001 || '',
          iso27001: threat.iso27001 || '',
          bsi: threat.bsi || '',
          biml: threat.biml || '',
        },
        current: {
          score: currentScore,
          inherentScore: currentInherent,
          relevant: currentRelevant,
          residualStatus: panelStatus(currentSide.residual),
          inherentStatus: panelStatus(currentSide.inherent),
        },
        baseline: {
          score: baselineScore,
          inherentScore: baselineInherent,
          relevant: baselineRelevant,
          residualStatus: panelStatus(baselineSide.residual),
          inherentStatus: panelStatus(baselineSide.inherent),
        },
        delta,
        deltaType,
        valueChange: change,
        // The number stands for another threat in the baseline than today.
        replaced: replaced === true,
      };
    })
    .sort(sortById);
}
