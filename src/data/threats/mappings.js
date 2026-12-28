/**
 * @file Threat Framework-Mapping Vocabulary
 * @module src/data/threats/mappings
 * @description
 * Declares the compliance / security frameworks that threats may be
 * mapped against, with labels, sort order and CSS classes (matching the
 * `.map-tag-*` colour tokens in `styles/framework-colors.css`).
 *
 * Keeping the vocabulary in a single module means:
 *   - adding a new framework (e.g. CSA AI Safety) happens in one file;
 *   - renderers iterate over this object instead of hard-coded lists;
 *   - standard updates (OWASP 2026, ISO 27001:2028 …) are metadata edits
 *     rather than 50 × find-and-replace operations.
 *
 * Each record:
 *   - id          : Stable key used inside `threat.mappings[<id>]`
 *   - labelKey    : i18n key for the tag label prefix ("OWASP:", "NIST:", …)
 *   - fallback    : Default label when i18n is not available
 *   - cssClass    : CSS class of the pill/tag; unique per framework.
 *                   The colour tokens live in styles/framework-colors.css
 *                   (one rule per framework, guarded by
 *                   a test)
 *   - order       : Display order in a tag row
 *   - version     : Referenced standard version (for auditing)
 *   - externalUrl : Optional base URL for deep-links to the standard
 *   - sourceRefs  : Source-registry ids used by content integrity gates
 *   - required    : Whether every built-in threat must map this framework
 *   - detailOnly  : Optional. No tag column; relations appear only in the
 *                   reference table of the threat detail and in exports
 *   - displayContext : Optional. 'financial' shows the tag column only when
 *                   the assessment has a financial-sector context (DORA)
 *   - groupByPublication : Optional. The column combines several
 *                   publications; tags are grouped by publication identity
 */

export const MAPPING_FRAMEWORKS = Object.freeze({
  owasp: {
    id: 'owasp',
    labelKey: 'threat.map.owasp',
    fallback: 'OWASP',
    cssClass: 'map-tag-owasp',
    order: 1,
    version: 'LLM Top 10 2026; Agentic Applications 2026',
    externalUrl: 'https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/',
    sourceRefs: ['owasp-llm-top-10-2026', 'owasp-agentic-applications-2026'],
    required: false,
  },
  nist: {
    id: 'nist',
    labelKey: 'threat.map.nist',
    fallback: 'NIST',
    cssClass: 'map-tag-nist',
    order: 2,
    version: 'AI RMF 1.0; NIST AI 600-1; NIST AI 100-2e2025',
    externalUrl: 'https://airc.nist.gov/airmf-resources/playbook/measure/',
    sourceRefs: ['nist-ai-rmf-core', 'nist-ai-600-1', 'nist-ai-100-2e2025'],
    required: false,
  },
  mitre: {
    id: 'mitre',
    labelKey: 'threat.map.mitre',
    fallback: 'MITRE',
    cssClass: 'map-tag-mitre',
    order: 3,
    version: 'MITRE ATLAS data 2026.12 (format 6.2.0)',
    externalUrl: 'https://github.com/mitre-atlas/atlas-data/releases/tag/v2026.12',
    // Every MITRE relation is bound to ATLAS 2026.12; earlier releases are
    // not cited and stay historical registry entries.
    sourceRefs: ['mitre-atlas-2026.12'],
    required: false,
    groupByPublication: true,
  },
  euAiAct: {
    id: 'euAiAct',
    labelKey: 'threat.map.euAiAct',
    fallback: 'EU AI Act',
    cssClass: 'map-tag-eu',
    order: 4,
    version: 'Regulation (EU) 2024/1689 as amended by Regulation (EU) 2026/1744',
    externalUrl: 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj',
    sourceRefs: ['eu-ai-act-2024-1689', 'eu-ai-act-digital-omnibus-oj'],
    required: false,
  },
  gdpr: {
    id: 'gdpr',
    labelKey: 'threat.map.gdpr',
    fallback: 'GDPR / EDPB',
    cssClass: 'map-tag-gdpr',
    order: 5,
    version:
      'Regulation (EU) 2016/679; EDPB Opinion 28/2024; EDPB Guidelines 02/2026 (consultation); EDPB SPE LLM report (2025)',
    externalUrl:
      'https://www.edpb.europa.eu/our-work-tools/our-documents/opinion-board-art-64/opinion-282024-certain-data-protection-aspects_en',
    sourceRefs: [
      'gdpr-2016-679',
      'edpb-opinion-28-2024-ai-models',
      'edpb-guidelines-02-2026-anonymisation',
      'edpb-spe-llm-2025',
    ],
    required: false,
    groupByPublication: true,
  },
  iso42001: {
    id: 'iso42001',
    labelKey: 'threat.map.iso42001',
    fallback: 'ISO 42001',
    cssClass: 'map-tag-iso',
    order: 6,
    version: 'ISO/IEC 42001:2023',
    sourceRefs: ['iso-iec-42001-2023'],
    required: false,
    verificationStatus: 'withheld-pending-licensed-primary-source-review',
  },
  iso27001: {
    id: 'iso27001',
    labelKey: 'threat.map.iso27001',
    fallback: 'ISO 27001',
    cssClass: 'map-tag-iso27001',
    order: 7,
    version: 'ISO/IEC 27001:2022',
    sourceRefs: ['iso-iec-27001-2022'],
    required: false,
    verificationStatus: 'withheld-pending-licensed-primary-source-review',
  },
  bsi: {
    id: 'bsi',
    labelKey: 'threat.map.bsi',
    fallback: 'BSI',
    cssClass: 'map-tag-bsi',
    order: 8,
    version:
      'Generative KI-Modelle v2.0 (2025-01-17); Evasion-Attacks auf LLMs 1.0 (2026-01-15); Basisschutz Indirect Prompt Injection 1.0 (2026-09-14)',
    externalUrl:
      'https://www.bsi.bund.de/SharedDocs/Downloads/DE/BSI/KI/Generative_KI-Modelle.html',
    sourceRefs: [
      'bsi-generative-ai-models-2025',
      'bsi-evasion-llm-2026',
      'bsi-basisschutz-ipi-2026',
    ],
    required: false,
    groupByPublication: true,
  },
  biml: {
    id: 'biml',
    labelKey: 'threat.map.biml',
    fallback: 'BIML Architectural Risk Analysis (ARA)',
    cssClass: 'map-tag-biml',
    order: 9,
    version: 'ARA v1.0 (2020-01-13); LLM ARA v1.0 (2024-01-24)',
    externalUrl: 'https://berryvilleiml.com/results/',
    sourceRefs: ['biml-ara-2020', 'biml-llm24-2024'],
    required: false,
    groupByPublication: true,
  },
  cosai: {
    id: 'cosai',
    labelKey: 'threat.map.cosai',
    fallback: 'CoSAI',
    cssClass: 'map-tag-cosai',
    order: 10,
    version: 'CoSAI Risk Map, commit b18911e6 (risks.yaml 2026-08-27)',
    externalUrl: 'https://github.com/cosai-oasis/secure-ai-tooling/tree/main/risk-map',
    sourceRefs: ['cosai-risk-map-2026-08'],
    required: false,
  },
  owaspAiExchange: {
    id: 'owaspAiExchange',
    labelKey: 'threat.map.owaspAiExchange',
    fallback: 'OWASP AI Exchange',
    cssClass: 'map-tag-owasp-ai-exchange',
    order: 11,
    version: 'OWASP AI Exchange, commit b96b9864 (2026-11-02)',
    externalUrl: 'https://owaspai.org/docs/ai_security_overview/',
    sourceRefs: ['owasp-ai-exchange'],
    required: false,
  },
  mitAiRisk: {
    id: 'mitAiRisk',
    labelKey: 'threat.map.mitAiRisk',
    fallback: 'MIT AI Risk',
    cssClass: 'map-tag-mit',
    order: 12,
    version: 'MIT AI Risk Repository v5 (2026-12), Domain Taxonomy',
    externalUrl: 'https://airisk.mit.edu/',
    sourceRefs: ['mit-ai-risk-repository-v5'],
    required: false,
  },
  etsi: {
    id: 'etsi',
    labelKey: 'threat.map.etsi',
    fallback: 'ETSI EN 304 223',
    cssClass: 'map-tag-etsi',
    order: 13,
    version: 'ETSI EN 304 223 V2.1.1 (2025-12)',
    externalUrl:
      'https://www.etsi.org/deliver/etsi_en/304200_304299/304223/02.01.01_60/en_304223v020101p.pdf',
    sourceRefs: ['etsi-en-304-223-v2.1.1'],
    required: false,
  },
  gpaiCop: {
    id: 'gpaiCop',
    labelKey: 'threat.map.gpaiCop',
    fallback: 'GPAI Code of Practice',
    cssClass: 'map-tag-gpai',
    order: 14,
    version: 'Safety and Security Chapter, final 10.07.2025',
    externalUrl: 'https://digital-strategy.ec.europa.eu/en/policies/contents-code-gpai',
    sourceRefs: ['gpai-cop-safety-security-2025'],
    required: false,
  },
  dora: {
    id: 'dora',
    labelKey: 'threat.map.dora',
    fallback: 'DORA / BaFin',
    cssClass: 'map-tag-dora',
    order: 15,
    version: 'Regulation (EU) 2022/2554; BaFin Orientierungshilfe IKT-Risiken KI (18.12.2025)',
    externalUrl: 'https://eur-lex.europa.eu/eli/reg/2022/2554/oj',
    sourceRefs: ['dora-2022-2554', 'bafin-oh-ikt-ki-2025'],
    required: false,
    displayContext: 'financial',
    groupByPublication: true,
  },
  iasr: {
    id: 'iasr',
    labelKey: 'threat.map.iasr',
    fallback: 'International AI Safety Report',
    cssClass: 'map-tag-iasr',
    order: 16,
    version: 'International AI Safety Report 2026 (03.02.2026)',
    externalUrl:
      'https://internationalaisafetyreport.org/publication/international-ai-safety-report-2026',
    sourceRefs: ['iasr-2026'],
    required: false,
    detailOnly: true,
  },
  enisa: {
    id: 'enisa',
    labelKey: 'threat.map.enisa',
    fallback: 'ENISA',
    cssClass: 'map-tag-enisa',
    order: 17,
    version: 'ENISA view on Cybersecurity in the Frontier AI Era (07/2026)',
    externalUrl: 'https://www.enisa.europa.eu/publications',
    sourceRefs: ['enisa-frontier-ai-2026'],
    required: false,
    detailOnly: true,
  },
});

/**
 * List frameworks sorted by display order.
 * @returns {Array<Object>}
 */
export function listFrameworks() {
  return Object.values(MAPPING_FRAMEWORKS).sort((a, b) => a.order - b.order);
}

/**
 * Get one framework record.
 * @param {string} id
 * @returns {Object|null}
 */
export function getFramework(id) {
  return MAPPING_FRAMEWORKS[id] || null;
}

/**
 * Localised framework prefix label.
 * @param {string} id
 * @param {Function} [i18nFn]
 * @returns {string}
 */
export function frameworkLabel(id, i18nFn) {
  const f = getFramework(id);
  if (!f) return id || '';
  if (typeof i18nFn === 'function') {
    const translated = i18nFn(f.labelKey);
    if (translated && translated !== f.labelKey) return translated;
  }
  return f.fallback;
}

/**
 * Proposed framework vocabulary. The frameworks cosai, owaspAiExchange,
 * mitAiRisk, etsi, gpaiCop, dora, iasr and enisa belong to
 * MAPPING_FRAMEWORKS. Whether a single
 * relation is verified is decided by reference-evidence.json only, never by
 * the vocabulary. The table stays exported (empty) so the catalogue workbench
 * can label future framework proposals before they are reviewed.
 */
export const PROPOSED_MAPPING_FRAMEWORKS = Object.freeze({});

/**
 * Framework record for display: verified vocabulary first, then the proposed
 * one. Never use this to decide whether a relation is verified.
 * @param {string} id
 * @returns {Object|null}
 */
export function getDisplayFramework(id) {
  return MAPPING_FRAMEWORKS[id] || PROPOSED_MAPPING_FRAMEWORKS[id] || null;
}

/**
 * Localised label for verified or proposed frameworks (display only).
 * @param {string} id
 * @param {Function} [i18nFn]
 * @returns {string}
 */
export function displayFrameworkLabel(id, i18nFn) {
  const f = getDisplayFramework(id);
  if (!f) return id || '';
  if (typeof i18nFn === 'function') {
    const translated = i18nFn(f.labelKey);
    if (translated && translated !== f.labelKey) return translated;
  }
  return f.fallback;
}
