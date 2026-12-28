// Data layer of the KI-Risiko-Check. Reads store.doc (autosave blob) and evaluates it exclusively
// through the shared modules. No assessment rule is re-implemented here: panel/threat
// status, scores, bands, plausibility, guards and overdue all come from the shared modules.
import {
  isProfileMeasure,
  profileControl,
  profileControlIdOf,
} from '../../../data/threats/profile-control.js';
import { t, threats as TH, THREAT_CATALOG, refEvidence, getState } from '../../lib/rkf.js';
import { isDoraFinancialContext } from '../../../data/crosswalk/aiact-dora.js';
import {
  frameworkTagIdentifier,
  groupFrameworkTags,
} from '../../../components/threat-framework-tags.js';
import { referredMeasures } from '../../../oversight/copies.js';
import { store } from '../../lib/store.js';
import { getRiskModelId } from '../../../data/risk-model/index.js';
import * as EV from '../../../data/risk-model/evaluation.js';
import { RISKFANT_DEFAULT_RISK_MODEL } from '../../../data/risk-models/riskfant-default.js';
import { ISO_3X3_RISK_MODEL } from '../../../data/risk-models/iso-3x3.js';
import { RISKFANT_ADDITIVE_0_3_RISK_MODEL } from '../../../data/risk-models/riskfant-additive-0-3.js';
import { RISKFANT_ADDITIVE_DEMO_RISK_MODEL } from '../../../data/risk-models/riskfant-additive-demo.js';
import { riskModelStamp } from '../../../data/risk-model/fingerprint.js';
import { composeContentVersion } from '../../../data/content-version.js';
import {
  panelStatusLabel,
  panelStatusChipLabel,
  panelStatusText,
  blocksStep2Completion,
  resolvePanel,
  assessedScore,
  assessedBandId,
} from '../../../services/threat-assessment-status.js';
import {
  resolvePlannedMitigationDisplayText,
  resolveShippedPlannedControlId,
} from '../../../data/threats/planned-mitigation-display.js';
import { threatRelationRationale } from '../../../data/threats/relation-rationales.js';
import {
  buildRetiredThreatTakeover,
  retiredThreatRecords,
  storedThreatKeys,
} from '../../../data/threats/retired-threat-migration.js';
import * as MM from '../../../measures/measure-model.js';
import { countMeasures } from './measure-counts.js';
import { validateCatalog } from '../../../data/threats/catalog-validate.js';
import { markExternalReferenceEvidenceProvenance } from '../../../core/catalog-upload.js';
import { measureDisplayTitle } from '../../../measures/measure-display-title.js';
import * as NP from '../../../measures/netto-plausibility.js';
import { externalReferenceGroups } from './external-references.js';
import { referenceWords } from './reference-text.js';
import * as SP from '../../../threat-profiles/system-profile-model.js';
import {
  isShippedThreat,
  recommendationOfThreat,
} from '../../../threat-profiles/threat-recommendation.js';
import { SYSTEM_PROFILE_STATE_KEY } from '../../../core/system-profile-state.js';
import { lang, pick } from '../../lib/lang.js';
import { emptyText } from '../../lib/empty.js';
import { recordStep, revertEntries, revertItems, revertValue } from '../../lib/undo.js';
import { cutEnd } from '../../../utils/text-patterns.js';

export { EV, MM, NP, TH, t };

// ── Risk model (build default = riskfant-default; the interface may show the other 3 descriptors) ──
const RISK_MODELS = {
  'riskfant-default': RISKFANT_DEFAULT_RISK_MODEL,
  'iso-3x3': ISO_3X3_RISK_MODEL,
  'riskfant-additive-0-3': RISKFANT_ADDITIVE_0_3_RISK_MODEL,
  'riskfant-additive-demo': RISKFANT_ADDITIVE_DEMO_RISK_MODEL,
};
/** Read with every access: a report can be written in the other language. */
export const RISK_MODEL_LABELS = {
  get 'riskfant-default'() {
    return t('v2.risiko.riskModel.standard');
  },
  get 'iso-3x3'() {
    return t('v2.risiko.riskModel.matrix3x3');
  },
  get 'riskfant-additive-0-3'() {
    return t('v2.risiko.riskModel.compact');
  },
  get 'riskfant-additive-demo'() {
    return t('v2.risiko.riskModel.additiveDemo');
  },
};
/**
 * Score and band for hypothetical axis values (matrix cell preview, model picker preview).
 * Goes through the shared single result reader (services/threat-assessment-status.js) on a
 * synthetic entry, so previews follow exactly the same rules as real assessments.
 * Missing axes count as the lowest level, like an unrated cell preview.
 */
export function hypothetical(values, mdl = model()) {
  let entry = TH.blankEntry();
  for (const a of mdl.axes || []) {
    const v = values?.[a.key];
    entry = EV.withPanelAxisValue(
      entry,
      'inherent',
      a.key,
      v == null ? Number(a.levels?.[0]?.value ?? 0) : Number(v),
      mdl,
    );
  }
  const r = resolvePanel(entry, 'inherent', mdl);
  const bandId = assessedBandId(r);
  return {
    score: assessedScore(r),
    band: bandId ? (mdl.bands || []).find((b) => b.id === bandId) || r.band : null,
  };
}

export function model() {
  const id = modelCfg().modelId;
  return RISK_MODELS[id] || RISKFANT_DEFAULT_RISK_MODEL;
}
const modelCfg = () => store.ui('risiko.cfg', () => ({ modelId: planRiskModelId() }));
function planRiskModelId() {
  // The risk model the build injects (__RKF_RISK_MODEL__, installed by data/risk-model).
  return getRiskModelId() || 'riskfant-default';
}
export const modelStamp = () => riskModelStamp(model());

// ── Text helpers ───────────────────────────────────────────────────────────
const tx = (key, fb = '') => {
  if (!key) return fb;
  const v = t(key);
  return v && v !== key ? v : fb;
};
export const tt = (key, params, fb) => {
  const v = t(key, params || {});
  return v && v !== key ? v : (fb ?? key);
};
export const axisLabel = (a) => tx(a?.labelKey, pick(a?.label) || a?.key || '');
// No abbreviations as labels in the interface: the short form is the full axis name.
export const axisShort = (a) => axisLabel(a);
export const levelLabel = (l) => tx(l?.labelKey, pick(l?.label) || l?.fallback || String(l?.value));
export const bandLabel = (b) => (b ? tx(b.labelKey, pick(b.label) || b.fallback || b.id) : '');
export const bandClass = (b) =>
  ({ low: 'low', medium: 'medium', high: 'high', critical: 'critical' })[b?.id] || 'neutral';
export function axisTooltip(a) {
  const raw = a?.tooltipKey
    ? tx(a.tooltipKey, pick(a.tooltip) || '')
    : pick(a?.tooltip)
      ? pick(a.tooltip)
      : tx({ lto: 'lto.tooltip', vf: 'vf.tooltip', s: 'threat.protectionTooltip' }[a?.key], '');
  // Shared help texts carry abbreviations in brackets and dashes as punctuation; the interface shows neither.
  return String(raw || '')
    .replace(/(?:(?<!\s)\s+)?\((?:SB|EW|AN|LTO|VF|S)\)/g, '')
    .replace(
      /(?<!\s)\s+[\u2013\u2014]\s+([^\s\u2013\u2014](?:[^\u2013\u2014]*[^\s\u2013\u2014])?)\s+[\u2013\u2014]\s+/g,
      ', $1, ',
    )
    .replace(/(?<!\s)\s+[\u2013\u2014]\s+/g, ': ');
}
/** Formula with full axis names, for labels (abbreviations stay in compact matrix headers only). */
/** Level text without the axis code prefix (shared labels read „SB2 – Hoch / Vertraulich (2)“). */
// Level text without code prefix ("SB2 – ") and without the repeated value suffix (" (2)").
export const levelText = (l) => {
  const t = String(levelLabel(l));
  const m = t.match(/^\s*(?:[A-ZÄÖÜ]{1,4}\d*|\d+)\s*[-–:]\s*(\S.*|)$/);
  return cutEnd(m ? m[1] : t, /\(\d+\)\s*$/);
};
export const formulaLong = () => {
  const m = model();
  const sep = m.aggregation?.type === 'product' ? ' × ' : ' + ';
  return (m.axes || [])
    .filter((a) => a.scoring !== false)
    .map((a) => axisLabel(a))
    .join(sep);
};
export const formulaLabel = () =>
  EV.scoreFormulaLabel(
    model(),
    lang(),
    model().aggregation?.type === 'product' ? { long: true } : {},
  );
/** Change from inherent to residual risk in words (no delta symbol as label). */
export const deltaText = (d) =>
  d < 0
    ? t('v2.risiko.delta.reduced', { n: Math.abs(d) })
    : d > 0
      ? t('v2.risiko.delta.increased', { n: d })
      : t('v2.risiko.delta.unchanged');
export const statusLabel = (s) => panelStatusLabel(s, t);
export const statusChip = (s) => panelStatusChipLabel(s, t);
export const statusText = (panel, s) => panelStatusText(panel, s, t);
export const phaseText = (id) => TH.phaseLabel(id, t);
export const groupText = (id) => TH.groupLabel(id, t);
/** True when the group label already names the phase ("Lieferkette und Herkunft" in "Lieferkette"). */
export const groupNamesPhase = (th) => {
  if (!th.groupId) return false;
  const g = String(groupText(th.groupId) || '').toLowerCase();
  const p = String(phaseText(th.phaseId) || '').toLowerCase();
  return Boolean(p) && g.startsWith(p);
};
/** Phase and group in one line without repeating the phase. */
export const phaseGroupText = (th) =>
  !groupText(th.groupId)
    ? phaseText(th.phaseId)
    : groupNamesPhase(th)
      ? groupText(th.groupId)
      : `${phaseText(th.phaseId)}, ${groupText(th.groupId)}`;
export const typeText = (rt) =>
  rt === 'org' || rt === 'organizational'
    ? tx('threat.riskType.organisational', 'Organisatorisch')
    : rt === 'both'
      ? tx('threat.custom.techOrg', 'Technisch & Organisatorisch')
      : tx('threat.riskType.technical', 'Technisch');

// ── Catalog (base + custom) ────────────────────────────────────────────────
// The base catalog follows the open assessment: an imported catalog (threatCatalog, or the older document
// field baseCatalog) is validated like the shared restore validates it and keeps its external provenance
// marker; without one the shipped catalog applies. Exports install the same catalog (app-state bridge).
let baseCache = null;
let baseSource = null;
let baseLang = '';
let docRaw;
let docCatalog = null;
// Catalogue schema 3.1: threats merged into a successor stay in catalog.json (status retired) so stored
// details keep their meaning. The runtime view (catalogRuntimeView, the same view the shared runtime
// installs) moves them to `retiredThreats` and merged mitigations to `retiredMitigations`: lists, counts,
// matrices and progress only ever see active threats; merged ones are reached through retiredThreats()
// below.
let shippedView = null;
const shippedCatalog = () => (shippedView ??= TH.catalogRuntimeView(THREAT_CATALOG));
export function activeBaseCatalog() {
  // A catalog imported for this session applies before the document's catalog.
  const raw = store.get('threatCatalog') || store.get('baseCatalog') || null;
  // Without an own catalog the shipped one applies, never the catalog the shared runtime still holds
  // from the last export: that may belong to another assessment.
  if (!raw) return shippedCatalog();
  if (raw !== docRaw) {
    docRaw = raw;
    const v = validateCatalog(raw, { strict: false });
    docCatalog = v.ok
      ? TH.catalogRuntimeView(markExternalReferenceEvidenceProvenance(v.value))
      : null;
  }
  return docCatalog || shippedCatalog();
}
/** The shipped catalogue, whatever the open assessment uses. */
export const shippedBaseCatalog = () => shippedCatalog();
/**
 * Install the catalog of the open assessment in the shared runtime. Project file, comparison and
 * proposal checks resolve threat IDs there; an own threat would otherwise be unknown to them.
 */
export function syncRuntimeCatalog() {
  const catalog = activeBaseCatalog();
  if (catalog === shippedCatalog()) TH.resetCatalog();
  else TH.setCatalog(catalog);
}
const mitigationView = (m) => ({
  id: m.id,
  labelKey: m.labelKey,
  label: tx(m.labelKey, m.label || m.id),
  successorIds: Array.isArray(m.successorIds) ? m.successorIds : [],
});
function catalogThreat(th, retired = false) {
  return {
    key: String(th.number),
    number: th.number,
    id: th.id,
    custom: false,
    retired,
    successorIds: retired ? TH.threatSuccessorIds(th) : [],
    raw: th,
    name: tx(th.nameKey, th.name || th.id),
    summary: tx(th.summaryKey, ''),
    description: tx(th.descriptionKey, tx(th.descKey, th.description === th.summary ? '' : th.description || '')),
    impact: tx(th.impactKey, ''),
    example: tx(th.exampleKey, ''),
    // How to assess this threat against related ones (schema 3.1 assessmentNoteKey); '' without one.
    assessmentNote: tx(th.assessmentNoteKey, ''),
    phaseId: TH.normalizePhaseId(th.phaseId) || 'production',
    riskType: th.riskType,
    groupId: th.groupId || '',
    mappings: th.mappings || {},
    applicability: th.mappingApplicability || {},
    mitigations: (th.recommendedMitigations || [])
      .filter((m) => String(m?.status || '') !== 'retired')
      .map(mitigationView),
    retiredMitigations: (th.retiredMitigations || []).map(mitigationView),
  };
}
let retiredCache = null;
function baseThreats() {
  const cat = activeBaseCatalog();
  if (baseCache && baseSource === cat && baseLang === lang()) return baseCache;
  baseSource = cat;
  baseLang = lang();
  relationCache = new Map();
  baseCache = (cat?.threats || shippedCatalog().threats)
    .filter((th) => !TH.isRetiredThreat(th))
    .map((th) => catalogThreat(th));
  retiredCache = TH.listRetiredThreatsOf(cat).map((th) => catalogThreat(th, true));
  return baseCache;
}
/** Threats of the catalogue that were merged into a successor (never part of the work set). */
export function retiredThreats() {
  baseThreats();
  return retiredCache || [];
}
export const retiredByKey = (k) => retiredThreats().find((x) => x.key === String(k)) || null;
/** Active successor of a merged threat (first successor that is part of the active catalogue). */
export function successorOf(th) {
  if (!th?.retired) return null;
  for (const id of th.successorIds || []) {
    const s = baseThreats().find((x) => x.id === id);
    if (s) return s;
  }
  return null;
}
/** Active threat or, for a stored reference to a merged one, that merged threat (links never break). */
export const threatOrMerged = (k) => threatByKey(k) || retiredByKey(k);
/** Number of the threat that opens for a row: a merged threat opens its successor (with the notice). */
export const openNo = (th) => (th?.retired ? (successorOf(th)?.number ?? th.number) : th?.number);

// Relations between active threats: stored and reverse readings on equal terms, with the label and the
// rationale in the interface language; sorted by strength, then type, then direction and number.
const RELATION_TYPE_ORDER = [
  'specializes',
  'split-from',
  'enables',
  'overlaps',
  'shares-mitigation',
  'see-also',
];
const relationRank = (type) => {
  const i = RELATION_TYPE_ORDER.indexOf(type);
  return i < 0 ? RELATION_TYPE_ORDER.length : i;
};
const hasShippedName = (th) => {
  if (activeBaseCatalog() === shippedCatalog()) return true;
  const shipped = shippedCatalog().threats.find((x) => x.id === th.id);
  return !!shipped && tx(shipped.nameKey, shipped.name || shipped.id) === th.name;
};
/**
 * Reason of a relation in the interface language, '' without one. The reasons are written for the
 * threats of the shipped catalogue under their names: another threat with the same identifier gets
 * none, and neither does a renamed one, which would stand next to a sentence about another name.
 */
export const relationRationale = (edge, ...threats) =>
  threats.some((th) => isOtherThreatThanShipped(th) || !hasShippedName(th))
    ? ''
    : threatRelationRationale(edge, lang());
let relationCache = new Map();
export function threatRelations(th) {
  if (!th || th.custom || th.retired || !th.id) return [];
  baseThreats();
  if (relationCache.has(th.key)) return relationCache.get(th.key);
  const byId = new Map(baseThreats().map((x) => [x.id, x]));
  let rows = [];
  try {
    rows = TH.listThreatRelationsForDisplay(activeBaseCatalog(), th.id);
  } catch (e) {
    console.warn('[relations]', e);
  }
  const out = rows
    .map((row) => ({ ...row, target: byId.get(row.targetId) }))
    .filter((row) => row.target)
    .map((row) => ({
      type: row.type,
      direction: row.direction,
      strength: row.strength ?? 0,
      target: row.target,
      label: tx(row.labelKey, ''),
      rationale: relationRationale(row.storedEdge, th, row.target),
    }))
    .filter((row) => row.label)
    .sort(
      (a, b) =>
        b.strength - a.strength ||
        relationRank(a.type) - relationRank(b.type) ||
        (a.direction === 'incoming') - (b.direction === 'incoming') ||
        a.target.number - b.target.number,
    );
  relationCache.set(th.key, out);
  return out;
}
export function customThreats() {
  return (store.get('customThreats', []) || []).map((c) => ({
    key: String(c.number || c.id),
    number: Number(c.number || c.id),
    id: `#${c.number || c.id}`,
    custom: true,
    raw: c,
    name: c.name || '',
    summary: '',
    description: c.desc || c.description || tx('threat.custom.defaultDesc', ''),
    impact: '',
    example: '',
    phaseId: TH.normalizePhaseId(c.phaseId || c.phase) || 'production',
    riskType: c.type || c.riskType || 'tech',
    groupId: '',
    mappings: c.mappings || {
      owasp: c.owasp && c.owasp !== 'N/A' ? [c.owasp] : [],
      mitre: c.mitre && c.mitre !== 'N/A' ? [c.mitre] : [],
    },
    applicability: {},
    // The same text entered twice is one measure.
    mitigations: [...new Set((c.mit || []).map((m) => String(m).trim()).filter(Boolean))].map(
      (label, i) => ({ id: `custom-${c.id}-${i}`, label }),
    ),
  }));
}
export const allThreats = () => [...baseThreats(), ...customThreats()];
export const threatByKey = (k) => allThreats().find((x) => x.key === String(k));
export const baseCount = () => baseThreats().length;

// ── Profile (Bedrohungsauswahl) ─────────────────────────────────────────────
// Guided system profile (project.systemProfile, rules in threat-profiles/system-profile-model.js).
// The profile only recommends: every threat stays in the assessment, in every count and in every
// export. The "show" filter of the threat list changes the view, never the work set.
export { SP };
/** The guided profile (threat selection by system profile) is always available. */
export const profileFeature = () => true;

const storedProfileOf = (doc) =>
  SP.normalizeSystemProfile(doc?.project?.[SYSTEM_PROFILE_STATE_KEY]);
/** Stored profile of the open assessment, or null. */
export function systemProfile(doc = store.doc) {
  return storedProfileOf(doc);
}

/** Option label of one profile answer. */
export const profileOptionLabel = (axis, id) => tt(`systemProfile.${axis}.${id}`, {}, id);
/** All answers of the recommendation questions as labels, in question order. */
export function profileLabels(profile) {
  if (!profile) return [];
  return SP.RECOMMENDATION_AXES.flatMap((axis) =>
    (profile[axis] || []).map((id) => profileOptionLabel(axis, id)),
  );
}

/**
 * Recommendation state of the open assessment. The threats of the shipped catalogue get a level;
 * custom, retired and other threats of an own catalogue have none and stay visible in every view.
 */
export function profileState() {
  const profile = profileFeature() ? systemProfile() : null;
  const hasProfile = Boolean(profile && SP.hasProfileSelection(profile));
  const all = allThreats();
  const recs = new Map();
  const counts = { recommended: 0, optional: 0, notRelevant: 0, higherSeverity: 0, none: 0 };
  for (const th of all) {
    const rec = hasProfile && !th.custom ? recommendationOfThreat(th.raw, profile) : null;
    if (rec) {
      recs.set(th.key, rec);
      counts[rec.level] += 1;
      if (rec.higherSeverity) counts.higherSeverity += 1;
    } else counts.none += 1;
  }
  return {
    profile,
    hasProfile,
    answered: profile ? SP.answeredCount(profile) : 0,
    labels: profileLabels(profile),
    recs,
    counts,
    total: all.length,
    // Nothing is ever taken out of the work set (the fields stay for consumers that read them).
    applied: false,
    hid: new Set(),
  };
}

/** Recommendation of one threat ({level, reasons, higherSeverity}) or null without one. */
export const recommendationOf = (th, ps = profileState()) => ps.recs.get(th.key) || null;

/** Decision of one threat: custom | visible (no recommendation) | recommended | optional | notRelevant */
export function decisionOf(th, ps = profileState()) {
  if (th.custom) return { decision: 'custom', manual: false, rec: null };
  const rec = recommendationOf(th, ps);
  return { decision: rec?.level || 'visible', manual: false, rec };
}

const REASON_AXIS_KEY = {
  arch: 'systemProfile.s.arch',
  purpose: 'systemProfile.s.purpose',
  users: 'systemProfile.s.users',
  roles: 'systemProfile.s.roles',
};
/** One reason in words: "Architektur: Wissensbasierter Assistent". */
export const reasonText = (r) =>
  `${tt(REASON_AXIS_KEY[r.axis], {}, r.axis)}: ${profileOptionLabel(r.axis, r.option)}`;

/** Plain-language recommendation of a threat (empty without a recommendation). */
export function decisionText(th, ps = profileState(), { reasons = true } = {}) {
  const rec = recommendationOf(th, ps);
  if (!rec) return '';
  const raising = [
    ...new Set(
      rec.reasons
        .filter((r) => r.level === 'recommended')
        .map((r) => profileOptionLabel(r.axis, r.option)),
    ),
  ];
  const noArch = !(ps.profile?.arch || []).length;
  const text =
    rec.level === 'recommended'
      ? reasons
        ? t('v2.sp.decision.recommended', { reasons: raising.join(', ') })
        : t('v2.sp.decision.recommendedPlain')
      : rec.level === 'optional'
        ? noArch
          ? t('v2.sp.decision.optionalNoArch')
          : t('v2.sp.decision.optional')
        : t('v2.sp.decision.notRelevant');
  return rec.higherSeverity && reasons ? `${text} ${t('v2.sp.decision.higherSeverity')}` : text;
}

/** View filter of the threat list ("show"): all | recommended | relevant (recommended and optional). */
export const SHOW_FILTERS = Object.freeze(['all', 'recommended', 'relevant']);
export function matchesShow(th, show, ps = profileState()) {
  if (!ps.hasProfile || show === 'all') return true;
  const rec = recommendationOf(th, ps);
  // Threats without a recommendation (custom, retired) always stay visible.
  if (!rec) return true;
  return show === 'recommended' ? rec.level === 'recommended' : rec.level !== 'notRelevant';
}

/** Work set of the assessment: always the full catalog plus custom threats (the profile never hides). */
export function activeThreats() {
  return allThreats();
}

// ── Entries ────────────────────────────────────────────────────────────────
export const entryOf = (key) =>
  TH.normalizeEntry(TH.readThreatEntry(store.get('assessments', {}) || {}, key) || TH.blankEntry());
/** Change entries of the assessments; returns the undo. */
export function updateAssessments(fn) {
  const done = recordStep({ assessments: revertEntries });
  store.update('assessments', (a) => {
    a = a || {};
    fn(a);
    return a;
  });
  return done();
}
export const setEntry = (key, fn) =>
  updateAssessments((a) => {
    const cur = TH.normalizeEntry(TH.readThreatEntry(a, key) || TH.blankEntry());
    a[String(key)] = fn(cur);
  });
export const snapshot = (path) => JSON.parse(JSON.stringify(store.get(path) ?? null));

/** Full evaluated view of one threat (shared resolvers only). */
export function evalThreat(th, register = measures()) {
  const entry = entryOf(th.key);
  const m = model();
  const r = EV.resolveThreatAssessment(entry, m);
  const planned = TH.readPlannedItems(entry);
  const linked = NP.linkedMeasuresForThreat(register, th.number);
  const findings = NP.detectNettoPlausibilityFindings(
    [
      {
        threatId: th.number,
        inherentStatus: r.inherent.status,
        residualStatus: r.residual.status,
        inherentScore: r.inherent.score,
        residualScore: r.residual.score,
        plannedItems: planned,
      },
    ],
    register,
  );
  return {
    th,
    number: th.number,
    entry,
    r,
    relevant: r.relevant,
    status: r.status,
    inherent: r.inherent,
    residual: r.residual,
    planned,
    linked,
    // The rule of the reports and of the release: implemented | planned | none.
    basis: NP.classifyMeasureBasis(planned, linked),
    plausibility: findings.find((f) => f.type === 'netto_reduced_without_measure') || null,
    plannedOnly: findings.find((f) => f.type === 'netto_reduced_only_planned') || null,
    verifiedNoEffect:
      findings.find((f) => f.type === 'measure_verified_without_netto_effect') || null,
    blocks: blocksStep2Completion(r),
    delta:
      r.relevant === true &&
      r.inherent.status === 'assessed' &&
      r.residual.status === 'assessed'
        ? r.residual.score - r.inherent.score
        : null,
  };
}
export const evalAll = (list = activeThreats()) => {
  const ms = measures();
  return list.map((th) => evalThreat(th, ms));
};

/** Work queue counters. */
export function workQueue(evs) {
  return {
    missing: evs.filter((e) => e.relevant === null),
    inherentOpen: evs.filter((e) => e.relevant === true && e.inherent.status !== 'assessed'),
    residualOpen: evs.filter((e) => e.relevant === true && e.residual.status !== 'assessed'),
    blocking: evs.filter((e) => e.blocks),
    // Everything between here and a complete assessment, the rule of the next step and of the release:
    // no decision on relevance, or a relevant threat without a rating of both risks.
    open: evs.filter(
      (e) =>
        e.relevant === null ||
        (e.relevant === true &&
          (e.inherent.status !== 'assessed' || e.residual.status !== 'assessed')),
    ),
  };
}
export function progress(evs) {
  const total = evs.length;
  const decided = evs.filter((e) => e.relevant !== null).length;
  const phases = TH.listPhases().map((p) => {
    const l = evs.filter((e) => e.th.phaseId === p.id);
    return {
      id: p.id,
      label: phaseText(p.id),
      total: l.length,
      reviewed: l.filter((e) => e.relevant !== null).length,
    };
  });
  return { total, decided, pct: total ? Math.round((decided / total) * 100) : 0, phases };
}

// Pills
export function pillFor(e, panel) {
  const p = e[panel];
  if (e.relevant === false)
    return {
      cls: 'neutral',
      text: tx('risk.notRelevant', 'Nicht relevant'),
      title: t('v2.risiko.pill.notRelevantTitle'),
    };
  if (e.relevant === null)
    return {
      cls: 'none',
      text: t('v2.risiko.pill.relevanceOpen'),
      title: t('v2.risiko.pill.relevanceOpenTitle'),
    };
  if (p.status === 'assessed')
    return {
      cls: bandClass(p.band),
      text: `${bandLabel(p.band)} (${p.score})`,
      title: t(
        panel === 'inherent' ? 'v2.risiko.pill.inherentTitle' : 'v2.risiko.pill.residualTitle',
        { band: bandLabel(p.band), score: p.score },
      ),
    };
  return {
    cls: 'none',
    text: statusChip(p.status),
    title: statusText(panel, p.status),
  };
}

// ── References (shared evidence resolver) ──────────────────────────────────
export function referenceRows(th) {
  if (th.custom) return [];
  return refEvidence
    .listThreatReferenceEvidence({ ...th.raw }, { language: lang() })
    .filter((r) => r.evidence);
}
/** References an imported catalogue brings itself: never reviewed, shown as such. */
export function externalReferences(th) {
  if (th.custom || activeBaseCatalog() === shippedCatalog()) return [];
  return externalReferenceGroups(
    refEvidence.listThreatReferenceEvidence({ ...th.raw }, { language: lang() }),
  );
}
// Same tag rules as the shared threat-framework-tags.js: detailOnly frameworks (IASR, ENISA) only in the
// table, DORA only with a financial-sector context, groupByPublication frameworks one chip per publication.
export function doraFinancialContext() {
  try {
    return isDoraFinancialContext(getState('aiact') || {});
  } catch {
    return false;
  }
}
export function frameworkChips(rows, options = {}) {
  const financialContext =
    typeof options.financialContext === 'boolean'
      ? options.financialContext
      : doraFinancialContext();
  return groupFrameworkTags(rows, { frameworks: TH.listFrameworks(), financialContext }).map(
    (g) => ({
      fw: g.framework.id,
      label: g.publicationLabel || TH.frameworkLabel(g.framework.id, t),
      ids: g.rows.map((r) => frameworkTagIdentifier(r.evidence)),
    }),
  );
}
export function fmtRefDate(v) {
  const s = String(v || '').trim();
  if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[3]}.${m[2]}.${m[1]}`;
  m = s.match(/^(\d{4})-(\d{2})$/);
  if (m) return `${m[2]}.${m[1]}`;
  return s;
}

// ── Measures (register) ─────────────────────────────────────────────────────
export const measures = () =>
  (store.get('measures.items', []) || []).map((m) => MM.normalizeMeasure(m) || m);
/** Displayed title: catalog measures in the interface language while unchanged. */
export const titleOf = (m) => measureDisplayTitle(m, lang());
/**
 * Whether a measure carries the given title, stored or displayed: a catalog measure created in
 * the other language matches its title in the interface language as well.
 */
export const hasTitle = (m, text) => {
  const want = String(text ?? '')
    .trim()
    .toLowerCase();
  return [m?.title, titleOf(m)].some(
    (v) =>
      String(v ?? '')
        .trim()
        .toLowerCase() === want,
  );
};
export const isTerminal = (m) => MM.MEASURE_TERMINAL_STATUSES.includes(m.status);
export const nowMs = () => Date.now();
/** Overdue rule of the shared measure model (MM.isOverdue), used for exports and as the input of the display rules. */
export const releaseOverdue = (m) => MM.isOverdue(m, nowMs());
/** Display rule of the overdue state: identical to releaseOverdue. An implemented measure past its date
 *  is additionally flagged by verificationDue ("Wirksamkeitsprüfung fällig"). */
export const displayOverdue = (m) => releaseOverdue(m);
/** An implemented measure („Umgesetzt“) past its due date reads as „Wirksamkeitsprüfung fällig“. */
export const verificationDue = (m) => m.status === 'implemented' && releaseOverdue(m);
/** "Open" everywhere = not completed (status not verified/rejected/risk_accepted), like the chip „{m} offen“. */
export const isOpen = (m) => !isTerminal(m);
/** Binding wording: "offen" only for measures not yet implemented. Implemented ones wait for the
 *  effectiveness review ("Wirksamkeit offen"), they are never counted as "offen". */
export const isPending = (m) => !isTerminal(m) && m.status !== 'implemented';
export const isImplemented = (m) => m.status === 'implemented';
/** Figures of the register (one counting rule, measure-counts.js). */
export const measureFigures = () => countMeasures(measures(), nowMs());
/** The open measure whose date passed first, null when none is overdue. */
export const oldestOverdue = () =>
  measures()
    .filter((m) => countMeasures([m], nowMs()).openOverdue)
    .sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate)))[0] || null;
export const statusName = (s) => tx('measures.status.' + s, s);
export const prioName = (p) => (p ? tx('measures.priority.' + p, p) : emptyText('priority'));
export function originOf(m) {
  if (isProfileMeasure(m)) return 'profile';
  if (m.origin?.type === 'manual') return 'manual';
  const link = (m.links || [])[0];
  if (link?.type === 'threat') return 'threat';
  if (link?.type === 'euAiActObligation') return 'euAiAct';
  if (link?.type === 'gdprCheckpoint') return 'gdpr';
  return MM.MEASURE_ORIGIN_TYPES.includes(m.origin?.type) ? m.origin.type : 'manual';
}
export const originName = (o) => tx('measures.origin.' + o, o);
export function writeMeasures(fn) {
  const done = recordStep({ 'measures.items': revertItems });
  store.update('measures', (ms) => {
    ms = ms || { schemaVersion: 1, items: [], idCounter: 0 };
    ms.items = ms.items || [];
    fn(ms);
    return ms;
  });
  return done();
}
export function newMeasureId(ms) {
  // An id that decisions or evidence refer to is never given to another measure.
  const used = new Set([
    ...(ms.items || []).map((m) => m.id),
    ...referredMeasures(store.get('oversight')),
  ]);
  let n = Number(ms.idCounter || 0) + 1;
  while (used.has(`MSR-${String(n).padStart(3, '0')}`)) n += 1;
  ms.idCounter = n;
  return `MSR-${String(n).padStart(3, '0')}`;
}
export function governanceOwner() {
  const g = store.doc.project?.governance?.ownership?.riskOwner;
  if (g?.name) return { name: g.name, role: 'riskOwner' };
  return null;
}
/** Create a register measure (shared rule: status always 'open', history 'created'). */
export function createMeasure(
  ms,
  { title, description = '', origin = { type: 'manual' }, links = [], owner, dueDate, priority },
) {
  const now = new Date().toISOString();
  const m = MM.normalizeMeasure({
    id: newMeasureId(ms),
    title,
    description,
    origin,
    links,
    owner: owner || governanceOwner() || undefined,
    dueDate,
    priority,
    status: 'open',
    systemId: store.doc.project?.appId || store.doc.system?.appId || undefined,
    comments: [],
    history: [{ at: now, type: 'created', actor: 'Sie' }],
    createdAt: now,
    updatedAt: now,
    createdBy: 'Sie',
  });
  ms.items.push(m);
  return m;
}
/** Apply a status transition with the shared guards; returns the list of guard codes (empty = ok). */
export function transition(ms, id, to, input = {}) {
  const m = ms.items.find((x) => x.id === id);
  if (!m) return ['not_found'];
  if (!MM.canTransition(m.status, to)) return ['transition_not_allowed'];
  const v = MM.transitionGuards(to, m, input);
  if (v.length) return v;
  const now = new Date().toISOString();
  if (input.owner) m.owner = input.owner;
  if (input.dueDate) m.dueDate = input.dueDate;
  if (input.verification) m.verification = input.verification;
  if (input.riskAcceptance) m.riskAcceptance = input.riskAcceptance;
  m.history = [
    ...(m.history || []),
    {
      at: now,
      type:
        MM.MEASURE_TERMINAL_STATUSES.includes(m.status) && to === 'open'
          ? 'reopened'
          : 'transition',
      from: m.status,
      to,
      actor: 'Sie',
      note: input.note || undefined,
    },
  ];
  m.status = to;
  m.updatedAt = now;
  return [];
}
export function linkedForThreat(number) {
  return NP.linkedMeasuresForThreat(measures(), number).sort(
    (a, b) =>
      Number(isTerminal(a)) - Number(isTerminal(b)) || a.title.localeCompare(b.title, lang()),
  );
}
const profileRuntime = () => globalThis.__rkfCustomizationRuntime || null;
/** Name and version of the portfolio profile assigned to the open assessment, null without one. */
export function assignedProfile() {
  const profile = profileRuntime()?.getProfileSnapshot?.();
  if (!profile) return null;
  const name = profile.displayName || {};
  return {
    name: name[lang()] || name.de || name.en || profile.profileId,
    version: profile.profileVersion || '',
  };
}
/** Measures of the assigned profile for a catalogue threat, in the shape of a catalogue measure. */
export function profileMeasures(th) {
  if (!th || th.custom) return [];
  return (profileRuntime()?.listForThreat?.(th.id) || [])
    .map((control) => profileControl(control.id, lang()))
    .filter(Boolean)
    .map((info) => ({
      id: info.id,
      label: info.title,
      titles: ['de', 'en'].map((l) => profileControl(info.id, l).title),
      info,
    }));
}
/** Whether the open assessment has another threat under this number than the shipped catalogue. */
export const isOtherThreatThanShipped = (th) =>
  activeBaseCatalog() !== shippedCatalog() && !isShippedThreat(th.raw);
/**
 * What a catalogue threat is relevant for: privacy | safety | security. The lists belong to the shipped
 * threats; they say nothing about another threat that an own catalogue has under the same number.
 */
export const relevanceFlags = (th) =>
  th.custom || isOtherThreatThanShipped(th)
    ? []
    : [
        ['privacy', TH.PRIVACY_RELEVANT_THREAT_IDS],
        ['safety', TH.SAFETY_RELEVANT_THREAT_IDS],
        ['security', TH.SECURITY_RELEVANT_THREAT_IDS],
      ].flatMap(([flag, ids]) => ((ids || []).includes(th.id) ? [flag] : []));
const referenceTexts = new WeakMap();
/** Frameworks and references of a threat as stored and as shown, for every search. */
export function referenceText(th) {
  if (!th) return '';
  if (!referenceTexts.has(th))
    referenceTexts.set(th, referenceWords(th.mappings, (id) => TH.frameworkLabel(id, t)).join(' \u0001 '));
  return referenceTexts.get(th);
}
const GUIDANCE_OF_AXIS = {
  lto: 'risk.likelihood',
  likelihood: 'risk.likelihood',
  vf: 'risk.exploitability',
  impact: 'risk.impact',
  s: 'risk.protectionNeed',
};
/** Note of the assigned profile on a factor (axis key) or on 'inherent' / 'residual', null without one. */
export const profileNoteFor = (key) =>
  profileRuntime()?.getGuidanceContent?.(GUIDANCE_OF_AXIS[key] || `risk.${key}`, lang()) || null;

/** A threat as the shared rules for planned measures read it (export/planned-measure-state.js). */
export const sharedThreat = (th) => (th.custom ? th : th.raw);
export function plannedDisplay(th, item) {
  return th.custom
    ? item.text
    : resolvePlannedMitigationDisplayText(th.raw, item, { language: lang(), runtime: null });
}
/**
 * Stable catalogue mitigation of a planned recommendation: its control ID, else the current label (active
 * language, DE, EN) through the identity resolver. '' for own measures.
 */
export function plannedControlId(th, item) {
  if (!item || th?.custom) return '';
  if (item.source !== 'recommended') return profileControlIdOf(item);
  try {
    return resolveShippedPlannedControlId(th.raw, item) || String(item.controlId || '');
  } catch {
    return String(item.controlId || '');
  }
}

// ── Merged threats with stored details (catalogue schema 3.1) ──────────────
// A stored assessment may still hold details on a threat that the catalogue merged into a successor.
// The details stay stored, readable and exported unchanged; the successor shows a notice and offers a
// user-guided takeover (only while it has no details of its own) or the removal. Both can be undone.
/** Display number of a threat in the interface ("#7"). */
export const threatNo = (th) => `#${th.number}`;
export function mergedRecords() {
  const slice = store.get('assessments', {}) || {};
  let records = [];
  try {
    records = retiredThreatRecords(slice, activeBaseCatalog());
  } catch (e) {
    console.warn('[merged threats]', e);
  }
  return records.map((r) => {
    const th = retiredByKey(r.threat.number) || catalogThreat(r.threat, true);
    const successor = successorOf(th);
    const own = successor
      ? TH.readThreatEntry(slice, successor.id) || TH.readThreatEntry(slice, successor.number)
      : null;
    return {
      th,
      entry: TH.normalizeEntry(r.entry),
      successor,
      conflict: Boolean(own && TH.hasThreatAssessmentData(own)),
    };
  });
}
/** Merged threats whose stored details are shown at this successor. */
export const mergedInto = (successor) =>
  successor && !successor.custom
    ? mergedRecords().filter((r) => r.successor?.key === successor.key)
    : [];
/** Stored details of a merged threat in one line ("relevant, inherent risk High (12), …"). */
export function mergedValuesText(entry) {
  const r = EV.resolveThreatAssessment(entry, model());
  const parts = [];
  if (r.relevant === true) parts.push(tt('threat.merged.relevant'));
  else if (r.relevant === false) parts.push(tt('threat.merged.notRelevant'));
  for (const [panel, key] of [
    ['inherent', 'threat.merged.inherent'],
    ['residual', 'threat.merged.residual'],
  ]) {
    const p = r[panel];
    if (r.relevant === true && p?.status === 'assessed' && p.band)
      parts.push(
        tt(key, {
          value: `${bandLabel(p.band)}${Number.isFinite(p.score) ? ` (${p.score})` : ''}`,
        }),
      );
  }
  const planned = TH.readPlannedItems(entry).length;
  if (planned) parts.push(tt('threat.merged.planned', { count: planned }));
  if (TH.readJustification(entry) || TH.readNonRelevanceJustification(entry))
    parts.push(tt('threat.merged.justification'));
  return parts.join(', ');
}
/** Catalogue mitigation of the merged threat → matching mitigation of the successor (if it has one). */
function mergedMitigationMap(th, successor) {
  const own = new Set((successor?.mitigations || []).map((m) => m.id));
  const map = new Map();
  for (const m of [...(th.retiredMitigations || []), ...(th.mitigations || [])]) {
    const to = (m.successorIds || []).find((id) => own.has(id));
    if (to) map.set(m.id, to);
  }
  return map;
}
/** Register entries (measures.items and the tracking list massnTrack) referencing the merged threat follow the successor. */
function remapRegister(fromId, toId, mitMap) {
  const relink = (links) => {
    const seen = new Set();
    return (links || [])
      .map((l) =>
        l?.type === 'threat' && Number(l.threatId) === fromId ? { ...l, threatId: toId } : l,
      )
      .filter((l) => {
        if (l?.type !== 'threat') return true;
        const k = Number(l.threatId);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  };
  const items = store.get('measures.items');
  if (Array.isArray(items) && items.length) {
    let changed = false;
    const next = items.map((m) => {
      const hit = (m.links || []).some(
        (l) => l?.type === 'threat' && Number(l.threatId) === fromId,
      );
      const mid = m.origin?.catalogMitigationId;
      const to = mid ? mitMap.get(mid) : null;
      if (!hit && !to) return m;
      changed = true;
      return {
        ...m,
        links: hit ? relink(m.links) : m.links,
        origin: to ? { ...m.origin, catalogMitigationId: to } : m.origin,
      };
    });
    if (changed) store.set('measures.items', next, { silent: true });
  }
  const track = store.get('massnTrack');
  if (Array.isArray(track) && track.length) {
    let changed = false;
    const next = track.map((it) => {
      const ids = Array.isArray(it?.threats) ? it.threats.map(Number) : [];
      const to = it?.controlId ? mitMap.get(it.controlId) : null;
      if (!ids.includes(fromId) && !to) return it;
      changed = true;
      return {
        ...it,
        threats: [...new Set(ids.map((id) => (id === fromId ? toId : id)))].sort((a, b) => a - b),
        ...(to ? { controlId: to } : {}),
      };
    });
    if (changed) store.set('massnTrack', next, { silent: true });
  }
}
/** A merged threat and its measures move together, so they also go back together. */
const recordMergedStep = () =>
  recordStep(
    { assessments: revertEntries, 'measures.items': revertItems, massnTrack: revertValue },
    { whole: true },
  );
/**
 * Take the stored details of a merged threat over to its successor (only while the successor has none).
 * Planned catalogue measures move to the matching successor measure, all others stay as own measures.
 * Returns the undo function, or null when nothing was done.
 */
export function adoptMerged(rec) {
  const { th, successor } = rec || {};
  if (!th || !successor || rec.conflict) return null;
  const done = recordMergedStep();
  const takeover = buildRetiredThreatTakeover({
    retiredThreat: th.raw,
    successorThreat: successor.raw,
    entry: rec.entry,
    resolveControlId: resolveShippedPlannedControlId,
    labelOf: (m) => tx(m?.labelKey, m?.label || ''),
  });
  const a = snapshot('assessments') || {};
  for (const k of [...storedThreatKeys(th.raw), ...storedThreatKeys(successor.raw)]) delete a[k];
  store.set('assessments', TH.withThreatEntry(a, successor.number, takeover.entry), {
    silent: true,
  });
  remapRegister(
    Number(th.number),
    Number(successor.number),
    mergedMitigationMap(th, successor),
  );
  store.emit({ type: 'doc', path: 'assessments' });
  return done();
}
/** Remove the stored details of a merged threat after the user transferred what they need. */
export function removeMerged(rec) {
  const { th, successor } = rec || {};
  if (!th) return null;
  const done = recordMergedStep();
  const a = snapshot('assessments') || {};
  for (const k of storedThreatKeys(th.raw)) delete a[k];
  store.set('assessments', a, { silent: true });
  if (successor)
    remapRegister(
      Number(th.number),
      Number(successor.number),
      mergedMitigationMap(th, successor),
    );
  store.emit({ type: 'doc', path: 'assessments' });
  return done();
}

// ── Summary used by tile, nav and Auswertung ───────────────────────────────
export function summary() {
  const evs = evalAll();
  // Details stored on merged threats stay part of the result (summary, report and exports read them
  // the same way); decisions, progress and the work queue count the active catalogue only.
  const ms = measures();
  const merged = mergedRecords().map((r) => ({ ...evalThreat(r.th, ms), merged: r }));
  const rel = [...evs, ...merged].filter((e) => e.relevant === true);
  const bands = (panel) => {
    const c = {};
    for (const e of rel)
      if (e[panel].status === 'assessed') {
        const id = e[panel].band?.id;
        c[id] = (c[id] || 0) + 1;
      }
    return c;
  };
  const wq = workQueue(evs);
  return {
    evs,
    rel,
    inh: bands('inherent'),
    res: bands('residual'),
    wq,
    prog: progress(evs),
    plaus: rel.filter((e) => e.plausibility),
    plannedOnly: rel.filter((e) => e.plannedOnly),
    merged,
    mergedRel: merged.filter((e) => e.relevant === true),
  };
}

// ── Content version pin ────────────────────────────────────────────────────
// Like the shared autosave (analysis-state-adapter buildAutosaveBlob), every change to the assessment
// pins it to the content it is now worked on: catalogue, risk model and content packs. An assessment
// saved with an earlier catalogue therefore reads "Katalog veraltet" in the portfolio until it is
// changed again, and current from then on. Only written when the pin actually differs.
export function contentVersionPin() {
  return composeContentVersion(activeBaseCatalog(), modelStamp());
}
store.subscribe((e) => {
  if (e?.type !== 'doc' || e.path === 'contentVersion') return;
  try {
    const next = contentVersionPin();
    if (store.get('contentVersion')?.fingerprint !== next.fingerprint)
      store.set('contentVersion', next, { silent: true });
  } catch (err) {
    console.warn('[content version]', err);
  }
});
