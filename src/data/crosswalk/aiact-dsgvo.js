/**
 * @file src/data/crosswalk/aiact-dsgvo.js
 * @module data/crosswalk/aiact-dsgvo
 *
 * AI Act x GDPR crosswalk.
 *
 * Pure, framework-agnostic mapping of the four obligation areas where the EU AI
 * Act and the GDPR overlap but are regulated separately, plus a pure resolver
 * that turns per-area coverage into a consolidatable register. This module is
 * only the MAPPING and the projection logic - it holds no assessment answers
 * and reads no global state. Extraction of coverage from the Step-5 obligation
 * state and the Step-6 DSGVO checkpoints is not part of this module; keeping
 * it out makes the crosswalk unit-testable and collision-free.
 *
 * The four areas and their article pairings mirror the verified research
 * finding (IAPP mapping of GDPR x EU AI Act): human oversight, transparency,
 * traceability/logging and security. `labelFallback` carries an English default
 * so the module is self-sufficient before the i18n keys are registered.
 */

/**
 * The four overlapping obligation areas. `aiAct` / `dsgvo` list the article
 * references on each side; `consolidation` explains how one piece of evidence
 * can satisfy both regimes.
 */
export const CROSSWALK_AREAS = Object.freeze([
  {
    key: 'human-oversight',
    labelKey: 'gdpr.crosswalk.area.humanOversight',
    labelFallback: 'Human oversight',
    aiAct: [{ article: '14', role: 'provider/deployer' }],
    // Art. 14 is a requirement inside the high-risk umbrella obligations
    // (provider Art. 16, deployer Art. 26), not a standalone catalog entry.
    aiActObligationIds: ['providerHighRisk', 'deployerHighRisk'],
    dsgvo: [{ article: '22', role: 'controller' }],
    consolidationKey: 'gdpr.crosswalk.consol.humanOversight',
    consolidationFallback:
      'One documented oversight design (who reviews, when, with what authority to override) can evidence both the AI Act Art. 14 oversight measures and the GDPR Art. 22 safeguards against solely automated decisions.',
  },
  {
    key: 'transparency',
    labelKey: 'gdpr.crosswalk.area.transparency',
    labelFallback: 'Transparency and information',
    aiAct: [{ article: '26(11)', role: 'deployer' }],
    // Art. 26(11) duty to inform affected persons sits in the deployer
    // high-risk obligation (Art. 26).
    aiActObligationIds: ['deployerHighRisk'],
    dsgvo: [{ article: '13' }, { article: '14' }, { article: '15' }],
    consolidationKey: 'gdpr.crosswalk.consol.transparency',
    consolidationFallback:
      'A unified transparency notice can satisfy both the AI Act Art. 26(11) duty to inform affected persons and the GDPR Art. 13-15 information and access duties.',
  },
  {
    key: 'traceability',
    labelKey: 'gdpr.crosswalk.area.traceability',
    labelFallback: 'Traceability and record-keeping',
    aiAct: [{ article: '11' }, { article: '12' }, { article: '26(6)' }],
    // Documentation/logging (Art. 11/12) are provider duties (Art. 16); log
    // retention (Art. 26(6)) is a deployer duty (Art. 26).
    aiActObligationIds: ['providerHighRisk', 'deployerHighRisk'],
    dsgvo: [{ article: '30' }],
    consolidationKey: 'gdpr.crosswalk.consol.traceability',
    consolidationFallback:
      'A combined register eliminates duplication: the AI Act technical documentation, logging and Art. 26(6) log-retention align with the GDPR Art. 30 record of processing activities.',
  },
  {
    key: 'security',
    labelKey: 'gdpr.crosswalk.area.security',
    labelFallback: 'Security and robustness',
    aiAct: [{ article: '15(5)', role: 'provider' }],
    // Accuracy/robustness/cybersecurity (Art. 15) is a provider duty (Art. 16).
    aiActObligationIds: ['providerHighRisk'],
    dsgvo: [{ article: '32', role: 'controller/processor' }],
    consolidationKey: 'gdpr.crosswalk.consol.security',
    consolidationFallback:
      'One security and robustness evidence set (measures, testing, resilience) can serve both the AI Act Art. 15(5) accuracy/robustness/cybersecurity duty and the GDPR Art. 32 security of processing.',
  },
]);

/** Stable ordered list of crosswalk area keys. */
export const CROSSWALK_AREA_KEYS = Object.freeze(CROSSWALK_AREAS.map((a) => a.key));

function articleList(refs) {
  return refs.map((r) => r.article);
}

/**
 * Resolve the crosswalk register from per-area coverage.
 *
 * Coverage is a plain projection over the two assessments: for each area,
 * whether the AI Act side and the DSGVO side are addressed. A row is a `gap`
 * when either side is missing, and `consolidatable` when both are present (one
 * piece of evidence can then serve both regimes). Pure: no state reads.
 *
 * @param {Object.<string, {aiAct?: boolean, dsgvo?: boolean}>} [coverage]
 * @returns {Array<{key:string, labelKey:string, labelFallback:string, aiActArticles:string[], dsgvoArticles:string[], aiActCovered:boolean, dsgvoCovered:boolean, gap:boolean, consolidatable:boolean, consolidationKey:string, consolidationFallback:string}>}
 */
export function resolveCrosswalk(coverage = {}) {
  return CROSSWALK_AREAS.map((area) => {
    const cov = (coverage && coverage[area.key]) || {};
    const aiActCovered = cov.aiAct === true;
    const dsgvoCovered = cov.dsgvo === true;
    return {
      key: area.key,
      labelKey: area.labelKey,
      labelFallback: area.labelFallback,
      aiActArticles: articleList(area.aiAct),
      dsgvoArticles: articleList(area.dsgvo),
      aiActCovered,
      dsgvoCovered,
      gap: !aiActCovered || !dsgvoCovered,
      consolidatable: aiActCovered && dsgvoCovered,
      consolidationKey: area.consolidationKey,
      consolidationFallback: area.consolidationFallback,
    };
  });
}

/**
 * Summary counters over a resolved register, for a cockpit/register headline.
 * @param {ReturnType<typeof resolveCrosswalk>} rows
 * @returns {{ total:number, gaps:number, consolidatable:number, fullyCovered:number }}
 */
export function summarizeCrosswalk(rows = []) {
  return {
    total: rows.length,
    gaps: rows.filter((r) => r.gap).length,
    consolidatable: rows.filter((r) => r.consolidatable).length,
    fullyCovered: rows.filter((r) => r.aiActCovered && r.dsgvoCovered).length,
  };
}

/**
 * Derive per-area coverage from normalized assessment signals.
 *
 * Pure adapter from the two assessments to the coverage shape `resolveCrosswalk`
 * consumes, without reading global state or the Step-5/6 modules (callers do
 * that wiring). `presentObligationIds` are the EU AI Act obligation
 * ids the assessment carries (getState('aiact').obligations); `addressedDsgvoArticles`
 * are the GDPR article numbers the DSGVO assessment has answered. An area's AI
 * Act side counts as covered when any of its umbrella obligations is present;
 * its GDPR side when any of its articles was addressed.
 *
 * Compose with the resolver:
 *   resolveCrosswalk(extractCoverageFromObligations(aiactObligations, dsgvoArticles))
 *
 * @param {string[]} [presentObligationIds]
 * @param {string[]} [addressedDsgvoArticles]
 * @returns {Object.<string,{aiAct:boolean, dsgvo:boolean}>}
 */
export function extractCoverageFromObligations(
  presentObligationIds = [],
  addressedDsgvoArticles = [],
) {
  const present = new Set(presentObligationIds || []);
  const addressed = new Set((addressedDsgvoArticles || []).map(String));
  const coverage = {};
  for (const area of CROSSWALK_AREAS) {
    coverage[area.key] = {
      aiAct: area.aiActObligationIds.some((id) => present.has(id)),
      dsgvo: area.dsgvo.some((ref) => addressed.has(String(ref.article))),
    };
  }
  return coverage;
}
