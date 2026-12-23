/**
 * @file data/regulatory-content-release.js
 *
 * The regulatory-content release identity of the application. The external
 * approval manifest remains the source of truth, but its historical decisions
 * are effective only while they are pinned to the current content-source
 * revision. A stale manifest is exposed as blocked, never as a current approval.
 */
import approvalManifest from '../core/content-assurance/approval-manifest.json' with { type: 'json' };
import { CONTENT_SOURCES_VERSION } from './content-sources.js';
import { REGULATORY_CONTENT_PACK_VERSIONS } from './regulatory-content-pack-versions.js';

export const REGULATORY_CONTENT_RELEASE_SCHEMA_VERSION = '2026.07-regulatory-content-release.1';

export const REGULATORY_RUNTIME_MODES = Object.freeze(['offline']);

/** Which assessment module owns which regulatory content pack. */
export const PACK_MODULE_OWNERSHIP = Object.freeze({
  'eu-ai-act': 'euAiAct',
  'gdpr-edpb': 'dsgvo',
  'threat-analysis': 'threatAnalysis',
});

const REQUIRED_PACK_IDS = Object.freeze(Object.keys(PACK_MODULE_OWNERSHIP).sort());

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

function fnv1a64(input) {
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let index = 0; index < input.length; index += 1) {
    hash ^= BigInt(input.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash.toString(16).padStart(16, '0');
}

export function regulatoryContentFingerprint(value) {
  return `fnv1a64:${fnv1a64(stableJson(value))}`;
}

function normalizedPackApprovals(manifest = approvalManifest) {
  return (Array.isArray(manifest?.packApprovals) ? manifest.packApprovals : [])
    .filter((record) => REQUIRED_PACK_IDS.includes(String(record?.packId || '')))
    .map((record) => ({
      packId: String(record?.packId || ''),
      moduleId: String(record?.moduleId || ''),
      packVersion: String(
        record?.validForContentSourcesVersion || manifest?.validForContentSourcesVersion || '',
      ),
      approvalId: String(record?.approvalId || ''),
      approvalStatus: String(record?.status || ''),
      approvalDecision: String(record?.decision || ''),
      approvedAt: String(record?.approvedAt || ''),
      coverageFingerprint: String(record?.coverageFingerprint || ''),
    }))
    .sort((left, right) => left.packId.localeCompare(right.packId));
}

function releaseFailures(manifest, packs) {
  const failures = [];
  if (manifest?.status !== 'approved-for-customer-release') {
    failures.push(`manifest-status:${manifest?.status || 'missing'}`);
  }
  if (manifest?.validForContentSourcesVersion !== CONTENT_SOURCES_VERSION) {
    failures.push(
      `content-sources-version:${manifest?.validForContentSourcesVersion || 'missing'}->${CONTENT_SOURCES_VERSION}`,
    );
  }
  for (const packId of REQUIRED_PACK_IDS) {
    const pack = packs.find((candidate) => candidate.packId === packId);
    if (!pack) {
      failures.push(`pack-missing:${packId}`);
      continue;
    }
    if (pack.approvalStatus !== 'approved') {
      failures.push(`${packId}:status:${pack.approvalStatus || 'missing'}`);
    }
    if (pack.approvalDecision !== 'approved-for-customer-release') {
      failures.push(`${packId}:decision:${pack.approvalDecision || 'missing'}`);
    }
    const expectedPackVersion = REGULATORY_CONTENT_PACK_VERSIONS[packId];
    if (!expectedPackVersion || pack.packVersion !== expectedPackVersion) {
      failures.push(
        `${packId}:pack-version:${pack.packVersion || 'missing'}->${expectedPackVersion || 'missing-current-version'}`,
      );
    }
    if (!/^fnv1a64:[0-9a-f]{16}$/.test(pack.coverageFingerprint)) {
      failures.push(`${packId}:fingerprint:${pack.coverageFingerprint || 'missing'}`);
    }
  }
  return failures;
}

export function buildRegulatoryContentRelease(manifest = approvalManifest) {
  const packs = normalizedPackApprovals(manifest);
  const failures = releaseFailures(manifest, packs);
  const fingerprintInput = {
    schemaVersion: REGULATORY_CONTENT_RELEASE_SCHEMA_VERSION,
    approvalManifestId: String(manifest?.manifestId || ''),
    approvalManifestVersion: String(manifest?.manifestVersion || ''),
    contentSourcesVersion: String(manifest?.validForContentSourcesVersion || ''),
    currentContentSourcesVersion: CONTENT_SOURCES_VERSION,
    runtimeModes: [...REGULATORY_RUNTIME_MODES],
    packs: packs.map((pack) => ({
      packId: pack.packId,
      moduleId: pack.moduleId,
      packVersion: pack.packVersion,
      approvalId: pack.approvalId,
      coverageFingerprint: pack.coverageFingerprint,
    })),
  };
  return {
    ...fingerprintInput,
    status: failures.length ? 'blocked' : 'approved',
    failures,
    policy: {
      verdictFreeze: true,
      silentRecalculation: false,
      contentChangeHandling: 'delta-and-explicit-reassessment',
    },
    fingerprint: regulatoryContentFingerprint(fingerprintInput),
    packs,
  };
}

export const REGULATORY_CONTENT_RELEASE = Object.freeze(buildRegulatoryContentRelease());

export function regulatoryContentReleaseSnapshot() {
  return JSON.parse(JSON.stringify(REGULATORY_CONTENT_RELEASE));
}

function releaseFromPin(pin) {
  if (!pin || typeof pin !== 'object') return null;
  return pin.contentPacks && typeof pin.contentPacks === 'object' ? pin.contentPacks : pin;
}

function packMap(release) {
  return new Map(
    (Array.isArray(release?.packs) ? release.packs : [])
      .filter((pack) => pack && typeof pack.packId === 'string')
      .map((pack) => [pack.packId, pack]),
  );
}

export function compareRegulatoryContentReleases(pinned, current = REGULATORY_CONTENT_RELEASE) {
  const from = releaseFromPin(pinned);
  const to = releaseFromPin(current);
  if (!from?.fingerprint) {
    return {
      state: 'unknown',
      comparable: false,
      fromFingerprint: null,
      toFingerprint: to?.fingerprint || null,
      addedPackIds: [],
      removedPackIds: [],
      changedPacks: [],
      reason: 'missing-regulatory-content-pin',
    };
  }
  if (from.fingerprint === to?.fingerprint) {
    return {
      state: 'current',
      comparable: true,
      fromFingerprint: from.fingerprint,
      toFingerprint: to.fingerprint,
      addedPackIds: [],
      removedPackIds: [],
      changedPacks: [],
      reason: 'same-approved-content-release',
    };
  }

  const fromPacks = packMap(from);
  const toPacks = packMap(to);
  const addedPackIds = [...toPacks.keys()].filter((packId) => !fromPacks.has(packId)).sort();
  const removedPackIds = [...fromPacks.keys()].filter((packId) => !toPacks.has(packId)).sort();
  const changedPacks = [...toPacks.entries()]
    .filter(([packId, pack]) => {
      const previous = fromPacks.get(packId);
      return previous && previous.coverageFingerprint !== pack.coverageFingerprint;
    })
    .map(([packId, pack]) => ({
      packId,
      fromFingerprint: fromPacks.get(packId)?.coverageFingerprint || null,
      toFingerprint: pack.coverageFingerprint || null,
    }))
    .sort((left, right) => left.packId.localeCompare(right.packId));

  return {
    state: 'outdated',
    comparable: true,
    fromFingerprint: from.fingerprint,
    toFingerprint: to?.fingerprint || null,
    addedPackIds,
    removedPackIds,
    changedPacks,
    reason: 'approved-content-release-changed',
  };
}

export function planContentReassessment({
  pinned,
  current = REGULATORY_CONTENT_RELEASE,
  verdictStatus = 'draft',
} = {}) {
  const delta = compareRegulatoryContentReleases(pinned, current);
  const frozen = verdictStatus === 'approved' || verdictStatus === 'in_review';
  const action =
    delta.state === 'current'
      ? 'none'
      : delta.state === 'unknown'
        ? 'pin-migration-required'
        : 'explicit-reassessment-required';
  return {
    state: delta.state,
    action,
    requiresReassessment: delta.state !== 'current',
    preserveFrozenVerdict: frozen,
    silentRecalculationAllowed: false,
    verdictStatus,
    delta,
  };
}
