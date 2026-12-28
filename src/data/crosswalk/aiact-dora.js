/**
 * @file src/data/crosswalk/aiact-dora.js
 * @module data/crosswalk/aiact-dora
 *
 * EU AI Act x DORA governance-evidence mapping.
 *
 * DESCRIPTIVE governance-evidence mapping, NOT a certification or conformity
 * claim. It records which of the application's governance building blocks (and which EU AI
 * Act obligations) provide EVIDENCE RELEVANT TO a given DORA ICT-risk-management
 * topic. It never asserts that a building block "satisfies" or "certifies" a
 * DORA requirement - that judgement is the financial entity's, against the
 * primary texts and its supervisor. Framework-agnostic and side-effect-free.
 *
 * Regulatory basis:
 *  - DORA = Regulation (EU) 2022/2554; in force 16 Jan 2023, applicable
 *    17 Jan 2025; directly applicable, no national transposition.
 *  - Five pillars: ICT risk management (Art. 5-16), ICT incident management and
 *    reporting (Art. 17-23), digital operational resilience testing
 *    (Art. 24-27), ICT third-party risk management (Art. 28-44), information
 *    sharing (Art. 45-49).
 *  - Art. 5 (governance): the management body defines, approves, oversees and is
 *    responsible for the ICT risk framework; sets clear roles and
 *    responsibilities; maintains availability/authenticity/integrity/
 *    confidentiality of data.
 *  - Art. 6 (framework): sound, comprehensive, well-documented ICT risk
 *    management framework; documented and reviewed at least yearly and upon
 *    major ICT-related incidents.
 *  - Art. 9 (protection and prevention): continuously monitor/control security;
 *    maintain high standards of availability, authenticity, integrity and
 *    confidentiality of data at rest, in use and in transit.
 *  - Interplay: an AI system running on ICT infrastructure is an ICT asset under
 *    DORA; supervisors expect AI governed both as an ICT asset (DORA) and as a
 *    regulated technology (AI Act). One AI risk assessment can evidence both -
 *    the AI Act risk assessment and the DORA ICT risk assessment need not be two
 *    separate documents (esp. for Annex III credit-scoring / insurance uses).
 *  Sources: EUR-Lex 2022/2554; European Banking Authority DORA rulebook;
 *  digital-operational-resilience-act.com Art. 5/6/9; doragrc.com, pinsentmasons
 *  (AI Act x DORA interplay). Note: BaFin's orientation on AI under DORA is
 *  DORA-centric and non-binding; treat sectoral claims as descriptive, and
 *  verify against the primary texts before any external/audit use.
 */

import { resolveClassificationContext } from '../eu-ai-act/classification-context.js';

/** DORA's five pillars, for context/labelling. */
export const DORA_PILLARS = Object.freeze([
  { key: 'ict-risk-management', articles: 'Art. 5-16', labelFallback: 'ICT risk management' },
  {
    key: 'incident-reporting',
    articles: 'Art. 17-23',
    labelFallback: 'ICT incident management and reporting',
  },
  {
    key: 'resilience-testing',
    articles: 'Art. 24-27',
    labelFallback: 'Digital operational resilience testing',
  },
  {
    key: 'third-party-risk',
    articles: 'Art. 28-44',
    labelFallback: 'ICT third-party risk management',
  },
  {
    key: 'information-sharing',
    articles: 'Art. 45-49',
    labelFallback: 'Information sharing arrangements',
  },
]);

/**
 * The governance building blocks that can serve as DORA evidence. `where`
 * marks whether a block exists in the offline single-file application or only
 * in a multi-user backend; availableDoraEvidenceBlocks() reports the offline
 * ones.
 */
export const RISKFANT_EVIDENCE_BLOCKS = Object.freeze([
  { id: 'rbac', labelFallback: 'Role-based access control', where: 'backend' },
  {
    id: 'four-eyes',
    labelFallback: 'Segregation of duties (four-eyes approval)',
    where: 'backend',
  },
  { id: 'append-only-audit', labelFallback: 'Append-only audit trail', where: 'backend' },
  { id: 'edit-lock', labelFallback: 'Pessimistic edit lock', where: 'backend' },
  { id: 'verdict-freeze', labelFallback: 'Immutable verdict snapshot', where: 'backend' },
  {
    id: 'content-version-pin',
    labelFallback: 'Content-version fingerprint',
    where: 'offline+backend',
  },
  {
    id: 'structured-assessment',
    labelFallback: 'Structured, documented AI risk assessment',
    where: 'offline+backend',
  },
  { id: 'ai-inventory', labelFallback: 'AI system inventory', where: 'backend' },
]);

const EVIDENCE_IDS = new Set(RISKFANT_EVIDENCE_BLOCKS.map((b) => b.id));

/**
 * The building blocks available in this application: the structured
 * assessment and the content-version fingerprint.
 *
 * Kept in this data module (no DOM) rather than the DOM-rendering panel so
 * both the panel AND the headless PDF/XLSX exporters can share one
 * availability derivation without the exporters pulling in the panel's CSS
 * import.
 * @returns {string[]}
 */
export function availableDoraEvidenceBlocks() {
  const blocks = ['structured-assessment', 'content-version-pin'];

  return blocks;
}

/**
 * The mapping entries. Each ties a DORA topic to the EU AI Act obligations that
 * align and the application evidence blocks that are RELEVANT to it. `evidence` may be
 * empty - an honest gap where the application provides no direct DORA evidence (e.g. runtime
 * incident detection), which matters for not over-claiming coverage.
 */
export const AIACT_DORA_TOPICS = Object.freeze([
  {
    key: 'governance-accountability',
    doraArticle: 'Art. 5',
    doraTitleFallback: 'Governance and organisation',
    aiActRefs: ['deployerHighRisk', 'providerHighRisk'],
    evidence: ['rbac', 'four-eyes'],
    noteFallback:
      'Role-based access control and four-eyes segregation of duties provide evidence relevant to the DORA Art. 5 requirement of clear roles, responsibilities and accountable, segregated ICT governance.',
  },
  {
    key: 'risk-management-framework',
    doraArticle: 'Art. 6',
    doraTitleFallback: 'ICT risk management framework',
    aiActRefs: ['providerHighRisk', 'fundamentalRightsImpactAssessment'],
    evidence: ['structured-assessment', 'content-version-pin'],
    noteFallback:
      'The structured, documented AI risk assessment and its content-version fingerprint provide evidence relevant to the DORA Art. 6 requirement of a sound, well-documented framework that is reviewed on change.',
  },
  {
    key: 'integrity-protection',
    doraArticle: 'Art. 9',
    doraTitleFallback: 'Protection and prevention',
    aiActRefs: ['providerHighRisk', 'deployerHighRisk'],
    evidence: ['append-only-audit', 'edit-lock', 'verdict-freeze'],
    noteFallback:
      'Append-only audit, the pessimistic edit lock and the immutable verdict snapshot provide evidence relevant to the DORA Art. 9 duty to maintain the integrity and authenticity of records and controlled access.',
  },
  {
    key: 'consolidated-ai-risk-assessment',
    doraArticle: 'Art. 6 / Art. 8',
    doraTitleFallback: 'One AI risk assessment for both regimes',
    aiActRefs: ['providerHighRisk', 'fundamentalRightsImpactAssessment'],
    evidence: ['structured-assessment'],
    noteFallback:
      'An AI system on ICT infrastructure is an ICT asset under DORA; a single documented AI risk assessment can evidence both the EU AI Act risk assessment and the DORA ICT risk assessment (they need not be two separate documents).',
  },
  {
    key: 'third-party-ict-risk',
    doraArticle: 'Art. 28-30',
    doraTitleFallback: 'ICT third-party risk management',
    aiActRefs: ['handover'],
    evidence: ['ai-inventory'],
    noteFallback:
      'The AI system inventory provides partial evidence relevant to DORA third-party ICT risk: a third-party AI provider is an ICT third-party service provider under DORA and an AI provider under the AI Act. Contractual and concentration-risk duties are out of the application scope.',
  },
  {
    key: 'incident-reporting',
    doraArticle: 'Art. 17-23',
    doraTitleFallback: 'ICT incident management and reporting',
    aiActRefs: [],
    evidence: [],
    noteFallback:
      'Gap: the application is pre-deployment governance and assessment, not runtime incident detection or reporting. It provides no direct evidence for the DORA incident-management pillar; that stays with the entity’s operational tooling.',
  },
]);

/**
 * Resolve per-topic evidence coverage from the set of building blocks that are
 * actually available (see availableDoraEvidenceBlocks()). Pure: no state
 * reads.
 *
 * @param {string[]} [availableBlocks] - RISKFANT_EVIDENCE_BLOCKS ids that are active
 * @returns {Array<{key:string, doraArticle:string, evidenceExpected:string[], evidencePresent:string[], covered:boolean, partial:boolean, gap:boolean}>}
 */
export function resolveDoraEvidenceCoverage(availableBlocks = []) {
  const have = new Set((availableBlocks || []).filter((id) => EVIDENCE_IDS.has(id)));
  return AIACT_DORA_TOPICS.map((topic) => {
    const present = topic.evidence.filter((id) => have.has(id));
    const expected = topic.evidence.length;
    return {
      key: topic.key,
      doraArticle: topic.doraArticle,
      evidenceExpected: topic.evidence,
      evidencePresent: present,
      covered: expected > 0 && present.length === expected,
      partial: present.length > 0 && present.length < expected,
      gap: expected === 0 || present.length === 0,
    };
  });
}

/**
 * Summary counters over resolved DORA coverage.
 * @param {ReturnType<typeof resolveDoraEvidenceCoverage>} rows
 * @returns {{ total:number, covered:number, partial:number, gaps:number }}
 */
export function summarizeDoraEvidence(rows = []) {
  return {
    total: rows.length,
    covered: rows.filter((r) => r.covered).length,
    partial: rows.filter((r) => r.partial).length,
    gaps: rows.filter((r) => r.gap).length,
  };
}

const EVIDENCE_LABELS = Object.freeze(
  Object.fromEntries(RISKFANT_EVIDENCE_BLOCKS.map((b) => [b.id, b.labelFallback])),
);

/**
 * Build a display-ready DORA evidence report model, framework-agnostic so a
 * renderer (PDF/DOCX or another view) can lay it out with its
 * own primitives. Combines each topic's metadata with the resolved coverage for
 * the given available building blocks. Leads with the non-certification
 * disclaimer so no consumer can present it as a conformity statement.
 *
 * @param {string[]} [availableBlocks] - RISKFANT_EVIDENCE_BLOCKS ids that are active
 * @returns {{ disclaimerFallback:string, topics:Array<object>, summary:object }}
 */
export function buildDoraEvidenceReportModel(availableBlocks = []) {
  const resolved = resolveDoraEvidenceCoverage(availableBlocks);
  const coverage = Object.fromEntries(resolved.map((r) => [r.key, r]));
  return {
    disclaimerFallback:
      'Descriptive governance-evidence mapping, not a DORA conformity or certification statement. Verify against the primary texts and your supervisor before any external use.',
    topics: AIACT_DORA_TOPICS.map((topic) => {
      const cov = coverage[topic.key];
      return {
        key: topic.key,
        doraArticle: topic.doraArticle,
        titleFallback: topic.doraTitleFallback,
        noteFallback: topic.noteFallback,
        aiActRefs: topic.aiActRefs,
        evidence: topic.evidence.map((id) => ({
          id,
          labelFallback: EVIDENCE_LABELS[id] || id,
          present: cov.evidencePresent.includes(id),
        })),
        status: cov.covered ? 'covered' : cov.partial ? 'partial' : 'gap',
      };
    }),
    summary: summarizeDoraEvidence(resolved),
  };
}

/**
 * Topics a report names: the ones for which the assessment holds evidence, each with that evidence
 * only. Without a relevant threat there is no risk assessment that could be evidence.
 * @param {{ topics?: Array<object> }|null} report buildDoraEvidenceReportModel(), null outside the context
 * @param {Record<string, { relevant?: boolean|null }>} [threats] stored ratings of the assessment
 */
export function reportedDoraTopics(report, threats) {
  if (!Object.values(threats || {}).some((entry) => entry?.relevant === true)) return [];
  return (report?.topics || [])
    .map((topic) => ({ ...topic, evidence: topic.evidence.filter((ev) => ev.present) }))
    .filter((topic) => topic.evidence.length);
}

/**
 * Annex III uses that put a financial entity's AI squarely in both regimes:
 * 5(b) creditworthiness/credit scoring, 5(c) insurance risk/pricing.
 */
export const DORA_FINANCIAL_ANNEX_III = Object.freeze(['essentialCredit', 'essentialInsurance']);

/**
 * Whether a DORA financial-sector context applies for the current assessment:
 * a high-risk AI system in an Annex III 5(b)/5(c) use. Resolves Annex III
 * areas through the canonical `resolveClassificationContext()` resolver
 * (data/eu-ai-act/classification-context.js) instead of reading a slice's
 * `annexIII` field directly - that field never survives the domain-core
 * flowchart engine's `exportAnswers()`, so a check against it alone is always
 * false on a real persisted/exported `aiact` slice.
 * @param {object} aiactSlice - getState('aiact')
 * @returns {boolean}
 */
export function isDoraFinancialContext(aiactSlice = {}) {
  const { highRisk, annexIIIAreas } = resolveClassificationContext(aiactSlice);
  if (highRisk !== true) return false;
  return DORA_FINANCIAL_ANNEX_III.some((area) => annexIIIAreas.includes(area));
}

// ── Bilingual UI copy (self-contained) ───────────────────────────────────────
// Kept inline here, mirroring the {de,en} label maps in the export modules, so
// the DORA evidence panel stays off the heavily-shared i18n key files and the
// whole feature remains a self-contained unit.

/** Panel chrome copy. */
export const DORA_PANEL_I18N = Object.freeze({
  title: {
    de: 'DORA-Governance-Nachweis (Finanzsektor)',
    en: 'DORA governance evidence (financial sector)',
  },
  intro: {
    de: 'KI-Systeme sind ICT-Assets unter DORA. Die Zuordnung zeigt, welche Anwendungs-Bausteine Nachweise für welche DORA-Anforderung liefern.',
    en: 'AI systems are ICT assets under DORA. This mapping shows which application building blocks provide evidence relevant to each DORA requirement.',
  },
  disclaimer: {
    de: 'Beschreibende Governance-Zuordnung, keine DORA-Konformitätsaussage. Vor externer Nutzung an den Primärtexten und mit der Aufsicht prüfen.',
    en: 'Descriptive governance mapping, not a DORA conformity statement. Verify against the primary texts and your supervisor before external use.',
  },
  colTopic: { de: 'DORA-Thema', en: 'DORA topic' },
  colEvidence: { de: 'Anwendungs-Nachweis', en: 'Application evidence' },
  notInApp: { de: 'nicht in dieser Anwendung', en: 'not in this application' },
  status: {
    covered: { de: 'belegt', en: 'evidenced' },
    partial: { de: 'teilweise', en: 'partial' },
    gap: { de: 'offen', en: 'open' },
  },
});

/** DE title/note per topic (EN lives on the topic as doraTitleFallback/noteFallback). */
export const DORA_TOPIC_DE = Object.freeze({
  'governance-accountability': {
    title: 'Governance und Verantwortlichkeit',
    note: 'RBAC und Vier-Augen-Funktionstrennung liefern Nachweise für die DORA-Art.-5-Anforderung klarer Rollen und rechenschaftspflichtiger, getrennter ICT-Governance.',
  },
  'risk-management-framework': {
    title: 'ICT-Risikomanagement-Rahmen',
    note: 'Das strukturierte, dokumentierte KI-Risiko-Assessment und sein Content-Version-Fingerprint liefern Nachweise für die DORA-Art.-6-Anforderung eines fundierten, gut dokumentierten und bei Änderungen überprüften Rahmens.',
  },
  'integrity-protection': {
    title: 'Schutz und Integrität',
    note: 'Append-only-Audit, die pessimistische Bearbeitungssperre und der unveränderbare Verdict-Snapshot liefern Nachweise für die DORA-Art.-9-Pflicht, Integrität und Authentizität von Aufzeichnungen sowie kontrollierten Zugriff zu wahren.',
  },
  'consolidated-ai-risk-assessment': {
    title: 'Eine KI-Risikobewertung für beide Regime',
    note: 'Ein KI-System auf ICT-Infrastruktur ist ein ICT-Asset unter DORA; eine dokumentierte KI-Risikobewertung kann sowohl die EU-AI-Act-Risikobewertung als auch die DORA-ICT-Risikobewertung belegen (kein zweites Dokument nötig).',
  },
  'third-party-ict-risk': {
    title: 'ICT-Drittparteien-Risiko',
    note: 'Das KI-System-Inventar liefert Teilnachweise für DORA-ICT-Drittparteienrisiko: Ein KI-Drittanbieter ist ICT-Drittdienstleister nach DORA und Anbieter nach dem AI Act. Vertrags- und Konzentrationsrisikopflichten sind außerhalb des Anwendungsumfangs.',
  },
  'incident-reporting': {
    title: 'ICT-Vorfallmanagement und -meldung',
    note: 'Lücke: Die Anwendung ist Pre-Deployment-Governance und -Assessment, kein Runtime-Vorfallserkennungs- oder -meldetool. Es liefert keinen direkten Nachweis für die DORA-Vorfallsäule; die bleibt beim operativen Tooling der Einheit.',
  },
});

/** DE labels for the evidence blocks (EN lives on the block as labelFallback). */
export const DORA_EVIDENCE_LABEL_DE = Object.freeze({
  rbac: 'Rollenbasierte Zugriffskontrolle',
  'four-eyes': 'Funktionstrennung (Vier-Augen-Freigabe)',
  'append-only-audit': 'Append-only-Audit-Trail',
  'edit-lock': 'Pessimistische Bearbeitungssperre',
  'verdict-freeze': 'Unveränderbarer Stand des Prüfergebnisses',
  'content-version-pin': 'Content-Version-Fingerprint',
  'structured-assessment': 'Strukturiertes, dokumentiertes KI-Risiko-Assessment',
  'ai-inventory': 'KI-System-Inventar',
});

/** Pick a {de,en} entry by language (defaults to en for unknown languages). */
export function pickDoraLang(pair, lang) {
  if (!pair) return '';
  return lang === 'de' ? pair.de : pair.en;
}
