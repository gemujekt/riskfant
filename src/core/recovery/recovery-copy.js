/** Small DE/EN recovery vocabulary, usable before the regular application boot.
 * File data never supplies translations or markup.
 */
// Warnings of the repository rescue archive (repository-backup-format.js).
const REPOSITORY_RECOVERY_COPY =
  {
        'repository-archive-scope': [
          'Dieses Archiv enthält Offline-Revisionen und gegebenenfalls vorbereitete Migrationen. Nur der ausgewählte, formal validierte Assessment-Stand wird übernommen, nicht Speicherhoheit oder Migrationsvorgänge. Die Prüfsumme der Datei erkennt Beschädigungen, belegt aber weder Echtheit noch Herkunft. Die Metadaten des Stands werden als Herkunftsangabe mitgeführt; die übrigen Revisionen bleiben im Archiv. Bewahren Sie es auf.',
          'This archive contains Offline revisions and possibly staged migrations. Only the selected, formally validated assessment is restored, not storage authority or migration operations. The file checksum detects damage but proves neither authenticity nor origin. The record metadata is kept as provenance; the other revisions remain in the archive. Keep it.',
        ],
        'repository-archive-foreign-scope': [
          'Dieses Archiv stammt aus einem anderen Arbeitsbereich oder einer anderen Anwendungsdatei als dieser Anwendung. Prüfen Sie, ob Sie die richtige Sicherungsdatei gewählt haben, bevor Sie einen Stand übernehmen.',
          'This archive comes from a different workspace or application file than this application. Check that you selected the correct backup file before restoring a record.',
        ],
        'repository-current-copy': [
          'Dieser Stand war beim Sichern als aktuelle Revision eingetragen. Prüfen Sie seine Inhalte nach der Wiederherstellung.',
          'This record was marked as the current revision when backed up. Review its content after restoration.',
        ],
        'repository-historical-copy': [
          'Dies ist eine ältere oder keinem aktuellen Eintrag zugeordnete Revision. Neuere Änderungen können fehlen. Vergleichen Sie die anderen angebotenen Stände.',
          'This is an older revision or one without a current head entry. Newer changes may be missing. Compare the other available records.',
        ],
        'repository-staged-copy': [
          'Dieser Stand stammt aus einer vorbereiteten Migration und war möglicherweise noch nicht freigegeben. Die Migration wird nicht fortgesetzt; nur formal validierter Inhalt kann wiederhergestellt werden.',
          'This record comes from a staged migration and may not have been published. The migration is not resumed; only formally validated content can be restored.',
        ],
        'repository-archive-partial': [
          'Dieses Archiv ist unvollständig: Beim Sichern waren einzelne Einträge beschädigt oder passten nicht mehr in die Datei. Aktuelle Stände wurden zuerst gesichert. Das ursprüngliche Browserprofil enthält die fehlenden Einträge weiterhin; bewahren Sie es auf.',
          'This archive is incomplete: some records were damaged or no longer fit into the file during the backup. Current records were saved first. The original browser profile still holds the missing records; keep it.',
        ],
        'repository-archive-candidates-limited': [
          'Je Assessment werden der aktuelle und der vorbereitete Stand, das Original und die neuesten älteren Revisionen angeboten. Weitere Revisionen bleiben unverändert im Archiv.',
          'For each assessment, the current and staged records, the original and the newest older revisions are offered. Further revisions remain unchanged in the archive.',
        ],
      };

export const RECOVERY_COPY = Object.freeze({
  ...REPOSITORY_RECOVERY_COPY,
  catalogInvalid: [
    'Der gespeicherte Bedrohungskatalog ist nicht vollständig lesbar. Deshalb wird dieses Assessment nicht übernommen. Bewahren Sie die Originaldatei auf und wählen Sie einen anderen Sicherungsstand. Andere Assessments derselben Datei können weiterhin geprüft werden.',
    'The saved threat catalog is not fully readable, so this assessment will not be restored. Keep the original file and choose another backup version. Other assessments in the same file can still be checked.',
  ],
  catalogNormalization: [
    'Der gespeicherte Katalog könnte nur mit geänderten oder gekürzten Inhalten geöffnet werden. Das wäre keine vollständige Wiederherstellung. Bewahren Sie die Originaldatei auf und wählen Sie eine andere Sicherung; dieser Stand benötigt eine gesonderte fachliche Prüfung.',
    'The saved catalog could only be opened with changed or shortened content. That would not be a full restoration. Keep the original file and choose another backup; this record requires a separate content review.',
  ],
  title: ['Aus Sicherung wiederherstellen', 'Restore from backup'],
  restoreLocked: [
    'Bestätigung noch gesperrt: Wählen Sie eine Sicherung, deren Prüfung eine Wiederherstellung erlaubt. Bei „Nur Original erhalten“ finden Sie den Grund und die nächsten Schritte oben in der Vorschau.',
    'Confirmation is locked: choose a backup that passes the restoration check. For “Preserve original only”, see the reason and next steps in the preview above.',
  ],
  riskModelMismatch: [
    'Das gespeicherte Risikomodell lässt sich nicht eindeutig mit dem Profil und den bekannten Modellständen abgleichen. Die Bestätigung bleibt gesperrt, damit Bewertungen nicht mit einem anderen Modell geöffnet werden. Verwenden Sie einen passenden neueren Build oder eine andere vollständige Sicherung. Eine Teilrettung kann diesen Modellkonflikt nicht beheben.',
    'The saved risk model cannot be matched unambiguously to the profile and known model versions. Confirmation stays locked to avoid opening scores with a different model. Use a compatible newer build or another complete backup. Partial recovery cannot resolve this model conflict.',
  ],
  hubTitle: ['Sichern & Wiederherstellen', 'Back up & restore'],
  rawBackup: ['Rohstände und Recovery-Archive sichern', 'Back up raw states and recovery archives'],
  rawBackupScope: [
    'Zusätzlich können Sie alle lesbaren Rohstände einschließlich archivierter Arbeitsstände und Wiederherstellungsprotokolle sichern. Nicht jeder enthaltene Stand ist direkt als Assessment verwendbar. Die Datei enthält vertrauliche, unverschlüsselte Daten.',
    'You can also back up all readable raw states, including archived working data and recovery journals. Not every record can be restored directly as an assessment. The file contains confidential, unencrypted data.',
  ],
  rawBackupStarted: [
    'Rohsicherungs-Download gestartet. Prüfen Sie die gespeicherte Datei und wählen Sie sie unten aus, um die einzeln wiederherstellbaren Stände zu sehen. Archivierte Vorgänge werden nicht automatisch ausgeführt.',
    'Raw backup download started. Check the saved file and select it below to see individually restorable records. Archived operations are never executed automatically.',
  ],
  portfolioBootIntro: [
    'Sichern Sie zuerst den gesamten lesbaren Rohstand und wählen Sie die heruntergeladene Datei zur Kontrolle erneut aus. Anschließend können Sie die Übersicht aus vorhandenen Einzelständen neu aufbauen und das ausgewählte Assessment als zusätzliche Kopie wiederherstellen. Alte Snapshots bleiben erhalten. Ungeklärte Arbeitsstände und Vorgänge werden separat als Rohdaten archiviert, nicht automatisch einem Assessment zugeordnet. Die Rohsicherung enthält vertrauliche, unverschlüsselte Daten.',
    'First back up all readable raw data and select the downloaded file again for verification. Then rebuild the overview from existing records and restore the selected assessment as an additional copy. Old snapshots remain. Unresolved working data and operations are archived separately as raw data, not automatically assigned to an assessment. The raw backup contains confidential, unencrypted data.',
  ],
  portfolioBootConfirm: [
    'Ich habe Rohsicherung und Vorschau geprüft. Ich möchte die Übersicht neu aufbauen, ungeklärte Arbeitsstände und Vorgänge separat erhalten und das ausgewählte Assessment als zusätzliche Kopie anlegen. Die heruntergeladene Rohsicherung bewahre ich auf.',
    'I have checked the raw backup and preview. I want to rebuild the overview, preserve unresolved working data and operations separately, and create an additional copy of the selected assessment. I will keep the downloaded raw backup.',
  ],
  portfolioBootApply: [
    'Übersicht und Assessment wiederherstellen',
    'Restore overview and assessment',
  ],
  portfolioBootRestart: [
    'Die neue Kopie und die Übersicht wurden gespeichert und zurückgelesen. Laden Sie die Anwendung neu. Bestehende Snapshots bleiben erhalten; rekonstruierte Rohstände müssen einzeln geprüft werden. Weitere Arbeitsstände können Sie aus der Rohsicherung wiederherstellen. Bewahren Sie diese Datei auf.',
    'The new copy and overview were saved and read back. Reload the application. Existing snapshots remain; reconstructed raw records require individual review. You can restore additional working states from the raw backup. Keep that file.',
  ],
  standaloneIntro: [
    'Diese Anwendung hat einen einzelnen Arbeitsstand. Die Wiederherstellung ersetzt ihn erst nach Sicherung und ausdrücklicher Bestätigung. Laden Sie zunächst die unveränderte Rohsicherung herunter und wählen Sie genau diese Datei zur Kontrolle erneut aus. Sie enthält vertrauliche Daten und ist nicht verschlüsselt. Bewahren Sie sie sicher auf.',
    'This application has one working assessment. Restoration replaces it only after a backup and explicit confirmation. First download the unchanged raw backup and select that exact file again for verification. It contains confidential data and is not encrypted. Keep it safe.',
  ],
  standaloneBackup: ['1. Aktuellen Rohstand sichern', '1. Back up current raw state'],
  standaloneSource: [
    '3. Datei für die Wiederherstellung auswählen',
    '3. Choose the file to restore',
  ],
  standaloneSelect: [
    '4. Assessment auswählen und Vorschau prüfen',
    '4. Select an assessment and review the preview',
  ],
  standaloneVerify: [
    '2. Heruntergeladene Sicherung zur Kontrolle auswählen',
    '2. Select downloaded backup for verification',
  ],
  standaloneBackupStarted: [
    'Download gestartet. Wählen Sie die heruntergeladene Datei zur Kontrolle aus. Erst danach wird das Ersetzen freigegeben.',
    'Download started. Select the downloaded file for verification. Replacement remains disabled until then.',
  ],
  standaloneBackupVerified: [
    'Die ausgewählte Sicherung stimmt mit dem erfassten Rohstand überein. Bewahren Sie diese Datei auch nach der Wiederherstellung auf.',
    'The selected backup matches the captured raw state. Keep this file after restoration.',
  ],
  standaloneBackupMismatch: [
    'Diese Datei stimmt nicht mit der gerade erstellten Sicherung überein oder ist nicht lesbar. Es wurde nichts verändert.',
    'This file does not match the backup just created or cannot be read. Nothing was changed.',
  ],
  standaloneBackupFailed: [
    'Der aktuelle Stand konnte nicht gesichert werden, deshalb bleibt die Wiederherstellung gesperrt. Es wurde nichts verändert. Versuchen Sie es erneut und folgen Sie dem Speicherhinweis, falls einer angezeigt wird. Löschen Sie keine Browserdaten.',
    'The current state could not be backed up, so restoring stays locked. Nothing was changed. Try again and follow the storage notice if one is shown. Do not clear browser data.',
  ],
  standaloneConfirm: [
    'Ich habe Sicherung und Vorschau geprüft und möchte den einzelnen Arbeitsstand ersetzen. Die Sicherungsdateien bewahre ich auf.',
    'I have checked the backup and preview and want to replace the single working assessment. I will keep the backup files.',
  ],
  standaloneJournalConfirm: [
    'Ich habe Rohsicherung und Vorschau geprüft. Ich möchte den Arbeitsstand und den ungeklärten Wiederherstellungsvorgang durch das ausgewählte Assessment ersetzen. Die Rohsicherung mit dem ursprünglichen Protokoll bewahre ich auf.',
    'I have checked the raw backup and preview. I want to replace the working state and the unresolved recovery operation with the selected assessment. I will keep the raw backup containing the original journal.',
  ],
  standaloneApply: ['Arbeitsstand wiederherstellen', 'Restore working assessment'],
  standaloneRestoring: [
    'Wiederherstellung wird protokolliert, gespeichert und nachgeprüft …',
    'Recording, saving and verifying restoration …',
  ],
  standaloneRestart: [
    'Der neue Arbeitsstand wurde gespeichert und zurückgelesen. Laden Sie die Anwendung neu, um ihn zu prüfen und weiterzuarbeiten. Die vorherige Sitzung bleibt bis dahin gesperrt. Bewahren Sie beide Sicherungsdateien auf.',
    'The new working state was saved and read back. Reload the application to review it and continue. The previous session remains blocked until then. Keep both backup files.',
  ],
  standaloneUncertain: [
    'Die Wiederherstellung ist noch nicht vollständig bestätigt. Bearbeiten Sie keine Daten. Laden Sie die Anwendung neu, damit das Wiederanlaufprotokoll geprüft wird. Behalten Sie alle Sicherungsdateien und Browserdaten.',
    'Restoration is not fully confirmed. Do not edit any data. Reload the application so the recovery journal can be checked. Keep all backup files and browser data.',
  ],
  standaloneUnchanged: [
    'Der Arbeitsstand wurde nicht ersetzt. Es wurde nichts verändert. Bitte versuchen Sie es erneut.',
    'The working assessment was not replaced. Nothing was changed. Please try again.',
  ],
  standaloneUnchangedBaseline: [
    'Der Arbeitsstand wurde nicht ersetzt, weil er sich seit Ihrer Sicherung geändert hat. Erstellen Sie in Schritt 1 dieses Dialogs eine neue Sicherung und wiederholen Sie die Wiederherstellung.',
    'The working assessment was not replaced because it changed after your backup. Create a new backup in step 1 of this dialog and repeat the restore.',
  ],
  standaloneBootTitle: [
    'Arbeitsstand sichern und wiederherstellen',
    'Back up and restore working assessment',
  ],
  standaloneBootStopped: [
    'Die Bearbeitung wurde zum Schutz Ihrer Daten angehalten. Sichern Sie den lesbaren Rohstand und stellen Sie anschließend eine gültige Sicherung wieder her. Ein fehlerhafter Stand wird nicht als leeres Assessment überschrieben.',
    'Editing was stopped to protect your data. Back up the readable raw state, then restore a valid backup. A damaged state is not overwritten as an empty assessment.',
  ],
  standaloneReload: ['Anwendung neu laden', 'Reload application'],
  standaloneFileReload: [
    'Bitte laden Sie diese lokale HTML-Datei manuell neu (Browser-Schaltfläche oder Cmd/Ctrl+R). Ein automatischer file://-Wechsel wird nicht ausgelöst.',
    'Reload this local HTML file manually (browser reload button or Cmd/Ctrl+R). Automatic file:// navigation is not triggered.',
  ],
  backup: ['Gespeicherte Assessments sichern', 'Back up saved assessments'],
  partialCheck: ['Teilrettung prüfen', 'Check partial recovery'],
  partialLabel: ['Nur teilweise wiederherstellbar', 'Partial recovery only'],
  partialVerified: [
    'Teilrettung möglich: „{name}“. Die unten aufgeführten beschädigten Speicherbereiche werden nicht übernommen. Dies ist keine vollständige Wiederherstellung.',
    'Partial recovery available: “{name}”. The damaged storage sections listed below will not be restored. This is not a complete recovery.',
  ],
  partialLoss: [
    'Die folgenden beschädigten Inhalte fehlen in der neuen Kopie. Sie bleiben nur in Ihrer Originaldatei, nicht im Bericht. Bewahren Sie diese Datei auf. Die technische Prüfung bestätigt weder Herkunft noch fachliche Richtigkeit.',
    'The damaged content listed below is missing from the new copy. It remains only in your original file, not in this report. Keep that file. Technical validation confirms neither origin nor substantive correctness.',
  ],
  partialHistory: [
    'Dieser Stand enthält einen Bericht über eine frühere Teilrettung. Damals wurden folgende Inhalte nicht übernommen. Der Bericht belegt keine fachliche Vollständigkeit oder Freigabe.',
    'This record includes a report of an earlier partial recovery. The following content was omitted at that time. This report does not prove completeness or approval.',
  ],
  partialCompare: ['Beschädigter Versionsvergleich', 'Damaged version comparison'],
  partialBackup: ['Beschädigte lokale Sicherungshistorie', 'Damaged local backup history'],
  partialDownload: ['Wiederherstellungsbericht herunterladen', 'Download recovery report'],
  partialDownloadFailed: [
    'Der Bericht-Download konnte nicht gestartet werden. Versuchen Sie es erneut und behalten Sie die Originaldatei. Der Bericht ersetzt diese Datei nicht.',
    'The report download could not be started. Try again and keep the original file. The report does not replace that file.',
  ],
  partialReportInvalid: [
    'Ein gespeicherter Verlustbericht ist beschädigt, zu groß oder hat ein nicht unterstütztes Format. Er wird nicht gelöscht oder als gültig übernommen. Bewahren Sie die Originaldatei auf und wählen Sie einen anderen Sicherungsstand oder die passende Anwendungsversion.',
    'A stored loss report is damaged, too large or uses an unsupported format. It is not deleted or accepted as valid. Keep the original file and choose another saved record or the matching application version.',
  ],
  partialReportLimit: [
    'Dieser Stand enthält bereits 16 Teilrettungsberichte. Eine weitere Teilrettung würde die unterstützte Historiengrenze überschreiten. Es wird kein alter Bericht entfernt. Bewahren Sie die Originaldatei auf und wählen Sie möglichst eine vollständige Sicherung.',
    'This record already contains 16 partial recovery reports. Another partial recovery would exceed the supported history limit. No old report is removed. Keep the original file and select a complete backup if available.',
  ],
  partialTechnical: ['Technische Details zum Verlustbericht', 'Technical loss report details'],
  partialUnavailable: [
    'Für diesen Stand konnte keine sichere Teilrettung ermittelt werden. Hauptdaten, Fachmodule, Profile und unbekannte Schemas werden nicht durch Weglassen scheinbar repariert. Behalten Sie die Originaldatei und wählen Sie einen anderen gesicherten Stand oder einen passenden Build.',
    'No safe partial recovery could be identified for this record. Core data, modules, profiles and unknown schemas are not made to appear repaired by dropping them. Keep the original file and select another saved record or a compatible build.',
  ],
  partialConfirm: [
    'Ich habe den Verlustbericht geprüft und möchte eine neue, teilweise gerettete Kopie erstellen. Ich bewahre die Originaldatei mit den nicht übernommenen Inhalten auf.',
    'I have reviewed the loss report and want to create a new, partially recovered copy. I will keep the original file containing the omitted content.',
  ],
  partialStandaloneConfirm: [
    'Ich habe den Verlustbericht geprüft und möchte die Teilrettung übernehmen. Der bisherige lokale Stand wird ersetzt; seine Sicherung wurde erneut geprüft. Ich bewahre die Originaldatei mit den ausgelassenen Inhalten auf.',
    'I have reviewed the loss report and want to apply the partial recovery. The current local record will be replaced; its backup has been read back and verified. I will keep the original file containing the omitted content.',
  ],
  partialBootConfirm: [
    'Ich habe den Verlustbericht und die erneut eingelesene Rohsicherung geprüft. Ich möchte eine neue, teilweise gerettete Kopie erstellen. Bestehende Originalstände bleiben erhalten; ich bewahre auch die gewählte Quelldatei auf.',
    'I have reviewed the loss report and the raw backup read-back. I want to create a new, partially recovered copy. Existing original records are retained; I will also keep the selected source file.',
  ],
  partialSuffix: ['{name} (teilweise gerettet)', '{name} (partially recovered)'],
  'backup-unregistered-snapshot': [
    'Dieser Stand war laut Sicherung keiner gültigen Zeile in der Portfolioübersicht zugeordnet. Sein Inhalt wird unabhängig geprüft und kann nur als zusätzliche Kopie wiederhergestellt werden.',
    'According to the backup, this record had no valid row in the portfolio overview. Its content is checked independently and can only be restored as an additional copy.',
  ],
  backupScope: [
    'Diese Sicherung enthält die vollständigen gespeicherten Assessment-Snapshots und die zugehörigen Projektangaben, auch beschädigte und nicht mehr in der Übersicht verzeichnete Stände. Sie ist kein Abbild des gesamten Portfolios: Inventar, Recovery-Archive, globale Einstellungen, nutzbare Dateiverknüpfungen und Schlüssel sind nicht enthalten. Nutzen Sie für Roharchive die zusätzliche Rohsicherung und bewahren Sie Schlüssel separat sicher auf. Die Datei enthält vertrauliche Daten und ist nicht verschlüsselt.',
    'This backup contains complete saved assessment snapshots and their project metadata, including damaged records and records no longer listed in the overview. It is not an image of the entire portfolio: inventory, recovery archives, global settings, usable file links and keys are excluded. Use the additional raw backup for archives and keep keys safe separately. The file contains confidential data and is not encrypted.',
  ],
  'source-metadata-archived': [
    'Die ursprünglichen Projektangaben bleiben als Herkunftsnachweis in der Kopie erhalten. Tags werden im Portfolio übernommen. Die Kopie erhält eine neue Identität; alte Datumsangaben, Speicherverknüpfungen und Freigaben werden nicht aktiviert. Bearbeitungsstände werden aus den Assessment-Inhalten neu ermittelt.',
    'Original project metadata is retained as provenance in the copy. Tags are restored in the portfolio. The copy gets a new identity; old timestamps, storage links and approvals are not activated. Progress is recalculated from the assessment content.',
  ],
  metadataInvalid: [
    'Die Projektangaben oder ihr Herkunftsnachweis sind beschädigt, mehrdeutig, zu umfangreich oder verwenden ein nicht unterstütztes Format. Sie werden nicht still entfernt. Behalten Sie die Originaldatei und wählen Sie eine andere Sicherung oder einen anderen Eintrag. Geben Sie bei Bedarf nur den Fehlercode weiter.',
    'Project metadata or its provenance is damaged, ambiguous, too large or uses an unsupported format. It will not be silently discarded. Keep the original file and select another backup or entry. Share only the error code if help is needed.',
  ],
  backupPreparing: [
    'Gespeicherte Stände werden gelesen und geprüft …',
    'Reading and checking saved records …',
  ],
  backupStarted: [
    'Download gestartet: {count} Assessment-Stände, davon {restorable} als Assessment wiederherstellbar. Prüfen Sie die Datei im Download-Ordner und wählen Sie sie unten zur Kontrolle erneut aus. Ein gestarteter Download bestätigt noch keine sichere Dateiablage.',
    'Download started: {count} assessment records, of which {restorable} are restorable as assessments. Check the file in your download folder and select it below to verify it. Starting a download does not confirm safe file storage.',
  ],
  backupFailed: [
    'Die Sicherung konnte nicht erstellt werden. Es wurden keine gespeicherten Daten geändert. Schließen Sie andere Tabs dieser Anwendung und versuchen Sie es erneut. Bleibt der Fehler, nutzen Sie „Rohstände und Recovery-Archive sichern“.',
    'The backup could not be created. No saved data was changed. Close other tabs of this application and try again. If the error persists, use “Back up raw states and recovery archives”.',
  ],
  rawBackupFailed: [
    'Die Sicherung der Rohstände konnte nicht erstellt werden. Es wurden keine gespeicherten Daten geändert. Schließen Sie andere Tabs dieser Anwendung und versuchen Sie es erneut.',
    'The raw-state backup could not be created. No saved data was changed. Close other tabs of this application and try again.',
  ],
  supportCode: ['Fehlercode: {code}', 'Error code: {code}'],
  backupEmpty: [
    'Es sind noch keine gespeicherten Assessments vorhanden. Sie können unten eine vorhandene Sicherungsdatei prüfen und wiederherstellen.',
    'There are no saved assessments yet. You can check and restore an existing backup file below.',
  ],
  copyIntro: [
    'Stellen Sie einen geprüften Dateistand als neues Assessment wieder her. Bestehende Assessments bleiben erhalten. Dateiverknüpfungen und Schlüssel werden nicht übernommen. Prüfen Sie die Inhalte fachlich vor der weiteren Verwendung.',
    'Restore a verified file as a new assessment. Existing assessments are retained. File links and keys are not inherited. Review the content before using it further.',
  ],
  copyConfirm: [
    'Ich habe die Vorschau und ihre Einschränkungen geprüft und möchte ein neues Assessment erstellen.',
    'I have reviewed the preview and its limitations and want to create a new assessment.',
  ],
  copyName: ['Name der neuen Kopie', 'Name of the new copy'],
  copySuffix: ['{name} (wiederhergestellt)', '{name} (restored)'],
  copyApply: ['Als neues Assessment wiederherstellen', 'Restore as a new assessment'],
  restoring: [
    'Neue Kopie wird gespeichert und nachgeprüft …',
    'Saving and verifying the new copy …',
  ],
  restored: [
    'Die neue Assessment-Kopie wurde gespeichert und nachgeprüft. Öffnen Sie sie und prüfen Sie die Inhalte vor dem Weiterarbeiten. Die Quelldatei und bestehende Assessments wurden nicht ersetzt.',
    'The new assessment copy was saved and verified. Open it and review its content before continuing. The source file and existing assessments were not replaced.',
  ],
  open: ['Assessment öffnen', 'Open assessment'],
  writeUncertain: [
    'Der Speichervorgang ist nicht vollständig bestätigt; eine neue Kopie kann bereits angelegt sein. Erstellen Sie jetzt keine weitere Kopie. Bewahren Sie die Quelldatei auf, schließen Sie den Dialog und laden Sie die Anwendung neu, damit der gespeicherte Vorgang geprüft werden kann. Löschen Sie keine Daten.',
    'The storage operation is not fully confirmed; a new copy may already exist. Do not create another copy now. Keep the source file, close this dialog and reload the application so the saved operation can be checked. Do not delete any data.',
  ],
  close: ['Schließen', 'Close'],
  quota: [
    'Der Browser-Speicher reicht für die neue Kopie nicht aus. Bewahren Sie die Quelldatei auf. Sichern Sie bestehende Daten, bevor Sie gezielt Speicherplatz freigeben. Löschen Sie nicht pauschal die Browserdaten.',
    'There is not enough browser storage for the new copy. Keep the source file. Back up existing data before selectively freeing space. Do not clear all browser data.',
  ],
  conflict: [
    'Der lokale Stand oder die Schreibberechtigung hat sich geändert. Schließen Sie andere bearbeitende Tabs und prüfen Sie den aktuellen Stand, bevor Sie es erneut versuchen. Es wird kein Überschreiben erzwungen.',
    'Local state or writer ownership has changed. Close other editing tabs and review the current state before retrying. No overwrite is forced.',
  ],
  writeFailed: [
    'Die neue Kopie konnte nicht vollständig gespeichert und nachgeprüft werden. Behalten Sie die Quelldatei. Prüfen Sie die Speicherhinweise; bei erneutem Fehler geben Sie nur den Fehlercode weiter. Löschen Sie keine vorhandenen Assessments.',
    'The new copy could not be fully saved and verified. Keep the source file. Check the storage guidance; if the failure persists, share only the error code. Do not delete existing assessments.',
  ],
  source: ['1. Sicherung oder Arbeitsdatei auswählen', '1. Choose a backup or working file'],
  formats: [
    'Unterstützt: Vollsicherung, Recovery-/Start-Sicherung, Projektdatei, Portfolio, Assessment-JSON, Paket und Vault. Die Prüfung verändert keine Daten.',
    'Supported: full backup, recovery/startup backup, project file, portfolio, assessment JSON, package and vault. Inspection changes no data.',
  ],
  choose: ['Datei auswählen', 'Choose file'],
  sourceFile: ['Sicherungs- oder Arbeitsdatei', 'Backup or working file'],
  chooseKey: ['Schlüsseldatei auswählen', 'Choose key file'],
  noFileSelected: ['Keine Datei ausgewählt', 'No file selected'],
  key: [
    'Passende private Vault-Schlüsseldatei auswählen',
    'Choose the matching private vault key file',
  ],
  keyPrivacy: [
    'Der Schlüssel wird nur für diesen Vorgang im Arbeitsspeicher verwendet. Er wird nicht gespeichert oder an einen Server gesendet. Ohne passenden privaten Schlüssel lässt sich ein Vault nicht entschlüsseln.',
    'The key is used in memory for this operation only. It is not stored or sent to a server. A vault cannot be decrypted without its matching private key.',
  ],
  checking: ['Datei wird geprüft …', 'Checking file …'],
  select: [
    '2. Assessment auswählen und Vorschau prüfen',
    '2. Select an assessment and review the preview',
  ],
  selectionRequired: [
    'Bitte ein Assessment auswählen. Es wird nur der ausgewählte Stand übernommen.',
    'Select an assessment. Only the selected record will be restored.',
  ],
  placeholder: ['Assessment auswählen …', 'Select an assessment …'],
  restorable: ['Wiederherstellbar', 'Restorable'],
  originalOnly: ['Nur Original erhalten', 'Preserve original only'],
  verified: [
    'Geprüfte Sicherung „{name}“, erstellt am {date} mit App-Version {version}.',
    'Verified backup “{name}”, created on {date} with app version {version}.',
  ],
  modules: ['Enthaltene Module: {modules}.', 'Included modules: {modules}.'],
  unknown: ['nicht angegeben', 'not specified'],
  threatAnalysis: ['KI-Risiko-Check', 'AI Risk Check'],
  euAiAct: ['EU-KI-VO-Check', 'EU AI Act Check'],
  dsgvo: ['DSGVO-Check', 'GDPR Check'],
  noModules: ['kein befülltes Fachmodul', 'no populated specialist module'],
  migrated: [
    'Die Datei wurde für die Vorschau in das aktuelle Format übertragen. Die Quelldatei bleibt unverändert.',
    'The file was converted to the current format for the preview. The source file remains unchanged.',
  ],
  integrity: [
    'Eine Prüfsumme erkennt Änderungen, bestätigt aber weder Herkunft noch fachliche Richtigkeit. Öffnen und prüfen Sie die wiederhergestellten Inhalte.',
    'A checksum detects changes but proves neither origin nor substantive correctness. Open and review the restored content.',
  ],
  unchanged: [
    'Es wurde nichts verändert. Bewahren Sie die Originaldatei auf.',
    'Nothing was changed. Keep the original file.',
  ],
  readFailed: [
    'Die Datei ist nicht lesbar. Kopieren Sie sie in einen zugänglichen lokalen Ordner und wählen Sie sie erneut aus.',
    'The file cannot be read. Copy it to an accessible local folder and select it again.',
  ],
  damaged: [
    'Die Sicherung ist beschädigt oder unvollständig. Wählen Sie eine andere Sicherung oder eine gültige Arbeitsdatei. Bearbeiten Sie die Prüfsumme nicht von Hand.',
    'The backup is damaged or incomplete. Choose another backup or a valid working file. Do not edit the checksum manually.',
  ],
  unsupported: [
    'Dieses Dateiformat oder diese Version wird hier nicht unterstützt. Wählen Sie eine Sicherung, eine Arbeitsdatei oder einen Export dieser Anwendung.',
    'This file format or version is not supported here. Choose a backup, a working file or an export of this application.',
  ],
  newerVersion: [
    'Die Datei wurde mit einer neueren Version der Anwendung erstellt (Version {version}). Öffnen Sie sie mit dieser oder einer neueren Version der Anwendung.',
    'The file was created by a newer version of the application (version {version}). Open it with that version of the application or a newer one.',
  ],
  wrongKind: [
    'Die Datei ist {kind} und keine Sicherung. Importieren Sie sie über {route}.',
    'The file is {kind}, not a backup. Import it via {route}.',
  ],
  kindEuAiActState: ['eine Datei mit EU-KI-Verordnungsbewertung', 'an EU AI Act assessment file'],
  routeEuAiActState: [
    '„Exporte & Berichte“, „Statusdatei einlesen“ zum EU-KI-VO-Check',
    '“Exports & reports”, “Import status file” of the EU AI Act Check',
  ],
  kindGdprState: ['eine Datei mit DSGVO-Bewertung', 'a GDPR assessment file'],
  routeGdprState: [
    '„Exporte & Berichte“, „Statusdatei einlesen“ zum DSGVO-Check',
    '“Exports & reports”, “Import status file” of the GDPR Check',
  ],
  kindThreatCatalog: ['eine Bedrohungskatalog-Datei', 'a threat catalog file'],
  routeThreatCatalog: [
    '„Systeminfo“, „Katalog importieren“',
    '“System info”, “Import catalog”',
  ],
  kindAiProposals: ['eine Datei mit KI-Vorschlägen', 'a file with AI proposals'],
  routeAiProposals: ['Projekt, „KI-Vorschläge öffnen“', 'Project, “Open AI proposals”'],
  size: [
    'Die Datei oder ihre Inhalte überschreiten die sicheren Verarbeitungsgrenzen. Exportieren Sie einzelne Assessments aus der Quellanwendung. Kürzen Sie die Datei nicht von Hand.',
    'The file or its contents exceed safe processing limits. Export individual assessments from the source application. Do not truncate the file manually.',
  ],
  sizeBytes: [
    'Dieser Datei- oder Assessmentstand überschreitet die zulässige Verarbeitungsgröße von {limit} MiB. Das ist keine Meldung über freien Browserspeicher. Bewahren Sie die Originaldatei auf; verwenden Sie eine kleinere unterstützte Sicherung oder exportieren Sie einzelne Assessments aus der Quellanwendung. Kürzen Sie die Datei nicht von Hand und löschen Sie keine Browserdaten.',
    'This file or assessment exceeds the supported processing size of {limit} MiB. This does not report available browser storage. Keep the original file; use a smaller supported backup or export individual assessments from the source application. Do not truncate the file manually or clear browser data.',
  ],
  moduleBlocked: [
    'Die Datei enthält Fachmodule, die in diesem Build nicht verfügbar sind. Verwenden Sie einen Build mit den enthaltenen Modulen. Die Inhalte werden nicht still entfernt.',
    'The file contains modules unavailable in this build. Use a build that includes those modules. Content will not be silently removed.',
  ],
  dependency: [
    'Ein benötigtes Profil, Risikomodell oder ein Katalogstand fehlt oder passt nicht. Verwenden Sie die passende Fassung beziehungsweise Inhaltsversion oder eine vollständige Sicherung mit diesen Abhängigkeiten.',
    'A required profile, risk model or catalog is missing or incompatible. Use the matching build or content version or a full backup containing these dependencies.',
  ],
  keyRequired: [
    'Die Datei ist verschlüsselt. Wählen Sie unten die zugehörige private Schlüsseldatei aus.',
    'This file is encrypted. Select its matching private key file below.',
  ],
  secureContextRequired: [
    'Verschlüsselte Sicherungen lassen sich nur in einem sicheren Kontext öffnen. Die Anwendung läuft gerade ohne sicheren Kontext (http). Öffnen Sie sie über https, über localhost oder als lokal geöffnete Datei und wählen Sie die Sicherung dort erneut aus. Schlüssel und Datei sind unverändert.',
    'Encrypted backups can be opened only in a secure context. The application is currently running without a secure context (http). Open it over https, over localhost or as a locally opened file and select the backup there again. Key and file are unchanged.',
  ],
  keyFailed: [
    'Der Vault konnte mit diesem Schlüssel nicht geöffnet werden. Prüfen Sie, ob Schlüssel und Vault zusammengehören, oder wählen Sie eine andere Sicherung. Schlüssel nicht weitergeben.',
    'The vault could not be opened with this key. Check that the key matches the vault, or choose another backup. Do not pass private keys on.',
  ],
  empty: [
    'Dieser Stand enthält kein verwendbares Assessment. Wählen Sie einen anderen Eintrag oder eine andere Sicherung.',
    'This record contains no usable assessment. Choose another entry or backup.',
  ],
  failed: [
    'Dieser Stand lässt sich nicht sicher als Assessment übernehmen. Wählen Sie eine andere Sicherung. Für eine weitere Prüfung können Sie den Fehlercode weitergeben, nicht private Schlüssel oder vertrauliche Fachdaten.',
    'This record cannot safely be restored as an assessment. Choose another backup. For further investigation, share the error code, not private keys or confidential assessment data.',
  ],
  'single-assessment-export': [
    'Diese Datei ist der Export eines einzelnen Assessments, keine Vollsicherung. Übernommen wird nur, was sie enthält; fehlende Historie oder Nachweise werden nicht ergänzt.',
    'This file is the export of a single assessment, not a full backup. Only what it contains is restored; missing history or evidence is not added.',
  ],
  'package-without-register-notes': [
    'Das Paket wurde ohne Kommentare, Verlauf und Ticketreferenzen des Maßnahmen-Registers exportiert.',
    'The package was exported without the comments, history and ticket references of the measures register.',
  ],
  'state-file-shortened': [
    'Diese Datei ist gekürzt, zum Beispiel weil sie aus einem Nachweispaket stammt. Einzelne Angaben fehlen, etwa Verlauf und Kommentare der Maßnahmen oder Sicherungspunkte des DSGVO-Checks. Den vollständigen Stand enthalten der Gesamtexport (JSON) und die Projektdatei.',
    'This file is shortened, for example because it comes from an evidence package. Some details are missing, such as history and comments of the measures or backup points of the GDPR Check. The full export (JSON) and the project file contain the complete state.',
  ],
  'state-file-without-links': [
    'Diese Datei ist gekürzt, zum Beispiel weil sie aus einem älteren Nachweispaket stammt. Es fehlen Verknüpfungen, Wirksamkeitsprüfungen, Kommentare und Verlauf der Maßnahmen. Den vollständigen Stand enthalten der Gesamtexport (JSON) und die Projektdatei.',
    'This file is shortened, for example because it comes from an older evidence package. Links, effectiveness reviews, comments and history of the measures are missing. The full export (JSON) and the project file contain the complete state.',
  ],
  'no-integrity-envelope': [
    'Diese Datei hat keine prüfbare äußere Prüfsumme. Ihre Struktur wird geprüft; Herkunft und Vollständigkeit bleiben unbestätigt.',
    'This file has no verifiable outer checksum. Its structure is checked; origin and completeness remain unconfirmed.',
  ],
  'restart-lock-runtime-state': [
    'Diese Datei wurde vor einem Neustart nach einem fehlgeschlagenen Wechsel zwischen zwei Assessments exportiert. Sie kann Angaben aus beiden Assessments enthalten. Prüfen Sie den Inhalt, bevor Sie ihn übernehmen.',
    'This file was exported before a restart after a failed switch between two assessments. It may contain entries from both assessments. Check its content before you restore it.',
  ],
  'selected-modules-package': [
    'Das Paket enthält nur die ausgewählten Module.',
    'The package contains the selected modules only.',
  ],
  warning: [
    'Dieser Dateistand enthält Einschränkungen. Prüfen Sie den Wiederherstellungsbericht.',
    'This file has limitations. Review the recovery report.',
  ],
});

export function recoveryText(key, params = {}, language) {
  const locale = language || globalThis.window?.__RKF_I18N__?.currentLanguage || 'de';
  const pair = RECOVERY_COPY[key] || RECOVERY_COPY.failed;
  return pair[locale === 'en' ? 1 : 0].replace(/\{(\w+)\}/g, (_, name) =>
    String(params[name] ?? ''),
  );
}

// Messages that ask the user to pass the error code on; only these carry it. Every other message is
// a complete sentence on its own and shows no internal reason.
const SUPPORT_CODE_KEYS = new Set(['failed', 'metadataInvalid']);

export function recoveryFailureText(reason, language, details = {}) {
  const code = String(reason || 'unknown');
  const supportCode = recoveryText('supportCode', { code }, language);
  let key = 'failed';
  if (code === 'recovery-wrong-kind') {
    const suffix =
      {
        'eu-ai-act-state': 'EuAiActState',
        'gdpr-state': 'GdprState',
        'threat-catalog': 'ThreatCatalog',
        'ai-proposals': 'AiProposals',
      }[details.kind] || '';
    if (suffix) {
      const kind = recoveryText(`kind${suffix}`, {}, language);
      const route = recoveryText(`route${suffix}`, {}, language);
      return `${recoveryText('wrongKind', { kind, route }, language)} ${recoveryText('unchanged', {}, language)}`;
    }
  }
  if (code === 'recovery-newer-version') {
    return `${recoveryText('newerVersion', { version: details.version || '?' }, language)} ${recoveryText('unchanged', {}, language)}`;
  }
  if (code === 'recovery-read-failed') key = 'readFailed';
  else if (code === 'recovery-report-invalid') key = 'partialReportInvalid';
  else if (code === 'recovery-report-limit') key = 'partialReportLimit';
  else if (/^recovery-metadata-/.test(code)) key = 'metadataInvalid';
  else if (code === 'recovery-private-key-required') key = 'keyRequired';
  else if (code === 'recovery-secure-context-required') key = 'secureContextRequired';
  else if (/private-key|key-mismatch|decrypt|crypto|vault/.test(code)) key = 'keyFailed';
  else if (/size|limit|depth/.test(code))
    key = Number.isFinite(details.maxBytes) && details.maxBytes > 0 ? 'sizeBytes' : 'size';
  else if (/module/.test(code)) key = 'moduleBlocked';
  else if (code === 'recovery-catalog-invalid') key = 'catalogInvalid';
  else if (code === 'recovery-catalog-normalization-required') key = 'catalogNormalization';
  else if (code === 'risk-model-state-mismatch') key = 'riskModelMismatch';
  else if (/schema|format|version/.test(code)) key = 'unsupported';
  else if (/profile|model|catalog|dependency|customization/.test(code)) key = 'dependency';
  else if (/empty|snapshot-missing|assessment-missing/.test(code)) key = 'empty';
  else if (/checksum|digest|json|invalid/.test(code)) key = 'damaged';
  const limit =
    key === 'sizeBytes'
      ? new Intl.NumberFormat(language === 'en' ? 'en' : 'de', { maximumFractionDigits: 3 }).format(
          details.maxBytes / (1024 * 1024),
        )
      : '';
  const text = `${recoveryText(key, { limit }, language)} ${recoveryText('unchanged', {}, language)}`;
  return SUPPORT_CODE_KEYS.has(key) ? `${text} (${supportCode})` : text;
}
