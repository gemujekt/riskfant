/**
 * @file src/data/eu-ai-act/fria.js
 * @module data/eu-ai-act/fria
 *
 * FRIA domain module (EU AI Act Art. 27, Fundamental Rights Impact Assessment).
 *
 * Pure, framework-agnostic building blocks for the FRIA feature:
 *  - the statutory trigger sets (Annex III eligible areas, points 5(b)/(c)),
 *  - `resolveFriaApplicability(classification)`: a pure predicate that mirrors
 *    the Art. 27(1) trigger (deployer of an eligible Annex III high-risk system,
 *    not prohibited),
 *  - `FRIA_FIELDS`: the six Art. 27(1)(a-f) capture fields that drive the form,
 *  - slice helpers that read the persisted `aiact` classification.
 *
 * Kept side-effect-free so it is unit-testable and importable from both the
 * Step-5 renderer and tests. The statutory sets mirror the private copies in
 * data/eu-ai-act/questions.js (R5); a unit test pins them to the Annex III
 * catalogue so the two cannot drift silently.
 */

import { isSectionBOnlyHighRisk } from '@riskfant/domain-core/eu-ai-act';
import {
  highRiskAnnexIIIAreas,
  isArt63ExceptionFullyDocumented,
  resolveClassificationContext,
  resolveEntityRoles,
  resolveEntityRolesFromSlice,
} from './classification-context.js';

/** Obligation id used by the Step-5 catalog (data/eu-ai-act/obligations.js). */
export const FRIA_OBLIGATION_ID = 'fundamentalRightsImpactAssessment';

/**
 * Annex III areas that can trigger a FRIA for a public-law body or a private
 * provider of public services (Art. 27(1), excluding Annex III point 2).
 */
export const FRIA_ELIGIBLE_ANNEX_III_AREAS = Object.freeze([
  'biometrics',
  'education',
  'employment',
  'essentialServices',
  'essentialPublicServices',
  'essentialCredit',
  'essentialInsurance',
  'emergencyServices',
  'lawEnforcement',
  'migration',
  'justice',
]);

/** Annex III point 5(b): creditworthiness / credit scoring of natural persons. */
export const ANNEX_III_POINT_5B_CREDIT = Object.freeze(['essentialCredit']);

/** Annex III point 5(c): life or health insurance risk assessment / pricing. */
export const ANNEX_III_POINT_5C_INSURANCE = Object.freeze(['essentialInsurance']);

const ELIGIBLE = new Set(FRIA_ELIGIBLE_ANNEX_III_AREAS);
const CREDIT = new Set(ANNEX_III_POINT_5B_CREDIT);
const INSURANCE = new Set(ANNEX_III_POINT_5C_INSURANCE);

/** R5 self-declaration values (mirrors questions.js R5 options). */
export const FRIA_TRIGGER_VALUES = Object.freeze([
  'publicBodyOrService',
  'annexIII5bCredit',
  'annexIII5cInsurance',
]);

/**
 * The six Art. 27(1)(a-f) capture fields. `article` and `fallback` mirror the
 * FRIA obligation requirements in data/eu-ai-act/obligations.js; `labelKey` /
 * `hintKey` resolve DE/EN copy via the i18n layer.
 */
export const FRIA_FIELDS = Object.freeze([
  {
    id: 'processes',
    letter: 'a',
    article: 'Art. 27(1)(a)',
    labelKey: 'fria.field.processes.label',
    hintKey: 'fria.field.processes.hint',
    fallback: "Describe the deployer's processes in which the system will be used",
  },
  {
    id: 'period',
    letter: 'b',
    article: 'Art. 27(1)(b)',
    labelKey: 'fria.field.period.label',
    hintKey: 'fria.field.period.hint',
    fallback: 'Describe the period and frequency of intended use',
  },
  {
    id: 'affectedGroups',
    letter: 'c',
    article: 'Art. 27(1)(c)',
    labelKey: 'fria.field.affectedGroups.label',
    hintKey: 'fria.field.affectedGroups.hint',
    fallback: 'Identify categories of natural persons and groups likely to be affected',
  },
  {
    id: 'harms',
    letter: 'd',
    article: 'Art. 27(1)(d)',
    labelKey: 'fria.field.harms.label',
    hintKey: 'fria.field.harms.hint',
    fallback: 'Describe specific risks of harm to identified groups',
  },
  {
    id: 'oversight',
    letter: 'e',
    article: 'Art. 27(1)(e)',
    labelKey: 'fria.field.oversight.label',
    hintKey: 'fria.field.oversight.hint',
    fallback: 'Describe human oversight measures and grievance redress mechanisms',
  },
  {
    id: 'mitigation',
    letter: 'f',
    article: 'Art. 27(1)(f)',
    labelKey: 'fria.field.mitigation.label',
    hintKey: 'fria.field.mitigation.hint',
    fallback: 'Describe measures if risks materialise and the internal governance arrangements',
  },
]);

/** Stable ordered list of FRIA field ids (used by the state slice + exports). */
export const FRIA_FIELD_IDS = Object.freeze(FRIA_FIELDS.map((f) => f.id));

/**
 * Stable machine-readable contract for the Art. 27(4) FRIA/DPIA linkage.
 *
 * `dataProtectionImpactAssessment` deliberately records references rather than
 * copying a DPIA into the FRIA slice. This keeps the two assessments separately
 * auditable while making overlaps and residual gaps explicit.
 */
export const FRIA_DPIA_LINK_SCHEMA_VERSION = 'eu-ai-act-fria-dpia-link/v1';

export const FRIA_DPIA_GAP_STATUSES = Object.freeze([
  'covered',
  'partial',
  'gap',
  'not-applicable',
  'not-assessed',
]);

export const FRIA_DPIA_LINK_LIMITS = Object.freeze({
  sectionReferences: 100,
  gapMappings: 250,
  evidenceRefsPerEntry: 100,
  textLength: 20000,
  identifierLength: 256,
  uriLength: 4096,
});

const FRIA_DPIA_GAP_STATUS_SET = new Set(FRIA_DPIA_GAP_STATUSES);

function boundedString(value, maxLength, { trim = true } = {}) {
  if (typeof value !== 'string') return '';
  const text = trim ? value.trim() : value;
  return text.slice(0, maxLength);
}

function boundedIdentifier(value) {
  return boundedString(value, FRIA_DPIA_LINK_LIMITS.identifierLength);
}

function boundedText(value) {
  return boundedString(value, FRIA_DPIA_LINK_LIMITS.textLength, { trim: false });
}

function boundedUri(value) {
  const raw = boundedString(value, FRIA_DPIA_LINK_LIMITS.uriLength);
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.username || parsed.password) return '';
    if (parsed.protocol === 'https:' && parsed.hostname) return raw;
    if (parsed.protocol === 'urn:' && parsed.pathname) return raw;
  } catch {
    // Invalid and relative references are not safe portable export links.
  }
  return '';
}

function boundedIsoDate(value) {
  const raw = boundedIdentifier(value);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? raw
    : '';
}

function uniqueBoundedStrings(value, limit = FRIA_DPIA_LINK_LIMITS.evidenceRefsPerEntry) {
  const values = Array.isArray(value) ? value : value == null || value === '' ? [] : [value];
  return [...new Set(values.map(boundedIdentifier).filter(Boolean))].slice(0, limit);
}

function normalizeFriaFieldIds(value) {
  const allowed = new Set(FRIA_FIELD_IDS);
  return uniqueBoundedStrings(value).filter((id) => allowed.has(id));
}

function normalizeDpiaSectionReference(reference, index, defaultDocumentId) {
  if (!reference || typeof reference !== 'object' || Array.isArray(reference)) return null;
  const sectionId = boundedIdentifier(
    reference.sectionId ?? reference.section ?? reference.anchor ?? reference.clause,
  );
  const explicitId = boundedIdentifier(reference.id ?? reference.referenceId);
  const id = explicitId || `dpia-section-${String(index + 1).padStart(3, '0')}`;
  const normalized = {
    id,
    documentId: boundedIdentifier(reference.documentId) || defaultDocumentId,
    sectionId,
    title: boundedText(reference.title ?? reference.sectionTitle),
    version: boundedIdentifier(reference.version),
    uri: boundedUri(reference.uri ?? reference.url),
    lastReviewedAt: boundedIsoDate(reference.lastReviewedAt ?? reference.updatedAt),
    friaFieldIds: normalizeFriaFieldIds(
      reference.friaFieldIds ?? reference.friaFields ?? reference.fieldIds,
    ),
    evidenceRefs: uniqueBoundedStrings(reference.evidenceRefs ?? reference.evidence),
  };
  // A root document id on its own does not identify the DPIA passage that is
  // said to cover an Art. 27 field.  Keep only references with a portable,
  // section-specific locator or independently auditable evidence reference.
  // This prevents `{ documentId: 'DPIA-1' }` placeholders from being counted
  // as substantive FRIA/DPIA coverage.
  const hasSectionLocator = Boolean(sectionId || normalized.uri || normalized.evidenceRefs.length);
  return hasSectionLocator ? normalized : null;
}

function normalizeDpiaGapMapping(mapping, validSectionReferenceIds = new Set()) {
  if (!mapping || typeof mapping !== 'object' || Array.isArray(mapping)) return null;
  const friaFieldId = boundedIdentifier(mapping.friaFieldId ?? mapping.fieldId);
  if (!FRIA_FIELD_IDS.includes(friaFieldId)) return null;
  const rawStatus = boundedIdentifier(mapping.status);
  const rawReferenceIds = uniqueBoundedStrings(
    mapping.sectionReferenceIds ?? mapping.referenceIds ?? mapping.referenceId,
  );
  const sectionReferenceIds = rawReferenceIds.filter((id) => validSectionReferenceIds.has(id));
  const requestedStatus = FRIA_DPIA_GAP_STATUS_SET.has(rawStatus) ? rawStatus : 'not-assessed';
  // `covered` and `partial` are evidence assertions.  Fail closed unless at
  // least one reference survived section-level validation above.  Free text,
  // a root document id, or a dangling reference id cannot establish coverage.
  const status =
    ['covered', 'partial'].includes(requestedStatus) && sectionReferenceIds.length === 0
      ? 'not-assessed'
      : requestedStatus;
  return {
    friaFieldId,
    sectionReferenceIds,
    status,
    gap: boundedText(mapping.gap ?? mapping.gapDescription),
    action: boundedText(mapping.action ?? mapping.remediation),
    owner: boundedText(mapping.owner),
    dueDate: boundedIsoDate(mapping.dueDate),
    evidenceRefs: uniqueBoundedStrings(mapping.evidenceRefs ?? mapping.evidence),
  };
}

/**
 * Normalize the optional structured DPIA/DSFA reference and gap map.
 * Alias field names (`dpia`, `dsfa`, `dpiaReferences`, `gapMapping`) are accepted
 * at the read boundary; exports always emit the canonical v1 shape.
 */
export function normalizeFriaDpiaLink(raw = {}) {
  const root = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const source =
    root.dataProtectionImpactAssessment &&
    typeof root.dataProtectionImpactAssessment === 'object' &&
    !Array.isArray(root.dataProtectionImpactAssessment)
      ? root.dataProtectionImpactAssessment
      : root.dpia && typeof root.dpia === 'object' && !Array.isArray(root.dpia)
        ? root.dpia
        : root.dsfa && typeof root.dsfa === 'object' && !Array.isArray(root.dsfa)
          ? root.dsfa
          : {};
  const documentId = boundedIdentifier(source.documentId ?? root.dpiaDocumentId);
  const rawReferences =
    source.sectionReferences ??
    source.references ??
    root.dpiaReferences ??
    root.dsfaReferences ??
    [];
  const sectionReferences = [];
  const sectionReferenceIds = new Set();
  (Array.isArray(rawReferences) ? rawReferences : [])
    .slice(0, FRIA_DPIA_LINK_LIMITS.sectionReferences)
    .forEach((reference, index) => {
      const normalized = normalizeDpiaSectionReference(reference, index, documentId);
      if (!normalized || sectionReferenceIds.has(normalized.id)) return;
      sectionReferenceIds.add(normalized.id);
      sectionReferences.push(normalized);
    });
  const rawMappings =
    source.gapMappings ?? source.gapMapping ?? root.gapMappings ?? root.gapMapping ?? [];
  const gapMappings = (Array.isArray(rawMappings) ? rawMappings : [])
    .slice(0, FRIA_DPIA_LINK_LIMITS.gapMappings)
    .map((mapping) => normalizeDpiaGapMapping(mapping, sectionReferenceIds))
    .filter(Boolean);

  return {
    schemaVersion: FRIA_DPIA_LINK_SCHEMA_VERSION,
    documentId,
    title: boundedText(source.title ?? root.dpiaTitle),
    version: boundedIdentifier(source.version ?? root.dpiaVersion),
    uri: boundedUri(source.uri ?? source.url ?? root.dpiaUri),
    lastReviewedAt: boundedIsoDate(source.lastReviewedAt ?? source.updatedAt),
    sectionReferences,
    gapMappings,
  };
}

function selectedValues(answer) {
  return Array.isArray(answer) ? answer.filter((value) => value !== 'none') : [];
}

// Art. 27 covers high-risk systems under Art. 6(2) only, not those under Art. 6(1).
function selectedAnnexIIIAreas(classification) {
  return highRiskAnnexIIIAreas(classification ?? {});
}

/** True when any selected Annex III area is FRIA-eligible (public-body path). */
export function hasPublicBodyFriaAnnexIIIContext(classification) {
  return selectedAnnexIIIAreas(classification).some((area) => ELIGIBLE.has(area));
}

/** True when a selected Annex III area is point 5(b) creditworthiness/scoring. */
export function hasAnnexIII5bCreditContext(classification) {
  return selectedAnnexIIIAreas(classification).some((area) => CREDIT.has(area));
}

/** True when a selected Annex III area is point 5(c) insurance risk/pricing. */
export function hasAnnexIII5cInsuranceContext(classification) {
  return selectedAnnexIIIAreas(classification).some((area) => INSURANCE.has(area));
}

/**
 * Deployer status within the meaning of Art. 27(1) in conjunction with
 * Art. 3(4): the organisation uses the AI system under its own authority. The
 * status follows from the cumulative role facts (a provider that additionally
 * deploys its own system holds the deployer role via
 * `assessmentFacts.entityRoles` / the exported `entityRoles`), not from the
 * primary E1 choice alone; E1 remains the fallback for stored states without
 * role facts. Reads the same `resolveEntityRoles()` the obligations catalogue
 * uses for `deployerHighRisk`, including its personal non-professional-use
 * exclusion (Art. 2(10), Art. 3(4)), so both can never diverge.
 *
 * @param {object} classification - see resolveFriaApplicability()
 * @returns {boolean}
 */
export function isFriaDeployer(classification = {}) {
  const roles = resolveEntityRoles(classification);
  const personalUse =
    Array.isArray(classification.exclusions) && classification.exclusions.includes('personalUse');
  return roles.includes('deployer') && !personalUse;
}

/**
 * Pure FRIA applicability predicate (Art. 27(1)).
 *
 * Two independent trigger families:
 *  - Annex III 5(b) creditworthiness/credit-scoring and 5(c) life/health
 *    insurance risk assessment/pricing apply BY OPERATION OF LAW to every
 *    deployer of such a system - fact-based and independent of the R5
 *    self-declaration. An explicit "none" cannot opt out of a statutory duty
 *    (Art. 27(1); Annex III, 5(b)/(c) apply objectively, unlike the
 *    public-body path below). Naming 5(b) or 5(c) in R5 establishes the fact as
 *    well when the Annex III answer (HR4) does not contain the area.
 *  - the public-law-body/private-public-service-provider path requires an
 *    EXPLICIT R5 self-declaration of `publicBodyOrService`. The classification
 *    facts alone (an eligible Annex III area) carry no information about the
 *    deployer's public-law/public-service status, so this path must never be
 *    inferred purely from facts.
 *
 * `pending` signals a fourth, display-only state: the deployer runs an
 * eligible Annex III system but R5 has not been answered yet (the key is
 * absent from `answers`, or - equally unanswered - present but an empty
 * array; both are real, reachable states via partial autosave restore or
 * JSON/bulk import of an assessment that pre-dates R5 or carries a corrupted
 * R5 value). Callers
 * should show a descriptive "confirm R5" hint instead of asserting FRIA is
 * required or ruling it out. `pending` is always false once a 5(b)/(c) fact
 * alone already makes the assessment applicable, and false once R5 has been
 * answered (including with only "none").
 *
 * @param {object} classification - { answers:{E1,R5}, highRisk, prohibited, annexIII,
 *   entityRoles?, assessmentFacts?, exclusions?, productLawContext?,
 *   annexISectionBLimited?, highRiskBasis? } (flowchart engine state or the
 *   output of sliceToClassification())
 * @returns {{ applicable:boolean, base:boolean, pending:boolean, triggers:{publicBodyOrService:boolean, annexIII5bCredit:boolean, annexIII5cInsurance:boolean} }}
 */
export function resolveFriaApplicability(classification = {}) {
  const answers = classification.answers ?? {};
  const isDeployer = isFriaDeployer(classification);
  const highRisk = classification.highRisk === true;
  const prohibited = classification.prohibited === true;
  const base = isDeployer && highRisk && !prohibited;

  // Answered = a defined, non-empty value was persisted for R5, whether the
  // normal multi-select array shape or (defensively) a stray scalar from a
  // malformed/foreign import that bypassed normalizeMultiSelection() in
  // core/eu-ai-act-runtime.js. Anything else (absent/null/'') is unanswered.
  const rawR5 = answers.R5;
  const r5Answered = Array.isArray(rawR5) ? rawR5.length > 0 : rawR5 != null && rawR5 !== '';
  const declared = new Set(
    r5Answered ? selectedValues(Array.isArray(rawR5) ? rawR5 : [rawR5]) : [],
  );
  const eligiblePublicBodyArea = hasPublicBodyFriaAnnexIIIContext(classification);
  // Art. 27 covers high-risk systems under Art. 6(2): a declaration in R5 does not outweigh a
  // documented Art. 6(3) exception or the limited scope of Annex I, Section B (Art. 2(2)).
  const exempted = isArt63ExceptionFullyDocumented(answers.HR5) ? selectedValues(answers.HR4) : [];
  const declares = (trigger, areas) =>
    base &&
    !isSectionBOnlyHighRisk(classification) &&
    declared.has(trigger) &&
    !exempted.some((area) => areas.has(area));

  const triggers = {
    publicBodyOrService:
      base && eligiblePublicBodyArea && r5Answered && declared.has('publicBodyOrService'),
    annexIII5bCredit:
      (base && hasAnnexIII5bCreditContext(classification)) ||
      declares('annexIII5bCredit', CREDIT),
    annexIII5cInsurance:
      (base && hasAnnexIII5cInsuranceContext(classification)) ||
      declares('annexIII5cInsurance', INSURANCE),
  };

  const applicable =
    triggers.publicBodyOrService || triggers.annexIII5bCredit || triggers.annexIII5cInsurance;

  const pending = base && !applicable && eligiblePublicBodyArea && !r5Answered;

  return { applicable, base, pending, triggers, eligibleArea: eligiblePublicBodyArea };
}

/**
 * Map a persisted `aiact` state slice to a resolver classification input.
 *
 * Thin adapter over the canonical `resolveClassificationContext()` resolver
 * (data/eu-ai-act/classification-context.js - its file-level contract explains
 * why Annex III areas come from `answers.HR4` and never from a slice's
 * `annexIII` field), kept for this module's existing
 * `{ answers, highRisk, prohibited, annexIII }` shape.
 * Carries the cumulative `entityRoles` and the `exclusions` so the deployer
 * gate sees the same role facts as the obligations catalogue, and the high-risk
 * basis that separates Annex I, Section B from Art. 6(2).
 * @param {object} aiactSlice
 * @returns {{ answers:object, highRisk:boolean, prohibited:boolean, annexIII:string[], transparencyFunctions:string[], entityRoles:string[], exclusions:string[], productLawContext:object, annexISectionBLimited:boolean, highRiskBasis:string[] }}
 */
export function sliceToClassification(aiactSlice = {}) {
  const ctx = resolveClassificationContext(aiactSlice);
  const { entityRoles, exclusions } = resolveEntityRolesFromSlice(aiactSlice);
  const flowchart = aiactSlice?.flowchart ?? {};
  return {
    answers: ctx.answers,
    highRisk: ctx.highRisk,
    prohibited: ctx.prohibited,
    annexIII: ctx.annexIIIAreas,
    transparencyFunctions:
      aiactSlice?.transparencyFunctions ?? aiactSlice?.flowchart?.transparencyFunctions ?? [],
    entityRoles,
    exclusions,
    productLawContext: ctx.productLawContext,
    annexISectionBLimited:
      aiactSlice?.annexISectionBLimited ?? flowchart.annexISectionBLimited ?? false,
    highRiskBasis: aiactSlice?.highRiskBasis ?? flowchart.highRiskBasis ?? [],
  };
}

/**
 * Resolve FRIA applicability from a persisted `aiact` state slice.
 * Obligation-first: once the flowchart engine has answered R5 and computed the
 * obligation (via this same `resolveFriaApplicability`), that is authoritative
 * and `pending` is always false. Otherwise recompute from facts - the path a
 * slice takes when R5 has not been reached yet (partial autosave restore,
 * external JSON import without R5).
 * @param {object} aiactSlice - getState('aiact')
 * @returns {{ applicable:boolean, pending:boolean }}
 */
export function resolveFriaApplicabilityFromSlice(aiactSlice = {}) {
  const obligations = Array.isArray(aiactSlice.obligations) ? aiactSlice.obligations : [];
  if (obligations.includes(FRIA_OBLIGATION_ID)) {
    return { applicable: true, pending: false };
  }
  const { applicable, pending } = resolveFriaApplicability(sliceToClassification(aiactSlice));
  return { applicable, pending };
}

/**
 * Whether FRIA applies for the current assessment, read from the `aiact` slice.
 * Boolean convenience wrapper around `resolveFriaApplicabilityFromSlice()` for
 * callers that only need the applicability gate, not the `pending` state.
 * @param {object} aiactSlice - getState('aiact')
 * @returns {boolean}
 */
export function friaApplicableFromSlice(aiactSlice = {}) {
  return resolveFriaApplicabilityFromSlice(aiactSlice).applicable;
}

/**
 * Normalize a raw `fria` state slice to `{ fields:{...}, updatedAt,
 * dsfaComplement, dataProtectionImpactAssessment }` with all six field ids present. Non-string values are
 * coerced to empty strings. `dsfaComplement` records the Art. 27(4) relationship
 * (the FRIA may cross-reference or include relevant parts of a required DSFA);
 * see also renderFriaBridgeNote (Step 6).
 * @param {object} raw
 * @returns {{ fields: Record<string,string>, updatedAt: string|null, dsfaComplement: boolean, dataProtectionImpactAssessment: object }}
 */
export function normalizeFriaSlice(raw = {}) {
  const candidate =
    raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw.fields ?? raw) : {};
  const source =
    candidate && typeof candidate === 'object' && !Array.isArray(candidate) ? candidate : {};
  const fields = {};
  for (const id of FRIA_FIELD_IDS) {
    const value = source[id];
    fields[id] = typeof value === 'string' ? value : '';
  }
  const updatedAt = typeof raw?.updatedAt === 'string' ? raw.updatedAt : null;
  const dsfaComplement = raw?.dsfaComplement === true;
  const dataProtectionImpactAssessment = normalizeFriaDpiaLink(raw);
  return { fields, updatedAt, dsfaComplement, dataProtectionImpactAssessment };
}

/** True when at least one FRIA field or a structured DPIA/DSFA linkage carries content. */
export function friaHasContent(raw = {}) {
  const { fields, dataProtectionImpactAssessment: dpia } = normalizeFriaSlice(raw);
  return (
    FRIA_FIELD_IDS.some((id) => fields[id].trim().length > 0) ||
    Boolean(dpia.documentId || dpia.title || dpia.version || dpia.uri || dpia.lastReviewedAt) ||
    dpia.sectionReferences.length > 0 ||
    dpia.gapMappings.length > 0
  );
}

/**
 * Build a pure, framework-agnostic FRIA report section from the `fria` slice.
 *
 * Returns the six Art. 27(1)(a-f) elements in statutory order with their i18n
 * label/hint keys, article reference and captured value, plus the Art. 27(4)
 * `dsfaComplement` flag, a `hasContent` convenience, and the resolved
 * `applicable`/`stale` state so every exporter (DOCX, PDF, XLSX, deployer
 * dossier) shares one derivation instead of re-implementing
 * `!applicable && hasContent` independently. Kept renderer-agnostic (no
 * jsPDF / docx-lite import): each exporter resolves `labelKey`/`hintKey` via
 * its own locale layer and lays the fields out with its own primitives.
 *
 * `stale` mirrors the Step-5 UI's "content retained" state: the export
 * should still show the section (never hard-delete captured content from an
 * export any more than Step 5 does), but mark it as no longer required under
 * the current classification. A caller wanting "no section at all" gates on
 * `applicable || hasContent` being false (empty FRIA - not
 * applicable, no content - must never produce an empty section).
 *
 * @param {object} friaSlice - getState('fria')
 * @param {object} [aiactSlice] - getState('aiact'); omitted/`{}` resolves
 *   `applicable` to false (so `stale` collapses to `hasContent`) - existing
 *   callers that only pass `friaSlice` keep working, they just don't get the
 *   applicable/stale distinction until they also pass the aiact slice.
 * @returns {{ applicable:boolean, stale:boolean, dsfaComplement: boolean, hasContent: boolean, fields: Array<{id:string, letter:string, article:string, labelKey:string, hintKey:string, fallback:string, value:string}> }}
 */
export function buildFriaReportSection(friaSlice = {}, aiactSlice = {}) {
  const { fields, dsfaComplement, dataProtectionImpactAssessment } = normalizeFriaSlice(friaSlice);
  const hasContent = friaHasContent(friaSlice);
  const applicable = friaApplicableFromSlice(aiactSlice);
  return {
    applicable,
    stale: !applicable && hasContent,
    dsfaComplement,
    hasContent,
    dataProtectionImpactAssessment,
    dpiaSectionReferences: dataProtectionImpactAssessment.sectionReferences,
    dpiaGapMappings: dataProtectionImpactAssessment.gapMappings,
    fields: FRIA_FIELDS.map((field) => ({
      id: field.id,
      letter: field.letter,
      article: field.article,
      labelKey: field.labelKey,
      hintKey: field.hintKey,
      fallback: field.fallback,
      value: fields[field.id],
    })),
  };
}
