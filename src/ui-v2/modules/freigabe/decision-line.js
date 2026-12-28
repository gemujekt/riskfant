// State of the decision on a high or critical residual risk, shown next to its rating in the detail of
// the threat, with the way to the decision.
import { h } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { go } from '../../shell/services.js';
import { facts, oversight } from '../../lib/oversight.js';
import { decisionStatus, isDecided, needsDecision } from '../../../oversight/decisions.js';
import { button, decisionPill } from './parts.js';

/** Null while the threat needs no decision. */
export function decisionLine(th) {
  const now = facts();
  const threat = now.threats.find((x) => x.key === th.key);
  if (!needsDecision(threat)) return null;
  const block = oversight();
  const decided = isDecided(decisionStatus(block, threat, now));
  return h(
    'div',
    { class: 'subtle row fg-line', 'data-decision-line': '' },
    h('b', {}, t('v2.freigabe.threat.label')),
    decisionPill(block, threat, now),
    h('span', { class: 'grow' }),
    button(
      t(decided ? 'v2.freigabe.threat.open' : 'v2.freigabe.threat.decide'),
      () => go(`freigabe?t=${threat.number}`),
      { cls: 's', fk: `decide-${threat.key}` },
    ),
  );
}
