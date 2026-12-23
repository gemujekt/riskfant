#!/usr/bin/env node
/**
 * Exports the threat catalogue of the assessment application into the open
 * riskfant catalogue format (open-core/schema/catalog.schema.json).
 *
 * Reads only, never writes into src/:
 *   src/data/threats/catalog.json             threats, mitigations, references
 *   src/data/threats/system-profile-rules.json profile rules (recommendation)
 *   src/data/threats/{groups,phases,mappings}.js  labels and framework metadata
 *   src/data/eu-ai-act/legal-status.js        EU AI Act legal status (instruments, dates)
 *   src/i18n/{de,en}.js                       texts
 *
 * The catalogue carries the complete threat content: texts, mitigations, framework
 * references, legal applicability per clause (EU AI Act, GDPR, DORA, GPAI code),
 * relations, incidents, assessment notes, harm profile and the EU AI Act legal
 * status. Review records of the source are not exported.
 *
 * Usage:
 *   node open-core/scripts/export-catalog.mjs [--out open-core/catalog/riskfant-catalog.json]
 *     [--license CC-BY-4.0] [--check]
 *   --license  content licence of every entry (default CC-BY-4.0)
 *   --check  compares the would-be output with the existing file and exits 1 on drift.
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, resolve, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { validateCatalog } from '../src/catalog.js';

const here = dirname(fileURLToPath(import.meta.url));
const openCore = resolve(here, '..');
const repo = resolve(openCore, '..');

const { values: args } = parseArgs({
  options: {
    out: { type: 'string', default: resolve(openCore, 'catalog/riskfant-catalog.json') },
    license: { type: 'string', default: 'CC-BY-4.0' },
    check: { type: 'boolean', default: false },
  },
});

const catalogPath = resolve(repo, 'src/data/threats/catalog.json');
const rulesPath = resolve(repo, 'src/data/threats/system-profile-rules.json');
const source = JSON.parse(readFileSync(catalogPath, 'utf8'));
// The approval record of the reference evidence is not part of the content: giving an approval must
// not change the published catalogue file.
const { referenceEvidence: _approvalRecord, ...sourceContent } = source;
const rules = JSON.parse(readFileSync(rulesPath, 'utf8'));

const { default: DE } = await import(resolve(repo, 'src/i18n/de.js'));
const { default: EN } = await import(resolve(repo, 'src/i18n/en.js'));
const { GROUPS } = await import(resolve(repo, 'src/data/threats/groups.js'));
const { PHASES } = await import(resolve(repo, 'src/data/threats/phases.js'));
const { MAPPING_FRAMEWORKS } = await import(resolve(repo, 'src/data/threats/mappings.js'));
const { AI_ACT_LEGAL_INSTRUMENTS } = await import(
  resolve(repo, 'src/data/eu-ai-act/legal-status.js')
);

const SOURCE_NAME = 'riskfant-app';

/** Standards keys that describe editorial work in progress rather than a standard. */
const EDITORIAL_STANDARD_KEYS = new Set(['isoMappings', 'note']);

function publicStandards(standards = {}) {
  return Object.fromEntries(
    Object.entries(standards).filter(([key]) => !EDITORIAL_STANDARD_KEYS.has(key)),
  );
}

function publicIncident(incident) {
  const out = { what: { de: incident.what.de, en: incident.what.en } };
  for (const key of ['url', 'date']) {
    if (incident[key] !== undefined) out[key] = incident[key];
  }
  // The source also records whether a text was corrected while it was checked against its source.
  // Both states mean the same to a reader: the published text is confirmed.
  if (incident.verification) out.verification = 'confirmed';
  return out;
}

/**
 * Application dates of the original AI Act that the amending act replaced. The original dates stay
 * in the catalogue as history; `replacedBy` names the date that applies instead and for what
 * (Article 113, third paragraph, point (c), as amended).
 */
const REPLACED_APPLICATION_DATES = {
  'general-and-annex-iii': {
    id: 'annex-iii-high-risk',
    scope: {
      de: 'Kapitel III Abschnitte 1 bis 3, ausgenommen Art. 6 Abs. 5, für Hochrisiko-KI-Systeme nach Art. 6 Abs. 2 und Anhang III. Im Übrigen gilt das ursprüngliche Datum.',
      en: 'Chapter III, Sections 1 to 3, except Article 6(5), for high-risk AI systems under Article 6(2) and Annex III. For everything else the original date applies.',
    },
  },
  'annex-i-product-systems': {
    id: 'annex-i-product-systems',
    scope: {
      de: 'Kapitel III Abschnitte 1 bis 3, ausgenommen Art. 6 Abs. 5, für Hochrisiko-KI-Systeme nach Art. 6 Abs. 1 und Anhang I. Das ursprüngliche Datum gilt nicht mehr.',
      en: 'Chapter III, Sections 1 to 3, except Article 6(5), for high-risk AI systems under Article 6(1) and Annex I. The original date no longer applies.',
    },
  },
};

function publicInstruments({ current, omnibus }) {
  const [original, amending] = [current, omnibus].map((i) => JSON.parse(JSON.stringify(i)));
  for (const milestone of original.applicationSchedule) {
    const replaced = REPLACED_APPLICATION_DATES[milestone.id];
    if (!replaced) continue;
    const next = amending.applicationSchedule.find((entry) => entry.id === replaced.id);
    milestone.replacedBy = {
      instrument: amending.id,
      id: next.id,
      applicableFrom: next.applicableFrom,
      scope: replaced.scope,
    };
  }
  return [original, amending];
}

const missing = [];

function text(key, { optional = false } = {}) {
  const de = DE[key];
  const en = EN[key];
  if (typeof de === 'string' && de && typeof en === 'string' && en) return { de, en };
  if (!optional) missing.push(key);
  return undefined;
}

function sortedById(list) {
  return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.id.localeCompare(b.id));
}

const usedFrameworks = new Set();

function exportMitigation(m) {
  const out = {
    id: m.id,
    status: m.status === 'retired' ? 'retired' : 'active',
  };
  if (Array.isArray(m.successorIds) && m.successorIds.length) out.successors = [...m.successorIds];
  out.type = m.type;
  if (m.evidenceType) out.evidenceType = m.evidenceType;
  if (m.ownerRole) out.ownerRole = m.ownerRole;
  if (m.maturityLevel) out.maturityLevel = m.maturityLevel;
  out.label = text(m.labelKey);
  return out;
}

function exportThreat(t) {
  const out = {
    id: t.id,
    status: t.status === 'retired' ? 'retired' : 'active',
  };
  if (Array.isArray(t.successorThreatIds) && t.successorThreatIds.length) {
    out.successors = [...t.successorThreatIds];
  }
  out.phase = t.phaseId;
  out.group = t.groupId;
  out.riskType = t.riskType;
  if (t.lifecycle) out.lifecycle = structuredClone(t.lifecycle);
  if (t.cause) out.cause = structuredClone(t.cause);
  if (Array.isArray(t.systemContexts)) out.systemContexts = [...t.systemContexts];
  out.name = text(t.nameKey);
  out.summary = text(t.summaryKey);
  out.description = text(t.descriptionKey);
  out.impact = text(t.impactKey);
  const example = text(t.exampleKey, { optional: true });
  if (example) out.example = example;
  out.mitigations = (t.recommendedMitigations || []).map(exportMitigation);
  const refs = {};
  for (const [fw, ids] of Object.entries(t.mappings || {})) {
    if (!Array.isArray(ids) || !ids.length) continue;
    refs[fw] = [...ids];
    usedFrameworks.add(fw);
  }
  out.references = refs;
  const applicability = [];
  for (const [fw, list] of Object.entries(t.mappingApplicability || {})) {
    for (const a of list || []) {
      usedFrameworks.add(fw);
      const entry = {
        framework: fw,
        clause: a.clause,
        scope: a.scope,
        appliesWhen: { de: a.appliesWhen.de, en: a.appliesWhen.en },
      };
      if (a.legalBasis) entry.legalBasis = a.legalBasis;
      applicability.push(entry);
    }
  }
  if (applicability.length) out.legalApplicability = applicability;
  if (Array.isArray(t.relations) && t.relations.length) {
    out.relations = t.relations.map((r) => {
      const rel = { type: r.type, target: r.targetId };
      if (r.strength !== undefined) rel.strength = r.strength;
      if (r.mirroredFrom) rel.mirroredFrom = r.mirroredFrom;
      return rel;
    });
  }
  if (Array.isArray(t.incidentEvidence) && t.incidentEvidence.length) {
    out.incidents = t.incidentEvidence.map(publicIncident);
  }
  if (t.assessmentNoteKey) out.assessmentNote = text(t.assessmentNoteKey);
  if (t.harm) out.harm = structuredClone(t.harm);
  out.license = args.license;
  out.provenance = { source: SOURCE_NAME, sourceVersion: source.version, sourceId: t.id };
  return out;
}

function profileOption(axis, opt) {
  const out = {
    id: opt.id,
    label: text(`systemProfile.${axis}.${opt.id}`),
  };
  const desc = text(`systemProfile.${axis}.${opt.id}.desc`, { optional: true });
  if (desc) out.description = desc;
  if (Array.isArray(opt.implies) && opt.implies.length) out.implies = [...opt.implies];
  out.recommended = [...(opt.recommended || [])];
  if (Array.isArray(opt.notRelevant) && opt.notRelevant.length)
    out.notRelevant = [...opt.notRelevant];
  if (Array.isArray(opt.higherSeverity) && opt.higherSeverity.length) {
    out.higherSeverity = [...opt.higherSeverity];
  }
  return out;
}

const threats = source.threats.map(exportThreat);

const catalog = {
  $schema: '../schema/catalog.schema.json',
  format: 'riskfant-catalog',
  formatVersion: '1.0.0',
  catalog: {
    id: 'riskfant.threats',
    version: source.version,
    released: String(source.updatedAt).slice(0, 10),
    license: args.license,
    attribution: 'riskfant threat catalogue',
    source: {
      catalog: SOURCE_NAME,
      version: source.version,
      sha256: `sha256:${createHash('sha256').update(JSON.stringify(sourceContent)).digest('hex')}`,
      rulesVersion: rules.version,
    },
    standards: publicStandards(source.standards),
    legalStatus: {
      verifiedAt: [AI_ACT_LEGAL_INSTRUMENTS.current, AI_ACT_LEGAL_INSTRUMENTS.omnibus]
        .map((i) => i.verifiedAt)
        .sort()
        .at(-1),
      euAiAct: {
        ...(source.standards?.euAiAct ? { consolidatedVersion: source.standards.euAiAct } : {}),
        instruments: publicInstruments(AI_ACT_LEGAL_INSTRUMENTS),
      },
    },
  },
  languages: ['de', 'en'],
  scoring: {
    model: 'additive',
    formula: 'lto + vf + s',
    axes: [
      {
        key: 'lto',
        label: { de: 'Eintrittswahrscheinlichkeit', en: 'Likelihood to occur' },
        min: 0,
        max: 4,
        shared: false,
      },
      {
        key: 'vf',
        label: { de: 'Ausnutzbarkeit', en: 'Exploitability' },
        min: 0,
        max: 4,
        shared: false,
      },
      {
        key: 's',
        label: { de: 'Schutzbedarf', en: 'Protection need' },
        min: 0,
        max: 3,
        shared: true,
      },
    ],
    bands: [
      { id: 'low', max: 5, label: { de: 'Niedrig', en: 'Low' } },
      { id: 'medium', max: 8, label: { de: 'Mittel', en: 'Medium' } },
      { id: 'high', max: 10, label: { de: 'Hoch', en: 'High' } },
      { id: 'critical', max: 11, label: { de: 'Kritisch', en: 'Critical' } },
    ],
  },
  phases: sortedById(Object.values(PHASES)).map((p) => ({
    id: p.id,
    label: text(p.labelKey),
    order: p.order,
  })),
  groups: sortedById(Object.values(GROUPS)).map((g) => ({
    id: g.id,
    label: text(g.labelKey),
    order: g.order,
  })),
  frameworks: sortedById(Object.values(MAPPING_FRAMEWORKS))
    .filter((f) => usedFrameworks.has(f.id))
    .map((f) => {
      const out = { id: f.id, label: text(f.labelKey) };
      if (f.version) out.version = f.version;
      if (f.externalUrl) out.url = f.externalUrl;
      return out;
    }),
  profile: {
    rulesVersion: rules.version,
    axes: Object.fromEntries(
      ['arch', 'purpose', 'users', 'roles', 'phase'].map((axis) => [
        axis,
        (rules.axes[axis] || []).map((opt) => profileOption(axis, opt)),
      ]),
    ),
  },
  threats,
};

// Phase labels of the profile axis come from phase.* (planning, pilot …).
for (const opt of catalog.profile.axes.phase) {
  if (!opt.label) {
    const fallback = text(`phase.${opt.id}`);
    if (fallback) {
      opt.label = fallback;
      const idx = missing.indexOf(`systemProfile.phase.${opt.id}`);
      if (idx >= 0) missing.splice(idx, 1);
    }
  }
}

if (missing.length) {
  console.error(
    `export-catalog: ${missing.length} text key(s) missing in de/en:\n  ${missing.join('\n  ')}`,
  );
  process.exit(2);
}

const result = validateCatalog(catalog);
if (!result.valid) {
  console.error('export-catalog: exported catalogue violates the schema:');
  for (const e of result.errors.slice(0, 50)) console.error(`  ${e.path}: ${e.message}`);
  process.exit(2);
}

const serialized = `${JSON.stringify(catalog, null, 2)}\n`;
const outPath = resolve(args.out);

if (args.check) {
  const current = existsSync(outPath) ? readFileSync(outPath, 'utf8') : '';
  if (current !== serialized) {
    console.error(
      `export-catalog --check: ${relative(process.cwd(), outPath)} is out of date. Run: node open-core/scripts/export-catalog.mjs`,
    );
    process.exit(1);
  }
  console.log(
    `export-catalog --check: up to date (${catalog.catalog.version}, ${threats.length} entries)`,
  );
  process.exit(0);
}

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(outPath, serialized);
const sha = createHash('sha256').update(serialized).digest('hex');
console.log(
  `export-catalog: wrote ${relative(process.cwd(), outPath)} (${catalog.catalog.version}, ${threats.length} entries, sha256:${sha})`,
);
