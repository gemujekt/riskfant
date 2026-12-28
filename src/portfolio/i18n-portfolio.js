/**
 * @file src/portfolio/i18n-portfolio.js
 * @module portfolio/i18n-portfolio
 *
 * Translation tables of the portfolio layer. Its visible strings live here,
 * not in `src/i18n/de.js` / `en.js`, so the portfolio chunk carries its own
 * texts.
 *
 * Registration: `registerPortfolioI18N()` hands the tables to
 * `window.__RKF_I18N__.registerTranslations()` once per language. The keys
 * are then available through the global `t()` and `applyI18N()`.
 *
 * Namespace: portfolio keys start with `portfolio.`, so they never collide
 * with the core keys.
 */

/** @typedef {Record<string, string>} TransMap */

/** @type {TransMap} */
const DE = {
  'portfolio.recovery.open': 'Sichern & Wiederherstellen',
  // Page shell
  'portfolio.pageTitle': 'Übersicht',
  'portfolio.subtitle.one':
    '{n} Assessment · {reviewed} in Bearbeitung · {outdated} mit Paket-Hinweis',
  'portfolio.subtitle.other':
    '{n} Assessments · {reviewed} in Bearbeitung · {outdated} mit Paket-Hinweis',
  'portfolio.breadcrumbAria': 'Assessment-Navigation',
  'portfolio.portfolio': 'Portfolio',
  'portfolio.backToPortfolio': 'Zur Übersicht',

  // Default names (used for seeds and fallbacks, stored on creation)
  'portfolio.untitledProject': 'Neues Assessment',
  // Name suffix of duplicateProject() (projects-store.js), translated so
  // that English duplicates do not carry the German suffix.
  'portfolio.duplicateSuffix': ' (Kopie)',

  // Badges derived from the assessment (progress-extract.js::computeProjectMeta),
  // rendered by portfolio-page.js::renderRow once `riskClass` or `isGPAI` is
  // set in the project meta. Not stored as label strings, so a language
  // switch updates them at once.
  'portfolio.riskClass.high': 'Hoch-Risiko',
  'portfolio.riskClass.limited': 'Begrenztes Risiko',
  'portfolio.riskClass.manufacturerOnly': 'Produkthersteller-Pflichten',
  'portfolio.riskClass.authorisedRepresentative': 'Bevollmächtigter',
  'portfolio.riskClass.minimal': 'Minimales Risiko',
  'portfolio.riskClass.gpaiModel': 'KI-Modell mit allgemeinem Verwendungszweck',
  'portfolio.riskClass.gpaiModelSystemicRisk': 'KI-Modell mit systemischem Risiko',
  'portfolio.riskClass.prohibited': 'Verboten',
  'portfolio.riskClass.unacceptable': 'Verboten',
  'portfolio.riskClass.gpai': 'GPAI',
  'portfolio.riskClass.ariaHigh': 'EU-AI-Act-Klassifikation: Hoch-Risiko',
  'portfolio.riskClass.ariaLimited': 'EU-AI-Act-Klassifikation: Begrenztes Risiko',
  'portfolio.riskClass.ariaManufacturerOnly':
    'EU-AI-Act-Klassifikation: Produkthersteller-Pflichten',
  'portfolio.riskClass.ariaAuthorisedRepresentative': 'EU-AI-Act-Einordnung: Bevollmächtigter',
  'portfolio.riskClass.ariaMinimal': 'EU-AI-Act-Klassifikation: Minimales Risiko',
  'portfolio.riskClass.ariaGpaiModel':
    'EU-AI-Act-Einordnung: KI-Modell mit allgemeinem Verwendungszweck (Art. 53)',
  'portfolio.riskClass.ariaGpaiModelSystemicRisk':
    'EU-AI-Act-Einordnung: KI-Modell mit allgemeinem Verwendungszweck mit systemischem Risiko (Art. 51)',
  'portfolio.riskClass.ariaProhibited': 'EU-AI-Act-Klassifikation: Verboten (Art. 5)',
  'portfolio.riskClass.ariaUnacceptable': 'EU-AI-Act-Klassifikation: Verboten (Art. 5)',
  'portfolio.riskClass.ariaGpai': 'General-Purpose-AI-Modell (Art. 51)',
  'portfolio.tag.versionAria': 'Assessment-Version: {v}',

  // Header actions
  'portfolio.newProject': 'Neues Assessment',
  'portfolio.importPackage': 'Assessment-Paket importieren',
  'portfolio.importPackageAria': 'Assessment-Paket oder klassischen Assessment-Export importieren',

  // Table headers
  'portfolio.col.name': 'Name',
  'portfolio.col.threats': 'Bedrohungen',
  'portfolio.col.eaiAct': 'EU AI Act',
  'portfolio.col.gdpr': 'DSGVO-Bearbeitungsstand',
  'portfolio.col.updated': 'Geändert',
  'portfolio.col.pack': 'Paket',
  'portfolio.col.actions': 'Aktionen',
  'portfolio.threatsProgressAria': 'Bedrohungen entschieden',

  // Row actions
  'portfolio.actions.open': 'Öffnen',
  'portfolio.actions.reviewAndOpen': 'Prüfen und öffnen',
  'portfolio.actions.moreAria': 'Assessment-Aktionen',
  'portfolio.actions.duplicate': 'Duplizieren',

  // Assessment-bound profile versions and safe opening/recovery UX
  'portfolio.customizationTemplate.label': 'Individualisierungsvorlage',
  'portfolio.customizationTemplate.openAria':
    'Portfolio-Vorlage für neue Assessment-Zuweisungen öffnen',
  'portfolio.customizationTemplate.reviewRequired': 'Prüfung erforderlich',
  'portfolio.customizationTemplate.reviewRequiredAria':
    'Individualisierungsvorlage öffnen: Der gespeicherte Vorlagenstand ist beschädigt und erfordert eine sichere Klärung',
  'portfolio.profile.prefix': 'Profil:',
  'portfolio.profile.unnamed': 'Unbenanntes Profil',
  'portfolio.profile.version': 'v{version}',
  'portfolio.profile.fixed': 'Fixierter Profilstand',
  'portfolio.profile.fixedShort': 'fixiert',
  'portfolio.profile.standard': 'Standardprofil',
  'portfolio.profile.reviewRequired': 'Prüfung erforderlich',
  'portfolio.profile.standardAria': 'Assessment-Profil: ausgeliefertes Standardprofil',
  'portfolio.profile.assignedAria':
    'Assessment-Profil: {name}, Version {version}, als eigener Stand fixiert',
  'portfolio.profile.updateRequiredAria':
    'Assessment kann erst nach einer sicheren Kompatibilitätsaktualisierung geöffnet werden',
  'portfolio.profile.reviewRequiredAria': 'Assessment-Profil muss vor dem Öffnen geprüft werden',
  'portfolio.open.busy': 'Wird geöffnet …',

  // Status pills
  'portfolio.status.complete': 'Abgeschlossen',
  'portfolio.status.partial': 'Teilweise',
  'portfolio.status.not_started': 'Nicht gestartet',

  // Pack labels
  'portfolio.pack.current': 'Aktuell',
  'portfolio.pack.outdated': 'Veraltet',
  'portfolio.pack.incompatible': 'Inkompatibel',
  // 'unknown' is the neutral state of a project without a catalog pin (no alarm).
  'portfolio.pack.unknown': 'Unbekannt',
  'portfolio.pack.currentTooltip':
    'Assessment ist gegen die aktuell ausgelieferte Bedrohungskatalog-Version gespeichert.',
  'portfolio.pack.outdatedTooltip':
    'Neuere Bedrohungskatalog-Version verfügbar · Neubewertung der Bedrohungsauswahl empfohlen.',
  'portfolio.pack.unknownTooltip': 'Katalogstand unbekannt · wird beim nächsten Speichern gesetzt.',

  // Relative time
  'portfolio.time.justNow': 'gerade eben',
  'portfolio.time.minAgo': 'vor {n} Min.',
  'portfolio.time.hourAgo.one': 'vor {n} Std.',
  'portfolio.time.hourAgo.other': 'vor {n} Std.',
  'portfolio.time.dayAgo.one': 'vor {n} Tag',
  'portfolio.time.dayAgo.other': 'vor {n} Tagen',
  'portfolio.time.weekAgo.one': 'vor {n} Woche',
  'portfolio.time.weekAgo.other': 'vor {n} Wochen',

  // Empty state
  'portfolio.empty.title': 'Noch kein Assessment angelegt',
  'portfolio.empty.text':
    'Legen Sie Ihr erstes AI-Assessment an oder importieren Sie ein bestehendes Assessment.',
  'portfolio.empty.cta': 'Neues Assessment anlegen',

  // Isolation note
  'portfolio.isoNote.title': 'Datenisolation:',
  'portfolio.isoNote.body':
    'Jedes Assessment hält seinen eigenen, unabhängigen Assessment-Zustand. Wechsel zwischen Assessments laden die jeweilige Arbeitskopie.',

  // Dialog: new assessment
  'portfolio.dlg.new.label': 'Assessment-Name',
  'portfolio.dlg.new.cancel': 'Abbrechen',

  // Dialog: delete
  'portfolio.dlg.delete.title': 'Assessment löschen?',
  'portfolio.dlg.delete.body':
    'Das Assessment „{name}“ und alle zugehörigen Daten werden aus diesem Browser entfernt. Rückgängig machen lässt sich das nur direkt danach. Eine verknüpfte Arbeitsdatei bleibt erhalten.',
  'portfolio.dlg.delete.confirm': 'Endgültig löschen',

  // Dialog: import preview
  'portfolio.dlg.import.title': 'Klassischen Assessment-Export importieren',
  'portfolio.dlg.import.dropHint': 'Datei hier ablegen oder auswählen',
  'portfolio.dlg.import.browse': 'Datei wählen …',
  'portfolio.dlg.import.preview': 'Vorschau',
  'portfolio.dlg.import.fileOrigin':
    'Quelle: riskfant-Assessment-Export ({brand}, {date})',
  'portfolio.dlg.import.fieldName': 'Name für den Import',
  'portfolio.dlg.import.nameConflict':
    'Ein Assessment mit diesem Namen gibt es bereits. Der Name oben wurde deshalb angepasst. Sie können ihn ändern.',
  'portfolio.dlg.import.confirm': 'Importieren',
  'portfolio.dlg.import.invalid':
    'Diese Datei ist keine Projektdatei von riskfant. Wählen Sie eine Datei, die Sie über „Exportieren“ im Portfolio erstellt haben.',
  'portfolio.dlg.import.commitFailed':
    'Das Assessment konnte nicht angelegt werden. Ihre bestehenden Daten bleiben unverändert. Prüfen Sie den verfügbaren lokalen Speicher und versuchen Sie es erneut.',
  'portfolio.dlg.import.checking': 'Datei wird geprüft …',
  'portfolio.dlg.import.checksumFail':
    'Die Datei wurde nach dem Export verändert oder ist beschädigt. Verwenden Sie die Originaldatei oder exportieren Sie das Assessment erneut.',
  'portfolio.dlg.import.schemaNewer':
    'Diese Datei wurde mit einer neueren Version von riskfant erstellt. Verwenden Sie eine aktuelle Version und importieren Sie die Datei dort erneut. (Dateiformat {have}, unterstützt bis {want})',
  'portfolio.dlg.import.readerNewer':
    'Diese Datei wurde mit einer neueren Version von riskfant erstellt. Verwenden Sie eine aktuelle Version und importieren Sie die Datei dort erneut. (Dateiformat {have}, unterstützt bis {want})',
  'portfolio.dlg.import.capabilityUnsupported':
    'Diese Datei nutzt Funktionen einer neueren Version von riskfant. Verwenden Sie eine aktuelle Version und importieren Sie die Datei dort erneut.',
  'portfolio.dlg.import.schemaUnknown':
    'Das Format dieser Datei ist unbekannt. Sie ist möglicherweise beschädigt oder stammt aus einer sehr alten Version. Exportieren Sie das Assessment erneut aus der Quelle.',
  'portfolio.dlg.import.sizeLimit':
    'Die Datei ist zu groß für den Import. Teilen Sie die Inhalte auf mehrere Assessments auf oder wenden Sie sich an die Stelle, von der Sie die Anwendung erhalten haben.',

  // Toast and feedback
  'portfolio.toast.imported': 'Assessment importiert',
  'portfolio.toast.duplicated': 'Assessment dupliziert',
  'portfolio.toast.renamed': 'Assessment umbenannt',
  'portfolio.toast.deleted': 'Assessment gelöscht',

  ...({}),
  ...({}),
  ...({}),
  ...({}),
};

/** @type {TransMap} */
const EN = {
  'portfolio.recovery.open': 'Back up & restore',
  'portfolio.pageTitle': 'Overview',
  'portfolio.subtitle.one': '{n} assessment · {reviewed} in progress · {outdated} with pack note',
  'portfolio.subtitle.other':
    '{n} assessments · {reviewed} in progress · {outdated} with pack notes',
  'portfolio.breadcrumbAria': 'Assessment navigation',
  'portfolio.portfolio': 'Portfolio',
  'portfolio.backToPortfolio': 'To overview',

  'portfolio.untitledProject': 'New assessment',
  'portfolio.duplicateSuffix': ' (copy)',

  'portfolio.riskClass.high': 'High-Risk',
  'portfolio.riskClass.limited': 'Limited Risk',
  'portfolio.riskClass.manufacturerOnly': 'Product Manufacturer Obligations',
  'portfolio.riskClass.authorisedRepresentative': 'Authorised Representative',
  'portfolio.riskClass.minimal': 'Minimal Risk',
  'portfolio.riskClass.gpaiModel': 'General-purpose AI model',
  'portfolio.riskClass.gpaiModelSystemicRisk': 'AI model with systemic risk',
  'portfolio.riskClass.prohibited': 'Prohibited',
  'portfolio.riskClass.unacceptable': 'Prohibited',
  'portfolio.riskClass.gpai': 'GPAI',
  'portfolio.riskClass.ariaHigh': 'EU AI Act classification: High-Risk',
  'portfolio.riskClass.ariaLimited': 'EU AI Act classification: Limited Risk',
  'portfolio.riskClass.ariaManufacturerOnly':
    'EU AI Act classification: product manufacturer obligations',
  'portfolio.riskClass.ariaAuthorisedRepresentative':
    'EU AI Act classification: authorised representative',
  'portfolio.riskClass.ariaMinimal': 'EU AI Act classification: Minimal Risk',
  'portfolio.riskClass.ariaGpaiModel': 'EU AI Act result: general-purpose AI model (Art. 53)',
  'portfolio.riskClass.ariaGpaiModelSystemicRisk':
    'EU AI Act result: general-purpose AI model with systemic risk (Art. 51)',
  'portfolio.riskClass.ariaProhibited': 'EU AI Act classification: Prohibited (Art. 5)',
  'portfolio.riskClass.ariaUnacceptable': 'EU AI Act classification: Prohibited (Art. 5)',
  'portfolio.riskClass.ariaGpai': 'General-Purpose AI model (Art. 51)',
  'portfolio.tag.versionAria': 'Assessment version: {v}',

  'portfolio.newProject': 'New assessment',
  'portfolio.importPackage': 'Import assessment package',
  'portfolio.importPackageAria': 'Import an assessment package or classic assessment export',

  'portfolio.col.name': 'Name',
  'portfolio.col.threats': 'Threats',
  'portfolio.col.eaiAct': 'EU AI Act',
  'portfolio.col.gdpr': 'GDPR progress',
  'portfolio.col.updated': 'Updated',
  'portfolio.col.pack': 'Pack',
  'portfolio.col.actions': 'Actions',
  'portfolio.threatsProgressAria': 'Threats decided',

  'portfolio.actions.open': 'Open',
  'portfolio.actions.reviewAndOpen': 'Review and open',
  'portfolio.actions.moreAria': 'Assessment actions',
  'portfolio.actions.duplicate': 'Duplicate',

  // Assessment-bound profile versions + safe opening/recovery UX
  'portfolio.customizationTemplate.label': 'Customisation template',
  'portfolio.customizationTemplate.openAria':
    'Open the portfolio template for new assessment assignments',
  'portfolio.customizationTemplate.reviewRequired': 'Review required',
  'portfolio.customizationTemplate.reviewRequiredAria':
    'Open the customisation template: the stored template is damaged and requires safe resolution',
  'portfolio.profile.prefix': 'Profile:',
  'portfolio.profile.unnamed': 'Unnamed profile',
  'portfolio.profile.version': 'v{version}',
  'portfolio.profile.fixed': 'Fixed profile version',
  'portfolio.profile.fixedShort': 'fixed',
  'portfolio.profile.standard': 'Standard profile',
  'portfolio.profile.reviewRequired': 'Review required',
  'portfolio.profile.standardAria': 'Assessment profile: shipped standard profile',
  'portfolio.profile.assignedAria':
    'Assessment profile: {name}, version {version}, fixed as its own snapshot',
  'portfolio.profile.updateRequiredAria':
    'Assessment can only be opened after a safe compatibility update',
  'portfolio.profile.reviewRequiredAria': 'The assessment profile must be reviewed before opening',
  'portfolio.open.busy': 'Opening …',

  'portfolio.status.complete': 'Complete',
  'portfolio.status.partial': 'Partial',
  'portfolio.status.not_started': 'Not started',

  'portfolio.pack.current': 'Current',
  'portfolio.pack.outdated': 'Outdated',
  'portfolio.pack.incompatible': 'Incompatible',
  'portfolio.pack.unknown': 'Unknown',
  'portfolio.pack.currentTooltip':
    'This assessment is saved against the currently shipped threat catalog version.',
  'portfolio.pack.outdatedTooltip':
    'A newer threat catalog version is available · re-reviewing the threat selection is recommended.',
  'portfolio.pack.unknownTooltip': 'Catalog version unknown · will be set on the next save.',

  'portfolio.time.justNow': 'just now',
  'portfolio.time.minAgo': '{n} min ago',
  'portfolio.time.hourAgo.one': '{n} hr ago',
  'portfolio.time.hourAgo.other': '{n} hrs ago',
  'portfolio.time.dayAgo.one': '{n} day ago',
  'portfolio.time.dayAgo.other': '{n} days ago',
  'portfolio.time.weekAgo.one': '{n} week ago',
  'portfolio.time.weekAgo.other': '{n} weeks ago',

  'portfolio.empty.title': 'No assessments yet',
  'portfolio.empty.text': 'Create your first AI assessment or import an existing assessment.',
  'portfolio.empty.cta': 'Create assessment',

  'portfolio.isoNote.title': 'Data isolation:',
  'portfolio.isoNote.body':
    'Each assessment keeps its own independent state. Switching between assessments loads the respective working copy.',

  'portfolio.dlg.new.label': 'Assessment name',
  'portfolio.dlg.new.cancel': 'Cancel',

  'portfolio.dlg.delete.title': 'Delete assessment?',
  'portfolio.dlg.delete.body':
    'The assessment "{name}" and all associated data are removed from this browser. You can undo this only right afterwards. A linked working file is kept.',
  'portfolio.dlg.delete.confirm': 'Delete permanently',

  'portfolio.dlg.import.title': 'Import classic assessment export',
  'portfolio.dlg.import.dropHint': 'Drop file here or browse',
  'portfolio.dlg.import.browse': 'Choose file …',
  'portfolio.dlg.import.preview': 'Preview',
  'portfolio.dlg.import.fileOrigin':
    'Source: riskfant assessment export ({brand}, {date})',
  'portfolio.dlg.import.fieldName': 'Name for the imported assessment',
  'portfolio.dlg.import.nameConflict':
    'An assessment with this name already exists, so the name above was adjusted. You can change it.',
  'portfolio.dlg.import.confirm': 'Import',
  'portfolio.dlg.import.invalid':
    'This file is not a riskfant project file. Choose a file you created with “Export” in the portfolio.',
  'portfolio.dlg.import.commitFailed':
    'The assessment could not be created. Your existing data remains unchanged. Check the available local storage and try again.',
  'portfolio.dlg.import.checking': 'Checking file …',
  'portfolio.dlg.import.checksumFail':
    'The file was changed after export or is damaged. Use the original file or export the assessment again.',
  'portfolio.dlg.import.schemaNewer':
    'This file was created with a newer version of riskfant. Use a current version and import the file there again. (File format {have}, supported up to {want})',
  'portfolio.dlg.import.readerNewer':
    'This file was created with a newer version of riskfant. Use a current version and import the file there again. (File format {have}, supported up to {want})',
  'portfolio.dlg.import.capabilityUnsupported':
    'This file uses features of a newer version of riskfant. Use a current version and import the file there again.',
  'portfolio.dlg.import.schemaUnknown':
    'The format of this file is unknown. It may be damaged or come from a very old version. Export the assessment again from its source.',
  'portfolio.dlg.import.sizeLimit':
    'The file is too large to import. Split the content across several assessments or contact the source you obtained the application from.',

  'portfolio.toast.imported': 'Assessment imported',
  'portfolio.toast.duplicated': 'Assessment duplicated',
  'portfolio.toast.renamed': 'Assessment renamed',
  'portfolio.toast.deleted': 'Assessment deleted',

  ...({}),
  ...({}),
  ...({}),
  ...({}),
};

/**
 * Registers every portfolio translation with the core i18n. Idempotent:
 * repeated calls overwrite the same keys only. Requires
 * `window.__RKF_I18N__`.
 */
export function registerPortfolioI18N() {
  try {
    const bridge = window.__RKF_I18N__;
    if (!bridge || typeof bridge.registerTranslations !== 'function') {
      console.warn('[portfolio] i18n bridge unavailable - using fallbacks only');
      return { ok: false, reason: 'no-bridge' };
    }
    bridge.registerTranslations('de', DE);
    bridge.registerTranslations('en', EN);
    return { ok: true, keys: Object.keys(DE).length };
  } catch (err) {
    console.error('[portfolio] registerPortfolioI18N failed:', err);
    return { ok: false, error: err };
  }
}

/**
 * Thin lazy t() wrapper. Resolves against the core bridge at call time and
 * interpolates `{param}` placeholders from `params`. Falls back to
 * `fallback` when the bridge is unavailable or the key is missing.
 *
 * @param {string} key
 * @param {string} fallback
 * @param {Record<string, string|number>} [params]
 * @returns {string}
 */
export function pt(key, fallback, params) {
  let v = fallback;
  try {
    const bridge = window.__RKF_I18N__;
    if (bridge && typeof bridge.t === 'function') {
      const result = bridge.t(key, params || {});
      if (result && result !== key) v = result;
    }
  } catch (_e) {
    /* fallback kicks in */
  }

  if (params && typeof v === 'string') {
    // Interpolate the fallback when the core t() did not.
    v = v.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  }
  return v;
}

/** For tests and debugging: bundle inspection. */
export const __PORTFOLIO_I18N__ = Object.freeze({ DE, EN });
