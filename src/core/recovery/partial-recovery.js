/** Explicit, conservative salvage of independently stored ancillary cells.
 * Never repairs JSON text, guesses a schema or drops a module/dependency.
 * A successful result is still a partial copy, never a full restore claim.
 */
import { canonicalHashSync, canonicalStringify } from '../../export/integrity.js';
import { isAssessmentStorageKey } from '../storage-key-policy.js';
import {
  parseRecoveryJson,
  isJsonRecord,
  inspectRecoveryCell,
  RECOVERY_LIMITS,
  utf8ByteLength,
} from './validation.js';

export const RECOVERY_REPORT_KEY = 'riskfant_recovery_loss_report_v1';
const REPORT_MAX_BYTES = 128 * 1024;
const REPORT_MAX_GENERATIONS = 16;
const digest = (value) => typeof value === 'string' && /^sha256:[a-f0-9]{64}$/.test(value);
const ancillary = (key) =>
  key === 'riskfant_compare' || /^rkfAutoSave/.test(key) || /^riskfant\.gdpr\..*\.backup$/.test(key);
const repairable = new Set(['recovery-json-invalid', 'recovery-cell-shape-invalid']);
const failed = (reason = 'recovery-no-independent-parts') => ({ ok: false, reason });

export function inspectRecoveryReports(raw) {
  if (raw === undefined) return { ok: true, reports: [] };
  const parsed = parseRecoveryJson(raw, { maxBytes: REPORT_MAX_BYTES });
  if (!parsed.ok || !isJsonRecord(parsed.value)) return failed('recovery-report-invalid');
  const envelope = parsed.value;
  if (
    Object.keys(envelope).some((key) => !['schemaVersion', 'reports'].includes(key)) ||
    envelope.schemaVersion !== 1 ||
    !Array.isArray(envelope.reports) ||
    !envelope.reports.length ||
    envelope.reports.length > REPORT_MAX_GENERATIONS
  )
    return failed('recovery-report-invalid');
  for (const report of envelope.reports) {
    if (
      !isJsonRecord(report) ||
      Object.keys(report).some(
        (key) => !['kind', 'sourceDigest', 'targetDigest', 'kept', 'omitted'].includes(key),
      ) ||
      report.kind !== 'ancillary-cell-recovery' ||
      !digest(report.sourceDigest) ||
      !digest(report.targetDigest) ||
      !Array.isArray(report.kept) ||
      !report.kept.length ||
      !Array.isArray(report.omitted) ||
      !report.omitted.length ||
      report.kept.length + report.omitted.length > RECOVERY_LIMITS.keys
    )
      return failed('recovery-report-invalid');
    const keys = new Set();
    for (const [omitted, entries] of [
      [false, report.kept],
      [true, report.omitted],
    ]) {
      for (const entry of entries) {
        if (
          !isJsonRecord(entry) ||
          Object.keys(entry).some(
            (key) => !['key', 'bytes', 'digest', ...(omitted ? ['reason'] : [])].includes(key),
          ) ||
          typeof entry.key !== 'string' ||
          entry.key.length > 1024 ||
          !isAssessmentStorageKey(entry.key) ||
          keys.has(entry.key) ||
          !Number.isSafeInteger(entry.bytes) ||
          entry.bytes < 0 ||
          entry.bytes > RECOVERY_LIMITS.cellBytes ||
          !digest(entry.digest) ||
          (omitted && (!ancillary(entry.key) || !repairable.has(entry.reason)))
        )
          return failed('recovery-report-invalid');
        keys.add(entry.key);
      }
    }
  }
  return { ok: true, reports: envelope.reports };
}

export async function preparePartialRecovery(
  snapshotRaw,
  metadataRaw,
  { verifySnapshot } = {},
) {
  if (typeof verifySnapshot !== 'function') return failed('recovery-verifier-required');
  const parsed = parseRecoveryJson(snapshotRaw, { maxBytes: RECOVERY_LIMITS.snapshotBytes });
  if (!parsed.ok || !isJsonRecord(parsed.value)) return failed();
  const entries = Object.entries(parsed.value);
  if (!entries.length || entries.length > RECOVERY_LIMITS.keys) return failed();
  const kept = {};
  const omitted = [];
  let nodes = parsed.nodes;
  const describe = ([key, raw]) => ({
    key,
    bytes: utf8ByteLength(raw),
    digest: canonicalHashSync(raw),
  });
  for (const [key, raw] of entries) {
    const checked = inspectRecoveryCell(key, raw, { isAssessmentKey: isAssessmentStorageKey });
    if (!checked.ok) {
      // Only fully separate comparison/history cells may be omitted. In
      // particular, active GDPR state, autosave, profiles, unknown schemas,
      // non-assessment cells and structural/size budgets never use this path.
      if (!ancillary(key) || !repairable.has(checked.reason) || typeof raw !== 'string')
        return failed();
      omitted.push({ ...describe([key, raw]), reason: checked.reason });
    } else {
      nodes += checked.nodes;
      if (nodes > RECOVERY_LIMITS.nodes) return failed();
      kept[key] = raw;
    }
  }
  if (!omitted.length) return failed();
  const previous = inspectRecoveryReports(kept[RECOVERY_REPORT_KEY]);
  if (!previous.ok) return previous;
  if (previous.reports.length >= REPORT_MAX_GENERATIONS) return failed('recovery-report-limit');
  const report = {
    kind: 'ancillary-cell-recovery',
    sourceDigest: canonicalHashSync({ snapshotRaw, metadataRaw: metadataRaw ?? null }),
    targetDigest: canonicalHashSync(kept),
    kept: Object.entries(kept).map(describe),
    omitted,
  };
  const receipt = canonicalStringify({ schemaVersion: 1, reports: [...previous.reports, report] });
  const valid = inspectRecoveryReports(receipt);
  if (!valid.ok) return valid;
  const candidate = { ...kept, [RECOVERY_REPORT_KEY]: receipt };
  // Re-run the complete module/domain/dependency/metadata contract, including
  // the final byte budget. A successful individual-cell probe is not authority.
  const verified = await verifySnapshot(candidate, metadataRaw);
  if (!verified.ok) return { ...verified, ok: false };
  return { ...verified, partial: true, recoveryReports: valid.reports };
}
