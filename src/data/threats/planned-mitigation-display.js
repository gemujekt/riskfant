/**
 * @file data/threats/planned-mitigation-display.js
 * @module data/threats/planned-mitigation-display
 *
 * Resolve the visible title of a planned mitigation without changing its
 * persisted snapshot. Built-in and imported catalogue controls are identified
 * by their stable controlId and rendered in the active language. Free text
 * remains exactly as entered by the user.
 */

import { getCurrentLanguage, t, tFor } from '../../core/i18n.js';
import { resolveCatalogPlannedControlId } from './mitigation-identity.js';
import { profileControlIdOf, profileControlTitle } from './profile-control.js';

function firstText(...values) {
  for (const value of values) {
    const text = value == null ? '' : String(value).trim();
    if (text) return text;
  }
  return '';
}

function mitigationObject(value) {
  return typeof value === 'string'
    ? { label: value }
    : value && typeof value === 'object'
      ? value
      : null;
}

function mitigationsForThreat(threat) {
  const raw = threat?.recommendedMitigations || threat?.mit || [];
  // Retired catalogue mitigations (schema 3.0) stay displayable for stored items.
  const retired = Array.isArray(threat?.retiredMitigations) ? threat.retiredMitigations : [];
  const all = Array.isArray(raw) ? [...raw, ...retired] : retired;
  return all.map(mitigationObject).filter(Boolean);
}

function translatedMitigationTitle(mitigation, fallback = '') {
  const labelKey = firstText(mitigation?.labelKey);
  if (labelKey) {
    const translated = t(labelKey);
    if (translated && translated !== labelKey) return translated;
  }
  return firstText(mitigation?.label, mitigation?.title, mitigation?.text, fallback, labelKey);
}

function matchesTextSnapshot(mitigation, snapshotText) {
  const snapshot = firstText(snapshotText);
  if (!snapshot) return false;
  const labelKey = firstText(mitigation?.labelKey);
  const candidates = [
    mitigation?.label,
    mitigation?.title,
    mitigation?.text,
    labelKey,
    labelKey ? tFor(labelKey, 'de') : '',
    labelKey ? tFor(labelKey, 'en') : '',
  ]
    .map(firstText)
    .filter(Boolean);
  return candidates.includes(snapshot);
}

/** i18n text resolver of the identity bridge: active language, DE or EN. */
function resolveCatalogText(labelKey, language) {
  return language ? tFor(labelKey, language) : t(labelKey);
}

/**
 * Stable control ID of a planned catalogue item in the live UI: controlId of
 * the threat, normalised current label (active language, DE, EN) or former
 * label. `''` when the item does not resolve. Read-only.
 *
 * @param {object|null|undefined} threat
 * @param {object|null|undefined} item
 * @returns {string}
 */
export function resolveShippedPlannedControlId(threat, item) {
  if (item?.source !== 'recommended') return '';
  return resolveCatalogPlannedControlId(threat, item, { resolveText: resolveCatalogText });
}

/**
 * Shipped mitigation of a stored item without controlId, resolved by the
 * identity resolver (normalised current label or former label).
 */
function resolvedShippedMitigation(threat, mitigations, item) {
  const controlId = resolveShippedPlannedControlId(threat, item);
  return controlId
    ? mitigations.find((mitigation) => firstText(mitigation?.id) === controlId)
    : undefined;
}

function runtimePresentation(controlId, language, runtime) {
  if (!controlId || typeof runtime?.getControlPresentation !== 'function') return null;
  try {
    const presentation = runtime.getControlPresentation(controlId, language);
    const title = firstText(presentation?.title);
    return title ? { ...presentation, title } : null;
  } catch {
    return null;
  }
}

/**
 * Return a locale-aware display title for a planned mitigation.
 *
 * Resolution order for catalogue recommendations:
 * 1. shipped mitigation with the same stable controlId;
 * 2. verified consultant-control presentation from the active runtime profile;
 * 3. shipped item without controlId matched against its DE/EN snapshot title, then
 *    through the identity resolver (normalised current label, former label,
 *    mitigation-ID resolution);
 * 4. persisted text as a fail-safe fallback.
 *
 * The persisted item is never rewritten.
 *
 * @param {object|null|undefined} threat
 * @param {object|null|undefined} item
 * @param {{ language?: string, runtime?: object|null }} [options]
 * @returns {string}
 */
export function resolvePlannedMitigationDisplayText(threat, item, options = {}) {
  const fallback = firstText(item?.text);
  if (item?.source !== 'recommended')
    return (
      profileControlTitle(
        profileControlIdOf(item),
        firstText(options.language, getCurrentLanguage()),
      ) || fallback
    );

  const controlId = firstText(item?.controlId);
  const mitigations = mitigationsForThreat(threat);
  const shipped = controlId
    ? mitigations.find((mitigation) => firstText(mitigation?.id) === controlId)
    : mitigations.find((mitigation) => matchesTextSnapshot(mitigation, fallback)) ||
      resolvedShippedMitigation(threat, mitigations, item);
  if (shipped) return translatedMitigationTitle(shipped, fallback);

  const language = firstText(options.language, getCurrentLanguage());
  const runtime =
    options.runtime === undefined ? globalThis.__rkfCustomizationRuntime : options.runtime;
  const imported = runtimePresentation(controlId, language, runtime);
  return imported?.title || fallback;
}
