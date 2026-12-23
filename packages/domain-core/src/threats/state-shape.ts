/**
 * @file threats/state-shape.ts
 *
 * Canonical shape + normalisation layer for the threat state slice. The SPA
 * reaches it through the re-export bridge src/data/threats/state-shape.js.
 *
 * Canonical stored entry (state shape version 1, capability
 * threat-assessment-state.v1): relevant/s/brutto/netto/begruendung/
 * neinBegruendung/plannedItems/modelValues/assessmentState, keyed by the numeric
 * threat id. Input may also use the alias keys
 * inherent/residual/justification/nonRelevanceJustification/mitigations/
 * plannedMitigations; normalisation maps them onto the canonical keys.
 *
 * All helpers are pure: they never mutate their input.
 *
 * Assessment state:
 *  - Unassessed scoring axes are stored as `null`; a stored 0 is a deliberate
 *    value. `blankEntry()` therefore starts every axis with `null`.
 *  - Every canonical entry carries a fully written `assessmentState` block
 *    (origin per panel, seal over the value form).
 *  - Scoring values are trusted only together with a valid block whose seal
 *    matches them. An entry without such a block (a hand edit or another
 *    writer) keeps its relevance, texts and measures, but its scoring axes
 *    read as unassessed (`null`). Values are never invented.
 *  - The numeric read helpers (readS/readInherent/readResidual) return numbers:
 *    `null` reads as 0 there. Status decisions belong to the resolver in
 *    risk-model/evaluation.ts (resolvePanelAssessment).
 */

import { THREAT_ASSESSMENT_STATE_SCHEMA_VERSION } from '../contracts.js';

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyEntry = any;

// ─── Version ──────────────────────────────────────────────────────────────────

/** Version of the canonical stored state shape (label; not written into entries). */
export const CANONICAL_STATE_VERSION: number = THREAT_ASSESSMENT_STATE_SCHEMA_VERSION;

// ─── Key compatibility ────────────────────────────────────────────────────────

/** Convert a numeric threat id (the stored slice key) to its stable catalogue id. */
export function stableThreatIdFromNumber(value: string | number): string | null {
  const n = Number(value);
  if (!Number.isInteger(n) || n < 1) return null;
  return `T-${String(n).padStart(3, '0')}`;
}

/** Convert a stable catalogue id (`T-001`) to the numeric threat id. */
export function numberFromStableThreatId(value: string | number): number | null {
  const match = String(value || '')
    .trim()
    .match(/^T-(\d{1,4})$/i);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Return all accepted keys for a threat id, ordered by preferred lookup.
 * Stable ids are checked first, then numeric ids.
 */
export function threatStateKeys(id: string | number): string[] {
  if (id == null || id === '') return [];
  const stable = numberFromStableThreatId(id)
    ? String(id).trim().toUpperCase()
    : stableThreatIdFromNumber(id);
  const numeric = numberFromStableThreatId(id) || Number(id);
  const keys: string[] = [];
  if (stable) keys.push(stable);
  if (Number.isInteger(numeric) && numeric > 0) keys.push(String(numeric));
  const raw = String(id).trim();
  if (raw && !keys.includes(raw)) keys.push(raw);
  return keys;
}

/** Read a threat entry from a slice using either stable or numeric ids. */
export function readThreatEntry(slice: AnyEntry, id: string | number): AnyEntry | undefined {
  if (!slice || typeof slice !== 'object') return undefined;
  for (const key of threatStateKeys(id)) {
    const value = slice[key];
    if (value && typeof value === 'object' && !Array.isArray(value)) return value;
  }
  return undefined;
}

/**
 * Write a threat entry back to a slice. The numeric id is the stored key;
 * stable ids are accepted on input.
 */
export function withThreatEntry(slice: AnyEntry, id: string | number, entry: AnyEntry): AnyEntry {
  const base = slice && typeof slice === 'object' ? { ...slice } : {};
  const numeric = numberFromStableThreatId(id) || Number(id);
  const key = Number.isInteger(numeric) && numeric > 0 ? String(numeric) : String(id);
  base[key] = normalizeEntry(entry);
  return base;
}

// ─── Factories & predicates ───────────────────────────────────────────────────

// ─── Assessment-state block (threat-assessment-state.v1) ──────────────────

/** Version of the per-entry `assessmentState` block. */
export const ASSESSMENT_STATE_BLOCK_VERSION = 1;

/** Allowed value provenance of a panel. */
export const ASSESSMENT_ORIGINS: readonly string[] = Object.freeze(['user', 'inherent-copy']);

export type AssessmentPanel = 'inherent' | 'residual';
export type AssessmentOrigin = 'user' | 'inherent-copy';

export interface AssessmentPanelState {
  origin: AssessmentOrigin | null;
}

export interface AssessmentStateBlock {
  v: 1;
  inherent: AssessmentPanelState;
  residual: AssessmentPanelState;
  seal: string;
}

const PANELS: AssessmentPanel[] = ['inherent', 'residual'];
const CLASSIC_PANEL_KEY: Record<AssessmentPanel, 'brutto' | 'netto'> = {
  inherent: 'brutto',
  residual: 'netto',
};
const CLASSIC_OWN_AXES = ['lto', 'vf'] as const;
const MODEL_BUCKETS = ['shared', 'inherent', 'residual'] as const;

function isRecord(value: any): boolean {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function hasExactKeys(value: any, keys: string[]): boolean {
  if (!isRecord(value)) return false;
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((k) => Object.hasOwn(value, k));
}

/**
 * Coerce a stored axis value into `number | null`. `null`, `undefined`, empty
 * strings, booleans and non-finite values are "not set" (`null`). Numeric
 * strings (for example from imported files) are accepted.
 */
function axisValue(value: any): number | null {
  if (value === null || value === undefined || typeof value === 'boolean') return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * `pick` precedence for axis reads: the first PRESENT value wins (`undefined`,
 * `null` and `NaN` are absent, exactly as in `pick`) and is then coerced via
 * `axisValue`. A present but unusable value (e.g. `''`) therefore reads as
 * `null` and does NOT fall back to an alias, matching `pick`, which also stops
 * at it.
 */
function pickAxis(...xs: any[]): number | null {
  for (const x of xs) {
    if (x === undefined || x === null) continue;
    if (typeof x === 'number' && Number.isNaN(x)) continue;
    return axisValue(x);
  }
  return null;
}

function isFiniteNumber(value: any): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

// A JSON own key `__proto__` would rewire the interface of a plain object on
// assignment and silently vanish; axis keys never use it, so it is rejected.
function isReservedAxisKey(key: string): boolean {
  return key === '__proto__';
}

function normalizeModelBucket(bucket: any): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  if (!isRecord(bucket)) return out;
  for (const key of Object.keys(bucket)) {
    if (isReservedAxisKey(key)) continue;
    out[key] = axisValue(bucket[key]);
  }
  return out;
}

function sortedBucket(bucket: any): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  if (!isRecord(bucket)) return out;
  for (const key of Object.keys(bucket).sort()) {
    if (isReservedAxisKey(key)) continue;
    const v = bucket[key];
    out[key] = isFiniteNumber(v) ? v : null;
  }
  return out;
}

function freshPanelState(): AssessmentPanelState {
  return { origin: null };
}

function copyPanelState(state: any): AssessmentPanelState {
  return { origin: state.origin ?? null };
}

/**
 * Canonical value form covered by the seal: `{s, brutto, netto, modelValues}`
 * including `null`, keys sorted. The seal deliberately excludes relevance,
 * texts and the block itself.
 */
function canonicalValueForm(entry: AnyEntry): string {
  const e = isRecord(entry) ? entry : {};
  const panel = (p: any) => ({
    lto: isFiniteNumber(p?.lto) ? p.lto : null,
    vf: isFiniteNumber(p?.vf) ? p.vf : null,
  });
  const mv = isRecord(e.modelValues) ? e.modelValues : {};
  return JSON.stringify({
    brutto: panel(e.brutto),
    modelValues: {
      inherent: sortedBucket(mv.inherent),
      residual: sortedBucket(mv.residual),
      shared: sortedBucket(mv.shared),
    },
    netto: panel(e.netto),
    s: isFiniteNumber(e.s) ? e.s : null,
  });
}

/**
 * FNV-1a-32 (hex, 8 characters) over the canonical value form (UTF-16 code
 * units). Isomorphic: no crypto, no globals. This is a change detector for
 * writes that bypass the writers below, not a security control.
 */
export function computeAssessmentSeal(entry: AnyEntry): string {
  const text = canonicalValueForm(entry);
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

function validPanelState(state: any): boolean {
  if (!hasExactKeys(state, ['origin'])) return false;
  return state.origin === null || ASSESSMENT_ORIGINS.includes(state.origin);
}

/**
 * Structural validation of an `assessmentState` block (schema
 * threat-assessment-state.v1, additionalProperties:false). The seal is only
 * checked for shape here; whether it matches the values is decided in
 * normalizeEntry.
 */
export function validateAssessmentStateBlock(block: any): boolean {
  if (!hasExactKeys(block, ['v', 'inherent', 'residual', 'seal'])) return false;
  if (block.v !== ASSESSMENT_STATE_BLOCK_VERSION) return false;
  if (typeof block.seal !== 'string' || !/^[0-9a-f]{8}$/.test(block.seal)) return false;
  return validPanelState(block.inherent) && validPanelState(block.residual);
}

function classicPanelHasFinite(entry: AnyEntry, panel: AssessmentPanel): boolean {
  const src = entry[CLASSIC_PANEL_KEY[panel]] || {};
  return CLASSIC_OWN_AXES.some((axis) => isFiniteNumber(src[axis]));
}

function modelPanelHasFinite(entry: AnyEntry, panel: AssessmentPanel): boolean {
  const bucket = entry.modelValues?.[panel];
  return isRecord(bucket) && Object.values(bucket).some(isFiniteNumber);
}

function sealEntry(entry: AnyEntry): AnyEntry {
  entry.assessmentState = { ...entry.assessmentState, seal: computeAssessmentSeal(entry) };
  return entry;
}

/** Build a fresh canonical entry: all axes unassessed (`null`), neutral relevance, sealed block. */
export function blankEntry(): AnyEntry {
  const entry: AnyEntry = {
    relevant: null,
    s: null,
    brutto: { lto: null, vf: null },
    netto: { lto: null, vf: null },
    begruendung: '',
    neinBegruendung: '',
    plannedItems: [],
    modelValues: { shared: {}, inherent: {}, residual: {} },
    assessmentState: {
      v: ASSESSMENT_STATE_BLOCK_VERSION,
      inherent: freshPanelState(),
      residual: freshPanelState(),
      seal: '',
    },
  };
  return sealEntry(entry);
}

/** Does this entry expose alias keys (inherent/residual/justification/mitigations)? */
export function isAliasShape(e: AnyEntry): boolean {
  return !!(
    e &&
    typeof e === 'object' &&
    ((e.inherent && typeof e.inherent === 'object') ||
      (e.residual && typeof e.residual === 'object') ||
      typeof e.justification === 'string' ||
      Array.isArray(e.mitigations))
  );
}

/** Does this entry expose canonical keys (brutto/netto/begruendung/plannedItems/neinBegruendung)? */
export function isCanonicalShape(e: AnyEntry): boolean {
  return !!(
    e &&
    typeof e === 'object' &&
    ((e.brutto && typeof e.brutto === 'object') ||
      (e.netto && typeof e.netto === 'object') ||
      typeof e.begruendung === 'string' ||
      Array.isArray(e.plannedItems) ||
      typeof e.neinBegruendung === 'string')
  );
}

// ─── Normalisation ────────────────────────────────────────────────────────────

/**
 * Planned mitigation item shape ({ source, text }, optionally with richer
 * governance fields preserved across import/export).
 */
export interface PlannedMitigationItem {
  source: 'recommended' | 'custom';
  text: string;
  status?: 'open' | 'in_progress' | 'done' | 'blocked';
  owner?: string;
  dueDate?: string;
  evidence?: string | string[];
  controlId?: string;
}

/** Coerce any value expected to be a scoring integer into a plain number (fallback 0). */
function num(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

/** Pick the first defined value. Unlike `??`, this is n-ary and skips NaN too. */
function pick(...xs: any[]): any {
  for (const x of xs) {
    if (x === undefined || x === null) continue;
    if (typeof x === 'number' && Number.isNaN(x)) continue;
    return x;
  }
  return undefined;
}

function optionalString(...xs: any[]): string {
  const v = pick(...xs);
  if (v === undefined || v === null) return '';
  const s = String(v).trim();
  return s;
}

function normalizePlannedStatus(value: any): string {
  const raw = optionalString(value).toLowerCase();
  if (!raw) return '';
  if (raw === 'open' || raw === 'offen' || raw === 'todo' || raw === 'to_do') return 'open';
  if (
    raw === 'in_progress' ||
    raw === 'in-progress' ||
    raw === 'in progress' ||
    raw === 'umsetzung'
  )
    return 'in_progress';
  if (raw === 'done' || raw === 'complete' || raw === 'completed' || raw === 'geschlossen')
    return 'done';
  if (raw === 'blocked' || raw === 'blockiert') return 'blocked';
  return '';
}

function normalizeEvidence(value: any): string | string[] | undefined {
  if (Array.isArray(value)) {
    const entries = value.map((x) => String(x || '').trim()).filter(Boolean);
    return entries.length ? entries : undefined;
  }
  const text = optionalString(value);
  return text || undefined;
}

/** Normalize a planned mitigation while preserving optional governance fields. */
export function normalizePlannedItem(
  value: any,
  defaultSource: 'recommended' | 'custom' = 'custom',
  opts: { dropEmpty?: boolean } = {},
): PlannedMitigationItem | null {
  const raw = value && typeof value === 'object' ? value : { text: value };
  const hasText = typeof raw.text === 'string';
  const fallbackText = optionalString(raw.name, raw.title, raw.label);
  if (!hasText && !fallbackText) return null;
  const text = hasText ? raw.text : fallbackText;
  if (opts.dropEmpty && !text) return null;

  const item: PlannedMitigationItem = {
    source: raw.source === 'recommended' ? 'recommended' : defaultSource,
    text,
  };

  const status = normalizePlannedStatus(raw.status);
  if (status) item.status = status as PlannedMitigationItem['status'];

  const owner = optionalString(raw.owner, raw.responsible, raw.verantwortlich);
  if (owner) item.owner = owner;

  const dueDate = optionalString(raw.dueDate, raw.due, raw.date, raw.faellig, raw.fällig);
  if (dueDate) item.dueDate = dueDate;

  const evidence = normalizeEvidence(raw.evidence || raw.nachweis);
  if (evidence) item.evidence = evidence;

  const controlId = optionalString(
    raw.controlId,
    raw.controlID,
    raw.control_id,
    raw.control,
    raw.controlRef,
    raw.kontrollId,
  );
  if (controlId) item.controlId = controlId;

  return item;
}

function normalizePlannedItems(
  items: any,
  defaultSource: 'recommended' | 'custom' = 'custom',
  opts: { dropEmpty?: boolean } = {},
): PlannedMitigationItem[] {
  return Array.isArray(items)
    ? (items
        .map((x) => normalizePlannedItem(x, defaultSource, opts))
        .filter(Boolean) as PlannedMitigationItem[])
    : [];
}

interface EntryValues {
  s: number | null;
  brutto: { lto: number | null; vf: number | null };
  netto: { lto: number | null; vf: number | null };
  modelValues: {
    shared: Record<string, number | null>;
    inherent: Record<string, number | null>;
    residual: Record<string, number | null>;
  };
}

function readModelValues(raw: AnyEntry): EntryValues['modelValues'] {
  const mv = isRecord(raw.modelValues) ? raw.modelValues : {};
  return {
    shared: normalizeModelBucket(mv.shared),
    inherent: normalizeModelBucket(mv.inherent),
    residual: normalizeModelBucket(mv.residual),
  };
}

/**
 * Value read for entries with a block (alias rule): an own canonical key
 * that is present wins against the alias keys, even when it holds `null`.
 */
function readValuesOwnKeys(raw: AnyEntry): EntryValues {
  const own = (obj: any, key: string, ...aliases: any[]): number | null =>
    isRecord(obj) && Object.hasOwn(obj, key) ? axisValue(obj[key]) : pickAxis(...aliases);
  const inherentSrc = raw.inherent || {};
  const residualSrc = raw.residual || {};
  return {
    s: Object.hasOwn(raw, 's')
      ? axisValue(raw.s)
      : pickAxis(raw.residual && raw.residual.s, raw.inherent && raw.inherent.s),
    brutto: {
      lto: own(raw.brutto, 'lto', inherentSrc.lto),
      vf: own(raw.brutto, 'vf', inherentSrc.vf),
    },
    netto: {
      lto: own(raw.netto, 'lto', residualSrc.lto),
      vf: own(raw.netto, 'vf', residualSrc.vf),
    },
    modelValues: readModelValues(raw),
  };
}

/**
 * Values of an entry whose block is missing, invalid or does not match its
 * values: every scoring axis is unassessed. Model axis keys are kept so a
 * store merge cannot leave stale values behind.
 */
function unassessedValues(raw: AnyEntry): EntryValues {
  const modelValues = readModelValues(raw);
  for (const bucket of MODEL_BUCKETS) {
    for (const key of Object.keys(modelValues[bucket])) modelValues[bucket][key] = null;
  }
  return {
    s: null,
    brutto: { lto: null, vf: null },
    netto: { lto: null, vf: null },
    modelValues,
  };
}

/**
 * Accept any entry (canonical keys, alias keys, mixed, or undefined) and
 * produce a canonical entry with a complete `assessmentState` block. Never
 * mutates the input. Idempotent.
 *
 * A block is trusted only when it is structurally valid AND its seal matches
 * the values read under the own-key alias rule. Otherwise the scoring axes
 * are unassessed (fail-closed) and the entry gets a fresh sealed block, so
 * the next run takes the trusted path.
 */
export function normalizeEntry(raw: AnyEntry): AnyEntry {
  if (!raw || typeof raw !== 'object') return blankEntry();
  const base: AnyEntry = {
    relevant: null,
    s: null,
    brutto: { lto: null, vf: null },
    netto: { lto: null, vf: null },
    begruendung: '',
    neinBegruendung: '',
    plannedItems: [],
  };

  // ── relevant ──
  if (typeof raw.relevant === 'boolean') {
    base.relevant = raw.relevant;
  } else if (raw.relevant === null) {
    base.relevant = null;
  }

  // ── scoring values + block ──
  let values: EntryValues | null = null;
  let state: AssessmentStateBlock | null = null;
  if (validateAssessmentStateBlock(raw.assessmentState)) {
    const candidate = readValuesOwnKeys(raw);
    if (computeAssessmentSeal(candidate) === raw.assessmentState.seal) {
      values = candidate;
      state = {
        v: ASSESSMENT_STATE_BLOCK_VERSION,
        inherent: copyPanelState(raw.assessmentState.inherent),
        residual: copyPanelState(raw.assessmentState.residual),
        seal: raw.assessmentState.seal,
      };
    }
  }
  if (!values || !state) {
    values = unassessedValues(raw);
    state = {
      v: ASSESSMENT_STATE_BLOCK_VERSION,
      inherent: freshPanelState(),
      residual: freshPanelState(),
      seal: '',
    };
  }
  base.s = values.s;
  base.brutto = values.brutto;
  base.netto = values.netto;

  // ── justification text ──
  const begr = pick(raw.begruendung, raw.justification);
  base.begruendung = typeof begr === 'string' ? begr : '';

  const nbegr = pick(raw.neinBegruendung, raw.nonRelevanceJustification);
  base.neinBegruendung = typeof nbegr === 'string' ? nbegr : '';

  // ── planned mitigations ──
  if (Array.isArray(raw.plannedItems)) {
    base.plannedItems = normalizePlannedItems(raw.plannedItems);
  } else if (Array.isArray(raw.plannedMitigations)) {
    base.plannedItems = normalizePlannedItems(raw.plannedMitigations);
  } else if (Array.isArray(raw.mitigations)) {
    // Alias key: array of strings, default source=custom
    base.plannedItems = normalizePlannedItems(raw.mitigations, 'custom', { dropEmpty: true });
  }

  // ── optional plain-text mitigation note (project file `mitigationNote`) ──
  if (typeof raw.massnahmen === 'string' && raw.massnahmen) {
    base.massnahmen = raw.massnahmen;
  }

  // ── generic per-axis values for risk models other than the classic one (e.g. 3×3) ──
  // Always written out (number | null per axis key), so a store merge can never
  // leave stale keys behind.
  base.modelValues = values.modelValues;

  // ── assessment-state block (always complete) ──
  if (!state.seal) state.seal = computeAssessmentSeal(base);
  base.assessmentState = state;

  return base;
}

/**
 * Normalise an entire threats slice (`{ [id]: entry, ... }`) to the canonical
 * shape, keyed by numeric threat id. Returns a NEW object; the input slice is
 * untouched. Non-object values and meta-keys are passed through.
 */
export function normalizeThreatsSlice(slice: AnyEntry): AnyEntry {
  if (!slice || typeof slice !== 'object') return {};
  const out: AnyEntry = {};
  for (const [key, value] of Object.entries(slice) as Array<[string, any]>) {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      if (
        isCanonicalShape(value) ||
        isAliasShape(value) ||
        'relevant' in value ||
        's' in value ||
        'modelValues' in value ||
        'assessmentState' in value
      ) {
        const numericId = numberFromStableThreatId(key);
        const targetKey = numericId ? String(numericId) : key;
        out[targetKey] = normalizeEntry(value);
        continue;
      }
    }
    out[key] = value; // counters & misc meta - pass through
  }
  return out;
}

// ─── Read helpers ─────────────────────────────────────────────────────────────

/** Return the canonical `relevant` flag (`true` / `false` / `null`). */
export function readRelevant(e: AnyEntry): boolean | null {
  if (!e || typeof e !== 'object') return null;
  if (typeof e.relevant === 'boolean') return e.relevant;
  return null;
}

/** Return the canonical S (protection level). */
export function readS(e: AnyEntry): number {
  if (!e || typeof e !== 'object') return 0;
  // Own-key rule: with a valid block, a present own `s` wins even when null,
  // so leftover alias values (`residual.s`/`inherent.s`) never resurface.
  if (validateAssessmentStateBlock(e.assessmentState) && Object.hasOwn(e, 's')) {
    return num(pick(e.s, 0));
  }
  return num(pick(e.s, e.residual && e.residual.s, e.inherent && e.inherent.s, 0));
}

/** Return the canonical inherent-risk block `{ lto, vf, s, score }` (score = lto+vf+s). */
export function readInherent(e: AnyEntry): { lto: number; vf: number; s: number; score: number } {
  const s = readS(e);
  const src = (e && e.brutto) || (e && e.inherent) || {};
  const lto = num(pick(src.lto, 0));
  const vf = num(pick(src.vf, 0));
  return { lto, vf, s, score: lto + vf + s };
}

/** Return the canonical residual-risk block `{ lto, vf, s, score }` (score = lto+vf+s). */
export function readResidual(e: AnyEntry): { lto: number; vf: number; s: number; score: number } {
  const s = readS(e);
  const src = (e && e.netto) || (e && e.residual) || {};
  const lto = num(pick(src.lto, 0));
  const vf = num(pick(src.vf, 0));
  return { lto, vf, s, score: lto + vf + s };
}

/** Return the risk-justification text (empty string if none). */
export function readJustification(e: AnyEntry): string {
  if (!e || typeof e !== 'object') return '';
  const v = pick(e.begruendung, e.justification);
  return typeof v === 'string' ? v : '';
}

/** Return the non-relevance-justification text (empty string if none). */
export function readNonRelevanceJustification(e: AnyEntry): string {
  if (!e || typeof e !== 'object') return '';
  const v = pick(e.neinBegruendung, e.nonRelevanceJustification);
  return typeof v === 'string' ? v : '';
}

/**
 * Return the planned-mitigation items. Each item always has `{ source, text }`
 * and may carry future governance fields.
 */
export function readPlannedItems(e: AnyEntry): PlannedMitigationItem[] {
  if (!e || typeof e !== 'object') return [];
  if (Array.isArray(e.plannedItems)) {
    return normalizePlannedItems(e.plannedItems);
  }
  if (Array.isArray(e.plannedMitigations)) {
    return normalizePlannedItems(e.plannedMitigations);
  }
  if (Array.isArray(e.mitigations)) {
    return normalizePlannedItems(e.mitigations, 'custom', { dropEmpty: true });
  }
  return [];
}

/** Return planned mitigations as plain strings (mostly for exports). */
export function readMitigationTexts(e: AnyEntry): string[] {
  return readPlannedItems(e).map((x) => x.text);
}

/**
 * Whether an entry carries user-authored assessment data that must remain
 * auditable even when a profile hides the threat from the active working set.
 *
 * The entry is normalized first, so values without a matching seal do not
 * count. A shared S (e.g. a global S write) counts only together with a set
 * own axis; the assessment-state block itself never counts.
 */
export function hasThreatAssessmentData(e: AnyEntry): boolean {
  if (!e || typeof e !== 'object') return false;
  const n = normalizeEntry(e);
  const hasOwnAxis = PANELS.some(
    (panel) => classicPanelHasFinite(n, panel) || modelPanelHasFinite(n, panel),
  );
  return Boolean(
    readRelevant(n) !== null ||
    hasOwnAxis ||
    readJustification(n) ||
    readNonRelevanceJustification(n) ||
    readPlannedItems(n).length ||
    e.massnahmen ||
    e.comment,
  );
}

// ─── Write helpers (canonical shape) ──────────────────────────────────────────

/** Produce a new entry with the given relevance value. */
export function withRelevant(e: AnyEntry, relevant: boolean | null): AnyEntry {
  const base = normalizeEntry(e);
  base.relevant = typeof relevant === 'boolean' ? relevant : null;
  return base;
}

/** Mark a write to an own axis of `panel`: the origin becomes `user`. */
function markOwnAxisWrite(base: AnyEntry, panel: AssessmentPanel): void {
  const state = base.assessmentState;
  const next: AssessmentStateBlock = {
    v: ASSESSMENT_STATE_BLOCK_VERSION,
    inherent: copyPanelState(state.inherent),
    residual: copyPanelState(state.residual),
    seal: state.seal,
  };
  next[panel].origin = 'user';
  base.assessmentState = next;
}

/**
 * Produce a new entry with the given S value (protection level). Clamped to
 * 0..3; `null` clears it. S is shared: no panel origin is touched.
 */
export function withS(e: AnyEntry, value: number | null): AnyEntry {
  const base = normalizeEntry(e);
  if (value === null) {
    base.s = null;
  } else {
    const n = num(value);
    base.s = Math.max(0, Math.min(3, n));
  }
  return sealEntry(base);
}

function withClassicField(
  e: AnyEntry,
  panel: AssessmentPanel,
  field: 'lto' | 'vf',
  value: number | null,
): AnyEntry {
  const base = normalizeEntry(e);
  if (field !== 'lto' && field !== 'vf') return base;
  const key = CLASSIC_PANEL_KEY[panel];
  base[key] = { ...base[key], [field]: value === null ? null : num(value) };
  markOwnAxisWrite(base, panel);
  return sealEntry(base);
}

/** Update a single scoring field on the inherent panel (`null` clears it). */
export function withInherentField(
  e: AnyEntry,
  field: 'lto' | 'vf',
  value: number | null,
): AnyEntry {
  return withClassicField(e, 'inherent', field, value);
}

/** Update a single scoring field on the residual panel (`null` clears it). */
export function withResidualField(
  e: AnyEntry,
  field: 'lto' | 'vf',
  value: number | null,
): AnyEntry {
  return withClassicField(e, 'residual', field, value);
}

/**
 * Write one generic model axis value (`modelValues[bucket][key]`), `null`
 * explicitly (never `delete`). A write into a panel bucket sets that panel's
 * origin to `user`; a shared write touches no origin.
 */
export function withModelAxisValue(
  e: AnyEntry,
  bucket: 'shared' | 'inherent' | 'residual',
  key: string,
  value: number | null,
): AnyEntry {
  const base = normalizeEntry(e);
  if (
    !MODEL_BUCKETS.includes(bucket) ||
    typeof key !== 'string' ||
    !key ||
    isReservedAxisKey(key)
  ) {
    return base;
  }
  const mv = base.modelValues;
  base.modelValues = {
    shared: { ...mv.shared },
    inherent: { ...mv.inherent },
    residual: { ...mv.residual },
  };
  base.modelValues[bucket][key] = value === null ? null : axisValue(value);
  if (bucket !== 'shared') markOwnAxisWrite(base, bucket);
  return sealEntry(base);
}

/**
 * Set the value provenance of one panel. Accepts the allowed origins or
 * `null`; anything else leaves the entry unchanged (normalized).
 */
export function withPanelOrigin(
  e: AnyEntry,
  panel: AssessmentPanel,
  origin: AssessmentOrigin | null,
): AnyEntry {
  const base = normalizeEntry(e);
  if (!PANELS.includes(panel)) return base;
  if (origin !== null && !ASSESSMENT_ORIGINS.includes(origin)) return base;
  const state = base.assessmentState;
  const next: AssessmentStateBlock = {
    v: ASSESSMENT_STATE_BLOCK_VERSION,
    inherent: copyPanelState(state.inherent),
    residual: copyPanelState(state.residual),
    seal: state.seal,
  };
  next[panel].origin = origin;
  base.assessmentState = next;
  return sealEntry(base);
}

/** Update the risk-justification text. */
export function withJustification(e: AnyEntry, text: string): AnyEntry {
  const base = normalizeEntry(e);
  base.begruendung = typeof text === 'string' ? text : '';
  return base;
}

/** Update the non-relevance justification text. */
export function withNonRelevanceJustification(e: AnyEntry, text: string): AnyEntry {
  const base = normalizeEntry(e);
  base.neinBegruendung = typeof text === 'string' ? text : '';
  return base;
}

/** Replace the planned-items array. */
export function withPlannedItems(e: AnyEntry, items: any): AnyEntry {
  const base = normalizeEntry(e);
  base.plannedItems = normalizePlannedItems(items);
  return base;
}
