/**
 * @file i18n/ui-v2/flows.js
 * DE/EN texts of the new interface, area "flows" (src/ui-v2/). Merged into UI_V2_MESSAGES by
 * src/i18n/ui-v2.js; parity and placeholders are checked by scripts/verify-i18n-completeness.mjs.
 * Keys: v2.flows.<topic>.<name>. Module names: DE KI-Risiko-Check, EU-KI-VO-Check, DSGVO-Check;
 * EN AI Risk Check, EU AI Act Check, GDPR Check (src/ui-v2/lib/module-names.js).
 */
export default {
  de: {
    'v2.flows.backup.nothingYetTitle': 'Noch nichts zu sichern',
    'v2.flows.backup.nothingYetText':
      'Das Assessment enthält noch keine Eingaben. Eine Sicherung wird empfohlen, sobald Sie Angaben erfasst haben.',
    'v2.flows.backup.reminderNeverOne':
      'Für das geänderte Assessment liegt noch keine Sicherungsdatei vor.',
    // Recovery vocabulary in plain words (shell/flows.js recText)
    'v2.flows.rec.rawBackup': 'Notfallsicherung aller Daten herunterladen',
    'v2.flows.rec.rawBackupScope':
      'Zusätzlich können Sie eine Notfallsicherung aller lesbaren Daten herunterladen, auch älterer Arbeitsstände. Nicht jeder enthaltene Stand lässt sich direkt als Assessment öffnen. Die Datei enthält vertrauliche, unverschlüsselte Daten.',
    'v2.flows.rec.rawBackupStarted':
      'Die Notfallsicherung wird heruntergeladen. Prüfen Sie die gespeicherte Datei und wählen Sie sie unten aus, um die einzeln wiederherstellbaren Stände zu sehen.',
    'v2.flows.rec.rawBackupMissing':
      'Die Notfallsicherung ist unvollständig. Der aktuelle Stand dieser Assessments fehlt darin: {names}. Sichern Sie sie mit der Vollsicherung oder als Projektdatei, bevor Sie Daten löschen oder ersetzen.',
    'v2.flows.rec.rawBackupOmitted':
      'Der aktuelle Stand jedes Assessments ist enthalten. Einträge, die in der Datei fehlen, weil sie beschädigt waren oder nicht mehr hineinpassten: {count}.',
    'v2.flows.rec.rawBackupFailed':
      'Die Notfallsicherung konnte nicht erstellt werden. Es wurden keine gespeicherten Daten geändert. Schließen Sie andere Tabs dieser Anwendung und versuchen Sie es erneut.',
    'v2.flows.rec.backupScope':
      'Diese Sicherung enthält alle gespeicherten Assessments mit ihren Projektangaben, auch beschädigte und nicht mehr in der Übersicht aufgeführte Stände. Einstellungen, Dateiverknüpfungen und Schlüsseldateien sind nicht enthalten; bewahren Sie Schlüsseldateien getrennt auf. Die Datei enthält vertrauliche Daten und ist nicht verschlüsselt.',
    'v2.flows.rec.backupFailed':
      'Die Sicherung konnte nicht erstellt werden. Es wurden keine gespeicherten Daten geändert. Schließen Sie andere Tabs dieser Anwendung und versuchen Sie es erneut. Bleibt der Fehler, nutzen Sie „Notfallsicherung aller Daten herunterladen“.',
    'v2.flows.rec.formats':
      'Sie können Vollsicherungen, Notfallsicherungen, Projektdateien, Assessment-Pakete und verschlüsselte Dateien wählen. Die Prüfung verändert keine Daten.',
    'v2.flows.rec.key': 'Passende Schlüsseldatei auswählen',
    'v2.flows.rec.keyPrivacy':
      'Die Schlüsseldatei wird nur für diesen Vorgang verwendet, nicht gespeichert und nicht übertragen. Ohne passende Schlüsseldatei lässt sich eine verschlüsselte Datei nicht öffnen.',
    'v2.flows.rec.keyFailed':
      'Die verschlüsselte Datei ließ sich mit dieser Schlüsseldatei nicht öffnen. Prüfen Sie, ob beide zusammengehören, oder wählen Sie eine andere Sicherung. Geben Sie Schlüsseldateien nie weiter.',
    'v2.flows.rec.standaloneIntro':
      'Die Wiederherstellung ersetzt Ihren Arbeitsstand erst nach einer Sicherung und Ihrer ausdrücklichen Bestätigung. Laden Sie zuerst die Sicherung des aktuellen Stands herunter und wählen Sie genau diese Datei zur Kontrolle erneut aus. Sie enthält vertrauliche Daten und ist nicht verschlüsselt. Bewahren Sie sie sicher auf.',
    'v2.flows.rec.standaloneBackup': 'Aktuellen Stand sichern',
    'v2.flows.rec.standaloneBackupVerified':
      'Die ausgewählte Sicherung stimmt mit dem gesicherten Stand überein. Bewahren Sie diese Datei auch nach der Wiederherstellung auf.',
    'v2.flows.rec.standaloneJournalConfirm':
      'Ich habe Sicherung und Vorschau geprüft. Ich möchte den Arbeitsstand und den nicht abgeschlossenen Wiederherstellungsvorgang durch das ausgewählte Assessment ersetzen. Die Sicherung bewahre ich auf.',
    'v2.flows.rec.standaloneBootStopped':
      'Die Bearbeitung wurde zum Schutz Ihrer Daten angehalten. Sichern Sie den lesbaren Stand und stellen Sie anschließend eine gültige Sicherung wieder her. Ein fehlerhafter Stand wird nicht als leeres Assessment überschrieben.',
    'v2.flows.rec.portfolioBootIntro':
      'Sichern Sie zuerst alle lesbaren Daten und wählen Sie die heruntergeladene Datei zur Kontrolle erneut aus. Anschließend können Sie die Übersicht neu aufbauen und das ausgewählte Assessment als zusätzliche Kopie wiederherstellen. Ältere Stände bleiben erhalten und werden keinem Assessment automatisch zugeordnet. Die Sicherung enthält vertrauliche, unverschlüsselte Daten.',
    'v2.flows.rec.portfolioBootConfirm':
      'Ich habe Sicherung und Vorschau geprüft. Ich möchte die Übersicht neu aufbauen, nicht zugeordnete Stände getrennt erhalten und das ausgewählte Assessment als zusätzliche Kopie anlegen. Die heruntergeladene Sicherung bewahre ich auf.',
    'v2.flows.rec.portfolioBootRestart':
      'Die neue Kopie und die Übersicht wurden gespeichert und geprüft. Laden Sie die Anwendung neu. Ältere Stände bleiben erhalten und lassen sich einzeln aus der Sicherung wiederherstellen. Bewahren Sie diese Datei auf.',
    'v2.flows.rec.partialBootConfirm':
      'Ich habe den Verlustbericht und die erneut eingelesene Sicherung geprüft. Ich möchte eine neue, teilweise gerettete Kopie erstellen. Bestehende Stände bleiben erhalten; ich bewahre auch die gewählte Quelldatei auf.',
    'v2.flows.errlog.none': 'In dieser Sitzung wurden keine Fehler protokolliert.',
    'v2.flows.errlog.count.error.one': '{n} Fehler',
    'v2.flows.errlog.count.error.other': '{n} Fehler',
    'v2.flows.errlog.count.warn.one': '{n} Warnung',
    'v2.flows.errlog.count.warn.other': '{n} Warnungen',
    'v2.flows.errlog.count.info.one': '{n} Hinweis',
    'v2.flows.errlog.count.info.other': '{n} Hinweise',
    'v2.flows.project.previewLater':
      'Nach der Auswahl einer Datei sehen Sie hier, was sie enthält und ob sie zu dieser Anwendung passt.',
    'v2.flows.limit.unlimited': 'Beliebig viele Assessments sind möglich.',
    'v2.flows.limit.one': 'Möglich ist {n} Assessment.',
    'v2.flows.limit.many': 'Möglich sind {n} Assessments.',
    'v2.flows.limit.toast':
      '{limit} Weitere Assessments sind in dieser Anwendung nicht vorgesehen.',
    'v2.flows.count.assessmentMany': '{n} Assessments',
    'v2.flows.count.rawStatesOne': '{n} gespeicherter Stand',
    'v2.flows.restore.partialState': '{name}, Teilstand',
    'v2.flows.restore.damaged': 'beschädigt',
    'v2.flows.restore.pending': 'Noch offen: {step}',
    'v2.flows.restore.pendingConfirm': 'Noch offen: Bestätigung ankreuzen',
    'v2.flows.restore.modeAria': 'Ablauf',
    'v2.flows.restore.modeSingle': 'Einzelner Arbeitsstand',
    'v2.flows.restore.modeCopy': 'Portfolio, neue Kopie',
    'v2.flows.restore.lockedUntilDone': 'Gesperrt, bis {step} erledigt ist.',
    'v2.flows.restore.lockedUntilConfirmed': 'Gesperrt, bis {step} bestätigt ist.',
    'v2.flows.restore.sourceReal': '{label}, {name}, echte Datei geprüft',
    'v2.flows.sourceKind.full': 'Vollsicherung',
    'v2.flows.sourceKind.startup': 'Notfallsicherung',
    'v2.flows.sourceKind.project': 'Projektdatei',
    'v2.flows.sourceKind.portfolio': 'Portfolio-Projektexport',
    'v2.flows.sourceKind.assessment': 'Assessment-Gesamtdatei',
    'v2.flows.sourceKind.package': 'Assessment-Paket',
    'v2.flows.sourceKind.vault': 'Verschlüsselte Datei',
    'v2.flows.sourceKind.other': 'Datei einer anderen Art',
    'v2.flows.restore.keyOnlyVault': 'Nur bei einer verschlüsselten Datei nötig.',
    'v2.flows.restore.lockedUntilSource': 'Gesperrt, bis eine geprüfte Quelle vorliegt.',
    'v2.flows.restore.confirmTitle': 'Bestätigen',
    'v2.flows.restore.lockedUntilRestorable':
      'Gesperrt, bis ein wiederherstellbarer Stand gewählt ist.',
    'v2.flows.restore.replaceTitle': 'Ersetzen',
    'v2.flows.restore.restoreTitle': 'Wiederherstellen',
    'v2.flows.restore.replacedDone':
      'Das geöffnete Assessment enthält jetzt den Stand von „{name}“. Er ist im Browser gespeichert.',
    'v2.flows.restore.replacedCheck':
      'Prüfen Sie die Inhalte vor dem Weiterarbeiten. Bewahren Sie beide Sicherungsdateien auf.',
    'v2.flows.restore.copyDone':
      'Neue Kopie „{name}“ angelegt; die Quelldatei und bestehende Assessments sind unverändert.',
    'v2.flows.restore.afterReplace':
      'Nach dem Ersetzen öffnen Sie hier das Assessment und prüfen den Stand.',
    'v2.flows.restore.afterRestore': 'Nach dem Wiederherstellen erscheint hier die neue Kopie.',
    'v2.flows.project.noWarnings': 'Keine Hinweise zu dieser Datei.',
    'v2.flows.project.otherState':
      'Die Datei enthält einen anderen Stand des geöffneten Assessments, exportiert am {exported}. Das geöffnete Assessment wurde zuletzt am {changed} geändert. Beim Ersetzen gehen Änderungen verloren, die in der Datei fehlen.',
    'v2.flows.oversight.decisions': 'Entscheidungen zu Restrisiken: {n}',
    'v2.flows.oversight.evidence': 'Nachweise: {n}',
    'v2.flows.oversight.release': '{release} am {date} von {by}',
    'v2.flows.oversight.reviews': 'Überprüfungen: {n}',
    'v2.flows.oversight.none': 'keine enthalten',
    'v2.flows.project.warningsLater': 'Erscheinen nach der Prüfung einer Datei.',
    'v2.flows.project.targetAria': 'Ziel des Imports',
    'v2.flows.project.targetReplace': 'Geöffnetes Assessment ersetzen',
    'v2.flows.project.targetNew': 'Als neues Assessment anlegen',
    'v2.flows.common.close': 'Schließen',
    'v2.flows.common.cancel': 'Abbrechen',
    'v2.flows.project.importLocked': 'Erst nach erfolgreicher Prüfung einer Datei',
    'v2.flows.project.dialogSub': 'Projektdatei (.ai-risk-project.json), höchstens {mb} MB.',
    'v2.flows.project.importDone': 'Projektdatei importiert.',
    'v2.flows.project.importDoneWithBackup':
      'Projektdatei importiert. Ihr vorheriger Stand liegt im Download-Ordner.',
    'v2.flows.combined.decided': 'Entschiedene Bedrohungen',
    'v2.flows.combined.measures': 'Maßnahmen',
    'v2.flows.combined.omittedTitle':
      'Diese Datei ist gekürzt, zum Beispiel weil sie aus einem Nachweispaket stammt. Es fehlen:',
    'v2.flows.combined.omitted.measures.links':
      'Verknüpfungen, Wirksamkeitsprüfungen und Katalogbezug der Maßnahmen',
    'v2.flows.combined.omitted.measures.comments': 'Kommentare der Maßnahmen',
    'v2.flows.combined.omitted.measures.history': 'Verlauf der Maßnahmen',
    'v2.flows.combined.omitted.measures.external': 'Ticketreferenzen der Maßnahmen',
    'v2.flows.combined.omitted.gdpr.restorePoints': 'Sicherungspunkte des DSGVO-Checks',
    'v2.flows.combined.omitted.customThreats.references': 'Normbezüge der eigenen Bedrohungen',
    'v2.flows.combined.omitted.threatCatalog.details':
      'Normbezüge, Zusammenhänge und Maßnahmenmerkmale des eigenen Katalogs',
    'v2.flows.combined.omittedHint':
      'Den vollständigen Stand enthalten der Gesamtexport (JSON) und die Projektdatei.',
    'v2.flows.combined.issuesTitle': 'Diese Angaben der Datei sind nicht lesbar:',
    'v2.flows.combined.issuesMore': 'und {n} weitere',
    'v2.flows.combined.issue.rating':
      'Bedrohung #{id}: Bewertung ungültig, sie wird als nicht bewertet übernommen.',
    'v2.flows.combined.issue.relevance':
      'Bedrohung #{id}: Relevanz unbekannt, sie bleibt offen.',
    'v2.flows.combined.issue.measure-status':
      'Maßnahme „{id}“: Status unbekannt, sie steht danach auf „Offen“.',
    'v2.flows.combined.issue.measure-priority':
      'Maßnahme „{id}“: Priorität unbekannt, sie bleibt leer.',
    'v2.flows.combined.issue.measure-dueDate':
      'Maßnahme „{id}“: Frist ungültig, sie bleibt leer.',
    'v2.flows.combined.issue.oversight':
      'Entscheidungen, Nachweise, Freigabe und Überprüfungen: Einträge, die nicht lesbar sind, werden nicht übernommen.',
    'v2.flows.combined.issue.gdpr': 'DSGVO-Check, „{id}“: Antwort unbekannt, sie bleibt offen.',
    'v2.flows.combined.title': 'Gesamtexport (JSON) importieren',
    'v2.flows.combined.choose': 'Gesamtexport (JSON) wählen',
    'v2.flows.combined.accept': '.json, Gesamtexport aller Module',
    'v2.flows.combined.note':
      'Die Datei wird vor der Übernahme geprüft. Dateien aus einer neueren Hauptversion der Anwendung werden abgelehnt. Vor dem Ersetzen fragt die Anwendung nach.',
    'v2.flows.pkg.intro':
      'Dieser Export erstellt eine Datei mit Ihrem Assessment, die Sie weitergeben und auf einem anderen Gerät wieder einlesen können. Standardmäßig sind alle Module enthalten. Wählen Sie nur einzelne Module, werden fachlich nötige Daten automatisch ergänzt.',
    'v2.flows.pkg.scope': 'Exportumfang',
    'v2.flows.pkg.scopeIntro':
      'Standard ist das vollständige Assessment. Für gezielte Übergaben können Sie einzelne Module abwählen. Was ein Modul fachlich braucht, etwa die Bedrohungen für Auswertung und Vergleich, kommt automatisch mit.',
    'v2.flows.pkg.snapshot': 'Gesamtstand zum Wiedereinlesen',
    'v2.flows.pkg.snapshotBody':
      'Damit sich das Paket wieder einlesen lässt, ist immer ein Gesamtstand enthalten. Bei Teilpaketen umfasst er nur die gewählten Module und die automatisch ergänzten Daten.',
    'v2.flows.pkg.snapshotBadge': 'immer enthalten',
    'v2.flows.pkg.format': 'Exportformat',
    'v2.flows.pkg.formatIntro':
      'Beide Formate enthalten denselben Umfang. Das offene JSON-Paket ist direkt lesbar. Die verschlüsselte Datei schützt den Inhalt; dazu entsteht eine separate Schlüsseldatei, ohne die sie sich nicht öffnen lässt.',
    'v2.flows.pkg.formatPackage': 'Offenes JSON-Paket',
    'v2.flows.pkg.formatPackageBody': 'Direkt lesbar, prüfbar und zum Wiedereinlesen geeignet.',
    'v2.flows.pkg.formatPackageBadge': 'offen lesbar',
    'v2.flows.pkg.formatVault': 'Verschlüsselte Datei',
    'v2.flows.pkg.formatVaultBody':
      'Geschützte Datei für Übergabe und Wiedereinlesen. Sie gehört mit ihrer Schlüsseldatei zusammen; ohne die passende Schlüsseldatei lässt sie sich nicht öffnen.',
    'v2.flows.pkg.formatVaultBadge': 'verschlüsselt',
    'v2.flows.pkg.info': 'Hinweise zum Export',
    'v2.flows.pkg.infoFormat': 'Paketformat',
    'v2.flows.pkg.infoFormatBody':
      'Das Paket enthält die gewählten Module und eine Prüfsumme. Beim Import lässt sich damit feststellen, ob die Datei verändert wurde.',
    'v2.flows.pkg.infoFormatBadge': 'aktiv',
    'v2.flows.pkg.infoCatalogs': 'Kataloge und Konflikte',
    'v2.flows.pkg.infoCatalogsBody':
      'Die verwendeten Bedrohungs- und Fragenkataloge sind im Paket enthalten. Weichen sie beim Import von Ihren Katalogen ab, wird das angezeigt; Ihre Kataloge bleiben unverändert.',
    'v2.flows.pkg.infoCatalogsBadge': 'nur Bericht',
    'v2.flows.pkg.infoEncryption': 'Verschlüsselung',
    'v2.flows.pkg.infoEncryptionBody':
      'Die Datei wird nach anerkanntem Standard verschlüsselt. Die Schlüsseldatei ist nicht darin enthalten; beim Einlesen wählen Sie sie getrennt aus.',
    'v2.flows.pkg.infoEncryptionBadge': 'Schlüssel separat',
    'v2.flows.pkg.infoStorage': 'Datenhaltung',
    'v2.flows.pkg.infoStorageBody':
      'Beim verschlüsselten Export entstehen zwei Dateien: die verschlüsselte Datei mit dem Assessment und die Schlüsseldatei. Zum Wiedereinlesen und Weitergeben brauchen Sie beide; bewahren Sie sie getrennt und geschützt auf.',
    'v2.flows.pkg.infoStorageBadge': 'zwei Dateien',
    'v2.flows.pkg.action': 'Ausgewählte Module exportieren',
    'v2.flows.pkg.notes': 'Kommentare, Verlauf und Ticketreferenzen mitgeben',
    'v2.flows.pkg.notesBody':
      'Interne Angaben im Maßnahmen-Register. Ohne diese Auswahl fehlen sie in der Datei und nach dem Wiedereinlesen; die übrigen Angaben der Maßnahmen bleiben enthalten.',
    'v2.flows.pkg.notesOmitted': 'ohne Kommentare, Verlauf und Ticketreferenzen',
    'v2.flows.pkg.none': 'Bitte mindestens ein Fachmodul auswählen.',
    'v2.flows.pkg.creating': 'Paket wird erstellt …',
    'v2.flows.pkg.encrypting': 'Datei wird verschlüsselt …',
    'v2.flows.pkg.done': 'Assessment-Paket exportiert',
    'v2.flows.pkg.doneVault': 'Verschlüsselte Datei und Schlüsseldatei exportiert',
    'v2.flows.pkg.noCrypto':
      'Die verschlüsselte Datei konnte nicht erstellt werden: Ihr Browser stellt die nötige Verschlüsselung nicht bereit.',
    'v2.flows.pkg.failed': 'Assessment-Export konnte nicht abgeschlossen werden.',
    'v2.flows.pkg.module.basis': 'Basisdaten',
    'v2.flows.pkg.module.basisBody':
      'Systemname, Systemtyp, Phase, Nutzergruppe, Verantwortung, Kennungen, Beschreibung und Zertifizierungen.',
    'v2.flows.pkg.module.versioning': 'Versionierung',
    'v2.flows.pkg.module.versioningBody':
      'Dokumentversion, Versionsverlauf und Änderungsprotokoll.',
    'v2.flows.pkg.module.threats': 'Bedrohungen und Kataloge',
    'v2.flows.pkg.module.threatsBody':
      'Verwendeter Bedrohungskatalog, eigene Bedrohungen, Bewertungen, Begründungen und verknüpfte Maßnahmen, dazu die Entscheidungen zu Restrisiken, die Freigabe und die Überprüfungen.',
    'v2.flows.pkg.module.summary': 'Auswertung',
    'v2.flows.pkg.module.summaryBody':
      'Kennzahlen, Risikoverteilung, höchste Risiken und Maßnahmenüberblick, abgeleitet aus den Bedrohungen.',
    'v2.flows.pkg.module.compare': 'Vergleich',
    'v2.flows.pkg.module.compareBody':
      'Geladene Vergleichsbasis und Vergleichsergebnisse, sofern vorhanden.',
    'v2.flows.pkg.module.euAiAct': 'EU-KI-VO-Check',
    'v2.flows.pkg.module.euAiActBody':
      'Antworten, Einstufung, Pflichtenprüfung, Ergebnis und der verwendete Fragenkatalog.',
    'v2.flows.pkg.module.gdpr': 'DSGVO-Check',
    'v2.flows.pkg.module.gdprBody':
      'Antworten, Kommentare, Fortschritt je Abschnitt, Bewertung, Risiko, Hinweise und Handlungsempfehlungen.',
    'v2.flows.pkg.module.measures': 'Maßnahmen',
    'v2.flows.pkg.module.measuresBody':
      'Maßnahmen-Register: Status, Verantwortliche, Fristen, Verknüpfungen, Risikoakzeptanz und Nachweise der Wirksamkeit.',
    'v2.flows.pkg.dialogTitle': 'Assessment-Paket exportieren',
    'v2.flows.pkg.dialogSub': 'Name: {name}',
    'v2.flows.wf.label': 'Arbeitsdatei',
    'v2.flows.wf.saveNow': 'Jetzt speichern',
    'v2.flows.wf.info': 'Hinweis',
    'v2.flows.wf.renew': 'Zugriff erneuern',
    'v2.flows.wf.connected': '{f}, verbunden',
    'v2.flows.wf.saving': '{f}, wird gespeichert …',
    'v2.flows.wf.saved': '{f}, gespeichert',
    'v2.flows.wf.access': '{f}, Zugriff benötigt',
    'v2.flows.wf.failed': '{f}, nicht gespeichert, „Jetzt speichern“ erneut versuchen',
    'v2.flows.wf.tooLarge': '{f}, nicht gespeichert, zu groß',
    'v2.flows.wf.changed': '{f}, anderer Stand in der Datei',
    'v2.flows.wf.choose': 'Ablageort wählen',
    'v2.flows.wf.newVault': 'Neue verschlüsselte Datei anlegen',
    'v2.flows.wf.saveTitle': 'Arbeitsdatei speichern',
    'v2.flows.wf.saveEncTitle': 'Verschlüsselte Arbeitsdatei anlegen',
    'v2.flows.wf.infoTitle': 'Arbeitsdatei: Nutzung und Grenzen',
    'v2.flows.wf.ok': 'Verstanden',
    'v2.flows.wf.cardParallel': 'Nicht gleichzeitig bearbeiten',
    'v2.flows.wf.cardParallelBody':
      'Bitte dieselbe Arbeitsdatei nicht parallel auf zwei Geräten bearbeiten. riskfant führt zwei Stände nicht zusammen: Haben beide Geräte etwas geändert, müssen Sie sich für einen Stand entscheiden. Die Laufwerkssynchronisierung kann außerdem Konfliktkopien erzeugen.',
    'v2.flows.wf.cardLocal': 'Lokales Schreiben, externe Synchronisierung',
    'v2.flows.wf.cardLocalBody':
      'riskfant schreibt lokal in die ausgewählte Datei. Synchronisierung und Laufwerksbereitstellung übernimmt die Umgebung des Nutzers.',
    'v2.flows.wf.cardBrowser': 'Browser-Unterstützung',
    'v2.flows.wf.browser':
      'Direkte Arbeitsdateien benötigen die File System Access API und IndexedDB und werden in aktuellen Desktop-Versionen von Chrome und Edge unterstützt. In Firefox und Safari kann die Kernanwendung genutzt werden, dieser Dateizugriff jedoch nicht.',
    'v2.flows.wf.vaultCard': 'Verschlüsselte Datei',
    'v2.flows.wf.vaultCardBody':
      'Die Inhalte des Assessments werden verschlüsselt in die Datei geschrieben. Die Schlüsseldatei liegt getrennt davon; die Anwendung merkt sich auf diesem Gerät den Dateizugriff und den Schlüssel, damit fortlaufendes Speichern funktioniert.',
    'v2.flows.wf.openCard': 'Offene Datei',
    'v2.flows.wf.openCardBody':
      'Diese Arbeitsdatei ist offen lesbar. Beim Anlegen können Sie stattdessen eine verschlüsselte Arbeitsdatei wählen; sie braucht beim Öffnen die passende Schlüsseldatei.',
    'v2.flows.wf.foot':
      'Browser-Storage bleibt während der aktiven Bearbeitung Arbeitskontext; die ausgewählte Datei ist die portable Übergabe- und Wiederaufnahme-Datei.',
    'v2.flows.wf.footVault':
      'Während der Bearbeitung arbeiten Sie im Browser; die verschlüsselte Datei ist Ihre geschützte Datei für Übergabe und Weiterarbeit.',
    'v2.flows.wf.permission':
      'Ohne Schreibzugriff kann riskfant nicht fortlaufend in die Datei speichern. Wählen Sie die Datei erneut und erlauben Sie im Browserdialog das Bearbeiten.',
    'v2.flows.wf.keyDownload':
      'Die Schlüsseldatei wird zusätzlich heruntergeladen. Bewahren Sie sie getrennt von der verschlüsselten Datei auf.',
    'v2.flows.wf.stateUnlinked': 'nicht verknüpft',
    'v2.flows.wf.sectionTitle': 'Arbeitsdatei und fortlaufendes Speichern',
    'v2.flows.wf.autosaveHint':
      'Bei verknüpfter Datei schreibt die Anwendung den vollständigen Stand etwa {seconds} s nach jeder Änderung in die Datei.',
    'v2.flows.wf.staleTitle': 'Die Arbeitsdatei wird nicht aktualisiert.',
    'v2.flows.wf.staleAccess':
      'Der Browser braucht Ihre Zustimmung, um „{f}“ zu lesen und fortzuschreiben. Haben Sie inzwischen auf einem anderen Gerät weitergearbeitet, übernimmt riskfant danach diesen neueren Stand. Ihre Eingaben sind in diesem Browser gespeichert.',
    'v2.flows.wf.staleFailed':
      '„{f}“ konnte nicht geschrieben werden. Ihre Eingaben sind in diesem Browser gespeichert.',
    'v2.flows.wf.kept':
      'Die Arbeitsdatei „{f}“ bleibt unverändert. Ihre Verknüpfung mit diesem Assessment wird gelöst.',
    'v2.flows.wf.staleSlow':
      '„{f}“ wird noch geschrieben, das dauert ungewöhnlich lange. Prüfen Sie, ob das Laufwerk erreichbar ist. Ihre Eingaben sind in diesem Browser gespeichert.',
    'v2.flows.wf.adopted': 'Neueren Stand aus „{f}“ übernommen.',
    'v2.flows.wf.changedTitle': 'In der Arbeitsdatei liegt ein anderer Stand.',
    'v2.flows.wf.changedBody':
      '„{f}“ wurde außerhalb dieses Browsers geändert, zuletzt am {d}. Solange Sie nicht entscheiden, schreibt riskfant nicht in die Datei. Ihre Eingaben sind in diesem Browser gespeichert.',
    'v2.flows.wf.changedBodyUndated':
      '„{f}“ wurde außerhalb dieses Browsers geändert. Solange Sie nicht entscheiden, schreibt riskfant nicht in die Datei. Ihre Eingaben sind in diesem Browser gespeichert.',
    'v2.flows.wf.openFound': 'Stand der Datei öffnen',
    'v2.flows.wf.replaceFile': 'Datei überschreiben',
    'v2.flows.wf.replaceTitle': 'Arbeitsdatei überschreiben?',
    'v2.flows.wf.replaceBody':
      'Der Stand dieses Browsers ersetzt den Stand in „{f}“. Was nur in der Datei steht, geht dabei verloren.',
    'v2.flows.wf.unlink': 'Verknüpfung lösen',
    'v2.flows.wf.vaultPill': 'verschlüsselt',
    'v2.flows.wf.leaveHint':
      'Beim Verlassen mit ungespeicherten Änderungen fragt der Browser nach.',
    'v2.flows.errlog.grouped':
      'Gleiche Meldungen sind gebündelt; in der Kopfzeile erscheint der Knopf „{label}“.',
    'v2.flows.errlog.empty':
      'Keine Einträge. Der Knopf „{label}“ erscheint in der Kopfzeile erst nach dem ersten protokollierten Fehler.',
    'v2.flows.reminder.postponed': 'Erinnerung zurückgestellt ({time}). {rest}',
    'v2.flows.reminder.lastBackup': 'Letzte Vollsicherung: {date}{file}',
    'v2.flows.reminder.showAgain': 'Erinnerung erneut zeigen',
  },
  en: {
    'v2.flows.backup.nothingYetTitle': 'Nothing to back up yet',
    'v2.flows.backup.nothingYetText':
      'The assessment has no entries yet. A backup is recommended as soon as you have entered details.',
    'v2.flows.backup.reminderNeverOne': 'There is no backup file yet for the changed assessment.',
    // Recovery vocabulary in plain words (shell/flows.js recText)
    'v2.flows.rec.rawBackup': 'Download emergency backup of all data',
    'v2.flows.rec.rawBackupScope':
      'You can also download an emergency backup of all readable data, including older working states. Not every state it contains can be opened directly as an assessment. The file contains confidential, unencrypted data.',
    'v2.flows.rec.rawBackupStarted':
      'The emergency backup is being downloaded. Check the saved file and select it below to see the states that can be restored one by one.',
    'v2.flows.rec.rawBackupMissing':
      'The emergency backup is incomplete. It lacks the current state of these assessments: {names}. Save them with the full backup or as a project file before you delete or replace any data.',
    'v2.flows.rec.rawBackupOmitted':
      'The current state of every assessment is included. Records missing from the file because they were damaged or no longer fit: {count}.',
    'v2.flows.rec.rawBackupFailed':
      'The emergency backup could not be created. No saved data was changed. Close other tabs of this application and try again.',
    'v2.flows.rec.backupScope':
      'This backup contains all saved assessments with their project details, including damaged states and states no longer listed in the overview. Settings, file links and key files are not included; keep key files separately. The file contains confidential data and is not encrypted.',
    'v2.flows.rec.backupFailed':
      'The backup could not be created. No saved data was changed. Close other tabs of this application and try again. If the error persists, use “Download emergency backup of all data”.',
    'v2.flows.rec.formats':
      'You can choose full backups, emergency backups, project files, assessment packages and encrypted files. The check changes no data.',
    'v2.flows.rec.key': 'Choose the matching key file',
    'v2.flows.rec.keyPrivacy':
      'The key file is used for this operation only; it is neither stored nor transmitted. An encrypted file cannot be opened without its matching key file.',
    'v2.flows.rec.keyFailed':
      'The encrypted file could not be opened with this key file. Check that both belong together, or choose another backup. Never pass key files on.',
    'v2.flows.rec.standaloneIntro':
      'Restoring replaces your working state only after a backup and your explicit confirmation. First download the backup of the current state and select that exact file again for verification. It contains confidential data and is not encrypted. Keep it safe.',
    'v2.flows.rec.standaloneBackup': 'Back up current state',
    'v2.flows.rec.standaloneBackupVerified':
      'The selected backup matches the saved state. Keep this file after restoring as well.',
    'v2.flows.rec.standaloneJournalConfirm':
      'I have checked the backup and the preview. I want to replace the working state and the unfinished restore operation with the selected assessment. I will keep the backup.',
    'v2.flows.rec.standaloneBootStopped':
      'Editing was stopped to protect your data. Back up the readable state, then restore a valid backup. A damaged state is not overwritten as an empty assessment.',
    'v2.flows.rec.portfolioBootIntro':
      'First back up all readable data and select the downloaded file again for verification. Then rebuild the overview and restore the selected assessment as an additional copy. Older states remain and are not assigned to an assessment automatically. The backup contains confidential, unencrypted data.',
    'v2.flows.rec.portfolioBootConfirm':
      'I have checked the backup and the preview. I want to rebuild the overview, keep unassigned states separately and create an additional copy of the selected assessment. I will keep the downloaded backup.',
    'v2.flows.rec.portfolioBootRestart':
      'The new copy and the overview were saved and checked. Reload the application. Older states remain and can be restored one by one from the backup. Keep that file.',
    'v2.flows.rec.partialBootConfirm':
      'I have reviewed the loss report and the backup read back in. I want to create a new, partially recovered copy. Existing states are kept; I will also keep the selected source file.',
    'v2.flows.errlog.none': 'No errors have been logged in this session.',
    'v2.flows.errlog.count.error.one': '{n} error',
    'v2.flows.errlog.count.error.other': '{n} errors',
    'v2.flows.errlog.count.warn.one': '{n} warning',
    'v2.flows.errlog.count.warn.other': '{n} warnings',
    'v2.flows.errlog.count.info.one': '{n} notice',
    'v2.flows.errlog.count.info.other': '{n} notices',
    'v2.flows.project.previewLater':
      'Once you choose a file, you see here what it contains and whether it fits this application.',
    'v2.flows.limit.unlimited': 'Any number of assessments is possible.',
    'v2.flows.limit.one': '{n} assessment is possible.',
    'v2.flows.limit.many': '{n} assessments are possible.',
    'v2.flows.limit.toast': '{limit} This application does not provide more assessments.',
    'v2.flows.count.assessmentMany': '{n} assessments',
    'v2.flows.count.rawStatesOne': '{n} saved state',
    'v2.flows.restore.partialState': '{name}, partial state',
    'v2.flows.restore.damaged': 'damaged',
    'v2.flows.restore.pending': 'Still open: {step}',
    'v2.flows.restore.pendingConfirm': 'Still open: tick the confirmation',
    'v2.flows.restore.modeAria': 'Procedure',
    'v2.flows.restore.modeSingle': 'Single working state',
    'v2.flows.restore.modeCopy': 'Portfolio, new copy',
    'v2.flows.restore.lockedUntilDone': 'Locked until {step} is done.',
    'v2.flows.restore.lockedUntilConfirmed': 'Locked until {step} is confirmed.',
    'v2.flows.restore.sourceReal': '{label}, {name}, real file checked',
    'v2.flows.sourceKind.full': 'Full backup',
    'v2.flows.sourceKind.startup': 'Emergency backup',
    'v2.flows.sourceKind.project': 'Project file',
    'v2.flows.sourceKind.portfolio': 'Portfolio project export',
    'v2.flows.sourceKind.assessment': 'Combined assessment file',
    'v2.flows.sourceKind.package': 'Assessment package',
    'v2.flows.sourceKind.vault': 'Encrypted file',
    'v2.flows.sourceKind.other': 'File of another type',
    'v2.flows.restore.keyOnlyVault': 'Only needed for an encrypted file.',
    'v2.flows.restore.lockedUntilSource': 'Locked until a checked source is available.',
    'v2.flows.restore.confirmTitle': 'Confirm',
    'v2.flows.restore.lockedUntilRestorable': 'Locked until a restorable state is selected.',
    'v2.flows.restore.replaceTitle': 'Replace',
    'v2.flows.restore.restoreTitle': 'Restore',
    'v2.flows.restore.replacedDone':
      'The open assessment now holds the state of “{name}”. It is saved in the browser.',
    'v2.flows.restore.replacedCheck':
      'Check the content before you continue working. Keep both backup files.',
    'v2.flows.restore.copyDone':
      'New copy “{name}” created; the source file and existing assessments are unchanged.',
    'v2.flows.restore.afterReplace': 'After replacing, you open the assessment here and check the state.',
    'v2.flows.restore.afterRestore': 'After restoring, the new copy appears here.',
    'v2.flows.project.noWarnings': 'No notes for this file.',
    'v2.flows.project.otherState':
      'The file holds another state of the open assessment, exported on {exported}. The open assessment was last changed on {changed}. When it is replaced, changes that are missing from the file are lost.',
    'v2.flows.oversight.decisions': 'Decisions on residual risks: {n}',
    'v2.flows.oversight.evidence': 'Evidence records: {n}',
    'v2.flows.oversight.release': '{release} on {date} by {by}',
    'v2.flows.oversight.reviews': 'Reviews: {n}',
    'v2.flows.oversight.none': 'none included',
    'v2.flows.project.warningsLater': 'Appear after a file has been checked.',
    'v2.flows.project.targetAria': 'Import target',
    'v2.flows.project.targetReplace': 'Replace open assessment',
    'v2.flows.project.targetNew': 'Create as new assessment',
    'v2.flows.common.close': 'Close',
    'v2.flows.common.cancel': 'Cancel',
    'v2.flows.project.importLocked': 'Only after a file has been checked successfully',
    'v2.flows.project.dialogSub': 'Project file (.ai-risk-project.json), at most {mb} MB.',
    'v2.flows.project.importDone': 'Project file imported.',
    'v2.flows.project.importDoneWithBackup':
      'Project file imported. Your previous state is in your download folder.',
    'v2.flows.combined.decided': 'Decided threats',
    'v2.flows.combined.measures': 'Measures',
    'v2.flows.combined.omittedTitle':
      'This file is shortened, for example because it comes from an evidence package. Missing are:',
    'v2.flows.combined.omitted.measures.links':
      'Links, effectiveness reviews and catalog reference of the measures',
    'v2.flows.combined.omitted.measures.comments': 'Comments of the measures',
    'v2.flows.combined.omitted.measures.history': 'History of the measures',
    'v2.flows.combined.omitted.measures.external': 'Ticket references of the measures',
    'v2.flows.combined.omitted.gdpr.restorePoints': 'Backup points of the GDPR Check',
    'v2.flows.combined.omitted.customThreats.references': 'Framework references of own threats',
    'v2.flows.combined.omitted.threatCatalog.details':
      'Framework references, relations and measure attributes of the own catalog',
    'v2.flows.combined.omittedHint':
      'The full export (JSON) and the project file contain the complete state.',
    'v2.flows.combined.issuesTitle': 'These values of the file cannot be read:',
    'v2.flows.combined.issuesMore': 'and {n} more',
    'v2.flows.combined.issue.rating':
      'Threat #{id}: invalid rating, it is taken over as not rated.',
    'v2.flows.combined.issue.relevance': 'Threat #{id}: unknown relevance, it stays open.',
    'v2.flows.combined.issue.measure-status':
      'Measure “{id}”: unknown status, it is set to “Open”.',
    'v2.flows.combined.issue.measure-priority':
      'Measure “{id}”: unknown priority, it stays empty.',
    'v2.flows.combined.issue.measure-dueDate':
      'Measure “{id}”: invalid deadline, it stays empty.',
    'v2.flows.combined.issue.oversight':
      'Decisions, evidence, release and reviews: entries that cannot be read are not adopted.',
    'v2.flows.combined.issue.gdpr': 'GDPR Check, “{id}”: unknown answer, it stays open.',
    'v2.flows.combined.title': 'Import full export (JSON)',
    'v2.flows.combined.choose': 'Choose full export (JSON)',
    'v2.flows.combined.accept': '.json, full export of all modules',
    'v2.flows.combined.note':
      'The file is checked before it is applied. Files from a newer major version of the application are rejected. The application asks before replacing anything.',
    'v2.flows.pkg.intro':
      'This export creates a file with your assessment that you can pass on and import again on another device. By default, all modules are included. If you select only some modules, data they depend on is added automatically.',
    'v2.flows.pkg.scope': 'Export scope',
    'v2.flows.pkg.scopeIntro':
      'The default is the complete assessment. For targeted handovers, you can deselect individual modules. Whatever a module depends on, such as the threats for results and comparison, is included automatically.',
    'v2.flows.pkg.snapshot': 'Complete state for importing again',
    'v2.flows.pkg.snapshotBody':
      'So that the package can be imported again, it always contains a complete state. For partial packages, this covers only the selected modules and the data added automatically.',
    'v2.flows.pkg.snapshotBadge': 'always included',
    'v2.flows.pkg.format': 'Export format',
    'v2.flows.pkg.formatIntro':
      'Both formats contain the same scope. The open JSON package is directly readable. The encrypted file protects the content; it comes with a separate key file without which it cannot be opened.',
    'v2.flows.pkg.formatPackage': 'Open JSON package',
    'v2.flows.pkg.formatPackageBody':
      'Directly readable, verifiable and suitable for importing again.',
    'v2.flows.pkg.formatPackageBadge': 'openly readable',
    'v2.flows.pkg.formatVault': 'Encrypted file',
    'v2.flows.pkg.formatVaultBody':
      'Protected file for handover and importing again. It belongs together with its key file; without the matching key file, it cannot be opened.',
    'v2.flows.pkg.formatVaultBadge': 'encrypted',
    'v2.flows.pkg.info': 'Notes on the export',
    'v2.flows.pkg.infoFormat': 'Package format',
    'v2.flows.pkg.infoFormatBody':
      'The package contains the selected modules and a checksum. On import, this shows whether the file has been changed.',
    'v2.flows.pkg.infoFormatBadge': 'active',
    'v2.flows.pkg.infoCatalogs': 'Catalogs and conflicts',
    'v2.flows.pkg.infoCatalogsBody':
      'The threat and question catalogs used are included in the package. If they differ from your catalogs on import, this is shown; your catalogs remain unchanged.',
    'v2.flows.pkg.infoCatalogsBadge': 'report only',
    'v2.flows.pkg.infoEncryption': 'Encryption',
    'v2.flows.pkg.infoEncryptionBody':
      'The file is encrypted to a recognized standard. The key file is not part of it; you select it separately when importing.',
    'v2.flows.pkg.infoEncryptionBadge': 'key separate',
    'v2.flows.pkg.infoStorage': 'Data storage',
    'v2.flows.pkg.infoStorageBody':
      'An encrypted export creates two files: the encrypted file with the assessment and the key file. You need both to import again and to hand over; keep them separate and protected.',
    'v2.flows.pkg.infoStorageBadge': 'two files',
    'v2.flows.pkg.action': 'Export selected modules',
    'v2.flows.pkg.notes': 'Include comments, history and ticket references',
    'v2.flows.pkg.notesBody':
      'Internal details of the measures register. Without this selection they are missing from the file and after importing it again; all other details of the measures stay included.',
    'v2.flows.pkg.notesOmitted': 'without comments, history and ticket references',
    'v2.flows.pkg.none': 'Please select at least one module.',
    'v2.flows.pkg.creating': 'Creating package …',
    'v2.flows.pkg.encrypting': 'Encrypting file …',
    'v2.flows.pkg.done': 'Assessment package exported',
    'v2.flows.pkg.doneVault': 'Encrypted file and key file exported',
    'v2.flows.pkg.noCrypto':
      'The encrypted file could not be created: your browser does not provide the required encryption.',
    'v2.flows.pkg.failed': 'The assessment export could not be completed.',
    'v2.flows.pkg.module.basis': 'Basic data',
    'v2.flows.pkg.module.basisBody':
      'System name, system type, phase, user group, responsibility, identifiers, description and certifications.',
    'v2.flows.pkg.module.versioning': 'Versioning',
    'v2.flows.pkg.module.versioningBody': 'Document version, version history and change log.',
    'v2.flows.pkg.module.threats': 'Threats and catalogs',
    'v2.flows.pkg.module.threatsBody':
      'Threat catalog used, custom threats, ratings, justifications and linked measures, with the decisions on residual risks, the release and the reviews.',
    'v2.flows.pkg.module.summary': 'Results',
    'v2.flows.pkg.module.summaryBody':
      'Key figures, risk distribution, highest risks and measures overview, derived from the threats.',
    'v2.flows.pkg.module.compare': 'Comparison',
    'v2.flows.pkg.module.compareBody':
      'Loaded comparison baseline and comparison results, if available.',
    'v2.flows.pkg.module.euAiAct': 'EU AI Act Check',
    'v2.flows.pkg.module.euAiActBody':
      'Answers, classification, obligations check, result and the question catalog used.',
    'v2.flows.pkg.module.gdpr': 'GDPR Check',
    'v2.flows.pkg.module.gdprBody':
      'Answers, comments, progress per section, assessment, risk, notes and recommended actions.',
    'v2.flows.pkg.module.measures': 'Measures',
    'v2.flows.pkg.module.measuresBody':
      'Measures register: status, owners, deadlines, links, risk acceptance and evidence of effectiveness.',
    'v2.flows.pkg.dialogTitle': 'Export assessment package',
    'v2.flows.pkg.dialogSub': 'Name: {name}',
    'v2.flows.wf.label': 'Working file',
    'v2.flows.wf.saveNow': 'Save now',
    'v2.flows.wf.info': 'Note',
    'v2.flows.wf.renew': 'Renew access',
    'v2.flows.wf.connected': '{f}, connected',
    'v2.flows.wf.saving': '{f}, saving …',
    'v2.flows.wf.saved': '{f}, saved',
    'v2.flows.wf.access': '{f}, access required',
    'v2.flows.wf.failed': '{f}, not saved, try “Save now” again',
    'v2.flows.wf.tooLarge': '{f}, not saved, too large',
    'v2.flows.wf.changed': '{f}, different state in the file',
    'v2.flows.wf.choose': 'Choose location',
    'v2.flows.wf.newVault': 'Create new encrypted file',
    'v2.flows.wf.saveTitle': 'Save working file',
    'v2.flows.wf.saveEncTitle': 'Create encrypted working file',
    'v2.flows.wf.infoTitle': 'Working file: use and limits',
    'v2.flows.wf.ok': 'Understood',
    'v2.flows.wf.cardParallel': 'Do not edit at the same time',
    'v2.flows.wf.cardParallelBody':
      'Please do not edit the same working file on two devices at the same time. riskfant does not merge two states: if both devices changed something, you have to choose one state. Drive synchronization can also create conflict copies.',
    'v2.flows.wf.cardLocal': 'Local writing, external synchronization',
    'v2.flows.wf.cardLocalBody':
      'riskfant writes locally to the selected file. Synchronization and drive provisioning are handled by the user’s environment.',
    'v2.flows.wf.cardBrowser': 'Browser support',
    'v2.flows.wf.browser':
      'Direct working files require the File System Access API and IndexedDB and are supported in current desktop versions of Chrome and Edge. In Firefox and Safari, the core application can be used, but not this file access.',
    'v2.flows.wf.vaultCard': 'Encrypted file',
    'v2.flows.wf.vaultCardBody':
      'The assessment content is written to the file in encrypted form. The key file is kept separately; the application remembers the file access and the key on this device so that continuous saving works.',
    'v2.flows.wf.openCard': 'Open file',
    'v2.flows.wf.openCardBody':
      'This working file is openly readable. When creating it, you can choose an encrypted working file instead; it needs the matching key file when opened.',
    'v2.flows.wf.foot':
      'Browser storage remains the working context during active editing; the selected file is the portable file for handover and resuming work.',
    'v2.flows.wf.footVault':
      'While editing, you work in the browser; the encrypted file is your protected file for handover and continuing work.',
    'v2.flows.wf.permission':
      'Without write access, riskfant cannot save to the file continuously. Choose the file again and allow editing in the browser dialog.',
    'v2.flows.wf.keyDownload':
      'The key file is also downloaded. Keep it separate from the encrypted file.',
    'v2.flows.wf.stateUnlinked': 'not linked',
    'v2.flows.wf.sectionTitle': 'Working file and continuous saving',
    'v2.flows.wf.autosaveHint':
      'With a linked file, the application writes the complete state to the file about {seconds} seconds after each change.',
    'v2.flows.wf.staleTitle': 'The working file is not being updated.',
    'v2.flows.wf.staleAccess':
      'The browser needs your permission to read “{f}” and keep writing to it. If you have continued on another device in the meantime, riskfant then takes over that newer state. Your entries are saved in this browser.',
    'v2.flows.wf.staleFailed':
      '“{f}” could not be written. Your entries are saved in this browser.',
    'v2.flows.wf.kept':
      'The working file “{f}” stays unchanged. Its link to this assessment is removed.',
    'v2.flows.wf.staleSlow':
      '“{f}” is still being written, which is taking unusually long. Check whether the drive is available. Your entries are saved in this browser.',
    'v2.flows.wf.adopted': 'Newer state taken over from “{f}”.',
    'v2.flows.wf.changedTitle': 'The working file holds a different state.',
    'v2.flows.wf.changedBody':
      '“{f}” was changed outside this browser, most recently on {d}. Until you decide, riskfant does not write to the file. Your entries are saved in this browser.',
    'v2.flows.wf.changedBodyUndated':
      '“{f}” was changed outside this browser. Until you decide, riskfant does not write to the file. Your entries are saved in this browser.',
    'v2.flows.wf.openFound': 'Open the state of the file',
    'v2.flows.wf.replaceFile': 'Overwrite file',
    'v2.flows.wf.replaceTitle': 'Overwrite working file?',
    'v2.flows.wf.replaceBody':
      'The state of this browser replaces the state in “{f}”. Anything that is only in the file is lost.',
    'v2.flows.wf.unlink': 'Unlink',
    'v2.flows.wf.vaultPill': 'encrypted',
    'v2.flows.wf.leaveHint':
      'If you leave with unsaved changes, the browser asks for confirmation.',
    'v2.flows.errlog.grouped':
      'Identical messages are grouped; the “{label}” button appears in the header.',
    'v2.flows.errlog.empty':
      'No entries. The “{label}” button appears in the header only after the first logged error.',
    'v2.flows.reminder.postponed': 'Reminder postponed ({time}). {rest}',
    'v2.flows.reminder.lastBackup': 'Last full backup: {date}{file}',
    'v2.flows.reminder.showAgain': 'Show reminder again',
  },
};
