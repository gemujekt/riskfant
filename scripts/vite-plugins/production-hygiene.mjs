/**
 * @file scripts/vite-plugins/production-hygiene.mjs
 * Vite plugin: removes console.log and debugger statements from the built single-file bundle.
 */
import fs from 'fs';
import path from 'path';

function replaceInlineScripts(html, transform) {
  return html.replace(
    /<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g,
    (_match, attrs, code) => `<script${attrs}>${transform(code)}</script>`,
  );
}

function sanitizeProductionBundleCode(code) {
  return code
    .replace(/\bdebugger;?/g, '')
    .replace(
      // FileSaver's diagnostic-only wrapper. Rolldown changes the window
      // alias and literal quotes; repeated captures keep this limited to the
      // exact upstream body, with no save/error/payload operations removed.
      /function ([A-Za-z_$][\w$]*)\(\)\{([A-Za-z_$][\w$]*)\.console&&typeof \2\.console\.log==(["'`])function\3&&\2\.console\.log\.apply\(\2\.console,arguments\)\}/g,
      'function $1(){}',
    )
    .replace(/\bconsole\.log\s*\(/g, '(()=>{})(');
}

export function rkfProductionHygienePlugin() {
  let outPath = null;
  return {
    name: 'rkf-production-hygiene',
    apply: 'build',
    configResolved(config) {
      outPath = path.resolve(config.root, config.build.outDir, 'index.html');
    },
    closeBundle: {
      order: 'post',
      async handler() {
        if (!outPath || !fs.existsSync(outPath)) {
          console.warn(
            `[rkf-production-hygiene] ${outPath} not found; plugin skipped.`,
          );
          return;
        }

        const before = fs.readFileSync(outPath, 'utf8');
        const after = replaceInlineScripts(before, sanitizeProductionBundleCode);
        if (after === before) return;

        fs.writeFileSync(outPath, after, 'utf8');
        console.log('[rkf-production-hygiene] Production bundle sanitized (console.log/debugger).');
      },
    },
  };
}
