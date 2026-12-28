/**
 * Transition rule of Art. 111(2): a high-risk system placed on the market or put into service before
 * Chapter III applies has no start date for its obligations. Until its design is significantly
 * changed they never count as applicable, and every view and export says so in the same words.
 *
 * Usage: node --test tests/test-aiact-transition-rule.mjs
 */
import assert from 'node:assert/strict';
import test, { mock } from 'node:test';

import { installInterfaceLoader } from './helpers/interface-dom.mjs';

const BEFORE = '2026-12-26';
const DAYS = [BEFORE, '2027-12-02', '2028-01-10', '2028-08-02', '2030-09-01'];
mock.timers.enable({ apis: ['Date'], now: new Date(`${BEFORE}T10:00:00Z`) });
const at = (day) => mock.timers.setTime(Date.parse(`${day}T10:00:00Z`));

// Catalogue data are plain JSON imports, as the bundler reads them.
installInterfaceLoader();

const { registerTranslations, setLanguage } = await import('../src/core/i18n.js');
const { default: de } = await import('../src/i18n/de.js');
const { default: en } = await import('../src/i18n/en.js');
const { getState, resetState, setState } = await import('../src/core/state.js');
const { restoreModernAiActRuntime, readModernEuAiActRuntimeState } =
  await import('../src/core/eu-ai-act-runtime.js');
const { buildEuAiActComplianceViewState, toggleEuAiActComplianceRequirement } =
  await import('../src/core/eu-ai-act-compliance-state.js');
const { buildAiActWorkbook } = await import('../src/export/xlsx/eu-ai-act-workbook.js');
const { createXlsxApi, writeWorkbookBytes } = await import('../src/export/xlsx-lite.js');
const { buildDocxReports } = await import('../src/export/docx-report-build.js');
const { buildAiActMappingModel } = await import('../src/export/aiact-mapping-model.js');
const { renderMappingProfileCsv, validateMappingProfile } =
  await import('../src/export/mapping-profile-engine.js');
const { buildAnnexExportDoc } = await import('../src/export/annex-export-run.js');
const { buildEuAiActStateExport } = await import('../src/export/eu-ai-act-state-export.js');
const { generateAiActReportV3 } = await import('../src/export/pdf/v3/aiact.js');
const { unzip } = await import('../src/export/zip-store.js');
const { classify } = await import('./helpers/ai-act-answers.mjs');
const { COMPLETE } = await import('./helpers/gdpr-answers.mjs');
const { gdprReportText } = await import('./helpers/gdpr-report-text.mjs');
const { pdfPlainText } = await import('./helpers/pdf-plain-bytes.mjs');
registerTranslations('de', de);
registerTranslations('en', en);

const STATE = {
  de: 'erst bei erheblicher Änderung der Konzeption (Art. 111 Abs. 2)',
  en: 'only after a significant design change (Art. 111(2))',
};
const AUTHORITIES = {
  de: 'müssen Anbieter und Betreiber die Anforderungen in jedem Fall bis zum 2. August 2030 erfüllen',
  en: 'providers and deployers must in any case meet the requirements by 2 August 2030',
};
/** The replaced start dates in the notations of the exports. */
const START = /(2\.\sDezember\s2027|2\.\sAugust\s2028|2\sDecember\s2027|2\sAugust\s2028|02\.12\.2027|02\.08\.2028|02\/12\/2027|02\/08\/2028|2027-12-02|2028-08-02)/;
const has = (text, part) => text.toLowerCase().includes(part.toLowerCase());

const CREDIT = { HR4: ['essentialCredit'], R5: ['annexIII5bCredit'] };
/** name, answers, obligation groups of Chapter III */
const LEGACY = [
  ['provider, Annex III', { HR4: ['employment'] }, ['providerHighRisk']],
  ['provider, Annex I', { HR2: ['lifts'] }, ['providerHighRisk']],
  ['provider, both', { HR2: ['lifts'], HR4: ['employment'] }, ['providerHighRisk']],
  [
    'deployer, Annex III',
    { E1: 'deployer', ...CREDIT },
    ['deployerHighRisk', 'fundamentalRightsImpactAssessment'],
  ],
  ['deployer, Annex I', { E1: 'deployer', HR2: ['lifts'] }, ['deployerHighRisk']],
  [
    'deployer, both',
    { E1: 'deployer', HR2: ['lifts'], ...CREDIT },
    ['deployerHighRisk', 'fundamentalRightsImpactAssessment'],
  ],
  ['importer, Annex III', { E1: 'importer', HR4: ['employment'] }, ['importerHighRisk']],
  ['distributor, Annex I', { E1: 'distributor', HR2: ['lifts'] }, ['distributorHighRisk']],
  // Section B leaves the date of Annex III as the only one that applies directly (Art. 2(2)).
  [
    'provider, Annex III beside Section B',
    { HR1: ['motorVehicles'], HR4: ['employment'] },
    ['providerHighRisk'],
  ],
];
const legacy = (map, more = []) => ({ ...map, E4: ['article111LegacyTypeModel', ...more] });
const view = () => buildEuAiActComplianceViewState(getState('aiact'));
const groupOf = (state, id) => state.obligations.find((group) => group.id === id);

for (const [name, map, ids] of LEGACY) {
  test(`${name}: the obligations of Chapter III never count as applicable`, () => {
    at(BEFORE);
    classify(legacy(map));
    const now = view().totalCount;
    for (const day of DAYS) {
      at(day);
      const state = view();
      for (const id of ids) {
        const group = groupOf(state, id);
        assert.equal(group.deadlineInfo.labelDe, STATE.de, `${id} ${day}`);
        assert.equal(group.deadline, STATE.en);
        assert.equal(group.deadlineDate, null);
        assert.equal(group.operativeTotalCount, 0, `${id} counts as applicable on ${day}`);
        assert.ok(group.futureReadinessTotalCount > 3);
        assert.ok(group.items.every((item) => item.isApplicable === false));
      }
      assert.equal(state.totalCount, now, day);
      // Requirements without a start date are planned after those that apply.
      assert.ok(!ids.includes(state.nextItems[0].obligationId));
    }
  });
}

test('after a significant design change, and without the rule, the start date stays', () => {
  for (const [name, map, ids] of LEGACY) {
    for (const E4 of [['none'], ['article111LegacyTypeModel', 'significantDesignChange']]) {
      at(BEFORE);
      classify({ ...map, E4 });
      assert.equal(groupOf(view(), ids[0]).operativeTotalCount, 0, name);
      at('2028-08-02');
      const group = groupOf(view(), ids[0]);
      assert.ok(group.operativeTotalCount > 3, `${name} ${E4}`);
      assert.doesNotMatch(JSON.stringify(group), /Art\. 111/);
    }
  }
});

test('the start of Art. 27 follows the rule also when only R5 names the use under Annex III', async () => {
  const facts = legacy({ E1: 'deployer', HR2: ['lifts'], R5: ['annexIII5bCredit'] });
  for (const day of DAYS) {
    at(day);
    for (const HR4 of [['none'], ['essentialCredit']]) {
      classify({ ...facts, HR4 });
      const group = groupOf(view(), 'fundamentalRightsImpactAssessment');
      assert.equal(group.deadline, STATE.en, `${HR4} ${day}`);
      assert.equal(group.operativeTotalCount, 0, `${HR4} ${day}`);
    }
  }
  at('2028-08-15');
  classify(facts);
  assert.doesNotMatch((await outputs('de')).pdf, /gilt (nach der aktuellen Einstufung )?seit dem 2\. Dezember 2027/);
});

test('a rule outside Chapter III keeps its date (Art. 4, Art. 50)', () => {
  at('2028-01-10');
  classify(legacy({ HR4: ['employment'], R4: ['interactNaturalPersons'] }));
  for (const id of ['aiLiteracy', 'transparencyNaturalPersons'])
    assert.ok(groupOf(view(), id).operativeTotalCount > 0, id);
});

const pdfText = (bytes) =>
  [...pdfPlainText(bytes).matchAll(/\(((?:\\.|[^\\()])*)\) Tj/g)]
    .map(([, line]) => line.replace(/\\(.)/g, '$1'))
    .join(' ')
    .replace(/\s+/g, ' ');
const officeText = async (bytes) =>
  (await unzip(bytes))
    .filter((file) => /\.xml$/.test(file.path))
    .map((file) => new TextDecoder().decode(file.data).replace(/<[^>]+>/g, ' '))
    .join(' ')
    .replace(/\s+/g, ' ');
const { normalized: CSV_PROFILE } = validateMappingProfile({
  schemaVersion: '1.0',
  profileId: 'x-deadlines',
  label: 'Deadlines',
  module: 'euAiAct',
  targetKind: 'csv',
  csv: {},
  json: {},
  iterate: 'obligations',
  targetSchema: ['title', 'deadline', 'deadlineDate', 'deadlineStatus'].map((name) => ({
    name,
    type: 'string',
  })),
  bindings: Object.fromEntries(
    ['title', 'deadline', 'deadlineDate', 'deadlineStatus'].map((name) => [
      name,
      { from: 'field', source: `item.${name}`, pipeline: [], fallback: '' },
    ]),
  ),
});
async function outputs(lang) {
  setLanguage(lang);
  const { workbook } = buildAiActWorkbook(createXlsxApi(() => {}), { lang });
  const [docx] = await buildDocxReports({ modules: ['aiact'], lang });
  const annex = async (format) => {
    const { doc, stub } = await buildAnnexExportDoc({ format });
    return { doc, stub };
  };
  return {
    pdf: pdfText(
      await generateAiActReportV3(lang, { returnBytes: true, now: new Date(), measureItems: [] }),
    ),
    word: await officeText(docx.bytes),
    excel: await officeText(writeWorkbookBytes(workbook)),
    csv: renderMappingProfileCsv(CSV_PROFILE, buildAiActMappingModel({ lang })).csv,
    oscal: (await annex('oscal')).doc,
    annexIv: await annex('annex-iv'),
    dossier: await annex('operator-dossier'),
    json: buildEuAiActStateExport({ now: new Date() }).aiact,
  };
}
/** What follows the title of an obligation group, up to the next cell of another group. */
const after = (text, title, length = 200) =>
  text
    .split(title)
    .slice(1)
    .map((part) => part.slice(0, length))
    .join(' ');

const TITLE = {
  providerHighRisk: ['Anbieterpflichten: Hochrisiko-KI-System', 'Provider Obligations'],
  deployerHighRisk: ['Betreiberpflichten: Hochrisiko-KI-System', 'Deployer Obligations'],
};

for (const day of [BEFORE, '2028-08-15']) {
  for (const [name, map, ids] of LEGACY.slice(0, 6)) {
    test(`${name}, ${day}: every output states the rule, none a start date`, async () => {
      at(day);
      classify(legacy(map));
      for (const lang of ['de', 'en']) {
        const out = await outputs(lang);
        const title = TITLE[ids[0]][lang === 'de' ? 0 : 1];
        for (const kind of ['pdf', 'word', 'excel']) {
          assert.ok(has(out[kind], STATE[lang]), `${kind} ${lang}: state`);
          assert.ok(has(out[kind], AUTHORITIES[lang]), `${kind} ${lang}: public authorities`);
        }
        assert.ok(has(out.csv, STATE[lang]), out.csv);
        assert.doesNotMatch(out.csv, START);
        for (const kind of ['word', 'excel'])
          assert.doesNotMatch(after(out[kind], title, 120), START, `${kind} ${lang}`);
        // The report names the replaced date only as the day from which a change counts.
        assert.doesNotMatch(
          out.pdf,
          lang === 'de'
            ? /(gilt|gelten|geltend|erforderlich|Frist am|Offen|erfüllt) (ab |ab dem |seit dem )?(2\. Dezember 2027|2\. August 2028)/
            : /(applies|apply|applicable|required|deadline on|Open|fulfilled) (from |since )?(2 December 2027|2 August 2028)/,
        );
        assert.match(out.pdf, lang === 'de' ? /siehe Art\. 111 Abs\. 2/ : /see Art\. 111\(2\)/);

        const [component] = out.oscal['oscal-bundle']['component-definition'].components;
        const requirements = component['control-implementations'][0]['implemented-requirements'];
        const conditions = requirements.flatMap((entry) =>
          (entry.props || []).filter((prop) => prop.name === 'start-condition'),
        );
        assert.ok(conditions.length > 0, 'oscal');
        const marked = requirements
          .flatMap((entry) => entry.statements)
          .filter((entry) => entry.props.some((prop) => prop.value === 'significant-design-change'));
        assert.ok(marked.length > 5, 'oscal: each requirement carries the condition');
        for (const { remarks } of conditions) {
          assert.ok(has(remarks, STATE[lang]) && has(remarks, AUTHORITIES[lang]), remarks);
        }

        const own = ids[0] === 'providerHighRisk' ? out.annexIv : out.dossier;
        assert.equal(own.stub, null);
        const notes = own.doc.sections.flatMap((section) => section.notes);
        const planned = notes.filter((note) => has(note, STATE[lang]));
        assert.ok(planned.length > 0, `${ids[0]}: ${notes.join('\n')}`);
        for (const note of planned) assert.ok(has(note, AUTHORITIES[lang]), note);
        assert.doesNotMatch(notes.join(' '), /späteren Datum|later date/);
        assert.ok(
          own.doc.planningContext.futureReadiness.requirements.some(
            (row) => row.startCondition === 'significant-design-change',
          ),
        );

        for (const id of ids) {
          const group = out.json.obligations.find((entry) => entry.id === id);
          assert.equal(group.deadline, STATE.en);
          assert.equal(group.deadlineInfo.operativeDeadlineDate, null);
          assert.equal(group.deadlineInfo.transition.publicAuthoritiesBy, '2030-08-02');
        }
      }
    });
  }
}

test('GDPR report: the link to Art. 27 follows the same rule', async () => {
  const answers = { ...COMPLETE, 'dsfa-1': 'yes', 'rechte-4': 'yes' }; // DPIA required
  for (const day of [BEFORE, '2028-08-15']) {
    at(day);
    classify(legacy({ E1: 'deployer', ...CREDIT }));
    const german = await gdprReportText(answers, 'de');
    assert.match(german, /Art\. 27 gilt .* erst, wenn seine Konzeption erheblich verändert wird/);
    assert.match(german, /in jedem Fall bis zum 2\. August 2030/);
    assert.doesNotMatch(german, /2\. Dezember 2027/);
    assert.match(await gdprReportText(answers, 'en'), /only if its design is significantly changed/);
    classify({ E1: 'deployer', ...CREDIT });
    assert.match(await gdprReportText(answers, 'de'), /2\. Dezember 2027/);
  }
});

test('the note on Art. 27 by operation of law leaves the start to the obligation group', async () => {
  at(BEFORE);
  classify(legacy({ E1: 'deployer', HR4: ['essentialCredit'], R5: ['none'] }));
  const out = await outputs('de');
  for (const kind of ['pdf', 'word', 'excel']) {
    assert.match(out[kind], /kraft Gesetzes für jeden Betreiber/);
    assert.doesNotMatch(out[kind], /gilt ab dem 2\. Dezember 2027/);
  }
});

test('stored assessments and their confirmations stay as they are', () => {
  const facts = ['article111LegacyTypeModel'];
  for (const [map, given] of [
    // Confirmed before the start date, and confirmed when the application counted the duty as applicable.
    [{ HR4: ['employment'] }, { day: BEFORE, layer: 'future-readiness', from: '2027-12-02' }],
    [{ HR4: ['employment'] }, { day: '2027-12-20', layer: 'operative-compliance', from: '2027-12-02' }],
    [{ HR2: ['lifts'] }, { day: '2028-08-20', layer: 'operative-compliance', from: '2028-08-02' }],
    [
      { HR2: ['lifts'], HR4: ['employment'] },
      { day: '2027-12-20', layer: 'operative-compliance', from: '2027-12-02' },
    ],
  ]) {
    at(given.day);
    classify({ ...map, E4: facts });
    const [item] = groupOf(view(), 'providerHighRisk').items;
    toggleEuAiActComplianceRequirement({
      key: item.key,
      obligationId: item.obligationId,
      checked: true,
    });
    const slice = structuredClone({
      ...readModernEuAiActRuntimeState({ includeEmpty: true }),
      ...getState('aiact'),
    });
    const confirmation = slice.complianceCheckAttestations[item.key];
    // The date of the provision stays in the file, earlier versions compare with it.
    assert.equal(confirmation.attestedApplicableFrom, given.from);
    confirmation.attestedCompletionLayer = given.layer;
    const before = JSON.stringify(slice.complianceCheckAttestations);

    at('2028-09-01');
    resetState('aiact');
    setState('aiact', structuredClone(slice));
    const restored = restoreModernAiActRuntime(structuredClone(slice));
    assert.notEqual(restored?.importedClassificationReview?.required, true);
    const state = view();
    assert.equal(state.attestationReviewRequiredCount, 0, given.layer);
    assert.equal(groupOf(state, 'providerHighRisk').futureReadinessCheckedCount, 1);
    assert.equal(JSON.stringify(getState('aiact').complianceCheckAttestations), before);

    // The design changes later: the duty applies, the confirmation is still good.
    classify({ ...map, E4: [...facts, 'significantDesignChange'] });
    setState('aiact', {
      complianceKeySchemaVersion: slice.complianceKeySchemaVersion,
      complianceChecks: slice.complianceChecks,
      complianceAttestationSchemaVersion: slice.complianceAttestationSchemaVersion,
      complianceCheckAttestations: slice.complianceCheckAttestations,
    });
    const changed = view();
    assert.equal(changed.attestationReviewRequiredCount, 0);
    assert.equal(groupOf(changed, 'providerHighRisk').operativeCheckedCount, 1);
  }
});
