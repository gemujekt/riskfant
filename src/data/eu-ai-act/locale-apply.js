/**
 * @file data/eu-ai-act/locale-apply.js
 * @module data/eu-ai-act/locale-apply
 * @description Runtime locale mutation for EU AI Act questionnaire + obligations.
 *
 * STRATEGY
 * ────────
 * Wizard renderers read the plain fields `title`, `subtitle`, `hint`, `options[].label`,
 * `options[].description` on question objects and `title`, `summary`, `requirements[].text`,
 * `sections[].title`, `sections[].requirements[].text` on obligation objects. They need no
 * knowledge of i18n.
 *
 * Instead of translating at render time, the data objects are pre-translated
 * in place. applyEuAiActLocale(lang) overwrites these fields with the target
 * locale's strings. On first call we snapshot the original English values so
 * that switching back to 'en' restores the canonical source text.
 *
 * After a language switch the caller re-renders (e.g.
 * src/ui-v2/modules/kivo/runtime.js) so the DOM reflects the mutated data.
 *
 * Adding a new locale = add a translations-<lang>.js file exporting the same
 * shape as translations-de.js and register it here.
 */

import { rc as QUESTIONS } from './questions.js';
import { OBLIGATIONS_CATALOG as OBLIGATIONS } from './obligations.js';
import { getEuAiActHighRiskGuidanceBundle } from './high-risk-content.js';
import { TRANSLATIONS_DE } from './translations-de.js';
import { EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID } from './requirement-translations-de.js';

/**
 * Registered translation bundles. Key = language code, value = bundle.
 * Add new locales here as they become available.
 */
const LOCALES = {
  de: TRANSLATIONS_DE,
};

function localizedRequirementText(requirement, lang, englishFallback) {
  if (lang === 'de') {
    return EU_AI_ACT_REQUIREMENTS_DE_BY_CONTROL_ID[requirement?.controlId] || englishFallback;
  }
  return englishFallback;
}

/**
 * Snapshot of original English values, captured once. Keyed identically to
 * the source objects so we can restore on lang='en'.
 * @type {{questions: Object, obligations: Object} | null}
 */
let _snapshot = null;

function _snapshotOnce() {
  if (_snapshot) return;
  _snapshot = { questions: {}, obligations: {} };

  for (const qId in QUESTIONS) {
    const q = QUESTIONS[qId];
    const qs = {
      sectionLabel: q.sectionLabel,
      title: q.title,
      subtitle: q.subtitle,
      hint: q.hint,
      options: (q.options || []).map((o) => ({
        label: o.label,
        description: o.description,
        example: o.example,
      })),
    };
    _snapshot.questions[qId] = qs;
  }

  for (const oId in OBLIGATIONS) {
    const o = OBLIGATIONS[oId];
    const os = {
      title: o.title,
      summary: o.summary,
      requirements: (o.requirements || []).map((r) => r.text),
      sections: (o.sections || []).map((sec) => ({
        title: sec.title,
        requirements: (sec.requirements || []).map((r) => r.text),
      })),
    };
    _snapshot.obligations[oId] = os;
  }
}

function mergeQuestionTranslation(base, overlay) {
  if (!base) return overlay || null;
  if (!overlay) return base;
  const mergedOptions = { ...(base.options || {}) };
  for (const [key, overlayOption] of Object.entries(overlay.options || {})) {
    mergedOptions[key] = {
      ...(base.options?.[key] || {}),
      ...overlayOption,
    };
  }
  return {
    ...base,
    ...overlay,
    options: mergedOptions,
  };
}

function applyOptionalTextField(target, field, translated, snapshot) {
  if (translated && Object.prototype.hasOwnProperty.call(translated, field)) {
    target[field] = translated[field];
    return;
  }
  if (snapshot && typeof snapshot[field] !== 'undefined') {
    target[field] = snapshot[field];
    return;
  }
  delete target[field];
}

function getMergedQuestionTranslation(qId, lang) {
  const bundle = LOCALES[lang] || null;
  const guidanceBundle = getEuAiActHighRiskGuidanceBundle(lang);
  const baseTr = (bundle && bundle.questions && bundle.questions[qId]) || null;
  const guidanceTr =
    (guidanceBundle && guidanceBundle.questions && guidanceBundle.questions[qId]) || null;
  return mergeQuestionTranslation(baseTr, guidanceTr);
}

function getQuestionOptionSnapshot(question, snap, value) {
  const index = (question?.options || []).findIndex((opt) => opt.value === value);
  if (index < 0) return { index: -1, snapshot: null };
  return { index, snapshot: snap?.options?.[index] || null };
}

function normalizedLabel(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

/**
 * Return a localized read-only question view without mutating the runtime catalog.
 * This is used by exports, which must honor the requested report language even
 * when a saved decision path contains labels captured in another language.
 *
 * @param {string} qId
 * @param {string} [lang='en']
 * @returns {object|null}
 */
export function getEuAiActLocalizedQuestion(qId, lang = 'en') {
  _snapshotOnce();
  const question = QUESTIONS[qId];
  const snap = _snapshot.questions[qId] || null;
  if (!question && !snap) return null;

  const tr = getMergedQuestionTranslation(qId, lang);
  const options = (question?.options || []).map((opt, index) => {
    const snapOpt = snap?.options?.[index] || {};
    const trOpt = tr?.options
      ? (opt.value && tr.options[opt.value]) || tr.options[index] || null
      : null;
    return {
      ...opt,
      label: (trOpt && trOpt.label) || snapOpt.label || opt.label || opt.value,
      description:
        trOpt && Object.prototype.hasOwnProperty.call(trOpt, 'description')
          ? trOpt.description
          : (snapOpt.description ?? opt.description),
      example:
        trOpt && Object.prototype.hasOwnProperty.call(trOpt, 'example')
          ? trOpt.example
          : (snapOpt.example ?? opt.example),
    };
  });

  return {
    ...(question || {}),
    sectionLabel: tr?.sectionLabel || snap?.sectionLabel || question?.sectionLabel,
    title: tr?.title || snap?.title || question?.title,
    subtitle: tr?.subtitle || snap?.subtitle || question?.subtitle,
    hint: tr?.hint || snap?.hint || question?.hint,
    options,
  };
}

/**
 * Localize a question field for a specific export language.
 *
 * @param {string} qId
 * @param {string} field
 * @param {string} [lang='en']
 * @param {string} [fallback='']
 * @returns {string}
 */
export function getEuAiActLocalizedQuestionField(qId, field, lang = 'en', fallback = '') {
  const localized = getEuAiActLocalizedQuestion(qId, lang);
  return localized?.[field] || fallback || '';
}

/**
 * Return a localized read-only obligation view for a specific export language,
 * sourced from the captured English snapshot + the requested locale overlay,
 * WITHOUT depending on the in-place mutation `applyEuAiActLocale` applies to the
 * runtime catalog. This lets exports honor the report language even when the UI
 * language has mutated `OBLIGATIONS_CATALOG[id].title` to a different language.
 *
 * Includes `requirements` (flat array) and `sections` (array of
 * {title, requirements}) alongside title/summary so that per-item requirement
 * text in exports can be resolved the same snapshot-safe way - matching what
 * `applyEuAiActLocale` computes per obligation, without mutating the live
 * catalog. Callers needing per-item text should read `requirements[step]`
 * or `sections[sectionIndex].requirements[step]` from the returned object
 * instead of falling back to the (possibly stale-language) live obligation.
 *
 * @param {string} oId
 * @param {string} [lang='en']
 * @returns {object|null}
 */
export function getEuAiActLocalizedObligation(oId, lang = 'en') {
  _snapshotOnce();
  const snap = _snapshot.obligations[oId] || null;
  if (!snap) return null;
  const bundle = LOCALES[lang] || null;
  const tr = (bundle && bundle.obligations && bundle.obligations[oId]) || null;
  return {
    title: (tr && tr.title) || snap.title,
    summary: (tr && tr.summary) || snap.summary,
    requirements: (snap.requirements || []).map((text, i) =>
      localizedRequirementText(OBLIGATIONS[oId]?.requirements?.[i], lang, text),
    ),
    sections: (snap.sections || []).map((sec, i) => {
      const trSec = tr?.sections?.[i] || null;
      return {
        title: (trSec && trSec.title) || sec.title,
        requirements: (sec.requirements || []).map((text, j) =>
          localizedRequirementText(OBLIGATIONS[oId]?.sections?.[i]?.requirements?.[j], lang, text),
        ),
      };
    }),
  };
}

/**
 * Localize an obligation field (e.g. 'title', 'summary') for a specific export
 * language. Falls back to the English snapshot, then the caller fallback.
 *
 * @param {string} oId
 * @param {string} field
 * @param {string} [lang='en']
 * @param {string} [fallback='']
 * @returns {string}
 */
export function getEuAiActLocalizedObligationField(oId, field, lang = 'en', fallback = '') {
  const localized = getEuAiActLocalizedObligation(oId, lang);
  return (localized && localized[field]) || fallback || '';
}

/**
 * Localize an option field for a specific export language.
 *
 * @param {string} qId
 * @param {string} value
 * @param {string} field
 * @param {string} [lang='en']
 * @param {string} [fallback='']
 * @returns {string}
 */
export function getEuAiActLocalizedOptionField(qId, value, field, lang = 'en', fallback = '') {
  const localized = getEuAiActLocalizedQuestion(qId, lang);
  const option = localized?.options?.find((opt) => opt.value === value);
  return option?.[field] || fallback || '';
}

/**
 * Resolve a saved option label back to the stable option value.
 *
 * @param {string} qId
 * @param {string} label
 * @returns {string}
 */
export function findEuAiActOptionValueByLabel(qId, label) {
  _snapshotOnce();
  const target = normalizedLabel(label);
  if (!target) return '';

  const question = QUESTIONS[qId];
  const snap = _snapshot.questions[qId] || null;
  if (!question && !snap) return '';

  for (const option of question?.options || []) {
    const { index, snapshot } = getQuestionOptionSnapshot(question, snap, option.value);
    const labels = [
      option.label,
      snapshot?.label,
      getEuAiActLocalizedOptionField(qId, option.value, 'label', 'de'),
      getEuAiActLocalizedOptionField(qId, option.value, 'label', 'en'),
      index >= 0 ? String(option.value) : '',
    ].filter(Boolean);
    if (labels.some((item) => normalizedLabel(item) === target)) return option.value;
  }

  return '';
}

/**
 * Apply the given locale to the EU AI Act data. Mutates field values in place.
 * Missing translations fall back to the English snapshot (never to the key).
 *
 * @param {string} lang - Language code ('de', 'en')
 */
export function applyEuAiActLocale(lang) {
  _snapshotOnce();

  const bundle = LOCALES[lang] || null;
  const guidanceBundle = getEuAiActHighRiskGuidanceBundle(lang);

  // ── Questions ──
  for (const qId in QUESTIONS) {
    const q = QUESTIONS[qId];
    const snap = _snapshot.questions[qId];
    const baseTr = (bundle && bundle.questions && bundle.questions[qId]) || null;
    const guidanceTr =
      (guidanceBundle && guidanceBundle.questions && guidanceBundle.questions[qId]) || null;
    const tr = mergeQuestionTranslation(baseTr, guidanceTr);

    q.sectionLabel = (tr && tr.sectionLabel) || snap.sectionLabel;
    q.title = (tr && tr.title) || snap.title;
    q.subtitle = (tr && tr.subtitle) || snap.subtitle;
    q.hint = (tr && tr.hint) || snap.hint;

    if (q.options && snap.options) {
      q.options.forEach((opt, i) => {
        const snapOpt = snap.options[i];
        if (!snapOpt) return;
        // Translation lookup: prefer by option value, fall back to index
        let trOpt = null;
        if (tr && tr.options) {
          trOpt = (opt.value && tr.options[opt.value]) || tr.options[i] || null;
        }
        opt.label = (trOpt && trOpt.label) || snapOpt.label;
        // Optional guidance fields can be introduced by translations even
        // when the canonical English catalog has no corresponding source text.
        applyOptionalTextField(opt, 'description', trOpt, snapOpt);
        applyOptionalTextField(opt, 'example', trOpt, snapOpt);
      });
    }
  }

  // ── Obligations ──
  for (const oId in OBLIGATIONS) {
    const o = OBLIGATIONS[oId];
    const snap = _snapshot.obligations[oId];
    const tr = (bundle && bundle.obligations && bundle.obligations[oId]) || null;

    o.title = (tr && tr.title) || snap.title;
    o.summary = (tr && tr.summary) || snap.summary;

    if (o.requirements && snap.requirements) {
      o.requirements.forEach((req, i) => {
        req.text = localizedRequirementText(req, lang, snap.requirements[i]);
      });
    }

    if (o.sections && snap.sections) {
      o.sections.forEach((sec, i) => {
        const snapSec = snap.sections[i];
        if (!snapSec) return;
        const trSec = tr && tr.sections ? tr.sections[i] : null;
        sec.title = (trSec && trSec.title) || snapSec.title;
        if (sec.requirements && snapSec.requirements) {
          sec.requirements.forEach((req, j) => {
            req.text = localizedRequirementText(req, lang, snapSec.requirements[j]);
          });
        }
      });
    }
  }
}

// Also exposed on window for callers outside the module graph.
if (typeof window !== 'undefined') {
  window.applyEuAiActLocale = applyEuAiActLocale;
}
