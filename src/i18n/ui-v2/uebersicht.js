// System overview: next step and the way to the release (keys v2.uebersicht.*). German and English side by side, same keys in both.
export default {
  de: {
    'v2.uebersicht.release.none': 'Noch nicht freigegeben',
    'v2.uebersicht.release.refused': 'Nicht freigegeben',
    'v2.uebersicht.release.changed': 'Freigabe erneuern',
    'v2.uebersicht.release.decisionEnded': 'Restrisiko wieder offen',
    'v2.uebersicht.release.evidenceEnded': 'Nachweis abgelaufen',
    'v2.uebersicht.release.barred': 'Freigabe ungültig',
    'v2.uebersicht.release.dutyOpen': 'Pflicht offen',
    'v2.uebersicht.release.due': 'Überprüfung fällig',
    'v2.uebersicht.release.conditional': 'Mit Auflagen freigegeben',
    'v2.uebersicht.release.released': 'Freigegeben',

    'v2.uebersicht.step.assessment.one': 'Eine Bedrohung ist noch nicht vollständig bewertet.',
    'v2.uebersicht.step.assessment.other': 'Einige Bedrohungen sind noch nicht vollständig bewertet.',
    'v2.uebersicht.label.assessment': 'Bedrohungen bewerten',
    'v2.uebersicht.step.ineffective.one':
      'Eine Maßnahme ist als unwirksam geprüft, und ein Restrisiko stützt sich noch auf sie: {title}',
    'v2.uebersicht.step.ineffective.other':
      '{n} Maßnahmen sind als unwirksam geprüft, und Restrisiken stützen sich noch auf sie.',
    'v2.uebersicht.label.ineffective': 'Maßnahme öffnen',
    'v2.uebersicht.step.review.one':
      'Eine Überprüfung nach einer Änderung läuft. Ein Punkt ist noch offen.',
    'v2.uebersicht.step.review.other':
      'Eine Überprüfung nach einer Änderung läuft. {n} Punkte sind noch offen.',
    'v2.uebersicht.label.review': 'Überprüfung fortsetzen',
    'v2.uebersicht.step.reviewComplete':
      'Alle Punkte der Überprüfung sind erledigt. Schließen Sie die Überprüfung ab.',
    'v2.uebersicht.label.reviewComplete': 'Überprüfung abschließen',
    'v2.uebersicht.step.decision.high.one': 'Ein hohes Restrisiko wartet auf eine Entscheidung.',
    'v2.uebersicht.step.decision.high.other':
      '{n} hohe Restrisiken warten auf eine Entscheidung.',
    'v2.uebersicht.step.decision.critical.one':
      'Ein kritisches Restrisiko wartet auf eine Entscheidung.',
    'v2.uebersicht.step.decision.critical.other':
      '{n} kritische Restrisiken warten auf eine Entscheidung.',
    'v2.uebersicht.step.decision.mixed.other':
      '{n} hohe und kritische Restrisiken warten auf eine Entscheidung.',
    'v2.uebersicht.label.decision': 'Restrisiken entscheiden',
    'v2.uebersicht.step.decisionExpired.one':
      'Die Frist einer Entscheidung ist abgelaufen. Entscheiden Sie erneut über das Restrisiko.',
    'v2.uebersicht.step.decisionExpired.other':
      'Die Frist von {n} Entscheidungen ist abgelaufen. Entscheiden Sie erneut über die Restrisiken.',
    'v2.uebersicht.label.decisionExpired': 'Erneut entscheiden',
    'v2.uebersicht.step.decisionSuperseded.one':
      'Die Bewertung eines Restrisikos hat sich seit der Entscheidung geändert. Entscheiden Sie erneut.',
    'v2.uebersicht.step.decisionSuperseded.other':
      'Die Bewertung von {n} Restrisiken hat sich seit der Entscheidung geändert. Entscheiden Sie erneut.',
    'v2.uebersicht.label.decisionSuperseded': 'Erneut entscheiden',
    'v2.uebersicht.step.euAiAct': 'Der EU-KI-VO-Check ist noch nicht abgeschlossen.',
    'v2.uebersicht.label.euAiAct': 'EU-KI-VO-Check öffnen',
    'v2.uebersicht.step.gdpr': 'Der DSGVO-Check ist noch nicht abgeschlossen.',
    'v2.uebersicht.label.gdpr': 'DSGVO-Check öffnen',
    'v2.uebersicht.step.release':
      'Die Voraussetzungen der Freigabe sind erfüllt. Halten Sie jetzt die Freigabe fest.',
    'v2.uebersicht.label.release': 'Zur Freigabe',
    'v2.uebersicht.step.rating.one':
      'Die weitere Maßnahme zu einem Restrisiko ist als wirksam belegt. Bewerten Sie das Restrisiko neu.',
    'v2.uebersicht.step.rating.other':
      'Zu {n} Restrisiken ist die weitere Maßnahme als wirksam belegt. Bewerten Sie diese Restrisiken neu.',
    'v2.uebersicht.label.rating': 'Neu bewerten',
    'v2.uebersicht.step.releaseConditional':
      'Eine Freigabe mit Auflagen ist jetzt möglich. Für eine Freigabe ohne Auflagen fehlen noch Voraussetzungen.',
    'v2.uebersicht.label.releaseConditional': 'Zur Freigabe',
    'v2.uebersicht.step.releaseChanged':
      'Die Bewertung hat sich seit der Freigabe geändert. Entscheiden Sie erneut über die Freigabe.',
    'v2.uebersicht.label.releaseChanged': 'Freigabe erneuern',
    'v2.uebersicht.step.releaseFree':
      'Die fehlenden Voraussetzungen sind erfüllt. Eine Freigabe ohne Auflagen ist jetzt möglich.',
    'v2.uebersicht.label.releaseFree': 'Freigabe erneuern',
    'v2.uebersicht.step.releaseDue': 'Der Termin für die nächste Überprüfung ist erreicht.',
    'v2.uebersicht.label.releaseDue': 'Überprüfung starten',
    'v2.uebersicht.step.releaseReviewed':
      'Die fällige Überprüfung ist abgeschlossen. Entscheiden Sie erneut über die Freigabe.',
    'v2.uebersicht.label.releaseReviewed': 'Freigabe erneuern',
    'v2.uebersicht.step.prohibited':
      'Das System ist als verbotene Praxis eingestuft. Eine Freigabe ist nicht möglich.',
    'v2.uebersicht.label.prohibited': 'Zur Entscheidung',
    'v2.uebersicht.step.refused': 'Das System ist nicht freigegeben. Die Gründe stehen im Vermerk.',
    'v2.uebersicht.label.refused': 'Vermerk ansehen',
    'v2.uebersicht.step.refusedChanged':
      'Das System ist nicht freigegeben. Seitdem hat sich die Bewertung geändert, Sie können erneut entscheiden.',
    'v2.uebersicht.label.refusedChanged': 'Zur Freigabe',
    'v2.uebersicht.step.evidence.one':
      'Für eine umgesetzte Maßnahme fehlt ein gültiger Nachweis der Wirksamkeit.',
    'v2.uebersicht.step.evidence.other':
      'Für {n} umgesetzte Maßnahmen fehlt ein gültiger Nachweis der Wirksamkeit.',
    'v2.uebersicht.label.evidence': 'Nachweise erfassen',
    'v2.uebersicht.step.evidenceExpired.one':
      'Der Nachweis einer umgesetzten Maßnahme ist abgelaufen. Prüfen Sie ihre Wirksamkeit erneut.',
    'v2.uebersicht.step.evidenceExpired.other':
      'Die Nachweise von {n} umgesetzten Maßnahmen sind abgelaufen. Prüfen Sie ihre Wirksamkeit erneut.',
    'v2.uebersicht.label.evidenceExpired': 'Nachweise erfassen',
    'v2.uebersicht.step.report':
      'Das System ist freigegeben. Die nächste Überprüfung ist für den {date} vorgesehen. Den Bericht erstellen Sie unter „Exporte & Berichte“.',
    'v2.uebersicht.label.report': 'Bericht erstellen',
    'v2.uebersicht.step.reportConditional':
      'Das System ist mit Auflagen freigegeben. Die nächste Überprüfung ist für den {date} vorgesehen. Den Bericht erstellen Sie unter „Exporte & Berichte“.',
    'v2.uebersicht.label.reportConditional': 'Bericht erstellen',

    'v2.uebersicht.tile.results': 'Auswertung öffnen',

    'v2.uebersicht.path.title': 'Vom Ergebnis zur Freigabe',
    'v2.uebersicht.card.decide.title': 'Entscheiden',
    'v2.uebersicht.card.decide.hint':
      'Sie akzeptieren das Risiko befristet, legen eine weitere Maßnahme fest oder begrenzen den Einsatz.',
    'v2.uebersicht.card.decide.later.pill': 'Nach der Bewertung',
    'v2.uebersicht.card.decide.later.text':
      'Nach der Bewertung entscheiden Sie über jedes hohe oder kritische Restrisiko und danach über die Freigabe des Systems.',
    'v2.uebersicht.card.decide.open.pill': '{open} offen',
    'v2.uebersicht.card.decide.open.text':
      '{done} von {total} hohen und kritischen Restrisiken sind entschieden.',
    'v2.uebersicht.card.decide.open.textOne':
      'Ein hohes oder kritisches Restrisiko ist noch nicht entschieden.',
    'v2.uebersicht.card.decide.done.pill': 'Entschieden',
    'v2.uebersicht.card.decide.done.text':
      'Alle hohen und kritischen Restrisiken sind entschieden.',
    'v2.uebersicht.card.decide.none.pill': 'Nicht erforderlich',
    'v2.uebersicht.card.decide.none.text': 'Kein Restrisiko ist hoch oder kritisch.',
    'v2.uebersicht.card.prove.title': 'Belegen',
    'v2.uebersicht.card.prove.hint':
      'Ein Nachweis nennt Ergebnis, Prüfdatum, prüfende Person und Fundstelle.',
    'v2.uebersicht.card.prove.action': 'Nachweise erfassen',
    'v2.uebersicht.card.prove.later.pill': 'Nach der Umsetzung',
    'v2.uebersicht.card.prove.later.text':
      'Sind Maßnahmen umgesetzt, halten Sie fest, wer ihre Wirksamkeit geprüft hat und wo der Nachweis liegt.',
    'v2.uebersicht.card.prove.ineffective.pill': '{open} unwirksam',
    'v2.uebersicht.card.prove.ineffective.textOne':
      'Eine Maßnahme ist als unwirksam geprüft. Bessern Sie nach oder wählen Sie eine andere.',
    'v2.uebersicht.card.prove.ineffective.text':
      '{open} Maßnahmen sind als unwirksam geprüft. Bessern Sie nach oder wählen Sie andere.',
    'v2.uebersicht.card.prove.open.pill': '{open} ohne Nachweis',
    'v2.uebersicht.card.prove.open.text':
      '{done} von {total} umgesetzten Maßnahmen sind als wirksam belegt.',
    'v2.uebersicht.card.prove.open.textOne':
      'Die umgesetzte Maßnahme ist noch nicht als wirksam belegt.',
    'v2.uebersicht.card.prove.weak.pill': '{open} nicht voll wirksam',
    'v2.uebersicht.card.prove.weak.text':
      '{done} von {total} umgesetzten Maßnahmen sind als wirksam belegt.',
    'v2.uebersicht.card.prove.done.pill': 'Belegt',
    'v2.uebersicht.card.prove.done.text':
      'Alle umgesetzten Maßnahmen sind als wirksam belegt.',
    'v2.uebersicht.card.prove.none.pill': 'Noch nichts umgesetzt',
    'v2.uebersicht.card.prove.none.text':
      'Im Register steht noch keine umgesetzte Maßnahme.',
    'v2.uebersicht.card.keep.title': 'Aktuell halten',
    'v2.uebersicht.card.keep.hint':
      'Nach einem neuen Modell, einem neuen Werkzeug oder neuen Daten nennt riskfant die betroffenen Punkte.',
    'v2.uebersicht.card.keep.action': 'Änderung melden',
    'v2.uebersicht.card.keep.actionRunning': 'Überprüfung öffnen',
    'v2.uebersicht.card.keep.later.pill': 'Nach der Freigabe',
    'v2.uebersicht.card.keep.later.text':
      'Ändert sich später das Modell, ein Werkzeug oder die Datengrundlage, nennt riskfant die Punkte, die erneut zu prüfen sind.',
    'v2.uebersicht.card.keep.open.pill': '{open} offen',
    'v2.uebersicht.card.keep.open.text':
      'In der laufenden Überprüfung sind {done} von {total} Punkten erledigt.',
    'v2.uebersicht.card.keep.complete.pill': 'Abschluss offen',
    'v2.uebersicht.card.keep.complete.text': 'Alle Punkte der laufenden Überprüfung sind erledigt.',
    'v2.uebersicht.card.keep.due.pill': 'Überprüfung fällig',
    'v2.uebersicht.card.keep.due.text': 'Die nächste Überprüfung ist seit dem {date} fällig.',
    'v2.uebersicht.card.keep.date.pill': 'Termin {date}',
    'v2.uebersicht.card.keep.date.text': 'Zurzeit ist keine Überprüfung offen.',
    'v2.uebersicht.card.keep.none.pill': 'Kein Termin',
    'v2.uebersicht.card.keep.none.text': 'Zurzeit ist keine Überprüfung offen.',
  },
  en: {
    'v2.uebersicht.release.none': 'Not released yet',
    'v2.uebersicht.release.refused': 'Not released',
    'v2.uebersicht.release.changed': 'Renew release',
    'v2.uebersicht.release.decisionEnded': 'Residual risk open again',
    'v2.uebersicht.release.evidenceEnded': 'Evidence expired',
    'v2.uebersicht.release.barred': 'Release void',
    'v2.uebersicht.release.dutyOpen': 'Obligation open',
    'v2.uebersicht.release.due': 'Review due',
    'v2.uebersicht.release.conditional': 'Released with conditions',
    'v2.uebersicht.release.released': 'Released',

    'v2.uebersicht.step.assessment.one': 'One threat is not fully assessed yet.',
    'v2.uebersicht.step.assessment.other': 'Some threats are not fully assessed yet.',
    'v2.uebersicht.label.assessment': 'Assess threats',
    'v2.uebersicht.step.ineffective.one':
      'One measure was checked as ineffective, and a residual risk still relies on it: {title}',
    'v2.uebersicht.step.ineffective.other':
      '{n} measures were checked as ineffective, and residual risks still rely on them.',
    'v2.uebersicht.label.ineffective': 'Open measure',
    'v2.uebersicht.step.review.one': 'A review after a change is running. One point is still open.',
    'v2.uebersicht.step.review.other':
      'A review after a change is running. {n} points are still open.',
    'v2.uebersicht.label.review': 'Continue review',
    'v2.uebersicht.step.reviewComplete':
      'All points of the review are done. Complete the review.',
    'v2.uebersicht.label.reviewComplete': 'Complete review',
    'v2.uebersicht.step.decision.high.one': 'One high residual risk is waiting for a decision.',
    'v2.uebersicht.step.decision.high.other':
      '{n} high residual risks are waiting for a decision.',
    'v2.uebersicht.step.decision.critical.one':
      'One critical residual risk is waiting for a decision.',
    'v2.uebersicht.step.decision.critical.other':
      '{n} critical residual risks are waiting for a decision.',
    'v2.uebersicht.step.decision.mixed.other':
      '{n} high and critical residual risks are waiting for a decision.',
    'v2.uebersicht.label.decision': 'Decide on residual risks',
    'v2.uebersicht.step.decisionExpired.one':
      'The period of one decision has ended. Decide on the residual risk again.',
    'v2.uebersicht.step.decisionExpired.other':
      'The period of {n} decisions has ended. Decide on the residual risks again.',
    'v2.uebersicht.label.decisionExpired': 'Decide again',
    'v2.uebersicht.step.decisionSuperseded.one':
      'The rating of one residual risk has changed since the decision. Decide again.',
    'v2.uebersicht.step.decisionSuperseded.other':
      'The rating of {n} residual risks has changed since the decision. Decide again.',
    'v2.uebersicht.label.decisionSuperseded': 'Decide again',
    'v2.uebersicht.step.euAiAct': 'The EU AI Act check is not completed yet.',
    'v2.uebersicht.label.euAiAct': 'Open EU AI Act check',
    'v2.uebersicht.step.gdpr': 'The GDPR check is not completed yet.',
    'v2.uebersicht.label.gdpr': 'Open GDPR check',
    'v2.uebersicht.step.release':
      'The conditions for the release are met. Record the release now.',
    'v2.uebersicht.label.release': 'Go to release',
    'v2.uebersicht.step.rating.one':
      'The further measure for one residual risk is proven effective. Rate the residual risk again.',
    'v2.uebersicht.step.rating.other':
      'For {n} residual risks, the further measure is proven effective. Rate these residual risks again.',
    'v2.uebersicht.label.rating': 'Rate again',
    'v2.uebersicht.step.releaseConditional':
      'A release with conditions is possible now. Some conditions for a release without conditions are not met yet.',
    'v2.uebersicht.label.releaseConditional': 'Go to release',
    'v2.uebersicht.step.releaseChanged':
      'The assessment has changed since the release. Decide on the release again.',
    'v2.uebersicht.label.releaseChanged': 'Renew release',
    'v2.uebersicht.step.releaseFree':
      'The missing conditions are met. A release without conditions is possible now.',
    'v2.uebersicht.label.releaseFree': 'Renew release',
    'v2.uebersicht.step.releaseDue': 'The date of the next review has been reached.',
    'v2.uebersicht.label.releaseDue': 'Start review',
    'v2.uebersicht.step.releaseReviewed':
      'The due review is completed. Decide on the release again.',
    'v2.uebersicht.label.releaseReviewed': 'Renew release',
    'v2.uebersicht.step.prohibited':
      'The system is classified as a prohibited practice. A release is not possible.',
    'v2.uebersicht.label.prohibited': 'Go to decision',
    'v2.uebersicht.step.refused': 'The system is not released. The record states the reasons.',
    'v2.uebersicht.label.refused': 'View record',
    'v2.uebersicht.step.refusedChanged':
      'The system is not released. The assessment has changed since then, you can decide again.',
    'v2.uebersicht.label.refusedChanged': 'Go to release',
    'v2.uebersicht.step.evidence.one':
      'One implemented measure has no valid evidence of its effectiveness.',
    'v2.uebersicht.step.evidence.other':
      '{n} implemented measures have no valid evidence of their effectiveness.',
    'v2.uebersicht.label.evidence': 'Record evidence',
    'v2.uebersicht.step.evidenceExpired.one':
      'The evidence of one implemented measure has expired. Check its effectiveness again.',
    'v2.uebersicht.step.evidenceExpired.other':
      'The evidence of {n} implemented measures has expired. Check their effectiveness again.',
    'v2.uebersicht.label.evidenceExpired': 'Record evidence',
    'v2.uebersicht.step.report':
      'The system is released. The next review is planned for {date}. Create the report under “Exports & reports”.',
    'v2.uebersicht.label.report': 'Create report',
    'v2.uebersicht.step.reportConditional':
      'The system is released with conditions. The next review is planned for {date}. Create the report under “Exports & reports”.',
    'v2.uebersicht.label.reportConditional': 'Create report',

    'v2.uebersicht.tile.results': 'Open results',

    'v2.uebersicht.path.title': 'From result to release',
    'v2.uebersicht.card.decide.title': 'Decide',
    'v2.uebersicht.card.decide.hint':
      'You accept the risk for a limited time, set a further measure or restrict the use.',
    'v2.uebersicht.card.decide.later.pill': 'After the assessment',
    'v2.uebersicht.card.decide.later.text':
      'After the assessment you decide on every high or critical residual risk and then on the release of the system.',
    'v2.uebersicht.card.decide.open.pill': '{open} open',
    'v2.uebersicht.card.decide.open.text':
      '{done} of {total} high and critical residual risks are decided.',
    'v2.uebersicht.card.decide.open.textOne':
      'One high or critical residual risk is not decided yet.',
    'v2.uebersicht.card.decide.done.pill': 'Decided',
    'v2.uebersicht.card.decide.done.text': 'All high and critical residual risks are decided.',
    'v2.uebersicht.card.decide.none.pill': 'Not required',
    'v2.uebersicht.card.decide.none.text': 'No residual risk is high or critical.',
    'v2.uebersicht.card.prove.title': 'Prove',
    'v2.uebersicht.card.prove.hint':
      'Evidence states the result, the date of the check, who checked and where it is kept.',
    'v2.uebersicht.card.prove.action': 'Record evidence',
    'v2.uebersicht.card.prove.later.pill': 'After implementation',
    'v2.uebersicht.card.prove.later.text':
      'Once measures are implemented, you record who checked their effectiveness and where the evidence is kept.',
    'v2.uebersicht.card.prove.ineffective.pill': '{open} ineffective',
    'v2.uebersicht.card.prove.ineffective.textOne':
      'One measure was checked as ineffective. Improve it or choose another one.',
    'v2.uebersicht.card.prove.ineffective.text':
      '{open} measures were checked as ineffective. Improve them or choose others.',
    'v2.uebersicht.card.prove.open.pill': '{open} without evidence',
    'v2.uebersicht.card.prove.open.text':
      '{done} of {total} implemented measures are proven effective.',
    'v2.uebersicht.card.prove.open.textOne':
      'The implemented measure is not proven effective yet.',
    'v2.uebersicht.card.prove.weak.pill': '{open} not fully effective',
    'v2.uebersicht.card.prove.weak.text':
      '{done} of {total} implemented measures are proven effective.',
    'v2.uebersicht.card.prove.done.pill': 'Proven',
    'v2.uebersicht.card.prove.done.text': 'All implemented measures are proven effective.',
    'v2.uebersicht.card.prove.none.pill': 'Nothing implemented yet',
    'v2.uebersicht.card.prove.none.text': 'The register has no implemented measure yet.',
    'v2.uebersicht.card.keep.title': 'Keep current',
    'v2.uebersicht.card.keep.hint':
      'After a new model, a new tool or new data, riskfant names the points affected.',
    'v2.uebersicht.card.keep.action': 'Report a change',
    'v2.uebersicht.card.keep.actionRunning': 'Open review',
    'v2.uebersicht.card.keep.later.pill': 'After the release',
    'v2.uebersicht.card.keep.later.text':
      'If the model, a tool or the data changes later, riskfant names the points to check again.',
    'v2.uebersicht.card.keep.open.pill': '{open} open',
    'v2.uebersicht.card.keep.open.text':
      'In the running review, {done} of {total} points are done.',
    'v2.uebersicht.card.keep.complete.pill': 'Completion open',
    'v2.uebersicht.card.keep.complete.text': 'All points of the running review are done.',
    'v2.uebersicht.card.keep.due.pill': 'Review due',
    'v2.uebersicht.card.keep.due.text': 'The next review has been due since {date}.',
    'v2.uebersicht.card.keep.date.pill': 'Due {date}',
    'v2.uebersicht.card.keep.date.text': 'No review is open at the moment.',
    'v2.uebersicht.card.keep.none.pill': 'No date set',
    'v2.uebersicht.card.keep.none.text': 'No review is open at the moment.',
  },
};
