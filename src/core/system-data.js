/**
 * @file core/system-data.js
 * @module core/system-data
 *
 * Canonical reader for Step-1 system/project metadata.
 *
 * Some fields are written directly through DOM inputs. This module keeps that
 * DOM source encapsulated so other modules need not call `window.getSysData()`.
 */

import { getState } from './state.js';
import { isContextModulesLabEnabled } from './context-modules-flag.js';
import { canonicalSystemType } from './system-type-aliases.js';

const SYSTEM_TYPE_SELECTOR = 'input[name="sys-type"]:checked';
const CONTEXT_MODULE_SCHEMA_VERSION = 'context-modules.v1';

const DEPLOYMENT_PHASE_LABELS = {
  planning: {
    key: 'phase.planning',
    fallback: 'Planning',
    aliases: ['planung', 'planungsphase'],
  },
  development: {
    key: 'phase.development',
    fallback: 'Development',
    aliases: ['entwicklung', 'entwicklungsphase'],
  },
  pilot: {
    key: 'phase.pilot',
    fallback: 'Pilot',
    aliases: ['pilotierung', 'pilotbetrieb', 'pilotphase'],
  },
  production: {
    key: 'phase.production',
    fallback: 'Production',
    aliases: ['produktion', 'produktivbetrieb'],
  },
};

const USER_GROUP_LABELS = {
  internal: {
    key: 'userGroup.internal',
    fallback: 'Internal (Employees)',
    aliases: ['intern', 'intern (mitarbeiter)', 'internal'],
  },
  external: {
    key: 'userGroup.external',
    fallback: 'External (Customers)',
    aliases: ['extern', 'extern (kunden)', 'external'],
  },
  both: {
    key: 'userGroup.both',
    fallback: 'Both',
    aliases: ['beide'],
  },
  systems: {
    key: 'userGroup.systems',
    fallback: 'Systems / APIs only',
    aliases: ['nur systeme / apis', 'systems', 'systems / apis only'],
  },
};

// Display keys of the canonical stored values. Every other spelling is resolved through the one
// alias table in system-type-aliases.js (shared with the load normalisation).
const SYSTEM_TYPE_LABELS = {
  ragInternal: {
    key: 'sysType.ragInternal',
    fallback: 'RAG Chatbot (Internal)',
  },
  ragPublic: {
    key: 'sysType.ragPublic',
    fallback: 'RAG Chatbot (Public)',
  },
  llmApi: {
    key: 'sysType.llmApi',
    fallback: 'LLM API Integration',
  },
  agentic: {
    key: 'sysType.agentic',
    fallback: 'Agentic AI System',
  },
  mlClass: {
    key: 'sysType.mlClass',
    fallback: 'ML Classification Model',
  },
  genImage: {
    key: 'sysType.genImage',
    fallback: 'Generative Image Model',
  },
  other: {
    key: 'sysType.other',
    fallback: 'Other',
  },
};

function normaliseLabelToken(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
}

function findDisplayMeta(value, table) {
  const raw = String(value || '').trim();
  if (!raw) return null;
  if (table[raw]) return table[raw];
  const token = normaliseLabelToken(raw);
  return (
    Object.values(table).find(
      (meta) =>
        normaliseLabelToken(meta.fallback) === token ||
        (Array.isArray(meta.aliases) &&
          meta.aliases.some((alias) => normaliseLabelToken(alias) === token)),
    ) || null
  );
}

function displayEnumValue(value, table, translateFn) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const meta = findDisplayMeta(raw, table);
  if (!meta) return raw;
  const translated = typeof translateFn === 'function' ? translateFn(meta.key) : '';
  return translated && translated !== meta.key ? translated : meta.fallback;
}

function getDocument(doc) {
  if (doc) return doc;
  if (typeof document !== 'undefined') return document;
  return null;
}

function valueOf(id, doc) {
  const root = getDocument(doc);
  if (!root) return '';
  return root.getElementById(id)?.value || '';
}

function checkedOf(id, doc) {
  const root = getDocument(doc);
  if (!root) return false;
  return root.getElementById(id)?.checked === true;
}

function selectedSystemTypes(doc) {
  const root = getDocument(doc);
  if (!root) return [];
  return Array.from(root.querySelectorAll(SYSTEM_TYPE_SELECTOR))
    .map((el) => el.value)
    .filter(Boolean);
}

export function displayDeploymentPhase(value, translateFn) {
  return displayEnumValue(value, DEPLOYMENT_PHASE_LABELS, translateFn);
}

export function displayUserGroup(value, translateFn) {
  return displayEnumValue(value, USER_GROUP_LABELS, translateFn);
}

export function displaySystemType(value, translateFn) {
  return displayEnumValue(canonicalSystemType(value) || value, SYSTEM_TYPE_LABELS, translateFn);
}

function hasContextData(context) {
  if (!context || typeof context !== 'object') return false;
  const checks = [
    context.exportTargets,
    context.moduleSelection,
    context.ownership,
    context.deployment,
    context.cmdb,
    context.data,
    context.aiSystem,
    context.complianceRefs,
  ];
  return checks.some((value) => {
    if (Array.isArray(value)) return value.length > 0;
    if (!value || typeof value !== 'object') return false;
    return Object.values(value).some((item) => item === true || String(item || '').trim() !== '');
  });
}

function contextGroup(doc, moduleId, fields) {
  return Object.fromEntries(
    fields.map((field) => [field, valueOf(`ctx-${moduleId}-${field}`, doc)]),
  );
}

/**
 * Read phase-aware context modules from Step 1.
 *
 * @param {Document} [doc]
 * @returns {object|null}
 */
export function readContextModules(doc) {
  if (!isContextModulesLabEnabled()) return null;
  const root = getDocument(doc);
  if (!root) return null;
  const targets = ['itsm', 'grc', 'ea', 'custom'].filter((id) =>
    checkedOf(`ctx-target-${id}`, doc),
  );
  const moduleIds = [
    'identity',
    'ownership',
    'deployment',
    'cmdb',
    'data',
    'aiSystem',
    'complianceRefs',
  ];
  const moduleSelection = Object.fromEntries(
    moduleIds.map((id) => [id, checkedOf(`ctx-module-${id}`, doc)]),
  );
  const groupIfActive = (moduleId, fields) =>
    moduleSelection[moduleId] ? contextGroup(doc, moduleId, fields) : {};
  const phase = valueOf('sys-phase', doc);
  const context = {
    schemaVersion: CONTEXT_MODULE_SCHEMA_VERSION,
    profile: phase === 'production' ? 'production' : phase === 'pilot' ? 'pilot' : 'early',
    exportTargets: targets,
    moduleSelection,
    ownership: groupIfActive('ownership', [
      'businessOwner',
      'technicalOwner',
      'riskOwner',
      'assignmentGroup',
    ]),
    deployment: groupIfActive('deployment', [
      'environment',
      'deploymentModel',
      'cloudProvider',
      'hostingRegion',
    ]),
    cmdb: groupIfActive('cmdb', [
      'cmdbCiSysId',
      'cmdbCiName',
      'cmdbCiClass',
      'applicationServiceId',
      'businessServiceId',
    ]),
    data: groupIfActive('data', [
      'dataClassification',
      'personalData',
      'specialCategoryData',
      'businessCriticality',
    ]),
    aiSystem: groupIfActive('aiSystem', [
      'aiProvider',
      'modelName',
      'modelVersion',
      'modelHosting',
      'intendedPurpose',
      'humanOversightOwner',
    ]),
    complianceRefs: groupIfActive('complianceRefs', [
      'riskRegisterId',
      'controlFrameworks',
      'auditScope',
      'policyExceptionId',
    ]),
  };
  return hasContextData(context) ? context : null;
}

/**
 * Read the flat Step-1 shape directly from the DOM.
 *
 * @param {Document} [doc]
 * @returns {{name:string,type:string,phase:string,users:string,owner:string,appId:string,grcId:string,desc:string}}
 */
export function readSystemDataFlat(doc) {
  const types = selectedSystemTypes(doc);
  return {
    name: valueOf('sys-name', doc),
    type: types.join(', ') || '-',
    phase: valueOf('sys-phase', doc),
    users: valueOf('sys-users', doc),
    owner: valueOf('sys-owner', doc),
    appId: valueOf('sys-app-id', doc),
    grcId: valueOf('sys-grc-id', doc),
    desc: valueOf('sys-desc', doc),
  };
}

/**
 * Read Step-1 metadata as the normalized project shape.
 *
 * Priority: project state first, DOM fallback second. System-type
 * checkboxes are the exception: if the live DOM has checked values, they are
 * authoritative so manual workspace saves cannot persist stale project state.
 *
 * @param {Document} [doc]
 * @returns {{name:string,owner:string,deploymentPhase:string,userGroup:string,systemTypes:string[],description:string,appId:string,grcRefId:string,industry:string}}
 */
export function readSystemData(doc) {
  const stored = getState('project') || {};
  const form = readSystemDataFlat(doc);
  const contextEnabled = isContextModulesLabEnabled();
  const domContext = contextEnabled ? readContextModules(doc) : null;
  const storedContext =
    contextEnabled && hasContextData(stored.contextModules) ? stored.contextModules : null;
  const formTypes = form.type && form.type !== '-' ? form.type.split(', ').filter(Boolean) : [];
  const storedTypes = Array.isArray(stored.systemTypes) ? stored.systemTypes.filter(Boolean) : [];

  return {
    name: stored.name || form.name || '',
    owner: stored.owner || form.owner || '',
    deploymentPhase: stored.deploymentPhase || form.phase || '',
    userGroup: stored.userGroup || form.users || '',
    systemTypes: formTypes.length > 0 ? formTypes : storedTypes,
    description: stored.description || form.desc || '',
    appId: stored.appId || form.appId || '',
    grcRefId: stored.grcRefId || form.grcId || '',
    industry: stored.industry || '',
    ...(storedContext || domContext ? { contextModules: storedContext || domContext } : {}),
    ...(stored.cmdbCi || (contextEnabled && domContext?.cmdb?.cmdbCiSysId)
      ? { cmdbCi: stored.cmdbCi || domContext?.cmdb?.cmdbCiSysId || '' }
      : {}),
  };
}

/**
 * Convert the normalized project shape back to the flat export object.
 *
 * @param {ReturnType<typeof readSystemData>} [data]
 * @returns {{name:string,type:string,phase:string,users:string,owner:string,appId:string,grcId:string,desc:string}}
 */
export function toFlatSystemData(data = readSystemData()) {
  return {
    name: data.name || '',
    type:
      Array.isArray(data.systemTypes) && data.systemTypes.length
        ? data.systemTypes.join(', ')
        : '-',
    phase: data.deploymentPhase || '',
    users: data.userGroup || '',
    owner: data.owner || '',
    appId: data.appId || '',
    grcId: data.grcRefId || '',
    desc: data.description || '',
  };
}
