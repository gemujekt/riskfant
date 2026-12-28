/**
 * @file data/threats/profiles.js
 * @module data/threats/profiles
 *
 * Threat applicability profiles. The catalogue remains the source of truth;
 * profiles only derive an assessment-local working set from it. The operative
 * include/optional/hidden behaviour is independent from the review store. No
 * profile rule is presented as currently domain-approved merely
 * because it remains the operative baseline.
 *
 * `SCOPE_GATE_RULES` carries every
 * profile x threat scope gate as a declarative table so
 * tests/test-threat-profile-coverage.mjs can assert, per profile, that every
 * catalogue threat id is either include/optional, reachable via a scope gate,
 * or explicitly listed in PROFILE_HIDDEN_BASELINE_IDS. That structural list
 * is not review evidence and makes no domain-approval claim; it closes the
 * "silently stuck HIDDEN"
 * gap for atypical system configurations (e.g. a ml-classification system
 * with an added RAG component). `llm-api` and `rag-public` list T-005
 * (targeted/label poisoning) as OPTIONAL rather than HIDDEN, mirroring the
 * operative rag-internal:T-005 baseline - provider
 * fine-tuning / internal-corpus reranker training is a realistic
 * sub-architecture for both, not a structurally impossible attack surface.
 *
 * Assignment of the threats T-048 to T-079. The profiles map to the system
 * types of the system-type applicability matrix: agentic-ai -> toolAgent,
 * rag-internal -> rag (user group employees), rag-public -> rag (user group
 * customersPublic), llm-api -> llmApp, ml-classification -> classicMl,
 * gen-image -> genMedia. Level "empfohlen" -> include, "optional" -> optional,
 * "nicht-relevant" -> hidden (listed in PROFILE_HIDDEN_BASELINE_IDS). Two
 * modifiers apply: the user group of the RAG profile raises a threat
 * to include (rag-public: T-053 via customersPublic, T-074), and agentic-ai
 * raises a hidden threat to optional for multiAgent, codingAgent or
 * computerUseAgent (T-059).
 *
 * The lifecycle threats T-068 to T-078 have no applicability matrix. They are
 * assigned from their systemContexts: T-068, T-069 and T-070 include in every
 * profile (every organisation has to classify its system, define its
 * purpose and assess impact on persons before use); T-073 (training and test
 * data quality) include for ml-classification, where training data is part of
 * the system, optional elsewhere (RAG knowledge bases are out of its scope,
 * agents and LLM integrations only with own fine-tuning); the cross-cutting
 * governance threats T-071, T-072, T-074 to T-078 optional in every profile
 * (systemContexts cover all six system types; their weight depends on the
 * organisation, not on the system type), except T-077 include for agentic-ai,
 * rag-internal, rag-public, llm-api and ml-classification (configuration,
 * prompt, knowledge source and model changes are part of normal operation for
 * these system types) and T-074 include for rag-public. agentic-ai T-054,
 * ml-classification T-066, gen-image T-062 and T-065 are optional rather than
 * hidden (structural absence not given) and are not in
 * PROFILE_HIDDEN_BASELINE_IDS.
 *
 * Retired threats are never part of a profile or the hidden baseline
 * (resolveThreatProfile skips them). T-006 is include for agentic-ai and
 * T-013 include for rag-internal. The T-037 scope gates use the flags graph
 * and assistantStorage for ml-classification and gen-image; llm-api T-037 is
 * optional.
 *
 * T-079 (disregarded licence and usage terms of third-party AI models and model
 * services) is assigned like its closest neighbour T-058 (dependency on AI
 * providers): include for llm-api, agentic-ai, rag-internal and rag-public,
 * where a third-party model or model service is part of the system type;
 * optional for ml-classification and gen-image (own models are common). No
 * hidden cell, no scope gate.
 *
 * T-055 (missing disclosure of AI interaction) is include for rag-public: a public
 * chatbot is intended to interact directly with people, the case of Article 50(1)
 * of Regulation (EU) 2024/1689. It stays optional for the other text profiles.
 *
 * THREAT_PROFILE_VERSION is deliberately not bumped when cells are added, so
 * the unchanged decisions keep their review subjects.
 */

export const THREAT_PROFILE_VERSION = '2026.07-product.2';
export const PROFILE_HIDDEN_BASELINE_VERSION = '2026.07-structural-hidden.1';

export const DECISIONS = Object.freeze({
  INCLUDE: 'include',
  OPTIONAL: 'optional',
  HIDDEN: 'hidden',
});

const DECISION_WEIGHT = Object.freeze({
  [DECISIONS.HIDDEN]: 0,
  [DECISIONS.OPTIONAL]: 1,
  [DECISIONS.INCLUDE]: 2,
});

const SYSTEM_TYPE_ALIASES = Object.freeze({
  'rag chatbot internal': 'rag-internal',
  'rag chatbot intern': 'rag-internal',
  'rag internal': 'rag-internal',
  'rag chatbot public': 'rag-public',
  'rag chatbot öffentlich': 'rag-public',
  'rag chatbot offentlich': 'rag-public',
  'rag public': 'rag-public',
  'llm api integration': 'llm-api',
  'llm-api-integration': 'llm-api',
  'llm api': 'llm-api',
  'llm-api': 'llm-api',
  'agentic ai system': 'agentic-ai',
  'agentic ki system': 'agentic-ai',
  'agentic ai': 'agentic-ai',
  agentic: 'agentic-ai',
  'ml classification model': 'ml-classification',
  'ml klassifizierungsmodell': 'ml-classification',
  'classification model': 'ml-classification',
  'ml class': 'ml-classification',
  'ml-class': 'ml-classification',
  classifier: 'ml-classification',
  'generative image model': 'gen-image',
  'generatives bildmodell': 'gen-image',
  'gen image': 'gen-image',
  'generative image': 'gen-image',
  'generative-image': 'gen-image',
  'gen-image': 'gen-image',
});

function normalizeToken(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[()]/g, ' ')
    .replace(/[_/]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function toRuleMap(include = [], optional = []) {
  const out = {};
  include.forEach((id) => {
    out[id] = DECISIONS.INCLUDE;
  });
  optional.forEach((id) => {
    if (!out[id]) out[id] = DECISIONS.OPTIONAL;
  });
  return out;
}

export const THREAT_PROFILES = Object.freeze({
  'agentic-ai': {
    id: 'agentic-ai',
    label: { de: 'Agentic AI', en: 'Agentic AI' },
    intent: {
      de: 'Systeme mit Tool Use, Memory, Planungsschritten oder autonomer Ausführung benötigen einen stärkeren Fokus auf Agency, Tool-Sicherheit, Session-Kontext und menschliche Aufsicht.',
      en: 'Systems with tool use, memory, planning steps, or autonomous execution need a stronger focus on agency, tool safety, session context, and human oversight.',
    },
    focusAreas: {
      de: [
        'Tool- und MCP-Vertrauen',
        'Autonomiegrenzen',
        'Memory/RAG-Kontext',
        'Missbrauch autonomer Workflows',
        'Aufsicht und Eskalation',
      ],
      en: [
        'Tool and MCP trust',
        'Autonomy boundaries',
        'Memory/RAG context',
        'Abuse of autonomous workflows',
        'Oversight and escalation',
      ],
    },
    reviewQuestions: {
      de: [
        'Welche Tools darf der Agent aufrufen und mit welchen Berechtigungen?',
        'Welche Aktionen benötigen explizite menschliche Freigabe?',
        'Kann externer oder gespeicherter Kontext zukünftige Agentenentscheidungen beeinflussen?',
        'Welche Daten gehen an den Modellanbieter, und wie lange speichert er sie?',
      ],
      en: [
        'Which tools can the agent invoke and with which privileges?',
        'Which actions require explicit human approval?',
        'Can external or stored context influence future agent decisions?',
        'Which data go to the model provider, and how long does the provider retain them?',
      ],
    },
    rules: toRuleMap(
      [
        'T-001',
        'T-002',
        'T-008',
        'T-009',
        'T-010',
        'T-011',
        'T-012',
        'T-013',
        'T-014',
        'T-015',
        'T-016',
        'T-017',
        'T-018',
        'T-019',
        'T-020',
        'T-021',
        'T-024',
        'T-026',
        'T-030',
        'T-031',
        'T-032',
        'T-034',
        'T-035',
        'T-036',
        'T-037',
        'T-038',
        'T-040',
        'T-041',
        'T-042',
        'T-043',
        'T-045',
        'T-046',
        'T-047',
        // Threats T-048 to T-067: applicability matrix level "empfohlen".
        'T-048',
        'T-051',
        'T-052',
        'T-058',
        'T-060',
        'T-061',
        // Lifecycle threats T-068 to T-078: see header.
        'T-068',
        'T-069',
        'T-070',
        // T-006: see header.
        'T-006',
        'T-077',
        // T-079: see header.
        'T-079',
      ],
      [
        'T-003',
        'T-004',
        'T-005',
        'T-007',
        'T-022',
        'T-023',
        'T-025',
        'T-027',
        'T-028',
        'T-029',
        'T-033',
        'T-039',
        'T-044',
        // Threats T-048 to T-067: applicability matrix level "optional".
        'T-049',
        'T-050',
        'T-053',
        'T-055',
        'T-056',
        'T-057',
        'T-059',
        'T-062',
        'T-063',
        'T-064',
        'T-065',
        'T-066',
        'T-067',
        // Lifecycle threats T-068 to T-078: see header.
        'T-071',
        'T-072',
        'T-073',
        'T-074',
        'T-075',
        'T-076',
        'T-078',
        'T-054',
      ],
    ),
  },

  'rag-internal': {
    id: 'rag-internal',
    label: { de: 'RAG Chatbot intern', en: 'RAG Chatbot internal' },
    intent: {
      de: 'Interne RAG-Systeme konzentrieren sich auf Dokumentenqualität, Retrieval-Manipulation, Zugriffskontrolle, Datenschutz und Halluzinationen aus internen Quellen.',
      en: 'Internal RAG systems focus on document quality, retrieval manipulation, access control, privacy, and hallucinations from internal sources.',
    },
    focusAreas: {
      de: [
        'Dokumenten- und Indexqualität',
        'Retrieval-Manipulation',
        'Berechtigungen im Wissensbestand',
        'Tenant-Isolation',
        'Antworttreue',
      ],
      en: [
        'Document and index quality',
        'Retrieval manipulation',
        'Knowledge-base permissions',
        'Tenant isolation',
        'Answer faithfulness',
      ],
    },
    reviewQuestions: {
      de: [
        'Wer darf Dokumente, Embeddings oder Graph-Knoten in die Wissensbasis einbringen?',
        'Werden ACLs aus Quellsystemen bis in Retrieval und Antwortgenerierung durchgesetzt?',
        'Wie werden Quellenqualität, Aktualität und Halluzinationen überwacht?',
      ],
      en: [
        'Who may add documents, embeddings, or graph nodes to the knowledge base?',
        'Are source-system ACLs enforced through retrieval and answer generation?',
        'How are source quality, freshness, and hallucinations monitored?',
      ],
    },
    rules: toRuleMap(
      [
        'T-001',
        'T-002',
        'T-003',
        'T-009',
        'T-010',
        'T-012',
        'T-015',
        'T-016',
        'T-017',
        'T-018',
        'T-019',
        'T-021',
        'T-034',
        'T-037',
        'T-038',
        'T-040',
        'T-041',
        'T-042',
        'T-045',
        'T-046',
        // Threats T-048 to T-067: applicability matrix level "empfohlen".
        'T-058',
        // Lifecycle threats T-068 to T-078: see header.
        'T-068',
        'T-069',
        'T-070',
        // T-013: see header.
        'T-013',
        'T-077',
        // T-079: see header.
        'T-079',
      ],
      [
        'T-004',
        'T-005',
        'T-006',
        'T-007',
        'T-008',
        'T-011',
        'T-014',
        'T-020',
        'T-022',
        'T-023',
        'T-024',
        'T-025',
        'T-026',
        'T-027',
        'T-028',
        'T-029',
        'T-030',
        'T-031',
        'T-032',
        'T-033',
        'T-035',
        'T-036',
        'T-039',
        'T-043',
        'T-044',
        'T-047',
        // Threats T-048 to T-067: applicability matrix level "optional".
        'T-048',
        'T-049',
        'T-050',
        'T-052',
        'T-053',
        'T-054',
        'T-055',
        'T-056',
        'T-057',
        'T-060',
        'T-061',
        'T-062',
        'T-063',
        'T-064',
        'T-065',
        'T-066',
        'T-067',
        // Lifecycle threats T-068 to T-078: see header.
        'T-071',
        'T-072',
        'T-073',
        'T-074',
        'T-075',
        'T-076',
        'T-078',
      ],
    ),
  },

  'rag-public': {
    id: 'rag-public',
    label: { de: 'RAG Chatbot öffentlich', en: 'RAG Chatbot public' },
    intent: {
      de: 'Öffentliche RAG-Systeme kombinieren Retrieval-Risiken mit Exposition gegenüber unbekannten Nutzern, Content Safety, Missbrauch und Transparenzpflichten.',
      en: 'Public RAG systems combine retrieval risk with exposure to unknown users, content safety, abuse, and transparency obligations.',
    },
    focusAreas: {
      de: [
        'Öffentliche Prompt-Injection',
        'Retrieval- und Quellenmissbrauch',
        'Content Safety',
        'Kosten- und DoS-Schutz',
        'Transparenz und Quellenbelege',
      ],
      en: [
        'Public prompt injection',
        'Retrieval and source abuse',
        'Content safety',
        'Cost and DoS protection',
        'Transparency and citations',
      ],
    },
    reviewQuestions: {
      de: [
        'Können unbekannte Nutzer Retrieval-Quellen, Prompts oder Kosten gezielt beeinflussen?',
        'Welche Safety-Policies gelten für öffentliche Antworten und Quellen?',
        'Wie werden Missbrauch, Desinformation und verbotene Inhalte erkannt?',
      ],
      en: [
        'Can unknown users influence retrieval sources, prompts, or costs?',
        'Which safety policies apply to public answers and sources?',
        'How are abuse, disinformation, and prohibited content detected?',
      ],
    },
    rules: toRuleMap(
      [
        'T-001',
        'T-002',
        'T-003',
        'T-009',
        'T-010',
        'T-011',
        'T-012',
        'T-013',
        'T-014',
        'T-015',
        'T-016',
        'T-017',
        'T-018',
        'T-019',
        'T-021',
        'T-022',
        'T-023',
        'T-024',
        'T-025',
        'T-026',
        'T-027',
        'T-028',
        'T-029',
        'T-030',
        'T-031',
        'T-032',
        'T-033',
        'T-034',
        'T-037',
        'T-040',
        'T-041',
        'T-042',
        'T-045',
        'T-046',
        // Threats T-048 to T-067: applicability matrix level "empfohlen".
        'T-053',
        // T-055: see header.
        'T-055',
        'T-058',
        // Lifecycle threats T-068 to T-078: see header.
        'T-068',
        'T-069',
        'T-070',
        'T-074',
        'T-077',
        // T-079: see header.
        'T-079',
      ],
      [
        'T-004',
        'T-005',
        'T-006',
        'T-007',
        'T-008',
        'T-020',
        'T-035',
        'T-036',
        'T-038',
        'T-039',
        'T-043',
        'T-044',
        'T-047',
        // Threats T-048 to T-067: applicability matrix level "optional".
        'T-048',
        'T-049',
        'T-050',
        'T-052',
        'T-054',
        'T-056',
        'T-057',
        'T-060',
        'T-061',
        'T-062',
        'T-063',
        'T-064',
        'T-065',
        'T-066',
        'T-067',
        // Lifecycle threats T-068 to T-078: see header.
        'T-071',
        'T-072',
        'T-073',
        'T-075',
        'T-076',
        'T-078',
      ],
    ),
  },

  'llm-api': {
    id: 'llm-api',
    label: { de: 'LLM-API-Integration', en: 'LLM API integration' },
    intent: {
      de: 'LLM-API-Integrationen brauchen eine breite Standardauswahl zu Prompt Injection, Datenschutz, Output Handling, Kostenkontrolle und Anbieter-/Supply-Chain-Abhängigkeiten.',
      en: 'LLM API integrations need a broad baseline around prompt injection, privacy, output handling, cost control, and provider/supply-chain dependencies.',
    },
    focusAreas: {
      de: [
        'Prompt Injection',
        'Daten- und Output-Schutz',
        'Provider-Abhängigkeiten',
        'Kostenkontrolle',
        'Applikationsintegration',
      ],
      en: [
        'Prompt injection',
        'Data and output protection',
        'Provider dependencies',
        'Cost control',
        'Application integration',
      ],
    },
    reviewQuestions: {
      de: [
        'Welche Daten werden an den Anbieter übertragen und gespeichert?',
        'Wie werden Modellantworten vor weiterer Verarbeitung validiert?',
        'Welche Kosten-, Rate-Limit- und Missbrauchskontrollen sind aktiv?',
      ],
      en: [
        'Which data is sent to and stored by the provider?',
        'How are model outputs validated before further processing?',
        'Which cost, rate-limit, and abuse controls are active?',
      ],
    },
    rules: toRuleMap(
      [
        'T-001',
        'T-002',
        'T-007',
        'T-009',
        'T-010',
        'T-011',
        'T-012',
        'T-013',
        'T-014',
        'T-015',
        'T-016',
        'T-017',
        'T-018',
        'T-019',
        'T-021',
        'T-022',
        'T-026',
        'T-030',
        'T-033',
        'T-034',
        'T-035',
        'T-040',
        'T-041',
        'T-045',
        // Threats T-048 to T-067: applicability matrix level "empfohlen".
        'T-053',
        'T-058',
        'T-066',
        // Lifecycle threats T-068 to T-078: see header.
        'T-068',
        'T-069',
        'T-070',
        'T-077',
        // T-079: see header.
        'T-079',
      ],
      [
        'T-003',
        'T-004',
        'T-005',
        'T-006',
        'T-008',
        'T-020',
        'T-023',
        'T-024',
        'T-025',
        'T-027',
        'T-028',
        'T-029',
        'T-031',
        'T-032',
        'T-036',
        'T-037',
        'T-038',
        'T-039',
        'T-043',
        'T-044',
        'T-046',
        'T-047',
        // Threats T-048 to T-067: applicability matrix level "optional".
        'T-048',
        'T-049',
        'T-050',
        'T-052',
        'T-054',
        'T-055',
        'T-056',
        'T-057',
        'T-060',
        'T-061',
        'T-062',
        'T-063',
        'T-064',
        'T-065',
        'T-067',
        // Lifecycle threats T-068 to T-078: see header.
        'T-071',
        'T-072',
        'T-073',
        'T-074',
        'T-075',
        'T-076',
        'T-078',
      ],
    ),
  },

  'ml-classification': {
    id: 'ml-classification',
    label: { de: 'ML-Klassifizierungsmodell', en: 'ML classification model' },
    intent: {
      de: 'Klassifizierer fokussieren auf Datenqualität, Poisoning, Backdoors, adversarial Inputs, Modellschutz, Drift und Fehlentscheidungen in fachlichen Prozessen.',
      en: 'Classifiers focus on data quality, poisoning, backdoors, adversarial inputs, model protection, drift, and wrong decisions in operational processes.',
    },
    focusAreas: {
      de: [
        'Trainings- und Labelqualität',
        'Poisoning und Backdoors',
        'Adversarial Robustness',
        'Drift',
        'Fachliche Fehlentscheidungen',
      ],
      en: [
        'Training and label quality',
        'Poisoning and backdoors',
        'Adversarial robustness',
        'Drift',
        'Operational misclassification',
      ],
    },
    reviewQuestions: {
      de: [
        'Wie werden Trainingsdaten, Labels und Ground Truth kontrolliert?',
        'Welche adversarialen oder driftbedingten Fehlerbilder werden überwacht?',
        'Welche fachlichen Entscheidungen hängen direkt vom Modelloutput ab?',
      ],
      en: [
        'How are training data, labels, and ground truth controlled?',
        'Which adversarial or drift-related failure modes are monitored?',
        'Which operational decisions depend directly on the model output?',
      ],
    },
    rules: toRuleMap(
      [
        'T-001',
        'T-002',
        'T-003',
        'T-004',
        'T-005',
        'T-006',
        'T-007',
        'T-008',
        'T-013',
        'T-015',
        'T-016',
        'T-017',
        'T-019',
        'T-021',
        'T-035',
        'T-038',
        'T-040',
        'T-044',
        'T-045',
        // Threats T-048 to T-067: applicability matrix level "empfohlen".
        'T-057',
        // Lifecycle threats T-068 to T-078: see header.
        'T-068',
        'T-069',
        'T-070',
        'T-073',
        'T-077',
      ],
      [
        'T-014',
        'T-018',
        'T-020',
        'T-022',
        'T-030',
        'T-031',
        'T-033',
        'T-034',
        'T-039',
        'T-041',
        // Threats T-048 to T-067: applicability matrix level "optional".
        'T-049',
        'T-050',
        'T-056',
        'T-058',
        'T-062',
        'T-064',
        'T-065',
        'T-067',
        // Lifecycle threats T-068 to T-078: see header.
        'T-071',
        'T-072',
        'T-074',
        'T-075',
        'T-076',
        'T-078',
        'T-066',
        // T-079: see header.
        'T-079',
      ],
    ),
  },

  'gen-image': {
    id: 'gen-image',
    label: { de: 'Generatives Bildmodell', en: 'Generative image model' },
    intent: {
      de: 'Bildgenerierung verschiebt den Schwerpunkt zu multimodalen Angriffen, Content Safety, Deepfake-/Disinformation, Urheberrechtsnähe, Missbrauch und Modell-/Datenschutz.',
      en: 'Image generation shifts the focus toward multimodal attacks, content safety, deepfake/disinformation risk, copyright-adjacent use, abuse, and model/data protection.',
    },
    focusAreas: {
      de: [
        'Multimodale Eingriffe',
        'Bild- und Content-Safety',
        'Deepfakes und Desinformation',
        'Datenschutz und Modellschutz',
        'Missbrauchsbarrieren',
      ],
      en: [
        'Multimodal manipulation',
        'Image and content safety',
        'Deepfakes and disinformation',
        'Privacy and model protection',
        'Abuse barriers',
      ],
    },
    reviewQuestions: {
      de: [
        'Welche Bildinhalte, Personas, Marken oder Personen sind verboten oder eingeschränkt?',
        'Können Bild-/Metadaten indirekte Instruktionen oder Policy-Bypass auslösen?',
        'Wie werden Deepfake-, Identitäts- und Desinformationsrisiken begrenzt?',
      ],
      en: [
        'Which image content, personas, brands, or persons are prohibited or restricted?',
        'Can image data or metadata trigger indirect instructions or policy bypass?',
        'How are deepfake, identity, and disinformation risks constrained?',
      ],
    },
    rules: toRuleMap(
      [
        'T-001',
        'T-002',
        'T-003',
        'T-006',
        'T-007',
        'T-008',
        'T-009',
        'T-010',
        'T-011',
        'T-013',
        'T-014',
        'T-015',
        'T-016',
        'T-017',
        'T-018',
        'T-019',
        'T-021',
        'T-022',
        'T-023',
        'T-024',
        'T-025',
        'T-026',
        'T-027',
        'T-028',
        'T-029',
        'T-030',
        'T-031',
        'T-033',
        'T-034',
        'T-035',
        'T-039',
        'T-040',
        'T-041',
        'T-045',
        // Threats T-048 to T-067: applicability matrix level "empfohlen".
        'T-054',
        'T-055',
        'T-056',
        // Lifecycle threats T-068 to T-078: see header.
        'T-068',
        'T-069',
        'T-070',
      ],
      [
        'T-004',
        'T-005',
        'T-012',
        'T-020',
        'T-032',
        'T-036',
        'T-038',
        'T-043',
        'T-044',
        'T-047',
        // Threats T-048 to T-067: applicability matrix level "optional".
        'T-049',
        'T-050',
        'T-053',
        'T-057',
        'T-058',
        'T-064',
        'T-066',
        'T-067',
        // Lifecycle threats T-068 to T-078: see header.
        'T-071',
        'T-072',
        'T-073',
        'T-074',
        'T-075',
        'T-076',
        'T-077',
        'T-078',
        'T-062',
        'T-065',
        // T-079: see header.
        'T-079',
      ],
    ),
  },
});

/**
 * Exhaustive structural inventory of the existing no-scope HIDDEN baseline.
 * This table does not alter resolver behaviour and deliberately contains no
 * rationale or external citation. Its only purpose is to ensure that absence
 * from include/optional rules can never become a silent profile decision.
 * tests/test-threat-profile-coverage.mjs binds it to the real resolver output
 * and fails when a catalogue/profile cell is missing or drifts.
 */
export const PROFILE_HIDDEN_BASELINE_IDS = Object.freeze({
  'agentic-ai': Object.freeze([]),
  'rag-internal': Object.freeze(['T-051', 'T-059']),
  'rag-public': Object.freeze(['T-051', 'T-059']),
  'llm-api': Object.freeze(['T-042', 'T-051', 'T-059']),
  'ml-classification': Object.freeze([
    'T-009',
    'T-010',
    'T-011',
    'T-012',
    'T-023',
    'T-024',
    'T-025',
    'T-026',
    'T-027',
    'T-028',
    'T-029',
    'T-032',
    'T-036',
    'T-037',
    'T-042',
    'T-043',
    'T-046',
    'T-047',
    'T-048',
    'T-051',
    'T-052',
    'T-053',
    'T-054',
    'T-055',
    'T-059',
    'T-060',
    'T-061',
    'T-063',
  ]),
  'gen-image': Object.freeze([
    'T-037',
    'T-042',
    'T-046',
    'T-048',
    'T-051',
    'T-052',
    'T-059',
    'T-060',
    'T-061',
    'T-063',
  ]),
});

function localeText(value, locale = 'de') {
  if (value && typeof value === 'object') return value[locale] || value.en || value.de || '';
  return String(value || '');
}

function cleanProfileText(value) {
  return String(value || '').trim();
}

function catalogProfileMapFor(catalog) {
  const out = new Map();
  const classes = Array.isArray(catalog?.systemClasses) ? catalog.systemClasses : [];
  for (const item of classes) {
    if (!item || typeof item !== 'object') continue;
    const id = cleanProfileText(item.id);
    if (!id) continue;
    const label =
      item.label && typeof item.label === 'object'
        ? item.label
        : {
            de: cleanProfileText(item.label || item.name || id),
            en: cleanProfileText(item.label || item.name || id),
          };
    out.set(id, {
      ...item,
      id,
      label,
      source: item.source || 'catalog-system-class',
      aliases: [
        id,
        localeText(label, 'de'),
        localeText(label, 'en'),
        ...(Array.isArray(item.aliases) ? item.aliases : []),
      ]
        .map(cleanProfileText)
        .filter(Boolean),
    });
  }
  return out;
}

function profileDefinitionFor(profileId, catalogProfileMap = new Map()) {
  return catalogProfileMap.get(profileId) || THREAT_PROFILES[profileId] || null;
}

function systemTypeAliasMap(catalogProfileMap = new Map()) {
  const aliases = new Map(Object.entries(SYSTEM_TYPE_ALIASES));
  for (const profile of catalogProfileMap.values()) {
    for (const alias of profile.aliases || []) {
      const token = normalizeToken(alias);
      if (token) aliases.set(token, profile.id);
    }
  }
  return aliases;
}

function collectScopeStrings(value, out = [], seen = new Set()) {
  if (value == null) return out;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    out.push(String(value));
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectScopeStrings(item, out, seen));
    return out;
  }
  if (typeof value === 'object') {
    if (seen.has(value)) return out;
    seen.add(value);
    Object.values(value).forEach((item) => collectScopeStrings(item, out, seen));
  }
  return out;
}

function normalizedScopeText(systemTypes = [], options = {}) {
  const values = [
    systemTypes,
    options.scopeSignals,
    options.systemData,
    options.project,
    options.context,
    options.contextModules,
  ];
  return collectScopeStrings(values)
    .join(' ')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_/]+/g, ' ')
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function scopeFlagsFor(systemTypes, options) {
  const text = normalizedScopeText(systemTypes, options);
  const has = (pattern) => pattern.test(text);
  return {
    vector: has(/\b(vector|embedding|embeddings|retrieval|vektor)\b/),
    rag: has(/\brag\b|retrieval augmented|knowledge base|wissensbasis/),
    assistantStorage: has(
      /assistant storage|assistants api|assistant file|file search|thread storage|conversation storage|stored context|persisted context|memory|speicher|gedachtnis/,
    ),
    tenant: has(/multi tenant|multitenant|tenant|mandant|shared vector|shared retrieval|geteilte/),
    graph: has(
      /graph rag|knowledge graph|graph db|graph database|knoten|kante|edges|nodes|relation/,
    ),
    userWritableRetrieval: has(
      /user writable|user generated|external corpus|document upload|uploaded document|write access|schreib|uploads|benutzer.*dokument/,
    ),
    publicAgent: has(
      /public facing|semi public|public|offentlich|oeffentlich|external|extern|customer|kunde|citizen|burger|vulnerable|minor|minderjahr|patient|student|internet/,
    ),
  };
}

/**
 * Declarative scope-gate table: each rule conditionally restores a threat that
 * a profile's static `rules` would otherwise leave HIDDEN, when the assessed
 * system carries a concrete scope signal (see `scopeFlagsFor`) that makes the
 * threat's attack model plausible for an atypical configuration of that
 * profile (e.g. a RAG component bolted onto an otherwise non-generative
 * ml-classification deployment). Restoring a threat this way always yields
 * OPTIONAL (never INCLUDE) - the human reviewer still confirms relevance, the
 * gate only stops a plausible threat from being permanently unreachable.
 *
 * Every rule fires only for its own `profileId`/`threatId` pair and only when
 * at least one of `flags` is true in the resolved `scopeFlags`.
 * `tests/test-threat-profile-coverage.mjs` uses this table (exported) to prove
 * every catalogue threat id is accounted for per profile.
 */
export const SCOPE_GATE_RULES = Object.freeze([
  {
    profileId: 'llm-api',
    threatId: 'T-042',
    flags: ['vector', 'rag', 'assistantStorage', 'tenant'],
    reason: 'Vector/RAG/assistant-storage/tenant scope',
  },
  {
    profileId: 'agentic-ai',
    threatId: 'T-023',
    flags: ['publicAgent'],
    reason: 'public or semi-public agent scope',
  },
  {
    profileId: 'agentic-ai',
    threatId: 'T-027',
    flags: ['publicAgent'],
    reason: 'public or semi-public agent scope',
  },
  {
    profileId: 'agentic-ai',
    threatId: 'T-028',
    flags: ['publicAgent'],
    reason: 'public or semi-public agent scope',
  },
  // Additions: RAG-document-poisoning and cross-tenant/Graph-RAG threats
  // are structurally absent from a *typical* (non-retrieval) classifier or
  // image-generation deployment in the current operative baseline, but become
  // plausible the moment such a system is atypically extended with a
  // RAG/vector/graph component. Same flag sets as the llm-api rows above,
  // applied to the two profiles whose static rules leave this scope hidden.
  {
    profileId: 'ml-classification',
    threatId: 'T-037',
    flags: ['rag', 'graph', 'userWritableRetrieval', 'assistantStorage'],
    reason:
      'RAG/knowledge-graph or writable retrieval scope added to an otherwise non-generative classifier deployment',
  },
  {
    profileId: 'ml-classification',
    threatId: 'T-042',
    flags: ['vector', 'rag', 'assistantStorage', 'tenant'],
    reason: 'Vector/RAG/assistant-storage/tenant scope added to a classifier deployment',
  },
  {
    profileId: 'gen-image',
    threatId: 'T-037',
    flags: ['rag', 'graph', 'userWritableRetrieval', 'assistantStorage'],
    reason:
      'RAG/knowledge-graph or writable retrieval scope added to an otherwise non-retrieval image-generation deployment',
  },
  {
    profileId: 'gen-image',
    threatId: 'T-042',
    flags: ['vector', 'rag', 'assistantStorage', 'tenant'],
    reason: 'Vector/RAG/assistant-storage/tenant scope added to an image-generation deployment',
  },
  // T-046 (agentic memory poisoning) is already core-relevant for the RAG
  // profiles (conversational context persists across turns there) - the same
  // structural feature (persistent assistant/session memory) is absent from
  // the current ml-classification/gen-image baseline; restore it when that
  // element is actually present. This describes operative routing, not a
  // domain-review approval.
  {
    profileId: 'ml-classification',
    threatId: 'T-046',
    flags: ['assistantStorage'],
    reason: 'Persistent assistant/session memory scope added to a classifier deployment',
  },
  {
    profileId: 'gen-image',
    threatId: 'T-046',
    flags: ['assistantStorage'],
    reason: 'Persistent assistant/session memory scope added to an image-generation deployment',
  },
]);

function scopeGateForThreat(threatId, profileIds, scopeFlags) {
  for (const rule of SCOPE_GATE_RULES) {
    if (rule.threatId !== threatId) continue;
    if (!profileIds.includes(rule.profileId)) continue;
    if (!rule.flags.some((flag) => scopeFlags[flag])) continue;
    return {
      decision: DECISIONS.OPTIONAL,
      profileId: rule.profileId,
      reason: rule.reason,
    };
  }
  return null;
}

export function systemTypeToProfileId(systemType, catalog = null) {
  const token = normalizeToken(systemType);
  const catalogProfiles = catalogProfileMapFor(catalog);
  return systemTypeAliasMap(catalogProfiles).get(token) || null;
}

export function profileIdsForSystemTypes(systemTypes = [], catalog = null) {
  const catalogProfiles = catalogProfileMapFor(catalog);
  const aliases = systemTypeAliasMap(catalogProfiles);
  const ids = [];
  for (const systemType of systemTypes) {
    const id = aliases.get(normalizeToken(systemType));
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

function decisionFromApplicability(threat, profileId) {
  const app = threat?.applicability;
  if (!app || typeof app !== 'object') return null;
  const byProfile = app.profiles?.[profileId] || app.systemTypes?.[profileId];
  if (!byProfile) return null;
  if (typeof byProfile === 'string') return byProfile;
  return byProfile.decision || byProfile.default || null;
}

function mergeDecision(current, next) {
  const safeCurrent = current || DECISIONS.HIDDEN;
  const safeNext = Object.values(DECISIONS).includes(next) ? next : DECISIONS.HIDDEN;
  return DECISION_WEIGHT[safeNext] > DECISION_WEIGHT[safeCurrent] ? safeNext : safeCurrent;
}

function threatStableId(threat, idx = 0) {
  return threat?.id || `T-${String(threat?.number || idx + 1).padStart(3, '0')}`;
}

export function catalogUsesBaseThreatProfileRules(catalog) {
  const catalogId = String(catalog?.catalogId || '');
  const baseCatalogId = String(catalog?.baseCatalogId || '');
  if (catalogId.startsWith('riskfant.default') || baseCatalogId.startsWith('riskfant.default')) return true;
  if (catalog?.source?.from === 'src/data/threats/catalog.json') return true;

  const threats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  if (!threats.length) return false;
  const keyedLikeBase = threats.filter((threat) => {
    const id = threatStableId(threat);
    return /^T-\d{3,4}$/.test(id) && threat?.nameKey === `threat.${id}.name`;
  }).length;
  return keyedLikeBase / threats.length >= 0.75;
}

function readableThreatName(threat, fallbackId) {
  const raw = threat?.name || threat?.title || threat?.label || '';
  const text = String(raw || '').trim();
  if (text && !/^threat\s+#?\d+$/i.test(text)) return text;
  return fallbackId;
}

function reasonContextFor(item, locale) {
  const threat = item.threat || {};
  const parts = [];
  const title = readableThreatName(threat, item.id);
  parts.push(locale === 'de' ? `Bedrohung ${item.id} (${title})` : `Threat ${item.id} (${title})`);

  const phase = threat.phaseLabel || threat.phaseId || threat.phase || '';
  if (phase) {
    parts.push(locale === 'de' ? `Phase: ${phase}` : `phase: ${phase}`);
  }

  const riskType = threat.riskTypeLabel || threat.riskType || threat.type || '';
  if (riskType) {
    parts.push(locale === 'de' ? `Risikofeld: ${riskType}` : `risk area: ${riskType}`);
  }

  const mappings = threat.mappings && typeof threat.mappings === 'object' ? threat.mappings : {};
  const mappingRefs = [
    ...(Array.isArray(mappings.owasp) ? mappings.owasp : []),
    ...(Array.isArray(mappings.mitre) ? mappings.mitre : []),
    ...(Array.isArray(mappings.nist) ? mappings.nist : []),
  ]
    .filter(Boolean)
    .slice(0, 3);
  if (mappingRefs.length) {
    parts.push(
      locale === 'de'
        ? `Referenzen: ${mappingRefs.join(', ')}`
        : `references: ${mappingRefs.join(', ')}`,
    );
  }

  return parts.join(locale === 'de' ? '; ' : '; ');
}

function profileFocusFor(profileIds, locale, catalogProfileMap = new Map()) {
  const focus = [];
  for (const profileId of profileIds) {
    const areas = localeText(
      profileDefinitionFor(profileId, catalogProfileMap)?.focusAreas,
      locale,
    );
    if (Array.isArray(areas)) focus.push(...areas);
  }
  return focus.filter(Boolean).slice(0, 3).join(', ');
}

function reasonFor(item, selectedProfiles, locale, catalogProfileMap = new Map()) {
  const context = reasonContextFor(item, locale);
  if (!selectedProfiles.length) {
    return locale === 'de'
      ? `Kein Systemprofil ausgewählt; ${context} bleibt als Teil des vollständigen Katalogs sichtbar.`
      : `No system profile selected; ${context} stays visible as part of the full catalogue.`;
  }
  if (item.manualOverride) {
    return locale === 'de'
      ? `Manuelle Entscheidung im Review; ${context}.`
      : `Manual review decision; ${context}.`;
  }
  if (item.decisionSource === 'custom-unclassified') {
    return locale === 'de'
      ? `Custom Threat ohne Profilmetadaten; ${context} bleibt zur fachlichen Prüfung sichtbar.`
      : `Custom threat without profile metadata; ${context} is kept visible for subject-matter review.`;
  }
  if (item.decisionSource === 'scope-gate') {
    return locale === 'de'
      ? `Scope-Gate${item.scopeGateReason ? ` (${item.scopeGateReason})` : ''}; ${context} bleibt zur fachlichen Prüfung sichtbar.`
      : `Scope gate${item.scopeGateReason ? ` (${item.scopeGateReason})` : ''}; ${context} remains visible for subject-matter review.`;
  }
  const labels = item.profileIds
    .map((id) => localeText(profileDefinitionFor(id, catalogProfileMap)?.label, locale))
    .filter(Boolean)
    .join(', ');
  const focus = profileFocusFor(item.profileIds, locale, catalogProfileMap);
  if (item.decision === DECISIONS.INCLUDE) {
    return locale === 'de'
      ? `Empfohlen durch Profil${labels ? `: ${labels}` : ''}; ${context}${focus ? `. Profilfokus: ${focus}` : ''}.`
      : `Recommended by profile${labels ? `: ${labels}` : ''}; ${context}${focus ? `. Profile focus: ${focus}` : ''}.`;
  }
  if (item.decision === DECISIONS.OPTIONAL) {
    return locale === 'de'
      ? `Optional prüfen${labels ? ` für: ${labels}` : ''}; ${context}${focus ? `. Anschluss an Profilfokus: ${focus}` : ''}.`
      : `Review as optional${labels ? ` for: ${labels}` : ''}; ${context}${focus ? `. Adjacent to profile focus: ${focus}` : ''}.`;
  }
  return locale === 'de'
    ? `Nicht Teil der aktuellen Profilvorauswahl; ${context} bleibt auditierbar und kann bei Scope-Änderung manuell aufgenommen werden.`
    : `Not part of the current profile preselection; ${context} remains auditable and can be restored when scope changes.`;
}

/**
 * Structured variant of {@link reasonFor} for the UI: a short lead sentence plus
 * stacked label/value rows (Bedrohung / Phase / Risikofeld / Referenzen /
 * Profilfokus). Keeps the same wording as the string reason but renders the
 * metadata as discrete rows instead of one run-on sentence. The flat
 * `item.reason` string stays the source of truth for exports.
 * @returns {{ lead: string, rows: Array<{label: string, value: string}> }}
 */
function reasonStructuredFor(item, selectedProfiles, locale, catalogProfileMap = new Map()) {
  const de = locale === 'de';
  const threat = item.threat || {};
  const rows = [];
  const title = readableThreatName(threat, item.id);
  rows.push({ label: de ? 'Bedrohung' : 'Threat', value: `${item.id} (${title})` });

  const phase = threat.phaseLabel || threat.phaseId || threat.phase || '';
  if (phase) rows.push({ label: 'Phase', value: String(phase) });

  const riskType = threat.riskTypeLabel || threat.riskType || threat.type || '';
  if (riskType) rows.push({ label: de ? 'Risikofeld' : 'Risk area', value: String(riskType) });

  const mappings = threat.mappings && typeof threat.mappings === 'object' ? threat.mappings : {};
  const mappingRefs = [
    ...(Array.isArray(mappings.owasp) ? mappings.owasp : []),
    ...(Array.isArray(mappings.mitre) ? mappings.mitre : []),
    ...(Array.isArray(mappings.nist) ? mappings.nist : []),
  ]
    .filter(Boolean)
    .slice(0, 3);
  if (mappingRefs.length)
    rows.push({ label: de ? 'Referenzen' : 'References', value: mappingRefs.join(', ') });

  let lead;
  if (!selectedProfiles.length) {
    lead = de
      ? 'Kein Systemprofil ausgewählt; bleibt als Teil des vollständigen Katalogs sichtbar.'
      : 'No system profile selected; stays visible as part of the full catalogue.';
  } else if (item.manualOverride) {
    lead = de ? 'Manuelle Entscheidung im Review.' : 'Manual review decision.';
  } else if (item.decisionSource === 'custom-unclassified') {
    lead = de
      ? 'Custom Threat ohne Profilmetadaten; bleibt zur fachlichen Prüfung sichtbar.'
      : 'Custom threat without profile metadata; kept visible for subject-matter review.';
  } else if (item.decisionSource === 'scope-gate') {
    const r = item.scopeGateReason ? ` (${item.scopeGateReason})` : '';
    lead = de
      ? `Scope-Gate${r}; bleibt zur fachlichen Prüfung sichtbar.`
      : `Scope gate${r}; remains visible for subject-matter review.`;
  } else {
    const labels = item.profileIds
      .map((id) => localeText(profileDefinitionFor(id, catalogProfileMap)?.label, locale))
      .filter(Boolean)
      .join(', ');
    const focus = profileFocusFor(item.profileIds, locale, catalogProfileMap);
    if (item.decision === DECISIONS.INCLUDE) {
      lead = de
        ? `Empfohlen durch Profil${labels ? `: ${labels}` : ''}.`
        : `Recommended by profile${labels ? `: ${labels}` : ''}.`;
      if (focus) rows.push({ label: de ? 'Profilfokus' : 'Profile focus', value: focus });
    } else if (item.decision === DECISIONS.OPTIONAL) {
      lead = de
        ? `Optional prüfen${labels ? ` für: ${labels}` : ''}.`
        : `Review as optional${labels ? ` for: ${labels}` : ''}.`;
      if (focus)
        rows.push({
          label: de ? 'Anschluss an Profilfokus' : 'Adjacent to profile focus',
          value: focus,
        });
    } else {
      lead = de
        ? 'Nicht Teil der aktuellen Profilvorauswahl; bleibt auditierbar und kann bei Scope-Änderung manuell aufgenommen werden.'
        : 'Not part of the current profile preselection; remains auditable and can be restored when scope changes.';
    }
  }

  return { lead, rows };
}

export function resolveThreatProfile(catalog, systemTypes = [], options = {}) {
  const locale = options.locale || 'de';
  // Retired threats (catalogue schema 3.1) are never part of a profile: they
  // are merged into their successor, which carries the profile decision.
  const threats = (Array.isArray(catalog?.threats) ? catalog.threats : []).filter(
    (threat) => threat?.status !== 'retired',
  );
  const catalogProfileMap = catalogProfileMapFor(catalog);
  const profileIds =
    Array.isArray(options.profileIds) && options.profileIds.length
      ? options.profileIds.filter((id) => profileDefinitionFor(id, catalogProfileMap))
      : profileIdsForSystemTypes(systemTypes, catalog);
  const selectedProfiles = profileIds
    .map((id) => profileDefinitionFor(id, catalogProfileMap))
    .filter(Boolean);
  const overrides =
    options.overrides && typeof options.overrides === 'object' ? options.overrides : {};
  const hasProfiles = selectedProfiles.length > 0;
  const useBaseCatalogRules =
    options.useBaseCatalogRules ?? catalogUsesBaseThreatProfileRules(catalog);
  const scopeFlags = scopeFlagsFor(systemTypes, options);

  const items = threats.map((threat, idx) => {
    const id = threatStableId(threat, idx);
    let decision = hasProfiles
      ? useBaseCatalogRules
        ? DECISIONS.HIDDEN
        : DECISIONS.OPTIONAL
      : DECISIONS.INCLUDE;
    let decisionSource = hasProfiles
      ? useBaseCatalogRules
        ? 'base-default-hidden'
        : 'custom-unclassified'
      : 'no-profile';
    const matchedProfiles = [];
    let hasExplicitProfileDecision = false;

    for (const profile of selectedProfiles) {
      const fromCatalog = decisionFromApplicability(threat, profile.id);
      const fromProfileRules =
        useBaseCatalogRules || profile.source === 'catalog-system-class'
          ? profile.rules?.[id] || profile.rules?.[String(threat.number)]
          : null;
      const explicit = fromCatalog || fromProfileRules;
      if (!explicit) continue;
      decision = hasExplicitProfileDecision ? mergeDecision(decision, explicit) : explicit;
      hasExplicitProfileDecision = true;
      decisionSource = fromCatalog ? 'catalog-applicability' : 'base-profile-rule';
      if (!matchedProfiles.includes(profile.id)) matchedProfiles.push(profile.id);
    }

    const scopeGate = hasProfiles ? scopeGateForThreat(id, profileIds, scopeFlags) : null;
    let scopeGateReason = '';
    if (scopeGate && DECISION_WEIGHT[scopeGate.decision] > DECISION_WEIGHT[decision]) {
      decision = scopeGate.decision;
      decisionSource = 'scope-gate';
      scopeGateReason = scopeGate.reason;
      if (scopeGate.profileId && !matchedProfiles.includes(scopeGate.profileId)) {
        matchedProfiles.push(scopeGate.profileId);
      }
    }

    const override = overrides[id];
    const manualOverride = Object.values(DECISIONS).includes(override) ? override : null;
    if (manualOverride) {
      decision = manualOverride;
      decisionSource = 'manual-override';
    }

    const item = {
      id,
      number: threat.number,
      threat,
      decision,
      decisionSource,
      profileIds: matchedProfiles,
      scopeGateReason,
      manualOverride: !!manualOverride,
    };
    item.reason = reasonFor(item, selectedProfiles, locale, catalogProfileMap);
    item.reasonParts = reasonStructuredFor(item, selectedProfiles, locale, catalogProfileMap);
    return item;
  });

  const counts = {
    total: items.length,
    include: items.filter((item) => item.decision === DECISIONS.INCLUDE).length,
    optional: items.filter((item) => item.decision === DECISIONS.OPTIONAL).length,
    hidden: items.filter((item) => item.decision === DECISIONS.HIDDEN).length,
  };

  return {
    schemaVersion: 1,
    version: THREAT_PROFILE_VERSION,
    source: 'threat-profile-selection',
    selectedSystemTypes: Array.isArray(systemTypes) ? systemTypes.slice() : [],
    profileIds,
    profileLabels: profileIds
      .map((id) => localeText(profileDefinitionFor(id, catalogProfileMap)?.label, locale))
      .filter(Boolean),
    profileIntents: profileIds
      .map((id) => localeText(profileDefinitionFor(id, catalogProfileMap)?.intent, locale))
      .filter(Boolean),
    scopeFlags,
    counts,
    items,
    threatDecisions: items.map((item) => ({
      threatId: item.id,
      number: item.number || '',
      decision: item.decision,
      decisionSource: item.decisionSource,
      decisionReason: item.reason,
      profileIds: item.profileIds.slice(),
      manualOverride: item.manualOverride === true,
      scopeGateReason: item.scopeGateReason || '',
      reviewStatus: 'needs-review',
    })),
    includedThreatIds: items
      .filter((item) => item.decision === DECISIONS.INCLUDE)
      .map((item) => item.id),
    optionalThreatIds: items
      .filter((item) => item.decision === DECISIONS.OPTIONAL)
      .map((item) => item.id),
    hiddenThreatIds: items
      .filter((item) => item.decision === DECISIONS.HIDDEN)
      .map((item) => item.id),
    manualOverrides: Object.fromEntries(
      Object.entries(overrides).filter(([, decision]) =>
        Object.values(DECISIONS).includes(decision),
      ),
    ),
  };
}

export function buildProfiledCatalog(catalog, profileResult, options = {}) {
  const keep = new Set([
    ...(profileResult?.includedThreatIds || []),
    ...(profileResult?.optionalThreatIds || []),
  ]);
  const itemById = new Map((profileResult?.items || []).map((item) => [item.id, item]));
  const sourceThreats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  const threats = sourceThreats
    .filter((threat, idx) => keep.has(threatStableId(threat, idx)))
    .map((threat, idx) => {
      const id = threatStableId(threat, idx);
      const item = itemById.get(id);
      return {
        ...threat,
        applicability: {
          ...(threat.applicability && typeof threat.applicability === 'object'
            ? threat.applicability
            : {}),
          threatProfileState: {
            version: profileResult.version,
            decision: item?.decision || DECISIONS.INCLUDE,
            decisionSource: item?.decisionSource || '',
            profileIds: item?.profileIds || [],
            reason: item?.reason || '',
            manualOverride: item?.manualOverride === true,
          },
        },
      };
    });

  const counts = {
    ...(catalog?.counts && typeof catalog.counts === 'object' ? catalog.counts : {}),
    threats: threats.length,
    phases: new Set(threats.map((threat) => threat.phaseId).filter(Boolean)).size,
    riskTypes: new Set(threats.map((threat) => threat.riskType).filter(Boolean)).size,
    mappings: threats.reduce(
      (sum, threat) =>
        sum +
        Object.values(threat.mappings || {}).reduce(
          (inner, entries) => inner + (Array.isArray(entries) ? entries.length : 0),
          0,
        ),
      0,
    ),
    mitigations: threats.reduce(
      (sum, threat) =>
        sum +
        (Array.isArray(threat.recommendedMitigations) ? threat.recommendedMitigations.length : 0),
      0,
    ),
    mappingCountingMode: catalog?.counts?.mappingCountingMode || 'structured-framework-array-entry',
  };

  return {
    ...catalog,
    schemaVersion: catalog?.schemaVersion || 2.1,
    name: options.name || `${catalog?.name || 'Threat catalog'} - profiled`,
    description: options.description || catalog?.description || '',
    threatProfileSelection: {
      schemaVersion: profileResult.schemaVersion,
      version: profileResult.version,
      source: profileResult.source,
      selectedSystemTypes: profileResult.selectedSystemTypes,
      profileIds: profileResult.profileIds,
      profileLabels: profileResult.profileLabels,
      counts: profileResult.counts,
      includedThreatIds: profileResult.includedThreatIds,
      optionalThreatIds: profileResult.optionalThreatIds,
      hiddenThreatIds: profileResult.hiddenThreatIds,
      threatDecisions: profileResult.threatDecisions || [],
      manualOverrides: profileResult.manualOverrides,
      appliedAt: new Date().toISOString(),
    },
    counts,
    threats,
  };
}
