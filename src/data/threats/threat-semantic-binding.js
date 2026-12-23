/**
 * Stable, mapping-independent snapshot of the threat semantics that were
 * compared with primary sources. Keeping the exact snapshot in the evidence
 * package lets the synchronous browser resolver compare semantics directly;
 * it does not have to trust an identifier or a caller-supplied hash.
 */

const SEMANTIC_FIELDS = Object.freeze([
  ['nameKey', 'name'],
  ['summaryKey', 'summary'],
  ['descriptionKey', 'description'],
  ['impactKey', 'impact'],
  ['exampleKey', 'example'],
]);

function text(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function canonicalStringify(value) {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalStringify).join(',')}]`;
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${canonicalStringify(value[key])}`)
    .join(',')}}`;
}

export function threatSemanticSnapshot(threat, translations = {}) {
  const localized = {};
  for (const [keyField, inlineField] of SEMANTIC_FIELDS) {
    const key = text(threat?.[keyField]);
    localized[inlineField] = {
      key,
      de: text(key ? translations.de?.[key] : ''),
      en: text(key ? translations.en?.[key] : ''),
      inline: text(threat?.[inlineField]),
    };
  }
  return {
    id: text(threat?.id),
    number: Number(threat?.number || 0),
    groupId: text(threat?.groupId),
    phaseId: text(threat?.phaseId),
    riskType: text(threat?.riskType),
    localized,
  };
}

export function threatSemanticsMatch(threat, expectedSnapshot, translations = {}) {
  if (!threat || !expectedSnapshot) return false;
  return (
    canonicalStringify(threatSemanticSnapshot(threat, translations)) ===
    canonicalStringify(expectedSnapshot)
  );
}
