/**
 * @file export/legal-source-text.js
 * Readable lines for the legal-source provenance block of the EU AI Act Check
 * reports (PDF appendix and Word section). The document names the
 * source by its title and the states in words, not by source keys
 * ("eu-ai-act-2024-1689"), raw status values ("verified", "review-required",
 * "approval-blocked", "in_force") or the snapshot type. The structured audit
 * export keeps all of them.
 * @module export/legal-source-text
 */

import { tFor } from '../core/i18n.js';
import { formatExportDateTime } from './export-text-rules.js';
import { verificationCode } from './provenance-labels.js';

const STATE_PREFIX = 'export.provenance.state.';

/** A raw state value in words ("review-required" -> "Pr\u00fcfung erforderlich"). */
export function provenanceStateLabel(value, lang) {
  const language = lang === 'en' ? 'en' : 'de';
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const key = `${STATE_PREFIX}${raw}`;
  const known = tFor(key, language);
  if (known && known !== key) return known;
  return raw.replace(/[_-]+/g, ' ');
}

function date(value, lang) {
  return formatExportDateTime(value, lang, { time: false }) || String(value || '');
}

const VERSION_KINDS = new Set([
  'last-updated',
  'final',
  'draft',
  'procedure-completed',
  'commission-opinion',
  'ai-board-assessment',
  'trilogue-agreement',
  'retrieved',
  'published',
  'plenary-vote',
  'council-final',
  'article-112-review',
]);

/**
 * The version of a legal source in words. Content packages record dated
 * versions as identifiers ("last-updated-2026-08-03"); the document reads
 * them as "Stand vom 3. August 2026" / "last updated 3 August 2026". Other versions
 * ("Version 2.1", "WP248 rev.01") stay.
 * @param {unknown} version
 * @param {'de'|'en'} lang
 */
export function legalSourceVersionLabel(version, lang) {
  const language = lang === 'en' ? 'en' : 'de';
  const raw = String(version ?? '').trim();
  const match = raw.match(/^([a-z][a-z0-9-]*?)-((?:19|20)\d\d-\d\d-\d\d)$/);
  if (!match) return raw;
  const kind = VERSION_KINDS.has(match[1]) ? match[1] : 'other';
  return tFor(`export.provenance.version.${kind}`, language, { date: date(match[2], language) });
}

/** "Pr\u00fcfkennung 5e77..." / "verification code 5e77...": checksum of a source document. */
export function legalSourceChecksum(sha256, lang) {
  const code = verificationCode(sha256);
  if (!code) return '';
  return tFor('export.provenance.source.checksum', lang === 'en' ? 'en' : 'de', { code });
}

/**
 * One readable line per legal source: title, version, publication date,
 * verification state, address and checksum. The source key is not shown.
 */
export function legalSourceLine(source, lang) {
  const language = lang === 'en' ? 'en' : 'de';
  const verification = source?.verification || {};
  const version = legalSourceVersionLabel(source?.version, language);
  const title = String(source?.title || version || '').trim();
  const parts = [title];
  if (version && version !== title) parts.push(version);
  if (source?.publicationDate) {
    parts.push(
      tFor('export.provenance.source.published', language, {
        date: date(source.publicationDate, lang),
      }),
    );
  }
  const state = provenanceStateLabel(verification.status, lang);
  if (verification.verifiedAt) {
    const checked = tFor('export.provenance.source.checked', language, {
      date: date(verification.verifiedAt, lang),
    });
    parts.push(state ? `${checked} (${state})` : checked);
  } else if (state) {
    parts.push(state);
  }
  if (source?.url) parts.push(source.url);
  if (source?.artifactUrl) parts.push(source.artifactUrl);
  // The checksum of the official document stays as its verification code: it
  // proves which publication the assessment used; the algorithm name stays in the JSON export.
  if (source?.sha256) parts.push(legalSourceChecksum(source.sha256, language));
  return parts.filter(Boolean).join(', ');
}
