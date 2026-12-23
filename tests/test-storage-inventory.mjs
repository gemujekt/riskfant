#!/usr/bin/env node
/**
 * Storage inventory gate (src/core/storage-inventory.js).
 *
 * The module decides WHAT the recovery dialog offers the user as a lever.
 * The browser tests cover the DOM rendering; this test pins the logic that
 * decides between success and a wrong move under storage pressure:
 *
 *   1. Largest lever first: under pressure nobody reads a list.
 *   2. An assessment is ONE row with ITS name, not several key names
 *      that mean nothing to the user.
 *   3. The open working window is NOT the same as an archived assessment:
 *      it must never appear as a deletable row.
 *   4. Foreign keys on a shared file:// origin stay untouched.
 */

import assert from 'node:assert/strict';

// ── Storage shims before all imports ────────────────────────────────────────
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

const { CONSUMER_KIND, buildStorageConsumers, summarizeStorageBytes } =
  await import('../src/core/storage-inventory.js');

let failures = 0;
function check(name, fn) {
  try {
    fn();
    console.log(`  ✓ ${name}`);
  } catch (error) {
    failures += 1;
    console.error(`  ✗ ${name}\n    ${error.message}`);
  }
}

function seed() {
  localStore.clear();
  // Two archived assessments of different size
  localStore.set('riskfant_portfolio_project_alpha_snapshot', 'a'.repeat(400));
  localStore.set('riskfant_portfolio_project_beta_snapshot', 'b'.repeat(1200));
  // The open working window (working keys, no project cell)
  localStore.set('riskfant_risk_assessment_autosave', 'c'.repeat(800));
  // Backup copies
  localStore.set('riskfant.gdpr.v1.backup', 'd'.repeat(200));
  // Settings
  localStore.set('riskfant_language', 'de');
  // Foreign key on a shared file:// origin
  localStore.set('irgendeine_fremde_app', 'x'.repeat(5000));
}

const resolveProject = (key) => {
  const map = {
    riskfant_portfolio_project_alpha_snapshot: { id: 'alpha', name: 'HR-Screening-Tool' },
    riskfant_portfolio_project_beta_snapshot: { id: 'beta', name: 'Kundenservice-Chatbot' },
  };
  return map[key] || null;
};

console.log('storage-inventory: Zeilenbildung');

check('groesster Hebel steht oben', () => {
  seed();
  const rows = buildStorageConsumers({ resolveProject });
  const sizes = rows.map((r) => r.bytes);
  assert.deepEqual(
    sizes,
    [...sizes].sort((a, b) => b - a),
    'absteigend sortiert, sonst sucht der Nutzer unter Druck',
  );
  assert.equal(rows[0].label, 'Kundenservice-Chatbot', 'groesstes Assessment zuerst');
});

check('ein Assessment ist eine Zeile mit seinem Namen', () => {
  seed();
  const rows = buildStorageConsumers({ resolveProject });
  const alpha = rows.find((r) => r.projectId === 'alpha');
  assert.ok(alpha, 'Projektzeile muss existieren');
  assert.equal(alpha.kind, CONSUMER_KIND.PROJECT);
  assert.equal(alpha.label, 'HR-Screening-Tool', 'Projektname statt Schluesselname');
  assert.deepEqual(alpha.keys, ['riskfant_portfolio_project_alpha_snapshot']);
});

check('das geoeffnete Arbeitsfenster ist eine eigene, nicht-loeschbare Art', () => {
  seed();
  const rows = buildStorageConsumers({ resolveProject });
  const live = rows.find((r) => r.kind === CONSUMER_KIND.LIVE);
  assert.ok(live, 'Arbeitsfenster muss sichtbar sein');
  assert.equal(live.projectId, null, 'es gehoert keinem archivierten Assessment');
  assert.ok(
    live.keys.includes('riskfant_risk_assessment_autosave'),
    'it carries the working keys',
  );
});

check('Sicherungskopien und Einstellungen sind getrennte Zeilen', () => {
  seed();
  const rows = buildStorageConsumers({ resolveProject });
  assert.ok(
    rows.some((r) => r.kind === CONSUMER_KIND.BACKUPS),
    'Sicherungskopien',
  );
  assert.ok(
    rows.some((r) => r.kind === CONSUMER_KIND.SETTINGS),
    'Einstellungen',
  );
});

check('fremde Schluessel tauchen nie auf', () => {
  seed();
  const rows = buildStorageConsumers({ resolveProject });
  const allKeys = rows.flatMap((r) => r.keys);
  assert.ok(
    !allKeys.includes('irgendeine_fremde_app'),
    'auf einem geteilten file://-Origin darf nichts Fremdes angeboten werden',
  );
});

console.log('storage-inventory: ohne Portfolio');

check('ohne Projektaufloesung bleibt alles als Arbeitsfenster stehen', () => {
  seed();
  const rows = buildStorageConsumers({});
  const projectRows = rows.filter((r) => r.kind === CONSUMER_KIND.PROJECT);
  assert.equal(
    projectRows.length,
    0,
    'strikte Einzel-Assessment-Builds kennen keinen Portfolio-Namensraum',
  );
  assert.ok(rows.some((r) => r.kind === CONSUMER_KIND.LIVE));
});

console.log('storage-inventory: Summen');

check('Byte-Summen je Kategorie sind vollstaendig', () => {
  seed();
  const totals = summarizeStorageBytes();
  const rows = buildStorageConsumers({ resolveProject });
  const rowTotal = rows.reduce((a, r) => a + r.bytes, 0);
  const catTotal = Object.values(totals).reduce((a, b) => a + b, 0);
  assert.equal(rowTotal, catTotal, 'Zeilensumme und Kategoriesumme muessen uebereinstimmen');
  assert.ok(catTotal > 0);
});

check('leerer Speicher erzeugt keine Zeilen', () => {
  localStore.clear();
  assert.deepEqual(buildStorageConsumers({ resolveProject }), []);
});

if (failures > 0) {
  console.error(`\nstorage-inventory: ${failures} Pruefung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log('\nstorage-inventory: alle Pruefungen bestanden');
