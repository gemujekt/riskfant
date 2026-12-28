// What replacing the threat catalogue does to the rest of the assessment. Pure functions over plain
// data (no store, no DOM), unit-tested in Node (tests/test-catalog-replacement.mjs).
//
// Evaluations, measures and own threats refer to a threat by its number. A number of the new catalogue
// can belong to an own threat already, or to another threat than before. So the plan
//  - gives an own threat a free number when the catalogue uses its number; its evaluation and its
//    measures move with it,
//  - keeps a measure and an AI proposal at a threat only while the new catalogue holds the same
//    threat (data/threats/threat-identity.js),
//  - releases every other link and sets every other proposal aside, and lists them. Nothing is ever
//    removed; a proposal comes back with a catalogue that holds its threat.
// The caller names all of this before anything is written.
import { readThreatEntry, readPlannedItems } from '../../../data/threats/state-shape.js';
import { isSameThreat } from '../../../data/threats/threat-identity.js';
import { customizationValidationIdentityContextForCatalog } from '../../../controls/customization-validation-identities.js';
import { moveProposals } from '../vorschlaege/doc.js';

const FIRST_OWN_NUMBER = 101;
const numberOf = (threat) => Number(threat?.number ?? threat?.id);
const list = (value) => (Array.isArray(value) ? value : []);
const clone = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));

/**
 * Measures of the assigned profile that are linked to a threat the new catalogue lacks. They stay in the
 * profile; for these threats they are no longer offered.
 * @returns {{ title: object, threats: string[] }[]} title in both languages, IDs of the missing threats
 */
export function profileMeasuresWithoutThreat(profile, next) {
  const { knownThreatIds } = customizationValidationIdentityContextForCatalog(next);
  return list(profile?.controls)
    .map(({ title, sourceThreatIds }) => ({
      title,
      threats: list(sourceThreatIds).filter((id) => !knownThreatIds.has(id)),
    }))
    .filter(({ threats }) => threats.length);
}

/**
 * @param {object} state { assessments, customThreats, measures: item[], massnTrack, customIdCounter,
 *   aiProposals }
 * @param {object} current catalogue in use: { threats, retiredThreats? }
 * @param {object} next checked catalogue that takes its place (retired threats carry their status)
 * @returns {{
 *   renumbered: { from: number, to: number, name: string }[],
 *   released: { id: string, title: string, threats: number[] }[],
 *   setAside: number[] numbers of the threats whose proposals are set aside,
 *   resets: boolean, keepsOwn: boolean, numberAfter: (number: number) => number|null, state: object }}
 *   `resets`: evaluations of catalogue threats go; `numberAfter`: number of a threat afterwards, null
 *   when the new catalogue lacks it; `state`: the same fields as they are afterwards
 */
export function planCatalogReplacement(state, current, next) {
  const customs = list(state.customThreats);
  const before = [...list(current?.threats), ...list(current?.retiredThreats)];
  const after = list(next?.threats);
  const taken = new Set(after.map(numberOf));

  // Own threats: a number of the new catalogue is replaced by the next free one.
  const used = new Set([...taken, ...customs.map(numberOf)]);
  let counter = Math.max(FIRST_OWN_NUMBER, Number(state.customIdCounter) || 0);
  const renumbered = [];
  const ownNumber = new Map();
  for (const threat of customs) {
    const from = numberOf(threat);
    if (!taken.has(from)) {
      ownNumber.set(from, from);
      continue;
    }
    while (used.has(counter)) counter += 1;
    used.add(counter);
    ownNumber.set(from, counter);
    renumbered.push({ from, to: counter, name: String(threat.name || '') });
    counter += 1;
  }

  // Evaluations: those of own threats stay, those of catalogue threats start again.
  const assessments = {};
  for (const [from, to] of ownNumber) {
    const entry = clone(readThreatEntry(state.assessments || {}, from));
    if (!entry) continue;
    if (from !== to && Array.isArray(entry.plannedItems))
      // The identity of a recommendation of an own threat is its text; stored ids name the old number.
      entry.plannedItems = readPlannedItems(entry).map(
        ({ controlId: _controlId, threatId: _threatId, ...item }) => item,
      );
    assessments[String(to)] = entry;
  }
  const isDecided = (entry) => entry?.relevant === true || entry?.relevant === false;
  const resets = Object.entries(state.assessments || {}).some(
    ([key, entry]) => isDecided(entry) && !ownNumber.has(Number(String(key).replace(/^T-/i, ''))),
  );

  // Links: number before → number after, null when the new catalogue has no such threat.
  const numberAfter = (number) => {
    if (ownNumber.has(number)) return ownNumber.get(number);
    const threat = before.find((item) => numberOf(item) === number);
    const same = threat && after.find((item) => isSameThreat(threat, item));
    if (same) return numberOf(same);
    // A link to an unknown number would silently point to whatever the catalogue has there.
    return threat || taken.has(number) ? null : number;
  };
  const relink = (numbers) => {
    const lost = [];
    const kept = [];
    for (const number of numbers) {
      const to = numberAfter(number);
      if (to === null) lost.push(number);
      else if (!kept.includes(to)) kept.push(to);
    }
    return { kept, lost };
  };

  const released = [];
  const measures = list(state.measures).map((measure) => {
    const threats = list(measure?.links).filter((link) => link?.type === 'threat');
    if (!threats.length) return measure;
    const { kept, lost } = relink(threats.map((link) => Number(link.threatId)));
    if (lost.length)
      released.push({ id: measure.id, title: String(measure.title || ''), threats: lost });
    const unchanged =
      !lost.length && threats.every((link, index) => Number(link.threatId) === kept[index]);
    if (unchanged) return measure;
    return {
      ...measure,
      links: [
        ...kept.map((threatId) => ({ type: 'threat', threatId })),
        ...measure.links.filter((link) => link?.type !== 'threat'),
      ],
    };
  });
  const massnTrack = Array.isArray(state.massnTrack)
    ? state.massnTrack.map((item) =>
        Array.isArray(item?.threats)
          ? { ...item, threats: relink(item.threats.map(Number)).kept }
          : item,
      )
    : state.massnTrack;

  const proposals = moveProposals(state.aiProposals, before, after);

  return {
    renumbered,
    released,
    setAside: proposals.setAside,
    resets,
    keepsOwn: customs.length > 0,
    numberAfter,
    state: {
      assessments,
      customThreats: customs.map((threat) => {
        const to = ownNumber.get(numberOf(threat));
        return to === numberOf(threat) ? threat : { ...threat, id: to, number: to };
      }),
      measures,
      massnTrack,
      aiProposals: proposals.block,
      customIdCounter: renumbered.length ? counter : state.customIdCounter,
    },
  };
}
