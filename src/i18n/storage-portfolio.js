/**
 * DE/EN copy of the portfolio on the assessment repository. Own module per strand: only IndexedDB-configured portfolio builds
 * reach these texts (every caller sits behind __RKF_ASSESSMENT_STORAGE__),
 * so localStorage builds carry none of it. DE/EN parity is checked by
 * scripts/verify-i18n-completeness.mjs (group `storage-portfolio`).
 */
import { getCurrentLanguage } from '../core/i18n.js';

export const STORAGE_PORTFOLIO_COPY = Object.freeze({
  de: Object.freeze({
    deleteDoneLead: 'Das Assessment wurde gelöscht.',
    deleteOpenDataInventory: 'Datenbestand & Löschen öffnen',
    emergencyExport:
      'Die letzten Eingaben konnten vor dem Export nicht gesichert werden. Die Datei enthält den zuletzt bestätigten Stand und ist als Notexport gekennzeichnet. Prüfen Sie den Inhalt, bevor Sie Daten löschen.',
    emergencyExportUnreadable:
      'Einzelne Assessments konnten nicht gelesen werden. Die Datei enthält ihre gespeicherten Rohdaten ohne Prüfung und ist als Notexport gekennzeichnet. Sie ist keine vollständige Sicherung. Löschen Sie Daten erst, wenn Sie den Inhalt geprüft haben.',
    emergencyExportAck:
      'Mir ist bewusst, dass der Notexport unvollständig sein kann und nicht lesbare Assessments nach dem Löschen nicht wiederhergestellt werden können.',
    deleteRepositoryTraces:
      'In der lokalen Datenbank wurden noch Hinweise auf den Namen gefunden, etwa in älteren Verwaltungsdaten. Für eine vollständige Entfernung nutzen Sie „Datenbestand & Löschen“.',
    deleteMarkerPending:
      'Ein technischer Vermerk ohne Inhalte wird beim nächsten Start automatisch bereinigt.',
    deleteTraceScanUnavailable:
      'Ob noch Reste in der lokalen Datenbank liegen, ließ sich nicht prüfen. Bei Bedarf entfernen Sie alles über „Datenbestand & Löschen“.',
    deleteLocalStorageTraces:
      'Im Browserspeicher wurden noch Hinweise auf den Namen gefunden, etwa aus der Zeit vor der Speicherumstellung. Für eine vollständige Entfernung nutzen Sie „Datenbestand & Löschen“.',
    deleteLocalStorageScanUnavailable:
      'Ob noch Reste im Browserspeicher liegen, ließ sich nicht prüfen. Bei Bedarf entfernen Sie alles über „Datenbestand & Löschen“.',
    fileTooLarge:
      'Das Assessment ist für diese Datei zu groß: Die Datei hätte mehr als {maxMb} MB und ließe sich nicht wieder einlesen. Es wurde nichts geschrieben.',
    fileTooLargeBackup:
      'Ihre Eingaben sind in diesem Browser gespeichert. Sichern Sie sie mit der Vollsicherung.',
    noExportAck:
      'Mir ist bewusst, dass ich in dieser Sitzung keine vollständige Sicherung exportiert habe und die gelöschten Daten nicht wiederhergestellt werden können.',
    writerLost:
      'Die Anwendung speichert gerade in einem anderen Tab oder Fenster. Neue Eingaben in diesem Tab werden nicht gespeichert. Schließen Sie die anderen Tabs und laden Sie diese Seite neu.',
    deletionFullBackup: 'Vollsicherung aller Assessments vor dem Löschen herunterladen',
    deletionFullBackupDone:
      'Vollsicherung mit allen {n} Assessments zum Download bereitgestellt. Prüfen Sie, ob die Datei gespeichert wurde. KI-Inventar und portfolioweite Daten sind darin nicht enthalten.',
    deletionFullBackupPartial:
      'Die Vollsicherung enthält alle {n} Assessments, davon {r} direkt wiederherstellbar. {o} Assessments sind nur als Original ohne Wiederherstellungsprüfung oder ohne gespeicherten Inhalt enthalten.',
    deletionFullBackupEmpty:
      'Es sind keine Assessments vorhanden, eine Vollsicherung ist daher nicht nötig. Das KI-Inventar und weitere portfolioweite Daten enthält nur der Rohexport der Daten im aktiven Arbeitsbereich und Profil.',
    deletionFullBackupLimit:
      'Die Vollsicherung aller Assessments ist für diesen Datenbestand nicht möglich, weil er die Grenzen des Sicherungsformats überschreitet. Es wurde keine Sicherungsdatei gespeichert. Sichern Sie Ihre Daten stattdessen mit „Lokale Rohdaten vor dem Löschen exportieren (JSON)“.',
    deletionFullBackupUnavailable:
      'Die Vollsicherung aller Assessments ist derzeit nicht möglich, weil die lokale Datenbank nicht verfügbar ist. Es wurde keine Sicherungsdatei gespeichert. Laden Sie die Anwendung neu oder sichern Sie Ihre Daten stattdessen mit „Lokale Rohdaten vor dem Löschen exportieren (JSON)“.',
    deletionFullBackupFailed:
      'Die Vollsicherung konnte nicht erstellt werden, es wurde keine Datei gespeichert. Versuchen Sie es erneut. Ohne vollständige Sicherung verlangt das Löschen eine ausdrückliche Bestätigung.',
    deletionFullBackupFailedRaw:
      'Die Vollsicherung konnte nicht erstellt werden, es wurde keine Datei gespeichert. Versuchen Sie es erneut oder nutzen Sie „Lokale Rohdaten vor dem Löschen exportieren (JSON)“.',
    fullBackupOnlyAck:
      'Mir ist bewusst, dass die Vollsicherung alle Assessments enthält, nicht aber das KI-Inventar und weitere portfolioweite Daten, und dass diese Daten nach dem Löschen nicht wiederhergestellt werden können.',
    fullBackupPartialAck:
      'Mir ist bewusst, dass {o} Assessments in der Vollsicherung nur als Original ohne Wiederherstellungsprüfung oder ohne gespeicherten Inhalt enthalten sind, dass das KI-Inventar und weitere portfolioweite Daten fehlen und dass diese Daten nach dem Löschen nicht wiederhergestellt werden können.',
    emptyPortfolioAck:
      'Mir ist bewusst, dass keine Assessments vorhanden sind und das KI-Inventar sowie weitere portfolioweite Daten nach dem Löschen nicht wiederhergestellt werden können.',
    resetMarkerPending:
      'Der Speicherstatus dieses Browsers konnte beim Löschen nicht aktualisiert werden, etwa weil der Browserspeicher voll war. Er wird beim nächsten Start abgeglichen. Die gelöschten Daten bleiben gelöscht. Bis dahin enthalten der Speicherstatus und die lokale Datenbank noch Prüfsummen über die gelöschten Daten, keine Inhalte.',
    resetMarkerDigestRetained:
      'Ein technischer Vermerk der lokalen Datenbank konnte beim Löschen noch nicht abgeschlossen werden. Bis zum nächsten Start enthält er Prüfsummen über die gelöschten Daten, keine Inhalte. Beim nächsten Start wird er abgeglichen und entfernt.',
    resetMarkerSyncPending:
      'Es wurde nichts gelöscht. Der Speicherstatus dieses Browsers ließ sich weder abgleichen noch lesen. Laden Sie die Anwendung neu: Der Abgleich wird beim Start wiederholt, danach können Sie die lokalen Daten im aktiven Arbeitsbereich und Profil löschen.',
    resetMarkerChanged:
      'Es wurde nichts gelöscht. Der Speicherstatus dieses Browsers hat sich während des Löschens geändert, etwa durch einen anderen Tab. Schließen Sie andere Tabs mit der Anwendung und versuchen Sie es erneut.',
    resetMarkerChangedLate:
      'Die Daten wurden gelöscht. Der Speicherstatus dieses Browsers hat sich währenddessen geändert, etwa durch einen anderen Tab. Er wird beim nächsten Start geprüft.',
    backupSourceChanged:
      'Die Daten haben sich seit der Sicherung geändert, etwa durch neue Eingaben oder ein neues Assessment. Die Sicherung deckt den aktuellen Stand nicht mehr ab. Erstellen Sie eine neue Sicherung oder bestätigen Sie den möglichen Verlust.',
    backupSourceChangedReload:
      'Es wurde nichts gelöscht. Die Daten haben sich seit der Sicherung geändert, etwa durch neue Eingaben oder ein neues Assessment. Die Anwendung wird neu geladen. Erstellen Sie danach eine neue Sicherung, bevor Sie die lokalen Daten im aktiven Arbeitsbereich und Profil löschen.',
    restartLockTitle: 'Neustart erforderlich',
    restartLockBody:
      'Der Wechsel zwischen zwei Assessments ist fehlgeschlagen, und der vorherige Zustand ließ sich nicht wiederherstellen. Die geöffnete Ansicht kann deshalb Angaben aus beiden Assessments enthalten.',
    restartLockSaved:
      'Damit keine dieser Angaben in ein gespeichertes Assessment gelangt, ist das Speichern gesperrt, bis die Anwendung neu gestartet wurde. Die zuletzt gespeicherten Stände Ihrer Assessments bleiben unverändert erhalten.',
    restartLockExportHint:
      'Möchten Sie den aktuell angezeigten Stand behalten, exportieren Sie ihn vor dem Neustart als Datei. Prüfen Sie die Datei vor einem Import, denn sie kann Angaben aus zwei Assessments enthalten.',
    restartLockExport: 'Aktuellen Stand exportieren',
    restartLockExportFile: 'Laufzeitstand-vor-Neustart',
    restartLockExportDone: 'Der aktuelle Stand wurde als Datei heruntergeladen.',
    restartLockExportFailed:
      'Der aktuelle Stand konnte nicht exportiert werden. Sie können die Anwendung trotzdem neu starten. Ihre zuletzt gespeicherten Assessments bleiben erhalten.',
    restartLockRestart: 'Anwendung neu starten',
    restartLockRestarting: 'Die Anwendung wird neu gestartet.',
    restartLockFileHint:
      'Startet die Anwendung nicht neu, laden Sie die lokale HTML-Datei manuell neu.',
    restartLockCode: 'Fehlercode',
  }),
  en: Object.freeze({
    deleteDoneLead: 'The assessment was deleted.',
    deleteOpenDataInventory: 'Open Data Inventory & Deletion',
    emergencyExport:
      'Your latest entries could not be saved before the export. The file contains the last confirmed state and is marked as an emergency export. Check its content before deleting data.',
    emergencyExportUnreadable:
      'Some assessments could not be read. The file contains their stored raw data without checks and is marked as an emergency export. It is not a complete backup. Delete data only after you have checked its content.',
    emergencyExportAck:
      'I understand that the emergency export may be incomplete and that unreadable assessments cannot be restored after the deletion.',
    deleteRepositoryTraces:
      'References to the name were still found in the local database, for example in older management records. To remove everything, use “Data Inventory & Deletion”.',
    deleteMarkerPending:
      'A technical record without content will be cleaned up automatically at the next start.',
    deleteTraceScanUnavailable:
      'It could not be checked whether traces remain in the local database. If needed, remove everything under “Data Inventory & Deletion”.',
    deleteLocalStorageTraces:
      'References to the name were still found in browser storage, for example from before the storage change. To remove everything, use “Data Inventory & Deletion”.',
    deleteLocalStorageScanUnavailable:
      'It could not be checked whether traces remain in browser storage. If needed, remove everything under “Data Inventory & Deletion”.',
    fileTooLarge:
      'The assessment is too large for this file: the file would exceed {maxMb} MB and could not be read again. Nothing was written.',
    fileTooLargeBackup:
      'Your entries are saved in this browser. Back them up with the full backup.',
    noExportAck:
      'I understand that I have not exported a complete backup in this session and that the deleted data cannot be restored.',
    writerLost:
      'The application is saving in another tab or window. New entries in this tab are not saved. Close the other tabs and reload this page.',
    deletionFullBackup: 'Download a full backup of all assessments before deleting',
    deletionFullBackupDone:
      'Full backup with all {n} assessments provided for download. Check that the file was saved. The AI inventory and portfolio-wide data are not included.',
    deletionFullBackupPartial:
      'The full backup contains all {n} assessments, {r} of them directly restorable. {o} assessments are included only as originals without a restore check or without stored content.',
    deletionFullBackupEmpty:
      'There are no assessments, so no full backup is needed. Only the raw export of data in the active workspace and profile contains the AI inventory and other portfolio-wide data.',
    deletionFullBackupLimit:
      'A full backup of all assessments is not possible for this data set because it exceeds the limits of the backup format. No backup file was saved. Back up your data with “Export local raw data before deleting (JSON)” instead.',
    deletionFullBackupUnavailable:
      'A full backup of all assessments is currently not possible because the local database is unavailable. No backup file was saved. Reload the application or back up your data with “Export local raw data before deleting (JSON)” instead.',
    deletionFullBackupFailed:
      'The full backup could not be created and no file was saved. Please try again. Without a complete backup, deleting requires an explicit confirmation.',
    deletionFullBackupFailedRaw:
      'The full backup could not be created and no file was saved. Try again or use “Export local raw data before deleting (JSON)”.',
    fullBackupOnlyAck:
      'I understand that the full backup contains all assessments but not the AI inventory and other portfolio-wide data, and that this data cannot be restored after the deletion.',
    fullBackupPartialAck:
      'I understand that {o} assessments are included in the full backup only as originals without a restore check or without stored content, that the AI inventory and other portfolio-wide data are missing, and that this data cannot be restored after the deletion.',
    emptyPortfolioAck:
      'I understand that there are no assessments and that the AI inventory and other portfolio-wide data cannot be restored after the deletion.',
    resetMarkerPending:
      'The storage status of this browser could not be updated during the deletion, for example because the browser storage was full. It is reconciled at the next start. The deleted data stays deleted. Until then, the storage status and the local database still hold checksums over the deleted data, no content.',
    resetMarkerDigestRetained:
      'A technical record of the local database could not be completed during the deletion. Until the next start it holds checksums over the deleted data, no content. It is reconciled and removed at the next start.',
    resetMarkerSyncPending:
      'Nothing was deleted. The storage status of this browser could neither be reconciled nor read. Reload the application: the reconciliation is repeated at startup, after which you can delete local data in the active workspace and profile.',
    resetMarkerChanged:
      'Nothing was deleted. The storage status of this browser changed during the deletion, for example through another tab. Close other tabs of the application and try again.',
    resetMarkerChangedLate:
      'The data was deleted. The storage status of this browser changed in the meantime, for example through another tab. It is checked at the next start.',
    backupSourceChanged:
      'The data has changed since the backup, for example through new entries or a new assessment. The backup no longer covers the current state. Create a new backup or confirm the possible loss.',
    backupSourceChangedReload:
      'Nothing was deleted. The data has changed since the backup, for example through new entries or a new assessment. The application is reloading. Then create a new backup before you delete local data in the active workspace and profile.',
    restartLockTitle: 'Restart required',
    restartLockBody:
      'Switching between two assessments failed, and the previous state could not be restored. The open view may therefore contain entries from both assessments.',
    restartLockSaved:
      'So that none of these entries reaches a stored assessment, saving is locked until the application has been restarted. The last saved states of your assessments remain unchanged.',
    restartLockExportHint:
      'If you want to keep the state shown now, export it as a file before the restart. Check the file before an import, because it may contain entries from two assessments.',
    restartLockExport: 'Export current state',
    restartLockExportFile: 'Runtime-State-Before-Restart',
    restartLockExportDone: 'The current state was downloaded as a file.',
    restartLockExportFailed:
      'The current state could not be exported. You can still restart the application. Your last saved assessments remain intact.',
    restartLockRestart: 'Restart application',
    restartLockRestarting: 'The application is restarting.',
    restartLockFileHint:
      'If the application does not restart, reload the local HTML file manually.',
    restartLockCode: 'Error code',
  }),
});

function language(lang) {
  if (lang === 'de' || lang === 'en') return lang;
  try {
    return getCurrentLanguage() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

/** Text of this module with `{param}` placeholders filled. */
export function storagePortfolioText(key, params = {}, lang) {
  const dictionary = STORAGE_PORTFOLIO_COPY[language(lang)];
  const template = Object.hasOwn(dictionary, key) ? dictionary[key] : key;
  return template.replace(/\{(\w+)\}/gu, (match, name) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

/** Why a package or working file was not written, and the way out for an assessment of this browser. */
export function fileTooLargeText(details, lang) {
  return ['fileTooLarge', 'fileTooLargeBackup']
    .map((key) => storagePortfolioText(key, details, lang))
    .join(' ');
}

/**
 * Display name of a project recovered by the storage migration of the portfolio (passed to
 * buildPortfolioMigrationInput).
 */
export function portfolioRecoveredProjectName(kind, id, lang) {
  return storagePortfolioText(
    kind === 'working-copy' ? 'recoveredWorkingCopy' : 'recoveredUnregistered',
    { id },
    lang,
  );
}

/**
 * Name and tag of the regular project that takes over an existing single
 * assessment in the portfolio cutover (upgrade case; same values as the
 * localStorage line, portfolio.untitledLegacy and portfolio.tags.migrated).
 */
export function portfolioUpgradeProjectName(_id, lang) {
  return storagePortfolioText('upgradeProjectName', {}, lang);
}

export function portfolioUpgradeProjectTag(lang) {
  return storagePortfolioText('upgradeProjectTag', {}, lang);
}
