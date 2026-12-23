#!/usr/bin/env node
/**
 * tests/test-dsgvo-obligations.mjs
 *
 * Gate: role-specific GDPR obligation catalogue and evidence state.
 *
 * Core rule: the role from `rolle-1` narrows the catalogue. A processor does
 * not go through the same catalogue as a controller, because
 * Art. 28/29/30(2)/32/33(2) define a separate, shorter set of obligations for it.
 *
 * Usage: node tests/test-dsgvo-obligations.mjs
 */

import assert from 'node:assert/strict';
import {
  GDPR_CONTROL_TYPE,
  GDPR_OBLIGATION_APPLICABILITY,
  GDPR_OBLIGATIONS,
  GDPR_ROLE,
  buildGdprComplianceKey,
  getGdprRequirement,
  listGdprRequirements,
  obligationsForRole,
  readGdprControlIdFromKey,
  resolveGdprObligationApplicability,
  resolveGdprRole,
} from '../src/data/dsgvo/obligations.js';
import {
  GDPR_CONTROL_STATUS,
  findOrphanedGdprControls,
  getGdprControl,
  normalizeGdprComplianceState,
  setGdprControl,
  summarizeGdprCompliance,
  summarizeGdprRequirements,
} from '../src/core/dsgvo-compliance-state.js';
import { GDPR_NORM_CALENDAR } from '../src/data/dsgvo/norm-calendar.js';

let pass = 0;
function test(name, fn) {
  fn();
  pass++;
  console.log(`  ✓ ${name}`);
}

console.log('WP5 - DSGVO-Pflichtenkatalog und Nachweisstand');

// ── Role narrowing ─────────────────────────────────────────────────────────

test('der Auftragsverarbeiter bekommt einen eigenen, kuerzeren Pflichtenkreis', () => {
  const controller = listGdprRequirements(GDPR_ROLE.controller);
  const processor = listGdprRequirements(GDPR_ROLE.processor);
  assert.ok(controller.length > processor.length, 'Abs.-1-Kreis muss groesser sein');
  assert.ok(processor.length > 0, 'der AV darf nicht leer ausgehen');
  const controllerIds = new Set(controller.map((entry) => entry.controlId));
  const processorOnly = processor.filter((entry) => !controllerIds.has(entry.controlId));
  assert.ok(
    processorOnly.length >= 5,
    'der AV muss eigene Pflichten haben, nicht nur eine Teilmenge',
  );
});

test('typische Verantwortlichen-Pflichten treffen den Auftragsverarbeiter nicht', () => {
  const processorBlocks = obligationsForRole(GDPR_ROLE.processor).map((entry) => entry.id);
  for (const id of [
    'transparency',
    'dataSubjectRights',
    'dpia',
    'accountability',
    'ropaController',
  ]) {
    assert.ok(!processorBlocks.includes(id), `${id} ist keine AV-Pflicht`);
  }
  // Art. 32 applies to both roles on purpose: Art. 32(1) addresses controller and processor.
  assert.ok(processorBlocks.includes('security'));
  assert.ok(
    obligationsForRole(GDPR_ROLE.controller)
      .map((e) => e.id)
      .includes('security'),
  );
});

test('gemeinsam Verantwortliche erben den Verantwortlichen-Kreis plus Art. 26', () => {
  const jointBlocks = obligationsForRole(GDPR_ROLE.joint).map((entry) => entry.id);
  const controllerBlocks = obligationsForRole(GDPR_ROLE.controller).map((entry) => entry.id);
  for (const id of controllerBlocks) {
    assert.ok(jointBlocks.includes(id), `gemeinsam Verantwortliche muessen ${id} tragen`);
  }
  assert.ok(jointBlocks.includes('jointControllerArrangement'));
  assert.ok(!controllerBlocks.includes('jointControllerArrangement'), 'Art. 26 nur bei joint');
});

test('eine unbestimmte Rolle taeuscht keinen Pflichtenkreis vor', () => {
  assert.equal(resolveGdprRole({ 'rolle-1': 'unclear' }), '');
  assert.equal(resolveGdprRole({}), '');
  assert.deepEqual(obligationsForRole(''), []);
  assert.deepEqual(listGdprRequirements(''), listGdprRequirements());
});

test('bedingte Pflichten werden nicht allein aus der Rolle als anwendbar behauptet', () => {
  assert.equal(
    resolveGdprObligationApplicability('specialCategories', {
      'daten-1': 'no',
      'daten-2': 'no',
    }),
    GDPR_OBLIGATION_APPLICABILITY.notApplicable,
  );
  assert.equal(
    resolveGdprObligationApplicability('transfers', { 'avv-2': 'yes' }),
    GDPR_OBLIGATION_APPLICABILITY.applicable,
  );
  assert.equal(
    resolveGdprObligationApplicability('automatedDecisions', { 'rechte-4': 'unclear' }),
    GDPR_OBLIGATION_APPLICABILITY.reviewRequired,
  );
});

test('klar nicht anwendbare Bloecke verlassen den Nachweisgrad', () => {
  const answers = {
    'daten-1': 'no',
    'daten-2': 'no',
    'rechte-4': 'no',
    'rechte-4c': 'no',
    'rolle-2': 'no',
    'avv-2': 'no',
  };
  const all = listGdprRequirements(GDPR_ROLE.controller);
  const applicable = listGdprRequirements(GDPR_ROLE.controller, answers, {
    includeNotApplicable: false,
  });
  assert.ok(applicable.length < all.length);
  for (const obligationId of [
    'specialCategories',
    'automatedDecisions',
    'processorGovernance',
    'transfers',
  ]) {
    assert.ok(!applicable.some((entry) => entry.obligationId === obligationId), obligationId);
  }
});

// ── Catalogue integrity────────────────────────────────────────────────────

test('Control-IDs sind eindeutig und formatstabil', () => {
  const ids = listGdprRequirements().map((entry) => entry.controlId);
  assert.equal(new Set(ids).size, ids.length, 'doppelte Control-ID');
  for (const id of ids) {
    assert.match(
      id,
      /^GDPR-(C|P|J|CP)-ART\d{2}-\d{2}$/,
      `${id}: Control-IDs muessen dem vergebenen Schema folgen`,
    );
  }
});

test('jede Anforderung nennt Artikel, Text und Kontrolltyp', () => {
  for (const entry of listGdprRequirements()) {
    assert.match(entry.article, /^Art\. /, `${entry.controlId}: Artikelzitat fehlt`);
    assert.ok(entry.text.length > 20, `${entry.controlId}: Anforderungstext zu duenn`);
    assert.match(entry.textKey, /^gdpr\.obl\.control\./, `${entry.controlId}: i18n-Key fehlt`);
    assert.ok(
      Object.values(GDPR_CONTROL_TYPE).includes(entry.controlType),
      `${entry.controlId}: unbekannter Kontrolltyp`,
    );
  }
});

test('attestierbare Anforderungen haben ein vollstaendiges Nachweisfeld', () => {
  const evidenceKeys = [];
  for (const entry of listGdprRequirements()) {
    if (entry.controlType !== GDPR_CONTROL_TYPE.evidence) {
      assert.equal(entry.evidence, null, `${entry.controlId}: guidance darf kein Feld tragen`);
      continue;
    }
    assert.ok(entry.evidence, `${entry.controlId}: Nachweisfeld fehlt`);
    assert.ok(entry.evidence.key, `${entry.controlId}: Nachweis-Key fehlt`);
    assert.ok(entry.evidence.label, `${entry.controlId}: Nachweis-Label fehlt`);
    assert.ok(entry.evidence.placeholder, `${entry.controlId}: Platzhalter fehlt`);
    assert.equal(entry.evidence.labelKey, 'gdpr.obl.evidenceLabel');
    assert.equal(entry.evidence.placeholderKey, 'gdpr.obl.evidencePlaceholder');
    evidenceKeys.push(entry.evidence.key);
  }
  assert.equal(
    new Set(evidenceKeys).size,
    evidenceKeys.length,
    'Nachweis-Keys muessen eindeutig sein',
  );
});

test('jeder Pflichtenblock haengt an einem aufloesbaren Normkalender-Schluessel', () => {
  for (const block of GDPR_OBLIGATIONS) {
    assert.ok(
      GDPR_NORM_CALENDAR[block.calendarKey],
      `${block.id}: calendarKey ${block.calendarKey} nicht im Normkalender`,
    );
  }
});

test('jeder Block nennt mindestens eine Rolle aus dem geschlossenen Vokabular', () => {
  const roles = new Set(Object.values(GDPR_ROLE));
  for (const block of GDPR_OBLIGATIONS) {
    assert.ok(block.appliesTo.length > 0, `${block.id}: ohne Rolle ist der Block unerreichbar`);
    for (const role of block.appliesTo) {
      assert.ok(roles.has(role), `${block.id}: unbekannte Rolle ${role}`);
    }
    assert.equal(block.titleKey, `gdpr.obl.block.${block.id}.title`);
    assert.equal(block.summaryKey, `gdpr.obl.block.${block.id}.summary`);
  }
});

// ── Evidence state ─────────────────────────────────────────────────────────

test('Attestierungen haengen an der Control-ID, nicht an einer Position', () => {
  const state = setGdprControl(null, 'GDPR-C-ART30-01', {
    status: GDPR_CONTROL_STATUS.fulfilled,
    evidence: 'VVT v4, Stand 2026-07-01',
  });
  const key = buildGdprComplianceKey('GDPR-C-ART30-01');
  assert.ok(state.controls[key]);
  assert.equal(readGdprControlIdFromKey(key), 'GDPR-C-ART30-01');
  assert.equal(getGdprControl(state, 'GDPR-C-ART30-01').evidence, 'VVT v4, Stand 2026-07-01');
});

test('AI-Act- und DSGVO-Attestierungen koennen sich nicht vermischen', () => {
  assert.ok(buildGdprComplianceKey('GDPR-C-ART30-01').startsWith('gdpr__'));
  assert.equal(readGdprControlIdFromKey('euai1__something'), '');
});

test('ein unbekannter Status faellt auf offen zurueck, die Zuordnung bleibt', () => {
  const raw = {
    controls: {
      [buildGdprComplianceKey('GDPR-C-ART30-01')]: { status: 'erfunden', evidence: 'X' },
    },
  };
  const normalized = normalizeGdprComplianceState(raw);
  const control = getGdprControl(normalized, 'GDPR-C-ART30-01');
  assert.equal(control.status, GDPR_CONTROL_STATUS.open);
  assert.equal(control.evidence, 'X', 'der Nachweis darf dabei nicht verloren gehen');
});

test('verwaiste Attestierungen werden ausgewiesen, nicht still verworfen', () => {
  const state = setGdprControl(null, 'GDPR-C-ART99-99', {
    status: GDPR_CONTROL_STATUS.fulfilled,
    evidence: 'Nachweis zu einer entfernten Pflicht',
  });
  assert.deepEqual(findOrphanedGdprControls(state), ['GDPR-C-ART99-99']);
  assert.equal(getGdprRequirement('GDPR-C-ART99-99'), null);
});

test('Fremdschluessel werden beim Normalisieren nicht uebernommen', () => {
  const normalized = normalizeGdprComplianceState({
    controls: { euai1__abc: { status: 'fulfilled' }, kaputt: { status: 'fulfilled' } },
  });
  assert.deepEqual(Object.keys(normalized.controls), []);
});

test('als erfuellt gemeldete Pflichten ohne Nachweis werden benannt', () => {
  let state = setGdprControl(null, 'GDPR-C-ART30-01', { status: GDPR_CONTROL_STATUS.fulfilled });
  const summary = summarizeGdprCompliance(state, GDPR_ROLE.controller);
  assert.ok(
    summary.missingEvidence.includes('GDPR-C-ART30-01'),
    'erfuellt ohne Nachweis ist genau die Luecke, die ein Auditor zuerst findet',
  );
  assert.equal(summary.evidencedFulfilled, 0);
  assert.equal(summary.coverage, 0, 'ein Status ohne Nachweis darf keinen Nachweisgrad erzeugen');
  state = setGdprControl(state, 'GDPR-C-ART30-01', { evidence: 'VVT v4' });
  const evidenced = summarizeGdprCompliance(state, GDPR_ROLE.controller);
  assert.deepEqual(evidenced.missingEvidence, []);
  assert.equal(evidenced.evidencedFulfilled, 1);
  assert.ok(evidenced.coverage > 0);
});

test('die Abdeckung zaehlt nur nachweisbar erfuellte Pflichten, nicht Absichten', () => {
  const state = setGdprControl(null, 'GDPR-C-ART30-01', {
    status: GDPR_CONTROL_STATUS.inProgress,
  });
  const summary = summarizeGdprCompliance(state, GDPR_ROLE.controller);
  assert.equal(summary.counts['in-progress'], 1);
  assert.equal(summary.coverage, 0, '"in Arbeit" ist kein Nachweis');
});

test('nicht einschlaegige Pflichten senken die Abdeckung nicht', () => {
  const requirements = listGdprRequirements(GDPR_ROLE.processor);
  let state = null;
  for (const entry of requirements) {
    state = setGdprControl(state, entry.controlId, { status: GDPR_CONTROL_STATUS.notApplicable });
  }
  const summary = summarizeGdprCompliance(state, GDPR_ROLE.processor);
  assert.equal(summary.applicable, 0);
  assert.equal(summary.coverage, 0, 'ohne einschlaegige Pflicht gibt es keine Abdeckung');
});

test('ein leerer Stand meldet alles offen, nichts erfuellt', () => {
  const summary = summarizeGdprCompliance(null, GDPR_ROLE.controller);
  assert.equal(summary.counts.fulfilled, 0);
  assert.equal(summary.counts.open, summary.total);
  assert.equal(summary.coverage, 0);
});

// The GDPR report must not print "Verantwortlicher: 28 von 28 Pflichten mit Nachweis
// erfüllt" and right below a block "anwendbar, 2 von 4 mit Nachweis erfüllt" whose other two
// requirements are marked not applicable. Block and role count the same way, so that the
// block counts add up exactly to the role line.
test('Blockstand zaehlt wie die Rollenzeile und summiert sich zu ihr', () => {
  for (const role of [GDPR_ROLE.controller, GDPR_ROLE.processor, GDPR_ROLE.joint]) {
    const requirements = listGdprRequirements(role);
    let state = null;
    requirements.forEach((entry, i) => {
      const status = [
        GDPR_CONTROL_STATUS.fulfilled,
        GDPR_CONTROL_STATUS.notApplicable,
        GDPR_CONTROL_STATUS.open,
        GDPR_CONTROL_STATUS.fulfilled,
      ][i % 4];
      state = setGdprControl(state, entry.controlId, {
        status,
        evidence: i % 8 === 3 ? '' : 'Nachweis',
      });
    });
    const role$ = summarizeGdprCompliance(state, role);
    let done = 0;
    let total = 0;
    for (const block of obligationsForRole(role)) {
      if (
        resolveGdprObligationApplicability(block, {}) ===
        GDPR_OBLIGATION_APPLICABILITY.notApplicable
      )
        continue;
      const s = summarizeGdprRequirements(state, block.requirements);
      const na = block.requirements.filter(
        (r) => getGdprControl(state, r.controlId).status === GDPR_CONTROL_STATUS.notApplicable,
      ).length;
      assert.equal(
        s.applicable,
        block.requirements.length - na,
        `${block.id}: Nenner ohne nicht einschlaegige`,
      );
      assert.ok(
        s.evidencedFulfilled <= s.applicable,
        `${block.id}: nie mehr erfuellt als einschlaegig`,
      );
      done += s.evidencedFulfilled;
      total += s.applicable;
    }
    assert.equal(total, role$.applicable, `${role}: Blocknenner summieren sich zur Rollenzeile`);
    assert.equal(
      done,
      role$.evidencedFulfilled,
      `${role}: Blockzaehler summieren sich zur Rollenzeile`,
    );
  }
});

console.log(`\nPassed: ${pass}`);
console.log('✅ DSGVO-Pflichtenkatalog und Nachweisstand: GREEN');
