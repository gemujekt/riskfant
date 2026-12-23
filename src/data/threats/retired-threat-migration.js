/**
 * @file data/threats/retired-threat-migration.js
 * @module data/threats/retired-threat-migration
 *
 * Stored assessments and retired threats.
 *
 * A retired threat was merged into one or more successor threats. Stored
 * assessments keep their rating on the retired ID: it is read, shown and
 * exported unchanged (no silent reinterpretation of user data). Step 2 shows a
 * notice at the successor and offers a user-guided takeover; this module holds
 * the pure, DOM-free and i18n-free part of that flow:
 *
 * - {@link retiredThreatRecords}: retired threats of a catalogue for which the
 *   threat slice holds assessment data;
 * - {@link buildRetiredThreatTakeover}: the entry the successor receives when
 *   the user takes the stored details over. Planned catalogue mitigations move
 *   to the successor mitigation named in `successorIds` of the retired
 *   mitigation when that successor belongs to the successor threat; every
 *   other planned item is kept as the user's own measure with its text.
 *
 * Nothing here writes state. The caller decides, records an undo step and
 * writes once.
 */

import { listRetiredThreatsOf, threatSuccessorIds } from '@riskfant/domain-core/threats';
import {
  hasThreatAssessmentData,
  normalizeEntry,
  readPlannedItems,
  readThreatEntry,
  threatStateKeys,
} from './state-shape.js';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function mitigationsOf(threat) {
  const recommended = Array.isArray(threat?.recommendedMitigations)
    ? threat.recommendedMitigations
    : [];
  const retired = Array.isArray(threat?.retiredMitigations) ? threat.retiredMitigations : [];
  return [...recommended, ...retired].filter((mitigation) => isRecord(mitigation));
}

function activeMitigationsOf(threat) {
  const recommended = Array.isArray(threat?.recommendedMitigations)
    ? threat.recommendedMitigations
    : [];
  return recommended.filter(
    (mitigation) => isRecord(mitigation) && text(mitigation.status) !== 'retired',
  );
}

/** Stored entry of a threat in a threat slice (stable ID or numeric `number` key). */
export function storedThreatEntry(slice, threat) {
  if (!isRecord(slice) || !isRecord(threat)) return undefined;
  return readThreatEntry(slice, text(threat.id)) || readThreatEntry(slice, threat.number);
}

/** All state keys a threat entry may be stored under (stable ID and numeric `number`). */
export function storedThreatKeys(threat) {
  if (!isRecord(threat)) return [];
  return [...new Set([...threatStateKeys(text(threat.id)), ...threatStateKeys(threat.number)])];
}

/**
 * Retired threats of `catalog` with assessment data in `slice`.
 * @returns {Array<{ threat: object, entry: object, successorIds: string[] }>}
 */
export function retiredThreatRecords(slice, catalog) {
  const records = [];
  for (const threat of listRetiredThreatsOf(catalog)) {
    const entry = storedThreatEntry(slice, threat);
    if (!entry || !hasThreatAssessmentData(entry)) continue;
    records.push({ threat, entry, successorIds: threatSuccessorIds(threat) });
  }
  return records.sort(
    (left, right) => Number(left.threat.number) - Number(right.threat.number),
  );
}

/**
 * Retired threats of `catalog` that the stored assessment rated. Readers that
 * list catalogue threats (reports, summary, integrations) append these, so a
 * stored rating on a merged threat stays readable and exportable.
 */
export function retiredThreatsWithData(slice, catalog) {
  return retiredThreatRecords(slice, catalog).map((record) => record.threat);
}

/**
 * Build the entry the successor receives on a user-guided takeover.
 *
 * @param {object} args
 * @param {object} args.retiredThreat - retired catalogue threat (runtime view or raw)
 * @param {object} args.successorThreat - active successor threat
 * @param {object} args.entry - stored entry of the retired threat
 * @param {(threat: object, item: object) => string} [args.resolveControlId] -
 *   resolves a planned recommended item of the retired threat to its control ID
 *   (identity resolver: control ID or a catalogue label of the mitigation)
 * @param {(mitigation: object) => string} [args.labelOf] - visible label of a
 *   successor mitigation in the active language
 * @returns {{ entry: object, moved: Array<{from: string, to: string}>, keptAsOwn: string[] }}
 */
export function buildRetiredThreatTakeover({
  retiredThreat,
  successorThreat,
  entry,
  resolveControlId = () => '',
  labelOf = () => '',
}) {
  const retiredMitigations = new Map(
    mitigationsOf(retiredThreat).map((mitigation) => [text(mitigation.id), mitigation]),
  );
  const successorMitigations = new Map(
    activeMitigationsOf(successorThreat).map((mitigation) => [text(mitigation.id), mitigation]),
  );
  const moved = [];
  const keptAsOwn = [];
  const seenControls = new Set();
  const seenOwnTexts = new Set();
  const items = [];

  for (const item of readPlannedItems(entry)) {
    if (item.source === 'recommended') {
      let controlId = '';
      try {
        controlId = text(resolveControlId(retiredThreat, item));
      } catch {
        controlId = '';
      }
      const retiredMitigation = retiredMitigations.get(controlId);
      const target = (
        Array.isArray(retiredMitigation?.successorIds) ? retiredMitigation.successorIds : []
      ).find((id) => successorMitigations.has(id));
      if (target) {
        if (seenControls.has(target)) continue;
        seenControls.add(target);
        let label = '';
        try {
          label = text(labelOf(successorMitigations.get(target)));
        } catch {
          label = '';
        }
        items.push({ ...item, controlId: target, text: label || item.text });
        moved.push({ from: controlId, to: target });
        continue;
      }
      const ownText = text(item.text);
      if (!ownText || seenOwnTexts.has(ownText)) continue;
      seenOwnTexts.add(ownText);
      const own = { ...item, source: 'custom' };
      delete own.controlId;
      items.push(own);
      keptAsOwn.push(ownText);
      continue;
    }
    const ownText = text(item.text);
    if (ownText && seenOwnTexts.has(ownText)) continue;
    if (ownText) seenOwnTexts.add(ownText);
    items.push(item);
  }

  const next = normalizeEntry({ ...entry, plannedItems: items });
  return { entry: next, moved, keptAsOwn };
}
