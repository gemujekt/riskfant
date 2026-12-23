#!/usr/bin/env node
/**
 * Storage registry gate: the complete offline "delete everything" inventory
 * of the browser profile (src/portfolio/storage-registry.js).
 *
 * Fixtures pin that backup cells outside the portfolio namespace (the
 * `riskfant.gdpr.v1.backup` entry, project export metadata, the backup
 * reminder) are part of the inventory and removed by a reset, next to the
 * assessment cells; settings only on request, foreign keys never.
 */

import assert from 'node:assert/strict';

// ── localStorage/sessionStorage shims (installed before every import) ──────
const localStore = new Map();
globalThis.localStorage = {
  get length() {
    return localStore.size;
  },
  key(i) {
    return Array.from(localStore.keys())[i] ?? null;
  },
  getItem(k) {
    return localStore.has(k) ? localStore.get(k) : null;
  },
  setItem(k, v) {
    localStore.set(k, String(v));
  },
  removeItem(k) {
    localStore.delete(k);
  },
  clear() {
    localStore.clear();
  },
};
const sessionStore = new Map();
globalThis.sessionStorage = {
  get length() {
    return sessionStore.size;
  },
  getItem(k) {
    return sessionStore.has(k) ? sessionStore.get(k) : null;
  },
  setItem(k, v) {
    sessionStore.set(k, String(v));
  },
  removeItem(k) {
    sessionStore.delete(k);
  },
  clear() {
    sessionStore.clear();
  },
};

const {
  clearKnownStorageData,
  exportKnownStorageData,
  listKnownStorageEntries,
  STORAGE_CATEGORY,
  summarizeKnownStorageEntries,
} = await import('../src/portfolio/storage-registry.js');
const { isProjectStorageKey } = await import('../src/portfolio/constants.js');

function seedRealisticState() {
  localStore.clear();
  sessionStore.clear();
  // Assessment data (working cells + portfolio cells).
  localStore.set('riskfant_risk_assessment_autosave', '{"system":{}}');
  localStore.set('riskfant_portfolio_projects', '[]');
  localStore.set('riskfant_portfolio_active_project', 'p1');
  localStore.set('riskfant_portfolio_project_p1_snapshot', '{"data":1}');
  localStore.set('riskfant.gdpr.v1', '{"answers":{}}');
  // Backups.
  localStore.set('riskfant.gdpr.v1.backup', '[{"ts":1}]');
  localStore.set('riskfant_backup_reminder_v1', '{"dismissedAt":null}');
  localStore.set(
    'riskfant_project_backup_status_v1',
    '{"lastExportFilename":"Assessment-A.ai-risk-project.json"}',
  );
  // Settings (opt-in only).
  localStore.set('riskfant_language', 'de');
  // Non-riskfant key — must never be touched.
  localStore.set('someOtherApp_setting', 'untouched');
}

console.log('Storage registry (delete everything)');

{
  // Emergency journal and its quarantine.
  for (const key of [
    'riskfant_assessment_emergency_journal_v1',
    'riskfant_assessment_emergency_journal_quarantine_v1',
    'riskfant_assessment_unsaved_marker_v1',
  ]) {
    localStore.set(key, '{"cells":"unsaved assessment bytes"}');
    assert.equal(isProjectStorageKey(key), false, `${key} is never a snapshot cell`);
    assert.equal(listKnownStorageEntries()[0].category, STORAGE_CATEGORY.BACKUPS, key);
    assert.equal(clearKnownStorageData().deletedCount, 1, `${key} is removed by a reset`);
    assert.equal(localStorage.getItem(key), null);
  }
  console.log('  ok emergency journal and quarantine are BACKUPS and removed by a data reset');
}

{
  // The journal keys follow the scope's namespace: a reset in the default
  // namespace removes its own journal and never the one of another storage
  // partition, which stays for its own build.
  localStore.clear();
  const otherScope = '__riskfant_storage_partition_v1:partition-other-build:';
  const keys = [
    'riskfant_assessment_emergency_journal_v1',
    'riskfant_assessment_emergency_journal_quarantine_v1',
    'riskfant_assessment_unsaved_marker_v1',
  ];
  for (const key of keys) {
    localStore.set(key, '{"own":"unsaved"}');
    localStore.set(otherScope + key, '{"other":"unsaved"}');
  }
  assert.equal(clearKnownStorageData().deletedCount, keys.length);
  for (const key of keys) {
    assert.equal(localStorage.getItem(key), null, `${key}: own scope removed`);
    assert.equal(
      localStorage.getItem(otherScope + key),
      '{"other":"unsaved"}',
      `${key}: other scope kept`,
    );
  }
  assert.equal(isProjectStorageKey(otherScope + keys[0]), false, 'never project content');
  localStore.clear();
  console.log('  ok a data reset removes only the journal keys of its own scope namespace');
}

{
  seedRealisticState();
  const entries = listKnownStorageEntries();
  const byCategory = {};
  for (const e of entries) byCategory[e.category] = (byCategory[e.category] || 0) + 1;
  assert.equal(
    byCategory[STORAGE_CATEGORY.ASSESSMENT],
    5,
    'autosave + 3 portfolio keys (incl. the project snapshot) + gdpr state',
  );
  assert.equal(
    byCategory[STORAGE_CATEGORY.BACKUPS],
    3,
    'gdpr backup + backup reminder + project export metadata',
  );
  assert.equal(byCategory[STORAGE_CATEGORY.SETTINGS], 1, 'the language preference key');
  assert.ok(
    !entries.some((e) => e.key === 'someOtherApp_setting'),
    'foreign keys are never listed',
  );
  console.log(
    '  ok listKnownStorageEntries categorizes assessment/backups/settings correctly, ignores foreign keys',
  );
}

{
  seedRealisticState();
  const summary = summarizeKnownStorageEntries();
  assert.deepEqual(summary, { assessment: 5, backups: 3, transient: 0, settings: 1 });
  console.log('  ok summarizeKnownStorageEntries matches per-category counts');
}

{
  // The raw recovery dump contains only registry inventory and never foreign
  // application data.
  seedRealisticState();
  const exported = JSON.parse(await exportKnownStorageData());
  assert.ok(exported.entries.every((entry) => entry.key !== 'someOtherApp_setting'));
  assert.ok(exported.entries.some((entry) => entry.key === 'riskfant_risk_assessment_autosave'));
  console.log('  ok raw JSON export matches the known-storage registry only');
}

{
  // Default clear (includeSettings=false) removes ALL assessment and backup
  // data while leaving settings and foreign keys untouched.
  seedRealisticState();
  const result = clearKnownStorageData();
  assert.equal(result.deletedCount, 8, 'assessment(5) + backups(3), settings excluded by default');
  assert.equal(localStorage.getItem('riskfant.gdpr.v1.backup'), null, 'GDPR backup is deleted');
  assert.equal(localStorage.getItem('riskfant_backup_reminder_v1'), null, 'reminder is deleted');
  assert.equal(
    localStorage.getItem('riskfant_project_backup_status_v1'),
    null,
    'project-file export metadata must be deleted with the assessment data',
  );
  assert.equal(localStorage.getItem('riskfant_risk_assessment_autosave'), null);
  assert.equal(localStorage.getItem('riskfant_portfolio_projects'), null);
  assert.equal(localStorage.getItem('riskfant_portfolio_project_p1_snapshot'), null);
  assert.equal(localStorage.getItem('riskfant.gdpr.v1'), null);
  assert.equal(
    localStorage.getItem('riskfant_language'),
    'de',
    'settings survive when includeSettings is false',
  );
  assert.equal(
    localStorage.getItem('someOtherApp_setting'),
    'untouched',
    'foreign keys are never deleted',
  );
  console.log(
    '  ok clearKnownStorageData() default: removes ALL assessment data + ALL backups, keeps settings',
  );
}

{
  // includeSettings=true also clears the language preference.
  seedRealisticState();
  const result = clearKnownStorageData({ includeSettings: true });
  assert.equal(result.deletedCount, 9, 'assessment(5) + backups(3) + settings(1)');
  assert.equal(localStorage.getItem('riskfant_language'), null);
  assert.equal(
    localStorage.getItem('someOtherApp_setting'),
    'untouched',
    'foreign keys are never deleted, even with includeSettings',
  );
  assert.equal(listKnownStorageEntries().length, 0, 'nothing known left after a full wipe');
  console.log(
    '  ok clearKnownStorageData({ includeSettings: true }) also clears the language preference',
  );
}

{
  // Idempotent / never throws on an already-empty store.
  localStore.clear();
  sessionStore.clear();
  const result = clearKnownStorageData({ includeSettings: true });
  assert.equal(result.deletedCount, 0);
  assert.deepEqual(result.deletedKeys, []);
  console.log('  ok clearKnownStorageData() on an empty store is a safe no-op');
}

console.log('Storage registry tests passed');
