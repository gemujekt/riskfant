// What a copy of an assessment takes over: a release belongs to one assessment.
import { isRecord } from './state.js';

const sameRelease = (a, b) =>
  a?.decidedAt === b?.decidedAt && a?.fingerprint === b?.fingerprint && a?.decidedBy === b?.decidedBy;

/**
 * The document of a new entry of the portfolio. When another assessment (`others`: their documents)
 * holds the same release, the document is a copy: it keeps the release as an earlier one and needs its
 * own.
 */
export function withoutCopiedRelease(doc, others) {
  const release = doc?.oversight?.release;
  if (!release || !others.some((other) => sameRelease(other?.oversight?.release, release))) return doc;
  const history = doc.oversight.releaseHistory;
  return {
    ...doc,
    oversight: {
      ...doc.oversight,
      release: null,
      releaseHistory: [...(Array.isArray(history) ? history : []), release],
    },
  };
}

const evidenceOnly = (review) => ({
  ...review,
  items: (review.items || []).filter((item) => item?.type === 'evidence'),
});
/**
 * The part of the block that belongs to the modules a package holds; undefined when nothing is left.
 * With the measures go their evidence and the reported changes that outdated it.
 */
export function scopedOversight(block, { threats, measures }) {
  if (!isRecord(block) || (threats && measures)) return block;
  const { evidence, ...rest } = block;
  if (!measures) return threats ? rest : undefined;
  const reviewHistory = [...(block.reviewHistory || []), block.review]
    .filter(Boolean)
    .map(evidenceOnly)
    .filter((review) => review.items.length);
  if (!evidence && !reviewHistory.length) return undefined;
  return { v: block.v, evidence: evidence || {}, reviewHistory };
}

/** Ids of measures the block refers to. They stay taken when the measure itself is not there. */
export const referredMeasures = (block) => [
  ...Object.keys(block?.evidence || {}),
  ...[...Object.values(block?.decisions || {}), ...(block?.decisionHistory || [])]
    .map((d) => d?.measureId)
    .filter(Boolean),
];
