/**
 * @file export/evidence-bundle.js
 * @module export/evidence-bundle
 *
 * Pure, container-agnostic assembler + verifier for the riskfant
 * Evidence Bundle.
 *
 * An evidence bundle binds the rendered reports (PDF/XLSX) and the
 * machine-readable state (JSON) of an AI risk assessment into ONE verifiable
 * artifact with a per-file SHA-256 manifest, a human-readable checksum list, a
 * provenance record and an OPTIONAL detached signature over the bundle hash.
 *
 * Scope of this module (hash only plus a signature hook):
 *   - It produces an ordered list of files `{path, role, format, bytes}` plus a
 *     `manifest.json`, `SHA256SUMS.txt`, `provenance.json` and `README.txt`.
 *   - It does NOT zip. Zipping is a thin adapter (fflate); keeping the core
 *     container-agnostic makes it fully unit-testable.
 *   - It does NOT fetch the report bytes itself. The caller (the export action)
 *     passes already-rendered report/data bytes in `contentFiles`.
 *   - Signing is a pluggable hook: pass `signer(bundleHash)` to attach a
 *     signature, pass `verifier(bundleHash, signature)` to check one. With no
 *     signer the bundle is integrity-only (hash + provenance), which is the
 *     default for the offline app. Signing with a managed key plugs into the
 *     same hook.
 *
 * Determinism: callers MUST pass `createdAt` (ISO string). Nothing here reads
 * the wall clock, so the same input yields byte-identical manifest output and
 * an identical `bundleHash`, which is what the determinism gate asserts.
 */

import { canonicalHash, hashBytes, utf8, fromUtf8 } from './integrity.js';
import { unzip } from './zip-store.js';

export const EVIDENCE_BUNDLE_MANIFEST_FORMAT = 'riskfant.evidence-bundle.manifest.v1';
export const EVIDENCE_BUNDLE_PROVENANCE_FORMAT = 'riskfant.evidence-bundle.provenance.v1';
export const EVIDENCE_BUNDLE_SCHEMA_VERSION = '1.0';
export const EVIDENCE_BUNDLE_GENERATOR = 'riskfant-evidence-bundle';
/** The package holds all six reports; the only profile that versions before the choice can check. */
export const EVIDENCE_BUNDLE_COMPLETENESS_PROFILE = 'six-module-reports-v1';
/** The package holds the reports that `contents` of its manifest states. */
export const EVIDENCE_BUNDLE_SELECTED_PROFILE = 'selected-reports-v1';

export const EVIDENCE_BUNDLE_PATHS = Object.freeze({
  manifest: 'manifest.json',
  checksums: 'SHA256SUMS.txt',
  provenance: 'provenance.json',
  readme: 'README.txt',
  signature: 'signature/bundle.sig.json',
});

export const EVIDENCE_BUNDLE_REQUIRED_CONTENT_PATHS = Object.freeze([
  'reports/threats.pdf',
  'reports/eu-ai-act.pdf',
  'reports/dsgvo.pdf',
  'reports/threats.xlsx',
  'reports/eu-ai-act.xlsx',
  'reports/dsgvo.xlsx',
  'data/assessment-state.json',
]);
const STATE_PATH = 'data/assessment-state.json';
const ALWAYS_REQUIRED_PATHS = Object.freeze([
  STATE_PATH,
  EVIDENCE_BUNDLE_PATHS.provenance,
  EVIDENCE_BUNDLE_PATHS.readme,
]);
/** Files of the reports that the manifest states. */
const statedFiles = (contents) => (contents || []).flatMap((report) => report?.files || []);

/** Integrity statement of an offline bundle without a managed signing key. */
export const EVIDENCE_BUNDLE_INTEGRITY_MODE = 'sha256-manifest';
export const EVIDENCE_BUNDLE_UNSIGNED_REASON = 'no-managed-signing-key-in-offline-build';
const SHA256_PREFIXED_RE = /^sha256:[0-9a-f]{64}$/;
const RELEASE_VERSION_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

const CONTENT_ROLES = new Set(['report', 'data']);

export class EvidenceBundleArtifactError extends Error {
  constructor(code, path, cause = null, details = null) {
    super(`Required evidence-bundle artifact could not be built: ${path}`);
    this.name = 'EvidenceBundleArtifactError';
    this.code = code;
    this.path = path;
    if (cause) this.cause = cause;
    if (details) this.details = details;
  }
}

/**
 * Run required artifact builders fail-closed. A hash-valid partial bundle is
 * more dangerous than no bundle because it can be mistaken for a complete
 * audit record.
 */
export async function collectRequiredBundleArtifacts(jobs = []) {
  const files = [];
  for (const job of jobs) {
    const path = String(job?.path || '').trim();
    if (!path || typeof job?.build !== 'function') {
      throw new EvidenceBundleArtifactError('required-artifact-invalid-job', path || '(unknown)');
    }
    let bytes;
    try {
      bytes = await job.build();
    } catch (error) {
      throw new EvidenceBundleArtifactError('required-artifact-build-failed', path, error);
    }
    const normalized =
      bytes instanceof Uint8Array
        ? bytes
        : bytes instanceof ArrayBuffer
          ? new Uint8Array(bytes)
          : null;
    if (!normalized || normalized.length === 0) {
      throw new EvidenceBundleArtifactError('required-artifact-empty', path);
    }
    files.push({
      path,
      role: job.role || 'report',
      format: job.format || 'application/octet-stream',
      bytes: normalized,
    });
  }
  return files;
}

function byPath(a, b) {
  return a.path < b.path ? -1 : a.path > b.path ? 1 : 0;
}

/** Stable, human-readable JSON. Key order is controlled by construction. */
function stableJson(value) {
  return JSON.stringify(value, null, 2) + '\n';
}

function parseJsonBytes(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  try {
    const value = JSON.parse(fromUtf8(bytes));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

function assertContentFiles(contentFiles, contents) {
  if (!Array.isArray(contentFiles) || contentFiles.length === 0) {
    throw new TypeError('[rkf evidence-bundle] contentFiles must be a non-empty array.');
  }
  const seen = new Set();
  for (const file of contentFiles) {
    if (!file || typeof file.path !== 'string' || !file.path.trim()) {
      throw new TypeError('[rkf evidence-bundle] each content file needs a non-empty path.');
    }
    if (seen.has(file.path)) {
      throw new TypeError(`[rkf evidence-bundle] duplicate content path: ${file.path}`);
    }
    seen.add(file.path);
    if (!CONTENT_ROLES.has(file.role)) {
      throw new TypeError(
        `[rkf evidence-bundle] content role must be report|data (got ${file.role}).`,
      );
    }
    if (!(file.bytes instanceof Uint8Array)) {
      throw new TypeError(`[rkf evidence-bundle] content bytes must be Uint8Array: ${file.path}`);
    }
    const reserved = Object.values(EVIDENCE_BUNDLE_PATHS);
    if (reserved.includes(file.path)) {
      throw new TypeError(
        `[rkf evidence-bundle] content path collides with a reserved path: ${file.path}`,
      );
    }
  }
  const stated = contents
    ? [STATE_PATH, ...statedFiles(contents)]
    : EVIDENCE_BUNDLE_REQUIRED_CONTENT_PATHS;
  for (const path of stated) {
    if (!seen.has(path)) {
      throw new TypeError(`[rkf evidence-bundle] required content path missing: ${path}`);
    }
  }
  for (const { path, role } of contentFiles) {
    if (role === 'report' && !stated.includes(path)) {
      throw new TypeError(`[rkf evidence-bundle] report is not stated in the contents: ${path}`);
    }
  }
}

function text(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function buildCatalogProvenance(catalog = {}) {
  const origin = catalog?.origin === 'custom' ? 'custom' : 'bundled';
  const id = text(catalog?.id) || null;
  const version = text(catalog?.version) || null;
  return {
    applicable: true,
    origin,
    id,
    version,
    hash: text(catalog?.hash) || null,
    // A user-supplied (custom) catalog may legitimately declare no id/version; that
    // is stated explicitly instead of a silent null. Its canonical hash is the
    // binding identity. The bundled product catalog always declares both.
    ...(origin === 'custom' ? { declared: { id: id !== null, version: version !== null } } : {}),
  };
}

function buildIntegrityProvenance(integrity = {}, { signed = false } = {}) {
  return {
    mode: EVIDENCE_BUNDLE_INTEGRITY_MODE,
    signature: signed ? 'detached' : 'none',
    signatureReason: signed
      ? null
      : text(integrity?.signatureReason) || EVIDENCE_BUNDLE_UNSIGNED_REASON,
  };
}

/**
 * Build the provenance record. `createdAt` is injected for determinism.
 *
 * Every field is sourced by the caller from the same objects that land in
 * `data/assessment-state.json` (contentVersion, riskModel) plus the build info
 * (app version). Missing values stay `null` here on purpose: assembleBundle()
 * runs assertProvenanceComplete() and refuses to emit a bundle with gaps.
 *
 * @param {object} ctx
 * @returns {object}
 */
export function buildProvenance(ctx = {}) {
  const app = ctx.app || {};
  const brand = ctx.brand || {};
  const riskModel = ctx.riskModel || {};
  const content = ctx.content || {};
  return {
    format: EVIDENCE_BUNDLE_PROVENANCE_FORMAT,
    createdAt: ctx.createdAt || null,
    generator: ctx.generator || EVIDENCE_BUNDLE_GENERATOR,
    app: {
      name: text(app.name) || 'riskfant',
      version: text(app.version) || null,
    },
    brand: { id: text(brand.id) || null },
    catalog: buildCatalogProvenance(ctx.catalog || {}),
    riskModel: {
      id: text(riskModel.id) || null,
      schemaVersion: text(riskModel.schemaVersion) || null,
      canonicalHash: text(riskModel.canonicalHash) || null,
    },
    content: {
      fingerprint: text(content.fingerprint) || null,
      sources: text(content.sources) || null,
    },
    integrity: buildIntegrityProvenance(ctx.integrity || {}, { signed: ctx.signed === true }),
    schemaVersions: {
      bundle: EVIDENCE_BUNDLE_SCHEMA_VERSION,
      manifest: EVIDENCE_BUNDLE_MANIFEST_FORMAT,
      provenance: EVIDENCE_BUNDLE_PROVENANCE_FORMAT,
    },
  };
}

/**
 * List the provenance fields that are missing or malformed. An empty list
 * means the record is complete. Every field is mandatory: a hash-valid bundle
 * with `null` provenance would be mistaken for a complete audit record.
 *
 * @param {object} provenance
 * @returns {string[]}
 */
export function listIncompleteProvenanceFields(provenance) {
  const p = provenance && typeof provenance === 'object' ? provenance : {};
  const missing = [];
  const need = (ok, field) => {
    if (!ok) missing.push(field);
  };
  need(typeof p.createdAt === 'string' && p.createdAt.trim() !== '', 'createdAt');
  need(RELEASE_VERSION_RE.test(text(p.app?.version)), 'app.version');
  need(text(p.brand?.id) !== '', 'brand.id');
  const catalog = p.catalog || {};
  need(catalog.applicable === true, 'catalog.applicable');
  need(catalog.origin === 'bundled' || catalog.origin === 'custom', 'catalog.origin');
  const declared = catalog.origin === 'custom' ? catalog.declared || {} : null;
  // Bundled catalog: id + version mandatory. Custom catalog: mandatory unless
  // explicitly declared absent (declared.id/version === false).
  if (!declared || declared.id !== false) need(text(catalog.id) !== '', 'catalog.id');
  if (!declared || declared.version !== false)
    need(text(catalog.version) !== '', 'catalog.version');
  need(SHA256_PREFIXED_RE.test(text(catalog.hash)), 'catalog.hash');
  need(text(p.riskModel?.id) !== '', 'riskModel.id');
  need(text(p.riskModel?.schemaVersion) !== '', 'riskModel.schemaVersion');
  need(SHA256_PREFIXED_RE.test(text(p.riskModel?.canonicalHash)), 'riskModel.canonicalHash');
  need(text(p.content?.fingerprint) !== '', 'content.fingerprint');
  need(text(p.content?.sources) !== '', 'content.sources');
  const integrity = p.integrity || {};
  need(integrity.mode === EVIDENCE_BUNDLE_INTEGRITY_MODE, 'integrity.mode');
  need(integrity.signature === 'none' || integrity.signature === 'detached', 'integrity.signature');
  if (integrity.signature === 'none') {
    need(text(integrity.signatureReason) !== '', 'integrity.signatureReason');
  }
  return missing;
}

/**
 * Fail closed on an incomplete provenance record.
 * @param {object} provenance
 * @throws {EvidenceBundleArtifactError} code 'provenance-incomplete'
 */
export function assertProvenanceComplete(provenance) {
  const missing = listIncompleteProvenanceFields(provenance);
  if (missing.length) {
    throw new EvidenceBundleArtifactError(
      'provenance-incomplete',
      EVIDENCE_BUNDLE_PATHS.provenance,
      null,
      { missing },
    );
  }
}

/**
 * Compare provenance.json against the bundled state JSON. Both are hashed into
 * the manifest, so this is a semantic (not an integrity) check: it catches a
 * producer that stamps provenance from a different source than the state it
 * ships. Returns the first mismatching field or null.
 *
 * @param {object} provenance
 * @param {object} state  parsed data/assessment-state.json
 * @returns {string|null}
 */
export function findProvenanceStateMismatch(provenance, state) {
  const p = provenance && typeof provenance === 'object' ? provenance : {};
  const s = state && typeof state === 'object' ? state : {};
  const contentVersion =
    s.contentVersion && typeof s.contentVersion === 'object' ? s.contentVersion : {};
  const stateCatalog = contentVersion.catalog || {};
  if (text(p.catalog?.id) !== text(stateCatalog.id)) return 'catalog.id';
  if (text(p.catalog?.version) !== text(stateCatalog.version)) return 'catalog.version';
  const stateRiskModel = s.riskModel && typeof s.riskModel === 'object' ? s.riskModel : {};
  if (text(p.riskModel?.id) !== text(stateRiskModel.id)) return 'riskModel.id';
  if (text(p.riskModel?.schemaVersion) !== text(stateRiskModel.schemaVersion)) {
    return 'riskModel.schemaVersion';
  }
  if (text(p.riskModel?.canonicalHash) !== text(stateRiskModel.canonicalHash)) {
    return 'riskModel.canonicalHash';
  }
  if (text(p.content?.fingerprint) !== text(contentVersion.fingerprint))
    return 'content.fingerprint';
  if (text(p.content?.sources) !== text(contentVersion.sources)) return 'content.sources';
  const generator = s.generator && typeof s.generator === 'object' ? s.generator : null;
  if (!generator || text(generator.version) !== text(p.app?.version)) return 'app.version';
  return null;
}

/** Short, display-safe provenance summary for the verify result (UI/CLI). */
function provenanceSummary(provenance) {
  if (!provenance || typeof provenance !== 'object') return null;
  return {
    appVersion: text(provenance.app?.version) || null,
    createdAt: text(provenance.createdAt) || null,
    integrity: text(provenance.integrity?.mode) || null,
  };
}

function renderSha256Sums(entries) {
  return (
    entries
      .slice()
      .sort(byPath)
      .map((entry) => `${String(entry.sha256).replace(/^sha256:/, '')}  ${entry.path}`)
      .join('\n') + '\n'
  );
}

/** Breaks a text of the README after a word. */
function wrapLine(value, indent) {
  const lines = [];
  for (const word of value.split(' ')) {
    const last = lines.length - 1;
    if (last >= 0 && `${indent}${lines[last]} ${word}`.length <= 80) lines[last] += ` ${word}`;
    else lines.push(word);
  }
  return lines.map((line) => indent + line);
}

/**
 * A report in the package.
 * @typedef {object} BundleReport
 * @property {'analysis'|'aiact'|'gdpr'} report
 * @property {string} name module name for the README
 * @property {string[]} files paths of the report in its formats
 * @property {string[]|null} chapters ids of the chosen chapters (export/report-sections.js), null
 *   when the report holds everything
 * @property {string[]|null} chapterNames their names for the README
 */

// The README names the verification path as the interface labels it: the
// interface in src/ui-v2 calls the function "Nachweispaket prüfen" under
// "Exporte & Berichte", the other interface "Bundle prüfen" under "Export".

/**
 * README of the bundle. It names only verification paths the recipient
 * actually has: the "Verify bundle" button of the app and the operating
 * system's own SHA-256 tools. Internal repository tooling is never referenced.
 * DE and EN keep the same section structure.
 *
 * @param {'de'|'en'} lang
 * @param {object} [provenance]  the record written to provenance.json
 * @param {{newInterface?:boolean, contents?:BundleReport[]|null}} [options]  which interface labels
 *   the README names (default: true, the src/ui-v2 labels) and the reports of the package
 */
export function renderReadme(lang, provenance = {}, options = {}) {
  const newInterface = options.newInterface ?? true;
  const p = provenance && typeof provenance === 'object' ? provenance : {};
  const appVersion = text(p.app?.version) || '-';
  const createdAt = text(p.createdAt) || '-';
  const signed = p.integrity?.signature === 'detached';
  const { contents = null } = options;
  /** The reports with their files and, after a choice, their chapters. */
  const reportLines = (heading, chaptersLabel) =>
    contents
      ? contents.flatMap(({ name, files, chapterNames }, i) => [
          ...(i ? [] : [heading]),
          `                   ${name}: ${files.map((path) => path.split('/').pop()).join(', ')}`,
          ...(chapterNames
            ? wrapLine(`${chaptersLabel}: ${chapterNames.join(', ')}`, '                     ')
            : []),
        ])
      : [heading];
  const de = [
    'riskfant Nachweispaket',
    '',
    ...(contents && !contents.length
      ? [
          'Dieses Paket enthält den maschinenlesbaren Zustand (JSON) einer',
          'KI-Risikobewertung als prüfbaren Nachweis.',
        ]
      : [
          'Dieses Paket bündelt die Berichte (PDF/XLSX) und den maschinenlesbaren',
          'Zustand (JSON) einer KI-Risikobewertung zu einem prüfbaren Nachweis.',
        ]),
    '',
    'Herkunft:',
    `  App-Version:    ${appVersion}`,
    `  Erstellt am:    ${createdAt}`,
    '  Details:        provenance.json (Katalog, Risikomodell, Inhaltsstand)',
    '',
    'Inhalt:',
    ...reportLines('  reports/         Berichte (PDF, XLSX)', 'Enthaltene Kapitel'),
    '  data/            maschinenlesbarer Zustand, wieder einlesbar; ohne Kommentare,',
    '                   Verlauf und Ticketreferenzen der Maßnahmen und ohne',
    '                   Sicherungspunkte des DSGVO-Checks',
    '  manifest.json    Datei-Inventar mit SHA-256 je Datei und Gesamt-Hash (bundleHash)',
    '  SHA256SUMS.txt   Prüfsummen aller Dateien',
    '  provenance.json  Herkunft (App-, Katalog-, Risikomodell-Version, Zeitpunkt)',
    ...(signed ? ['  signature/       Signatur über den bundleHash'] : []),
    '',
    'Integrität:',
    ...(signed
      ? [
          '  SHA-256-Manifest mit Signatur über den bundleHash (verwalteter Schlüssel).',
          '  Die Signatur wird mit dem öffentlichen Schlüssel des Herausgebers geprüft.',
        ]
      : [
          '  SHA-256-Manifest, ohne Signatur. Die Offline-Ausgabe besitzt keinen',
          '  verwalteten Signaturschlüssel; die Prüfsummen belegen Unverändertheit,',
          '  nicht die Identität des Erstellers.',
        ]),
    '',
    'Prüfen:',
    newInterface
      ? '  In der App:     Exporte & Berichte > Nachweispaket > "Nachweispaket prüfen", ZIP-Datei wählen'
      : '  In der App:     Export > Evidence-Bundle > "Bundle prüfen", ZIP-Datei wählen',
    '  Linux:          sha256sum -c SHA256SUMS.txt',
    '  macOS:          shasum -a 256 -c SHA256SUMS.txt',
    '  Windows:        Get-FileHash -Algorithm SHA256 <Datei>   (PowerShell;',
    '                  Ergebnis mit der Zeile in SHA256SUMS.txt vergleichen)',
    '',
    'Jede Änderung an einer Datei ändert deren SHA-256 und den bundleHash.',
    ...(signed
      ? []
      : [
          'Ohne Signatur belegt die Prüfung Unverändertheit nur gegenüber einem',
          'getrennt aufbewahrten bundleHash bzw. getrennt aufbewahrten',
          'SHA256SUMS.txt: Wer Dateien ändert und Manifest sowie Prüfsummen neu',
          'berechnet, erzeugt ein Paket, das die Prüfung erneut besteht.',
          'Bewahren Sie den bundleHash (manifest.json) deshalb außerhalb des',
          'Pakets auf, z. B. im Prüfbericht oder Ticket, und vergleichen Sie ihn.',
        ]),
  ];
  const en = [
    'riskfant evidence package',
    '',
    ...(contents && !contents.length
      ? [
          'This package holds the machine-readable state (JSON) of an AI risk',
          'assessment as a verifiable record.',
        ]
      : [
          'This package binds the reports (PDF/XLSX) and the machine-readable state',
          '(JSON) of an AI risk assessment into one verifiable record.',
        ]),
    '',
    'Provenance:',
    `  App version:    ${appVersion}`,
    `  Created at:     ${createdAt}`,
    '  Details:        provenance.json (catalog, risk model, content state)',
    '',
    'Contents:',
    ...reportLines('  reports/         reports (PDF, XLSX)', 'Chapters included'),
    '  data/            machine-readable state, re-importable; without comments,',
    '                   history and ticket references of the measures and without',
    '                   backup points of the GDPR Check',
    '  manifest.json    file inventory with per-file SHA-256 and a bundleHash',
    '  SHA256SUMS.txt   checksums of all files',
    '  provenance.json  provenance (app, catalog, risk model, timestamp)',
    ...(signed ? ['  signature/       signature over the bundleHash'] : []),
    '',
    'Integrity:',
    ...(signed
      ? [
          '  SHA-256 manifest with a signature over the bundleHash (managed key).',
          "  The signature is verified with the issuer's public key.",
        ]
      : [
          '  SHA-256 manifest, unsigned. The offline build has no managed',
          '  signing key; the checksums prove the files are unchanged, not who',
          '  created them.',
        ]),
    '',
    'Verify:',
    newInterface
      ? '  In the app:     Exports & reports > Evidence package > "Verify evidence package", choose the ZIP file'
      : '  In the app:     Export > Evidence Bundle > "Verify bundle", choose the ZIP file',
    '  Linux:          sha256sum -c SHA256SUMS.txt',
    '  macOS:          shasum -a 256 -c SHA256SUMS.txt',
    '  Windows:        Get-FileHash -Algorithm SHA256 <file>   (PowerShell;',
    '                  compare the result with the line in SHA256SUMS.txt)',
    '',
    'Any change to a file changes its SHA-256 and the bundleHash.',
    ...(signed
      ? []
      : [
          'Without a signature, verification proves the files unchanged only',
          'against a bundleHash or SHA256SUMS.txt kept separately: anyone who',
          'changes files and recomputes the manifest and checksums produces a',
          'package that passes verification again. Keep the bundleHash',
          '(manifest.json) outside the package, e.g. in the audit report or',
          'ticket, and compare it.',
        ]),
  ];
  return (lang === 'en' ? en : de).join('\n') + '\n';
}

/**
 * Assemble the full set of bundle files (container-agnostic).
 *
 * @param {object} params
 * @param {Array<{path:string,role:'report'|'data',format:string,bytes:Uint8Array}>} params.contentFiles
 * @param {object} params.provenanceCtx
 * @param {string} params.createdAt  ISO timestamp (injected for determinism)
 * @param {'de'|'en'} [params.lang]
 * @param {string} [params.generator]
 * @param {BundleReport[]|null} [params.contents]  the reports among `contentFiles`; without it the
 *   package has to hold all six
 * @param {(bundleHash:string)=>Promise<object>|object} [params.signer]
 * @returns {Promise<{files:Array, manifest:object, bundleHash:string, provenance:object}>}
 */
export async function assembleBundle({
  contentFiles,
  provenanceCtx = {},
  createdAt,
  lang = 'de',
  generator = EVIDENCE_BUNDLE_GENERATOR,
  contents = null,
  signer = null,
} = {}) {
  assertContentFiles(contentFiles, contents);
  if (typeof createdAt !== 'string' || !createdAt) {
    throw new TypeError(
      '[rkf evidence-bundle] createdAt (ISO string) is required for deterministic output.',
    );
  }

  const provenance = buildProvenance({
    ...provenanceCtx,
    createdAt,
    generator,
    signed: typeof signer === 'function',
  });
  // Fail closed: no hash-valid bundle with null/blank provenance, and no
  // provenance that disagrees with the state JSON it ships next to.
  assertProvenanceComplete(provenance);
  const stateMismatch = findProvenanceStateMismatch(
    provenance,
    parseJsonBytes(contentFiles.find((file) => file.path === STATE_PATH)?.bytes),
  );
  if (stateMismatch) {
    throw new EvidenceBundleArtifactError(
      'provenance-state-mismatch',
      EVIDENCE_BUNDLE_PATHS.provenance,
      null,
      {
        field: stateMismatch,
      },
    );
  }
  const provenanceFile = {
    path: EVIDENCE_BUNDLE_PATHS.provenance,
    role: 'provenance',
    format: 'application/json',
    bytes: utf8(stableJson(provenance)),
  };
  const readmeFile = {
    path: EVIDENCE_BUNDLE_PATHS.readme,
    role: 'readme',
    format: 'text/plain; charset=utf-8',
    bytes: utf8(renderReadme(lang, provenance, { contents })),
  };

  // Files covered by the manifest (everything except manifest.json + SHA256SUMS.txt).
  const manifestInputs = [...contentFiles, provenanceFile, readmeFile];
  const filesWithHash = [];
  for (const file of manifestInputs) {
    filesWithHash.push({ ...file, sha256: await hashBytes(file.bytes) });
  }

  // bundleHash binds path + content hash of every covered file (order-independent).
  const bundleProjection = filesWithHash
    .map((file) => ({ path: file.path, sha256: file.sha256 }))
    .sort(byPath);
  const bundleHash = await canonicalHash(bundleProjection);

  const signature = signer ? await signer(bundleHash) : null;
  if (signer && !signature) {
    // provenance.json already states a detached signature; never ship a bundle
    // whose integrity statement is false.
    throw new EvidenceBundleArtifactError('signature-missing', EVIDENCE_BUNDLE_PATHS.signature);
  }

  const manifest = {
    format: EVIDENCE_BUNDLE_MANIFEST_FORMAT,
    schemaVersion: EVIDENCE_BUNDLE_SCHEMA_VERSION,
    completenessProfile: EVIDENCE_BUNDLE_REQUIRED_CONTENT_PATHS.every((path) =>
      contentFiles.some((file) => file.path === path),
    )
      ? EVIDENCE_BUNDLE_COMPLETENESS_PROFILE
      : EVIDENCE_BUNDLE_SELECTED_PROFILE,
    generator,
    createdAt,
    bundleHash,
    signature: signature || null,
    provenanceHash: provenanceFile
      ? filesWithHash.find((f) => f.path === provenanceFile.path).sha256
      : null,
    files: filesWithHash
      .map((file) => ({
        path: file.path,
        role: file.role,
        format: file.format,
        bytes: file.bytes.length,
        sha256: file.sha256,
      }))
      .sort(byPath),
    ...(contents && {
      contents: contents.map(({ report, files, chapters }) => ({ report, files, chapters })),
    }),
  };
  const manifestFile = {
    path: EVIDENCE_BUNDLE_PATHS.manifest,
    role: 'manifest',
    format: 'application/json',
    bytes: utf8(stableJson(manifest)),
  };

  // SHA256SUMS lists every file except itself (content + provenance + readme + manifest.json).
  const sumsEntries = [
    ...filesWithHash.map((f) => ({ path: f.path, sha256: f.sha256 })),
    { path: manifestFile.path, sha256: await hashBytes(manifestFile.bytes) },
  ];
  const sumsFile = {
    path: EVIDENCE_BUNDLE_PATHS.checksums,
    role: 'checksums',
    format: 'text/plain; charset=utf-8',
    bytes: utf8(renderSha256Sums(sumsEntries)),
  };

  const files = [
    ...contentFiles.map((f) => ({ path: f.path, role: f.role, format: f.format, bytes: f.bytes })),
    provenanceFile,
    readmeFile,
    manifestFile,
    sumsFile,
  ];
  if (signature) {
    files.push({
      path: EVIDENCE_BUNDLE_PATHS.signature,
      role: 'signature',
      format: 'application/json',
      bytes: utf8(stableJson(signature)),
    });
  }

  return { files, manifest, bundleHash, provenance };
}

/** Build a `{path: bytes}` map from a file list - convenience for the zip adapter and verify. */
export function bundleFileMap(files) {
  const map = new Map();
  for (const file of files || []) map.set(file.path, file.bytes);
  return map;
}

/** A path inside the bundle: relative, forward slashes, no parent or empty segment. */
function isSafeBundlePath(path) {
  return (
    typeof path === 'string' &&
    path !== '' &&
    !/[\\:\u0000-\u001f\u007f]/.test(path) &&
    path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..')
  );
}

/**
 * Strictly verify a bundle (recompute every manifest hash, the bundleHash and,
 * if a signature is present and a verifier is supplied, the signature). No
 * silent corrections: the first failure returns a structured reason the UI/CLI
 * can translate, mirroring the strict posture of portfolio/export-import.js.
 * The bundle must contain exactly the files its manifest lists: an additional
 * file, a path that occurs twice and an unsafe path are failures.
 *
 * @param {object} params
 * @param {Array<{path:string,bytes:Uint8Array}>} params.files
 * @param {(bundleHash:string, signature:object)=>Promise<boolean>|boolean} [params.verifier]
 * @returns {Promise<{ok:true, signature:'none'|'present-unverified'|'verified', provenance:object|null, provenanceChecked:boolean, schemaVersion:string, bundleHash:string} | {ok:false, reason:string, details?:object}>}
 */
export async function verifyBundle({ files, verifier = null } = {}) {
  const paths = new Set();
  for (const { path } of files || []) {
    if (!isSafeBundlePath(path)) return { ok: false, reason: 'unsafe-path', details: { path } };
    if (paths.has(path)) return { ok: false, reason: 'duplicate-file', details: { path } };
    paths.add(path);
  }
  const map = bundleFileMap(files);
  const manifestBytes = map.get(EVIDENCE_BUNDLE_PATHS.manifest);
  if (!manifestBytes) return { ok: false, reason: 'missing-manifest' };

  let manifest;
  try {
    manifest = JSON.parse(fromUtf8(manifestBytes));
  } catch {
    return { ok: false, reason: 'invalid-manifest' };
  }
  if (!manifest || manifest.format !== EVIDENCE_BUNDLE_MANIFEST_FORMAT) {
    return {
      ok: false,
      reason: 'unsupported-schema',
      details: { format: manifest?.format || null },
    };
  }
  if (!Array.isArray(manifest.files) || typeof manifest.bundleHash !== 'string') {
    return { ok: false, reason: 'invalid-manifest' };
  }

  const schemaVersion = String(manifest.schemaVersion || '');
  if (schemaVersion !== EVIDENCE_BUNDLE_SCHEMA_VERSION) {
    return { ok: false, reason: 'unsupported-schema', details: { schemaVersion } };
  }
  // A bundle that passes verification always had its provenance checked.
  const provenanceChecked = true;
  const allReports = manifest.completenessProfile === EVIDENCE_BUNDLE_COMPLETENESS_PROFILE;
  if (!allReports && manifest.completenessProfile !== EVIDENCE_BUNDLE_SELECTED_PROFILE) {
    return {
      ok: false,
      reason: 'unsupported-completeness-profile',
      details: { completenessProfile: manifest.completenessProfile || null },
    };
  }

  const manifestPaths = new Set(manifest.files.map((entry) => entry?.path));
  if (manifestPaths.size !== manifest.files.length) return { ok: false, reason: 'invalid-manifest' };
  const known = new Set([
    ...manifestPaths,
    EVIDENCE_BUNDLE_PATHS.manifest,
    EVIDENCE_BUNDLE_PATHS.checksums,
    ...(manifest.signature ? [EVIDENCE_BUNDLE_PATHS.signature] : []),
  ]);
  for (const path of paths) {
    if (!known.has(path)) return { ok: false, reason: 'unlisted-file', details: { path } };
  }
  if (!allReports && !Array.isArray(manifest.contents))
    return { ok: false, reason: 'invalid-manifest' };
  const stated = allReports
    ? EVIDENCE_BUNDLE_REQUIRED_CONTENT_PATHS
    : statedFiles(manifest.contents);
  for (const path of [...ALWAYS_REQUIRED_PATHS, ...stated]) {
    if (!manifestPaths.has(path)) {
      return { ok: false, reason: 'required-file-missing', details: { path } };
    }
  }
  const foreign = manifest.files.find((x) => x?.role === 'report' && !stated.includes(x.path));
  if (foreign) return { ok: false, reason: 'unlisted-file', details: { path: foreign.path } };
  if (!map.has(EVIDENCE_BUNDLE_PATHS.checksums)) {
    return {
      ok: false,
      reason: 'required-file-missing',
      details: { path: EVIDENCE_BUNDLE_PATHS.checksums },
    };
  }

  // 1) Per-file integrity.
  for (const entry of manifest.files) {
    const bytes = map.get(entry.path);
    if (!bytes) return { ok: false, reason: 'file-missing', details: { path: entry.path } };
    const actual = await hashBytes(bytes);
    if (actual !== entry.sha256) {
      return { ok: false, reason: 'checksum-fail', details: { path: entry.path } };
    }
  }

  // 2) bundleHash recomputed from the (now trusted) per-file hashes.
  const projection = manifest.files
    .map((entry) => ({ path: entry.path, sha256: entry.sha256 }))
    .sort(byPath);
  const recomputed = await canonicalHash(projection);
  if (recomputed !== manifest.bundleHash) {
    return { ok: false, reason: 'bundlehash-fail' };
  }
  const provenanceEntry = manifest.files.find(
    (entry) => entry.path === EVIDENCE_BUNDLE_PATHS.provenance,
  );
  if (!provenanceEntry || provenanceEntry.sha256 !== manifest.provenanceHash) {
    return { ok: false, reason: 'provenancehash-fail' };
  }

  // 3) SHA256SUMS cross-check (required by the completeness profile).
  const sumsBytes = map.get(EVIDENCE_BUNDLE_PATHS.checksums);
  const lines = fromUtf8(sumsBytes)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const sumPaths = new Set();
  for (const line of lines) {
    const match = line.match(/^([0-9a-f]{64})\s+(\S.*)$/i);
    if (!match) return { ok: false, reason: 'sums-fail' };
    const [, hex, path] = match;
    if (sumPaths.has(path)) {
      return { ok: false, reason: 'sums-fail', details: { path } };
    }
    sumPaths.add(path);
    const bytes = map.get(path);
    if (!bytes) return { ok: false, reason: 'sums-fail', details: { path } };
    const actual = (await hashBytes(bytes)).replace(/^sha256:/, '');
    if (actual !== hex.toLowerCase())
      return { ok: false, reason: 'sums-fail', details: { path } };
  }
  for (const path of [
    ...manifest.files.map((entry) => entry.path),
    EVIDENCE_BUNDLE_PATHS.manifest,
  ]) {
    if (!sumPaths.has(path)) {
      return { ok: false, reason: 'sums-fail', details: { path } };
    }
  }

  // 4) Provenance semantics: complete record, consistent with the bundled state
  // JSON and with the manifest's signature field.
  const provenance = parseJsonBytes(map.get(EVIDENCE_BUNDLE_PATHS.provenance));
  const missing = listIncompleteProvenanceFields(provenance);
  if (missing.length) {
    return { ok: false, reason: 'provenance-incomplete', details: { missing } };
  }
  const field = findProvenanceStateMismatch(provenance, parseJsonBytes(map.get(STATE_PATH)));
  if (field) return { ok: false, reason: 'provenance-state-mismatch', details: { field } };
  const statesSigned = provenance.integrity.signature === 'detached';
  if (statesSigned !== Boolean(manifest.signature)) {
    return { ok: false, reason: 'provenance-signature-mismatch' };
  }
  // The signature file repeats the signature of the manifest for tools that read it on its own.
  const signatureBytes = map.get(EVIDENCE_BUNDLE_PATHS.signature);
  if (
    signatureBytes &&
    stableJson(parseJsonBytes(signatureBytes)) !== stableJson(manifest.signature)
  ) {
    return {
      ok: false,
      reason: 'checksum-fail',
      details: { path: EVIDENCE_BUNDLE_PATHS.signature },
    };
  }
  const summary = provenanceSummary(provenance);
  const provenanceFields = { provenanceChecked, schemaVersion, bundleHash: manifest.bundleHash };

  // 5) Optional signature over the bundleHash.
  if (manifest.signature) {
    if (!verifier)
      return {
        ok: true,
        signature: 'present-unverified',
        provenance: summary,
        ...provenanceFields,
      };
    let valid = false;
    try {
      valid = await verifier(manifest.bundleHash, manifest.signature);
    } catch {
      valid = false;
    }
    if (!valid) return { ok: false, reason: 'signature-fail' };
    return { ok: true, signature: 'verified', provenance: summary, ...provenanceFields };
  }

  return { ok: true, signature: 'none', provenance: summary, ...provenanceFields };
}

/**
 * Entries of a bundle archive as the verifier expects them. An archive that a person or a tool
 * repacked may carry operating-system metadata (`__MACOSX/.../._name`, `.DS_Store`) and one enclosing folder;
 * both are packaging, not content: metadata is dropped and, when the manifest is not at the root but
 * every entry sits in the same single folder, that folder is removed from the paths.
 * @param {Array<{path:string,data:Uint8Array}>} entries
 */
export function bundleEntries(entries) {
  const content = (entries || []).filter(
    (e) => !/^__MACOSX\/(?:.*\/)?\._[^/]+$/.test(e.path) && !/(^|\/)\.DS_Store$/.test(e.path),
  );
  if (content.some((e) => e.path === EVIDENCE_BUNDLE_PATHS.manifest)) return content;
  const folder = content[0]?.path.includes('/') ? content[0].path.split('/')[0] + '/' : '';
  if (
    folder &&
    content.every((e) => e.path.startsWith(folder)) &&
    content.some((e) => e.path === folder + EVIDENCE_BUNDLE_PATHS.manifest)
  ) {
    return content.map((e) => ({ ...e, path: e.path.slice(folder.length) }));
  }
  return content;
}

/**
 * Verify a bundle archive (.zip): read it (stored or deflate, see zip-store.js unzip) and verify
 * the entries strictly. Pure, so the Node gate covers the same path as the interface.
 * @param {Uint8Array|ArrayBuffer} bytes
 * @param {{verifier?:Function|null}} [opts]
 */
export async function verifyBundleArchive(bytes, { verifier = null } = {}) {
  let archive;
  try {
    archive = await unzip(bytes);
  } catch (err) {
    if (err?.code === 'zip-limit') return { ok: false, reason: 'too-large' };
    throw err;
  }
  const entries = bundleEntries(archive);
  return verifyBundle({ files: entries.map((e) => ({ path: e.path, bytes: e.data })), verifier });
}
