/**
 * @file export/mapping-profile-vocabulary.js
 * @module export/mapping-profile-vocabulary
 *
 * App vocabularies that mapping profiles bind enum columns against, kept in
 * ONE place so the model builder and the contract gates can never drift apart.
 *
 * The app emits the legal-status vocabulary of the norm calendar for
 * `item.deadlineStatus` (`inForce`, `scheduled`, ...). The enum domains below
 * are therefore DERIVED from the app constants, never retyped by hand.
 *
 * Pure: no DOM, no I/O, no clock.
 */

import { AI_ACT_DEADLINE_STATUS } from '../data/eu-ai-act/norm-calendar.js';
import { MEASURE_STATUSES } from '../measures/measure-model.js';

/**
 * Every legal-status value the app can emit in `item.deadlineStatus`
 * (all norm-calendar AI_ACT_DEADLINE_STATUS keys, including the migration
 * state that replayed assessments can carry).
 */
export const AIACT_DEADLINE_STATUS_VALUES = Object.freeze(Object.keys(AI_ACT_DEADLINE_STATUS));

/** Work-progress vocabulary of the derived `item.progressStatus` field. */
export const MAPPING_PROGRESS_STATUS = Object.freeze({
  open: 'open',
  inProgress: 'in_progress',
  done: 'done',
});

export const MAPPING_PROGRESS_STATUS_VALUES = Object.freeze(Object.values(MAPPING_PROGRESS_STATUS));

function finiteNumber(value) {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

/**
 * Derive the work progress of one EU AI Act obligation row from the fields the
 * compliance view already computes (`isDone`, `pct`, `checkedCount`).
 *
 *   - done        the obligation is complete (`isDone`, the app's own verdict)
 *   - in_progress at least one required control is checked / pct > 0
 *   - open        nothing checked yet
 *
 * An obligation with voluntary requirements only follows the voluntary requirements that are checked.
 *
 * @param {{isDone?: boolean, pct?: number, checkedCount?: number}|null|undefined} obligation
 * @returns {'open'|'in_progress'|'done'}
 */
export function deriveObligationProgressStatus(obligation) {
  const o = obligation && typeof obligation === 'object' ? obligation : {};
  if (o.voluntaryOnly === true) {
    const checked = finiteNumber(o.optionalCompletedCount);
    if (checked === 0) return MAPPING_PROGRESS_STATUS.open;
    return checked >= finiteNumber(o.optionalTotalCount)
      ? MAPPING_PROGRESS_STATUS.done
      : MAPPING_PROGRESS_STATUS.inProgress;
  }
  if (o.isDone === true) return MAPPING_PROGRESS_STATUS.done;
  if (finiteNumber(o.pct) > 0 || finiteNumber(o.checkedCount) > 0) {
    return MAPPING_PROGRESS_STATUS.inProgress;
  }
  return MAPPING_PROGRESS_STATUS.open;
}

/**
 * Closed app vocabularies per module and source path. A template enum column
 * fed from one of these paths must accept (directly or via its mapValue keys)
 * EVERY value of the vocabulary; a test pins this.
 */
export const MAPPING_ENUM_SOURCE_VOCABULARIES = Object.freeze({
  euAiAct: Object.freeze({
    'item.deadlineStatus': AIACT_DEADLINE_STATUS_VALUES,
    'item.progressStatus': MAPPING_PROGRESS_STATUS_VALUES,
  }),
  measures: Object.freeze({
    'item.status': Object.freeze([...MEASURE_STATUSES]),
  }),
});
