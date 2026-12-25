/**
 * @file scripts/vite-plugins/csp-hash.mjs
 * Vite plugin: pins the inline script and styles of the single-file build in the
 * Content-Security-Policy meta tag.
 *
 * The single-file plugin inlines the whole JavaScript bundle as one
 * `<script type="module">` in index.html. A strict CSP refuses inline scripts unless their exact
 * SHA-256 hash is listed in `script-src`. This plugin computes the hashes from the final file and
 * rewrites the CSP meta tag, so `'unsafe-inline'` disappears from the delivered file without the
 * inlined bundle or the inline styles being refused.
 *
 * Scope:
 *   - script-src: `'unsafe-inline'` is removed and replaced by the hash of the bundle, so injected
 *     on* handlers of a DOM-based XSS do not run.
 *   - style-src: `'unsafe-inline'` is removed as well. The build pins the inline `<style>` block and
 *     the deterministic `style="..."` values of the final HTML and of bundled renderer templates
 *     with SHA-256 plus `'unsafe-hashes'`. Runtime `element.style.*` writes stay allowed by the
 *     browser; dynamic `cssText` or `<style>` writes must be hash-stable or move to classes.
 *
 * Timing: the hook runs in `closeBundle` with `order: 'post'`, after the single-file plugin has
 * inlined the bundle, so index.html on disk holds its final content.
 *
 * Without inline scripts `'unsafe-inline'` is removed without replacement.
 */
import fs from 'fs';
import path from 'path';
import { findCspMeta, renderCspMeta } from '../lib/csp-meta.mjs';

// Opening tags with an explicit word boundary: bundled workbook XML contains the string
// `<styleSheet>`, which must never be hashed as HTML CSS.
const INLINE_OPEN_RE = /<!--|<(script|style)\b([^>]*)>/gi;
const INLINE_CLOSE_RE = {
  script: /<\/script\s*>/gi,
  style: /<\/style\s*>/gi,
};

/**
 * Reads the inline `<script>` and `<style>` elements of an HTML document in document order, as the
 * HTML parser sees them: comments are skipped, and the content of a `<script>` (raw text up to the
 * first `</script>`) is never searched for further tags, so `<style>` text inside bundled JavaScript
 * is not a style element. Scripts with `src=` are skipped; their hash is not needed.
 *
 * @param {string} html
 * @returns {{ scripts: Array<{ attrs: string, body: string }>, styles: Array<{ attrs: string, body: string }> }}
 */
export function collectInlineElements(html) {
  const source = String(html ?? '');
  const scripts = [];
  const styles = [];
  let pos = 0;
  for (;;) {
    INLINE_OPEN_RE.lastIndex = pos;
    const open = INLINE_OPEN_RE.exec(source);
    if (!open) break;
    if (open[0] === '<!--') {
      const end = source.indexOf('-->', open.index + 4);
      if (end === -1) break;
      pos = end + 3;
      continue;
    }
    const tag = open[1].toLowerCase();
    const attrs = open[2] || '';
    const bodyStart = open.index + open[0].length;
    const closeRe = INLINE_CLOSE_RE[tag];
    closeRe.lastIndex = bodyStart;
    const close = closeRe.exec(source);
    if (!close) break;
    const body = source.slice(bodyStart, close.index);
    if (tag === 'script') {
      if (!/\bsrc\s*=/i.test(attrs)) scripts.push({ attrs, body });
    } else {
      styles.push({ attrs, body });
    }
    pos = close.index + close[0].length;
  }
  return { scripts, styles };
}

const CHARACTER_REFERENCES = {
  '&quot;': '"',
  '&#34;': '"',
  '&#x22;': '"',
  '&apos;': "'",
  '&#39;': "'",
  '&#x27;': "'",
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
};

/** Attribute value as the HTML parser reads it: every character reference is decoded once. */
function decodeAttributeValue(value) {
  return value.replace(
    /&(?:quot|apos|amp|lt|gt|#34|#39|#[xX]2[27]);/g,
    (reference) => CHARACTER_REFERENCES[reference.toLowerCase()],
  );
}

/**
 * Reads the values of all `style="..."` attributes. This is a flat scan over the whole document on
 * purpose, so bundled renderer templates are pinned too. HTML comments are left out: the parts
 * between them are read one by one.
 *
 * @param {string} html
 * @returns {string[]}
 */
export function collectStyleAttributes(html) {
  return String(html ?? '')
    .split(/<!--[\s\S]*?-->/)
    .flatMap((part) => [...part.matchAll(/\sstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi)])
    .map((m) => decodeAttributeValue(m[1] ?? m[2] ?? ''))
    .filter(Boolean);
}

export function rkfCspHashPlugin() {
  let outPath = null;
  return {
    name: 'rkf-csp-hash',
    apply: 'build',
    configResolved(config) {
      outPath = path.resolve(config.root, config.build.outDir, 'index.html');
    },
    closeBundle: {
      order: 'post',
      async handler() {
        const crypto = await import('node:crypto');
        if (!outPath || !fs.existsSync(outPath)) {
          console.warn(`[rkf-csp-hash] ${outPath} not found; plugin skipped.`);
          return;
        }
        let html = fs.readFileSync(outPath, 'utf8');

        // NUL byte normalisation (deterministic strict-CSP hash). The Rolldown/Oxc minifier emits a
        // raw NUL byte (U+0000) into the inline script text for a `\0` string escape in the source
        // (for example the FNV hash delimiter `${t}\0a`). The HTML parser replaces every NUL in a
        // `<script>` text node with U+FFFD, so the script text the browser parses would hash
        // differently from the file bytes this plugin pins, and the CSP would block a re-evaluated
        // or dynamically imported copy of the script. Raw NUL bytes are therefore escaped to `\x00`
        // in inline script bodies only. This is identical at runtime (still the NUL character;
        // `\x00` is unambiguous in string, template and regex literals), and afterwards file bytes
        // equal parsed script text. The result is written back at once, so it survives an early
        // return below.
        if (html.indexOf('\u0000') !== -1) {
          let nulCount = 0;
          html = html.replace(
            /(<script\b(?![^>]*\bsrc=)[^>]*>)([\s\S]*?)(<\/script>)/g,
            (_m, open, body, close) => {
              const escaped = body.replace(/\u0000/g, () => {
                nulCount += 1;
                return '\\x00';
              });
              return open + escaped + close;
            },
          );
          if (nulCount > 0) {
            fs.writeFileSync(outPath, html, 'utf8');
            console.log(
              `[rkf-csp-hash] ${nulCount} raw NUL byte(s) in the inline script escaped to \\x00 (deterministic CSP hash).`,
            );
          }
        }

        // collectInlineElements reads the inline <script> and <style> elements (without src=) as the
        // HTML parser does. The single-file plugin emits exactly one script; any number is handled.
        //
        const hashBody = (content) =>
          `'sha256-${crypto.createHash('sha256').update(content, 'utf8').digest('base64')}'`;

        // Sequential reading matters: a flat regex over the whole document would match the bundled
        // string `/<style\b[^>]*>...<\/style>/` of src/ui-v2/lib/brand.js, run to the `</style>` of
        // the real stylesheet and drop that stylesheet's hash from the CSP.
        const inline = collectInlineElements(html);
        const scriptHashes = inline.scripts.map((el) => hashBody(el.body));
        const styleBodies = inline.styles.map((el) => el.body);
        const styleAttributes = collectStyleAttributes(html);
        const styleHashes = [...new Set([...styleBodies, ...styleAttributes].map(hashBody))];

        // Rewrite the script and style directives of the CSP meta tag: remove every `'unsafe-inline'`
        // token and append the computed `'sha256-...'` tokens. Other directives stay as they are;
        // whitespace is normalised.
        const metaMatch = findCspMeta(html);
        if (!metaMatch) {
          // A missing CSP meta tag is harmless only when nothing needs hash pinning. With inline
          // scripts or styles and no CSP meta tag, the hardening cannot be applied, so the build
          // fails instead of warning.
          if (scriptHashes.length > 0 || styleHashes.length > 0) {
            console.error(
              `[rkf-csp-hash] FATAL: ${outPath} contains ${scriptHashes.length} inline script(s) and ${styleHashes.length} inline style(s) but no CSP meta tag. The CSP hardening cannot be applied; the artefact would ship unhardened.`,
            );
            process.exitCode = 1;
            return;
          }
          console.warn(`[rkf-csp-hash] No CSP meta tag in ${outPath}; plugin skipped.`);
          return;
        }
        const cspBody = metaMatch.contentValue;
        const SCRIPT_DIRECTIVE_RE = /(script-src\s+)([^;]*?)(;|$)/;
        const STYLE_DIRECTIVE_RE = /(style-src\s+)([^;]*?)(;|$)/;
        if (!SCRIPT_DIRECTIVE_RE.test(cspBody)) {
          console.warn(
            `[rkf-csp-hash] No 'script-src' in the CSP body; CSP already migrated?`,
          );
          return;
        }
        let scriptUnsafeInlineRemoved = false;
        let styleUnsafeInlineRemoved = false;
        const rewriteDirective = (
          value,
          hashes,
          { includeUnsafeHashes = false, markUnsafeInline },
        ) => {
          const tokens = value
            .split(/\s+/)
            .map((t) => t.trim())
            .filter((t) => {
              if (t === '') return false;
              if (t === `'unsafe-inline'`) {
                markUnsafeInline();
                return false;
              }
              if (t === `'unsafe-hashes'`) return false;
              if (/^'sha256-[A-Za-z0-9+/=]+'$/.test(t)) return false;
              return true;
            });
          if (includeUnsafeHashes && hashes.length > 0) tokens.push(`'unsafe-hashes'`);
          tokens.push(...hashes);
          return tokens.join(' ');
        };
        const withScriptCsp = cspBody.replace(
          SCRIPT_DIRECTIVE_RE,
          (_m, name, value, terminator) =>
            `${name}${rewriteDirective(value, scriptHashes, {
              markUnsafeInline: () => {
                scriptUnsafeInlineRemoved = true;
              },
            })}${terminator}`,
        );
        const newCspBody = withScriptCsp.replace(
          STYLE_DIRECTIVE_RE,
          (_m, name, value, terminator) =>
            `${name}${rewriteDirective(value, styleHashes, {
              includeUnsafeHashes: true,
              markUnsafeInline: () => {
                styleUnsafeInlineRemoved = true;
              },
            })}${terminator}`,
        );
        if (newCspBody === cspBody) {
          console.warn(
            `[rkf-csp-hash] CSP unchanged: no 'unsafe-inline' left to remove.`,
          );
          return;
        }
        const newMeta = renderCspMeta(newCspBody);
        html = html.slice(0, metaMatch.index) + newMeta + html.slice(metaMatch.endIndex);

        fs.writeFileSync(outPath, html, 'utf8');
        console.log(
          `[rkf-csp-hash] CSP hardened: ` +
            `script-src: ${scriptUnsafeInlineRemoved ? `'unsafe-inline' removed` : `unchanged`}, ${scriptHashes.length} SHA-256 hash${scriptHashes.length === 1 ? '' : 'es'}; ` +
            `style-src: ${styleUnsafeInlineRemoved ? `'unsafe-inline' removed` : `unchanged`}, ${styleHashes.length} SHA-256 hash${styleHashes.length === 1 ? '' : 'es'} pinned.`,
        );
      },
    },
  };
}
