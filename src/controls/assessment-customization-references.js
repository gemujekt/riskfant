/**
 * Pure scanner for assessment-local consultant-control dependencies.
 *
 * Only the two domains that can legitimately retain a profile control are
 * inspected: planned threat mitigations and Measures-Register threat origins.
 * Framework modules also use fields named `controlId`; scanning arbitrary
 * objects would therefore misclassify valid EU-AI-Act/GDPR evidence.
 */

import { isValidCustomizationControlId } from './customization-identifiers.js';

const MAX_REFERENCE_SCAN_NODES = 500_000;
const DIRECT_REFERENCE_KEYS = Object.freeze([
  'controlId',
  'catalogMitigationId',
  'customControlId',
  'sourceControlId',
]);
const REFERENCE_LIST_KEYS = Object.freeze([
  'controlIds',
  'catalogMitigationIds',
  'customControlIds',
]);
const PLANNED_LIST_KEYS = Object.freeze(['plannedItems', 'plannedMitigations', 'mitigations']);

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function scanWithinBudget(value) {
  const seen = new WeakSet();
  const pending = [value];
  let scannedNodes = 0;
  while (pending.length) {
    const item = pending.pop();
    if (!item || typeof item !== 'object' || seen.has(item)) continue;
    seen.add(item);
    scannedNodes += 1;
    if (scannedNodes > MAX_REFERENCE_SCAN_NODES) return false;
    for (const child of Object.values(item)) pending.push(child);
  }
  return true;
}

function collectDirectReferences(value, ids) {
  // Plain `mitigations` may contain free-text strings and therefore no stable
  // profile dependency.
  if (!isRecord(value)) return { ok: true };
  for (const key of DIRECT_REFERENCE_KEYS) {
    if (!Object.hasOwn(value, key)) continue;
    if (typeof value[key] !== 'string' || !value[key].trim()) {
      return { ok: false, reason: 'invalid-control-reference-value' };
    }
    ids.add(value[key].trim());
  }
  for (const key of REFERENCE_LIST_KEYS) {
    if (!Object.hasOwn(value, key)) continue;
    if (!Array.isArray(value[key])) {
      return { ok: false, reason: 'invalid-control-reference-list' };
    }
    for (const candidate of value[key]) {
      if (typeof candidate !== 'string' || !candidate.trim()) {
        return { ok: false, reason: 'invalid-control-reference-value' };
      }
      ids.add(candidate.trim());
    }
  }
  return { ok: true };
}

/**
 * @param {object} autosave parsed assessment autosave
 * @param {{ builtInControlIds?: Set<string> }} [options]
 * @returns {{ ok:true, controlIds:string[] } | { ok:false, reason:string, controlIds:[] }}
 */
export function resolveAssessmentCustomizationControlReferences(autosave, options = {}) {
  if (!isRecord(autosave)) {
    return { ok: false, reason: 'invalid-autosave', controlIds: [] };
  }
  if (!scanWithinBudget(autosave)) {
    return { ok: false, reason: 'scan-budget-exceeded', controlIds: [] };
  }

  const ids = new Set();
  let scannedNodes = 0;
  const scanRecord = (record) => {
    scannedNodes += 1;
    if (scannedNodes > MAX_REFERENCE_SCAN_NODES) {
      return { ok: false, reason: 'scan-budget-exceeded' };
    }
    return collectDirectReferences(record, ids);
  };

  const assessments =
    isRecord(autosave.assessments) || Array.isArray(autosave.assessments)
      ? Object.values(autosave.assessments)
      : [];
  if (Array.isArray(autosave?.modules?.threats?.evaluations)) {
    assessments.push(...autosave.modules.threats.evaluations);
  }
  for (const assessment of assessments) {
    if (!isRecord(assessment)) continue;
    scannedNodes += 1;
    if (scannedNodes > MAX_REFERENCE_SCAN_NODES) {
      return { ok: false, reason: 'scan-budget-exceeded', controlIds: [] };
    }
    for (const listKey of PLANNED_LIST_KEYS) {
      if (!Object.hasOwn(assessment, listKey)) continue;
      const plannedItems = assessment[listKey];
      if (!Array.isArray(plannedItems)) {
        return {
          ok: false,
          reason: 'invalid-planned-control-reference-list',
          controlIds: [],
        };
      }
      for (const plannedItem of plannedItems) {
        const scanned = scanRecord(plannedItem);
        if (!scanned.ok) return { ok: false, reason: scanned.reason, controlIds: [] };
      }
    }
  }

  const measures = [];
  for (const measureModule of [autosave.measures, autosave?.modules?.measures]) {
    if (!isRecord(measureModule) || !Object.hasOwn(measureModule, 'items')) continue;
    if (!Array.isArray(measureModule.items)) {
      return {
        ok: false,
        reason: 'invalid-measure-control-reference-list',
        controlIds: [],
      };
    }
    measures.push(...measureModule.items);
  }
  for (const measure of measures) {
    if (!isRecord(measure)) continue;
    scannedNodes += 1;
    if (scannedNodes > MAX_REFERENCE_SCAN_NODES) {
      return { ok: false, reason: 'scan-budget-exceeded', controlIds: [] };
    }
    const origin = measure.origin;
    if (!isRecord(origin)) continue;
    if (Object.hasOwn(origin, 'type') && origin.type !== 'threat') {
      if (['manual', 'euAiAct', 'gdpr'].includes(origin.type)) continue;
      return { ok: false, reason: 'invalid-measure-origin-type', controlIds: [] };
    }
    const scanned = scanRecord(origin);
    if (!scanned.ok) return { ok: false, reason: scanned.reason, controlIds: [] };
  }

  const builtInControlIds =
    options.builtInControlIds instanceof Set ? options.builtInControlIds : new Set();
  const externalControlIds = [...ids].filter((id) => !builtInControlIds.has(id));
  if (externalControlIds.some((id) => !isValidCustomizationControlId(id))) {
    return {
      ok: false,
      reason: 'invalid-customization-control-reference',
      controlIds: [],
    };
  }
  return { ok: true, controlIds: externalControlIds.sort() };
}
