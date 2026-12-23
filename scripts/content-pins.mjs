#!/usr/bin/env node
/**
 * Version and checksum pins of the reviewed content: the threat catalogue with its reference
 * evidence and the approval manifest of the three content packs (threat analysis, EU AI Act,
 * GDPR). The application compares these pins at runtime, for example before it shows the primary
 * source of a reference or the approval status in an export.
 *
 *   node scripts/content-pins.mjs --check          report drift, exit code 1 if there is any
 *   node scripts/content-pins.mjs --write          recompute; changed content becomes "pending"
 *   node scripts/content-pins.mjs --approve <UTC>  record the approval of the maintainers, for
 *                                                  example 2026-12-23T09:00:00Z
 *
 * --approve is for the maintainers who have read the changed content. --write and --approve also
 * renew the open catalogue file through open-core/scripts/export-catalog.mjs, which names the
 * checksum of its source.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = {
  catalog: 'src/data/threats/catalog.json',
  evidence: 'src/data/threats/reference-evidence.json',
  threatManifest: 'src/data/threats/MANIFEST.json',
  approvals: 'src/core/content-assurance/approval-manifest.json',
};
const PENDING_DECISION = 'reapproval-required-before-customer-release';
const APPROVED_DECISION = 'approved-for-customer-release';

const load = (file) => import(pathToFileURL(resolve(root, file)).href);
const readJson = (file) => JSON.parse(readFileSync(resolve(root, file), 'utf8'));
const serialize = (value) => `${JSON.stringify(value, null, 2)}\n`;
const sha256 = (text) => `sha256:${createHash('sha256').update(text).digest('hex')}`;

/** Fields a later approval writes; they are not part of what is approved. */
function withoutApproval(relation) {
  return Object.fromEntries(
    Object.entries(relation).filter(([key]) => !key.startsWith('humanApprov')),
  );
}

export async function evidencePins(evidence, catalog) {
  const { canonicalStringify, threatSemanticSnapshot } = await load(
    'src/data/threats/threat-semantic-binding.js',
  );
  const translations = {
    de: (await load('src/i18n/de.js')).default,
    en: (await load('src/i18n/en.js')).default,
  };
  const next = structuredClone(evidence);
  const binding = next.catalogBinding;
  binding.threatSemantics = {};
  binding.threatSemanticFingerprints = {};
  for (const threat of catalog.threats) {
    const snapshot = threatSemanticSnapshot(threat, translations);
    binding.threatSemantics[threat.id] = snapshot;
    binding.threatSemanticFingerprints[threat.id] = sha256(canonicalStringify(snapshot));
  }
  binding.threatSemanticSetSha256 = sha256(canonicalStringify(binding.threatSemantics));
  binding.reviewedCatalogVersion = catalog.version;
  binding.reviewedCatalogUpdatedAt = catalog.updatedAt;
  for (const relation of next.relations) {
    const fingerprint = binding.threatSemanticFingerprints[relation.threatId];
    if (!fingerprint)
      throw new Error(`reference evidence names ${relation.threatId}, which is not in the catalogue`);
    relation.threatSemanticSha256 = fingerprint;
  }
  const relations = next.relations.map(withoutApproval);
  next.relationSetSha256 = sha256(canonicalStringify(relations));
  const reviewPolicy = { ...next.reviewPolicy };
  delete reviewPolicy.humanApprovalStatus;
  next.evidenceApprovalBindingSha256 = sha256(
    canonicalStringify({
      schemaVersion: next.schemaVersion,
      version: next.version,
      updatedAt: next.updatedAt,
      reviewPolicy,
      catalogBinding: next.catalogBinding,
      documents: next.documents,
      references: next.references,
      relations,
    }),
  );
  return next;
}

/** The approval stands as long as it names exactly the content that is there. */
export function evidenceApprovalIsCurrent(evidence) {
  const approval = evidence.humanApproval || {};
  return (
    approval.status === 'approved' &&
    approval.evidenceVersion === evidence.version &&
    approval.relationSetSha256 === evidence.relationSetSha256 &&
    approval.evidenceApprovalBindingSha256 === evidence.evidenceApprovalBindingSha256
  );
}

function setEvidenceStatus(evidence, approvedAt) {
  if (approvedAt) {
    evidence.humanApproval = {
      status: 'approved',
      approvalId: `threat-reference-approval:${evidence.version}`,
      approvedBy: 'riskfant maintainers',
      approvedAt,
      evidenceVersion: evidence.version,
      relationSetSha256: evidence.relationSetSha256,
      evidenceApprovalBindingSha256: evidence.evidenceApprovalBindingSha256,
    };
  } else if (!evidenceApprovalIsCurrent(evidence)) {
    evidence.humanApproval = { status: 'pending', evidenceVersion: evidence.version };
  }
  const status = evidence.humanApproval.status;
  evidence.reviewPolicy.humanApprovalStatus = status;
  for (const relation of evidence.relations) relation.humanApprovalStatus = status;
}

function syncReferences(catalog, threatManifest, evidence) {
  const status = evidence.humanApproval.status;
  Object.assign(catalog.referenceEvidence, {
    version: evidence.version,
    relationSetSha256: evidence.relationSetSha256,
    reviewedCatalogVersion: evidence.catalogBinding.reviewedCatalogVersion,
    threatSemanticSetSha256: evidence.catalogBinding.threatSemanticSetSha256,
    reviewStatus:
      status === 'approved'
        ? 'human-approved-for-this-evidence-version'
        : 'human-approval-pending-for-this-evidence-version',
    humanApprovalStatus: status,
  });
  threatManifest.curatedAt = String(catalog.updatedAt).slice(0, 10);
  threatManifest.source.referenceEvidenceVersion = evidence.version;
  threatManifest.modules.referenceEvidence.dataPoints = evidence.relations.length;
  Object.assign(threatManifest.verification, {
    relationSetSha256: evidence.relationSetSha256,
    humanApprovalStatus: status,
    evidenceApprovalBindingSha256: evidence.evidenceApprovalBindingSha256,
  });
}

/** Reads the packs from the files on disk, so it runs after the catalogue files are written. */
async function currentPacks() {
  const [threats, euAiAct, gdpr, approval, versions] = await Promise.all([
    load('src/core/content-assurance/threat-analysis-pack.js'),
    load('src/core/content-assurance/eu-ai-act-pack.js'),
    load('src/core/content-assurance/dsgvo-edpb-pack.js'),
    load('src/core/content-assurance/approval.js'),
    load('src/data/regulatory-content-pack-versions.js'),
  ]);
  return [
    threats.buildThreatAnalysisContentPack(),
    euAiAct.buildEuAiActContentPack(),
    gdpr.buildGdprEdpbContentPack(),
  ].map((pack) => ({
    packId: pack.packId,
    fingerprint: approval.packApprovalFingerprint(pack),
    sourceRefs: [...new Set(pack.sourceRefs)].sort(),
    version: versions.REGULATORY_CONTENT_PACK_VERSIONS[pack.packId],
  }));
}

export function pinApprovals(manifest, packs, contentVersion, approvedAt) {
  const next = structuredClone(manifest);
  for (const pack of packs) {
    const record = next.packApprovals.find((entry) => entry.packId === pack.packId);
    const current =
      record.status === 'approved' &&
      record.coverageFingerprint === pack.fingerprint &&
      record.validForContentSourcesVersion === pack.version;
    record.coverageFingerprint = pack.fingerprint;
    record.coverageFingerprints = [pack.fingerprint];
    record.validForContentSourcesVersion = pack.version;
    record.sourceRefs = pack.sourceRefs;
    if (current) continue;
    if (approvedAt) {
      record.status = 'approved';
      record.decision = APPROVED_DECISION;
      record.approvedAt = approvedAt.slice(0, 10);
      record.approvedBy['release-approval'] = 'riskfant maintainers';
    } else {
      record.status = 'pending';
      record.decision = PENDING_DECISION;
    }
  }
  const approved = next.packApprovals.every((record) => record.status === 'approved');
  next.validForContentSourcesVersion = contentVersion;
  next.status = approved ? 'approved-for-customer-release' : 'pending-reapproval';
  next.decision = approved ? 'approved-for-current-baseline-only' : PENDING_DECISION;
  if (approved && approvedAt)
    next.manifestVersion = `${approvedAt.slice(0, 10)}-content-approval.1`;
  return next;
}

/** What still waits for an approval, in words. Empty when everything is approved. */
export function pendingApprovals() {
  const evidence = readJson(FILES.evidence);
  const manifest = readJson(FILES.approvals);
  return [
    ...(evidenceApprovalIsCurrent(evidence) ? [] : [`reference evidence ${evidence.version}`]),
    ...manifest.packApprovals
      .filter((record) => record.status !== 'approved')
      .map((record) => `content pack ${record.packId}`),
  ];
}

async function main(argv) {
  const [mode, approvedAt] = argv;
  // Second stage in a fresh process: the packs import the catalogue files written before.
  if (mode === '--packs') {
    process.stdout.write(JSON.stringify(await currentPacks()));
    return 0;
  }
  const valid = mode === '--approve' ? argv.length === 2 : argv.length === 1;
  if (!['--check', '--write', '--approve'].includes(mode) || !valid) {
    console.error('usage: node scripts/content-pins.mjs --check | --write | --approve <UTC time>');
    return 2;
  }
  if (
    mode === '--approve' &&
    (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(approvedAt) ||
      Number.isNaN(Date.parse(approvedAt)))
  ) {
    console.error(`content-pins: '${approvedAt}' is not a UTC time like 2026-12-23T09:00:00Z`);
    return 2;
  }

  const catalog = readJson(FILES.catalog);
  const threatManifest = readJson(FILES.threatManifest);
  const approvals = readJson(FILES.approvals);
  const evidence = await evidencePins(readJson(FILES.evidence), catalog);
  setEvidenceStatus(evidence, mode === '--approve' ? approvedAt : '');
  syncReferences(catalog, threatManifest, evidence);

  const drift = [];
  const put = (key, value) => {
    const text = serialize(value);
    if (readFileSync(resolve(root, FILES[key]), 'utf8') === text) return;
    drift.push(FILES[key]);
    if (mode !== '--check') writeFileSync(resolve(root, FILES[key]), text);
  };
  put('evidence', evidence);
  put('catalog', catalog);
  put('threatManifest', threatManifest);

  const stage = spawnSync(process.execPath, [fileURLToPath(import.meta.url), '--packs'], {
    encoding: 'utf8',
    maxBuffer: 1 << 26,
  });
  if (stage.status !== 0) {
    console.error(stage.stderr);
    return 1;
  }
  put(
    'approvals',
    pinApprovals(
      approvals,
      JSON.parse(stage.stdout),
      evidence.version,
      mode === '--approve' ? approvedAt : '',
    ),
  );

  if (mode === '--check' && drift.length) {
    console.error(
      `content-pins: out of date: ${drift.join(', ')}. Run: node scripts/content-pins.mjs --write`,
    );
    return 1;
  }
  if (mode !== '--check') {
    const exported = spawnSync(
      process.execPath,
      [resolve(root, 'open-core/scripts/export-catalog.mjs')],
      { cwd: root, encoding: 'utf8' },
    );
    process.stdout.write(exported.stdout);
    if (exported.status !== 0) {
      console.error(exported.stderr);
      return 1;
    }
  }
  const pending = pendingApprovals();
  console.log(
    `content-pins: ${drift.length ? `updated ${drift.join(', ')}` : 'up to date'} (catalogue ${catalog.version})${
      pending.length ? `; approval pending: ${pending.join(', ')}` : ''
    }`,
  );
  return 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
