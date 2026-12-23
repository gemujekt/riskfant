/**
 * @file export/provenance-labels.js
 * Readable names for the technical identifiers of the threat catalog and the
 * risk model in generated documents.
 *
 * The product-internal identifiers ("riskfant.default", "riskfant-default",
 * "riskfant-additive-0-3", ...) stay the machine contract in JSON, project files
 * and the evidence package. Visible text (PDF, Word, SVG) names the catalog
 * and the model the way the interface does: "Standardkatalog",
 * "Standardmodell", "Matrix 3 \u00d7 3", "Kompaktmodell". An identifier that is not
 * known is shown without the internal product prefix.
 * @module export/provenance-labels
 */

import { tFor } from '../core/i18n.js';
import { formatExportDate } from './export-text-rules.js';

const CATALOG_KEYS = Object.freeze({
  'riskfant.default': 'export.provenance.catalog.default',
});

const RISK_MODEL_KEYS = Object.freeze({
  'riskfant-default': 'export.provenance.riskModel.standard',
  'iso-3x3': 'export.provenance.riskModel.matrix3x3',
  'riskfant-additive-0-3': 'export.provenance.riskModel.compact',
  'riskfant-additive-demo': 'export.provenance.riskModel.additiveDemo',
});

const INTERNAL_PREFIX = /^(?:riskfant|rkf)[.\-_:]?/i;

function lookup(key, lang, fallback) {
  const language = lang === 'en' ? 'en' : 'de';
  const value = key ? tFor(key, language) : '';
  return value && value !== key ? value : fallback;
}

/** Strip the internal product prefix from an unknown identifier. */
function neutralId(id) {
  const raw = String(id || '').trim();
  const stripped = raw.replace(INTERNAL_PREFIX, '');
  return stripped || raw.replace(/riskfant|rkf/gi, '').trim();
}

/**
 * Visible name of a threat catalog.
 * @param {string} id catalog identifier (e.g. "riskfant.default")
 * @param {'de'|'en'} lang
 * @param {string} [name] the catalog's own display name, used for custom catalogs
 */
export function catalogDisplayName(id, lang, name = '') {
  const key = CATALOG_KEYS[String(id || '').trim()];
  if (key) return lookup(key, lang, neutralId(id));
  if (name && !INTERNAL_PREFIX.test(name)) return name;
  return neutralId(id);
}

/** Visible name of a risk model identifier (e.g. "riskfant-default"). */
export function riskModelDisplayName(id, lang) {
  const key = RISK_MODEL_KEYS[String(id || '').trim()];
  if (key) return lookup(key, lang, neutralId(id));
  return neutralId(id);
}

const DATED_VERSION = /^((?:19|20)\d\d)\.(\d{1,2})\.(\d{1,2})(?:\.\d+)?$/;

/**
 * A content version in words. Catalog and legal packages
 * carry dated versions ("2026.11.07.1": date plus the revision of that day);
 * documents read them as the date, the way the interface shows the catalog
 * ("Stand 7. November 2026"). The exact version stays in the JSON exports and
 * the evidence package. Other versions (an own catalog "1.2") stay as written.
 * @param {unknown} version
 * @param {'de'|'en'} lang
 * @returns {{text:string, dated:boolean}}
 */
export function contentVersionText(version, lang) {
  const raw = String(version ?? '').trim();
  const m = raw.match(DATED_VERSION);
  if (!m) return { text: raw, dated: false };
  const text = formatExportDate(
    Number(m[1]),
    Number(m[2]),
    Number(m[3]),
    lang === 'en' ? 'en' : 'de',
  );
  return { text, dated: true };
}

/** The date of a dated content version in words, other versions unchanged. */
export function contentVersionLabel(version, lang) {
  return contentVersionText(version, lang).text;
}

/**
 * The verification code of a content fingerprint: the hex
 * value without the algorithm prefix ("fnv1a64:c372b9c57ccfd05e" reads
 * "c372b9c57ccfd05e"). Documents print it once, in the appendix "Dokument-
 * informationen", so a reader can match the report to the evidence package or
 * the JSON export, where the full value with its algorithm stays.
 * @param {unknown} fingerprint
 */
export function verificationCode(fingerprint) {
  return String(fingerprint ?? '')
    .trim()
    .replace(/^[a-z][a-z0-9-]*:/i, '');
}

/**
 * "Standardkatalog, Stand 7. November 2026": catalog name with its version,
 * a dated version in words.
 */
export function catalogWithVersion(id, version, lang) {
  const name = catalogDisplayName(id, lang);
  if (!version) return name;
  const { text, dated } = contentVersionText(version, lang);
  return tFor(
    dated ? 'export.provenance.catalogAsOf' : 'export.provenance.catalogWithVersion',
    lang === 'en' ? 'en' : 'de',
    { name, version: text },
  );
}
