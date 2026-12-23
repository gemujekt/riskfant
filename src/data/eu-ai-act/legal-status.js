/**
 * Machine-readable EU AI Act legal state and source release gate.
 *
 * Regulation (EU) 2026/1744 is activated only from its verified Official
 * Journal source. The product release uses a static in-force layer so the
 * three days between publication and legal entry into force do not create a
 * temporary runtime state. Provision-specific application dates remain
 * machine-readable and continue to control readiness versus compliance.
 */

import { CONTENT_SOURCES } from '../content-sources.js';
import { toEuAiActLegalCalendarDate } from './legal-date.js';

export const AI_ACT_LEGAL_STATUS_SCHEMA_VERSION = '1.0.0';

export const AI_ACT_OMNIBUS_OJ_SOURCE_REF = 'eu-ai-act-digital-omnibus-oj';

// A non-serializable capability keeps deterministic date simulations out of
// imported assessment data and normal export/runtime call paths.
export const AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN = Symbol(
  'eu-ai-act-legal-status-test-simulation',
);

// Custom source registries are useful for deterministic tests, but assessment
// JSON must never be able to inject a fabricated Official Journal record.
// Like the simulation capability, this token cannot survive serialization.
export const AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN = Symbol(
  'eu-ai-act-legal-source-registry-test-fixture',
);

// Shared with classification/versioning code. `adopted-future` is never an
// operative-law signal; it is a planning layer only.
export const AI_ACT_LEGAL_LAYER = Object.freeze({
  currentLaw: 'current-law',
  adoptedFuture: 'adopted-future',
  inForce: 'in-force',
});

export const AI_ACT_BINDING_LEVEL = Object.freeze({
  bindingPrimaryLaw: 'binding-primary-law',
  adoptedPendingOj: 'adopted-pending-oj',
  publishedPendingEntryIntoForce: 'published-pending-entry-into-force',
  bindingAmendingLaw: 'binding-amending-law',
  voluntaryNonConclusive: 'voluntary-non-conclusive',
  draftReviewOnly: 'draft-review-only',
  informationalOfficial: 'informational-official',
});

export const AI_ACT_LEGAL_SOURCE_REFS = Object.freeze([
  'eu-ai-act-2024-1689',
  'eu-ai-act-art-113',
  'ec-ai-system-definition-guidelines-2025',
  'ec-ai-act-prohibited-practices-guidelines-2025',
  'ec-ai-act-gpai-guidelines-2025',
  'ec-ai-act-gpai-code-2025',
  'ec-ai-act-gpai-code-adequacy-2025',
  'ec-ai-act-gpai-code-faq-2026',
  'ec-ai-act-gpai-training-summary-template-2025',
  'ec-ai-act-ai-literacy-faq-2025',
  AI_ACT_OMNIBUS_OJ_SOURCE_REF,
  'ec-ai-act-transparency-code-2026',
  'ec-ai-act-transparency-code-signing-faq-2026',
  'ec-ai-act-transparency-code-opinion-2026',
  'ai-board-transparency-code-assessment-2026',
  'ec-ai-act-transparency-eu-icons-2026',
  'ec-ai-act-art50-guidelines-2026',
  'ec-ai-act-art50-faq-2026',
  'ec-ai-act-high-risk-draft-guidelines-2026',
  'ec-ai-act-article-112-review-report-2026',
]);

const CURRENT_AI_ACT = Object.freeze({
  id: 'eu-ai-act-2024-1689',
  title: 'Regulation (EU) 2024/1689 Artificial Intelligence Act',
  procedure: '2021/0106(COD)',
  legalLayer: AI_ACT_LEGAL_LAYER.currentLaw,
  legalStatus: 'in_force',
  bindingLevel: AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
  ojPublicationDate: '2024-07-12',
  ojPublicationVerified: true,
  entryIntoForce: '2024-08-01',
  applicableFrom: '2026-08-02',
  verifiedAt: '2026-10-07',
  sourceRefs: Object.freeze(['eu-ai-act-2024-1689', 'eu-ai-act-art-113']),
  applicationSchedule: Object.freeze([
    { id: 'chapters-i-ii', applicableFrom: '2025-02-02' },
    { id: 'gpai-and-governance', applicableFrom: '2025-08-02' },
    { id: 'general-and-annex-iii', applicableFrom: '2026-08-02' },
    { id: 'annex-i-product-systems', applicableFrom: '2027-08-02' },
  ]),
});

const ADOPTED_AI_OMNIBUS = Object.freeze({
  id: AI_ACT_OMNIBUS_OJ_SOURCE_REF,
  title: 'Regulation (EU) 2026/1744 - Digital Omnibus on AI',
  version: 'Regulation (EU) 2026/1744; CELEX 32026R1744',
  procedure: '2025/0359(COD)',
  legalLayer: AI_ACT_LEGAL_LAYER.inForce,
  legalStatus: 'in_force',
  bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
  ojPublicationDate: '2026-07-24',
  ojPublicationVerified: true,
  entryIntoForce: '2026-07-27',
  applicableFrom: '2026-07-27',
  verifiedAt: '2026-10-07',
  sourceRefs: Object.freeze([
    AI_ACT_OMNIBUS_OJ_SOURCE_REF,
    'eu-ai-act-digital-omnibus-signed-final-2026',
    'ep-oeil-digital-omnibus-ai-2026',
  ]),
  applicationSchedule: Object.freeze([
    { id: 'default-amendments', applicableFrom: '2026-07-27', trigger: 'entry-into-force' },
    { id: 'new-article-5-prohibitions', applicableFrom: '2026-12-02' },
    { id: 'annex-iii-high-risk', applicableFrom: '2027-12-02' },
    { id: 'annex-i-product-systems', applicableFrom: '2028-08-02' },
  ]),
});

export const AI_ACT_LEGAL_INSTRUMENTS = Object.freeze({
  current: CURRENT_AI_ACT,
  omnibus: ADOPTED_AI_OMNIBUS,
});

export const AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS = 60;

const DAY_MS = 86400000;

function parseIsoDate(value) {
  if (typeof value !== 'string') return null;
  const match = value.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const timestamp = Date.UTC(year, month - 1, day);
  const date = new Date(timestamp);
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return timestamp;
}

function requireIsoDate(value, field) {
  const timestamp = parseIsoDate(value);
  if (timestamp === null) throw new TypeError(`${field} must be a valid YYYY-MM-DD date`);
  return timestamp;
}

function toIsoDate(timestamp) {
  return new Date(timestamp).toISOString().slice(0, 10);
}

export function addAiActCalendarDays(isoDate, days) {
  const timestamp = requireIsoDate(isoDate, 'isoDate');
  if (!Number.isInteger(days)) throw new TypeError('days must be an integer');
  return toIsoDate(timestamp + days * DAY_MS);
}

export function deriveAiActEntryIntoForce(ojPublicationDate) {
  return addAiActCalendarDays(ojPublicationDate, 3);
}

function withVerifiedAt(instrument, verifiedAt) {
  return { ...instrument, verifiedAt };
}

function isTrustedOmnibusOjSource(source, expectedDate) {
  if (!source || typeof source !== 'object') return false;
  if (source.sourceClass !== 'primary-legal-text') return false;
  if (!['official-journal-publication', 'official-primary-source'].includes(source.sourceStatus)) {
    return false;
  }
  if (source.ojPublicationVerified !== true) return false;
  if (source.ojPublicationDate !== expectedDate) return false;
  if (source.procedure !== ADOPTED_AI_OMNIBUS.procedure) return false;
  if (!/^https:\/\/eur-lex\.europa\.eu\//i.test(String(source.url || ''))) return false;
  return parseIsoDate(source.verifiedAt) !== null;
}

function resolveOjPublicationEvidence(options = {}) {
  const customRegistryAllowed = options.sourceRegistryToken === AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN;
  const sources =
    customRegistryAllowed && options.sources && typeof options.sources === 'object'
      ? options.sources
      : CONTENT_SOURCES;
  const sourceRef =
    customRegistryAllowed && typeof options.officialJournalSourceRef === 'string'
      ? options.officialJournalSourceRef
      : AI_ACT_OMNIBUS_OJ_SOURCE_REF;
  const source = sources?.[sourceRef] || null;
  const sourceDate =
    typeof source?.ojPublicationDate === 'string' ? source.ojPublicationDate : null;
  const requestedDate = options.ojPublicationDate ?? sourceDate ?? null;
  const simulation =
    options.simulation === true && options.simulationToken === AI_ACT_LEGAL_STATUS_SIMULATION_TOKEN;
  if (requestedDate === null) {
    return { sourceRef: null, source: null, requestedDate: null, simulation, reasons: [] };
  }
  requireIsoDate(requestedDate, 'ojPublicationDate');
  if (simulation) {
    return { sourceRef: null, source: null, requestedDate, simulation: true, reasons: [] };
  }
  const reasons = [];
  if (!source) reasons.push('official-journal-source-missing');
  else {
    if (sourceDate !== requestedDate) reasons.push('official-journal-date-mismatch');
    if (!isTrustedOmnibusOjSource(source, requestedDate)) {
      reasons.push('official-journal-source-unverified');
    }
  }
  return {
    sourceRef,
    source,
    requestedDate,
    simulation: false,
    reasons: [...new Set(reasons)],
  };
}

/**
 * Resolve the operative legal layer at a deterministic date.
 *
 * Supplying an OJ date is fail-closed: it is acted upon only when a matching,
 * verified Official Journal primary source is present in the trusted source
 * registry. A caller boolean is never sufficient. Tests can use the exported
 * non-serializable simulation capability.
 */
export function resolveAiActLegalStatus(options = {}) {
  const ojEvidence = resolveOjPublicationEvidence(options);
  const verifiedAt =
    (ojEvidence.reasons.length === 0 ? ojEvidence.source?.verifiedAt : null) ||
    (ojEvidence.simulation ? options.verifiedAt : null) ||
    ADOPTED_AI_OMNIBUS.verifiedAt;
  const asOfDate = options.asOfDate || toEuAiActLegalCalendarDate(options.now);
  const asOfTimestamp = requireIsoDate(asOfDate, 'asOfDate');
  requireIsoDate(verifiedAt, 'verifiedAt');

  const suppliedOjDate = ojEvidence.requestedDate;
  const suppliedOjTimestamp =
    suppliedOjDate === null ? null : requireIsoDate(suppliedOjDate, 'ojPublicationDate');

  const simulation = ojEvidence.simulation;
  const staticInForce = ojEvidence.source?.activationMode === 'static-in-force';
  const verificationPredatesPublication =
    suppliedOjTimestamp !== null &&
    ojEvidence.reasons.length === 0 &&
    !simulation &&
    parseIsoDate(ojEvidence.source?.verifiedAt) < suppliedOjTimestamp;
  const mayApplyOjDate =
    suppliedOjDate !== null && ojEvidence.reasons.length === 0 && !verificationPredatesPublication;
  const currentBase = withVerifiedAt(CURRENT_AI_ACT, verifiedAt);

  if (!mayApplyOjDate) {
    const reviewReasons = suppliedOjDate
      ? [
          ...ojEvidence.reasons,
          ...(verificationPredatesPublication ? ['oj-verification-predates-publication'] : []),
        ]
      : ['official-journal-source-missing'];
    return {
      schemaVersion: AI_ACT_LEGAL_STATUS_SCHEMA_VERSION,
      asOfDate,
      verifiedAt,
      legalStatus: 'review_required',
      operativeLayer: AI_ACT_LEGAL_LAYER.currentLaw,
      bindingLevel: AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
      ojPublicationDate: null,
      entryIntoForce: null,
      applicableFrom: currentBase.applicableFrom,
      reviewRequired: reviewReasons.length > 0,
      reviewReasons,
      proposedOjPublicationDate: suppliedOjDate,
      officialJournalSourceRef: suppliedOjDate ? ojEvidence.sourceRef : null,
      simulation: false,
      current: currentBase,
      activationMode: 'unavailable',
      adoptedPendingOj: null,
      publishedPendingEntryIntoForce: null,
      previousLaw: null,
    };
  }

  // Historical/as-of projections before the supplied publication date must
  // still see the pre-publication state, even when a later verification is
  // available to the caller.
  if (!staticInForce && asOfTimestamp < suppliedOjTimestamp) {
    return {
      schemaVersion: AI_ACT_LEGAL_STATUS_SCHEMA_VERSION,
      asOfDate,
      verifiedAt,
      legalStatus: 'adopted_pending_oj',
      operativeLayer: AI_ACT_LEGAL_LAYER.currentLaw,
      bindingLevel: AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
      ojPublicationDate: null,
      entryIntoForce: null,
      applicableFrom: currentBase.applicableFrom,
      reviewRequired: false,
      reviewReasons: [],
      proposedOjPublicationDate: suppliedOjDate,
      officialJournalSourceRef: ojEvidence.sourceRef,
      simulation,
      activationMode: 'date-driven',
      current: currentBase,
      adoptedPendingOj: withVerifiedAt(ADOPTED_AI_OMNIBUS, verifiedAt),
      publishedPendingEntryIntoForce: null,
      previousLaw: null,
    };
  }

  const entryIntoForce = deriveAiActEntryIntoForce(suppliedOjDate);
  const entryTimestamp = requireIsoDate(entryIntoForce, 'entryIntoForce');
  const amendment = {
    ...ADOPTED_AI_OMNIBUS,
    ojPublicationDate: suppliedOjDate,
    entryIntoForce,
    applicableFrom: entryIntoForce,
    verifiedAt,
    sourceRefs: [
      ...new Set([...ADOPTED_AI_OMNIBUS.sourceRefs, ojEvidence.sourceRef].filter(Boolean)),
    ],
    applicationSchedule: ADOPTED_AI_OMNIBUS.applicationSchedule.map((milestone) =>
      milestone.trigger === 'entry-into-force'
        ? { ...milestone, applicableFrom: entryIntoForce }
        : { ...milestone },
    ),
  };

  if (!staticInForce && asOfTimestamp < entryTimestamp) {
    const publishedFuture = {
      ...amendment,
      legalLayer: AI_ACT_LEGAL_LAYER.adoptedFuture,
      legalStatus: 'published_pending_entry_into_force',
      bindingLevel: AI_ACT_BINDING_LEVEL.publishedPendingEntryIntoForce,
    };
    return {
      schemaVersion: AI_ACT_LEGAL_STATUS_SCHEMA_VERSION,
      asOfDate,
      verifiedAt,
      legalStatus: 'published_pending_entry_into_force',
      operativeLayer: AI_ACT_LEGAL_LAYER.currentLaw,
      bindingLevel: AI_ACT_BINDING_LEVEL.bindingPrimaryLaw,
      ojPublicationDate: suppliedOjDate,
      entryIntoForce,
      applicableFrom: currentBase.applicableFrom,
      reviewRequired: false,
      reviewReasons: [],
      proposedOjPublicationDate: null,
      officialJournalSourceRef: ojEvidence.sourceRef,
      simulation,
      activationMode: 'date-driven',
      current: currentBase,
      adoptedPendingOj: null,
      publishedPendingEntryIntoForce: publishedFuture,
      previousLaw: null,
    };
  }

  const currentAmendment = {
    ...amendment,
    legalLayer: AI_ACT_LEGAL_LAYER.inForce,
    legalStatus: 'in_force',
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
  };
  return {
    schemaVersion: AI_ACT_LEGAL_STATUS_SCHEMA_VERSION,
    asOfDate,
    verifiedAt,
    legalStatus: 'in_force',
    operativeLayer: AI_ACT_LEGAL_LAYER.inForce,
    bindingLevel: AI_ACT_BINDING_LEVEL.bindingAmendingLaw,
    ojPublicationDate: suppliedOjDate,
    entryIntoForce,
    applicableFrom: entryIntoForce,
    reviewRequired: false,
    reviewReasons: [],
    proposedOjPublicationDate: null,
    officialJournalSourceRef: ojEvidence.sourceRef,
    simulation,
    activationMode: staticInForce ? 'static-in-force' : 'date-driven',
    current: currentAmendment,
    adoptedPendingOj: null,
    publishedPendingEntryIntoForce: null,
    previousLaw: currentBase,
  };
}

function isPrimaryLegalSource(source) {
  return (
    source?.sourceClass === 'primary-legal-text' ||
    source?.sourceStatus === 'official-primary-source'
  );
}

/**
 * Snapshot of one registered source. The review schedule (verification age, review milestone) is a
 * maintenance aid: it is evaluated only when a schedule is passed in, and its fields never enter the
 * snapshot an assessment or an export is built on.
 */
function snapshotSource(id, source, asOfTimestamp, schedule = null) {
  if (!source) {
    return {
      id,
      missing: true,
      isPrimary: true,
      verification: {
        verifiedAt: null,
        ...(schedule ? { ageDays: null } : {}),
        status: 'unverified',
        reviewRequired: true,
        reasons: ['missing-source'],
      },
    };
  }

  const primary = isPrimaryLegalSource(source);
  const verifiedTimestamp = parseIsoDate(source.verifiedAt);
  const sourceMaxAgeDays = Number.isInteger(source.maxAgeDays)
    ? source.maxAgeDays
    : primary
      ? (schedule?.maxAgeDays ?? null)
      : null;
  const reviewByTimestamp = parseIsoDate(source.reviewBy);
  const retiredAtTimestamp = parseIsoDate(source.retiredAt);
  const reasons = [];
  let ageDays = null;

  if (primary && verifiedTimestamp === null) {
    reasons.push('unverified-primary-source');
  } else if (schedule && verifiedTimestamp !== null) {
    ageDays = Math.floor((asOfTimestamp - verifiedTimestamp) / DAY_MS);
    if (primary && ageDays < 0) reasons.push('primary-verification-date-in-future');
    if (sourceMaxAgeDays !== null && ageDays >= sourceMaxAgeDays) {
      reasons.push(primary ? 'stale-primary-source' : 'stale-volatile-official-source');
    }
  }
  if (schedule && reviewByTimestamp !== null && asOfTimestamp >= reviewByTimestamp) {
    reasons.push('source-review-milestone-reached');
  }
  if (
    (retiredAtTimestamp !== null && asOfTimestamp >= retiredAtTimestamp) ||
    source.releaseUse === 'historical-context-only'
  ) {
    reasons.push('retired-source-active');
  }

  return {
    id,
    authority: source.authority || '',
    title: source.title || '',
    version: source.version || '',
    publicationDate: source.publicationDate || null,
    url: source.url || '',
    artifactUrl: source.artifactUrl || '',
    sha256: source.sha256 || '',
    artifacts: Array.isArray(source.artifacts)
      ? source.artifacts.map((artifact) => ({ ...artifact }))
      : [],
    sourceClass: source.sourceClass || '',
    sourceStatus: source.sourceStatus || '',
    releaseUse: source.releaseUse || '',
    bindingLevel: source.bindingLevel || AI_ACT_BINDING_LEVEL.informationalOfficial,
    procedure: source.procedure || null,
    ojPublicationDate: source.ojPublicationDate ?? null,
    ojPublicationVerified: source.ojPublicationVerified === true,
    entryIntoForce: source.entryIntoForce ?? null,
    applicableFrom: source.applicableFrom ?? null,
    initialSignatoryListDeadline: source.initialSignatoryListDeadline ?? null,
    consultationEndDate: source.consultationEndDate ?? null,
    ...(schedule ? { reviewBy: source.reviewBy ?? null } : {}),
    retiredAt: source.retiredAt ?? null,
    supersededBy: source.supersededBy ?? null,
    supersededVersions: Array.isArray(source.supersededVersions)
      ? source.supersededVersions.map((entry) => ({ ...entry }))
      : [],
    ...(schedule ? { maxAgeDays: sourceMaxAgeDays } : {}),
    signingRemainsOpenAfterDeadline: source.signingRemainsOpenAfterDeadline === true,
    codeSections: Array.isArray(source.codeSections) ? [...source.codeSections] : [],
    isPrimary: primary,
    evidence: Array.isArray(source.evidence) ? [...source.evidence] : [],
    verification: {
      verifiedAt: verifiedTimestamp === null ? null : source.verifiedAt,
      ...(schedule ? { ageDays } : {}),
      status:
        reasons.length > 0
          ? 'review-required'
          : verifiedTimestamp === null
            ? 'not-required'
            : 'verified',
      reviewRequired: reasons.length > 0,
      reasons,
    },
  };
}

function evaluateSourceGate(options, withSchedule) {
  const asOfDate = options.asOfDate || toEuAiActLegalCalendarDate(options.now);
  const asOfTimestamp = requireIsoDate(asOfDate, 'asOfDate');
  const maxAgeDays = Number.isInteger(options.maxAgeDays)
    ? options.maxAgeDays
    : AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS;
  if (maxAgeDays < 1) throw new RangeError('maxAgeDays must be a positive integer');

  const sourceRefs = Array.isArray(options.sourceRefs)
    ? [...new Set(options.sourceRefs)]
    : [...AI_ACT_LEGAL_SOURCE_REFS];
  const sources = options.sources || CONTENT_SOURCES;
  const sourceSnapshots = sourceRefs.map((id) =>
    snapshotSource(id, sources[id], asOfTimestamp, withSchedule ? { maxAgeDays } : null),
  );
  const findings = sourceSnapshots.flatMap((source) =>
    source.verification.reviewRequired
      ? source.verification.reasons.map((reason) => ({
          severity: 'review-required',
          reason,
          sourceRef: source.id,
        }))
      : [],
  );

  return {
    status: findings.length > 0 ? 'review-required' : 'ready',
    reviewRequired: findings.length > 0,
    asOfDate,
    ...(withSchedule ? { maxAgeDays } : {}),
    findings,
    sources: sourceSnapshots,
  };
}

/**
 * Integrity of the registered sources: every source exists, primary law carries a verification date,
 * and no retired source is in use. Independent of how long ago a source was verified, so an
 * assessment and its exports stay valid on any later day.
 */
export function evaluateAiActSourceIntegrity(options = {}) {
  return evaluateSourceGate(options, false);
}

/**
 * Review schedule for maintainers (scripts/source-review-schedule.mjs): integrity plus the age of the
 * last verification and the review milestones. Never used by the application or its exports.
 */
export function evaluateAiActSourceReleaseGate(options = {}) {
  return evaluateSourceGate(options, true);
}

/**
 * Day from which a source needs its next review: the earlier of its review milestone (reviewBy) and
 * the end of its verification window (verifiedAt + maxAgeDays; primary sources without an own window
 * use AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS). null when the source has neither.
 * @param {object} source entry of CONTENT_SOURCES
 * @returns {string|null} YYYY-MM-DD
 */
export function aiActSourceReviewDueDate(source) {
  if (!source || typeof source !== 'object') return null;
  const candidates = [];
  const reviewBy = parseIsoDate(source.reviewBy);
  if (reviewBy !== null) candidates.push(reviewBy);
  const verified = parseIsoDate(source.verifiedAt);
  const windowDays = Number.isInteger(source.maxAgeDays)
    ? source.maxAgeDays
    : isPrimaryLegalSource(source)
      ? AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS
      : null;
  if (verified !== null && windowDays !== null) candidates.push(verified + windowDays * DAY_MS);
  return candidates.length ? toIsoDate(Math.min(...candidates)) : null;
}

/**
 * Overdue source reviews behind a review gate, for the maintainers' schedule. Reads the findings of
 * evaluateAiActSourceReleaseGate.
 * @param {{findings?: Array<{sourceRef?: string, reason?: string}>}} gate
 * @param {{sources?: object}} [options]
 * @returns {{reviewRequired: boolean, since: string|null, items: Array<{id: string, title: string, dueSince: string|null, reasons: string[]}>}}
 */
export function summarizeAiActSourceReview(gate, options = {}) {
  const sources = options.sources || CONTENT_SOURCES;
  const byRef = new Map();
  for (const finding of Array.isArray(gate?.findings) ? gate.findings : []) {
    const id = finding?.sourceRef;
    if (!id) continue;
    const entry = byRef.get(id) || { id, reasons: [] };
    if (finding.reason && !entry.reasons.includes(finding.reason))
      entry.reasons.push(finding.reason);
    byRef.set(id, entry);
  }
  const items = [...byRef.values()]
    .map((entry) => ({
      ...entry,
      title: sources[entry.id]?.title || entry.id,
      dueSince: aiActSourceReviewDueDate(sources[entry.id]),
    }))
    .sort((a, b) => String(a.dueSince || '9999').localeCompare(String(b.dueSince || '9999')));
  const dated = items.map((item) => item.dueSince).filter(Boolean);
  return {
    reviewRequired: items.length > 0,
    since: dated.length ? dated.sort()[0] : null,
    items,
  };
}

/**
 * Plain-data snapshot suitable for JSON/PDF/XLSX export provenance.
 */
export function createAiActLegalSourceSnapshot(options = {}) {
  const asOfDate = options.asOfDate || toEuAiActLegalCalendarDate(options.now);
  const legalStatus = resolveAiActLegalStatus({
    asOfDate,
    verifiedAt: options.verifiedAt,
    ojPublicationDate: options.ojPublicationDate ?? null,
    simulation: options.simulation === true,
    simulationToken: options.simulationToken,
    sources: options.sources,
    sourceRegistryToken: options.sourceRegistryToken,
    officialJournalSourceRef: options.officialJournalSourceRef,
  });
  const customRegistryAllowed = options.sourceRegistryToken === AI_ACT_LEGAL_SOURCE_REGISTRY_TOKEN;
  const trustedSources =
    customRegistryAllowed && options.sources && typeof options.sources === 'object'
      ? options.sources
      : CONTENT_SOURCES;
  const requestedSourceRefs = Array.isArray(options.sourceRefs)
    ? options.sourceRefs
    : AI_ACT_LEGAL_SOURCE_REFS;
  const sourceRefs = [
    ...new Set([...requestedSourceRefs, legalStatus.officialJournalSourceRef].filter(Boolean)),
  ];
  const releaseGate = evaluateAiActSourceIntegrity({
    asOfDate,
    sourceRefs,
    sources: trustedSources,
  });
  const legalReviewReasons = [
    ...legalStatus.reviewReasons.map((reason) => ({
      severity: 'review-required',
      reason,
      sourceRef:
        legalStatus.officialJournalSourceRef || 'eu-ai-act-digital-omnibus-signed-final-2026',
    })),
  ];
  const findings = [...releaseGate.findings, ...legalReviewReasons];

  return {
    schemaVersion: AI_ACT_LEGAL_STATUS_SCHEMA_VERSION,
    snapshotType: 'eu-ai-act-legal-source-snapshot',
    asOfDate,
    verifiedAt: legalStatus.verifiedAt,
    legalStatus,
    releaseGate: {
      status: findings.length > 0 ? 'review-required' : releaseGate.status,
      reviewRequired: findings.length > 0,
      findings,
    },
    sources: releaseGate.sources,
  };
}
