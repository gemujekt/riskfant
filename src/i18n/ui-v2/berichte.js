// Contents of the reports: choice of the chapters and the chapters about decisions, evidence, threat
// chains, release and reviews (keys v2.berichte.*). German and English side by side, same keys in both.
export default {
  de: {
    // Choice of the contents
    'v2.berichte.choose': 'Inhalte auswählen',
    'v2.berichte.dialog.sub':
      'Zur Auswahl steht, was in diesem Assessment vorhanden ist. Deckblatt, Inhaltsverzeichnis und Angaben zum Dokument gehören immer dazu.',
    'v2.berichte.dialog.subXlsx':
      'Zur Auswahl steht, was in diesem Assessment vorhanden ist. Die Übersicht mit den Angaben zum Dokument gehört immer dazu.',
    'v2.berichte.dialog.contents': 'Inhalte',
    'v2.berichte.dialog.contentsOf': 'Inhalte zum {module}',
    'v2.berichte.dialog.all': 'Alle auswählen',
    'v2.berichte.dialog.none': 'Auswahl aufheben',
    'v2.berichte.dialog.language': 'Sprache',
    'v2.berichte.dialog.required': 'Wählen Sie mindestens einen Inhalt aus.',
    'v2.berichte.dialog.failed': 'Die Inhalte konnten nicht ermittelt werden.',
    // Document information of a report made from a choice
    'v2.berichte.included': 'Enthaltene Kapitel',
    // Chapters
    'v2.berichte.section.decisions': 'Entscheidungen über Restrisiken',
    'v2.berichte.section.evidence': 'Nachweise der Wirksamkeit',
    'v2.berichte.section.chains': 'Wirkungsketten',
    'v2.berichte.section.release': 'Freigabe des Systems',
    'v2.berichte.section.review': 'Überprüfungen nach Änderungen',
    'v2.berichte.section.dora': 'DORA-Governance-Nachweis (Finanzsektor)',
    // Legal reports: a row on the cover, no chapter
    'v2.berichte.section.releaseStatus': 'Stand der Freigabe',
    'v2.berichte.decisions.notNeeded': 'Keine Entscheidung mehr erforderlich',
    'v2.berichte.evidence.lead':
      'Die Tabelle nennt zu jeder geprüften Maßnahme den letzten Nachweis. Die Unterlagen selbst liegen am angegebenen Ort.',
    'v2.berichte.evidence.measure': 'Maßnahme',
    'v2.berichte.evidence.result': 'Ergebnis und Art der Prüfung',
    'v2.berichte.evidence.past': 'Frühere Prüfungen',
    'v2.berichte.chains.lead':
      'Manche Bedrohungen begünstigen andere. Dargestellt sind die Zusammenhänge, die der Bedrohungskatalog zwischen den relevanten Bedrohungen dieses Assessments nennt.',
    'v2.berichte.chains.relations': 'Zusammenhänge zwischen relevanten Bedrohungen',
    'v2.berichte.chains.strength': 'Stärke',
    'v2.berichte.chains.strength.0': 'Nicht angegeben',
    'v2.berichte.chains.strength.1': 'Schwach',
    'v2.berichte.chains.strength.2': 'Mittel',
    'v2.berichte.chains.strength.3': 'Stark',
    'v2.berichte.release.checks': 'Voraussetzungen zum Zeitpunkt der Entscheidung',
    'v2.berichte.release.conditions': 'Auflagen oder Begründung',
    'v2.berichte.review.change': 'Änderung',
    'v2.berichte.review.note': 'Anmerkung',
    'v2.berichte.review.points': 'Geprüfte Punkte',
    'v2.berichte.review.point': 'Punkt',
    'v2.berichte.review.progress': '{done} von {total} Punkten geprüft',
    'v2.berichte.review.open': 'In Prüfung',
    // EU AI Act report
    'v2.berichte.aiact.guide.summary':
      'Einstufung, Pflichtgruppen mit Erfüllungsstand und offene Punkte',
    'v2.berichte.aiact.guide.status': 'Stand der Einstufung',
    'v2.berichte.aiact.guide.scope': 'Rechtsstand',
    'v2.berichte.aiact.guide.path': 'Entscheidungspfad',
    'v2.berichte.aiact.guide.obligations': 'Prüfpunkte',
    'v2.berichte.aiact.guide.fria': 'Grundrechte-Folgenabschätzung',
    'v2.berichte.aiact.guide.dora': 'DORA-Nachweis',
    'v2.berichte.aiact.guide.measures': 'Maßnahmen',
    'v2.berichte.aiact.guide.sources': 'Rechtsquellen',
    'v2.berichte.aiact.guide.docInfo': 'Prüfkennungen',
    'v2.berichte.aiact.guide.approval': 'Freigabevermerk',
    'v2.berichte.aiact.keyAlone': 'Das Ergebnis der Einstufung lautet „{0}“.',
    'v2.berichte.aiact.keyAloneNone':
      'Das Ergebnis der Einstufung lautet „{0}“; Pflichtgruppen sind nicht abgeleitet.',
    'v2.berichte.aiact.limits':
      'Die Einstufung und der Stand der Anforderungen beruhen auf einer Selbstauskunft und wurden nicht unabhängig geprüft. Nachweise wurden nicht eingesehen. Fristen stammen aus dem Norm-Kalender der Anwendung.',
    'v2.berichte.aiact.basisPath':
      'Grundlage sind die Antworten im Prüfpfad der Anwendung (Fragen: {0}) und der Norm-Kalender, jeweils zum Stand {1}.',
    'v2.berichte.aiact.obLead': 'Je Pflichtgruppe stehen die Prüfpunkte mit ihrem Status.',
    'v2.berichte.aiact.obLeadNotes':
      'Je Pflichtgruppe stehen die Prüfpunkte mit Status und Nachweis.',
    'v2.berichte.aiact.obNow':
      '{0} von {1} jetzt anwendbaren Anforderungen sind als erfüllt markiert.',
    'v2.berichte.aiact.obLater':
      '{0} von {1} künftig anwendbaren Anforderungen sind als erfüllt markiert.',
    'v2.berichte.aiact.obLaterOrOpen':
      '{0} von {1} Anforderungen mit künftiger oder offener Geltung sind als erfüllt markiert.',
    'v2.berichte.aiact.obNote':
      'Geltungsbeginn und Fristen stammen aus dem Norm-Kalender; ein offener Punkt ist nicht nachgewiesen.',
    'v2.berichte.aiact.confirmedBy': 'Bestätigt von {0}',
    'v2.berichte.aiact.confirmedOn': 'Bestätigt von {0} am {1}',
    'v2.berichte.aiact.measuresBack': 'Die Spalte „{0}“ führt zur Pflichtgruppe zurück.',
    'v2.berichte.aiact.chipFriaPartial': 'Grundrechte-Folgenabschätzung teilweise dokumentiert',
    // Word report
    'v2.berichte.word.empty':
      'In diesem Assessment gibt es noch keine Inhalte für einen Bericht. Sobald Sie einen Check begonnen haben, können Sie hier auswählen, was der Bericht enthält.',
    'v2.berichte.word.noneRelevant': 'Als relevant ist keine Bedrohung eingestuft.',
    'v2.berichte.aiact.friaPartial':
      'Die Pflicht nach Art. 27 gilt nach der aktuellen Einstufung seit dem {0}; {1} von {2} Angaben sind dokumentiert.',
    'v2.berichte.aiact.friaPartialLater':
      'Die Pflicht nach Art. 27 gilt nach der aktuellen Einstufung ab dem {0}; {1} von {2} Angaben sind dokumentiert.',
    // GDPR report
    'v2.berichte.gdpr.guide.summary':
      'Ergebnis der DSFA-Bestimmung, Handlungsempfehlungen und Prüfpunkte',
    'v2.berichte.gdpr.guide.status': 'Stand der Bewertung',
    'v2.berichte.gdpr.guide.scope': 'Prüfungsrahmen',
    'v2.berichte.gdpr.guide.dpia': 'DSFA-Bestimmung mit Herleitung',
    'v2.berichte.gdpr.guide.ropa': 'Angaben für das Verzeichnis',
    'v2.berichte.gdpr.guide.answers': 'alle Antworten',
    'v2.berichte.gdpr.guide.plausibility': 'Plausibilitätshinweise',
    'v2.berichte.gdpr.guide.roles': 'Pflichtenstand',
    'v2.berichte.gdpr.guide.crosswalk': 'Doppelregulierung',
    'v2.berichte.gdpr.guide.measures': 'Maßnahmen',
    'v2.berichte.gdpr.guide.sources': 'Rechtsstand',
    'v2.berichte.gdpr.guide.docInfo': 'Prüfkennungen',
    'v2.berichte.gdpr.guide.approval': 'Freigabevermerk',
    'v2.berichte.gdpr.kpiWpRef': 'Gewichtung in Kapitel {0}',
    'v2.berichte.gdpr.resultTriggersRef': 'Kapitel {0} führt sie einzeln auf.',
    'v2.berichte.gdpr.dpiaOnce':
      'Jede Angabe steht nur hier; Kapitel {0} verweist auf dieses Kapitel.',
    'v2.berichte.gdpr.ansDpia': 'Die Fragen zur DSFA-Pflicht stehen nur in Kapitel {0}.',
    'v2.berichte.gdpr.limitsDpia':
      'Ob die DSFA inhaltlich trägt, ist nicht Gegenstand des Berichts.',
    'v2.berichte.gdpr.limitsDpiaContents':
      'Ob die DSFA inhaltlich trägt, ist nicht Gegenstand des Berichts; er gibt nur die Angaben zu ihren Mindestinhalten wieder.',
    'v2.berichte.gdpr.limitsRopa':
      'Die Angaben für das Verzeichnis von Verarbeitungstätigkeiten sind ein Abgleich, kein geführtes Verzeichnis.',
    // KI-Risiko-Check, PDF: statements that follow what was used and which chapters are written
    'v2.berichte.pdf.highRisks': 'Hohe und kritische Restrisiken',
    'v2.berichte.pdf.ledeRisks': 'Restrisiken der Stufe Kritisch: {0}, der Stufe Hoch: {1}.',
    'v2.berichte.pdf.ledeRisksNone': 'Kein Restrisiko liegt über der Stufe Mittel.',
    'v2.berichte.pdf.ledeRating': 'Die Absenkung beruht auf der Einschätzung im Assessment.',
    'v2.berichte.pdf.ledeNoneRelevant':
      'Der Bedrohungskatalog ist vollständig bearbeitet. Keine Bedrohung ist für das System relevant.',
    'v2.berichte.pdf.topInherent': 'Höchste inhärente Risiken',
    'v2.berichte.pdf.matrix': 'Risikomatrix',
    'v2.berichte.pdf.topRegister': 'Alle Restrisiken stehen im Risikoregister.',
    'v2.berichte.pdf.actionOpen':
      '{0} offene Katalogeinträge bewerten oder begründet als nicht relevant markieren.',
    'v2.berichte.pdf.actionOpenOne':
      'Den offenen Katalogeintrag bewerten oder begründet als nicht relevant markieren.',
    'v2.berichte.pdf.actionOpenAppendix': 'Sie stehen in Anhang\u00a0{0}.',
    'v2.berichte.pdf.actionOpenAppendixOne': 'Er steht in Anhang\u00a0{0}.',
    'v2.berichte.pdf.actionAssess': 'Die offenen Bewertungen im KI-Risiko-Check abschließen.',
    'v2.berichte.pdf.actionEffect': 'Für {0} umgesetzte Maßnahmen die Wirksamkeit prüfen.',
    'v2.berichte.pdf.actionEffectOne': 'Für 1 umgesetzte Maßnahme die Wirksamkeit prüfen.',
    'v2.berichte.pdf.threats': 'Relevante Bedrohungen dieses Assessments.',
    'v2.berichte.pdf.threatsByResidual': 'Relevante Bedrohungen, absteigend nach Restrisiko.',
    'v2.berichte.pdf.threatsByInherent': 'Relevante Bedrohungen, absteigend nach inhärentem Risiko.',
    'v2.berichte.pdf.toCards': 'Die Spalte Detail führt zur Bewertung.',
    'v2.berichte.pdf.toMeasures': 'Die Maßnahmen-IDs führen ins Maßnahmenregister.',
    'v2.berichte.pdf.cardTexts':
      'Katalogtexte erscheinen als Kurzfassung, Angaben aus dem Assessment vollständig.',
    'v2.berichte.pdf.unchanged': 'Gegenüber der Vergleichsbasis gibt es keine Abweichungen.',
    'v2.berichte.pdf.detailsInChapter': 'Einzelheiten stehen in Kapitel\u00a0{0}.',
    'v2.berichte.pdf.systemProfile': 'Geführtes Systemprofil',
    'v2.berichte.pdf.systemProfileChapter': 'Geführtes Systemprofil (Antworten in Kapitel\u00a0{0})',
    // Workbooks and evidence package
    'v2.berichte.dialog.subBundle':
      'Zur Auswahl stehen die Berichte der verwendeten Checks. Der maschinenlesbare Stand des gesamten Assessments gehört immer dazu.',
    'v2.berichte.dialog.empty': 'Hier gibt es noch keine Inhalte zur Auswahl.',
    'v2.berichte.word.rated':
      'Bewertet ist das Restrisiko von {rated} der {relevant} relevanten Bedrohungen.',
  },
  en: {
    // Choice of the contents
    'v2.berichte.choose': 'Select contents',
    'v2.berichte.dialog.sub':
      'You can select what this assessment contains. Cover, table of contents and document information are always included.',
    'v2.berichte.dialog.subXlsx':
      'You can select what this assessment contains. The overview with the document information is always included.',
    'v2.berichte.dialog.contents': 'Contents',
    'v2.berichte.dialog.contentsOf': 'Contents of the {module}',
    'v2.berichte.dialog.all': 'Select all',
    'v2.berichte.dialog.none': 'Clear selection',
    'v2.berichte.dialog.language': 'Language',
    'v2.berichte.dialog.required': 'Select at least one item.',
    'v2.berichte.dialog.failed': 'The contents could not be determined.',
    // Document information of a report made from a choice
    'v2.berichte.included': 'Chapters included',
    // Chapters
    'v2.berichte.section.decisions': 'Decisions on residual risks',
    'v2.berichte.section.evidence': 'Evidence of effectiveness',
    'v2.berichte.section.chains': 'Threat chains',
    'v2.berichte.section.release': 'Release of the system',
    'v2.berichte.section.review': 'Reviews after changes',
    'v2.berichte.section.dora': 'DORA governance evidence (financial sector)',
    // Legal reports: a row on the cover, no chapter
    'v2.berichte.section.releaseStatus': 'Status of the release',
    'v2.berichte.decisions.notNeeded': 'A decision is no longer required',
    'v2.berichte.evidence.lead':
      'The table shows the latest evidence for every measure that was checked. The documents themselves are kept at the stated location.',
    'v2.berichte.evidence.measure': 'Measure',
    'v2.berichte.evidence.result': 'Result and type of check',
    'v2.berichte.evidence.past': 'Earlier checks',
    'v2.berichte.chains.lead':
      'Some threats enable others. The tables show the links that the threat catalog names between the relevant threats of this assessment.',
    'v2.berichte.chains.relations': 'Links between relevant threats',
    'v2.berichte.chains.strength': 'Strength',
    'v2.berichte.chains.strength.0': 'Not stated',
    'v2.berichte.chains.strength.1': 'Weak',
    'v2.berichte.chains.strength.2': 'Medium',
    'v2.berichte.chains.strength.3': 'Strong',
    'v2.berichte.release.checks': 'Conditions at the time of the decision',
    'v2.berichte.release.conditions': 'Conditions or justification',
    'v2.berichte.review.change': 'Change',
    'v2.berichte.review.note': 'Note',
    'v2.berichte.review.points': 'Points checked',
    'v2.berichte.review.point': 'Point',
    'v2.berichte.review.progress': '{done} of {total} points checked',
    'v2.berichte.review.open': 'Under review',
    // EU AI Act report
    'v2.berichte.aiact.guide.summary':
      'classification, obligation groups with their status and open points',
    'v2.berichte.aiact.guide.status': 'status of the classification',
    'v2.berichte.aiact.guide.scope': 'legal status',
    'v2.berichte.aiact.guide.path': 'decision path',
    'v2.berichte.aiact.guide.obligations': 'review items',
    'v2.berichte.aiact.guide.fria': 'fundamental rights impact assessment',
    'v2.berichte.aiact.guide.dora': 'DORA evidence',
    'v2.berichte.aiact.guide.measures': 'measures',
    'v2.berichte.aiact.guide.sources': 'legal sources',
    'v2.berichte.aiact.guide.docInfo': 'verification codes',
    'v2.berichte.aiact.guide.approval': 'approval record',
    'v2.berichte.aiact.keyAlone': 'The result of the classification is “{0}”.',
    'v2.berichte.aiact.keyAloneNone':
      'The result of the classification is “{0}”; no obligation groups are derived.',
    'v2.berichte.aiact.limits':
      'The classification and the status of the requirements rest on self-declaration and were not independently verified. Evidence was not inspected. Deadlines come from the norm calendar of the application.',
    'v2.berichte.aiact.basisPath':
      'The basis is the answers in the review path of the application (questions: {0}) and the norm calendar, each as of {1}.',
    'v2.berichte.aiact.obLead': 'Each obligation group lists its review items with their status.',
    'v2.berichte.aiact.obLeadNotes':
      'Each obligation group lists its review items with status and evidence.',
    'v2.berichte.aiact.obNow': '{0} of {1} requirements applicable now are marked as fulfilled.',
    'v2.berichte.aiact.obLater':
      '{0} of {1} requirements applicable later are marked as fulfilled.',
    'v2.berichte.aiact.obLaterOrOpen':
      '{0} of {1} requirements with later or open applicability are marked as fulfilled.',
    'v2.berichte.aiact.obNote':
      'Application dates and deadlines come from the norm calendar; an open item is not evidenced.',
    'v2.berichte.aiact.confirmedBy': 'Confirmed by {0}',
    'v2.berichte.aiact.confirmedOn': 'Confirmed by {0} on {1}',
    'v2.berichte.aiact.measuresBack': 'The column “{0}” leads back to the obligation group.',
    'v2.berichte.aiact.chipFriaPartial': 'Fundamental rights impact assessment partly documented',
    // Word report
    'v2.berichte.word.empty':
      'This assessment has no contents for a report yet. Once you have started a check, you can select here what the report contains.',
    'v2.berichte.word.noneRelevant': 'No threat is classified as relevant.',
    'v2.berichte.aiact.friaPartial':
      'Under the current classification the obligation under Art. 27 has applied since {0}; {1} of {2} entries are documented.',
    'v2.berichte.aiact.friaPartialLater':
      'Under the current classification the obligation under Art. 27 applies from {0}; {1} of {2} entries are documented.',
    // GDPR report
    'v2.berichte.gdpr.guide.summary':
      'result of the DPIA determination, recommended actions and checkpoints',
    'v2.berichte.gdpr.guide.status': 'status of the assessment',
    'v2.berichte.gdpr.guide.scope': 'review framework',
    'v2.berichte.gdpr.guide.dpia': 'DPIA determination with derivation',
    'v2.berichte.gdpr.guide.ropa': 'details for the record',
    'v2.berichte.gdpr.guide.answers': 'all answers',
    'v2.berichte.gdpr.guide.plausibility': 'plausibility notes',
    'v2.berichte.gdpr.guide.roles': 'status of the obligations',
    'v2.berichte.gdpr.guide.crosswalk': 'dual regulation',
    'v2.berichte.gdpr.guide.measures': 'measures',
    'v2.berichte.gdpr.guide.sources': 'legal status',
    'v2.berichte.gdpr.guide.docInfo': 'verification codes',
    'v2.berichte.gdpr.guide.approval': 'approval record',
    'v2.berichte.gdpr.kpiWpRef': 'weighting in Chapter {0}',
    'v2.berichte.gdpr.resultTriggersRef': 'Chapter {0} lists them individually.',
    'v2.berichte.gdpr.dpiaOnce': 'Each item appears only here; Chapter {0} refers to this chapter.',
    'v2.berichte.gdpr.ansDpia': 'The questions on the DPIA obligation appear only in Chapter {0}.',
    'v2.berichte.gdpr.limitsDpia':
      'Whether the DPIA is sound in substance is not the subject of this report.',
    'v2.berichte.gdpr.limitsDpiaContents':
      'Whether the DPIA is sound in substance is not the subject of this report; it only reproduces the answers on its minimum contents.',
    'v2.berichte.gdpr.limitsRopa':
      'The details for the record of processing activities are a comparison, not a maintained record.',
    // AI Risk Check, PDF: statements that follow what was used and which chapters are written
    'v2.berichte.pdf.highRisks': 'High and critical residual risks',
    'v2.berichte.pdf.ledeRisks': 'Critical residual risks: {0}, high residual risks: {1}.',
    'v2.berichte.pdf.ledeRisksNone': 'No residual risk is above the medium level.',
    'v2.berichte.pdf.ledeRating': 'The reduction rests on the judgment recorded in the assessment.',
    'v2.berichte.pdf.ledeNoneRelevant':
      'The threat catalog is fully processed. No threat is relevant to the system.',
    'v2.berichte.pdf.topInherent': 'Highest inherent risks',
    'v2.berichte.pdf.matrix': 'Risk matrix',
    'v2.berichte.pdf.topRegister': 'All residual risks are listed in the risk register.',
    'v2.berichte.pdf.actionOpen':
      'Evaluate the {0} open catalog entries or mark them as not relevant with a justification.',
    'v2.berichte.pdf.actionOpenOne':
      'Evaluate the open catalog entry or mark it as not relevant with a justification.',
    'v2.berichte.pdf.actionOpenAppendix': 'They are listed in Appendix\u00a0{0}.',
    'v2.berichte.pdf.actionOpenAppendixOne': 'It is listed in Appendix\u00a0{0}.',
    'v2.berichte.pdf.actionAssess': 'Complete the open assessments in the AI Risk Check.',
    'v2.berichte.pdf.actionEffect': 'Check the effectiveness of {0} implemented measures.',
    'v2.berichte.pdf.actionEffectOne': 'Check the effectiveness of 1 implemented measure.',
    'v2.berichte.pdf.threats': 'Relevant threats of this assessment.',
    'v2.berichte.pdf.threatsByResidual': 'Relevant threats in descending order of residual risk.',
    'v2.berichte.pdf.threatsByInherent': 'Relevant threats in descending order of inherent risk.',
    'v2.berichte.pdf.toCards': 'The detail column leads to the assessment.',
    'v2.berichte.pdf.toMeasures': 'The measure IDs lead to the measure register.',
    'v2.berichte.pdf.cardTexts':
      'Catalog texts appear as summaries, information from the assessment in full.',
    'v2.berichte.pdf.unchanged': 'There are no changes compared with the baseline.',
    'v2.berichte.pdf.detailsInChapter': 'Chapter\u00a0{0} contains the details.',
    'v2.berichte.pdf.systemProfile': 'Guided system profile',
    'v2.berichte.pdf.systemProfileChapter': 'Guided system profile (answers in chapter\u00a0{0})',
    // Workbooks and evidence package
    'v2.berichte.dialog.subBundle':
      'You can select the reports of the checks that were used. The machine-readable state of the entire assessment is always included.',
    'v2.berichte.dialog.empty': 'There are no contents to select yet.',
    'v2.berichte.word.rated':
      'The residual risk of {rated} of the {relevant} relevant threats has been evaluated.',
  },
};
