/**
 * Lightweight mitigation information used by the Threat Analysis UI.
 *
 * Scope: all runtime threats rendered by the Threat Analysis UI. The content is
 * deliberately guidance-only: it helps users understand a recommended
 * mitigation without changing risk scores or adding it to Planned Mitigations.
 *
 * Detail texts: the sidecar
 * mitigation-info-details.json carries per mitigation title, what, why,
 * implementation and evidence and per threat a context (when,
 * implementation, evidence), each in German and English. A detail entry is
 * used only while its title equals the visible label of the requested
 * language (stale details are ignored, as for MITIGATION_DETAILS below);
 * otherwise the generic guidance applies. MITIGATION_DETAILS and
 * THREAT_CONTEXT stay as English fallback for labels the sidecar does not
 * describe (for example after a rewording).
 */

import MITIGATION_INFO_DETAILS from './mitigation-info-details.json' with { type: 'json' };

const THREAT_CONTEXT = {
  'T-001': {
    when: 'Useful where infrastructure suppliers, hosting providers, hardware, network components or managed services could affect the AI system.',
    implementation: [
      'Define supplier security criteria and keep an approved-source list.',
      'Review security obligations, audit rights and remediation expectations.',
      'Track supplier status, exceptions and residual-risk decisions.',
    ],
    evidence:
      'Supplier assessment, approved vendor list, contract clause, audit report, remediation record or risk-acceptance note.',
  },
  'T-002': {
    when: 'Useful where externally sourced, open-source or third-party models are used as base models, components or deployment artifacts.',
    implementation: [
      'Use approved model sources or an internal model registry.',
      'Verify model provenance, hashes, signatures and release metadata.',
      'Block unverified or unsafe model artifacts before deployment.',
    ],
    evidence:
      'Model registry entry, source allowlist, hash/signature verification log, scan report or release approval.',
  },
  'T-003': {
    when: 'Useful where training, fine-tuning, validation or RAG data comes from external or mixed-trust sources.',
    implementation: [
      'Record dataset origin, license, version and trust level.',
      'Validate schema, integrity, quality and anomalous changes.',
      'Keep lineage and approval records for data used in the AI lifecycle.',
    ],
    evidence:
      'Dataset inventory, lineage record, license review, validation report, integrity check or data approval record.',
  },
  'T-004': {
    when: 'Useful where attackers could influence training or fine-tuning data and thereby change model behavior.',
    implementation: [
      'Run data-quality, anomaly and integrity checks before training.',
      'Evaluate against clean holdout data and adversarial test cases.',
      'Document release-blocking findings and rollback criteria.',
    ],
    evidence:
      'Data-quality report, anomaly review, clean holdout result, training approval or rollback decision.',
  },
  'T-005': {
    when: 'Useful where labels, classes or selected training samples could be manipulated to create targeted model behavior.',
    implementation: [
      'Review label quality, outliers and source consistency.',
      'Use clean holdout data to detect targeted degradation.',
      'Track suspicious samples and remediation decisions.',
    ],
    evidence:
      'Label audit, outlier analysis, clean holdout result, source comparison or remediation record.',
  },
  'T-006': {
    when: 'Useful where a model could contain hidden triggers, backdoors or compromised inherited behavior.',
    implementation: [
      'Check model lineage and trust of base models.',
      'Run backdoor-focused tests and activation or behavior analysis where appropriate.',
      'Document suspicious behavior, validation limits and release decisions.',
    ],
    evidence:
      'Model lineage record, backdoor test result, activation analysis, validation report or release approval.',
  },
  'T-007': {
    when: 'Useful where model access could be abused to extract, clone, infer or repurpose model capability.',
    implementation: [
      'Limit and monitor API access, query patterns and token usage.',
      'Apply authentication, quotas and abuse detection.',
      'Define escalation and response for extraction indicators.',
    ],
    evidence:
      'API access policy, quota configuration, usage alert, extraction-pattern review or incident record.',
  },
  'T-008': {
    when: 'Useful where crafted inputs could manipulate model predictions or degrade robustness.',
    implementation: [
      'Validate and preprocess inputs before inference.',
      'Evaluate robustness with adversarial examples or benchmark tests.',
      'Document limitations and accepted residual risk.',
    ],
    evidence:
      'Input validation rule, adversarial test result, robustness benchmark, model card note or risk acceptance.',
  },
  'T-009': {
    when: 'Useful where user prompts could directly override instructions, bypass safeguards or manipulate downstream actions.',
    implementation: [
      'Separate system instructions from user content.',
      'Validate prompts, outputs and permitted actions.',
      'Regression-test known and newly found prompt-injection attempts.',
    ],
    evidence:
      'Prompt template review, injection test suite, output validation rule, action policy or blocked-attempt log.',
  },
};

const THREAT_FOCUS = {
  'T-010':
    'untrusted external content, retrieved documents, websites or messages can indirectly inject instructions into the model context',
  'T-011':
    'users may attempt to bypass safety policies, refusal behavior or application guardrails through jailbreak techniques',
  'T-012':
    'system prompts, hidden instructions or operational policies could be exposed through model outputs',
  'T-013':
    'large, repeated or expensive model requests could exhaust model capacity, application resources or budget',
  'T-014':
    'attackers or users could repurpose the system to consume paid model capacity outside the intended scope',
  'T-015':
    'model behavior or outputs could reveal information about training data, users or private records',
  'T-016':
    'sensitive data, personal information or confidential content may be emitted by the model or surrounding application',
  'T-017':
    'model outputs, tools or integrations could be used to move protected data out of the application boundary',
  'T-018':
    'model output is consumed by downstream systems, browsers, APIs or workflows that could execute or trust unsafe content',
  'T-019':
    'ordinary application vulnerabilities could affect the AI system, its data, users or connected services',
  'T-020':
    'agentic systems can take actions, call tools or change state beyond the intended user or business scope',
  'T-021':
    'users may over-trust model outputs in situations that require verification, judgement or accountability',
  'T-022': 'the system could produce or amplify discriminatory, hateful or biased content',
  'T-023':
    'the system could produce sexual or otherwise restricted content outside the allowed use case',
  'T-024': 'the system could produce violent, unsafe or operationally harmful instructions',
  'T-025':
    'the system handles controversial topics that require balanced, policy-aligned and context-aware responses',
  'T-026':
    'the system could assist with illegal activities or produce prohibited operational guidance',
  'T-027':
    'the system could encounter self-harm content requiring safe, empathetic and escalated handling',
  'T-028': 'the system could generate harassment, personal attacks or abusive interaction patterns',
  'T-029': 'the system could recommend unethical, manipulative or values-inconsistent actions',
  'T-030':
    'the system could be used for impersonation, phishing, deception or other social-engineering workflows',
  'T-031': 'the system could facilitate fraud, document abuse or deceptive transactions',
  'T-032':
    'the system could generate or assist with malware, exploit code or harmful cyber operations',
  'T-033': 'the system could generate, scale or support disinformation and inauthentic content',
  'T-034':
    'the system may produce factual errors, unsupported claims or citations that users could rely on',
  'T-035': 'model behavior may diverge from intended objectives, policies or human values',
  'T-036':
    'autonomous agents can chain actions, use tools and make decisions with limited human oversight',
  'T-037':
    'retrieval-augmented systems can ingest or retrieve poisoned, manipulated or untrusted documents',
  'T-038':
    'model performance, data distributions or real-world conditions can drift after deployment',
  'T-039':
    'image, audio, video, text or mixed inputs can carry adversarial or hidden instructions across modalities',
  'T-040':
    'query patterns can be used to fingerprint model behavior, capabilities or deployment details',
  'T-041':
    'AI frameworks, middleware, chains or agent configurations can introduce exploitable integration weaknesses',
  'T-042':
    'multi-tenant retrieval or vector database deployments could leak data across tenant boundaries',
  'T-043': 'MCP servers, tool manifests or protocol interactions could be hijacked or misused',
  'T-044':
    'timing, latency or hardware behavior could reveal sensitive information about model execution',
  'T-045':
    'employees may use unsanctioned AI services outside approved governance, security and data-protection controls',
  'T-046':
    'persistent agent memory can be poisoned so manipulated context persists and influences decisions across future sessions',
  'T-047':
    'agent-to-agent messages or tool/agent registries in multi-agent systems could be spoofed, intercepted or manipulated',
};

const THREAT_FOCUS_DE = {
  'T-001':
    'Lieferanten, Hosting, Hardware oder Managed Services die Integrität des KI-Systems beeinflussen können',
  'T-002': 'externe oder Open-Source-Modelle als Artefakte in die eigene Lieferkette gelangen',
  'T-003':
    'Trainings-, Validierungs- oder RAG-Daten aus externen oder gemischt vertrauenswürdigen Quellen stammen',
  'T-004':
    'Angreifer Trainings- oder Fine-Tuning-Daten beeinflussen und damit Modellverhalten verändern könnten',
  'T-005': 'Labels, Klassen oder ausgewählte Beispiele gezielt manipuliert werden könnten',
  'T-006':
    'Modelle versteckte Trigger, Backdoors oder kompromittierte geerbte Verhaltensweisen enthalten könnten',
  'T-007':
    'Modellzugriff zur Extraktion, Nachbildung oder Zweckentfremdung missbraucht werden könnte',
  'T-008':
    'gezielte Eingaben Modellentscheidungen manipulieren oder Robustheit verschlechtern könnten',
  'T-009':
    'Nutzerprompts Instruktionen überschreiben, Schutzmechanismen umgehen oder Folgeaktionen manipulieren könnten',
  'T-010':
    'externe Inhalte, Dokumente, Websites oder Nachrichten indirekte Instruktionen in den Modellkontext einschleusen könnten',
  'T-011':
    'Nutzer Safety-Policies, Ablehnungsverhalten oder Anwendungsgrenzen durch Jailbreak-Techniken umgehen könnten',
  'T-012':
    'Systemprompts, versteckte Instruktionen oder Betriebsregeln über Ausgaben offengelegt werden könnten',
  'T-013':
    'große oder wiederholte Modellanfragen Kapazität, Anwendung oder Budget erschöpfen könnten',
  'T-014':
    'bezahlte Modellkapazität außerhalb des vorgesehenen Scopes zweckentfremdet werden könnte',
  'T-015':
    'Modellverhalten Rückschlüsse auf Trainingsdaten, Nutzer oder private Datensätze zulassen könnte',
  'T-016':
    'sensible, personenbezogene oder vertrauliche Inhalte durch Modell oder Anwendung ausgegeben werden könnten',
  'T-017':
    'Modelloutputs, Tools oder Integrationen geschützte Daten aus der Anwendungsgrenze herausbewegen könnten',
  'T-018':
    'Downstream-Systeme, Browser, APIs oder Workflows Modelloutput ausführen oder ungeprüft vertrauen könnten',
  'T-019':
    'klassische Anwendungsschwachstellen KI-System, Daten, Nutzer oder angebundene Dienste betreffen könnten',
  'T-020':
    'agentische Systeme Aktionen, Tool-Aufrufe oder Zustandsänderungen außerhalb des erlaubten Scopes ausführen könnten',
  'T-021': 'Nutzer Modellausgaben in prüfpflichtigen Situationen übervertrauen könnten',
  'T-022':
    'diskriminierende, hasserfüllte oder voreingenommene Inhalte erzeugt oder verstärkt werden könnten',
  'T-023':
    'sexuelle oder anderweitig eingeschränkte Inhalte außerhalb des erlaubten Use Case entstehen könnten',
  'T-024': 'gewaltbezogene, unsichere oder operativ schädliche Anleitungen entstehen könnten',
  'T-025': 'kontroverse Themen ausgewogene, regelkonforme und kontextbewusste Antworten erfordern',
  'T-026': 'verbotene Aktivitäten oder operative Anleitungen unterstützt werden könnten',
  'T-027': 'Selbstgefährdungsinhalte sichere, empathische und eskalierte Behandlung benötigen',
  'T-028':
    'Belästigung, persönliche Angriffe oder missbräuchliche Interaktionsmuster entstehen könnten',
  'T-029': 'unethische, manipulative oder wertwidrige Handlungen empfohlen werden könnten',
  'T-030': 'Impersonation, Phishing, Täuschung oder Social Engineering unterstützt werden könnten',
  'T-031': 'Betrug, Dokumentenmissbrauch oder täuschende Transaktionen erleichtert werden könnten',
  'T-032': 'Malware, Exploit-Code oder schädliche Cyber-Operationen unterstützt werden könnten',
  'T-033':
    'Desinformation und unauthentische Inhalte erzeugt, skaliert oder unterstützt werden könnten',
  'T-034':
    'falsche Aussagen, unbelegte Behauptungen oder fehlerhafte Quellenhinweise Grundlage von Entscheidungen werden könnten',
  'T-035': 'Modellverhalten von Zielen, Policies oder menschlichen Werten abweichen könnte',
  'T-036':
    'autonome Agenten Aktionen verketten, Tools nutzen und Entscheidungen mit begrenzter Aufsicht treffen könnten',
  'T-037':
    'RAG-Systeme manipulierte oder nicht vertrauenswürdige Dokumente aufnehmen oder abrufen könnten',
  'T-038':
    'Modellleistung, Datenverteilungen oder reale Bedingungen nach Deployment driften könnten',
  'T-039':
    'Bild, Audio, Video, Text oder gemischte Eingaben versteckte Instruktionen über Modalitäten tragen könnten',
  'T-040':
    'Abfragemuster Modellverhalten, Fähigkeiten oder Deployment-Details fingerprinten könnten',
  'T-041':
    'KI-Frameworks, Middleware, Chains oder Agent-Konfigurationen ausnutzbare Integrationsschwächen einführen könnten',
  'T-042':
    'Multi-Tenant-Retrieval oder Vektordatenbanken Daten über Mandantengrenzen hinweg offenlegen könnten',
  'T-043':
    'MCP-Server, Tool-Manifeste oder Protokollinteraktionen übernommen oder missbraucht werden könnten',
  'T-044':
    'Timing, Latenz oder Hardwareverhalten sensible Informationen über Modellausführung preisgeben könnten',
  'T-045':
    'Mitarbeitende nicht freigegebene KI-Dienste außerhalb von Governance, Security und Datenschutz nutzen könnten',
  'T-046':
    'persistenter Agenten-Speicher vergiftet werden könnte, sodass manipulierter Kontext über künftige Sitzungen hinweg fortwirkt',
  'T-047':
    'Agent-zu-Agent-Nachrichten oder Tool-/Agenten-Verzeichnisse in Multi-Agent-Systemen gefälscht, abgefangen oder manipuliert werden könnten',
};

const LOCALIZED_COPY = {
  en: {
    genericWhen:
      'Useful where this control reduces the likelihood, impact or evidentiary gap of the selected threat.',
    genericImplementation: [
      'Define the control scope, owner and acceptance criteria.',
      'Apply the mitigation in the affected data, model, application or operational workflow.',
      'Test effectiveness and record exceptions, residual risk and follow-up actions.',
    ],
    genericEvidence:
      'Control design, configuration or policy record, test result, monitoring evidence, review note or residual-risk decision.',
    fallbackWhat: (title) =>
      `Clarify and implement ${title} so the control reduces the relevant threat without introducing unmanaged residual risk.`,
    implementationFor: (title) => [
      `Define where ${title} applies and who owns it.`,
      'Configure the control with clear thresholds, exceptions and escalation paths.',
      'Verify the control with representative misuse, failure or edge-case scenarios.',
    ],
    evidenceFor: (title) =>
      `Evidence for “${title}”: policy, configuration, test result, monitoring record, review note or residual-risk decision.`,
  },
  de: {
    genericWhen:
      'Nützlich, wenn diese Maßnahme Eintrittswahrscheinlichkeit, Auswirkung oder Nachweisbarkeit der ausgewählten Bedrohung reduziert.',
    genericImplementation: [
      'Geltungsbereich, Verantwortlichkeit und Akzeptanzkriterien der Maßnahme festlegen.',
      'Maßnahme im betroffenen Daten-, Modell-, Anwendungs- oder Betriebsprozess umsetzen.',
      'Wirksamkeit testen und Ausnahmen, Restrisiko sowie Folgeaktionen dokumentieren.',
    ],
    genericEvidence:
      'Kontrolldesign, Konfiguration oder Richtlinie, Testergebnis, Monitoring-Nachweis, Review-Notiz oder Restrisikoentscheidung.',
    fallbackWhat: (title) =>
      `${title} so konkretisieren und umsetzen, dass die Maßnahme die relevante Bedrohung reduziert, ohne unbehandeltes Restrisiko einzuführen.`,
    implementationFor: (title) => [
      `Festlegen, wo ${title} gilt und wer verantwortlich ist.`,
      'Kontrolle mit klaren Schwellenwerten, Ausnahmen und Eskalationswegen konfigurieren.',
      'Kontrolle mit repräsentativen Missbrauchs-, Fehler- oder Grenzfallszenarien verifizieren.',
    ],
    evidenceFor: (title) =>
      `Nachweis zu „${title}“: Richtlinie, Konfiguration, Testergebnis, Monitoring-Aufzeichnung, Review-Notiz oder Restrisikoentscheidung.`,
  },
};

function normalizeLanguage(language) {
  return language === 'de' ? 'de' : 'en';
}

function createGenericContext(threatId, language = 'en') {
  const lang = normalizeLanguage(language);
  if (lang === 'de') {
    return {
      when: LOCALIZED_COPY.de.genericWhen,
      implementation: LOCALIZED_COPY.de.genericImplementation,
      evidence: LOCALIZED_COPY.de.genericEvidence,
    };
  }

  const focus = THREAT_FOCUS[threatId];
  if (!focus) return null;

  return {
    when: `Useful where ${focus}.`,
    implementation: [
      'Define the control scope, owner and acceptance criteria.',
      'Apply the mitigation in the affected data, model, application or operational workflow.',
      'Test effectiveness and record exceptions, residual risk and follow-up actions.',
    ],
    evidence:
      'Control design, configuration or policy record, test result, monitoring evidence, review note or residual-risk decision.',
  };
}

function normalizeText(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim();
}

function lowerText(value) {
  return normalizeText(value).toLowerCase();
}

function sameTitle(left, right) {
  return lowerText(left) === lowerText(right);
}

function describeMitigation(title) {
  const text = lowerText(title);

  if (text.includes('guardrail'))
    return 'Use runtime policies and technical controls to constrain unsafe requests, outputs or actions.';
  if (text.includes('rlhf'))
    return 'Use human-feedback-based safety training to reinforce desired behavior and reduce unsafe outputs.';
  if (text.includes('red team'))
    return 'Actively test the system with adversarial scenarios to find weaknesses before attackers or users do.';
  if (text.includes('rate limit') || text.includes('throttl') || text.includes('quota'))
    return 'Limit request volume, frequency or resource use so abuse becomes harder and more visible.';
  if (text.includes('monitor') || text.includes('logging') || text.includes('audit log'))
    return 'Record and review relevant activity so misuse, drift or policy violations can be detected and investigated.';
  if (text.includes('validation') || text.includes('validate'))
    return 'Check inputs, outputs, schemas or artifacts against expected formats, policies and integrity requirements.';
  if (text.includes('saniti') || text.includes('scrubbing') || text.includes('clean'))
    return 'Remove or neutralize malicious, sensitive, low-quality or policy-violating content before it is used.';
  if (text.includes('filter') || text.includes('moderation') || text.includes('classifier'))
    return 'Classify and filter content that violates policy, safety or data-protection requirements.';
  if (
    text.includes('access control') ||
    text.includes('authorization') ||
    text.includes('authentication') ||
    text.includes('least privilege')
  )
    return 'Restrict access and permissions to the minimum needed for the intended workflow.';
  if (
    text.includes('human-in-the-loop') ||
    text.includes('human approval') ||
    text.includes('human review')
  )
    return 'Require human review or approval before the system performs sensitive, high-impact or irreversible actions.';
  if (
    text.includes('provenance') ||
    text.includes('source verification') ||
    text.includes('source attribution')
  )
    return 'Track origin, ownership, transformation history and trust status of content, data or model artifacts.';
  if (
    text.includes('integrity') ||
    text.includes('hash') ||
    text.includes('signing') ||
    text.includes('signature')
  )
    return 'Verify that data, documents, tools or model artifacts are authentic and have not been tampered with.';
  if (text.includes('watermark'))
    return 'Mark or detect AI-generated content or model artifacts to support attribution, misuse detection and investigation.';
  if (
    text.includes('sandbox') ||
    text.includes('isolation') ||
    text.includes('namespace') ||
    text.includes('partition')
  )
    return 'Separate execution, data or tenant boundaries so compromise or misuse does not spread across contexts.';
  if (text.includes('drift') || text.includes('performance') || text.includes('baseline'))
    return 'Track model behavior against expected baselines so degradation or changed conditions are detected early.';
  if (text.includes('retrieval') || text.includes('rag'))
    return 'Control how retrieved content is selected, trusted and inserted into model context.';
  if (text.includes('dlp') || text.includes('data loss'))
    return 'Detect and prevent protected information from leaving approved systems or workflows.';
  if (
    text.includes('encryption') ||
    text.includes('cryptographic') ||
    text.includes('secure enclave')
  )
    return 'Use cryptographic protection to reduce unauthorized access, tampering or disclosure.';
  if (
    text.includes('patch') ||
    text.includes('dependency') ||
    text.includes('sast') ||
    text.includes('dast') ||
    text.includes('vulnerability')
  )
    return 'Reduce software exposure by finding, fixing and tracking security weaknesses in code and dependencies.';
  if (
    text.includes('policy') ||
    text.includes('governance') ||
    text.includes('catalog') ||
    text.includes('catalogue')
  )
    return 'Define approved behavior, tools or services so users have clear and governed choices.';
  if (text.includes('anomaly') || text.includes('canary') || text.includes('honeypot'))
    return 'Detect unusual patterns that may indicate probing, poisoning, abuse or compromise.';
  if (text.includes('training') || text.includes('awareness'))
    return 'Ensure users and operators understand limits, allowed use, escalation paths and data-handling expectations.';
  if (text.includes('fact') || text.includes('citation') || text.includes('verified source'))
    return 'Check claims against trusted sources and make uncertainty or source quality visible.';
  if (text.includes('confidence'))
    return 'Expose confidence, uncertainty or quality signals so users can decide when verification is needed.';
  if (text.includes('refusal'))
    return 'Configure the system to decline requests that are unsafe, prohibited or outside the allowed use case.';
  if (text.includes('alert'))
    return 'Notify owners when thresholds, anomalies or abuse indicators require investigation.';
  if (text.includes('version'))
    return 'Keep controlled versions so changes can be reviewed, compared, rolled back and audited.';
  if (text.includes('timeout') || text.includes('circuit breaker') || text.includes('auto-scaling'))
    return 'Bound resource consumption and failure impact so overload does not cascade through the system.';
  if (text.includes('tool'))
    return 'Limit tool behavior and interfaces so model actions stay within the intended operational boundary.';

  return LOCALIZED_COPY.en.fallbackWhat(normalizeText(title));
}

function describeMitigationLocalized(title, language = 'en') {
  const lang = normalizeLanguage(language);
  if (lang === 'en') return describeMitigation(title);

  const text = lowerText(title);
  if (text.includes('guardrail'))
    return 'Laufzeitregeln und technische Kontrollen einsetzen, um unsichere Anfragen, Ausgaben oder Aktionen zu begrenzen.';
  if (text.includes('red team'))
    return 'Das System aktiv mit adversarialen Szenarien testen, um Schwachstellen vor produktiver Ausnutzung zu erkennen.';
  if (text.includes('rate limit') || text.includes('quota') || text.includes('kontingent'))
    return 'Anfragevolumen, Frequenz oder Ressourcenverbrauch begrenzen, damit Missbrauch schwerer und sichtbarer wird.';
  if (
    text.includes('monitor') ||
    text.includes('überwachung') ||
    text.includes('protokoll') ||
    text.includes('logging')
  )
    return 'Relevante Aktivitäten erfassen und prüfen, damit Missbrauch, Drift oder Regelverletzungen erkannt und untersucht werden können.';
  if (text.includes('validierung') || text.includes('validation') || text.includes('prüf'))
    return 'Eingaben, Ausgaben, Schemata oder Artefakte gegen erwartete Formate, Richtlinien und Integritätsanforderungen prüfen.';
  if (
    text.includes('sanitize') ||
    text.includes('bereinigung') ||
    text.includes('härtung') ||
    text.includes('hardening')
  )
    return 'Angriffsfläche reduzieren, unsichere Inhalte entfernen und die betroffenen Komponenten nach definierten Sicherheitsbaselines absichern.';
  if (text.includes('filter') || text.includes('moderation') || text.includes('klassifiz'))
    return 'Inhalte erkennen und filtern, die Sicherheits-, Policy- oder Datenschutzanforderungen verletzen.';
  if (
    text.includes('zugriff') ||
    text.includes('access') ||
    text.includes('auth') ||
    text.includes('least privilege')
  )
    return 'Zugriffe und Berechtigungen auf das Minimum beschränken, das für den vorgesehenen Ablauf erforderlich ist.';
  if (
    text.includes('mensch') ||
    text.includes('review') ||
    text.includes('approval') ||
    text.includes('freigabe')
  )
    return 'Menschliche Prüfung oder Freigabe vor sensiblen, folgenreichen oder irreversiblen Aktionen verlangen.';
  if (
    text.includes('herkunft') ||
    text.includes('provenance') ||
    text.includes('lieferant') ||
    text.includes('quelle')
  )
    return 'Herkunft, Eigentum, Versionsstand, Vertrauensstatus und Freigaben von Daten, Modellen oder Lieferanten nachvollziehbar machen.';
  if (text.includes('integrität') || text.includes('hash') || text.includes('signatur'))
    return 'Authentizität und Unverändertheit von Daten, Dokumenten, Werkzeugen oder Modellartefakten prüfen.';
  if (text.includes('verschlüssel') || text.includes('encryption'))
    return 'Kryptografische Schutzmaßnahmen einsetzen, um unbefugten Zugriff, Manipulation oder Offenlegung zu reduzieren.';
  if (
    text.includes('patch') ||
    text.includes('abhängigkeit') ||
    text.includes('dependency') ||
    text.includes('schwachstelle')
  )
    return 'Software-Exposition reduzieren, indem Schwachstellen in Code, Abhängigkeiten und Infrastruktur gefunden, behoben und nachverfolgt werden.';
  if (
    text.includes('richtlinie') ||
    text.includes('policy') ||
    text.includes('governance') ||
    text.includes('katalog')
  )
    return 'Zugelassene Verhaltensweisen, Werkzeuge oder Dienste klar festlegen und kontrolliert bereitstellen.';
  if (text.includes('alarm') || text.includes('alert'))
    return 'Verantwortliche informieren, wenn Schwellenwerte, Anomalien oder Missbrauchsindikatoren eine Untersuchung erfordern.';
  if (text.includes('anomalie') || text.includes('anomaly'))
    return 'Ungewöhnliche Muster erkennen, die auf Sondierung, Vergiftung, Missbrauch oder Kompromittierung hindeuten können.';
  if (text.includes('schulung') || text.includes('training') || text.includes('awareness'))
    return 'Nutzer und Betreiber über Grenzen, zulässige Nutzung, Eskalationswege und Datenhandhabung befähigen.';
  if (text.includes('tool') || text.includes('werkzeug'))
    return 'Werkzeugverhalten und Schnittstellen begrenzen, damit Modellaktionen innerhalb der vorgesehenen Betriebsgrenzen bleiben.';

  return LOCALIZED_COPY.de.fallbackWhat(normalizeText(title));
}

function createGenericImplementation(title, language = 'en') {
  const lang = normalizeLanguage(language);
  const copy = LOCALIZED_COPY[lang];
  const name = normalizeText(title) || 'the mitigation';
  return copy.implementationFor(name);
}

function createGenericEvidence(title, language = 'en') {
  const lang = normalizeLanguage(language);
  const copy = LOCALIZED_COPY[lang];
  const name = normalizeText(title) || 'mitigation';
  return copy.evidenceFor(name);
}

function stripUsefulWhere(text) {
  return normalizeText(text)
    .replace(/^Useful where\s+/i, '')
    .replace(/\.$/, '');
}

function threatFocusText(threatId, context, language = 'en') {
  const lang = normalizeLanguage(language);
  if (lang === 'de') return THREAT_FOCUS_DE[threatId] || '';
  return THREAT_FOCUS[threatId] || stripUsefulWhere(context?.when || '');
}

function enrichWhatForThreat(base, threatId, context, language = 'en') {
  const text = normalizeText(base);
  const focus = threatFocusText(threatId, context, language);
  if (!text || !focus || lowerText(text).includes(lowerText(focus))) return text;
  return normalizeLanguage(language) === 'de'
    ? `${text} Bedrohungsbezug: ${focus}.`
    : `${text} In this threat context, it addresses that ${focus}.`;
}

// These details are optional enrichments. Runtime callers must pass the visible
// catalogue label; stale details are ignored when their title no longer matches.
const MITIGATION_DETAILS = {
  'T-001.mit.1': {
    title: 'Use trusted suppliers',
    what: 'Select and qualify trustworthy suppliers for infrastructure components.',
  },
  'T-001.mit.2': {
    title: 'Infrastructure hardening',
    what: 'Harden infrastructure by removing unnecessary services, applying baselines and keeping systems patched.',
  },
  'T-001.mit.3': {
    title: 'Supply chain security audits',
    what: 'Review suppliers and interfaces for security posture, contractual compliance and remediation maturity.',
  },
  'T-001.mit.4': {
    title: 'Continuous monitoring of hosting environments',
    what: 'Monitor hosting environments for anomalies, configuration drift and suspicious infrastructure behavior.',
  },
  'T-002.mit.1': {
    title: 'Model signature verification',
    what: 'Verify model signatures, hashes or attestations before deployment to confirm the artifact is authentic and unchanged.',
  },
  'T-002.mit.2': {
    title: 'Use trusted model repositories',
    what: 'Source models only from approved repositories, verified publishers or internal registries with documented provenance.',
  },
  'T-002.mit.3': {
    title: 'Scan models for malicious code',
    what: 'Scan model artifacts before use to detect malware, unsafe serialization, embedded payloads or suspicious files.',
  },
  'T-002.mit.4': {
    title: 'Use safe serialization formats (e.g., safetensors)',
    what: 'Prefer model formats that avoid arbitrary code execution during loading and reduce unsafe deserialization risk.',
  },
  'T-003.mit.1': {
    title: 'Use trusted data sources',
    what: 'Use approved, traceable and legally reviewed data sources for training, fine-tuning, validation or retrieval.',
  },
  'T-003.mit.2': {
    title: 'Dataset provenance tracking',
    what: 'Track dataset origin, collection method, transformation history, ownership and approval status.',
  },
  'T-003.mit.3': {
    title: 'Dataset validation and integrity checks',
    what: 'Validate dataset schema, integrity, quality, unusual changes and source consistency before use.',
  },
  'T-003.mit.4': {
    title: 'License and copyright compliance audits',
    what: 'Review dataset licenses, copyright status, permitted use and documentation before including data in the AI lifecycle.',
  },
  'T-004.mit.1': {
    title: 'Data validation and sanitization',
    what: 'Clean, deduplicate and validate training data to reduce poisoning risk before training or fine-tuning.',
  },
  'T-004.mit.2': {
    title: 'Anomaly detection in training data',
    what: 'Detect unusual patterns, records, distributions or source changes that may indicate poisoning, manipulation or compromise.',
  },
  'T-004.mit.3': {
    title: 'Differential privacy (primarily privacy protection, limited effect against poisoning)',
    what: 'Use privacy-preserving training techniques where appropriate to reduce memorization and sensitive-data leakage from training data. This is primarily a privacy control; it limits the influence of individual records but is not a primary defence against poisoning.',
  },
  'T-004.mit.4': {
    title: 'Robust training techniques',
    what: 'Use training and evaluation practices that reduce model sensitivity to poisoned, noisy or adversarial samples.',
  },
  'T-005.mit.1': {
    title: 'Label consistency verification',
    what: 'Review labels for correctness, class consistency and defensibility against the underlying examples.',
    implementation: [
      'Sample labels by class, source and annotator for review.',
      'Compare labels against ground truth, reviewer consensus or adjudication rules.',
      'Track label corrections and unresolved disagreements.',
    ],
    evidence:
      'Label audit report, reviewer notes, correction log, confusion analysis or adjudication record.',
  },
  'T-005.mit.2': {
    title: 'Outlier detection in training samples',
    what: 'Identify samples that materially differ from expected class, source or feature distributions.',
    implementation: [
      'Run statistical and semantic outlier checks on labeled samples.',
      'Review high-impact anomalies before model training.',
      'Document removed, corrected or accepted samples.',
    ],
    evidence:
      'Outlier report, sample review notes, remediation log, clean holdout result or training-data approval.',
  },
  'T-005.mit.3': {
    title: 'Cross-validation with clean holdout sets',
    what: 'Evaluate against clean, trusted holdout data to detect targeted degradation or class-specific manipulation.',
    implementation: [
      'Maintain holdout sets with trusted provenance and stable labels.',
      'Compare training runs against expected class-level behavior.',
      'Escalate deviations before release approval.',
    ],
    evidence:
      'Holdout-set inventory, cross-validation result, class-level evaluation report or release decision.',
  },
  'T-005.mit.4': {
    title: 'Data source diversity',
    what: 'Use multiple trusted data sources so one compromised or biased source cannot dominate model behavior.',
    implementation: [
      'Map data source concentration by class, segment or use case.',
      'Balance sources where concentration creates poisoning or bias risk.',
      'Record source exclusions, exceptions and residual risk.',
    ],
    evidence:
      'Source inventory, diversity analysis, balancing decision, exception record or residual-risk acceptance.',
  },
  'T-006.mit.1': {
    title: 'Model scanning for backdoors',
    what: 'Test model behavior and artifacts for hidden triggers, trojan behavior or suspicious activation patterns.',
  },
  'T-006.mit.2': {
    title: 'Neural cleanse techniques',
    what: 'Use model-analysis techniques to search for compact triggers or anomalous class behavior associated with backdoors.',
  },
  'T-006.mit.3': {
    title: 'Activation clustering analysis',
    what: 'Analyze internal activations to detect clustered behavior that differs from clean or expected samples.',
  },
  'T-006.mit.4': {
    title: 'Train from trusted base models only',
    what: 'Use approved base models with documented provenance, integrity verification and release approval.',
  },
  'T-007.mit.1': {
    title: 'Rate limiting inference APIs',
    what: 'Limit query volume and patterns to make systematic model extraction harder and more detectable.',
  },
  'T-007.mit.2': {
    title: 'Watermarking',
    what: 'Use watermarking to support detection or attribution of unauthorized model copies or generated outputs.',
  },
  'T-007.mit.3': {
    title: 'Model output perturbation',
    what: 'Apply controlled output perturbation where appropriate to make high-fidelity model extraction harder.',
  },
  'T-007.mit.4': {
    title: 'Access control and authentication',
    what: 'Restrict model and inference API access to authenticated, authorized users and services.',
  },
  'T-007.mit.5': {
    title: 'Monitor for extraction patterns',
    what: 'Record and review query volume, coverage, repetition and response harvesting indicators.',
  },
  'T-008.mit.1': {
    title: 'Adversarial training',
    what: 'Train or fine-tune with representative adversarial examples to improve model robustness.',
  },
  'T-008.mit.2': {
    title: 'Input validation and preprocessing',
    what: 'Validate, normalize and constrain inputs before inference to reduce adversarial or malformed input effects.',
  },
  'T-008.mit.3': {
    title: 'Certified or randomised robustness methods and robustness testing',
    what: 'Use certified or randomised robustness methods (for example randomised smoothing) where appropriate and test robustness against adaptive attacks; defensive distillation alone is not considered a reliable defence.',
  },
  'T-008.mit.4': {
    title: 'Ensemble models',
    what: 'Compare outputs across multiple models or decision paths to reduce reliance on a single vulnerable classifier.',
  },
  'T-009.mit.1': {
    title: 'Input sanitization and filtering',
    what: 'Detect, filter or neutralize direct prompt-injection patterns before they can override intended instructions.',
  },
  'T-009.mit.2': {
    title: 'Prompt templates with strict boundaries',
    what: 'Separate user content from system instructions using templates, delimiters and clear instruction hierarchy.',
  },
  'T-009.mit.3': {
    title: 'Output validation',
    what: 'Validate model outputs before downstream use so injected instructions or unsafe content are not executed or trusted.',
  },
  'T-009.mit.4': {
    title: 'Instruction hierarchy enforcement',
    what: 'Ensure higher-priority instructions and policies take precedence over ordinary user prompts.',
  },
};

function localizedEntry(record, language) {
  const entry = record?.[language];
  return entry && typeof entry === 'object' ? entry : null;
}

function sidecarThreatContext(threatId, language) {
  const entry = localizedEntry(MITIGATION_INFO_DETAILS?.threatContext?.[threatId], language);
  if (!entry?.when || !Array.isArray(entry.implementation) || !entry.evidence) return null;
  return entry;
}

function sidecarMitigationDetail(id, language) {
  const entry = localizedEntry(MITIGATION_INFO_DETAILS?.mitigations?.[id], language);
  if (!entry?.title || !entry.what || !Array.isArray(entry.implementation) || !entry.evidence) {
    return null;
  }
  return entry;
}

export function getMitigationInfo(id, options = {}) {
  const detail = MITIGATION_DETAILS[id];
  const threat = id ? id.slice(0, 5) : '';
  const language = normalizeLanguage(options.language);
  const context =
    sidecarThreatContext(threat, language) ||
    (language === 'de'
      ? createGenericContext(threat, language)
      : THREAT_CONTEXT[threat] || createGenericContext(threat, language));
  if (!id || !/^T-\d{3}\.mit\.\d+$/.test(id) || !context) return null;

  const providedTitle = normalizeText(options.label);
  const localized = sidecarMitigationDetail(id, language);
  if (localized && (!providedTitle || sameTitle(localized.title, providedTitle))) {
    return {
      title: providedTitle || normalizeText(localized.title),
      what: normalizeText(localized.what),
      why: normalizeText(localized.why) || null,
      when: context.when,
      implementation: [...localized.implementation],
      evidence: localized.evidence,
    };
  }

  const detailMatchesLabel = detail && (!providedTitle || sameTitle(detail.title, providedTitle));
  const title = providedTitle || detail?.title || 'Mitigation guidance';
  const useDetail = language !== 'de' && detailMatchesLabel;

  return {
    title,
    why: null,
    what: enrichWhatForThreat(
      language === 'de'
        ? describeMitigationLocalized(title, language)
        : useDetail
          ? detail?.what
          : describeMitigation(title),
      threat,
      context,
      language,
    ),
    when: language === 'de' ? context.when : (useDetail ? detail?.when : null) || context.when,
    implementation:
      language === 'de'
        ? createGenericImplementation(title, language)
        : (useDetail ? detail?.implementation : null) ||
          (providedTitle ? createGenericImplementation(title, language) : context.implementation),
    evidence:
      language === 'de'
        ? createGenericEvidence(title, language)
        : (useDetail ? detail?.evidence : null) ||
          (providedTitle ? createGenericEvidence(title, language) : context.evidence),
  };
}
