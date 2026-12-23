/**
 * @file Machine-readable DSGVO legal state and source release gate.
 * @module src/data/dsgvo/legal-status
 *
 * WHY THIS EXISTS
 * ───────────────
 * The EU-AI-Act track models its legal state explicitly (binding level, legal
 * layer, verified source snapshots, staleness gate). This module gives the
 * DSGVO track the same: without it, its statements would read as timeless
 * ("Art. X says Y") and its sources would carry no currency or binding
 * metadata. The Regulation itself is stable, but everything the product cites
 * AROUND it moves: EDPB guidelines get revised, the CJEU rules, the DSK and the
 * German federal states update their Art.-35(4) lists.
 *
 * A DSGVO verdict that cannot say WHICH state of that material produced it is
 * weaker evidence than the EU-AI-Act verdict next to it. This module closes
 * that asymmetry without pretending the two regimes are the same shape: the
 * GDPR has no phased application calendar, so this layer models BINDING FORCE
 * and CURRENCY rather than future application dates.
 *
 * DELIBERATE NON-GOAL: no content of the proposed Data Omnibus (GDPR amendment
 * proposals). Proposals are not applicable law; the `adoptedFuture` layer exists
 * so such content CAN be represented later without being mistaken for current
 * law, but the catalogue carries none today.
 *
 * Dependency-free by design: the DSGVO data modules stay importable headless
 * (see the note at the end of muss-liste.js).
 */

import { CONTENT_SOURCES } from '../content-sources.js';

export const GDPR_LEGAL_STATUS_SCHEMA_VERSION = '1.0.0';

/** Civil-day resolution for legal calendars; EU legal dates are not UTC slices. */
export const GDPR_ASSESSMENT_TIME_ZONE = 'Europe/Brussels';

/**
 * Resolve a Date to a Brussels civil calendar day (YYYY-MM-DD).
 * Mirrors data/eu-ai-act/legal-date.js so both tracks date statements alike.
 */
export function toGdprLegalCalendarDate(value = new Date()) {
  const date = value instanceof Date ? value : new Date(value);
  const safeDate = Number.isFinite(date.getTime()) ? date : new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: GDPR_ASSESSMENT_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(safeDate);
  const read = (type) => parts.find((part) => part.type === type)?.value || '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}

/**
 * How strongly a cited source binds.
 *
 * The distinction matters in the product: a mandatory DPIA under Art. 35(3) or an
 * Art.-35(4) authority list is a legal obligation; an EDPB guideline is
 * authoritative interpretation but not itself the norm; a product heuristic
 * (the WP248 weighting) is neither and must never be presented as either.
 */
export const GDPR_BINDING_LEVEL = Object.freeze({
  /** Regulation (EU) 2016/679 itself. */
  bindingPrimaryLaw: 'binding-primary-law',
  /**
   * Art. 35(4) supervisory-authority lists (DSK, German federal states).
   * Value matches the vocabulary already used by the source registry
   * (`bindingLevel: 'art35-4-supervisory-list'`); a second spelling for the
   * same concept would split the gate.
   */
  supervisoryAuthorityList: 'art35-4-supervisory-list',
  /** CJEU judgments: binding interpretation of the norm. */
  bindingCourtInterpretation: 'binding-court-interpretation',
  /** EDPB/WP29 guidelines and opinions: authoritative, not the norm itself. */
  authoritativeGuidance: 'authoritative-guidance',
  /** Product-internal heuristics (e.g. the WP248 weighting). Never legal force. */
  productHeuristic: 'product-heuristic',
  /** Drafts and consultations: review context only. */
  draftReviewOnly: 'draft-review-only',
});

/**
 * Legal layer. `adoptedFuture` is a planning layer and never an operative-law
 * signal - same semantics as the EU-AI-Act track, so cross-module code can
 * reason about both with one vocabulary.
 */
export const GDPR_LEGAL_LAYER = Object.freeze({
  currentLaw: 'current-law',
  adoptedFuture: 'adopted-future',
});

const BINDING_LEVELS = new Set(Object.values(GDPR_BINDING_LEVEL));
const LEGAL_LAYERS = new Set(Object.values(GDPR_LEGAL_LAYER));

export function isGdprBindingLevel(value) {
  return BINDING_LEVELS.has(value);
}

export function isGdprLegalLayer(value) {
  return LEGAL_LAYERS.has(value);
}

/**
 * Default re-verification interval per binding level, in days.
 *
 * Rationale: the Regulation text does not rot, so it carries the longest
 * interval; interpretive material and authority lists change more often and are
 * re-checked yearly. A source may override this with its own `maxAgeDays`.
 */
export const GDPR_DEFAULT_MAX_AGE_DAYS = Object.freeze({
  [GDPR_BINDING_LEVEL.bindingPrimaryLaw]: 1095,
  [GDPR_BINDING_LEVEL.supervisoryAuthorityList]: 365,
  [GDPR_BINDING_LEVEL.bindingCourtInterpretation]: 730,
  [GDPR_BINDING_LEVEL.authoritativeGuidance]: 365,
  [GDPR_BINDING_LEVEL.productHeuristic]: 365,
  [GDPR_BINDING_LEVEL.draftReviewOnly]: 180,
});

/**
 * Byte-level source pins that must match exactly before a release.
 * Supervisory-authority lists can be replaced at the same URL; a URL alone
 * therefore does not prove which legally relevant list version was reviewed.
 */
export const GDPR_REQUIRED_SOURCE_PINS = Object.freeze({
  'dsk-muss-liste-art35-4': Object.freeze([
    Object.freeze({
      artifactUrl:
        'https://www.datenschutzkonferenz-online.de/media/ah/20181017_ah_DSK_DSFA_Muss-Liste_Version_1.1_Deutsch.pdf',
      sha256: 'c42fa3bed399ab837a3fad9fd8790009c754d4583245a8d7f37464d48ef8b027',
    }),
  ]),
});

/** Source refs the DSGVO module treats as its legal base material. */
export const GDPR_LEGAL_SOURCE_REFS = Object.freeze([
  'gdpr-2016-679',
  'bdsg-2018',
  'eu-ai-act-2024-1689',
  'cjeu-c-634-21-schufa',
  'cjeu-c-311-18-schrems-ii',
  'edpb-wp248-dpia-guidelines',
  'edpb-wp251-automated-decisions',
  'edpb-guidelines-2-2018-art49',
  'edpb-guidelines-05-2020-consent',
  'edpb-guidelines-07-2020-controller-processor',
  'edpb-guidelines-9-2022-breach',
  'edpb-recommendations-01-2020-transfers',
  'edpb-opinion-28-2024-ai-models',
  'dsk-muss-liste-art35-4',
]);

function daysBetween(fromIso, toIso) {
  const from = Date.parse(`${fromIso}T00:00:00Z`);
  const to = Date.parse(`${toIso}T00:00:00Z`);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.floor((to - from) / 86400000);
}

function integrityArtifacts(source = {}) {
  const candidates = [
    source.artifactUrl && source.sha256
      ? { artifactUrl: source.artifactUrl, sha256: source.sha256 }
      : null,
    ...(Array.isArray(source.artifacts) ? source.artifacts : []),
  ];
  const seen = new Set();
  return candidates
    .filter(
      (artifact) =>
        typeof artifact?.artifactUrl === 'string' &&
        artifact.artifactUrl.length > 0 &&
        typeof artifact?.sha256 === 'string' &&
        /^[a-f0-9]{64}$/i.test(artifact.sha256),
    )
    .map((artifact) => ({
      artifactUrl: artifact.artifactUrl,
      sha256: artifact.sha256.toLowerCase(),
    }))
    .filter((artifact) => {
      const key = `${artifact.artifactUrl}\n${artifact.sha256}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

/**
 * Snapshot of one legal source. Independent of the day it is read on: the review schedule belongs to
 * evaluateGdprSourceReleaseGate only.
 *
 * @param {string} sourceRef
 * @returns {{
 *   sourceRef: string, known: boolean, title: string, authority: string,
 *   version: string, publicationDate: string, adoptionDate: string,
 *   decisionDate: string, correctedAt: string, url: string,
 *   bindingLevel: string, legalLayer: string, verifiedAt: string,
 *   integrityPinned: boolean, integrityArtifacts: object[]
 * }}
 */
export function createGdprLegalSourceSnapshot(sourceRef) {
  const source = CONTENT_SOURCES[sourceRef];
  if (!source) {
    return {
      sourceRef,
      known: false,
      title: '',
      authority: '',
      version: '',
      publicationDate: '',
      adoptionDate: '',
      decisionDate: '',
      correctedAt: '',
      url: '',
      bindingLevel: '',
      legalLayer: '',
      verifiedAt: '',
      integrityPinned: false,
      integrityArtifacts: [],
    };
  }
  const bindingLevel = source.bindingLevel || '';
  const verifiedAt = source.verifiedAt || '';
  const sourceIntegrityArtifacts = integrityArtifacts(source);
  return {
    sourceRef,
    known: true,
    title: typeof source.title === 'string' ? source.title : source.title?.en || '',
    authority: source.authority || '',
    version: source.version || '',
    publicationDate: source.publicationDate || '',
    adoptionDate: source.adoptionDate || '',
    decisionDate: source.decisionDate || '',
    correctedAt: source.correctedAt || '',
    url: source.url || '',
    bindingLevel,
    legalLayer: source.legalLayer || GDPR_LEGAL_LAYER.currentLaw,
    verifiedAt,
    integrityPinned: sourceIntegrityArtifacts.length > 0,
    integrityArtifacts: sourceIntegrityArtifacts,
  };
}

/** Age finding of one source for the review schedule; null while within its interval. */
function reviewAgeFinding(sourceRef, snapshot, asOf) {
  const own = CONTENT_SOURCES[sourceRef]?.maxAgeDays;
  const maxAgeDays = Number.isFinite(own)
    ? own
    : (GDPR_DEFAULT_MAX_AGE_DAYS[snapshot.bindingLevel] ?? null);
  const ageDays = daysBetween(snapshot.verifiedAt, asOf);
  return ageDays !== null && maxAgeDays !== null && ageDays > maxAgeDays
    ? `${sourceRef}:stale:${ageDays}d>${maxAgeDays}d`
    : null;
}

/**
 * Review schedule for maintainers (scripts/source-review-schedule.mjs): source integrity plus the age
 * of the last verification. Never used by the application or its exports.
 *
 * @param {string} [asOf]
 * @returns {{ passed: boolean, failures: string[], snapshots: object[] }}
 */
export function evaluateGdprSourceReleaseGate(asOf = toGdprLegalCalendarDate()) {
  const integrity = evaluateGdprSourceIntegrity();
  const failures = [
    ...integrity.failures,
    ...integrity.snapshots
      .filter((snapshot) => snapshot.known && snapshot.verifiedAt)
      .map((snapshot) => reviewAgeFinding(snapshot.sourceRef, snapshot, asOf))
      .filter(Boolean),
  ];
  return { ...integrity, passed: failures.length === 0, failures };
}

/**
 * Integrity of the DSGVO legal source registry, independent of the current day.
 *
 * Fails closed on: unknown refs, missing binding level, missing verification
 * date, and missing or mismatched integrity pins for authority lists. Those
 * PDFs can be replaced at the same URL, which is exactly the case the
 * Art.-35(4) citation depends on.
 *
 * @returns {{ passed: boolean, failures: string[], snapshots: object[] }}
 */
export function evaluateGdprSourceIntegrity() {
  const failures = [];
  const unpinnedAuthorityLists = [];
  const snapshots = GDPR_LEGAL_SOURCE_REFS.map((ref) => {
    const snapshot = createGdprLegalSourceSnapshot(ref);
    if (!snapshot.known) {
      failures.push(`${ref}:unknown-source`);
      return snapshot;
    }
    if (!snapshot.bindingLevel) {
      failures.push(`${ref}:missing-binding-level`);
    } else if (!isGdprBindingLevel(snapshot.bindingLevel)) {
      failures.push(`${ref}:unknown-binding-level:${snapshot.bindingLevel}`);
    }
    if (!isGdprLegalLayer(snapshot.legalLayer)) {
      failures.push(`${ref}:unknown-legal-layer:${snapshot.legalLayer}`);
    }
    if (!snapshot.verifiedAt) {
      failures.push(`${ref}:missing-verified-at`);
    }
    if (snapshot.bindingLevel === GDPR_BINDING_LEVEL.supervisoryAuthorityList) {
      const expectedPins = GDPR_REQUIRED_SOURCE_PINS[ref] || [];
      const expected = new Set(
        expectedPins.map((artifact) => `${artifact.artifactUrl}\n${artifact.sha256.toLowerCase()}`),
      );
      const actual = new Set(
        snapshot.integrityArtifacts.map(
          (artifact) => `${artifact.artifactUrl}\n${artifact.sha256.toLowerCase()}`,
        ),
      );
      if (expected.size === 0) {
        failures.push(`${ref}:missing-required-pin-contract`);
      } else if (!snapshot.integrityPinned) {
        unpinnedAuthorityLists.push(ref);
        failures.push(`${ref}:missing-integrity-pin`);
      } else if (actual.size !== expected.size || [...expected].some((pin) => !actual.has(pin))) {
        failures.push(`${ref}:integrity-pin-mismatch`);
      }
    }
    return snapshot;
  });
  return { passed: failures.length === 0, failures, snapshots, unpinnedAuthorityLists };
}

/**
 * Aggregate legal state for display and export provenance.
 *
 * @param {string} [asOf]
 * @returns {{ schemaVersion: string, asOf: string, sources: object[],
 *   lastVerifiedAt: string }}
 */
export function resolveGdprLegalStatus(asOf = toGdprLegalCalendarDate()) {
  const sources = GDPR_LEGAL_SOURCE_REFS.map((ref) => createGdprLegalSourceSnapshot(ref));
  const verifiedDates = sources
    .map((entry) => entry.verifiedAt)
    .filter(Boolean)
    .sort();
  return {
    schemaVersion: GDPR_LEGAL_STATUS_SCHEMA_VERSION,
    asOf,
    sources,
    // The OLDEST verification is the honest headline: the register is only as
    // current as its least recently checked source.
    lastVerifiedAt: verifiedDates[0] || '',
  };
}
