/**
 * @file threats/audit-model.ts — control & mapping-rationale derivation.
 *
 * Holds the two derivation functions the Control-Library reuses —
 * {@link buildMitigationControls} and {@link buildMappingRationales} — together
 * with the PURE transitive helpers they need. The profile-decision,
 * content-quality and promotion-readiness functions stay in the SPA module (they
 * are not part of the controls backbone and pull more SPA data); the SPA bridge
 * re-exports the functions of this module.
 *
 * DESIGN, per the isomorphism contract:
 *  - The static data (MAPPING_FRAMEWORKS, PHASES, content-sources helpers,
 *    getMitigationInfo, applyReview) stays PHYSICAL in src/data and is
 *    INJECTED once via {@link installThreatAuditData} (see ./audit-data.ts). The
 *    core imports no SPA paths.
 *  - The default catalogue is not eagerly imported; the catalogue is read
 *    through the query layer (getCatalog) or passed in by the caller as the
 *    first argument of the functions (default = the active catalogue).
 *
 * The default `catalog` source is the active catalogue via the query layer; the
 * SPA bridge installs the shipped catalogue at load.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

import { getCatalog } from './catalog-queries.js';
import { getThreatAuditData } from './audit-data.js';

const LIST_SEPARATOR = ' | ';

/** Options accepted by the derivation functions. */
export interface ThreatAuditOptions {
  language?: string;
  translate?: (key: string) => string;
  reviews?: any;
}

function defaultTranslate(key: string): string {
  return key || '';
}

function normalizeLanguage(language?: string): 'de' | 'en' {
  return language === 'en' ? 'en' : 'de';
}

function translated(translate: ((key: string) => string) | undefined, key: string | undefined, fallback = ''): string {
  if (!key) return fallback || '';
  if (typeof translate === 'function') {
    const value = translate(key);
    if (value && value !== key) return value;
  }
  return fallback || key;
}

function stableThreatId(threat: any, idx = 0): string {
  return threat?.id || `T-${String(threat?.number || idx + 1).padStart(3, '0')}`;
}

function mitigationId(threat: any, mitigation: any, idx = 0): string {
  return mitigation?.id || `${stableThreatId(threat)}.mit.${idx + 1}`;
}

function normalizeText(value: any): string {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function joinList(value: any, separator = LIST_SEPARATOR): string {
  if (!Array.isArray(value)) return normalizeText(value);
  return value.map(normalizeText).filter(Boolean).join(separator);
}

function resolvedSourceDetails(sourceRefs: string[]): any[] {
  const data = getThreatAuditData();
  return sourceRefs.map((sourceRef) => {
    const source = data.getContentSource(sourceRef);
    if (!source) return null;
    return {
      sourceRef,
      authority: source.authority || '',
      title: source.title || '',
      version: source.version || '',
      publicationDate: source.publicationDate || '',
      url: source.url || '',
      modules: Array.isArray(source.modules) ? [...source.modules] : [],
      evidence: Array.isArray(source.evidence) ? [...source.evidence] : [],
    };
  }).filter(Boolean);
}

function firstSentence(value: any, max = 240): string {
  const text = normalizeText(value);
  if (text.length <= max) return text;
  const slice = text.slice(0, max);
  const boundary = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('; '), slice.lastIndexOf(', '));
  return `${slice.slice(0, boundary > 90 ? boundary + 1 : max).trim()} ...`;
}

function threatName(threat: any, translate: any): string {
  return translated(translate, threat.nameKey, threat.name || threat.title || threat.id || '');
}

function threatDescription(threat: any, translate: any): string {
  return translated(translate, threat.descKey, threat.description || threat.desc || '');
}

function phaseLabel(threat: any, translate: any): string {
  const phase = getThreatAuditData().PHASES[threat.phaseId];
  return phase ? translated(translate, phase.labelKey, phase.fallback) : threat.phaseId || '';
}

function titleCaseFromClause(value: any): string {
  return normalizeText(value)
    .replace(/^[A-Z]+\d{0,4}(?::\d{4})?\s*[-–—]\s*/i, '')
    .replace(/^(Art\.|A\.|AML\.|NIST)\s*/i, '')
    .trim();
}

function controlIdFromMapping(entry: any): string {
  const text = normalizeText(entry);
  return (
    text.match(/^(LLM\d{2}:?20(?:25|26))/i)?.[1] ||
    text.match(/^(AML\.[A-Z0-9.]+)/i)?.[1] ||
    text.match(/^(Art\.\s*\d+(?:\(\d+\))?(?:\([a-z]\))?)/i)?.[1] ||
    text.match(/^(A\.\d+(?:\.\d+)?)/i)?.[1] ||
    text.match(/^(Govern|Map|Measure|Manage)\s+[0-9.]+/i)?.[0] ||
    text.match(/^(BSI\s+[^–-]+)/i)?.[1] ||
    text.split(/\s[-–—]\s/)[0] ||
    text
  ).trim();
}

function mappingType(frameworkId: string, entry: any): string {
  const text = normalizeText(entry).toLowerCase();
  if (frameworkId === 'euAiAct' || frameworkId === 'gdpr') return 'regulatory-obligation';
  if (frameworkId === 'iso42001' || frameworkId === 'iso27001' || frameworkId === 'bsi') return 'control-framework';
  if (text.includes('risk') || text.includes('govern') || text.includes('measure')) return 'risk-management';
  if (frameworkId === 'mitre') return 'attack-technique';
  if (frameworkId === 'owasp') return 'threat-category';
  return 'context-reference';
}

function confidenceForMapping(frameworkId: string, entry: any): string {
  const text = normalizeText(entry);
  if (/^(LLM\d{2}:?20(?:25|26)|AML\.|Art\.|A\.\d+|Govern|Map|Measure|Manage)/i.test(text)) return 'structural-high-needs-review';
  if (frameworkId === 'bsi' && text.length > 20) return 'structural-medium-needs-review';
  return 'needs-review';
}

// Explicit catalogue value first: the evidence type is reviewed control content
// and must not depend on the wording or the language of the label. The keyword
// heuristic below stays only as a fallback for entries without a value (custom
// catalogues, retired mitigations, open vocabulary decisions).
function explicitEvidenceType(mitigation: any): string {
  return normalizeText(mitigation?.evidenceType);
}

// Same rule for owner role and maturity level: a mitigation whose wording was
// revised keeps the reviewed values in the catalogue, so a reworded label can
// shift neither of them (and DE and EN rows share one value). The heuristics
// below stay the fallback for entries without a value.
function explicitOwnerRole(mitigation: any): string {
  return normalizeText(mitigation?.ownerRole);
}

function explicitMaturityLevel(mitigation: any): string {
  return normalizeText(mitigation?.maturityLevel);
}

function evidenceTypeForMitigation(label: any): string {
  const text = normalizeText(label).toLowerCase();
  if (text.includes('policy') || text.includes('richtlinie') || text.includes('governance')) return 'policy';
  if (text.includes('monitor') || text.includes('logging') || text.includes('audit log') || text.includes('überwachung')) return 'log-monitoring';
  if (text.includes('test') || text.includes('red team') || text.includes('validation') || text.includes('validierung')) return 'test-report';
  if (text.includes('access') || text.includes('zugriff') || text.includes('auth') || text.includes('least privilege')) return 'configuration';
  if (text.includes('scan') || text.includes('sast') || text.includes('dast') || text.includes('dependency')) return 'scan-report';
  if (text.includes('training') || text.includes('awareness') || text.includes('schulung')) return 'training-record';
  if (text.includes('supplier') || text.includes('lieferant') || text.includes('audit')) return 'supplier-assessment';
  if (text.includes('dlp') || text.includes('egress') || text.includes('exfiltration')) return 'security-telemetry';
  return 'control-evidence';
}

function ownerRoleForMitigation(label: any, threat: any): string {
  const text = `${label} ${threat.riskType || ''}`.toLowerCase();
  if (text.includes('privacy') || text.includes('datenschutz') || text.includes('dlp')) return 'Datenschutz / Security';
  if (text.includes('supplier') || text.includes('lieferant') || text.includes('contract')) return 'Procurement / Third-Party Risk';
  if (text.includes('model') || text.includes('training') || text.includes('dataset') || text.includes('label')) return 'AI Engineering / Model Owner';
  if (text.includes('policy') || text.includes('governance') || threat.riskType === 'org') return 'AI Governance / Risk Owner';
  if (text.includes('tool') || text.includes('mcp') || text.includes('api')) return 'Platform Engineering / Security';
  return 'Security Owner';
}

function maturityLevelForMitigation(label: any): string {
  const text = normalizeText(label).toLowerCase();
  if (text.includes('continuous') || text.includes('monitor') || text.includes('regelmäßig')) return 'managed';
  if (text.includes('audit') || text.includes('review') || text.includes('test')) return 'defined';
  return 'repeatable';
}

function threatFocus(threat: any, translate: any, language: string): string {
  const name = threatName(threat, translate);
  const phase = phaseLabel(threat, translate);
  const desc = firstSentence(threatDescription(threat, translate), 220);
  return language === 'en'
    ? `${name} in the ${phase} phase: ${desc}`
    : `${name} in der Phase ${phase}: ${desc}`;
}

/**
 * Build the derived mitigation-control rows for a catalogue. One row per
 * `recommendedMitigations` entry per threat. Defaults to the active catalogue
 * (query layer).
 */
export function buildMitigationControls(catalog: any = getCatalog(), options: ThreatAuditOptions = {}): any[] {
  const data = getThreatAuditData();
  const language = normalizeLanguage(options.language);
  const translate = options.translate || defaultTranslate;
  return (catalog.threats || []).flatMap((threat: any, threatIndex: number) => {
    const threatId = stableThreatId(threat, threatIndex);
    const name = threatName(threat, translate);
    const focus = threatFocus(threat, translate, language);
    return (threat.recommendedMitigations || []).map((mitigation: any, mitigationIndex: number) => {
      const id = mitigationId(threat, mitigation, mitigationIndex);
      const label = translated(translate, mitigation.labelKey, mitigation.label || mitigation.title || id);
      const guidance = data.getMitigationInfo(id, { language, label }) || {};
      const evidenceType = explicitEvidenceType(mitigation) || evidenceTypeForMitigation(label);
      const ownerRole = explicitOwnerRole(mitigation) || ownerRoleForMitigation(label, threat);
      const objective = language === 'en'
        ? `Reduce the risk of ${name} by implementing "${label}" as a controlled, testable safeguard.`
        : `Das Risiko "${name}" durch die Maßnahme "${label}" als prüfbare Kontrolle reduzieren.`;
      const applicability = language === 'en'
        ? `Applicable when the assessed system has exposure to ${focus}.`
        : `Anwendbar, wenn das bewertete System gegenüber ${focus} exponiert ist.`;
      const testProcedure = language === 'en'
        ? `Verify "${label}" with a representative ${name} misuse or failure scenario and document pass/fail evidence.`
        : `"${label}" mit einem repräsentativen Missbrauchs- oder Fehlerszenario zu "${name}" prüfen und Pass/Fail-Nachweise dokumentieren.`;
      const evidenceExample = language === 'en'
        ? `${evidenceType}: ${guidance.evidence || `${label} evidence record for ${name}`}`
        : `${evidenceType}: ${guidance.evidence || `${label}-Nachweis für ${name}`}`;
      const row = {
        mitigationId: id,
        threatId,
        threatName: name,
        mitigationIndex: mitigationIndex + 1,
        label,
        labelKey: mitigation.labelKey || '',
        controlObjective: objective,
        controlOwner: ownerRole,
        ownerRole,
        applicabilityCondition: applicability,
        implementationAnchor: joinList(guidance.implementation) || (language === 'en'
          ? `Implement "${label}" in the affected data, model, application or operational workflow.`
          : `"${label}" im betroffenen Daten-, Modell-, Anwendungs- oder Betriebsprozess umsetzen.`),
        testProcedure,
        evidenceType,
        evidenceExample,
        residualRiskCriterion: language === 'en'
          ? `Residual risk may be accepted only when ${evidenceType} is current, exceptions are approved, and ${name} scenarios are covered.`
          : `Restrisiko darf nur akzeptiert werden, wenn ${evidenceType} aktuell ist, Ausnahmen freigegeben sind und "${name}"-Szenarien abgedeckt sind.`,
        frequency: evidenceType === 'policy' ? 'annual-or-change-driven' : 'release-and-quarterly',
        maturityLevel: explicitMaturityLevel(mitigation) || maturityLevelForMitigation(label),
        controlStrength: evidenceType === 'log-monitoring' || evidenceType === 'security-telemetry' ? 'detective' : 'preventive',
        what: guidance.what || '',
        when: guidance.when || '',
        evidence: guidance.evidence || '',
        owner: '',
        reviewer: '',
        reviewedAt: '',
        decisionReason: '',
        waiverId: '',
        testEvidence: '',
        reviewStatus: 'needs-domain-review',
      };
      return data.applyReview('mitigation-control', id, row, language, options.reviews);
    });
  });
}

/**
 * Build the derived mapping-rationale rows for a catalogue. One row per framework
 * mapping entry per threat. Defaults to the active catalogue (query layer).
 */
export function buildMappingRationales(catalog: any = getCatalog(), options: ThreatAuditOptions = {}): any[] {
  const data = getThreatAuditData();
  const language = normalizeLanguage(options.language);
  const translate = options.translate || defaultTranslate;
  return (catalog.threats || []).flatMap((threat: any, threatIndex: number) => {
    const threatId = stableThreatId(threat, threatIndex);
    const name = threatName(threat, translate);
    return Object.entries(threat.mappings || {}).flatMap(([frameworkId, entries]) => {
      const framework = data.MAPPING_FRAMEWORKS[frameworkId] || { fallback: frameworkId, version: '' };
      return (Array.isArray(entries) ? entries : []).map((entry: any, entryIndex: number) => {
        const referenceEvidence = data.resolveReferenceEvidence(
          threatId,
          frameworkId,
          normalizeText(entry),
          { language, threat },
        );
        // A parseable framework-looking string is not evidence. Only an exact
        // normalized relation may contribute a source reference.
        const sourceRefs = referenceEvidence?.documentId
          ? [referenceEvidence.documentId]
          : [];
        const sources = resolvedSourceDetails(sourceRefs);
        const controlId = referenceEvidence?.officialIdentifier || controlIdFromMapping(entry);
        const type = mappingType(frameworkId, entry);
        const sourceEvidenceSummary = referenceEvidence
          ? [
              referenceEvidence.sourceAuthority,
              referenceEvidence.sourceVersion,
              referenceEvidence.sourcePublicationDate
                ? `(${referenceEvidence.sourcePublicationDate})`
                : '',
              referenceEvidence.sourceLocator,
            ].filter(Boolean).join(' ')
          : sources
              .map((source: any) => `${source.authority} ${source.version} (${source.publicationDate})`)
              .filter(Boolean)
              .join(LIST_SEPARATOR);
        const rationale = referenceEvidence?.relationBasis || (language === 'en'
          ? `Unverified imported reference "${entry}". No official framework relation is claimed until an exact primary-source record is reviewed.`
          : `Nicht verifizierte importierte Referenz „${entry}“. Ohne geprüften Primärquellen-Datensatz wird keine offizielle Framework-Relation behauptet.`);
        const mappingRowId = `${threatId}.${frameworkId}.${String(entryIndex + 1).padStart(2, '0')}`;
        const row = {
          mappingId: mappingRowId,
          threatId,
          threatName: name,
          frameworkId,
          frameworkLabel: framework.fallback || frameworkId,
          frameworkVersion: referenceEvidence?.frameworkVersion || framework.version || '',
          controlId,
          controlTitle:
            referenceEvidence?.officialTitle ||
            referenceEvidence?.officialShortContent ||
            titleCaseFromClause(entry) ||
            controlId,
          clause: entry,
          mappingType: referenceEvidence?.relationType || type,
          relationType: referenceEvidence?.relationType || '',
          relationTypeLabel: referenceEvidence?.relationTypeLabel || '',
          rationale,
          fitRationale: rationale,
          nonFitScopeExclusion: referenceEvidence?.applicability || '',
          confidence: referenceEvidence ? 'high' : confidenceForMapping(frameworkId, entry),
          confidenceBasis: referenceEvidence
            ? 'exact-reference-and-relation-record; human release approval tracked separately'
            : 'structural-catalog-link; final confidence requires reviewer acceptance',
          sourceRef: joinList(sourceRefs, ', '),
          sourceRefs,
          sourceDetails: sources,
          sourceEvidenceSummary,
          officialIdentifier: referenceEvidence?.officialIdentifier || '',
          officialTitle: referenceEvidence?.officialTitle || '',
          officialShortContent: referenceEvidence?.officialShortContent || '',
          officialLabelKind: referenceEvidence?.officialLabelKind || '',
          sourceAuthority: referenceEvidence?.sourceAuthority || '',
          sourceTitle: referenceEvidence?.sourceTitle || '',
          sourceVersion: referenceEvidence?.sourceVersion || '',
          sourcePublicationDate: referenceEvidence?.sourcePublicationDate || '',
          sourceRetrievedAt: referenceEvidence?.sourceRetrievedAt || '',
          sourceUrl: referenceEvidence?.sourceUrl || '',
          sourceLandingPageUrl: referenceEvidence?.sourceLandingPageUrl || '',
          sourceLocator: referenceEvidence?.sourceLocator || '',
          sourceSha256: referenceEvidence?.sourceSha256 || '',
          primarySource: referenceEvidence?.primarySource === true,
          evidenceVersion: referenceEvidence?.evidenceVersion || '',
          relationSetSha256: referenceEvidence?.relationSetSha256 || '',
          catalogId: referenceEvidence?.catalogId || '',
          reviewedCatalogVersion: referenceEvidence?.reviewedCatalogVersion || '',
          threatSemanticSha256: referenceEvidence?.threatSemanticSha256 || '',
          verificationStatus: referenceEvidence?.verificationStatus || 'unverified',
          independentlyVerified: referenceEvidence?.independentlyVerified === true,
          independentReviewer: referenceEvidence?.reviewedBy || '',
          verificationMethod: referenceEvidence?.reviewMethod || '',
          reviewArtifactId: referenceEvidence?.reviewArtifactId || '',
          reviewArtifactRelationKey: referenceEvidence?.reviewArtifactRelationKey || '',
          sourceVerifiedAt: referenceEvidence?.verifiedAt || '',
          nextReviewAt: referenceEvidence?.nextReviewAt || '',
          humanApprovalStatus: referenceEvidence?.humanApprovalStatus || 'not-applicable',
          humanApprovedBy: referenceEvidence?.humanApprovedBy || '',
          humanApprovedAt: referenceEvidence?.humanApprovedAt || '',
          humanApprovalRecord: referenceEvidence?.humanApprovalRecord || '',
          humanApprovalEvidenceVersion: referenceEvidence?.humanApprovalEvidenceVersion || '',
          humanApprovalRelationSetSha256:
            referenceEvidence?.humanApprovalRelationSetSha256 || '',
          humanApprovalEvidenceBindingSha256:
            referenceEvidence?.humanApprovalEvidenceBindingSha256 || '',
          moduleId: 'threat-analysis',
          affectedIds: [threatId],
          reviewStatus:
            !referenceEvidence
              ? 'needs-framework-review'
              : referenceEvidence.humanApprovalStatus === 'approved'
              ? 'reviewed'
              : 'needs-human-approval',
          owner: '',
          reviewer: '',
          reviewedAt: '',
          reviewerDecision:
            referenceEvidence?.humanApprovalStatus === 'approved' ? 'approved' : 'pending',
          sourceQuoteRef: referenceEvidence?.sourceLocator || '',
        };
        return data.applyReview('mapping-rationale', mappingRowId, row, language, options.reviews);
      });
    });
  });
}

// ── Shared helpers exported for the controls context (core → core) ───────────

/** Stable threat id for a catalogue threat (re-used by the controls graph). */
export function threatStableId(threat: any, idx = 0): string {
  return stableThreatId(threat, idx);
}

/** Translate a threat name (re-used by the controls graph node labels). */
export function threatDisplayName(threat: any, translate?: (key: string) => string): string {
  return threatName(threat, translate || defaultTranslate);
}

/** Resolve the source refs for a single framework mapping entry (graph reuse). */
export function sourceRefsForMappingEntry(_frameworkId: string, _entry: any): string[] {
  // Without threatId there is no exact relation key. Returning a guessed
  // framework document would turn syntax into evidence, so this helper
  // deliberately fails closed. Call resolveReferenceEvidence with all three
  // identity fields instead.
  return [];
}
