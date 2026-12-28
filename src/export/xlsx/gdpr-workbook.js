import { getState } from '../../core/state.js';
import { getCurrentLanguage, tFor } from '../../core/i18n.js';
import { buildModuleMeasureReport } from '../measure-report-tabular.js';
import {
  projectMeasureReportForDisclosure,
  resolvePublicMeasureDisclosure,
} from '../measure-public-projection.js';
import { migrateGdprAnswers } from '../../core/dsgvo-state.js';
import { readGdprRuntimeBundle } from '../../core/dsgvo-runtime-state.js';
import { SECTIONS } from '../../data/dsgvo/questions.js';
import { visibleGdprAnswers } from '../../data/dsgvo/visible-answers.js';
import { secTitle } from '../../data/dsgvo/sections.js';
import {
  localizeDsgvoArticleRef,
  localizeDsgvoSourceRef,
} from '../../data/dsgvo/article-ref-i18n.js';
import { XLSX_STYLE, row, sheetFromRows } from './workbook-builder.js';
import { generateScoreBreakdown } from '../../services/scoring.js';
import { actionI18nKey } from '../../data/dsgvo/actions.js';
import { deriveGdprFindings, gdprCheckpointLabelKey, gdprRiskNoteKeys } from '../gdpr-findings.js';
import { gdprDsfaVerdictFor } from '../gdpr-dsfa-verdict.js';
import {
  gdprCompletionRows,
  gdprRequirementStateLabel,
  gdprRiskRowLabel,
} from '../gdpr-completion-text.js';
import { buildWp248Rows, wpLabel } from '../../data/dsgvo/wp248-criteria.js';
import { confidentialityLabel } from '../pdf/report-v2-shared.js';
import { appendModuleMeasureSheets } from './measure-register-sheet.js';
import { readSystemData } from '../../core/system-data.js';
import { resolveDocumentVersionLabel, resolveExportAssessmentId } from '../utils.js';
import { exportSheetName, finalizeReportWorkbook, hasExportValue } from '../tabular-text.js';
import { releaseRows } from '../release-summary.js';
import { chosenSectionsText, writtenSections } from '../report-sections.js';
import { ROPA_REGIME, buildRopaProjection, localizeRopaField } from '../../services/gdpr-ropa.js';
import { listEntries } from '../../utils/text-patterns.js';

function currentLang() {
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

/** Resolve an explicit report language, defaulting to the live UI language. */
function resolveLang(lang) {
  return lang === 'en' || lang === 'de' ? lang : currentLang();
}

function localized(de, en, lang = currentLang()) {
  return lang === 'en' ? en : de;
}

/** Export time in the report locale, never the ISO form. */
function formatExportDateTime(date, lang) {
  try {
    return new Intl.DateTimeFormat(lang === 'en' ? 'en-GB' : 'de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function localizeGdprArticle(value, lang = currentLang()) {
  return localizeDsgvoArticleRef(value, lang);
}

function localizeGdprSource(value, lang = currentLang()) {
  return localizeDsgvoSourceRef(value, lang);
}

function deCatalogExcelFallback(value, fallback = '', lang = currentLang()) {
  return lang === 'en' ? fallback : value || fallback;
}

/**
 * Map a raw answer to a human-readable label based on question type.
 * Mirrors answerLabel() in pdf-report.js but resolves strings in the requested
 * report language via tFor(key, lang).
 *
 * @param {*} answer - Raw answer value
 * @param {Object} q - Question object with type and options
 * @param {'de'|'en'} [lang] - Report language (defaults to the UI language)
 * @returns {string} Human-readable answer label (empty string for missing)
 * @private
 */
export function gdprAnswerLabel(answer, q, lang = currentLang()) {
  if (answer === undefined || answer === null || answer === '') return '';
  if (q.type === 'yesno') {
    if (answer === 'yes')
      return tFor('gdpr.yes', lang) || tFor('common.yes', lang) || localized('Ja', 'Yes', lang);
    if (answer === 'no')
      return tFor('gdpr.no', lang) || tFor('common.no', lang) || localized('Nein', 'No', lang);
    if (answer === 'na')
      return (
        tFor('gdpr.notApplicable', lang) || localized('Nicht anwendbar', 'Not applicable', lang)
      );
    return String(answer);
  }
  if (q.type === 'multi' && Array.isArray(q.options)) {
    // Multi-select answers are stored as a list of option keys; the export
    // shows the option texts, never the keys.
    const values = Array.isArray(answer) ? answer : listEntries(answer, ',');
    return values
      .filter(Boolean)
      .map((value) => gdprAnswerLabel(value, { ...q, type: 'select' }, lang))
      .join(', ');
  }
  if (q.type === 'select' && Array.isArray(q.options)) {
    const opt = q.options.find((o) => o && o.v === answer);
    if (opt) {
      if (opt.labelKey) {
        const translated = tFor(opt.labelKey, lang);
        if (translated && translated !== opt.labelKey) {
          // Legal-bases options carry an article suffix.
          return opt.article
            ? `${translated} (${localizeGdprArticle(opt.article, lang)})`
            : translated;
        }
      }
      const fallbackLabel = deCatalogExcelFallback(opt.l, opt.v, lang);
      return opt.article
        ? `${fallbackLabel} (${localizeGdprArticle(opt.article, lang)})`
        : fallbackLabel;
    }
  }
  return String(answer);
}

function questionText(q, lang = currentLang()) {
  if (q.textKey) {
    const translated = tFor(q.textKey, lang);
    if (translated && translated !== q.textKey) return translated;
  }
  return deCatalogExcelFallback(q.text, q.id, lang);
}

/**
 * Collect GDPR answers from all available sources.
 *
 * Priority chain (matches getGdprAnswers() in pdf-report.js):
 *   1. getState('gdpr').sectionAnswers - state store (flattened),
 *      authoritative even when currently empty/reset
 *   2. DSGVO runtime facade - persisted DSGVO state
 *   3. otherwise empty answers and comments
 *
 * @returns {{ answers: Object, comments: Object }}
 * @private
 */
function collectGdprAnswers() {
  // 1. State store. If present, it represents the current UI and must
  // win even when empty, otherwise stale persisted answers leak into
  // exports after a reset or new assessment.
  const gdprState = getState('gdpr') || {};
  if (gdprState.sectionAnswers && typeof gdprState.sectionAnswers === 'object') {
    const flatAnswers = Object.values(gdprState.sectionAnswers).reduce(
      (acc, sec) => ({ ...acc, ...(sec || {}) }),
      {},
    );
    const answers = migrateGdprAnswers(flatAnswers);
    return { answers, comments: gdprState.comments || {} };
  }

  // 2. Runtime facade: persisted state when the state store holds no section answers.
  const fallbackBundle = readGdprRuntimeBundle({
    includeModernState: false,
    persistedWarnMessage: '[RKF XLSX] Failed to read persisted GDPR state:',
  });
  if (fallbackBundle) {
    const { answers, comments } = fallbackBundle;
    if (Object.keys(answers).length > 0) {
      return { answers, comments };
    }
  }

  return { answers: {}, comments: {} };
}

/**
 * Build the flat, applicable-question DSGVO/GDPR rows WITHOUT an XLSX api.
 *
 * `rows[0]` is the header row; every following row is one applicable
 * (condition-passing) question. Also returns the resolved `answers`/`comments`
 * so model-only consumers (DOCX/DSFA) reuse the exact same source data the
 * workbook is built from, without re-collecting state.
 *
 * @param {Object} [opts]
 * @param {'de'|'en'} [opts.lang] - Report language for headers, section
 *   tags/titles, question text, article/source refs and answer labels.
 *   Omitted -> follows the live UI language.
 * @returns {{ rows: Array<Array<string>>, answers: Object, comments: Object }}
 */
export function buildGdprRows(opts = {}) {
  const { answers: allAnswers, comments } = collectGdprAnswers();
  const answers = visibleGdprAnswers(allAnswers);
  const lang = resolveLang(opts.lang);
  const tk = (key) => tFor(key, lang);

  // Readable columns: a running number instead of the internal
  // question key ("scope-1") and no short section tag ("Scope", "TOM",
  // "AVV") next to the section title. The question keys stay available to
  // structured consumers through `questionIds` (same order as the rows).
  const headers = [
    localized('Nr.', 'No.', lang),
    localized('Abschnitt', 'Section', lang),
    localized('Frage', 'Question', lang),
    localized('Artikel', 'Article', lang),
    localized('Quelle', 'Source', lang),
    localized('Antwort', 'Answer', lang),
    localized('Kommentar', 'Comment', lang),
  ];

  const rows = [headers];
  const questionIds = [];

  SECTIONS.forEach((section) => {
    const title = secTitle(section.key, tk);

    // Export only applicable (condition-passing) questions, matching the
    // CSV/PDF behaviour - no stale/non-applicable answers (Art. 5(1)(d) / Art. 30).
    (section.questions || [])
      .filter((q) => !q.condition || q.condition(answers))
      .forEach((q) => {
        const raw = answers[q.id];
        questionIds.push(q.id);
        rows.push([
          questionIds.length,
          title,
          questionText(q, lang),
          localizeGdprArticle(q.article || '', lang),
          localizeGdprSource(q.source || '', lang),
          gdprAnswerLabel(raw, q, lang),
          comments[q.id] || '',
        ]);
      });
  });

  return { rows, answers, comments, questionIds };
}

/**
 * DSFA / Art. 35 determination model (no XLSX). Wraps the authoritative
 * `generateScoreBreakdown(...).dpia` so DOCX/PDF render an identical verdict.
 * The industry is taken from the answers exactly as the PDF does
 * (`scope-industry`), then resolved inside `generateScoreBreakdown`.
 *
 * @returns {{ dpia: Object, impactFlags: Array }}
 */
export function buildGdprDsfaModel() {
  const { answers } = buildGdprRows();
  const industryCode = answers['scope-industry'] || answers.industry || 'none';
  const breakdown = generateScoreBreakdown(answers, industryCode);
  return {
    dpia: breakdown?.dpia || {},
    impactFlags: Array.isArray(breakdown?.impactFlags) ? breakdown.impactFlags : [],
    // Flat answers of the same breakdown: the shared DPIA verdict needs them to tell whether the
    // DPIA is in place.
    answers,
    // All nine WP 248 criteria with their answer status, from the same canonical
    // derivation as the PDF (report-gdpr-v2), so DOCX/XLSX do not report only the
    // criteria that are met. None outside the scope of the GDPR: they are not asked there.
    wp248:
      breakdown?.dpia?.status === 'not-applicable'
        ? []
        : buildWp248Rows(answers, {
            criteria: breakdown?.dpia?.criteria,
            sources: breakdown?.dpia?.criteriaSources,
          }),
    // Risk level with its notes and the checkpoints, as in the PDF and the interface.
    riskLevel: breakdown?.effectiveRiskLevel || 'not-evaluated',
    riskNoteKeys: gdprRiskNoteKeys(breakdown, answers),
    checkpoints: deriveGdprFindings(answers, breakdown).checkpoints,
    breakdown,
  };
}

const RISK_LABEL_KEYS = Object.freeze({ low: 'risk.low', medium: 'risk.medium', high: 'risk.high' });

/**
 * Risk level, progress and completion as rows [label, value], and the checkpoints as a table: the key
 * figures of the interface and the PDF for workbook, CSV and Word.
 *
 * @param {Object} [opts]
 * @param {'de'|'en'} [opts.lang]
 * @param {object} [opts.v2Extras] additions of the interface, the same hand-over as for the PDF
 * @returns {{ risk: string[], completion: string[][], checkpoints: string[][] }}
 */
export function buildGdprKeyFigureRows(opts = {}) {
  const lang = resolveLang(opts.lang);
  const { riskLevel, riskNoteKeys, checkpoints, breakdown } = buildGdprDsfaModel();
  const { answers } = collectGdprAnswers();
  const levelKey = RISK_LABEL_KEYS[riskLevel];
  return {
    risk: [
      gdprRiskRowLabel(breakdown, lang),
      // Without a level, the first note says why.
      tFor(levelKey || riskNoteKeys[0] || 'risk.notEvaluated', lang),
    ],
    completion: gdprCompletionRows(
      getState('gdpr') || {},
      answers,
      breakdown,
      lang,
      opts.v2Extras,
    ),
    checkpoints: checkpoints.length
      ? [
          [tFor('export.docx.dsgvo.colCheckpoint', lang)],
          ...checkpoints.map((id) => [tFor(gdprCheckpointLabelKey(id), lang)]),
        ]
      : [],
  };
}

/**
 * Build the DSFA verdict rows (status, reasoning, WP248 score): shared by the XLSX WP-248 sheet header
 * and the CSV DSFA status block, reusing the exact same DSFA model
 * (`buildGdprDsfaModel()`) and the shared verdict of PDF, Word and both
 * interfaces (`gdprDsfaVerdictFor()`, export/gdpr-dsfa-verdict.js), so
 * no export format's verdict ever diverges from another's.
 *
 * @param {Object} [opts]
 * @param {'de'|'en'} [opts.lang]
 * @returns {{ rows: Array<Array<string>>, dpia: Object }}
 */
export function buildGdprDsfaVerdictRows(opts = {}) {
  const lang = resolveLang(opts.lang);
  const { dpia, answers } = buildGdprDsfaModel();
  const wpScore = Number.isFinite(Number(dpia?.wpScore)) ? Number(dpia.wpScore) : 0;
  // Same verdict as PDF, Word and both interfaces (DPIA in place taken into account).
  const verdict = gdprDsfaVerdictFor(dpia, answers, lang);
  const rows = [
    [
      localized('Datenschutz-Folgenabschätzung', 'Data protection impact assessment', lang),
      localized('Wert', 'Value', lang),
    ],
    [localized('Status', 'Status', lang), verdict.label],
    [localized('Begründung', 'Reasoning', lang), verdict.explanation],
  ];
  if (dpia?.status !== 'not-applicable')
    rows.push([
      // dpia.wpScore is the WEIGHTED score (UI: v2.dsgvo.wp.score), not a
      // count of met criteria; the label must say so.
      localized('Gewichteter Wert nach WP 248', 'Weighted WP 248 score', lang),
      String(wpScore),
    ]);
  return { rows, dpia };
}

/**
 * Status label of one WP 248 criterion in the report language. Same wording
 * as the PDF (Ja / Nein / Nicht anwendbar / Offen), so the formats never
 * describe the same fact differently.
 */
function wp248StatusLabel(status, lang) {
  if (status === 'yes') return tFor('gdpr.yes', lang) || localized('Ja', 'Yes', lang);
  if (status === 'derived')
    return tFor('gdpr.wp248Derived', lang) || localized('Ja (abgeleitet)', 'Yes (derived)', lang);
  if (status === 'no') return tFor('gdpr.no', lang) || localized('Nein', 'No', lang);
  if (status === 'na')
    return tFor('gdpr.notApplicable', lang) || localized('Nicht anwendbar', 'Not applicable', lang);
  return tFor('gdpr.open', lang) || localized('Offen', 'Open', lang);
}

/**
 * WP 248 status sheet: `rows[0]` is the header row, followed by exactly nine
 * rows (one per criterion of EDPB WP 248 rev.01) with ID, criterion text and
 * answer status in the report language.
 *
 * @param {Object} [opts]
 * @param {'de'|'en'} [opts.lang]
 * @returns {{ rows: Array<Array<string>>, wp248: Array<Object> }}
 */
export function buildWp248StatusRows(opts = {}) {
  const lang = resolveLang(opts.lang);
  const { wp248 } = buildGdprDsfaModel();
  if (!wp248.length) return { rows: [], wp248 };
  const rows = [
    [
      localized('Nr.', 'No.', lang),
      localized('Kriterium (EDSA WP 248 rev.01)', 'Criterion (EDPB WP 248 rev.01)', lang),
      localized('Status', 'Status', lang),
    ],
  ];
  wp248.forEach((row) => {
    rows.push([
      // The guideline numbers its criteria 1 to 9; "C1" is the internal key.
      String(row.id || '').replace(/^C/i, ''),
      wpLabel(row.criterion, (key) => tFor(key, lang)),
      wp248StatusLabel(row.status, lang),
    ]);
  });
  return { rows, wp248 };
}

function priorityLabel(p, lang) {
  if (p === 'high')
    return tFor('gdpr.highPrio', lang) || localized('Hohe Priorität', 'High Priority', lang);
  if (p === 'medium')
    return (
      tFor('gdpr.mediumPrio', lang) || localized('Mittlere Priorität', 'Medium Priority', lang)
    );
  return tFor('gdpr.lowPrio', lang) || localized('Niedrige Priorität', 'Low Priority', lang);
}

/**
 * Resolve an action's title/description via i18n, mirroring
 * `resolveActionTitle`/`resolveActionDesc` in pdf-report.js exactly (same
 * `act{n}t`/`act{n}d` -> `gdpr.action.{n}t`/`{n}d` key derivation) so PDF and
 * XLSX/CSV never diverge in wording for the same fired action.
 */
function resolveActionText(action, suffix, lang) {
  const key = actionI18nKey(action, suffix);
  if (key) {
    const translated = tFor(key, lang);
    if (translated && translated !== key) return translated;
  }
  return lang === 'en' ? '' : action[suffix] || '';
}
const resolveActionTitle = (action, lang) => resolveActionText(action, 't', lang);
const resolveActionDesc = (action, lang) => resolveActionText(action, 'd', lang);

/**
 * Build the applicable-action-recommendation rows (Handlungsempfehlungen),
 * the same fired-action set the PDF export already renders via
 * `getApplicableActions(answers, impactFlagsSet)`. Kept as a standalone
 * builder (mirrors `buildGdprRows`) so XLSX and CSV can both consume it
 * without depending on each other.
 *
 * `rows[0]` is the header row; every following row is one fired action.
 *
 * @param {Object} [opts]
 * @param {'de'|'en'} [opts.lang]
 * @returns {{ rows: Array<Array<string>>, actions: Array<Object> }}
 */
export function buildGdprActionRows(opts = {}) {
  const lang = resolveLang(opts.lang);
  const tk = (key) => tFor(key, lang);
  const { answers } = buildGdprRows({ lang });
  const { dpia, impactFlags } = buildGdprDsfaModel();
  // Same derivation as the interfaces and the PDF (export/gdpr-findings.js).
  const { actions } = deriveGdprFindings(answers, { dpia, impactFlags });

  const headers = [
    localized('Priorität', 'Priority', lang),
    tk('gdpr.pdf.actionRecs') ||
      tk('gdpr.actionRecs') ||
      localized('Handlungsempfehlung', 'Recommendation', lang),
    localized('Beschreibung', 'Description', lang),
    tk('expArticle') || localized('Artikel', 'Article', lang),
  ];

  const rows = [headers];
  actions.forEach((action) => {
    rows.push([
      priorityLabel(action.p, lang),
      resolveActionTitle(action, lang),
      resolveActionDesc(action, lang),
      localizeGdprArticle(action.r || '', lang),
    ]);
  });

  return { rows, actions };
}

const ROPA_STATUS_KEYS = Object.freeze({
  documented: 'gdpr.ropa.status.documented',
  partial: 'gdpr.ropa.status.partial',
  gap: 'gdpr.ropa.status.gap',
  'not-applicable': 'gdpr.ropa.status.notApplicable',
});

/** Details for the record of processing activities (Art. 30) as in the PDF; [] while the role is open. */
function buildRopaRows(answers, system, lang) {
  const { regime, fields } = buildRopaProjection(answers, system);
  if (regime === ROPA_REGIME.unresolved) return [];
  const tk = (key, params) => tFor(key, lang, params);
  return [
    [
      localized('Pflichtangabe', 'Required detail', lang),
      localized('Artikel', 'Article', lang),
      localized('Stand', 'Status', lang),
      localized('Angaben aus den Antworten', 'Details from the answers', lang),
      localized('Im Verzeichnis zu ergänzen', 'To be added to the record', lang),
    ],
    ...fields.map((field) => {
      const { label, values, note } = localizeRopaField(field, tk);
      return [
        label,
        localizeGdprArticle(field.article, lang),
        tk(ROPA_STATUS_KEYS[field.status] || ROPA_STATUS_KEYS.gap),
        values.join('\n'),
        field.status === 'documented' ? '' : note,
      ];
    }),
  ];
}

/** Tables that the interface hands over for the reports (modules/dsgvo/engine.js pdfExtras). */
export function buildGdprExtraRows(extras, lang) {
  const L = (de, en) => localized(de, en, lang);
  const [plausibility, obligations, crosswalk] = [
    extras?.plausibility?.items || [],
    extras?.obligations?.blocks || [],
    extras?.crosswalk?.rows || [],
  ];
  return {
    plausibility: [[L('Hinweis', 'Note')], ...plausibility.map((text) => [text])],
    roles: [
      [
        L('Pflicht', 'Obligation'),
        L('Stand der Pflicht', 'Status of the obligation'),
        L('Anforderung', 'Requirement'),
        L('Artikel', 'Article'),
        L('Stand und Nachweis', 'Status and evidence'),
      ],
      ...obligations.flatMap((block) =>
        block.reqs.map((req) => [
          block.title,
          block.state,
          req.text,
          req.anchor || block.article,
          [gdprRequirementStateLabel(req.state, lang), req.evidence].filter(Boolean).join(': '),
        ]),
      ),
    ],
    crosswalk: [
      [
        L('Thema', 'Topic'),
        L('KI-Verordnung', 'AI Act'),
        L('DSGVO', 'GDPR'),
        L('Hinweis', 'Note'),
      ],
      ...crosswalk.map((x) => [x.label, x.aiLine, x.gdprLine, x.note]),
    ],
  };
}

/**
 * Build the DSGVO/GDPR workbook WITHOUT downloading. Mirrors
 * buildThreatWorkbook / buildAiActWorkbook so the evidence bundle collects the
 * workbook bytes deterministically.
 *
 * @param {Object} [opts]
 * @param {Date} [opts.now] Deterministic overdue cut-off for the measures sheet.
 * @param {'de'|'en'} [opts.lang] Report language for headers, section
 *   tags/titles, question/answer text and the sheet tab name. Omitted ->
 *   follows the live UI language.
 * @param {object[]} [opts.measureItems] Frozen canonical measure population.
 * @param {object} [opts.measureSnapshot] Frozen cross-format measure snapshot.
 * @param {object} [opts.v2Extras] Tables of the interface, the same hand-over as for the PDF.
 * @param {string[]|null} [opts.sections] Chosen chapters (export/report-sections.js); without a
 *   choice everything the assessment holds.
 * @returns {{ workbook: object, rows: Array<Array<string>>, measureReport: object|null }}
 */
export function buildGdprWorkbook(XLSX, opts = {}) {
  const lang = resolveLang(opts.lang);
  const shareablePolicy = resolvePublicMeasureDisclosure(opts);
  const { sections = null } = opts;
  const { rows, answers } = buildGdprRows({ lang });
  const system = opts.system && typeof opts.system === 'object' ? opts.system : readSystemData();
  const used = Object.keys(answers).length > 0;
  const { rows: actionRows, actions } = buildGdprActionRows({ lang });
  const keyFigures = buildGdprKeyFigureRows({ lang, v2Extras: opts.v2Extras });
  const ropaRows = used ? buildRopaRows(answers, system, lang) : [];
  const extraRows = buildGdprExtraRows(opts.v2Extras, lang);
  const measureReport = projectMeasureReportForDisclosure(
    buildModuleMeasureReport('gdpr', {
      ...opts,
      asOf: opts.asOf ?? opts.now ?? new Date(),
    }),
    { public: shareablePolicy },
  );

  const present = [
    used && 'summary',
    used && 'dpia',
    ropaRows.length && 'ropa',
    used && 'answers',
    ...Object.keys(extraRows).filter((id) => extraRows[id].length > 1),
    measureReport.items.length && 'measures',
    releaseRows(lang).length && 'release',
  ].filter(Boolean);
  const written = new Set(writtenSections('gdpr', present, sections));

  const workbook = XLSX.utils.book_new();
  const append = (tableRows, cols, id, options = {}) =>
    XLSX.utils.book_append_sheet(
      workbook,
      sheetFromRows(XLSX, tableRows, { cols, ...options }),
      exportSheetName(id, lang),
    );
  /** A table with a header that stays in view, its long texts wrapped. */
  const appendTable = (tableRows, cols, id) =>
    append(
      tableRows.map((values, i) => row(values, i ? XLSX_STYLE.wrap : XLSX_STYLE.header)),
      cols,
      id,
      { freeze: { ySplit: 1 } },
    );

  if (written.has('answers')) append(rows, [7, 28, 60, 22, 14, 24, 40], 'gdpr');

  // WP 248 status sheet: all nine criteria with their answer status, as in the PDF.
  // The sheet is prefixed with a DSFA verdict header block (status/reasoning/score),
  // so the file carries an aggregated DSFA statement and not only the nine
  // individual criteria. The verdict block is composed here, on top of the sheet;
  // `buildWp248StatusRows()` returns only the criteria rows (tests assert on it directly).
  if (written.has('dpia')) {
    const { rows: dsfaVerdictRows } = buildGdprDsfaVerdictRows({ lang });
    const { rows: wp248Rows } = buildWp248StatusRows({ lang });
    append([...dsfaVerdictRows, [], ...wp248Rows], [8, 70, 18], 'dpia');
  }
  if (written.has('ropa')) appendTable(ropaRows, [40, 22, 18, 60, 60], 'ropa');
  // The same set of recommendations as in the PDF, only when at least one applies.
  if (written.has('summary') && actions.length)
    append(actionRows, [16, 40, 60, 22], 'recommendations');
  if (written.has('plausibility')) appendTable(extraRows.plausibility, [120], 'plausibility');
  if (written.has('roles')) appendTable(extraRows.roles, [36, 30, 60, 24, 40], 'roles');
  if (written.has('crosswalk')) appendTable(extraRows.crosswalk, [36, 50, 50, 60], 'crosswalk');

  if (written.has('measures'))
    appendModuleMeasureSheets(XLSX, workbook, measureReport, {
      module: 'gdpr',
      lang,
      measureSnapshot: opts.measureSnapshot,
      public: shareablePolicy,
    });

  // Document information: every DSGVO workbook names its system, owner,
  // Assessment-ID, document version and export time, like the threat and EU
  // workbooks, so the file stays attributable after it leaves the bundle or
  // download folder. App/GRC ids follow the shareable-export policy of the EU
  // workbook. The confidentiality label from brand.config.js is added when set.
  // opts.now keeps the evidence-bundle workbook byte-reproducible.
  const exportedAt = opts.now instanceof Date ? opts.now : new Date(opts.now ?? Date.now());
  const confidential = confidentialityLabel(lang, tFor('pdf.v2.confidential', lang));
  const included = chosenSectionsText('gdpr', present, sections, lang);
  const infoRows = [
    [localized('Dokumentinformationen', 'Document information', lang), ''],
    [localized('Systemname', 'System name', lang), system?.name || ''],
    [localized('Systemverantwortliche Person', 'System owner', lang), system?.owner || ''],
    [localized('Beschreibung', 'Description', lang), system?.description || system?.desc || ''],
    ...(!shareablePolicy
      ? [
          [
            localized('Interne Anwendungskennung', 'Internal application reference', lang),
            system?.appId || '',
          ],
          [
            localized(
              'Referenz im Werkzeug für Governance, Risiko und Compliance',
              'Reference in the governance, risk and compliance tool',
              lang,
            ),
            system?.grcRefId || system?.grcId || '',
          ],
        ]
      : []),
    [
      localized('Assessment-Kennung', 'Assessment ID', lang),
      resolveExportAssessmentId({ system, now: exportedAt }),
    ],
    [
      localized('Dokumentversion', 'Document version', lang),
      resolveDocumentVersionLabel({}, 'v1.0'),
    ],
    [localized('Exportzeitpunkt', 'Export time', lang), formatExportDateTime(exportedAt, lang)],
    ...(included ? [[tFor('v2.berichte.included', lang), included]] : []),
    ...(Array.isArray(sections) && !sections.includes('release') ? [] : releaseRows(lang)),
    [localized('Berichtssprache', 'Report language', lang), lang === 'en' ? 'English' : 'Deutsch'],
    ...(confidential
      ? [[localized('Vertraulichkeit', 'Confidentiality', lang), confidential]]
      : []),
    ...(written.has('summary') ? [keyFigures.risk] : []),
    ...(used ? keyFigures.completion : []),
    // Details that were not entered are left out; the first row is the heading.
  ].filter(([, value], i) => !i || hasExportValue(value));
  append(infoRows, [28, 48], 'documentInfo');
  if (written.has('summary') && keyFigures.checkpoints.length)
    append(keyFigures.checkpoints, [80], 'checkpoints');

  finalizeReportWorkbook(workbook, lang);
  return { workbook, rows, measureReport };
}
