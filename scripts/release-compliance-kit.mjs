import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { basename, relative, resolve } from 'node:path';
import { splitSegments } from './lib/html-segments.mjs';
import { MANUAL_THIRD_PARTY_COMPONENTS } from './lib/manual-third-party-inventory.mjs';
import { scaVexProperties, scaVexToolComponent } from './lib/sca-scan.mjs';

const TOOL_VERSION = '1.2.0';

const COMPLIANCE_PROFILE_FILE = 'security/release-compliance.profile.json';
// Used for every value security/release-compliance.profile.json leaves out.
const DEFAULT_COMPLIANCE_PROFILE = Object.freeze({
  product: {
    id: 'riskfant',
    name: 'riskfant',
    fullName: 'riskfant',
  },
  provider: {
    legalName: 'gemujekt UG (haftungsbeschränkt)',
    displayName: 'riskfant',
  },
});

const RELEASE_AUTHORS = ['riskfant maintainers'];

const INTEGRITY_ALG_MAP = new Map([
  ['sha512', 'SHA-512'],
  ['sha384', 'SHA-384'],
  ['sha256', 'SHA-256'],
]);

function sha256Bytes(buf) {
  return createHash('sha256').update(buf).digest('hex');
}

function sha256Text(s) {
  return sha256Bytes(Buffer.from(String(s), 'utf8'));
}

function readJson(path, fallback = null) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function mergePlainObject(base, override) {
  if (!override || typeof override !== 'object' || Array.isArray(override)) return { ...base };
  const out = { ...base };
  for (const [key, value] of Object.entries(override)) {
    if (
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      base[key] &&
      typeof base[key] === 'object' &&
      !Array.isArray(base[key])
    ) {
      out[key] = mergePlainObject(base[key], value);
    } else {
      out[key] = value;
    }
  }
  return out;
}

function loadComplianceProfile(projectRoot) {
  const configured = readJson(resolve(projectRoot, COMPLIANCE_PROFILE_FILE), {});
  return mergePlainObject(DEFAULT_COMPLIANCE_PROFILE, configured || {});
}

function publicIdentifier(value, fallback) {
  return (
    String(value || fallback)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, '-')
      .replace(/^-+|-+$/g, '') || fallback
  );
}

function productProfile(projectRoot) {
  const profile = loadComplianceProfile(projectRoot);
  const defaults = DEFAULT_COMPLIANCE_PROFILE;
  const product = profile.product || {};
  const provider = profile.provider || {};
  return {
    id: publicIdentifier(product.id, defaults.product.id),
    name: product.name || defaults.product.name,
    fullName: product.fullName || product.name || defaults.product.fullName,
    providerLegalName: provider.legalName || provider.displayName || defaults.provider.legalName,
  };
}

function loadPackageLock(projectRoot) {
  return readJson(resolve(projectRoot, 'package-lock.json'), { packages: {} });
}

function packageNameFromLockKey(key, pkg) {
  if (pkg?.name) return pkg.name;
  const marker = 'node_modules/';
  const idx = key.lastIndexOf(marker);
  if (idx < 0) return basename(key);
  const rel = key.slice(idx + marker.length);
  const parts = rel.split('/');
  if (parts[0]?.startsWith('@') && parts[1]) return `${parts[0]}/${parts[1]}`;
  return parts[0] || basename(key);
}

function npmPurl(name, version) {
  const encoded = String(name)
    .split('/')
    .map((p) => encodeURIComponent(p))
    .join('/');
  return `pkg:npm/${encoded}@${encodeURIComponent(String(version || '0.0.0'))}`;
}

function integrityHashes(integrity) {
  if (!integrity) return [];
  const out = [];
  const seen = new Set();
  for (const token of String(integrity).split(/\s+/).filter(Boolean)) {
    const dash = token.indexOf('-');
    if (dash <= 0) continue;
    const algKey = token.slice(0, dash).toLowerCase();
    const alg = INTEGRITY_ALG_MAP.get(algKey);
    if (!alg) continue;
    try {
      const content = Buffer.from(token.slice(dash + 1), 'base64').toString('hex');
      if (!content) continue;
      const key = `${alg}:${content}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ alg, content });
    } catch {
      // Ignore malformed integrity tokens; npm audit still covers the lockfile.
    }
  }
  return out;
}

function licenseEntries(name, expr) {
  const value = String(expr || 'NOASSERTION').trim() || 'NOASSERTION';
  if (name === 'rgbcolor' && /MIT\s+OR\s+SEE LICENSE IN FEEL-FREE\.md/i.test(value)) {
    return [
      { license: { id: 'MIT' } },
      {
        license: {
          name: 'FEEL-FREE',
          url: 'https://github.com/lordvlad/rgbcolor/blob/master/FEEL-FREE.md',
        },
      },
    ];
  }
  if (/^[A-Za-z0-9-.+]+$/.test(value) && value !== 'NOASSERTION') {
    return [{ license: { id: value } }];
  }
  if (
    /^[A-Za-z0-9-.+ ()]+$/.test(value) &&
    /\b(?:AND|OR)\b/.test(value) &&
    !/\b(?:SEE LICENSE|LICENSE IN|NOASSERTION)\b/i.test(value)
  ) {
    return [{ expression: value }];
  }
  return [{ license: { name: value } }];
}

function componentRef(name, version) {
  return npmPurl(name, version);
}

function packageSupplier(name) {
  if (name?.startsWith('@')) {
    return { name: name.slice(1).split('/')[0] };
  }
  return { name: name || 'unknown-npm-package' };
}

function packageDescription(name, version, dependencyScope) {
  return `npm package ${name}@${version} recorded in the release dependency inventory; classified by the release build as ${dependencyScope}.`;
}

function isTypeOnlyPackage(name) {
  return String(name || '').startsWith('@types/');
}

function classifyEntry(entry, runtimeKeys) {
  if (isTypeOnlyPackage(entry.name)) {
    return {
      scope: 'excluded',
      dependencyScope: 'build-toolchain',
      reason: 'type-only-package',
    };
  }
  if (runtimeKeys.has(entry.key)) {
    return {
      scope: 'required',
      dependencyScope: 'runtime-bundle',
      reason: 'runtime-dependency-closure',
    };
  }
  return {
    scope: 'excluded',
    dependencyScope: 'build-toolchain',
    reason: 'not-in-runtime-dependency-closure',
  };
}

function releaseInventoryEvidence() {
  return {
    identity: [
      {
        field: 'purl',
        confidence: 1,
        methods: [
          {
            technique: 'manifest-analysis',
            confidence: 1,
            value: 'release dependency inventory',
          },
        ],
      },
    ],
  };
}

function buildPackageIndex(lock) {
  const packages = lock.packages || {};
  const entries = Object.entries(packages)
    .filter(([key]) => key && key.includes('node_modules/'))
    .map(([key, pkg]) => {
      const name = packageNameFromLockKey(key, pkg);
      return { key, name, pkg };
    })
    .filter((e) => e.name && e.pkg?.version);

  const byName = new Map();
  for (const entry of entries) {
    if (!byName.has(entry.name)) byName.set(entry.name, []);
    byName.get(entry.name).push(entry);
  }
  return { packages, entries, byName };
}

function chooseDependencyEntry(byName, name) {
  const candidates = byName.get(name) || [];
  if (!candidates.length) return null;
  return candidates.find((e) => e.pkg.dev !== true) || candidates[0];
}

function runtimeClosure(lock) {
  const root = lock.packages?.[''] || {};
  const { byName } = buildPackageIndex(lock);
  const todo = Object.keys(root.dependencies || {})
    .map((name) => chooseDependencyEntry(byName, name))
    .filter(Boolean);
  const seen = new Set();

  while (todo.length) {
    const entry = todo.pop();
    if (!entry || seen.has(entry.key)) continue;
    seen.add(entry.key);
    const deps = {
      ...(entry.pkg.dependencies || {}),
      ...(entry.pkg.optionalDependencies || {}),
    };
    for (const depName of Object.keys(deps)) {
      const next = chooseDependencyEntry(byName, depName);
      if (next && !seen.has(next.key)) todo.push(next);
    }
  }
  return seen;
}

function buildCycloneDxSbom({ projectRoot, brand, version, variant, builtAt, indexSha256 }) {
  const product = productProfile(projectRoot);
  const lock = loadPackageLock(projectRoot);
  const root = lock.packages?.[''] || {};
  const { entries, byName } = buildPackageIndex(lock);
  const runtimeKeys = runtimeClosure(lock);
  const classificationByKey = new Map(
    entries.map((entry) => [entry.key, classifyEntry(entry, runtimeKeys)]),
  );
  const rootBomRef = `application:${product.id}@${version}:${brand}:${variant}`;
  const components = entries
    .sort((a, b) => `${a.name}@${a.pkg.version}`.localeCompare(`${b.name}@${b.pkg.version}`))
    .map(({ key, name, pkg: dep }) => {
      const classification = classificationByKey.get(key);
      const hashes = integrityHashes(dep.integrity);
      const comp = {
        type: 'library',
        'bom-ref': componentRef(name, dep.version),
        name,
        version: dep.version,
        scope: classification.scope,
        supplier: packageSupplier(name),
        description: packageDescription(name, dep.version, classification.dependencyScope),
        licenses: licenseEntries(name, dep.license),
        purl: npmPurl(name, dep.version),
        evidence: releaseInventoryEvidence(),
        properties: [
          { name: 'riskfant:dependencyScope', value: classification.dependencyScope },
          { name: 'riskfant:classificationReason', value: classification.reason },
        ],
      };
      if (hashes.length) comp.hashes = hashes;
      if (dep.resolved) comp.externalReferences = [{ type: 'distribution', url: dep.resolved }];
      if (dep.integrity) comp.properties.push({ name: 'npm:integrity', value: dep.integrity });
      if (dep.dev === true) comp.properties.push({ name: 'npm:dev', value: 'true' });
      if (dep.optional === true) comp.properties.push({ name: 'npm:optional', value: 'true' });
      if (name === 'rgbcolor') comp.properties.push({ name: 'riskfant:concludedLicense', value: 'MIT' });
      // dompurify is dual-licensed "MPL-2.0 OR Apache-2.0"; we elect Apache-2.0.
      // The SBOM keeps the
      // upstream dual expression in `licenses` and records the election here.
      if (name === 'dompurify')
        comp.properties.push({ name: 'riskfant:concludedLicense', value: 'Apache-2.0' });
      return comp;
    });

  for (const asset of MANUAL_THIRD_PARTY_COMPONENTS) {
    const buildOnly = asset.scope === 'Build-Toolchain';
    components.push({
      type: 'library',
      'bom-ref': `manual:${encodeURIComponent(asset.name)}@${asset.version}`,
      name: asset.name,
      version: asset.version,
      scope: buildOnly ? 'excluded' : 'required',
      licenses: [{ license: { id: asset.license } }],
      externalReferences: [{ type: 'website', url: asset.source }],
      description: buildOnly
        ? 'Attributed repository-maintained build component; not shipped as runtime code.'
        : 'Explicitly inventoried inline third-party asset.',
      properties: [
        { name: 'riskfant:dependencyScope', value: buildOnly ? 'build-toolchain' : 'inline-asset' },
      ],
    });
  }

  const buildRefs = components
    .filter((comp) => comp.scope === 'excluded')
    .map((comp) => comp['bom-ref'])
    .sort();
  const toolingRef = `tooling:${product.id}-build@${version}:${brand}:${variant}`;
  if (buildRefs.length) {
    components.push({
      type: 'application',
      'bom-ref': toolingRef,
      name: `${product.name} build toolchain`,
      version,
      scope: 'excluded',
      supplier: { name: product.providerLegalName },
      description:
        'Synthetic component that anchors build-time dependencies not shipped in the runtime bundle.',
      purl: `pkg:generic/${encodeURIComponent(product.id)}-build-toolchain@${encodeURIComponent(version)}`,
      properties: [
        { name: 'riskfant:dependencyScope', value: 'build-toolchain' },
        { name: 'riskfant:classificationReason', value: 'synthetic-build-toolchain-aggregator' },
      ],
    });
  }

  function dependencyRefsFor(depObj, parentClassification) {
    return Object.keys(depObj || {})
      .map((name) => chooseDependencyEntry(byName, name))
      .filter(Boolean)
      .filter((entry) => {
        const childClassification = classificationByKey.get(entry.key);
        if (parentClassification?.scope === 'required') {
          return childClassification?.scope === 'required';
        }
        return true;
      })
      .map((entry) => componentRef(entry.name, entry.pkg.version))
      .sort();
  }

  const dependencies = [
    {
      ref: rootBomRef,
      dependsOn: dependencyRefsFor(root.dependencies, { scope: 'required' })
        .concat(
          components
            .filter(
              (component) =>
                component['bom-ref'].startsWith('manual:') && component.scope === 'required',
            )
            .map((component) => component['bom-ref']),
        )
        .sort(),
    },
  ];

  for (const { key, name, pkg: dep } of entries) {
    const parentClassification = classificationByKey.get(key);
    const deps = {
      ...(dep.dependencies || {}),
      ...(dep.optionalDependencies || {}),
    };
    dependencies.push({
      ref: componentRef(name, dep.version),
      dependsOn: dependencyRefsFor(deps, parentClassification)
        .filter((ref) => ref !== componentRef(name, dep.version))
        .sort(),
    });
  }
  if (buildRefs.length) {
    dependencies.push({ ref: toolingRef, dependsOn: buildRefs });
  }

  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${cryptoRandomUuidFallback(brand, variant, builtAt, sha256Text(JSON.stringify(components)))}`,
    version: 1,
    metadata: {
      timestamp: builtAt,
      lifecycles: [{ phase: 'build' }],
      authors: RELEASE_AUTHORS.map((name) => ({ name })),
      manufacturer: { name: product.providerLegalName },
      tools: {
        components: [
          {
            type: 'application',
            'bom-ref': `tool:riskfant-release-compliance-kit@${TOOL_VERSION}`,
            name: 'riskfant release compliance kit',
            version: TOOL_VERSION,
            supplier: { name: product.providerLegalName },
          },
        ],
      },
      component: {
        type: 'application',
        'bom-ref': rootBomRef,
        name: product.fullName,
        version,
        supplier: { name: product.providerLegalName },
        licenses: [{ expression: 'Apache-2.0 AND CC-BY-4.0' }],
        hashes: [{ alg: 'SHA-256', content: indexSha256 }],
        externalReferences: [
          {
            type: 'distribution',
            url: `urn:${product.id}:release:${variant}:${version}`,
          },
        ],
        properties: [
          { name: 'riskfant:brand', value: brand },
          { name: 'riskfant:variant', value: variant },
          { name: 'riskfant:deliveryModel', value: 'standalone-single-file-html' },
          { name: 'riskfant:networkModel', value: 'offline-no-vendor-backend' },
        ],
      },
    },
    components,
    dependencies,
    compositions: [
      // The schema allows no properties here.
      { aggregate: 'complete', assemblies: [rootBomRef] },
      ...(buildRefs.length
        ? [{ aggregate: 'incomplete_first_party_only', assemblies: [toolingRef] }]
        : []),
    ],
  };
}

function cryptoRandomUuidFallback(brand, variant, builtAt, indexSha256) {
  const seed = `${brand}|${variant}|${builtAt}|${indexSha256}`;
  const h = sha256Text(seed);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function normalizeCycloneDxSeverity(severity) {
  const value = String(severity || 'unknown').toLowerCase();
  if (value === 'moderate') return 'medium';
  if (['critical', 'high', 'medium', 'low', 'info', 'none', 'unknown'].includes(value))
    return value;
  return 'unknown';
}

function cweNumbers(cwes) {
  return (Array.isArray(cwes) ? cwes : [])
    .map((cwe) => String(cwe).match(/\d+/)?.[0])
    .filter(Boolean)
    .map((n) => Number(n));
}

function vulnerabilityId(name, item, idx) {
  if (item?.source) return `npm-audit:${item.source}`;
  if (item?.url) return item.url.split('/').filter(Boolean).pop() || `npm-audit:${name}:${idx}`;
  return `npm-audit:${name}:${idx}`;
}

const VEX_LEDGER_REL = 'security/vex-ledger.json';
/** Neutral name of the ledger in published documents (no repository path). */
const VEX_LEDGER_PUBLIC_NAME = 'rkf-vex-ledger';

const CYCLONEDX_ANALYSIS_STATES = new Set([
  'resolved',
  'resolved_with_pedigree',
  'exploitable',
  'in_triage',
  'false_positive',
  'not_affected',
]);

const CYCLONEDX_ANALYSIS_JUSTIFICATIONS = new Set([
  'code_not_present',
  'code_not_reachable',
  'requires_configuration',
  'requires_dependency',
  'requires_environment',
  'protected_by_compiler',
  'protected_at_runtime',
  'protected_by_perimeter',
  'protected_by_mitigating_control',
]);

const CYCLONEDX_ANALYSIS_RESPONSES = new Set([
  'can_not_fix',
  'will_not_fix',
  'update',
  'rollback',
  'workaround_available',
]);

function compareVersionCore(a, b) {
  const parse = (value) =>
    String(value)
      .split('-')[0]
      .split('.')
      .map((part) => Number.parseInt(part, 10) || 0);
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) return diff < 0 ? -1 : 1;
  }
  return 0;
}

/**
 * Reviewed VEX statements (security/vex-ledger.json).
 *
 * The ledger is the source of truth for per-advisory VEX analysis. Every entry
 * is resolved against the component version that the release SBOM actually
 * ships, so the delivered VEX carries verifiable statements instead of an empty
 * document. Structural defects fail the release build instead of degrading the
 * evidence silently.
 */
export function readVexLedger(projectRoot) {
  const ledger = readJson(resolve(projectRoot, VEX_LEDGER_REL), null);
  if (!ledger) {
    throw new Error(`VEX ledger missing: ${VEX_LEDGER_REL}`);
  }
  if (ledger.type !== 'rkf-vex-ledger') {
    throw new Error(`VEX ledger type invalid: ${VEX_LEDGER_REL}`);
  }
  if (!Array.isArray(ledger.statements) || ledger.statements.length === 0) {
    throw new Error(`VEX ledger contains no statements: ${VEX_LEDGER_REL}`);
  }
  for (const statement of ledger.statements) {
    const label = `VEX ledger statement ${statement?.id || '<unnamed>'}`;
    for (const field of ['id', 'component', 'fixedIn', 'severity', 'source', 'description']) {
      if (!statement?.[field] || typeof statement[field] !== 'string') {
        throw new Error(`${label}: field "${field}" is missing or not a string`);
      }
    }
    if (!statement.resolved?.detail) {
      throw new Error(`${label}: resolved.detail is missing`);
    }
    const unresolved = statement.unresolved;
    if (!unresolved?.state || !CYCLONEDX_ANALYSIS_STATES.has(unresolved.state)) {
      throw new Error(`${label}: unresolved.state is not a CycloneDX analysis state`);
    }
    if (unresolved.state === 'not_affected') {
      if (!CYCLONEDX_ANALYSIS_JUSTIFICATIONS.has(unresolved.justification)) {
        throw new Error(`${label}: not_affected requires a CycloneDX justification`);
      }
      if (!unresolved.detail) {
        throw new Error(`${label}: not_affected requires a product-context detail`);
      }
    }
    for (const response of unresolved.response || []) {
      if (!CYCLONEDX_ANALYSIS_RESPONSES.has(response)) {
        throw new Error(`${label}: "${response}" is not a CycloneDX analysis response`);
      }
    }
  }
  return ledger;
}

function ledgerRangeIncludes(version, range) {
  // Reviewed ledger ranges use conjunctions of explicit core-version bounds.
  // Reject unsupported syntax instead of silently guessing a vulnerability state.
  const bounds = String(range).trim().split(/\s+/);
  return bounds
    .map((bound) => {
      const match = /^(<=|>=|<|>|=)?(\d+\.\d+\.\d+)$/.exec(bound);
      if (!match || !/^\d+\.\d+\.\d+$/.test(version))
        throw new Error(`Unsupported VEX version range: ${version} / ${range}`);
      const comparison = compareVersionCore(version, match[2]);
      return {
        '<': comparison < 0,
        '<=': comparison <= 0,
        '>': comparison > 0,
        '>=': comparison >= 0,
        '=': comparison === 0,
      }[match[1] || '='];
    })
    .every(Boolean);
}

function ledgerVexEntry({ statement, components }) {
  const shippedVersions = [...new Set(components.map((comp) => comp.version))];
  const fixedEverywhere = shippedVersions.every(
    (shipped) => compareVersionCore(shipped, statement.fixedIn) >= 0,
  );
  const affected = (version) =>
    ledgerRangeIncludes(version, statement.affectedRange || `<${statement.fixedIn}`);
  const outsideRangeEverywhere = shippedVersions.every((version) => !affected(version));
  const analysis =
    outsideRangeEverywhere && !fixedEverywhere
      ? {
          state: 'not_affected',
          justification: 'code_not_present',
          detail: 'Every recorded component version is outside the advisory affected range.',
        }
      : fixedEverywhere
        ? {
            state: 'not_affected',
            justification: 'code_not_present',
            detail: `Every shipped version contains the upstream fix (${statement.fixedIn}). ${statement.resolved.detail}`,
          }
        : {
            state: statement.unresolved.state,
            ...(statement.unresolved.justification
              ? { justification: statement.unresolved.justification }
              : {}),
            ...(statement.unresolved.response ? { response: statement.unresolved.response } : {}),
            ...(statement.unresolved.detail ? { detail: statement.unresolved.detail } : {}),
          };
  const recommendation = fixedEverywhere
    ? statement.resolved.recommendation
    : statement.unresolved.recommendation;
  return {
    'bom-ref': `vulnerability:${statement.id}`,
    id: statement.id,
    source: { name: 'rkf-vex-ledger', url: statement.source },
    ratings: [
      {
        severity: normalizeCycloneDxSeverity(statement.severity),
        ...(statement.cvss?.score ? { score: statement.cvss.score } : {}),
        ...(statement.cvss?.vector ? { vector: statement.cvss.vector } : {}),
        method: statement.cvss?.version === '4.0' ? 'CVSSv4' : statement.cvss ? 'CVSSv3' : 'other',
      },
    ],
    ...(Array.isArray(statement.cwes) && statement.cwes.length ? { cwes: statement.cwes } : {}),
    description: statement.description,
    ...(recommendation ? { recommendation } : {}),
    affects: components.map((comp) => ({
      ref: comp['bom-ref'],
      versions: [
        {
          version: comp.version,
          status: affected(comp.version) ? 'affected' : 'unaffected',
        },
      ],
    })),
    analysis,
    properties: [
      { name: 'riskfant:vexStatementSource', value: VEX_LEDGER_PUBLIC_NAME },
      { name: 'riskfant:advisoryComponent', value: statement.component },
      {
        name: 'riskfant:advisoryAffectedRange',
        value: statement.affectedRange || `<${statement.fixedIn}`,
      },
      { name: 'riskfant:advisoryFixedIn', value: statement.fixedIn },
      { name: 'riskfant:shippedVersion', value: shippedVersions.join(', ') },
      ...(statement.review?.at
        ? [{ name: 'riskfant:statementReviewedAt', value: statement.review.at }]
        : []),
      ...(statement.review?.basis
        ? [{ name: 'riskfant:statementReviewBasis', value: statement.review.basis }]
        : []),
    ],
  };
}

/** What a VEX repeats from the SBOM it belongs to: the components and two key figures. */
function vexComponents(sbom) {
  return (sbom.components || []).map((comp) => ({
    type: comp.type,
    'bom-ref': comp['bom-ref'],
    name: comp.name,
    version: comp.version,
    scope: comp.scope,
    ...(comp.purl ? { purl: comp.purl } : {}),
    ...(comp.hashes ? { hashes: comp.hashes } : {}),
  }));
}

function sbomKeyFigures(sbom) {
  const components = sbom.components || [];
  const runtime = components.filter((comp) => comp.scope === 'required');
  return [
    { name: 'riskfant:sbomRuntimeComponents', value: String(runtime.length) },
    { name: 'riskfant:sbomComponentsTotal', value: String(components.length) },
  ];
}

/**
 * `sca` is the SCA evidence of THIS build (scripts/lib/sca-scan.mjs) or null.
 * Only status, tool and version reach the VEX (scaVexProperties), never the
 * database timestamp, so the embedded VEX stays reproducible and identical to
 * the external VEX of the same build. Without evidence the VEX states
 * "not-performed-for-this-build"; a historical ledger scan never appears as
 * evidence of this build.
 */
export function buildCycloneDxVex({
  sbom,
  projectRoot,
  brand,
  version,
  variant,
  builtAt,
  pre,
  sca = null,
}) {
  const product = productProfile(projectRoot);
  const audit = pre.report.npmAudit || {};
  const vulnerabilitiesByName = audit.vulnerabilities || {};
  const componentsByName = new Map();
  for (const comp of sbom.components || []) {
    if (comp.type !== 'library') continue;
    if (!componentsByName.has(comp.name)) componentsByName.set(comp.name, []);
    componentsByName.get(comp.name).push(comp);
  }

  const vulnerabilities = [];
  for (const [name, auditVuln] of Object.entries(vulnerabilitiesByName)) {
    const advisoryItems = (auditVuln.via || []).filter((item) => item && typeof item === 'object');
    const items = advisoryItems.length
      ? advisoryItems
      : [
          {
            title: `${name} vulnerability reported by npm audit`,
            severity: auditVuln.severity || 'unknown',
            source: `${name}:${auditVuln.range || 'unknown-range'}`,
            url: null,
            cwe: [],
            cvss: null,
          },
        ];
    const affectedComponents = componentsByName.get(name) || [];
    const runtimeAffected = affectedComponents.some((comp) => comp.scope === 'required');

    items.forEach((item, idx) => {
      const id = vulnerabilityId(name, item, idx);
      const vuln = {
        'bom-ref': `vulnerability:${id}`,
        id,
        source: {
          name: 'npm audit',
          ...(item.url ? { url: item.url } : {}),
        },
        ratings: [
          {
            severity: normalizeCycloneDxSeverity(item.severity || auditVuln.severity),
            ...(item.cvss?.score ? { score: item.cvss.score } : {}),
            ...(item.cvss?.vectorString ? { vector: item.cvss.vectorString } : {}),
            method: item.cvss?.vectorString ? 'CVSSv3' : 'other',
          },
        ],
        ...(cweNumbers(item.cwe).length ? { cwes: cweNumbers(item.cwe) } : {}),
        description: item.title || `${name} vulnerability reported by npm audit`,
        affects: affectedComponents.map((comp) => ({ ref: comp['bom-ref'] })),
        analysis: runtimeAffected
          ? {
              state: 'in_triage',
              detail:
                'npm audit reported this advisory for a runtime-bundle dependency. Release policy blocks high/critical findings before delivery; remaining findings require product-owner review.',
            }
          : {
              state: 'not_affected',
              justification: 'code_not_present',
              detail:
                'npm audit reported this advisory only for build-toolchain components that are not shipped in the standalone HTML runtime bundle.',
            },
        properties: [
          { name: 'riskfant:auditPackage', value: name },
          { name: 'riskfant:auditRange', value: auditVuln.range || 'unknown' },
          { name: 'riskfant:auditFixAvailable', value: JSON.stringify(auditVuln.fixAvailable ?? false) },
        ],
      };
      vulnerabilities.push(vuln);
    });
  }

  const ledger = readVexLedger(projectRoot);
  const auditStatementIds = new Set(vulnerabilities.map((vuln) => vuln.id));
  const ledgerApplicable = [];
  for (const statement of ledger.statements) {
    const affectedComponents = componentsByName.get(statement.component) || [];
    if (!affectedComponents.length) continue;
    ledgerApplicable.push(statement);
    if (auditStatementIds.has(statement.id)) continue;
    vulnerabilities.push(ledgerVexEntry({ statement, components: affectedComponents }));
  }
  if (ledgerApplicable.length && vulnerabilities.length === 0) {
    throw new Error(
      'VEX would be emitted without statements although the ledger holds applicable advisories',
    );
  }

  const rootRef =
    sbom.metadata?.component?.['bom-ref'] ||
    `application:${product.id}@${version}:${brand}:${variant}`;
  const vexRef = `vex:${rootRef}`;
  return {
    bomFormat: 'CycloneDX',
    specVersion: '1.6',
    serialNumber: `urn:uuid:${cryptoRandomUuidFallback(brand, `vex:${variant}`, builtAt, sbom.serialNumber)}`,
    version: 1,
    metadata: {
      timestamp: builtAt,
      lifecycles: [{ phase: 'operations' }],
      tools: {
        components: [
          {
            type: 'application',
            'bom-ref': `tool:riskfant-release-compliance-kit@${TOOL_VERSION}`,
            name: 'riskfant release compliance kit',
            version: TOOL_VERSION,
            supplier: { name: product.providerLegalName },
          },
          ...(scaVexToolComponent(sca) ? [scaVexToolComponent(sca)] : []),
        ],
      },
      component: {
        type: 'application',
        'bom-ref': vexRef,
        name: `${product.name} VEX`,
        version,
        supplier: { name: product.providerLegalName },
        properties: [
          { name: 'riskfant:subjectBomSerialNumber', value: sbom.serialNumber },
          { name: 'riskfant:subjectBomRef', value: rootRef },
          ...(audit.ran === true
            ? [{ name: 'riskfant:vexSource', value: 'npm audit --json --audit-level=low' }]
            : []),
          { name: 'riskfant:vexSource', value: VEX_LEDGER_PUBLIC_NAME },
          {
            name: 'riskfant:vexStatementPolicy',
            value:
              audit.ran === true
                ? 'Vulnerability entries come from two sources: every advisory reported by npm audit for this build, and every reviewed statement in the VEX ledger whose component is part of this SBOM. Ledger statements are checked against the component version actually shipped: "not_affected" with justification "code_not_present" when the shipped version contains the upstream fix, otherwise the reviewed analysis.'
                : 'Vulnerability entries come from the reviewed statements in the VEX ledger whose component is part of this SBOM. No vulnerability scan ran for this build, so advisories published after the ledger date are not covered; scan SBOM.cdx.json yourself, for example with npm audit or OSV-Scanner, for a current result. Ledger statements are checked against the component version actually shipped: "not_affected" with justification "code_not_present" when the shipped version contains the upstream fix, otherwise the reviewed analysis.',
          },
          { name: 'riskfant:vexLedgerStatements', value: String(ledgerApplicable.length) },
          ...sbomKeyFigures(sbom),
          ...scaVexProperties(sca),
          {
            name: 'riskfant:npmAuditStatus',
            value: audit.ran === true ? 'performed-for-this-build' : 'not-performed-for-this-build',
          },
          { name: 'riskfant:vulnerabilityCount', value: String(vulnerabilities.length) },
          ...(audit.totals
            ? [
                { name: 'riskfant:npmAuditTotal', value: String(audit.totals.total ?? 0) },
                { name: 'riskfant:npmAuditCritical', value: String(audit.totals.critical ?? 0) },
                { name: 'riskfant:npmAuditHigh', value: String(audit.totals.high ?? 0) },
                { name: 'riskfant:npmAuditModerate', value: String(audit.totals.moderate ?? 0) },
                { name: 'riskfant:npmAuditLow', value: String(audit.totals.low ?? 0) },
              ]
            : []),
        ],
      },
    },
    components: vexComponents(sbom),
    vulnerabilities,
  };
}

function scopeLabel(classification) {
  return classification?.dependencyScope === 'runtime-bundle'
    ? 'Runtime-Bundle'
    : 'Build-Toolchain';
}

function packageManifest(projectRoot, key) {
  return readJson(resolve(projectRoot, key, 'package.json'), {});
}

function repositoryUrl(manifest) {
  const repo = manifest?.repository;
  if (!repo) return '';
  if (typeof repo === 'string') return repo;
  return repo.url || '';
}

const LICENSE_FILE = /^(?:(?:notice|copying|licen[sc]e)(?:\..*)?|licen[sc]e-.*|feel-free\.md)$/is;

/**
 * License and notice files of an installed package. The names come from the directory itself: asking
 * for fixed names would find `license.txt` a second time as `LICENSE.txt` on a file system that
 * ignores letter case.
 */
export function findPackageLicenseFiles(projectRoot, key) {
  const dir = resolve(projectRoot, key);
  // Optional platform packages may be present only in package-lock.json.
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((entry) => LICENSE_FILE.test(entry))
    .map((entry) => resolve(dir, entry))
    .filter((file) => {
      try {
        const st = statSync(file);
        return st.isFile() && st.size <= 250 * 1024;
      } catch {
        return false;
      }
    })
    .sort((a, b) => basename(a).localeCompare(basename(b)))
    .map((file) => ({
      name: basename(file),
      path: relative(projectRoot, file).replace(/\\/g, '/'),
      text: readFileSync(file, 'utf8').replace(/\s+$/g, ''),
    }));
}

export function thirdPartyInventory(projectRoot) {
  const lock = loadPackageLock(projectRoot);
  const runtimeKeys = runtimeClosure(lock);
  return buildPackageIndex(lock)
    .entries.sort((a, b) =>
      `${a.name}@${a.pkg.version}`.localeCompare(`${b.name}@${b.pkg.version}`),
    )
    .map(({ key, name, pkg }) => {
      const classification = classifyEntry({ key, name, pkg }, runtimeKeys);
      const manifest = packageManifest(projectRoot, key);
      return {
        key,
        name,
        version: pkg.version,
        license: pkg.license || manifest.license || 'NOASSERTION',
        scope: scopeLabel(classification),
        dependencyScope: classification.dependencyScope,
        reason: classification.reason,
        homepage: manifest.homepage || '',
        repository: repositoryUrl(manifest),
        licenseFiles: findPackageLicenseFiles(projectRoot, key),
      };
    });
}

/**
 * Fail closed: every component shipped inside the
 * application (runtime bundle) needs its license text in the package. A
 * runtime entry without a local license file blocks the release build.
 */
export function assertRuntimeLicenseEvidence(projectRoot) {
  const missing = thirdPartyInventory(projectRoot)
    .filter((entry) => entry.dependencyScope === 'runtime-bundle' && !entry.licenseFiles.length)
    .map((entry) => `${entry.name}@${entry.version}`);
  if (missing.length) {
    throw new Error(
      `[release-compliance] runtime components without license text: ${missing.join(', ')}. ` +
        'Add the upstream license file before building a release package.',
    );
  }
  return true;
}

/** Embedded inventory omits the enclosing HTML checksum to avoid self-reference.
 * External release SBOM, manifest and SHA256SUMS retain the final HTML checksum.
 * Inventory identity is shared, so the VEX subject is identical in both forms.
 */
export function createEmbeddedSupplyChainDocuments({
  projectRoot,
  brand,
  version,
  variant,
  builtAt,
  pre,
  sca = null,
}) {
  const sbom = buildCycloneDxSbom({
    projectRoot,
    brand,
    version,
    variant,
    builtAt,
    indexSha256: '',
  });
  delete sbom.metadata.component.hashes;
  sbom.metadata.component.properties.push({
    name: 'riskfant:embeddedIntegrity',
    value:
      'Component inventory embedded in index.html. The SHA-256 of the enclosing HTML is recorded in SBOM.cdx.json and SHA256SUMS.txt of the release package; it is omitted here to avoid self-reference.',
  });
  const vex = buildCycloneDxVex({ sbom, projectRoot, brand, version, variant, builtAt, pre, sca });
  return { sbom, vex };
}

/**
 * SBOM and VEX as separate files of the release package. The embedded documents describe index.html
 * and stay as they are; the package also contains riskfant-mcp.mjs, with yaml inside it. The SBOM
 * adds both and the SHA-256 of the HTML file, and the VEX follows the finished SBOM.
 * @param {{ sbom: object, vex: object, htmlSha256: string,
 *   mcp: { version: string, sha256: string, fileName: string } }} options
 */
export function createReleaseSupplyChainDocuments({ htmlSha256, mcp, ...embedded }) {
  const { sbom, vex } = structuredClone({ sbom: embedded.sbom, vex: embedded.vex });
  const application = sbom.metadata.component;
  application.hashes = [{ alg: 'SHA-256', content: htmlSha256 }];
  application.properties = (application.properties || []).filter(
    (p) => p.name !== 'riskfant:embeddedIntegrity',
  );

  const mcpRef = `application:riskfant-mcp@${mcp.version}`;
  sbom.components.push({
    type: 'application',
    'bom-ref': mcpRef,
    name: 'riskfant-mcp',
    version: mcp.version,
    scope: 'required',
    description: 'riskfant MCP server as a single file (catalogue, schemas and yaml included)',
    hashes: [{ alg: 'SHA-256', content: mcp.sha256 }],
    licenses: [{ expression: 'Apache-2.0 AND CC-BY-4.0 AND ISC' }],
    properties: [{ name: 'riskfant:file', value: mcp.fileName }],
  });
  // yaml only builds and tests the application, but it is inside riskfant-mcp.mjs and therefore shipped.
  const yaml = sbom.components.find((c) => c.name === 'yaml');
  if (!yaml) throw new Error('the SBOM does not list yaml, which riskfant-mcp.mjs contains');
  yaml.scope = 'required';
  yaml.description = `npm package yaml@${yaml.version}, bundled in riskfant-mcp.mjs; not part of index.html.`;
  yaml.properties = [
    ...(yaml.properties || []).filter(
      (p) => !['riskfant:dependencyScope', 'riskfant:classificationReason'].includes(p.name),
    ),
    { name: 'riskfant:dependencyScope', value: 'runtime-bundle' },
    { name: 'riskfant:classificationReason', value: 'bundled-in-riskfant-mcp' },
  ];
  // The server is an entry of its own: an edge from index.html would claim that it contains yaml.
  sbom.dependencies.push({ ref: mcpRef, dependsOn: [yaml['bom-ref']] });

  vex.components = vexComponents(sbom);
  const figures = new Map(sbomKeyFigures(sbom).map((p) => [p.name, p]));
  vex.metadata.component.properties = vex.metadata.component.properties.map(
    (p) => figures.get(p.name) ?? p,
  );
  return { sbom, vex };
}

export function embedSupplyChainDocuments(html, documents) {
  if (documents?.sbom?.bomFormat !== 'CycloneDX' || documents?.vex?.bomFormat !== 'CycloneDX') {
    throw new Error('Embedded supply-chain documents must be CycloneDX');
  }
  // Escape HTML delimiters, including malicious package/advisory text.
  const payload = JSON.stringify({ schemaVersion: 1, ...documents }).replace(
    /[<>&\u2028\u2029]/g,
    (character) => '\\u' + character.charCodeAt(0).toString(16).padStart(4, '0'),
  );
  const block = `<script id="riskfant-supply-chain" type="application/json">${payload}</script>`;
  // Only actual HTML elements may be replaced. Bundled JS contains literal
  // </head> templates and may contain lookalike script strings.
  const segments = splitSegments(html);
  const existing = segments.filter(
    (segment) =>
      segment.kind === 'script' &&
      /^<script\b(?=[^>]*\bid=["']riskfant-supply-chain["'])[^>]*>/i.test(segment.text),
  );
  if (existing.length > 1) throw new Error('Duplicate embedded supply-chain documents');
  if (existing.length === 1) {
    existing[0].text = block;
    return segments.map((segment) => segment.text).join('');
  }
  for (const segment of segments) {
    if (segment.kind !== 'html') continue;
    // Comments are part of html segments; skip their fake closing tags.
    for (const match of segment.text.matchAll(/<!--[\s\S]*?(?:-->|$)|<\/head\s*>/gi)) {
      if (!/^<\/head/i.test(match[0])) continue;
      segment.text = segment.text.slice(0, match.index) + block + segment.text.slice(match.index);
      return segments.map((segment) => segment.text).join('');
    }
  }
  throw new Error('Supply-chain embedding requires an HTML head');
}
