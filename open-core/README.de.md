# riskfant Open Core: Bedienanleitung

riskfant prüft KI-Systeme gegen einen Bedrohungskatalog, direkt im Repository: als Kommandozeilenwerkzeug in der CI, als MCP-Server für Agenten und IDEs und als versionierter Katalog im JSON-Format. Alles läuft lokal, ohne Konto und ohne Netzverbindung.

Voraussetzung: Node.js 22.12 oder neuer. Aus dem Quellcode starten:

```bash
cd open-core && npm ci
```

```bash
node bin/riskfant.mjs --help
```

Die Werkzeuge sind nicht auf npm veröffentlicht. Die Pakete `riskfant` und `riskfant-mcp` dort sind Platzhalter dieses Projekts ohne Inhalt; starten Sie die Werkzeuge aus diesem Repository.

Die Beispiele unten schreiben kurz `riskfant …`; aus dem Quellcode heißt der Aufruf `node bin/riskfant.mjs …`. Meldungen und erzeugte Dateien sind standardmäßig englisch; `--lang de` stellt auf Deutsch. `riskfant assess` folgt der Angabe `language` der Datei, solange `--lang` fehlt. Deutsche Beispiele liegen in `examples/hr-wissensassistent/` und `examples/kundenservice-assistent/`.

## 1. Systembeschreibung anlegen

Das Profil beschreibt das System mit fünf Fragen. Alle gültigen Optionen zeigt `riskfant profile` (im MCP-Server `list_profile_options`):

| Frage | Beispiele für Optionen |
|---|---|
| `arch` Architektur | `classicMl`, `llmApp`, `rag`, `embeddedCopilot`, `toolAgent`, `multiAgent`, `codingAgent` |
| `purpose` Zweck | `directInteraction`, `contentGeneration`, `decisionSupport`, `processAutomation` |
| `users` Nutzende und Betroffene | `employees`, `developers`, `customersPublic`, `minors`, `affectedDecisionSubjects` |
| `roles` Rolle der Organisation | `provider`, `deployer`, `importer`, `distributor`, `gpaiProvider` |
| `phase` Phase | `planning`, `development`, `pilot`, `production` |

```bash
riskfant init --lang de --profile "arch=rag;users=employees;roles=deployer" --id hr-assistent --name "HR-Assistent"
```

Das erzeugt `riskfant.yaml`. Die empfohlenen Bedrohungen stehen als auskommentierte Blöcke darin; nichts ist vorbewertet. Eine Bewertung je Bedrohung:

```yaml
threats:
  T-009:
    inherent: { likelihood: 3, exploitability: 3 }   # ohne Maßnahmen
    residual: { likelihood: 2, exploitability: 1 }   # mit den tatsächlich umgesetzten Maßnahmen
    protectionNeed: 2                                # optional, sonst systemweiter Wert
    justification: Feste Prompt-Vorlage, Berechtigungen außerhalb des Modells.
    mitigations:
      T-009.mit.2: implemented     # implemented | planned | open | not-applicable
      T-009.mit.7: planned
    acceptedUntil: 2027-03-31      # optional: dokumentierte Risikoakzeptanz
  T-046:
    relevant: false
    justification: Kein dauerhaftes Gedächtnis.
```

Wert = Eintrittswahrscheinlichkeit (0–4) + Ausnutzbarkeit (0–4) + Schutzbedarf (0–3). Stufen: bis 5 niedrig, bis 8 mittel, bis 10 hoch, 11 kritisch.

## 2. Bewerten

```bash
riskfant assess riskfant.yaml
```

Eine frisch angelegte Datei besteht diese Prüfung absichtlich nicht: Empfohlene Bedrohungen ohne Bewertung zählen als Fehler, bis Sie sie bewerten oder `--unassessed warn` setzen.

Das Restrisiko ist das verbleibende Risiko mit den tatsächlich umgesetzten Maßnahmen. Geplante Maßnahmen zählen erst nach der Umsetzung; ein niedrigeres Restrisiko ohne umgesetzte Maßnahme ergibt eine Warnung, die das Ergebnis nicht ändert.

Mit Exitcode 2 abgelehnt werden YAML-Tags (`!!map`, `!name`) und Aliase in der Datei sowie ein leerer Wert für einen Schalter, zum Beispiel aus einer nicht gesetzten Variablen. Eine Begründung nur aus Leerzeichen gilt als fehlend.

Mehrere Dateien werden gemeinsam geprüft (`riskfant assess systeme/*/riskfant.yaml`); das schlechteste Einzelergebnis entscheidet.

| Schalter | Wirkung |
|---|---|
| `--fail-on low\|medium\|high\|critical\|none` | rot ab dieser Restrisiko-Stufe (Standard aus `policy.failOn`, sonst `high`) |
| `--max-score <n>` | rot, wenn ein Restrisikowert n übersteigt |
| `--unassessed fail\|warn\|ignore` | Umgang mit nicht bewerteten empfohlenen Bedrohungen (Standard `fail`) |
| `--format text\|json\|markdown\|sarif` | Ausgabe auf der Konsole |
| `--output <format>=<pfad>` | zusätzlich Berichtsdatei schreiben, mehrfach möglich |
| `--lang en\|de` | Sprache der Meldungen (Vorgabe: `language` der Datei, sonst englisch) |
| `--date JJJJ-MM-TT` | Stichtag für Risikoakzeptanzen |
| `--catalog <pfad>` | anderen Katalog im gleichen Format verwenden |

**Exitcodes:** 0 bestanden, 1 Richtlinie verletzt, 2 Eingabe oder Aufruf fehlerhaft, 3 Werkzeugfehler.

Schwellen und Risikoakzeptanzen stehen in der Datei selbst. Lassen Sie Änderungen daran von den Risikoverantwortlichen freigeben, siehe [Who may change the verdict](../docs/AUTOMATION.md#who-may-change-the-verdict) (englisch).

Weitere Befehle: `riskfant validate` (nur Prüfung der Datei), `riskfant recommend --profile …`, `riskfant catalog list|show|validate|export`.

## 3. In der CI

Auf GitHub Actions ist die Action dieses Repositorys der kürzeste Weg, siehe [README des Repositorys](../docs/README.de.md). Fertige Beispiele für andere Systeme liegen in `examples/ci/`:

| System | Datei im Repository |
|---|---|
| Forgejo Actions | `.forgejo/workflows/riskfant.yml` ← `examples/ci/forgejo/riskfant.yml` |
| GitLab CI | `.gitlab-ci.yml` ← `examples/ci/gitlab/.gitlab-ci.yml` |
| GitHub Actions | `.github/workflows/riskfant.yml` ← `examples/ci/github/riskfant.yml` |

Alle holen einen Release-Tag dieses Repositorys, führen `riskfant assess riskfant.yaml` aus, legen JSON, SARIF und Markdown als Artefakte ab und werden rot, sobald der Exitcode nicht 0 ist. Ausprobieren ohne Runner:

```bash
node scripts/ci-dry-run.mjs --config examples/ci/forgejo/riskfant.yml --repo examples/kundenservice-assistent
```

Mit `--docker` laufen die Schritte im Container-Image des Jobs, ohne Netz.

## 4. MCP-Server für Agenten und IDEs

```bash
riskfant mcp            # oder: node bin/riskfant-mcp.mjs
```

Ohne `npm ci`: Das Releasepaket enthält den Server als einzelne Datei `riskfant-mcp.mjs` mit Katalog und allen Abhängigkeiten (`node riskfant-mcp.mjs`, Prüfsumme in `SHA256SUMS.txt`). Sie entsteht aus diesem Ordner mit `node scripts/bundle-mcp.mjs`.

Der Server spricht MCP in der Fassung 2026-07-28 über stdio, nur lesend. Clients, die noch `initialize` (2025-11-25) senden, werden bedient; `--modern-only` schaltet das ab. Eintrag in einer Client-Konfiguration (Form je nach Client):

```json
{
  "mcpServers": {
    "riskfant": { "command": "node", "args": ["/pfad/zu/riskfant-mcp.mjs"] }
  }
}
```

Werkzeuge: `search_threats`, `get_threat`, `get_threats`, `list_profile_options`, `recommend_threats`, `system_template`, `assess_system`, `build_proposal_file`. Ressourcen: `riskfant://catalog`, `riskfant://legal-status`, `riskfant://schema/catalog|system|report|proposals`, `riskfant://threats/{id}`. Der Server schreibt keine Dateien; eine Vorlage aus `system_template` legt der Agent selbst im Repository ab.

Einrichtung je Client, Ablaufbeispiel, alle Parameter und Angaben für die Serverakte: [docs/mcp.de.md](docs/mcp.de.md).

## 5. Katalog

`catalog/riskfant-catalog.json` ist der Bedrohungskatalog (Schema `schema/catalog.schema.json`). Jede Bedrohung hat eine stabile Kennung `T-NNN`, Maßnahmen `T-NNN.mit.N`, eine eigene Lizenzangabe und eine Herkunftsangabe. Abgelöste Einträge bleiben mit Nachfolger im Katalog.

Der Katalog ist vollständig: Neben Texten, Maßnahmen und Rahmenwerks-Kennungen enthält er je Klausel, wann eine Pflicht aus EU AI Act, DSGVO, DORA oder GPAI-Verhaltenskodex greift (`legalApplicability`), Beziehungen zwischen Bedrohungen, dokumentierte Vorfälle und unter `catalog.legalStatus` den zugrunde liegenden Rechtsstand des EU AI Act (Verordnung 2024/1689, Omnibus 2026/1744, Geltungsdaten, Prüfdatum). `riskfant catalog show T-001` zeigt den Rechtsstand je Bedrohung an. Der Rechtsstand ist Information, keine Rechtsberatung.

```bash
riskfant catalog validate [pfad]
```

Im Repository der Bewertungsanwendung erzeugt `node open-core/scripts/export-catalog.mjs` den Katalog neu aus der Quelle; `--check` meldet Abweichungen.

## 6. Lizenzen

Code: Apache License 2.0 (`LICENSE`). Kataloginhalt: CC BY 4.0 (`catalog/LICENSE.md`); bei Weitergabe Quelle, Katalogversion und Lizenz nennen und Änderungen kenntlich machen.

## 7. Tests

```bash
npm test
```
