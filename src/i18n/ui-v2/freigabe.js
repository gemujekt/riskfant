// Decision and release (keys v2.freigabe.*). German and English side by side, same keys in both.
export default {
  de: {
    'v2.freigabe.title': 'Entscheidung & Freigabe',
    'v2.freigabe.intro':
      'Hohe und kritische Restrisiken brauchen eine namentliche Entscheidung mit Frist. Läuft sie ab, ist das Risiko wieder offen. Sind alle entschieden, folgt die Freigabe des Systems.',
    'v2.freigabe.tabs': 'Bereiche',
    'v2.freigabe.tab.risks': 'Restrisiken',
    'v2.freigabe.tab.release': 'Freigabe',
    'v2.freigabe.tab.progress': '{decided} von {total}',

    // Navigation
    'v2.freigabe.nav.progress': '{decided} von {total} entschieden',
    'v2.freigabe.nav.afterRating': 'Nach der Bewertung',
    'v2.freigabe.nav.releaseOpen': 'Freigabe offen',
    'v2.freigabe.nav.released': 'Freigegeben, fällig am {date}',
    'v2.freigabe.nav.conditional': 'Mit Auflagen, fällig am {date}',
    'v2.freigabe.nav.changed': 'Stand geändert',
    'v2.freigabe.nav.due': 'Überprüfung fällig',
    'v2.freigabe.nav.evidenceEnded': 'Nachweis abgelaufen',
    'v2.freigabe.nav.barred': 'Freigabe ungültig',
    'v2.freigabe.nav.dutyOpen': 'Pflicht offen',
    'v2.freigabe.nav.decisionEnded': 'Restrisiko wieder offen',
    'v2.freigabe.nav.refused': 'Nicht freigegeben',

    // State of a decision
    'v2.freigabe.state.open': 'Entscheidung offen',
    'v2.freigabe.state.superseded': 'Bewertung geändert, erneut entscheiden',
    'v2.freigabe.state.abandoned': 'Maßnahme aufgegeben, erneut entscheiden',
    'v2.freigabe.state.expired': 'Frist abgelaufen',
    'v2.freigabe.state.accept': 'Akzeptiert bis {date}',
    'v2.freigabe.state.treat': 'Weitere Maßnahme bis {date}',
    'v2.freigabe.state.restrict': 'Begrenzung bis {date}',
    'v2.freigabe.expiredNote':
      'Die Entscheidung galt bis {date}. Bitte entscheiden Sie erneut über das Restrisiko.',
    'v2.freigabe.supersededNote':
      'Die Entscheidung galt für die Risikohöhe {from}. Das Restrisiko hat jetzt die Risikohöhe {to}.',
    'v2.freigabe.rateAgainNote':
      'Die gewählte Maßnahme ist als wirksam belegt. Bewerten Sie das Restrisiko neu.',
    'v2.freigabe.abandonedNote':
      'Die gewählte Maßnahme wird nicht weiter verfolgt oder steht nicht mehr im Register. Bitte entscheiden Sie erneut über das Restrisiko.',
    'v2.freigabe.supersededModelNote':
      'Die Entscheidung wurde mit einem anderen Risikomodell getroffen. Bitte entscheiden Sie erneut.',

    // List of risks
    'v2.freigabe.list.label': 'Restrisiken mit Entscheidung',
    'v2.freigabe.none.title': 'Kein Restrisiko ist hoch oder kritisch.',
    'v2.freigabe.none.soFar': 'Bisher ist kein Restrisiko hoch oder kritisch.',
    'v2.freigabe.none.unrated': 'Noch ist kein Restrisiko bewertet.',
    'v2.freigabe.none.rated': 'Sie können direkt zur Freigabe des Systems gehen.',
    'v2.freigabe.none.open':
      'Noch sind nicht alle Bedrohungen bewertet. Sobald ein Restrisiko hoch oder kritisch ist, erscheint es hier zur Entscheidung.',
    'v2.freigabe.none.toRelease': 'Zur Freigabe',
    'v2.freigabe.none.toThreats': 'Bedrohungen bewerten',
    'v2.freigabe.unknownThreat': 'Die Bedrohung #{id} gibt es in diesem Assessment nicht.',
    'v2.freigabe.notListed':
      'Für die Bedrohung {name} ist keine Entscheidung erforderlich, weil ihr Restrisiko nicht hoch oder kritisch ist.',
    'v2.freigabe.other.title': 'Weitere Entscheidungen',
    'v2.freigabe.other.text':
      'Diese Entscheidungen bleiben erhalten. Eine Entscheidung ist hier nicht mehr erforderlich, weil das Restrisiko gesunken oder die Bedrohung nicht mehr relevant ist.',
    'v2.freigabe.allDecided': 'Alle hohen und kritischen Restrisiken sind entschieden.',

    // Basis
    'v2.freigabe.basis.title': 'Grundlage der Entscheidung',
    'v2.freigabe.basis.inherent': 'Inhärentes Risiko',
    'v2.freigabe.basis.residual': 'Restrisiko',
    'v2.freigabe.basis.score': '{values}, Risikohöhe {score}',
    'v2.freigabe.basis.measures': 'Maßnahmen',
    'v2.freigabe.basis.noMeasures': 'Keine Maßnahme verknüpft',
    'v2.freigabe.basis.planned': 'Ausgewählt, nicht im Register',
    'v2.freigabe.basis.enables': 'Begünstigt',
    'v2.freigabe.basis.enablesNone': 'Keine weitere relevante Bedrohung',
    'v2.freigabe.basis.chain': 'Wirkungskette öffnen',
    'v2.freigabe.basis.chainMore': '{n} weitere, Wirkungskette öffnen',
    'v2.freigabe.basis.justification': 'Begründung der Bewertung',
    'v2.freigabe.basis.openRating': 'Bewertung öffnen',
    'v2.freigabe.basis.unsupported':
      'Das Restrisiko stützt sich auf eine Maßnahme, die als nicht wirksam geprüft ist. Bitte bewerten Sie es neu, bevor Sie entscheiden.',

    // Evidence of a measure
    'v2.freigabe.evidence.pending': 'Noch nicht umgesetzt',
    'v2.freigabe.evidence.open': 'Wirksamkeit offen',
    'v2.freigabe.evidence.renew': 'Nachweis erneuern',
    'v2.freigabe.evidence.expired': 'Nachweis abgelaufen',
    'v2.freigabe.evidence.effective': 'Wirksam',
    'v2.freigabe.evidence.partial': 'Teilweise wirksam',
    'v2.freigabe.evidence.ineffective': 'Nicht wirksam',

    // Decision
    'v2.freigabe.decision.title': 'Entscheidung',
    'v2.freigabe.decision.choose': 'Art der Entscheidung',
    'v2.freigabe.type.accept': 'Risiko akzeptieren',
    'v2.freigabe.type.accept.text': 'Das Restrisiko wird befristet getragen.',
    'v2.freigabe.type.treat': 'Weitere Maßnahme',
    'v2.freigabe.type.treat.text': 'Das Risiko wird mit einer weiteren Maßnahme gesenkt.',
    'v2.freigabe.type.restrict': 'Einsatz begrenzen',
    'v2.freigabe.type.restrict.text': 'Eine Funktion oder ein Einsatzbereich entfällt.',
    'v2.freigabe.unproven':
      'Das Restrisiko stützt sich auf eine Maßnahme, deren Wirksamkeit noch nicht belegt ist. Halten Sie das als Auflage fest oder erfassen Sie zuerst den Nachweis.',
    'v2.freigabe.action.record': 'Entscheidung festhalten',
    'v2.freigabe.action.preview': 'Vorschau für {n} Restrisiken',
    'v2.freigabe.action.change': 'Entscheidung ändern',
    'v2.freigabe.action.again': 'Neu entscheiden',
    'v2.freigabe.action.withdraw': 'Widerrufen',
    'v2.freigabe.action.cancel': 'Abbrechen',

    // Fields
    'v2.freigabe.field.decidedBy': 'Entschieden von',
    'v2.freigabe.field.role': 'Funktion',
    'v2.freigabe.field.role.hint': 'Zum Beispiel Risikoverantwortung',
    'v2.freigabe.field.validUntil': 'Gültig bis',
    'v2.freigabe.field.validUntil.hint': 'Höchstens zwölf Monate',
    'v2.freigabe.field.dueDate': 'Umsetzung bis',
    'v2.freigabe.field.dueDate.hint': 'Bis dahin wird das Risiko getragen, höchstens zwölf Monate.',
    'v2.freigabe.field.reason': 'Begründung',
    'v2.freigabe.field.conditions': 'Auflagen',
    'v2.freigabe.field.conditions.hint': 'Zum Beispiel ein ausstehender Nachweis mit Termin',
    'v2.freigabe.field.limits': 'Was entfällt oder wird eingeschränkt?',
    'v2.freigabe.field.measure': 'Maßnahme',
    'v2.freigabe.field.measure.choose': 'Bitte wählen',
    'v2.freigabe.field.measure.hint':
      'Die Maßnahme steht danach mit Frist und Verantwortung im Maßnahmen-Register.',
    'v2.freigabe.field.owner': 'Verantwortlich für die Umsetzung',
    'v2.freigabe.field.owner.hint': 'Ohne Angabe gilt die Person, die entscheidet.',
    'v2.freigabe.field.nextReview': 'Nächste Überprüfung',
    'v2.freigabe.field.nextReview.evidence.end': 'Der erste Nachweis endet am {date}.',
    'v2.freigabe.field.nextReview.evidence.later':
      'Der erste Nachweis endet schon am {date}. Danach ist die Freigabe fällig, auch wenn dieser Termin später liegt.',
    'v2.freigabe.field.nextReview.decision.end': 'Die erste Entscheidung endet am {date}.',
    'v2.freigabe.field.nextReview.decision.later':
      'Die erste Entscheidung endet schon am {date}. Danach ist die Freigabe fällig, auch wenn dieser Termin später liegt.',
    'v2.freigabe.field.nextReview.hint': 'Vorschlag: in sechs Monaten',
    'v2.freigabe.measures.catalogue': 'Aus dem Bedrohungskatalog',
    'v2.freigabe.measures.own': 'Aus der eigenen Bedrohung',
    'v2.freigabe.measures.profile': 'Aus dem Portfolio-Profil',
    'v2.freigabe.measures.linked': 'Im Register, mit dieser Bedrohung verknüpft',
    'v2.freigabe.measures.register': 'Im Register, für andere Bedrohungen',
    'v2.freigabe.measures.none':
      'Für diese Bedrohung ist keine weitere Maßnahme verfügbar. Legen Sie im Maßnahmen-Register eine eigene an, dann steht sie hier zur Auswahl.',
    'v2.freigabe.measures.openRegister': 'Maßnahmen-Register öffnen',

    // Errors
    'v2.freigabe.error.summary': 'Bitte prüfen Sie die markierten Angaben.',
    'v2.freigabe.error.type': 'Bitte wählen Sie eine Entscheidung, die nach den Voraussetzungen möglich ist.',
    'v2.freigabe.error.decidedBy': 'Bitte nennen Sie die Person, die entscheidet.',
    'v2.freigabe.error.reason': 'Bitte begründen Sie, warum das Risiko getragen wird.',
    'v2.freigabe.error.limits': 'Bitte beschreiben Sie, was entfällt oder eingeschränkt wird.',
    'v2.freigabe.error.measure': 'Bitte wählen Sie eine Maßnahme.',
    'v2.freigabe.error.conditions': 'Bitte nennen Sie die Auflagen.',
    'v2.freigabe.error.refusal': 'Bitte begründen Sie, warum das System nicht freigegeben wird.',
    'v2.freigabe.error.date': 'Bitte geben Sie ein Datum an.',
    'v2.freigabe.error.past': 'Das Datum muss in der Zukunft liegen.',
    'v2.freigabe.error.tooLong':
      'Eine Entscheidung gilt höchstens zwölf Monate, also bis {date}. Danach ist neu zu entscheiden.',

    // Several risks
    'v2.freigabe.several.title': 'Auch für weitere Restrisiken festhalten',
    'v2.freigabe.several.text':
      'Dieselbe Entscheidung gilt dann für alle ausgewählten Restrisiken. Vor dem Festhalten sehen Sie eine Vorschau.',
    'v2.freigabe.several.textTreat':
      'Die Maßnahme wird mit allen ausgewählten Bedrohungen verknüpft. Vor dem Festhalten sehen Sie eine Vorschau.',
    'v2.freigabe.several.all': 'Alle offenen auswählen',
    'v2.freigabe.several.nothing': 'Auswahl aufheben',
    'v2.freigabe.preview.title': 'Vorschau der Entscheidung',
    'v2.freigabe.preview.sub': 'Die Entscheidung wird für jedes Restrisiko einzeln festgehalten.',
    'v2.freigabe.preview.col.threat': 'Bedrohung',
    'v2.freigabe.preview.col.residual': 'Restrisiko',
    'v2.freigabe.preview.col.now': 'Bisher',
    'v2.freigabe.preview.replaces': 'Bestehende Entscheidungen werden ersetzt und bleiben im Verlauf.',
    'v2.freigabe.preview.drafts': 'Begonnene Eingaben zu {threats} werden verworfen.',
    'v2.freigabe.draft.changed': 'Die Bewertung hat sich seit diesen Eingaben geändert.',
    'v2.freigabe.draft.score': '{name}: Risikohöhe bisher {from}, jetzt {to}',
    'v2.freigabe.draft.model': '{name}: jetzt mit einem anderen Risikomodell bewertet',
    'v2.freigabe.draft.check':
      'Prüfen Sie, ob die Eingaben weiter zutreffen, bevor Sie die Entscheidung festhalten.',
    'v2.freigabe.draft.keep': 'Eingaben beibehalten',
    'v2.freigabe.draft.discard': 'Eingaben verwerfen',
    'v2.freigabe.preview.record': 'Für {n} Restrisiken festhalten',

    // Messages
    'v2.freigabe.toast.recorded': 'Entscheidung festgehalten.',
    'v2.freigabe.toast.recordedNext':
      'Entscheidung festgehalten. Das nächste offene Restrisiko ist ausgewählt.',
    'v2.freigabe.toast.recordedMany': 'Entscheidung für {n} Restrisiken festgehalten.',
    'v2.freigabe.toast.measureKept':
      'Die Entscheidung ist zurückgenommen. Die Maßnahme bleibt im Register, weil sie seither bearbeitet wurde.',
    'v2.freigabe.toast.withdrawn': 'Entscheidung widerrufen.',
    'v2.freigabe.toast.withdrawnMeasure':
      'Entscheidung widerrufen. Die Maßnahme bleibt im Maßnahmen-Register.',
    'v2.freigabe.toast.released': 'Entscheidung über das System festgehalten.',
    'v2.freigabe.toast.notStored':
      'Die Entscheidung konnte nicht gespeichert werden. Bitte prüfen Sie Ihre Angaben.',
    'v2.freigabe.toast.download': 'Freigabevermerk exportiert.',

    // History
    'v2.freigabe.history.title': 'Frühere Entscheidungen',
    'v2.freigabe.history.replaced': 'Ersetzt am {date}',
    'v2.freigabe.history.withdrawn': 'Widerrufen am {date}',
    'v2.freigabe.history.catalogue': 'Beendet am {date} durch einen neuen Bedrohungskatalog',
    'v2.freigabe.history.by': 'Entschieden am {date} von {name}',
    'v2.freigabe.history.score': 'Risikohöhe {score}',
    'v2.freigabe.history.release': 'Frühere Entscheidungen über das System',
    'v2.freigabe.measureGone': 'Die Maßnahme ist nicht mehr im Register.',

    // Release
    'v2.freigabe.checks.title': 'Voraussetzungen',
    'v2.freigabe.check.met': 'erfüllt',
    'v2.freigabe.check.open': 'offen',
    'v2.freigabe.check.system': 'Die Pflichtangaben der Systeminfo sind vollständig',
    'v2.freigabe.check.basis': 'Abgesenkte Restrisiken stützen sich auf umgesetzte Maßnahmen',
    'v2.freigabe.check.threats': 'Alle Bedrohungen sind entschieden und bewertet',
    'v2.freigabe.check.decisions': 'Hohe und kritische Restrisiken sind entschieden',
    'v2.freigabe.check.reductions': 'Kein Restrisiko stützt sich auf eine unwirksame Maßnahme',
    'v2.freigabe.check.evidence': 'Maßnahmen bei hohen Restrisiken sind als wirksam belegt',
    'v2.freigabe.check.euAiAct':
      'Der EU-KI-VO-Check ist abgeschlossen und keine geltende Pflicht ist offen',
    'v2.freigabe.check.gdpr': 'Der DSGVO-Check ist abgeschlossen und seine Nachweise liegen vor',
    'v2.freigabe.check.gdprFindings': 'Der DSGVO-Check nennt keine Lücke hoher Priorität',
    'v2.freigabe.check.review': 'Keine Überprüfung nach einer Änderung ist offen',
    'v2.freigabe.rest.system': 'Angaben fehlen',
    'v2.freigabe.rest.basis': '{n} von {total} ohne umgesetzte Maßnahme',
    'v2.freigabe.rest.threats': '{n} offen',
    'v2.freigabe.rest.decisions': '{n} offen',
    'v2.freigabe.rest.reductions': '{n} betroffen',
    'v2.freigabe.rest.evidence': '{n} von {total} ohne wirksamen Nachweis',
    'v2.freigabe.rest.prohibited': 'Verbotene Praxis',
    'v2.freigabe.rest.euAiAct.duties': 'geltende Pflicht offen',
    'v2.freigabe.rest.gdpr.evidence': 'Nachweise offen',
    'v2.freigabe.rest.gdpr.dpia': 'DSFA-Prüfung offen',
    'v2.freigabe.rest.gdprFindings': '{n} Lücken hoher Priorität',
    'v2.freigabe.rest.gdprFindingsOne': '{n} Lücke hoher Priorität',
    'v2.freigabe.rest.review': '{n} Punkte offen',
    'v2.freigabe.rest.reviewOne': '{n} Punkt offen',
    'v2.freigabe.way.system': 'Systeminfo öffnen',
    'v2.freigabe.way.basis': 'Bewertung öffnen',
    'v2.freigabe.way.threats': 'Bedrohungen öffnen',
    'v2.freigabe.way.decisions': 'Restrisiko öffnen',
    'v2.freigabe.way.reductions': 'Bewertung öffnen',
    'v2.freigabe.way.evidence': 'Maßnahme öffnen',
    'v2.freigabe.way.euAiAct': 'Einstufung öffnen',
    'v2.freigabe.way.euAiActDuties': 'Pflichten öffnen',
    'v2.freigabe.way.gdpr': 'DSGVO-Check öffnen',
    'v2.freigabe.way.gdprFindings': 'Empfehlungen öffnen',
    'v2.freigabe.way.review': 'Überprüfung öffnen',
    'v2.freigabe.release.title': 'Entscheidung über das System',
    'v2.freigabe.release.help':
      'Der Vermerk hält fest, wer wann über den Einsatz entschieden hat. Er ist keine Unterschrift.',
    'v2.freigabe.release.scope': 'Er gilt für den Stand, der jetzt vorliegt.',
    'v2.freigabe.release.blocked':
      'Eine Freigabe ist möglich, sobald die Voraussetzungen erfüllt sind.',
    'v2.freigabe.release.conditionalOnly':
      'Nicht alle Voraussetzungen sind erfüllt. Eine Freigabe ist mit Auflagen möglich.',
    'v2.freigabe.release.released': 'Freigegeben',
    'v2.freigabe.release.conditional': 'Mit Auflagen freigegeben',
    'v2.freigabe.release.refused': 'Nicht freigegeben',
    'v2.freigabe.release.changed': 'Stand geändert',
    'v2.freigabe.release.due': 'Überprüfung fällig',
    'v2.freigabe.choose.released': 'Freigeben',
    'v2.freigabe.choose.released.text': 'Einsatz wie beschrieben',
    'v2.freigabe.choose.conditional': 'Mit Auflagen freigeben',
    'v2.freigabe.choose.conditional.text': 'Einsatz unter Bedingungen',
    'v2.freigabe.choose.refused': 'Nicht freigeben',
    'v2.freigabe.choose.refused.text': 'Kein Einsatz in diesem Stand',
    'v2.freigabe.release.changedText':
      'Diese Entscheidung gilt für einen früheren Stand. Seitdem haben sich Systemprofil, Bewertung, Nachweise, Entscheidungen oder Prüfungen geändert.',
    'v2.freigabe.release.changedAreas':
      'Diese Entscheidung gilt für einen früheren Stand. Seitdem geändert: {areas}.',
    'v2.freigabe.release.barred': 'Freigabe ungültig',
    'v2.freigabe.release.barredText':
      'Das System ist im EU-KI-VO-Check inzwischen als verbotene Praxis eingestuft. Diese Freigabe gilt nicht mehr. Möglich ist nur, die Ablehnung festzuhalten.',
    'v2.freigabe.release.refuse': 'Ablehnung festhalten',
    'v2.freigabe.area.system': 'Systemprofil',
    'v2.freigabe.area.ratings': 'Bewertung der Bedrohungen',
    'v2.freigabe.area.euAiAct': 'EU-KI-VO-Check',
    'v2.freigabe.area.gdpr': 'DSGVO-Check',
    'v2.freigabe.area.decisions': 'Entscheidungen zu Restrisiken',
    'v2.freigabe.area.measures': 'Umsetzung der Maßnahmen',
    'v2.freigabe.area.evidence': 'Nachweise',
    'v2.freigabe.area.review': 'laufende Überprüfung',
    'v2.freigabe.release.dueText':
      'Die Überprüfung war für den {date} vorgesehen. Bitte entscheiden Sie erneut über das System.',
    'v2.freigabe.release.decisionEnded':
      'Seit dieser Entscheidung ist mindestens ein hohes oder kritisches Restrisiko wieder offen.',
    'v2.freigabe.release.conditionsMet':
      'Was bei dieser Entscheidung fehlte, ist jetzt erfüllt. Prüfen Sie Ihre Auflagen. Eine Freigabe ohne Auflagen ist jetzt möglich.',
    'v2.freigabe.release.evidenceEnded':
      'Seit dieser Entscheidung ist mindestens ein Nachweis abgelaufen. Erneuern Sie den Nachweis oder geben Sie das System mit Auflagen frei.',
    'v2.freigabe.release.dutyOpen':
      'Eine Pflicht der EU-KI-Verordnung gilt bereits und ist nicht erfüllt. Diese Freigabe setzt voraus, dass keine solche Pflicht offen ist.',
    'v2.freigabe.release.renew': 'Freigabe erneuern',

    // Release note
    'v2.freigabe.note.title': 'Freigabevermerk',
    'v2.freigabe.note.file': 'Freigabevermerk',
    'v2.freigabe.note.view': 'Vermerk ansehen',
    'v2.freigabe.note.html': 'Als HTML herunterladen',
    'v2.freigabe.note.text': 'Als Text herunterladen',
    'v2.freigabe.note.decision': 'Entscheidung',
    'v2.freigabe.note.decidedAt': 'Entschieden am',
    'v2.freigabe.note.version': 'Bewertungsstand',
    'v2.freigabe.note.versionAt': '{version}, Stand {at}',
    'v2.freigabe.note.model': 'Risikomodell',
    'v2.freigabe.note.catalogue': 'Bedrohungskatalog',
    'v2.freigabe.note.catalogueAt': 'Stand {date}',
    'v2.freigabe.note.changed':
      'Die Bewertung hat sich seit dieser Entscheidung geändert. Die Angaben zeigen den Stand vom Tag der Entscheidung.',
    'v2.freigabe.note.due': 'Die nächste Überprüfung war für den {date} vorgesehen.',
    'v2.freigabe.note.lapsed': 'Seit dieser Entscheidung ist eine Voraussetzung der Freigabe entfallen.',
    'v2.freigabe.note.decisions': 'Entscheidungen über hohe und kritische Restrisiken',
    'v2.freigabe.note.noDecisions': 'Es lag keine Entscheidung über ein hohes oder kritisches Restrisiko vor.',
    'v2.freigabe.note.col.threat': 'Bedrohung',
    'v2.freigabe.note.col.residual': 'Restrisiko',
    'v2.freigabe.note.col.decision': 'Entscheidung',
    'v2.freigabe.note.col.decidedBy': 'Entschieden von',
    'v2.freigabe.note.col.reason': 'Begründung',
    'v2.freigabe.note.col.condition': 'Voraussetzung',
    'v2.freigabe.note.col.state': 'Stand',
    'v2.freigabe.note.noSignature': 'Dieser Vermerk hält eine Entscheidung fest. Er ist keine Unterschrift.',
    'v2.freigabe.note.created': 'Erstellt am {date} mit {app}.',

    // Results of the AI risk check
    'v2.freigabe.results.decided': '{n} Restrisiken sind hoch oder kritisch. Alle sind entschieden.',
    'v2.freigabe.results.decidedOne': '{n} Restrisiko ist hoch oder kritisch. Es ist entschieden.',
    'v2.freigabe.results.next':
      'Nächster Schritt: Restrisiken befristet akzeptieren, mit einer weiteren Maßnahme senken oder den Einsatz begrenzen.',
    'v2.freigabe.results.progress': '{decided} von {total} sind entschieden.',
    'v2.freigabe.results.decide': 'Zur Entscheidung',
    'v2.freigabe.results.filter': 'In der Liste zeigen',

    // Detail of a threat
    'v2.freigabe.threat.label': 'Entscheidung über das Restrisiko',
    'v2.freigabe.threat.decide': 'Entscheiden',
    'v2.freigabe.threat.open': 'Entscheidung öffnen',
  },
  en: {
    'v2.freigabe.title': 'Decision & release',
    'v2.freigabe.intro':
      'High and critical residual risks need a named decision with an end date. Once it has passed, the risk is open again. When all of them are decided, the release of the system follows.',
    'v2.freigabe.tabs': 'Areas',
    'v2.freigabe.tab.risks': 'Residual risks',
    'v2.freigabe.tab.release': 'Release',
    'v2.freigabe.tab.progress': '{decided} of {total}',

    // Navigation
    'v2.freigabe.nav.progress': '{decided} of {total} decided',
    'v2.freigabe.nav.afterRating': 'After the assessment',
    'v2.freigabe.nav.releaseOpen': 'Release open',
    'v2.freigabe.nav.released': 'Released, due on {date}',
    'v2.freigabe.nav.conditional': 'With conditions, due on {date}',
    'v2.freigabe.nav.changed': 'Assessment changed',
    'v2.freigabe.nav.due': 'Review due',
    'v2.freigabe.nav.evidenceEnded': 'Evidence expired',
    'v2.freigabe.nav.barred': 'Release void',
    'v2.freigabe.nav.dutyOpen': 'Obligation open',
    'v2.freigabe.nav.decisionEnded': 'Residual risk open again',
    'v2.freigabe.nav.refused': 'Not released',

    // State of a decision
    'v2.freigabe.state.open': 'Decision open',
    'v2.freigabe.state.superseded': 'Rating changed, decide again',
    'v2.freigabe.state.abandoned': 'Measure given up, decide again',
    'v2.freigabe.state.expired': 'End date passed',
    'v2.freigabe.state.accept': 'Accepted until {date}',
    'v2.freigabe.state.treat': 'Further measure by {date}',
    'v2.freigabe.state.restrict': 'Restriction by {date}',
    'v2.freigabe.expiredNote':
      'The decision was valid until {date}. Please decide on the residual risk again.',
    'v2.freigabe.supersededNote':
      'The decision was made for risk value {from}. The residual risk now has risk value {to}.',
    'v2.freigabe.rateAgainNote':
      'The chosen measure is proven effective. Rate the residual risk again.',
    'v2.freigabe.abandonedNote':
      'The chosen measure is no longer pursued or no longer in the register. Please decide on the residual risk again.',
    'v2.freigabe.supersededModelNote':
      'The decision was made with another risk model. Please decide again.',

    // List of risks
    'v2.freigabe.list.label': 'Residual risks with decision',
    'v2.freigabe.none.title': 'No residual risk is high or critical.',
    'v2.freigabe.none.soFar': 'No residual risk is high or critical so far.',
    'v2.freigabe.none.unrated': 'No residual risk is rated yet.',
    'v2.freigabe.none.rated': 'You can go straight to the release of the system.',
    'v2.freigabe.none.open':
      'Not all threats are assessed yet. As soon as a residual risk is high or critical, it appears here for a decision.',
    'v2.freigabe.none.toRelease': 'Go to release',
    'v2.freigabe.none.toThreats': 'Assess threats',
    'v2.freigabe.unknownThreat': 'Threat #{id} does not exist in this assessment.',
    'v2.freigabe.notListed':
      'The threat {name} needs no decision because its residual risk is not high or critical.',
    'v2.freigabe.other.title': 'Other decisions',
    'v2.freigabe.other.text':
      'These decisions are kept. They are no longer required because the residual risk is lower now or the threat is no longer relevant.',
    'v2.freigabe.allDecided': 'All high and critical residual risks are decided.',

    // Basis
    'v2.freigabe.basis.title': 'Basis of the decision',
    'v2.freigabe.basis.inherent': 'Inherent risk',
    'v2.freigabe.basis.residual': 'Residual risk',
    'v2.freigabe.basis.score': '{values}, risk value {score}',
    'v2.freigabe.basis.measures': 'Measures',
    'v2.freigabe.basis.noMeasures': 'No measure linked',
    'v2.freigabe.basis.planned': 'Selected, not in the register',
    'v2.freigabe.basis.enables': 'Enables',
    'v2.freigabe.basis.enablesNone': 'No other relevant threat',
    'v2.freigabe.basis.chain': 'Open threat chain',
    'v2.freigabe.basis.chainMore': '{n} more, open threat chain',
    'v2.freigabe.basis.justification': 'Justification of the rating',
    'v2.freigabe.basis.openRating': 'Open rating',
    'v2.freigabe.basis.unsupported':
      'The residual risk rests on a measure that was checked as not effective. Please rate it again before you decide.',

    // Evidence of a measure
    'v2.freigabe.evidence.pending': 'Not implemented yet',
    'v2.freigabe.evidence.open': 'Effectiveness not verified',
    'v2.freigabe.evidence.renew': 'Renew evidence',
    'v2.freigabe.evidence.expired': 'Evidence expired',
    'v2.freigabe.evidence.effective': 'Effective',
    'v2.freigabe.evidence.partial': 'Partly effective',
    'v2.freigabe.evidence.ineffective': 'Ineffective',

    // Decision
    'v2.freigabe.decision.title': 'Decision',
    'v2.freigabe.decision.choose': 'Kind of decision',
    'v2.freigabe.type.accept': 'Accept risk',
    'v2.freigabe.type.accept.text': 'The residual risk is carried for a limited time.',
    'v2.freigabe.type.treat': 'Further measure',
    'v2.freigabe.type.treat.text': 'A further measure lowers the risk.',
    'v2.freigabe.type.restrict': 'Restrict use',
    'v2.freigabe.type.restrict.text': 'A function or an area of use is dropped.',
    'v2.freigabe.unproven':
      'The residual risk rests on a measure whose effectiveness is not proven yet. Record this as a condition or record the evidence first.',
    'v2.freigabe.action.record': 'Record decision',
    'v2.freigabe.action.preview': 'Preview for {n} residual risks',
    'v2.freigabe.action.change': 'Change decision',
    'v2.freigabe.action.again': 'Decide again',
    'v2.freigabe.action.withdraw': 'Withdraw',
    'v2.freigabe.action.cancel': 'Cancel',

    // Fields
    'v2.freigabe.field.decidedBy': 'Decided by',
    'v2.freigabe.field.role': 'Role',
    'v2.freigabe.field.role.hint': 'For example risk owner',
    'v2.freigabe.field.validUntil': 'Valid until',
    'v2.freigabe.field.validUntil.hint': 'Twelve months at most',
    'v2.freigabe.field.dueDate': 'Implementation by',
    'v2.freigabe.field.dueDate.hint': 'The risk is carried until then, twelve months at most.',
    'v2.freigabe.field.reason': 'Justification',
    'v2.freigabe.field.conditions': 'Conditions',
    'v2.freigabe.field.conditions.hint': 'For example outstanding evidence with a date',
    'v2.freigabe.field.limits': 'What is dropped or restricted?',
    'v2.freigabe.field.measure': 'Measure',
    'v2.freigabe.field.measure.choose': 'Please choose',
    'v2.freigabe.field.measure.hint':
      'The measure is then in the measures register with due date and owner.',
    'v2.freigabe.field.owner': 'Responsible for implementation',
    'v2.freigabe.field.owner.hint': 'Without an entry, the person who decides is responsible.',
    'v2.freigabe.field.nextReview': 'Next review',
    'v2.freigabe.field.nextReview.evidence.end': 'The first evidence ends on {date}.',
    'v2.freigabe.field.nextReview.evidence.later':
      'The first evidence already ends on {date}. After that, the release is due even if this date is later.',
    'v2.freigabe.field.nextReview.decision.end': 'The first decision ends on {date}.',
    'v2.freigabe.field.nextReview.decision.later':
      'The first decision already ends on {date}. After that, the release is due even if this date is later.',
    'v2.freigabe.field.nextReview.hint': 'Suggestion: in six months',
    'v2.freigabe.measures.catalogue': 'From the threat catalog',
    'v2.freigabe.measures.own': 'From your own threat',
    'v2.freigabe.measures.profile': 'From the portfolio profile',
    'v2.freigabe.measures.linked': 'In the register, linked to this threat',
    'v2.freigabe.measures.register': 'In the register, for other threats',
    'v2.freigabe.measures.none':
      'No further measure is available for this threat. Create one of your own in the measures register, then you can choose it here.',
    'v2.freigabe.measures.openRegister': 'Open measures register',

    // Errors
    'v2.freigabe.error.summary': 'Please check the marked entries.',
    'v2.freigabe.error.type': 'Please choose a decision that the conditions allow.',
    'v2.freigabe.error.decidedBy': 'Please name the person who decides.',
    'v2.freigabe.error.reason': 'Please explain why the risk is carried.',
    'v2.freigabe.error.limits': 'Please describe what is dropped or restricted.',
    'v2.freigabe.error.measure': 'Please choose a measure.',
    'v2.freigabe.error.conditions': 'Please name the conditions.',
    'v2.freigabe.error.refusal': 'Please explain why the system is not released.',
    'v2.freigabe.error.date': 'Please enter a date.',
    'v2.freigabe.error.past': 'The date must be in the future.',
    'v2.freigabe.error.tooLong':
      'A decision is valid for twelve months at most, that is until {date}. After that, decide again.',

    // Several risks
    'v2.freigabe.several.title': 'Record for other residual risks as well',
    'v2.freigabe.several.text':
      'The same decision then applies to all selected residual risks. You see a preview before it is recorded.',
    'v2.freigabe.several.textTreat':
      'The measure is linked to all selected threats. You see a preview before the decision is recorded.',
    'v2.freigabe.several.all': 'Select all open ones',
    'v2.freigabe.several.nothing': 'Clear selection',
    'v2.freigabe.preview.title': 'Preview of the decision',
    'v2.freigabe.preview.sub': 'The decision is recorded for each residual risk separately.',
    'v2.freigabe.preview.col.threat': 'Threat',
    'v2.freigabe.preview.col.residual': 'Residual risk',
    'v2.freigabe.preview.col.now': 'Until now',
    'v2.freigabe.preview.replaces': 'Existing decisions are replaced and stay in the history.',
    'v2.freigabe.preview.drafts': 'Input begun for {threats} is discarded.',
    'v2.freigabe.draft.changed': 'The rating has changed since these entries were made.',
    'v2.freigabe.draft.score': '{name}: risk value was {from}, now {to}',
    'v2.freigabe.draft.model': '{name}: now rated with another risk model',
    'v2.freigabe.draft.check':
      'Check whether the entries still apply before you record the decision.',
    'v2.freigabe.draft.keep': 'Keep entries',
    'v2.freigabe.draft.discard': 'Discard entries',
    'v2.freigabe.preview.record': 'Record for {n} residual risks',

    // Messages
    'v2.freigabe.toast.recorded': 'Decision recorded.',
    'v2.freigabe.toast.recordedNext': 'Decision recorded. The next open residual risk is selected.',
    'v2.freigabe.toast.recordedMany': 'Decision recorded for {n} residual risks.',
    'v2.freigabe.toast.measureKept':
      'The decision has been taken back. The measure stays in the register because it was worked on since.',
    'v2.freigabe.toast.withdrawn': 'Decision withdrawn.',
    'v2.freigabe.toast.withdrawnMeasure':
      'Decision withdrawn. The measure stays in the measures register.',
    'v2.freigabe.toast.released': 'Decision on the system recorded.',
    'v2.freigabe.toast.notStored':
      'The decision could not be saved. Please check your entries.',
    'v2.freigabe.toast.download': 'Release note exported.',

    // History
    'v2.freigabe.history.title': 'Earlier decisions',
    'v2.freigabe.history.replaced': 'Replaced on {date}',
    'v2.freigabe.history.withdrawn': 'Withdrawn on {date}',
    'v2.freigabe.history.catalogue': 'Ended on {date} by a new threat catalog',
    'v2.freigabe.history.by': 'Decided on {date} by {name}',
    'v2.freigabe.history.score': 'Risk value {score}',
    'v2.freigabe.history.release': 'Earlier decisions on the system',
    'v2.freigabe.measureGone': 'The measure is no longer in the register.',

    // Release
    'v2.freigabe.checks.title': 'Conditions for the release',
    'v2.freigabe.check.met': 'met',
    'v2.freigabe.check.open': 'open',
    'v2.freigabe.check.system': 'The required details of System info are complete',
    'v2.freigabe.check.basis': 'Lowered residual risks rest on implemented measures',
    'v2.freigabe.check.threats': 'All threats are decided and assessed',
    'v2.freigabe.check.decisions': 'High and critical residual risks are decided',
    'v2.freigabe.check.reductions': 'No residual risk rests on an ineffective measure',
    'v2.freigabe.check.evidence': 'Measures for high residual risks are proven effective',
    'v2.freigabe.check.euAiAct':
      'The EU AI Act Check is completed and no applicable obligation is open',
    'v2.freigabe.check.gdpr': 'The GDPR Check is completed and its evidence is in place',
    'v2.freigabe.check.gdprFindings': 'The GDPR Check names no gap of high priority',
    'v2.freigabe.check.review': 'No review after a change is open',
    'v2.freigabe.rest.system': 'Details missing',
    'v2.freigabe.rest.basis': '{n} of {total} without an implemented measure',
    'v2.freigabe.rest.threats': '{n} open',
    'v2.freigabe.rest.decisions': '{n} open',
    'v2.freigabe.rest.reductions': '{n} affected',
    'v2.freigabe.rest.evidence': '{n} of {total} without effective evidence',
    'v2.freigabe.rest.prohibited': 'Prohibited practice',
    'v2.freigabe.rest.euAiAct.duties': 'applicable obligation open',
    'v2.freigabe.rest.gdpr.evidence': 'Evidence open',
    'v2.freigabe.rest.gdpr.dpia': 'DPIA check open',
    'v2.freigabe.rest.gdprFindings': '{n} gaps of high priority',
    'v2.freigabe.rest.gdprFindingsOne': '{n} gap of high priority',
    'v2.freigabe.rest.review': '{n} points open',
    'v2.freigabe.rest.reviewOne': '{n} point open',
    'v2.freigabe.way.system': 'Open System info',
    'v2.freigabe.way.basis': 'Open rating',
    'v2.freigabe.way.threats': 'Open threats',
    'v2.freigabe.way.decisions': 'Open residual risk',
    'v2.freigabe.way.reductions': 'Open rating',
    'v2.freigabe.way.evidence': 'Open measure',
    'v2.freigabe.way.euAiAct': 'Open classification',
    'v2.freigabe.way.euAiActDuties': 'Open obligations',
    'v2.freigabe.way.gdpr': 'Open GDPR Check',
    'v2.freigabe.way.gdprFindings': 'Open recommendations',
    'v2.freigabe.way.review': 'Open review',
    'v2.freigabe.release.title': 'Decision on the system',
    'v2.freigabe.release.help':
      'The note records who decided on the use of the system and when. It is not a signature.',
    'v2.freigabe.release.scope': 'It applies to the assessment as it is now.',
    'v2.freigabe.release.blocked': 'A release is possible as soon as the conditions are met.',
    'v2.freigabe.release.conditionalOnly':
      'Not all conditions are met. A release with conditions is possible.',
    'v2.freigabe.release.released': 'Released',
    'v2.freigabe.release.conditional': 'Released with conditions',
    'v2.freigabe.release.refused': 'Not released',
    'v2.freigabe.release.changed': 'Assessment changed',
    'v2.freigabe.release.due': 'Review due',
    'v2.freigabe.choose.released': 'Release',
    'v2.freigabe.choose.released.text': 'Use as described',
    'v2.freigabe.choose.conditional': 'Release with conditions',
    'v2.freigabe.choose.conditional.text': 'Use under conditions',
    'v2.freigabe.choose.refused': 'Do not release',
    'v2.freigabe.choose.refused.text': 'No use in this state',
    'v2.freigabe.release.changedText':
      'This decision applies to an earlier state. System profile, ratings, evidence, decisions or checks have changed since.',
    'v2.freigabe.release.changedAreas':
      'This decision applies to an earlier state. Changed since: {areas}.',
    'v2.freigabe.release.barred': 'Release void',
    'v2.freigabe.release.barredText':
      'The EU AI Act Check now classifies the system as a prohibited practice. This release no longer applies. The only option is to record a refusal.',
    'v2.freigabe.release.refuse': 'Record refusal',
    'v2.freigabe.area.system': 'system profile',
    'v2.freigabe.area.ratings': 'ratings of the threats',
    'v2.freigabe.area.euAiAct': 'EU AI Act Check',
    'v2.freigabe.area.gdpr': 'GDPR Check',
    'v2.freigabe.area.decisions': 'decisions on residual risks',
    'v2.freigabe.area.measures': 'implementation of measures',
    'v2.freigabe.area.evidence': 'evidence',
    'v2.freigabe.area.review': 'running review',
    'v2.freigabe.release.dueText':
      'The review was planned for {date}. Please decide on the system again.',
    'v2.freigabe.release.decisionEnded':
      'Since this decision, at least one high or critical residual risk is open again.',
    'v2.freigabe.release.conditionsMet':
      'What was missing at the time of this decision is now met. Check your conditions. A release without conditions is possible now.',
    'v2.freigabe.release.evidenceEnded':
      'Since this decision, at least one piece of evidence has expired. Renew the evidence or release the system with conditions.',
    'v2.freigabe.release.dutyOpen':
      'An obligation of the EU AI Act already applies and is not met. This release requires that no such obligation is open.',
    'v2.freigabe.release.renew': 'Renew release',

    // Release note
    'v2.freigabe.note.title': 'Release note',
    'v2.freigabe.note.file': 'Release-Note',
    'v2.freigabe.note.view': 'View note',
    'v2.freigabe.note.html': 'Download as HTML',
    'v2.freigabe.note.text': 'Download as text',
    'v2.freigabe.note.decision': 'Decision',
    'v2.freigabe.note.decidedAt': 'Decided on',
    'v2.freigabe.note.version': 'Assessment version',
    'v2.freigabe.note.versionAt': '{version}, as of {at}',
    'v2.freigabe.note.model': 'Risk model',
    'v2.freigabe.note.catalogue': 'Threat catalog',
    'v2.freigabe.note.catalogueAt': 'As of {date}',
    'v2.freigabe.note.changed':
      'The assessment has changed since this decision. The details show the state on the day of the decision.',
    'v2.freigabe.note.due': 'The next review was planned for {date}.',
    'v2.freigabe.note.lapsed': 'Since this decision, a condition of the release is no longer met.',
    'v2.freigabe.note.decisions': 'Decisions on high and critical residual risks',
    'v2.freigabe.note.noDecisions': 'There was no decision on a high or critical residual risk.',
    'v2.freigabe.note.col.threat': 'Threat',
    'v2.freigabe.note.col.residual': 'Residual risk',
    'v2.freigabe.note.col.decision': 'Decision',
    'v2.freigabe.note.col.decidedBy': 'Decided by',
    'v2.freigabe.note.col.reason': 'Justification',
    'v2.freigabe.note.col.condition': 'Condition',
    'v2.freigabe.note.col.state': 'State',
    'v2.freigabe.note.noSignature': 'This note records a decision. It is not a signature.',
    'v2.freigabe.note.created': 'Created on {date} with {app}.',

    // Results of the AI risk check
    'v2.freigabe.results.decided': '{n} residual risks are high or critical. All of them are decided.',
    'v2.freigabe.results.decidedOne': '{n} residual risk is high or critical. It is decided.',
    'v2.freigabe.results.next':
      'Next step: accept residual risks for a limited time, lower them with a further measure or restrict the use.',
    'v2.freigabe.results.progress': '{decided} of {total} are decided.',
    'v2.freigabe.results.decide': 'Go to decision',
    'v2.freigabe.results.filter': 'Show in the list',

    // Detail of a threat
    'v2.freigabe.threat.label': 'Decision on the residual risk',
    'v2.freigabe.threat.decide': 'Decide',
    'v2.freigabe.threat.open': 'Open decision',
  },
};
