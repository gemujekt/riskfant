/**
 * @file steps/step2-threats.js
 * @module steps/step2
 * @description Step 2 – Threat Analysis
 *
 * Manages threat evaluation interface including:
 * - Threat catalog display with filtering/search
 * - Threat relevance marking (yes/no)
 * - Risk scoring (LTO, VF, S factors)
 * - Inherent vs. residual risk assessment
 * - Mitigation tracking
 * - Custom threat management
 * - Progress tracking by phase
 *
 * State structure (threats slice):
 * {
 *   [number]: {
 *     relevant:         boolean | null,
 *     s:                number,           // 0..3 shared protection level
 *     brutto:         { lto: number, vf: number },
 *     netto:          { lto: number, vf: number },
 *     begruendung:      string,           // risk justification
 *     neinBegruendung:  string,           // non-relevance justification
 *     plannedItems:   [ { source: 'recommended'|'custom', text: string } ],
 *   }
 * }
 *
 * All shape handling goes through `data/threats/state-shape.js`. Code that
 * needs the justification uses the `readJustification()` helper; assessment
 * values and results are read only through the status resolver
 * (`services/threat-assessment-status.js`): an empty axis is `null`, never a
 * substitute 0.
 */

import { getState, replaceState } from '../core/state.js';
import { t, applyI18N, getCurrentLanguage } from '../core/i18n.js';
import { runtimeMessage, runtimeText } from '../core/runtime-i18n.js';
import { toast } from '../components/toast.js';
import { createInfoCloseButton, decorateInfoPanel } from '../components/info-ui.js';
import { clearLastUndo, setLastUndo } from '../core/undo.js';
import { escapeHtml } from '../utils/sanitize.js';
import { registerStep } from '../core/router.js';
import { emit, on } from '../core/events.js';
import {
  renderCatalogFromData,
  renderStep2RiskLegend,
  renderThreatReferenceEvidenceHTML,
  renderThreatRelationsHTML,
  renderThreatRowHTML,
} from './step2-renderer.js';
import { getMitigationInfo } from '../data/threats/mitigation-info.js';
import { getMitigationClassification } from '../data/threats/mitigation-classifications.js';
import {
  displayPhaseLabel,
  getCatalog,
  getGroup,
  getPhase,
  groupLabel,
  normalizeThreatReferenceMappings,
  normalizeGroupId,
  normalizePhaseId,
} from '../data/threats/index.js';
import { getActiveRiskModel, resolveBandLabel } from '../data/risk-model/index.js';
import { phaseFilterNote } from '../threat-profiles/system-profile-effect.js';
import {
  resolvePlannedMitigationDisplayText,
  resolveShippedPlannedControlId,
} from '../data/threats/planned-mitigation-display.js';
import {
  buildRetiredThreatTakeover,
  retiredThreatRecords,
  storedThreatKeys,
} from '../data/threats/retired-threat-migration.js';
import {
  withPanelAxisValue,
  axisByKey,
  copyInherentToResidual,
  clearPanel,
} from '../data/risk-model/evaluation.js';
import {
  resolvePanel,
  resolveThreat,
  blocksStep2Completion,
  panelStatusChipLabel,
  panelStatusLabel,
  panelStatusText,
} from '../services/threat-assessment-status.js';
import { syncPanelAssessmentUi } from './step2-assessment-status.js';
import { filterThreatsByActiveProfile } from '../core/threat-profile-selection.js';
import {
  nextRuntimeCustomThreatId,
  nextRuntimeTrackedMitigationId,
  readRuntimeCatalogVersions,
  readRuntimeCustomThreats,
  readRuntimeTrackedMitigations,
  readRuntimeThreatStateMerged,
  writeRuntimeCatalogVersions,
  writeRuntimeCustomThreats,
  writeRuntimeTrackedMitigations,
} from '../core/threat-runtime-state.js';
import {
  blankEntry,
  hasThreatAssessmentData,
  normalizeThreatsSlice,
  normalizeEntry,
  readThreatEntry,
  numberFromStableThreatId,
  readRelevant,
  readJustification,
  readNonRelevanceJustification,
  readPlannedItems,
  withThreatEntry,
  withRelevant,
  withInherentField,
  withResidualField,
  withS,
  withJustification,
  withNonRelevanceJustification,
  withPlannedItems,
} from '../data/threats/state-shape.js';

// ─── Guard flags ──────────────────────────────────────────────────────────────

/** Prevents duplicate step-level listener registration across enter() calls. */
let _listenersAttached = false;
let _mitigationInfoCloseListenerAttached = false;
let _mitigationInfoRequestListenerAttached = false;
let _threatSearchOutsideListenerAttached = false;
let _facetMenuOutsideListenerAttached = false;

let currentThreatSearchQuery = '';
let currentThreatFilter = 'all';
const collapsedTrackedMitigationIds = new Set();

const STEP2_TOAST_FALLBACKS = Object.freeze({
  'toast.threatNameRequired': {
    de: 'Bitte geben Sie einen Namen für die Bedrohung ein.',
    en: 'Please enter a name for the threat.',
  },
  'toast.threatAdded': {
    de: 'Eigene Bedrohung „{name}“ hinzugefügt. Entscheiden Sie jetzt, ob sie relevant ist.',
    en: 'Custom threat “{name}” added. Now decide whether it is relevant.',
  },
  'toast.customThreatRemoved': {
    de: 'Eigene Bedrohung „{name}“ entfernt.',
    en: 'Custom threat “{name}” removed.',
  },
  'toast.mitigationRemoved': {
    de: 'Geplante Maßnahme entfernt.',
    en: 'Planned mitigation removed.',
  },
  'toast.threatMarkedRelevant': {
    de: 'Bedrohung als relevant markiert',
    en: 'Threat marked relevant',
  },
  'toast.threatMarkedNotRelevant': {
    de: 'Bedrohung als nicht relevant markiert',
    en: 'Threat marked not relevant',
  },
  'toast.mitigationAdded': {
    de: 'Geplante Maßnahme hinzugefügt.',
    en: 'Planned mitigation added.',
  },
  'toast.recommendedMitigationsAdded': {
    de: '{count} empfohlene Maßnahmen zur Planung hinzugefügt.',
    en: '{count} recommended mitigations added to the plan.',
  },
  'toast.mitigationTrackingAdded': {
    de: 'Maßnahme zur Nachverfolgung hinzugefügt',
    en: 'Mitigation tracking row added',
  },
  'toast.linkCopied': {
    de: 'Link kopiert: {name}',
    en: 'Link copied: {name}',
  },
  'toast.linkFallback': {
    de: 'Der Link konnte nicht automatisch kopiert werden. Markieren und kopieren Sie ihn hier: {url}',
    en: 'The link could not be copied automatically. Select and copy it here: {url}',
  },
});
const STEP2_RENDER_DEFAULT_EVENT = 'rkf:step2:render-default';

function cloneValue(value) {
  if (value == null) return value;
  try {
    return JSON.parse(JSON.stringify(value));
  } catch (_) {
    return value;
  }
}

function restoreThreatSnapshot(snapshot) {
  // Undo restores the snapshot byte-identically: a deep merge would keep keys
  // added after the snapshot (assessment-state block, explicit nulls).
  replaceState('threats', cloneValue(snapshot) || {});
  refreshCatalogView();
  renderMitigationTracking();
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
}

function restoreThreatAndCustomSnapshot(threatSnapshot, customSnapshot, catalogVersionsSnapshot) {
  writeCustomThreats(cloneValue(customSnapshot) || []);
  restoreThreatSnapshot(threatSnapshot);
  // Undo must also drop the catalog history entry the action wrote, otherwise
  // the history reports a removal (or addition) that did not happen.
  if (Array.isArray(catalogVersionsSnapshot)) {
    writeRuntimeCatalogVersions(cloneValue(catalogVersionsSnapshot));
    renderCatalogVersionHistory();
  }
  renderCustomThreatRows();
}

// ─── Step-level Listener Setup ─────────────────────────────────────────────────

/**
 * Attach step-level listeners (search, filter chips, global-S, expand/collapse).
 * Idempotent: bails out immediately on subsequent calls after the first successful
 * attachment. Uses named handler references so each is never registered more than once.
 */
function setupThreatListeners() {
  // The bar can come back with a restored value (bfcache, autofill, new
  // analysis) without a `change` event; re-derive the button state each time.
  syncGlobalSApplyButton();
  attachMitigationInfoRequestListener();
  attachThreatSearchOutsideListener();
  attachFacetMenuOutsideListener();

  if (_listenersAttached) return;

  let atLeastOne = false;

  // Global protection-level (S) selector
  const globalSSelect = document.getElementById('global-s-val');
  if (globalSSelect) {
    globalSSelect.addEventListener('change', handleGlobalSChange);
    atLeastOne = true;
  }

  // Search input
  const searchInput = document.getElementById('search-input');
  if (searchInput) {
    searchInput.addEventListener('input', handleSearch);
    atLeastOne = true;
  }

  // Filter chips - use currentTarget so click on child <span> still resolves correctly
  const filterBar = document.getElementById('facet-filter-bar');
  if (filterBar) {
    filterBar.querySelectorAll('.chip:not([data-action])').forEach((chip) => {
      chip.addEventListener('click', handleFilterChange);
    });
    atLeastOne = true;
  }

  // Expand / Collapse all
  const expandBtn = document.getElementById('btn-expand');
  const collapseBtn = document.getElementById('btn-collapse');
  if (expandBtn) {
    expandBtn.addEventListener('click', handleExpandAll);
    atLeastOne = true;
  }
  if (collapseBtn) {
    collapseBtn.addEventListener('click', handleCollapseAll);
    atLeastOne = true;
  }

  if (atLeastOne) {
    on('language-changed', () => {
      closeMitigationInfoPopovers();
      refreshThreatReferenceEvidenceLanguage(document);
      refreshThreatRelationsLanguage(document);
      syncThreatProgressUi();
      syncAllThreatPresentation();
      globalThis.__rkfCustomizationRuntime?.refreshRenderedThreatControls?.(document);
      document.querySelectorAll('.threat-row').forEach((row, idx) => {
        const threatId = threatIdFromRow(row, idx);
        renderPlannedMitigations(threatId);
        syncRecommendedMitigationTags(threatId);
      });
      globalThis.__rkfCustomizationRuntime?.refreshGuidanceButtons?.(document);
      renderMitigationTracking();
      renderCustomThreats();
      applyThreatListView();
      renderThreatSearchDropdown();
    });
    _listenersAttached = true;
  }

  if (!_mitigationInfoCloseListenerAttached && typeof document !== 'undefined') {
    document.addEventListener('click', (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (target.closest('.mit-info-popover') || target.closest('.mit-info-btn')) return;
      closeMitigationInfoPopovers();
    });
    document.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape') return;
      const trigger = document.querySelector('.mit-info-btn.active');
      closeMitigationInfoPopovers();
      trigger?.focus();
    });
    _mitigationInfoCloseListenerAttached = true;
  }
}

function attachThreatSearchOutsideListener() {
  if (_threatSearchOutsideListenerAttached || typeof document === 'undefined') return;
  document.addEventListener('click', (event) => {
    const wrap = document.getElementById('search-wrap');
    if (!wrap || !event.target || wrap.contains(event.target)) return;
    closeThreatSearchDropdown();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeThreatSearchDropdown();
  });
  _threatSearchOutsideListenerAttached = true;
}

function attachMitigationInfoRequestListener() {
  if (_mitigationInfoRequestListenerAttached) return;
  on('mitigation-info-requested', ({ button } = {}) => {
    if (!(button instanceof Element)) return;
    const row = button.closest('.threat-row');
    if (!row) return;
    toggleMitigationInfo(row, button);
  });
  _mitigationInfoRequestListenerAttached = true;
}

// Step 2 can render before the router lifecycle is invoked, so the info
// action keeps its listener eagerly installed.
if (typeof document !== 'undefined') {
  setupThreatListeners();
}

// ─── Step-level Handlers ───────────────────────────────────────────────────────

function handleGlobalSChange(e) {
  syncGlobalSApplyButton();
  emit('apply-global-s', { level: e.target.value });
}

/**
 * "Apply to all" stays disabled until a protection level is chosen:
 * the bar starts empty and an empty choice must never apply S = 0.
 */
function syncGlobalSApplyButton() {
  // Runs at module load: tolerate partial DOM stubs (non-browser hosts).
  if (
    typeof document === 'undefined' ||
    typeof document.getElementById !== 'function' ||
    typeof document.querySelector !== 'function'
  ) {
    return;
  }
  const select = document.getElementById('global-s-val');
  const button = document.querySelector('.global-s-bar [data-action="applyGlobalS"]');
  if (!select || !button || button.hasAttribute('data-cnx-ro-locked')) return;
  button.disabled = String(select.value || '').trim() === '';
}

function handleSearch(e) {
  setThreatSearch(e.target?.value || '');
  emit('threat-search', { query: e.target.value });
}

/**
 * FIX: `e.currentTarget` - always the <.chip> element, even when the user clicks
 * on a child text node or inner <span>. `e.target` may resolve to a descendant.
 */
function handleFilterChange(e) {
  const chip = e.currentTarget;
  const filterType =
    chip.getAttribute('data-val') || chip.dataset.filter || chip.textContent.trim();
  setThreatFilter(filterType, chip);
  emit('threat-filter', { filterType });
}

export function expandAllThreatRows() {
  document.querySelectorAll('.threat-row').forEach((row) => setThreatRowExpanded(row, true));
  document.getElementById('btn-expand')?.classList.add('active');
  document.getElementById('btn-collapse')?.classList.remove('active');
}

export function collapseAllThreatRows() {
  document.querySelectorAll('.threat-row').forEach((row) => setThreatRowExpanded(row, false));
  document.getElementById('btn-collapse')?.classList.add('active');
  document.getElementById('btn-expand')?.classList.remove('active');
}

function handleExpandAll() {
  expandAllThreatRows();
}

function handleCollapseAll() {
  collapseAllThreatRows();
}

function closeMitigationInfoPopovers(root = document) {
  root.querySelectorAll('.mit-info-popover.open').forEach((popover) => {
    popover.classList.remove('open');
  });
  root.querySelectorAll('.mit-info-btn.active').forEach((btn) => {
    btn.classList.remove('active');
    btn.setAttribute('aria-expanded', 'false');
  });
  // Also close body-level popovers (portal approach)
  if (root !== document) {
    document.querySelectorAll('body > .mit-info-popover.open').forEach((popover) => {
      popover.classList.remove('open');
    });
  }
}

function translateWithFallback(key, ...fallbacks) {
  const cleanKey = key == null ? '' : String(key).trim();
  if (cleanKey) {
    const translated = t(cleanKey);
    if (translated && translated !== cleanKey) return translated;
  }
  for (const fallback of fallbacks) {
    const s = fallback == null ? '' : String(fallback).trim();
    if (s && s !== cleanKey) return s;
  }
  return cleanKey;
}

function translateMessage(key, fallback = '', params = {}) {
  const cleanKey = key == null ? '' : String(key).trim();
  return runtimeText(cleanKey, STEP2_TOAST_FALLBACKS[cleanKey] || fallback, params);
}

function undoToastMessage(key, fallback = '', params = {}) {
  const cleanKey = key == null ? '' : String(key).trim();
  return runtimeMessage(cleanKey, STEP2_TOAST_FALLBACKS[cleanKey] || fallback, params);
}

function getPhaseForThreat(threat) {
  const phaseId = normalizePhaseId(threat?.phaseId || threat?.phase || threat?.phaseLabel);
  return getPhase(phaseId);
}

function getGroupForThreat(threat) {
  return getGroup(normalizeGroupId(threat?.groupId));
}

function currentUiLanguage() {
  try {
    const current = getCurrentLanguage?.();
    if (current) return String(current).toLowerCase();
  } catch {
    /* fallback below */
  }
  const title = translateWithFallback('step2.title', 'Threats');
  return /bedroh/i.test(title) ? 'de' : 'en';
}

function activeThreatsForProgress() {
  const base = filterThreatsByActiveProfile(
    Array.isArray(getCatalog()?.threats) ? getCatalog().threats : [],
  );
  return [...base, ...readCustomThreats()];
}

function threatProgressStats() {
  const threats = activeThreatsForProgress();
  const state = getState('threats') || {};
  const stats = {
    total: threats.length,
    reviewed: 0,
    relevant: 0,
    notRelevant: 0,
    open: 0,
    phases: {
      supplyChain: {
        key: 'supplyChain',
        labelKey: 'threat.filter.supplyChain',
        fallback: 'Supply Chain',
        total: 0,
        reviewed: 0,
      },
      development: {
        key: 'development',
        labelKey: 'threat.filter.development',
        fallback: 'Development',
        total: 0,
        reviewed: 0,
      },
      production: {
        key: 'production',
        labelKey: 'threat.filter.production',
        fallback: 'Production',
        total: 0,
        reviewed: 0,
      },
    },
  };

  threats.forEach((threat) => {
    const entry = readRuntimeThreatEntry(state, threat);
    const rel = readRelevant(entry);
    if (rel === true) {
      stats.reviewed += 1;
      stats.relevant += 1;
    } else if (rel === false) {
      stats.reviewed += 1;
      stats.notRelevant += 1;
    } else {
      stats.open += 1;
    }
    const phase = phaseBucket(threat);
    stats.phases[phase].total += 1;
    if (rel !== null) stats.phases[phase].reviewed += 1;
  });

  return stats;
}

export function getThreatProgressStats() {
  return threatProgressStats();
}

function phaseBucket(threat) {
  const phaseId = String(threat?.phaseId || '').toLowerCase();
  const phaseText = String(threat?.phase || threat?.phaseLabel || '').toLowerCase();
  if (phaseId.includes('supply') || phaseText.includes('supply') || phaseText.includes('liefer')) {
    return 'supplyChain';
  }
  if (
    phaseId.includes('develop') ||
    phaseText.includes('develop') ||
    phaseText.includes('entwicklung')
  ) {
    return 'development';
  }
  return 'production';
}

function threatCountLabel(count) {
  const lang = currentUiLanguage();
  if (lang === 'de') return `${count} ${count === 1 ? 'Bedrohung' : 'Bedrohungen'}`;
  return `${count} ${count === 1 ? 'Threat' : 'Threats'}`;
}

function threatProgressLabel(stats) {
  const total = Number(stats.total) || 0;
  const reviewed = Number(stats.reviewed) || 0;
  if (reviewed <= 0) return threatCountLabel(total);
  const pct = total ? Math.round((reviewed / total) * 100) : 0;
  // The progress counts relevance decisions, not assessments; the word
  // "assessed" is reserved for the assessment status of a panel.
  const suffix = translateWithFallback(
    'threat.progress.decidedPercentSuffix',
    currentUiLanguage() === 'de' ? '% entschieden' : '% decided',
  );
  return `${pct}${suffix} (${reviewed}/${total})`;
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = String(value);
}

function updatePhaseProgressUi(stats) {
  const host = document.getElementById('phase-progress');
  if (!host) return;
  const rows = Object.values(stats.phases)
    .map((phase) => {
      const label = translateWithFallback(phase.labelKey, phase.fallback);
      return `<div class="pp-row">
      <span class="pp-label">${escapeHtml(label)}</span>
      <div class="pp-bar-wrap"><progress class="pp-progress pp-progress-${phase.key}" value="${phase.reviewed}" max="${phase.total || 1}"></progress></div>
      <span class="pp-count">${phase.reviewed}/${phase.total}</span>
    </div>`;
    })
    .join('');
  host.innerHTML = rows;
}

/**
 * Synchronise all visible Step-2 counters with the active assessment-local
 * catalogue, so profiled/custom catalogues never show a static threat count
 * from the bootstrap HTML.
 *
 * @returns {{total:number, reviewed:number, relevant:number, notRelevant:number, open:number}}
 */
export function syncThreatProgressUi() {
  if (typeof document === 'undefined') return threatProgressStats();
  const stats = threatProgressStats();

  const progressInfo = document.getElementById('progress-info');
  if (progressInfo) {
    // The suffix follows the current UI language and names relevance
    // decisions ("assessed" is reserved for an assessed panel).
    const suffix = translateWithFallback(
      'threat.progress.decidedSuffix',
      currentUiLanguage() === 'de' ? 'entschieden' : 'decided',
    );
    const autosaveTitle =
      t('versioning.autoSaveActive') !== 'versioning.autoSaveActive'
        ? t('versioning.autoSaveActive')
        : 'Auto-Save: active';
    progressInfo.innerHTML = `${stats.reviewed} / ${stats.total} ${suffix}<span class="autosave-dot" id="autosave-dot" title="${escapeHtml(autosaveTitle)}"></span>`;
  }

  const stepSub = document.getElementById('sub2');
  if (stepSub) {
    stepSub.removeAttribute('data-i18n');
    stepSub.dataset.rkfDynamicCatalogCount = '1';
    stepSub.textContent = threatProgressLabel(stats);
  }

  setText('rkf-threat-count', stats.reviewed);
  setText('rkf-threat-total', stats.total);
  setText('cnt-all', stats.total);
  setText('cnt-rel', stats.relevant);
  setText('cnt-open', stats.open);
  setText('cnt-notrel', stats.notRelevant);
  updatePhaseProgressUi(stats);

  return stats;
}

function getRenderedThreatName(threat) {
  const id = threat?.number;
  const row = id ? document.getElementById(`tr${id}`) : null;
  const rendered = row?.querySelector('.threat-name span')?.textContent?.trim();
  return (
    rendered ||
    translateWithFallback(
      threat?.nameKey,
      threat?.name,
      threat?.title,
      `Threat #${id || ''}`.trim(),
    )
  );
}

function getRenderedPhaseText(threat) {
  const id = threat?.number;
  const row = id ? document.getElementById(`tr${id}`) : null;
  const rendered = row?.querySelector('.phase-badge')?.textContent?.trim();
  const phase = getPhaseForThreat(threat);
  return (
    rendered ||
    (phase
      ? displayPhaseLabel([phase.id, threat?.phaseLabel, threat?.phase], t, 'production')
      : displayPhaseLabel([threat?.phaseLabel, threat?.phase, threat?.phaseId], t))
  );
}

function normalizeThreatFilterValue(value) {
  const raw = String(value || '')
    .trim()
    .toLowerCase();
  const compact = raw.replace(/[\s_]+/g, '-');
  if (!raw || raw === 'all' || raw.startsWith('all ')) return 'all';
  if (raw.startsWith('group:')) {
    const groupId = normalizeGroupId(raw.slice('group:'.length));
    return groupId ? `group:${groupId}` : 'all';
  }
  if (
    compact === 'supply-chain' ||
    compact === 'supplychain' ||
    compact === 'sc' ||
    raw.includes('liefer')
  )
    return 'supplyChain';
  if (compact === 'development' || compact === 'dev' || raw.includes('entwicklung'))
    return 'development';
  if (
    compact === 'production' ||
    compact === 'prod' ||
    raw.includes('produktion') ||
    raw.includes('betrieb')
  )
    return 'production';
  if (compact === 'tech' || compact === 'technical' || raw.includes('technisch')) return 'tech';
  if (compact === 'org' || compact === 'organizational' || raw.includes('organisator'))
    return 'org';
  if (compact === 'relevant') return 'relevant';
  if (compact === 'open' || raw.includes('offen')) return 'open';
  if (compact === 'notrel' || compact === 'not-relevant' || raw.includes('nicht relevant'))
    return 'notrel';
  return 'all';
}

function readCurrentThreatState() {
  return readRuntimeThreatStateMerged();
}

function sortedActiveThreats() {
  return activeThreatsForProgress()
    .slice()
    .sort((a, b) => Number(a.number || a.id || 0) - Number(b.number || b.id || 0));
}

function pushSearchText(parts, value) {
  if (value == null) return;
  if (Array.isArray(value)) {
    value.forEach((item) => pushSearchText(parts, item));
    return;
  }
  if (typeof value === 'object') {
    if (value.labelKey) {
      parts.push(value.labelKey);
      parts.push(translateWithFallback(value.labelKey));
    }
    Object.entries(value).forEach(([key, item]) => {
      parts.push(key);
      pushSearchText(parts, item);
    });
    return;
  }
  const text = String(value).trim();
  if (text) parts.push(text);
}

function threatSearchText(threat) {
  const parts = [
    threat?.number,
    threat?.id,
    threat?.name,
    threat?.title,
    threat?.desc,
    threat?.description,
    threat?.phaseId,
    threat?.phase,
    threat?.phaseLabel,
    threat?.riskType,
    threat?.type,
    getRenderedThreatName(threat),
    getRenderedPhaseText(threat),
  ];
  if (threat?.nameKey) {
    parts.push(threat.nameKey);
    parts.push(translateWithFallback(threat.nameKey));
  }
  if (threat?.descKey) {
    parts.push(threat.descKey);
    parts.push(translateWithFallback(threat.descKey));
  }
  [
    'owasp',
    'nist',
    'mitre',
    'eu_ai_act',
    'iso42001',
    'iso27001',
    'bsi',
    'recommendedMitigations',
    'mit',
    'mappings',
    'standards',
  ].forEach((key) => {
    if (threat?.[key] != null) parts.push(key);
    pushSearchText(parts, threat?.[key]);
  });
  const stableThreatId = String(
    threat?.id || `T-${String(Number(threat?.number || 0)).padStart(3, '0')}`,
  );
  const runtime = customizationRuntime();
  const customControls = runtime?.listForThreat?.(stableThreatId) || [];
  for (const control of Array.isArray(customControls) ? customControls : []) {
    pushSearchText(parts, control?.id);
    pushSearchText(parts, control?.title);
    pushSearchText(parts, control?.controlObjective);
    const presented = runtime?.getControlPresentation?.(control?.id, getCurrentLanguage());
    pushSearchText(parts, presented?.title);
    pushSearchText(parts, presented?.what);
  }
  return parts
    .map((value) => String(value ?? '').toLowerCase())
    .filter(Boolean)
    .join('\n');
}

function threatMatchesSearch(threat, query) {
  const q = String(query || '')
    .trim()
    .toLowerCase();
  if (!q) return true;
  const haystack = threatSearchText(threat);
  if (haystack.includes(q)) return true;
  return q
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

function threatMatchesFilter(threat, filter, entry) {
  const normalized = normalizeThreatFilterValue(filter);
  if (normalized === 'all') return true;
  if (normalized.startsWith('group:')) {
    return threat?.groupId === normalized.slice('group:'.length);
  }
  if (normalized === 'supplyChain' || normalized === 'development' || normalized === 'production') {
    return phaseBucket(threat) === normalized;
  }
  if (normalized === 'tech' || normalized === 'org') {
    const kind = String(threat?.riskType || threat?.type || '')
      .trim()
      .toLowerCase();
    if (kind === 'both' || kind === 'tech+org' || kind === 'tech-org') return true;
    if (normalized === 'tech') return kind === 'tech' || kind === 'technical';
    return kind === 'org' || kind === 'organizational';
  }
  const relevant = readRelevant(entry);
  if (normalized === 'relevant') return relevant === true;
  if (normalized === 'notrel') return relevant === false;
  if (normalized === 'open') return relevant === null;
  return true;
}

function syncThreatSearchControls() {
  const input = document.getElementById('search-input');
  if (input && input.value !== currentThreatSearchQuery) {
    input.value = currentThreatSearchQuery;
  }
  const clear = document.getElementById('search-clear');
  if (clear) {
    const hasQuery = Boolean(currentThreatSearchQuery);
    clear.classList.toggle('is-visible', hasQuery);
    clear.setAttribute('aria-hidden', hasQuery ? 'false' : 'true');
  }
}

function closeAllFacetMenus() {
  document.querySelectorAll('#facet-filter-bar .facet-menu').forEach((menu) => {
    menu.hidden = true;
    menu.classList.remove('open');
  });
  document.querySelectorAll('#facet-filter-bar .facet-btn').forEach((btn) => {
    btn.setAttribute('aria-expanded', 'false');
  });
}

function updateThreatFilterChipState(filter) {
  const normalized = normalizeThreatFilterValue(filter);
  let hasActive = false;
  document
    .querySelectorAll('#facet-filter-bar .chip[data-action="setThreatFilter"]')
    .forEach((chip) => {
      const active =
        normalizeThreatFilterValue(chip.getAttribute('data-val') || chip.textContent || '') ===
        normalized;
      chip.classList.toggle('active', active);
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      if (active) hasActive = true;
    });
  if (!hasActive) {
    const allChip = document.getElementById('chip-all');
    allChip?.classList.add('active');
    allChip?.setAttribute('aria-pressed', 'true');
  }
  document.querySelectorAll('#facet-filter-bar .facet').forEach((facet) => {
    const hasActiveChip = facet.querySelector('.chip.active') != null;
    facet.querySelector('.facet-btn')?.classList.toggle('active', hasActiveChip);
  });
  closeAllFacetMenus();
}

/**
 * Keep an opened facet menu fully within the viewport. `.facet-menu` is
 * `position:absolute` anchored at `left:0` of its `.facet` wrapper by
 * default; wide menus (risk group, 10 long labels) can overflow past the
 * right or, once shifted, the left edge depending on where their trigger
 * sits in the bar. Reposition with an inline `left` override computed from
 * the menu's actual rendered width instead of guessing via CSS alone.
 */
function positionFacetMenu(facet, menu) {
  const margin = 16;
  const facetRect = facet.getBoundingClientRect();
  const menuWidth = menu.offsetWidth;
  const viewportWidth = document.documentElement.clientWidth;
  let desiredLeft = facetRect.left;
  if (desiredLeft + menuWidth > viewportWidth - margin) {
    desiredLeft = viewportWidth - margin - menuWidth;
  }
  if (desiredLeft < margin) {
    desiredLeft = margin;
  }
  menu.style.left = `${desiredLeft - facetRect.left}px`;
}

export function toggleFacetMenu(facetName) {
  const facet = document.querySelector(`#facet-filter-bar .facet[data-facet="${facetName}"]`);
  const menu = facet?.querySelector('.facet-menu');
  const btn = facet?.querySelector('.facet-btn');
  if (!facet || !menu || !btn) return;
  const willOpen = menu.hidden;
  closeAllFacetMenus();
  if (willOpen) {
    // The phase says where a threat arises, not the deployment phase of the profile:
    // a short note at the top of the phase menu, readable on click and keyboard, never hover only.
    if (facetName === 'phase') {
      let hint = menu.querySelector('.facet-menu-hint');
      if (!hint) {
        hint = document.createElement('p');
        hint.className = 'facet-menu-hint';
        menu.prepend(hint);
      }
      hint.textContent = phaseFilterNote(getCurrentLanguage());
    }
    menu.hidden = false;
    menu.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    positionFacetMenu(facet, menu);
  }
}

function attachFacetMenuOutsideListener() {
  if (_facetMenuOutsideListenerAttached || typeof document === 'undefined') return;
  document.addEventListener('click', (event) => {
    const bar = document.getElementById('facet-filter-bar');
    if (!bar || !event.target || bar.contains(event.target)) return;
    closeAllFacetMenus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') closeAllFacetMenus();
  });
  _facetMenuOutsideListenerAttached = true;
}

function syncThreatListViewStateFromDom() {
  const input = document.getElementById('search-input');
  if (input && input.value !== currentThreatSearchQuery) {
    currentThreatSearchQuery = String(input.value || '');
  }
  const activeChip = document.querySelector(
    '#facet-filter-bar .chip.active[data-action="setThreatFilter"]',
  );
  if (activeChip) {
    currentThreatFilter = normalizeThreatFilterValue(
      activeChip.getAttribute('data-val') || activeChip.textContent || currentThreatFilter,
    );
  }
}

export function applyThreatListView({ syncFromDom = true } = {}) {
  if (typeof document === 'undefined') return { total: 0, visible: 0 };
  if (syncFromDom) syncThreatListViewStateFromDom();
  const state = readCurrentThreatState();
  const query = currentThreatSearchQuery;
  const filter = normalizeThreatFilterValue(currentThreatFilter);
  let visible = 0;
  const threats = sortedActiveThreats();

  threats.forEach((threat) => {
    const id = Number(threat?.number || threat?.id);
    if (!Number.isInteger(id) || id < 1) return;
    const row = rowByThreatId(id);
    const entry = readRuntimeThreatEntry(state, threat);
    const matches =
      threatMatchesFilter(threat, filter, entry) && threatMatchesSearch(threat, query);
    if (row) {
      row.hidden = !matches;
      row.classList.toggle('threat-filter-hidden', !matches);
    }
    if (matches) visible += 1;
  });

  currentThreatFilter = filter;
  syncThreatSearchControls();
  updateThreatFilterChipState(filter);
  return { total: threats.length, visible };
}

export function setThreatSearch(query = '') {
  currentThreatSearchQuery = String(query || '');
  syncThreatSearchControls();
  const result = applyThreatListView({ syncFromDom: false });
  renderThreatSearchDropdown();
  return result;
}

export function clearThreatSearch() {
  currentThreatSearchQuery = '';
  syncThreatSearchControls();
  closeThreatSearchDropdown();
  return applyThreatListView({ syncFromDom: false });
}

export function setThreatFilter(filterType = 'all') {
  currentThreatFilter = normalizeThreatFilterValue(filterType);
  const result = applyThreatListView({ syncFromDom: false });
  renderThreatSearchDropdown();
  return result;
}

export function openThreatSearchDropdown() {
  syncThreatListViewStateFromDom();
  syncThreatSearchControls();
  renderThreatSearchDropdown();
}

export function closeThreatSearchDropdown() {
  const dropdown = document.getElementById('search-dropdown');
  if (!dropdown) return;
  dropdown.classList.remove('open');
}

function searchResultsLabel(count) {
  if (currentUiLanguage() === 'de') return `${count} ${count === 1 ? 'Treffer' : 'Treffer'}`;
  return `${count} ${count === 1 ? 'result' : 'results'}`;
}

function noSearchResultsLabel(query) {
  // The search only covers the active filter and the applied threat selection,
  // so the empty state names that scope and the way out.
  const fallback =
    currentUiLanguage() === 'de' ? `Keine Treffer für „${query}“` : `No results for “${query}”`;
  return translateMessage('threat.searchNoResults', fallback, { query });
}

export function renderThreatSearchDropdown() {
  if (typeof document === 'undefined') return;
  const dropdown = document.getElementById('search-dropdown');
  if (!dropdown) return;
  const query = String(currentThreatSearchQuery || '').trim();
  dropdown.replaceChildren();
  if (!query) {
    dropdown.classList.remove('open');
    return;
  }

  const state = readCurrentThreatState();
  const filter = normalizeThreatFilterValue(currentThreatFilter);
  const matches = sortedActiveThreats().filter(
    (threat) =>
      threatMatchesFilter(threat, filter, readRuntimeThreatEntry(state, threat)) &&
      threatMatchesSearch(threat, query),
  );

  if (matches.length) {
    const count = document.createElement('div');
    count.className = 'search-count';
    count.textContent = searchResultsLabel(matches.length);
    dropdown.appendChild(count);

    matches.forEach((threat) => {
      const id = Number(threat.number || threat.id);
      const item = document.createElement('div');
      item.className = 'search-item';
      item.setAttribute('role', 'button');
      item.tabIndex = 0;
      item.dataset.action = 'jumpToThreat';
      item.dataset.id = String(id);
      item.setAttribute('data-on-keydown', 'jumpToThreatKeyboard');

      const idEl = document.createElement('span');
      idEl.className = 'search-item-id';
      idEl.textContent = `#${id}`;

      const name = document.createElement('span');
      name.className = 'search-item-name';
      name.textContent = getRenderedThreatName(threat);

      const phase = document.createElement('span');
      const phaseMeta = getPhaseForThreat(threat);
      phase.className = `phase-badge ${phaseMeta?.cssClass || ''}`.trim();
      phase.textContent = getRenderedPhaseText(threat);

      item.append(idEl, name, phase);
      dropdown.appendChild(item);
    });
  } else {
    const empty = document.createElement('div');
    empty.className = 'search-empty';
    empty.textContent = noSearchResultsLabel(query);
    dropdown.appendChild(empty);
  }

  dropdown.classList.add('open');
}

function reviewCountText(key, count, fallbackOne, fallbackMany) {
  const one = count === 1;
  const fullKey = one ? `${key}One` : key;
  const translated = t(fullKey, { count });
  if (translated && translated !== fullKey) return translated;
  return (one ? fallbackOne : fallbackMany).replace('{count}', String(count));
}

function reviewText(key, fallback) {
  const translated = t(key);
  return translated && translated !== key ? translated : fallback;
}

/**
 * One jump entry of the review box (keyboard reachable, registered
 * `jumpToThreat` action).
 */
function reviewJumpItem(threat) {
  const item = document.createElement('div');
  item.className = 'pruef-item';
  item.dataset.action = 'jumpToThreat';
  // The jump handler resolves a numeric row id (tr<id>); a stable id such as
  // "T-048" maps to its numeric number, never to NaN.
  const rowId =
    Number(threat.number) || numberFromStableThreatId(threat.id) || Number(threat.id);
  item.dataset.id = String(rowId);
  item.setAttribute('role', 'button');
  item.tabIndex = 0;
  item.setAttribute('data-on-keydown', 'jumpToThreatKeyboard');

  const id = document.createElement('span');
  id.className = 'pi-id';
  id.textContent = `#${threat.number || threat.id}`;

  const name = document.createElement('span');
  name.textContent = getRenderedThreatName(threat);

  const phase = getPhaseForThreat(threat);
  const phaseBadge = document.createElement('span');
  phaseBadge.className = `phase-badge phase-badge--compact ${phase?.cssClass || ''}`.trim();
  phaseBadge.textContent = getRenderedPhaseText(threat);

  const group = getGroupForThreat(threat);
  const groupBadge = group ? document.createElement('span') : null;
  if (groupBadge) {
    groupBadge.className = 'phase-badge phase-badge--compact group-badge';
    groupBadge.textContent = groupLabel(group.id, t);
  }

  item.append(id, name, phaseBadge, ...(groupBadge ? [groupBadge] : []));
  return item;
}

function reviewSection(wrapper, { title, hint, items }) {
  const section = document.createElement('div');
  section.className = 'pruef-section';
  const titleEl = document.createElement('div');
  titleEl.className = 'pruef-title';
  titleEl.textContent = title;
  section.appendChild(titleEl);
  if (hint) {
    const hintEl = document.createElement('div');
    hintEl.className = 'pruef-hint';
    hintEl.textContent = hint;
    section.appendChild(hintEl);
  }
  items.forEach((item) => section.appendChild(item));
  wrapper.appendChild(section);
}

/**
 * Step-2 review box. Lists, each with a jump entry per threat:
 *  1. threats without a relevance decision;
 *  2. applicable threats without an assessed inherent risk (they keep Step 2
 *     open).
 * An open residual risk is reported as a count and does not block.
 */
function updateThreatReviewBox() {
  if (typeof document === 'undefined') return;
  const box = document.getElementById('pruef-box');
  if (!box) return;

  const threats = activeThreatsForProgress()
    .slice()
    .sort((a, b) => (a.number || a.id || 0) - (b.number || b.id || 0));
  const state = getState('threats') || {};
  const model = getActiveRiskModel();

  const missing = [];
  const inherentOpen = [];
  let completionBlocked = false;
  let residualOpen = 0;
  threats.forEach((threat) => {
    const entry = readRuntimeThreatEntry(state, threat) || defaultThreatEntry();
    if (readRelevant(entry) === null) {
      missing.push(threat);
      return;
    }
    const resolved = resolveThreat(entry, model);
    if (resolved.relevant !== true) return;
    // Only the inherent panel blocks (shared rule with completionOpen). An
    // open residual panel only counts as an incomplete residual figure.
    if (blocksStep2Completion(resolved)) completionBlocked = true;
    if (resolved.inherent.status !== 'assessed') inherentOpen.push(threat);
    if (resolved.residual.status !== 'assessed') residualOpen += 1;
  });
  // Rebuilding the box must not drop the keyboard focus of a jump entry.
  const active = document.activeElement;
  const focusedJumpId =
    active && typeof box.contains === 'function' && box.contains(active)
      ? active.getAttribute?.('data-id') || null
      : null;
  box.replaceChildren();

  const blocking = missing.length > 0;
  const open = completionBlocked;
  const wrapper = document.createElement('div');
  wrapper.className = blocking ? 'pruef-box err' : open ? 'pruef-box warn' : 'pruef-box ok';

  if (missing.length) {
    reviewSection(wrapper, {
      title: reviewCountText(
        'threat.review.missingTitle',
        missing.length,
        '1 threat without a relevance decision',
        '{count} threats without a relevance decision',
      ),
      hint: t('threat.review.missingHint'),
      items: missing.map((threat) => reviewJumpItem(threat)),
    });
  }
  if (inherentOpen.length) {
    reviewSection(wrapper, {
      title: reviewCountText(
        'threat.review.inherentOpenTitle',
        inherentOpen.length,
        '1 applicable threat without an assessed inherent risk',
        '{count} applicable threats without an assessed inherent risk',
      ),
      hint: reviewText(
        'threat.review.inherentOpenHint',
        'The threat assessment is complete once every applicable threat has an assessed inherent risk. Click to view:',
      ),
      items: inherentOpen.map((threat) => reviewJumpItem(threat)),
    });
  }
  if (!missing.length && !open) {
    reviewSection(wrapper, {
      title: residualOpen
        ? reviewText(
            'threat.review.completeResidualOpen',
            'All threats decided, inherent risks assessed',
          )
        : t('threat.review.allEvaluated'),
      hint: t('threat.review.completeHint'),
      items: [],
    });
  }
  if (residualOpen) {
    const note = document.createElement('div');
    note.className = 'pruef-hint pruef-hint--residual';
    note.textContent = reviewCountText(
      'threat.review.residualOpenHint',
      residualOpen,
      '1 applicable threat without an assessed residual risk. This does not block completing the assessment, but the residual figures stay incomplete.',
      '{count} applicable threats without an assessed residual risk. This does not block completing the assessment, but the residual figures stay incomplete.',
    );
    wrapper.appendChild(note);
  }

  box.appendChild(wrapper);
  if (focusedJumpId) {
    const target = Array.from(box.querySelectorAll('.pruef-item[data-action="jumpToThreat"]')).find(
      (item) => item.getAttribute('data-id') === focusedJumpId,
    );
    target?.focus?.();
  }
}

function getThreatByNumber(id) {
  const n = Number(id);
  const catalog = getCatalog();
  const baseThreat = Array.isArray(catalog?.threats)
    ? catalog.threats.find((threat) => Number(threat.number) === n) || null
    : null;
  return baseThreat || readCustomThreats().find((threat) => Number(threat.id) === n) || null;
}

/**
 * Rebuild only the locale-bound reference-evidence fragment in every rendered
 * threat row. `applyI18N()` can translate static table headings, but the row
 * content (official title, relation rationale, applicability, source labels
 * and review dates) is projected from bilingual evidence data at render time.
 * Replacing this narrow fragment keeps assessment inputs and expanded threat
 * rows untouched while ensuring a language switch never leaves stale cells.
 */
function refreshThreatReferenceEvidenceLanguage(root = document) {
  if (!root?.querySelectorAll) return;

  root.querySelectorAll('.threat-row').forEach((row, idx) => {
    const currentTags = row.querySelector('.mapping-reference-tags');
    const currentDetails = row.querySelector('details.reference-evidence-disclosure');
    if (!currentTags && !currentDetails) return;

    const threat = getThreatByNumber(threatIdFromRow(row, idx));
    if (!threat) return;

    const markup = renderThreatReferenceEvidenceHTML(threat);
    if (!markup) {
      currentDetails?.remove();
      currentTags?.remove();
      return;
    }

    const wasOpen = currentDetails?.open === true;
    const fragment = row.ownerDocument.createRange().createContextualFragment(markup);
    const nextTags = fragment.querySelector('.mapping-reference-tags');
    const nextDetails = fragment.querySelector('details.reference-evidence-disclosure');
    if (!nextTags || !nextDetails) return;
    nextDetails.open = wasOpen;

    currentDetails?.remove();
    if (currentTags) {
      currentTags.replaceWith(fragment);
    } else {
      row.querySelector('.threat-body')?.append(fragment);
    }
    applyI18N(row);
  });
}

/**
 * Rebuild the "Related threats" disclosure of every rendered threat row after
 * a language switch: the rationales are projected from bilingual data at
 * render time. The open state of the disclosure is kept.
 */
function refreshThreatRelationsLanguage(root = document) {
  if (!root?.querySelectorAll) return;
  root.querySelectorAll('.threat-row').forEach((row, idx) => {
    const current = row.querySelector('details.threat-relations');
    if (!current) return;
    const threat = getThreatByNumber(threatIdFromRow(row, idx));
    if (!threat) return;
    const markup = renderThreatRelationsHTML(threat);
    if (!markup) {
      current.remove();
      return;
    }
    const fragment = row.ownerDocument.createRange().createContextualFragment(markup);
    const next = fragment.querySelector('details.threat-relations');
    if (!next) return;
    next.open = current.open === true;
    current.replaceWith(next);
    applyI18N(next);
  });
}

function readRuntimeThreatEntry(state, threat) {
  return readThreatEntry(state, threat.id || threat.number);
}

function rowByThreatId(id) {
  return document.getElementById(`tr${Number(id)}`);
}

function setThreatRowExpanded(row, expanded) {
  if (!row) return false;
  const nextExpanded = Boolean(expanded);
  row.classList.toggle('expanded', nextExpanded);
  row.querySelectorAll('.threat-hdr, .threat-chevron').forEach((control) => {
    control.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
  });
  return nextExpanded;
}

function hasAssessmentControls(row) {
  if (!row) return false;
  const hasClassic = Boolean(
    row.querySelector('.shared-panel') && row.querySelector('.panels-grid'),
  );
  const hasV2 = Boolean(
    row.querySelector('.rkf-v2-triple') &&
    row.querySelector('.rkf-v2-panel[data-panel-type="inherent"]') &&
    row.querySelector('.rkf-v2-panel[data-panel-type="residual"]'),
  );
  return Boolean((hasClassic || hasV2) && row.querySelector('.comment-section'));
}

function needsModernThreatRender(listEl) {
  if (!listEl) return false;
  const rows = Array.from(listEl.querySelectorAll('.threat-row'));
  return (
    !listEl.dataset.rkfRendered ||
    rows.length === 0 ||
    rows.some((row) => !hasAssessmentControls(row))
  );
}

function replaceWithModernThreatRow(threatId) {
  const row = rowByThreatId(threatId);
  if (!row || hasAssessmentControls(row)) return row;

  const threat = getThreatByNumber(threatId);
  if (!threat) return row;

  const fragment = document.createRange().createContextualFragment(renderThreatRowHTML(threat));
  const nextRow = fragment.firstElementChild;
  if (!nextRow) return row;

  if (row.classList.contains('expanded')) {
    setThreatRowExpanded(nextRow, true);
  }

  row.replaceWith(nextRow);
  applyI18N(nextRow);
  setupThreatRow(nextRow, threatId);
  loadThreatStateFromStore();
  renderPlannedMitigations(threatId);
  return nextRow;
}

function setEntryForThreat(threatId, updater) {
  // Replacement, not merge: writers clear axes with explicit null; a deep
  // merge must never resurrect a cleared value.
  replaceState('threats', (slice) => {
    const current = readThreatEntry(slice, threatId);
    const next = updater(current);
    return withThreatEntry(slice, threatId, next);
  });
}

function setHeaderRiskPill(pill, text, className = 'r-none', hidden = false, fullText = '') {
  if (!pill) return;
  pill.hidden = hidden;
  pill.className = `risk-pill ${className}`;
  pill.textContent = text;
  // The pill column is narrow: a shortened status keeps its full wording as
  // tooltip and accessible name.
  if (fullText) {
    pill.title = fullText;
    pill.setAttribute('aria-label', fullText);
  } else {
    pill.removeAttribute('title');
    pill.removeAttribute('aria-label');
  }
}

function syncThreatHeaderPills(threatId, entry) {
  const row = rowByThreatId(threatId);
  if (!row) return;
  const id = Number(threatId);
  const inherentPill = row.querySelector(`#b-pill-${id}`);
  const residualPill = row.querySelector(`#n-pill-${id}`);
  const relevant = readRelevant(entry);

  if (relevant === true) {
    // Score and band only for an assessed panel (status resolver); an
    // open or partial panel shows its status, never a substitute 0.
    const model = getActiveRiskModel();
    const inherent = resolvePanel(entry, 'inherent', model);
    const residual = resolvePanel(entry, 'residual', model);
    const pillText = (prefix, ev) => {
      if (ev.status !== 'assessed') return `${prefix}: ${panelStatusChipLabel(ev.status, t)}`;
      if (!ev.band) return `${prefix}: ${panelStatusLabel(ev.status, t)}`;
      const band = resolveBandLabel(ev.band, t, getCurrentLanguage());
      return ev.score == null ? `${prefix}: ${band}` : `${prefix}: ${ev.score} - ${band}`;
    };
    const pillTitle = (panel, ev) =>
      ev.status === 'assessed' ? '' : panelStatusText(panel, ev.status, t);
    const pillClass = (ev) => (ev.status === 'assessed' ? ev.band?.cssClass || 'r-none' : 'r-none');
    setHeaderRiskPill(
      inherentPill,
      pillText('I', inherent),
      pillClass(inherent),
      false,
      pillTitle('inherent', inherent),
    );
    setHeaderRiskPill(
      residualPill,
      pillText('R', residual),
      pillClass(residual),
      false,
      pillTitle('residual', residual),
    );
    return;
  }

  const label =
    relevant === false
      ? t('risk.notRelevant') || 'Not relevant'
      : t('risk.notEvaluated') || 'Not evaluated';
  setHeaderRiskPill(inherentPill, label, 'r-none');
  setHeaderRiskPill(residualPill, label, 'r-none', true);
}

function syncThreatAssessmentGate(threatId, relevant) {
  const row = rowByThreatId(threatId);
  if (!row) return;

  const isRelevant = relevant === true;
  const isNotRelevant = relevant === false;
  row.classList.toggle('is-relevant', isRelevant);
  row.classList.toggle('is-not-relevant', isNotRelevant);
  row.classList.toggle('is-unreviewed', relevant === null);

  const assessment = row.querySelector('.threat-assessment-gated');
  if (assessment) {
    assessment.hidden = !isRelevant;
    assessment.querySelectorAll('button, input, select, textarea').forEach((control) => {
      control.disabled = !isRelevant;
    });
  }

  const nonRelevantPanel = row.querySelector('.non-relevance-panel');
  if (nonRelevantPanel) {
    nonRelevantPanel.hidden = !isNotRelevant;
    nonRelevantPanel.querySelectorAll('button, input, select, textarea').forEach((control) => {
      control.disabled = !isNotRelevant;
    });
  }
}

function syncThreatPresentation(threatId, entry) {
  const normalized = normalizeEntry(entry);
  const relevant = readRelevant(normalized);
  syncThreatAssessmentGate(threatId, relevant);
  syncThreatHeaderPills(threatId, normalized);
  syncThreatPanels(threatId, normalized);
}

/**
 * Score, band, status chip, note and actions of both panels of a row, read
 * from the store through the status resolver.
 */
function syncThreatPanels(threatId, entry) {
  const row = rowByThreatId(threatId);
  if (!row) return;
  const model = getActiveRiskModel();
  ['inherent', 'residual'].forEach((panelType) => {
    const panel = panelElement(row, panelType);
    if (panel) syncPanelAssessmentUi(panel, Number(threatId), panelType, entry, model);
  });
}

function panelElement(row, panelType) {
  const panel = row?.querySelector?.(`.panel[data-panel-type="${panelType}"]`);
  if (panel) return panel;
  const panels = row?.querySelectorAll?.('.panel') || [];
  return panels[panelType === 'inherent' ? 0 : 1] || null;
}

function syncAllThreatPresentation() {
  const threatsState = getState('threats') || {};
  document.querySelectorAll('.threat-row').forEach((row, idx) => {
    const threatId = threatIdFromRow(row, idx);
    const entry = readThreatEntry(threatsState, threatId) || defaultThreatEntry();
    syncThreatPresentation(threatId, entry);
  });
}

function syncRelevanceButtons(threatId, relevant) {
  const row = rowByThreatId(threatId);
  if (!row) return;
  row.querySelectorAll('.rel-btn').forEach((btn) => {
    const isYes = btn.dataset.rel === 'true' || btn.dataset.relevant === 'true';
    const active = isYes === relevant;
    btn.classList.toggle('yes', active && isYes);
    btn.classList.toggle('no', active && !isYes);
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  syncThreatAssessmentGate(threatId, relevant);
}

function openThreatAssessment(threatId) {
  const row = rowByThreatId(threatId);
  if (!row) return;
  setThreatRowExpanded(row, true);
}

function recommendedMitigationText(threatId, idx) {
  const threat = getThreatByNumber(threatId);
  const mitigation = threat?.recommendedMitigations?.[idx] ?? threat?.mit?.[idx];
  if (!mitigation) return '';
  if (typeof mitigation === 'string') return mitigation;
  return translateWithFallback(
    mitigation.labelKey,
    mitigation.label,
    mitigation.title,
    mitigation.text,
  );
}

function recommendedMitigationControlId(threatId, idx) {
  const threat = getThreatByNumber(threatId);
  const mitigation = threat?.recommendedMitigations?.[idx] ?? threat?.mit?.[idx];
  return typeof mitigation?.id === 'string' ? mitigation.id.trim() : '';
}

/** Read-only resolver of planned items without controlId of one shipped threat. */
function plannedControlIdResolver(threatId) {
  const threat = getThreatByNumber(threatId);
  return (item) => resolveShippedPlannedControlId(threat, item);
}

/**
 * Compare planned catalogue recommendations by their stable identity. Text is
 * deliberately only a fallback for shipped-catalogue items whose project
 * snapshot has no controlId. Imported controls never enable
 * that fallback, so equal visible titles cannot suppress distinct controls.
 *
 * `resolveControlId(item)` (mitigation-ID resolution) extends the
 * shipped-catalogue fallback: an item without controlId whose text resolves to
 * the expected control (normalised current label or a known alternative label) is the same
 * recommendation. It only applies together with `allowTextFallback`.
 */
export function matchesPlannedRecommendationIdentity(
  item,
  {
    controlId = '',
    text = '',
    allowTextFallback = false,
    resolveControlId = null,
  } = {},
) {
  if (item?.source !== 'recommended') return false;
  const expectedControlId = String(controlId || '').trim();
  const itemControlId = String(item?.controlId || '').trim();
  if (expectedControlId) {
    if (itemControlId) return itemControlId === expectedControlId;
    if (!allowTextFallback) return false;
    if (String(item?.text || '') === String(text || '')) return true;
    return (
      typeof resolveControlId === 'function' &&
      resolveControlId(item) === expectedControlId
    );
  }
  if (itemControlId) return false;
  return String(item?.text || '') === String(text || '');
}

function customizationRuntime() {
  const runtime = globalThis.__rkfCustomizationRuntime;
  return runtime && typeof runtime === 'object' ? runtime : null;
}

function stableThreatIdForNumber(threatId) {
  const threat = getThreatByNumber(threatId);
  return String(threat?.id || `T-${String(Number(threatId)).padStart(3, '0')}`);
}

function customControlPresentation(controlId) {
  if (!controlId) return null;
  const runtime = customizationRuntime();
  return runtime?.getControlPresentation?.(controlId, getCurrentLanguage()) || null;
}

function renderPlannedMitigations(threatId) {
  const state = getState('threats') || {};
  const entry = readThreatEntry(state, threatId);
  const items = readPlannedItems(entry);
  const container = document.getElementById(`planned-chips-${Number(threatId)}`);
  if (!container) return;
  container.replaceChildren();
  if (!items.length) {
    const empty = document.createElement('span');
    empty.className = 'planned-empty-hint';
    empty.dataset.i18n = 'threat.plannedEmptyHint';
    empty.textContent =
      t('threat.plannedEmptyHint') ||
      'No planned mitigations yet. Add from catalog above or enter custom below.';
    container.appendChild(empty);
    return;
  }
  const threat = getThreatByNumber(threatId);
  items.forEach((item, idx) => {
    const displayText = resolvePlannedMitigationDisplayText(threat, item);
    const chip = document.createElement('span');
    chip.className = `planned-chip planned-chip-${item.source === 'recommended' ? 'rec' : 'custom'}`;
    if (item.controlId) chip.dataset.controlId = item.controlId;
    const text = document.createElement('span');
    text.className = 'planned-chip-text';
    text.textContent = displayText;
    chip.appendChild(text);
    const adopt = document.createElement('button');
    adopt.type = 'button';
    adopt.className = 'measure-adopt-btn planned-chip-adopt';
    adopt.dataset.action = 'adoptMeasureFromPlannedItem';
    adopt.dataset.id = String(threatId);
    adopt.dataset.source = item.source === 'recommended' ? 'recommended' : 'custom';
    adopt.dataset.text = displayText;
    if (item.controlId) adopt.dataset.controlId = item.controlId;
    // data-status: mirrors PlannedMitigationItem.status (state-shape.ts) when
    // set (e.g. taken over by an import). It lets a measures-aware adoption
    // (step2-measure-actions.js) derive the target measure
    // status without this (measures-unaware) module knowing the measure
    // vocabulary.
    adopt.dataset.status = item.status || '';
    adopt.dataset.i18n = 'measures.action.adoptFromCatalog';
    adopt.textContent = t('measures.action.adoptFromCatalog') || 'Adopt as measure';
    chip.appendChild(adopt);
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'planned-chip-remove';
    remove.dataset.action = 'removePlannedMitigation';
    remove.dataset.id = String(threatId);
    remove.dataset.idx = String(idx);
    // data-text: lets a measures-aware override of this action (step2-measure-
    // actions.js) look up a possibly-adopted measure by
    // threatId+text WITHOUT this (measures-unaware) module having to know
    // about it - no DOM traversal into sibling nodes needed either.
    remove.dataset.text = displayText;
    remove.dataset.source = item.source === 'recommended' ? 'recommended' : 'custom';
    if (item.controlId) remove.dataset.controlId = item.controlId;
    remove.title = t('common.remove') || 'Remove';
    remove.setAttribute('aria-label', t('common.remove') || 'Remove');
    remove.dataset.i18nAttr = 'title';
    remove.dataset.i18nAttrKey = 'common.remove';
    chip.appendChild(remove);
    container.appendChild(chip);
  });
}

function syncRecommendedMitigationTags(threatId) {
  const state = getState('threats') || {};
  const items = readPlannedItems(readThreatEntry(state, threatId));
  const resolveControlId = plannedControlIdResolver(threatId);
  document
    .querySelectorAll(
      `#rec-mit-${Number(threatId)} .rec-mit-tag, #custom-rec-mit-${Number(threatId)} .rec-mit-tag`,
    )
    .forEach((tag) => {
      const idx = Number(tag.dataset.idx);
      const importedControlId = tag.dataset.controlId || '';
      const controlId = importedControlId || recommendedMitigationControlId(threatId, idx);
      const text = controlId ? '' : recommendedMitigationText(threatId, idx);
      const added = items.some((item) =>
        matchesPlannedRecommendationIdentity(item, {
          controlId,
          text: text || recommendedMitigationText(threatId, idx),
          allowTextFallback: !importedControlId,
          resolveControlId,
        }),
      );
      tag.classList.toggle('rec-mit-added', added);
      const title = added
        ? getCurrentLanguage() === 'en'
          ? 'Already added'
          : 'Bereits hinzugefügt'
        : t('mitigation.clickToAdd') || 'Click to add';
      tag.title = title;
      const action = tag.querySelector('.rkf-custom-control-add');
      if (action) {
        action.title = title;
        const label = customControlPresentation(controlId)?.title || '';
        action.setAttribute('aria-label', label ? `${title}: ${label}` : title);
      }
      const plus = tag.querySelector('.rec-mit-plus');
      if (plus) plus.textContent = added ? '✓' : '+';
    });
}

function readTrackedMitigations() {
  return readRuntimeTrackedMitigations().map(normalizeTrackedMitigation);
}

function readCustomThreats() {
  return readRuntimeCustomThreats()
    .map(normalizeCustomThreat)
    .filter((item) => item.id > 0);
}

function writeCustomThreats(items) {
  const next = Array.isArray(items)
    ? items.map(normalizeCustomThreat).filter((item) => item.id > 0)
    : [];
  return writeRuntimeCustomThreats(next);
}

function normalizeCustomThreat(item) {
  const raw = item && typeof item === 'object' ? item : {};
  const mappings = normalizeThreatReferenceMappings(raw).mappings;
  const mappingText = (frameworkId) => {
    const entries = Array.isArray(mappings[frameworkId]) ? mappings[frameworkId] : [];
    return entries.length ? entries.join('; ') : 'N/A';
  };
  const id = Number(raw.id);
  const normalizedPhaseId = normalizePhaseId(raw.phaseId || raw.phase || raw.phaseLabel);
  const phaseId = getPhase(normalizedPhaseId) ? normalizedPhaseId : 'production';
  const phaseMeta = getPhase(phaseId);
  const phase = displayPhaseLabel([phaseMeta?.id, raw.phaseLabel, raw.phase], t, 'production');
  const type = ['tech', 'org', 'both'].includes(raw.type) ? raw.type : 'tech';
  const mitigations = Array.isArray(raw.mit) ? raw.mit : String(raw.mit || '').split(',');
  return {
    id: Number.isInteger(id) && id > 0 ? id : 0,
    number: Number.isInteger(id) && id > 0 ? id : 0,
    name: String(raw.name || '').trim(),
    phaseId,
    phase,
    phaseLabel: phase,
    type,
    riskType: type,
    desc: String(raw.desc || raw.description || 'Custom threat.').trim() || 'Custom threat.',
    description: String(raw.desc || raw.description || 'Custom threat.').trim() || 'Custom threat.',
    mit: mitigations.map((value) => String(value || '').trim()).filter(Boolean),
    mappings,
    owasp: mappingText('owasp'),
    nist: mappingText('nist'),
    mitre: mappingText('mitre'),
    eu_ai_act: mappingText('euAiAct'),
    iso42001: mappingText('iso42001'),
    iso27001: mappingText('iso27001'),
    bsi: mappingText('bsi'),
    biml: mappingText('biml'),
    custom: true,
  };
}

function nextCustomThreatId() {
  const runtimeId = Number(nextRuntimeCustomThreatId());
  if (Number.isInteger(runtimeId) && runtimeId > 0) return runtimeId;

  const existing = new Set([
    ...readCustomThreats().map((item) => item.id),
    ...(getCatalog()?.threats || []).map((item) => Number(item.number)),
  ]);
  let id = 101;
  while (existing.has(id)) id += 1;
  return id;
}

/**
 * Read fallback and the entry of a new custom threat: the canonical
 * empty entry with `null` axes and the assessment-state block. A new threat
 * starts unassessed; the global protection level is an explicit action
 * (applyGlobalS), not a hidden default.
 */
function defaultThreatEntry() {
  return blankEntry();
}

/**
 * Axis value from an input (select value, segment value, handler argument):
 * an empty string, `null`/`undefined` or a non-finite value clears the axis
 * (`null`); `Number('')` would otherwise write a 0 that reads as assessed.
 */
function axisInputValue(value) {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function writeTrackedMitigations(items) {
  const next = Array.isArray(items) ? items.map(normalizeTrackedMitigation) : [];
  return writeRuntimeTrackedMitigations(next);
}

function normalizeTrackedMitigation(item) {
  const raw = item && typeof item === 'object' ? item : {};
  return {
    id: String(raw.id || ''),
    name: String(raw.name || ''),
    verantwortlich: String(raw.verantwortlich || ''),
    faellig: String(raw.faellig || ''),
    status: ['offen', 'umsetzung', 'done'].includes(raw.status) ? raw.status : 'offen',
    threats: Array.isArray(raw.threats)
      ? raw.threats.map(Number).filter((n) => Number.isInteger(n) && n > 0)
      : [],
  };
}

function nextTrackedMitigationId() {
  const runtimeId = nextRuntimeTrackedMitigationId();
  if (runtimeId) return runtimeId;

  const existing = new Set(readTrackedMitigations().map((item) => item.id));
  let n = 1;
  while (existing.has(`m${n}`)) n += 1;
  return `m${n}`;
}

export function renderMitigationTracking() {
  const card = document.getElementById('mitigation-tracking-card');
  if (card) card.hidden = true;
  return;
}

export function setThreatRelevance(threatId, relevant) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return;
  const previous = cloneValue(getState('threats') || {});
  setEntryForThreat(id, (entry) => withRelevant(entry, !!relevant));
  replaceWithModernThreatRow(id);
  const entry = readThreatEntry(getState('threats'), id) || defaultThreatEntry();
  syncRelevanceButtons(id, !!relevant);
  syncThreatPresentation(id, entry);
  if (relevant) openThreatAssessment(id);
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
  renderMitigationTracking();
  setLastUndo(
    () => restoreThreatSnapshot(previous),
    relevant
      ? undoToastMessage('toast.threatMarkedRelevant', 'Threat marked relevant')
      : undoToastMessage('toast.threatMarkedNotRelevant', 'Threat marked not relevant'),
  );
}

function isThreatHeaderControlEvent(event, header) {
  const control = event?.target?.closest?.(
    'button, a, input, select, textarea, label, [data-action]',
  );
  if (!control || control === header) return false;
  return !control.closest?.('.threat-chevron, .chevron');
}

export function toggleThreatRowById(threatId) {
  const row = replaceWithModernThreatRow(threatId) || rowByThreatId(threatId);
  if (row) {
    setThreatRowExpanded(row, !row.classList.contains('expanded'));
  }
}

/**
 * Threats marked as relevant, as candidates for the open-items detector.
 *
 * Returns already resolved display names, because only this module knows the
 * catalogue, the profile filter and custom threats; open-items.js thereby
 * stays free of catalogue and i18n dependencies (see its module header).
 *
 * @returns {Array<{threatId:number,label:string,severity?:string}>}
 */
export function relevantThreatCandidates() {
  const state = getState('threats') || {};
  return activeThreatsForProgress()
    .map((threat) => {
      const id = Number(threat?.number);
      if (!Number.isInteger(id) || id < 1) return null;
      const entry = readThreatEntry(state, id);
      if (entry?.relevant !== true) return null;
      return { threatId: id, label: getRenderedThreatName(threat) };
    })
    .filter(Boolean);
}

export function jumpToThreatById(threatId) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return false;
  closeThreatSearchDropdown();
  if (currentThreatSearchQuery) clearThreatSearch();
  if (currentThreatFilter !== 'all') setThreatFilter('all');
  const row = replaceWithModernThreatRow(id) || rowByThreatId(id);
  if (!row) return false;
  setThreatRowExpanded(row, true);
  row.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
  row.classList.remove('flashing');
  void row.offsetWidth;
  row.classList.add('flashing');
  row.classList.add('anchor-flash');
  row.addEventListener?.(
    'animationend',
    () => {
      row.classList.remove('flashing');
      row.classList.remove('anchor-flash');
    },
    { once: true },
  );
  return true;
}

export function copyThreatDeepLink(threatId, event) {
  event?.stopPropagation?.();
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1 || typeof window === 'undefined') return;
  const link = new URL(window.location.href);
  link.searchParams.set('threat', String(id));
  const url = link.href;
  const threat = getThreatByNumber(id);
  const name = threat ? getRenderedThreatName(threat) : `#${id}`;
  const copied = navigator?.clipboard?.writeText
    ? navigator.clipboard.writeText(url)
    : Promise.reject(new Error('clipboard unavailable'));
  copied
    .then(() =>
      toast(translateMessage('toast.linkCopied', `Link copied: ${name}`, { name }), 'success'),
    )
    .catch(() =>
      toast(translateMessage('toast.linkFallback', `Link: ${url}`, { url }), 'warning', 12000),
    );
}

export function setThreatProtectionLevel(threatId, value) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return;
  setEntryForThreat(id, (entry) => withS(entry, axisInputValue(value)));
  const entry = readThreatEntry(getState('threats'), id) || defaultThreatEntry();
  const row = rowByThreatId(id);
  if (row) {
    updateThreatScore(row, id, 'inherent');
    updateThreatScore(row, id, 'residual');
  }
  syncThreatHeaderPills(id, entry);
  updateThreatReviewBox();
}

export function setThreatRiskFactor(threatId, fKey, field, value) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return;
  const panelType = fKey === 'brutto' || fKey === 'inherent' ? 'inherent' : 'residual';
  if (field !== 'lto' && field !== 'vf') return;
  const next = axisInputValue(value);
  const writer = (entry) =>
    panelType === 'inherent'
      ? withInherentField(entry, field, next)
      : withResidualField(entry, field, next);
  setEntryForThreat(id, writer);
  const row = rowByThreatId(id);
  if (row) {
    updateThreatScore(row, id, panelType);
    // "Use inherent risk as residual risk" depends on the inherent status.
    if (panelType === 'inherent') updateThreatScore(row, id, 'residual');
  }
  syncThreatHeaderPills(id, readThreatEntry(getState('threats'), id) || defaultThreatEntry());
  updateThreatReviewBox();
}

/**
 * Set a single axis value for a configurable (non-LTO/VF) risk model, e.g. a
 * 3×3 likelihood×impact matrix. The value is clamped to the axis scale, written
 * to the generic per-axis store, and the panel score/pill is refreshed.
 * @param {number} threatId
 * @param {'inherent'|'residual'} panel
 * @param {string} axisKey
 * @param {number|string} value
 */
export function setThreatAxisValue(threatId, panel, axisKey, value) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return;
  const panelType = panel === 'residual' ? 'residual' : 'inherent';
  const axis = axisByKey(getActiveRiskModel(), axisKey);
  if (!axis) return;
  const next = axisInputValue(value);
  const writer = (entry) => withPanelAxisValue(entry, panelType, axisKey, next);
  setEntryForThreat(id, writer);
  const row = rowByThreatId(id);
  if (row) {
    // Shared axes (e.g. protection level S) and the inherent status (for
    // "Use inherent risk as residual risk") affect both panels.
    updateThreatScore(row, id, 'inherent');
    updateThreatScore(row, id, 'residual');
  }
  syncThreatHeaderPills(id, readThreatEntry(getState('threats'), id) || defaultThreatEntry());
  updateThreatReviewBox();
}

export function setThreatJustification(threatId, text) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return;
  setEntryForThreat(id, (entry) => withJustification(entry, String(text || '')));
}

export function setThreatNonRelevanceJustification(threatId, text) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return;
  setEntryForThreat(id, (entry) => withNonRelevanceJustification(entry, String(text || '')));
}

export function addRecommendedMitigation(threatId, idx) {
  const id = Number(threatId);
  const index = Number(idx);
  const text = recommendedMitigationText(id, index);
  const controlId = recommendedMitigationControlId(id, index);
  if (!text) return;
  const previous = cloneValue(getState('threats') || {});
  const resolveControlId = plannedControlIdResolver(id);
  let changed = false;
  setEntryForThreat(id, (entry) => {
    const items = readPlannedItems(entry);
    if (
      items.some((item) =>
        matchesPlannedRecommendationIdentity(item, {
          controlId,
          text,
          allowTextFallback: true,
          resolveControlId,
        }),
      )
    )
      return withPlannedItems(entry, items);
    changed = true;
    return withPlannedItems(entry, [
      ...items,
      { source: 'recommended', text, ...(controlId ? { controlId } : {}) },
    ]);
  });
  renderPlannedMitigations(id);
  syncRecommendedMitigationTags(id);
  if (!changed) {
    toast(
      translateMessage('toast.mitigationAlreadyPlanned', 'This mitigation is already planned.'),
      'info',
    );
    return;
  }
  setLastUndo(
    () => restoreThreatSnapshot(previous),
    undoToastMessage('toast.mitigationAdded', 'Planned mitigation added.'),
  );
}

// Count-aware toast for bulk-added recommendations (singular key variant).
function recommendedMitigationsAddedMessage(count) {
  if (count === 1) {
    return undoToastMessage(
      'toast.recommendedMitigationsAddedOne',
      '1 recommended mitigation added to the plan.',
      { count },
    );
  }
  return undoToastMessage(
    'toast.recommendedMitigationsAdded',
    '{count} recommended mitigations added to the plan.',
    { count },
  );
}

export function addAllRecommendedMitigations(threatId) {
  const id = Number(threatId);
  const threat = getThreatByNumber(id);
  if (!threat) return;
  const previous = cloneValue(getState('threats') || {});
  const resolveControlId = plannedControlIdResolver(id);
  let added = 0;
  setEntryForThreat(id, (entry) => {
    const items = readPlannedItems(entry);
    const next = [...items];
    threat.recommendedMitigations?.forEach((_, idx) => {
      const text = recommendedMitigationText(id, idx);
      const controlId = recommendedMitigationControlId(id, idx);
      if (
        text &&
        !next.some((item) =>
          matchesPlannedRecommendationIdentity(item, {
            controlId,
            text,
            allowTextFallback: true,
            resolveControlId,
          }),
        )
      ) {
        next.push({ source: 'recommended', text, ...(controlId ? { controlId } : {}) });
        added += 1;
      }
    });
    return withPlannedItems(entry, next);
  });
  renderPlannedMitigations(id);
  syncRecommendedMitigationTags(id);
  if (!added) {
    toast(
      translateMessage(
        'toast.recommendedMitigationsAlreadyPlanned',
        'All recommended mitigations are already planned.',
      ),
      'info',
    );
    return;
  }
  setLastUndo(() => restoreThreatSnapshot(previous), recommendedMitigationsAddedMessage(added));
}

/**
 * Add one verified, project-bound consultant control to the normal planned
 * mitigation list. The feature runtime owns the imported content; this shared
 * module only consumes its neutral lookup seam and persists the stable ID.
 */
export function addControlRecommendationById(threatId, controlId) {
  const id = Number(threatId);
  const stableId = stableThreatIdForNumber(id);
  const runtime = customizationRuntime();
  const control = runtime?.getControl?.(controlId);
  if (
    !control ||
    !Array.isArray(control.sourceThreatIds) ||
    !control.sourceThreatIds.includes(stableId)
  ) {
    return false;
  }
  const presentation = runtime.getControlPresentation?.(controlId, getCurrentLanguage());
  const text = String(presentation?.title || controlId).trim();
  if (!text) return false;

  const previous = cloneValue(getState('threats') || {});
  let changed = false;
  setEntryForThreat(id, (entry) => {
    const items = readPlannedItems(entry);
    if (items.some((item) => matchesPlannedRecommendationIdentity(item, { controlId, text }))) {
      return withPlannedItems(entry, items);
    }
    changed = true;
    return withPlannedItems(entry, [
      ...items,
      { source: 'recommended', text, controlId: String(controlId) },
    ]);
  });
  renderPlannedMitigations(id);
  syncRecommendedMitigationTags(id);
  if (changed) {
    setLastUndo(
      () => restoreThreatSnapshot(previous),
      undoToastMessage('toast.mitigationAdded', 'Planned mitigation added.'),
    );
  }
  return changed;
}

/** Add every verified consultant control linked to the selected threat. */
export function addAllControlRecommendationsForThreat(threatId) {
  const id = Number(threatId);
  const stableId = stableThreatIdForNumber(id);
  const runtime = customizationRuntime();
  const controls = runtime?.listForThreat?.(stableId) || [];
  if (!Array.isArray(controls) || !controls.length) return 0;

  const previous = cloneValue(getState('threats') || {});
  let added = 0;
  setEntryForThreat(id, (entry) => {
    const next = [...readPlannedItems(entry)];
    for (const control of controls) {
      const controlId = String(control?.id || '');
      if (
        !controlId ||
        !Array.isArray(control?.sourceThreatIds) ||
        !control.sourceThreatIds.includes(stableId) ||
        next.some((item) => matchesPlannedRecommendationIdentity(item, { controlId }))
      ) {
        continue;
      }
      const text = String(
        runtime.getControlPresentation?.(controlId, getCurrentLanguage())?.title || controlId,
      ).trim();
      if (!text) continue;
      next.push({ source: 'recommended', text, controlId });
      added += 1;
    }
    return withPlannedItems(entry, next);
  });
  renderPlannedMitigations(id);
  syncRecommendedMitigationTags(id);
  if (added) {
    setLastUndo(() => restoreThreatSnapshot(previous), recommendedMitigationsAddedMessage(added));
  }
  return added;
}

export function addCustomPlannedMitigation(threatId) {
  const id = Number(threatId);
  const input = document.getElementById(`planned-input-${id}`);
  const text = input?.value?.trim?.() || '';
  if (!text) return;
  const previous = cloneValue(getState('threats') || {});
  setEntryForThreat(id, (entry) =>
    withPlannedItems(entry, [...readPlannedItems(entry), { source: 'custom', text }]),
  );
  input.value = '';
  renderPlannedMitigations(id);
  syncRecommendedMitigationTags(id);
  setLastUndo(
    () => restoreThreatSnapshot(previous),
    undoToastMessage('toast.mitigationAdded', 'Planned mitigation added.'),
  );
}

/**
 * Remove one planned mitigation. Callers that pair the removal with a register
 * change pass `undoMessage` (one combined undo toast instead of two stacked
 * toasts) or `undo: false` when the paired change cannot be undone, so the
 * offered "Undo" never restores only half of the action.
 *
 * @param {number|string} threatId
 * @param {number|string} idx
 * @param {{ undo?: boolean, undoMessage?: string }} [options]
 * @returns {boolean} true when an item was removed
 */
export function removePlannedMitigation(threatId, idx, options = {}) {
  const id = Number(threatId);
  const index = Number(idx);
  if (!Number.isInteger(index) || index < 0) return false;
  const previous = cloneValue(getState('threats') || {});
  setEntryForThreat(id, (entry) =>
    withPlannedItems(
      entry,
      readPlannedItems(entry).filter((_, itemIdx) => itemIdx !== index),
    ),
  );
  renderPlannedMitigations(id);
  syncRecommendedMitigationTags(id);
  if (options.undo === false) {
    // An older undo snapshot would restore the removed item as well.
    clearLastUndo();
    return true;
  }
  setLastUndo(
    () => restoreThreatSnapshot(previous),
    options.undoMessage ||
      undoToastMessage('toast.mitigationRemoved', 'Planned mitigation removed.'),
  );
  return true;
}

export function addTrackedMitigation() {
  const previous = cloneValue(readTrackedMitigations());
  const id = nextTrackedMitigationId();
  collapsedTrackedMitigationIds.delete(id);
  writeTrackedMitigations([
    ...readTrackedMitigations(),
    { id, name: '', verantwortlich: '', faellig: '', status: 'offen', threats: [] },
  ]);
  renderMitigationTracking();
  setTimeout(() => document.getElementById(`mt-name-${id}`)?.focus?.(), 50);
  setLastUndo(
    () => {
      writeTrackedMitigations(previous || []);
      renderMitigationTracking();
    },
    undoToastMessage('toast.mitigationTrackingAdded', 'Mitigation tracking row added'),
  );
}

export function deleteTrackedMitigation(id) {
  const key = String(id || '');
  if (!key) return;
  const items = readTrackedMitigations();
  const previous = cloneValue(items);
  const wasCollapsed = collapsedTrackedMitigationIds.has(key);
  collapsedTrackedMitigationIds.delete(key);
  writeTrackedMitigations(items.filter((item) => item.id !== key));
  renderMitigationTracking();
  setLastUndo(
    () => {
      if (wasCollapsed) collapsedTrackedMitigationIds.add(key);
      writeTrackedMitigations(previous || []);
      renderMitigationTracking();
    },
    undoToastMessage('toast.mitigationRemoved', 'Planned mitigation removed.'),
  );
}

export function toggleTrackedMitigationRow(id) {
  const key = String(id || '');
  if (!key) return;
  if (collapsedTrackedMitigationIds.has(key)) collapsedTrackedMitigationIds.delete(key);
  else collapsedTrackedMitigationIds.add(key);
  renderMitigationTracking();
  setTimeout(() => document.getElementById(`mt-toggle-${key}`)?.focus?.(), 0);
}

export function updateMitigationTracking(id, field, value, element) {
  const key = String(id || '');
  const prop = String(field || '');
  if (!key || !['name', 'verantwortlich', 'faellig', 'status'].includes(prop)) return;
  if (prop === 'status' && element) {
    element.className =
      'massn-status ' +
      (value === 'umsetzung'
        ? 'status-umsetzung'
        : value === 'done'
          ? 'status-done'
          : 'status-offen');
  }
  writeTrackedMitigations(
    readTrackedMitigations().map((item) =>
      item.id === key ? normalizeTrackedMitigation({ ...item, [prop]: String(value || '') }) : item,
    ),
  );
}

export function toggleMitigationThreatLink(massnId, threatId, checked) {
  const key = String(massnId || '');
  const id = Number(threatId);
  if (!key || !Number.isInteger(id) || id < 1) return;
  writeTrackedMitigations(
    readTrackedMitigations().map((item) => {
      if (item.id !== key) return item;
      const linked = new Set(item.threats || []);
      if (checked) linked.add(id);
      else linked.delete(id);
      return normalizeTrackedMitigation({ ...item, threats: [...linked].sort((a, b) => a - b) });
    }),
  );
}

export function renderCustomThreats() {
  const list = document.getElementById('custom-threat-list');
  const badge = document.getElementById('custom-count-badge');
  const legend = document.getElementById('legend-custom-count');
  const items = readCustomThreats();
  renderCatalogVersionHistory();
  if (badge) {
    badge.textContent = String(items.length);
    badge.hidden = !items.length;
  }
  if (legend) legend.textContent = `(${items.length})`;
  if (!list) return;
  if (!items.length) {
    list.replaceChildren();
    return;
  }
  const rows = items.map((threat) => {
    const item = document.createElement('div');
    item.className = 'custom-threat-item';

    const id = document.createElement('span');
    id.className = 'ct-id';
    id.textContent = `#${threat.id}`;

    const name = document.createElement('span');
    name.className = 'ct-name';
    name.textContent = threat.name;

    const phase = document.createElement('span');
    const phaseMeta = getPhaseForThreat(threat);
    phase.className = `phase-badge ${phaseMeta?.cssClass || 'phase-PROD'}`;
    phase.textContent = phaseMeta
      ? displayPhaseLabel([phaseMeta.id, threat.phaseLabel, threat.phase], t, 'production')
      : displayPhaseLabel([threat.phaseLabel, threat.phase, threat.phaseId], t, 'production');

    const custom = document.createElement('span');
    custom.className = 'custom-badge';
    custom.dataset.i18n = 'catalog.custom';
    custom.textContent = t('catalog.custom') || 'Custom';

    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ct-delete-btn';
    button.dataset.action = 'deleteCustomThreatEntry';
    button.dataset.id = String(threat.id);
    button.dataset.i18n = 'threat.custom.remove';
    button.textContent = t('threat.custom.remove') || 'Remove Custom Threat';

    item.append(id, name, phase, custom, button);
    return item;
  });
  list.replaceChildren(...rows);
}

function renderCustomThreatRows() {
  const listEl = document.getElementById('threat-list');
  if (!listEl) return;
  listEl.querySelectorAll('.threat-row.custom-threat').forEach((row) => row.remove());
  const items = readCustomThreats();
  if (!items.length) {
    renderCustomThreats();
    applyThreatListView();
    return;
  }
  const fragment = document
    .createRange()
    .createContextualFragment(items.map((threat) => renderThreatRowHTML(threat)).join(''));
  listEl.appendChild(fragment);
  applyI18N(listEl);
  renderCustomThreats();
  applyThreatListView();
}

export function addCustomThreat() {
  const name = document.getElementById('ct-name')?.value?.trim?.() || '';
  if (!name) {
    toast(
      translateMessage('toast.threatNameRequired', 'Please enter a name for the threat.'),
      'warning',
    );
    document.getElementById('ct-name')?.focus?.();
    return;
  }
  const currentCustomThreats = readCustomThreats();
  const previousThreats = cloneValue(getState('threats') || {});
  const previousCustomThreats = cloneValue(currentCustomThreats);
  const previousCatalogVersions = cloneValue(readRuntimeCatalogVersions());
  const id = nextCustomThreatId();
  const threat = normalizeCustomThreat({
    id,
    name,
    phase: document.getElementById('ct-phase')?.value || 'Production',
    type: document.getElementById('ct-type')?.value || 'tech',
    desc:
      document.getElementById('ct-desc')?.value?.trim?.() ||
      t('threat.custom.defaultDesc') ||
      'Custom threat.',
    mit: String(document.getElementById('ct-mit')?.value || '').split(','),
    owasp: document.getElementById('ct-owasp')?.value?.trim?.() || 'N/A',
    mitre: document.getElementById('ct-mitre')?.value?.trim?.() || 'N/A',
    custom: true,
  });
  writeCustomThreats([...currentCustomThreats, threat]);
  logCatalogChange('added', name);
  const entry = defaultThreatEntry();
  setEntryForThreat(id, () => entry);
  ['ct-name', 'ct-desc', 'ct-mit', 'ct-owasp', 'ct-mitre'].forEach((fieldId) => {
    const field = document.getElementById(fieldId);
    if (field) field.value = '';
  });
  const phase = document.getElementById('ct-phase');
  const type = document.getElementById('ct-type');
  const form = document.getElementById('custom-form');
  if (phase) phase.value = 'Production';
  if (type) type.value = 'tech';
  if (form) form.hidden = true;
  renderCustomThreatRows();
  renderMitigationTracking();
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
  const row = document.getElementById(`tr${id}`);
  if (row && !row.hidden) {
    setThreatRowExpanded(row, true);
    setupThreatRow(row, id);
    setTimeout(() => {
      row.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
      row.classList.add('anchor-flash');
      row.addEventListener?.('animationend', () => row.classList.remove('anchor-flash'), {
        once: true,
      });
    }, 80);
  }
  setLastUndo(
    () =>
      restoreThreatAndCustomSnapshot(
        previousThreats,
        previousCustomThreats,
        previousCatalogVersions,
      ),
    undoToastMessage('toast.threatAdded', 'Custom threat “{name}” added.', { name }),
  );
}

export function toggleCustomThreatForm() {
  const form = document.getElementById('custom-form');
  if (!form) return;
  form.hidden = !form.hidden;
  if (!form.hidden) document.getElementById('ct-name')?.focus?.();
}

export function deleteCustomThreatEntry(threatId) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return;
  const previousThreats = cloneValue(getState('threats') || {});
  const previousCustomThreats = cloneValue(readCustomThreats());
  const previousCatalogVersions = cloneValue(readRuntimeCatalogVersions());
  const removedThreat = readCustomThreats().find((threat) => threat.id === id);
  const removedName = removedThreat?.name || `#${id}`;
  writeCustomThreats(readCustomThreats().filter((threat) => threat.id !== id));
  logCatalogChange('removed', removedName);
  replaceState('threats', (slice) => {
    const next = { ...(slice || {}) };
    delete next[id];
    delete next[String(id)];
    return next;
  });
  document.getElementById(`tr${id}`)?.remove();
  renderCustomThreats();
  renderMitigationTracking();
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
  setLastUndo(
    () =>
      restoreThreatAndCustomSnapshot(
        previousThreats,
        previousCustomThreats,
        previousCatalogVersions,
      ),
    undoToastMessage('toast.customThreatRemoved', 'Custom threat “{name}” removed.', {
      name: removedName,
    }),
  );
}

// ─── Merged (retired) catalogue threats (schema 3.1) ────────────────────────
// A stored assessment may rate a threat that the catalogue has merged into a
// successor. Its entry stays stored, readable and exported unchanged.
// Step 2 shows it at the successor with a notice and offers a user-guided
// takeover (with undo); nothing is re-mapped silently.

function mergedThreatText(key, params = {}) {
  return runtimeText(key, '', params);
}

function catalogThreatDisplayName(threat) {
  const key = threat?.nameKey || '';
  const translated = key ? t(key) : '';
  return translated && translated !== key ? translated : String(threat?.name || threat?.id || '');
}

function activeSuccessorOf(record, catalog = getCatalog()) {
  const threats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  for (const successorId of record?.successorIds || []) {
    const successor = threats.find((threat) => threat?.id === successorId);
    if (successor) return successor;
  }
  return null;
}

function mergedEntrySummary(entry) {
  const parts = [];
  const resolved = resolveThreat(entry || {}, getActiveRiskModel());
  if (resolved.relevant === true) {
    parts.push(mergedThreatText('threat.merged.relevant'));
  } else if (resolved.relevant === false) {
    parts.push(mergedThreatText('threat.merged.notRelevant'));
  }
  const lang = getCurrentLanguage() === 'en' ? 'en' : 'de';
  const panelText = (panel, key) => {
    if (panel?.status !== 'assessed' || !panel.band) return;
    const band = resolveBandLabel(panel.band, t, lang);
    const score = Number.isFinite(panel.score) ? ` (${panel.score})` : '';
    parts.push(mergedThreatText(key, { value: `${band}${score}` }));
  };
  panelText(resolved.inherent, 'threat.merged.inherent');
  panelText(resolved.residual, 'threat.merged.residual');
  const planned = readPlannedItems(entry).length;
  if (planned) {
    parts.push(mergedThreatText('threat.merged.planned', { count: planned }));
  }
  if (readJustification(entry) || readNonRelevanceJustification(entry)) {
    parts.push(mergedThreatText('threat.merged.justification'));
  }
  return parts.join(', ');
}

function mergedNoticeButton(action, label, retired, successor) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `threat-panel-action threat-panel-action--${action === 'adoptMergedThreatEntry' ? 'adopt' : 'clear'}`;
  button.dataset.action = action;
  button.dataset.id = String(Number(retired.number));
  button.dataset.successorId = String(Number(successor.number));
  button.textContent = label;
  return button;
}

function buildMergedThreatNotice(record, successor, slice) {
  const retired = record.threat;
  const params = {
    id: retired.id,
    name: catalogThreatDisplayName(retired),
    successor: successor.id,
    successorName: catalogThreatDisplayName(successor),
  };
  const notice = document.createElement('div');
  notice.className = 'threat-merge-notice';
  notice.dataset.retiredThreatId = retired.id;
  notice.setAttribute('role', 'note');

  const title = document.createElement('p');
  title.className = 'threat-merge-notice__title';
  title.textContent = mergedThreatText('threat.merged.title', params);
  const textEl = document.createElement('p');
  textEl.className = 'threat-merge-notice__text';
  textEl.textContent = mergedThreatText('threat.merged.text', params);
  const summary = mergedEntrySummary(record.entry);
  const values = document.createElement('p');
  values.className = 'threat-merge-notice__values';
  values.textContent = summary ? mergedThreatText('threat.merged.values', { values: summary }) : '';
  values.hidden = !summary;

  const successorEntry =
    readThreatEntry(slice, successor.id) || readThreatEntry(slice, successor.number);
  const conflict = Boolean(successorEntry && hasThreatAssessmentData(successorEntry));
  const guidance = document.createElement('p');
  guidance.className = 'threat-merge-notice__text';
  guidance.textContent = conflict
    ? mergedThreatText('threat.merged.conflict', params)
    : mergedThreatText('threat.merged.adoptHint', params);

  const actions = document.createElement('div');
  actions.className = 'threat-panel-actions';
  actions.appendChild(
    conflict
      ? mergedNoticeButton(
          'removeMergedThreatEntry',
          mergedThreatText('threat.merged.remove', params),
          retired,
          successor,
        )
      : mergedNoticeButton(
          'adoptMergedThreatEntry',
          mergedThreatText('threat.merged.adopt'),
          retired,
          successor,
        ),
  );
  notice.append(title, textEl, values, guidance, actions);
  return notice;
}

/**
 * Show a notice at every successor row for which the stored assessment still
 * holds details of a merged (retired) threat. Idempotent: existing notices are
 * replaced.
 */
export function renderRetiredThreatNotices() {
  if (typeof document === 'undefined') return 0;
  const list = document.getElementById('threat-list');
  if (!list) return 0;
  list.querySelectorAll('.threat-merge-notice').forEach((node) => node.remove());
  const catalog = getCatalog();
  const slice = getState('threats') || {};
  let shown = 0;
  for (const record of retiredThreatRecords(slice, catalog)) {
    const successor = activeSuccessorOf(record, catalog);
    if (!successor) continue;
    const body = document.getElementById(`tr${successor.number}`)?.querySelector('.threat-body');
    if (!body) continue;
    body.insertBefore(buildMergedThreatNotice(record, successor, slice), body.firstChild);
    shown += 1;
  }
  return shown;
}

function mergedRecordFor(retiredNumber) {
  const id = Number(retiredNumber);
  return retiredThreatRecords(getState('threats') || {}, getCatalog()).find(
    (record) => Number(record.threat.number) === id,
  );
}

function refreshAfterMergedThreatChange(successorNumber) {
  loadThreatStateFromStore();
  renderRetiredThreatNotices();
  if (successorNumber) {
    const entry = readThreatEntry(getState('threats'), successorNumber) || defaultThreatEntry();
    syncThreatPresentation(successorNumber, entry);
  }
  renderMitigationTracking();
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
}

function restoreMergedThreatSnapshot(previousThreats, previousTracked) {
  writeTrackedMitigations(cloneValue(previousTracked) || []);
  restoreThreatSnapshot(previousThreats);
}

/**
 * User-guided takeover: move the stored details of a merged threat to its
 * successor (only while the successor has no details of its own). Planned
 * catalogue measures follow the successor IDs of the merged mitigations;
 * linked tracked measures follow the threat. Undo restores both.
 */
export function adoptMergedThreatEntry(retiredNumber, successorNumber) {
  const record = mergedRecordFor(retiredNumber);
  const successor = record ? activeSuccessorOf(record) : null;
  if (!record || !successor || Number(successor.number) !== Number(successorNumber)) return;
  const slice = getState('threats') || {};
  const existing =
    readThreatEntry(slice, successor.id) || readThreatEntry(slice, successor.number);
  if (existing && hasThreatAssessmentData(existing)) return;
  const previousThreats = cloneValue(slice);
  const previousTracked = cloneValue(readTrackedMitigations());
  const takeover = buildRetiredThreatTakeover({
    retiredThreat: record.threat,
    successorThreat: successor,
    entry: record.entry,
    resolveControlId: resolveShippedPlannedControlId,
    labelOf: (mitigation) => (mitigation?.labelKey ? t(mitigation.labelKey) : ''),
  });
  const retiredKeys = storedThreatKeys(record.threat);
  replaceState('threats', (current) => {
    const next = withThreatEntry(current || {}, successor.number, takeover.entry);
    retiredKeys.forEach((key) => delete next[key]);
    return next;
  });
  const fromId = Number(record.threat.number);
  const toId = Number(successor.number);
  writeTrackedMitigations(
    readTrackedMitigations().map((item) =>
      item.threats.includes(fromId)
        ? {
            ...item,
            threats: [...new Set(item.threats.map((id) => (id === fromId ? toId : id)))].sort(
              (a, b) => a - b,
            ),
          }
        : item,
    ),
  );
  refreshAfterMergedThreatChange(toId);
  setLastUndo(
    () => restoreMergedThreatSnapshot(previousThreats, previousTracked),
    undoToastMessage('toast.mergedThreatAdopted', '', {
      id: record.threat.id,
      successor: successor.id,
    }),
  );
}

/**
 * Remove the stored details of a merged threat after the user transferred
 * what they need to the successor themselves. Undo restores them.
 */
export function removeMergedThreatEntry(retiredNumber) {
  const record = mergedRecordFor(retiredNumber);
  if (!record) return;
  const previousThreats = cloneValue(getState('threats') || {});
  const previousTracked = cloneValue(readTrackedMitigations());
  const retiredKeys = storedThreatKeys(record.threat);
  replaceState('threats', (current) => {
    const next = { ...(current || {}) };
    retiredKeys.forEach((key) => delete next[key]);
    return next;
  });
  const fromId = Number(record.threat.number);
  writeTrackedMitigations(
    readTrackedMitigations().map((item) =>
      item.threats.includes(fromId)
        ? { ...item, threats: item.threats.filter((id) => id !== fromId) }
        : item,
    ),
  );
  const successor = activeSuccessorOf(record);
  refreshAfterMergedThreatChange(successor ? Number(successor.number) : 0);
  setLastUndo(
    () => restoreMergedThreatSnapshot(previousThreats, previousTracked),
    undoToastMessage('toast.mergedThreatRemoved', '', { id: record.threat.id }),
  );
}

// ─── Catalog version history (in-app, assessment-local) ─────────────────────
// Every change to the threat catalog (adding/removing a custom threat, or a
// manual snapshot) writes a new, persisted version entry so the catalog's
// evolution stays traceable. Auto entries record the
// threat's DISPLAY NAME, not its technical id.

function buildCatalogVersionEntry(type, name, note) {
  const existing = readRuntimeCatalogVersions();
  const lastVersion = existing.reduce(
    (max, entry) => Math.max(max, Number(entry?.version) || 0),
    0,
  );
  return {
    version: lastVersion + 1,
    timestamp: new Date().toISOString(),
    type,
    name: String(name || ''),
    note: String(note || ''),
  };
}

function logCatalogChange(type, name) {
  const entry = buildCatalogVersionEntry(type, name, '');
  writeRuntimeCatalogVersions([...readRuntimeCatalogVersions(), entry]);
  renderCatalogVersionHistory();
}

export function saveCatalogVersion() {
  const input = document.getElementById('catalog-version-note');
  const note = input?.value?.trim?.() || '';
  if (!note) {
    toast(
      translateMessage(
        'toast.catalogVersionNoteRequired',
        'Please enter a change note for this catalog version.',
      ),
      'warning',
    );
    input?.focus?.();
    return;
  }
  const entry = buildCatalogVersionEntry('manual', '', note);
  writeRuntimeCatalogVersions([...readRuntimeCatalogVersions(), entry]);
  if (input) input.value = '';
  renderCatalogVersionHistory();
  toast(
    translateMessage(
      'toast.catalogVersionSaved',
      'Catalog version v{version} saved to the catalog version history.',
      { version: entry.version },
    ),
    'success',
  );
}

function catalogVersionSummary(entry) {
  const name = String(entry?.name || '');
  switch (entry?.type) {
    case 'added':
      return translateMessage('catalogVersion.added', `Threat "${name}" added`, { name });
    case 'removed':
      return translateMessage('catalogVersion.removed', `Threat "${name}" removed`, { name });
    case 'imported':
      return translateMessage('catalogVersion.imported', 'Catalog imported', { name });
    default:
      return translateMessage('catalogVersion.manual', 'Manual catalog snapshot');
  }
}

function formatCatalogVersionTimestamp(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    const locale = getCurrentLanguage?.() === 'en' ? 'en-GB' : 'de-DE';
    return date.toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
  } catch {
    return date.toISOString();
  }
}

export function renderCatalogVersionHistory() {
  const list = document.getElementById('catalog-version-list');
  if (!list) return;
  const entries = readRuntimeCatalogVersions().slice().reverse();
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.className = 'catalog-version-empty';
    empty.textContent = translateMessage(
      'catalogVersion.empty',
      'No catalog changes recorded yet.',
    );
    list.replaceChildren(empty);
    return;
  }
  const rows = entries.map((entry) => {
    const row = document.createElement('div');
    row.className = 'catalog-version-row';

    const ver = document.createElement('span');
    ver.className = 'cv-version';
    ver.textContent = `v${Number(entry?.version) || 0}`;
    row.appendChild(ver);

    const meta = document.createElement('div');
    meta.className = 'cv-meta';

    const summary = document.createElement('span');
    summary.className = 'cv-summary';
    summary.textContent = catalogVersionSummary(entry);
    meta.appendChild(summary);

    if (entry?.note) {
      const note = document.createElement('span');
      note.className = 'cv-note';
      note.textContent = String(entry.note);
      meta.appendChild(note);
    }

    const ts = document.createElement('span');
    ts.className = 'cv-ts';
    ts.textContent = formatCatalogVersionTimestamp(entry?.timestamp);
    meta.appendChild(ts);

    row.appendChild(meta);
    return row;
  });
  list.replaceChildren(...rows);
}

function threatIdFromRow(row, idx = 0) {
  const headerId = row?.querySelector?.('.threat-hdr')?.dataset?.id;
  const domId = row?.id?.match?.(/^tr(\d+)$/)?.[1];
  const id = Number(headerId || domId);
  return Number.isInteger(id) && id > 0 ? id : idx + 1;
}

function createMitigationInfoPopover() {
  const popover = document.createElement('aside');
  popover.className = 'mit-info-popover';
  popover.id = 'rkf-mitigation-info-dialog';
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-modal', 'false');
  decorateInfoPanel(popover, 'rkf-info-panel-mitigation');

  const head = document.createElement('div');
  head.className = 'mit-info-head rkf-info-panel-header';

  const title = document.createElement('div');
  title.className = 'mit-info-title rkf-info-panel-title';
  title.id = 'rkf-mitigation-info-title';
  popover.setAttribute('aria-labelledby', title.id);

  const closeBtn = createInfoCloseButton({
    className: 'mit-info-close',
    ariaLabel: t('mitigation.infoCloseAria') || 'Close mitigation information',
  });

  head.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'mit-info-body rkf-info-panel-body';

  const classification = createMitigationClassificationBlock();

  const grid = document.createElement('div');
  grid.className = 'mit-info-grid';
  grid.append(
    createMitigationInfoBlock('mitigation.info.what', 'What it means', 'what'),
    createMitigationInfoBlock('mitigation.info.when', 'When it helps', 'when'),
    createMitigationInfoBlock('mitigation.info.why', 'Effect on the threat', 'why', {
      wide: true,
    }),
    createMitigationInfoBlock(
      'mitigation.info.implementation',
      'Suggested implementation',
      'implementation',
      { wide: true, list: true },
    ),
    createMitigationInfoBlock('mitigation.info.evidence', 'Useful evidence examples', 'evidence', {
      wide: true,
    }),
  );

  body.append(classification, grid);
  popover.append(head, body);

  popover.querySelector('.mit-info-close')?.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    const trigger = document.querySelector('.mit-info-btn.active');
    closeMitigationInfoPopovers(popover.closest('.threat-row') || document);
    trigger?.focus();
  });
  return popover;
}

function createMitigationClassificationBlock() {
  const section = document.createElement('section');
  section.className = 'mit-info-classification';
  section.hidden = true;

  const title = document.createElement('h4');
  title.dataset.i18n = 'mitigation.classification.title';
  title.textContent = t('mitigation.classification.title') || 'Classification';

  const facts = document.createElement('dl');
  facts.className = 'mit-info-classification-facts';
  facts.append(
    createMitigationClassificationFact(
      'mitigation.classification.primary',
      'Primary type',
      'classification-primary',
    ),
    createMitigationClassificationFact(
      'mitigation.classification.secondary',
      'Secondary type',
      'classification-secondary',
    ),
    createMitigationClassificationFact(
      'mitigation.classification.effect',
      'Effect',
      'classification-effects',
    ),
    createMitigationClassificationFact(
      'mitigation.classification.level',
      'Implementation level',
      'classification-levels',
    ),
  );

  const rationale = document.createElement('div');
  rationale.className = 'mit-info-classification-rationale';
  const rationaleLabel = document.createElement('h5');
  rationaleLabel.dataset.i18n = 'mitigation.classification.rationale';
  rationaleLabel.textContent = t('mitigation.classification.rationale') || 'Rationale';
  const rationaleText = document.createElement('p');
  rationaleText.dataset.field = 'classification-rationale';
  rationale.append(rationaleLabel, rationaleText);

  section.append(title, facts, rationale);
  return section;
}

function createMitigationClassificationFact(labelKey, fallbackLabel, field) {
  const item = document.createElement('div');
  item.className = 'mit-info-classification-fact';

  const label = document.createElement('dt');
  label.dataset.i18n = labelKey;
  label.textContent = t(labelKey) || fallbackLabel;

  const values = document.createElement('dd');
  values.dataset.field = field;
  item.append(label, values);
  return item;
}

function createMitigationInfoBlock(titleKey, fallbackTitle, field, options = {}) {
  const section = document.createElement('section');
  section.className = options.wide ? 'mit-info-block mit-info-wide' : 'mit-info-block';

  const title = document.createElement('h4');
  title.dataset.i18n = titleKey;
  title.textContent = t(titleKey) || fallbackTitle;

  const content = document.createElement(options.list ? 'ul' : 'p');
  content.dataset.field = field;

  section.append(title, content);
  return section;
}

function renderMitigationInfo(popover, info) {
  popover.querySelector('.mit-info-title').textContent = info.title;
  renderMitigationClassification(popover, info.classification);
  popover.querySelector('[data-field="what"]').textContent = info.what;
  popover.querySelector('[data-field="when"]').textContent = info.when;
  // "why" exists only for catalogue mitigations with detail texts; the block
  // stays hidden for generic guidance and custom controls.
  const why = popover.querySelector('[data-field="why"]');
  if (why) {
    why.textContent = String(info.why || '');
    const whyBlock = why.closest('.mit-info-block');
    if (whyBlock) whyBlock.hidden = !info.why;
  }
  popover.querySelector('[data-field="evidence"]').textContent = info.evidence;

  const list = popover.querySelector('[data-field="implementation"]');
  list.replaceChildren();
  (info.implementation || []).forEach((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    list.appendChild(li);
  });

  let offering = popover.querySelector('[data-field="offering"]')?.closest('.mit-info-block');
  if (info.offeringText) {
    if (!offering) {
      offering = createMitigationInfoBlock('', '', 'offering', { wide: true });
      offering.classList.add('mit-info-offering');
      popover.querySelector('.mit-info-grid')?.appendChild(offering);
    }
    const heading = offering.querySelector('h4');
    heading?.removeAttribute('data-i18n');
    if (heading) heading.textContent = String(info.offeringLabel || '');
    const content = offering.querySelector('[data-field="offering"]');
    if (content) content.textContent = String(info.offeringText);
  } else {
    offering?.remove();
  }
  applyI18N(popover);
}

function renderMitigationClassification(popover, classification) {
  const section = popover.querySelector('.mit-info-classification');
  if (!section) return;

  const fieldEntries = [
    [
      'classification-primary',
      classification?.primaryType ? [classification.primaryType] : [],
      'type',
    ],
    ['classification-secondary', classification?.secondaryTypes || [], 'type'],
    ['classification-effects', classification?.effects || [], 'effect'],
    ['classification-levels', classification?.levels || [], 'level'],
  ];

  fieldEntries.forEach(([field, values, keyGroup]) => {
    const target = section.querySelector(`[data-field="${field}"]`);
    target?.replaceChildren();
    const item = target?.closest('.mit-info-classification-fact');
    const normalizedValues = Array.isArray(values) ? values.filter(Boolean) : [];
    if (item) item.hidden = normalizedValues.length === 0;
    normalizedValues.forEach((value) => {
      const chip = document.createElement('span');
      chip.className = `mit-info-classification-chip mit-info-classification-chip-${keyGroup}`;
      if (field === 'classification-primary') chip.classList.add('is-primary');
      const key = `mitigation.classification.${keyGroup}.${value}`;
      const translated = t(key);
      chip.textContent = translated && translated !== key ? translated : String(value);
      target?.appendChild(chip);
    });
  });

  const rationale = section.querySelector('[data-field="classification-rationale"]');
  if (rationale) rationale.textContent = String(classification?.rationale || '');
  section.hidden = !classification?.primaryType || !classification?.rationale;
}

function positionMitigationInfoPopover(row, button, popover) {
  const btnRect = button.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const viewportH = window.innerHeight;
  const margin = 12;
  const preferredWidth = Math.min(620, Math.max(280, viewportW - margin * 2));
  popover.style.width = `${preferredWidth}px`;

  // Measure the rendered panel after content changes; zoom and wrapping affect
  // both width and height, so estimates can still let the panel leave the screen.
  const previousDisplay = popover.style.display;
  const previousVisibility = popover.style.visibility;
  popover.style.visibility = 'hidden';
  popover.style.display = 'block';
  const popoverRect = popover.getBoundingClientRect();
  const popoverWidth = Math.min(popoverRect.width || preferredWidth, viewportW - margin * 2);
  const popoverHeight = Math.min(popoverRect.height || 300, viewportH - margin * 2);
  popover.style.display = previousDisplay;
  popover.style.visibility = previousVisibility;

  // Position near the button, centered on it, then clamp to the visible viewport.
  let left = btnRect.left - popoverWidth / 2 + btnRect.width / 2;
  let top = btnRect.bottom + 8;

  if (top + popoverHeight > viewportH - margin && btnRect.top > popoverHeight + margin + 8) {
    top = btnRect.top - popoverHeight - 8;
  }

  left = Math.max(margin, Math.min(left, viewportW - popoverWidth - margin));
  top = Math.max(margin, Math.min(top, viewportH - popoverHeight - margin));

  popover.style.left = `${left}px`;
  popover.style.top = `${top}px`;
  const arrowLeft = Math.max(
    18,
    Math.min(popoverWidth - 24, btnRect.left - left + btnRect.width / 2 - 6),
  );
  popover.style.setProperty('--mit-info-arrow-left', `${arrowLeft}px`);
}

function getMitigationLabelFromButton(button) {
  const tag = button.closest('.rec-mit-tag');
  if (!tag) return '';

  const clone = tag.cloneNode(true);
  clone.querySelectorAll('.mit-info-btn, .rec-mit-plus').forEach((el) => el.remove());
  return clone.textContent.replace(/\s+/g, ' ').trim();
}

function hasBundledMitigationLabel(mitigationId, visibleLabel) {
  const key = `threat.${mitigationId}`;
  const bundledLabel = t(key);
  if (!bundledLabel || bundledLabel === key) return false;
  const normalize = (value) =>
    String(value || '')
      .replace(/\s+/g, ' ')
      .trim()
      .toLocaleLowerCase();
  return normalize(bundledLabel) === normalize(visibleLabel);
}

function toggleMitigationInfo(row, button) {
  const mitigationId = button.dataset.mitigationInfoId;
  const language = getCurrentLanguage();
  const visibleLabel = getMitigationLabelFromButton(button);
  const customInfo = customizationRuntime()?.getControlPresentation?.(mitigationId, language);
  const info =
    customInfo ||
    getMitigationInfo(mitigationId, {
      label: visibleLabel,
      language,
    });
  if (!info) return;

  const classification =
    !customInfo && hasBundledMitigationLabel(mitigationId, visibleLabel)
      ? getMitigationClassification(mitigationId, language, { label: visibleLabel })
      : null;

  // Portal approach: popover lives on document.body to escape overflow:hidden
  let popover = document.querySelector('body > .mit-info-popover');
  if (!popover) {
    popover = createMitigationInfoPopover();
    document.body.appendChild(popover);

    // Close popover on scroll (any scrollable container)
    const scrollClose = (event) => {
      if (event.target instanceof Node && popover.contains(event.target)) return;
      if (popover.classList.contains('open')) {
        const trigger = document.querySelector('.mit-info-btn.active');
        closeMitigationInfoPopovers(document);
        trigger?.focus({ preventScroll: true });
      }
    };
    window.addEventListener('scroll', scrollClose, { passive: true, capture: true });
  }

  const wasOpenForThisButton =
    popover.classList.contains('open') && button.classList.contains('active');
  closeMitigationInfoPopovers(document);
  if (wasOpenForThisButton) return;

  renderMitigationInfo(popover, { ...info, classification });
  positionMitigationInfoPopover(row, button, popover);
  popover.classList.add('open');
  button.classList.add('active');
  button.setAttribute('aria-haspopup', 'dialog');
  button.setAttribute('aria-controls', popover.id);
  button.setAttribute('aria-expanded', 'true');
  popover.querySelector('.mit-info-close')?.focus({ preventScroll: true });
}

// ─── Per-row Listener Setup ────────────────────────────────────────────────────

/**
 * Attach event listeners to a single threat row.
 *
 * Guard: a `data-rkf-wired` attribute is set on the row after the first
 * successful attachment. Subsequent calls (e.g. on repeated enter()) are no-ops.
 *
 * @param {HTMLElement} row
 * @param {string|number} threatId
 */
function setupThreatRow(row, threatId) {
  if (row.dataset.rkfWired) return;
  row.dataset.rkfWired = '1';

  // ── Header click: toggle row expansion ──
  const header = row.querySelector('.threat-hdr');
  if (header && !header.hasAttribute('data-action')) {
    header.addEventListener('click', (event) => {
      if (isThreatHeaderControlEvent(event, header)) return;
      setThreatRowExpanded(row, !row.classList.contains('expanded'));
    });
  }

  // ── Relevance buttons ──
  // Writes the canonical shape (`{ relevant: boolean }`). The value comes from
  // `data-relevant`; an inline `onclick="setRel(id, bool)"` on the button is
  // read as a fallback.
  const relevanceButtons = row.querySelectorAll('.rel-btn');
  relevanceButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const isRelevant =
        btn.dataset.relevant === 'true' || (btn.getAttribute('onclick') || '').includes(',true)');
      setThreatRelevance(threatId, isRelevant);
    });
  });

  // ── Risk scoring selects ──
  // Panel type is read from the `data-panel-type` attribute, not textContent.
  // If the attribute is absent, the panel order decides.
  //
  // The canonical shape uses `brutto` / `netto`; the shared protection
  // level lives at the top-level `s`. The renderer emits the shared select
  // with `data-field="s"` inside `.shared-panel`, so it is handled separately.
  const panels = row.querySelectorAll('.panel');
  panels.forEach((panel, panelIdx) => {
    const panelType = panel.dataset.panelType || (panelIdx === 0 ? 'inherent' : 'residual');

    panel.querySelectorAll('select').forEach((select) => {
      const fieldName = select.dataset.field || select.name || `field${panelIdx}`;

      select.addEventListener('change', (e) => {
        const value = axisInputValue(e.target.value);
        if (fieldName === 'lto' || fieldName === 'vf') {
          setThreatRiskFactor(
            threatId,
            panelType === 'inherent' ? 'brutto' : 'netto',
            fieldName,
            value,
          );
        } else {
          setEntryForThreat(threatId, (entry) => normalizeEntry(entry));
        }
      });
    });
  });

  // ── Shared Protection Level (S) select ──
  // Lives in `.shared-panel`, emitted once per row by step2-renderer.js with
  // `data-field="s"`. The change listener writes it into the threats state
  // slice, where downstream modules (summary, compare, export) read it.
  const sharedSelect = row.querySelector('.shared-panel select[data-field="s"]');
  if (sharedSelect) {
    sharedSelect.addEventListener('change', (e) => {
      setThreatProtectionLevel(threatId, axisInputValue(e.target.value));
    });
  }

  // ── Justification textarea ──
  // Canonical field is `begruendung`; the input listener writes it into the
  // threats state.
  const justificationTA = row.querySelector('.comment-section textarea');
  if (justificationTA) {
    justificationTA.addEventListener('input', (e) => {
      setThreatJustification(threatId, e.target.value);
    });
  }

  row.querySelectorAll('.mit-info-btn').forEach((btn) => {
    btn.setAttribute('aria-haspopup', 'dialog');
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleMitigationInfo(row, btn);
    });
  });
}

// ─── Score Calculation ─────────────────────────────────────────────────────────

/**
 * Refresh score, band, status chip, note and actions of one panel from the
 * store. Reads through the status resolver for every risk model, so a
 * panel shows a score only when it is `assessed`; the DOM values of the
 * selects are never summed (an empty select must not read as 0).
 *
 * @param {HTMLElement} row - Threat row element
 * @param {string|number} threatId - Threat identifier
 * @param {'inherent'|'residual'} panelType - Which panel to update
 */
function updateThreatScore(row, threatId, panelType) {
  const panel = panelElement(row, panelType);
  if (!panel) return;
  const entry = readThreatEntry(getState('threats'), Number(threatId)) || defaultThreatEntry();
  syncPanelAssessmentUi(panel, Number(threatId), panelType, entry, getActiveRiskModel());
}

// ─── State → DOM Sync ──────────────────────────────────────────────────────────

/**
 * Restore persisted threat state into the DOM after navigating back to Step 2.
 *
 * For each stored threat entry, syncs:
 * - Relevance button active state
 * - Protection-Level (S) select
 * - LTO / VF selects on both panels
 * - Justification textarea content
 * - Inherent / residual risk pills
 *
 * Reads through the canonical shape helpers, which understand both the
 * canonical keys (`brutto`/`netto`/`s`/`begruendung`) and the alternative
 * keys (`inherent`/`residual`/`justification`).
 */
function loadThreatStateFromStore() {
  const threatsState = getState('threats');
  const state = threatsState && typeof threatsState === 'object' ? threatsState : {};

  const rows = document.querySelectorAll('.threat-row');
  rows.forEach((row, idx) => {
    const threatId = threatIdFromRow(row, idx);
    const stored = readThreatEntry(state, threatId) || defaultThreatEntry();
    syncThreatRowFromEntry(row, threatId, stored);
  });
}

/**
 * Write the stored values of one entry into the row's inputs. Values
 * come from the status resolver: an axis is selected only when its stored
 * value hits a level of the axis; `null` and out-of-scale values leave the
 * empty option selected (no 0/minimum default). Covers the classic
 * selects, the generic-model selects and the Risk-Input V2 value carriers;
 * the V2 buttons follow via the `threats-rendered` /
 * `threat-inputs-synced` events.
 */
function syncThreatRowFromEntry(row, threatId, stored) {
  // ── Relevance buttons ──
  const rel = readRelevant(stored);
  syncRelevanceButtons(threatId, rel);

  const model = getActiveRiskModel();
  const displayValue = (resolved, key) =>
    resolved.setAxes.includes(key) ? String(resolved.values[key]) : '';
  const resolvedByPanel = {
    inherent: resolvePanel(stored, 'inherent', model),
    residual: resolvePanel(stored, 'residual', model),
  };

  // ── Shared axes (S) live in the shared panel ──
  row.querySelectorAll('.shared-panel select[data-field]').forEach((sel) => {
    const key = sel.getAttribute('data-field');
    if (Object.prototype.hasOwnProperty.call(resolvedByPanel.inherent.values, key)) {
      sel.value = displayValue(resolvedByPanel.inherent, key);
    }
  });

  // ── Per-panel axes ──
  row.querySelectorAll('.panel').forEach((panel, panelIdx) => {
    const panelType = panel.dataset.panelType || (panelIdx === 0 ? 'inherent' : 'residual');
    const resolved = resolvedByPanel[panelType === 'residual' ? 'residual' : 'inherent'];
    panel.querySelectorAll('select[data-field]').forEach((sel) => {
      const key = sel.getAttribute('data-field');
      if (Object.prototype.hasOwnProperty.call(resolved.values, key)) {
        sel.value = displayValue(resolved, key);
      }
    });
  });

  // ── Justification text ──
  const begr = readJustification(stored);
  const ta = row.querySelector('.comment-section textarea');
  if (ta) ta.value = begr;

  const nonRel = readNonRelevanceJustification(stored);
  const nonRelTa = row.querySelector('.non-relevance-panel textarea');
  if (nonRelTa) nonRelTa.value = nonRel;

  // Score, status chip, note, actions and header pills.
  syncThreatPresentation(threatId, stored);
  renderPlannedMitigations(threatId);
  syncRecommendedMitigationTags(threatId);
}

/**
 * Re-sync one row from the store after a panel action or its undo,
 * without re-rendering (keeps expansion, focus and scroll position).
 */
function refreshThreatRowFromStore(threatId) {
  const row = rowByThreatId(threatId);
  if (row) {
    const entry = readThreatEntry(getState('threats'), Number(threatId)) || defaultThreatEntry();
    syncThreatRowFromEntry(row, Number(threatId), entry);
  }
  emit('threat-inputs-synced', { threatId: Number(threatId) });
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
}

/**
 * Re-sync every rendered row from the store in one pass (bulk writes such as
 * the global protection level and its undo): one review-box, progress and
 * segment sync instead of one per row, without re-rendering.
 */
export function syncAllThreatRowsFromStore() {
  if (typeof document === 'undefined') return;
  const slice = getState('threats') || {};
  document.querySelectorAll('.threat-row').forEach((row, idx) => {
    const threatId = threatIdFromRow(row, idx);
    const entry = readThreatEntry(slice, threatId) || defaultThreatEntry();
    syncThreatRowFromEntry(row, threatId, entry);
  });
  emit('threat-inputs-synced', {});
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
}

// ─── Panel actions (with undo) ─────────────────────────────────────────────

function panelFromArg(panel) {
  return panel === 'residual' ? 'residual' : 'inherent';
}

/**
 * Keys of a `threats` slice whose value differs between two slices (added,
 * removed or changed).
 */
function changedSliceKeys(before, after) {
  const keys = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  return [...keys].filter((key) => JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]));
}

/**
 * Put the given keys of `snapshot` back into the live slice (a key missing in
 * the snapshot is removed). Every other key keeps its live value, so inputs
 * made at other threats after the action survive the undo.
 */
function restoreSliceKeys(slice, snapshot, keys) {
  const next = slice && typeof slice === 'object' ? { ...slice } : {};
  for (const key of keys) {
    if (snapshot && Object.prototype.hasOwnProperty.call(snapshot, key)) {
      next[key] = cloneValue(snapshot[key]);
    } else {
      delete next[key];
    }
  }
  return next;
}

/**
 * Run one domain-core panel writer on a threat entry with snapshot undo. The
 * undo restores only the slice keys the action changed (the entry of this
 * threat) byte-identically from the snapshot taken before the action; inputs
 * at other threats made in the meantime stay (replaceState).
 *
 * @param {number} threatId
 * @param {(entry: object, model: object) => {ok: boolean, reason?: string, entry: object}} write
 * @param {{key: string, fallback: string}} undoMessage
 * @returns {{ok: boolean, reason: string}}
 */
function runThreatPanelAction(threatId, write, undoMessage) {
  const id = Number(threatId);
  if (!Number.isInteger(id) || id < 1) return { ok: false, reason: 'invalid-id' };
  const previous = cloneValue(getState('threats') || {});
  const current = readThreatEntry(previous, id) || defaultThreatEntry();
  const result = write(current, getActiveRiskModel());
  if (!result?.ok) {
    refreshThreatRowFromStore(id);
    return { ok: false, reason: result?.reason || 'rejected' };
  }
  if (JSON.stringify(normalizeEntry(current)) === JSON.stringify(result.entry)) {
    return { ok: true, reason: 'unchanged' };
  }
  setEntryForThreat(id, () => result.entry);
  const touched = changedSliceKeys(previous, getState('threats') || {});
  refreshThreatRowFromStore(id);
  setLastUndo(
    () => {
      replaceState('threats', (slice) => restoreSliceKeys(slice, previous, touched));
      refreshThreatRowFromStore(id);
    },
    undoToastMessage(undoMessage.key, undoMessage.fallback),
  );
  return { ok: true, reason: '' };
}

/** "Use inherent as residual": only with an assessed inherent panel. */
export function copyThreatInherentToResidual(threatId) {
  const outcome = runThreatPanelAction(
    threatId,
    (entry, model) => copyInherentToResidual(entry, model),
    { key: 'toast.threatResidualCopied', fallback: 'Residual copied from inherent' },
  );
  if (!outcome.ok && outcome.reason !== 'invalid-id') {
    toast(
      translateMessage(
        'toast.threatResidualCopyBlocked',
        'Please fully assess the inherent risk (risk without mitigations) first. You can then use it as the residual risk.',
      ),
      'warning',
    );
  }
  return outcome.ok;
}

/** "Clear selection": writes explicit null on the panel's own axes. */
export function clearThreatPanel(threatId, panel) {
  const panelType = panelFromArg(panel);
  return runThreatPanelAction(
    threatId,
    (entry, model) => ({ ok: true, reason: '', entry: clearPanel(entry, panelType, model) }),
    { key: 'toast.threatPanelCleared', fallback: 'Selection cleared' },
  ).ok;
}

/**
 * Normalization: if the stored threats slice contains entries with the
 * alternative keys (inherent / residual / justification / mitigations) or is
 * mixed, rewrite it in place into the canonical shape (brutto / netto / s /
 * begruendung).
 *
 * Idempotent: if the slice is already canonical, the replacement is
 * structurally identical to the current state (subscribers are still notified).
 *
 * Called once per Step-2 enter before listeners wire up.
 * @private
 */
function normalizeStateSlice() {
  const slice = getState('threats');
  if (!slice || typeof slice !== 'object') return;
  const normalized = normalizeThreatsSlice(slice);
  // Replace the slice wholesale with the normalised values. A deep merge would
  // keep stale keys (stable-id aliases, alias blocks, an outdated assessment
  // state block), so the store must be replaced, not merged.
  replaceState('threats', normalized);
}

// ─── Step Lifecycle ────────────────────────────────────────────────────────────

/**
 * Called once by the router on first visit to Step 2.
 * Defers listener setup; DOM may not be ready yet.
 */
function init() {
  // Attempt early listener setup; if DOM isn't ready yet, enter() will retry.
  installStep2RenderListener();
  setupThreatListeners();
}

let renderListenerInstalled = false;

function installStep2RenderListener() {
  if (renderListenerInstalled || typeof document === 'undefined') return;
  renderListenerInstalled = true;
  document.addEventListener(STEP2_RENDER_DEFAULT_EVENT, () => {
    enter();
  });
}

/**
 * Called every time Step 2 becomes active.
 *
 * `#threat-list` in index.html ships empty and is populated at runtime from
 * the modular data catalogue (`src/data/threats/catalog.json`) via
 * step2-renderer.js.
 *
 * The render is idempotent: the `data-rkf-rendered` sentinel on the container
 * prevents re-rendering when the user navigates back and forth between steps.
 * A catalog swap (build-provided catalogue or runtime upload) clears the sentinel
 * via `resetCatalogView()` and the next `enter()` rebuilds the rows.
 */
function enter() {
  const container = document.getElementById('step2');
  if (!container) return;

  // ── Render base-threats from the modular catalogue ──
  const listEl = document.getElementById('threat-list');
  let justRenderedCatalogue = false;
  if (listEl && needsModernThreatRender(listEl)) {
    try {
      renderCatalogFromData(listEl);
      renderCustomThreatRows();
      // Translate the freshly-rendered subtree - headings, labels and
      // placeholders inside the rows are marked with data-i18n.
      applyI18N(listEl);
      justRenderedCatalogue = true;
    } catch (err) {
      // Defensive: if rendering fails the threat list will be empty and
      // the console shows a helpful error rather than a silent blank screen.
      console.error('[RKF] renderCatalogFromData failed:', err);
    }
  }
  renderCustomThreatRows();

  // Build the risk-level legend from the descriptor (unconditionally, so it is
  // redrawn on a language switch via refreshCurrentStep -> enter()).
  renderStep2RiskLegend();

  // Attach step-level listeners (idempotent)
  setupThreatListeners();

  // Normalize alternative-key or mixed entries in the state slice to the
  // canonical shape BEFORE reading them back into the DOM. Idempotent - no-op if
  // already canonical.
  normalizeStateSlice();

  // Restore persisted values into form controls
  loadThreatStateFromStore();
  renderRetiredThreatNotices();

  // Wire per-row listeners for any new rows (idempotent via data-rkf-wired)
  container.querySelectorAll('.threat-row').forEach((row, idx) => {
    setupThreatRow(row, threatIdFromRow(row, idx));
  });

  // Emitted AFTER loadThreatStateFromStore (not right after the catalogue
  // render): the risk-input-v2 seam's 'threats-rendered' handler mirrors each
  // carrier <select> onto its visible segmented buttons, so it must run once
  // the carriers already hold the restored persisted values - otherwise the
  // buttons freeze on their render-time default and never pick up the
  // subsequently-restored value (matches the already-correct order in
  // refreshCatalogView() below).
  if (justRenderedCatalogue) {
    emit('threats-rendered', {
      count: listEl.querySelectorAll('.threat-row').length,
    });
  }

  renderMitigationTracking();
  updateThreatReviewBox();
  syncThreatProgressUi();
  applyThreatListView();
}

/**
 * Clear the "already rendered" sentinel so that the next `enter()` rebuilds
 * the threat list from the (potentially newly swapped) catalogue.
 *
 * Also drops all `data-rkf-wired` markers so row listeners get re-attached.
 * Called by the catalog-upload and build-provided catalogue paths.
 */
export function resetCatalogView() {
  const listEl = document.getElementById('threat-list');
  if (!listEl) return;
  delete listEl.dataset.rkfRendered;
  delete listEl.dataset.rkfSchemaVersion;
  delete listEl.dataset.rkfThreatCount;
  listEl.querySelectorAll('.threat-row[data-rkf-wired]').forEach((r) => {
    delete r.dataset.rkfWired;
  });
  listEl.replaceChildren();
}

/**
 * Rebuild the visible Step-2 threat list immediately after a runtime catalog
 * swap. This covers the UI upload path where the user expects the imported
 * catalog to replace the assessment-local basis without having to navigate
 * away and back.
 *
 * @returns {boolean} true when a threat list was present and refreshed
 */
export function refreshCatalogView() {
  if (typeof document === 'undefined') return false;
  const container = document.getElementById('step2');
  const listEl = document.getElementById('threat-list');
  if (!container || !listEl) return false;

  resetCatalogView();
  try {
    renderCatalogFromData(listEl);
    renderCustomThreatRows();
    applyI18N(listEl);
    setupThreatListeners();
    normalizeStateSlice();
    loadThreatStateFromStore();
    renderRetiredThreatNotices();
    container.querySelectorAll('.threat-row').forEach((row, idx) => {
      setupThreatRow(row, threatIdFromRow(row, idx));
    });
    renderMitigationTracking();
    updateThreatReviewBox();
    syncThreatProgressUi();
    applyThreatListView();
    emit('threats-rendered', {
      count: listEl.querySelectorAll('.threat-row').length,
    });
    return true;
  } catch (err) {
    console.error('[RKF] refreshCatalogView failed:', err);
    return false;
  }
}

/**
 * Called when leaving Step 2.
 * All state changes happen live via listeners - nothing to flush here.
 */
function leave() {
  // No action required - state kept current by input listeners.
}

// ─── Router Registration ───────────────────────────────────────────────────────

registerStep({
  id: 'step2',
  label: 'Threat Analysis',
  init,
  enter,
  leave,
});

// Step 2 owns its render handoff through a
// module-owned DOM event instead of a global function bridge.
installStep2RenderListener();

if (typeof window !== 'undefined') {
  const refreshActiveStep2 = () => {
    const step2 = document.getElementById('step2');
    if (step2?.classList.contains('active')) enter();
  };
  const scheduleRefresh = () => setTimeout(refreshActiveStep2, 0);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', scheduleRefresh, { once: true });
  } else {
    scheduleRefresh();
  }
}
