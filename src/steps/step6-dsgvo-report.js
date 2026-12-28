/**
 * @file steps/step6-dsgvo-report.js
 * @module steps/step6-report
 * @description JSON state export/import for Step 6 (DSGVO assessment)
 *
 * Separated from step6-dsgvo.js to keep main module under 300 lines.
 * Handles:
 * - JSON state export (for re-import)
 * - JSON state import + validation
 *
 * This module contains no PDF/XLSX report generators. The DSGVO PDF/XLSX
 * export paths are `exportGdprPdf()`/`generateGdprReportV2()`
 * (export/pdf-report.js, export/pdf/report-gdpr-v2.js) and
 * `buildGdprWorkbook()` (export/xlsx/gdpr-workbook.js).
 * `flattenGdprAnswers` is used by `resolveCurrentDsgvoState()` below.
 */

import { withPresentGdprRiskLevel } from '../services/scoring.js';
import { exportFileLabel } from '../export/export-file-names.js';
import { isGdprFingerprint } from '../core/gdpr-completion.js';
import {
  SYSTEM_PROFILE_STATE_KEY,
  sanitizeStoredSystemProfile,
} from '../core/system-profile-state.js';
import { getState, setState } from '../core/state.js';
import { getCurrentLanguage } from '../core/i18n.js';
import { runtimeText } from '../core/runtime-i18n.js';
import { rkfConfirm } from '../components/confirm.js';
import { downloadBlob, safeToast, buildFilename, flushExportState } from '../export/utils.js';
import {
  migrateGdprAnswers,
  normalizeGdprState,
  readGdprAnswerBundle,
} from '../core/dsgvo-state.js';
import { readGdprRuntimeState } from '../core/dsgvo-runtime-state.js';
import { restoreModernGdprRuntime } from '../core/dsgvo-runtime.js';
import { withActionErrorGuard } from '../core/action-error-guard.js';
import { createGdprBackup } from '../core/gdpr-backups.js';
import { withoutGdprRestorePoints } from '../core/gdpr-restore-points.js';
import { assessmentContentSlices } from '../core/combined-assessment-contract.js';
import {
  APP_FILE_KINDS,
  IMPORT_ERROR_CODES,
  declaredAppFileKind,
  detectFutureVersion,
  importErrorMessage,
} from '../core/import/import-error-taxonomy.js';
import { SECTIONS } from '../data/dsgvo/questions.js';
import {
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
} from '../contracts.js';
import { runGuardedReplaceImport } from '../core/import/guarded-import.js';
import {
  assessmentBackupAvailable,
  backupOpenAssessmentBeforeImport,
} from '../core/import/assessment-backup.js';
import { confirmAssessmentReplacement } from '../components/import-replace-confirm.js';
import {
  assertModuleStateJsonExportSize,
  evaluateModuleStateJsonSize,
  GDPR_IMPORTED_STATE_MAX_BYTES,
  MODULE_STATE_JSON_TOTAL_MAX_BYTES,
} from '../core/module-state-json-size-policy.js';

function tr(key, fallback = '') {
  return runtimeText(key, fallback);
}

function currentLang() {
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function localized(de, en) {
  return currentLang() === 'en' ? en : de;
}

function flattenGdprAnswers(gdprState) {
  if (gdprState?.sectionAnswers && typeof gdprState.sectionAnswers === 'object') {
    return migrateGdprAnswers(Object.assign({}, ...Object.values(gdprState.sectionAnswers || {})));
  }
  return readGdprAnswerBundle(gdprState).answers;
}

/**
 * Export assessment as JSON (for re-import)
 */
/** Schema of the Step-6 GDPR state export (`exportType: 'dsgvo-state'`). */
export const DSGVO_STATE_SCHEMA_VERSION = '1.0';

export function buildDSGVOStateExport(opts = {}) {
  const project = opts.project || getState('project') || {};
  const gdpr = withPresentGdprRiskLevel(withoutGdprRestorePoints(resolveCurrentDsgvoState()));
  const measureExport =
    opts.measureExport && typeof opts.measureExport === 'object' ? opts.measureExport : null;
  return {
    timestamp: (opts.now instanceof Date ? opts.now : new Date()).toISOString(),
    exportType: 'dsgvo-state',
    schemaVersion: DSGVO_STATE_SCHEMA_VERSION,
    project,
    gdpr,
    ...(measureExport || {}),
  };
}

function hasDSGVOStateExportData(payload) {
  return (
    Object.keys(payload?.project || {}).length > 0 ||
    Object.keys(payload?.gdpr || {}).length > 0 ||
    (Array.isArray(payload?.measures?.items) && payload.measures.items.length > 0)
  );
}

function resolveCurrentDsgvoState() {
  const modernState = getState('gdpr') || {};
  if (modernState.sectionAnswers && typeof modernState.sectionAnswers === 'object') {
    const answers = flattenGdprAnswers(modernState);
    return {
      ...modernState,
      answers: Object.keys(modernState.answers || {}).length ? modernState.answers : answers,
      comments: modernState.comments || {},
    };
  }
  if (Object.keys(modernState).length > 0) {
    const bundle = readGdprAnswerBundle(modernState);
    return {
      ...modernState,
      answers: Object.keys(modernState.answers || {}).length ? modernState.answers : bundle.answers,
      comments: modernState.comments || modernState.c || bundle.comments,
    };
  }

  const fallbackState =
    readGdprRuntimeState({
      includeModernState: false,
      persistedWarnMessage: '[RKF-DSGVO] Failed to read persisted GDPR state:',
    }) || {};
  const bundle = readGdprAnswerBundle(fallbackState);
  if (Object.keys(bundle.answers).length > 0 || Object.keys(bundle.comments).length > 0) {
    return {
      ...fallbackState,
      answers: bundle.answers,
      comments: bundle.comments,
      section: fallbackState.section || fallbackState.sec || fallbackState.currentSection || null,
    };
  }

  return {};
}

export async function exportDSGVOStateJSON() {
  return withActionErrorGuard(
    'exportDSGVOStateJSON',
    async () => {
      await flushExportState('gdpr-json-export');
      const now = new Date();
      let measureExport = null;
      const module = await import('../export/measure-export-snapshot.js');
      measureExport = await module.collectModuleMeasureExportPayload('gdpr', { asOf: now });
      const exportData = buildDSGVOStateExport({ now, measureExport });
      if (!hasDSGVOStateExportData(exportData)) {
        console.error('[RKF-DSGVO] No state available');
        safeToast(
          tr(
            'gdpr.json.noData',
            'There is no GDPR data to export yet. Answer questions in the “GDPR” section first.',
          ),
          'info',
        );
        return undefined;
      }

      const dataStr = JSON.stringify(exportData, null, 2);
      assertModuleStateJsonExportSize({
        payload: exportData,
        serializedText: dataStr,
        importedStateMaxBytes: GDPR_IMPORTED_STATE_MAX_BYTES,
        importedSlices: [{ project: exportData.project, gdpr: exportData.gdpr }],
      });
      const dataBlob = new Blob([dataStr], { type: 'application/json' });
      downloadBlob(dataBlob, buildFilename(exportFileLabel('gdpr', 'statusFileShareable'), 'json'));
      // Confirm the download in every build, not only under the shareable
      // export policy, so every user gets feedback.
      safeToast(
        tr(
          'gdpr.json.exported',
          'GDPR assessment provided as a JSON file for download. You can import it again later in the “GDPR” section.',
        ),
        'success',
      );
      return exportData;
    },
    { labelKey: 'actionErrorGuard.label.gdprJsonExport' },
  );
}

/**
 * Validate imported DSGVO state against expected schema.
 * Prevents state poisoning via malicious JSON files.
 * @param {*} data - Parsed JSON object to validate
 * @returns {{ valid: boolean, errors: string[], sanitized: object }}
 */
/**
 * Allowed risk level values for whitelist validation.
 * Prevents arbitrary strings from being injected into state.
 * @type {Set<string>}
 * @private
 */
const ALLOWED_RISK_LEVELS = new Set([
  'not-evaluated',
  'low',
  'medium',
  'high',
  'very-high',
  'green',
  'yellow',
  'orange',
  'red',
]);

/**
 * Allowed section keys matching SEC_META.
 * Limits section-based objects to known sections.
 * @type {Set<string>}
 * @private
 */
const ALLOWED_SECTION_KEYS = new Set([
  'scope',
  'rolle',
  'daten',
  'rechtsgrund',
  'rechte',
  'tom',
  'avv',
  'dsfa',
  'meldung',
  'nachweis',
]);

const ORDERED_SECTION_KEYS = [
  'scope',
  'rolle',
  'daten',
  'rechtsgrund',
  'rechte',
  'tom',
  'avv',
  'dsfa',
  'meldung',
  'nachweis',
];

/**
 * Maximum number of answer entries per section to prevent DoS via large imports.
 * @type {number}
 * @private
 */
const MAX_ANSWERS_PER_SECTION = 100;
const MAX_FLAT_MAP_ENTRIES = 300;
const MAX_IMPORT_STRING_LENGTH = 10000;
const MAX_IMPORT_KEY_LENGTH = 100;

function sanitizeScalarValue(value) {
  if (typeof value === 'string') return value.substring(0, MAX_IMPORT_STRING_LENGTH);
  if (typeof value === 'number' && isFinite(value)) return value;
  if (typeof value === 'boolean') return value;
  return undefined;
}

function sanitizeAnswerValue(value) {
  if (Array.isArray(value)) {
    return value
      .map(sanitizeScalarValue)
      .filter((item) => item !== undefined)
      .slice(0, 50);
  }
  return sanitizeScalarValue(value);
}

function sanitizeFlatMap(value, label, errors, { comments = false } = {}) {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    errors.push(localized(`${label} muss ein Objekt sein.`, `${label} must be an object.`));
    return {};
  }

  const cleaned = {};
  let entryCount = 0;
  for (const [key, raw] of Object.entries(value)) {
    if (entryCount >= MAX_FLAT_MAP_ENTRIES) {
      errors.push(
        localized(
          `${label}: Zu viele Einträge (max. ${MAX_FLAT_MAP_ENTRIES}).`,
          `${label}: too many entries (max. ${MAX_FLAT_MAP_ENTRIES}).`,
        ),
      );
      break;
    }
    if (typeof key !== 'string' || key.length > MAX_IMPORT_KEY_LENGTH) continue;
    const sanitized = comments ? sanitizeScalarValue(raw) : sanitizeAnswerValue(raw);
    if (sanitized === undefined) continue;
    cleaned[key] = sanitized;
    entryCount++;
  }
  return cleaned;
}

function flattenSectionAnswers(sectionAnswers) {
  return Object.assign(
    {},
    ...Object.values(sectionAnswers || {}).map((answers) =>
      answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : {},
    ),
  );
}

const YES_NO_VALUES = Object.freeze(['yes', 'no', 'na']);
const ANSWER_VALUES = new Map(
  SECTIONS.flatMap((section) => section.questions || []).map((q) => [
    q.id,
    { multi: q.type === 'multi', values: q.options?.map((o) => o.v) || YES_NO_VALUES },
  ]),
);
/** Removes answers with a value their question does not offer; returns the ids of these questions. */
function dropUnknownValues(gdpr) {
  const dropped = new Set();
  for (const answers of [gdpr.answers, ...Object.values(gdpr.sectionAnswers || {})]) {
    if (!answers || typeof answers !== 'object') continue;
    for (const [id, value] of Object.entries(answers)) {
      const known = ANSWER_VALUES.get(id);
      if (!known || value === '' || value == null) continue;
      const given = known.multi && Array.isArray(value) ? value : [value];
      const valid = given.filter((v) => known.values.includes(v));
      if (valid.length === given.length) continue;
      dropped.add(id);
      if (known.multi && valid.length) answers[id] = valid;
      else delete answers[id];
    }
  }
  return [...dropped];
}

/** Removes answers to questions the check does not have; returns their ids. */
function dropUnknownAnswers(gdpr) {
  const unknown = new Set();
  for (const answers of [gdpr.answers, ...Object.values(gdpr.sectionAnswers || {})]) {
    if (!answers || typeof answers !== 'object') continue;
    for (const id of Object.keys(answers)) {
      if (ANSWER_VALUES.has(id)) continue;
      unknown.add(id);
      delete answers[id];
    }
  }
  return [...unknown];
}

function validateDSGVOImport(data) {
  const errors = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      valid: false,
      errors: [
        localized(
          'Import-Daten müssen ein JSON-Objekt sein.',
          'Import data must be a JSON object.',
        ),
      ],
      sanitized: null,
    };
  }

  // The audit-only measure projection has its own room inside the hard total
  // cap. Only slices that are actually restored consume the established 5 MB
  // DSGVO state budget.
  let serialized;
  try {
    serialized = JSON.stringify(data);
  } catch {
    return {
      valid: false,
      errors: [
        localized(
          'Import-Daten enthalten zirkuläre Referenzen.',
          'Import data contains circular references.',
        ),
      ],
      sanitized: null,
    };
  }
  const sizePolicy = evaluateModuleStateJsonSize({
    payload: data,
    serializedText: serialized,
    importedStateMaxBytes: GDPR_IMPORTED_STATE_MAX_BYTES,
    importedSlices: [{ project: data.project, gdpr: data.gdpr }],
  });
  if (sizePolicy.totalExceeded) {
    return {
      valid: false,
      errors: [
        localized(
          'Import-Datei überschreitet die sichere Gesamtgröße (32 MB).',
          'Import file exceeds the safe total size (32 MB).',
        ),
      ],
      sanitized: null,
    };
  }
  if (sizePolicy.importedStateExceeded) {
    return {
      valid: false,
      errors: [
        localized(
          'Die importierten DSGVO-/Projektdaten überschreiten die maximale Größe (5 MB).',
          'The imported GDPR/project state exceeds the maximum size (5 MB).',
        ),
      ],
      sanitized: null,
    };
  }

  const sanitized = {};

  // ── Validate & sanitize project slice ──
  if (data.project !== undefined) {
    if (typeof data.project !== 'object' || Array.isArray(data.project) || data.project === null) {
      errors.push(localized('project muss ein Objekt sein.', 'project must be an object.'));
    } else {
      const allowedProjectKeys = [
        'name',
        'systemType',
        'deploymentPhase',
        'userGroup',
        'owner',
        'description',
        'appId',
        'grcId',
        'certifications',
        'version',
        'industry',
      ];
      const proj = {};
      for (const key of allowedProjectKeys) {
        if (key in data.project) {
          const val = data.project[key];
          // Only allow strings, numbers, booleans, and plain arrays/objects
          if (typeof val === 'string') {
            proj[key] = val.substring(0, 10000); // Limit string length
          } else if (typeof val === 'number' || typeof val === 'boolean') {
            proj[key] = val;
          } else if (Array.isArray(val)) {
            // Arrays (e.g. certifications): only allow primitive values
            proj[key] = val
              .filter((v) => typeof v === 'string' || typeof v === 'number')
              .slice(0, 50);
          }
        }
      }
      // Guided system profile (step 1): structural copy of a valid profile, nothing without one, so
      // a file without a profile imports exactly as before.
      const systemProfile = sanitizeStoredSystemProfile(data.project[SYSTEM_PROFILE_STATE_KEY]);
      if (systemProfile) proj[SYSTEM_PROFILE_STATE_KEY] = systemProfile;
      sanitized.project = proj;
    }
  }

  // ── Validate & sanitize gdpr slice ──
  if (data.gdpr !== undefined) {
    if (typeof data.gdpr !== 'object' || Array.isArray(data.gdpr) || data.gdpr === null) {
      errors.push(localized('gdpr muss ein Objekt sein.', 'gdpr must be an object.'));
    } else {
      const allowedGdprKeys = [
        'totalScore',
        'completedSections',
        'totalSections',
        'sectionScores',
        'sectionAnswers',
        'answers',
        'a',
        'comments',
        'c',
        'currentSection',
        'section',
        'sec',
        'wpScore',
        'riskLevel',
        'finalizedAt',
        'finalizedFingerprint',
      ];
      const gdpr = {};
      for (const key of allowedGdprKeys) {
        if (key in data.gdpr) {
          const val = data.gdpr[key];
          if (
            key === 'totalScore' ||
            key === 'completedSections' ||
            key === 'totalSections' ||
            key === 'wpScore'
          ) {
            // Numeric fields: must be finite numbers within sane range
            if (typeof val === 'number' && isFinite(val) && val >= 0 && val <= 10000) {
              gdpr[key] = val;
            } else {
              errors.push(
                localized(
                  `gdpr.${key} muss eine gültige Zahl sein.`,
                  `gdpr.${key} must be a valid number.`,
                ),
              );
            }
          } else if (key === 'currentSection') {
            // The app's own export writes the section key (e.g. "nachweis");
            // older files and the runtime index use the zero-based number.
            const numeric =
              typeof val === 'string' && ALLOWED_SECTION_KEYS.has(val)
                ? ORDERED_SECTION_KEYS.indexOf(val)
                : Number(val);
            if (
              Number.isInteger(numeric) &&
              numeric >= 0 &&
              numeric < ORDERED_SECTION_KEYS.length
            ) {
              gdpr.currentSection = numeric;
            } else {
              errors.push(
                localized(
                  'gdpr.currentSection muss eine gültige Abschnittsnummer sein.',
                  'gdpr.currentSection must be a valid section number.',
                ),
              );
            }
          } else if (key === 'section' || key === 'sec') {
            if (typeof val === 'string' && ALLOWED_SECTION_KEYS.has(val)) {
              gdpr.section = val;
            } else if (typeof val === 'string' && val.trim() !== '') {
              // '' is "no section selected" and is what the app's own export
              // writes; only a non-empty unknown value is worth a warning.
              errors.push(
                localized(
                  `gdpr.${key}: Unbekannte Sektion '${val.substring(0, 30)}'.`,
                  `gdpr.${key}: unknown section '${val.substring(0, 30)}'.`,
                ),
              );
            }
          } else if (key === 'finalizedAt') {
            if (typeof val === 'string') gdpr.finalizedAt = val.substring(0, 128);
          } else if (key === 'finalizedFingerprint') {
            // Answer fingerprint of the completion; optional, older files have none.
            // A malformed value is dropped (the completion then compares the progress only).
            if (isGdprFingerprint(val)) gdpr.finalizedFingerprint = val;
          } else if (key === 'riskLevel') {
            // ── Hardened: Only allow known risk level values ──
            if (typeof val === 'string' && ALLOWED_RISK_LEVELS.has(val)) {
              gdpr[key] = val;
            } else if (typeof val === 'string') {
              errors.push(
                localized(
                  `gdpr.riskLevel: Unbekannter Wert '${val.substring(0, 30)}'.`,
                  `gdpr.riskLevel: unknown value '${val.substring(0, 30)}'.`,
                ),
              );
            }
          } else if (key === 'sectionScores') {
            // ── Hardened: Only allow known section keys ──
            if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
              const cleaned = {};
              for (const [sk, sv] of Object.entries(val)) {
                if (!ALLOWED_SECTION_KEYS.has(sk)) {
                  errors.push(
                    localized(
                      `gdpr.sectionScores: Unbekannte Sektion '${sk.substring(0, 30)}'.`,
                      `gdpr.sectionScores: unknown section '${sk.substring(0, 30)}'.`,
                    ),
                  );
                  continue;
                }
                // Deep-clone only safe primitives and plain objects
                if (typeof sv === 'object' && sv !== null && !Array.isArray(sv)) {
                  const inner = {};
                  for (const [ik, iv] of Object.entries(sv)) {
                    if (typeof iv === 'string') inner[ik] = iv.substring(0, 10000);
                    else if (typeof iv === 'number' && isFinite(iv)) inner[ik] = iv;
                    else if (typeof iv === 'boolean') inner[ik] = iv;
                  }
                  cleaned[sk] = inner;
                } else if (typeof sv === 'number' && isFinite(sv)) {
                  cleaned[sk] = sv;
                }
              }
              gdpr[key] = cleaned;
            } else {
              errors.push(
                localized(`gdpr.${key} muss ein Objekt sein.`, `gdpr.${key} must be an object.`),
              );
            }
          } else if (key === 'sectionAnswers') {
            // ── Hardened: Only allow known section keys, limit entries per section ──
            if (typeof val === 'object' && val !== null && !Array.isArray(val)) {
              const cleaned = {};
              for (const [sk, sv] of Object.entries(val)) {
                if (!ALLOWED_SECTION_KEYS.has(sk)) {
                  errors.push(
                    localized(
                      `gdpr.sectionAnswers: Unbekannte Sektion '${sk.substring(0, 30)}'.`,
                      `gdpr.sectionAnswers: unknown section '${sk.substring(0, 30)}'.`,
                    ),
                  );
                  continue;
                }
                if (typeof sv === 'object' && sv !== null && !Array.isArray(sv)) {
                  const inner = {};
                  let entryCount = 0;
                  for (const [ik, iv] of Object.entries(sv)) {
                    if (entryCount >= MAX_ANSWERS_PER_SECTION) {
                      errors.push(
                        localized(
                          `gdpr.sectionAnswers.${sk}: Zu viele Einträge (max. ${MAX_ANSWERS_PER_SECTION}).`,
                          `gdpr.sectionAnswers.${sk}: too many entries (max. ${MAX_ANSWERS_PER_SECTION}).`,
                        ),
                      );
                      break;
                    }
                    if (typeof ik !== 'string' || ik.length > 100) continue;
                    const sanitized = sanitizeAnswerValue(iv);
                    if (sanitized === undefined) continue;
                    inner[ik] = sanitized;
                    entryCount++;
                  }
                  cleaned[sk] = inner;
                } else if (typeof sv === 'string') {
                  cleaned[sk] = sv.substring(0, 10000);
                }
              }
              gdpr[key] = cleaned;
            } else {
              errors.push(
                localized(`gdpr.${key} muss ein Objekt sein.`, `gdpr.${key} must be an object.`),
              );
            }
          } else if (key === 'answers' || key === 'a') {
            gdpr.answers = sanitizeFlatMap(val, `gdpr.${key}`, errors);
          } else if (key === 'comments' || key === 'c') {
            gdpr.comments = sanitizeFlatMap(val, `gdpr.${key}`, errors, { comments: true });
          }
        }
      }
      const unknown = dropUnknownAnswers(gdpr);
      if (unknown.length) {
        const ids = unknown.map((id) => `'${id.substring(0, 30)}'`).join(', ');
        errors.push(
          localized(
            `gdpr.answers: Unbekannte Fragen ${ids}.`,
            `gdpr.answers: unknown questions ${ids}.`,
          ),
        );
      }
      const unknownValues = dropUnknownValues(gdpr);
      if (unknownValues.length) {
        const ids = unknownValues.map((id) => `'${id}'`).join(', ');
        errors.push(
          localized(
            `gdpr.answers: Unbekannte Antwortwerte bei ${ids}.`,
            `gdpr.answers: unknown answer values for ${ids}.`,
          ),
        );
      }
      if (!gdpr.answers && gdpr.sectionAnswers) {
        gdpr.answers = flattenSectionAnswers(gdpr.sectionAnswers);
      }
      if (!gdpr.section && gdpr.currentSection != null) {
        gdpr.section = ORDERED_SECTION_KEYS[gdpr.currentSection] || undefined;
      }
      sanitized.gdpr = gdpr;
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    sanitized,
  };
}

/**
 * Import previously saved DSGVO assessment
 * Validates and sanitizes imported data before state assignment
 */
function applySanitizedDSGVOImport(
  sanitized,
  { notifyToast = safeToast, backupCreated = false } = {},
) {
  if (sanitized.project) {
    setState('project', () => sanitized.project);
  }
  if (sanitized.gdpr) {
    sanitized.gdpr = normalizeGdprState(sanitized.gdpr);
    restoreModernGdprRuntime(sanitized.gdpr, { source: 'step6-dsgvo-report:json-import' });
  }

  if (typeof window !== 'undefined' && sanitized.gdpr) {
    try {
      window.autoSaveToLocal?.();
    } catch (err) {
      console.warn('[RKF-DSGVO] Autosave after import failed:', err);
    }
  }

  // Trigger UI update (pass sanitized data, not raw import)
  window.dispatchEvent(new CustomEvent('state-restored', { detail: sanitized }));
  // Only point to the backup list when a pre-import backup was really written
  // (createGdprBackup is a no-op without previous answers).
  notifyToast(
    backupCreated
      ? tr(
          'gdpr.importSuccess',
          'GDPR assessment imported. Your previous GDPR answers are in the backup list in the “GDPR” section.',
        )
      : tr('gdpr.importSuccessNoBackup', 'GDPR assessment imported.'),
    'success',
  );
}

export const __DSGVO_REPORT_INTERNALS__ = Object.freeze({
  buildDSGVOStateExport,
  hasDSGVOStateExportData,
  validateDSGVOImport,
});

/** GDPR or system data that a GDPR import would replace. */
function hasGdprImportTargetContent() {
  const slices = assessmentContentSlices({
    project: getState('project') || {},
    gdpr: readGdprRuntimeState() || {},
  });
  return slices.gdpr || slices.system;
}

/**
 * Turn the technical validation warnings (field paths, kept for the console
 * and tests) into one plain-language sentence for the confirmation dialog.
 *
 * @param {string[]} errors
 * @returns {string}
 */
function describeGdprImportWarnings(errors) {
  const unknownSections = [];
  const kinds = new Set();
  for (const err of errors) {
    const text = String(err || '');
    const section = text.match(/(?:Unbekannte Sektion|unknown section) '([^']*)'/);
    if (section) {
      if (!unknownSections.includes(section[1])) unknownSections.push(section[1]);
    } else if (/Unbekannte Fragen|unknown questions/.test(text)) {
      kinds.add('unknownQuestions');
    } else if (/Unbekannte Antwortwerte|unknown answer values/.test(text)) {
      kinds.add('unknownValues');
    } else if (/riskLevel/.test(text)) {
      kinds.add('unknownRisk');
    } else if (/Zu viele Einträge|too many entries/.test(text)) {
      kinds.add('tooMany');
    } else if (/gültige (?:Zahl|Abschnittsnummer)|valid (?:number|section number)/.test(text)) {
      kinds.add('invalidNumber');
    } else if (/muss ein Objekt sein|must be an object/.test(text)) {
      kinds.add('invalidStructure');
    } else {
      kinds.add('other');
    }
  }
  const items = [];
  if (unknownSections.length) {
    const names = unknownSections
      .map((value) => tr('gdpr.importWarnings.quoted', '“{value}”').replace('{value}', value))
      .join(', ');
    items.push(
      unknownSections.length === 1
        ? tr('gdpr.importWarnings.unknownSection', 'an unknown section ({names})').replace(
            '{names}',
            names,
          )
        : tr('gdpr.importWarnings.unknownSections', 'unknown sections ({names})').replace(
            '{names}',
            names,
          ),
    );
  }
  const kindFallbacks = {
    unknownQuestions: 'answers to unknown questions',
    unknownValues: 'answers that the question does not offer',
    unknownRisk: 'an unknown risk value',
    invalidNumber: 'invalid numeric values',
    tooMany: 'too many entries in one section',
    invalidStructure: 'entries with an invalid structure',
    other: 'other invalid entries',
  };
  for (const kind of Object.keys(kindFallbacks)) {
    if (kinds.has(kind)) items.push(tr(`gdpr.importWarnings.${kind}`, kindFallbacks[kind]));
  }
  return tr(
    'gdpr.importWarningsBody',
    'Some entries in the file do not match this version and will be skipped during import: {items}. All other answers are imported.',
  ).replace('{items}', items.join(', '));
}

function confirmGdprImportWarnings(errors) {
  if (!errors.length) return Promise.resolve(true);
  console.warn('[RKF-DSGVO] Import warnings:', errors);
  return new Promise((resolve) => {
    rkfConfirm({
      title: tr('gdpr.importWarnings', 'Import Warnings'),
      body: `${describeGdprImportWarnings(errors)}\n\n${tr('gdpr.importContinue', 'Import anyway?')}`,
      icon: 'warn',
      confirmLabel: tr('gdpr.importAnyway', 'Import anyway'),
      cancelLabel: tr('toast.modalCancel', tr('modalCancel', 'Cancel')),
      confirmClass: 'danger',
      onConfirm: () => resolve(true),
      onCancel: () => resolve(false),
    });
  });
}

/**
 * Validate a parsed GDPR import before anything is replaced.
 * @returns {{ ok: true, prepared: { sanitized: object, warnings: string[] } } | { ok: false, code: string, params?: object, detail?: string }}
 */
export function prepareDSGVOImport(value) {
  const kind = declaredAppFileKind(value);
  if (kind !== APP_FILE_KINDS.GDPR_STATE && kind !== APP_FILE_KINDS.COMBINED) {
    return { ok: false, code: IMPORT_ERROR_CODES.WRONG_FORMAT, params: { kind } };
  }
  // A file from a newer version is refused before validation: its content
  // could otherwise pass the field-by-field sanitizer and be imported.
  const future =
    kind === APP_FILE_KINDS.COMBINED
      ? detectFutureVersion(value, {
          supportedSchema: COMBINED_ASSESSMENT_SCHEMA_VERSION,
          supportedReader: COMBINED_ASSESSMENT_MIN_READER_VERSION,
        })
      : detectFutureVersion(value, { supportedSchema: DSGVO_STATE_SCHEMA_VERSION });
  if (future.future) {
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.FUTURE_VERSION,
      params: { version: future.minReaderVersion || future.schemaVersion },
      detail: `GDPR import requires schema ${future.minReaderVersion || future.schemaVersion}.`,
    };
  }
  const { errors, sanitized } = validateDSGVOImport(value);
  // Nothing importable (no GDPR and no system data): a structure error, not a
  // successful empty import.
  if (!sanitized || (!sanitized.gdpr && !sanitized.project)) {
    console.error('[RKF-DSGVO] Import validation failed:', errors);
    return {
      ok: false,
      code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
      detail: errors?.[0] || 'Invalid GDPR import.',
    };
  }
  return { ok: true, prepared: { sanitized, warnings: errors || [] } };
}

function gdprImportFailureMessage(code, params) {
  return importErrorMessage(code, params, runtimeText);
}

/**
 * Step-6 GDPR JSON import. Typed errors (not JSON / wrong file / structure /
 * apply failure), the replace confirmation when GDPR or system data exist,
 * and an automatic GDPR backup ('pre-import', backup list of step 6) before
 * the replace. `deps` lets tests inject the confirmation, the toast and the
 * backup.
 */
export async function importDSGVOState(file, deps = {}) {
  if (!file) return undefined;
  const showToast = typeof deps.notifyToast === 'function' ? deps.notifyToast : safeToast;
  const makeGdprBackup =
    typeof deps.createGdprBackup === 'function' ? deps.createGdprBackup : createGdprBackup;
  try {
    return await runGuardedReplaceImport({
      file,
      // Hard parser/memory guard. Imported state slices retain their stricter
      // 5 MB budget after parsing; audit-only measures do not count against it.
      maxBytes: MODULE_STATE_JSON_TOTAL_MAX_BYTES,
      validate: prepareDSGVOImport,
      preConfirm: (prepared) =>
        (typeof deps.confirmWarnings === 'function'
          ? deps.confirmWarnings
          : confirmGdprImportWarnings)(prepared.warnings),
      hasCurrentContent: hasGdprImportTargetContent,
      describeIncoming: (prepared) => ({
        name: prepared?.sanitized?.project?.name || '',
        fileName: file.name || '',
      }),
      confirmReplace: ({ incoming }) =>
        (typeof deps.confirmReplace === 'function'
          ? deps.confirmReplace
          : confirmAssessmentReplacement)({
          scope: 'gdpr',
          current: { name: (getState('project') || {}).name || '' },
          incoming,
          recoveryMode: 'gdpr-backup',
          backupAvailable:
            typeof deps.backupAvailable === 'boolean'
              ? deps.backupAvailable
              : assessmentBackupAvailable(),
        }),
      backup: typeof deps.backup === 'function' ? deps.backup : backupOpenAssessmentBeforeImport,
      commit: (prepared) => {
        // Automatic GDPR backup of the current answers (no-op without answers).
        let backupCreated = false;
        try {
          backupCreated = Boolean(makeGdprBackup('pre-import'));
        } catch (error) {
          console.warn('[RKF-DSGVO] Backup before import failed:', error);
        }
        try {
          applySanitizedDSGVOImport(prepared.sanitized, { notifyToast: showToast, backupCreated });
        } catch (error) {
          // The apply step may already have replaced part of the state, so the
          // user must not be told that the file structure was wrong or that
          // nothing changed.
          throw Object.assign(new Error('The GDPR import could not be applied.'), {
            code: IMPORT_ERROR_CODES.SCHEMA_INVALID,
            gdprApplyFailed: true,
            backupCreated,
            cause: error,
          });
        }
        return { ok: true };
      },
      notify: (event) => {
        if (event.type === 'success') return; // applySanitizedDSGVOImport toasts
        if (event.type === 'cancelled') {
          showToast(
            tr(
              'importReplace.cancelled',
              'Import cancelled. The open assessment remains unchanged.',
            ),
            'info',
          );
          return;
        }
        if (event.type === 'backup-failed') {
          showToast(
            tr(
              'importReplace.backupFailed',
              'The backup could not be created. Nothing was imported; the open assessment remains unchanged.',
            ),
            'error',
          );
          return;
        }
        console.error(
          `[RKF-DSGVO] Import failed (${event.code}):`,
          event.detail,
          event.error || '',
        );
        if (event.error?.gdprApplyFailed) {
          showToast(
            event.error.backupCreated
              ? tr(
                  'gdpr.importApplyFailed',
                  'Import failed: the data could not be applied completely. Check the GDPR entries. Your previous GDPR answers are in the backup list in the “GDPR” section.',
                )
              : tr(
                  'gdpr.importApplyFailedNoBackup',
                  'Import failed: the data could not be applied completely. Check the GDPR entries and import the file again.',
                ),
            'error',
          );
          return;
        }
        showToast(gdprImportFailureMessage(event.code, event.params), 'error');
      },
    });
  } catch (error) {
    // Unexpected failure before the commit step (commit errors are reported
    // through notify above), so nothing has been applied yet.
    console.error('[RKF-DSGVO] Import failed:', error);
    showToast(
      tr(
        'gdpr.importUnexpected',
        'Import failed: an unexpected error occurred while reading the file. The open assessment remains unchanged. Please try again.',
      ),
      'error',
    );
    return { ok: false, code: IMPORT_ERROR_CODES.SCHEMA_INVALID };
  }
}
