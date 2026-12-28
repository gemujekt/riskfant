/**
 * @file export/annex-consistency.js
 * @module export/annex-consistency
 *
 * Pure, deterministic INTEGRITY evaluator for the EU AI Act export documents: the
 * provider Annex IV technical documentation (C-series, evaluateAnnexConsistency) and
 * the Art. 26 ff. deployer dossier (D-series, evaluateDeployerConsistency). It checks
 * a small, declarative set of cross-field INVARIANTS on the assembled compliance
 * picture and returns structured findings. It also derives the pre-export
 * confirmation (exportConfirmationFinding) and the picker applicability
 * (formatApplicability) from those same invariants, so the UI never drifts from them.
 *
 * WHY THIS EXISTS:
 *   The Annex IV export model is assembled from several independent state reads
 *   (`highRisk`, `riskClass`, obligations, role/entityType, lifecycle phase,
 *   intended purpose). Those reads are individually correct, but without a
 *   cross-check a partial / not-finalized assessment could emit a document that
 *   contradicts itself, e.g.:
 *     - `highRisk = true` while the risk class is empty ("not classified"),
 *     - a high-risk system whose Art. 9 / Art. 14 core duties are absent, so the
 *       per-section notes read "no obligations apply" - the exact opposite of the
 *       truth for a high-risk system,
 *     - an Annex IV document (a PROVIDER duty under Art. 11) for a system that is
 *       classified as a deployer, with no Art. 25 role clarification,
 *     - a production system without an intended purpose or a finalized class.
 *   Each of those is a SYMPTOM of one structural gap: a contradiction that reaches
 *   the artifact undetected. This module is the invariant layer that detects it.
 *
 * DESIGN:
 *   - Pure: no DOM, no window, no I/O, no Date/random. Identical output in Node
 *     and the browser. The only dependency is the i18n layer for the human-facing
 *     title/detail of each finding; the regulatory references and stable ids are
 *     code constants so a consumer can act on them language-independently.
 *   - INPUT-INDEPENDENT: the evaluator takes a normalized `facts` object, never
 *     the raw state. The same rules hold for every assessment; the concrete
 *     divergent values travel in each finding's `observed` block so an auditor
 *     sees what specifically tripped the rule.
 *   - Never fabricates: a contradiction is reported, never silently "repaired".
 *     Resolving it remains an explicit step in the EU AI Act assessment, in line
 *     with the engine's no-fabrication contract.
 */

import { t } from '../core/i18n.js';

/** Document type that carries provider technical-documentation duties (Art. 11). */
export const ANNEX_IV_DOCUMENT_TYPE = 'eu-ai-act-annex-iv';

/** Overall integrity verdict for an Annex IV document. */
export const ANNEX_CONSISTENCY_STATUS = Object.freeze({
  /** No invariant tripped. */
  CONSISTENT: 'consistent',
  /** Only non-blocking ("high") findings: the document is usable but flagged. */
  ATTENTION: 'attention',
  /** At least one critical contradiction: the document contradicts itself. */
  BLOCKING: 'blocking',
});

/** Stable, language-independent invariant ids (audit references). */
export const ANNEX_INVARIANTS = Object.freeze({
  RISK_CLASS_FLAG_DIVERGENCE: 'AIAC-C1',
  HIGH_RISK_OBLIGATIONS_MISSING: 'AIAC-C2',
  ROLE_DOCTYPE_MISMATCH: 'AIAC-C3',
  PRODUCTION_PURPOSE_MISSING: 'AIAC-C4',
  PRODUCTION_UNCLASSIFIED: 'AIAC-C5',
  PROHIBITED_DOCUMENTED: 'AIAC-C6',
  ANNEX_IV_NOT_HIGH_RISK: 'AIAC-C7',
  PRODUCTION_CONFORMITY_INCOMPLETE: 'AIAC-C8',
  PRODUCTION_SUBSTANCE_UNEVIDENCED: 'AIAC-C9',
  ANNEX_IV_SECTION_B_ONLY: 'AIAC-C10',
});

/**
 * Stable, language-independent ids for the Art. 26 ff. DEPLOYER-dossier invariants.
 * A separate D-series so an audit reference never collides with the provider Annex IV
 * C-series, even where the concept is symmetric (role, prohibited).
 */
export const DEPLOYER_INVARIANTS = Object.freeze({
  DOSSIER_CORE_NOT_HIGH_RISK: 'AIAC-D1',
  DOSSIER_ROLE_MISMATCH: 'AIAC-D2',
  DOSSIER_PROHIBITED: 'AIAC-D3',
  DOSSIER_SECTION_B_ONLY: 'AIAC-D4',
});

/**
 * Annex IV points whose SUBSTANCE is inherently external (the assessment never
 * holds it) and which no checklist-completion invariant covers: §2 data /
 * architecture / algorithm datasheets (Art. 10) and §4 concrete performance
 * metrics (Art. 15). In production these need an evidence reference. §8 is covered
 * by C8 (conformity checklist) and is therefore not repeated here.
 */
const C9_SUBSTANTIVE_POINTS = Object.freeze([2, 4]);

/**
 * Roles that legitimately bear (or hold) the Annex IV technical documentation:
 * the provider (Art. 11), the product manufacturer that places a high-risk AI
 * system on the market under its own name (Art. 25(3)), and the authorised
 * representative that keeps the documentation available (Art. 22). An assessment
 * whose recorded roles include none of them is a role/document mismatch (C3).
 */
const ANNEX_IV_PROVIDER_EQUIVALENT_ROLES = new Set([
  'provider',
  'productManufacturer',
  'authorisedRepresentative',
]);

/**
 * Finalized risk classes for which Annex IV technical documentation does NOT
 * apply: Annex IV is an Art. 11 duty for HIGH-RISK systems only. An empty class
 * is not in this set (that is C5's scope); 'prohibited' is not in this set (that
 * is C6's scope); 'authorisedRepresentative' is a role-derived class that can still
 * carry the duty under Art. 22. 'manufacturerOnly' is assigned without high risk only,
 * so Art. 25(3), which concerns high-risk systems, never applies to it.
 */
const ANNEX_IV_INAPPLICABLE_CLASSES = new Set([
  'limited',
  'gpaiModel',
  'gpaiModelSystemicRisk',
  'manufacturerOnly',
  'minimal',
  'outOfScope',
  'excluded',
]);

/** Risk classes that count as a FINALIZED determination (non-empty resolution). */
const FINALIZED_RISK_CLASSES = new Set([
  'prohibited',
  'high',
  'limited',
  'gpaiModel',
  'gpaiModelSystemicRisk',
  'minimal',
  'manufacturerOnly',
  'authorisedRepresentative',
  'outOfScope',
  'excluded',
]);

// ── i18n helper ───────────────────────────────────────────────────────────────
/**
 * Resolve an i18n key with a stable fallback. Mirrors the defensive
 * `t(...) !== key` pattern used across the export layer so a missing key never
 * leaks the raw key into a compliance artifact.
 * @param {string} key
 * @param {string} fallback
 * @returns {string}
 */
function tr(key, fallback) {
  const value = t(key);
  return value && value !== key ? value : fallback;
}

/** Trim a value to a string, coercing non-strings to ''. */
function str(value) {
  return typeof value === 'string' ? value.trim() : '';
}

/** The recorded roles, or the primary role for facts without them; empty when no role is known. */
function rolesOf(f) {
  const roles = (Array.isArray(f.entityRoles) ? f.entityRoles : []).map(str).filter(Boolean);
  return roles.length > 0 ? roles : [str(f.entityType)].filter(Boolean);
}

/** Whether one of the roles bears the Annex IV documentation. An unknown role is not judged. */
function bearsProviderRole(f) {
  return (
    f.entityRoles.length === 0 ||
    f.entityRoles.some((role) => ANNEX_IV_PROVIDER_EQUIVALENT_ROLES.has(role))
  );
}

/**
 * Classification facts of an export model (buildAiActModel): the one input of the picker preview,
 * of both documents and of the non-applicability record, so that they cannot disagree.
 * `entityRoles` holds every role the assessment establishes; without them the primary role counts.
 * @param {object} model
 */
export function classificationFacts(model) {
  const m = model && typeof model === 'object' ? model : {};
  return {
    riskClass: str(m.riskClass),
    highRisk: m.highRisk === true,
    prohibited: m.prohibited === true,
    entityType: str(m.entityType),
    entityRoles: rolesOf(m),
    sectionBOnlyHighRisk: m.sectionBOnlyHighRisk === true,
  };
}

/**
 * Whether the provider obligations for high-risk systems (Art. 9 to 15, 43, 47) are owed: high-risk
 * class, a provider role and not only Annex I, Section B, for which Art. 2(2) leaves Chapter III
 * inapplicable. Prohibited is a class of its own (C6). Also decides the section notes of the
 * document, so that they and the integrity block never disagree.
 * @param {object} facts see classificationFacts()
 */
export function owesHighRiskProviderDuties(facts) {
  const highRisk = facts.highRisk || facts.riskClass === 'high';
  return highRisk && !facts.sectionBOnlyHighRisk && bearsProviderRole(facts);
}

/**
 * Normalize the loosely-typed facts a caller passes in. Defensive against
 * partial or older input shapes: unknown shapes degrade to the "absent" reading
 * rather than throwing, so the evaluator never crashes a real export.
 * @param {object} facts
 */
function normalizeFacts(facts) {
  const f = facts && typeof facts === 'object' ? facts : {};
  return {
    ...classificationFacts(f),
    documentType: str(f.documentType),
    deploymentPhase: str(f.deploymentPhase).toLowerCase(),
    intendedPurpose: str(f.intendedPurpose),
    hasArt9: f.hasArt9 === true,
    hasArt10: f.hasArt10 === true,
    hasArt12: f.hasArt12 === true,
    hasArt13: f.hasArt13 === true,
    hasArt14: f.hasArt14 === true,
    hasArt15: f.hasArt15 === true,
    // Whether the conformity duties are DONE (checked), not merely present: Art. 43
    // conformity assessment, Art. 47 EU declaration of conformity.
    conformityAssessed: f.conformityAssessed === true,
    declarationOfConformity: f.declarationOfConformity === true,
    // The conformity duties are captured but apply only from a later application date.
    conformityScheduled: f.conformityScheduled === true,
    // Annex IV points (1..9) that carry an evidence reference.
    evidencePoints: new Set(
      (Array.isArray(f.evidencePoints) ? f.evidencePoints : []).map(Number).filter(Number.isFinite),
    ),
    classificationFinalized: f.classificationFinalized === true,
  };
}

/**
 * @typedef {object} AnnexConsistencyFinding
 * @property {string} id stable invariant id (e.g. "AIAC-C1")
 * @property {'critical'|'high'} severity
 * @property {string} title localized one-line title
 * @property {string} detail localized explanation + remediation
 * @property {string[]} fields the model fields the invariant relates
 * @property {string} regulatoryReference EU AI Act articles, e.g. "Art. 9 · Art. 14"
 * @property {object} observed the concrete divergent values for this assessment
 */

/**
 * Evaluate the Annex IV integrity invariants over a normalized facts object.
 *
 * The rules are intentionally few and orthogonal; each maps to one reportable
 * contradiction class. A `critical` finding means the artifact contradicts
 * itself (a logical impossibility for a coherent document); a `high` finding
 * means a material gap that the lifecycle phase makes non-optional.
 *
 * SCOPE NOTES:
 *   - Only `production` triggers C4/C5. `pilot` is excluded on purpose: a sandbox
 *     or pre-production phase may lawfully operate under a provisional status
 *     (Art. 57-63), so requiring a finalized class/purpose there would false-fire.
 *   - C2 gates on Art. 9/14 but the catalog co-bundles Art. 9/10/12/13/14/15 under
 *     one high-risk obligation, so they are present-or-absent together; the gate is
 *     a faithful proxy for the bundle and the report names the full missing set.
 *
 * @param {object} facts {
 *   documentType, riskClass, highRisk, prohibited, entityType, entityRoles,
 *   sectionBOnlyHighRisk, deploymentPhase, intendedPurpose, hasArt9, hasArt10,
 *   hasArt12, hasArt13, hasArt14, hasArt15, conformityAssessed,
 *   declarationOfConformity, conformityScheduled, classificationFinalized }
 * @returns {{ status:string, findingCount:number, findings:AnnexConsistencyFinding[] }}
 */
export function evaluateAnnexConsistency(facts = {}) {
  const f = normalizeFacts(facts);
  const findings = [];

  const classIsFinalized = FINALIZED_RISK_CLASSES.has(f.riskClass);
  const classResolvesHigh = f.riskClass === 'high' || f.riskClass === 'prohibited';
  // High-risk and prohibited are kept SEPARATE: prohibited is its own contradiction
  // class (C6), and a prohibited system has no Art. 9/14 market-placement duties, so
  // it must not trip C2.
  const isProhibited = f.prohibited || f.riskClass === 'prohibited';
  const isProviderDocument = f.documentType === ANNEX_IV_DOCUMENT_TYPE;
  const inProduction = f.deploymentPhase === 'production';
  // Art. 9/14 are PROVIDER duties (Art. 16). They are only OWED when a recorded role is
  // provider-equivalent or no role is captured yet (Annex IV implies provider context).
  // Without a provider role (only deployer/distributor/importer) their
  // absence is expected - the deployer's own duties live under Art. 26 - and the
  // structural finding is the role mismatch (C3), not a missing-obligation gap.
  const owesProviderDuties = owesHighRiskProviderDuties(f);

  // C1 - the high-risk/prohibited flag and the risk class contradict each other.
  // Such a determination logically IMPLIES a high (or prohibited) class; an
  // empty/other class next to the flag is an internal contradiction, not a gap.
  if ((f.highRisk || f.prohibited) && !classResolvesHigh) {
    findings.push({
      id: ANNEX_INVARIANTS.RISK_CLASS_FLAG_DIVERGENCE,
      severity: 'critical',
      title: tr('export.annex.integrity.c1.title', 'Risk class contradicts the high-risk flag'),
      detail: tr(
        'export.annex.integrity.c1.detail',
        'The system is flagged as high-risk but no matching finalized risk class is present. Complete the classification in the EU AI Act assessment so the flag and the risk class agree.',
      ),
      fields: ['highRisk', 'riskClass'],
      regulatoryReference: 'Art. 6 · Art. 11',
      observed: {
        highRisk: f.highRisk,
        prohibited: f.prohibited,
        riskClass: f.riskClass || null,
        classificationFinalized: f.classificationFinalized,
      },
    });
  }

  // C2 - a high-risk system whose CORE duties are absent from the model. The gate
  // is the two most distinctive duties (risk management Art. 9, human oversight
  // Art. 14); the report NAMES the full mandatory set actually missing among
  // Art. 9/10/12/13/14/15 so the auditor sees the complete scope. In the catalog
  // these are co-bundled under providerHighRisk, so they are present-or-absent
  // together - the Art. 9/14 gate is therefore a faithful proxy for the bundle.
  // An obligation that applies only from a later date counts as captured.
  // Prohibited systems are excluded (they have no such duties; see C6); explicit
  // non-provider roles are excluded too (they owe Art. 26, not Art. 9/14; see C3).
  if (owesProviderDuties && (!f.hasArt9 || !f.hasArt14)) {
    const core = [
      [9, f.hasArt9],
      [10, f.hasArt10],
      [12, f.hasArt12],
      [13, f.hasArt13],
      [14, f.hasArt14],
      [15, f.hasArt15],
    ];
    const missing = core.filter(([, present]) => !present).map(([n]) => `Art. ${n}`);
    findings.push({
      id: ANNEX_INVARIANTS.HIGH_RISK_OBLIGATIONS_MISSING,
      severity: 'critical',
      title: tr('export.annex.integrity.c2.title', 'High-risk system without its core obligations'),
      detail: tr(
        'export.annex.integrity.c2.detail',
        'For a high-risk system the core obligations risk management (Art. 9) and/or human oversight (Art. 14) are missing from the assessment model. Capture them in the EU AI Act assessment.',
      ),
      fields: ['highRisk', 'requirementRows'],
      regulatoryReference: 'Art. 9 · Art. 14',
      observed: { highRisk: true, missingArticles: missing },
    });
  }

  // C3 - role / document-type mismatch. Annex IV technical documentation is borne
  // by the provider (Art. 11) and, by extension, the product manufacturer
  // (Art. 25(3)) and the authorised representative (Art. 22). When none of the
  // recorded roles is one of them (deployer, distributor, importer), Annex IV is a
  // structural role error: the deployer's duty picture under Art. 26 differs entirely
  // from the provider's, so the document would falsely claim provider status. Under
  // Annex I, Section B the document applies to no role (C10).
  if (isProviderDocument && !f.sectionBOnlyHighRisk && !bearsProviderRole(f)) {
    findings.push({
      id: ANNEX_INVARIANTS.ROLE_DOCTYPE_MISMATCH,
      severity: 'critical',
      title: tr('export.annex.integrity.c3.title', 'Role and document type do not match'),
      detail: tr(
        'export.annex.integrity.c3.detail',
        'Annex IV technical documentation is borne by the provider (Art. 11) and, by extension, the product manufacturer (Art. 25(3)) and the authorised representative (Art. 22). None of the recorded roles carries this duty. Distributors, importers and deployers are considered providers only under the conditions of Art. 25(1) (own name or trademark, substantial modification or changed intended purpose).',
      ),
      fields: ['entityType', 'documentType'],
      regulatoryReference: 'Art. 11 · Art. 25 · Art. 22',
      observed: {
        entityType: f.entityType,
        entityRoles: f.entityRoles,
        documentType: f.documentType,
      },
    });
  }

  // C4 - a production system without a documented intended purpose. The intended
  // purpose is the basis of the high-risk assessment (Art. 6) and a mandatory
  // part of the instructions for use (Art. 13); its absence in production is a
  // material gap, not a stylistic one.
  if (inProduction && !f.intendedPurpose) {
    findings.push({
      id: ANNEX_INVARIANTS.PRODUCTION_PURPOSE_MISSING,
      severity: 'high',
      title: tr(
        'export.annex.integrity.c4.title',
        'Production system without a documented intended purpose',
      ),
      detail: tr(
        'export.annex.integrity.c4.detail',
        'The system is in production but no intended purpose is captured. Add it in the finished document.',
      ),
      fields: ['deploymentPhase', 'intendedPurpose'],
      regulatoryReference: 'Art. 6 · Art. 13',
      observed: { deploymentPhase: f.deploymentPhase, intendedPurpose: null },
    });
  }

  // C5 - a production system without a finalized EU risk classification. Operating
  // a system in production before its classification is concluded leaves the whole
  // obligation picture unverified.
  if (inProduction && !classIsFinalized) {
    findings.push({
      id: ANNEX_INVARIANTS.PRODUCTION_UNCLASSIFIED,
      severity: 'high',
      title: tr(
        'export.annex.integrity.c5.title',
        'Production system without a finalized risk class',
      ),
      detail: tr(
        'export.annex.integrity.c5.detail',
        'The system is in production but its EU risk class is not finalized. Complete the classification in the EU AI Act assessment.',
      ),
      fields: ['deploymentPhase', 'riskClass'],
      regulatoryReference: 'Art. 6',
      observed: { deploymentPhase: f.deploymentPhase, riskClass: f.riskClass || null },
    });
  }

  // C6 - an Annex IV document for a PROHIBITED practice. Annex IV technical
  // documentation presupposes lawful market placement; a prohibited system
  // (Art. 5) must not be placed on the market or put into service, so a valid
  // Annex IV document cannot exist for it. Documenting it anyway is falsified
  // conformity evidence.
  if (isProviderDocument && isProhibited) {
    findings.push({
      id: ANNEX_INVARIANTS.PROHIBITED_DOCUMENTED,
      severity: 'critical',
      title: tr(
        'export.annex.integrity.c6.title',
        'Annex IV document for a prohibited AI practice',
      ),
      detail: tr(
        'export.annex.integrity.c6.detail',
        'The system is classified as a prohibited practice (Art. 5), but Annex IV technical documentation presupposes lawful market placement. A prohibited system must not be placed on the market or put into service and cannot have valid Annex IV documentation. Resolve the classification or stop the documentation.',
      ),
      fields: ['prohibited', 'documentType'],
      regulatoryReference: 'Art. 5 · Art. 11',
      observed: { prohibited: isProhibited, riskClass: f.riskClass || null },
    });
  }

  // C7 - an Annex IV document for a FINALIZED non-high-risk class. Annex IV is an
  // Art. 11 duty for high-risk systems only; documenting a limited/minimal/
  // out-of-scope/excluded system as Annex IV claims obligations that do not apply.
  // An empty class is C5's scope, not this rule's.
  if (isProviderDocument && ANNEX_IV_INAPPLICABLE_CLASSES.has(f.riskClass)) {
    findings.push({
      id: ANNEX_INVARIANTS.ANNEX_IV_NOT_HIGH_RISK,
      severity: 'high',
      title: tr(
        'export.annex.integrity.c7.title',
        'Annex IV document for a system that is not high-risk',
      ),
      detail: tr(
        'export.annex.integrity.c7.detail',
        'Annex IV technical documentation applies only to high-risk AI systems (Art. 11). The finalized risk class does not trigger this duty. Confirm the classification, or use the transparency obligations (Art. 50) where they apply instead of Annex IV.',
      ),
      fields: ['riskClass', 'documentType'],
      regulatoryReference: 'Art. 6 · Art. 11',
      observed: { riskClass: f.riskClass || null },
    });
  }

  // C8 - READINESS: a high-risk system already in production whose conformity is
  // not completed. Before a high-risk AI system may be placed on the market or put
  // into service it needs a completed conformity assessment (Art. 43) AND an EU
  // declaration of conformity (Art. 47). "Done" means the checklist item has a
  // current completed attestation, not merely presence or a stale carried-forward
  // check mark. This is a MARKET-READINESS gap (high), distinct from the
  // internal-consistency contradictions above: an export can be free of
  // contradictions yet still not be market-ready. It does not fire before the
  // conformity duties apply.
  if (
    inProduction &&
    owesProviderDuties &&
    !f.conformityScheduled &&
    (!f.conformityAssessed || !f.declarationOfConformity)
  ) {
    const missing = [];
    if (!f.conformityAssessed) missing.push('Art. 43');
    if (!f.declarationOfConformity) missing.push('Art. 47');
    findings.push({
      id: ANNEX_INVARIANTS.PRODUCTION_CONFORMITY_INCOMPLETE,
      severity: 'high',
      title: tr(
        'export.annex.integrity.c8.title',
        'Production high-risk system without completed conformity',
      ),
      detail: tr(
        'export.annex.integrity.c8.detail',
        'A high-risk system in production requires a completed conformity assessment (Art. 43) and an EU declaration of conformity (Art. 47) before it may be placed on the market or put into service. These are not marked done in the assessment. Complete them before operating in production.',
      ),
      fields: ['deploymentPhase', 'requirementRows'],
      regulatoryReference: 'Art. 43 · Art. 47',
      observed: { deploymentPhase: f.deploymentPhase, missing },
    });
  }

  // C9 - READINESS / substance: a production high-risk system whose externally-
  // substantiated points carry no evidence reference. §2 (data/architecture,
  // Art. 10) and §4 (concrete performance metrics, Art. 15) are never held by the
  // assessment itself - only an evidence reference can substantiate them. In
  // production they should be linked; a missing reference is a readiness gap that
  // an attached test report / datasheet (the evidence layer) clears.
  if (inProduction && owesProviderDuties) {
    const missingEvidence = C9_SUBSTANTIVE_POINTS.filter((p) => !f.evidencePoints.has(p));
    if (missingEvidence.length > 0) {
      findings.push({
        id: ANNEX_INVARIANTS.PRODUCTION_SUBSTANCE_UNEVIDENCED,
        severity: 'high',
        title: tr(
          'export.annex.integrity.c9.title',
          'Production high-risk point without a substance reference',
        ),
        detail: tr(
          'export.annex.integrity.c9.detail',
          'A high-risk system in production should reference the external artifacts substantiating its data/architecture (Art. 10) and its performance metrics (Art. 15) - these live outside the assessment. Link the datasheets / test report as evidence to the affected Annex IV points.',
        ),
        fields: ['deploymentPhase', 'evidence'],
        regulatoryReference: 'Art. 10 · Art. 15',
        observed: { deploymentPhase: f.deploymentPhase, missingEvidencePoints: missingEvidence },
      });
    }
  }

  // C10 - an Annex IV document for a system that is high-risk only under Annex I,
  // Section B. Art. 2(2) does not list Art. 11 among the provisions that apply; the
  // requirements come through the sectoral legislation.
  if (isProviderDocument && f.sectionBOnlyHighRisk) {
    findings.push({
      id: ANNEX_INVARIANTS.ANNEX_IV_SECTION_B_ONLY,
      severity: 'high',
      title: tr(
        'export.annex.integrity.c10.title',
        'Annex IV does not apply to systems under Annex I, Section B',
      ),
      detail: tr(
        'export.annex.integrity.c10.detail',
        'The system is high-risk only under Annex I, Section B. Art. 11 and Annex IV are not among the provisions that apply to it under Art. 2(2). The requirements for the system come through the sectoral legislation.',
      ),
      fields: ['highRiskBasis', 'documentType'],
      regulatoryReference: 'Art. 2(2) · Art. 11',
      observed: { sectionBOnlyHighRisk: true },
    });
  }

  return { status: statusFromFindings(findings), findingCount: findings.length, findings };
}

/**
 * Shared integrity verdict: one critical finding -> blocking (the artifact
 * contradicts itself), any finding -> attention (usable but flagged), else
 * consistent. Used by both the provider Annex IV and the deployer-dossier evaluators
 * so the two never compute the verdict differently.
 * @param {AnnexConsistencyFinding[]} findings
 * @returns {string}
 */
function statusFromFindings(findings) {
  if (findings.some((x) => x.severity === 'critical')) return ANNEX_CONSISTENCY_STATUS.BLOCKING;
  return findings.length > 0
    ? ANNEX_CONSISTENCY_STATUS.ATTENTION
    : ANNEX_CONSISTENCY_STATUS.CONSISTENT;
}

/**
 * Whether a risk class is a FINALIZED non-high-risk determination. Annex IV (C7)
 * does not apply to these at all; for the deployer dossier (D1) only the Art. 26/27
 * high-risk CORE falls away here, while Art. 4 (literacy) and Art. 50 (transparency)
 * remain owed by a deployer. Exported so the engine's section-level scope notes
 * key off the same membership the D1 invariant uses.
 * @param {string} riskClass
 * @returns {boolean}
 */
export function isFinalizedNonHighRiskClass(riskClass) {
  const cls = str(riskClass);
  return ANNEX_IV_INAPPLICABLE_CLASSES.has(cls);
}

/**
 * Evaluate the Art. 26 ff. DEPLOYER-dossier integrity invariants. Sibling of
 * evaluateAnnexConsistency for the provider Annex IV document, sharing the same
 * normalization, class sets and status logic.
 *
 * The invariants are intentionally few and orthogonal:
 *   - D1 (high): the dossier's Art. 26/27 HIGH-RISK core does not apply at a finalized
 *     non-high-risk class. This is NOT a "wrong document": Art. 4 literacy and Art. 50
 *     transparency are owed by a deployer at any risk class, so the dossier stays
 *     PARTIALLY applicable. Reported, but deliberately NOT an export-blocking mismatch
 *     (it is excluded from EXPORT_CONFIRMATION_INVARIANTS). This asymmetry to the
 *     provider C7 (which IS a confirmation trigger) is intended: Annex IV is wholly
 *     high-risk-only, the deployer dossier is not.
 *   - D2 (high): none of the recorded roles is the deployer role (Art. 3(4)), to which
 *     alone Art. 26 is addressed; importers fall under Art. 23, distributors under
 *     Art. 24. Kept at 'high', not 'critical' like the symmetric Annex IV C3: the
 *     dossier is an explicitly-labelled supporting artifact, not a hard claim about the
 *     role. A provider that also uses its system holds both roles and passes.
 *   - D3 (critical): a prohibited practice (Art. 5) cannot be lawfully put into
 *     service, so a deployer dossier for it is contradictory (mirrors C6).
 *   - D4 (high): high-risk only under Annex I, Section B, for which Art. 2(2) leaves
 *     Art. 26 and 27 inapplicable to every role (mirrors C10).
 *
 * @param {object} facts see classificationFacts()
 * @returns {{ status:string, findingCount:number, findings:AnnexConsistencyFinding[] }}
 */
export function evaluateDeployerConsistency(facts = {}) {
  const f = normalizeFacts(facts);
  const findings = [];
  const isProhibited = f.prohibited || f.riskClass === 'prohibited';

  // D1 - Art. 26/27 high-risk core out of scope at a finalized non-high-risk class.
  // 'prohibited' is NOT in this set (that is D3's scope); an empty class is not
  // finalized and never trips D1.
  if (isFinalizedNonHighRiskClass(f.riskClass)) {
    findings.push({
      id: DEPLOYER_INVARIANTS.DOSSIER_CORE_NOT_HIGH_RISK,
      severity: 'high',
      title: tr(
        'export.annex.integrity.d1.title',
        'Deployer dossier core (Art. 26/27) does not apply at this risk class',
      ),
      detail: tr(
        'export.annex.integrity.d1.detail',
        'The Art. 26 operation and Art. 27 fundamental-rights duties of this dossier apply to high-risk systems. The finalized risk class does not trigger them, so those sections are out of scope. The AI-literacy (Art. 4) and transparency (Art. 50) duties remain and stay relevant for a deployer.',
      ),
      fields: ['riskClass', 'documentType'],
      regulatoryReference: 'Art. 26 · Art. 27',
      observed: { riskClass: f.riskClass || null },
    });
  }

  // D2 - no deployer role recorded (high; see header note on the deliberate C3 asymmetry).
  if (!f.sectionBOnlyHighRisk && f.entityRoles.length > 0 && !f.entityRoles.includes('deployer')) {
    findings.push({
      id: DEPLOYER_INVARIANTS.DOSSIER_ROLE_MISMATCH,
      severity: 'high',
      title: tr(
        'export.annex.integrity.d2.title',
        'Role and document type do not match (deployer dossier)',
      ),
      detail: tr(
        'export.annex.integrity.d2.detail',
        'The deployer dossier carries the deployer duties (Art. 26 ff.). None of the recorded roles is the deployer role. A deployer is whoever uses the system under its own authority (Art. 3(4)). If this also applies to you, record the additional deployer role in the EU AI Act assessment.',
      ),
      fields: ['entityType', 'documentType'],
      regulatoryReference: 'Art. 3(4) · Art. 26',
      observed: { entityType: f.entityType, entityRoles: f.entityRoles },
    });
  }

  // D3 - deployer dossier for a prohibited practice (mirrors C6).
  if (isProhibited) {
    findings.push({
      id: DEPLOYER_INVARIANTS.DOSSIER_PROHIBITED,
      severity: 'critical',
      title: tr('export.annex.integrity.d3.title', 'Deployer dossier for a prohibited AI practice'),
      detail: tr(
        'export.annex.integrity.d3.detail',
        'The system is classified as a prohibited practice (Art. 5). A prohibited system must not be put into service, so it cannot be lawfully deployed and a deployer dossier for it is contradictory. Resolve the classification or stop the dossier.',
      ),
      fields: ['prohibited', 'documentType'],
      regulatoryReference: 'Art. 5 · Art. 26',
      observed: { prohibited: isProhibited, riskClass: f.riskClass || null },
    });
  }

  // D4 - deployer dossier for a system under Annex I, Section B only (mirrors C10).
  if (f.sectionBOnlyHighRisk) {
    findings.push({
      id: DEPLOYER_INVARIANTS.DOSSIER_SECTION_B_ONLY,
      severity: 'high',
      title: tr(
        'export.annex.integrity.d4.title',
        'Deployer obligations (Art. 26 and 27) do not apply to systems under Annex I, Section B',
      ),
      detail: tr(
        'export.annex.integrity.d4.detail',
        'The system is high-risk only under Annex I, Section B. Art. 26 and Art. 27 are not among the provisions that apply to it under Art. 2(2). The requirements for the system come through the sectoral legislation.',
      ),
      fields: ['highRiskBasis', 'documentType'],
      regulatoryReference: 'Art. 2(2) · Art. 26 · Art. 27',
      observed: { sectionBOnlyHighRisk: true },
    });
  }

  return { status: statusFromFindings(findings), findingCount: findings.length, findings };
}

/**
 * Invariant ids that mean "this document type does not fit this system or role" and
 * therefore warrant an explicit pre-export confirmation. The readiness-gap invariants
 * (C4/C5/C8/C9) and the PARTIAL-applicability D1 are deliberately excluded: a gap or a
 * partially-applicable dossier is not a reason to interrupt the export.
 */
export const EXPORT_CONFIRMATION_INVARIANTS = new Set([
  ANNEX_INVARIANTS.ROLE_DOCTYPE_MISMATCH, // C3
  ANNEX_INVARIANTS.PROHIBITED_DOCUMENTED, // C6
  ANNEX_INVARIANTS.ANNEX_IV_NOT_HIGH_RISK, // C7
  ANNEX_INVARIANTS.ANNEX_IV_SECTION_B_ONLY, // C10
  DEPLOYER_INVARIANTS.DOSSIER_ROLE_MISMATCH, // D2
  DEPLOYER_INVARIANTS.DOSSIER_PROHIBITED, // D3
  DEPLOYER_INVARIANTS.DOSSIER_SECTION_B_ONLY, // D4
]);

/**
 * The single applicability / role / prohibited finding (if any) that should gate an
 * export behind a confirmation. Critical is preferred over high so the strongest
 * reason is surfaced. Returns null when nothing warrants a confirmation.
 * @param {{ findings?: AnnexConsistencyFinding[] }} integrity
 * @returns {AnnexConsistencyFinding|null}
 */
export function exportConfirmationFinding(integrity) {
  const findings = integrity && Array.isArray(integrity.findings) ? integrity.findings : [];
  const relevant = findings.filter((x) => x && EXPORT_CONFIRMATION_INVARIANTS.has(x.id));
  if (relevant.length === 0) return null;
  return relevant.find((x) => x.severity === 'critical') || relevant[0];
}

/**
 * Per-format applicability for the export picker, derived from the SAME invariant
 * evaluators that gate the export, so the picker annotation and the confirmation step
 * can never disagree. Only the classification facts are consulted (classificationFacts());
 * readiness gaps and missing duties never mark a format inapplicable here. OSCAL is a
 * neutral mapping and always applies.
 * @param {object} facts
 * @returns {{ [format:string]: { applies:boolean, finding:(AnnexConsistencyFinding|null) } }}
 */
export function formatApplicability(facts = {}) {
  const base = facts && typeof facts === 'object' ? facts : {};
  const annexFinding = exportConfirmationFinding(
    evaluateAnnexConsistency({ ...base, documentType: ANNEX_IV_DOCUMENT_TYPE }),
  );
  const dossierFinding = exportConfirmationFinding(evaluateDeployerConsistency(base));
  return {
    'annex-iv': { applies: !annexFinding, finding: annexFinding || null },
    oscal: { applies: true, finding: null },
    // The split delivery is the same neutral OSCAL mapping, just one file per member.
    'oscal-split': { applies: true, finding: null },
    'operator-dossier': { applies: !dossierFinding, finding: dossierFinding || null },
  };
}
