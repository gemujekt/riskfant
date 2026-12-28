// Decisions and release of the open assessment for the reports (export/release-summary.js).
import { registerReleaseSummary } from '../../export/release-summary.js';
import { decisionProgress } from '../../oversight/decisions.js';
import { unsupportedReductions } from '../../oversight/evidence.js';
import { releaseState } from '../../oversight/next-step.js';
import { releaseDueOn, releaseStatus } from '../../oversight/release.js';
import { facts, oversight } from './oversight.js';

registerReleaseSummary(() => {
  const [block, state] = [oversight(), facts()];
  const { total, open } = decisionProgress(block, state);
  const r = block.release;
  const status = releaseState(block, state) === 'barred' ? 'barred' : releaseStatus(block, state);
  return {
    decisions: { total, open: open.length },
    failedReductions: unsupportedReductions(block, state).map((th) => th.key),
    release: r && {
      status,
      type: r.type,
      decidedBy: r.decidedBy,
      role: r.role,
      decidedAt: r.decidedAt,
      nextReview: ['released', 'conditional'].includes(status) ? releaseDueOn(block, state) : '',
    },
  };
});
