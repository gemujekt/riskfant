// Evidence in the measures register (keys v2.nachweise.*). German and English side by side, same keys in both.
export default {
  de: {
    'v2.nachweise.title': 'Wirksamkeit',
    'v2.nachweise.suitable': 'Geeigneter Nachweis laut Katalog: ',
    'v2.nachweise.suitableProfile': 'Geeigneter Nachweis laut Portfolio-Profil: ',
    'v2.nachweise.pending': 'Der Nachweis wird nach der Umsetzung erfasst.',
    'v2.nachweise.pendingAgain':
      'Die Maßnahme ist wieder geöffnet. Nach der Umsetzung erfassen Sie eine neue Prüfung.',
    'v2.nachweise.carried': 'Getragene Risikoabsenkung',
    'v2.nachweise.carriedNone':
      'Die verknüpften Bedrohungen haben derzeit kein niedrigeres Restrisiko.',
    'v2.nachweise.reductionRow': '#{no}: {inherent} → {residual}',

    'v2.nachweise.state.open': 'Wirksamkeit offen',
    'v2.nachweise.state.effective': 'Wirksam',
    'v2.nachweise.state.partial': 'Teilweise wirksam',
    'v2.nachweise.state.ineffective': 'Nicht wirksam',
    'v2.nachweise.state.expired': 'Nachweis abgelaufen',
    'v2.nachweise.state.renew': 'Nachweis erneuern',
    'v2.nachweise.state.pending': 'Noch nicht umgesetzt',
    'v2.nachweise.unrecorded': 'Ohne Nachweis bestätigt',

    'v2.nachweise.result.effective': 'Wirksam',
    'v2.nachweise.result.effectiveText': 'Die Maßnahme wirkt wie vorgesehen.',
    'v2.nachweise.result.partial': 'Teilweise wirksam',
    'v2.nachweise.result.partialText': 'Es bleiben Lücken.',
    'v2.nachweise.result.ineffective': 'Nicht wirksam',
    'v2.nachweise.result.ineffectiveText': 'Das Restrisiko ist neu zu bewerten.',

    'v2.nachweise.method.test': 'Test',
    'v2.nachweise.method.configuration': 'Konfiguration geprüft',
    'v2.nachweise.method.documents': 'Unterlagen geprüft',
    'v2.nachweise.method.logs': 'Protokolle ausgewertet',
    'v2.nachweise.method.interview': 'Gespräch',

    'v2.nachweise.field.result': 'Ergebnis der Prüfung',
    'v2.nachweise.field.method': 'Art der Prüfung',
    'v2.nachweise.field.checkedBy': 'Geprüft von',
    'v2.nachweise.field.checkedAt': 'Geprüft am',
    'v2.nachweise.field.months': 'Gültig für',
    'v2.nachweise.field.validUntil': 'Gültig bis',
    'v2.nachweise.field.reference': 'Fundstelle',
    'v2.nachweise.field.referencePlh': 'Adresse, Aktenzeichen oder Ablageort des Nachweises',
    'v2.nachweise.field.file': 'Datei',
    'v2.nachweise.field.note': 'Notiz (optional)',
    'v2.nachweise.field.noteLabel': 'Notiz',
    'v2.nachweise.field.check': 'Prüfung',
    'v2.nachweise.checkLine': '{method} am {date} durch {by}',
    'v2.nachweise.months': '{n} Monate',
    'v2.nachweise.validHint': 'Gültig bis {date}.',
    'v2.nachweise.validHintPast': 'Gültig bis {date}. Der Nachweis ist damit bereits abgelaufen.',

    'v2.nachweise.file.choose': 'Datei auswählen',
    'v2.nachweise.file.other': 'Andere Datei auswählen',
    'v2.nachweise.file.remove': 'Datei entfernen',
    'v2.nachweise.file.cancel': 'Berechnung abbrechen',
    'v2.nachweise.file.hint':
      'Optional. Die Datei bleibt bei Ihnen. Gespeichert werden ihr Name und ihre Prüfsumme.',
    'v2.nachweise.file.reading': 'Die Prüfsumme wird berechnet: {p} %',
    'v2.nachweise.file.check': 'Datei prüfen',
    'v2.nachweise.file.checkHint':
      'Vergleicht eine Datei von Ihrem Gerät mit der gespeicherten Prüfsumme.',
    'v2.nachweise.file.match': 'Die Datei stimmt mit der gespeicherten Prüfsumme überein.',
    'v2.nachweise.file.mismatch':
      'Die Datei stimmt nicht mit der gespeicherten Prüfsumme überein. Sie wurde geändert oder ist eine andere Datei.',
    'v2.nachweise.file.unreadable': 'Die Datei konnte nicht gelesen werden.',

    'v2.nachweise.error.summary': 'Bitte prüfen Sie die markierten Angaben.',
    'v2.nachweise.error.required': 'Diese Angabe fehlt.',
    'v2.nachweise.error.result': 'Bitte wählen Sie ein Ergebnis.',
    'v2.nachweise.error.date': 'Bitte geben Sie das Datum der Prüfung an.',
    'v2.nachweise.error.future': 'Das Datum darf nicht in der Zukunft liegen.',
    'v2.nachweise.error.outdated':
      'Seit dem {date} braucht die Maßnahme eine neue Prüfung. Das Datum darf nicht davor liegen.',
    'v2.nachweise.error.reading': 'Bitte warten Sie, bis die Prüfsumme berechnet ist.',
    'v2.nachweise.error.failed':
      'Die Datei konnte nicht gelesen werden. Wählen Sie sie erneut aus oder entfernen Sie sie.',
    'v2.nachweise.error.notStored':
      'Der Nachweis konnte nicht gespeichert werden. Der Status der Maßnahme hat sich inzwischen geändert.',

    'v2.nachweise.action.first': 'Nachweis erfassen',
    'v2.nachweise.action.again': 'Neue Prüfung erfassen',
    'v2.nachweise.action.save': 'Nachweis speichern',
    'v2.nachweise.action.clear': 'Eingaben verwerfen',
    'v2.nachweise.action.rate': 'Neu bewerten',
    'v2.nachweise.action.reset': 'Restrisiko zurücksetzen',
    'v2.nachweise.action.resetAria': 'Restrisiko von {threat} zurücksetzen',
    'v2.nachweise.action.rateAria': '{threat} neu bewerten',
    'v2.nachweise.action.resetAll': 'Alle Restrisiken zurücksetzen',

    'v2.nachweise.notice.expired':
      'Der Nachweis war bis zum {date} gültig. Die Maßnahme ist erneut zu prüfen.',
    'v2.nachweise.notice.renew':
      'Seit der Prüfung gab es eine Änderung, erfasst am {date}. Die Maßnahme ist erneut zu prüfen.',
    'v2.nachweise.notice.unrecorded':
      'Die Wirksamkeit wurde ohne Fundstelle und Gültigkeit bestätigt. Die Bestätigung bleibt gültig.',
    'v2.nachweise.notice.unsupported':
      'Das niedrigere Restrisiko stützt sich auf diese Maßnahme. Bewerten Sie es höher, wenn eine andere Maßnahme es weiter senkt, oder setzen Sie es auf das inhärente Risiko zurück.',
    'v2.nachweise.notice.others': 'Weitere wirksame Maßnahmen zu dieser Bedrohung: {n}',

    'v2.nachweise.history.title': 'Frühere Prüfungen',
    'v2.nachweise.history.entry': 'Prüfung am {date} durch {by}: {result}',
    'v2.nachweise.history.earlier':
      'Frühere Bestätigung ohne Nachweis: {method}, {by}, {date}',
    'v2.nachweise.saved.effective': 'Nachweis gespeichert. Die Wirksamkeit ist bestätigt.',
    'v2.nachweise.saved.partial': 'Prüfergebnis gespeichert. Die Maßnahme bleibt umgesetzt.',
    'v2.nachweise.saved.ineffective':
      'Prüfergebnis gespeichert. Die Maßnahme ist wieder geöffnet.',
    'v2.nachweise.reset.doneOne': 'Das Restrisiko entspricht wieder dem inhärenten Risiko.',
    'v2.nachweise.reset.done':
      'Bei {n} Bedrohungen entspricht das Restrisiko wieder dem inhärenten Risiko.',

    'v2.nachweise.sort.reduction': 'Größte Absenkung zuerst',
    'v2.nachweise.filter.label': 'Nachweis',
    'v2.nachweise.filter.all': 'Alle',
    'v2.nachweise.filter.unproven': 'Ohne gültigen Nachweis',
    'v2.nachweise.filter.open': 'Wirksamkeit offen',
    'v2.nachweise.filter.effective': 'Wirksam',
    'v2.nachweise.filter.gaps': 'Teilweise oder nicht wirksam',
    'v2.nachweise.filter.due': 'Abgelaufen oder zu erneuern',
    'v2.nachweise.kpi.gaps': 'Teilweise oder nicht wirksam',
    'v2.nachweise.kpi.gapsHint': 'Maßnahmen, deren letzte Prüfung Lücken oder keine Wirkung ergab.',
    'v2.nachweise.kpi.due': 'Nachweis zu erneuern',
    'v2.nachweise.kpi.dueHint':
      'Maßnahmen, deren Nachweis abgelaufen oder nach einer Änderung zu erneuern ist.',
    'v2.nachweise.kpi.unrecorded': 'davon {n} ohne Nachweis',

    'v2.nachweise.csv.state': 'Nachweisstand',
    'v2.nachweise.csv.method': 'Art der Prüfung',
    'v2.nachweise.csv.checkedBy': 'Geprüft von',
    'v2.nachweise.csv.checkedAt': 'Geprüft am',
    'v2.nachweise.csv.validUntil': 'Nachweis gültig bis',
    'v2.nachweise.csv.reference': 'Fundstelle',
    'v2.nachweise.csv.fileName': 'Datei',
    'v2.nachweise.csv.sha256': 'Prüfsumme (SHA-256)',
    'v2.nachweise.csv.note': 'Notiz zum Nachweis',
    'v2.nachweise.csv.unrecorded': 'Wirksam, ohne Nachweis bestätigt',
  },
  en: {
    'v2.nachweise.title': 'Effectiveness',
    'v2.nachweise.suitable': 'Suitable evidence according to the catalog: ',
    'v2.nachweise.suitableProfile': 'Suitable evidence according to the portfolio profile: ',
    'v2.nachweise.pending': 'Evidence is recorded once the measure is implemented.',
    'v2.nachweise.pendingAgain':
      'The measure is open again. Record a new check once it is implemented.',
    'v2.nachweise.carried': 'Risk reduction carried',
    'v2.nachweise.carriedNone': 'The linked threats currently have no lower residual risk.',
    'v2.nachweise.reductionRow': '#{no}: {inherent} → {residual}',

    'v2.nachweise.state.open': 'Effectiveness not verified',
    'v2.nachweise.state.effective': 'Effective',
    'v2.nachweise.state.partial': 'Partly effective',
    'v2.nachweise.state.ineffective': 'Ineffective',
    'v2.nachweise.state.expired': 'Evidence expired',
    'v2.nachweise.state.renew': 'Renew evidence',
    'v2.nachweise.state.pending': 'Not implemented yet',
    'v2.nachweise.unrecorded': 'Verified without evidence',

    'v2.nachweise.result.effective': 'Effective',
    'v2.nachweise.result.effectiveText': 'The measure works as intended.',
    'v2.nachweise.result.partial': 'Partly effective',
    'v2.nachweise.result.partialText': 'Gaps remain.',
    'v2.nachweise.result.ineffective': 'Ineffective',
    'v2.nachweise.result.ineffectiveText': 'The residual risk has to be rated again.',

    'v2.nachweise.method.test': 'Test',
    'v2.nachweise.method.configuration': 'Configuration checked',
    'v2.nachweise.method.documents': 'Documents checked',
    'v2.nachweise.method.logs': 'Logs evaluated',
    'v2.nachweise.method.interview': 'Interview',

    'v2.nachweise.field.result': 'Result of the check',
    'v2.nachweise.field.method': 'Type of check',
    'v2.nachweise.field.checkedBy': 'Checked by',
    'v2.nachweise.field.checkedAt': 'Checked on',
    'v2.nachweise.field.months': 'Valid for',
    'v2.nachweise.field.validUntil': 'Valid until',
    'v2.nachweise.field.reference': 'Location of the evidence',
    'v2.nachweise.field.referencePlh': 'Address, file number or storage location of the evidence',
    'v2.nachweise.field.file': 'File',
    'v2.nachweise.field.note': 'Note (optional)',
    'v2.nachweise.field.noteLabel': 'Note',
    'v2.nachweise.field.check': 'Check',
    'v2.nachweise.checkLine': '{method} on {date} by {by}',
    'v2.nachweise.months': '{n} months',
    'v2.nachweise.validHint': 'Valid until {date}.',
    'v2.nachweise.validHintPast': 'Valid until {date}. The evidence has therefore already expired.',

    'v2.nachweise.file.choose': 'Select file',
    'v2.nachweise.file.other': 'Select another file',
    'v2.nachweise.file.remove': 'Remove file',
    'v2.nachweise.file.cancel': 'Cancel calculation',
    'v2.nachweise.file.hint':
      'Optional. The file stays with you. Its name and its checksum are stored.',
    'v2.nachweise.file.reading': 'Calculating the checksum: {p}%',
    'v2.nachweise.file.check': 'Check file',
    'v2.nachweise.file.checkHint': 'Compares a file on your device with the stored checksum.',
    'v2.nachweise.file.match': 'The file matches the stored checksum.',
    'v2.nachweise.file.mismatch':
      'The file does not match the stored checksum. It was changed or is a different file.',
    'v2.nachweise.file.unreadable': 'The file could not be read.',

    'v2.nachweise.error.summary': 'Please check the marked entries.',
    'v2.nachweise.error.required': 'This entry is missing.',
    'v2.nachweise.error.result': 'Please select a result.',
    'v2.nachweise.error.date': 'Please enter the date of the check.',
    'v2.nachweise.error.future': 'The date must not be in the future.',
    'v2.nachweise.error.outdated':
      'The measure has needed a new check since {date}. The date must not be earlier.',
    'v2.nachweise.error.reading': 'Please wait until the checksum is calculated.',
    'v2.nachweise.error.failed':
      'The file could not be read. Select it again or remove it.',
    'v2.nachweise.error.notStored':
      'The evidence could not be saved. The status of the measure has changed in the meantime.',

    'v2.nachweise.action.first': 'Record evidence',
    'v2.nachweise.action.again': 'Record a new check',
    'v2.nachweise.action.save': 'Save evidence',
    'v2.nachweise.action.clear': 'Discard entries',
    'v2.nachweise.action.rate': 'Rate again',
    'v2.nachweise.action.reset': 'Reset residual risk',
    'v2.nachweise.action.resetAria': 'Reset the residual risk of {threat}',
    'v2.nachweise.action.rateAria': 'Rate {threat} again',
    'v2.nachweise.action.resetAll': 'Reset all residual risks',

    'v2.nachweise.notice.expired':
      'The evidence was valid until {date}. The measure has to be checked again.',
    'v2.nachweise.notice.renew':
      'There was a change after the check, recorded on {date}. The measure has to be checked again.',
    'v2.nachweise.notice.unrecorded':
      'The effectiveness was verified without a location and a validity. The verification remains valid.',
    'v2.nachweise.notice.unsupported':
      'The lower residual risk relies on this measure. Rate it higher if another measure still lowers it, or reset it to the inherent risk.',
    'v2.nachweise.notice.others': 'Other effective measures for this threat: {n}',

    'v2.nachweise.history.title': 'Earlier checks',
    'v2.nachweise.history.entry': 'Check on {date} by {by}: {result}',
    'v2.nachweise.history.earlier': 'Earlier verification without evidence: {method}, {by}, {date}',
    'v2.nachweise.saved.effective': 'Evidence saved. The effectiveness is verified.',
    'v2.nachweise.saved.partial': 'Result saved. The measure remains implemented.',
    'v2.nachweise.saved.ineffective': 'Result saved. The measure is open again.',
    'v2.nachweise.reset.doneOne': 'The residual risk equals the inherent risk again.',
    'v2.nachweise.reset.done': 'The residual risk of {n} threats equals the inherent risk again.',

    'v2.nachweise.sort.reduction': 'Largest reduction first',
    'v2.nachweise.filter.label': 'Evidence',
    'v2.nachweise.filter.all': 'All',
    'v2.nachweise.filter.unproven': 'Without valid evidence',
    'v2.nachweise.filter.open': 'Effectiveness not verified',
    'v2.nachweise.filter.effective': 'Effective',
    'v2.nachweise.filter.gaps': 'Partly effective or ineffective',
    'v2.nachweise.filter.due': 'Expired or to be renewed',
    'v2.nachweise.kpi.gaps': 'Partly effective or ineffective',
    'v2.nachweise.kpi.gapsHint': 'Measures whose last check found gaps or no effect.',
    'v2.nachweise.kpi.due': 'Evidence to be renewed',
    'v2.nachweise.kpi.dueHint':
      'Measures whose evidence has expired or has to be renewed after a change.',
    'v2.nachweise.kpi.unrecorded': 'of which {n} without evidence',

    'v2.nachweise.csv.state': 'State of evidence',
    'v2.nachweise.csv.method': 'Type of check',
    'v2.nachweise.csv.checkedBy': 'Checked by',
    'v2.nachweise.csv.checkedAt': 'Checked on',
    'v2.nachweise.csv.validUntil': 'Evidence valid until',
    'v2.nachweise.csv.reference': 'Location of the evidence',
    'v2.nachweise.csv.fileName': 'File',
    'v2.nachweise.csv.sha256': 'Checksum (SHA-256)',
    'v2.nachweise.csv.note': 'Note on the evidence',
    'v2.nachweise.csv.unrecorded': 'Effective, verified without evidence',
  },
};
