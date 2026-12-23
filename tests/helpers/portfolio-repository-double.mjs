/**
 * In-memory double of the assessment repository for Node tests of the
 * portfolio. It implements the contract the portfolio store and the
 * document adapter use (load, list, saveRevision, loadOperation,
 * getRepositoryIdentity, commitBatch, loadBatch, purgeScope, inspectScope,
 * getMigrationStatus, confirmMigrationMarker) with the same CAS and
 * all-or-nothing semantics; the real IndexedDB implementation is covered by
 * the browser suites. The published manifest is modelled after
 * repository-batch.js: a delete or compaction drops its entries and
 * rotates the identity, the previous one waits in `markerSync`, and no second
 * rewrite runs while that is pending (`marker-sync-pending`). Faults are
 * switches on `double.faults`.
 */
import { canonicalHash } from '../../src/export/integrity.js';
import {
  createTraceMatcher,
  evaluateTraceHits,
} from '../../src/core/persistence/repository-trace-scan.js';

const clone = (value) => JSON.parse(JSON.stringify(value));
const isReserved = (id) => /^__[a-z0-9-]*__$/u.test(id);

export function createPortfolioRepositoryDouble({ validate, validators = {} } = {}) {
  const documents = new Map();
  // Older revisions per document (the real repository keeps recent ones and
  // checkpoints): the history compaction and the leak scan act on them.
  const history = new Map();
  const batches = new Map();
  const receipts = new Map();
  const counters = { commits: 0, batches: 0, loads: 0 };
  const faults = {
    load: null, // (id) => reason | null
    batch: null, // (entries) => { reason, preservation } | null
    batchLandsAnyway: false, // unknown outcome after a landed write
    save: null, // (request) => reason | null
    receiptUnavailable: false, // loadBatch cannot answer (outcome stays unknown)
    purge: null, // () => { reason, preservation } | null
    scan: null, // reason: scanScope fails
    confirm: null, // reason: confirmMigrationMarker fails (verified)
    migrationStatus: null, // reason: getMigrationStatus fails
  };
  let erased = false;
  // Published manifest (null: none). Identities are counters, not hashes.
  let manifest = null;
  let identities = 0;
  const hex = (value) => value.toString(16).padStart(64, '0');
  function nextIdentity() {
    identities += 1;
    return {
      migrationId: `redacted-${identities}`,
      sourceDigest: `sha256:${hex(identities)}`,
      digest: `sha256:${hex(1_000_000 + identities)}`,
    };
  }
  const names = (identity, sync) =>
    Boolean(identity) &&
    identity.migrationId === sync.migrationId &&
    identity.sourceDigest === sync.sourceDigest &&
    (sync.manifestDigest === undefined || identity.manifestDigest === sync.manifestDigest) &&
    (sync.count === undefined || identity.count === sync.count);
  /**
   * Rewrite with `entries`; refused while a marker sync is pending, except a
   * purge with the identity the external marker names (reset liveness): the
   * new markerSync is exactly that identity.
   */
  function rewriteManifest(entries, { purge = false, markerIdentity = null } = {}) {
    let previous = {
      migrationId: manifest.migrationId,
      sourceDigest: manifest.sourceDigest,
      manifestDigest: manifest.digest,
      count: manifest.entries.length,
    };
    if (manifest.markerSync) {
      if (purge && names(markerIdentity, manifest.markerSync))
        previous = { ...manifest.markerSync };
      else if (!purge || !names(markerIdentity, previous))
        return {
          ok: false,
          reason: 'marker-sync-pending',
          phase: 'commit',
          preservation: 'verified',
        };
    }
    const next = { ...nextIdentity(), entries, markerSync: previous };
    return {
      ok: true,
      apply() {
        manifest = next;
      },
      summary: {
        migrationId: next.migrationId,
        sourceDigest: next.sourceDigest,
        digest: next.digest,
        count: entries.length,
        previous: {
          migrationId: previous.migrationId,
          sourceDigest: previous.sourceDigest,
          ...(previous.manifestDigest !== undefined
            ? { manifestDigest: previous.manifestDigest }
            : {}),
          ...(previous.count !== undefined ? { count: previous.count } : {}),
        },
      },
    };
  }
  const validatorFor = (id) => (isReserved(id) ? validators[id] : validate);

  async function load(id) {
    counters.loads += 1;
    const injected = faults.load?.(id);
    if (injected) return { ok: false, reason: injected, phase: 'read' };
    const document = documents.get(id);
    if (!document) return { ok: false, reason: 'missing', phase: 'read' };
    if (document.corrupt || document.contentCorrupt)
      return { ok: false, reason: 'corrupt', phase: 'read' };
    return {
      ok: true,
      id,
      revision: document.revision,
      currentRevision: document.revision,
      digest: document.digest,
      snapshot: clone(document.snapshot),
      metadata: clone(document.metadata),
      checkpoints: [],
    };
  }

  async function put(id, snapshot, metadata, revision) {
    const content = { snapshot: clone(snapshot), metadata: clone(metadata || {}) };
    const digest = await canonicalHash(content);
    const previous = documents.get(id);
    if (previous && !previous.corrupt) {
      const older = history.get(id) || [];
      older.push(clone(previous));
      history.set(id, older.slice(-4));
    }
    documents.set(id, { revision, digest, ...content });
    return digest;
  }

  async function saveRevision({ id, expectedRevision, snapshot, metadata = {}, operationId }) {
    const injected = faults.save?.({ id, expectedRevision });
    if (injected) return { ok: false, reason: injected, phase: 'commit', preservation: 'verified' };
    const checked = validatorFor(id)?.(snapshot);
    if (!checked?.ok) return { ok: false, reason: 'invalid-data', phase: 'prepare' };
    const key = `${id}|${operationId}`;
    if (receipts.has(key)) return { ok: true, id, ...receipts.get(key), alreadyApplied: true };
    const current = documents.get(id);
    if ((current?.revision || 0) !== expectedRevision)
      return { ok: false, reason: 'conflict', phase: 'commit', preservation: 'verified' };
    const revision = expectedRevision + 1;
    const digest = await put(id, snapshot, metadata, revision);
    receipts.set(key, { revision, digest });
    counters.commits += 1;
    return { ok: true, id, revision, digest, alreadyApplied: false };
  }

  async function commitBatch(entries, { operationId, compact = [], redactMigration = false } = {}) {
    if (batches.has(operationId))
      return {
        ok: true,
        operationId,
        results: clone(batches.get(operationId)),
        alreadyApplied: true,
      };
    for (const entry of entries) {
      if (entry.delete) {
        if (isReserved(entry.id))
          return { ok: false, reason: 'reserved-delete-refused', phase: 'prepare' };
        continue;
      }
      const checked = validatorFor(entry.id)?.(entry.snapshot);
      if (!checked?.ok)
        return {
          ok: false,
          reason: 'invalid-data',
          phase: 'prepare',
          id: entry.id,
          details: checked?.reason,
        };
    }
    const injected = faults.batch?.(entries);
    if (injected && !faults.batchLandsAnyway)
      return { ok: false, phase: 'commit', preservation: 'verified', ...injected };
    for (const entry of entries) {
      const current = documents.get(entry.id);
      if (entry.delete) {
        if (!current)
          return {
            ok: false,
            reason: 'conflict',
            phase: 'commit',
            preservation: 'verified',
            id: entry.id,
          };
        // Same rule as repository-batch.js: an unreadable HEAD needs
        // allowCorrupt; a valid head (content damaged or not) needs its
        // revision.
        if (current.corrupt && entry.allowCorrupt !== true)
          return {
            ok: false,
            reason: 'corrupt',
            phase: 'commit',
            preservation: 'verified',
            id: entry.id,
          };
        if (!current.corrupt && current.revision !== entry.expectedRevision)
          return {
            ok: false,
            reason: 'conflict',
            phase: 'commit',
            preservation: 'verified',
            id: entry.id,
          };
        continue;
      }
      if ((current?.revision || 0) !== entry.expectedRevision)
        return {
          ok: false,
          reason: 'conflict',
          phase: 'commit',
          preservation: 'verified',
          id: entry.id,
        };
    }
    const compacted = new Set(compact);
    // Manifest rewrite (prepared before any write, like repository-batch.js).
    let rewrite = null;
    if (manifest && redactMigration === true) {
      const removed = new Set([
        ...entries.filter((entry) => entry.delete).map((entry) => entry.id),
        ...compacted,
      ]);
      const kept = manifest.entries.filter((id) => !removed.has(id) && documents.has(id));
      if (removed.size && kept.length !== manifest.entries.length) {
        rewrite = rewriteManifest(kept);
        if (!rewrite.ok) return rewrite;
      }
    }
    const results = [];
    const deleted = new Set();
    for (const entry of entries) {
      if (entry.delete) {
        documents.delete(entry.id);
        history.delete(entry.id);
        deleted.add(entry.id);
        for (const key of [...receipts.keys()])
          if (key.startsWith(`${entry.id}|`)) receipts.delete(key);
        results.push({ id: entry.id, deleted: true });
        continue;
      }
      const revision = entry.expectedRevision + 1;
      const digest = await put(entry.id, entry.snapshot, entry.metadata, revision);
      if (compacted.has(entry.id)) {
        // Same rule as repository-batch.js: older revisions and operation
        // records of a compacted document go.
        history.delete(entry.id);
        for (const key of [...receipts.keys()])
          if (key.startsWith(`${entry.id}|`)) receipts.delete(key);
      }
      receipts.set(`${entry.id}|${operationId}`, { revision, digest });
      results.push({ id: entry.id, revision, digest });
    }
    const redact = (entry) =>
      deleted.has(entry.id) || (entry.deleted === true && entry.redacted === true)
        ? { deleted: true, redacted: true }
        : compacted.has(entry.id)
          ? { id: entry.id, redacted: true }
          : entry;
    if (deleted.size || compacted.size)
      for (const [old, stored] of batches) batches.set(old, stored.map(redact));
    batches.set(
      operationId,
      clone(
        deleted.size
          ? results.map((entry) =>
              deleted.has(entry.id) ? { deleted: true, redacted: true } : entry,
            )
          : results,
      ),
    );
    counters.batches += 1;
    rewrite?.apply();
    if (injected && faults.batchLandsAnyway)
      return { ok: false, phase: 'commit', preservation: 'unknown', ...injected };
    return {
      ok: true,
      operationId,
      results,
      alreadyApplied: false,
      compacted: [...compacted],
      ...(rewrite ? { migration: rewrite.summary } : {}),
    };
  }

  /** Leak scan over every record the double holds (repository-batch.js scanScope). */
  async function scanScope(terms = {}) {
    if (faults.scan) return { ok: false, reason: faults.scan, phase: 'read' };
    const matcher = createTraceMatcher(terms);
    const shareFrom = terms.shareFrom || [];
    const hits = [];
    for (const [id, document] of documents) {
      const found = matcher.match(['scope', id], document);
      if (!found.length) continue;
      // Row level, as repository-batch.js splitSharedCells.
      const cells = shareFrom.includes(id) ? terms.shareCells?.[id] : null;
      let shared = document;
      let rest = document;
      if (Array.isArray(cells) && cells.length) {
        const kept = { ...(document.snapshot || {}) };
        shared = {};
        for (const cell of cells)
          if (Object.hasOwn(kept, cell)) {
            shared[cell] = kept[cell];
            delete kept[cell];
          }
        rest = { ...document, snapshot: kept };
      }
      const split = Array.isArray(cells) && cells.length > 0;
      hits.push({
        store: 'heads',
        live: true,
        id,
        reserved: isReserved(id),
        terms: found,
        exact: matcher.matchExact(shared),
        ...(isReserved(id) && (split || !shareFrom.includes(id))
          ? { values: matcher.matchValues(rest) }
          : {}),
      });
    }
    if (manifest) {
      const found = matcher.match(['scope', 'migration'], manifest);
      if (found.length) hits.push({ store: 'meta', live: false, terms: found });
    }
    for (const [id, older] of history)
      for (const revision of older) {
        const found = matcher.match(['scope', id, revision.revision], revision);
        if (found.length) hits.push({ store: 'revisions', live: false, terms: found });
      }
    for (const [operationId, stored] of batches) {
      const found = matcher.match(['scope', 'batch', operationId], stored);
      if (found.length) hits.push({ store: 'meta', live: false, terms: found });
    }
    for (const [key, receipt] of receipts) {
      const found = matcher.match(key.split('|'), receipt);
      if (found.length) hits.push({ store: 'operations', live: false, terms: found });
    }
    return {
      ok: true,
      ...evaluateTraceHits(matcher, hits, { shareFrom }),
      records: documents.size,
    };
  }

  return {
    documents,
    counters,
    faults,
    get erased() {
      return erased;
    },
    /** Seed a document directly (test setup). */
    seed: (id, snapshot, metadata = {}, revision = 1) => put(id, snapshot, metadata, revision),
    /** The head itself is unreadable (listed as corrupt, no revision). */
    corrupt(id) {
      documents.set(id, { revision: 1, corrupt: true, snapshot: {}, metadata: {} });
    },
    /** Valid head with damaged content (digest mismatch): listed with revision. */
    corruptContent(id) {
      const current = documents.get(id);
      documents.set(id, {
        ...(current || { revision: 1, snapshot: {}, metadata: {} }),
        contentCorrupt: true,
      });
    },
    /** Receipts of earlier batches (redaction checks). */
    batchReceipts: () => clone([...batches.entries()]),
    load,
    async list() {
      const assessments = [];
      for (const [id, document] of documents) {
        if (isReserved(id)) continue;
        assessments.push(
          document.corrupt
            ? { id, corrupt: true }
            : { id, revision: document.revision, digest: document.digest },
        );
      }
      return { ok: true, assessments };
    },
    saveRevision,
    async loadOperation(id, operationId) {
      const receipt = receipts.get(`${id}|${operationId}`) || null;
      return { ok: true, receipt, retention: 64 };
    },
    async getRepositoryIdentity() {
      return { ok: true, id: 'double-repository' };
    },
    commitBatch,
    scanScope,
    /** Older revisions of a document (compaction checks). */
    historyOf: (id) => clone(history.get(id) || []),
    /** Raw stored records (export of last resort, no checks). */
    async loadRaw(id) {
      const document = documents.get(id);
      return {
        ok: true,
        id,
        head: document ? { revision: document.revision, digest: document.digest ?? null } : null,
        revisions: document ? [clone({ revision: document.revision, content: document })] : [],
      };
    },
    async loadBatch(operationId) {
      if (faults.receiptUnavailable) return { ok: false, reason: 'transaction-timeout' };
      return batches.has(operationId)
        ? { ok: true, receipt: { results: clone(batches.get(operationId)) }, retention: 64 }
        : { ok: true, receipt: null, retention: 64 };
    },
    async purgeScope({ operationId, markerIdentity = null } = {}) {
      const injected = faults.purge?.();
      if (injected) return { ok: false, phase: 'purge', preservation: 'verified', ...injected };
      const rewrite = manifest ? rewriteManifest([], { purge: true, markerIdentity }) : null;
      if (rewrite && !rewrite.ok) return { ...rewrite, phase: 'purge' };
      documents.clear();
      history.clear();
      batches.clear();
      receipts.clear();
      erased = true;
      rewrite?.apply();
      return {
        ok: true,
        erased: true,
        operationId,
        migrationPublished: true,
        ...(rewrite ? { migration: rewrite.summary } : {}),
      };
    },
    /** Publish a manifest naming `ids` (identity m0, confirmed marker). */
    publishManifest(ids) {
      manifest = {
        migrationId: 'm0',
        sourceDigest: `sha256:${hex(0)}`,
        digest: `sha256:${hex(999_999)}`,
        entries: ids.slice(),
        markerSync: null,
      };
      return { ...manifest };
    },
    get manifest() {
      return manifest ? JSON.parse(JSON.stringify(manifest)) : null;
    },
    async getMigrationStatus() {
      if (faults.migrationStatus) return { ok: false, reason: faults.migrationStatus };
      if (!manifest) return { ok: true, state: 'none' };
      return {
        ok: true,
        state: 'indexeddb',
        migrationId: manifest.migrationId,
        sourceDigest: manifest.sourceDigest,
        digest: manifest.digest,
        count: manifest.entries.length,
        markerSync: manifest.markerSync ? { ...manifest.markerSync } : null,
      };
    },
    async confirmMigrationMarker({ digest } = {}) {
      if (faults.confirm)
        return { ok: false, reason: faults.confirm, phase: 'prepare', preservation: 'verified' };
      if (!manifest) return { ok: false, reason: 'migration-corrupt' };
      if (manifest.digest !== digest) return { ok: false, reason: 'migration-changed' };
      if (!manifest.markerSync) return { ok: true, confirmed: false };
      manifest = { ...manifest, markerSync: null };
      return { ok: true, confirmed: true };
    },
    async inspectScope() {
      return {
        ok: true,
        heads: documents.size,
        revisions: documents.size,
        operations: receipts.size,
        staging: 0,
        metaKeys: [],
        erased,
        manifestEntries: manifest ? manifest.entries.length : 0,
      };
    },
  };
}

/**
 * Install the portfolio on a fresh double, as the boot does: registry with
 * `projects` and the optional active pointer, one document per entry of
 * `documents`, the working store as the process-wide assessment store and
 * the portfolio repository store on top. The active project (if any) is
 * hydrated. Modules load lazily, so a test sets its globals first.
 */
export async function installPortfolioRepositoryDouble({
  projects = [],
  documents = {},
  activeProjectId = null,
  registry = {},
  assertOwnership = () => ({ ok: true }),
} = {}) {
  const C = await import('../../src/portfolio/constants.js');
  const D = await import('../../src/portfolio/portfolio-repository-documents.js');
  const P = await import('../../src/portfolio/portfolio-repository-store.js');
  const S = await import('../../src/core/persistence/assessment-store.js');
  const W = await import('../../src/core/persistence/portfolio-working-store.js');
  P.resetPortfolioRepositoryForTests();
  S.resetAssessmentStoreForTests();
  const repository = createPortfolioRepositoryDouble(D.portfolioRepositoryContract());
  await repository.seed(D.PORTFOLIO_REGISTRY_DOCUMENT_ID, {
    [C.KEY_PROJECTS]: JSON.stringify(projects),
    ...(activeProjectId ? { [C.KEY_ACTIVE_PROJECT]: activeProjectId } : {}),
    ...registry,
  });
  for (const [id, snapshot] of Object.entries(documents)) await repository.seed(id, snapshot);
  const working = W.openPortfolioWorkingStore({ repository });
  const installed = await P.installPortfolioRepository({
    repository,
    working,
    scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
    assertOwnership,
    authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
  });
  if (!installed.ok) throw new Error(`portfolio install failed: ${JSON.stringify(installed)}`);
  return { repository, working, installed };
}

/**
 * Write a published authority marker (state `indexeddb`) for the offline
 * scope into `store` (default: globalThis.localStorage), as the first start
 * leaves it. Paths that rewrite the marker (the full reset) need it; the
 * identity fields name no manifest of the double.
 */
export async function writeRepositoryAuthorityMarker(store = globalThis.localStorage) {
  const { ASSESSMENT_STORAGE_AUTHORITY_KEY } = await import('../../src/core/storage-key-policy.js');
  const { canonicalHashSync, canonicalStringify } = await import('../../src/export/integrity.js');
  const record = {
    schema: 1,
    state: 'indexeddb',
    scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
    repositoryId: '00000000-0000-4000-8000-000000000001',
    migrationId: 'marker-fixture',
    sourceDigest: `sha256:${'a'.repeat(64)}`,
    manifestDigest: `sha256:${'b'.repeat(64)}`,
    count: 0,
  };
  store.setItem(
    ASSESSMENT_STORAGE_AUTHORITY_KEY,
    canonicalStringify({ ...record, checksum: canonicalHashSync(record) }),
  );
}
