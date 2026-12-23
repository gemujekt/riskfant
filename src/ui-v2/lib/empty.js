// Empty values of the interface: a missing value reads as words
// that name what is missing ("kein Datum", "nicht bewertet"), never as a dash placeholder. One helper
// for every view; the texts live in src/i18n/ui-v2/views.js (v2.views.empty.<context>, DE/EN).
// Guarded by tests (no dash placeholder in src/ui-v2, every context has a
// text in both languages, no dash in visible text).
import { t } from '../../core/i18n.js';

/** Contexts with their own empty text. */
export const EMPTY_CONTEXTS = Object.freeze([
  'value', // any other value: "keine Angabe" / "not specified"
  'date', // a date or point in time
  'name', // the name of a project, file or system
  'version', // a version label
  'person', // owner, author or actor
  'deadline', // due date or deadline
  'choice', // the empty option of a selection list
  'rating', // a score, level or band that is not rated yet
  'answer', // a question without answer
  'count', // a count the catalog does not provide
  'priority', // a measure without priority
  'reason', // a missing justification
  'change', // a comparison without value on one side
  'link', // a missing assignment (system, obligation)
]);

/** The empty text of a context in the interface language ("keine Angabe" by default). */
export function emptyText(context = 'value') {
  if (!EMPTY_CONTEXTS.includes(context)) throw new Error(`Unknown empty-value context: ${context}`);
  return t(`v2.views.empty.${context}`);
}

/** The value itself, or the empty text of its context when it is missing (null, undefined, ''). */
export const orEmpty = (value, context = 'value') =>
  value === null || value === undefined || value === '' ? emptyText(context) : value;
