#!/usr/bin/env node
// Maintenance aid: lists the registered legal sources with the day of their last check and the day
// their next check is due. Neither the application nor the test run depends on these dates.
//
// Usage: node scripts/source-review-schedule.mjs [--as-of=YYYY-MM-DD]
import { CONTENT_SOURCES } from '../src/data/content-sources.js';
import {
  AI_ACT_LEGAL_SOURCE_REFS,
  aiActSourceReviewDueDate,
} from '../src/data/eu-ai-act/legal-status.js';
import {
  GDPR_LEGAL_SOURCE_REFS,
  evaluateGdprSourceReleaseGate,
} from '../src/data/dsgvo/legal-status.js';

const asOf =
  process.argv.find((a) => a.startsWith('--as-of='))?.slice('--as-of='.length) ||
  new Date().toISOString().slice(0, 10);

console.log(`Legal source review schedule as of ${asOf}\n\nEU AI Act`);
const rows = AI_ACT_LEGAL_SOURCE_REFS.map((id) => ({
  id,
  checked: CONTENT_SOURCES[id]?.verifiedAt || 'never',
  due: aiActSourceReviewDueDate(CONTENT_SOURCES[id]) || 'none',
})).sort((a, b) => a.due.localeCompare(b.due));
for (const row of rows) {
  const mark = row.due !== 'none' && row.due <= asOf ? 'due ' : '    ';
  console.log(`${mark} ${row.due.padEnd(10)}  checked ${row.checked}  ${row.id}`);
}

const gdprFindings = evaluateGdprSourceReleaseGate(asOf).failures;
console.log(`\nGDPR (${GDPR_LEGAL_SOURCE_REFS.length} sources)`);
console.log(
  gdprFindings.length ? gdprFindings.map((f) => `due  ${f}`).join('\n') : '     none due',
);
