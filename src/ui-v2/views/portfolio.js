// Portfolio as a steering view: result columns per module, search, sorting, filters, actions and
// exception dialogs. The table shows the assessments of the persistent workspace (lib/store.js);
// figures and result columns are computed per row from its document. Create, open, rename,
// duplicate, delete, package, working-file and project import act on the workspace (texts:
// portfolio/i18n-portfolio.js, assessment-package.js, file-workspace.js).
import { h, icon, fill, clear, fmtDate } from '../lib/dom.js';
import { moduleName } from '../lib/module-names.js';
import { registerView } from '../lib/registry.js';
import { store } from '../lib/store.js';
import { classBadge } from '../modules/kivo/ui.js';
import { ensureRuntime, aiact } from '../modules/kivo/runtime.js';
import { THREAT_CATALOG, t } from '../lib/rkf.js';
import { lang } from '../lib/lang.js';
import { storagePortfolioText } from '../../i18n/storage-portfolio.js';
import { __PORTFOLIO_I18N__ } from '../../portfolio/i18n-portfolio.js';
import {
  assessmentMeta,
  setAssessmentMeta,
  dropAssessmentMeta,
  uniqueAssessmentName,
  docName,
  exportProjectFile,
  projectImportDialog,
  exportPackage,
  registerNotesOption,
  hasFileAccess,
  workfilesAvailable,
  detachWorkfile,
  workfileLink,
  onWorkfileChange,
  linkWorkfileDialog,
  reloadWorkfileLinks,
} from '../shell/flows.js';

// Packages, vaults and working files through the adapter lib/release-files.js.
const releaseFiles = () => import('../lib/release-files.js');
import { openProjectMenu } from '../shell/menus.js';
import { profileLabels } from '../modules/risiko/model.js';
import * as SP from '../../threat-profiles/system-profile-model.js';
import {
  summarizeThreatAssessments,
  buildMatrixItem,
} from '../../services/threat-assessment-status.js';
import { getActiveRiskModel } from '../../data/risk-model/index.js';
import { normalizeMeasure } from '../../measures/measure-model.js';
import {
  countMeasures,
  OVERDUE_TONE,
  reviewsOverdueKey,
} from '../modules/risiko/measure-counts.js';
import {
  assessmentStateOf,
  threatProgressOf,
  dpiaVerdictOf,
  gdprPercentOf,
  euClassOf,
  euOpenFactsOf,
  DPIA_REQUIRED_STATUSES,
} from './portfolio-status.js';
import { displayAssessmentName } from '../lib/assessment-name.js';
import { portfolioSummary } from '../lib/portfolio-summary.js';

const fillPh = (s, ph = {}) => String(s ?? '').replace(/\{(\w+)\}/g, (m, k) => ph[k] ?? m);
// Texts of the shared portfolio dictionary (portfolio/i18n-portfolio.js) in the interface language.
const P = (k, ph) => {
  const v =
    (lang() === 'en' ? __PORTFOLIO_I18N__.EN?.[k] : null) ?? __PORTFOLIO_I18N__.DE?.[k] ?? null;
  return v == null ? '' : fillPh(v, ph);
};
const classLabel = () => ({
  prohibited: [t('v2.views.eu.prohibited'), 'krit'],
  high: [t('v2.views.eu.high'), 'high'],
  'high-risk': [t('v2.views.eu.high'), 'high'],
  limited: [t('v2.views.eu.limited'), 'med'],
  minimal: [t('v2.views.eu.minimal'), 'low'],
  gpai: [t('v2.views.eu.gpai'), 'info'],
  gpaiModel: [t('v2.views.eu.gpaiModel'), 'info'],
  gpaiModelSystemicRisk: [t('v2.views.eu.gpaiModelSystemicRisk'), 'info'],
  productManufacturer: [t('v2.views.eu.productManufacturer'), 'info'],
  manufacturerOnly: [t('v2.views.eu.productManufacturer'), 'info'],
  authorisedRepresentative: [t('v2.views.eu.authorisedRepresentative'), 'info'],
});
const cleanName = (n) => displayAssessmentName(n);
const closeDialogs = () =>
  document.querySelectorAll('dialog[open]').forEach((d) => {
    d.close();
    d.remove();
  });

// Texts of the assessment package dialogs (src/portfolio/assessment-package.js, localText(de, …)).
// The file hint does not name the vault file extension.
let pkgTextCache = null;
const pkgText = () =>
  (pkgTextCache ??= {
    importTitle: t('v2.views.pkg.importTitle'),
    importIntro: t('v2.views.pkg.importIntro'),
    drop: t('v2.views.pkg.drop'),
    dropHint: t('v2.views.pkg.dropHint'),
    checking: t('v2.views.pkg.checking'),
    vaultDetected: t('v2.views.pkg.vaultDetected'),
    keyTitle: t('v2.views.pkg.keyTitle'),
    keyButton: t('v2.views.pkg.keyButton'),
    noKey: t('v2.views.pkg.noKey'),
    vaultOk: t('v2.views.pkg.vaultOk'),
    readFailed: t('v2.views.pkg.readFailed'),
    source: t('v2.views.pkg.source'),
    snapshot: t('v2.views.pkg.snapshot'),
    scope: t('v2.views.pkg.scope'),
    scopeFull: t('v2.views.pkg.scopeFull'),
    catalog: t('threatCatalog.title'),
    modules: t('v2.views.pkg.modules'),
    nameConflict: t('v2.views.pkg.nameConflict'),
    nameConflictBody: (n) => t('v2.views.pkg.nameConflictBody', { name: n }),
    adjusted: t('v2.views.pkg.adjusted'),
    catalogConflict: t('v2.views.pkg.catalogConflict'),
    catalogConflictBody: t('v2.views.pkg.catalogConflictBody'),
    reportOnly: t('v2.views.pkg.reportOnly'),
    nameRequired: t('v2.views.pkg.nameRequired'),
    modeTitle: t('v2.views.pkg.modeTitle'),
    modeHint: t('v2.views.pkg.modeHint'),
    modeHelp: t('v2.views.pkg.modeHelp'),
    pending: t('v2.views.pkg.pending'),
    busy: t('v2.views.pkg.busy'),
    modes: [
      {
        id: 'file',
        label: t('v2.views.common.workingFile'),
        badge: t('v2.views.common.recommendedLower'),
        body: t('v2.views.pkg.mode.file.body'),
        help: t('v2.views.pkg.mode.file.help'),
        ready: t('v2.views.pkg.mode.file.ready'),
        done: t('v2.views.pkg.mode.file.done'),
        storage: t('v2.views.common.workingFile'),
      },
      {
        id: 'vault',
        label: t('v2.views.common.encryptedVault'),
        badge: t('v2.views.pkg.mode.vault.badge'),
        body: t('v2.views.pkg.mode.vault.body'),
        help: t('v2.views.pkg.mode.vault.help'),
        ready: t('v2.views.pkg.mode.vault.ready'),
        done: t('v2.views.pkg.mode.vault.done'),
        storage: t('v2.views.common.vault'),
      },
      {
        id: 'browser',
        label: t('v2.views.pkg.mode.browser.label'),
        badge: t('v2.views.pkg.mode.browser.badge'),
        body: t('v2.views.pkg.mode.browser.body'),
        help: t('v2.views.pkg.mode.browser.help'),
        ready: t('v2.views.pkg.mode.browser.ready'),
        done: t('v2.views.pkg.mode.browser.done'),
        storage: t('v2.views.common.browserOnly'),
      },
    ],
    whatTitle: t('v2.views.pkg.whatTitle'),
    what: [
      [t('v2.views.common.workingFile'), t('v2.views.pkg.what.fileBody')],
      [t('v2.views.common.vault'), t('v2.views.pkg.what.vaultBody')],
      [t('v2.views.pkg.what.browser'), t('v2.views.pkg.what.browserBody')],
    ],
    // Export
    exportTitle: t('v2.views.pkgExport.title'),
    scopeTitle: t('v2.views.pkgExport.scopeTitle'),
    scopeIntro: t('v2.views.pkgExport.scopeIntro'),
    moduleDefs: [
      ['basis', t('v2.views.pkgExport.mod.basis'), t('v2.views.pkgExport.mod.basisDesc')],
      [
        'versioning',
        t('v2.views.pkgExport.mod.versioning'),
        t('v2.views.pkgExport.mod.versioningDesc'),
      ],
      ['threats', t('v2.views.pkgExport.mod.threats'), t('v2.views.pkgExport.mod.threatsDesc')],
      ['summary', t('v2.views.pkgExport.mod.summary'), t('v2.views.pkgExport.mod.summaryDesc')],
      ['compare', t('v2.views.pkgExport.mod.compare'), t('v2.views.pkgExport.mod.compareDesc')],
      ['euAiAct', t('v2.views.common.euAiAct'), t('v2.views.pkgExport.mod.euAiActDesc')],
      ['gdpr', t('v2.views.common.gdpr'), t('v2.views.pkgExport.mod.gdprDesc')],
    ],
    snapshotRow: [
      t('v2.views.pkgExport.snapshot'),
      t('v2.views.pkgExport.snapshotBody'),
      t('v2.views.pkgExport.snapshotBadge'),
    ],
    formatTitle: t('v2.views.pkgExport.formatTitle'),
    formatIntro: t('v2.views.pkgExport.formatIntro'),
    formats: [
      [
        'json',
        t('v2.views.pkgExport.fmt.json'),
        t('v2.views.pkgExport.fmt.jsonDesc'),
        t('v2.views.pkgExport.fmt.jsonBadge'),
      ],
      [
        'vault',
        t('v2.views.common.encryptedVault'),
        t('v2.views.pkgExport.fmt.vaultDesc'),
        t('v2.views.pkgExport.fmt.vaultBadge'),
      ],
    ],
    infoTitle: t('v2.views.pkgExport.infoTitle'),
    info: [
      [
        t('v2.views.pkgExport.info.format'),
        t('v2.views.pkgExport.info.formatBody'),
        t('v2.views.pkgExport.info.formatBadge'),
      ],
      [
        t('v2.views.pkgExport.info.catalogs'),
        t('v2.views.pkgExport.info.catalogsBody'),
        t('v2.views.pkg.reportOnly'),
      ],
      [
        t('v2.views.pkgExport.info.encryption'),
        t('v2.views.pkgExport.info.encryptionBody'),
        t('v2.views.pkgExport.info.encryptionBadge'),
      ],
    ],
    exportBtn: t('v2.views.pkgExport.button'),
    noModule: t('v2.views.pkgExport.noModule'),
    creating: t('v2.views.pkgExport.creating'),
    encrypting: t('v2.views.pkgExport.encrypting'),
    exported: t('v2.views.pkgExport.exported'),
    vaultExported: t('v2.views.pkgExport.vaultExported'),
  });
// Texts of „Arbeitsdatei öffnen“ (src/portfolio/file-workspace.js, fileText(de, …)).
let wfCache = null;
const wf = () =>
  (wfCache ??= {
    opened: t('v2.views.workfile.opened'),
    openedVault: t('v2.views.workfile.openedVault'),
    notWorkingFile: t('v2.views.workfile.notWorkingFile'),
    keyMismatch: t('v2.views.workfile.keyMismatch'),
    permission: t('v2.views.workfile.permission'),
    browser: t('v2.views.workfile.browser'),
    already: (n) => t('v2.views.workfile.already', { name: n }),
  });

// ── Threat catalogue of a package ───────────────────────────────────────────────────────────
// Catalogue schema 3.1 keeps merged threats in catalog.json (status retired): they never count.
const ACTIVE_THREATS = (THREAT_CATALOG?.threats || []).filter(
  (x) => x?.status !== 'retired',
).length;
/** Catalogue version as a date ("YYYY.MM.DD.n" → "DD.MM.YYYY"); other versions stay as they are. */
function catalogDate(version) {
  const m = String(version || '').match(/^(\d{4})\.(\d{1,2})\.(\d{1,2})/);
  const iso = m ? `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}` : '';
  return iso && Number(m[3]) > 0 && !Number.isNaN(new Date(`${iso}T12:00:00`).getTime())
    ? fmtDate(iso)
    : String(version || '');
}
/** The catalogue a package was assessed with: its own catalogue, else the version it is pinned to. */
function packageCatalogLine(doc) {
  const own = Array.isArray(doc?.threatCatalog?.threats) ? doc.threatCatalog.threats : null;
  const version = doc?.contentVersion?.catalog?.version || THREAT_CATALOG?.version || '';
  const n = own
    ? own.filter((x) => x?.status !== 'retired').length
    : version === THREAT_CATALOG?.version
      ? ACTIVE_THREATS
      : 0;
  const date = catalogDate(version) || t('v2.shell.common.notAvailable');
  return n ? t('v2.risiko.pkg.catalogLine', { n, date }) : t('v2.risiko.cmp.catalogAsOf', { date });
}

/** Guided system profile of a package in words. */
function packageProfileLine(doc) {
  const stored = SP.normalizeSystemProfile(doc?.project?.systemProfile);
  return stored && SP.hasProfileSelection(stored)
    ? profileLabels(stored).join(', ')
    : t('v2.risiko.pkg.noSystemProfile');
}

// ── Data: assessments of the workspace ────────────────────────────────────────────────────────
const MODULES = () => ({
  threatAnalysis: true,
  euAiAct: true,
  dsgvo: true,
});
const residualAssessed = (d, model) => {
  try {
    return (
      summarizeThreatAssessments(Object.values(d.assessments || {}), model).residualAssessed > 0
    );
  } catch {
    return false;
  }
};
// Residual threats in the bands high and critical. The stored summary wins; a document without one
// (after a project file import) is counted from its assessments with the shared status reader.
const residualTop = (d, model) => {
  const stored = d.summary;
  if (stored && (stored.criticalResidual != null || stored.highResidual != null)) {
    return { critical: stored.criticalResidual || 0, high: stored.highResidual || 0 };
  }
  const top = { critical: 0, high: 0 };
  try {
    for (const entry of Object.values(d.assessments || {})) {
      if (!entry || typeof entry !== 'object' || entry.relevant !== true) continue;
      const band = buildMatrixItem(entry, model).residual?.band;
      const id = band && typeof band === 'object' ? band.id : band;
      if (id === 'critical' || id === 'high') top[id] += 1;
    }
  } catch {
    return { critical: 0, high: 0 };
  }
  return top;
};
// Running EU AI Act check of the open assessment (slice 'aiact'): a document that carries answers
// only (after a project file import) gets its class from there. Reads, never writes.
function liveEuSlice(it) {
  if (!it.active) return null;
  try {
    ensureRuntime(store);
    return aiact();
  } catch {
    return null;
  }
}
/** One table row from an assessment of the workspace, computed from that row's document. */
function rowOf(it) {
  // Without a readable document there are no figures, never the ones of an empty assessment.
  if (it.unreadable)
    return { id: it.id, name: it.name, unreadable: it.unreadable, updatedAt: it.updatedAt };
  const d = it.doc || {};
  const eu = euClassOf(d, liveEuSlice(it));
  // The guided system profile as the document stores it; no tag without one, so a row never shows
  // "Standardprofil" regardless of its system profile.
  const sysProfile = SP.normalizeSystemProfile(d.project?.systemProfile);
  const hasSysProfile = Boolean(sysProfile && SP.hasProfileSelection(sysProfile));
  // Same reader as the shared portfolio (progress-extract): reviewed of the visible population.
  const progress = threatProgressOf(d);
  const decided = progress.reviewed;
  const meas = (Array.isArray(d.measures?.items) ? d.measures.items : []).map((m) => {
    try {
      return normalizeMeasure(m) || m;
    } catch {
      return m;
    }
  });
  const meta = assessmentMeta(it.id);
  const wl = workfileLink(it.id);
  const cv = d.contentVersion?.catalog?.version;
  // Each row is counted with the risk model of its own assessment.
  const riskModel = store.riskModelOf(it.id) || getActiveRiskModel();
  const top = residualTop(d, riskModel);
  return {
    id: it.id,
    name: it.name || docName(d),
    active: it.active,
    dataset: it.dataset,
    version: d.versioning?.current || d.docVersion || 'v1.0',
    updatedAt: it.updatedAt,
    createdAt: it.createdAt,
    threats: [decided, progress.total],
    // complete | active | new over the bundled modules (portfolio-status.js).
    state: assessmentStateOf(d, MODULES(), riskModel),
    // "kein Hoch/Kritisch" only when residual risk was actually assessed (shared status reader).
    residualLevel: top.critical ? 'critical' : top.high ? 'high' : residualAssessed(d, riskModel) ? 'ok' : 'none',
    highestResidual: top.critical
      ? t('v2.views.pf.residual.critical', { n: top.critical })
      : top.high
        ? t('v2.views.pf.residual.high', { n: top.high })
        : residualAssessed(d, riskModel)
          ? t('v2.views.pf.residual.none')
          : decided
            ? t('v2.views.pf.residual.notAssessed')
            : t('v2.shell.common.notAvailable'),
    eu: eu.cls,
    euStarted: eu.started,
    euOpen: eu.cls ? euOpenFactsOf(d) : 0,
    // Counted from the answers, like the GDPR Check itself (portfolio-status.js).
    gdprPct: gdprPercentOf(d),
    // One DPIA verdict with the GDPR Check (shared banner model, "erforderlich und vorhanden").
    ...(() => {
      const v = dpiaVerdictOf(d, dpiaTr);
      return {
        dpia: v?.status || null,
        dpiaInPlace: v?.inPlace === true,
        dpiaLabel: v?.label || '',
      };
    })(),
    // One counting rule with the register (measure-counts.js).
    ...(() => {
      const c = countMeasures(meas, Date.now());
      return {
        measuresOpen: c.open,
        measuresImplemented: c.implemented,
        measuresOverdue: c.openOverdue,
        reviewsOverdue: c.reviewOverdue,
      };
    })(),
    catalog:
      cv && THREAT_CATALOG?.version && cv !== THREAT_CATALOG.version ? 'veraltet' : 'aktuell',
    catalogTag: t(
      cv && THREAT_CATALOG?.version && cv !== THREAT_CATALOG.version
        ? 'v2.views.pf.catalogTag.outdated'
        : 'v2.views.pf.catalogTag.current',
    ),
    catalogLabel: t(
      cv && THREAT_CATALOG?.version && cv !== THREAT_CATALOG.version
        ? 'v2.views.pf.catalog.outdated'
        : 'v2.views.pf.catalog.current',
    ),
    storage: wl
      ? wl.vault
        ? t('v2.views.common.vault')
        : t('v2.views.common.workingFile')
      : t('v2.views.common.browserOnly'),
    imported: !!meta.imported,
    restored: !!meta.restored,
    fresh: !!meta.fresh,
    profile: hasSysProfile ? t('v2.views.pf.systemProfileSet') : '',
    profileTitle: hasSysProfile ? profileLabels(sysProfile).join(', ') : '',
  };
}
const rows = () => store.assessments().map(rowOf);
let rerender = null;
let unsub = [];

export function register() {
  registerView({
    route: 'portfolio',
    title: t('v2.views.pf.title'),
    nav: {
      group: 'Steuerung',
      label: t('v2.views.pf.title'),
      order: 9,
      railIcon: 'folder',
      feature: 'portfolio',
      status: () => ({
        state: 'none',
        text: t(
          store.assessments().length === 1 ? 'v2.views.pf.navCountOne' : 'v2.views.pf.navCount',
          {
            n: store.assessments().length,
          },
        ),
      }),
    },
    render,
  });
}

/** Open an assessment of the portfolio (keeps the open one if it is already active). */
function openRow(ctx, r, route = 'uebersicht') {
  store.openAssessment(r.id);
  ctx.go(route);
}

function render(el, ctx) {
  rerender = () => {
    if (el.isConnected) {
      clear(el);
      render(el, ctx);
    }
  };
  unsub.forEach((u) => u());
  unsub = [
    store.subscribe((e) => {
      if (e.type === 'workspace' && el.isConnected && !document.querySelector('dialog[open]'))
        rerender();
    }),
    onWorkfileChange(() => {
      if (el.isConnected && !document.querySelector('dialog[open]')) rerender();
    }),
  ];
  const ui = store.ui('pf', { q: '', sort: 'updated', filter: 'all' });
  const all = rows();
  const host = h('div', {});
  const draw = () => {
    const q = ui.q.trim().toLowerCase();
    let list = all.filter(
      (r) => !q || cleanName(r.name).toLowerCase().includes(q) || r.name.toLowerCase().includes(q),
    );
    if (ui.filter === 'dpia') list = list.filter((r) => DPIA_REQUIRED_STATUSES.includes(r.dpia));
    if (ui.filter === 'high')
      list = list.filter(
        (r) =>
          r.eu === 'high' ||
          r.eu === 'high-risk' ||
          r.residualLevel === 'critical' ||
          r.residualLevel === 'high',
      );
    if (ui.filter === 'overdue')
      list = list.filter((r) => r.measuresOverdue > 0 || r.reviewsOverdue > 0);
    list.sort((a, b) =>
      ui.sort === 'name'
        ? cleanName(a.name).localeCompare(cleanName(b.name), lang())
        : String(b.updatedAt).localeCompare(String(a.updatedAt)),
    );
    fill(
      host,
      list.length
        ? table(list, ctx)
        : all.length
          ? h(
              'div',
              { class: 'empty panel' },
              h('p', {}, t('v2.views.pf.emptyFilter')),
              h(
                'button',
                {
                  class: 'linkbtn',
                  type: 'button',
                  onclick: () => {
                    ui.q = '';
                    ui.filter = 'all';
                    rerender();
                  },
                },
                t('v2.views.pf.resetFilter'),
              ),
            )
          : h(
              'div',
              { class: 'empty panel' },
              icon('folder', 28),
              h('h3', {}, t('v2.views.pf.emptyTitle')),
              h('p', {}, t('v2.views.pf.emptyBody')),
              h(
                'button',
                { class: 'btn pri', type: 'button', onclick: () => newAssessment(ctx) },
                icon('plus', 14),
                t('v2.views.common.newAssessment'),
              ),
              h(
                'button',
                {
                  class: 'linkbtn',
                  type: 'button',
                  'data-probe': '',
                  onclick: () => packageImport(ctx),
                },
                t('v2.views.pf.emptyImport'),
              ),
            ),
    );
  };

  el.append(
    h(
      'div',
      { class: 'page' },
      openNotice(all),
      h(
        'div',
        { class: 'page-h' },
        h(
          'div',
          { class: 'stack-s' },
          h('div', { class: 'eyebrow' }, t('v2.views.common.control')),
          h('h1', {}, t('v2.views.pf.title')),
          h('p', {}, portfolioSummary(all, t)),
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn pri',
              type: 'button',
              'data-probe': '',
              title: null,
              'aria-disabled': null,
              onclick: () => newAssessment(ctx),
            },
            icon('plus', 14),
            t('v2.views.common.newAssessment'),
          ),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              'data-probe': '',
              onclick: (e) =>
                ctx.popover(
                  e.currentTarget,
                  h(
                    'div',
                    { class: 'menu' },
                    menuBtn(t('v2.views.pf.menu.importPackage'), () => packageImport(ctx), false),
                    menuBtn(
                      t('v2.views.pf.menu.openWorkingFile'),
                      () => openWorkingFile(ctx),
                      false,
                    ),
                    menuBtn(
                      t('v2.views.pf.menu.projectFileAsNew'),
                      () => projectImportDialog({ asNew: true }),
                      false,
                    ),
                  ),
                  { width: 300 },
                ),
            },
            icon('upload', 14),
            t('v2.views.pf.import'),
            icon('chevDown', 12),
          ),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              'aria-haspopup': 'menu',
              // The project menu opens at this button, not at the header.
              onclick: (e) => openProjectMenu(e.currentTarget, ctx),
            },
            icon('db', 14),
            t('v2.views.pf.backupStorage'),
          ),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              'data-probe': '',
              onclick: () => customizing(ctx),
            },
            t('v2.views.pf.customization'),
          ),
        ),
      ),
      h(
        'div',
        { class: 'row' },
        h('input', {
          class: 'input',
          css: { maxWidth: '320px' },
          type: 'search',
          'data-search': '',
          placeholder: t('v2.views.pf.search'),
          'aria-label': t('v2.views.pf.search'),
          value: ui.q,
          oninput: (e) => {
            ui.q = e.target.value;
            draw();
          },
        }),
        h(
          'div',
          { class: 'seg' },
          [
            ['all', t('v2.views.common.all')],
            ['high', t('v2.views.pf.filter.high')],
            ['dpia', t('v2.views.pf.filter.dpia')],
            ['overdue', t('v2.views.pf.filter.overdue')],
          ].map(([k, l]) =>
            h(
              'button',
              {
                type: 'button',
                'aria-pressed': String(ui.filter === k),
                onclick: (e) => {
                  ui.filter = k;
                  e.currentTarget.parentElement
                    .querySelectorAll('button')
                    .forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
                  draw();
                },
              },
              l,
            ),
          ),
        ),
        h('span', { class: 'grow' }),
        h(
          'label',
          { class: 'row-nw muted' },
          t('v2.views.pf.sort'),
          h(
            'select',
            {
              class: 'input',
              css: { width: 'auto' },
              onchange: (e) => {
                ui.sort = e.target.value;
                draw();
              },
            },
            h(
              'option',
              { value: 'updated', selected: ui.sort === 'updated' ? true : null },
              t('v2.views.pf.sort.updated'),
            ),
            h(
              'option',
              { value: 'name', selected: ui.sort === 'name' ? true : null },
              t('v2.views.pf.sort.name'),
            ),
          ),
        ),
      ),
      host,
      null,
      h('p', { class: 'faint' }, t('v2.views.pf.isolation')),
    ),
  );
  draw();
  // The „Neu“ marker applies only to the first display after creation.
  all.filter((r) => r.fresh).forEach((r) => setAssessmentMeta(r.id, { fresh: false }));
}

/** Why the assessment that was open last is not open now, and that none is open. */
function openNotice(all) {
  // Set by the start (ui-v2/app.js); gone as soon as an assessment is opened.
  const closed = store.ui('pf.lastClosed', null);
  const open = all.find((r) => r.active);
  if (!closed && (open || !all.length)) return null;
  return h(
    'div',
    { class: `callout ${closed ? 'warn' : 'neutral'}`, role: 'status', 'data-open-notice': '' },
    icon(closed ? 'warn' : 'info', 14),
    h(
      'span',
      {},
      closed ? `${t(`v2.views.pf.lastClosed.${closed}`)} ` : null,
      open
        ? t('v2.views.pf.openNow', { name: cleanName(open.name) })
        : t('v2.views.pf.noneOpen'),
    ),
  );
}

const menuBtn = (label, run, danger) =>
  h(
    'button',
    {
      'data-probe': '',
      class: `menu-i${danger ? ' danger' : ''}`,
      type: 'button',
      onclick: () => {
        document.querySelector('.pop')?.remove();
        run();
      },
    },
    h('span', { class: 'grow' }, label),
  );

function table(list, ctx) {
  const mods = {
    t: true,
    e: true,
    d: true,
  };
  return h(
    'div',
    { class: 'tbl-wrap' },
    h(
      'table',
      { class: 'tbl pf-table' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', {}, t('v2.views.pf.col.assessment')),
          mods.t ? h('th', {}, moduleName('threatAnalysis')) : null,
          mods.e ? h('th', {}, moduleName('euAiAct')) : null,
          mods.d ? h('th', {}, moduleName('dsgvo')) : null,
          h('th', {}, t('v2.views.pf.col.measures')),
          h('th', {}, t('v2.views.pf.col.changed')),
          h('th', {}, h('span', { class: 'sr-only' }, t('v2.views.pf.col.actions'))),
        ),
      ),
      h(
        'tbody',
        {},
        list.map((r) => {
          if (r.unreadable) return unreadableRow(ctx, r);
          const [cl, tone] = classLabel()[r.eu] || [
            r.eu ? r.eu : t(r.euStarted ? 'v2.views.pf.euStarted' : 'v2.views.common.openState'),
            'neutral',
          ];
          return h(
            'tr',
            {
              class: ['pf-row', r.fresh ? 'pf-new' : null, r.active ? 'pf-active' : null],
              'data-assessment': r.id,
              // A click anywhere in the row opens the assessment, like its name (the link
              // stays the keyboard target); controls of the row and a text selection keep their own.
              onclick: (e) => {
                if (e.target.closest('a, button, input, select, label, [role="menu"]')) return;
                if (String(window.getSelection?.() || '')) return;
                openRow(ctx, r);
              },
            },
            h(
              'td',
              {},
              h(
                'div',
                { class: 'stack-s' },
                h(
                  'a',
                  {
                    class: 'pf-name',
                    href: '#/uebersicht',
                    onclick: (e) => {
                      e.preventDefault();
                      openRow(ctx, r);
                    },
                  },
                  cleanName(r.name),
                ),
                h(
                  'div',
                  { class: 'pf-tags' },
                  // One pill style for all tags of a row: same height, border and type size.
                  r.active
                    ? h('span', { class: 'pill accent' }, t('v2.views.pf.badge.open'))
                    : null,
                  h('span', { class: 'pill neutral' }, r.version),
                  r.profile
                    ? h('span', { class: 'pill neutral', title: r.profileTitle }, r.profile)
                    : null,
                  h('span', { class: 'pill neutral' }, r.storage),
                  // Catalog version as a tag of the row, not as its own column: the table fits from
                  // 1280 px without horizontal scrolling; the explanation stays on hover.
                  h(
                    'span',
                    {
                      class: `pill ${r.catalog === 'aktuell' ? 'ok' : 'warn'}`,
                      title:
                        r.catalog === 'aktuell'
                          ? t('v2.views.pf.catalogCurrentTitle')
                          : t('v2.views.pf.catalogOutdatedTitle'),
                    },
                    r.catalogTag,
                  ),
                  r.imported
                    ? h('span', { class: 'pill neutral' }, t('v2.views.pf.badge.imported'))
                    : null,
                  r.restored
                    ? h('span', { class: 'pill neutral' }, t('v2.views.pf.badge.restored'))
                    : null,
                ),
              ),
            ),
            mods.t
              ? h(
                  'td',
                  {},
                  h(
                    'div',
                    { class: 'stack-s' },
                    h(
                      'span',
                      { class: 'num' },
                      t('v2.views.pf.col.threatsDecided', {
                        done: r.threats[0],
                        total: r.threats[1],
                      }),
                    ),
                    h(
                      'span',
                      {
                        class: `pill ${r.residualLevel}`,
                      },
                      t('v2.views.pf.residualLabel', { value: r.highestResidual }),
                    ),
                  ),
                )
              : null,
            // Same class badge as in the EU-KI-VO-Check (colour, icon and wording of one source).
            mods.e
              ? h(
                  'td',
                  {},
                  r.eu ? classBadge(r.eu) : h('span', { class: `pill ${tone}` }, cl),
                  r.euOpen
                    ? h(
                        'div',
                        { class: 'kv-small' },
                        t(`v2.kivo.ein.undetermined.${r.euOpen === 1 ? 'one' : 'other'}`, {
                          n: r.euOpen,
                        }),
                      )
                    : null,
                )
              : null,
            mods.d
              ? h(
                  'td',
                  {},
                  h(
                    'div',
                    { class: 'stack-s' },
                    h('span', { class: 'num' }, t('v2.views.pf.col.gdprDone', { pct: r.gdprPct })),
                    h(
                      'span',
                      { class: 'muted pf-dpia' },
                      r.dpiaInPlace && r.dpiaLabel
                        ? r.dpiaLabel
                        : r.dpia
                          ? t('v2.views.pf.dpia', { status: dpiaText(r.dpia) })
                          : t('v2.views.pf.dpiaNone'),
                    ),
                  ),
                )
              : null,
            h(
              'td',
              {},
              h(
                'div',
                { class: 'pf-measures' },
                r.measuresOpen || !r.measuresImplemented
                  ? h(
                      'span',
                      { class: 'num' },
                      t('v2.views.pf.measuresOpen', { n: r.measuresOpen }),
                    )
                  : null,
                r.measuresImplemented
                  ? h(
                      'span',
                      { class: 'num' },
                      t('v2.views.pf.measuresImplemented', { n: r.measuresImplemented }),
                    )
                  : null,
                // Colour and wording of the state as in register and overview (OVERDUE_TONE).
                r.measuresOverdue
                  ? h(
                      'span',
                      { class: `pill ${OVERDUE_TONE.open}` },
                      t('v2.risiko.measures.openOverdue', { n: r.measuresOverdue }),
                    )
                  : null,
                r.reviewsOverdue
                  ? h(
                      'span',
                      { class: `pill wrap ${OVERDUE_TONE.review}` },
                      t(reviewsOverdueKey(r.reviewsOverdue), { n: r.reviewsOverdue }),
                    )
                  : null,
              ),
            ),
            h(
              'td',
              { class: 'num' },
              // Date and time on their own lines, so the column stays narrow without a random break.
              h(
                'time',
                { class: 'pf-when', datetime: r.updatedAt },
                h('span', {}, fmtDate(r.updatedAt, { dateStyle: 'medium' })),
                h('span', { class: 'faint' }, fmtDate(r.updatedAt, { timeStyle: 'short' })),
              ),
            ),
            h(
              'td',
              {},
              h(
                'div',
                { class: 'row-nw' },
                // The name opens the assessment; the row menu carries "Öffnen" and the other actions.
                h(
                  'button',
                  {
                    class: 'btn s ghost icon',
                    type: 'button',
                    'aria-label': t('v2.views.pf.actionsFor', { name: cleanName(r.name) }),
                    'data-probe': '',
                    onclick: (e) =>
                      ctx.popover(
                        e.currentTarget,
                        h(
                          'div',
                          { class: 'menu', role: 'menu' },
                          // The assessment already open needs no „Öffnen“.
                          r.active
                            ? null
                            : menuBtn(t('v2.views.common.open'), () => openRow(ctx, r), false),
                          menuBtn(t('v2.views.pf.menu.rename'), () => renameDlg(ctx, r), false),
                          menuBtn(P('portfolio.actions.duplicate'), () => duplicate(ctx, r), false),
                          menuBtn(
                            t('v2.views.pf.menu.exportProject'),
                            () => exportProjectFile({ id: r.id }),
                            false,
                          ),
                          menuBtn(
                            t('v2.views.pf.menu.package'),
                            () => packageExport(ctx, r),
                            false,
                          ),
                          !workfilesAvailable
                            ? null
                            : workfileLink(r.id)
                              ? menuBtn(t('v2.views.pf.menu.unlink'), () =>
                                  detachWorkfile(r.id).then(() =>
                                    ctx.toast(t('v2.views.pf.toast.unlinked')),
                                  ),
                                )
                              : menuBtn(
                                  t('v2.views.pf.menu.saveAs'),
                                  () => linkWorkfileDialog(r.id, false, rerender),
                                  false,
                                ),
                          menuBtn(
                            t('v2.views.pf.menu.delete'),
                            () =>
                              ctx.confirm({
                                title: P('portfolio.dlg.delete.title'),
                                text: P('portfolio.dlg.delete.body', { name: cleanName(r.name) }),
                                confirmLabel: P('portfolio.dlg.delete.confirm'),
                                danger: true,
                                onConfirm: () => deleteRow(ctx, r),
                              }),
                            true,
                          ),
                        ),
                        { width: 280 },
                      ),
                  },
                  icon('dots'),
                ),
              ),
            ),
          );
        }),
      ),
    ),
  );
}

/** Row of an assessment whose stored document could not be read: what is known, and the way out. */
function unreadableRow(ctx, r) {
  const damaged = r.unreadable === 'damaged';
  const name = cleanName(r.name);
  const remove = () =>
    ctx.confirm({
      title: P('portfolio.dlg.delete.title'),
      text: t('v2.views.pf.unreadable.delete', { name }),
      confirmLabel: P('portfolio.dlg.delete.confirm'),
      danger: true,
      onConfirm: () => deleteRow(ctx, r),
    });
  return h(
    'tr',
    { 'data-assessment': r.id, 'data-unreadable': r.unreadable },
    h(
      'td',
      {},
      h(
        'div',
        { class: 'stack-s' },
        h('b', {}, name),
        h(
          'div',
          { class: 'pf-tags' },
          h(
            'span',
            { class: `pill ${damaged ? 'bad' : 'warn'}` },
            t(damaged ? 'v2.views.pf.badge.damaged' : 'v2.views.pf.badge.notLoaded'),
          ),
        ),
      ),
    ),
    h(
      'td',
      { colspan: '5' },
      h(
        'div',
        { class: 'row' },
        h(
          'span',
          { class: 'grow' },
          t(damaged ? 'v2.views.pf.unreadable.damaged' : 'v2.views.pf.unreadable.notLoaded'),
        ),
        damaged
          ? null
          : h(
              'button',
              { class: 'btn s', type: 'button', onclick: () => openRow(ctx, r) },
              t('v2.views.common.open'),
            ),
      ),
    ),
    h(
      'td',
      {},
      h(
        'button',
        {
          class: 'btn s ghost icon',
          type: 'button',
          'aria-label': t('v2.views.pf.actionsFor', { name }),
          'data-probe': '',
          onclick: (e) =>
            ctx.popover(
              e.currentTarget,
              h(
                'div',
                { class: 'menu', role: 'menu' },
                menuBtn(t('v2.views.pf.menu.delete'), remove, true),
              ),
              { width: 280 },
            ),
        },
        icon('dots'),
      ),
    ),
  );
}

const dpiaTr = (key, fallback = '') => {
  const v = t(key);
  return v && v !== key ? v : fallback;
};
const dpiaText = (s) =>
  ({
    required: t('v2.views.pf.dpiaStatus.required'),
    'presumed-required': t('v2.views.pf.dpiaStatus.presumed'),
    recommended: t('v2.views.common.recommendedLower'),
    'review-required': t('v2.views.pf.dpiaStatus.review'),
    'not-required': t('v2.views.pf.dpiaStatus.notRequired'),
    'not-applicable': t('v2.views.pf.dpiaStatus.notApplicable'),
  })[s] || String(s);

function deleteRow(ctx, r) {
  const item = store.assessments().find((a) => a.id === r.id);
  if (!item) return;
  // What cannot be read cannot be brought back: the question before said so, and there is no undo.
  const backup = item.unreadable ? null : JSON.parse(JSON.stringify(item.doc));
  const name = item.name;
  detachWorkfile(r.id);
  store.deleteAssessment(r.id);
  dropAssessmentMeta(r.id);
  ctx.go('portfolio');
  ctx.toast(P('portfolio.toast.deleted'), {
    saved: true,
    undo:
      backup &&
      (() => {
        const id = store.createAssessment({ doc: backup, name, open: false });
        setAssessmentMeta(id, { restored: true });
        rerender?.();
        return store.created(id);
      }),
  });
}

function duplicate(ctx, r) {
  // The name is fixed before the copy is created: a rename right after would reach the project
  // registry before the new project exists there.
  const id = store.duplicateAssessment(
    r.id,
    uniqueAssessmentName(cleanName(r.name) + P('portfolio.duplicateSuffix')),
  );
  if (!id) return;
  setAssessmentMeta(id, { fresh: true });
  rerender?.();
  // Done only once the copy is stored; a failure is reported by the creation itself.
  void store.created(id).then((r) => {
    if (r.ok) ctx.toast(P('portfolio.toast.duplicated'), { saved: true });
  });
}

function renameDlg(ctx, r) {
  let v = cleanName(r.name);
  ctx.dialog({
    title: t('v2.views.pf.rename.title'),
    body: h(
      'div',
      { class: 'field' },
      h('label', { class: 'req', for: 'rn' }, t('v2.views.pf.rename.label')),
      h('input', {
        id: 'rn',
        class: 'input',
        value: v,
        oninput: (e) => {
          v = e.target.value;
        },
      }),
    ),
    actions: [
      { label: t('v2.views.common.cancel') },
      {
        label: t('v2.views.pf.rename.confirm'),
        primary: true,
        run: () => {
          const name = v.trim();
          if (!name) {
            ctx.toast(t('v2.views.common.nameRequired'), { kind: 'warning' });
            return false;
          }
          // The store renames project.name; the system name shown in the header follows (same document).
          const item = store.assessments().find((a) => a.id === r.id);
          if (item?.doc) item.doc.system = { ...(item.doc.system || {}), name };
          store.renameAssessment(r.id, name);
          if (r.active) store.set('system.name', name);
          rerender?.();
          ctx.toast(P('portfolio.toast.renamed'), { saved: true });
        },
      },
    ],
  });
}

function newAssessment(ctx, preset = '', { onCreated } = {}) {
  let name = preset;
  let mode = hasFileAccess() ? 'file' : 'browser';
  const fsa = hasFileAccess();
  ctx.dialog({
    title: t('v2.views.pf.new.title'),
    sub: t('v2.views.pf.new.subPlain'),
    wide: true,
    body: h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'req', for: 'na' }, t('v2.views.pf.new.name')),
        h('input', {
          id: 'na',
          class: 'input',
          value: preset,
          placeholder: t('v2.views.pf.new.namePlaceholder'),
          oninput: (e) => {
            name = e.target.value;
          },
        }),
        h('span', { class: 'hint' }, t('v2.views.pf.new.nameHint')),
      ),
      null,
      // Storage choice with its own label, three cards in three columns (no empty fourth cell).
      h('span', { class: 'label', id: 'pf-new-storage' }, t('v2.views.pf.new.storage')),
      h(
        'div',
        {
          class: 'tile-grid tile-grid-3',
          role: 'group',
          'aria-labelledby': 'pf-new-storage',
        },
        [
          ['file', t('v2.views.pf.new.file'), t('v2.views.pf.new.fileDesc')],
          ['vault', t('v2.views.pf.new.vault'), t('v2.views.pf.new.vaultDesc')],
          ['browser', t('v2.views.pf.new.browser'), t('v2.views.pf.new.browserDesc')],
        ].map(([k, tt, d]) =>
          h(
            'button',
            {
              class: 'tile-btn',
              type: 'button',
              'aria-pressed': String(k === mode),
              disabled: k !== 'browser' && !fsa ? true : null,
              onclick: (e) => {
                mode = k;
                e.currentTarget.parentElement
                  .querySelectorAll('.tile-btn')
                  .forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
              },
            },
            h('b', {}, tt),
            h('span', { class: 'muted' }, d),
          ),
        ),
      ),
      fsa
        ? null
        : h('div', { class: 'callout warn' }, icon('warn', 14), h('span', {}, wf().browser)),
    ),
    actions: [
      { label: t('v2.views.common.cancel') },
      {
        label: t('v2.views.pf.new.confirm'),
        primary: true,
        run: () => {
          const n = name.trim();
          if (!n) {
            ctx.toast(t('v2.views.common.nameRequired'), { kind: 'warning' });
            return false;
          }
          const finalName = uniqueAssessmentName(n);
          const create = () => {
            const id = store.createAssessment({ name: finalName, open: true });
            setAssessmentMeta(id, { fresh: true });
            onCreated?.(id);
            return id;
          };
          if (mode === 'browser') {
            create();
            closeDialogs();
            ctx.go('system');
            ctx.toast(t('v2.views.pf.new.created', { name: finalName }), {
              saved: true,
              kind: 'success',
            });
            return;
          }
          // The shared flow: create the assessment, pick the location(s) inside this click, write and
          // check the file (vault: vault and private-key file), link it and open the assessment.
          releaseFiles()
            .then((m) => m.createWithWorkingFile(finalName, { encrypted: mode === 'vault' }))
            .then((res) => {
              if (!res?.ok) return;
              closeDialogs();
              const id = res.project?.id;
              if (id) setAssessmentMeta(id, { fresh: true });
              onCreated?.(id);
              ctx.go('system');
            });
          return;
          // The file picker must open inside this click; the assessment is created only after a file was chosen.
        },
      },
    ],
  });
}

// ── Shared building blocks of the flows ──────────────────────────────────────────────────────
/** Step indicator („Datei → Vorschau → Abgleich → Ergebnis“). */
const stepper = (labels, cur, aria) =>
  h(
    'ol',
    { class: 'wiz-steps', 'aria-label': aria || t('v2.views.wiz.steps') },
    labels.map((l, i) =>
      h(
        'li',
        {
          class: i < cur ? 'done' : i === cur ? 'on' : null,
          'aria-current': i === cur ? 'step' : null,
        },
        h('span', { class: 'wiz-n' }, i < cur ? icon('check', 12) : String(i + 1)),
        h('span', {}, l),
      ),
    ),
  );
/** Local file picker: hands over the File object (read locally, nothing is uploaded). */
function filePicker({ accept, label, onFile, drop, dropHint }) {
  const input = h('input', {
    type: 'file',
    accept,
    class: 'sr-only',
    tabindex: '-1',
    'aria-hidden': 'true',
    onchange: (e) => {
      const f = e.target.files?.[0];
      if (f) onFile(f);
      e.target.value = '';
    },
  });
  return h(
    'div',
    { class: 'stack-s' },
    h(
      'button',
      {
        class: 'dropzone wiz-drop',
        type: 'button',
        onclick: () => input.click(),
        ondragover: (e) => e.preventDefault(),
        ondrop: (e) => {
          e.preventDefault();
          const f = e.dataTransfer?.files?.[0];
          if (f) onFile(f);
        },
      },
      icon('upload', 22),
      h('b', {}, drop || label),
      dropHint ? h('span', { class: 'muted' }, dropHint) : null,
    ),
    h(
      'div',
      { class: 'row' },
      h('button', { class: 'btn', type: 'button', onclick: () => input.click() }, label),
      null,
    ),
    input,
  );
}
const reportLine = (label, value, badge, tone = 'neutral') =>
  h(
    'div',
    { class: 'wiz-report-row' },
    h('b', {}, label),
    h('span', { class: 'grow' }, value),
    badge ? h('span', { class: `pill ${tone}` }, badge) : null,
  );
const errorBox = (text) =>
  h('div', { class: 'callout bad', role: 'alert' }, icon('warn'), h('span', {}, text));
const footer = (...kids) => h('div', { class: 'row wiz-foot' }, h('span', { class: 'grow' }), kids);
const moduleLabel = () => Object.fromEntries(pkgText().moduleDefs.map(([id, l]) => [id, l]));
const docStats = (d) => {
  const json = JSON.stringify(d || {});
  return t('v2.views.wiz.docStats', {
    n: Object.keys(d?.assessments || {}).length,
    bytes: new TextEncoder().encode(json).length,
  });
};

// ── Assessment package import ───────────────────────────────────
function packageImport(ctx) {
  const st = {
    file: null,
    vault: null,
    key: null,
    pkg: null,
    checked: false,
    error: '',
    name: '',
    busy: false,
  };
  let body;
  const d = ctx.dialog({
    title: pkgText().importTitle,
    wide: true,
    actions: [],
    body: () => (body = h('div', { class: 'stack' })),
  });
  const reset = () =>
    Object.assign(st, {
      file: null,
      vault: null,
      key: null,
      pkg: null,
      checked: false,
      error: '',
      nameError: false,
    });
  // The shared package check (vault: with its private-key file).
  const acceptRelease = async (file, keyFile = null) => {
    const out = await (await releaseFiles()).readPackage(file, keyFile);
    if (!out.ok) {
      if (out.needsKey) {
        st.vault = file;
        draw();
        return;
      }
      if (keyFile) st.key = null;
      st.error = keyFile ? wf().keyMismatch : pkgText().readFailed;
      draw();
      return;
    }
    st.error = '';
    st.pkg = out.pkg;
    st.checked = true;
    const base = cleanName(out.pkg.name || docName(out.pkg.doc));
    st.name = uniqueAssessmentName(base);
    st.conflict = st.name !== base;
    draw();
  };
  const onFile = async (f) => {
    reset();
    st.file = { name: f.name, size: f.size };
    draw(pkgText().checking);
    if (!/\.json$/i.test(f.name)) {
      st.error = pkgText().readFailed;
      draw();
      return;
    }
    await acceptRelease(f);
    return;
  };
  const onKey = async (f) => {
    st.key = { name: f.name };
    draw(pkgText().checking);
    await acceptRelease(st.vault, f);
    return;
  };
  const runMode = async (m) => {
    if (!st.checked) return;
    if (!st.name.trim()) {
      st.nameError = true;
      draw();
      return;
    }

    const name = uniqueAssessmentName(st.name.trim());
    // New assessment, with a working file the shared flow picks, writes and links.
    st.busy = m.id;
    draw();
    const r = await (await releaseFiles()).importPackage(st.pkg.payload, name, m.id);
    st.busy = false;
    if (!r?.ok) {
      if (r?.reason !== 'cancelled')
        st.error =
          r?.reason === 'size-limit'
            ? storagePortfolioText('fileTooLarge', r.details, lang())
            : pkgText().readFailed;
      draw();
      return;
    }
    if (r.project?.id) setAssessmentMeta(r.project.id, { imported: true, fresh: true });
    await reloadWorkfileLinks();
    d.close();
    ctx.go('portfolio');
    rerender?.();
    ctx.toast(t('v2.views.pkg.doneToast', { done: m.done, name: r.project?.name || name }), {
      kind: 'success',
      ms: 6000,
    });
  };
  const draw = (progress) => {
    const valid = st.checked;
    const pkg = st.pkg;
    const scopeFull = !pkg || (pkg.modules || []).length >= Object.keys(moduleLabel()).length - 1;
    fill(
      body,
      h('p', {}, pkgText().importIntro),
      h('div', { class: 'row' }, null, h('span', { class: 'faint' }, t('v2.views.pkg.readsDraft'))),
      st.file
        ? h(
            'div',
            { class: 'row-nw' },
            icon('doc', 14),
            h('span', {}, st.file.name),
            h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                onclick: () => {
                  reset();
                  draw();
                },
              },
              t('v2.views.wiz.otherFile'),
            ),
          )
        : filePicker({
            accept: '.json,application/json',
            label: t('v2.views.wiz.chooseFile'),
            drop: pkgText().drop,
            dropHint: pkgText().dropHint,
            onFile,
          }),
      null,
      st.vault && !st.checked
        ? h(
            'div',
            { class: 'subtle stack-s' },
            h('b', {}, pkgText().keyTitle),
            h('span', { class: 'muted' }, st.key ? pkgText().checking : pkgText().vaultDetected),
            h(
              'div',
              { class: 'row-nw' },
              filePicker({
                accept: '.json,application/json',
                label: pkgText().keyButton,
                onFile: onKey,
              }),
              h('span', { class: 'muted' }, st.key ? st.key.name : pkgText().noKey),
            ),
          )
        : null,
      st.vault && st.checked ? h('p', { class: 'muted', role: 'status' }, pkgText().vaultOk) : null,
      progress ? h('p', { class: 'muted', role: 'status' }, progress) : null,
      st.error ? errorBox(st.error) : null,
      valid
        ? h(
            'div',
            { class: 'wiz-report' },
            reportLine(
              pkgText().source,
              `${pkg.source || ''}${pkg.source ? ', ' : ''}${fmtDate(pkg.exportedAt, { dateStyle: 'medium', timeStyle: 'short' })}`,
            ),
            reportLine(pkgText().snapshot, docStats(pkg.doc)),
            reportLine(
              pkgText().scope,
              scopeFull
                ? pkgText().scopeFull
                : (pkg.modules || []).map((m) => moduleLabel()[m] || m).join(', '),
            ),
            pkg.withoutRegisterNotes
              ? reportLine(t('v2.views.pkg.registerNotes'), t('v2.views.pkg.registerNotesOmitted'))
              : null,
            reportLine(pkgText().catalog, packageCatalogLine(pkg.doc)),
            reportLine(
              t('v2.views.pkg.integrity'),
              pkg.integrity?.value
                ? t('v2.views.pkg.integrityChecked', { hash: pkg.integrity.value.slice(0, 12) })
                : t('v2.views.pkg.noChecksum'),
              pkg.integrity?.value ? t('v2.views.pkg.valid') : null,
              'ok',
            ),
            reportLine(t('v2.risiko.pkg.systemProfile'), packageProfileLine(pkg.doc)),
            st.conflict
              ? reportLine(
                  pkgText().nameConflict,
                  pkgText().nameConflictBody(st.name),
                  pkgText().adjusted,
                  'warn',
                )
              : null,
            // Only an own catalogue travels with the package; an earlier version of the standard
            // catalogue is continued with the current one (details on merged threats stay readable).
            pkg.doc?.contentVersion?.catalog?.version &&
              pkg.doc.contentVersion.catalog.version !== THREAT_CATALOG?.version
              ? Array.isArray(pkg.doc?.threatCatalog?.threats)
                ? reportLine(
                    pkgText().catalogConflict,
                    pkgText().catalogConflictBody,
                    pkgText().reportOnly,
                    'info',
                  )
                : reportLine(
                    t('v2.risiko.pkg.earlierCatalog'),
                    t('v2.risiko.pkg.earlierCatalogBody', {
                      date: catalogDate(pkg.doc.contentVersion.catalog.version),
                    }),
                    null,
                  )
              : null,
          )
        : null,
      valid
        ? h(
            'div',
            { class: 'field' },
            h('label', { class: 'req', for: 'pk-name' }, P('portfolio.dlg.new.label')),
            h('input', {
              id: 'pk-name',
              class: 'input',
              value: st.name,
              oninput: (e) => {
                st.name = e.target.value;
                if (st.nameError && st.name.trim()) {
                  st.nameError = false;
                  e.target.removeAttribute('aria-invalid');
                }
              },
              'aria-invalid': st.nameError ? 'true' : null,
            }),
            st.nameError ? h('span', { class: 'hint bad-text' }, pkgText().nameRequired) : null,
          )
        : null,
      h(
        'div',
        { class: 'stack-s' },
        h('h3', {}, pkgText().modeTitle),
        h('p', { class: 'muted' }, pkgText().modeHint),
        !hasFileAccess()
          ? h('div', { class: 'callout warn' }, icon('warn', 14), h('span', {}, wf().browser))
          : null,
        h(
          'div',
          { class: 'wiz-modes' },
          pkgText()
            .modes.filter((m) => workfilesAvailable || m.id === 'browser')
            .map((m) =>
              h(
                'button',
                {
                  class: 'tile-btn wiz-mode',
                  type: 'button',
                  'data-mode': m.id,
                  disabled:
                    !valid || st.busy || (m.id !== 'browser' && !hasFileAccess()) ? true : null,
                  onmouseenter: () => {
                    help.textContent = m.help;
                  },
                  onfocus: () => {
                    help.textContent = m.help;
                  },
                  onmouseleave: () => {
                    help.textContent = pkgText().modeHelp;
                  },
                  onclick: () => runMode(m),
                },
                h(
                  'span',
                  { class: 'row-nw' },
                  h('b', {}, m.label),
                  h('span', { class: 'pill neutral' }, m.badge),
                ),
                h('span', { class: 'muted' }, m.body),
                h(
                  'span',
                  { class: 'wiz-mode-state' },
                  st.busy === m.id ? pkgText().busy : valid ? m.ready : pkgText().pending,
                ),
              ),
            ),
        ),
        help,
      ),
      h(
        'div',
        { class: 'subtle stack-s' },
        h('b', {}, pkgText().whatTitle),
        pkgText().what.map(([l, tx]) => h('p', { class: 'muted' }, h('b', {}, l + ': '), tx)),
      ),
      footer(
        h(
          'button',
          { class: 'btn', type: 'button', onclick: () => d.close() },
          t('v2.views.common.cancel'),
        ),
      ),
    );
  };
  const help = h('p', { class: 'faint', role: 'status' }, pkgText().modeHelp);
  draw();
}

// ── Opening a working file ──────────────────────────────────────────────────────
function openWorkingFile(ctx) {
  let body;
  const supported = hasFileAccess();
  const d = ctx.dialog({
    title: t('v2.views.workfile.title'),
    wide: true,
    actions: [],
    body: () => (body = h('div', { class: 'stack' })),
  });
  const choose = async () => {
    // The shared flow: pick the file (vault: then its private key), check, create, link and open.
    const r = await (await releaseFiles()).openWorkingFile();
    if (!r?.ok) return;
    await reloadWorkfileLinks();
    d.close();
    ctx.go('uebersicht');
  };
  fill(
    body,
    stepper(
      [t('v2.views.common.workingFile'), t('v2.views.workfile.opened.step')],
      0,
      t('v2.views.workfile.title'),
    ),
    !supported
      ? h('div', { class: 'callout warn' }, icon('warn'), h('span', {}, wf().browser))
      : h('p', { class: 'muted' }, t('v2.views.workfile.intro')),
    supported
      ? h(
          'div',
          { class: 'row' },
          h(
            'button',
            { class: 'btn pri', type: 'button', onclick: choose },
            icon('folder', 13),
            t('v2.views.wiz.chooseFile'),
          ),
        )
      : null,
    footer(
      h(
        'button',
        { class: 'btn', type: 'button', onclick: () => d.close() },
        t('v2.views.common.cancel'),
      ),
    ),
  );
}

// ── Assessment package export ───────────────────────────────────────────────────
function packageExport(ctx, r) {
  const sel = new Set(pkgText().moduleDefs.map(([id]) => id));
  let format = 'json';
  let registerNotes = true;
  const msg = h('p', { class: 'muted', role: 'status' });
  const formatHost = h('div', { class: 'wiz-modes' });
  const drawFormats = () =>
    fill(
      formatHost,
      pkgText().formats.map(([id, l, b, badge]) =>
        h(
          'button',
          {
            class: 'tile-btn',
            type: 'button',
            'aria-pressed': String(format === id),
            onclick: () => {
              format = id;
              drawFormats();
            },
          },
          h(
            'span',
            { class: 'row-nw' },
            h('b', {}, l),
            h('span', { class: 'pill neutral' }, badge),
          ),
          h('span', { class: 'muted' }, b),
        ),
      ),
    );
  drawFormats();
  ctx.dialog({
    title: pkgText().exportTitle,
    sub: cleanName(r.name),
    wide: true,
    body: h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'stack-s' },
        h('h3', {}, pkgText().scopeTitle),
        h('p', { class: 'muted' }, pkgText().scopeIntro),
        h(
          'div',
          { class: 'wiz-modules' },
          pkgText().moduleDefs.map(([id, l, b]) =>
            h(
              'label',
              { class: 'check wiz-module' },
              h('input', {
                type: 'checkbox',
                checked: true,
                onchange: (e) => {
                  if (e.target.checked) sel.add(id);
                  else sel.delete(id);
                },
              }),
              h('span', { class: 'stack-s' }, h('b', {}, l), h('span', { class: 'muted' }, b)),
            ),
          ),
        ),
        registerNotesOption({
          checked: true,
          onchange: (on) => {
            registerNotes = on;
          },
        }),
        reportLine(pkgText().snapshotRow[0], pkgText().snapshotRow[1], pkgText().snapshotRow[2]),
      ),
      h(
        'div',
        { class: 'stack-s' },
        h('h3', {}, pkgText().formatTitle),
        h('p', { class: 'muted' }, pkgText().formatIntro),
        formatHost,
      ),
      h(
        'div',
        { class: 'wiz-report' },
        h('b', {}, pkgText().infoTitle),
        pkgText().info.map(([l, tx, b]) => reportLine(l, tx, b)),
      ),
      h('div', { class: 'row' }, null, null),
      msg,
    ),
    actions: [
      { label: t('v2.views.common.cancel') },
      {
        label: pkgText().exportBtn,
        primary: true,
        close: false,
        run: ({ close }) => {
          if (!sel.size) {
            msg.textContent = pkgText().noModule;
            msg.className = 'bad-text';
            return;
          }
          if (sel.has('summary') || sel.has('compare')) sel.add('threats');
          msg.className = 'muted';
          msg.textContent = format === 'vault' ? pkgText().encrypting : pkgText().creating;
          const full = sel.size === pkgText().moduleDefs.length;
          exportPackage({
            id: r.id,
            modules: full ? null : [...sel, 'measures'],
            vault: format === 'vault',
            registerNotes,
          }).then((res) => {
            if (!res.ok) {
              msg.className = 'bad-text';
              msg.textContent = res.msg;
              return;
            }
            close();
            ctx.toast(
              `${format === 'vault' ? pkgText().vaultExported : pkgText().exported}${registerNotes ? '' : `, ${t('v2.flows.pkg.notesOmitted')}`}: ${res.files.join(', ')}`,
              { kind: 'success', ms: 6000 },
            );
          });
        },
      },
    ],
  });
}

/**
 * Host services for the offline customization manager (portfolio/customization-ui.js): the manager and its
 * guided editor run inside a full-size dialog of this shell, with its confirm and toast.
 */
function customizationHost(ctx) {
  return {
    layout: 'workspace',
    activeAssessmentCopy: {
      required: t('v2.views.cust.assign.openRequired'),
      status: t('v2.views.cust.assign.openStatus'),
      hint: t('v2.views.cust.assign.openHint'),
    },
    showModal: ({ title, content, buttons = [] }) => {
      const controller = {
        close: () => {
          handle.close();
          // Assignments change the assessments of the list behind the dialog.
          store.syncFromBackend('workspace');
        },
      };
      // Every way out (footer button, X, Esc) goes through controller.close, which the manager replaces
      // with its guard for unsaved drafts. The dialog itself therefore closes on nothing by its own.
      const requestClose = () => controller.close();
      const handle = ctx.dialog({
        title,
        sub: t('v2.views.cust.sub'),
        size: 'full',
        persistent: true,
        body: content,
        // Focus starts on the dialog itself, not on the first field (the file chooser).
        initialFocus: (dlg) => dlg,
        actions: buttons.map((b) => ({
          label: b.label,
          close: false,
          run: () => {
            b.onclick?.();
            return false;
          },
        })),
      });
      const dlg = handle.el;
      dlg.classList.add('cust-dlg');
      dlg.querySelector('.dlg-h')?.append(
        h(
          'button',
          {
            class: 'btn ghost icon cust-x',
            type: 'button',
            'aria-label': t('v2.views.common.close'),
            onclick: requestClose,
          },
          icon('x'),
        ),
      );
      dlg.addEventListener('cancel', requestClose);
      return controller;
    },
    confirm: ({ title, body, confirmLabel, cancelLabel, confirmClass }) =>
      new Promise((resolve) => {
        let settled = false;
        const settle = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        const handle = ctx.dialog({
          title,
          persistent: true,
          body: h('p', { class: 'cust-confirm-text' }, body || ''),
          actions: [
            { label: cancelLabel || t('v2.views.common.cancel'), run: () => settle(false) },
            {
              label: confirmLabel || t('v2.shell.common.confirm'),
              primary: confirmClass !== 'danger',
              danger: confirmClass === 'danger',
              run: () => settle(true),
            },
          ],
        });
        handle.el.addEventListener('cancel', () => {
          settle(false);
          handle.close();
        });
      }),
    toast: (message, type) =>
      ctx.toast(message, type === 'error' || type === 'warning' ? { kind: type } : undefined),
  };
}

/** Customization manager („Individualisierungs-Manager“), loaded on demand. */
async function customizing(ctx) {
  try {
    const mod = await import('../../portfolio/customization-ui.js');
    mod.openCustomizationManager({ host: customizationHost(ctx) });
  } catch (error) {
    console.error('[portfolio] customization manager unavailable', error);
    ctx.toast(t('v2.views.cust.unavailable'), { kind: 'error' });
  }
}
