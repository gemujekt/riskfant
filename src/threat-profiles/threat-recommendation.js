// Recommendation of the system profile for the threats of a catalogue. The rules describe the threats
// of the shipped catalogue by their identifier; an own catalogue may use the same identifier for another
// threat. A threat therefore has a recommendation only while it is the same threat as in the shipped
// catalogue (data/threats/threat-identity.js). The threat list, the system information, the AI
// proposals and the reports all read it here.
import CATALOG from '../data/threats/catalog.json' with { type: 'json' };
import { isSameThreat } from '../data/threats/threat-identity.js';
import { recommendationFor } from './system-profile-model.js';

const SHIPPED = new Map((CATALOG.threats || []).map((threat) => [threat.id, threat]));
export const stableIdOf = (threat) => String(threat?.stableId || threat?.id || '');

/** Whether a catalogue entry is the shipped threat of its identifier. */
export function isShippedThreat(threat) {
  const shipped = SHIPPED.get(stableIdOf(threat));
  return Boolean(shipped) && isSameThreat(shipped, threat);
}

/** Recommendation of one catalogue threat ({ level, reasons, higherSeverity }), null without one. */
export function recommendationOfThreat(threat, profile) {
  if (threat?.status === 'retired' || !isShippedThreat(threat)) return null;
  const rec = recommendationFor(stableIdOf(threat), profile);
  return rec.level ? rec : null;
}
