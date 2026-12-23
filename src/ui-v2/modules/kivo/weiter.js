// Whether the question card may continue ("Weiter"): a selection is pending, and for HR5 either "yes"
// or the complete Art. 6(3) exception (ground + no significant risk + no profiling + documented
// assessment). No imports.
export const HR5_GROUNDS = [
  'narrowProceduralTask',
  'humanOutputImprovement',
  'patternDetection',
  'preparatoryTask',
];
export function hr5Parts(sel) {
  const v = Array.isArray(sel) ? sel : [];
  return {
    yes: v.includes('yes'),
    ground: v.some((x) => HR5_GROUNDS.includes(x)),
    noSig: v.includes('noSignificantRisk'),
    noProf: v.includes('noProfiling'),
    doc: v.includes('documentedAssessment'),
  };
}
export function canContinue(q, sel) {
  if (!q) return false;
  if (q.id === 'HR5') {
    const p = hr5Parts(sel);
    return p.yes || (p.ground && p.noSig && p.noProf && p.doc);
  }
  if (q.type === 'multi') return Array.isArray(sel) && sel.length > 0;
  return sel != null && sel !== '';
}
