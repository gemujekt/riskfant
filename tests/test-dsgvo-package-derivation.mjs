#!/usr/bin/env node
/**
 * The assessment package states the same as interface and reports: recommendations and flags come
 * from the one derivation, and the status is "complete" only for a completed, unchanged check.
 *
 * Usage: node tests/test-dsgvo-package-derivation.mjs
 */
import assert from 'node:assert/strict';

import { gdprSectionAnswersFromFlatAnswers } from '../src/core/dsgvo-state.js';
import { gdprAnswersFingerprint } from '../src/core/gdpr-completion.js';
import { openPortfolioWorkingStore } from '../src/core/persistence/portfolio-working-store.js';
import { deriveGdprFindings } from '../src/export/gdpr-findings.js';
import de from '../src/i18n/de.js';
import { actionI18nKey } from '../src/data/dsgvo/actions.js';
import { buildAssessmentPackage } from '../src/portfolio/assessment-package.js';
import { KEY_PROJECTS } from '../src/portfolio/constants.js';
import {
  PORTFOLIO_REGISTRY_DOCUMENT_ID,
  portfolioRepositoryContract,
} from '../src/portfolio/portfolio-repository-documents.js';
import { installPortfolioRepository } from '../src/portfolio/portfolio-repository-store.js';
import { createProjectWithSnapshot } from '../src/portfolio/projects-store.js';
import { generateScoreBreakdown } from '../src/services/scoring.js';
import { setLanguage } from '../src/ui-v2/lib/rkf.js';
import { moduleStatesOf } from '../src/ui-v2/views/portfolio-status.js';
import { COMPLETE, DPIA_IN_PLACE, HEALTH } from './helpers/gdpr-answers.mjs';
import { createPortfolioRepositoryDouble } from './helpers/portfolio-repository-double.mjs';

const AUTOSAVE = 'riskfant_risk_assessment_autosave';
const repository = createPortfolioRepositoryDouble(portfolioRepositoryContract());
await repository.seed(PORTFOLIO_REGISTRY_DOCUMENT_ID, { [KEY_PROJECTS]: '[]' });
const installed = await installPortfolioRepository({
  repository,
  working: openPortfolioWorkingStore({ repository }),
  scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
  assertOwnership: () => ({ ok: true }),
  authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
});
assert.equal(installed.ok, true, JSON.stringify(installed));
setLanguage('de');

let count = 0;
/** GDPR part of the package of an assessment with these answers, and its document. */
async function packaged(answers, slice = {}) {
  count += 1;
  const gdpr = {
    sectionAnswers: gdprSectionAnswersFromFlatAnswers(answers),
    answers,
    comments: {},
    ...slice,
  };
  const doc = { project: { name: `P${count}` }, system: {}, assessments: {}, gdpr };
  // The status stored with the portfolio entry may stem from an earlier version.
  const created = await createProjectWithSnapshot(
    { name: `P${count}`, dsgvoStatus: 'complete' },
    { [AUTOSAVE]: JSON.stringify(doc) },
  );
  const built = await buildAssessmentPackage(created.project.id);
  assert.equal(built.ok, true, JSON.stringify(built));
  return { doc, project: built.payload.project, gdpr: built.payload.modules.gdpr };
}
const completion = (answers, extra = {}) => ({
  finalizedAt: '2026-12-20T10:00:00.000Z',
  totalScore: 100,
  finalizedFingerprint: gdprAnswersFingerprint(answers),
  ...extra,
});

// ── One derivation ──
const inPlace = { ...COMPLETE, ...DPIA_IN_PLACE, 'dsfa-muss-11': 'yes' };
const cases = {
  complete: COMPLETE,
  'DPIA in place': inPlace,
  'not applicable': { ...COMPLETE, 'scope-1': 'no', 'tom-2': 'no', 'daten-1': 'yes' },
  'health data': { ...COMPLETE, ...HEALTH, 'tom-2': 'no' },
  partial: Object.fromEntries(Object.entries(COMPLETE).slice(0, 26)),
};
for (const [name, answers] of Object.entries(cases)) {
  const { gdpr } = await packaged(answers);
  const breakdown = generateScoreBreakdown(answers);
  const findings = deriveGdprFindings(answers, breakdown);
  assert.deepEqual(
    gdpr.scoring.actionRecommendations.map((entry) => `${entry.priority}: ${entry.title}`),
    findings.actions.map((action) => `${action.p}: ${de[actionI18nKey(action, 't')]}`),
    name,
  );
  for (const flag of findings.actionFlags)
    assert.ok(gdpr.scoring.triggeredFlags.includes(flag), `${name}: ${flag}`);
  for (const entry of gdpr.scoring.actionRecommendations)
    assert.ok(entry.title && entry.description && entry.reference, name);
}
{
  const { gdpr } = await packaged(inPlace);
  assert.deepEqual(
    gdpr.scoring.actionRecommendations.map((entry) => entry.priority),
    ['low'],
    'a DPIA in place is kept up to date, not carried out again',
  );
  // Details beside the checkpoints stay readable for other tools.
  for (const flag of ['dsfa-muss-list:dsk-11', 'dsfa-required'])
    assert.ok(gdpr.scoring.triggeredFlags.includes(flag), flag);
  const outside = (await packaged(cases['not applicable'])).gdpr;
  assert.deepEqual(outside.scoring.triggeredFlags, ['gdpr-not-applicable']);
  const health = (await packaged(cases['health data'])).gdpr;
  assert.ok(health.scoring.triggeredFlags.includes('wp248:C4'));
  console.log('  ok recommendations and flags as in interface and reports');
}

// ── Status ──
const changed = { ...COMPLETE, 'tom-2': 'no' };
const states = [
  ['without answers', {}, {}, 'not_started'],
  ['26 answers', cases.partial, {}, 'partial'],
  ['everything answered, not completed', COMPLETE, {}, 'partial'],
  ['completed', COMPLETE, completion(COMPLETE), 'complete'],
  ['completed with open questions', cases.partial, completion(cases.partial, { totalScore: 40 }), 'complete'],
  ['changed since the completion', changed, completion(COMPLETE), 'partial'],
];
for (const [name, answers, slice, expected] of states) {
  const { doc, project, gdpr } = await packaged(answers, slice);
  assert.equal(gdpr.status, expected, name);
  assert.equal(project.progress.gdprStatus, expected, name);
  assert.equal(moduleStatesOf(doc, { dsgvo: true }).dsgvo, expected, `${name}: same as the portfolio`);
}
console.log('  ok status as in interface and portfolio');
