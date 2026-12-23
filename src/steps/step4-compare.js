/**
 * @file steps/step4-compare.js
 * @module steps/step4
 * @description Step 4 - Version Comparison.
 *
 * Step 4 provides catalogue-aware deltas, current/baseline metadata, summary
 * KPIs and comparison exports. The UI uses data-action names; this module
 * owns the adapter over the assessment JSON shape:
 *
 *   - `system`, `docVersion`, `exportDate`
 *   - `assessments` / `threats`
 *   - `baseCatalog` / `threatCatalog`
 *   - `customThreats`
 *
 * Baseline parsing, catalog normalization and delta-row calculation live in
 * `services/compare-service.js`. This file is the Step-4 UI/DOM adapter and
 * export orchestrator.
 */

import { exportFileLabel } from '../export/export-file-names.js';
import { getState, setState } from '../core/state.js';
import { getCurrentLanguage, t } from '../core/i18n.js';
import { registerStep } from '../core/router.js';
import { emit } from '../core/events.js';
import {
  displayDeploymentPhase,
  displayUserGroup,
  readSystemDataFlat,
} from '../core/system-data.js';
import { escapeHtml } from '../utils/sanitize.js';
import {
  buildComparisonRows,
  firstString,
  label,
  textFromKey,
  validateBaselineImport,
  versionWithDate,
} from '../services/compare-service.js';
import { displayPhaseLabel, getPhase, normalizePhaseId } from '../data/threats/phases.js';
import { bandForScore, getActiveRiskModel } from '../data/risk-model/index.js';
import { listRetiredThreats, listThreats } from '../data/threats/index.js';
import { panelStatusChipLabel, panelStatusText } from '../services/threat-assessment-status.js';
import { readRuntimeCustomThreats } from '../core/threat-runtime-state.js';
import { buildFilename, getXLSX, safeToast, flushExportState } from '../export/utils.js';
import { runtimeText } from '../core/runtime-i18n.js';
import {
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
} from '../contracts.js';
import {
  APP_FILE_KINDS,
  IMPORT_ERROR_CODES,
  detectAppFileKind,
  detectFutureVersion,
  importErrorMessage,
} from '../core/import/import-error-taxonomy.js';
import { runGuardedReplaceImport } from '../core/import/guarded-import.js';
import { confirmAssessmentReplacement } from '../components/import-replace-confirm.js';
import {
  buildThreatReferenceEvidenceRows,
  referenceEvidenceWorkbookRow,
} from '../export/reference-evidence-view.js';
import {
  comparisonCurrentSheetRow,
  comparisonSheetColumns,
  comparisonSheetRow,
  exportEmptyValue,
  exportNotRatedValue,
  exportSheetName,
  finalizeReportWorkbook,
} from '../export/tabular-text.js';
import { emptyWord, isMissingValue, valueOrEmptyWord } from '../utils/display-words.js';

export { validateBaselineImport };

/** Pure render helpers exposed for the display tests. */
export const __TEST__ = Object.freeze({
  systemMetaHtml: (sys) => systemMetaHtml(sys),
  baselineMetaHtml: (baseline) => baselineMetaHtml(baseline),
});


let _listenersAttached = false;

const FILTER_ALL = 'all';
const FILTERS = new Set(['all', 'worse', 'better', 'same', 'status', 'values', 'added', 'removed']);
const STEP4_RENDER_COMPARE_EVENT = 'rkf:step4:render-compare';

function currentVersionLabel() {
  if (typeof document === 'undefined') return 'v1.0';
  return firstString(
    document.getElementById('cur-ver-inline')?.textContent,
    document.getElementById('cur-ver-badge')?.textContent,
    document.getElementById('rkf-ver-label')?.textContent,
    'v1.0',
  );
}

function metaRowHtml(labelText, value) {
  return `<span class="cmp-meta-label">${escapeHtml(labelText)}</span><span>${escapeHtml(valueOrEmptyWord(value))}</span>`;
}

function systemMetaHtml(sys) {
  const rows = [
    [label('comparison.metaSysType', 'System Type:'), valueOrEmptyWord(sys.type)],
    [
      label('comparison.metaPhase', 'Phase:'),
      valueOrEmptyWord(displayDeploymentPhase(sys.phase, t)),
    ],
    [label('comparison.metaUsers', 'Users:'), valueOrEmptyWord(displayUserGroup(sys.users, t))],
    [label('comparison.metaOwner', 'Owner:'), valueOrEmptyWord(sys.owner)],
  ];
  if (!isMissingValue(sys.appId)) rows.push([label('comparison.metaAppId', 'App ID:'), sys.appId]);
  if (!isMissingValue(sys.grcId))
    rows.push([
      label('comparison.metaGrcRef', 'Reference in the governance, risk and compliance tool:'),
      sys.grcId,
    ]);
  if (!isMissingValue(sys.desc))
    rows.push([label('comparison.metaDesc', 'Description:'), sys.desc]);
  return rows.map(([k, v]) => metaRowHtml(k, v)).join('');
}

function initCurrentComparisonCard() {
  if (typeof document === 'undefined') return;
  const sys = readSystemDataFlat();
  const nameEl = document.getElementById('cmp-current-name');
  const verEl = document.getElementById('cmp-current-ver');
  const metaEl = document.getElementById('cmp-current-meta');
  if (nameEl)
    nameEl.textContent = sys.name || label('comparison.currentAnalysis', 'Current Analysis');
  if (verEl)
    verEl.textContent = `${currentVersionLabel()} · ${label('comparison.currentState', 'current state')}`;
  if (metaEl) metaEl.innerHTML = systemMetaHtml(sys);
}

function baselineMetaHtml(baseline) {
  const rows = [
    [label('comparison.metaSysType', 'System Type:'), valueOrEmptyWord(baseline.systemType)],
    [
      label('comparison.metaPhase', 'Phase:'),
      valueOrEmptyWord(displayDeploymentPhase(baseline.deploymentPhase, t)),
    ],
    [
      label('comparison.metaUsers', 'Users:'),
      valueOrEmptyWord(displayUserGroup(baseline.userGroup, t)),
    ],
    [label('comparison.metaOwner', 'Owner:'), valueOrEmptyWord(baseline.owner)],
  ];
  if (!isMissingValue(baseline.appId))
    rows.push([label('comparison.metaAppId', 'App ID:'), baseline.appId]);
  if (!isMissingValue(baseline.grcId))
    rows.push([
      label('comparison.metaGrcRef', 'Reference in the governance, risk and compliance tool:'),
      baseline.grcId,
    ]);
  if (baseline.description)
    rows.push([label('comparison.metaDesc', 'Description:'), baseline.description]);
  return rows.map(([k, v]) => metaRowHtml(k, v)).join('');
}

function setDisplay(id, value) {
  const el = typeof document !== 'undefined' ? document.getElementById(id) : null;
  if (el) el.style.display = value;
}

function loadComparisonBaseline(baseline) {
  setState('compare', (s) => ({
    ...s,
    baselineData: baseline,
    activeFilter: s.activeFilter || FILTER_ALL,
  }));

  const baselineEmpty = document.getElementById('cmp-baseline-empty');
  const baselineMetaWrap = document.getElementById('cmp-old-meta-wrap');
  if (baselineEmpty) baselineEmpty.style.display = 'none';
  if (baselineMetaWrap) baselineMetaWrap.style.display = 'block';

  const baselineName = document.getElementById('cmp-old-name');
  const baselineVer = document.getElementById('cmp-old-ver');
  const baselineMeta = document.getElementById('cmp-old-meta');
  if (baselineName) baselineName.textContent = valueOrEmptyWord(baseline.projectName);
  if (baselineVer)
    baselineVer.textContent = versionWithDate(
      baseline.version,
      baseline.exportDate,
      getCurrentLanguage(),
    );
  if (baselineMeta) baselineMeta.innerHTML = baselineMetaHtml(baseline);
}

const COMPARISON_FILE_MAX_BYTES = 10 * 1024 * 1024;
const COMPARISON_BASELINE_MAX_CHARS = 5 * 1024 * 1024;

function serializedLength(value) {
  try {
    return JSON.stringify(value).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

function riskModelMismatchMessage(baselineModelId, activeModelId) {
  return label(
    'comparison.riskModelMismatch',
    `This baseline was created with a different risk model (${baselineModelId}, current ${activeModelId}). The risk values are therefore not comparable. Load a state assessed with the same risk model.`,
  )
    .replace('{baseline}', baselineModelId)
    .replace('{active}', activeModelId);
}

/**
 * Validate a parsed comparison file before anything is replaced.
 * Returns the sanitized baseline or a typed import failure.
 */
export function prepareComparisonBaseline(value) {
  const kind = detectAppFileKind(value);
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { ok: false, code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  }
  if (serializedLength(value) > COMPARISON_BASELINE_MAX_CHARS) {
    return { ok: false, code: IMPORT_ERROR_CODES.TOO_LARGE, params: { maxMb: '5' } };
  }
  if (kind !== APP_FILE_KINDS.COMBINED && kind !== APP_FILE_KINDS.UNKNOWN) {
    return { ok: false, code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  }
  const future = detectFutureVersion(value, {
    supportedSchema: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    supportedReader: COMBINED_ASSESSMENT_MIN_READER_VERSION,
  });
  if (future.future) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.FUTURE_VERSION,
      params: { version: future.minReaderVersion || future.schemaVersion },
    };
  }
  // Comparison guard: scores of different risk models are not comparable
  // (e.g. 9 = maximum in the 3×3 model, but only "High" in the default).
  // Baselines without a model id count as 'riskfant-default'.
  const activeModelId = getActiveRiskModel().id;
  const declaredModelId =
    typeof value.riskModel?.id === 'string' && value.riskModel.id ? value.riskModel.id : '';
  if (declaredModelId && declaredModelId !== activeModelId) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
      params: { baseline: declaredModelId, active: activeModelId },
    };
  }
  const { valid, errors, sanitized } = validateBaselineImport(value);
  if (!valid || !sanitized) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
      detail: errors?.[0] || 'Invalid comparison file',
      errors: errors || [],
    };
  }
  const baselineModelId = sanitized?.riskModel?.id || 'riskfant-default';
  if (baselineModelId !== activeModelId) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
      params: { baseline: baselineModelId, active: activeModelId },
    };
  }
  return { ok: true, baseline: sanitized };
}

async function prepareProjectFileForComparison(value) {
  const [{ prepareRkfProjectImport }, { currentContractContext }] = await Promise.all([
    import('../core/project-file.js'),
    import('../core/project-context.js'),
  ]);
  return prepareRkfProjectImport(value, currentContractContext());
}

/**
 * Comparison input: a combined export, or a saved project file (.rkf-project).
 * Builds without the combined JSON export have the project file as their
 * only own baseline. The project file is verified by the
 * project import (schema, integrity, compatibility) and its restore payload,
 * which has the combined shape, then runs through the unchanged comparison
 * checks (risk model, schema). Recovery backups stay rejected with the route
 * to "Back up & restore".
 */
export async function prepareComparisonInput(value, { prepareProject } = {}) {
  if (detectAppFileKind(value) !== APP_FILE_KINDS.RKF_PROJECT) {
    return prepareComparisonBaseline(value);
  }
  const project = await (prepareProject || prepareProjectFileForComparison)(value);
  if (!project?.ok || !project.restorePayload) {
    const file = project?.file || value || {};
    if (project?.compatibility?.status === 'futureVersion') {
      return {
        ok: false,
        code: IMPORT_ERROR_CODES.FUTURE_VERSION,
        params: { version: String(file.minReaderVersion || file.schemaVersion || '') },
      };
    }
    const errors = [
      ...(Array.isArray(project?.errors) ? project.errors : []),
      ...(Array.isArray(project?.compatibility?.blockingErrors)
        ? project.compatibility.blockingErrors
        : []),
    ];
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
      detail: errors[0] || 'Invalid or incompatible project file',
      errors,
    };
  }
  // A project without any assessed threat has nothing to compare against;
  // say so instead of the generic structure message.
  if (!Object.keys(project.restorePayload.assessments || {}).length) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
      params: { reason: 'empty-project' },
      detail: 'Project file contains no threat assessments',
    };
  }
  return prepareComparisonBaseline(project.restorePayload);
}

function comparisonImportFailureMessage(code, params = {}) {
  if (params.reason === 'empty-project') {
    return runtimeText(
      'comparison.emptyProjectBaseline',
      'The project file does not contain any assessed threats yet. Save a project file after assessing threats and load it as the earlier state.',
    );
  }
  if (code === IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL && params.baseline && params.active) {
    return riskModelMismatchMessage(params.baseline, params.active);
  }
  return importErrorMessage(code, params, runtimeText);
}

/** Success toast naming the loaded baseline when name and version are known. */
function comparisonLoadedMessage() {
  const baseline = (getState('compare') || {}).baselineData || {};
  const name = String(baseline.projectName || '').trim();
  const version = String(baseline.version || '').trim();
  if (name && version) {
    return runtimeText(
      'toast.comparisonLoadedNamed',
      'Baseline “{name}” ({version}) loaded. The differences are shown below.',
      { name, version },
    );
  }
  return runtimeText('toast.comparisonLoaded', 'Baseline loaded. The differences are shown below.');
}

/**
 * Step-4 comparison baseline import. An oversized file is rejected with a
 * typed, localized toast; a loaded baseline is replaced only after
 * confirmation, and the confirmation appears only when a baseline is loaded
 * and the file is valid. `deps` lets tests inject the confirmation and the
 * toast.
 */
export async function loadComparisonFile(e, deps = {}) {
  const file = e?.target?.files?.[0];
  if (!file) return undefined;
  const showToast = typeof deps.notifyToast === 'function' ? deps.notifyToast : safeToast;
  try {
    return await runGuardedReplaceImport({
      file,
      maxBytes: COMPARISON_FILE_MAX_BYTES,
      validate: async (value) => {
        const prepared = await prepareComparisonInput(value, deps);
        return prepared.ok ? { ok: true, prepared: prepared.baseline } : prepared;
      },
      hasCurrentContent: () => Boolean((getState('compare') || {}).baselineData),
      describeIncoming: (baseline) => ({
        name: baseline?.projectName || '',
        version: baseline?.version || '',
        fileName: file.name || '',
      }),
      confirmReplace: ({ incoming }) => {
        const loaded = (getState('compare') || {}).baselineData || {};
        return (
          typeof deps.confirmReplace === 'function'
            ? deps.confirmReplace
            : confirmAssessmentReplacement
        )({
          scope: 'compareBaseline',
          current: { name: loaded.projectName || '', version: loaded.version || '' },
          incoming,
          recoveryMode: 'manual',
          // The previous baseline file itself is the backup.
          backupAvailable: false,
        });
      },
      commit: (baseline) => {
        loadComparisonBaseline(baseline);
        calculateComparison();
        return { ok: true };
      },
      notify: (event) => {
        if (event.type === 'success') {
          showToast(comparisonLoadedMessage(), 'success');
        } else if (event.type === 'cancelled') {
          // Only the baseline was at stake here, not the open assessment.
          showToast(
            runtimeText(
              'comparison.replaceCancelled',
              'Loading cancelled. The previous baseline stays loaded.',
            ),
            'info',
          );
        } else if (event.type === 'error' && event.code === IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL) {
          // A baseline from another risk model is an expected user situation,
          // not a technical failure: warning toast, no error-log entry.
          console.warn(`[RKF-Compare] Baseline rejected (${event.code}):`, event.detail);
          showToast(comparisonImportFailureMessage(event.code, event.params), 'warning');
        } else if (event.type !== 'backup-failed') {
          console.error(`[RKF-Compare] Baseline import failed (${event.code}):`, event.detail);
          const message = comparisonImportFailureMessage(event.code, event.params);
          emit('error', { message });
          showToast(message, 'error');
        }
      },
    });
  } catch (err) {
    console.error('[RKF-Compare] Failed to load comparison file:', err);
    const message = comparisonImportFailureMessage(IMPORT_ERROR_CODES.SCHEMA_INVALID, {});
    showToast(message, 'error');
    return { ok: false, code: IMPORT_ERROR_CODES.SCHEMA_INVALID };
  } finally {
    try {
      e.target.value = '';
    } catch {
      /* tolerated */
    }
  }
}

export function calculateComparison() {
  const compareState = getState('compare') || {};
  const baseline = compareState.baselineData;
  if (!baseline || !baseline.threats) return [];

  const results = buildComparisonRows(baseline);
  // `comparisonResults` is runtime-only working state for the filter/search
  // re-render and the export builders that run right after this call. It is
  // never persisted (autosave, project file, combined JSON drop it; see
  // persistableCompareSlice() in core/analysis-state-adapter.js) and is
  // recomputed on every Step-4 entry and every comparison export.
  setState('compare', (s) => ({ ...s, comparisonResults: results }));

  setDisplay('cmp-results', 'block');
  setDisplay('cmp-pdf-btn', 'flex');
  setDisplay('cmp-xlsx-card', 'flex');
  setDisplay('cmp-xlsx-btn', 'inline-flex');

  renderComparisonResults(results);
  return results;
}

/**
 * Average over assessed residual scores only (null = not assessed). Without any assessed score the metric shows "–"
 * instead of a substitute 0.
 */
function avg(values) {
  const clean = values.filter((value) => Number.isFinite(value));
  if (!clean.length) return emptyWord('notRated');
  return Math.round((clean.reduce((sum, value) => sum + value, 0) / clean.length) * 10) / 10;
}

/**
 * Both residual averages run over the same population, the rows whose
 * residual is assessed on both sides. Otherwise an open high-risk threat on
 * the current side would lower the current average and read as an
 * improvement. `excluded` counts the rows with an applicable side that
 * enter no average (open or partial residual on at least one side).
 * @param {Array<object>} results comparison rows
 * @returns {{ baseline: number|string, current: number|string, paired: number, excluded: number }}
 */
export function comparisonAverages(results) {
  const list = Array.isArray(results) ? results : [];
  const paired = list.filter(
    (r) => Number.isFinite(r?.baseline?.score) && Number.isFinite(r?.current?.score),
  );
  const applicable = list.filter(
    (r) => r?.baseline?.relevant === true || r?.current?.relevant === true,
  ).length;
  return {
    baseline: avg(paired.map((r) => r.baseline.score)),
    current: avg(paired.map((r) => r.current.score)),
    paired: paired.length,
    excluded: Math.max(0, applicable - paired.length),
  };
}

function renderComparisonSummary(results) {
  const host = document.getElementById('cmp-sum-grid');
  if (!host) return;
  // CSP hardening: metric colour carried by a CSS modifier class instead of an
  // inline style attribute (style-src-attr is forbidden under the strict delivery CSP).
  const averages = comparisonAverages(results);
  const averageNote = comparisonAverageNote(averages);
  const metrics = [
    {
      value: results.filter((r) => r.deltaType === 'worse').length,
      label: label('comparison.deteriRes', 'Deteriorated (Residual)'),
      tone: 'cmp-val--high',
    },
    {
      value: results.filter((r) => r.deltaType === 'better').length,
      label: label('comparison.imprRes', 'Improved (Residual)'),
      tone: 'cmp-val--low',
    },
    {
      value: results.filter((r) => r.deltaType === 'status').length,
      label: label('comparison.statusChanges', 'Status Changes'),
      tone: 'cmp-val--neutral',
    },
    {
      value: results.filter((r) => r.deltaType === 'added').length,
      label: label('comparison.newThreats', 'New Threats'),
      tone: 'cmp-val--neutral',
    },
    {
      value: results.filter((r) => r.deltaType === 'removed').length,
      label: label('comparison.removedThreats', 'Removed Threats'),
      tone: 'cmp-val--med',
    },
    {
      value: averages.baseline,
      label: label('comparison.avgResOld', 'Avg Residual (old)'),
      note: averageNote,
      tone: 'cmp-val--neutral',
    },
    {
      value: averages.current,
      label: label('comparison.avgResCur', 'Avg Residual (current)'),
      note: averageNote,
      tone: 'cmp-val--neutral',
    },
  ];
  host.innerHTML = metrics
    .map(
      (item) => `
    <div class="metric">
      <div class="val ${item.tone}">${escapeHtml(item.value)}</div>
      <div class="lbl">${escapeHtml(item.label)}</div>${item.note ? `\n      <div class="lbl">${escapeHtml(item.note)}</div>` : ''}
    </div>
  `,
    )
    .join('');
}

/**
 * Basis of the residual averages: n rows assessed on both sides, and the
 * applicable rows left out. Empty when no row is applicable.
 * @param {{ paired: number, excluded: number }} averages
 * @returns {string}
 */
export function comparisonAverageNote(averages) {
  const paired = Number(averages?.paired) || 0;
  const excluded = Number(averages?.excluded) || 0;
  if (paired === 0 && excluded === 0) return '';
  const basis = label(
    'comparison.avgBasis',
    'n = {n} with residual assessed on both sides',
  ).replace('{n}', String(paired));
  if (excluded === 0) return basis;
  const left = label(
    'comparison.avgExcluded',
    '{n} without an assessed residual on both sides not included',
  ).replace('{n}', String(excluded));
  return `${basis}; ${left}`;
}

function riskClass(score) {
  // Descriptor-driven: the active risk model decides the band colour. For
  // riskfant-default the bands end at 5/8/10/11; other models (e.g. 3×3
  // likelihood×impact) use their own band limits.
  if (!Number.isFinite(score)) return 'r-none';
  return bandForScore(score)?.cssClass || 'r-none';
}

/**
 * Word of a comparison side without a score, short enough for the score
 * column: "open" while an applicable residual is still unrated, "none" when
 * the side has nothing to rate (threat not in
 * that catalogue state, or not relevant). Never a lone dash.
 */
function sideGapWord(side) {
  return side?.relevant === true ? emptyWord('pending') : emptyWord('notApplicable');
}

/**
 * Delta word of a row without a numeric delta: "open" when one side is an
 * applicable, unrated residual, otherwise "none".
 */
function rowGapWord(result) {
  const sides = [result?.baseline, result?.current];
  return sides.some((side) => side?.relevant === true && !Number.isFinite(side?.score))
    ? emptyWord('pending')
    : emptyWord('notApplicable');
}

/**
 * Residual pill of one comparison side. Only an assessed panel shows a score
 * and band colour; an open or partial panel shows its status text (never a
 * substitute 0).
 */
function riskPill(side) {
  const score = side?.score;
  if (side?.relevant === true && side?.residualStatus && side.residualStatus !== 'assessed') {
    // The risk-flow column only fits a score or a short word: the pill shows
    // "open", the full status is its title and aria-label.
    const full = escapeHtml(panelStatusText('residual', side.residualStatus, t));
    const short = emptyWord('pending');
    return `<span class="risk-pill r-none risk-pill--status" data-assessment-status="${escapeHtml(side.residualStatus)}" title="${full}" aria-label="${full}">${escapeHtml(short)}</span>`;
  }
  if (Number.isFinite(score)) {
    return `<span class="risk-pill ${riskClass(score)}">${escapeHtml(score)}</span>`;
  }
  const status = escapeHtml(sideStatusText(side));
  return `<span class="risk-pill r-none risk-pill--status" title="${status}" aria-label="${status}">${escapeHtml(sideGapWord(side))}</span>`;
}

function phaseCssClass(result) {
  const phaseId = normalizePhaseId(result?.phaseId || result?.phase || result?.phaseLabel);
  return getPhase(phaseId)?.cssClass || '';
}

function comparisonPhaseLabel(result, empty = emptyWord()) {
  const text = displayPhaseLabel(
    [result?.phaseId, result?.phaseLabel, result?.phase],
    t,
    result?.phase || 'production',
  );
  return text || empty;
}

function comparisonThreatName(result) {
  return textFromKey(
    result?.nameKey,
    result?.name,
    result?.title,
    `${label('threat.label', 'Threat')} ${result?.displayId || result?.id || ''}`,
  );
}

function statusText(value) {
  if (value === true) return label('comparison.relevant', 'Relevant');
  if (value === false) return label('comparison.notRelevant', 'Not relevant');
  return label('comparison.open', 'Open');
}

/**
 * Status of one comparison side: the relevance decision, and for an
 * applicable threat whose residual panel is not assessed the panel status
 * ("Residual risk not assessed", "Residual risk partially assessed").
 */
function sideStatusText(side) {
  if (side?.relevant === true && side?.residualStatus && side.residualStatus !== 'assessed') {
    return panelStatusText('residual', side.residualStatus, t);
  }
  return statusText(side?.relevant);
}

/**
 * Short form of sideStatusText for the narrow status-change pill
 * ("Relevant → Not assessed"); the full text is the pill's title.
 */
function sideStatusChipText(side) {
  if (side?.relevant === true && side?.residualStatus && side.residualStatus !== 'assessed') {
    return panelStatusChipLabel(side.residualStatus, t);
  }
  return statusText(side?.relevant);
}

function statusDeltaClass(result) {
  const from = result?.baseline?.relevant;
  const to = result?.current?.relevant;
  if (from === true && to === false) return 'delta-status-positive';
  if (from === false && to === true) return 'delta-status-negative';
  if (from === undefined && to !== undefined) return 'delta-status-info';
  if (from !== undefined && to === undefined) return 'delta-status-neutral';
  return 'delta-status-info';
}

/** What changed while the residual risk stayed the same (deltaType 'values'). */
function valueChangeText(result) {
  return label(
    {
      inherent: 'comparison.values.inherent',
      protection: 'comparison.values.protection',
    }[result.valueChange] || 'comparison.values.axes',
    'Rating changed',
  );
}

function deltaPill(result) {
  const type = result.deltaType;
  if (type === 'worse')
    return `<span class="delta-pill delta-worse">${label('comparison.filter.deteriorated', 'Deteriorated')}</span>`;
  if (type === 'better')
    return `<span class="delta-pill delta-better">${label('comparison.filter.improved', 'Improved')}</span>`;
  if (type === 'added')
    return `<span class="delta-pill delta-new">${label('comparison.newInCatalog', 'New in Catalog')}</span>`;
  if (type === 'removed')
    return `<span class="delta-pill delta-gone">${label('comparison.removedFromCatalog', 'Removed from Catalog')}</span>`;
  if (type === 'status') {
    const full = escapeHtml(
      `${sideStatusText(result.baseline)} → ${sideStatusText(result.current)}`,
    );
    return `<span class="delta-pill ${statusDeltaClass(result)}" title="${full}" aria-label="${full}">${escapeHtml(sideStatusChipText(result.baseline))} → ${escapeHtml(sideStatusChipText(result.current))}</span>`;
  }
  if (type === 'values')
    return `<span class="delta-pill delta-status-info">${escapeHtml(valueChangeText(result))}</span>`;
  return `<span class="delta-pill delta-same">${label('comparison.unchanged', 'Unchanged')}</span>`;
}

function resultMatchesSearch(result, query) {
  const q = String(query || '')
    .trim()
    .toLowerCase();
  if (!q) return true;
  return [
    comparisonThreatName(result),
    result.name,
    result.description,
    comparisonPhaseLabel(result),
    // Every framework column the evidence lists.
    ...Object.values(
      result.mappings && typeof result.mappings === 'object' ? result.mappings : {},
    ).flat(Infinity),
  ].some((value) =>
    String(value || '')
      .toLowerCase()
      .includes(q),
  );
}

function visibleResults(results) {
  const state = getState('compare') || {};
  const activeFilter = FILTERS.has(state.activeFilter) ? state.activeFilter : FILTER_ALL;
  const query = state.searchQuery || '';
  return results
    .filter((result) => activeFilter === FILTER_ALL || result.deltaType === activeFilter)
    .filter((result) => resultMatchesSearch(result, query));
}

// The workbook keeps its established cell value for a missing delta (shared export contract); the
// view reads the gap in words.
const WORKBOOK_EMPTY_DELTA = '\u2013';
function deltaNumberText(delta, empty = WORKBOOK_EMPTY_DELTA) {
  if (delta === null || delta === undefined) return empty;
  if (delta === 0) return '±0';
  return `${delta > 0 ? '+' : ''}${delta}`;
}

function comparisonTableHeaderHtml() {
  return `
    <div class="cmp-table-header" aria-hidden="true">
      <span class="cmp-th-id">${escapeHtml(label('comparison.table.id', '#'))}</span>
      <span>${escapeHtml(label('comparison.table.threat', 'Threat'))}</span>
      <span>${escapeHtml(label('comparison.table.phase', 'Phase'))}</span>
      <span>${escapeHtml(label('comparison.table.change', 'Change'))}</span>
      <span class="cmp-th-risk">${escapeHtml(label('comparison.table.residual', 'Residual old → current'))}</span>
      <span class="cmp-th-delta">${escapeHtml(label('comparison.table.delta', 'Delta'))}</span>
    </div>
  `;
}

function renderComparisonResults(results = getState('compare')?.comparisonResults || []) {
  const tableContainer = document.getElementById('cmp-table');
  if (!tableContainer) return;

  const allResults = Array.isArray(results) ? results : [];
  renderComparisonSummary(allResults);
  const shown = visibleResults(allResults);

  if (!shown.length) {
    tableContainer.innerHTML = `${comparisonTableHeaderHtml()}<p data-i18n="comparison.noEntries" class="cmp-no-entries">${escapeHtml(label('comparison.noEntries', 'No entries for this filter.'))}</p>`;
    return;
  }

  tableContainer.innerHTML = comparisonTableHtml(shown);
}

/**
 * Markup of the comparison list (header and rows). Exported for the layout
 * guards: every text a row can carry must fit its grid column.
 * @param {Array<object>} shown comparison rows
 * @returns {string}
 */
export function comparisonTableHtml(shown) {
  return (
    comparisonTableHeaderHtml() +
    (Array.isArray(shown) ? shown : [])
      .map(
        (result) => `
    <div class="cmp-row" data-delta="${escapeHtml(result.deltaType)}">
      <span class="cmp-id">#${escapeHtml(result.displayId)}</span>
      <span class="cmp-name">${escapeHtml(comparisonThreatName(result))}</span>
      <span class="phase-badge ${escapeHtml(phaseCssClass(result))}">${escapeHtml(comparisonPhaseLabel(result))}</span>
      ${deltaPill(result)}
      <span class="cmp-risk-flow">${riskPill(result.baseline)}<span class="cmp-arrow">→</span>${riskPill(result.current)}</span>
      <span class="cmp-delta">${escapeHtml(deltaNumberText(result.delta, rowGapWord(result)))}</span>
    </div>
  `,
      )
      .join('')
  );
}

export function setComparisonSearch(query) {
  const clean = String(query || '');
  emit('comparison-search', { query: clean });
  setState('compare', (s) => ({ ...s, searchQuery: clean }));
  const clear = document.getElementById('cmp-search-clear');
  if (clear) {
    clear.hidden = !clean;
    clear.style.display = clean ? 'block' : 'none';
  }
  renderComparisonResults();
}

export function clearComparisonSearch() {
  const searchInput = document.getElementById('cmp-search-input');
  if (searchInput) searchInput.value = '';
  setComparisonSearch('');
}

export function setCompareFilter(filterType, element) {
  const clean =
    String(filterType || FILTER_ALL)
      .trim()
      .toLowerCase() || FILTER_ALL;
  const activeFilter = FILTERS.has(clean) ? clean : FILTER_ALL;
  emit('comparison-filter', { filterType: activeFilter });
  setState('compare', (s) => ({ ...s, activeFilter }));
  document.querySelectorAll('#cmp-filter-bar .chip').forEach((chip) => {
    const active = chip === element || chip.getAttribute('data-val') === activeFilter;
    chip.classList.toggle('active', active);
    chip.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  renderComparisonResults();
  return true;
}

function handleComparisonSearch(e) {
  setComparisonSearch(e.target.value);
}

function handleComparisonFilter(e) {
  const chip = e.currentTarget;
  setCompareFilter(chip.dataset.val || chip.dataset.filter || chip.textContent, chip);
}

function handleComparisonSearchClear() {
  clearComparisonSearch();
}

function setupComparisonListeners() {
  if (_listenersAttached || typeof document === 'undefined') return;
  let attached = false;

  const cmpFileInput = document.getElementById('cmp-file');
  if (cmpFileInput && !cmpFileInput.dataset.onChange) {
    cmpFileInput.addEventListener('change', loadComparisonFile);
    attached = true;
  }

  const cmpSearchInput = document.getElementById('cmp-search-input');
  if (cmpSearchInput && !cmpSearchInput.dataset.onInput) {
    cmpSearchInput.addEventListener('input', handleComparisonSearch);
    attached = true;
  }

  const cmpFilterBar = document.getElementById('cmp-filter-bar');
  if (cmpFilterBar && !cmpFilterBar.dataset.rkfCompareListeners) {
    cmpFilterBar.querySelectorAll('.chip:not([data-action])').forEach((chip) => {
      chip.addEventListener('click', handleComparisonFilter);
      attached = true;
    });
    cmpFilterBar.dataset.rkfCompareListeners = '1';
  }

  const cmpSearchClear = document.getElementById('cmp-search-clear');
  if (cmpSearchClear && !cmpSearchClear.dataset.action) {
    cmpSearchClear.addEventListener('click', handleComparisonSearchClear);
    attached = true;
  }

  if (attached || cmpFileInput || cmpSearchInput || cmpFilterBar || cmpSearchClear) {
    _listenersAttached = true;
  }
}

function init() {
  setupComparisonListeners();
  installStep4RenderListener();
}

function enter() {
  const container = document.getElementById('step4');
  if (!container) return;

  setupComparisonListeners();
  initCurrentComparisonCard();
  render(container);
}

function leave() {
  // No cleanup needed.
}

let renderListenerInstalled = false;

function installStep4RenderListener() {
  if (renderListenerInstalled || typeof document === 'undefined') return;
  renderListenerInstalled = true;
  document.addEventListener(STEP4_RENDER_COMPARE_EVENT, () => {
    enter();
  });
}

function render() {
  initCurrentComparisonCard();
  const compareState = getState('compare') || {};
  if (compareState.baselineData) {
    loadComparisonBaseline(compareState.baselineData);
    setDisplay('cmp-results', 'block');
    setDisplay('cmp-pdf-btn', 'flex');
    setDisplay('cmp-xlsx-card', 'flex');
    setDisplay('cmp-xlsx-btn', 'inline-flex');
    // The comparison is a derived view over the live Step-2 scores and
    // is recomputed on every entry. A cached `comparisonResults` array is
    // never rendered as-is, so the screen cannot drift from the comparison
    // PDF/XLSX (which recompute as well) after Step-2 edits.
    calculateComparison();
  }
}

/**
 * Comparison rows for the workbook. Column names follow the export language;
 * the same names as the comparison workbook of the ui-v2 interface.
 * @param {Array<object>} results
 * @returns {Array<Record<string, unknown>>}
 */
export function comparisonWorkbookRows(results, language = getCurrentLanguage()) {
  const lang = String(language || '').startsWith('en') ? 'en' : 'de';
  // Column names, order and empty texts from the one shared source of both
  // interfaces (export/tabular-text.js).
  return results.map((item) =>
    comparisonSheetRow(
      {
        id: item.displayId,
        threat: comparisonThreatName(item),
        phase: comparisonPhaseLabel(item, exportEmptyValue(lang)),
        change:
          {
            better: label('comparison.filter.improved', 'Improved'),
            worse: label('comparison.filter.deteriorated', 'Deteriorated'),
            added: label('comparison.filter.newThreat', 'New Threat'),
            removed: label('comparison.filter.removed', 'Removed Threat'),
            status: label('comparison.filter.statusChange', 'Status Change'),
            values: valueChangeText(item),
            same: label('comparison.filter.unchanged', 'Unchanged'),
          }[item.deltaType] || item.deltaType,
        statusBaseline: sideStatusText(item.baseline),
        statusCurrent: sideStatusText(item.current),
        residualBaseline: item.baseline.score,
        residualCurrent: item.current.score,
        residualChange: deltaNumberText(item.delta),
        inherentBaseline: item.baseline.inherentScore,
        inherentCurrent: item.current.inherentScore,
      },
      lang,
    ),
  );
}

function threatReferenceKeys(threat) {
  const number = Number(threat?.number || threat?.id);
  return [
    String(threat?.stableId || '').trim(),
    typeof threat?.id === 'string' ? threat.id.trim() : '',
    Number.isInteger(number) && number > 0 ? `T-${String(number).padStart(3, '0')}` : '',
    Number.isInteger(number) && number > 0 ? String(number) : '',
  ].filter(Boolean);
}

function mapThreatsByReferenceKey(threats) {
  const byKey = new Map();
  (Array.isArray(threats) ? threats : []).forEach((threat) => {
    threatReferenceKeys(threat).forEach((key) => byKey.set(key, threat));
  });
  return byKey;
}

function comparisonReferenceThreats(baseline) {
  let customThreats = [];
  try {
    customThreats = readRuntimeCustomThreats();
  } catch (err) {
    console.warn('[RKF-Compare] Could not read custom threats for reference export:', err);
  }
  return {
    current: mapThreatsByReferenceKey([
      ...listThreats(),
      ...listRetiredThreats(),
      ...customThreats.map((threat) => ({ ...threat, custom: true })),
    ]),
    baseline: mapThreatsByReferenceKey([
      ...(Array.isArray(baseline?.baselineCatalog) ? baseline.baselineCatalog : []),
      ...(Array.isArray(baseline?.customThreats)
        ? baseline.customThreats.map((threat) => ({ ...threat, custom: true }))
        : []),
    ]),
  };
}

function findComparisonReferenceThreat(item, maps) {
  const keys = [
    String(item?.stableId || '').trim(),
    Number.isInteger(Number(item?.displayId))
      ? `T-${String(Number(item.displayId)).padStart(3, '0')}`
      : '',
    String(item?.displayId || item?.id || '').trim(),
  ].filter(Boolean);
  const preferredSet = item?.deltaType === 'removed' ? 'baseline' : 'current';
  const fallbackSet = preferredSet === 'current' ? 'baseline' : 'current';
  for (const key of keys) {
    const threat = maps[preferredSet].get(key);
    if (threat) return { threat, referenceSet: preferredSet };
  }
  for (const key of keys) {
    const threat = maps[fallbackSet].get(key);
    if (threat) return { threat, referenceSet: fallbackSet };
  }
  return null;
}

/**
 * Build the dedicated Compare-XLSX reference sheet from exact evidence only.
 * Exported for a narrow contract test; callers receive already-localized flat
 * rows and never have to inspect or infer evidence fields themselves.
 */
export function buildComparisonReferenceEvidenceRows(results, options = {}) {
  const language = String(options.language || getCurrentLanguage()).startsWith('en') ? 'en' : 'de';
  const maps = comparisonReferenceThreats(options.baseline || {});
  return (Array.isArray(results) ? results : []).flatMap((item) => {
    const source = findComparisonReferenceThreat(item, maps);
    if (!source) return [];
    return buildThreatReferenceEvidenceRows(source.threat, { language }).map((row) =>
      referenceEvidenceWorkbookRow(
        row,
        {
          threatId:
            item?.stableId || source.threat?.stableId || source.threat?.id || item?.displayId,
          threatName: comparisonThreatName(item),
          referenceSet: source.referenceSet,
        },
        language,
      ),
    );
  });
}

function worksheetColumnName(count) {
  let value = Math.max(1, Number(count) || 1);
  let result = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    value = Math.floor((value - 1) / 26);
  }
  return result;
}

function styleReferenceEvidenceSheet(sheet) {
  const tableRows = Array.isArray(sheet?.__rkfRows) ? sheet.__rkfRows : [];
  const columnWidths = [15, 34, 14, 24, 38, 22, 26];
  sheet.__rkfRows = tableRows.map((row, rowIndex) => {
    return row.map((value) => ({ v: value, s: rowIndex === 0 ? 3 : 5 }));
  });
  const columnCount = tableRows[0]?.length || 1;
  sheet['!cols'] = columnWidths.slice(0, columnCount).map((wch) => ({ wch }));
  sheet['!freeze'] = { xSplit: 2, ySplit: 1 };
  sheet['!autofilter'] = {
    ref: `A1:${worksheetColumnName(columnCount)}${Math.max(1, tableRows.length)}`,
  };
  sheet['!rows'] = tableRows.map((row, rowIndex) => {
    if (rowIndex === 0) return { hpt: 32 };
    const wrappedLines = row.reduce((maxLines, value, columnIndex) => {
      const text = String(value ?? '');
      const explicitLines = text.split(/\r?\n/);
      const usableWidth = Math.max(8, (columnWidths[columnIndex] || 12) - 2);
      const estimatedLines = explicitLines.reduce(
        (total, line) => total + Math.max(1, Math.ceil(line.length / usableWidth)),
        0,
      );
      return Math.max(maxLines, estimatedLines);
    }, 1);
    return { hpt: Math.min(180, Math.max(32, wrappedLines * 13.5 + 8)) };
  });
}

export async function exportComparisonWorkbook() {
  await flushExportState('comparison-xlsx-export');
  const compareState = getState('compare') || {};
  const baseline = compareState.baselineData;
  const results = baseline ? calculateComparison() : [];

  // Two expected situations, both warnings: no baseline loaded yet, or a
  // baseline without any comparable entries.
  if (!baseline) {
    safeToast(
      runtimeText(
        'comparison.exportNoBaseline',
        'Load an earlier state (project file) first to export the comparison.',
      ),
      'warning',
    );
    return;
  }
  if (!Array.isArray(results) || !results.length) {
    safeToast(
      runtimeText('comparison.exportNoResults', 'The comparison contains no entries to export.'),
      'warning',
    );
    return;
  }

  const XLSX = await getXLSX();
  const language = getCurrentLanguage();
  const wb = XLSX.utils.book_new();
  const sheetLang = language === 'en' ? 'en' : 'de';
  const comparisonSheet = XLSX.utils.json_to_sheet(comparisonWorkbookRows(results, sheetLang));
  comparisonSheet['!cols'] = comparisonSheetColumns();
  XLSX.utils.book_append_sheet(wb, comparisonSheet, exportSheetName('comparison', sheetLang));

  // Headers and sheet names in the export language, shared source.
  const currentSheet = XLSX.utils.json_to_sheet(
    results.map((item) =>
      comparisonCurrentSheetRow(
        {
          id: item.displayId,
          threat: comparisonThreatName(item),
          phase: comparisonPhaseLabel(item, exportEmptyValue(sheetLang)),
          relevance: sideStatusText(item.current),
          residual: item.current.score,
          inherent: item.current.inherentScore,
        },
        sheetLang,
      ),
    ),
  );
  XLSX.utils.book_append_sheet(wb, currentSheet, exportSheetName('currentAssessment', sheetLang));

  const referenceRows = buildComparisonReferenceEvidenceRows(results, { baseline, language });
  if (referenceRows.length) {
    const referenceSheet = XLSX.utils.json_to_sheet(referenceRows);
    styleReferenceEvidenceSheet(referenceSheet);
    XLSX.utils.book_append_sheet(
      wb,
      referenceSheet,
      exportSheetName('frameworkReferences', sheetLang),
    );
  }
  finalizeReportWorkbook(wb, sheetLang, { emptyValue: exportNotRatedValue(sheetLang) });

  const sys = readSystemDataFlat();
  // Pass the RAW system name so buildAssessmentFilename()'s
  // shared sanitizeFilenameSegment() produces the same clean hyphen slug as every
  // other export. Pre-mangling spaces to underscores would give an inconsistent
  // `Name_With_Underscores` (and a `-_` artifact) filename for this export only.
  const filename = buildFilename(
    exportFileLabel('threat', 'comparisonWorkbook', sheetLang),
    'xlsx',
    {
      systemName: sys.name || '',
    },
  );
  XLSX.writeFile(wb, filename);
  safeToast(
    runtimeText(
      'toast.comparisonXlsxExported',
      'Comparison provided as an Excel file for download: {filename}.',
      { filename },
    ),
    'success',
  );
}

registerStep({
  id: 'step4',
  label: 'Version Comparison',
  init,
  enter,
  leave,
});

if (typeof window !== 'undefined') {
  window.__RKF_COMPARE_EXPORT_XLSX__ = exportComparisonWorkbook;
}
