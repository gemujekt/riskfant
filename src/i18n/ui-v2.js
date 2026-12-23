/**
 * @file i18n/ui-v2.js
 * @description
 * DE/EN texts of the new interface (UI v2, build flag RISKFANT_UI_V2=1, src/ui-v2/). Registered at
 * runtime by src/ui-v2/lib/rkf.js (registerTranslations), shipped only in UI v2 builds.
 * Parity, placeholders and runtime-key usage are checked by scripts/verify-i18n-completeness.mjs
 * (RUNTIME_MODULE_I18N). Keys use the prefix `v2.`; texts that already exist in de.js/en.js are
 * reused from there and never duplicated here.
 */

import shell from './ui-v2/shell.js';
import views from './ui-v2/views.js';
import copy from './ui-v2/copy.js';
import risiko from './ui-v2/risiko.js';
import kivo from './ui-v2/kivo.js';
import dsgvo from './ui-v2/dsgvo.js';
import dsgvoCatalog from './ui-v2/dsgvo-catalog.js';
import enSentenceCase from './ui-v2/en-sentence-case.js';
import flows from './ui-v2/flows.js';
import systemprofil from './ui-v2/systemprofil.js';
import toasts from './ui-v2/toasts.js';

// enSentenceCase first: the areas and the overrides below may refine single labels further.
const AREAS = [
  enSentenceCase,
  shell,
  flows,
  views,
  copy,
  risiko,
  kivo,
  dsgvo,
  dsgvoCatalog,
  toasts,
  systemprofil,
];

export const UI_V2_MESSAGES = Object.freeze({
  de: Object.freeze({
    ...Object.assign({}, ...AREAS.map((a) => a.de)),
    // Wording of the new interface for texts of de.js/en.js that read too technical on screen
    // (registered after de.js/en.js, so these win only in UI v2 builds).
    'export.evidence.desc':
      'Vollständiges Nachweispaket: drei PDF- und drei Excel-Berichte auf demselben festgehaltenen Maßnahmenstand, dazu der maschinenlesbare Stand, ein Prüfsummenverzeichnis und die Herkunftsangaben. Es entsteht ganz oder gar nicht.',
    'export.annex.card.title': 'Anhang-IV-Bericht (auch im OSCAL-Format)',
    'export.annex.card.desc':
      'Erstellt aus der Bewertung eine Gliederung nach Anhang IV mit Stand und Lücken je Punkt sowie eine Fassung im OSCAL-Format (Open Security Controls Assessment Language) für Prüfer und Werkzeuge für Governance, Risiko und Compliance. Er ersetzt nicht die technische Dokumentation, die der Anbieter erstellen muss.',
    'export.annex.card.feat1': 'Alle neun Punkte aus Anhang IV (Art. 11) mit Stand und Lücken',
    'export.annex.card.feat2':
      'OSCAL 1.1.3 als Bündel oder als Einzeldateien (Katalog, Komponentenbeschreibung, Bewertungsergebnisse, Maßnahmenplan)',
    'export.annex.card.feat4': 'Gleiche Eingaben ergeben die gleiche Ausgabe',
    'export.annex.card.btn': 'Anhang-IV-Bericht öffnen',
    'export.annex.dialog.title': 'Anhang-IV-Bericht (auch im OSCAL-Format)',
    'export.annex.toast.annexDone': 'Anhang-IV-Bericht exportiert.',
    'euAiAct.exp.json.feat3': 'Verknüpfte Maßnahmen mit Richtlinie, Kennungen und Prüfsumme',
    'gdpr.exp.json.feat3': 'Verknüpfte Maßnahmen mit Richtlinie, Kennungen und Prüfsumme',
    'v2.gdpr.exportPdfEn': 'PDF herunterladen (EN)',
    'v2.gdpr.csvCreating': 'CSV-Export wird erstellt …',
    'v2.gdpr.importBackupFailed':
      'Die Sicherung konnte nicht erstellt werden. Es wurde nichts importiert.',
    // Word dialog: module product names, no "Nachweis-Paket", no "(e)" plurals.
    'docx.dialog.intro':
      'Stellen Sie den Word-Bericht zusammen: Module, ein gemeinsames Dokument oder eines je Modul, und die Berichtssprache.',
    'docx.dialog.module.analysis': 'KI-Risiko-Check',
    'docx.dialog.module.aiact': 'EU-KI-VO-Check',
    'docx.dialog.module.dsgvo': 'DSGVO-Check',
    'docx.dialog.previewCombined': 'Es wird ein gemeinsames Dokument erstellt.',
    'docx.dialog.previewPerModule': 'Es werden {count} Dokumente erstellt, eines je Modul.',
    'docx.dialog.generating': 'Wird erstellt …',
    // Annex IV dialog: what each file is for, without format internals.
    'export.annex.dialog.intro':
      'Wählen Sie, welche Datei aus der aktuellen Bewertung des EU-KI-VO-Checks erzeugt werden soll.',
    'export.annex.format.annexIv': 'Anhang-IV-Bericht',
    'export.annex.format.annexIvDesc':
      'Alle neun Punkte aus Anhang IV mit Stand und Lücken je Punkt, als JSON-Datei. Er ersetzt nicht die technische Dokumentation des Anbieters.',
    'export.annex.format.oscal': 'OSCAL-Format, eine Datei',
    'export.annex.format.oscalDesc':
      'Die Bewertung im OSCAL-Format 1.1.3 (Open Security Controls Assessment Language) für Prüfer und Werkzeuge für Governance, Risiko und Compliance: Katalog der Pflichten, Komponentenbeschreibung des Systems, Bewertungsergebnisse und Maßnahmenplan in einer Datei.',
    'export.annex.format.oscalSplit': 'OSCAL-Format, Einzeldateien (ZIP)',
    'export.annex.format.oscalSplitDesc':
      'Dieselben OSCAL-Teile als getrennte Dateien in einem ZIP-Archiv; jede Datei lässt sich einzeln in Prüfwerkzeuge laden.',
    'export.annex.format.operatorDossier': 'Betreiberdossier (Art. 26)',
    'export.annex.format.operatorDossierDesc':
      'Für Betreiber: Stand der Betreiberpflichten nach Art. 26 ff. und der Grundrechte-Folgenabschätzung nach Art. 27. Betreiber nutzen es statt des Anhang-IV-Berichts.',
    // Deletion dialog in plain words: no storage technology, no other builds, no capitals for emphasis.
    'dataDeletion.intro':
      'Übersicht der Daten dieser Anwendung in diesem Browser. Die Löschung umfasst die angezeigten Einträge einschließlich ihrer lokalen Sicherungskopien. Heruntergeladene Dateien und Arbeitsdateien auf dem Datenträger bleiben erhalten.',
    // One term for the safe startup in both places where it appears (boot screen, single-writer lock).
    'singleWriter.recovery.eyebrow': 'Sicherer Start angehalten',
    'dataDeletion.title': 'Datenbestand & Löschen',
    // The new interface has no numbered steps: the system description comes from the system info.
    'versioning.noSystemDesc': 'Noch keine Systembeschreibung. Ergänzen Sie sie in der Systeminfo.',
    'threatCatalog.info':
      'Standardmäßig gilt der Katalog mit {n} KI-Bedrohungen. Einen eigenen Katalog können Sie hier importieren.',
    'export.mapping.manager.title': 'Feldgenauer Export',
    'export.mapping.manager.intro':
      'Wählen Sie ein Profil und exportieren Sie die EU-KI-VO-Bewertung mit „Mit diesem Profil exportieren“ in das Format Ihres Zielsystems. Mitgelieferte Vorlagen lassen sich direkt verwenden oder kopieren und anpassen. Das Speichern eines Profils sichert nur dessen Einstellungen, nicht die Daten.',
    'export.mapping.manager.summary': '{kind}-Datei mit {count} Spalten',
    'dataDeletion.countAssessment': '{n} Assessments',
    'dataDeletion.countAssessmentOne': '{n} Assessment',
    'dataDeletion.countWorkingFileLinksOne':
      '{n} Verknüpfung zu einer Arbeitsdatei (bei einer verschlüsselten Arbeitsdatei einschließlich des privaten Schlüssels; die Datei selbst bleibt erhalten)',
    'dataDeletion.countBackups': '{n} Sicherungskopien',
    'dataDeletion.countBackupsOne': '{n} Sicherungskopie',
    'dataDeletion.countSettings':
      '{n} Einstellungen (Sprache, Darstellung)',
    'dataDeletion.includeSettingsLabel':
      'Einstellungen (Sprache, Darstellung) ebenfalls löschen',
    'dataDeletion.confirmBody':
      'Diese Aktion entfernt die oben aufgeführten Daten einschließlich der Sicherungskopien aus diesem Browser. Heruntergeladene Dateien und externe Kopien bleiben bestehen und müssen bei Bedarf separat gelöscht werden. Der Vorgang lässt sich nicht rückgängig machen.',
    'dataDeletion.doneBody':
      '{n} Einträge wurden aus diesem Browser gelöscht. Heruntergeladene Dateien, Sicherungen und andere externe Kopien bleiben erhalten. Löschen Sie diese bei Bedarf separat.',
    'dataDeletion.doneBodyOne':
      '{n} Eintrag wurde aus diesem Browser gelöscht. Heruntergeladene Dateien, Sicherungen und andere externe Kopien bleiben erhalten. Löschen Sie diese bei Bedarf separat.',
  }),
  en: Object.freeze({
    ...Object.assign({}, ...AREAS.map((a) => a.en)),
    'export.evidence.desc':
      'Complete evidence package: three PDF and three Excel reports on the same frozen measures state, plus the machine-readable state, a checksum list and the provenance details. It is created in full or not at all.',
    'export.annex.card.title': 'Annex IV report (also in OSCAL format)',
    'export.annex.card.desc':
      'Builds an Annex IV outline from the assessment, with status and gaps for each point, and a version in OSCAL format (Open Security Controls Assessment Language) for auditors and governance, risk and compliance tools. It does not replace the technical documentation the provider has to prepare.',
    'export.annex.card.feat1': 'All nine Annex IV points (Art. 11) with status and gaps',
    'export.annex.card.feat2':
      'OSCAL 1.1.3 as a bundle or as single files (catalog, component definition, assessment results, plan of action)',
    'export.annex.card.feat4': 'The same inputs always give the same output',
    'export.annex.card.btn': 'Open Annex IV report',
    'export.annex.dialog.title': 'Annex IV report (also in OSCAL format)',
    'export.annex.toast.annexDone': 'Annex IV report exported.',
    'euAiAct.exp.json.feat3': 'Linked measures with policy, identifiers and checksum',
    'gdpr.exp.json.feat3': 'Linked measures with policy, identifiers and checksum',
    'v2.gdpr.exportPdfEn': 'Download PDF (EN)',
    'v2.gdpr.csvCreating': 'Creating CSV export …',
    'v2.gdpr.importBackupFailed': 'The backup could not be created. Nothing was imported.',
    'docx.dialog.intro':
      'Put the Word report together: modules, one combined document or one per module, and the report language.',
    'docx.dialog.module.analysis': 'AI Risk Check',
    'docx.dialog.module.aiact': 'EU AI Act Check',
    'docx.dialog.module.dsgvo': 'GDPR Check',
    'docx.dialog.previewCombined': 'One combined document will be created.',
    'docx.dialog.previewPerModule': '{count} documents will be created, one per module.',
    'docx.dialog.generating': 'Creating …',
    'export.annex.dialog.intro':
      'Choose which file to create from the current assessment of the EU AI Act Check.',
    'export.annex.format.annexIv': 'Annex IV report',
    'export.annex.format.annexIvDesc':
      'All nine Annex IV points with status and gaps for each point, as a JSON file. It does not replace the technical documentation of the provider.',
    'export.annex.format.oscal': 'OSCAL format, single file',
    'export.annex.format.oscalDesc':
      'The assessment in OSCAL format 1.1.3 (Open Security Controls Assessment Language) for auditors and governance, risk and compliance tools: catalog of obligations, component definition of the system, assessment results and plan of action in one file.',
    'export.annex.format.oscalSplit': 'OSCAL format, separate files (ZIP)',
    'export.annex.format.oscalSplitDesc':
      'The same OSCAL parts as separate files in one ZIP archive; each file can be loaded into review tools on its own.',
    'export.annex.format.operatorDossier': 'Deployer dossier (Art. 26)',
    'export.annex.format.operatorDossierDesc':
      'For deployers: the status of the deployer obligations under Art. 26 et seq. and of the fundamental rights impact assessment under Art. 27. Deployers use it instead of the Annex IV report.',
    'dataDeletion.intro':
      'Overview of the data of this application in this browser. Deletion includes the listed entries and their local backup copies. Downloaded files and working files on disk are kept.',
    'singleWriter.recovery.eyebrow': 'Safe startup paused',
    'dataDeletion.title': 'Data inventory & deletion',
    'versioning.noSystemDesc': 'No system description yet. Add it in the system info.',
    'threatCatalog.info':
      'The standard catalog of {n} AI threats applies by default. You can import your own catalog here.',
    'export.mapping.manager.title': 'Field-mapped export',
    'export.mapping.manager.intro':
      'Choose a profile and export the EU AI Act assessment in the format of your target system with “Export with this profile”. Built-in templates can be used directly or copied and adapted. Saving a profile only saves its settings, not the data.',
    'export.mapping.manager.summary': '{kind} file with {count} columns',
    'dataDeletion.countAssessment': '{n} assessments',
    'dataDeletion.countAssessmentOne': '{n} assessment',
    'dataDeletion.countWorkingFileLinksOne':
      '{n} working-file link (for an encrypted working file including the private key; the file itself remains)',
    'dataDeletion.countBackups': '{n} backup copies',
    'dataDeletion.countBackupsOne': '{n} backup copy',
    'dataDeletion.countSettings':
      '{n} settings (language, appearance)',
    'dataDeletion.includeSettingsLabel':
      'Also delete settings (language, appearance)',
    'dataDeletion.confirmBody':
      'This removes the data listed above, including backup copies, from this browser. Downloaded files and external copies remain and must be deleted separately if required. This action cannot be undone.',
    'dataDeletion.doneBody':
      '{n} entries were deleted from this browser. Downloaded files, backups and other external copies are kept. Delete them separately if required.',
    'dataDeletion.doneBodyOne':
      '{n} entry was deleted from this browser. Downloaded files, backups and other external copies are kept. Delete them separately if required.',
  }),
});
