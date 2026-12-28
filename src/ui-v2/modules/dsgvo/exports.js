import { exportCard } from '../../views/export-center.js';
// DSGVO-Check · export cards (Export-Center + module list on dsgvo/bericht), JSON import, backups.
// Gates follow the feature flags (pdfExport, xlsxExport, csvExport, jsonExport).
import { h, fmtDate } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { registerExport, registry } from '../../lib/registry.js';
import {
  prepareDSGVOImport,
  DSGVO_STATE_SCHEMA_VERSION,
} from '../../../steps/step6-dsgvo-report.js';
import {
  importErrorMessage,
  IMPORT_ERROR_CODES,
} from '../../../core/import/import-error-taxonomy.js';
import { t } from '../../lib/rkf.js';
import { tr, flatAnswers, normalizeGdprComplianceState } from './engine.js';
import { contentsDialog } from '../../lib/contents-dialog.js';
import { backups, restoreBackup, createBackup, applyImport, BACKUP_MAX } from './actions.js';

// PDF, XLSX and CSV come from the shared generators (lib/real-exports.js via lib/app-state-bridge.js).
const RE = () => import('../../lib/real-exports.js');
const go = (ctx, name, ...args) =>
  RE()
    .then((m) => m[name](...args))
    .catch((e) => {
      console.warn('[dsgvo export]', e);
      ctx.toast(t('v2.dsgvo.exports.actionFailed'), { kind: 'error' });
    });
const pdf = (ctx, lang, sections) => {
  ctx.toast(tr('gdpr.exp.pdfCreating', 'PDF wird erstellt …'));
  return go(ctx, 'gdprPdf', lang, sections);
};

export function registerDsgvoExports() {
  registerExport({
    id: 'dsgvo-pdf',
    file: 'real',
    module: 'dsgvo',
    audience: 'management',
    badge: 'PDF',
    feature: 'pdfExport',
    title: tr('gdpr.exp.pdf.title', 'PDF-Bericht'),
    desc: tr('gdpr.exp.pdf.desc', ''),
    bullets: [1, 2, 3, 4].map((n) => tr(`gdpr.exp.pdf.feat${n}`, '')),
    contents: [
      t('v2.dsgvo.exports.pdf.contents1'),
      t('v2.dsgvo.exports.pdf.contents2'),
      t('v2.dsgvo.exports.pdf.contents3'),
      t('v2.dsgvo.exports.pdf.contents4'),
      t('v2.dsgvo.exports.pdf.contents5'),
    ],
    actions: [
      {
        label: tr('gdpr.exp.pdf.btn', 'PDF herunterladen (DE)'),
        primary: true,
        feature: 'pdfExport',
        icon: 'download',
        run: (ctx) => pdf(ctx, 'de'),
      },
      {
        label: t('v2.gdpr.exportPdfEn'),
        feature: 'pdfExport',
        icon: 'download',
        run: (ctx) => pdf(ctx, 'en'),
      },
      {
        label: t('v2.berichte.choose'),
        feature: 'pdfExport',
        dialog: true,
        run: (ctx) =>
          contentsDialog({
            key: 'gdpr-pdf',
            title: t('v2.views.exports.cardTitle', {
              title: t('v2.copy.dsgvoPdf.title'),
              module: t('v2.copy.module.dsgvo'),
            }),
            load: async () => (await RE()).reportContents(['gdpr']),
            confirm: t('v2.risiko.exp.docx.create'),
            run: ({ lang, chosen }) => pdf(ctx, lang, chosen.gdpr),
          }),
      },
    ],
  });
  registerExport({
    id: 'dsgvo-xlsx',
    file: 'real',
    module: 'dsgvo',
    audience: 'audit',
    badge: 'XLSX',
    feature: 'xlsxExport',
    title: tr('gdpr.exp.xlsx.title', 'Excel-Arbeitsmappe'),
    desc: tr('gdpr.exp.xlsx.desc', ''),
    bullets: [1, 2, 3, 4].map((n) => tr(`gdpr.exp.xlsx.feat${n}`, '')),
    contents: [
      t('v2.dsgvo.exports.xlsx.contents1'),
      t('v2.dsgvo.exports.xlsx.contents2'),
      t('v2.dsgvo.exports.xlsx.contents3'),
    ],
    actions: [
      {
        label: tr('gdpr.exp.xlsx.btn', 'Excel herunterladen'),
        primary: true,
        feature: 'xlsxExport',
        icon: 'download',
        run: (ctx) => go(ctx, 'gdprXlsx'),
      },
      {
        label: t('v2.berichte.choose'),
        feature: 'xlsxExport',
        dialog: true,
        run: (ctx) =>
          contentsDialog({
            key: 'gdpr-xlsx',
            title: t('v2.copy.dsgvoXlsx.title'),
            sub: t('v2.berichte.dialog.subXlsx'),
            load: async () => (await RE()).workbookContents('gdpr'),
            languages: false,
            confirm: t('v2.risiko.exp.docx.create'),
            run: ({ chosen }) => go(ctx, 'gdprXlsx', chosen.gdpr),
          }),
      },
    ],
  });
  registerExport({
    id: 'dsgvo-csv',
    file: 'real',
    module: 'dsgvo',
    audience: 'audit',
    badge: 'CSV',
    feature: 'csvExport',
    title: tr('gdpr.exp.csv.title', 'CSV-Export (Excel-kompatibel)'),
    desc: tr('gdpr.exp.csv.desc', ''),
    bullets: [1, 2, 3, 4].map((n) => tr(`gdpr.exp.csv.feat${n}`, '')),
    contents: [
      t('v2.dsgvo.exports.csv.contents1'),
      t('v2.dsgvo.exports.csv.contents2'),
      t('v2.dsgvo.exports.csv.contents3'),
    ],
    actions: [
      {
        label: tr('gdpr.exp.csv.btn', 'CSV herunterladen'),
        primary: true,
        feature: 'csvExport',
        icon: 'download',
        run: (ctx) => {
          ctx.toast(t('v2.gdpr.csvCreating'));
          go(ctx, 'gdprCsv');
        },
      },
    ],
  });
  registerExport({
    id: 'dsgvo-json',
    file: 'real',
    module: 'dsgvo',
    audience: 'sicherung',
    badge: 'JSON',
    feature: 'jsonExport',
    title: tr('gdpr.exp.json.title', 'Assessment-Status'),
    desc: tr('gdpr.exp.json.desc', ''),
    bullets: [1, 2, 3, 4].map((n) => tr(`gdpr.exp.json.feat${n}`, '')),
    contents: [
      t('v2.dsgvo.exports.json.contents1', { version: DSGVO_STATE_SCHEMA_VERSION }),
      t('v2.dsgvo.exports.json.contents2'),
      t('v2.dsgvo.exports.json.contents3'),
    ],
    actions: [
      {
        label: tr('gdpr.exp.json.btn', 'JSON herunterladen'),
        primary: true,
        feature: 'jsonExport',
        icon: 'download',
        run: (ctx) => go(ctx, 'gdprJson'),
      },
    ],
  });
  registerExport({
    id: 'dsgvo-import',
    file: 'none',
    module: 'dsgvo',
    audience: 'sicherung',
    badge: 'JSON',
    feature: 'jsonExport',
    title: tr('gdpr.exp.import.title', 'Assessment-Import'),
    desc: tr('gdpr.exp.import.desc', ''),
    bullets: [1, 2, 3, 4].map((n) => tr(`gdpr.exp.import.feat${n}`, '')),
    actions: [
      {
        label: tr('gdpr.exp.import.btn', 'Assessment importieren (JSON)'),
        primary: true,
        feature: 'jsonExport',
        icon: 'upload',
        run: pickImport,
      },
    ],
  });
  registerExport({
    id: 'dsgvo-backup',
    file: 'none',
    module: 'dsgvo',
    audience: 'sicherung',
    badge: 'Sicherung',
    title: tr('gdpr.exp.backup.title', 'Sicherung wiederherstellen'),
    desc: tr('gdpr.exp.backup.desc', ''),
    bullets: [1, 2, 3].map((n) => tr(`gdpr.exp.backup.feat${n}`, '')),
    contents: [
      t('v2.dsgvo.exports.backup.contents1', { max: BACKUP_MAX }),
      t('v2.dsgvo.exports.backup.contents2'),
    ],
    actions: [
      {
        label: tr('gdpr.exp.backup.btn', 'Sicherungen anzeigen'),
        primary: true,
        icon: 'history',
        run: backupsDialog,
        probe: true,
      },
      {
        label: t('v2.dsgvo.backup.create'),
        icon: 'save',
        run: (ctx) => {
          createBackup('manual');
          ctx.toast(t('v2.dsgvo.backup.created'), { saved: true });
        },
      },
    ],
  });
}

// ── Import ────────────────────────────────────────────────────────────────
function pickImport(ctx) {
  const inp = h('input', {
    type: 'file',
    accept: '.json,application/json',
    css: { display: 'none' },
  });
  inp.addEventListener('change', async () => {
    const file = inp.files?.[0];
    inp.value = '';
    inp.remove();
    if (file) await importFile(ctx, file);
  });
  document.body.append(inp);
  inp.click();
}

/** Same rules as describeGdprImportWarnings in steps/step6-dsgvo-report.js (wording from i18n). */
function describeWarnings(errors) {
  const kinds = new Set();
  const secs = [];
  for (const err of errors) {
    const s = String(err || '');
    const m = s.match(/(?:Unbekannte Sektion|unknown section) '([^']*)'/);
    if (m) {
      if (!secs.includes(m[1])) secs.push(m[1]);
    } else if (/Unbekannte Fragen|unknown questions/.test(s)) kinds.add('unknownQuestions');
    else if (/Unbekannte Antwortwerte|unknown answer values/.test(s)) kinds.add('unknownValues');
    else if (/riskLevel/.test(s)) kinds.add('unknownRisk');
    else if (/Zu viele Einträge|too many entries/.test(s)) kinds.add('tooMany');
    else if (/gültige (?:Zahl|Abschnittsnummer)|valid (?:number|section number)/.test(s))
      kinds.add('invalidNumber');
    else if (/muss ein Objekt sein|must be an object/.test(s)) kinds.add('invalidStructure');
    else kinds.add('other');
  }
  const items = [];
  if (secs.length)
    items.push(
      tr(
        secs.length === 1
          ? 'gdpr.importWarnings.unknownSection'
          : 'gdpr.importWarnings.unknownSections',
        '',
      ).replace(
        '{names}',
        secs
          .map((v) => tr('gdpr.importWarnings.quoted', '„{value}“').replace('{value}', v))
          .join(', '),
      ),
    );
  for (const k of [
    'unknownQuestions',
    'unknownValues',
    'unknownRisk',
    'invalidNumber',
    'tooMany',
    'invalidStructure',
    'other',
  ])
    if (kinds.has(k)) items.push(tr(`gdpr.importWarnings.${k}`, k));
  return tr('gdpr.importWarningsBody', '').replace('{items}', items.join(', '));
}

export async function importFile(ctx, file) {
  let value;
  try {
    if (file.size > 10 * 1024 * 1024) {
      ctx.toast(importErrorMessage(IMPORT_ERROR_CODES.TOO_LARGE, {}, tr), {
        kind: 'error',
      });
      return;
    }
    const text = await file.text();
    try {
      value = JSON.parse(text);
    } catch {
      ctx.toast(importErrorMessage(IMPORT_ERROR_CODES.NOT_JSON, {}, tr), {
        kind: 'error',
        ms: 6000,
      });
      return;
    }
  } catch {
    ctx.toast(importErrorMessage(IMPORT_ERROR_CODES.READ_FAILED, {}, tr), {
      kind: 'error',
    });
    return;
  }
  let res;
  try {
    res = prepareDSGVOImport(value);
  } catch (e) {
    console.warn(e);
    ctx.toast(
      tr(
        'gdpr.importUnexpected',
        'Import fehlgeschlagen: Beim Einlesen ist ein unerwarteter Fehler aufgetreten.',
      ),
      { kind: 'error' },
    );
    return;
  }
  if (!res.ok) {
    const msg = importErrorMessage(res.code, res.params || {}, tr);
    if (res.code === IMPORT_ERROR_CODES.WRONG_FORMAT) ctx.toast(msg, { kind: 'error', ms: 7000 });
    else if (res.code === IMPORT_ERROR_CODES.FUTURE_VERSION)
      ctx.toast(msg, { kind: 'error', ms: 7000 });
    else if (res.code === IMPORT_ERROR_CODES.SCHEMA_INVALID)
      ctx.toast(msg, { kind: 'error', ms: 7000 });
    else ctx.toast(msg, { kind: 'error', ms: 7000 });
    return;
  }
  const { sanitized, warnings } = res.prepared;
  const fileCompliance =
    value?.gdpr?.compliance && typeof value.gdpr.compliance === 'object'
      ? normalizeGdprComplianceState(value.gdpr.compliance)
      : null;
  const nCompliance = fileCompliance ? Object.keys(fileCompliance.controls).length : 0;
  const proceedReplace = () => {
    const hasData =
      Object.keys(flatAnswers(store.doc.gdpr || {})).length ||
      Object.keys(store.doc.project || {}).length;
    let keep = Boolean(fileCompliance);
    const apply = () => {
      try {
        const kept = applyImport(sanitized, { keepCompliance: keep ? fileCompliance : null });
        ctx.toast(
          kept
            ? tr(
                'gdpr.importSuccess',
                'DSGVO-Bewertung importiert. Ihre vorherigen DSGVO-Antworten finden Sie in der Sicherungsliste im Bereich „DSGVO“.',
              )
            : tr('gdpr.importSuccessNoBackup', 'DSGVO-Bewertung importiert.'),
          { saved: true, ms: 6000 },
        );
      } catch (e) {
        console.warn(e);
        ctx.toast(
          String(e?.message || '').includes('backup')
            ? t('v2.gdpr.importBackupFailed')
            : tr(
                'gdpr.importApplyFailed',
                'Import fehlgeschlagen: Die Daten konnten nicht vollständig übernommen werden.',
              ),
          { kind: 'error' },
        );
      }
    };
    const cancel = () => ctx.toast(t('v2.dsgvo.import.canceled'), {});
    ctx.dialog({
      title: t('v2.dsgvo.import.replaceTitle'),
      sub: hasData ? t('v2.dsgvo.import.replaceSub') : t('v2.dsgvo.import.applySub'),
      body: h(
        'div',
        { class: 'stack' },
        h(
          'dl',
          { class: 'kv' },
          h('dt', {}, t('v2.dsgvo.import.current')),
          h(
            'dd',
            {},
            store.doc.system?.name || store.doc.project?.name || t('v2.dsgvo.import.newAssessment'),
          ),
          h('dt', {}, t('v2.dsgvo.import.new')),
          h('dd', {}, sanitized.project?.name || file.name),
          h('dt', {}, t('v2.dsgvo.import.answersInFile')),
          h('dd', { class: 'num' }, String(Object.keys(sanitized.gdpr?.answers || {}).length)),
        ),
        h('p', { class: 'callout info' }, t('v2.dsgvo.import.backupNote')),
        nCompliance
          ? h(
              'div',
              { class: 'callout info stack-s' },
              h('b', {}, t('v2.dsgvo.import.complianceCount', { n: nCompliance })),
              h('span', {}, t('v2.dsgvo.import.complianceDiscarded')),
              h(
                'label',
                { class: 'check' },
                h('input', {
                  type: 'checkbox',
                  checked: true,
                  onchange: (e) => {
                    keep = e.target.checked;
                  },
                }),
                t('v2.dsgvo.import.complianceKeep'),
              ),
            )
          : null,
      ),
      actions: [
        { label: tr('gdpr.disclCancelBtn', 'Abbrechen'), run: cancel },
        {
          label: hasData ? t('v2.dsgvo.import.replace') : t('v2.dsgvo.import.apply'),
          primary: true,
          run: apply,
        },
      ],
    });
  };
  if (warnings.length) {
    ctx.dialog({
      title: tr('gdpr.importWarnings', 'Import-Warnungen'),
      body: h(
        'div',
        { class: 'stack' },
        h('p', {}, describeWarnings(warnings)),
        h('p', {}, tr('gdpr.importContinue', 'Trotzdem importieren?')),
        h(
          'details',
          { class: 'disc' },
          h('summary', {}, t('v2.dsgvo.import.technicalDetails')),
          h(
            'ul',
            { class: 'disc-b' },
            warnings.slice(0, 30).map((w) => h('li', { class: 'mono' }, String(w))),
          ),
        ),
      ),
      actions: [
        {
          label: tr('gdpr.disclCancelBtn', 'Abbrechen'),
          run: () => ctx.toast(t('v2.dsgvo.import.canceled'), {}),
        },
        {
          label: tr('gdpr.importAnyway', 'Trotzdem importieren'),
          danger: true,
          run: () => {
            setTimeout(proceedReplace);
          },
        },
      ],
    });
  } else proceedReplace();
}

// ── Backups ──────────────────────────────────────────────────────────────
export function backupsDialog(ctx) {
  const reason = (r) =>
    r === 'reset'
      ? tr('gdpr.backup.reason.reset', 'Reset')
      : r === 'manual'
        ? tr('gdpr.backup.reason.manual', 'Manuell')
        : r === 'pre-import'
          ? t('v2.dsgvo.backup.reasonPreImport')
          : r;
  const list = backups();
  const d = ctx.dialog({
    title: tr('gdpr.backup.title', 'Sicherung wiederherstellen'),
    sub: t('v2.dsgvo.backup.dialogSub', { max: BACKUP_MAX }),
    body: list.length
      ? h(
          'ul',
          { class: 'ds-backups' },
          list.map((b, i) =>
            h(
              'li',
              { class: 'spread' },
              h(
                'span',
                { class: 'stack-s' },
                h('b', {}, fmtDate(b.at, { dateStyle: 'medium', timeStyle: 'medium' })),
                h(
                  'span',
                  { class: 'faint' },
                  t('v2.dsgvo.backup.entry', {
                    reason: reason(b.reason),
                    n: Object.keys(flatAnswers(b.gdpr)).length,
                    extras: `${b.gdpr.compliance ? t('v2.dsgvo.backup.withCompliance') : ''}${b.gdpr.finalizedAt ? t('v2.dsgvo.backup.withFinal') : ''}`,
                  }),
                ),
              ),
              h(
                'button',
                {
                  class: 'btn s',
                  type: 'button',
                  onclick: () => {
                    d.close();
                    ctx.confirm({
                      title: tr('gdpr.backup.restoreTitle', 'Sicherung wiederherstellen'),
                      text: tr(
                        'gdpr.backup.restoreBody',
                        'Aktuelle Daten werden mit der Sicherung überschrieben. Fortfahren?',
                      ),
                      confirmLabel: tr('gdpr.backup.restoreConfirm', 'Wiederherstellen'),
                      onConfirm: () => {
                        if (restoreBackup(i))
                          ctx.toast(tr('gdpr.backup.restored', 'Sicherung wiederhergestellt ✓'), {
                            saved: true,
                          });
                      },
                    });
                  },
                  'data-probe': '',
                },
                tr('gdpr.backup.restoreBtn', 'Wiederherstellen'),
              ),
            ),
          ),
        )
      : h('p', { class: 'muted' }, tr('gdpr.backup.none', 'Keine Sicherungen vorhanden.')),
    actions: [
      {
        label: t('v2.dsgvo.backup.create'),
        run: () => {
          createBackup('manual');
          ctx.toast(t('v2.dsgvo.backup.created'), { saved: true });
        },
      },
      { label: t('v2.dsgvo.backup.close'), primary: true },
    ],
  });
}

// ── Module card list (used on dsgvo/bericht) ──────────────────────────────
const listJoin = (items) =>
  items.length < 2
    ? items.join('')
    : `${items.slice(0, -1).join(', ')} ${t('v2.dsgvo.exports.and')} ${items[items.length - 1]}`;

export function exportCards(ctx) {
  const cards = registry.exports.filter((c) => c.module === 'dsgvo');
  // Same card as the Export-Center (views/export-center.js): one look and one order everywhere.
  const grid = h(
    'div',
    { class: 'xc-cards' },
    cards.map((c) => exportCard(c, ctx, { showModule: false })),
  );
  const wrap = h('div', { class: 'stack' }, grid);
  // Cross-module exports that carry the GDPR part, named only when this build contains them.
  const cross = [
    ['docxExport', 'v2.dsgvo.exports.crossDocx'],
    ['evidenceBundleExport', 'v2.dsgvo.exports.crossEvidence'],
    ['jsonExport', 'v2.dsgvo.exports.crossJson'],
  ].map(([, k]) => t(k));
  if (cross.length)
    wrap.append(
      h('p', { class: 'faint' }, t('v2.dsgvo.exports.crossModule', { items: listJoin(cross) })),
    );
  return wrap;
}
