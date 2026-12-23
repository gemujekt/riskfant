/**
 * Historical EU AI Act source registers for date-bound test scenarios.
 *
 * The live register carries the verification stamps of its latest source round. A scenario
 * evaluated on an earlier day must use the review metadata that existed at that time: a later
 * review is never valid evidence for an earlier date, and the review schedule rejects future-dated
 * verification.
 *
 * Each step restores the date-bound metadata (verifiedAt, reviewBy, page versions and one product
 * URL) of the sources before a source round. Document identity, hashes and legal dates are the same
 * throughout.
 */
import { CONTENT_SOURCES } from '../../src/data/content-sources.js';

const REVERIFIED_AT = '2026-09-27';
const OCTOBER_REVERIFIED_AT = '2026-10-07';
const OCTOBER_24_REVERIFIED_AT = '2026-10-24';
const NOVEMBER_3_REVERIFIED_AT = '2026-11-03';
const DECEMBER_12_REVERIFIED_AT = '2026-12-12';
const DECEMBER_22_REVERIFIED_AT = '2026-12-22';

/**
 * Restores the metadata before one source round. Every listed source must carry the stamp of that
 * round, and no source of the EU AI Act module may keep it.
 */
function before(sources, stamp, overrides) {
  const result = { ...sources };
  for (const [sourceRef, review] of Object.entries(overrides)) {
    const source = result[sourceRef];
    if (!source) throw new Error(`unknown source ${sourceRef}`);
    const { expectCurrent = {}, ...fields } = review;
    for (const [field, value] of Object.entries(expectCurrent)) {
      if (source[field] !== value) {
        throw new Error(`${sourceRef}.${field} is no longer ${value}; update this helper`);
      }
    }
    if ('verifiedAt' in fields && source.verifiedAt !== stamp) {
      throw new Error(`${sourceRef} is no longer stamped ${stamp}; update this helper`);
    }
    result[sourceRef] = { ...source, ...fields };
  }
  for (const [sourceRef, source] of Object.entries(result)) {
    if ((source.modules || []).includes('eu-ai-act') && source.verifiedAt === stamp) {
      throw new Error(`${sourceRef} still carries the ${stamp} stamp; update this helper`);
    }
  }
  return Object.freeze(result);
}

/** Register before the Article 50 guidelines were replaced by the adopted text on 2026-12-22. */
const PRE_DECEMBER_22_REVIEW = Object.freeze({
  'ec-ai-act-art50-guidelines-2026': {
    verifiedAt: '2026-12-12',
    version: 'C(2026) 5054 final',
    adoptionDate: undefined,
    publicationDate: '2026-07-20',
    ojPublicationDate: null,
    sha256: '30861fc5de31205846f023068069c92fabc7271ebeac6af7bef68b97f0a33f66',
    supersededVersions: undefined,
    expectCurrent: { version: 'C(2026) 7702 final, C/2026/6005' },
  },
});

export const DECEMBER_12_SOURCES = before(
  CONTENT_SOURCES,
  DECEMBER_22_REVERIFIED_AT,
  PRE_DECEMBER_22_REVIEW,
);

/** Review metadata before the source round of 2026-12-12. */
const PRE_DECEMBER_12_REVIEW = Object.freeze({
  'eu-ai-act-2024-1689': { verifiedAt: '2026-10-24' },
  'eu-ai-act-art-113': { verifiedAt: '2026-10-07' },
  'ec-ai-system-definition-guidelines-2025': { verifiedAt: '2026-10-07' },
  'ec-ai-act-prohibited-practices-guidelines-2025': { verifiedAt: '2026-10-07' },
  'ec-ai-act-gpai-guidelines-2025': { verifiedAt: '2026-10-07' },
  'ec-ai-act-gpai-code-2025': { verifiedAt: '2026-10-07' },
  'ec-ai-act-gpai-code-adequacy-2025': { verifiedAt: '2026-10-07' },
  'ec-ai-act-gpai-code-faq-2026': { verifiedAt: '2026-10-07' },
  'ec-ai-act-gpai-training-summary-template-2025': { verifiedAt: '2026-10-07' },
  'ec-ai-act-ai-literacy-faq-2025': { verifiedAt: '2026-11-03' },
  'eu-ai-act-digital-omnibus-oj': { verifiedAt: '2026-10-24' },
  'ec-ai-act-transparency-code-2026': { verifiedAt: '2026-11-03' },
  'ec-ai-act-transparency-code-signing-faq-2026': { verifiedAt: '2026-11-03' },
  'ec-ai-act-transparency-code-opinion-2026': { verifiedAt: '2026-10-07' },
  'ai-board-transparency-code-assessment-2026': { verifiedAt: '2026-10-07' },
  'ec-ai-act-transparency-eu-icons-2026': { verifiedAt: '2026-11-03' },
  'ec-ai-act-art50-guidelines-2026': { verifiedAt: '2026-11-03' },
  'ec-ai-act-art50-faq-2026': { verifiedAt: '2026-11-03' },
  'ec-ai-act-high-risk-draft-guidelines-2026': { verifiedAt: '2026-10-24', reviewBy: '2026-11-07' },
  'ec-ai-act-article-112-review-report-2026': { verifiedAt: '2026-10-07' },
});

/** Register as reverified on 2026-11-03. */
export const NOVEMBER_3_SOURCES = before(
  DECEMBER_12_SOURCES,
  DECEMBER_12_REVERIFIED_AT,
  PRE_DECEMBER_12_REVIEW,
);

/** Review metadata of the six implementation sources before the round of 2026-11-03. */
const PRE_NOVEMBER_3_REVIEW = Object.freeze(
  Object.fromEntries(
    [
      'ec-ai-act-ai-literacy-faq-2025',
      'ec-ai-act-transparency-code-2026',
      'ec-ai-act-transparency-code-signing-faq-2026',
      'ec-ai-act-transparency-eu-icons-2026',
      'ec-ai-act-art50-guidelines-2026',
      'ec-ai-act-art50-faq-2026',
    ].map((ref) => [ref, { verifiedAt: OCTOBER_24_REVERIFIED_AT, reviewBy: '2026-11-02' }]),
  ),
);

/** Register as reverified on 2026-10-24. */
export const OCTOBER_24_SOURCES = before(
  NOVEMBER_3_SOURCES,
  NOVEMBER_3_REVERIFIED_AT,
  PRE_NOVEMBER_3_REVIEW,
);

/** Review metadata before the round of 2026-10-24. */
const PRE_OCTOBER_24_REVIEW = Object.freeze({
  'eu-ai-act-2024-1689': { verifiedAt: OCTOBER_REVERIFIED_AT },
  'eu-ai-act-digital-omnibus-oj': { verifiedAt: OCTOBER_REVERIFIED_AT },
  'ec-ai-act-ai-literacy-faq-2025': {
    verifiedAt: OCTOBER_REVERIFIED_AT,
    reviewBy: '2026-11-02',
  },
  'ec-ai-act-transparency-code-2026': { verifiedAt: OCTOBER_REVERIFIED_AT, reviewBy: '2026-11-02' },
  'ec-ai-act-transparency-code-signing-faq-2026': {
    verifiedAt: OCTOBER_REVERIFIED_AT,
    reviewBy: '2026-11-02',
  },
  'ec-ai-act-transparency-eu-icons-2026': {
    verifiedAt: OCTOBER_REVERIFIED_AT,
    reviewBy: '2026-11-02',
  },
  'ec-ai-act-art50-guidelines-2026': { verifiedAt: OCTOBER_REVERIFIED_AT, reviewBy: '2026-11-02' },
  'ec-ai-act-art50-faq-2026': { verifiedAt: OCTOBER_REVERIFIED_AT, reviewBy: '2026-11-02' },
  'ec-ai-act-high-risk-draft-guidelines-2026': {
    verifiedAt: OCTOBER_REVERIFIED_AT,
    reviewBy: '2026-10-11',
    maxAgeDays: 14,
  },
});

/** Register as reverified on 2026-10-07. */
export const OCTOBER_7_SOURCES = before(
  OCTOBER_24_SOURCES,
  OCTOBER_24_REVERIFIED_AT,
  PRE_OCTOBER_24_REVIEW,
);

/** Metadata before the round of 2026-10-07. */
const PRE_OCTOBER_REVIEW = Object.freeze({
  'eu-ai-act-2024-1689': { verifiedAt: REVERIFIED_AT },
  'eu-ai-act-art-113': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-ai-literacy-faq-2025': { verifiedAt: REVERIFIED_AT },
  'eu-ai-act-digital-omnibus-oj': { verifiedAt: REVERIFIED_AT },
  'ep-oeil-digital-omnibus-ai-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-system-definition-guidelines-2025': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-prohibited-practices-guidelines-2025': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-gpai-guidelines-2025': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-gpai-code-2025': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-gpai-code-adequacy-2025': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-gpai-code-faq-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-gpai-training-summary-template-2025': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-art50-guidelines-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-art50-faq-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-transparency-code-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-transparency-code-signing-faq-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-transparency-eu-icons-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-transparency-code-opinion-2026': { verifiedAt: REVERIFIED_AT },
  'ai-board-transparency-code-assessment-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-high-risk-draft-guidelines-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-article-112-review-report-2026': { verifiedAt: REVERIFIED_AT },
  'ec-ai-act-page-2026-05': {
    version: 'retrieved-2026-05',
    expectCurrent: { version: 'last-updated-2026-08-03' },
  },
  'eu-ai-act-service-desk': {
    version: '2026-05-19',
    expectCurrent: { version: 'retrieved-2026-10-06' },
  },
  'iso-iec-42001-2023': {
    url: 'https://www.iso.org/standard/81230.html',
    expectCurrent: { url: 'https://www.iso.org/standard/42001' },
  },
});

/**
 * Register as reverified on 2026-09-27. GDPR/EDPB and pure threat sources keep their 2026-10-07
 * stamps (they are not used by the EU AI Act legal-status scenarios built on this state).
 */
const SEPTEMBER_27_SOURCES = before(
  OCTOBER_7_SOURCES,
  OCTOBER_REVERIFIED_AT,
  PRE_OCTOBER_REVIEW,
);

/** Review metadata before the round of 2026-09-27. */
const PRE_REVERIFICATION_REVIEW = Object.freeze({
  'eu-ai-act-2024-1689': { verifiedAt: '2026-09-21' },
  'eu-ai-act-art-113': { verifiedAt: '2026-09-21' },
  'ec-ai-act-ai-literacy-faq-2025': { verifiedAt: '2026-08-04' },
  'eu-ai-act-digital-omnibus-oj': { verifiedAt: '2026-07-24' },
  'ep-oeil-digital-omnibus-ai-2026': { verifiedAt: '2026-07-24' },
  'ec-ai-system-definition-guidelines-2025': { verifiedAt: '2026-07-23' },
  'ec-ai-act-prohibited-practices-guidelines-2025': { verifiedAt: '2026-07-23' },
  'ec-ai-act-gpai-guidelines-2025': { verifiedAt: '2026-07-23' },
  'ec-ai-act-gpai-code-2025': { verifiedAt: '2026-07-23' },
  'ec-ai-act-gpai-code-adequacy-2025': { verifiedAt: '2026-07-23' },
  'ec-ai-act-gpai-code-faq-2026': { verifiedAt: '2026-07-23' },
  'ec-ai-act-gpai-training-summary-template-2025': { verifiedAt: '2026-07-23' },
  'ec-ai-act-art50-guidelines-2026': { verifiedAt: '2026-08-04' },
  'ec-ai-act-art50-faq-2026': { verifiedAt: '2026-08-04' },
  'ec-ai-act-transparency-code-2026': { verifiedAt: '2026-08-04' },
  'ec-ai-act-transparency-code-signing-faq-2026': { verifiedAt: '2026-08-04' },
  'ec-ai-act-transparency-eu-icons-2026': {
    verifiedAt: '2026-08-04',
    version: 'last-updated-2026-07-20',
  },
  'ec-ai-act-transparency-code-opinion-2026': { verifiedAt: '2026-07-23' },
  'ai-board-transparency-code-assessment-2026': { verifiedAt: '2026-07-23' },
  'ec-ai-act-high-risk-draft-guidelines-2026': { verifiedAt: '2026-08-04', reviewBy: '2026-08-18' },
  'ec-ai-act-article-112-review-report-2026': { verifiedAt: '2026-07-23' },
});

/** Register as confirmed on 2026-09-21. */
export const SEPTEMBER_21_SOURCES = before(
  SEPTEMBER_27_SOURCES,
  REVERIFIED_AT,
  PRE_REVERIFICATION_REVIEW,
);

/**
 * Register as available in July/August 2026: the primary Regulation and its Article 113 reference
 * still carry their July review.
 */
export const JULY_SOURCES = before(SEPTEMBER_27_SOURCES, REVERIFIED_AT, {
  ...PRE_REVERIFICATION_REVIEW,
  'eu-ai-act-2024-1689': { verifiedAt: '2026-07-23' },
  'eu-ai-act-art-113': { verifiedAt: '2026-07-23' },
});
