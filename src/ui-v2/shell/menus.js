import * as __rkfAi from '../modules/vorschlaege/index.js';
// Project menu, status centre, language switch and quick search of the header bar.
import { h, icon, fill, fmtDate } from '../lib/dom.js';
import { emptyDoc, store } from '../lib/store.js';
import { registry } from '../lib/registry.js';
import { toast, dialog, popover, closePopover, confirmDialog, go, goWhenOpen } from './services.js';
import {
  restoreDialog,
  projectImportDialog,
  combinedImportDialog,
  packageDialog,
  workfileSection,
  errorLogSection,
  backupReminder,
  exportProjectFile,
  replaceContent,
  workfileKeptNote,
  combinedState,
  downloadText,
  uniqueAssessmentName,
  dropAssessmentMeta,
} from './flows.js';
import { openHelpHub, openLegalHub, licenseNoticeDialog, deletionDialog } from './hubs.js';
import { STORAGE_SAFEGUARD_COPY } from '../lib/safeguard-copy.js';
import { lang, locale, pick, switchLanguage } from '../lib/lang.js';
import { t } from '../lib/rkf.js';
import { navGroupLabel, navGroupOrder } from './shell.js';
import { displayAssessmentName } from '../lib/assessment-name.js';
import { ensureDocExportIdentity } from '../lib/export-identity.js';
import { versionFileName } from '../lib/version-file-name.js';
import {
  captureVersionBaseline,
  baselineName,
  isBaselineOfVersion,
} from '../lib/version-baseline.js';
import * as CMP from '../../../packages/domain-core/dist/compare/index.js';
import { compareCtx, currentBaselineCatalog } from '../modules/risiko/vergleich.js';
import { modelStamp } from '../modules/risiko/model.js';
import { hasUnsavedInput, leaveWithoutQuestion } from './unsaved.js';
import { firstView, isEmptyAssessment } from '../modules/start/rules.js';
import { isUntouchedAssessment } from '../modules/start/untouched.js';
export { openHelpHub, openLegalHub, licenseNoticeDialog };

// Storage safeguard copy in the interface language (filled before the shell mounts).
const sg = () => pick(STORAGE_SAFEGUARD_COPY);
const item = (label, { ic, run, danger, sub, checked, off } = {}) => {
  return h(
    'button',
    {
      class: `menu-i${danger ? ' danger' : ''}${off ? ' locked' : ''}`,
      type: 'button',
      role: checked == null ? 'menuitem' : 'menuitemradio',
      'aria-checked': checked == null ? null : String(checked),
      'aria-disabled': off ? 'true' : null,
      'data-probe': '',
      onclick: () => {
        if (off) return;
        closePopover();
        run?.();
      },
    },
    ic ? icon(ic, 15) : h('span', { css: { width: '15px' } }),
    h('span', { class: 'grow' }, h('span', {}, label), sub ? h('small', {}, sub) : null),
  );
};
const sep = (label) => h('div', { class: 'menu-sep' }, label || '');
const closeAll = () =>
  document.querySelectorAll('dialog[open]').forEach((d) => {
    d.close();
    d.remove();
  });

export function openProjectMenu(anchor, ctx, direct) {
  // Entries about the open assessment need one.
  const open = store.activeId !== null;
  if (direct === 'version') return open ? versionDialog() : undefined;
  const doc = store.doc;
  popover(
    anchor,
    h(
      'div',
      { class: 'menu', role: 'menu', 'aria-label': t('v2.shell.top.project') },
      open && sep(t('v2.shell.project.sectionWork')),
      open && item(t('v2.shell.project.saveVersion'), {
        ic: 'save',
        run: versionDialog,
        sub: t('v2.shell.project.current', { version: doc.versioning?.current || 'v1.0' }),
      }),
      open && item(t('v2.shell.project.history'), {
        ic: 'history',
        run: historyDialog,
        // Without saving versions an empty history is a dead end; versions from an imported file still show.
        sub: historyCount((doc.versioning?.history || []).length),
      }),
      open && item(t('v2.shell.project.newAnalysis'), {
        ic: 'plus',
        run: newAnalysisFlow,
      }),
      sep(t('v2.shell.project.sectionImport')),
      item(t('v2.shell.project.importProjectFile'), {
        ic: 'upload',
        run: () => projectImportDialog(),
      }),
      open && item(t('v2.ai.menu'), {
        ic: 'upload',
        run: () => __rkfAi.aiProposalsImportDialog(),
        off: !__rkfAi.aiProposalsAvailable(),
        sub: t(__rkfAi.aiProposalsAvailable() ? 'v2.ai.menuSub' : 'v2.ai.menuOtherModel'),
      }),
      open && item(t('v2.ai.guide.menu'), {
        ic: 'help',
        run: () => __rkfAi.aiMcpGuide(),
        sub: t('v2.ai.guide.menuSub'),
      }),
      open && item(t('v2.shell.project.importCombined'), {
        ic: 'upload',
        run: combinedImportDialog,
      }),
      sep(t('v2.shell.project.sectionBackup')),
      item(t('v2.shell.project.backupRestore'), {
        ic: 'db',
        run: restoreDialog,
      }),
      open && item(
        sg().entryAction
          ? t('v2.shell.project.entryWithFullBackup', { action: sg().entryAction })
          : t('v2.shell.project.storageStatusFullBackup'),
        {
          ic: 'db',
          run: () => openStatusCenter(null, true),
        },
      ),
      open && item(t('v2.shell.project.exportProjectFile'), {
        ic: 'download',
        run: () => exportProjectFile(),
      }),
      open && item(t('v2.shell.project.exportPackage'), {
        ic: 'download',
        run: () => packageDialog(),
      }),
      open && registry.projectActions.map((a) => item(a.label, a)),
      sep(t('v2.shell.project.sectionPrivacy')),
      item(t('dataDeletion.title'), {
        ic: 'eye',
        run: () => deletionDialog(),
      }),
      open && item(t('v2.shell.project.clearAutosave'), {
        ic: 'x',
        danger: true,
        run: clearAutosaveFlow,
      }),
    ),
    { width: 360 },
  );
}

const historyCount = (n) =>
  t(n === 1 ? 'v2.shell.project.historyEntriesOne' : 'v2.shell.project.historyEntriesOther', { n });

function versionDialog() {
  const cur = store.get('versioning.current', 'v1.0');
  const [maj, min] = cur.replace('v', '').split('.').map(Number);
  const next = `v${maj || 1}.${(min || 0) + 1}`;
  // Shown as "Version 1.6", never "Version v1.6".
  const label = next.replace(/^v/, '');
  let note = '';
  // The state of the saved version becomes the comparison baseline (one baseline per
  // assessment). When one exists, the dialog says that it is replaced; the option can be cleared.
  const previousBaseline = store.get('compare.baselineData');
  const offerBaseline = Object.keys(store.get('assessments', {}) || {}).length > 0;
  let asBaseline = offerBaseline;
  dialog({
    title: t('v2.shell.version.saveTitle', { version: label }),
    sub: t('v2.shell.version.currentState', { version: cur }),
    body: h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'req', for: 'vnote' }, t('versioning.changelogNote')),
        h('textarea', {
          id: 'vnote',
          class: 'input',
          placeholder: t('versioning.changelogPlh'),
          oninput: (e) => {
            note = e.target.value;
          },
        }),
      ),
      h('p', { class: 'muted' }, t('v2.shell.version.bumpWithFile', { version: next })),
      offerBaseline
        ? h(
            'label',
            { class: 'check', 'data-version-baseline': '' },
            h('input', {
              type: 'checkbox',
              checked: true,
              onchange: (e) => {
                asBaseline = e.target.checked;
              },
            }),
            h(
              'span',
              {},
              previousBaseline
                ? t('v2.shell.version.baselineReplace', {
                    version: next,
                    previous: baselineName(previousBaseline),
                  })
                : t('v2.shell.version.baselineKeep', { version: next }),
            ),
          )
        : null,
    ),
    actions: [
      { label: t('v2.shell.common.cancel') },
      {
        label: t('v2.shell.version.saveButton', { version: label }),
        primary: true,
        run: () => {
          if (!note.trim()) {
            toast(t('v2.shell.version.noteRequired'), { kind: 'warning' });
            return false;
          }
          store.update('versioning', (v) => {
            v = v || { major: 1, minor: 0, history: [] };
            v.history = Array.isArray(v.history) ? v.history : [];
            v.major = v.major || maj || 1;
            v.minor = (min || 0) + 1;
            v.current = next;
            v.history.push({ num: next, date: new Date().toISOString(), note: note.trim() });
            return v;
          });
          store.set('docVersion', next);
          let baselineFailed = false;
          if (asBaseline) {
            const entry = (store.get('versioning.history', []) || []).at(-1) || {};
            const captured = captureVersionBaseline({
              doc: store.doc,
              catalog: currentBaselineCatalog(),
              version: next,
              dateText: fmtDate(entry.date || new Date().toISOString()),
              riskModel: modelStamp(),
              sourceName: t('v2.shell.version.baselineSource', { version: next }),
              validate: (value) => CMP.validateBaselineImport(compareCtx(), value),
            });
            if (captured.ok)
              store.set('compare', {
                ...(store.get('compare') || {}),
                baselineData: captured.baselineData,
              });
            else baselineFailed = true;
          }
          // One naming scheme with the other exports: brand, system, label, timestamp, id.
          const filename = versionFileName(
            next,
            ensureDocExportIdentity(store.doc, (uid) =>
              store.set('project.assessmentUid', uid, { silent: true }),
            ),
          );
          downloadText(JSON.stringify(combinedState(), null, 2), filename);
          toast(t('v2.shell.version.savedWithFile', { version: label, filename }), {
            saved: true,
            kind: 'success',
          });
          if (baselineFailed)
            toast(t('v2.shell.version.baselineFailed', { version: label }), {
              kind: 'warning',
              ms: 8000,
            });
        },
      },
    ],
  });
}

function historyDialog() {
  const hist = [...(store.get('versioning.history', []) || [])].reverse();
  const current = store.get('versioning.current', 'v1.0');
  const baseline = store.get('compare.baselineData');
  // Later entries can carry the number of the version they were made in: the newest one names the current
  // version, the oldest one the version that was saved.
  const newest = hist.findIndex((v) => (v.num || v.version) === current);
  const saved = hist.findLastIndex((v) => isBaselineOfVersion(baseline, v.num || v.version));
  dialog({
    title: t('v2.shell.project.history'),
    sub: t('v2.shell.history.sub', {
      title: docTitle(),
      version: store.get('versioning.current', 'v1.0'),
    }),
    // Wide only for the table; the empty notice fits the normal dialog width.
    wide: hist.length > 0,
    body: hist.length
      ? h(
          'div',
          { class: 'stack' },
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
                  h('th', {}, t('v2.shell.history.colVersion')),
                  h('th', {}, t('v2.shell.history.colDate')),
                  h('th', {}, t('v2.shell.history.colNote')),
                  h('th', {}, h('span', { class: 'sr-only' }, t('v2.shell.history.colActions'))),
                ),
              ),
              h(
                'tbody',
                {},
                hist.map((v, i) =>
                  h(
                    'tr',
                    {},
                    h('td', { class: 'num' }, v.num || v.version),
                    h(
                      'td',
                      { class: 'num' },
                      fmtDate(v.date, { dateStyle: 'medium', timeStyle: 'short' }),
                    ),
                    h('td', {}, v.note || t('v2.shell.history.noNote')),
                    h(
                      'td',
                      {},
                      // The current version is marked in its own row. The version whose
                      // state is the comparison baseline says so and opens the comparison;
                      // older ones lead there too (their state comes from a file).
                      h(
                        'div',
                        { class: 'row' },
                        i === newest
                          ? h(
                              'span',
                              { class: 'pill accent', 'data-current-version': '' },
                              t('v2.shell.history.current'),
                            )
                          : null,
                        i === saved
                          ? h(
                              'span',
                              { class: 'pill neutral', 'data-baseline-version': '' },
                              t('v2.shell.history.isBaseline'),
                            )
                          : null,
                        (v.num || v.version) !== current || i === saved
                          ? h(
                              'button',
                              {
                                class: 'btn s',
                                type: 'button',
                                onclick: () => {
                                  closeAll();
                                  go('risiko/vergleich');
                                },
                              },
                              t('v2.shell.history.useAsBaseline'),
                            )
                          : null,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
          // A version entry holds number, date and note, no assessment state. Said in the
          // dialog itself, where the button leads to the comparison, not in a hover text.
          hist.some((v) => (v.num || v.version) !== current)
            ? h(
                'p',
                { class: 'muted', 'data-version-baseline-note': '' },
                t('v2.risiko.cmp.noSnapshotInVersion'),
              )
            : null,
        )
      : h(
          'div',
          { class: 'empty' },
          h('h3', {}, t('v2.shell.history.emptyTitle')),
          h('p', {}, t('v2.shell.history.emptyText')),
        ),
  });
}

const docTitle = () => {
  const d = store.doc;
  return displayAssessmentName(
    String(d.system?.name || d.project?.name || t('v2.shell.common.newAssessment')),
  );
};

/** New analysis: without portfolio the open assessment is emptied; with portfolio a new, empty assessment is created. */
async function newAnalysisFlow() {
  // The open assessment is still untouched: it is the new one, a second would only be left over.
  if (await isUntouchedAssessment(store.assessments().find((a) => a.active))) {
    go('start');
    return;
  }
  // The only backup of this flow is the project file of the first step;
  // nothing is saved automatically.
  const step1 = () =>
    dialog({
      title: t('v2.shell.newAnalysis.keepTitle'),
      body: h('p', {}, t('v2.shell.newAnalysis.keepPortfolio', { title: docTitle() })),
      actions: [
        { label: t('v2.shell.common.cancel') },
        { label: t('v2.shell.newAnalysis.continueWithoutBackup'), run: () => setTimeout(step2) },
        {
          label: t('v2.shell.newAnalysis.saveAndContinue'),
          primary: true,
          run: () => {
            exportProjectFile().then((r) => {
              if (r.ok) setTimeout(step2);
            });
          },
        },
      ],
    });
  // One dialog with everything the new assessment needs. The catalog is a question only when the
  // open assessment uses its own one; otherwise both answers would lead to the standard catalog.
  const step2 = () => {
    const own = store.get('threatCatalog') || store.get('baseCatalog');
    const field = h('input', {
      id: 'new-analysis-name',
      class: 'input',
      value: uniqueAssessmentName(t('v2.shell.common.newAssessment')),
    });
    const start = (keepCatalog) => () => {
      const doc = emptyDoc();
      if (keepCatalog)
        for (const key of ['threatCatalog', 'baseCatalog'])
          if (store.get(key)) doc[key] = store.get(key);
      const name = field.value.trim();
      const id = store.createAssessment({
        name: uniqueAssessmentName(name || t('v2.shell.common.newAssessment')),
        doc: keepCatalog ? doc : null,
        open: true,
        empty: true,
      });
      void goWhenOpen(
        store.created(id).then((r) => r.ok && store.openAssessmentNow(id)),
        firstView(name),
      );
      toast(t('v2.shell.newAnalysis.createdPortfolio'), { saved: true, kind: 'success' });
    };
    dialog({
      title: t('v2.shell.newAnalysis.startTitle'),
      body: h(
        'div',
        { class: 'stack' },
        h('p', {}, t('v2.shell.newAnalysis.startPortfolioText')),
        h(
          'div',
          { class: 'field' },
          h('label', { for: 'new-analysis-name' }, t('v2.shell.newAnalysis.name')),
          field,
        ),
        own ? h('p', {}, t('v2.shell.newAnalysis.ownCatalog')) : null,
      ),
      actions: own
        ? [
            { label: t('v2.shell.common.cancel') },
            { label: t('v2.shell.newAnalysis.loadCatalog'), run: start(false) },
            {
              label: t('v2.shell.newAnalysis.keepCatalog'),
              primary: true,
              run: start(true),
            },
          ]
        : [
            { label: t('v2.shell.common.cancel') },
            { label: t('v2.shell.newAnalysis.start'), primary: true, run: start(false) },
          ],
    });
  };
  // Without input there is nothing to save as a project file.
  if (isEmptyAssessment(store.doc)) {
    step2();
    return;
  }
  step1();
}

function clearAutosaveFlow() {
  confirmDialog({
    title: t('v2.shell.autosave.clearTitle'),
    text: t('v2.shell.autosave.clearText', { title: docTitle() }),
    more: workfileKeptNote(),
    confirmLabel: t('v2.shell.autosave.deletePermanently'),
    danger: true,
    onConfirm: async () => {
      const id = store.activeId;
      const cleared = await replaceContent(id, () => {
        store.resetActiveToEmpty();
        return { ok: true };
      });
      if (!cleared.ok) {
        const action = t('v2.views.release.action.delete');
        toast(t('v2.views.release.failed', { action, reason: cleared.reason }), { kind: 'error', ms: 8000 });
        return;
      }
      dropAssessmentMeta(id);
      store.setLastExport(id, null);
      go('start');
      toast(t('v2.shell.autosave.cleared'), { saved: true });
    },
  });
}

// Sizes below 1 MB in KB, then MB, from 1 GB on in GB; number and unit never break apart.
const mb = (n) => {
  const [div, unit, digits] =
    n >= 1024 ** 3 ? [1024 ** 3, 'GB', 1] : n >= 1048576 ? [1048576, 'MB', 2] : [1024, 'KB', 0];
  return `${(n / div).toLocaleString(locale(), { maximumFractionDigits: digits })}\u00a0${unit}`;
};
// localStorage of an origin holds about 5 MiB of characters in Chromium; the workspace is stored as one string.
const LS_CHARS = 5 * 1024 * 1024;

export function openStatusCenter(anchor, asDialog = false) {
  const wsBytes = store.storageBytes();
  const ratio = wsBytes / 2 / LS_CHARS;
  const SG = sg();
  const na = t('v2.shell.common.notAvailable');
  const nAssessments = store.assessments().length;
  const level = h(
    'dd',
    {},
    ratio > 0.9 ? SG.levelRed : ratio > 0.7 ? SG.levelAmber : SG.levelGreen,
  );
  const usage = h(
    'dd',
    { class: 'num' },
    t(nAssessments === 1 ? 'v2.shell.status.usageOne' : 'v2.shell.status.usageOther', {
      size: mb(wsBytes),
      n: nAssessments,
    }),
  );
  const origin = h('dd', { class: 'num' }, '…');
  const persist = h('dd', {}, '…');
  navigator.storage
    ?.estimate?.()
    .then((e) => {
      // The browser estimate can lag behind or leave out a store; it never reads lower than the workspace.
      const used = Math.max(e.usage || 0, wsBytes);
      origin.textContent = t('v2.shell.status.originUsage', {
        used: mb(used),
        quota: mb(e.quota || 0),
      });
      // The workspace lives in the browser database: a reported quota sets the level.
      if (e.quota) {
        const r = used / e.quota;
        level.textContent = r > 0.9 ? SG.levelRed : r > 0.7 ? SG.levelAmber : SG.levelGreen;
      }
    })
    .catch(() => {
      origin.textContent = na;
    });
  if (!navigator.storage?.estimate) origin.textContent = na;
  navigator.storage
    ?.persisted?.()
    .then((p) => {
      persist.textContent = p
        ? t('v2.shell.status.persistGranted')
        : t('v2.shell.status.persistDenied');
    })
    .catch(() => {
      persist.textContent = na;
    });
  if (!navigator.storage?.persisted) persist.textContent = na;
  const lastExportText = () => {
    const le = store.assessments().find((a) => a.active)?.lastExport;
    return le
      ? `${fmtDate(le.at, { dateStyle: 'medium', timeStyle: 'short' })}, ${le.version}`
      : t('v2.shell.status.neverExported');
  };
  const lastExp = h('dd', {}, lastExportText());
  const saveOk = store.storageOk;
  const body = h(
    'div',
    { class: 'stack status-center' },
    !saveOk
      ? h(
          'div',
          { class: 'callout bad', role: 'alert' },
          icon('warn', 14),
          h(
            'span',
            {},
            h('b', {}, t('storageBudget.bannerTitle'), ' '),
            t('storageBudget.bannerGenericBody'),
          ),
        )
      : null,
    h(
      'div',
      { class: 'row-nw' },
      h('span', {
        class: `dot ${store.saveState === 'saving' ? 'saving' : !saveOk ? 'error' : ''}`,
      }),
      h(
        'b',
        {},
        !saveOk
          ? t('v2.shell.save.failed')
          : store.saveState === 'saving'
            ? t('v2.shell.save.saving')
            : t('v2.shell.save.saved'),
      ),
      h(
        'span',
        { class: 'faint' },
        fmtDate(store.lastSavedAt, { dateStyle: 'medium', timeStyle: 'short' }),
      ),
    ),
    h(
      'dl',
      { class: 'kv' },
      h('dt', {}, t('v2.shell.status.location')),
      h('dd', {}, t('v2.shell.status.locationValue'), null),
      h('dt', {}, t('projectFile.lastExport')),
      lastExp,
      h('dt', {}, t('v2.shell.status.docVersion')),
      // The status always refers to the open assessment; its name stands in the header bar.
      h('dd', {}, store.get('versioning.current', 'v1.0')),
      h('dt', {}, SG.sectionTitle || t('v2.shell.status.storageSpace')),
      level,
      h('dt', {}, t('v2.shell.status.usage')),
      usage,
      h('dt', {}, t('v2.shell.status.browserStorage')),
      origin,
      h('dt', {}, t('v2.shell.status.persistent')),
      persist,
    ),
    backupReminder(() => fill(lastExp, lastExportText())),
    h('p', { class: 'faint' }, t('v2.shell.status.note')),
    errorLogSection(),
    workfileSection(),
  );
  if (asDialog || !anchor) dialog({ title: t('v2.shell.status.title'), body });
  else popover(anchor, body, { width: 440, label: t('v2.shell.status.title') });
}

/** Switching the language reloads the page: input of an open form is named before it is lost. */
function changeLanguage(next) {
  // The change of the language reloads the application; input in an open form is not stored.
  const run = () => {
    leaveWithoutQuestion();
    void switchLanguage(next, { flush: () => store.flush() });
  };
  if (next === lang() || !hasUnsavedInput()) {
    run();
    return;
  }
  confirmDialog({
    title: t('v2.shell.language.unsavedTitle'),
    text: t('v2.shell.language.unsavedText'),
    confirmLabel: t('v2.shell.language.unsavedConfirm'),
    danger: true,
    onConfirm: run,
  });
}

export function openLanguage(anchor) {
  popover(
    anchor,
    h(
      'div',
      { class: 'menu', role: 'menu' },
      h('div', { class: 'menu-sep' }, t('v2.shell.language.choose')),
      // Language names in their own language; the switch saves, flushes and reloads (lib/lang.js).
      item('Deutsch', {
        sub: lang() === 'de' ? t('v2.shell.language.active') : null,
        checked: lang() === 'de',
        run: () => changeLanguage('de'),
      }),
      item('English', {
        sub: lang() === 'en' ? t('v2.shell.language.active') : null,
        checked: lang() === 'en',
        run: () => changeLanguage('en'),
      }),
    ),
    { width: 240 },
  );
}

// ── Quick search: jumps to a threat, question, obligation or measure ─────────
/** What an area is looked for besides its name: v2.shell.search.words.<route>, separated by semicolons. */
function areaWord(route, ql) {
  const key = `v2.shell.search.words.${route.replaceAll('/', '.')}`;
  const words = t(key);
  if (ql.length < 3 || words === key) return '';
  return words.split('; ').find((word) => word.toLowerCase().includes(ql)) || '';
}

export function openCommandPalette(ctx) {
  if (store.activeId === null) return; // every hit belongs to the open assessment
  let q = '';
  let sel = 0;
  const list = h('div', {
    class: 'cmd-list',
    role: 'listbox',
    id: 'cmd-list',
    'aria-label': t('v2.shell.search.title'),
  });
  const none = h('div', { role: 'status' });
  const items = () => [...list.querySelectorAll('.cmd-i')];
  // The field keeps focus; arrow keys move the selected hit, which the field names as its active option.
  const select = (i) => {
    const all = items();
    if (!all.length) return;
    sel = Math.max(0, Math.min(all.length - 1, i));
    all.forEach((b, j) => b.setAttribute('aria-selected', j === sel ? 'true' : 'false'));
    all[sel].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', all[sel].id);
  };
  const run = () => {
    const ql = q.trim().toLowerCase();
    const res = [];
    // Areas read exactly like the navigation: same names, same order, group on the right, no type pill.
    // An area that is only found by one of its words comes after those with a matching name and says which.
    const areas = [...registry.views.values()]
      .filter((v) => v.nav) // only areas of this build
      .map((v) => {
        const named =
          v.nav.label.toLowerCase().includes(ql) || (v.title || '').toLowerCase().includes(ql);
        return { v, named, word: named ? '' : areaWord(v.route, ql) };
      })
      .filter((x) => x.named || x.word)
      .sort(
        (a, b) =>
          b.named - a.named ||
          navGroupOrder(a.v.nav.group) - navGroupOrder(b.v.nav.group) ||
          (a.v.nav.order || 0) - (b.v.nav.order || 0),
      );
    for (const { v, word } of areas)
      res.push({
        label: v.nav.label,
        sub: [word, navGroupLabel(v.nav.group)].filter(Boolean).join(', '),
        route: v.route,
      });
    if (ql.length >= 2)
      for (const p of registry.search) {
        try {
          res.push(...(p(ql, ctx) || []));
        } catch (e) {
          console.error(e);
        }
      }
    fill(
      list,
      res.slice(0, 60).map((r, i) =>
        h(
          'button',
          {
            class: 'cmd-i',
            type: 'button',
            role: 'option',
            id: `cmd-i-${i}`,
            tabindex: '-1',
            'aria-selected': i === 0 ? 'true' : 'false',
            onclick: () => {
              closeAll();
              go(r.route);
            },
          },
          r.kind ? h('span', { class: 'chip' }, r.kind) : null,
          h('span', { class: 'grow' }, r.label),
          h('span', { class: 'faint' }, r.sub || ''),
        ),
      ),
    );
    list.hidden = !res.length;
    fill(
      none,
      res.length
        ? null
        : h(
            'div',
            { class: 'empty' },
            h('p', {}, t('v2.shell.search.noResults')),
            h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                onclick: () => {
                  closeAll();
                  openHelpHub(ctx);
                },
              },
              t('v2.shell.search.toHelp'),
            ),
          ),
    );
    sel = 0;
    if (res.length) input.setAttribute('aria-activedescendant', 'cmd-i-0');
    else input.removeAttribute('aria-activedescendant');
  };
  const input = h('input', {
    class: 'input',
    placeholder: t('v2.shell.search.placeholder'),
    autofocus: true,
    'aria-controls': 'cmd-list',
    'aria-label': t('v2.shell.search.title'),
    oninput: (e) => {
      q = e.target.value;
      run();
    },
    onkeydown: (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        select(sel + (e.key === 'ArrowDown' ? 1 : -1));
      } else if (e.key === 'Enter') {
        // Without preventDefault the Enter would also activate the control that gets focus back
        // after the dialog closes (the search button), which reopens the search.
        e.preventDefault();
        items()[sel]?.click();
      }
    },
  });
  dialog({
    title: t('v2.shell.search.title'),
    actions: [],
    body: h('div', { class: 'stack' }, input, list, none),
  });
  run();
}
