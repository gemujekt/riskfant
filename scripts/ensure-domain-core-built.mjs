/**
 * @file scripts/ensure-domain-core-built.mjs
 *
 * Build-time guard for the headless domain core (@riskfant/domain-core).
 *
 * vite.config.js reads the risk model descriptor from `@riskfant/domain-core`
 * in plain Node, which resolves the package through the workspace symlink to
 * the COMPILED dist/. So dist/ must exist (and be fresh) before Vite loads its
 * configuration, for `npm run dev` as well as for `npm run build`.
 *
 * This helper builds dist/ once if it is missing or stale relative to the
 * package source. It is a no-op on warm reruns, so it adds no measurable cost to
 * repeated builds. Idempotent.
 */
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const pkgRoot = path.resolve(projectRoot, 'packages/domain-core');
const srcRoot = path.resolve(pkgRoot, 'src');
const distIndex = path.resolve(pkgRoot, 'dist/index.js');

let done = false;

function newestMtime(dir) {
  let mx = 0;
  for (const name of fs.readdirSync(dir)) {
    const abs = path.join(dir, name);
    const st = fs.statSync(abs);
    if (st.isDirectory()) mx = Math.max(mx, newestMtime(abs));
    else if (name.endsWith('.ts')) mx = Math.max(mx, st.mtimeMs);
  }
  return mx;
}

/**
 * Ensure packages/domain-core/dist is present and not older than the .ts source.
 * Builds via `npm -w @riskfant/domain-core run build` only when needed.
 */
export function ensureDomainCoreBuilt() {
  if (done) return;
  if (!fs.existsSync(srcRoot)) return; // package not present (defensive)
  let needsBuild = !fs.existsSync(distIndex);
  if (!needsBuild) {
    try {
      const newestSrc = newestMtime(srcRoot);
      const distMtime = fs.statSync(distIndex).mtimeMs;
      if (newestSrc > distMtime) needsBuild = true;
    } catch {
      needsBuild = true;
    }
  }
  if (needsBuild) {
    execSync('npm -w @riskfant/domain-core run build', { cwd: projectRoot, stdio: 'inherit' });
  }
  done = true;
}

export default ensureDomainCoreBuilt;

// Runs the guard when the file is invoked directly
// (`node scripts/ensure-domain-core-built.mjs`).
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ensureDomainCoreBuilt();
}
