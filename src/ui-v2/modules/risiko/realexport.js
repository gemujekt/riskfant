// Real files from the shared export generators (no DOM needed): CSV (threat-risk-matrix + measure report
// block), XLSX (excel-export.buildThreatWorkbook with xlsx-lite), risk matrix SVG/PNG (matrix-svg.js, in
// the design of the interface).
// The generators read the shared application state; lib/app-state-bridge.js installs store.doc there right
// before each run (no business logic is touched).
import { store } from '../../lib/store.js';
import {
  exclusiveExport,
  installAppState,
  releaseFileName,
} from '../../lib/app-state-bridge.js';
import { isContextModulesLabEnabled } from '../../../core/context-modules-flag.js';
import {
  buildThreatExportMatrix,
  threatMatrixToDelimitedText,
} from '../../../export/threat-risk-matrix.js';
import { buildThreatWorkbook } from '../../../export/excel-export.js';
import { createXlsxApi, writeWorkbookBytes } from '../../../export/xlsx-lite.js';
import { matrixExportSvg } from './matrix-svg.js';
import {
  buildModuleMeasureReport,
  buildMeasureCsvRows,
  buildUnlinkedMeasureCsvRows,
  buildUnlinkedMeasureReport,
} from '../../../export/measure-report-tabular.js';
import {
  collectMeasureExportSnapshot,
  requireCompleteMeasureSnapshot,
} from '../../../export/measure-export-snapshot.js';
import { chapterRows } from '../../../export/report-chapters.js';
import { normalizeTableRows } from '../../../export/tabular-text.js';
import * as M from './model.js';
import { lang } from '../../lib/lang.js';
import '../../lib/report-chapters.js';
import { exportFileLabel } from '../../../export/export-file-names.js';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** Export filename from the shared buildFilename: brand, system, module, timestamp, Assessment-ID. */
export function fileName(kind, ext) {
  return releaseFileName(kind, ext);
}
export function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
/** One export at a time, with the open document in the shared application state (validated restore). */
const installed = (job) =>
  exclusiveExport(async () => {
    // Awaited: the restore is asynchronous in the IndexedDB working window.
    await installAppState();
    return job();
  });
/** Mirrors core/system-data.js readSystemData(): modern project fields first, the system fields as fallback.
 *  Context modules only where the context-module gate is on. */
const systemData = () => {
  const s = store.doc.system || {};
  const p = store.doc.project || {};
  const types =
    Array.isArray(p.systemTypes) && p.systemTypes.length
      ? p.systemTypes
      : Array.isArray(s.systemTypes)
        ? s.systemTypes
        : String(s.type || '')
            .split(', ')
            .filter(Boolean);
  return {
    name: p.name || s.name || '',
    owner: p.owner || s.owner || '',
    deploymentPhase: p.deploymentPhase || s.phase || '',
    userGroup: p.userGroup || s.users || '',
    systemTypes: types,
    description: p.description || s.description || s.desc || '',
    appId: p.appId || s.appId || '',
    grcRefId: p.grcRefId || s.grcId || '',
    industry: p.industry || '',
    ...(isContextModulesLabEnabled() && p.contextModules
      ? { contextModules: p.contextModules }
      : {}),
  };
};

async function measureSnapshot() {
  return requireCompleteMeasureSnapshot(
    await collectMeasureExportSnapshot({
      items: M.measures(),
      asOf: new Date(),
      strict: true,
      sourceMode: 'offline',
    }),
  );
}

/** Threat CSV: the risk matrix, then the measures and the decisions on residual risks, if there are any. */
export const exportCsv = () => installed(threatCsv);
async function threatCsv() {
  const snap = await measureSnapshot();
  const matrix = buildThreatExportMatrix({
    project: {
      ...(store.doc.project || {}),
      versioning: store.doc.versioning,
      docVersion: store.doc.docVersion,
    },
    system: systemData(),
    // The evaluations as this session shows them (session catalog).
    state: store.get('assessments', {}) || {},
    runtimeState: {},
    // The guided system profile only recommends: no threat is ever left out of the export.
    profileSelection: null,
    language: lang(),
    measureSnapshot: snap,
  });
  let csv = threatMatrixToDelimitedText(matrix);
  const report = buildModuleMeasureReport('threat', { measureSnapshot: snap });
  const rows = buildMeasureCsvRows(report, {
    module: 'threat',
    lang: lang(),
    measureSnapshot: snap,
    public: false,
  });
  const further = buildUnlinkedMeasureCsvRows(
    buildUnlinkedMeasureReport({ measureSnapshot: snap }),
    { lang: lang() },
  );
  const decisions = normalizeTableRows(chapterRows('decisions', lang()), lang());
  for (const [headers, ...rest] of [rows, further, decisions].filter((table) => table.length))
    csv += `\r\n\r\n${threatMatrixToDelimitedText({ headers, rows: rest })}`;
  const name = fileName(exportFileLabel('threat', 'table', lang()), 'csv');
  download(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), name);
  return { name, rows: matrix.rows.length, cols: matrix.headers.length };
}

export const exportXlsx = (sections = null) => installed(() => threatXlsx(sections));
async function threatXlsx(sections) {
  const opts = { now: new Date(), sections };
  const snap = await measureSnapshot();
  opts.measureItems = snap.items;
  opts.measureSnapshot = snap;
  const { workbook } = buildThreatWorkbook(
    createXlsxApi(() => {}),
    opts,
  );
  const bytes = writeWorkbookBytes(workbook);
  const name = fileName(exportFileLabel('threat', 'workbook', lang()), 'xlsx');
  download(new Blob([bytes], { type: XLSX_MIME }), name);
  return { name, sheets: workbook.SheetNames };
}

/** Risk matrix in the design of the interface (matrix-svg.js, same model functions as the view). */
export function matrixSvg() {
  return matrixExportSvg();
}
export const exportSvg = () => installed(matrixSvgFile);
async function matrixSvgFile() {
  const name = fileName(exportFileLabel('threat', 'riskMatrix', lang()), 'svg');
  download(new Blob([matrixSvg()], { type: 'image/svg+xml' }), name);
  return { name };
}
export const exportPng = () => installed(matrixPngFile);
async function matrixPngFile() {
  const svg = matrixSvg();
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      const s = 2;
      c.width = img.width * s;
      c.height = img.height * s;
      const g = c.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, c.width, c.height);
      g.scale(s, s);
      g.drawImage(img, 0, 0);
      c.toBlob((b) => {
        const name = fileName(exportFileLabel('threat', 'riskMatrix', lang()), 'png');
        download(b, name);
        resolve({ name });
      }, 'image/png');
    };
    img.onerror = reject;
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  });
}
