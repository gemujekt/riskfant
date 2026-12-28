/**
 * @file export/annex-export-engine.js
 * @module export/annex-export-engine
 *
 * Pure, deterministic engine for the machine-readable EU AI Act compliance
 * artifacts, derived from the existing EU AI Act export model (buildAiActModel):
 *
 *   - buildAnnexIvDocument(model, meta)        -> EU AI Act Annex IV / Art. 11
 *     technical-documentation document. EXACTLY the 9 Annex IV points, in order,
 *     each filled ONLY from data present in the model. Gaps are marked
 *     `dataAvailability: "not-captured"` with a concrete note that names where
 *     the missing content has to be supplied - prose is NEVER fabricated.
 *   - buildOscalComponentDefinition(model, meta) -> a self-contained OSCAL 1.1.3
 *     component-definition describing the system as a component and the EU AI Act
 *     requirements as implemented-requirements (one control-id per real EU AI Act
 *     article), with an implementation-status derived from the checklist progress.
 *
 * OBLIGATION GRANULARITY (important): the EU AI Act catalog bundles all high-risk
 * requirements into one role obligation (e.g. `providerHighRisk`, top-level
 * `article: "Art. 16"`); the real articles (Art. 9/10/12/13/14/15/43/47/72) live
 * on the per-requirement `items[].article` and are surfaced flat on
 * `model.requirementRows[]`. This engine therefore selects at the REQUIREMENT-ROW
 * level by article number, never by the top-level obligation article - otherwise
 * the high-risk-provider case (the very case Annex IV documentation exists for)
 * would under-report and emit false "obligation not present" notes.
 *
 * SECURITY / PURITY:
 *   - No DOM, no window, no I/O, no Date.now(), no Math.random(), no eval /
 *     Function, no crypto dependency. Identical output in Node and the browser.
 *   - All time/identity flows in through `meta` (generatedAt/documentVersion/
 *     system/lang), set by the impure run layer; the engine itself is byte-stable,
 *     so two builds of the same (model, meta) are byte-identical.
 *   - User-facing titles/disclaimer resolve through the i18n layer
 *     (t/getCurrentLanguage) under the `export.annex.*` namespace.
 */

import { t, getCurrentLanguage } from '../core/i18n.js';
import {
  evaluateAnnexConsistency,
  evaluateDeployerConsistency,
  isFinalizedNonHighRiskClass,
  exportConfirmationFinding,
  classificationFacts,
  owesHighRiskProviderDuties,
  formatApplicability,
  ANNEX_INVARIANTS,
  DEPLOYER_INVARIANTS,
} from './annex-consistency.js';
import {
  evidenceRefsForPoint,
  evidenceRefsForAnchor,
  dossierAnchor,
  isHashPinned,
  EVIDENCE_ANCHORS,
} from '../data/evidence/state-shape.js';
import { scopeOpenNote } from '../data/eu-ai-act/section-b-scope.js';
import { transitionNotes, transitionStatement } from '../data/eu-ai-act/transition-rule.js';
import { stableUuid } from '../utils/stable-uuid.js';
import { ensureEuAiActExportProvenance } from './eu-ai-act-provenance.js';

export const ANNEX_IV_SCHEMA_VERSION = 'eu-ai-act-annex-iv/v1';
export const ANNEX_IV_DOCUMENT_TYPE = 'eu-ai-act-annex-iv';
export const OSCAL_VERSION = '1.1.3';
export const ANNEX_OSCAL_NS = 'https://riskfant.com/ns/oscal';
export const NIST_OSCAL_NS = 'https://csrc.nist.gov/ns/oscal';
export const EU_AI_ACT_SOURCE = 'https://eur-lex.europa.eu/eli/reg/2024/1689/oj';
// Non-standard single-file delivery envelope for the OSCAL member set. The wrapper
// itself is NOT an OSCAL model - it carries no OSCAL root key - so a naive "validate the
// whole file against an OSCAL schema" check would reject it. Every member under its key is,
// however, a native, individually-valid OSCAL 1.1.3 document. OSCAL_BUNDLE_SCHEMA_URI names
// the published envelope contract; the 'oscal-split' export
// delivers the same members as separate, directly schema-validatable files.
export const OSCAL_BUNDLE_TYPE = 'eu-ai-act-oscal-bundle/v1';
export const OSCAL_BUNDLE_SCHEMA_URI =
  'https://riskfant.com/schema/eu-ai-act-oscal-bundle/v1';

const TOTAL_ANNEX_POINTS = 9;

// ── i18n helper ───────────────────────────────────────────────────────────────
/**
 * Resolve an i18n key with a fallback. Mirrors the defensive `t(...) !== key`
 * pattern used across the export layer so a missing key never leaks the raw key
 * into a compliance artifact.
 * @param {string} key
 * @param {string} fallback
 * @returns {string}
 */
function tr(key, fallback) {
  const value = t(key);
  return value && value !== key ? value : fallback;
}

/** Current report/UI language as a supported code. */
function currentLang() {
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

/** Resolve the artifact language: the explicitly threaded report language wins. */
function resolveLang(meta) {
  const fromMeta = meta && typeof meta.lang === 'string' ? meta.lang.toLowerCase() : '';
  if (fromMeta === 'en' || fromMeta === 'de') return fromMeta;
  return currentLang();
}

// stableUuid comes from ../utils/stable-uuid.js (shared with src/measures).

// ── small value helpers ─────────────────────────────────────────────────────────
function asTrimmed(value) {
  return value == null ? '' : String(value).trim();
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

/**
 * Resolve one complete provenance block at the pure-engine boundary. Production
 * models already carry the canonical block; direct/headless callers may instead
 * inject it through meta. A partial block is completed deterministically
 * from the assessment and the caller-supplied export timestamp.
 */
function exportProvenanceOf(model, meta = {}) {
  const m = asObject(model);
  const metadata = asObject(meta);
  const supplied =
    (m.provenance && typeof m.provenance === 'object' ? m.provenance : null) ||
    (metadata.provenance && typeof metadata.provenance === 'object' ? metadata.provenance : null);
  const assessmentState = m.aiact && typeof m.aiact === 'object' ? m.aiact : m;
  const legalAsOf =
    metadata.legalAsOf ||
    metadata.generatedAt ||
    m.createdAt ||
    assessmentState.legalStatusVerification?.asOfDate ||
    assessmentState.assessmentAsOf ||
    '1970-01-01';
  const assessmentAsOf =
    assessmentState.assessmentAsOf ||
    assessmentState.legalAsOf ||
    metadata.assessmentAsOf ||
    metadata.generatedAt ||
    m.createdAt ||
    legalAsOf;

  return ensureEuAiActExportProvenance(supplied, {
    ...asObject(metadata.provenanceOptions),
    legalAsOf,
    assessmentAsOf,
    assessmentState,
  });
}

/** JSON.stringify-compatible stable JSON (object keys sorted recursively). */
function stableJsonText(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return `[${value.map(stableJsonText).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJsonText(value[key])}`)
      .join(',')}}`;
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return 'null';
  const encoded = JSON.stringify(value);
  return encoded === undefined ? 'null' : encoded;
}

/** Browser/Node-neutral UTF-8 base64 encoder; no I/O and no runtime dependency. */
function utf8Base64(value) {
  const bytes = new TextEncoder().encode(String(value));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const hasB = i + 1 < bytes.length;
    const hasC = i + 2 < bytes.length;
    const b = hasB ? bytes[i + 1] : 0;
    const c = hasC ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += alphabet[(triple >> 18) & 63];
    out += alphabet[(triple >> 12) & 63];
    out += hasB ? alphabet[(triple >> 6) & 63] : '=';
    out += hasC ? alphabet[triple & 63] : '=';
  }
  return out;
}

/** A value counts as "present" when it is a non-empty string / non-empty array. */
function hasValue(value) {
  if (value == null) return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'string') return value.trim() !== '';
  if (typeof value === 'boolean') return true;
  if (typeof value === 'number') return true;
  return false;
}

/**
 * Lower-kebab slug restricted to [a-z0-9-], with runs collapsed and edges
 * trimmed. "Art. 9" -> "art-9", "Annex IV, 2" -> "annex-iv-2".
 * @param {string} value
 * @returns {string}
 */
export function slug(value) {
  return asTrimmed(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

/**
 * Classify a section's data availability from how many of its core fields are
 * present (spec section 4.1): all present -> fields-present; some present -> partial;
 * none present -> not-captured.
 *
 * The "all present" value is 'fields-present' (NOT 'captured') so a reader never
 * mistakes field presence for obligation completion - presence of the data fields is
 * a data-coverage signal, not a "done" attestation.
 * @param {Array<*>} coreValues the section's core field values
 * @returns {'fields-present'|'partial'|'not-captured'}
 */
export function classifyAvailability(coreValues) {
  const values = Array.isArray(coreValues) ? coreValues : [];
  if (values.length === 0) return 'not-captured';
  const present = values.filter(hasValue).length;
  if (present === 0) return 'not-captured';
  if (present === values.length) return 'fields-present';
  return 'partial';
}

/**
 * Map an obligation/aggregate's checklist progress to an OSCAL
 * implementation-status value (spec section 5): fully done -> implemented;
 * 0 < pct -> partial; else planned.
 * @param {{ isDone?: boolean, pct?: number }} agg
 * @returns {'implemented'|'partial'|'planned'}
 */
export function implementationStatus(agg) {
  if (agg && agg.isDone === true) return 'implemented';
  const pct = Number(agg && agg.pct);
  if (Number.isFinite(pct) && pct > 0) return 'partial';
  return 'planned';
}

// ── requirement-row selection (granular, article-NUMBER accurate) ───────────────
/** Safe requirement-row array from the model. */
function requirementRowsOf(model) {
  return Array.isArray(model && model.requirementRows) ? model.requirementRows : [];
}

/** Historical controls are stored separately from the active checklist model. */
function supersededRequirementRowsOf(model) {
  return Array.isArray(model && model.supersededRequirementRows)
    ? model.supersededRequirementRows.map((row) => ({
        ...(row && typeof row === 'object' ? row : {}),
        superseded: true,
        completionLayer: 'superseded-history',
        completionRequired: false,
      }))
    : [];
}

function canonicalRequirementRow(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalRequirementRow).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalRequirementRow(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

/** Active rows plus the separate, de-duplicated audit-history slice. */
function auditRequirementRowsOf(model) {
  const rows = [
    ...requirementRowsOf(model).map((row) =>
      row?.superseded === true || row?.completionLayer === 'superseded-history'
        ? {
            ...row,
            superseded: true,
            completionLayer: 'superseded-history',
            completionRequired: false,
          }
        : row,
    ),
    ...supersededRequirementRowsOf(model),
  ];
  const seen = new Set();
  return rows.filter((row) => {
    const fingerprint = canonicalRequirementRow(row);
    if (seen.has(fingerprint)) return false;
    seen.add(fingerprint);
    return true;
  });
}

function requirementRowCompletionScope(row) {
  if (row?.superseded === true || row?.completionLayer === 'superseded-history') {
    return 'superseded-history';
  }
  if (
    row?.completionRequired === false ||
    row?.bindingLevel === 'voluntary-non-conclusive' ||
    row?.completionLayer === 'optional-implementation-support'
  ) {
    return 'optional-implementation-support';
  }
  if (
    row?.completionLayer === 'future-readiness' ||
    row?.legalLayer === 'adopted-future' ||
    ['adopted-pending-oj', 'published-pending-entry-into-force'].includes(row?.bindingLevel)
  ) {
    return 'future-readiness';
  }
  // Default for export models whose rows carry no explicit layer: their rows are
  // the operative checklist. Models built by buildAiActModel always carry the layer.
  return 'operative-compliance';
}

function operativeRequirementRowsOf(model) {
  return requirementRowsOf(model).filter(
    (row) => requirementRowCompletionScope(row) === 'operative-compliance',
  );
}

function planningRequirementRowsOf(model) {
  return auditRequirementRowsOf(model).filter(
    (row) => requirementRowCompletionScope(row) !== 'operative-compliance',
  );
}

/**
 * The set of EU AI Act article NUMBERS referenced by an article string, e.g.
 * "Art. 9(2)(a)" -> {9}, "Art. 25(1), Art. 16" -> {25,16}. Number-accurate so
 * "Art. 9" never matches "Art. 99".
 * @param {string} article
 * @returns {Set<number>}
 */
function articleNumbers(article) {
  const out = new Set();
  const s = asTrimmed(article).toLowerCase();
  const re = /art\.?\s*(\d+)/g;
  let m = re.exec(s);
  while (m) {
    out.add(Number(m[1]));
    m = re.exec(s);
  }
  return out;
}

/** Rows whose article references any of the wanted article numbers. Model order. */
function rowsByArticleNumbers(model, wantedNumbers) {
  const wanted = new Set(wantedNumbers);
  return operativeRequirementRowsOf(model).filter((r) => {
    for (const n of articleNumbers(r && r.article)) {
      if (wanted.has(n)) return true;
    }
    return false;
  });
}

/**
 * Whether an obligation for one of the articles belongs to this assessment: it applies today or from
 * a later application date. The integrity rules ask for presence, not for applicability.
 */
function dutyCaptured(model, wantedNumbers) {
  return (
    rowsByArticleNumbers(model, wantedNumbers).length > 0 || dutyScheduled(model, wantedNumbers)
  );
}

/** Rows for the articles that apply only from a later date. */
function scheduledRowsByArticleNumbers(model, wantedNumbers) {
  const wanted = new Set(wantedNumbers);
  return planningRequirementRowsOf(model).filter(
    (row) =>
      requirementRowCompletionScope(row) === 'future-readiness' &&
      [...articleNumbers(row?.article)].some((n) => wanted.has(n)),
  );
}

/** True when obligations for the articles exist but none of them applies yet. */
function dutyScheduled(model, wantedNumbers) {
  return (
    rowsByArticleNumbers(model, wantedNumbers).length === 0 &&
    scheduledRowsByArticleNumbers(model, wantedNumbers).length > 0
  );
}

/** The transition rule as the assessed system falls under it, or undefined. */
const transitionOf = (model) =>
  (model?.obligations || []).map((entry) => entry.deadlineInfo?.transition).find(Boolean);

/** Why the obligations for the articles do not count yet: a later date, Art. 111(2) or Art. 2(2). */
function scheduledNote(model, wantedNumbers) {
  const rows = scheduledRowsByArticleNumbers(model, wantedNumbers);
  if (rows.every((row) => row.scopeOpen)) return scopeOpenNote(currentLang());
  if (!rows.every((row) => row.designChangeOnly)) {
    return gapNote(
      'scheduled',
      'The obligations for this point are captured in the assessment. They apply from a later date and are listed under the planned requirements.',
    );
  }
  return `${gapNote(
    'designChange',
    'The obligations for this point are captured in the assessment. They apply only after a significant design change (Art. 111(2)) and are listed under the planned requirements.',
  )} ${transitionNotes(currentLang(), transitionOf(model))}`;
}

/** Marks requirements under the transition rule of Art. 111(2) in the machine-readable formats. */
const START_CONDITION = 'significant-design-change';
/** Marks Art. 4 and Art. 50 for a system under Annex I, Section B only (Art. 2(2)). */
const APPLICABILITY_OPEN = 'open-art-2-2';

/** Rows whose article equals an exact tag (e.g. "Annex IV, 2"), whitespace-lax. */
function rowsByArticleTag(model, tag) {
  const wanted = tag.toLowerCase().replace(/\s+/g, ' ');
  return operativeRequirementRowsOf(model).filter((r) => {
    const a = asTrimmed(r && r.article)
      .toLowerCase()
      .replace(/\s+/g, ' ');
    return a === wanted;
  });
}

/** Union of row lists, de-duplicated by row identity, preserving first-seen order. */
function unionRows(...lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const r of list) {
      if (seen.has(r)) continue;
      seen.add(r);
      out.push(r);
    }
  }
  return out;
}

/** Aggregate checklist status across requirement rows. */
function requirementRowComplete(row) {
  if (row?.checked === true && requirementRowAttestationStatus(row) === 'review-required') {
    return false;
  }
  return row?.complete === true || (row?.complete == null && row?.checked === true);
}

function aggregateRows(rows) {
  const count = rows.length;
  if (count === 0) return { count: 0, checkedCount: 0, isDone: false, pct: 0 };
  const checkedCount = rows.filter(requirementRowComplete).length;
  return {
    count,
    checkedCount,
    isDone: checkedCount === count,
    pct: Math.round((checkedCount / count) * 100),
  };
}

function formatSourceReviewFinding(finding) {
  if (typeof finding === 'string') return asTrimmed(finding);
  if (!finding || typeof finding !== 'object') return '';
  return [finding.sourceRef || 'source', finding.reason || 'review-required']
    .map(asTrimmed)
    .filter(Boolean)
    .join(':');
}

function requirementRowAttestationStatus(row) {
  const explicit = asTrimmed(row?.attestationStatus);
  const reviewRequired =
    explicit === 'review-required' ||
    row?.attestationReviewRequired === true ||
    row?.carriedForwardReviewRequired === true ||
    row?.sourceReviewRequired === true;
  if (reviewRequired) return 'review-required';
  if (explicit === 'attested' || row?.attestationCurrent === true) return 'attested';
  // A checked row without the metadata needed to substantiate it is
  // stale/review-required, not equivalent to a never-started row.
  if (row?.checked === true) return 'review-required';
  return 'not-attested';
}

function requirementRowAttestationReasons(row) {
  const reasons = [
    ...(Array.isArray(row?.attestationReviewReasons) ? row.attestationReviewReasons : []),
    ...(Array.isArray(row?.sourceReviewFindings)
      ? row.sourceReviewFindings.map(formatSourceReviewFinding)
      : []),
  ]
    .map(asTrimmed)
    .filter(Boolean);
  if (requirementRowAttestationStatus(row) === 'review-required' && reasons.length === 0) {
    reasons.push(
      row?.sourceReviewRequired === true
        ? 'legal-source-review-required'
        : 'missing-attestation-metadata',
    );
  }
  return [...new Set(reasons)];
}

function buildAttestationSummary(rows) {
  const values = Array.isArray(rows) ? rows : [];
  const statuses = values.map(requirementRowAttestationStatus);
  const reviewReasons = [...new Set(values.flatMap(requirementRowAttestationReasons))];
  return {
    totalCount: values.length,
    attestedCurrentCount: statuses.filter((status) => status === 'attested').length,
    reattestationRequiredCount: statuses.filter((status) => status === 'review-required').length,
    notAttestedCount: statuses.filter((status) => status === 'not-attested').length,
    neverStartedCount: values.filter((row) => row?.checked !== true).length,
    checkedWithoutCurrentAttestationCount: values.filter(
      (row, index) => row?.checked === true && statuses[index] !== 'attested',
    ).length,
    sourceReviewRequiredCount: values.filter((row) => row?.sourceReviewRequired === true).length,
    statuses: [...new Set(statuses)],
    reviewReasons,
  };
}

/** Unique obligation ids across rows, stable order, for `sourceObligations`. */
function obligationIdsFromRows(rows) {
  const seen = new Set();
  const out = [];
  for (const r of rows) {
    const id = asTrimmed(r && r.obligationId);
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

/** Compact requirement view for section content (article + text + checked). */
function rowsToContent(rows) {
  return rows.map((r) => ({
    article: asTrimmed(r && r.article),
    requirement: asTrimmed(r && r.requirement),
    checked: r && r.checked === true,
    complete: requirementRowComplete(r),
    evidenceKey: asTrimmed(r && r.evidenceKey),
    evidenceLabel: asTrimmed(r && r.evidenceLabel),
    evidenceNote: asTrimmed(r && r.evidenceNote),
    evidenceComplete: r?.evidenceComplete === true,
    obligationId: asTrimmed(r && r.obligationId),
    controlId: asTrimmed(r && r.controlId),
    legalLayer: asTrimmed(r && r.legalLayer),
    bindingLevel: asTrimmed(r && r.bindingLevel),
    completionLayer: requirementRowCompletionScope(r),
    ...(r?.designChangeOnly ? { startCondition: START_CONDITION } : {}),
    ...(r?.scopeOpen ? { applicability: APPLICABILITY_OPEN } : {}),
    completionRequired: r?.completionRequired !== false,
    superseded: r?.superseded === true || requirementRowCompletionScope(r) === 'superseded-history',
    attestationStatus: requirementRowAttestationStatus(r),
    attestationCurrent: requirementRowAttestationStatus(r) === 'attested',
    attestationReviewRequired: requirementRowAttestationStatus(r) === 'review-required',
    attestationReviewReasons: requirementRowAttestationReasons(r),
    sourceReviewRequired: r?.sourceReviewRequired === true,
    sourceReviewFindings: Array.isArray(r?.sourceReviewFindings)
      ? r.sourceReviewFindings.map((finding) =>
          finding && typeof finding === 'object' ? { ...finding } : finding,
        )
      : [],
    sourceFingerprint: asTrimmed(r?.sourceFingerprint),
    attestedAt: asTrimmed(r?.attestedAt || r?.attestation?.attestedAt),
    attestedActor: asTrimmed(r?.attestedActor || r?.attestation?.actor),
  }));
}

function buildRequirementPlanningContext(model) {
  const rows = planningRequirementRowsOf(model);
  const grouped = {
    futureReadiness: rows.filter(
      (row) => requirementRowCompletionScope(row) === 'future-readiness',
    ),
    optionalImplementationSupport: rows.filter(
      (row) => requirementRowCompletionScope(row) === 'optional-implementation-support',
    ),
    supersededHistory: rows.filter(
      (row) => requirementRowCompletionScope(row) === 'superseded-history',
    ),
  };
  return {
    excludedFromOperativeCompliance: true,
    attestationSummary: buildAttestationSummary(rows),
    futureReadiness: {
      count: grouped.futureReadiness.length,
      attestationSummary: buildAttestationSummary(grouped.futureReadiness),
      requirements: rowsToContent(grouped.futureReadiness),
    },
    optionalImplementationSupport: {
      count: grouped.optionalImplementationSupport.length,
      attestationSummary: buildAttestationSummary(grouped.optionalImplementationSupport),
      requirements: rowsToContent(grouped.optionalImplementationSupport),
    },
    supersededHistory: {
      count: grouped.supersededHistory.length,
      attestationSummary: buildAttestationSummary(grouped.supersededHistory),
      requirements: rowsToContent(grouped.supersededHistory),
    },
  };
}

// ── context-module accessors (read-only, defensive) ─────────────────────────────
function projectOf(model) {
  return (model && typeof model.project === 'object' && model.project) || {};
}
function contextModulesOf(model) {
  const p = projectOf(model);
  return (p && typeof p.contextModules === 'object' && p.contextModules) || {};
}
function aiSystemOf(model) {
  const cm = contextModulesOf(model);
  return (cm && typeof cm.aiSystem === 'object' && cm.aiSystem) || {};
}
function complianceRefsOf(model) {
  const cm = contextModulesOf(model);
  return (cm && typeof cm.complianceRefs === 'object' && cm.complianceRefs) || {};
}

// ── Annex IV sections ───────────────────────────────────────────────────────────
/**
 * Build one Annex IV section. The status is derived from `coreValues`; notes are
 * the concrete "where to supply this" hints (spec section 10 - no fabrication).
 * @returns {{ point:number, title:string, article:string, dataAvailability:string,
 *   content:object, sourceObligations:string[], notes:string[] }}
 */
function makeSection(point, titleFallback, content, coreValues, sourceObligations, notes) {
  return {
    point,
    title: tr(`export.annex.section.${point}`, titleFallback),
    article: `Annex IV(${point})`,
    dataAvailability: classifyAvailability(coreValues),
    content,
    sourceObligations: Array.isArray(sourceObligations) ? sourceObligations : [],
    notes: Array.isArray(notes) ? notes.filter(Boolean) : [],
  };
}

/** Localized gap note for a point, with a stable fallback. */
function gapNote(point, fallback) {
  return tr(`export.annex.note.${point}`, fallback);
}

/**
 * Whether section 3/5 must treat a MISSING Art. 9/12/13/14 obligation as a
 * CONTRADICTION (high-risk + provider-borne) rather than a benign gap. Same
 * predicate as the integrity layer (C2), so the two never disagree.
 * @param {object} model
 * @returns {boolean}
 */
function isHighRiskModel(model) {
  return owesHighRiskProviderDuties(classificationFacts(model));
}

/**
 * The requirement rows the ANNEX IV document covers, de-duplicated by row identity.
 * Mirrors the buildSection1..9 article selectors exactly so the document's own
 * checklist metric spans the same rows the sections show, counting a row cited by
 * several sections once. Kept next to the sections so a selector change is caught here.
 * @param {object} model
 * @returns {Array<object>}
 */
function annexDocumentRows(model) {
  return unionRows(
    rowsByArticleTag(model, 'Annex IV, 1'),
    rowsByArticleNumbers(model, [11]),
    rowsByArticleTag(model, 'Annex IV, 2'),
    rowsByArticleNumbers(model, [10]),
    rowsByArticleNumbers(model, [12, 13, 14]),
    rowsByArticleTag(model, 'Annex IV, 3'),
    rowsByArticleNumbers(model, [15]),
    rowsByArticleNumbers(model, [9]),
    rowsByArticleNumbers(model, [43, 47]),
    rowsByArticleNumbers(model, [72]),
  );
}

/** The requirement rows the DEPLOYER dossier covers, de-duplicated: Art. 4
 * literacy, Art. 26 operation, Art. 27 FRIA, Art. 50 transparency. */
function dossierDocumentRows(model) {
  return unionRows(
    rowsByArticleNumbers(model, [4]),
    rowsByArticleNumbers(model, [26]),
    rowsByArticleNumbers(model, [27]),
    rowsByArticleNumbers(model, [50]),
  );
}

/**
 * Build the readiness headline: the integrity verdict, a
 * DESCRIPTIVE level, and THREE separately-named measures so a reader never
 * conflates them or mistakes any for a conformity attestation:
 *   - dataCompleteness   - field presence across the document's sections (NOT completion),
 *   - obligationFulfilment - currently completed/attested checklist items in scope,
 *   - evidenceCoverage   - the hash-pinned (verifiable) references in scope.
 * `conformityMeasure` is false: none of the three is a conformity / market-readiness claim.
 * `level` is descriptive: 'blocked' (a critical contradiction), 'open-items' (findings
 * and/or an incomplete obligation checklist) or 'on-track' (no findings, checklist complete).
 *
 * ObligationFulfilment and evidenceCoverage are DOCUMENT-scoped (only the rows and
 * evidence anchors this document covers); the assessment-wide checklist is retained under
 * `assessmentContext`, explicitly NOT a document metric.
 * @param {object} model
 * @param {{ status:string, findingCount:number, findings:Array }} integrity
 * @param {{ checklistRows?:Array<object>, evidenceRefs?:Array<object>, completeness?:object }} scope
 * @returns {object}
 */
function buildReadiness(model, integrity, scope = {}) {
  // Assessment-wide checklist: kept as CONTEXT only, never the document's own metric.
  // Coerce + clamp defensively so corrupt counts never leak a NaN / out-of-range pct.
  const compliance = (model && typeof model.compliance === 'object' && model.compliance) || {};
  const asChecked = Math.max(0, Number(compliance.checkedCount) || 0);
  const asTotal = Math.max(0, Number(compliance.totalCount) || 0);
  const asPct =
    asTotal > 0 ? Math.max(0, Math.min(100, Math.round((asChecked / asTotal) * 100))) : 0;

  // Obligation fulfilment: the DOCUMENT's own checklist rows.
  const docAgg = aggregateRows(Array.isArray(scope.checklistRows) ? scope.checklistRows : []);
  const checked = docAgg.checkedCount;
  const total = docAgg.count;
  const pct = docAgg.pct;

  // Evidence coverage: the DOCUMENT's own refs, split into hash-pinned
  // (backed / verifiable) vs referenced-only (claimed, unverified).
  const docRefs = Array.isArray(scope.evidenceRefs) ? scope.evidenceRefs : [];
  const backed = docRefs.filter(isHashPinned).length;

  // Data completeness: field presence across the sections. Fully
  // present = fields-present + evidence-backed sections; a data-coverage signal, NOT
  // obligation completion. Coerced defensively from the document's completeness block.
  const comp =
    scope.completeness && typeof scope.completeness === 'object' ? scope.completeness : {};
  const fieldsPresent = Math.max(0, Number(comp.fieldsPresent) || 0);
  const compBacked = Math.max(0, Number(comp.evidenceBacked) || 0);
  const compPartial = Math.max(0, Number(comp.partial) || 0);
  const compNotCaptured = Math.max(0, Number(comp.notCaptured) || 0);
  const compTotal = fieldsPresent + compBacked + compPartial + compNotCaptured;
  const compPct = compTotal > 0 ? Math.round(((fieldsPresent + compBacked) / compTotal) * 100) : 0;

  const findings = Array.isArray(integrity && integrity.findings) ? integrity.findings : [];
  const critical = findings.filter((f) => f && f.severity === 'critical').length;
  const high = findings.filter((f) => f && f.severity === 'high').length;
  const status = (integrity && integrity.status) || 'consistent';
  // 'on-track' requires a NON-EMPTY, fully ticked DOCUMENT obligation checklist and no
  // findings - an empty checklist (total 0) is "nothing assessed yet", which is open.
  const level =
    status === 'blocking'
      ? 'blocked'
      : findings.length > 0 || total <= 0 || pct < 100
        ? 'open-items'
        : 'on-track';
  return {
    level,
    integrityStatus: status,
    findings: { critical, high, total: findings.length },
    // Three separately-named measures - none is a conformity attestation.
    conformityMeasure: false,
    measures: {
      dataCompleteness: {
        label: tr(
          'export.annex.measure.dataCompleteness',
          'Data completeness (field presence, not completion)',
        ),
        fieldsPresent,
        evidenceBacked: compBacked,
        partial: compPartial,
        notCaptured: compNotCaptured,
        total: compTotal,
        pct: compPct,
      },
      obligationFulfilment: {
        label: tr(
          'export.annex.measure.obligationFulfilment',
          'Obligation fulfilment (checklist items ticked)',
        ),
        checked,
        total,
        pct,
      },
      evidenceCoverage: {
        label: tr(
          'export.annex.measure.evidenceCoverage',
          'Evidence coverage (hash-pinned, verifiable references)',
        ),
        backed,
        referencedOnly: docRefs.length - backed,
        total: docRefs.length,
      },
    },
    assessmentContext: { obligationFulfilment: { checked: asChecked, total: asTotal, pct: asPct } },
    note: tr(
      'export.annex.readiness.note',
      'Readiness summary from the assessment: internal consistency plus checklist progress. It is not a conformity attestation or a market-readiness certification.',
    ),
  };
}

function buildSection1(model, meta) {
  const project = projectOf(model);
  const ai = aiSystemOf(model);
  const intendedPurpose = asTrimmed(ai.intendedPurpose);
  const provider = asTrimmed(project.owner) || asTrimmed(ai.aiProvider);
  // The AI-SYSTEM version (modelVersion) substantiates Annex IV(1); the document
  // version is provenance only and must NOT, on its own, mark the point captured.
  const systemVersion = asTrimmed(ai.modelVersion);
  const documentVersion = asTrimmed(meta && meta.documentVersion);
  const systemTypes = Array.isArray(project.systemTypes) ? project.systemTypes.filter(Boolean) : [];
  const deploymentPhase = asTrimmed(project.deploymentPhase);
  const userGroup = asTrimmed(project.userGroup);
  const industry = asTrimmed(project.industry);
  const description = asTrimmed(project.description);
  // The catalog's "Annex IV, 1" general-description item and the Art. 11
  // (draw-up / keep-up-to-date the technical documentation) requirements belong
  // to this point - surface their checklist status here so they are not orphaned.
  const rows = unionRows(rowsByArticleTag(model, 'Annex IV, 1'), rowsByArticleNumbers(model, [11]));

  const content = {
    intendedPurpose,
    provider,
    version: systemVersion || documentVersion,
    systemVersion,
    documentVersion,
    systemTypes,
    deploymentPhase,
    userGroup,
    industry,
    description,
    requirements: rowsToContent(rows),
  };
  // Trailing '' models the always-out-of-scope Annex IV(1) elements (hardware,
  // user-interface description, instructions for use) the assessment structurally
  // cannot hold, so this point can never read as fully "captured" (honest cap).
  const core = [intendedPurpose, provider, systemVersion, deploymentPhase, description, ''];
  const notes = [];
  if (!intendedPurpose) {
    notes.push(
      gapNote(
        1,
        'Intended purpose not captured. Add it in the finished document.',
      ),
    );
  }
  notes.push(
    gapNote(
      '1.hardware',
      'Hardware, user-interface description and instructions for use are not captured by the assessment and must be supplied from the technical documentation.',
    ),
  );
  return makeSection(
    1,
    'General description of the AI system',
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

function buildSection2(model) {
  const project = projectOf(model);
  // Development-process evidence: requirements tagged "Annex IV, 2" plus the
  // data-governance article (Art. 10 - training/validation/test data).
  const rows = unionRows(rowsByArticleTag(model, 'Annex IV, 2'), rowsByArticleNumbers(model, [10]));
  const iso27001 = project.iso27001 === true;
  const iso42001 = project.iso42001 === true;
  const iso27701 = project.iso27701 === true;
  const iec62443 = project.iec62443 === true;
  const description = asTrimmed(project.description);
  const agg = aggregateRows(rows);

  const content = {
    iso27001,
    iso42001,
    ...(Object.prototype.hasOwnProperty.call(project, 'iso27701') ? { iso27701 } : {}),
    ...(Object.prototype.hasOwnProperty.call(project, 'iec62443') ? { iec62443 } : {}),
    description,
    obligationStatus: agg,
    requirements: rowsToContent(rows),
  };
  const core = [
    rows.length ? 'present' : '',
    iso27001 || iso42001 || iso27701 || iec62443 ? 'iso' : '',
    description,
  ];
  const notes = [
    gapNote(
      2,
      'Training/validation/test data datasheets, system architecture and the algorithms/optimisation details are not captured by the assessment and must be supplied from the technical documentation.',
    ),
  ];
  return makeSection(
    2,
    'Detailed description of the elements and the development process',
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

function buildSection3(model) {
  // Logging (Art. 12), transparency (Art. 13), human oversight (Art. 14) plus
  // requirements tagged "Annex IV, 3".
  const rows = unionRows(
    rowsByArticleNumbers(model, [12, 13, 14]),
    rowsByArticleTag(model, 'Annex IV, 3'),
  );
  const agg = aggregateRows(rows);
  const content = { obligationStatus: agg, requirements: rowsToContent(rows) };
  const core = [rows.length || dutyScheduled(model, [12, 13, 14]) ? 'present' : ''];
  // When NO Art. 12/13/14 row is present, the note depends on the classification:
  // for a high-risk system the absence is a CONTRADICTION (these duties are
  // mandatory), not the benign "no obligations apply for this classification"
  // reading. Emitting the benign note for a high-risk system is exactly the
  // self-contradiction the integrity layer (AIAC-C2) guards against.
  let notes = [];
  if (!rows.length && dutyScheduled(model, [12, 13, 14])) {
    notes = [scheduledNote(model, [12, 13, 14])];
  } else if (!rows.length) {
    notes = isHighRiskModel(model)
      ? [
          gapNote(
            '3.contradiction',
            'Contradiction: the system is flagged as high-risk, but no obligations on monitoring, functioning and human control (Art. 12/13/14) are present in the model. Finalize the classification in the EU AI Act Check.',
          ),
        ]
      : [
          gapNote(
            3,
            'No obligations on monitoring, functioning and human control (Art. 12/13/14) are present for this classification. Capture them in the EU AI Act Check or document them separately.',
          ),
        ];
  }
  return makeSection(
    3,
    'Monitoring, functioning and control of the AI system',
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

function buildSection4(model) {
  // Accuracy / robustness / cybersecurity (Art. 15).
  const rows = rowsByArticleNumbers(model, [15]);
  const agg = aggregateRows(rows);
  const content = { obligationStatus: agg, requirements: rowsToContent(rows) };
  const core = [rows.length ? 'present' : ''];
  const notes = [
    gapNote(
      4,
      'Concrete performance-metric values (accuracy, robustness, cybersecurity test results) are not captured by the assessment and must be supplied from validation/test reports.',
    ),
  ];
  return makeSection(
    4,
    'Appropriateness of the performance metrics',
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

/** true or false as the classification decided it, null while it has not. */
const decidedFlag = (value) => (value === null ? null : value === true);

function buildSection5(model) {
  // Risk management system (Art. 9) + high-risk basis + optional threat summary.
  const rows = rowsByArticleNumbers(model, [9]);
  const agg = aggregateRows(rows);
  const highRiskBasis = Array.isArray(model.highRiskBasis)
    ? model.highRiskBasis.filter(Boolean)
    : [];
  const content = {
    highRisk: decidedFlag(model.highRisk),
    highRiskBasis,
    obligationStatus: agg,
    requirements: rowsToContent(rows),
  };
  // Threat / residual-risk summary is only emitted when present on the model
  // without cross-module coupling; otherwise it stays absent (+ a note).
  const threatSummary = readThreatSummary(model);
  if (threatSummary) content.threatSummary = threatSummary;
  // Art. 9(2)(d): the risk management measures adopted. Same rule -
  // emit only what the model carries, never invent.
  const measureSummary = readMeasureSummary(model);
  if (measureSummary) content.measures = measureSummary;

  const core = [dutyCaptured(model, [9]) ? 'present' : '', model.highRisk === true ? 'high' : ''];
  const notes = [];
  if (!rows.length && dutyScheduled(model, [9])) {
    notes.push(scheduledNote(model, [9]));
  } else if (!rows.length) {
    // High-risk + no Art. 9 row is a contradiction (Art. 9 is a core high-risk
    // duty), not a benign "no obligation for this classification" gap.
    notes.push(
      isHighRiskModel(model)
        ? gapNote(
            '5.art9.contradiction',
            'Contradiction: the system is flagged as high-risk, but no Art. 9 risk-management obligation is present in the model. Finalize the classification in the EU AI Act Check.',
          )
        : gapNote(
            '5.art9',
            'No Art. 9 risk-management obligation is present for this classification. Capture it in the EU AI Act Check or document the risk-management system separately.',
          ),
    );
  }
  if (!threatSummary) {
    notes.push(
      gapNote(
        5,
        'A quantified threat / residual-risk summary is not available in this export model. Add it from the results of the AI Risk Check.',
      ),
    );
  }
  if (!measureSummary) {
    // A separate gap, distinct from the threat summary: Art. 9(2)(d)
    // requires the measures adopted, not only the residual-risk figure. Like every
    // gap note here, the note names concretely where the content is produced.
    notes.push(
      gapNote(
        '5.art9.measures',
        'No risk-management measures are recorded for the EU AI Act scope. Create them at the open requirements in the EU AI Act Check or in the measures register (Art. 9(2)(d)).',
      ),
    );
  }
  return makeSection(
    5,
    'Risk management system (Art. 9)',
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

/**
 * Read an optional threat/residual-risk summary IF the model carries one without
 * requiring any cross-module coupling. buildAiActModel does not include it, so
 * this returns null in practice (documented gap); a model that carries a plain
 * `threatSummary` field has it surfaced verbatim without fabrication.
 * @returns {{ threatCount:number, residualRisk?:string }|null}
 */
function readThreatSummary(model) {
  const ts = model && model.threatSummary;
  if (ts && typeof ts === 'object') {
    const threatCount = Number(ts.threatCount ?? ts.count);
    if (Number.isFinite(threatCount)) {
      const residualRisk = asTrimmed(ts.residualRisk ?? ts.residual);
      return residualRisk ? { threatCount, residualRisk } : { threatCount };
    }
  }
  return null;
}

/**
 * Read the risk-management MEASURES that the run layer projected onto the model.
 *
 * Annex IV point 3 requires a description of the risk management system under
 * Art. 9; Art. 9(2)(d) explicitly names the risk management measures adopted.
 * Without a projected block the document records a gap (see the gap note below).
 *
 * As with readThreatSummary the engine stays pure and free of coupling: it
 * reads only an already projected block from the model and invents nothing.
 * The projection itself (measure-report-scope.js) happens in the impure run
 * layer, which knows the state anyway.
 */
function readMeasureSummary(model) {
  const src = model && model.measureSummary;
  if (!src || typeof src !== 'object') return null;
  const items = Array.isArray(src.items) ? src.items : [];
  if (!items.length) return null;
  const normalized = items
    .map((item) => {
      const title = asTrimmed(item && item.title);
      if (!title) return null;
      const entry = { title, status: asTrimmed(item.status) };
      const owner = asTrimmed(item.owner);
      if (owner) entry.owner = owner;
      const dueDate = asTrimmed(item.dueDate);
      if (dueDate) entry.dueDate = dueDate;
      // Effectiveness and risk acceptance are the substantive statements under
      // Art. 9 - they are carried along when they are substantiated.
      const verification = asTrimmed(item.verificationResult);
      if (verification) entry.verificationResult = verification;
      const acceptance = asTrimmed(item.riskAcceptanceReason);
      if (acceptance) entry.riskAcceptanceReason = acceptance;
      return entry;
    })
    .filter(Boolean);
  if (!normalized.length) return null;
  const byStatus = {};
  for (const entry of normalized) {
    const key = entry.status || 'unknown';
    byStatus[key] = (byStatus[key] || 0) + 1;
  }
  return { total: normalized.length, byStatus, items: normalized };
}

function buildSection6(model, meta) {
  const project = projectOf(model);
  const deploymentPhase = asTrimmed(project.deploymentPhase);
  const documentVersion = asTrimmed(meta && meta.documentVersion);
  const content = { deploymentPhase, documentVersion };
  const core = [deploymentPhase, documentVersion];
  const notes = [
    gapNote(
      6,
      'A lifecycle change log (planned and actual changes over time) is not captured by the assessment and must be supplied from change management.',
    ),
  ];
  return makeSection(6, 'Changes through the lifecycle of the AI system', content, core, [], notes);
}

function buildSection7(model) {
  const project = projectOf(model);
  const refs = complianceRefsOf(model);
  const iso27001 = project.iso27001 === true;
  const iso42001 = project.iso42001 === true;
  const iso27701 = project.iso27701 === true;
  const iec62443 = project.iec62443 === true;
  const controlFrameworks = asTrimmed(refs.controlFrameworks);
  const content = {
    iso27001,
    iso42001,
    ...(Object.prototype.hasOwnProperty.call(project, 'iso27701') ? { iso27701 } : {}),
    ...(Object.prototype.hasOwnProperty.call(project, 'iec62443') ? { iec62443 } : {}),
    controlFrameworks,
  };
  const core = [iso27001 || iso42001 || iso27701 || iec62443 ? 'iso' : '', controlFrameworks];
  const notes = [
    gapNote(
      7,
      'The list of harmonised EU standards applied is not captured by the assessment and must be supplied from the conformity documentation.',
    ),
  ];
  return makeSection(7, 'Standards and specifications applied', content, core, [], notes);
}

function buildSection8(model) {
  // EU declaration of conformity (Art. 47) / conformity assessment (Art. 43).
  const rows = rowsByArticleNumbers(model, [43, 47]);
  const agg = aggregateRows(rows);
  const content = { obligationStatus: agg, requirements: rowsToContent(rows) };
  const core = [rows.length ? 'present' : ''];
  const notes = [
    gapNote(
      8,
      'The concrete EU declaration of conformity reference and notified-body details are not captured by the assessment and must be supplied from the conformity file.',
    ),
  ];
  return makeSection(
    8,
    'EU declaration of conformity (Art. 47)',
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

function buildSection9(model) {
  // Post-market monitoring (Art. 72).
  const rows = rowsByArticleNumbers(model, [72]);
  const agg = aggregateRows(rows);
  const content = { obligationStatus: agg, requirements: rowsToContent(rows) };
  const core = [dutyCaptured(model, [72]) ? 'present' : ''];
  const notes = rows.length
    ? []
    : dutyScheduled(model, [72])
      ? [scheduledNote(model, [72])]
      : [
          gapNote(
            9,
            'No Art. 72 post-market monitoring obligation is present in this model (known model gap). Supply the post-market monitoring plan separately.',
          ),
        ];
  return makeSection(
    9,
    'Post-market monitoring (Art. 72)',
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

/**
 * Build the EU AI Act Annex IV / Art. 11 technical-documentation document
 * (spec section 4). Exactly 9 sections, in order; each section's data
 * availability and completeness are derived from the model, and missing content
 * is marked not-captured with a concrete note (never fabricated).
 *
 * @param {object} model the EU AI Act export model (buildAiActModel output)
 * @param {object} meta  { generatedAt, documentVersion, lang, system:{id,name,appId,grcRefId} }
 * @returns {object} Annex IV document
 */
export function buildAnnexIvDocument(model, meta = {}) {
  const m = model && typeof model === 'object' ? model : {};
  const project = projectOf(m);
  const system = (meta && typeof meta.system === 'object' && meta.system) || {};

  const sections = [
    buildSection1(m, meta),
    buildSection2(m),
    buildSection3(m),
    buildSection4(m),
    buildSection5(m),
    buildSection6(m, meta),
    buildSection7(m),
    buildSection8(m),
    buildSection9(m),
  ];

  // Evidence: attach the referenced external artifacts per
  // Annex IV point. A not/partial section that carries an evidence reference is
  // upgraded to "evidence-backed" - the substance lives in the linked artifact, not
  // the assessment, so this stays honest (referenced, not captured-in-tool).
  const evidenceByPoint = m.evidence && typeof m.evidence === 'object' ? m.evidence : {};
  sections.forEach((s) => {
    const refs = evidenceRefsForPoint(evidenceByPoint, s.point);
    s.evidence = refs;
    // Only a HASH-PINNED reference substantiates a point. A referenced-only ref
    // (no integrity hash) is a claim the offline SPA cannot verify (no egress), so it
    // stays visible on the section but never upgrades its availability. `evidenceBacked`
    // makes the split explicit for a reader (backed vs merely referenced).
    const backed = refs.filter(isHashPinned).length;
    s.evidenceBacked = backed;
    if (backed > 0 && s.dataAvailability !== 'fields-present') {
      s.dataAvailability = 'evidence-backed';
    }
  });

  const completeness = sections.reduce(
    (acc, s) => {
      if (s.dataAvailability === 'fields-present') acc.fieldsPresent += 1;
      else if (s.dataAvailability === 'evidence-backed') acc.evidenceBacked += 1;
      else if (s.dataAvailability === 'partial') acc.partial += 1;
      else acc.notCaptured += 1;
      return acc;
    },
    {
      fieldsPresent: 0,
      evidenceBacked: 0,
      partial: 0,
      notCaptured: 0,
      totalPoints: TOTAL_ANNEX_POINTS,
    },
  );

  // Integrity layer: evaluate the cross-field invariants over a normalized facts
  // object so the document SELF-DECLARES any internal contradiction (e.g. a
  // high-risk flag without a finalized class, missing Art. 9/14 duties, a
  // provider document for a deployer, a production system without purpose/class).
  // The article presence is computed with the engine's own canonical matcher so
  // the invariant layer never drifts from the section logic.
  const integrity = evaluateAnnexConsistency({
    ...classificationFacts(m),
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    deploymentPhase: asTrimmed(project.deploymentPhase),
    intendedPurpose: asTrimmed(aiSystemOf(m).intendedPurpose),
    // Evidence presence per Annex IV point: which points carry a reference.
    evidencePoints: [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(
      (p) => evidenceRefsForPoint(evidenceByPoint, p).length > 0,
    ),
    hasArt9: dutyCaptured(m, [9]),
    hasArt10: dutyCaptured(m, [10]),
    hasArt12: dutyCaptured(m, [12]),
    hasArt13: dutyCaptured(m, [13]),
    hasArt14: dutyCaptured(m, [14]),
    hasArt15: dutyCaptured(m, [15]),
    // Conformity readiness (C8): DONE = at least one CURRENTLY completed row for
    // the article, not raw checked state. A carried-forward/stale row requiring
    // review cannot substantiate conformity or the declaration of conformity.
    conformityAssessed: rowsByArticleNumbers(m, [43]).some(requirementRowComplete),
    declarationOfConformity: rowsByArticleNumbers(m, [47]).some(requirementRowComplete),
    conformityScheduled: dutyScheduled(m, [43, 47]),
    // classificationFinalized is read defensively: on the getState('aiact')
    // fallback path the field can be absent, in which case it is treated as
    // not-finalized by design (it only enriches the C1 evidence; C1 fires on the
    // class divergence regardless).
    classificationFinalized: m.aiact && m.aiact.classificationFinalized === true,
  });

  // Readiness is scoped to THIS document - the Annex IV rows and the annex:*
  // evidence attached to the sections above, not the assessment-wide model globals.
  const readiness = buildReadiness(m, integrity, {
    checklistRows: annexDocumentRows(m),
    evidenceRefs: sections.flatMap((s) => s.evidence || []),
    completeness,
  });

  return {
    schemaVersion: ANNEX_IV_SCHEMA_VERSION,
    documentType: ANNEX_IV_DOCUMENT_TYPE,
    // The artifact is a READINESS / scaffold report, not the finished Art. 11
    // technical documentation - the substantive Annex IV content lives outside the
    // assessment and is marked not-captured. `documentKind` makes this explicit for
    // consumers; `title`/`scope` say it in the artifact itself (honest framing).
    documentKind: 'readiness-report',
    title: tr('export.annex.doc.title', 'EU AI Act Annex IV readiness and scaffold report'),
    scope: tr(
      'export.annex.doc.scope',
      'This is a readiness and scaffold report mapped to the nine Annex IV points. It is NOT the finished technical documentation a provider must draw up under Art. 11; sections marked not-captured must be supplied from the technical documentation.',
    ),
    generatedAt: asTrimmed(meta && meta.generatedAt),
    language: resolveLang(meta),
    system: {
      name: asTrimmed(system.name) || asTrimmed(project.name),
      appId: asTrimmed(system.appId) || asTrimmed(project.appId),
      grcRefId: asTrimmed(system.grcRefId) || asTrimmed(project.grcRefId),
      documentVersion: asTrimmed(meta && meta.documentVersion),
      deploymentPhase: asTrimmed(project.deploymentPhase),
    },
    classification: {
      riskClass: asTrimmed(m.riskClass),
      riskClassLabel: asTrimmed(m.riskClassLabel),
      entityType: asTrimmed(m.entityType),
      entityTypeLabel: asTrimmed(m.entityTypeLabel),
      entityRoles: classificationFacts(m).entityRoles,
      highRisk: decidedFlag(m.highRisk),
      prohibited: decidedFlag(m.prohibited),
      highRiskBasis: Array.isArray(m.highRiskBasis) ? m.highRiskBasis.filter(Boolean) : [],
    },
    completeness,
    integrity,
    readiness,
    attestationSummary: buildAttestationSummary(auditRequirementRowsOf(m)),
    planningContext: buildRequirementPlanningContext(m),
    provenance: exportProvenanceOf(m, meta),
    sections,
    disclaimer: tr(
      'export.annex.disclaimer',
      "This document was generated automatically from the assessment data. It is a supporting artifact and does not replace a legal or conformity assessment; completeness remains the provider's responsibility.",
    ),
  };
}

// ── EU AI Act deployer dossier (Art. 26 ff.) ────────────────────────────────────
export const DEPLOYER_DOSSIER_SCHEMA_VERSION = 'eu-ai-act-deployer-dossier/v1';
export const DEPLOYER_DOSSIER_DOCUMENT_TYPE = 'eu-ai-act-deployer-dossier';

/** Build one deployer-dossier section (its own i18n namespace `operator.*`). */
function dossierSection(
  key,
  titleFallback,
  article,
  content,
  coreValues,
  sourceObligations,
  notes,
) {
  return {
    key,
    title: tr(`export.annex.operator.section.${key}`, titleFallback),
    article,
    dataAvailability: classifyAvailability(coreValues),
    content,
    sourceObligations: Array.isArray(sourceObligations) ? sourceObligations : [],
    notes: Array.isArray(notes) ? notes.filter(Boolean) : [],
  };
}

/** Localized deployer-dossier note with a stable fallback. */
function operatorNote(key, fallback) {
  return tr(`export.annex.operator.note.${key}`, fallback);
}

/**
 * An obligation-article dossier section: rows for the wanted articles + gap note.
 * Obligations that apply only from a later date are listed under the planned requirements;
 * the section states their number and progress instead of reporting them as missing.
 * `documented`: the section shows captured content of its own, so it has no gap note either.
 */
function dossierObligationSection(
  model,
  key,
  titleFallback,
  article,
  numbers,
  gapFallback,
  documented = false,
) {
  const rows = rowsByArticleNumbers(model, numbers);
  const scheduled = scheduledRowsByArticleNumbers(model, numbers);
  const content = {
    obligationStatus: aggregateRows(rows),
    ...(scheduled.length ? { scheduledObligationStatus: aggregateRows(scheduled) } : {}),
    requirements: rowsToContent(rows),
  };
  const core = [rows.length || scheduled.length ? 'present' : ''];
  const notes = [];
  if (!rows.length && scheduled.length) notes.push(scheduledNote(model, numbers));
  else if (!rows.length && !documented) notes.push(operatorNote(key, gapFallback));
  return dossierSection(
    key,
    titleFallback,
    article,
    content,
    core,
    obligationIdsFromRows(rows),
    notes,
  );
}

/**
 * Build the EU AI Act DEPLOYER dossier. Annex IV is a provider
 * duty (Art. 11); a deployer's duties live under Art. 26 ff. - so a deployer gets a
 * role-appropriate artifact instead of a provider document they should not draw up.
 * Pure/deterministic and honest (gaps marked, never fabricated), mirroring the
 * Annex IV engine. The article selection reuses the same canonical matcher, so the
 * dossier and the rest of the export never drift.
 *
 * @param {object} model the EU AI Act export model (buildAiActModel output)
 * @param {object} meta  { generatedAt, documentVersion, lang, system }
 * @returns {object} deployer dossier
 */
export function buildDeployerDossier(model, meta = {}) {
  const m = model && typeof model === 'object' ? model : {};
  const project = projectOf(m);
  const ai = aiSystemOf(m);
  const system = (meta && typeof meta.system === 'object' && meta.system) || {};
  const role = asTrimmed(m.entityType);

  // Section 1 - deployment context + responsible party.
  const intendedPurpose = asTrimmed(ai.intendedPurpose);
  const deploymentPhase = asTrimmed(project.deploymentPhase);
  const userGroup = asTrimmed(project.userGroup);
  const owner = asTrimmed(project.owner) || asTrimmed(ai.humanOversightOwner);
  const description = asTrimmed(project.description);
  const ctxContent = {
    intendedPurpose,
    deploymentPhase,
    userGroup,
    owner,
    description,
    systemTypes: Array.isArray(project.systemTypes) ? project.systemTypes.filter(Boolean) : [],
  };
  const ctxCore = [intendedPurpose, deploymentPhase, owner, description];
  const ctxNotes = [];
  if (!intendedPurpose) {
    ctxNotes.push(
      operatorNote('context', 'Intended purpose / use is not captured. Add it in the finished document.'),
    );
  }

  const sections = [
    dossierSection(
      'context',
      'Deployment context and responsible party',
      'Art. 26',
      ctxContent,
      ctxCore,
      [],
      ctxNotes,
    ),
    dossierObligationSection(
      m,
      'literacy',
      'AI literacy of staff',
      'Art. 4',
      [4],
      'No AI-literacy obligation (Art. 4) is present in this assessment.',
    ),
    dossierObligationSection(
      m,
      'operation',
      'Operation of the high-risk system',
      'Art. 26',
      [26],
      'No Art. 26 deployer obligations are present. For a high-risk deployer they should be captured in the EU AI Act Check.',
    ),
    dossierObligationSection(
      m,
      'fria',
      'Fundamental rights impact assessment',
      'Art. 27',
      [27],
      'No fundamental rights impact assessment (Art. 27) is present. Capture it where Art. 27 applies (public bodies and the listed Annex III uses).',
      m.friaReport?.hasContent === true,
    ),
    dossierObligationSection(
      m,
      'transparency',
      'Transparency towards natural persons',
      'Art. 50',
      [50],
      'No deployer transparency obligation (Art. 50) is present in this assessment.',
    ),
  ];

  // Scope notes (D1): at a finalized non-high-risk class the Art. 26 operation and
  // Art. 27 fundamental-rights sections are out of scope; mark them so a reader of the
  // section sees why they are intentionally empty (Art. 4 literacy and Art. 50
  // transparency still apply and keep the dossier partially relevant).
  if (isFinalizedNonHighRiskClass(asTrimmed(m.riskClass))) {
    const operation = sections.find((s) => s.key === 'operation');
    if (operation)
      operation.notes.push(
        operatorNote(
          'operationScope',
          'At this risk class the Art. 26 operation duties do not apply; they bind high-risk deployers.',
        ),
      );
    const fria = sections.find((s) => s.key === 'fria');
    if (fria)
      fria.notes.push(
        operatorNote(
          'friaScope',
          'At this risk class no Art. 27 fundamental rights impact assessment is triggered; it binds high-risk systems and the listed Annex III uses.',
        ),
      );
  }

  // The generic FRIA obligation row above only reflects whether Art. 27
  // was triggered in the obligations catalogue - it does not carry the actual
  // captured Art. 27(1)(a-f) content. Reference the real captured elements
  // here (shared derivation with DOCX/PDF/XLSX via buildFriaReportSection),
  // shown when applicable OR when stale content survives a reclassification
  // (never hard-deleted). No addition at all when neither holds.
  if (m.friaReport && (m.friaReport.applicable || m.friaReport.hasContent)) {
    const friaSection = sections.find((s) => s.key === 'fria');
    if (friaSection) {
      friaSection.content.friaFields = m.friaReport.fields.map((field) => ({
        article: field.article,
        label: tr(field.labelKey, field.fallback),
        value: field.value,
      }));
      friaSection.content.dataProtectionImpactAssessment =
        m.friaReport.dataProtectionImpactAssessment || null;
      friaSection.dataAvailability = classifyAvailability([
        dutyCaptured(m, [27]) ? 'present' : '',
        ...m.friaReport.fields.map((field) => field.value),
      ]);
      if (m.friaReport.stale) {
        friaSection.notes.push(
          operatorNote(
            'friaStale',
            'The current classification does not establish a FRIA duty under Art. 27. The elements below were captured under a previous classification and are retained for documentation purposes.',
          ),
        );
      }
      // Only asserted when the FRIA is currently applicable - the Art. 27(4)
      // DPIA-reuse note presupposes an active FRIA duty, so claiming
      // it alongside the friaStale note above would be self-contradictory.
      if (m.friaReport.dsfaComplement && !m.friaReport.stale) {
        friaSection.notes.push(
          operatorNote(
            'friaDsfaComplement',
            'Where the required DPIA already covers FRIA elements, this FRIA may cross-reference the relevant DPIA sections or include relevant parts of it (Art. 27(4)); overlapping elements need not be captured twice.',
          ),
        );
      }
    }
  }

  // Evidence: the dossier reads evidence by its own anchor (dossier:<key>),
  // mirroring the Annex IV report so a deployer can substantiate Art. 26/27/... too.
  const evidenceSlice = m.evidence && typeof m.evidence === 'object' ? m.evidence : {};
  sections.forEach((s) => {
    const refs = evidenceRefsForAnchor(evidenceSlice, dossierAnchor(s.key));
    s.evidence = refs;
    // Only a hash-pinned reference substantiates a section (see the Annex IV note).
    const backed = refs.filter(isHashPinned).length;
    s.evidenceBacked = backed;
    if (backed > 0 && s.dataAvailability !== 'fields-present')
      s.dataAvailability = 'evidence-backed';
  });

  const completeness = sections.reduce(
    (acc, s) => {
      if (s.dataAvailability === 'fields-present') acc.fieldsPresent += 1;
      else if (s.dataAvailability === 'evidence-backed') acc.evidenceBacked += 1;
      else if (s.dataAvailability === 'partial') acc.partial += 1;
      else acc.notCaptured += 1;
      return acc;
    },
    { fieldsPresent: 0, evidenceBacked: 0, partial: 0, notCaptured: 0, totalSections: 5 },
  );

  // Integrity layer (symmetric to the Annex IV document): the dossier SELF-DECLARES a
  // role mismatch (D2), a prohibited practice (D3) or its high-risk core being out of
  // scope at a non-high-risk class (D1), instead of asserting an unchecked
  // "consistent" readiness. The readiness headline is derived from this verdict.
  const integrity = evaluateDeployerConsistency({
    ...classificationFacts(m),
    documentType: DEPLOYER_DOSSIER_DOCUMENT_TYPE,
  });
  // Readiness scoped to the dossier - its own Art. 4/26/27/50 rows and the
  // dossier:* evidence attached to the sections above.
  const readiness = buildReadiness(m, integrity, {
    checklistRows: dossierDocumentRows(m),
    evidenceRefs: sections.flatMap((s) => s.evidence || []),
    completeness,
  });

  return {
    schemaVersion: DEPLOYER_DOSSIER_SCHEMA_VERSION,
    documentType: DEPLOYER_DOSSIER_DOCUMENT_TYPE,
    documentKind: 'readiness-report',
    title: tr('export.annex.operator.doc.title', 'EU AI Act deployer dossier (Art. 26)'),
    scope: tr(
      'export.annex.operator.doc.scope',
      'A readiness dossier of the deployer obligations under Art. 26 ff. It is a supporting artifact, not a legal or conformity assessment.',
    ),
    generatedAt: asTrimmed(meta && meta.generatedAt),
    language: resolveLang(meta),
    system: {
      name: asTrimmed(system.name) || asTrimmed(project.name),
      appId: asTrimmed(system.appId) || asTrimmed(project.appId),
      grcRefId: asTrimmed(system.grcRefId) || asTrimmed(project.grcRefId),
      documentVersion: asTrimmed(meta && meta.documentVersion),
      deploymentPhase: asTrimmed(project.deploymentPhase),
    },
    role: {
      entityType: role,
      entityTypeLabel: asTrimmed(m.entityTypeLabel),
      entityRoles: classificationFacts(m).entityRoles,
      // A deployer producing Annex IV would be acting as a provider (Art. 25).
      advisory: tr(
        'export.annex.operator.roleAdvisory',
        'This dossier covers the deployer obligations (Art. 26 ff.). If you place the system on the market under your own name, make a substantial modification, or change its intended purpose, you act as a provider under Art. 25 and must also draw up the Annex IV technical documentation.',
      ),
      // Symmetric to Annex IV's C3: without a deployer role this dossier is a role
      // mismatch (e.g. a provider should use the Annex IV report).
      ...(integrity.findings.some((f) => f.id === DEPLOYER_INVARIANTS.DOSSIER_ROLE_MISMATCH)
        ? {
            note: tr(
              'export.annex.operator.roleMismatch',
              'This dossier targets the deployer role; the assessment is classified as a different role. If you are a provider, use the Annex IV report instead.',
            ),
          }
        : {}),
    },
    completeness,
    integrity,
    readiness,
    attestationSummary: buildAttestationSummary(auditRequirementRowsOf(m)),
    planningContext: buildRequirementPlanningContext(m),
    provenance: exportProvenanceOf(m, meta),
    sections,
    disclaimer: tr(
      'export.annex.operator.disclaimer',
      "This document was generated automatically from the assessment data. It is a supporting artifact and does not replace a legal or conformity assessment; completeness remains the deployer's responsibility.",
    ),
  };
}

// ── Non-applicability record ───────────────────────────────────────────────
export const NON_APPLICABILITY_SCHEMA_VERSION = 'eu-ai-act-non-applicability/v1';
export const NON_APPLICABILITY_DOCUMENT_TYPE = 'eu-ai-act-non-applicability';

/**
 * Which format to recommend instead when the requested one does not apply, plus the
 * i18n key for the human recommendation. A document is recommended only when it applies
 * itself. Returns null when there is no alternative artifact and the classification
 * itself must be resolved first (prohibited).
 * @param {string} format the requested export format
 * @param {{ id?: string }} finding the confirmation finding that made it inapplicable
 * @param {object} facts see classificationFacts()
 * @returns {{ format:(string|null), key:string, fallback:string }|null}
 */
function recommendedAlternative(format, finding, facts) {
  // Prohibited practice: no alternative artifact exists - the classification must be
  // resolved (a prohibited system cannot be lawfully documented or deployed).
  if (facts.prohibited || facts.riskClass === 'prohibited') return null;
  // C7: a finalized non-high-risk class -> Annex IV does not apply at all; point to
  // the transparency obligations that may apply instead (no alternative artifact).
  if (finding.id === ANNEX_INVARIANTS.ANNEX_IV_NOT_HIGH_RISK) {
    return {
      format: null,
      key: 'export.annex.stub.recommendNoAnnex',
      fallback:
        'Annex IV technical documentation applies only to high-risk systems (Art. 11). Use the transparency obligations (Art. 50) where they apply instead.',
    };
  }
  const applicability = formatApplicability(facts);
  if (format === 'operator-dossier' && applicability['annex-iv'].applies) {
    return {
      format: 'annex-iv',
      key: 'export.annex.stub.recommendAnnex',
      fallback:
        'Use the Annex IV report for the provider role. If you also use the system under your own authority (Art. 3(4)), record the additional deployer role in the EU AI Act Check.',
    };
  }
  if (format === 'annex-iv' && applicability['operator-dossier'].applies) {
    return {
      format: 'operator-dossier',
      key: 'export.annex.stub.recommendDossier',
      fallback:
        'Use the deployer dossier (Art. 26 ff.) for this role, or confirm a provider handover under Art. 25 if it applies.',
    };
  }
  // Importers, distributors and systems under Annex I, Section B only: neither document
  // applies; the neutral mapping carries the captured obligations of every role.
  return {
    format: 'oscal',
    key: 'export.annex.stub.recommendOscal',
    fallback:
      'There is no separate document for this role or classification. The export in OSCAL format and the PDF report of the EU AI Act Check contain the captured obligations.',
  };
}

/**
 * Build a compact NON-APPLICABILITY record when the requested document type does
 * not fit the current classification / role, INSTEAD of the full 9-point (or 5-section)
 * scaffold. Emitting the full scaffold for an inapplicable type would suggest obligations
 * that do not apply (a no-fabrication violation); this record instead states the verdict,
 * the tripped invariant with its legal reference, and a pointer to the correct format -
 * an honest, audit-usable artifact.
 *
 * Returns null when the requested type DOES fit (no confirmation finding), so the caller
 * simply exports the full document; OSCAL carries no integrity block and never yields a
 * stub (it is a neutral mapping that always applies).
 *
 * @param {string} format 'annex-iv' | 'oscal' | 'operator-dossier'
 * @param {object} model the EU AI Act export model
 * @param {object} meta  { generatedAt, documentVersion, lang, system }
 * @param {object} builtDoc the already-built full document (its integrity is inspected)
 * @returns {object|null} the non-applicability record, or null if the type applies
 */
export function buildNonApplicabilityStub(format, model, meta = {}, builtDoc = null) {
  const finding = exportConfirmationFinding(builtDoc && builtDoc.integrity);
  if (!finding) return null;
  const m = model && typeof model === 'object' ? model : {};
  const project = projectOf(m);
  const system = (meta && typeof meta.system === 'object' && meta.system) || {};
  const facts = classificationFacts(m);
  const reco = recommendedAlternative(format, finding, facts);

  return {
    schemaVersion: NON_APPLICABILITY_SCHEMA_VERSION,
    documentType: NON_APPLICABILITY_DOCUMENT_TYPE,
    documentKind: 'non-applicability-record',
    requestedFormat: asTrimmed(format),
    requestedDocumentType: asTrimmed(builtDoc && builtDoc.documentType),
    title: tr('export.annex.stub.title', 'EU AI Act non-applicability record'),
    scope: tr(
      'export.annex.stub.scope',
      'This record documents that the requested artifact does not apply to the current classification or role. No technical-documentation scaffold is emitted, so no non-applicable obligations are suggested.',
    ),
    generatedAt: asTrimmed(meta && meta.generatedAt),
    language: resolveLang(meta),
    system: {
      name: asTrimmed(system.name) || asTrimmed(project.name),
      appId: asTrimmed(system.appId) || asTrimmed(project.appId),
      grcRefId: asTrimmed(system.grcRefId) || asTrimmed(project.grcRefId),
      documentVersion: asTrimmed(meta && meta.documentVersion),
    },
    classification: {
      riskClass: asTrimmed(m.riskClass),
      riskClassLabel: asTrimmed(m.riskClassLabel),
      entityType: facts.entityType,
      entityTypeLabel: asTrimmed(m.entityTypeLabel),
      entityRoles: facts.entityRoles,
      highRisk: decidedFlag(m.highRisk),
      prohibited: decidedFlag(m.prohibited),
    },
    verdict: {
      applies: false,
      invariant: finding.id,
      reason: finding.title,
      detail: finding.detail,
      regulatoryReference: finding.regulatoryReference,
      observed: finding.observed,
    },
    recommendedFormat: reco ? reco.format : null,
    recommendation: reco
      ? tr(reco.key, reco.fallback)
      : tr(
          'export.annex.stub.recommendResolve',
          'Resolve the classification in the EU AI Act Check before exporting a compliance artifact.',
        ),
    provenance: exportProvenanceOf(m, meta),
    disclaimer: tr(
      'export.annex.stub.disclaimer',
      'This record was generated automatically from the assessment data. It documents the non-applicability of the requested artifact and does not replace a legal or conformity assessment.',
    ),
  };
}

// ── OSCAL component-definition ──────────────────────────────────────────────────
/**
 * Resolve a stable system identifier for seeds and asset ids (spec section 6:
 * appId -> grcRefId -> slug(name) -> 'system').
 * @param {object} model
 * @param {object} meta
 * @returns {string}
 */
function resolveSystemId(model, meta) {
  const system = (meta && typeof meta.system === 'object' && meta.system) || {};
  const project = projectOf(model);
  return (
    asTrimmed(system.id) ||
    asTrimmed(system.appId) ||
    asTrimmed(project.appId) ||
    asTrimmed(system.grcRefId) ||
    asTrimmed(project.grcRefId) ||
    slug(asTrimmed(system.name) || asTrimmed(project.name)) ||
    'system'
  );
}

/**
 * EU AI Act actor (model.entityType, normalized per Art. 3 in the workbook) ->
 * the OSCAL role that owns the system in the component-definition.
 *
 * The export must declare the SAME actor that the assessment determined. The
 * role is therefore derived from `model.entityType` (which the workbook
 * already normalizes - and which honours the Art. 25 provider-handover via
 * `effectiveEntityType`), NOT hardcoded, so that `responsible-parties` agrees
 * with the `ai-act-entity-type` prop and the role-filtered obligation set. The role id is a stable kebab OSCAL token; the title is
 * localized and carries the defining legal reference so the artifact stays
 * self-explanatory.
 *
 * @type {Object<string,{ id:string, titleKey:string, titleFallback:string }>}
 */
const OSCAL_ACTOR_ROLES = Object.freeze({
  provider: {
    id: 'provider',
    titleKey: 'export.annex.oscal.roleProvider',
    titleFallback: 'Provider (Art. 3(3))',
  },
  deployer: {
    id: 'deployer',
    titleKey: 'export.annex.oscal.roleDeployer',
    titleFallback: 'Deployer (Art. 3(4))',
  },
  distributor: {
    id: 'distributor',
    titleKey: 'export.annex.oscal.roleDistributor',
    titleFallback: 'Distributor (Art. 3(7))',
  },
  importer: {
    id: 'importer',
    titleKey: 'export.annex.oscal.roleImporter',
    titleFallback: 'Importer (Art. 3(6))',
  },
  productManufacturer: {
    id: 'product-manufacturer',
    titleKey: 'export.annex.oscal.roleProductManufacturer',
    titleFallback: 'Product manufacturer (Art. 25)',
  },
  authorisedRepresentative: {
    id: 'authorised-representative',
    titleKey: 'export.annex.oscal.roleAuthorisedRepresentative',
    titleFallback: 'Authorised representative (Art. 3(5))',
  },
});

/**
 * Resolve the OSCAL actor role from the assessed entityType. A recognised actor
 * yields its mapped role (captured=true). An empty or unrecognised entityType
 * yields a NEUTRAL `system-owner` role (captured=false) instead of a false
 * "provider" claim - the caller surfaces a metadata remark in that case, so the
 * gap is explicit rather than silently mis-stated (mirrors the Annex-IV
 * "no fabrication" rule). The owner organisation is always listed as a party
 * regardless; only the role-id and its legal meaning change.
 *
 * @param {string} entityType normalized actor token from the model
 * @returns {{ id:string, title:string, captured:boolean }}
 */
function resolveOscalActorRole(entityType) {
  const mapped = OSCAL_ACTOR_ROLES[asTrimmed(entityType)];
  if (mapped) {
    return { id: mapped.id, title: tr(mapped.titleKey, mapped.titleFallback), captured: true };
  }
  return {
    id: 'system-owner',
    title: tr(
      'export.annex.oscal.roleUncaptured',
      'Responsible party (EU AI Act actor role not captured)',
    ),
    captured: false,
  };
}

/**
 * Primary control-id base for a requirement's article: the FIRST real EU AI Act
 * article number, e.g. "Art. 9(2)(a)" -> "art-9", "Art. 25(1), Art. 16" ->
 * "art-25". Falls back to the slug of the whole article (e.g. "annex-iv-2") when
 * no "Art. N" token is present, or "unspecified" when empty.
 * @param {string} article
 * @returns {string}
 */
function articleBase(article) {
  const s = asTrimmed(article).toLowerCase();
  const m = /art\.?\s*(\d+)/.exec(s);
  if (m) return `art-${m[1]}`;
  return slug(article) || 'unspecified';
}

/**
 * Group requirement rows by control - ONE control per real EU AI Act article,
 * preserving first-seen (model) order. A row that cites SEVERAL articles (the
 * real catalog bundles provider duties as e.g. "Art. 16(f), Art. 47") is
 * attached to EACH of its articles' controls, so Art. 17-21 / 43 / 47 / 48 / 49
 * surface as their own control-ids with a status computed only from rows that
 * actually bear that article - instead of collapsing into the umbrella Art. 16
 * (which would hide the conformity-assessment + EU-declaration-of-conformity
 * duties and mis-state their status). Rows without an "Art. N" token (e.g. an
 * "Annex IV, n" tag) fall back to a slug control.
 * @param {Array<object>} rows
 * @returns {Array<{ controlId:string, article:string, rows:Array<object> }>}
 */
function groupRowsByControl(rows) {
  const groups = new Map();
  const add = (key, article, row) => {
    if (!groups.has(key)) groups.set(key, { controlId: `eu-ai-act-${key}`, article, rows: [] });
    groups.get(key).rows.push(row);
  };
  for (const r of rows) {
    const nums = articleNumbers(r && r.article);
    if (nums.size) {
      for (const n of nums) add(`art-${n}`, `Art. ${n}`, r);
    } else {
      add(articleBase(r && r.article), asTrimmed(r && r.article), r);
    }
  }
  return Array.from(groups.values());
}

/** Localized one-line status text for an implemented-requirement description. */
function statusText(status, pct) {
  const pctStr = `${Number.isFinite(Number(pct)) ? Number(pct) : 0}%`;
  if (status === 'implemented') return `${tr('export.annex.status.done', 'Done')} (${pctStr})`;
  if (status === 'partial') return `${tr('export.annex.status.partial', 'Partial')} (${pctStr})`;
  return `${tr('export.annex.status.open', 'Open')} (${pctStr})`;
}

/** Drop props whose value is empty so OSCAL consumers never see empty @value. */
function nonEmptyProps(props) {
  return props.filter((p) => asTrimmed(p && p.value) !== '');
}

/** Compact, queryable provenance fields carried by every native OSCAL member. */
function oscalProvenanceProps(provenance) {
  const p = asObject(provenance);
  const legal = asObject(p.legalStatus);
  const snapshot = asObject(p.sourceSnapshot);
  const assurance = asObject(p.contentAssurance);
  const assessmentAsOf = p.assessmentAsOf || p.classificationReview?.assessmentAsOf || '';
  return nonEmptyProps([
    { name: 'eu-ai-act-provenance-schema', ns: ANNEX_OSCAL_NS, value: asTrimmed(p.schemaVersion) },
    { name: 'eu-ai-act-assessment-as-of', ns: ANNEX_OSCAL_NS, value: asTrimmed(assessmentAsOf) },
    { name: 'eu-ai-act-legal-as-of', ns: ANNEX_OSCAL_NS, value: asTrimmed(p.legalAsOf) },
    { name: 'eu-ai-act-legal-status', ns: ANNEX_OSCAL_NS, value: asTrimmed(legal.status) },
    {
      name: 'eu-ai-act-operative-layer',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(legal.operativeLayer),
    },
    { name: 'eu-ai-act-binding-level', ns: ANNEX_OSCAL_NS, value: asTrimmed(legal.bindingLevel) },
    { name: 'eu-ai-act-legal-verified-at', ns: ANNEX_OSCAL_NS, value: asTrimmed(legal.verifiedAt) },
    {
      name: 'eu-ai-act-oj-publication-date',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(legal.ojPublicationDate),
    },
    {
      name: 'eu-ai-act-entry-into-force',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(legal.entryIntoForce),
    },
    {
      name: 'eu-ai-act-applicable-from',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(legal.applicableFrom),
    },
    {
      name: 'eu-ai-act-legal-review-required',
      ns: ANNEX_OSCAL_NS,
      value: String(legal.reviewRequired === true),
    },
    {
      name: 'eu-ai-act-source-snapshot-type',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(snapshot.snapshotType),
    },
    {
      name: 'eu-ai-act-source-snapshot-schema',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(snapshot.schemaVersion),
    },
    {
      name: 'eu-ai-act-source-snapshot-verified-at',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(snapshot.verifiedAt),
    },
    {
      name: 'eu-ai-act-source-release-gate',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(snapshot.releaseGate?.status),
    },
    {
      name: 'eu-ai-act-content-fingerprint',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(p.contentPackFingerprint || assurance.fingerprint),
    },
    {
      name: 'eu-ai-act-content-approval-status',
      ns: ANNEX_OSCAL_NS,
      value: asTrimmed(p.approvalStatus || assurance.approvalStatus),
    },
  ]);
}

/**
 * Full machine-readable provenance as an embedded JSON resource. Metadata props
 * above make the key fields directly queryable; this resource preserves the
 * complete source snapshot without adding any source to operative findings.
 */
function oscalProvenanceResource(model, meta, documentModel, resolvedProvenance = null) {
  const provenance = resolvedProvenance || exportProvenanceOf(model, meta);
  const json = stableJsonText(provenance);
  const sources = Array.isArray(provenance.sourceSnapshot?.sources)
    ? provenance.sourceSnapshot.sources
    : [];
  const seenUrls = new Set();
  const rlinks = sources
    .map((source) => asTrimmed(source?.url))
    .filter((url) => {
      if (!url || seenUrls.has(url)) return false;
      seenUrls.add(url);
      return true;
    })
    .map((href) => ({ href }));

  return {
    uuid: stableUuid(`res:eu-ai-act-provenance:${documentModel}:${json}`),
    title: 'EU AI Act legal and content provenance',
    description:
      'Structured legal status, source snapshot, content fingerprint and assessment cut-off. Provenance only; it does not add controls to operative findings.',
    props: oscalProvenanceProps(provenance),
    ...(rlinks.length ? { rlinks } : {}),
    base64: {
      filename: 'eu-ai-act-export-provenance.json',
      'media-type': 'application/json',
      value: utf8Base64(json),
    },
  };
}

function oscalBackMatter(model, meta, documentModel, resources = [], resolvedProvenance = null) {
  return {
    resources: [
      oscalProvenanceResource(model, meta, documentModel, resolvedProvenance),
      ...(Array.isArray(resources) ? resources : []),
    ],
  };
}

function oscalAttestationProps(rows) {
  const summary = buildAttestationSummary(rows);
  return nonEmptyProps([
    {
      name: 'attestation-statuses',
      ns: ANNEX_OSCAL_NS,
      value: summary.statuses.join(','),
    },
    {
      name: 'attestation-current-count',
      ns: ANNEX_OSCAL_NS,
      value: String(summary.attestedCurrentCount),
    },
    {
      name: 'reattestation-required-count',
      ns: ANNEX_OSCAL_NS,
      value: String(summary.reattestationRequiredCount),
    },
    {
      name: 'attestation-not-started-count',
      ns: ANNEX_OSCAL_NS,
      value: String(summary.neverStartedCount),
    },
    {
      name: 'checked-without-current-attestation-count',
      ns: ANNEX_OSCAL_NS,
      value: String(summary.checkedWithoutCurrentAttestationCount),
    },
    {
      name: 'source-review-required-count',
      ns: ANNEX_OSCAL_NS,
      value: String(summary.sourceReviewRequiredCount),
    },
    {
      name: 'attestation-review-reasons',
      ns: ANNEX_OSCAL_NS,
      value: summary.reviewReasons.join(' | '),
    },
  ]);
}

// ── The published EU AI Act control catalog ─────────────────────────────────
export const EU_AI_ACT_CATALOG_UUID_SEED = 'catalog:eu-ai-act';

/**
 * Canonical EU AI Act controls the catalog publishes so every implemented-requirement
 * control-id resolves. Titles are stable English article topics (a catalog is a
 * technical reference; the localized reading lives in the report artifacts).
 */
const EU_AI_ACT_CATALOG_CONTROLS = Object.freeze([
  ['eu-ai-act-art-4', 'AI literacy', 4],
  ['eu-ai-act-art-5', 'Prohibited AI practices', 5],
  ['eu-ai-act-art-9', 'Risk management system', 9],
  ['eu-ai-act-art-10', 'Data and data governance', 10],
  ['eu-ai-act-art-11', 'Technical documentation', 11],
  ['eu-ai-act-art-12', 'Record-keeping (logging)', 12],
  ['eu-ai-act-art-13', 'Transparency and provision of information to deployers', 13],
  ['eu-ai-act-art-14', 'Human oversight', 14],
  ['eu-ai-act-art-15', 'Accuracy, robustness and cybersecurity', 15],
  ['eu-ai-act-art-16', 'Obligations of providers of high-risk AI systems', 16],
  ['eu-ai-act-art-17', 'Quality management system', 17],
  ['eu-ai-act-art-18', 'Documentation keeping', 18],
  ['eu-ai-act-art-19', 'Automatically generated logs', 19],
  ['eu-ai-act-art-20', 'Corrective actions and duty of information', 20],
  ['eu-ai-act-art-21', 'Cooperation with competent authorities', 21],
  ['eu-ai-act-art-22', 'Authorised representatives', 22],
  ['eu-ai-act-art-25', 'Responsibilities along the AI value chain', 25],
  ['eu-ai-act-art-26', 'Obligations of deployers of high-risk AI systems', 26],
  ['eu-ai-act-art-27', 'Fundamental rights impact assessment', 27],
  ['eu-ai-act-art-43', 'Conformity assessment', 43],
  ['eu-ai-act-art-47', 'EU declaration of conformity', 47],
  ['eu-ai-act-art-48', 'CE marking', 48],
  ['eu-ai-act-art-49', 'Registration', 49],
  ['eu-ai-act-art-50', 'Transparency obligations', 50],
  ['eu-ai-act-art-72', 'Post-market monitoring', 72],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => [`eu-ai-act-annex-iv-${n}`, `Annex IV(${n})`, null]),
]);

/**
 * Map an evidence anchor to the EU AI Act article NUMBERS it substantiates, so a
 * back-matter evidence resource can be linked from the matching implemented-requirement.
 */
const EVIDENCE_ANCHOR_ARTICLES = Object.freeze({
  'annex:1': [11],
  'annex:2': [10],
  'annex:3': [12, 13, 14],
  'annex:4': [15],
  'annex:5': [9],
  'annex:8': [43, 47],
  'annex:9': [72],
  'dossier:literacy': [4],
  'dossier:operation': [26],
  'dossier:fria': [27],
  'dossier:transparency': [50],
});

/**
 * Parse a "sha256:<hex>" style pin into an OSCAL hash { algorithm, value }. The
 * tool convention is "<algo>:<value>"; a bare value assumes SHA-256 (the tool default).
 * @param {string} hash
 * @returns {{ algorithm:string, value:string }}
 */
function parseHash(hash) {
  const raw = asTrimmed(hash);
  const idx = raw.indexOf(':');
  const prefix = idx > 0 ? raw.slice(0, idx) : '';
  const value = idx > 0 ? raw.slice(idx + 1) : raw;
  const map = { sha256: 'SHA-256', sha384: 'SHA-384', sha512: 'SHA-512', sha1: 'SHA-1' };
  const algorithm = map[prefix.toLowerCase()] || (prefix ? prefix.toUpperCase() : 'SHA-256');
  return { algorithm, value };
}

/**
 * Collect HASH-PINNED evidence as OSCAL back-matter resources plus the article numbers
 * each substantiates. Only verifiable (hash-pinned) evidence becomes a
 * resource; a referenced-only claim is deliberately not promoted to a native OSCAL resource.
 * @param {object} model
 * @param {string} systemId
 * @returns {Array<{ anchor:string, articles:number[], resource:object }>}
 */
function collectEvidenceResources(model, systemId) {
  const slice = model && typeof model.evidence === 'object' ? model.evidence : {};
  const out = [];
  for (const anchor of EVIDENCE_ANCHORS) {
    evidenceRefsForAnchor(slice, anchor).forEach((ref, i) => {
      if (!isHashPinned(ref)) return;
      const { algorithm, value } = parseHash(ref.hash);
      out.push({
        anchor,
        articles: EVIDENCE_ANCHOR_ARTICLES[anchor] || [],
        resource: {
          uuid: stableUuid(`res:${systemId}:${anchor}:${ref.id || i}`),
          title: asTrimmed(ref.label) || asTrimmed(ref.reference),
          props: nonEmptyProps([
            { name: 'evidence-kind', ns: ANNEX_OSCAL_NS, value: asTrimmed(ref.kind) },
          ]),
          rlinks: [{ href: asTrimmed(ref.reference), hashes: [{ algorithm, value }] }],
        },
      });
    });
  }
  return out;
}

/** The state of held-back rows as OSCAL properties; the remarks state it in the export language. */
function oscalHeldBackProps(rows, transition) {
  return [
    rows.some((row) => row?.designChangeOnly) && {
      name: 'start-condition',
      ns: ANNEX_OSCAL_NS,
      value: START_CONDITION,
      remarks: transitionStatement(currentLang(), transition),
    },
    rows.some((row) => row?.scopeOpen) && {
      name: 'applicability',
      ns: ANNEX_OSCAL_NS,
      value: APPLICABILITY_OPEN,
      remarks: scopeOpenNote(currentLang()),
    },
  ].filter(Boolean);
}

/**
 * Build one component-definition implemented-requirement for a control group: the
 * STABLE "how the component addresses the control" - the control-id (resolving to the
 * catalog), the article descriptor and a statement per requirement text. NO run status
 * (implementation-status / completion / checked-count) lives here; that is the
 * assessment-results' job. Hash-pinned evidence resources for this control's article are
 * linked. Statements carry the requirement text WITHOUT a run tick mark.
 * @returns {object}
 */
function buildImplementedRequirement(group, systemId, evidenceResources, transition) {
  const controlId = group.controlId;
  const rows = group.rows;
  const title = asTrimmed(rows[0] && rows[0].obligationTitle) || controlId;
  const article = group.article;
  const artNums = articleNumbers(article);
  const completionScopes = [...new Set(rows.map(requirementRowCompletionScope))];
  const bindingLevels = [
    ...new Set(rows.map((row) => asTrimmed(row?.bindingLevel)).filter(Boolean)),
  ];

  const requirement = {
    uuid: stableUuid(`ir:${systemId}:${controlId}`),
    'control-id': controlId,
    description: `${title} (${article})`,
    props: nonEmptyProps([
      { name: 'article', ns: ANNEX_OSCAL_NS, value: article },
      {
        name: 'completion-scopes',
        ns: ANNEX_OSCAL_NS,
        value: completionScopes.join(','),
      },
      { name: 'binding-levels', ns: ANNEX_OSCAL_NS, value: bindingLevels.join(',') },
      ...oscalHeldBackProps(rows, transition),
      ...oscalAttestationProps(rows),
    ]),
  };

  // Link the hash-pinned evidence resources that substantiate this control's article.
  const links = [];
  for (const er of evidenceResources) {
    if (er.articles.some((n) => artNums.has(n))) {
      links.push({ href: `#${er.resource.uuid}`, rel: 'reference', text: er.resource.title });
    }
  }
  if (links.length) requirement.links = links;

  const statements = [];
  const operativeRows = rows.filter(
    (row) => requirementRowCompletionScope(row) === 'operative-compliance',
  );
  if (operativeRows.length) {
    statements.push({
      'statement-id': `${controlId}_statement`,
      uuid: stableUuid(`smt:${systemId}:${controlId}:operative`),
      description: `Assess all ${operativeRows.length} operative checklist requirement(s) mapped to ${article}.`,
      props: nonEmptyProps([{ name: 'completion-scope', ns: ANNEX_OSCAL_NS, value: 'operative' }]),
    });
  }
  rows.forEach((r, i) => {
    const text = asTrimmed(r && r.requirement);
    if (!text) return;
    const props = nonEmptyProps([
      {
        name: 'stable-control-id',
        ns: ANNEX_OSCAL_NS,
        value: asTrimmed(r?.controlId),
      },
      {
        name: 'completion-scope',
        ns: ANNEX_OSCAL_NS,
        value: requirementRowCompletionScope(r),
      },
      ...(r?.designChangeOnly
        ? [{ name: 'start-condition', ns: ANNEX_OSCAL_NS, value: START_CONDITION }]
        : []),
      ...(r?.scopeOpen
        ? [{ name: 'applicability', ns: ANNEX_OSCAL_NS, value: APPLICABILITY_OPEN }]
        : []),
      {
        name: 'attestation-status',
        ns: ANNEX_OSCAL_NS,
        value: requirementRowAttestationStatus(r),
      },
      {
        name: 'reattestation-required',
        ns: ANNEX_OSCAL_NS,
        value: String(requirementRowAttestationStatus(r) === 'review-required'),
      },
      {
        name: 'attestation-review-reasons',
        ns: ANNEX_OSCAL_NS,
        value: requirementRowAttestationReasons(r).join(' | '),
      },
      {
        name: 'attested-at',
        ns: ANNEX_OSCAL_NS,
        value: asTrimmed(r?.attestedAt || r?.attestation?.attestedAt),
      },
    ]);
    statements.push({
      'statement-id': `${controlId}_smt.${i}`,
      uuid: stableUuid(`smt:${systemId}:${controlId}:${i}`),
      description: text,
      ...(props.length ? { props } : {}),
    });
  });
  if (statements.length) requirement.statements = statements;
  return requirement;
}

/**
 * Build a self-contained OSCAL 1.1.3 component-definition (spec section 5) from
 * the EU AI Act model. Deterministic UUIDs (stableUuid), one implemented
 * requirement per REAL article (derived from the granular requirement rows, not
 * the bundling role obligation), with status from the checklist progress. The
 * responsible-party role is derived from the assessed actor (resolveOscalActorRole),
 * not hardcoded, so the OSCAL actor matches the entity-type prop and obligations.
 *
 * @param {object} model the EU AI Act export model
 * @param {object} meta  { generatedAt, documentVersion, system:{...} }
 * @returns {object} OSCAL component-definition wrapper
 */
export function buildOscalComponentDefinition(model, meta = {}) {
  const m = model && typeof model === 'object' ? model : {};
  const provenance = exportProvenanceOf(m, meta);
  const project = projectOf(m);
  const system = (meta && typeof meta.system === 'object' && meta.system) || {};
  const systemId = resolveSystemId(m, meta);

  const systemName =
    asTrimmed(system.name) ||
    asTrimmed(project.name) ||
    tr('export.annex.oscal.untitledSystem', 'Unnamed system');
  const owner = asTrimmed(project.owner) || tr('export.annex.oscal.unknownParty', 'Unknown');
  const lastModified = asTrimmed(meta && meta.generatedAt);
  const version = asTrimmed(meta && meta.documentVersion) || '1.0';
  const description = asTrimmed(project.description) || systemName;
  const assetId =
    asTrimmed(system.appId) ||
    asTrimmed(project.appId) ||
    asTrimmed(system.grcRefId) ||
    asTrimmed(project.grcRefId) ||
    systemId;
  const deploymentPhase = asTrimmed(project.deploymentPhase);

  const evidenceResources = collectEvidenceResources(m, systemId);
  const catalogResourceUuid = stableUuid(`res:catalog:${systemId}`);
  const groups = groupRowsByControl(auditRequirementRowsOf(m));
  const implementedRequirements = groups.map((g) =>
    buildImplementedRequirement(g, systemId, evidenceResources, transitionOf(m)),
  );

  const partyUuid = stableUuid(`party:${owner}`);
  // Role is DERIVED from the assessed actor, never hardcoded (see
  // resolveOscalActorRole). This keeps roles/responsible-parties consistent with
  // the `ai-act-entity-type` prop and the role-filtered obligation set.
  const actor = resolveOscalActorRole(m.entityType);

  const metaProps = nonEmptyProps([
    { name: 'ai-act-risk-class', ns: ANNEX_OSCAL_NS, value: asTrimmed(m.riskClass) },
    { name: 'ai-act-entity-type', ns: ANNEX_OSCAL_NS, value: asTrimmed(m.entityType) },
    ...oscalProvenanceProps(provenance),
  ]);
  const metadata = {
    title: `${tr('export.annex.oscal.title', 'EU AI Act compliance')} - ${systemName}`,
    'last-modified': lastModified,
    version,
    'oscal-version': OSCAL_VERSION,
    // OSCAL: `props`, if present, must have >=1 item - omit the key when empty (an
    // unclassified model has neither ai-act-risk-class nor ai-act-entity-type).
    ...(metaProps.length ? { props: metaProps } : {}),
    roles: [{ id: actor.id, title: actor.title }],
    parties: [{ uuid: partyUuid, type: 'organization', name: owner }],
    'responsible-parties': [{ 'role-id': actor.id, 'party-uuids': [partyUuid] }],
  };
  // When the actor role was not captured, say so explicitly instead of letting a
  // neutral `system-owner` role read as a deliberate classification.
  if (!actor.captured) {
    metadata.remarks = tr(
      'export.annex.oscal.roleUncapturedRemark',
      'The EU AI Act actor role (provider / deployer / ...) was not captured in the assessment. The responsible party is listed as the system owner. Answer the role question in the classification of the EU AI Act Check so the obligations and this role reflect the correct legal duties.',
    );
  }

  const component = {
    uuid: stableUuid(`comp:${systemId}`),
    type: 'service',
    title: systemName,
    description,
    props: nonEmptyProps([
      // Non-standard, tool-specific component props: namespaced so they do
      // not collide with reserved OSCAL @name tokens.
      { name: 'asset-id', ns: ANNEX_OSCAL_NS, value: assetId },
      { name: 'deployment-phase', ns: ANNEX_OSCAL_NS, value: deploymentPhase },
    ]),
  };
  // OSCAL requires control-implementation.implemented-requirements to hold at
  // least one entry (minItems 1); control-implementations is itself optional on a
  // component. So only emit a control-implementation when the classification yields
  // obligations - otherwise omit it and explain the empty set with a component remark,
  // keeping the output schema-valid instead of shipping an empty requirement array.
  if (implementedRequirements.length > 0) {
    component['control-implementations'] = [
      {
        uuid: stableUuid(`ci:${systemId}`),
        // Source resolves to the bundled EU AI Act control catalog (back-matter resource),
        // so every control-id has a defining catalog instead of hanging in the air.
        source: `#${catalogResourceUuid}`,
        description: tr(
          'export.annex.oscal.ciDescription',
          'EU AI Act obligations as implemented requirements',
        ),
        'implemented-requirements': implementedRequirements,
      },
    ];
  } else {
    component.remarks = tr(
      'export.annex.oscal.noRequirements',
      'No EU AI Act checklist obligations apply to this classification yet; the component intentionally carries no implemented requirements.',
    );
  }

  // Back-matter with the control catalog resource (so control-ids resolve) and the
  // hash-pinned evidence resources (rlink + hash) that implemented-requirements link to.
  const catalogDocUuid = stableUuid(EU_AI_ACT_CATALOG_UUID_SEED);
  const resources = [
    {
      uuid: catalogResourceUuid,
      title: tr('export.annex.oscal.catalogResourceTitle', 'EU AI Act control catalog'),
      props: nonEmptyProps([{ name: 'catalog-uuid', ns: ANNEX_OSCAL_NS, value: catalogDocUuid }]),
      // The first rlink resolves the `source` fragment to the bundled catalog document
      // (urn:uuid matches catalog.uuid); the second names the authoritative legal source.
      rlinks: [{ href: `urn:uuid:${catalogDocUuid}` }, { href: EU_AI_ACT_SOURCE }],
    },
    ...evidenceResources.map((er) => er.resource),
  ];

  return {
    'component-definition': {
      uuid: stableUuid(`cdef:${systemId}`),
      metadata,
      components: [component],
      'back-matter': oscalBackMatter(m, meta, 'component-definition', resources, provenance),
    },
  };
}

// ── Catalog + assessment-results + POA&M + bundle ────────────────────────────
/** Shared OSCAL metadata block (title, timestamps, version + provenance). */
function oscalMetadata(title, meta, model, resolvedProvenance = null) {
  const provenance = resolvedProvenance || exportProvenanceOf(model, meta);
  return {
    title,
    'last-modified': asTrimmed(meta && meta.generatedAt),
    version: asTrimmed(meta && meta.documentVersion) || '1.0',
    'oscal-version': OSCAL_VERSION,
    props: oscalProvenanceProps(provenance),
  };
}

/**
 * Build the published EU AI Act control CATALOG the component-definition references.
 * Controls are the canonical article/annex set, augmented with any control-id the model
 * actually emits, so every implemented-requirement control-id resolves. Deterministic.
 * @returns {object} OSCAL catalog wrapper
 */
export function buildEuAiActCatalog(model, meta = {}) {
  const m = model && typeof model === 'object' ? model : {};
  const provenance = exportProvenanceOf(m, meta);
  const byId = new Map(
    EU_AI_ACT_CATALOG_CONTROLS.map(([id, title, art]) => [id, { id, title, art, rows: [] }]),
  );
  // Augment with any control-id the model actually references (keeps the catalog complete).
  for (const g of groupRowsByControl(auditRequirementRowsOf(m))) {
    if (byId.has(g.controlId)) {
      byId.get(g.controlId).rows = g.rows;
    } else {
      byId.set(g.controlId, {
        id: g.controlId,
        title: g.article || g.controlId,
        art: null,
        rows: g.rows,
      });
    }
  }
  const controls = Array.from(byId.values()).map((c) => {
    const control = { id: c.id, title: c.title };
    const parts = [];
    if (Number.isFinite(c.art)) {
      parts.push({ id: `${c.id}_ref`, name: 'reference', prose: `EU AI Act Art. ${c.art}.` });
    }
    parts.push({
      id: `${c.id}_statement`,
      name: 'statement',
      prose: `Assess the operative EU AI Act requirements mapped to ${c.title}.`,
    });
    c.rows.forEach((row, index) => {
      const prose = asTrimmed(row?.requirement);
      if (!prose) return;
      parts.push({ id: `${c.id}_smt.${index}`, name: 'statement', prose });
    });
    control.parts = parts;
    return control;
  });
  return {
    catalog: {
      uuid: stableUuid(EU_AI_ACT_CATALOG_UUID_SEED),
      metadata: oscalMetadata(
        tr('export.annex.oscal.catalogTitle', 'EU AI Act control catalog'),
        meta,
        m,
        provenance,
      ),
      groups: [
        {
          id: 'eu-ai-act',
          title: tr('export.annex.oscal.catalogGroupTitle', 'EU AI Act obligations'),
          controls,
        },
      ],
      'back-matter': oscalBackMatter(m, meta, 'catalog', [], provenance),
    },
  };
}

/**
 * Build the OSCAL assessment-results carrying THIS run's status - one finding per
 * control (satisfied / not-satisfied) with the completion percentage and checked-count,
 * plus a backing observation. This is where the LIVE status lives (kept out of the
 * stable component-definition). Deterministic.
 * @returns {object} OSCAL assessment-results wrapper
 */
export function buildOscalAssessmentResults(model, meta = {}) {
  const m = model && typeof model === 'object' ? model : {};
  const provenance = exportProvenanceOf(m, meta);
  const systemId = resolveSystemId(m, meta);
  const start = asTrimmed(meta && meta.generatedAt);
  const groups = groupRowsByControl(operativeRequirementRowsOf(m));
  const planningContext = buildRequirementPlanningContext(m);
  const operativeAttestation = buildAttestationSummary(operativeRequirementRowsOf(m));
  const auditAttestation = buildAttestationSummary(auditRequirementRowsOf(m));

  const observations = [];
  const findings = [];
  for (const g of groups) {
    const agg = aggregateRows(g.rows);
    const status = implementationStatus(agg);
    const obsUuid = stableUuid(`obs:${systemId}:${g.controlId}`);
    observations.push({
      uuid: obsUuid,
      description: `Observed ${agg.checkedCount} of ${agg.count} checklist items ticked for ${g.article}.`,
      methods: ['EXAMINE'],
      collected: start, // OSCAL: observation.collected (dateTime) is required
      props: oscalAttestationProps(g.rows),
    });
    findings.push({
      uuid: stableUuid(`find:${systemId}:${g.controlId}`),
      title: `${g.article} · ${statusText(status, agg.pct)}`,
      description: `Checklist progress for ${g.controlId}: ${agg.checkedCount} of ${agg.count} items ticked.`,
      target: {
        type: 'statement-id',
        'target-id': `${g.controlId}_statement`,
        status: { state: agg.isDone ? 'satisfied' : 'not-satisfied' },
      },
      props: nonEmptyProps([
        { name: 'control-id', ns: ANNEX_OSCAL_NS, value: g.controlId },
        { name: 'implementation-status', ns: NIST_OSCAL_NS, value: status },
        { name: 'completion-pct', ns: ANNEX_OSCAL_NS, value: String(agg.pct) },
        { name: 'checked-count', ns: ANNEX_OSCAL_NS, value: `${agg.checkedCount}/${agg.count}` },
        ...oscalAttestationProps(g.rows),
      ]),
      'related-observations': [{ 'observation-uuid': obsUuid }],
    });
  }

  // The controls ACTUALLY reviewed by this run = the control-ids the findings /
  // observations were built from (groupRowsByControl), deterministic order.
  const reviewedControlIds = groups.map((g) => g.controlId);
  // The catalog TOTAL is derived exactly like buildEuAiActCatalog: the canonical
  // constant set augmented with any control-id the model actually emits. This keeps
  // the coverage denominator consistent with the published catalog (never hardcoded).
  const catalogIds = new Set(EU_AI_ACT_CATALOG_CONTROLS.map(([id]) => id));
  for (const id of reviewedControlIds) catalogIds.add(id);
  const totalControls = catalogIds.size;

  // results has minItems 1: always one result, even when there are no findings yet.
  const result = {
    uuid: stableUuid(`sar-result:${systemId}`),
    title: tr('export.annex.oscal.sarResultTitle', 'EU AI Act checklist assessment'),
    description: tr(
      'export.annex.oscal.sarResultDesc',
      'Per-control checklist progress derived from the assessment at generation time.',
    ),
    start,
    // OSCAL: result.reviewed-controls is required. Declare only the
    // controls THIS run actually reviewed (one finding/observation each) via
    // include-controls, instead of include-all (which would over-claim coverage).
    // Empty review set: include-controls has minItems 1, so include-all is the
    // only schema-valid fallback; the coverage prop (0/total) keeps the claim
    // honest - see the empty-model test.
    'reviewed-controls': {
      'control-selections': [
        reviewedControlIds.length
          ? { 'include-controls': reviewedControlIds.map((id) => ({ 'control-id': id })) }
          : { 'include-all': {} },
      ],
    },
    // Coverage prop: n reviewed controls of the catalog total, so a consumer sees
    // the real reach of this run rather than an implied "all controls" claim.
    props: nonEmptyProps([
      {
        ns: ANNEX_OSCAL_NS,
        name: 'coverage',
        value: `${reviewedControlIds.length}/${totalControls}`,
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'future-readiness-items-excluded',
        value: String(planningContext.futureReadiness.count),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'optional-items-excluded',
        value: String(planningContext.optionalImplementationSupport.count),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'superseded-items-excluded',
        value: String(planningContext.supersededHistory.count),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'attestation-current-items',
        value: String(operativeAttestation.attestedCurrentCount),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'reattestation-required-items',
        value: String(operativeAttestation.reattestationRequiredCount),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'attestation-not-started-items',
        value: String(operativeAttestation.neverStartedCount),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'source-review-required-items',
        value: String(operativeAttestation.sourceReviewRequiredCount),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'audit-reattestation-required-items',
        value: String(auditAttestation.reattestationRequiredCount),
      },
      {
        ns: ANNEX_OSCAL_NS,
        name: 'attestation-review-reasons',
        value: auditAttestation.reviewReasons.join(' | '),
      },
    ]),
  };
  if (observations.length) result.observations = observations;
  if (findings.length) result.findings = findings;

  return {
    'assessment-results': {
      uuid: stableUuid(`sar:${systemId}`),
      metadata: oscalMetadata(
        tr('export.annex.oscal.sarTitle', 'EU AI Act assessment results'),
        meta,
        m,
        provenance,
      ),
      // import-ap is required; there is no separate assessment-plan, so a documented
      // placeholder URI is used and the remark states the checklist itself is the basis.
      'import-ap': {
        href: 'urn:rkf:eu-ai-act:no-assessment-plan',
        remarks: tr(
          'export.annex.oscal.importApRemark',
          'No separate OSCAL assessment plan is produced; the EU AI Act checklist in the assessment is the basis of these results.',
        ),
      },
      results: [result],
      'back-matter': oscalBackMatter(m, meta, 'assessment-results', [], provenance),
    },
  };
}

/**
 * Build the OSCAL plan-of-action-and-milestones for the OPEN (not fully ticked)
 * controls. Returns null when nothing is open (poam-items has minItems 1, so an empty
 * POA&M would be invalid - it is simply omitted from the bundle). Deterministic.
 * @returns {object|null} OSCAL POA&M wrapper, or null when there are no open items
 */
export function buildOscalPoam(model, meta = {}) {
  const m = model && typeof model === 'object' ? model : {};
  const systemId = resolveSystemId(m, meta);
  const openItems = [];
  for (const g of groupRowsByControl(operativeRequirementRowsOf(m))) {
    const agg = aggregateRows(g.rows);
    if (agg.isDone) continue;
    const attestation = buildAttestationSummary(g.rows);
    const reattestationNote =
      attestation.reattestationRequiredCount > 0
        ? ` ${attestation.reattestationRequiredCount} item(s) require re-attestation.`
        : '';
    openItems.push({
      uuid: stableUuid(`poam-item:${systemId}:${g.controlId}`),
      title: `${g.article}: open checklist items`,
      description: `${agg.count - agg.checkedCount} of ${agg.count} checklist items still open for ${g.controlId}.${reattestationNote}`,
      props: nonEmptyProps([
        { name: 'control-id', ns: ANNEX_OSCAL_NS, value: g.controlId },
        { name: 'checked-count', ns: ANNEX_OSCAL_NS, value: `${agg.checkedCount}/${agg.count}` },
        ...oscalAttestationProps(g.rows),
      ]),
    });
  }
  if (openItems.length === 0) return null;
  const provenance = exportProvenanceOf(m, meta);
  return {
    'plan-of-action-and-milestones': {
      uuid: stableUuid(`poam:${systemId}`),
      metadata: oscalMetadata(
        tr('export.annex.oscal.poamTitle', 'EU AI Act plan of action and milestones'),
        meta,
        m,
        provenance,
      ),
      // OSCAL 1.1.3 requires either an imported SSP or a unique system-id.
      // This export intentionally has no SSP, so carry the stable application /
      // assessment identifier under the application's absolute identifier namespace.
      'system-id': {
        'identifier-type': 'https://riskfant.com/ns/system-id',
        id: systemId,
      },
      'poam-items': openItems,
      'back-matter': oscalBackMatter(m, meta, 'plan-of-action-and-milestones', [], provenance),
    },
  };
}

/**
 * The ordered OSCAL member DOCUMENTS the export is composed of - each a
 * self-contained `{ <model-root>: {...} }` wrapper that is INDIVIDUALLY valid against its
 * native OSCAL 1.1.3 model. This is the single source both the single-file bundle
 * (buildOscalBundle) and the split / ZIP export (format 'oscal-split') derive from, so the
 * two delivery shapes can never carry divergent member bytes. POA&M is present only when
 * there are open items (its poam-items has minItems 1). Deterministic.
 *
 * @param {object} model the EU AI Act export model
 * @param {object} meta  { generatedAt, documentVersion, system:{...} }
 * @returns {Array<{ model:string, doc:object }>} model = the native OSCAL root key
 *   ('catalog' | 'component-definition' | 'assessment-results' | 'plan-of-action-and-milestones'),
 *   doc = the native single-root wrapper for that model.
 */
export function buildOscalMemberDocuments(model, meta = {}) {
  const members = [
    { model: 'catalog', doc: buildEuAiActCatalog(model, meta) },
    { model: 'component-definition', doc: buildOscalComponentDefinition(model, meta) },
    { model: 'assessment-results', doc: buildOscalAssessmentResults(model, meta) },
  ];
  const poam = buildOscalPoam(model, meta);
  if (poam) members.push({ model: 'plan-of-action-and-milestones', doc: poam });
  return members;
}

/**
 * Assemble the full OSCAL BUNDLE for the EU AI Act export - the published control
 * catalog, the stable component-definition (how the component addresses controls,
 * with catalog + evidence back-matter), the assessment-results (this run's status) and,
 * when open items exist, a plan-of-action-and-milestones. Each member is a self-contained,
 * individually-valid OSCAL 1.1.3 document; the bundle is the single-file delivery wrapper.
 *
 * Self-describing envelope:
 * `$schema` names the published envelope contract, and `members[]` states, per key, that the
 * value is a native OSCAL 1.1.3 document reachable at `$.oscal-bundle.<key>`. The `oscal-bundle`
 * wrapper itself is deliberately NOT an OSCAL model; a consumer that needs native single-model
 * ingestion either reads the member under its key or uses the 'oscal-split' export (one file
 * per member). The member bytes are shared with buildOscalMemberDocuments, so the bundle and
 * the split export can never disagree.
 *
 * @returns {object} { 'oscal-bundle': {...} }
 */
export function buildOscalBundle(model, meta = {}) {
  const provenance = exportProvenanceOf(model, meta);
  const members = buildOscalMemberDocuments(model, meta);
  const payload = (name) => {
    const found = members.find((x) => x.model === name);
    return found ? found.doc[name] : null;
  };
  const poamPayload = payload('plan-of-action-and-milestones');
  return {
    'oscal-bundle': {
      $schema: OSCAL_BUNDLE_SCHEMA_URI,
      bundleType: OSCAL_BUNDLE_TYPE,
      oscalVersion: OSCAL_VERSION,
      generatedAt: asTrimmed(meta && meta.generatedAt),
      provenance,
      note: tr(
        'export.annex.oscal.bundleNote',
        'Container of separate, individually valid OSCAL 1.1.3 documents: a control catalog, a stable component-definition, assessment-results and, when open items exist, a plan of action and milestones. Each member under its key is a native OSCAL 1.1.3 document, extractable via JSONPath $.oscal-bundle.<key>; see members and $schema. The oscal-bundle wrapper itself is not an OSCAL model. For native single-model ingestion use the split export (one file per member).',
      ),
      // Explicit, machine-readable self-description: where each native OSCAL model lives, so
      // a consumer need not guess that $.oscal-bundle.<key> is a standalone OSCAL 1.1.3 doc.
      members: members.map((x) => ({
        key: x.model,
        model: x.model,
        'oscal-version': OSCAL_VERSION,
        native: true,
        jsonPath: `$.oscal-bundle.${x.model}`,
      })),
      catalog: payload('catalog'),
      'component-definition': payload('component-definition'),
      'assessment-results': payload('assessment-results'),
      ...(poamPayload ? { 'plan-of-action-and-milestones': poamPayload } : {}),
    },
  };
}
