#!/usr/bin/env node
// The review of the draft high-risk guidelines can fall due (reviewBy, 14-day cadence) while the
// interface only shows the day of the last check. No obligation of an assessment rests on that
// draft, so the staleness banner (which counts affected obligations only) does not appear.
// Contract checked here:
//  - aiActSourceReviewDueDate: the earlier of reviewBy and verifiedAt + maxAgeDays (primary sources
//    without an own window: AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS);
//  - summarizeAiActSourceReview: one item per overdue source with its due day, earliest day first;
//  - the registry is within its review periods on the release day and its own overdue days are
//    reported for a later date (so the interface will name them when they come).
// Usage: node tests/test-ai-act-source-review-due.mjs [--as-of=YYYY-MM-DD]
import assert from 'node:assert/strict';

const {
  aiActSourceReviewDueDate,
  summarizeAiActSourceReview,
  evaluateAiActSourceReleaseGate,
  AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS,
} = await import('../src/data/eu-ai-act/legal-status.js');

const asOfArg = process.argv.find((a) => a.startsWith('--as-of='));
const RELEASE_DAY = asOfArg ? asOfArg.slice('--as-of='.length) : '2026-12-12';

let failures = 0;
const check = (label, fn) => {
  try {
    fn();
    console.log(`  ok ${label}`);
  } catch (e) {
    failures++;
    console.log(`  x  ${label}\n     ${e.message.split('\n').join('\n     ')}`);
  }
};

check('due day: reviewBy before the end of the window wins', () => {
  assert.equal(
    aiActSourceReviewDueDate({ verifiedAt: '2026-10-24', maxAgeDays: 14, reviewBy: '2026-11-05' }),
    '2026-11-05',
  );
});
check('due day: end of the window before reviewBy wins', () => {
  assert.equal(
    aiActSourceReviewDueDate({ verifiedAt: '2026-10-24', maxAgeDays: 14, reviewBy: '2026-12-01' }),
    '2026-11-07',
  );
});
check('due day: primary source without own window uses the primary window', () => {
  const due = aiActSourceReviewDueDate({
    verifiedAt: '2026-10-24',
    sourceStatus: 'official-primary-source',
  });
  const expected = new Date(Date.UTC(2026, 9, 24) + AI_ACT_PRIMARY_SOURCE_MAX_AGE_DAYS * 86400000)
    .toISOString()
    .slice(0, 10);
  assert.equal(due, expected);
});
check('due day: no window and no milestone gives none', () => {
  assert.equal(aiActSourceReviewDueDate({ verifiedAt: '2026-10-07' }), null);
});

check(
  'summary of the state found by the review (as of 12.12.2026, before the source round)',
  () => {
    const sources = {
      'ec-ai-act-high-risk-draft-guidelines-2026': {
        title: 'Draft Commission guidelines on classification of high-risk AI systems',
        verifiedAt: '2026-10-24',
        reviewBy: '2026-11-07',
        maxAgeDays: 14,
      },
      'eu-ai-act-2024-1689': {
        title: 'Regulation (EU) 2024/1689',
        verifiedAt: '2026-12-12',
        maxAgeDays: 60,
      },
    };
    const gate = evaluateAiActSourceReleaseGate({
      asOfDate: '2026-12-12',
      sourceRefs: Object.keys(sources),
      sources,
    });
    const summary = summarizeAiActSourceReview(gate, { sources });
    assert.equal(summary.reviewRequired, true);
    assert.equal(summary.since, '2026-11-07');
    assert.deepEqual(
      summary.items.map((i) => i.id),
      ['ec-ai-act-high-risk-draft-guidelines-2026'],
    );
  },
);

check('no findings: nothing due', () => {
  assert.deepEqual(summarizeAiActSourceReview({ findings: [] }), {
    reviewRequired: false,
    since: null,
    items: [],
  });
  assert.equal(summarizeAiActSourceReview(undefined).reviewRequired, false);
});

check(`registry within its review periods on the release day ${RELEASE_DAY}`, () => {
  const gate = evaluateAiActSourceReleaseGate({ asOfDate: RELEASE_DAY });
  const summary = summarizeAiActSourceReview(gate);
  assert.equal(
    summary.reviewRequired,
    false,
    summary.items.map((i) => `${i.id} fällig seit ${i.dueSince} (${i.reasons})`).join('\n'),
  );
});

check('registry: the next due day is reported once it has passed', () => {
  const later = evaluateAiActSourceReleaseGate({ asOfDate: '2028-01-01' });
  const summary = summarizeAiActSourceReview(later);
  assert.equal(summary.reviewRequired, true);
  assert.ok(summary.since && summary.since > RELEASE_DAY, `since ${summary.since}`);
  for (const item of summary.items) assert.ok(item.title, `title for ${item.id}`);
});

if (failures) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log('\nAI Act source review due: all checks passed');
