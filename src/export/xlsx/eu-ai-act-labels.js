/**
 * @file export/xlsx/eu-ai-act-labels.js
 *
 * Readable labels for the status tokens the EU AI Act model carries
 * (legal status, binding level, legal and completion layer, confirmation
 * status, review reasons, content approval), so the workbook never prints the
 * tokens themselves ("in_force", "binding-amending-law", "review-required",
 * and so on). The model keeps the tokens for the evidence package,
 * OSCAL and the JSON status file; only the human tables use these labels.
 * Tokens the reader-facing PDF already labels take the PDF wording, so the
 * workbook and the PDF never name the same state differently.
 */

import { SCOPE_OPEN_LABELS } from '../../data/eu-ai-act/section-b-scope.js';
import { DESIGN_CHANGE_LABELS } from '../../data/eu-ai-act/transition-rule.js';
import { formatAiActPdfPublicStatus } from '../pdf/report-aiact-public-details.js';
import { listEntries } from '../../utils/text-patterns.js';
import { tFor } from '../../core/i18n.js';

const LABELS = Object.freeze({
  legalStatus: {
    in_force: ['in Kraft', 'in force'],
    'in-force': ['in Kraft', 'in force'],
    adopted_pending_oj: [
      'angenommen, Veröffentlichung im Amtsblatt ausstehend',
      'adopted, publication in the Official Journal pending',
    ],
    published_pending_entry_into_force: [
      'veröffentlicht, noch nicht in Kraft',
      'published, not yet in force',
    ],
    review_required: ['Prüfung nötig', 'review needed'],
    'review-required': ['Prüfung nötig', 'review needed'],
  },
  bindingLevel: {
    'binding-primary-law': [
      'verbindliches Recht (Grundverordnung)',
      'binding law (base regulation)',
    ],
    'binding-amending-law': ['verbindliches Änderungsrecht', 'binding amending law'],
    'binding-current-law': ['geltendes verbindliches Recht', 'binding current law'],
    'current-law': ['geltendes verbindliches Recht', 'binding current law'],
    'adopted-pending-oj': ['angenommen, noch nicht veröffentlicht', 'adopted, not yet published'],
    'informational-official': [
      'amtliche Information, nicht bindend',
      'official information, not binding',
    ],
    'voluntary-non-conclusive': ['freiwillig, nicht abschließend', 'voluntary, not conclusive'],
  },
  legalLayer: {
    'current-law': ['geltendes Recht', 'current law'],
    'in-force': ['in Kraft', 'in force'],
    'adopted-future': ['angenommene künftige Änderung', 'adopted future amendment'],
  },
  completionLayer: {
    'operative-compliance': ['heute anwendbare Pflicht', 'duty applicable today'],
    'future-readiness': ['Vorbereitung einer künftigen Pflicht', 'preparation for a future duty'],
    'start-date-open': ['Geltungsbeginn offen', 'start date open'],
    'design-change-only': [DESIGN_CHANGE_LABELS.labelDe, DESIGN_CHANGE_LABELS.labelEn],
    'scope-open': [SCOPE_OPEN_LABELS.labelDe, SCOPE_OPEN_LABELS.labelEn],
    'optional-implementation-support': [
      'freiwillige Umsetzungshilfe',
      'voluntary implementation support',
    ],
    'superseded-history': ['abgelöst', 'superseded'],
  },
  attestationStatus: {
    attested: ['bestätigt', 'confirmed'],
    'not-attested': ['nicht bestätigt', 'not confirmed'],
    'review-required': ['Prüfung nötig', 'review needed'],
  },
  reviewStatus: {
    // `confirmed` = no open review finding. The assessment holds no confirmation by a person (same
    // wording as the PDF report); "provisional" means open answers.
    confirmed: ['noch nicht bestätigt', 'not confirmed yet'],
    ready: ['abgeschlossen', 'complete'],
    'review-required': ['Prüfung nötig', 'review needed'],
  },
  approvalStatus: {
    approved: ['freigegeben', 'approved'],
    'approved-by-external-manifest': ['freigegeben', 'approved'],
    'approved-for-customer-release': ['freigegeben', 'approved'],
    'approved-for-product-release': ['freigegeben', 'approved'],
    'approval-blocked': ['Freigabe ausstehend', 'approval pending'],
  },
  reviewReason: {
    'application-date-changed': ['Anwendungsdatum geändert', 'application date changed'],
    'attestation-predates-legal-source-baseline': [
      'Bestätigung älter als der aktuelle Rechtsstand',
      'confirmation predates the current legal status',
    ],
    'carried-forward-review-required': [
      'übernommene Bestätigung, erneut prüfen',
      'carried-forward confirmation, review again',
    ],
    'completion-layer-changed': ['Einordnung der Pflicht geändert', 'duty category changed'],
    'control-id-mismatch': ['Anforderung geändert', 'requirement changed'],
    'legal-layer-changed': ['Rechtsebene geändert', 'legal layer changed'],
    'legal-source-fingerprint-changed': ['Rechtsquelle geändert', 'legal source changed'],
    'legal-source-replaced': [
      'angenommene Fassung der Leitlinien der Kommission zu Art. 50 (ABl. C/2026/6005 vom 12. November 2026)',
      'adopted version of the Commission guidelines on Art. 50 (OJ C/2026/6005 of 12 November 2026)',
    ],
    'missing-attestation-metadata': [
      'Angaben zur Bestätigung fehlen',
      'confirmation details missing',
    ],
    'legal-source-review-required': ['Rechtsquelle prüfen', 'review the legal source'],
    'external-approval-required': ['Freigabe der Inhalte ausstehend', 'content approval pending'],
    'evidence-package-required': ['Nachweispaket erforderlich', 'evidence package required'],
    'legal-status-changed': ['Rechtsstand geändert', 'legal status changed'],
    'derived-field-mismatch': ['abgeleitete Angabe weicht ab', 'derived value differs'],
    'migration-default-requires-confirmation': [
      'übernommene Standardantwort bestätigen',
      'confirm the migrated default answer',
    ],
    'untrusted-imported-in-force-layer-ignored': [
      'importierter Rechtsstand nicht übernommen',
      'imported legal status not adopted',
    ],
    'incomplete-export-provenance-rebuilt': [
      'Rechtsstand neu ermittelt',
      'legal status re-derived',
    ],
    'untrusted-export-provenance-rebuilt': ['Rechtsstand neu ermittelt', 'legal status re-derived'],
    'source-updated': ['Quelle aktualisiert', 'source updated'],
  },
});

const FALLBACK = Object.freeze({
  reviewReason: ['weiterer Prüfhinweis', 'further review note'],
  default: ['nicht zugeordnet', 'not assigned'],
});

/**
 * Label of one token in the export language. Unknown tokens never surface as
 * such: they read as a neutral "not assigned" (or "further review note" for
 * review reasons) so a new internal token cannot reach an exported file.
 */
export function aiActTokenLabel(kind, token, lang = 'de') {
  // Cell values start with a capital letter, like every other value in the workbook.
  return capitalized(tokenLabel(kind, token, lang));
}

const capitalized = (label) => label.charAt(0).toUpperCase() + label.slice(1);

/** The label with the spelling it has inside a sentence. */
function tokenLabel(kind, token, lang) {
  const raw = String(token ?? '').trim();
  if (!raw) return '';
  const index = lang === 'en' ? 1 : 0;
  const pdfLabel = formatAiActPdfPublicStatus(raw, lang);
  if (kind !== 'reviewReason' && pdfLabel !== formatAiActPdfPublicStatus('', lang)) return pdfLabel;
  const entry = LABELS[kind]?.[raw];
  return (entry || FALLBACK[kind] || FALLBACK.default)[index];
}

/** Token of the completion layer of a requirement; without a fixed start date the state replaces it. */
export function completionLayerToken(item) {
  if (item.startDateOpen) return 'start-date-open';
  if (item.scopeOpen) return 'scope-open';
  return item.designChangeOnly ? 'design-change-only' : item.completionLayer;
}

/**
 * Start dates of a group that falls under both annexes, [] for any other group. As on the obligations
 * page, both are named until the legal review has settled which one governs.
 */
export const annexStartDates = (info) =>
  ['classificationRequired', 'requiresLegalReview'].includes(info?.status)
    ? (info.dualStatutoryBaselines || []).filter(Boolean)
    : [];

/** "Annex III: 2 December 2027, Annex I product: 2 August 2028", '' without such dates. */
export const annexStartDatesText = (info, lang) =>
  annexStartDates(info)
    .map((baseline) => {
      const annex = baseline.kind === 'annexIProduct' ? 'AnnexIProduct' : 'AnnexIII';
      const day = lang === 'en' ? baseline.labelEn : baseline.labelDe;
      return `${tFor(`euAiAct.deadline${annex}`, lang)}: ${day}`;
    })
    .join(', ');

/**
 * Legal effect and category of a requirement, one label per line. Current law is named by its binding
 * effect only; a state that leaves the applicability open stands alone.
 */
export function requirementEffectText(item, lang) {
  if (item.scopeOpen) return aiActTokenLabel('completionLayer', 'scope-open', lang);
  const isCurrent = ['current-law', 'in-force'].includes(item.legalLayer);
  return [
    !(isCurrent && item.bindingLevel) && aiActTokenLabel('legalLayer', item.legalLayer, lang),
    aiActTokenLabel('bindingLevel', item.bindingLevel, lang),
    aiActTokenLabel('completionLayer', completionLayerToken(item), lang),
    item.completionRequired === false &&
      (lang === 'en'
        ? 'Voluntary, excluded from mandatory progress'
        : 'Freiwillig, nicht im Pflichtfortschritt'),
  ]
    .filter((label, idx, all) => label && all.indexOf(label) === idx)
    .join('\n');
}

/** Review reasons ("ref:reason" or "reason") as one readable, de-duplicated list. */
export function aiActReviewReasonsLabel(reasons, lang = 'de') {
  const list = Array.isArray(reasons) ? reasons : listEntries(reasons || '', '|');
  const labels = list
    .map((reason) => String(reason || '').trim())
    .filter(Boolean)
    .map((reason) => tokenLabel('reviewReason', reason.split(':').pop(), lang));
  // Inside the list every entry keeps its own spelling: German nouns stay capitalized.
  return capitalized([...new Set(labels)].join(', '));
}

/** Every token this table labels (test helper: none may appear as a cell). */
export function aiActLabelTokens() {
  return Object.values(LABELS).flatMap((table) => Object.keys(table));
}

// English annotations the content packages carry inside article references
// ("Art. 4 (Digital Omnibus replacement)", "Recital 47", "Annex IV, 1"). The
// content stays unchanged (approved, fingerprinted); a German export shows
// the German reading of these fixed phrases. Article numbers and
// source designations are kept as they are.
const ARTICLE_REF_DE = Object.freeze([
  [/\(Digital Omnibus replacement\)/g, '(neu gefasst durch den Digital Omnibus)'],
  [/\(Digital Omnibus amendment\)/g, '(geändert durch den Digital Omnibus)'],
  [/Commission AI Literacy Q&A/g, 'Fragen und Antworten der Kommission zur KI-Kompetenz'],
  [
    /EU Code of Practice on marking and labelling/g,
    'EU-Verhaltenskodex zur Kennzeichnung KI-generierter Inhalte',
  ],
  [/\bSection (\d+)/g, 'Abschnitt $1'],
  [/\bthird para\.\s*\(([a-z])\)/g, 'Unterabs. 3 Buchst. $1'],
  [/\bRecital (\d+)/g, 'Erwägungsgrund $1'],
  [/\bAnnex ([IVX]+)/g, 'Anhang $1'],
  [/\bRegulation \(EU\)/g, 'Verordnung (EU)'],
  [/\bRecommendation (\d{4}\/\d+)\/EC\b/g, 'Empfehlung $1/EG'],
]);

// "Art. 9(2)(c),(d)" is cited "Art. 9 Abs. 2 Buchst. c, d" in German. The article with the
// definitions (Art. 3, in the GDPR Art. 4) counts numbers instead of paragraphs.
const CITATION =
  /\bArt\.[ \u00a0]?(\d+[a-z]?)((?:\(\w{1,4}\))+)((?:\s?(?:,|\/|-|\u2013|und|oder|bis)\s?\(\w{1,4}\))*)(?=(\s?(?:GDPR|DSGVO))?)/g;
const ROMAN = /^(?:i{1,3}|iv|vi{0,3}|ix|x)$/;
function germanCitation(_, article, groups, more, gdpr) {
  const numbered = article === (gdpr ? '4' : '3');
  const parts = groups.match(/\w+/g).map((part, i, all) => {
    if (/^\d/.test(part)) return `${numbered ? 'Nr.' : 'Abs.'} ${part}`;
    return `${ROMAN.test(part) && /^[a-z]/.test(all[i - 1] || '') ? 'Ziffer' : 'Buchst.'} ${part}`;
  });
  const rest = more.replace(/\s?(,|\/|-|\u2013|und|oder|bis)\s?\((\w+)\)/g, (__, by, part) => {
    if (by === '/') return `/${part}`;
    if (by === ',') return `, ${part}`;
    return ` ${/^[-\u2013]$/.test(by) ? 'bis' : by} ${part}`;
  });
  return `Art. ${article} ${parts.join(' ')}${rest}`;
}

/** Article reference in the export language (German readings of fixed annotations and citations). */
export function localizeAiActArticleRef(value, lang = 'de') {
  const text = String(value ?? '');
  if (!text || lang === 'en') return text;
  return ARTICLE_REF_DE.reduce(
    (acc, [pattern, replacement]) => acc.replace(pattern, replacement),
    text,
  ).replace(CITATION, germanCitation);
}
