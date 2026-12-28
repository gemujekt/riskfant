/**
 * @file export/planned-measure-state.js
 * Status and due date of the planned measures of a threat, one derivation for PDF, Word, Excel, CSV
 * and the threat detail of the interface.
 *
 * The register leads: a planned measure taken over as a register measure shows that measure's status
 * and due date. Without a register entry the values of the planned measure itself apply, e.g. of an
 * adopted AI proposal. Both sides are compared by control id and by title in German and English, so the
 * language of the report or of the stored text makes no difference.
 * @module export/planned-measure-state
 */

import { tFor } from '../core/i18n.js';
import { resolveShippedPlannedControlId } from '../data/threats/planned-mitigation-display.js';
import { profileControlIdOf } from '../data/threats/profile-control.js';
import { measureDisplayTitle } from '../measures/measure-display-title.js';
import {
  MEASURE_TERMINAL_STATUSES,
  PLANNED_ITEM_STATUS_TO_MEASURE_STATUS,
} from '../measures/measure-model.js';
import { resolvePlannedMeasureText } from './catalog-measure-text.js';

const LANGS = Object.freeze(['de', 'en']);
const normalized = (texts) =>
  texts.map((text) => String(text ?? '').trim().toLowerCase()).filter(Boolean);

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

function registerIdentity(measure) {
  return {
    controlId: measure?.origin?.catalogMitigationId || '',
    titles: normalized([
      measure?.title,
      ...LANGS.map((lang) => measureDisplayTitle(measure, lang)),
    ]),
  };
}

const isSame = (a, b) =>
  (a.controlId && a.controlId === b.controlId) || a.titles.some((t) => b.titles.includes(t));

/** Whether a register measure is the one a planned measure of the threat was taken over into. */
export const isRegisterMeasureOf = (item, threat, measure) =>
  isSame(plannedIdentity(item, threat), registerIdentity(measure));

/** Whether a catalogue recommendation is already among the planned measures of the threat. */
export const isPlannedRecommendation = (recommendation, threat, plannedItems) => {
  const identity = plannedIdentity(recommendation, threat);
  return plannedItems.some((item) => isSame(identity, plannedIdentity(item, threat)));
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
  const matches = linkedMeasures.filter((measure) => isSame(identity, registerIdentity(measure)));
  // A rejected measure that was created anew counts with its open successor.
  const measure =
    matches.find((candidate) => !MEASURE_TERMINAL_STATUSES.includes(candidate.status)) ||
    matches[0] ||
    null;
  return {
    measure,
    status: measure ? measure.status : PLANNED_ITEM_STATUS_TO_MEASURE_STATUS[item?.status] || '',
    dueDate: (measure || item)?.dueDate || '',
  };
}

/** Status wording of the register; a planned measure without any status is not in the register. */
export const plannedMeasureStatusText = ({ status }, lang) =>
  tFor(status ? `measures.status.${status}` : 'export.plannedMeasure.notInRegister', lang);
