/**
 * @file Compact, fail-closed threat-reference projection for exports.
 *
 * The reviewed evidence model intentionally remains richer than this view.
 * Exported artifacts retain the three required identity fields:
 * framework, framework version and official identifier. Publications that
 * need an explicit distinction add the stable optional pair publicationId and
 * publicationLabel. Unresolved/custom submissions are omitted rather than
 * rendered as official references with blank identity fields.
 */

import {
  getReferenceEvidenceDocument,
  listThreatReferenceEvidence,
} from '../data/threats/index.js';
import { getReferencePublicationIdentity } from '../data/threats/reference-publication-identity.js';

// Official identifiers that are technical camelCase keys (CoSAI Risk Map:
// "riskDataPoisoning") do not read on their own. Exports show them with their
// official title in front ("Data Poisoning (riskDataPoisoning)"), as the
// interface tags show the title (threat-framework-tags.js). The compact row
// itself keeps the bare identifier; only the human-readable cell changes.
const TECHNICAL_IDENTIFIER = /^[a-z]+[A-Z][A-Za-z0-9]*$/;
let officialTitlesByIdentifier = null;

function officialTitleOfTechnicalIdentifier(identifier) {
  if (!officialTitlesByIdentifier) {
    officialTitlesByIdentifier = new Map();
    for (const reference of Object.values(getReferenceEvidenceDocument()?.references || {})) {
      const id = clean(reference?.officialIdentifier);
      const title = clean(reference?.officialTitle);
      if (title && TECHNICAL_IDENTIFIER.test(id)) officialTitlesByIdentifier.set(id, title);
    }
  }
  return officialTitlesByIdentifier.get(identifier) || '';
}

/** Readable identifier cell: technical keys get their official title in front. */
export function referenceEvidenceDisplayIdentifier(row) {
  const identifier = clean(row?.officialIdentifier);
  if (!TECHNICAL_IDENTIFIER.test(identifier)) return identifier;
  const title = officialTitleOfTechnicalIdentifier(identifier);
  return title ? `${title} (${identifier})` : identifier;
}

// One set of column names for the reference tables of every export (PDF,
// Word, the AI Risk Check workbook, the comparison workbook).
// German names without anglicisms; the AI Risk Check workbook takes its
// reference columns from here as well, so the two workbooks cannot drift.
const COPY = Object.freeze({
  de: Object.freeze({
    framework: 'Rahmenwerk',
    publication: 'Veröffentlichung',
    sourceDocument: 'Quelldokument',
    frameworkVersion: 'Version',
    officialIdentifier: 'Offizielle Kennung',
    threatId: 'Kennung',
    threat: 'Bedrohung',
    referenceSet: 'Referenzstand',
    current: 'Aktuell',
    baseline: 'Basis',
  }),
  en: Object.freeze({
    framework: 'Framework',
    publication: 'Publication',
    sourceDocument: 'Source document',
    frameworkVersion: 'Version',
    officialIdentifier: 'Official identifier',
    threatId: 'ID',
    threat: 'Threat',
    referenceSet: 'Reference set',
    current: 'Current',
    baseline: 'Baseline',
  }),
});

function clean(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function referenceEvidenceLanguage(language) {
  return String(language || '')
    .toLowerCase()
    .startsWith('en')
    ? 'en'
    : 'de';
}

export function referenceEvidenceLabels(language) {
  return COPY[referenceEvidenceLanguage(language)];
}

export function referenceEvidencePublicationTitle(row, language) {
  return clean(getReferencePublicationIdentity(row?.publicationId, language)?.publicationTitle);
}

function compactOfficialReference(evidence) {
  if (!evidence || typeof evidence !== 'object') return null;
  const framework = clean(evidence.framework);
  const frameworkVersion = clean(evidence.frameworkVersion);
  const officialIdentifier = clean(evidence.officialIdentifier);
  if (![framework, frameworkVersion, officialIdentifier].every(Boolean)) return null;

  const publicationId = clean(evidence.publicationId);
  const publicationLabel = clean(evidence.publicationLabel);
  return {
    framework,
    ...(publicationId && publicationLabel ? { publicationId, publicationLabel } : {}),
    frameworkVersion,
    officialIdentifier,
  };
}

/**
 * Return only exact, reviewed official references for one non-custom threat.
 * No raw mapping value or evidence/review metadata crosses this boundary.
 */
export function buildThreatReferenceEvidenceRows(threat, options = {}) {
  if (!threat || threat.custom === true) return [];
  const language = referenceEvidenceLanguage(options.language);
  return listThreatReferenceEvidence(threat, { language })
    .map((mapping) => compactOfficialReference(mapping?.evidence))
    .filter(Boolean);
}

/** Ordered label/value fields shared by both PDF renderers. */
export function referenceEvidenceDisplayFields(row, language) {
  const labels = referenceEvidenceLabels(language);
  return [
    { label: labels.framework, value: clean(row?.framework) },
    { label: labels.publication, value: clean(row?.publicationLabel) },
    { label: labels.sourceDocument, value: referenceEvidencePublicationTitle(row, language) },
    { label: labels.frameworkVersion, value: clean(row?.frameworkVersion) },
    { label: labels.officialIdentifier, value: referenceEvidenceDisplayIdentifier(row) },
  ].filter((field) => field.value);
}

/**
 * Localized flat row for a workbook reference sheet. Threat identity and the
 * compare side are row context. The human-readable publication label is a
 * separate column when the compact reference carries one.
 */
export function referenceEvidenceWorkbookRow(row, context = {}, language) {
  const labels = referenceEvidenceLabels(language);
  return {
    [labels.threatId]: clean(context.threatId),
    [labels.threat]: clean(context.threatName),
    [labels.referenceSet]: context.referenceSet === 'baseline' ? labels.baseline : labels.current,
    [labels.framework]: clean(row?.framework),
    [labels.publication]: clean(row?.publicationLabel),
    [labels.frameworkVersion]: clean(row?.frameworkVersion),
    [labels.officialIdentifier]: referenceEvidenceDisplayIdentifier(row),
  };
}
