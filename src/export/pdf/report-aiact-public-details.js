/**
 * Public, human-readable requirement details for EU AI Act PDF reports.
 *
 * Stable control IDs, machine status tokens, source fingerprints and review
 * reason codes belong to the structured audit exports (project file/XLSX).
 * The standard PDF is a reader-facing report and therefore exposes only the
 * resulting, localized meaning plus the evidence note exactly as recorded.
 */

import { localizeBundledEuAiActDemoEvidenceNote } from '../../data/eu-ai-act/evidence-i18n.js';

const PUBLIC_COPY = Object.freeze({
  de: Object.freeze({
    voluntary: 'Freiwillige Umsetzungshilfe; nicht Teil des verpflichtenden Fortschritts.',
    revalidation: 'Erneute Prüfung nach einer Rechts- oder Quellenänderung erforderlich.',
    evidenceRecorded: 'Nachweisnotiz (wie erfasst)',
    evidenceMissing: 'Nachweis noch nicht erfasst.',
    statusUnknown: 'Status nicht verfügbar',
    reviewSummaryNone: 'Keine offenen Prüffeststellungen erfasst.',
    reviewSummaryFindings: (count) =>
      `${count} ${count === 1 ? 'Prüffeststellung' : 'Prüffeststellungen'} erfasst.`,
    reviewSummaryDefaults: (count) =>
      `${count} ${count === 1 ? 'übernommene Standardantwort ist' : 'übernommene Standardantworten sind'} zu bestätigen.`,
  }),
  en: Object.freeze({
    voluntary: 'Voluntary implementation support; excluded from mandatory progress.',
    revalidation: 'Revalidation required after a legal or source change.',
    evidenceRecorded: 'Evidence note (as recorded)',
    evidenceMissing: 'Evidence not yet captured.',
    statusUnknown: 'Status unavailable',
    reviewSummaryNone: 'No open review findings recorded.',
    reviewSummaryFindings: (count) =>
      `${count} review ${count === 1 ? 'finding' : 'findings'} recorded.`,
    reviewSummaryDefaults: (count) =>
      `${count} migrated default ${count === 1 ? 'answer requires' : 'answers require'} confirmation.`,
  }),
  fr: Object.freeze({
    voluntary: "Aide volontaire à la mise en œuvre ; exclue de l'avancement obligatoire.",
    revalidation: 'Nouvelle validation requise après une modification juridique ou de la source.',
    evidenceRecorded: 'Note de preuve (telle que saisie)',
    evidenceMissing: 'Preuve pas encore saisie.',
    statusUnknown: 'Statut indisponible',
    reviewSummaryNone: 'Aucun constat de révision ouvert enregistré.',
    reviewSummaryFindings: (count) =>
      `${count} ${count === 1 ? 'constat de révision enregistré' : 'constats de révision enregistrés'}.`,
    reviewSummaryDefaults: (count) =>
      `${count} ${count === 1 ? 'réponse par défaut migrée doit' : 'réponses par défaut migrées doivent'} être confirmée${count === 1 ? '' : 's'}.`,
  }),
});

// Reader-facing wording. The content approval is named without release-process terms, and the
// machine token `confirmed` of the classification review only means "no open review finding": the
// assessment holds no confirmation by a person, so the report calls the classification preliminary.
const PUBLIC_STATUS = Object.freeze({
  de: Object.freeze({
    'in-force': 'In Kraft',
    'operative-compliance': 'Operative Pflichterfüllung',
    'adopted-future': 'Beschlossen; künftig anwendbar',
    'future-readiness': 'Vorsorge für künftige Anwendbarkeit',
    'legal-source-review-required': 'Prüfung der Rechtsquellen erforderlich',
    'approval-blocked': 'Freigabe ausstehend',
    approved: 'Freigegeben',
    'approved-for-product-release': 'Freigegeben',
    'approved-by-external-manifest': 'Freigegeben',
    confirmed: 'Vorläufig, nicht bestätigt',
    'review-required': 'Prüfung erforderlich',
    verified: 'Verifiziert',
    pending: 'Ausstehend',
  }),
  en: Object.freeze({
    'in-force': 'In force',
    'operative-compliance': 'Operative compliance',
    'adopted-future': 'Adopted; applicable in the future',
    'future-readiness': 'Readiness for future applicability',
    'legal-source-review-required': 'Legal-source review required',
    'approval-blocked': 'Approval pending',
    approved: 'Approved',
    'approved-for-product-release': 'Approved',
    'approved-by-external-manifest': 'Approved',
    confirmed: 'Preliminary, not confirmed',
    'review-required': 'Review required',
    verified: 'Verified',
    pending: 'Pending',
  }),
  fr: Object.freeze({
    'in-force': 'En vigueur',
    'operative-compliance': 'Conformité opérationnelle',
    'adopted-future': "Adopté ; applicable à l'avenir",
    'future-readiness': "Préparation à l'applicabilité future",
    'legal-source-review-required': 'Révision des sources juridiques requise',
    'approval-blocked': 'Non approuvé',
    approved: 'Approuvé',
    'approved-for-product-release': 'Approuvé',
    'approved-by-external-manifest': 'Approuvé',
    confirmed: 'Provisoire, non confirmé',
    'review-required': 'Révision requise',
    verified: 'Vérifié',
    pending: 'En attente',
  }),
});

function clean(value) {
  return String(value ?? '').trim();
}

function pickLocale(locale) {
  const normalized = clean(locale).toLowerCase();
  return normalized === 'en' || normalized === 'fr' ? normalized : 'de';
}

function normalizeStatus(value) {
  return clean(value).toLowerCase().replace(/_/g, '-');
}

export function formatAiActPdfPublicStatus(value, locale = 'de') {
  const pickedLocale = pickLocale(locale);
  const status = normalizeStatus(value);
  if (!status) return PUBLIC_COPY[pickedLocale].statusUnknown;
  return PUBLIC_STATUS[pickedLocale][status] || PUBLIC_COPY[pickedLocale].statusUnknown;
}

export function formatAiActPdfPublicStatusList(values, locale = 'de') {
  const labels = (Array.isArray(values) ? values : [values])
    .map((value) => formatAiActPdfPublicStatus(value, locale))
    .filter((value, index, all) => value && all.indexOf(value) === index);
  return labels.join(' · ') || PUBLIC_COPY[pickLocale(locale)].statusUnknown;
}

/**
 * Reader-facing content approval. The combined release-readiness status may
 * also contain legal-source findings and therefore must not be shown under a
 * "Content approval" label.
 */
export function formatAiActPdfContentApproval(provenance = {}, locale = 'de') {
  return formatAiActPdfPublicStatus(
    provenance.contentAssurance?.contentApprovalStatus ||
      provenance.contentAssurance?.approvalStatus ||
      provenance.approvalStatus,
    locale,
  );
}

/**
 * Summarizes fail-closed classification review metadata without publishing
 * internal reason codes or questionnaire IDs in the reader-facing PDF.
 */
export function summarizeAiActPdfClassificationReview(
  { reasons = [], migrationDefaultQuestionIds = [] } = {},
  locale = 'de',
) {
  const copy = PUBLIC_COPY[pickLocale(locale)];
  const findingCount = new Set((Array.isArray(reasons) ? reasons : []).map(clean).filter(Boolean))
    .size;
  const migratedDefaultCount = new Set(
    (Array.isArray(migrationDefaultQuestionIds) ? migrationDefaultQuestionIds : [])
      .map(clean)
      .filter(Boolean),
  ).size;
  const parts = [];
  if (findingCount) parts.push(copy.reviewSummaryFindings(findingCount));
  if (migratedDefaultCount) parts.push(copy.reviewSummaryDefaults(migratedDefaultCount));
  return parts.join(' ') || copy.reviewSummaryNone;
}

export function isAiActPdfRevalidationRequired(item = {}) {
  return (
    item.attestationReviewRequired === true ||
    item.reviewRequired === true ||
    item.carriedForwardReviewRequired === true ||
    item.sourceReviewRequired === true ||
    item.attestationStatus === 'review-required'
  );
}

/**
 * User-authored evidence remains untouched. The bundled fictional learning
 * example is product copy, however, and therefore follows the report locale.
 */
export function formatAiActPdfEvidenceNote(item = {}, locale = 'de') {
  const note = clean(item.evidenceNote);
  const language = pickLocale(locale);
  if (language === 'fr') return note;
  return localizeBundledEuAiActDemoEvidenceNote(
    note,
    clean(item.evidenceKey || item.evidence?.key),
    language,
  );
}

/**
 * Builds the optional secondary line for a requirement in the standard PDF.
 * User-authored evidence notes are not translated because they are assessment
 * records; only the exact bundled demo prefix is localized above.
 */
export function buildAiActPdfRequirementDescription(item = {}, locale = 'de') {
  const copy = PUBLIC_COPY[pickLocale(locale)];
  const parts = [];

  if (item.completionRequired === false) {
    parts.push(copy.voluntary);
  }

  if (isAiActPdfRevalidationRequired(item)) {
    parts.push(copy.revalidation);
  }

  const evidenceNote = formatAiActPdfEvidenceNote(item, locale);
  const hasEvidenceField = Boolean(
    clean(item.evidenceKey) ||
    clean(item.evidence?.key) ||
    clean(item.evidence?.label) ||
    evidenceNote,
  );
  if (evidenceNote) {
    parts.push(`${copy.evidenceRecorded}: ${evidenceNote}`);
  } else if (hasEvidenceField) {
    parts.push(copy.evidenceMissing);
  }

  return parts.join(' · ');
}
