/**
 * @file data/risk-model/i18n.js
 * @module data/risk-model/i18n
 *
 * Registers the descriptor-local texts of the ACTIVE risk model as dynamic
 * i18n keys (DE+EN) in the central i18n system:
 *
 *   rm.axis.<key>.label        axis label ("Eintrittswahrscheinlichkeit")
 *   rm.axis.<key>.tip          axis description for the (i) tooltip
 *   rm.axis.<key>.lvl.<value>  level label ("2 - Möglich")
 *   rm.band.<id>               band label ("Kritisch")
 *   rm.score.label             "Risikohöhe (Eintrittswahrscheinlichkeit × Auswirkung)"
 *
 * Generically rendered markup therefore does not depend on the render time:
 * `applyI18N` translates it like any other text (boot order, language switch).
 * The only sources are the descriptor (label/tooltip with DE+EN, parity
 * enforced by the validator) and global i18n keys (labelKey/tooltipKey),
 * resolved per language at registration time.
 *
 * Idempotent; for the default model with its fixed markup the registration
 * has no effect (that markup uses its fixed keys).
 */

import { registerTranslations, tFor } from '../../core/i18n.js';
import { getActiveRiskModel, resolveBandLabel } from './index.js';
import { scoreFormulaLabel } from './evaluation.js';

let registeredForModelId = null;

function resolveLocalized(node, lang, keyField, mapField) {
  if (node && node[keyField]) {
    const translated = tFor(node[keyField], lang);
    if (translated && translated !== node[keyField]) return translated;
  }
  const map = node && node[mapField];
  if (map && typeof map === 'object') {
    return map[lang] || map.de || map.en || '';
  }
  if (node && typeof node.fallback === 'string') return node.fallback;
  return '';
}

/**
 * Registers (once) all rm.* keys for the active model in DE and EN.
 * Call before the first generic render and when entering step 3.
 */
export function registerRiskModelTranslations() {
  const model = getActiveRiskModel();
  if (registeredForModelId === model.id) return;

  for (const lang of ['de', 'en']) {
    const entries = {};
    for (const axis of model.axes || []) {
      entries[`rm.axis.${axis.key}.label`] =
        resolveLocalized(axis, lang, 'labelKey', 'label') || String(axis.key).toUpperCase();
      const tip = resolveLocalized(axis, lang, 'tooltipKey', 'tooltip');
      if (tip) entries[`rm.axis.${axis.key}.tip`] = tip;
      for (const level of axis.levels || []) {
        entries[`rm.axis.${axis.key}.lvl.${level.value}`] =
          resolveLocalized(level, lang, 'labelKey', 'label') || String(level.value);
      }
    }
    for (const band of model.bands || []) {
      entries[`rm.band.${band.id}`] = resolveBandLabel(band, (key) => tFor(key, lang), lang);
    }
    const formulaOptions = model.aggregation?.type === 'product' ? { long: true } : { short: true };
    entries['rm.score.label'] =
      `${tFor('summary.numberScore', lang) || 'Risk value'} (${scoreFormulaLabel(model, lang, formulaOptions)})`;
    registerTranslations(lang, entries);
  }

  registeredForModelId = model.id;
}
