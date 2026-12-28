/**
 * @file i18n/ui-v2-vorschlaege.js
 * DE/EN texts of the assessment proposals (riskfant theme, new interface, module
 * src/ui-v2/modules/vorschlaege). Registered by that module at runtime; the module reaches a bundle
 * only when the riskfant theme switches the feature on (scripts/vite-plugins/ui-theme.mjs). Parity
 * and placeholders are checked by scripts/verify-i18n-completeness.mjs (RUNTIME_MODULE_I18N).
 */

const de = {
  'v2.ai.menu': 'KI-Vorschläge öffnen',
  'v2.ai.menuSub': 'Datei aus einem KI-Werkzeug prüfen und übernehmen',
  'v2.ai.menuOtherModel':
    'Nur mit dem Standardmodell. Dieses Assessment verwendet ein anderes Risikomodell.',

  'v2.ai.import.title': 'KI-Vorschläge öffnen',
  'v2.ai.import.sub':
    'Ein KI-Werkzeug hat Bewertungsvorschläge für Ihr System erstellt. Sie prüfen jeden Vorschlag selbst; erst was Sie übernehmen, gilt als bewertet.',
  'v2.ai.import.choose': 'Datei auswählen',
  'v2.ai.import.fileHint': 'Datei mit der Endung .riskfant-proposals.json',
  'v2.ai.import.reading': 'Datei wird geprüft …',
  'v2.ai.import.previewTitle': 'Inhalt der Datei',
  'v2.ai.import.system': 'System',
  'v2.ai.import.generator': 'Erstellt mit',
  'v2.ai.import.createdAt': 'Erstellt am',
  'v2.ai.import.catalog': 'Bedrohungskatalog',
  'v2.ai.import.proposals': 'Vorschläge',
  'v2.ai.import.proposalsValue': '{relevant} relevant, {notRelevant} nicht relevant',
  'v2.ai.import.profile': 'Systemprofil',
  'v2.ai.import.targetNew': 'Als neue Bewertung anlegen',
  'v2.ai.import.targetNewHint': 'Die geöffnete Bewertung bleibt unverändert.',
  'v2.ai.import.targetReplace': 'Geöffnete Bewertung ersetzen',
  'v2.ai.import.replaceHint':
    'Die geöffnete Bewertung wird ersetzt. Vorher wird sie als Projektdatei gesichert.',
  'v2.ai.import.open': 'Vorschläge öffnen',
  'v2.ai.import.done': 'Vorschläge geöffnet. Prüfen Sie sie in der Bedrohungsliste.',
  'v2.ai.import.backupFailed':
    'Die Sicherung der geöffneten Bewertung ist fehlgeschlagen. Es wurde nichts ersetzt.',

  'v2.ai.err.wrongFormat':
    'Die Datei enthält keine Bewertungsvorschläge in einem bekannten Format.',
  'v2.ai.err.tooLarge': 'Die Datei ist zu groß für Bewertungsvorschläge.',
  'v2.ai.err.read': 'Die Datei konnte nicht gelesen werden.',
  'v2.ai.err.integrity':
    'Die Prüfsumme der Datei stimmt nicht. Die Datei wurde nach dem Erstellen verändert oder ist beschädigt. Lassen Sie sie neu erstellen.',
  'v2.ai.err.schema': 'Die Datei ist unvollständig oder fehlerhaft aufgebaut.',
  'v2.ai.err.hiddenCharacter':
    'Die Datei enthält Texte mit unsichtbaren Zeichen, zum Beispiel Steuerzeichen, weiche Trennstriche, Zeichen ohne Breite oder Zeichen, die die Leserichtung wenden. Auch zusammengesetzte Emojis enthalten solche Zeichen. Ein Text mit unsichtbaren Zeichen kann anders gelesen werden, als er gespeichert ist, deshalb wird die Datei nicht angenommen. Die Einzelheiten nennen Bedrohung und Feld. Lassen Sie die Datei ohne diese Zeichen neu erstellen.',
  'v2.ai.err.unknownId':
    'Die Datei nennt Bedrohungen, Maßnahmen oder Profilangaben, die dieser Katalog nicht kennt.',
  'v2.ai.err.riskModel':
    'Diese Bewertung nutzt ein anderes Bewertungsmodell. Vorschläge passen nur zum Standardmodell.',
  'v2.ai.err.details': 'Einzelheiten',

  'v2.ai.warn.catalogVersion':
    'Die Vorschläge beziehen sich auf den Katalogstand {file}, die Anwendung nutzt {app}. Prüfen Sie die Vorschläge besonders sorgfältig.',
  'v2.ai.warn.rulesVersion':
    'Das Systemprofil wurde mit Regelstand {file} erstellt, die Anwendung nutzt {app}.',

  'v2.ai.banner.title': 'KI-Vorschläge',
  'v2.ai.banner.source': 'Erstellt mit {generator} am {date}',
  'v2.ai.banner.open': 'Offene Vorschläge: {n}',
  'v2.ai.banner.none': 'Alle Vorschläge sind entschieden.',
  'v2.ai.banner.next': 'Nächster offener Vorschlag',
  'v2.ai.banner.profileTitle': 'Vorgeschlagenes Systemprofil',
  'v2.ai.banner.profileHint':
    'Das Profil steuert, welche Bedrohungen empfohlen werden. Bestätigen Sie es zuerst.',
  'v2.ai.banner.profileAdopt': 'Profil übernehmen',
  'v2.ai.banner.profileEdit': 'Profil bearbeiten',
  'v2.ai.banner.profileAdopted': 'Systemprofil übernommen',

  'v2.ai.detail.label': 'Von KI vorgeschlagen',
  'v2.ai.detail.notYet': 'Noch nicht bewertet. Der Vorschlag gilt erst, wenn Sie ihn übernehmen.',
  'v2.ai.detail.relevant': 'Vorschlag: relevant',
  'v2.ai.detail.notRelevant': 'Vorschlag: nicht relevant',
  'v2.ai.detail.inherent': 'Ohne Maßnahmen',
  'v2.ai.detail.residual': 'Mit umgesetzten Maßnahmen',
  'v2.ai.detail.values': 'Eintrittswahrscheinlichkeit {lto}, Ausnutzbarkeit {vf}',
  'v2.ai.detail.open': 'offen',
  'v2.ai.detail.justification': 'Begründung',
  'v2.ai.detail.mitigations': 'Maßnahmen',
  'v2.ai.detail.mit.implemented': 'umgesetzt',
  'v2.ai.detail.mit.planned': 'geplant',
  'v2.ai.detail.mit.open': 'offen',
  'v2.ai.detail.mit.not-applicable': 'nicht anwendbar',
  'v2.ai.detail.evidence': 'Belege',
  'v2.ai.detail.confidence': 'Vertrauensgrad laut Werkzeug',
  'v2.ai.detail.conf.low': 'gering',
  'v2.ai.detail.conf.medium': 'mittel',
  'v2.ai.detail.conf.high': 'hoch',
  'v2.ai.detail.adopt': 'Übernehmen',
  'v2.ai.detail.edit': 'Übernehmen und ändern',
  'v2.ai.detail.discard': 'Verwerfen',
  'v2.ai.detail.adopted': 'Vorschlag übernommen',
  'v2.ai.detail.adoptedIncomplete':
    'Vorschlag übernommen. Es fehlen noch Werte, die Bewertung bleibt offen.',
  'v2.ai.detail.incomplete':
    'Der Vorschlag ist unvollständig, es fehlt: {missing}. Nach dem Übernehmen bleibt die Bewertung offen, bis Sie die fehlenden Werte ergänzen.',
  'v2.ai.detail.missing.protectionNeed': 'Schutzbedarf',
  'v2.ai.detail.missing.likelihood': 'Eintrittswahrscheinlichkeit ohne Maßnahmen',
  'v2.ai.detail.missing.exploitability': 'Ausnutzbarkeit ohne Maßnahmen',
  'v2.ai.detail.discarded': 'Vorschlag verworfen',
  'v2.ai.detail.originAdopted': 'Aus Vorschlag übernommen, unverändert',
  'v2.ai.detail.originEdited': 'Aus Vorschlag übernommen und geändert',
  'v2.ai.detail.originDiscarded': 'Vorschlag verworfen',
  'v2.ai.detail.reopen': 'Vorschlag wieder anzeigen',

  'v2.ai.detail.lockHint':
    'Bestätigen Sie zuerst das vorgeschlagene Systemprofil oben. Danach können Sie Vorschläge übernehmen oder verwerfen.',
  'v2.ai.detail.show': 'Vorschlag ansehen',
  'v2.ai.detail.outOfProfile': 'Außerhalb des Profils',
  'v2.ai.detail.outOfProfileHint':
    'Nach dem bestätigten Systemprofil ist diese Bedrohung nicht relevant. Sie können den Vorschlag trotzdem übernehmen oder verwerfen.',
  'v2.ai.detail.overwriteTitle': 'Vorhandene Bewertung ersetzen?',
  'v2.ai.detail.overwriteText':
    'Diese Bedrohung ist bereits entschieden. Der Vorschlag ersetzt Relevanz, Werte und Begründung. Werte, die er nicht nennt, sind danach offen.',
  'v2.ai.detail.overwriteConfirm': 'Ersetzen',
  'v2.ai.banner.all': 'Alle Vorschläge anzeigen',
  'v2.ai.state.proposed': 'offen',
  'v2.ai.state.adopted': 'übernommen',
  'v2.ai.state.edited': 'übernommen und geändert',
  'v2.ai.state.discarded': 'verworfen',
  'v2.ai.overview.open': 'Offene KI-Vorschläge: {n}',
  'v2.ai.overview.link': 'Vorschläge prüfen',
  'v2.ai.help.lead': 'KI-Vorschläge öffnen:',
  'v2.ai.help.text':
    'öffnet Bewertungsvorschläge, die ein KI-Werkzeug für Ihr System erstellt hat, als neue Bewertung oder als Ergänzung der geöffneten. Sie prüfen jeden Vorschlag und übernehmen, ändern oder verwerfen ihn. Erst was Sie übernehmen, gilt als bewertet.',

  'v2.ai.projectHint':
    'Diese Datei enthält Bewertungsvorschläge. Öffnen Sie sie im Projektmenü mit „KI-Vorschläge öffnen“.',

  'v2.ai.import.pasteToggle': 'Inhalt als Text einfügen',
  'v2.ai.import.pasteLabel': 'Inhalt der Vorschlagsdatei',
  'v2.ai.import.pastePlaceholder': 'Inhalt der Datei hier einfügen',
  'v2.ai.import.pasteCheck': 'Text prüfen',
  'v2.ai.import.pastedText': 'Eingefügter Text',
  'v2.ai.import.droppedText': 'Abgelegter Text',
  'v2.ai.import.targetMerge': 'In die geöffnete Bewertung ergänzen',
  'v2.ai.import.targetMergeHint':
    'Bestehende Bewertungen bleiben gültig. Neue Vorschläge stehen daneben, bis Sie sie übernehmen.',
  'v2.ai.import.add': 'Vorschläge ergänzen',
  'v2.ai.import.merged': 'Vorschläge ergänzt. Bestehende Bewertungen sind unverändert.',

  'v2.ai.merge.effectTitle': 'Wirkung in der geöffneten Bewertung',
  'v2.ai.merge.new': 'Neue Vorschläge',
  'v2.ai.merge.replacesOpen': 'Ersetzen einen offenen Vorschlag',
  'v2.ai.merge.besideAssessment': 'Betreffen eine bestehende Bewertung',
  'v2.ai.merge.reopensDiscarded': 'Öffnen einen verworfenen Vorschlag mit neuem Inhalt wieder',
  'v2.ai.merge.unchanged': 'Bereits vorhanden',
  'v2.ai.merge.besideHint':
    'Bestehende Bewertungen werden nicht überschrieben. Der neue Vorschlag wird an der Bedrohung neben der Bewertung gezeigt.',
  'v2.ai.merge.blockedCatalog':
    'Ergänzen ist nicht möglich. Die Vorschläge beziehen sich auf den Katalogstand {file}, die geöffnete Bewertung nutzt {app}. Lassen Sie die Vorschläge mit dem aktuellen Katalog neu erstellen.',
  'v2.ai.merge.blockedNothing':
    'Alle Vorschläge dieser Datei sind in der geöffneten Bewertung bereits vorhanden. Es gibt nichts zu ergänzen.',
  'v2.ai.merge.systemOther':
    'Die Datei wurde für ein anderes System erstellt: „{file}“. Geöffnet ist „{open}“.',
  'v2.ai.merge.systemUnknown':
    'Die geöffnete Bewertung „{open}“ stammt nicht aus einer Vorschlagsdatei. Die Datei nennt das System „{file}“.',
  'v2.ai.merge.profileDiffers':
    'Das Systemprofil der Datei weicht vom Profil der geöffneten Bewertung ab: {axes}. Das Profil der Bewertung bleibt unverändert.',
  'v2.ai.merge.confirm': 'Ich bestätige, dass die Vorschläge zu dieser Bewertung gehören.',
  'v2.ai.axis.arch': 'Architektur',
  'v2.ai.axis.purpose': 'Zweck',
  'v2.ai.axis.users': 'Nutzende und Betroffene',
  'v2.ai.axis.roles': 'Rolle',
  'v2.ai.axis.phase': 'Lebenszyklusphase',

  'v2.ai.err.formatVersion':
    'Die Datei nutzt eine Formatfassung, die diese Anwendung nicht kennt. Aktualisieren Sie die Anwendung oder lassen Sie die Datei neu erstellen.',
  'v2.ai.err.empty': 'Der Text ist leer.',
  'v2.ai.err.dropMany': 'Bitte legen Sie genau eine Datei ab.',
  'v2.ai.err.dropNone': 'Abgelegt wurde weder eine Datei noch ein Text.',

  'v2.ai.evidence.repository': 'Stelle im Repository',
  'v2.ai.evidence.document': 'Dokument',
  'v2.ai.evidence.person': 'Angabe einer Person',
  'v2.ai.evidence.assumption': 'Annahme',
  'v2.ai.detail.assumptionsOnly':
    'Dieser Vorschlag beruht nur auf Annahmen. Prüfen Sie die Annahmen, bevor Sie ihn übernehmen.',
  'v2.ai.detail.besideTitle': 'Bestehende Bewertung bleibt gültig',
  'v2.ai.detail.besideHint':
    'Diese Bedrohung ist bereits bewertet. Die Bewertung gilt weiter, bis Sie den Vorschlag übernehmen. Wenn Sie ihn verwerfen, ändert sich nichts.',
  'v2.ai.detail.current': 'Bestehende Bewertung',
  'v2.ai.detail.currentRelevant': 'relevant',
  'v2.ai.detail.currentNotRelevant': 'nicht relevant',
  'v2.ai.detail.originAdoptedBatch': 'Aus Vorschlag sammelweise übernommen, unverändert',
  'v2.ai.detail.originEditedBatch': 'Aus Vorschlag sammelweise übernommen und geändert',

  'v2.ai.banner.batch': 'Mehrere übernehmen',
  'v2.ai.state.beside': 'offen, neben bestehender Bewertung',
  'v2.ai.state.batch': 'sammelweise übernommen',
  'v2.ai.list.filter': 'Anzeigen',
  'v2.ai.list.all': 'Alle Vorschläge',
  'v2.ai.list.open': 'Offen',
  'v2.ai.list.single': 'Einzeln übernommen',
  'v2.ai.list.batch': 'Sammelweise übernommen',
  'v2.ai.list.discarded': 'Verworfen',
  'v2.ai.list.empty': 'Kein Vorschlag in dieser Auswahl.',

  'v2.ai.batch.title': 'Mehrere Vorschläge übernehmen',
  'v2.ai.batch.sub':
    'Sie wählen Vorschläge aus, sehen die Begründungen durch und bestätigen die Übernahme. Erst danach gelten sie als bewertet.',
  'v2.ai.batch.step.select': 'Auswahl',
  'v2.ai.batch.step.review': 'Durchsicht',
  'v2.ai.batch.selectHint':
    'Zu Beginn ist nichts ausgewählt. Wählen Sie einzelne Vorschläge oder nutzen Sie die Vorauswahl.',
  'v2.ai.batch.kindLabel': 'Art',
  'v2.ai.batch.kind.any': 'Alle',
  'v2.ai.batch.kind.notRelevant': 'Nicht relevant',
  'v2.ai.batch.kind.relevant': 'Relevant',
  'v2.ai.batch.confLabel': 'Vertrauensgrad laut Werkzeug',
  'v2.ai.batch.conf.any': 'Alle',
  'v2.ai.batch.conf.high': 'Hoch',
  'v2.ai.batch.conf.mediumUp': 'Mittel und hoch',
  'v2.ai.batch.withReplacing': 'Auch Vorschläge, die eine bestehende Bewertung ersetzen',
  'v2.ai.batch.preselect': 'Passende auswählen',
  'v2.ai.batch.clear': 'Auswahl aufheben',
  'v2.ai.batch.count': 'Ausgewählt: {n}',
  'v2.ai.batch.relevant': 'relevant',
  'v2.ai.batch.notRelevant': 'nicht relevant',
  'v2.ai.batch.confidence': 'Vertrauensgrad',
  'v2.ai.batch.replaces': 'ersetzt bestehende Bewertung',
  'v2.ai.batch.incomplete': 'unvollständig',
  'v2.ai.batch.assumptionsOnly': 'nur Annahmen',
  'v2.ai.batch.toReview': 'Weiter zur Durchsicht',
  'v2.ai.batch.back': 'Zurück zur Auswahl',
  'v2.ai.batch.reviewHint': 'Lesen Sie die Begründungen. Die Bestätigung steht am Ende der Liste.',
  'v2.ai.batch.groupReplacing': 'Ersetzen eine bestehende Bewertung',
  'v2.ai.batch.groupNew': 'Neue Bewertungen',
  'v2.ai.batch.replacesHint':
    'Diese Bedrohung ist bereits bewertet. Der Vorschlag ersetzt Relevanz, Werte und Begründung. Werte, die er nicht nennt, sind danach offen.',
  'v2.ai.batch.confirm':
    'Ich habe die Begründungen durchgesehen und übernehme die ausgewählten Vorschläge als Bewertung.',
  'v2.ai.batch.confirmReplace': 'Ich ersetze damit bestehende Bewertungen. Anzahl: {n}',
  'v2.ai.batch.adopt': 'Ausgewählte übernehmen',
  'v2.ai.batch.done': 'Vorschläge sammelweise übernommen: {n}',
  'v2.ai.batch.doneIncomplete':
    'Vorschläge sammelweise übernommen: {n}. Bei einigen fehlen noch Werte, diese Bewertungen bleiben offen.',

  'v2.ai.held.title': 'Nicht angezeigte Vorschläge',
  'v2.ai.held.text':
    'Gespeicherte Vorschläge, die nicht zum Katalog dieser Anwendung passen oder unvollständig gespeichert sind, werden nicht angezeigt und nicht übernommen. Anzahl: {n}. Sie bleiben in der Bewertung gespeichert, bis Sie sie entfernen. Bewertungen sind davon nicht betroffen.',
  'v2.ai.held.dropped':
    'Weitere gespeicherte Einträge sind nicht lesbar und werden nicht aufbewahrt: Mit der nächsten Entscheidung zu einem Vorschlag entfallen sie. Anzahl: {n}.',
  'v2.ai.merge.unreadable':
    'In dieser Bewertung sind Vorschläge gespeichert, die diese Anwendung nicht lesen kann, zum Beispiel aus einer neueren Fassung. Sie werden nicht angezeigt. Beim Ergänzen werden sie überschrieben. „Rückgängig“ stellt sie wieder her.',
  'v2.ai.merge.unreadableConfirm':
    'Ich bestätige, dass die nicht lesbaren Vorschläge überschrieben werden.',
  'v2.ai.held.remove': 'Entfernen',
  'v2.ai.held.removeTitle': 'Nicht angezeigte Vorschläge entfernen',
  'v2.ai.held.removeText':
    'Die nicht angezeigten Vorschläge werden aus der Bewertung gelöscht. Angezeigte Vorschläge und alle Bewertungen bleiben, wie sie sind.',
  'v2.ai.guide.menu': 'MCP-Server einbinden und nutzen',
  'v2.ai.guide.menuSub': 'Anleitung: vom KI-Werkzeug zur Vorschlagsdatei',
  'v2.ai.guide.link': 'Wie entsteht diese Datei?',
  'v2.ai.guide.title': 'MCP-Server einbinden und nutzen',
  'v2.ai.guide.sub':
    'Der riskfant MCP-Server stellt KI-Werkzeugen den Bedrohungskatalog und die Bewertungsregeln bereit. Die Schritte führen von der Einbindung bis zur übernommenen Bewertung.',
  'v2.ai.guide.path': '/pfad/zu/open-core/bin/riskfant-mcp.mjs',
  'v2.ai.guide.pathFile': '/pfad/zu/{file}',
  'v2.ai.guide.server.file': 'Datei',
  'v2.ai.guide.server.source': 'Bezugsquelle',
  'v2.ai.guide.server.sourceText':
    'Releasepaket von riskfant, im selben Ordner wie diese Anwendung. Den Quelltext enthält der Ordner open-core des Repositorys.',
  'v2.ai.guide.server.version': 'Version',
  'v2.ai.guide.server.sha': 'Prüfsumme SHA-256',
  'v2.ai.guide.copy': 'Kopieren',
  'v2.ai.guide.copied': 'In die Zwischenablage kopiert.',
  'v2.ai.guide.copyFailed':
    'Kopieren war nicht möglich. Markieren Sie den Text und kopieren Sie ihn von Hand.',
  'v2.ai.guide.s1.title': 'Leistung und Grenzen des Servers',
  'v2.ai.guide.s1.text':
    'Der Server läuft auf Ihrem Rechner und wird von Ihrem KI-Werkzeug gestartet. Geeignet ist jedes Werkzeug, das das Model Context Protocol unterstützt. Alle Werkzeuge des Servers sind nur lesend und liefern bei gleicher Eingabe und gleichem Katalog dasselbe Ergebnis.',
  'v2.ai.guide.s1.doesTitle': 'Das leistet der Server',
  'v2.ai.guide.s1.does1': 'Bedrohungen, Maßnahmen und Rechtsstand aus dem Katalog liefern',
  'v2.ai.guide.s1.does2': 'Aus einem Systemprofil die empfohlenen Bedrohungen ableiten',
  'v2.ai.guide.s1.does3':
    'Bewertungsvorschläge eines KI-Werkzeugs prüfen und daraus die Vorschlagsdatei erzeugen',
  'v2.ai.guide.s1.notTitle': 'Das tut der Server nicht',
  'v2.ai.guide.s1.not1': 'Dateien schreiben oder Daten speichern',
  'v2.ai.guide.s1.not2': 'Netzverbindungen aufbauen',
  'v2.ai.guide.s1.not3': 'Bewertungswerte vergeben oder Vorschläge bestätigen',
  'v2.ai.guide.s1.rule':
    'Ein KI-Werkzeug kann Bewertungen vorbereiten. Bewertet ist erst, was eine Person in dieser Anwendung übernommen hat.',
  'v2.ai.guide.s2.title': 'Server einbinden',
  'v2.ai.guide.s2.requirement':
    'Voraussetzung ist Node.js ab Version 22.12. Der Server ist eine einzelne Datei: Sie enthält den Katalog und alle Abhängigkeiten, braucht keine Installation und baut keine Netzverbindung auf. Legen Sie die Datei an einen festen Ort und ersetzen Sie in den Einträgen den Pfad durch ihren absoluten Pfad auf Ihrem Rechner.',
  'v2.ai.guide.s2.requirementSource':
    'Voraussetzung ist Node.js ab Version 22.12 und der Ordner open-core mit installierten Abhängigkeiten (Befehl npm ci im Ordner open-core). Der Pfad zum Server ist absolut anzugeben; ersetzen Sie ihn in den Einträgen durch den Pfad auf Ihrem Rechner.',
  'v2.ai.guide.s2.verify':
    'Prüfen Sie vor dem ersten Start die Prüfsumme der Datei. Sie muss mit dem Wert oben und mit dem Eintrag in der Datei SHA256SUMS.txt des Releasepakets übereinstimmen. Weicht sie ab, starten Sie den Server nicht.',
  'v2.ai.guide.s2.verifyLabel':
    'Prüfsumme berechnen: erste Zeile macOS und Linux, zweite Zeile Windows',
  'v2.ai.guide.s2.entryMcpServers': 'Eintrag für Werkzeuge mit dem Schlüssel mcpServers',
  'v2.ai.guide.s2.entryServers': 'Eintrag für Werkzeuge mit dem Schlüssel servers',
  'v2.ai.guide.s2.where':
    'In welche Konfigurationsdatei der Eintrag gehört und welchen der beiden Schlüssel Ihr KI-Werkzeug erwartet, steht in dessen Dokumentation. Starten Sie das Werkzeug nach der Änderung neu.',
  'v2.ai.guide.s2.check':
    'Zur Kontrolle öffnen Sie im KI-Werkzeug die Werkzeugliste: Dort erscheinen die Werkzeuge des Servers. Ein schneller Test ist die Bitte „Zeig mir mit riskfant die Bedrohung T-009.“',
  'v2.ai.guide.s3.title': 'Vorschläge erstellen lassen',
  'v2.ai.guide.s3.text':
    'Das KI-Werkzeug formuliert je Bedrohung einen Vorschlag. Der Server prüft ihn gegen den Katalog und liefert die Vorschlagsdatei. Der Ablauf:',
  'v2.ai.guide.s3.flow1':
    'Systemprofil klären: Das KI-Werkzeug ruft die Fragen zum System mit den gültigen Kennungen ab (list_profile_options).',
  'v2.ai.guide.s3.flow2':
    'Bedrohungen ermitteln: Aus dem Profil ergeben sich die empfohlenen Bedrohungen, auf Wunsch mit ihren Maßnahmen (recommend_threats, get_threats).',
  'v2.ai.guide.s3.flow3':
    'Vorschläge formulieren: je Bedrohung Einschätzung, Begründung, Stand der Maßnahmen und mindestens ein Beleg. Unbekannte Werte bleiben weg.',
  'v2.ai.guide.s3.flow4':
    'Vorschlagsdatei erzeugen: Der Server prüft die Vorschläge und liefert Inhalt und Dateinamen (build_proposal_file). Das KI-Werkzeug speichert die Datei.',
  'v2.ai.guide.s3.taskLabel': 'Beispielauftrag an das KI-Werkzeug',
  'v2.ai.guide.s3.task':
    'Erstelle mit riskfant Bewertungsvorschläge für dieses System. Kläre zuerst das Systemprofil mit list_profile_options und frage nach, wenn eine Angabe fehlt. Ermittle mit recommend_threats die empfohlenen Bedrohungen und ihre Maßnahmen. Formuliere je Bedrohung einen Vorschlag mit Begründung und Belegen aus dem Repository oder aus Unterlagen. Erfinde keine Werte: Lass unbekannte Werte weg und führe Unbestätigtes als Annahme. Erzeuge die Datei mit build_proposal_file und speichere sie unter dem gelieferten Dateinamen.',
  'v2.ai.guide.s3.evidence':
    'Belege sind reiner Text: Stelle im Repository, Dokument, Angabe einer Person oder Annahme. Was nichts belegt, gehört als Annahme in die Datei und nicht als Tatsache in die Begründung. Bei der Angabe einer Person steht die Rolle, nicht der Name.',
  'v2.ai.guide.s4.title': 'Vorschlagsdatei öffnen',
  'v2.ai.guide.s4.text':
    'Die Datei trägt die Endung .riskfant-proposals.json. Sie lässt sich auswählen, in den Dialog ziehen oder als Text einfügen. Die Anwendung prüft Größe, Format, Prüfsumme und alle Kennungen gegen ihren Katalog, bevor etwas geöffnet wird. Die Vorschläge lassen sich als neue Bewertung anlegen, in die geöffnete Bewertung ergänzen oder an die Stelle der geöffneten Bewertung setzen.',
  'v2.ai.guide.s4.back':
    'Schließen Sie diese Anleitung, um im Dialog „KI-Vorschläge öffnen“ fortzufahren.',
  'v2.ai.guide.s5.title': 'Vorschläge prüfen und übernehmen',
  'v2.ai.guide.s5.profile':
    'Zuerst das vorgeschlagene Systemprofil übernehmen oder bearbeiten. Bis dahin lässt sich kein Vorschlag übernehmen oder verwerfen.',
  'v2.ai.guide.s5.single':
    'Je Bedrohung entscheiden: übernehmen, übernehmen und ändern oder verwerfen. Belege zeigen ihre Art, Annahmen sind gekennzeichnet.',
  'v2.ai.guide.s5.batch':
    'Gleichförmige Vorschläge gemeinsam übernehmen: auswählen, Begründungen durchsehen, ausdrücklich bestätigen.',
  'v2.ai.guide.s5.rule':
    'Solange ein Vorschlag offen ist, bleibt die Bedrohung unbewertet. Jede Übernahme lässt sich zurücknehmen.',
  'v2.ai.guide.more':
    'Die vollständige Anleitung mit allen Werkzeugen des Servers steht im Repository im Ordner open-core in der Datei docs/mcp.de.md.',
  'v2.ai.guide.moreSource':
    'Die vollständige Anleitung mit allen Werkzeugen des Servers liegt im Ordner open-core in der Datei docs/mcp.de.md.',
  'v2.ai.guide.help.lead': 'MCP-Server einbinden und nutzen:',
  'v2.ai.guide.help.text':
    'erklärt in Schritten, was der riskfant MCP-Server leistet, wie Sie ihn in ein KI-Werkzeug einbinden, wie Vorschläge entstehen und wie Sie sie öffnen, prüfen und übernehmen. Die Anleitung öffnet sich auch im Dialog „KI-Vorschläge öffnen“ über „Wie entsteht diese Datei?“.',
  'v2.ai.import.waysLabel': 'Vorschlagsdatei übergeben',
  'v2.ai.import.dropTile': 'Datei hier ablegen',
  'v2.ai.import.sourceLabel': 'Geprüfte Quelle',
  'v2.ai.register.title': 'Maßnahmen aus Vorschlägen',
  'v2.ai.register.text':
    'Übernommene Maßnahmen stehen im Maßnahmenplan der jeweiligen Bedrohung. Das Maßnahmen-Register führt nur Maßnahmen, die dort angelegt werden. Legen Sie sie im Register über „{action}“ an, wenn Sie Verantwortliche und Termine verfolgen wollen.',
  'v2.ai.register.go': 'Zum Maßnahmen-Register',
  'v2.ai.register.dismiss': 'Hinweis ausblenden',
};

const en = {
  'v2.ai.menu': 'Open AI proposals',
  'v2.ai.menuSub': 'Check and adopt a file from an AI tool',
  'v2.ai.menuOtherModel':
    'Only with the standard model. This assessment uses another risk model.',

  'v2.ai.import.title': 'Open AI proposals',
  'v2.ai.import.sub':
    'An AI tool drafted assessment proposals for your system. You check each proposal yourself; only what you adopt counts as assessed.',
  'v2.ai.import.choose': 'Choose file',
  'v2.ai.import.fileHint': 'File ending in .riskfant-proposals.json',
  'v2.ai.import.reading': 'Checking the file …',
  'v2.ai.import.previewTitle': 'Content of the file',
  'v2.ai.import.system': 'System',
  'v2.ai.import.generator': 'Created with',
  'v2.ai.import.createdAt': 'Created on',
  'v2.ai.import.catalog': 'Threat catalogue',
  'v2.ai.import.proposals': 'Proposals',
  'v2.ai.import.proposalsValue': '{relevant} relevant, {notRelevant} not relevant',
  'v2.ai.import.profile': 'System profile',
  'v2.ai.import.targetNew': 'Create as a new assessment',
  'v2.ai.import.targetNewHint': 'The open assessment stays unchanged.',
  'v2.ai.import.targetReplace': 'Replace the open assessment',
  'v2.ai.import.replaceHint':
    'The open assessment is replaced. It is saved as a project file first.',
  'v2.ai.import.open': 'Open proposals',
  'v2.ai.import.done': 'Proposals opened. Check them in the threat list.',
  'v2.ai.import.backupFailed': 'Saving the open assessment failed. Nothing was replaced.',

  'v2.ai.err.wrongFormat': 'The file contains no assessment proposals in a known format.',
  'v2.ai.err.tooLarge': 'The file is too large for assessment proposals.',
  'v2.ai.err.read': 'The file could not be read.',
  'v2.ai.err.integrity':
    'The checksum of the file does not match. The file was changed after it was created or is damaged. Have it created again.',
  'v2.ai.err.schema': 'The file is incomplete or not built correctly.',
  'v2.ai.err.hiddenCharacter':
    'The file contains texts with characters that are not visible, for example control characters, soft hyphens, zero-width characters or characters that turn the reading direction. Combined emojis contain such characters too. A text with characters that are not visible can read differently from what is stored, so the file is not accepted. The details name threat and field. Have the file created again without these characters.',
  'v2.ai.err.unknownId':
    'The file names threats, mitigations or profile options that this catalogue does not know.',
  'v2.ai.err.riskModel':
    'This assessment uses a different risk model. Proposals only fit the standard model.',
  'v2.ai.err.details': 'Details',

  'v2.ai.warn.catalogVersion':
    'The proposals refer to catalogue version {file}, the application uses {app}. Check the proposals with particular care.',
  'v2.ai.warn.rulesVersion':
    'The system profile was created with rules version {file}, the application uses {app}.',

  'v2.ai.banner.title': 'AI proposals',
  'v2.ai.banner.source': 'Created with {generator} on {date}',
  'v2.ai.banner.open': 'Open proposals: {n}',
  'v2.ai.banner.none': 'All proposals are decided.',
  'v2.ai.banner.next': 'Next open proposal',
  'v2.ai.banner.profileTitle': 'Proposed system profile',
  'v2.ai.banner.profileHint':
    'The profile decides which threats are recommended. Confirm it first.',
  'v2.ai.banner.profileAdopt': 'Adopt profile',
  'v2.ai.banner.profileEdit': 'Edit profile',
  'v2.ai.banner.profileAdopted': 'System profile adopted',

  'v2.ai.detail.label': 'Proposed by AI',
  'v2.ai.detail.notYet': 'Not assessed yet. The proposal only counts once you adopt it.',
  'v2.ai.detail.relevant': 'Proposal: relevant',
  'v2.ai.detail.notRelevant': 'Proposal: not relevant',
  'v2.ai.detail.inherent': 'Without mitigations',
  'v2.ai.detail.residual': 'With implemented mitigations',
  'v2.ai.detail.values': 'Likelihood {lto}, exploitability {vf}',
  'v2.ai.detail.open': 'open',
  'v2.ai.detail.justification': 'Justification',
  'v2.ai.detail.mitigations': 'Mitigations',
  'v2.ai.detail.mit.implemented': 'implemented',
  'v2.ai.detail.mit.planned': 'planned',
  'v2.ai.detail.mit.open': 'open',
  'v2.ai.detail.mit.not-applicable': 'not applicable',
  'v2.ai.detail.evidence': 'Evidence',
  'v2.ai.detail.confidence': 'Confidence stated by the tool',
  'v2.ai.detail.conf.low': 'low',
  'v2.ai.detail.conf.medium': 'medium',
  'v2.ai.detail.conf.high': 'high',
  'v2.ai.detail.adopt': 'Adopt',
  'v2.ai.detail.edit': 'Adopt and edit',
  'v2.ai.detail.discard': 'Discard',
  'v2.ai.detail.adopted': 'Proposal adopted',
  'v2.ai.detail.adoptedIncomplete':
    'Proposal adopted. Values are still missing, the assessment stays open.',
  'v2.ai.detail.incomplete':
    'The proposal is incomplete, missing: {missing}. After adopting, the assessment stays open until you add the missing values.',
  'v2.ai.detail.missing.protectionNeed': 'protection need',
  'v2.ai.detail.missing.likelihood': 'likelihood without mitigations',
  'v2.ai.detail.missing.exploitability': 'exploitability without mitigations',
  'v2.ai.detail.discarded': 'Proposal discarded',
  'v2.ai.detail.originAdopted': 'Adopted from a proposal, unchanged',
  'v2.ai.detail.originEdited': 'Adopted from a proposal and changed',
  'v2.ai.detail.originDiscarded': 'Proposal discarded',
  'v2.ai.detail.reopen': 'Show the proposal again',

  'v2.ai.detail.lockHint':
    'Confirm the proposed system profile above first. After that you can adopt or discard proposals.',
  'v2.ai.detail.show': 'View the proposal',
  'v2.ai.detail.outOfProfile': 'Outside the profile',
  'v2.ai.detail.outOfProfileHint':
    'By the confirmed system profile this threat is not relevant. You can still adopt or discard the proposal.',
  'v2.ai.detail.overwriteTitle': 'Replace the existing assessment?',
  'v2.ai.detail.overwriteText':
    'This threat is already decided. The proposal replaces relevance, values and justification. Values it does not name are open afterwards.',
  'v2.ai.detail.overwriteConfirm': 'Replace',
  'v2.ai.banner.all': 'Show all proposals',
  'v2.ai.state.proposed': 'open',
  'v2.ai.state.adopted': 'adopted',
  'v2.ai.state.edited': 'adopted and changed',
  'v2.ai.state.discarded': 'discarded',
  'v2.ai.overview.open': 'Open AI proposals: {n}',
  'v2.ai.overview.link': 'Check proposals',
  'v2.ai.help.lead': 'Open AI proposals:',
  'v2.ai.help.text':
    'opens assessment proposals that an AI tool drafted for your system, as a new assessment or added to the open one. You check each proposal and adopt, edit or discard it. Only what you adopt counts as assessed.',

  'v2.ai.projectHint':
    'This file contains assessment proposals. Open it in the project menu with “Open AI proposals”.',

  'v2.ai.import.pasteToggle': 'Paste content as text',
  'v2.ai.import.pasteLabel': 'Content of the proposal file',
  'v2.ai.import.pastePlaceholder': 'Paste the content of the file here',
  'v2.ai.import.pasteCheck': 'Check text',
  'v2.ai.import.pastedText': 'Pasted text',
  'v2.ai.import.droppedText': 'Dropped text',
  'v2.ai.import.targetMerge': 'Add to the open assessment',
  'v2.ai.import.targetMergeHint':
    'Existing assessments stay valid. New proposals stand next to them until you adopt them.',
  'v2.ai.import.add': 'Add proposals',
  'v2.ai.import.merged': 'Proposals added. Existing assessments are unchanged.',

  'v2.ai.merge.effectTitle': 'Effect on the open assessment',
  'v2.ai.merge.new': 'New proposals',
  'v2.ai.merge.replacesOpen': 'Replace an open proposal',
  'v2.ai.merge.besideAssessment': 'Concern an existing assessment',
  'v2.ai.merge.reopensDiscarded': 'Reopen a discarded proposal with new content',
  'v2.ai.merge.unchanged': 'Already there',
  'v2.ai.merge.besideHint':
    'Existing assessments are not overwritten. The new proposal is shown at the threat next to the assessment.',
  'v2.ai.merge.blockedCatalog':
    'Adding is not possible. The proposals refer to catalogue version {file}, the open assessment uses {app}. Have the proposals created again with the current catalogue.',
  'v2.ai.merge.blockedNothing':
    'All proposals of this file are already in the open assessment. There is nothing to add.',
  'v2.ai.merge.systemOther':
    'The file was created for another system: “{file}”. The open assessment is “{open}”.',
  'v2.ai.merge.systemUnknown':
    'The open assessment “{open}” does not come from a proposal file. The file names the system “{file}”.',
  'v2.ai.merge.profileDiffers':
    'The system profile of the file differs from the profile of the open assessment: {axes}. The profile of the assessment stays unchanged.',
  'v2.ai.merge.confirm': 'I confirm that the proposals belong to this assessment.',
  'v2.ai.axis.arch': 'architecture',
  'v2.ai.axis.purpose': 'purpose',
  'v2.ai.axis.users': 'users and affected persons',
  'v2.ai.axis.roles': 'role',
  'v2.ai.axis.phase': 'lifecycle phase',

  'v2.ai.err.formatVersion':
    'The file uses a format version this application does not know. Update the application or have the file created again.',
  'v2.ai.err.empty': 'The text is empty.',
  'v2.ai.err.dropMany': 'Please drop exactly one file.',
  'v2.ai.err.dropNone': 'Neither a file nor a text was dropped.',

  'v2.ai.evidence.repository': 'Repository location',
  'v2.ai.evidence.document': 'Document',
  'v2.ai.evidence.person': 'Statement of a person',
  'v2.ai.evidence.assumption': 'Assumption',
  'v2.ai.detail.assumptionsOnly':
    'This proposal rests on assumptions only. Check the assumptions before you adopt it.',
  'v2.ai.detail.besideTitle': 'The existing assessment stays valid',
  'v2.ai.detail.besideHint':
    'This threat is already assessed. The assessment stays in force until you adopt the proposal. If you discard it, nothing changes.',
  'v2.ai.detail.current': 'Existing assessment',
  'v2.ai.detail.currentRelevant': 'relevant',
  'v2.ai.detail.currentNotRelevant': 'not relevant',
  'v2.ai.detail.originAdoptedBatch': 'Adopted from a proposal together with others, unchanged',
  'v2.ai.detail.originEditedBatch': 'Adopted from a proposal together with others and changed',

  'v2.ai.banner.batch': 'Adopt several',
  'v2.ai.state.beside': 'open, next to an existing assessment',
  'v2.ai.state.batch': 'adopted together',
  'v2.ai.list.filter': 'Show',
  'v2.ai.list.all': 'All proposals',
  'v2.ai.list.open': 'Open',
  'v2.ai.list.single': 'Adopted one by one',
  'v2.ai.list.batch': 'Adopted together',
  'v2.ai.list.discarded': 'Discarded',
  'v2.ai.list.empty': 'No proposal in this selection.',

  'v2.ai.batch.title': 'Adopt several proposals',
  'v2.ai.batch.sub':
    'You select proposals, read the justifications and confirm the adoption. Only then do they count as assessed.',
  'v2.ai.batch.step.select': 'Selection',
  'v2.ai.batch.step.review': 'Review',
  'v2.ai.batch.selectHint':
    'Nothing is selected at the start. Select single proposals or use the preselection.',
  'v2.ai.batch.kindLabel': 'Kind',
  'v2.ai.batch.kind.any': 'All',
  'v2.ai.batch.kind.notRelevant': 'Not relevant',
  'v2.ai.batch.kind.relevant': 'Relevant',
  'v2.ai.batch.confLabel': 'Confidence stated by the tool',
  'v2.ai.batch.conf.any': 'All',
  'v2.ai.batch.conf.high': 'High',
  'v2.ai.batch.conf.mediumUp': 'Medium and high',
  'v2.ai.batch.withReplacing': 'Also proposals that replace an existing assessment',
  'v2.ai.batch.preselect': 'Select matching',
  'v2.ai.batch.clear': 'Clear selection',
  'v2.ai.batch.count': 'Selected: {n}',
  'v2.ai.batch.relevant': 'relevant',
  'v2.ai.batch.notRelevant': 'not relevant',
  'v2.ai.batch.confidence': 'Confidence',
  'v2.ai.batch.replaces': 'replaces an existing assessment',
  'v2.ai.batch.incomplete': 'incomplete',
  'v2.ai.batch.assumptionsOnly': 'assumptions only',
  'v2.ai.batch.toReview': 'Continue to review',
  'v2.ai.batch.back': 'Back to selection',
  'v2.ai.batch.reviewHint': 'Read the justifications. The confirmation is at the end of the list.',
  'v2.ai.batch.groupReplacing': 'Replace an existing assessment',
  'v2.ai.batch.groupNew': 'New assessments',
  'v2.ai.batch.replacesHint':
    'This threat is already assessed. The proposal replaces relevance, values and justification. Values it does not name are open afterwards.',
  'v2.ai.batch.confirm':
    'I have read the justifications and adopt the selected proposals as assessment.',
  'v2.ai.batch.confirmReplace': 'I replace existing assessments with this. Number: {n}',
  'v2.ai.batch.adopt': 'Adopt selected',
  'v2.ai.batch.done': 'Proposals adopted together: {n}',
  'v2.ai.batch.doneIncomplete':
    'Proposals adopted together: {n}. Some still lack values, these assessments stay open.',

  'v2.ai.held.title': 'Proposals that are not shown',
  'v2.ai.held.text':
    'Stored proposals that do not fit the catalogue of this application or are stored incompletely are neither shown nor adopted. Number: {n}. They stay stored in the assessment until you remove them. Assessments are not affected.',
  'v2.ai.held.dropped':
    'Further stored entries cannot be read and are not kept: they are gone with the next decision on a proposal. Number: {n}.',
  'v2.ai.merge.unreadable':
    'This assessment holds stored proposals this application cannot read, for example from a later version. They are not shown. Adding writes over them. "Undo" puts them back.',
  'v2.ai.merge.unreadableConfirm':
    'I confirm that the proposals that cannot be read are written over.',
  'v2.ai.held.remove': 'Remove',
  'v2.ai.held.removeTitle': 'Remove the proposals that are not shown',
  'v2.ai.held.removeText':
    'The proposals that are not shown are deleted from the assessment. The proposals shown and all assessments stay as they are.',
  'v2.ai.guide.menu': 'Set up and use the MCP server',
  'v2.ai.guide.menuSub': 'Guide: from the AI tool to the proposal file',
  'v2.ai.guide.link': 'How is this file created?',
  'v2.ai.guide.title': 'Set up and use the MCP server',
  'v2.ai.guide.sub':
    'The riskfant MCP server gives AI tools the threat catalogue and the assessment rules. The steps lead from the setup to the adopted assessment.',
  'v2.ai.guide.path': '/path/to/open-core/bin/riskfant-mcp.mjs',
  'v2.ai.guide.pathFile': '/path/to/{file}',
  'v2.ai.guide.server.file': 'File',
  'v2.ai.guide.server.source': 'Source',
  'v2.ai.guide.server.sourceText':
    'riskfant release package, in the same folder as this application. The source code is in the open-core folder of the repository.',
  'v2.ai.guide.server.version': 'Version',
  'v2.ai.guide.server.sha': 'SHA-256 checksum',
  'v2.ai.guide.copy': 'Copy',
  'v2.ai.guide.copied': 'Copied to the clipboard.',
  'v2.ai.guide.copyFailed': 'Copying was not possible. Select the text and copy it by hand.',
  'v2.ai.guide.s1.title': 'What the server does and does not do',
  'v2.ai.guide.s1.text':
    'The server runs on your computer and is started by your AI tool. Any tool that supports the Model Context Protocol is suitable. All tools of the server are read-only and give the same result for the same input and catalogue.',
  'v2.ai.guide.s1.doesTitle': 'What the server does',
  'v2.ai.guide.s1.does1': 'Return threats, mitigations and legal status from the catalogue',
  'v2.ai.guide.s1.does2': 'Derive the recommended threats from a system profile',
  'v2.ai.guide.s1.does3':
    'Check assessment proposals of an AI tool and build the proposal file from them',
  'v2.ai.guide.s1.notTitle': 'What the server does not do',
  'v2.ai.guide.s1.not1': 'Write files or store data',
  'v2.ai.guide.s1.not2': 'Open network connections',
  'v2.ai.guide.s1.not3': 'Assign assessment values or confirm proposals',
  'v2.ai.guide.s1.rule':
    'An AI tool can prepare assessments. Only what a person has adopted in this application is assessed.',
  'v2.ai.guide.s2.title': 'Set up the server',
  'v2.ai.guide.s2.requirement':
    'Required is Node.js from version 22.12. The server is a single file: it contains the catalogue and every dependency, needs no installation and opens no network connection. Put the file in a fixed place and replace the path in the entries with its absolute path on your computer.',
  'v2.ai.guide.s2.requirementSource':
    'Required are Node.js from version 22.12 and the open-core folder with installed dependencies (command npm ci in the open-core folder). The path to the server has to be absolute; replace it in the entries with the path on your computer.',
  'v2.ai.guide.s2.verify':
    'Check the checksum of the file before the first start. It has to match the value above and the entry in the file SHA256SUMS.txt of the release package. If it differs, do not start the server.',
  'v2.ai.guide.s2.verifyLabel':
    'Compute the checksum: first line macOS and Linux, second line Windows',
  'v2.ai.guide.s2.entryMcpServers': 'Entry for tools that use the key mcpServers',
  'v2.ai.guide.s2.entryServers': 'Entry for tools that use the key servers',
  'v2.ai.guide.s2.where':
    'The documentation of your AI tool states which configuration file takes the entry and which of the two keys it expects. Restart the tool after the change.',
  'v2.ai.guide.s2.check':
    'To check, open the tool list in the AI tool: the tools of the server appear there. A quick test is the request "Show me threat T-009 with riskfant."',
  'v2.ai.guide.s3.title': 'Have proposals drafted',
  'v2.ai.guide.s3.text':
    'The AI tool drafts one proposal per threat. The server checks it against the catalogue and returns the proposal file. The flow:',
  'v2.ai.guide.s3.flow1':
    'Clarify the system profile: the AI tool gets the questions about the system with their valid ids (list_profile_options).',
  'v2.ai.guide.s3.flow2':
    'Determine threats: the profile gives the recommended threats, on request with their mitigations (recommend_threats, get_threats).',
  'v2.ai.guide.s3.flow3':
    'Draft proposals: per threat the rating, the justification, the status of the mitigations and at least one piece of evidence. Unknown values are left out.',
  'v2.ai.guide.s3.flow4':
    'Build the proposal file: the server checks the proposals and returns content and file name (build_proposal_file). The AI tool saves the file.',
  'v2.ai.guide.s3.taskLabel': 'Sample task for the AI tool',
  'v2.ai.guide.s3.task':
    'Draft assessment proposals for this system with riskfant. First clarify the system profile with list_profile_options and ask when an answer is missing. Use recommend_threats to determine the recommended threats and their mitigations. Draft one proposal per threat with a justification and evidence from the repository or from documents. Do not invent values: leave unknown values out and record what is unconfirmed as an assumption. Build the file with build_proposal_file and save it under the file name returned.',
  'v2.ai.guide.s3.evidence':
    'Evidence is plain text: a place in the repository, a document, a statement of a person or an assumption. What nothing supports belongs in the file as an assumption, not in the justification as a fact. For a statement of a person give the role, not the name.',
  'v2.ai.guide.s4.title': 'Open the proposal file',
  'v2.ai.guide.s4.text':
    'The file ends in .riskfant-proposals.json. It can be chosen, dragged into the dialog or pasted as text. The application checks size, format, checksum and every id against its catalogue before anything opens. The proposals can be created as a new assessment, added to the open assessment or put in place of the open assessment.',
  'v2.ai.guide.s4.back': 'Close this guide to continue in the dialog "Open AI proposals".',
  'v2.ai.guide.s5.title': 'Check and adopt proposals',
  'v2.ai.guide.s5.profile':
    'First adopt or edit the proposed system profile. Until then no proposal can be adopted or discarded.',
  'v2.ai.guide.s5.single':
    'Decide per threat: adopt, adopt and edit, or discard. Evidence shows its kind, assumptions are marked.',
  'v2.ai.guide.s5.batch':
    'Adopt uniform proposals together: select them, read the justifications, confirm explicitly.',
  'v2.ai.guide.s5.rule':
    'While a proposal is open the threat stays unassessed. Every adoption can be undone.',
  'v2.ai.guide.more':
    'The complete guide with all tools of the server is in the repository, in the open-core folder in the file docs/mcp.md.',
  'v2.ai.guide.moreSource':
    'The complete guide with all tools of the server is in the open-core folder in the file docs/mcp.md.',
  'v2.ai.guide.help.lead': 'Set up and use the MCP server:',
  'v2.ai.guide.help.text':
    'explains step by step what the riskfant MCP server does, how to connect it to an AI tool, how proposals are drafted and how you open, check and adopt them. The guide also opens in the dialog "Open AI proposals" under "How is this file created?".',
  'v2.ai.import.waysLabel': 'Hand over the proposal file',
  'v2.ai.import.dropTile': 'Drop the file here',
  'v2.ai.import.sourceLabel': 'Checked source',
  'v2.ai.register.title': 'Mitigations from proposals',
  'v2.ai.register.text':
    'Adopted mitigations are in the mitigation plan of their threat. The measures register only lists measures created there. Create them in the register with “{action}” if you want to track owners and dates.',
  'v2.ai.register.go': 'Go to the measures register',
  'v2.ai.register.dismiss': 'Hide this notice',
};

export const AI_PROPOSALS_MESSAGES = Object.freeze({ de, en });
export default AI_PROPOSALS_MESSAGES;
