// Wording of every export card of the interface, in one place (badge, text, list and contents must
// match what the build really offers). Every value is read when the card is
// drawn, so it follows the bundled features (measure management, modules, imprint), the formats
// the build contains and the interface language. The texts live in src/i18n/ui-v2/copy.js
// (v2.copy.*); a conditional fragment is a separate key, so both languages read naturally. The
// generators and their file contents belong to the shared modules; this file only describes them. Applied by
// registerExport (lib/registry.js).
import { store } from './store.js';
import { t } from './rkf.js';
import { lang } from './lang.js';
import { normalizeOversight } from '../../oversight/state.js';

const list = (...items) => items.flat().filter(Boolean);
// Module product names of the modules present (identical in both languages), in module order.
const moduleNames = (ids) =>
  [
    ids.includes('threatAnalysis') && t('v2.copy.module.threatAnalysis'),
    ids.includes('euAiAct') && t('v2.copy.module.euAiAct'),
    ids.includes('dsgvo') && t('v2.copy.module.dsgvo'),
  ].filter(Boolean);
const ALL_MODULES = ['threatAnalysis', 'euAiAct', 'dsgvo'];

/**
 * Prerequisite of the comparison downloads, naming only the formats this build offers:
 * a build without the Excel export has the comparison report as PDF only.
 */
export const compareNote = () => t('v2.risiko.exp.compare.noteXlsx');

/**
 * Note on the legal layer of the EU AI Act Check: names the Excel sheet
 * "Provenienz" only in builds that offer the Excel file.
 */
export const legalLayerNote = () => t('v2.kivo.legalStatus.noteXlsx');

/**
 * Names the recorded decisions, evidence, release and reviews among the contents of an export, once there
 * are any. The reports on the AI Act and the GDPR contain the release.
 */
const oversightNote =
  (...ids) =>
  () => {
    const o = normalizeOversight(store.get('oversight'));
    const recorded = {
      decisions: Object.keys(o.decisions).length || o.decisionHistory.length,
      evidence: Object.keys(o.evidence).length,
      release: o.release || o.releaseHistory.length,
      review: o.review || o.reviewHistory.length,
    };
    const parts = ids.filter((id) => recorded[id]).map((id) => t(`v2.copy.reports.part.${id}`));
    if (!parts.length) return null;
    const list = new Intl.ListFormat(lang() === 'en' ? 'en-US' : 'de-DE').format(parts);
    return t('v2.copy.reports.oversight', { parts: list });
  };
const riskNote = oversightNote('decisions', 'evidence', 'release', 'review');
const releaseNote = oversightNote('release');

export const EXPORT_COPY = {
  'tr-pdf': {
    title: () => t('v2.copy.trPdf.title'),
    badge: 'PDF',
    desc: () => t('v2.copy.trPdf.descMm'),
    bullets: () =>
      list(
        t('v2.copy.trPdf.bullet1'),
        t('v2.copy.trPdf.bullet2'),
        t('v2.copy.trPdf.bullet3'),
        t('v2.copy.trPdf.bullet4'),
      ),
    contents: () =>
      list(
        t('v2.copy.trPdf.contents1'),
        t('v2.copy.trPdf.contents2'),
        t('v2.copy.trPdf.contents3'),
        t('v2.copy.trPdf.contents4'),
        t('v2.copy.trPdf.contents5'),
        t('v2.copy.trPdf.contents6'),
        t('v2.copy.trPdf.contents7'),
        t('v2.copy.trPdf.contents11'),
        t('v2.copy.trPdf.contents8'),
        t('v2.copy.trPdf.contents9'),
      ),
    note: riskNote,
  },
  'tr-xlsx': {
    title: () => t('v2.copy.trXlsx.title'),
    badge: 'XLSX',
    desc: () => t('v2.copy.trXlsx.descMm'),
    bullets: () =>
      list(t('v2.copy.trXlsx.bullet1'), t('v2.copy.trXlsx.bullet3'), t('v2.copy.trXlsx.bullet5')),
    contents: () =>
      list(
        t('v2.copy.trXlsx.contents1'),
        t('v2.copy.trXlsx.contents2'),
        t('v2.copy.trXlsx.contents3'),
        t('v2.copy.trXlsx.contents4'),
        t('v2.copy.trXlsx.contents5'),
        t('v2.copy.trXlsx.contents6'),
        t('v2.copy.trXlsx.contents7'),
      ),
    note: riskNote,
  },
  'tr-csv': {
    title: () => t('v2.copy.trCsv.title'),
    badge: 'CSV',
    desc: () => t('v2.copy.trCsv.descMm'),
    bullets: () =>
      list(t('v2.copy.trCsv.bullet1'), t('v2.copy.trCsv.bullet2'), t('v2.copy.trCsv.bullet3')),
    // Technical details (encoding, formula protection) only in the disclosure.
    contents: () =>
      list(
        t('v2.copy.trCsv.contents1'),
        t('v2.copy.trCsv.contents2'),
        t('v2.copy.trCsv.bullet4'),
        t('v2.copy.trCsv.contents3'),
      ),
  },
  'tr-matrix': {
    title: () => t('v2.copy.trMatrix.title'),
    badge: 'SVG / PNG',
    desc: () => t('v2.copy.trMatrix.desc'),
    bullets: () =>
      list(
        t('v2.copy.trMatrix.bullet1'),
        t('v2.copy.trMatrix.bullet2'),
        t('v2.copy.trMatrix.bullet3'),
      ),
    contents: () => list(t('v2.copy.trMatrix.contents1'), t('v2.copy.trMatrix.contents2')),
  },
  // What the card shows of the assessment (threat, recorded release) is added by its module.
  'tr-chain': {
    title: () => t('v2.copy.trChain.title'),
    badge: 'SVG / PNG',
    bullets: () => list(t('v2.copy.trChain.bullet1'), t('v2.copy.trChain.bullet2')),
  },
  'cross-release-note': {
    title: () => t('v2.copy.crossReleaseNote.title'),
    badge: 'HTML / TXT',
    bullets: () =>
      list(
        t('v2.copy.crossReleaseNote.bullet1'),
        t('v2.copy.crossReleaseNote.bullet2'),
        t('v2.copy.crossReleaseNote.bullet3'),
      ),
  },
  'tr-compare': {
    title: () => t('v2.copy.trCompare.title'),
    badge: () => 'PDF / XLSX',
    desc: () => t('v2.copy.trCompare.descXlsx'),
    bullets: () => list(t('v2.copy.trCompare.bullet1'), t('v2.copy.trCompare.bulletUse')),
    contents: () =>
      list(
        t('v2.copy.trCompare.contents1'),
        t('v2.copy.trCompare.bullet2'),
        t('v2.copy.trCompare.bullet3'),
        t('v2.copy.trCompare.bullet4'),
        t('v2.copy.trCompare.bullet5'),
        t('v2.copy.trCompare.bullet6'),
      ),
    // The prerequisite only while no comparison baseline is loaded.
    note: () => (store.get('compare.baselineData') ? null : t('v2.copy.trCompare.note')),
  },
  'kivo-pdf': {
    title: () => t('v2.copy.kivoPdf.title'),
    badge: 'PDF',
    desc: () => t('v2.copy.kivoPdf.descMm'),
    bullets: () => list(t('v2.copy.kivoPdf.bullet1'), t('v2.copy.kivoPdf.bullet2')),
    contents: () =>
      list(
        t('v2.copy.kivoPdf.contents1'),
        t('v2.copy.kivoPdf.contents2'),
        t('v2.copy.kivoPdf.contents3'),
        t('v2.copy.kivoPdf.contents4'),
        t('v2.copy.kivoPdf.contents5'),
        t('v2.copy.kivoPdf.contents6'),
        t('v2.copy.kivoPdf.contents7'),
      ),
    note: releaseNote,
  },
  'kivo-xlsx': {
    title: () => t('v2.copy.kivoXlsx.title'),
    badge: 'XLSX',
    desc: () => t('v2.copy.kivoXlsx.descMm'),
    bullets: () => list(t('v2.copy.kivoXlsx.bullet1'), t('v2.copy.kivoXlsx.bullet3')),
    contents: () =>
      list(
        t('v2.copy.kivoXlsx.contents1'),
        t('v2.copy.kivoXlsx.contents2'),
        t('v2.copy.kivoXlsx.contents3'),
        t('v2.copy.kivoXlsx.contents4'),
        t('v2.copy.kivoXlsx.contents5'),
      ),
    note: releaseNote,
  },
  'kivo-json': {
    title: () => t('v2.copy.kivoJson.title'),
    badge: 'JSON',
    desc: () => t('v2.copy.kivoJson.descMm'),
    bullets: () =>
      list(
        t('v2.copy.kivoJson.bullet1'),
        t('v2.copy.kivoJson.bullet2'),
        t('v2.copy.kivoJson.bullet3'),
        t('v2.copy.kivoJson.bullet5'),
      ),
    contents: () =>
      list(
        t('v2.copy.kivoJson.c1'),
        t('v2.copy.kivoJson.c2'),
        t('v2.copy.kivoJson.c3'),
        t('v2.copy.kivoJson.c4'),
        t('v2.copy.kivoJson.bullet4'),
        t('v2.copy.kivoJson.c6'),
      ),
    note: null,
  },
  'kivo-import': {
    title: () => t('v2.copy.kivoImport.title'),
    badge: 'JSON',
    desc: () => t('v2.copy.kivoImport.desc'),
    bullets: () =>
      list(
        t('v2.copy.kivoImport.bullet1'),
        t('v2.copy.kivoImport.bullet2'),
        t('v2.copy.kivoImport.bullet3'),
        t('v2.copy.kivoImport.bullet4'),
      ),
    // Reading a file back in is no export: own group, no contents list.
    audience: 'import',
    note: null,
  },
  'kivo-flowchart': {
    title: () => t('v2.copy.kivoFlowchart.title'),
    badge: 'SVG / PNG',
    desc: () => t('v2.copy.kivoFlowchart.desc'),
    bullets: () =>
      list(
        t('v2.copy.kivoFlowchart.bullet1'),
        t('v2.copy.kivoFlowchart.bullet2'),
        t('v2.copy.kivoFlowchart.bullet3'),
      ),
    note: null,
  },
  'dsgvo-pdf': {
    title: () => t('v2.copy.dsgvoPdf.title'),
    badge: 'PDF',
    desc: () => t('v2.copy.dsgvoPdf.descMm'),
    bullets: () => list(t('v2.copy.dsgvoPdf.bullet1'), t('v2.copy.dsgvoPdf.bullet2')),
    contents: () =>
      list(
        t('v2.copy.dsgvoPdf.contents1'),
        ...[
          'system',
          'result',
          'dpia',
          'ropa',
          'sections',
          'answers',
          'recs',
          'plausibility',
          'duties',
          'crosswalk',
        ]
          .concat(['measures'], ['checkpoints', 'annexA', 'legal'])
          .map((k) => t(`v2.copy.dsgvoPdf.ch.${k}`)),
      ),
    note: releaseNote,
  },
  'dsgvo-xlsx': {
    title: () => t('v2.copy.dsgvoXlsx.title'),
    badge: 'XLSX',
    desc: () => t('v2.copy.dsgvoXlsx.descMm'),
    bullets: () =>
      list(
        t('v2.copy.dsgvoXlsx.bullet1'),
        t('v2.copy.dsgvoXlsx.bullet2'),
        t('v2.copy.dsgvoXlsx.bullet3Mm'),
        t('v2.copy.dsgvoXlsx.bullet4'),
      ),
    contents: () =>
      list(
        t('v2.copy.dsgvoXlsx.contents1'),
        t('v2.copy.dsgvoXlsx.contents2'),
        t('v2.copy.dsgvoXlsx.contents3Mm'),
        t('v2.copy.dsgvoXlsx.contents4'),
      ),
    note: releaseNote,
  },
  'dsgvo-csv': {
    title: () => t('v2.copy.dsgvoCsv.title'),
    badge: 'CSV',
    desc: () => t('v2.copy.dsgvoCsv.desc'),
    bullets: () =>
      list(
        t('v2.copy.dsgvoCsv.bullet1'),
        t('v2.copy.dsgvoCsv.bullet2'),
        t('v2.copy.dsgvoCsv.bullet3'),
        t('v2.copy.dsgvoCsv.bullet4'),
      ),
    contents: () =>
      list(
        t('v2.copy.dsgvoCsv.contents1'),
        t('v2.copy.dsgvoCsv.contents2Mm'),
        t('v2.copy.dsgvoCsv.contents3'),
      ),
  },
  'dsgvo-json': {
    title: () => t('v2.copy.dsgvoJson.title'),
    badge: 'JSON',
    desc: () => t('v2.copy.dsgvoJson.descMm'),
    bullets: () =>
      list(
        t('v2.copy.dsgvoJson.bullet1'),
        t('v2.copy.dsgvoJson.bullet2'),
        t('v2.copy.dsgvoJson.bullet4'),
      ),
    contents: () =>
      list(
        t('v2.copy.dsgvoJson.contents1'),
        t('v2.copy.dsgvoJson.contents2'),
        t('v2.copy.dsgvoJson.bullet3'),
      ),
  },
  'dsgvo-import': {
    title: () => t('v2.copy.dsgvoImport.title'),
    badge: 'JSON',
    desc: () => t('v2.copy.dsgvoImport.desc'),
    bullets: () =>
      list(
        t('v2.copy.dsgvoImport.bullet1'),
        t('v2.copy.dsgvoImport.bullet2'),
        t('v2.copy.dsgvoImport.bullet3'),
      ),
    audience: 'import',
  },
  'dsgvo-backup': {
    title: () => t('v2.copy.dsgvoBackup.title'),
    // Backup points are part of the assessment: no file of their own, so no format pill.
    badge: null,
    audience: 'import',
    // „Sicherungspunkt anlegen“ is the main action; „Sicherungen anzeigen“ appears from the first point on.
    primaryAction: 1,
    refreshAfterRun: true,
    desc: () => t('v2.copy.dsgvoBackup.desc'),
    bullets: () =>
      list(
        t('v2.copy.dsgvoBackup.bullet1'),
        t('v2.copy.dsgvoBackup.bullet2'),
        t('v2.copy.dsgvoBackup.bullet3'),
      ),
    contents: () => list(t('v2.copy.dsgvoBackup.contents1')),
  },
  'cross-docx': {
    title: () => t('v2.copy.crossDocx.title'),
    badge: 'DOCX',
    desc: () => t('v2.copy.crossDocx.desc'),
    bullets: () =>
      list(
        t('v2.copy.crossDocx.bullet1'),
        t('v2.copy.crossDocx.bullet2', { modules: moduleNames(ALL_MODULES).join(', ') }),
        t('v2.copy.crossDocx.bullet3'),
        t('v2.copy.crossDocx.bullet4'),
      ),
    contents: () =>
      list(
        t('v2.copy.crossDocx.contents1'),
        t('v2.copy.crossDocx.contents2'),
        t('v2.copy.crossDocx.contents3', {
          modules: moduleNames(['euAiAct', 'dsgvo']).join(` ${t('v2.copy.common.and')} `),
        }),
        t('v2.copy.crossDocx.contents4'),
      ),
    note: riskNote,
  },
  'cross-json': {
    title: () => t('v2.copy.crossJson.title'),
    badge: 'JSON',
    desc: () => t('v2.copy.crossJson.desc'),
    bullets: () =>
      list(
        t('v2.copy.crossJson.bullet1'),
        t('v2.copy.crossJson.bullet2'),
        t('v2.copy.crossJson.bullet3'),
        t('v2.copy.crossJson.bullet4'),
        t('v2.copy.crossJson.bullet5'),
      ),
    contents: () =>
      list(
        t('v2.copy.crossJson.contents1'),
        t('v2.copy.crossJson.contents2'),
        // Only the parts of the modules this build contains.
        t('v2.copy.crossJson.contents3'),
        t('v2.copy.crossJson.contents4'),
        t('v2.copy.crossJson.contents5'),
      ),
  },
  'cross-evidence': {
    title: () => t('v2.copy.crossEvidence.title'),
    badge: 'ZIP',
    bullets: () =>
      list(
        t('v2.copy.crossEvidence.bullet1'),
        t('v2.copy.crossEvidence.bullet2'),
        t('v2.copy.crossEvidence.bullet3'),
        t('v2.copy.crossEvidence.bullet4'),
      ),
    contents: () =>
      list(
        t('v2.copy.crossEvidence.contents1'),
        t('v2.copy.crossEvidence.contents2'),
        t('v2.copy.crossEvidence.contents3'),
      ),
  },
  'cross-annex': {
    title: () => t('v2.copy.crossAnnex.title'),
    contents: () =>
      list(
        t('v2.copy.crossAnnex.contents1'),
        t('v2.copy.crossAnnex.contents2'),
        t('v2.copy.crossAnnex.contents3'),
      ),
  },
  'cross-mapping': {
    title: () => t('v2.copy.crossMapping.title'),
    labelModule: 'euAiAct',
    badge: 'CSV / JSON',
    desc: () => t('v2.copy.crossMapping.desc'),
    bullets: () =>
      list(
        t('v2.copy.crossMapping.bullet1'),
        t('v2.copy.crossMapping.bullet2'),
        t('v2.copy.crossMapping.bullet3'),
        t('v2.copy.crossMapping.bullet4'),
      ),
    contents: () =>
      list(
        t('v2.copy.crossMapping.contents1'),
        t('v2.copy.crossMapping.contents2'),
        t('v2.copy.crossMapping.contents3'),
      ),
  },
  'cross-register-csv': {
    title: () => t('v2.copy.crossRegisterCsv.title'),
    badge: 'CSV',
    desc: () => t('v2.copy.crossRegisterCsv.desc'),
    bullets: () =>
      list(
        t('v2.copy.crossRegisterCsv.bullet1'),
        t('v2.copy.crossRegisterCsv.bullet2'),
        t('v2.copy.crossRegisterCsv.bullet3'),
      ),
    contents: () =>
      list(t('v2.copy.crossRegisterCsv.contents1'), t('v2.copy.crossRegisterCsv.contents2')),
  },
  'cross-project': {
    title: () => t('v2.copy.crossProject.title'),
    badge: 'JSON',
    desc: () => t('v2.copy.crossProject.desc'),
    bullets: () => list(t('v2.copy.crossProject.bullet1'), t('v2.copy.crossProject.bullet2')),
    contents: () =>
      list(
        t('v2.copy.crossProject.contents1'),
        t('v2.copy.crossJson.bullet1'),
        t('v2.copy.crossJson.bullet2'),
        t('v2.copy.crossJson.bullet3'),
        t('v2.copy.crossProject.contents2'),
      ),
  },
};
// Backup points of the DSGVO-Check (part of the assessment, core/gdpr-restore-points.js).
const hasBackupPoints = () => (store.get('gdpr.restorePoints', []) || []).length > 0;

// Button wording: no abbreviations as labels, one wording for one kind of file. The incoming
// labels come from the modules and the shared dictionaries (de.js / en.js), so they arrive in the
// language of the page; each pattern below matches the German or the English source label and
// yields the unified wording in the interface language. The patterns only recognise incoming
// labels; every text shown comes from v2.copy.action.*.
// The file kind starts the button label, so it starts with a capital ("Comparison PDF in German").
const lead = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const LABELS = [
  // "PDF herunterladen (DE)", "Vergleichs-PDF herunterladen (EN)"
  [/^(.*?)\s*herunterladen \(DE\)$/u, (m) => t('v2.copy.action.inGerman', { what: lead(m[1]) })],
  [/^(.*?)\s*herunterladen \(EN\)$/u, (m) => t('v2.copy.action.inEnglish', { what: lead(m[1]) })],
  // "Download PDF (DE)", "Download comparison PDF (EN)"
  [/^Download\s+(.+?)\s*\(DE\)$/iu, (m) => t('v2.copy.action.inGerman', { what: lead(m[1]) })],
  [/^Download\s+(.+?)\s*\(EN\)$/iu, (m) => t('v2.copy.action.inEnglish', { what: lead(m[1]) })],
  [/^(XLSX|Excel) herunterladen$|^Download (XLSX|Excel)$/iu, () => t('v2.copy.action.xlsx')],
  [/^CSV herunterladen$|^Download CSV$/iu, () => t('v2.copy.action.csv')],
  [
    /^(Kombinierten )?JSON herunterladen$|^Download (Combined )?JSON$/iu,
    () => t('v2.copy.action.json'),
  ],
  [
    /^Evidence-Bundle herunterladen$|^Download Evidence Bundle$/iu,
    () => t('v2.copy.action.evidenceDownload'),
  ],
  [/^Bundle prüfen$|^Verify bundle$/iu, () => t('v2.copy.action.evidenceVerify')],
  [
    /^(?:Flowchart|Matrix) (?:als|as) (SVG|PNG)$/iu,
    (m) => t('v2.copy.action.asFormat', { format: m[1].toUpperCase() }),
  ],
  [/^Word herunterladen$|^Download Word$/iu, () => t('v2.copy.action.docx')],
  [
    /^Assessment importieren \(JSON\)$|^Import Assessment \(JSON\)$/iu,
    () => t('v2.copy.action.importStatus'),
  ],
  [/^Mapping-Export öffnen$|^Open mapping export$/iu, () => t('v2.copy.action.mapping')],
  [/^Register öffnen$|^Open (?:the )?register$/iu, () => t('v2.copy.action.register')],
  [
    /^Readiness-Report \/ OSCAL öffnen$|^Open readiness report \/ OSCAL$/iu,
    () => t('v2.copy.action.annex'),
  ],
  [/^Anhang-IV-Bericht öffnen$|^Open Annex IV report$/iu, () => t('v2.copy.action.annex')],
];
// Buttons that open a dialog or another view first carry no download arrow.
const OPENS = () => new Set(['mapping', 'register', 'annex'].map((k) => t(`v2.copy.action.${k}`)));
export function actionLabel(label) {
  const out = String(label || '');
  for (const [re, to] of LABELS) {
    const m = out.match(re);
    if (m) return to(m);
  }
  return out;
}

// One colour per real file format; backups are no formats.
const FORMAT_CLASS = {
  PDF: 'pdf',
  XLSX: 'xlsx',
  CSV: 'csv',
  JSON: 'json',
  DOCX: 'docx',
  SVG: 'svg',
  PNG: 'png',
  ZIP: 'zip',
  OSCAL: 'oscal',
};
const formatClass = (p) => FORMAT_CLASS[p] || 'other';
/** Format chips of a card badge ("PDF / XLSX" becomes two coloured chips). */
export function formatChips(h, badge) {
  const parts = String(badge || '')
    .split(/\s*\/\s*/u)
    .filter(Boolean);
  return h(
    'span',
    { class: 'fmt-row' },
    parts.map((p) => h('span', { class: `fmt fmt-${formatClass(p)}` }, p)),
  );
}

const value = (v) => (typeof v === 'function' ? v() : v);
/** Lay the wording over a registered card: getters, so every draw reads the current build state. */
export function applyExportCopy(card) {
  const copy = EXPORT_COPY[card.id];
  if (copy) {
    for (const key of [
      'title',
      'badge',
      'desc',
      'bullets',
      'contents',
      'contentsLabel',
      'audience',
      'note',
      'primaryAction',
      'labelModule',
      'refreshAfterRun',
    ]) {
      if (!(key in copy)) continue;
      Object.defineProperty(card, key, {
        get: () => value(copy[key]) ?? undefined,
        enumerable: true,
        configurable: true,
      });
    }
  }
  const opens = OPENS();
  for (const a of card.actions || []) {
    a.label = actionLabel(a.label);
    if (opens.has(a.label) && (a.icon == null || a.icon === 'download')) a.icon = 'chevron';
  }
  // „Sicherungen anzeigen“ only once a backup point exists.
  if (card.id === 'dsgvo-backup' && card.actions?.[0]) card.actions[0].when = hasBackupPoints;
  return card;
}
