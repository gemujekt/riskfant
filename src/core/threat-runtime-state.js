/**
 * @file core/threat-runtime-state.js
 * @module core/threat-runtime-state
 *
 * Central facade for threat runtime state.
 * Step modules and exporters should use this module instead of reaching into
 * window globals directly.
 */

import { getState } from './state.js';
import { requestAnalysisStateSave } from './analysis-flush-registry.js';

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function hasKeys(value) {
  return (
    value && typeof value === 'object' && !Array.isArray(value) && Object.keys(value).length > 0
  );
}

function modernThreatRuntime() {
  if (typeof globalThis !== 'undefined') {
    const api = globalThis.__RKF_MODERN_THREAT_RUNTIME__;
    if (api && typeof api === 'object') return api;
  }
  if (typeof window !== 'undefined') {
    const api = window.__RKF_MODERN_THREAT_RUNTIME__;
    if (api && typeof api === 'object') return api;
  }
  return null;
}

function callReader(api, name) {
  if (!api || typeof api[name] !== 'function') return undefined;
  try {
    return api[name]();
  } catch (err) {
    console.warn(`[RKF Threat Runtime] ${name} failed:`, err);
    return undefined;
  }
}

function callWriter(api, name, ...args) {
  if (!api || typeof api[name] !== 'function') return undefined;
  try {
    return api[name](...args);
  } catch (err) {
    console.warn(`[RKF Threat Runtime] ${name} failed:`, err);
    return undefined;
  }
}

function requestAutosave(reason) {
  try {
    requestAnalysisStateSave(reason);
  } catch (err) {
    console.warn(`[RKF Threat Runtime] ${reason} autosave failed:`, err);
  }
}

export function readRuntimeThreatState() {
  const modern = callReader(modernThreatRuntime(), 'readThreatState');
  if (hasKeys(modern)) return modern;

  const state = getState('threats');
  if (hasKeys(state)) return state;

  return {};
}

export function readRuntimeThreatStateMerged() {
  const state = asObject(getState('threats'));
  const modern = asObject(callReader(modernThreatRuntime(), 'readThreatState'));
  return { ...state, ...modern };
}

export function readRuntimeCustomThreats() {
  const modern = callReader(modernThreatRuntime(), 'readCustomThreats');
  if (Array.isArray(modern)) return modern;

  if (typeof window !== 'undefined' && Array.isArray(window.__RKF_MODERN_CUSTOM_THREATS__)) {
    return window.__RKF_MODERN_CUSTOM_THREATS__;
  }
  return [];
}

export function writeRuntimeCustomThreats(items) {
  const next = asArray(items);
  const modern = callWriter(modernThreatRuntime(), 'writeCustomThreats', next);
  if (Array.isArray(modern)) return modern;

  if (typeof window !== 'undefined') {
    window.__RKF_MODERN_CUSTOM_THREATS__ = next;
  }
  requestAutosave('step2-custom-threats');
  return next;
}

export function readRuntimeCatalogVersions() {
  const modern = callReader(modernThreatRuntime(), 'readCatalogVersions');
  if (Array.isArray(modern)) return modern;

  if (typeof window !== 'undefined' && Array.isArray(window.__RKF_MODERN_CATALOG_VERSIONS__)) {
    return window.__RKF_MODERN_CATALOG_VERSIONS__;
  }
  return [];
}

export function writeRuntimeCatalogVersions(items) {
  const next = asArray(items);
  const modern = callWriter(modernThreatRuntime(), 'writeCatalogVersions', next);
  if (Array.isArray(modern)) return modern;

  if (typeof window !== 'undefined') {
    window.__RKF_MODERN_CATALOG_VERSIONS__ = next;
  }
  requestAutosave('step2-catalog-versions');
  return next;
}

export function nextRuntimeCustomThreatId() {
  const modern = callWriter(modernThreatRuntime(), 'nextCustomThreatId');
  const modernId = Number(modern);
  if (Number.isInteger(modernId) && modernId > 0) return modernId;

  const existing = new Set(
    [
      ...readRuntimeCustomThreats().map((item) => Number(item?.id)),
      ...asArray(getState('threatCatalog')?.threats).map((item) => Number(item?.number)),
    ].filter((n) => Number.isInteger(n) && n > 0),
  );
  let id = 101;
  while (existing.has(id)) id += 1;
  return id;
}

export function readRuntimeTrackedMitigations() {
  const modern = callReader(modernThreatRuntime(), 'readMassnTrack');
  if (Array.isArray(modern)) return modern;

  if (typeof window !== 'undefined' && Array.isArray(window.__RKF_MODERN_MASSN_TRACK__)) {
    return window.__RKF_MODERN_MASSN_TRACK__;
  }
  return [];
}

export function writeRuntimeTrackedMitigations(items) {
  const next = asArray(items);
  const modern = callWriter(modernThreatRuntime(), 'writeMassnTrack', next);
  if (Array.isArray(modern)) return modern;

  if (typeof window !== 'undefined') {
    window.__RKF_MODERN_MASSN_TRACK__ = next;
  }
  requestAutosave('step2-mitigation-tracking');
  return next;
}

export function nextRuntimeTrackedMitigationId() {
  const modern = callWriter(modernThreatRuntime(), 'nextMassnId');
  if (modern != null && String(modern)) return String(modern);

  return `m${Date.now()}`;
}

export function readRuntimeThreatSnapshot() {
  return {
    threats: readRuntimeThreatState(),
    customThreats: asArray(readRuntimeCustomThreats()),
    massnTrack: asArray(readRuntimeTrackedMitigations()),
  };
}
