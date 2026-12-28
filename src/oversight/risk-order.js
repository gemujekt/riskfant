// One order of threats by risk for every list: the highest residual risk first, at an equal residual
// risk the higher inherent risk, then the number. A threat without a rating comes after the rated ones.
const scoreOf = (panel) =>
  panel?.status === 'assessed' && Number.isFinite(panel.score) ? panel.score : -1;

/** Compares two threats: { number, residual: { status, score }, inherent: { status, score } }. */
export const byRisk = (a, b) =>
  scoreOf(b.residual) - scoreOf(a.residual) ||
  scoreOf(b.inherent) - scoreOf(a.inherent) ||
  a.number - b.number;
