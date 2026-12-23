// Search rules of the threat list, the quick search and the comparison. Pure, unit-tested in Node
// (tests/test-threat-search.mjs).
//
// A threat is shown as "#10" and named "T-010" in files and reports: every spelling of the number
// finds it. Short terms count as whole words only ("RAG" does not match "Fragen").
const SHORT = 3;
const NUMBER = /^(#|t-?)?0*([1-9]\d*)$/i;
const LETTERS = /^\p{L}+$/u;
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** { number, explicit } when the whole query is a threat number; explicit with "#" or "T-". */
export function threatNumberQuery(query) {
  const m = String(query || '')
    .trim()
    .match(NUMBER);
  return m ? { number: Number(m[2]), explicit: Boolean(m[1]) } : null;
}

function hasTerm(text, term) {
  if (term.length > SHORT) return text.includes(term);
  // Letters may be followed by a digit ("LLM" in "LLM01"), numbers stand alone.
  const edge = LETTERS.test(term) ? '\\p{L}' : '\\p{L}\\p{N}';
  return new RegExp(`(?<![${edge}])${escapeRe(term)}(?![${edge}])`, 'u').test(text);
}

/** Free text: the phrase, otherwise every term (AND; words joined by a hyphen are single terms). */
export function matchesText(text, query) {
  const q = String(query || '')
    .trim()
    .toLowerCase();
  if (!q) return true;
  const hay = String(text || '').toLowerCase();
  if (hasTerm(hay, q)) return true;
  return [/\s+/, /[\s\-\u2010\u2011]+/].some((separator) => {
    const terms = q.split(separator).filter(Boolean);
    return terms.length > 1 && terms.every((term) => hasTerm(hay, term));
  });
}

/** One threat: its number in any spelling, otherwise the free text. */
export function matchesThreat(number, text, query) {
  const wanted = threatNumberQuery(query);
  if (wanted && wanted.number === Number(number)) return true;
  if (wanted?.explicit) return false;
  return matchesText(text, query);
}

/** The threat with exactly the searched number first, the order of the rest stays. */
export function numberFirst(list, query, numberOf) {
  const wanted = threatNumberQuery(query);
  if (!wanted) return list;
  const hit = (item) => Number(numberOf(item)) === wanted.number;
  return [...list.filter(hit), ...list.filter((item) => !hit(item))];
}
