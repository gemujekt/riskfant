/**
 * @file steps/step2-assessment-status.js
 * @module steps/step2-assessment-status
 *
 * Assessment status in step 2. One shared building block for all three
 * step 2 renderers (classic, generic, Risk-Input V2):
 *
 *  - Templates for the status chip in the panel title and the status area
 *    below the score (note and actions). The templates are empty or show
 *    "Not assessed"; `syncPanelAssessmentUi` sets the actual state from the
 *    store.
 *  - `syncPanelAssessmentUi` reads only through the status resolver
 *    (`services/threat-assessment-status.js`). Score and band appear only for
 *    a panel with status `assessed`; an open or partially assessed panel
 *    shows no score (never a substitute 0).
 *  - Actions per panel: "Use inherent as residual" (only in the residual
 *    panel and only with an assessed inherent risk) and "Clear selection" (as
 *    soon as an own axis holds a value). The actions run through delegated
 *    data-action handlers; there is no bulk confirmation.
 *  - Review note in the residual panel when the residual risk is assessed and
 *    lowered below the inherent risk without a documented measure (shared rule
 *    from measures/netto-plausibility.js). Display only: no value is corrected.
 *
 * The DOM is written only through `textContent`/`createElement`; templates
 * escape every dynamic value (no inline styles).
 */

import { t, getCurrentLanguage } from '../core/i18n.js';
import { resolveBandLabel } from '../data/risk-model/index.js';
import { axisByKey, axisShortLabel } from '../data/risk-model/evaluation.js';
import { resolvePanel, panelStatusLabel } from '../services/threat-assessment-status.js';
import { getState, subscribe } from '../core/state.js';
import { on } from '../core/events.js';
import { readThreatEntry } from '../data/threats/index.js';
import { getActiveRiskModel } from '../data/risk-model/index.js';
import { assessReductionEvidence } from '../measures/netto-plausibility.js';
import {
  buildPlausibilityThreatEntry,
  readPlausibilityRegisterMeasures,
} from '../measures/netto-plausibility-notice.js';

/** Panel prefix of the score IDs (b-sc-<id>, n-sc-<id>). */
export function panelPrefix(panel) {
  return panel === 'residual' ? 'n' : 'b';
}

function esc(value) {
  if (value == null) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** t() with a single-language fallback (used when the key is missing). */
function tx(key, fallback, params) {
  const value = params ? t(key, params) : t(key);
  if (value == null || value === key) {
    if (!params) return fallback;
    return Object.entries(params).reduce(
      (text, [name, param]) => text.split(`{${name}}`).join(String(param)),
      fallback,
    );
  }
  return value;
}

function language() {
  try {
    return getCurrentLanguage() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function statusLabelKey(status) {
  return `threatAssessmentStatus.label.${status}`;
}

/** Id of a panel's status chip (target of the inputs' aria-describedby). */
export function panelStatusChipId(threatId, panel) {
  return `${panelPrefix(panel)}-chip-${Number(threatId)}`;
}

/**
 * Status chip in the panel title. It always starts as "Not assessed"; the
 * state from the store follows via `syncPanelAssessmentUi`.
 */
export function panelStatusChipHTML(threatId, panel) {
  const status = 'unassessed';
  return (
    `<span class="threat-status-chip threat-status-chip--${status}" ` +
    `id="${esc(panelStatusChipId(threatId, panel))}" data-status="${status}" ` +
    `data-i18n="${esc(statusLabelKey(status))}">${esc(panelStatusLabel(status, t))}</span>`
  );
}

/** Id of the review note on the reduction in the residual panel. */
export function residualPlausibilityId(threatId) {
  return `n-plaus-${Number(threatId)}`;
}

/** Status area below the score: note text and actions (initially empty). */
export function panelStatusFooterHTML(threatId, panel) {
  const prefix = panelPrefix(panel);
  const id = Number(threatId);
  const plausibility =
    panel === 'residual'
      ? `<p class="threat-panel-plausibility" id="${esc(residualPlausibilityId(id))}" role="status" hidden></p>`
      : '';
  return (
    `<div class="threat-panel-status" data-panel-type="${esc(panel)}">` +
    `<p class="threat-panel-status-note" id="${prefix}-note-${id}" hidden></p>` +
    plausibility +
    `<div class="threat-panel-actions" id="${prefix}-actions-${id}" hidden></div>` +
    `</div>`
  );
}

/**
 * Register measures for the review note: empty without the measures module;
 * with it, through the registered reader. `null` means "not known yet"; step 2
 * then shows no note rather than a wrong one.
 * @returns {object[]|null}
 */
function step2RegisterMeasures() {
  return readPlausibilityRegisterMeasures();
}

/**
 * Text of the review note in the residual panel (pure): set only when the
 * residual risk is assessed and lowered below the inherent risk and no
 * documented measure (step 2 or register; planned, in progress, implemented)
 * supports the reduction. Empty otherwise.
 * @param {number} threatId
 * @param {object} entry
 * @param {object} model
 * @param {object[]|null} measures register measures (`null` = unknown)
 * @returns {string}
 */
export function residualPlausibilityText(threatId, entry, model, measures) {
  if (!Array.isArray(measures)) return '';
  const evidence = assessReductionEvidence(
    buildPlausibilityThreatEntry(threatId, entry || {}, model),
    measures,
  );
  if (!evidence.unsupported) return '';
  return tx(
    'threatAssessmentStatus.step2.residualPlausibility',
    'Review note: the residual risk is below the inherent risk, but no mitigation is documented for this threat. Document a mitigation or check the residual risk.',
  );
}

/**
 * Sets the review note in a threat's residual panel (textContent,
 * role=status). Called from both panels because a change of the inherent risk
 * also changes the statement.
 */
export function syncResidualPlausibility(doc, threatId, entry, model) {
  const el = doc?.getElementById?.(residualPlausibilityId(threatId));
  if (!el) return '';
  const text = residualPlausibilityText(threatId, entry, model, step2RegisterMeasures());
  el.textContent = text;
  el.hidden = text === '';
  return text;
}

let plausibilitySubscription = null;

/** Reconciles all present review notes with the threats state and the register. */
export function resyncAllResidualPlausibility(doc) {
  if (typeof doc?.querySelectorAll !== 'function') return;
  const state = getState('threats') || {};
  const model = getActiveRiskModel();
  doc.querySelectorAll('.threat-panel-plausibility').forEach((el) => {
    const id = Number(String(el.id || '').replace('n-plaus-', ''));
    if (!Number.isInteger(id) || id <= 0) return;
    syncResidualPlausibility(doc, id, readThreatEntry(state, id) || {}, model);
  });
}

/**
 * Measures change the note without a panel sync: planned items in step 2
 * through the threats state, register measures (create, status change)
 * through the 'measures-changed' event. One subscriber each reconciles all
 * present notes; both are installed on the first panel sync.
 */
function ensurePlausibilitySubscription(doc) {
  if (plausibilitySubscription || typeof doc?.querySelectorAll !== 'function') return;
  try {
    const offThreats = subscribe('threats', () => resyncAllResidualPlausibility(doc));
    const offMeasures = on('measures-changed', () => resyncAllResidualPlausibility(doc));
    plausibilitySubscription = () => {
      if (typeof offThreats === 'function') offThreats();
      if (typeof offMeasures === 'function') offMeasures();
    };
  } catch {
    plausibilitySubscription = null;
  }
}

function axisNames(model, keys) {
  const lang = language();
  return keys
    .map((key) => {
      const axis = axisByKey(model, key);
      return axis ? axisShortLabel(axis, lang) : String(key);
    })
    .join(', ');
}

function hasOwnValue(resolved) {
  return (resolved?.ownAxes || []).some((key) => {
    const value = resolved.values?.[key];
    return typeof value === 'number' && Number.isFinite(value);
  });
}

function actionButton(doc, { action, threatId, panel, label, variant }) {
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = `threat-panel-action threat-panel-action--${variant}`;
  button.dataset.action = action;
  button.dataset.id = String(Number(threatId));
  button.dataset.panelType = panel;
  button.textContent = label;
  return button;
}

function syncScoreBox(panelEl, resolved) {
  const scoreEl = panelEl.querySelector('.score-num');
  const pill = panelEl.querySelector('.score-box .risk-pill');
  const assessed = resolved.status === 'assessed';
  if (scoreEl) {
    scoreEl.textContent =
      assessed && typeof resolved.score === 'number' && Number.isFinite(resolved.score)
        ? String(resolved.score)
        : '';
  }
  if (!pill) return;
  pill.removeAttribute('data-i18n');
  if (assessed && resolved.band) {
    pill.className = `risk-pill ${resolved.band.cssClass || ''}`.trim();
    pill.textContent = resolveBandLabel(resolved.band, t, language());
    pill.hidden = false;
  } else {
    pill.className = 'risk-pill r-none';
    pill.textContent = '';
    pill.hidden = true;
  }
}

function syncChip(panelEl, threatId, panel, status) {
  const chip =
    panelEl.querySelector('.threat-status-chip') ||
    panelEl.ownerDocument?.getElementById?.(panelStatusChipId(threatId, panel));
  if (!chip) return;
  chip.className = `threat-status-chip threat-status-chip--${status}`;
  chip.dataset.status = status;
  chip.setAttribute('data-i18n', statusLabelKey(status));
  chip.textContent = panelStatusLabel(status, t);
}

/**
 * Sets status chip, score, note and actions of a panel from the entry.
 * Read-only towards the store.
 *
 * @param {HTMLElement} panelEl `.panel[data-panel-type]`
 * @param {number} threatId
 * @param {'inherent'|'residual'} panel
 * @param {object} entry entry (raw or canonical; the resolver normalizes)
 * @param {object} model active risk model
 * @returns {object} resolver result of the panel
 */
export function syncPanelAssessmentUi(panelEl, threatId, panel, entry, model) {
  const resolved = resolvePanel(entry, panel, model);
  if (!panelEl) return resolved;
  // Resolver status on the panel: the Risk-Input V2 keyboard path reads it so
  // arrows in an open panel only move the focus.
  panelEl.setAttribute('data-assessment-status', resolved.status);
  syncScoreBox(panelEl, resolved);
  syncChip(panelEl, threatId, panel, resolved.status);

  const doc = panelEl.ownerDocument || globalThis.document;
  const id = Number(threatId);
  // Review note in the residual panel (re-evaluated on changes of the
  // inherent risk too) and reconciliation on changes of the measures.
  syncResidualPlausibility(doc, id, entry, model);
  ensurePlausibilitySubscription(doc);
  const note = panelEl.querySelector('.threat-panel-status-note');
  const actions = panelEl.querySelector('.threat-panel-actions');
  if (!note || !actions || !doc) return resolved;

  const lines = [];
  if (resolved.status === 'partial') {
    const missing = resolved.requiredAxes.filter((key) => !resolved.setAxes.includes(key));
    lines.push(
      tx('threatAssessmentStatus.step2.partialNote', 'Still missing: {axes}.', {
        axes: axisNames(model, missing),
      }),
    );
  }
  note.textContent = lines.join(' ');
  note.hidden = lines.length === 0;

  const buttons = [];
  if (panel === 'residual') {
    const inherent = resolvePanel(entry, 'inherent', model);
    if (inherent.status === 'assessed') {
      buttons.push(
        actionButton(doc, {
          action: 'copyThreatInherentToResidual',
          threatId: id,
          panel,
          label: tx('threatAssessmentStatus.step2.copyInherent', 'Use inherent as residual'),
          variant: 'copy',
        }),
      );
    }
  }
  if (hasOwnValue(resolved)) {
    buttons.push(
      actionButton(doc, {
        action: 'clearThreatPanel',
        threatId: id,
        panel,
        label: tx('threatAssessmentStatus.step2.clearPanel', 'Clear selection'),
        variant: 'clear',
      }),
    );
  }
  actions.replaceChildren(...buttons);
  actions.hidden = buttons.length === 0;
  return resolved;
}
