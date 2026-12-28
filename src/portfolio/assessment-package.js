/**
 * @file src/portfolio/assessment-package.js
 * @module portfolio/assessment-package
 *
 * Portable assessment package and encrypted vault: export, check and import.
 * The module is loaded dynamically by its callers.
 *
 * The export path intentionally writes nothing back during export. It reads the
 * selected portfolio project and produces a portable package with normalized
 * module payloads, metadata, integrity hash and a compatibility snapshot.
 */

import { scopedOversight, withoutCopiedRelease } from '../oversight/copies.js';
import { VAULT_FILE_EXTENSION, workingFileName } from '../core/project-filename.js';
import { brand, brandThreatCatalog } from '../brand/brand-loader.js';
import { SECTIONS as DSGVO_SECTIONS } from '../data/dsgvo/questions.js';
import { SEC_META as DSGVO_SECTION_META } from '../data/dsgvo/sections.js';
import { rc as EU_AI_ACT_QUESTIONS } from '../data/eu-ai-act/questions.js';
import defaultThreatCatalog from '../data/threats/catalog.json' with { type: 'json' };
import { getCatalog } from '../data/threats/index.js';
import { validateCatalog } from '../data/threats/catalog-validate.js';
import {
  blankEntry,
  normalizeThreatsSlice,
  normalizeEntry,
  readThreatEntry,
  readRelevant,
  readJustification,
  readNonRelevanceJustification,
  readPlannedItems,
  threatStateKeys,
} from '../data/threats/state-shape.js';
import { getActiveRiskModel } from '../data/risk-model/index.js';
import { riskModelStamp } from '../data/risk-model/fingerprint.js';
import {
  assessedBandId,
  assessedScore,
  resolvePanel,
} from '../services/threat-assessment-status.js';
import { stampAssessmentStateReaderEnvelope } from '../core/combined-assessment-contract.js';
// Canonical hashing and base64 primitives from the single integrity source of
// truth, src/export/integrity.js.
import {
  canonicalStringify,
  sha256Hex,
  canonicalHash,
  canonicalHashSync,
  bytesToBase64,
  base64ToBytes,
} from '../export/integrity.js';
import {
  getOverallCompleteness,
  getSectionCompleteness,
  localizedGdprAction,
} from '../services/gdpr-calc.js';
import { deriveGdprFindings } from '../export/gdpr-findings.js';
import { withoutGdprRestorePoints } from '../core/gdpr-restore-points.js';
import { generateScoreBreakdown, withCurrentGdprRiskLevel } from '../services/scoring.js';
import { buildFilename, downloadBlob, snapshotExportIdentity } from '../export/utils.js';
import { exportFileLabel } from '../export/export-file-names.js';
import {
  projectHandoverJson,
} from '../export/customer-json-projection.js';
import { flushAnalysisStateNow } from '../core/analysis-flush-registry.js';
import {
  captureSnapshotForSwap,
  createProjectWithSnapshot,
  deleteProject,
  getProject,
  getActiveProjectId,
  listProjects,
  readSnapshotForMutation,
} from './projects-store.js';
import { isProjectStorageKey } from './constants.js';
import { computeProjectMeta, computeRiskClass, isStoredCheckOpen } from './progress-extract.js';
import { effectiveProjectName, withDocumentProjectName } from './project-name.js';
import {
  MEASURE_REPORT_MODULES,
  MEASURE_REPORT_POLICY_ID,
  MEASURE_REPORT_POLICY_VERSION,
  projectAssessmentMeasures,
} from '../measures/measure-report-scope.js';
import { resolveNameConflict } from './export-import.js';
import {
  ENCRYPTED_HANDLE_KIND,
  HANDLE_KIND,
  deleteWorkspaceHandle,
  rememberWorkspaceHandle,
  storedContentHash,
} from './file-workspace-store.js';
import {
  APP_FILE_KINDS,
  detectAppFileKind,
  formatMegabytes,
} from '../core/import/import-error-taxonomy.js';
import { MODULE_STATE_JSON_TOTAL_MAX_BYTES } from '../core/module-state-json-size-policy.js';
import {
  ASSESSMENT_PACKAGE_EXPORT_TYPE,
  ASSESSMENT_PACKAGE_SCHEMA_VERSION,
  ASSESSMENT_VAULT_SCHEMA_VERSION,
  assessmentPackageReaderEnvelope,
  checkAssessmentPackageReaderRequirements,
} from './assessment-package-contract.js';
import { foldToAsciiLetters } from '../utils/latin-transliteration.js';

// Threat evaluations carry `decided` plus `inherentStatus`/`residualStatus`;
// axes, score and band are `number | null`, and a panel that is not assessed
// has neither score nor band. The header declares `minReaderVersion` and
// `capabilities`. Reader contract: portfolio/assessment-package-contract.js.
const PACKAGE_SCHEMA_VERSION = ASSESSMENT_PACKAGE_SCHEMA_VERSION;
const PACKAGE_EXPORT_TYPE = ASSESSMENT_PACKAGE_EXPORT_TYPE;
const PACKAGE_VAULT_SCHEMA_VERSION = ASSESSMENT_VAULT_SCHEMA_VERSION;
const PACKAGE_VAULT_EXPORT_TYPE = 'riskfant-assessment-vault';
const PACKAGE_VAULT_PRIVATE_KEY_TYPE = 'rkf-assessment-vault-private-key';

// Vault key-wrap parameters - single source of truth so the generated key,
// the vault metadata and the private-key file descriptor can never drift apart.
// RSA-OAEP modulus is 4096 bit (≈128-bit+ security level): aligns with BSI
// TR-02102-1 (≥3000 bit) and NIST SP 800-57 post-2030 guidance, and removes the
// strength imbalance of AES-256 with a shorter RSA key. The decrypt path takes
// the modulus from the imported JWK.
// The descriptor is a plain literal (not a derived template) so it survives
// minification as a contiguous, greppable token in the single-file artifact for
// static security audits; the literal/constant pair is kept in sync by
// tests/test-encrypted-vault-keylength.mjs.
const VAULT_RSA_MODULUS_LENGTH = 4096;
const VAULT_KEY_WRAP_ALGORITHM = 'RSA-OAEP-4096-SHA-256';
const KEY_AUTOSAVE = 'riskfant_risk_assessment_autosave';
const KEY_GDPR = 'riskfant.gdpr.v1';
const KEY_COMPARE = 'riskfant_compare';

const OFFLINE_CUSTOMIZATION_PROFILE_SNAPSHOT_KEY = 'riskfant_customization_profile_v1';

const BASE_MODULE_IDS = Object.freeze([
  'basis',
  'versioning',
  'threats',
  'summary',
  'compare',
  'euAiAct',
  'gdpr',
]);

// Measure management is its own export module.
const MEASURES_MODULE_ID = 'measures';
const MODULE_IDS = Object.freeze([...BASE_MODULE_IDS, MEASURES_MODULE_ID]);

const BASE_MODULE_DEFS = Object.freeze([
  {
    id: 'basis',
    labelDe: 'Basisdaten',
    labelEn: 'Basis data',
    bodyDe: 'Systemname, Typ, Phase, Nutzergruppe, Owner, IDs, Beschreibung und Zertifizierungen.',
    bodyEn: 'System name, type, phase, user group, owner, IDs, description, and certifications.',
  },
  {
    id: 'versioning',
    labelDe: 'Versionierung',
    labelEn: 'Versioning',
    bodyDe:
      'Dokumentversion, Historie, Changelog und Zähler für benutzerdefinierte Bedrohungen und Maßnahmen.',
    bodyEn:
      'Document version, history, changelog, and counters for custom threats and mitigations.',
  },
  {
    id: 'threats',
    labelDe: 'Bedrohungen und Kataloge',
    labelEn: 'Threats and catalogs',
    bodyDe:
      'Aktiver Bedrohungskatalog, benutzerdefinierte Bedrohungen, Bewertungen, Begründungen und geplante Maßnahmen.',
    bodyEn:
      'Active threat catalog, custom threats, evaluations, justifications, and planned mitigations.',
  },
  {
    id: 'summary',
    labelDe: 'Auswertung',
    labelEn: 'Summary',
    bodyDe:
      'Abgeleitete KPIs, Risikobänder, Top-Risiken und Maßnahmenüberblick aus den Bedrohungsdaten.',
    bodyEn: 'Derived KPIs, risk bands, top risks, and mitigation overview from threat data.',
  },
  {
    id: 'compare',
    labelDe: 'Vergleich',
    labelEn: 'Compare',
    bodyDe:
      'Geladene Baseline und Vergleichsergebnisse, sofern sie im Assessment-Zustand vorhanden sind.',
    bodyEn: 'Loaded baseline and comparison results when present in the assessment state.',
  },
  {
    id: 'euAiAct',
    labelDe: 'EU AI Act',
    labelEn: 'EU AI Act',
    bodyDe:
      'Wizard-Antwortpfad, Klassifikation, Compliance-Checks, Ergebnis und Fragenkatalog-Snapshot.',
    bodyEn:
      'Wizard answer path, classification, compliance checks, result, and questionnaire snapshot.',
  },
  {
    id: 'gdpr',
    labelDe: 'DSGVO',
    labelEn: 'GDPR',
    bodyDe:
      'Antworten, Kommentare, Abschnittsfortschritt, Score, Risiko, Flags und Handlungsempfehlungen.',
    bodyEn: 'Answers, comments, section progress, score, risk, flags, and action recommendations.',
  },
]);

const MODULE_DEFS = Object.freeze([
  ...BASE_MODULE_DEFS,
  {
    id: MEASURES_MODULE_ID,
    labelDe: 'Maßnahmen',
    labelEn: 'Measures',
    bodyDe:
      'Maßnahmen-Register: Status, Verantwortliche, Fristen, Wirksamkeitsbestätigung, Risikoakzeptanz, Verlauf und ITSM-Referenz.',
    bodyEn:
      'Measures register: status, owners, due dates, verification, risk acceptance, history, and ITSM reference.',
  },
]);

const AUTOSAVE_FIELDS_BY_MODULE = Object.freeze({
  // project carries the step-1 data of the system info (owner, phase, user group, IDs) and
  // the guided system profile (project.systemProfile); a scoped package import needs it to
  // keep the profile.
  basis: ['system', 'project', 'iso', 'docVersion', 'exportDate'],
  versioning: ['versioning', 'docVersion', 'exportDate', 'customIdCounter', 'massnIdCounter'],
  threats: [
    'riskModel',
    'contentVersion',
    'assessments',
    'customThreats',
    'massnTrack',
    'customIdCounter',
    'massnIdCounter',
    'baseCatalog',
    'threatCatalog',
    'threatProfileState',
    'oversight',
  ],
  summary: ['summary'],
  compare: ['compare'],
  euAiAct: ['euAiAct', 'euFlowchart', 'euCompliance', 'euComplianceChecks', 'euResult'],
  gdpr: ['gdpr'],
  aiLifecycle: ['aiLifecycle'],
  measures: ['measures', 'oversight'],
});

const SNAPSHOT_KEYS_BY_MODULE = Object.freeze({
  compare: [KEY_COMPARE],
  gdpr: [KEY_GDPR],
});

const MODULE_DEPENDENCIES = Object.freeze({
  summary: ['threats'],
  compare: ['threats'],
});

function panelLanguage() {
  try {
    return window.__RKF_I18N__?.currentLanguage === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function nowIso() {
  return new Date().toISOString();
}

function slugify(s) {
  return (
    foldToAsciiLetters(String(s || 'assessment'))
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'assessment'
  );
}

function safeParse(raw, fallback) {
  try {
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

async function flushActiveAssessmentBeforeSnapshot(projectId, reason) {
  const activeId = getActiveProjectId();
  if (!activeId || activeId !== projectId) return { ok: true, active: false };
  try {
    const result = await flushAnalysisStateNow(reason);
    if (!result || result.ok !== true) {
      return { ok: false, reason: 'active-snapshot-flush-not-confirmed', result };
    }
    return { ok: true, active: true };
  } catch (err) {
    return { ok: false, reason: 'active-snapshot-flush-threw', error: err };
  }
}

async function readSnapshotForProject(projectId) {
  const activeId = getActiveProjectId();
  if (activeId && activeId === projectId) {
    // Inspect the persisted cell before a flush can overwrite it. A malformed
    // outer snapshot is recovery evidence, not an empty assessment; exporting
    // must preserve those bytes and fail closed.
    const storedBeforeFlush = readSnapshotForMutation(projectId);
    if (!storedBeforeFlush.ok) return storedBeforeFlush;
    const flushed = await flushActiveAssessmentBeforeSnapshot(
      projectId,
      'assessment-package-export',
    );
    if (!flushed.ok) return flushed;
    if (getActiveProjectId() !== projectId) {
      return { ok: false, reason: 'active-project-changed-during-export' };
    }
    const captured = captureSnapshotForSwap();
    if (!captured.ok) {
      return { ok: false, reason: captured.reason || 'active-snapshot-capture-failed' };
    }
    return validateSnapshotForExport(captured.snapshot);
  }
  const stored = readSnapshotForMutation(projectId);
  if (!stored.ok) return stored;
  return validateSnapshotForExport(stored.snapshot);
}

function validateSnapshotForExport(snapshot) {
  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return { ok: false, reason: 'snapshot-shape-invalid' };
  }
  const rawAutosave = snapshot[KEY_AUTOSAVE];
  if (rawAutosave != null) {
    if (typeof rawAutosave !== 'string' || rawAutosave === '') {
      return { ok: false, reason: 'autosave-raw-invalid' };
    }
    let autosave;
    try {
      autosave = JSON.parse(rawAutosave);
    } catch (error) {
      return { ok: false, reason: 'autosave-json-invalid', error };
    }
    if (!autosave || typeof autosave !== 'object' || Array.isArray(autosave)) {
      return { ok: false, reason: 'autosave-shape-invalid' };
    }
  }
  return { ok: true, snapshot };
}

function readAutosaveFromSnapshot(snapshot) {
  return safeParse(snapshot?.[KEY_AUTOSAVE], {}) || {};
}

function readJsonKey(snapshot, key, fallback) {
  return safeParse(snapshot?.[key], fallback);
}

function snapshotStats(snapshot) {
  const keys = Object.keys(snapshot || {});
  const bytes = keys.reduce((sum, key) => {
    const value = snapshot[key] == null ? '' : String(snapshot[key]);
    return sum + key.length + value.length;
  }, 0);
  return { keyCount: keys.length, approximateBytes: bytes };
}

function cloneJson(value) {
  return safeParse(JSON.stringify(value), value);
}

function stripFunctions(value) {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(stripFunctions);
  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (typeof val === 'function' || typeof val === 'undefined') continue;
    out[key] = stripFunctions(val);
  }
  return out;
}

function asObject(value) {
  return value && typeof value === 'object' && !Array.isArray(value) ? value : {};
}

function asArray(value) {
  return Array.isArray(value) ? value : [];
}

function expandModuleSelectionWithDependencies(modules) {
  if (!Array.isArray(modules) || modules.length === 0) return [];
  const wanted = [];
  const allowed = new Set(MODULE_IDS);
  for (const id of modules) {
    if (allowed.has(id) && !wanted.includes(id)) wanted.push(id);
  }
  if (!wanted.length) return [];

  const selected = new Set();
  const visit = (id) => {
    if (!allowed.has(id) || selected.has(id)) return;
    selected.add(id);
    for (const dependency of MODULE_DEPENDENCIES[id] || []) {
      visit(dependency);
    }
  };
  for (const id of wanted) visit(id);
  return MODULE_IDS.filter((id) => selected.has(id));
}

function normalizeModuleSelection(modules) {
  const selected = expandModuleSelectionWithDependencies(modules);
  return selected.length ? selected : MODULE_IDS.slice();
}

function selectedModuleSet(modules) {
  return new Set(normalizeModuleSelection(modules));
}

function hasFullModuleScope(selectedModules) {
  return (
    selectedModules.length === MODULE_IDS.length &&
    MODULE_IDS.every((id) => selectedModules.includes(id))
  );
}

function catalogModeForSelection(selectedModules) {
  return selectedModuleSet(selectedModules).has('threats')
    ? 'assessment-local-basis-included'
    : 'catalog-omitted';
}

function buildPackageManifest(selectedModules, customizationDependency = null, riskModel = null) {
  const normalized = normalizeModuleSelection(selectedModules);
  const selected = new Set(normalized);
  const dependencies = Object.fromEntries(
    MODULE_IDS.map((id) => [id, (MODULE_DEPENDENCIES[id] || []).slice()]),
  );

  const manifest = {
    format: 'riskfant.assessment-package.manifest.v1',
    selectedModules: normalized,
    omittedModules: MODULE_IDS.filter((id) => !selected.has(id)),
    catalogMode: catalogModeForSelection(normalized),
    reimportMode: hasFullModuleScope(normalized)
      ? 'full-scoped-snapshot'
      : 'partial-scoped-snapshot',
    dependencies,
    modules: MODULE_DEFS.map((def) => ({
      id: def.id,
      status: selected.has(def.id) ? 'included' : 'omitted',
      dependsOn: dependencies[def.id] || [],
      autosaveFields: (AUTOSAVE_FIELDS_BY_MODULE[def.id] || []).slice(),
      snapshotKeys: [
        ...(SNAPSHOT_KEYS_BY_MODULE[def.id] || []),
        ...(customizationDependency?.present && customizationDependency.requiredBy.includes(def.id)
          ? [customizationDependency.snapshotKey]
          : []),
      ],
    })),
  };
  if (customizationDependency?.present) {
    manifest.customizationProfileDependency = {
      status: 'included',
      requiredBy: customizationDependency.requiredBy.slice(),
      snapshotKey: customizationDependency.snapshotKey,
      schemaVersion: customizationDependency.profile.schemaVersion,
      profileId: customizationDependency.profile.profileId,
      profileVersion: customizationDependency.profile.profileVersion,
      fingerprint: customizationDependency.profile.provenance.fingerprint,
      riskModel: {
        id: riskModel?.id || null,
        schemaVersion: riskModel?.schemaVersion || null,
        canonicalHash: canonicalHashSync(riskModel || {}),
      },
    };
  }
  return manifest;
}

function addAutosaveFieldsForModule(fields, moduleId) {
  for (const field of AUTOSAVE_FIELDS_BY_MODULE[moduleId] || []) {
    fields.add(field);
  }
}

function buildScopedAutosave(autosave, selectedModules) {
  const selected = selectedModuleSet(selectedModules);
  const fields = new Set(['appVersion']);
  for (const moduleId of selected) addAutosaveFieldsForModule(fields, moduleId);

  const scoped = {};
  const source = asObject(autosave);
  for (const field of fields) {
    if (Object.prototype.hasOwnProperty.call(source, field)) {
      scoped[field] = source[field];
    }
  }
  // Evidence belongs to the measures, everything else of the block to the ratings.
  const oversight = scopedOversight(scoped.oversight, {
    threats: selected.has('threats'),
    measures: selected.has(MEASURES_MODULE_ID),
  });
  if (oversight) scoped.oversight = oversight;
  else delete scoped.oversight;
  return scoped;
}

/**
 * Resolve the project-local profile as a strict handover dependency. The
 * validation is loaded dynamically.
 */
async function resolveOfflineCustomizationDependency(
  snapshot,
  selectedModules,
  packageRoot = null,
) {
  const selected = selectedModuleSet(selectedModules);

  const { verifyAssessmentCustomizationSnapshot } =
    await import('../controls/assessment-customization-contract.js');
  const verified = verifyAssessmentCustomizationSnapshot(snapshot, { includeAutosave: true });
  if (!verified.ok) {
    const reason =
      verified.reason === 'customization-controls-outside-profile'
        ? 'customization-control-outside-profile'
        : verified.reason;
    return {
      ok: false,
      reason,
      details: { contractReason: verified.reason, ...(verified.details || {}) },
    };
  }
  const normalizedSnapshot = verified.snapshot;

  // The profile snapshot is package-global. It is declared by `threats`
  // whenever that module is present; a measures-only package uses `measures`
  // as its explicit dependency anchor.
  const requiredBy = selected.has('threats')
    ? ['threats']
    : selected.has(MEASURES_MODULE_ID)
      ? [MEASURES_MODULE_ID]
      : [];
  if (!requiredBy.length) {
    return {
      ok: true,
      present: false,
      snapshot: normalizedSnapshot,
      riskModel: verified.riskModel,
    };
  }

  const { resolveCustomizationControlReferences } = await import('./customization-project.js');
  const references = resolveCustomizationControlReferences(normalizedSnapshot, {
    additionalRoots: packageRoot ? [packageRoot] : [],
  });
  if (!references.ok) {
    return {
      ok: false,
      reason: 'invalid-customization-profile-dependency',
      details: { referenceReason: references.reason },
    };
  }
  const importedControlIds = new Set(references.controlIds);
  if (verified.state !== 'assigned') {
    if (importedControlIds.size) {
      return {
        ok: false,
        reason: 'missing-customization-profile-dependency',
        details: { controlIds: [...importedControlIds] },
      };
    }
    return {
      ok: true,
      present: false,
      snapshot: normalizedSnapshot,
      riskModel: verified.riskModel,
    };
  }
  const profile = verified.profile;
  const profileControlIds = new Set(profile.controls.map((control) => control.id));
  const unknownControlIds = [...importedControlIds].filter((id) => !profileControlIds.has(id));
  if (unknownControlIds.length) {
    return {
      ok: false,
      reason: 'customization-control-outside-profile',
      details: { controlIds: unknownControlIds },
    };
  }
  return {
    ok: true,
    present: true,
    snapshot: normalizedSnapshot,
    snapshotKey: OFFLINE_CUSTOMIZATION_PROFILE_SNAPSHOT_KEY,
    profile,
    riskModel: verified.riskModel,
    requiredBy,
  };
}

async function resolveAssessmentRiskModel(customizationDependency) {
  if (customizationDependency?.riskModel) return customizationDependency.riskModel;
  const { riskModelForProfile } = await import('../data/risk-model/runtime-presets.js');
  return riskModelForProfile(
    customizationDependency?.present ? customizationDependency.profile : null,
  );
}

/** True when a risk-model declaration names `descriptor` including its hash. */
function riskModelDeclarationMatches(value, descriptor) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  if (value.id !== descriptor?.id || value.schemaVersion !== descriptor?.schemaVersion)
    return false;
  return (
    typeof value.canonicalHash === 'string' &&
    value.canonicalHash !== '' &&
    value.canonicalHash === canonicalHashSync(descriptor || {})
  );
}

/**
 * Entry of the evaluation view. Threats that are not applicable or undecided
 * carry no evaluation: empty axes (`null`) with the block from `blankEntry()`,
 * never a substitute 0. The compatibility snapshot keeps the stored entry.
 */
function normalizeThreatEntryForExport(rawEntry) {
  const entry = normalizeEntry(rawEntry);
  const relevant = readRelevant(entry);
  if (relevant === true) return entry;

  return {
    ...blankEntry(),
    relevant,
    begruendung: '',
    neinBegruendung: relevant === false ? readNonRelevanceJustification(entry) : '',
    plannedItems: [],
  };
}

function threatAssessmentExportKey(threat, index = 0) {
  const number = Number(threat?.number);
  if (Number.isInteger(number) && number > 0) return String(number);
  const numericId = Number(threat?.id);
  if (Number.isInteger(numericId) && numericId > 0) return String(numericId);
  const numericAlias = threatStateKeys(threat?.id).find(
    (key) => Number.isInteger(Number(key)) && Number(key) > 0,
  );
  if (numericAlias) return String(numericAlias);
  const rawId = String(threat?.id || '').trim();
  return rawId || String(index + 1);
}

function markThreatAliases(usedKeys, threat, exportKey) {
  usedKeys.add(String(exportKey));
  for (const id of [threat?.id, threat?.number, exportKey]) {
    for (const key of threatStateKeys(id)) usedKeys.add(String(key));
  }
}

function autosaveCatalogThreats(autosave) {
  if (Array.isArray(autosave?.threatCatalog?.threats)) return autosave.threatCatalog.threats;
  if (Array.isArray(autosave?.threatCatalog)) return autosave.threatCatalog;
  if (Array.isArray(autosave?.baseCatalog)) return autosave.baseCatalog;
  return asArray(defaultThreatCatalog?.threats);
}

function buildCompleteThreatAssessmentsForAutosave(autosave) {
  const normalized = normalizeThreatsSlice(asObject(autosave?.assessments));
  const complete = {};
  const usedKeys = new Set();
  const catalogThreats = autosaveCatalogThreats(autosave);
  const customThreats = asArray(autosave?.customThreats);

  catalogThreats.forEach((threat, index) => {
    const exportKey = threatAssessmentExportKey(threat, index);
    const stored =
      readThreatEntry(normalized, threat?.id) ||
      readThreatEntry(normalized, threat?.number) ||
      normalized[exportKey] ||
      blankEntry();
    complete[exportKey] = normalizeEntry(stored);
    markThreatAliases(usedKeys, threat, exportKey);
  });

  customThreats.forEach((threat, index) => {
    const exportKey = threatAssessmentExportKey(threat, catalogThreats.length + index);
    const stored =
      readThreatEntry(normalized, threat?.id) ||
      readThreatEntry(normalized, threat?.number) ||
      normalized[exportKey] ||
      blankEntry();
    complete[exportKey] = normalizeEntry(stored);
    markThreatAliases(usedKeys, threat, exportKey);
  });

  for (const [key, value] of Object.entries(normalized)) {
    if (usedKeys.has(String(key))) continue;
    if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
    complete[key] = normalizeEntry(value);
  }

  return complete;
}

function sanitizeThreatAssessmentsInSnapshot(snapshot, selectedModules) {
  const selected = selectedModuleSet(selectedModules);
  if (!selected.has('threats') || !snapshot?.[KEY_AUTOSAVE]) return snapshot || {};

  const autosave = readAutosaveFromSnapshot(snapshot);
  if (!autosave || typeof autosave !== 'object') return snapshot || {};

  const cleanAutosave = { ...autosave };
  cleanAutosave.assessments = buildCompleteThreatAssessmentsForAutosave(cleanAutosave);

  // The cell carries state blocks and `null` axes; the Combined reader stamp
  // makes a reader without that capability reject it instead of reading
  // `null` as 0.
  return {
    ...(snapshot || {}),
    [KEY_AUTOSAVE]: JSON.stringify(stampAssessmentStateReaderEnvelope(cleanAutosave)),
  };
}

function buildScopedCompatibilitySnapshot(snapshot, selectedModules) {
  const normalized = normalizeModuleSelection(selectedModules);
  if (hasFullModuleScope(normalized)) {
    return sanitizeThreatAssessmentsInSnapshot({ ...(snapshot || {}) }, normalized);
  }

  const selected = new Set(normalized);
  const scoped = {};
  const autosave = readAutosaveFromSnapshot(snapshot);
  const scopedAutosave = buildScopedAutosave(autosave, normalized);
  if (
    (selected.has('threats') || selected.has(MEASURES_MODULE_ID)) &&
    Object.prototype.hasOwnProperty.call(autosave, 'customizationProfile')
  ) {
    scopedAutosave.customizationProfile = autosave.customizationProfile;
    if (Object.prototype.hasOwnProperty.call(autosave, 'riskModel')) {
      scopedAutosave.riskModel = autosave.riskModel;
    }
  }
  if (Object.keys(scopedAutosave).length > 0 || snapshot?.[KEY_AUTOSAVE]) {
    scoped[KEY_AUTOSAVE] = JSON.stringify(stampAssessmentStateReaderEnvelope(scopedAutosave));
  }

  for (const moduleId of selected) {
    for (const key of SNAPSHOT_KEYS_BY_MODULE[moduleId] || []) {
      if (Object.prototype.hasOwnProperty.call(snapshot || {}, key)) {
        scoped[key] = String(snapshot[key]);
      }
    }
  }
  if (
    (selected.has('threats') || selected.has(MEASURES_MODULE_ID)) &&
    Object.prototype.hasOwnProperty.call(snapshot || {}, OFFLINE_CUSTOMIZATION_PROFILE_SNAPSHOT_KEY)
  ) {
    scoped[OFFLINE_CUSTOMIZATION_PROFILE_SNAPSHOT_KEY] = String(
      snapshot[OFFLINE_CUSTOMIZATION_PROFILE_SNAPSHOT_KEY],
    );
  }
  return sanitizeThreatAssessmentsInSnapshot(scoped, normalized);
}

function buildScopedProjectMeta(project, selectedModules) {
  const selected = selectedModuleSet(selectedModules);
  const meta = buildProjectMeta(project);
  if (!selected.has('basis')) {
    meta.tags = [];
  }
  if (!selected.has('threats')) {
    meta.progress.threatsReviewed = 0;
    meta.progress.threatsTotal = 50;
  }
  if (!selected.has('euAiAct')) {
    meta.progress.euAiActStatus = 'not_started';
    meta.riskClass = null;
    meta.isGPAI = false;
  }
  if (!selected.has('gdpr')) {
    meta.progress.gdprStatus = 'not_started';
  }
  return meta;
}

// canonicalStringify, sha256Hex, canonicalHash, bytesToBase64 and base64ToBytes
// come from src/export/integrity.js (imported at the top of this module).

function jsonToBytes(value) {
  return new TextEncoder().encode(JSON.stringify(value));
}

function bytesToJson(bytes) {
  return JSON.parse(new TextDecoder().decode(bytes));
}

function cryptoAvailable() {
  return (
    typeof crypto !== 'undefined' && crypto.subtle && typeof crypto.getRandomValues === 'function'
  );
}

function compactCatalogMeta(catalog) {
  return {
    catalogId: catalog?.catalogId || '',
    name: catalog?.name || '',
    version: catalog?.version || '',
    schemaVersion: catalog?.schemaVersion || '',
    threatCount: Array.isArray(catalog?.threats) ? catalog.threats.length : 0,
  };
}

function validateCatalogOrDefault(raw, source) {
  const checked = validateCatalog(raw, { strict: false });
  if (checked.ok) {
    return {
      catalog: checked.value,
      source,
      warnings: checked.warnings || [],
      fallbackUsed: false,
    };
  }

  const fallback = validateCatalog(defaultThreatCatalog, { strict: false });
  return {
    catalog: fallback.ok ? fallback.value : cloneJson(defaultThreatCatalog),
    source: 'default-fallback',
    warnings: [...(checked.errors || []), ...(checked.warnings || [])],
    fallbackUsed: true,
  };
}

function resolveCatalogForProject(snapshot, projectId) {
  const autosave = readAutosaveFromSnapshot(snapshot);
  if (autosave.threatCatalog) {
    return validateCatalogOrDefault(autosave.threatCatalog, 'snapshot.threatCatalog');
  }
  if (autosave.baseCatalog) {
    return validateCatalogOrDefault(autosave.baseCatalog, 'snapshot.baseCatalog');
  }

  const activeId = getActiveProjectId();
  if (activeId && activeId === projectId) {
    try {
      return validateCatalogOrDefault(getCatalog(), 'runtime.activeCatalog');
    } catch {
      // fall through to the default catalog
    }
  }

  const brandCatalog = brandThreatCatalog();
  if (brandCatalog) {
    return validateCatalogOrDefault(brandCatalog, 'brand.defaultCatalog');
  }
  return validateCatalogOrDefault(defaultThreatCatalog, 'bundle.defaultCatalog');
}

function buildBasisModule(autosave) {
  const system = asObject(autosave?.system);
  return {
    status: 'normalized',
    format: 'riskfant.module.basis.v1',
    system: {
      name: system.name || '',
      type: system.type || '',
      phase: system.phase || '',
      users: system.users || '',
      owner: system.owner || '',
      appId: system.appId || '',
      grcId: system.grcId || '',
      description: system.desc || system.description || '',
      raw: system,
    },
    iso: asObject(autosave?.iso),
    documentVersion: autosave?.docVersion || null,
    exportDate: autosave?.exportDate || null,
  };
}

function buildVersioningModule(autosave) {
  const versioning = asObject(autosave?.versioning);
  return {
    status: 'normalized',
    format: 'riskfant.module.versioning.v1',
    documentVersion: autosave?.docVersion || versioning.current || versioning.num || null,
    exportDate: autosave?.exportDate || null,
    versioning,
    history: asArray(versioning.history),
    customThreatCounter: autosave?.customIdCounter ?? null,
    mitigationCounter: autosave?.massnIdCounter ?? null,
  };
}

function hasFiniteAxisValue(entry) {
  const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value);
  if (isFiniteNumber(entry?.s)) return true;
  if (['brutto', 'netto'].some((key) => Object.values(asObject(entry?.[key])).some(isFiniteNumber)))
    return true;
  return ['shared', 'inherent', 'residual'].some((bucket) =>
    Object.values(asObject(entry?.modelValues?.[bucket])).some(isFiniteNumber),
  );
}

function hasThreatSignal(entry) {
  const clean = normalizeThreatEntryForExport(entry);
  if (readRelevant(clean) !== null) return true;
  if (hasFiniteAxisValue(clean)) return true;
  if (readJustification(clean) || readNonRelevanceJustification(clean)) return true;
  if (readPlannedItems(clean).length) return true;
  return false;
}

function compactThreatProfileDecision(threat) {
  const meta = asObject(threat?.applicability?.threatProfileState);
  if (!Object.keys(meta).length) return null;
  return {
    decision: meta.decision || null,
    decisionSource: meta.decisionSource || '',
    profileIds: asArray(meta.profileIds),
    reason: meta.reason || '',
    manualOverride: meta.manualOverride === true,
  };
}

function compactThreatProfileSelection(catalog, autosave) {
  const catalogSelection = asObject(catalog?.threatProfileSelection);
  const panelStateUnit = asObject(autosave?.threatProfileState);
  const panelResultUnit = asObject(panelStateUnit.result);
  const source = Object.keys(catalogSelection).length
    ? 'active-catalog'
    : Object.keys(panelResultUnit).length
      ? 'autosave-state'
      : '';
  const selected = source === 'active-catalog' ? catalogSelection : panelResultUnit;
  if (!source || !Object.keys(selected).length) {
    return {
      status: 'none',
      source: 'none',
      applied: false,
      profileIds: [],
      profileLabels: [],
      selectedSystemTypes: [],
      counts: null,
      manualOverrideCount: 0,
    };
  }

  const manualOverrides = asObject(selected.manualOverrides || panelStateUnit.selection?.overrides);
  return {
    status:
      source === 'active-catalog'
        ? 'applied'
        : panelStateUnit.selection?.applied === true
          ? 'applied'
          : 'review-only',
    source,
    applied: source === 'active-catalog' || panelStateUnit.selection?.applied === true,
    schemaVersion: selected.schemaVersion || null,
    version: selected.version || panelStateUnit.version || null,
    selectedSystemTypes: asArray(selected.selectedSystemTypes),
    profileIds: asArray(selected.profileIds),
    profileLabels: asArray(selected.profileLabels),
    counts: selected.counts || null,
    includedThreatIds: asArray(selected.includedThreatIds),
    optionalThreatIds: asArray(selected.optionalThreatIds),
    hiddenThreatIds: asArray(selected.hiddenThreatIds),
    manualOverrides,
    manualOverrideCount: Object.keys(manualOverrides).length,
    appliedAt: selected.appliedAt || null,
    updatedAt: panelStateUnit.updatedAt || null,
  };
}

function numberFromThreatProfileId(value) {
  const match = String(value || '')
    .trim()
    .match(/^T-(\d+)$/i);
  if (match) {
    const n = Number(match[1]);
    return Number.isInteger(n) && n > 0 ? n : null;
  }
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
}

function stableThreatIdForProfile(threat, index = 0) {
  const raw = String(threat?.id || '').trim();
  if (/^T-\d+$/i.test(raw)) return raw.toUpperCase();
  const number = Number(threat?.number);
  return Number.isInteger(number) && number > 0
    ? `T-${String(number).padStart(3, '0')}`
    : `T-${String(index + 1).padStart(3, '0')}`;
}

function visibleNumbersFromThreatProfile(threatProfile) {
  if (threatProfile?.applied !== true) return null;
  const ids = [
    ...asArray(threatProfile.includedThreatIds),
    ...asArray(threatProfile.optionalThreatIds),
  ]
    .map(numberFromThreatProfileId)
    .filter((id) => Number.isInteger(id) && id > 0);
  return ids.length ? new Set(ids) : null;
}

function filterThreatsByThreatProfileSelection(threats, threatProfile) {
  if (!Array.isArray(threats)) return [];
  if (threatProfile?.applied !== true) return threats.slice();
  const visibleIds = new Set([
    ...asArray(threatProfile.includedThreatIds),
    ...asArray(threatProfile.optionalThreatIds),
  ]);
  return threats.filter((threat, index) => visibleIds.has(stableThreatIdForProfile(threat, index)));
}

/**
 * Panel of a threat entry via the status resolver: axis values
 * `number | null` only for `assessed`/`partial` (otherwise every axis is
 * `null`), plus `status` and `origin`; score and band only for `assessed`.
 */
function evaluatedPanelForExport(entry, panel, riskModel) {
  const result = resolvePanel(entry, panel, riskModel);
  const showsValues = result.status === 'assessed' || result.status === 'partial';
  const values = Object.fromEntries(
    Object.entries(result.values || {}).map(([key, value]) => [
      key,
      showsValues && typeof value === 'number' && Number.isFinite(value) ? value : null,
    ]),
  );
  return {
    ...values,
    status: result.status,
    origin: result.origin,
    score: assessedScore(result),
    band: assessedBandId(result),
  };
}

function buildThreatEvaluation(threat, rawEntry, source, riskModel) {
  const entry = normalizeThreatEntryForExport(rawEntry);
  const relevant = readRelevant(entry);
  const inherent = relevant === true ? evaluatedPanelForExport(entry, 'inherent', riskModel) : null;
  const residual = relevant === true ? evaluatedPanelForExport(entry, 'residual', riskModel) : null;
  const sharedS = [inherent?.s, residual?.s].find(
    (value) => typeof value === 'number' && Number.isFinite(value),
  );
  return {
    id: threat?.id || null,
    number: threat?.number ?? threat?.id ?? null,
    stateKey: String(threat?.number ?? threat?.id ?? ''),
    source,
    relevant,
    // `decided` is the relevance decision; the assessment status per panel is
    // in `inherentStatus`/`residualStatus` (null when not applicable).
    decided: relevant !== null,
    inherentStatus: inherent ? inherent.status : null,
    residualStatus: residual ? residual.status : null,
    protectionLevel: relevant === true && sharedS !== undefined ? sharedS : null,
    inherent,
    residual,
    justification: relevant === true ? readJustification(entry) : '',
    nonRelevanceJustification: relevant === false ? readNonRelevanceJustification(entry) : '',
    plannedMitigations: relevant === true ? readPlannedItems(entry) : [],
    threatProfileDecision: compactThreatProfileDecision(threat),
    rawCanonical: entry,
  };
}

function lookupAssessment(assessments, threat) {
  const keys = [
    threat?.number != null ? String(threat.number) : null,
    threat?.id != null ? String(threat.id) : null,
  ].filter(Boolean);
  for (const key of keys) {
    if (Object.prototype.hasOwnProperty.call(assessments, key)) {
      return { key, value: assessments[key] };
    }
  }
  return { key: keys[0] || '', value: null };
}

async function buildThreatsModule(project, snapshot, projectId, riskModel) {
  const autosave = readAutosaveFromSnapshot(snapshot);
  const catalogResolved = resolveCatalogForProject(snapshot, projectId);
  const catalog = catalogResolved.catalog;
  const assessments = normalizeThreatsSlice(
    autosave?.assessments && typeof autosave.assessments === 'object' ? autosave.assessments : {},
  );
  const usedAssessmentKeys = new Set();

  const baseThreats = Array.isArray(catalog?.threats) ? catalog.threats : [];
  const threatProfile = compactThreatProfileSelection(catalog, autosave);
  const visibleProfileIds = visibleNumbersFromThreatProfile(threatProfile);
  const visibleBaseThreats = filterThreatsByThreatProfileSelection(baseThreats, threatProfile);
  const evaluations = visibleBaseThreats.map((threat) => {
    const found = lookupAssessment(assessments, threat);
    if (found.key) usedAssessmentKeys.add(found.key);
    return buildThreatEvaluation(threat, found.value, 'catalog', riskModel);
  });

  const customThreats = Array.isArray(autosave?.customThreats) ? autosave.customThreats : [];
  const customEvaluations = customThreats.map((threat) => {
    const key = String(threat?.id ?? threat?.number ?? '');
    if (key) usedAssessmentKeys.add(key);
    return buildThreatEvaluation(threat, key ? assessments[key] : null, 'custom', riskModel);
  });

  const orphanEvaluations = [];
  for (const [key, value] of Object.entries(assessments)) {
    if (usedAssessmentKeys.has(key)) continue;
    const profileNumber = numberFromThreatProfileId(key);
    if (
      visibleProfileIds &&
      profileNumber &&
      profileNumber <= 45 &&
      !visibleProfileIds.has(profileNumber)
    )
      continue;
    const entry = normalizeEntry(value);
    if (!hasThreatSignal(entry)) continue;
    orphanEvaluations.push({
      stateKey: key,
      source: 'orphaned-assessment-state',
      ...buildThreatEvaluation({ id: null, number: key }, entry, 'orphan', riskModel),
    });
  }

  // Threats merged into a successor stay in the file but are not part of the progress.
  const active = visibleBaseThreats.map((threat) => threat?.status !== 'retired');
  const allEvaluations = [...evaluations.filter((_, index) => active[index]), ...customEvaluations];
  const reviewed = allEvaluations.filter((e) => e.decided).length;
  const relevant = allEvaluations.filter((e) => e.relevant === true).length;
  const notRelevant = allEvaluations.filter((e) => e.relevant === false).length;
  const total = active.filter(Boolean).length + customThreats.length;

  return {
    status: 'normalized',
    format: 'riskfant.module.threats.v1',
    progress: {
      reviewed,
      relevant,
      notRelevant,
      open: Math.max(0, total - reviewed),
      total: total || Number(project?.threatsTotal) || 50,
      portfolioReviewed: Number(project?.threatsReviewed) || 0,
      portfolioTotal: Number(project?.threatsTotal) || 50,
    },
    activeCatalog: {
      source: catalogResolved.source,
      fallbackUsed: catalogResolved.fallbackUsed,
      validationWarnings: catalogResolved.warnings,
      meta: compactCatalogMeta(catalog),
      canonicalHash: await canonicalHash(catalog),
      catalog,
    },
    riskModel: {
      id: riskModel?.id || null,
      schemaVersion: riskModel?.schemaVersion || null,
      kind: riskModel?.kind || null,
      aggregation: riskModel?.aggregation?.type || null,
      exportSchemaVersion: riskModel?.exportSchema?.version || null,
      canonicalHash: await canonicalHash(riskModel || {}),
    },
    threatProfile,
    catalogConflictPolicy: 'report-only-on-import',
    assessmentKeyMode: 'number',
    evaluations,
    customThreats,
    customEvaluations,
    orphanEvaluations,
    mitigationTracking: asArray(autosave?.massnTrack),
  };
}

/**
 * Band of a panel only with status `assessed`. Open or partially assessed
 * panels have no band; a band is never
 * derived from a missing score.
 */
function riskBandForEvaluation(evaluation, riskModel) {
  if (evaluation?.status !== 'assessed') return '';
  if (
    typeof evaluation?.band === 'string' &&
    (riskModel?.bands || []).some((band) => band.id === evaluation.band)
  )
    return evaluation.band;
  return '';
}

function finiteScoreOrNull(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function emptyRiskBands(riskModel) {
  // Count buckets come from the project's risk-model descriptor. The shipped
  // models all use low/medium/high/critical, so the summary schema
  // (riskfant.module.summary.v1) has the same keys for each of them.
  const bands = {};
  for (const band of riskModel?.bands || []) bands[band.id] = 0;
  return bands;
}

function buildSummaryModule(threatsModule, autosave, riskModel) {
  const evaluations = [
    ...asArray(threatsModule?.evaluations),
    ...asArray(threatsModule?.customEvaluations),
    ...asArray(threatsModule?.orphanEvaluations),
  ];
  const relevant = evaluations.filter((entry) => entry.relevant === true);
  const inherentBands = emptyRiskBands(riskModel);
  const residualBands = emptyRiskBands(riskModel);

  let inherentNotAssessed = 0;
  let residualNotAssessed = 0;
  for (const entry of relevant) {
    const inherentBand = riskBandForEvaluation(entry?.inherent, riskModel);
    const residualBand = riskBandForEvaluation(entry?.residual, riskModel);
    if (Object.hasOwn(inherentBands, inherentBand)) inherentBands[inherentBand] += 1;
    else inherentNotAssessed += 1;
    if (Object.hasOwn(residualBands, residualBand)) residualBands[residualBand] += 1;
    else residualNotAssessed += 1;
  }

  // Ranking only over assessed residual panels; a missing score is never 0
  // and is not ranked.
  const topResidualRisks = relevant
    .filter((entry) => entry?.residual?.status === 'assessed')
    .map((entry) => ({ entry, score: finiteScoreOrNull(entry?.residual?.score) }))
    .sort((a, b) => {
      // Assessed panels without a score (lookup models) rank after scored ones.
      if (a.score === null || b.score === null) {
        return a.score === b.score ? 0 : a.score === null ? 1 : -1;
      }
      return b.score - a.score;
    })
    .slice(0, 15)
    .map(({ entry, score }) => ({
      id: entry.id,
      number: entry.number,
      stateKey: entry.stateKey,
      residualScore: score,
      inherentScore:
        entry?.inherent?.status === 'assessed' ? finiteScoreOrNull(entry?.inherent?.score) : null,
      residualStatus: entry?.residual?.status || null,
      inherentStatus: entry?.inherent?.status || null,
      band: riskBandForEvaluation(entry?.residual, riskModel),
      plannedMitigations: entry.plannedMitigations,
    }));

  return {
    status: 'derived',
    format: 'riskfant.module.summary.v1',
    sourceModule: 'threats',
    kpis: {
      totalThreats: threatsModule?.progress?.total || 0,
      reviewedThreats: threatsModule?.progress?.reviewed || 0,
      relevantThreats: relevant.length,
      notRelevantThreats: threatsModule?.progress?.notRelevant || 0,
      openThreats: threatsModule?.progress?.open || 0,
      criticalResidual: residualBands.critical,
      highResidual: residualBands.high,
      mediumResidual: residualBands.medium,
      lowResidual: residualBands.low,
      inherentNotAssessed,
      residualNotAssessed,
    },
    riskBands: {
      inherent: inherentBands,
      residual: residualBands,
    },
    topResidualRisks,
    mitigationTracking: {
      total: asArray(autosave?.massnTrack).length,
      items: asArray(autosave?.massnTrack),
    },
  };
}

function buildCompareModule(snapshot, autosave) {
  const autosaveCompare = asObject(autosave?.compare);
  const persistedCompare = readJsonKey(snapshot, 'riskfant_compare', null);
  const compareState = Object.keys(autosaveCompare).length > 0 ? autosaveCompare : persistedCompare;
  const hasCompare =
    compareState && typeof compareState === 'object' && Object.keys(compareState).length > 0;
  return {
    status: hasCompare ? 'normalized' : 'not-persisted',
    format: 'riskfant.module.compare.v1',
    persistence: hasCompare
      ? Object.keys(autosaveCompare).length > 0
        ? 'captured-from-autosave'
        : 'captured-from-modern-state-key'
      : 'compare-baselines-are-working-view-state-and-are-not-persisted',
    baselineData: hasCompare ? asObject(compareState.baselineData) : null,
    comparisonResults: hasCompare ? asArray(compareState.comparisonResults) : [],
    activeFilter: hasCompare ? compareState.activeFilter || 'all' : null,
    note: hasCompare
      ? ''
      : 'No persisted comparison baseline was found in this assessment snapshot.',
  };
}

function compactEuAiActQuestionCatalog() {
  return Object.values(EU_AI_ACT_QUESTIONS || {}).map((q) => ({
    id: q.id,
    section: q.section,
    sectionLabel: q.sectionLabel,
    sectionIcon: q.sectionIcon || '',
    title: q.title,
    subtitle: q.subtitle || '',
    hint: q.hint || '',
    type: q.type,
    required: q.required === true,
    navigation: {
      hasNextRule: typeof q.getNext === 'function',
    },
    options: asArray(q.options).map((opt) => ({
      value: opt.value,
      label: opt.label,
      description: opt.description || '',
      articleRef: opt.articleRef || '',
    })),
    raw: stripFunctions(q),
  }));
}

function hasObjectData(value) {
  return value && typeof value === 'object' && Object.keys(value).length > 0;
}

function readEuAiActComplianceChecksFromAutosave(autosave, state, result) {
  return {
    ...asObject(state?.complianceChecks),
    ...asObject(result?.complianceChecks),
    ...asObject(result?.sources?.modern?.complianceChecks),
    ...asObject(autosave?.euCompliance),
    ...asObject(autosave?.euComplianceChecks),
  };
}

function buildEuAiActModule(project, autosave) {
  const state = asObject(autosave?.euAiAct);
  const flowchart = autosave?.euFlowchart || null;
  const compliance = autosave?.euCompliance || null;
  const result = autosave?.euResult || null;
  const complianceChecks = readEuAiActComplianceChecksFromAutosave(autosave, state, result);
  const stored = { euResult: result, euAiAct: state, euFlowchart: flowchart };
  const riskClass = computeRiskClass(stored);
  const open = isStoredCheckOpen(stored);
  const summaryClassification = open
    ? null
    : riskClass || state.classification || result?.riskClassification || null;
  const summaryRiskClassification = open
    ? null
    : riskClass ||
      result?.riskClassification ||
      result?.aiActRiskClass ||
      state.aiActRiskClass ||
      state.classification ||
      null;
  const answerCount =
    Math.max(
      Object.keys(asObject(state.answers)).length,
      Object.keys(asObject(state.classificationQuestions)).length,
      Object.keys(asObject(result?.answers)).length,
      Array.isArray(state.answerPath) ? state.answerPath.length : 0,
      Array.isArray(result?.answerPath) ? result.answerPath.length : 0,
    ) + Object.keys(asObject(state.checklist)).length;
  const completed =
    !open &&
    (result?.completed === true ||
      result?.classificationFinalized === true ||
      result?.progress?.completed === true ||
      riskClass !== null);
  const inProgress =
    answerCount > 0 ||
    Object.keys(complianceChecks).length > 0 ||
    (state.selectedAnswer !== null &&
      state.selectedAnswer !== undefined &&
      state.selectedAnswer !== '') ||
    (typeof state.reasoning === 'string' && state.reasoning.trim().length > 0) ||
    (typeof state.classification === 'string' && state.classification.trim().length > 0);

  return {
    status: completed ? 'complete' : inProgress ? 'partial' : project?.eaiStatus || 'not_started',
    format: 'riskfant.module.euAiAct.v1',
    questionnaireCatalog: compactEuAiActQuestionCatalog(),
    state,
    flowchart,
    compliance,
    complianceChecks,
    result,
    summary: {
      answerCount,
      classification: summaryClassification,
      entityType: result?.entityType || null,
      riskClassification: summaryRiskClassification,
      aiActRiskClass: riskClass || null,
      isHighRisk:
        !open &&
        (result?.isHighRisk === true ||
          result?.highRisk === true ||
          state.highRisk === true ||
          riskClass === 'high'),
      isProhibited:
        !open &&
        (result?.isProhibited === true ||
          result?.prohibited === true ||
          state.prohibited === true ||
          riskClass === 'prohibited'),
      obligations: open ? [] : asArray(result?.obligations),
      statusNotes: open ? [] : asArray(result?.statusNotes),
    },
    raw: {
      euAiAct: state,
      euFlowchart: flowchart,
      euCompliance: compliance,
      euComplianceChecks: complianceChecks,
      euResult: result,
    },
  };
}

function flatGdprAnswersFromState(gdprState) {
  if (!gdprState || typeof gdprState !== 'object') return {};
  if (gdprState.sectionAnswers && typeof gdprState.sectionAnswers === 'object') {
    return Object.assign({}, ...Object.values(gdprState.sectionAnswers).map(asObject));
  }
  if (gdprState.answers && typeof gdprState.answers === 'object') return gdprState.answers;
  if (gdprState.a && typeof gdprState.a === 'object') return gdprState.a;
  return {};
}

function commentsFromGdprState(gdprState) {
  if (!gdprState || typeof gdprState !== 'object') return {};
  if (gdprState.comments && typeof gdprState.comments === 'object') return gdprState.comments;
  if (gdprState.c && typeof gdprState.c === 'object') return gdprState.c;
  return {};
}

function sectionAnswersFromFlat(flatAnswers) {
  const sections = {};
  for (const section of DSGVO_SECTIONS) {
    sections[section.key] = {};
  }
  for (const [questionId, answer] of Object.entries(flatAnswers || {})) {
    const section = DSGVO_SECTIONS.find((s) =>
      asArray(s.questions).some((q) => q.id === questionId),
    );
    const key = section?.key || String(questionId).split('-')[0] || 'unknown';
    if (!sections[key]) sections[key] = {};
    sections[key][questionId] = answer;
  }
  return sections;
}

function compactDsgvoQuestionCatalog() {
  return DSGVO_SECTIONS.map((section) => ({
    key: section.key,
    title: DSGVO_SECTION_META[section.key]?.title || section.key,
    titleKey: DSGVO_SECTION_META[section.key]?.titleKey || '',
    intro: section.intro || '',
    introKey: section.introKey || '',
    questions: asArray(section.questions).map((q) => ({
      id: q.id,
      text: q.text || '',
      textKey: q.textKey || '',
      article: q.article || '',
      source: q.source || '',
      type: q.type || 'unknown',
      options: asArray(q.options).map((opt) => ({
        value: opt.v,
        label: opt.l || '',
        labelKey: opt.labelKey || '',
        article: opt.article || '',
      })),
      help: q.help || '',
      helpKey: q.helpKey || '',
      impact: stripFunctions(q.impact || {}),
      hasCondition: typeof q.condition === 'function',
      raw: stripFunctions(q),
    })),
  }));
}

/**
 * The stored risk level is derived from the answers. A value of an earlier version is replaced, so
 * no reader of the package takes an outdated "low" for the result; the answers stay as stored. A
 * completed check keeps the level of its completion, the present one stands in `scoring.riskLevel`.
 */
function withCurrentGdprRisk(snapshot) {
  const next = { ...snapshot };
  const cell = readJsonKey(snapshot, KEY_GDPR, null);
  if (cell?.riskLevel) next[KEY_GDPR] = JSON.stringify(withCurrentGdprRiskLevel(cell));
  const autosave = readJsonKey(snapshot, KEY_AUTOSAVE, null);
  if (autosave?.gdpr?.riskLevel)
    next[KEY_AUTOSAVE] = JSON.stringify({
      ...autosave,
      gdpr: withCurrentGdprRiskLevel(autosave.gdpr),
    });
  return next;
}

function buildGdprModule(project, snapshot, autosave) {
  const autosaveGdpr = autosave?.gdpr || null;
  const gdprCell = readJsonKey(snapshot, KEY_GDPR, null);
  const source = hasObjectData(autosaveGdpr) ? autosaveGdpr : gdprCell;
  const flatAnswers = flatGdprAnswersFromState(source);
  const sectionAnswers =
    source?.sectionAnswers && typeof source.sectionAnswers === 'object'
      ? source.sectionAnswers
      : sectionAnswersFromFlat(flatAnswers);
  const comments = commentsFromGdprState(source);
  const allQuestions = DSGVO_SECTIONS.flatMap((section) => asArray(section.questions));
  const hasAnswers = Object.values(flatAnswers).some((value) => {
    if (Array.isArray(value))
      return value.some((item) => item != null && String(item).trim() !== '');
    return value != null && String(value).trim() !== '';
  });
  const breakdown = generateScoreBreakdown(flatAnswers);
  const score = hasAnswers ? Math.round(breakdown.overallScore || 0) : 0;
  const processingRisk = breakdown.processingRiskLevel || 'not-evaluated';
  const riskLevel = hasAnswers ? breakdown.effectiveRiskLevel || processingRisk : 'not-evaluated';
  // The derivation of interface and reports; the criteria that are met travel with the flags.
  const flags = [
    ...breakdown.impactFlags,
    ...breakdown.dpia.criteria.map((criterion) => `wp248:${criterion}`),
  ];
  const recommendations = deriveGdprFindings(flatAnswers, breakdown).actions.map((action) =>
    localizedGdprAction(action, panelLanguage()),
  );

  return {
    status: Object.keys(flatAnswers).length > 0 ? project?.dsgvoStatus || 'partial' : 'not_started',
    format: 'riskfant.module.gdpr.v1',
    source: hasObjectData(autosaveGdpr)
      ? 'autosave.gdpr'
      : hasObjectData(gdprCell)
        ? 'riskfant.gdpr.v1'
        : 'empty',
    questionCatalog: compactDsgvoQuestionCatalog(),
    answers: flatAnswers,
    sectionAnswers,
    comments,
    currentSection: source?.section || source?.sec || source?.currentSection || null,
    progress: {
      overall: getOverallCompleteness(flatAnswers, allQuestions),
      bySection: DSGVO_SECTIONS.map((section) =>
        getSectionCompleteness(section.key, flatAnswers, allQuestions),
      ),
    },
    scoring: {
      totalScore: score,
      riskLevel,
      // Same value as the reports: a required DPIA raises the risk of the processing.
      processingRiskLevel: riskLevel,
      sectionScores: asObject(source?.sectionScores),
      triggeredFlags: flags,
      actionRecommendations: recommendations,
    },
    raw: {
      // The restore points travel once, in the snapshot the import reads.
      autosaveGdpr: withoutGdprRestorePoints(autosaveGdpr),
      gdprCell: withoutGdprRestorePoints(gdprCell),
    },
  };
}

/**
 * Measure management: its own export module with the full measure register
 * (not only a figure like `mitigationTracking` in the threats/summary
 * modules). The shared typed-link projection provides totals and the
 * traceable id sets per assessment module. `massnTrack`/`mitigationTracking`
 * stay in their modules.
 * @param {object|null} autosave
 * @returns {object}
 */
export function buildMeasuresModule(
  autosave,
  asOf = null,
  measureItems = null,
  measureSnapshot = null,
) {
  const sourceItems = Array.isArray(measureItems)
    ? measureItems
    : asArray(autosave?.measures?.items);
  const projection = projectAssessmentMeasures(sourceItems, {
    asOf: asOf || autosave?.exportDate || null,
    strict: true,
  });
  const items = projection.items.map((item) => {
    const copy = { ...item };
    delete copy.reportScope;
    return copy;
  });
  return {
    status: items.length > 0 ? 'normalized' : 'empty',
    format: 'riskfant.module.measures.v1',
    policyId: MEASURE_REPORT_POLICY_ID,
    policyVersion: MEASURE_REPORT_POLICY_VERSION,
    scopeSource: 'typed-links',
    asOf: measureSnapshot?.asOf || asOf || autosave?.exportDate || null,
    assessmentId: measureSnapshot?.assessmentId || null,
    systemId: measureSnapshot?.systemId || null,
    sourceMode: measureSnapshot?.sourceMode || (measureItems ? 'assessment-snapshot' : null),
    projectionHash: measureSnapshot?.projectionHash || null,
    total: projection.summary.total,
    open: projection.summary.active,
    overdue: projection.summary.overdue,
    byStatus: projection.summary.byStatus,
    items,
    links: items.flatMap((measure) =>
      asArray(measure?.links).map((link, linkIndex) => ({
        measureId: measure.id,
        linkIndex,
        ...link,
      })),
    ),
    reportScopes: Object.fromEntries(
      MEASURE_REPORT_MODULES.map((module) => [
        module,
        {
          count: projection.byModule[module].items.length,
          measureIds: projection.byModule[module].items.map((measure) => measure.id),
        },
      ]),
    ),
    unscopedMeasureIds: projection.unscopedItems.map((measure) => measure.id),
    diagnostics: Array.isArray(measureSnapshot?.diagnostics)
      ? measureSnapshot.diagnostics
      : projection.diagnostics,
  };
}

function buildProjectMeta(project) {
  return {
    name: String(project?.name || ''),
    createdAt: project?.createdAt || null,
    updatedAt: project?.updatedAt || null,
    packVersion: project?.packVersion || 'current',
    progress: {
      threatsReviewed: Number(project?.threatsReviewed) || 0,
      threatsTotal: Number(project?.threatsTotal) || 50,
      euAiActStatus: project?.eaiStatus || 'not_started',
      gdprStatus: project?.dsgvoStatus || 'not_started',
    },
    tags: Array.isArray(project?.tags) ? project.tags.slice() : [],
    riskClass: project?.riskClass || null,
    isGPAI: project?.isGPAI === true,
  };
}

async function buildAssessmentModules(
  project,
  snapshot,
  projectId,
  selectedModules,
  asOf = null,
  measureItems = null,
  measureSnapshot = null,
  riskModel = getActiveRiskModel(),
) {
  const stats = snapshotStats(snapshot);
  const autosave = readAutosaveFromSnapshot(snapshot);
  const threats = await buildThreatsModule(project, snapshot, projectId, riskModel);
  const allModules = {
    basis: buildBasisModule(autosave),
    versioning: buildVersioningModule(autosave),
    threats,
    summary: buildSummaryModule(threats, autosave, riskModel),
    compare: buildCompareModule(snapshot, autosave),
    euAiAct: buildEuAiActModule(project, autosave),
    gdpr: buildGdprModule(project, snapshot, autosave),
  };
  allModules.measures = buildMeasuresModule(autosave, asOf, measureItems, measureSnapshot);

  const modules = {};
  for (const id of selectedModules) {
    modules[id] = allModules[id];
  }

  modules.compatibility = {
    status: 'included',
    format: 'riskfant.module.compatibility.v1',
    snapshotKeyCount: stats.keyCount,
    snapshotApproximateBytes: stats.approximateBytes,
    snapshotIncluded: true,
  };

  return modules;
}

async function signAssessmentPayload(payload) {
  const signed = { ...payload, integrity: undefined };
  payload.integrity = {
    algorithm: 'SHA-256',
    covers: 'canonical payload without integrity',
    canonicalHash: await canonicalHash(signed),
  };
  return payload;
}

/** Internal notes of a measure: comments, history and ticket reference. */
const REGISTER_NOTE_FIELDS = Object.freeze(['comments', 'history', 'external']);

function measuresWithoutNotes(items) {
  return asArray(items).map((item) =>
    Object.fromEntries(
      Object.entries(asObject(item)).filter(([key]) => !REGISTER_NOTE_FIELDS.includes(key)),
    ),
  );
}

/**
 * Build the assessment package. Public for tests and DevTools inspection. The package carries the
 * complete stored state of the selected modules. `registerNotes: false` leaves out the comments, the
 * history and the ticket references of the measures register; the package says so in its scope.
 *
 * @param {string} projectId
 * @param {{modules?: string[], registerNotes?: boolean, workingFile?: object}} [options]
 *   `workingFile`: how often each browser wrote this working file (file-workspace-store.js)
 * @returns {Promise<{ok:true,payload:object,filename:string,stats:object}|{ok:false,reason:string}>}
 */
export async function buildAssessmentPackage(projectId, options = {}) {
  const listed = listProjects().find((p) => p.id === projectId);
  if (!listed) return { ok: false, reason: 'unknown-project' };

  const registerNotes = options.registerNotes !== false;
  const selectedModules = normalizeModuleSelection(options.modules);
  const omittedModules = MODULE_IDS.filter((id) => !selectedModules.includes(id));
  const snapshotRead = await readSnapshotForProject(projectId);
  if (!snapshotRead.ok) return snapshotRead;
  let rawSnapshot = snapshotRead.snapshot;
  // The package names the assessment as the portfolio does.
  const project = {
    ...listed,
    name: effectiveProjectName(listed.name, snapshotExportIdentity(rawSnapshot).systemName),
    // From the exported answers, not from the figure stored with the portfolio entry.
    dsgvoStatus: computeProjectMeta(rawSnapshot).dsgvoStatus,
  };
  const customizationDependency = await resolveOfflineCustomizationDependency(
    rawSnapshot,
    selectedModules,
  );
  if (!customizationDependency.ok) return customizationDependency;
  rawSnapshot = customizationDependency.snapshot || rawSnapshot;
  const projectRiskModel = await resolveAssessmentRiskModel(customizationDependency);
  let snapshot = withCurrentGdprRisk(
    buildScopedCompatibilitySnapshot(rawSnapshot, selectedModules),
  );
  if (selectedModules.includes('threats')) {
    const autosave = readAutosaveFromSnapshot(snapshot);
    snapshot = {
      ...snapshot,
      [KEY_AUTOSAVE]: JSON.stringify({
        ...autosave,
        riskModel: riskModelStamp(projectRiskModel),
      }),
    };
  }
  const exportedAt = nowIso();
  let measureItems = null;
  let measureSnapshot = null;
  if (selectedModules.includes(MEASURES_MODULE_ID)) {
    const { getMeasureProvider } = await import('../measures/measure-provider.js');
    const provider = await getMeasureProvider();
    const module = await import('../export/measure-export-snapshot.js');
    measureSnapshot = module.requireCompleteMeasureSnapshot(
      await module.collectMeasureExportSnapshot({
        provider,
        items: asArray(readAutosaveFromSnapshot(snapshot)?.measures?.items),
        assessmentId: null,
        asOf: exportedAt,
        strict: true,
        allowProviderAssessmentFallback: false,
      }),
    );
    const autosave = readAutosaveFromSnapshot(snapshot);
    const register = module.completeRegisterItems(measureSnapshot, autosave?.measures?.items);
    measureItems = registerNotes ? register : measuresWithoutNotes(register);
    snapshot = {
      ...snapshot,
      [KEY_AUTOSAVE]: JSON.stringify({
        ...autosave,
        measures: {
          ...(autosave.measures && typeof autosave.measures === 'object' ? autosave.measures : {}),
          items: measureItems,
        },
      }),
    };
  }
  const manifest = buildPackageManifest(selectedModules, customizationDependency, projectRiskModel);
  const payload = projectHandoverJson(
    {
      schemaVersion: PACKAGE_SCHEMA_VERSION,
      exportType: PACKAGE_EXPORT_TYPE,
      ...assessmentPackageReaderEnvelope(),
      exportedAt,
      origin: {
        status: 'supported-export',
        buildBrand: brand?.meta?.id || 'unknown',
        note: 'Portable assessment package. Reimport creates a new portfolio assessment and reports catalog conflicts without overwriting the current catalog.',
      },
      app: {
        name: brand?.meta?.appName || 'riskfant',
        brand: brand?.meta?.id || 'riskfant',
        version: brand?.meta?.version || '',
      },
      project: buildScopedProjectMeta(project, selectedModules),
      scope: {
        modules: selectedModules,
        availableModules: MODULE_IDS.slice(),
        omittedModules,
        mode:
          selectedModules.length === MODULE_IDS.length ? 'full-reimportable' : 'selected-module',
        catalogMode: manifest.catalogMode,
        dependencies: manifest.dependencies,
        catalogBehavior: 'normalized-catalog-report-only-on-import',
        compatibilitySnapshot: 'scoped-to-selected-modules-for-offline-reimport',
        ...(selectedModules.includes(MEASURES_MODULE_ID)
          ? registerNotes
            ? { registerNotes: 'included' }
            : { registerNotes: 'omitted', omittedRegisterFields: REGISTER_NOTE_FIELDS.slice() }
          : {}),
        encrypted: false,
      },
      manifest,
      ...(options.workingFile ? { workingFile: options.workingFile } : {}),
      importHints: {
        restoreMode: 'create-new-portfolio-project',
        overwriteExistingProject: false,
        catalogConflictPolicy: 'report-only',
      },
      modules: await buildAssessmentModules(
        project,
        snapshot,
        projectId,
        selectedModules,
        exportedAt,
        measureItems,
        measureSnapshot,
        projectRiskModel,
      ),
      compat: {
        snapshot,
      },
      integrity: null,
    },
  );

  await signAssessmentPayload(payload);

  // Same Assessment-ID as the assessment's own reports.
  const filenameIdentity = snapshotExportIdentity(rawSnapshot, {
    projectName: project.name,
    projectId,
  });
  return {
    ok: true,
    payload,
    stats: snapshotStats(snapshot),
    filenameIdentity,
    filename: buildFilename(exportFileLabel(null, 'assessmentPackage'), 'json', {
      ...filenameIdentity,
      now: exportedAt,
    }),
  };
}

export async function exportAssessmentPackage(projectId, options = {}) {
  const built = await buildAssessmentPackage(projectId, options);
  if (!built.ok) return built;
  const file = packageFileText(built.payload);
  if (!file.ok) return file;
  downloadBlob(new Blob([file.text], { type: 'application/json' }), built.filename);
  return { ok: true, filename: built.filename, stats: built.stats };
}

/** True for a private-key file of the current vault schema. */
function isVaultPrivateKeyPayload(value) {
  return (
    Boolean(value) &&
    value.exportType === PACKAGE_VAULT_PRIVATE_KEY_TYPE &&
    value.schemaVersion === PACKAGE_VAULT_SCHEMA_VERSION
  );
}

async function makeVaultKeyId(publicKeyJwk) {
  return (await sha256Hex(canonicalStringify(publicKeyJwk))).slice(0, 24);
}

async function buildAssessmentVaultKeyPair() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSA-OAEP',
      modulusLength: VAULT_RSA_MODULUS_LENGTH,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['wrapKey', 'unwrapKey'],
  );
  const publicKey = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const privateKey = await crypto.subtle.exportKey('jwk', keyPair.privateKey);
  const keyId = await makeVaultKeyId(publicKey);
  return { keyId, publicKey, privateKey, cryptoKeys: keyPair };
}

// Vault and key carry the identity of the packaged assessment.
function payloadFilenameIdentity(payload, projectId = '') {
  return snapshotExportIdentity(payload?.compat?.snapshot, {
    projectName: payload?.project?.name,
    projectId,
  });
}

function privateKeyFileName(identity, options = {}) {
  return buildFilename(exportFileLabel(null, 'assessmentVaultKey'), 'json', {
    ...identity,
    ...options,
  });
}

function vaultFileName(identity, options = {}) {
  return buildFilename(exportFileLabel(null, 'assessmentVault'), VAULT_FILE_EXTENSION, {
    ...identity,
    ...options,
  });
}

function workingAssessmentFileName(projectName) {
  return workingFileName(slugify(projectName), 'file');
}

function workingVaultFileName(projectName) {
  return workingFileName(slugify(projectName), 'vault');
}

function workingPrivateKeyFileName(projectName) {
  return workingFileName(slugify(projectName), 'key');
}

function filePickerAvailable() {
  return typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function';
}

function isPickerAbort(err) {
  return err?.name === 'AbortError';
}

function workspacePickerTypes(description) {
  return [
    {
      description,
      accept: { 'application/json': ['.json'] },
    },
  ];
}

async function writeTextToPickedHandle(handle, text) {
  const writable = await handle.createWritable();
  let closed = false;
  try {
    await writable.write(text);
    await writable.close();
    closed = true;
  } catch (err) {
    if (!closed && typeof writable.abort === 'function') {
      try {
        await writable.abort();
      } catch {
        /* best effort */
      }
    }
    throw err;
  }
}

async function pickJsonWriteHandle(suggestedName, description) {
  if (!filePickerAvailable()) return { ok: false, reason: 'file-picker-unavailable' };
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName,
      types: workspacePickerTypes(description),
      excludeAcceptAllOption: false,
    });
    return { ok: true, handle };
  } catch (err) {
    if (isPickerAbort(err)) return { ok: false, reason: 'cancelled' };
    console.warn('[assessment-package] save picker failed:', err);
    return { ok: false, reason: 'picker-failed', error: err };
  }
}

async function prepareImportedPackagePayloadForStorage(payload, nameOverride, encrypted = false) {
  if (!payload || payload.exportType !== PACKAGE_EXPORT_TYPE) {
    return { ok: false, reason: 'invalid-payload' };
  }
  const next = cloneJson(payload);
  const desiredName = String(nameOverride || next.project?.name || 'Import').trim() || 'Import';
  next.project = {
    ...(next.project || {}),
    name: desiredName,
  };
  const nextScope = {
    ...(next.scope || {}),
    encrypted,
  };
  if (encrypted) {
    nextScope.encryptionLayer = PACKAGE_VAULT_EXPORT_TYPE;
  } else {
    delete nextScope.encryptionLayer;
  }
  next.scope = nextScope;
  next.integrity = null;
  const dependency = await resolveOfflineCustomizationDependency(
    next.compat?.snapshot || {},
    next.scope?.modules,
    next,
  );
  if (!dependency.ok) return dependency;
  next.compat = {
    ...(next.compat || {}),
    snapshot: dependency.snapshot || next.compat?.snapshot || {},
  };
  await signAssessmentPayload(next);
  return { ok: true, payload: next };
}

async function encryptAssessmentPackagePayloadWithKeyMaterial(
  payload,
  keyMaterial,
  stats = null,
  filenames = null,
) {
  const exportedAt = nowIso();
  const contentKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, [
    'encrypt',
    'decrypt',
  ]);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cipherBytes = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, contentKey, jsonToBytes(payload)),
  );
  const wrappedKey = new Uint8Array(
    await crypto.subtle.wrapKey('raw', contentKey, keyMaterial.cryptoPublicKey, {
      name: 'RSA-OAEP',
    }),
  );

  const vault = {
    schemaVersion: PACKAGE_VAULT_SCHEMA_VERSION,
    exportType: PACKAGE_VAULT_EXPORT_TYPE,
    exportedAt,
    origin: {
      status: 'supported-export',
      buildBrand: brand?.meta?.id || 'unknown',
      note: 'Portable encrypted assessment vault. The matching private-key file is required for decryption and reimport.',
    },
    app: payload.app,
    vault: {
      format: 'riskfant.vault.portable-json.v1',
      database: 'single-file-record-store',
      keyId: keyMaterial.keyId,
      crypto: {
        contentEncryption: 'AES-256-GCM',
        keyWrap: VAULT_KEY_WRAP_ALGORITHM,
      },
      privateKeyRequired: true,
    },
    records: [
      {
        id: `assessment:${keyMaterial.keyId}`,
        type: 'assessment-package',
        projectName: payload.project?.name || '',
        exportedAt: payload.exportedAt,
        scope: payload.scope,
        payloadIntegrity: payload.integrity,
        wrappedKey: bytesToBase64(wrappedKey),
        iv: bytesToBase64(iv),
        cipherText: bytesToBase64(cipherBytes),
      },
    ],
  };

  const privateKeyPayload = {
    schemaVersion: PACKAGE_VAULT_SCHEMA_VERSION,
    exportType: PACKAGE_VAULT_PRIVATE_KEY_TYPE,
    createdAt: exportedAt,
    keyId: keyMaterial.keyId,
    algorithm: VAULT_KEY_WRAP_ALGORITHM,
    warning:
      'Keep this private key separate from the vault. Whoever has both files can decrypt the assessment.',
    publicKey: keyMaterial.publicKey,
    privateKey: keyMaterial.privateKey,
  };

  return {
    ok: true,
    vault,
    privateKey: privateKeyPayload,
    filenames: filenames || {
      vault: vaultFileName(payloadFilenameIdentity(payload), { now: exportedAt }),
      privateKey: privateKeyFileName(payloadFilenameIdentity(payload), { now: exportedAt }),
    },
    packagePayload: payload,
    stats: stats || snapshotStats(payload.compat?.snapshot || {}),
  };
}

export async function buildEncryptedAssessmentVault(projectId, options = {}) {
  if (!cryptoAvailable()) return { ok: false, reason: 'webcrypto-unavailable' };

  const { keyId, publicKey, privateKey, cryptoKeys } = await buildAssessmentVaultKeyPair();
  return buildEncryptedAssessmentVaultWithKeyMaterial(
    projectId,
    {
      keyId,
      publicKey,
      privateKey,
      cryptoPublicKey: cryptoKeys.publicKey,
    },
    options,
  );
}

async function importVaultPublicKeyFromPrivateKeyPayload(privateKeyPayload) {
  if (!isVaultPrivateKeyPayload(privateKeyPayload)) {
    return { ok: false, reason: 'invalid-private-key' };
  }
  if (!privateKeyPayload.publicKey || !privateKeyPayload.privateKey) {
    return { ok: false, reason: 'invalid-private-key' };
  }

  try {
    const keyId = await makeVaultKeyId(privateKeyPayload.publicKey);
    if (privateKeyPayload.keyId && privateKeyPayload.keyId !== keyId) {
      return { ok: false, reason: 'key-mismatch' };
    }
    const cryptoPublicKey = await crypto.subtle.importKey(
      'jwk',
      privateKeyPayload.publicKey,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['wrapKey'],
    );
    return {
      ok: true,
      keyId,
      publicKey: privateKeyPayload.publicKey,
      privateKey: privateKeyPayload.privateKey,
      cryptoPublicKey,
    };
  } catch (err) {
    console.warn('[assessment-package] vault public key import failed:', err);
    return { ok: false, reason: 'invalid-private-key' };
  }
}

async function buildEncryptedAssessmentVaultWithKeyMaterial(
  projectId,
  keyMaterial,
  options = {},
) {
  const built = await buildAssessmentPackage(projectId, options);
  if (!built.ok) return built;

  const payload = cloneJson(built.payload);
  payload.scope = {
    ...payload.scope,
    encrypted: true,
    encryptionLayer: PACKAGE_VAULT_EXPORT_TYPE,
  };
  payload.integrity = null;
  await signAssessmentPayload(payload);

  return encryptAssessmentPackagePayloadWithKeyMaterial(payload, keyMaterial, built.stats, {
    vault: vaultFileName(built.filenameIdentity || payloadFilenameIdentity(payload, projectId)),
    privateKey: privateKeyFileName(
      built.filenameIdentity || payloadFilenameIdentity(payload, projectId),
    ),
  });
}

export async function buildEncryptedAssessmentVaultWithKey(
  projectId,
  privateKeyPayload,
  options = {},
) {
  if (!cryptoAvailable()) return { ok: false, reason: 'webcrypto-unavailable' };

  const keyMaterial = await importVaultPublicKeyFromPrivateKeyPayload(privateKeyPayload);
  if (!keyMaterial.ok) return keyMaterial;
  return buildEncryptedAssessmentVaultWithKeyMaterial(projectId, keyMaterial, options);
}

export async function exportEncryptedAssessmentVault(projectId, options = {}) {
  const built = await buildEncryptedAssessmentVault(projectId, options);
  if (!built.ok) return built;
  const file = packageFileText(built.vault);
  if (!file.ok) return file;

  downloadBlob(new Blob([file.text], { type: 'application/json' }), built.filenames.vault);
  downloadBlob(
    new Blob([JSON.stringify(built.privateKey, null, 2)], { type: 'application/json' }),
    built.filenames.privateKey,
  );
  return {
    ok: true,
    filenames: built.filenames,
    stats: built.stats,
  };
}

/** File state of an assessment just imported from the payload that was written to its file. */
async function importedFileState(projectId, payload) {
  return {
    hash: payload.integrity.canonicalHash,
    content: await storedContentHash(projectId),
    saves: payload.workingFile?.saves || {},
  };
}

export async function saveAssessmentPackagePayloadAsWorkspaceFile(payload, nameOverride) {
  const resolvedName = resolveNameConflict(
    String(nameOverride || payload?.project?.name || 'Import').trim() || 'Import',
  ).name;
  const prepared = await prepareImportedPackagePayloadForStorage(payload, resolvedName, false);
  if (!prepared.ok) return prepared;
  const file = packageFileText(prepared.payload);
  if (!file.ok) return file;

  const suggestedName = workingAssessmentFileName(prepared.payload.project?.name);
  const picked = await pickJsonWriteHandle(
    suggestedName,
    'riskfant assessment working file',
  );
  if (!picked.ok) return picked;

  // First the file: choosing an existing one has emptied it, and it may be the only copy of the package.
  try {
    await writeTextToPickedHandle(picked.handle, file.text);
  } catch (err) {
    console.warn('[assessment-package] workspace file write failed:', err);
    return { ok: false, reason: 'write-failed', error: err };
  }
  const committed = await commitAssessmentPackageImport(prepared.payload, resolvedName);
  if (!committed.ok) return committed;

  try {
    await rememberWorkspaceHandle(committed.project.id, picked.handle, {
      kind: HANDLE_KIND,
      state: await importedFileState(committed.project.id, prepared.payload),
    });
  } catch (err) {
    console.warn('[assessment-package] workspace handle link failed:', err);
    try {
      await deleteProject(committed.project.id);
    } catch {
      /* tolerated */
    }
    try {
      await deleteWorkspaceHandle(committed.project.id);
    } catch {
      /* tolerated */
    }
    return { ok: false, reason: 'handle-link-failed', error: err };
  }

  const project = getProject(committed.project.id) || committed.project;
  return {
    ok: true,
    filename: picked.handle.name || suggestedName,
    project,
    stats: snapshotStats(prepared.payload.compat?.snapshot || {}),
  };
}

export async function saveAssessmentPackagePayloadAsEncryptedVault(
  payload,
  nameOverride,
  options = {},
) {
  if (!cryptoAvailable()) return { ok: false, reason: 'webcrypto-unavailable' };

  const resolvedName = resolveNameConflict(
    String(nameOverride || payload?.project?.name || 'Import').trim() || 'Import',
  ).name;
  const prepared = await prepareImportedPackagePayloadForStorage(payload, resolvedName, true);
  if (!prepared.ok) return prepared;

  const { keyId, publicKey, privateKey, cryptoKeys } = await buildAssessmentVaultKeyPair();
  const projectName = prepared.payload.project?.name || 'Import';
  const built = await encryptAssessmentPackagePayloadWithKeyMaterial(
    prepared.payload,
    {
      keyId,
      publicKey,
      privateKey,
      cryptoPublicKey: cryptoKeys.publicKey,
    },
    snapshotStats(prepared.payload.compat?.snapshot || {}),
    {
      vault: workingVaultFileName(projectName),
      privateKey: workingPrivateKeyFileName(projectName),
    },
  );
  if (!built.ok) return built;
  const file = packageFileText(built.vault);
  if (!file.ok) return file;

  const pickedVault = await pickJsonWriteHandle(
    built.filenames.vault,
    'riskfant encrypted assessment vault',
  );
  if (!pickedVault.ok) return pickedVault;

  if (typeof options.onVaultPicked === 'function') {
    const proceed = await options.onVaultPicked({
      vaultFileName: pickedVault.handle.name || built.filenames.vault,
      privateKeyFileName: built.filenames.privateKey,
    });
    if (!proceed) return { ok: false, reason: 'cancelled' };
  }

  const pickedKey = await pickJsonWriteHandle(
    built.filenames.privateKey,
    'riskfant vault private key',
  );
  if (!pickedKey.ok) return pickedKey;

  if (typeof options.onPrivateKeyPicked === 'function') {
    options.onPrivateKeyPicked({
      vaultFileName: pickedVault.handle.name || built.filenames.vault,
      privateKeyFileName: pickedKey.handle.name || built.filenames.privateKey,
    });
  }

  // First the files, as for an open working file.
  try {
    await writeTextToPickedHandle(pickedKey.handle, JSON.stringify(built.privateKey, null, 2));
    await writeTextToPickedHandle(pickedVault.handle, file.text);
  } catch (err) {
    console.warn('[assessment-package] vault write failed:', err);
    return { ok: false, reason: 'write-failed', error: err };
  }
  const committed = await commitAssessmentPackageImport(prepared.payload, resolvedName);
  if (!committed.ok) return committed;

  try {
    await rememberWorkspaceHandle(committed.project.id, pickedVault.handle, {
      kind: ENCRYPTED_HANDLE_KIND,
      privateKey: built.privateKey,
      privateKeyFileName: pickedKey.handle.name || built.filenames.privateKey,
      state: await importedFileState(committed.project.id, prepared.payload),
    });
  } catch (err) {
    console.warn('[assessment-package] vault handle link failed:', err);
    try {
      await deleteProject(committed.project.id);
    } catch {
      /* tolerated */
    }
    try {
      await deleteWorkspaceHandle(committed.project.id);
    } catch {
      /* tolerated */
    }
    return { ok: false, reason: 'handle-link-failed', error: err };
  }

  const project = getProject(committed.project.id) || committed.project;
  return {
    ok: true,
    filenames: {
      vault: pickedVault.handle.name || built.filenames.vault,
      privateKey: pickedKey.handle.name || built.filenames.privateKey,
    },
    project,
    stats: built.stats,
  };
}

async function decryptAssessmentVaultLabPayload(vault, privateKeyPayload) {
  if (!cryptoAvailable()) return { ok: false, reason: 'webcrypto-unavailable' };
  if (
    !vault ||
    vault.exportType !== PACKAGE_VAULT_EXPORT_TYPE ||
    vault.schemaVersion !== PACKAGE_VAULT_SCHEMA_VERSION
  ) {
    return { ok: false, reason: 'not-assessment-vault' };
  }
  if (!isVaultPrivateKeyPayload(privateKeyPayload)) {
    return { ok: false, reason: 'invalid-private-key' };
  }
  if (
    vault.vault?.keyId &&
    privateKeyPayload.keyId &&
    vault.vault.keyId !== privateKeyPayload.keyId
  ) {
    return { ok: false, reason: 'key-mismatch' };
  }
  const record = Array.isArray(vault.records)
    ? vault.records.find((entry) => entry?.type === 'assessment-package')
    : null;
  if (!record) return { ok: false, reason: 'invalid-shape' };

  const wrappedKey = base64ToBytes(record.wrappedKey);
  const iv = base64ToBytes(record.iv);
  const cipherText = base64ToBytes(record.cipherText);
  if (!wrappedKey || !iv || !cipherText) return { ok: false, reason: 'invalid-shape' };

  try {
    const privateKey = await crypto.subtle.importKey(
      'jwk',
      privateKeyPayload.privateKey,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['unwrapKey'],
    );
    const contentKey = await crypto.subtle.unwrapKey(
      'raw',
      wrappedKey,
      privateKey,
      { name: 'RSA-OAEP' },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    const plain = new Uint8Array(
      await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, contentKey, cipherText),
    );
    const payload = bytesToJson(plain);
    const validation = await validateAssessmentPackageLabPayload(payload);
    if (!validation.ok) return validation;
    return { ok: true, payload: validation.payload };
  } catch (err) {
    console.warn('[assessment-package] vault decrypt failed:', err);
    return { ok: false, reason: 'decrypt-failed' };
  }
}

/**
 * Verify that a vault/private-key pair can be decrypted back to the expected
 * signed assessment payload. Working-file creation and continuous encrypted
 * saves call this after disk readback, so a partial or mismatched two-file
 * write never becomes linked as a healthy assessment.
 */
export async function verifyEncryptedAssessmentVault(vault, privateKeyPayload, options = {}) {
  const decrypted = await decryptAssessmentVaultLabPayload(vault, privateKeyPayload);
  if (!decrypted.ok) return decrypted;

  const expectedCanonicalHash = String(options.expectedCanonicalHash || '');
  const actualCanonicalHash = String(decrypted.payload?.integrity?.canonicalHash || '');
  if (expectedCanonicalHash && actualCanonicalHash !== expectedCanonicalHash) {
    return {
      ok: false,
      reason: 'vault-payload-mismatch',
      expectedCanonicalHash,
      actualCanonicalHash,
    };
  }
  return decrypted;
}

async function validateAssessmentPackageLabPayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, reason: 'invalid-shape' };
  }
  if (parsed.exportType !== PACKAGE_EXPORT_TYPE) {
    return { ok: false, reason: 'not-assessment-package' };
  }
  const readerDecision = checkAssessmentPackageReaderRequirements(parsed);
  if (readerDecision) return readerDecision;
  if (!parsed.project || typeof parsed.project !== 'object') {
    return { ok: false, reason: 'invalid-shape' };
  }
  if (
    !parsed.compat ||
    !parsed.compat.snapshot ||
    typeof parsed.compat.snapshot !== 'object'
  ) {
    return { ok: false, reason: 'invalid-shape' };
  }
  const actualHash = parsed.integrity?.canonicalHash;
  if (typeof actualHash !== 'string' || !actualHash.startsWith('sha256:')) {
    return { ok: false, reason: 'missing-integrity' };
  }

  const signed = { ...parsed, integrity: undefined };
  const expectedHash = await canonicalHash(signed);
  if (expectedHash !== actualHash) {
    return { ok: false, reason: 'checksum-fail' };
  }
  const dependency = await resolveOfflineCustomizationDependency(
    parsed.compat.snapshot,
    parsed.scope?.modules,
    parsed,
  );
  if (!dependency.ok) return dependency;
  const normalizedParsed =
    dependency.snapshot === parsed.compat.snapshot
      ? parsed
      : {
          ...parsed,
          compat: { ...parsed.compat, snapshot: dependency.snapshot },
        };
  const declaredDependency = parsed.manifest?.customizationProfileDependency;
  const declaredModules = asArray(parsed.manifest?.modules);
  const dependencySnapshotDeclared = (dependency.requiredBy || []).every((moduleId) =>
    asArray(declaredModules.find((module) => module?.id === moduleId)?.snapshotKeys).includes(
      dependency.snapshotKey,
    ),
  );
  const declarationMatches = dependency.present
    ? declaredDependency?.status === 'included' &&
      Array.isArray(declaredDependency.requiredBy) &&
      declaredDependency.requiredBy.length === dependency.requiredBy.length &&
      dependency.requiredBy.every(
        (moduleId, index) => declaredDependency.requiredBy[index] === moduleId,
      ) &&
      declaredDependency.snapshotKey === dependency.snapshotKey &&
      declaredDependency.schemaVersion === dependency.profile.schemaVersion &&
      declaredDependency.profileId === dependency.profile.profileId &&
      declaredDependency.profileVersion === dependency.profile.profileVersion &&
      declaredDependency.fingerprint === dependency.profile.provenance.fingerprint &&
      dependencySnapshotDeclared
    : declaredDependency == null;
  if (!declarationMatches) {
    return { ok: false, reason: 'invalid-customization-profile-dependency' };
  }
  const expectedRiskModel = await resolveAssessmentRiskModel(dependency);
  const threatsIncluded = asArray(parsed.manifest?.selectedModules).includes('threats');
  if (threatsIncluded) {
    const moduleRiskModel = parsed.modules?.threats?.riskModel;
    const autosaveRiskModel = readAutosaveFromSnapshot(parsed.compat.snapshot)?.riskModel;
    const strictDependency = dependency.present === true;
    // Every package with threats declares its risk model in the module and in
    // the autosave cell; a missing or different declaration is rejected.
    if (
      !riskModelDeclarationMatches(moduleRiskModel, expectedRiskModel) ||
      !riskModelDeclarationMatches(autosaveRiskModel, expectedRiskModel) ||
      (strictDependency &&
        !riskModelDeclarationMatches(declaredDependency?.riskModel, expectedRiskModel))
    ) {
      return {
        ok: false,
        reason: strictDependency
          ? 'invalid-customization-profile-dependency'
          : 'invalid-risk-model-dependency',
      };
    }
  }
  if (normalizedParsed !== parsed) {
    await signAssessmentPayload(normalizedParsed);
  }
  return { ok: true, payload: normalizedParsed };
}

function readFileAsText(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('read-failed'));
    reader.readAsText(file, 'utf-8');
  });
}

/**
 * Largest package / vault file the import dialog reads (same hard parser
 * guard as the module state imports). Checked before reading the file.
 */
export const ASSESSMENT_PACKAGE_IMPORT_MAX_BYTES = MODULE_STATE_JSON_TOTAL_MAX_BYTES;

function packageFileTooLarge(file) {
  const size = Number(file?.size);
  if (!Number.isFinite(size) || size <= ASSESSMENT_PACKAGE_IMPORT_MAX_BYTES) return null;
  return {
    ok: false,
    reason: 'size-limit',
    details: { maxMb: formatMegabytes(ASSESSMENT_PACKAGE_IMPORT_MAX_BYTES) },
  };
}

/**
 * Text of a package, vault or working file. The texts of an assessment stand in a package several
 * times; a file the import would refuse for its size is never written.
 * @returns {{ ok: true, text: string } | { ok: false, reason: 'size-limit', details: object }}
 */
export function packageFileText(payload) {
  const text = JSON.stringify(payload, null, 2);
  return packageFileTooLarge(new Blob([text])) || { ok: true, text };
}

// The envelope of an encrypted file and the save counters, which the file gets when it is written.
const WORKING_FILE_RESERVE_BYTES = 64 * 1024;

/**
 * Can this assessment be written to a working file? Asked before a location is chosen: the browser
 * empties an existing file as soon as it is chosen.
 */
export async function checkWorkingFile(projectId, { encrypted = false } = {}) {
  const built = await buildAssessmentPackage(projectId);
  if (!built.ok) return built;
  // The encrypted package is stored in Base64.
  const size = encrypted
    ? (jsonToBytes(built.payload).length * 4) / 3
    : new Blob([JSON.stringify(built.payload, null, 2)]).size;
  return packageFileTooLarge({ size: size + WORKING_FILE_RESERVE_BYTES }) || { ok: true };
}

/**
 * Another application file (combined JSON, project file, EU/GDPR state,
 * catalog, recovery backup) chosen in the package dialog: name its kind and
 * route instead of a generic "not a package".
 */
function packageWrongKind(parsed) {
  const kind = detectAppFileKind(parsed);
  if (kind === APP_FILE_KINDS.ASSESSMENT_PACKAGE || kind === APP_FILE_KINDS.UNKNOWN) return null;
  return { ok: false, reason: 'wrong-format', details: { kind } };
}

export async function parseAssessmentPackageLabFile(file) {
  if (!file) return { ok: false, reason: 'no-file' };
  const tooLarge = packageFileTooLarge(file);
  if (tooLarge) return tooLarge;
  let text;
  try {
    text = await readFileAsText(file);
  } catch (err) {
    console.warn('[assessment-package] file read failed:', err);
    return { ok: false, reason: 'read-failed' };
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON at all, distinct from JSON of the wrong shape.
    return { ok: false, reason: 'not-json' };
  }

  const wrongKind = packageWrongKind(parsed);
  if (wrongKind) return wrongKind;
  const validation = await validateAssessmentPackageLabPayload(parsed);
  if (!validation.ok) return validation;
  const report = await buildAssessmentPackageImportReport(validation.payload);
  return { ok: true, payload: validation.payload, report, file };
}

export async function parseAssessmentVaultLabFiles(vaultFile, privateKeyFile) {
  if (!vaultFile) return { ok: false, reason: 'no-file' };
  if (!privateKeyFile) return { ok: false, reason: 'private-key-required' };

  let vaultText;
  let keyText;
  try {
    [vaultText, keyText] = await Promise.all([
      readFileAsText(vaultFile),
      readFileAsText(privateKeyFile),
    ]);
  } catch (err) {
    console.warn('[assessment-package] vault file read failed:', err);
    return { ok: false, reason: 'read-failed' };
  }

  let vault;
  let privateKey;
  try {
    vault = JSON.parse(vaultText);
    privateKey = JSON.parse(keyText);
  } catch {
    // Not JSON at all, distinct from JSON of the wrong shape.
    return { ok: false, reason: 'not-json' };
  }

  const decrypted = await verifyEncryptedAssessmentVault(vault, privateKey);
  if (!decrypted.ok) return decrypted;
  const report = await buildAssessmentPackageImportReport(decrypted.payload);
  return {
    ok: true,
    payload: decrypted.payload,
    report,
    file: vaultFile,
    vault,
    privateKey,
  };
}

export async function parseAssessmentImportLabFiles(file, privateKeyFile) {
  if (!file) return { ok: false, reason: 'no-file' };
  const tooLarge = packageFileTooLarge(file);
  if (tooLarge) return tooLarge;

  let text;
  try {
    text = await readFileAsText(file);
  } catch (err) {
    console.warn('[assessment-package] import file read failed:', err);
    return { ok: false, reason: 'read-failed' };
  }

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    // Not JSON at all, distinct from JSON of the wrong shape.
    return { ok: false, reason: 'not-json' };
  }

  if (parsed?.exportType === PACKAGE_VAULT_EXPORT_TYPE) {
    if (!privateKeyFile) return { ok: false, reason: 'private-key-required' };
    return parseAssessmentVaultLabFiles(file, privateKeyFile);
  }

  const wrongKind = packageWrongKind(parsed);
  if (wrongKind) return wrongKind;
  const validation = await validateAssessmentPackageLabPayload(parsed);
  if (!validation.ok) return validation;
  const report = await buildAssessmentPackageImportReport(validation.payload);
  return { ok: true, payload: validation.payload, report, file };
}

export async function buildAssessmentPackageImportReport(payload) {
  const originalSnapshot = payload?.compat?.snapshot || {};
  const selectedModules = normalizeModuleSelection(payload?.scope?.modules);
  const customizationDependency = await resolveOfflineCustomizationDependency(
    originalSnapshot,
    selectedModules,
    payload,
  );
  if (!customizationDependency.ok) {
    throw Object.assign(new Error(customizationDependency.reason), customizationDependency);
  }
  const snapshot = buildScopedCompatibilitySnapshot(
    customizationDependency.snapshot || originalSnapshot,
    selectedModules,
  );
  const incomingCatalog = payload?.modules?.threats?.activeCatalog?.catalog || null;
  const incomingCatalogMeta =
    payload?.modules?.threats?.activeCatalog?.meta || compactCatalogMeta(incomingCatalog);
  const incomingHash =
    payload?.modules?.threats?.activeCatalog?.canonicalHash ||
    (incomingCatalog ? await canonicalHash(incomingCatalog) : null);
  const threatProfile = payload?.modules?.threats?.threatProfile || {
    status: 'none',
    source: 'none',
    applied: false,
    profileIds: [],
    profileLabels: [],
    selectedSystemTypes: [],
    counts: null,
    manualOverrideCount: 0,
  };

  let currentCatalog = null;
  try {
    currentCatalog = getCatalog();
  } catch {
    currentCatalog = null;
  }
  const currentHash = currentCatalog ? await canonicalHash(currentCatalog) : null;
  const catalogConflict = Boolean(incomingHash && currentHash && incomingHash !== currentHash);
  const proposedName = payload?.project?.name || 'Import';
  const nameResolution = resolveNameConflict(proposedName);
  const omittedModules = new Set(asArray(payload?.scope?.omittedModules));
  const modules = Object.fromEntries(
    MODULE_IDS.map((id) => [
      id,
      payload?.modules?.[id]?.status || (omittedModules.has(id) ? 'omitted' : 'unknown'),
    ]),
  );
  modules.compatibility = payload?.modules?.compatibility?.status || 'unknown';

  return {
    project: {
      proposedName,
      resolvedName: nameResolution.name,
      nameAdjusted: nameResolution.adjusted,
      exportedAt: payload?.exportedAt || null,
      sourceBrand: payload?.app?.brand || payload?.origin?.buildBrand || 'unknown',
    },
    catalog: {
      conflict: catalogConflict,
      policy: 'current-catalog-not-overwritten',
      incoming: {
        ...incomingCatalogMeta,
        canonicalHash: incomingHash,
      },
      current: currentCatalog
        ? {
            ...compactCatalogMeta(currentCatalog),
            canonicalHash: currentHash,
          }
        : null,
    },
    snapshot: {
      ...snapshotStats(snapshot),
      originalKeyCount: snapshotStats(originalSnapshot).keyCount,
      scopeFiltered: !hasFullModuleScope(selectedModules),
    },
    manifest: payload?.manifest
      ? {
          format: payload.manifest.format || null,
          catalogMode: payload.manifest.catalogMode || payload?.scope?.catalogMode || null,
          reimportMode: payload.manifest.reimportMode || null,
          selectedModules: asArray(payload.manifest.selectedModules),
          omittedModules: asArray(payload.manifest.omittedModules),
        }
      : null,
    modules,
    threatProfile: {
      status: threatProfile.status || 'none',
      source: threatProfile.source || 'none',
      applied: threatProfile.applied === true,
      selectedSystemTypes: asArray(threatProfile.selectedSystemTypes),
      profileIds: asArray(threatProfile.profileIds),
      profileLabels: asArray(threatProfile.profileLabels),
      counts: threatProfile.counts || null,
      manualOverrideCount: Number(threatProfile.manualOverrideCount) || 0,
    },
    warnings: [...(payload?.modules?.threats?.activeCatalog?.validationWarnings || [])],
  };
}

function keepAssessmentSnapshotKeys(snapshot) {
  const clean = {};
  let filtered = 0;
  for (const [key, value] of Object.entries(snapshot || {})) {
    if (!isProjectStorageKey(key)) {
      filtered += 1;
      continue;
    }
    clean[key] = String(value);
  }
  return { clean, filtered };
}

/** Cells of an assessment taken from a checked package, `{ snapshot, filtered }`. */
export function snapshotOfPackage(payload) {
  const { clean, filtered } = keepAssessmentSnapshotKeys(
    buildScopedCompatibilitySnapshot(
      payload.compat?.snapshot || {},
      normalizeModuleSelection(payload.scope?.modules),
    ),
  );
  return { filtered, snapshot: clean };
}

/** Snapshot whose document carries the name the imported assessment gets in the portfolio. */
function snapshotNamed(snapshot, name) {
  const autosave = readAutosaveFromSnapshot(snapshot);
  if (!Object.keys(autosave).length) return snapshot;
  return { ...snapshot, [KEY_AUTOSAVE]: JSON.stringify(withDocumentProjectName(autosave, name)) };
}

/** Snapshot of a new entry of the portfolio: a copy does not take over the release of its original. */
export function snapshotOfCopy(snapshot) {
  const doc = readAutosaveFromSnapshot(snapshot);
  if (!doc.oversight?.release) return snapshot;
  const others = listProjects().map((project) => {
    const stored = readSnapshotForMutation(project.id);
    return stored.ok ? readAutosaveFromSnapshot(stored.snapshot) : {};
  });
  const copy = withoutCopiedRelease(doc, others);
  return copy === doc ? snapshot : { ...snapshot, [KEY_AUTOSAVE]: JSON.stringify(copy) };
}

/**
 * Create the imported assessment. The repository confirms the creation
 * asynchronously, so callers must `await` the result.
 *
 * @param {object} payload parsed assessment package
 * @param {string} [nameOverride] requested assessment name
 * @param {{ keepName?: boolean }} [options] `keepName: true` takes the name
 *   as given instead of appending " (Import)" / " (Import N)" on a name
 *   conflict. Used for linked working files: continuous saving writes the
 *   assessment name back into the file, so a conflict suffix would drift
 *   into the file and grow on every further open. Project ids, not names,
 *   identify assessments; the portfolio list marks linked entries with the
 *   working-file badge (file name in label and tooltip).
 * @returns {Promise<object>}
 */
export async function commitAssessmentPackageImport(payload, nameOverride, options = {}) {
  if (!payload || payload.exportType !== PACKAGE_EXPORT_TYPE) {
    return { ok: false, reason: 'invalid-payload' };
  }
  const selectedModules = normalizeModuleSelection(payload?.scope?.modules);
  const selected = new Set(selectedModules);
  const prepared = snapshotOfPackage(payload);
  const desiredName = String(nameOverride || payload.project?.name || 'Import').trim() || 'Import';
  const name = options?.keepName === true ? desiredName : resolveNameConflict(desiredName).name;
  const computedMeta = computeProjectMeta(prepared.snapshot);

  const created = await createProjectWithSnapshot(
    {
      name,
      packVersion: payload.project?.packVersion || 'current',
      threatsReviewed: computedMeta.threatsReviewed,
      threatsTotal: computedMeta.threatsTotal,
      eaiStatus: computedMeta.eaiStatus,
      dsgvoStatus: computedMeta.dsgvoStatus,
      tags:
        selected.has('basis') && Array.isArray(payload.project?.tags)
          ? payload.project.tags.slice()
          : [],
    },
    // A working file is opened as the assessment it holds, not as a copy: its release stays in the file.
    options?.keepName === true
      ? snapshotNamed(prepared.snapshot, name)
      : snapshotOfCopy(snapshotNamed(prepared.snapshot, name)),
  );
  return created?.ok
    ? {
        ok: true,
        project: created.project,
        filteredSnapshotKeys: prepared.filtered,
        catalogConflictPolicy: 'current-catalog-not-overwritten',
      }
    : { ...(created || {}), ok: false, reason: created?.reason || 'project-create-failed' };
}
