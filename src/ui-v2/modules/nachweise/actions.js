// Evidence in the measures register: what the interface writes. Recording a check changes evidence and
// status of the measure in one step, with one undo; the reset copies the inherent rating.
import { fmtDate } from '../../lib/dom.js';
import { lang } from '../../lib/lang.js';
import { facts, nowContext, oversight, revertOversight, writeOversight } from '../../lib/oversight.js';
import { t } from '../../lib/rkf.js';
import { recordStep, revertItems } from '../../lib/undo.js';
import { currentEvidence, markForRenewal, recordEvidence } from '../../../oversight/evidence.js';
import { OVERSIGHT_KEY } from '../../../oversight/state.js';
import { getMitigationInfo } from '../../../data/threats/mitigation-info.js';
import { profileControl, profileControlIdByTitle } from '../../../data/threats/profile-control.js';
import { catalogMitigationOf } from '../../../measures/measure-display-title.js';
import * as M from '../risiko/model.js';
import { canBeChecked, needsNewCheck, statusPath } from './rules.js';

/** A calendar date in the format of the interface, the same day in every time zone. */
export const day = (date) => (date ? fmtDate(`${date}T12:00:00`) : '');

const same = (a, b) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/**
 * Evidence text for a measure: { text, profile } from the assigned portfolio profile or from the
 * catalogue. Null for an own measure and for a catalogue without a text of its own; the general
 * wording that getMitigationInfo builds for those says nothing about the measure.
 */
export function suitableEvidence(measure) {
  const id = String(measure.origin?.catalogMitigationId || '');
  const own = profileControl(id, lang()) || profileControl(profileControlIdByTitle(measure.title), lang());
  if (own) return own.evidence ? { text: own.evidence, profile: true } : null;
  const found = catalogMitigationOf(measure);
  if (!found) return null;
  const label = M.allThreats()
    .flatMap((th) => th.mitigations)
    .find((x) => x.id === found.id)?.label;
  const info = getMitigationInfo(found.id, { language: lang() });
  return info?.evidence && label && same(info.title, label)
    ? { text: info.evidence, profile: false }
    : null;
}

/**
 * Records a check and moves the measure along the transitions of the register. Returns the undo
 * function for both, or null when the measure can no longer be checked.
 */
export function saveCheck(measureId, input) {
  const measure = M.measures().find((m) => m.id === measureId);
  if (!canBeChecked(measure)) return null;
  const { now } = nowContext();
  // The values that rest on the measure today; a later new rating shows as a higher one.
  const { measures, threats } = facts();
  const { threatKeys } = measures.find((m) => m.id === measureId);
  const scores = Object.fromEntries(
    threats
      .filter((th) => threatKeys.includes(th.key) && th.residual.status === 'assessed')
      .map((th) => [th.key, th.residual.score]),
  );
  const method = t(`v2.nachweise.method.${input.method}`);
  const verification = {
    method,
    verifiedBy: input.checkedBy.trim(),
    verifiedAt: input.checkedAt,
    result: input.result,
  };
  const note = [
    t('v2.nachweise.history.entry', {
      date: day(input.checkedAt),
      by: verification.verifiedBy,
      result: t(`v2.nachweise.result.${input.result}`),
    }),
  ];
  // A confirmation from before keeps its words in the history of the measure.
  const earlier = measure.verification;
  if (earlier && measure.status === 'verified' && !currentEvidence(oversight(), measureId))
    note.push(
      t('v2.nachweise.history.earlier', {
        method: earlier.method,
        by: earlier.verifiedBy,
        date: /^\d{4}-\d{2}-\d{2}$/.test(earlier.verifiedAt) ? day(earlier.verifiedAt) : earlier.verifiedAt,
      }),
    );
  let failed = false;
  // The record and the status of the measure belong together: they go back together or stay.
  const done = recordStep(
    { 'measures.items': revertItems, [OVERSIGHT_KEY]: revertOversight },
    { whole: true },
  );
  const undoMeasure = M.writeMeasures((ms) => {
    const path = statusPath(measure.status, input.result);
    path.forEach((to, i) => {
      const step = { note: i ? '' : note.join('. ') };
      if (to === 'verified') step.verification = verification;
      failed ||= M.transition(ms, measureId, to, step).length > 0;
    });
    const m = ms.items.find((x) => x.id === measureId);
    // The register knows no partly effective confirmation; the evidence record holds this result.
    if (input.result === 'partial') delete m.verification;
    else m.verification = verification;
    if (!path.length)
      m.history = [
        ...(m.history || []),
        { at: now, type: 'updated', actor: 'Sie', note: note.join('. ') },
      ];
    m.updatedAt = now;
  });
  const recorded =
    !failed && writeOversight((block) => recordEvidence(block, measureId, input, { now, scores }));
  if (!recorded) {
    undoMeasure();
    return null;
  }
  return done();
}

/** A measure that was worked on again and is implemented anew has to be checked anew. */
export function implementedAgain(measureId) {
  if (needsNewCheck(oversight(), measureId))
    writeOversight((block) => markForRenewal(block, [measureId], nowContext()));
}

/** Sets the residual risk of threats to their inherent risk. Returns the undo function. */
export function resetResiduals(threatKeys) {
  return M.updateAssessments((all) => {
    for (const key of threatKeys) {
      const copied = M.EV.copyInherentToResidual(M.entryOf(key), M.model());
      if (copied.ok) all[key] = copied.entry;
    }
  });
}
