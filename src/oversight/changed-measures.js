/**
 * @file oversight/changed-measures.js
 * Catalogue measures that kept their identifier but ask for something different since a catalogue
 * version. A status recorded before speaks about the former content, so it is worth another look.
 * Entries are only ever added.
 */
import { currentEvidence } from './evidence.js';

export const MEASURE_CONTENT_CHANGES = Object.freeze([
  Object.freeze({
    version: '2026.12.27.1',
    day: '2026-12-27',
    measures: Object.freeze([
      'T-018.mit.3',
      'T-038.mit.10',
      'T-042.mit.2',
      'T-054.mit.3',
      'T-054.mit.5',
    ]),
  }),
]);

const parts = (version) => String(version).split('.').map(Number);
const isOlder = (a, b) => {
  const [x, y] = [parts(a), parts(b)];
  const i = y.findIndex((n, at) => n !== x[at]);
  return i >= 0 && !(x[i] > y[i]);
};

/** Measures whose content changed after the catalogue version an assessment was last stored with. */
export const changedSince = (version) =>
  new Set(
    version
      ? MEASURE_CONTENT_CHANGES.filter((x) => isOlder(version, x.version)).flatMap((x) => x.measures)
      : [],
  );

/** Whether a register measure was reported as implemented, and last checked, before its content changed. */
export function isFormerContent(measure, block) {
  const id = measure.origin?.catalogMitigationId;
  const change = MEASURE_CONTENT_CHANGES.findLast((x) => x.measures.includes(id));
  if (!change || !['implemented', 'verified'].includes(measure.status)) return false;
  const reported = (measure.history || []).findLast((x) => x.to === 'implemented')?.at;
  const days = [
    String(reported || measure.updatedAt || measure.createdAt || '').slice(0, 10),
    currentEvidence(block, measure.id)?.checkedAt || '',
  ];
  return days.sort().at(-1) < change.day;
}
