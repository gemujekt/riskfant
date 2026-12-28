/** One bounded read-only entry point for recovery files. Formats are selected
 * from content, never filename. Original bytes and hashes are kept next to the
 * validated result. Output is assessment data, never a storage registry,
 * authorization or key.
 */
import { canonicalHash } from '../../export/integrity.js';
import { omittedStateParts } from '../../export/customer-json-projection.js';
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../../contracts.js';
import { isAssessmentStorageKey } from '../storage-key-policy.js';
import {
  parseRecoveryJson,
  validateRecoverySnapshot,
  isJsonRecord,
} from './validation.js';
import { OWN_FILE_LIMITS } from './own-file-limits.js';
import { verifyRecoveryDependencies } from './assessment-dependencies.js';
import { attachRecoveryMetadata } from './metadata.js';
import {
  RECOVERY_REPORT_KEY,
  inspectRecoveryReports,
  preparePartialRecovery,
} from './partial-recovery.js';
import {
  FULL_BACKUP_FORMAT,
  FULL_BACKUP_LIMITS,
  inspectFullAssessmentBackup,
  snapshotModuleManifest,
} from './backup-format.js';
import {
  PACKAGE_TYPE,
  VAULT_TYPE,
  VAULT_MAX_BYTES,
  inspectRecoveryPackage,
  decryptRecoveryVault,
} from './package-recovery.js';
import {
  REPOSITORY_BACKUP_FORMAT,
  REPOSITORY_BACKUP_LIMITS,
  inspectOfflineRepositoryBackup,
} from './repository-backup-format.js';
import {
  MODULE_STATE_PAYLOAD_KEYS,
  isRestartLockRuntimeExport,
} from '../combined-assessment-contract.js';
import {
  PORTFOLIO_EXPORT_SCHEMA_VERSION,
  portfolioReaderRequirementsMet,
} from '../../portfolio/portfolio-export-contract.js';
import {
  ASSESSMENT_PACKAGE_MIN_READER_VERSION,
  ASSESSMENT_PACKAGE_SCHEMA_VERSION,
} from '../../portfolio/assessment-package-contract.js';
import {
  COMBINED_ASSESSMENT_MIN_READER_VERSION,
  COMBINED_ASSESSMENT_SCHEMA_VERSION,
} from '../../contracts.js';
import {
  APP_FILE_KINDS,
  detectAppFileKind,
  detectFutureVersion,
} from '../import/import-error-taxonomy.js';

/** Application files that are no recovery source (they have their own import). */
const NON_RECOVERY_FILE_KINDS = new Set([
  APP_FILE_KINDS.EU_AI_ACT_STATE,
  APP_FILE_KINDS.GDPR_STATE,
  APP_FILE_KINDS.THREAT_CATALOG,
  APP_FILE_KINDS.AI_PROPOSALS,
  APP_FILE_KINDS.SBOM,
  APP_FILE_KINDS.VEX,
]);

/** Warning about a state file that leaves parts out (omittedStateParts). */
const shortenedStateWarnings = (omitted) => {
  if (!omitted.length) return [];
  return [omitted.includes('measures.links') ? 'state-file-without-links' : 'state-file-shortened'];
};

/**
 * Shared import taxonomy for the recovery picker: another application file is
 * named as such, a file of a newer application version as newer, instead of
 * "damaged" or "unsupported".
 * @returns {null|{ok:false, reason:string, kind?:string, version?:string}}
 */
function classifyRecoveryPayload(payload) {
  const kind = detectAppFileKind(payload);
  if (NON_RECOVERY_FILE_KINDS.has(kind)) return { ok: false, reason: 'recovery-wrong-kind', kind };
  let future = null;
  if (payload.exportType === 'riskfant-combined-assessment' || kind === APP_FILE_KINDS.COMBINED) {
    future = detectFutureVersion(payload, {
      supportedSchema: COMBINED_ASSESSMENT_SCHEMA_VERSION,
      supportedReader: COMBINED_ASSESSMENT_MIN_READER_VERSION,
    });
  } else if ([PACKAGE_TYPE, VAULT_TYPE].includes(payload.exportType)) {
    future = detectFutureVersion(payload, {
      supportedSchema: ASSESSMENT_PACKAGE_SCHEMA_VERSION,
      supportedReader: ASSESSMENT_PACKAGE_MIN_READER_VERSION,
    });
  } else if (
    typeof payload.schemaVersion === 'number' &&
    payload.snapshot &&
    payload.project &&
    payload.schemaVersion > PORTFOLIO_EXPORT_SCHEMA_VERSION
  ) {
    return {
      ok: false,
      reason: 'recovery-newer-version',
      version: String(payload.schemaVersion),
    };
  }
  if (future?.future) {
    return {
      ok: false,
      reason: 'recovery-newer-version',
      version: future.minReaderVersion || future.schemaVersion,
    };
  }
  return null;
}

export async function prepareRecoverySnapshot(raw, metadataRaw = null) {
  const contract = { isAssessmentKey: isAssessmentStorageKey, limits: OWN_FILE_LIMITS };
  let checked = validateRecoverySnapshot(raw, contract);
  if (!checked.ok) return checked;
  // Validate existing provenance even if this file has no additional metadata.
  // Revalidate the expanded snapshot: provenance shares the assessment budget.
  const metadata = attachRecoveryMetadata(checked.snapshot, metadataRaw);
  if (!metadata.ok) return metadata;
  const reports = inspectRecoveryReports(checked.snapshot[RECOVERY_REPORT_KEY]);
  if (!reports.ok) return reports;
  if (metadata.archived) {
    checked = validateRecoverySnapshot(metadata.snapshot, contract);
    if (!checked.ok) return checked;
  }
  try {
    const dependency = await verifyRecoveryDependencies(checked.snapshot);
    if (!dependency.ok)
      return {
        ok: false,
        reason: dependency.reason,
        phase: 'dependencies',
        preservation: 'verified',
      };
    return {
      ...checked,
      snapshot: dependency.snapshot,
      migrated: dependency.migratedSingleCopy === true,
      modules: snapshotModuleManifest(checked.snapshot),
      tags: metadata.tags,
      metadataArchived: metadata.archived,
      recoveryReports: reports.reports,
    };
  } catch {
    return {
      ok: false,
      reason: 'recovery-dependency-check-failed',
      phase: 'dependencies',
      preservation: 'verified',
    };
  }
}

function snapshotFromCombined(payload) {
  const snapshot = { [AUTOSAVE_KEY]: JSON.stringify(payload) };
  if (payload.customizationProfile)
    snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE] = JSON.stringify(payload.customizationProfile);
  return snapshot;
}

function rawEntry(id, name, snapshotRaw, warnings = [], metadataRaw = null) {
  return {
    id: String(id || 'assessment'),
    name: String(name || 'Assessment').slice(0, 200),
    snapshotRaw,
    metadataRaw,
    warnings,
  };
}

export async function inspectRecoveryFile(input, context = {}) {
  const parsed = parseRecoveryJson(input, {
    maxBytes: FULL_BACKUP_LIMITS.fileBytes,
    limits: FULL_BACKUP_LIMITS,
  });
  if (!parsed.ok) return parsed;
  const payload = parsed.value;
  if (!isJsonRecord(payload)) return { ok: false, reason: 'recovery-envelope-invalid' };
  let format,
    entries,
    warnings = [];
  const repository = payload.format === REPOSITORY_BACKUP_FORMAT;
  // Archive formats carry raw snapshot strings and have their own file budget.
  const largeFormat = repository || payload.format === FULL_BACKUP_FORMAT;
  const formatLimit =
    payload.exportType === VAULT_TYPE ? VAULT_MAX_BYTES : OWN_FILE_LIMITS.fileBytes;
  if (!largeFormat && parsed.bytes > formatLimit)
    return { ok: false, reason: 'recovery-size-limit', maxBytes: formatLimit };
  if (!repository) {
    const classified = classifyRecoveryPayload(payload);
    if (classified) return classified;
  }
  try {
    if (repository) {
      format = 'offline-repository';
      // context.repositoryScope: the scope key of the restoring build.
      const result = await inspectOfflineRepositoryBackup(payload, {
        expectedScope: context.repositoryScope,
      });
      if (!result.ok) return result;
      ({ entries, warnings } = result);
    } else if (payload.format === FULL_BACKUP_FORMAT) {
      format = 'full-backup';
      const checked = await inspectFullAssessmentBackup(payload);
      if (!checked.ok) return checked;
      // File-supplied manifest/status/warning fields are not UI authority.
      // Rebuild from the exact source data and derive diagnostics locally.
      entries = checked.entries.map((entry) =>
        rawEntry(
          entry.id,
          entry.name,
          entry.snapshotRaw,
          entry.sourceKind === 'unregistered-snapshot' ? ['backup-unregistered-snapshot'] : [],
          entry.metadataRaw,
        ),
      );
    } else if (payload.format === 'rkf-project') {
      format = 'rkf-project';
      const { prepareRkfProjectImport } = await import('../project-file.js');
      const checked = await prepareRkfProjectImport(payload, context);
      if (!checked.ok && checked.compatibility?.status === 'futureVersion')
        return {
          ok: false,
          reason: 'recovery-newer-version',
          version: String(payload.minReaderVersion || payload.schemaVersion || ''),
        };
      if (!checked.ok)
        return {
          ok: false,
          reason: 'recovery-project-incompatible',
          details: checked.errors,
          warnings: checked.warnings,
        };
      // The portable contract validates actual content before synthesizing
      // runtime defaults. Omit only generated slices of absent modules; never
      // strip a source module to evade the compatibility gate above.
      const restored = { ...checked.restorePayload };
      for (const [module, present] of Object.entries(
        checked.compatibility.moduleCompatibility.detectedModules,
      )) {
        if (!present) for (const key of MODULE_STATE_PAYLOAD_KEYS[module]) delete restored[key];
      }
      entries = [
        rawEntry(
          'portable-project',
          restored.system?.name || restored.project?.name,
          JSON.stringify(snapshotFromCombined(restored)),
        ),
      ];
      warnings = ['single-assessment-export', ...checked.warnings];
    } else if (typeof payload.schemaVersion === 'number' && payload.snapshot && payload.project) {
      format = 'portfolio-export';
      const signed = Object.fromEntries(
        // The reader requirements are unsigned by design (see
        // portfolio/export-import.js buildSignedPayload) and checked below.
        ['app', 'brand', 'exportedAt', 'project', 'schemaVersion', 'snapshot']
          .filter((key) => Object.hasOwn(payload, key))
          .map((key) => [key, payload[key]]),
      );
      if ((await canonicalHash(signed)) !== payload.checksum)
        return { ok: false, reason: 'recovery-checksum-mismatch' };
      // Same reader contract as the import dialog: exactly the current
      // schema with its declared reader requirements.
      if (
        payload.schemaVersion !== PORTFOLIO_EXPORT_SCHEMA_VERSION ||
        !portfolioReaderRequirementsMet(payload)
      )
        return { ok: false, reason: 'recovery-schema-unsupported' };
      if (!isJsonRecord(payload.project) || typeof payload.project.name !== 'string')
        return { ok: false, reason: 'recovery-project-invalid' };
      entries = [
        rawEntry(
          payload.project.id,
          payload.project.name,
          JSON.stringify(payload.snapshot),
          [],
          JSON.stringify(payload.project),
        ),
      ];
      warnings = ['single-assessment-export'];
    } else if ([PACKAGE_TYPE, VAULT_TYPE].includes(payload.exportType)) {
      format = payload.exportType === VAULT_TYPE ? 'encrypted-vault' : 'assessment-package';
      let packagePayload = payload;
      if (format === 'encrypted-vault') {
        const decrypted = await decryptRecoveryVault(payload, context.privateKey);
        if (!decrypted.ok) return decrypted;
        packagePayload = decrypted.payload;
      }
      const checked = await inspectRecoveryPackage(packagePayload);
      if (!checked.ok) return checked;
      entries = [
        rawEntry(
          checked.id,
          checked.name,
          JSON.stringify(checked.snapshot),
          [],
          JSON.stringify(packagePayload.project),
        ),
      ];
      warnings = checked.warnings;
    } else if (payload.exportType === 'riskfant-combined-assessment') {
      format = 'combined-assessment';
      entries = [
        rawEntry(
          'combined-assessment',
          payload.system?.name || payload.project?.name,
          JSON.stringify(snapshotFromCombined(payload)),
        ),
      ];
      warnings = [
        'single-assessment-export',
        'no-integrity-envelope',
        // Same finding as in the import dialog (ui-v2/shell/flows.js).
        ...shortenedStateWarnings(omittedStateParts(payload)),
        // Exported under the portfolio restart lock: the
        // state may mix two assessments.
        ...(isRestartLockRuntimeExport(payload) ? ['restart-lock-runtime-state'] : []),
      ];
    } else {
      return { ok: false, reason: 'recovery-format-unsupported' };
    }
    if (
      !entries.length ||
      entries.length >
        (repository ? REPOSITORY_BACKUP_LIMITS.candidates : FULL_BACKUP_LIMITS.assessments)
    )
      return { ok: false, reason: 'recovery-entry-limit' };
    const preparedEntries = [];
    for (const entry of entries) {
      // Many archive candidates must not freeze the dialog: yield to the event loop.
      if (repository && preparedEntries.length % 20 === 19)
        await new Promise((resolve) => setTimeout(resolve, 0));
      let prepared =
        repository && entry.blockedReason
          ? { ok: false, reason: entry.blockedReason }
          : typeof entry.snapshotRaw === 'string'
            ? await prepareRecoverySnapshot(entry.snapshotRaw, entry.metadataRaw)
            : { ok: false, reason: 'recovery-snapshot-missing' };
      let partialFailure = '';
      let partialMaxBytes;
      if (!prepared.ok && !(repository && entry.blockedReason) && context.partialRecovery === true) {
        const partial = await preparePartialRecovery(entry.snapshotRaw, entry.metadataRaw, {
          verifySnapshot: (snapshot, metadataRaw) => prepareRecoverySnapshot(snapshot, metadataRaw),
        });
        if (partial.ok) prepared = partial;
        else {
          partialFailure = partial.reason;
          partialMaxBytes = partial.maxBytes;
        }
      }
      preparedEntries.push({
        ...rawEntry(
          entry.id,
          entry.name,
          entry.snapshotRaw,
          [
            ...(entry.warnings || []),
            ...(prepared.ok && prepared.metadataArchived ? ['source-metadata-archived'] : []),
          ],
          entry.metadataRaw,
        ),
        status: prepared.ok ? 'restorable' : 'original-only',
        reason: prepared.ok ? '' : prepared.reason,
        ...(Number.isFinite(prepared.maxBytes) ? { maxBytes: prepared.maxBytes } : {}),
        snapshot: prepared.ok ? prepared.snapshot : null,
        modules: prepared.ok ? prepared.modules : [],
        migrated: prepared.migrated === true,
        tags: prepared.ok ? prepared.tags : [],
        partial: prepared.partial === true,
        partialFailure,
        ...(Number.isFinite(partialMaxBytes) ? { partialMaxBytes } : {}),
        recoveryReports: prepared.ok ? prepared.recoveryReports : [],
      });
    }
    return {
      ok: true,
      format,
      entries: preparedEntries,
      warnings,
      // Display metadata is untrusted too; retain complete bytes in original,
      // but never render a multi-megabyte label from an otherwise valid archive.
      // In Combined exports `appVersion` is a format marker, not the
      // producing app version: prefer the generator stamp and never show the
      // marker as the app version.
      appVersion: String(
        payload.generator?.version ||
          payload.app?.version ||
          (payload.exportType === 'riskfant-combined-assessment' ? '' : payload.appVersion) ||
          '',
      ).slice(0, 128),
      exportedAt: String(payload.exportedAt || payload.createdAt || '').slice(0, 64),
      original: typeof input === 'string' ? input : JSON.stringify(payload),
      originalDigest: await canonicalHash(payload),
    };
  } catch {
    return { ok: false, reason: 'recovery-file-check-failed', preservation: 'verified' };
  }
}
