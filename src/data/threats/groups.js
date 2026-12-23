/**
 * @file Threat Risk Group Metadata
 * @module src/data/threats/groups
 * @description
 * Defines the 11 risk groups into which all base threats are classified
 * (G11: legal, compliance and vendor
 * management risks whose primary weakness is organisational or legal).
 * Orthogonal to the 3 lifecycle phases (see phases.js): a phase describes
 * WHEN in the AI lifecycle a threat originates, a risk group describes WHAT
 * KIND of risk it represents. Used for grouping, filtering and the
 * risk-group badge in Step 2.
 *
 * Each group carries:
 *  - id       : Stable identifier used as `threat.groupId`
 *  - labelKey : i18n key - resolves via `t()` at render time
 *  - fallback : Default German label (used when i18n is not initialised)
 *  - order    : Numeric ordering for filter/list UI
 *
 * Validated against OWASP LLM Top 10 2025,
 * MITRE ATLAS, NIST AI 100-2e2025/AI 600-1, ENISA and BSI taxonomies.
 */

export const GROUPS = Object.freeze({
  'G01-supply-chain': {
    id: 'G01-supply-chain',
    labelKey: 'threat.group.G01-supply-chain',
    fallback: 'Lieferkette und Herkunft',
    order: 1,
  },
  'G02-manipulation': {
    id: 'G02-manipulation',
    labelKey: 'threat.group.G02-manipulation',
    fallback: 'Manipulation von Modell und Trainingsdaten',
    order: 2,
  },
  'G03-prompt-attacks': {
    id: 'G03-prompt-attacks',
    labelKey: 'threat.group.G03-prompt-attacks',
    fallback: 'Prompt-Angriffe und Umgehung von Schutzmechanismen',
    order: 3,
  },
  'G04-attacks-operation': {
    id: 'G04-attacks-operation',
    labelKey: 'threat.group.G04-attacks-operation',
    fallback: 'Angriffe auf Modell und Betrieb',
    order: 4,
  },
  'G05-privacy': {
    id: 'G05-privacy',
    labelKey: 'threat.group.G05-privacy',
    fallback: 'Datenschutz und Datenabfluss',
    order: 5,
  },
  'G06-app-integration': {
    id: 'G06-app-integration',
    labelKey: 'threat.group.G06-app-integration',
    fallback: 'Anwendungs- und Integrationssicherheit',
    order: 6,
  },
  'G07-harmful-content': {
    id: 'G07-harmful-content',
    labelKey: 'threat.group.G07-harmful-content',
    fallback: 'Schädliche Inhalte',
    order: 7,
  },
  'G08-malicious-use': {
    id: 'G08-malicious-use',
    labelKey: 'threat.group.G08-malicious-use',
    fallback: 'Missbrauch für Angriffe, Betrug und Desinformation',
    order: 8,
  },
  'G09-agentic': {
    id: 'G09-agentic',
    labelKey: 'threat.group.G09-agentic',
    fallback: 'Autonome KI und Agenten',
    order: 9,
  },
  'G10-reliability-governance': {
    id: 'G10-reliability-governance',
    labelKey: 'threat.group.G10-reliability-governance',
    fallback: 'Verlässlichkeit und verantwortliche Nutzung',
    order: 10,
  },
  'G11-legal-compliance-vendor': {
    id: 'G11-legal-compliance-vendor',
    labelKey: 'threat.group.G11-legal-compliance-vendor',
    fallback: 'Recht, Compliance und Anbietersteuerung',
    order: 11,
  },
});

/**
 * Get a risk-group definition by id.
 * @param {string} groupId - Stable group id, e.g. "G05-privacy".
 * @returns {Object|null} Group record or null.
 */
export function getGroup(groupId) {
  return GROUPS[groupId] || null;
}

/**
 * Return all risk groups sorted by their `order` field.
 * @returns {Array<Object>}
 */
export function listGroups() {
  return Object.values(GROUPS).sort((a, b) => a.order - b.order);
}

/**
 * Normalize a group-like value (id, slug, or fallback label) to a canonical
 * group id. Unknown values resolve to ''.
 * @param {string} value
 * @returns {string}
 */
export function normalizeGroupId(value) {
  const clean = String(value || '').trim();
  if (!clean) return '';
  if (GROUPS[clean]) return clean;
  const lower = clean.toLowerCase();
  for (const group of Object.values(GROUPS)) {
    if (group.id.toLowerCase() === lower) return group.id;
    if (group.fallback.trim().toLowerCase() === lower) return group.id;
  }
  return '';
}

/**
 * Resolve the human-readable risk-group label.
 * @param {string} groupId
 * @param {Function} [i18nFn] - Optional `t()` function.
 * @returns {string}
 */
export function groupLabel(groupId, i18nFn) {
  const g = getGroup(groupId);
  if (!g) return '';
  if (typeof i18nFn === 'function') {
    const translated = i18nFn(g.labelKey);
    if (translated && translated !== g.labelKey) return translated;
  }
  return g.fallback;
}
