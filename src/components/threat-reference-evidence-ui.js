/**
 * @file UI-only projection for threat framework references.
 *
 * The assessment and the catalogue workbench intentionally show richer
 * reference context than exports. Keep this projection separate from
 * `src/export/reference-evidence-view.js` so export compaction cannot remove
 * useful in-app context or re-introduce internal review metadata into the UI.
 */

import {
  getOfficialReference,
  getReferenceDocument,
  getReferenceEvidenceDocument,
  listThreatReferenceEvidence,
} from '../data/threats/index.js';
import { displayFrameworkLabel, getDisplayFramework } from '../data/threats/mappings.js';

const COPY = Object.freeze({
  de: Object.freeze({
    framework: 'Rahmenwerk',
    publication: 'Veröffentlichung',
    frameworkVersion: 'Version',
    submittedMapping: 'Katalogzuordnung',
    officialIdentifier: 'Offizielle Kennung',
    officialContent: 'Offizieller Titel und Inhalt',
    relationType: 'Bezug',
    relationBasis: 'Begründung des Bezugs',
    applicability: 'Anwendbarkeit',
    sourceDocument: 'Quelldokument',
    sourceVersion: 'Quellenversion',
    sourcePublicationDate: 'Veröffentlichungsdatum',
    sourceLocator: 'Fundstelle',
    lastReview: 'Letzte Prüfung',
    status: 'Status',
    statusVerified: 'Geprüft und freigegeben',
    statusProposal: 'Vorschlag, nicht freigegeben',
    statusPrimaryVerified: 'An der Primärquelle geprüft, fachliche Freigabe ausstehend',
    primaryCheck: 'Primärquellenprüfung',
    primaryCheckFinding: 'Prüfbefund',
    primaryCheckLocator: 'Geprüfte Fundstelle',
    verdictConfirmed: 'bestätigt',
    verdictCorrected: 'korrigiert',
    statusStale: 'Für frühere Textfassung geprüft, Neubindung offen',
    removalProposed: 'Entfernung vorgeschlagen, nicht entschieden',
    proposalCheck: 'Prüfvermerk des Vorschlags',
    proposalCount: 'Primärquelle geprüft, Freigabe ausstehend',
    verifiedCount: 'Geprüft',
  }),
  en: Object.freeze({
    framework: 'Framework',
    publication: 'Publication',
    frameworkVersion: 'Version',
    submittedMapping: 'Catalogue mapping',
    officialIdentifier: 'Official identifier',
    officialContent: 'Official title and content',
    relationType: 'Relation',
    relationBasis: 'Rationale for the relation',
    applicability: 'Applicability',
    sourceDocument: 'Source document',
    sourceVersion: 'Source version',
    sourcePublicationDate: 'Publication date',
    sourceLocator: 'Location',
    lastReview: 'Last check',
    status: 'Status',
    statusVerified: 'Verified and approved',
    statusProposal: 'Proposal, not approved',
    statusPrimaryVerified: 'Checked against the primary source, expert approval pending',
    primaryCheck: 'Primary source check',
    primaryCheckFinding: 'Check finding (German)',
    primaryCheckLocator: 'Checked location',
    verdictConfirmed: 'confirmed',
    verdictCorrected: 'corrected',
    statusStale: 'Verified for an earlier text version, re-binding open',
    removalProposed: 'Removal proposed, not decided',
    proposalCheck: 'Proposal check note',
    proposalCount: 'Primary source checked, approval pending',
    verifiedCount: 'Verified',
  }),
});

function languageKey(language) {
  return String(language || '')
    .toLowerCase()
    .startsWith('en')
    ? 'en'
    : 'de';
}

function clean(value) {
  return String(value ?? '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Format evidence dates for the visible application locale without changing
 * the canonical ISO values stored in the evidence model.
 */
export function formatThreatReferenceDate(value, language) {
  const normalized = clean(value);
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(normalized);
  if (monthMatch) {
    const [, year, month] = monthMatch;
    const numericMonth = Number(month);
    if (numericMonth >= 1 && numericMonth <= 12) {
      return languageKey(language) === 'de' ? `${month}.${year}` : `${month}/${year}`;
    }
    return normalized;
  }

  const match = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(normalized);
  if (!match) return normalized;

  const [, year, month, day] = match;
  const date = new Date(`${year}-${month}-${day}T00:00:00Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() + 1 !== Number(month) ||
    date.getUTCDate() !== Number(day)
  ) {
    return normalized;
  }

  return new Intl.DateTimeFormat(languageKey(language) === 'de' ? 'de-DE' : 'en-GB', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

function officialContent(evidence) {
  const title = clean(evidence?.officialTitle);
  const shortContent = clean(evidence?.officialShortContent);
  // Title and content joined by a colon: the UI text rules allow no dash as separator.
  if (title && shortContent && title !== shortContent) return `${title}: ${shortContent}`;
  return title || shortContent;
}

export function threatReferenceEvidenceUiLabels(language) {
  return COPY[languageKey(language)];
}

/**
 * Build the rich, user-facing UI rows for one threat.
 *
 * Internal verification actors, review artefacts and approval workflow state
 * are deliberately absent. The two dates are retained because they tell users
 * how current a reference is without exposing internal review operations.
 */
export function buildThreatReferenceEvidenceUiRows(threat, options = {}) {
  const language = languageKey(options.language);

  return listThreatReferenceEvidence(threat, { language }).flatMap((mapping) => {
    const evidence = mapping.evidence;
    if (!evidence) return [];

    const sourceAuthority = clean(evidence.sourceAuthority);
    const sourceTitle = clean(evidence.sourceTitle);
    return [
      {
        resolved: true,
        frameworkId: clean(evidence.frameworkId),
        framework: clean(evidence.framework),
        publicationId: clean(evidence.publicationId),
        publicationDisplayId: clean(evidence.publicationDisplayId),
        publicationShortTitle: clean(evidence.publicationShortTitle),
        publicationYear: clean(evidence.publicationYear),
        publicationLabel: clean(evidence.publicationLabel),
        frameworkVersion: clean(evidence.frameworkVersion),
        submittedMapping: clean(mapping.clause),
        officialIdentifier: clean(evidence.officialIdentifier),
        officialContent: officialContent(evidence),
        relationType: clean(evidence.relationTypeLabel || evidence.relationType),
        relationBasis: clean(evidence.relationBasis),
        applicability: clean(evidence.applicability),
        sourceDocument: [sourceAuthority, sourceTitle].filter(Boolean).join(': '),
        sourceVersion: clean(evidence.sourceVersion),
        sourcePublicationDate: formatThreatReferenceDate(evidence.sourcePublicationDate, language),
        primarySourceUrl: clean(evidence.sourceUrl),
        sourceLocator: clean(evidence.sourceLocator),
        verifiedAt: formatThreatReferenceDate(evidence.verifiedAt, language),
      },
    ];
  });
}

function localizedText(value, language) {
  if (value && typeof value === 'object') return clean(value[language] || value.en || value.de);
  return clean(value);
}

function relationKey(threatId, frameworkId, clause) {
  return `${clean(threatId)}|${clean(frameworkId)}|${clean(clause)}`;
}

// A proposal cites either a new document of the proposals file or an
// already verified source document (read-only, for its bibliographic data).
function proposalDocument(proposals, documentId) {
  const proposed = (Array.isArray(proposals?.documents) ? proposals.documents : []).find(
    (document) => document.documentId === documentId,
  );
  return proposed || getReferenceDocument(documentId);
}

/**
 * Build the complete reference display of one threat: every verified relation
 * (unchanged rows of buildThreatReferenceEvidenceUiRows, marked when a
 * removal is proposed) followed by every proposed relation of the reference
 * proposals. The caller
 * passes the proposals document, so product builds that never import it keep
 * their bundle and their verified-only display. A proposal row is never
 * `resolved`. Relations checked against the primary source (relation status
 * `primary-verified`) carry `status: 'primary-verified'` and the localized
 * label "checked against the primary source, expert approval pending" plus the
 * primary check (verdict, date, finding, checked location); any other relation
 * of the file carries `status: 'proposal'` ("proposal, not approved").
 * Neither has review dates because nothing was approved. Verified evidence and
 * its approval schema are not touched.
 */
export function buildThreatReferenceDisplayRows(threat, options = {}) {
  const language = languageKey(options.language);
  const labels = COPY[language];
  const proposals = options.proposals || null;
  const threatId = clean(threat?.id);
  const removals = new Map(
    (Array.isArray(proposals?.removalProposals) ? proposals.removalProposals : [])
      .filter((row) => row.threatId === threatId)
      .map((row) => [relationKey(row.threatId, row.frameworkId, row.clause), row]),
  );

  const markRemoval = (row) => {
    const removal = removals.get(relationKey(threatId, row.frameworkId, row.submittedMapping));
    return {
      ...row,
      removalProposed: Boolean(removal),
      removalLabel: removal ? labels.removalProposed : '',
      removalReason: removal ? clean((removal.reasons || []).join(' ')) : '',
    };
  };
  const verified = buildThreatReferenceEvidenceUiRows(threat, { language }).map((row) =>
    markRemoval({ ...row, status: 'verified', statusLabel: labels.statusVerified }),
  );

  // Catalogue mappings whose verified relation no longer resolves because the
  // threat text changed (semantic binding of the evidence version is stale).
  // Shown read-only with their recorded evidence and an explicit status; they
  // are not treated as verified for the current text.
  const evidenceDocument = getReferenceEvidenceDocument();
  const stale = listThreatReferenceEvidence(threat, { language })
    .filter((mapping) => !mapping.evidence)
    .flatMap((mapping) => {
      const relation = (evidenceDocument?.relations || []).find(
        (item) =>
          relationKey(item.threatId, item.frameworkId, item.clause) ===
          relationKey(threatId, mapping.frameworkId, mapping.clause),
      );
      if (!relation) return [];
      const reference = getOfficialReference(relation.referenceId);
      const document = reference ? getReferenceDocument(reference.documentId) : null;
      return [
        markRemoval({
          resolved: false,
          status: 'verified-stale',
          statusLabel: labels.statusStale,
          frameworkId: clean(relation.frameworkId),
          framework: localizedText(reference?.framework, language) || clean(relation.frameworkId),
          publicationLabel: localizedText(document?.publicationDisplayId, language),
          frameworkVersion: clean(reference?.frameworkVersion),
          submittedMapping: clean(relation.clause),
          officialIdentifier: clean(reference?.officialIdentifier),
          officialContent: officialContent({
            officialTitle: localizedText(reference?.officialTitle, language),
            officialShortContent: localizedText(reference?.officialShortContent, language),
          }),
          relationType: clean(relation.relationType),
          relationBasis: localizedText(relation.relationBasis, language),
          applicability: localizedText(relation.applicability, language),
          sourceDocument: [clean(document?.authority), localizedText(document?.title, language)]
            .filter(Boolean)
            .join(': '),
          sourceVersion: clean(document?.version),
          sourcePublicationDate: formatThreatReferenceDate(document?.publicationDate, language),
          primarySourceUrl: clean(document?.url),
          sourceLocator: localizedText(reference?.sourceLocator, language),
          verifiedAt: formatThreatReferenceDate(
            relation.verifiedAt || reference?.verifiedAt,
            language,
          ),
        }),
      ];
    });

  const proposed = (Array.isArray(proposals?.relations) ? proposals.relations : [])
    .filter((relation) => relation.threatId === threatId)
    .map((relation) => {
      const framework = getDisplayFramework(relation.frameworkId);
      const document = proposalDocument(proposals, relation.documentId);
      const check = relation.proposalCheck || {};
      const primary = relation.status === 'primary-verified' ? relation.primaryCheck || {} : null;
      const verdict =
        { confirmed: labels.verdictConfirmed, corrected: labels.verdictCorrected }[
          primary?.verdict
        ] || '';
      return {
        resolved: false,
        status: primary ? 'primary-verified' : 'proposal',
        statusLabel: primary ? labels.statusPrimaryVerified : labels.statusProposal,
        removalProposed: false,
        removalLabel: '',
        removalReason: '',
        frameworkId: clean(relation.frameworkId),
        framework: displayFrameworkLabel(relation.frameworkId, options.translate),
        frameworkCssClass: clean(framework?.cssClass),
        frameworkDetailOnly: Boolean(framework?.detailOnly),
        publicationLabel: localizedText(
          document?.publicationDisplayId || document?.title,
          language,
        ),
        frameworkVersion: clean(document?.version || framework?.version),
        submittedMapping: clean(relation.clause),
        officialIdentifier: clean(relation.clause),
        officialContent: clean(relation.referenceTitle),
        relationType: clean(relation.relationType),
        relationBasis: localizedText(relation.relationBasis, language),
        applicability: localizedText(relation.applicability, language),
        sourceDocument: [clean(document?.authority), clean(document?.title)]
          .filter(Boolean)
          .join(': '),
        sourceVersion: clean(document?.version),
        sourcePublicationDate: formatThreatReferenceDate(document?.publicationDate, language),
        primarySourceUrl: clean(document?.url),
        sourceLocator: clean(relation.sourceLocator),
        proposalCheck: [
          clean(check.checkedVia),
          formatThreatReferenceDate(check.retrievedAt, language),
        ]
          .filter(Boolean)
          .join(', '),
        primaryCheck: primary
          ? [verdict, formatThreatReferenceDate(primary.checkedAt, language)]
              .filter(Boolean)
              .join(', ')
          : '',
        primaryCheckFinding: clean(primary?.finding),
        primaryCheckLocator: clean(primary?.evidenceLocator),
        verifiedAt: '',
      };
    });

  return {
    verified,
    stale,
    proposed,
    counts: {
      verified: verified.length,
      stale: stale.length,
      proposed: proposed.length,
      removalProposed: [...verified, ...stale].filter((row) => row.removalProposed).length,
    },
  };
}
