// Export cards of the KI-Risiko-Check for the Export-Center (registerExport). Card texts come from the
// shared i18n dictionaries (export.*.desc / .featN); content lists describe the files the shared export
// generators produce. Each card and download carries the feature key of its format (`feature`).
import { h } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { registerExport } from '../../lib/registry.js';
import { compareNote } from '../../lib/export-copy.js';
import { toast, dialog } from '../../shell/services.js';
import { contentsDialog } from '../../lib/contents-dialog.js';
import { mappingDialog } from './mapping-manager.js';
import * as M from './model.js';
import { annexDialog } from '../kivo/annex-dialog.js';
import { t } from '../../lib/rkf.js';
const RX_LOAD = () => import('./realexport.js');
const RE = () => import('../../lib/real-exports.js');

const T = (k, fb = '') => M.tt(k, {}, fb);
const feats = (prefix, n) =>
  Array.from({ length: n }, (_, i) => T(`${prefix}${i + 1}`)).filter(Boolean);
/** Shared export generators that show their own toasts (relayed by lib/toast-relay.js). */
const go = (name, ...args) =>
  RE()
    .then((m) => m[name](...args))
    .catch((e) => {
      console.warn('[risiko export]', e);
      toast(M.tt('export.failure.action', {}, 'Die Aktion konnte nicht ausgeführt werden.'), {
        kind: 'error',
      });
    });
const real = async (fn, okKey, failKey) => {
  try {
    const r = await fn();
    toast(
      okKey
        ? M.tt(okKey, { filename: r.name }, '').replace('{filename}', r.name)
        : t('v2.risiko.exp.fileReady', { name: r.name }),
      { kind: 'success' },
    );
  } catch (e) {
    console.warn('[risiko export]', e);
    toast(
      M.tt(failKey || 'export.failure.action', {}, 'Die Aktion konnte nicht ausgeführt werden.'),
      { kind: 'error' },
    );
  }
};

/** Action "Select contents" of a PDF card: dialog, then the report with the chosen chapters. */
const choosePdf = (key, copy, report, options) => ({
  label: t('v2.berichte.choose'),
  feature: 'pdfExport',
  dialog: true,
  run: () =>
    contentsDialog({
      key,
      title: t(`v2.copy.${copy}.title`),
      load: async () => (await RE()).reportContents(['analysis'], options),
      confirm: t('v2.risiko.exp.docx.create'),
      run: ({ lang, chosen }) => go(report, lang, chosen.analysis),
    }),
});

export function registerExports() {
  const base = { module: 'threatAnalysis' };
  registerExport({
    ...base,
    id: 'tr-xlsx',
    file: 'real',
    audience: 'audit',
    badge: 'XLSX',
    title: T('summary.excelExport', 'Excel-Export'),
    desc: T('export.xlsx.desc'),
    bullets: feats('export.xlsx.feat', 5),
    feature: 'xlsxExport',
    contents: [
      // Sheets described in plain words, not by their English sheet names.
      t('v2.risiko.exp.xlsx.c1'),
      t('v2.risiko.exp.xlsx.c2'),
      t('v2.risiko.exp.xlsx.c3'),
      t('v2.risiko.exp.xlsx.c4'),
      t('v2.risiko.exp.xlsx.c5'),
      t('v2.risiko.exp.xlsx.c6'),
    ],
    note: t('v2.risiko.exp.xlsx.note'),
    actions: [
      {
        label: t('v2.risiko.exp.downloadXlsx'),
        primary: true,
        feature: 'xlsxExport',
        icon: 'download',
        run: () =>
          real(
            async () => (await RX_LOAD()).exportXlsx(),
            'export.success.threatsXlsx',
            'export.failure.excel',
          ),
      },
      {
        label: t('v2.berichte.choose'),
        feature: 'xlsxExport',
        dialog: true,
        run: () =>
          contentsDialog({
            key: 'analysis-xlsx',
            title: t('v2.copy.trXlsx.title'),
            sub: t('v2.berichte.dialog.subXlsx'),
            load: async () => (await RE()).workbookContents('analysis'),
            languages: false,
            confirm: t('v2.risiko.exp.docx.create'),
            run: ({ chosen }) =>
              real(
                async () => (await RX_LOAD()).exportXlsx(chosen.analysis),
                'export.success.threatsXlsx',
                'export.failure.excel',
              ),
          }),
      },
    ],
  });
  registerExport({
    ...base,
    id: 'tr-csv',
    file: 'real',
    audience: 'integration',
    badge: 'CSV',
    title: T('summary.csvExport', 'CSV-Export'),
    desc: T('export.csv.desc'),
    bullets: feats('export.csv.feat', 5),
    feature: 'csvExport',
    contents: [t('v2.risiko.exp.csv.c1'), t('v2.risiko.exp.csv.c2'), t('v2.risiko.exp.csv.c3')],
    actions: [
      {
        label: T('export.downloadCsv', 'CSV herunterladen'),
        primary: true,
        feature: 'csvExport',
        icon: 'download',
        run: () =>
          real(
            async () => (await RX_LOAD()).exportCsv(),
            'export.success.threatsCsv',
            'export.failure.csv',
          ),
      },
    ],
  });
  registerExport({
    ...base,
    id: 'tr-pdf',
    file: 'real',
    audience: 'management',
    badge: 'PDF',
    title: T('summary.pdfReport', 'PDF-Bericht'),
    desc: T('export.pdf.desc'),
    bullets: feats('export.pdf.feat', 5),
    feature: 'pdfExport',
    contents: [
      t('v2.risiko.exp.pdf.c1'),
      t('v2.risiko.exp.pdf.c2'),
      t('v2.risiko.exp.pdf.c3'),
      t('v2.risiko.exp.pdf.c4'),
      t('v2.risiko.exp.pdf.c5'),
      t('v2.risiko.exp.pdf.c6'),
      t('v2.risiko.exp.pdf.c7'),
      t('v2.risiko.exp.pdf.c8'),
      t('v2.risiko.exp.pdf.c9'),
    ],
    actions: [
      {
        label: t('v2.risiko.exp.pdfDe'),
        primary: true,
        feature: 'pdfExport',
        icon: 'download',
        run: () => go('analysisPdf', 'de'),
      },
      {
        label: t('v2.risiko.exp.pdfEn'),
        feature: 'pdfExport',
        icon: 'download',
        run: () => go('analysisPdf', 'en'),
      },
      choosePdf('analysis-pdf', 'trPdf', 'analysisPdf'),
    ],
  });
  registerExport({
    id: 'cross-docx',
    file: 'real',
    module: 'cross',
    audience: 'management',
    badge: 'DOCX',
    title: T('export.docx.card.title', 'Word-Bericht'),
    feature: 'docxExport',
    actions: [
      {
        label: T('export.docx.card.btn', 'Word herunterladen'),
        primary: true,
        probe: true,
        feature: 'docxExport',
        icon: 'doc',
        run: docxDialog,
      },
    ],
  });
  registerExport({
    id: 'cross-mapping',
    file: 'real',
    module: 'cross',
    requiresModule: 'euAiAct',
    audience: 'integration',
    badge: 'CSV / JSON',
    title: T('export.mapping.card.title', 'Mapping-Export (EU AI Act)'),
    desc: T('export.mapping.card.desc'),
    bullets: feats('export.mapping.card.feat', 4),
    feature: 'mappingProfiles',
    actions: [
      {
        label: T('export.mapping.card.btn', 'Mapping-Export öffnen'),
        primary: true,
        probe: true,
        feature: 'mappingProfiles',
        icon: 'layers',
        run: () => mappingDialog({ runExport: (p) => go('mapping', p) }),
      },
    ],
  });
  registerExport({
    id: 'cross-annex',
    file: 'real',
    module: 'cross',
    requiresModule: 'euAiAct',
    audience: 'audit',
    badge: 'OSCAL / JSON',
    title: T('export.annex.card.title'),
    desc: T('export.annex.card.desc'),
    feature: 'annexExport',
    bullets: feats('export.annex.card.feat', 4),
    actions: [
      {
        label: t('v2.risiko.exp.annexOpen'),
        primary: true,
        probe: true,
        feature: 'annexExport',
        icon: 'download',
        run: () => annexDialog(),
      },
    ],
  });
  registerExport({
    id: 'cross-json',
    file: 'real',
    module: 'cross',
    audience: 'sicherung',
    badge: 'JSON',
    title: T('export.json.title', 'Kombinierter Export'),
    desc: T('export.json.desc'),
    bullets: feats('export.json.feat', 5),
    feature: 'jsonExport',
    contents: [
      t('v2.risiko.exp.json.c1'),
      'system, project, iso, versioning',
      'assessments, customThreats, catalogVersions, measures',
      'summary, compare',
      'euAiAct …, gdpr, fria, evidence',
      t('v2.risiko.exp.json.c6'),
    ],
    actions: [
      {
        label: T('export.downloadJson', 'Kombinierten JSON herunterladen'),
        primary: true,
        feature: 'jsonExport',
        icon: 'download',
        run: () => go('combinedJson'),
      },
    ],
  });
  registerExport({
    id: 'cross-evidence',
    file: 'real',
    module: 'cross',
    audience: 'audit',
    badge: 'ZIP',
    title: T('export.evidence.title', 'Evidence-Bundle'),
    desc: T('export.evidence.desc'),
    bullets: feats('export.evidence.feat', 4),
    feature: 'evidenceBundleExport',
    contents: [
      'data/assessment-state.json',
      t('v2.risiko.exp.evidence.c2'),
      'manifest.json, SHA256SUMS.txt, provenance.json, README.txt',
      t('v2.risiko.exp.evidence.c4'),
    ],
    actions: [
      {
        label: T('export.evidence.btn', 'Evidence-Bundle herunterladen'),
        primary: true,
        feature: 'evidenceBundleExport',
        icon: 'download',
        run: () => go('evidenceBundle'),
      },
      {
        label: t('v2.berichte.choose'),
        feature: 'evidenceBundleExport',
        dialog: true,
        run: () =>
          contentsDialog({
            key: 'evidence',
            title: t('v2.copy.crossEvidence.title'),
            sub: t('v2.berichte.dialog.subBundle'),
            load: async () =>
              (await RE()).reportContents(['analysis', 'aiact', 'gdpr'], { usedOnly: true }),
            languages: false,
            confirm: t('v2.risiko.exp.docx.create'),
            run: ({ chosen }) => go('evidenceBundle', chosen),
          }),
      },
      {
        label: T('export.evidence.verify', 'Bundle prüfen'),
        probe: true,
        icon: 'checkSq',
        run: verifyBundle,
      },
    ],
  });
  registerExport({
    ...base,
    id: 'tr-matrix',
    file: 'real',
    audience: 'management',
    badge: 'SVG / PNG',
    title: T('export.diagram.matrix.card.title', 'Risikomatrix als Bild'),
    desc: T('export.diagram.matrix.card.desc'),
    bullets: feats('export.diagram.matrix.card.feat', 3),
    contents: [
      T('export.diagram.matrix.title'),
      `${T('export.diagram.matrix.inherent')}, ${T('export.diagram.matrix.residual')}`,
      T('export.diagram.matrix.note'),
    ],
    actions: [
      {
        label: T('export.diagram.matrix.card.btnSvg', 'Matrix als SVG'),
        primary: true,
        icon: 'download',
        run: () =>
          real(
            async () => (await RX_LOAD()).exportSvg(),
            'export.diagram.matrix.successSvg',
            'export.diagram.error',
          ),
      },
      {
        label: T('export.diagram.matrix.card.btnPng', 'Matrix als PNG'),
        icon: 'download',
        run: () =>
          real(
            async () => (await RX_LOAD()).exportPng(),
            'export.diagram.matrix.successPng',
            'export.diagram.error',
          ),
      },
    ],
  });
  const compareCard = {
    ...base,
    id: 'tr-compare',
    file: 'real',
    audience: 'audit',
    badge: 'PDF / XLSX',
    title: t('v2.risiko.exp.compare.title', {
      title: T('comparison.exp.title', 'Export & Berichte'),
    }),
    desc: T('comparison.exp.desc'),
    bullets: [...feats('comparison.exp.pdf.feat', 4), ...feats('comparison.exp.xlsx.feat', 4)],
    actions: [
      {
        label: T('comparison.pdfDownloadDe'),
        primary: true,
        feature: 'pdfExport',
        icon: 'download',
        run: () => go('comparisonPdf', 'de'),
      },
      {
        label: T('comparison.pdfDownloadEn'),
        feature: 'pdfExport',
        icon: 'download',
        run: () => go('comparisonPdf', 'en'),
      },
      choosePdf('comparison-pdf', 'trCompare', 'comparisonPdf', { compare: true }),
      {
        label: T('comparison.exp.xlsx.btn', 'Excel herunterladen'),
        feature: 'xlsxExport',
        icon: 'download',
        run: () => go('comparisonXlsx'),
      },
    ],
  };
  registerExport(compareCard);
  // Without a loaded baseline the downloads would lead nowhere: the card then names the prerequisite and
  // offers only the way to "Vergleich"; with a baseline it shows the downloads and no note.
  const downloads = compareCard.actions;
  const toComparison = [
    {
      label: t('v2.risiko.exp.compare.toComparison'),
      primary: true,
      icon: 'chevron',
      run: (ctx) => ctx.go('risiko/vergleich'),
    },
  ];
  const hasBaseline = () => Boolean(store.get('compare.baselineData'));
  Object.defineProperty(compareCard, 'note', {
    get: () => (hasBaseline() ? null : compareNote()),
    enumerable: true,
    configurable: true,
  });
  Object.defineProperty(compareCard, 'actions', {
    get: () => (hasBaseline() ? downloads : toComparison),
    enumerable: true,
    configurable: true,
  });
  registerExport({
    id: 'cross-register-csv',
    file: 'none',
    module: 'cross',
    audience: 'integration',
    badge: 'CSV',
    title: t('v2.risiko.exp.reg.title'),
    desc: t('v2.risiko.exp.reg.desc'),
    feature: 'measureManagement',
    bullets: [
      'id, title, status, origin, owner, dueDate, priority, links, assessmentId, systemId …',
      t('v2.risiko.exp.reg.b2'),
    ],
    actions: [
      {
        label: t('v2.risiko.exp.reg.open'),
        primary: true,
        feature: 'measureManagement',
        icon: 'checkSq',
        run: (ctx) => ctx?.go?.('massnahmen'),
      },
    ],
  });
}

/** Word report: the chapters of every check that was used, one document or one per module. */
async function docxDialog() {
  const title = t('v2.risiko.exp.docx.title');
  const contents = RE().then((m) =>
    m.reportContents(['analysis', 'aiact', 'gdpr'], { usedOnly: true }),
  );
  // The selection dialog reports a failure.
  const groups = await contents.catch(() => null);
  if (groups && !groups.length) {
    dialog({ title, body: h('p', {}, t('v2.berichte.word.empty')) });
    return;
  }
  contentsDialog({
    key: 'docx',
    title,
    load: () => contents,
    extra: (state) => (groups.length > 1 ? [outputChoice(state)] : []),
    confirm: t('v2.risiko.exp.docx.create'),
    run: ({ lang, chosen, state }) => go('docx', { chosen, lang, mode: state.mode || 'combined' }),
  });
}
const outputChoice = (state) =>
  h(
    'fieldset',
    { class: 'stack-s' },
    h('legend', {}, t('v2.risiko.exp.docx.output')),
    [
      ['combined', t('v2.risiko.exp.docx.combined')],
      ['per-module', t('v2.risiko.exp.docx.perModule')],
    ].map(([mode, label]) =>
      h(
        'label',
        { class: 'check' },
        h('input', {
          type: 'radio',
          name: 'docx-output',
          value: mode,
          checked: mode === (state.mode || 'combined'),
          onchange: () => {
            state.mode = mode;
          },
        }),
        h('span', {}, label),
      ),
    ),
  );

function verifyBundle() {
  // Shared verifyEvidenceBundleBytes: manifest, SHA256SUMS, bundleHash and provenance are recomputed.
  const inp = h('input', {
    type: 'file',
    accept: '.zip,application/zip',
    onchange: (e) => {
      const f = e.target.files?.[0];
      if (f) go('verifyBundleFile', f);
    },
  });
  inp.click();
}

// Annex IV report / OSCAL dialog: lives with the EU-KI-VO-Check (kivo/annex-dialog.js).
