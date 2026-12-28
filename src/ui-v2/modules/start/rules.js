// When the start view appears and which assessment it may replace. No store, no DOM: unit-tested.
//   empty      nothing was entered yet, apart from a name: the application opens with the start view
//   untouched  empty, still unnamed, without a catalog or profile of its own: such an assessment is
//              removed once another one is opened from the start view
// Everything that is not listed as bookkeeping counts as entered, also parts this version does not know.
import { isPlaceholderProjectName } from '../../../portfolio/project-name.js';

// Written by the application itself, by part of the document ('' = the document).
const BOOKKEEPING = {
  '': [
    'docVersion',
    'schemaVersion',
    'minReaderVersion',
    'capabilities',
    'exportType',
    'exportDate',
    'contentVersion',
    'catalogVersions',
    'activeCatalogCounts',
    'customIdCounter',
    'massnIdCounter',
    'createdAt',
    'updatedAt',
    'savedAt',
    'lastSaved',
  ],
  project: ['assessmentUid'],
  systemProfile: ['schemaVersion', 'rulesVersion', 'origin'],
  versioning: ['major', 'minor', 'current'],
  measures: ['schemaVersion', 'idCounter'],
  // The open section of the GDPR Check, not an answer.
  gdpr: ['currentSection', 'section'],
};
const NAMED = ['project', 'system'];
// Chosen when the assessment was created: catalog, risk model and own measures.
const SETUP = ['threatCatalog', 'baseCatalog', 'customizationProfile', 'riskModel'];
// Standards of the system info: not ticked is the initial state. Everywhere else "no" is an answer.
const TICKS = ['project', 'system', 'iso'];

// The parts lie at the top of the document, the system profile in the project; the same names deeper
// down mean something else.
function partOf(part, key) {
  if (part === '') return Object.hasOwn(BOOKKEEPING, key) || TICKS.includes(key) ? key : null;
  if (part === 'project' && key === 'systemProfile') return key;
  return TICKS.includes(part) ? part : null;
}

function hasContent(value, part = null) {
  if (value === null || value === undefined) return false;
  if (value === false) return !TICKS.includes(part);
  if (typeof value === 'string') return value.trim() !== '';
  if (typeof value !== 'object') return true;
  if (Array.isArray(value)) return value.some((v) => hasContent(v));
  return Object.entries(value).some(([key, v]) => {
    if (BOOKKEEPING[part]?.includes(key) || (NAMED.includes(part) && key === 'name')) return false;
    return hasContent(v, partOf(part, key));
  });
}

/** True while an assessment document holds no input beyond its name. */
export function isEmptyAssessment(doc) {
  if (!doc || typeof doc !== 'object') return true;
  return !hasContent(Object.fromEntries(Object.entries(doc).filter(([key]) => !SETUP.includes(key))), '');
}

// "New assessment (2)": the number keeps names unique, nobody entered it.
const isUnnamed = (name) =>
  !String(name || '').trim() || isPlaceholderProjectName(String(name).replace(/ \(\d+\)$/, ''));

/** First view of a new assessment: a name of its own says that a system is waiting to be described. */
export const firstView = (name) => (isUnnamed(name) ? 'start' : 'system');

// A new assessment gets a copy of the portfolio profile; only another profile was chosen for it.
const hasOwnProfile = (doc, portfolioProfile) =>
  hasContent(doc.customizationProfile) &&
  !(
    portfolioProfile &&
    doc.customizationProfile.provenance?.fingerprint === portfolioProfile.provenance?.fingerprint
  );

/**
 * True when removing this entry of the workspace list ({ name, doc }) loses nothing.
 * @param {{ name?: string, doc?: object }} item
 * @param {object|null} [portfolioProfile] customization profile the portfolio presets
 */
export function isUntouched(item, portfolioProfile = null) {
  const doc = item?.doc;
  return (
    Boolean(doc && typeof doc === 'object') &&
    isEmptyAssessment(doc) &&
    [item.name, doc.project?.name, doc.system?.name].every(isUnnamed) &&
    !hasContent(doc.threatCatalog) &&
    !hasContent(doc.baseCatalog) &&
    !hasOwnProfile(doc, portfolioProfile)
  );
}
