#!/usr/bin/env node

import assert from 'node:assert/strict';
import { summarizeCustomizationProfileChanges } from '../src/portfolio/customization-assignment-diff.js';

function control({ title = 'Control A', steps = ['one', 'two'], provenance = {} } = {}) {
  return {
    id: 'customer.alpha.control-a',
    title: { de: title, en: title },
    implementationSteps: steps,
    reviewStatus: 'external-unreviewed',
    provenance,
  };
}

const before = {
  profileVersion: '1.0.0',
  controls: [control({ provenance: { fingerprint: 'old', importedAt: '2026-07-21T10:00:00Z' } })],
  guidanceOverrides: { 'risk.impact': { de: 'Alt', en: 'Old' } },
  riskConfiguration: { presetId: 'iso-3x3' },
};

const guidanceOnly = {
  profileVersion: '2.0.0',
  controls: [
    {
      provenance: { importedAt: '2026-07-22T10:00:00Z', fingerprint: 'new' },
      reviewStatus: 'external-unreviewed',
      implementationSteps: ['one', 'two'],
      title: { en: 'Control A', de: 'Control A' },
      id: 'customer.alpha.control-a',
    },
  ],
  guidanceOverrides: { 'risk.impact': { en: 'New', de: 'Neu' } },
  riskConfiguration: { presetId: 'iso-3x3' },
};

assert.deepEqual(summarizeCustomizationProfileChanges(before, guidanceOnly), {
  controls: { added: 0, removed: 0, changed: 0 },
  guidance: { added: 0, removed: 0, changed: 1 },
  beforeRiskModelId: 'iso-3x3',
  targetRiskModelId: 'iso-3x3',
  riskModelChanged: false,
});

const contentChanged = structuredClone(guidanceOnly);
contentChanged.controls[0].title.de = 'Inhaltlich geändert';
contentChanged.controls[0].implementationSteps.reverse();
contentChanged.riskConfiguration.presetId = 'simple-3x3';
const contentSummary = summarizeCustomizationProfileChanges(before, contentChanged);
assert.deepEqual(contentSummary.controls, { added: 0, removed: 0, changed: 1 });
assert.equal(contentSummary.riskModelChanged, true);

const replacement = structuredClone(guidanceOnly);
replacement.controls = [{ ...control(), id: 'customer.beta.control-b' }];
assert.deepEqual(summarizeCustomizationProfileChanges(before, replacement).controls, {
  added: 1,
  removed: 1,
  changed: 0,
});

console.log(
  'ok customization assignment diff ignores derived provenance/key order and reports semantic changes',
);
