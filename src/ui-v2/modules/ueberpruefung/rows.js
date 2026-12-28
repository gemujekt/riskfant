// Rows of a review: one point with its name, reason, earlier justification and current state. Shared by
// preview, running review and history.
import { h } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { facts, oversight } from '../../lib/oversight.js';
import { evidenceStatus } from '../../../oversight/evidence.js';
import { pill, riskPill } from '../risiko/ui.js';
import { factOf, measureOf, reasonName, recordedName } from './context.js';

/** Order of the groups on screen and the types of points they hold. */
export const SECTIONS = Object.freeze(['relevance', 'assessment', 'evidence', 'legal']);

const EVIDENCE_TONE = {
  effective: 'ok',
  partial: 'warn',
  ineffective: 'bad',
  renew: 'warn',
  expired: 'warn',
  open: 'neutral',
  pending: 'neutral',
  inactive: 'neutral',
};
// Where a legal point is settled: classification and obligations, or the section of the GDPR check.
const LEGAL_ROUTE = {
  'euAiAct.role': 'kivo/einstufung',
  'euAiAct.classification': 'kivo/einstufung',
  'euAiAct.transparency': 'kivo/pflichten',
  'euAiAct.incident': 'kivo/pflichten',
  'gdpr.processors': 'dsgvo/bewertung?sec=avv',
  'gdpr.data': 'dsgvo/bewertung?sec=daten',
  'gdpr.dpia': 'dsgvo/bewertung?sec=dsfa',
  'gdpr.information': 'dsgvo/bewertung?sec=rechte',
  'gdpr.purpose': 'dsgvo/bewertung?sec=rechtsgrund',
  'gdpr.breach': 'dsgvo/bewertung?sec=meldung',
};

/** Name of a point; a threat or measure that is gone keeps the name it had. */
export function itemName(item) {
  if (item.type === 'legal')
    return LEGAL_ROUTE[item.ref] ? t(`v2.ueberpruefung.legal.${item.ref}`) : item.ref;
  return recordedName(item);
}
/** Route of the place where a point is settled; '' when there is none (any more). */
export function itemRoute(item) {
  if (item.type === 'legal') return LEGAL_ROUTE[item.ref] || '';
  if (item.type === 'evidence')
    return measureOf(item.ref) ? `massnahmen?m=${encodeURIComponent(item.ref)}` : '';
  return factOf(item.ref) ? `risiko/bedrohungen?t=${encodeURIComponent(item.ref)}` : '';
}

/** Current state of a point as a pill, with the residual risk at the start when it differs. */
export function itemState(item) {
  if (item.type === 'legal') return null;
  const gone = () => pill('none', t('v2.ueberpruefung.state.gone'));
  if (item.type === 'evidence') {
    const m = measureOf(item.ref);
    if (!m) return gone();
    const state = evidenceStatus(oversight(), m, facts());
    return pill(EVIDENCE_TONE[state], t(`v2.ueberpruefung.evidence.${state}`));
  }
  const th = factOf(item.ref);
  if (!th) return gone();
  const { score } = item.params;
  const moved = Number.isFinite(score) && (th.relevant !== true || th.residual.score !== score);
  return [
    riskPill(th.source, 'residual'),
    moved
      ? h('span', { class: 'faint' }, t('v2.ueberpruefung.state.before', { value: score }))
      : null,
  ];
}

/** Why a threat was decided as not relevant, word for word. */
function justification(item) {
  const th = item.type === 'relevance' ? factOf(item.ref) : null;
  if (th?.relevant !== false) return null;
  return h(
    'div',
    { class: 'subtle ue-earlier' },
    h('b', {}, t('v2.ueberpruefung.earlier')),
    h('p', {}, th.nonRelevance.trim() || t('v2.ueberpruefung.earlierNone')),
  );
}

/**
 * One row. `head`: the name, plain or as the label of a control; `more`: what follows the reason;
 * `side`: controls next to the state.
 */
export function row(review, item, { head, more, side, attrs = {} } = {}) {
  const reason = reasonName(review, item);
  return h(
    'li',
    { class: 'ue-item', ...attrs },
    h(
      'div',
      { class: 'stack-s ue-main' },
      head || h('b', {}, itemName(item)),
      reason ? h('p', { class: 'muted' }, reason) : null,
      justification(item),
      more || null,
    ),
    h('div', { class: 'ue-side' }, itemState(item), side || null),
  );
}

/** A group with its heading, explanation and rows. */
export function group(type, kind, rows) {
  if (!rows.length) return null;
  const text =
    type === 'relevance' && kind === 'catalogue' ? 'relevance.catalogue' : `${type}.text`;
  return h(
    'section',
    { class: 'stack-s', 'aria-labelledby': `ue-g-${type}` },
    h('h3', { id: `ue-g-${type}` }, t(`v2.ueberpruefung.section.${type}`)),
    h('p', { class: 'muted' }, t(`v2.ueberpruefung.section.${text}`)),
    h('ul', { class: 'ue-items' }, rows),
  );
}
