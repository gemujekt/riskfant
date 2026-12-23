#!/usr/bin/env node
import assert from 'node:assert/strict';

class TestCustomEvent {
  constructor(type, options = {}) {
    this.type = type;
    this.detail = options.detail;
  }
}

function createEventTarget() {
  const listeners = new Map();
  return {
    addEventListener(type, handler) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(handler);
    },
    dispatchEvent(event) {
      for (const handler of listeners.get(event.type) || []) {
        handler(event);
      }
      return true;
    },
  };
}

const storage = new Map();
const testWindow = createEventTarget();
const testDocument = createEventTarget();
testWindow.CustomEvent = TestCustomEvent;

globalThis.window = testWindow;
globalThis.document = testDocument;
globalThis.CustomEvent = TestCustomEvent;
globalThis.localStorage = {
  getItem(key) {
    return storage.has(key) ? storage.get(key) : null;
  },
  setItem(key, value) {
    storage.set(key, String(value));
  },
  removeItem(key) {
    storage.delete(key);
  },
};

// The GDPR mirror is written as a commit of the assessment store, here the working document of
// the active project on the repository double. Assertions read through the working document.
const { openAssessmentStore, readWorkingCell } = await import(
  '../src/core/persistence/assessment-store.js'
);
const { installPortfolioRepositoryDouble } = await import('./helpers/portfolio-repository-double.mjs');
await installPortfolioRepositoryDouble({
  projects: [{ id: 'p1', name: 'GDPR fixture' }],
  activeProjectId: 'p1',
});
const readMirror = async () => {
  await openAssessmentStore().whenIdle();
  return JSON.parse(readWorkingCell(GDPR_STORAGE_KEY));
};

const { getState } = await import('../src/core/state.js');
const { GDPR_STORAGE_KEY } = await import('../src/core/dsgvo-state.js');
const {
  RISKFANT_MODERN_GDPR_RESTORE_EVENT,
  RISKFANT_MODERN_STEP6_RENDER_EVENT,
  restoreModernGdprRuntime,
} = await import('../src/core/dsgvo-runtime.js');

let renderCount = 0;
document.addEventListener(RISKFANT_MODERN_STEP6_RENDER_EVENT, () => {
  renderCount += 1;
});

console.log('DSGVO modern runtime');

const restored = restoreModernGdprRuntime({
  sectionAnswers: { scope: { 'scope-1': 'yes' } },
  comments: { 'scope-1': 'direct restore' },
  section: 'scope',
}, { source: 'unit-test' });

assert.equal(restored.answers['scope-1'], 'yes');
assert.equal(getState('gdpr').answers['scope-1'], 'yes');
assert.equal((await readMirror()).answers['scope-1'], 'yes');
assert.equal(renderCount, 1);

window.dispatchEvent(new CustomEvent(RISKFANT_MODERN_GDPR_RESTORE_EVENT, {
  detail: {
    state: {
      answers: { 'rechtsgrund-2': 'none' },
      comments: { 'rechtsgrund-2': 'event restore' },
      sec: 'rechtsgrund',
    },
  },
}));

assert.equal(getState('gdpr').answers['rechtsgrund-2'], 'none');
assert.equal((await readMirror()).answers['rechtsgrund-2'], 'none');
assert.equal(renderCount, 2);

console.log('DSGVO modern runtime tests passed');
