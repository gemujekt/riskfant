/**
 * EU AI Act classification: which legal basis, role and duty follow from the answers, and how
 * assessments stored under an earlier question tree are read.
 */

import test from 'node:test';
import assert from 'node:assert/strict';

import {
  backModernAiActQuestion,
  configureModernAiActLegalStatus,
  getModernAiActCurrentQuestion,
  getModernAiActVisibleOptions,
  nextModernAiActQuestion,
  readModernEuAiActRuntimeState,
  restartModernAiActRuntime,
  restoreModernAiActRuntime,
  selectModernAiActOption,
  toggleModernAiActOption,
} from '../src/core/eu-ai-act-runtime.js';
import {
  buildEuAiActComplianceViewState,
  toggleEuAiActComplianceRequirement,
} from '../src/core/eu-ai-act-compliance-state.js';
import {
  EU_AI_ACT_QUESTIONNAIRE_REVISION,
  openQuestionOfStoredCheck,
} from '../src/core/eu-ai-act-questionnaire-revision.js';
import { buildRkfProjectFile, validateRkfProjectFile } from '../src/core/project-file.js';
import { readEuAiActExportState } from '../src/core/eu-ai-act-state.js';
import { resolveFriaApplicabilityFromSlice } from '../src/data/eu-ai-act/fria.js';
import { rc as QUESTIONS } from '../src/data/eu-ai-act/questions.js';
import { STATUS_NOTE_KEYS } from '../src/data/eu-ai-act/status-note-keys.js';
import { getEuAiActLocalizedQuestion } from '../src/data/eu-ai-act/locale-apply.js';
import {
  computeEaiStatus,
  computeRiskClass,
  isStoredCheckOpen,
} from '../src/portfolio/progress-extract.js';
import { resolveAiActDeadline } from '../src/data/eu-ai-act/norm-calendar.js';
import { OBLIGATIONS_CATALOG } from '../src/data/eu-ai-act/obligations.js';
import { TRANSLATIONS_DE } from '../src/data/eu-ai-act/translations-de.js';
import { buildAiActModel } from '../src/export/xlsx/eu-ai-act-workbook.js';
import { keySentence } from '../src/export/pdf/v3/aiact.js';
import { deriveObligationProgressStatus } from '../src/export/mapping-profile-vocabulary.js';
import { registerTranslations } from '../src/core/i18n.js';
import { getState, resetState, setState } from '../src/core/state.js';
import de from '../src/i18n/de.js';
import en from '../src/i18n/en.js';

registerTranslations('de', de);
registerTranslations('en', en);

const DAY = '2026-12-22';
const LATER = '2027-12-02';
const EXCEPTION = [
  'narrowProceduralTask',
  'noSignificantRisk',
  'noProfiling',
  'documentedAssessment',
];
const DEFAULTS = {
  A0: 'yes',
  E1: 'provider',
  E3: ['placedTogether'],
  HR2R: 'potentialSafetyComponent',
  HR7: 'yes',
  HR8: 'yes',
  HR3: 'requiredHealthSafety',
  HR5: ['yes'],
  S1: ['placeOnMarketAI'],
  R2A: 'no',
  R4B: 'notObvious',
  R4C: 'exceptionDoesNotApply',
  R4A: 'no',
};
const MANUFACTURER = { E1: 'productManufacturer', S1: ['productManufacturerPlacesOnMarket'] };
const DEPLOYER = { E1: 'deployer', S1: ['establishedInEU'] };
const IMPORTER = { E1: 'importer', S1: ['importerInEU'] };

const read = () => readModernEuAiActRuntimeState({ includeEmpty: true });

function answerCurrent(map) {
  const question = getModernAiActCurrentQuestion();
  const answer = map[question.id] ?? DEFAULTS[question.id] ?? ['none'];
  const selected = [read().selectedAnswer].flat().filter(Boolean);
  if (question.type === 'multi') {
    for (const value of selected) if (!answer.includes(value)) toggleModernAiActOption(value);
    for (const value of answer) if (!selected.includes(value)) toggleModernAiActOption(value);
  } else selectModernAiActOption(answer);
  nextModernAiActQuestion();
  assert.notEqual(getModernAiActCurrentQuestion()?.id, question.id, `${question.id} takes ${answer}`);
}

function complete(map = {}) {
  for (let guard = 0; guard < 60 && getModernAiActCurrentQuestion(); guard += 1) answerCurrent(map);
  return read();
}

function classify(map) {
  restartModernAiActRuntime({ asOfDate: DAY });
  configureModernAiActLegalStatus({ asOfDate: DAY });
  const state = complete(map);
  const duties = Object.fromEntries(
    buildEuAiActComplianceViewState(state, {
      legalStatusOptions: { asOfDate: DAY },
    }).obligations.map((item) => [item.id, item.deadlineDate || item.deadlineStatus]),
  );
  return { state, duties, cls: state.aiActRiskClass, asked: state.answerPath.map((e) => e.questionId) };
}

test('Annex III is assessed for product manufacturers without an Annex I basis', () => {
  for (const facts of [
    { HR6: ['none'] },
    { HR6: ['lifts'], HR7: 'no', HR8: 'no' },
    { HR6: ['none'], E4: ['additionalProviderRole'] },
  ]) {
    const { cls, duties, state } = classify({ ...MANUFACTURER, ...facts, HR4: ['employment'] });
    assert.equal(cls, 'high');
    assert.equal(duties.providerHighRisk, LATER);
    assert.equal(state.becomeProvider, true);
    const free = classify({ ...MANUFACTURER, ...facts });
    assert.ok(free.asked.includes('HR4'));
    assert.equal(free.cls, 'manufacturerOnly');
  }
  const exempt = classify({ ...MANUFACTURER, HR4: ['employment'], HR5: EXCEPTION });
  assert.equal(exempt.cls, 'manufacturerOnly');
  assert.ok('notifyNCA' in exempt.duties);
});

test('a manufacturer outside Art. 2(1)(e) is assessed in its additional roles', () => {
  const outside = { ...MANUFACTURER, E3: ['none'], HR4: ['employment'] };
  assert.equal(classify(outside).cls, 'outOfScope');
  const provider = classify({ ...outside, E4: ['additionalProviderRole'], S1: ['placeOnMarketAI'] });
  assert.equal(provider.cls, 'high');
  assert.ok('providerHighRisk' in provider.duties);
  const deployer = classify({ ...outside, E4: ['additionalDeployerRole'], S1: ['establishedInEU'] });
  assert.equal(deployer.cls, 'high');
  assert.ok('deployerHighRisk' in deployer.duties);
  assert.ok(!('providerHighRisk' in deployer.duties));
  assert.ok(!('productManufacturer' in deployer.duties));
  assert.throws(
    () => classify({ ...outside, E4: ['additionalDeployerRole'] }),
    /S1 takes productManufacturerPlacesOnMarket/,
    'the manufacturer fact is not offered',
  );
});

test('Annex I Section B limits the AI Act to Art. 2(2)', () => {
  const offered = QUESTIONS.HR6.options.map((option) => option.value);
  for (const law of QUESTIONS.HR1.options.map((option) => option.value)) {
    assert.ok(offered.includes(law), law);
    if (law === 'none') continue;
    const { cls, duties, state } = classify({ ...MANUFACTURER, HR6: [law] });
    assert.equal(cls, 'high');
    assert.deepEqual(Object.keys(duties), ['annexISectionBLimited'], law);
    assert.equal(state.becomeProvider, false);
  }
  const sectionA = classify({ ...MANUFACTURER, HR6: ['lifts'] });
  assert.equal(sectionA.state.becomeProvider, true);
  assert.ok('providerHighRisk' in sectionA.duties);

  // Neither a rebranding nor an exempt Annex III area opens Chapter III.
  for (const role of [{}, DEPLOYER, IMPORTER]) {
    const { duties } = classify({
      ...role,
      E2: ['rename'],
      E2A: ['ownOrganisation'],
      HR1: ['motorVehicles'],
      HR4: ['employment'],
      HR5: EXCEPTION,
    });
    for (const id of ['handover', 'providerHighRisk', 'deployerHighRisk', 'importerHighRisk'])
      assert.ok(!(id in duties), id);
  }
  // Art. 2(2) does not list Art. 4a, so it is not shown as applicable.
  const ART4A = { R2B: ['highRiskProvider'], R2C: ['strictlyNecessary'], R2D: ['incomplete'] };
  for (const R2A of ['yes', 'unknown']) {
    const { duties, state } = classify({ HR1: ['motorVehicles'], R2A, ...ART4A });
    assert.ok('annexISectionBLimited' in duties, R2A);
    assert.ok(!('specialCategoryBiasSafeguards' in duties), R2A);
    const notes = state.statusNotes.filter((note) => note.includes('Art. 4a'));
    assert.deepEqual(notes.map((note) => note.slice(0, 49)), [
      'The system is high-risk only under Annex I, Secti',
    ]);
  }
  assert.ok(
    'specialCategoryBiasSafeguards' in
      classify({ HR1: ['motorVehicles'], HR4: ['employment'], R2A: 'yes', ...ART4A }).duties,
  );
  // An Annex III basis of its own does.
  assert.ok('providerHighRisk' in classify({ HR1: ['motorVehicles'], HR4: ['employment'] }).duties);
});

test('Art. 2(13) concerns high-risk systems under Annex I Section A only', () => {
  const has = (map) => 'sectoralEquivalenceReview' in classify(map).duties;
  assert.equal(has({ HR2: ['lifts'] }), true);
  assert.equal(has({ HR2: ['lifts'], HR2R: 'integrationOnly' }), false);
  assert.equal(has({ HR2: ['lifts'], HR7: 'no', HR8: 'no' }), false);
  assert.equal(has({ HR2: ['lifts'], HR3: 'unknown' }), false);
  assert.equal(has({ HR1: ['machinery'] }), false);
});

test('the fundamental rights impact assessment follows the Annex III basis', () => {
  const publicBody = { ...DEPLOYER, R5: ['publicBodyOrService'] };
  for (const fn of ['emotionRecognition', 'emotionBiometric']) {
    const { state, duties } = classify({ ...publicBody, R4: [fn] });
    assert.equal(duties.fundamentalRightsImpactAssessment, LATER);
    assert.equal(duties.deployerHighRisk, LATER);
    assert.equal(resolveFriaApplicabilityFromSlice(state).applicable, true);
    assert.equal(
      resolveFriaApplicabilityFromSlice({ ...state, obligations: [] }).applicable,
      true,
      'recomputed from the stored facts',
    );
  }
  for (const area of ['education', 'essentialCredit']) {
    const facts = { ...publicBody, HR2: ['medicalDevices'], HR4: [area] };
    const exempt = classify({ ...facts, HR5: EXCEPTION });
    assert.equal(exempt.cls, 'high');
    assert.ok(!('fundamentalRightsImpactAssessment' in exempt.duties));
    assert.equal(exempt.duties.deployerHighRisk, '2028-08-02');
    assert.ok('fundamentalRightsImpactAssessment' in classify(facts).duties);
  }
});

test('providing a model does not make the organisation provider of the assessed system', () => {
  const facts = { ...DEPLOYER, S1: ['establishedInEU', 'placeOnMarketGPAI'] };
  const { duties, state } = classify({ ...facts, HR4: ['employment'] });
  assert.ok('gpaiProvider' in duties && 'deployerHighRisk' in duties);
  assert.ok(!('providerHighRisk' in duties));
  assert.deepEqual(state.entityRoles, ['deployer']);
  // Art. 2(10) covers the private use only; the model duties stay.
  assert.ok('gpaiProvider' in classify({ ...facts, R2: ['personalUse'] }).duties);
  assert.equal(classify({ ...DEPLOYER, R2: ['personalUse'] }).cls, 'excluded');
});

const notesOf = (state, dictionary) =>
  state.statusNotes.map((note) => dictionary[STATUS_NOTE_KEYS[note]] ?? note).join(' ');

test('a modification by a third party leaves the provider role with that party', () => {
  const third = { E2: ['substantialMod'], E2A: ['thirdParty'], HR4: ['employment'] };
  const initial = classify(third);
  assert.equal(initial.duties.initialProviderCooperation, LATER);
  assert.ok(!('handover' in initial.duties));
  assert.equal(initial.state.becomeProvider, false);
  // Both statements belong together: the role ends for that system and remains for the own one.
  assert.match(notesOf(initial.state, de), /er als Anbieter, nicht mehr Sie\..*Für das System, das Sie unverändert weiter anbieten, bleiben Ihre Pflichten bestehen\./);
  assert.match(notesOf(initial.state, en), /you no longer are\..*for the system you continue to offer unmodified remain\./);
  for (const role of [DEPLOYER, IMPORTER]) {
    const { duties } = classify({ ...role, ...third });
    for (const id of ['handover', 'providerHighRisk', 'initialProviderCooperation'])
      assert.ok(!(id in duties), id);
    assert.ok('handover' in classify({ ...role, ...third, E2A: ['ownOrganisation'] }).duties);
    assert.ok('handover' in classify({ ...role, ...third, E2A: ['unknown'] }).duties);
  }
  // Art. 25(1)(c): the system became high-risk through the new purpose.
  const repurposed = classify({ E2: ['repurpose'], E2A: ['thirdParty'] });
  assert.equal(repurposed.cls, 'minimal');
  assert.ok('initialProviderCooperation' in repurposed.duties);
  assert.ok(!classify({}).asked.includes('E2A'));
});

test('a provider that modifies its own system keeps its role', () => {
  const own = { HR4: ['employment'], E2: ['substantialMod'] };
  const additional = { ...DEPLOYER, E4: ['additionalProviderRole'] };
  for (const role of [{}, additional]) {
    for (const E2A of [['ownOrganisation'], ['unknown'], ['ownOrganisation', 'thirdParty']]) {
      const { state, duties } = classify({ ...role, ...own, E2A });
      assert.ok('providerHighRisk' in duties);
      assert.ok(!('handover' in duties), `${E2A}`);
      assert.equal(state.becomeProvider, false);
      assert.match(
        notesOf(state, de),
        /Eine wesentliche Veränderung erfordert eine neue Konformitätsbewertung \(Art\. 43 Abs\. 4\)\./,
      );
      assert.match(notesOf(state, en), /requires a new conformity assessment \(Art\. 43\(4\)\)/);
      assert.doesNotMatch(notesOf(state, de), /bestätigt|Rollenwechsel/);
      assert.equal('initialProviderCooperation' in duties, E2A.includes('thirdParty'));
    }
  }
  // Art. 43 concerns high-risk systems and does not apply to Annex I Section B alone (Art. 2(2)).
  for (const facts of [{}, { HR1: ['motorVehicles'] }]) {
    const { state } = classify({ ...facts, E2: ['substantialMod'], E2A: ['ownOrganisation'] });
    assert.doesNotMatch(notesOf(state, de), /Konformitätsbewertung \(Art\. 43|Rollenwechsel/);
  }
});

test('an undetermined modification is attributed, never confirmed', () => {
  const open = /Wer das System verändert, ist noch offen\. Bis dahin wird die Veränderung Ihrer Organisation zugerechnet\./;
  const facts = { HR4: ['employment'], E2: ['rename'] };
  for (const role of [{}, DEPLOYER, IMPORTER]) {
    const { state } = classify({ ...role, ...facts, E2A: ['unknown'] });
    assert.match(notesOf(state, de), open);
    assert.match(notesOf(state, en), /Who modifies the system is still open\. Until then,/);
    assert.doesNotMatch(notesOf(state, de) + notesOf(state, en), /bestätigt|confirmed/);
  }
  const own = classify({ ...DEPLOYER, ...facts, E2A: ['ownOrganisation'] });
  assert.match(notesOf(own.state, de), /bestätigt/);
  assert.doesNotMatch(notesOf(own.state, de), open);
});

test('the initial provider answers for its unmodified system', () => {
  for (const [lang, sentence] of [
    ['de', 'Beantworten Sie die folgenden Fragen für Ihr unverändertes System.'],
    ['en', 'Answer the following questions for your unmodified system.'],
  ]) {
    const question = getEuAiActLocalizedQuestion('E2A', lang);
    assert.ok(question.hint.toLowerCase().includes(sentence.toLowerCase()));
    const third = question.options.find((option) => option.value === 'thirdParty');
    assert.ok(third.description.toLowerCase().includes(sentence.toLowerCase()));
  }
});

test('due diligence of non-providers under Art. 6(3) is voluntary and has no deadline', () => {
  const group = OBLIGATIONS_CATALOG.annexIIIExceptionDueDiligence;
  for (const day of [DAY, '2030-01-01']) {
    const info = resolveAiActDeadline(group, {}, { asOfDate: day });
    assert.equal(info.labelDe, 'Keine gesetzliche Frist');
    assert.equal(info.labelEn, 'No statutory deadline');
    assert.equal(info.status, 'noStatutoryDeadline');
    assert.equal(info.date, null);
    assert.equal(info.operativeDeadlineDate, null);
    assert.equal(info.isLegallyEffective, false);
  }
  assert.match(group.summary, /obligations of the provider \(Art\. 6\(4\), Art\. 49\(2\)\)/);
  assert.match(
    TRANSLATIONS_DE.obligations.annexIIIExceptionDueDiligence.summary,
    /treffen den Anbieter \(Art\. 6 Abs\. 4, Art\. 49 Abs\. 2\)\. Diese Punkte sind eine empfohlene Sorgfaltsprüfung\./,
  );

  const { state } = classify({ ...DEPLOYER, HR4: ['employment'], HR5: EXCEPTION });
  const view = () => buildEuAiActComplianceViewState(getState('aiact'));
  resetState('aiact');
  setState('aiact', state);
  const groupOf = () => view().obligations.find((o) => o.id === group.id);
  assert.equal(groupOf().futureReadinessTotalCount, 0);
  assert.equal(groupOf().operativeTotalCount, 0);
  assert.equal(groupOf().optionalTotalCount, 3);
  assert.equal(view().futureReadinessTotalCount, 0);

  // Nothing is due, but nothing is done either: exports do not report the group as completed.
  assert.equal(groupOf().voluntaryOnly, true);
  assert.equal(deriveObligationProgressStatus(groupOf()), 'open');
  assert.equal(
    deriveObligationProgressStatus({ ...groupOf(), optionalCompletedCount: 1 }),
    'in_progress',
  );
  assert.equal(deriveObligationProgressStatus({ ...groupOf(), optionalCompletedCount: 3 }), 'done');

  // A tick set while the items still counted as a later duty stays valid.
  const key = groupOf().items[0].key;
  toggleEuAiActComplianceRequirement({ key, obligationId: group.id, checked: true });
  const stored = JSON.parse(JSON.stringify(getState('aiact')));
  stored.complianceCheckAttestations[key].attestedCompletionLayer = 'future-readiness';
  resetState('aiact');
  setState('aiact', stored);
  const item = groupOf().items.find((entry) => entry.key === key);
  assert.equal(item.checked, true);
  assert.equal(item.attestationCurrent, true);

  const row = buildAiActModel({ aiact: getState('aiact') }).requirementRows.find(
    (entry) => entry.obligationId === group.id,
  );
  assert.equal(row.completionRequired, false);
  const pdf = {
    classified: true,
    role: 'Betreiber',
    riskClassLabel: 'Minimales Risiko',
    obligations: [
      { title: 'A', op: [0, 1], fut: [0, 0], from: '2. Februar 2025' },
      { title: 'B', op: [0, 0], fut: [0, 0], from: '', voluntaryOnly: true },
    ],
  };
  assert.match(keySentence(pdf, 'de'), /Freiwillig: B\./);
  assert.match(keySentence(pdf, 'en'), /Voluntary: B\./);
  assert.doesNotMatch(keySentence(pdf, 'de'), /Geltungsbeginn/);
});

test('questions on Art. 4a do not cite the deleted Art. 10(5)', () => {
  for (const id of ['R2A', 'R2B', 'R2C', 'R2D']) {
    for (const lang of ['de', 'en']) {
      const question = getEuAiActLocalizedQuestion(id, lang);
      assert.doesNotMatch(JSON.stringify(question), /Art\. 10\(5\)|Art\. 10 Abs\. 5/, `${id} ${lang}`);
      assert.ok(question.citedArticles.every((article) => article.startsWith('Art. 4a')));
      for (const option of question.options) assert.match(option.articleRef, /^Art\. 4a/);
    }
  }
});

test('Word and Excel: a prohibited system is not named high-risk', () => {
  const { state } = classify({ HR4: ['employment'], R3: ['socialScoring'] });
  assert.equal(state.highRisk, false);
  const model = buildAiActModel({ aiact: state });
  assert.equal(model.prohibited, true);
  assert.equal(model.highRisk, false);
  assert.equal(buildAiActModel({ aiact: { aiActRiskClass: 'prohibited', highRisk: true } }).highRisk, false);
  assert.equal(buildAiActModel({ aiact: classify({ HR4: ['employment'] }).state }).highRisk, true);
});

test('system profile help follows the wording of the Regulation', async () => {
  const { default: help, SYSTEM_PROFILE_HELP = help } = await import(
    '../src/i18n/system-profile-help.js'
  );
  const text = JSON.stringify(SYSTEM_PROFILE_HELP);
  for (const sentence of [
    /Sicherheitsbauteil eines Produkts nach Anhang I Abschnitt A/,
    /safety component of a product covered by Annex I, Section A/,
    /mit dem Ziel oder der Wirkung/,
    /with the objective, or the effect,/,
    /aufgrund des individuellen Verhaltens oder persönlicher Merkmale oder Eigenschaften/,
    /based on individual behaviour or personal traits or characteristics/,
  ])
    assert.match(text, sentence);
});

test('importers can record the triggers of Art. 5(1a)(a)', () => {
  const facts = { ...IMPORTER, R3: ['nciiCsamGeneration'], R3A: ['ncii'] };
  assert.equal(classify({ ...facts, R3B: ['providerIntendedPurpose'] }).cls, 'prohibited');
  const foreseeable = { ...facts, R3B: ['providerForeseeableReproducible'] };
  assert.equal(classify({ ...foreseeable, R3C: 'absentOrInadequate' }).cls, 'prohibited');
  assert.equal(classify({ ...foreseeable, R3C: 'adequate' }).cls, 'minimal');
});

test('authorised representatives: Art. 22 for systems, Art. 54 for models', () => {
  const representative = (E1A, E1B) =>
    classify({ E1: 'authorisedRepresentative', E1A, E1B });
  const system = representative(['aiSystem']);
  assert.deepEqual(Object.keys(system.duties), ['authorisedRepresentative']);
  assert.ok(!system.asked.includes('E1B'));
  const model = representative(['gpaiModel'], 'notExempt');
  assert.deepEqual(model.duties, { authorisedRepresentativeGpai: '2025-08-02' });
  assert.deepEqual(representative(['gpaiModel'], 'unknown').duties, model.duties);
  assert.deepEqual(representative(['gpaiModel'], 'exemptOpenSource').duties, {});
  assert.equal(Object.keys(representative(['aiSystem', 'gpaiModel'], 'notExempt').duties).length, 2);
  assert.equal(Object.keys(representative(['unknown']).duties).length, 2);
  for (const { cls } of [system, model]) assert.equal(cls, 'authorisedRepresentative');
});

test('new questions carry German and English texts', () => {
  for (const id of ['E1A', 'E1B', 'E2A']) {
    const [german, english] = ['de', 'en'].map((lang) => getEuAiActLocalizedQuestion(id, lang));
    for (const field of ['title', 'subtitle', 'hint']) {
      assert.ok(german[field] && english[field]);
      assert.notEqual(german[field], english[field], `${id}.${field}`);
      assert.doesNotMatch(german[field] + english[field], /[·–—]/);
    }
    german.options.forEach((option, index) => {
      assert.notEqual(option.label, english.options[index].label);
      assert.notEqual(option.description, english.options[index].description);
    });
    assert.ok(de[`euAiAct.pathStep.${id}`] && en[`euAiAct.pathStep.${id}`]);
  }
  for (const key of Object.values(STATUS_NOTE_KEYS)) assert.ok(de[key] && en[key], key);
});

// ── Assessments stored before the questions were added ──────────────────────

/** Slice as the application stored it: answers, path and result, without a questionnaire revision. */
function storedBefore(path, result) {
  const answers = Object.fromEntries(path);
  const productLawContext = { legalLayer: 'in-force', nciiCsamApplicable: true };
  const facts = {
    answers,
    currentQuestion: null,
    result: 'classified',
    classificationFinalized: true,
    productLawContext,
    ...result,
  };
  return {
    ...facts,
    classification: result.aiActRiskClass,
    riskClassification: result.aiActRiskClass,
    completed: true,
    answerPath: path.map(([questionId, answer]) => ({ questionId, answer })),
    flowchart: { ...facts, history: path.map(([questionId]) => questionId) },
    assessmentAsOf: DAY,
    legalStatusVerification: { asOfDate: DAY, legalStatus: 'in-force' },
  };
}

const TAIL = [
  ['R2', ['none']],
  ['R2A', 'no'],
  ['R3', ['none']],
  ['R4', ['none']],
];
const START = (role) => [
  ['A0', 'yes'],
  ['E1', role],
];
const STORED = {
  'manufacturer without Annex I': {
    open: 'HR6',
    slice: storedBefore(
      [
        ...START('productManufacturer'),
        ['E4', ['none']],
        ['E3', ['placedTogether']],
        ['HR6', ['none']],
        ['S1', ['productManufacturerPlacesOnMarket']],
        ...TAIL,
      ],
      { aiActRiskClass: 'manufacturerOnly', obligations: ['productManufacturer'] },
    ),
    answers: { HR4: ['employment'] },
    result: 'high',
  },
  'manufacturer without safety component': {
    open: 'HR4',
    slice: storedBefore(
      [
        ...START('productManufacturer'),
        ['E4', ['none']],
        ['E3', ['placedTogether']],
        ['HR6', ['lifts']],
        ['HR7', 'no'],
        ['HR8', 'no'],
        ['S1', ['productManufacturerPlacesOnMarket']],
        ...TAIL,
      ],
      { aiActRiskClass: 'manufacturerOnly', obligations: ['productManufacturer'] },
    ),
    answers: { HR4: ['employment'] },
    result: 'high',
  },
  'manufacturer with an additional role': {
    open: 'E2',
    slice: storedBefore(
      [...START('productManufacturer'), ['E4', ['additionalDeployerRole']], ['E3', ['none']]],
      { aiActRiskClass: 'outOfScope', result: 'outOfScope', obligations: [] },
    ),
    answers: { S1: ['establishedInEU'] },
    result: 'minimal',
  },
  'modified system': {
    open: 'E2A',
    slice: storedBefore(
      [
        ...START('deployer'),
        ['E4', ['none']],
        ['E2', ['rename']],
        ['HR1', ['none']],
        ['HR2', ['none']],
        ['HR4', ['employment']],
        ['HR5', ['yes']],
        ['S1', ['establishedInEU']],
        ...TAIL,
        ['R5', ['none']],
      ],
      { aiActRiskClass: 'high', highRisk: true, obligations: ['handover', 'providerHighRisk'] },
    ),
    answers: { E2A: ['thirdParty'] },
    result: 'high',
  },
  'authorised representative': {
    open: 'E1A',
    slice: storedBefore(START('authorisedRepresentative'), {
      aiActRiskClass: 'authorisedRepresentative',
      obligations: ['authorisedRepresentative'],
    }),
    answers: { E1A: ['gpaiModel'], E1B: 'notExempt' },
    result: 'authorisedRepresentative',
  },
  'importer and intimate content': {
    open: 'R3B',
    slice: storedBefore(
      [
        ...START('importer'),
        ['E4', ['none']],
        ['E2', ['none']],
        ['HR1', ['none']],
        ['HR2', ['none']],
        ['HR4', ['none']],
        ['S1', ['importerInEU']],
        ['R2', ['none']],
        ['R2A', 'no'],
        ['R3', ['nciiCsamGeneration']],
        ['R3A', ['ncii']],
        ['R3B', ['accidentalOrOtherLawfulPurpose']],
        ['R4', ['none']],
      ],
      { aiActRiskClass: 'minimal', obligations: ['nciiCsamFutureProhibitionReview'] },
    ),
    answers: { R3B: ['providerIntendedPurpose'] },
    result: 'prohibited',
  },
};
const clone = (value) => JSON.parse(JSON.stringify(value));
const answersOf = (state) =>
  Object.fromEntries(
    [...state.answerPath, ...(state.retainedAnswers ?? [])].map((e) => [e.questionId, e.answer]),
  );

for (const [name, { slice, open, answers, result }] of Object.entries(STORED)) {
  for (const [source, data, options] of [
    ['browser storage', slice, {}],
    ['project file', { answers: slice.answers, assessmentAsOf: DAY }, { imported: true }],
  ]) {
    test(`stored assessment, ${name}, ${source}: open at ${open}, nothing lost`, () => {
      const restored = restoreModernAiActRuntime(clone(data), options);
      assert.equal(restored.currentQuestion, open);
      assert.equal(restored.completed, false);
      assert.equal(restored.aiActRiskClass, null);
      assert.deepEqual(answersOf(restored), slice.answers);
      assert.equal(restored.importedClassificationReview.quarantinedAnswers.length, 0);
      // An import made before a date of the norm calendar is reviewed after that date, on purpose.
      const mismatches = restored.importedClassificationReview.derivedFieldMismatches;
      assert.deepEqual(
        options.imported ? mismatches.filter((m) => m.field !== 'asOfDate') : mismatches,
        [],
      );

      // Reports read the open state, not the stored class.
      const exported = readEuAiActExportState();
      assert.equal(exported.completed, false);
      assert.ok(!exported.aiActRiskClass);
      assert.equal(exported.highRisk, false);

      // The open state is stable when it is stored and read again.
      const again = restoreModernAiActRuntime(clone(restored));
      assert.equal(again.currentQuestion, open);
      assert.deepEqual(answersOf(again), slice.answers);

      const kept = Object.fromEntries(again.retainedAnswers.map((e) => [e.questionId, e.answer]));
      const done = complete({ ...kept, ...answers });
      assert.equal(done.aiActRiskClass, result);
      assert.deepEqual(done.retainedAnswers, []);
      const stable = restoreModernAiActRuntime(clone(done));
      assert.equal(stable.aiActRiskClass, result);
      assert.equal(stable.importedClassificationReview.reviewRequired, mismatches.length > 0);
    });
  }

  test(`stored assessment, ${name}: the overview does not show the stored class`, () => {
    assert.equal(openQuestionOfStoredCheck(slice), open);
    for (const doc of [{ euAiAct: slice }, { euResult: slice }]) {
      assert.equal(isStoredCheckOpen(doc), true);
      assert.equal(computeRiskClass(doc), null);
      assert.equal(computeEaiStatus(doc), 'partial');
    }
  });
}

test('the review of an imported assessment does not pass to the assessment opened next', () => {
  const { slice } = STORED['authorised representative'];
  const imported = { answers: slice.answers, assessmentAsOf: '2026-01-01' };
  assert.ok(
    restoreModernAiActRuntime(clone(imported), { imported: true }).importedClassificationReview
      .derivedFieldMismatches.length > 0,
  );
  const own = restoreModernAiActRuntime(clone(slice), {});
  assert.equal(own.importedClassificationReview.derivedFieldMismatches.length, 0);
  const empty = restoreModernAiActRuntime({}, {});
  assert.equal(empty.importedClassificationReview.reviewRequired, false);
});

test('stored assessments the added questions do not concern keep their result', () => {
  const slice = storedBefore(
    [
      ...START('provider'),
      ['E4', ['none']],
      ['E2', ['none']],
      ['HR1', ['none']],
      ['HR2', ['none']],
      ['HR4', ['employment']],
      ['HR5', ['yes']],
      ['S1', ['placeOnMarketAI']],
      ...TAIL,
    ],
    { aiActRiskClass: 'high', highRisk: true, obligations: ['aiLiteracy', 'providerHighRisk'] },
  );
  assert.equal(openQuestionOfStoredCheck(slice), null);
  assert.equal(computeRiskClass({ euAiAct: slice }), 'high');
  const restored = restoreModernAiActRuntime(clone(slice));
  assert.equal(restored.completed, true);
  assert.equal(restored.aiActRiskClass, 'high');
});

async function projectFileCheck(euAiAct) {
  const file = await buildRkfProjectFile(
    {
      docVersion: 'v1.0',
      system: { name: 'Test' },
      project: { name: 'Test', assessmentUid: 'ASMT-0123456789AB' },
      versioning: { major: 1, minor: 0, history: [] },
      assessments: {},
      customThreats: [],
      massnTrack: [],
      gdpr: {},
      fria: {},
      evidence: {},
      euAiAct,
    },
    {
      catalog: {
        id: 'test-catalog',
        version: '2026.01.01.1',
        fingerprint: 'test-fingerprint',
        threats: [{ id: 'T-001', number: 1, recommendedMitigations: [] }],
      },
      riskModel: {
        id: 'riskfant-default',
        version: '1.0',
        schemaVersion: '1.0',
        canonicalHash: `sha256:${'a'.repeat(64)}`,
      },
      appVersion: '1.0.0',
      exportedAt: '2026-12-22T10:00:00.000Z',
    },
  );
  const { valid, errors } = validateRkfProjectFile(file);
  assert.equal(valid, true, JSON.stringify(errors));
  return file.euAiAct;
}

test('a project file carries kept answers and does not reopen confirmed ones', async () => {
  const { slice } = STORED['modified system'];
  const open = restoreModernAiActRuntime(clone(slice));
  assert.deepEqual((await projectFileCheck(clone(open))).answers, slice.answers);

  const { state } = classify({ ...MANUFACTURER, HR4: ['employment'] });
  const written = await projectFileCheck(clone(state));
  assert.equal(written.questionnaireRevision, EU_AI_ACT_QUESTIONNAIRE_REVISION);
  const restored = restoreModernAiActRuntime(clone(written), { imported: true });
  assert.equal(restored.completed, true);
  assert.equal(restored.aiActRiskClass, 'high');

  const { state: other } = classify({});
  assert.ok(!('questionnaireRevision' in (await projectFileCheck(clone(other)))));
});

test('an assessment package does not state the stored class of an open check', async () => {
  const { createPortfolioRepositoryDouble } = await import(
    './helpers/portfolio-repository-double.mjs'
  );
  const documents = await import('../src/portfolio/portfolio-repository-documents.js');
  const { KEY_PROJECTS } = await import('../src/portfolio/constants.js');
  const { installPortfolioRepository } = await import(
    '../src/portfolio/portfolio-repository-store.js'
  );
  const { openPortfolioWorkingStore } = await import(
    '../src/core/persistence/portfolio-working-store.js'
  );
  const { createProjectWithSnapshot } = await import('../src/portfolio/projects-store.js');
  const { buildAssessmentPackage } = await import('../src/portfolio/assessment-package.js');
  const repository = createPortfolioRepositoryDouble(documents.portfolioRepositoryContract());
  await repository.seed(documents.PORTFOLIO_REGISTRY_DOCUMENT_ID, { [KEY_PROJECTS]: '[]' });
  await installPortfolioRepository({
    repository,
    working: openPortfolioWorkingStore({ repository }),
    scope: { mode: 'offline', product: 'riskfant-offline', workspace: 'default' },
    assertOwnership: () => ({ ok: true }),
    authorityMarker: { state: () => 'indexeddb', sync: async () => ({ ok: true }) },
  });
  const { slice } = STORED['modified system'];
  const created = await createProjectWithSnapshot(
    { name: 'Test' },
    {
      riskfant_risk_assessment_autosave: JSON.stringify({
        project: { name: 'Test' },
        system: { name: 'Test' },
        assessments: {},
        customThreats: [],
        euAiAct: slice,
      }),
    },
  );
  assert.equal(created.ok, true, JSON.stringify(created));
  const { payload } = await buildAssessmentPackage(created.project.id);
  const check = payload.modules.euAiAct;
  assert.equal(check.status, 'partial');
  assert.equal(check.summary.aiActRiskClass, null);
  assert.equal(check.summary.riskClassification, null);
  assert.equal(check.summary.isHighRisk, false);
  assert.deepEqual(check.state.answers, slice.answers);
});

test('going back from an added question keeps the later answers', () => {
  restoreModernAiActRuntime(clone(STORED['modified system'].slice));
  backModernAiActQuestion();
  assert.equal(getModernAiActCurrentQuestion().id, 'E2');
  assert.ok(read().retainedAnswers.some((entry) => entry.questionId === 'HR4'));
  assert.ok(getModernAiActVisibleOptions().some((option) => option.value === 'none'));
});

test('the reworded item on the new prohibitions keeps ticks stored under its previous text', () => {
  const group = OBLIGATIONS_CATALOG.nciiCsamFutureProhibitionReview;
  assert.equal(
    group.requirements[0].controlId,
    'nciiCsamFutureProhibitionReview.control.0751497370ce76d7',
  );
  assert.deepEqual(
    [...group.appliesTo].sort(),
    [...OBLIGATIONS_CATALOG.prohibited.appliesTo].sort(),
  );
});
