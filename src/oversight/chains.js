// Threat chains: which relevant threats of an assessment enable which others. Read from the directed
// relations of the type "enables" of the threat catalogue. Pure functions, no store, no DOM; nothing
// here changes a rating.
//
// A relation has a strength: 1 weak, 2 medium, 3 strong. A catalogue may leave it out (0 here); such a
// relation counts as medium. Weak relations are shown, but they carry no reach and no starting point.
import { byRisk } from './risk-order.js';

const [WEAK, MEDIUM] = [1, 2];
/** Strength of a relation, medium where the catalogue leaves it out. */
export const weight = (relation) => relation.strength || MEDIUM;
/** Only medium and strong relations count for reach, starting points and reviews. */
export const counts = (relation) => weight(relation) > WEAK;

/**
 * Enabling relations between the threats of a catalogue, by threat key (the number as text), each pair
 * once: [{ from, to, fromId, toId, strength }]. Relations to unknown or merged threats and of a threat
 * to itself are left out.
 */
export function enablingRelations(catalog) {
  const threats = Array.isArray(catalog?.threats) ? catalog.threats.filter(Boolean) : [];
  const keyOf = new Map(threats.map((th) => [th.id, String(th.number)]));
  const out = new Map();
  for (const th of threats)
    for (const r of Array.isArray(th.relations) ? th.relations : []) {
      if (r?.type !== 'enables' || r.targetId === th.id || !keyOf.has(r.targetId)) continue;
      const id = `${th.id}|${r.targetId}`;
      if (out.has(id)) continue;
      out.set(id, {
        from: keyOf.get(th.id),
        to: keyOf.get(r.targetId),
        fromId: th.id,
        toId: r.targetId,
        strength: [1, 2, 3].includes(r.strength) ? r.strength : 0,
      });
    }
  return [...out.values()];
}

/**
 * Chains of one assessment.
 *   threats    [{ key, number, relevant: true|false|null, residual, inherent, tier }]
 *              threats of facts(), tier = position of the residual risk band, -1 without a rating
 *   relations  result of enablingRelations()
 */
export function threatChains(threats, relations) {
  const byKey = new Map(threats.map((th) => [th.key, th]));
  const known = relations.filter((r) => r.from !== r.to && byKey.has(r.from) && byKey.has(r.to));
  const group = (side) => {
    const map = new Map();
    for (const r of known) map.set(r[side], [...(map.get(r[side]) || []), r]);
    return map;
  };
  const incoming = group('to');
  const outgoing = group('from');
  const relevant = (key) => byKey.get(key)?.relevant === true;

  const neighbours = (list = [], side) =>
    list
      .map((r) => ({ key: r[side], threat: byKey.get(r[side]), strength: r.strength, relation: r }))
      .sort(
        (a, b) =>
          Number(relevant(b.key)) - Number(relevant(a.key)) ||
          weight(b) - weight(a) ||
          byRisk(a.threat, b.threat),
      );

  /**
   * Direct neighbours of a threat: { threat, before, after, hidden: { before, after } }, null for an
   * unknown one. Without `all` only relevant neighbours; `hidden` counts the ones left out.
   */
  function chain(key, { all = false } = {}) {
    const threat = byKey.get(key);
    if (!threat) return null;
    const before = neighbours(incoming.get(key), 'from');
    const after = neighbours(outgoing.get(key), 'to');
    const shown = (rows) => (all ? rows : rows.filter((x) => relevant(x.key)));
    return {
      threat,
      before: shown(before),
      after: shown(after),
      hidden: {
        before: before.length - shown(before).length,
        after: after.length - shown(after).length,
      },
    };
  }

  // Counted steps from a relevant threat to relevant threats, in the order of the chain.
  const steps = new Map();
  const next = (key) => {
    if (!steps.has(key))
      steps.set(
        key,
        neighbours(outgoing.get(key), 'to')
          .filter((x) => relevant(x.key) && counts(x))
          .map((x) => x.key),
      );
    return steps.get(key);
  };

  /**
   * Every relevant threat a threat leads to over any number of counted relations, nearest first:
   * [{ key, threat, path }]. `path` holds the keys in between on the shortest way ([] = direct).
   * Every threat is visited once, so loops end.
   */
  function reach(key) {
    if (!byKey.has(key)) return [];
    const seen = new Map([[key, null]]);
    const queue = [key];
    for (let i = 0; i < queue.length; i += 1) {
      const from = queue[i];
      for (const to of next(from)) {
        if (seen.has(to)) continue;
        const before = seen.get(from);
        const path = before ? [...before.path, from] : [];
        seen.set(to, { key: to, threat: byKey.get(to), path });
        queue.push(to);
      }
    }
    return [...seen.values()].filter(Boolean);
  }

  /**
   * Starting points for further measures: relevant threats that enable others by a counted relation,
   * [{ rank, key, threat, direct, indirect }], numbers of threats enabled directly and over others
   * in between. Order: tier of the residual risk, then directly, then indirectly enabled threats, then
   * the order of every list by risk. Direct links come first: a long way says less than a short one.
   */
  function leverage() {
    return [...byKey.values()]
      .filter((th) => relevant(th.key) && next(th.key).length)
      .map((threat) => {
        const direct = next(threat.key).length;
        return { key: threat.key, threat, direct, indirect: reach(threat.key).length - direct };
      })
      .sort(
        (a, b) =>
          b.threat.tier - a.threat.tier ||
          b.direct - a.direct ||
          b.indirect - a.indirect ||
          byRisk(a.threat, b.threat),
      )
      .map((x, i) => ({ rank: i + 1, ...x }));
  }

  return { chain, reach, leverage };
}
