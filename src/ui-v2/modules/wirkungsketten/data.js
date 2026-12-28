// Threat chains: the relations of the active catalogue together with the ratings of the open assessment.
import { enablingRelations, threatChains } from '../../../oversight/chains.js';
import { facts } from '../../lib/oversight.js';
import { store } from '../../lib/store.js';
import * as M from '../risiko/model.js';

/** Choice of the user: threat in the middle, and whether threats that are not relevant are shown. */
export const ui = () =>
  store.ui('wirkungsketten', () => ({ key: null, all: false, more: false, focus: null }));

const cache = new WeakMap();

/**
 * Chains of the open assessment: { threats: Map key -> threat of facts() with its tier, chains,
 * hasRelations, unstated: a relation without a strength }.
 * Kept as long as facts() returns the same state.
 */
export function chainState() {
  const f = facts();
  if (cache.has(f)) return cache.get(f);
  const bands = (M.model()?.bands || []).map((b) => b.id);
  const relations = enablingRelations(M.activeBaseCatalog());
  const threats = f.threats.map((th) => ({
    ...th,
    tier: th.residual.status === 'assessed' ? bands.indexOf(th.source.residual.band?.id) : -1,
  }));
  const state = {
    threats: new Map(threats.map((x) => [x.key, x])),
    chains: threatChains(threats, relations),
    hasRelations: relations.length > 0,
    unstated: relations.some((r) => !r.strength),
  };
  cache.set(f, state);
  return state;
}

/** Reason of a relation in the interface language, '' without one. */
export const relationReason = (state, relation) =>
  M.relationRationale(
    { sourceId: relation.fromId, type: 'enables', targetId: relation.toId },
    ...[relation.from, relation.to].map((key) => state.threats.get(key).source.th),
  );

/** Threat of an address (?t=): the number, for a merged threat its successor, null when unknown. */
export function threatOfAddress(state, value) {
  if (!value) return null;
  if (state.threats.has(value)) return value;
  const merged = M.retiredByKey(value);
  const key = merged ? String(M.openNo(merged)) : '';
  return state.threats.has(key) ? key : null;
}

/**
 * Threat shown without a choice: the first starting point with threats on both sides, else the first
 * starting point, else a relevant threat, one with a relation first; null without a relevant threat.
 */
export function defaultThreat(state) {
  const chain = (key) => state.chains.chain(key);
  const points = state.chains.leverage();
  const both = points.find((x) => chain(x.key).before.length && x.direct > 1);
  if (points.length) return (both || points[0]).key;
  const relevant = [...state.threats.values()].filter((x) => x.relevant === true);
  const linked = relevant.find((x) => chain(x.key).before.length + chain(x.key).after.length);
  return (linked || relevant[0])?.key ?? null;
}

/**
 * The chain of the chosen threat, without a choice that of defaultThreat(): { key, chain, linked } or
 * null; `linked`: it shows at least one link.
 */
export function shownChain(state) {
  const { key, all } = ui();
  const shown = state.threats.has(key) ? key : defaultThreat(state);
  if (!state.hasRelations || !shown) return null;
  const chain = state.chains.chain(shown, { all });
  return { key: shown, chain, linked: chain.before.length + chain.after.length > 0 };
}
