/**
 * @file src/measures/measure-provider.js
 * @module measures/measure-provider
 *
 * Extension point for the measures register. riskfant keeps measures in the
 * browser (measure-store.js); that local provider is the default and the only
 * one shipped. Code that reads or writes measures outside the register views
 * (export snapshots, assessment packages) goes through getMeasureProvider(),
 * so an extension can supply measures from another source, for example a
 * shared team service, without changing those callers.
 *
 * Contract (all methods async except where noted):
 *   listMeasures({assessmentId?, systemId?}?): Promise<object[]>
 *     Measures in the local measure shape (see measure-model.js), including
 *     inline history[] and comments[].
 *   createMeasure(input): Promise<object>
 *   patchMeasure(id, patch): Promise<object|null>
 *   transitionMeasure(id, to, input): Promise<{ ok, measure, violations }>
 *   assignMeasure(id, owner): Promise<{ ok, measure }>
 *   addComment(id, body): Promise<object|null>
 *
 * An extension registers its provider once with registerMeasureProvider().
 * docs/ARCHITECTURE.md describes the extension points.
 */

import {
  readMeasures,
  upsertMeasure,
  transitionMeasure as localTransitionMeasure,
  addComment as localAddComment,
} from './measure-store.js';

// ── Local provider (default) ─────────────────────────────────────────────────

const localProvider = Object.freeze({
  async listMeasures() {
    return readMeasures();
  },
  async createMeasure(input) {
    return upsertMeasure(input);
  },
  async patchMeasure(id, patch) {
    return upsertMeasure({ id, ...patch });
  },
  async transitionMeasure(id, to, input = {}) {
    return localTransitionMeasure(id, to, input);
  },
  async assignMeasure(id, owner) {
    const measure = upsertMeasure({ id, owner });
    return { ok: true, measure };
  },
  async addComment(id, body) {
    return localAddComment(id, { body });
  },
});

let registered = null;

/**
 * Register a measures provider that replaces the local one. Pass null to
 * return to the local provider (used by tests).
 * @param {object|null} provider object implementing the contract above
 */
export function registerMeasureProvider(provider) {
  if (provider != null && typeof provider.listMeasures !== 'function') {
    throw new TypeError('A measures provider needs at least listMeasures().');
  }
  registered = provider || null;
}

/**
 * The active provider: the registered one, otherwise the local provider.
 * @returns {Promise<object>}
 */
export async function getMeasureProvider() {
  return registered || localProvider;
}
