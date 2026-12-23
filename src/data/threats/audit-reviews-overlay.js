/**
 * @file data/threats/audit-reviews-overlay.js
 * @module data/threats/audit-reviews-overlay
 *
 * Pure overlay logic for domain-review records - maps a generic review record
 * onto the area-specific audit-model row fields the promotion blocker inspects.
 *
 * This module deliberately holds NO data import. The review store
 * (`audit-reviews.json`) is loaded only by
 * `audit-reviews.js` and passed in here as `reviewsDoc`. Keeping the overlay
 * data-free lets `audit-model.js` import it without dragging the store into the
 * single-file delivery bundle (e.g. via `excel-export.js`). Runtime/export
 * callers simply omit `options.reviews` and get the fail-closed defaults;
 * Node/test gate callers pass the loaded store to activate the overlay.
 */

export const AUDIT_REVIEW_AREAS = Object.freeze([
  'threat',
  'mitigation-control',
  'profile-decision',
  'c-proposal',
]);

export const CARRY_FORWARD_REVIEW_STATUS = 'previously-released-unchanged';
export const CARRY_FORWARD_REVIEW_MODE = 'baseline-subject-carry-forward';
export const DELTA_REVIEW_MODE = 'current-independent-delta-review';
/** Subject absent from the pinned baseline, reviewed independently (catalogue v3). */
export const NEW_SUBJECT_REVIEW_MODE = 'current-independent-new-subject-review';
export const CURRENT_INDEPENDENT_REVIEW_MODES = Object.freeze([
  DELTA_REVIEW_MODE,
  NEW_SUBJECT_REVIEW_MODE,
]);

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function localized(rationale, language) {
  if (!rationale || typeof rationale !== 'object') return text(rationale);
  const lang = language === 'en' ? 'en' : 'de';
  return text(rationale[lang]) || text(rationale.de) || text(rationale.en);
}

export function reviewRecordFrom(reviewsDoc, area, key) {
  const bucket = reviewsDoc?.reviews?.[area];
  const record = bucket && typeof bucket === 'object' ? bucket[key] : null;
  return record && typeof record === 'object' ? record : null;
}

export function isCarryForwardRecord(record) {
  return Boolean(
    record &&
    text(record.reviewStatus) === CARRY_FORWARD_REVIEW_STATUS &&
    text(record.reviewMode) === CARRY_FORWARD_REVIEW_MODE,
  );
}

/**
 * A baseline record may look syntactically closed while referring to an obsolete
 * evidence set. Only an independently reviewed record explicitly bound to the
 * active review revision may affect promotion state.
 */
export function reviewRecordMatchesRevision(reviewsDoc, record) {
  if (!record || typeof record !== 'object') return false;
  const revision = reviewsDoc?.reviewRevision || {};
  const subjectSchemaVersion = text(revision.binding?.subjectSchemaVersion);
  const carryForward = isCarryForwardRecord(record);
  const currentIndependentReview =
    CURRENT_INDEPENDENT_REVIEW_MODES.includes(text(record.reviewMode)) &&
    record.independentlyReviewed === true;
  const carryForwardValid =
    carryForward &&
    record.independentlyReviewed === false &&
    text(record.baseline?.canonicalMainCommit) === text(revision.binding?.baselineCommit) &&
    text(record.baseline?.releaseTag) === text(revision.binding?.baselineReleaseTag) &&
    text(record.baseline?.releaseCommit) === text(revision.binding?.baselineReleaseCommit) &&
    text(record.baseline?.subjectSha256) === text(record.subjectSha256) &&
    /^sha256:[a-f0-9]{64}$/.test(text(record.baseline?.recordCanonicalSha256)) &&
    text(record.baseline?.reviewStatus) &&
    text(record.baseline?.reviewedAt);
  return Boolean(
    text(revision.id) &&
    text(record.reviewRevisionId) === text(revision.id) &&
    subjectSchemaVersion &&
    text(record.subjectSchemaVersion) === subjectSchemaVersion &&
    /^sha256:[a-f0-9]{64}$/.test(text(revision.binding?.domainReviewSetSha256)) &&
    /^sha256:[a-f0-9]{64}$/.test(text(record.subjectSha256)) &&
    (carryForwardValid || currentIndependentReview),
  );
}

function reviewRecordMatchesVerifiedSubject(reviewsDoc, record, area, key) {
  const verifiedBinding = reviewsDoc?.__verifiedDomainReviewBinding || {};
  const expectedSubjectSha256 = text(verifiedBinding.subjectSha256ByArea?.[area]?.[key]);
  return Boolean(
    text(reviewsDoc?.reviewRevision?.binding?.domainReviewSetSha256) ===
      text(verifiedBinding.domainReviewSetSha256) &&
    text(reviewsDoc?.reviewRevision?.binding?.subjectSchemaVersion) ===
      text(verifiedBinding.subjectSchemaVersion) &&
    text(record?.subjectSchemaVersion) === text(verifiedBinding.subjectSchemaVersion) &&
    expectedSubjectSha256 &&
    text(record?.subjectSha256) === expectedSubjectSha256,
  );
}

function approverFrom(reviewsDoc) {
  const a = reviewsDoc?.approver || {};
  return { owner: text(a.releaseOwner), reviewer: '' };
}

/**
 * Overlay a stored review record onto an audit-model row. No-op (returns the row
 * unchanged) when `reviewsDoc` is absent or has no record for `key`, so the
 * fail-closed defaults survive untouched.
 */
export function applyReview(area, key, row, language = 'de', reviewsDoc = null) {
  if (!reviewsDoc) return row;
  const record = reviewRecordFrom(reviewsDoc, area, key);
  if (
    !reviewRecordMatchesRevision(reviewsDoc, record, area, key) ||
    !reviewRecordMatchesVerifiedSubject(reviewsDoc, record, area, key)
  ) {
    return row;
  }
  const fallback = approverFrom(reviewsDoc);
  const owner = text(record.owner) || fallback.owner;
  const reviewer = text(record.reviewer) || fallback.reviewer;
  const status = text(record.reviewStatus);
  const reviewedAt = text(record.reviewedAt);
  const evidence = text(record.evidence);
  const reason = localized(record.rationale, language);

  switch (area) {
    case 'threat':
      row.status = status || row.status;
      row.owner = owner;
      row.reviewer = reviewer;
      row.lastReviewedAt = reviewedAt || evidence;
      if (reason) row.reviewRationale = reason;
      break;
    case 'mitigation-control':
      row.reviewStatus = status || row.reviewStatus;
      row.owner = owner;
      row.reviewer = reviewer;
      row.reviewedAt = reviewedAt;
      row.testEvidence = evidence;
      if (reason) row.decisionReason = reason;
      break;
    case 'profile-decision':
      row.reviewStatus = status || row.reviewStatus;
      row.owner = owner;
      row.reviewer = reviewer;
      row.reviewedAt = reviewedAt;
      row.testEvidence = evidence;
      if (reason) row.decisionReason = reason;
      break;
    case 'c-proposal':
      row.adequacyReviewStatus = status || row.adequacyReviewStatus;
      row.controlEffectivenessStatus =
        text(record.effectivenessStatus) || status || row.controlEffectivenessStatus;
      row.owner = owner;
      row.reviewer = reviewer;
      row.testEvidence = evidence;
      row.acceptedAt = reviewedAt;
      if (text(record.decision)) row.decision = text(record.decision);
      if (reason) row.decisionReason = reason;
      break;
    default:
      break;
  }
  return row;
}
