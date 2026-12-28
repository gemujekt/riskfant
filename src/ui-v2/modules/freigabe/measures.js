// Measures between assessment and register: which measures of a threat are already taken over, which can
// follow as a further measure, and how one gets into the register with due date and owner.
import { lang } from '../../lib/lang.js';
import { t } from '../../lib/rkf.js';
import { getMitigationInfo } from '../../../data/threats/mitigation-info.js';
import { profileControl } from '../../../data/threats/profile-control.js';
import { isRegisterMeasureOf } from '../../../export/planned-measure-state.js';
import * as M from '../risiko/model.js';
import { measureChoice } from './rules.js';

// ── Measures selected in the assessment ─────────────────────────────────────
// A planned recommendation matches its catalogue mitigation by control ID or current label
// (identity resolver).
export function plannedHas(th, planned, mit) {
  // An own threat has no stable measure identity: its list can be reordered and edited, and a project
  // file stores the measure as text. The text decides.
  if (th.custom) return planned.some((p) => p.text.trim() === mit.label.trim());
  return planned.some(
    (p) =>
      M.plannedControlId(th, p) === mit.id ||
      (!p.controlId && (p.text === mit.label || (mit.info && mit.titles.includes(p.text)))),
  );
}
/** Planned item of a recommended measure; an own threat stores no position-derived identity. */
export const recommendedItem = (th, mit) => ({
  source: 'recommended',
  text: mit.label,
  locale: lang(),
  ...(th.custom ? {} : { controlId: mit.id, threatId: th.id }),
});
/** Planned item of a measure of the portfolio profile: an own measure that knows its origin. */
export const profileItem = (th, mit) => ({
  source: 'custom',
  text: mit.label,
  locale: lang(),
  controlId: mit.id,
});
/** Register entry of a planned item (same catalogue mitigation or same title), the rule of the reports. */
export const registerMatch = (th, item, x) => isRegisterMeasureOf(item, M.sharedThreat(th), x);
/** Creates the register entry of a planned item, status "open", linked to the threat. */
export function createFromItem(ms, th, item) {
  const controlId = M.plannedControlId(th, item);
  const info = controlId
    ? profileControl(controlId, lang()) ||
      getMitigationInfo(controlId, { language: lang(), label: M.plannedDisplay(th, item) })
    : null;
  return M.createMeasure(ms, {
    title: M.plannedDisplay(th, item),
    description: info ? [info.what, ...(info.implementation || [])].filter(Boolean).join('\n') : '',
    origin: {
      type: item.source === 'recommended' || controlId ? 'threat' : 'manual',
      catalogMitigationId: controlId || undefined,
    },
    links: [{ type: 'threat', threatId: th.number }],
  });
}

// ── Further measure ─────────────────────────────────────────────────────────
// Not implemented yet: such a measure can still lower the risk.
const AHEAD = ['open', 'planned', 'in_progress', 'deferred'];
const linkedTo = (m, number) =>
  (m.links || []).some((l) => l.type === 'threat' && Number(l.threatId) === Number(number));

/**
 * Measures that can follow for a threat, by origin: [{ label, options: [{ value, label, item?,
 * measure? }] }]. Left out is what the assessment or the register already has for this threat.
 */
export function furtherMeasures(th) {
  const planned = M.TH.readPlannedItems(M.entryOf(th.key));
  const register = M.measures();
  const linked = register.filter((m) => linkedTo(m, th.number) && m.status !== 'rejected');
  const free = (mits, prefix, toItem) =>
    mits
      .map((mit) => ({ value: `${prefix}:${mit.id}`, label: mit.label, mit, item: toItem(th, mit) }))
      .filter(
        ({ mit, item }) =>
          !plannedHas(th, planned, mit) && !linked.some((m) => registerMatch(th, item, m)),
      );
  const ahead = register
    .filter((m) => AHEAD.includes(m.status))
    .map((m) => ({ value: `reg:${m.id}`, label: `${m.id} ${M.titleOf(m)}`, measure: m }));
  return [
    [th.custom ? 'own' : 'catalogue', free(th.mitigations, 'cat', recommendedItem)],
    ['profile', free(M.profileMeasures(th), 'own', profileItem)],
    ['linked', ahead.filter((o) => linkedTo(o.measure, th.number))],
    ['register', ahead.filter((o) => !linkedTo(o.measure, th.number))],
  ]
    .filter(([, options]) => options.length)
    .map(([id, options]) => ({ label: t(`v2.freigabe.measures.${id}`), options }));
}
export const findMeasure = (th, value) =>
  furtherMeasures(th)
    .flatMap((g) => g.options)
    .find((o) => o.value === value) || null;

/**
 * Puts the chosen measure into the register with owner and due date and links it to every threat of
 * the decision. A measure of the catalogue or the profile is also selected in the assessment, as if
 * it had been chosen there; no rating changes. Returns { id, undo }.
 */
export function takeOver(th, value, { owner, dueDate, numbers }) {
  const option = findMeasure(th, value);
  if (!option) return null;
  const undoItem = option.item
    ? M.setEntry(th.key, (entry) =>
        M.TH.withPlannedItems(entry, [...M.TH.readPlannedItems(entry), option.item]),
      )
    : null;
  let id = measureChoice(value).id;
  const undoRegister = M.writeMeasures((ms) => {
    if (option.item) id = createFromItem(ms, th, option.item).id;
    const at = ms.items.findIndex((m) => m.id === id);
    const m = M.MM.normalizeMeasure(ms.items[at]) || ms.items[at];
    ms.items[at] = m;
    const missing = numbers.filter((n) => !linkedTo(m, n));
    m.links = [...(m.links || []), ...missing.map((n) => ({ type: 'threat', threatId: n }))];
    const responsible =
      m.owner?.name === owner
        ? m.owner
        : { name: owner, role: M.governanceOwner()?.name === owner ? 'riskOwner' : 'custom' };
    // "planned" needs owner and due date (shared transition rules); a running measure keeps its status.
    if (['open', 'deferred'].includes(m.status))
      M.transition(ms, id, 'planned', { owner: responsible, dueDate });
    else if (missing.length || m.owner !== responsible || m.dueDate !== dueDate) {
      const now = new Date().toISOString();
      Object.assign(m, { owner: responsible, dueDate, updatedAt: now });
      m.history = [...(m.history || []), { at: now, type: 'updated', actor: 'Sie' }];
    }
  });
  return {
    id,
    undo: () => {
      const complete = undoRegister();
      return (undoItem ? undoItem() : true) && complete;
    },
  };
}
