/**
 * @file threats/mitigation-identity.ts
 *
 * Stable identity of planned catalogue mitigations.
 *
 * A planned catalogue mitigation is identified by its stable control ID
 * (`T-NNN.mit.N`). An item without `controlId` (for example from the
 * combined-JSON export, which strips it) carries only the visible label text. This module is the single resolver that maps such an item
 * back to its control ID, in a fixed order:
 *
 *   1. a supplied control ID that belongs to the same threat;
 *   2. the current label (every language the caller supplies);
 *   3. a former label (append-only label history supplied by the caller);
 *   4. no resolution.
 *
 * Text comparison uses one normalisation for all callers: Unicode NFC, trimmed,
 * inner whitespace collapsed, case-folded (locale independent). A text that
 * matches more than one control of the same threat is ambiguous and never
 * resolves; current labels always win over former labels, so a former label can
 * never take over a control whose current label matches.
 *
 * The resolver only reads. It never rewrites persisted items (resolution on
 * read).
 *
 * Pure and isomorphic: labels and former labels are injected by the caller; the
 * core imports no catalogue data and no translation tables.
 */

/** How a planned item was resolved to its control ID. */
export type MitigationIdentityVia = 'control-id' | 'current-label' | 'former-label' | 'none';

/** Result of {@link resolvePlannedRecommendationIdentity}. */
export interface MitigationIdentityResolution {
  /** Resolved stable control ID, or `''` when the item does not resolve. */
  readonly controlId: string;
  readonly via: MitigationIdentityVia;
  /** True when the text matched more than one control of the threat. */
  readonly ambiguous: boolean;
}

/** A catalogue mitigation as found in `threat.recommendedMitigations`. */
export type MitigationRecord = Readonly<Record<string, unknown>>;

export interface MitigationIdentityOptions {
  /**
   * Current display labels of one mitigation (for example DE, EN and the
   * active language). Defaults to the literal `label`, `title` and `text`.
   */
  readonly labelCandidates?: (mitigation: MitigationRecord) => readonly unknown[];
  /** Former display labels of one mitigation (label history). Defaults to none. */
  readonly formerLabelCandidates?: (mitigation: MitigationRecord) => readonly unknown[];
}

const CONTROL_ID_FIELDS = ['controlId', 'controlID', 'control_id', 'controlRef'] as const;
const TEXT_FIELDS = ['text', 'name', 'title', 'label'] as const;
const MITIGATION_NUMBER_RE = /\.mit\.([0-9]+)$/;

const UNRESOLVED: MitigationIdentityResolution = Object.freeze({
  controlId: '',
  via: 'none',
  ambiguous: false,
});
const AMBIGUOUS: MitigationIdentityResolution = Object.freeze({
  controlId: '',
  via: 'none',
  ambiguous: true,
});

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function trimmedString(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

/**
 * The one text normalisation of mitigation identity matching:
 * NFC, trimmed, whitespace collapsed, lower case without locale tailoring.
 */
export function normalizeMitigationMatchText(value: unknown): string {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return String(value).normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** First non-empty control-ID field of a planned item (all accepted field names). */
export function plannedItemSuppliedControlId(item: unknown): string {
  if (!isRecord(item)) return '';
  for (const field of CONTROL_ID_FIELDS) {
    const value = trimmedString(item[field]);
    if (value) return value;
  }
  return '';
}

/** Visible text of a planned item (`text`, then `name`, `title`, `label`). */
export function plannedItemMatchText(item: unknown): string {
  if (!isRecord(item)) return '';
  for (const field of TEXT_FIELDS) {
    const value = item[field];
    if (typeof value === 'string' && value) return value;
  }
  return '';
}

/**
 * Catalogue mitigations of a threat that carry a stable ID. Retired
 * mitigations (catalogue schema 3.0) are included: in the runtime view they
 * sit in `retiredMitigations`, in the raw catalogue in `recommendedMitigations`
 * with `status: 'retired'`. A stored item that planned one keeps resolving.
 */
function identifiedMitigations(threat: unknown): MitigationRecord[] {
  if (!isRecord(threat)) return [];
  const recommended = Array.isArray(threat.recommendedMitigations)
    ? threat.recommendedMitigations
    : Array.isArray(threat.mit)
      ? threat.mit
      : [];
  const retired = Array.isArray(threat.retiredMitigations) ? threat.retiredMitigations : [];
  const raw = retired.length ? [...recommended, ...retired] : recommended;
  return raw.filter(
    (mitigation): mitigation is MitigationRecord =>
      isRecord(mitigation) && trimmedString(mitigation.id) !== '',
  );
}

function literalLabels(mitigation: MitigationRecord): readonly unknown[] {
  return [mitigation.label, mitigation.title, mitigation.text];
}

function uniqueTextMatch(
  mitigations: readonly MitigationRecord[],
  labelsOf: (mitigation: MitigationRecord) => readonly unknown[],
  expected: string,
): { controlId: string; ambiguous: boolean } {
  const matches = new Set<string>();
  for (const mitigation of mitigations) {
    let labels: readonly unknown[] = [];
    try {
      labels = labelsOf(mitigation) || [];
    } catch {
      labels = [];
    }
    if (labels.some((label) => normalizeMitigationMatchText(label) === expected)) {
      matches.add(trimmedString(mitigation.id));
    }
  }
  if (matches.size > 1) return { controlId: '', ambiguous: true };
  const [controlId = ''] = [...matches];
  return { controlId, ambiguous: false };
}

/**
 * Resolve a planned catalogue item of one threat to its stable control ID.
 * See the module comment for the order. Custom (free-text) items are the
 * caller's responsibility: only pass items whose source is `recommended`.
 */
export function resolvePlannedRecommendationIdentity(
  threat: unknown,
  item: unknown,
  options: MitigationIdentityOptions = {},
): MitigationIdentityResolution {
  const mitigations = identifiedMitigations(threat);
  if (!mitigations.length) return UNRESOLVED;

  const supplied = plannedItemSuppliedControlId(item);
  if (supplied && mitigations.some((mitigation) => trimmedString(mitigation.id) === supplied)) {
    return Object.freeze({ controlId: supplied, via: 'control-id', ambiguous: false });
  }

  const expected = normalizeMitigationMatchText(plannedItemMatchText(item));
  if (!expected) return UNRESOLVED;

  const current = uniqueTextMatch(mitigations, options.labelCandidates || literalLabels, expected);
  if (current.ambiguous) return AMBIGUOUS;
  if (current.controlId) {
    return Object.freeze({ controlId: current.controlId, via: 'current-label', ambiguous: false });
  }

  if (typeof options.formerLabelCandidates !== 'function') return UNRESOLVED;
  const former = uniqueTextMatch(mitigations, options.formerLabelCandidates, expected);
  if (former.ambiguous) return AMBIGUOUS;
  if (former.controlId) {
    return Object.freeze({ controlId: former.controlId, via: 'former-label', ambiguous: false });
  }
  return UNRESOLVED;
}

/** Control ID of {@link resolvePlannedRecommendationIdentity}, `''` if unresolved. */
export function resolvePlannedRecommendationControlId(
  threat: unknown,
  item: unknown,
  options: MitigationIdentityOptions = {},
): string {
  return resolvePlannedRecommendationIdentity(threat, item, options).controlId;
}

/** Numeric suffix of a mitigation ID (`T-004.mit.12` -> 12), or null. */
export function mitigationIdNumber(id: unknown): number | null {
  const match = MITIGATION_NUMBER_RE.exec(trimmedString(id));
  if (!match) return null;
  const value = Number(match[1]);
  return Number.isSafeInteger(value) ? value : null;
}

/**
 * Order mitigation IDs by their numeric suffix, so `mit.10`
 * follows `mit.9`. IDs without a numeric suffix keep their relative order
 * after the numbered ones. Returns a new array.
 */
export function sortMitigationIdsByNumber(ids: readonly string[]): string[] {
  return ids
    .map((id, index) => ({ id, index, number: mitigationIdNumber(id) }))
    .sort((left, right) => {
      if (left.number !== null && right.number !== null && left.number !== right.number) {
        return left.number - right.number;
      }
      if (left.number === null && right.number !== null) return 1;
      if (left.number !== null && right.number === null) return -1;
      return left.index - right.index;
    })
    .map((entry) => entry.id);
}
