/**
 * @file data/eu-ai-act/high-risk-content.js
 * @description Reviewed EU AI Act high-risk guidance copy.
 *
 * These descriptions and examples are applied by the normal locale layer in
 * every build.
 */

export const EU_AI_ACT_HIGH_RISK_CONTENT_DE = Object.freeze({
  questions: {
    HR1: {
      options: {
        machinery: {
          description:
            'Die Verordnung (EU) 2026/1744 verschiebt die Maschinenverordnung (EU) 2023/1230 von Anhang I Abschnitt A nach Abschnitt B; die veröffentlichte Bewertung verwendet unmittelbar diese Inkraft-Schicht.',
          example:
            'Ein KI-gestütztes Kamerasystem stoppt eine Industriemaschine beim Betreten des Gefahrenbereichs; nach dem Omnibus wird der Produktrechtsakt in Abschnitt B geführt.',
        },
        civilAviation: {
          description:
            'Erfasst KI-Systeme, die in Produkten oder Prozessen der Sicherheit der Zivilluftfahrt nach VO (EG) Nr. 300/2008 eingesetzt werden und sicherheitsrelevante Prüf-, Erkennungs- oder Kontrollfunktionen unterstützen.',
          example:
            'KI-gestützte Auswertung von Sicherheitskontrollbildern am Flughafen, wenn das Ergebnis für die Sicherheitskontrolle verwendet wird.',
        },
        twoThreeWheelVehicles: {
          description:
            'Betrifft KI in zwei- oder dreirädrigen Fahrzeugen und vierrädrigen Leichtfahrzeugen, wenn die KI eine sicherheitsrelevante Fahrzeugfunktion beeinflusst.',
          example:
            'KI-basiertes Stabilitäts- oder Kollisionswarnsystem für ein motorisiertes Zweirad.',
        },
        agriculturalVehicles: {
          description:
            'Betrifft KI in land- und forstwirtschaftlichen Fahrzeugen, soweit sie Teil einer sicherheitsrelevanten Funktion des Fahrzeugs ist.',
          example:
            'Hinderniserkennung, die einen autonomen Traktor stoppt, wenn sich eine Person im Fahrweg befindet.',
        },
        marineEquipment: {
          description:
            'Betrifft KI in Schiffsausrüstung, die unter die Richtlinie über Schiffsausrüstung fällt und für Sicherheit, Navigation oder Gefahrenvermeidung relevant ist.',
          example:
            'KI-gestützte Kollisionswarnung oder Navigationsunterstützung als Teil zertifizierungspflichtiger Schiffsausrüstung.',
        },
        railInteroperability: {
          description:
            'Betrifft KI-Systeme in Teilsystemen oder Komponenten des Eisenbahnsystems, die Interoperabilität oder sicheren Betrieb beeinflussen.',
          example:
            'KI-gestützte Erkennung von Signal- oder Streckenanomalien, deren Ergebnis den sicheren Bahnbetrieb beeinflusst.',
        },
        motorVehicles: {
          description:
            'Betrifft KI in Kraftfahrzeugen, Kraftfahrzeuganhängern sowie Systemen und Komponenten, wenn die KI eine regulierte sicherheitsrelevante Funktion übernimmt oder beeinflusst.',
          example:
            'Fahrassistenz, die Brems-, Lenk- oder Warnfunktionen eines Fahrzeugs sicherheitsrelevant beeinflusst.',
        },
        civilAviationSafety: {
          description:
            'Die KI ist Sicherheitsbauteil eines unbemannten Luftfahrzeugs oder seiner Motoren, Propeller, Teile oder Ausrüstung zur Fernsteuerung (Anhang I Nr. 20). Bemannte Luftfahrzeuge erfasst Nr. 20 nicht.',
          example:
            'KI-gestützte Flugsteuerungs- oder Kollisionsvermeidungsfunktion einer Drohne, die sicherheitsrelevante Entscheidungen vorbereitet.',
        },
        none: {
          description:
            'Keine der in Anhang I Abschnitt B genannten Sektorsicherheitsvorschriften ist einschlägig.',
          example:
            'Ein rein internes Textklassifikationssystem ohne Bezug zu Luftfahrt, Schienenverkehr, Fahrzeugen oder Schiffsausrüstung.',
        },
      },
    },
    HR2: {
      options: {
        machinery: {
          description:
            'Erfasst Maschinen oder Sicherheitsbauteile von Maschinen, wenn das KI-System selbst ein reguliertes Produkt ist oder eine Sicherheitsfunktion des Produkts erfüllt.',
          example:
            'Ein KI-gestütztes Kamerasystem stoppt eine Industriemaschine automatisch, wenn eine Person den Gefahrenbereich betritt.',
        },
        toys: {
          description:
            'Betrifft Spielzeug, wenn KI Verhalten, Interaktion oder Sicherheitsfunktionen so steuert, dass die Gesundheit oder Sicherheit von Kindern betroffen sein kann.',
          example:
            'Ein vernetztes Spielzeug begrenzt KI-gesteuert Bewegungen, Temperatur oder Geschwindigkeit, um gefährliche Zustände zu vermeiden.',
        },
        recreationalCraft: {
          description:
            'Betrifft Sportboote und Wassermotorräder, wenn KI Teil einer sicherheitsrelevanten Funktion des Fahrzeugs oder seiner Ausrüstung ist.',
          example:
            'KI-gestützte Kollisionswarnung oder automatische Kurskorrektur in einem Sportboot.',
        },
        lifts: {
          description:
            'Betrifft Aufzüge und Sicherheitsbauteile von Aufzügen, wenn KI die sichere Bewegung, Türsteuerung oder Personenerkennung beeinflusst.',
          example:
            'KI erkennt Personen im Türbereich und verhindert das Schließen oder Anfahren des Aufzugs.',
        },
        atex: {
          description:
            'Betrifft Geräte und Schutzsysteme zur Verwendung in explosionsgefährdeten Bereichen, wenn KI Schutz-, Überwachungs- oder Abschaltfunktionen übernimmt.',
          example:
            'KI bewertet Sensordaten in einer Anlage und löst eine Abschaltung aus, wenn Explosionsgefahr erkannt wird.',
        },
        radioEquipment: {
          description:
            'Betrifft Funkanlagen, wenn KI regulierte Funk-, Sicherheits- oder Konformitätsfunktionen beeinflusst.',
          example:
            'Adaptive KI-Steuerung verändert Sendeleistung oder Frequenznutzung, um Störungen sicherheitsrelevant zu vermeiden.',
        },
        pressureEquipment: {
          description:
            'Betrifft Druckgeräte und Baugruppen, wenn KI Druck-, Temperatur- oder Zustandsdaten für sicherheitsrelevante Steuerungen auswertet.',
          example:
            'KI erkennt ein gefährliches Druckmuster und aktiviert eine Entlastungs- oder Abschaltfunktion.',
        },
        cablewayInstallations: {
          description:
            'Betrifft Seilbahnen und Sicherheitsbauteile von Seilbahnen, wenn KI den sicheren Betrieb, die Überwachung oder Notabschaltung unterstützt.',
          example:
            'KI bewertet Seilspannung und Wetterdaten und empfiehlt oder löst eine sicherheitsrelevante Betriebsunterbrechung aus.',
        },
        ppe: {
          description:
            'Betrifft persönliche Schutzausrüstung, wenn KI eine Schutzfunktion steuert oder deren Ausfall die Schutzwirkung beeinträchtigen kann.',
          example:
            'Ein KI-gestützter Schutzhelm warnt vor gefährlichen Gasen oder erkennt Sturz- und Aufprallrisiken.',
        },
        gaseousAppliances: {
          description:
            'Betrifft Gasverbrauchseinrichtungen, wenn KI Verbrennung, Gaszufuhr oder Abschaltfunktionen sicherheitsrelevant beeinflusst.',
          example:
            'KI überwacht Verbrennungsparameter und schaltet ein Gerät bei gefährlichen Abweichungen ab.',
        },
        medicalDevices: {
          description:
            'Betrifft Medizinprodukte, wenn das KI-System selbst Medizinprodukt ist oder als Sicherheitskomponente eines Medizinprodukts eingesetzt wird.',
          example:
            'KI unterstützt die Diagnose oder Priorisierung medizinischer Befunde in einem CE-pflichtigen Medizinprodukt.',
        },
        ivdMedicalDevices: {
          description:
            'Betrifft In-vitro-Diagnostika, wenn KI Labor-, Proben- oder Befunddaten auswertet und diagnostische Entscheidungen vorbereitet oder beeinflusst.',
          example:
            'KI klassifiziert Laborwerte oder Probenbilder und unterstützt die medizinische Befundung.',
        },
        none: {
          description:
            'Keine der in Anhang I Abschnitt A genannten Produktsicherheitsvorschriften ist für das KI-System oder das Produkt einschlägig.',
          example:
            'Ein internes Planungs- oder Textassistenzsystem ohne Bezug zu einem regulierten Produkt oder Sicherheitsbauteil.',
        },
      },
    },
    HR3: {
      options: {
        requiredHealthSafety: {
          description:
            'Die einschlägige EU-Harmonisierungsrechtsvorschrift verlangt wegen Gesundheits- oder Sicherheitsrisiken eine Bewertung des Produkts oder Sicherheitsbauteils durch eine unabhängige benannte Stelle.',
          example:
            'Ein KI-gestütztes Medizinprodukt benötigt eine Konformitätsbewertung durch eine benannte Stelle.',
        },
        requiredNonHealthSafetyOnly: {
          description:
            'Eine Drittstellenbewertung ist ausschließlich wegen anderer Risiken erforderlich, etwa Funkfrequenznutzung oder elektromagnetischer Störungen ohne Gesundheits- oder Sicherheitswirkung; Art. 6(1c) behandelt diesen Grund gesondert.',
          example:
            'Eine Funkanlage benötigt eine Drittstellenbewertung allein wegen Anforderungen an die Frequenznutzung, während keine Gesundheits- oder Sicherheitsfunktion betroffen ist.',
        },
        notRequired: {
          description:
            'Die einschlägige Produktsicherheitsvorschrift verlangt für den konkreten Pfad keine Drittstellenbewertung und erlaubt Selbstbewertung oder interne Fertigungskontrolle.',
          example:
            'Ein Produkt fällt zwar unter eine Harmonisierungsrechtsvorschrift, aber der konkrete Konformitätsbewertungspfad erfordert keine Drittstelle.',
        },
        unknown: {
          description:
            'Sektorrecht, Konformitätsbewertungspfad oder Grund für die Beteiligung einer Drittstelle sind noch nicht belastbar bestimmt und müssen rechtlich bzw. produktrechtlich geprüft werden.',
          example:
            'Die Produktkategorie ist bekannt, aber Modul, Risikogrund und Pflicht zur Beteiligung einer benannten Stelle sind noch nicht dokumentiert.',
        },
      },
    },
    HR4: {
      options: {
        biometrics: {
          description:
            'Erfasst zulässige hochriskante Biometrie nach Anhang III: biometrische Fernidentifizierung, biometrische Kategorisierung anhand sensibler oder geschützter Merkmale sowie Emotionserkennung, soweit nicht bereits nach Art. 5 verboten. Nicht erfasst ist die biometrische Verifizierung, deren einziger Zweck darin besteht, die angegebene Identität einer Person zu bestätigen.',
          example:
            'Ein System identifiziert Personen aus der Ferne in einem zulässigen Sicherheitskontext oder analysiert Emotionen außerhalb verbotener Arbeits- oder Bildungskontexte.',
        },
        criticalInfrastructure: {
          description:
            'Betrifft KI als Sicherheitskomponente bei Verwaltung oder Betrieb kritischer digitaler Infrastruktur, Straßenverkehr oder Versorgung mit Wasser, Gas, Wärme oder Strom.',
          example:
            'KI erkennt Störungen im Stromnetz oder priorisiert Ampelschaltungen, wenn Fehlentscheidungen die Sicherheit beeinträchtigen können.',
        },
        education: {
          description:
            'Betrifft Zugang, Zulassung, Bewertung von Lernergebnissen, Einstufung in Bildungsniveaus oder Überwachung verbotenen Verhaltens in Prüfungen.',
          example:
            'Automatische Bewertung von Prüfungsantworten oder Rangfolge von Bewerbungen für einen Studienplatz.',
        },
        employment: {
          description:
            'Betrifft Recruiting, Auswahl, Entscheidungen über Arbeitsbedingungen, Beförderung, Kündigung, die Zuweisung von Aufgaben aufgrund des individuellen Verhaltens oder persönlicher Merkmale oder Eigenschaften sowie Beobachtung oder Bewertung von Beschäftigten. Reine Bedarfs- oder Schichtplanung ohne Bezug auf Verhalten oder persönliche Merkmale fällt nicht unter die Aufgabenzuweisung.',
          example:
            'Ein System sortiert Bewerbungen vor oder teilt Schichten nach individueller Leistung zu.',
        },
        essentialPublicServices: {
          description:
            'Betrifft Anspruch, Zugang, Kürzung, Widerruf oder Rückforderung wesentlicher öffentlicher Unterstützungsleistungen und Dienste.',
          example:
            'KI priorisiert oder bewertet Anträge auf Sozialleistungen oder öffentliche Unterstützungsdienste.',
        },
        essentialCredit: {
          description:
            'Betrifft Kreditwürdigkeitsbewertung oder Kreditscoring natürlicher Personen, soweit es nicht nur um Betrugserkennung geht.',
          example:
            'KI bewertet die Bonität einer Person für einen Kredit oder erstellt einen individuellen Kreditscore.',
        },
        essentialInsurance: {
          description:
            'Betrifft Risikobewertung oder Preisbildung für Lebens- oder Krankenversicherungen natürlicher Personen.',
          example:
            'KI berechnet eine individuelle Prämie oder Risikoklasse für eine Krankenversicherung.',
        },
        emergencyServices: {
          description:
            'Betrifft Bewertung und Klassifizierung von Notrufen, Entsendung oder Priorisierung von Not- und Rettungsdiensten sowie Systeme für die Triage von Patienten bei der Notfallversorgung.',
          example:
            'KI priorisiert Notrufe, empfiehlt die Reihenfolge der Entsendung von Einsatzkräften oder ordnet Patienten in der Notaufnahme Dringlichkeitsstufen zu.',
        },
        essentialServices: {
          description:
            'Legacy-Sammelkategorie für importierte Assessments zu Anhang III Nr. 5. Neue Assessments sollten 5(a), 5(b), 5(c) oder 5(d) konkret auswählen.',
          example:
            'Ein importiertes Alt-Assessment verweist pauschal auf Kreditwürdigkeit, Versicherung, Sozialleistungen oder Notfallpriorisierung.',
        },
        lawEnforcement: {
          description:
            'Betrifft KI durch oder für Strafverfolgungsbehörden, und zwar zur Bewertung des Risikos, Opfer von Straftaten zu werden, als Lügendetektor, zur Bewertung der Verlässlichkeit von Beweismitteln, zur Bewertung des Risikos einer Straftat oder eines Rückfalls oder zur Profilerstellung.',
          example:
            'KI bewertet das Rückfallrisiko einer Person oder unterstützt die Bewertung der Zuverlässigkeit von Beweisen.',
        },
        migration: {
          description:
            'Durch oder für zuständige Behörden: Lügendetektoren und ähnliche Instrumente (a), Bewertung von Risiken einreisender oder eingereister Personen (b), Unterstützung bei der Prüfung von Asyl- und Visumanträgen sowie Aufenthaltstiteln (c) und Aufdeckung, Anerkennung oder Identifizierung natürlicher Personen (d). Die Überprüfung von Reisedokumenten ist von Buchst. d ausgenommen.',
          example:
            'KI unterstützt eine Visum- oder Asylentscheidung oder identifiziert Personen bei der Grenzkontrolle.',
        },
        justice: {
          description:
            'Betrifft KI durch oder für Gerichte und vergleichbare Streitbeilegungsstellen bei Recherche, Auslegung von Tatsachen und Recht oder Rechtsanwendung; außerdem Systeme, die Wahlen, Referenden oder das Wahlverhalten beeinflussen sollen, außer Werkzeugen, deren Ausgaben Personen nicht direkt ausgesetzt sind.',
          example:
            'KI schlägt relevante Rechtsprechung für eine Entscheidung vor oder personalisiert politische Botschaften mit Einfluss auf Wahlverhalten.',
        },
        none: {
          description:
            'Keine der in Anhang III genannten Hochrisiko-Verwendungsbereiche ist einschlägig.',
          example:
            'Ein internes System fasst technische Dokumentation zusammen, ohne Entscheidungen über Personen, Zugang, Sicherheit oder Grundrechte zu beeinflussen.',
        },
      },
    },
    HR5: {
      options: {
        yes: {
          description:
            'Es besteht ein erhebliches Risiko für Gesundheit, Sicherheit oder Grundrechte, das System beeinflusst Entscheidungsergebnisse wesentlich oder führt Profiling natürlicher Personen durch. Die Ausnahme nach Art. 6 Abs. 3 greift dann nicht.',
          example:
            'Ein Bewerberranking beeinflusst die Auswahlentscheidung wesentlich, oder ein System bewertet individuelle Leistungs-, Verhaltens- oder Bonitätsprofile.',
        },
        narrowProceduralTask: {
          description:
            'Das System erfüllt ausschließlich eine eng begrenzte verfahrensbezogene Aufgabe und ersetzt keine regulierte Bewertung.',
          example:
            'Ein Tool formatiert oder sortiert Unterlagen, ohne die fachliche Entscheidung über eine Person zu beeinflussen.',
        },
        humanOutputImprovement: {
          description:
            'Das System verbessert nur bereits menschlich erstellte Ergebnisse und ersetzt oder beeinflusst die menschliche Bewertung nicht.',
          example:
            'Ein Tool prüft einen von Menschen erstellten Text auf formale Konsistenz, ohne eine Entscheidung vorzuschlagen.',
        },
        patternDetection: {
          description:
            'Das System erkennt Entscheidungsmuster oder Abweichungen von früheren Entscheidungsmustern und soll die abgeschlossene menschliche Bewertung nicht ohne angemessene menschliche Überprüfung ersetzen oder beeinflussen.',
          example:
            'Ein Werkzeug prüft nachträglich, ob eine Lehrkraft von ihrem bisherigen Bewertungsmuster abgewichen ist, und meldet mögliche Unstimmigkeiten zur Nachprüfung.',
        },
        preparatoryTask: {
          description:
            'Das System erledigt nur eine vorbereitende Aufgabe vor einer regulierten Bewertung.',
          example:
            'Ein Tool anonymisiert Daten oder extrahiert Metadaten, bevor ein Mensch die eigentliche Bewertung vornimmt.',
        },
        noSignificantRisk: {
          description:
            'Die Anbieterbewertung belegt, dass das System kein erhebliches Risiko für Gesundheit, Sicherheit oder Grundrechte verursacht und Entscheidungsergebnisse nicht wesentlich beeinflusst.',
          example:
            'Die Dokumentation erklärt Zweck, Grenzen, Entscheidungswirkung und verbleibende Risiken und kommt nachvollziehbar zu keinem erheblichen Risiko.',
        },
        noProfiling: {
          description:
            'Das System führt kein Profiling natürlicher Personen durch; bei Profiling ist die Ausnahme ausgeschlossen.',
          example:
            'Es werden keine individuellen Verhaltens-, Leistungs-, Bonitäts- oder Präferenzprofile gebildet.',
        },
        documentedAssessment: {
          description:
            'Die Bewertung nach Art. 6 Abs. 3 ist dokumentiert und kann Behörden auf Anfrage vorgelegt werden.',
          example:
            'Die Produktakte enthält Zweck, Ausnahmegrund, No-Profiling-Nachweis und Freigabe der Rechts-/Compliance-Prüfung.',
        },
      },
    },
    HR6: {
      options: {
        machinery: {
          description:
            'Das Produkt ist eine Maschine oder enthält ein Sicherheitsbauteil einer Maschine; die KI erfüllt eine Sicherheitsfunktion oder ihr Ausfall kann Gesundheit, Sicherheit oder Eigentum gefährden.',
          example:
            'Ein KI-Vision-System stoppt die Maschine, wenn Personen im Gefahrenbereich erkannt werden.',
        },
        toys: {
          description:
            'Das Produkt ist Spielzeug, und die KI beeinflusst eine Funktion, deren Ausfall die Sicherheit von Kindern gefährden kann.',
          example:
            'Ein Spielzeugroboter nutzt KI, um Bewegung, Abstand oder Temperatur sicherheitsrelevant zu begrenzen.',
        },
        recreationalCraft: {
          description:
            'Das Produkt ist ein Sportboot oder Wassermotorrad, und die KI ist Teil einer sicherheitsrelevanten Steuerungs-, Warn- oder Navigationsfunktion.',
          example:
            'KI erkennt Kollisionsrisiken und unterstützt eine automatische Warnung oder Kurskorrektur.',
        },
        lifts: {
          description:
            'Das Produkt ist ein Aufzug oder Sicherheitsbauteil eines Aufzugs, und die KI beeinflusst sichere Bewegung, Türsteuerung oder Personenerkennung.',
          example:
            'KI erkennt Personen im Türbereich und verhindert das Schließen der Türen oder das Anfahren.',
        },
        atex: {
          description:
            'Das Produkt ist für explosionsgefährdete Bereiche bestimmt, und die KI übernimmt Schutz-, Überwachungs- oder Abschaltfunktionen.',
          example:
            'KI erkennt gefährliche Gas- oder Temperaturmuster und aktiviert eine Schutzabschaltung.',
        },
        radioEquipment: {
          description:
            'Das Produkt ist eine Funkanlage, und die KI beeinflusst regulierte Funk-, Sicherheits- oder Konformitätsfunktionen.',
          example:
            'KI passt Sendeleistung oder Frequenznutzung an, um sicherheitsrelevante Störungen zu vermeiden.',
        },
        pressureEquipment: {
          description:
            'Das Produkt ist ein Druckgerät oder eine Baugruppe, und die KI steuert oder überwacht sicherheitsrelevante Druck- oder Temperaturfunktionen.',
          example:
            'KI erkennt gefährliche Druckabweichungen und löst Entlastung oder Abschaltung aus.',
        },
        cablewayInstallations: {
          description:
            'Das Produkt ist eine Seilbahn oder ein Sicherheitsbauteil, und die KI beeinflusst Überwachung, Betrieb oder Notabschaltung.',
          example:
            'KI bewertet Sensordaten zur Seilspannung und löst bei kritischen Mustern eine Sicherheitsreaktion aus.',
        },
        ppe: {
          description:
            'Das Produkt ist persönliche Schutzausrüstung, und die KI ist für die Schutzwirkung oder eine sicherheitsrelevante Warnung wesentlich.',
          example:
            'Ein KI-gestützter Schutzhelm erkennt gefährliche Gase oder warnt vor Aufprallrisiken.',
        },
        gaseousAppliances: {
          description:
            'Das Produkt ist eine Gasverbrauchseinrichtung, und die KI beeinflusst Verbrennung, Gaszufuhr oder sicherheitsrelevante Abschaltung.',
          example:
            'KI überwacht Verbrennungsparameter und stoppt das Gerät bei gefährlichen Abweichungen.',
        },
        medicalDevices: {
          description:
            'Das Produkt ist ein Medizinprodukt, und die KI ist selbst Medizinprodukt oder Sicherheitskomponente eines Medizinprodukts.',
          example:
            'KI priorisiert medizinische Befunde oder unterstützt eine Diagnosefunktion innerhalb eines Medizinprodukts.',
        },
        ivdMedicalDevices: {
          description:
            'Das Produkt ist ein In-vitro-Diagnostikum, und die KI wertet Proben-, Labor- oder Befunddaten für diagnostische Zwecke aus.',
          example:
            'KI klassifiziert Probenbilder oder Laborwerte und unterstützt die medizinische Befundung.',
        },
        civilAviation: {
          description:
            'Das Produkt ist Ausrüstung der Luftsicherheit nach der Verordnung (EG) Nr. 300/2008 (Anhang I Abschnitt B).',
          example: 'KI wertet Bilder der Gepäckkontrolle an einem Flughafen aus.',
        },
        twoThreeWheelVehicles: {
          description:
            'Das Produkt ist ein zwei- oder dreirädriges oder leichtes vierrädriges Fahrzeug oder ein Bauteil dafür (Anhang I Abschnitt B).',
          example: 'Ein KI-gestütztes Stabilitäts- oder Kollisionswarnsystem eines Motorrads.',
        },
        agriculturalVehicles: {
          description:
            'Das Produkt ist ein land- oder forstwirtschaftliches Fahrzeug oder ein Bauteil dafür (Anhang I Abschnitt B).',
          example: 'Eine Hinderniserkennung hält einen autonomen Traktor an, wenn eine Person im Fahrweg steht.',
        },
        marineEquipment: {
          description:
            'Das Produkt ist Schiffsausrüstung nach der Richtlinie 2014/90/EU (Anhang I Abschnitt B).',
          example: 'Eine KI-gestützte Kollisionswarnung als Teil zulassungspflichtiger Schiffsausrüstung.',
        },
        railInteroperability: {
          description:
            'Das Produkt ist ein Teilsystem oder eine Komponente des Eisenbahnsystems (Anhang I Abschnitt B).',
          example: 'KI erkennt Signale oder Hindernisse auf der Strecke und beeinflusst den Bahnbetrieb.',
        },
        motorVehicles: {
          description:
            'Das Produkt ist ein Kraftfahrzeug, ein Anhänger oder ein System oder Bauteil dafür (Anhang I Abschnitt B).',
          example: 'Eine Fahrassistenz greift in Bremsen oder Lenkung ein.',
        },
        civilAviationSafety: {
          description:
            'Das Produkt ist ein unbemanntes Luftfahrzeug oder gehört zu dessen Motoren, Propellern, Teilen oder Ausrüstung zur Fernsteuerung (Anhang I Abschnitt B). Bemannte Luftfahrzeuge sind nicht erfasst.',
          example: 'Die KI-gestützte Kollisionsvermeidung einer Drohne.',
        },
        none: {
          description: 'Das Produkt fällt unter keinen der in Anhang I genannten Rechtsakte.',
          example: 'Ein Büromöbel mit KI-gestützter Belegungsanzeige.',
        },
      },
    },
  },
});

export const EU_AI_ACT_HIGH_RISK_CONTENT_EN = Object.freeze({
  questions: {
    HR1: {
      options: {
        machinery: {
          description:
            'Regulation (EU) 2026/1744 moves Regulation (EU) 2023/1230 on machinery from Annex I, Section A to Section B; the published assessment uses this in-force layer directly.',
          example:
            'An AI vision system stops industrial machinery when a person enters the danger zone; after the amendment, the product law is listed in Section B.',
        },
        civilAviation: {
          description:
            'Covers AI systems used in civil aviation security products or processes where the AI supports safety-relevant screening, detection, or control functions.',
          example:
            'AI-assisted screening-image analysis at an airport where the output is used in the security control process.',
        },
        twoThreeWheelVehicles: {
          description:
            'Covers AI in two- or three-wheel vehicles and quadricycles when the AI affects a safety-relevant vehicle function.',
          example:
            'AI-based stability or collision-warning functionality for a powered two-wheel vehicle.',
        },
        agriculturalVehicles: {
          description:
            'Covers AI in agricultural and forestry vehicles where it forms part of a safety-relevant vehicle function.',
          example:
            'Obstacle detection that stops an autonomous tractor when a person is in its path.',
        },
        marineEquipment: {
          description:
            'Covers AI in marine equipment where it is relevant to safety, navigation, or hazard avoidance.',
          example:
            'AI-assisted collision warning or navigation support as part of certified marine equipment.',
        },
        railInteroperability: {
          description:
            'Covers AI systems in rail subsystems or components that affect interoperability or safe operation.',
          example:
            'AI-assisted detection of signal or track anomalies where the output affects safe rail operation.',
        },
        motorVehicles: {
          description:
            'Covers AI in motor vehicles, trailers, systems, and components where the AI performs or affects a regulated safety-relevant function.',
          example:
            'Driver assistance that influences braking, steering, or warning functions in a safety-relevant way.',
        },
        civilAviationSafety: {
          description:
            'The AI is a safety component of an unmanned aircraft or of its engines, propellers, parts or equipment to control it remotely (Annex I, point 20). Point 20 does not cover manned aircraft.',
          example: 'AI-assisted flight control or collision-avoidance functionality in a drone.',
        },
        none: {
          description: 'None of the sector-specific safety laws in Annex I, Section B is relevant.',
          example:
            'An internal text-classification system with no connection to aviation, rail, vehicles, or marine equipment.',
        },
      },
    },
    HR2: {
      options: {
        machinery: {
          description:
            'Covers machinery or machinery safety components where the AI system is itself a regulated product or performs a product safety function.',
          example:
            'An AI vision system stops industrial machinery when a person enters the danger zone.',
        },
        toys: {
          description:
            'Covers toys where AI controls behaviour, interaction, or safety functions that may affect child health or safety.',
          example:
            'A connected toy uses AI to limit movement, temperature, or speed to prevent unsafe conditions.',
        },
        recreationalCraft: {
          description:
            'Covers recreational craft and personal watercraft where AI forms part of a safety-relevant vehicle or equipment function.',
          example:
            'AI-assisted collision warning or automatic course correction in a recreational craft.',
        },
        lifts: {
          description:
            'Covers lifts and lift safety components where AI affects safe movement, door control, or person detection.',
          example:
            'AI detects people in the door area and prevents the lift from closing or moving.',
        },
        atex: {
          description:
            'Covers equipment and protective systems for potentially explosive atmospheres where AI performs protection, monitoring, or shutdown functions.',
          example:
            'AI evaluates plant sensor data and triggers shutdown when explosion risk is detected.',
        },
        radioEquipment: {
          description:
            'Covers radio equipment where AI affects regulated radio, safety, or conformity functions.',
          example:
            'Adaptive AI changes transmission power or frequency use to avoid safety-relevant interference.',
        },
        pressureEquipment: {
          description:
            'Covers pressure equipment and assemblies where AI evaluates pressure, temperature, or condition data for safety-relevant control.',
          example:
            'AI detects a dangerous pressure pattern and activates relief or shutdown functionality.',
        },
        cablewayInstallations: {
          description:
            'Covers cableway installations and safety components where AI supports safe operation, monitoring, or emergency shutdown.',
          example:
            'AI evaluates cable tension and weather data and recommends or triggers a safety stop.',
        },
        ppe: {
          description:
            'Covers personal protective equipment where AI controls a protective function or where AI failure may impair protection.',
          example:
            'An AI-assisted safety helmet warns of dangerous gases or detects fall and impact risks.',
        },
        gaseousAppliances: {
          description:
            'Covers appliances burning gaseous fuels where AI affects combustion, gas supply, or safety shutdown functions.',
          example:
            'AI monitors combustion parameters and shuts down an appliance when unsafe deviations occur.',
        },
        medicalDevices: {
          description:
            'Covers medical devices where the AI system is itself a medical device or a safety component of a medical device.',
          example:
            'AI supports diagnosis or prioritisation of medical findings in a CE-regulated medical device.',
        },
        ivdMedicalDevices: {
          description:
            'Covers in vitro diagnostic medical devices where AI evaluates laboratory, sample, or finding data and prepares or affects diagnostic decisions.',
          example:
            'AI classifies laboratory values or sample images and supports medical interpretation.',
        },
        none: {
          description:
            'None of the Annex I, Section A product safety laws is relevant to the AI system or product.',
          example:
            'An internal planning or text-assistance system with no link to a regulated product or safety component.',
        },
      },
    },
    HR3: {
      options: {
        requiredHealthSafety: {
          description:
            'The relevant EU harmonisation legislation requires an independent notified body to assess the product or safety component because of health or safety risks.',
          example:
            'An AI-assisted medical device requires conformity assessment by a notified body.',
        },
        requiredNonHealthSafetyOnly: {
          description:
            'Third-party assessment is required solely for other risks, such as radio-spectrum use or electromagnetic interference without health or safety effects; Article 6(1c) treats that reason separately.',
          example:
            'Radio equipment requires third-party assessment only for spectrum-use requirements, while no health or safety function is involved.',
        },
        notRequired: {
          description:
            'The relevant product safety legislation does not require third-party assessment for the specific route and permits self-assessment or internal production control.',
          example:
            'The product is regulated, but the specific conformity route does not require third-party assessment.',
        },
        unknown: {
          description:
            'The sector law, conformity-assessment route, or reason for third-party involvement has not yet been established and requires legal or product-law review.',
          example:
            'The product category is known, but the module, risk trigger, and notified-body requirement have not yet been documented.',
        },
      },
    },
    HR4: {
      options: {
        biometrics: {
          description:
            'Covers permitted high-risk biometric use under Annex III: remote biometric identification, biometric categorisation using sensitive or protected attributes, and emotion recognition, unless already prohibited under Article 5. Biometric verification whose sole purpose is to confirm the claimed identity of a person is not covered.',
          example:
            'Remote biometric identification in a permitted security context or emotion recognition outside prohibited workplace or education contexts.',
        },
        criticalInfrastructure: {
          description:
            'Covers AI as a safety component in the management or operation of critical digital infrastructure, road traffic, or water, gas, heating, or electricity supply.',
          example:
            'AI detects power-grid disruptions or prioritises traffic lights where errors may affect safety.',
        },
        education: {
          description:
            'Covers access, admission, assessment of learning outcomes, educational-level allocation, and monitoring of prohibited behaviour during tests.',
          example:
            'Automated grading of exam answers or ranking of applications for study admission.',
        },
        employment: {
          description:
            'Covers recruitment, selection, decisions on work conditions, promotion, termination, task allocation based on individual behaviour or personal traits or characteristics, and monitoring or evaluation of workers. Pure demand or shift planning without reference to behaviour or personal traits does not fall under task allocation.',
          example:
            'A system preselects job applications or allocates shifts according to individual performance.',
        },
        essentialPublicServices: {
          description:
            'Covers eligibility for, access to, reduction, revocation, or reclaiming of essential public assistance benefits and services.',
          example:
            'AI prioritises or evaluates applications for social benefits or public support services.',
        },
        essentialCredit: {
          description:
            'Covers creditworthiness assessment or credit scoring of natural persons, except pure fraud detection.',
          example: 'AI evaluates a person for a loan or produces an individual credit score.',
        },
        essentialInsurance: {
          description:
            'Covers risk assessment or pricing for life or health insurance in relation to natural persons.',
          example: 'AI calculates an individual premium or risk class for health insurance.',
        },
        emergencyServices: {
          description:
            'Covers evaluation and classification of emergency calls, dispatch or prioritisation of emergency first response services, and emergency healthcare patient triage systems.',
          example:
            'AI prioritises emergency calls, recommends the dispatch order for responders or assigns urgency levels to patients in an emergency department.',
        },
        essentialServices: {
          description:
            'Legacy broad category for imported Annex III point 5 assessments. New assessments should select point 5(a), 5(b), 5(c), or 5(d) specifically.',
          example:
            'An imported legacy assessment refers broadly to creditworthiness, insurance, social benefits, or emergency dispatch priority.',
        },
        lawEnforcement: {
          description:
            'Covers AI used by or for law enforcement authorities, namely to assess the risk of becoming a victim of criminal offences, as polygraphs, to evaluate the reliability of evidence, to assess the risk of offending or re-offending, or for profiling.',
          example: 'AI assesses re-offending risk or supports evaluation of evidence reliability.',
        },
        migration: {
          description:
            'By or on behalf of competent public authorities: polygraphs and similar tools (a), assessment of risks posed by persons who intend to enter or have entered (b), assistance in examining applications for asylum, visa or residence permits (c), and detecting, recognising or identifying natural persons (d). The verification of travel documents is excluded from point (d).',
          example:
            'AI supports a visa or asylum decision or identifies persons during border control.',
        },
        justice: {
          description:
            'Covers AI used by or for courts and comparable dispute-resolution bodies for research, interpretation of facts and law, or application of the law; also systems intended to influence elections, referenda or voting behaviour, except tools to whose output people are not directly exposed.',
          example:
            'AI suggests relevant case law for a decision or personalises political messages in a way that influences voting behaviour.',
        },
        none: {
          description: 'None of the Annex III high-risk use areas is relevant.',
          example:
            'An internal system summarises technical documentation without affecting decisions about people, access, safety, or fundamental rights.',
        },
      },
    },
    HR5: {
      options: {
        yes: {
          description:
            'There is a significant risk to health, safety, or fundamental rights, the system materially influences decision-making outcomes, or it performs profiling of natural persons. The Article 6(3) exception does not apply.',
          example:
            'Applicant ranking materially influences selection, or a system evaluates individual performance, behaviour, or credit profiles.',
        },
        narrowProceduralTask: {
          description:
            'The system is intended only for a narrow procedural task and does not replace the regulated assessment.',
          example:
            'A tool formats or sorts files without influencing a substantive decision about a person.',
        },
        humanOutputImprovement: {
          description:
            'The system only improves existing human output and does not replace or influence the human assessment.',
          example:
            'A tool checks a human-written result for formal consistency without suggesting the decision.',
        },
        patternDetection: {
          description:
            'The system detects decision-making patterns or deviations from prior decision-making patterns and is not meant to replace or influence the completed human assessment without proper human review.',
          example:
            'A tool checks afterwards whether a teacher has deviated from an existing grading pattern and flags possible inconsistencies for review.',
        },
        preparatoryTask: {
          description: 'The system only performs a preparatory task before a regulated assessment.',
          example:
            'A tool anonymises data or extracts metadata before a human performs the actual assessment.',
        },
        noSignificantRisk: {
          description:
            'The provider assessment demonstrates that the system does not pose a significant risk to health, safety, or fundamental rights and does not materially influence decision-making outcomes.',
          example:
            'The documentation records purpose, boundaries, decision impact, residual risks, and a reasoned no-significant-risk conclusion.',
        },
        noProfiling: {
          description:
            'The system does not perform profiling of natural persons; profiling excludes the exception.',
          example:
            'No individual behavioural, performance, credit, or preference profiles are created.',
        },
        documentedAssessment: {
          description:
            'The Article 6(3) assessment is documented and can be provided to authorities on request.',
          example:
            'The product file records purpose, exception ground, no-profiling evidence, and legal/compliance approval.',
        },
      },
    },
    HR6: {
      options: {
        machinery: {
          description:
            'The product is machinery or contains a machinery safety component; the AI performs a safety function or its failure may endanger health, safety, or property.',
          example:
            'An AI vision system stops machinery when people are detected in the danger zone.',
        },
        toys: {
          description:
            'The product is a toy and the AI affects a function whose failure may endanger child safety.',
          example:
            'A toy robot uses AI to limit movement, distance, or temperature in a safety-relevant way.',
        },
        recreationalCraft: {
          description:
            'The product is recreational craft or personal watercraft and the AI is part of a safety-relevant control, warning, or navigation function.',
          example:
            'AI detects collision risks and supports an automatic warning or course correction.',
        },
        lifts: {
          description:
            'The product is a lift or lift safety component and the AI affects safe movement, door control, or person detection.',
          example:
            'AI detects people in the door area and prevents the doors from closing or the lift from moving.',
        },
        atex: {
          description:
            'The product is intended for potentially explosive atmospheres and the AI performs protection, monitoring, or shutdown functions.',
          example:
            'AI detects dangerous gas or temperature patterns and activates protective shutdown.',
        },
        radioEquipment: {
          description:
            'The product is radio equipment and the AI affects regulated radio, safety, or conformity functions.',
          example:
            'AI adjusts transmission power or frequency use to avoid safety-relevant interference.',
        },
        pressureEquipment: {
          description:
            'The product is pressure equipment or an assembly and the AI controls or monitors safety-relevant pressure or temperature functions.',
          example: 'AI detects dangerous pressure deviations and triggers relief or shutdown.',
        },
        cablewayInstallations: {
          description:
            'The product is a cableway installation or safety component and the AI affects monitoring, operation, or emergency shutdown.',
          example:
            'AI evaluates cable-tension sensor data and triggers a safety response for critical patterns.',
        },
        ppe: {
          description:
            'The product is personal protective equipment and the AI is essential for the protective effect or a safety-relevant warning.',
          example: 'An AI-assisted safety helmet detects dangerous gases or warns of impact risks.',
        },
        gaseousAppliances: {
          description:
            'The product is an appliance burning gaseous fuels and the AI affects combustion, gas supply, or safety shutdown.',
          example:
            'AI monitors combustion parameters and stops the appliance when unsafe deviations occur.',
        },
        medicalDevices: {
          description:
            'The product is a medical device and the AI is itself a medical device or a safety component of a medical device.',
          example: 'AI prioritises medical findings or supports diagnosis within a medical device.',
        },
        ivdMedicalDevices: {
          description:
            'The product is an in vitro diagnostic medical device and the AI evaluates sample, laboratory, or finding data for diagnostic purposes.',
          example:
            'AI classifies sample images or laboratory values and supports medical interpretation.',
        },
        civilAviation: {
          description:
            'The product is aviation security equipment covered by Regulation (EC) No 300/2008 (Annex I, Section B).',
          example: 'AI analyses baggage screening images at an airport.',
        },
        twoThreeWheelVehicles: {
          description:
            'The product is a two- or three-wheel vehicle, a quadricycle or a component of one (Annex I, Section B).',
          example: 'An AI-based stability or collision warning system of a motorcycle.',
        },
        agriculturalVehicles: {
          description:
            'The product is an agricultural or forestry vehicle or a component of one (Annex I, Section B).',
          example: 'Obstacle detection stops an autonomous tractor when a person is in its path.',
        },
        marineEquipment: {
          description:
            'The product is marine equipment covered by Directive 2014/90/EU (Annex I, Section B).',
          example: 'An AI-based collision warning as part of marine equipment that requires approval.',
        },
        railInteroperability: {
          description:
            'The product is a subsystem or component of the rail system (Annex I, Section B).',
          example: 'AI detects signals or obstacles on the track and influences rail operation.',
        },
        motorVehicles: {
          description:
            'The product is a motor vehicle, a trailer or a system or component for one (Annex I, Section B).',
          example: 'Driver assistance intervenes in braking or steering.',
        },
        civilAviationSafety: {
          description:
            'The product is an unmanned aircraft or belongs to its engines, propellers, parts or equipment to control it remotely (Annex I, Section B). Manned aircraft are not covered.',
          example: 'The AI-based collision avoidance of a drone.',
        },
        none: {
          description: 'The product is not covered by any of the Union acts listed in Annex I.',
          example: 'Office furniture with an AI-based occupancy display.',
        },
      },
    },
  },
});

const EU_AI_ACT_HIGH_RISK_GUIDANCE_BUNDLES = Object.freeze({
  de: EU_AI_ACT_HIGH_RISK_CONTENT_DE,
  en: EU_AI_ACT_HIGH_RISK_CONTENT_EN,
});

export function getEuAiActHighRiskGuidanceBundle(lang) {
  return EU_AI_ACT_HIGH_RISK_GUIDANCE_BUNDLES[lang] || EU_AI_ACT_HIGH_RISK_GUIDANCE_BUNDLES.en;
}

export function getEuAiActHighRiskContentLabBundle(lang) {
  return getEuAiActHighRiskGuidanceBundle(lang);
}
