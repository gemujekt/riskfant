/**
 * @file i18n/ui-v2/guide.js
 * DE/EN quick start, FAQ and glossary of the help for the new interface (src/ui-v2/), rendered by
 * src/ui-v2/shell/content.js.
 *
 * Structure per language: { meta, sections: [...], faq: [...], glossary: [...] }; same ids in DE and EN.
 *   section:  { id, group: 'start' | 'workflow' | 'data', heading, blocks: [...] }; the group is its place
 *             in the navigation of the help
 *   faq:      { id, category, q, a: [...blocks] }
 *   glossary: { id, term, definition }
 * Blocks:
 *   { type: 'p', text, lead? }                     paragraph, lead in bold
 *   { type: 'h4', text }                            subheading within a section
 *   { type: 'ul', items: [string | { lead, text }] }
 *   { type: 'steps', items: [same as ul] }          numbered steps
 *   { type: 'kv', rows: [[term, text] | { term, text }] }
 *   { type: 'note', text, lead?, tone?: 'neutral' | 'warn' }
 * Placeholder: {product}.
 * Writing rules: every section opens with one sentence on what it is about; paragraphs of at most two
 * sentences; controls as lists with a bold lead; FAQ answers start with a one-sentence short answer.
 * Labels quoted in the texts mirror src/i18n/ui-v2/shell.js, risiko.js, kivo.js, dsgvo.js, views.js.
 */
export default {
  // ─── German ───────────────────────────────────────────────────────────────
  de: {
    meta: 'Lesezeit etwa 5 Minuten',
    sections: [
      {
        id: 'leistung',
        group: 'start',
        heading: 'Was {product} leistet',
        blocks: [
          {
            type: 'p',
            text:
              '{product} unterstützt Sie dabei, KI-Systeme strukturiert zu bewerten und die Ergebnisse ' +
              'nachvollziehbar zu dokumentieren.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'KI-Risiko-Check:',
                text:
                  'bewertet die KI-spezifischen Bedrohungen des Standardkatalogs, darunter ' +
                  'agentenspezifische Bedrohungen nach den OWASP Top 10 für agentische Anwendungen, ' +
                  'jeweils mit inhärentem Risiko und Restrisiko.',
              },
              {
                lead: 'EU-KI-VO-Check:',
                text:
                  'ordnet Ihr System mit einem geführten Fragebaum nach der EU-KI-VO ein und leitet die ' +
                  'Pflichten mit Artikelbezug ab.',
              },
              {
                lead: 'DSGVO-Check:',
                text:
                  'bewertet die Verarbeitung personenbezogener Daten in zehn Abschnitten, einschließlich ' +
                  'einer Vorprüfung zur Datenschutz-Folgenabschätzung (DSFA) nach Art. 35 DSGVO.',
              },
            ],
          },
          {
            type: 'p',
            text: 'Grundlage aller Module ist das gemeinsame Systemprofil mit den Angaben zu Ihrem System.',
          },
          {
            type: 'note',
            lead: 'Wichtig:',
            text:
              '{product} ist eine Orientierungshilfe zur Selbsteinschätzung. Die Anwendung ist keine ' +
              'Rechts- oder Fachberatung und trifft keine verbindliche Konformitätsbestimmung.',
          },
        ],
      },
      {
        id: 'oberflaeche',
        group: 'start',
        heading: 'Aufbau der Oberfläche',
        blocks: [
          {
            type: 'p',
            text: 'Die Oberfläche besteht aus der Navigation links, der Kopfzeile oben und der Arbeitsfläche.',
          },
          { type: 'h4', text: 'Navigation' },
          {
            type: 'ul',
            items: [
              { lead: 'Systemprofil:', text: '„Systemübersicht“ und „Systeminfo“.' },
              { lead: 'Je Modul eine Gruppe:', text: 'die Ansichten des jeweiligen Moduls.' },
              {
                lead: 'Steuerung:',
                text: '„Entscheidung & Freigabe“, „Maßnahmen-Register“, „Überprüfung“, „Exporte & Berichte“ und „Portfolio“.',
              },
            ],
          },
          {
            type: 'p',
            text: 'Die Einträge der Arbeitsschritte zeigen ihren Stand: abgeschlossen, in Bearbeitung, Prüfung nötig oder offen.',
          },
          { type: 'h4', text: 'Kopfzeile' },
          {
            type: 'kv',
            rows: [
              [
                'System',
                'Name und Version des geöffneten Assessments; ein Klick öffnet die Systeminfo.',
              ],
              [
                'Suchen und springen (Strg+K)',
                'findet Bedrohungen, Fragen, Pflichten, Maßnahmen und Bereiche.',
              ],
              [
                'Speicherstand',
                'Punkt und Uhrzeit der letzten automatischen Speicherung; ein Klick zeigt Speicherstatus und Sicherung.',
              ],
              {
                term: 'Maßnahmen',
                text: 'öffnet das Maßnahmen-Register und zeigt die Zahl der offenen Maßnahmen; ist keine offen, die der umgesetzten, deren Wirksamkeit noch offen ist.',
              },
              ['Projekt', 'Arbeitsstand, Import, Sicherung und Datenschutz.'],
              ['Sprache und Hell/Dunkel', 'Sprache und Farbschema der Oberfläche.'],
              [
                'Rechtliche Informationen',
                'Lizenzbedingungen, Impressum, Datenschutzhinweise und Drittanbieter-Übersicht.',
              ],
              ['Hilfe & Anleitung (?)', 'diese Hilfe.'],
            ],
          },
          { type: 'h4', text: 'Arbeitsfläche' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Arbeitsfläche maximieren:',
                text:
                  'blendet Kopfzeile und Navigation aus. Mit Strg+B oder über die Schaltfläche unten links ' +
                  'blenden Sie beides wieder ein.',
              },
              {
                lead: 'Schaltfläche ganz links in der Kopfzeile:',
                text: 'blendet nur die Navigation aus.',
              },
            ],
          },
          {
            type: 'note',
            lead: 'Tipp:',
            text:
              'Die „Systemübersicht“ nennt unter „Nächster Schritt“ den dringendsten Schritt über alle ' +
              'Bereiche und führt mit einem Klick dorthin. Darunter zeigen drei Karten, was bis zur ' +
              'Freigabe zu entscheiden, zu belegen und zu überprüfen ist.',
          },
        ],
      },
      {
        id: 'ablauf',
        group: 'start',
        heading: 'Ablauf',
        blocks: [
          {
            type: 'p',
            text: 'Wählen Sie „Projekt“, „Neues Assessment“. Dort bewerten Sie Ihr eigenes System, öffnen ein Beispiel oder eine vorhandene Datei. Ein Assessment folgt immer derselben Reihenfolge.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Systeminfo ausfüllen:',
                text:
                  'Name, Systemtyp, Phase, Nutzergruppe und Verantwortung sind die fünf Pflichtangaben; sie ' +
                  'erscheinen in jedem Bericht.',
              },
              {
                lead: 'Module bearbeiten:',
                text: 'Arbeiten Sie die Ansichten jedes Moduls in der Navigation von oben nach unten durch.',
              },
              {
                lead: 'Maßnahmen steuern:',
                text: 'Verfolgen Sie Status, Fristen und Nachweise im „Maßnahmen-Register“.',
              },
              {
                lead: 'Entscheiden:',
                text: 'Entscheiden Sie unter „Entscheidung & Freigabe“ über hohe und kritische Restrisiken und über die Freigabe.',
              },
              {
                lead: 'Exportieren:',
                text: 'Erstellen Sie unter „Exporte & Berichte“ Berichte und Datenexporte.',
              },
              {
                lead: 'Aktuell halten:',
                text: 'Melden Sie Änderungen am System unter „Überprüfung“.',
              },
            ],
          },
          {
            type: 'p',
            text:
              'Optionale Angaben wie interne Kennungen, Referenzen und Zertifizierungen ergänzen das ' +
              'Systemprofil.',
          },
          {
            type: 'h4',
            text: 'Systemprofil',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Fünf Fragen:',
                text: 'Architektur, Zweck und Funktion, Nutzende und Betroffene, Rolle der Organisation und Bereitstellungsphase bestimmen, welche Bedrohungen empfohlen werden. Ausgeblendet wird dabei nichts.',
              },
              {
                lead: 'Infofeld je Option:',
                text: 'Das Info-Symbol neben einer Option erklärt, was gemeint ist, nennt Beispiele und Abgrenzungen und zeigt, welche Folge die Auswahl für die Empfehlung hat.',
              },
              {
                lead: 'Bereitstellungsphase:',
                text: 'Sie beschreibt den aktuellen Einsatzstand und geht in Exporte und Berichte ein, filtert aber keine Bedrohungen. Die Phase einer Bedrohung im Katalog beschreibt, wo die Bedrohung entsteht.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-risiko',
        group: 'workflow',
        heading: 'KI-Risiko-Check',
        blocks: [
          {
            type: 'p',
            text: 'Der KI-Risiko-Check führt Sie in vier Ansichten von den Bedrohungen bis zum Vergleich.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Bedrohungen:',
                text: 'Jede Bedrohung entscheiden und bewerten. Das Systemprofil empfiehlt je Bedrohung, wie wichtig sie für Ihr System ist; ein Filter danach ändert nur die Ansicht, bewertet werden alle Bedrohungen.',
              },
              {
                lead: 'Auswertung:',
                text: 'Kennzahlen und Risikomatrix für inhärentes Risiko und Restrisiko über alle relevanten Bedrohungen.',
              },
              {
                lead: 'Wirkungsketten:',
                text: 'Zusammenhänge zwischen den relevanten Bedrohungen und Ansatzpunkte, an denen eine Maßnahme mehreren Bedrohungen entgegenwirken kann.',
              },
              {
                lead: 'Vergleich:',
                text: 'Veränderungen gegenüber einer Vergleichsbasis.',
              },
            ],
          },
          { type: 'h4', text: 'Je Bedrohung' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Vorauswahl:',
                text: 'Das Systemprofil in der Systeminfo bestimmt, welche Bedrohungen empfohlen sind.',
              },
              {
                lead: 'Nicht relevant:',
                text: 'Begründen Sie, warum die Bedrohung nicht zutrifft.',
              },
              {
                lead: 'Relevant:',
                text: 'Bewerten Sie das inhärente Risiko (ohne Maßnahmen) und das Restrisiko (mit den umgesetzten Maßnahmen).',
              },
              {
                lead: 'Maßnahmen:',
                text: 'Ein Klick merkt eine Empfehlung des Katalogs für die Bedrohung vor. „Als Maßnahme anlegen“ übernimmt sie ins Maßnahmen-Register.',
              },
            ],
          },
          {
            type: 'note',
            lead: 'Risikohöhe:',
            text:
              'Sie ergibt sich aus den Faktoren des aktiven Risikomodells und wird einer Risikostufe ' +
              'zugeordnet. Welche Faktoren gelten, zeigt jede Bedrohung bei der Bewertung.',
          },
          { type: 'h4', text: 'Vergleich' },
          {
            type: 'p',
            text:
              'Je Bedrohung zeigt der Vergleich, ob sich das Risiko verbessert oder verschlechtert hat, ' +
              'unverändert ist, der Status gewechselt hat oder die Bedrohung neu ist. Als Vergleichsbasis ' +
              'laden Sie eine frühere Projektdatei oder halten den aktuellen Stand fest.',
          },
        ],
      },
      {
        id: 'ablauf-kivo',
        group: 'workflow',
        heading: 'EU-KI-VO-Check',
        blocks: [
          {
            type: 'p',
            text: 'Der EU-KI-VO-Check ordnet Ihr System in zwei Ansichten nach der EU-KI-VO ein.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Einstufung:',
                text:
                  'Sie beantworten einen geführten Fragebaum. Nach jeder Antwort sehen Sie, wie sich ' +
                  'Einstufung, Rollen, Hinweise und Pflichten verändern.',
              },
              {
                lead: 'Ergebnis & Pflichten:',
                text:
                  'Die Pflichten mit Artikelbezug stehen als Arbeitsliste bereit. Sie haken Pflichten ab, ' +
                  'hinterlegen Nachweise und behalten Fristen im Blick.',
              },
            ],
          },
          { type: 'h4', text: 'Was der Fragebaum prüft' },
          {
            type: 'kv',
            rows: [
              ['Rolle', 'zum Beispiel Anbieter, Betreiber, Einführer oder Händler'],
              ['Verbotene Praktiken', 'nach Art. 5'],
              ['Hochrisiko-KI-System', 'nach Art. 6 in Verbindung mit Anhang I oder Anhang III'],
              ['Transparenzpflichten', 'nach Art. 50'],
              ['Anwendungsbereich', 'ob das System außerhalb des Anwendungsbereichs liegt'],
            ],
          },
          {
            type: 'p',
            text: 'Pflichten, die noch nicht anwendbar sind, erscheinen als Vorbereitung.',
          },
          {
            type: 'note',
            text:
              'Die Bezeichnung „begrenztes Risiko“ ist keine eigene gesetzliche Risikoklasse. Maßgeblich sind ' +
              'die konkrete Einordnung und die daraus folgenden Pflichten.',
          },
        ],
      },
      {
        id: 'ablauf-dsgvo',
        group: 'workflow',
        heading: 'DSGVO-Check',
        blocks: [
          {
            type: 'p',
            text: 'Der DSGVO-Check bewertet die Verarbeitung personenbezogener Daten in zwei Ansichten.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Bewertung:',
                text:
                  'Sie beantworten die Fragen in zehn Abschnitten. Der Bearbeitungsstand richtet sich nach ' +
                  'den beantworteten sichtbaren Fragen.',
              },
              {
                lead: 'Ergebnis & Bericht:',
                text:
                  'zeigt das Ergebnis der DSGVO- und DSFA-Bewertung laufend aus Ihren Antworten. Hier ' +
                  'schließen Sie die Bewertung ab.',
              },
            ],
          },
          { type: 'h4', text: 'Die zehn Abschnitte' },
          {
            type: 'ul',
            items: [
              'Anwendungsbereich',
              'Rollenbestimmung',
              'Datenkategorien & Sensibilität',
              'Rechtsgrundlagen',
              'Betroffenenrechte',
              'Technische und organisatorische Maßnahmen',
              'Auftragsverarbeitung & Transfer',
              'DSFA-Pflicht & Schwellwertbewertung',
              'Meldepflichten',
              'Rechenschaft & Dokumentation',
            ],
          },
          {
            type: 'p',
            text:
              'Offene Fragen gehen nicht in das Ergebnis ein. Ein Abschluss mit offenen Fragen wird ' +
              'entsprechend gekennzeichnet.',
          },
          {
            type: 'note',
            lead: 'DSFA-Vorprüfung:',
            text:
              'Der Abschnitt „DSFA-Pflicht & Schwellwertbewertung“ orientiert sich an Art. 35 DSGVO und den ' +
              'vom Europäischen Datenschutzausschuss bestätigten WP248-Kriterien. Die numerische Gewichtung ' +
              'ist eine produktinterne Heuristik.',
          },
        ],
      },
      {
        id: 'ablauf-massnahmen',
        group: 'workflow',
        heading: 'Maßnahmen-Register',
        blocks: [
          {
            type: 'p',
            text: 'Das „Maßnahmen-Register“ unter „Steuerung“ führt alle Maßnahmen des Assessments an einem Ort.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Status:',
                text: 'geplant, in Umsetzung, umgesetzt, Wirksamkeit bestätigt, zurückgestellt, verworfen oder Risiko akzeptiert.',
              },
              {
                lead: 'Nachweise:',
                text: 'Eine Maßnahme gilt als belegt, solange ihre letzte Prüfung wirksam ausfiel und der Nachweis gültig ist. Die Sortierung „Größte Absenkung zuerst“ zeigt, welche Prüfungen am wichtigsten sind.',
              },
              { lead: 'Fristen:', text: 'Überfällige Maßnahmen werden hervorgehoben.' },
              {
                lead: 'Verknüpfungen:',
                text: 'Maßnahmen lassen sich mit Bedrohungen, Pflichten und Prüfpunkten der Module verknüpfen.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-freigabe',
        group: 'workflow',
        heading: 'Entscheidung & Freigabe',
        blocks: [
          {
            type: 'p',
            text: 'Hohe und kritische Restrisiken brauchen eine Entscheidung mit Name und Datum. Danach entscheiden Sie über die Freigabe des Systems.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Entscheiden:',
                text: 'Risiko akzeptieren, eine weitere Maßnahme einplanen oder den Einsatz begrenzen, höchstens für zwölf Monate.',
              },
              {
                lead: 'Freigeben:',
                text: 'Der Reiter „Freigabe“ nennt die Voraussetzungen und führt zu jeder offenen.',
              },
              {
                lead: 'Freigabevermerk:',
                text: 'Er hält fest, wer wann entschieden hat, und lässt sich als HTML oder Text herunterladen, auch unter „Exporte & Berichte“. Er ist keine Unterschrift.',
              },
              {
                lead: 'Erneuern:',
                text: 'Ändert sich danach etwas, nennt der Hinweis die geänderten Bereiche, und Sie erneuern die Freigabe. Eine Änderung am Systemprofil gehört dazu.',
              },
            ],
          },
          { type: 'h4', text: 'Was die Freigabe verlangt' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Immer nötig:',
                text: 'vollständige Pflichtangaben, alle Bedrohungen entschieden und bewertet, hohe und kritische Restrisiken entschieden, EU-KI-VO-Check und DSGVO-Check abgeschlossen. Ein abgesenktes Restrisiko auf Grundlage einer unwirksamen Maßnahme, eine verbotene Praxis oder eine laufende Überprüfung sperrt die Freigabe.',
              },
              {
                lead: 'Mit Auflagen:',
                text: 'Eine Freigabe ist auch möglich, solange umgesetzte Maßnahmen zu abgesenkten Restrisiken, Nachweise ihrer Wirksamkeit oder die Erfüllung bereits geltender Pflichten der EU-KI-VO fehlen oder der DSGVO-Check offene Nachweise, eine offene DSFA-Prüfung oder eine Lücke hoher Priorität nennt.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-ueberpruefung',
        group: 'workflow',
        heading: 'Überprüfung',
        blocks: [
          {
            type: 'p',
            text: 'Unter „Überprüfung“ melden Sie, was sich am System geändert hat. riskfant nennt nach festen Regeln, was dadurch erneut zu prüfen ist.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Anlässe:',
                text: 'Modell oder Anbieter gewechselt, neues Werkzeug, neue Datenquelle, erweiterter Aufbau, neue Nutzergruppe, neuer Einsatzzweck, Sicherheitsvorfall oder neuer Bedrohungskatalog. Ist nur der Termin erreicht, starten Sie eine regelmäßige Überprüfung.',
              },
              {
                lead: 'Umfang:',
                text: 'Nehmen Sie heraus, was nicht betroffen ist, und halten Sie den Grund fest.',
              },
              {
                lead: 'Prüfen:',
                text: 'Öffnen Sie jede Stelle, prüfen Sie Ihre Angaben und haken Sie den Punkt ab. Risikowerte ändern sich nicht von selbst.',
              },
              {
                lead: 'Abschluss:',
                text: 'Bis zum Abschluss ist keine Freigabe möglich, und betroffene Nachweise gelten als zu erneuern.',
              },
              {
                lead: 'Weitere Änderung:',
                text: 'Sie lässt sich auch während einer laufenden Überprüfung melden, ihre Punkte kommen dazu. Eine Überprüfung, die nicht nötig war, verwerfen Sie mit Begründung.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-portfolio',
        group: 'workflow',
        heading: 'Portfolio',
        blocks: [
          {
            type: 'p',
            text: 'Das „Portfolio“ unter „Steuerung“ verwaltet mehrere Assessments nebeneinander.',
          },
          {
            type: 'ul',
            items: [
              { lead: 'Verwalten:', text: 'Assessments anlegen, öffnen und sichern.' },
              {
                lead: 'Getrennte Speicherung:',
                text:
                  'Jedes Assessment wird für sich gespeichert; ein neues Assessment lässt das bisherige ' +
                  'Assessment unverändert im Portfolio.',
              },
            ],
          },
          { type: 'h4', text: 'Importieren' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Assessment-Paket importieren:',
                text: 'übernimmt ein exportiertes Assessment-Paket als Assessment ins Portfolio.',
              },
              {
                lead: 'Arbeitsdatei öffnen:',
                text: 'öffnet eine Arbeitsdatei und speichert fortlaufend in diese Datei, sofern der Browser das Bearbeiten erlaubt.',
              },
              {
                lead: 'Projektdatei als neues Assessment:',
                text: 'legt aus einer Projektdatei ein zusätzliches Assessment an.',
              },
            ],
          },
          { type: 'h4', text: 'Je Assessment' },
          {
            type: 'p',
            text: 'Das Menü einer Zeile bietet Öffnen, Umbenennen, Duplizieren, Projektdatei exportieren, Assessment-Paket exportieren, Arbeitsdatei speichern unter oder die Verknüpfung lösen sowie Löschen.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Sicherung & Speicher:',
                text: 'öffnet das Menü Projekt mit Sicherung, Wiederherstellung und Speicherstatus.',
              },
              {
                lead: 'Individualisierung:',
                text: 'legt Portfolio-Profile mit zusätzlichen Maßnahmen, Bewertungshinweisen und einem Risikomodell an und weist sie Assessments zu.',
              },
            ],
          },
        ],
      },
      {
        id: 'speichern',
        group: 'data',
        heading: 'Speichern und Sichern',
        blocks: [
          {
            type: 'p',
            text:
              'Ihre Daten bleiben auf Ihrem Gerät: Die gesamte Anwendung läuft in Ihrem Browser, ohne ' +
              'Server, Login oder Telemetrie. Keine Ihrer Eingaben verlässt Ihr Gerät.',
          },
          { type: 'h4', text: 'Automatisch gespeichert' },
          {
            type: 'p',
            text:
              '{product} speichert jede Änderung automatisch im Browser; die Kopfzeile zeigt den ' +
              'Speicherstand. Dieser Stand ist an Browserprofil und Gerät gebunden und weder portable Datei ' +
              'noch benannte Version.',
          },
          {
            type: 'p',
            text: 'Eingaben in einem Formular unter „Steuerung“ zählen erst, wenn Sie sie festhalten oder speichern. Sind noch welche offen, fragt der Browser nach, bevor die Seite geschlossen oder neu geladen wird.',
          },
          { type: 'h4', text: 'Dauerhaft sichern' },
          {
            type: 'p',
            text: 'Im Menü „Projekt“ finden Sie:',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Projektdatei exportieren:',
                text: 'erzeugt eine .ai-risk-project.json-Datei für Ihre eigene Sicherung und den Gerätewechsel.',
              },
              {
                lead: 'Projektdatei importieren:',
                text: 'stellt eine Projektdatei wieder her.',
              },
              {
                lead: "KI-Vorschläge öffnen:",
                text: "öffnet Bewertungsvorschläge, die ein KI-Werkzeug für Ihr System erstellt hat, als neue Bewertung oder als Ergänzung der geöffneten. Sie prüfen jeden Vorschlag und übernehmen, ändern oder verwerfen ihn. Erst was Sie übernehmen, gilt als bewertet.",
              },
              {
                lead: "MCP-Server einbinden und nutzen:",
                text: "erklärt in Schritten, was der riskfant MCP-Server leistet, wie Sie ihn in ein KI-Werkzeug einbinden, wie Vorschläge entstehen und wie Sie sie öffnen, prüfen und übernehmen. Die Anleitung öffnet sich auch im Dialog „KI-Vorschläge öffnen“ über „Wie entsteht diese Datei?“.",
              },
              {
                lead: 'Sichern & Wiederherstellen:',
                text: 'fasst Sicherung und Wiederherstellung zusammen.',
              },
              {
                lead: 'Speicherstatus & Vollsicherung:',
                text:
                  'zeigt den belegten Platz, den letzten bestätigten lokalen Speicherstand und den letzten ' +
                  'Export einer Sicherungsdatei.',
              },
            ],
          },
          {
            type: 'note',
            tone: 'warn',
            lead: 'Download prüfen:',
            text:
              'Ein ausgelöster Download bestätigt nicht, dass die Datei dauerhaft gesichert ist. Prüfen Sie ' +
              'den Download-Ordner; die Anwendung erinnert Sie nach Änderungen an eine Sicherungsdatei.',
          },
          {
            type: 'note',
            lead: 'Datenschutz:',
            text:
              'Für personenbezogene Daten, die Sie selbst eintragen, ist Ihre Organisation als einsetzende ' +
              'Stelle verantwortlich, nicht der Hersteller dieser Software. Einzelheiten stehen in den ' +
              'Datenschutzhinweisen unter „Rechtliche Informationen“.',
          },
        ],
      },
      {
        id: 'versionen',
        group: 'data',
        heading: 'Versionen speichern',
        blocks: [
          {
            type: 'p',
            text: 'Benannte Versionen halten einen Stand mit Änderungsnotiz fest.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Version speichern (Strg+S):',
                text: 'legt im Menü „Projekt“ eine benannte Version mit Änderungsnotiz an.',
              },
              {
                lead: 'Versionsverlauf:',
                text: 'listet alle gespeicherten Versionen, die neueste zuerst.',
              },
              {
                lead: 'Gesamtexport (JSON) importieren:',
                text: 'übernimmt einen vollständigen Export wieder in die Anwendung.',
              },
            ],
          },
        ],
      },
      {
        id: 'exportieren',
        group: 'data',
        heading: 'Exportieren',
        blocks: [
          {
            type: 'p',
            text: 'Alle Berichte und Datenexporte finden Sie unter „Exporte & Berichte“, nach Zielgruppe geordnet.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Berichte:',
                text: 'geben wieder, was im Assessment vorhanden ist. Nicht verwendete Bereiche kommen darin nicht vor.',
              },
              {
                lead: 'Inhalte auswählen:',
                text: 'zeigt die Kapitel, die es in diesem Assessment gibt; Sie nehmen heraus, was nicht in den Bericht soll. Deckblatt, Inhaltsverzeichnis und Angaben zum Dokument gehören immer dazu. Die Schaltflächen zum Herunterladen erzeugen immer den vollständigen Bericht.',
              },
              {
                lead: 'Maschinenlesbare Exporte:',
                text: 'dienen der Sicherung, dem Wiederimport oder der Übergabe an andere Systeme. Projektdatei, Gesamtexport und Vollsicherung sind immer vollständig.',
              },
            ],
          },
          {
            type: 'p',
            text: 'Vor jedem Export wird der aktuelle Stand gespeichert.',
          },
        ],
      },
    ],

    faq: [
      // Data and storage
      {
        id: 'daten-speicherort',
        category: 'Daten und Speicherung',
        q: 'Wo werden meine Daten gespeichert?',
        a: [
          {
            type: 'p',
            text:
              'Lokal im Speicher Ihres Browserprofils; es gibt keinen Server des Herstellers, keinen Login, ' +
              'keine Cloud und keine Telemetrie.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Anderes Profil oder Gerät:',
                text:
                  'Nach dem Löschen von Browserdaten, in einem anderen Browserprofil oder auf einem anderen ' +
                  'Gerät ist der lokale Arbeitsstand nicht automatisch verfügbar.',
              },
              {
                lead: 'Browser:',
                text: 'Chrome und Edge sind offiziell unterstützt; Firefox und Safari erhalten einen Sicherungshinweis.',
              },
              {
                lead: 'Schutz:',
                text: 'Der Browserspeicher schützt nicht vor Zugriff auf ein entsperrtes Browserprofil.',
              },
              {
                lead: 'Dauerhafter Speicher:',
                text: 'Eine Zusage des Browsers für dauerhaften Speicher ersetzt keine Sicherungsdatei.',
              },
            ],
          },
        ],
      },
      {
        id: 'geraete-wechsel',
        category: 'Daten und Speicherung',
        q: 'Wie stelle ich mein Assessment auf einem anderen eigenen Gerät wieder her?',
        a: [
          {
            type: 'p',
            text: 'Mit einer Projektdatei, die Sie exportieren und auf dem Zielgerät importieren.',
          },
          {
            type: 'steps',
            items: [
              'Auf dem bisherigen Gerät „Projekt“ und „Projektdatei exportieren“ wählen.',
              'Die Datei auf das Zielgerät übertragen.',
              'Dort „Projekt“ und „Projektdatei importieren …“ wählen.',
            ],
          },
          {
            type: 'p',
            text:
              'Die Datei enthält Ihre Eingaben und stabile Referenzen; Katalogtexte stellt die installierte ' +
              'Anwendung wieder her. Unterstützt wird das aktuelle Projektformat.',
          },
        ],
      },
      {
        id: 'daten-loeschen',
        category: 'Daten und Speicherung',
        q: 'Wie lösche ich lokale Daten vollständig?',
        a: [
          {
            type: 'p',
            text: 'Mit „Datenbestand & Löschen“ im Menü „Projekt“.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Datenbestand & Löschen:',
                text: 'zeigt die Daten dieser Anwendung in diesem Browser und löscht sie nach Bestätigung, einschließlich der lokalen Sicherungskopien.',
              },
              {
                lead: 'Automatisch gespeicherten Stand löschen:',
                text: 'ersetzt nur das geöffnete Assessment durch ein leeres.',
              },
              {
                lead: 'Website-Daten des Browsers:',
                text: 'Auch wer sie löscht, entfernt den gesamten Stand aus dem Browser.',
              },
              {
                lead: 'Dateien:',
                text: 'Heruntergeladene Dateien und Arbeitsdateien bleiben erhalten; diese löschen Sie selbst.',
              },
            ],
          },
          {
            type: 'note',
            tone: 'warn',
            lead: 'Vorher sichern:',
            text:
              'Sichern Sie alles, was Sie behalten müssen, als Projektdatei. Ein PDF allein lässt sich nicht ' +
              'wieder importieren.',
          },
        ],
      },
      // KI-Risiko-Check
      {
        id: 'risikofaktoren',
        category: 'KI-Risiko-Check',
        q: 'Wie wird das Risiko einer Bedrohung berechnet?',
        a: [
          {
            type: 'p',
            text: 'Aus den Faktoren des aktiven Risikomodells.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Faktoren:',
                text: 'Welche Faktoren gelten und wie sie verknüpft werden, zeigt jede Bedrohung bei der Bewertung.',
              },
              { lead: 'Risikomatrix:', text: 'zeigt die Lage der Bedrohung.' },
              {
                lead: 'Risikostufe:',
                text: 'ordnet die Risikohöhe farblich von niedrig bis kritisch ein.',
              },
              {
                lead: 'Nur zur Klassifikation:',
                text: 'Faktoren, die im aktiven Modell nur der Klassifikation dienen, zählen nicht in die Risikohöhe.',
              },
            ],
          },
        ],
      },
      {
        id: 'inherent-residual',
        category: 'KI-Risiko-Check',
        q: 'Was ist der Unterschied zwischen inhärentem Risiko und Restrisiko?',
        a: [
          {
            type: 'p',
            text:
              'Das inhärente Risiko gilt ohne Maßnahmen, das Restrisiko mit den tatsächlich umgesetzten ' +
              'Maßnahmen.',
          },
          {
            type: 'ul',
            items: [
              { lead: 'Differenz:', text: 'zeigt, wie stark die Maßnahmen das Risiko senken.' },
              {
                lead: 'Bewertet:',
                text: 'Beide Werte gelten erst als bewertet, wenn alle Faktoren gewählt sind.',
              },
              {
                lead: 'Offen oder teilweise bewertet:',
                text: 'Das Risiko hat keine Risikohöhe; Kennzahlen, Matrizen und Exporte nennen den Bewertungsstatus.',
              },
            ],
          },
        ],
      },
      {
        id: 'risikomodell-projekt',
        category: 'KI-Risiko-Check',
        q: 'Kann ein Assessment ein anderes Risikomodell verwenden?',
        a: [
          {
            type: 'p',
            text:
              'Ja, über ein Portfolio-Profil, zum Beispiel mit der Matrix 3 × 3 aus ' +
              'Eintrittswahrscheinlichkeit und Auswirkung.',
          },
          {
            type: 'p',
            text: 'Bewertung, Auswertung und Hilfe richten sich dann nach dem Modell des geöffneten Assessments. Profile legen Sie im „Portfolio“ unter „Individualisierung“ an.',
          },
        ],
      },
      {
        id: 'eigene-bedrohungen',
        category: 'KI-Risiko-Check',
        q: 'Kann ich den Bedrohungskatalog erweitern?',
        a: [
          {
            type: 'p',
            text: 'Ja, mit projektspezifischen eigenen Bedrohungen.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Eigene Bedrohung anlegen:',
                text:
                  'ergänzt eine Bedrohung. Sie erscheint mit dem Hinweis „Benutzerdefiniert“ und wird wie eine ' +
                  'Katalogbedrohung bewertet.',
              },
              {
                lead: 'Eigene Bedrohungen verwalten:',
                text: 'bearbeitet vorhandene eigene Bedrohungen.',
              },
              {
                lead: 'Aktiver Katalog:',
                text: 'zeigt in der Systeminfo den Stand des Katalogs, die Zahl eigener Bedrohungen und wie eigene Kataloge gespeichert werden.',
              },
            ],
          },
        ],
      },
      {
        id: 'entscheidung-wieder-offen',
        category: 'Entscheidung & Freigabe',
        q: 'Warum ist ein entschiedenes Risiko wieder offen?',
        a: [
          {
            type: 'p',
            text: 'Eine Entscheidung gilt bis zu ihrem Datum und für den Risikowert, zu dem sie getroffen wurde. Ist die Frist abgelaufen, hat sich der Wert oder das Risikomodell geändert oder ist die gewählte weitere Maßnahme verworfen oder zurückgestellt, entscheiden Sie erneut. Die frühere Entscheidung bleibt im Verlauf.',
          },
        ],
      },
      {
        id: 'freigabe-gesperrt',
        category: 'Entscheidung & Freigabe',
        q: 'Warum kann ich das System nicht freigeben?',
        a: [
          {
            type: 'p',
            text: 'Unter „Voraussetzungen“ steht, was noch offen ist, mit dem Weg zur Stelle. Einige Voraussetzungen sind immer nötig, andere erlauben eine Freigabe mit Auflagen; welche das sind, steht im Abschnitt „Entscheidung & Freigabe“ dieser Hilfe.',
          },
        ],
      },
      {
        id: 'aenderung-melden',
        category: 'Entscheidung & Freigabe',
        q: 'Was ist nach einem Vorfall oder einem Modellwechsel zu tun?',
        a: [
          {
            type: 'p',
            text: 'Melden Sie die Änderung unter „Überprüfung“. {product} nennt die Bewertungen, Nachweise und rechtlichen Punkte, die erneut zu prüfen sind. Nach dem Abschluss erneuern Sie die Freigabe.',
          },
        ],
      },
      {
        id: 'freigabe-in-berichten',
        category: 'Entscheidung & Freigabe',
        q: 'Wo stehen Entscheidungen, Nachweise und Freigabe?',
        a: [
          {
            type: 'p',
            text: 'Sobald etwas erfasst ist, an diesen Stellen:',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Berichte des KI-Risiko-Checks:',
                text: 'eigene Kapitel zu Entscheidungen, Nachweisen, Freigabe und Überprüfungen als PDF, Word und Excel. Die Berichte der beiden anderen Checks nennen den Stand der Freigabe.',
              },
              { lead: 'Freigabevermerk:', text: 'Entscheidungen über Restrisiken und die Freigabe.' },
              {
                lead: 'Maßnahmen-Register:',
                text: 'Nachweise der Wirksamkeit, auch in seiner CSV-Datei.',
              },
              {
                lead: 'Projektdatei, Gesamtexport, Assessment-Paket und Vollsicherung:',
                text: 'alle Angaben zum Wiedereinlesen.',
              },
            ],
          },
        ],
      },
      {
        id: 'vergleichsbasis',
        category: 'KI-Risiko-Check',
        q: 'Warum zeigt „Vergleich“ den Hinweis „Keine Basis geladen“?',
        a: [
          {
            type: 'p',
            text: 'Weil noch keine Vergleichsbasis festgelegt ist. Dafür haben Sie diese Möglichkeiten:',
          },
          {
            type: 'ul',
            items: [
              'Eine frühere Projektdatei laden.',
              { text: 'Einen Gesamtexport laden.' },
              'Den aktuellen Stand als Basis festhalten.',
              'Eine Version speichern; ihr Stand wird dabei als Basis festgehalten.',
            ],
          },
          {
            type: 'p',
            text: 'Danach zeigt die Ansicht je Bedrohung Veränderungen bei Relevanz, Risikohöhe und Status.',
          },
        ],
      },
      // EU-KI-VO-Check
      {
        id: 'hochrisiko',
        category: 'EU-KI-VO-Check',
        q: 'Was ist ein Hochrisiko-KI-System nach der EU-KI-VO?',
        a: [
          {
            type: 'p',
            text: 'Ein KI-System, das nach Art. 6 EU-KI-VO unter Anhang I oder Anhang III fällt.',
          },
          {
            type: 'kv',
            rows: [
              [
                'Anhang I',
                'KI als Sicherheitsbauteil oder Produkt in regulierten Produktbereichen',
              ],
              [
                'Anhang III',
                'Bereiche wie Biometrie, Bildung, Beschäftigung oder kritische Infrastruktur',
              ],
            ],
          },
          {
            type: 'p',
            text:
              'Es gelten strenge Anforderungen, etwa Risikomanagement, Daten-Governance, Transparenz, ' +
              'menschliche Aufsicht und Konformität. Die „Einstufung“ unterstützt diese Einordnung anhand ' +
              'Ihrer Antworten.',
          },
        ],
      },
      {
        id: 'verbotene-praktiken',
        category: 'EU-KI-VO-Check',
        q: 'Was sind verbotene Praktiken nach Art. 5?',
        a: [
          {
            type: 'p',
            text: 'Praktiken im KI-Bereich, die Art. 5 EU-KI-VO verbietet, zum Beispiel:',
          },
          {
            type: 'ul',
            items: [
              'manipulative Systeme,',
              'unzulässiges Social Scoring,',
              'bestimmte biometrische Echtzeit-Fernidentifizierung in öffentlich zugänglichen Räumen,',
              'Emotionserkennung am Arbeitsplatz oder in Bildungseinrichtungen, außer aus medizinischen Gründen oder Sicherheitsgründen,',
              'intime Inhalte ohne Einwilligung und Darstellungen sexuellen Kindesmissbrauchs (seit 2. Dezember 2026; die übrigen Verbote gelten seit 2. Februar 2025).',
            ],
          },
          {
            type: 'note',
            tone: 'warn',
            text:
              'Fällt Ihr System darunter, ersetzen Pflichten das Verbot nicht. Das System ist zu ändern oder ' +
              'sein Betrieb einzustellen.',
          },
        ],
      },
      {
        id: 'rechtsstand-ki-vo',
        category: 'EU-KI-VO-Check',
        q: 'Welcher Rechtsstand der EU-KI-VO gilt?',
        a: [
          {
            type: 'p',
            text:
              'Maßgeblich ist die Verordnung (EU) 2024/1689 in der durch die Verordnung (EU) 2026/1744 ' +
              'geänderten Fassung.',
          },
          {
            type: 'p',
            text:
              'Die Änderungsverordnung wurde am 24. Juli 2026 im Amtsblatt veröffentlicht und ist am ' +
              '27. Juli 2026 in Kraft getreten.',
          },
          {
            type: 'kv',
            rows: [
              [
                'Seit 2. Februar 2025',
                'Kapitel I und II, darunter Begriffsbestimmungen, KI-Kompetenz und Verbote',
              ],
              [
                'Seit 2. August 2025',
                'Governance und Pflichten für KI-Modelle mit allgemeinem Verwendungszweck',
              ],
              ['Seit 2. August 2026', 'grundsätzliche Geltung der Verordnung'],
              [
                'Seit 2. Dezember 2026',
                'Verbote zu intimen Inhalten ohne Einwilligung und zu Darstellungen sexuellen Kindesmissbrauchs; Ende der Übergangsfrist für die Kennzeichnung synthetischer Inhalte (Art. 50 Abs. 2)',
              ],
              ['Ab 2. Dezember 2027', 'Hochrisiko-Regeln für Systeme nach Anhang III'],
              [
                'Ab 2. August 2028',
                'Hochrisiko-Regeln für produktintegrierte Systeme nach Anhang I',
              ],
            ],
          },
          {
            type: 'note',
            text: 'Pflichten, die noch nicht anwendbar sind, führt „Ergebnis & Pflichten“ als Vorbereitung. Bei Bestandssystemen steht statt eines Termins die Übergangsregel nach Art. 111 Abs. 2.',
          },
        ],
      },
      // DSGVO-Check
      {
        id: 'wp248',
        category: 'DSGVO-Check',
        q: 'Was steckt hinter dem WP248-Bezug?',
        a: [
          {
            type: 'p',
            text:
              'WP248 rev.01 sind die vom Europäischen Datenschutzausschuss bestätigten Leitlinien der ' +
              'früheren Artikel-29-Datenschutzgruppe zur Datenschutz-Folgenabschätzung.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Umsetzung:',
                text:
                  'Der Abschnitt „DSFA-Pflicht & Schwellwertbewertung“ setzt die neun WP248-Kriterien um; die ' +
                  'übrigen neun Abschnitte erfassen weiteren DSGVO-Kontext.',
              },
              {
                lead: 'Gewichtung:',
                text: 'Die numerische Gewichtung ist eine produktinterne Heuristik für Grenzfälle.',
              },
              {
                lead: 'Einordnung:',
                text:
                  'Die Ergebnisse bleiben anschlussfähig an formale DSFA-Prozesse, ohne WP248 als offizielles ' +
                  'Punktesystem darzustellen.',
              },
            ],
          },
        ],
      },
      {
        id: 'dsfa-pflicht',
        category: 'DSGVO-Check',
        q: 'Wann ist eine Datenschutz-Folgenabschätzung besonders relevant?',
        a: [
          {
            type: 'p',
            text:
              'Wenn eine Verarbeitung voraussichtlich ein hohes Risiko für die Rechte und Freiheiten ' +
              'natürlicher Personen zur Folge hat; dann ist sie nach Art. 35 DSGVO vor der Verarbeitung ' +
              'durchzuführen. Ausdrücklich genannt sind:',
          },
          {
            type: 'ul',
            items: [
              'die systematische und umfassende Bewertung persönlicher Aspekte einschließlich Profiling mit erheblicher Wirkung,',
              'die umfangreiche Verarbeitung besonderer Kategorien personenbezogener Daten oder von Daten über Straftaten,',
              'die systematische umfangreiche Überwachung öffentlich zugänglicher Bereiche.',
            ],
          },
          {
            type: 'note',
            text: 'Der DSGVO-Check unterstützt die Einordnung, ersetzt aber keine verbindliche Datenschutzprüfung.',
          },
        ],
      },
      // Exports
      {
        id: 'export-sicher-teilen',
        category: 'Exporte',
        q: 'Welche Daten stecken in Exporten und wie teile ich sie sicher?',
        a: [
          {
            type: 'p',
            text: 'Exporte können vertrauliche Angaben enthalten; teilen Sie sie nur über freigegebene Kanäle.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Inhalt:',
                text: 'Systembeschreibung, Verantwortliche, Bewertungen, Entscheidungen, Pflichten und Maßnahmen.',
              },
              {
                lead: 'Maschinenlesbare Dateien:',
                text: 'dienen Wiederimport, Nachweis oder Integration.',
              },
              { lead: 'Berichte wie das PDF:', text: 'sind der lesbare Nachweis.' },
              {
                lead: 'Beim Teilen:',
                text:
                  'Prüfen Sie Empfängerkreis und Klassifizierung und nutzen Sie bei sensiblen Daten ' +
                  'Verschlüsselung oder geschützte Ablagen.',
              },
            ],
          },
        ],
      },
      {
        id: 'massnahmen-in-berichten',
        category: 'Exporte',
        q: 'Welche Maßnahmen erscheinen in welchem Bericht?',
        a: [
          {
            type: 'p',
            text:
              'Die Berichte eines Moduls zeigen die Maßnahmen, die mit einer Bedrohung, einer Pflicht oder ' +
              'einem Prüfpunkt dieses Moduls verknüpft sind.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Modulübergreifend verknüpft:',
                text: 'Die Maßnahme erscheint mit derselben Kennung in jedem betroffenen Bericht.',
              },
              {
                lead: 'Nicht verknüpft:',
                text:
                  'Die Maßnahme erscheint in den Berichten des KI-Risiko-Checks in einem eigenen Abschnitt. ' +
                  'Sie bleibt außerdem im Maßnahmen-Register, im Gesamtexport und im Assessment-Paket erhalten.',
              },
            ],
          },
        ],
      },
      {
        id: 'bereich-fehlt-im-bericht',
        category: 'Exporte',
        q: 'Warum fehlt ein Bereich im Bericht?',
        a: [
          {
            type: 'p',
            text: 'Ein Bericht enthält nur, was im Assessment erfasst ist. Einen Bereich, den Sie nicht verwendet haben, nennt er nicht. Haben Sie Inhalte ausgewählt, fehlen auch die herausgenommenen Kapitel; die Angaben zum Dokument nennen dann die enthaltenen.',
          },
        ],
      },
      {
        id: 'nachweispaket-word',
        category: 'Exporte',
        q: 'Was ist das Nachweispaket, und wann nutze ich den Word-Bericht statt PDF?',
        a: [
          {
            type: 'p',
            text:
              'Das Nachweispaket ist ein prüfbares Archiv für Audits; der Word-Bericht ist das bearbeitbare ' +
              'Gegenstück zum PDF.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Inhalt des Nachweispakets:',
                text:
                  'PDF- und Excel-Bericht zu jedem verwendeten Check, der maschinenlesbare Stand des Assessments, ein ' +
                  'Prüfsummenverzeichnis und Herkunftsangaben (Anwendungs- und Katalogversion).',
              },
              {
                lead: 'Auswahl:',
                text: 'Berichte und Kapitel lassen sich herausnehmen. Der maschinenlesbare Stand enthält immer das ganze Assessment; bedenken Sie das vor der Weitergabe.',
              },
              {
                lead: 'Ein Stand für alles:',
                text:
                  'Alle Berichte beruhen auf demselben eingefrorenen Stand; fehlt ein Pflichtbestandteil, ' +
                  'wird kein Teilpaket erstellt.',
              },
              {
                lead: 'Word-Bericht:',
                text: 'enthält dieselben Kapitel wie die PDF-Berichte und eignet sich, wenn eine Prüfstelle Kommentare direkt im Dokument erwartet.',
              },
            ],
          },
        ],
      },
      // Legal
      {
        id: 'keine-rechtsberatung',
        category: 'Rechtliches',
        q: 'Ist {product} Rechtsberatung oder ein fertiger Audit-Nachweis?',
        a: [
          {
            type: 'p',
            text: 'Nein, {product} ist ein strukturiertes Werkzeug für Bewertung und Dokumentation.',
          },
          {
            type: 'p',
            text:
              'Es hilft, Entscheidungen, Risiken, Pflichten und Nachweise einheitlich zu erfassen. Rechtliche ' +
              'Bewertung, Freigabe und Verantwortung bleiben bei den zuständigen Funktionen, etwa Recht, ' +
              'Datenschutz, Compliance, Risikomanagement, Informationssicherheit oder Fachbereich.',
          },
        ],
      },
    ],

    glossary: [
      {
        id: 'auflage',
        term: 'Auflage',
        definition:
          'Bedingung, unter der ein System trotz fehlender Nachweise oder offener Pflichten eingesetzt werden darf. Sie steht im Freigabevermerk.',
      },
      {
        id: 'eu-ki-vo',
        term: 'EU-KI-Verordnung (EU-KI-VO)',
        definition:
          'Verordnung (EU) 2024/1689 über künstliche Intelligenz, auch EU AI Act genannt.',
      },
      {
        id: 'entscheidung',
        term: 'Entscheidung über ein Restrisiko',
        definition:
          'Namentliche, befristete Festlegung zu einem hohen oder kritischen Restrisiko: Risiko akzeptieren, weitere Maßnahme oder Einsatz begrenzen.',
      },
      {
        id: 'freigabevermerk',
        term: 'Freigabe und Freigabevermerk',
        definition:
          'Die Freigabe ist die Entscheidung über den Einsatz des Systems: freigegeben, mit Auflagen freigegeben oder nicht freigegeben. Der Freigabevermerk hält sie mit Person, Datum und Grundlage fest. Er ist keine Unterschrift.',
      },
      {
        id: 'nachweis',
        term: 'Nachweis der Wirksamkeit',
        definition:
          'Festgehaltene Prüfung einer umgesetzten Maßnahme: wer sie wann und wie geprüft hat, mit welchem Ergebnis, wo der Beleg liegt und wie lange er gilt.',
      },
      {
        id: 'ueberpruefung',
        term: 'Überprüfung',
        definition:
          'Gezielte Nachprüfung nach einer Änderung am System oder zum vorgesehenen Termin.',
      },
      {
        id: 'wirkungskette',
        term: 'Wirkungskette',
        definition:
          'Zusammenhang zwischen Bedrohungen, bei dem eine die nächste begünstigt. Welche es gibt und wie stark sie sind, ist eine Einschätzung des Bedrohungskatalogs. Mittelbar begünstigt eine Bedrohung eine andere, wenn der Weg über eine oder mehrere weitere führt.',
      },
      {
        id: 'abweichung',
        term: 'Abweichung',
        definition:
          'Veränderung einer Bedrohung zwischen Vergleichsbasis und aktuellem Stand, zum Beispiel ein ' +
          'gesunkenes oder gestiegenes Risiko, ein Statuswechsel oder eine neu hinzugekommene Bedrohung.',
      },
      {
        id: 'anbieter',
        term: 'Anbieter (EU-KI-VO)',
        definition:
          'Wer ein KI-System oder ein KI-Modell mit allgemeinem Verwendungszweck entwickelt oder entwickeln ' +
          'lässt und es unter eigenem Namen oder eigener Handelsmarke in Verkehr bringt oder in Betrieb ' +
          'nimmt (Art. 3 Nr. 3). Anbieter tragen typischerweise die weitreichendsten Pflichten.',
      },
      {
        id: 'anhang-i-iii',
        term: 'Anhang I und Anhang III (EU-KI-VO)',
        definition:
          'Anhänge für die Einordnung als Hochrisiko-KI-System. Anhang I verweist auf regulierte ' +
          'Produktbereiche und die Harmonisierungsrechtsvorschriften der Union; Anhang III nennt sensible ' +
          'Bereiche: Biometrie, kritische Infrastruktur, Bildung, Beschäftigung, grundlegende private und ' +
          'öffentliche Dienste und Leistungen, Strafverfolgung, Migration, Asyl und Grenzkontrolle sowie ' +
          'Rechtspflege und demokratische Prozesse.',
      },
      {
        id: 'anhang-iv-bericht',
        term: 'Anhang-IV-Bericht',
        definition:
          'Export der technischen Dokumentation nach Anhang IV der EU-KI-VO, wahlweise als ' +
          'Anhang-IV-Dokument, als OSCAL-Komponentendefinition (auch aufgeteilt) oder als Betreiberdossier.',
      },
      {
        id: 'assessment-paket',
        term: 'Assessment-Paket',
        definition:
          'Übertragbares Bündel eines Assessments. Teilpakete enthalten die ausgewählten Module und die ' +
          'dafür notwendigen Angaben; das Paket lässt sich auch verschlüsselt erstellen. Kommentare, ' +
          'Verlauf und Ticketreferenzen der Maßnahmen können Sie beim Export weglassen.',
      },
      {
        id: 'bearbeitungsstand',
        term: 'Bearbeitungsstand (DSGVO-Check)',
        definition:
          'Anteil der beantworteten sichtbaren Fragen. Die Kennzahl ist kein Nachweis rechtlicher ' +
          'Konformität; Risikohinweise, das Ergebnis der DSFA-Vorprüfung und die fachliche Prüfung bleiben ' +
          'maßgeblich.',
      },
      {
        id: 'bedrohung',
        term: 'Bedrohung',
        definition:
          'Mögliches Angriffsszenario oder Risikoereignis, das im Assessment bewertet wird.',
      },
      {
        id: 'betreiber',
        term: 'Betreiber (EU-KI-VO)',
        definition:
          'Wer ein KI-System in eigener Verantwortung verwendet, ausgenommen die Verwendung im Rahmen einer ' +
          'persönlichen und nicht beruflichen Tätigkeit (Art. 3 Nr. 4). Betreiber sind nicht ' +
          'gleichzusetzen mit Anbietern.',
      },
      {
        id: 'biml-ara',
        term: 'BIML ARA',
        definition:
          'Dachbezeichnung für die Veröffentlichungen des Berryville Institute of Machine Learning zur ' +
          'Architectural Risk Analysis. Eine konkrete Referenz ist immer als BIML-LLM24 (2024) oder ' +
          'BIML-78 (2020) auszuweisen und gilt nicht automatisch für die jeweils andere Veröffentlichung.',
      },
      {
        id: 'biml-llm24',
        term: 'BIML-LLM24: Large Language Models (2024)',
        definition:
          'Eigenständige Veröffentlichung des Berryville Institute of Machine Learning von 2024 mit 81 ' +
          'Architektur- und Sicherheitsrisiken großer Sprachmodelle. Vollständiger Titel: „An Architectural ' +
          'Risk Analysis of Large Language Models: Applied Machine Learning Security“.',
      },
      {
        id: 'biml-78',
        term: 'BIML-78: Machine Learning Systems (2020)',
        definition:
          'Eigenständige Veröffentlichung des Berryville Institute of Machine Learning von 2020 mit 78 ' +
          'Risiken entlang allgemeiner Architekturen von Systemen des maschinellen Lernens. Vollständiger ' +
          'Titel: „An Architectural Risk Analysis of Machine Learning Systems: Toward More Secure Machine ' +
          'Learning“.',
      },
      {
        id: 'dsfa',
        term: 'Datenschutz-Folgenabschätzung (DSFA)',
        definition:
          'Abschätzung der Folgen einer Verarbeitung für den Schutz personenbezogener Daten nach Art. 35 ' +
          'DSGVO. Der DSGVO-Check unterstützt die Vorprüfung, ob eine DSFA erforderlich sein kann, und ' +
          'liefert Arbeitsgrundlagen; er ersetzt keine formale DSFA des Verantwortlichen.',
      },
      {
        id: 'dsgvo',
        term: 'Datenschutz-Grundverordnung (DSGVO)',
        definition:
          'Verordnung (EU) 2016/679 zum Schutz natürlicher Personen bei der Verarbeitung ' +
          'personenbezogener Daten.',
      },
      {
        id: 'eigene-bedrohung',
        term: 'Eigene Bedrohung',
        definition:
          'Von Ihnen ergänzte, projektspezifische Bedrohung. Sie erscheint mit dem Hinweis ' +
          '„Benutzerdefiniert“ und wird wie eine Katalogbedrohung bewertet.',
      },
      {
        id: 'feldgenauer-export',
        term: 'Feldgenauer Export',
        definition:
          'Überträgt die Bewertung des EU-KI-VO-Checks in ein von Ihnen festgelegtes Zielformat, etwa für ' +
          'ein eigenes System, und exportiert sie als CSV- oder JSON-Datei.',
      },
      {
        id: 'feststellung',
        term: 'Feststellung (Finding)',
        definition:
          'Konkretes Ergebnis im Assessment, etwa eine relevante Bedrohung, ein kritisches Restrisiko oder ' +
          'eine offene Maßnahme.',
      },
      {
        id: 'gesamtexport',
        term: 'Gesamtexport (JSON)',
        definition:
          'Vollständiger, maschinenlesbarer Export des Assessments mit Kommentaren und Verlauf der ' +
          'Maßnahmen, den Sie mit „Gesamtexport (JSON) importieren …“ wieder in die Anwendung ' +
          'übernehmen können.',
      },
      {
        id: 'grc',
        term: 'Governance, Risk & Compliance (GRC)',
        definition:
          'Sammelbegriff für Prozesse und Werkzeuge der Unternehmenssteuerung, des Risikomanagements und ' +
          'der Compliance. Die Systeminfo hat ein optionales Feld für eine Referenz im GRC-System.',
      },
      {
        id: 'hochrisiko',
        term: 'Hochrisiko-KI-System',
        definition:
          'KI-System nach Art. 6 in Verbindung mit Anhang I oder Anhang III der EU-KI-VO. Für ' +
          'Hochrisiko-KI-Systeme gelten besonders strenge Anforderungen.',
      },
      {
        id: 'inhaerentes-risiko',
        term: 'Inhärentes Risiko',
        definition: 'Risiko einer Bedrohung ohne Maßnahmen.',
      },
      {
        id: 'iso-zertifizierungen',
        term: 'ISO/IEC 27001 und ISO/IEC 42001',
        definition:
          'Normen für Informationssicherheits-Managementsysteme (27001) und KI-Managementsysteme (42001). ' +
          'Die Systeminfo erfasst diese und weitere Zertifizierungen als optionale Angaben.',
      },
      {
        id: 'ki-kompetenz',
        term: 'KI-Kompetenz',
        definition:
          'Pflicht der Anbieter und Betreiber nach Art. 4 EU-KI-VO, durch Maßnahmen die Entwicklung der ' +
          'KI-Kompetenz der Personen zu unterstützen, die in ihrem Auftrag mit dem Betrieb und der ' +
          'Nutzung von KI-Systemen befasst sind. Ein bestimmtes Kompetenzniveau einzelner Personen muss ' +
          'nicht garantiert werden. Gilt seit 2. Februar 2025, in dieser Fassung seit 27. Juli 2026.',
      },
      {
        id: 'ki-modell-allgemein',
        term: 'KI-Modell mit allgemeinem Verwendungszweck',
        definition:
          'Die EU-KI-VO enthält besondere Pflichten für Anbieter von KI-Modellen mit allgemeinem ' +
          'Verwendungszweck. Diese Pflichten gelten seit 2. August 2025.',
      },
      {
        id: 'kontrolle',
        term: 'Kontrolle (Control)',
        definition:
          'Organisatorische oder technische Vorkehrung, mit der eine Maßnahme dauerhaft umgesetzt, ' +
          'überprüft und nachgewiesen wird.',
      },
      {
        id: 'lizenzbedingungen',
        term: 'Lizenz (Apache 2.0)',
        definition:
          'Nutzungsbedingungen der Anwendung. Sie stehen unter „Rechtliche Informationen“.',
      },
      {
        id: 'massnahme',
        term: 'Maßnahme (Mitigation)',
        definition:
          'Vorkehrung zur Senkung eines Risikos. Eine Maßnahme kann technisch, organisatorisch, ' +
          'prozessual oder vertraglich sein.',
      },
      {
        id: 'massnahmen-register',
        term: 'Maßnahmen-Register',
        definition:
          'Übersicht aller Maßnahmen eines Assessments mit Status, Fristen und Verknüpfungen zu ' +
          'Bedrohungen, Pflichten und Prüfpunkten.',
      },
      {
        id: 'mitre-atlas',
        term: 'MITRE ATLAS',
        definition:
          'Von MITRE gepflegter Katalog von Angriffstaktiken gegen Systeme des maschinellen Lernens. ' +
          'Grundlage für einen Teil des Bedrohungskatalogs.',
      },
      {
        id: 'nachweispaket',
        term: 'Nachweispaket',
        definition:
          'Prüfbares ZIP-Archiv mit PDF- und Excel-Bericht zu jedem verwendeten Check, dem maschinenlesbaren Stand des ' +
          'Assessments, einem Prüfsummenverzeichnis für jede Datei und Herkunftsangaben (Anwendungs-, ' +
          'Katalogversion).',
      },
      {
        id: 'nist-ai-rmf',
        term: 'NIST AI RMF',
        definition:
          'Freiwilliges US-Rahmenwerk für den Umgang mit KI-Risiken (NIST AI Risk Management Framework, ' +
          'einschließlich NIST AI 600-1 und AI 100-2e2025). Neben MITRE ATLAS und OWASP eine der Grundlagen ' +
          'für die Zuordnung der Bedrohungen zu Rahmenwerken.',
      },
      {
        id: 'owasp',
        term: 'OWASP Top 10 für LLM-Anwendungen und für agentische Anwendungen',
        definition:
          'Listen der OWASP zu zentralen Schwachstellen in Anwendungen mit großen Sprachmodellen und in ' +
          'agentischen KI-Anwendungen (jeweils 2026). Grundlage für einen Großteil der Zuordnungen im ' +
          'Bedrohungskatalog.',
      },
      {
        id: 'portfolio',
        term: 'Portfolio',
        definition:
          'Arbeitsbereich für mehrere Assessments, ihre Versionen und Sicherungen. Jedes Assessment wird ' +
          'getrennt gespeichert.',
      },
      {
        id: 'projekt-risikomodell',
        term: 'Risikomodell eines Assessments',
        definition:
          'Über ein Portfolio-Profil kann einem Assessment ein freigegebenes ' +
          'Risikomodell zugewiesen werden, das vom Standardmodell abweicht. Ein Modellwechsel nach Beginn ' +
          'der Bewertung wird zum Schutz vor Fehlinterpretationen verhindert.',
      },
      {
        id: 'projektdatei',
        term: 'Projektdatei',
        definition:
          'Datei im Format .ai-risk-project.json für Ihre eigene Sicherung und den Gerätewechsel. Sie enthält ' +
          'Ihre Eingaben und stabile Referenzen; Katalogtexte stellt die installierte Anwendung beim Import ' +
          'wieder her.',
      },
      {
        id: 'pruefpfad',
        term: 'Prüfpfad (Audit Trail)',
        definition:
          'Nachvollziehbare Spur von Entscheidungen, Versionen, Feststellungen und Freigaben. Er entsteht ' +
          'vor allem durch gespeicherte Versionen, Exporte und dokumentierte Begründungen.',
      },
      {
        id: 'restrisiko',
        term: 'Restrisiko',
        definition:
          'Verbleibendes Risiko einer Bedrohung mit den tatsächlich umgesetzten Maßnahmen. Geplante ' +
          'Maßnahmen zählen erst nach ihrer Umsetzung.',
      },
      {
        id: 'risikofaktoren',
        term: 'Risikofaktoren',
        definition:
          'Größen, aus denen das aktive Risikomodell die Risikohöhe ableitet, im Standardmodell ' +
          'Schutzbedarf, Eintrittswahrscheinlichkeit und Ausnutzbarkeit. Andere Modelle verwenden andere ' +
          'Faktoren, etwa Eintrittswahrscheinlichkeit und Auswirkung; Skalen und Verknüpfung zeigt jede ' +
          'Bedrohung bei der Bewertung.',
      },
      {
        id: 'risikogruppe',
        term: 'Risikogruppe',
        definition:
          'Eine der fachlichen Gruppen des Bedrohungskatalogs, zum Beispiel Lieferkette, Manipulation ' +
          'oder Prompt-Angriffe, unabhängig von den Phasen. Dient dem Filtern und gemeinsamen Bearbeiten ' +
          'verwandter Bedrohungen in „Bedrohungen“.',
      },
      {
        id: 'risikohoehe',
        term: 'Risikohöhe und Risikostufe',
        definition:
          'Die Risikohöhe ist der Wert, den das aktive Risikomodell aus den Risikofaktoren berechnet. Die ' +
          'Risikostufe ordnet ihn farblich von niedrig bis kritisch ein.',
      },
      {
        id: 'speicherung-browser',
        term: 'Speicherung im Browser',
        definition:
          'Der Arbeitsstand wird automatisch im Speicher Ihres Browserprofils abgelegt, getrennt nach ' +
          'Browserprofil und Herkunft der Anwendung. Diese Speicherung ersetzt keine Sicherungsdatei ' +
          'außerhalb des Browsers.',
      },
      {
        id: 'systemakte',
        term: 'Systemprofil',
        definition:
          'Gemeinsame Grundlage aller Module mit „Systemübersicht“ und „Systeminfo“. Aus dem ' +
          'Systemprofil folgen Systemtyp, Nutzergruppe und Bereitstellungsphase, wie sie in den Berichten stehen.',
      },
      {
        id: 'verantwortlicher-auftragsverarbeiter',
        term: 'Verantwortlicher und Auftragsverarbeiter (DSGVO)',
        definition:
          'Der Verantwortliche entscheidet über Zwecke und Mittel der Verarbeitung personenbezogener Daten. ' +
          'Der Auftragsverarbeiter verarbeitet personenbezogene Daten im Auftrag des Verantwortlichen.',
      },
      {
        id: 'verbotene-praktiken',
        term: 'Verbotene Praktiken (Art. 5 EU-KI-VO)',
        definition:
          'Art. 5 nennt Praktiken im KI-Bereich, die verboten sind. Fällt ein System darunter, ersetzen ' +
          'Pflichten das Verbot nicht.',
      },
      {
        id: 'vergleichsbasis',
        term: 'Vergleichsbasis',
        definition:
          'Früherer Stand eines Assessments, mit dem „Vergleich“ den aktuellen Stand gegenüberstellt. ' +
          'Quelle ist eine frühere Projektdatei, ein Gesamtexport oder ein festgehaltener Stand.',
      },
      {
        id: 'vollsicherung',
        term: 'Vollsicherung',
        definition:
          'Sicherungsdatei mit allen Assessments, die in diesem Browser gespeichert sind. Sie erstellen sie ' +
          'über „Speicherstatus & Vollsicherung …“ im Menü „Projekt“.',
      },
      {
        id: 'vorbereitung',
        term: 'Vorbereitung (noch nicht anwendbar)',
        definition:
          'Kennzeichnung von Pflichten, die nach dem Zeitplan der EU-KI-VO noch nicht gelten, auf die Sie ' +
          'sich aber bereits vorbereiten können.',
      },
      {
        id: 'word-bericht',
        term: 'Word-Bericht',
        definition:
          'Bearbeitbares Gegenstück zum PDF-Bericht für Ausarbeitung und Kommentierung; Inhalte und ' +
          'Ausgabesprache sind wählbar.',
      },
      {
        id: 'wp248',
        term: 'WP248',
        definition:
          'Vom Europäischen Datenschutzausschuss bestätigte Leitlinien der Artikel-29-Datenschutzgruppe zur ' +
          'Datenschutz-Folgenabschätzung und zur Frage, wann eine Verarbeitung voraussichtlich ein hohes ' +
          'Risiko zur Folge hat.',
      },
    ],
  },

  // ─── English ──────────────────────────────────────────────────────────────
  en: {
    meta: 'About 5 minutes to read',
    sections: [
      {
        id: 'leistung',
        group: 'start',
        heading: 'What {product} does',
        blocks: [
          {
            type: 'p',
            text: '{product} helps you assess AI systems in a structured way and document the results traceably.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'AI Risk Check:',
                text:
                  'assesses the AI-specific threats of the standard catalog, including agent-specific ' +
                  'threats aligned with the OWASP Top 10 for agentic applications, each with inherent risk ' +
                  'and residual risk.',
              },
              {
                lead: 'EU AI Act Check:',
                text:
                  'classifies your system under the EU AI Act with a guided question tree and derives the ' +
                  'obligations with article references.',
              },
              {
                lead: 'GDPR Check:',
                text:
                  'assesses the processing of personal data in ten sections, including a screening for a ' +
                  'data protection impact assessment (DPIA) under Art. 35 GDPR.',
              },
            ],
          },
          {
            type: 'p',
            text: 'All modules build on the shared system profile with the details of your system.',
          },
          {
            type: 'note',
            lead: 'Important:',
            text:
              '{product} is guidance for self-assessment. It is not legal or professional advice and does ' +
              'not make a binding conformity determination.',
          },
        ],
      },
      {
        id: 'oberflaeche',
        group: 'start',
        heading: 'Layout of the interface',
        blocks: [
          {
            type: 'p',
            text: 'The interface consists of the navigation on the left, the header at the top and the work area.',
          },
          { type: 'h4', text: 'Navigation' },
          {
            type: 'ul',
            items: [
              { lead: 'System profile:', text: '“System overview” and “System info”.' },
              { lead: 'One group per module:', text: 'the views of that module.' },
              { lead: 'Management:', text: '“Decision & release”, “Measures register”, “Review”, “Exports & reports” and “Portfolio”.' },
            ],
          },
          {
            type: 'p',
            text: 'The entries for the work steps show their state: completed, in progress, review needed or open.',
          },
          { type: 'h4', text: 'Header' },
          {
            type: 'kv',
            rows: [
              ['System', 'name and version of the open assessment; clicking it opens System info.'],
              [
                'Search and jump (Ctrl+K)',
                'finds threats, questions, obligations, measures and areas.',
              ],
              [
                'Storage status',
                'dot and time of the last automatic save; a click shows storage status and backup.',
              ],
              {
                term: 'Measures',
                text: 'opens the Measures register and shows the number of open measures; with none open, that of implemented measures whose effectiveness is still open.',
              },
              ['Project', 'working state, import, backup and data protection.'],
              ['Language and Light/dark', 'language and color scheme of the interface.'],
              [
                'Legal information',
                'license terms, imprint, privacy notice and third-party overview.',
              ],
              ['Help & guide (?)', 'this help.'],
            ],
          },
          { type: 'h4', text: 'Work area' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Maximize work area:',
                text:
                  'hides the header and navigation. Press Ctrl+B or use the button at the bottom left to ' +
                  'show both again.',
              },
              {
                lead: 'Button at the far left of the header:',
                text: 'hides only the navigation.',
              },
            ],
          },
          {
            type: 'note',
            lead: 'Tip:',
            text:
              'Under “Next step”, the “System overview” names the most urgent step across all areas and ' +
              'takes you there with one click. Below, three cards show what is left to decide, prove and ' +
              'review on the way to the release.',
          },
        ],
      },
      {
        id: 'ablauf',
        group: 'start',
        heading: 'Workflow',
        blocks: [
          {
            type: 'p',
            text: 'Choose “Project”, “New assessment”. There you assess your own system, open an example or an existing file. Every assessment follows the same order.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Complete System info:',
                text:
                  'Name, system type, phase, user group and responsibility are the five required details; ' +
                  'they appear in every report.',
              },
              {
                lead: 'Work through the modules:',
                text: 'Go through the views of each module in the navigation from top to bottom.',
              },
              {
                lead: 'Manage measures:',
                text: 'Track status, deadlines and evidence in the “Measures register”.',
              },
              {
                lead: 'Decide:',
                text: 'Under “Decision & release”, decide on high and critical residual risks and on the release.',
              },
              {
                lead: 'Export:',
                text: 'Create reports and data exports under “Exports & reports”.',
              },
              {
                lead: 'Keep current:',
                text: 'Report changes to the system under “Review”.',
              },
            ],
          },
          {
            type: 'p',
            text:
              'Optional details such as internal identifiers, references and certifications complete the ' +
              'system profile.',
          },
          {
            type: 'h4',
            text: 'System profile',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Five questions:',
                text: 'architecture, purpose and function, users and affected persons, role of the organisation and deployment phase determine which threats are recommended. Nothing is hidden by this.',
              },
              {
                lead: 'Info field per option:',
                text: 'the info icon next to an option explains what is meant, gives examples and exclusions and shows what the choice does to the recommendation.',
              },
              {
                lead: 'Deployment phase:',
                text: 'it describes the current stage of use and goes into exports and reports, but does not filter threats. The phase of a threat in the catalog describes where the threat arises.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-risiko',
        group: 'workflow',
        heading: 'AI Risk Check',
        blocks: [
          {
            type: 'p',
            text: 'The AI Risk Check takes you through four views, from the threats to the comparison.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Threats:',
                text: 'Decide on and assess each threat. The system profile recommends per threat how important it is for your system; filtering by it only changes the view, all threats are assessed.',
              },
              {
                lead: 'Results:',
                text: 'key figures and the risk matrix for inherent risk and residual risk across all relevant threats.',
              },
              {
                lead: 'Threat chains:',
                text: 'links between the relevant threats and starting points where one measure can counter several threats.',
              },
              {
                lead: 'Comparison:',
                text: 'changes against a comparison baseline.',
              },
            ],
          },
          { type: 'h4', text: 'For each threat' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Preselection:',
                text: 'The system profile in System info determines which threats are recommended.',
              },
              {
                lead: 'Not relevant:',
                text: 'Give a rationale for why the threat does not apply.',
              },
              {
                lead: 'Relevant:',
                text: 'Assess the inherent risk (without measures) and the residual risk (with the implemented measures).',
              },
              {
                lead: 'Measures:',
                text: 'One click plans a catalog recommendation for the threat. “Create as measure” adds it to the Measures register.',
              },
            ],
          },
          {
            type: 'note',
            lead: 'Risk value:',
            text:
              'It is derived from the factors of the active risk model and mapped to a risk level. Each ' +
              'threat shows which factors apply when you assess it.',
          },
          { type: 'h4', text: 'Comparison' },
          {
            type: 'p',
            text:
              'For each threat, the comparison shows whether the risk has improved, worsened or stayed ' +
              'unchanged, whether its status has changed or whether the threat is new. To set a comparison ' +
              'baseline, load an earlier project file or capture the current state.',
          },
        ],
      },
      {
        id: 'ablauf-kivo',
        group: 'workflow',
        heading: 'EU AI Act Check',
        blocks: [
          {
            type: 'p',
            text: 'The EU AI Act Check classifies your system under the EU AI Act in two views.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Classification:',
                text:
                  'You answer a guided question tree. After each answer you see how classification, roles, ' +
                  'notes and obligations change.',
              },
              {
                lead: 'Result & obligations:',
                text:
                  'The obligations with article references are ready as a work list. You check off ' +
                  'obligations, add evidence and keep track of deadlines.',
              },
            ],
          },
          { type: 'h4', text: 'What the question tree checks' },
          {
            type: 'kv',
            rows: [
              ['Role', 'for example provider, deployer, importer or distributor'],
              ['Prohibited practices', 'under Art. 5'],
              ['High-risk AI system', 'under Art. 6 in conjunction with Annex I or Annex III'],
              ['Transparency obligations', 'under Art. 50'],
              ['Scope', 'whether the system is out of scope'],
            ],
          },
          {
            type: 'p',
            text: 'Obligations that do not apply yet are shown as preparation.',
          },
          {
            type: 'note',
            text:
              'The label “limited risk” is not a separate statutory risk class. What counts is the specific ' +
              'classification and the obligations that follow from it.',
          },
        ],
      },
      {
        id: 'ablauf-dsgvo',
        group: 'workflow',
        heading: 'GDPR Check',
        blocks: [
          {
            type: 'p',
            text: 'The GDPR Check assesses the processing of personal data in two views.',
          },
          {
            type: 'steps',
            items: [
              {
                lead: 'Assessment:',
                text:
                  'You answer the questions in ten sections. Progress is based on the answered visible ' +
                  'questions.',
              },
              {
                lead: 'Result & report:',
                text:
                  'shows the result of the GDPR and DPIA assessment, updated live from your answers. This is ' +
                  'where you complete the assessment.',
              },
            ],
          },
          { type: 'h4', text: 'The ten sections' },
          {
            type: 'ul',
            items: [
              'Scope of application',
              'Role determination',
              'Data categories & sensitivity',
              'Legal bases',
              'Data subject rights',
              'Technical and organizational measures',
              'Processing agreements & transfers',
              'DPIA obligation & threshold assessment',
              'Breach notification',
              'Accountability & documentation',
            ],
          },
          {
            type: 'p',
            text:
              'Open questions are not included in the result. A completion with open questions is marked ' +
              'accordingly.',
          },
          {
            type: 'note',
            lead: 'DPIA screening:',
            text:
              'The “DPIA obligation & threshold assessment” section follows Art. 35 GDPR and the WP248 ' +
              'criteria endorsed by the European Data Protection Board. The numerical weighting is a ' +
              'product heuristic.',
          },
        ],
      },
      {
        id: 'ablauf-massnahmen',
        group: 'workflow',
        heading: 'Measures register',
        blocks: [
          {
            type: 'p',
            text: 'The “Measures register” under “Management” lists all measures of the assessment in one place.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Status:',
                text: 'planned, in progress, implemented, verified effective, deferred, rejected or risk accepted.',
              },
              {
                lead: 'Evidence:',
                text: 'A measure counts as proven as long as its last check was effective and the evidence is valid. The order “Largest reduction first” shows which checks matter most.',
              },
              { lead: 'Deadlines:', text: 'Overdue measures are highlighted.' },
              {
                lead: 'Links:',
                text: 'Measures can be linked to threats, obligations and checkpoints of the modules.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-freigabe',
        group: 'workflow',
        heading: 'Decision & release',
        blocks: [
          {
            type: 'p',
            text: 'High and critical residual risks need a decision with a name and a date. After that, you decide on the release of the system.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Decide:',
                text: 'accept the risk, plan a further measure or restrict the use, for twelve months at most.',
              },
              {
                lead: 'Release:',
                text: 'the “Release” tab lists the conditions and leads to each open one.',
              },
              {
                lead: 'Release note:',
                text: 'it records who decided and when, and can be downloaded as HTML or text, also under “Exports & reports”. It is not a signature.',
              },
              {
                lead: 'Renew:',
                text: 'if something changes afterwards, the notice names the areas that changed, and you renew the release. A change to the system profile counts as well.',
              },
            ],
          },
          { type: 'h4', text: 'What the release requires' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Always required:',
                text: 'complete required details, all threats decided and assessed, high and critical residual risks decided, the EU AI Act Check and the GDPR Check completed. A lowered residual risk that rests on an ineffective measure, a prohibited practice or a running review blocks the release.',
              },
              {
                lead: 'With conditions:',
                text: 'a release is also possible while implemented measures for lowered residual risks, evidence of their effectiveness or fulfilled obligations of the EU AI Act that already apply are missing, or while the GDPR Check names open evidence, an open DPIA review or a gap of high priority.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-ueberpruefung',
        group: 'workflow',
        heading: 'Review',
        blocks: [
          {
            type: 'p',
            text: 'Under “Review” you report what has changed in the system. Based on fixed rules, riskfant names what needs another look.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Occasions:',
                text: 'a change of model or provider, a new tool, a new data source, an extended architecture, a new user group, a new purpose, a security incident or a new threat catalog. If only the date has come, start a regular review.',
              },
              {
                lead: 'Scope:',
                text: 'take out what is not affected and record the reason.',
              },
              {
                lead: 'Check:',
                text: 'open each place, check your entries and tick the point off. Risk values never change on their own.',
              },
              {
                lead: 'Completion:',
                text: 'no release is possible until the review is complete, and affected evidence is due for renewal.',
              },
              {
                lead: 'Further change:',
                text: 'it can be reported while a review is running, its points are added. A review that was not needed is discarded with a reason.',
              },
            ],
          },
        ],
      },
      {
        id: 'ablauf-portfolio',
        group: 'workflow',
        heading: 'Portfolio',
        blocks: [
          {
            type: 'p',
            text: 'The “Portfolio” under “Management” manages several assessments side by side.',
          },
          {
            type: 'ul',
            items: [
              { lead: 'Manage:', text: 'create, open and back up assessments.' },
              {
                lead: 'Separate storage:',
                text:
                  'Each assessment is stored on its own; a new assessment leaves the previous assessment ' +
                  'unchanged in the portfolio.',
              },
            ],
          },
          { type: 'h4', text: 'Import' },
          {
            type: 'ul',
            items: [
              {
                lead: 'Import assessment package:',
                text: 'adds an exported assessment package to the portfolio as an assessment.',
              },
              {
                lead: 'Open working file:',
                text: 'opens a working file and keeps saving into it, provided the browser allows editing.',
              },
              {
                lead: 'Project file as new assessment:',
                text: 'creates an additional assessment from a project file.',
              },
            ],
          },
          { type: 'h4', text: 'Per assessment' },
          {
            type: 'p',
            text: 'The menu of a row offers open, rename, duplicate, export project file, export assessment package, save working file as or unlink the working file, and delete.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Backup & storage:',
                text: 'opens the Project menu with backup, restore and storage status.',
              },
              {
                lead: 'Customization:',
                text: 'creates portfolio profiles with additional measures, assessment notes and a risk model and assigns them to assessments.',
              },
            ],
          },
        ],
      },
      {
        id: 'speichern',
        group: 'data',
        heading: 'Saving and backing up',
        blocks: [
          {
            type: 'p',
            text:
              'Your data stays on your device: the entire application runs in your browser, with no server, ' +
              'login or telemetry. None of your input leaves your device.',
          },
          { type: 'h4', text: 'Saved automatically' },
          {
            type: 'p',
            text:
              '{product} saves every change automatically in the browser; the header shows the storage status. ' +
              'This state is tied to the browser profile and device and is neither a portable file nor a ' +
              'named version.',
          },
          {
            type: 'p',
            text: 'Input in a form under “Management” counts only once you record or save it. If some is still open, the browser asks before the page is closed or reloaded.',
          },
          { type: 'h4', text: 'Backing up permanently' },
          {
            type: 'p',
            text: 'The “Project” menu offers:',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Export project file:',
                text: 'creates a .ai-risk-project.json file for your own backup and for moving to another device.',
              },
              {
                lead: 'Import project file:',
                text: 'restores a project file.',
              },
              {
                lead: "Open AI proposals:",
                text: "opens assessment proposals that an AI tool drafted for your system, as a new assessment or added to the open one. You check each proposal and adopt, edit or discard it. Only what you adopt counts as assessed.",
              },
              {
                lead: "Set up and use the MCP server:",
                text: "explains step by step what the riskfant MCP server does, how to connect it to an AI tool, how proposals are drafted and how you open, check and adopt them. The guide also opens in the dialog “Open AI proposals” under “How is this file created?”.",
              },
              {
                lead: 'Back up & restore:',
                text: 'brings backup and restore together.',
              },
              {
                lead: 'Storage status & full backup:',
                text: 'shows the space used, the last confirmed local save and the last export of a backup file.',
              },
            ],
          },
          {
            type: 'note',
            tone: 'warn',
            lead: 'Check the download:',
            text:
              'A triggered download does not confirm that the file has been kept. Check your download folder; ' +
              'the application reminds you to create a backup file after changes.',
          },
          {
            type: 'note',
            lead: 'Data protection:',
            text:
              'For personal data you enter yourself, your organization as the deploying entity is the ' +
              'controller, not the publisher of this software. Details are in the privacy notice under ' +
              '“Legal information”.',
          },
        ],
      },
      {
        id: 'versionen',
        group: 'data',
        heading: 'Saving versions',
        blocks: [
          {
            type: 'p',
            text: 'Named versions capture a state together with a change note.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Save version (Ctrl+S):',
                text: 'creates a named version with a change note from the “Project” menu.',
              },
              { lead: 'Version history:', text: 'lists all saved versions, newest first.' },
              {
                lead: 'Import full export (JSON):',
                text: 'brings a complete export back into the application.',
              },
            ],
          },
        ],
      },
      {
        id: 'exportieren',
        group: 'data',
        heading: 'Exporting',
        blocks: [
          {
            type: 'p',
            text: 'You find all reports and data exports under “Exports & reports”, organized by audience.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Reports:',
                text: 'reflect what the assessment contains. Areas that were not used are not mentioned.',
              },
              {
                lead: 'Select contents:',
                text: 'shows the chapters that exist in this assessment; you take out what should not be in the report. Cover, table of contents and document information are always included. The download buttons always create the complete report.',
              },
              {
                lead: 'Machine-readable exports:',
                text: 'serve backup, re-import or handover to other systems. Project file, full export and full backup are always complete.',
              },
            ],
          },
          {
            type: 'p',
            text: 'The current state is saved before every export.',
          },
        ],
      },
    ],

    faq: [
      // Data and storage
      {
        id: 'daten-speicherort',
        category: 'Data and storage',
        q: 'Where is my data stored?',
        a: [
          {
            type: 'p',
            text:
              'Locally in the storage of your browser profile; there is no publisher server, no login, no ' +
              'cloud and no telemetry.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Other profile or device:',
                text:
                  'After you clear browser data, in a different browser profile or on another device, the ' +
                  'local working state is not automatically available.',
              },
              {
                lead: 'Browsers:',
                text: 'Chrome and Edge are officially supported; Firefox and Safari show a backup notice.',
              },
              {
                lead: 'Protection:',
                text: 'Browser storage does not protect against access to an unlocked browser profile.',
              },
              {
                lead: 'Persistent storage:',
                text: 'A browser commitment to persistent storage does not replace a backup file.',
              },
            ],
          },
        ],
      },
      {
        id: 'geraete-wechsel',
        category: 'Data and storage',
        q: 'How do I restore my assessment on another device I use?',
        a: [
          {
            type: 'p',
            text: 'With a project file that you export and then import on the target device.',
          },
          {
            type: 'steps',
            items: [
              'On the current device, choose “Project” and “Export project file”.',
              'Transfer the file to the target device.',
              'There, choose “Project” and “Import project file …”.',
            ],
          },
          {
            type: 'p',
            text:
              'The file contains your input and stable references; catalog text is restored by the ' +
              'installed application. The current project format is supported.',
          },
        ],
      },
      {
        id: 'daten-loeschen',
        category: 'Data and storage',
        q: 'How do I delete local data completely?',
        a: [
          {
            type: 'p',
            text: 'With “Data inventory & deletion” in the “Project” menu.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Data inventory & deletion:',
                text: 'shows the data of this application in this browser and deletes it after confirmation, including the local backup copies.',
              },
              {
                lead: 'Delete automatically saved state:',
                text: 'only replaces the open assessment with an empty one.',
              },
              {
                lead: 'Site data of the browser:',
                text: 'Deleting it also removes the whole state from the browser.',
              },
              {
                lead: 'Files:',
                text: 'Downloaded files and working files are kept; you delete those yourself.',
              },
            ],
          },
          {
            type: 'note',
            tone: 'warn',
            lead: 'Back up first:',
            text: 'Save everything you need to keep as a project file. A PDF alone cannot be imported again.',
          },
        ],
      },
      // KI-Risiko-Check
      {
        id: 'risikofaktoren',
        category: 'AI Risk Check',
        q: 'How is the risk of a threat calculated?',
        a: [
          {
            type: 'p',
            text: 'From the factors of the active risk model.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Factors:',
                text: 'Each threat shows which factors apply and how they are combined when you assess it.',
              },
              { lead: 'Risk matrix:', text: 'shows where the threat lies.' },
              {
                lead: 'Risk level:',
                text: 'places the risk value on a color scale from low to critical.',
              },
              {
                lead: 'Classification only:',
                text: 'Factors that serve only as classification in the active model do not count toward the risk value.',
              },
            ],
          },
        ],
      },
      {
        id: 'inherent-residual',
        category: 'AI Risk Check',
        q: 'What is the difference between inherent risk and residual risk?',
        a: [
          {
            type: 'p',
            text: 'Inherent risk applies without measures, residual risk with the measures actually implemented.',
          },
          {
            type: 'ul',
            items: [
              { lead: 'Difference:', text: 'shows how much the measures reduce the risk.' },
              {
                lead: 'Assessed:',
                text: 'Both values count as assessed only once all factors are chosen.',
              },
              {
                lead: 'Open or partly assessed:',
                text: 'The risk has no risk value; key figures, matrices and exports state the assessment status.',
              },
            ],
          },
        ],
      },
      {
        id: 'risikomodell-projekt',
        category: 'AI Risk Check',
        q: 'Can an assessment use a different risk model?',
        a: [
          {
            type: 'p',
            text:
              'Yes, through a portfolio profile, for example with the 3 × 3 matrix of likelihood to occur ' +
              'and impact.',
          },
          {
            type: 'p',
            text: 'Assessment, results and help then follow the model of the open assessment. You create profiles in the “Portfolio” under “Customization”.',
          },
        ],
      },
      {
        id: 'eigene-bedrohungen',
        category: 'AI Risk Check',
        q: 'Can I extend the threat catalog?',
        a: [
          {
            type: 'p',
            text: 'Yes, with project-specific own threats.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Create own threat:',
                text: 'adds a threat. It appears with the “Custom” label and is assessed like a catalog threat.',
              },
              {
                lead: 'Manage own threats:',
                text: 'edits existing own threats.',
              },
              {
                lead: 'Active catalog:',
                text: 'shows in System info the date of the catalog, the number of custom threats and how your own catalogs are stored.',
              },
            ],
          },
        ],
      },
      {
        id: 'entscheidung-wieder-offen',
        category: 'Decision & release',
        q: 'Why is a decided risk open again?',
        a: [
          {
            type: 'p',
            text: 'A decision applies until its date and to the risk value it was made for. When the date has passed, the value or the risk model has changed or the chosen further measure was rejected or deferred, decide again. The earlier decision stays in the history.',
          },
        ],
      },
      {
        id: 'freigabe-gesperrt',
        category: 'Decision & release',
        q: 'Why can I not release the system?',
        a: [
          {
            type: 'p',
            text: '“Conditions for the release” shows what is still open and leads you there. Some conditions are always required, others allow a release with conditions; the section “Decision & release” of this help says which.',
          },
        ],
      },
      {
        id: 'aenderung-melden',
        category: 'Decision & release',
        q: 'What is to be done after an incident or a change of model?',
        a: [
          {
            type: 'p',
            text: 'Report the change under “Review”. {product} names the ratings, evidence and legal points that need another look. After completing it, you renew the release.',
          },
        ],
      },
      {
        id: 'freigabe-in-berichten',
        category: 'Decision & release',
        q: 'Where are decisions, evidence and the release?',
        a: [
          {
            type: 'p',
            text: 'As soon as something is recorded, in these places:',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Reports of the AI Risk Check:',
                text: 'chapters on decisions, evidence, release and reviews as PDF, Word and Excel. The reports of the other two checks state the status of the release.',
              },
              { lead: 'Release note:', text: 'decisions on residual risks and the release.' },
              {
                lead: 'Measures register:',
                text: 'evidence of effectiveness, also in its CSV file.',
              },
              {
                lead: 'Project file, full export, assessment package and full backup:',
                text: 'all details for reading them back in.',
              },
            ],
          },
        ],
      },
      {
        id: 'vergleichsbasis',
        category: 'AI Risk Check',
        q: 'Why does “Comparison” show “No baseline loaded”?',
        a: [
          {
            type: 'p',
            text: 'Because no comparison baseline has been set yet. You have these options:',
          },
          {
            type: 'ul',
            items: [
              'Load an earlier project file.',
              { text: 'Load a full export.' },
              'Capture the current state as the baseline.',
              'Save a version; its state is captured as the baseline.',
            ],
          },
          {
            type: 'p',
            text: 'The view then shows changes in relevance, risk value and status for each threat.',
          },
        ],
      },
      // EU-KI-VO-Check
      {
        id: 'hochrisiko',
        category: 'EU AI Act Check',
        q: 'What is a high-risk AI system under the EU AI Act?',
        a: [
          {
            type: 'p',
            text: 'An AI system that falls under Annex I or Annex III according to Art. 6 of the EU AI Act.',
          },
          {
            type: 'kv',
            rows: [
              ['Annex I', 'AI as a safety component or product in regulated product areas'],
              [
                'Annex III',
                'areas such as biometrics, education, employment or critical infrastructure',
              ],
            ],
          },
          {
            type: 'p',
            text:
              'Strict requirements apply, such as risk management, data governance, transparency, human ' +
              'oversight and conformity. “Classification” supports this assessment based on your answers.',
          },
        ],
      },
      {
        id: 'verbotene-praktiken',
        category: 'EU AI Act Check',
        q: 'What are prohibited practices under Art. 5?',
        a: [
          {
            type: 'p',
            text: 'AI practices that Art. 5 of the EU AI Act prohibits, for example:',
          },
          {
            type: 'ul',
            items: [
              'manipulative systems,',
              'unlawful social scoring,',
              'certain real-time remote biometric identification in publicly accessible spaces,',
              'emotion recognition in the workplace or in education institutions, except for medical or safety reasons,',
              'intimate content without consent and child sexual abuse material (since 2 December 2026; the other prohibitions have applied since 2 February 2025).',
            ],
          },
          {
            type: 'note',
            tone: 'warn',
            text:
              'If your system falls under them, obligations do not replace the prohibition. The system has to ' +
              'be changed or its operation stopped.',
          },
        ],
      },
      {
        id: 'rechtsstand-ki-vo',
        category: 'EU AI Act Check',
        q: 'Which legal status of the EU AI Act applies?',
        a: [
          {
            type: 'p',
            text: 'The relevant text is Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744.',
          },
          {
            type: 'p',
            text:
              'The amending regulation was published in the Official Journal on 24 July 2026 and entered into ' +
              'force on 27 July 2026.',
          },
          {
            type: 'kv',
            rows: [
              [
                'Since 2 February 2025',
                'Chapters I and II, including definitions, AI literacy and prohibitions',
              ],
              ['Since 2 August 2025', 'governance and obligations for general-purpose AI models'],
              ['Since 2 August 2026', 'general application of the regulation'],
              [
                'Since 2 December 2026',
                'prohibitions on intimate content without consent and child sexual abuse material; end of the transitional period for marking synthetic content (Art. 50(2))',
              ],
              ['From 2 December 2027', 'high-risk rules for systems under Annex III'],
              [
                'From 2 August 2028',
                'high-risk rules for product-integrated systems under Annex I',
              ],
            ],
          },
          {
            type: 'note',
            text: '“Result & obligations” lists obligations that do not apply yet as preparation. For legacy systems, the transition rule of Art. 111(2) appears instead of a date.',
          },
        ],
      },
      // DSGVO-Check
      {
        id: 'wp248',
        category: 'GDPR Check',
        q: 'What is behind the WP248 reference?',
        a: [
          {
            type: 'p',
            text:
              'WP248 rev.01 are the guidelines of the former Article 29 Working Party on data protection ' +
              'impact assessments, endorsed by the European Data Protection Board.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Implementation:',
                text:
                  'The “DPIA obligation & threshold assessment” section implements the nine WP248 criteria; ' +
                  'the other nine sections capture further GDPR context.',
              },
              {
                lead: 'Weighting:',
                text: 'The numerical weighting is a product heuristic for borderline cases.',
              },
              {
                lead: 'Positioning:',
                text:
                  'Results stay aligned with formal DPIA processes without presenting WP248 as an official ' +
                  'points system.',
              },
            ],
          },
        ],
      },
      {
        id: 'dsfa-pflicht',
        category: 'GDPR Check',
        q: 'When is a data protection impact assessment especially relevant?',
        a: [
          {
            type: 'p',
            text:
              'When processing is likely to result in a high risk to the rights and freedoms of natural ' +
              'persons; Art. 35 GDPR then requires it prior to the processing. It expressly names:',
          },
          {
            type: 'ul',
            items: [
              'a systematic and extensive evaluation of personal aspects including profiling with significant effects,',
              'processing on a large scale of special categories of personal data or of data relating to criminal offences,',
              'a systematic monitoring of a publicly accessible area on a large scale.',
            ],
          },
          {
            type: 'note',
            text: 'The GDPR Check supports the assessment but does not replace a binding data protection review.',
          },
        ],
      },
      // Exports
      {
        id: 'export-sicher-teilen',
        category: 'Exports',
        q: 'What data is in exports, and how do I share them safely?',
        a: [
          {
            type: 'p',
            text: 'Exports can contain confidential details; share them only through approved channels.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Contents:',
                text: 'system description, responsible persons, assessments, decisions, obligations and measures.',
              },
              {
                lead: 'Machine-readable files:',
                text: 'serve re-import, evidence or integration.',
              },
              { lead: 'Reports such as the PDF:', text: 'are the human-readable evidence.' },
              {
                lead: 'When sharing:',
                text:
                  'Check the recipients and the classification, and use encryption or protected storage for ' +
                  'sensitive data.',
              },
            ],
          },
        ],
      },
      {
        id: 'massnahmen-in-berichten',
        category: 'Exports',
        q: 'Which measures appear in which report?',
        a: [
          {
            type: 'p',
            text:
              'The reports of a module show the measures that are linked to a threat, an obligation or a ' +
              'checkpoint of that module.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Linked across modules:',
                text: 'The measure appears with the same identifier in every affected report.',
              },
              {
                lead: 'Not linked:',
                text:
                  'The measure appears in the reports of the AI Risk Check in a section of its own. ' +
                  'It also remains in the Measures register, the full export and the assessment package.',
              },
            ],
          },
        ],
      },
      {
        id: 'bereich-fehlt-im-bericht',
        category: 'Exports',
        q: 'Why is an area missing in the report?',
        a: [
          {
            type: 'p',
            text: 'A report contains only what is recorded in the assessment. It does not mention an area you have not used. If you have selected contents, the chapters you took out are missing as well; the document information then names the ones included.',
          },
        ],
      },
      {
        id: 'nachweispaket-word',
        category: 'Exports',
        q: 'What is the evidence package, and when do I use the Word report instead of PDF?',
        a: [
          {
            type: 'p',
            text:
              'The evidence package is a verifiable archive for audits; the Word report is the editable ' +
              'counterpart to the PDF.',
          },
          {
            type: 'ul',
            items: [
              {
                lead: 'Contents of the evidence package:',
                text:
                  'PDF and Excel report for every check that was used, the machine-readable state of the assessment, ' +
                  'a checksum manifest and provenance details (application and catalog version).',
              },
              {
                lead: 'Selection:',
                text: 'Reports and chapters can be taken out. The machine-readable state always contains the entire assessment; keep this in mind before you pass it on.',
              },
              {
                lead: 'One state for everything:',
                text:
                  'All reports are based on the same frozen state; if a required part is missing, no partial ' +
                  'package is created.',
              },
              {
                lead: 'Word report:',
                text: 'contains the same chapters as the PDF reports and suits cases where a reviewer expects comments directly in the document.',
              },
            ],
          },
        ],
      },
      // Legal
      {
        id: 'keine-rechtsberatung',
        category: 'Legal',
        q: 'Is {product} legal advice or a finished audit record?',
        a: [
          {
            type: 'p',
            text: 'No, {product} is a structured tool for assessment and documentation.',
          },
          {
            type: 'p',
            text:
              'It helps you record decisions, risks, obligations and evidence consistently. Legal assessment, ' +
              'approval and responsibility remain with the responsible functions, such as legal, data ' +
              'protection, compliance, risk management, information security or the business unit.',
          },
        ],
      },
    ],

    glossary: [
      {
        id: 'auflage',
        term: 'Condition of a release',
        definition:
          'Term under which a system may be used although evidence is missing or obligations are open. It is part of the release note.',
      },
      {
        id: 'eu-ki-vo',
        term: 'EU AI Act',
        definition:
          'Regulation (EU) 2024/1689 on artificial intelligence.',
      },
      {
        id: 'entscheidung',
        term: 'Decision on a residual risk',
        definition:
          'A named, time-limited decision on a high or critical residual risk: accept the risk, plan a further measure or restrict the use.',
      },
      {
        id: 'freigabevermerk',
        term: 'Release and release note',
        definition:
          'The release is the decision on the use of the system: released, released with conditions or not released. The release note records it with person, date and basis. It is not a signature.',
      },
      {
        id: 'nachweis',
        term: 'Evidence of effectiveness',
        definition:
          'Recorded check of an implemented measure: who checked it, when and how, with which result, where the evidence is kept and how long it is valid.',
      },
      {
        id: 'ueberpruefung',
        term: 'Review',
        definition:
          'Targeted check after a change to the system or on the planned date.',
      },
      {
        id: 'wirkungskette',
        term: 'Threat chain',
        definition:
          'Links between threats in which one enables the next. Which links there are and how strong they are is a judgment of the threat catalog. A threat enables another one indirectly if the path runs via one or more others.',
      },
      {
        id: 'abweichung',
        term: 'Difference',
        definition:
          'Change to a threat between the comparison baseline and the current state, for example a reduced ' +
          'or increased risk, a status change or a newly added threat.',
      },
      {
        id: 'anbieter',
        term: 'Provider (EU AI Act)',
        definition:
          'Whoever develops an AI system or a general-purpose AI model, or has it developed, and places it ' +
          'on the market or puts it into service under its own name or trademark (Art. 3(3)). Providers ' +
          'typically bear the most extensive obligations.',
      },
      {
        id: 'anhang-i-iii',
        term: 'Annex I and Annex III (EU AI Act)',
        definition:
          'Annexes for the classification as a high-risk AI system. Annex I refers to regulated product ' +
          'areas and Union harmonisation legislation; Annex III lists sensitive areas: biometrics, critical ' +
          'infrastructure, education, employment, essential private and public services and benefits, law ' +
          'enforcement, migration, asylum and border control, and the administration of justice and ' +
          'democratic processes.',
      },
      {
        id: 'anhang-iv-bericht',
        term: 'Annex IV report',
        definition:
          'Export of the technical documentation under Annex IV of the EU AI Act, as an Annex IV document, ' +
          'as an OSCAL component definition (also split) or as a deployer dossier.',
      },
      {
        id: 'assessment-paket',
        term: 'Assessment package',
        definition:
          'Portable bundle of an assessment. Partial packages contain the selected modules and the details ' +
          'they need; the package can also be created encrypted. You can leave out the comments, history ' +
          'and ticket references of the measures during export.',
      },
      {
        id: 'bearbeitungsstand',
        term: 'Progress (GDPR Check)',
        definition:
          'Share of the answered visible questions. The figure is not evidence of legal compliance; risk ' +
          'notes, the result of the DPIA screening and the professional review remain decisive.',
      },
      {
        id: 'bedrohung',
        term: 'Threat',
        definition: 'Possible attack scenario or risk event that is assessed in the assessment.',
      },
      {
        id: 'betreiber',
        term: 'Deployer (EU AI Act)',
        definition:
          'Whoever uses an AI system under its authority, except where the AI system is used in the course ' +
          'of a personal non-professional activity (Art. 3(4)). A deployer is not the same as a provider.',
      },
      {
        id: 'biml-ara',
        term: 'BIML ARA',
        definition:
          'Umbrella name for the architectural risk analysis publications of the Berryville Institute of ' +
          'Machine Learning. A specific reference must always be given as BIML-LLM24 (2024) or BIML-78 ' +
          '(2020) and does not automatically apply to the other publication.',
      },
      {
        id: 'biml-llm24',
        term: 'BIML-LLM24: Large Language Models (2024)',
        definition:
          'Separate 2024 publication of the Berryville Institute of Machine Learning with 81 architecture ' +
          'and security risks of large language models. Full title: “An Architectural Risk Analysis of ' +
          'Large Language Models: Applied Machine Learning Security”.',
      },
      {
        id: 'biml-78',
        term: 'BIML-78: Machine Learning Systems (2020)',
        definition:
          'Separate 2020 publication of the Berryville Institute of Machine Learning with 78 risks along ' +
          'generic machine learning system architectures. Full title: “An Architectural Risk Analysis of ' +
          'Machine Learning Systems: Toward More Secure Machine Learning”.',
      },
      {
        id: 'dsfa',
        term: 'Data protection impact assessment (DPIA)',
        definition:
          'Assessment of the impact of processing operations on the protection of personal data under ' +
          'Art. 35 GDPR. The GDPR Check supports the screening of whether a DPIA may be required and ' +
          'provides working material; it does not replace a formal DPIA by the controller.',
      },
      {
        id: 'dsgvo',
        term: 'General Data Protection Regulation (GDPR)',
        definition:
          'Regulation (EU) 2016/679 on the protection of natural persons with regard to the processing of ' +
          'personal data.',
      },
      {
        id: 'eigene-bedrohung',
        term: 'Own threat',
        definition:
          'Project-specific threat that you add. It appears with the “Custom” label and is assessed like a ' +
          'catalog threat.',
      },
      {
        id: 'feldgenauer-export',
        term: 'Field-mapped export',
        definition:
          'Transfers the EU AI Act Check assessment into a target format you define, for example for ' +
          'your own system, and exports it as a CSV or JSON file.',
      },
      {
        id: 'feststellung',
        term: 'Finding',
        definition:
          'Specific result in the assessment, such as a relevant threat, a critical residual risk or an ' +
          'open measure.',
      },
      {
        id: 'gesamtexport',
        term: 'Full export (JSON)',
        definition:
          'Complete, machine-readable export of the assessment with the comments and history of the ' +
          'measures that you can bring back into the application with “Import full export (JSON) …”.',
      },
      {
        id: 'grc',
        term: 'Governance, risk & compliance (GRC)',
        definition:
          'Umbrella term for the processes and tools of corporate governance, risk management and ' +
          'compliance. System info has an optional field for a reference in the GRC system.',
      },
      {
        id: 'hochrisiko',
        term: 'High-risk AI system',
        definition:
          'AI system under Art. 6 in conjunction with Annex I or Annex III of the EU AI Act. High-risk AI ' +
          'systems are subject to particularly strict requirements.',
      },
      {
        id: 'inhaerentes-risiko',
        term: 'Inherent risk',
        definition: 'Risk of a threat without measures.',
      },
      {
        id: 'iso-zertifizierungen',
        term: 'ISO/IEC 27001 and ISO/IEC 42001',
        definition:
          'Standards for information security management systems (27001) and AI management systems ' +
          '(42001). System info records these and other certifications as optional details.',
      },
      {
        id: 'ki-kompetenz',
        term: 'AI literacy',
        definition:
          'Obligation of providers and deployers under Art. 4 of the EU AI Act to take measures that support ' +
          'the development of AI literacy of the people dealing with the operation and use of AI systems on ' +
          'their behalf. No specific level of literacy of an individual has to be guaranteed. Applicable since ' +
          '2 February 2025, in this version since 27 July 2026.',
      },
      {
        id: 'ki-modell-allgemein',
        term: 'General-purpose AI model',
        definition:
          'The EU AI Act contains specific obligations for providers of general-purpose AI models. These ' +
          'obligations have applied since 2 August 2025.',
      },
      {
        id: 'kontrolle',
        term: 'Control',
        definition:
          'Organizational or technical safeguard through which a measure is implemented, reviewed and ' +
          'evidenced on a lasting basis.',
      },
      {
        id: 'lizenzbedingungen',
        term: 'License (Apache 2.0)',
        definition:
          'Terms of use of the application. You find them under “Legal information”.',
      },
      {
        id: 'massnahme',
        term: 'Measure (mitigation)',
        definition:
          'Safeguard that reduces a risk. A measure can be technical, organizational, procedural or ' +
          'contractual.',
      },
      {
        id: 'massnahmen-register',
        term: 'Measures register',
        definition:
          'Overview of all measures of an assessment with status, deadlines and links to threats, ' +
          'obligations and checkpoints.',
      },
      {
        id: 'mitre-atlas',
        term: 'MITRE ATLAS',
        definition:
          'Catalog of adversarial tactics against machine learning systems maintained by MITRE. Basis for ' +
          'part of the threat catalog.',
      },
      {
        id: 'nachweispaket',
        term: 'Evidence package',
        definition:
          'Verifiable ZIP archive with a PDF and an Excel report for every check that was used, the machine-readable state of ' +
          'the assessment, a checksum manifest for every file and provenance details (application, catalog ' +
          'version).',
      },
      {
        id: 'nist-ai-rmf',
        term: 'NIST AI RMF',
        definition:
          'Voluntary US framework for managing AI risks (NIST AI Risk Management Framework, including NIST ' +
          'AI 600-1 and AI 100-2e2025). Alongside MITRE ATLAS and OWASP, one of the bases for mapping the ' +
          'threats to frameworks.',
      },
      {
        id: 'owasp',
        term: 'OWASP Top 10 for LLM applications and for agentic applications',
        definition:
          'OWASP lists of key vulnerabilities in applications built on large language models and in ' +
          'agentic AI applications (both 2026). Basis for most of the mappings in the threat catalog.',
      },
      {
        id: 'portfolio',
        term: 'Portfolio',
        definition:
          'Workspace for several assessments, their versions and backups. Each assessment is stored ' +
          'separately.',
      },
      {
        id: 'projekt-risikomodell',
        term: 'Risk model of an assessment',
        definition:
          'A portfolio profile can assign an approved risk model to an assessment that ' +
          'differs from the standard model. Changing the model after the assessment has started is ' +
          'prevented to avoid misinterpretation.',
      },
      {
        id: 'projektdatei',
        term: 'Project file',
        definition:
          'File in the .ai-risk-project.json format for your own backup and for moving to another device. It ' +
          'contains your input and stable references; catalog text is restored by the installed ' +
          'application on import.',
      },
      {
        id: 'pruefpfad',
        term: 'Audit trail',
        definition:
          'Traceable record of decisions, versions, findings and approvals. It is created mainly through ' +
          'saved versions, exports and documented rationales.',
      },
      {
        id: 'restrisiko',
        term: 'Residual risk',
        definition:
          'Remaining risk of a threat with the measures actually implemented. Planned measures count ' +
          'only once they are implemented.',
      },
      {
        id: 'risikofaktoren',
        term: 'Risk factors',
        definition:
          'Variables from which the active risk model derives the risk value, in the standard model ' +
          'protection need, likelihood to occur and exploitability. Other models use other factors, such ' +
          'as likelihood to occur and impact; each threat shows the scales and how they are combined when ' +
          'you assess it.',
      },
      {
        id: 'risikogruppe',
        term: 'Risk group',
        definition:
          'One of the subject groups of the threat catalog, for example supply chain, manipulation or ' +
          'prompt attacks, independent of the phases. Used to filter and work on related threats together ' +
          'in “Threats”.',
      },
      {
        id: 'risikohoehe',
        term: 'Risk value and risk level',
        definition:
          'The risk value is the value that the active risk model calculates from the risk factors. The ' +
          'risk level places it on a color scale from low to critical.',
      },
      {
        id: 'speicherung-browser',
        term: 'Storage in the browser',
        definition:
          'The working state is stored automatically in the storage of your browser profile, separated by ' +
          'browser profile and the origin of the application. This storage does not replace a backup file ' +
          'outside the browser.',
      },
      {
        id: 'systemakte',
        term: 'System profile',
        definition:
          'Shared basis of all modules with “System overview” and “System info”. The system type, ' +
          'user group and deployment phase shown in the reports follow from the system profile.',
      },
      {
        id: 'verantwortlicher-auftragsverarbeiter',
        term: 'Controller and processor (GDPR)',
        definition:
          'The controller determines the purposes and means of the processing of personal data. The ' +
          'processor processes personal data on behalf of the controller.',
      },
      {
        id: 'verbotene-praktiken',
        term: 'Prohibited practices (Art. 5 EU AI Act)',
        definition:
          'Art. 5 lists AI practices that are prohibited. If a system falls under them, obligations do not ' +
          'replace the prohibition.',
      },
      {
        id: 'vergleichsbasis',
        term: 'Comparison baseline',
        definition:
          'Earlier state of an assessment that “Comparison” sets against the current state. The source is ' +
          'an earlier project file, a full export or a captured state.',
      },
      {
        id: 'vollsicherung',
        term: 'Full backup',
        definition:
          'Backup file with all assessments stored in this browser. You create it with “Storage status & ' +
          'full backup …” in the “Project” menu.',
      },
      {
        id: 'vorbereitung',
        term: 'Preparation (not yet applicable)',
        definition:
          'Marks obligations that do not apply yet under the timeline of the EU AI Act but that you can ' +
          'already prepare for.',
      },
      {
        id: 'word-bericht',
        term: 'Word report',
        definition:
          'Editable counterpart to the PDF report for further drafting and comments; contents and output ' +
          'language can be selected.',
      },
      {
        id: 'wp248',
        term: 'WP248',
        definition:
          'Guidelines of the Article 29 Working Party on data protection impact assessments and on when ' +
          'processing is likely to result in a high risk, endorsed by the European Data Protection Board.',
      },
    ],
  },
};
