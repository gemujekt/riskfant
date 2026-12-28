// The built-in help and the documents: every section of the help has a place in its navigation, both
// languages have the same parts, and labels in quotation marks are the ones the interface shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import guide from '../src/i18n/ui-v2/guide.js';
import proposals from '../src/i18n/ui-v2-vorschlaege.js';
import { I18N } from '../src/i18n/index.js';
import { UI_V2_MESSAGES } from '../src/i18n/ui-v2.js';
import { registerTranslations } from '../src/core/i18n.js';
import { REPORT_SECTIONS, sectionLabel } from '../src/export/report-sections.js';

const LANGS = ['de', 'en'];
for (const lang of LANGS) registerTranslations(lang, { ...I18N[lang], ...UI_V2_MESSAGES[lang] });
const texts = (value) =>
  typeof value === 'string'
    ? [value]
    : value && typeof value === 'object'
      ? Object.values(value).flatMap(texts)
      : [];
const plain = (text) =>
  text
    .replace(/\u00a0/g, ' ')
    .replace(/ …$/, '')
    // The interface shows a number here, a document names the label.
    .replace(/ \(\{n\}\)$/, '')
    .trim();
const shown = Object.fromEntries(
  LANGS.map((lang) => [
    lang,
    new Set(
      texts([I18N[lang], UI_V2_MESSAGES[lang], proposals[lang]]).map((text) =>
        plain(text).toLowerCase(),
      ),
    ),
  ]),
);

test('every section belongs to a group of the navigation, in blocks that follow each other', () => {
  for (const lang of LANGS) {
    const groups = guide[lang].sections.map((section) => section.group);
    for (const [i, group] of groups.entries())
      assert.ok(
        UI_V2_MESSAGES[lang][`v2.shell.help.group.${group}`],
        `${lang}: ${guide[lang].sections[i].id} has the group ${group}`,
      );
    const order = groups.filter((group, i) => group !== groups[i - 1]);
    assert.equal(new Set(order).size, order.length, `${lang}: ${order}`);
  }
});

test('both languages have the same sections, questions and terms', () => {
  for (const part of ['sections', 'faq', 'glossary']) {
    const ids = LANGS.map((lang) => guide[lang][part].map((x) => x.id));
    assert.deepEqual(ids[0], ids[1], part);
    assert.equal(new Set(ids[0]).size, ids[0].length, `${part}: an identifier occurs twice`);
  }
});

test('labels in quotation marks are labels of the interface, in the help and in the documents', () => {
  const OTHER = [
    // Search terms and a word of the law.
    /^(#?\d+|T-\d+|PDF|Vorfall|incident|begrenztes Risiko|limited risk)$/i,
    // An answer in short, and the titles of two publications.
    /^(keine besonderen Kategorien|no special categories)$/,
    /^An Architectural Risk Analysis of /,
    // This button keeps its text with the profile editor.
    /^Neues Profil erstellen$/,
  ];
  const read = (file) =>
    fs.readFileSync(file, 'utf8').replace(/<img[^>]*>|!\[[^\]]*\]\([^)]*\)/g, '');
  const sources = [
    ['de', /„([^“”„]+)“/g, 'help', texts(guide.de).join('\n')],
    ['en', /“([^“”]+)”/g, 'help', texts(guide.en).join('\n')],
    ['de', /„([^“”„]+)“/g, 'manual/BENUTZERHANDBUCH.md'],
    ['en', /“([^“”]+)”/g, 'manual/USER-MANUAL.md'],
    ['en', /"([^"\n]+)"/g, 'docs/FEATURES.md'],
    ['en', /"([^"\n]+)"/g, 'docs/GETTING-STARTED.md'],
  ];
  for (const [lang, quoted, name, text = read(name)] of sources) {
    const labels = [...text.matchAll(quoted)].map((m) => plain(m[1]).replace(/[.,]$/, ''));
    assert.ok(labels.length > 20, name);
    const missing = labels.filter(
      (label) => !shown[lang].has(label.toLowerCase()) && !OTHER.some((re) => re.test(label)),
    );
    assert.deepEqual([...new Set(missing)], [], name);
  }
});

test('the manuals list the chapters of every report by the names and in the order of the report', () => {
  const MANUALS = {
    de: ['manual/BENUTZERHANDBUCH.md', 'KI-Risiko-Check', 'EU-KI-VO-Check', 'DSGVO-Check'],
    en: ['manual/USER-MANUAL.md', 'AI Risk Check', 'EU AI Act Check', 'GDPR Check'],
  };
  for (const [lang, [file, ...checks]] of Object.entries(MANUALS)) {
    // The table of the chapters has two columns, the one of the exports has four.
    const rows = fs.readFileSync(file, 'utf8').match(/^\| \*\*[^|]+\*\* \| [^|]+ \|$/gm);
    assert.equal(rows?.length, checks.length, file);
    for (const [i, report] of Object.keys(REPORT_SECTIONS).entries()) {
      const names = REPORT_SECTIONS[report]
        .filter((id) => id !== 'compare')
        .map((id) => sectionLabel(report, id, lang));
      assert.ok(rows[i].startsWith(`| **${checks[i]}** | ${names.join('; ')}`), `${file}: ${report}`);
    }
    assert.ok(rows[0].endsWith(`: ${sectionLabel('analysis', 'compare', lang)} |`), file);
  }
});

test('the help describes no licence acceptance: the application starts without one', () => {
  for (const text of [...texts(guide.de), ...texts(guide.en)])
    assert.doesNotMatch(text, /beim ersten Start akzeptiert|on first launch/);
});

test('the full export has one name in the texts of the interface', () => {
  for (const lang of LANGS)
    for (const [key, text] of Object.entries(UI_V2_MESSAGES[lang]))
      if (key.startsWith('v2.'))
        assert.doesNotMatch(text, /kombinierte[rn]? Export|combined export/i, key);
});

test('the ten sections of the GDPR Check carry the names of the interface', () => {
  for (const lang of LANGS) {
    const list = guide[lang].sections
      .find((section) => section.id === 'ablauf-dsgvo')
      .blocks.filter((block) => block.type === 'ul')
      .find((block) => block.items.every((item) => typeof item === 'string')).items;
    assert.equal(list.length, 10);
    for (const name of list) assert.ok(shown[lang].has(name.toLowerCase()), `${lang}: ${name}`);
  }
});

test('areas that are searched by a word have a view and words in both languages', () => {
  const PREFIX = 'v2.shell.search.words.';
  const keys = Object.keys(UI_V2_MESSAGES.de).filter((key) => key.startsWith(PREFIX));
  assert.ok(keys.length > 5);
  const sources = fs
    .globSync('src/ui-v2/{views,modules}/**/*.js')
    .map((file) => fs.readFileSync(file, 'utf8'))
    .join('\n');
  for (const key of keys) {
    const route = key.slice(PREFIX.length).replaceAll('.', '/');
    assert.ok(sources.includes(`'${route}'`), `no view for ${route}`);
    const [de, en] = LANGS.map((lang) => UI_V2_MESSAGES[lang][key].split('; ').length);
    assert.equal(de, en, key);
  }
});
