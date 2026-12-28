// Help hub, legal hub, licence notice and data deletion dialogs.
import { leaveWithoutQuestion } from './unsaved.js';
import { fill, h, icon } from '../lib/dom.js';
import { moduleName } from '../lib/module-names.js';
import { store } from '../lib/store.js';
import { downloadFullBackup, exportProjectFile, workfileCount } from './flows.js';
import { t } from '../lib/rkf.js';
import { dialog, toast } from './services.js';
import { shortcutPrefs } from './shell.js';
import {
  helpCenter,
  licenseNoticeContent,
  imprintNode,
  privacyNode,
  thirdPartyNode,
  moduleDisclaimer,
} from './content.js';

export function openHelpHub(ctx, tab = 'guide') {
  const prefs = h(
    'label',
    { class: 'check' },
    h('input', {
      type: 'checkbox',
      checked: shortcutPrefs.singleKey ? true : null,
      onchange: (e) => {
        shortcutPrefs.singleKey = e.target.checked;
      },
    }),
    t('v2.shell.help.singleKeyToggle'),
    ' ',
    null,
  );
  // The help is a large view over the whole window: one navigation, one scrolling
  // content area, no tabs and no footer; Esc or the close button end it, the focus returns.
  const { el } = dialog({
    title: t('v2.shell.help.title'),
    size: 'full',
    actions: [],
    // The dialog itself takes the focus (no ring); Tab reaches search, contents and the text.
    initialFocus: (d) => d,
    body: helpCenter({
      start: tab,
      prefsToggle: prefs,
    }),
  });
  el.classList.add('help-hub');
}

// Opened from the legal information: the license notice as a calm reading view without a
// decision. Every section shows its full text including its enumerations (a) to (d).
export function licenseNoticeDialog() {
  const e = licenseNoticeContent();
  dialog({
    title: e.title,
    sub: e.meta,
    body: h(
      'div',
      { class: 'rkf-legal-content rkf-license-notice-read' },
      e.sections.map((s) =>
        h(
          'section',
          { class: 'rkf-legal-section' },
          h('h4', { class: 'rkf-legal-section-heading' }, s.heading),
          // A spaced hyphen stands for a dash in the license text; it is read like every other dash (lib/dom.js).
          h('p', { class: 'rkf-legal-para' }, s.body.replaceAll(' - ', ' \u2013 ')),
          Array.isArray(s.bullets) && s.bullets.length
            ? h(
                'ul',
                { class: 'rkf-license-notice-points' },
                s.bullets.map((x) => h('li', {}, x)),
              )
            : null,
        ),
      ),
    ),
    actions: [{ label: t('v2.shell.common.close'), primary: true }],
  });
}

export function moduleDisclaimerDialog(module, { onAccept } = {}) {
  const d = moduleDisclaimer(module);
  // Shown as start gate (onAccept): mandatory, not closable by backdrop or Esc.
  dialog({
    persistent: Boolean(onAccept),
    title: d.title,
    // The request to confirm only belongs to the start gate; read from the legal information it has no subtitle.
    sub: onAccept ? d.sub : null,
    // Titles already carry their number („1. Zweck …“, shared i18n): rendered as headings, never inside an <ol> (no double numbering).
    body: h(
      'div',
      { class: 'stack legal-points' },
      d.points.map((p) =>
        h('section', { class: 'stack-s' }, h('h4', {}, p.title), h('p', {}, p.text)),
      ),
    ),
    // As a start gate the notice needs a decision; opened for reading it only closes.
    actions: onAccept
      ? [
          { label: t('v2.shell.common.cancel') },
          { label: t('v2.shell.module.noticeAccept'), primary: true, run: () => onAccept() },
        ]
      : [{ label: t('v2.shell.common.close'), primary: true }],
  });
}

export function openLegalHub() {
  const tiles = [
    [
      'third',
      t('v2.shell.legal.thirdParty'),
      t('v2.shell.legal.thirdPartyDesc'),
      () => dialog({ title: t('v2.shell.legal.thirdParty'), wide: true, body: thirdPartyNode() }),
    ],
    [
      'license',
      t('v2.shell.legal.licenseNotice'),
      t('v2.shell.legal.licenseNoticeDesc'),
      licenseNoticeDialog,
    ],
    [
      'imprint',
      t('v2.shell.legal.imprint'),
      t('v2.shell.legal.imprintDesc'),
      () =>
        dialog({
          title: t('v2.shell.legal.imprint'),
          body: h('div', { class: 'legal-node' }, imprintNode()),
        }),
    ],
    [
      'privacy',
      t('v2.shell.legal.privacy'),
      t('v2.shell.legal.privacyDesc'),
      () =>
        dialog({
          title: t('v2.shell.legal.privacy'),
          body: h('div', { class: 'legal-node' }, privacyNode()),
        }),
    ],
    ...['threatAnalysis', 'euAiAct', 'dsgvo'].map((m) => [
      m,
      // The module name is the tile title (it never breaks at its hyphens); the kind of text follows below.
      moduleName(m),
      t('v2.shell.legal.moduleNoticeDesc'),
      () => moduleDisclaimerDialog(m),
    ]),
  ];
  dialog({
    title: t('v2.shell.legal.title'),
    wide: true,
    body: h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'tile-grid' },
        tiles.map(([, tt, d, run]) =>
          h(
            'button',
            { class: 'tile-btn', type: 'button', 'data-probe': '', onclick: run },
            h('b', {}, tt),
            h('span', { class: 'muted' }, d),
          ),
        ),
      ),
    ),
  });
}

export function deletionDialog() {
  // App texts in the interface language; empty when the key is missing, so the fallbacks below apply.
  const k = (key, ph) => {
    const v = t(key, ph);
    return v === key ? '' : v;
  };
  const counts = () => {
    const n = store.assessments().length;
    return [
      ['countAssessment', n],
      ['countWorkingFileLinks', workfileCount()],
    ].filter(([, c]) => c > 0); // only what exists; settings have their own checkbox
  };
  // Assessments the last full backup of this dialog cannot bring back. Deleting stays possible, but
  // only after a confirmation of its own.
  let notRestorable = [];
  const lossNotice = () =>
    notRestorable.length
      ? h(
          'div',
          { class: 'callout warn', role: 'alert' },
          icon('warn'),
          h(
            'div',
            { class: 'stack-s' },
            h('b', {}, t('v2.shell.deletion.notRestorable')),
            h(
              'ul',
              {},
              notRestorable.map((name) => h('li', {}, name)),
            ),
            h('span', {}, t('v2.shell.deletion.notRestorableHint')),
          ),
        )
      : null;
  const step1 = () => {
    const loss = h('div', {}, lossNotice());
    dialog({
      title: k('dataDeletion.title'),
      sub: k('dataDeletion.intro'),
      wide: true,
      body: h(
        'div',
        { class: 'stack' },
        counts().length
          ? h(
              'ul',
              { class: 'stack-s' },
              counts().map(([key, n]) => h('li', {}, k(`dataDeletion.${key}`, { n: String(n) }))),
            )
          : h('p', { class: 'muted' }, k('dataDeletion.emptyState')),
        // One way to back up first: the two buttons below (the intro above already names the scope).
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: async () => {
                const r = await downloadFullBackup();
                if (!r.ok) {
                  toast(k('dataDeletion.rawExportFailed'), { kind: 'error', ms: 6000 });
                  return;
                }
                notRestorable = r.notRestorable;
                fill(loss, lossNotice());
                if (notRestorable.length) return;
                toast(
                  r.complete && r.fileCount === 1
                    ? t('v2.shell.deletion.fullBackupAllDone')
                    : r.message,
                  { kind: r.complete ? 'success' : 'warning', ms: 6000 },
                );
              },
            },
            icon('download', 13),
            t('v2.shell.deletion.fullBackupDownload'),
          ),
          store.activeId !== null && h(
            'button',
            { class: 'btn', type: 'button', onclick: () => exportProjectFile() },
            icon('download', 13),
            k('dataDeletion.exportFirstProjectFile'),
          ),
          null,
        ),
        loss,
      ),
      actions: [
        { label: t('v2.shell.common.cancel') },
        {
          label: t('v2.shell.deletion.continueToConfirm'),
          danger: true,
          run: () => {
            setTimeout(step2);
          },
        },
      ],
    });
  };
  const step2 = () => {
    let ack = false;
    let lossAck = !notRestorable.length;
    dialog({
      title: k('dataDeletion.confirmHeading') || t('v2.shell.deletion.confirmHeading'),
      body: h(
        'div',
        { class: 'stack' },
        h(
          'div',
          { class: 'callout bad' },
          icon('warn'),
          h('span', {}, t('v2.shell.deletion.confirmWarning')),
        ),
        h(
          'label',
          { class: 'check' },
          h('input', {
            type: 'checkbox',
            onchange: (e) => {
              ack = e.target.checked;
            },
          }),
          t('v2.shell.deletion.ack'),
        ),
        lossNotice(),
        notRestorable.length
          ? h(
              'label',
              { class: 'check' },
              h('input', {
                type: 'checkbox',
                onchange: (e) => {
                  lossAck = e.target.checked;
                },
              }),
              t('v2.shell.deletion.ackNotRestorable'),
            )
          : null,
      ),
      actions: [
        {
          label: k('dataDeletion.back') || t('v2.shell.common.back'),
          run: () => setTimeout(step1),
        },
        {
          label: k('dataDeletion.confirmButton') || t('v2.shell.autosave.deletePermanently'),
          danger: true,
          run: () => {
            if (!ack || !lossAck) {
              toast(t('v2.shell.deletion.ackRequired'), { kind: 'warning' });
              return false;
            }
            const n = store.assessments().length + workfileCount();
            // The shared deletion transaction (lib/release-deletion.js), then the controlled reload.
            import('../lib/release-deletion.js')
              .then((m) => m.deleteAllLocalData())
              .then((r) => {
                document.querySelectorAll('dialog[open]').forEach((d) => {
                  d.close();
                  d.remove();
                });
                dialog({
                  title: r?.ok
                    ? k('dataDeletion.doneHeading')
                    : k('dataDeletion.failedHeading') || t('v2.shell.deletion.failedHeading'),
                  body: h(
                    'div',
                    { class: 'stack' },
                    h(
                      'p',
                      {},
                      r?.ok
                        ? k('dataDeletion.doneBody', { n: String(n) })
                        : k('dataDeletion.failedBody') || t('v2.shell.deletion.failedBody'),
                    ),
                    h('p', { class: 'faint' }, k('dataDeletion.reloadPending')),
                  ),
                  actions: [
                    {
                      label: k('dataDeletion.reloadButton') || t('v2.shell.deletion.reload'),
                      primary: true,
                      // Without the old address the next start opens the view of a new assessment.
                      run: () => {
                        history.replaceState(null, '', location.pathname + location.search);
                        leaveWithoutQuestion();
                        location.reload();
                      },
                    },
                  ],
                });
              });
            return;
          },
        },
      ],
    });
  };
  step1();
}
