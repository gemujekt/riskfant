/**
 * @file i18n/system-profile-help.js
 * DE/EN texts of the info fields of the system profile, read by both
 * interfaces through src/threat-profiles/system-profile-effect.js. Per option, next to its name and
 * short description (systemProfile.<axis>.<id>.desc in de.js/en.js, unchanged): typical examples,
 * what is not meant, a legal reference where it is correct, and the effect in the application, which
 * is derived from the recommendation rules at runtime (never written down here).
 *
 * Writing rules: plain sentences, no legal advice, legal references name the article and leave the
 * assessment of the individual case open ("kann", "in der Regel"). AI Act = Regulation (EU) 2024/1689,
 * GDPR = Regulation (EU) 2016/679. Same keys in DE and EN.
 */
export const SYSTEM_PROFILE_HELP = /* @__PURE__ */ Object.freeze({
  de: {
    labels: {
      examples: 'Beispiele',
      excludes: 'Nicht gemeint',
      legal: 'Rechtlicher Bezug',
      effect: 'Folge in der Anwendung',
      disclaimer:
        'Die Bezüge dienen der Orientierung und ersetzen keine rechtliche Prüfung des Einzelfalls.',
    },
    effect: {
      arch: 'Empfiehlt {r} Bedrohungen zur Bewertung; {n} gelten als nicht relevant, die übrigen bleiben optional. Bei mehreren Architekturen gilt je Bedrohung die stärkere Stufe.',
      archNoneNotRelevant:
        'Empfiehlt {r} Bedrohungen zur Bewertung; keine gilt als nicht relevant, die übrigen bleiben optional. Bei mehreren Architekturen gilt je Bedrohung die stärkere Stufe.',
      implies: 'Schließt die Architektur {types} mit ein.',
      raise:
        'Hebt {r} Bedrohungen auf Empfohlen an, auch wenn die Architektur sie anders einstuft.',
      raiseOne:
        'Hebt eine Bedrohung auf Empfohlen an, auch wenn die Architektur sie anders einstuft.',
      none: 'Ändert die Empfehlung der Bedrohungen nicht.',
      higher:
        'Bei {k} Bedrohungen steigt zusätzlich die mögliche Schwere; wählen Sie den Schutzbedarf entsprechend.',
      higherOne:
        'Bei einer Bedrohung steigt zusätzlich die mögliche Schwere; wählen Sie den Schutzbedarf entsprechend.',
      groups: 'Vor allem betroffen: {groups}.',
      phase:
        'Die Bereitstellungsphase beschreibt den aktuellen Einsatzstand Ihres Systems. Sie geht in Exporte und Berichte ein, filtert aber keine Bedrohungen. Die Phasen im Bedrohungskatalog (Lieferkette, Entwicklung, Produktion) beschreiben dagegen, wo eine Bedrohung entsteht, und gelten unabhängig vom Einsatzstand.',
    },
    phaseFilter:
      'Die Phase beschreibt, wo eine Bedrohung entsteht: in der Lieferkette, in der Entwicklung oder in der Produktion. Sie gilt unabhängig von der Bereitstellungsphase im Systemprofil; diese filtert keine Bedrohungen.',
    options: {
      'arch.classicMl': {
        excludes:
          'Systeme, die freie Texte, Bilder oder Audio erzeugen, und Modelle, die Bilder, Videos oder Sprache auswerten (dafür gibt es eigene Architekturen). Feste Regelwerke, die ausschließlich Menschen festgelegt haben, sind in der Regel kein KI-System.',
        legal:
          'Ob ein KI-System im Sinne von Art. 3 Nr. 1 KI-VO vorliegt, hängt davon ab, ob das System aus Eingaben ableitet, wie es Ergebnisse erzeugt (Erwägungsgrund 12).',
      },
      'arch.perception': {
        excludes:
          'Reines Speichern oder Anzeigen von Bildern und Aufnahmen ohne Auswertung; Modelle, die Bilder, Videos oder Audio erzeugen (generatives Modell).',
        legal:
          'Werden Personen biometrisch identifiziert oder kategorisiert oder Emotionen erkannt, wählen Sie zusätzlich den passenden Zweck; dafür gelten eigene Verbote und Pflichten (Art. 5 und Anhang III Nr. 1 KI-VO).',
      },
      'arch.llmApp': {
        excludes:
          'Assistenten mit eigener Wissensbasis (RAG), Systeme, die Werkzeuge aufrufen oder in anderen Systemen handeln (Agent), und KI-Funktionen, die ein Softwareanbieter fertig in sein Produkt eingebaut hat (eingebettete KI).',
      },
      'arch.rag': {
        excludes:
          'Reine Volltextsuche ohne Sprachmodell; Assistenten, die über das Abrufen hinaus selbstständig Aktionen ausführen (KI-Agent mit Werkzeugen).',
      },
      'arch.embeddedCopilot': {
        excludes:
          'Anwendungen, die Ihre Organisation selbst auf einem Modell eines Drittanbieters baut oder betreibt (LLM-Anwendung, RAG oder Agent).',
        legal:
          'Wer eine solche Funktion nur aktiviert und nutzt, ist in der Regel Betreiber im Sinne von Art. 3 Nr. 4 KI-VO.',
      },
      'arch.toolAgent': {
        excludes:
          'Assistenten, die nur Texte vorschlagen und jede Handlung einem Menschen überlassen; fest programmierte Automatisierung ohne Sprachmodell.',
      },
      'arch.multiAgent': {
        excludes: 'Ein einzelner Agent, der mehrere Werkzeuge nutzt (KI-Agent mit Werkzeugen).',
      },
      'arch.codingAgent': {
        excludes:
          'Allgemeine Chat-Assistenten, die gelegentlich Code erklären, ohne Zugriff auf Repositories, Terminals oder Build-Pipelines.',
      },
      'arch.computerUseAgent': {
        excludes:
          'Agenten, die nur über definierte Schnittstellen arbeiten (KI-Agent mit Werkzeugen); klassische Testautomatisierung ohne KI.',
      },
      'arch.genMedia': {
        excludes:
          'Reine Textgenerierung (LLM-Anwendung); Bildbearbeitung ohne generatives Modell, etwa Zuschneiden oder Farbkorrektur.',
        legal:
          'Für synthetische Inhalte und Deepfakes gelten Transparenzpflichten nach Art. 50 Abs. 2 und 4 KI-VO.',
      },
      'arch.modelTraining': {
        excludes:
          'Die Nutzung eines fertigen Modells über eine Schnittstelle, auch mit Prompt-Vorlagen oder einer Wissensbasis, ohne die Modellgewichte zu verändern.',
        legal:
          'Wer ein Modell mit allgemeinem Verwendungszweck in Verkehr bringt, hat Pflichten nach Art. 53 KI-VO, bei systemischem Risiko zusätzlich nach Art. 55. Personenbezogene Trainingsdaten brauchen eine Rechtsgrundlage nach Art. 6 DSGVO.',
      },
      'arch.edgeProduct': {
        excludes:
          'KI, die ausschließlich als Dienst in der Cloud läuft und nicht in ein physisches Produkt eingebunden ist.',
        legal:
          'Ist die KI Sicherheitsbauteil eines Produkts, das unter die Harmonisierungsvorschriften in Anhang I fällt, kann sie nach Art. 6 Abs. 1 KI-VO als hochriskant gelten.',
      },
      'arch.other': {
        excludes:
          'Systeme, die zu einer der übrigen Architekturen passen; wählen Sie dann diese, damit die Empfehlung genauer wird.',
      },
      'purpose.directInteraction': {
        examples:
          'Kundenservice-Chatbot, Sprachassistent am Telefon, Beratungsavatar auf einer Website.',
        excludes:
          'Systeme, die nur im Hintergrund arbeiten und deren Ergebnis ein Mensch prüft und weitergibt, etwa Antwortvorschläge für Sachbearbeitende.',
        legal:
          'Anbieter müssen nach Art. 50 Abs. 1 KI-VO dafür sorgen, dass Menschen erfahren, dass sie mit einem KI-System interagieren, sofern das nicht offensichtlich ist.',
      },
      'purpose.contentGeneration': {
        examples:
          'Automatisch erzeugte Produkttexte, Marketingbilder, synthetische Stimmen in Erklärvideos, KI-erstellte Nachrichtenzusammenfassungen.',
        excludes:
          'Hilfsfunktionen für die übliche Bearbeitung, etwa Rechtschreibkorrektur, die den Inhalt nicht wesentlich verändern; rein interne Entwürfe, die nicht weitergegeben werden.',
        legal:
          'Anbieter müssen synthetische Inhalte nach Art. 50 Abs. 2 KI-VO maschinenlesbar kennzeichnen; Betreiber müssen Deepfakes nach Art. 50 Abs. 4 offenlegen.',
      },
      'purpose.decisionSupport': {
        examples:
          'Vorauswahl von Bewerbungen, Bonitätsscore für Kreditanträge, Priorisierung von Leistungsanträgen, Leistungsbewertung von Beschäftigten.',
        excludes:
          'Entscheidungen über Sachen, Prozesse oder Maschinen ohne Bezug zu einzelnen Personen; Auswertungen, die nur zusammengefasst und anonymisiert vorliegen.',
        legal:
          'Bereiche wie Beschäftigung, Bildung, Kreditwürdigkeit oder öffentliche Leistungen nennt Anhang III KI-VO als hochriskant. Ausschließlich automatisierte Entscheidungen mit rechtlicher oder ähnlich erheblicher Wirkung sind nach Art. 22 DSGVO nur eingeschränkt zulässig.',
      },
      'purpose.recommendation': {
        examples:
          'Produktempfehlungen im Onlineshop, personalisierter Newsfeed, Ranking von Suchergebnissen, Kursvorschläge auf einer Lernplattform.',
        excludes:
          'Eine feste Sortierung für alle, etwa nach Datum oder Preis, ohne Profil der einzelnen Person. Das Ranking von Bewerbenden oder Antragstellenden fällt unter Entscheidungen oder Bewertungen über Personen.',
        legal:
          'Personalisierung beruht oft auf Profiling im Sinne von Art. 4 Nr. 4 DSGVO; dafür gelten unter anderem Informationspflichten und das Widerspruchsrecht (Art. 13, 14 und 21 DSGVO).',
      },
      'purpose.biometricId': {
        examples:
          'Gesichtserkennung mit Abgleich gegen eine Personendatenbank, Sprechererkennung im Callcenter, Zuordnung von Personen zu Alters- oder Geschlechtsgruppen anhand von Kamerabildern.',
        excludes:
          'Biometrische Verifizierung, die nur bestätigt, dass eine Person die ist, die sie zu sein vorgibt, etwa das Entsperren eines Smartphones per Gesicht; das Erkennen von Personen ohne Rückschluss auf Identität oder Merkmale, etwa eine Personenzählung. Auch dabei können die Regeln der DSGVO für biometrische Daten gelten.',
        legal:
          'Bestimmte Formen sind nach Art. 5 Abs. 1 Buchst. g und h KI-VO verboten, etwa eine Kategorisierung, die auf politische Einstellung, religiöse Überzeugung oder sexuelle Ausrichtung schließen lässt; viele weitere Fälle sind nach Anhang III Nr. 1 hochriskant. Biometrische Daten zur eindeutigen Identifizierung sind besondere Kategorien nach Art. 9 DSGVO.',
      },
      'purpose.emotionRecognition': {
        examples:
          'Stimmungsanalyse der Stimme im Callcenter, Aufmerksamkeitsmessung per Kamera, Auswertung der Mimik in Werbestudien.',
        excludes:
          'Das Erkennen körperlicher Zustände wie Müdigkeit oder Schmerz, etwa zur Unfallvermeidung; die Stimmungsanalyse geschriebener Texte ohne biometrische Daten; das bloße Erkennen offensichtlicher Gesichtsausdrücke ohne Rückschluss auf Gefühle.',
        legal:
          'Am Arbeitsplatz und in Bildungseinrichtungen ist Emotionserkennung nach Art. 5 Abs. 1 Buchst. f KI-VO verboten, außer aus medizinischen oder Sicherheitsgründen. Andere Einsätze sind nach Anhang III Nr. 1 hochriskant; Betreiber müssen die betroffenen Personen nach Art. 50 Abs. 3 informieren.',
      },
      'purpose.safetyFunction': {
        examples:
          'Kollisionsvermeidung in Fahrzeugen oder Maschinen, Überwachung von Strom-, Gas- oder Wassernetzen, Diagnosefunktion in einem Medizinprodukt, Steuerung von Verkehrsleitsystemen.',
        excludes:
          'Komfort- oder Effizienzfunktionen, deren Ausfall niemanden gefährdet, etwa eine Wartungsprognose als reine Planungshilfe.',
        legal:
          'Als Sicherheitsbauteil eines Produkts nach Anhang I kann das System nach Art. 6 Abs. 1 KI-VO hochriskant sein; Sicherheitsbauteile in kritischer digitaler Infrastruktur, im Straßenverkehr und in der Wasser-, Gas-, Wärme- und Stromversorgung nennt Anhang III Nr. 2.',
      },
      'purpose.processAutomation': {
        examples:
          'Klassifizierung eingehender Rechnungen, Zusammenfassung technischer Protokolle, Optimierung von Lagerbeständen, Weiterleitung von Tickets nach Thema.',
        excludes:
          'Automatisierung, die Personen bewertet, auswählt oder über sie entscheidet, etwa die Verteilung von Aufgaben nach der Leistung von Beschäftigten; wählen Sie dann Entscheidungen oder Bewertungen über Personen.',
      },
      'users.employees': {
        examples:
          'Sachbearbeitende mit einem internen Assistenten, Vertrieb mit einer Textvorschlagsfunktion.',
        excludes:
          'Beschäftigte, die vom System bewertet oder gesteuert werden, ohne es zu bedienen (Betroffene Beschäftigte); Fachleute, die damit fachliche Entscheidungen treffen (Fachexpertinnen und Fachexperten).',
      },
      'users.specialists': {
        examples:
          'Ärztin mit Diagnoseunterstützung, Jurist mit Vertragsanalyse, Sachbearbeitung mit Antragsprüfung.',
        excludes: 'Allgemeine Büroarbeit ohne fachliche Entscheidung (Beschäftigte).',
        legal:
          'Bei Hochrisiko-Systemen müssen Betreiber die menschliche Aufsicht Personen mit der nötigen Kompetenz übertragen (Art. 26 Abs. 2 KI-VO).',
      },
      'users.developers': {
        examples:
          'Entwicklungsteam mit Coding-Assistent, Administration, die Prompts, Modelle und Berechtigungen konfiguriert.',
        excludes: 'Fachliche Nutzende, die das System nur bedienen.',
      },
      'users.businessPartners': {
        examples:
          'Händlerportal mit KI-Beratung, Lieferantenschnittstelle mit automatischer Auftragsprüfung.',
        excludes:
          'Verbraucherinnen und Verbraucher (Kundinnen, Kunden und registrierte Öffentlichkeit).',
      },
      'users.customersPublic': {
        examples: 'Kundenkonto mit Chat-Assistent, Bürgerportal mit Antragshilfe.',
        excludes: 'Nutzung ohne Anmeldung durch beliebige Personen (Anonyme Öffentlichkeit).',
      },
      'users.anonymousPublic': {
        examples: 'Öffentlicher Chatbot auf der Website, frei zugängliche Bildgenerierung.',
        excludes:
          'Nutzung nur nach Anmeldung oder Identifizierung (Kundinnen, Kunden und registrierte Öffentlichkeit).',
      },
      'users.minors': {
        examples:
          'Lernplattform für Schulen, Spiele- oder Forenfunktionen, die auch Jugendliche erreichen.',
        excludes:
          'Angebote, die Minderjährige wirksam ausschließen, etwa durch eine verlässliche Altersprüfung.',
        legal:
          'Das Risikomanagement für Hochrisiko-Systeme berücksichtigt nachteilige Auswirkungen auf Personen unter 18 Jahren (Art. 9 Abs. 9 KI-VO); für die Einwilligung von Kindern stellt Art. 8 DSGVO eigene Anforderungen.',
      },
      'users.vulnerable': {
        examples:
          'Gesundheitsapp für chronisch Kranke, Schuldnerberatung, Krisentelefon mit KI-Unterstützung.',
        excludes: 'Nutzergruppen ohne besonderen Schutzbedarf.',
        legal:
          'Art. 5 Abs. 1 Buchst. b KI-VO verbietet, eine Vulnerabilität oder Schutzbedürftigkeit aufgrund des Alters, einer Behinderung oder einer bestimmten sozialen oder wirtschaftlichen Situation mit dem Ziel oder der Wirkung auszunutzen, das Verhalten der Person wesentlich zu verändern, wenn ihr oder anderen dadurch erheblicher Schaden entsteht oder mit hinreichender Wahrscheinlichkeit entstehen wird.',
      },
      'users.machineClients': {
        examples:
          'Schnittstelle für ein Batch-Scoring, Modellendpunkt, den Agenten anderer Anbieter aufrufen.',
        excludes:
          'Systeme, bei denen am Ende ein Mensch über eine Oberfläche mitwirkt; wählen Sie dann zusätzlich diese Nutzergruppe.',
      },
      'users.affectedDecisionSubjects': {
        examples:
          'Bewerbende in einer automatischen Vorauswahl, Antragstellende in einer Kreditprüfung.',
        excludes: 'Personen, die das System selbst bedienen.',
        legal:
          'Bei ausschließlich automatisierten Entscheidungen haben Betroffene Rechte nach Art. 22 DSGVO; bei bestimmten Hochrisiko-Systemen besteht ein Recht auf Erläuterung nach Art. 86 KI-VO.',
      },
      'users.affectedWorkers': {
        examples:
          'Schichtvergabe nach individueller Leistung, Leistungsauswertung im Lager, Auswahl für Beförderungen.',
        excludes: 'Beschäftigte, die das System nur als Werkzeug nutzen (Beschäftigte).',
        legal:
          'Anhang III Nr. 4 KI-VO nennt Systeme zur Auswahl von Bewerbenden, für Entscheidungen über Arbeitsbedingungen, Beförderung und Kündigung, zur Zuweisung von Aufgaben aufgrund des individuellen Verhaltens oder persönlicher Merkmale oder Eigenschaften sowie zur Beobachtung und Bewertung von Leistung und Verhalten; Betreiber informieren Beschäftigte und ihre Vertretungen vor dem Einsatz (Art. 26 Abs. 7).',
      },
      'users.bystanders': {
        examples:
          'Passanten im Bild einer Kamera mit Objekterkennung, Kundschaft im Laden bei einer Sprachaufzeichnung.',
        excludes:
          'Personen, die das System selbst nutzen und der Erfassung bewusst ausgesetzt sind.',
      },
      'users.depictedPersons': {
        examples:
          'Avatar nach einem realen Vorbild, synthetische Stimme einer Sprecherin, veränderte Fotos von Beschäftigten.',
        excludes: 'Frei erfundene Figuren ohne Bezug zu einer realen Person.',
        legal:
          'Deepfakes müssen nach Art. 50 Abs. 4 KI-VO offengelegt werden; Bild und Stimme einer erkennbaren Person sind personenbezogene Daten.',
      },
      'users.dataSubjectsTraining': {
        examples:
          'Kundendaten in einem Trainingsdatensatz, Personalakten in einer Wissensbasis, gespeicherte Chatverläufe.',
        excludes: 'Vollständig anonymisierte Daten, in denen niemand mehr bestimmbar ist.',
        legal:
          'Die Verarbeitung personenbezogener Daten braucht eine Rechtsgrundlage nach Art. 6 DSGVO; Betroffene haben unter anderem Auskunfts- und Löschrechte (Art. 15 und 17 DSGVO).',
      },
      'roles.provider': {
        examples:
          'Softwarehaus, das ein KI-Produkt unter eigener Marke anbietet; Organisation, die ein selbst entwickeltes System unter eigenem Namen in Betrieb nimmt, auch nur intern.',
        excludes: 'Die bloße Nutzung eines fremden Systems ohne wesentliche Änderung (Betreiber).',
        legal:
          'Begriff nach Art. 3 Nr. 3 KI-VO. Wer ein Hochrisiko-System wesentlich verändert oder unter eigenem Namen anbietet, kann nach Art. 25 Abs. 1 selbst als Anbieter gelten.',
      },
      'roles.deployer': {
        examples:
          'Bank, die ein zugekauftes Scoring-System einsetzt; Behörde, die den Chatbot eines Dienstleisters nutzt.',
        excludes: 'Rein persönliche, nicht berufliche Nutzung.',
        legal: 'Begriff nach Art. 3 Nr. 4 KI-VO; Pflichten bei Hochrisiko-Systemen nach Art. 26.',
      },
      'roles.importer': {
        examples:
          'Europäische Vertriebsgesellschaft, die das System eines Herstellers aus einem Drittland erstmals in der EU anbietet.',
        excludes:
          'Anbieter mit Sitz in der EU; Händler, die ein bereits eingeführtes System weiterverkaufen.',
        legal: 'Begriff nach Art. 3 Nr. 6 KI-VO; Pflichten bei Hochrisiko-Systemen nach Art. 23.',
      },
      'roles.distributor': {
        examples: 'Systemhaus oder Reseller, das ein fertiges KI-System weiterverkauft.',
        excludes:
          'Wer das System unter eigenem Namen anbietet oder wesentlich verändert; das ist ein Anbieter.',
        legal: 'Begriff nach Art. 3 Nr. 7 KI-VO; Pflichten bei Hochrisiko-Systemen nach Art. 24.',
      },
      'roles.productManufacturer': {
        examples:
          'Maschinenbauer mit KI-gestützter Schutzfunktion, Hersteller eines Medizinprodukts mit KI-Diagnose.',
        excludes: 'Produkte, deren KI keine Sicherheitsfunktion erfüllt.',
        legal:
          'Ist das Hochrisiko-KI-System Sicherheitsbauteil eines Produkts nach Anhang I Abschnitt A, gilt der Produkthersteller als dessen Anbieter, wenn es unter seinem Namen oder seiner Handelsmarke zusammen mit dem Produkt in Verkehr gebracht oder nach dem Inverkehrbringen des Produkts in Betrieb genommen wird (Art. 25 Abs. 3 KI-VO). Für Produkte nach Abschnitt B, etwa Maschinen und Fahrzeuge, gilt diese Regel nicht (Art. 2 Abs. 2).',
      },
      'roles.gpaiProvider': {
        examples:
          'Unternehmen, das ein eigenes Basismodell oder großes Sprachmodell anderen zur Integration bereitstellt.',
        excludes:
          'Die Nutzung oder Integration eines fremden Basismodells in eine eigene Anwendung; eine Feinabstimmung kann im Einzelfall eigene Anbieterpflichten auslösen.',
        legal:
          'Begriff des KI-Modells mit allgemeinem Verwendungszweck nach Art. 3 Nr. 63 KI-VO; Pflichten nach Art. 53, bei systemischem Risiko zusätzlich nach Art. 55.',
      },
      'phase.planning': {
        examples: 'Machbarkeitsstudie, Anforderungsanalyse, Ausschreibung.',
      },
      'phase.development': {
        examples:
          'Training, Integration, Konfiguration eines zugekauften Systems, Tests vor dem Einsatz.',
      },
      'phase.pilot': {
        examples: 'Erprobung mit einer Testgruppe, Probebetrieb in einer Abteilung.',
      },
      'phase.production': {
        examples: 'Regulärer Einsatz für alle vorgesehenen Nutzenden.',
      },
    },
  },
  en: {
    labels: {
      examples: 'Examples',
      excludes: 'Not meant',
      legal: 'Legal reference',
      effect: 'Effect in the application',
      disclaimer:
        'The references are for orientation and do not replace a legal review of the individual case.',
    },
    effect: {
      arch: 'Recommends {r} threats for assessment; {n} count as not relevant, the rest stay optional. With several architectures the stronger level applies per threat.',
      archNoneNotRelevant:
        'Recommends {r} threats for assessment; none counts as not relevant, the rest stay optional. With several architectures the stronger level applies per threat.',
      implies: 'Includes the architecture {types}.',
      raise: 'Raises {r} threats to recommended, even if the architecture rates them differently.',
      raiseOne: 'Raises one threat to recommended, even if the architecture rates it differently.',
      none: 'Does not change the recommendation of threats.',
      higher:
        'For {k} threats the possible severity also increases; choose the protection need accordingly.',
      higherOne:
        'For one threat the possible severity also increases; choose the protection need accordingly.',
      groups: 'Mainly concerned: {groups}.',
      phase:
        'The deployment phase describes the current stage of your system. It goes into exports and reports but does not filter threats. The phases in the threat catalog (supply chain, development, production) instead describe where a threat arises and apply regardless of the deployment stage.',
    },
    phaseFilter:
      'The phase describes where a threat arises: in the supply chain, in development or in production. It applies regardless of the deployment phase in the system profile, which does not filter threats.',
    options: {
      'arch.classicMl': {
        excludes:
          'Systems that generate free text, images or audio, and models that analyse images, video or speech (they have architectures of their own). Fixed rule sets defined solely by people are usually not an AI system.',
        legal:
          'Whether an AI system within the meaning of Art. 3(1) AI Act exists depends on whether the system infers from its input how to generate outputs (recital 12).',
      },
      'arch.perception': {
        excludes:
          'Merely storing or displaying images and recordings without analysis; models that generate images, video or audio (generative model).',
        legal:
          'If people are biometrically identified or categorised or emotions are recognised, also select the matching purpose; specific prohibitions and obligations apply (Art. 5 and Annex III point 1 AI Act).',
      },
      'arch.llmApp': {
        excludes:
          'Assistants with their own knowledge base (RAG), systems that call tools or act in other systems (agent), and AI features a software vendor has built into its product (embedded AI).',
      },
      'arch.rag': {
        excludes:
          'Plain full-text search without a language model; assistants that carry out actions on their own beyond retrieval (AI agent with tools).',
      },
      'arch.embeddedCopilot': {
        excludes:
          'Applications your organisation builds or runs itself on a third-party model (LLM application, RAG or agent).',
        legal:
          'Whoever only enables and uses such a feature is usually a deployer within the meaning of Art. 3(4) AI Act.',
      },
      'arch.toolAgent': {
        excludes:
          'Assistants that only suggest text and leave every action to a person; hard-coded automation without a language model.',
      },
      'arch.multiAgent': {
        excludes: 'A single agent that uses several tools (AI agent with tools).',
      },
      'arch.codingAgent': {
        excludes:
          'General chat assistants that occasionally explain code without access to repositories, terminals or build pipelines.',
      },
      'arch.computerUseAgent': {
        excludes:
          'Agents that work only through defined interfaces (AI agent with tools); classic test automation without AI.',
      },
      'arch.genMedia': {
        excludes:
          'Text generation only (LLM application); image editing without a generative model, such as cropping or colour correction.',
        legal:
          'Transparency obligations under Art. 50(2) and (4) AI Act apply to synthetic content and deep fakes.',
      },
      'arch.modelTraining': {
        excludes:
          'Using a finished model through an API, also with prompt templates or a knowledge base, without changing the model weights.',
        legal:
          'Whoever places a general-purpose AI model on the market has obligations under Art. 53 AI Act, with systemic risk additionally under Art. 55. Personal training data need a legal basis under Art. 6 GDPR.',
      },
      'arch.edgeProduct': {
        excludes: 'AI that runs only as a cloud service and is not built into a physical product.',
        legal:
          'If the AI is a safety component of a product covered by the harmonisation legislation in Annex I, it can count as high-risk under Art. 6(1) AI Act.',
      },
      'arch.other': {
        excludes:
          'Systems that fit one of the other architectures; select that one so the recommendation becomes more precise.',
      },
      'purpose.directInteraction': {
        examples:
          'Customer service chatbot, voice assistant on the phone, advisory avatar on a website.',
        excludes:
          'Systems that work only in the background, whose output a person reviews and passes on, such as reply suggestions for case workers.',
        legal:
          'Under Art. 50(1) AI Act providers ensure that people are informed that they are interacting with an AI system, unless this is obvious.',
      },
      'purpose.contentGeneration': {
        examples:
          'Automatically generated product texts, marketing images, synthetic voices in explainer videos, AI-written news summaries.',
        excludes:
          'Assistive functions for standard editing, such as spell checking, that do not substantially alter the content; purely internal drafts that are not passed on.',
        legal:
          'Providers mark synthetic content in a machine-readable format under Art. 50(2) AI Act; deployers disclose deep fakes under Art. 50(4).',
      },
      'purpose.decisionSupport': {
        examples:
          'Screening of job applications, credit score for loan applications, prioritisation of benefit claims, performance evaluation of employees.',
        excludes:
          'Decisions about objects, processes or machines without reference to individual persons; analyses that exist only in aggregated, anonymised form.',
        legal:
          'Annex III AI Act lists areas such as employment, education, creditworthiness or public benefits as high-risk. Decisions based solely on automated processing with legal or similarly significant effects are only permitted within limits under Art. 22 GDPR.',
      },
      'purpose.recommendation': {
        examples:
          'Product recommendations in an online shop, personalised news feed, ranking of search results, course suggestions on a learning platform.',
        excludes:
          'A fixed order for everyone, such as by date or price, without a profile of the individual. Ranking applicants or claimants falls under decisions or assessments about people.',
        legal:
          'Personalisation often relies on profiling within the meaning of Art. 4(4) GDPR; information duties and the right to object apply, among others (Art. 13, 14 and 21 GDPR).',
      },
      'purpose.biometricId': {
        examples:
          'Face recognition matched against a database of persons, speaker recognition in a call centre, assigning people to age or gender groups from camera images.',
        excludes:
          'Biometric verification that only confirms a person is who they claim to be, such as unlocking a smartphone by face; detecting people without inferring identity or characteristics, such as people counting. The GDPR rules for biometric data can still apply.',
        legal:
          'Certain forms are prohibited under Art. 5(1)(g) and (h) AI Act, such as categorisation that infers political opinions, religious beliefs or sexual orientation; many further cases are high-risk under Annex III point 1. Biometric data for uniquely identifying a person are special categories under Art. 9 GDPR.',
      },
      'purpose.emotionRecognition': {
        examples:
          'Mood analysis of voices in a call centre, attention measurement by camera, analysis of facial expressions in advertising studies.',
        excludes:
          'Detecting physical states such as fatigue or pain, for example to prevent accidents; sentiment analysis of written text without biometric data; merely detecting readily apparent facial expressions without inferring emotions.',
        legal:
          'Emotion recognition in the workplace and in education institutions is prohibited under Art. 5(1)(f) AI Act, except for medical or safety reasons. Other uses are high-risk under Annex III point 1; deployers inform the persons exposed under Art. 50(3).',
      },
      'purpose.safetyFunction': {
        examples:
          'Collision avoidance in vehicles or machinery, monitoring of power, gas or water networks, a diagnostic function in a medical device, control of traffic management systems.',
        excludes:
          'Comfort or efficiency functions whose failure endangers no one, such as a maintenance forecast used only for planning.',
        legal:
          'As a safety component of a product under Annex I the system can be high-risk under Art. 6(1) AI Act; Annex III point 2 names safety components in critical digital infrastructure, road traffic and the supply of water, gas, heating and electricity.',
      },
      'purpose.processAutomation': {
        examples:
          'Classifying incoming invoices, summarising technical logs, optimising stock levels, routing tickets by topic.',
        excludes:
          'Automation that evaluates, selects or decides about people, such as assigning tasks by employee performance; select decisions or assessments about people instead.',
      },
      'users.employees': {
        examples:
          'Case workers with an internal assistant, sales staff with a text suggestion feature.',
        excludes:
          'Employees who are evaluated or managed by the system without operating it (affected workers); professionals who make professional decisions with it (domain experts).',
      },
      'users.specialists': {
        examples:
          'Physician with diagnostic support, lawyer with contract analysis, case handling with application review.',
        excludes: 'General office work without professional decisions (employees).',
        legal:
          'For high-risk systems deployers assign human oversight to persons with the necessary competence (Art. 26(2) AI Act).',
      },
      'users.developers': {
        examples:
          'Development team with a coding assistant, administrators who configure prompts, models and permissions.',
        excludes: 'Business users who only operate the system.',
      },
      'users.businessPartners': {
        examples: 'Reseller portal with AI advice, supplier interface with automatic order checks.',
        excludes: 'Consumers (customers and registered public).',
      },
      'users.customersPublic': {
        examples: 'Customer account with a chat assistant, citizen portal with application help.',
        excludes: 'Use by anyone without signing in (anonymous public).',
      },
      'users.anonymousPublic': {
        examples: 'Public chatbot on a website, freely accessible image generation.',
        excludes: 'Use only after sign-in or identification (customers and registered public).',
      },
      'users.minors': {
        examples:
          'Learning platform for schools, game or forum features that also reach adolescents.',
        excludes:
          'Services that effectively exclude minors, for example through reliable age verification.',
        legal:
          'Risk management for high-risk systems considers adverse impacts on persons under 18 (Art. 9(9) AI Act); Art. 8 GDPR sets specific conditions for the consent of children.',
      },
      'users.vulnerable': {
        examples:
          'Health app for the chronically ill, debt counselling, crisis line with AI support.',
        excludes: 'User groups without a particular need for protection.',
        legal:
          'Art. 5(1)(b) AI Act prohibits exploiting a vulnerability due to age, disability or a specific social or economic situation with the objective, or the effect, of materially distorting the person’s behaviour in a manner that causes or is reasonably likely to cause them or others significant harm.',
      },
      'users.machineClients': {
        examples: 'API for batch scoring, model endpoint called by agents of other providers.',
        excludes:
          'Systems where a person takes part through an interface in the end; then also select that user group.',
      },
      'users.affectedDecisionSubjects': {
        examples: 'Applicants in automated screening, applicants in a credit check.',
        excludes: 'Persons who operate the system themselves.',
        legal:
          'For decisions based solely on automated processing, affected persons have rights under Art. 22 GDPR; for certain high-risk systems there is a right to explanation under Art. 86 AI Act.',
      },
      'users.affectedWorkers': {
        examples:
          'Shift allocation based on individual performance, performance tracking in a warehouse, selection for promotions.',
        excludes: 'Employees who only use the system as a tool (employees).',
        legal:
          'Annex III point 4 AI Act names systems for selecting applicants, for decisions affecting terms of work-related relationships, promotion and termination, for the allocation of tasks based on individual behaviour or personal traits or characteristics, and for monitoring and evaluating performance and behaviour; deployers inform workers and their representatives before use (Art. 26(7)).',
      },
      'users.bystanders': {
        examples:
          'Passers-by in the view of a camera with object detection, shoppers during a voice recording in a store.',
        excludes: 'Persons who use the system themselves and are knowingly captured.',
      },
      'users.depictedPersons': {
        examples:
          'Avatar modelled on a real person, synthetic voice of a speaker, altered photos of employees.',
        excludes: 'Entirely fictional characters without reference to a real person.',
        legal:
          'Deep fakes must be disclosed under Art. 50(4) AI Act; the image and voice of an identifiable person are personal data.',
      },
      'users.dataSubjectsTraining': {
        examples:
          'Customer data in a training data set, personnel files in a knowledge base, stored chat histories.',
        excludes: 'Fully anonymised data in which no one is identifiable any more.',
        legal:
          'Processing personal data needs a legal basis under Art. 6 GDPR; data subjects have rights of access and erasure, among others (Art. 15 and 17 GDPR).',
      },
      'roles.provider': {
        examples:
          'Software company offering an AI product under its own brand; organisation that puts a system it developed into service under its own name, even only internally.',
        excludes: 'Merely using a third-party system without substantial modification (deployer).',
        legal:
          'Term under Art. 3(3) AI Act. Whoever substantially modifies a high-risk system or offers it under its own name can itself count as provider under Art. 25(1).',
      },
      'roles.deployer': {
        examples:
          'Bank using a purchased scoring system; public authority using a service provider’s chatbot.',
        excludes: 'Purely personal, non-professional use.',
        legal: 'Term under Art. 3(4) AI Act; obligations for high-risk systems under Art. 26.',
      },
      'roles.importer': {
        examples:
          'European sales company that first offers the system of a third-country manufacturer in the EU.',
        excludes:
          'Providers established in the EU; distributors that resell a system already placed on the market.',
        legal: 'Term under Art. 3(6) AI Act; obligations for high-risk systems under Art. 23.',
      },
      'roles.distributor': {
        examples: 'System integrator or reseller that resells a finished AI system.',
        excludes:
          'Whoever offers the system under its own name or substantially modifies it; that is a provider.',
        legal: 'Term under Art. 3(7) AI Act; obligations for high-risk systems under Art. 24.',
      },
      'roles.productManufacturer': {
        examples:
          'Machine builder with an AI-based protective function, manufacturer of a medical device with AI diagnostics.',
        excludes: 'Products whose AI fulfils no safety function.',
        legal:
          'Where the high-risk AI system is a safety component of a product covered by Annex I, Section A, the product manufacturer is considered its provider if it is placed on the market together with the product, or put into service after the product has been placed on the market, under the manufacturer’s name or trademark (Art. 25(3) AI Act). This rule does not apply to products covered by Section B, such as machinery and vehicles (Art. 2(2)).',
      },
      'roles.gpaiProvider': {
        examples:
          'Company that makes its own foundation model or large language model available to others for integration.',
        excludes:
          'Using or integrating a third-party foundation model in an own application; fine-tuning can trigger provider obligations of its own in individual cases.',
        legal:
          'Term of the general-purpose AI model under Art. 3(63) AI Act; obligations under Art. 53, with systemic risk additionally under Art. 55.',
      },
      'phase.planning': {
        examples: 'Feasibility study, requirements analysis, tender.',
      },
      'phase.development': {
        examples:
          'Training, integration, configuration of a purchased system, tests before deployment.',
      },
      'phase.pilot': {
        examples: 'Trial with a test group, trial operation in one department.',
      },
      'phase.production': {
        examples: 'Regular use for all intended users.',
      },
    },
  },
});
