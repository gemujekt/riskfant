# riskfant über MCP: Bedrohungskatalog und Bewertung für Agenten und IDEs

[English](mcp.md)

Der riskfant-MCP-Server macht den Bedrohungskatalog und die Bewertung für KI-Agenten nutzbar. Geeignet ist jedes Werkzeug, das das Model Context Protocol unterstützt. Ein Agent kann damit im Repository ein KI-System beschreiben, die passenden Bedrohungen ermitteln, eine `riskfant.yaml` anlegen und vor dem Commit genauso prüfen, wie es später die CI tut.

## Inhalt

1. [Was der Server tut und was nicht](#1-was-der-server-tut-und-was-nicht)
2. [Einrichten](#2-einrichten)
3. [Typischer Ablauf](#3-typischer-ablauf)
4. [Werkzeuge](#4-werkzeuge)
5. [Ressourcen](#5-ressourcen)
6. [Bewertungslogik](#6-bewertungslogik)
7. [Protokoll und Kompatibilität](#7-protokoll-und-kompatibilität)
8. [Sicherheit und Betrieb](#8-sicherheit-und-betrieb)
9. [Fehlerbilder](#9-fehlerbilder)

## 1. Was der Server tut und was nicht

| Der Server | Der Server nicht |
|---|---|
| liefert Bedrohungen, Maßnahmen, Rahmenwerks-Kennungen und Rechtsstand aus dem Katalog | schreibt Dateien oder speichert Daten |
| leitet aus einem Systemprofil die empfohlenen Bedrohungen ab | baut Netzverbindungen auf |
| erzeugt den Rahmen einer `riskfant.yaml` | vergibt Bewertungswerte |
| bewertet eine Systembeschreibung nach denselben Regeln wie `riskfant assess` | führt Anweisungen aus, die in Eingaben stehen |
| prüft Bewertungsvorschläge eines Agenten und packt sie für die riskfant-App | bewertet selbst oder bestätigt Vorschläge |

Alle Werkzeuge sind nur lesend und deterministisch: Gleiche Eingabe und gleicher Katalog ergeben dasselbe Ergebnis. Die Datei legt der Agent mit seinen eigenen Werkzeugen im Repository ab. Damit läuft jede Änderung über Git und lässt sich prüfen.

Ein Agent kann Bewertungen vorbereiten (`build_proposal_file`). Bewertet ist erst, was eine Person in der App übernommen hat.

Eintrittswahrscheinlichkeit und Ausnutzbarkeit sind fachliche Einschätzungen. Der Server gibt dem Agenten deshalb die Anweisung mit, keine Werte zu erfinden und bei fehlenden Angaben die Verantwortlichen zu fragen.

## 2. Einrichten

Voraussetzung: Node.js 22.12 oder neuer.

Der Server liegt als einzelne Datei `riskfant-mcp.mjs` im Releasepaket, neben der Anwendung. Sie enthält den Katalog und alle Abhängigkeiten, braucht keine Installation und keine Netzverbindung. Die Prüfsumme steht in `SHA256SUMS.txt` des Pakets und in der Anwendung im Dialog „MCP-Server einbinden und nutzen“; vor dem ersten Start vergleichen:

```bash
shasum -a 256 riskfant-mcp.mjs
certutil -hashfile riskfant-mcp.mjs SHA256
```

(erste Zeile macOS und Linux, zweite Zeile Windows). Die Datei entsteht aus diesem Ordner mit `node scripts/bundle-mcp.mjs` und ist bei gleichem Quelltext byte-gleich.

Start von Hand, zum Ausprobieren:

```bash
node riskfant-mcp.mjs
```

Aus dem Quelltext gleichwertig, nach `npm ci` im Ordner `open-core`: `node bin/riskfant-mcp.mjs` oder `riskfant mcp`. Der Server meldet sich auf stderr mit Version, Protokollfassung und Katalogversion und wartet dann auf stdin.

| Schalter | Wirkung |
|---|---|
| `--catalog <pfad>` | anderen Katalog im gleichen Format verwenden |
| `--modern-only` | nur MCP 2026-07-28 annehmen, `initialize` älterer Clients ablehnen |

Pfade in den folgenden Beispielen sind absolut anzugeben.

### Eintrag in der Konfiguration des Werkzeugs

Die meisten Werkzeuge erwarten den Server unter dem Schlüssel `mcpServers`:

```json
{
  "mcpServers": {
    "riskfant": {
      "type": "stdio",
      "command": "node",
      "args": ["/pfad/zu/riskfant-mcp.mjs"]
    }
  }
}
```

Manche Werkzeuge verwenden stattdessen den Schlüssel `servers`:

```json
{
  "servers": {
    "riskfant": {
      "type": "stdio",
      "command": "node",
      "args": ["/pfad/zu/riskfant-mcp.mjs"]
    }
  }
}
```

In welche Konfigurationsdatei der Eintrag gehört und welchen Schlüssel Ihr Werkzeug erwartet, steht in dessen Dokumentation. Starten Sie das Werkzeug nach der Änderung neu.

### Funktioniert es?

Im Client die Werkzeugliste öffnen: Es erscheinen die Werkzeuge aus [Abschnitt 4](#4-werkzeuge). Ein schneller Test ist die Bitte an den Agenten: „Zeig mir mit riskfant die Bedrohung T-009.“

## 3. Typischer Ablauf

Beispiel: Ein Team baut einen Kundenservice-Chat, der Fragen aus einer Wissensbasis beantwortet.

**Schritt 1: Profil klären.** Der Agent ruft `list_profile_options` auf und erhält die fünf Fragen zum System mit den gültigen Kennungen. Aus Code und Gespräch ergibt sich:

```json
{ "arch": ["rag"], "purpose": ["directInteraction"], "users": ["customersPublic"],
  "roles": ["deployer"], "phase": ["production"] }
```

**Schritt 2: Bedrohungen ermitteln.** `recommend_threats` mit diesem Profil teilt den Katalog in empfohlen, optional und nicht relevant. Jede Empfehlung nennt die Profilantwort, die sie ausgelöst hat:

```json
{ "id": "T-011", "name": "Umgehung der Schutzmechanismen eines KI-Systems (Jailbreak)",
  "reasons": [ { "axis": "arch", "option": "llmApp", "level": "recommended" },
               { "axis": "arch", "option": "rag", "level": "optional" },
               { "axis": "users", "option": "customersPublic", "level": "recommended" } ] }
```

**Schritt 3: Datei anlegen.** `system_template` liefert den Rahmen der `riskfant.yaml`. Die empfohlenen Bedrohungen stehen als auskommentierte Blöcke mit allen Maßnahmen darin, alle Werte sind 0 und nichts ist vorbewertet. Der Agent speichert den Text im Repository.

**Schritt 4: Bewerten lassen.** Die Verantwortlichen tragen Werte, Begründungen und den Stand der Maßnahmen ein. Der Agent hilft beim Formulieren und schlägt Maßnahmen aus dem Katalog vor (`get_threats` für die Maßnahmen mehrerer Bedrohungen, `get_threat` für einen Eintrag mit allen Einzelheiten).

**Schritt 5: Vor dem Commit prüfen.** `assess_system` mit dem Inhalt der Datei liefert dasselbe Ergebnis wie die CI:

```json
{ "status": "failed", "exitCode": 1,
  "summary": { "recommended": 44, "assessed": 3, "unassessed": 41,
               "residualBands": { "low": 0, "medium": 2, "high": 1, "critical": 0 } },
  "findings": [ { "ruleId": "threshold-exceeded", "level": "error", "threatId": "T-009",
      "message": "Restrisiko Hoch (Wert 9) erreicht die Schwelle „Hoch“: T-009 Direkte Prompt Injection durch Nutzende" } ] }
```

Der Agent erklärt daraus, was die Prüfung rot macht, und welche offenen Maßnahmen das Restrisiko senken könnten, sobald sie umgesetzt sind. Die Werte ändert er nicht von sich aus.

Das vollständige Beispiel liegt in `examples/kundenservice-assistent/riskfant.yaml`.

## 4. Werkzeuge

`lang` (`de` oder `en`, Standard `en`) wählt die Sprache der Texte. Alle Werkzeuge nehmen den Parameter an, außer `build_proposal_file`: Es lehnt unbekannte Parameter ab und damit auch `lang`. Bei `assess_system` gilt ohne Angabe die `language` der Systembeschreibung, sonst `en`.

Welche Katalogangaben jede Antwort trägt:

| Werkzeug | Katalogangaben |
|---|---|
| `search_threats`, `get_threats`, `recommend_threats` | `catalog` mit Kennung, Version, Lizenz und SHA-256 des Katalogs |
| `get_threat` | Lizenz und Herkunft des Eintrags, kein Block `catalog` |
| `list_profile_options` | `rulesVersion` der Profilregeln, kein Block `catalog` |
| `system_template` | Katalogkennung und Version im Kopfkommentar des YAML |
| `assess_system` | `catalog` im Bericht mit Kennung, Version, SHA-256 und dem Datum, an dem der Rechtsstand geprüft wurde |
| `build_proposal_file` | die Datei trägt Katalogkennung, Version und SHA-256 |

### `search_threats`

Sucht aktive Bedrohungen.

| Parameter | Bedeutung |
|---|---|
| `query` | Text in Kennung, Name oder Kurzfassung, deutsch oder englisch |
| `group` | Gruppe, zum Beispiel `G03-prompt-attacks` |
| `phase` | Lebenszyklusphase, zum Beispiel `production`, `supply-chain` |
| `framework` | Kennung eines Rahmenwerks, genau eine von: `owasp`, `nist`, `mitre`, `euAiAct`, `gdpr`, `bsi`, `biml`, `cosai`, `owaspAiExchange`, `mitAiRisk`, `etsi`, `gpaiCop`, `dora`, `iasr`, `enisa` |
| `reference` | Teil einer Referenz, zum Beispiel `LLM01` oder `AML.T0051`; mit `framework` nur in diesem Rahmenwerk |
| `includeRetired` | auch abgelöste Einträge |

Antwort: Kennung, Name, Gruppe, Phase und Kurzfassung je Treffer.

### `get_threat`

Eine Bedrohung vollständig, Parameter `id` im Format `T-NNN`. Enthält Beschreibung, Auswirkung, Maßnahmen mit stabilen Kennungen `T-NNN.mit.N`, Rahmenwerks-Referenzen, Rechtsstand je Klausel (EU AI Act, DSGVO, DORA, GPAI-Verhaltenskodex), Beziehungen zu anderen Bedrohungen, dokumentierte Vorfälle, Lizenz und Herkunft.

### `get_threats`

Mehrere Bedrohungen in einem Aufruf. Gedacht für den Stand der Maßnahmen in Bewertungsvorschlägen: Die Kennungen `T-NNN.mit.N` aller empfohlenen Bedrohungen kommen in einer Antwort, ohne die langen Texte von `get_threat`.

| Parameter | Bedeutung |
|---|---|
| `threatIds` | Kennungen im Format `T-NNN`, mindestens eine. Doppelte Kennungen werden einmal beantwortet, die Reihenfolge bleibt. |
| `detail` | Tiefe: `mitigations` (Standard), `summary` oder `full` |

| Tiefe | Inhalt je Bedrohung | Kennungen je Aufruf |
|---|---|---|
| `mitigations` | Kennung, Name, aktive Maßnahmen mit Kennung, Art (`preventive`, `detective`, `reactive`) und Bezeichnung | höchstens 150 |
| `summary` | zusätzlich Gruppe, Phase und Kurzfassung | höchstens 150 |
| `full` | der Eintrag wie bei `get_threat` | höchstens 10 |

```json
{ "detail": "mitigations", "count": 1,
  "threats": [ { "id": "T-009", "name": "Direkte Prompt Injection durch Nutzende",
    "mitigations": [ { "id": "T-009.mit.1", "type": "preventive", "label": "…" } ] } ] }
```

Abgelöste Maßnahmen fehlen in den kurzen Formen; `get_threat` nennt sie mit ihren Nachfolgern. Der Aufruf wird als Ganzes abgelehnt, wenn eine Kennung unbekannt ist (die Meldung nennt jede unbekannte Kennung), wenn es mehr Kennungen sind als die Tiefe erlaubt (die Meldung nennt Anzahl und Grenze) oder wenn die Antwort größer als 512 KiB würde. Die Grenze zählt die Antwort so, wie sie gesendet wird, Text und strukturierter Inhalt zusammen, und gilt auch für `recommend_threats` mit `includeMitigations`. Es gibt keine Teilantwort.

### `list_profile_options`

Die fünf Fragen des Systemprofils mit allen gültigen Kennungen und Erläuterungen:

| Achse | Frage |
|---|---|
| `arch` | Architektur des Systems |
| `purpose` | Zweck |
| `users` | Nutzende und Betroffene |
| `roles` | Rolle der Organisation nach EU AI Act |
| `phase` | Lebenszyklusphase |

Manche Optionen schließen andere ein, zum Beispiel `codingAgent` auch `toolAgent` (Feld `implies`).

### `recommend_threats`

Parameter `profile` mit Kennungen je Achse. Antwort: `recommended` mit Begründung je Bedrohung, `optional` und `notRelevant` als Listen von Kennungen. `higherSeverity: true` markiert Bedrohungen, bei denen das Profil eine höhere Schwere nahelegt.

Mit `includeMitigations: true` trägt jede empfohlene Bedrohung zusätzlich `mitigations`: die aktiven Maßnahmen mit Kennung, Art und Bezeichnung, dieselbe Liste wie `get_threats` in der Tiefe `mitigations`. Ohne den Parameter bleibt die Antwort unverändert.

### `system_template`

Parameter `profile` (Pflicht), `id` und `name` (optional). Antwort: der YAML-Text einer neuen Systembeschreibung und die Zahl der empfohlenen Bedrohungen. Der Server schreibt die Datei nicht selbst.

### `assess_system`

Bewertet eine Systembeschreibung.

| Parameter | Bedeutung |
|---|---|
| `systemYaml` | Inhalt von `riskfant.yaml` oder `riskfant.json` |
| `system` | alternativ die Struktur als Objekt |
| `failOn` | rot ab Restrisiko-Stufe `low`, `medium`, `high`, `critical` oder nie (`none`) |
| `maxScore` | rot, wenn ein Restrisikowert diese Zahl übersteigt (0 bis 11) |
| `unassessed` | Umgang mit nicht bewerteten empfohlenen Bedrohungen: `fail`, `warn`, `ignore` |
| `date` | Stichtag für Risikoakzeptanzen (`JJJJ-MM-TT`) |

Parameter überschreiben die Richtlinie in der Datei, wie die Schalter der CLI, und die Eingabe wird nach denselben Regeln geprüft: YAML-Tags und Aliase werden abgelehnt, eine Begründung nur aus Leerzeichen gilt als fehlend. Antwort im Format `riskfant-report` 1.0.0 (Schema `riskfant://schema/report`): `status` (`passed`, `failed`, `invalid`), `exitCode` wie die CLI, Zusammenfassung, Befunde und je Bedrohung Werte, Stufen und Stand der Maßnahmen.

### `build_proposal_file`

Packt Bewertungsvorschläge für die riskfant-App. Der Agent formuliert je Bedrohung einen Vorschlag; der Server prüft ihn gegen den Katalog und liefert eine Vorschlagsdatei im Format `riskfant-proposals` (Schema `riskfant://schema/proposals`). In der App prüft eine Person jeden Vorschlag und übernimmt, ändert oder verwirft ihn. Bis dahin zählt nichts als bewertet.

| Parameter | Bedeutung |
|---|---|
| `generator` | Name von Agent und Modell, Freitext |
| `system` | `id` (klein, `a-z0-9._-`), `name`, optional `description`, `owner`, `language` |
| `profile` | Kennungen je Achse wie bei `recommend_threats` |
| `protectionNeed` | systemweiter Schutzbedarf 0 bis 3, optional |
| `proposals` | je Bedrohung: `threatId`, `relevant`, optional `protectionNeed`, `inherent` und `residual` mit `likelihood` und `exploitability` (unbekannte Werte weglassen), `justification`, `mitigations` (`implemented`, `planned`, `open`, `not-applicable`), `evidence` (mindestens ein Beleg, Belegarten siehe unten), `confidence` (`low`, `medium`, `high`) |

Belegarten. Jeder Beleg ist reiner Text; die App zeigt ihn an und ruft nichts ab.

| Belegart | Felder | Wofür |
|---|---|---|
| Stelle im Repository | `path`, optional `lines`, `note`; `kind: "repository"` darf fehlen | eigener Code, Konfiguration |
| Dokument | `kind: "document"`, `source` (Titel oder Dateiname), optional `locator` (Abschnitt, Klausel, Seite), `note` | Vertrag, Richtlinie, Systembeschreibung |
| Angabe einer Person | `kind: "person"`, `source` (Rolle der Person), optional `date` (`JJJJ-MM-TT`), `note` | Auskunft aus dem Gespräch |
| Annahme | `kind: "assumption"`, `note` | was noch niemand bestätigt hat |

Für einen eingekauften Dienst ohne eigenes Repository genügen Dokumente, Angaben von Personen und Annahmen. Was nichts belegt, gehört als Annahme in die Datei und nicht als Tatsache in die Begründung. Bei `source` einer Person die Rolle nennen, nicht den Namen.

Formatfassung. Der Server schreibt `formatVersion` 1.0.0, mit oder ohne Belegarten. Die riskfant-Anwendung öffnet Dateien dieser Fassung und lehnt Dateien jeder anderen Fassung ab.

Abgelehnt wird bei unbekannter Bedrohung, Maßnahme oder Profiloption, Werten außerhalb des Bereichs, fehlender Begründung oder fehlendem Beleg, doppelten Bedrohungen, Werten bei nicht relevanten Bedrohungen und einem Restrisiko über dem Risiko ohne Maßnahmen. Abgelehnt werden auch Texte mit unsichtbaren Zeichen (`hidden-character`): Steuerzeichen, weiche Trennstriche, Zeichen ohne Breite und Verbinder, Zeichen, die die Leserichtung wenden, Tag-Zeichen, Variantenselektoren, Füllzeichen, Zeichen aus privaten Bereichen und nicht vergebene Codepunkte. Die Meldung nennt Bedrohung und Feld. Zeilenumbruch und Tabulator sind erlaubt. Zusammengesetzte Emojis enthalten Verbinder oder Variantenselektoren und fallen deshalb unter die Regel; einfache Emojis nicht. Die riskfant-Anwendung prüft beim Öffnen nach derselben Regel. Warnungen gibt es für umgesetzte Maßnahmen ohne Wirkung auf das Restrisiko, für ein Restrisiko, das nur durch geplante Maßnahmen niedriger ist (`residual-reduced-only-planned`), für empfohlene Bedrohungen ohne Vorschlag und für Vorschläge, die nur auf Annahmen beruhen (`assumptions-only`).

Antwort: `text` (Inhalt der Datei), `fileName` (`<system-id>.riskfant-proposals.json`), `count`, `warnings`. Die Datei trägt Katalogkennung, Version, Prüfsumme des Katalogs, Version der Profilregeln, Zeitpunkt und unter `integrity` einen SHA-256 über das kanonische JSON (Schlüssel sortiert, ohne Leerraum). Er erkennt Beschädigungen, beweist aber nicht, wer die Datei geschrieben hat.

Beispielauftrag an den Agenten, um Vorschläge erstellen zu lassen:

```text
Erstelle mit riskfant Bewertungsvorschläge für dieses System. Kläre zuerst das Systemprofil mit list_profile_options und frage nach, wenn eine Angabe fehlt. Ermittle mit recommend_threats die empfohlenen Bedrohungen und ihre Maßnahmen. Formuliere je Bedrohung einen Vorschlag mit Begründung und Belegen aus dem Repository oder aus Unterlagen. Erfinde keine Werte: Lass unbekannte Werte weg und führe Unbestätigtes als Annahme. Erzeuge die Datei mit build_proposal_file und speichere sie unter dem gelieferten Dateinamen.
```

In der riskfant-Anwendung erklärt der Dialog „MCP-Server einbinden und nutzen“ im Menü Projekt dieselben Schritte, mit den Einträgen aus Abschnitt 2 und diesem Beispielauftrag zum Kopieren. Die Schritte im Einzelnen:

1. Menü Projekt, „KI-Vorschläge öffnen“. Die Datei lässt sich auswählen, in den Dialog ziehen oder als Text einfügen; alle drei Wege durchlaufen dieselbe Prüfung. Die App prüft Größe, Format, Prüfsumme und alle Kennungen gegen ihren Katalog, bevor etwas geöffnet wird. Danach stehen drei Wege offen:
   - „Als neue Bewertung anlegen“, wenn Platz für eine weitere Bewertung ist. Eine andere Katalogversion ist hier ein Hinweis, kein Abbruch.
   - „In die geöffnete Bewertung ergänzen“ für schrittweises Arbeiten. Voraussetzung ist dieselbe Katalogversion. Weicht die Systemkennung oder das Systemprofil ab, verlangt die App eine ausdrückliche Bestätigung; das Profil der Bewertung bleibt. Der Dialog nennt vorher, wie viele Vorschläge neu sind, wie viele einen offenen Vorschlag ersetzen und wie viele eine bestehende Bewertung betreffen. Bestehende Bewertungen bleiben gültig, der neue Vorschlag steht daneben, bis eine Person ihn übernimmt oder verwirft. Das Ergänzen lässt sich rückgängig machen.
   - „Geöffnete Bewertung ersetzen“; die geöffnete Bewertung wird vorher als Projektdatei gesichert.
2. In der Bewertungs-Werkbank zuerst das vorgeschlagene Systemprofil übernehmen oder bearbeiten. Bis dahin lässt sich kein Vorschlag übernehmen oder verwerfen. Die Systemübersicht nennt offene Vorschläge.
3. Je Bedrohung „Übernehmen“, „Übernehmen und ändern“ oder „Verwerfen“. Belege zeigen ihre Art; Annahmen sind gekennzeichnet, und ein Vorschlag, der nur auf Annahmen beruht, trägt einen Hinweis. Solange ein Vorschlag offen ist, bleibt die Bedrohung unbewertet. Übernommen wird mit denselben Schreibwegen wie bei einer Eingabe von Hand; ändert die Person danach etwas, zeigt die Bedrohung „übernommen und geändert“. Maßnahmen kommen als empfohlene Maßnahmen in den Plan: `implemented` als erledigt, `planned` als in Umsetzung, `open` als offen, `not-applicable` ohne Eintrag. Hat die Person die Bedrohung schon von Hand entschieden, fragt die App vor dem Ersetzen nach. Der Vorschlag bleibt nach der Entscheidung einsehbar, eine Liste im Kopf der Werkbank zeigt alle Vorschläge mit Zustand, verworfene lassen sich wieder anzeigen. Ein Vorschlag zu einer Bedrohung, die das bestätigte Profil als nicht relevant einstuft, bleibt erhalten und ist als „außerhalb des Profils“ gekennzeichnet.
4. „Mehrere übernehmen“ in der Werkbank fasst gleichförmige Entscheidungen zusammen: Vorschläge auswählen (Vorauswahl nach Art und Vertrauensgrad), Begründungen in einer Durchsicht lesen, ausdrücklich bestätigen. Vorschläge, die eine bestehende Bewertung ersetzen würden, werden nur einzeln oder über einen eigenen Schalter ausgewählt, in der Durchsicht getrennt aufgeführt und brauchen eine zweite Bestätigung. Sammelweise übernommene Vorschläge sind als solche gekennzeichnet und in der Liste filterbar; die ganze Aktion lässt sich rückgängig machen.
5. Vorschläge und Entscheidungen bleiben im Browserspeicher und reisen in der Projektdatei mit (Fähigkeit `threat-proposals.v1`). Eine Anwendung ohne diese Fähigkeit lehnt eine solche Projektdatei ab, statt die Vorschläge stillschweigend zu verlieren.

Beispieldateien: `examples/kundenservice-assistent/kundenservice-assistent.riskfant-proposals.json` (eigene Anwendung, Belege im Repository) und `examples/recherche-assistent/recherche-assistent.riskfant-proposals.json` (eingekaufter Dienst, Belege aus Dokument, Angabe einer Person und Annahme).

## 5. Ressourcen

| Adresse | Inhalt |
|---|---|
| `riskfant://catalog` | vollständiger Katalog als JSON |
| `riskfant://schema/proposals` | JSON-Schema der Vorschlagsdatei |
| `riskfant://legal-status` | Rechtsstand des EU AI Act, auf dem der Katalog beruht, mit Prüfdatum |
| `riskfant://schema/catalog` | JSON-Schema des Katalogs |
| `riskfant://schema/system` | JSON-Schema der Systembeschreibung |
| `riskfant://schema/report` | JSON-Schema des Berichts |
| `riskfant://threats/{id}` | eine Bedrohung, zum Beispiel `riskfant://threats/T-009` |

## 6. Bewertungslogik

Wert = Eintrittswahrscheinlichkeit (0 bis 4) + Ausnutzbarkeit (0 bis 4) + Schutzbedarf (0 bis 3).

| Wert | Stufe |
|---|---|
| bis 5 | niedrig |
| 6 bis 8 | mittel |
| 9 bis 10 | hoch |
| 11 | kritisch |

Bewertet wird je Bedrohung das Risiko ohne Maßnahmen (`inherent`) und mit umgesetzten Maßnahmen (`residual`). Die Schwelle der Richtlinie gilt für das Restrisiko. Eine Bedrohung mit `relevant: false` braucht eine Begründung. Mit `acceptedUntil` lässt sich eine Risikoakzeptanz bis zu einem Datum festhalten. Einzelheiten stehen in der [Bedienanleitung](../README.de.md).

## 7. Protokoll und Kompatibilität

- Transport: stdio, eine JSON-RPC-Nachricht je Zeile, höchstens 4 MiB je Nachricht.
- Protokoll: MCP 2026-07-28, zustandslos. Clients erkunden den Server mit `server/discover` und senden Protokollfassung und Fähigkeiten in `_meta` jeder Anfrage mit.
- Ältere Clients, die mit `initialize` beginnen (Fassungen 2025-03-26, 2025-06-18, 2025-11-25), werden bedient. `--modern-only` schaltet das ab; `initialize` wird dann mit Fehler -32022 abgelehnt.
- Angeboten werden Werkzeuge und Ressourcen. Der Server stellt keine Rückfragen an den Client (keine Elicitation, kein Sampling).

## 8. Sicherheit und Betrieb

Für eine Aufnahme in die eigene Serverakte:

| Merkmal | Ausprägung |
|---|---|
| Rechte | nur lesend, keine Schreibzugriffe auf Dateien |
| Netz | keine Verbindungen, läuft vollständig offline |
| Zugangsdaten | keine nötig, keine verarbeitet |
| Daten | Systembeschreibungen werden nur im Speicher verarbeitet und nicht abgelegt |
| Eingaben | Längen und Mengen begrenzt, Inhalte werden nur berechnet, nie als Anweisung ausgeführt |
| Antworten | `get_threats` begrenzt Kennungen je Aufruf und Größe der Antwort |
| Abhängigkeiten zur Laufzeit | `yaml` |
| Lizenz | Code Apache 2.0, Katalog CC BY 4.0 |

Ergebnisse sind eine Bewertungshilfe. Der Rechtsstand im Katalog ist Information, keine Rechtsberatung.

## 9. Fehlerbilder

| Beobachtung | Ursache und Abhilfe |
|---|---|
| Werkzeuge erscheinen nicht | Pfad in der Konfiguration nicht absolut, Node älter als 22.12 oder `npm ci` fehlt. Server von Hand starten und die Meldung auf stderr lesen. |
| `search_threats` mit `framework` findet nichts | Kennung muss genau passen, etwa `owasp` statt `OWASP`. Für eine Suche nach `LLM01` den Parameter `reference` verwenden. |
| `assess_system` meldet `invalid` | Datei entspricht nicht dem Schema. Die Befunde nennen die Stelle; das Schema liegt unter `riskfant://schema/system`. |
| Fehler -32022 | Client und Server sprechen keine gemeinsame Protokollfassung, oder der Server läuft mit `--modern-only`. |
