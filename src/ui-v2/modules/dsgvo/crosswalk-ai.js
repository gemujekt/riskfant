// Dual regulation EU AI Act and GDPR: the EU AI Act side of each overlap area, shared by the DSGVO
// report (panels.js) and the EU-KI-VO result page (kivo/pflichten.js), so both views show the same
// state. DOM-free and without GDPR data: the EU-KI-VO-Check also uses it in builds without the DSGVO
// module. The shared crosswalk data (data/crosswalk/aiact-dsgvo.js) pairs transparency only with
// Art. 26(11) (high-risk deployers); here the transparency obligations under Art. 50 (limited risk)
// count for the same area.
import {
  CROSSWALK_AREAS,
  extractCoverageFromObligations,
} from '../../../data/crosswalk/aiact-dsgvo.js';

export { CROSSWALK_AREAS };

/** Obligation IDs of the classification, from strings or objects with `id`. */
export function obligationIdsOf(...lists) {
  return lists
    .flatMap((list) => (Array.isArray(list) ? list : []))
    .map((o) => (typeof o === 'string' ? o : o?.id))
    .filter(Boolean);
}

/**
 * EU AI Act side per area.
 * state: 'applies' (an obligation of the classification falls in the area), 'na' (classified, none
 * applies), 'open' (not yet classified), 'scopeOpen' (Art. 2(2) leaves open whether Art. 50 applies),
 * 'unchecked' (EU-KI-VO-Check not in the build).
 * articles: the EU AI Act articles that carry the area for this system.
 * @param {string[]} obligationIds
 * @param {{ classified?: boolean, aiOn?: boolean, scopeOpen?: boolean }} [options] `scopeOpen`: the
 *   system is high-risk only under Annex I, Section B
 * @returns {Record<string, {state: string, articles: string[], viaArt50: boolean}>}
 */
export function aiActSide(
  obligationIds,
  { classified = true, aiOn = true, scopeOpen = false } = {},
) {
  const ids = [...new Set(obligationIds || [])];
  const cov = extractCoverageFromObligations(ids, []);
  const art50 = ids.some((id) => /^transparency/i.test(id));
  const out = {};
  for (const area of CROSSWALK_AREAS) {
    const base = area.aiAct.map((x) => x.article);
    const viaArt50 = area.key === 'transparency' && art50;
    const carried = Boolean(cov[area.key]?.aiAct) || viaArt50;
    const classifiedState = viaArt50 && scopeOpen ? 'scopeOpen' : carried ? 'applies' : 'na';
    const articles = viaArt50 ? (cov[area.key]?.aiAct ? [...base, '50'] : ['50']) : base;
    out[area.key] = {
      state: !aiOn ? 'unchecked' : !classified ? 'open' : classifiedState,
      articles,
      viaArt50,
    };
  }
  return out;
}
