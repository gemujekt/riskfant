/**
 * @file src/measures/open-items.js
 * @module measures/open-items
 *
 * Pure, node-testable open-items detector.
 * Returns one uniform list `{ key, module, label, refLink, severity }` of
 * relevant threats without an active linked measure, unmet EU AI Act
 * obligation requirements and set GDPR checkpoint flags. An item counts as
 * "addressed" (and leaves the list) as soon as at least one measure that is
 * NOT rejected links to it.
 *
 * No DOM, catalogue or i18n dependency: threat and GDPR candidates arrive with
 * their `label` already resolved by the caller (which has catalogue and i18n
 * access); buildEuAiActComplianceViewState() supplies the EU AI Act
 * requirement texts itself.
 */

const DEFAULT_SEVERITY = 'medium';

function hasActiveLinkedMeasure(measures, matchLink) {
  return (Array.isArray(measures) ? measures : []).some((measure) => (
    measure
    && measure.status !== 'rejected'
    && Array.isArray(measure.links)
    && measure.links.some(matchLink)
  ));
}

/**
 * @param {Array<{ threatId: number|string, label: string, severity?: string }>} threatCandidates
 *   Relevant threats pre-filtered by the caller (relevant === true) with
 *   resolved display text.
 * @param {object[]} measures
 * @returns {Array<object>} open items, module `threats`
 */
export function detectOpenThreatItems(threatCandidates, measures) {
  return (Array.isArray(threatCandidates) ? threatCandidates : [])
    .filter((candidate) => candidate && candidate.threatId != null)
    .filter((candidate) => {
      const threatId = Number(candidate.threatId);
      return !hasActiveLinkedMeasure(measures, (link) => link.type === 'threat' && link.threatId === threatId);
    })
    .map((candidate) => ({
      key: `threat:${candidate.threatId}`,
      module: 'threats',
      label: String(candidate.label || `Threat ${candidate.threatId}`),
      refLink: { type: 'threat', threatId: Number(candidate.threatId) },
      severity: candidate.severity || DEFAULT_SEVERITY,
    }));
}

/**
 * @param {object} complianceViewState result of buildEuAiActComplianceViewState()
 * @param {object[]} measures
 * @returns {Array<object>} open items, module `euAiAct`: ALL unmet
 *   requirements (not only the deadline-prioritized `nextItems`).
 */
export function detectOpenObligationItems(complianceViewState, measures) {
  const obligations = Array.isArray(complianceViewState?.obligations) ? complianceViewState.obligations : [];
  return obligations
    .flatMap((obligation) => (Array.isArray(obligation.items) ? obligation.items : []))
    .filter((item) => item && item.checked !== true && item.key)
    .filter((item) => !hasActiveLinkedMeasure(
      measures,
      (link) => link.type === 'euAiActObligation' && link.requirementKey === item.key,
    ))
    .map((item) => ({
      key: `euAiAct:${item.key}`,
      module: 'euAiAct',
      label: String(item.text || item.key),
      refLink: { type: 'euAiActObligation', obligationId: item.obligationId, requirementKey: item.key },
      severity: item.deadlineStatus === 'overdue' ? 'high' : DEFAULT_SEVERITY,
    }));
}

/**
 * @param {Array<{ flagId: string, label: string, severity?: string }>} gdprFlagCandidates
 *   Currently set GDPR checkpoint flags, resolved by the caller.
 * @param {object[]} measures
 * @returns {Array<object>} open items, module `gdpr`
 */
export function detectOpenGdprItems(gdprFlagCandidates, measures) {
  return (Array.isArray(gdprFlagCandidates) ? gdprFlagCandidates : [])
    .filter((candidate) => candidate && candidate.flagId)
    .filter((candidate) => !hasActiveLinkedMeasure(
      measures,
      (link) => link.type === 'gdprCheckpoint' && link.flagId === candidate.flagId,
    ))
    .map((candidate) => ({
      key: `gdpr:${candidate.flagId}`,
      module: 'gdpr',
      label: String(candidate.label || candidate.flagId),
      refLink: { type: 'gdprCheckpoint', flagId: candidate.flagId },
      severity: candidate.severity || DEFAULT_SEVERITY,
    }));
}

/**
 * Combined suggestion list across all three modules (governance entry point).
 * @param {{ threatCandidates?: object[], complianceViewState?: object, gdprFlagCandidates?: object[], measures?: object[] }} input
 * @returns {Array<object>}
 */
export function detectOpenItems({ threatCandidates, complianceViewState, gdprFlagCandidates, measures } = {}) {
  return [
    ...detectOpenThreatItems(threatCandidates, measures),
    ...detectOpenObligationItems(complianceViewState, measures),
    ...detectOpenGdprItems(gdprFlagCandidates, measures),
  ];
}
