/** Minimal early-start DE/EN dictionary for the localStorage compatibility
 * guard. Included in normal dictionaries for translation parity checks.
 */
export const STORAGE_AUTHORITY_COPY = Object.freeze({
  de: Object.freeze({
    title: 'Speicherstand kann noch nicht sicher geöffnet werden',
    missingTitle: 'Assessment-Speicher nicht mehr vorhanden',
    body: 'Dieses Browserprofil enthält einen Hinweis auf eine andere Speichervariante. Diese localStorage-Version hat den bisherigen Assessment-Stand deshalb nicht geöffnet und keine Wiederherstellung ausgeführt.',
    next: 'Öffnen Sie die zuletzt verwendete passende Anwendungsversion im selben Browserprofil und sichern Sie dort Ihre Daten. Verwenden Sie zum parallelen Testen der localStorage- und IndexedDB-Version getrennte Browserprofile. Ein anderer Dateiordner allein genügt nicht.',
    unavailableBody:
      'Der Zugriff auf den lokalen Browserspeicher ist nicht möglich. Assessmentdaten wurden nicht geladen und keine Wiederherstellung ausgeführt.',
    unavailableNext:
      'Prüfen Sie die Speicherberechtigungen dieses Browserprofils und öffnen Sie die Datei anschließend erneut. Falls der Fehler bleibt, bewahren Sie Browserprofil und Anwendungsdatei unverändert auf und geben Sie nur den Fehlercode an die Stelle weiter, von der Sie die Anwendung erhalten haben.',
    warning:
      'Browserdaten nicht löschen und keine ältere Sicherung über den vorhandenen Stand zurückspielen. Bewahren Sie vorhandene Sicherungsdateien auf. Diese Version verändert weder einen Umstellungsstatus noch Daten der anderen Speichervariante.',
    code: 'Fehlercode',
    retry: 'Erneut prüfen',
    file: 'Laden Sie die lokale HTML-Datei manuell neu, um den Speicherstatus erneut zu prüfen.',
    language: 'Sprache',
  }),
  en: Object.freeze({
    title: 'Stored state cannot yet be opened safely',
    missingTitle: 'Assessment storage no longer exists',
    body: 'This browser profile contains a marker for a different storage variant. This localStorage version did not open the previous assessment data or perform a restore.',
    next: 'Open the matching application version last used in the same browser profile and back up your data there. Use separate browser profiles to test the localStorage and IndexedDB versions in parallel. A different file folder alone is not enough.',
    unavailableBody:
      'Local browser storage cannot be accessed. Assessment data was not loaded and no restore was performed.',
    unavailableNext:
      "Check this browser profile's storage permissions and then reopen the file. If the error persists, keep the browser profile and application file unchanged and provide only the error code to the source you obtained the application from.",
    warning:
      'Do not clear browser data or restore an older backup over the existing state. Keep your existing backup files. This version changes neither a migration marker nor data belonging to the other storage variant.',
    code: 'Error code',
    retry: 'Check again',
    file: 'Reload the local HTML file manually to check storage status again.',
    language: 'Language',
  }),
});

/** Repository rescue section of the same screen. Shipped only in IndexedDB
 * builds (dynamic import behind __RKF_ASSESSMENT_STORAGE__); kept separate so
 * localStorage builds carry none of it. DE/EN parity is checked by
 * scripts/verify-i18n-completeness.mjs.
 */
export const STORAGE_AUTHORITY_RESCUE_COPY = /* @__PURE__ */ Object.freeze({
  de: /* @__PURE__ */ Object.freeze({
    rescueTitle: 'Offline-Daten aus dem neuen Speicher sichern',
    rescueScope:
      'Sichert lesbare Offline-Assessment-Revisionen und vorbereitete Migrationsstände des Arbeitsbereichs dieser Anwendung aus IndexedDB in eine unverschlüsselte Datei. Die Datei enthält die Assessment-Inhalte mit ihren Metadaten so, wie sie gespeichert sind, dazu Format- und Migrationsangaben. Anwendungsdateien ohne eigenen Arbeitsbereich teilen sich im selben Browserprofil diesen Speicher; ihre Assessments sind daher ebenfalls enthalten. Andere Arbeitsbereiche, Schreibsperren, Dateiverknüpfungen und die bisherige Browserkopie sind nicht enthalten. Der Speicher wird weder geändert noch entsperrt. Schließen Sie vorher andere bearbeitende Tabs.',
    backup: '1. Offline-Speicher sichern',
    verify: '2. Sicherungsdatei zur Kontrolle auswählen',
    noFile: 'Noch keine Sicherungsdatei zur Kontrolle ausgewählt',
    fileLabel: 'Notfallsicherung',
    preparing: 'Offline-Speicher wird gelesen, ohne ihn zu verändern …',
    downloadStarted:
      'Download gestartet, noch nicht als Datei bestätigt. Wählen Sie die heruntergeladene Datei zur Kontrolle aus. Bewahren Sie die vertrauliche Datei sicher auf.',
    downloadStartedPartial:
      'Download gestartet, noch nicht als Datei bestätigt. Die Sicherung ist unvollständig: {count} Einträge waren beschädigt oder passten nicht mehr in die Datei und fehlen. Aktuelle Stände wurden zuerst gesichert. Wählen Sie die heruntergeladene Datei zur Kontrolle aus und bewahren Sie Browserprofil und Datei unverändert auf.',
    verified:
      'Die Datei stimmt mit dem gelesenen Offline-Speicher überein. Öffnen Sie diese Anwendung in einem separaten Browserprofil und wählen Sie unter „Sichern & Wiederherstellen“ diese Datei. Prüfen Sie die angebotenen Assessment-Stände einzeln. Ältere Revisionen und vorbereitete Migrationen sind gesondert gekennzeichnet; beschädigte Originale bleiben im Archiv. Das ursprüngliche Browserprofil nicht löschen.',
    verifiedPartial:
      'Die Datei stimmt mit der gerade erstellten, unvollständigen Sicherung überein. {count} Einträge fehlen darin, weil sie beschädigt waren oder nicht mehr in die Datei passten; sie liegen nur noch im ursprünglichen Browserprofil. Öffnen Sie diese Anwendung in einem separaten Browserprofil und wählen Sie unter „Sichern & Wiederherstellen“ diese Datei. Prüfen Sie die angebotenen Assessment-Stände einzeln. Das ursprüngliche Browserprofil nicht löschen und seine Browserdaten nicht zurücksetzen.',
    mismatch:
      'Die ausgewählte Datei stimmt nicht mit der gerade erstellten Sicherung überein oder ist nicht lesbar. Wählen Sie die richtige Download-Datei. Es wurden keine Daten geändert.',
    backupFailed:
      'Der Offline-Speicher konnte nicht vollständig gesichert werden. Bei einem neueren Speicherformat verwenden Sie die zuletzt genutzte Anwendungsversion. Bewahren Sie Browserprofil und Anwendungsdatei unverändert auf und geben Sie bei erneutem Fehler nur den Fehlercode an die Stelle weiter, von der Sie die Anwendung erhalten haben.',
    rescueUnavailable:
      'Die Sicherung des Offline-Speichers ist in dieser Ansicht nicht verfügbar. Bewahren Sie Browserprofil und Anwendungsdatei unverändert auf und geben Sie bei erneutem Fehler nur den Fehlercode an die Stelle weiter, von der Sie die Anwendung erhalten haben.',
  }),
  en: /* @__PURE__ */ Object.freeze({
    rescueTitle: 'Back up Offline data from the new storage',
    rescueScope:
      "Saves readable Offline assessment revisions and staged migration data of this application's workspace from IndexedDB to an unencrypted file. The file contains the assessment content with its metadata exactly as stored, plus format and migration records. Application files without their own workspace share this storage in the same browser profile, so their assessments are included as well. Other workspaces, write locks, file links and the previous browser copy are excluded. Storage is neither changed nor unlocked. Close other editing tabs first.",
    backup: '1. Back up Offline storage',
    verify: '2. Select backup file for verification',
    noFile: 'No backup file selected for verification yet',
    fileLabel: 'Emergency-Backup',
    preparing: 'Reading Offline storage without changing it …',
    downloadStarted:
      'Download started, but file storage is not yet confirmed. Select the downloaded file for verification. Keep this confidential file safe.',
    downloadStartedPartial:
      'Download started, but file storage is not yet confirmed. The backup is incomplete: {count} records were damaged or no longer fit into the file and are missing. Current records were saved first. Select the downloaded file for verification and keep the browser profile and the file unchanged.',
    verified:
      'The file matches the captured Offline storage. Open this application in a separate browser profile and select this file under “Back up & restore”. Review the available assessment records individually. Older revisions and staged migrations are marked separately; damaged originals remain in the archive. Do not delete the original browser profile.',
    verifiedPartial:
      'The file matches the incomplete backup just created. {count} records are missing from it because they were damaged or no longer fit into the file; they exist only in the original browser profile. Open this application in a separate browser profile and select this file under “Back up & restore”. Review the available assessment records individually. Do not delete the original browser profile or reset its browser data.',
    mismatch:
      'The selected file does not match the backup just created or cannot be read. Choose the correct downloaded file. No data was changed.',
    backupFailed:
      'Offline storage could not be backed up completely. For a newer storage format, use the application version last used. Keep the browser profile and application file unchanged; if the error persists, provide only the error code to the source you obtained the application from.',
    rescueUnavailable:
      'Backing up Offline storage is not available in this view. Keep the browser profile and application file unchanged; if the error persists, provide only the error code to the source you obtained the application from.',
  }),
});

export const STORAGE_AUTHORITY_MESSAGES = Object.freeze(
  Object.fromEntries(
    Object.entries(STORAGE_AUTHORITY_COPY).map(([language, copy]) => [
      language,
      Object.freeze(
        Object.fromEntries(
          Object.entries(copy).map(([key, text]) => [`storageAuthority.${key}`, text]),
        ),
      ),
    ]),
  ),
);

/** Lifecycle of the IndexedDB working store: waiting for
 * the writer lease, lock-screen reasons of the IndexedDB boot, persistence
 * error classes, the loss report and refusals. Shipped only in IndexedDB
 * builds (imported by modules behind __RKF_ASSESSMENT_STORAGE__); DE/EN parity
 * is checked by scripts/verify-i18n-completeness.mjs.
 */
export const STORAGE_LIFECYCLE_COPY = /* @__PURE__ */ Object.freeze({
  de: /* @__PURE__ */ Object.freeze({
    writerWaitTitle: 'Speicher wird noch von einem anderen Fenster gehalten',
    writerWaitBody:
      'Ein anderes Fenster oder der vorherige Seitenstand gibt den Assessment-Speicher frei. Die Anwendung startet danach automatisch, spätestens in etwa {seconds} Sekunden. Bitte dieses Fenster geöffnet lassen.',
    screenWriterConflictBody:
      'Ein anderes Fenster bearbeitet den Assessment-Speicher dieses Browserprofils und hat ihn nicht freigegeben. Diese Anwendung hat nichts geladen und nichts verändert.',
    screenWriterConflictNext:
      'Schließen Sie das andere Fenster mit dieser Anwendung und prüfen Sie den Speicher anschließend erneut.',
    screenDocumentCorruptBody:
      'Der gespeicherte Assessment-Stand ist nicht lesbar. Er wurde weder als leeres Assessment geöffnet noch überschrieben und bleibt unverändert im Browserspeicher erhalten.',
    screenDocumentCorruptNext:
      'Sichern Sie den Offline-Speicher mit der Rettung unten in eine Datei und bewahren Sie Browserprofil und Datei unverändert auf. Die Rettungsdatei nennt beschädigte Einträge einzeln.',
    screenFormatNewerBody:
      'Der Assessment-Speicher wurde von einer neueren Anwendungsversion angelegt. Diese Version liest und schreibt ihn nicht, damit keine Daten verloren gehen.',
    screenFormatNewerNext: 'Öffnen Sie die zuletzt verwendete, neuere Anwendungsversion.',
    screenQuarantineFailedBody:
      'Ein nicht lesbarer gespeicherter Stand konnte nicht gesichert werden. Die Anwendung startet nicht, damit das automatische Speichern ihn nicht überschreibt.',
    screenQuarantineFailedNext:
      'Sichern Sie den Offline-Speicher mit der Rettung unten und prüfen Sie den freien Speicherplatz.',
    screenRepositoryMissingBody:
      'Der Assessment-Speicher dieses Browserprofils ist nicht mehr vorhanden. Der Browser hat ihn entfernt, etwa weil Website-Daten gelöscht oder Speicher bereinigt wurden. Assessments, die nur in diesem Browser gespeichert waren, lassen sich hier nicht wiederherstellen.',
    screenRepositoryMissingNext:
      'Bestätigen Sie unten, dass Sie mit einem leeren Speicher neu beginnen. Danach lesen Sie Ihre letzte Sicherungs- oder Projektdatei wieder ein. Enthält dieser Browser noch einen älteren Stand aus der Zeit vor der Speicherumstellung, wird er Ihnen beim Neustart zur Übernahme angeboten.',
    resetTitle: 'Neu beginnen',
    resetConfirm:
      'Ich habe verstanden, dass die bisherigen Daten in diesem Browserprofil nicht wiederhergestellt werden können.',
    resetAction: 'Mit leerem Speicher neu starten',
    resetRunning: 'Der Speicher wird geprüft.',
    resetDone: 'Die Anwendung startet neu.',
    resetFailed:
      'Neustart nicht möglich: Der Speicher konnte nicht sicher geprüft werden. Es wurde nichts verändert. Schließen Sie andere Fenster dieser Anwendung und versuchen Sie es erneut.',
    supportCode: 'Fehlercode: {code}',
    screenRepositoryGenericBody:
      'Der Assessment-Speicher dieses Browserprofils kann noch nicht sicher geöffnet werden. Die Anwendung hat keine Daten geladen, nichts wiederhergestellt und nichts verändert.',
    screenRepositoryGenericNext:
      'Schließen Sie andere Fenster dieser Anwendung und prüfen Sie den Speicher anschließend erneut. Bleibt der Hinweis, sichern Sie den Offline-Speicher mit der Rettung unten und geben Sie nur den Fehlercode an die Stelle weiter, von der Sie die Anwendung erhalten haben.',
    errorQuotaTitle: 'Speicher voll: Änderungen werden nicht gespeichert',
    errorQuotaBody:
      'Der Browserspeicher hat keinen Platz mehr. Ihre letzten Eingaben sind nur in diesem Fenster vorhanden und gehen beim Schließen verloren. Exportieren Sie den aktuellen Stand und schaffen Sie Platz.',
    errorOtherTabTitle: 'Ein anderes Fenster hat den Speicher übernommen',
    errorOtherTabBody:
      'Dieses Fenster darf den Assessment-Speicher derzeit nicht beschreiben. Ihre letzten Eingaben sind nicht gespeichert. Exportieren Sie den aktuellen Stand oder laden Sie den gespeicherten Stand neu.',
    errorOutcomeUnknownTitle: 'Speichervorgang mit unklarem Ausgang',
    errorOutcomeUnknownBody:
      'Ob Ihre letzte Änderung gespeichert wurde, ist nicht feststellbar. Das automatische Speichern ist angehalten, bis der gespeicherte Stand neu geladen wurde. Ihre aktuellen Eingaben werden dabei als ungesicherte Änderungen aufbewahrt.',
    errorNewerBuildTitle: 'Speicher gehört zu einer neueren Version',
    errorNewerBuildBody:
      'Eine neuere Anwendungsversion hat den Speicher geändert. Diese Version schreibt nicht mehr hinein. Ihre letzten Eingaben sind nicht gespeichert; exportieren Sie den aktuellen Stand.',
    errorTooLargeTitle: 'Assessment zu groß zum Speichern',
    errorTooLargeBody:
      'Das Assessment überschreitet die Speichergrenze von etwa {limit} MiB. Ihre letzte Änderung ist nicht gespeichert. Exportieren Sie den aktuellen Stand und verkleinern Sie umfangreiche Anlagen oder Texte.',
    errorUnavailableTitle: 'Speicher nicht verfügbar',
    errorUnavailableBody:
      'Der Browserspeicher ist derzeit nicht erreichbar. Ihre letzten Eingaben sind nicht gespeichert. Exportieren Sie den aktuellen Stand.',
    errorProtectedTitle: 'Gespeicherter Stand wird zuerst gesichert',
    errorProtectedBody:
      'Ein nicht lesbarer gespeicherter Stand wird vor jeder Ersetzung unverändert gesichert. Bis diese Kopie bestätigt ist, wird nichts überschrieben und Ihre letzten Eingaben sind nicht gespeichert. Exportieren Sie den aktuellen Stand.',
    errorRetryTitle: 'Änderungen konnten nicht gespeichert werden',
    errorRetryBody:
      'Das Speichern ist fehlgeschlagen und wird automatisch wiederholt. Bis dahin sind Ihre letzten Eingaben nur in diesem Fenster vorhanden.',
    errorEditLost:
      'Ein anderes Fenster hat den Stand nach Ihrer Änderung überschrieben. Ihre Änderung ist dort nicht enthalten.',
    reloadStoredAction: 'Gespeicherten Stand laden',
    commitRefused: 'Änderung nicht gespeichert. {reason}',
    lossTitle: 'Hinweis zu ungesicherten Änderungen',
    lossJournalReplayed:
      'Ungesicherte Änderungen aus der letzten Sitzung wurden aus der Notsicherung übernommen und gespeichert.',
    lossJournalReplayFailed:
      'Ungesicherte Änderungen aus der letzten Sitzung konnten nicht übernommen werden. Sie sind nicht gespeichert und stehen zum Herunterladen bereit.',
    lossJournalBuildChanged:
      'Ungesicherte Änderungen einer anderen Anwendungsversion wurden nicht übernommen. Sie stehen zum Herunterladen bereit.',
    lossJournalWriterChanged:
      'Ungesicherte Änderungen wurden nicht übernommen, weil seitdem ein anderes Fenster gespeichert hat. Sie stehen zum Herunterladen bereit.',
    lossJournalBaseChanged:
      'Ungesicherte Änderungen wurden nicht übernommen, weil sich der gespeicherte Stand seitdem geändert hat. Sie stehen zum Herunterladen bereit.',
    lossJournalUnreadable:
      'Eine Notsicherung ungesicherter Änderungen ist nicht lesbar. Sie wurde nicht übernommen und steht unverändert zum Herunterladen bereit.',
    lossRehydrated:
      'Vor dem erneuten Laden der Seite wurden Ihre ungesicherten Eingaben aufbewahrt. Sie stehen zum Herunterladen bereit.',
    lossAutosaveQuarantined:
      'Der gespeicherte Assessment-Stand war nicht lesbar. Eine unveränderte Kopie wurde gesichert, bevor weitergearbeitet werden kann. Sie steht zum Herunterladen bereit.',
    lossUnsavedLost:
      'Die letzte Sitzung endete mit ungesicherten Änderungen, die beim Schließen nicht mehr gesichert werden konnten. Bitte prüfen Sie den zuletzt gespeicherten Stand.',
    lossMemoryOnly:
      'Für diese Kopie war im Browserspeicher kein Platz. Sie ist nur bis zum Schließen dieses Fensters verfügbar; laden Sie sie jetzt herunter.',
    lossRehydratePending:
      'Ihre ungesicherten Eingaben konnten vor dem Laden des gespeicherten Stands nicht im Browserspeicher aufbewahrt werden. Laden Sie sie jetzt herunter und laden Sie danach den gespeicherten Stand.',
    lossDownloadHint:
      'Die heruntergeladene Datei ist unverschlüsselt und enthält Assessment-Inhalte. Bewahren Sie sie vertraulich auf.',
    lossJournalSchemaNewer:
      'Eine Notsicherung einer neueren Anwendungsversion wurde nicht übernommen und bleibt für diese Version unverändert erhalten. Solange sie besteht, legt diese Version keine eigene Notsicherung an. Warten Sie vor dem Schließen, bis Ihre Änderungen gespeichert sind.',
    lossAutosaveQuarantineMemory:
      'Der gespeicherte Assessment-Stand ist nicht lesbar, und für eine Kopie im Assessment-Speicher ist kein Platz. Der Stand bleibt unverändert gespeichert und wird nicht überschrieben, bis Sie das Ersetzen freigeben. Laden Sie die Kopie vorher herunter; bis zur Freigabe werden Änderungen nicht gespeichert.',
    lossJournalHeld:
      'Für diese Kopie war in der Aufbewahrung des Browserspeichers kein Platz. Sie bleibt in der Notsicherung dieses Browsers, bis Sie sie herunterladen oder verwerfen. Bis dahin legt diese Sitzung keine eigene Notsicherung an; warten Sie vor dem Schließen, bis Ihre Änderungen gespeichert sind.',
    lossJournalAutosaveProtected:
      'Eine Notsicherung enthält Änderungen am nicht lesbaren gespeicherten Stand. Dieser Stand wird nicht überschrieben, bis Sie das Ersetzen freigeben; diese Änderungen wurden daher nicht übernommen. Sie stehen zum Herunterladen bereit.',
    lossUnsavedNotWriter:
      'Ein Fenster wurde mit ungesicherten Änderungen verlassen, nachdem ein anderes Fenster das Speichern übernommen hatte. Die Änderungen wurden nicht übernommen und stehen zum Herunterladen bereit.',
    lossCloseMemoryConfirmTitle: 'Hinweis ohne Herunterladen schließen?',
    lossCloseMemoryConfirmBody:
      'Mindestens eine Kopie ist nur in diesem Fenster vorhanden und wurde nicht heruntergeladen. Nach dem Schließen des Hinweises ist sie nicht mehr verfügbar.',
    lossCloseMemoryConfirm: 'Ohne Herunterladen schließen',
    lossDiscardHint:
      'Die oben angebotenen Kopien bleiben im Browserspeicher, bis Sie „Kopien verwerfen“ wählen. „Später erinnern“ zeigt diesen Hinweis beim nächsten Start erneut.',
    lossDownload: 'Herunterladen',
    lossDownloadConfirmTitle: 'Ist die Datei gespeichert?',
    lossDownloadConfirmBody:
      'Prüfen Sie, ob die heruntergeladene Datei vollständig gespeichert ist. Ein gestarteter Download ist dafür kein Nachweis. Erst nach Ihrer Bestätigung gibt der Browser diese Kopie frei; bis dahin bleibt sie erhalten und der Hinweis fragt vor dem Schließen nach.',
    lossDownloadConfirm: 'Datei ist gespeichert',
    lossDownloadNotYet: 'Noch nicht',
    lossClose: 'Hinweis schließen',
    lossLater: 'Später erinnern',
    lossDiscard: 'Kopien verwerfen',
    lossDiscardConfirmTitle: 'Kopien endgültig verwerfen?',
    lossDiscardConfirmBody:
      'Die Kopien ungesicherter Änderungen werden aus dem Browserspeicher entfernt und lassen sich danach nicht wiederherstellen. Laden Sie sie vorher herunter, wenn Sie sie noch benötigen.',
    lossDiscardConfirm: 'Endgültig verwerfen',
    lossDiscardCancel: 'Abbrechen',
    autosaveReleaseAction: 'Ersetzen freigeben',
    autosaveReleaseConfirmTitle: 'Nicht lesbaren Stand ersetzen?',
    autosaveReleaseConfirmBody:
      'Der nicht lesbare gespeicherte Stand wird beim nächsten Speichern ersetzt und ist danach nur noch in der heruntergeladenen Datei vorhanden. Fahren Sie nur fort, wenn Sie die Kopie heruntergeladen haben.',
    autosaveReleaseConfirm: 'Ersetzen freigeben',
    lossJournalCellRefused:
      'Eine Notsicherung enthält Einträge, die nur die Anwendung selbst schreibt. Sie wurde nicht übernommen und steht unverändert zum Herunterladen bereit.',
    lossMappingQuarantineMemory:
      'Die gespeicherten Mapping-Profile sind ganz oder teilweise nicht lesbar, und für eine Kopie im Assessment-Speicher ist kein Platz. Sie bleiben unverändert gespeichert, bis Sie beim Speichern eines Profils das Ersetzen freigeben. Laden Sie die Kopie vorher herunter.',
    lossMappingQuarantined:
      'Die gespeicherten Mapping-Profile waren ganz oder teilweise nicht lesbar. Vor dem Speichern wurde eine unveränderte Kopie im Assessment-Speicher gesichert. Sie steht zum Herunterladen bereit.',
    lossJournalQuarantineUnreadable:
      'Die Aufbewahrung ungesicherter Änderungen in diesem Browser ist nicht lesbar. Ihr Inhalt bleibt unverändert erhalten und steht zum Herunterladen bereit. Bis Sie die heruntergeladene Datei als gespeichert bestätigen oder die Kopien verwerfen, wird dort keine weitere Kopie abgelegt.',
    mappingReleaseConfirmTitle: 'Nicht lesbare Mapping-Profile ersetzen?',
    mappingReleaseConfirmBody:
      'Die gespeicherten Mapping-Profile sind ganz oder teilweise nicht lesbar und konnten nicht im Assessment-Speicher gesichert werden. Beim Speichern werden sie ersetzt und sind danach nur noch in der heruntergeladenen Datei vorhanden. Fahren Sie nur fort, wenn Sie die Kopie im Hinweis zu ungesicherten Änderungen heruntergeladen haben.',
    releaseWithoutCopyTitle: 'Ersetzen ohne gesicherte Kopie?',
    releaseWithoutCopyBody:
      'Für diese Kopie ist keine heruntergeladene Datei als gespeichert bestätigt. Laden Sie die Kopie im Hinweis zu ungesicherten Änderungen herunter und bestätigen Sie die gespeicherte Datei; ersetzen Sie ohne gesicherte Kopie, ist der bisherige Stand danach nicht mehr verfügbar.',
    releaseWithoutCopyConfirm: 'Ersetzen ohne gesicherte Kopie',
    checkpointFailedTitle: 'Sicherungspunkt konnte nicht gesetzt werden',
    checkpointFailedBody:
      'Vor dem Ersetzen des Assessments wird der gespeicherte Stand als Sicherungspunkt festgehalten. Das ist fehlgeschlagen ({reason}). Ohne Sicherungspunkt bleibt der bisherige Stand nur unter den letzten automatischen Speicherständen erhalten und wird durch weitere Speichervorgänge ersetzt. Exportieren Sie ihn vorher als Projektdatei, wenn Sie ihn behalten möchten.',
    checkpointFailedContinue: 'Trotzdem fortfahren',
    checkpointFailedCancel: 'Abbrechen',
  }),
  en: /* @__PURE__ */ Object.freeze({
    writerWaitTitle: 'Storage is still held by another window',
    writerWaitBody:
      'Another window or the previous page state is releasing the assessment storage. The application starts automatically afterwards, at the latest in about {seconds} seconds. Please keep this window open.',
    screenWriterConflictBody:
      'Another window is editing the assessment storage of this browser profile and has not released it. This application loaded nothing and changed nothing.',
    screenWriterConflictNext:
      'Close the other window running this application and then check the storage again.',
    screenDocumentCorruptBody:
      'The stored assessment state cannot be read. It was neither opened as an empty assessment nor overwritten and remains unchanged in browser storage.',
    screenDocumentCorruptNext:
      'Back up the Offline storage to a file with the rescue below and keep the browser profile and the file unchanged. The rescue file lists damaged records individually.',
    screenFormatNewerBody:
      'The assessment storage was created by a newer application version. This version neither reads nor writes it, so no data is lost.',
    screenFormatNewerNext: 'Open the newer application version you used last.',
    screenQuarantineFailedBody:
      'An unreadable stored state could not be secured. The application does not start, so automatic saving cannot overwrite it.',
    screenQuarantineFailedNext:
      'Back up the Offline storage with the rescue below and check the free storage space.',
    screenRepositoryMissingBody:
      'The assessment storage of this browser profile no longer exists. The browser removed it, for example because site data was cleared or storage was cleaned up. Assessments that were stored only in this browser cannot be restored here.',
    screenRepositoryMissingNext:
      'Confirm below that you start over with an empty storage. Then import your latest backup or project file again. If this browser still holds an older state from before the storage switch, it is offered for takeover when the application restarts.',
    resetTitle: 'Start over',
    resetConfirm: 'I understand that the previous data in this browser profile cannot be restored.',
    resetAction: 'Restart with an empty storage',
    resetRunning: 'Checking the storage.',
    resetDone: 'The application is restarting.',
    resetFailed:
      'Restart not possible: the storage could not be checked safely. Nothing was changed. Close other windows of this application and try again.',
    supportCode: 'Error code: {code}',
    screenRepositoryGenericBody:
      'The assessment storage of this browser profile cannot yet be opened safely. The application loaded no data, restored nothing and changed nothing.',
    screenRepositoryGenericNext:
      'Close other windows of this application and then check the storage again. If the notice remains, back up the Offline storage with the rescue below and provide only the error code to the source you obtained the application from.',
    errorQuotaTitle: 'Storage full: changes are not saved',
    errorQuotaBody:
      'Browser storage has no space left. Your latest input exists only in this window and is lost when it is closed. Export the current state and free up space.',
    errorOtherTabTitle: 'Another window has taken over the storage',
    errorOtherTabBody:
      'This window may not write to the assessment storage at the moment. Your latest input is not saved. Export the current state or reload the stored state.',
    errorOutcomeUnknownTitle: 'Save with unknown outcome',
    errorOutcomeUnknownBody:
      'It cannot be determined whether your last change was saved. Automatic saving is paused until the stored state has been reloaded. Your current input is kept as unsaved changes when you do so.',
    errorNewerBuildTitle: 'Storage belongs to a newer version',
    errorNewerBuildBody:
      'A newer application version changed the storage. This version no longer writes to it. Your latest input is not saved; export the current state.',
    errorTooLargeTitle: 'Assessment too large to save',
    errorTooLargeBody:
      'The assessment exceeds the storage limit of about {limit} MiB. Your last change is not saved. Export the current state and reduce large attachments or texts.',
    errorUnavailableTitle: 'Storage unavailable',
    errorUnavailableBody:
      'Browser storage cannot be reached at the moment. Your latest input is not saved. Export the current state.',
    errorProtectedTitle: 'Stored state is secured first',
    errorProtectedBody:
      'An unreadable stored state is copied unchanged before anything replaces it. Until this copy is confirmed nothing is overwritten and your latest input is not saved. Export the current state.',
    errorRetryTitle: 'Changes could not be saved',
    errorRetryBody:
      'Saving failed and is retried automatically. Until then your latest input exists only in this window.',
    errorEditLost:
      'Another window overwrote the state after your change. Your change is not included there.',
    reloadStoredAction: 'Load stored state',
    commitRefused: 'Change not saved. {reason}',
    lossTitle: 'Notice about unsaved changes',
    lossJournalReplayed:
      'Unsaved changes from the last session were taken over from the emergency copy and saved.',
    lossJournalReplayFailed:
      'Unsaved changes from the last session could not be taken over. They are not saved and are available for download.',
    lossJournalBuildChanged:
      'Unsaved changes of a different application version were not taken over. They are available for download.',
    lossJournalWriterChanged:
      'Unsaved changes were not taken over because another window has saved since. They are available for download.',
    lossJournalBaseChanged:
      'Unsaved changes were not taken over because the stored state has changed since. They are available for download.',
    lossJournalUnreadable:
      'An emergency copy of unsaved changes cannot be read. It was not taken over and is available unchanged for download.',
    lossRehydrated: 'Your unsaved input was kept before reloading. It is available for download.',
    lossAutosaveQuarantined:
      'The stored assessment state could not be read. An unchanged copy was secured before work can continue. It is available for download.',
    lossUnsavedLost:
      'The last session ended with unsaved changes that could no longer be saved when it was closed. Please check the last saved state.',
    lossMemoryOnly:
      'Browser storage had no room for this copy. It is only available until this window is closed; download it now.',
    lossRehydratePending:
      'Your unsaved input could not be kept in browser storage before loading the stored state. Download it now and load the stored state afterwards.',
    lossDownloadHint:
      'The downloaded file is unencrypted and contains assessment content. Keep it confidential.',
    lossJournalSchemaNewer:
      'An emergency copy of a newer application version was not taken over and is kept unchanged for that version. While it exists, this version creates no emergency copy of its own. Wait until your changes are saved before closing.',
    lossAutosaveQuarantineMemory:
      'The stored assessment state cannot be read, and the assessment storage has no room for a copy. The state stays stored unchanged and is not overwritten until you allow the replacement. Download the copy first; until you allow it, changes are not saved.',
    lossJournalHeld:
      'The storage for kept copies in this browser had no room for this copy. It stays in the emergency copy of this browser until you download or discard it. Until then this session creates no emergency copy of its own; wait until your changes are saved before closing.',
    lossJournalAutosaveProtected:
      'An emergency copy holds changes to the unreadable stored state. That state is kept from being overwritten until you allow its replacement, so these changes were not taken over. They are available for download.',
    lossUnsavedNotWriter:
      'A window was left with unsaved changes after another window had taken over saving. The changes were not taken over and are available for download.',
    lossCloseMemoryConfirmTitle: 'Close the notice without downloading?',
    lossCloseMemoryConfirmBody:
      'At least one copy exists only in this window and was not downloaded. Once the notice is closed it is no longer available.',
    lossCloseMemoryConfirm: 'Close without downloading',
    lossDiscardHint:
      'The copies offered above stay in browser storage until you choose "Discard copies". "Remind me later" shows this notice again at the next start.',
    lossDownload: 'Download',
    lossDownloadConfirmTitle: 'Is the file saved?',
    lossDownloadConfirmBody:
      'Check that the downloaded file was saved completely. A started download is no proof of that. Only after your confirmation does the browser give up this copy; until then it is kept and the notice asks before it is closed.',
    lossDownloadConfirm: 'The file is saved',
    lossDownloadNotYet: 'Not yet',
    lossClose: 'Close notice',
    lossLater: 'Remind me later',
    lossDiscard: 'Discard copies',
    lossDiscardConfirmTitle: 'Discard the copies for good?',
    lossDiscardConfirmBody:
      'The copies of unsaved changes are removed from browser storage and cannot be restored afterwards. Download them first if you still need them.',
    lossDiscardConfirm: 'Discard for good',
    lossDiscardCancel: 'Cancel',
    autosaveReleaseAction: 'Allow replacement',
    autosaveReleaseConfirmTitle: 'Replace the unreadable state?',
    autosaveReleaseConfirmBody:
      'The unreadable stored state is replaced at the next save and then exists only in the downloaded file. Continue only if you have downloaded the copy.',
    autosaveReleaseConfirm: 'Allow replacement',
    lossJournalCellRefused:
      'An emergency copy holds entries that only the application itself writes. It was not taken over and is available unchanged for download.',
    lossMappingQuarantineMemory:
      'The stored mapping profiles cannot be read in full or in part, and the assessment storage has no room for a copy. They stay stored unchanged until you allow their replacement when saving a profile. Download the copy first.',
    lossMappingQuarantined:
      'The stored mapping profiles could not be read in full or in part. An unchanged copy was secured in the assessment storage before saving. It is available for download.',
    lossJournalQuarantineUnreadable:
      'The storage for kept copies of unsaved changes in this browser cannot be read. Its content stays unchanged and is available for download. Until you confirm the downloaded file as saved or discard the copies, no further copy is kept there.',
    mappingReleaseConfirmTitle: 'Replace the unreadable mapping profiles?',
    mappingReleaseConfirmBody:
      'The stored mapping profiles cannot be read in full or in part and could not be secured in the assessment storage. Saving replaces them; afterwards they exist only in the downloaded file. Continue only if you have downloaded the copy from the notice about unsaved changes.',
    releaseWithoutCopyTitle: 'Replace without a saved copy?',
    releaseWithoutCopyBody:
      'No downloaded file of this copy is confirmed as saved. Download the copy from the notice about unsaved changes and confirm the saved file; if you replace without a saved copy, the previous state is no longer available afterwards.',
    releaseWithoutCopyConfirm: 'Replace without a saved copy',
    checkpointFailedTitle: 'Restore point could not be set',
    checkpointFailedBody:
      'Before the assessment is replaced, the stored state is kept as a restore point. This failed ({reason}). Without a restore point the previous state remains only among the latest automatic saves and is replaced by further saves. Export it as a project file first if you want to keep it.',
    checkpointFailedContinue: 'Continue anyway',
    checkpointFailedCancel: 'Cancel',
  }),
});
