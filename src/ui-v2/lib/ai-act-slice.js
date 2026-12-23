// One EU AI Act slice per interface document.
// The interface reads and writes the check in doc.euAiAct only. Files and documents of the shared
// writers carry copies of it under further keys (euResult, euComplianceChecks and others). A copy
// kept in the document goes stale with the next answer or check mark and then contradicts the
// slice, so the copies are folded into the slice when a document enters the interface.
const isObj = (v) => Boolean(v) && typeof v === 'object' && !Array.isArray(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

const SLICE_COPIES = ['aiact', 'aiAct', 'euResult'];
// Field of the slice -> keys of its copies at the document root, in reading order.
const FIELD_COPIES = {
  complianceChecks: ['complianceChecks', 'euComplianceChecks', 'euCompliance'],
  complianceKeySchemaVersion: ['complianceKeySchemaVersion', 'euComplianceKeySchemaVersion'],
  complianceCheckOrphans: ['complianceCheckOrphans', 'euComplianceCheckOrphans'],
  complianceEvidence: ['complianceEvidence', 'euComplianceEvidence'],
  complianceAttestationSchemaVersion: [
    'complianceAttestationSchemaVersion',
    'euComplianceAttestationSchemaVersion',
  ],
  complianceCheckAttestations: ['complianceCheckAttestations', 'euComplianceCheckAttestations'],
};
const COPY_KEYS = [...SLICE_COPIES, 'euFlowchart', ...Object.values(FIELD_COPIES).flat()];

// A slice that states its answers, even an empty set after a restart of the check, is current.
const statesAnswers = (s) =>
  isObj(s) &&
  ['answers', 'classificationQuestions', 'answerPath', 'flowchart'].some(
    (k) => s[k] !== undefined && s[k] !== null,
  );

/**
 * Folds the copies into doc.euAiAct and removes them. The slice wins wherever it states a value; a
 * copy only supplies what the slice does not have. Changes and returns `doc`.
 */
export function foldAiActCopies(doc) {
  if (!isObj(doc) || !COPY_KEYS.some((k) => has(doc, k))) return doc;
  let slice = isObj(doc.euAiAct) ? doc.euAiAct : {};
  if (!statesAnswers(slice)) {
    const copy =
      SLICE_COPIES.map((k) => doc[k]).find(statesAnswers) ||
      (isObj(doc.euFlowchart) ? { flowchart: doc.euFlowchart } : null);
    if (copy) slice = { ...copy, ...slice };
  }
  for (const [field, keys] of Object.entries(FIELD_COPIES)) {
    if (slice[field] !== undefined && slice[field] !== null) continue;
    const key = keys.find((k) => doc[k] !== undefined && doc[k] !== null);
    if (key) slice = { ...slice, [field]: doc[key] };
  }
  doc.euAiAct = slice;
  for (const k of COPY_KEYS) delete doc[k];
  return doc;
}
