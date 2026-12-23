/**
 * @file Framework tag groups of a threat (display only)
 * @module src/components/threat-framework-tags
 * @description
 * One rule set for the framework tag row of a threat, shared by the step
 * interface (step2-renderer, `.map-tag`) and UI v2 (risiko detail, `.chip.fw`):
 *
 * - `detailOnly` frameworks (IASR, ENISA) get no tag; their rows stay in the
 *   reference table and the exports.
 * - `displayContext: 'financial'` frameworks (DORA) get a tag only when the
 *   assessment has a financial-sector context; the table always lists them.
 * - `groupByPublication` frameworks get one tag per publication identity;
 *   rows without a publication identity share one tag with the framework
 *   label.
 *
 * Nothing here decides whether a relation is verified; the caller passes
 * resolved rows (`{ frameworkId, evidence }`) only.
 */

import { listFrameworks } from '../data/threats/mappings.js';

/**
 * Identifier shown in a tag. Official identifiers that are technical keys in
 * camelCase (CoSAI Risk Map: "riskPromptInjection") are shown by their
 * official title; the reference table keeps the identifier itself.
 * @param {Object} evidence resolved evidence row
 * @returns {string}
 */
export function frameworkTagIdentifier(evidence) {
  const id = String(evidence?.officialIdentifier || '').trim();
  const title = String(evidence?.officialTitle || '').trim();
  if (title && /^[a-z]+[A-Z][A-Za-z0-9]*$/.test(id)) return title;
  return id;
}

/**
 * Group resolved reference rows into framework tags.
 * @param {Array<Object>|Map<string, Array<Object>>} rows resolved rows with `frameworkId` and `evidence`
 * @param {Object} [options]
 * @param {Array<Object>} [options.frameworks] defaults to listFrameworks()
 * @param {boolean} [options.financialContext] DORA financial-sector context
 * @returns {Array<{framework: Object, publicationLabel: string, rows: Array<Object>}>}
 *   `publicationLabel` is empty for a tag carrying the framework label
 */
export function groupFrameworkTags(rows, options = {}) {
  const frameworks = options.frameworks || listFrameworks();
  const financialContext = options.financialContext === true;
  const byFramework =
    rows instanceof Map
      ? rows
      : (rows || []).reduce((map, row) => {
          map.set(row.frameworkId, [...(map.get(row.frameworkId) || []), row]);
          return map;
        }, new Map());
  const tags = [];
  for (const framework of frameworks) {
    const entries = byFramework.get(framework.id) || [];
    if (!entries.length) continue;
    if (framework.detailOnly) continue;
    if (framework.displayContext === 'financial' && !financialContext) continue;
    if (!framework.groupByPublication) {
      tags.push({ framework, publicationLabel: '', rows: entries });
      continue;
    }
    const groups = new Map();
    for (const row of entries) {
      const key = row.evidence?.publicationId || '';
      groups.set(key, [...(groups.get(key) || []), row]);
    }
    for (const [key, groupRows] of groups) {
      const publicationLabel = groupRows[0]?.evidence?.publicationLabel || '';
      tags.push({
        framework,
        publicationLabel: key && publicationLabel ? publicationLabel : '',
        rows: groupRows,
      });
    }
  }
  return tags;
}
