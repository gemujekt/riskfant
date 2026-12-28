/**
 * @file i18n/ui-v2/toasts.js
 * Confirmations (toasts) of the new interface for texts of de.js/en.js that the shared exporters show.
 * Registered after de.js/en.js, so these win only in builds of the new interface; the existing
 * interface keeps its texts. Rules: the names of the Export-Center (Nachweispaket, Feldgenauer Export,
 * Entscheidungspfad), module names instead of area names, no file names (the browser shows the
 * download), no English terms in German, ellipsis "…" instead of three dots.
 * 
 */
import deApp from '../de.js';
import enApp from '../en.js';

// Messages of the evidence package (verification results and errors): the same texts as the app with
// the name of the Export-Center card instead of "Evidence-Bundle".
const TERMS = {
  de: [
    [/Evidence-Bundle/g, 'Nachweispaket'],
    [/Bundle-Prüfung/g, 'Prüfung des Nachweispakets'],
    [/\bBundle\b/g, 'Nachweispaket'],
  ],
  en: [
    [/[Ee]vidence bundle/g, (m) => (m[0] === 'E' ? 'Evidence package' : 'evidence package')],
    [/\bBundle\b/g, 'Package'],
    [/\bbundle\b/g, 'package'],
  ],
};
const evidenceTexts = (dict, lang) =>
  Object.fromEntries(
    Object.entries(dict)
      .filter(([k, v]) => k.startsWith('toast.evidenceBundle') && typeof v === 'string')
      .map(([k, v]) => [k, TERMS[lang].reduce((s, [re, to]) => s.replace(re, to), v)]),
  );

export default {
  de: {
    ...evidenceTexts(deApp, 'de'),
    'export.diagram.flowchart.successSvg':
      'Entscheidungspfad des EU-KI-VO-Checks als SVG-Grafik exportiert.',
    'export.diagram.flowchart.successPng':
      'Entscheidungspfad des EU-KI-VO-Checks als PNG-Bild exportiert.',
    'export.diagram.flowchart.emptyToast':
      'Noch keine Einstufung vorhanden. Beantworten Sie zuerst die Fragen der Einstufung.',
    'export.annex.toast.oscalDone':
      'Bündel im OSCAL-Format exportiert (Pflichtenkatalog, Komponentenbeschreibung, Bewertungsergebnisse, Maßnahmenplan).',
    'export.annex.toast.oscalSplitDone':
      'Einzeldateien im OSCAL-Format als ZIP exportiert (Pflichtenkatalog, Komponentenbeschreibung, Bewertungsergebnisse, Maßnahmenplan).',
    'export.success.threatsXlsx': 'Excel-Datei mit den Bedrohungen zum Download bereitgestellt.',
    'export.success.threatsCsv': 'CSV-Datei mit den Bedrohungen zum Download bereitgestellt.',
    'export.success.aiactXlsx': 'Excel-Datei des EU-KI-VO-Checks zum Download bereitgestellt.',
    'export.success.gdprXlsx': 'Excel-Datei des DSGVO-Checks zum Download bereitgestellt.',
    'export.success.gdprCsv': 'CSV-Datei des DSGVO-Checks zum Download bereitgestellt.',
    'storageBudget.emergencyExportSuccess':
      'Notfall-Projektdatei zum Download bereitgestellt. Prüfen Sie, ob sie gespeichert wurde, und klicken Sie dann auf „Ich habe die Datei gespeichert“.',
    'projectFile.importSuccessWithBackup':
      'Projektdatei vollständig importiert. Ihr vorheriger Stand wurde vorher als Projektdatei heruntergeladen.',
    'toast.comparisonXlsxExported': 'Vergleich als Excel-Datei zum Download bereitgestellt.',
    'projectFile.exportTriggered': 'Projektdatei zum Download bereitgestellt.',
    toastJsonExported:
      'Statusdatei des EU-KI-VO-Checks zum Download bereitgestellt. Sie können sie später im EU-KI-VO-Check wieder einlesen.',
    'gdpr.json.exported':
      'Statusdatei des DSGVO-Checks zum Download bereitgestellt. Sie können sie später im DSGVO-Check wieder einlesen.',
    'toast.euAiActImportNoState': 'Die Datei enthält keinen Stand des EU-KI-VO-Checks.',
    'toast.evidenceBundleExported':
      'Nachweispaket (ZIP) zum Download bereitgestellt. Empfänger können mit „Nachweispaket prüfen“ kontrollieren, dass es unverändert ist.',
    'toast.evidenceBundleError':
      'Das Nachweispaket konnte nicht erstellt werden. Es wurde keine Datei erstellt. Bitte versuchen Sie es erneut.',
    'export.mapping.toast.importFailed':
      'Import fehlgeschlagen. Bitte wählen Sie eine JSON-Datei mit einem Profil für den feldgenauen Export.',
    'export.mapping.toast.ran':
      'Feldgenauer Export zum Download bereitgestellt (Datenzeilen: {rows}).',
    'export.mapping.toast.runFailed':
      'Der feldgenaue Export ist fehlgeschlagen; es wurde keine Datei erstellt. Bitte versuchen Sie es erneut.',
    'export.mapping.toast.runAborted': 'Feldgenauer Export abgebrochen: {reason}',
    'export.mapping.toast.ranEmpty':
      'Feldgenauer Export ohne Datenzeilen: Die Datei enthält nur die Kopfzeile ({granularity}). Prüfen Sie, ob die Bewertung die benötigten Daten enthält.',
  },
  en: {
    ...evidenceTexts(enApp, 'en'),
    'export.diagram.flowchart.successSvg':
      'Decision path of the EU AI Act Check exported as an SVG graphic.',
    'export.diagram.flowchart.successPng':
      'Decision path of the EU AI Act Check exported as a PNG image.',
    'export.diagram.flowchart.emptyToast':
      'There is no classification yet. Answer the questions of the classification first.',
    'export.annex.toast.oscalDone':
      'Bundle in OSCAL format exported (obligations catalog, component description, assessment results, plan of action).',
    'export.annex.toast.oscalSplitDone':
      'Individual files in OSCAL format exported as ZIP (obligations catalog, component description, assessment results, plan of action).',
    'export.success.threatsXlsx': 'Excel file with the threats is ready for download.',
    'export.success.threatsCsv': 'CSV file with the threats is ready for download.',
    'export.success.aiactXlsx': 'Excel file of the EU AI Act Check is ready for download.',
    'export.success.gdprXlsx': 'Excel file of the GDPR Check is ready for download.',
    'export.success.gdprCsv': 'CSV file of the GDPR Check is ready for download.',
    'storageBudget.emergencyExportSuccess':
      'Emergency project file provided for download. Check that it was saved, then click “I saved the file”.',
    'projectFile.importSuccessWithBackup':
      'Project file imported completely. Your previous state was downloaded as a project file first.',
    'toast.comparisonXlsxExported': 'Comparison is ready for download as an Excel file.',
    'projectFile.exportTriggered': 'Project file is ready for download.',
    toastJsonExported:
      'Status file of the EU AI Act Check is ready for download. You can import it again later in the EU AI Act Check.',
    'gdpr.json.exported':
      'Status file of the GDPR Check is ready for download. You can import it again later in the GDPR Check.',
    'toast.euAiActImportNoState': 'The file does not contain a state of the EU AI Act Check.',
    'toast.evidenceBundleExported':
      'Evidence package (ZIP) is ready for download. Recipients can use “Verify evidence package” to check that it is unchanged.',
    'toast.evidenceBundleError':
      'The evidence package could not be created. No file was created. Please try again.',
    'export.mapping.toast.importFailed':
      'Import failed. Please select a JSON file with a profile for the field-mapped export.',
    'export.mapping.toast.ran': 'Field-mapped export is ready for download (data rows: {rows}).',
    'export.mapping.toast.runFailed':
      'The field-mapped export failed; no file was created. Please try again.',
    'export.mapping.toast.runAborted': 'Field-mapped export aborted: {reason}',
    'export.mapping.toast.ranEmpty':
      'Field-mapped export without data rows: the file only contains the header ({granularity}). Check whether the assessment contains the required data.',
  },
};
