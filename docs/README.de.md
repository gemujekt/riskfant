<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="../.github/assets/riskfant-logo-dark.svg">
  <img src="../.github/assets/riskfant-logo-light.svg" alt="riskfant" width="340">
</picture>

### KI-Risikobewertung, die Teams entscheidungsfähig macht

Beschreiben Sie Ihr KI-System einmal. riskfant führt Sie durch seine Bedrohungen, die EU-KI-Verordnung und die DSGVO,<br>
weiter zu Maßnahmen, zur Entscheidung über hohe Restrisiken und zur Freigabe des Systems.<br>
Die Berichte zeigen Prüfung, Revision und Leitung, wie das Ergebnis entstanden ist.<br>
Open Source, im Browser, ohne Konto und ohne Server.

[English](../README.md) | [Benutzerhandbuch](../manual/BENUTZERHANDBUCH.md) | [Releases](https://github.com/gemujekt/riskfant/releases) | [Änderungen](../CHANGELOG.md)

[![Aktuelles Release](https://img.shields.io/github/v/release/gemujekt/riskfant?label=Release&color=b64a1b)](https://github.com/gemujekt/riskfant/releases/latest)
[![Prüfungen](https://github.com/gemujekt/riskfant/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/gemujekt/riskfant/actions/workflows/ci.yml)
[![Code: Apache 2.0](https://img.shields.io/badge/Code-Apache%202.0-263244)](../LICENSE)
[![Katalog: CC BY 4.0](https://img.shields.io/badge/Katalog-CC%20BY%204.0-263244)](../LICENSE-CONTENT.md)

**[riskfant im Browser öffnen](https://www.riskfant.com/riskfant/)**

<a href="https://www.riskfant.com/riskfant/"><img src="media/riskfant-tour-en.webp" alt="Animierter Gang durch ein Beispiel-Assessment: die Startansicht, die Systemübersicht mit dem nächsten Schritt, eine Bedrohung mit inhärentem Risiko und Restrisiko, die Risikomatrizen, das Ergebnis von EU-KI-VO-Check und DSGVO-Check, die Wirkungsketten, der Nachweis zu einer Maßnahme, die Entscheidung über ein hohes Restrisiko, die Freigabe mit einer Auflage, die Überprüfung nach einer Änderung und die Auswahl der Berichtsinhalte" width="920"></a>

<sub>Die Aufnahmen zeigen fiktive Beispielsysteme mit fiktiven Bewertungen in der englischen Oberfläche.</sub>

</div>

## In einer Minute starten

| Weg | So geht es |
|---|---|
| **Im Browser** | Öffnen Sie [www.riskfant.com/riskfant](https://www.riskfant.com/riskfant/) oder die Fassung auf [GitHub Pages](https://gemujekt.github.io/riskfant/). |
| **Als eine Datei** | Laden Sie `index.html` aus dem [aktuellen Release](https://github.com/gemujekt/riskfant/releases/latest) herunter und öffnen Sie die Datei per Doppelklick. Sie braucht keine Installation und keine Internetverbindung. |
| **Aus dem Quellcode** | Mit der Node.js-Version aus `.nvmrc`: `npm ci`, dann `npm run build`. Das Ergebnis ist `dist/index.html`. Mehr in [CONTRIBUTING.md](../.github/CONTRIBUTING.md#development-setup) (Englisch). |

Alle drei Wege führen zur selben Anwendung. Nutzen Sie einen aktuellen Desktop-Browser: Unterstützt sind Chrome und Edge; in Firefox und Safari läuft die Anwendung und erinnert an eine Sicherungsdatei. Der Browser hält Ihre Assessments getrennt je Adresse, und eine Projektdatei trägt sie von einer zur anderen.

Neu im Thema? [Getting started](GETTING-STARTED.md) (Englisch) führt durch ein erstes Assessment, das [Benutzerhandbuch](../manual/BENUTZERHANDBUCH.md) erklärt jede Ansicht auf Deutsch.

## Wozu riskfant

Wer ein KI-System einführt, bekommt früher oder später dieselben Fragen gestellt. Was kann schiefgehen? Welche Regeln gelten für uns? Was haben wir dagegen getan, und wo steht das? riskfant bringt die Antworten an einen Ort. Jeder Risikowert, jede Einstufung und jede Maßnahme lässt sich auf eine Ihrer Angaben zurückführen.

<table>
  <tr>
    <td width="33%" valign="top"><b>Für alle, die bewerten</b><br>Ein fester Weg von der Systembeschreibung zur Freigabe. Die Anwendung zeigt den nächsten Schritt und was noch offen ist.</td>
    <td width="33%" valign="top"><b>Für alle, die prüfen</b><br>Jeder Wert trägt seine Begründung, seine Maßnahmen und seine Quellen. Entscheidungen und Nachweise nennen Person und Datum. Gespeicherte Versionen und der Vergleich zeigen, was sich wann geändert hat.</td>
    <td width="33%" valign="top"><b>Für alle, die entwickeln</b><br>Derselbe Katalog und dieselbe Bewertung laufen im eigenen Repository, in jedem Build und im KI-Assistenten.</td>
  </tr>
</table>

> [!NOTE]
> riskfant ist eine Hilfe zur Selbsteinschätzung. Die Anwendung ist keine Rechtsberatung, kein Zertifikat und keine Konformitätsbewertung, und sie untersucht Ihr System nicht selbst. Jede Bewertung setzen Sie.

## So läuft ein Assessment ab

Das Systemprofil steht am Anfang, weil die drei Checks darauf aufbauen. Die Checks sind voneinander unabhängig, Sie können also nur den durchführen, den Sie brauchen; die Freigabe eines Systems setzt alle drei voraus. Die Systemübersicht nennt jederzeit den nächsten Schritt. Die Bilder führen zu ihren Animationen.

### 1. Beginnen und das System beschreiben

Beginnen Sie mit Ihrem eigenen System, öffnen Sie eines von zwei erfundenen, vollständig bewerteten Beispielen oder eine vorhandene Datei. Das Systemprofil stellt danach fünf kurze Fragen: wie das System gebaut ist, wofür es eingesetzt wird, wer es nutzt und wer betroffen ist, welche Rolle Ihre Organisation hat und in welcher Phase das System steht. Die Antworten bestimmen, welche Bedrohungen empfohlen werden. Bedrohungen, die nicht zum Profil passen, bleiben verfügbar und sind als solche gekennzeichnet.

<a href="media/riskfant-system-profile-en.webp"><img src="media/riskfant-system-profile-still-en.webp" alt="Systemprofil: die fünf beantworteten Fragen zu Architektur, Zweck, Nutzenden, Rolle und Einsatzphase und ihre Wirkung auf die Auswahl, mit der Zahl der empfohlenen, optionalen und nicht relevanten Bedrohungen" width="920"></a>

### 2. Die Bedrohungen bewerten

Der Katalog beschreibt jede Bedrohung mit Auswirkung, Beispiel und Fundstellen in Rahmenwerken wie OWASP, NIST und MITRE ATLAS und enthält auch Bedrohungen für Agenten. Sie entscheiden, ob eine Bedrohung relevant ist, bewerten das inhärente Risiko, übernehmen Maßnahmen oder ergänzen eigene und bewerten das Restrisiko, das bleibt. riskfant weist auf Bewertungen hin, die nicht zusammenpassen, zum Beispiel ein niedrigeres Restrisiko ohne umgesetzte Maßnahme.

<a href="media/riskfant-threat-assessment-en.webp"><img src="media/riskfant-threat-assessment-still-en.webp" alt="Bedrohungen bewerten: links die Liste der Bedrohungen mit inhärentem Risiko und Restrisiko, rechts die Bewertung der gewählten Bedrohung. Mit der umgesetzten Maßnahme ist ihr Restrisiko von mittel auf niedrig gesunken" width="920"></a>

### 3. Nach EU-KI-Verordnung einstufen

Ein geführter Fragebaum führt zur Risikoklasse und zu Ihren Rollen. Jede Frage nennt die Artikel, auf denen sie beruht, und eine Spalte daneben zeigt nach jeder Antwort, was sich ändert. Das Ergebnis ist eine Arbeitsliste der Pflichten mit Artikelbezug und Fristen. Solange eine Antwort offen oder unklar ist, ist das Ergebnis als vorläufig gekennzeichnet.

<a href="media/riskfant-eu-ai-act-en.webp"><img src="media/riskfant-eu-ai-act-still-en.webp" alt="Ergebnis des EU-KI-VO-Checks: begrenztes Risiko mit Transparenzpflichten für einen Anbieter, die noch offenen Anforderungen und die Pflichtengruppen mit dem Tag, ab dem sie gelten" width="920"></a>

### 4. Den Datenschutz prüfen

Der DSGVO-Check erfasst die Verarbeitung personenbezogener Daten, vom Anwendungsbereich über Rollen und Rechtsgrundlagen bis zu Betroffenenrechten und Übermittlungen. Er enthält die Vorprüfung für eine Datenschutz-Folgenabschätzung nach Art. 35 DSGVO.

### 5. Zusammenhänge der Bedrohungen erkennen

Manche Bedrohungen begünstigen andere: Vergiftete Dokumente in einer Wissensbasis können zum Beispiel versteckte Anweisungen in das System tragen. „Wirkungsketten“ zeigt diese Verbindungen zwischen den relevanten Bedrohungen, mit ihrer Stärke und der Begründung aus dem Katalog. Eine Rangfolge nennt die Bedrohungen, bei denen eine weitere Maßnahme mehreren anderen entgegenwirken kann. Risikowerte ändert die Ansicht nicht.

<a href="media/riskfant-threat-chains-en.webp"><img src="media/riskfant-threat-chains-still-en.webp" alt="Wirkungsketten: in der Mitte die gewählte Bedrohung, indirekte Prompt Injection, links die Bedrohung, die sie begünstigt, rechts vier Bedrohungen, die sie begünstigt, jeweils mit Restrisiko, Stärke der Verbindung und Begründung" width="920"></a>

### 6. Maßnahmen umsetzen und ihre Wirksamkeit belegen

Die Maßnahmen aus allen Checks laufen in einem Register zusammen, mit Status, Verantwortlichen, Terminen, Kommentaren und Verlauf. Eine abgelehnte oder zurückgestellte Maßnahme bleibt mit ihrer Entscheidung sichtbar. Zu einer umgesetzten Maßnahme halten Sie fest, wer ihre Wirksamkeit wann, wie und mit welchem Ergebnis geprüft hat, wo der Nachweis liegt und wie lange er gilt. Zeigt die Prüfung keine Wirkung, ist die Maßnahme wieder offen, und riskfant nennt die Restrisiken, die sich auf sie stützen.

<a href="media/riskfant-measures-register-en.webp"><img src="media/riskfant-measures-register-still-en.webp" alt="Maßnahmen-Register: Kennzahlen nach Status, die Filter, die Liste der Maßnahmen und zur gewählten Maßnahme der Nachweis ihrer Wirksamkeit mit Ergebnis, Datum, prüfender Stelle, Gültigkeit und Fundort" width="920"></a>

### 7. Über Restrisiken entscheiden und das System freigeben

Jedes hohe oder kritische Restrisiko braucht eine Entscheidung: akzeptieren, eine weitere Maßnahme ergreifen oder den Einsatz begrenzen. Eine Entscheidung nennt Person und Begründung und gilt höchstens zwölf Monate. Die Freigabe setzt voraus, dass alle Bedrohungen entschieden und bewertet sind, dass diese Risiken eine Entscheidung haben und dass beide rechtlichen Prüfungen abgeschlossen sind. Fehlen zum Beispiel nur noch Nachweise, ist eine Freigabe mit Auflagen möglich. Der Freigabevermerk hält fest, wer was wann und auf welcher Grundlage entschieden hat. Er ist keine Unterschrift.

<a href="media/riskfant-decision-release-en.webp"><img src="media/riskfant-decision-release-still-en.webp" alt="Reiter Freigabe: links der Freigabevermerk eines Systems, das mit einer Auflage freigegeben ist, mit entscheidender Stelle, Datum und nächster Überprüfung, rechts die Voraussetzungen der Freigabe, von denen eine noch offen ist" width="920"></a>

### 8. Nach einer Änderung überprüfen

Melden Sie, was sich geändert hat, zum Beispiel ein neues Modell, eine neue Datenquelle oder ein Vorfall. riskfant nennt nach festen Regeln die Bewertungen, Nachweise und rechtlichen Punkte, die erneut anzusehen sind, jeweils mit Begründung. Sie prüfen Punkt für Punkt und schließen die Überprüfung ab. Risikowerte ändern sich nie von selbst, und solange eine Überprüfung läuft, ist keine Freigabe möglich.

<a href="media/riskfant-review-en.webp"><img src="media/riskfant-review-still-en.webp" alt="Laufende Überprüfung nach einer neuen Datenquelle: die gemeldete Änderung, der Fortschritt und die Liste der betroffenen Bedrohungen mit Begründung, Restrisiko und einem Feld zum Abhaken" width="920"></a>

### 9. Berichten und übergeben

Berichte enthalten, was das Assessment enthält. Die Schaltflächen zum Herunterladen erzeugen den vollständigen Bericht; mit „Inhalte auswählen“ bestimmen Sie die Kapitel der PDF-, Word- und Excel-Berichte und des Nachweispakets.

<a href="media/riskfant-exports-en.webp"><img src="media/riskfant-exports-still-en.webp" alt="Auswahl der Inhalte für den PDF-Bericht zum KI-Risiko-Check: eine Liste der Kapitel, darunter Entscheidungen über Restrisiken, Nachweise der Wirksamkeit, Wirkungsketten und Freigabe, drei davon abgewählt, und die Wahl der Sprache" width="920"></a>

| Format | Für wen | Inhalt |
|---|---|---|
| PDF-Bericht je Prüfung | Leitung, Fachbereiche, Prüfende | Risikomatrizen, bewertete Bedrohungen, Maßnahmen, Nachweise, Entscheidungen und Freigabe; Einstufung mit Entscheidungsweg und Pflichten; DSGVO-Vorprüfung mit der Aussage zur Folgenabschätzung |
| Word-Bericht | Prüfende, die im Dokument kommentieren | Die gewählten Kapitel der Berichte, bearbeitbar, auf Deutsch oder Englisch |
| Excel-Arbeitsmappe und CSV | Risiko-, Compliance- und Projektteams | Jede Bedrohung mit Bewertungen, Maßnahmen und Bezügen zu Rahmenwerken; das Maßnahmen-Register mit Nachweisen |
| Freigabevermerk | Leitung, Prüfende | Die Entscheidung über den Einsatz des Systems mit den Entscheidungen über seine hohen und kritischen Restrisiken, als HTML oder Text |
| Nachweispaket | Prüfung und Revision | Berichte der verwendeten Prüfungen aus einem eingefrorenen Stand, der maschinenlesbare Stand und eine Prüfsummenliste |
| Anhang-IV-Bericht | Anbieter und Betreiber nach der KI-Verordnung | Stand und Lücken der technischen Dokumentation, im OSCAL-Format oder als Betreiberdossier |
| Feldgenauer Export | Ihre eigenen Werkzeuge | Spalten, Datentypen und Feldzuordnung aus einem Profil, das Sie festlegen |
| Gesamtexport und Projektdatei | Sie selbst | Der vollständige Stand mit Kommentaren und Verlauf der Maßnahmen, zum Sichern, für ein anderes Gerät oder zum Weiterarbeiten |

### Mehrere Systeme, eigene Methode

- **Portfolio und Versionen:** mehrere Assessments nebeneinander mit Freigabe und nächster Überprüfung, gespeicherte Versionen und ein Vergleich, der zeigt, was sich geändert hat.
- **Risikomodelle und Individualisierung:** das Standardmodell oder eines von zwei weiteren Modellen, mit eigenen Bewertungshinweisen und Standardmaßnahmen.
- **Eigener Katalog:** einen eigenen Katalog importieren und eigene Bedrohungen ergänzen.
- **KI-Vorschläge:** Ein KI-Assistent entwirft Vorschläge aus Ihrem Repository oder aus Dokumenten. Sie übernehmen, ändern oder verwerfen jeden einzeln; als bewertet gilt nur, was ein Mensch übernimmt.

Ein genauer Blick auf jede Funktion: [Benutzerhandbuch](../manual/BENUTZERHANDBUCH.md) und [Functions in detail](FEATURES.md) (Englisch).

## So entsteht der Risikowert

Eintrittswahrscheinlichkeit (0 bis 4) + Ausnutzbarkeit (0 bis 4) + Schutzbedarf (0 bis 3) = Risikowert

| Summe | 0 bis 5 | 6 bis 8 | 9 bis 10 | 11 |
|---|---|---|---|---|
| **Risikostufe** | Niedrig | Mittel | Hoch | Kritisch |

Jede relevante Bedrohung wird zweimal bewertet: das inhärente Risiko ohne Maßnahmen und das Restrisiko, das mit den umgesetzten Maßnahmen bleibt. Ein niedrigeres Restrisiko ohne umgesetzte Maßnahme wird markiert. Für Organisationen mit einer anderen Methode gibt es zwei weitere Modelle, eine Matrix 3 × 3 und ein Kompaktmodell. Skalen, Beispiele und Grenzen: [das Risikomodell](RISK-MODEL.md) (Englisch).

## Ihre Daten bleiben bei Ihnen

- **Kein Konto, keine Telemetrie.** Assessments liegen im Speicher Ihres Browsers und verlassen ihn nur, wenn Sie sie exportieren. Die Anwendung ruft kein KI-Modell auf und lädt nichts von Dritten.
- **Prüfbare Releases.** Jedes Release enthält SHA-256-Prüfsummen, eine Komponentenliste (SBOM) und eine Schwachstellenbewertung (VEX). Wer den getaggten Quellstand baut, erhält dieselbe `index.html`.
- **Online-Fassungen.** Der Webhoster liefert die Seite aus und verarbeitet die Verbindungsdaten dieses Abrufs, bei GitHub Pages ist das GitHub. Was Sie eingeben, bleibt in Ihrem Browser. Wenn das für Sie nicht in Frage kommt, nutzen Sie die heruntergeladene Datei.

Im Einzelnen: [Architektur und Sicherheit](ARCHITECTURE.md) (Englisch) und [Datenschutzhinweise](DATA-PROTECTION-NOTES.md#deutsch).

## Für Entwicklung und Betrieb

Der Ordner [`open-core/`](../open-core/README.de.md) bringt denselben Katalog und dieselbe Bewertung in Ihr Repository. Legen Sie eine `riskfant.yaml` neben Ihren Code und lassen Sie den Bau scheitern, sobald ein Restrisiko Ihre Schwelle erreicht:

```yaml
- uses: actions/checkout@v7
- uses: gemujekt/riskfant@v1.1.0
  with:
    file: riskfant.yaml
    lang: de
```

- **GitHub Action und Kommandozeile:** vollständiger Workflow mit Code Scanning, weitere CI-Systeme und alle Schalter in [Automation](AUTOMATION.md) (Englisch)
- **MCP-Server:** lesender Zugriff auf Katalog und Bewertung für KI-Assistenten, Einrichtung in der [Anleitung zum MCP-Server](../open-core/docs/mcp.de.md)
- **Katalog als Daten:** versioniertes JSON mit JSON Schema in [`open-core/catalog/`](../open-core/catalog)

## Dokumentation

Das Benutzerhandbuch liegt auf Deutsch und Englisch vor, die Vertiefungsseiten auf Englisch.

| Thema | Seite |
|---|---|
| Jede Ansicht auf Deutsch | [Benutzerhandbuch](../manual/BENUTZERHANDBUCH.md) |
| Erstes Assessment, Schritt für Schritt | [Getting started](GETTING-STARTED.md) |
| Alle Funktionen mit ihrer Begründung | [Functions in detail](FEATURES.md) |
| Risikowerte und Risikostufen | [The risk model](RISK-MODEL.md) |
| Grundlagen von EU-KI-VO-Check und DSGVO-Check | [Regulation](REGULATION.md) |
| Katalog lesen, erweitern oder ersetzen | [The threat catalogue](CATALOGUE.md) |
| Aufbau des Codes, Bau und Sicherheit | [Architecture and security](ARCHITECTURE.md) |
| Begriffe und schnelle Antworten | [Glossary](GLOSSARY.md), [Frequent questions](FAQ.md) |

## Mitmachen

[Fehler melden](https://github.com/gemujekt/riskfant/issues/new?template=bug_report.yml), [Verbesserung vorschlagen](https://github.com/gemujekt/riskfant/issues/new?template=feature_request.yml) oder [Kataloginhalt vorschlagen](https://github.com/gemujekt/riskfant/issues/new?template=catalogue_content.yml), auf Deutsch oder Englisch. Bevor Sie Code oder Texte ändern, lesen Sie [CONTRIBUTING.md](../.github/CONTRIBUTING.md) (Englisch). Bitte stellen Sie nie echte Bewertungen, Zugangsdaten oder personenbezogene Daten ein. Sicherheitslücken melden Sie privat, wie in [SECURITY.md](../.github/SECURITY.md) (Englisch) beschrieben.

## Open Core, Lizenz und Kontakt

Dieses Repository enthält die vollständige Einzelplatz-Anwendung, ohne Einschränkung von Funktionen. Einführung, Unterstützung und ein Aktualisierungsdienst werden getrennt auf [www.riskfant.com](https://www.riskfant.com/start/) angeboten.

Code: [Apache-Lizenz 2.0](../LICENSE). Bedrohungskatalog: [CC BY 4.0](../LICENSE-CONTENT.md). Weitere Hinweise: [NOTICE](../NOTICE) und [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Name und Logo fallen nicht unter diese Lizenzen, siehe [TRADEMARKS.md](../TRADEMARKS.md).

Kontakt: Patrick.Thoma@gemujekt.de
