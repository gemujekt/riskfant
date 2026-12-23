// Gate: no free (undefined) identifiers in src/ui-v2. An undefined name crashes
// the boot of every build, while the Vite dev server does not show it.
// The allowed browser globals and build flags live in scripts/eslint.config.js.
import { ESLint } from 'eslint';

const eslint = new ESLint({ overrideConfigFile: 'scripts/eslint.config.js' });
const results = await eslint.lintFiles(['src/ui-v2']);
const hits = [];
for (const r of results) {
  for (const m of r.messages) {
    if (m.ruleId === 'no-undef') hits.push(`${r.filePath}:${m.line}:${m.column} ${m.message}`);
  }
}
if (hits.length) {
  console.error(`FAIL ui-v2 no-undef: ${hits.length} undefined names`);
  for (const h of hits) console.error('  ' + h);
  process.exit(1);
}
console.log(`ok ui-v2 no-undef (${results.length} files)`);
