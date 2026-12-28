/** Read-only reader of the assessment package and the encrypted vault for
 * the recovery dialog (version contract in
 * portfolio/assessment-package-contract.js). No portfolio manager, persistent key or file-handle store. The package carries a
 * Combined cell with reader stamp; the recovery router applies the Combined
 * contract to that cell like to any other.
 */
import { canonicalHash, base64ToBytes } from '../../export/integrity.js';
import { parseRecoveryJson, isJsonRecord } from './validation.js';
import { OWN_FILE_LIMITS } from './own-file-limits.js';
import { AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE } from '../../contracts.js';
import {
  ASSESSMENT_PACKAGE_EXPORT_TYPE,
  ASSESSMENT_PACKAGE_MIN_READER_VERSION,
  ASSESSMENT_PACKAGE_SCHEMA_VERSION,
  ASSESSMENT_VAULT_SCHEMA_VERSION,
} from '../../portfolio/assessment-package-contract.js';

export const PACKAGE_TYPE = ASSESSMENT_PACKAGE_EXPORT_TYPE;
export const VAULT_TYPE = 'riskfant-assessment-vault';
const KEY_TYPE = 'rkf-assessment-vault-private-key';
const ALGORITHMS = ['RSA-OAEP-4096-SHA-256'];
// Base64 wrapping grows the package by a third; a valid package is not
// rejected merely because its encrypted representation is larger.
export const VAULT_MAX_BYTES = Math.ceil((OWN_FILE_LIMITS.fileBytes * 4) / 3) + 1024 * 1024;
const parsePackage = (value) =>
  parseRecoveryJson(value, { maxBytes: OWN_FILE_LIMITS.fileBytes, limits: OWN_FILE_LIMITS });

export async function inspectRecoveryPackage(payload) {
  const parsed = parsePackage(payload);
  if (!parsed.ok) return parsed;
  payload = parsed.value;
  if (!isJsonRecord(payload)) return { ok: false, reason: 'recovery-envelope-invalid' };
  if (
    payload.exportType !== PACKAGE_TYPE ||
    payload.schemaVersion !== ASSESSMENT_PACKAGE_SCHEMA_VERSION ||
    payload.minReaderVersion !== ASSESSMENT_PACKAGE_MIN_READER_VERSION
  )
    return { ok: false, reason: 'recovery-schema-unsupported' };
  if (!isJsonRecord(payload.project) || !isJsonRecord(payload.compat?.snapshot))
    return { ok: false, reason: 'recovery-envelope-invalid' };
  const { integrity, ...signed } = payload;
  if ((await canonicalHash(signed)) !== integrity?.canonicalHash)
    return { ok: false, reason: 'recovery-checksum-mismatch' };
  const snapshot = payload.compat.snapshot;
  let autosave, profile;
  try {
    autosave = JSON.parse(snapshot[AUTOSAVE_KEY] || '{}');
    profile = snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]
      ? JSON.parse(snapshot[KEY_ASSESSMENT_CUSTOMIZATION_PROFILE])
      : autosave.customizationProfile;
  } catch {
    return { ok: false, reason: 'recovery-json-invalid' };
  }
  const declared = payload.manifest?.customizationProfileDependency;
  if (
    profile &&
    (!declared ||
      declared.status !== 'included' ||
      declared.fingerprint !== profile.provenance?.fingerprint ||
      declared.profileId !== profile.profileId ||
      declared.profileVersion !== profile.profileVersion ||
      declared.snapshotKey !== KEY_ASSESSMENT_CUSTOMIZATION_PROFILE)
  ) {
    return { ok: false, reason: 'recovery-package-dependency-mismatch' };
  }
  if (!profile && declared) return { ok: false, reason: 'recovery-package-dependency-mismatch' };
  const moduleModel = payload.modules?.threats?.riskModel;
  if (
    moduleModel &&
    ['id', 'schemaVersion', 'canonicalHash'].some(
      (key) => moduleModel[key] !== autosave.riskModel?.[key],
    )
  )
    return { ok: false, reason: 'recovery-package-model-mismatch' };
  return {
    ok: true,
    snapshot,
    name: String(payload.project.name || 'Assessment'),
    id: String(payload.project.id || 'package'),
    warnings: [
      'single-assessment-export',
      ...(payload.scope?.mode === 'selected-module' ? ['selected-modules-package'] : []),
      ...(payload.scope?.registerNotes === 'omitted' ? ['package-without-register-notes'] : []),
    ],
  };
}

export async function decryptRecoveryVault(vault, keyInput) {
  const bounded = parseRecoveryJson(vault, { maxBytes: VAULT_MAX_BYTES });
  if (!bounded.ok) return bounded;
  vault = bounded.value;
  if (!isJsonRecord(vault)) return { ok: false, reason: 'recovery-envelope-invalid' };
  if (vault.exportType !== VAULT_TYPE || vault.schemaVersion !== ASSESSMENT_VAULT_SCHEMA_VERSION)
    return { ok: false, reason: 'recovery-schema-unsupported' };
  if (!keyInput) return { ok: false, reason: 'recovery-private-key-required' };
  const parsed = parseRecoveryJson(keyInput, { maxBytes: 64 * 1024 });
  if (!parsed.ok) return parsed;
  const key = parsed.value;
  if (
    !isJsonRecord(key) ||
    key.exportType !== KEY_TYPE ||
    key.schemaVersion !== ASSESSMENT_VAULT_SCHEMA_VERSION ||
    !isJsonRecord(key.privateKey) ||
    key.privateKey.kty !== 'RSA'
  )
    return { ok: false, reason: 'recovery-private-key-invalid' };
  if (!vault.vault?.keyId || vault.vault.keyId !== key.keyId)
    return { ok: false, reason: 'recovery-key-mismatch' };
  if (
    !ALGORITHMS.includes(vault.vault.crypto?.keyWrap) ||
    key.algorithm !== vault.vault.crypto.keyWrap ||
    vault.vault.crypto?.contentEncryption !== 'AES-256-GCM'
  )
    return { ok: false, reason: 'recovery-crypto-unsupported' };
  if (
    !Array.isArray(vault.records) ||
    vault.records.length !== 1 ||
    vault.records[0]?.type !== 'assessment-package'
  )
    return { ok: false, reason: 'recovery-vault-records-unsupported' };
  const record = vault.records[0];
  const validBase64 = (value) =>
    typeof value === 'string' && value.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(value);
  if (![record.iv, record.wrappedKey, record.cipherText].every(validBase64))
    return { ok: false, reason: 'recovery-vault-invalid' };
  const iv = base64ToBytes(record.iv);
  const wrapped = base64ToBytes(record.wrappedKey);
  const ciphertext = base64ToBytes(record.cipherText);
  const expectedKeyBytes = 512;
  if (
    iv?.length !== 12 ||
    wrapped?.length !== expectedKeyBytes ||
    !ciphertext ||
    ciphertext.length < 16 ||
    ciphertext.length > OWN_FILE_LIMITS.fileBytes + 16
  )
    return { ok: false, reason: 'recovery-vault-invalid' };
  // RSA-OAEP and AES-GCM exist only in Web Crypto, which browsers offer in a
  // secure context only. Over plain http the decryption is impossible; name
  // that instead of reporting a wrong key or a damaged file.
  if (typeof globalThis.crypto?.subtle?.decrypt !== 'function')
    return { ok: false, reason: 'recovery-secure-context-required' };
  try {
    const privateKey = await crypto.subtle.importKey(
      'jwk',
      key.privateKey,
      { name: 'RSA-OAEP', hash: 'SHA-256' },
      false,
      ['unwrapKey'],
    );
    const contentKey = await crypto.subtle.unwrapKey(
      'raw',
      wrapped,
      privateKey,
      { name: 'RSA-OAEP' },
      { name: 'AES-GCM', length: 256 },
      false,
      ['decrypt'],
    );
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, contentKey, ciphertext);
    const decoded = parsePackage(new TextDecoder('utf-8', { fatal: true }).decode(plain));
    if (!decoded.ok) return decoded;
    const checked = await inspectRecoveryPackage(decoded.value);
    if (!checked.ok) return checked;
    // Never return the private key/JWK or persist it as part of recovery.
    return { ok: true, payload: decoded.value };
  } catch {
    return { ok: false, reason: 'recovery-decrypt-failed' };
  }
}
