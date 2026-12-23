/**
 * scripts/lib/html-segments.mjs
 *
 * Splits an HTML document into an ordered list of segments:
 *   { kind: 'html' | 'script' | 'style', text }
 * The script/style segments include their opening and closing tags, so
 * joining the segment texts reproduces the input exactly. Pure function,
 * no I/O.
 *
 * The scanner is comment-aware: a literal `<script>` or `<style>` inside an
 * HTML comment does not open a segment. It works left to right and checks
 * at each `<` what starts there, in this order:
 *   1. `<!--` → consume through `-->`; the comment stays part of the
 *      surrounding html segment.
 *   2. `<script…>` → consume through `</script>`; emit a script segment.
 *   3. `<style…>`  → consume through `</style>`;  emit a style  segment.
 *   4. Otherwise → advance past the `<`.
 * Anything between emitted script/style segments becomes a single html
 * segment. The work is linear in the document size.
 *
 * Parsing notes:
 *   - The open tags tolerate attributes (type=module, crossorigin, etc.).
 *   - The close match is case-insensitive (`</SCRIPT>` is legal HTML).
 *   - An unterminated `<!--` ends the scan; the rest of the document is html.
 *   - An unterminated `<script>` or `<style>` is treated as plain html text
 *     starting at the `<`, as a browser would salvage the document.
 */
export function splitSegments(html) {
  const segments = [];
  const len = html.length;

  // Fast jump-scanner: find the next interesting token start.
  // We only need to find `<` characters; then check what follows.
  let htmlStart = 0; // beginning of current pending html segment
  let i = 0; // cursor into html
  const CLOSE_SCRIPT_RE = /<\/script\s*>/i;
  const CLOSE_STYLE_RE = /<\/style\s*>/i;
  const OPEN_TAG_RE = /^<(script|style)\b[^>]*>/i;

  while (i < len) {
    // Jump to the next "<" — anything before it is plain html text.
    const lt = html.indexOf('<', i);
    if (lt === -1) break;
    i = lt;

    // 1) HTML comment — consume through `-->` and keep going.
    if (
      html.charCodeAt(i + 1) === 0x21 /* ! */ &&
      html.charCodeAt(i + 2) === 0x2d /* - */ &&
      html.charCodeAt(i + 3) === 0x2d /* - */
    ) {
      const end = html.indexOf('-->', i + 4);
      if (end === -1) {
        // Unterminated comment: stop scanning. The rest of the document
        // stays in the pending html segment and will be preserved.
        i = len;
        break;
      }
      i = end + 3;
      continue;
    }

    // 2) <script> / <style> open tag — fully consume the element.
    //    Slice for the regex test so we can anchor with `^`. This avoids
    //    constructing/resetting per-iteration global regexes.
    const openMatch = OPEN_TAG_RE.exec(html.slice(i, i + 512));
    if (openMatch && openMatch.index === 0) {
      const tagName = openMatch[1].toLowerCase();
      const openEnd = i + openMatch[0].length;
      const closeRe = tagName === 'script' ? CLOSE_SCRIPT_RE : CLOSE_STYLE_RE;
      // Search only the remainder for the close tag.
      const rest = html.slice(openEnd);
      const closeMatch = closeRe.exec(rest);
      if (!closeMatch) {
        // Unterminated open: treat the `<` as plain html and move on.
        i += 1;
        continue;
      }
      const elementEnd = openEnd + closeMatch.index + closeMatch[0].length;
      // Flush preceding html.
      if (i > htmlStart) {
        segments.push({ kind: 'html', text: html.slice(htmlStart, i) });
      }
      segments.push({
        kind: tagName === 'script' ? 'script' : 'style',
        text: html.slice(i, elementEnd),
      });
      i = elementEnd;
      htmlStart = elementEnd;
      continue;
    }

    // 3) Any other `<` — plain html text; step past it.
    i += 1;
  }

  // Emit the final pending html segment.
  if (htmlStart < len) {
    segments.push({ kind: 'html', text: html.slice(htmlStart) });
  }
  return segments;
}
