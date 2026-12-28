/**
 * @file Public-safe JSON disclosure projection.
 *
 * The application keeps richer canonical state for editing, recovery and
 * internal review. JSON artifacts of a report (evidence bundle) deliberately
 * expose a smaller contract that the application can still read back:
 *   - measures with their links, effectiveness review and catalogue control, but
 *     without comments, history and ticket reference;
 *   - the id of a portfolio profile control only when the caller verified it;
 *   - official threat references as framework/version/identifier only;
 *   - no unresolved/custom mapping strings;
 *   - no assessment evidence register, no backup points of the GDPR Check.
 * `generator.omitted` names what was left out; the import tells the user.
 *
 * Every helper returns a new value. Callers may therefore project an export
 * without mutating the live store or a portfolio snapshot. Files the
 * application reads back (project file, full export, assessment package,
 * working file, portfolio export) stay complete and never use this contract;
 * `projectHandoverJson` only replaces the catalogue copy of a package.
 */

import { isValidCustomizationControlId } from '../controls/customization-identifiers.js';
import { normalizeMeasure } from '../measures/measure-model.js';
import { projectMeasureItemForExport } from './measure-public-projection.js';
import { buildThreatReferenceEvidenceRows } from './reference-evidence-view.js';
import { catalogTextOfKey } from '../data/threats/catalog-texts.js';

const CATALOG_TOP_LEVEL_KEYS = Object.freeze([
  'schemaVersion',
  'catalogId',
  'name',
  'description',
  'version',
  'updatedAt',
  'locale',
  'license',
  'standards',
  'counts',
]);

const CATALOG_THREAT_KEYS = Object.freeze([
  'id',
  'number',
  'externalId',
  'nameKey',
  'name',
  'phaseId',
  'phase',
  'phaseLabel',
  'riskType',
  'riskTypeLabel',
  'type',
  'descKey',
  'description',
  'desc',
  'groupId',
  'summaryKey',
  'descriptionKey',
  'impactKey',
  'exampleKey',
  'assessmentNoteKey',
  // Both languages of the texts of an own catalogue.
  'texts',
  'applicability',
]);

const CATALOG_MITIGATION_KEYS = Object.freeze(['id', 'labelKey', 'label', 'texts']);
// Content of the catalogue file (exportable catalogue): what an own catalogue is built from.
const EDITABLE_THREAT_KEYS = Object.freeze([
  'lifecycle',
  'cause',
  'systemContexts',
  'mappings',
  'mappingApplicability',
  'relations',
  'incidentEvidence',
  'harm',
]);
const EDITABLE_THREAT_TEXTS = Object.freeze([
  ['name', 'nameKey'],
  ['summary', 'summaryKey'],
  ['description', 'descriptionKey', 'descKey'],
  ['impact', 'impactKey'],
  ['example', 'exampleKey'],
  ['assessmentNote', 'assessmentNoteKey'],
]);
const EDITABLE_MITIGATION_KEYS = Object.freeze([
  'id',
  'labelKey',
  'type',
  'evidenceType',
  'ownerRole',
  'maturityLevel',
]);
const CATALOG_STANDARD_KEYS = Object.freeze([
  'owaspLlmTop10',
  'owaspAsiTop10',
  'mitreAtlas',
  'nist',
  'bsi',
  'biml',
  'euAiAct',
  'gdpr',
  'isoMappings',
  'cosai',
  'owaspAiExchange',
  'mitAiRisk',
  'etsi',
  'gpaiCop',
  'dora',
  'iasr',
  'enisa',
]);
const CATALOG_APPLICABILITY_KEYS = Object.freeze([
  'version',
  'decision',
  'decisionSource',
  'profileIds',
  'reason',
  'manualOverride',
]);
const CUSTOM_THREAT_KEYS = Object.freeze([
  'id',
  'number',
  'externalId',
  'nameKey',
  'name',
  'phaseId',
  'phase',
  'phaseLabel',
  'riskType',
  'riskTypeLabel',
  'type',
  'descKey',
  'description',
  'desc',
  'groupId',
  'summaryKey',
  'descriptionKey',
  'impactKey',
  'exampleKey',
  'mit',
  'custom',
]);
const THREAT_ASSESSMENT_KEYS = Object.freeze([
  'relevant',
  's',
  'brutto',
  'netto',
  'begruendung',
  'neinBegruendung',
  'inherent',
  'residual',
  'justification',
  'nonRelevanceJustification',
  'massnahmen',
  'modelValues',
  'assessmentState',
]);
// Status keys of the derived evaluation rows (assessment package format 0.5).
// They carry no disclosure-relevant content, only the derived status.
const THREAT_EVALUATION_KEYS = Object.freeze([
  'id',
  'number',
  'stateKey',
  'source',
  'relevant',
  'evaluated',
  'decided',
  'inherentStatus',
  'residualStatus',
  'protectionLevel',
  'inherent',
  'residual',
  'justification',
  'nonRelevanceJustification',
  'threatProfileDecision',
  'assessmentState',
]);
// Exact key set of the threat-assessment-state.v1 block. The projection copies
// the block structurally (no foreign keys can ride along) and never alters it:
// the seal still has to match the projected values, otherwise the importer
// reads the scoring axes of the entry as unassessed.
const ASSESSMENT_STATE_BLOCK_KEYS = Object.freeze(['v', 'inherent', 'residual', 'seal']);
const ASSESSMENT_STATE_PANEL_KEYS = Object.freeze(['origin']);
const PLANNED_MEASURE_KEYS = Object.freeze(['source', 'text', 'status', 'owner', 'dueDate']);
const MEASURE_WORKFLOW_KEYS = Object.freeze([
  'id',
  'name',
  'title',
  'description',
  'text',
  'status',
  'verantwortlich',
  'owner',
  'faellig',
  'fällig',
  'dueDate',
  'priority',
]);

// Internal state that no report carries: raw reference evidence, measure reporting input and the
// restore points of the GDPR Check.
const PRIVATE_KEYS = new Set(['measureReporting', 'referenceEvidence', 'restorePoints']);

// Fields of a register measure that stay internal, and every part a file can name as left out.
const INTERNAL_MEASURE_FIELDS = Object.freeze(['comments', 'history', 'external']);
const INTERNAL_PARTS = Object.freeze([
  ...INTERNAL_MEASURE_FIELDS.map((field) => `measures.${field}`),
  'gdpr.restorePoints',
]);
const OMITTED_PARTS = Object.freeze([
  ...INTERNAL_PARTS,
  'customThreats.references',
  'threatCatalog.details',
]);
// Entries of an own threat that the interface asks for and the projection drops.
const CUSTOM_THREAT_REFERENCES = Object.freeze(['owasp', 'mitre', 'nist', 'eu_ai_act']);

function isObject(value) {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function cloneValue(value) {
  if (Array.isArray(value)) return value.map(cloneValue);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneValue(item)]));
}

function copyAllowListed(source, keys) {
  const input = isObject(source) ? source : {};
  const output = {};
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(input, key)) output[key] = cloneValue(input[key]);
  }
  return output;
}

function isCatalog(value) {
  return isObject(value) && Array.isArray(value.threats);
}

function isCatalogThreatArray(value) {
  return (
    Array.isArray(value) &&
    value.some(
      (item) =>
        isObject(item) && (Array.isArray(item.recommendedMitigations) || isObject(item.mappings)),
    )
  );
}

function projectCatalogMitigation(value) {
  return copyAllowListed(value, CATALOG_MITIGATION_KEYS);
}

/**
 * Control id a file may carry, '' otherwise. Ids of the threat catalogue are public. The id of a
 * portfolio profile control needs an exact Set of verified ids; no boolean escape hatch exists, so
 * callers cannot accidentally disclose every internal control link.
 */
function disclosableControlId(value, verifiedIds) {
  const controlId = typeof value === 'string' ? value.trim() : '';
  if (!isValidCustomizationControlId(controlId)) return controlId;
  return verifiedIds instanceof Set && verifiedIds.has(controlId) ? controlId : '';
}

/** Keep a planned measure's user-facing workflow fields and its control (disclosableControlId). */
export function projectPlannedMeasureForCustomer(value, options = {}) {
  const projected = copyAllowListed(value, PLANNED_MEASURE_KEYS);
  const controlId = disclosableControlId(value?.controlId, options.plannedControlIds);
  if (controlId) projected.controlId = controlId;
  return projected;
}

/** Keep the workflow fields of a measure-tracker entry (MEASURE_WORKFLOW_KEYS) and its threats. */
export function projectMeasureForCustomer(value) {
  const projected = copyAllowListed(value, MEASURE_WORKFLOW_KEYS);
  if (Array.isArray(value?.threats)) projected.threats = value.threats.map(Number).filter(Boolean);
  return projected;
}

function projectCatalogThreat(threat, options = {}) {
  const source = isObject(threat) ? threat : {};
  const projected = copyAllowListed(source, CATALOG_THREAT_KEYS);
  if (isObject(source.applicability?.threatProfileState)) {
    projected.applicability = {
      threatProfileState: copyAllowListed(
        source.applicability.threatProfileState,
        CATALOG_APPLICABILITY_KEYS,
      ),
    };
  } else {
    delete projected.applicability;
  }
  projected.recommendedMitigations = (
    Array.isArray(source.recommendedMitigations) ? source.recommendedMitigations : []
  ).map(projectCatalogMitigation);

  const frameworkReferences = buildThreatReferenceEvidenceRows(source, {
    language: options.language,
  });
  if (frameworkReferences.length) projected.frameworkReferences = frameworkReferences;
  return projected;
}

/**
 * Project a catalogue for JSON hand-off. Raw mapping strings, review metadata
 * and source locations are replaced by exact official three-field rows.
 */
export function projectCustomerCatalog(catalog, options = {}) {
  if (Array.isArray(catalog)) {
    return catalog.map((threat) => projectCatalogThreat(threat, options));
  }
  const source = isObject(catalog) ? catalog : {};
  const projected = copyAllowListed(source, CATALOG_TOP_LEVEL_KEYS);
  if (isObject(source.standards)) {
    projected.standards = copyAllowListed(source.standards, CATALOG_STANDARD_KEYS);
  }
  projected.threats = (Array.isArray(source.threats) ? source.threats : []).map((threat) =>
    projectCatalogThreat(threat, options),
  );
  if (isObject(projected.counts)) {
    projected.counts.mappings = projected.threats.reduce(
      (total, threat) =>
        total + (Array.isArray(threat.frameworkReferences) ? threat.frameworkReferences.length : 0),
      0,
    );
  }
  return projected;
}

/**
 * The active catalogue as a file to edit and import again: every text in both languages next to its
 * key, the measures with their classification, the references, relations and profile attributes.
 */
export function projectEditableCatalog(catalog) {
  const source = isObject(catalog) ? catalog : {};
  const projected = copyAllowListed(source, CATALOG_TOP_LEVEL_KEYS);
  if (isObject(source.standards)) {
    projected.standards = copyAllowListed(source.standards, CATALOG_STANDARD_KEYS);
  }
  const textOf = (item, name, keys) =>
    keys.map((key) => catalogTextOfKey(item[key])).find(Boolean) || item[name] || undefined;
  projected.threats = (Array.isArray(source.threats) ? source.threats : []).map((threat) => {
    const out = copyAllowListed(threat, [
      'id',
      'number',
      'externalId',
      'phaseId',
      'riskType',
      'groupId',
    ]);
    for (const [name, ...keys] of EDITABLE_THREAT_TEXTS) {
      const text = textOf(threat, name, keys);
      if (text) out[name] = text;
      for (const key of keys) if (threat[key]) out[key] = threat[key];
    }
    out.recommendedMitigations = (
      Array.isArray(threat.recommendedMitigations) ? threat.recommendedMitigations : []
    ).map((mitigation) => ({
      ...copyAllowListed(mitigation, EDITABLE_MITIGATION_KEYS),
      label: textOf(mitigation, 'label', ['labelKey']),
    }));
    return { ...out, ...copyAllowListed(threat, EDITABLE_THREAT_KEYS) };
  });
  return projected;
}

function projectCustomThreat(value) {
  const source = isObject(value) ? value : {};
  const projected = copyAllowListed(source, CUSTOM_THREAT_KEYS);
  if (Array.isArray(source.recommendedMitigations)) {
    projected.recommendedMitigations = source.recommendedMitigations.map(projectCatalogMitigation);
  }
  return projected;
}

function projectAssessmentStatePanel(value) {
  return copyAllowListed(value, ASSESSMENT_STATE_PANEL_KEYS);
}

function projectAssessmentStateBlock(value) {
  const projected = copyAllowListed(value, ASSESSMENT_STATE_BLOCK_KEYS);
  for (const panel of ['inherent', 'residual']) {
    if (isObject(value[panel])) projected[panel] = projectAssessmentStatePanel(value[panel]);
  }
  return projected;
}

// A block that is not an object is dropped, never passed through: the
// importer reads an entry without a block as unassessed.
function projectAssessmentStateInto(projected, source) {
  if (!Object.prototype.hasOwnProperty.call(projected, 'assessmentState')) return;
  if (isObject(source.assessmentState)) {
    projected.assessmentState = projectAssessmentStateBlock(source.assessmentState);
  } else {
    delete projected.assessmentState;
  }
}

function projectThreatAssessment(value, options = {}) {
  const source = isObject(value) ? value : {};
  const projected = copyAllowListed(source, THREAT_ASSESSMENT_KEYS);
  projectAssessmentStateInto(projected, source);
  for (const key of ['plannedItems', 'plannedMitigations', 'mitigations']) {
    if (Object.prototype.hasOwnProperty.call(source, key)) {
      projected[key] = (Array.isArray(source[key]) ? source[key] : []).map((item) =>
        projectPlannedMeasureForCustomer(item, options),
      );
    }
  }
  return projected;
}

function projectAssessmentMap(value, options = {}) {
  if (!isObject(value)) return {};
  return Object.fromEntries(
    Object.entries(value).map(([key, assessment]) => [
      key,
      projectThreatAssessment(assessment, options),
    ]),
  );
}

function projectThreatEvaluation(value, options = {}) {
  const source = isObject(value) ? value : {};
  const projected = copyAllowListed(source, THREAT_EVALUATION_KEYS);
  projectAssessmentStateInto(projected, source);
  projected.plannedMitigations = (
    Array.isArray(source.plannedMitigations) ? source.plannedMitigations : []
  ).map((item) => projectPlannedMeasureForCustomer(item, options));
  if (isObject(source.rawCanonical)) {
    projected.rawCanonical = projectThreatAssessment(source.rawCanonical, options);
  }
  return projected;
}

function projectMeasureContainer(value, options = {}) {
  const source = isObject(value) ? value : {};
  const moduleShape = String(source.format || '').startsWith('riskfant.module.measures.');
  const keys = moduleShape
    ? [
        'status',
        'format',
        'policyId',
        'policyVersion',
        'asOf',
        'assessmentId',
        'systemId',
        'sourceMode',
        'total',
        'open',
        'overdue',
        'byStatus',
      ]
    : ['schemaVersion', 'idCounter'];
  const projected = copyAllowListed(source, keys);
  projected.items = (Array.isArray(source.items) ? source.items : []).map((item) => {
    // Links and effectiveness review as the register reads them: broken or foreign entries drop out.
    const { links, verification, origin } = normalizeMeasure(item);
    const itemProjection = { ...projectMeasureItemForExport(item), links };
    if (verification) itemProjection.verification = verification;
    const controlId = disclosableControlId(origin.catalogMitigationId, options.measureControlIds);
    if (controlId) {
      itemProjection.origin = {
        ...(itemProjection.origin || { type: origin.type }),
        catalogMitigationId: controlId,
      };
    }
    return itemProjection;
  });
  return projected;
}

function projectActiveCatalogContainer(value) {
  const source = isObject(value) ? value : {};
  const projected = copyAllowListed(source, ['source', 'fallbackUsed', 'meta']);
  projected.catalog = projectCustomerCatalog(source.catalog);
  return projected;
}

function projectMeasureCollection(value) {
  if (Array.isArray(value)) return value.map(projectMeasureForCustomer);
  if (!isObject(value)) return value;
  const projected = {};
  if (Object.prototype.hasOwnProperty.call(value, 'total')) projected.total = value.total;
  projected.items = (Array.isArray(value.items) ? value.items : []).map(
    projectMeasureForCustomer,
  );
  return projected;
}

function projectNode(value, key = '', options = {}) {
  if (key === 'assessments') return projectAssessmentMap(value, options);
  if (key === 'customThreats') {
    return (Array.isArray(value) ? value : []).map(projectCustomThreat);
  }
  if (key === 'evaluations' || key === 'customEvaluations' || key === 'orphanEvaluations') {
    return (Array.isArray(value) ? value : []).map((item) =>
      projectThreatEvaluation(item, options),
    );
  }
  if (key === 'rawCanonical') return projectThreatAssessment(value, options);
  if (key === 'plannedItems' || key === 'plannedMitigations' || key === 'mitigations') {
    return (Array.isArray(value) ? value : []).map((item) =>
      projectPlannedMeasureForCustomer(item, options),
    );
  }
  if (key === 'massnTrack' || key === 'mitigationTracking') {
    return projectMeasureCollection(value);
  }
  if (key === 'measures' && isObject(value)) {
    return projectMeasureContainer(value, options);
  }
  if (key === 'activeCatalog' && isObject(value) && isCatalog(value.catalog)) {
    return projectActiveCatalogContainer(value);
  }
  if (key === 'threatCatalog' || key === 'baseCatalog' || key === 'baselineCatalog') {
    return projectCustomerCatalog(value);
  }
  if (key === 'catalog' && (isCatalog(value) || isCatalogThreatArray(value))) {
    return projectCustomerCatalog(value);
  }
  if (isCatalog(value)) return projectCustomerCatalog(value);
  if (isCatalogThreatArray(value)) return projectCustomerCatalog(value);
  if (Array.isArray(value)) return value.map((item) => projectNode(item, '', options));
  if (!isObject(value)) return value;

  const projected = {};
  for (const [childKey, item] of Object.entries(value)) {
    if (PRIVATE_KEYS.has(childKey)) continue;
    projected[childKey] = projectNode(item, childKey, options);
  }
  return projected;
}

const hasContent = (value) =>
  Array.isArray(value) ? value.length > 0 : isObject(value) && Object.keys(value).length > 0;

/** The parts of `source` the projection leaves out although they hold something. */
function omittedParts(source) {
  const items = Array.isArray(source.measures?.items) ? source.measures.items : [];
  const omitted = INTERNAL_MEASURE_FIELDS.filter((field) =>
    items.some((item) => hasContent(item?.[field])),
  ).map((field) => `measures.${field}`);
  if (hasContent(source.gdpr?.restorePoints)) omitted.push('gdpr.restorePoints');
  const ownThreats = Array.isArray(source.customThreats) ? source.customThreats : [];
  if (ownThreats.some((x) => CUSTOM_THREAT_REFERENCES.some((key) => x?.[key] && x[key] !== 'N/A')))
    omitted.push('customThreats.references');
  if (source.threatCatalog?.threats?.some((x) => hasContent(x?.mappings) || hasContent(x?.relations)))
    omitted.push('threatCatalog.details');
  return omitted;
}

/**
 * What a state file leaves out, [] for a complete one. Evidence packages of version 1.0 name
 * nothing; they are known by measures without links, which a complete file lists even when empty.
 * @param {unknown} value parsed state file
 * @returns {string[]} 'measures.links' and parts of OMITTED_PARTS
 */
export function omittedStateParts(value) {
  const named = value?.generator?.omitted;
  if (Array.isArray(named)) return OMITTED_PARTS.filter((part) => named.includes(part));
  const items = Array.isArray(value?.measures?.items) ? value.measures.items : [];
  const withoutLinks = items.some((item) => isObject(item) && !Object.hasOwn(item, 'links'));
  return withoutLinks ? ['measures.links', ...INTERNAL_PARTS] : [];
}

/**
 * Project one assessment JSON root. The top-level evidence register is
 * excluded; questionnaire answers whose ids happen to contain "nachweis" stay
 * intact because redaction is structural, not substring based. The build stamp
 * names what is missing: readers drop it on import, so it never enters a document.
 */
export function projectCustomerAssessmentJson(value, options = {}) {
  const source = isObject(value) ? value : {};
  const projected = {};
  for (const [key, item] of Object.entries(source)) {
    if (key === 'evidence' || PRIVATE_KEYS.has(key)) continue;
    projected[key] = projectNode(item, key, options);
  }
  projected.generator = { ...projected.generator, omitted: omittedParts(source) };
  return projected;
}

/**
 * Project JSON values embedded in a portfolio compatibility snapshot while
 * preserving non-JSON storage strings verbatim.
 */
export function projectCustomerSnapshot(snapshot, options = {}) {
  const source = isObject(snapshot) ? snapshot : {};
  const projected = {};
  for (const [key, value] of Object.entries(source)) {
    if (options.losslessSnapshotKeys instanceof Set && options.losslessSnapshotKeys.has(key)) {
      projected[key] = cloneValue(value);
      continue;
    }
    if (typeof value !== 'string') {
      projected[key] = cloneValue(value);
      continue;
    }
    try {
      const parsed = JSON.parse(value);
      if (isObject(parsed)) {
        projected[key] = JSON.stringify(projectCustomerAssessmentJson(parsed, options));
      } else if (isCatalogThreatArray(parsed)) {
        projected[key] = JSON.stringify(projectCustomerCatalog(parsed));
      } else {
        projected[key] = value;
      }
    } catch {
      projected[key] = value;
    }
  }
  return projected;
}

/**
 * Assessment package without disclosure reduction: assessments, planned measures and the measures
 * register stay complete. Only catalogue copies are projected to their official fields.
 */
export function projectHandoverJson(value) {
  const visit = (node, key = '') => {
    if (key === 'activeCatalog' && isObject(node) && isCatalog(node.catalog))
      return projectActiveCatalogContainer(node);
    if (Array.isArray(node)) return node.map((item) => visit(item));
    if (!isObject(node)) return node;
    return Object.fromEntries(
      Object.entries(node).map(([childKey, item]) => [childKey, visit(item, childKey)]),
    );
  };
  return visit(value);
}
