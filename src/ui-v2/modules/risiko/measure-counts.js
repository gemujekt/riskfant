// One counting rule for measures in the whole interface: header counter, rail, overview
// card, next step, register and portfolio all read their figures and colours from here, so the same
// state never shows two numbers, two wordings or two colours.
//
// Binding definitions (same as the register and the shared model measures/measure-model.js):
//  - open           = not terminal and not implemented ("offen")
//  - openOverdue    = open and past its due date (shared rule isOverdue)
//  - implemented    = implemented, effectiveness still to be verified ("Wirksamkeit offen")
//  - reviewOverdue  = implemented and past its due date: the effectiveness review is overdue, the
//                     measure itself is implemented and is never called "überfällige Maßnahme"
// Pure module: no store, no DOM, so it is unit-tested in Node (tests/test-ui-v2-measure-counts.mjs).
import {
  isOverdue,
  MEASURE_STATUSES,
  MEASURE_TERMINAL_STATUSES,
} from '../../../measures/measure-model.js';

export const isTerminalMeasure = (m) => MEASURE_TERMINAL_STATUSES.includes(m?.status);
export const isImplementedMeasure = (m) => m?.status === 'implemented';
export const isOpenMeasure = (m) => !isTerminalMeasure(m) && !isImplementedMeasure(m);

/** Figures of a list of (normalised) measures at the reference time nowMs. */
export function countMeasures(list, nowMs = Date.now()) {
  const items = Array.isArray(list) ? list.filter(Boolean) : [];
  const over = (m) => {
    try {
      return isOverdue(m, nowMs);
    } catch {
      return false;
    }
  };
  const c = {
    total: items.length,
    open: 0,
    openOverdue: 0,
    inProgress: 0,
    implemented: 0,
    reviewOverdue: 0,
    verified: 0,
    closedOther: 0,
  };
  for (const m of items) {
    if (isOpenMeasure(m)) {
      c.open += 1;
      if (m.status === 'in_progress') c.inProgress += 1;
      if (over(m)) c.openOverdue += 1;
    } else if (isImplementedMeasure(m)) {
      c.implemented += 1;
      if (over(m)) c.reviewOverdue += 1;
    } else if (m.status === 'verified') c.verified += 1;
    else c.closedOther += 1;
  }
  // Shared rule of tile, filter and PDF: everything past its date that is not terminal.
  c.overdue = c.openOverdue + c.reviewOverdue;
  return c;
}

/**
 * Evidence figures of the register from [{ state, unrecorded }], one entry per measure (state: evidenceStates
 * in modules/nachweise/rules.js, unrecorded: confirmed without a record of the check):
 *  - checkable  measures with something to prove, whatever their evidence says
 *  - gaps       checked as partly effective or ineffective
 *  - due        evidence expired or to be renewed after a change
 *  - unproven   everything checkable without valid evidence of effectiveness
 */
export function countEvidence(list) {
  const n = (...states) => list.filter((x) => states.includes(x.state)).length;
  const c = {
    checkable: 0,
    effective: n('effective'),
    unrecorded: list.filter((x) => x.unrecorded && x.state === 'effective').length,
    open: n('open'),
    gaps: n('partial', 'ineffective'),
    due: n('expired', 'renew'),
    unproven: 0,
  };
  c.unproven = c.open + c.gaps + c.due;
  c.checkable = c.effective + c.unproven;
  return c;
}

/** Colour of a state, identical everywhere: an overdue measure is "bad", an overdue review "warn". */
export const OVERDUE_TONE = Object.freeze({ open: 'bad', review: 'warn' });

/** Tone of a figure that contains both states: the more severe one decides. */
export const overdueTone = (c) =>
  c.openOverdue ? OVERDUE_TONE.open : c.reviewOverdue ? OVERDUE_TONE.review : '';

/** Key of the "effectiveness reviews overdue" wording with the right number form. */
export const reviewsOverdueKey = (n) =>
  n === 1 ? 'v2.risiko.measures.reviewsOverdueOne' : 'v2.risiko.measures.reviewsOverdue';

/**
 * The one headline of the measure state: header counter, its tooltip and the rail entry of the
 * register all show this figure, wording and tone, so the header can never show "0" next to
 * "29 Wirksamkeitsprüfungen überfällig".
 *  - kind  'none' | 'open' | 'review' | 'implemented' | 'done'
 *  - n     the figure of the header counter (null: no counter, nothing is waiting)
 *  - tone  '' | 'warn' | 'bad', the more severe overdue state decides (overdueTone)
 *  - key, vars  i18n key and parameters of the wording
 */
export function measureHeadline(c) {
  const tone = overdueTone(c);
  if (!c.total) return { kind: 'none', n: null, tone, key: 'v2.risiko.nav.noMeasures', vars: {} };
  if (c.open) {
    if (c.openOverdue)
      return {
        kind: 'open',
        n: c.open,
        tone,
        key: 'v2.risiko.nav.measuresOpenOverdue',
        vars: { open: c.open, over: c.openOverdue },
      };
    if (c.reviewOverdue)
      return {
        kind: 'open',
        n: c.open,
        tone,
        key:
          c.reviewOverdue === 1
            ? 'v2.risiko.nav.measuresOpenReviewOverdueOne'
            : 'v2.risiko.nav.measuresOpenReviewOverdueOther',
        vars: { open: c.open, n: c.reviewOverdue },
      };
    return {
      kind: 'open',
      n: c.open,
      tone,
      key: 'v2.risiko.nav.measuresOpen',
      vars: { open: c.open },
    };
  }
  if (c.implemented) {
    if (c.reviewOverdue)
      return {
        kind: 'review',
        n: c.reviewOverdue,
        tone,
        key: reviewsOverdueKey(c.reviewOverdue),
        vars: { n: c.reviewOverdue },
      };
    return {
      kind: 'implemented',
      n: c.implemented,
      tone,
      key: 'v2.risiko.nav.measuresImplemented',
      vars: { n: c.implemented },
    };
  }
  return { kind: 'done', n: null, tone, key: 'v2.risiko.nav.measuresDone', vars: {} };
}

/**
 * What the column "Status im Register" of the result table may claim for one threat. A register
 * status is only ever shown for register entries linked to the threat, with exactly the status the
 * register shows; measures that are merely selected in the assessment are named as such and never
 * read as a register status.
 *  - kind      'register' | 'selected' | 'none'
 *  - statuses  [{ status, n }] in register order (kind 'register' only)
 */
export function registerColumnState(linked, selectedCount = 0) {
  const items = (Array.isArray(linked) ? linked : []).filter((m) => m && m.status);
  if (!items.length) return { kind: selectedCount > 0 ? 'selected' : 'none', statuses: [] };
  const byStatus = new Map();
  for (const m of items) byStatus.set(m.status, (byStatus.get(m.status) || 0) + 1);
  const rank = (s) => {
    const i = MEASURE_STATUSES.indexOf(s);
    return i < 0 ? MEASURE_STATUSES.length : i;
  };
  return {
    kind: 'register',
    statuses: [...byStatus.entries()]
      .sort((a, b) => rank(a[0]) - rank(b[0]))
      .map(([status, n]) => ({ status, n })),
  };
}
