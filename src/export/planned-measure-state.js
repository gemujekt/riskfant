/**
 * @file export/planned-measure-state.js
 * Status and due date of the planned measures of a threat, one derivation for PDF, Word, Excel, CSV
 * and the threat detail of the interface.
 *
 * The register leads: a planned measure taken over as a register measure shows that measure's status
 * and due date. Without a register entry the values of the planned measure itself apply, e.g. of an
 * adopted AI proposal. Which register measure that is decides the rule of the plausibility check
 * (isTakenOverAs), asked here with what only the threat knows: the control id behind a stored text and
 * the titles in German and English, so the language of the report or of the stored text makes no
 * difference.
 * @module export/planned-measure-state
 */

import { tFor } from '../core/i18n.js';
import { resolveShippedPlannedControlId } from '../data/threats/planned-mitigation-display.js';
import { profileControlIdOf } from '../data/threats/profile-control.js';
import {
  MEASURE_TERMINAL_STATUSES,
  PLANNED_ITEM_STATUS_TO_MEASURE_STATUS,
} from '../measures/measure-model.js';
import { isTakenOverAs } from '../measures/netto-plausibility.js';
import { resolvePlannedMeasureText } from './catalog-measure-text.js';

const LANGS = Object.freeze(['de', 'en']);
const normalized = (texts) => [
  ...new Set(texts.map((text) => String(text ?? '').trim().toLowerCase()).filter(Boolean)),
];

function plannedIdentity(item, threat) {
  const controlId =
    item?.source === 'recommended'
      ? resolveShippedPlannedControlId(threat, item) || item.controlId
      : profileControlIdOf(item);
  return {
    // The position-derived ids of an own threat change with its list: there the title decides.
    controlId: threat?.custom ? '' : controlId || '',
    titles: normalized([
      item?.text,
      ...LANGS.map((lang) => resolvePlannedMeasureText(item, threat, lang)),
    ]),
  };
}

const matches = ({ controlId, titles }, measure) =>
  isTakenOverAs({ controlId, text: '' }, measure) ||
  titles.some((text) => isTakenOverAs({ text }, measure));

/** Whether a register measure is the one a planned measure of the threat was taken over into. */
export const isRegisterMeasureOf = (item, threat, measure) =>
  matches(plannedIdentity(item, threat), measure);

/** Whether a catalogue recommendation is already among the planned measures of the threat. */
export const isPlannedRecommendation = (recommendation, threat, plannedItems) => {
  const a = plannedIdentity(recommendation, threat);
  return plannedItems.some((item) => {
    const b = plannedIdentity(item, threat);
    return (a.controlId && a.controlId === b.controlId) || a.titles.some((t) => b.titles.includes(t));
  });
};

/**
 * @param {object} item planned measure (or recommendation) of the threat
 * @param {object} threat catalogue threat or own threat (`custom`)
 * @param {object[]} linkedMeasures register measures linked to the threat
 * @returns {{ measure: object|null, status: string, dueDate: string }} status of the measure model,
 *   '' without one
 */
export function plannedMeasureState(item, threat, linkedMeasures) {
  const identity = plannedIdentity(item, threat);
  const found = linkedMeasures.filter((measure) => matches(identity, measure));
  // A rejected measure that was created anew counts with its open successor.
  const measure =
    found.find((candidate) => !MEASURE_TERMINAL_STATUSES.includes(candidate.status)) ||
    found[0] ||
    null;
  return {
    measure,
    status: measure ? measure.status : PLANNED_ITEM_STATUS_TO_MEASURE_STATUS[item?.status] || '',
    dueDate: (measure || item)?.dueDate || '',
  };
}

/** Status in the words of the register; '' without one, a report does not name what was not recorded. */
export const plannedMeasureStatusText = ({ status }, lang) =>
  status ? tFor(`measures.status.${status}`, lang) : '';
