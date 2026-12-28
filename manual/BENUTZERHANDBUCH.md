# riskfant: Benutzerhandbuch

[English](USER-MANUAL.md) | [PDF-Fassung](https://github.com/gemujekt/riskfant/releases/latest/download/riskfant-benutzerhandbuch.pdf)

**riskfant im Browser.** riskfant führt Sie strukturiert durch die Risikobewertung eines KI-Systems: von der Beschreibung des Systems über die Bewertung der KI-Bedrohungen bis zur Einordnung nach der EU-KI-Verordnung und zur DSGVO-Bewertung mit DSFA-Vorprüfung. Die Anwendung läuft vollständig in Ihrem Browser, ohne Anmeldung und ohne Datenübertragung. Dieses Handbuch erklärt jede Ansicht und jede Funktion in der Reihenfolge, in der Sie ein Assessment bearbeiten.

riskfant Version 1.1.0, Stand: 28. Dezember 2026

> Die Bildschirmfotos zeigen erfundene Beispielsysteme mit erfundenen Bewertungen. Die Version der Anwendung (zum Beispiel 1.0.0) und die Version eines Assessments (zum Beispiel v2.0) bezeichnen unterschiedliche Stände. Beantwortete Fragen und geplante Maßnahmen sind kein Nachweis rechtlicher Erfüllung.

- **Im Browser:** ohne Installation, Konto und Server
- **Ein Systemprofil:** gemeinsame Grundlage für KI-Risiko-Check, EU-KI-VO-Check und DSGVO-Check
- **Projektdatei:** `.ai-risk-project.json` für Sicherung und Gerätewechsel
- **Offene Lizenz:** Apache 2.0 für die Anwendung, CC BY 4.0 für die Inhalte

## Inhalt

1. [Was riskfant leistet](#ueberblick)
2. [Erste Schritte](#erste-schritte)
3. [Assessments anlegen und öffnen](#assessments)
4. [Der Ablauf eines Assessments](#ablauf)
5. [Systeminfo und Systemprofil](#systeminfo)
6. [Bedrohungen bewerten](#bedrohungen)
7. [Auswertung](#auswertung)
8. [Wirkungsketten](#wirkungsketten)
9. [Vergleich](#vergleich)
10. [EU-KI-VO-Check](#eu-ki-vo)
11. [DSGVO-Check](#dsgvo)
12. [Maßnahmen-Register](#massnahmen)
13. [Entscheidung & Freigabe](#freigabe)
14. [Überprüfung](#ueberpruefung)
15. [Exporte und Berichte](#exporte)
16. [Speichern, Sichern, Wiederherstellen](#speichern)
17. [Portfolio und Individualisierung](#portfolio)
18. [KI-Vorschläge übernehmen](#ki-vorschlaege)
19. [Eigener Katalog, eigene Bedrohungen](#katalog)
20. [Hilfe, Suche und Tastenkürzel](#hilfe)
21. [Datenschutz und Datenhoheit](#datenschutz)
22. [Verantwortungsvoll einsetzen](#verantwortung)

<a id="ueberblick"></a>

## Was riskfant leistet

riskfant unterstützt Sie dabei, KI-Systeme strukturiert zu bewerten und die Ergebnisse nachvollziehbar zu dokumentieren. Grundlage aller Module ist das gemeinsame Systemprofil mit den Angaben zu Ihrem System. Darauf bauen drei Module auf, die Sie einzeln oder zusammen bearbeiten.

### Das leistet die Anwendung

- **KI-Risiko-Check:** bewertet die KI-spezifischen Bedrohungen des Standardkatalogs, darunter agentenspezifische Bedrohungen, jeweils mit inhärentem Risiko und Restrisiko.
- **EU-KI-VO-Check:** ordnet Ihr System mit einem geführten Fragebaum nach der EU-KI-Verordnung ein und leitet die Pflichten mit Artikelbezug ab.
- **DSGVO-Check:** bewertet die Verarbeitung personenbezogener Daten in zehn Abschnitten, einschließlich einer Vorprüfung zur Datenschutz-Folgenabschätzung (DSFA) nach Art. 35 DSGVO.
- **Maßnahmen-Register:** führt alle Maßnahmen aus den drei Modulen mit Status, Verantwortlichen und Terminen an einem Ort.
- **Exporte und Berichte:** PDF- und Word-Berichte, Excel-Arbeitsmappen, maschinenlesbare Stände und ein prüfbares Nachweispaket.
- **Portfolio:** verwaltet mehrere Assessments nebeneinander, jedes getrennt gespeichert.

### Das leistet sie nicht

- riskfant ist eine Orientierungshilfe zur Selbsteinschätzung, keine Rechts- oder Fachberatung, und trifft keine verbindliche Konformitätsbestimmung.
- Die Anwendung prüft Ihr System nicht technisch. Sie strukturiert Ihre Angaben, Entscheidungen und Begründungen.
- Es gibt kein gemeinsames Arbeiten mehrerer Personen an einem Stand und keine zentrale Ablage. Stände geben Sie als Datei weiter.
- Die Speicherung im Browser ersetzt keine Sicherungsdatei außerhalb des Browsers.

![Systemübersicht eines Beispiel-Assessments: links die Navigation mit dem Stand der Arbeitsschritte, in der Mitte der nächste Schritt und je eine Karte für KI-Risiko-Check, EU-KI-VO-Check und DSGVO-Check](images/riskfant-systemuebersicht.jpg)

*Systemübersicht. Stand aller Module auf einen Blick, darüber der nächste Schritt. Ein Klick öffnet das Bildschirmfoto in voller Größe.*

<a id="erste-schritte"></a>

## Erste Schritte

### Anwendung starten

- **Online:** [www.riskfant.com/riskfant](https://www.riskfant.com/riskfant/) und die Kopie auf [GitHub Pages](https://gemujekt.github.io/riskfant/) öffnen die Anwendung im Browser. Beim ersten Mal erscheint die Startansicht, in der Sie ein eigenes System bewerten, ein Beispiel ansehen oder eine Datei öffnen.
- **HTML-Datei:** Jedes [Release auf GitHub](https://github.com/gemujekt/riskfant/releases/latest) enthält dieselbe Anwendung als einzelne HTML-Datei (index.html). Sie öffnen die Datei im Browser; eine Installation ist nicht nötig, und die Anwendung arbeitet auch ohne Internetverbindung.
- **Browser:** Verwenden Sie einen aktuellen Browser auf einem Desktop-Rechner oder Laptop. Das fortlaufende Speichern in eine Arbeitsdatei setzt voraus, dass der Browser das Bearbeiten lokaler Dateien erlaubt. Unterstützt sind Chrome und Edge. In Firefox und Safari läuft die Anwendung ebenfalls; dort erinnert ein Hinweis am unteren Rand an die Sicherungsdatei, und die Arbeitsdatei steht nicht zur Verfügung.

Alle Wege speichern Ihre Eingaben lokal im Browser, getrennt nach Browserprofil und Herkunft der Anwendung. Jede der beiden Online-Adressen und die heruntergeladene Datei haben deshalb einen eigenen Stand; Bewertungen erscheinen nicht automatisch an anderer Stelle. Mit einer [Projektdatei](#speichern) übertragen Sie ihn. Es gibt keine Lizenzbestätigung und keine Einschränkung des Funktionsumfangs.

### Aufbau der Oberfläche

Die Oberfläche besteht aus der Navigation links, der Kopfzeile oben und der Arbeitsfläche.

- **Navigation:** Die Gruppe „Systemprofil“ enthält „Systemübersicht“ und „Systeminfo“. Je Modul folgt eine Gruppe mit dessen Ansichten: „KI-Risiko-Check“, „EU-KI-VO-Check“ und „DSGVO-Check“. Die Gruppe „Steuerung“ enthält „Entscheidung & Freigabe“, „Maßnahmen-Register“, „Überprüfung“, „Exporte & Berichte“ und „Portfolio“.
- **Stand je Eintrag:** Die Einträge der Arbeitsschritte zeigen ihren Stand: abgeschlossen, in Bearbeitung, Prüfung nötig oder offen. „Systemübersicht“, „Wirkungsketten“, „Exporte & Berichte“ und „Portfolio“ haben keinen eigenen Stand und tragen ein Symbol, ebenso „Überprüfung“, solange nichts ansteht. Unter den meisten Einträgen steht eine Kurzangabe, zum Beispiel wie viele Bedrohungen entschieden sind.
- **Nächster Schritt:** Die „Systemübersicht“ nennt unter „Nächster Schritt“ genau einen Schritt über alle Bereiche, den dringendsten zuerst: fehlende Pflichtangaben, offene Bewertungen, unwirksame Maßnahmen, eine laufende Überprüfung, offene Entscheidungen, überfällige Maßnahmen, nicht abgeschlossene Checks, die Freigabe, fehlende Nachweise und offene Pflichten der EU-KI-VO. Danach schlägt er eine Vergleichsbasis vor. Zum Bericht führt er erst, wenn nichts davon offen ist. Ist noch keine Bedrohung entschieden, aber der EU-KI-VO-Check oder der DSGVO-Check begonnen, führt er zuerst dorthin. Ein Klick führt direkt an die betreffende Stelle. Exporte bleiben jederzeit möglich.
- **Vom Ergebnis zur Freigabe:** Oben rechts in der „Systemübersicht“ steht der Stand der Freigabe. Drei Karten zeigen, was nach der Bewertung folgt: „Entscheiden“ nennt die hohen und kritischen Restrisiken ohne Entscheidung, „Belegen“ unwirksam geprüfte Maßnahmen und umgesetzte Maßnahmen ohne gültigen Nachweis, „Aktuell halten“ eine laufende Überprüfung oder den nächsten Termin. Solange die Bewertung offen ist, erklären die Karten nur, was später folgt.

![Systemübersicht nach der Freigabe: oben der Stand „Mit Auflagen freigegeben“ und der nächste Schritt, in der Mitte die drei Checks, unten die Karten Entscheiden, Belegen und Aktuell halten](images/riskfant-handbuch-systemuebersicht.jpg)

*Vom Ergebnis zur Freigabe. Die Restrisiken sind entschieden, das System ist mit Auflagen freigegeben; offen sind noch Nachweise zu umgesetzten Maßnahmen.*

### Die Kopfzeile

| Element | Funktion |
|---|---|
| Navigation ausblenden | Die Schaltfläche ganz links blendet die Navigation aus und wieder ein. |
| System | Name und Version des geöffneten Assessments. Ein Klick öffnet die Systeminfo. |
| Suchen und springen | Findet Bedrohungen, Fragen, Pflichten, Maßnahmen und Bereiche, einen Bereich auch über Stichworte wie „Vorfall“ oder „PDF“. Tastenkürzel Strg+K. |
| Speicherstand | Punkt und Uhrzeit der letzten automatischen Speicherung. Ein Klick zeigt Speicherstatus und Sicherung. |
| Maßnahmen | Öffnet das Maßnahmen-Register und zeigt die Zahl der offenen Maßnahmen; ist keine offen, die der umgesetzten, deren Wirksamkeit noch offen ist. |
| Projekt | Menü mit Arbeitsstand, Import, Sicherung und Datenschutz. |
| Sprache | Schaltet die Oberfläche zwischen Deutsch und Englisch um. Ihre Eingaben bleiben unverändert. |
| Hell/Dunkel | Wechselt das Farbschema der Oberfläche. |
| Rechtliche Informationen | Lizenz, Impressum, Datenschutzhinweise, Drittanbieter-Übersicht und die rechtlichen Hinweise zu den Modulen. |
| Hilfe & Anleitung | Die eingebaute Hilfe mit Anleitung, häufigen Fragen, Glossar und Tastenkürzeln. |
| Arbeitsfläche maximieren | Blendet Kopfzeile und Navigation aus. Mit Strg+B oder über die Schaltfläche unten links blenden Sie beides wieder ein. |

<a id="assessments"></a>

## Assessments anlegen und öffnen

Ein Assessment ist die Bewertung genau eines KI-Systems. Beim ersten Start fragt riskfant, womit Sie beginnen möchten. Dieselbe Frage stellt ein neues Assessment, dem Sie keinen eigenen Namen geben; mit eigenem Namen öffnet sich gleich die Systeminfo.

- **Eigenes System:** „Systemprofil ausfüllen“ führt zur Bewertung Ihres eigenen Systems.
- **Beispiel:** Unter „Mit einem Beispiel kennenlernen“ öffnen Sie eines von zwei erfundenen, vollständig bewerteten Systemen. Das Beispiel wird als eigenes Assessment angelegt, ist als fiktives Lernbeispiel gekennzeichnet und lässt sich im Portfolio löschen.
- **Vorhandene Datei:** Über „Vorhandene Datei öffnen“ wählen Sie eine Datei aus oder ziehen sie in das Fenster. riskfant erkennt Projektdateien, Assessment-Pakete, verschlüsselte Dateien, Gesamtexporte, Sicherungen und KI-Vorschläge und zeigt den Inhalt, bevor etwas übernommen wird.

Ein leeres, unbenanntes Assessment bleibt dabei nicht im Portfolio zurück. Sobald Sie etwas eingegeben haben, öffnet riskfant beim Start die Systemübersicht.

![Startansicht eines neuen Assessments: links die Bewertung des eigenen Systems und das Feld für eine vorhandene Datei, rechts zwei Beispiele, darunter der Ablauf einer Bewertung in fünf Schritten](images/riskfant-handbuch-startansicht.jpg)

*Startansicht. Eigenes System, Beispiel oder vorhandene Datei; darunter der Ablauf einer Bewertung.*

1. **Neues Assessment anlegen:** Wählen Sie im Menü „Projekt“ den Eintrag „Neues Assessment …“ oder im „Portfolio“ die Schaltfläche „Neues Assessment“. Das bisherige Assessment bleibt unverändert im Portfolio; auf Wunsch sichern Sie es vorher zusätzlich als Projektdatei.
2. **Bestehenden Stand öffnen:** Mit „Projektdatei importieren …“ im Menü „Projekt“ lesen Sie eine Projektdatei ein. Die Anwendung zeigt vor der Übernahme, was die Datei enthält und ob sie passt. Sie entscheiden, ob die Datei das geöffnete Assessment ersetzt oder als neues Assessment angelegt wird.
3. **Zwischen Assessments wechseln:** Das „Portfolio“ listet alle Assessments dieses Browsers. Ein Klick auf eine Zeile öffnet das Assessment mit genau dessen Stand.

Die Einzelheiten zu Projektdatei, Versionen und Sicherung stehen im Abschnitt [Speichern, Sichern, Wiederherstellen](#speichern), die Verwaltung mehrerer Assessments im Abschnitt [Portfolio und Individualisierung](#portfolio).

<a id="ablauf"></a>

## Der Ablauf eines Assessments

Ein Assessment folgt immer derselben Reihenfolge: Systeminfo ausfüllen, die Ansichten der Module in der Navigation von oben nach unten bearbeiten, Maßnahmen steuern, über Restrisiken und Freigabe entscheiden, exportieren. Über die Navigation oder mit Alt und den Pfeiltasten wechseln Sie jederzeit zwischen den Ansichten; in den meisten Ansichten der drei Checks führen zusätzlich Schaltflächen weiter.

| Ansicht | Inhalt | Ergebnis |
|---|---|---|
| Systeminfo | Bezeichnung, Verantwortung, Zertifizierungen, Bedrohungskatalog und das Systemprofil mit seinen Fragen | Empfehlung je Bedrohung und Kontext für alle Berichte |
| Bedrohungen | Relevanz, Bewertung und Maßnahmen je Bedrohung | Inhärentes Risiko und Restrisiko je Bedrohung |
| Auswertung | Kennzahlen, Risikomatrizen, Liste nach Restrisiko | Gesamtbild und Entscheidungsbedarf |
| Wirkungsketten | Zusammenhänge zwischen relevanten Bedrohungen, Ansatzpunkte für Maßnahmen | Stellen, an denen eine Maßnahme mehreren Bedrohungen entgegenwirken kann |
| Vergleich | Aktueller Stand gegenüber einer Vergleichsbasis | Veränderung je Bedrohung und Vergleichsbericht |
| Einstufung | Geführter Fragebaum zur EU-KI-Verordnung | Risikoklasse, Rollen und Pflichtgruppen |
| Ergebnis & Pflichten | Pflichten mit Artikelbezug als Arbeitsliste | Stand der Anforderungen mit Nachweisen |
| Bewertung | DSGVO-Fragen in zehn Abschnitten | Bearbeitungsstand und laufendes Urteil |
| Ergebnis & Bericht | Ergebnis der DSGVO- und DSFA-Bewertung | DSFA-Vorprüfung, Prüfpunkte und Abschluss |
| Maßnahmen-Register | Maßnahmen aller Module mit Status, Fristen und Nachweisen | Belegte Wirksamkeit der Maßnahmen |
| Entscheidung & Freigabe | Hohe und kritische Restrisiken, Voraussetzungen der Freigabe | Befristete Entscheidungen und Freigabevermerk |
| Überprüfung | Änderungen am System und die davon betroffenen Punkte | Geprüfter Stand nach einer Änderung, Termine |

<a id="systeminfo"></a>

## Systeminfo und Systemprofil

Die Systeminfo ist die gemeinsame Grundlage aller Module. Name, Verantwortung, Systemtyp, Nutzergruppe und Bereitstellungsphase erscheinen in den Berichten. Diese fünf Angaben sind Pflicht. Der Kopf der Ansicht zeigt, wie viele davon erfasst sind.

### Bezeichnung und Verantwortung

Sie erfassen „System-/Projektname“, „Eigentümer / Verantwortliche Person“ und eine Kurzbeschreibung. Optional ergänzen Sie eine interne Anwendungskennung und eine Referenz im Werkzeug für Governance, Risiko und Compliance. Systemtyp, Nutzergruppe und Bereitstellungsphase tragen Sie nicht von Hand ein: Sie ergeben sich aus dem Systemprofil und erscheinen so in Berichten und Exporten. Fehlt eine davon, führt der Link daneben zur passenden Frage.

### Zertifizierungen und Prüfnachweise

Zur Auswahl stehen ISO/IEC 27001, ISO/IEC 42001, ISO/IEC 27701:2025 und ISA/IEC 62443. Aktivieren Sie eine Angabe nur, wenn Zertifikat, Geltungsbereich, Aussteller, Akkreditierung und Gültigkeit geprüft sind. Die Angabe erscheint in den Berichten aller drei Module.

### Das Systemprofil

- **Fünf Fragen:** Architektur, Zweck und Funktion, Nutzende und Betroffene, Rolle der Organisation und Bereitstellungsphase. Die Antworten bestimmen, welche Bedrohungen empfohlen sind. Ausgeblendet wird dabei nichts: Alle Bedrohungen bleiben in der Bewertung, in den Zählungen und in den Exporten.
- **Infofeld je Option:** Das Info-Symbol neben einer Option erklärt, was gemeint ist, nennt Beispiele und Abgrenzungen und zeigt, welche Folge die Auswahl für die Empfehlung hat.
- **Zusammenfassung:** „Ihr Profil“ fasst die Antworten zusammen; über „Bearbeiten“ springen Sie zurück zur jeweiligen Frage. „Auswahl zurücksetzen“ leert das Profil.
- **Wirkung auf die Auswahl:** Neben den Fragen sehen Sie, wie viele Bedrohungen empfohlen, optional oder laut Profil nicht relevant sind. Ein Hinweis nennt, bei wie vielen Bedrohungen die gewählten Nutzergruppen die mögliche Schwere erhöhen.
- **Bereitstellungsphase:** Sie beschreibt den aktuellen Einsatzstand und geht in Exporte und Berichte ein, filtert aber keine Bedrohungen. Die Phase einer Bedrohung im Katalog beschreibt, wo die Bedrohung entsteht.

### Bedrohungskatalog

Der Bereich „Bedrohungskatalog“ nennt den aktiven Katalog mit seinem Stand und die Zahl eigener Bedrohungen. Von hier importieren Sie einen eigenen Katalog, exportieren den aktuellen und verwalten eigene Bedrohungen, siehe [Eigener Katalog, eigene Bedrohungen](#katalog).

![Systeminfo mit dem Systemprofil: links die Fragen mit den gewählten Antworten, rechts die Zusammenfassung des Profils und die Wirkung auf die Auswahl der Bedrohungen](images/riskfant-handbuch-systemprofil.jpg)

*Systemprofil. Die Antworten setzen Schwerpunkte für die Bewertung; rechts steht ihre Wirkung auf die Auswahl.*

<a id="bedrohungen"></a>

## Bedrohungen bewerten

In der Ansicht „Bedrohungen“ entscheiden Sie für jede Bedrohung des Katalogs, ob sie für Ihr System relevant ist, und bewerten die relevanten. Links steht die Liste, rechts der Arbeitsbereich der gewählten Bedrohung. Der Kopf zeigt, welcher Anteil entschieden ist.

### Liste, Auswahl und Filter

- **Bedrohungsauswahl nach Systemprofil:** Der Bereich über der Liste zeigt, wie viele Bedrohungen empfohlen, optional oder laut Profil nicht relevant sind. Mit „Anzeigen“ beschränken Sie die Liste auf „Empfohlen“ oder „Empfohlen und optional“. Die Auswahl ändert nur die Ansicht.
- **Arbeitsvorrat:** Die Zeile nennt je Phase (Lieferkette, Entwicklung, Produktion), wie viele Bedrohungen entschieden sind.
- **Suche und Filter:** Sie filtern nach Phase, Typ, Status, Risikogruppe, inhärentem Risiko, Restrisiko, Herkunft, Rahmenwerk und Maßnahmen und sortieren nach Nummer, Name, Restrisiko, inhärentem Risiko oder „Offene zuerst“. Die Suche findet eine Bedrohung auch über ihre Nummer, etwa „10“, „#10“ oder „T-010“. Begriffe bis drei Zeichen zählen nur als ganzes Wort.
- **Gemeinsame Entscheidung:** Markieren Sie mehrere Bedrohungen über die Kontrollkästchen oder „Alle auswählen“, um sie in einem Schritt zu entscheiden, etwa alle Bedrohungen einer Risikogruppe als nicht relevant mit derselben Begründung.
- **Risikostufen und Katalog:** „Risikostufen“ zeigt die Stufen des aktiven Risikomodells, „Katalog“ den verwendeten Katalog und eigene Bedrohungen.

### Der Arbeitsbereich einer Bedrohung

| Reiter | Inhalt |
|---|---|
| Entscheidung | Der Bewertungshinweis grenzt die Bedrohung von verwandten Bedrohungen ab. Darunter beantworten Sie „Ist diese Bedrohung für das System relevant?“ mit Ja oder Nein. Bei Nein begründen Sie, warum die Bedrohung nicht zutrifft. |
| Bewertung | Schutzbedarf sowie Eintrittswahrscheinlichkeit und Ausnutzbarkeit, getrennt für das inhärente Risiko (ohne Maßnahmen) und das Restrisiko (mit den umgesetzten Maßnahmen). Die Lage in der Matrix und eine optionale Risiko-Begründung ergänzen die Werte. |
| Maßnahmen | Empfohlene Maßnahmen aus dem Katalog, die Sie einzeln oder mit „Alle hinzufügen“ für die Bedrohung vormerken, dazu eigene Maßnahmen. „Als Maßnahme anlegen“ übernimmt eine vorgemerkte Maßnahme mit Status, Verantwortung und Frist ins Maßnahmen-Register. Verknüpfte Maßnahmen erscheinen mit Status und Verantwortung. |
| Beschreibung | Beschreibung, Auswirkungen und ein Beispiel, dazu Risikotyp, Risikogruppe, Phase, die Begründung der Empfehlung aus Ihrem Systemprofil und Zusammenhänge mit anderen Bedrohungen. |
| Referenzen | Zuordnung zu Rahmenwerken und Quellen wie OWASP, NIST, MITRE ATLAS, BSI und der EU-KI-Verordnung, jeweils mit Quelle und Prüfstand. |

### So entsteht die Risikohöhe

Im Standardmodell gilt: Risikohöhe = Eintrittswahrscheinlichkeit + Ausnutzbarkeit + Schutzbedarf. Der Schutzbedarf reicht von 0 (niedrig, öffentlich) bis 3 (kritisch, streng vertraulich) und gilt für inhärentes Risiko und Restrisiko gemeinsam. Eintrittswahrscheinlichkeit und Ausnutzbarkeit reichen jeweils von 0 bis 4 und werden für beide Bereiche getrennt gesetzt. Die Risikohöhe wird einer Risikostufe zugeordnet:

- Niedrig (0 bis 5)
- Mittel (6 bis 8)
- Hoch (9 bis 10)
- Kritisch (11)

- **Inhärentes Risiko zuerst:** Bewerten Sie zunächst das Risiko ohne Maßnahmen, danach das Restrisiko mit den tatsächlich umgesetzten Maßnahmen. „Inhärentes Risiko als Restrisiko übernehmen“ setzt beide Bereiche gleich, wenn noch keine Maßnahme wirkt.
- **Absenkung belegen:** Liegt das Restrisiko unter dem inhärenten Risiko, sollte eine umgesetzte, verknüpfte Maßnahme die Absenkung tragen. Steht die Maßnahme im Register, zählt ihr Status dort. Ergab die letzte Prüfung keine Wirkung, trägt sie keine Absenkung. Beruht die Absenkung nur auf geplanten oder unwirksamen Maßnahmen, weist die Anwendung darauf hin. Die Auswertung zählt Absenkungen ohne Maßnahmenbeleg gesondert.
- **Andere Risikomodelle:** Über ein Portfolio-Profil kann ein Assessment ein anderes freigegebenes Risikomodell verwenden, etwa mit den Faktoren Eintrittswahrscheinlichkeit und Auswirkung. Welche Faktoren gelten, zeigt jede Bedrohung bei der Bewertung. Ein Modellwechsel nach Beginn der Bewertung wird verhindert.

![Ansicht Bedrohungen: links die Liste mit inhärentem Risiko und Restrisiko je Bedrohung, rechts der Reiter Bewertung mit Schutzbedarf, Eintrittswahrscheinlichkeit und Ausnutzbarkeit](images/riskfant-handbuch-bewertung.jpg)

*Bewertung einer Bedrohung. Schutzbedarf gilt für beide Bereiche, Eintrittswahrscheinlichkeit und Ausnutzbarkeit setzen Sie getrennt für vorher und nachher.*

![Reiter Maßnahmen einer Bedrohung: empfohlene Maßnahmen aus dem Katalog, eine davon bereits im Maßnahmen-Register verknüpft](images/riskfant-handbuch-bedrohung-massnahmen.jpg)

*Maßnahmen je Bedrohung. Ein Klick merkt eine Katalogempfehlung für die Bedrohung vor; „Als Maßnahme anlegen“ übernimmt sie ins Maßnahmen-Register.*

<a id="auswertung"></a>

## Auswertung

Die Auswertung fasst die Bewertung über alle relevanten Bedrohungen zusammen. Sie ändert keine Werte, sondern zeigt, wo Entscheidungsbedarf besteht.

- **Entscheidungshinweis:** Sind Restrisiken hoch oder kritisch, nennt ein Hinweis oben, wie viele davon noch eine Entscheidung brauchen, und führt zu [Entscheidung & Freigabe](#freigabe).
- **Kennzahlen:** Zahl der relevanten Bedrohungen, Verteilung auf die Risikostufen für inhärentes Risiko und Restrisiko, Durchschnitt vorher und nachher sowie Absenkungen ohne Maßnahmenbeleg. Kennzahlen und Matrizen erscheinen mit der ersten Bewertung. Fehlen noch Bewertungen, nennt ein Hinweis, wie viele es sind, und führt zu ihnen.
- **Risikomatrizen:** Je eine Matrix für inhärentes Risiko und Restrisiko, mit der Eintrittswahrscheinlichkeit in den Zeilen und der Ausnutzbarkeit in den Spalten. Die große Zahl ist die Anzahl der Bedrohungen in der Zelle, darunter steht ihre Risikohöhe oder deren Spanne. Die Farbe zeigt die höchste Risikostufe der Zelle einschließlich Schutzbedarf. Ein Klick auf eine Zelle beschränkt die Liste darauf.
- **Liste:** Alle relevanten Bedrohungen, bewertete zuerst, nach Restrisiko sortiert, mit Veränderung und Status im Register. „Öffnen“ führt zur Bedrohung.
- **Export:** Am Ende der Ansicht stehen die Exporte des KI-Risiko-Checks bereit, siehe [Exporte und Berichte](#exporte).

![Auswertung des KI-Risiko-Checks: Kennzahlen je Risikostufe, darunter die Matrix für das inhärente Risiko und die Matrix für das Restrisiko](images/riskfant-auswertung.jpg)

*Auswertung. Kennzahlen und beide Risikomatrizen; ein Klick auf eine Zelle filtert die Liste darunter.*

<a id="wirkungsketten"></a>

## Wirkungsketten

Manche Bedrohungen begünstigen andere. Eine vergiftete Wissensbasis kann zum Beispiel versteckte Anweisungen in ein KI-System tragen. Die Ansicht „Wirkungsketten“ zeigt die Zusammenhänge, die der Bedrohungskatalog zwischen den relevanten Bedrohungen Ihres Assessments nennt. Risikowerte ändern sich dadurch nicht.

- **Kette:** In der Mitte steht die ausgewählte Bedrohung. Links stehen die Bedrohungen, die sie begünstigen, rechts die, die sie selbst begünstigt, die stärksten Zusammenhänge zuerst. Jede Karte nennt das Restrisiko, die Stärke des Zusammenhangs und die Begründung.
- **Stärke:** Ein Zusammenhang ist stark, mittel oder schwach. Das ist eine Einschätzung des Bedrohungskatalogs. Schwache Zusammenhänge sind gestrichelt gezeichnet und zählen bei Ansatzpunkten und mittelbar begünstigten Bedrohungen nicht mit.
- **Auswahl:** Wählen Sie eine Karte, rückt ihre Bedrohung in die Mitte. Gibt es mehrere relevante Bedrohungen, führt auch das Auswahlfeld darüber zu jeder davon. Der Schalter daneben blendet nicht relevante und noch nicht entschiedene ein.
- **Maßnahmen und mittelbare Zusammenhänge:** Unter der Kette stehen die vorhandenen Maßnahmen und die mittelbar begünstigten Bedrohungen. Mittelbar heißt: über eine oder mehrere andere Bedrohungen. Der Weg steht jeweils daneben.
- **Ansatzpunkte für weitere Maßnahmen:** Die Tabelle ordnet Bedrohungen, die andere begünstigen. Zuerst zählt die Stufe des Restrisikos, dann die Zahl der direkt begünstigten, dann die der mittelbar begünstigten Bedrohungen. Eine Maßnahme an einer solchen Stelle kann auch den begünstigten Bedrohungen entgegenwirken; das ist im Einzelfall zu prüfen.
- **Bild speichern:** „SVG herunterladen“ und „PNG herunterladen“ speichern die gezeigte Kette für Berichte und Präsentationen. Die Schaltflächen erscheinen, sobald die Kette einen Zusammenhang zeigt.

PDF-Bericht, Word-Bericht und Excel-Arbeitsmappe des KI-Risiko-Checks enthalten die Zusammenhänge und Ansatzpunkte als eigenes Kapitel. Bei einem eigenen Katalog ohne solche Zusammenhänge zeigt die Ansicht einen Hinweis.

![Ansicht Wirkungsketten: in der Mitte die ausgewählte Bedrohung, links die Bedrohung, die sie begünstigt, rechts vier Bedrohungen, die sie selbst begünstigt, jeweils mit Restrisiko, Stärke und Begründung](images/riskfant-handbuch-wirkungsketten.jpg)

*Wirkungskette einer Bedrohung. Links stehen die Bedrohungen, die sie begünstigen, rechts die von ihr begünstigten.*

![Ansicht Wirkungsketten, weiter unten: Kette zu einem hohen Restrisiko, darunter vorhandene Maßnahmen, mittelbar begünstigte Bedrohungen und die Tabelle der Ansatzpunkte mit Rang, Restrisiko und Zahl der begünstigten Bedrohungen](images/riskfant-wirkungsketten.jpg)

*Ansatzpunkte. Die Tabelle unter der Kette ordnet die Bedrohungen, an denen eine Maßnahme mehreren entgegenwirken kann.*

<a id="vergleich"></a>

## Vergleich

Der Vergleich stellt den aktuellen Stand einer Vergleichsbasis gegenüber und zeigt je Bedrohung, ob sich das Restrisiko verbessert oder verschlechtert hat, unverändert ist, sich bei gleichem Restrisiko das inhärente Risiko oder der Schutzbedarf geändert hat, der Status gewechselt hat oder die Bedrohung neu ist.

- **Basis aus Datei:** Sie laden eine frühere Projektdatei oder einen Gesamtexport als Vergleichsbasis. Die Datei muss dasselbe Risikomodell verwenden.
- **Basis aus einer Version:** Sie halten den aktuellen Stand als Basis fest. Beim Speichern einer Version wird ihr Stand als Vergleichsbasis festgehalten; die Option im Dialog lässt sich abwählen, und der Dialog sagt, wenn das eine vorhandene Basis ersetzt. Es gibt genau eine Basis, sie wird im Assessment gespeichert. Ältere Stände laden Sie aus einer Datei.
- **Kennzahlen und Filter:** Die Kacheln zählen verschlechterte, verbesserte, unveränderte, neue und entfernte Bedrohungen, Statuswechsel sowie Bedrohungen mit geänderter Bewertung bei gleichem Restrisiko. Die Reiter über der Tabelle filtern entsprechend.
- **Basis ersetzen oder entfernen:** Die Schaltflächen am Kopf der Ansicht tauschen die Vergleichsbasis aus oder entfernen sie.
- **Vergleichsbericht:** Das Ergebnis exportieren Sie als PDF auf Deutsch oder Englisch oder als Excel-Arbeitsmappe. Für das PDF können Sie die Inhalte auswählen, siehe [Exporte und Berichte](#exporte).

> Ohne geladene Basis zeigt die Navigation „Keine Basis geladen“. „Kein Vergleichswert“ steht bei Bedrohungen, die in einem der beiden Stände nicht bewertet sind.

![Vergleich des KI-Risiko-Checks: Kennzahlen zu verschlechterten, verbesserten und unveränderten Bedrohungen, darunter die Tabelle mit der Veränderung des Restrisikos je Bedrohung](images/riskfant-comparison.jpg)

*Vergleich. Veränderung je Bedrohung gegenüber der Vergleichsbasis.*

<a id="eu-ki-vo"></a>

## EU-KI-VO-Check

Der EU-KI-VO-Check ordnet Ihr System in zwei Ansichten nach der Verordnung (EU) 2024/1689 ein. Unter dem Titel steht der Rechtsstand, auf dem Fragen und Pflichten beruhen.

### Einstufung

- **Fragebaum:** Sie beantworten die Fragen in den Phasen „Prüfung KI-System“, „Art der Einrichtung“, „Hochrisiko“, „Anwendungsbereich“ sowie „Pflichten und Ausnahmen“. Gestellt werden nur die Fragen, die nach Ihren bisherigen Antworten gelten.
- **Was geprüft wird:** Rolle, zum Beispiel Anbieter, Betreiber, Einführer oder Händler; verbotene Praktiken nach Art. 5; Hochrisiko-KI-System nach Art. 6 in Verbindung mit Anhang I oder Anhang III; Transparenzpflichten nach Art. 50; und ob das System außerhalb des Anwendungsbereichs liegt.
- **Hilfen je Frage:** „Rechtlicher Kontext & Definitionen“ erläutert die Begriffe; jede Antwort nennt ihren Artikel. Mit „Weiß ich nicht, merken“ halten Sie eine offene Frage fest und arbeiten weiter.
- **Laufendes Ergebnis:** Rechts sehen Sie nach jeder Antwort die vorläufige Einstufung, die Rangfolge der Risikoklassen, die Rollen und die bisherigen Pflichtgruppen.
- **Offene Angaben:** Lässt eine Antwort etwas offen, weil es noch nicht bestimmt, unklar oder nicht belegt ist, bleibt das Ergebnis vorläufig. Check, Portfolio und Berichte weisen darauf hin. „Offene Angaben klären“ führt zur ersten offenen Angabe.
- **Antworten ändern:** Klicken Sie unter „Pfad bisher“ auf eine Antwort oder oben auf eine Phase. Ihre übrigen Antworten bleiben erhalten und werden wieder übernommen, soweit die Fragen weiter gelten.
- **Importierte Einstufung:** Nach dem Import eines älteren Stands verlangt die Anwendung, die Klassifikation zu prüfen und neu zu bestätigen, bevor Sie sich darauf verlassen.
- **Neue Fragen:** Enthält eine neuere Fassung der Anwendung auf Ihrem Weg eine zusätzliche Frage, ist die gespeicherte Einstufung an dieser Stelle offen. Ihre übrigen Antworten bleiben erhalten.
- **Geänderte Regeln:** Führen dieselben Antworten in einer neueren Fassung der Anwendung zu einem anderen Ergebnis, nennt der Check die Pflichtgruppen, die hinzukommen oder entfallen, und eine geänderte Einstufung. Prüfen Sie das Ergebnis und wählen Sie „Geändertes Ergebnis bestätigen“. Das ist einmal nötig; Antworten und Häkchen bleiben erhalten.

![Einstufung im EU-KI-VO-Check: oben die Phasen des Fragebaums, in der Mitte die Frage nach der Art der Einrichtung mit den Rollen als Antworten, rechts die vorläufige Einstufung und der bisherige Pfad](images/riskfant-handbuch-einstufung.jpg)

*Einstufung. Jede Antwort nennt ihren Artikel; rechts stehen die vorläufige Einstufung und der bisherige Pfad.*

### Ergebnis & Pflichten

- **Ergebnis:** Risikoklasse, Rollen und der Erfüllungsstand der jetzt anwendbaren Anforderungen. KI-Modelle mit allgemeinem Verwendungszweck tragen eine eigene Bezeichnung, weil die Risikoklassen für KI-Systeme gelten.
- **Arbeitsliste:** Die Pflichten sind nach Pflichtgruppen mit Artikelbezug geordnet. Sie haken Anforderungen ab, hinterlegen Nachweise und behalten Fristen im Blick. Filter trennen offene und erledigte Anforderungen sowie jetzt anwendbare, künftig anwendbare, freiwillige und abgelöste.
- **Vorbereitung:** Pflichten, die nach dem Zeitplan der Verordnung noch nicht gelten, erscheinen als Vorbereitung. Steht „Geltungsbeginn offen“, legt die Verordnung den Beginn nicht eindeutig fest; abhaken können Sie die Anforderung trotzdem. Ist das System nur nach Anhang I Abschnitt B hochriskant, ist offen, ob die Pflichten zu KI-Kompetenz und Transparenz gelten, weil Art. 2 Abs. 2 sie nicht nennt. Sie sind so gekennzeichnet und zählen nicht als jetzt anwendbar.
- **Bestandssysteme:** Haben Sie angegeben, dass eine erste Einheit des Hochrisiko-Systems vor dem Geltungstermin in Verkehr gebracht oder in Betrieb genommen wurde, und keine erhebliche Änderung der Konzeption erfasst, gilt die Übergangsregel nach Art. 111 Abs. 2. Die betroffenen Pflichten nennen dann diese Regel statt eines Termins und zählen nicht als jetzt anwendbar. Ist das System nach Anhang I und nach Anhang III hochriskant, zählt der frühere Termin, der 2. Dezember 2027. Daneben steht der 2. August 2030, bis zu dem Anbieter und Betreiber von Systemen für Behörden die Anforderungen in jedem Fall erfüllen müssen.
- **Erneut bestätigen:** Ändern sich Inhalt oder Rechtsquelle einer Anforderung, nennt die Anwendung den Grund und bittet um eine neue Bestätigung. Haken und Nachweise bleiben sichtbar.
- **Compliance-Tracker:** Die Spalte rechts zeigt den Fortschritt je Anforderungsbereich und führt ins Maßnahmen-Register.

> Die Bezeichnung „begrenztes Risiko“ ist keine eigene gesetzliche Risikoklasse. Maßgeblich sind die konkrete Einordnung und die daraus folgenden Pflichten.

![Ergebnis und Pflichten im EU-KI-VO-Check: oben Risikoklasse, Rolle und Erfüllungsstand, darunter die Pflichtgruppen mit Artikelbezug und rechts der Compliance-Tracker](images/riskfant-eu-ai-act.jpg)

*Ergebnis & Pflichten. Pflichtgruppen mit Artikelbezug als Arbeitsliste.*

<a id="dsgvo"></a>

## DSGVO-Check

Der DSGVO-Check bewertet die Verarbeitung personenbezogener Daten nach der Verordnung (EU) 2016/679 in zwei Ansichten. Die Auswertung folgt festen Regeln; jede Frage nennt ihren Artikel.

### Bewertung

- **Zehn Abschnitte:** Anwendungsbereich, Rollenbestimmung, Datenkategorien und Sensibilität, Rechtsgrundlagen, Betroffenenrechte, technische und organisatorische Maßnahmen, Auftragsverarbeitung und Transfer, DSFA-Pflicht und Schwellwertbewertung, Meldepflichten sowie Rechenschaft und Dokumentation. Die Spalte links zeigt den Fortschritt je Abschnitt.
- **Antworten:** Je Frage wählen Sie Ja, Nein oder „Nicht anwendbar“. „Erläuterung“ erklärt die Frage, „Was wäre wenn?“ zeigt die Folge einer anderen Antwort, und im Kommentar halten Sie Ihre Begründung fest.
- **Filter:** Über der Frageliste beschränken Sie die Ansicht auf offene Fragen, Fragen mit Folge oder Fragen mit Kommentar.
- **Laufendes Urteil:** Die Spalte rechts zeigt in den Reitern „Urteil“, „Prüfpunkte“, „Nachweis“ und „Abgleich“ den Bearbeitungsstand, die DSFA-Pflicht und die offenen Punkte.
- **Rolle:** Beim Auftragsverarbeiter zählen Pflichten, die nur den Verantwortlichen treffen, nicht für Ampel, Prüfpunkte und Empfehlungen. Risiken aus den Daten zählen bei jeder Rolle. Soweit ein Auftragsverarbeiter über Zwecke und Mittel selbst entscheidet, gilt er als Verantwortlicher (Art. 28 Abs. 10 DSGVO); dafür legen Sie ein eigenes Assessment an.
- **Plausibilitätshinweise:** Widersprechen sich Antworten in verschiedenen Abschnitten, etwa „keine besonderen Kategorien“ neben biometrischen Daten in der Muss-Liste, steht am Abschnitt ein Hinweis mit Sprung zu den Fragen. Ebenso, wenn eine Antwort nicht zum Systemprofil passt. Die Hinweise erscheinen auch im Bericht. Sie ändern keine Antwort und nicht das Ergebnis.
- **Mehr:** Das Menü legt einen Sicherungspunkt an, zeigt vorhandene Sicherungen, bestätigt den Abschluss erneut oder startet eine neue DSGVO-Bewertung.

Der Bearbeitungsstand richtet sich nach den beantworteten sichtbaren Fragen. Ein Abschluss mit offenen Fragen wird entsprechend gekennzeichnet. Offene Fragen gehen nicht in das Ergebnis ein, mit einer Ausnahme: Hängt die DSFA-Pflicht von einer offenen Frage ab, lautet das Ergebnis „Prüfung offen“, und die Ampel zeigt „Nicht bewertet“ statt eines niedrigen Risikos und nennt den Grund. „Kein Pflichttatbestand“ steht erst da, wenn alle dafür nötigen Angaben vorliegen. Sprechen die übrigen Antworten schon für eine DSFA, bleibt dieses Ergebnis stehen. Ist die DSFA nur empfohlen, fordert eine Empfehlung mit hoher Priorität die fehlenden Angaben an, weil aus ihnen noch eine Pflicht folgen kann. Für öffentliche Stellen und andere Länder prüfen Sie die Liste der zuständigen Aufsichtsbehörde nach Art. 35 Abs. 4 außerhalb der Anwendung. Ist die DSGVO nach Ihren Antworten zum Anwendungsbereich nicht anwendbar, entfallen alle weiteren Fragen, und Sie können die Bewertung abschließen; bereits gegebene Antworten bleiben gespeichert.

![Bewertung im DSGVO-Check: links der Fortschritt je Abschnitt, in der Mitte die Fragen mit Antworten und Kommentar, rechts das laufende Urteil mit der DSFA-Pflicht](images/riskfant-dsgvo.jpg)

*Bewertung. Fortschritt je Abschnitt, Fragen mit Artikelbezug und das laufende Urteil.*

### Ergebnis & Bericht

- **DSFA-Pflicht:** Das Feld oben nennt, ob eine Datenschutz-Folgenabschätzung erforderlich sein kann, mit Begründung und dem Prüfstand der Muss-Liste nach Art. 35 Abs. 4.
- **Abschluss:** Hier schließen Sie die Bewertung ab. Ändern sich später Rechtsquellen, weist die Ansicht darauf hin und bittet, den Abschluss zu prüfen und gegebenenfalls erneut zu bestätigen. Ergeben dieselben Antworten in einer neueren Fassung der Anwendung eine andere Stufe der Ampel, nennt der Vermerk beide Stufen, und Sie bestätigen den Abschluss erneut.
- **Aufklappbare Abschnitte:** DSFA-Begründung mit den WP 248-Kriterien und der Ampel, Fortschritt je Abschnitt, Datenschutz-Prüfpunkte mit Handlungsempfehlungen, Verzeichnis von Verarbeitungstätigkeiten nach Art. 30 und Pflichtenstand nach Rolle.
- **Exportieren:** Die Schaltfläche führt zu den Exporten des DSGVO-Checks.

> Die DSFA-Vorprüfung orientiert sich an Art. 35 DSGVO und den vom Europäischen Datenschutzausschuss bestätigten WP 248-Kriterien. Die numerische Gewichtung ist eine produktinterne Heuristik. Der DSGVO-Check ersetzt keine formale DSFA des Verantwortlichen.

![Ergebnis und Bericht im DSGVO-Check: DSFA-Pflicht mit Begründung, Vermerk zum Abschluss, Kennzahlen und aufklappbare Abschnitte](images/riskfant-handbuch-dsgvo-ergebnis.jpg)

*Ergebnis & Bericht. DSFA-Pflicht, Abschluss und die Abschnitte mit den Einzelheiten.*

<a id="massnahmen"></a>

## Maßnahmen-Register

Das „Maßnahmen-Register“ unter „Steuerung“ führt alle Maßnahmen des Assessments an einem Ort, gleich ob sie aus dem KI-Risiko-Check, dem EU-KI-VO-Check oder dem DSGVO-Check stammen oder im Register angelegt wurden.

- **Maßnahmen anlegen:** „Maßnahme anlegen“ erfasst eine eigene Maßnahme. „Aus offenen Prüfpunkten“ schlägt Maßnahmen zu offenen Punkten der Module vor. Katalogmaßnahmen übernehmen Sie direkt an der Bedrohung.
- **Status:** geplant, in Umsetzung, umgesetzt, Wirksamkeit bestätigt, zurückgestellt, verworfen oder Risiko akzeptiert. Die Kacheln am Kopf zählen offene, umgesetzte und überfällige Maßnahmen.
- **Angaben je Maßnahme:** Beschreibung, verantwortliche Person, Termin, Priorität, Herkunft, System und eine eindeutige Nummer. „Bearbeiten“ öffnet die Maßnahme; der Verlauf hält Änderungen fest.
- **Verknüpfungen:** Maßnahmen lassen sich mit Bedrohungen, Pflichten und Prüfpunkten der Module verknüpfen.
- **Filter:** Status, Herkunft, System, Nachweis, Suche und „Überfällig“. Überfällige Maßnahmen werden hervorgehoben. Die Sortierung „Größte Absenkung zuerst“ zeigt, welche Prüfungen am wichtigsten sind.
- **Als CSV exportieren:** Der Export folgt den gesetzten Filtern und nennt je Maßnahme den letzten Nachweis. Voreingestellt ist der Status „Aktiv“, ohne Maßnahmen mit bestätigter Wirksamkeit, verworfene und als Risiko akzeptierte; für das ganze Register wählen Sie „Alle“. Spaltenköpfe, Status und Datumsangaben stehen in der Sprache der Oberfläche.

![Maßnahmen-Register: Kennzahlen nach Status, Filterzeile, links die Liste der Maßnahmen, rechts die Einzelheiten der gewählten Maßnahme](images/riskfant-handbuch-massnahmen-register.jpg)

*Maßnahmen-Register. Kennzahlen, Filter, Liste und die Einzelheiten der gewählten Maßnahme.*

### Wirksamkeit belegen

Zu jeder umgesetzten Maßnahme halten Sie im Register fest, wer die Wirksamkeit wann und wie geprüft hat, mit welchem Ergebnis und wo der Nachweis liegt. Der Katalog nennt einen geeigneten Nachweis. Ein wirksames Ergebnis setzt die Maßnahme auf „Wirksamkeit bestätigt“. Bei einem unwirksamen Ergebnis wird sie wieder geöffnet. Stützt sich ein niedrigeres Restrisiko auf sie, bewerten Sie es höher, wenn eine andere Maßnahme es weiter senkt, oder setzen Sie es auf das inhärente Risiko zurück. riskfant ändert keinen Risikowert von selbst.

Wählen Sie eine Datei aus, speichert riskfant ihren Namen und ihre Prüfsumme (SHA-256). Die Datei bleibt bei Ihnen. Mit „Datei prüfen“ stellen Sie später fest, ob sie unverändert ist. Ein Nachweis gilt 6, 12 oder 24 Monate und ist danach zu erneuern. Nach einer gemeldeten Änderung oder einer unwirksamen Prüfung zählt nur eine Prüfung, die danach stattfand.

![Maßnahmen-Register mit einer als wirksam geprüften Maßnahme: rechts Ergebnis, Prüfung, Gültigkeit, Fundstelle, Datei mit Prüfsumme und die Schaltfläche „Datei prüfen“](images/riskfant-handbuch-nachweis.jpg)

*Wirksamkeit belegen. Ergebnis, Prüfdatum, Gültigkeit, Fundstelle und Prüfsumme der Datei stehen bei der Maßnahme.*

<a id="freigabe"></a>

## Entscheidung & Freigabe

Hohe und kritische Restrisiken brauchen eine Entscheidung. Öffnen Sie dazu „Entscheidung & Freigabe“ in der Navigation oder den Hinweis in der Auswertung. Links stehen die Restrisiken mit ihrem Stand, rechts die Grundlage der Entscheidung: Risikowerte, Maßnahmen mit Nachweisstand, begünstigte Bedrohungen und die Begründung der Bewertung.

- **Risiko akzeptieren:** Das Restrisiko wird befristet getragen.
- **Weitere Maßnahme:** Sie wählen eine Maßnahme, die danach mit Frist und Verantwortung im Maßnahmen-Register steht.
- **Einsatz begrenzen:** Sie halten fest, welche Funktion oder welcher Einsatzbereich entfällt.

Jede Entscheidung nennt eine Person und ein Datum, höchstens zwölf Monate im Voraus. Danach ist das Risiko wieder offen. Das gilt auch, wenn sich der Risikowert oder das Risikomodell ändert oder die gewählte weitere Maßnahme verworfen oder zurückgestellt wird. Dieselbe Entscheidung können Sie für mehrere Restrisiken auf einmal festhalten; vorher sehen Sie eine Vorschau. Frühere Entscheidungen bleiben im Verlauf.

![Reiter Restrisiken: links zwei hohe Restrisiken mit ihrem Stand, rechts die Grundlage der Entscheidung und das ausgefüllte Formular „Risiko akzeptieren“ mit Person, Frist, Auflagen und Begründung](images/riskfant-handbuch-entscheidung.jpg)

*Entscheidung über ein Restrisiko. Grundlage, Art der Entscheidung, Person, Frist und Begründung stehen auf einer Seite.*

Im Reiter „Freigabe“ stehen die Voraussetzungen, bei jeder offenen mit dem Weg zur Stelle. Sind alle erfüllt, können Sie das System freigeben. Einige sind immer nötig, andere erlauben eine Freigabe mit Auflagen, solange sie offen sind:

| Voraussetzung | Solange sie offen ist |
|---|---|
| Pflichtangaben der Systeminfo vollständig | keine Freigabe |
| Alle Bedrohungen entschieden und bewertet | keine Freigabe |
| Hohe und kritische Restrisiken entschieden | keine Freigabe |
| Kein Restrisiko auf Grundlage einer unwirksamen Maßnahme | keine Freigabe |
| Abgesenkte Restrisiken stützen sich auf umgesetzte Maßnahmen | Freigabe mit Auflagen |
| Maßnahmen bei hohen Restrisiken als wirksam belegt | Freigabe mit Auflagen |
| EU-KI-VO-Check abgeschlossen | keine Freigabe; sind nur bereits geltende Pflichten offen, Freigabe mit Auflagen |
| DSGVO-Check abgeschlossen | keine Freigabe; sind nur Nachweise oder die DSFA-Prüfung offen, Freigabe mit Auflagen |
| Keine Lücke hoher Priorität im DSGVO-Check | Freigabe mit Auflagen |
| Keine laufende Überprüfung | keine Freigabe |

![Reiter Freigabe: links die Entscheidung über das System mit Person, nächster Überprüfung und Auflagen, rechts die Voraussetzungen, eine davon noch offen](images/riskfant-handbuch-freigabe.jpg)

*Freigabe des Systems. Eine Voraussetzung ist offen, deshalb ist die Freigabe mit Auflagen möglich.*

Die Zeile zu den Maßnahmen bei hohen Restrisiken erscheint erst, wenn dort eine Maßnahme umgesetzt ist. Sind die Auflagen erfüllt, weist riskfant auf die mögliche Freigabe ohne Auflagen hin. Ist das System nach der EU-KI-VO als verbotene Praxis eingestuft, lässt es sich nur ablehnen. Ablehnen können Sie jederzeit.

Der Freigabevermerk hält fest, wer wann entschieden hat, und lässt sich als HTML oder Text herunterladen, auch unter „Exporte & Berichte“. Er ist keine Unterschrift und zeigt immer den Stand vom Tag der Entscheidung. Neue wirksame Nachweise und Fortschritte bei Maßnahmen lassen die Freigabe gültig. Ändern sich das Systemprofil, Bewertungen, Entscheidungen oder die rechtlichen Prüfungen oder fällt eine Prüfung schwächer aus, nennt der Hinweis die geänderten Bereiche, und Sie erneuern die Freigabe. Fällig ist sie zum Termin der nächsten Überprüfung, oder früher, wenn eine Entscheidung oder ein Nachweis endet. Ein dupliziertes Assessment übernimmt die Entscheidungen, braucht aber eine eigene Freigabe.

Entscheidungen, Nachweise, Freigabe und Überprüfungen sind in der Projektdatei, im Gesamtexport, im Stand des Nachweispakets, im Assessment-Paket und in der Vollsicherung enthalten. Sobald etwas davon erfasst ist, enthalten auch PDF-Bericht, Word-Bericht und Excel-Arbeitsmappe des KI-Risiko-Checks dazu eigene Kapitel. Die Berichte des EU-KI-VO-Checks und des DSGVO-Checks nennen den Stand der Freigabe.

<a id="ueberpruefung"></a>

## Überprüfung

Unter „Überprüfung“ melden Sie, was sich am System geändert hat: Modell, Werkzeug, Datenquelle, Aufbau, Nutzergruppe, Zweck, Vorfall oder Bedrohungskatalog. riskfant nennt nach festen Regeln die Bewertungen, Begründungen, Nachweise und rechtlichen Punkte, die dadurch erneut zu prüfen sind. Nach einem neuen Bedrohungskatalog gehören dazu auch übernommene Empfehlungen, die es nicht mehr gibt oder die jetzt etwas anderes verlangen. Ist nur der Termin der nächsten Überprüfung erreicht und hat sich nichts geändert, starten Sie die regelmäßige Überprüfung.

1. **Umfang festlegen:** Beschreiben Sie die Änderung und geben Sie ihren Tag an; Prüfungen ab diesem Tag zählen. Nehmen Sie heraus, was nicht betroffen ist, und halten Sie den Grund fest. Für eigene Bedrohungen gibt es keine feste Zuordnung; Sie wählen selbst aus, was betroffen ist.
2. **Punkte prüfen:** Öffnen Sie nach dem Start jede Stelle, prüfen Sie Ihre Angaben und haken Sie den Punkt ab. Risikowerte ändern sich nicht von selbst.
3. **Abschließen:** Bis zum Abschluss ist keine Freigabe möglich, und betroffene Nachweise gelten als zu erneuern. Danach sagt ein Hinweis, was die Überprüfung für die Freigabe bedeutet.

![Ansicht Überprüfung vor dem Start: neun Arten der Änderung, gewählt ist eine neue Datenquelle, darunter die Beschreibung mit Tag und die Vorschau der betroffenen Punkte](images/riskfant-handbuch-ueberpruefung.jpg)

*Änderung melden. Aus der Art der Änderung ergeben sich die betroffenen Punkte.*

![Laufende Überprüfung nach einer neuen Datenquelle: oben der Fortschritt, darunter die Punkte mit bisheriger Begründung, Restrisiko, „Öffnen“ und dem Häkchen „Geprüft“](images/riskfant-ueberpruefung.jpg)

*Laufende Überprüfung. Jeder Punkt führt zu seiner Stelle und wird nach der Prüfung abgehakt.*

Während eine Überprüfung läuft, können Sie eine weitere Änderung melden, zum Beispiel einen Vorfall; ihre Punkte kommen dazu. Eine Überprüfung, die nicht nötig war, verwerfen Sie mit einer Begründung.

Darunter stehen die Termine, von denen die Freigabe abhängt, und der Verlauf früherer Überprüfungen.

<a id="exporte"></a>

## Exporte und Berichte

Alle Berichte und Datenexporte finden Sie unter „Exporte & Berichte“, nach Zielgruppe geordnet: Berichte für Management und Fachbereich; Prüfung, Audit und Nachweis; Übergabe an andere Werkzeuge; Sicherung und Weiterarbeit; Einlesen und Sicherungspunkte. Links durchsuchen Sie die Formate und beschränken die Ansicht auf ein Modul. Jede Karte nennt unter „Inhalt des Exports“, was die Datei enthält, und weist darauf hin, wenn im betreffenden Modul noch nichts erfasst ist. Vor jedem Export wird der aktuelle Stand gespeichert.

| Bereich | Export | Format | Verwendung |
|---|---|---|---|
| **KI-Risiko-Check** | PDF-Bericht | PDF | Risikobewertung mit Matrizen, bewerteten Bedrohungen und Maßnahmen; soweit vorhanden Entscheidungen, Nachweise, Wirkungsketten, Freigabe und Überprüfungen |
|  | Vergleichsbericht | PDF, XLSX | Veränderungen gegenüber der Vergleichsbasis |
|  | Excel-Arbeitsmappe | XLSX | Alle Bedrohungen mit Bewertung, Maßnahmen und Bezügen zu Rahmenwerken; soweit vorhanden Entscheidungen, Nachweise, Wirkungsketten, Freigabe und Überprüfungen auf eigenen Blättern |
|  | CSV-Export | CSV | Risikobewertung je Bedrohung, Register der Maßnahmen und Entscheidungen über Restrisiken |
|  | Risikomatrix als Bild | SVG, PNG | Beide Matrizen nebeneinander, etwa für Folien |
|  | Wirkungskette als Bild | SVG, PNG | Kette der zuletzt gewählten Bedrohung mit Restrisiko, Stärke und Begründung |
| **EU-KI-VO-Check** | PDF-Bericht | PDF | Einstufungsbericht mit Risikoklasse, Entscheidungspfad und Pflichten |
|  | Excel-Arbeitsmappe | XLSX | Einstufung, Pflichten und Stand je Anforderung |
|  | Statusdatei | JSON | Wieder einlesbarer Stand mit Antworten, Entscheidungspfad und erledigten Pflichtpunkten |
|  | Entscheidungspfad als Bild | SVG, PNG | Jeder beantwortete Schritt mit Frage und Antwort |
| **DSGVO-Check** | PDF-Bericht | PDF | DSGVO-Vorprüfung mit DSFA-Einschätzung und verknüpften Maßnahmen |
|  | Excel-Arbeitsmappe | XLSX | Alle Fragen mit Antwort, Artikel und Kommentar, DSFA-Ergebnis, Handlungsempfehlungen, Angaben für das Verzeichnis von Verarbeitungstätigkeiten und Pflichtenstand nach Rolle |
|  | CSV-Export | CSV | Fragebogen, Handlungsempfehlungen, DSFA-Urteil und Pflichtenstand nach Rolle |
|  | Statusdatei | JSON | Wieder einlesbarer Stand der DSGVO-Bewertung |
| **Modulübergreifend** | Freigabevermerk | HTML, TXT | Entscheidung über den Einsatz des Systems mit den Entscheidungen über hohe und kritische Restrisiken |
|  | Word-Bericht | DOCX | Bearbeitbare Fassung der Berichte; Inhalte, Ausgabe und Berichtssprache sind wählbar |
|  | Nachweispaket | ZIP | Berichte der verwendeten Checks, maschinenlesbarer Stand, Prüfsummenverzeichnis und Herkunftsangaben |
|  | Anhang-IV-Bericht | JSON, OSCAL | Stand der technischen Dokumentation nach Anhang IV, im OSCAL-Format oder als Betreiberdossier nach Art. 26 |
|  | Feldgenauer Export | CSV, JSON | Bewertung des EU-KI-VO-Checks in einem selbst festgelegten Zielformat |
|  | Maßnahmen-Register | CSV | Maßnahmen nach den Filtern im Register, mit dem letzten Nachweis |
|  | Gesamtexport | JSON | Vollständiger, wieder einlesbarer Stand aller Module mit dem gesamten Maßnahmen-Register, auch Kommentare, Verlauf und Ticketreferenzen |
|  | Projektdatei | JSON | Datensicherung außerhalb des Browsers und Gerätewechsel |

### Inhalt der Berichte

Ein Bericht gibt wieder, was im Assessment vorhanden ist. Was Sie nicht verwendet haben, zum Beispiel Entscheidungen, Nachweise oder die Freigabe, kommt darin nicht vor. Noch offene Bewertungen nennt er dort, wo ein Ergebnis sonst falsch verstanden würde.

- **Vollständiger Bericht:** Die Schaltflächen zum Herunterladen erzeugen immer den Bericht mit allem, was vorhanden ist.
- **Inhalte auswählen:** „Inhalte auswählen“ zeigt die Kapitel, die es in diesem Assessment gibt. Sie nehmen heraus, was nicht in den Bericht soll. Die Schaltfläche steht an den PDF-Berichten einschließlich des Vergleichsberichts, an den Excel-Arbeitsmappen der drei Checks und am Nachweispaket. Der Word-Bericht beginnt immer mit dieser Auswahl. Bei PDF und Word wählen Sie hier auch die Sprache.
- **Immer enthalten:** Deckblatt, Inhaltsverzeichnis und Angaben zum Dokument gehören zu jedem Bericht, in Excel das Blatt mit der Übersicht oder den Dokumentinformationen. Haben Sie Kapitel herausgenommen, nennt dort die Zeile „Enthaltene Kapitel“, was der Bericht enthält.
- **Gemerkte Auswahl:** Die Anwendung merkt sich die Auswahl je Assessment, bis Sie die Seite neu laden oder schließen.
- **Dateien zum Sichern und Weiterarbeiten:** Projektdatei, Gesamtexport und Vollsicherung sind immer vollständig und haben keine Auswahl.

![Dialog „Inhalte auswählen“ zum PDF-Bericht des KI-Risiko-Checks: Kapitel mit Kontrollkästchen, zwei davon abgewählt, darunter die Berichtssprache](images/riskfant-handbuch-inhalte.jpg)

*Inhalte auswählen. Zur Auswahl stehen die Kapitel, die es in diesem Assessment gibt.*

| Check | Kapitel, soweit vorhanden |
|---|---|
| **KI-Risiko-Check** | Management-Zusammenfassung; Geltungsbereich, Methodik und Einschränkungen; Risikoregister; Bedrohungsbewertungen; Maßnahmenregister; Entscheidungen über Restrisiken; Nachweise der Wirksamkeit; Wirkungsketten; Freigabe des Systems; Überprüfungen nach Änderungen; Nicht relevante Bedrohungen; Offene Katalogeinträge; Normbezug; Formular für Stellungnahme und Unterschrift. Im Vergleichsbericht zusätzlich: Versionsvergleich |
| **EU-KI-VO-Check** | Zusammenfassung; Geltungsbereich, Methodik und Einschränkungen; Einstufung und Entscheidungspfad; Pflichtenprüfung; Grundrechte-Folgenabschätzung (Art. 27); DORA-Governance-Nachweis (Finanzsektor); Maßnahmen zu den Pflichten; Stand der Freigabe; Rechtsquellen; Formular für Stellungnahme und Unterschrift |
| **DSGVO-Check** | Zusammenfassung; Geltungsbereich, Methodik und Einschränkungen; DSFA-Bestimmung nach Art. 35; Angaben für das Verzeichnis von Verarbeitungstätigkeiten; Detailantworten; Plausibilitätshinweise; Pflichtenstand nach Rolle; Doppelregulierung: EU-KI-VO und DSGVO; Maßnahmen zu den Prüfpunkten; Stand der Freigabe; Rechtsstand; Formular für Stellungnahme und Unterschrift |

- **Excel:** Die Arbeitsmappen führen die Inhalte auf eigenen Blättern. Geltungsbereich und Formular gibt es dort nicht.
- **Formular:** Das Formular für Stellungnahme und Unterschrift ist leer und wird außerhalb der Anwendung ausgefüllt. Die Freigabe des Systems halten Sie unter „Entscheidung & Freigabe“ fest.
- **Doppelregulierung:** Das Kapitel erscheint, sobald das KI-System im EU-KI-VO-Check eingestuft ist.
- **DORA:** Das Kapitel erscheint bei Hochrisiko-KI-Systemen für Kreditwürdigkeit oder für Lebens- und Krankenversicherungen, sobald mindestens eine Bedrohung relevant ist. Es nennt nur Themen, zu denen das Assessment einen Beleg enthält.

### Hinweise zu einzelnen Exporten

- **Word-Bericht:** Sie wählen die Inhalte je verwendetem Check und die Berichtssprache, bei mehreren Checks auch, ob ein kombiniertes Dokument oder je Modul ein Dokument entsteht. Das Dokument enthält ein Deckblatt, nummerierte Kapitel und ein aktualisierbares Inhaltsverzeichnis.
- **Nachweispaket:** Das ZIP-Archiv enthält zu jedem verwendeten Check den PDF- und den Excel-Bericht. Mit „Inhalte auswählen“ nehmen Sie Berichte oder einzelne Kapitel heraus. Der maschinenlesbare Stand enthält immer das ganze Assessment, auch was in den Berichten fehlt; bedenken Sie das vor der Weitergabe. Ein Prüfsummenverzeichnis nennt jede Datei. „Nachweispaket prüfen“ kontrolliert ein vorhandenes Paket gegen dieses Verzeichnis: Jede Datei muss aufgeführt und unverändert sein; zusätzliche, doppelte oder unzulässig benannte Dateien werden abgelehnt. Das Ergebnis nennt den Paket-Hash. Bei einem Paket ohne Signatur vergleichen Sie ihn mit einem getrennt erhaltenen Wert. Frühere Fassungen der Anwendung prüfen nur Pakete mit allen sechs Berichten.
- **Anhang-IV-Bericht:** Der Bericht führt die Punkte aus Anhang IV mit Stand und Lücken auf. Lücken werden markiert, nie aufgefüllt. Er ersetzt nicht die technische Dokumentation des Anbieters. Formate, die für die Einstufung oder Rolle nicht einschlägig sind, kennzeichnet der Dialog.
- **Feldgenauer Export:** Ein Profil legt Zielspalten, Datentypen und Feldzuordnung fest. Profile legen Sie im Editor an, mit Vorschau der ersten Zeilen, und tauschen sie als JSON-Datei aus.
- **Statusdateien und Sicherungspunkte:** Statusdateien des EU-KI-VO-Checks und des DSGVO-Checks lesen Sie im Bereich „Einlesen und Sicherungspunkte“ wieder ein. Sicherungspunkte des DSGVO-Checks sind im Assessment gespeichert, entstehen automatisch vor dem Zurücksetzen und vor jedem Import und ersetzen keine heruntergeladene Sicherung. Projektdatei, Gesamtexport, Paket, Arbeitsdatei und Vollsicherung enthalten sie, Berichte und Statusdateien nicht.

![Ansicht Exporte und Berichte: links Suche und Modulfilter, rechts Karten für PDF-Berichte, Word-Bericht und Bildexporte mit ihrem Inhalt und den Schaltflächen zum Herunterladen](images/riskfant-handbuch-exporte.jpg)

*Exporte & Berichte. Jede Karte nennt Format, Inhalt und Zweck des Exports.*

<a id="speichern"></a>

## Speichern, Sichern, Wiederherstellen

riskfant speichert jede Änderung automatisch im Browser; die Kopfzeile zeigt den Speicherstand. Dieser Stand ist an Browserprofil und Gerät gebunden und weder portable Datei noch benannte Version. Für alles, was Sie behalten oder weitergeben möchten, erstellen Sie eine Datei. Die Funktionen dafür stehen im Menü „Projekt“.

| Eintrag im Menü „Projekt“ | Funktion |
|---|---|
| Version speichern … | Legt eine benannte Version mit Änderungsnotiz an, erhöht die Versionsnummer, hält den Stand als Vergleichsbasis fest und lädt zusätzlich eine Sicherungsdatei dieser Version herunter. Tastenkürzel Strg+S. |
| Versionsverlauf | Listet alle gespeicherten Versionen mit Datum und Änderungsnotiz, die neueste zuerst, und kennzeichnet die Vergleichsbasis. Den Stand einer älteren Version laden Sie aus ihrer Sicherungsdatei. |
| Neues Assessment … | Legt ein weiteres Assessment an; das bisherige bleibt im Portfolio. |
| Projektdatei importieren … | Liest eine Projektdatei ein, nach Prüfung und Vorschau, als Ersatz des geöffneten oder als neues Assessment. Eine verknüpfte Arbeitsdatei bleibt beim Ersetzen unverändert, ihre Verknüpfung wird gelöst. |
| KI-Vorschläge öffnen | Öffnet Bewertungsvorschläge aus einem KI-Werkzeug zur Prüfung, siehe [KI-Vorschläge übernehmen](#ki-vorschlaege). |
| MCP-Server einbinden und nutzen | Erklärt, wie ein KI-Werkzeug mit dem riskfant-MCP-Server eine Vorschlagsdatei erstellt, mit Einträgen und Beispielauftrag zum Kopieren. |
| Gesamtexport (JSON) importieren … | Übernimmt einen vollständigen Export wieder in die Anwendung. Dateien aus einer neueren Hauptversion werden abgelehnt; vor dem Ersetzen fragt die Anwendung nach. |
| Sichern & Wiederherstellen … | Sichert alle gespeicherten Assessments und stellt einen geprüften Dateistand als neues Assessment wieder her. |
| Speicherstatus & Vollsicherung … | Zeigt Speicherort, belegten Platz, den letzten Export und die Arbeitsdatei; lädt die Vollsicherung herunter. |
| Projektdatei exportieren | Erzeugt die Projektdatei des geöffneten Assessments. |
| Assessment-Paket exportieren … | Erstellt ein übertragbares Paket mit wählbarem Umfang, offen lesbar oder verschlüsselt. |
| Datenbestand & Löschen | Zeigt die Daten dieser Anwendung in diesem Browser und löscht sie nach Bestätigung. |
| Automatisch gespeicherten Stand löschen … | Entfernt den geöffneten Arbeitsstand aus dem Browser und ersetzt ihn durch ein leeres Assessment. Eine verknüpfte Arbeitsdatei bleibt unverändert, ihre Verknüpfung wird gelöst. |

### Projektdatei

Die Projektdatei im Format `.ai-risk-project.json` ist Ihre eigene Sicherung und der Weg auf ein anderes Gerät. Sie enthält Ihre Eingaben und stabile Referenzen; Katalogtexte stellt die Anwendung beim Import wieder her. Einen selbst importierten Katalog und das zugewiesene Portfolio-Profil mit seinem Risikomodell enthält sie vollständig. So stellen Sie ein Assessment auf einem anderen eigenen Gerät wieder her: Projektdatei exportieren, auf das andere Gerät übertragen, dort die Anwendung öffnen und „Projektdatei importieren …“ wählen.

### Versionen

Benannte Versionen halten einen Stand mit Änderungsnotiz fest. Zusammen mit Exporten und dokumentierten Begründungen bilden sie die nachvollziehbare Spur Ihrer Entscheidungen. Speichern Sie eine Version, wenn ein Arbeitsabschnitt abgeschlossen ist, etwa nach einer Freigabe.

### Vollsicherung und Wiederherstellung

- **Vollsicherung:** Eine Datei mit allen Assessments, die in diesem Browser gespeichert sind, samt eigenen Katalogen und zugewiesenen Portfolio-Profilen. Einstellungen, Dateiverknüpfungen und Schlüsseldateien sind nicht enthalten. Ist der Datenbestand größer als rund 50 MB, entstehen mehrere Dateien. Bewahren Sie alle auf; jede enthält einen Teil der Assessments und lässt sich einzeln wiederherstellen. Lässt sich ein Assessment aus der Sicherung nicht wiederherstellen, nennt die Meldung seinen Namen.
- **Wiederherstellen:** Im Dialog „Sichern & Wiederherstellen“ wählen Sie eine Vollsicherung, Notfallsicherung, Projektdatei, ein Assessment-Paket oder eine verschlüsselte Datei. Die Prüfung verändert keine Daten. Nach der Vorschau bestätigen Sie, und der Stand entsteht als neues Assessment; bestehende Assessments bleiben erhalten.
- **Beschädigtes Assessment:** Lassen sich die gespeicherten Daten eines Assessments nicht mehr lesen, öffnet riskfant beim Start ein anderes. Im Portfolio steht das betroffene als „nicht lesbar“; die Notfallsicherung im Dialog „Sichern & Wiederherstellen“ enthält seine Daten unverändert.
- **Offene Formulare:** Eingaben in einem Formular unter „Steuerung“ zählen erst, wenn Sie sie festhalten oder speichern. Sind noch welche offen, fragt der Browser nach, bevor die Seite geschlossen oder neu geladen wird.
- **Sicherungshinweis:** Nach Änderungen erinnert die Anwendung an eine Sicherungsdatei. Der Dialog „Speicherstatus & Sicherung“ zeigt, ob der Browser den Speicher vor Bereinigung schützt.

### Arbeitsdatei und fortlaufendes Speichern

Unter „Speicherstatus & Vollsicherung …“ verknüpfen Sie eine Arbeitsdatei. Bei verknüpfter Datei schreibt die Anwendung den vollständigen Stand kurz nach jeder Änderung in diese Datei, einschließlich Kommentaren und Verlauf der Maßnahmen. „Ablageort wählen“ legt eine offene Arbeitsdatei an, „Neue verschlüsselte Datei anlegen“ eine geschützte. Im Portfolio öffnen Sie eine vorhandene Arbeitsdatei über „Importieren“. Das setzt voraus, dass der Browser das Bearbeiten lokaler Dateien erlaubt.

Haben Sie auf einem anderen Gerät mit derselben Datei weitergearbeitet, übernimmt riskfant den neueren Stand, sobald Sie das Assessment hier wieder öffnen. Fragt der Browser nach dem Zugriff, bestätigen Sie zuerst „Zugriff erneuern“. Haben Sie auf beiden Geräten etwas geändert, schreibt riskfant nicht in die Datei, bis Sie entscheiden: „Stand der Datei öffnen“ legt diesen Stand als eigenes Assessment an, Ihr bisheriger bleibt unter demselben Namen ohne Arbeitsdatei im Portfolio. „Datei überschreiben“ ersetzt den Stand in der Datei durch den dieses Browsers; was nur in der Datei stand, ist danach verloren.

Zwei Stände führt riskfant nicht zusammen. Bearbeiten Sie dieselbe Datei deshalb nicht gleichzeitig auf zwei Geräten. Verwenden Sie auf allen Geräten Version 1.1.0 oder neuer: Frühere Versionen vergleichen den Stand der Datei nicht und überschreiben ihn.

### Assessment-Paket

Das Assessment-Paket ist für die Weitergabe gedacht. Standard ist das vollständige Assessment; für gezielte Übergaben wählen Sie einzelne Module ab. Was ein Modul fachlich braucht, kommt automatisch mit. Kommentare, Verlauf und Ticketreferenzen der Maßnahmen sind enthalten; wählen Sie „Kommentare, Verlauf und Ticketreferenzen mitgeben“ ab, um sie wegzulassen. Dann fehlen sie auch nach dem Wiedereinlesen, und der Import weist darauf hin. Das offene JSON-Paket ist direkt lesbar. Die verschlüsselte Datei schützt den Inhalt; dazu entsteht eine separate Schlüsseldatei, ohne die sie sich nicht öffnen lässt. Bewahren Sie Schlüsseldateien getrennt auf.

Paket und Arbeitsdatei haben höchstens 32 MB, damit sie sich wieder einlesen lassen. Größere Assessments sichern Sie mit der Vollsicherung.

### Daten löschen

„Datenbestand & Löschen“ zeigt die Daten dieser Anwendung in diesem Browser. Die Löschung umfasst die angezeigten Einträge einschließlich ihrer lokalen Sicherungskopien und lässt sich nicht rückgängig machen. Heruntergeladene Dateien und Arbeitsdateien auf dem Datenträger bleiben erhalten; diese löschen Sie selbst.

> Ein ausgelöster Download bestätigt nicht, dass die Datei dauerhaft gesichert ist. Prüfen Sie den Download-Ordner. Die Speicherung im Browser schützt die Daten nicht vor Personen, die Zugriff auf dieses Browserprofil haben.

![Geöffnetes Menü Projekt mit den Gruppen Arbeitsstand, Import, Sicherung und Datenschutz](images/riskfant-handbuch-projektmenue.jpg)

*Menü „Projekt“. Arbeitsstand, Import, Sicherung und Datenschutz an einer Stelle.*

<a id="portfolio"></a>

## Portfolio und Individualisierung

Das „Portfolio“ unter „Steuerung“ verwaltet mehrere Assessments nebeneinander. Jedes Assessment wird für sich gespeichert; wenn Sie ein anderes öffnen, sehen Sie genau dessen Stand.

- **Übersicht:** Je Assessment zeigt die Tabelle Version, Stand des KI-Risiko-Checks mit höchstem Restrisiko, Einstufung nach der EU-KI-Verordnung, Stand des DSGVO-Checks, Maßnahmen und das Änderungsdatum, dazu den Stand der Freigabe mit der nächsten Überprüfung. Schnellfilter zeigen Assessments mit hohen Risiken, mit erforderlicher DSFA, mit überfälligen Maßnahmen oder mit fälliger Überprüfung.
- **Importieren:** „Assessment-Paket importieren …“, „Arbeitsdatei öffnen …“ und „Projektdatei als neues Assessment …“.
- **Menü je Zeile:** Öffnen, Umbenennen, Duplizieren, Projektdatei exportieren, Assessment-Paket exportieren, Arbeitsdatei speichern unter und Löschen.
- **Sicherung & Speicher:** öffnet Sicherung, Wiederherstellung und Speicherstatus.

![Portfolio mit zwei Beispiel-Assessments: je Zeile Version, Stand der drei Module, Maßnahmen und Änderungsdatum, bei einem davon der Stand der Freigabe](images/riskfant-portfolio.jpg)

*Portfolio. Alle Assessments dieses Browsers mit ihrem Stand je Modul.*

### Individualisierung

Über „Individualisierung“ passen Sie die Anwendung an die Vorgaben Ihrer Organisation an. Ein Portfolio-Profil enthält zusätzliche Maßnahmen, Bewertungshinweise und ein Risikomodell.

- **Profil erstellen:** „Neues Profil erstellen“ führt in fünf Schritten durch Stammdaten, Risikomodell, Hinweise, Maßnahmen sowie Prüfen und Speichern. JSON-Kenntnisse sind nicht nötig.
- **Profil importieren:** Eine Profildatei wird vollständig lokal auf Aufbau, Größe, Texte in beiden Sprachen, Maßnahmen und erlaubte Risikomodelle geprüft. Die Prüfung bewertet die technische Verwendbarkeit, nicht die fachliche Eignung.
- **Profil zuweisen:** Die Zuweisung kopiert die aktive Profilversion als festen Stand in genau ein Assessment. Sie wählen das Assessment, vergleichen aktuellen und künftigen Stand und bestätigen. Es besteht keine laufende Verknüpfung zum Portfolio-Profil; spätere Änderungen am Profil wirken erst nach erneuter Zuweisung.
- **Maßnahmen und Hinweise nutzen:** Die Maßnahmen des Profils stehen an den zugeordneten Bedrohungen unter den Katalogmaßnahmen und lassen sich ebenso übernehmen. Die Hinweise stehen beim Bewerten unter der allgemeinen Erklärung, die Sie über das Infosymbol öffnen. Das Restrisiko bewerten Sie weiterhin selbst.
- **Profil wechseln oder entfernen:** Maßnahmen und Hinweise des bisherigen Profils werden dann nicht mehr angeboten. Bereits übernommene Maßnahmen bleiben mit Text, Status, Verantwortung und Frist als eigene Maßnahmen erhalten.
- **Ohne Profil:** Es gilt das Standardmodell mit Schutzbedarf 0 bis 3 sowie Eintrittswahrscheinlichkeit und Ausnutzbarkeit jeweils 0 bis 4.

<a id="ki-vorschlaege"></a>

## KI-Vorschläge übernehmen

Ein KI-Werkzeug kann aus dem Code Ihres Systems Bewertungsvorschläge erstellen und als Datei mit der Endung `.riskfant-proposals.json` ablegen. Die Anwendung selbst ruft kein KI-Modell auf und überträgt keine Daten.

1. **Datei öffnen:** Wählen Sie im Menü „Projekt“ den Eintrag „KI-Vorschläge öffnen“. Die Vorschlagsdatei lässt sich auswählen, in den Dialog ziehen oder als Text einfügen. Alle drei Wege durchlaufen dieselbe Prüfung von Größe, Format, Prüfsumme und Kennungen, bevor etwas geöffnet wird.
2. **Ziel wählen:** „Als neue Bewertung anlegen“, „In die geöffnete Bewertung ergänzen“ oder „Geöffnete Bewertung ersetzen“. Beim Ergänzen nennt der Dialog vorher, welche Vorschläge neu sind und welche eine bestehende Bewertung betreffen. Bestehende Bewertungen bleiben gültig, bis Sie den neuen Vorschlag übernehmen. Das Ergänzen lässt sich rückgängig machen.
3. **Jeden Vorschlag prüfen:** Je Bedrohung sehen Sie den Vorschlag mit Begründung und Belegen. Ein Beleg ist eine Stelle im Repository, ein Dokument, die Angabe einer Person oder eine Annahme. Vorschläge, die nur auf Annahmen beruhen, sind gekennzeichnet.
4. **Entscheiden:** Sie übernehmen, ändern oder verwerfen jeden Vorschlag. Mit „Mehrere übernehmen“ wählen Sie mehrere Vorschläge aus, lesen ihre Begründungen in einer Durchsicht und bestätigen die Übernahme ausdrücklich. Erst was Sie übernehmen, gilt als bewertet. Werte, die ein Vorschlag nicht nennt, sind danach leer und offen.

Wie die Vorschlagsdatei entsteht, erklärt der Eintrag „MCP-Server einbinden und nutzen“ im Menü „Projekt“, mit Einträgen und einem Beispielauftrag zum Kopieren. Einzelheiten stehen in der [Dokumentation](https://github.com/gemujekt/riskfant/tree/main/docs) auf den Seiten zum MCP-Server und zur Kommandozeile.

<a id="katalog"></a>

## Eigener Katalog, eigene Bedrohungen

Standardmäßig gilt der mitgelieferte Bedrohungskatalog. Der Bereich „Bedrohungskatalog“ in der Systeminfo erweitert oder ersetzt ihn.

- **Eigene Bedrohungen verwalten:** Sie ergänzen projektspezifische Bedrohungen. Eine eigene Bedrohung erscheint mit dem Hinweis „Benutzerdefiniert“ und wird wie eine Katalogbedrohung bewertet.
- **Katalog importieren:** Sie laden einen eigenen strukturierten Katalog. Er wird dauerhaft im Assessment gespeichert. Bewertungen der Katalogbedrohungen beginnen neu, eigene Bedrohungen und Maßnahmen bleiben erhalten. Der Dialog nennt vorher geänderte Nummern eigener Bedrohungen, Maßnahmen, deren Verknüpfung gelöst wird, und KI-Vorschläge, deren Bedrohung der neue Katalog nicht enthält.
- **Aktuellen Katalog exportieren:** Der Export dient als Vorlage für einen eigenen Katalog und als Nachweis des verwendeten Stands.

Das Portfolio kennzeichnet Assessments, die auf einem älteren Katalogstand beruhen. Aufbau und Quellen des Katalogs erläutert die [Dokumentation](https://github.com/gemujekt/riskfant/tree/main/docs).

<a id="hilfe"></a>

## Hilfe, Suche und Tastenkürzel

- **Hilfe & Anleitung:** Die eingebaute Hilfe öffnen Sie über das Fragezeichen in der Kopfzeile. Sie enthält Einstieg, Arbeitsablauf, Speichern und Exportieren, häufige Fragen, Glossar und Tastenkürzel und lässt sich durchsuchen.
- **Suchen und springen:** Die Suche in der Kopfzeile findet Bedrohungen, Fragen, Pflichten, Maßnahmen und Bereiche und springt direkt dorthin. Einen Bereich finden Sie auch über das, was Sie dort tun wollen, zum Beispiel „Vorfall“ oder „Neues Assessment“.
- **Sprache und Darstellung:** Sprache und Farbschema wechseln Sie in der Kopfzeile. Berichte erzeugen Sie unabhängig von der Sprache der Oberfläche auf Deutsch oder Englisch.

Die Tastenkürzel gelten überall, solange kein Eingabefeld aktiv ist. Auf einem Mac steht Cmd für Strg.

| Tasten | Wirkung |
|---|---|
| Strg + K | Suchen und springen |
| Strg + B | Navigation aus- und wieder einblenden; bei maximierter Arbeitsfläche Kopfzeile und Navigation einblenden |
| Strg + S | Version speichern |
| Alt + Pfeil links, Alt + Pfeil rechts | Vorherige oder nächste Ansicht |
| Esc | Dialog oder Menü schließen |
| ? | Übersicht der Tastenkürzel öffnen |
| Pfeil auf, Pfeil ab | In der Bedrohungsliste zur vorherigen oder nächsten Bedrohung |
| Leertaste | Bedrohung für eine gemeinsame Entscheidung markieren |
| Eingabe | Von der Liste zur Bewertung der gewählten Bedrohung |
| 0 bis 4, Entf, Pfeil links, Pfeil rechts | In Bewertungsskalen: Stufe setzen, leeren, Fokus bewegen |

![Eingebaute Hilfe und Anleitung: links das Inhaltsverzeichnis mit Suche, rechts die Abschnitte zum Leistungsumfang und zum Aufbau der Oberfläche](images/riskfant-handbuch-hilfe.jpg)

*Hilfe & Anleitung. Die eingebaute Hilfe mit Inhaltsverzeichnis, Suche, Glossar und Tastenkürzeln.*

<a id="datenschutz"></a>

## Datenschutz und Datenhoheit

- **Lokale Verarbeitung:** Die gesamte Anwendung läuft in Ihrem Browser, ohne Server, Anmeldung oder Telemetrie. Keine Ihrer Eingaben verlässt Ihr Gerät.
- **Speicherort:** Der Arbeitsstand liegt im Speicher Ihres Browserprofils, getrennt nach Browserprofil und Herkunft der Anwendung. Wer Zugriff auf dieses Browserprofil hat, kann die Daten einsehen.
- **Dateien:** Exporte, Projektdateien und Sicherungen enthalten Ihre Eingaben. Geben Sie sie nur an Berechtigte weiter; für vertrauliche Übergaben eignet sich das verschlüsselte Assessment-Paket.
- **Verantwortung:** Für personenbezogene Daten, die Sie selbst eintragen, ist Ihre Organisation als einsetzende Stelle verantwortlich, nicht der Hersteller dieser Software. Einzelheiten stehen in den Datenschutzhinweisen unter „Rechtliche Informationen“.
- **Löschen:** „Datenbestand & Löschen“ im Menü „Projekt“ entfernt die Daten der Anwendung aus dem Browser. Heruntergeladene Dateien löschen Sie selbst.

<a id="verantwortung"></a>

## Verantwortungsvoll einsetzen

- **Orientierungshilfe:** riskfant ist ein Hilfsmittel zur Selbsteinschätzung. Die Anwendung ist keine Rechts- oder Fachberatung und trifft keine verbindliche Konformitätsbestimmung. Die rechtlichen Hinweise zu jedem Modul stehen vollständig unter „Rechtliche Informationen“.
- **Fachliche Prüfung:** Ergebnisse folgen festen Regeln aus Ihren Angaben. Prüfen Sie Einstufungen, DSFA-Vorprüfung und Risikowerte fachlich, bevor Sie Entscheidungen darauf stützen. Der Bearbeitungsstand ist kein Nachweis rechtlicher Konformität.
- **Rechtsstand:** EU-KI-VO-Check und DSGVO-Check nennen den Rechtsstand, auf dem sie beruhen. Nach Änderungen der Rechtslage und nach dem Import älterer Stände verlangt die Anwendung eine erneute Prüfung.
- **Begründungen festhalten:** Dokumentieren Sie, warum eine Bedrohung nicht relevant ist, worauf eine Bewertung beruht und welche Maßnahme ein Restrisiko senkt. Gespeicherte Versionen und Exporte machen den Stand nachvollziehbar.
- **Restrisiken entscheiden:** Hohe und kritische Restrisiken verlangen eine ausdrückliche Entscheidung der Verantwortlichen: weitere Maßnahmen oder eine dokumentierte Risikoakzeptanz.

### Lizenz und Begleitdokumente

Die Anwendung steht unter der Lizenz Apache 2.0, die Inhalte des Katalogs unter CC BY 4.0. Die Begleitdokumente gehören zum Repository und zu jedem Release: [LICENSE](https://github.com/gemujekt/riskfant/blob/main/LICENSE), [LICENSE-CONTENT](https://github.com/gemujekt/riskfant/blob/main/LICENSE-CONTENT.md), [NOTICE](https://github.com/gemujekt/riskfant/blob/main/NOTICE), [TRADEMARKS](https://github.com/gemujekt/riskfant/blob/main/TRADEMARKS.md), [Drittanbieter-Lizenzen](https://github.com/gemujekt/riskfant/releases/latest), die Komponentenliste [SBOM](https://github.com/gemujekt/riskfant/releases/latest), die Schwachstellenbewertung [VEX](https://github.com/gemujekt/riskfant/releases/latest) und die [Prüfsummen](https://github.com/gemujekt/riskfant/releases/latest). In der Anwendung finden Sie dieselben Angaben unter „Rechtliche Informationen“.
