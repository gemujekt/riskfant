import * as __rkfAi from '../modules/vorschlaege/index.js';
// Flows of the project menu and the status centre: backup and restore, project file import,
// combined import, assessment package, working file, error log and backup reminder. All visible
// domain texts come from the shared text modules: recovery-copy.js, storage-safeguard.js,
// storage-portfolio.js, de.js (projectFile.*, importError.*, importReplace.*, errLog.*). Where a
// shared module is DOM-bound (assessment-package.js, file-workspace.js), its texts are copied
// verbatim and marked APP_TEXT.
// The flows work on the persistent workspace (lib/store.js): project file check, creation and import
// run on the shared modules (project-file.js, Combined contract); full backup, raw backup, restore,
// assessment package, vault and working file write and read their files through the adapter
// lib/release-files.js.
import { errLog, clearErrorLog } from './error-log.js';
import { h, icon, fill, fmtDate } from '../lib/dom.js';
import { store } from '../lib/store.js';
import { toast, dialog, go, goWhenOpen } from './services.js';
import { recoveryText, recoveryFailureText } from '../../core/recovery/recovery-copy.js';
import { STORAGE_SAFEGUARD_COPY } from '../lib/safeguard-copy.js';
import { lang, locale } from '../lib/lang.js';
import { t } from '../lib/rkf.js';
import { fileTooLargeText } from '../../i18n/storage-portfolio.js';
import {
  buildRkfProjectFile,
  prepareRkfProjectImport,
  commitPreparedRkfProjectImport,
  serializeRkfProjectFile,
  verifyRkfProjectFileIntegrity,
  RKF_PROJECT_FILE_MAX_BYTES,
  RKF_PROJECT_SCHEMA_VERSION,
} from '../../core/project-file.js';
import { currentContractContext } from '../../core/project-context.js';
import { futureCatalogVersion, readEmbeddedCatalog } from '../../core/catalog-upload.js';
import { verifyStoredCustomizationProfileSync } from '../../controls/customization-profile.js';
import { customizationValidationIdentityContextForAutosave } from '../../controls/customization-validation-identities.js';
import { withCurrentGdprRiskLevel } from '../../services/scoring.js';
import { projectFileImportSummary } from '../../core/project-preview.js';
import { getActiveRiskModel } from '../../data/risk-model/index.js';
import {
  fileLooksLikeRkfProject,
  PROJECT_FILE_ACCEPT,
  PROJECT_FILE_EXTENSION,
} from '../../core/project-filename.js';
import { omittedStateParts } from '../../export/customer-json-projection.js';
import { exportFileLabel } from '../../export/export-file-names.js';
import { workingFileName } from '../../core/project-filename.js';
import { docExportIdentity, ensureDocExportIdentity } from '../lib/export-identity.js';
import {
  APP_FILE_KINDS,
  IMPORT_ERROR_CODES,
  detectAppFileKind,
  importErrorMessage,
  parseImportText,
  preflightImportFile,
} from '../../core/import/import-error-taxonomy.js';
import {
  validateCombinedAssessmentPayload,
  COMBINED_ASSESSMENT_IMPORT_MAX_BYTES,
  COMBINED_ASSESSMENT_IMPORT_MAX_MB,
} from '../../core/combined-assessment-contract.js';
import {
  COMBINED_ASSESSMENT_EXPORT_TYPE,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_CAPABILITIES,
} from '../../contracts.js';
import { normalizeMeasure, migrateMassnTrackItem } from '../../measures/measure-model.js';
import { stableUuid } from '../../utils/stable-uuid.js';
import { getBuildInfo } from '../../core/build-info.js';
import { buildFilename } from '../../export/utils.js';
import { displayAssessmentName } from '../lib/assessment-name.js';
import { foldAiActCopies } from '../lib/ai-act-slice.js';
import { alignSystemDetails } from '../lib/system-details.js';
import { repairImportedValues } from '../../core/import/import-value-check.js';
import { prepareCombinedAssessmentCustomization } from '../../core/analysis-state-adapter.js';
import { AUTOSAVE_KEY } from '../../contracts.js';
import { readBackupReminderState } from '../../core/backup-reminder.js';
import { nothingEntered } from '../views/portfolio-status.js';
import { emptyText } from '../lib/empty.js';
import { cutEnd } from '../../utils/text-patterns.js';
import { sourceKindName } from '../lib/source-kinds.js';
import { isEmptyAssessment } from '../modules/start/rules.js';
import { normalizeOversight } from '../../oversight/state.js';
import { quotedNames } from '../../utils/quoted-names.js';
import { cellsOf } from '../lib/release-backend.js';
import { checkpointWorkingDocument } from '../../core/persistence/assessment-store.js';

// File formats of the shared modules (adapter lib/release-files.js, loaded on demand).
const releaseFiles = () => import('../lib/release-files.js');
// Application version a file states, from the build-info single source (build version, else brand
// version), as the label the interface shows (e.g. "v1.2.3").
const appVersion = () => getBuildInfo().versionLabel;

export { RKF_PROJECT_SCHEMA_VERSION };

const SG = STORAGE_SAFEGUARD_COPY[lang()];
// Step titles of the shared recovery texts start with "1 · "; the flow marks its steps itself, so the number is dropped
// (it would otherwise reappear in buttons and lock texts as "1, …").
// Texts of the recovery vocabulary that use internal terms (raw states, recovery archives, snapshots,
// vault) read in plain words in the interface: v2.flows.rec.<key> wins when it exists.
const recText = (key, params) => {
  const own = `v2.flows.rec.${key}`;
  const v = t(own, params || {});
  return v && v !== own ? v : recoveryText(key, params, lang());
};
const R = (key, params) => String(recText(key, params) ?? '').replace(/^\s*\d+\s*\u00b7\s*/, '');
const supportCode = (code) => R('supportCode', { code });
const fmt = (text, values = {}) =>
  String(text ?? '').replace(/\{(\w+)\}/g, (m, k) =>
    values[k] !== undefined ? String(values[k]) : m,
  );
// Dictionary text in the active language (de.js / en.js via t()).
const D = (key, values) => t(key, values || {});
// Translator in the shape importErrorMessage() expects: (key, fallback, values).
const tr = (key, fallback, values) => {
  const v = t(key, values || {});
  return v === key ? fmt(fallback, values) : v;
};
export const docName = (d) =>
  d?.project?.name ||
  d?.system?.name ||
  d?.__projectMeta?.name ||
  // Same fallback as the header bar, also in dialogs and file names.
  t('v2.shell.common.newAssessment');
const sysName = (d = store.doc) => docName(d);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
const closeDialogs = () =>
  document.querySelectorAll('dialog[open]').forEach((d) => {
    d.close();
    d.remove();
  });

/** Downloads a file the interface produced (Blob URL, revoked after the click). */
export function downloadText(text, filename, type = 'application/json') {
  const a = h('a', { href: URL.createObjectURL(new Blob([text], { type })), download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
const localStamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};
const safeSeg = (s) =>
  String(s || 'Unnamed')
    .normalize('NFKD')
    .replace(/[^\x20-\x7E]/g, '')
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 72) || 'Unnamed';
const slug = (s) => safeSeg(displayAssessmentName(s)).toLowerCase().slice(0, 48);

// ── Workspace metadata and limits ───────────────────────────────────────────
// Last project file export per assessment, import markers, last full backup. Kept next to the
// workspace under its own key; the data deletion removes it as well.
const LS = store.kv;
const metaKey = () => 'assessment-meta';
function readMeta() {
  try {
    const m = JSON.parse(LS.get(metaKey()) || '{}');
    return isObj(m) ? m : {};
  } catch {
    return {};
  }
}
export function assessmentMeta(id = store.activeId) {
  return readMeta()[id] || {};
}
export function setAssessmentMeta(id, patch) {
  const m = readMeta();
  m[id] = { ...(m[id] || {}), ...patch };
  LS.set(metaKey(), JSON.stringify(m));
}
export function dropAssessmentMeta(id) {
  const m = readMeta();
  delete m[id];
  LS.set(metaKey(), JSON.stringify(m));
}
export const workspaceMeta = () => assessmentMeta('__ws');
const setWorkspaceMeta = (patch) => setAssessmentMeta('__ws', patch);

export function limitText() {
  const n = null;
  return n == null
    ? t('v2.flows.limit.unlimited')
    : t(n === 1 ? 'v2.flows.limit.one' : 'v2.flows.limit.many', { n });
}
export function limitToast() {
  toast(t('v2.flows.limit.toast', { limit: limitText() }), {
    kind: 'warning',
    ms: 6000,
  });
}
/** Name of a restored copy: the original name while it is free, otherwise with a suffix. A partial copy always says so. */
function restoredCopyName({ name, partial }) {
  if (partial) return R('partialSuffix', { name });
  const taken = store.allAssessments().some((a) => a.name === name);
  return taken ? R('copySuffix', { name }) : name;
}

export function uniqueAssessmentName(base, exceptId) {
  // All assessments, also the learning-example copies the portfolio list leaves out.
  const names = new Set(
    store
      .allAssessments()
      .filter((a) => a.id !== exceptId)
      .map((a) => a.name),
  );
  let n = base;
  let i = 2;
  while (names.has(n)) n = `${base} (${i++})`;
  return n;
}

/**
 * Combined assessment payload (the full export (JSON) or the restore payload of a
 * project file) → autosave document of the interface. Same mapping as the shared restore: combined
 * payload and autosave blob share their slices (analysis-state-adapter.js buildAutosaveBlob); measures
 * migrate once from massnTrack (restoreMeasuresFromBlob); copies of the EU AI Act slice are folded into it.
 */
export function docFromCombined(src) {
  const p = clone(isObj(src) ? src : {});
  for (const k of [
    'exportType',
    'minReaderVersion',
    'capabilities',
    'restartLockExport',
    'generator',
    '__projectMeta',
  ])
    delete p[k];
  for (const k of ['system', 'project', 'iso', 'assessments', 'summary', 'compare'])
    if (!isObj(p[k])) p[k] = {};
  if (!Array.isArray(p.customThreats)) p.customThreats = [];
  const mItems = Array.isArray(p.measures?.items) ? p.measures.items : [];
  if (mItems.length)
    p.measures = {
      schemaVersion: p.measures.schemaVersion || 1,
      items: mItems.map((m) => {
        try {
          return normalizeMeasure(m);
        } catch {
          return m;
        }
      }),
      idCounter: p.measures.idCounter || 1,
    };
  else if (Array.isArray(p.massnTrack) && p.massnTrack.length) {
    const now = new Date().toISOString();
    p.measures = {
      schemaVersion: 1,
      items: p.massnTrack.map((item, i) =>
        migrateMassnTrackItem(item, {
          id: `msr-${stableUuid(`massnTrack:${item?.id ?? i}:${i}`)}`,
          nowIso: now,
        }),
      ),
      idCounter: 1,
    };
  } else p.measures = { schemaVersion: 1, items: [], idCounter: 0 };
  if (!isObj(p.threatProfile)) {
    const sel = isObj(p.threatProfileSelection)
      ? p.threatProfileSelection
      : isObj(p.threatProfileState)
        ? p.threatProfileState
        : null;
    const res = sel?.result || (Array.isArray(sel?.includedThreatIds) ? sel : null);
    p.threatProfile = res
      ? {
          ...clone(res),
          status: sel.applied === false ? 'draft' : 'applied',
          applied: sel.applied !== false,
        }
      : null;
  }
  if (p.threatProfileState === undefined)
    p.threatProfileState = isObj(p.threatProfileSelection) ? clone(p.threatProfileSelection) : null;
  foldAiActCopies(p);
  if (!isObj(p.euAiAct)) p.euAiAct = {};
  if (!isObj(p.gdpr)) p.gdpr = { sectionAnswers: {}, answers: {}, comments: {} };
  if (!isObj(p.versioning))
    p.versioning = { major: 1, minor: 0, current: p.docVersion || 'v1.0', history: [] };
  if (!Array.isArray(p.versioning.history)) p.versioning.history = [];
  p.docVersion = p.versioning.current || p.docVersion || 'v1.0';
  return p;
}

const cryptoReady = () => Boolean(globalThis.crypto?.subtle);

// Module scope of a package (labels: assessment-package.js MODULE_DEFS); keys of the autosave document.
const MODULE_KEYS = {
  basis: (k) => ['system', 'project', 'iso'].includes(k),
  versioning: (k) => ['versioning', 'docVersion'].includes(k),
  threats: (k) =>
    [
      'assessments',
      'customThreats',
      'threatProfile',
      'threatProfileState',
      'threatProfileSelection',
      'massnTrack',
      'customIdCounter',
      'massnIdCounter',
      'catalogVersions',
      'baseCatalog',
      'threatCatalog',
      'activeCatalogCounts',
    ].includes(k),
  summary: (k) => k === 'summary',
  compare: (k) => k === 'compare',
  euAiAct: (k) => /^eu|^compliance/.test(k),
  gdpr: (k) => k === 'gdpr',
  measures: (k) => k === 'measures',
};
/** Combined payload in the shape the shared builders read (autosave blob + combined envelope). */
export function combinedState(doc = store.doc) {
  const d = alignSystemDetails(clone(doc));
  delete d.__projectMeta;
  if (d.gdpr) d.gdpr = withCurrentGdprRiskLevel(d.gdpr);
  return {
    ...d,
    exportType: COMBINED_ASSESSMENT_EXPORT_TYPE,
    schemaVersion: COMBINED_ASSESSMENT_SCHEMA_VERSION,
    minReaderVersion: COMBINED_ASSESSMENT_MIN_READER_VERSION,
    capabilities: [...COMBINED_ASSESSMENT_CAPABILITIES],
    exportDate: new Date().toISOString(),
  };
}

/**
 * Builds a project file from a document (default: the open one) with the shared builder. The catalog
 * comes from the document; `riskModel` is needed for an assessment that is not open.
 */
export async function buildProjectFileText(doc = store.doc, riskModel = undefined) {
  const file = await buildRkfProjectFile(combinedState(doc), {
    appVersion: appVersion(),
    exportedAt: new Date().toISOString(),
    locale: lang(),
    ...currentContractContext(riskModel),
  });
  return serializeRkfProjectFile(file);
}

/** Projekt → „Projektdatei exportieren“: file from the shared builder, status recorded per assessment. */
export async function exportProjectFile({ silent = false, id = store.activeId } = {}) {
  try {
    const item = store.assessments().find((a) => a.id === id) || {
      doc: store.doc,
      id: store.activeId,
    };
    // No file for an assessment that cannot be read: it would hold an empty one.
    if (!item.doc) throw new Error('assessment-unreadable');
    // Identity first: the open document without a stable id gets it now, so the file name and
    // the file content carry the same Assessment-ID as every report of this assessment.
    const active = item.id === store.activeId;
    const identity = active
      ? ensureDocExportIdentity(store.doc, (uid) =>
          store.set('project.assessmentUid', uid, { silent: true }),
        )
      : docExportIdentity(item.doc);
    const text = active
      ? await buildProjectFileText()
      : await buildProjectFileText(item.doc, store.riskModelOf(item.id));
    // Traceable file name (brand prefix, system, module, timestamp, assessment id), one scheme for all
    // exports: "Projektdatei"/"Project-File", no internal abbreviation.
    const filename = buildFilename(exportFileLabel(null, 'projectFile'), PROJECT_FILE_EXTENSION, {
      system: identity.system,
      assessmentUid: identity.assessmentUid,
      fallbackAssessmentId: item.id,
    });
    downloadText(text, filename, 'application/vnd.riskfant.project+json;charset=utf-8');
    store.setLastExport(item.id, {
      at: new Date().toISOString(),
      version: item.doc?.versioning?.current || 'v1.0',
    });
    if (!silent) toast(D('projectFile.exportTriggered', { filename }), { kind: 'success' });
    return { ok: true, filename };
  } catch (err) {
    console.warn('[ui-v2] Projektdatei nicht erzeugt:', err);
    toast(D('projectFile.exportFailedUnexpected'), { kind: 'error' });
    return { ok: false };
  }
}

export async function downloadFullBackup() {
  // Full backup of every assessment through the adapter (lib/release-files.js fullBackup).
  let r;
  try {
    r = await (await releaseFiles()).fullBackup();
  } catch (err) {
    console.warn('[ui-v2] Vollsicherung nicht erzeugt:', err);
    r = { ok: false };
  }
  // A file that cannot bring back every assessment is no full backup of the workspace.
  if (r.complete) {
    backedUpRevision = store.revision;
    setWorkspaceMeta({
      lastFullBackupAt: new Date().toISOString(),
      lastFullBackupFile: r.filename,
    });
  }
  return r;
}
/** Full backup from a notice; its result is told at once. */
async function backUpNow() {
  const r = await downloadFullBackup();
  if (r.ok) toast(r.message, { kind: r.complete ? 'success' : 'warning', ms: 6000 });
  else toast(SG.fullBackupFailed, { kind: 'error' });
}
/** Raw backup: unchanged documents (open assessment, or all of them). */
export async function downloadRawBackup() {
  try {
    return await (await releaseFiles()).rawBackup();
  } catch (err) {
    console.warn('[ui-v2] Rohsicherung nicht erzeugt:', err);
    return { ok: false };
  }
}

/** What a raw backup lacks, in words; empty when it holds every record. */
function rawBackupGaps({ missing, omitted }) {
  const names = quotedNames(
    missing.map(({ name }) => name),
    lang(),
  );
  if (names) return R('rawBackupMissing', { names });
  return omitted ? R('rawBackupOmitted', { count: omitted }) : '';
}

// ── Reading sources (restore, imports) ──────────────────────────────────────
/** Candidates of a source, checked by the shared recovery reader (format-router.js). */
async function releaseSource(text, { privateKey = '' } = {}) {
  const rf = await releaseFiles();
  const out = await rf.inspectSource(text, { privateKey });
  if (out.needsKey)
    return { kind: 'vault', name: R('unknown'), candidates: [], vaultText: text, release: true };
  if (!out.ok) return { fail: [out.reason, out.details || {}] };
  const ins = out.inspection;
  const date = ins.exportedAt
    ? fmtDate(ins.exportedAt, { dateStyle: 'medium', timeStyle: 'short' })
    : R('unknown');
  const candidates = ins.entries.map((e) => {
    const ok = e.status === 'restorable';
    const warnings = [...new Set([...(ins.warnings || []), ...(e.warnings || [])])].map((w) =>
      R(w),
    );
    return {
      id: e.id,
      name: e.name,
      doc: ok && e.snapshot ? rf.docOfSnapshot(e.snapshot) : null,
      status: ok ? (e.partial ? 'partial' : 'restorable') : 'originalOnly',
      label: R(ok ? (e.partial ? 'partialLabel' : 'restorable') : 'originalOnly'),
      pill: ok && !e.partial ? 'ok' : 'warn',
      partial: e.partial === true,
      lines: ok
        ? [
            R(e.partial ? 'partialVerified' : 'verified', {
              name: e.name,
              version: ins.appVersion || R('unknown'),
              date,
            }),
            R('modules', {
              modules: e.modules.length ? e.modules.map((m) => R(m)).join(', ') : R('noModules'),
            }),
            ...(e.migrated ? [R('migrated')] : []),
            ...(e.partial ? [] : [R('integrity')]),
            ...warnings,
          ]
        : [recoveryFailureText(e.reason, lang(), e), ...warnings],
    };
  });
  return {
    kind: out.kind,
    name:
      candidates.length === 1
        ? candidates[0].name
        : t('v2.flows.count.assessmentMany', { n: candidates.length }),
    appVersion: ins.appVersion,
    createdAt: ins.exportedAt,
    candidates,
    release: { text, context: out.context },
  };
}

/** Reads a file text into restorable candidates. Changes no data. */
export const sourceFromText = (text) => releaseSource(text);
export async function readSourceFile(file) {
  if (file.size > 64 * 1024 * 1024)
    return { fail: ['recovery-file-size-limit', { maxBytes: 64 * 1024 * 1024 }] };
  let text;
  try {
    text = await file.text();
  } catch {
    return { fail: ['recovery-read-failed'] };
  }
  try {
    JSON.parse(text);
  } catch {
    return { fail: ['recovery-json-invalid'] };
  }
  return sourceFromText(text);
}

// ── 1. Backup and restore ───────────────────────────────────────────────────
/** `file`: a file chosen before the dialog opened (start view); it is checked as the source at once. */
export function restoreDialog({ file = null } = {}) {
  const s = {
    mode: 'copy',
    backup: 'none',
    backupText: '',
    backupMsg: '',
    backupTone: 'neutral',
    verified: null,
    verifyMsg: '',
    verifyFile: '',
    source: null,
    sourceFile: '',
    sourceMsg: '',
    sourceErr: '',
    checking: false,
    key: null,
    keyMsg: '',
    selected: null,
    confirm: false,
    copyName: '',
    running: false,
    result: null,
    newId: null,
  };
  const root = h('div', { class: 'stack flow' });
  const isVault = () => s.source?.kind === 'vault';
  const candidates = () => s.source?.candidates || [];
  const sel = () => candidates().find((c) => c.id === s.selected) || null;
  const restorableSel = () => ['restorable', 'partial'].includes(sel()?.status);
  const resetSource = () =>
    Object.assign(s, {
      source: null,
      selected: null,
      confirm: false,
      key: null,
      keyMsg: '',
      sourceErr: '',
      result: null,
      newId: null,
    });

  const showBackup = (backup, text, tone) => {
    Object.assign(s, { backup, backupMsg: text, backupTone: tone });
    draw();
  };
  async function doBackup() {
    s.verified = null;
    s.verifyMsg = '';
    showBackup('preparing', R('backupPreparing'), 'neutral');
    await wait(300);
    if (s.mode === 'single') {
      // The raw backup of the open assessment, written by the shared recovery module.
      const r = await downloadRawBackup();
      if (!r.ok) return showBackup('none', R('rawBackupFailed'), 'warn');
      const gaps = rawBackupGaps(r);
      // Without its current state in the file, the open assessment must not be replaced.
      if (r.missing.some(({ id }) => id === store.activeId)) return showBackup('none', gaps, 'warn');
      s.backupText = r.text;
      return showBackup(
        'done',
        [R('standaloneBackupStarted'), gaps].filter(Boolean).join(' '),
        r.missing.length ? 'warn' : 'ok',
      );
    }
    const r = await downloadFullBackup();
    if (!r.ok) return showBackup('none', R('backupFailed'), 'warn');
    if (!r.complete) return showBackup('none', r.message, 'warn');
    return showBackup(
      'done',
      r.fileCount > 1
        ? r.message
        : R('backupStarted', { count: r.count, restorable: r.restorable }),
      'ok',
    );
  }
  async function verifyWith(file) {
    s.verifyFile = file?.name || '';
    draw();
    try {
      s.verified = !!file && (await file.text()) === s.backupText;
    } catch {
      s.verified = false;
    }
    s.verifyMsg = R(s.verified ? 'standaloneBackupVerified' : 'standaloneBackupMismatch');
    draw();
  }
  async function checkSource({ file }) {
    s.checking = true;
    resetSource();
    s.sourceMsg = R('checking');
    draw();
    await wait(250);
    let fail = null;
    let failText = '';
    let src = null;
    s.sourceFile = file.name;
    const out = await readSourceFile(file);
    if (out.fail) fail = out.fail;
    else if (out.failText) failText = out.failText;
    else src = { ...out, label: sourceKindName(out.kind) };
    s.checking = false;
    if (fail || failText) {
      s.sourceErr = failText || recoveryFailureText(fail[0], lang(), fail[1] || {});
      s.sourceMsg = '';
    } else {
      s.source = src;
      s.sourceMsg = src.kind === 'vault' ? R('keyRequired') : R('unchanged');
      preselect();
    }
    draw();
  }
  // A file handed over with a single record in it needs no choice; the confirmation stays.
  function preselect() {
    const [only, more] = candidates();
    if (!file || !only || more || !['restorable', 'partial'].includes(only.status)) return;
    s.selected = only.id;
    s.copyName = restoredCopyName(only);
  }
  async function useKey(file) {
    s.key = null;
    s.keyMsg = '';
    draw();
    // The shared recovery reader decrypts the vault with the private-key file.
    let keyText = '';
    try {
      keyText = await file.text();
    } catch {
      keyText = '';
    }
    const next = keyText ? await releaseSource(s.source.vaultText, { privateKey: keyText }) : null;
    if (!next || next.fail || !next.candidates?.length) {
      s.keyMsg = recoveryFailureText(next?.fail?.[0] || 'recovery-private-key-invalid', lang());
      draw();
      return;
    }
    s.key = file.name;
    Object.assign(s.source, next, { kind: 'vault', label: s.source.label });
    s.sourceMsg = R('unchanged');
    preselect();
    draw();
  }
  async function apply() {
    s.running = true;
    draw();
    await wait(400);
    const single = s.mode === 'single';
    const c = sel();
    s.running = false;
    if (!c?.doc) {
      draw();
      return;
    }
    if (single) {
      const replaced = await replaceOpenAssessment(c.doc, { name: c.name });
      if (!replaced.ok) {
        s.result = {
          ok: false,
          msg: replaced.reason === 'model' ? replaced.msg : R('quota'),
        };
        draw();
        return;
      }
      dropAssessmentMeta(store.activeId);
      store.setLastExport(store.activeId, null);
      s.result = { ok: true };
      draw();
    } else {
      const name = uniqueAssessmentName(
        (s.copyName || '').trim() || restoredCopyName(c),
      );
      // The shared copy restore (checked again at commit, new project).
      const r = await (
        await releaseFiles()
      ).restoreAsCopy(s.source.release.text, {
        entryId: c.id,
        context: s.source.release.context,
        name,
      });
      if (!r.ok) {
        s.result = {
          ok: false,
          uncertain: r.recoveryPending === true,
          msg: `${R('writeFailed')} (${supportCode(r.reason || 'recovery-copy-failed')})`,
        };
        draw();
        return;
      }
      s.newId = r.projectId;
      setAssessmentMeta(s.newId, { restored: true, fresh: true });
      s.copyName = name;
      s.result = { ok: true };
      draw();
    }
  }
  function lockReasons() {
    const out = [];
    if (s.mode === 'single' && !s.verified)
      out.push(t('v2.flows.restore.pending', { step: R('standaloneVerify') }));
    if (!s.source)
      out.push(
        t('v2.flows.restore.pending', {
          step: R(s.mode === 'single' ? 'standaloneSource' : 'source'),
        }),
      );
    else if (isVault() && !s.key) out.push(t('v2.flows.restore.pending', { step: R('key') }));
    if (s.source && !s.selected) out.push(R('selectionRequired'));
    if (sel()?.status === 'originalOnly') out.push(R('restoreLocked'));
    if (restorableSel() && !s.confirm) out.push(t('v2.flows.restore.pendingConfirm'));
    return out;
  }

  function draw() {
    const single = s.mode === 'single';
    const finished = !!s.result?.ok || !!s.result?.uncertain;
    const verifiedOk = !single || s.verified === true;
    const sourceOpen = verifiedOk && !finished;
    const keyReady = !isVault() || !!s.key;
    const reasons = lockReasons();
    const c = sel();

    const modeTabs = h(
      'div',
      { class: 'seg', role: 'tablist', 'aria-label': t('v2.flows.restore.modeAria') },
      [
        // Replacing the open assessment needs one.
        ...(store.activeId === null ? [] : [['single', t('v2.flows.restore.modeSingle')]]),
        ['copy', t('v2.flows.restore.modeCopy')],
      ].map(([id, label]) =>
        h(
          'button',
          {
            type: 'button',
            role: 'tab',
            'aria-selected': String(s.mode === id),
            'aria-pressed': String(s.mode === id),
            disabled: s.running || finished ? true : null,
            onclick: () => {
              if (s.mode === id) return;
              Object.assign(s, {
                mode: id,
                backup: 'none',
                backupMsg: '',
                verified: null,
                verifyMsg: '',
              });
              resetSource();
              s.sourceMsg = '';
              draw();
            },
          },
          label,
        ),
      ),
    );

    // Step 1: backup files
    const s1 = step({
      title: single ? R('standaloneBackup') : R('backup'),
      state: s.backup === 'done' ? 'done' : 'active',
      body: h(
        'div',
        { class: 'stack-s' },
        h('p', { class: 'muted' }, single ? R('rawBackupScope') : R('backupScope')),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: `btn${s.backup === 'done' ? '' : ' pri'}`,
              type: 'button',
              disabled: s.backup === 'preparing' || finished ? true : null,
              onclick: doBackup,
            },
            icon('download', 13),
            single ? R('standaloneBackup').replace(/^\d+\.\s+/, '') : R('backup'),
          ),
          single
            ? null
            : h(
                'button',
                {
                  class: 'btn',
                  type: 'button',
                  disabled: finished ? true : null,
                  onclick: async () => {
                    const r = await downloadRawBackup({ all: true });
                    if (!r.ok) return showBackup(s.backup, R('rawBackupFailed'), 'warn');
                    return showBackup(
                      s.backup,
                      [R('rawBackupStarted'), rawBackupGaps(r)].filter(Boolean).join(' '),
                      r.missing.length ? 'warn' : 'neutral',
                    );
                  },
                },
                icon('download', 13),
                R('rawBackup'),
              ),
          null,
        ),
        statusLine(s.backupMsg, s.backupTone),
      ),
    });

    // Step 2: verification (single only gates)
    const verifyInput = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'sr-only',
      id: 'rst-verify',
      disabled: s.backup !== 'done' || finished ? true : null,
      onchange: (e) => verifyWith(e.target.files?.[0]),
    });
    const s2 = single
      ? step({
          title: R('standaloneVerify'),
          state: s.verified ? 'done' : s.backup === 'done' ? 'active' : 'locked',
          hint:
            s.backup === 'done'
              ? null
              : t('v2.flows.restore.lockedUntilDone', { step: R('standaloneBackup') }),
          body: h(
            'div',
            { class: 'stack-s' },
            h(
              'div',
              { class: 'row' },
              verifyInput,
              h(
                'label',
                {
                  class: `btn${s.backup === 'done' && !finished ? '' : ' is-off'}`,
                  for: 'rst-verify',
                },
                icon('upload', 13),
                R('choose'),
              ),
              h('span', { class: 'faint' }, s.verifyFile || R('noFileSelected')),
            ),
            statusLine(s.verifyMsg, s.verified ? 'ok' : 'bad'),
          ),
        })
      : null;

    // Step 3: source file
    const srcInput = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'sr-only',
      id: 'rst-src',
      disabled: !sourceOpen ? true : null,
      onchange: (e) => {
        const f = e.target.files?.[0];
        if (f) checkSource({ file: f });
        e.target.value = '';
      },
    });
    const s3 = step({
      title: R(single ? 'standaloneSource' : 'source'),
      state: !sourceOpen && !finished ? 'locked' : s.source ? 'done' : 'active',
      hint:
        sourceOpen || finished
          ? R('formats')
          : t('v2.flows.restore.lockedUntilConfirmed', { step: R('standaloneVerify') }),
      body: h(
        'div',
        { class: 'stack-s' },
        h(
          'div',
          { class: 'row' },
          srcInput,
          h(
            'label',
            { class: `btn${sourceOpen ? '' : ' is-off'}`, for: 'rst-src' },
            icon('upload', 13),
            R('choose'),
          ),
          h('span', { class: 'faint' }, s.sourceFile || R('noFileSelected')),
        ),
        s.source
          ? h(
              'p',
              { class: 'muted' },
              t('v2.flows.restore.sourceReal', {
                label: s.source.label,
                name: s.source.name,
              }),
            )
          : null,
        statusLine(s.sourceErr, 'bad') ||
          statusLine(
            s.sourceMsg,
            s.source ? (isVault() && !s.key ? 'warn' : 'neutral') : 'neutral',
          ),
      ),
    });

    // Step 3b: vault key file
    const keyInput = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'sr-only',
      id: 'rst-key',
      disabled: !isVault() || finished ? true : null,
      onchange: (e) => {
        const f = e.target.files?.[0];
        if (f) useKey(f);
        e.target.value = '';
      },
    });
    const s4 = step({
      title: R('key'),
      state: isVault() ? (s.key ? 'done' : 'active') : 'skip',
      hint: isVault() ? null : t('v2.flows.restore.keyOnlyVault'),
      body: h(
        'div',
        { class: 'stack-s' },
        h('p', { class: 'muted' }, R('keyPrivacy')),
        h(
          'div',
          { class: 'row' },
          keyInput,
          h(
            'label',
            {
              class: `btn${isVault() ? '' : ' is-off'}`,
              for: 'rst-key',
              'aria-disabled': isVault() ? null : 'true',
            },
            icon('lock', 13),
            R('chooseKey'),
          ),
          h('span', { class: 'faint' }, s.key || R('noFileSelected')),
          null,
          null,
        ),
        statusLine(s.keyMsg, 'bad'),
      ),
    });

    // Step 4: select record
    const selectOpen = !!s.source && keyReady && !finished;
    const cands = candidates();
    const s5 = step({
      title: R(single ? 'standaloneSelect' : 'select'),
      state: !s.source || !keyReady ? 'locked' : s.selected && restorableSel() ? 'done' : 'active',
      hint: s.source && keyReady ? null : t('v2.flows.restore.lockedUntilSource'),
      body: h(
        'div',
        { class: 'stack-s' },
        h(
          'div',
          { class: 'flow-cands', role: 'radiogroup', 'aria-label': R('placeholder') },
          cands.map((x) =>
            h(
              'label',
              {
                class: `flow-cand${s.selected === x.id ? ' on' : ''}${x.status === 'damaged' ? ' off' : ''}`,
              },
              h('input', {
                type: 'radio',
                name: 'rst-cand',
                value: x.id,
                checked: s.selected === x.id ? true : null,
                disabled: x.status === 'damaged' || !selectOpen ? true : null,
                onchange: () => {
                  s.selected = x.id;
                  s.confirm = false;
                  s.copyName = restoredCopyName(x);
                  draw();
                },
              }),
              h(
                'span',
                { class: 'stack-s' },
                h(
                  'span',
                  { class: 'row-nw' },
                  h('b', {}, x.name),
                  h('span', { class: `pill ${x.pill}` }, x.label),
                ),
                x.lines.map((l) => h('span', { class: 'faint' }, l)),
              ),
            ),
          ),
        ),
        c?.partial
          ? h(
              'div',
              { class: 'callout warn stack-s' },
              icon('warn', 14),
              h(
                'div',
                { class: 'stack-s' },
                h('span', {}, R('partialLoss')),
                h('ul', {}, h('li', {}, R('partialCompare')), h('li', {}, R('partialBackup'))),
              ),
            )
          : null,
        s.source && !s.selected ? h('p', { class: 'faint' }, R('selectionRequired')) : null,
      ),
    });

    // Step 5: confirm (+ name of the new copy in portfolio mode)
    const confirmOpen = restorableSel() && verifiedOk && !finished;
    const confirmText = single
      ? R(c?.partial ? 'partialStandaloneConfirm' : 'standaloneConfirm')
      : R(c?.partial ? 'partialConfirm' : 'copyConfirm');
    const s6 = step({
      title: t('v2.flows.restore.confirmTitle'),
      state: !confirmOpen && !s.confirm ? 'locked' : s.confirm ? 'done' : 'active',
      hint:
        confirmOpen || s.confirm
          ? null
          : c?.status === 'originalOnly'
            ? R('restoreLocked')
            : t('v2.flows.restore.lockedUntilRestorable'),
      body: h(
        'div',
        { class: 'stack-s' },
        h(
          'label',
          { class: 'check' },
          h('input', {
            type: 'checkbox',
            checked: s.confirm ? true : null,
            disabled: !confirmOpen ? true : null,
            onchange: (e) => {
              s.confirm = e.target.checked;
              draw();
            },
          }),
          confirmText,
        ),
        single
          ? finished
            ? null
            : workfileKeptNote()
          : h(
              'div',
              { class: 'field' },
              h('label', { for: 'rst-name' }, R('copyName')),
              h('input', {
                id: 'rst-name',
                class: 'input',
                value: s.copyName,
                disabled: !confirmOpen ? true : null,
                oninput: (e) => {
                  s.copyName = e.target.value;
                },
              }),
            ),
      ),
    });

    // Step 6: apply, locking reasons, failure message with support code
    const canApply = reasons.length === 0 && !s.running && !finished;
    const applyBox = h(
      'div',
      { class: 'flow-apply stack-s' },
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn pri',
            type: 'button',
            disabled: !canApply ? true : null,
            'aria-describedby': 'rst-reasons',
            onclick: apply,
          },
          s.running
            ? R(single ? 'standaloneRestoring' : 'restoring')
            : R(single ? 'standaloneApply' : 'copyApply'),
        ),
      ),
      reasons.length && !finished
        ? h(
            'ul',
            { class: 'flow-reasons', id: 'rst-reasons' },
            reasons.map((r) => h('li', {}, icon('lock', 12), h('span', {}, r))),
          )
        : null,
      s.result && !s.result.ok
        ? statusLine(s.result.msg, s.result.uncertain ? 'warn' : 'bad')
        : null,
      s.result && !s.result.ok && !s.result.uncertain
        ? h(
            'p',
            { class: 'faint' },
            cutEnd(
              R(single ? 'standaloneUnchanged' : 'unchanged'),
              /(?:Bitte versuchen Sie es erneut|Please try again)\.$/,
            ),
          )
        : null,
    );
    const s7 = step({
      title: single ? t('v2.flows.restore.replaceTitle') : t('v2.flows.restore.restoreTitle'),
      state: finished ? 'done' : canApply ? 'active' : 'locked',
      body: applyBox,
    });

    // Result: the replaced or the restored assessment; the card is always visible as the target state.
    const resultCard = h(
      'section',
      {
        class: `flow-result${finished ? ' on' : ''}`,
        role: finished ? 'alert' : null,
      },
      h(
        'div',
        { class: 'row-nw' },
        icon('check', 15),
        h('h4', {}, R('open')),
      ),
      finished
        ? h(
            'div',
            { class: 'stack-s' },
            h(
              'p',
              {},
              single
                ? t('v2.flows.restore.replacedDone', { name: sysName() })
                : s.result.ok
                  ? R('restored')
                  : s.result.msg,
            ),
            h(
              'p',
              { class: 'faint' },
              single
                ? t('v2.flows.restore.replacedCheck')
                : t('v2.flows.restore.copyDone', { name: s.copyName }),
            ),
            h(
              'div',
              { class: 'row' },
              h(
                'button',
                {
                  class: 'btn pri',
                  type: 'button',
                  onclick: () => {
                    const opened = s.newId ? store.openAssessmentNow(s.newId) : { ok: true };
                    void goWhenOpen(opened, 'uebersicht');
                    closeDialogs();
                  },
                },
                R('open'),
              ),
            ),
          )
        : h(
            'p',
            { class: 'faint' },
            single ? t('v2.flows.restore.afterReplace') : t('v2.flows.restore.afterRestore'),
          ),
    );

    fill(
      root,
      h('div', { class: 'row' }, modeTabs, null),
      h('p', { class: 'muted' }, single ? R('standaloneIntro') : R('copyIntro')),
      // The vault key step (s4) stays disabled unless the source is a vault.
      h(
        'div',
        { class: 'flow-steps' },
        s1,
        s2,
        s3,
        s4,
        s5,
        s6,
        s7,
        resultCard,
      ),
    );
  }
  draw();
  if (file) void checkSource({ file });
  return dialog({
    title: R('hubTitle'),
    sub: R('title'),
    wide: true,
    actions: [{ label: R('close') }],
    body: root,
  });
}

/** Visible step of a flow: marker, title, state line, body. */
function step({ title, state, hint, body }) {
  // Steps are numbered stages (CSS counter), not option buttons: only a finished step shows a check.
  const mark = state === 'done' ? icon('check', 13) : null;
  return h(
    'section',
    { class: 'flow-step', 'data-state': state },
    h('span', { class: 'flow-mark', 'aria-hidden': 'true' }, mark),
    h(
      'div',
      { class: 'stack-s' },
      h('h4', {}, title),
      hint ? h('p', { class: 'faint' }, hint) : null,
      body,
    ),
  );
}
const statusLine = (text, kind = 'neutral') =>
  text
    ? h(
        'div',
        { class: `callout ${kind}`, role: kind === 'bad' ? 'alert' : 'status' },
        icon(kind === 'ok' ? 'check' : kind === 'bad' || kind === 'warn' ? 'warn' : 'info', 14),
        h('span', {}, text),
      )
    : null;

// ── 2. Project file import ──────────────────────────────────────────────────
const PREVIEW_KEYS = [
  'projectName',
  'exportedAt',
  'appVersion',
  'projectVersion',
  'catalogVersion',
  'riskModelVersion',
  'assessmentCount',
  'measureCount',
  'containedModules',
  'oversight',
  'compatibility',
];
const COMPAT_PILL = {
  compatible: 'ok',
  compatibleWithWarnings: 'warn',
  incompatible: 'bad',
  futureVersion: 'bad',
};

// Summary from the shared module core/project-preview.js: measures as in the register, module
// names as in the navigation, risk model and notices in plain words.
function previewValues(prepared) {
  const sum = projectFileImportSummary(prepared, {
    tr: (key, params) => D(key, params),
    formatDate: (iso) => fmtDate(iso, { dateStyle: 'medium', timeStyle: 'short' }),
    activeRiskModelId: getActiveRiskModel()?.id,
  });
  return {
    projectName: sum.projectName,
    exportedAt: sum.exportedAt,
    appVersion: sum.appVersion,
    projectVersion: sum.projectVersion,
    catalogVersion: sum.catalogVersion,
    riskModelVersion: sum.riskModel,
    assessmentCount: sum.assessmentCount,
    measureCount: sum.measureCount,
    containedModules: sum.containedModules,
    oversight: oversightLine(prepared.restorePayload),
    compatibility: D(`projectFile.compatibilityStatus.${sum.status}`),
    notices: sum.notices,
    _status: sum.status,
  };
}

/**
 * What is wrong with the profile a project file brings along, as an import error code; null when it
 * can be used. It carries a checksum of its own, so a changed one is found before anything is replaced.
 */
function embeddedProfileProblem(profile, document) {
  if (profile === undefined) return null;
  const version = /^riskfant\.customization-profile\.v(\d+)$/.exec(profile?.schemaVersion || '')?.[1];
  if (Number(version) > 1) return { code: IMPORT_ERROR_CODES.FUTURE_VERSION, params: { version } };
  const checked = verifyStoredCustomizationProfileSync(profile, {
    ...customizationValidationIdentityContextForAutosave(document),
    allowUnknownThreats: true,
  });
  if (checked.ok) return null;
  const unknownModel = checked.errors.every((e) => /riskConfiguration\.presetId$/.test(e.path || ''));
  return {
    code: unknownModel ? IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL : IMPORT_ERROR_CODES.SCHEMA_INVALID,
  };
}

/** Same classification as prepareProjectFileImport() in core/project-file-ui.js. */
export async function prepareFromText(text) {
  const parsed = parseImportText(text, { maxBytes: RKF_PROJECT_FILE_MAX_BYTES });
  if (!parsed.ok) return parsed;
  const kind = detectAppFileKind(parsed.value);
  if (kind !== APP_FILE_KINDS.RKF_PROJECT)
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.WRONG_FORMAT,
      params: { kind, expected: APP_FILE_KINDS.RKF_PROJECT },
    };
  const prepared = await prepareRkfProjectImport(text, currentContractContext());
  if (prepared?.ok) {
    const problem = embeddedProfileProblem(
      prepared.file.customizationProfile,
      clone(prepared.restorePayload),
    );
    return problem ? { ok: false, ...problem, prepared } : { ok: true, prepared };
  }
  const file = prepared?.file || {};
  if (prepared?.compatibility?.status === 'futureVersion')
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.FUTURE_VERSION,
      params: { version: String(file.minReaderVersion || file.schemaVersion || '') },
      prepared,
    };
  if (prepared?.file) {
    try {
      const i = await verifyRkfProjectFileIntegrity(prepared.file);
      if (!i.valid) return { ok: false, code: IMPORT_ERROR_CODES.INTEGRITY_FAILED, prepared };
    } catch {
      /* structure errors below */
    }
  }
  // A catalog in the file that cannot be read is named as such, before its threats count as missing.
  const content = file.catalog?.content;
  if (content !== undefined) {
    const version = futureCatalogVersion(content);
    if (version)
      return { ok: false, code: IMPORT_ERROR_CODES.FUTURE_VERSION, params: { version }, prepared };
    if (!readEmbeddedCatalog(content))
      return { ok: false, code: IMPORT_ERROR_CODES.SCHEMA_INVALID, prepared };
  }
  const profileProblem = embeddedProfileProblem(
    clone(file.customizationProfile),
    content === undefined ? {} : { threatCatalog: clone(content) },
  );
  if (profileProblem) return { ok: false, ...profileProblem, prepared };
  const catalogState = prepared?.compatibility?.catalogCompatibility;
  if (catalogState?.compatible === false)
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL,
      params: {
        reason: catalogState.reason || '',
        catalogVersion: String(catalogState.incomingVersion || ''),
      },
      prepared,
    };
  if (prepared?.compatibility?.riskModelCompatibility?.compatible === false)
    return { ok: false, code: IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL, prepared };
  return {
    ok: false,
    code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
    prepared,
    detail: (prepared?.errors || [])[0],
  };
}

/**
 * Commit with the shared import transaction (commitPreparedRkfProjectImport): capture the open document, apply the
 * restore payload as autosave document (replace or new assessment), roll back on failure.
 * A new assessment is named after the file or `name`; `meta` marks where it comes from.
 */
export async function commitProjectImport(
  prepared,
  { asNew = false, name = '', meta = { imported: true } } = {},
) {
  let newId = null;
  const res = await commitPreparedRkfProjectImport(prepared, {
    captureCurrentState: () => ({
      id: store.activeId,
      doc: clone(store.doc),
      name: store.assessments().find((a) => a.active)?.name,
    }),
    applyRestore: async (payload) => {
      const doc = docFromCombined(payload);
      if (asNew) {
        newId = store.createAssessment({
          doc,
          name: uniqueAssessmentName(name || docName(doc)),
          open: true,
        });
        setAssessmentMeta(newId, { ...meta, fresh: true });
        const created = await store.created(newId);
        if (!created.ok) {
          newId = null;
          return { ok: false, reason: created.reason || 'persistence-failed' };
        }
        // Stored is not opened: a failed switch is tried once more, then the import is taken back.
        const opened = await store.openAssessmentNow(newId);
        if (!opened?.ok || store.activeId !== newId) return { ok: false, reason: 'open-failed' };
      } else {
        // Risk model and profile of the file first, then the document; it undoes itself on failure.
        const replaced = await replaceOpenAssessment(doc);
        if (!replaced.ok) return { ok: false, reason: replaced.reason };
        dropAssessmentMeta(store.activeId);
        // The assessment now is what this project file holds.
        store.setLastExport(store.activeId, {
          at: prepared.file.exportedAt,
          loadedAt: new Date().toISOString(),
          version: doc.versioning.current,
        });
      }
      // The import counts as done only once the document is stored.
      const saved = await store.flush();
      return saved?.ok !== false ? { ok: true } : { ok: false, reason: 'persistence-failed' };
    },
    rollbackRestore: (snap) => {
      if (asNew && newId) store.deleteAssessment(newId);
      else if (snap?.doc) store.replaceDoc(snap.doc, { name: snap.name });
      return { ok: true };
    },
  });
  return { ...res, newId };
}

// The date of a list entry follows a save by some seconds, also after an export without any change.
const SAVE_LAG_MS = 10_000;
/**
 * Notice when a project file holds another state of the open assessment that lacks later changes of it:
 * it was exported before them, or they came after the last export of this browser. Otherwise null.
 */
function missesOwnChanges({ file }) {
  const open = store.assessments().find((a) => a.active);
  const uid = open?.doc.project?.assessmentUid;
  if (!uid || file.project?.assessmentUid !== uid) return null;
  const after = (a, b) => Date.parse(a) - Date.parse(b) > SAVE_LAG_MS;
  const { updatedAt, lastExport: last } = open;
  const unchanged = !last || !after(updatedAt, last.loadedAt || last.at);
  const holdsAll = !after(updatedAt, file.exportedAt) || (last && !after(last.at, file.exportedAt));
  if (unchanged && holdsAll) return null;
  const day = (at) => fmtDate(at, { dateStyle: 'medium', timeStyle: 'short' });
  return t('v2.flows.project.otherState', { changed: day(open.updatedAt), exported: day(file.exportedAt) });
}

/** `file`: a project file recognized before the dialog opened (start view); it is checked at once. */
export function projectImportDialog({ asNew = false, file = null } = {}) {
  const recognized = file;
  // Without an open assessment there is none to replace or to back up first.
  const open = store.activeId !== null;
  const s = {
    busy: false,
    file: '',
    error: '',
    prepared: null,
    values: null,
    warnings: [],
    // From the start view the open assessment is empty: there is nothing to back up.
    backupFirst: open && !(file && isEmptyAssessment(store.doc)),
    done: '',
    target: asNew || !open ? 'new' : 'replace',
  };
  const root = h('div', { class: 'stack flow' });
  const showError = (msg) => {
    s.error = msg;
    s.prepared = null;
    s.values = null;
    s.warnings = [];
    s.done = '';
    // Shown once, inside the dialog; a toast would repeat it underneath the open dialog.
    draw();
  };
  const accept = (out) => {
    if (!out.ok) {
      console.info('[ui-v2] Projektdatei abgelehnt:', out.code, out.detail || '');
      // No route hint: the step routes the shared error texts name ("Step 1, …") do not match the
      // navigation of the interface.
      return showError(importErrorMessage(out.code, out.params || {}, tr, { routeHint: false }));
    }
    s.error = '';
    s.done = '';
    s.prepared = out.prepared;
    s.values = previewValues(out.prepared);
    const behind = missesOwnChanges(out.prepared);
    if (behind) s.target = 'new';
    // Notices in the interface language; the English diagnostics of the contract stay internal.
    s.warnings = [
      ...(behind ? [behind] : []),
      ...s.values.notices,
      ...(!out.prepared.restorePayload.threatCatalog && (store.doc.threatCatalog || store.doc.baseCatalog)
        ? [t('v2.shell.project.importUsesShippedCatalog')]
        : []),
    ];
    draw();
  };
  async function onFile(file) {
    if (!file) return;
    s.file = file.name;
    s.busy = true;
    draw();
    try {
      const aiHint = __rkfAi.aiProjectFileHint(file);
      if (aiHint) {
        s.busy = false;
        return showError(aiHint);
      }
      // A file that was recognized by its content before needs no name of its own.
      if (file !== recognized && !fileLooksLikeRkfProject(file)) {
        s.busy = false;
        return showError(D('projectFile.invalidFilename'));
      }
      const pre = preflightImportFile(file, { maxBytes: RKF_PROJECT_FILE_MAX_BYTES });
      if (!pre.ok) {
        s.busy = false;
        return accept(pre);
      }
      let text;
      try {
        text = await file.text();
      } catch {
        s.busy = false;
        return accept({ ok: false, code: IMPORT_ERROR_CODES.READ_FAILED });
      }
      const out = await prepareFromText(text);
      s.busy = false;
      accept(out);
    } catch (err) {
      console.warn(err);
      s.busy = false;
      showError(D('projectFile.invalidFile'));
    }
  }
  // One import at a time: a second click while the first one still runs would import the file again.
  async function runImport(e) {
    if (s.running) return;
    s.running = true;
    const button = e.currentTarget;
    button.disabled = true;
    try {
      await importFile();
    } finally {
      s.running = false;
      button.disabled = false;
    }
  }
  async function importFile() {
    const asNewNow = s.target === 'new';

    let backupName = '';
    if (s.backupFirst) {
      const b = await exportProjectFile({ silent: true });
      if (!b.ok) {
        s.done = D('projectFile.importBackupFailed');
        s.doneKind = 'bad';
        draw();
        return;
      }
      backupName = b.filename;
    }
    const res = await commitProjectImport(s.prepared, { asNew: asNewNow });
    if (res.ok) {
      // Done: close the dialog, one short confirmation, show the imported assessment. The
      // backup's file name stays out of the toast (it is in the download folder and the backup status).
      if (backupName) console.info('[ui-v2] Projektdatei vor dem Import gesichert:', backupName);
      root.closest('dialog')?.close();
      root.closest('dialog')?.remove();
      go('uebersicht');
      // The imported assessment is visible in the header; the toast stays one short line.
      toast(
        t(s.backupFirst ? 'v2.flows.project.importDoneWithBackup' : 'v2.flows.project.importDone'),
        { saved: true, kind: 'success', ms: 6000 },
      );
      return;
    }
    s.done =
      res.reason === 'rollback-failed'
        ? D('projectFile.importRecoveryRequired')
        : D('projectFile.importFailed');
    s.doneKind = 'bad';
    console.warn('[ui-v2] Import:', res);
    // Shown once, in the dialog and scrolled into view (no toast underneath the open dialog).
    draw();
    root.querySelector('.callout.bad')?.scrollIntoView({ block: 'nearest' });
  }
  function draw() {
    const v = s.values || {};
    const primaryLabel = D(
      s.backupFirst ? 'projectFile.importWithBackup' : 'projectFile.importConfirm',
    );
    const input = h('input', {
      type: 'file',
      id: 'pf-in',
      class: 'sr-only',
      accept: PROJECT_FILE_ACCEPT,
      onchange: (e) => {
        onFile(e.target.files?.[0]);
        e.target.value = '';
      },
    });
    fill(
      root,
      h(
        'label',
        {
          class: 'dropzone',
          for: 'pf-in',
          ondragover: (e) => e.preventDefault(),
          ondrop: (e) => {
            e.preventDefault();
            onFile(e.dataTransfer?.files?.[0]);
          },
        },
        input,
        icon('upload', 22),
        h('b', {}, D('projectFile.importButton')),
        h(
          'span',
          { class: 'muted' },
          s.busy ? R('checking') : s.file || `.${PROJECT_FILE_EXTENSION}`,
        ),
      ),
      s.error ? statusLine(s.error, 'bad') : null,
      h('h4', {}, D('projectFile.importPreviewTitle')),
      // Before a file is chosen there is nothing to preview: one line instead of a table of blanks.
      !s.values ? h('p', { class: 'muted' }, t('v2.flows.project.previewLater')) : null,
      s.values &&
        h(
          'dl',
          { class: 'kv' },
          PREVIEW_KEYS.map((k) => [
            h('dt', {}, D(`projectFile.${k}`)),
            k === 'compatibility'
              ? h(
                  'dd',
                  {},
                  s.values
                    ? h(
                        'span',
                        { class: `pill ${COMPAT_PILL[v._status] || 'neutral'}` },
                        v.compatibility,
                      )
                    : h('span', { class: 'faint' }, D('projectFile.notAvailable')),
                )
              : h(
                  'dd',
                  { class: s.values ? null : 'faint' },
                  (s.values && v[k]) || D('projectFile.notAvailable'),
                ),
          ]),
        ),
      s.values &&
        h(
          'div',
          { class: 'stack-s' },
          h('b', {}, D('projectFile.warnings')),
          s.warnings.length
            ? h(
                'ul',
                { class: 'flow-warn' },
                s.warnings.map((w) => h('li', {}, w)),
              )
            : h(
                'span',
                { class: 'faint' },
                s.values ? t('v2.flows.project.noWarnings') : t('v2.flows.project.warningsLater'),
              ),
        ),
      open && h(
        'div',
        { class: 'seg', role: 'radiogroup', 'aria-label': t('v2.flows.project.targetAria') },
        [
          ['replace', t('v2.flows.project.targetReplace')],
          ['new', t('v2.flows.project.targetNew')],
        ].map(([id, l]) =>
          h(
            'button',
            {
              type: 'button',
              role: 'radio',
              'aria-checked': String(s.target === id),
              'aria-pressed': String(s.target === id),
              disabled: s.done && s.doneKind === 'ok' ? true : null,
              onclick: () => {
                s.target = id;
                draw();
              },
            },
            l,
          ),
        ),
      ),
      open && h(
        'label',
        { class: 'check' },
        h('input', {
          type: 'checkbox',
          checked: s.backupFirst ? true : null,
          onchange: (e) => {
            s.backupFirst = e.target.checked;
            draw();
          },
        }),
        D('projectFile.backupCurrentFirst'),
      ),
      s.target === 'replace' ? workfileKeptNote() : null,
      s.done ? statusLine(s.done, s.doneKind) : null,
      h(
        'div',
        { class: 'flow-foot' },
        h('span', { class: 'grow' }),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: (e) => {
              e.currentTarget.closest('dialog')?.close();
              e.currentTarget.closest('dialog')?.remove();
            },
          },
          s.done && s.doneKind === 'ok' ? t('v2.flows.common.close') : D('projectFile.cancel'),
        ),
        h(
          'button',
          {
            class: 'btn pri',
            type: 'button',
            disabled: !s.prepared || (s.done && s.doneKind === 'ok') ? true : null,
            title: s.prepared ? null : t('v2.flows.project.importLocked'),
            onclick: runImport,
          },
          primaryLabel,
        ),
      ),
    );
  }
  draw();
  if (file) void onFile(file);
  return dialog({
    title: D('projectFile.importButton'),
    sub: t('v2.flows.project.dialogSub', { mb: RKF_PROJECT_FILE_MAX_BYTES / 1048576 }),
    wide: true,
    actions: [],
    body: root,
  });
}

// ── Combined JSON import, with „Offene Daten ersetzen?“ ──────────────────────
/** Reads a full export (JSON) with the shared validator. */
export async function readCombinedText(text) {
  if (text.length > COMBINED_ASSESSMENT_IMPORT_MAX_BYTES)
    return {
      ok: false,
      msg: importErrorMessage(
        IMPORT_ERROR_CODES.TOO_LARGE,
        { maxMb: COMBINED_ASSESSMENT_IMPORT_MAX_MB },
        tr,
      ),
    };
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, msg: importErrorMessage(IMPORT_ERROR_CODES.NOT_JSON, {}, tr) };
  }
  const v = validateCombinedAssessmentPayload(value, {
    serializedLength: text.length,
    requireAssessments: true,
  });
  if (!v.valid)
    return {
      ok: false,
      msg: importErrorMessage(v.primaryCode, v.primaryParams || {}, tr),
      code: v.primaryCode,
    };
  const doc = docFromCombined(value);
  return {
    ok: true,
    value,
    doc,
    issues: repairImportedValues(doc, value.measures?.items),
    omitted: omittedStateParts(value),
    warnings: v.warnings || [],
  };
}

/** `file`: a full export recognized before the dialog opened (start view); it is checked at once. */
export function combinedImportDialog({ file = null } = {}) {
  const err = h('div', {});
  const pick = async (name, text) => {
    fill(err);
    const out = await readCombinedText(text);
    if (!out.ok) {
      fill(err, statusLine(out.msg, 'bad'));
      toast(out.msg, { kind: 'error', ms: 7000 });
      return;
    }
    replaceDialog({
      fileName: name,
      exportedAt: out.value.exportDate,
      incomingName: docName(out.doc),
      incomingVersion: out.doc.versioning?.current,
      doc: out.doc,
      issues: out.issues,
      // From the start view the open assessment is empty: there is nothing to back up.
      nothingToKeep: Boolean(file) && isEmptyAssessment(store.doc),
      omitted: out.omitted,
    });
  };
  const read = async (chosen) => pick(chosen.name, await chosen.text().catch(() => ''));
  const dlg = dialog({
    title: t('v2.flows.combined.title'),
    actions: [{ label: D('importReplace.cancel') }],
    body: h(
      'div',
      { class: 'stack' },
      h(
        'label',
        { class: 'dropzone', for: 'cj-in' },
        h('input', {
          type: 'file',
          id: 'cj-in',
          class: 'sr-only',
          accept: '.json,application/json',
          onchange: (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void read(f);
          },
        }),
        icon('upload', 22),
        h('b', {}, t('v2.flows.combined.choose')),
        h('span', { class: 'muted' }, t('v2.flows.combined.accept')),
      ),
      err,
      h('p', { class: 'muted' }, t('v2.flows.combined.note')),
    ),
  });
  if (file) void read(file);
  return dlg;
}

/** Risk model and customization profile a document of a full export was rated with. */
async function installDocModel(doc) {
  if (doc.riskModel == null && doc.customizationProfile == null) {
    // Older files name no model: they were rated with the standard model.
    await globalThis.__rkfCustomizationRuntime?.prepareCombinedImport?.(null, {
      snapshot: { [AUTOSAVE_KEY]: JSON.stringify(doc) },
    });
    return;
  }
  await prepareCombinedAssessmentCustomization(combinedState(doc));
}

/** Replaces the open assessment with an imported document. Its working file keeps the former content. */
const replaceOpenAssessment = (doc, options) =>
  replaceContent(store.activeId, () => putInOpenAssessment(doc, options)).then((r) =>
    r.reason === 'working-file-link' ? { ...r, msg: D('toast.analysisImportNotSaved') } : r,
  );
/**
 * Puts a document into the open assessment: its risk model first, then the document, then the confirmed
 * save. Any failure brings the previous assessment back. The link to the working file stays, as a newer
 * state of this file needs it. `isUnchanged` is asked right before: the assessment is replaced only while
 * nothing was entered, so input is never dropped. `profile`: customization profile that is stored next to
 * the document instead of in it. `note(cells)` is awaited before with the cells the assessment will
 * consist of.
 */
async function putInOpenAssessment(doc, { name, isUnchanged = () => true, profile, note } = {}) {
  const previous = {
    doc: clone(store.doc),
    name: store.assessments().find((a) => a.active)?.name,
    profile: globalThis.__rkfCustomizationRuntime?.getProfileSnapshot?.() || null,
  };
  try {
    await installDocModel(profile ? { ...doc, customizationProfile: profile } : doc);
  } catch (err) {
    console.warn('[ui-v2] risk model of the import not installed:', err);
    // A refused commit is a storage problem, not a foreign risk model.
    if (err?.commit) return { ok: false, reason: 'save', msg: D('toast.analysisImportNotSaved') };
    return {
      ok: false,
      reason: 'model',
      msg: importErrorMessage(IMPORT_ERROR_CODES.INCOMPATIBLE_MODEL, {}, tr, { routeHint: false }),
    };
  }
  await note?.(Object.fromEntries(cellsOf(doc).map((c) => [c.key, c.value])));
  const unchanged = isUnchanged();
  if (unchanged) {
    store.replaceDoc(doc, { name });
    const saved = await store.flush();
    if (saved?.ok !== false) return { ok: true };
  }
  try {
    await globalThis.__rkfCustomizationRuntime?.prepareCombinedImport?.(previous.profile, {
      snapshot: { [AUTOSAVE_KEY]: JSON.stringify(previous.doc) },
    });
  } catch (err) {
    console.warn('[ui-v2] risk model of the previous assessment not installed:', err);
  }
  if (!unchanged) return { ok: false, reason: 'input' };
  store.replaceDoc(previous.doc, { name: previous.name });
  return { ok: false, reason: 'save', msg: D('toast.analysisImportNotSaved') };
}

/** The open assessment takes a newer state of its working file, after a restore point. */
async function adoptWorkfile(id, { doc, ...rest }) {
  if (id !== store.activeId) return { ok: false, reason: 'not-open' };
  const pinned = await checkpointWorkingDocument({ reason: 'working-file' });
  if (pinned?.ok === false) return pinned;
  const r = await putInOpenAssessment(doc, rest);
  if (r.ok)
    toast(t('v2.flows.wf.adopted', { f: workfileLink(id)?.fileName || '' }), {
      saved: true,
      ms: 8000,
    });
  return r;
}

/** Figures of the replace dialog: decided threats and measures before and after the import. */
const decidedCount = (d) =>
  String(Object.values(d.assessments || {}).filter((e) => typeof e?.relevant === 'boolean').length);
const measureCount = (d) => String(d.measures?.items?.length || 0);

const ISSUES_SHOWN = 8;
/** Notice about values of the file the application cannot read. */
function valueIssues(issues) {
  if (!issues?.length) return null;
  const line = (i) =>
    t(`v2.flows.combined.issue.${i.kind}`, { id: i.textKey ? t(i.textKey) : i.id });
  const rest = issues.length - ISSUES_SHOWN;
  return h(
    'div',
    { class: 'callout warn', role: 'alert' },
    icon('warn', 14),
    h(
      'div',
      { class: 'stack-s' },
      h('b', {}, t('v2.flows.combined.issuesTitle')),
      h(
        'ul',
        { class: 'flow-warn' },
        issues.slice(0, ISSUES_SHOWN).map((i) => h('li', {}, line(i))),
        rest > 0 ? h('li', {}, t('v2.flows.combined.issuesMore', { n: rest })) : null,
      ),
    ),
  );
}

/** Notice about what a shortened state file (evidence package) leaves out. */
function omittedNotice(parts) {
  if (!parts?.length) return null;
  return h(
    'div',
    { class: 'callout warn', role: 'alert' },
    icon('warn', 14),
    h(
      'div',
      { class: 'stack-s' },
      h('b', {}, t('v2.flows.combined.omittedTitle')),
      h(
        'ul',
        { class: 'flow-warn' },
        parts.map((part) => h('li', {}, t(`v2.flows.combined.omitted.${part}`))),
      ),
      h('p', {}, t('v2.flows.combined.omittedHint')),
    ),
  );
}

function replaceDialog({
  fileName,
  exportedAt,
  incomingName,
  incomingVersion,
  doc,
  issues,
  omitted,
  nothingToKeep = false,
}) {
  const cur = store.doc;
  const row = (label, a, b) =>
    h('tr', {}, h('th', { scope: 'row' }, label), h('td', {}, a), h('td', {}, b));
  const doReplace = async () => {
    const r = await replaceOpenAssessment(doc);
    closeDialogs();
    if (!r.ok) {
      // A dialog, not a toast: the storage notice that may follow would replace the toast at once.
      dialog({
        title: D('importError.prefix'),
        body: statusLine(r.msg, 'bad'),
        actions: [{ label: t('v2.flows.common.close'), primary: true }],
      });
      return;
    }
    dropAssessmentMeta(store.activeId);
    store.setLastExport(store.activeId, null);
    toast(D('toast.analysisImported'), { saved: true, kind: 'success' });
  };
  dialog({
    title: D('importReplace.title'),
    body: h(
      'div',
      { class: 'stack' },
      h('p', {}, D('importReplace.body.assessment')),
      h(
        'div',
        { class: 'tbl-wrap' },
        h(
          'table',
          { class: 'tbl' },
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              h('th', {}, ''),
              h('th', {}, D('importReplace.current')),
              h('th', {}, D('importReplace.incoming')),
            ),
          ),
          h(
            'tbody',
            {},
            row(
              D('projectFile.projectName'),
              `${docName(cur)}, ${cur.versioning?.current || 'v1.0'}`,
              `${incomingName || D('importReplace.unnamed')}, ${incomingVersion || 'v1.0'}`,
            ),
            row(
              D('importReplace.exportedAt'),
              fmtDate(store.lastSavedAt, { dateStyle: 'medium', timeStyle: 'short' }),
              exportedAt
                ? fmtDate(exportedAt, { dateStyle: 'medium', timeStyle: 'short' })
                : emptyText('date'),
            ),
            row(D('importReplace.fileName'), emptyText('value'), fileName),
            row(t('v2.flows.combined.decided'), decidedCount(cur), decidedCount(doc)),
            row(t('v2.flows.combined.measures'), measureCount(cur), measureCount(doc)),
            row(D('projectFile.oversight'), oversightLine(cur), oversightLine(doc)),
          ),
        ),
      ),
      omittedNotice(omitted),
      valueIssues(issues),
      nothingToKeep
        ? null
        : h('p', { class: 'muted' }, D('importReplace.recoveryCheckpoint')),
      workfileKeptNote(),
    ),
    actions: [
      { label: D('importReplace.cancel'), run: () => toast(D('importReplace.cancelled')) },
      {
        label: D('importReplace.replace'),
        danger: !nothingToKeep,
        primary: nothingToKeep,
        run: doReplace,
      },
      !nothingToKeep && {
        label: D('importReplace.backupAndImport'),
        primary: true,
        run: () => {
          try {
            downloadText(
              JSON.stringify(combinedState(), null, 2),
              `riskfant-sicherung-vor-import-${slug(sysName())}-${localStamp()}.json`,
            );
          } catch {
            toast(D('importReplace.backupFailed'), { kind: 'error' });
            return false;
          }
          doReplace();
        },
      },
    ].filter(Boolean),
  });
}

// ── 3. Assessment package export ────────────────────────────────────────────
// APP_TEXT: portfolio/assessment-package.js (MODULE_DEFS, makeExportScopePanel, makeExportFormatPanel, export dialog).
const PKG = {
  intro: t('v2.flows.pkg.intro'),
  scope: t('v2.flows.pkg.scope'),
  scopeIntro: t('v2.flows.pkg.scopeIntro'),
  snapshot: t('v2.flows.pkg.snapshot'),
  snapshotBody: t('v2.flows.pkg.snapshotBody'),
  snapshotBadge: t('v2.flows.pkg.snapshotBadge'),
  format: t('v2.flows.pkg.format'),
  formatIntro: t('v2.flows.pkg.formatIntro'),
  formats: [
    {
      id: 'package',
      label: t('v2.flows.pkg.formatPackage'),
      body: t('v2.flows.pkg.formatPackageBody'),
      badge: t('v2.flows.pkg.formatPackageBadge'),
    },
    {
      id: 'vault',
      label: t('v2.flows.pkg.formatVault'),
      body: t('v2.flows.pkg.formatVaultBody'),
      badge: t('v2.flows.pkg.formatVaultBadge'),
    },
  ],
  info: t('v2.flows.pkg.info'),
  infoRows: [
    [
      t('v2.flows.pkg.infoFormat'),
      t('v2.flows.pkg.infoFormatBody'),
      t('v2.flows.pkg.infoFormatBadge'),
    ],
    [
      t('v2.flows.pkg.infoCatalogs'),
      t('v2.flows.pkg.infoCatalogsBody'),
      t('v2.flows.pkg.infoCatalogsBadge'),
    ],
    [
      t('v2.flows.pkg.infoEncryption'),
      t('v2.flows.pkg.infoEncryptionBody'),
      t('v2.flows.pkg.infoEncryptionBadge'),
    ],
    [
      t('v2.flows.pkg.infoStorage'),
      t('v2.flows.pkg.infoStorageBody'),
      t('v2.flows.pkg.infoStorageBadge'),
    ],
  ],
  action: t('v2.flows.pkg.action'),
  none: t('v2.flows.pkg.none'),
  creating: t('v2.flows.pkg.creating'),
  encrypting: t('v2.flows.pkg.encrypting'),
  done: t('v2.flows.pkg.done'),
  doneVault: t('v2.flows.pkg.doneVault'),
  notesOmitted: t('v2.flows.pkg.notesOmitted'),
  noCrypto: t('v2.flows.pkg.noCrypto'),
  failed: t('v2.flows.pkg.failed'),
};
const PKG_MODULES = [
  {
    id: 'basis',
    label: t('v2.flows.pkg.module.basis'),
    body: t('v2.flows.pkg.module.basisBody'),
  },
  {
    id: 'versioning',
    label: t('v2.flows.pkg.module.versioning'),
    body: t('v2.flows.pkg.module.versioningBody'),
  },
  {
    id: 'threats',
    label: t('v2.flows.pkg.module.threats'),
    body: t('v2.flows.pkg.module.threatsBody'),
    module: 'threatAnalysis',
  },
  {
    id: 'summary',
    label: t('v2.flows.pkg.module.summary'),
    body: t('v2.flows.pkg.module.summaryBody'),
    module: 'threatAnalysis',
    deps: ['threats'],
  },
  {
    id: 'compare',
    label: t('v2.flows.pkg.module.compare'),
    body: t('v2.flows.pkg.module.compareBody'),
    module: 'threatAnalysis',
    deps: ['threats'],
  },
  {
    id: 'euAiAct',
    label: t('v2.flows.pkg.module.euAiAct'),
    body: t('v2.flows.pkg.module.euAiActBody'),
    module: 'euAiAct',
  },
  {
    id: 'gdpr',
    label: t('v2.flows.pkg.module.gdpr'),
    body: t('v2.flows.pkg.module.gdprBody'),
    module: 'dsgvo',
  },
  {
    id: 'measures',
    label: t('v2.flows.pkg.module.measures'),
    body: t('v2.flows.pkg.module.measuresBody'),
    feature: 'measureManagement',
  },
];

/** Modules of a package in the order of the dialogs: [{ id, label }]. */
export const packageModules = () => PKG_MODULES.map(({ id, label }) => ({ id, label }));

/** Decisions, evidence, release and reviews a file brings, in one line. */
export function oversightLine(doc) {
  const o = normalizeOversight(doc?.oversight);
  const count = (key, n) => (n ? t(`v2.flows.oversight.${key}`, { n }) : null);
  const { release } = o;
  return (
    [
      count('decisions', Object.keys(o.decisions).length),
      count('evidence', Object.values(o.evidence).flat().length),
      release
        ? t('v2.flows.oversight.release', {
            release: t(`v2.freigabe.release.${release.type}`),
            by: release.decidedBy,
            date: fmtDate(release.decidedAt),
          })
        : null,
      count('reviews', o.reviewHistory.length + (o.review ? 1 : 0)),
    ]
      .filter(Boolean)
      .join('; ') || t('v2.flows.oversight.none')
  );
}

/** Export of a package or vault for an assessment (default: the open one). */
async function exportPackage({
  id = store.activeId,
  modules = null,
  vault = false,
  registerNotes = true,
} = {}) {
  const item = store.assessments().find((a) => a.id === id);
  if (!item) return { ok: false, msg: PKG.failed };
  // Package and vault from the shared module (assessment-package.js), with its files and names.
  if (vault && !cryptoReady()) return { ok: false, msg: PKG.noCrypto };
  const r = await (await releaseFiles()).exportPackage({
    projectId: id,
    modules,
    vault,
    registerNotes,
  });
  if (!r.ok) console.warn('[ui-v2] Paket nicht erzeugt:', r.reason);
  if (r.ok) return r;
  const msg = r.reason === 'size-limit' ? fileTooLargeText(r.details, lang()) : PKG.failed;
  return { ok: false, msg };
}

/** Choice of the package dialog: internal notes of the measures register in the file or not. */
function registerNotesOption({ checked, disabled = false, onchange }) {
  return h(
    'label',
    { class: 'check' },
    h('input', {
      type: 'checkbox',
      checked: checked ? true : null,
      disabled: disabled ? true : null,
      onchange: (e) => onchange(e.target.checked),
    }),
    h(
      'span',
      { class: 'stack-s' },
      h('b', {}, t('v2.flows.pkg.notes')),
      h('span', { class: 'faint' }, t('v2.flows.pkg.notesBody')),
    ),
  );
}

export function packageDialog({ id = store.activeId } = {}) {
  const item =
    store.assessments().find((a) => a.id === id) || store.assessments().find((a) => a.active);
  const mods = PKG_MODULES;
  const s = {
    selected: new Set(mods.map((m) => m.id)),
    format: 'package',
    notes: true,
    phase: 'idle',
    msg: '',
    msgKind: 'neutral',
    log: [],
  };
  const root = h('div', { class: 'stack flow' });
  async function run() {
    if (!s.selected.size) {
      s.msg = PKG.none;
      s.msgKind = 'bad';
      draw();
      return;
    }
    const vault = s.format === 'vault';
    if (vault && !cryptoReady()) {
      s.msg = PKG.noCrypto;
      s.msgKind = 'bad';
      draw();
      toast(PKG.noCrypto, { kind: 'error' });
      return;
    }
    s.phase = 'busy';
    s.log = [PKG.creating];
    s.msg = '';
    draw();
    if (vault) {
      s.log.push(PKG.encrypting);
      draw();
    }
    // All offered modules selected: full scope (null), so modules the build does not offer stay in the package unchanged.
    const full = s.selected.size === mods.length;
    const scope = full
      ? null
      : [...s.selected, ...Object.keys(MODULE_KEYS).filter((k) => !mods.some((m) => m.id === k))];
    let res;
    try {
      res = await exportPackage({
        id: item.id,
        modules: scope,
        vault,
        registerNotes: s.notes,
      });
    } catch (err) {
      console.warn(err);
      res = { ok: false, msg: PKG.failed };
    }
    if (!res.ok) {
      s.phase = 'idle';
      s.msg = res.msg;
      s.msgKind = 'bad';
      draw();
      toast(res.msg, { kind: 'error' });
      return;
    }
    s.phase = 'done';
    const done = vault ? PKG.doneVault : PKG.done;
    s.log.push(done);
    s.msg = s.notes || !s.selected.has('measures') ? done : `${done}, ${PKG.notesOmitted}`;
    s.msgKind = 'ok';
    s.files = res.files;
    draw();
    toast(`${s.msg}: ${res.files.join(', ')}`, {
      kind: 'success',
      ms: 6000,
    });
  }
  function toggle(mid, on) {
    if (on) {
      s.selected.add(mid);
      (mods.find((m) => m.id === mid)?.deps || []).forEach((d) => s.selected.add(d));
    } else {
      s.selected.delete(mid);
      mods.filter((m) => m.deps?.includes(mid)).forEach((m) => s.selected.delete(m.id));
    }
    s.msg = '';
    draw();
  }
  function draw() {
    const busy = s.phase === 'busy';
    fill(
      root,
      h('p', { class: 'muted' }, PKG.intro),
      h(
        'section',
        { class: 'stack-s' },
        h('h4', {}, PKG.scope),
        h('p', { class: 'faint' }, PKG.scopeIntro),
        h(
          'div',
          { class: 'flow-opts' },
          mods.map((m) =>
            h(
              'label',
              { class: `flow-opt${s.selected.has(m.id) ? ' on' : ''}` },
              h('input', {
                type: 'checkbox',
                checked: s.selected.has(m.id) ? true : null,
                disabled: busy ? true : null,
                onchange: (e) => toggle(m.id, e.target.checked),
              }),
              h(
                'span',
                { class: 'stack-s' },
                h('b', {}, m.label),
                h('span', { class: 'faint' }, m.body),
              ),
            ),
          ),
        ),
        registerNotesOption({
          checked: s.notes,
          disabled: busy || !s.selected.has('measures'),
          onchange: (on) => {
            s.notes = on;
          },
        }),
      ),
      h(
        'div',
        { class: 'flow-info' },
        h('b', {}, PKG.snapshot),
        h('span', { class: 'faint' }, PKG.snapshotBody),
        h('span', { class: 'pill neutral' }, PKG.snapshotBadge),
      ),
      h(
        'section',
        { class: 'stack-s' },
        h('h4', {}, PKG.format),
        h('p', { class: 'faint' }, PKG.formatIntro),
        h(
          'div',
          { class: 'flow-opts', role: 'radiogroup', 'aria-label': PKG.format },
          PKG.formats.map((f) =>
            h(
              'label',
              { class: `flow-opt${s.format === f.id ? ' on' : ''}` },
              h('input', {
                type: 'radio',
                name: 'pkg-fmt',
                value: f.id,
                checked: s.format === f.id ? true : null,
                disabled: busy ? true : null,
                onchange: () => {
                  s.format = f.id;
                  draw();
                },
              }),
              h(
                'span',
                { class: 'stack-s' },
                h(
                  'span',
                  { class: 'row-nw' },
                  h('b', {}, f.label),
                  h('span', { class: 'pill neutral' }, f.badge),
                ),
                h('span', { class: 'faint' }, f.body),
              ),
            ),
          ),
        ),
      ),
      h(
        'details',
        { class: 'disc' },
        h('summary', {}, PKG.info),
        h(
          'div',
          { class: 'disc-b stack-s' },
          PKG.infoRows.map(([t, b, badge]) =>
            h(
              'div',
              { class: 'flow-info' },
              h('b', {}, t),
              h('span', { class: 'faint' }, b),
              h('span', { class: 'pill neutral' }, badge),
            ),
          ),
        ),
      ),
      h('div', { class: 'row' }, null),
      s.files ? statusLine(`${s.msg}: ${s.files.join(', ')}`, 'ok') : null,
      h(
        'div',
        { class: 'flow-foot' },
        h(
          'ol',
          { class: 'flow-progress', 'aria-live': 'polite' },
          s.log.map((l, i) =>
            h(
              'li',
              { class: i === s.log.length - 1 && busy ? 'busy' : 'done' },
              i === s.log.length - 1 && busy
                ? h('span', { class: 'flow-spin', 'aria-hidden': 'true' })
                : icon('check', 12),
              l,
            ),
          ),
        ),
        s.msg && s.msgKind !== 'ok' ? statusLine(s.msg, s.msgKind) : null,
        h('span', { class: 'grow' }),
        null,
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: (e) => {
              const d = e.currentTarget.closest('dialog');
              d?.close();
              d?.remove();
            },
          },
          s.phase === 'done' ? t('v2.flows.common.close') : t('v2.flows.common.cancel'),
        ),
        h(
          'button',
          { class: 'btn pri', type: 'button', disabled: busy ? true : null, onclick: run },
          busy ? s.log.at(-1) || PKG.creating : PKG.action,
        ),
      ),
    );
  }
  draw();
  dialog({
    title: t('v2.flows.pkg.dialogTitle'),
    sub: t('v2.flows.pkg.dialogSub', { name: item?.name || sysName() }),
    wide: true,
    actions: [],
    body: root,
  });
}

// ── 4. Working file and continuous saving ───────────────────────────────────
// APP_TEXT: portfolio/file-workspace.js (status bar, info dialog, creation dialog).
const WF = {
  label: t('v2.flows.wf.label'),
  saveNow: t('v2.flows.wf.saveNow'),
  info: t('v2.flows.wf.info'),
  renew: t('v2.flows.wf.renew'),
  connected: t('v2.flows.wf.connected'),
  saving: t('v2.flows.wf.saving'),
  saved: t('v2.flows.wf.saved'),
  access: t('v2.flows.wf.access'),
  failed: t('v2.flows.wf.failed'),
  changed: t('v2.flows.wf.changed'),
  choose: t('v2.flows.wf.choose'),
  newVault: t('v2.flows.wf.newVault'),
  saveTitle: t('v2.flows.wf.saveTitle'),
  saveEncTitle: t('v2.flows.wf.saveEncTitle'),
  infoTitle: t('v2.flows.wf.infoTitle'),
  ok: t('v2.flows.wf.ok'),
  cards: [
    [t('v2.flows.wf.cardParallel'), t('v2.flows.wf.cardParallelBody'), 'warn'],
    [t('v2.flows.wf.cardLocal'), t('v2.flows.wf.cardLocalBody'), 'neutral'],
    [t('v2.flows.wf.cardBrowser'), t('v2.flows.wf.browser'), 'warn'],
  ],
  vaultCard: [t('v2.flows.wf.vaultCard'), t('v2.flows.wf.vaultCardBody')],
  openCard: [t('v2.flows.wf.openCard'), t('v2.flows.wf.openCardBody')],
  foot: t('v2.flows.wf.foot'),
  footVault: t('v2.flows.wf.footVault'),
  browser: t('v2.flows.wf.browser'),
  permission: t('v2.flows.wf.permission'),
};
export const WORKFILE_TEXT = WF;
const WF_DELAY = 1800; // AUTOSAVE_DELAY_MS in file-workspace.js
export const hasFileAccess = () =>
  workfilesAvailable &&
  typeof window !== 'undefined' &&
  typeof window.showSaveFilePicker === 'function' &&
  typeof window.showOpenFilePicker === 'function';

const WF_SLOW = 20_000; // a write that takes longer is shown (network drive, cloud folder)
// Links: assessment id → { handle, vault, keyId, publicKey, fileName, state, savedAt }. Handles persist in IndexedDB.
// `state` changed: the file holds a state from elsewhere (`found`), nothing is written until the user decides.
// `state` tooLarge: the import could not read the file again (`limit`), so it keeps its last state.
const WF_LINKS = new Map();
const wfListeners = new Set();
const wfNotify = () => {
  for (const fn of [...wfListeners]) {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  }
};
export const onWorkfileChange = (fn) => {
  wfListeners.add(fn);
  return () => wfListeners.delete(fn);
};
export const workfileLink = (id) => WF_LINKS.get(id) || null;
export const workfileCount = () => WF_LINKS.size;
/** Reload the links (after a shared flow created, opened or removed a working file). */
export const reloadWorkfileLinks = () => loadLinks();
// File handles of linked working files live in the shared handle store
// (portfolio/file-workspace-store.js), which the data deletion clears.

export const workfilesAvailable = true;
const appHandles = () => import('../../portfolio/file-workspace-store.js');
const forgetLink = async (id) =>
  (await releaseFiles()).forgetWorkingFile(id);
async function loadLinks() {
  if (typeof indexedDB === 'undefined' || !workfilesAvailable) return;
  const m = await appHandles();
  const ids = new Set(store.assessments().map((a) => a.id));
  const seen = new Set();
  for (const { projectId, record } of await m.listWorkspaceHandles().catch(() => [])) {
    if (!ids.has(projectId) || !record?.handle) continue;
    seen.add(projectId);
    // The same link keeps a running write and an open question; a new one starts afresh.
    const known = WF_LINKS.get(projectId);
    const link = known?.record.linkedAt === record.linkedAt ? known : {};
    let perm = 'prompt';
    try {
      perm = (await record.handle.queryPermission?.({ mode: 'readwrite' })) || 'prompt';
    } catch {
      /* ignore */
    }
    Object.assign(link, {
      handle: record.handle,
      vault: record.vault ?? record.kind === m.ENCRYPTED_HANDLE_KIND,
      keyId: record.keyId || null,
      publicKey: record.publicKey || null,
      fileName: record.fileName || record.handle.name,
      state: perm !== 'granted' ? 'access' : link.state === 'access' ? 'linked' : link.state || 'linked',
      // The shared link record (kind, private key of a vault): continuous writing uses it as is.
      record,
    });
    WF_LINKS.set(projectId, link);
  }
  // Links the shared modules removed (data deletion, rollback) disappear here as well.
  for (const id of [...WF_LINKS.keys()]) if (!seen.has(id)) WF_LINKS.delete(id);
  wfNotify();
  checkWorkfile();
}
/** Look at once for a newer state of the open assessment's file, before the next input. */
function checkWorkfile() {
  const w = WF_LINKS.get(store.activeId);
  if (w && w.state !== 'access' && !w.pending) void writeWorkfile(store.activeId, { quiet: true });
}

export async function detachWorkfile(id) {
  clearTimeout(WF_LINKS.get(id)?.timer);
  WF_LINKS.delete(id);
  await forgetLink(id);
  wfNotify();
}
/**
 * Bring the file into step with the assessment: 'saved', 'adopted' (a newer state of the file was taken
 * over) or false. `replace`: checksum of the unknown state the user decided to replace.
 */
export function writeWorkfile(id, options) {
  const w = WF_LINKS.get(id);
  const attempt = writeOnce(id, w, options);
  if (w) w.running = Promise.all([w.running, attempt]).then(() => {});
  return attempt;
}
async function writeOnce(id, w, { quiet = false, replace } = {}) {
  const item = store.assessments().find((a) => a.id === id);
  if (!w || !item) return false;
  clearTimeout(w.timer);
  w.pending = false;
  const before = w.state;
  w.state = 'saving';
  if (!quiet) wfNotify();
  let result = false;
  let written = null;
  const slow = setTimeout(() => {
    w.slow = true;
    wfNotify();
  }, WF_SLOW);
  try {
    const perm = (await w.handle.queryPermission?.({ mode: 'readwrite' })) || 'granted';
    if (perm !== 'granted') {
      w.state = 'access';
      wfNotify();
      return false;
    }
    // The shared module writes the package (or the vault with the stored key) and checks it.
    w.rev = store.revision;
    const r = await (await releaseFiles()).writeWorkingFile(id, w.record, { replace });
    written = r?.state;
    if (r?.changed) {
      w.state = 'changed';
      w.found = { hash: r.hash, exportedAt: r.exportedAt };
    } else if (r?.ok) {
      w.state = 'saved';
      if (r.savedAt) w.savedAt = r.savedAt;
      result = r.adopted ? 'adopted' : 'saved';
    } else if (r?.reason === 'size-limit') {
      w.state = 'tooLarge';
      w.limit = r.details;
    } else throw Object.assign(new Error(r?.reason || 'write-failed'), { name: 'WriteFailed' });
  } catch (err) {
    console.warn('[ui-v2] Arbeitsdatei nicht geschrieben:', err);
    w.state =
      err?.name === 'NotAllowedError' || err?.name === 'SecurityError' ? 'access' : 'failed';
  } finally {
    clearTimeout(slow);
  }
  await keepFileStates(id, w, written);
  if (!quiet || w.slow || w.state !== before) {
    w.slow = false;
    wfNotify();
  }
  return result;
}
/**
 * The link notes which state its file holds. A link that is taken back later needs the last one, or the
 * own file would count as changed elsewhere. `written`: state of a write the link did not outlast.
 */
async function keepFileStates(id, w, written) {
  const stored = await (await appHandles()).readWorkspaceHandle(id).catch(() => null);
  if (stored && stored.linkedAt === w.record.linkedAt) w.record = stored;
  else if (written) w.record = { ...w.record, states: [written] };
}
/**
 * Runs `change` ({ ok }), which puts another content into the assessment. The linked working file keeps the
 * content it holds: a write that is due or running finishes, then the link ends before the change begins.
 * It comes back when the change fails.
 */
export async function replaceContent(id, change) {
  const w = WF_LINKS.get(id);
  if (w?.pending) await writeWorkfile(id);
  await w?.running;
  try {
    await detachWorkfile(id);
  } catch (error) {
    // Without a link nothing can reach a file. With one, nothing is replaced while it may come back.
    if (w) {
      WF_LINKS.set(id, w);
      wfNotify();
      return { ok: false, reason: 'working-file-link', error };
    }
  }
  const result = await change();
  if (w && result?.ok === false) await relinkWorkfile(id, w);
  return result;
}
/** Takes a link back that was removed for a step which failed or was undone. */
export async function relinkWorkfile(id, w) {
  const record = { ...w.record, projectId: id };
  WF_LINKS.set(id, { ...w, record, pending: false });
  wfNotify();
  try {
    await (await appHandles()).putWorkspaceHandle(id, record);
  } catch (error) {
    console.warn('[ui-v2] Arbeitsdatei nicht wieder verknüpft:', error);
  }
  // The write that was due when the link was removed.
  if (w.pending) void writeWorkfile(id);
}
/** What a dialog says about the working file before the content of the assessment is replaced. */
export function workfileKeptNote(id = store.activeId) {
  const w = workfileLink(id);
  return w ? statusLine(t('v2.flows.wf.kept', { f: w.fileName })) : null;
}
/** The two ways out of a file with an unknown state. */
function changedFileActions(id) {
  const w = WF_LINKS.get(id);
  const openFile = async () => {
    const r = await (await releaseFiles()).openChangedWorkingFile(id, w.record);
    if (!r?.ok) return;
    closeDialogs();
    go('uebersicht');
  };
  const replaceFile = () =>
    dialog({
      title: t('v2.flows.wf.replaceTitle'),
      body: h('p', {}, t('v2.flows.wf.replaceBody', { f: w.fileName })),
      actions: [
        { label: t('v2.flows.common.cancel') },
        {
          label: t('v2.flows.wf.replaceFile'),
          primary: true,
          run: async () => {
            if ((await writeWorkfile(id, { replace: w.found.hash })) === 'saved')
              toast(fmt(WF.saved, { f: w.fileName }), { kind: 'success' });
          },
        },
      ],
    });
  return [
    h('button', { class: 'btn s pri', type: 'button', onclick: openFile }, t('v2.flows.wf.openFound')),
    h('button', { class: 'btn s', type: 'button', onclick: replaceFile }, t('v2.flows.wf.replaceFile')),
  ];
}
const changedFileText = (w) =>
  t(w.found.exportedAt ? 'v2.flows.wf.changedBody' : 'v2.flows.wf.changedBodyUndated', {
    f: w.fileName,
    d: fmtDate(w.found.exportedAt, { dateStyle: 'medium', timeStyle: 'short' }),
  });
/** Why the file keeps its last state, '' while it is small enough. */
const fileTooLarge = (w) => (w?.state === 'tooLarge' ? fileTooLargeText(w.limit, lang()) : '');
export async function renewWorkfileAccess(id) {
  const w = WF_LINKS.get(id);
  if (!w) return false;
  try {
    const p = await w.handle.requestPermission?.({ mode: 'readwrite' });
    if (p && p !== 'granted') {
      w.state = 'access';
      wfNotify();
      toast(WF.permission, { kind: 'warning', ms: 7000 });
      return false;
    }
  } catch {
    w.state = 'access';
    wfNotify();
    return false;
  }
  return writeWorkfile(id);
}
// Continuous saving: ~1.8 s after the last change of the open assessment.
store.subscribe((e) => {
  if (e.type === 'dataset') setTimeout(checkWorkfile);
  if (e.type !== 'doc' && e.type !== 'save' && e.type !== 'workspace') return;
  const id = store.activeId;
  const w = WF_LINKS.get(id);
  if (!w || w.state === 'access' || w.state === 'changed') return;
  // A save event without a new confirmed revision (for example the save barrier of a write itself)
  // is no change of the assessment.
  if (e.type === 'save' && w.rev !== undefined && w.rev === store.revision) return;
  clearTimeout(w.timer);
  w.pending = true;
  w.timer = setTimeout(() => writeWorkfile(id), WF_DELAY);
});
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', (e) => {
    if ([...WF_LINKS.values()].some((w) => w.pending || w.state === 'saving')) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  // Back in this window, the file may have been continued on another device. An open dialog holds input
  // for the state on screen, so that state stays.
  window.addEventListener('focus', () => {
    if (!document.querySelector('dialog[open]')) checkWorkfile();
  });
  setTimeout(() => {
    releaseFiles().then((m) => {
      m.onWorkingFileLinksChanged(() => loadLinks());
      m.onWorkingFileAdoption(adoptWorkfile);
      loadLinks();
    });
  }, 0);
}

function workfileInfoDialog(vault) {
  dialog({
    title: WF.infoTitle,
    actions: [{ label: WF.ok, primary: true }],
    body: h(
      'div',
      { class: 'stack' },
      [...WF.cards, [...(vault ? WF.vaultCard : WF.openCard), 'neutral']].map(([t, b, k]) =>
        h(
          'div',
          { class: `callout ${k}` },
          icon(k === 'warn' ? 'warn' : 'info', 14),
          h('div', { class: 'stack-s' }, h('b', {}, t), h('span', {}, b)),
        ),
      ),
      h('p', { class: 'faint' }, vault ? WF.footVault : WF.foot),
    ),
  });
}

/** Saves an assessment as working file (vault: with private key) through the shared flow. */
export async function saveWorkfileFor(id, vault = false) {
  const r = await (await releaseFiles()).saveAsWorkingFile(id, { encrypted: vault });
  await loadLinks();
  return r;
}

/** Link dialog for the open assessment (status center, portfolio „Arbeitsdatei speichern unter …“). */
export function linkWorkfileDialog(id = store.activeId, vault = false, onDone) {
  const item = store.assessments().find((a) => a.id === id);
  if (!hasFileAccess()) {
    dialog({
      title: vault ? WF.saveEncTitle : WF.saveTitle,
      body: h('div', { class: 'callout warn' }, icon('warn', 14), h('span', {}, WF.browser)),
    });
    return;
  }
  dialog({
    title: vault ? WF.saveEncTitle : WF.saveTitle,
    sub: item?.name,
    body: h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'callout neutral' },
        icon('info', 14),
        h('span', {}, (vault ? WF.vaultCard : WF.openCard)[1]),
      ),
      h('p', { class: 'faint' }, vault ? WF.footVault : WF.foot),
      vault ? h('p', { class: 'faint' }, t('v2.flows.wf.keyDownload')) : null,
    ),
    actions: [
      { label: t('v2.flows.common.cancel') },
      {
        label: vault ? WF.newVault : WF.choose,
        primary: true,
        run: () => {
          // The shared flow picks the location(s), writes, checks and links the file and reports it.
          saveWorkfileFor(id, vault).then(() => onDone?.());
        },
      },
    ],
  });
}

export function workfileSection() {
  // No section when the build offers no working files.
  if (!workfilesAvailable) return null;
  const wrap = h('section', { class: 'flow-wf stack-s' });
  const off = onWorkfileChange(() => {
    if (!wrap.isConnected) {
      off();
      return;
    }
    draw();
  });
  function draw() {
    const id = store.activeId;
    const w = workfileLink(id);
    const state = w ? w.state : 'unlinked';
    const f = w?.fileName || workingFileName(slug(sysName()) || 'assessment', 'file', lang());
    const text = {
      unlinked: t('v2.flows.wf.stateUnlinked'),
      linked: fmt(WF.connected, { f }),
      saving: fmt(WF.saving, { f }),
      saved: fmt(WF.saved, { f }),
      access: fmt(WF.access, { f }),
      failed: fmt(WF.failed, { f }),
      tooLarge: t('v2.flows.wf.tooLarge', { f }),
      changed: fmt(WF.changed, { f }),
    }[state];
    const dot = {
      unlinked: 'off',
      linked: '',
      saving: 'saving',
      saved: '',
      access: 'error',
      failed: 'error',
      tooLarge: 'error',
      changed: 'error',
    }[state];
    const linked = state !== 'unlinked';
    fill(
      wrap,
      h('h4', {}, t('v2.flows.wf.sectionTitle')),
      !hasFileAccess()
        ? h('div', { class: 'callout warn' }, icon('warn', 14), h('span', {}, WF.browser))
        : null,
      h(
        'div',
        { class: 'flow-wf-bar', 'aria-live': 'polite' },
        h('strong', {}, WF.label),
        h('span', { class: `dot ${dot}` }),
        h(
          'span',
          { class: 'grow' },
          text,
          w?.savedAt && state === 'saved'
            ? h('span', { class: 'faint' }, `, ${fmtDate(w.savedAt, { timeStyle: 'medium' })}`)
            : null,
        ),
        linked && w && state !== 'changed'
          ? h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                disabled: state === 'saving' ? true : null,
                onclick: () => writeWorkfile(id),
              },
              WF.saveNow,
            )
          : null,
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            'data-probe': '',
            onclick: () => workfileInfoDialog(!!w?.vault),
          },
          WF.info,
        ),
        state === 'access' && w
          ? h(
              'button',
              { class: 'btn s pri', type: 'button', onclick: () => renewWorkfileAccess(id) },
              WF.renew,
            )
          : null,
      ),
      h(
        'p',
        { class: 'faint' },
        state === 'changed'
          ? changedFileText(w)
          : fileTooLarge(w) ||
              t('v2.flows.wf.autosaveHint', {
                seconds: (WF_DELAY / 1000).toLocaleString(locale()),
              }),
      ),
      state === 'changed' ? h('div', { class: 'row' }, changedFileActions(id)) : null,
      w
        ? h(
            'div',
            { class: 'row' },
            h(
              'button',
              { class: 'btn s ghost', type: 'button', onclick: () => detachWorkfile(id) },
              t('v2.flows.wf.unlink'),
            ),
            w.vault ? h('span', { class: 'pill neutral' }, t('v2.flows.wf.vaultPill')) : null,
          )
        : h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                'data-probe': '',
                disabled: hasFileAccess() ? null : true,
                onclick: () => linkWorkfileDialog(id, false),
              },
              icon('folder', 12),
              WF.choose,
            ),
            h(
                'button',
                {
                  class: 'btn s',
                  type: 'button',
                  'data-probe': '',
                  disabled: hasFileAccess() ? null : true,
                  onclick: () => linkWorkfileDialog(id, true),
                },
                icon('shield', 12),
                WF.newVault,
              ),
          ),
      h('p', { class: 'faint' }, t('v2.flows.wf.leaveHint')),
    );
  }
  draw();
  return wrap;
}

const levelLabel = (l) => D(`errLog.level.${l}`);
function logText() {
  return errLog
    .map(
      (e) =>
        `[${levelLabel(e.level)}] ${e.at} ${e.message}${e.count > 1 ? ` (×${e.count})` : ''}${e.detail ? `\n${e.detail}` : ''}${e.stack ? `\n${e.stack}` : ''}`,
    )
    .join('\n\n');
}

export function errorLogDialog(onChange) {
  if (!errLog.length) {
    toast(D('errLog.emptyToast'));
    return;
  }
  const list = h('div', { class: 'stack-s' });
  const draw = () =>
    fill(
      list,
      ['error', 'warn', 'info'].map((lv) => {
        const rows = errLog.filter((e) => e.level === lv);
        if (!rows.length) return null;
        return h(
          'section',
          { class: 'stack-s' },
          h(
            'h4',
            {},
            `${lv === 'error' ? D('errLog.errors') : lv === 'warn' ? D('errLog.warnings') : levelLabel('info')} (${rows.length})`,
          ),
          rows.map((e) =>
            h(
              'div',
              { class: `flow-log ${lv}` },
              h(
                'div',
                { class: 'row-nw' },
                h(
                  'span',
                  { class: `pill ${lv === 'error' ? 'bad' : lv === 'warn' ? 'warn' : 'info'}` },
                  levelLabel(lv),
                ),
                h('b', { class: 'grow' }, e.message),
                e.count > 1
                  ? h(
                      'span',
                      { class: 'chip', 'aria-label': D('errLog.occurrencesAria', { n: e.count }) },
                      `×${e.count}`,
                    )
                  : null,
                h('span', { class: 'faint num' }, fmtDate(e.at, { timeStyle: 'medium' })),
              ),
              e.detail ? h('p', { class: 'muted' }, e.detail) : null,
              e.source ? h('p', { class: 'faint' }, e.source) : null,
              e.stack
                ? h(
                    'details',
                    { class: 'disc' },
                    h('summary', {}, D('errLog.stackTrace')),
                    h('pre', { class: 'disc-b flow-pre' }, e.stack),
                  )
                : null,
            ),
          ),
        );
      }),
    );
  draw();
  const d = dialog({
    title: D('errLog.title'),
    wide: true,
    body: list,
    actions: [
      {
        label: D('errLog.copy'),
        close: false,
        run: ({ dlg }) => {
          const btn = [...dlg.querySelectorAll('.dlg-f .btn')][0];
          const done = (ok) => {
            btn.textContent = D(ok ? 'errLog.copied' : 'errLog.copyError');
            setTimeout(() => {
              btn.textContent = D('errLog.copy');
            }, 1600);
          };
          (navigator.clipboard?.writeText(logText()) || Promise.reject()).then(
            () => done(true),
            () => done(false),
          );
        },
      },
      {
        label: D('errLog.clear'),
        run: () => {
          clearErrorLog();
          onChange?.();
        },
      },
      { label: D('errLog.close'), primary: true },
    ],
  });
  return d;
}

export function errorLogSection() {
  const wrap = h('section', { class: 'stack-s flow-errlog' });
  const draw = () => {
    const n = (lv) => errLog.filter((e) => e.level === lv).reduce((a, e) => a + e.count, 0);
    // Nothing logged: one calm line instead of an empty log with a zero counter.
    if (!errLog.length) {
      fill(
        wrap,
        h('h4', {}, D('errLog.title').replace(/^riskfant\s*/, '')),
        h('p', { class: 'faint' }, t('v2.flows.errlog.none')),
      );
      return;
    }
    fill(
      wrap,
      h(
        'div',
        { class: 'row-nw' },
        h(
          'h4',
          { class: 'grow' },
          D('errLog.title').replace(/^riskfant\s*/, ''),
        ),
        h(
          'button',
          {
            class: `btn s${errLog.length ? ' danger' : ''}`,
            type: 'button',
            'data-probe': '',
            title: D('errLog.buttonTitle'),
            onclick: () => errorLogDialog(draw),
          },
          icon('warn', 12),
          `${D('errLog.buttonLabel')} (${errLog.length})`,
        ),
      ),
      // One count per level that occurred ("2 Fehler, 1 Warnung"); the button above already shows
      // the total, so zero counts are left out.
      h(
        'div',
        { class: 'row' },
        ['error', 'warn', 'info']
          .filter((lv) => n(lv))
          .map((lv) =>
            h(
              'span',
              { class: `pill ${lv === 'error' ? 'bad' : lv === 'warn' ? 'warn' : 'info'}` },
              t(`v2.flows.errlog.count.${lv}.${n(lv) === 1 ? 'one' : 'other'}`, { n: n(lv) }),
            ),
          ),
        h('span', { class: 'grow' }),
        errLog.length
          ? h(
              'button',
              {
                class: 'btn s ghost',
                type: 'button',
                onclick: () => {
                  errLog.length = 0;
                  draw();
                },
              },
              D('errLog.clear'),
            )
          : null,
      ),
      errLog.length ? null : h('p', { class: 'faint' }, t('v2.flows.errlog.none')),
    );
  };
  draw();
  return wrap;
}

// The shared sentence speaks of several assessments; with one assessment it reads in the singular.
const reminderNeverText = () =>
  store.assessments().length === 1 ? t('v2.flows.backup.reminderNeverOne') : SG.reminderNever;

// ── 6. Backup reminder „Sicherung empfohlen“ (full backup) ─────────────────
// Facts from the reminder state the app keeps across sessions (core/backup-reminder.js); its timed
// notice is presented by lib/release-safeguard.js. A change of this page counts at once, before the
// runtime records it.
let reminderLaterAt = null;
let reminderScope = null;
let backedUpRevision = 0;
export function backupReminder(onChange) {
  const wrap = h('div', { class: 'stack-s' });
  // Result of a full backup that does not hold every assessment; it stays visible.
  let incompleteBackup = '';
  if (!reminderScope)
    import('../../core/persistence/full-backup.js')
      .then((m) => m.ownReminderScopeKey())
      .then((key) => {
        reminderScope = key;
        if (key) draw();
      });
  const draw = () => {
    const m = workspaceMeta();
    const state = readBackupReminderState(reminderScope);
    const last = state.lastBackupAt
      ? new Date(state.lastBackupAt).toISOString()
      : m.lastFullBackupAt;
    const changed = last && (state.dirtySince !== null || store.revision > backedUpRevision);
    // A fresh workspace without any entry has nothing to back up; the recommendation starts
    // with the first work entered (portfolio-status.js hasEnteredWork).
    const pristine = !last && nothingEntered(store.assessments());
    const due = (!last || changed) && !reminderLaterAt && !pristine;
    // One notice with its button: "no project file yet" stands as a value in the list above, not as
    // a second warning box.
    fill(
      wrap,
      h(
        'div',
        {
          class: `callout ${due ? 'warn' : last && !changed ? 'ok' : 'neutral'} flow-remind`,
          role: 'status',
          'aria-live': 'polite',
        },
        icon(due ? 'warn' : last && !changed ? 'check' : 'clock', 14),
        h(
          'div',
          { class: 'stack-s grow' },
          h('b', {}, pristine ? t('v2.flows.backup.nothingYetTitle') : SG.reminderTitle),
          h(
            'span',
            {},
            pristine
              ? t('v2.flows.backup.nothingYetText')
              : due
                ? last
                  ? SG.reminderChanges
                  : reminderNeverText()
                : reminderLaterAt
                  ? t('v2.flows.reminder.postponed', {
                      time: fmtDate(reminderLaterAt, { timeStyle: 'short' }),
                      rest: SG.reminderStaysActive,
                    })
                  : t('v2.flows.reminder.lastBackup', {
                      date: fmtDate(last, { dateStyle: 'medium', timeStyle: 'short' }),
                      file: m.lastFullBackupFile ? `, ${m.lastFullBackupFile}` : '',
                    }),
          ),
          incompleteBackup ? h('span', {}, incompleteBackup) : null,
          h(
            'div',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn s pri',
                type: 'button',
                onclick: async () => {
                  const r = await downloadFullBackup();
                  reminderLaterAt = null;
                  incompleteBackup = r.ok && !r.complete ? r.message : '';
                  draw();
                  onChange?.();
                  if (incompleteBackup) return;
                  if (r.ok) toast(r.message, { kind: 'success', ms: 6000 });
                  else toast(SG.fullBackupFailed, { kind: 'error' });
                },
              },
              icon('download', 12),
              SG.reminderAction,
            ),
            due
              ? h(
                  'button',
                  {
                    class: 'btn s',
                    type: 'button',
                    onclick: () => {
                      reminderLaterAt = new Date().toISOString();
                      draw();
                      toast(SG.reminderStaysActive);
                    },
                  },
                  SG.reminderLater,
                )
              : reminderLaterAt
                ? h(
                    'button',
                    {
                      class: 'btn s ghost',
                      type: 'button',
                      onclick: () => {
                        reminderLaterAt = null;
                        draw();
                      },
                    },
                    t('v2.flows.reminder.showAgain'),
                  )
                : null,
            null,
          ),
        ),
      ),
    );
  };
  draw();
  return wrap;
}

// ── 7. Storage banner on a storage error (store.storageOk === false) ──────
function syncSaveBanner() {
  const host = document.querySelector('.content');
  const cur = document.querySelector('.save-banner[data-real]');
  if (store.storageOk) {
    if (cur) {
      cur.remove();
      toast(t('storageBudget.retrySucceeded'), { kind: 'success' });
    }
    return;
  }
  if (cur || !host) return;
  const b = h(
    'div',
    { class: 'save-banner', role: 'alert', 'data-real': '' },
    icon('warn', 16),
    h(
      'span',
      { class: 'grow' },
      h('b', {}, t('storageBudget.bannerTitle'), ' '),
      t('storageBudget.bannerGenericBody'),
      ' ',
      t('storageBudget.bannerWarning'),
    ),
    h(
      'button',
      {
        class: 'btn s',
        type: 'button',
        onclick: () => {
          store.markSaved();
          if (store.storageOk) syncSaveBanner();
          else toast(t('storageBudget.retryGenericStillFailing'), { kind: 'error', ms: 7000 });
        },
      },
      t('storageBudget.retryAction'),
    ),
    h(
      'button',
      { class: 'btn s', type: 'button', onclick: () => exportProjectFile() },
      t('storageBudget.emergencyExportAction'),
    ),
  );
  host.prepend(b);
}
store.subscribe((e) => {
  if (e.type === 'save' || e.type === 'dataset' || e.type === 'workspace')
    setTimeout(syncSaveBanner);
});
if (typeof window !== 'undefined') setTimeout(syncSaveBanner, 0);

// Banner while the linked working file of the open assessment is not written: the browser asks for the
// access again after a reload, or a write failed. It stays until the file is written or unlinked.
function syncWorkfileBanner() {
  const host = document.querySelector('.content');
  const cur = document.querySelector('.save-banner[data-workfile]');
  const id = store.activeId;
  const w = workfileLink(id);
  const kind = w?.slow ? 'slow' : w?.state;
  const shown = ['access', 'failed', 'tooLarge', 'changed', 'slow'].includes(kind);
  const key = shown ? `${id}:${kind}` : '';
  // A running attempt keeps the notice until its result is known.
  if (cur && !key && w?.state === 'saving' && cur.dataset.workfile.startsWith(`${id}:`)) return;
  if (cur?.dataset.workfile === key) return;
  cur?.remove();
  if (!key || !host) return;
  const b = h(
    'div',
    { class: 'save-banner reminder', role: 'alert', 'data-workfile': key },
    icon('warn', 16),
    h(
      'span',
      { class: 'grow' },
      h('b', {}, t(kind === 'changed' ? 'v2.flows.wf.changedTitle' : 'v2.flows.wf.staleTitle'), ' '),
      kind === 'changed'
        ? changedFileText(w)
        : fileTooLarge(w) ||
          t(
            {
              access: 'v2.flows.wf.staleAccess',
              failed: 'v2.flows.wf.staleFailed',
              slow: 'v2.flows.wf.staleSlow',
            }[kind],
            { f: w.fileName },
          ),
    ),
    kind === 'tooLarge'
      ? h('button', { class: 'btn s pri', type: 'button', onclick: backUpNow }, SG.reminderAction)
      : null,
    kind === 'changed'
      ? changedFileActions(id)
      : kind === 'slow' || kind === 'tooLarge'
        ? null
        : h(
            'button',
            {
              class: 'btn s pri',
              type: 'button',
              onclick: async () => {
                // A newer state that was taken over has its own message.
                if ((await renewWorkfileAccess(id)) === 'saved')
                  toast(fmt(WF.saved, { f: w.fileName }), { kind: 'success' });
              },
            },
            WF.renew,
          ),
  );
  host.prepend(b);
}
onWorkfileChange(syncWorkfileBanner);
store.subscribe((e) => {
  if (e.type === 'dataset' || e.type === 'workspace') setTimeout(syncWorkfileBanner);
});
