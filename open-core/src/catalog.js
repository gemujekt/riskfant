/**
 * Catalogue access: loading, validation (schema + integrity rules) and queries.
 * Works on the open catalogue format only (schema/catalog.schema.json).
 */
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fsReason } from './messages.js';
import { compileSchema } from './schema.js';

const CATALOG_SCHEMA = JSON.parse(
  readFileSync(new URL('../schema/catalog.schema.json', import.meta.url), 'utf8'),
);
export const DEFAULT_CATALOG_PATH = new URL('../catalog/riskfant-catalog.json', import.meta.url);
export const PROFILE_AXES = Object.freeze(['arch', 'purpose', 'users', 'roles', 'phase']);
export const RECOMMENDATION_AXES = Object.freeze(['arch', 'purpose', 'users', 'roles']);

/** Risk levels from low to high, as named by policy.failOn and by the reports. */
const BAND_IDS = Object.freeze(['low', 'medium', 'high', 'critical']);

const validateShape = compileSchema(CATALOG_SCHEMA);

export function catalogSchema() {
  return CATALOG_SCHEMA;
}

/**
 * Validate a catalogue against the JSON Schema and the integrity rules that a
 * schema cannot express (risk levels in order, unique and stable identifiers,
 * references between entries, known groups, phases and frameworks).
 */
export function validateCatalog(catalog) {
  const shape = validateShape(catalog);
  if (!shape.valid) return shape;
  const errors = [];
  const err = (path, message) => errors.push({ path, message });
  // scoreBand takes the first level that fits, and thresholds name the levels by id.
  const { axes, bands } = catalog.scoring;
  if (bands.map((b) => b.id).join() !== BAND_IDS.join())
    err('/scoring/bands', `the levels must be ${BAND_IDS.join(', ')}, in this order`);
  bands.slice(0, -1).forEach((b, i) => {
    const next = bands[i + 1].max;
    if (b.max === null || (next !== null && next <= b.max))
      err(`/scoring/bands/${i}/max`, 'the limits must ascend; only the last one may be null');
  });
  const highest = axes.reduce((sum, axis) => sum + axis.max, 0);
  const { max: last } = bands.at(-1);
  if (last !== null && last < highest)
    err(`/scoring/bands/${bands.length - 1}/max`, `the highest score ${highest} has no level`);
  const threatIds = new Set();
  const mitigationIds = new Set();
  const groups = new Set(catalog.groups.map((g) => g.id));
  const phases = new Set(catalog.phases.map((p) => p.id));
  const frameworks = new Set(catalog.frameworks.map((f) => f.id));
  catalog.threats.forEach((t, i) => {
    const at = `/threats/${i}`;
    if (threatIds.has(t.id)) err(at, `duplicate threat id ${t.id}`);
    threatIds.add(t.id);
    if (!groups.has(t.group)) err(`${at}/group`, `unknown group ${t.group}`);
    if (!phases.has(t.phase)) err(`${at}/phase`, `unknown phase ${t.phase}`);
    if (t.status === 'retired' && !(t.successors || []).length) {
      err(at, `retired threat ${t.id} names no successor`);
    }
    t.mitigations.forEach((m, j) => {
      if (!m.id.startsWith(`${t.id}.mit.`))
        err(`${at}/mitigations/${j}`, `mitigation ${m.id} does not belong to ${t.id}`);
      if (mitigationIds.has(m.id)) err(`${at}/mitigations/${j}`, `duplicate mitigation id ${m.id}`);
      mitigationIds.add(m.id);
    });
    for (const fw of Object.keys(t.references)) {
      if (!frameworks.has(fw)) err(`${at}/references/${fw}`, `unknown framework ${fw}`);
    }
    (t.legalApplicability || []).forEach((a, j) => {
      if (!frameworks.has(a.framework))
        err(`${at}/legalApplicability/${j}`, `unknown framework ${a.framework}`);
    });
  });
  catalog.threats.forEach((t, i) => {
    (t.relations || []).forEach((r, j) => {
      if (!threatIds.has(r.target))
        err(`/threats/${i}/relations/${j}`, `unknown relation target ${r.target}`);
      if (r.target === t.id) err(`/threats/${i}/relations/${j}`, `relation to itself`);
    });
  });
  catalog.threats.forEach((t, i) => {
    for (const s of t.successors || [])
      if (!threatIds.has(s)) err(`/threats/${i}/successors`, `unknown successor ${s}`);
    t.mitigations.forEach((m, j) => {
      for (const s of m.successors || []) {
        if (!mitigationIds.has(s))
          err(`/threats/${i}/mitigations/${j}/successors`, `unknown successor ${s}`);
      }
    });
  });
  for (const axis of PROFILE_AXES) {
    const ids = new Set();
    catalog.profile.axes[axis].forEach((opt, i) => {
      const at = `/profile/axes/${axis}/${i}`;
      if (ids.has(opt.id)) err(at, `duplicate option ${opt.id}`);
      ids.add(opt.id);
      for (const key of ['recommended', 'notRelevant', 'higherSeverity']) {
        for (const id of opt[key] || [])
          if (!threatIds.has(id)) err(`${at}/${key}`, `unknown threat ${id}`);
      }
    });
    catalog.profile.axes[axis].forEach((opt, i) => {
      for (const imp of opt.implies || []) {
        if (!ids.has(imp)) err(`/profile/axes/${axis}/${i}/implies`, `unknown option ${imp}`);
      }
    });
  }
  return { valid: errors.length === 0, errors };
}

function readCatalogFile(path) {
  try {
    const raw = readFileSync(path);
    return raw;
  } catch (e) {
    throw new CatalogError(`cannot read catalogue ${path}: ${fsReason(e, 'en')}`, []);
  }
}

/** Load and validate a catalogue file. Throws with all findings when invalid. */
export function loadCatalog(path = DEFAULT_CATALOG_PATH) {
  const raw = readCatalogFile(path);
  let catalog;
  try {
    catalog = JSON.parse(raw.toString('utf8'));
  } catch (e) {
    throw new CatalogError(`catalogue is not valid JSON: ${e.message}`, []);
  }
  const result = validateCatalog(catalog);
  if (!result.valid)
    throw new CatalogError(
      'catalogue does not conform to the riskfant catalogue format',
      result.errors,
    );
  return withIndex(catalog, `sha256:${createHash('sha256').update(raw).digest('hex')}`);
}

export class CatalogError extends Error {
  constructor(message, errors) {
    super(message);
    this.name = 'CatalogError';
    this.errors = errors;
  }
}

function withIndex(catalog, sha256) {
  const threats = new Map(catalog.threats.map((t) => [t.id, t]));
  const mitigations = new Map();
  for (const t of catalog.threats)
    for (const m of t.mitigations) mitigations.set(m.id, { threat: t, mitigation: m });
  const options = Object.fromEntries(
    PROFILE_AXES.map((axis) => [axis, new Map(catalog.profile.axes[axis].map((o) => [o.id, o]))]),
  );
  return Object.freeze({ data: catalog, sha256, threats, mitigations, options });
}

export const pick = (text, lang) => (text ? (text[lang] ?? text.de) : undefined);

/** Short, language-resolved view of one threat. */
export function threatSummary(idx, threat, lang = 'de') {
  const group = idx.data.groups.find((g) => g.id === threat.group);
  return {
    id: threat.id,
    status: threat.status,
    name: pick(threat.name, lang),
    group: threat.group,
    groupName: pick(group?.label, lang),
    phase: threat.phase,
    summary: pick(threat.summary, lang),
    ...(threat.successors ? { successors: threat.successors } : {}),
  };
}

/** Full, language-resolved view of one threat. */
/**
 * Mitigations of a threat in the short form a proposal needs: id, type and label of every active
 * mitigation. Retired mitigations are left out; get_threat lists them with their successors.
 */
export function threatMitigations(threat, lang = 'de') {
  return threat.mitigations
    .filter((m) => m.status === 'active')
    .map((m) => ({ id: m.id, type: m.type, label: pick(m.label, lang) }));
}

export function threatDetail(idx, threat, lang = 'de') {
  return {
    ...threatSummary(idx, threat, lang),
    riskType: threat.riskType,
    description: pick(threat.description, lang),
    impact: pick(threat.impact, lang),
    ...(threat.example ? { example: pick(threat.example, lang) } : {}),
    mitigations: threat.mitigations.map((m) => ({
      id: m.id,
      status: m.status,
      type: m.type,
      label: pick(m.label, lang),
      ...(m.successors ? { successors: m.successors } : {}),
      ...(m.evidenceType ? { evidenceType: m.evidenceType } : {}),
      ...(m.ownerRole ? { ownerRole: m.ownerRole } : {}),
    })),
    references: threat.references,
    ...(threat.legalApplicability
      ? {
          legalApplicability: threat.legalApplicability.map((a) => ({
            framework: a.framework,
            clause: a.clause,
            scope: a.scope,
            appliesWhen: pick(a.appliesWhen, lang),
            ...(a.legalBasis ? { legalBasis: a.legalBasis } : {}),
          })),
        }
      : {}),
    ...(threat.relations ? { relations: threat.relations } : {}),
    ...(threat.incidents
      ? { incidents: threat.incidents.map((i) => ({ ...i, what: pick(i.what, lang) })) }
      : {}),
    ...(threat.assessmentNote ? { assessmentNote: pick(threat.assessmentNote, lang) } : {}),
    ...(threat.harm ? { harm: threat.harm } : {}),
    license: threat.license,
    provenance: threat.provenance,
  };
}

/**
 * Search the catalogue. Every filter is optional; the result order is the
 * catalogue order (deterministic).
 */
export function searchThreats(
  idx,
  { query, group, phase, framework, reference, includeRetired = false } = {},
) {
  const q = query ? String(query).toLowerCase() : '';
  return idx.data.threats.filter((t) => {
    if (!includeRetired && t.status !== 'active') return false;
    if (group && t.group !== group) return false;
    if (phase && t.phase !== phase) return false;
    if (framework && !Object.hasOwn(t.references, framework)) return false;
    if (reference) {
      const ids = framework ? t.references[framework] || [] : Object.values(t.references).flat();
      if (!ids.some((id) => id.toLowerCase().includes(String(reference).toLowerCase())))
        return false;
    }
    if (q) {
      const hay = [t.id, t.name.de, t.name.en, t.summary.de, t.summary.en].join('\n').toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

// ── Profile and recommendation ────────────────────────────────────────────────

const LEVEL_RANK = Object.freeze({ notRelevant: 0, optional: 1, recommended: 2 });

/** Keep known option IDs only, in catalogue order, without duplicates. */
export function normalizeProfile(idx, raw) {
  const profile = {};
  const unknown = [];
  for (const axis of PROFILE_AXES) {
    const wanted = Array.isArray(raw?.[axis]) ? raw[axis].map(String) : [];
    for (const id of wanted) if (!idx.options[axis].has(id)) unknown.push(`${axis}.${id}`);
    const set = new Set(wanted);
    profile[axis] = idx.data.profile.axes[axis].map((o) => o.id).filter((id) => set.has(id));
  }
  return { profile, unknown };
}

export function effectiveArch(idx, profile) {
  const out = new Set(profile.arch);
  for (const id of profile.arch)
    for (const imp of idx.options.arch.get(id)?.implies || []) out.add(imp);
  return idx.data.profile.axes.arch.map((o) => o.id).filter((id) => out.has(id));
}

/**
 * Recommendation of one threat for a profile. Same rule semantics as the
 * assessment application: with several architectures the strongest level wins
 * (recommended > optional > not relevant); purpose, users and roles raise a
 * threat to recommended; users can mark a higher possible severity; the phase
 * has no influence. Without an answer on the first four axes: level null.
 */
export function recommendationFor(idx, threatId, profile) {
  const answered = RECOMMENDATION_AXES.some((a) => profile[a].length > 0);
  if (!answered || !idx.threats.has(threatId))
    return { level: null, reasons: [], higherSeverity: false };
  const reasons = [];
  const arch = effectiveArch(idx, profile);
  let level = arch.length ? 'notRelevant' : 'optional';
  for (const id of arch) {
    const opt = idx.options.arch.get(id);
    const lv = (opt.recommended || []).includes(threatId)
      ? 'recommended'
      : (opt.notRelevant || []).includes(threatId)
        ? 'notRelevant'
        : 'optional';
    if (LEVEL_RANK[lv] > LEVEL_RANK[level]) level = lv;
    if (lv !== 'notRelevant') reasons.push({ axis: 'arch', option: id, level: lv });
  }
  for (const axis of ['purpose', 'users', 'roles']) {
    for (const id of profile[axis]) {
      if ((idx.options[axis].get(id)?.recommended || []).includes(threatId)) {
        level = 'recommended';
        reasons.push({ axis, option: id, level: 'recommended' });
      }
    }
  }
  const higherSeverity = profile.users.some((id) =>
    (idx.options.users.get(id)?.higherSeverity || []).includes(threatId),
  );
  return { level, reasons, higherSeverity };
}

/** Recommendation for all active threats, grouped by level. */
export function recommend(idx, rawProfile) {
  const { profile, unknown } = normalizeProfile(idx, rawProfile);
  const levels = { recommended: [], optional: [], notRelevant: [] };
  const details = {};
  for (const t of idx.data.threats) {
    if (t.status !== 'active') continue;
    const rec = recommendationFor(idx, t.id, profile);
    if (!rec.level) continue;
    levels[rec.level].push(t.id);
    details[t.id] = rec;
  }
  return {
    profile,
    unknown,
    answered: RECOMMENDATION_AXES.some((a) => profile[a].length > 0),
    levels,
    details,
  };
}

/** Score helpers of the additive model described in the catalogue. */
export function scoreBand(idx, score) {
  for (const band of idx.data.scoring.bands)
    if (band.max === null || score <= band.max) return band;
  return idx.data.scoring.bands.at(-1);
}

/**
 * What a reduction of the risk rests on: 'implemented', 'planned' or 'none'. Planned mitigations
 * count only once they are implemented; "open" is the state of a mitigation nobody has decided on.
 * @param {Record<string, string>} [mitigations] status per mitigation id
 */
export function mitigationBasis(mitigations) {
  const statuses = Object.values(mitigations || {});
  return ['implemented', 'planned'].find((status) => statuses.includes(status)) ?? 'none';
}

export function bandRank(idx, bandId) {
  return idx.data.scoring.bands.findIndex((b) => b.id === bandId);
}
