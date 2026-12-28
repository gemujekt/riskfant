import { registry } from '../../lib/registry.js';
import { exportCard } from '../../views/export-center.js';
import { sysTypeLabel } from '../../views/uebersicht.js';
// risiko/vergleich: choose a baseline (a file with every check of the shared import, the current state or
// the version history), version cards, key figures, delta table with search and filter, exports, risk-model
// lock, „Basis entfernen“.
// Delta rows come from the real comparison core (@riskfant/domain-core compare: validateBaselineImport, buildComparisonRows).
import { h, icon, clear, fmtDate } from '../../lib/dom.js';
import { afterPress } from '../../lib/focus.js';
import { moduleName } from '../../lib/module-names.js';
import { store } from '../../lib/store.js';
import { toast, dialog, confirmDialog } from '../../shell/services.js';
import * as CMP from '../../../../packages/domain-core/dist/compare/index.js';
import {
  APP_FILE_KINDS,
  IMPORT_ERROR_CODES,
  detectAppFileKind,
  detectFutureVersion,
  importErrorMessage,
} from '../../../core/import/import-error-taxonomy.js';
import {
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
} from '../../../contracts.js';
import {
  panelStatusChipLabel,
  panelStatusText,
  bandForAssessedScore,
} from '../../../services/threat-assessment-status.js';
import * as M from './model.js';
import { t } from '../../lib/rkf.js';
import { fmtNum, lang } from '../../lib/lang.js';
import {
  comparisonCurrentSheetRow,
  comparisonSheetRow,
  exportEmptyValue,
} from '../../../export/tabular-text.js';
import { formatExportDateTime } from '../../../export/export-text-rules.js';
import { pill, phaseChip, preserve, emptyState, kpiGrid, kpiTile } from './ui.js';
import { emptyText } from '../../lib/empty.js';
import { statusChange, comparisonFilter } from './result-rules.js';
import { matchesThreat } from './threat-search.js';
import { baselineCatalogOf, baselineNumber } from '../../lib/version-baseline.js';
import { baselineCatalogOfFile } from './baseline-catalog.js';
import { resolveCatalogTextKey } from '../../../data/threats/catalog-texts.js';
import { listEntries } from '../../../utils/text-patterns.js';

const ui = () => store.ui('risiko.cmp', () => ({ q: '' }));
const FILE_MAX = 10 * 1024 * 1024;
const tr = (key, fallback, values = {}) => {
  const v = M.t(key, values);
  return v && v !== key
    ? v
    : String(fallback || '').replace(/\{(\w+)\}/g, (m0, n) =>
        values[n] !== undefined ? String(values[n]) : m0,
      );
};

/** Injected context of the comparison core, bound to store.doc. */
export function compareCtx() {
  return {
    getState: (slice) => (slice === 'threats' ? store.get('assessments', {}) || {} : null),
    t: M.t,
    getActiveCatalog: () => M.TH.getCatalog(),
    getDefaultCatalog: () => M.TH.getDefaultCatalog(),
    // The system profile only recommends: the comparison always covers every threat.
    filterThreatsByActiveProfile: (list) => list,
    readRuntimeCustomThreats: () => store.get('customThreats', []) || [],
    displayPhaseLabel: M.TH.displayPhaseLabel,
    normalizePhaseId: M.TH.normalizePhaseId,
    getRiskModelId: () => M.model().id,
    getRiskModelStamp: () => M.modelStamp(),
    resolveRiskPanel: (entry, panel) => M.EV.resolvePanelAssessment(entry, panel, M.model()),
  };
}

// Catalog names and versions are technical ("… Threat Catalog - Initial (EN)", "2026.10.24.2"): the
// standard catalog reads "Bedrohungskatalog, Stand 24.10.2026"; an own catalog keeps its name.
function catalogText(name, version) {
  const builtIn = !name || /threat catalog/i.test(String(name));
  const m = String(version || '').match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/);
  // Only a real calendar date reads as a date ("2026.07.0" stays a version).
  const iso = m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
  const valid = iso && !Number.isNaN(new Date(`${iso}T12:00:00`).getTime()) && Number(m[3]) > 0;
  const date = valid ? fmtDate(iso) : version;
  if (builtIn)
    return date ? t('v2.risiko.cmp.catalogAsOf', { date }) : t('v2.risiko.catalog.threatCatalog');
  return [name, date].filter(Boolean).join(', ');
}

const describeCatalog = (catalog) =>
  baselineCatalogOf(catalog, (threat) => {
    const name = t(threat.nameKey);
    return name && name !== threat.nameKey ? name : threat.name;
  });
/** What a baseline of the current state keeps of its catalogue; undefined for the shipped one. */
export const currentBaselineCatalog = () =>
  M.activeBaseCatalog() === M.shippedBaseCatalog()
    ? undefined
    : describeCatalog(M.activeBaseCatalog());
/** The baseline with the catalogue it was made with, before that catalogue is replaced. */
export const withBaselineCatalog = (baselineData) =>
  !baselineData || baselineData.baselineCatalog?.length
    ? baselineData
    : { ...baselineData, baselineCatalog: describeCatalog(M.activeBaseCatalog()).threats };

// Names of an own catalogue that is no longer in use: known in both languages through the baseline.
const namedBaselines = new WeakSet();
function registerBaselineNames(baseline) {
  if (namedBaselines.has(baseline)) return;
  namedBaselines.add(baseline);
  for (const threat of baseline.baselineCatalog || [])
    if (threat?.texts?.name) resolveCatalogTextKey(threat.texts.name, []);
}

export function comparison() {
  const b = store.get('compare.baselineData');
  if (!b) return { baseline: null, rows: [] };
  try {
    registerBaselineNames(b);
    return { baseline: b, rows: CMP.buildComparisonRows(compareCtx(), b) };
  } catch (e) {
    return { baseline: b, rows: [], error: String(e.message || e) };
  }
}

/** Same check order as the shared prepareComparisonBaseline: kind, size, future version, declared model, schema, model. */
// Stored keys (production, internal) shown with the labels of the system info, never raw.
function valueLabel(prefix, v) {
  if (!v) return '';
  const k = prefix + v;
  const out = t(k);
  return out && out !== k ? out : v;
}

function prepareBaseline(value) {
  const kind = detectAppFileKind(value);
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return { ok: false, code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  if (JSON.stringify(value).length > 5 * 1024 * 1024)
    return { ok: false, code: IMPORT_ERROR_CODES.TOO_LARGE, params: { maxMb: '5' } };
  if (kind !== APP_FILE_KINDS.COMBINED && kind !== APP_FILE_KINDS.UNKNOWN)
    return { ok: false, code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  const future = detectFutureVersion(value, {
    supportedSchema: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    supportedReader: COMBINED_ASSESSMENT_MIN_READER_VERSION,
  });
  if (future.future)
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.FUTURE_VERSION,
      params: { version: future.minReaderVersion || future.schemaVersion },
    };
  const active = M.model().id;
  const declared = typeof value.riskModel?.id === 'string' ? value.riskModel.id : '';
  if (declared && declared !== active)
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
      params: { baseline: declared, active },
    };
  const { valid, errors, sanitized } = CMP.validateBaselineImport(compareCtx(), value);
  if (!valid || !sanitized)
    return { ok: false, code: IMPORT_ERROR_CODES.SCHEMA_INVALID, detail: errors?.[0], errors };
  if ((sanitized.riskModel?.id || 'riskfant-default') !== active)
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
      params: { baseline: sanitized.riskModel.id, active },
    };
  return { ok: true, baseline: sanitized };
}
const modelName = (id) => M.RISK_MODEL_LABELS[id] || id;
function failureText(r) {
  if (r.params?.reason === 'empty-project') return M.tt('comparison.emptyProjectBaseline', {}, '');
  if (r.code === IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL && r.params?.baseline)
    return M.tt('comparison.riskModelMismatch', {}, '')
      .replace('{baseline}', modelName(r.params.baseline))
      .replace('{active}', modelName(r.params.active));
  const msg = importErrorMessage(r.code, r.params || {}, tr);
  return typeof msg === 'string'
    ? msg
    : [msg?.title, msg?.detail, msg?.hint, msg?.text].filter(Boolean).join(' ');
}

async function loadFile(file) {
  if (!file) return;
  if (file.size > FILE_MAX) {
    toast(failureText({ code: IMPORT_ERROR_CODES.TOO_LARGE, params: { maxMb: '10' } }), {
      kind: 'error',
      ms: 8000,
    });
    return;
  }
  let value;
  try {
    value = JSON.parse(await file.text());
  } catch {
    toast(failureText({ code: IMPORT_ERROR_CODES.NOT_JSON }), { kind: 'error', ms: 8000 });
    return;
  }
  let res;
  if (detectAppFileKind(value) === APP_FILE_KINDS.RKF_PROJECT) {
    try {
      const [{ prepareRkfProjectImport }, { currentContractContext }] = await Promise.all([
        import('../../../core/project-file.js'),
        import('../../../core/project-context.js'),
      ]);
      // The baseline keeps the threats of the file, whatever the catalog of the assessment holds.
      const project = await prepareRkfProjectImport(value, {
        ...currentContractContext(),
        keepDescribedThreats: true,
      });
      if (!project?.ok || !project.restorePayload)
        res = {
          ok: false,
          code:
            project?.compatibility?.status === 'futureVersion'
              ? IMPORT_ERROR_CODES.FUTURE_VERSION
              : IMPORT_ERROR_CODES.SCHEMA_INVALID,
          params: {},
        };
      else if (!Object.keys(project.restorePayload.assessments || {}).length)
        res = {
          ok: false,
          code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
          params: { reason: 'empty-project' },
        };
      else {
        const threatCatalog = baselineCatalogOfFile(value.catalog, {
          numbers: Object.keys(project.restorePayload.assessments).filter(
            (key) =>
              !(project.restorePayload.customThreats || []).some((own) => String(own.id) === key),
          ),
          shipped: describeCatalog(M.shippedBaseCatalog()),
        });
        res = prepareBaseline({ ...project.restorePayload, ...(threatCatalog ? { threatCatalog } : {}) });
      }
    } catch (e) {
      res = { ok: false, code: IMPORT_ERROR_CODES.SCHEMA_INVALID, detail: String(e) };
    }
  } else res = prepareBaseline(value);
  if (!res.ok) {
    toast(failureText(res), {
      kind: res.code === IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL ? 'warning' : 'error',
      ms: 9000,
    });
    return;
  }
  setBaseline(res.baseline, file.name);
}

function setBaseline(next, fileName) {
  const cur = store.get('compare.baselineData');
  const apply = () => {
    store.set('compare', {
      ...(store.get('compare') || {}),
      baselineData: { ...next, __fileName: fileName },
    });
    toast(
      next.projectName && next.version
        ? M.tt('toast.comparisonLoadedNamed', { name: next.projectName, version: next.version }, '')
            .replace('{name}', next.projectName)
            .replace('{version}', next.version)
        : M.tt('toast.comparisonLoaded', {}, ''),
      { saved: true, kind: 'success' },
    );
  };
  if (!cur) {
    apply();
    return;
  }
  dialog({
    title: t('v2.risiko.cmp.replaceTitle'),
    sub: t('v2.risiko.cmp.replaceSub'),
    body: h(
      'dl',
      { class: 'kv' },
      h('dt', {}, t('v2.risiko.cmp.previous')),
      h(
        'dd',
        {},
        `${cur.projectName || emptyText('name')}, ${cur.version || emptyText('version')}${cur.__fileName ? ', ' + cur.__fileName : ''}`,
      ),
      h('dt', {}, t('v2.risiko.cmp.new')),
      h(
        'dd',
        {},
        `${next.projectName || emptyText('name')}, ${next.version || emptyText('version')}${fileName ? ', ' + fileName : ''}`,
      ),
    ),
    actions: [
      {
        label: t('v2.risiko.action.cancel'),
        run: () => toast(M.tt('comparison.replaceCancelled', {}, '')),
      },
      { label: t('v2.risiko.cmp.replace'), primary: true, run: apply },
    ],
  });
}

/** Current state as baseline (same validation as a combined export). */
function snapshotCurrent(label) {
  const d = store.doc;
  if (!Object.keys(store.get('assessments', {}) || {}).length) {
    toast(t('v2.risiko.cmp.nothingToCapture'), { kind: 'warning', ms: 8000 });
    return;
  }
  const value = {
    system: d.system,
    project: d.project,
    versioning: d.versioning,
    assessments: store.get('assessments', {}),
    customThreats: d.customThreats,
    threatProfile: d.threatProfile,
    threatCatalog: currentBaselineCatalog(),
    riskModel: M.modelStamp(),
    exportDate: new Date().toISOString(),
    docVersion: d.versioning?.current,
  };
  const res = prepareBaseline(JSON.parse(JSON.stringify(value)));
  if (!res.ok) {
    toast(failureText(res), { kind: 'warning', ms: 8000 });
    return;
  }
  setBaseline(
    { ...res.baseline, version: label || res.baseline.version },
    t('v2.risiko.cmp.snapshotName'),
  );
}

export function renderVergleich(el, ctx) {
  const root = h('div', { class: 'page rk-cmp' });
  el.append(root);
  const draw = () =>
    preserve(root, [], () => {
      clear(root);
      root.append(...build(ctx, draw).filter(Boolean));
    });
  const off = store.subscribe((e) => {
    if (!root.isConnected) {
      off();
      return;
    }
    if (e.type === 'doc') afterPress(draw);
  });
  draw();
}

const statusText = (v) =>
  v === true
    ? M.tt('comparison.relevant', {}, 'Relevant')
    : v === false
      ? M.tt('comparison.notRelevant', {}, 'Nicht relevant')
      : M.tt('comparison.open', {}, 'Offen');
const sideFull = (s) =>
  s?.relevant === true && s?.residualStatus && s.residualStatus !== 'assessed'
    ? panelStatusText('residual', s.residualStatus, M.t)
    : statusText(s?.relevant);
/** Panel status in the short wording of the pills; an assessed panel reads "Bewertet". */
const panelWord = (status) =>
  status === 'assessed' ? t('v2.risiko.cmp.panelAssessed') : panelStatusChipLabel(status, M.t);
/**
 * Wording of a status row (result-rules.js statusChange): a change of relevance names both
 * relevances; between two relevant sides the changed rating is named with its status on both
 * sides, never a status next to a relevance.
 */
function statusChangeLabel(r) {
  const c = statusChange(r);
  if (c.kind === 'relevance') return `${statusText(c.from)} → ${statusText(c.to)}`;
  if (c.kind === 'values') return t('v2.risiko.cmp.changeValues');
  return t(
    c.kind === 'residual' ? 'v2.risiko.cmp.changeResidual' : 'v2.risiko.cmp.changeInherent',
    {
      from: panelWord(c.from),
      to: panelWord(c.to),
    },
  );
}
/** What changed while the residual risk stayed the same (deltaType 'values' of the comparison core). */
function valueChangeLabel(r) {
  if (r.valueChange === 'protection') return M.tt('comparison.values.protection');
  if (r.valueChange !== 'inherent') return M.tt('comparison.values.axes');
  const side = (s) => s?.inherentScore ?? panelWord(s?.inherentStatus || 'unassessed');
  return t('v2.risiko.cmp.changeInherent', { from: side(r.baseline), to: side(r.current) });
}
/** Merged catalogue threat behind a comparison row that is no longer part of the active catalogue. */
const mergedOf = (r) => (!r.custom && !M.threatByKey(r.id) ? M.retiredByKey(r.id) : null);
function changePill(r) {
  if (r.deltaType === 'worse')
    return pill('bad', M.tt('comparison.filter.deteriorated', {}, 'Verschlechtert'));
  if (r.deltaType === 'better')
    return pill('ok', M.tt('comparison.filter.improved', {}, 'Verbessert'));
  if (r.deltaType === 'added')
    return pill('info', M.tt('comparison.newInCatalog', {}, 'Neu im Katalog'));
  if (r.deltaType === 'removed')
    return pill('warn', M.tt('comparison.removedFromCatalog', {}, 'Aus Katalog entfernt'));
  if (r.deltaType === 'status') {
    const f = r.baseline?.relevant;
    const to = r.current?.relevant;
    const cls =
      f === true && to === false
        ? 'ok'
        : f === false && to === true
          ? 'bad'
          : f !== undefined && to === undefined
            ? 'neutral'
            : 'info';
    return pill(cls, statusChangeLabel(r));
  }
  if (r.deltaType === 'values') return pill('info', valueChangeLabel(r));
  return pill('neutral', M.tt('comparison.unchanged', {}, 'Unverändert'));
}
/** One term per change kind in view, filter, PDF and Excel. */
export function changeLabel(r) {
  if (r.deltaType === 'status') return statusChangeLabel(r);
  if (r.deltaType === 'values') return valueChangeLabel(r);
  return (
    {
      worse: M.tt('comparison.filter.deteriorated', {}, 'Verschlechtert'),
      better: M.tt('comparison.filter.improved', {}, 'Verbessert'),
      added: M.tt('comparison.newInCatalog', {}, 'Neu'),
      removed: M.tt('comparison.removedFromCatalog', {}, 'Entfernt'),
    }[r.deltaType] || M.tt('comparison.unchanged', {}, 'Unverändert')
  );
}
/** Change of the residual risk ("+2", "−1"), or null without a value on both sides. */
const deltaValue = (r) =>
  r.delta == null
    ? null
    : `${r.delta > 0 ? '+' : r.delta < 0 ? '−' : '±'}${Math.abs(r.delta)}`;
/** Rows of the comparison workbook, from the same rows and texts as the view (columns in the UI language). */
export function comparisonSheetRows(rows, language = lang()) {
  // Column names, order and empty texts come from the one shared source
  // (export/tabular-text.js).
  const l = language === 'en' ? 'en' : 'de';
  return rows.map((r) =>
    comparisonSheetRow(
      {
        id: r.displayId,
        threat: CMP.textFromKey(compareCtx(), r.nameKey, r.name, r.title, `#${r.displayId}`),
        phase: M.phaseText(r.phaseId || 'production'),
        change: changeLabel(r),
        statusBaseline: sideFull(r.baseline),
        statusCurrent: sideFull(r.current),
        residualBaseline: r.baseline?.score,
        residualCurrent: r.current?.score,
        residualChange: deltaValue(r) ?? exportEmptyValue(l),
        inherentBaseline: r.baseline?.inherentScore,
        inherentCurrent: r.current?.inherentScore,
      },
      l,
    ),
  );
}
/** Rows of the current-assessment sheet: the current side of every compared threat. */
export function comparisonCurrentRows(rows, language = lang()) {
  const l = language === 'en' ? 'en' : 'de';
  return rows.map((r) =>
    comparisonCurrentSheetRow(
      {
        id: r.displayId,
        threat: CMP.textFromKey(compareCtx(), r.nameKey, r.name, r.title, `#${r.displayId}`),
        phase: M.phaseText(r.phaseId || 'production'),
        relevance: sideFull(r.current),
        residual: r.current?.score,
        inherent: r.current?.inherentScore,
      },
      l,
    ),
  );
}

/**
 * Document information of the comparison workbook: the system and both compared versions with
 * their dates, so the file says what it compares without the report next to it.
 */
export function comparisonInfoRows(baseline, language = lang(), now = new Date(), rows = []) {
  const l = language === 'en' ? 'en' : 'de';
  const L = (de, en) => (l === 'en' ? en : de);
  const empty = exportEmptyValue(l);
  const date = (v) => (v ? formatExportDateTime(v, l) : empty);
  return [
    [L('Dokumentinformationen', 'Document information'), ''],
    [
      L('Systemname', 'System name'),
      store.get('system.name') || store.get('project.name') || empty,
    ],
    [L('Vergleichsstand: Version', 'Baseline: version'), baselineNumber(baseline) || empty],
    [L('Vergleichsstand: Datum', 'Baseline: date'), date(baseline?.exportDate)],
    [L('Aktueller Stand: Version', 'Current state: version'), store.doc?.docVersion || empty],
    [L('Exportzeitpunkt', 'Export time'), date(now)],
    ...(replacedText(rows) ? [[L('Hinweis', 'Note'), replacedText(rows)]] : []),
    // Details that were not entered are left out.
  ].filter(([, value]) => value !== empty);
}

/** Note for a comparison across two catalogues that use a number for different threats. */
function replacedText(rows) {
  const n = rows.filter((r) => r.replaced && r.deltaType === 'removed').length;
  return n ? t(n === 1 ? 'comparison.replacedOne' : 'comparison.replaced', { n }) : '';
}

const unrated = (side) => side?.score == null;
const bothUnrated = (r) => unrated(r.baseline) && unrated(r.current);
function scorePill(score, side) {
  if (score == null) {
    return pill('none', emptyText('rating'), {
      title: sideFull(side),
      'aria-label': sideFull(side),
    });
  }
  const b = bandForAssessedScore(score);
  return pill(M.bandClass(b), `${M.bandLabel(b)} (${score})`);
}
function search(r, q) {
  if (!q.trim()) return true;
  const texts = [
    CMP.textFromKey(compareCtx(), r.nameKey, r.name),
    r.name,
    r.description,
    r.phaseLabel,
    ...Object.values(r.mappings || {}).flat(),
    M.referenceText(M.threatByKey(r.id)),
  ];
  return matchesThreat(r.displayId, texts.join(' \u0001 '), q);
}

const baselineTitle = (baseline) =>
  [baselineNumber(baseline) || emptyText('version'), baseline.exportDate ? fmtDate(baseline.exportDate) : '']
    .filter(Boolean)
    .join(', ');

function build(ctx, draw) {
  const u = ui();
  const c = store.get('compare') || {};
  const { baseline, rows, error } = comparison();
  const d = store.doc;
  const sys = d.system || {};
  const pr = d.project || {};
  const fileInput = h('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    'aria-hidden': 'true',
    onchange: (e) => {
      loadFile(e.target.files?.[0]);
      e.target.value = '';
    },
  });
  const pick = () => fileInput.click();

  const header = h(
    'div',
    { class: 'page-h' },
    h(
      'div',
      { class: 'stack-s' },
      h('div', { class: 'eyebrow' }, moduleName('threatAnalysis')),
      h('h1', {}, M.tt('comparison.title', {}, 'Vergleich')),
      h('p', {}, M.tt('comparison.desc2', {}, '')),
    ),
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => ctx.go('risiko/wirkungsketten'),
        },
        icon('chevron', 12, 'flip'),
        t('v2.risiko.cmp.backChains'),
      ),
      h(
        'button',
        {
          // The comparison closes this module; the way on is named as the next module and is not
          // the primary action of this page.
          class: 'btn',
          type: 'button',
          onclick: () => ctx.go('kivo/einstufung'),
        },
        t('v2.risiko.cmp.toKivo'),
        icon('chevron', 12),
      ),
      baseline
        ? h(
            'button',
            { class: 'btn', type: 'button', onclick: pick },
            icon('upload', 14),
            t('v2.risiko.cmp.replaceMenu'),
          )
        : null,
      baseline
        ? h(
            'button',
            {
              class: 'btn danger',
              type: 'button',
              onclick: () =>
                confirmDialog({
                  title: t('v2.risiko.cmp.removeTitle'),
                  text: t('v2.risiko.cmp.removeText'),
                  confirmLabel: t('v2.risiko.cmp.remove'),
                  danger: true,
                  onConfirm: () => {
                    const before = M.snapshot('compare');
                    store.set('compare', { ...(store.get('compare') || {}), baselineData: null });
                    toast(t('v2.risiko.cmp.removedToast'), {
                      saved: true,
                      undo: () => store.set('compare', before),
                    });
                  },
                }),
            },
            t('v2.risiko.cmp.remove'),
          )
        : null,
      fileInput,
    ),
  );

  if (!baseline) {
    const hist = [...(d.versioning?.history || [])].reverse();
    const drop = h(
      'div',
      {
        class: 'rk-drop',
        role: 'button',
        tabindex: '0',
        onclick: pick,
        onkeydown: (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            pick();
          }
        },
        ondragover: (e) => {
          e.preventDefault();
          e.currentTarget.classList.add('over');
        },
        ondragleave: (e) => e.currentTarget.classList.remove('over'),
        ondrop: (e) => {
          e.preventDefault();
          e.currentTarget.classList.remove('over');
          loadFile(e.dataTransfer.files?.[0]);
        },
      },
      icon('folder', 26),
      h('b', {}, M.tt('comparison.importBtn', {}, 'Vergleichsdatei importieren')),
      h(
        'span',
        { class: 'muted' },
        // Accepted sources: a project file or a JSON export.
        t('v2.risiko.cmp.selectFile'),
      ),
      h(
        'span',
        { class: 'faint' },
        t('v2.risiko.cmp.dropHint', {
          lead: M.tt('comparison.earlierForComparison', {}, ''),
          model: M.RISK_MODEL_LABELS[M.model().id] || M.model().id,
        }),
      ),
    );
    return [
      header,
      h(
        'div',
        { class: 'rk-src' },
        h(
          'div',
          { class: 'panel pad stack' },
          h('h2', { class: 'rk-h3' }, t('v2.risiko.cmp.fromFile')),
          drop,
        ),
        h(
          'div',
          { class: 'panel pad stack' },
          h('h2', { class: 'rk-h3' }, t('v2.risiko.cmp.fromHistory')),
          h('p', { class: 'muted' }, t('v2.risiko.cmp.fromHistoryText')),
          h(
            'button',
            {
              class: 'btn pri',
              type: 'button',
              onclick: () => snapshotCurrent(d.versioning?.current),
            },
            icon('save', 14),
            t('v2.risiko.cmp.captureCurrent', { version: d.versioning?.current || 'v1.0' }),
          ),
          hist.length
            ? h(
                'div',
                { class: 'stack-s' },
                h('div', { class: 'eyebrow' }, t('v2.risiko.cmp.savedVersions')),
                // A version entry holds number, date and note, no assessment state. The reason
                // and the way to a baseline stand here as visible text.
                h(
                  'p',
                  { class: 'muted', 'data-version-baseline-note': '' },
                  t('v2.risiko.cmp.noSnapshotInVersion'),
                ),
                hist.map((v) =>
                  h(
                    'div',
                    { class: 'subtle row' },
                    h('span', { class: 'chip mono' }, v.num),
                    h('span', { class: 'grow' }, v.note),
                    h('span', { class: 'faint' }, fmtDate(v.date)),
                  ),
                ),
              )
            : h('p', { class: 'faint' }, t('v2.risiko.cmp.noVersions')),
        ),
      ),
      h(
        'div',
        { class: 'panel' },
        emptyState(t('v2.risiko.cmp.emptyTitle'), t('v2.risiko.cmp.emptyText')),
      ),
    ];
  }

  // version cards
  const meta = (label, v) => (v ? [h('dt', {}, label), h('dd', {}, v)] : null);
  const cur = h(
    'div',
    { class: 'panel rk-vcard' },
    h('div', { class: 'eyebrow' }, M.tt('comparison.currentAnalysis', {}, 'Aktuelle Analyse')),
    h('b', {}, sys.name || pr.name || M.tt('comparison.currentAnalysis', {}, 'Aktuelle Analyse')),
    pill(
      'accent',
      `${d.versioning?.current || 'v1.0'}, ${M.tt('comparison.currentState', {}, 'aktueller Stand')}`,
    ),
    h(
      'dl',
      { class: 'kv' },
      meta(
        M.tt('comparison.sysTypeLabel', {}, 'Systemtyp'),
        (pr.systemTypes?.length ? pr.systemTypes : [sys.type].filter(Boolean))
          .map(sysTypeLabel)
          .join(', '),
      ),
      meta(t('step1.deploymentPhase'), valueLabel('phase.', pr.deploymentPhase || sys.phase)),
      meta(t('step1.userGroup'), valueLabel('userGroup.', pr.userGroup || sys.users)),
      meta(t('v2.risiko.cmp.owner'), sys.owner || pr.owner),
      meta(t('v2.risiko.cmp.appId'), sys.appId || pr.appId),
      meta(t('v2.risiko.cmp.grcRef'), sys.grcId || pr.grcRefId),
      meta(
        t('v2.risiko.catalog.menu'),
        catalogText(M.TH.getCatalog()?.name, M.TH.getCatalog()?.version),
      ),
      meta(t('v2.risiko.rmp.title'), M.RISK_MODEL_LABELS[M.model().id] || M.model().id),
    ),
    sys.description || pr.description
      ? h(
          'details',
          { class: 'disc' },
          h('summary', {}, M.tt('comparison.descriptionLabel', {}, 'Beschreibung')),
          h('div', { class: 'disc-b muted' }, sys.description || pr.description),
        )
      : null,
  );
  const base = h(
    'div',
    { class: 'panel rk-vcard' },
    h('div', { class: 'eyebrow' }, t('v2.risiko.cmp.baseline')),
    h('b', {}, baseline.projectName || emptyText('name')),
    pill(
      'neutral',
      baselineTitle(baseline),
    ),
    h(
      'dl',
      { class: 'kv' },
      meta(
        M.tt('comparison.sysTypeLabel', {}, 'Systemtyp'),
        listEntries(baseline.systemType, ',').map(sysTypeLabel).join(', '),
      ),
      meta(t('step1.deploymentPhase'), valueLabel('phase.', baseline.deploymentPhase)),
      meta(t('step1.userGroup'), valueLabel('userGroup.', baseline.userGroup)),
      meta(t('v2.risiko.cmp.owner'), baseline.owner),
      meta(t('v2.risiko.cmp.appId'), baseline.appId),
      meta(t('v2.risiko.cmp.grcRef'), baseline.grcId),
      meta(t('v2.risiko.catalog.menu'), catalogText(baseline.catalogName, baseline.catalogVersion)),
      meta(
        t('v2.risiko.rmp.title'),
        M.RISK_MODEL_LABELS[baseline.riskModel?.id] || baseline.riskModel?.id,
      ),
      meta(t('v2.risiko.cmp.source'), baseline.__fileName),
    ),
    baseline.description
      ? h(
          'details',
          { class: 'disc' },
          h('summary', {}, M.tt('comparison.descriptionLabel', {}, 'Beschreibung')),
          h('div', { class: 'disc-b muted' }, baseline.description),
        )
      : null,
  );

  if (error) {
    return [
      header,
      h(
        'div',
        { class: 'rk-vc' },
        cur,
        h('span', { class: 'rk-vs' }, t('v2.risiko.cmp.versus')),
        base,
      ),
      h(
        'div',
        { class: 'callout warn' },
        icon('warn', 14),
        h(
          'div',
          {},
          h('b', {}, t('v2.risiko.cmp.locked') + ' '),
          /model|Risiko/i.test(error)
            ? M.tt('comparison.riskModelMismatch', {}, '')
                .replace(
                  '{baseline}',
                  M.RISK_MODEL_LABELS[baseline.riskModel?.id] ||
                    baseline.riskModel?.id ||
                    t('v2.risiko.cmp.unknown'),
                )
                .replace('{active}', M.RISK_MODEL_LABELS[M.model().id] || M.model().id)
            : t('v2.risiko.cmp.calcFailed'),
        ),
      ),
    ];
  }

  // Entry view: the changed rows whenever there are any, so that they are not lost between the
  // unchanged ones. A filter chosen here (or one stored with the assessment) wins. "Geändert"
  // is a view of this page only; the stored filter keeps its known values.
  const chosen = u.filter || (c.activeFilter && c.activeFilter !== 'all' ? c.activeFilter : 'auto');
  const filtered = comparisonFilter(rows, chosen);
  const af = filtered.active;
  const setFilter = (v) => {
    u.filter = v;
    const stored = v === 'changed' || v === 'auto' ? 'all' : v;
    if ((c.activeFilter || 'all') !== stored) store.set('compare.activeFilter', stored);
    else draw();
  };
  const count = (dt) => rows.filter((r) => r.deltaType === dt).length;
  const both = rows.filter((r) => r.current.score != null && r.baseline.score != null);
  const excluded = rows.filter(
    (r) =>
      r.current.relevant === true &&
      r.baseline.relevant === true &&
      (r.current.score == null || r.baseline.score == null),
  ).length;
  const avg = (side) =>
    both.length ? fmtNum(both.reduce((s, r) => s + r[side].score, 0) / both.length, 1) : '';
  const kpi = (l, n, cls, f) =>
    kpiTile({
      value: n,
      label: l,
      cls,
      pressed: af === f,
      onclick: () => setFilter(af === f ? 'auto' : f),
    });
  const kpis = kpiGrid(
    kpi(t('v2.risiko.cmp.kpiWorse'), count('worse'), count('worse') ? 'band-high' : '', 'worse'),
    kpi(t('v2.risiko.cmp.kpiBetter'), count('better'), count('better') ? 'tone-ok' : '', 'better'),
    kpi(M.tt('comparison.statusChanges', {}, 'Statusänderungen'), count('status'), '', 'status'),
    kpi(M.tt('comparison.filter.values'), count('values'), '', 'values'),
    kpi(M.tt('comparison.newThreats', {}, 'Neue Bedrohungen'), count('added'), '', 'added'),
    kpi(
      M.tt('comparison.removedThreats', {}, 'Entfernte Bedrohungen'),
      count('removed'),
      count('removed') ? 'band-medium' : '',
      'removed',
    ),
    kpi(M.tt('comparison.unchanged', {}, 'Unverändert'), count('same'), '', 'same'),
    // Population in the label: only threats with an assessed residual risk on both sides, which
    // is why the figure can differ from the average of the Auswertung; the rule is the hover text.
    kpiTile({
      value: both.length ? `${avg('baseline')} → ${avg('current')}` : null,
      label: both.length
        ? t(both.length === 1 ? 'v2.risiko.cmp.averageOfOne' : 'v2.risiko.cmp.averageOf', {
            n: both.length,
          })
        : t('v2.risiko.cmp.averageNone'),
      sub: t('v2.risiko.cmp.averageSub'),
      hint:
        t('v2.risiko.cmp.averageHint') +
        (excluded
          ? ' ' + M.tt('comparison.avgExcluded', {}, '').replace('{n}', excluded) + '.'
          : ''),
    }),
  );

  const FILTERS = [
    ['changed', t('v2.risiko.cmp.filterChanged')],
    ['all', M.tt('comparison.filter.all', {}, 'Alle')],
    ['worse', M.tt('comparison.filter.deteriorated', {}, '')],
    ['better', M.tt('comparison.filter.improved', {}, '')],
    ['same', M.tt('comparison.filter.unchanged', {}, '')],
    ['status', M.tt('comparison.filter.statusChange', {}, '')],
    ['values', M.tt('comparison.filter.values')],
    ['added', M.tt('comparison.filter.newThreat', {}, '')],
    ['removed', M.tt('comparison.filter.removed', {}, '')],
  ];
  const visible = filtered.visible.filter((r) => search(r, u.q));
  const qInput = h('input', {
    class: 'input',
    type: 'search',
    value: u.q,
    placeholder: t('v2.risiko.cmp.searchPlh'),
    'aria-label': M.tt('comparison.searchAria', {}, ''),
    'data-fk': 'cmp-q',
    oninput: (e) => {
      u.q = e.target.value;
      clearTimeout(qInput._t);
      qInput._t = setTimeout(draw, 180);
    },
  });
  const tools = h(
    'div',
    { class: 'rk-toolbar' },
    h(
      'div',
      { class: 'rk-search' },
      icon('search', 14),
      qInput,
      u.q
        ? h(
            'button',
            {
              class: 'btn ghost icon s',
              type: 'button',
              'aria-label': M.tt('comparison.searchClear', {}, ''),
              onclick: () => {
                u.q = '';
                draw();
              },
            },
            icon('x', 12),
          )
        : null,
    ),
    h(
      'div',
      {
        class: 'seg',
        role: 'group',
        'aria-label': M.tt('comparison.filter.aria', {}, ''),
      },
      FILTERS.map(([v, l]) =>
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': String(af === v),
            onclick: () => setFilter(v),
          },
          l,
        ),
      ),
    ),
    h(
      'span',
      { class: 'muted num' },
      t('v2.risiko.cmp.visibleOf', { n: visible.length, total: rows.length }),
    ),
  );
  const name = (r) =>
    CMP.textFromKey(
      compareCtx(),
      r.nameKey,
      r.name,
      r.title,
      `${M.tt('threat.label', {}, 'Bedrohung')} ${r.displayId}`,
    );
  const table = h(
    'div',
    { class: 'tbl-wrap' },
    h(
      'table',
      { class: 'tbl rk-tbl' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          [
            ['id', t('v2.risiko.col.number')],
            ['threat', t('v2.risiko.col.threat')],
            ['phase', t('v2.risiko.col.phase')],
            ['change', t('v2.risiko.cmp.colChange')],
            ['residual', t('v2.risiko.cmp.colResidual')],
            ['delta', t('v2.risiko.cmp.colDelta')],
          ].map(([_k, l]) => h('th', {}, l)),
        ),
      ),
      h(
        'tbody',
        {},
        visible.length
          ? visible.map((r) =>
              h(
                'tr',
                {},
                h('td', { class: 'mono' }, '#' + r.displayId),
                h(
                  'td',
                  {},
                  h(
                    'button',
                    {
                      class: 'linkbtn',
                      type: 'button',
                      // A threat merged into a successor opens the successor (with the notice).
                      disabled: r.deltaType === 'removed' && !mergedOf(r) ? true : null,
                      onclick: () => {
                        const mg = mergedOf(r);
                        store.ui('risiko.wb', {}).sel = String(mg ? M.openNo(mg) : r.id);
                        ctx.go('risiko/bedrohungen');
                      },
                    },
                    name(r),
                  ),
                  r.custom
                    ? [' ', h('span', { class: 'badge custom' }, t('v2.risiko.cmp.own'))]
                    : null,
                  mergedOf(r) && M.successorOf(mergedOf(r))
                    ? h(
                        'div',
                        { class: 'faint' },
                        t('v2.risiko.merged.mergedInto', {
                          no: M.threatNo(M.successorOf(mergedOf(r))),
                          name: M.successorOf(mergedOf(r)).name,
                        }),
                      )
                    : null,
                ),
                h('td', {}, phaseChip(r.phaseId || 'production')),
                h('td', {}, changePill(r)),
                // The cell stays a table cell (height, line, vertical centre); the flex row sits inside.
                h(
                  'td',
                  {},
                  bothUnrated(r)
                    ? // Not rated on both sides: one pill instead of "nicht bewertet → nicht bewertet".
                      pill('none', emptyText('rating'), {
                        title: `${sideFull(r.baseline)}, ${sideFull(r.current)}`,
                        'aria-label': `${sideFull(r.baseline)}, ${sideFull(r.current)}`,
                      })
                    : h(
                        'div',
                        { class: 'row-nw' },
                        scorePill(r.baseline.score, r.baseline),
                        h('span', { class: 'faint' }, '→'),
                        scorePill(r.current.score, r.current),
                      ),
                ),
                h('td', { class: 'num' }, deltaValue(r) ?? emptyText('change')),
              ),
            )
          : h(
              'tr',
              {},
              h(
                'td',
                { colspan: '6', class: 'muted' },
                M.tt('comparison.noEntries', {}, 'Keine Einträge für diesen Filter.'),
              ),
            ),
      ),
    ),
  );

  // Same card as the Export-Center (views/export-center.js); it offers exactly the formats of the build.
  const compareCard = registry.exports.find((c) => c.id === 'tr-compare');
  const exports = h(
    'div',
    {
      class: 'panel pad stack',
    },
    h('h2', { class: 'rk-h3' }, t('v2.risiko.cmp.export')),
    compareCard
      ? h(
          'div',
          { class: 'xc-cards' },
          exportCard(compareCard, { ...ctx, toast }, { showModule: false }),
        )
      : null,
  );

  const cards = h(
    'details',
    {
      class: 'disc',
      open: u.cards ? true : null,
      ontoggle: (e) => {
        u.cards = e.currentTarget.open;
      },
    },
    h(
      'summary',
      {},
      t('v2.risiko.cmp.cardsSummary', {
        current: d.versioning?.current || 'v1.0',
        baseline: baselineTitle(baseline),
        project: baseline.projectName || '',
      }),
      h('span', { class: 'faint' }, ' ' + t('v2.risiko.cmp.versionDetails')),
    ),
    h(
      'div',
      { class: 'disc-b' },
      h(
        'div',
        { class: 'rk-vc' },
        cur,
        h('span', { class: 'rk-vs', 'aria-hidden': 'true' }, icon('compare', 20)),
        base,
      ),
    ),
  );
  const replaced = replacedText(rows);
  return [
    header,
    replaced
      ? h(
          'div',
          { class: 'callout warn', role: 'note', 'data-note': 'other-catalog' },
          icon('warn', 14),
          h('span', {}, replaced),
        )
      : null,
    kpis,
    cards,
    h(
      'div',
      { class: 'stack-s' },
      h('h2', { class: 'rk-h3' }, t('v2.risiko.cmp.perThreat')),
      tools,
      table,
    ),
    exports,
  ];
}
