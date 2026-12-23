/**
 * Canonical locale contract for EU AI Act compliance-evidence metadata.
 *
 * Evidence keys are stable assessment identifiers and therefore remain
 * language-neutral. Labels, placeholders and bundled demo copy are product
 * content and must always be resolved through this module.
 */

const entry = (enLabel, enPlaceholder, deLabel, dePlaceholder) =>
  Object.freeze({
    en: Object.freeze({ label: enLabel, placeholder: enPlaceholder }),
    de: Object.freeze({ label: deLabel, placeholder: dePlaceholder }),
  });

export const EU_AI_ACT_EVIDENCE_COPY = Object.freeze({
  gpaiProviderTrainingSummaryGeneralInformation: entry(
    'GPAI summary general information',
    'Reference the public summary version and record provider/contact details, authorised representative where applicable, every covered model/version, dependencies, placement dates, modalities, broad size ranges, content types, collection dates, languages and other characteristics…',
    'Allgemeine Angaben der GPAI-Zusammenfassung',
    'Verweisen Sie auf die öffentliche Fassung der Zusammenfassung und dokumentieren Sie Anbieter- und Kontaktdaten, gegebenenfalls den Bevollmächtigten, sämtliche erfassten Modelle und Versionen, Abhängigkeiten, Daten des Inverkehrbringens, Modalitäten, Größenordnungen, Inhaltstypen, Erhebungszeiträume, Sprachen und weitere Merkmale…',
  ),
  gpaiProviderTrainingSummaryDataSources: entry(
    'GPAI summary data-source inventory',
    'Reference main public, licensed and private datasets; crawlers, purpose/behaviour, periods, content/source narrative and relevant domains; user data; synthetic/distillation models; and all other sources…',
    'Datenquelleninventar der GPAI-Zusammenfassung',
    'Verweisen Sie auf die wichtigsten öffentlichen, lizenzierten und privaten Datensätze, Crawler einschließlich Zweck, Verhalten und Zeitraum, Beschreibungen von Inhalten, Quellen und relevanten Domains, Nutzerdaten, synthetische Daten oder Destillationsmodelle sowie alle weiteren Quellen…',
  ),
  gpaiProviderTrainingSummaryProcessing: entry(
    'GPAI summary data-processing measures',
    'Reference measures and protocols for identifying and respecting TDM rights reservations and the measures used to avoid or remove illegal content from training data…',
    'Datenverarbeitungsmaßnahmen der GPAI-Zusammenfassung',
    'Verweisen Sie auf Maßnahmen und Verfahren zur Erkennung und Beachtung von Vorbehalten gegen Text- und Data-Mining sowie auf Maßnahmen zur Vermeidung oder Entfernung rechtswidriger Inhalte aus Trainingsdaten…',
  ),
  gpaiProviderTrainingSummaryPublicationLifecycle: entry(
    'GPAI summary publication and lifecycle evidence',
    'Reference official-website and distribution-channel URLs, publication/placement dates, summary versions and previous-version links, six-month/material update decisions, modified-model links and any pre-2-August-2025 information-gap justification against the 2-August-2027 deadline…',
    'Nachweis zu Veröffentlichung und Lebenszyklus der GPAI-Zusammenfassung',
    'Verweisen Sie auf URLs der offiziellen Website und der Vertriebskanäle, Veröffentlichungs- und Bereitstellungsdaten, Fassungen der Zusammenfassung und Links zu Vorversionen, Entscheidungen über halbjährliche oder wesentliche Aktualisierungen, Verknüpfungen zu geänderten Modellen sowie auf Begründungen für Informationslücken bei Modellen vor dem 2. August 2025 im Hinblick auf die Frist 2. August 2027…',
  ),
  gpaiOpenSourceTrainingSummaryGeneralInformation: entry(
    'Open-source GPAI summary general information',
    'Reference the public summary version and record provider/contact details, authorised representative where applicable, every covered model/version, dependencies, placement dates, modalities, broad size ranges, content types, collection dates, languages and other characteristics…',
    'Allgemeine Angaben der Open-Source-GPAI-Zusammenfassung',
    'Verweisen Sie auf die öffentliche Fassung der Zusammenfassung und dokumentieren Sie Anbieter- und Kontaktdaten, gegebenenfalls den Bevollmächtigten, sämtliche erfassten Modelle und Versionen, Abhängigkeiten, Daten des Inverkehrbringens, Modalitäten, Größenordnungen, Inhaltstypen, Erhebungszeiträume, Sprachen und weitere Merkmale…',
  ),
  gpaiOpenSourceTrainingSummaryDataSources: entry(
    'Open-source GPAI summary data-source inventory',
    'Reference main public, licensed and private datasets; crawlers, purpose/behaviour, periods, content/source narrative and relevant domains; user data; synthetic/distillation models; and all other sources…',
    'Datenquelleninventar der Open-Source-GPAI-Zusammenfassung',
    'Verweisen Sie auf die wichtigsten öffentlichen, lizenzierten und privaten Datensätze, Crawler einschließlich Zweck, Verhalten und Zeitraum, Beschreibungen von Inhalten, Quellen und relevanten Domains, Nutzerdaten, synthetische Daten oder Destillationsmodelle sowie alle weiteren Quellen…',
  ),
  gpaiOpenSourceTrainingSummaryProcessing: entry(
    'Open-source GPAI summary data-processing measures',
    'Reference measures and protocols for identifying and respecting TDM rights reservations and the measures used to avoid or remove illegal content from training data…',
    'Datenverarbeitungsmaßnahmen der Open-Source-GPAI-Zusammenfassung',
    'Verweisen Sie auf Maßnahmen und Verfahren zur Erkennung und Beachtung von Vorbehalten gegen Text- und Data-Mining sowie auf Maßnahmen zur Vermeidung oder Entfernung rechtswidriger Inhalte aus Trainingsdaten…',
  ),
  gpaiOpenSourceTrainingSummaryPublicationLifecycle: entry(
    'Open-source GPAI summary publication and lifecycle evidence',
    'Reference official-website and distribution-channel URLs, publication/placement dates, summary versions and previous-version links, six-month/material update decisions, modified-model links and any pre-2-August-2025 information-gap justification against the 2-August-2027 deadline…',
    'Nachweis zu Veröffentlichung und Lebenszyklus der Open-Source-GPAI-Zusammenfassung',
    'Verweisen Sie auf URLs der offiziellen Website und der Vertriebskanäle, Veröffentlichungs- und Bereitstellungsdaten, Fassungen der Zusammenfassung und Links zu Vorversionen, Entscheidungen über halbjährliche oder wesentliche Aktualisierungen, Verknüpfungen zu geänderten Modellen sowie auf Begründungen für Informationslücken bei Modellen vor dem 2. August 2025 im Hinblick auf die Frist 2. August 2027…',
  ),
  naturalPersonDisclosure: entry(
    'Interaction disclosure evidence',
    'Reference the notice, UI location, first-interaction trigger and retained proof, or cross-reference the approved obviousness or law-enforcement exception analysis…',
    'Nachweis der Interaktionsinformation',
    'Verweisen Sie auf den Hinweis, seine Position in der Benutzeroberfläche, den Auslöser bei der ersten Interaktion und den aufbewahrten Nachweis oder auf die freigegebene Prüfung der Offensichtlichkeits- beziehungsweise Strafverfolgungsausnahme…',
  ),
  naturalPersonClarityAccessibility: entry(
    'Clarity and accessibility evidence',
    'Describe language, accessibility review and distinguishability testing, or cross-reference the approved obviousness or law-enforcement exception analysis…',
    'Nachweis zu Klarheit und Barrierefreiheit',
    'Beschreiben Sie Sprache, Barrierefreiheitsprüfung und Tests zur Unterscheidbarkeit oder verweisen Sie auf die freigegebene Prüfung der Offensichtlichkeits- beziehungsweise Strafverfolgungsausnahme…',
  ),
  naturalPersonLawEnforcementException: entry(
    'Law-enforcement exception basis',
    'Record the deployment/use inventory, specific authorisation, purpose limitation, safeguards, whether the system is available for the public to report a criminal offence, unaffected uses, owner and approval reference, or state “not applicable”…',
    'Grundlage der Strafverfolgungsausnahme',
    'Dokumentieren Sie Einsatz- und Nutzungsinventar, konkrete Ermächtigung, Zweckbegrenzung, Schutzmaßnahmen, ob das System der Öffentlichkeit zur Anzeige einer Straftat zur Verfügung steht, nicht betroffene Nutzungen, verantwortliche Stelle und Freigabereferenz oder vermerken Sie „nicht anwendbar“…',
  ),
  naturalPersonInteractionScope: entry(
    'Direct-interaction scope analysis',
    'Record the interaction design, one-turn or sustained exchange, human audience, direct AI-output path, mediated/human-review path, main interlocutor and any background/M2M exclusions…',
    'Prüfung des Anwendungsbereichs direkter Interaktionen',
    'Dokumentieren Sie Interaktionsgestaltung, einmaligen oder fortlaufenden Austausch, menschliche Zielgruppe, direkten Pfad der KI-Ausgabe, vermittelten beziehungsweise menschlich geprüften Pfad, Hauptansprechperson sowie ausgeschlossene Hintergrund- oder Maschine-zu-Maschine-Verarbeitung…',
  ),
  naturalPersonAgentDisclosure: entry(
    'AI-agent representation disclosure',
    'Reference the agent notice, represented person, architecture-level interaction trigger, instructing-person notices at every key step and every-new-interaction test evidence, or cross-reference the approved exception analysis…',
    'Nachweis zur Offenlegung der KI-Agentenvertretung',
    'Verweisen Sie auf den Agentenhinweis, die vertretene Person, den architekturseitigen Interaktionsauslöser, Hinweise an die anweisende Person bei jedem wesentlichen Schritt, Tests für jede neue Interaktion oder auf die freigegebene Ausnahmeprüfung…',
  ),
  naturalPersonLifecycleDisclosure: entry(
    'Lifecycle and audience disclosure validation',
    'Reference in-context UI/audio evidence, lifecycle ownership, vulnerable-audience and accessibility tests, reminder rules, nature/origin query handling and confusion-trigger tests, or cross-reference the approved exception analysis…',
    'Validierung der Offenlegung über Lebenszyklus und Zielgruppen',
    'Verweisen Sie auf kontextbezogene UI- oder Audionachweise, Lebenszyklusverantwortung, Tests für schutzbedürftige Zielgruppen und Barrierefreiheit, Wiederholungsregeln, die Behandlung von Fragen zur Art oder Herkunft sowie Tests für Auslöser bei erkennbarer Verwirrung oder auf die freigegebene Ausnahmeprüfung…',
  ),
  naturalPersonObviousnessException: entry(
    'Objective-obviousness exception evidence',
    'Reference intended and foreseeable audiences, AI-literacy and vulnerable-group analysis, UI/voice/embodiment and contextual evidence, almost-no-doubt test results and legal approval, or state “not applicable”…',
    'Nachweis der Ausnahme wegen objektiver Offensichtlichkeit',
    'Verweisen Sie auf vorgesehene und vorhersehbare Zielgruppen, Analysen zu KI-Kompetenz und schutzbedürftigen Gruppen, Nachweise zu Benutzeroberfläche, Stimme, Verkörperung und Nutzungskontext, Testergebnisse zum Maßstab „nahezu kein Zweifel“ und die rechtliche Freigabe oder vermerken Sie „nicht anwendbar“…',
  ),
  syntheticTechnicalMarking: entry(
    'Technical marking implementation',
    'Describe the marking technology, insertion point, content scope, version and verification artifact, or cross-reference the approved scope exclusion, statutory exception or guidance-treatment analysis…',
    'Umsetzung der technischen Kennzeichnung',
    'Beschreiben Sie Kennzeichnungstechnologie, Einfügungspunkt, erfasste Inhalte, Version und Prüfartefakt oder verweisen Sie auf die freigegebene Bereichsausnahme, gesetzliche Ausnahme oder Leitlinienprüfung…',
  ),
  syntheticDetectability: entry(
    'Detectability test evidence',
    'Reference detectors, test corpus, success criteria, results, false-positive/negative limits and date, or cross-reference the approved omission analysis…',
    'Nachweis der Erkennbarkeitstests',
    'Verweisen Sie auf Detektoren, Testkorpus, Erfolgskriterien, Ergebnisse, Grenzen für falsch positive und falsch negative Befunde sowie das Prüfdatum oder auf die freigegebene Prüfung eines Kennzeichnungsverzichts…',
  ),
  syntheticRobustnessInteroperability: entry(
    'Effectiveness, interoperability and robustness evidence',
    'Reference interoperability profiles, robustness tests, removal/resizing/transcoding tests and residual limits, or cross-reference the approved omission analysis…',
    'Nachweis zu Wirksamkeit, Interoperabilität und Robustheit',
    'Verweisen Sie auf Interoperabilitätsprofile, Robustheitstests, Tests zu Entfernung, Größenänderung und Transkodierung sowie verbleibende Grenzen oder auf die freigegebene Prüfung eines Kennzeichnungsverzichts…',
  ),
  syntheticContentTypeCoverage: entry(
    'Content-type coverage and limitations',
    'Map audio, image, video and text support, unsupported formats and compensating measures, or cross-reference the approved omission analysis…',
    'Abdeckung und Grenzen nach Inhaltstyp',
    'Ordnen Sie die Unterstützung von Audio, Bild, Video und Text, nicht unterstützte Formate und kompensierende Maßnahmen zu oder verweisen Sie auf die freigegebene Prüfung eines Kennzeichnungsverzichts…',
  ),
  syntheticMarkingException: entry(
    'Marking exception analysis',
    'Record the output-by-output exception, editing or alteration facts, specific law-enforcement authorisation and safeguards where relevant, legal owner and approval reference, or state “not applicable”…',
    'Prüfung der Kennzeichnungsausnahme',
    'Dokumentieren Sie die Ausnahme je Ausgabe, Tatsachen zu Bearbeitung oder Veränderung, gegebenenfalls die konkrete Strafverfolgungsermächtigung und Schutzmaßnahmen, die rechtlich verantwortliche Stelle und die Freigabereferenz oder vermerken Sie „nicht anwendbar“…',
  ),
  syntheticLegacyPlacementDate: entry(
    'Legacy market-placement evidence',
    'Reference the first market-placement evidence, type/model, date and the Article 111(4) decision…',
    'Nachweis des früheren Inverkehrbringens',
    'Verweisen Sie auf den Nachweis des erstmaligen Inverkehrbringens, Typ beziehungsweise Modell, Datum und die Entscheidung nach Artikel 111 Absatz 4…',
  ),
  transparencyCodeSignature: entry(
    'Transparency Code status and signature',
    'Record non-signatory/signatory status, signature date, code version, commitments used and any alternative approach…',
    'Status und Unterzeichnung des Transparenzkodex',
    'Dokumentieren Sie Nichtunterzeichner- beziehungsweise Unterzeichnerstatus, Unterzeichnungsdatum, Kodexfassung, herangezogene Verpflichtungen und gegebenenfalls ein alternatives Vorgehen…',
  ),
  syntheticDisclosureAccessibility: entry(
    'Detection-result timing and accessibility evidence',
    'Reference the verification-access route, human-readable detection result, response timing, clarity/distinguishability and accessibility tests, or cross-reference the approved omission analysis…',
    'Nachweis zu Zeitpunkt und Barrierefreiheit des Erkennungsergebnisses',
    'Verweisen Sie auf den Zugangsweg zur Überprüfung, das menschenlesbare Erkennungsergebnis, Reaktionszeiten sowie Tests zu Klarheit, Unterscheidbarkeit und Barrierefreiheit oder auf die freigegebene Prüfung eines Verzichts…',
  ),
  syntheticOutputScopeInventory: entry(
    'Synthetic-output scope inventory',
    'List all positive and excluded output families, modalities and mixed content, human exposure, final/non-final status, 3D/immersive/digital-twin and agent paths, audio/video components, M2M paths and the documented scope conclusion for each…',
    'Anwendungsbereichsinventar synthetischer Ausgaben',
    'Listen Sie alle einbezogenen und ausgeschlossenen Ausgabefamilien, Modalitäten und gemischten Inhalte, menschliche Exposition, finalen oder nicht finalen Status, 3D-, immersive, Digital-Twin- und Agentenpfade, Audio- und Videokomponenten, Maschine-zu-Maschine-Pfade sowie die dokumentierte Bereichsentscheidung je Fall auf…',
  ),
  syntheticB2bIndustrialTreatment: entry(
    'B2B/industrial treatment analysis',
    'Record technical purpose, predefined internal professional recipients, no-external-sharing/no-external-use design, misuse safeguards and approval…',
    'Prüfung der B2B- beziehungsweise industriellen Behandlung',
    'Dokumentieren Sie technischen Zweck, vorab festgelegte interne Fachadressaten, Gestaltung ohne externe Weitergabe oder Nutzung, Schutz vor Fehlgebrauch und Freigabe…',
  ),
  syntheticEphemeralOutputTreatment: entry(
    'Ephemeral-output treatment analysis',
    'Describe immediate consumption, controls preventing recording/storage/further dissemination, marking feasibility, the AI-generated/manipulated-content notice, timing and retained test evidence…',
    'Prüfung flüchtiger Ausgaben',
    'Beschreiben Sie unmittelbare Nutzung, Kontrollen gegen Aufzeichnung, Speicherung und Weiterverbreitung, technische Machbarkeit der Kennzeichnung, den Hinweis auf KI-Erzeugung oder -Manipulation, dessen Zeitpunkt und aufbewahrte Testnachweise…',
  ),
  syntheticPreApplicationOutputDate: entry(
    'Pre-application output-date evidence',
    'Reference reliable contemporaneous generation/manipulation date evidence, the affected output inventory, system market-placement date and the non-retroactivity decision…',
    'Nachweis des Ausgabedatums vor Anwendbarkeit',
    'Verweisen Sie auf verlässliche zeitnahe Nachweise des Erzeugungs- beziehungsweise Manipulationsdatums, das betroffene Ausgabeinventar, das Datum des Inverkehrbringens des Systems und die Entscheidung zur fehlenden Rückwirkung…',
  ),
  syntheticNonSignatoryAlternativeMeans: entry(
    'Provider non-signatory alternative means',
    'Reference the Section 1 gap analysis, alternative controls, validation results, accountable owner and review date, or cross-reference the approved non-applicability analysis…',
    'Alternative Mittel bei Nichtunterzeichnung durch den Anbieter',
    'Verweisen Sie auf die Lückenanalyse zu Abschnitt 1, alternative Kontrollen, Validierungsergebnisse, die verantwortliche Stelle und das Prüfdatum oder auf die freigegebene Nichtanwendbarkeitsprüfung…',
  ),
  syntheticDetectionAvailability: entry(
    'Detection availability and dependency evidence',
    'Reference the exposed-person detection route, human-readable result examples, availability/interoperability tests, upstream or third-party validation, contractual controls and accountable provider owner…',
    'Nachweis zu Verfügbarkeit und Abhängigkeiten der Erkennung',
    'Verweisen Sie auf den Erkennungsweg für exponierte Personen, Beispiele menschenlesbarer Ergebnisse, Verfügbarkeits- und Interoperabilitätstests, vorgelagerte oder unabhängige Validierung, vertragliche Kontrollen und die verantwortliche Stelle beim Anbieter…',
  ),
  syntheticTechnicalFeasibilityStateOfArt: entry(
    'Technical feasibility and state-of-the-art evidence',
    'Reference modality-specific objective feasibility and technical constraints, a separate implementation-cost/proportionality assessment, acknowledged standards and state of the art, review cadence, decisions and adaptation records, or cross-reference the approved omission analysis…',
    'Nachweis zu technischer Machbarkeit und Stand der Technik',
    'Verweisen Sie auf modalitätsspezifische objektive Machbarkeit und technische Grenzen, eine getrennte Bewertung von Umsetzungskosten und Verhältnismäßigkeit, anerkannte Standards und den Stand der Technik, Prüfrhythmus, Entscheidungen und Anpassungsnachweise oder auf die freigegebene Prüfung eines Verzichts…',
  ),
  syntheticControlledPhysicalProductTreatment: entry(
    'Controlled physical-product marking treatment',
    'Identify the embedded product and instructive output, lower-risk rationale, closed-environment architecture, capture/export/dissemination prevention tests, residual risk and approval…',
    'Kennzeichnungsbehandlung kontrollierter physischer Produkte',
    'Benennen Sie eingebettetes Produkt und instruktive Ausgabe, Begründung des geringeren Risikos, Architektur der geschlossenen Umgebung, Tests zur Verhinderung von Erfassung, Export und Verbreitung, Restrisiko und Freigabe…',
  ),
  syntheticDetectionResultAccess: entry(
    'Synthetic-output detection-result access',
    'Map every output and exposure channel to the detection-access route, verification-request timing, human-readable result, clarity/accessibility tests and availability evidence, or cross-reference the approved omission analysis…',
    'Zugang zu Erkennungsergebnissen synthetischer Ausgaben',
    'Ordnen Sie jede Ausgabe und jeden Expositionskanal dem Zugangsweg zur Erkennung, dem Zeitpunkt einer Prüfanforderung, dem menschenlesbaren Ergebnis sowie Tests zu Klarheit, Barrierefreiheit und Verfügbarkeit zu oder verweisen Sie auf die freigegebene Prüfung eines Verzichts…',
  ),
  syntheticMarkingDetectionDataProtection: entry(
    'Marking and detection data-protection evidence',
    'Reference the applicable data-protection regime, processing inventory and legal basis, privacy-by-design/default measures, minimisation, security/confidentiality tests, creator-identity exclusion and purpose-completion deletion or lawful-retention rules…',
    'Datenschutznachweis für Kennzeichnung und Erkennung',
    'Verweisen Sie auf das anwendbare Datenschutzregime, Verarbeitungsinventar und Rechtsgrundlage, Datenschutz durch Technikgestaltung und datenschutzfreundliche Voreinstellungen, Minimierung, Sicherheits- und Vertraulichkeitstests, Ausschluss der Identifizierung von Urhebern sowie Löschung nach Zweckerfüllung oder rechtmäßige Aufbewahrungsregeln…',
  ),
  emotionBiometricNotice: entry(
    'Exposure notice evidence',
    'Reference the notice, placement, timing, languages and accessibility verification, or cross-reference the approved law-enforcement exception analysis…',
    'Nachweis der Expositionsinformation',
    'Verweisen Sie auf Hinweis, Platzierung, Zeitpunkt, Sprachen und Barrierefreiheitsprüfung oder auf die freigegebene Prüfung der Strafverfolgungsausnahme…',
  ),
  emotionBiometricDataProtection: entry(
    'Data-protection compliance evidence',
    'Reference the applicable GDPR, EUDPR or LED regime, legal basis, DPIA or equivalent assessment, safeguards, additional information notices and the separate lawfulness/prohibition review…',
    'Nachweis der Datenschutzkonformität',
    'Verweisen Sie auf das anwendbare Regime nach DSGVO, EU-DSVO oder Datenschutzrichtlinie für Polizei und Justiz, Rechtsgrundlage, Datenschutz-Folgenabschätzung oder gleichwertige Prüfung, Schutzmaßnahmen, zusätzliche Informationshinweise und die getrennte Rechtmäßigkeits- beziehungsweise Verbotsprüfung…',
  ),
  emotionBiometricExposureCoverage: entry(
    'Emotion/biometric exposure coverage',
    'Map exposed groups, including children where relevant, and both real-time and ex-post operation to the notice controls, or cross-reference the approved law-enforcement exception analysis…',
    'Abdeckung der Emotionserkennungs- beziehungsweise biometrischen Exposition',
    'Ordnen Sie exponierte Gruppen, gegebenenfalls einschließlich Kindern, sowie Echtzeit- und nachträglichen Betrieb den Informationskontrollen zu oder verweisen Sie auf die freigegebene Prüfung der Strafverfolgungsausnahme…',
  ),
  emotionBiometricLawEnforcementException: entry(
    'Emotion/biometric law-enforcement exception',
    'Reference the deployment/use inventory, legal rules permitting use without notice, offence purpose and limitation, safeguards, unaffected uses, Union-law assessment, owner and legal approval, or state “not applicable”…',
    'Strafverfolgungsausnahme für Emotionserkennung beziehungsweise biometrische Kategorisierung',
    'Verweisen Sie auf Einsatz- und Nutzungsinventar, Rechtsvorschriften zur Nutzung ohne Hinweis, Straftatenzweck und Zweckbegrenzung, Schutzmaßnahmen, nicht betroffene Nutzungen, unionsrechtliche Prüfung, verantwortliche Stelle und rechtliche Freigabe oder vermerken Sie „nicht anwendbar“…',
  ),
  emotionBiometricClarityAccessibility: entry(
    'Emotion/biometric clarity and accessibility evidence',
    'Reference notice copy and placement for each exposure path, audience and accessibility review, language coverage, timing and observed-exposure tests…',
    'Nachweis zu Klarheit und Barrierefreiheit bei Emotionserkennung und Biometrie',
    'Verweisen Sie für jeden Expositionspfad auf Hinweistext und Platzierung, Zielgruppen- und Barrierefreiheitsprüfung, Sprachabdeckung, Zeitpunkt und Tests zur beobachteten Exposition…',
  ),
  emotionBiometricScopeAssessment: entry(
    'Emotion/biometric scope assessment',
    'Record biometric inputs, emotion/intention inference or assigned categories, purpose, and whether the categorisation is merely ancillary to another commercial service and strictly necessary for objective technical reasons…',
    'Anwendungsbereichsprüfung für Emotionserkennung und biometrische Kategorisierung',
    'Dokumentieren Sie biometrische Eingaben, abgeleitete Emotionen oder Absichten beziehungsweise zugewiesene Kategorien, Zweck und ob die Kategorisierung nur Nebenfunktion eines anderen kommerziellen Dienstes und aus objektiven technischen Gründen unbedingt erforderlich ist…',
  ),
  deepfakeDisclosure: entry(
    'Deepfake disclosure evidence',
    'Reference label copy, content location, timing, channels and sample artifacts, or cross-reference the approved law-enforcement exception analysis…',
    'Nachweis der Deepfake-Kennzeichnung',
    'Verweisen Sie auf Kennzeichnungstext, Position am Inhalt, Zeitpunkt, Kanäle und Beispielartefakte oder auf die freigegebene Prüfung der Strafverfolgungsausnahme…',
  ),
  deepfakeDisclosureAccessibility: entry(
    'Deepfake disclosure timing and accessibility',
    'Reference disclosure timing, placement, accessibility review, screenshots and test results, or cross-reference the approved law-enforcement exception analysis…',
    'Zeitpunkt und Barrierefreiheit der Deepfake-Kennzeichnung',
    'Verweisen Sie auf Zeitpunkt und Platzierung der Kennzeichnung, Barrierefreiheitsprüfung, Bildschirmaufnahmen und Testergebnisse oder auf die freigegebene Prüfung der Strafverfolgungsausnahme…',
  ),
  deepfakeArtisticDisclosure: entry(
    'Artistic-work disclosure basis',
    'Record work/programme category, disclosure method, proportionality rationale and approval, or cross-reference the approved law-enforcement exception or state “not applicable”…',
    'Grundlage der Kennzeichnung bei künstlerischen Werken',
    'Dokumentieren Sie Werk- beziehungsweise Programmkategorie, Kennzeichnungsmethode, Verhältnismäßigkeitsbegründung und Freigabe oder verweisen Sie auf die freigegebene Strafverfolgungsausnahme beziehungsweise vermerken Sie „nicht anwendbar“…',
  ),
  deepfakeLawEnforcementException: entry(
    'Deepfake law-enforcement exception basis',
    'Record the output/deployment inventory, specific authorising law, offence-detection/prevention/investigation/prosecution purpose and limitation, necessity, safeguards, unaffected outputs, Union-law assessment and legal approval, or state “not applicable”…',
    'Grundlage der Deepfake-Strafverfolgungsausnahme',
    'Dokumentieren Sie Ausgabe- und Einsatzinventar, konkret ermächtigende Rechtsvorschrift, Zweck und Begrenzung bei Erkennung, Verhütung, Ermittlung oder Verfolgung von Straftaten, Erforderlichkeit, Schutzmaßnahmen, nicht betroffene Ausgaben, unionsrechtliche Prüfung und rechtliche Freigabe oder vermerken Sie „nicht anwendbar“…',
  ),
  deepfakeTransparencyCodeSignature: entry(
    'Deployer Transparency Code status and signature',
    'Record non-signatory/signatory status, signature date, Section 2 code version, commitments used and any alternative approach…',
    'Status und Unterzeichnung des Transparenzkodex durch den Betreiber',
    'Dokumentieren Sie Nichtunterzeichner- beziehungsweise Unterzeichnerstatus, Unterzeichnungsdatum, Kodexfassung zu Abschnitt 2, herangezogene Verpflichtungen und gegebenenfalls ein alternatives Vorgehen…',
  ),
  deepfakeEuTransparencyIcons: entry(
    'Deepfake EU transparency icon decision',
    'Reference icon assets, placement and accessibility tests, or document the alternative disclosure and rationale…',
    'Entscheidung zu EU-Transparenzsymbolen für Deepfakes',
    'Verweisen Sie auf Symbolartefakte, Platzierung und Barrierefreiheitstests oder dokumentieren Sie die alternative Kennzeichnung und ihre Begründung…',
  ),
  deepfakeScopeAssessment: entry(
    'Deepfake scope assessment',
    'Record the simulated existing/plausibly existing/plausibly formerly existing subject, objective comparison and appreciable-similarity analysis, whole-content authenticity/truthfulness assessment, deployment/presentation context and audience expectations…',
    'Deepfake-Anwendungsbereichsprüfung',
    'Dokumentieren Sie das simulierte bestehende, plausibel bestehende oder plausibel früher bestehende Subjekt, objektiven Vergleich und Prüfung erkennbarer Ähnlichkeit, Bewertung von Authentizität und Wahrheitsgehalt des Gesamtinhalts, Einsatz- beziehungsweise Darstellungskontext und Erwartungen der Zielgruppe…',
  ),
  deepfakeHumanPerceivableDisclosure: entry(
    'Human-perceivable deepfake disclosure',
    'Reference visible/audible labels, exposure-channel tests and proof that disclosure does not depend on a technical reader…',
    'Für Menschen wahrnehmbare Deepfake-Kennzeichnung',
    'Verweisen Sie auf sicht- oder hörbare Kennzeichnungen, Tests der Expositionskanäle und den Nachweis, dass die Kennzeichnung nicht von einem technischen Lesegerät abhängt…',
  ),
  deepfakeNonSignatoryAlternativeMeans: entry(
    'Deepfake non-signatory alternative means',
    'Reference the Section 2 gap analysis, alternative disclosure controls, validation evidence, owner and review date, or cross-reference the approved non-applicability analysis…',
    'Alternative Deepfake-Mittel bei Nichtunterzeichnung',
    'Verweisen Sie auf die Lückenanalyse zu Abschnitt 2, alternative Kennzeichnungskontrollen, Validierungsnachweise, verantwortliche Stelle und Prüfdatum oder auf die freigegebene Nichtanwendbarkeitsprüfung…',
  ),
  deepfakePreApplicationContentDate: entry(
    'Pre-application deepfake-date evidence',
    'Reference reliable contemporaneous generation/manipulation date evidence, the affected deepfake inventory, system market-placement date and the non-retroactivity decision…',
    'Nachweis des Deepfake-Datums vor Anwendbarkeit',
    'Verweisen Sie auf verlässliche zeitnahe Nachweise des Erzeugungs- beziehungsweise Manipulationsdatums, das betroffene Deepfake-Inventar, das Datum des Inverkehrbringens des Systems und die Entscheidung zur fehlenden Rückwirkung…',
  ),
  deepfakeArtisticAttenuationAssessment: entry(
    'Artistic attenuated-disclosure assessment',
    'Reference category, format/style, presentation context, audience expectations, informative/commercial character, mixed-content decision, disclosure design and third-party rights safeguards…',
    'Prüfung einer abgeschwächten Kennzeichnung bei künstlerischen Inhalten',
    'Verweisen Sie auf Kategorie, Format beziehungsweise Stil, Darstellungskontext, Zielgruppenerwartungen, informativen oder kommerziellen Charakter, Entscheidung zu gemischten Inhalten, Kennzeichnungsgestaltung und Schutzvorkehrungen für Rechte Dritter…',
  ),
  deepfakeFirstExposureCoverage: entry(
    'Deepfake first-exposure coverage',
    'Map every output and exposure channel, initial and later-entry audience paths, disclosure timing, repeat points and test evidence for persons joining after the beginning…',
    'Abdeckung der ersten Deepfake-Exposition',
    'Ordnen Sie jede Ausgabe und jeden Expositionskanal, anfängliche und später hinzukommende Zielgruppenpfade, Kennzeichnungszeitpunkt, Wiederholungspunkte und Testnachweise für nach Beginn hinzukommende Personen zu…',
  ),
  deepfakeLegalSafeguards: entry(
    'Deepfake legal-safeguards evidence',
    'Reference the data-protection legal basis and data-subject information, IP/trade-mark/copyright/related-rights review, personality/image/voice-rights clearance, harmful-content assessment and accountable legal approval…',
    'Nachweis rechtlicher Schutzvorkehrungen für Deepfakes',
    'Verweisen Sie auf datenschutzrechtliche Grundlage und Informationen für betroffene Personen, Prüfung von geistigem Eigentum, Marken-, Urheber- und verwandten Schutzrechten, Freigabe von Persönlichkeits-, Bild- und Stimmrechten, Bewertung schädlicher Inhalte und die verantwortliche rechtliche Freigabe…',
  ),
  publicInterestTextDisclosure: entry(
    'Public-interest text disclosure evidence',
    'Reference label copy, publication channel, timing and sample artifacts, or cross-reference the approved editorial or law-enforcement exception analysis…',
    'Nachweis der Kennzeichnung von Texten im öffentlichen Interesse',
    'Verweisen Sie auf Kennzeichnungstext, Veröffentlichungskanal, Zeitpunkt und Beispielartefakte oder auf die freigegebene Prüfung der redaktionellen beziehungsweise Strafverfolgungsausnahme…',
  ),
  publicInterestDisclosureAccessibility: entry(
    'Public-interest disclosure timing and accessibility',
    'Reference disclosure timing, placement, accessibility review, screenshots and test results, or cross-reference the approved editorial or law-enforcement exception analysis…',
    'Zeitpunkt und Barrierefreiheit der Kennzeichnung von Texten im öffentlichen Interesse',
    'Verweisen Sie auf Zeitpunkt und Platzierung der Kennzeichnung, Barrierefreiheitsprüfung, Bildschirmaufnahmen und Testergebnisse oder auf die freigegebene Prüfung der redaktionellen beziehungsweise Strafverfolgungsausnahme…',
  ),
  editorialControlException: entry(
    'Editorial-control exception evidence',
    'Identify reviewer/editor, review record, editorially responsible person/entity, publication control and approval…',
    'Nachweis der Ausnahme durch redaktionelle Kontrolle',
    'Benennen Sie prüfende beziehungsweise redigierende Person, Prüfprotokoll, redaktionell verantwortliche Person oder Organisation, Veröffentlichungskontrolle und Freigabe…',
  ),
  publicInterestTransparencyCodeSignature: entry(
    'Deployer Transparency Code status and signature',
    'Record non-signatory/signatory status, signature date, Section 2 code version, commitments used and any alternative approach…',
    'Status und Unterzeichnung des Transparenzkodex durch den Betreiber',
    'Dokumentieren Sie Nichtunterzeichner- beziehungsweise Unterzeichnerstatus, Unterzeichnungsdatum, Kodexfassung zu Abschnitt 2, herangezogene Verpflichtungen und gegebenenfalls ein alternatives Vorgehen…',
  ),
  publicInterestEuTransparencyIcons: entry(
    'Public-interest text EU transparency icon decision',
    'Reference icon assets, placement and accessibility tests, or document the alternative disclosure and rationale…',
    'Entscheidung zu EU-Transparenzsymbolen für Texte im öffentlichen Interesse',
    'Verweisen Sie auf Symbolartefakte, Platzierung und Barrierefreiheitstests oder dokumentieren Sie die alternative Kennzeichnung und ihre Begründung…',
  ),
  publicInterestTextScopeAssessment: entry(
    'Public-interest text scope assessment',
    'Record channel, indeterminate/unrelated readership and scale, material knowledge/opinion/fact purpose, short-text and closed-group exclusions, public-interest subject and assessment owner…',
    'Anwendungsbereichsprüfung für Texte im öffentlichen Interesse',
    'Dokumentieren Sie Kanal, unbestimmte oder nicht verbundene Leserschaft und Reichweite, Zweck der Vermittlung wesentlicher Kenntnisse, Meinungen oder Tatsachen, Ausnahmen für Kurztexte und geschlossene Gruppen, Thema von öffentlichem Interesse und verantwortliche Prüfstelle…',
  ),
  editorialControlSubstantiveReview: entry(
    'Substantive editorial-review evidence',
    'Reference the chosen review path, human competence or editorial authority, accuracy/source checks, approval record, final content hash and any post-review AI changes, or record that the exception is not relied upon…',
    'Nachweis der substanziellen redaktionellen Prüfung',
    'Verweisen Sie auf den gewählten Prüfpfad, menschliche Fachkompetenz oder redaktionelle Befugnis, Richtigkeits- und Quellenprüfungen, Freigabeprotokoll, Hashwert des finalen Inhalts und etwaige KI-Änderungen nach der Prüfung oder dokumentieren Sie, dass die Ausnahme nicht in Anspruch genommen wird…',
  ),
  publicInterestNonSignatoryAlternativeMeans: entry(
    'Public-interest non-signatory alternative means',
    'Reference the Section 2 gap analysis, alternative disclosure controls, editorial governance, owner and review date, or cross-reference the approved non-applicability analysis…',
    'Alternative Mittel für Texte im öffentlichen Interesse bei Nichtunterzeichnung',
    'Verweisen Sie auf die Lückenanalyse zu Abschnitt 2, alternative Kennzeichnungskontrollen, redaktionelle Governance, verantwortliche Stelle und Prüfdatum oder auf die freigegebene Nichtanwendbarkeitsprüfung…',
  ),
  publicInterestPreApplicationContentDates: entry(
    'Pre-application public-interest text dates',
    'Reference reliable generation/manipulation and publication date evidence, the affected text inventory and the non-retroactivity decision…',
    'Datumsnachweise für Texte im öffentlichen Interesse vor Anwendbarkeit',
    'Verweisen Sie auf verlässliche Nachweise von Erzeugungs- beziehungsweise Manipulations- und Veröffentlichungsdatum, das betroffene Textinventar und die Entscheidung zur fehlenden Rückwirkung…',
  ),
  publicInterestHumanPerceivableDisclosure: entry(
    'Human-perceivable public-interest disclosure',
    'Reference visible/audible disclosure, exposure-channel tests and proof that no technical tool or dedicated user action is required…',
    'Für Menschen wahrnehmbare Kennzeichnung von Texten im öffentlichen Interesse',
    'Verweisen Sie auf sicht- oder hörbare Kennzeichnung, Tests der Expositionskanäle und den Nachweis, dass weder ein technisches Hilfsmittel noch eine besondere Nutzerhandlung erforderlich ist…',
  ),
  publicInterestLawEnforcementException: entry(
    'Public-interest text law-enforcement exception',
    'Record the output/deployment inventory, specific authorising law, offence-detection/prevention/investigation/prosecution purpose and limitation, necessity, safeguards, unaffected outputs, Union-law assessment and legal approval, or state “not applicable”…',
    'Strafverfolgungsausnahme für Texte im öffentlichen Interesse',
    'Dokumentieren Sie Ausgabe- und Einsatzinventar, konkret ermächtigende Rechtsvorschrift, Zweck und Begrenzung bei Erkennung, Verhütung, Ermittlung oder Verfolgung von Straftaten, Erforderlichkeit, Schutzmaßnahmen, nicht betroffene Ausgaben, unionsrechtliche Prüfung und rechtliche Freigabe oder vermerken Sie „nicht anwendbar“…',
  ),
  editorialResponsibilityAccountability: entry(
    'Editorial responsibility and public accountability',
    'Reference the ultimately responsible natural/legal person, responsibility record, public identity and contact details (or responsible-function identity and contact details), publication location and findability test…',
    'Redaktionelle Verantwortung und öffentliche Rechenschaft',
    'Verweisen Sie auf die letztverantwortliche natürliche oder juristische Person, den Verantwortungsnachweis, öffentlich zugängliche Identität und Kontaktdaten beziehungsweise Identität und Kontaktdaten der verantwortlichen Funktion, Veröffentlichungsort und Auffindbarkeitstest…',
  ),
  publicInterestFirstExposureCoverage: entry(
    'Public-interest first-exposure coverage',
    'Map every text output and exposure channel, initial and later-entry reader paths, disclosure timing, repeat points and test evidence for persons joining after publication begins…',
    'Abdeckung der ersten Exposition bei Texten im öffentlichen Interesse',
    'Ordnen Sie jede Textausgabe und jeden Expositionskanal, anfängliche und später hinzukommende Leserpfade, Kennzeichnungszeitpunkt, Wiederholungspunkte und Testnachweise für nach Veröffentlichungsbeginn hinzukommende Personen zu…',
  ),
  publicInterestThirdPartyRightsSafeguards: entry(
    'Public-interest third-party rights safeguards',
    'Reference affected third-party rights, data-protection/IP/personality-rights review, licences or permissions, safeguards, residual issues, accountable owner and approval…',
    'Schutzvorkehrungen für Rechte Dritter bei Texten im öffentlichen Interesse',
    'Verweisen Sie auf betroffene Rechte Dritter, Prüfung von Datenschutz, geistigem Eigentum und Persönlichkeitsrechten, Lizenzen oder Einwilligungen, Schutzmaßnahmen, verbleibende Probleme, verantwortliche Stelle und Freigabe…',
  ),
});

const GENERIC_COPY = Object.freeze({
  de: Object.freeze({
    label: 'Nachweis',
    placeholder:
      'Verweisen Sie auf Umsetzung, Nachweisartefakt, verantwortliche Stelle und Prüfdatum…',
  }),
  en: Object.freeze({
    label: 'Evidence',
    placeholder: 'Reference the implementation, artifact, owner and review date…',
  }),
});

function normalizeLocale(locale) {
  return String(locale || '').toLowerCase() === 'de' ? 'de' : 'en';
}

export function getEuAiActLocalizedEvidenceField(evidenceKey, field, locale = 'en', fallback = '') {
  const language = normalizeLocale(locale);
  return (
    EU_AI_ACT_EVIDENCE_COPY[evidenceKey]?.[language]?.[field] ||
    fallback ||
    GENERIC_COPY[language][field] ||
    ''
  );
}

function buildMessages(locale) {
  const messages = {};
  for (const [key, copy] of Object.entries(EU_AI_ACT_EVIDENCE_COPY)) {
    messages[`euAiAct.evidence.${key}.label`] = copy[locale].label;
    messages[`euAiAct.evidence.${key}.placeholder`] = copy[locale].placeholder;
  }
  return Object.freeze(messages);
}

export const EU_AI_ACT_EVIDENCE_DE_MESSAGES = buildMessages('de');
export const EU_AI_ACT_EVIDENCE_EN_MESSAGES = buildMessages('en');

export function buildEuAiActDemoEvidenceArtifactId(evidenceKey) {
  return `DEMO-AI50-${String(evidenceKey || 'evidence')
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/[^A-Za-z0-9-]+/g, '-')
    .toUpperCase()}`;
}

export function buildEuAiActDemoEvidenceNote({
  evidenceKey,
  artifactId = buildEuAiActDemoEvidenceArtifactId(evidenceKey),
  locale = 'de',
  negativeDecision = false,
} = {}) {
  const language = normalizeLocale(locale);
  const label = getEuAiActLocalizedEvidenceField(evidenceKey, 'label', language);
  if (language === 'de') {
    const conclusion = negativeDecision
      ? 'Die Ausnahme oder Sonderbehandlung wird im Lernfall nicht beansprucht; der dokumentierte Negativentscheid hält die Regelpflicht aufrecht.'
      : 'Der Lernfall verweist auf die beschriebene UI-, Architektur-, Test- oder Governance-Umsetzung.';
    return [
      `Fiktiver Demo-Nachweis ${artifactId} (keine reale Wirksamkeitsbestätigung): ${label}.`,
      conclusion,
      'Verantwortlich: KI-Governance und Finanzbetrieb.',
      'Prüfstand: 25.07.2026.',
      'Status: im fiktiven Lernbeispiel akzeptiert und bestätigt.',
    ].join(' ');
  }
  const conclusion = negativeDecision
    ? 'The exception or special treatment is not claimed in the learning example; the documented negative decision keeps the general obligation applicable.'
    : 'The learning example references the described UI, architecture, test or governance implementation.';
  return [
    `Fictional demo evidence ${artifactId} (not a real effectiveness confirmation): ${label}.`,
    conclusion,
    'Owner: AI Governance and Finance Operations.',
    'Review date: 2026-07-25.',
    'Status: accepted and confirmed within the fictional learning example.',
  ].join(' ');
}

export function isBundledEuAiActDemoEvidenceNote(value) {
  const note = String(value || '').trim();
  const german =
    note.startsWith('Fiktiver Demo-Nachweis DEMO-AI50-') &&
    note.includes('(keine reale Wirksamkeitsbestätigung)') &&
    note.includes('Prüfstand: 25.07.2026') &&
    note.includes('Status: im fiktiven Lernbeispiel akzeptiert und bestätigt.');
  const english =
    note.startsWith('Fictional demo evidence DEMO-AI50-') &&
    note.includes('(not a real effectiveness confirmation)') &&
    note.includes('Review date: 2026-07-25') &&
    note.includes('Status: accepted and confirmed within the fictional learning example.');
  return german || english;
}

export function localizeBundledEuAiActDemoEvidenceNote(value, evidenceKey, locale = 'de') {
  const note = String(value || '').trim();
  if (!isBundledEuAiActDemoEvidenceNote(note)) return note;
  const artifactId =
    note.match(/DEMO-AI50-[A-Z0-9-]+/)?.[0] || buildEuAiActDemoEvidenceArtifactId(evidenceKey);
  const negativeDecision =
    note.includes('Negativentscheid') ||
    note.includes('nicht beansprucht') ||
    note.includes('negative decision') ||
    note.includes('not claimed');
  return buildEuAiActDemoEvidenceNote({
    evidenceKey,
    artifactId,
    locale,
    negativeDecision,
  });
}
