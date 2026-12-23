#!/usr/bin/env node

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const read = (file) => readFileSync(resolve(file), 'utf8');

console.log('Step 2 write facade');

const step2 = read('src/steps/step2-threats.js');
const runtime = read('src/core/threat-runtime-state.js');
const adapter = read('src/core/analysis-state-adapter.js');

for (const name of [
  'readRuntimeCustomThreats',
  'writeRuntimeCustomThreats',
  'nextRuntimeCustomThreatId',
  'readRuntimeTrackedMitigations',
  'writeRuntimeTrackedMitigations',
  'nextRuntimeTrackedMitigationId',
]) {
  assert.match(step2, new RegExp(name), `step2-threats.js must use ${name}`);
  assert.match(runtime, new RegExp(`export function ${name}\\b`), `threat-runtime-state.js must export ${name}`);
}

for (const method of [
  'writeCustomThreats',
  'nextCustomThreatId',
  'writeMassnTrack',
  'nextMassnId',
]) {
  assert.match(adapter, new RegExp(`${method}:`), `threat runtime must expose ${method}`);
}

for (const helper of [
  'writeAnalysisRuntimeCustomThreats',
  'nextAnalysisRuntimeCustomThreatId',
  'writeAnalysisRuntimeTrackedMitigations',
  'nextAnalysisRuntimeTrackedMitigationId',
]) {
  assert.match(adapter, new RegExp(`function ${helper}\\b`), `analysis adapter must centralize ${helper}`);
}
assert.match(
  adapter,
  /writeCustomThreats:\s*writeAnalysisRuntimeCustomThreats[\s\S]*nextCustomThreatId:\s*nextAnalysisRuntimeCustomThreatId/,
  'custom-threat runtime must share adapter helpers',
);
assert.match(
  adapter,
  /writeMassnTrack:\s*writeAnalysisRuntimeTrackedMitigations[\s\S]*nextMassnId:\s*nextAnalysisRuntimeTrackedMitigationId/,
  'modern mitigation-tracking runtime must share adapter helpers',
);
assert.match(
  adapter,
  /function nextCustomThreatCounterFrom\(items\)[\s\S]*Math\.max\(101,\s*maxId \+ 1\)/,
  'analysis adapter must derive the custom-threat counter floor from restored ids',
);
assert.match(
  adapter,
  /function nextTrackedMitigationCounterFrom\(items\)[\s\S]*Math\.max\(1,\s*maxId \+ 1\)/,
  'analysis adapter must derive the mitigation counter floor from restored mN ids',
);
assert.match(
  adapter,
  /runtime\.customIdCounter\s*=\s*Math\.max\([\s\S]*positiveInteger\(blob\.customIdCounter\) \|\| 101,[\s\S]*nextCustomThreatCounterFrom\(runtime\.customThreats\)/,
  'restore must not keep a custom-threat counter below existing ids',
);
assert.match(
  adapter,
  /runtime\.massnIdCounter\s*=\s*Math\.max\([\s\S]*positiveInteger\(blob\.massnIdCounter\) \|\| 1,[\s\S]*nextTrackedMitigationCounterFrom\(runtime\.massnTrack\)/,
  'restore must not keep a mitigation counter below existing ids',
);

const {
  writeRuntimeCustomThreats,
  nextRuntimeCustomThreatId,
  writeRuntimeTrackedMitigations,
  nextRuntimeTrackedMitigationId,
} = await import('../src/core/threat-runtime-state.js');

let customWritten = null;
let massnWritten = null;
let customIdIssued = false;
let massnIdIssued = false;
globalThis.window = {
  __RKF_MODERN_THREAT_RUNTIME__: {
    writeCustomThreats: (items) => {
      customWritten = items;
      return items;
    },
    nextCustomThreatId: () => {
      customIdIssued = true;
      return 222;
    },
    writeMassnTrack: (items) => {
      massnWritten = items;
      return items;
    },
    nextMassnId: () => {
      massnIdIssued = true;
      return 'm222';
    },
  },
};

assert.deepEqual(writeRuntimeCustomThreats([{ id: 1 }]), [{ id: 1 }]);
assert.deepEqual(customWritten, [{ id: 1 }]);
assert.equal(nextRuntimeCustomThreatId(), 222);
assert.equal(customIdIssued, true);
assert.deepEqual(writeRuntimeTrackedMitigations([{ id: 'm1' }]), [{ id: 'm1' }]);
assert.deepEqual(massnWritten, [{ id: 'm1' }]);
assert.equal(nextRuntimeTrackedMitigationId(), 'm222');
assert.equal(massnIdIssued, true);

delete globalThis.window;

console.log('Step 2 write facade tests passed');
