import assert from 'node:assert/strict';
import {
  mkdtempSync,
  realpathSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build } from 'vite';
import { viteSingleFile, replaceScript } from '../scripts/vite-plugins/singlefile.mjs';

const bundle = () => ({
  'index.html': {
    source:
      '<html><script type="module" src="main.js"></script><link rel="stylesheet" href="main.css"><script src="excluded.js"></script><img src="icon.svg"></html>',
  },
  'main.js': { fileName: 'main.js', code: 'globalThis.inlinerProbe="ok";' },
  'excluded.js': { fileName: 'excluded.js', code: 'globalThis.externalProbe=true;' },
  'main.css': { fileName: 'main.css', source: '@charset "UTF-8";body{color:rgb(1,2,3)}' },
  'icon.svg': { fileName: 'icon.svg', source: '<svg></svg>' },
});
const warnings = [];
const context = { info: (value) => warnings.push(value) };
const defaults = viteSingleFile();
const config = {};
defaults.config(config);
assert.equal(config.base, './');
assert.equal(config.build.cssCodeSplit, false);
assert.equal(config.build.assetsInlineLimit(), true);
assert.equal(config.build.assetsDir, '');
const full = bundle();
defaults.generateBundle.call(context, {}, full);
assert.match(full['index.html'].source, /globalThis.inlinerProbe/);
assert.match(full['index.html'].source, /<style[^>]*>body/);
assert(!full['main.js'] && !full['main.css']);
assert(full['icon.svg'], 'non-JS/CSS assets remain available');
assert(warnings.some((value) => value.includes('icon.svg')));
const selected = bundle();
viteSingleFile({ inlinePattern: ['main.{js,css}'] }).generateBundle.call(context, {}, selected);
assert(!selected['main.js'] && !selected['main.css']);
assert(selected['excluded.js'], 'excluded globs retain their asset and external reference');
assert.match(selected['index.html'].source, /src="excluded.js"/);
const negative = bundle();
viteSingleFile({ inlinePattern: ['!excluded.js'] }).generateBundle.call(context, {}, negative);
assert(negative['excluded.js']);
const retained = bundle();
viteSingleFile({ deleteInlinedFiles: false }).generateBundle.call(context, {}, retained);
assert(retained['main.js'] && retained['main.css']);
const noConfig = viteSingleFile({ useRecommendedBuildConfig: false });
assert.equal(noConfig.config, undefined);
const overrides = {};
viteSingleFile({ overrideConfig: { base: '/custom/' } }).config(overrides);
assert.equal(overrides.base, '/custom/');
assert.match(
  replaceScript('<script src="main.js"></script>', 'main.js', '"</script><!--";__VITE_PRELOAD__'),
  /\\x3C\/script/,
);
assert(
  !replaceScript('<script src="main.js"></script>', 'main.js', '__VITE_PRELOAD__').includes(
    '__VITE_PRELOAD__',
  ),
);

// Exercise the real Vite/Rolldown hook, not only a mirrored bundle shape.
const fixture = realpathSync(mkdtempSync(join(tmpdir(), 'riskfant-singlefile-integration-')));
try {
  writeFileSync(
    join(fixture, 'index.html'),
    '<html><head></head><body><script type="module" src="/main.js"></script></body></html>',
  );
  writeFileSync(
    join(fixture, 'main.js'),
    'import "./style.css";document.body.dataset.inlinerProbe="built";',
  );
  writeFileSync(join(fixture, 'style.css'), 'body{color:rgb(1,2,3)}');
  mkdirSync(join(fixture, 'public'));
  writeFileSync(join(fixture, 'public', 'icon.svg'), '<svg></svg>');
  await build({
    root: fixture,
    configFile: false,
    logLevel: 'silent',
    plugins: [viteSingleFile()],
    build: { outDir: 'out' },
  });
  const html = readFileSync(join(fixture, 'out', 'index.html'), 'utf8');
  assert.match(html, /inlinerProbe/);
  assert.match(html, /<style/);
  assert(
    !/<script[^>]+src=|<link[^>]+stylesheet/.test(html),
    'default build is self-contained for JS/CSS',
  );
  assert(existsSync(join(fixture, 'out', 'icon.svg')), 'public asset preserved by the real build');
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
console.log(
  'Repository single-file inliner: real build, JS/CSS, escaping, assets, glob exclusions and options passed',
);
