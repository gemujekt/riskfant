/**
 * @file services/gdpr-ropa.js
 * @module services/gdpr-ropa
 *
 * Art. 30 projection: record of processing activities (ROPA).
 *
 * WHY
 * ───
 * The questionnaire already collects the mandatory details of Art. 30(1):
 * role, data categories, categories of data subjects, recipients, third-country
 * transfers with their instrument, retention periods and TOMs. This module
 * projects them into a record. The AI Act crosswalk also refers to "a combined
 * register" (data/crosswalk/aiact-dsgvo.js, area traceability).
 *
 * LIMIT OF WHAT IT CLAIMS - deliberate and important.
 * This module does NOT produce a finished ROPA. A questionnaire with yes/no and
 * choice answers cannot invent the free-text details of Art. 30(1) (e.g. the
 * concrete purposes, legal entity, recipients or periods). What it produces is
 * a *review draft*: per mandatory detail the status (documented / partial /
 * open / not applicable), the hint derivable from the assessment and the
 * answer IDs it comes from. Yes/no and choice answers are at most partial
 * evidence. `documented` is reserved for mandatory content that is actually
 * exported; as long as there is no free-text source for it, that counter
 * stays zero.
 *
 * ROLE DEPENDENCY.
 * Art. 30(1) applies to controllers (and joint controllers), Art. 30(2) to
 * processors, with a much shorter but separate set of obligations. The
 * projection follows the role captured in `rolle-1`.
 *
 * Pure and side-effect-free: no state reads, no DOM access. Display and
 * exports consume the same model.
 */

import { SECTIONS } from '../data/dsgvo/questions.js';
import { visibleGdprAnswers } from '../data/dsgvo/visible-answers.js';

/** Status of a mandatory detail. */
export const ROPA_FIELD_STATUS = Object.freeze({
  documented: 'documented',
  partial: 'partial',
  gap: 'gap',
  notApplicable: 'not-applicable',
});

/** Which paragraph applies (result of the role evaluation). */
export const ROPA_REGIME = Object.freeze({
  controller: 'art30-1',
  processor: 'art30-2',
  unresolved: 'unresolved',
});

/**
 * Role -> Art. 30 regime.
 * `joint` falls under para. 1: joint controllers are controllers.
 */
export function resolveRopaRegime(answers = {}) {
  const role = answers['rolle-1'];
  if (role === 'controller' || role === 'joint') return ROPA_REGIME.controller;
  if (role === 'processor') return ROPA_REGIME.processor;
  return ROPA_REGIME.unresolved;
}

const yes = (value) => value === 'yes';
const answered = (value) => value !== undefined && value !== null && value !== '';
const clean = (value) => String(value ?? '').trim();

const QUESTION_OPTION_KEYS = new Map(
  SECTIONS.flatMap((section) =>
    (section.questions || []).flatMap((question) =>
      (question.options || [])
        .filter((option) => option?.v != null && option?.labelKey)
        .map((option) => [`${question.id}\u0000${String(option.v)}`, option.labelKey]),
    ),
  ),
);

function message(key, params = {}) {
  return Object.freeze({ key, params: Object.freeze({ ...params }) });
}

function optionMessage(questionId, value) {
  if (!answered(value)) return null;
  const key = QUESTION_OPTION_KEYS.get(`${questionId}\u0000${String(value)}`);
  return key ? message(key) : null;
}

function answerMessage(value) {
  const key = {
    yes: 'gdpr.ropa.answer.yes',
    no: 'gdpr.ropa.answer.no',
    unclear: 'gdpr.ropa.answer.unclear',
  }[String(value || '')];
  return key ? message(key) : null;
}

/**
 * Resolve a structured ROPA text reference with a caller-provided translator.
 * Nested references in interpolation parameters are resolved first, so the
 * shared model never has to embed a German option label in an English export.
 *
 * @param {{key:string,params?:object}|null|undefined} reference
 * @param {(key:string, params?:object) => string} translate
 * @returns {string}
 */
export function localizeRopaMessage(reference, translate) {
  if (!reference?.key || typeof translate !== 'function') return '';
  const params = Object.fromEntries(
    Object.entries(reference.params || {}).map(([key, value]) => [
      key,
      value?.key ? localizeRopaMessage(value, translate) : value,
    ]),
  );
  try {
    const translated = translate(reference.key, params);
    return translated && translated !== reference.key ? String(translated) : '';
  } catch {
    return '';
  }
}

/**
 * Shared UI/PDF projection of all localisable texts of one field.
 *
 * @param {object} entry
 * @param {(key:string, params?:object) => string} translate
 * @returns {{label:string,value:string,values:string[],note:string}}
 */
export function localizeRopaField(entry = {}, translate) {
  const values = (entry.valueRefs || [])
    .map((reference) => localizeRopaMessage(reference, translate))
    .filter(Boolean);
  return {
    label: localizeRopaMessage(message(entry.labelKey), translate),
    value: values.join(' · '),
    values,
    note: localizeRopaMessage(entry.noteRef, translate),
  };
}

/** Count an Art. 9 category only when the parent question is answered yes (cf. muss-liste.js). */
function specialCategory(answers) {
  return answers['daten-1'] === 'yes' ? answers['daten-1a'] : undefined;
}

function field(
  id,
  article,
  labelKey,
  status,
  { valueRefs = [], sourceAnswers = [], sourceFields = [], noteRef = null } = {},
) {
  return {
    id,
    article,
    labelKey,
    status,
    valueRefs: valueRefs.filter(Boolean),
    sourceAnswers,
    sourceFields,
    noteRef,
  };
}

/**
 * Categories of data subjects and of data from the assessment.
 * @returns {{ valueRefs: object[], status: string, sources: string[] }}
 */
function dataCategories(answers) {
  const valueRefs = [];
  const sources = [];
  if (yes(answers['daten-1'])) {
    const category = specialCategory(answers);
    const categoryRef = optionMessage('daten-1a', category);
    valueRefs.push(
      categoryRef
        ? message('gdpr.ropa.value.specialCategory', { category: categoryRef })
        : message('gdpr.ropa.value.specialCategoryUnspecified'),
    );
    sources.push('daten-1', 'daten-1a');
  }
  if (yes(answers['daten-2'])) {
    valueRefs.push(message('gdpr.ropa.value.art10Data'));
    sources.push('daten-2');
  }
  if (yes(answers['daten-3'])) {
    valueRefs.push(message('gdpr.ropa.value.vulnerableDataSubjects'));
    sources.push('daten-3');
  }
  if (yes(answers['daten-5'])) {
    valueRefs.push(message('gdpr.ropa.value.aiProcessingData'));
    sources.push('daten-5');
  }
  return {
    valueRefs,
    // Positive catalogue signals describe a subset, never the complete
    // categories under Art. 30(1)(c).
    status: valueRefs.length ? ROPA_FIELD_STATUS.partial : ROPA_FIELD_STATUS.gap,
    sources: sources.length ? sources : ['daten-1', 'daten-2', 'daten-3'],
  };
}

/** Third-country transfer with its instrument, citing the article for the role. */
function thirdCountryTransfer(answers, regime) {
  const article =
    regime === ROPA_REGIME.processor ? 'Art. 30 Abs. 2 lit. c' : 'Art. 30 Abs. 1 lit. e';
  if (!answered(answers['avv-2'])) {
    return field('transfers', article, 'gdpr.ropa.field.transfers', ROPA_FIELD_STATUS.gap, {
      sourceAnswers: ['avv-2', 'avv-3'],
      noteRef: message('gdpr.ropa.note.transferDetailsMissing'),
    });
  }
  if (!yes(answers['avv-2'])) {
    return field(
      'transfers',
      article,
      'gdpr.ropa.field.transfers',
      ROPA_FIELD_STATUS.notApplicable,
      {
        valueRefs: [message('gdpr.ropa.value.noThirdCountryTransfer')],
        sourceAnswers: ['avv-2'],
      },
    );
  }
  const instrument = answers['avv-3'];
  const instrumentRef = optionMessage('avv-3', instrument);
  const usableInstrument = instrumentRef && instrument !== 'none';
  return field(
    'transfers',
    article,
    'gdpr.ropa.field.transfers',
    usableInstrument ? ROPA_FIELD_STATUS.partial : ROPA_FIELD_STATUS.gap,
    {
      valueRefs: [
        message('gdpr.ropa.value.thirdCountryTransferDeclared'),
        instrumentRef
          ? message('gdpr.ropa.value.transferInstrument', { instrument: instrumentRef })
          : null,
      ],
      sourceAnswers: ['avv-2', 'avv-3'],
      noteRef: message(
        usableInstrument
          ? 'gdpr.ropa.note.transferDetailsMissing'
          : 'gdpr.ropa.note.transferInstrumentMissing',
      ),
    },
  );
}

/**
 * Art. 30 draft from the assessment answers.
 *
 * @param {object} answers - flat GDPR answers
 * @param {object} [system] - system master data; `owner` is only project
 *                            context, never a substitute for the legal entity
 * @returns {{ regime: string, role: string, fields: object[], summary: object }}
 */
export function buildRopaProjection(allAnswers = {}, system = {}) {
  const answers = visibleGdprAnswers(allAnswers);
  const regime = resolveRopaRegime(answers);
  const fields = [];

  // lit. a - controller / processor, representative, DPO
  // Neither the system name nor the project owner is automatically the legal
  // entity. The owner may appear as clearly labelled context; `system.name`
  // is deliberately not used at all.
  const projectOwner = clean(system.owner);
  const dpoAppointed = answers['rolle-3'];
  const dpoAnswerRef = answerMessage(dpoAppointed);
  fields.push(
    field(
      'controller',
      regime === ROPA_REGIME.processor ? 'Art. 30 Abs. 2 lit. a' : 'Art. 30 Abs. 1 lit. a',
      'gdpr.ropa.field.controller',
      projectOwner || dpoAnswerRef ? ROPA_FIELD_STATUS.partial : ROPA_FIELD_STATUS.gap,
      {
        valueRefs: [
          projectOwner ? message('gdpr.ropa.value.projectOwner', { owner: projectOwner }) : null,
          dpoAnswerRef ? message('gdpr.ropa.value.dpoAppointment', { status: dpoAnswerRef }) : null,
        ],
        sourceAnswers: ['rolle-1', 'rolle-3'],
        sourceFields: projectOwner ? ['system.owner'] : [],
        noteRef: message('gdpr.ropa.note.controllerIdentityMissing'),
      },
    ),
  );

  if (regime === ROPA_REGIME.processor) {
    // Art. 30(2)(b) - categories of processing carried out on behalf
    // `rolle-1c` asks about instructions and Art. 28 duties. That is not
    // content of the processing categories and is therefore not projected here.
    fields.push(
      field(
        'processing-categories',
        'Art. 30 Abs. 2 lit. b',
        'gdpr.ropa.field.processingCategories',
        ROPA_FIELD_STATUS.gap,
        {
          sourceAnswers: ['rolle-1'],
          noteRef: message('gdpr.ropa.note.processingCategoriesMissing'),
        },
      ),
    );
  } else {
    // lit. b - Zwecke
    const legalBasisRef = optionMessage('rechtsgrund-1', answers['rechtsgrund-1']);
    const purposeAnswerRef = answerMessage(answers['rechtsgrund-3']);
    const purposeSignal =
      answers['rechtsgrund-3'] === 'yes' || (legalBasisRef && answers['rechtsgrund-1'] !== 'none');
    fields.push(
      field(
        'purposes',
        'Art. 30 Abs. 1 lit. b',
        'gdpr.ropa.field.purposes',
        purposeSignal ? ROPA_FIELD_STATUS.partial : ROPA_FIELD_STATUS.gap,
        {
          valueRefs: [
            legalBasisRef
              ? message('gdpr.ropa.value.legalBasis', { legalBasis: legalBasisRef })
              : null,
            purposeAnswerRef
              ? message('gdpr.ropa.value.purposeDefinitionCheck', { status: purposeAnswerRef })
              : null,
          ],
          sourceAnswers: ['rechtsgrund-1', 'rechtsgrund-3'],
          noteRef: message('gdpr.ropa.note.purposesMissing'),
        },
      ),
    );

    // lit. c - categories of data subjects and of personal data
    const categories = dataCategories(answers);
    fields.push(
      field(
        'data-categories',
        'Art. 30 Abs. 1 lit. c',
        'gdpr.ropa.field.dataCategories',
        categories.status,
        {
          valueRefs: categories.valueRefs,
          sourceAnswers: categories.sources,
          noteRef: message('gdpr.ropa.note.dataCategoriesMissing'),
        },
      ),
    );

    // lit. d - categories of recipients
    const processorRelationshipRef = answerMessage(answers['avv-1']);
    fields.push(
      field(
        'recipients',
        'Art. 30 Abs. 1 lit. d',
        'gdpr.ropa.field.recipients',
        yes(answers['avv-1']) ? ROPA_FIELD_STATUS.partial : ROPA_FIELD_STATUS.gap,
        {
          valueRefs: processorRelationshipRef
            ? [
                message('gdpr.ropa.value.processorRelationship', {
                  status: processorRelationshipRef,
                }),
              ]
            : [],
          sourceAnswers: ['avv-1'],
          noteRef: message('gdpr.ropa.note.recipientsMissing'),
        },
      ),
    );
  }

  // lit. e / para. 2 lit. c - third-country transfers
  fields.push(thirdCountryTransfer(answers, regime));

  if (regime !== ROPA_REGIME.processor) {
    // lit. f - retention periods
    const retentionAnswerRef = answerMessage(answers['nachweis-1b']);
    fields.push(
      field(
        'retention',
        'Art. 30 Abs. 1 lit. f',
        'gdpr.ropa.field.retention',
        yes(answers['nachweis-1b']) ? ROPA_FIELD_STATUS.partial : ROPA_FIELD_STATUS.gap,
        {
          valueRefs: retentionAnswerRef
            ? [
                message('gdpr.ropa.value.retentionDefinitionCheck', {
                  status: retentionAnswerRef,
                }),
              ]
            : [],
          sourceAnswers: ['nachweis-1b'],
          noteRef: message('gdpr.ropa.note.retentionPeriodsMissing'),
        },
      ),
    );
  }

  // lit. g / para. 2 lit. d - general description of the TOMs
  const tomSignals = ['tom-1', 'tom-2', 'tom-2b', 'tom-4'].filter((id) => yes(answers[id]));
  const tomAnswered = ['tom-1', 'tom-2', 'tom-2b', 'tom-4'].some((id) => answered(answers[id]));
  fields.push(
    field(
      'security-measures',
      regime === ROPA_REGIME.processor ? 'Art. 30 Abs. 2 lit. d' : 'Art. 30 Abs. 1 lit. g',
      'gdpr.ropa.field.securityMeasures',
      tomSignals.length ? ROPA_FIELD_STATUS.partial : ROPA_FIELD_STATUS.gap,
      {
        valueRefs: tomAnswered
          ? [
              message('gdpr.ropa.value.tomSignals', {
                confirmed: String(tomSignals.length),
                total: '4',
              }),
            ]
          : [],
        sourceAnswers: ['tom-1', 'tom-2', 'tom-2b', 'tom-4'],
        noteRef: message('gdpr.ropa.note.securityDescriptionMissing'),
      },
    ),
  );

  const counts = fields.reduce(
    (acc, entry) => {
      acc[entry.status] = (acc[entry.status] || 0) + 1;
      return acc;
    },
    { documented: 0, partial: 0, gap: 0, 'not-applicable': 0 },
  );
  const relevant = fields.length - counts['not-applicable'];

  return {
    regime,
    role: answers['rolle-1'] || '',
    fields,
    summary: {
      total: fields.length,
      relevant,
      counts,
      // Only mandatory content that is actually exported counts as coverage.
      // Catalogue signals remain a separate diagnostic value without
      // conformity meaning.
      coverage: relevant > 0 ? Math.round((counts.documented / relevant) * 100) : 0,
      signalCoverage:
        relevant > 0 ? Math.round(((counts.documented + counts.partial) / relevant) * 100) : 0,
      registerDeclared: yes(answers['nachweis-1']),
    },
  };
}
