// No internal wording and no bare abbreviations as labels.
// Catalog menu and history dialog without "Pflichtnotiz" / "Assessment-lokal".
// Abbreviations in the texts of the shell, views, Export-Center cards, dialogs and toasts are
// written out at the same place (or a short label whose card text writes them out); GRC, KPI, BOM and
// CRLF never appear; the DSGVO section labels name the topic instead of TOM / AVV; "WP248" and
// "WP 248" are shown in one spelling (display rule of lib/dom.js).
// Usage: node tests/test-ui-v2-terms.mjs
import assert from 'node:assert/strict';

const de = (await import('../src/i18n/de.js')).default;
const en = (await import('../src/i18n/en.js')).default;
const { UI_V2_MESSAGES } = await import('../src/i18n/ui-v2.js');
const TOASTS = (await import('../src/i18n/ui-v2/toasts.js')).default;
const { noDots } = await import('../src/ui-v2/lib/dom.js');
const DICT = { de: { ...de, ...UI_V2_MESSAGES.de }, en: { ...en, ...UI_V2_MESSAGES.en } };

let failures = 0;
const check = (label, fn) => {
  try {
    fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures++;
    console.log(`FEHL ${label}\n     ${e.message.split('\n').join('\n     ')}`);
  }
};

check('keine internen Begriffe im Katalogmenü und Verlauf', () => {
  const bad = [];
  for (const L of ['de', 'en'])
    for (const [k, v] of Object.entries(UI_V2_MESSAGES[L]))
      if (/Pflichtnotiz|note required|Assessment-lokal|local to this assessment/i.test(v))
        bad.push(`${L} ${k}: ${v}`);
  assert.deepEqual(bad, []);
});

check('WP 248 in einer Schreibweise', () => {
  assert.equal(noDots('WP248-Wert'), 'WP 248-Wert');
  assert.equal(noDots('nach WP 248 rev.01'), 'nach WP 248 rev.01');
});

const LABELS = ['gdpr.sec.tag.tom', 'gdpr.sec.tag.avv', 'gdpr.sec.tom'];
check('Abschnittsbeschriftungen DSGVO ohne Abkürzungen', () => {
  const bad = [];
  for (const L of ['de', 'en'])
    for (const k of LABELS)
      if (/\b(TOMs?|AVV|DPA|DSK)\b/.test(DICT[L][k])) bad.push(`${L} ${k}: ${DICT[L][k]}`);
  assert.deepEqual(bad, []);
});

// Texts of the checked areas: shell, views, flows, Export-Center cards, toasts, export dialogs.
const OWN =
  /^(v2\.shell\.|v2\.views\.|v2\.flows\.|v2\.copy\.|v2\.risiko\.exp\.|v2\.risiko\.cmp\.|v2\.kivo\.formats\.|v2\.shell\.project\.|export\.annex\.|docx\.dialog\.|euAiAct\.exp\.|gdpr\.exp\.)/;
// Only texts the interface defines itself (its dictionaries and overrides).
const ownKeys = (L) =>
  Object.keys(UI_V2_MESSAGES[L]).filter((k) => OWN.test(k) || Object.hasOwn(TOASTS[L], k));
const SPELLED = {
  OSCAL: /Open Security Controls Assessment Language/,
  SBOM: /Komponentenliste|component list/i,
  VEX: /Schwachstellenbewertung|vulnerability assessment/i,
  DORA: /operationale[nr]? Resilienz|operational resilience/i,
};
// Short labels whose card or dialog text writes the abbreviation out.
const SHORT = new Set([
  'export.annex.card.title',
  'export.annex.card.feat2',
  'export.annex.dialog.title',
  'export.annex.format.oscal',
  'export.annex.format.oscalSplit',
  'export.annex.format.oscalSplitDesc',
  'export.annex.toast.oscalDone',
  'export.annex.toast.oscalSplitDone',
  'export.annex.toast.failed',
  'export.annex.dialog.error',
  'v2.risiko.exp.annexTitle',
  'v2.views.exports.searchPlaceholder',
  'v2.shell.legal.file.sbom',
  'v2.shell.legal.file.vex',
]);
for (const L of ['de', 'en']) {
  check(`${L}: Abkürzungen an der Fundstelle ausgeschrieben`, () => {
    const bad = [];
    for (const k of ownKeys(L)) {
      const v = DICT[L][k];
      if (typeof v !== 'string') continue;
      if (/\b(GRC|KPI|BOM|CRLF)\b/.test(v)) bad.push(`${k}: ${v}`);
      if (L === 'de' && /EU-KI-VO(?!-Check)/.test(v) && k !== 'v2.copy.dsgvoPdf.ch.crosswalk')
        bad.push(`${k}: ${v}`);
      if (SHORT.has(k)) continue;
      for (const [abbr, re] of Object.entries(SPELLED))
        if (new RegExp(`\\b${abbr}\\b`).test(v) && !re.test(v)) bad.push(`${k}: ${abbr} (${v})`);
    }
    assert.deepEqual(bad, []);
  });
}

// The reference field of the governance, risk and compliance tool has one label in every
// view of the interface (system profile, EU AI Act Check, comparison), written out.
const GRC_REF_KEYS = [
  'step1.grcId',
  'euAiAct.systemField.grcRefId',
  'comparison.grcRefLabel',
  'v2.kivo.system.grcRefId',
  'v2.risiko.cmp.grcRef',
];
for (const L of ['de', 'en'])
  check(`${L}: Referenzfeld Governance, Risiko und Compliance einheitlich ausgeschrieben`, () => {
    const labels = new Set(GRC_REF_KEYS.map((k) => DICT[L][k]));
    assert.equal(labels.size, 1, [...labels].join(' | '));
    assert.doesNotMatch([...labels][0], /\bGRC\b/);
  });

const { getRiskModelPresetLabel } = await import('../src/data/risk-model/runtime-presets.js');
const RATIONALES = (
  await import('../src/data/threats/threat-relation-rationales.json', { with: { type: 'json' } })
).default.texts;
for (const L of ['de', 'en']) {
  check(`${L}: a risk model has one name in every view`, () => {
    for (const [id, key] of [
      ['riskfant-default', 'standard'],
      ['iso-3x3', 'matrix3x3'],
      ['riskfant-additive-0-3', 'compact'],
    ])
      assert.ok(getRiskModelPresetLabel(id, L).startsWith(DICT[L][`v2.risiko.riskModel.${key}`]), id);
  });
  check(`${L}: threats are relevant, never "applicable"`, () => {
    const bad = Object.entries(DICT[L]).filter(([, v]) =>
      /anwendbare Bedrohung|\b(?:1|\{count\}|every) applicable threats?\b/.test(v),
    );
    assert.deepEqual(bad, []);
  });
  check(`${L}: relations between threats name them without an identifier`, () => {
    assert.deepEqual(RATIONALES.filter((x) => /\bT-\d/.test(x[L])), []);
  });
}

console.log(
  failures ? `${failures} Prüfung(en) fehlgeschlagen` : 'Begriffe und Abkürzungen regelkonform',
);
process.exit(failures ? 1 : 0);
