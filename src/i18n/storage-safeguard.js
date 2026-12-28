/** Storage status and backup copy of IndexedDB builds. Every importer is reached through a
 * dynamic import behind __RKF_ASSESSMENT_STORAGE__, so localStorage builds carry none of these
 * strings; scripts/assessment-storage-markers.mjs checks this on built artifacts (markers
 * safeguard-copy, safeguard-entry, safeguard-reminder).
 *
 * The runtime registers the prefixed map with core/i18n (registerTranslations);
 * the early "browser not supported" screen renders before that runtime and
 * reads STORAGE_SAFEGUARD_COPY directly. DE/EN parity and runtime-key usage are
 * checked by scripts/verify-i18n-completeness.mjs.
 *
 * Wording rules: IndexedDB is browser-profile storage, not a confidentiality
 * protection. Backup files are unencrypted. Officially supported are Chrome and
 * Edge (Chromium family); Firefox and Safari run best effort.
 */

export const STORAGE_SAFEGUARD_PREFIX = 'storageSafeguard.';

export const STORAGE_SAFEGUARD_COPY = /* @__PURE__ */ Object.freeze({
  de: /* @__PURE__ */ Object.freeze({
    entryAction: 'Speicherstatus',
    entryActionTitle: 'Speicherstatus und Vollsicherung öffnen',
    sectionTitle: 'Speicherstatus',
    levelGreen: 'Ausreichend Platz',
    levelAmber: 'Wenig Platz: größere Änderungen können scheitern',
    levelRed: 'Speicher voll: Änderungen können nicht gesichert werden',
    levelUnknown:
      'Speicherstand unbekannt: Der Browser liefert keine verlässliche Angabe. Erstellen Sie eine Sicherungsdatei.',
    levelPending: 'Speicherstand wird ermittelt …',
    levelDataMissing: 'Assessments nicht gefunden: Wiederherstellung aus der Sicherungsdatei nötig',
    originUsage: 'Browserspeicher für lokal geöffnete Dateien: {used} von {quota} belegt',
    originUsageSite: 'Browserspeicher dieser Website: {used} von {quota} belegt',
    originUnknown: 'Browserspeicher dieser Herkunft: keine verlässliche Angabe verfügbar',
    originScope:
      'Die Angabe gilt für die gesamte Herkunft, bei lokal geöffneten Dateien also für alle lokalen HTML-Dateien in diesem Browserprofil, nicht nur für diese Anwendung.',
    repositoryUsage:
      'Assessments dieses Arbeitsbereichs (Datenumfang, nicht belegter Speicherplatz): {current} aktueller Stand, {total} einschließlich älterer Revisionen',
    repositoryMissing:
      'Die Assessments liegen noch im bisherigen Browserspeicher; die Umstellung ist noch nicht erfolgt.',
    repositoryMissingAfterCutover:
      'Die Assessment-Datenbank dieses Arbeitsbereichs fehlt, obwohl die Umstellung auf die Browser-Datenbank erfolgt ist. Der Browser hat die Daten möglicherweise entfernt. Stellen Sie die Assessments aus Ihrer letzten Sicherungsdatei wieder her.',
    repositoryMissingUnclear:
      'Die Assessment-Datenbank wurde nicht gefunden, und der Stand der Umstellung ist nicht eindeutig lesbar. Prüfen Sie, ob eine aktuelle Sicherungsdatei vorliegt.',
    repositoryUnknown: 'Belegung der Assessments: nicht lesbar',
    repositoryPresent:
      'Assessments dieses Arbeitsbereichs sind in der Browser-Datenbank vorhanden. Der Datenumfang wird während eines Speicherfehlers nur auf Anforderung ermittelt.',
    measureAction: 'Datenumfang ermitteln',
    measurePending: 'Datenumfang wird ermittelt …',
    localUsage: 'Lokaler Speicher (localStorage): {size} belegt',
    localRetainedUsage:
      'Einstellungen und alte Browserdaten (localStorage): {size} belegt; getrennt von den aktuellen Assessments.',
    localRetainedUnknown:
      'Einstellungen und alte Browserdaten (localStorage): Belegung nicht lesbar; getrennt von den aktuellen Assessments.',
    localUnknown: 'Lokaler Speicher (localStorage): Prüfung nicht möglich',
    persistedTrue:
      'Dauerhafter Speicher: vom Browser zugesagt. Eine Sicherungsdatei bleibt trotzdem nötig, weil sie die einzige Kopie außerhalb des Browsers ist.',
    persistedFalse:
      'Dauerhafter Speicher: vom Browser nicht zugesagt. Der Browser kann gespeicherte Assessments bei Speicherknappheit oder durch Bereinigungsregeln entfernen. Erstellen Sie regelmäßig eine Sicherungsdatei.',
    persistedUnknown:
      'Dauerhafter Speicher: keine Angabe des Browsers. Erstellen Sie regelmäßig eine Sicherungsdatei.',
    persistedInsecure:
      'Dauerhafter Speicher: nicht möglich. Die Anwendung läuft ohne sicheren Kontext (http), deshalb kann der Browser keinen dauerhaften Speicher zusagen und darf die Assessments bei Speicherknappheit entfernen. Dauerhaft gesichert werden kann der Speicher nur in einem sicheren Kontext, etwa über https oder localhost. Erstellen Sie häufig eine Sicherungsdatei.',
    connectionInsecure:
      'Verbindung ohne Transportschutz (http): Wer das Netz zwischen Server und Browser kontrolliert, kann die Anwendung verändern und Assessments mitlesen. Nutzen Sie diesen Betrieb nur in vertrauenswürdigen, abgetrennten Netzen; empfohlen sind https oder die lokal geöffnete Datei.',
    browserUnofficial:
      'Browser nicht offiziell unterstützt. Zugesagt sind Google Chrome und Microsoft Edge. Nutzen Sie in diesem Browser regelmäßig eine Sicherungsdatei.',
    fullBackupAction: 'Vollsicherung herunterladen',
    fullBackupHint:
      'Sichert die Assessments dieses Arbeitsbereichs in eine unverschlüsselte Datei außerhalb des Browsers. Bewahren Sie die Datei vertraulich auf.',
    fullBackupPreparing: 'Vollsicherung wird erstellt …',
    fullBackupStarted:
      'Vollsicherung zum Download bereitgestellt: {filename}. Prüfen Sie, ob die Datei gespeichert wurde.',
    fullBackupStartedFiles:
      'Vollsicherung in {count} Dateien zum Download bereitgestellt: {filename}. Prüfen Sie, ob alle Dateien gespeichert wurden. Jede enthält einen Teil der Assessments und lässt sich einzeln wiederherstellen.',
    fullBackupNotRestorable:
      'Aus dieser Sicherung nicht wiederherstellbar: {names}. Sichern Sie diese Assessments zusätzlich als Projektdatei oder mit der Notfallsicherung unter „Sichern & Wiederherstellen“.',
    fullBackupPartial:
      'Vollsicherung unvollständig bereitgestellt: {filename}. {count} Einträge fehlen, weil sie beschädigt waren oder nicht mehr in die Datei passten.',
    fullBackupFailed:
      'Die Vollsicherung konnte nicht erstellt werden. Es wurden keine Daten geändert. Bitte versuchen Sie es erneut.',
    fullBackupEmergencyConfirm:
      'Notfall-Projektdatei zum Download bereitgestellt: {filename}. Bestätigen Sie unten, dass die Datei gespeichert wurde; erst dann gilt sie als Sicherung.',
    reminderStaysActive:
      'Die Erinnerung an eine Sicherungsdatei bleibt aktiv, bis eine vollständige, aktuelle Sicherung vorliegt.',
    fullBackupOpenAssessment:
      'Eine Vollsicherung aller Assessments ist nur möglich, solange kein Assessment geöffnet ist. Schließen Sie das Assessment und erstellen Sie die Vollsicherung in der Übersicht unter „Sichern & Wiederherstellen“.',
    fullBackupSavedOnly:
      'Die Vollsicherung enthält den zuletzt gespeicherten Stand. Die aktuelle, noch nicht gespeicherte Eingabe sichert die Notfall-Projektdatei.',
    fullBackupUseEmergency:
      'Solange das Speichern scheitert, sichert die Notfall-Projektdatei den aktuellen Stand. Nutzen Sie dafür die Schaltfläche „Notfall-Projektdatei exportieren“.',
    fullBackupChangedDuring:
      'Während die Datei erstellt wurde, haben Sie weitergearbeitet. Die Änderungen danach sind nicht in der Datei; erstellen Sie später eine weitere Vollsicherung.',
    fullBackupCutoverPending:
      'Die Umstellung auf die Browser-Datenbank ist noch nicht abgeschlossen. Die Datei enthält den maßgeblichen Stand, gilt aber erst nach der Umstellung als Sicherung.',
    fullBackupCutoverRefused:
      'Die Umstellung auf die Browser-Datenbank ist noch nicht abgeschlossen, und welcher Stand maßgeblich ist, lässt sich gerade nicht feststellen. Es wurden keine Daten geändert. Laden Sie die Anwendung neu und erstellen Sie die Vollsicherung danach.',
    localGaugeAfterCutover:
      'Die folgende Anzeige betrifft den lokalen Speicher (localStorage) mit Einstellungen, Schreibsperren und erhaltenen älteren Assessmentkopien. Der Speicherstatus oben zeigt den aktuellen Assessment-Speicher.',
    overviewNoticeLabel: 'Speicherhinweis zur Browser-Datenbank',
    noRemoval:
      'Löschen wird hier nicht angeboten: Der Speichervorgang wurde abgebrochen oder ein anderer Tab bearbeitet dieselben Daten. Freier Platz würde das Problem nicht lösen.',
    rowsKept:
      'Die Assessments liegen in der Browser-Datenbank (IndexedDB) oder werden gerade dorthin übernommen. Die Einträge im lokalen Speicher (localStorage) sind die bisherige Kopie und werden hier nicht zum Löschen angeboten.',
    statusDialogTitle: 'Speicherstatus',
    statusDialogIntro:
      'Überblick über den belegten Speicher und die Sicherung der Assessments. Diese Ansicht ändert und löscht keine Daten.',
    chipText: 'Browser nicht offiziell unterstützt: Sicherungsdatei nutzen',
    chipInsecureText:
      'Keine sichere Verbindung (http): Speicher nicht dauerhaft gesichert, Sicherungsdatei nutzen',
    chipAction: 'Speicherstatus öffnen',
    chipLabel: 'Hinweis zu Browser und Speicher',
    reminderTitle: 'Sicherung empfohlen',
    reminderNever: 'Für die geänderten Assessments liegt noch keine Sicherungsdatei vor.',
    reminderChanges: 'Seit der letzten Sicherungsdatei wurden Assessments geändert.',
    reminderWeekly:
      'Seit der letzten Erinnerung ist eine Woche vergangen, und die Änderungen sind weiterhin nicht gesichert.',
    reminderAction: 'Vollsicherung herunterladen',
    reminderLater: 'Später erinnern',
    unsupportedTitle: 'Browser nicht unterstützt',
    unsupportedBody:
      'Die Browser-Datenbank (IndexedDB) fehlt in diesem Browser oder ist nicht nutzbar. Die Anwendung speichert die Assessments dort und wurde deshalb nicht gestartet.',
    unsupportedMissing: 'Fehlend oder nicht nutzbar: {list}',
    unsupportedNext:
      'Öffnen Sie die Datei in einer aktuellen Version von Google Chrome oder Microsoft Edge, in der Websitedaten für diese Datei nicht gesperrt sind. Wurden in diesem Browser bereits Assessments bearbeitet, laden Sie vorher den Rohexport herunter.',
    unsupportedData:
      'In diesem Browser gespeicherte Daten werden nicht verändert oder gelöscht. Gelesen werden sie nur für den Rohexport, wenn Sie ihn anfordern.',
    unsupportedLanguage: 'Sprache',
  }),
  en: /* @__PURE__ */ Object.freeze({
    entryAction: 'Storage status',
    entryActionTitle: 'Open storage status and full backup',
    sectionTitle: 'Storage status',
    levelGreen: 'Sufficient space',
    levelAmber: 'Low space: larger changes may fail',
    levelRed: 'Storage full: changes cannot be saved',
    levelUnknown:
      'Storage level unknown: the browser provides no reliable figure. Create a backup file.',
    levelPending: 'Determining storage level …',
    levelDataMissing: 'Assessments not found: restore from the backup file required',
    originUsage: 'Browser storage for locally opened files: {used} of {quota} used',
    originUsageSite: 'Browser storage of this website: {used} of {quota} used',
    originUnknown: 'Browser storage of this origin: no reliable figure available',
    originScope:
      'The figure covers the whole origin. For locally opened files this means every local HTML file in this browser profile, not only this application.',
    repositoryUsage:
      'Assessments of this workspace (data size, not disk space used): {current} current state, {total} including older revisions',
    repositoryMissing:
      'The assessments are still kept in the previous browser storage; the switch has not happened yet.',
    repositoryMissingAfterCutover:
      'The assessment database of this workspace is missing although the switch to the browser database took place. The browser may have removed the data. Restore the assessments from your most recent backup file.',
    repositoryMissingUnclear:
      'The assessment database was not found and the state of the switch cannot be read unambiguously. Check that a current backup file exists.',
    repositoryUnknown: 'Space used by assessments: not readable',
    repositoryPresent:
      'Assessments of this workspace are present in the browser database. While saving fails, the data size is measured on request only.',
    measureAction: 'Measure data size',
    measurePending: 'Measuring data size …',
    localUsage: 'Local storage (localStorage): {size} used',
    localRetainedUsage:
      'Settings and retained browser data (localStorage): {size} used; separate from current assessments.',
    localRetainedUnknown:
      'Settings and retained browser data (localStorage): usage cannot be read; separate from current assessments.',
    localUnknown: 'Local storage (localStorage): check not possible',
    persistedTrue:
      'Persistent storage: granted by the browser. A backup file is still required because it is the only copy outside the browser.',
    persistedFalse:
      'Persistent storage: not granted by the browser. The browser may remove stored assessments when space runs low or under its clean-up rules. Create a backup file regularly.',
    persistedUnknown:
      'Persistent storage: no information from the browser. Create a backup file regularly.',
    persistedInsecure:
      'Persistent storage: not possible. The application runs without a secure context (http), so the browser cannot grant persistent storage and may remove the assessments when space runs low. Storage can be made persistent only in a secure context, for example over https or localhost. Create a backup file often.',
    connectionInsecure:
      'Connection without transport protection (http): anyone who controls the network between server and browser can alter the application and read assessments. Use this mode only in trusted, segmented networks; https or the locally opened file is recommended.',
    browserUnofficial:
      'Browser not officially supported. Supported are Google Chrome and Microsoft Edge. Create a backup file regularly in this browser.',
    fullBackupAction: 'Download full backup',
    fullBackupHint:
      'Saves the assessments of this workspace to an unencrypted file outside the browser. Keep the file confidential.',
    fullBackupPreparing: 'Creating full backup …',
    fullBackupStarted:
      'Full backup provided for download: {filename}. Check that the file was saved.',
    fullBackupStartedFiles:
      'Full backup provided for download in {count} files: {filename}. Check that all files were saved. Each of them contains some of the assessments and can be restored on its own.',
    fullBackupNotRestorable:
      'Cannot be restored from this backup: {names}. Also save these assessments as a project file or with the emergency backup under “Back up & restore”.',
    fullBackupPartial:
      'Incomplete full backup provided: {filename}. {count} records are missing because they were damaged or no longer fit into the file.',
    fullBackupFailed:
      'The full backup could not be created. No data was changed. Please try again.',
    fullBackupEmergencyConfirm:
      'Emergency project file provided for download: {filename}. Confirm below that the file was saved; only then does it count as a backup.',
    reminderStaysActive:
      'The backup file reminder stays active until a complete, current backup exists.',
    fullBackupOpenAssessment:
      'A full backup of all assessments is only possible while no assessment is open. Close the assessment and create the full backup in the overview under “Back up & restore”.',
    fullBackupSavedOnly:
      'The full backup contains the last saved state. The current input that is not yet saved is preserved by the emergency project file.',
    fullBackupUseEmergency:
      'While saving fails, the emergency project file preserves the current state. Use the “Export emergency project file” button for this.',
    fullBackupChangedDuring:
      'You kept working while the file was created. The later changes are not in the file; create another full backup afterwards.',
    fullBackupCutoverPending:
      'The switch to the browser database is not complete yet. The file holds the authoritative state but counts as a backup only after the switch.',
    fullBackupCutoverRefused:
      'The switch to the browser database is not complete yet, and which state is authoritative cannot be determined right now. No data was changed. Reload the application and create the full backup afterwards.',
    localGaugeAfterCutover:
      'The figure below covers local storage (localStorage) with settings, write locks and retained older assessment copies. The storage status above shows the current assessment storage.',
    overviewNoticeLabel: 'Storage notice for the browser database',
    noRemoval:
      'Deletion is not offered here: the save was aborted or another tab is editing the same data. Freeing space would not solve the problem.',
    rowsKept:
      'The assessments are kept in the browser database (IndexedDB) or are being moved there. The entries in local storage (localStorage) are the previous copy and are not offered for deletion here.',
    statusDialogTitle: 'Storage status',
    statusDialogIntro:
      'Overview of the storage in use and of the backup of the assessments. This view neither changes nor deletes data.',
    chipText: 'Browser not officially supported: use a backup file',
    chipInsecureText:
      'No secure connection (http): storage cannot be made persistent, use a backup file',
    chipAction: 'Open storage status',
    chipLabel: 'Browser and storage notice',
    reminderTitle: 'Backup recommended',
    reminderNever: 'There is no backup file yet for the changed assessments.',
    reminderChanges: 'Assessments were changed since the last backup file.',
    reminderWeekly:
      'A week has passed since the last reminder and the changes are still not backed up.',
    reminderAction: 'Download full backup',
    reminderLater: 'Remind me later',
    unsupportedTitle: 'Browser not supported',
    unsupportedBody:
      'The browser database (IndexedDB) is missing in this browser or cannot be used. The application stores the assessments there and was therefore not started.',
    unsupportedMissing: 'Missing or not usable: {list}',
    unsupportedNext:
      'Open the file in a current version of Google Chrome or Microsoft Edge in which site data is not blocked for this file. If assessments were already edited in this browser, download the raw export first.',
    unsupportedData:
      'Data stored in this browser is neither changed nor deleted. It is read only for the raw export, when you request it.',
    unsupportedLanguage: 'Language',
  }),
});

/** Prefixed flat maps for core/i18n and the parity verifier. */
export const STORAGE_SAFEGUARD_MESSAGES = /* @__PURE__ */ Object.freeze(
  Object.fromEntries(
    Object.entries(STORAGE_SAFEGUARD_COPY).map(([language, copy]) => [
      language,
      Object.freeze(
        Object.fromEntries(
          Object.entries(copy).map(([key, text]) => [`${STORAGE_SAFEGUARD_PREFIX}${key}`, text]),
        ),
      ),
    ]),
  ),
);

/** Replaces {name} placeholders; unknown names stay visible. */
export function formatSafeguardCopy(text, params = {}) {
  return String(text ?? '').replace(/\{(\w+)\}/gu, (match, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

let registered = false;

/** Registers the copy once with the runtime translator (core/i18n). */
export function registerStorageSafeguardTranslations(register) {
  if (registered || typeof register !== 'function') return registered;
  for (const [language, messages] of Object.entries(STORAGE_SAFEGUARD_MESSAGES))
    register(language, messages);
  registered = true;
  return registered;
}
