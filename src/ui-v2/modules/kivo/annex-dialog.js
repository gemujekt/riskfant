// Annex IV report / OSCAL dialog of the Export-Center (card "cross-annex"). Two steps: pick a format
// (annotated with previewAnnexFormats from export/annex-export-run.js), build, and confirm before
// exporting a format that does not fit. The preselection is the first
// FITTING format and a non-fitting one is explained in plain language (details on hover).
import { h } from '../../lib/dom.js';
import { toast, dialog } from '../../shell/services.js';
import { t } from '../../lib/rkf.js';
import { ANNEX_FORMAT_ORDER, defaultAnnexFormat, annexReasonKey } from './status-model.js';

const RE = () => import('../../lib/real-exports.js');
const T = (k, fb = '') => {
  const v = t(k);
  return v && v !== k ? v : fb || k;
};
const FORMAT_KEY = {
  'annex-iv': 'annexIv',
  oscal: 'oscal',
  'oscal-split': 'oscalSplit',
  'operator-dossier': 'operatorDossier',
};

/** Note under a format that does not fit, or null. */
function reasonNote(info) {
  if (!info || info.applies !== false || !info.finding) return null;
  return h(
    'small',
    { class: 'warn', title: info.finding.detail || null },
    t('v2.kivo.annex.notApplicable', { reason: t(annexReasonKey(info.finding)) }),
  );
}

/**
 * Opens at once (no dead click while the applicability preview loads lazily). Until the
 * preview is in, the neutral OSCAL mapping is checked and a status line says the formats are being
 * checked; then the notes appear and the first fitting format is checked, unless the user picked one.
 */
export function annexDialog(preferred) {
  const fixed = preferred && ANNEX_FORMAT_ORDER.includes(preferred) ? preferred : null;
  let fmt = fixed || defaultAnnexFormat(null);
  let picked = Boolean(fixed);
  const inputs = {};
  const slots = {};
  const status = h(
    'p',
    { class: 'muted', role: 'status', 'aria-live': 'polite' },
    t('v2.kivo.annex.checking'),
  );
  const box = h(
    'div',
    { class: 'stack' },
    h('p', { class: 'muted' }, T('export.annex.dialog.intro')),
    status,
    h(
      'fieldset',
      { class: 'stack-s' },
      h('legend', {}, T('export.annex.dialog.formatLegend', 'Format')),
      ANNEX_FORMAT_ORDER.map((v) => {
        const k = FORMAT_KEY[v];
        inputs[v] = h('input', {
          type: 'radio',
          name: 'annex-fmt',
          value: v,
          checked: v === fmt ? true : null,
          onchange: () => {
            fmt = v;
            picked = true;
          },
        });
        slots[v] = h('span', {});
        return h(
          'label',
          { class: 'check', 'data-format': v },
          inputs[v],
          h(
            'span',
            {},
            h('b', {}, T(`export.annex.format.${k}`, v)),
            h('br'),
            h('small', { class: 'muted' }, T(`export.annex.format.${k}Desc`)),
            slots[v],
          ),
        );
      }),
    ),
  );
  dialog({
    title: t('v2.risiko.exp.annexTitle'),
    wide: true,
    body: box,
    actions: [
      { label: T('export.annex.dialog.cancel', 'Abbrechen') },
      {
        label: T('export.annex.dialog.export', 'Exportieren'),
        primary: true,
        run: () => {
          annexRun(fmt);
        },
      },
    ],
  });
  return RE()
    .then((m) => m.annexPreview())
    .catch(() => null)
    .then((map) => {
      // Updating a closed dialog's detached nodes is harmless; no extra guard needed.
      status.remove();
      for (const v of ANNEX_FORMAT_ORDER) {
        const note = reasonNote(map?.[v]);
        if (note) slots[v].append(h('br'), note);
      }
      if (!picked) {
        fmt = defaultAnnexFormat(map);
        inputs[fmt].checked = true;
      }
      return map;
    });
}

async function annexRun(format) {
  const m = await RE();
  const built = await m.annexBuild(format);
  if (!built) return;
  const { exportConfirmationFinding } = await import('../../../export/annex-consistency.js');
  const block = exportConfirmationFinding(built.doc && built.doc.integrity);
  const finish = () => {
    try {
      m.annexDownload(built);
    } catch (e) {
      console.warn(e);
      toast(T('export.annex.toast.failed', 'Der Export ist fehlgeschlagen.'), { kind: 'error' });
    }
  };
  if (!block) {
    finish();
    return;
  }
  const reco = built.stub?.recommendation || '';
  dialog({
    title: t('v2.risiko.exp.annexTitle'),
    body: h(
      'div',
      { class: 'stack' },
      h('p', {}, T('export.annex.dialog.confirmLead')),
      // Plain-language reason; the long explanation of the finding stays available on hover.
      h('p', { title: block.detail || null }, h('b', {}, t(annexReasonKey(block)))),
      reco ? h('p', {}, `${T('export.annex.dialog.confirmRecoLabel')}: ${reco}`) : null,
    ),
    actions: [
      {
        label: T('export.annex.dialog.confirmBack', 'Zurück'),
        run: () => {
          annexDialog(format);
        },
      },
      {
        label: T('export.annex.dialog.confirmProceed', 'Trotzdem exportieren'),
        primary: true,
        run: finish,
      },
    ],
  });
}
