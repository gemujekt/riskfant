/**
 * @file steps/step2-renderer.js
 * @module steps/step2-renderer
 * @description
 * Renderer for the modular threat catalogue.
 *
 * Emits the row DOM that the rest of Step 2 relies on:
 *
 *   • the CSS selectors (`.threat-row`, `.threat-hdr`, `.panel`,
 *     `.shared-panel`, `.score-box`, `.map-tag-*`, `.phase-badge`, …);
 *   • the controller in `step2-threats.js`, which wires up per-row listeners
 *     via these hooks (`.rel-btn`, `.panel select`, `.comment-section
 *     textarea`, …);
 *   • delegated data-action / data-on-change / data-on-input /
 *     data-on-keydown attributes routed by `core/event-delegation.js` instead
 *     of inline on* handlers, with Threat action names such as
 *     `toggleThreatRow`, `setThreatRelevance` and `copyThreatDeepLink`;
 *   • stable element IDs (`tr{id}`, `b-sc-{id}`, `n-sc-{id}`,
 *     `b-lbl-{id}`, `n-lbl-{id}`, `rec-mit-{id}`, `planned-section-{id}`,
 *     `planned-chips-{id}`, `planned-input-{id}`).
 *
 * This module is the default source for Step-2 base-threat DOM.
 * `index.html` ships an empty `#threat-list`; rows are materialised from
 * the modular catalogue during `step2-threats.enter()`.
 *
 * Texts are rendered using `t()` for the currently active locale AND attached
 * via `data-i18n` attributes so that `applyI18N()` re-translates the subtree
 * whenever the user switches languages.
 */

import {
  displayPhaseLabel,
  getCatalog,
  getGroup,
  getPhase,
  getFramework,
  listFrameworks,
  listThreatReferenceEvidence,
  frameworkLabel,
  normalizeThreatReferenceMappings,
  normalizePhaseId,
  listActiveThreatRelations,
} from '../data/threats/index.js';
import { frameworkTagIdentifier, groupFrameworkTags } from '../components/threat-framework-tags.js';
import { getMitigationInfo } from '../data/threats/mitigation-info.js';
import { threatRelationRationale } from '../data/threats/relation-rationales.js';
import {
  getActiveRiskModel,
  getRiskBands,
  getScoreBounds,
  hasThresholdBands,
  resolveBandLabel,
} from '../data/risk-model/index.js';
import { usesClassicMarkup, scoreFormulaLabel } from '../data/risk-model/evaluation.js';
import {
  panelStatusChipHTML,
  panelStatusChipId,
  panelStatusFooterHTML,
} from './step2-assessment-status.js';
import { registerRiskModelTranslations } from '../data/risk-model/i18n.js';
import {
  filterThreatsByActiveProfile,
  isThreatVisibleByActiveProfile,
} from '../core/threat-profile-selection.js';
import { getCurrentLanguage, hasTranslation, registerTranslations, t } from '../core/i18n.js';
import deTranslations from '../i18n/de.js';
import enTranslations from '../i18n/en.js';
import { getState } from '../core/state.js';
import { isDoraFinancialContext } from '../data/crosswalk/aiact-dora.js';
import { formatThreatReferenceDate } from '../components/threat-reference-evidence-ui.js';
import { emptyWord, rangeWords } from '../utils/display-words.js';

// ─── Risk-Input V2 seam (flag-gated) ──────────────────────────────────────
// Alternative segmented Step-2 risk input. The constant is DCE-substituted by
// Vite (`__RKF_RISK_INPUT_V2__`); the typeof guard keeps plain-Node unit tests
// (which never define it) on the classic <select> path. The alternative renderer is
// shared via `globalThis.__rkfRiskInputV2Renderer` (set by its module in
// installRiskInputV2), NOT a module-level variable: that module is a separate
// dynamic-import chunk and can receive its own copy of this module's state, so a
// module-scoped setter would write a different instance than renderBody reads.
// A global is the single source that survives the static/dynamic chunk boundary.
// Where RISK_INPUT_V2 folds to false, the whole seam (and the globalThis read)
// is removed from the bundle.

// ─── Small HTML helpers ───────────────────────────────────────────────────────

let threatCatalogueTranslationsReady = false;

function isThreatProfileLabBuild() {
  return false;
}

function ensureThreatCatalogueTranslations() {
  if (
    threatCatalogueTranslationsReady &&
    hasTranslation('threat.T-001.name', 'de') &&
    hasTranslation('threat.T-001.name', 'en')
  ) {
    return;
  }

  try {
    if (!hasTranslation('threat.T-001.name', 'de')) {
      registerTranslations('de', deTranslations);
    }
    if (!hasTranslation('threat.T-001.name', 'en')) {
      registerTranslations('en', enTranslations);
    }
    threatCatalogueTranslationsReady = true;
  } catch (err) {
    console.warn('[step2-renderer] Could not register threat catalogue translations:', err);
  }
}

/**
 * HTML-escape a string for safe insertion as text content or attribute value.
 * Covers the five characters defined by the HTML5 spec as "must escape".
 * @param {string|number|null|undefined} s
 * @returns {string}
 */
function esc(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * The number of a threat for ids and data attributes of its row. Only a whole number reaches the
 * markup, so the row stays safe whatever an imported file holds in this field.
 * @param {{number?: unknown}} threat
 * @returns {number|''}
 */
function rowNumber(threat) {
  const number = Number(threat?.number);
  return Number.isInteger(number) && number > 0 ? number : '';
}

/**
 * Resolve an i18n key with a fallback string if the key is missing.
 * Returns the fallback when the lookup returns the key itself (miss) or null.
 * @param {string} key
 * @param {string} fallback
 * @returns {string}
 */
function tf(key, fallback) {
  const v = t(key);
  if (v == null || v === key) return fallback;
  return v;
}

const INFO_DIALOG_TITLES = Object.freeze({
  'risk.protectionNeed': {
    key: 'threat.panel.protectionLevel',
    fallback: 'Protection Need',
  },
  'risk.likelihood': { key: 'lto.label', fallback: 'Likelihood to Occur' },
  'risk.exploitability': { key: 'vf.label', fallback: 'Exploitability' },
  'risk.impact': { key: 'rm.axis.impact.label', fallback: 'Impact' },
  'risk.inherent': { key: 'threat.panel.inherent', fallback: 'Inherent Risk (Before)' },
  'risk.residual': { key: 'threat.panel.residual', fallback: 'Residual Risk (After)' },
});

function helpTip(text, i18nKey, guidanceId = '', guidanceKey = '', title = '', titleKey = '') {
  const helpAria = tf('infoUi.helpAria', 'Show help information');
  const i18nAttrs = i18nKey
    ? ` data-i18n-attrs='{"data-tip":"${esc(i18nKey)}","aria-label":"infoUi.helpAria"}'`
    : ' data-i18n-attrs=\'{"aria-label":"infoUi.helpAria"}\'';
  const guidanceAttrs = guidanceId
    ? ` data-rkf-guidance-id="${esc(guidanceId)}" data-rkf-guidance-key="${esc(guidanceKey)}"`
    : '';
  const titleMeta = INFO_DIALOG_TITLES[guidanceId] || {};
  const resolvedTitle = title || titleMeta.fallback || tf('infoUi.dialogTitle', 'Information');
  const resolvedTitleKey = titleKey || titleMeta.key || '';
  const titleAttrs =
    ` data-info-title="${esc(resolvedTitle)}"` +
    (resolvedTitleKey ? ` data-info-title-key="${esc(resolvedTitleKey)}"` : '');
  return `<button type="button" class="tooltip-icon rkf-info-trigger" data-action="showInfoDialog" data-tip="${esc(text)}" aria-label="${esc(helpAria)}"${titleAttrs}${guidanceAttrs}${i18nAttrs}>i</button>`;
}

function riskGuidance(helpId, i18nKey, fallback) {
  const bundled = tf(i18nKey, fallback);
  const runtime = globalThis.__rkfCustomizationRuntime;
  const customized = runtime?.hasGuidanceOverride?.(helpId) === true;
  return {
    id: helpId,
    key: i18nKey,
    i18nKey: customized ? '' : i18nKey,
    text: runtime?.resolveGuidance?.(helpId, getCurrentLanguage(), bundled) || bundled,
  };
}

function firstText(...values) {
  for (const value of values) {
    const s = value == null ? '' : String(value).trim();
    if (s) return s;
  }
  return '';
}

function looksLikeI18nKey(value) {
  return /^[a-z][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)+$/.test(firstText(value));
}

/**
 * Resolve catalogue-owned text. Built-in catalogue rows use i18n keys; custom
 * imported catalogues may only provide literal text. When the key is not known
 * to i18n we render the literal and intentionally omit data-i18n so language
 * switching does not replace custom text with an unresolved key string.
 */
function catalogText(key, fallbacks = [], ultimateFallback = '') {
  const candidateKeys = [key, ...fallbacks]
    .map(firstText)
    .filter((value, idx, arr) => value && looksLikeI18nKey(value) && arr.indexOf(value) === idx);

  for (const cleanKey of candidateKeys) {
    const translated = t(cleanKey);
    if (translated && translated !== cleanKey) {
      return { text: translated, key: cleanKey };
    }
  }

  return {
    text: firstText(
      ...fallbacks.filter((value) => !looksLikeI18nKey(value)),
      ultimateFallback,
      firstText(key),
    ),
    key: '',
  };
}

function textSpan(resolved, className = '') {
  const text = resolved?.text ?? '';
  const key = resolved?.key ?? '';
  const cls = className ? ` class="${esc(className)}"` : '';
  return key
    ? `<span${cls} data-i18n="${esc(key)}">${esc(text)}</span>`
    : `<span${cls}>${esc(text)}</span>`;
}

function chevronRightSvg(className = 'eu2-svg-icon-chevron threat-svg-icon-chevron') {
  return `<svg class="${esc(className)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 18 6-6-6-6"></path></svg>`;
}

function i18nAttr(resolved) {
  return resolved?.key ? ` data-i18n="${esc(resolved.key)}"` : '';
}

function fallbackPhaseCss(phase) {
  const normalizedId = normalizePhaseId(phase);
  const phaseMeta = getPhase(normalizedId);
  if (phaseMeta) return phaseMeta.cssClass;
  const text = String(phase || '').toLowerCase();
  if (text.includes('supply') || text.includes('liefer')) return 'phase-SC';
  if (text.includes('develop') || text.includes('entwicklung')) return 'phase-DEV';
  return 'phase-PROD';
}

function referenceMappings(threat) {
  return normalizeThreatReferenceMappings(threat).mappings;
}

// ─── Per-section builders ─────────────────────────────────────────────────────

/**
 * Build the clickable header bar (id/name/phase badge/2 risk pills/link/chevron).
 */
function renderHeader(threat) {
  const id = rowNumber(threat);
  const phaseId = normalizePhaseId(threat.phaseId || threat.phase || threat.phaseLabel);
  const phase = getPhase(phaseId);
  const phaseCss = phase ? phase.cssClass : fallbackPhaseCss(threat.phase);
  const phaseResolved = phase
    ? {
        text: displayPhaseLabel([phaseId, threat.phaseLabel, threat.phase], t, 'production'),
        key: phase.labelKey,
      }
    : {
        text: displayPhaseLabel([threat.phaseLabel, threat.phase, threat.phaseId], t, 'Custom'),
        key: '',
      };
  const nameResolved = catalogText(threat.nameKey, [threat.name, threat.title], threat.nameKey);
  const badge = threat.custom
    ? `<span class="custom-badge" data-i18n="catalog.custom">${esc(tf('catalog.custom', 'Custom'))}</span>`
    : `<span class="base-badge" data-i18n="catalog.base">${esc(tf('catalog.base', 'Base'))}</span>`;

  // Until the relevance decision is made there is no risk assessment yet.
  // The Step-2 controller replaces these neutral labels with concrete
  // I/R scores only after the user marks the threat as relevant.
  const notEvaluatedLabel = tf('risk.notEvaluated', 'Not evaluated');

  // data-i18n is left off the pre-composed pills (they need numeric parts
  // that applyI18N can't produce). The Step-2 controller updates them by id.
  //
  // Keyboard parity for the big-click-area header:
  // `.threat-hdr` deliberately does NOT get an interactive ARIA role - it
  // already wraps a real `<button class="threat-chevron">`, and
  // A test pins a regression guard against
  // exactly that combination (a "button" role together with the literal
  // "threat-hdr" class) precisely because nesting interactive content inside
  // a generic-button-role container is invalid ARIA. Instead the header
  // becomes a plain focusable tab stop (`tabindex="0"`) with its own
  // Enter/Space toggle via the same `toggleThreatRowKeyboard` handler the
  // chevron already uses. This is safe against double-activation: the shared
  // bubbling `data-on-keydown` delegation (event-delegation.js) stops at the
  // FIRST ancestor carrying the attribute, so a keydown while focus is on the
  // nested chevron button dispatches from the button and never reaches
  // `.threat-hdr`. It is also safe against accidentally swallowing keystrokes
  // in the expanded body panels (justification textareas, selects, ...):
  // those live in `renderBody()`, a *sibling* of `.threat-hdr` inside
  // `.threat-row`, not a descendant of it, so their keydown events never
  // bubble through this handler. `aria-expanded` is kept in sync by the existing
  // `setThreatRowExpanded()` (`querySelectorAll('.threat-hdr, .threat-chevron')`).
  // Not applied to the threat-profile-selection build - that flow ships its own
  // bespoke keyboard navigation (see `rowTabStop` above) and intentionally
  // strips generic per-row tab stops.
  const headerKeyboardToggle = isThreatProfileLabBuild()
    ? ''
    : ' tabindex="0" data-on-keydown="toggleThreatRowKeyboard" aria-expanded="false"';
  return `
  <div class="threat-hdr" data-action="toggleThreatRow" data-id="${id}"${headerKeyboardToggle}>
    <span class="threat-id">#${id}</span>
    <span class="threat-name">${textSpan(nameResolved, 'threat-name-text')} ${badge}</span>
    <span class="threat-meta-grid">
      <span class="phase-badge ${esc(phaseCss)}"${i18nAttr(phaseResolved)}>${esc(phaseResolved.text)}</span>
      <span class="risk-pill r-none" id="b-pill-${id}">${esc(notEvaluatedLabel)}</span>
      <span class="risk-pill r-none" id="n-pill-${id}" hidden>${esc(notEvaluatedLabel)}</span>
    </span>
    <button type="button" class="chevron threat-chevron" data-action="toggleThreatRow" data-id="${id}"
            data-on-keydown="toggleThreatRowKeyboard"
            title="${esc(tf('common.toggleDetails', 'Toggle details'))}"
            aria-label="${esc(tf('common.toggleDetails', 'Toggle details'))}"
            aria-expanded="false">${chevronRightSvg()}</button>
  </div>`;
}

/**
 * Build the relevance prompt + Yes/No buttons row.
 */
function renderRelevanceBar(threatId) {
  // Delegated data-action instead of an inline onclick.
  // The two arguments (threatId, isRelevant) are carried by data-id and
  // data-rel="true"/"false", and the `setThreatRelevance` handler reads both
  // attributes. `data-relevant` is kept
  // as well because existing CSS selectors already use it for the Yes/No visual
  // state (`.rel-btn[data-relevant="true"].active { … }`).
  return `
    <div class="rel-bar">
      <span data-i18n="threat.relevantPrompt">Is this threat relevant to the system?</span>
      <button type="button" class="rel-btn" data-relevant="true"  data-action="setThreatRelevance" data-id="${threatId}" data-rel="true" aria-pressed="false" data-i18n="threat.relYes">Yes</button>
      <button type="button" class="rel-btn" data-relevant="false" data-action="setThreatRelevance" data-id="${threatId}" data-rel="false" aria-pressed="false" data-i18n="threat.relNo">No</button>
    </div>`;
}

/**
 * Empty first option of every Step-2 level select: a new or unassessed
 * threat shows no preselected level. Selecting it again clears the axis
 * (the setters write `null`).
 */
function emptyLevelOption() {
  return `<option value="" selected data-i18n="threat.assessment.selectLevel">${esc(tf('threat.assessment.selectLevel', 'Select level'))}</option>`;
}

/**
 * Build the shared Protection-Level (S) panel.
 */
function renderSharedPanel(threatId) {
  // Delegated data-on-change instead of an inline onchange.
  // `setSF(threatId, el.value)` is reconstructed by the
  // `setThreatProtectionLevel` handler from data-id + the native `el.value`
  // of the <select>.
  const protectionHelp = riskGuidance(
    'risk.protectionNeed',
    'threat.protectionTooltip',
    'S0 Public | S1 Internal | S2 Confidential | S3 Strictly Confidential',
  );
  return `
    <div class="shared-panel">
      <div class="panel-title"><span data-i18n="threat.panel.protectionLevel">Protection Need</span> <span class="tooltip-wrap">${helpTip(protectionHelp.text, protectionHelp.i18nKey, protectionHelp.id, protectionHelp.key)}</span></div>
      <div class="field-row">
        <span class="lbl2" data-i18n="threat.panel.protectionLevelShort">Protection Need (S)</span>
        <select data-field="s" data-on-change="setThreatProtectionLevel" data-id="${threatId}">
          ${emptyLevelOption()}
          <option value="0" data-i18n="protection.s0">${esc(tf('protection.s0', 'S0 - Low / Public (0)'))}</option>
          <option value="1" data-i18n="protection.s1">${esc(tf('protection.s1', 'S1 - Medium / Internal (1)'))}</option>
          <option value="2" data-i18n="protection.s2">${esc(tf('protection.s2', 'S2 - High / Confidential (2)'))}</option>
          <option value="3" data-i18n="protection.s3">${esc(tf('protection.s3', 'S3 - Critical / Strictly Confidential (3)'))}</option>
        </select>
      </div>
    </div>`;
}

/**
 * Build one of the two risk panels (inherent / residual).
 * @param {number} threatId
 * @param {'brutto'|'netto'} fKey  - Stored state key (brutto=inherent, netto=residual)
 * @param {'inherent'|'residual'} panelType
 */
function renderRiskPanel(threatId, fKey, panelType) {
  const titleKey = panelType === 'inherent' ? 'threat.panel.inherent' : 'threat.panel.residual';
  const titleFallback =
    panelType === 'inherent' ? 'Inherent Risk (Before)' : 'Residual Risk (After)';
  const tooltip =
    panelType === 'inherent'
      ? 'Risk before applying mitigations'
      : 'Risk after applying planned mitigations';

  const scoreIdPrefix = panelType === 'inherent' ? 'b' : 'n';
  const ltoShort = tf('risk.axis.likelihoodShort', 'LTO');
  const vfShort = tf('risk.axis.exploitabilityShort', 'VF');
  const ltoHelp = riskGuidance(
    'risk.likelihood',
    'lto.tooltip',
    'Likelihood to Occur: (0=unlikely, 4=very high)',
  );
  const vfHelp = riskGuidance(
    'risk.exploitability',
    'vf.tooltip',
    'Vulnerability Factor: How exploitable? (0=not, 4=very high)',
  );

  // Delegated data-on-change instead of an inline onchange.
  // The handler arguments (threatId, fKey, field, value) come from data-id +
  // data-f-key + data-field + the native el.value. `data-field`
  // ("lto" / "vf") is shared with step2-threats.js query selectors, so one
  // attribute serves both the delegation dispatch and the DOM walk. The
  // emitted action name is `setThreatRiskFactor`.
  const panelTipKey =
    panelType === 'inherent' ? 'risk.riskBeforeMitigations' : 'risk.riskAfterMitigations';
  const panelHelp = riskGuidance(
    panelType === 'inherent' ? 'risk.inherent' : 'risk.residual',
    panelTipKey,
    tooltip,
  );
  // No preselection and no initial score. The empty option is the
  // "not assessed" state; score, band and status chip are set from the store
  // by step2-assessment-status.js (syncPanelAssessmentUi).
  const describedBy = esc(panelStatusChipId(threatId, panelType));
  return `
      <div class="panel" data-panel-type="${panelType}">
        <div class="panel-title"><span data-i18n="${titleKey}">${esc(titleFallback)}</span> <span class="tooltip-wrap">${helpTip(panelHelp.text, panelHelp.i18nKey, panelHelp.id, panelHelp.key)}</span> ${panelStatusChipHTML(threatId, panelType)}</div>
        <div class="field-row"><span class="lbl2 tooltip-wrap"><span data-i18n="risk.axis.likelihoodShort">${esc(ltoShort)}</span> ${helpTip(ltoHelp.text, ltoHelp.i18nKey, ltoHelp.id, ltoHelp.key)}</span><select data-field="lto" data-on-change="setThreatRiskFactor" data-id="${threatId}" data-f-key="${esc(fKey)}" aria-describedby="${describedBy}">${emptyLevelOption()}<option value="0" data-i18n="lto.scale0">${esc(tf('lto.scale0', '0 - Not occurred'))}</option><option value="1" data-i18n="lto.scale1">${esc(tf('lto.scale1', '1 - Low'))}</option><option value="2" data-i18n="lto.scale2">${esc(tf('lto.scale2', '2 - Medium'))}</option><option value="3" data-i18n="lto.scale3">${esc(tf('lto.scale3', '3 - High'))}</option><option value="4" data-i18n="lto.scale4">${esc(tf('lto.scale4', '4 - Very High'))}</option></select></div>
        <div class="field-row"><span class="lbl2 tooltip-wrap"><span data-i18n="risk.axis.exploitabilityShort">${esc(vfShort)}</span> ${helpTip(vfHelp.text, vfHelp.i18nKey, vfHelp.id, vfHelp.key)}</span><select data-field="vf" data-on-change="setThreatRiskFactor" data-id="${threatId}" data-f-key="${esc(fKey)}" aria-describedby="${describedBy}">${emptyLevelOption()}<option value="0" data-i18n="vf.scale0">${esc(tf('vf.scale0', '0 - Not exploitable'))}</option><option value="1" data-i18n="vf.scale1">${esc(tf('vf.scale1', '1 - Low'))}</option><option value="2" data-i18n="vf.scale2">${esc(tf('vf.scale2', '2 - Medium'))}</option><option value="3" data-i18n="vf.scale3">${esc(tf('vf.scale3', '3 - High'))}</option><option value="4" data-i18n="vf.scale4">${esc(tf('vf.scale4', '4 - Very High'))}</option></select></div>
        <div class="score-box">
          <span class="score-num" id="${scoreIdPrefix}-sc-${threatId}"></span>
          <div class="score-meta"><span class="score-meta-lbl" data-i18n="threat.panel.totalScore">Risk value (LTO + VF + S)</span><span class="risk-pill r-none" id="${scoreIdPrefix}-lbl-${threatId}" hidden></span></div>
        </div>
        ${panelStatusFooterHTML(threatId, panelType)}
      </div>`;
}

/**
 * Build the measure creation block (creation path 2):
 * "Create custom measure" free text per threat.
 *
 * Creation path 1 ("Adopt as measure" per catalog recommendation) does not
 * live on the catalog chip here but in the "Planned Mitigations" list
 * (step2-threats.js::renderPlannedMitigations): the chip below stays a pure
 * planning toggle (+/✓), the actual measure creation only happens once an
 * item is planned.
 */
function renderMeasuresChip(threatId) {
  // Populated live by the measure actions after render
  // (that module owns the read from measure-store.js - kept out of this pure
  // template layer to avoid a step2-renderer -> measures -> analysis-state-adapter
  // -> step2-threats -> step2-renderer import cycle).
  // The chip expands the context panel at the threat instead of jumping
  // straight into the register: "what is attached here?" is the more common
  // question than "show me the whole register". The register stays reachable
  // from the panel and through the toolbar. data-action references the panel
  // module by NAME only (no import, no cycle).
  return `<button type="button" class="tag measures-chip" id="measures-chip-${threatId}" data-action="toggleMeasuresContextPanel" data-id="${threatId}" aria-expanded="false" aria-controls="measures-context-panel-${threatId}" hidden></button>
      <div class="measures-context-panel" id="measures-context-panel-${threatId}" hidden></div>`;
}

function renderCustomMeasureRow(threatId) {
  return `
      <div class="planned-custom-row measures-custom-row">
        <input type="text" id="measure-custom-input-${threatId}" placeholder="${esc(tf('measures.action.createCustom', 'Create custom measure'))}..." data-i18n-attr="placeholder" data-i18n-attr-key="measures.action.createCustom" data-on-keydown="createCustomThreatMeasureOnEnter" data-id="${threatId}">
        <button class="planned-add-btn" data-action="createCustomThreatMeasure" data-id="${threatId}" data-i18n="measures.action.createCustom">${esc(tf('measures.action.createCustom', 'Create custom measure'))}</button>
      </div>`;
}

/**
 * Build the "Recommended Mitigations (Catalog)" tag block.
 */
function renderRecommendedMitigations(threat) {
  const id = rowNumber(threat);
  const mits = threat.recommendedMitigations || threat.mit || [];

  // Delegated data-action instead of an inline onclick.
  // `addRecommendedMit(id, idx)` uses a 2-arg shape; we encode the index
  // in `data-idx` so the built-in can forward it as the 2nd arg.
  // `addAllRecommendedMit(id)` and `addCustomPlannedMit(id)` take the
  // threat id only, like the other delegated actions.
  const tags = mits
    .map((m, idx) => {
      const raw = typeof m === 'string' ? { label: m, text: m } : m;
      const label = catalogText(raw.labelKey, [raw.label, raw.title, raw.text], raw.labelKey);
      const mitigationId =
        raw.id || (threat.custom ? '' : `T-${String(id).padStart(3, '0')}.mit.${idx + 1}`);
      const info = raw.id ? getMitigationInfo(raw.id, { label: label.text }) : null;
      const infoButton = info
        ? `<button type="button" class="mit-info-btn" data-action="showMitigationInfo" data-mitigation-info-id="${esc(mitigationId)}" aria-label="${esc(tf('mitigation.infoAria', 'Show mitigation information'))}" data-i18n-attr="aria-label" data-i18n-attr-key="mitigation.infoAria"></button>`
        : '';
      return `<span class="tag rec-mit-tag" data-action="addRecommendedMitigation" data-id="${id}" data-idx="${idx}" title="${esc(tf('mitigation.clickToAdd', 'Click to add'))}" data-i18n-attr="title" data-i18n-attr-key="mitigation.clickToAdd"><span class="rec-mit-plus">+</span>${textSpan(label)}${infoButton}</span>`;
    })
    .join('');

  return `
    <div style="margin-bottom:.875rem" id="rec-mit-${id}">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:.5rem">
        <div class="measures-label-row">
          <div class="lbl" style="font-size:12px;font-weight:500;color:var(--text-secondary);margin:0" data-i18n="threat.recMitLabel">Recommended Mitigations (Catalog)</div>
          ${renderMeasuresChip(id)}
        </div>
        <button class="mit-add-all-btn" data-action="addAllRecommendedMitigations" data-id="${id}" data-i18n="threat.addAll">+ Add all</button>
      </div>
      <div class="tags-row">${tags}</div>
      ${renderCustomMeasureRow(id)}
    </div>`;
}

/** Optional, build-gated recommendation extension. Fails closed to built-ins. */
function renderRecommendationExtension(threat) {
  try {
    return globalThis.__rkfCustomizationRuntime?.renderThreatControls?.(threat) || '';
  } catch (error) {
    console.warn('[customization] Custom controls could not be rendered for a threat.', error);
    const language = getCurrentLanguage() === 'en' ? 'en' : 'de';
    const heading =
      language === 'en'
        ? 'Custom controls (assessment profile)'
        : 'Individuelle Maßnahmen (Assessment-Profil)';
    const message =
      language === 'en'
        ? 'Custom controls could not be displayed. Reopen the assessment. If the problem persists, check the assigned profile.'
        : 'Individuelle Maßnahmen konnten nicht angezeigt werden. Öffnen Sie das Assessment erneut. Bleibt das Problem bestehen, prüfen Sie das zugewiesene Profil.';
    return (
      `<section class="rkf-custom-controls rkf-custom-controls--error" id="custom-rec-mit-${esc(threat?.number || '')}" role="alert" aria-label="${esc(heading)}">` +
      `<p class="rkf-custom-controls-error">${esc(message)}</p></section>`
    );
  }
}

/**
 * Build the Planned Mitigations + Risk Justification block.
 */
function renderCommentSection(threatId) {
  return `
    <div class="comment-section">
      <div class="comment-block" id="planned-section-${threatId}">
        <label class="lbl" style="display:block;margin-bottom:.375rem" data-i18n="threat.plannedMit">Planned Mitigations</label>
        <div class="planned-chips-wrap" id="planned-chips-${threatId}">
          <span class="planned-empty-hint" data-i18n="threat.plannedEmptyHint">No planned mitigations yet. Add from catalog above or enter custom below.</span>
        </div>
        <div class="planned-custom-row">
          <input type="text" id="planned-input-${threatId}" placeholder="Add custom mitigation..." data-i18n-attr="placeholder" data-i18n-attr-key="threat.plannedCustomPlaceholder" data-on-keydown="addCustomPlannedMitigationOnEnter" data-id="${threatId}">
          <button class="planned-add-btn" data-action="addCustomPlannedMitigation" data-id="${threatId}" data-i18n="threat.plannedAddBtn">+ Add</button>
        </div>
      </div>
      <div class="comment-block">
        <label class="lbl" data-i18n="threat.riskJustification">Risk Justification</label>
        <textarea class="rkf-autogrow" placeholder="Why this risk value? Context, dependencies, residual risk..." data-i18n-attr="placeholder" data-i18n-attr-key="threat.justificationPlaceholder" data-on-input="setThreatJustification" data-id="${threatId}"></textarea>
      </div>
    </div>`;
}

/**
 * Build the compact non-relevance documentation panel.
 * No risk score is requested here because a "No" relevance decision means the
 * threat is intentionally outside the assessment scope.
 */
function renderNonRelevanceSection(threatId) {
  return `
    <div class="non-relevance-panel" hidden>
      <div class="non-relevance-copy">
        <div class="non-relevance-title" data-i18n="threat.nonRelevantTitle">No risk rating required</div>
        <div class="non-relevance-body" data-i18n="threat.nonRelevantBody">This threat is marked as not relevant for the system. The risk assessment fields are therefore skipped.</div>
      </div>
      <label class="lbl" for="nonrel-justification-${threatId}" data-i18n="threat.nonRelevantJustification">Optional non-relevance justification</label>
      <textarea id="nonrel-justification-${threatId}" class="rkf-autogrow" placeholder="Why is this threat not applicable?" data-i18n-attr="placeholder" data-i18n-attr-key="threat.nonRelevantPlaceholder" data-on-input="setThreatNonRelevanceJustification" data-id="${threatId}"></textarea>
    </div>`;
}

/**
 * Whether the current assessment has a DORA financial-sector context. Read
 * defensively: the renderer also runs headless (SSR tests) without a store.
 * @returns {boolean}
 */
function currentDoraFinancialContext() {
  try {
    return isDoraFinancialContext(getState('aiact') || {});
  } catch {
    return false;
  }
}

/**
 * Build the framework tag row of a threat from resolved reference rows.
 *
 * - `detailOnly` frameworks get no tag; their rows stay in the reference
 *   table and the exports.
 * - `displayContext: 'financial'` frameworks (DORA) get a tag only when the
 *   assessment has a financial-sector context; the table always lists them.
 * - `groupByPublication` frameworks get one tag per publication identity;
 *   rows without a publication identity share one tag with the framework
 *   label.
 *
 * @param {Map<string, Array<Object>>} rowsByFramework rows with `evidence`
 * @param {Object} [options]
 * @param {Array<Object>} [options.frameworks] defaults to listFrameworks()
 * @param {boolean} [options.financialContext] defaults to the current state
 * @param {Function} [options.translate] defaults to t()
 * @returns {Array<string>} HTML of the tags
 */
export function buildThreatFrameworkTagsHTML(rowsByFramework, options = {}) {
  const frameworks = options.frameworks || listFrameworks();
  const translate = typeof options.translate === 'function' ? options.translate : t;
  const financialContext =
    typeof options.financialContext === 'boolean'
      ? options.financialContext
      : currentDoraFinancialContext();
  const identifiers = (rows) =>
    rows
      .map((row) => frameworkTagIdentifier(row.evidence))
      .map(esc)
      .join('; ');
  return groupFrameworkTags(rowsByFramework, { frameworks, financialContext }).map(
    ({ framework: fw, publicationLabel, rows }) =>
      publicationLabel
        ? `<span class="map-tag ${esc(fw.cssClass)}"><span>${esc(publicationLabel)}</span>: ${identifiers(rows)}</span>`
        : `<span class="map-tag ${esc(fw.cssClass)}"><span data-i18n="${esc(fw.labelKey)}">${esc(frameworkLabel(fw.id, translate))}</span>: ${identifiers(rows)}</span>`,
  );
}

/**
 * Framework cell of the reference table: the framework name in its own
 * colour (same tokens as the tag row, styles/framework-colors.css).
 * @param {string} frameworkId
 * @param {string} label
 * @returns {string}
 */
function frameworkCell(frameworkId, label) {
  const fw = getFramework(frameworkId);
  if (!fw?.cssClass) return esc(label);
  return `<span class="map-tag ${esc(fw.cssClass)}">${esc(label)}</span>`;
}

/** Build the locale-bound framework tags and complete reference-evidence table. */
export function renderThreatReferenceEvidenceHTML(threat) {
  const language = getCurrentLanguage();
  const verifiedRows = listThreatReferenceEvidence(
    { ...threat, mappings: referenceMappings(threat) },
    { language },
  ).filter((row) => row.evidence);
  const rowsByFramework = new Map();

  for (const row of verifiedRows) {
    const rows = rowsByFramework.get(row.frameworkId) || [];
    rows.push(row);
    rowsByFramework.set(row.frameworkId, rows);
  }

  const parts = buildThreatFrameworkTagsHTML(rowsByFramework);

  if (verifiedRows.length === 0) return '';

  const tableRows = verifiedRows
    .map(({ evidence, frameworkId }) => {
      const officialText = evidence.officialTitle || evidence.officialShortContent;
      const officialKind =
        evidence.officialLabelKind === 'official-outcome-no-title'
          ? tf(
              'threat.references.outcomeNoTitle',
              'Official outcome (no separate official short title)',
            )
          : evidence.officialLabelKind === 'official-heading'
            ? tf('threat.references.officialHeading', 'Official heading')
            : tf('threat.references.officialTitle', 'Official title');
      const sourceLabel = [evidence.sourceAuthority, evidence.sourceTitle]
        .filter(Boolean)
        .join(': ');
      const basis = evidence.relationBasis
        ? `<div class="reference-evidence-note">${esc(evidence.relationBasis)}</div>`
        : '';
      const applicability = evidence.applicability
        ? `<div class="reference-evidence-note"><strong>${esc(tf('threat.references.applicability', 'Applicability'))}:</strong> ${esc(evidence.applicability)}</div>`
        : '';
      const source = evidence.sourceUrl
        ? `<a href="${esc(evidence.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(sourceLabel)}</a>`
        : esc(sourceLabel);
      const landingPage =
        evidence.sourceLandingPageUrl && evidence.sourceLandingPageUrl !== evidence.sourceUrl
          ? `<div class="reference-evidence-note"><a href="${esc(evidence.sourceLandingPageUrl)}" target="_blank" rel="noopener noreferrer">${esc(tf('threat.references.landingPage', 'Official page'))}</a></div>`
          : '';
      const sourcePublicationDate = formatThreatReferenceDate(
        evidence.sourcePublicationDate,
        language,
      );
      const sourcePublication = sourcePublicationDate
        ? `<div class="reference-evidence-note"><strong>${esc(tf('threat.references.publicationDate', 'Publication date'))}:</strong> ${esc(sourcePublicationDate)}</div>`
        : '';
      const licenseText = evidence.sourceLicenseUrl
        ? `<a href="${esc(evidence.sourceLicenseUrl)}" target="_blank" rel="noopener noreferrer">${esc(evidence.sourceLicense)}</a>`
        : esc(evidence.sourceLicense);
      const sourceLicense = evidence.sourceLicense
        ? `<div class="reference-evidence-note"><strong>${esc(tf('threat.references.license', 'License'))}:</strong> ${licenseText}</div>`
        : '';
      const lastReview = formatThreatReferenceDate(evidence.verifiedAt, language) || emptyWord();

      return `<tr>
        <td>${frameworkCell(frameworkId, evidence.framework)}</td>
        <td>${esc(evidence.publicationLabel || emptyWord())}</td>
        <td>${esc(evidence.frameworkVersion)}</td>
        <td><code>${esc(evidence.officialIdentifier)}</code></td>
        <td><span class="reference-evidence-kind">${esc(officialKind)}</span><div>${esc(officialText)}</div>${basis}${applicability}</td>
        <td><span class="reference-relation reference-relation-${esc(evidence.relationType)}">${esc(evidence.relationTypeLabel)}</span></td>
        <td>${source}${landingPage}<div class="reference-evidence-note">${esc(evidence.sourceVersion)}</div>${sourcePublication}${sourceLicense}</td>
        <td>${esc(evidence.sourceLocator)}</td>
        <td class="reference-review-dates"><div class="reference-evidence-note"><strong>${esc(tf('threat.references.lastReview', 'Last check'))}:</strong> ${esc(lastReview)}</div></td>
      </tr>`;
    })
    .join('');

  const evidenceTable = `<div class="reference-evidence-table-wrap" tabindex="0" role="region" aria-label="${esc(tf('threat.references.tableAria', 'Framework reference details'))}">
        <table class="reference-evidence-table">
          <thead><tr>
            <th scope="col" data-i18n="threat.references.framework">${esc(tf('threat.references.framework', 'Framework'))}</th>
            <th scope="col" data-i18n="threat.references.publication">${esc(tf('threat.references.publication', 'Publication'))}</th>
            <th scope="col" data-i18n="threat.references.frameworkVersion">${esc(tf('threat.references.frameworkVersion', 'Version'))}</th>
            <th scope="col" data-i18n="threat.references.identifier">${esc(tf('threat.references.identifier', 'Official identifier'))}</th>
            <th scope="col" data-i18n="threat.references.titleContent">${esc(tf('threat.references.titleContent', 'Official title and content'))}</th>
            <th scope="col" data-i18n="threat.references.relation">${esc(tf('threat.references.relation', 'Relation'))}</th>
            <th scope="col" data-i18n="threat.references.source">${esc(tf('threat.references.source', 'Primary source'))}</th>
            <th scope="col" data-i18n="threat.references.locator">${esc(tf('threat.references.locator', 'Location'))}</th>
            <th scope="col" data-i18n="threat.references.review">${esc(tf('threat.references.review', 'Check dates'))}</th>
          </tr></thead>
          <tbody>${tableRows}</tbody>
        </table>
      </div>`;

  const tagsRow = parts.length
    ? `<div class="tags-row mapping-reference-tags">${parts.join('\n      ')}</div>`
    : '';

  return `
    ${tagsRow}
    <details class="reference-evidence-disclosure">
      <summary class="reference-evidence-header">
        ${chevronRightSvg('reference-evidence-chevron')}
        <span data-i18n="threat.references.title">${esc(tf('threat.references.title', 'Reference evidence'))}</span>
        <span class="reference-evidence-count">${verifiedRows.length}</span>
      </summary>
      <p class="reference-evidence-intro" data-i18n="threat.references.intro">${esc(tf('threat.references.intro', 'Reference details show the specific subject-matter relation and primary source. Relation types describe the strength of the link, not certification or legal compliance.'))}</p>
      ${evidenceTable}
    </details>`;
}

// ─── Generic (configurable) risk-model assessment markup ────────────────────
// Used when the active risk model does NOT use the classic LTO/VF markup
// (compact scales or non-lto/vf axes, e.g. a 3×3 likelihood×impact matrix).
// All texts resolve through dynamic i18n keys (rm.* - registered from the
// descriptor for BOTH languages), so language switching and boot order behave
// exactly like the classic markup. The default model uses the classic markup
// above.

/** t() with the key as last-resort fallback (rm.* keys are always registered). */
function rmText(key) {
  const v = t(key);
  return v == null || v === key ? '' : v;
}

const GENERIC_AXIS_GUIDANCE_IDS = Object.freeze({
  s: 'risk.protectionNeed',
  protectionNeed: 'risk.protectionNeed',
  lto: 'risk.likelihood',
  likelihood: 'risk.likelihood',
  vf: 'risk.exploitability',
  exploitability: 'risk.exploitability',
  impact: 'risk.impact',
});
const GENERIC_AXIS_GUIDANCE_FALLBACKS = Object.freeze({
  'risk.protectionNeed':
    'Protection need describes the potential damage magnitude caused by impacts on confidentiality, integrity, availability and affected persons.',
  'risk.likelihood': 'Probability of the threat occurring within the assessment period.',
  'risk.exploitability': 'How easily the threat can be exploited.',
  'risk.impact': 'Potential severity of the consequences if the threat materialises.',
});

function genericAxisGuidance(axis) {
  const axisKey = String(axis?.key || '');
  const descriptorTipKey = `rm.axis.${axisKey}.tip`;
  const i18nKey = String(axis?.tooltipKey || descriptorTipKey);
  const descriptorText = axis?.tooltipKey
    ? tf(i18nKey, rmText(descriptorTipKey))
    : rmText(descriptorTipKey);
  const helpId = GENERIC_AXIS_GUIDANCE_IDS[axisKey] || '';
  const bundled = descriptorText || GENERIC_AXIS_GUIDANCE_FALLBACKS[helpId] || '';
  if (helpId) {
    const guidance = riskGuidance(helpId, i18nKey, bundled);
    return guidance.text ? guidance : null;
  }
  return bundled ? { id: '', key: '', i18nKey, text: bundled } : null;
}

function renderGenericSelect(threatId, panel, axis) {
  const labelKey = `rm.axis.${axis.key}.label`;
  const guidance = genericAxisGuidance(axis);
  const describedBy =
    panel === 'inherent' || panel === 'residual'
      ? ` aria-describedby="${esc(panelStatusChipId(threatId, panel))}"`
      : '';
  const options = (axis.levels || [])
    .map(
      (lvl) =>
        `<option value="${esc(String(lvl.value))}" data-i18n="rm.axis.${esc(axis.key)}.lvl.${esc(String(lvl.value))}">${esc(rmText(`rm.axis.${axis.key}.lvl.${lvl.value}`))}</option>`,
    )
    .join('');
  const labelSpan = guidance
    ? `<span class="lbl2 tooltip-wrap"><span data-i18n="${esc(labelKey)}">${esc(rmText(labelKey))}</span> ${helpTip(guidance.text, guidance.i18nKey, guidance.id, guidance.key, rmText(labelKey), labelKey)}</span>`
    : `<span class="lbl2" data-i18n="${esc(labelKey)}">${esc(rmText(labelKey))}</span>`;
  return (
    `<div class="field-row">${labelSpan}` +
    `<select data-field="${esc(axis.key)}" data-panel-type="${esc(panel)}" data-id="${threatId}" data-on-change="setThreatAxisValue"${describedBy}>${emptyLevelOption()}${options}</select></div>`
  );
}

function renderGenericPanel(threatId, panel, model) {
  const titleKey = panel === 'inherent' ? 'threat.panel.inherent' : 'threat.panel.residual';
  const titleFallback = panel === 'inherent' ? 'Inherent Risk (Before)' : 'Residual Risk (After)';
  const panelTipKey =
    panel === 'inherent' ? 'risk.riskBeforeMitigations' : 'risk.riskAfterMitigations';
  const panelTipFallback =
    panel === 'inherent'
      ? 'Risk before applying mitigations'
      : 'Risk after applying planned mitigations';
  const panelHelp = riskGuidance(
    panel === 'inherent' ? 'risk.inherent' : 'risk.residual',
    panelTipKey,
    panelTipFallback,
  );
  const prefix = panel === 'inherent' ? 'b' : 'n';
  const axes = (model.axes || []).filter((a) => !a.shared);
  const selects = axes.map((a) => renderGenericSelect(threatId, panel, a)).join('');

  // No preselection and no initial score (no axis defaults to its minimum).
  // Score, band and status chip come from the store via
  // step2-assessment-status.js (syncPanelAssessmentUi).
  return `
      <div class="panel" data-panel-type="${panel}">
        <div class="panel-title"><span data-i18n="${titleKey}">${esc(tf(titleKey, titleFallback))}</span> <span class="tooltip-wrap">${helpTip(panelHelp.text, panelHelp.i18nKey, panelHelp.id, panelHelp.key)}</span> ${panelStatusChipHTML(threatId, panel)}</div>
        ${selects}
        <div class="score-box">
          <span class="score-num" id="${prefix}-sc-${threatId}"></span>
          <div class="score-meta"><span class="score-meta-lbl" data-i18n="rm.score.label">${esc(rmText('rm.score.label'))}</span><span class="risk-pill r-none" id="${prefix}-lbl-${threatId}" hidden></span></div>
        </div>
        ${panelStatusFooterHTML(threatId, panel)}
      </div>`;
}

function renderGenericSharedPanel(threatId, model) {
  const shared = (model.axes || []).filter((a) => a.shared);
  if (!shared.length) return '';
  // Panel title: only the label of the (first) shared axis. The (i) info
  // field with the value description sits only on the field row below
  // (renderGenericSelect), so no icon appears twice.
  const first = shared[0];
  const title = `<div class="panel-title"><span data-i18n="rm.axis.${esc(first.key)}.label">${esc(rmText(`rm.axis.${first.key}.label`))}</span></div>`;
  const rows = shared.map((a) => renderGenericSelect(threatId, 'shared', a)).join('');
  return `<div class="shared-panel">${title}${rows}</div>`;
}

function renderGenericAssessment(threatId, model) {
  registerRiskModelTranslations();
  return `${renderGenericSharedPanel(threatId, model)}
      <div class="panels-grid">${renderGenericPanel(threatId, 'inherent', model)}${renderGenericPanel(threatId, 'residual', model)}
      </div>`;
}

/**
 * Resolve an optional catalogue-owned i18n key (summary /
 * description / impact / example). Returns null when the key is absent or
 * unresolved, so custom/imported catalogues without these fields degrade
 * gracefully (no empty labelled sections rendered).
 */
function resolveOptionalCatalogText(key) {
  if (!key) return null;
  const resolved = catalogText(key, [], key);
  return resolved.key ? resolved : null;
}

/**
 * Build one labelled detail block ("Description" / "Impact" / "Example"),
 * reusing the same `.lbl` label styling as the Recommended Mitigations and
 * Risk Justification sections for full UI/UX parity within Step 2.
 */
function renderDetailField(labelKey, labelFallback, resolved) {
  if (!resolved) return '';
  return `
      <div class="lbl" style="font-size:12px;font-weight:700;color:var(--text-secondary);margin:.625rem 0 .25rem" data-i18n="${esc(labelKey)}">${esc(tf(labelKey, labelFallback))}</div>
      <p class="desc-text" style="margin-bottom:0"${i18nAttr(resolved)}>${esc(resolved.text)}</p>`;
}

/**
 * Assessment note of a catalogue threat (schema 3.1 `assessmentNoteKey`): how
 * to assess it against related threats, e.g. the most specific category or the
 * governance cause level. Absent key or text renders nothing.
 */
function renderAssessmentNote(threat) {
  const resolved = resolveOptionalCatalogText(threat?.assessmentNoteKey);
  if (!resolved?.text) return '';
  return `<div class="threat-assessment-note"><p class="threat-assessment-note__label" data-i18n="threat.detail.assessmentNote">${esc(tf('threat.detail.assessmentNote', 'Assessment note'))}</p><p class="threat-assessment-note__text"${i18nAttr(resolved)}>${esc(resolved.text)}</p></div>`;
}

// Display order of relation types within the same strength: the closest
// relations (specialisation, split) first, then causal, then neighbouring ones.
const RELATION_TYPE_ORDER = Object.freeze([
  'specializes',
  'split-from',
  'enables',
  'overlaps',
  'shares-mitigation',
  'see-also',
]);

function relationTypeRank(type) {
  const idx = RELATION_TYPE_ORDER.indexOf(type);
  return idx < 0 ? RELATION_TYPE_ORDER.length : idx;
}

/**
 * Relations of a catalogue threat for Step 2: stored and derived reverse
 * readings on equal terms (relation-view), limited to threats
 * the active profile shows (a pill must lead to a rendered row), sorted by
 * strength, then type, then direction and threat number so the order is
 * stable.
 */
export function listStep2ThreatRelations(threat) {
  const stableId = typeof threat?.id === 'string' ? threat.id : '';
  if (!stableId || threat?.custom) return [];
  const catalog = getCatalog();
  const byId = new Map((catalog?.threats || []).map((item) => [item.id, item]));
  const language = getCurrentLanguage();
  return listActiveThreatRelations(stableId)
    .map((row) => ({ ...row, target: byId.get(row.targetId) }))
    .filter((row) => row.target && isThreatVisibleByActiveProfile(row.target))
    .map((row) => ({ ...row, rationale: threatRelationRationale(row.storedEdge, language) }))
    .sort(
      (a, b) =>
        (b.strength ?? 0) - (a.strength ?? 0) ||
        relationTypeRank(a.type) - relationTypeRank(b.type) ||
        (a.direction === 'incoming') - (b.direction === 'incoming') ||
        (a.target.number || 0) - (b.target.number || 0),
    );
}

function plusCrossSvg() {
  return '<svg class="threat-relations__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14"></path><path d="M5 12h14"></path></svg>';
}

/**
 * "Related threats" disclosure of the expanded threat panel. Each row shows
 * the relation label, a pill that jumps to the related threat (delegated
 * `jumpToThreat`) and, when present, the rationale; no placeholder otherwise.
 * Returns '' when the threat has no relation to a shown threat.
 */
export function renderThreatRelationsHTML(threat) {
  const rows = listStep2ThreatRelations(threat);
  if (!rows.length) return '';
  const items = rows
    .map((row) => {
      const target = row.target;
      const targetName = catalogText(target.nameKey, [target.name, target.title], target.nameKey);
      const rationale = row.rationale
        ? `<p class="threat-relation__rationale">${esc(row.rationale)}</p>`
        : '';
      return `<li class="threat-relation">
          <div class="threat-relation__head">
            <span class="threat-relation__label" data-i18n="${esc(row.labelKey)}">${esc(tf(row.labelKey, row.type))}</span>
            <button type="button" class="threat-relation__pill" data-action="jumpToThreat" data-id="${Number(target.number)}"><span class="threat-relation__pill-id">#${Number(target.number)}</span> ${textSpan(targetName)}</button>
          </div>
          ${rationale}
        </li>`;
    })
    .join('');
  return `
    <details class="threat-relations">
      <summary class="threat-relations__summary">
        ${plusCrossSvg()}
        <span><span data-i18n="threat.relations.title">${esc(tf('threat.relations.title', 'Related threats'))}</span>: <span class="threat-relations__count">${rows.length}</span></span>
      </summary>
      <ul class="threat-relations__list">${items}</ul>
    </details>`;
}

/**
 * Build the full threat-body (description, relevance bar, panels, mitigations,
 * comments, mappings).
 */
function renderBody(threat) {
  const id = rowNumber(threat);
  const descResolved = catalogText(
    threat.descKey,
    [threat.description, threat.desc, threat.summary],
    threat.descKey,
  );
  // A short, plain-language `summary` is the visible lead text when present;
  // `desc` stays untouched so exports and search reference the same text.
  const summaryResolved = resolveOptionalCatalogText(threat.summaryKey);
  const leadResolved = summaryResolved || descResolved;
  const descriptionResolved = resolveOptionalCatalogText(threat.descriptionKey);
  const impactResolved = resolveOptionalCatalogText(threat.impactKey);
  const exampleResolved = resolveOptionalCatalogText(threat.exampleKey);
  const hasDetail = Boolean(descriptionResolved || impactResolved || exampleResolved);
  const groupMeta = getGroup(threat.groupId);
  const riskTypeLabel =
    threat.riskType === 'tech'
      ? tf('threat.riskType.technical', 'Technical')
      : tf('threat.riskType.organisational', 'Organisational');
  const riskTypeKey =
    threat.riskType === 'tech' ? 'threat.riskType.technical' : 'threat.riskType.organisational';

  const detailSection = hasDetail
    ? `<div class="threat-detail-block">${renderDetailField('threat.detail.description', 'Description', descriptionResolved)}${renderDetailField('threat.detail.impact', 'Impact', impactResolved)}${renderDetailField('threat.detail.example', 'Example', exampleResolved)}</div>`
    : '';

  return `
  <div class="threat-body">
    <p class="desc-text"${i18nAttr(leadResolved)}>${esc(leadResolved.text)}</p>
    ${detailSection}
    ${renderAssessmentNote(threat)}
    <div class="threat-meta-line"><span class="threat-meta-line__item"><span data-i18n="threat.riskTypeLabel">Risk Type</span>: <span data-i18n="${esc(riskTypeKey)}">${esc(riskTypeLabel)}</span></span>${groupMeta ? `<span class="threat-meta-line__item"><span data-i18n="threat.groupLabel">Risk Group</span>: <span data-i18n="${esc(groupMeta.labelKey)}">${esc(tf(groupMeta.labelKey, groupMeta.fallback))}</span></span>` : ''}</div>
    ${renderThreatRelationsHTML(threat)}
    ${renderRelevanceBar(id)}
    <div class="threat-assessment-gated" hidden>
      ${
        globalThis.__rkfRiskInputV2Renderer
          ? globalThis.__rkfRiskInputV2Renderer(id)
          : usesClassicMarkup(getActiveRiskModel())
            ? `${renderSharedPanel(id)}
      <div class="panels-grid">${renderRiskPanel(id, 'brutto', 'inherent')}${renderRiskPanel(id, 'netto', 'residual')}
      </div>`
            : renderGenericAssessment(id, getActiveRiskModel())
      }
      ${renderRecommendedMitigations(threat)}
      ${renderRecommendationExtension(threat)}
      ${renderCommentSection(id)}
    </div>
    ${renderNonRelevanceSection(id)}
    ${renderThreatReferenceEvidenceHTML(threat)}
  </div>`;
}

/**
 * Build one full threat row (`<div class="threat-row base-threat" id="trN">`).
 * @param {Object} threat
 * @returns {string}
 */
/**
 * Rebuild the Step-2 risk-levels legend from the active risk-model descriptor.
 *
 * Mirrors step3's `buildRiskLegendChips` but renders into the Step-2 `.legend`
 * with the existing `.risk-pill r-*` chrome. Additive models keep their agreed
 * abbreviations; product models spell out both axes so the formula is clear.
 * Each band chip shows its descriptor
 * label + achievable score range. For `riskfant-default` this yields the
 * four bands with their score ranges (up to 5/8/10/11); for configurable
 * models it adapts automatically. Called on every Step-2 `enter()` so it
 * also tracks language switches (see step2-threats `enter`).
 */
export function renderStep2RiskLegend() {
  const host = document.getElementById('step2-risk-legend');
  if (!host) return;
  const model = getActiveRiskModel();
  const lang = getCurrentLanguage();
  const bands = getRiskBands();
  const additive = hasThresholdBands();
  let lower = getScoreBounds().min;
  // The dimensions are written out ("Likelihood + ...") and ranges read
  // in words ("0 to 5"), never as codes or with a dash.
  const formula = scoreFormulaLabel(model, lang, { long: true });

  // Built through DOM construction (no innerHTML): keeps the delivery sink
  // baseline stable and needs no string escaping.
  const label = document.createElement('span');
  label.className = 'legend-risk-label';
  label.textContent = `${t('threatCard.riskLevelsPrefix')} (${formula}):`;
  const nodes = [label];

  for (const band of bands) {
    let range = '';
    if (additive && typeof band.max === 'number') {
      range = rangeWords(Math.min(lower, band.max), band.max);
      lower = band.max + 1;
    }
    const item = document.createElement('span');
    item.className = 'legend-item';
    const pill = document.createElement('span');
    pill.className = `risk-pill ${band.cssClass || ''}`.trim();
    pill.setAttribute('data-i18n', band.labelKey || `rm.band.${band.id}`);
    pill.textContent = resolveBandLabel(band, t, lang);
    item.appendChild(pill);
    if (range) item.appendChild(document.createTextNode(` ${range}`));
    nodes.push(item);
  }
  host.replaceChildren(...nodes);
}

export function renderThreatRowHTML(threat) {
  ensureThreatCatalogueTranslations();

  const id = rowNumber(threat);
  const kindClass = threat.custom ? 'custom-threat' : 'base-threat';
  const rowTabStop = isThreatProfileLabBuild() ? '' : ' tabindex="0"';
  return `<div class="threat-row ${kindClass}" id="tr${id}"${rowTabStop}>${renderHeader(threat)}${renderBody(threat)}
</div>`;
}

/**
 * Render the full base-threat catalogue into `container`.
 *
 * The renderer is destructive for base-threats (it replaces the `#threat-list`
 * children), but preserves custom-threat nodes because they live in
 * `#custom-threat-list` (a separate DOM container, not a child of
 * `#threat-list`).
 *
 * @param {HTMLElement} container   - Typically `#threat-list`
 * @param {Object} [options]
 * @param {Object} [options.catalog] - Override catalog (defaults to getCatalog())
 */
export function renderCatalogFromData(container, options = {}) {
  if (!container) {
    throw new Error('[step2-renderer] container is required');
  }
  const catalog = options.catalog || getCatalog();
  if (!catalog || !Array.isArray(catalog.threats)) {
    throw new Error('[step2-renderer] invalid catalog - threats[] missing');
  }

  // Sort by number so the emitted DOM is deterministic and matches the
  // numeric row ids (tr<number>) the handlers use.
  const threats = filterThreatsByActiveProfile(catalog.threats)
    .slice()
    .sort((a, b) => (a.number || 0) - (b.number || 0));

  const html = threats.map(renderThreatRowHTML).join('');
  container.innerHTML = html;
  container.dataset.rkfRendered = '1';
  container.dataset.rkfSchemaVersion = String(catalog.schemaVersion || '');
  container.dataset.rkfThreatCount = String(threats.length);
}
