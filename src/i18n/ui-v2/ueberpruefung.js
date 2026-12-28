// Review after changes (keys v2.ueberpruefung.*). German and English side by side, same keys in both.
// reason.*: why a point is part of a review (src/oversight/review-rules.js). legal.*: points of the two
// legal modules, `<ref>.text` says what to check there.
export default {
  de: {
    'v2.ueberpruefung.title': 'Überprüfung',
    'v2.ueberpruefung.intro':
      'Melden Sie, was sich am System geändert hat. riskfant nennt nach festen Regeln die Bewertungen, Begründungen und Nachweise, die dadurch erneut zu prüfen sind. Risikowerte ändern sich dabei nicht von selbst.',
    'v2.ueberpruefung.nav.idle': 'Nach Änderungen',
    'v2.ueberpruefung.nav.open': '{n} Punkte offen',
    'v2.ueberpruefung.nav.openOne': '{n} Punkt offen',
    'v2.ueberpruefung.nav.ready': 'Bereit zum Abschluss',
    'v2.ueberpruefung.nav.due': 'Termin fällig',

    'v2.ueberpruefung.empty.title': 'Noch nichts zu überprüfen',
    'v2.ueberpruefung.empty.text':
      'Eine Überprüfung fragt nach, ob frühere Antworten nach einer Änderung noch stimmen. Sie wird möglich, sobald dieses Assessment erste Bewertungen enthält.',
    'v2.ueberpruefung.empty.action': 'Bedrohungen bewerten',

    'v2.ueberpruefung.kinds': 'Art der Änderung',
    'v2.ueberpruefung.kind.model': 'Modell oder Anbieter gewechselt',
    'v2.ueberpruefung.kind.model.text': 'Anderes Basismodell, neue Modellversion oder neuer Anbieter',
    'v2.ueberpruefung.kind.tool': 'Neues Werkzeug oder neue Berechtigung',
    'v2.ueberpruefung.kind.tool.text':
      'Weitere Schnittstelle, MCP-\u2060Server, Schreibzugriff oder höhere Rechte',
    'v2.ueberpruefung.kind.data': 'Neue Datenquelle',
    'v2.ueberpruefung.kind.data.text':
      'Weitere Dokumente, Datenbestände oder Protokolle im Zugriff des Systems',
    'v2.ueberpruefung.kind.architecture': 'Technischer Aufbau erweitert',
    'v2.ueberpruefung.kind.architecture.text':
      'Zum Beispiel vom einzelnen Agenten zum Multi-\u2060Agenten-\u2060System',
    'v2.ueberpruefung.kind.users': 'Neue Nutzergruppe',
    'v2.ueberpruefung.kind.users.text':
      'Andere Menschen nutzen das System oder sind davon betroffen',
    'v2.ueberpruefung.kind.purpose': 'Neuer Einsatzzweck',
    'v2.ueberpruefung.kind.purpose.text': 'Das System wird für eine weitere Aufgabe eingesetzt',
    'v2.ueberpruefung.kind.incident': 'Sicherheitsvorfall',
    'v2.ueberpruefung.kind.incident.text':
      'Ein Ereignis hat gezeigt, dass eine Bedrohung eingetreten ist',
    'v2.ueberpruefung.kind.regular': 'Regelmäßige Überprüfung',
    'v2.ueberpruefung.kind.regular.text': 'Der Termin ist erreicht, am System hat sich nichts geändert',
    'v2.ueberpruefung.kind.catalogue': 'Neuer Bedrohungskatalog',
    'v2.ueberpruefung.kind.catalogue.text':
      'Ein Update bringt neue, geänderte oder entfallene Bedrohungen',

    'v2.ueberpruefung.change.title': 'Angaben zur Änderung',
    'v2.ueberpruefung.option.architecture': 'Was kommt hinzu?',
    'v2.ueberpruefung.option.users': 'Welche Gruppe kommt hinzu?',
    'v2.ueberpruefung.option.purpose': 'Welcher Zweck kommt hinzu?',
    'v2.ueberpruefung.option.incident': 'Welche Bedrohung ist eingetreten?',
    'v2.ueberpruefung.option.choose': 'Bitte wählen',
    'v2.ueberpruefung.option.relevant': 'Relevant',
    'v2.ueberpruefung.option.other': 'Nicht relevant oder noch offen',
    'v2.ueberpruefung.option.new': 'Noch nicht im Systemprofil',
    'v2.ueberpruefung.option.known': 'Bereits im Systemprofil',
    'v2.ueberpruefung.option.missing':
      'Nach der Auswahl erscheinen hier die betroffenen Punkte.',
    'v2.ueberpruefung.date.label': 'Geändert am',
    'v2.ueberpruefung.date.required': 'Geben Sie den Tag der Änderung an, spätestens heute.',
    'v2.ueberpruefung.note.label': 'Was hat sich geändert?',
    'v2.ueberpruefung.note.hint':
      'Ein Satz genügt, zum Beispiel Name und Version. Er bleibt im Verlauf erhalten.',
    'v2.ueberpruefung.note.regular': 'Bemerkung',
    'v2.ueberpruefung.note.required': 'Beschreiben Sie die Änderung in einem Satz.',

    'v2.ueberpruefung.profile.add': 'Im Systemprofil ergänzen: {option}',
    'v2.ueberpruefung.profile.addText':
      'Die Empfehlungen zu den Bedrohungen und die Angaben in der Systeminfo folgen dem Systemprofil. Bewertungen ändern sich nicht.',
    'v2.ueberpruefung.profile.known': '„{option}“ steht bereits im Systemprofil.',
    'v2.ueberpruefung.profile.empty':
      'Das Systemprofil ist noch leer. Ohne Vergleich nennt die Vorschau alle Bedrohungen, die für „{option}“ empfohlen sind.',
    'v2.ueberpruefung.profile.open': 'Systemprofil öffnen',
    'v2.ueberpruefung.profile.missing': '„{option}“ steht noch nicht im Systemprofil.',
    'v2.ueberpruefung.profile.addNow': 'Im Systemprofil ergänzen',
    'v2.ueberpruefung.profile.added': 'Das Systemprofil ist ergänzt.',

    'v2.ueberpruefung.preview.title': 'Betroffene Punkte',
    'v2.ueberpruefung.preview.text':
      'Ausgewählte Punkte werden geprüft. Wenn Sie einen Punkt herausnehmen, halten Sie den Grund fest.',
    'v2.ueberpruefung.preview.noneRegular':
      'Kein Restrisiko ist hoch oder kritisch. Sie können die Überprüfung starten und gleich abschließen.',
    'v2.ueberpruefung.preview.none':
      'Nach den festen Regeln betrifft diese Änderung keinen beantworteten Punkt dieser Bewertung.',
    'v2.ueberpruefung.preview.start': 'Überprüfung starten',
    'v2.ueberpruefung.preview.add': 'Punkte hinzufügen',
    'v2.ueberpruefung.preview.exclude': 'Warum ist dieser Punkt nicht betroffen?',
    'v2.ueberpruefung.preview.excludeRequired': 'Geben Sie den Grund an.',
    'v2.ueberpruefung.open.threats':
      'Noch nicht vollständig bewertet und deshalb ohnehin offen: {threats}.',
    'v2.ueberpruefung.open.threatsMore':
      'Noch nicht vollständig bewertet und deshalb ohnehin offen: {threats} und {n} weitere.',
    'v2.ueberpruefung.open.action': 'Zu den Bedrohungen',
    'v2.ueberpruefung.open.module':
      'Der {module} ist noch nicht begonnen und deshalb ohnehin offen.',
    'v2.ueberpruefung.own.title': 'Eigene Bedrohungen',
    'v2.ueberpruefung.own.text':
      'Für diese Bedrohungen gibt es keine feste Zuordnung. Wählen Sie aus, was von der Änderung betroffen ist.',

    'v2.ueberpruefung.section.relevance': 'Relevanz neu entscheiden',
    'v2.ueberpruefung.section.relevance.text':
      'Diese Bedrohungen gelten bisher als nicht relevant. Prüfen Sie, ob die bisherige Begründung noch trägt.',
    'v2.ueberpruefung.section.relevance.catalogue':
      'Entscheiden Sie, ob diese Bedrohungen für das System relevant sind.',
    'v2.ueberpruefung.section.assessment': 'Bewertung prüfen',
    'v2.ueberpruefung.section.assessment.text':
      'Prüfen Sie, ob inhärentes Risiko, Restrisiko und Begründung noch zutreffen.',
    'v2.ueberpruefung.section.evidence': 'Nachweise erneuern',
    'v2.ueberpruefung.section.evidence.text':
      'Diese Maßnahmen wurden vor der Änderung geprüft. Mit dem Start gilt ihr Nachweis als zu erneuern.',
    'v2.ueberpruefung.section.legal': 'Rechtliche Prüfungen',
    'v2.ueberpruefung.section.legal.text': 'Diese Punkte klären Sie in den beiden rechtlichen Modulen.',
    'v2.ueberpruefung.section.excluded': 'Herausgenommene Punkte',

    'v2.ueberpruefung.reason.profileNew': 'Durch „{option}“ neu empfohlen.',
    'v2.ueberpruefung.reason.profileFocus': 'Für „{option}“ besonders zu prüfen.',
    'v2.ueberpruefung.reason.profileSeverity': 'Für „{option}“ kann ein Schaden schwerer ausfallen.',
    'v2.ueberpruefung.reason.profilePossible':
      'Nach dem bisherigen Systemprofil nicht relevant, mit „{option}“ nicht mehr auszuschließen.',
    'v2.ueberpruefung.reason.enabledBy':
      'Wird begünstigt durch die neu empfohlene Bedrohung {threat}.',
    'v2.ueberpruefung.reason.incident': 'Von diesem Vorfall unmittelbar betroffen.',
    'v2.ueberpruefung.reason.incidentCause': 'Kann diesen Vorfall begünstigt haben.',
    'v2.ueberpruefung.reason.incidentEffect': 'Wird durch diesen Vorfall begünstigt.',
    'v2.ueberpruefung.reason.incidentProcess':
      'Der Vorfall zeigt, ob Überwachung, Protokolle und Meldewege tragen.',
    'v2.ueberpruefung.reason.modelOrigin':
      'Ein anderes Modell wurde von anderer Stelle und mit anderen Daten trainiert.',
    'v2.ueberpruefung.reason.modelRobustness':
      'Wie gut ein Modell manipulierten Eingaben widersteht, ist von Modell zu Modell verschieden.',
    'v2.ueberpruefung.reason.modelBehaviour':
      'Inhalt, Qualität und Grenzen der Ausgaben unterscheiden sich von Modell zu Modell.',
    'v2.ueberpruefung.reason.modelTests':
      'Tests, Abnahme und Überwachung beziehen sich auf das bisherige Modell.',
    'v2.ueberpruefung.reason.modelProvider':
      'Anbieter, Betriebsort, Verträge und Nutzungsbedingungen können andere sein.',
    'v2.ueberpruefung.reason.modelPredecessor':
      'Das bisherige Modell wird abgelöst. Daten, Zugänge und Nachweise sind zu klären.',
    'v2.ueberpruefung.reason.modelImpact':
      'Die Folgenabschätzung bezieht sich auf das bisherige Modell.',
    'v2.ueberpruefung.reason.modelMemory':
      'Was ein Modell aus seinen Trainingsdaten wiedergibt, ist von Modell zu Modell verschieden.',
    'v2.ueberpruefung.reason.modelCost':
      'Preis und Verbrauch können bei einem anderen Modell höher sein.',
    'v2.ueberpruefung.reason.toolPower':
      'Zusätzliche Rechte und Funktionen vergrößern die Folgen einer falschen oder manipulierten Ausgabe.',
    'v2.ueberpruefung.reason.toolOrigin':
      'Das Werkzeug kommt als neuer Baustein hinzu. Herkunft, Anbindung und Verantwortung sind zu klären.',
    'v2.ueberpruefung.reason.toolAccess':
      'Mit dem Werkzeug entstehen neue Zugangsdaten, Schnittstellen und Wege für Daten.',
    'v2.ueberpruefung.reason.toolContent':
      'Ergebnisse des Werkzeugs gelangen als fremder Inhalt in das Modell.',
    'v2.ueberpruefung.reason.toolControl':
      'Protokolle, Tests und Freigabe decken das neue Werkzeug noch nicht ab.',
    'v2.ueberpruefung.reason.dataContent':
      'Inhalte der neuen Quelle fließen in die Antworten des Systems ein.',
    'v2.ueberpruefung.reason.dataAccess':
      'Das System kann auf mehr Daten zugreifen und mehr Daten preisgeben.',
    'v2.ueberpruefung.reason.dataRights':
      'Für die neuen Daten sind Nutzungsrechte, Zweck, Speicherung und Rechte der Betroffenen zu klären.',
    'v2.ueberpruefung.reason.dataControl':
      'Eine neue Quelle verändert das geprüfte System und braucht Test und Freigabe.',
    'v2.ueberpruefung.reason.dataTraining':
      'Dient die Quelle auch dem Training, ändert sich die Grundlage des Modells.',
    'v2.ueberpruefung.reason.archControl':
      'Entwurf, Tests und Freigabe beziehen sich auf den bisherigen Aufbau.',
    'v2.ueberpruefung.reason.archAgent':
      'Mit „{option}“ handelt das System in größerem Umfang selbstständig.',
    'v2.ueberpruefung.reason.usersScope':
      'Die Zweckbestimmung legt fest, für wen das System gedacht ist.',
    'v2.ueberpruefung.reason.usersAccess': 'Eine weitere Gruppe sieht Ausgaben und Daten des Systems.',
    'v2.ueberpruefung.reason.usersPersons':
      'Information, Fairness und Folgenabschätzung beziehen sich auf die bisherigen Personengruppen.',
    'v2.ueberpruefung.reason.purposeScope':
      'Zweckbestimmung, Einstufung, Folgenabschätzung und Freigabe beziehen sich auf den bisherigen Zweck.',
    'v2.ueberpruefung.reason.purposeTerms':
      'Nutzungsbedingungen und zulässige Datennutzung können den neuen Zweck ausschließen.',
    'v2.ueberpruefung.reason.purposeTests':
      'Tests und Qualität wurden für die bisherige Aufgabe geprüft.',
    'v2.ueberpruefung.reason.catalogueMerged':
      'Die Bedrohung {from} ist im Katalog in dieser aufgegangen. Übernehmen Sie Ihre Angaben.',
    'v2.ueberpruefung.reason.catalogueMeasure':
      'Eine übernommene Empfehlung ist im Katalog nicht mehr enthalten.',
    'v2.ueberpruefung.reason.catalogueChanged':
      'Eine übernommene Empfehlung verlangt im neuen Katalog etwas anderes. Prüfen Sie, ob ihr Status noch zutrifft.',
    'v2.ueberpruefung.reason.catalogueOpen':
      'Hier fehlt noch eine Entscheidung. Das trifft auch auf neue Bedrohungen des Katalogs zu.',
    'v2.ueberpruefung.reason.evidence': 'Stützt die Bewertung von {threat}.',
    'v2.ueberpruefung.reason.regular': 'Dieses Restrisiko ist hoch oder kritisch.',
    'v2.ueberpruefung.reason.manual': 'Von Ihnen ausgewählt.',

    'v2.ueberpruefung.legal.euAiAct.role': 'EU-KI-VO-Check: Rolle und Einstufung bestätigen',
    'v2.ueberpruefung.legal.euAiAct.role.text':
      'Prüfen Sie bei einem Hochrisiko-KI-System auch, ob eine wesentliche Veränderung vorliegt.',
    'v2.ueberpruefung.legal.euAiAct.classification': 'EU-KI-VO-Check: Einstufung neu durchlaufen',
    'v2.ueberpruefung.legal.euAiAct.classification.text':
      'Vom Einsatzzweck hängt ab, ob ein Verbot, eine Hochrisiko-Einstufung oder Transparenzpflichten gelten.',
    'v2.ueberpruefung.legal.euAiAct.transparency': 'EU-KI-VO-Check: Transparenzpflichten prüfen',
    'v2.ueberpruefung.legal.euAiAct.transparency.text':
      'Prüfen Sie, ob die neue Gruppe erfährt, dass sie es mit einem KI-System zu tun hat.',
    'v2.ueberpruefung.legal.euAiAct.incident':
      'EU-KI-VO-Check: Meldung schwerwiegender Vorfälle prüfen',
    'v2.ueberpruefung.legal.euAiAct.incident.text':
      'Für Hochrisiko-KI-Systeme sieht die EU-KI-Verordnung solche Meldungen vor, sobald diese Pflichten gelten.',
    'v2.ueberpruefung.legal.gdpr.processors':
      'DSGVO-Check: Auftragsverarbeitung und Drittlandübermittlung prüfen',
    'v2.ueberpruefung.legal.gdpr.processors.text':
      'Prüfen Sie, ob neue Empfänger personenbezogene Daten erhalten und wo sie diese verarbeiten.',
    'v2.ueberpruefung.legal.gdpr.data': 'DSGVO-Check: Datenkategorien und Rechtsgrundlage prüfen',
    'v2.ueberpruefung.legal.gdpr.data.text':
      'Prüfen Sie, welche personenbezogenen Daten hinzukommen und worauf sich ihre Verarbeitung stützt.',
    'v2.ueberpruefung.legal.gdpr.dpia':
      'DSGVO-Check: Pflicht zur Datenschutz-Folgenabschätzung prüfen',
    'v2.ueberpruefung.legal.gdpr.dpia.text':
      'Eine bestehende Folgenabschätzung ist zu überprüfen, wenn sich das Risiko der Verarbeitung ändert.',
    'v2.ueberpruefung.legal.gdpr.information': 'DSGVO-Check: Information der Betroffenen prüfen',
    'v2.ueberpruefung.legal.gdpr.information.text':
      'Prüfen Sie, ob auch die neue Gruppe über die Verarbeitung ihrer Daten informiert wird.',
    'v2.ueberpruefung.legal.gdpr.purpose': 'DSGVO-Check: Zweckbindung und Rechtsgrundlage prüfen',
    'v2.ueberpruefung.legal.gdpr.purpose.text':
      'Prüfen Sie, ob vorhandene personenbezogene Daten für den neuen Zweck verwendet werden dürfen.',
    'v2.ueberpruefung.legal.gdpr.breach': 'DSGVO-Check: Meldung einer Datenschutzverletzung prüfen',
    'v2.ueberpruefung.legal.gdpr.breach.text':
      'Eine meldepflichtige Verletzung geht unverzüglich und möglichst binnen 72 Stunden an die Aufsichtsbehörde.',

    'v2.ueberpruefung.state.gone': 'Nicht mehr vorhanden',
    'v2.ueberpruefung.state.before': 'Zu Beginn {value}',
    'v2.ueberpruefung.evidence.pending': 'Nicht umgesetzt',
    'v2.ueberpruefung.evidence.inactive': 'Nicht verfolgt',
    'v2.ueberpruefung.evidence.open': 'Wirksamkeit offen',
    'v2.ueberpruefung.evidence.renew': 'Zu erneuern',
    'v2.ueberpruefung.evidence.expired': 'Abgelaufen',
    'v2.ueberpruefung.evidence.effective': 'Als wirksam belegt',
    'v2.ueberpruefung.evidence.partial': 'Teilweise wirksam',
    'v2.ueberpruefung.evidence.ineffective': 'Nicht wirksam',
    'v2.ueberpruefung.earlier': 'Bisherige Begründung',
    'v2.ueberpruefung.earlierNone': 'Es ist keine Begründung festgehalten.',

    'v2.ueberpruefung.catalogue.title': 'Stand des Katalogs',
    'v2.ueberpruefung.catalogue.same':
      'Diese Bewertung wurde zuletzt mit dem Katalog dieser Anwendung bearbeitet, Stand {current}.',
    'v2.ueberpruefung.catalogue.changed':
      'Diese Bewertung wurde zuletzt mit dem Katalog vom {recorded} bearbeitet. Die Anwendung enthält den Katalog vom {current}.',
    'v2.ueberpruefung.catalogue.unknown':
      'Für diese Bewertung ist kein früherer Katalogstand festgehalten. Die Anwendung enthält den Katalog vom {current}.',
    'v2.ueberpruefung.catalogue.own':
      'Diese Bewertung verwendet einen eigenen Katalog. Ein Update von riskfant ändert ihn nicht. Beim Einspielen eines anderen Katalogs nennt die Anwendung die Folgen vorab.',
    'v2.ueberpruefung.catalogue.noTrace':
      'Keine Bewertung verweist auf eine entfallene Bedrohung oder Empfehlung.',
    'v2.ueberpruefung.catalogue.limits':
      'Eine Bewertung hält nur fest, mit welchem Katalog sie zuletzt bearbeitet wurde. Ob sich Texte, Empfehlungen oder Verweise einer einzelnen Bedrohung geändert haben, lässt sich daran nicht feststellen.',

    'v2.ueberpruefung.run.reported': 'Gemeldet am {date}',
    'v2.ueberpruefung.run.changed': 'Geändert am {changed}, gemeldet am {date}',
    'v2.ueberpruefung.run.progress': '{done} von {total} Punkten geprüft',
    'v2.ueberpruefung.run.none': 'Alle Punkte sind herausgenommen.',
    'v2.ueberpruefung.run.text':
      'Öffnen Sie jede Stelle, prüfen Sie Ihre Angaben und haken Sie den Punkt ab. Bis zum Abschluss ist keine Freigabe möglich.',
    'v2.ueberpruefung.run.ready':
      'Alle Punkte sind geprüft. Mit dem Abschluss geht die Überprüfung in den Verlauf.',
    'v2.ueberpruefung.run.open': 'Öffnen',
    'v2.ueberpruefung.run.openItem': '{name} öffnen',
    'v2.ueberpruefung.run.checked': 'Geprüft',
    'v2.ueberpruefung.run.checkedItem': 'Geprüft: {name}',
    'v2.ueberpruefung.run.include': 'Doch prüfen',
    'v2.ueberpruefung.run.includeItem': 'Doch prüfen: {name}',
    'v2.ueberpruefung.run.complete': 'Überprüfung abschließen',
    'v2.ueberpruefung.run.excludedReason': 'Grund: {reason}',
    'v2.ueberpruefung.run.more': 'Weitere Änderung melden',
    'v2.ueberpruefung.run.discard': 'Überprüfung verwerfen …',
    'v2.ueberpruefung.more.title': 'Weitere Änderung',
    'v2.ueberpruefung.more.text':
      'Die betroffenen Punkte kommen zur laufenden Überprüfung hinzu. Bereits geprüfte Punkte, die auch diese Änderung betrifft, sind erneut zu prüfen.',
    'v2.ueberpruefung.discard.title': 'Überprüfung verwerfen',
    'v2.ueberpruefung.discard.text':
      'Die Überprüfung endet ohne Ergebnis und steht mit Ihrer Begründung im Verlauf. Nachweise, die nur wegen dieser Überprüfung zu erneuern waren, gelten wieder. Ihre Bewertungen bleiben unverändert.',
    'v2.ueberpruefung.discard.reason': 'Begründung',
    'v2.ueberpruefung.discard.required': 'Bitte begründen Sie, warum die Überprüfung entfällt.',
    'v2.ueberpruefung.discard.confirm': 'Verwerfen',

    'v2.ueberpruefung.done.none':
      'Die letzte Überprüfung ist abgeschlossen. Für dieses System liegt keine Freigabe vor.',
    'v2.ueberpruefung.done.changed':
      'Die letzte Überprüfung ist abgeschlossen. Die Freigabe bezieht sich auf einen früheren Stand der Bewertung und ist zu erneuern.',
    'v2.ueberpruefung.done.due':
      'Die letzte Überprüfung ist abgeschlossen. Die Freigabe ist zu erneuern, weil ihr Termin erreicht oder eine ihrer Voraussetzungen entfallen ist.',
    'v2.ueberpruefung.done.valid':
      'Die Überprüfung ist abgeschlossen. Die Freigabe gilt unverändert weiter.',
    'v2.ueberpruefung.done.action': 'Zur Freigabe',

    'v2.ueberpruefung.dates.title': 'Termine',
    'v2.ueberpruefung.dates.none':
      'Termine entstehen mit der Freigabe, mit Entscheidungen und mit Nachweisen.',
    'v2.ueberpruefung.dates.release': 'Nächste Überprüfung laut Freigabe',
    'v2.ueberpruefung.dates.decision': 'Entscheidung zu {threat} läuft ab',
    'v2.ueberpruefung.dates.evidence': 'Nachweis zu „{measure}“ läuft ab',
    'v2.ueberpruefung.dates.due': 'Überschritten',
    'v2.ueberpruefung.dates.dueToday': 'Fällig',
    'v2.ueberpruefung.dates.openRelease': 'Freigabe öffnen',
    'v2.ueberpruefung.dates.openDecision': 'Entscheidung öffnen',
    'v2.ueberpruefung.dates.openEvidence': 'Nachweis öffnen',

    'v2.ueberpruefung.history.title': 'Verlauf',
    'v2.ueberpruefung.history.none': 'Abgeschlossene Überprüfungen erscheinen hier.',
    'v2.ueberpruefung.history.period': 'Gemeldet am {start}, abgeschlossen am {end}',

    'v2.ueberpruefung.history.checked': 'Geprüft',
    'v2.ueberpruefung.history.out': 'Herausgenommen',
    'v2.ueberpruefung.history.unchecked': 'Nicht geprüft',
    'v2.ueberpruefung.history.discarded': 'Verworfen',
    'v2.ueberpruefung.history.discardedPeriod': 'Gemeldet am {start}, verworfen am {end}',

    'v2.ueberpruefung.toast.started': 'Die Überprüfung ist gestartet.',
    'v2.ueberpruefung.toast.added': 'Die Punkte sind zur laufenden Überprüfung hinzugekommen.',
    'v2.ueberpruefung.toast.discarded': 'Die Überprüfung ist verworfen.',
    'v2.ueberpruefung.toast.completed': 'Die Überprüfung ist abgeschlossen.',
  },
  en: {
    'v2.ueberpruefung.title': 'Review',
    'v2.ueberpruefung.intro':
      'Report what has changed in the system. Based on fixed rules, riskfant names the ratings, justifications and evidence that need another look. Risk values never change on their own.',
    'v2.ueberpruefung.nav.idle': 'After changes',
    'v2.ueberpruefung.nav.open': '{n} points open',
    'v2.ueberpruefung.nav.openOne': '{n} point open',
    'v2.ueberpruefung.nav.ready': 'Ready to complete',
    'v2.ueberpruefung.nav.due': 'Date due',

    'v2.ueberpruefung.empty.title': 'Nothing to review yet',
    'v2.ueberpruefung.empty.text':
      'A review asks whether earlier answers still hold after a change. It becomes available once this assessment contains its first ratings.',
    'v2.ueberpruefung.empty.action': 'Assess threats',

    'v2.ueberpruefung.kinds': 'Kind of change',
    'v2.ueberpruefung.kind.model': 'Model or provider changed',
    'v2.ueberpruefung.kind.model.text': 'Different base model, new model version or new provider',
    'v2.ueberpruefung.kind.tool': 'New tool or new permission',
    'v2.ueberpruefung.kind.tool.text':
      'Another interface, MCP server, write access or higher privileges',
    'v2.ueberpruefung.kind.data': 'New data source',
    'v2.ueberpruefung.kind.data.text': 'More documents, data sets or logs the system can access',
    'v2.ueberpruefung.kind.architecture': 'Architecture extended',
    'v2.ueberpruefung.kind.architecture.text':
      'For example from a single agent to a multi-agent system',
    'v2.ueberpruefung.kind.users': 'New user group',
    'v2.ueberpruefung.kind.users.text': 'Other people use the system or are affected by it',
    'v2.ueberpruefung.kind.purpose': 'New purpose',
    'v2.ueberpruefung.kind.purpose.text': 'The system is used for another task',
    'v2.ueberpruefung.kind.incident': 'Security incident',
    'v2.ueberpruefung.kind.incident.text': 'An event has shown that a threat has occurred',
    'v2.ueberpruefung.kind.regular': 'Regular review',
    'v2.ueberpruefung.kind.regular.text': 'The date has come, nothing in the system has changed',
    'v2.ueberpruefung.kind.catalogue': 'New threat catalog',
    'v2.ueberpruefung.kind.catalogue.text': 'An update brings new, changed or removed threats',

    'v2.ueberpruefung.change.title': 'Details of the change',
    'v2.ueberpruefung.option.architecture': 'What is added?',
    'v2.ueberpruefung.option.users': 'Which group is added?',
    'v2.ueberpruefung.option.purpose': 'Which purpose is added?',
    'v2.ueberpruefung.option.incident': 'Which threat has occurred?',
    'v2.ueberpruefung.option.choose': 'Please choose',
    'v2.ueberpruefung.option.relevant': 'Relevant',
    'v2.ueberpruefung.option.other': 'Not relevant or still open',
    'v2.ueberpruefung.option.new': 'Not in the system profile yet',
    'v2.ueberpruefung.option.known': 'Already in the system profile',
    'v2.ueberpruefung.option.missing': 'The affected points appear here after your choice.',
    'v2.ueberpruefung.date.label': 'Changed on',
    'v2.ueberpruefung.date.required': 'Enter the day of the change, today at the latest.',
    'v2.ueberpruefung.note.label': 'What has changed?',
    'v2.ueberpruefung.note.hint':
      'One sentence is enough, for example name and version. It stays in the history.',
    'v2.ueberpruefung.note.regular': 'Remark',
    'v2.ueberpruefung.note.required': 'Describe the change in one sentence.',

    'v2.ueberpruefung.profile.add': 'Add to the system profile: {option}',
    'v2.ueberpruefung.profile.addText':
      'The recommendations for threats and the details in the system info follow the system profile. Ratings do not change.',
    'v2.ueberpruefung.profile.known': '“{option}” is already part of the system profile.',
    'v2.ueberpruefung.profile.empty':
      'The system profile is still empty. Without a comparison, the preview names every threat recommended for “{option}”.',
    'v2.ueberpruefung.profile.open': 'Open system profile',
    'v2.ueberpruefung.profile.missing': '“{option}” is not part of the system profile yet.',
    'v2.ueberpruefung.profile.addNow': 'Add to the system profile',
    'v2.ueberpruefung.profile.added': 'The system profile has been extended.',

    'v2.ueberpruefung.preview.title': 'Affected points',
    'v2.ueberpruefung.preview.text':
      'Selected points will be checked. If you take a point out, record the reason.',
    'v2.ueberpruefung.preview.noneRegular':
      'No residual risk is high or critical. You can start the review and complete it right away.',
    'v2.ueberpruefung.preview.none':
      'According to the fixed rules, this change does not affect any point answered in this assessment.',
    'v2.ueberpruefung.preview.start': 'Start review',
    'v2.ueberpruefung.preview.add': 'Add points',
    'v2.ueberpruefung.preview.exclude': 'Why is this point not affected?',
    'v2.ueberpruefung.preview.excludeRequired': 'Enter the reason.',
    'v2.ueberpruefung.open.threats': 'Not fully assessed yet and therefore open anyway: {threats}.',
    'v2.ueberpruefung.open.threatsMore':
      'Not fully assessed yet and therefore open anyway: {threats} and {n} more.',
    'v2.ueberpruefung.open.action': 'Go to threats',
    'v2.ueberpruefung.open.module':
      'The {module} has not been started and is therefore open anyway.',
    'v2.ueberpruefung.own.title': 'Your own threats',
    'v2.ueberpruefung.own.text':
      'There is no fixed assignment for these threats. Select what the change affects.',

    'v2.ueberpruefung.section.relevance': 'Decide relevance again',
    'v2.ueberpruefung.section.relevance.text':
      'These threats have been considered not relevant so far. Check whether the justification still holds.',
    'v2.ueberpruefung.section.relevance.catalogue':
      'Decide whether these threats are relevant for the system.',
    'v2.ueberpruefung.section.assessment': 'Check the rating',
    'v2.ueberpruefung.section.assessment.text':
      'Check whether inherent risk, residual risk and justification still apply.',
    'v2.ueberpruefung.section.evidence': 'Renew evidence',
    'v2.ueberpruefung.section.evidence.text':
      'These measures were checked before the change. Once the review starts, their evidence is due for renewal.',
    'v2.ueberpruefung.section.legal': 'Legal checks',
    'v2.ueberpruefung.section.legal.text': 'You settle these points in the two legal modules.',
    'v2.ueberpruefung.section.excluded': 'Points taken out',

    'v2.ueberpruefung.reason.profileNew': 'Newly recommended because of “{option}”.',
    'v2.ueberpruefung.reason.profileFocus': 'Needs particular attention for “{option}”.',
    'v2.ueberpruefung.reason.profileSeverity': 'Harm can be more severe for “{option}”.',
    'v2.ueberpruefung.reason.profilePossible':
      'Not relevant according to the system profile so far, no longer excluded with “{option}”.',
    'v2.ueberpruefung.reason.enabledBy': 'Made more likely by the newly recommended threat {threat}.',
    'v2.ueberpruefung.reason.incident': 'Directly affected by this incident.',
    'v2.ueberpruefung.reason.incidentCause': 'May have contributed to this incident.',
    'v2.ueberpruefung.reason.incidentEffect': 'Made more likely by this incident.',
    'v2.ueberpruefung.reason.incidentProcess':
      'The incident shows whether monitoring, logs and reporting channels work.',
    'v2.ueberpruefung.reason.modelOrigin':
      'A different model was trained by someone else and with different data.',
    'v2.ueberpruefung.reason.modelRobustness':
      'How well a model withstands manipulated input differs from model to model.',
    'v2.ueberpruefung.reason.modelBehaviour':
      'Content, quality and limits of the output differ from model to model.',
    'v2.ueberpruefung.reason.modelTests':
      'Tests, acceptance and monitoring refer to the previous model.',
    'v2.ueberpruefung.reason.modelProvider':
      'Provider, hosting location, contracts and terms of use may differ.',
    'v2.ueberpruefung.reason.modelPredecessor':
      'The previous model is being replaced. Settle its data, access and records.',
    'v2.ueberpruefung.reason.modelImpact': 'The impact assessment refers to the previous model.',
    'v2.ueberpruefung.reason.modelMemory':
      'What a model reveals of its training data differs from model to model.',
    'v2.ueberpruefung.reason.modelCost': 'Price and consumption can be higher with a different model.',
    'v2.ueberpruefung.reason.toolPower':
      'Additional permissions and functions increase the consequences of wrong or manipulated output.',
    'v2.ueberpruefung.reason.toolOrigin':
      'The tool is a new component. Settle its origin, connection and ownership.',
    'v2.ueberpruefung.reason.toolAccess':
      'The tool brings new credentials, interfaces and paths for data.',
    'v2.ueberpruefung.reason.toolContent':
      'Results of the tool reach the model as third-party content.',
    'v2.ueberpruefung.reason.toolControl':
      'Logs, tests and release do not cover the new tool yet.',
    'v2.ueberpruefung.reason.dataContent':
      'Content of the new source becomes part of the answers of the system.',
    'v2.ueberpruefung.reason.dataAccess': 'The system can access more data and disclose more data.',
    'v2.ueberpruefung.reason.dataRights':
      'Settle rights of use, purpose, storage and data subject rights for the new data.',
    'v2.ueberpruefung.reason.dataControl':
      'A new source changes the tested system and has to be tested and released.',
    'v2.ueberpruefung.reason.dataTraining':
      'If the source is also used for training, the basis of the model changes.',
    'v2.ueberpruefung.reason.archControl':
      'Design, tests and release refer to the previous architecture.',
    'v2.ueberpruefung.reason.archAgent':
      'With “{option}”, the system acts on its own to a greater extent.',
    'v2.ueberpruefung.reason.usersScope':
      'The intended purpose defines who the system is meant for.',
    'v2.ueberpruefung.reason.usersAccess': 'Another group sees output and data of the system.',
    'v2.ueberpruefung.reason.usersPersons':
      'Information, fairness and impact assessment refer to the previous groups of people.',
    'v2.ueberpruefung.reason.purposeScope':
      'Intended purpose, classification, impact assessment and release refer to the previous purpose.',
    'v2.ueberpruefung.reason.purposeTerms':
      'Terms of use and permitted use of data may rule out the new purpose.',
    'v2.ueberpruefung.reason.purposeTests': 'Tests and quality were checked for the previous task.',
    'v2.ueberpruefung.reason.catalogueMerged':
      'The catalog has merged the threat {from} into this one. Carry your entries over.',
    'v2.ueberpruefung.reason.catalogueMeasure':
      'The catalog no longer contains a recommendation you adopted.',
    'v2.ueberpruefung.reason.catalogueChanged':
      'A recommendation you adopted asks for something different in the new catalog. Check whether its status still holds.',
    'v2.ueberpruefung.reason.catalogueOpen':
      'A decision is still missing here. This also applies to new threats of the catalog.',
    'v2.ueberpruefung.reason.evidence': 'Supports the rating of {threat}.',
    'v2.ueberpruefung.reason.regular': 'This residual risk is high or critical.',
    'v2.ueberpruefung.reason.manual': 'Selected by you.',

    'v2.ueberpruefung.legal.euAiAct.role': 'EU AI Act Check: confirm role and classification',
    'v2.ueberpruefung.legal.euAiAct.role.text':
      'For a high-risk AI system, also check whether the change is a substantial modification.',
    'v2.ueberpruefung.legal.euAiAct.classification': 'EU AI Act Check: repeat the classification',
    'v2.ueberpruefung.legal.euAiAct.classification.text':
      'The purpose determines whether a prohibition, a high-risk classification or transparency obligations apply.',
    'v2.ueberpruefung.legal.euAiAct.transparency':
      'EU AI Act Check: check the transparency obligations',
    'v2.ueberpruefung.legal.euAiAct.transparency.text':
      'Check whether the new group learns that it is dealing with an AI system.',
    'v2.ueberpruefung.legal.euAiAct.incident':
      'EU AI Act Check: check the reporting of serious incidents',
    'v2.ueberpruefung.legal.euAiAct.incident.text':
      'The EU AI Act provides for such reports for high-risk AI systems as soon as these obligations apply.',
    'v2.ueberpruefung.legal.gdpr.processors':
      'GDPR Check: check processors and transfers to third countries',
    'v2.ueberpruefung.legal.gdpr.processors.text':
      'Check whether new recipients receive personal data and where they process it.',
    'v2.ueberpruefung.legal.gdpr.data': 'GDPR Check: check data categories and legal basis',
    'v2.ueberpruefung.legal.gdpr.data.text':
      'Check which personal data is added and what its processing is based on.',
    'v2.ueberpruefung.legal.gdpr.dpia':
      'GDPR Check: check the obligation for a data protection impact assessment',
    'v2.ueberpruefung.legal.gdpr.dpia.text':
      'An existing impact assessment has to be reviewed when the risk of the processing changes.',
    'v2.ueberpruefung.legal.gdpr.information':
      'GDPR Check: check the information of data subjects',
    'v2.ueberpruefung.legal.gdpr.information.text':
      'Check whether the new group is also informed about the processing of its data.',
    'v2.ueberpruefung.legal.gdpr.purpose': 'GDPR Check: check purpose limitation and legal basis',
    'v2.ueberpruefung.legal.gdpr.purpose.text':
      'Check whether existing personal data may be used for the new purpose.',
    'v2.ueberpruefung.legal.gdpr.breach': 'GDPR Check: check the notification of a data breach',
    'v2.ueberpruefung.legal.gdpr.breach.text':
      'A notifiable breach goes to the supervisory authority without undue delay and, where feasible, within 72 hours.',

    'v2.ueberpruefung.state.gone': 'No longer available',
    'v2.ueberpruefung.state.before': '{value} at the start',
    'v2.ueberpruefung.evidence.pending': 'Not implemented',
    'v2.ueberpruefung.evidence.inactive': 'Not pursued',
    'v2.ueberpruefung.evidence.open': 'Effectiveness not verified',
    'v2.ueberpruefung.evidence.renew': 'Due for renewal',
    'v2.ueberpruefung.evidence.expired': 'Expired',
    'v2.ueberpruefung.evidence.effective': 'Proven effective',
    'v2.ueberpruefung.evidence.partial': 'Partly effective',
    'v2.ueberpruefung.evidence.ineffective': 'Ineffective',
    'v2.ueberpruefung.earlier': 'Justification so far',
    'v2.ueberpruefung.earlierNone': 'No justification has been recorded.',

    'v2.ueberpruefung.catalogue.title': 'State of the catalog',
    'v2.ueberpruefung.catalogue.same':
      'This assessment was last edited with the catalog of this application, as of {current}.',
    'v2.ueberpruefung.catalogue.changed':
      'This assessment was last edited with the catalog of {recorded}. The application contains the catalog of {current}.',
    'v2.ueberpruefung.catalogue.unknown':
      'No earlier catalog state is recorded for this assessment. The application contains the catalog of {current}.',
    'v2.ueberpruefung.catalogue.own':
      'This assessment uses its own catalog. An update of riskfant does not change it. When you import another catalog, the application names the consequences beforehand.',
    'v2.ueberpruefung.catalogue.noTrace':
      'No rating refers to a removed threat or recommendation.',
    'v2.ueberpruefung.catalogue.limits':
      'An assessment only records the catalog it was last edited with. This does not show whether texts, recommendations or references of a single threat have changed.',

    'v2.ueberpruefung.run.reported': 'Reported on {date}',
    'v2.ueberpruefung.run.changed': 'Changed on {changed}, reported on {date}',
    'v2.ueberpruefung.run.progress': '{done} of {total} points checked',
    'v2.ueberpruefung.run.none': 'All points have been taken out.',
    'v2.ueberpruefung.run.text':
      'Open each place, check your entries and tick the point off. No release is possible until the review is complete.',
    'v2.ueberpruefung.run.ready':
      'All points have been checked. Completing the review moves it to the history.',
    'v2.ueberpruefung.run.open': 'Open',
    'v2.ueberpruefung.run.openItem': 'Open {name}',
    'v2.ueberpruefung.run.checked': 'Checked',
    'v2.ueberpruefung.run.checkedItem': 'Checked: {name}',
    'v2.ueberpruefung.run.include': 'Check after all',
    'v2.ueberpruefung.run.includeItem': 'Check after all: {name}',
    'v2.ueberpruefung.run.complete': 'Complete review',
    'v2.ueberpruefung.run.excludedReason': 'Reason: {reason}',
    'v2.ueberpruefung.run.more': 'Report another change',
    'v2.ueberpruefung.run.discard': 'Discard review …',
    'v2.ueberpruefung.more.title': 'Another change',
    'v2.ueberpruefung.more.text':
      'The affected points join the running review. Points you have already checked are to be checked again if this change affects them too.',
    'v2.ueberpruefung.discard.title': 'Discard review',
    'v2.ueberpruefung.discard.text':
      'The review ends without a result and is kept in the history with your reason. Evidence that was due for renewal only because of this review counts again. Your ratings stay as they are.',
    'v2.ueberpruefung.discard.reason': 'Reason',
    'v2.ueberpruefung.discard.required': 'Please state why the review is not needed.',
    'v2.ueberpruefung.discard.confirm': 'Discard',

    'v2.ueberpruefung.done.none':
      'The last review is complete. There is no release for this system.',
    'v2.ueberpruefung.done.changed':
      'The last review is complete. The release refers to an earlier state of the assessment and has to be renewed.',
    'v2.ueberpruefung.done.due':
      'The last review is complete. The release has to be renewed because its date has come or one of its conditions is no longer met.',
    'v2.ueberpruefung.done.valid':
      'The review is complete. The release remains valid without changes.',
    'v2.ueberpruefung.done.action': 'Go to release',

    'v2.ueberpruefung.dates.title': 'Dates',
    'v2.ueberpruefung.dates.none': 'Dates are set by the release, by decisions and by evidence.',
    'v2.ueberpruefung.dates.release': 'Next review according to the release',
    'v2.ueberpruefung.dates.decision': 'Decision on {threat} ends',
    'v2.ueberpruefung.dates.evidence': 'Evidence for “{measure}” ends',
    'v2.ueberpruefung.dates.due': 'Passed',
    'v2.ueberpruefung.dates.dueToday': 'Due',
    'v2.ueberpruefung.dates.openRelease': 'Open release',
    'v2.ueberpruefung.dates.openDecision': 'Open decision',
    'v2.ueberpruefung.dates.openEvidence': 'Open evidence',

    'v2.ueberpruefung.history.title': 'History',
    'v2.ueberpruefung.history.none': 'Completed reviews appear here.',
    'v2.ueberpruefung.history.period': 'Reported on {start}, completed on {end}',

    'v2.ueberpruefung.history.checked': 'Checked',
    'v2.ueberpruefung.history.out': 'Taken out',
    'v2.ueberpruefung.history.unchecked': 'Not checked',
    'v2.ueberpruefung.history.discarded': 'Discarded',
    'v2.ueberpruefung.history.discardedPeriod': 'Reported on {start}, discarded on {end}',

    'v2.ueberpruefung.toast.started': 'The review has started.',
    'v2.ueberpruefung.toast.added': 'The points were added to the running review.',
    'v2.ueberpruefung.toast.discarded': 'The review is discarded.',
    'v2.ueberpruefung.toast.completed': 'The review is complete.',
  },
};
