// Export cards of the EU-KI-VO-Check, texts from the i18n bundle (euAiAct.exp.*,
// export.diagram.flowchart.card.*). Files come from the shared generators (lib/real-exports.js via
// lib/app-state-bridge.js). The import card runs the runtime replay (restoreModernAiActRuntime)
// including quarantine and review banner.
import { h, noDots } from '../../lib/dom.js';
import { registerExport } from '../../lib/registry.js';
import { contentsDialog } from '../../lib/contents-dialog.js';
import { t } from '../../lib/rkf.js';
import { moduleReportFileName } from '../../lib/module-names.js';
import { wt } from './display.js';
import {
  aiact,
  actions,
  ensureRuntime,
  friaHasContent,
  friaSlice,
  getQuestion,
} from './runtime.js';
import {
  keepStateBeforeImport,
  restoreStateBeforeImport,
  stateBeforeImport,
} from './import-restore-point.js';
import { checkEuAiActImport } from '../../../core/analysis-state-adapter.js';
import { importErrorMessage } from '../../../core/import/import-error-taxonomy.js';
import { store } from '../../lib/store.js';
import { answerLabels } from './ui.js';
import { pathLabel, fmtIso, uiText, pathLabelFor, qTitle } from './display.js';
import { emptyText } from '../../lib/empty.js';

// Interface wording for the PDF report (plain words, step labels, module name in the file name).
// Passed as data; without it the generator uses its own texts.
export const pdfCopy = () => ({
  textFor: (s, l) => uiText(s, l),
  pathLabelFor: (qid, l) => pathLabelFor(qid, l),
  fileName: (l) => moduleReportFileName('euAiAct', l),
});

const feats = (ns) => [1, 2, 3, 4].map((i) => wt(`${ns}.feat${i}`, '')).filter(Boolean);
const hasAnswers = () => (aiact().answerPath || []).length > 0;
const RE = () => import('../../lib/real-exports.js');
const go = (ctx, name, ...args) =>
  RE()
    .then((m) => m[name](...args))
    .catch((e) => {
      console.warn('[kivo export]', e);
      ctx.toast(t('v2.kivo.export.actionFailed'), { kind: 'error' });
    });
/** Decision path steps for the flowchart export (number, question, answer), from the stored answer
 *  path, in the wording the interface shows (question titles, uiText and the text rules of h()). */
const flowSteps = (ctx) =>
  (ctx.store.doc.euAiAct?.answerPath || []).map((e, i) => ({
    num: String(i + 1),
    question: noDots(
      uiText(qTitle(getQuestion(e.questionId)) || pathLabel(e.questionId).text || e.questionId),
    ),
    answer: answerLabels(e.questionId, e.answer)
      .map((a) => noDots(uiText(a.label)))
      .join(', '),
  }));

export function registerKivoExports() {
  registerExport({
    id: 'kivo-pdf',
    file: 'real',
    module: 'euAiAct',
    audience: 'management',
    badge: 'PDF',
    feature: 'pdfExport',
    title: wt('euAiAct.exp.pdf.title', 'PDF-Bericht'),
    desc: wt('euAiAct.exp.pdf.desc', ''),
    bullets: feats('euAiAct.exp.pdf'),
    get note() {
      return t('v2.kivo.export.pdfNoteMeasures');
    },
    actions: [
      {
        label: t('v2.kivo.export.pdfDe'),
        primary: true,
        icon: 'download',
        feature: 'pdfExport',
        run: (ctx) => go(ctx, 'aiactPdf', 'de'),
      },
      {
        label: t('v2.kivo.export.pdfEn'),
        icon: 'download',
        feature: 'pdfExport',
        run: (ctx) => go(ctx, 'aiactPdf', 'en'),
      },
      {
        label: t('v2.berichte.choose'),
        feature: 'pdfExport',
        dialog: true,
        run: (ctx) =>
          contentsDialog({
            key: 'aiact-pdf',
            title: t('v2.views.exports.cardTitle', {
              title: t('v2.copy.kivoPdf.title'),
              module: t('v2.copy.module.euAiAct'),
            }),
            load: async () => (await RE()).reportContents(['aiact']),
            confirm: t('v2.risiko.exp.docx.create'),
            run: ({ lang, chosen }) => go(ctx, 'aiactPdf', lang, chosen.aiact),
          }),
      },
    ],
  });
  registerExport({
    id: 'kivo-xlsx',
    file: 'real',
    module: 'euAiAct',
    audience: 'audit',
    badge: 'XLSX',
    feature: 'xlsxExport',
    title: wt('euAiAct.exp.xlsx.title', 'Excel-Export'),
    desc: wt('euAiAct.exp.xlsx.desc', ''),
    bullets: feats('euAiAct.exp.xlsx'),
    note: t('v2.kivo.export.xlsxNote'),
    actions: [
      {
        label: wt('euAiAct.exp.xlsx.btn', 'Excel herunterladen'),
        primary: true,
        icon: 'download',
        feature: 'xlsxExport',
        run: (ctx) => go(ctx, 'aiactXlsx'),
      },
      {
        label: t('v2.berichte.choose'),
        feature: 'xlsxExport',
        dialog: true,
        run: (ctx) =>
          contentsDialog({
            key: 'aiact-xlsx',
            title: t('v2.copy.kivoXlsx.title'),
            sub: t('v2.berichte.dialog.subXlsx'),
            load: async () => (await RE()).workbookContents('aiact'),
            languages: false,
            confirm: t('v2.risiko.exp.docx.create'),
            run: ({ chosen }) => go(ctx, 'aiactXlsx', chosen.aiact),
          }),
      },
    ],
  });
  registerExport({
    id: 'kivo-json',
    file: 'real',
    module: 'euAiAct',
    audience: 'sicherung',
    badge: 'JSON',
    feature: 'jsonExport',
    title: wt('euAiAct.exp.json.title', 'Assessment-Status'),
    desc: wt('euAiAct.exp.json.desc', ''),
    bullets: feats('euAiAct.exp.json'),
    note: t('v2.kivo.export.jsonNote'),
    actions: [
      {
        label: wt('euAiAct.exp.json.btn', 'JSON herunterladen'),
        primary: true,
        icon: 'download',
        feature: 'jsonExport',
        run: (ctx) => go(ctx, 'aiactJson'),
      },
    ],
  });
  registerExport({
    id: 'kivo-import',
    file: 'none',
    module: 'euAiAct',
    audience: 'sicherung',
    badge: 'JSON',
    title: wt('euAiAct.exp.import.title', 'Assessment-Import'),
    desc: wt('euAiAct.exp.import.desc', ''),
    bullets: feats('euAiAct.exp.import'),
    note: t('v2.kivo.export.importNote'),
    // Same card structure as the other cards: what the file brings back.
    get contents() {
      return [
        t('v2.kivo.export.importContents1'),
        t('v2.kivo.export.importContents2'),
        t('v2.kivo.export.importContents3'),
        t('v2.kivo.export.importContents4'),
      ];
    },
    actions: [
      {
        label: wt('euAiAct.exp.import.btn', 'Assessment importieren (JSON)'),
        primary: true,
        icon: 'upload',
        run: (ctx) => pickImport(ctx),
      },
      {
        label: t('v2.kivo.export.restoreBefore'),
        icon: 'history',
        when: () => Boolean(stateBeforeImport(store)),
        run: (ctx) => confirmRestore(ctx),
      },
    ],
  });
  registerExport({
    id: 'kivo-flowchart',
    file: 'real',
    module: 'euAiAct',
    audience: 'management',
    badge: 'SVG / PNG',
    title: wt('export.diagram.flowchart.card.title', 'Flowchart als Bild'),
    desc: wt('export.diagram.flowchart.card.desc', ''),
    bullets: feats('export.diagram.flowchart.card'),
    note: t('v2.kivo.export.flowchartNote'),
    get contents() {
      return [
        t('v2.kivo.export.flowchartContents1'),
        t('v2.kivo.export.flowchartContents2'),
        t('v2.kivo.export.flowchartContents3'),
      ];
    },
    actions: ['Svg', 'Png'].map((f) => ({
      label: wt(`export.diagram.flowchart.card.btn${f}`, `Flowchart als ${f.toUpperCase()}`),
      icon: 'download',
      run: (ctx) => go(ctx, 'flowchart', f.toLowerCase(), flowSteps(ctx)),
    })),
  });
}

function confirmRestore(ctx) {
  ctx.confirm({
    title: t('v2.kivo.export.restoreBefore'),
    text: t('v2.kivo.export.restoreBeforeText', { date: fmtIso(stateBeforeImport(ctx.store).at) }),
    confirmLabel: t('v2.kivo.export.restoreBeforeConfirm'),
    onConfirm: () => {
      restoreStateBeforeImport(ctx.store);
      ctx.toast(t('v2.kivo.export.restoreBeforeDone'), { saved: true });
      ctx.go('kivo/einstufung');
    },
  });
}

function pickImport(ctx) {
  const input = h('input', {
    type: 'file',
    accept: '.json,application/json',
    css: { display: 'none' },
  });
  input.addEventListener('change', async () => {
    const f = input.files?.[0];
    input.remove();
    if (!f) return;
    const fail = (msg) => ctx.toast(`${t('toast.euAiActImportFailed')}: ${msg}`, { kind: 'error' });
    if (!/\.json$/i.test(f.name)) return fail(t('v2.kivo.export.importNotJson'));
    if (f.size > 32 * 1024 * 1024) return fail(t('v2.kivo.export.importTooLarge'));
    let blob;
    try {
      blob = JSON.parse(await f.text());
    } catch {
      return fail(t('v2.kivo.export.importInvalidJson'));
    }
    const check = checkEuAiActImport(blob);
    if (!check.ok) return fail(importErrorMessage(check.code, check.params, wt, { prefix: false }));
    const slice = blob.euAiAct || blob.aiact || blob.euResult || {};
    if (!(slice.answerPath || slice.answers || slice.flowchart))
      return fail(t('v2.kivo.export.importNoStatus'));
    // The check may not have been opened since the start; its state decides whether to ask.
    ensureRuntime(ctx.store);
    // The files keep the fundamental rights impact assessment next to the slice.
    const fria = [slice.fria, blob.fria].find(friaHasContent);
    const replaces = hasAnswers() || friaHasContent(friaSlice());
    const run = () => {
      if (replaces) keepStateBeforeImport(ctx.store);
      actions.importPayload(ctx.store, { ...slice, fria });
      ctx.toast(t('toast.euAiActImported'), { saved: true });
      ctx.go('kivo/einstufung');
    };
    if (!replaces) return run();
    ctx.dialog({
      title: t('importReplace.title'),
      body: h(
        'div',
        { class: 'stack' },
        h('p', {}, t('importReplace.body.euAiAct')),
        h(
          'dl',
          { class: 'kv' },
          h('dt', {}, t('importReplace.current')),
          h('dd', {}, ctx.store.doc.project?.name || t('importReplace.unnamed')),
          h('dt', {}, t('importReplace.incoming')),
          h('dd', {}, blob?.project?.name || t('importReplace.unnamed')),
          h('dt', {}, t('importReplace.exportedAt')),
          h('dd', {}, fmtIso(blob?.exportDate || blob?.exportedAt) || emptyText('date')),
          h('dt', {}, t('importReplace.fileName')),
          h('dd', {}, f.name),
        ),
        h('p', { class: 'muted' }, t('v2.kivo.export.importRestorePoint')),
      ),
      actions: [
        { label: t('importReplace.cancel'), run: () => ctx.toast(t('importReplace.cancelled')) },
        { label: t('importReplace.replace'), primary: true, danger: true, run },
      ],
    });
  });
  document.body.append(input);
  input.click();
}
