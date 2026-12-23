/**
 * @file WP248 Data Protection Impact Assessment (DPIA) Criteria
 * @module src/data/dsgvo/wp248-criteria
 * @description
 * Defines the nine criteria from the Article 29 Working Party guidelines on DPIA (WP248 rev.01),
 * endorsed by the EDPB.
 * These criteria are used to determine whether a DPIA is required and assess risk levels.
 * Includes weighting factors and industry-specific weight modifiers.
 *
 * Each criterion represents a risk indicator for high-risk processing:
 * - Automatic scoring
 * - Automated decisions with legal/significant effect
 * - Systematic monitoring
 * - Sensitive data processing
 * - Large-scale processing
 * - Data matching/merging
 * - Processing data of vulnerable groups
 * - Innovative technological/organizational solutions
 * - Prevention of rights exercise, contract, or service use
 */

/**
 * WP248 Risk Assessment Criteria
 * Each criterion represents a condition that may trigger DPIA requirement
 */
export const WP248 = [
  {
    id: 'C1',
    labelKey: 'gdpr.wp.1',
    label: 'Bewertung oder Scoring (einschließlich Profiling)',
  },
  {
    id: 'C2',
    labelKey: 'gdpr.wp.2',
    label: 'Automatisierte Entscheidung mit rechtlicher oder ähnlich erheblicher Wirkung',
  },
  {
    id: 'C3',
    labelKey: 'gdpr.wp.3',
    label: 'Systematische Überwachung',
  },
  {
    id: 'C4',
    labelKey: 'gdpr.wp.4',
    label: 'Vertrauliche oder höchstpersönliche Daten',
  },
  {
    id: 'C5',
    labelKey: 'gdpr.wp.5',
    label: 'Datenverarbeitung in großem Umfang',
  },
  {
    id: 'C6',
    labelKey: 'gdpr.wp.6',
    label: 'Abgleich oder Zusammenführung von Datensätzen',
  },
  {
    id: 'C7',
    labelKey: 'gdpr.wp.7',
    label: 'Daten schutzbedürftiger Betroffener (z. B. Kinder, Beschäftigte, Patienten)',
  },
  {
    id: 'C8',
    labelKey: 'gdpr.wp.8',
    label: 'Innovative Nutzung oder Anwendung neuer technologischer / organisatorischer Lösungen',
  },
  {
    id: 'C9',
    labelKey: 'gdpr.wp.9',
    label: 'Verhinderung der Rechtsausübung, eines Vertragsabschlusses oder einer Dienstnutzung',
  },
];

/**
 * WP248 Weighting Heuristic
 *
 * WP248 rev.01 defines the nine criteria and the "two criteria" rule of
 * thumb, but it does not publish official numerical weights. These weights
 * are the product's internal prioritisation heuristic for ranking borderline cases.
 * Higher weight = stronger risk indicator inside the product's scoring model.
 */
export const WP248_WEIGHTS = {
  C1: 2,
  C2: 3,
  C3: 2,
  C4: 2,
  C5: 1,
  C6: 1,
  C7: 2,
  C8: 1,
  C9: 2,
};

/**
 * DPIA Threshold Score
 * If the internal weighted sum reaches this threshold, the product treats the DPIA
 * as required. The official WP248 "two criteria" rule is evaluated separately
 * in services/scoring.js so two low-weight criteria are not understated.
 *
 * REGULATORY RATIONALE (WP248 rev.01, section III.C.a):
 * ─────────────────────────────────────────────────────
 * The EDPB/WP29 guidelines state that in most cases a controller can consider
 * that processing meeting two of the [nine] criteria requires a DPIA
 * (WP248 rev.01, p. 11).
 *
 * Since the base weights of the criteria range from 1 to 3, a threshold of 4
 * marks particularly strong or industry-elevated risk constellations:
 * - several weighted criteria, OR
 * - one high-weight criterion with an industry modifier (3+1)
 *
 * This is a product-internal heuristic for prioritisation. The WP248 statement
 * that in most cases two met criteria require a DPIA is checked independently
 * of the score as a trigger of its own.
 *
 * NOTE: This score threshold is SUBORDINATE to the Art. 35(3) mandatory cases
 * in ART35_HARD_TRIGGERS, which apply regardless of the score.
 */
export const WP248_DSFA_THRESHOLD = 4;

/**
 * DPIA Recommendation Score
 * If weighted sum reaches this threshold, DPIA is recommended even if not mandatory.
 *
 * RATIONALE: score 3 can already be reached by a single criterion with weight 3
 * (C2: automated decision). In this borderline range a DPIA is not mandatory
 * but advisable.
 */
export const WP248_DSFA_RECOMMEND = 3;

/**
 * Art. 35(3) GDPR: mandatory DPIA cases
 * ═════════════════════════════════════
 * These cases trigger a DPIA REGARDLESS of the WP248 score. They derive
 * directly from Art. 35(3) GDPR and cannot be waived.
 *
 * Each trigger defines:
 * - id: unique identifier
 * - article: legal basis
 * - description: description of the case
 * - labelKey: i18n key
 * - condition: function that checks from the answers and flags whether the
 *   case is met
 *
 * Order of checks in determineDpiaStatus():
 *   1. Art. 35(3) hard triggers (this list) → 'required' naming the trigger
 *   2. Supervisory-authority list (Art. 35(4)) → not implemented here, state-specific
 *   3. WP248 score ≥ THRESHOLD → 'required'
 *   4. WP248 score ≥ RECOMMEND → 'recommended'
 *   5. Individual flags (special-categories + large-scale, art22) → 'required'
 *   6. Otherwise → 'not-required'
 */
export const ART35_HARD_TRIGGERS = [
  {
    id: 'art35-3-a',
    article: 'Art. 35(3)(a) DSGVO',
    descriptionKey: 'gdpr.art35.3a',
    description:
      'Systematische und umfassende Bewertung persönlicher Aspekte natürlicher Personen, ' +
      'die sich auf automatisierte Verarbeitung einschließlich Profiling gründet und die ' +
      'ihrerseits als Grundlage für Entscheidungen dient, die Rechtswirkung gegenüber ' +
      'natürlichen Personen entfalten oder diese in ähnlich erheblicher Weise beeinträchtigen.',
    /**
     * Check: scoring/profiling (C1) AND decisions with legal or similarly significant effects that
     * are either automated (C2) or taken by a person on the basis of the evaluation. Unlike
     * Art. 22, Art. 35(3)(a) does not require a decision based solely on automated processing
     * (WP251 rev.01, chapter VI).
     * Art. 22 alone is not necessarily sufficient for the hard Art. 35(3)(a) case.
     */
    condition(criteria, flags) {
      return criteria.has('C1') && (criteria.has('C2') || flags.has('evaluation-based-decision'));
    },
    /** True while it is not stated whether decisions are based on the evaluation (question dsfa-1b). */
    open(criteria, _flags, answers) {
      return (
        criteria.has('C1') && !criteria.has('C2') && !['yes', 'no'].includes(answers?.['dsfa-1b'])
      );
    },
    openReason: 'art35-3-evaluation-open',
  },
  {
    id: 'art35-3-b',
    article: 'Art. 35(3)(b) DSGVO',
    descriptionKey: 'gdpr.art35.3b',
    description:
      'Umfangreiche Verarbeitung besonderer Kategorien von personenbezogenen Daten ' +
      'gemäß Art. 9 Abs. 1 oder von personenbezogenen Daten über strafrechtliche ' +
      'Verurteilungen und Straftaten gemäß Art. 10.',
    /**
     * Check: special categories of data (Art. 9) OR criminal offences (Art. 10),
     * EACH on a large scale (C5 or the large-scale flag)
     */
    condition(criteria, flags) {
      const hasSpecialOrCriminal = flags.has('special-categories') || flags.has('art10');
      const isLargeScale = criteria.has('C5') || flags.has('large-scale');
      return hasSpecialOrCriminal && isLargeScale;
    },
  },
  {
    id: 'art35-3-c',
    article: 'Art. 35(3)(c) DSGVO',
    descriptionKey: 'gdpr.art35.3c',
    description: 'Systematische umfangreiche Überwachung öffentlich zugänglicher Bereiche.',
    /**
     * Check: systematic monitoring (C3) AND large scale (C5 or large-scale)
     * AND a publicly accessible area.
     */
    condition(criteria, flags) {
      return (
        criteria.has('C3') &&
        (criteria.has('C5') || flags.has('large-scale')) &&
        flags.has('public-area-monitoring')
      );
    },
  },
];

/**
 * Industry-Specific Weight Modifiers
 * Adjust criterion weights based on organizational sector
 * Applied on top of base WP248_WEIGHTS
 *
 * Industries:
 * - finance: Banking, insurance, securities (highly regulated)
 * - health: Healthcare, pharmacy, medical devices
 * - public: Government, municipalities, public administration
 * - telecom: Telecommunications, IT services
 * - education: Education, research institutions
 * - none: Default, no specific industry
 */
export const INDUSTRY_WEIGHT_MODS = {
  finance: {
    C1: 1,
    C2: 1,
    C4: 1,
    C9: 1,
  },
  health: {
    C4: 2,
    C7: 1,
    C5: 1,
  },
  public: {
    C3: 1,
    C5: 1,
    C7: 1,
  },
  telecom: {
    C3: 1,
    C5: 1,
    C6: 1,
  },
  education: {
    C7: 2,
    C3: 1,
  },
  none: {},
};

/**
 * Get the label for a WP248 criterion
 * Uses i18n if available, falls back to default label
 *
 * @param {Object} criterion - WP248 criterion object
 * @param {Function} [i18nFn] - Optional i18n translation function
 * @returns {string} Criterion label
 */
export function wpLabel(criterion, i18nFn) {
  return typeof i18nFn === 'function' && criterion.labelKey
    ? i18nFn(criterion.labelKey)
    : criterion.label;
}

/**
 * All nine WP248 criteria with their answer status (yes/no/na/open).
 *
 * Canonical, pure derivation from the step 6 answers (`dsfa-1` .. `dsfa-9`).
 * `na` stays a status of its own (shown as "not applicable", never as "no").
 * Shared source for PDF (report-gdpr-v2), DOCX and XLSX, so the same
 * assessment is reported identically in every export format.
 *
 * Criteria that the scoring core derives from other answers (e.g. health
 * data -> C4) get the status `derived` with the triggering questions
 * (`derivedFrom`); the interface, PDF, DOCX and XLSX thus show the same
 * criteria state as the weighted score.
 *
 * @param {Object} answers - step 6 answer object (question ID -> raw answer)
 * @param {{criteria?: string[], sources?: Object<string, string[]>}} [derived]
 *   `breakdown.dpia.criteria` / `breakdown.dpia.criteriaSources`
 * @returns {Array<{id: string, criterion: Object, status: 'yes'|'derived'|'no'|'na'|'open',
 *   derivedFrom?: string[]}>}
 */
export function buildWp248Rows(answers, { criteria = [], sources = {} } = {}) {
  const source = answers && typeof answers === 'object' ? answers : {};
  const effective = new Set(Array.isArray(criteria) ? criteria : []);
  return WP248.map((criterion, idx) => {
    const raw = source[`dsfa-${idx + 1}`];
    if (raw === 'yes') return { id: criterion.id, criterion, status: 'yes' };
    if (effective.has(criterion.id)) {
      const from = Array.isArray(sources?.[criterion.id]) ? sources[criterion.id] : [];
      return { id: criterion.id, criterion, status: 'derived', derivedFrom: [...from] };
    }
    let status = 'open';
    if (raw === 'no') status = 'no';
    else if (raw === 'na') status = 'na';
    return { id: criterion.id, criterion, status };
  });
}

/**
 * Calculate weighted score for WP248 criteria
 * Takes a set of selected criteria and applies industry-specific weights
 *
 * @param {Set<string>} selectedCriteria - Set of selected criterion IDs (e.g., {'C1', 'C3'})
 * @param {string} [industry='none'] - Industry sector for weight modifiers
 * @returns {number} Calculated weighted score
 */
export function calculateWP248Score(selectedCriteria, industry = 'none') {
  let score = 0;
  const mods = INDUSTRY_WEIGHT_MODS[industry] || INDUSTRY_WEIGHT_MODS.none;

  selectedCriteria.forEach((criteriaId) => {
    const baseWeight = WP248_WEIGHTS[criteriaId] || 0;
    const modifier = mods[criteriaId] || 0;
    score += baseWeight + modifier;
  });

  return score;
}

/**
 * Determine DPIA requirement status (SCORE ONLY)
 *
 * @deprecated Use determineDpiaStatus() from services/scoring.js instead, which
 * also considers the Art. 35(3) mandatory cases and impact flags. This
 * function checks ONLY the score and can miss mandatory DPIAs.
 *
 * @param {number} score - Calculated WP248 weighted score
 * @returns {string} Status: 'required', 'recommended', 'not-required'
 */
export function getDPIAStatus(score) {
  if (score >= WP248_DSFA_THRESHOLD) {
    return 'required';
  }
  if (score >= WP248_DSFA_RECOMMEND) {
    return 'recommended';
  }
  return 'not-required';
}
