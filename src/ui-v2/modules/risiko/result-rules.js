// Pure rules of the result and comparison views (no store, no DOM), unit-tested in Node.

/**
 * Tone of the result sentence above the key figures.
 *  - 'decide'       at least one assessed residual risk is high or critical
 *  - 'preliminary'  none so far, but threats are still undecided or relevant threats still lack an
 *                   assessed inherent or residual risk: no all-clear yet
 *  - 'clear'        every threat has a decision and every relevant threat is fully assessed
 */
export function resultState({ decide = 0, undecided = 0, unassessed = 0 } = {}) {
  if (decide > 0) return 'decide';
  return undecided > 0 || unassessed > 0 ? 'preliminary' : 'clear';
}

/**
 * A residual risk above the inherent risk is unusual (measures normally lower a risk). It stays a
 * valid rating; the views only ask for a look at it while no justification is documented.
 */
export function residualAboveInherent(e, justification = '') {
  if (!e || e.inherent?.status !== 'assessed' || e.residual?.status !== 'assessed') return false;
  const i = e.inherent.score;
  const r = e.residual.score;
  if (!Number.isFinite(i) || !Number.isFinite(r) || r <= i) return false;
  return !String(justification || '').trim();
}

/**
 * What a "status" row of the comparison changed. Relevance wins; between two relevant sides the
 * change is one of the residual panel, else of the inherent panel, else of the values of an open
 * rating. Never reads a panel status as a relevance ("Nicht bewertet → Relevant").
 *  - kind  'relevance' | 'residual' | 'inherent' | 'values'
 *  - from, to  relevance (true | false | null | undefined) or panel status
 */
export function statusChange(row) {
  const b = row?.baseline || {};
  const c = row?.current || {};
  if (b.relevant !== c.relevant || b.relevant !== true)
    return { kind: 'relevance', from: b.relevant, to: c.relevant };
  const st = (s) => s || 'unassessed';
  if (st(b.residualStatus) !== st(c.residualStatus))
    return { kind: 'residual', from: st(b.residualStatus), to: st(c.residualStatus) };
  if (st(b.inherentStatus) !== st(c.inherentStatus))
    return { kind: 'inherent', from: st(b.inherentStatus), to: st(c.inherentStatus) };
  return { kind: 'values', from: null, to: null };
}

/**
 * Rows the comparison table shows for a filter. 'changed' is every row that is not unchanged; it
 * is the entry view whenever the comparison has changes, so that they are not lost between the
 * unchanged rows. An explicit choice of the user always wins.
 */
export function comparisonFilter(rows, chosen) {
  const list = Array.isArray(rows) ? rows : [];
  const hasChanges = list.some((r) => r.deltaType !== 'same');
  const active = chosen && chosen !== 'auto' ? chosen : hasChanges ? 'changed' : 'all';
  const visible = list.filter((r) =>
    active === 'all'
      ? true
      : active === 'changed'
        ? r.deltaType !== 'same'
        : r.deltaType === active,
  );
  return { active, visible, hasChanges };
}

/** Signed change with a real minus sign ("+2", "−4", "±0"). */
export function signedDelta(n) {
  if (!Number.isFinite(n)) return '';
  return `${n > 0 ? '+' : n < 0 ? '−' : '±'}${Math.abs(n)}`;
}
