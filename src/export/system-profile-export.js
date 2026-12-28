// Guided system profile in table exports: the profile in words, its recommendation counts and the
// recommendation per threat, in the export language. Pure: the caller passes the stored profile,
// the catalogue and a translator.
import {
  PROFILE_AXES,
  RECOMMENDATION_AXES,
  deriveStep1Fields,
  hasProfileSelection,
  normalizeSystemProfile,
  recommendationCounts,
  recommendationFor,
} from '../threat-profiles/system-profile-model.js';
import { isShippedThreat, stableIdOf } from '../threat-profiles/threat-recommendation.js';

/**
 * View of the stored profile, or null without an answered profile.
 * @param {object} raw project.systemProfile
 * @param {object} catalog active catalogue (retired threats are not counted)
 * @param {{ lang: 'de'|'en', translate: (key: string) => string }} options
 */
export function systemProfileExportView(raw, catalog, { lang = 'de', translate } = {}) {
  const profile = normalizeSystemProfile(raw);
  if (!profile || !hasProfileSelection(profile)) return null;
  const tr = (key, fallback, params) => {
    const value = typeof translate === 'function' ? translate(key, params) : '';
    return value && value !== key ? value : fallback;
  };
  const optionLabel = (axis, id) => tr(`systemProfile.${axis}.${id}`, id);
  const threats = (catalog?.threats || []).filter((threat) => threat?.status !== 'retired');
  const ids = threats.filter(isShippedThreat).map(stableIdOf);
  return {
    lang: lang === 'en' ? 'en' : 'de',
    profile,
    labels: RECOMMENDATION_AXES.flatMap((axis) =>
      (profile[axis] || []).map((id) => optionLabel(axis, id)),
    ),
    counts: recommendationCounts(ids, profile),
    withRecommendation: new Set(ids),
    withoutRecommendation: threats.length - ids.length,
    optionLabel,
    axisLabel: (axis) => tr(`systemProfile.s.${axis}`, axis),
    text: (key, params) => tr(`systemProfile.export.${key}`, key, params),
  };
}

/** "34 empfohlen, 42 optional, 2 laut Profil nicht relevant" in the export language. */
export function systemProfileCountsText(view) {
  const counts = view.text('counts', view.counts);
  return view.withoutRecommendation
    ? `${counts}, ${view.text('countsNone', { n: view.withoutRecommendation })}`
    : counts;
}

/** Recommendation of one catalogue threat ({ raw, label, reason }) or null without one. */
export function systemProfileDecision(stableId, view) {
  if (!view?.withRecommendation.has(stableId)) return null;
  const rec = recommendationFor(stableId, view.profile);
  const raising = [
    ...new Set(
      rec.reasons
        .filter((r) => r.level === 'recommended')
        .map((r) => view.optionLabel(r.axis, r.option)),
    ),
  ];
  const parts = [];
  if (raising.length) parts.push(view.text('because', { reasons: raising.join(', ') }));
  if (rec.higherSeverity) parts.push(view.text('higherSeverity'));
  return { raw: rec.level, label: view.text(rec.level), reason: parts.join('. ') };
}

/**
 * Report rows of the profile ([label, value] in the export language): the five answers in words,
 * the origin and the effect on the threat selection as figures. With several deployment phases the
 * latest one applies, as for the derived field.
 */
export function systemProfileReportRows(view) {
  if (!view) return [];
  const answer = (axis) => {
    const ids = view.profile[axis] || [];
    if (!ids.length) return view.text('unanswered');
    const labels = ids.map((id) => view.optionLabel(axis, id)).join(', ');
    if (axis !== 'phase' || ids.length < 2) return labels;
    const latest = deriveStep1Fields(view.profile).deploymentPhase;
    return `${labels}. ${view.text('phaseLatest', { phase: view.optionLabel('phase', latest) })}`;
  };
  return [
    ...PROFILE_AXES.map((axis) => [view.axisLabel(axis), answer(axis)]),
    [view.text('origin'), view.text('originUser')],
    [view.text('effect'), systemProfileCountsText(view)],
  ];
}
