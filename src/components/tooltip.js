/**
 * @file components/tooltip.js
 * @module components/tooltip
 * @description
 * Tooltip Component - floating contextual help panels for system types.
 *
 *   - Positioning: the tooltip is `position:fixed`, so Y is `rect.top` (viewport-relative),
 *     NOT `rect.top + window.scrollY` (document-relative).
 *   - Y overflow: top is clamped so the tooltip never goes below the viewport bottom.
 *   - Security: no inline `onclick` attribute in innerHTML; addEventListener is used.
 *   - DRY: positioning / outside-click / Escape / resize handling delegated to
 *     components/floating-panel.js.
 *   - SYSTEM_TYPE_DB is frozen - prevents accidental mutation.
 *   - Close button is focusable and has aria-label for screen readers.
 *   - `addSystemType()` creates an unfrozen clone to allow additions
 *     (Object.freeze prevents in-place mutation).
 */

import { createFloatingPanel } from './floating-panel.js';
import { createInfoCloseButton, decorateInfoPanel } from './info-ui.js';
import { t } from '../i18n/index.js';

// ─── System Type Catalog ──────────────────────────────────────────────────────

/**
 * System type → i18n key mapping.
 *
 * Each entry maps a system-type key to the i18n keys that hold its
 * localized title and description. Localized strings are resolved at
 * render time via `t()`, so a language change is reflected on the
 * next tooltip open without reload.
 *
 * Per-entry `fallbackTitle` / `fallbackText` are the English baseline
 * returned when a key is missing from every loaded language pack -
 * a pure safety net; under normal operation t() returns the localized
 * string (with its own fallback chain: current lang → EN → raw key).
 *
 * Frozen at module load - use `addSystemType()` to extend at runtime.
 */
let SYSTEM_TYPE_DB = Object.freeze({
  'rag-internal': {
    titleKey: 'sysType.ragInternal',
    textKey:  'sysType.ragInternal.desc',
    fallbackTitle: 'RAG Chatbot (Internal)',
    fallbackText:  'A chatbot that answers queries by retrieving relevant passages from internal ' +
                   'knowledge bases or document repositories (Retrieval-Augmented Generation).',
  },
  'rag-public': {
    titleKey: 'sysType.ragPublic',
    textKey:  'sysType.ragPublic.desc',
    fallbackTitle: 'RAG Chatbot (Public)',
    fallbackText:  'A RAG-based chatbot accessible to external users or customers.',
  },
  'llm-api': {
    titleKey: 'sysType.llmApi',
    textKey:  'sysType.llmApi.desc',
    fallbackTitle: 'LLM API Integration',
    fallbackText:  'An application that calls an external Large Language Model via API.',
  },
  'agentic': {
    titleKey: 'sysType.agentic',
    textKey:  'sysType.agentic.desc',
    fallbackTitle: 'Agentic AI System',
    fallbackText:  'An AI system that autonomously plans and executes multi-step tasks.',
  },
  'ml-class': {
    titleKey: 'sysType.mlClass',
    textKey:  'sysType.mlClass.desc',
    fallbackTitle: 'ML Classification Model',
    fallbackText:  'A machine learning model trained to assign input data to predefined categories.',
  },
  'gen-image': {
    titleKey: 'sysType.genImage',
    textKey:  'sysType.genImage.desc',
    fallbackTitle: 'Generative Image Model',
    fallbackText:  'An AI model that generates or manipulates images.',
  },
  'other': {
    titleKey: 'sysType.other',
    textKey:  'sysType.other.desc',
    fallbackTitle: 'Other',
    fallbackText:  "The system does not fit any of the predefined categories above.",
  },
});

/**
 * Resolve a localized string for a given i18n key with a safe fallback.
 * `t()` returns the raw key when the translation is missing - detect that
 * and substitute our fallback instead.
 * @param {string} key
 * @param {string} fallback
 * @returns {string}
 */
function _resolve(key, fallback) {
  try {
    const v = t(key);
    return (v && v !== key) ? v : fallback;
  } catch (_e) {
    return fallback;
  }
}

// ─── Panel Controller ─────────────────────────────────────────────────────────

const systemTypePanel = createFloatingPanel({
  selector: '#sys-type-tooltip',
  keepOpenSelectors: ['.stt-info-icon'],
  position: { width: 300, minWidth: 160, placement: 'side' },
  createElement() {
    const tooltip = document.createElement('div');
    tooltip.id = 'sys-type-tooltip';
    return decorateInfoPanel(tooltip, 'rkf-info-panel-system');
  },
});

// ─── Core ─────────────────────────────────────────────────────────────────────

/**
 * Show (or toggle) the system-type information tooltip for a given key.
 *
 * @param {string}      key    - System type key (e.g. 'rag-internal')
 * @param {HTMLElement} iconEl - Reference element to position the tooltip near
 */
export function showSysTypeInfo(key, iconEl) {
  const data = SYSTEM_TYPE_DB[key];
  if (!data || !iconEl) return false;
  return systemTypePanel.show(iconEl, key, (tooltip) => {
    _renderTooltipContent(tooltip, data);
  });
}

/**
 * Hide the currently visible tooltip.
 */
export function hideSysTypeInfo() {
  systemTypePanel.hide();
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function _renderTooltipContent(tooltip, data) {
  // Resolve localized strings at render time - language switches
  // without reload are reflected on the next tooltip open.
  const definitionPrefix = _resolve('sysType.definitionPrefix', 'Definition: ');
  const rawTitle = _resolve(data.titleKey, data.fallbackTitle);
  const title = rawTitle.startsWith(definitionPrefix) ? rawTitle : `${definitionPrefix}${rawTitle}`;
  const text  = _resolve(data.textKey,  data.fallbackText);
  const closeLabel = _resolve('modalCloseAria', 'Close');

  // Build DOM nodes - never set innerHTML with unescaped data
  // Header bar
  const header = document.createElement('div');
  header.className = 'rkf-info-panel-header';

  const titleSpan        = document.createElement('span');
  titleSpan.textContent  = title; // textContent - safe
  titleSpan.className = 'rkf-info-panel-title';

  const closeBtn = createInfoCloseButton({
    className: 'rkf-tooltip-close-btn',
    ariaLabel: closeLabel,
  });
  // addEventListener - not inline onclick
  closeBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    hideSysTypeInfo();
  });

  header.appendChild(titleSpan);
  header.appendChild(closeBtn);

  // Body text
  const body            = document.createElement('div');
  body.textContent      = text; // textContent - safe
  body.className        = 'rkf-info-panel-body';

  tooltip.replaceChildren(header, body);
}

// ─── Extension API ────────────────────────────────────────────────────────────

/**
 * Add or override a system type in the catalog.
 * Creates an unfrozen copy of the catalog (the original is frozen).
 *
 * Supports two calling conventions:
 *   addSystemType(key, title, text)                      // literal strings
 *   addSystemType(key, { titleKey, textKey, fallbackTitle, fallbackText })  // i18n
 *
 * @param {string} key
 * @param {string|object} titleOrEntry
 * @param {string} [text]
 */
export function addSystemType(key, titleOrEntry, text) {
  let entry;
  if (typeof titleOrEntry === 'object' && titleOrEntry !== null) {
    entry = {
      titleKey:      titleOrEntry.titleKey      || null,
      textKey:       titleOrEntry.textKey       || null,
      fallbackTitle: titleOrEntry.fallbackTitle || titleOrEntry.title || '',
      fallbackText:  titleOrEntry.fallbackText  || titleOrEntry.text  || '',
    };
  } else {
    // Literal-string signature: treat literals as fallbacks with no i18n keys
    entry = {
      titleKey:      null,
      textKey:       null,
      fallbackTitle: String(titleOrEntry || ''),
      fallbackText:  String(text || ''),
    };
  }
  SYSTEM_TYPE_DB = Object.freeze({ ...SYSTEM_TYPE_DB, [key]: entry });
}

/**
 * Get system type data by key.
 *
 * @param {string} key
 * @returns {{ title: string, text: string }|null}
 */
export function getSystemType(key) {
  return SYSTEM_TYPE_DB[key] ?? null;
}

// ─── Window bridge ────────────────────────────────────────────────────────────

/**
 * Expose `showSysTypeInfo` on window for callers that do not import this
 * module; core/event-delegation.js routes data-action="showSysTypeInfo" to the
 * same function. There is no `hideSysTypeInfo` bridge: it has no consumers
 * (hover-driven hide is handled internally).
 */
export function initWindowCompat() {
  window.showSysTypeInfo = showSysTypeInfo;
}
