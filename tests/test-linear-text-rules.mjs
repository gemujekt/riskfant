#!/usr/bin/env node
// Texts from project files, imported catalogues and profiles pass through the text rules of the
// interface and the exports. A long run of spaces, dots, hyphens or brackets in such a text must not
// slow them down: every rule reads the text in linear time. The examples pin the visible result.
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { assertLinear, longRun } from './helpers/linear-time.mjs';

// The interface modules import style sheets, which only the bundler understands.
registerHooks({
  load: (url, context, next) =>
    url.endsWith('.css') ? { format: 'module', source: '', shortCircuit: true } : next(url, context),
});
const element = (tag) => ({
  tag,
  attributes: {},
  childNodes: [],
  append(...kids) {
    this.childNodes.push(...kids);
  },
  appendChild(kid) {
    this.childNodes.push(kid);
    return kid;
  },
  setAttribute(name, value) {
    this.attributes[name] = value;
  },
  get textContent() {
    return this.text ?? this.childNodes.map((kid) => kid.textContent).join('');
  },
  set textContent(value) {
    this.text = value;
  },
});
const { setLanguage } = await import('../src/core/i18n.js');
const { getAiActArticleInfo } = await import('../src/data/eu-ai-act/article-info.js');
const { dropDsfaVerdictLead } = await import('../src/export/gdpr-findings.js');
const { normalizeExportText } = await import('../src/export/tabular-text.js');
const { exportText, exportTextViolations } = await import('../src/export/export-text-rules.js');
const { v2FitLine, v2WrapBreak } = await import('../src/export/pdf/v3/shared.js');
const { normaliseDescription } = await import('../src/export/pdf/report-shared.js');
const { parseSvgDimensions } = await import('../src/export/pdf/svg-raster.js');
const { aiActReviewReasonsLabel } = await import('../src/export/xlsx/eu-ai-act-labels.js');
const { localizeDsgvoArticleRef } = await import('../src/data/dsgvo/article-ref-i18n.js');
const { normalizeThreatReferenceMappings } = await import('../src/data/threats/reference-evidence.js');
const { buildInfoDialogContent } = await import('../src/components/info-dialog.js');
const { noDots, h } = await import('../src/ui-v2/lib/dom.js');
const { qTitle, dispText } = await import('../src/ui-v2/modules/dsgvo/engine.js');
const { wt, uiText, plainTitle } = await import('../src/ui-v2/modules/kivo/display.js');
const { keepHyphens } = await import('../src/ui-v2/modules/dsgvo/panels.js');
const { axisTooltip, levelText } = await import('../src/ui-v2/modules/risiko/model.js');

// Set after the imports: some modules register listeners when they find a document.
globalThis.document = {
  createElement: element,
  createElementNS: (_ns, tag) => element(tag),
  createTextNode: (text) => ({ textContent: text }),
  createDocumentFragment: () => element('#fragment'),
};

let failures = 0;
const step = (label, fn) => {
  try {
    fn();
    console.log(`OK   ${label}`);
  } catch (e) {
    failures += 1;
    console.log(`FAIL ${label}\n     ${e.message.split('\n').join('\n     ')}`);
  }
};
const check = (label, examples, extremes) => {
  step(`${label}: result`, () => {
    for (const [actual, expected] of examples()) assert.deepEqual(actual, expected);
  });
  for (const [name, run] of Object.entries(extremes)) step(`${label}: ${name}`, () => assertLinear(name, run));
};
const SPACES = longRun(' ');
const spaced = `a${SPACES}b`;
const dashes = longRun('a - ');
const DASH_EXTREMES = (run) => ({
  spaces: () => run(`${spaced} - c`),
  'spaces and a middle dot': () => run(`${spaced} \u00b7 c`),
  'many dashes': () => run(dashes),
  'spaces after a full stop': () => run(`a.${SPACES}b - c \u2014 d`),
  'leading spaces and many dashes': () => run(SPACES + dashes),
});
setLanguage('de');

check(
  'Reference lists of the EU AI Act',
  () => [
    [getAiActArticleInfo('Art. 6 ;  Art. 9').text, getAiActArticleInfo('Art. 6; Art. 9').text],
    [getAiActArticleInfo('Art. 6, Art. 9').title, 'Art. 6, Art. 9 - Legal context'],
  ],
  { spaces: () => getAiActArticleInfo(spaced), separators: () => getAiActArticleInfo(longRun('; ')) },
);
check(
  'Verdict lead of the DPIA reasoning',
  () => [
    [dropDsfaVerdictLead('DSFA zwingend erforderlich: große Datenmengen.'), 'Große Datenmengen.'],
    [
      dropDsfaVerdictLead('DSFA zwingend erforderlich gemäß Art. 35 Abs. 3 lit. b DSGVO: große Datenmengen.'),
      'Art. 35 Abs. 3 lit. b DSGVO: große Datenmengen.',
    ],
    [dropDsfaVerdictLead('DPIA mandatory under Art. 35(3)(b) GDPR: large scale.'), 'Art. 35(3)(b) GDPR: large scale.'],
    [dropDsfaVerdictLead('DPIA required (Art. 35(1)): large scale.'), 'Large scale.'],
    [dropDsfaVerdictLead('DPIA required (WP 248): large scale.'), 'WP 248: large scale.'],
    [dropDsfaVerdictLead('Other text: stays.'), 'Other text: stays.'],
  ],
  {
    spaces: () => dropDsfaVerdictLead(`DPIA under Art. 35:${SPACES}`),
    'spaces and text': () => dropDsfaVerdictLead(`DPIA under Art. 35:${SPACES}x`),
  },
);
check(
  'Table texts',
  () => [
    [normalizeExportText('Lieferkette - Infrastruktur', 'de'), 'Lieferkette: Infrastruktur'],
    [normalizeExportText('1 \u00b7 Sicherung', 'de'), '1. Sicherung'],
    [normalizeExportText('9 - 10', 'de'), '9 bis 10'],
    [normalizeExportText('Eins, zwei - drei', 'de'), 'Eins, zwei, drei'],
    [normalizeExportText('Satz eins. Label - Text', 'de'), 'Satz eins. Label: Text'],
  ],
  DASH_EXTREMES((text) => normalizeExportText(text, 'de')),
);
check(
  'Document texts',
  () => [
    [exportText('Lieferkette - Infrastruktur', 'de'), 'Lieferkette: Infrastruktur'],
    [exportText('a - b - c', 'de'), 'a, b, c'],
    [exportText('Bejaht - Die Beschreibung', 'de'), 'Bejaht. Die Beschreibung'],
    [['a - b', '9  -  b', 'a-b'].map((text) => exportTextViolations(text).includes('spaced-hyphen')), [true, true, false]],
  ],
  { ...DASH_EXTREMES((text) => exportText(text, 'de')), 'check of a text': () => exportTextViolations(spaced) },
);
check(
  'Interface texts',
  () => [
    [noDots('Threat Catalog - Initial'), 'Threat Catalog: Initial'],
    [noDots('9 - 10'), '9 - 10'],
    [noDots('1 \u00b7 Sicherung'), '1. Sicherung'],
    [noDots('Eins, zwei \u2014 drei'), 'Eins, zwei, drei'],
    [h('p', {}, 'Risiko = A + B heute').childNodes[0].childNodes.map((n) => n.textContent), ['Risiko = A + B', ' heute']],
  ],
  {
    ...DASH_EXTREMES(noDots),
    'a long word': () => h('p', {}, longRun('a')),
  },
);
check(
  'Texts of the EU AI Act Check',
  () => [
    [uiText('Closed-Loop - Prüfung offen', 'de'), uiText('Closed-Loop  -  Prüfung offen', 'de')],
    [uiText('Label - Text', 'de'), 'Label: Text'],
    [uiText('Eins, zwei - drei', 'de'), 'Eins, zwei, drei'],
    [plainTitle('Transparenz \u2014 Kennzeichnung'), 'Transparenz: Kennzeichnung'],
    [wt('no.such.key', '{a} und {b}', { a: 1 }), '1 und {b}'],
  ],
  {
    ...DASH_EXTREMES((text) => uiText(text, 'de')),
    'title with spaces': () => plainTitle(spaced),
    'open brackets': () => wt('no.such.key', longRun('{|')),
  },
);
check(
  'Texts of the GDPR Check',
  () => [
    [dispText('WP 248 - DSFA-Kriterien').replace(/\u00a0/g, ' '), 'WP 248: DSFA-Kriterien'],
    [qTitle({ id: 'dsfa-muss-x', text: 'Titel (DSK-Muss-Liste Nr. 3).' }), 'Titel.'],
    [qTitle({ id: 'dsfa-muss-x', text: 'Titel  (No. 12) ' }), 'Titel'],
    [localizeDsgvoArticleRef('Art. 5 und Art. 6', 'en'), 'Art. 5 and Art. 6'],
    [
      [].concat(keepHyphens('Die Muss-Liste gilt')).map((n) => n.textContent ?? n),
      ['Die ', 'Muss-Liste', ' gilt'],
    ],
  ],
  {
    'hyphen rule': () => dispText(spaced),
    'question title': () => qTitle({ id: 'dsfa-muss-x', text: spaced }),
    'article reference': () => localizeDsgvoArticleRef(spaced, 'en'),
    'a long word': () => keepHyphens(longRun('0')),
  },
);
check(
  'Labels of an imported risk model',
  () => [
    [axisTooltip({ tooltip: { de: 'Text (SB) \u2013 mit Einschub \u2013 weiter' } }), 'Text, mit Einschub, weiter'],
    [axisTooltip({ tooltip: { de: 'Hoch \u2013 Text' } }), 'Hoch: Text'],
    [levelText({ label: { de: 'SB2 \u2013 Hoch / Vertraulich (2)' } }), 'Hoch / Vertraulich'],
    [levelText({ label: { de: 'Hoch' } }), 'Hoch'],
  ],
  {
    'tooltip with spaces': () => axisTooltip({ tooltip: { de: spaced } }),
    'tooltip with dashes': () => axisTooltip({ tooltip: { de: ` \u2013 ${longRun(' ', 2000)}b` } }),
    'level with spaces': () => levelText({ label: { de: `0-${SPACES}x\ny` } }),
    'level with spaces inside': () => levelText({ label: { de: spaced } }),
  },
);
// A document that measures one unit per character.
const paper = { setFont() {}, setFontSize() {}, setTextColor() {}, getTextWidth: (t) => t.length };
const wrap = (text, width) => v2WrapBreak(paper, text, width / 0.97, 8);
check(
  'Report helpers',
  () => [
    [normaliseDescription('a  \n\n  b   c '), 'a b c'],
    [parseSvgDimensions('<svg viewBox=" 0 0 40 20 ">'), { width: 40, height: 20 }],
    [aiActReviewReasonsLabel('a:x | b:x', 'de'), aiActReviewReasonsLabel(['a:x', 'b:x'], 'de')],
    [v2FitLine({ getTextWidth: (t) => t.length }, 'abc, def', 5.2), 'abc…'],
    // Day and month stay on one line, several spaces count as one.
    [wrap('Gilt ab 2. Dezember 2027', 20.5), ['Gilt ab 2. Dezember', '2027']],
    [wrap('Gilt ab 2. Dezember 2027', 14.5), ['Gilt ab', '2. Dezember', '2027']],
    [wrap('one   two    three', 7.5), ['one two', 'three']],
    [wrap('Seite 12 von 20', 9.5), ['Seite 12', 'von 20']],
  ],
  {
    'description with spaces': () => normaliseDescription(spaced),
    'table text with spaces': () => wrap(spaced, 40),
    'table text with days and spaces': () => wrap(`2.${longRun(' ')}Dezember 2027`, 40),
    'image size': () => parseSvgDimensions(`<svg viewBox="${longRun(' ', 4000)}`),
    'review reasons': () => aiActReviewReasonsLabel(spaced, 'de'),
    'shortened line': () =>
      v2FitLine({ getTextWidth: (t) => (t.endsWith('…') ? 1 : 99) }, `a${longRun('\t;')}b`, 10),
  },
);
check(
  'Lists in information dialogs and mappings',
  () => [
    [JSON.stringify(buildInfoDialogContent('a | b')) === JSON.stringify(buildInfoDialogContent('a  |  b')), true],
    [normalizeThreatReferenceMappings({ mitre: 'A ; B' }).mappings.mitre, ['A', 'B']],
  ],
  {
    dialog: () => buildInfoDialogContent(spaced),
    mappings: () => normalizeThreatReferenceMappings({ mitre: spaced }),
  },
);

console.log(failures ? `\n${failures} checks failed` : '\nAll checks passed');
process.exit(failures ? 1 : 0);
