#!/usr/bin/env node
/**
 * Storage budget gate (src/core/storage-budget.js).
 *
 * The module answers "is there still enough space?" with a real write attempt
 * that is rolled back at once, instead of a guessed upper limit.
 * This test pins the three properties the whole storage-pressure surface
 * builds on:
 *
 *   1. The probe NEVER leaves residue, not even when it throws.
 *   2. Quota errors and loss of write authority are told apart.
 *      A tab without authority must never report "storage full".
 *   3. The traffic light maps exactly three distinguishable states.
 */

import assert from 'node:assert/strict';

// ── localStorage shim with a configurable upper limit ───────────────────────
const store = new Map();
let capacityBytes = Infinity;
let denyWrites = false;

function usedBytes() {
  let total = 0;
  for (const [k, v] of store) total += (k.length + String(v).length) * 2;
  return total;
}

globalThis.localStorage = {
  get length() {
    return store.size;
  },
  key(i) {
    return Array.from(store.keys())[i] ?? null;
  },
  getItem(k) {
    return store.has(k) ? store.get(k) : null;
  },
  setItem(k, v) {
    if (denyWrites) {
      const err = new Error('not writer');
      err.name = 'InvalidStateError';
      throw err;
    }
    const previous = store.has(k) ? (String(store.get(k)).length + k.length) * 2 : 0;
    const next = (k.length + String(v).length) * 2;
    if (usedBytes() - previous + next > capacityBytes) {
      const err = new Error('quota');
      err.name = 'QuotaExceededError';
      throw err;
    }
    store.set(k, String(v));
  },
  removeItem(k) {
    if (denyWrites) {
      const err = new Error('not writer');
      err.name = 'InvalidStateError';
      throw err;
    }
    store.delete(k);
  },
  clear() {
    store.clear();
  },
};

const {
  PRESSURE,
  SMALL_DELTA_BYTES,
  assessPressure,
  estimatePayloadBytes,
  formatBytes,
  invalidateBudgetCache,
  isOwnershipError,
  isQuotaError,
  measureUsage,
  probeWritable,
  utf16Bytes,
  willFit,
} = await import('../src/core/storage-budget.js');

function reset({ capacity = Infinity, deny = false } = {}) {
  store.clear();
  capacityBytes = capacity;
  denyWrites = deny;
  invalidateBudgetCache();
}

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

console.log('storage-budget: Quota-Erkennung');

check('erkennt QuotaExceededError browseruebergreifend', () => {
  assert.equal(isQuotaError({ name: 'QuotaExceededError' }), true, 'Chrome/Edge');
  assert.equal(isQuotaError({ code: 22 }), true, 'Safari/WebKit');
  assert.equal(isQuotaError({ code: 1014 }), true, 'Firefox NS_ERROR_DOM_QUOTA_REACHED');
  assert.equal(isQuotaError({ name: 'InvalidStateError' }), false);
  assert.equal(isQuotaError(null), false);
});

check('trennt Autoritaetsverlust vom Quota-Fehler', () => {
  assert.equal(isOwnershipError({ name: 'InvalidStateError' }), true);
  assert.equal(isOwnershipError({ name: 'QuotaExceededError' }), false);
});

console.log('storage-budget: Messung');

check('measureUsage zaehlt nur Produktschluessel', () => {
  reset();
  localStorage.setItem('riskfant_risk_assessment_autosave', 'a'.repeat(100));
  localStorage.setItem('riskfant.gdpr.v1', 'b'.repeat(50));
  localStorage.setItem('riskfant_language', 'de');
  localStorage.setItem('fremder_key', 'c'.repeat(1000));
  const usage = measureUsage();
  assert.equal(usage.ok, true);
  assert.equal(usage.keyCount, 3, 'fremde Schluessel bleiben unberuecksichtigt');
  assert.ok(
    usage.entries.every((e) => e.key !== 'fremder_key'),
    'fremder Schluessel darf nicht auftauchen',
  );
});

check('measureUsage sortiert absteigend nach Groesse', () => {
  reset();
  localStorage.setItem('riskfant_klein', 'x'.repeat(10));
  localStorage.setItem('riskfant_gross', 'x'.repeat(1000));
  localStorage.setItem('riskfant_mittel', 'x'.repeat(100));
  const usage = measureUsage();
  assert.deepEqual(
    usage.entries.map((e) => e.key),
    ['riskfant_gross', 'riskfant_mittel', 'riskfant_klein'],
    'groesster Hebel muss oben stehen',
  );
});

check('estimatePayloadBytes rechnet in UTF-16', () => {
  assert.equal(utf16Bytes('abc'), 6);
  assert.equal(estimatePayloadBytes('abc'), 6);
  assert.equal(estimatePayloadBytes({ a: 1 }), utf16Bytes('{"a":1}'));
  assert.equal(estimatePayloadBytes(null), 0);
});

console.log('storage-budget: Sonde');

check('Sonde hinterlaesst keinen Rueckstand bei Erfolg', () => {
  reset({ capacity: 10 * 1024 * 1024 });
  const before = store.size;
  const probe = probeWritable(1024 * 1024);
  assert.equal(probe.ok, true);
  assert.equal(probe.fits, true);
  assert.equal(store.size, before, 'temporaerer Schluessel muss entfernt sein');
  assert.equal(localStorage.getItem('__riskfant_budget_probe__'), null);
});

check('Sonde hinterlaesst keinen Rueckstand bei Quota-Fehler', () => {
  reset({ capacity: 100 * 1024 });
  const probe = probeWritable(1024 * 1024);
  assert.equal(probe.ok, true, 'Frage ist beantwortbar');
  assert.equal(probe.fits, false);
  assert.equal(probe.reason, 'quota-exceeded');
  assert.equal(localStorage.getItem('__riskfant_budget_probe__'), null, 'kein Rueckstand');
});

check('Sonde meldet fehlende Schreibautoritaet als unbeantwortbar', () => {
  reset({ capacity: Infinity, deny: true });
  const probe = probeWritable(1024);
  assert.equal(probe.ok, false, 'Frage ist NICHT beantwortbar');
  assert.equal(probe.fits, false);
  assert.equal(probe.reason, 'not-writer');
});

check('willFit blockiert den Nutzer nicht bei unbeantwortbarer Lage', () => {
  reset({ capacity: Infinity, deny: true });
  assert.equal(willFit(1024 * 1024), true, 'Autoritaetsverlust darf nicht als "voll" gelten');
});

check('willFit meldet false nur bei bewiesenem Quota-Anschlag', () => {
  reset({ capacity: 50 * 1024 });
  assert.equal(willFit(1024 * 1024), false);
});

check('Sondenergebnis wird zwischengespeichert und invalidiert', () => {
  reset({ capacity: 100 * 1024 });
  assert.equal(probeWritable(1024 * 1024).fits, false);
  capacityBytes = 10 * 1024 * 1024; // space freed
  assert.equal(probeWritable(1024 * 1024).fits, false, 'Cache haelt das alte Ergebnis');
  invalidateBudgetCache();
  assert.equal(probeWritable(1024 * 1024).fits, true, 'nach Invalidierung neu gemessen');
});

console.log('storage-budget: Ampel');

check('gruen, solange ein volles Assessment passt', () => {
  reset({ capacity: 10 * 1024 * 1024 });
  assert.equal(assessPressure({ referenceBytes: 1024 * 1024 }).level, PRESSURE.GREEN);
});

check('gelb, wenn nur noch kleine Aenderungen passen', () => {
  reset({ capacity: 512 * 1024 });
  const result = assessPressure({ referenceBytes: 1024 * 1024 });
  assert.equal(result.level, PRESSURE.AMBER, 'kleine Deltas passen, ein Assessment nicht');
});

check('rot, wenn nicht einmal eine kleine Aenderung passt', () => {
  reset({ capacity: 1024 });
  assert.equal(assessPressure({ referenceBytes: 1024 * 1024 }).level, PRESSURE.RED);
});

check('unbekannt statt rot ohne Schreibautoritaet', () => {
  reset({ capacity: Infinity, deny: true });
  assert.equal(
    assessPressure({ referenceBytes: 1024 * 1024 }).level,
    PRESSURE.UNKNOWN,
    'ein Tab ohne Autoritaet darf niemals "voll" melden',
  );
});

check('Referenzgroesse faellt nie unter das kleine Delta', () => {
  reset({ capacity: 10 * 1024 * 1024 });
  const result = assessPressure({ referenceBytes: 1 });
  assert.equal(result.referenceBytes, SMALL_DELTA_BYTES);
});

console.log('storage-budget: Darstellung');

check('formatBytes bleibt fuer die Entscheidung lesbar', () => {
  assert.equal(formatBytes(512), '512 B');
  assert.equal(formatBytes(64 * 1024), '64 KB');
  assert.equal(formatBytes(1024 * 1024), '1,00 MB');
  assert.equal(formatBytes(1.44 * 1024 * 1024), '1,44 MB');
});

if (failures > 0) {
  console.error(`\nstorage-budget: ${failures} Pruefung(en) fehlgeschlagen`);
  process.exit(1);
}
console.log('\nstorage-budget: alle Pruefungen bestanden');
