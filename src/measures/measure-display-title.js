/**
 * @file measures/measure-display-title.js
 * Displayed title of a register measure. One derivation for the interface
 * (register, detail, register CSV) and the report documents (PDF and Word, via
 * export/catalog-measure-text.js), so the same measure carries the same title everywhere.
 *
 * A measure taken over from the threat catalog stores the catalog text in the language it was
 * created in. As long as the title is still that catalog text (in German or English), it is shown in
 * the requested language, like the catalog lists of the PDF report. The catalog mitigation is found
 * by its id (origin.catalogMitigationId, e.g. "T-010.mit.1") or, for measures without that id (project
 * files without it, demo data, the public export projection, which drops the id), by the title among
 * the mitigations of the linked threats. A title the catalog has reworded since then stays the title
 * under which the measure was planned and implemented, in the requested language. Titles changed by
 * the user stay as they are. Display only: the stored measure and all machine-readable exports keep
 * their title.
 */
import {
  profileControl,
  profileControlIdByTitle,
  profileControlTitle,
} from '../data/threats/profile-control.js';
import { tFor } from '../core/i18n.js';
import { listThreats } from '../data/threats/index.js';
import { formerMitigationLabelOf } from '../data/threats/mitigation-identity.js';

const LANGS = ['de', 'en'];
const norm = (s) =>
  String(s ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();

function labelOf(mitigation, language) {
  const keys = [mitigation?.labelKey, `threat.${mitigation?.id}`, `catalog.${mitigation?.id}`];
  for (const key of keys) {
    if (!key || key.endsWith('.undefined')) continue;
    const value = tFor(key, language);
    if (value && value !== key) return value;
  }
  return '';
}

// The register calls the title in its sort comparator and on every search input; without a cache
// each own measure without a catalog link scanned the whole catalog with several translation
// lookups per mitigation. Per active catalog (listThreats() keeps its array while the catalog is
// unchanged): an id index and the identifying texts per mitigation. Texts are cached only once both
// languages are loaded, so a dictionary loaded later is never missed.
let cache = { threats: null, byId: null, values: new WeakMap() };
function catalogCache(threats) {
  if (cache.threats !== threats) {
    const byId = new Map();
    for (const threat of threats)
      for (const m of threat?.recommendedMitigations || [])
        if (m?.id && !byId.has(m.id)) byId.set(m.id, m);
    cache = { threats, byId, values: new WeakMap() };
  }
  return cache;
}

/** Texts that identify a catalog mitigation: its stored label and both catalog labels. */
function candidateValues(mitigation) {
  const store = cache.values;
  if (mitigation && typeof mitigation === 'object' && store.has(mitigation))
    return store.get(mitigation);
  const labels = LANGS.map((l) => labelOf(mitigation, l));
  const values = [mitigation?.label, mitigation?.text, mitigation?.title, mitigation?.id, ...labels]
    .map(norm)
    .filter(Boolean);
  if (mitigation && typeof mitigation === 'object' && labels.every(Boolean))
    store.set(mitigation, values);
  return values;
}

function catalogThreats() {
  try {
    return listThreats() || [];
  } catch {
    return [];
  }
}

function linkedThreatIds(measure) {
  return new Set(
    (Array.isArray(measure?.links) ? measure.links : [])
      .filter((link) => link?.type === 'threat' && link.threatId != null)
      .map((link) => String(link.threatId)),
  );
}

/** Catalog mitigation behind a register measure (by id, otherwise by title), or null. */
export function catalogMitigationOf(measure) {
  const threats = catalogThreats();
  const { byId } = catalogCache(threats);
  const id = String(measure?.origin?.catalogMitigationId || '').trim();
  if (id) {
    const found = byId.get(id);
    if (found) return found;
    if (/^[A-Za-z0-9_-]+\.mit\.\d+$/.test(id)) return { id };
  }
  const title = norm(measure?.title);
  if (!title) return null;
  const linked = linkedThreatIds(measure);
  const scope = linked.size
    ? threats.filter(
        (t) => linked.has(String(t?.number ?? '')) || linked.has(String(t?.id ?? '')),
      )
    : threats;
  // A current title always wins over a former one.
  for (const matches of [
    (m) => candidateValues(m).includes(title),
    (m) => formerMitigationLabelOf(m, title),
  ])
    for (const threat of scope) {
      const found = (threat?.recommendedMitigations || []).find(matches);
      if (found) return found;
    }
  return null;
}

/**
 * @param {{title?: string, origin?: {catalogMitigationId?: string}, links?: Array}} measure
 * @param {'de'|'en'} language
 * @returns {string}
 */
export function measureDisplayTitle(measure, language) {
  const title = String(measure?.title ?? '').trim();
  // A measure of the portfolio profile follows the language unless its title was edited.
  // The report projection drops the ID; there the title finds it, as with catalogue measures.
  const id = profileControl(measure?.origin?.catalogMitigationId)
    ? measure.origin.catalogMitigationId
    : profileControlIdByTitle(title);
  const own = ['de', 'en'].map((lang) => profileControlTitle(id, lang));
  if (own[0] && own.some((x) => norm(x) === norm(title))) return own[language === 'en' ? 1 : 0];
  const mitigation = catalogMitigationOf(measure);
  if (!mitigation) return title;
  const translated = labelOf(mitigation, language === 'en' ? 'en' : 'de');
  if (!translated) return title;
  if (!title || candidateValues(mitigation).includes(norm(title))) return translated;
  const former = formerMitigationLabelOf(mitigation, title);
  return former ? former[language === 'en' ? 'en' : 'de'] : title;
}
