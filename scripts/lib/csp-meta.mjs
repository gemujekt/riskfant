/**
 * @file scripts/lib/csp-meta.mjs
 * @module scripts/lib/csp-meta
 *
 * Single, robust source of truth for locating and rewriting the delivered
 * `<meta http-equiv="Content-Security-Policy" content="…">` tag.
 *
 * BACKGROUND: a hand-rolled regex for this tag, e.g.
 *
 *   /<meta\s+http-equiv="Content-Security-Policy"\s+content="([\s\S]*?)"\s*>/
 *
 * only matches when `http-equiv` appears *before* `content`, both attribute
 * values are wrapped in double quotes, and there is no extra whitespace/attribute
 * between them. Those three assumptions hold today only because Vite's
 * `vite-plugin-singlefile` never re-serializes an existing `<meta>` tag and
 * `index.html` happens to author the tag in that exact shape. Nothing in the
 * toolchain guarantees that stays true — a future Vite/Rolldown bump, an HTML
 * beautifier, or a hand-edited fixture could reorder attributes or swap quote
 * styles, and the regex would silently stop matching. If "no match" were
 * treated as a legitimate no-op (a `console.warn` + early return), a broken
 * match would ship an artefact whose CSP either keeps `'unsafe-inline'` or
 * drifts from the actual inline script/style hashes — a silent security
 * regression with no non-zero exit code anywhere in the pipeline.
 *
 * DESIGN: parse the `<meta>` tag as actual attributes (order-, quote- and
 * case-insensitive) instead of matching a literal string. `findCspMeta` is
 * the only function in the repository allowed to know what the tag looks
 * like on disk; every reader and every rewriter goes through it (or through
 * `replaceCspMeta`, built on top of it) so detection and rewriting can never
 * drift apart.
 */

/** Matches any `<meta …>` start tag (self-closing or not), case-insensitively. */
const META_TAG_RE = /<meta\b[^>]*>/gi;

/**
 * Tokenizes the attributes of a single `<meta …>` tag string into a
 * `{ [lowerCaseName]: value }` map. Supports double-quoted, single-quoted and
 * unquoted attribute values, arbitrary whitespace (including newlines) around
 * `=`, and attributes in any order.
 *
 * @param {string} tag Raw `<meta …>` tag text (including the `<meta` and `>`).
 * @returns {Record<string, string>}
 */
function parseAttributes(tag) {
  const inner = tag.replace(/^<meta\b/i, '').replace(/\/?>$/, '');
  const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\S+))/g;
  const attrs = {};
  let m;
  while ((m = attrRe.exec(inner)) !== null) {
    const name = m[1].toLowerCase();
    const value = m[2] !== undefined ? m[2] : m[3] !== undefined ? m[3] : m[4];
    attrs[name] = value;
  }
  return attrs;
}

/**
 * Finds the CSP `<meta http-equiv="Content-Security-Policy" content="…">` tag
 * in an HTML string, independent of attribute order, quote style (double,
 * single or unquoted) or incidental extra attributes/whitespace.
 *
 * @param {string} html
 * @returns {{ index: number, endIndex: number, rawTag: string, contentValue: string } | null}
 *   `index`/`endIndex` are the start/end offsets of the matched tag in
 *   `html` (as in `String#slice`). Returns `null` if no CSP meta tag exists.
 */
export function findCspMeta(html) {
  if (typeof html !== 'string') return null;
  META_TAG_RE.lastIndex = 0;
  let m;
  while ((m = META_TAG_RE.exec(html)) !== null) {
    const rawTag = m[0];
    const attrs = parseAttributes(rawTag);
    if (
      typeof attrs['http-equiv'] === 'string' &&
      attrs['http-equiv'].toLowerCase() === 'content-security-policy' &&
      typeof attrs.content === 'string'
    ) {
      return {
        index: m.index,
        endIndex: m.index + rawTag.length,
        rawTag,
        contentValue: attrs.content,
      };
    }
  }
  return null;
}

/**
 * Serializes a CSP `<meta>` tag with a given `content` value, keeping the
 * repository's existing convention (`http-equiv` before `content`, both
 * double-quoted). Centralised here so all rewriters produce byte-identical
 * output instead of five slightly different template strings.
 *
 * @param {string} contentValue Raw (unescaped) CSP directive string.
 * @returns {string}
 */
export function renderCspMeta(contentValue) {
  return `<meta http-equiv="Content-Security-Policy" content="${contentValue}">`;
}

/**
 * Finds the CSP meta tag and replaces it with a freshly rendered tag carrying
 * `newContentValue`. Unlike `findCspMeta`, this throws when no CSP meta tag
 * is present — rewriting is always a security-relevant operation, so silently
 * doing nothing is never the right default. Callers that have a legitimate
 * no-op case (e.g. "this artefact never had a CSP meta tag") must check with
 * `findCspMeta` first and decide explicitly.
 *
 * @param {string} html
 * @param {string} newContentValue
 * @returns {string} The rewritten HTML.
 * @throws {Error} If no CSP `<meta>` tag is found in `html`.
 */
export function replaceCspMeta(html, newContentValue) {
  const found = findCspMeta(html);
  if (!found) {
    throw new Error(
      'replaceCspMeta: no <meta http-equiv="Content-Security-Policy"> tag found in the given HTML.',
    );
  }
  return html.slice(0, found.index) + renderCspMeta(newContentValue) + html.slice(found.endIndex);
}

/**
 * Shared permutation fixtures exercised by `tests/test-csp-meta-parser.mjs`.
 * Exported so every call site's own regression test
 * can assert against the exact same matrix instead of
 * re-inventing a smaller one — keeping the "what counts as robust" contract
 * DRY across the repository.
 *
 * Each fixture embeds the tag inside a small HTML document (head/body) so
 * tests exercise `findCspMeta`/`replaceCspMeta` the same way real artefacts
 * present the tag, not just an isolated tag string.
 */
export const CSP_META_TEST_FIXTURES = [
  {
    label: 'canonical order, double quotes',
    html:
      '<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="default-src \'self\'">' +
      '</head><body></body></html>',
    expectedContent: "default-src 'self'",
  },
  {
    label: 'content before http-equiv',
    html:
      '<!DOCTYPE html><html><head><meta content="default-src \'self\'" http-equiv="Content-Security-Policy">' +
      '</head><body></body></html>',
    expectedContent: "default-src 'self'",
  },
  {
    label: 'single quotes on both attributes',
    html:
      "<!DOCTYPE html><html><head><meta http-equiv='Content-Security-Policy' content='default-src \"self\"'>" +
      '</head><body></body></html>',
    expectedContent: 'default-src "self"',
  },
  {
    label: 'mixed quoting (single http-equiv, double content)',
    html:
      "<!DOCTYPE html><html><head><meta http-equiv='Content-Security-Policy' content=\"default-src 'self'\">" +
      '</head><body></body></html>',
    expectedContent: "default-src 'self'",
  },
  {
    label: 'extra attribute between http-equiv and content',
    html:
      '<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" id="csp-meta" content="default-src \'self\'">' +
      '</head><body></body></html>',
    expectedContent: "default-src 'self'",
  },
  {
    label: 'irregular / newline whitespace between attributes',
    html:
      '<!DOCTYPE html><html><head><meta\n  http-equiv="Content-Security-Policy"\n  content="default-src \'self\'"\n>' +
      '</head><body></body></html>',
    expectedContent: "default-src 'self'",
  },
  {
    label: 'uppercase HTTP-EQUIV and mixed-case directive value',
    html:
      '<!DOCTYPE html><html><head><meta HTTP-EQUIV="Content-Security-Policy" CONTENT="default-src \'self\'">' +
      '</head><body></body></html>',
    expectedContent: "default-src 'self'",
  },
];
