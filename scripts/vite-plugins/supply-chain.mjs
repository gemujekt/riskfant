/**
 * Embeds the current lockfile inventory (CycloneDX SBOM) and the reviewed VEX in the standalone HTML.
 * scripts/package-release.mjs takes both documents from the built file, so the embedded and the
 * packaged forms carry the same serial numbers.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// Identifiers of the delivered application in the SBOM/VEX references (bom-ref, serial number seed).
const SBOM_BRAND = 'riskfant';
const SBOM_VARIANT = 'open-source';

/**
 * @param {{ projectRoot: string, version: string, builtAt: string }} options builtAt is the ISO
 *   timestamp recorded in the documents (see scripts/lib/build-timestamp.mjs)
 */
export function rkfSupplyChainPlugin({ projectRoot, version, builtAt }) {
  let htmlPath;
  return {
    name: 'riskfant-supply-chain',
    apply: 'build',
    configResolved(config) {
      htmlPath = resolve(config.root, config.build.outDir, 'index.html');
    },
    closeBundle: {
      order: 'post',
      // Run after production hygiene and before CSP hashing. closeBundle is a
      // parallel hook by default; the embedded JSON must not be sanitized as JS.
      sequential: true,
      async handler() {
        if (!htmlPath || !existsSync(htmlPath)) {
          throw new Error('[riskfant-supply-chain] Standalone index.html is missing; inventory was not embedded.');
        }
        const html = readFileSync(htmlPath, 'utf8');
        if (!/<html\b/i.test(html) || !/<\/head\s*>/i.test(html)) {
          throw new Error('[riskfant-supply-chain] Standalone index.html is not a complete HTML document.');
        }
        // Config/SSR consumers may install a minimal DOM. The compliance kit
        // loads PDF tooling and belongs exclusively to the actual build hook.
        // Use the original source URL: Vite bundles literal local dynamic
        // imports into its config and would hoist their external dependencies.
        const kitUrl = pathToFileURL(resolve(projectRoot, 'scripts/release-compliance-kit.mjs')).href;
        const { createEmbeddedSupplyChainDocuments, embedSupplyChainDocuments } = await import(kitUrl);
        const documents = createEmbeddedSupplyChainDocuments({
          projectRoot,
          brand: SBOM_BRAND,
          version,
          variant: SBOM_VARIANT,
          builtAt,
          pre: {
            report: {
              npmAudit: {
                ran: false,
                skipped: true,
                reason: 'Direct Vite build; no release audit performed',
              },
            },
          },
        });
        writeFileSync(htmlPath, embedSupplyChainDocuments(html, documents), 'utf8');
      },
    },
  };
}
