import assert from 'node:assert/strict';

import {
  displayDeploymentPhase,
  displaySystemType,
  displayUserGroup,
  readContextModules,
  readSystemData,
  readSystemDataFlat,
  toFlatSystemData,
} from '../src/core/system-data.js';
import { resetState, setState } from '../src/core/state.js';

function fakeDocument(values = {}, checkedTypes = [], checkedIds = []) {
  return {
    getElementById(id) {
      return { value: values[id] ?? '', checked: checkedIds.includes(id) };
    },
    querySelectorAll(selector) {
      assert.equal(selector, 'input[name="sys-type"]:checked');
      return checkedTypes.map((value) => ({ value }));
    },
  };
}

function test(name, fn) {
  try {
    resetState('project');
    fn();
    console.log(`  ✓ ${name}`);
  } catch (err) {
    console.error(`  ✗ ${name}`);
    throw err;
  }
}

console.log('System data module');

test('reads the flat DOM shape', () => {
  const doc = fakeDocument({
    'sys-name': 'riskfant',
    'sys-phase': 'Production',
    'sys-users': 'Employees',
    'sys-owner': 'Risk Office',
    'sys-app-id': 'APP-42',
    'sys-grc-id': 'GRC-7',
    'sys-desc': 'Assessment target',
  }, ['chatbot', 'rag']);

  assert.deepEqual(readSystemDataFlat(doc), {
    name: 'riskfant',
    type: 'chatbot, rag',
    phase: 'Production',
    users: 'Employees',
    owner: 'Risk Office',
    appId: 'APP-42',
    grcId: 'GRC-7',
    desc: 'Assessment target',
  });
});

test('formats stable phase and user-group ids for display', () => {
  assert.equal(displayDeploymentPhase('production'), 'Production');
  assert.equal(displayDeploymentPhase('planning', (key) => ({
    'phase.planning': 'Planung',
  }[key] || key)), 'Planung');
  assert.equal(displayDeploymentPhase('Produktivbetrieb'), 'Production');
  assert.equal(displayUserGroup('internal'), 'Internal (Employees)');
  assert.equal(displayUserGroup('systems', (key) => ({
    'userGroup.systems': 'Nur Systeme / APIs',
  }[key] || key)), 'Nur Systeme / APIs');
  assert.equal(displayUserGroup('Extern (Kunden)'), 'External (Customers)');
});

test('formats stable system-type labels for display', () => {
  assert.equal(displaySystemType('Agentic AI System'), 'Agentic AI System');
  assert.equal(displaySystemType('Agentic AI System', (key) => ({
    'sysType.agentic': 'Agentic-KI-System',
  }[key] || key)), 'Agentic-KI-System');
  assert.equal(displaySystemType('RAG Chatbot (intern)'), 'RAG Chatbot (Internal)');
  assert.equal(displaySystemType('LLM-API-Integration'), 'LLM API Integration');
  assert.equal(displaySystemType('Custom Decision Engine'), 'Custom Decision Engine');
});

// The context modules are off in the build (isContextModulesLabEnabled is false).
test('ignores context modules because the build has them off', () => {
  const doc = fakeDocument({
    'ctx-ownership-businessOwner': 'Retail Banking',
  }, [], ['ctx-target-itsm', 'ctx-module-ownership']);

  assert.equal(readContextModules(doc), null);
});

test('uses DOM values as fallback for the modern normalized shape', () => {
  const doc = fakeDocument({
    'sys-name': 'DOM Name',
    'sys-phase': 'Development',
    'sys-users': 'Customers',
    'sys-owner': 'DOM Owner',
    'sys-app-id': 'DOM-APP',
    'sys-grc-id': 'DOM-GRC',
    'sys-desc': 'DOM description',
  }, ['assistant']);

  assert.deepEqual(readSystemData(doc), {
    name: 'DOM Name',
    owner: 'DOM Owner',
    deploymentPhase: 'Development',
    userGroup: 'Customers',
    systemTypes: ['assistant'],
    description: 'DOM description',
    appId: 'DOM-APP',
    grcRefId: 'DOM-GRC',
    industry: '',
  });
});

test('prefers modern project state over DOM fields but keeps live system-type selection authoritative', () => {
  setState('project', {
    name: 'State Name',
    owner: 'State Owner',
    deploymentPhase: 'Production',
    userGroup: 'Internal',
    systemTypes: ['classifier'],
    description: 'State description',
    appId: 'STATE-APP',
    grcRefId: 'STATE-GRC',
    industry: 'Financial Services',
  });

  const doc = fakeDocument({
    'sys-name': 'DOM Name',
    'sys-phase': 'Development',
    'sys-users': 'Customers',
    'sys-owner': 'DOM Owner',
    'sys-app-id': 'DOM-APP',
    'sys-grc-id': 'DOM-GRC',
    'sys-desc': 'DOM description',
  }, ['assistant']);

  assert.deepEqual(readSystemData(doc), {
    name: 'State Name',
    owner: 'State Owner',
    deploymentPhase: 'Production',
    userGroup: 'Internal',
    systemTypes: ['assistant'],
    description: 'State description',
    appId: 'STATE-APP',
    grcRefId: 'STATE-GRC',
    industry: 'Financial Services',
  });
});

test('converts normalized data back to the flat export shape', () => {
  assert.deepEqual(toFlatSystemData({
    name: 'State Name',
    owner: 'State Owner',
    deploymentPhase: 'Production',
    userGroup: 'Internal',
    systemTypes: ['classifier', 'rag'],
    description: 'State description',
    appId: 'STATE-APP',
    grcRefId: 'STATE-GRC',
    industry: 'Financial Services',
  }), {
    name: 'State Name',
    type: 'classifier, rag',
    phase: 'Production',
    users: 'Internal',
    owner: 'State Owner',
    appId: 'STATE-APP',
    grcId: 'STATE-GRC',
    desc: 'State description',
  });
});

console.log('\nSystem data tests passed');
