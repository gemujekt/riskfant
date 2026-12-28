// Opening from the start view: an example or a file of the user. Every file runs through the same check
// and the same dialogs as in the project menu; this module only finds the right one and hands the file
// over. The empty assessment the start view belongs to does not stay behind in the portfolio.
import {
  combinedImportDialog,
  commitProjectImport,
  dropAssessmentMeta,
  prepareFromText,
  projectImportDialog,
  restoreDialog,
  workfileLink,
} from '../../shell/flows.js';
import { packageImport } from '../../views/portfolio.js';
import * as proposals from '../vorschlaege/index.js';
import { importErrorMessage } from '../../../core/import/import-error-taxonomy.js';
import { store } from '../../lib/store.js';
import { lang } from '../../lib/lang.js';
import { t } from '../../lib/rkf.js';
import { exampleText } from './examples.js';
import { START_FILE_MAX_BYTES, recognizeFile } from './recognize.js';
import { isUntouchedAssessment } from './untouched.js';

const tr = (key, fallback, values) => {
  const text = t(key, values || {});
  return text === key ? fallback : text;
};

/** Id of the open assessment when it may be given up for another one, otherwise null. */
async function untouchedId() {
  const { activeId } = store;
  const item = store.assessments().find((a) => a.id === activeId);
  return !workfileLink(activeId) && (await isUntouchedAssessment(item)) ? activeId : null;
}
/** Removes the assessment untouchedId() named, once another one is open and everything is stored. */
async function dropUntouched(id) {
  if (!id || id === store.activeId || !(await store.confirmed())) return;
  if (!(await isUntouchedAssessment(store.assessments().find((a) => a.id === id)))) return;
  if (id === store.activeId) return;
  store.deleteAssessment(id, { untouched: true });
  dropAssessmentMeta(id);
}

/** When `dialog` leads to another assessment, the untouched one it was opened from is given up. */
function replaceWhenOpened({ el }, id) {
  const { activeId } = store;
  const before = store.assessments().length;
  const stop = store.subscribe((e) => {
    if (e.type !== 'dataset') return;
    if (store.activeId !== activeId) void dropUntouched(id);
    stop();
  });
  // Closed without a new assessment: nothing is replaced later either.
  el.addEventListener('close', () => {
    if (store.assessments().length <= before) stop();
  });
}

const DIALOGS = {
  project: (file) => projectImportDialog({ file }),
  package: (file, ctx) => packageImport(ctx, { file }),
  combined: (file) => combinedImportDialog({ file }),
  restore: (file) => restoreDialog({ file }),
  proposals: (file) => proposals.aiProposalsImportDialog({ file }),
};

/** Why a file does not open here, as a sentence with the next step. */
function refusal({ reason, kind }) {
  return reason === 'elsewhere'
    ? importErrorMessage('wrong-format', { kind }, tr, { prefix: false })
    : t(`v2.start.file.${reason}`, { mb: START_FILE_MAX_BYTES / 1048576 });
}

/**
 * Recognizes the chosen or dropped files and opens the dialog for it.
 * @returns {Promise<string>} '' when a dialog opened, otherwise the explanation
 */
export async function openFiles(files, ctx) {
  if (files.length > 1) return t('v2.start.file.several');
  const [file] = files;
  const text = file.size > START_FILE_MAX_BYTES ? null : await file.text().catch(() => null);
  const found = recognizeFile({
    name: file.name,
    size: file.size,
    text,
    proposalsAvailable: proposals.aiProposalsAvailable(),
  });
  if (!found.opens) return refusal(found);
  const id = await untouchedId();
  replaceWhenOpened(DIALOGS[found.opens](file, ctx), id);
  return '';
}

/**
 * Opens a fictional example in the interface language as an assessment of its own.
 * @returns {Promise<{ ok: boolean, name?: string, message?: string }>}
 */
export async function openExample(id) {
  try {
    const from = await untouchedId();
    const out = await prepareFromText(await exampleText(id, lang()));
    if (!out.ok)
      return {
        ok: false,
        message: importErrorMessage(out.code, out.params || {}, tr, {
          prefix: false,
          routeHint: false,
        }),
      };
    const { name } = out.prepared.file.project;
    const res = await commitProjectImport(out.prepared, {
      asNew: true,
      name: `${t('v2.views.overview.fictionalDemo')}, ${name}`,
      meta: {},
    });
    if (!res.ok) {
      const reason = res.error?.message === 'open-failed' ? 'failed' : 'notStored';
      return { ok: false, message: t(`v2.start.example.${reason}`) };
    }
    await dropUntouched(from);
    return { ok: true, name };
  } catch (error) {
    console.warn('[ui-v2/start] example not opened:', error);
    return { ok: false, message: t('v2.start.example.failed') };
  }
}
