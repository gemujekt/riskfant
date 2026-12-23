/** Trace matcher for the trace scan after a delete. Pure code, no
 * storage access: repository-batch.js (scanScope) feeds it every record of a
 * scope, the portfolio decides from the hits whether a confirmed delete is
 * complete.
 *
 * A term is searched in its raw form, in its Unicode normalisations (NFC and
 * NFD), in its HTML-entity form and in its JSON-escaped forms (once and twice
 * escaped): portfolio cells are JSON strings inside JSON records, so a
 * project row in a registry cell is escaped twice in the serialized record.
 * Every string of a record (values and object keys, at any depth) is checked
 * directly as well, and a string that holds JSON is parsed and walked again.
 *
 * Terms: the deleted document id (never shared: any hit is a trace) and the
 * project's name and tags. A name or tag hit in the LIVE state of a
 * surviving PROJECT document (current head and its current revision) is that
 * document's data, never a trace. The same holds for the shared cells of a
 * reserved document named in `shareFrom` (the project-list cell of the
 * registry: its live rows are the surviving projects' data; the deleted
 * project's own row carries the id, which is always searched); its other
 * cells count like any reserved document. A
 * surviving project's name or tag that contains a term ('X (Kopie)' for
 * 'X') masks that occurrence only in records that hold survivor data (the
 * caller passes `{ mask: true }` for the project list of the
 * registry and the documents or cells of surviving projects);
 * anywhere else such an occurrence stays a (possible) trace. In any other reserved document (`__systems__`,
 * `__control-library__`) the live state is no other project's data: a name
 * or tag found in one of its string VALUES is a trace
 * unless the term is shared; object keys there are schema, not data, and
 * never count for a name or tag (no permanent false
 * trace through a key such as 'name'). A name or tag counts as shared (its
 * hits are not traces anywhere) only when the live state of a surviving
 * project document or of a document named in `shareFrom` holds it as an
 * EXACT string (a row name, a tag element); a mere substring ('X' inside
 * 'X (Kopie)') does not share it (no false negatives through
 * substrings).
 *
 * Limits: case-folded or otherwise
 * transformed copies (upper case, other escapes, encodings) are not found;
 * the id, which every copy of project data carries, is always searched.
 * Inside survivor data a copy of the deleted name that sits within a
 * survivor's name ('X' inside 'X (Kopie)') is found only through its id; the
 * user text names that a trace may also be such a name.
 */

const MAX_DEPTH = 12;
const MAX_JSON_PARSE_BYTES = 64 * 1024 * 1024;

const HTML_ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

function normalized(term) {
  const forms = new Set([term]);
  for (const form of ['NFC', 'NFD']) {
    try {
      forms.add(term.normalize(form));
    } catch {
      // No normalisation available: the raw form stays.
    }
  }
  return forms;
}

function escapedForms(term) {
  const bases = normalized(term);
  for (const base of [...bases])
    bases.add(base.replace(/[&<>"']/gu, (char) => HTML_ENTITIES[char]));
  const forms = new Set();
  for (const base of bases) {
    const once = JSON.stringify(base).slice(1, -1);
    forms.add(base);
    forms.add(once);
    forms.add(JSON.stringify(once).slice(1, -1));
  }
  return [...forms];
}

/**
 * `{ id, name, tags, mask }` to the matcher. Empty or non-string terms are
 * skipped; the id is mandatory. `mask`: names and tags of
 * the surviving projects. A mask value that contains a name or tag term
 * without being equal to it ('X (Kopie)' for 'X') is cut out of a string
 * before that term is searched, but only in a record matched with
 * `{ mask: true }` (survivor data only): the occurrence is
 * the survivor's name, not a trace. Any other occurrence of the term in the
 * same string still counts, and the id is never masked.
 */
export function createTraceMatcher({ id, name = '', tags = [], mask = [] } = {}) {
  if (typeof id !== 'string' || !id) throw new TypeError('trace-scan-id-required');
  const terms = [{ kind: 'id', value: id }];
  if (typeof name === 'string' && name.trim()) terms.push({ kind: 'name', value: name });
  for (const tag of Array.isArray(tags) ? tags : [])
    if (typeof tag === 'string' && tag.trim() && !terms.some((term) => term.value === tag))
      terms.push({ kind: 'tag', value: tag });
  const prepared = terms.map((term, index) => ({
    ...term,
    index,
    forms: escapedForms(term.value),
    exact: new Set([...normalized(term.value), term.value.trim()]),
  }));
  const nameTerms = prepared.filter((term) => term.kind !== 'id');
  const maskForms = [
    ...new Set(
      (Array.isArray(mask) ? mask : [])
        .filter(
          (value) =>
            typeof value === 'string' &&
            value.trim() &&
            !value.includes(id) &&
            nameTerms.some((term) => value !== term.value && value.includes(term.value)),
        )
        .flatMap((value) => escapedForms(value)),
    ),
  ].sort((left, right) => right.length - left.length);

  function masked(text) {
    let out = text;
    for (const form of maskForms) if (out.includes(form)) out = out.split(form).join('\u0000');
    return out;
  }

  function matchString(text, found, useMask = false) {
    let subject = null;
    const masking = useMask === true && maskForms.length > 0;
    for (const term of prepared) {
      if (found.has(term.index)) continue;
      if (term.kind !== 'id' && masking) subject ??= masked(text);
      const haystack = term.kind !== 'id' && masking ? subject : text;
      if (term.forms.some((form) => haystack.includes(form))) found.add(term.index);
    }
  }

  function walk(value, found, depth, useMask) {
    if (depth > MAX_DEPTH || found.size === prepared.length) return;
    if (typeof value === 'string') {
      matchString(value, found, useMask);
      const first = value.trimStart()[0];
      if (
        (first === '{' || first === '[' || first === '"') &&
        value.length <= MAX_JSON_PARSE_BYTES
      ) {
        let parsed;
        try {
          parsed = JSON.parse(value);
        } catch {
          parsed = undefined;
        }
        if (parsed !== undefined && parsed !== value) walk(parsed, found, depth + 1, useMask);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walk(item, found, depth + 1, useMask);
      return;
    }
    if (value && typeof value === 'object') {
      for (const [key, item] of Object.entries(value)) {
        matchString(key, found, useMask);
        walk(item, found, depth + 1, useMask);
      }
    }
  }

  /**
   * Indices of the terms found in one record (key and value). `mask`:
   * true only for a record that holds survivor data (the
   * caller decides: the project list of the registry, a surviving project's
   * document or cell); everywhere else a survivor name that contains
   * a term does not hide it (default: no mask, fail-safe).
   */
  function match(key, value, { mask: useMask = false } = {}) {
    const found = new Set();
    walk(key, found, 0, useMask);
    walk(value, found, 0, useMask);
    // The serialized record catches what the walk cannot reach (strings
    // deeper than MAX_DEPTH, JSON too large to parse). Skipped when every
    // term is already found (scan cost).
    if (found.size < prepared.length) {
      let text = '';
      try {
        text = JSON.stringify([key, value]);
      } catch {
        text = '';
      }
      if (text) matchString(text, found, useMask);
    }
    return [...found];
  }

  function walkExact(value, found, depth) {
    if (depth > MAX_DEPTH) return;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      for (const term of prepared)
        if (term.kind !== 'id' && (term.exact.has(value) || term.exact.has(trimmed)))
          found.add(term.index);
      const first = value.trimStart()[0];
      if ((first === '{' || first === '[') && value.length <= MAX_JSON_PARSE_BYTES) {
        let parsed;
        try {
          parsed = JSON.parse(value);
        } catch {
          parsed = undefined;
        }
        if (parsed !== undefined) walkExact(parsed, found, depth + 1);
      }
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walkExact(item, found, depth + 1);
      return;
    }
    if (value && typeof value === 'object')
      for (const item of Object.values(value)) walkExact(item, found, depth + 1);
  }

  function walkValues(value, found, depth, useMask) {
    if (depth > MAX_DEPTH) return;
    if (typeof value === 'string') {
      const first = value.trimStart()[0];
      let parsed;
      if (
        (first === '{' || first === '[' || first === '"') &&
        value.length <= MAX_JSON_PARSE_BYTES
      ) {
        try {
          parsed = JSON.parse(value);
        } catch {
          parsed = undefined;
        }
      }
      // A JSON cell is walked as its values (its keys are schema as well);
      // any other string, a JSON string literal included, is text.
      if (parsed === null || typeof parsed !== 'object') matchString(value, found, useMask);
      if (parsed !== undefined && parsed !== value) walkValues(parsed, found, depth + 1, useMask);
      return;
    }
    if (Array.isArray(value)) {
      for (const item of value) walkValues(item, found, depth + 1, useMask);
      return;
    }
    if (value && typeof value === 'object')
      for (const item of Object.values(value)) walkValues(item, found, depth + 1, useMask);
  }

  /**
   * Indices of the name and tag terms found in the string VALUES of a record
   * (object keys skipped, JSON strings walked again): the trace rule for the
   * live state of a reserved document that shares nothing.
   */
  function matchValues(value, { mask: useMask = false } = {}) {
    const found = new Set();
    walkValues(value, found, 0, useMask);
    return [...found].filter((index) => prepared[index].kind !== 'id');
  }

  /**
   * Indices of the name and tag terms a LIVE record holds as an exact string
   * value (a row name, a tag element): only these are shared.
   */
  function matchExact(value) {
    const found = new Set();
    walkExact(value, found, 0);
    return [...found];
  }

  return {
    terms: prepared.map(({ kind, index, value }) => ({ kind, index, value })),
    match,
    matchExact,
    matchValues,
  };
}

/**
 * Decide from the hits: `hits` is a list of `{ store, live, terms: [index],
 * exact?: [index], values?: [index], id?, reserved? }` (`exact`: name and
 * tag terms a live record holds as an exact string; `values`: name and tag
 * terms found in its string values, keys skipped; `reserved`: the record
 * belongs to a reserved document `id`). `shareFrom`: reserved document ids
 * whose live state is project data like a project document (the registry
 * with the surviving rows): only the id is a trace there, and their exact
 * strings share a term. With `shareCells` (repository-batch.js) the hit of
 * such a document carries `exact` from its shared cells only and `values`
 * from its other cells; a name or tag in `values` is a trace there as well.
 * Returns `{ clean, traces: [{ store, kind }],
 * shared: [kind], sharedValues: [value] }`.
 */
export function evaluateTraceHits(matcher, hits, { shareFrom = [] } = {}) {
  const sharing = new Set(Array.isArray(shareFrom) ? shareFrom : []);
  const sharedTerms = new Set();
  for (const hit of hits)
    if (hit.live && (hit.reserved !== true || sharing.has(hit.id)))
      for (const index of Array.isArray(hit.exact) ? hit.exact : [])
        if (matcher.terms[index] && matcher.terms[index].kind !== 'id') sharedTerms.add(index);
  const traces = [];
  const seen = new Set();
  for (const hit of hits) {
    for (const index of hit.terms) {
      const { kind } = matcher.terms[index];
      // Live data of a surviving project document, and of a document in
      // `shareFrom` (the registry rows of surviving projects)
      // is never a trace of the deleted one; only the id there is.
      // Other reserved documents hold no other project's data: a name or tag
      // in one of their live string values is a trace unless the term is
      // shared; a hit only in an object key is schema.
      // In a `shareFrom` document only its shared cells are exempt
      // (row level): `values` then holds the name/tag terms of its
      // other cells, which count like those of any reserved document.
      if (hit.live && kind !== 'id') {
        if (hit.reserved !== true) continue;
        if (sharing.has(hit.id) && !Array.isArray(hit.values)) continue;
        if (Array.isArray(hit.values) && !hit.values.includes(index)) continue;
      }
      if (sharedTerms.has(index)) continue;
      const tag = `${hit.store}|${kind}`;
      if (seen.has(tag)) continue;
      seen.add(tag);
      traces.push({ store: hit.store, kind });
    }
  }
  return {
    clean: traces.length === 0,
    traces,
    shared: [...new Set([...sharedTerms].map((index) => matcher.terms[index].kind))],
    sharedValues: [...sharedTerms].map((index) => matcher.terms[index].value),
  };
}
