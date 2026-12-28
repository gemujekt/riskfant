// Threat chains: texts of the cards, the same in the view and in the exported picture.
import { t } from '../../lib/rkf.js';
import * as M from '../risiko/model.js';
import { countMeasures } from '../risiko/measure-counts.js';
import { relationReason } from './data.js';

export const text = (key, params) => t(`v2.wirkungsketten.${key}`, params);

export const nameOf = (threat) => `${M.threatNo(threat)} ${threat.name}`;

/** Pill of the residual risk, or of the decision or rating that is still missing. */
export function residualPill(threat, { bare = false } = {}) {
  const p = M.pillFor(threat.source, 'residual');
  if (bare || threat.relevant !== true) return p;
  // The title of a missing rating names the risk already.
  const rated = threat.residual.status === 'assessed';
  return { ...p, text: rated ? text('residual', { value: p.text }) : p.title };
}

/** Strength of a relation: 1 weak to 3 strong, 0 not stated. */
export const strengthText = (strength) => text(`strength.${strength}`);

/** Card of a neighbour: threat, strength and reason of the relation. */
export function cardTexts(state, row) {
  return {
    threat: state.threats.get(row.key),
    strength: row.strength,
    strengthText: strengthText(row.strength),
    reason: relationReason(state, row.relation) || text('noReason'),
  };
}

/** Text of an empty column: the catalogue names no link, or only links to threats that are hidden. */
export function emptyColumn(threat, side, hidden) {
  if (threat.custom) return text('custom');
  return text(`none${side === 'before' ? 'Before' : 'After'}${hidden[side] ? '' : 'All'}`);
}

/** Where the strength comes from and what it decides. */
export const strengthNote = (state) =>
  [text('strengthNote'), state.unstated ? text('strengthUnstated') : ''].filter(Boolean).join(' ');

/** What the order of the starting points rests on; unrated threats are named only where they occur. */
export const orderText = (points) =>
  [
    text('leverageOrder'),
    points.some((x) => x.threat.tier < 0) ? text('leverageUnrated') : '',
  ]
    .filter(Boolean)
    .join(' ');

/** Measures of the register for a threat in one line. */
export function measuresText(threat) {
  const c = countMeasures(M.linkedForThreat(threat.number));
  const done = c.implemented + c.verified;
  return (
    [c.open ? text('m.open', { n: c.open }) : '', done ? text('m.done', { n: done }) : '']
      .filter(Boolean)
      .join(', ') || text('m.none')
  );
}
