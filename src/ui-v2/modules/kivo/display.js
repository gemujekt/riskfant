// Display helpers of the EU-KI-VO-Check. Texts come from the i18n bundle (t) and the content pack.
// The only own texts are marked DISPLAY OVERLAY: they translate strings that the shared texts carry
// in English or with a grammar slip. They change nothing in the content packs; exports keep the
// content-pack wording.
import { t, tFor } from '../../lib/rkf.js';
import { lang, locale } from '../../lib/lang.js';
import { getDecisionPathStepLabel } from '../../../data/eu-ai-act/decision-path-labels.js';
import {
  STATUS_NOTE_KEYS,
  HIGH_RISK_BASIS_KEYS,
} from '../../../data/eu-ai-act/status-note-keys.js';
import {
  AI_ACT_NORM_CALENDAR_SOURCES,
  getAiActDeadlineLabel,
  getAiActDeadlineStatusLabel,
  isAiActIsoDate,
  resolveAiActDeadline,
} from '../../../data/eu-ai-act/norm-calendar.js';
import { toEuAiActLegalCalendarDate } from '../../../data/eu-ai-act/legal-date.js';
import { SCOPE_OPEN_STATUS } from '../../../data/eu-ai-act/section-b-scope.js';
import { gpaiModelClass } from '../../../services/flowchart-engine.js';
import { getQuestion } from './runtime.js';
import { answerLabelOverlayKey } from './status-model.js';
import { emptyText } from '../../lib/empty.js';
import { PUNCTUATION_DASH, WORD_HYPHEN, sentenceLeadReader } from '../../../utils/text-patterns.js';

/** i18n with fallback: the translation when the key exists, otherwise the fallback with {params} filled in. */
export const wt = (key, fallback = '', params = {}) => {
  try {
    const r = t(key, params);
    if (r && r !== key) return r;
  } catch {
    /* fallthrough */
  }
  return String(fallback).replace(/\{([^{}]+)\}/g, (_, n) =>
    n in params ? String(params[n]) : `{${n}}`,
  );
};

// Precedence as in finalizeClassification (services/flowchart-engine.js).
export const PRECEDENCE = [
  'outOfScope',
  'excluded',
  'authorisedRepresentative',
  'prohibited',
  'high',
  'limited',
  'manufacturerOnly',
  'gpaiModelSystemicRisk',
  'gpaiModel',
  'minimal',
];

const RISK = {
  prohibited: {
    key: 'euAiAct.risk.prohibitedAiPractice',
    fb: 'Prohibited AI Practice',
    tone: 'bad',
    ref: 'Art. 5 EU AI Act',
    icon: 'x',
  },
  high: {
    key: 'euAiAct.risk.highRiskAiSystem',
    fb: 'High-Risk AI System',
    tone: 'high',
    ref: 'Art. 6 EU AI Act',
    icon: 'warn',
  },
  limited: {
    key: 'euAiAct.risk.limitedRiskTransparency',
    fb: 'Limited Risk / Transparency Duties',
    tone: 'info',
    ref: 'Art. 50 EU AI Act',
    icon: 'eye',
  },
  manufacturerOnly: {
    key: 'euAiAct.manufacturerOnlyRisk',
    fb: 'Product Manufacturer Obligations',
    tone: 'neutral',
    ref: 'Recital 87 / Art. 25 EU AI Act',
    icon: 'layers',
  },
  authorisedRepresentative: {
    key: 'euAiAct.authorisedRepresentativeRisk',
    fb: 'Authorised Representative',
    tone: 'neutral',
    ref: 'Art. 22 / Art. 54 EU AI Act',
    icon: 'user',
  },
  outOfScope: {
    key: 'euAiAct.outOfScope',
    fb: 'Out of Scope',
    tone: 'neutral',
    ref: 'Art. 2 EU AI Act',
    icon: 'info',
  },
  excluded: {
    key: 'euAiAct.risk.excluded',
    fb: 'Excluded',
    tone: 'neutral',
    ref: 'Art. 2 EU AI Act',
    icon: 'info',
  },
  gpaiModelSystemicRisk: {
    key: 'euAiAct.risk.gpaiModelSystemicRisk',
    fb: 'General-purpose AI model with systemic risk',
    tone: 'info',
    ref: 'Art. 51 / Art. 55 EU AI Act',
    icon: 'layers',
  },
  gpaiModel: {
    key: 'euAiAct.risk.gpaiModel',
    fb: 'General-purpose AI model',
    tone: 'info',
    ref: 'Art. 53 EU AI Act',
    icon: 'layers',
  },
  minimal: {
    key: 'euAiAct.minimalRisk',
    fb: 'Minimal Risk',
    tone: 'ok',
    ref: 'EU AI Act',
    icon: 'check',
  },
  classified: {
    key: 'euAiAct.risk.classification',
    fb: 'EU AI Act Classification',
    tone: 'neutral',
    ref: 'Reg. (EU) 2024/1689',
    icon: 'info',
  },
};
// DISPLAY OVERLAY: RISK_META.article is English only.
// Texts: v2.kivo.riskRef.<class> (German overlay; English = shared wording).
export const riskKeyOf = (st = {}) =>
  gpaiModelClass(st.aiActRiskClass || st.classification || st.result || 'classified', st);
export function riskMeta(key) {
  const m = RISK[key] || RISK.classified;
  return {
    key: RISK[key] ? key : 'classified',
    label: wt(m.key, m.fb),
    tone: m.tone,
    icon: m.icon,
    ref: t(`v2.kivo.riskRef.${RISK[key] ? key : 'classified'}`),
    refRelease: m.ref,
  };
}

const ENTITY = {
  provider: 'Provider',
  deployer: 'Deployer',
  distributor: 'Distributor',
  importer: 'Importer',
  productManufacturer: 'Product Manufacturer',
  authorisedRepresentative: 'Authorised Representative',
};
export const roleLabel = (r) =>
  ENTITY[r]
    ? wt(`euAiAct.entity.${r}`, ENTITY[r])
    : r || wt('euAiAct.entity.organisation', 'Organisation');

// Interface text of a v2.* key, or null when the key does not exist.
const own = (key) => {
  const r = t(key);
  return r && r !== key ? r : null;
};

// Section names: the shared texts call the first section "KI-System-Gate"; the interface uses plain words.
export const sectionLabel = (s, fb) =>
  s === 'result'
    ? wt('euAiAct.result', 'Ergebnis')
    : own(`v2.kivo.section.${s}`) || wt(`euAiAct.section.${s}`, fb || s);

// Question titles: HR1, HR2 and HR4 share one title in the content pack; the interface names the annex.
// Titles with internal terms (E4, R4D, R5) read in plain words. Exports keep the content-pack wording.
export const qTitle = (q) => (q ? own(`v2.kivo.qTitle.${q.id}`) || q.title || q.id : '');

// Obligation titles joined into one line: each title loses its dash before joining, otherwise the
// dash rule of the interface reads the second dash as part of a sentence ("Transparency, Synthetic…").
export const plainTitle = (s) =>
  String(s || '')
    .replace(PUNCTUATION_DASH, ': ')
    .trim();

// DISPLAY OVERLAY: the decision-path labels in PATH_OVERLAY have no German key in the shared texts.
// Texts: v2.kivo.pathStep.<qid> (German overlay; English = shared fallback wording).
// A v2.* key wins over the shared key: it also replaces shared labels with internal terms or
// abbreviations (A0 "KI-System-Gate", R1 "GPAI", R3A to R3D "NCII/CSAM") and covers R4A.
const PATH_OVERLAY = new Set([
  'E4',
  'HR2R',
  'HR7',
  'HR8',
  'R2A',
  'R2B',
  'R2C',
  'R2D',
  'R3A',
  'R3B',
  'R3C',
  'R3D',
]);
/** Step label of the decision path in a given language, for the PDF report (null: shared label). */
export function pathLabelFor(qid, forLang) {
  for (const key of [`v2.kivo.pathStep.${qid}`, `euAiAct.pathStep.${qid}`]) {
    const r = tFor(key, forLang);
    if (r && r !== key) return r;
  }
  return null;
}
export function pathLabel(qid) {
  const mine = own(`v2.kivo.pathStep.${qid}`);
  if (mine) return { text: mine, overlay: PATH_OVERLAY.has(qid) && lang() === 'de' };
  const key = `euAiAct.pathStep.${qid}`;
  const r = t(key);
  if (r && r !== key) return { text: r, overlay: false };
  // Never the bare question code as a label: the question title stands in.
  const fb = getDecisionPathStepLabel(qid, wt);
  return { text: fb && fb !== qid ? fb : qTitle(getQuestion(qid)) || qid, overlay: false };
}

// DISPLAY OVERLAY: answer options whose content-pack label misstates the answer (E4 "none"
// reads "Nicht festgestellt / noch nicht bestimmt" but is a definite answer). One function for the
// question, the decision path and, via setAiActAnswerLabelOverlay, the PDF, Word and Excel exports.
/** Interface label of an answer option in a given language, or null (content-pack label applies). */
export function answerLabelFor(qid, value, forLang) {
  const key = answerLabelOverlayKey(qid, value);
  if (!key) return null;
  const r = forLang ? tFor(key, forLang) : t(key);
  return r && r !== key ? r : null;
}
/** Visible label of an option of question `qid` in the interface language. */
export const optionLabel = (qid, o) =>
  (o && answerLabelFor(qid, o.value)) || o?.label || o?.value || '';

// DISPLAY OVERLAY (translations-de.js A0.subtitle): grammatical fix only.
export const fixSubtitle = (s) => String(s || '').replace('diesen Gate', 'dieses Gate');

export function noteText(note) {
  const s = String(note ?? '');
  const key = STATUS_NOTE_KEYS[s];
  return { text: key ? wt(key, s) : s, key };
}
export function basisText(item) {
  const s = String(item ?? '');
  const key = HIGH_RISK_BASIS_KEYS[s];
  return { text: key ? wt(key, s) : s };
}

// ── Deadlines (presentation rules of the deadline cell) ─────────────────────────────────
/** Art. 2(2) leaves open whether the group applies to the assessed system. */
export const isScopeOpen = (o) => o?.deadlineInfo?.status === SCOPE_OPEN_STATUS;
export const scopeOpenLabel = () => getAiActDeadlineStatusLabel(SCOPE_OPEN_STATUS, lang());
/** True from the first day on; the day is the one in Brussels, as in the compliance projection. */
export const hasStarted = (iso) => isAiActIsoDate(iso) && iso <= toEuAiActLegalCalendarDate();
export const deadlineDate = (info) => info?.date || info?.operativeDeadlineDate || null;
export function deadlineLabel(info) {
  return info ? getAiActDeadlineLabel(info, lang()) || info.labelDe || '' : '';
}
export function withPrefix(label, iso) {
  if (!label) return '';
  return `${hasStarted(iso) ? wt('euAiAct.appliesSince', 'Gilt seit') : wt('euAiAct.byDeadline', 'Bis')} ${label}`;
}
const statusText = (s) =>
  wt(`euAiAct.deadlineStatus.${s}`, getAiActDeadlineStatusLabel(s, lang()));
export function statusLabel(info) {
  if (!info?.status) return '';
  let s = info.status;
  if (s === 'scheduled' && hasStarted(deadlineDate(info))) s = 'inForce';
  return statusText(s);
}
export const showStatusChip = (info) =>
  [
    'politicalAgreementPendingFormalAdoption',
    'formallyAdoptedPendingOJPublication',
    'classificationRequired',
    'requiresLegalReview',
  ].includes(info?.status);
export const isClassificationStatus = (info) =>
  info?.status === 'classificationRequired' || info?.status === 'requiresLegalReview';
// Language variant of a German/English field pair of the norm calendar (German field first).
const de = (o, a, b) => (o ? (lang() === 'en' ? o[b] || o[a] : o[a] || o[b]) || '' : '');
export const baselineLabel = (b) => de(b, 'labelDe', 'labelEn');
export const portionLegend = (b) =>
  b?.kind === 'annexIProduct'
    ? wt('euAiAct.deadlineAnnexIProduct', 'Anhang-I-Produkt')
    : wt('euAiAct.deadlineAnnexIII', 'Anhang III');
export const dualBaselines = (info) =>
  Array.isArray(info?.dualStatutoryBaselines) ? info.dualStatutoryBaselines.filter(Boolean) : [];
const SRC_KEYS = {
  'eu-ai-act-2024-1689': 'euAiAct.sourceTitle.regulation',
  'eu-ai-act-art-113': 'euAiAct.sourceTitle.art113',
  'ec-ai-act-page-2026-05': 'euAiAct.sourceTitle.commissionPage',
  'eu-ai-act-digital-omnibus-oj': 'euAiAct.sourceTitle.omnibus',
};
export function sourceTitle(ref) {
  if (SRC_KEYS[ref]) return wt(SRC_KEYS[ref], ref);
  const title = AI_ACT_NORM_CALENDAR_SOURCES[ref]?.title;
  return title ? String(title).replace(/(?<!\s)\s+[\u2013\u2014-]\s+/g, ', ') : String(ref || '');
}
/** Tooltip lines of the deadline "i" as an array of [label, value]. */
export function deadlineDetails(info) {
  if (!info) return [];
  const rows = [];
  // With the amending regulation in force, the date it replaced is no longer the statutory one.
  const bl = info.activeLegalLayer === 'in-force' ? null : info.statutoryBaseline;
  if (bl)
    rows.push([
      wt('euAiAct.deadlineStatutoryCurrent', 'Gesetzlich derzeit'),
      `${baselineLabel(bl)}${basisOf(bl) ? ` (${basisOf(bl)})` : ''}`,
    ]);
  for (const b of dualBaselines(info))
    rows.push([portionLegend(b), `${baselineLabel(b)}${basisOf(b) ? ` (${basisOf(b)})` : ''}`]);
  rows.push([wt('euAiAct.deadlineNormStatus', 'Normstatus'), statusLabel(info)]);
  const basis = basisOf(info);
  if (basis) rows.push([wt('euAiAct.deadlineBasis', 'Grundlage'), basis]);
  if (Array.isArray(info.sourceRefs) && info.sourceRefs.length)
    rows.push([
      wt('euAiAct.deadlineSources', 'Quellen'),
      info.sourceRefs.map(sourceTitle).join('; '),
    ]);
  const rev = de(info.review, 'reasonDe', 'reason');
  if (rev) rows.push([wt('euAiAct.deadlineReview', 'Prüfung'), rev]);
  return rows;
}
/** Every open requirement of the group is confirmed and documented; only the renewal is missing. */
export function awaitsReconfirmationOnly(o) {
  const open = (o?.items || []).filter(
    (item) =>
      item.completionRequired &&
      item.completionLayer === 'operative-compliance' &&
      item.complete !== true,
  );
  return (
    open.length > 0 &&
    open.every((item) => item.carriedForwardReviewRequired === true && item.evidenceComplete)
  );
}
/** Open although the operative deadline is legally effective and its day has come (done items never). */
export function isOverdue(o) {
  if (o?.isDone || awaitsReconfirmationOnly(o)) return false;
  const info = o?.deadlineInfo;
  if (!info || typeof info !== 'object') return hasStarted(o?.deadlineDate || o?.deadline);
  const op = info.operativeDeadlineDate || info.operativeDeadline?.date || null;
  const eff =
    info.operativeDeadline?.isLegallyEffective ??
    info.legalLayers?.['current-law']?.isLegallyEffective ??
    info.isLegallyEffective;
  return eff === true && hasStarted(op);
}
/** Text lines of the deadline cell. */
export function deadlineLines(o) {
  const info = o.deadlineInfo || resolveAiActDeadline(o, o);
  const label = deadlineLabel(info) || String(o.deadline || '');
  const lines = [];
  const bl = baselineLabel(info?.statutoryBaseline);
  const duals = dualBaselines(info);
  if (isClassificationStatus(info) && duals.length)
    duals.forEach((b) =>
      lines.push({ text: `${portionLegend(b)}: ${baselineLabel(b)}`, dual: true }),
    );
  else if (
    (info?.status === 'politicalAgreementPendingFormalAdoption' ||
      info?.status === 'formallyAdoptedPendingOJPublication') &&
    bl
  ) {
    lines.push({ text: `${wt('euAiAct.deadlineStatutoryCurrent', 'Gesetzlich derzeit')}: ${bl}` });
    lines.push({
      text: `${wt('euAiAct.deadlineAfterOmnibus', 'Nach Verordnung (EU) 2026/1744')}: ${label}`,
    });
  } else if (isClassificationStatus(info) && bl) lines.push({ text: withPrefix(bl) });
  else if (isClassificationStatus(info) && !info?.date) {
    /* chip only */
  } else lines.push({ text: info?.date ? withPrefix(label, deadlineDate(info)) : label });
  return {
    info,
    lines,
    // A legacy system under both annexes keeps the request for a legal review beside the state.
    chip: showStatusChip(info)
      ? statusLabel(info)
      : info?.transition?.bothAnnexes
        ? statusText('requiresLegalReview')
        : '',
    details: deadlineDetails(info),
    overdue: isOverdue(o),
  };
}

// ── Display text of content-pack strings (DISPLAY OVERLAY, interface only) ─────────────────
// The content packs (src/data/eu-ai-act/*) cite norms in English notation also in German texts
// ("Art. 3(52) AI Act", "Dir. 2009/48/EC") and name question codes ("primäre E1-Rolle"). The
// interface shows German citations in German form (Art. 3 Nr. 52 KI-VO, RL 2009/48/EG) and drops
// the codes. Exports keep the content-pack wording; lookups (article register) use the original string.
const SP = '[ \\u00a0]';
const NB = '\u00a0';
const ROMAN = /^(i|ii|iii|iv|v|vi|vii|viii|ix|x)$/;
const ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6 };
const GRP = '\\((?:\\d+[a-z]{0,2}|[a-z]{1,4})\\)';
const ART_RE = new RegExp(
  `(Art\\.|Artikel)${SP}?(\\d+[a-z]?)((?:${GRP})+)((?:${SP}?(?:,|\/|und|oder|bis|\\u2013|-)${SP}?${GRP})*)`,
  'g',
);
const COMPOUND_RE = new RegExp(
  `Art\\.-(\\d+[a-z]?)((?:${GRP})+(?:-${GRP})?)-([A-ZÄÖÜ][A-Za-zÄÖÜäöüß]*)`,
  'g',
);
function artDe(num, groups, cont, after) {
  const parts = groups.match(/\(([^)]+)\)/g).map((g) => g.slice(1, -1));
  const gdpr = new RegExp(`^${SP}*(GDPR|DSGVO)`).test(after);
  const nr = (num === '3' && !gdpr) || (num === '4' && gdpr);
  let out = `Art.${NB}${num}`;
  let last = '';
  for (const p of parts) {
    if (/^\d/.test(p)) {
      out += ` ${nr ? 'Nr.' : 'Abs.'}${NB}${p}`;
      last = 'n';
    } else if (last === 'b' && ROMAN.test(p)) {
      out += ` Ziffer${NB}${p}`;
      last = 'r';
    } else {
      out += ` Buchst.${NB}${p}`;
      last = 'b';
    }
  }
  if (cont)
    out += cont.replace(
      new RegExp(`${SP}?(,|\/|und|oder|bis|\\u2013|-)${SP}?\\(([^)]+)\\)`, 'g'),
      (m, sep, p) =>
        sep === '/'
          ? `/${p}`
          : `${sep === ',' ? ',' : sep === '-' || sep === '–' ? ' bis' : ` ${sep}`} ${p}`,
    );
  return out;
}
const DE_RULES = [
  // DISPLAY OVERLAY (requirement text of Art. 4, requirement-translations-de.js and
  // translations-de.js): word order only, same statement as the English source text. The content
  // pack keeps its wording, because its text is part of the approved content fingerprint.
  [
    /kein bestimmtes Niveau für jede einzelne Person garantiert verlangt/g,
    'nicht verlangt, für jede einzelne Person ein bestimmtes Niveau zu garantieren',
  ],
  // Paragraph wording of the norm calendar ("Article 113, third paragraph, point (a)").
  [
    /\bArticle (\d+[a-z]?), (first|second|third|fourth|fifth|sixth) paragraph(?:, point \(([a-z])\))?/g,
    (m, a, o, p) => `Art.${NB}${a} Abs.${NB}${ORD[o]}${p ? ` Buchst.${NB}${p}` : ''}`,
  ],
  [
    /\bArt\.[ \u00a0]?(\d+) (first|second|third|fourth|fifth|sixth) para\.(?: \(([a-z])\))?/g,
    (m, a, o, p) => `Art.${NB}${a} Abs.${NB}${ORD[o]}${p ? ` Buchst.${NB}${p}` : ''}`,
  ],
  [/\bArticle (\d+[a-z]?)\b/g, `Art.${NB}$1`],
  [
    /\((?:Digital Omnibus(?: amendment| replacement)?)\)/g,
    `(in der Fassung der VO${NB}(EU) 2026/1744)`,
  ],
  [/\b(?:Regulation|Reg\.) \(EU\) 2018\/1725 \(EUDPR\)/g, `VO${NB}(EU) 2018/1725`],
  [/\bLaw Enforcement Directive \(LED\), as applicable/g, `RL${NB}(EU) 2016/680, soweit anwendbar`],
  [/\b(?:Regulation|Reg\.) \(EU\)/g, `VO${NB}(EU)`],
  [/\b(?:Regulation|Reg\.) \(EC\)/g, `VO${NB}(EG)`],
  [/\b(?:Directive|Dir\.) \(EU\)/g, `RL${NB}(EU)`],
  [/\b(?:Directive|Dir\.) (\d{4}\/\d+)\/EU\b/g, `RL${NB}$1/EU`],
  [/\b(?:Directive|Dir\.) (\d{4}\/\d+)\/EC\b/g, `RL${NB}$1/EG`],
  [/\bRecommendation \(EU\)/g, 'Empfehlung (EU)'],
  [/\bRecommendation (\d{4}\/\d+)\/EC\b/g, 'Empfehlung $1/EG'],
  [/\bRecitals[ \u00a0](\d+)/g, `Erwägungsgründe${NB}$1`],
  [/\bRecital[ \u00a0](\d+)/g, `Erwägungsgrund${NB}$1`],
  [
    /\bEU Code of Practice on marking and labelling, Section (\d+)/g,
    'EU-Verhaltenskodex zur Kennzeichnung, Abschnitt $1',
  ],
  [
    /\bCommission signing FAQ \((\d+) July (\d{4})\)/g,
    'Fragen und Antworten der Kommission zur Unterzeichnung ($1. Juli $2)',
  ],
  [/\bCommission AI Literacy Q&A/g, 'Fragen und Antworten der Kommission zur KI-Kompetenz'],
  [
    /\bapplicable EU data-protection, intellectual-property and other law/g,
    'anwendbares EU-Recht zu Datenschutz, geistigem Eigentum und weiteren Bereichen',
  ],
  // Annex references ("Annex III, 5(b)", "Anhang III Nr. 5(b)").
  [
    /\b(?:Annex|Anhang)[ \u00a0]([IVX]+)(?:,[ \u00a0]?|[ \u00a0]point[ \u00a0]|[ \u00a0]Nr\.[ \u00a0]?)(\d+)\(([a-z])\)/g,
    `Anhang${NB}$1 Nr.${NB}$2 Buchst.${NB}$3`,
  ],
  [
    /\b(?:Annex|Anhang)[ \u00a0]([IVX]+)(?:,[ \u00a0]?|[ \u00a0]point[ \u00a0])(\d+)\b/g,
    `Anhang${NB}$1 Nr.${NB}$2`,
  ],
  [/\bAnnex[ \u00a0]([IVX]+)\b/g, `Anhang${NB}$1`],
  [/\bAnnex-([IVX]+)-/g, 'Anhang-$1-'],
  [/\bNr\.[ \u00a0](\d+)\(([a-z])\)/g, `Nr.${NB}$1 Buchst.${NB}$2`],
  // Continued point lists ("Anhang III Nr. 5 Buchst. b und 5(c)").
  [
    /(Nr\.[ \u00a0]\d+ Buchst\.[ \u00a0][a-z]+)( und | oder |, )(\d+)\(([a-z])\)/g,
    `$1$2Nr.${NB}$3 Buchst.${NB}$4`,
  ],
  // Acts adopted before 2015 carry "Nr." in German citations (VO (EG) Nr. 300/2008).
  [/\bVO\u00a0\((EU|EG)\) (\d{1,4})\/(19\d\d|200\d|201[0-4])\b/g, `VO${NB}($1) Nr.${NB}$2/$3`],
  // The regulation's name in German texts (the article of the noun changes: der Act, die VO).
  [/\bEU-AI-Act\b/g, 'EU-KI-VO'],
  [/\bAI-Act-/g, 'KI-VO-'],
  [/\b([Dd])er geltende (?:EU )?AI Act\b/g, '$1ie geltende KI-VO'],
  [/\b([Dd])em geltenden (?:EU )?AI Act\b/g, '$1er geltenden KI-VO'],
  [/\b([Dd])es geltenden (?:EU )?AI Act\b/g, '$1er geltenden KI-VO'],
  [/\b([Dd])er (?:EU )?AI Act\b/g, '$1ie KI-VO'],
  [/\b([Dd])em (?:EU )?AI Act\b/g, '$1er KI-VO'],
  [/\b([Dd])es (?:EU )?AI Act\b/g, '$1er KI-VO'],
  [/\b([Dd])en (?:EU )?AI Act\b/g, '$1ie KI-VO'],
  [/\bim (?:EU )?AI Act\b/g, 'in der KI-VO'],
  [/\bvom (?:EU )?AI Act\b/g, 'von der KI-VO'],
  [/\bEU AI Act\b/g, 'EU-KI-VO'],
  [/\bAI Act\b/g, 'KI-VO'],
  [/\bGDPR\b/g, 'DSGVO'],
  // Question codes in German texts.
  [
    /\bE1 bleibt die rückwärtskompatible Primärrolle/g,
    'Die Rolle aus der Rollenfrage bleibt die primäre Rolle',
  ],
  [/\bprimären E1-Rolle\b/g, 'primären Rolle'],
  [/\bprimäre E1-Rolle\b/g, 'primäre Rolle'],
];
const EN_RULES = [
  [
    /\bE1 remains the backwards-compatible primary role/g,
    'The role from the role question remains the primary role',
  ],
  [/\bthe E1 primary-role answer\b/g, 'the answer on the primary role'],
  [/\bprimary E1 role\b/g, 'primary role'],
];
const COMMON_RULES = [
  // Question codes in parentheses ("Frage zum Art.-27-Auslöser (R5)").
  [/ \((?:A0|E[1-4]|S\d|R\d{1,2}[A-D]?|HR\d{1,2}R?)\)/g, ''],
  [/ UND /g, ' und '],
  [/ ODER /g, ' oder '],
  [/ AND /g, ' and '],
  [/ OR /g, ' or '],
];
/** Interface form of a content-pack text (norm citations, question codes, capitals). */
const CANDIDATE =
  /Art|Annex|Anhang|Recital|Reg|Dir|Recommendation|AI|GDPR|Commission|Code of Practice|Law|applicable|E1| UND | ODER | AND | OR |garantiert verlangt|\((?:A0|E\d|S\d|R\d|HR\d)/;
// forLang: language of the text when it differs from the interface (PDF report in the other language).
export function uiText(s, forLang) {
  if (s == null) return s;
  let out = String(s);
  const L = forLang || lang();
  // Fast path: most interface texts contain nothing the rules touch.
  if (!out) return out;
  if (!CANDIDATE.test(out)) return plainText(out, L);
  for (const [re, to] of COMMON_RULES) out = out.replace(re, to);
  if (L === 'de') {
    out = out.replace(COMPOUND_RE, (m, num, groups, word) =>
      `${word} nach Art. ${num}${groups}`.replace(ART_RE, (mm, a, n, g, c, off, all) =>
        artDe(n, g, c, all.slice(off + mm.length)),
      ),
    );
    for (const [re, to] of DE_RULES) out = out.replace(re, to);
    out = out.replace(ART_RE, (m, a, n, g, c, off, all) =>
      artDe(n, g, c, all.slice(off + m.length)),
    );
  } else for (const [re, to] of EN_RULES) out = out.replace(re, to);
  return plainText(out, L);
}

// ── Plain words for internal terms and abbreviations of the content packs (DISPLAY OVERLAY) ──────
// The content-pack texts name engine terms ("Routing", "Gate", "Inkraft-Schicht", "Flow"), English loan
// words ("Kommissionstemplate", "Closed-Loop") and abbreviations (FRIA, NCII, CSAM, M2M, VLOP). The
// interface writes them out; exports keep the content-pack wording. EN follows US spelling.
const S = '[ \u00a0]';
const FRIA_DE = 'Grundrechte-Folgenabschätzung';
const NCII_DE = 'intime Darstellungen ohne Einwilligung';
const CSAM_DE = 'Darstellungen sexuellen Kindesmissbrauchs';
const NCII_EN = 'non-consensual intimate imagery';
const CSAM_EN = 'child sexual abuse material';
const START = '(^|[.:!?]\\s+)';
const re = (src, f = 'g') => new RegExp(src, f);
const cap = (x) => x[0].toUpperCase() + x.slice(1);
const DE_PLAIN = [
  [re(` \\(FRIA,${S}(Art\\.${S}27)\\)`), ' ($1)'],
  [/ \(FRIA\)/g, ''],
  [/\bFRIA-Pflicht\b/g, `Pflicht zur ${FRIA_DE}`],
  [/\bFRIA-(Elemente|Inhalte|Anwendbarkeit)\b/g, `$1 der ${FRIA_DE}`],
  [/\bFRIA-Auslöser\b/g, `Auslöser einer ${FRIA_DE}`],
  [/\bFRIA\b/g, FRIA_DE],
  [/ \((?:NCII|CSAM)\)/g, ''],
  [
    /\bNCII-\/CSAM-Verbote\b/g,
    `Verbote zu intimen Darstellungen ohne Einwilligung und zu ${CSAM_DE}`,
  ],
  [
    /\bNCII-\/CSAM-Verbotstatbestand\b/g,
    `Verbotstatbestand zu intimen Darstellungen ohne Einwilligung oder zu ${CSAM_DE}`,
  ],
  [
    /\bNCII-\/CSAM-Fähigkeit\b/g,
    `Fähigkeit zur Erzeugung intimer Darstellungen ohne Einwilligung oder von ${CSAM_DE}`,
  ],
  [
    /\bNCII-\/CSAM-Erzeugung\b/g,
    `Erzeugung intimer Darstellungen ohne Einwilligung oder von ${CSAM_DE}`,
  ],
  [/\bNCII-Nicht-Manipulationsregel\b/g, 'Regel für Bearbeitungen intimer Darstellungen'],
  [/\bNCII-Manipulation\b/g, 'Bearbeitung intimer Darstellungen'],
  [/\bNCII-Ausnahme\b/g, 'Ausnahme bei intimen Darstellungen'],
  [/\b([Bb])ei NCII\b/g, '$1ei intimen Darstellungen ohne Einwilligung'],
  [/\b([Bb])ei CSAM\b/g, `$1ei ${CSAM_DE}`],
  [re(`${START}NCII und CSAM\\b`), `$1${cap(NCII_DE)} und ${CSAM_DE}`],
  [re(`${START}NCII\\b`), `$1${cap(NCII_DE)}`],
  [re(`${START}CSAM\\b`), `$1${CSAM_DE}`],
  [/\bNCII\b/g, NCII_DE],
  [/\bCSAM\b/g, CSAM_DE],
  [/\bVLOP-\/VLOSE-Systeme\b/g, 'Systeme sehr großer Online-Plattformen und Suchmaschinen'],
  [
    /\bOrganisations- und Regulierungsrouting-Fakten\b/g,
    'Angaben zu Organisation und Regulierungsrahmen',
  ],
  [/\bRegulierungsrouting-Fakten\b/g, 'Angaben zum Regulierungsrahmen'],
  [
    re(`\\bkein Verhältnismäßigkeits-, CRA-, Art\\.-111- oder Behördenrouting-Fakt belegt`),
    `keine Angabe zu Verhältnismäßigkeit, Cyber Resilience Act, Art.${NB}111 oder zuständiger Behörde belegt`,
  ],
  [/\bBehördenrouting-Fakt\b/g, 'Angabe zur zuständigen Behörde'],
  [/\bverifizierte Inkraft-Schicht\b/g, 'geprüfte geltende Fassung'],
  [/\bInkraft-Schicht\b/g, 'geltende Fassung'],
  [/(?::|\s[\u2013\u2014-])\s*Beleg-Gate\b/g, ', erforderliche Nachweise'],
  [/\bBeleg-Gate\b/g, 'Erforderliche Nachweise'],
  [/\bKI-System-Gate\b/g, 'Prüfung KI-System'],
  [/\bdiese[ns]? Gate\b/g, 'diese Frage'],
  [/\bder EU-(?:AI-Act|KI-VO)-Flow\b/g, 'die Prüfung nach der EU-KI-VO'],
  [/\bEU-(?:AI-Act|KI-VO)-Flow\b/g, 'Prüfung nach der EU-KI-VO'],
  [/\bChapter-III-Hochrisikopflichten\b/g, 'Hochrisikopflichten nach Kapitel III'],
  [/\bChapter-III-Pflichten\b/g, 'Pflichten nach Kapitel III'],
  [/\bChapter III\b/g, 'Kapitel III'],
  [/\bund Routing zum KI-Büro\b/g, 'und Zuständigkeit des KI-Büros'],
  [
    /\bvor dem Routing zum KI-Büro prüfen\b/g,
    'prüfen, bevor die Aufsicht dem KI-Büro zugeordnet wird',
  ],
  [/\bRouting zum KI-Büro\b/g, 'Zuständigkeit des KI-Büros'],
  [/\bRouting zu den zuständigen nationalen Behörden\b/g, 'Zuständige nationale Behörden'],
  [/\ban das KI-Büro routen\b/g, 'an das KI-Büro weiterleiten'],
  [/\bDas Kommissionstemplate\b/g, 'Die Vorlage der Kommission'],
  [/\bKommissionstemplate\b/g, 'Vorlage der Kommission'],
  [
    /\bM2M- und nicht finale Closed-Loop-Outputs\b/g,
    'Maschine-zu-Maschine-Ausgaben und nicht endgültige Ausgaben in geschlossenen Kreisläufen',
  ],
  [
    /\bnicht finale Closed-Loop-Outputs\b/g,
    'nicht endgültige Ausgaben in geschlossenen Kreisläufen',
  ],
  [/\bM2M-Outputs\b/g, 'Maschine-zu-Maschine-Ausgaben'],
  [/\bM2M-/g, 'Maschine-zu-Maschine-'],
  [/\bM2M\b/g, 'Maschine-zu-Maschine'],
  [/\bRückwärtskompatible kombinierte Antwort\. Sie wird\b/g, 'Diese Antwort wird'],
  [/\bDigital-Omnibus-Änderung\b/g, `Änderung durch die VO${NB}(EU) 2026/1744`],
  // The amending regulation is in force: no "future", "signed" or "adopted Omnibus" wording for it.
  [/\bder unterzeichnete Text präzisiert\b/g, `die VO${NB}(EU) 2026/1744 präzisiert`],
  [/\bGeltender Fakt: /g, ''],
  [/\bKünftige Präzisierung:/g, `Präzisierung durch die VO${NB}(EU) 2026/1744:`],
  [/\bnach dem angenommenen Omnibus\b/g, `nach der VO${NB}(EU) 2026/1744`],
  // Codes and capitals in status notes.
  [/^WARNUNG:/g, 'Warnung:'],
  [
    /\bDie Nachweisgruppe transparencyNaturalPersons bleibt\b/g,
    'Die Nachweise zur Interaktion mit natürlichen Personen bleiben',
  ],
  [/\btransparencyNaturalPersons\b/g, 'Interaktion mit natürlichen Personen'],
  [/\bR5 wurde beantwortet\b/g, `Die Frage zum Auslöser nach Art.${NB}27 wurde beantwortet`],
  [/\bder R5-Selbsterklärung\b/g, 'der Selbstauskunft zur öffentlichen Aufgabe'],
  // GPAI written out (Art. 3 Nr. 63: KI-Modell mit allgemeinem Verwendungszweck).
  [/ \(GPAI\)/g, ''],
  [/\bOpen-Source-GPAI-Modelle\b/g, 'quelloffene KI-Modelle mit allgemeinem Verwendungszweck'],
  [
    /\bOpen-Source-GPAI-(Ausnahme|Teilausnahme|Status)\b/g,
    '$1 für quelloffene KI-Modelle mit allgemeinem Verwendungszweck',
  ],
  [/\bOpen-Source-GPAI\b/g, 'quelloffene KI-Modelle mit allgemeinem Verwendungszweck'],
  [
    /\bGPAI mit systemischem Risiko\b/g,
    'KI-Modell mit allgemeinem Verwendungszweck und systemischem Risiko',
  ],
  [/\bGPAI-Modell(e|en|s)?\b/g, 'KI-Modell$1 mit allgemeinem Verwendungszweck'],
  [/\bGPAI-Pflichten\b/g, 'Pflichten für KI-Modelle mit allgemeinem Verwendungszweck'],
  [/\bGPAI-basierte(r|n)?\b/g, 'auf KI-Modellen mit allgemeinem Verwendungszweck beruhende$1'],
  [
    /\bGPAI-Anbieter-Geltungsbereich\b/g,
    'Geltungsbereich für Anbieter von KI-Modellen mit allgemeinem Verwendungszweck',
  ],
  [/\bGPAI-Objektbereichs\b/g, 'Bereichs der KI-Modelle mit allgemeinem Verwendungszweck'],
  [/\bGPAI-Marker\b/g, 'Kennzeichen für KI-Modelle mit allgemeinem Verwendungszweck'],
  [/\bGPAI\b/g, 'KI-Modelle mit allgemeinem Verwendungszweck'],
  // One name for the regulation in German texts.
  [/(?<!EU-)\bKI-VO\b/g, 'EU-KI-VO'],
];
const EN_PLAIN = [
  [re(` \\(FRIA,${S}(Art\\.${S}27)\\)`), ' ($1)'],
  [/ \(FRIA\)/g, ''],
  [
    re(`\\bArt\\.${S}27 FRIA trigger\\b`),
    `Art.${NB}27 trigger for a fundamental rights impact assessment`,
  ],
  [
    /\bFRIA Trigger and Content\b/g,
    'Trigger and content of the fundamental rights impact assessment',
  ],
  [/\bFRIA Notification\b/g, 'Notification of the fundamental rights impact assessment'],
  [re(`${START}FRIA\\b`), '$1Fundamental rights impact assessment'],
  [/\bFRIA\b/g, 'fundamental rights impact assessment'],
  [/ \((?:NCII|CSAM)\)/g, ''],
  [/\bNCII\/CSAM prohibitions\b/g, `prohibitions on ${NCII_EN} and ${CSAM_EN}`],
  [/\bNCII\/CSAM prohibition trigger\b/g, `prohibition trigger on ${NCII_EN} or ${CSAM_EN}`],
  [/\bNCII\/CSAM capability\b/g, `capability to generate ${NCII_EN} or ${CSAM_EN}`],
  [/\bNCII \/ CSAM Generation\b/g, `Generation of ${NCII_EN} or ${CSAM_EN}`],
  [/\bLimited NCII Manipulation Rule\b/g, 'Limited rule on manipulated intimate imagery'],
  [/\bNCII manipulation rule\b/g, 'rule on manipulated intimate imagery'],
  [/\bFor NCII manipulation\b/g, 'For manipulated intimate imagery'],
  [re(`${START}NCII and CSAM\\b`), `$1${cap(NCII_EN)} and ${CSAM_EN}`],
  [re(`${START}NCII\\b`), `$1${cap(NCII_EN)}`],
  [re(`${START}CSAM\\b`), `$1${cap(CSAM_EN)}`],
  [/\bNCII\b/g, NCII_EN],
  [/\bCSAM\b/g, CSAM_EN],
  [/\bVLOP\/VLOSE systems\b/g, 'systems of very large online platforms and search engines'],
  [/\borganisation and regulatory-routing facts\b/g, 'organization and regulatory facts'],
  [/\bauthority-routing fact\b/g, 'competent-authority fact'],
  [/\bverified in-force legal layer\b/g, 'verified version in force'],
  [/\bin-force layer\b/g, 'version in force'],
  [/\bevidence gate\b/g, 'required evidence'],
  [/\bAI [Ss]ystem [Gg]ate\b/g, 'AI system check'],
  [/\bUse this gate\b/g, 'Answer this question'],
  [/\buse this gate\b/g, 'answer this question'],
  [/\blegal-review gate\b/g, 'legal review step'],
  [/\bthe EU AI Act flow\b/g, 'the EU AI Act assessment'],
  [
    /\bCompetent Authority and AI Office Routing\b/g,
    'Competent authority and AI Office supervision',
  ],
  [/\bNational Competent-Authority Routing\b/g, 'National competent authorities'],
  [/\bbefore routing to the AI Office\b/g, 'before assigning supervision to the AI Office'],
  [/\bbackground\/M2M exclusions\b/g, 'background or machine-to-machine exclusions'],
  [/\bM2M\b/g, 'machine-to-machine'],
  [
    /\bBackwards-compatible combined answer\. It is treated fail-closed as including\b/g,
    'This answer is treated as a precaution as including',
  ],
  [/\breconciled fail-closed as high-risk\b/g, 'treated as high-risk as a precaution'],
  [/\bthe signed text clarifies\b/g, `Regulation${NB}(EU) 2026/1744 clarifies`],
  [/\bin the adopted Omnibus\b/g, `under Regulation${NB}(EU) 2026/1744`],
  [/^WARNING:/g, 'Warning:'],
  [
    /\bThe transparencyNaturalPersons evidence group\b/g,
    'The evidence on interaction with natural persons',
  ],
  [/\btransparencyNaturalPersons\b/g, 'interaction with natural persons'],
  [/\bR5 answered, but\b/g, `The question on the Art.${NB}27 trigger was answered, but`],
  [/\bthe R5 self-declaration\b/g, 'the self-declaration on public tasks'],
  // GPAI written out (Art. 3(63)).
  [/ \(GPAI\)/g, ''],
  [re(`${START}GPAI\\b`), '$1General-purpose AI'],
  [/\bGPAI\b/g, 'general-purpose AI'],
  // US spelling for words the shared converter (lib/dom.js) does not know.
  [/\b((?:white-)?[Ll]abe)ll(ing|ed)\b/g, '$1l$2'],
  [/\b([Dd]ef|[Oo]ff)ence(s?)\b/g, '$1ense$2'],
  [/\b([Ff]ulfil)(s?)\b/g, '$1l$2'],
  [/\b([Ff]ulfil)ment\b/g, '$1lment'],
  [/\b([Jj]eopard|[Ll]egal|[Mm]aterial|[Pp]ersonal|[Uu]nauthor)is(e|es|ed|ing|ation)\b/g, '$1iz$2'],
  [/\b([Jj]udg)ement(s?)\b/g, '$1ment$2'],
  [/\b([Mm]ode)ll(ed|ing)\b/g, '$1l$2'],
  [/\b([Rr]ig)our\b/g, '$1or'],
  [/\b([Uu]nfav)ourable\b/g, '$1orable'],
  [/\btrade-mark(s?)\b/g, 'trademark$1'],
];
const DE_PLAIN_CAND =
  /FRIA|NCII|CSAM|VLOP|routing|Routing|Inkraft|Gate|Flow|Chapter|Kommissionstemplate|M2M|Closed-Loop|Rückwärts|Omnibus|KI-VO|GPAI|unterzeichnete|Geltender Fakt|Künftige|WARNUNG|transparencyNaturalPersons|R5/;
const EN_PLAIN_CAND =
  /FRIA|NCII|CSAM|VLOP|routing|Routing|in-force|gate|Gate|flow|M2M|fail-closed|GPAI|signed text|Omnibus|WARNING|transparencyNaturalPersons|R5|ll(?:ing|ed)\b|ence|fulfil|is(?:e|es|ed|ing|ation)\b|ement|our|trade-mark/;
// A spaced hyphen used as a dash ("Art. 111(2) - Legacy …", "… Art. 27) - Prüfung offen") reads like
// every other dash of the interface: a colon after a short label, a comma inside a sentence.
function plainText(s, L = lang()) {
  let out = s;
  const de = L === 'de';
  if ((de ? DE_PLAIN_CAND : EN_PLAIN_CAND).test(out))
    for (const [r, to] of de ? DE_PLAIN : EN_PLAIN) out = out.replace(r, to);
  if (out.includes(' - ')) {
    const leadAt = sentenceLeadReader(out);
    out = out.replace(WORD_HYPHEN, (m, at) => {
      const { lead } = leadAt(at);
      return lead.length <= 48 && !lead.includes(',') ? ': ' : ', ';
    });
  }
  return out;
}
/** Text to search in: as stored and as the interface shows it, with plain spaces. */
export const searchText = (...texts) => {
  const s = texts.join(' ');
  return `${s} ${uiText(s)}`.replace(/\u00a0/g, ' ').replace(/\u2060/g, '').toLowerCase();
};
const LOC_ATTRS = ['title', 'aria-label'];
/** Apply uiText to every text node and tooltip below root; user input ([data-raw], fields) stays as typed. */
export function localizeTree(root) {
  if (!root) return root;
  const skip = (el) => el?.closest?.('textarea, input, select, [data-raw]');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (skip(n.parentElement)) continue;
    const v = uiText(n.nodeValue);
    if (v !== n.nodeValue) n.nodeValue = v;
  }
  const els = root.querySelectorAll ? root.querySelectorAll('[title], [aria-label]') : [];
  for (const el of [root, ...els]) {
    if (!el.getAttribute || skip(el)) continue;
    for (const a of LOC_ATTRS) {
      const v = el.getAttribute(a);
      if (v) {
        const nv = uiText(v);
        if (nv !== v) el.setAttribute(a, nv);
      }
    }
  }
  return root;
}
/** Basis of a norm-calendar entry in the interface language, without the explanatory tail. */
export function basisOf(v, { short = false } = {}) {
  if (!v) return '';
  const raw =
    lang() === 'en'
      ? v.basis || v.basisDe
      : v.basisDe || uiText(v.basis).replace(/^VO\u00a0\(EU\)/, 'Verordnung (EU)');
  const s = String(raw || '');
  return short ? s.split(/(?<!\s)\s+[-\u2013\u2014]\s+/)[0] : s;
}

export const fmtIso = (iso) => {
  if (!iso) return emptyText('date');
  const d = new Date(String(iso).length === 10 ? `${iso}T12:00:00Z` : iso);
  return Number.isNaN(d.getTime())
    ? String(iso)
    : // A date never breaks apart ("2. / Aug. 2026").
      new Intl.DateTimeFormat(locale(), { dateStyle: 'medium' }).format(d).replace(/ /g, NB);
};
