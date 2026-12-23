// Single entry to the content and logic of the shared modules: dictionaries, catalogues and rules.
// The interface never re-implements catalogue content or assessment rules; it imports them from here.
// Modules may import further shared modules directly when needed (pure data/logic modules only,
// never step renderers that touch the live DOM).
import de from '../../i18n/de.js';
import en from '../../i18n/en.js';
import { UI_V2_MESSAGES } from '../../i18n/ui-v2.js';
import { typesetMessages } from '../../i18n/ui-v2/typography.js';
import {
  registerTranslations,
  setLanguage,
  t as coreT,
  tFor,
  getCurrentLanguage,
} from '../../core/i18n.js';

// Every dictionary passes the typography rule of the interface (ellipsis after a space).
registerTranslations('de', typesetMessages(de));
registerTranslations('en', typesetMessages(en));
// Texts of the interface (src/i18n/ui-v2.js, parity-checked like the other runtime dictionaries).
registerTranslations('de', typesetMessages(UI_V2_MESSAGES.de));
registerTranslations('en', typesetMessages(UI_V2_MESSAGES.en));
// The language is set by lib/lang.js initLanguage() before the shell mounts.

/**
 * Translation of the interface. With a count of exactly one, a singular text wins when the
 * dictionary has one (`<key>One` or `<key>.one`), so no caller can show "1 Einträge" by accident.
 */
export function t(key, params) {
  if (params && Number(params.n) === 1 && typeof key === 'string') {
    for (const k of [`${key}One`, `${key}.one`]) {
      const v = coreT(k, params);
      if (v && v !== k) return v;
    }
  }
  return coreT(key, params);
}

export { tFor, setLanguage, getCurrentLanguage };
export { getState, setState } from '../../core/state.js';

// Threat analysis
export { default as THREAT_CATALOG } from '../../data/threats/catalog.json' with { type: 'json' };
export * as threats from '../../data/threats/index.js';
export * as mitigationClass from '../../data/threats/mitigation-classifications.js';
export { getMitigationInfo } from '../../data/threats/mitigation-info.js';
export * as refEvidence from '../../data/threats/reference-evidence.js';
export * as threatProfiles from '../../data/threats/profiles.js';
export * as riskModel from '../../data/risk-model/index.js';

// DSGVO
export * as gdpr from '../../data/dsgvo/index.js';
export * as gdprObligations from '../../data/dsgvo/obligations.js';
export * as gdprMuss from '../../data/dsgvo/muss-liste.js';
export * as gdprNorm from '../../data/dsgvo/norm-calendar.js';
export { localizeDsgvoArticleRef } from '../../data/dsgvo/article-ref-i18n.js';
export * as gdprScoring from '../../services/scoring.js';
export * as gdprRopa from '../../services/gdpr-ropa.js';
export * as crosswalk from '../../data/crosswalk/aiact-dsgvo.js';
export { dsfaBannerModel, dsfaMethodModel } from '../../steps/dsfa-presentation.js';

// EU AI Act
export * as euEngine from '../../services/flowchart-engine.js';
export * as euRuntime from '../../core/eu-ai-act-runtime.js';
export { OBLIGATIONS_CATALOG } from '../../data/eu-ai-act/obligations.js';
export * as euNorm from '../../data/eu-ai-act/norm-calendar.js';
export * as euFria from '../../data/eu-ai-act/fria.js';
export * as euArticles from '../../data/eu-ai-act/article-info.js';
export * as euPathLabels from '../../data/eu-ai-act/decision-path-labels.js';
export * as euStatusNotes from '../../data/eu-ai-act/status-note-keys.js';
export * as euLocale from '../../data/eu-ai-act/locale-apply.js';
export * as dora from '../../data/crosswalk/aiact-dora.js';
