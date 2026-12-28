import { getState } from '../../core/state.js';
import { getCurrentLanguage, t, tFor } from '../../core/i18n.js';
import { joinExportItems } from '../export-text-rules.js';
import { buildModuleMeasureReport } from '../measure-report-tabular.js';
import {
  projectMeasureReportForDisclosure,
  resolvePublicMeasureDisclosure,
} from '../measure-public-projection.js';
import {
  displayDeploymentPhase,
  displaySystemType,
  displayUserGroup,
  readSystemData,
  toFlatSystemData,
} from '../../core/system-data.js';
import { readEuAiActExportState } from '../../core/eu-ai-act-state.js';
import { buildEuAiActComplianceViewState } from '../../core/eu-ai-act-compliance-state.js';
import { SCOPE_OPEN_LABELS, scopeOpenNote } from '../../data/eu-ai-act/section-b-scope.js';
import { transitionStatement } from '../../data/eu-ai-act/transition-rule.js';
import {
  getAiActDeadlineLabel,
  getAiActDeadlineStatusLabel,
  getAiActDeadlineLayerProjection,
} from '../../data/eu-ai-act/norm-calendar.js';
import { getDecisionPathStepLabel } from '../../data/eu-ai-act/decision-path-labels.js';
import { buildFriaReportSection } from '../../data/eu-ai-act/fria.js';
import { resolveEntityRolesFromSlice } from '../../data/eu-ai-act/classification-context.js';
import {
  isDoraFinancialContext,
  availableDoraEvidenceBlocks,
  buildDoraEvidenceReportModel,
  DORA_PANEL_I18N,
  DORA_TOPIC_DE,
  DORA_EVIDENCE_LABEL_DE,
  pickDoraLang,
  reportedDoraTopics,
} from '../../data/crosswalk/aiact-dora.js';
import {
  STATUS_NOTE_KEYS as AI_ACT_STATUS_NOTE_KEYS,
  HIGH_RISK_BASIS_KEYS as AI_ACT_HIGH_RISK_BASIS_KEYS,
} from '../../data/eu-ai-act/status-note-keys.js';
import {
  findEuAiActOptionValueByLabel,
  getEuAiActLocalizedObligation,
  getEuAiActLocalizedOptionField,
  getEuAiActLocalizedQuestionField,
} from '../../data/eu-ai-act/locale-apply.js';
import {
  getEuAiActLocalizedEvidenceField,
  localizeBundledEuAiActDemoEvidenceNote,
} from '../../data/eu-ai-act/evidence-i18n.js';
import { isSectionBOnlyHighRisk } from '@riskfant/domain-core/eu-ai-act';
import { getQuestion, gpaiModelClass, openFacts } from '../../services/flowchart-engine.js';
import { normalizeEvidenceSlice } from '../../data/evidence/state-shape.js';
import { confidentialityLabel } from '../pdf/report-v2-shared.js';
import { XLSX_STYLE, cell, row, emptyRow, sheetFromRows } from './workbook-builder.js';
import { appendModuleMeasureSheets } from './measure-register-sheet.js';
import { buildEuAiActExportProvenance } from '../eu-ai-act-provenance.js';
import {
  exportModuleName,
  exportSheetName,
  finalizeReportWorkbook,
  hasExportValue,
} from '../tabular-text.js';
import { resolveDocumentVersionLabel, resolveExportAssessmentId } from '../utils.js';
import { chosenSectionsText, writtenSections } from '../report-sections.js';
import {
  aiActReviewReasonsLabel,
  aiActTokenLabel,
  annexStartDatesText,
  completionLayerToken,
  localizeAiActArticleRef,
} from './eu-ai-act-labels.js';
import { summarizeAiActPdfClassificationReview } from '../pdf/report-aiact-public-details.js';
import { localizeLegalSource } from '../pdf/v3/lexicon.js';
import { releaseRows } from '../release-summary.js';
import { getContentSource } from '../../data/content-sources.js';
import { listEntries } from '../../utils/text-patterns.js';

const AI_ACT_XLSX_SCHEMA_VERSION = 'eu-ai-act-xlsx/v1';

const AI_ACT_CLASS_LABEL_KEYS = Object.freeze({
  prohibited: 'euAiAct.risk.prohibitedAiPractice',
  unacceptable: 'euAiAct.risk.prohibitedAiPractice',
  high: 'euAiAct.risk.highRiskAiSystem',
  limited: 'euAiAct.risk.limitedRiskTransparency',
  gpaiModelSystemicRisk: 'euAiAct.risk.gpaiModelSystemicRisk',
  gpaiModel: 'euAiAct.risk.gpaiModel',
  minimal: 'euAiAct.minimalRisk',
  manufacturerOnly: 'euAiAct.manufacturerOnlyRisk',
  authorisedRepresentative: 'euAiAct.authorisedRepresentativeRisk',
  outOfScope: 'euAiAct.outOfScope',
  excluded: 'euAiAct.risk.excluded',
});

const AI_ACT_ENTITY_LABEL_KEYS = Object.freeze({
  provider: 'euAiAct.entity.provider',
  deployer: 'euAiAct.entity.deployer',
  distributor: 'euAiAct.entity.distributor',
  importer: 'euAiAct.entity.importer',
  productManufacturer: 'euAiAct.entity.productManufacturer',
  authorisedRepresentative: 'euAiAct.entity.authorisedRepresentative',
});

// ---------------------------------------------------------------------------
// Report-language seam.
//
// The model this module builds is consumed by XLSX (which follows the UI
// language) AND by the DOCX report (which must follow the REPORT language the
// user picked, independent of the UI). `buildAiActExportModel` sets `_reportLang`
// for the duration of one synchronous model build (try/finally restore); while
// set, `currentLang()` returns it and `tr()` resolves via `tFor(key, lang)`
// instead of the UI-bound `t(key)`. The build is fully synchronous and every
// localization helper here is module-private and only reachable through
// `buildAiActExportModel`, so builds never interleave and the override never
// outlives its build: callers that omit `lang` (XLSX/PDF) resolve against the
// live UI language.
// ---------------------------------------------------------------------------
/** @type {'de'|'en'|null} Report-language override active during a model build. */
let _reportLang = null;

/** Normalise an explicit report language; null means "follow the UI language". */
function resolveReportLang(lang) {
  return lang === 'en' || lang === 'de' ? lang : null;
}

function tr(key, fallback) {
  const value = _reportLang ? tFor(key, _reportLang) : t(key);
  return value && value !== key ? value : fallback;
}

function currentLang() {
  if (_reportLang) return _reportLang;
  try {
    return getCurrentLanguage?.() === 'en' ? 'en' : 'de';
  } catch {
    return 'de';
  }
}

function localized(de, en) {
  return currentLang() === 'en' ? en : de;
}

function localizedAiActPathStepLabel(questionId) {
  return getDecisionPathStepLabel(questionId, (key, fallback) => tr(key, fallback));
}

function exportLocaleTag() {
  return currentLang() === 'en' ? 'en-GB' : 'de-DE';
}

function exportTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    return '';
  }
}

function parseExportDate(value) {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? `${raw}T00:00:00` : raw;
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

function formatExportDateTime(value) {
  const date = parseExportDate(value);
  if (!date) return String(value ?? '').trim();
  let formatted = '';
  try {
    formatted = new Intl.DateTimeFormat(exportLocaleTag(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    formatted = date.toLocaleString();
  }
  const zone = exportTimeZone();
  return zone ? `${formatted} (${zone})` : formatted;
}

function readExportProjectData() {
  const normalized = readSystemData();
  const raw = getState('project') || {};
  return {
    ...normalized,
    iso27001: raw.iso27001 === true,
    iso42001: raw.iso42001 === true,
    iso27701: raw.iso27701 === true,
    iec62443: raw.iec62443 === true,
    contextModules: normalized.contextModules || raw.contextModules || null,
  };
}

function formatAiActList(items, separator = '; ') {
  if (!Array.isArray(items)) return '';
  return items
    .map((item) => {
      if (item == null) return '';
      if (typeof item === 'object') {
        const label = item.title ?? item.label ?? item.id ?? JSON.stringify(item);
        return item.article ? `${label} (${item.article})` : label;
      }
      return String(item);
    })
    .filter(Boolean)
    .join(separator);
}

function normalizeAiActToken(value) {
  return String(value || '')
    .trim()
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .toLowerCase();
}

function normalizeAiActClass(value) {
  const token = normalizeAiActToken(value);
  if (!token) return '';
  if (
    ['prohibited', 'unacceptable', 'prohibited ai practice', 'verbotene ki praxis'].includes(token)
  )
    return 'prohibited';
  if (['high', 'high risk', 'high risk ai system', 'hochrisiko ki system'].includes(token))
    return 'high';
  if (
    [
      'limited',
      'limited risk',
      'limited risk transparency duties',
      'begrenztes risiko transparenzpflichten',
    ].includes(token)
  )
    return 'limited';
  if (['minimal', 'minimal risk', 'minimales risiko'].includes(token)) return 'minimal';
  if (value === 'gpaiModel' || value === 'gpaiModelSystemicRisk') return value;
  if (
    [
      'manufacturer only',
      'product manufacturer obligations',
      'pflichten des produktherstellers',
    ].includes(token)
  )
    return 'manufacturerOnly';
  if (
    [
      'authorised representative',
      'authorized representative',
      'bevollmaechtigter',
      'bevollmächtigter',
    ].includes(token)
  )
    return 'authorisedRepresentative';
  if (
    ['out of scope', 'outofscope', 'nicht anwendbar', 'nicht im anwendungsbereich'].includes(token)
  )
    return 'outOfScope';
  if (['excluded', 'ausgeschlossen'].includes(token)) return 'excluded';
  return String(value || '').trim();
}

function normalizeAiActEntity(value) {
  const token = normalizeAiActToken(value);
  if (!token) return '';
  if (['provider', 'anbieter'].includes(token)) return 'provider';
  if (['deployer', 'operator', 'betreiber'].includes(token)) return 'deployer';
  if (['distributor', 'haendler', 'händler'].includes(token)) return 'distributor';
  if (['importer', 'einfuehrer', 'einführer'].includes(token)) return 'importer';
  if (['product manufacturer', 'productmanufacturer', 'produkthersteller'].includes(token))
    return 'productManufacturer';
  if (
    [
      'authorised representative',
      'authorized representative',
      'bevollmaechtigter',
      'bevollmächtigter',
    ].includes(token)
  )
    return 'authorisedRepresentative';
  return String(value || '').trim();
}

function humanizeAiActValue(value) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  return raw
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^./, (ch) => ch.toUpperCase());
}

function localizeAiActClass(value) {
  const normalized = normalizeAiActClass(value);
  const key = AI_ACT_CLASS_LABEL_KEYS[normalized];
  return key
    ? tr(key, humanizeAiActValue(value))
    : humanizeAiActValue(value || localized('Noch nicht eingestuft', 'Not yet classified'));
}

function localizeAiActEntity(value) {
  const normalized = normalizeAiActEntity(value);
  const key = AI_ACT_ENTITY_LABEL_KEYS[normalized];
  return key
    ? tr(key, humanizeAiActValue(value))
    : humanizeAiActValue(value || localized('Nicht erfasst', 'Not captured'));
}

function localizeMappedAiActText(value, keyMap) {
  const text = String(value || '');
  const key = keyMap[text];
  return key ? tr(key, text) : text;
}

function localizeAiActStatusNote(note) {
  return localizeMappedAiActText(note, AI_ACT_STATUS_NOTE_KEYS);
}

function localizeAiActHighRiskBasis(value) {
  return localizeMappedAiActText(value, AI_ACT_HIGH_RISK_BASIS_KEYS);
}

function localizeAiActDeadline(value, deadlineInfo = null) {
  if (deadlineInfo) {
    const label = getAiActDeadlineLabel(deadlineInfo, currentLang());
    if (label) return label;
  }
  const text = String(value || '').trim();
  if (!text || currentLang() !== 'de') return text;
  const monthMap = {
    January: 'Januar',
    February: 'Februar',
    March: 'März',
    April: 'April',
    May: 'Mai',
    June: 'Juni',
    July: 'Juli',
    August: 'August',
    September: 'September',
    October: 'Oktober',
    November: 'November',
    December: 'Dezember',
  };
  const match = text.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (!match || !monthMap[match[2]]) return text;
  return `${match[1]}. ${monthMap[match[2]]} ${match[3]}`;
}

function localizeAiActDeadlineStatus(deadlineInfo = null) {
  if (!deadlineInfo?.status) return '';
  return getAiActDeadlineStatusLabel(deadlineInfo.status, currentLang());
}

function formatAiActDeadlineSourceRefs(deadlineInfo = null) {
  return Array.isArray(deadlineInfo?.sourceRefs) ? deadlineInfo.sourceRefs.join(', ') : '';
}

function localizeAiActObligation(obligation) {
  if (!obligation || typeof obligation !== 'object') return obligation;
  const id = String(obligation.id || obligation._id || '').trim();
  const lang = currentLang();
  // Resolved from the English snapshot + locale overlay, never from the live
  // (possibly UI-mutated) catalog fields - title, summary AND per-item
  // requirement text all come from this one snapshot-safe source.
  const localizedView = id ? getEuAiActLocalizedObligation(id, lang) : null;
  const deadlineLayers = getAiActDeadlineLayerProjection(obligation);
  // A group under both annexes has no date of its own: every output names the two dates of the page.
  const annexDates = annexStartDatesText(obligation.deadlineInfo, lang);
  const localizedObligation = {
    ...obligation,
    title: localizedView?.title || obligation.title || id,
    summary: localizedView?.summary || obligation.summary || '',
    deadline: annexDates || localizeAiActDeadline(obligation.deadline, obligation.deadlineInfo),
    deadlineStatus: obligation.deadlineStatus || obligation.deadlineInfo?.status || '',
    deadlineStatusLabel: localizeAiActDeadlineStatus(obligation.deadlineInfo),
    deadlineBasis: obligation.deadlineBasis || obligation.deadlineInfo?.basis || '',
    deadlineSourceRefs: Array.isArray(obligation.deadlineSourceRefs)
      ? obligation.deadlineSourceRefs
      : obligation.deadlineInfo?.sourceRefs || [],
    deadlineSourcesLabel: formatAiActDeadlineSourceRefs(obligation.deadlineInfo),
    operativeDeadlineDate: deadlineLayers.operativeDeadlineDate,
    operativeDeadline:
      annexDates ||
      (lang === 'de' ? deadlineLayers.operativeLabelDe : deadlineLayers.operativeLabelEn),
    operativeDeadlineBasis:
      lang === 'de' ? deadlineLayers.operativeBasisDe : deadlineLayers.operativeBasis,
    futureDeadlineDate: deadlineLayers.futureDeadlineDate,
    futureReadinessDeadline:
      lang === 'de' ? deadlineLayers.futureLabelDe : deadlineLayers.futureLabelEn,
    futureReadinessDeadlineBasis:
      lang === 'de' ? deadlineLayers.futureBasisDe : deadlineLayers.futureBasis,
    deadlineClassificationRequired: deadlineLayers.classificationRequired,
    deadlineReviewRequired: deadlineLayers.reviewRequired,
    appliesTo: Array.isArray(obligation.appliesTo)
      ? obligation.appliesTo.map((role) => localizeAiActEntity(role))
      : obligation.appliesTo,
  };

  const localizeItems = (items) =>
    items.map((item) => {
      const next = { ...item };
      const step = Number(item.step);
      if (localizedView && Number.isFinite(step)) {
        if (Array.isArray(localizedView.requirements) && localizedView.requirements[step]) {
          next.text = localizedView.requirements[step];
        } else if (Array.isArray(localizedView.sections) && Array.isArray(obligation.sections)) {
          const sectionIndex = obligation.sections.findIndex(
            (section) =>
              (item.sectionArticle && section.article === item.sectionArticle) ||
              (item.sectionTitle && section.title === item.sectionTitle),
          );
          const sectionTranslation = localizedView.sections[sectionIndex];
          if (sectionTranslation?.requirements?.[step])
            next.text = sectionTranslation.requirements[step];
        }
      }
      return next;
    });

  if (Array.isArray(obligation.items)) {
    localizedObligation.items = localizeItems(obligation.items);
  }
  if (Array.isArray(obligation.supersededItems)) {
    localizedObligation.supersededItems = localizeItems(obligation.supersededItems);
  }

  return localizedObligation;
}

/** Yes, no, or open while the classification has not decided it. */
function flagLabel(value) {
  return value === null ? localized('Offen', 'Open') : boolLabel(value);
}

function boolLabel(value) {
  return value === true ? localized('Ja', 'Yes') : localized('Nein', 'No');
}

const voluntaryLabel = () => localized('Freiwillig', 'Voluntary');

function doneLabel(value) {
  return value === true ? localized('Erledigt', 'Done') : localized('Offen', 'Open');
}

function aiActClassStyle(value) {
  const normalized = normalizeAiActClass(value);
  if (normalized === 'prohibited') return XLSX_STYLE.critical;
  if (normalized === 'high') return XLSX_STYLE.high;
  if (
    normalized === 'limited' ||
    normalized === 'gpaiModel' ||
    normalized === 'gpaiModelSystemicRisk' ||
    normalized === 'manufacturerOnly' ||
    normalized === 'authorisedRepresentative'
  )
    return XLSX_STYLE.medium;
  if (normalized === 'minimal') return XLSX_STYLE.low;
  return XLSX_STYLE.notRelevant;
}

function jsonText(value) {
  if (value == null || value === '') return '';
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function questionAnswerValues(answer) {
  if (Array.isArray(answer))
    return answer.filter((value) => value !== undefined && value !== null && value !== '');
  if (answer === undefined || answer === null || answer === '') return [];
  if (typeof answer === 'object') return [];
  return [answer];
}

function questionOption(question, value) {
  return question?.options?.find((option) => option.value === value) ?? null;
}

// Display wording of single answer options, supplied by the interface that triggers the export
// (src/ui-v2 registers it; without a registered overlay the content pack wording is used). The
// content pack and the stored answer values stay untouched; only the human-readable label changes.
let answerLabelOverlay = null;
export function setAiActAnswerLabelOverlay(fn) {
  answerLabelOverlay = typeof fn === 'function' ? fn : null;
}
function overlayAnswerLabel(questionId, value) {
  if (!answerLabelOverlay || !questionId || value == null) return null;
  try {
    const label = answerLabelOverlay(questionId, String(value), currentLang());
    return typeof label === 'string' && label ? label : null;
  } catch {
    return null;
  }
}

function answerLabelsForQuestion(questionId, answer) {
  const question = getQuestion(questionId);
  const values = questionAnswerValues(answer);
  if (values.length === 0) return '';
  const labels = values
    .map((value) => {
      const option = questionOption(question, value);
      const overlay = overlayAnswerLabel(questionId, value);
      if (overlay) return overlay;
      return (
        getEuAiActLocalizedOptionField(
          questionId,
          value,
          'label',
          currentLang(),
          option?.label || humanizeAiActValue(value),
        ) || humanizeAiActValue(value)
      );
    })
    .filter(Boolean);
  // Options that are sentences of their own are joined as sentences.
  return joinExportItems(labels);
}

function localizedAnswerLabelsForQuestion(questionId, answer, labels = []) {
  const values = questionAnswerValues(answer);
  if (values.length > 0) return answerLabelsForQuestion(questionId, answer);
  if (!Array.isArray(labels) || labels.length === 0) return '';

  const localized = labels
    .map((label) => {
      const value = findEuAiActOptionValueByLabel(questionId, label);
      if (!value) return label;
      return (
        overlayAnswerLabel(questionId, value) ||
        getEuAiActLocalizedOptionField(questionId, value, 'label', currentLang(), label) ||
        label
      );
    })
    .filter(Boolean);
  return joinExportItems(localized);
}

function answerArticlesForQuestion(questionId, answer) {
  const question = getQuestion(questionId);
  return questionAnswerValues(answer)
    .map((value) => questionOption(question, value)?.articleRef)
    .filter(Boolean)
    .join('; ');
}

function answerDescriptionsForQuestion(questionId, answer) {
  const question = getQuestion(questionId);
  return questionAnswerValues(answer)
    .map((value) => {
      const option = questionOption(question, value);
      const label =
        overlayAnswerLabel(questionId, value) ||
        getEuAiActLocalizedOptionField(
          questionId,
          value,
          'label',
          currentLang(),
          option?.label || value,
        );
      const description = getEuAiActLocalizedOptionField(
        questionId,
        value,
        'description',
        currentLang(),
        option?.description || '',
      );
      if (!description) return '';
      return `${label || value}: ${description}`;
    })
    .filter(Boolean)
    .join(' | ');
}

function orderedAnswerEntries(aiact) {
  const answers = aiact.answers || {};
  const rows = [];
  const seen = new Set();
  const orderedPath =
    Array.isArray(aiact.answerPath) && aiact.answerPath.length > 0
      ? aiact.answerPath
      : Array.isArray(aiact.decisionPath)
        ? aiact.decisionPath
        : [];

  orderedPath.forEach((entry) => {
    const questionId = entry.questionId ?? entry.nodeId ?? entry.id;
    if (!questionId || seen.has(questionId)) return;
    seen.add(questionId);
    rows.push([
      questionId,
      Object.prototype.hasOwnProperty.call(entry, 'answer') ? entry.answer : answers[questionId],
    ]);
  });

  Object.entries(answers).forEach(([questionId, answer]) => {
    if (seen.has(questionId)) return;
    rows.push([questionId, answer]);
  });

  return rows;
}

const leavesFactOpen = (questionId, answer) => openFacts([{ questionId, answer }]).length > 0;

/** Steps of the decision path whose answer leaves a fact open: the classification is provisional. */
export function openFactLabels(model) {
  return (model.decisionRows || [])
    .filter((row) => row.leavesOpen)
    .map((row) =>
      row.stepLabel && row.stepLabel !== row.questionId ? row.stepLabel : row.question,
    );
}

function buildAiActDecisionRows(aiact) {
  const path = Array.isArray(aiact.decisionPath) ? aiact.decisionPath : [];
  const rows = path.map((step, idx) => {
    const questionId = step.questionId ?? step.nodeId ?? step.id ?? '';
    const question = getQuestion(questionId);
    const answer = Object.prototype.hasOwnProperty.call(step, 'answer')
      ? step.answer
      : aiact.answers?.[questionId];
    const answerLabel = localizedAnswerLabelsForQuestion(questionId, answer, step.answerLabels);
    return {
      number: step.num || String(idx + 1),
      stepLabel: questionId ? localizedAiActPathStepLabel(questionId) : step.stepLabel || '',
      questionId,
      section: getEuAiActLocalizedQuestionField(
        questionId,
        'sectionLabel',
        currentLang(),
        question?.sectionLabel || step.section || question?.section || '',
      ),
      question: getEuAiActLocalizedQuestionField(
        questionId,
        'title',
        currentLang(),
        step.question || question?.title || questionId,
      ),
      answerLabel,
      rawAnswer: jsonText(answer),
      articleRefs: answerArticlesForQuestion(questionId, answer),
      leavesOpen: leavesFactOpen(questionId, answer),
    };
  });

  if (rows.length > 0) return rows;

  return orderedAnswerEntries(aiact).map(([questionId, answer], idx) => {
    const question = getQuestion(questionId);
    return {
      number: String(idx + 1),
      stepLabel: localizedAiActPathStepLabel(questionId),
      questionId,
      section: getEuAiActLocalizedQuestionField(
        questionId,
        'sectionLabel',
        currentLang(),
        question?.sectionLabel || question?.section || '',
      ),
      question: getEuAiActLocalizedQuestionField(
        questionId,
        'title',
        currentLang(),
        question?.title || questionId,
      ),
      answerLabel: answerLabelsForQuestion(questionId, answer),
      rawAnswer: jsonText(answer),
      articleRefs: answerArticlesForQuestion(questionId, answer),
      leavesOpen: leavesFactOpen(questionId, answer),
    };
  });
}

function buildAiActInputRows(aiact) {
  return orderedAnswerEntries(aiact).map(([questionId, answer]) => {
    const question = getQuestion(questionId);
    return {
      questionId,
      section: getEuAiActLocalizedQuestionField(
        questionId,
        'sectionLabel',
        currentLang(),
        question?.sectionLabel || question?.section || '',
      ),
      type: question?.type || '',
      question: getEuAiActLocalizedQuestionField(
        questionId,
        'title',
        currentLang(),
        question?.title || questionId,
      ),
      answerLabel: answerLabelsForQuestion(questionId, answer),
      rawAnswer: jsonText(answer),
      articleRefs: answerArticlesForQuestion(questionId, answer),
      optionDescriptions: answerDescriptionsForQuestion(questionId, answer),
    };
  });
}

function fallbackObligationRows(aiact) {
  return (Array.isArray(aiact.obligations) ? aiact.obligations : [])
    .map((obligation) => {
      if (obligation && typeof obligation === 'object') {
        return {
          id: obligation.id || '',
          title: obligation.title || obligation.id || '',
          article: obligation.article || '',
          deadline: obligation.deadline || '',
          deadlineInfo: obligation.deadlineInfo || null,
          deadlineKey: obligation.deadlineKey || '',
          deadlineDate: obligation.deadlineDate || null,
          deadlineStatus: obligation.deadlineStatus || '',
          deadlineBasis: obligation.deadlineBasis || '',
          deadlineSourceRefs: obligation.deadlineSourceRefs || [],
          deadlineReview: obligation.deadlineReview || null,
          summary: obligation.summary || '',
          appliesTo: Array.isArray(obligation.appliesTo) ? obligation.appliesTo : [],
          pct: 0,
          checkedCount: 0,
          totalCount: 0,
          isDone: false,
          items: [],
        };
      }
      const id = String(obligation || '');
      return {
        id,
        title: id,
        article: '',
        deadline: '',
        summary: '',
        appliesTo: [],
        pct: 0,
        checkedCount: 0,
        totalCount: 0,
        isDone: false,
        items: [],
      };
    })
    .filter((obligation) => obligation.id || obligation.title);
}

function formatSourceReviewFinding(finding) {
  if (typeof finding === 'string') return finding.trim();
  if (!finding || typeof finding !== 'object') return '';
  return [finding.sourceRef || 'source', finding.reason || 'review-required']
    .filter(Boolean)
    .join(':');
}

function projectAttestation(item = {}) {
  const attestation =
    item.attestation && typeof item.attestation === 'object' ? { ...item.attestation } : null;
  const sourceReviewFindings = Array.isArray(item.sourceReviewFindings)
    ? item.sourceReviewFindings.map((finding) =>
        finding && typeof finding === 'object' ? { ...finding } : finding,
      )
    : [];
  const attestationReviewReasons = [
    ...(Array.isArray(item.attestationReviewReasons) ? item.attestationReviewReasons : []),
    ...sourceReviewFindings.map(formatSourceReviewFinding),
  ]
    .map((reason) => String(reason || '').trim())
    .filter(Boolean);
  const reviewReasons = [...new Set(attestationReviewReasons)];
  const attestationStatus =
    String(item.attestationStatus || '').trim() ||
    (item.attestationCurrent === true || attestation ? 'attested' : 'not-attested');
  const attestationReviewRequired =
    item.carriedForwardReviewRequired === true ||
    item.sourceReviewRequired === true ||
    attestationStatus === 'review-required';

  return {
    controlId: String(item.controlId || '').trim(),
    attestation,
    attestationStatus,
    attestationCurrent: item.attestationCurrent === true,
    attestationReviewRequired,
    attestationReviewReasons: reviewReasons,
    attestationReviewReasonsLabel: reviewReasons.join(' | '),
    carriedForwardReviewRequired: item.carriedForwardReviewRequired === true,
    sourceReviewRequired: item.sourceReviewRequired === true,
    sourceReviewFindings,
    relevantSourceRefs: Array.isArray(item.relevantSourceRefs)
      ? item.relevantSourceRefs.map((sourceRef) => String(sourceRef || '').trim()).filter(Boolean)
      : [],
    sourceFingerprint: String(
      item.sourceFingerprint || attestation?.sourceFingerprint || '',
    ).trim(),
    attestedAt: String(attestation?.attestedAt || '').trim(),
    attestedActor: String(attestation?.actor || '').trim(),
    attestedLegalLayer: String(attestation?.attestedLegalLayer || '').trim(),
    attestedCompletionLayer: String(attestation?.attestedCompletionLayer || '').trim(),
    attestedApplicableFrom: String(attestation?.attestedApplicableFrom || '').trim(),
  };
}

function projectRequirementRow(obligation, item, { superseded = false } = {}) {
  const evidenceKey = item.evidenceKey || item.evidence?.key || '';
  return {
    obligationId: obligation.id || item.obligationId || '',
    obligationTitle: obligation.title || '',
    article: item.article || obligation.article || '',
    sectionTitle: item.sectionTitle || '',
    requirement: item.text || '',
    ...(item.startDateOpen ? { startDateOpen: true } : {}),
    ...(item.designChangeOnly ? { designChangeOnly: true } : {}),
    ...(item.scopeOpen ? { scopeOpen: true } : {}),
    checked: item.checked === true,
    complete: item.complete === true,
    status: doneLabel(item.complete === true),
    key: item.key || '',
    evidenceKey,
    evidenceLabel: evidenceKey
      ? getEuAiActLocalizedEvidenceField(
          evidenceKey,
          'label',
          currentLang(),
          localized('Nachweis', 'Evidence'),
        )
      : '',
    evidenceNote: evidenceKey
      ? localizeBundledEuAiActDemoEvidenceNote(item.evidenceNote || '', evidenceKey, currentLang())
      : item.evidenceNote || '',
    evidenceComplete: item.evidenceComplete === true,
    evidence: item.evidence && typeof item.evidence === 'object' ? { ...item.evidence } : null,
    legalLayer: item.legalLayer || obligation.legalLayer || '',
    bindingLevel: item.bindingLevel || obligation.bindingLevel || '',
    completionLayer:
      item.completionLayer ||
      (item.legalLayer === 'adopted-future' || item.bindingLevel === 'adopted-pending-oj'
        ? 'future-readiness'
        : obligation.completionLayer || 'operative-compliance'),
    completionRequired:
      !superseded &&
      item.completionRequired !== false &&
      (item.bindingLevel || obligation.bindingLevel) !== 'voluntary-non-conclusive',
    superseded,
    ...projectAttestation(item),
  };
}

function buildRequirementRows(obligations) {
  return obligations
    .flatMap((obligation) => {
      const items = Array.isArray(obligation.items) ? obligation.items : [];
      if (items.length === 0) {
        return [
          {
            obligationId: obligation.id || '',
            obligationTitle: obligation.title || '',
            article: obligation.article || '',
            sectionTitle: '',
            requirement: obligation.summary || '',
            checked: false,
            complete: false,
            status: localized('Nicht gestartet', 'Not started'),
            key: '',
            evidenceKey: '',
            evidenceLabel: '',
            evidenceNote: '',
            evidenceComplete: true,
            evidence: null,
            legalLayer: obligation.legalLayer || '',
            bindingLevel: obligation.bindingLevel || '',
            completionLayer:
              obligation.completionLayer ||
              (obligation.legalLayer === 'adopted-future' ||
              obligation.bindingLevel === 'adopted-pending-oj'
                ? 'future-readiness'
                : 'operative-compliance'),
            completionRequired: obligation.bindingLevel !== 'voluntary-non-conclusive',
            superseded: false,
            ...projectAttestation(),
          },
        ];
      }
      return items.map((item) => projectRequirementRow(obligation, item));
    })
    .filter((row) => row.obligationId || row.requirement);
}

function buildSupersededRequirementRows(obligations) {
  return obligations
    .flatMap((obligation) =>
      (Array.isArray(obligation.supersededItems) ? obligation.supersededItems : []).map((item) =>
        projectRequirementRow(obligation, item, { superseded: true }),
      ),
    )
    .filter((row) => row.controlId || row.obligationId || row.requirement);
}

function jsonChunks(label, value, chunkSize = 30000) {
  let json = '';
  try {
    json = JSON.stringify(value ?? {}, null, 2);
  } catch {
    json = String(value ?? '');
  }
  if (!json) return [[label, 1, '']];
  const chunks = [];
  for (let i = 0; i < json.length; i += chunkSize) {
    chunks.push([label, Math.floor(i / chunkSize) + 1, json.slice(i, i + chunkSize)]);
  }
  return chunks;
}

function buildAiActExportModel(opts = {}) {
  const prevReportLang = _reportLang;
  // `lang` (when 'de'/'en') makes every localized model field bind to the REPORT
  // language; omitted/invalid follows the UI language.
  _reportLang = resolveReportLang(opts.lang);
  try {
    return buildAiActExportModelInner(opts);
  } finally {
    _reportLang = prevReportLang;
  }
}

/**
 * Every role the obligations of the assessment follow from: the primary role, a provider role taken
 * over under Art. 25 and the additional provider and deployer roles. As in the classification, a
 * deployer in personal, non-professional use (Art. 3(4)) and a product manufacturer that meets no
 * criterion of Art. 2(1)(e) do not count.
 */
function exportEntityRoles(aiact, primaryRole) {
  const { entityRoles, exclusions } = resolveEntityRolesFromSlice(aiact);
  const roles = new Set([primaryRole, normalizeAiActEntity(aiact.entityType), ...entityRoles]);
  const productCriteria = aiact.answers?.E3;
  if (Array.isArray(productCriteria) && productCriteria.every((value) => value === 'none')) {
    roles.delete('productManufacturer');
  }
  if (exclusions.includes('personalUse')) roles.delete('deployer');
  return [...roles].filter(Boolean);
}

function buildAiActExportModelInner(opts = {}) {
  const now = opts.now instanceof Date ? opts.now : new Date();
  const aiact =
    opts.aiact && typeof opts.aiact === 'object' ? opts.aiact : readEuAiActExportState();
  const complianceView =
    opts.complianceView && typeof opts.complianceView === 'object'
      ? opts.complianceView
      : buildEuAiActComplianceViewState(aiact);
  const project =
    opts.project && typeof opts.project === 'object' ? opts.project : readExportProjectData();
  const obligations =
    Array.isArray(complianceView.obligations) && complianceView.obligations.length > 0
      ? complianceView.obligations
      : fallbackObligationRows(aiact);
  const localizedObligations = obligations.map(localizeAiActObligation);
  const requirementRows = buildRequirementRows(localizedObligations);
  const supersededRequirementRows = buildSupersededRequirementRows(localizedObligations);
  const riskClassRaw = gpaiModelClass(
    aiact.aiActRiskClass || aiact.riskClassification || aiact.classification || aiact.result || '',
    aiact,
  );
  const riskClass = normalizeAiActClass(riskClassRaw);
  const prohibited = aiact.prohibited === true || riskClass === 'prohibited';
  // Without a completed classification a missing flag means "not known yet" (null), never "no".
  const flag = (value) => (value || riskClass || riskClassRaw ? value : null);
  const entityTypeRaw = aiact.effectiveEntityType || aiact.entityType || aiact.answers?.E1 || '';
  const entityType = normalizeAiActEntity(entityTypeRaw);
  const entityRoles = exportEntityRoles(aiact, entityType);
  // Prohibited practices (Art. 5) are a class of their own, not high-risk under Art. 6.
  const highRisk =
    !prohibited && (aiact.highRisk === true || aiact.isHighRisk === true || riskClass === 'high');
  const checkedCount = Number(complianceView.checkedCount || 0);
  const hasExplicitTotalCount = Object.prototype.hasOwnProperty.call(complianceView, 'totalCount');
  const totalCount = hasExplicitTotalCount
    ? Number(complianceView.totalCount || 0)
    : requirementRows.filter(
        (row) => row.completionRequired && row.completionLayer === 'operative-compliance',
      ).length;
  const completionPct = totalCount > 0 ? Math.round((checkedCount / totalCount) * 100) : 0;

  return {
    schemaVersion: AI_ACT_XLSX_SCHEMA_VERSION,
    createdAt: now.toISOString(),
    project,
    aiact,
    riskClass,
    riskClassRaw,
    riskClassLabel: localizeAiActClass(riskClass || riskClassRaw),
    entityType,
    entityTypeRaw,
    entityTypeLabel: localizeAiActEntity(entityTypeRaw),
    entityRoles,
    entityRoleLabels: entityRoles.map(localizeAiActEntity),
    highRisk: flag(highRisk),
    // High-risk only under Annex I, Section B: Art. 2(2) leaves Art. 11, 26 and 27 inapplicable.
    sectionBOnlyHighRisk: highRisk && isSectionBOnlyHighRisk({ ...aiact.flowchart, ...aiact }),
    prohibited: flag(prohibited),
    highRiskBasis: Array.isArray(aiact.highRiskBasis)
      ? aiact.highRiskBasis.map(localizeAiActHighRiskBasis)
      : [],
    statusNotes: Array.isArray(aiact.statusNotes)
      ? aiact.statusNotes.map(localizeAiActStatusNote)
      : [],
    obligations: localizedObligations,
    requirementRows,
    supersededRequirementRows,
    // FRIA (Art. 27): applicable OR stale-with-content - never an
    // empty section when neither holds, single shared derivation with the
    // DOCX/PDF/deployer-dossier exporters (buildFriaReportSection).
    friaReport: buildFriaReportSection(getState('fria') || {}, aiact),
    // DORA governance-evidence mapping: only
    // resolved for a financial high-risk Annex III context (Art. 5(b)/5(c)),
    // same gate/derivation as the Step-5 panel and the PDF DORA section -
    // never an empty/null-content sheet for a non-financial assessment.
    doraReport: isDoraFinancialContext(aiact)
      ? buildDoraEvidenceReportModel(availableDoraEvidenceBlocks())
      : null,
    // Evidence references keyed by Annex IV point (1..9). From opts when supplied
    // (tests/headless), otherwise read from the persisted `evidence` state slice.
    evidence:
      opts.evidence && typeof opts.evidence === 'object'
        ? normalizeEvidenceSlice(opts.evidence)
        : normalizeEvidenceSlice(getState('evidence') || {}),
    decisionRows: buildAiActDecisionRows(aiact),
    inputRows: buildAiActInputRows(aiact),
    compliance: {
      checkedCount,
      totalCount,
      remainingCount: Math.max(0, totalCount - checkedCount),
      pct: Number.isFinite(completionPct) ? completionPct : 0,
      futureReadinessCheckedCount: Number(complianceView.futureReadinessCheckedCount || 0),
      futureReadinessTotalCount: Number(complianceView.futureReadinessTotalCount || 0),
      futureReadinessPct: Number(complianceView.futureReadinessPct || 0),
      optionalCompletedCount: Number(complianceView.optionalCompletedCount || 0),
      optionalTotalCount: Number(complianceView.optionalTotalCount || 0),
    },
    provenance:
      opts.provenance && typeof opts.provenance === 'object'
        ? opts.provenance
        : buildEuAiActExportProvenance({
            now,
            assessmentState: aiact,
            complianceView,
            ...(opts.provenanceOptions || {}),
          }),
  };
}

// Readable "source" column: the view a value comes from, not the
// internal component names ("EU AI Act Wizard", "Step 1").
function srcClassification() {
  return localized('Einstufung', 'Classification');
}
function srcObligations() {
  return localized('Pflichten', 'Obligations');
}
function srcSystem() {
  return localized('Systeminformationen', 'System information');
}

/** System types in the report language (stored values are internal tokens). */
function systemTypesLabel(value) {
  const list = Array.isArray(value) ? value : listEntries(value || '', ',');
  return list
    .map((item) => String(item || '').trim())
    .filter(Boolean)
    .map((item) => displaySystemType(item, (key) => tr(key, key)))
    .join(', ');
}

function buildAiActOverviewSheet(XLSX, model, { included = '', leftOut } = {}) {
  const project = model.project;
  const system = toFlatSystemData(project);
  const tk = (key) => tr(key, key);
  const phase = displayDeploymentPhase(project.deploymentPhase || system.phase, tk) || '';
  const users = displayUserGroup(project.userGroup || system.users, tk) || '';
  const { compliance } = model;
  const statusNotes = articleRef(formatAiActList(model.statusNotes, ' | '));
  // Details that were not entered are left out.
  const systemRows = [
    [localized('Systemname', 'System name'), system.name, ''],
    [
      localized('Systemtyp', 'System type'),
      systemTypesLabel(project.systemTypes?.length ? project.systemTypes : system.type),
      '',
    ],
    [localized('Phase', 'Phase'), phase, ''],
    [localized('Nutzergruppen', 'User groups'), users, ''],
    [localized('Verantwortlich', 'Owner'), system.owner, ''],
    [localized('Branche', 'Industry'), project.industry, ''],
    [localized('Beschreibung', 'Description'), system.desc, ''],
    [
      'ISO 27001',
      project.iso27001 && boolLabel(true),
      localized('Informationssicherheit', 'Information security'),
    ],
    [
      'ISO 42001',
      project.iso42001 && boolLabel(true),
      localized('KI-Managementsystem', 'AI management system'),
    ],
    [
      'ISO/IEC 27701:2025',
      project.iso27701 && boolLabel(true),
      localized('Datenschutzmanagement', 'Privacy management'),
    ],
    [
      'ISA/IEC 62443',
      project.iec62443 && boolLabel(true),
      localized('Industrielle Sicherheit', 'Industrial security'),
    ],
  ].filter(([, value]) => hasExportValue(value));
  const open = openFactLabels(model).map(articleRef);
  const rows = [
    [
      cell(
        `${exportModuleName('euAiAct', currentLang())}: ${system.name || localized('Ergebnisse', 'Results')}`,
        XLSX_STYLE.title,
      ),
      '',
      '',
      '',
    ],
    [
      cell(localized('Erstellt am', 'Created at'), XLSX_STYLE.key),
      formatExportDateTime(model.createdAt),
      cell(localized('Dokumentversion', 'Document version'), XLSX_STYLE.key),
      resolveDocumentVersionLabel({}, 'v1.0'),
    ],
    [
      cell(localized('Assessment-Kennung', 'Assessment ID'), XLSX_STYLE.key),
      resolveExportAssessmentId({ system: project, now: new Date(model.createdAt) }),
      '',
      '',
    ],
    ...(included
      ? [
          [
            cell(tr('v2.berichte.included', 'Chapters included'), XLSX_STYLE.key),
            cell(included, XLSX_STYLE.wrap),
            '',
            '',
          ],
        ]
      : []),
    // Confidentiality label as in the PDF footer: configurable in
    // brand.config.js (pdf.confidentialityLabel; '' = none).
    ...(() => {
      const confidential = confidentialityLabel(
        currentLang(),
        tr('pdf.v2.confidential', localized('Vertraulich', 'Confidential')),
      );
      return confidential
        ? [
            [
              cell(localized('Vertraulichkeit', 'Confidentiality'), XLSX_STYLE.key),
              confidential,
              '',
              '',
            ],
          ]
        : [];
    })(),
    emptyRow(4),
    row(
      [localized('Einstufung im Überblick', 'Classification summary'), '', '', ''],
      XLSX_STYLE.section,
    ),
    row(
      [
        localized('Feld', 'Field'),
        localized('Wert', 'Value'),
        localized('Quelle', 'Source'),
        localized('Hinweis', 'Note'),
      ],
      XLSX_STYLE.header,
    ),
    [
      cell(localized('Risikoklasse', 'Risk class'), XLSX_STYLE.key),
      cell(model.riskClassLabel, aiActClassStyle(model.riskClass)),
      srcClassification(),
      open.length ? tr('pdf.v3.ai.openFactsNote', '').replace('{0}', open.join(', ')) : '',
    ],
    // Role and flags are facts of a started check only.
    ...(model.inputRows.length || model.riskClass || model.riskClassRaw
      ? [
          [
            cell(localized('Rolle / Entität', 'Role / entity'), XLSX_STYLE.key),
            model.entityRoleLabels.join(', ') || model.entityTypeLabel,
            srcClassification(),
            '',
          ],
          [
            cell(localized('Hochrisiko-System', 'High-risk system'), XLSX_STYLE.key),
            flagLabel(model.highRisk),
            srcClassification(),
            articleRef(formatAiActList(model.highRiskBasis)),
          ],
          [
            cell(localized('Verbotene Praxis', 'Prohibited practice'), XLSX_STYLE.key),
            flagLabel(model.prohibited),
            srcClassification(),
            'Art. 5',
          ],
        ]
      : []),
    ...(statusNotes
      ? [
          [
            cell(localized('Status-Hinweise', 'Status notes'), XLSX_STYLE.key),
            statusNotes,
            srcClassification(),
            '',
          ],
        ]
      : []),
    ...(leftOut('release') ? [] : releaseRows(currentLang())).map(([label, text]) => [
      cell(label, XLSX_STYLE.key),
      cell(text, XLSX_STYLE.wrap),
      localized('Freigabe', 'Release'),
      '',
    ]),
    ...(model.obligations.length
      ? [
          [
            cell(localized('Pflichtgruppen', 'Obligation groups'), XLSX_STYLE.key),
            model.obligations.length,
            srcObligations(),
            localized('Abgeleitete Pflichtgruppen', 'Derived obligation groups'),
          ],
          [
            cell(
              localized('Operative Anforderungen gesamt', 'Total operative requirements'),
              XLSX_STYLE.key,
            ),
            compliance.totalCount,
            srcObligations(),
            localized('Nur aktuell operative Pflichten', 'Currently operative duties only'),
          ],
          [
            cell(localized('Anforderungen erledigt', 'Requirements done'), XLSX_STYLE.key),
            compliance.checkedCount,
            srcObligations(),
            `${compliance.pct}%`,
          ],
          [
            cell(localized('Anforderungen offen', 'Requirements open'), XLSX_STYLE.key),
            compliance.remainingCount,
            srcObligations(),
            '',
          ],
        ]
      : []),
    ...(compliance.futureReadinessTotalCount
      ? [
          [
            cell(
              localized('Vorbereitung künftiger Pflichten', 'Preparation for future duties'),
              XLSX_STYLE.key,
            ),
            `${compliance.futureReadinessCheckedCount} ${localized('von', 'of')} ${compliance.futureReadinessTotalCount}`,
            srcObligations(),
            localized('Noch nicht operative Pflichten', 'Not-yet-operative duties'),
          ],
        ]
      : []),
    ...(compliance.optionalTotalCount
      ? [
          [
            cell(localized('Freiwillige Maßnahmen', 'Voluntary measures'), XLSX_STYLE.key),
            `${compliance.optionalCompletedCount} ${localized('von', 'of')} ${compliance.optionalTotalCount}`,
            srcObligations(),
            localized(
              'Nicht Bestandteil des Pflicht-Fortschritts',
              'Excluded from mandatory compliance progress',
            ),
          ],
        ]
      : []),
    ...(systemRows.length
      ? [
          emptyRow(4),
          row(
            [localized('System und Projekt', 'System and project'), '', '', ''],
            XLSX_STYLE.section,
          ),
          row(
            [
              localized('Feld', 'Field'),
              localized('Wert', 'Value'),
              localized('Quelle', 'Source'),
              localized('Hinweis', 'Note'),
            ],
            XLSX_STYLE.header,
          ),
          ...systemRows.map(([label, value, note]) => [
            cell(label, XLSX_STYLE.key),
            value,
            srcSystem(),
            note,
          ]),
        ]
      : []),
  ];

  return sheetFromRows(XLSX, rows, {
    cols: [30, 56, 28, 60],
    freeze: { ySplit: rows.findIndex((values) => !values.some(Boolean)) + 1 },
  });
}

// Human-readable sheets: no question keys, no raw answer values, no
// obligation/control ids, no status tokens, no fingerprints, no JSON. The
// model keeps all of these for the evidence package, OSCAL and the JSON file.
function L(kind, token) {
  return aiActTokenLabel(kind, token, currentLang());
}

const sourceTitle = (source) => localizeLegalSource(source, '', currentLang()).title;

function articleRef(value) {
  return localizeAiActArticleRef(value, currentLang());
}

/** A dated package version ("2026.10.24.1") as the workbook date, other values unchanged. */
function contentPackDateText(version) {
  const raw = String(version ?? '').trim();
  const m = raw.match(/^((?:19|20)\d\d)\.(\d{2})\.(\d{2})(?:\.\d+)?$/);
  return m ? formatAiActDate(`${m[1]}-${m[2]}-${m[3]}`) : raw;
}

function formatAiActDate(value) {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const date = parseExportDate(raw);
  if (!date) return raw;
  try {
    return new Intl.DateTimeFormat(exportLocaleTag(), {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(date);
  } catch {
    return raw;
  }
}

/** Value cells start with a capital letter, like the labels of `L()`. */
function capitalFirst(value) {
  const text = String(value ?? '');
  return text ? text.charAt(0).toUpperCase() + text.slice(1) : text;
}

// A deadline label that is only a written-out date ("2. August 2026",
// "2 February 2025") is shown in the numeric date format of the workbook.
const LONG_DATE_LABEL = /^\d{1,2}\.?\s+\p{L}+\s+\d{4}$/u;

/**
 * One date format per workbook: deadline columns show numeric dates like
 * every other sheet. A label that is a date reads as the numeric date; a
 * status label ("Klassifikation erforderlich") stays text.
 */
function deadlineCell(label, isoDate) {
  const text = String(label ?? '').trim();
  const numeric = formatAiActDate(isoDate);
  if (numeric && numeric !== String(isoDate ?? '').trim() && (!text || LONG_DATE_LABEL.test(text)))
    return numeric;
  return capitalFirst(text || numeric);
}

/**
 * Source version as text: web pages carry a dated status token
 * ("last-updated-2026-08-03"), which reads "Stand 03.08.2026".
 */
function sourceVersionText(value) {
  const raw = String(value ?? '').trim();
  const match = /^[a-z][a-z0-9-]*-(\d{4}-\d{2}-\d{2})$/.exec(raw);
  if (!match) return raw;
  return `${localized('Stand', 'Status as of')} ${formatAiActDate(match[1])}`;
}

/** Deadline source ids as source titles ("AI Act, Article 113: ..."). */
function deadlineSourcesText(obligation) {
  const refs = Array.isArray(obligation?.deadlineSourceRefs)
    ? obligation.deadlineSourceRefs
    : Array.isArray(obligation?.deadlineInfo?.sourceRefs)
      ? obligation.deadlineInfo.sourceRefs
      : [];
  return [
    ...new Set(
      refs
        .map((ref) => String(ref || '').trim())
        .map((id) => sourceTitle({ id, ...getContentSource(id) }).trim())
        .filter(Boolean),
    ),
  ].join('; ');
}

function buildAiActUserInputsSheet(XLSX, model) {
  const headers = [
    localized('Nr.', 'No.'),
    localized('Abschnitt', 'Section'),
    localized('Frage', 'Question'),
    localized('Auswahl', 'Selected answer'),
    localized('Artikel', 'Article'),
    localized('Erläuterung der Auswahl', 'Explanation of the answer'),
  ];
  const dataRows = model.inputRows.map((item, idx) => [
    idx + 1,
    item.section,
    articleRef(item.question),
    item.answerLabel,
    articleRef(item.articleRefs),
    item.optionDescriptions,
  ]);
  const rows = [
    row(headers, XLSX_STYLE.header),
    ...dataRows.map((values) => row(values, XLSX_STYLE.wrap)),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [6, 24, 58, 46, 24, 64],
    freeze: { ySplit: 1 },
    autofilter: `A1:F${Math.max(rows.length, 1)}`,
  });
}

function buildAiActDecisionPathSheet(XLSX, model) {
  const headers = [
    localized('Nr.', 'No.'),
    localized('Prüfschritt', 'Assessment step'),
    localized('Abschnitt', 'Section'),
    localized('Frage', 'Question'),
    localized('Auswahl', 'Selected answer'),
    localized('Artikel', 'Article'),
  ];
  const dataRows = model.decisionRows.map((item) => [
    item.number,
    // A step without its own label falls back to the question key; the
    // section name is the readable alternative.
    item.stepLabel && item.stepLabel !== item.questionId ? item.stepLabel : item.section,
    item.section,
    articleRef(item.question),
    item.answerLabel,
    articleRef(item.articleRefs),
  ]);
  const rows = [
    row(headers, XLSX_STYLE.header),
    ...dataRows.map((values) => row(values, XLSX_STYLE.wrap)),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [6, 30, 24, 64, 52, 24],
    freeze: { ySplit: 1 },
    autofilter: `A1:F${Math.max(rows.length, 1)}`,
  });
}

/** Status of a deadline; a state in place of the date with what it leaves open. */
function deadlineStateText(obligation) {
  const { transition, scopeOpen } = obligation.deadlineInfo || {};
  const lang = currentLang();
  if (transition) return transitionStatement(lang, transition);
  if (scopeOpen)
    return `${SCOPE_OPEN_LABELS[lang === 'en' ? 'labelEn' : 'labelDe']}. ${scopeOpenNote(lang)}`;
  return capitalFirst(obligation.deadlineStatusLabel || '');
}

function buildAiActObligationsSheet(XLSX, model) {
  const headers = [
    localized('Pflicht', 'Obligation'),
    localized('Artikel', 'Article'),
    localized('Gilt für', 'Applies to'),
    localized('Frist nach geltendem Recht', 'Deadline under current law'),
    localized('Frist nach angenommener Änderung', 'Deadline under the adopted amendment'),
    localized('Stand der Frist', 'Deadline status'),
    localized('Quelle der Frist', 'Deadline source'),
    localized('Zusammenfassung', 'Summary'),
    localized('Fortschritt in Prozent', 'Progress in percent'),
    localized('Erledigt', 'Done'),
    localized('Gesamt', 'Total'),
    localized('Status', 'Status'),
  ];
  const statusCol = headers.length - 1;
  const dataRows = model.obligations.map((obligation) => [
    obligation.title || '',
    articleRef(obligation.article || ''),
    formatAiActList(obligation.appliesTo, ', '),
    deadlineCell(obligation.operativeDeadline, obligation.operativeDeadlineDate),
    deadlineCell(obligation.futureReadinessDeadline, obligation.futureDeadlineDate),
    deadlineStateText(obligation),
    deadlineSourcesText(obligation),
    obligation.summary || '',
    Number(obligation.pct || 0),
    Number((obligation.voluntaryOnly ? obligation.optionalCompletedCount : obligation.checkedCount) || 0),
    Number((obligation.voluntaryOnly ? obligation.optionalTotalCount : obligation.totalCount) || 0),
    obligation.voluntaryOnly ? voluntaryLabel() : doneLabel(obligation.isDone === true),
  ]);
  const rows = [
    row(headers, XLSX_STYLE.header),
    ...dataRows.map((values) => {
      const statusStyle =
        values[statusCol] === doneLabel(true)
          ? XLSX_STYLE.low
          : values[statusCol] === voluntaryLabel()
            ? XLSX_STYLE.wrap
            : XLSX_STYLE.open;
      return values.map((value, idx) =>
        cell(value, idx === statusCol ? statusStyle : XLSX_STYLE.wrap),
      );
    }),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [44, 22, 34, 26, 26, 30, 44, 70, 14, 12, 12, 18],
    freeze: { ySplit: 1 },
    autofilter: `A1:L${Math.max(rows.length, 1)}`,
  });
}

function buildAiActRequirementsSheet(XLSX, model) {
  const headers = [
    localized('Pflicht', 'Obligation'),
    localized('Artikel', 'Article'),
    localized('Abschnitt', 'Section'),
    localized('Anforderung oder Maßnahme', 'Requirement or action item'),
    localized('Status', 'Status'),
    localized('Abgehakt', 'Checked'),
    localized('Nachweis', 'Evidence'),
    localized('Notiz zum Nachweis', 'Evidence note'),
    localized('Nachweis vollständig', 'Evidence complete'),
    localized('Bestätigung', 'Confirmation'),
    localized('Erneute Prüfung nötig', 'Review needed'),
    localized('Prüfhinweise', 'Review notes'),
    localized('Rechtsebene', 'Legal layer'),
    localized('Bindungswirkung', 'Binding effect'),
    localized('Einordnung', 'Category'),
    localized('Zählt zum Pflichtfortschritt', 'Counts toward mandatory progress'),
    localized('Bestätigt am', 'Confirmed on'),
    localized('Bestätigt von', 'Confirmed by'),
  ];
  const statusCol = 4;
  const dataRows = model.requirementRows.map((item) => [
    item.obligationTitle,
    articleRef(item.article),
    item.sectionTitle,
    item.requirement,
    item.status,
    boolLabel(item.checked === true),
    item.evidenceLabel,
    item.evidenceNote,
    item.evidenceKey
      ? boolLabel(item.evidenceComplete === true)
      : localized('Kein Nachweisfeld', 'No evidence field'),
    L('attestationStatus', item.attestationStatus),
    boolLabel(item.attestationReviewRequired === true),
    aiActReviewReasonsLabel(item.attestationReviewReasons, currentLang()),
    L('legalLayer', item.legalLayer),
    L('bindingLevel', item.bindingLevel),
    L('completionLayer', completionLayerToken(item)),
    boolLabel(item.completionRequired === true),
    formatAiActDate(item.attestedAt),
    item.attestedActor,
  ]);
  const rows = [
    row(headers, XLSX_STYLE.header),
    ...dataRows.map((values, idx) => {
      const complete = model.requirementRows[idx]?.complete === true;
      return values.map((value, colIdx) =>
        cell(
          value,
          colIdx === statusCol ? (complete ? XLSX_STYLE.low : XLSX_STYLE.warning) : XLSX_STYLE.wrap,
        ),
      );
    }),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [42, 22, 34, 62, 16, 12, 34, 58, 16, 18, 16, 44, 22, 30, 30, 18, 16, 28],
    freeze: { ySplit: 1 },
    autofilter: `A1:R${Math.max(rows.length, 1)}`,
  });
}

function buildAiActSupersededHistorySheet(XLSX, model) {
  const headers = [
    localized('Pflicht', 'Obligation'),
    localized('Anforderung oder Maßnahme', 'Requirement or action item'),
    localized('Artikel', 'Article'),
    localized('Rechtsebene', 'Legal layer'),
    localized('Abgehakt', 'Checked'),
    localized('Damals vollständig', 'Complete at the time'),
    localized('Bestätigung', 'Confirmation'),
    localized('Erneute Prüfung nötig', 'Review needed'),
    localized('Prüfhinweise', 'Review notes'),
    localized('Bestätigt am', 'Confirmed on'),
    localized('Bestätigt von', 'Confirmed by'),
  ];
  const historyRows = Array.isArray(model.supersededRequirementRows)
    ? model.supersededRequirementRows
    : [];
  const note = localized(
    'Abgelöste Anforderungen aus früheren Rechtsständen. Sie zählen nicht zum heutigen Erfüllungsstand.',
    'Superseded requirements from earlier legal versions. They do not count toward today’s completion.',
  );
  const rows = [
    row([note, ...Array(headers.length - 1).fill('')], XLSX_STYLE.warning),
    row(headers, XLSX_STYLE.header),
    ...historyRows.map((item) =>
      [
        item.obligationTitle,
        item.requirement,
        articleRef(item.article),
        L('legalLayer', item.legalLayer),
        boolLabel(item.checked === true),
        boolLabel(item.complete === true),
        L('attestationStatus', item.attestationStatus),
        boolLabel(item.attestationReviewRequired === true),
        aiActReviewReasonsLabel(item.attestationReviewReasons, currentLang()),
        formatAiActDate(item.attestedAt),
        item.attestedActor,
      ].map((value) => cell(value, XLSX_STYLE.wrap)),
    ),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [36, 62, 22, 22, 12, 16, 18, 16, 48, 16, 28],
    freeze: { ySplit: 2 },
    autofilter: `A2:K${Math.max(rows.length, 2)}`,
  });
}

/**
 * Legal status of the EU AI Act content this assessment was checked against,
 * in words: status, binding effect, the relevant dates, review state and the
 * official sources. Fingerprints, approval ids and the raw source snapshot
 * stay in the evidence package.
 */
function buildAiActProvenanceSheet(XLSX, model) {
  const provenance = model.provenance || {};
  const legal = provenance.legalStatus || {};
  const assurance = provenance.contentAssurance || {};
  const classificationReview = provenance.classificationReview || {};
  const snapshot = provenance.sourceSnapshot || {};
  const lang = currentLang();
  const rows = [
    row(
      [localized('Rechtsstand der EU-KI-Verordnung', 'Legal status of the EU AI Act'), '', ''],
      XLSX_STYLE.title,
    ),
    row(
      [localized('Feld', 'Field'), localized('Wert', 'Value'), localized('Details', 'Details')],
      XLSX_STYLE.header,
    ),
    [localized('Rechtsstand zum', 'Legal status as of'), formatAiActDate(provenance.legalAsOf), ''],
    [localized('Rechtsstatus', 'Legal status'), L('legalStatus', legal.status), ''],
    [localized('Bindungswirkung', 'Binding effect'), L('bindingLevel', legal.bindingLevel), ''],
    [
      localized('Veröffentlicht im Amtsblatt am', 'Published in the Official Journal on'),
      formatAiActDate(legal.ojPublicationDate),
      '',
    ],
    [localized('In Kraft seit', 'In force since'), formatAiActDate(legal.entryIntoForce), ''],
    [localized('Anwendbar ab', 'Applicable from'), formatAiActDate(legal.applicableFrom), ''],
    [
      localized('Rechtsstand geprüft am', 'Legal status verified on'),
      formatAiActDate(legal.verifiedAt),
      '',
    ],
    [
      localized('Einstufung', 'Classification'),
      L('reviewStatus', classificationReview.status || 'confirmed'),
      classificationReview.reviewRequired
        ? [
            aiActReviewReasonsLabel(classificationReview.reasons, lang),
            summarizeAiActPdfClassificationReview(classificationReview, lang),
          ]
            .filter(Boolean)
            .join('. ')
        : '',
    ],
    [
      localized('Bewertet zum Stand', 'Assessed as of'),
      formatAiActDate(classificationReview.assessmentAsOf),
      '',
    ],
    [
      localized('Quellenprüfung', 'Source review'),
      L('reviewStatus', legal.reviewRequired ? 'review-required' : 'ready'),
      aiActReviewReasonsLabel(legal.reviewReasons, lang),
    ],
    // The package version reads as its date; the JSON export keeps the version.
    [
      localized('Stand der Inhalte', 'Content as of'),
      contentPackDateText(assurance.packVersion),
      '',
    ],
    [
      localized('Freigabe der Inhalte', 'Content approval'),
      L('approvalStatus', assurance.approvalStatus),
      '',
    ],
    emptyRow(3),
    row(
      [
        localized('Amtliche Quellen', 'Official sources'),
        localized('Fassung', 'Version'),
        localized('Veröffentlicht am', 'Published on'),
      ],
      XLSX_STYLE.header,
    ),
    ...(Array.isArray(snapshot.sources) ? snapshot.sources : []).map((source) => [
      cell(sourceTitle(source), XLSX_STYLE.wrap),
      cell(
        localizeLegalSource(source, sourceVersionText(source?.version), currentLang()).version,
        XLSX_STYLE.wrap,
      ),
      cell(formatAiActDate(source?.publicationDate), XLSX_STYLE.wrap),
    ]),
  ];
  return sheetFromRows(XLSX, rows, { cols: [44, 70, 60], freeze: { ySplit: 2 } });
}

/**
 * FRIA (Art. 27) sheet: the six captured Art. 27(1)(a-f) elements. Only
 * appended to the workbook when `model.friaReport.applicable ||
 * model.friaReport.hasContent` (see buildAiActWorkbook) - an empty FRIA (not
 * applicable, no content) never produces an empty sheet.
 */
function buildAiActFriaSheet(XLSX, model) {
  const fria = model.friaReport || { fields: [], stale: false, dsfaComplement: false };
  const headers = [
    localized('Element (Art. 27 Abs. 1)', 'Element (Art. 27(1))'),
    localized('Erfassung', 'Captured content'),
  ];
  const dataRows = fria.fields.map((field) => [
    `${field.article} ${tr(field.labelKey, field.fallback)}`,
    field.value || '',
  ]);
  const notes = [];
  if (fria.stale) {
    notes.push(
      localized(
        'Die aktuelle Klassifikation ergibt keine FRIA-Pflicht nach Art. 27. Die nachfolgenden Inhalte wurden unter einer früheren Klassifikation erfasst und bleiben zu Dokumentationszwecken erhalten.',
        'The current classification does not establish a FRIA duty under Art. 27. The content below was captured under a previous classification and is retained for documentation purposes.',
      ),
    );
  }
  // Only asserted when the FRIA is currently applicable - the Art. 27(4)
  // DPIA-reuse note presupposes an active FRIA duty, so claiming it
  // alongside the stale note above would be self-contradictory.
  if (fria.dsfaComplement && !fria.stale) {
    notes.push(
      localized(
        'Soweit die erforderliche DSFA FRIA-Elemente bereits abdeckt, kann diese FRIA auf die einschlägigen Abschnitte der DSFA verweisen oder relevante Teile daraus übernehmen (Art. 27 Abs. 4); überlappende Elemente sind nicht doppelt zu erfassen.',
        'Where the required DPIA already covers FRIA elements, this FRIA may cross-reference the relevant DPIA sections or include relevant parts of it (Art. 27(4)); overlapping elements need not be captured twice.',
      ),
    );
  }
  const dpia = fria.dataProtectionImpactAssessment || {};
  const dpiaRows = [];
  if (
    dpia.documentId ||
    dpia.title ||
    dpia.version ||
    dpia.uri ||
    (dpia.sectionReferences || []).length ||
    (dpia.gapMappings || []).length
  ) {
    dpiaRows.push(
      emptyRow(2),
      row(
        [localized('DSFA/DPIA-Verknüpfung (Art. 27 Abs. 4)', 'DPIA linkage (Art. 27(4))'), ''],
        XLSX_STYLE.section,
      ),
      [
        localized('Dokument', 'Document'),
        [dpia.documentId, dpia.title, dpia.version, dpia.uri].filter(Boolean).join(' · '),
      ],
      row(
        [localized('DSFA/DPIA-Abschnittsreferenzen', 'DPIA section references'), ''],
        XLSX_STYLE.header,
      ),
      ...(dpia.sectionReferences || []).map((reference) => [
        reference.id || reference.sectionId || '',
        [
          reference.sectionId,
          reference.title,
          reference.uri,
          (reference.friaFieldIds || []).join(', '),
          (reference.evidenceRefs || []).join(', '),
        ]
          .filter(Boolean)
          .join(' · '),
      ]),
      row([localized('Gap-Mapping', 'Gap mapping'), ''], XLSX_STYLE.header),
      ...(dpia.gapMappings || []).map((mapping) => [
        `${mapping.friaFieldId || ''}: ${mapping.status || ''}`,
        [
          (mapping.sectionReferenceIds || []).join(', '),
          mapping.gap,
          mapping.action,
          mapping.owner,
          mapping.dueDate,
          (mapping.evidenceRefs || []).join(', '),
        ]
          .filter(Boolean)
          .join(' · '),
      ]),
    );
  }
  const rows = [
    ...notes.map((note) => row([note, ''], XLSX_STYLE.warning)),
    row(headers, XLSX_STYLE.header),
    ...dataRows.map((values) => values.map((value) => cell(value, XLSX_STYLE.wrap))),
    ...dpiaRows.map((values) =>
      Array.isArray(values)
        ? values.map((value) =>
            value && typeof value === 'object' && 'v' in value && 's' in value
              ? value
              : cell(value, XLSX_STYLE.wrap),
          )
        : values,
    ),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [50, 90],
    freeze: { ySplit: notes.length + 1 },
    autofilter: `A${notes.length + 1}:B${Math.max(rows.length, notes.length + 1)}`,
  });
}

/**
 * DORA governance-evidence sheet: only
 * appended when `model.doraReport` is set (isDoraFinancialContext gate, see
 * buildAiActWorkbook) - descriptive governance-evidence mapping, never a
 * conformity/certification claim, so the disclaimer is always the first row.
 * Same derivation as the Step-5 panel (dora-evidence-panel.js) and the PDF
 * DORA section (export/pdf/report-aiact-v2.js) - one shared source of truth.
 */
function buildAiActDoraSheet(XLSX, model) {
  const lang = currentLang();
  const T = DORA_PANEL_I18N;
  const headers = [
    localized('Artikel', 'Article'),
    localized('Titel', 'Title'),
    localized('Status', 'Status'),
    localized('Nachweis-Note', 'Evidence note'),
    localized('Bausteine', 'Building blocks'),
  ];
  const dataRows = reportedDoraTopics(model.doraReport, getState('threats')).map((topic) => {
    const de = DORA_TOPIC_DE[topic.key];
    const title = (lang === 'de' && de?.title) || topic.titleFallback;
    const note = (lang === 'de' && de?.note) || topic.noteFallback;
    const statusLabel = pickDoraLang(T.status[topic.status], lang);
    const blocks = topic.evidence
      .map((ev) => (lang === 'de' && DORA_EVIDENCE_LABEL_DE[ev.id]) || ev.labelFallback)
      .join(' | ');
    return [topic.doraArticle, title, statusLabel, note, blocks];
  });
  const rows = [
    row([pickDoraLang(T.disclaimer, lang), '', '', '', ''], XLSX_STYLE.warning),
    row(headers, XLSX_STYLE.header),
    ...dataRows.map((values) => values.map((value) => cell(value, XLSX_STYLE.wrap))),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [14, 40, 14, 70, 60],
    freeze: { ySplit: 2 },
    autofilter: `A2:E${Math.max(rows.length, 2)}`,
  });
}

function buildAiActRawStateSheet(XLSX, model) {
  const headers = [localized('Datensatz', 'Dataset'), localized('Teil', 'Part'), 'JSON'];
  const rows = [
    row(headers, XLSX_STYLE.header),
    ...jsonChunks('project', model.project).map((values) => row(values, XLSX_STYLE.wrap)),
    ...jsonChunks('euAiAct', model.aiact).map((values) => row(values, XLSX_STYLE.wrap)),
    ...jsonChunks('compliance', model.compliance).map((values) => row(values, XLSX_STYLE.wrap)),
  ];
  return sheetFromRows(XLSX, rows, {
    cols: [22, 10, 120],
    freeze: { ySplit: 1 },
    autofilter: `A1:C${Math.max(rows.length, 1)}`,
  });
}

export function buildAiActWorkbook(XLSX, opts = {}) {
  // Pin the report language for the WHOLE workbook assembly (model + sheet tab
  // names), not just the model build, so a report-language export carries no
  // UI-language tab names either. Omitted `lang` -> UI language.
  const prevReportLang = _reportLang;
  _reportLang = resolveReportLang(opts.lang);
  try {
    const shareablePolicy = resolvePublicMeasureDisclosure(opts);
    const model = buildAiActExportModel(opts);
    // The raw JSON state is no part of the report workbook; the JSON
    // export and the evidence package carry it. Diagnostics may still ask for
    // it explicitly.
    const includeInternalSheets = !shareablePolicy && opts.includeInternalSheets === true;
    const wb = XLSX.utils.book_new();
    const lang = currentLang();
    const { sections = null } = opts;
    const measureReport = projectMeasureReportForDisclosure(
      buildModuleMeasureReport('euAiAct', {
        ...opts,
        asOf: opts.asOf ?? opts.now ?? model.createdAt,
      }),
      { public: shareablePolicy },
    );
    model.measureReport = measureReport;
    const present = [
      (model.inputRows.length || model.decisionRows.length) && 'path',
      (model.obligations.length || model.supersededRequirementRows.length) && 'obligations',
      (model.friaReport?.applicable || model.friaReport?.hasContent) && 'fria',
      reportedDoraTopics(model.doraReport, getState('threats')).length && 'dora',
      measureReport.items.length && 'measures',
      releaseRows(lang).length && 'release',
      'sources',
    ].filter(Boolean);
    const written = new Set(writtenSections('aiact', present, sections));
    /** Appends the sheet of a chosen chapter that has rows. */
    const append = (chapter, rows, id, build) =>
      written.has(chapter) &&
      rows.length &&
      XLSX.utils.book_append_sheet(wb, build(XLSX, model), exportSheetName(id, lang));

    XLSX.utils.book_append_sheet(
      wb,
      buildAiActOverviewSheet(XLSX, model, {
        included: chosenSectionsText('aiact', present, sections, lang),
        leftOut: (id) => Array.isArray(sections) && !sections.includes(id),
      }),
      exportSheetName('overview', lang),
    );
    append('path', model.inputRows, 'userInputs', buildAiActUserInputsSheet);
    append('path', model.decisionRows, 'decisionPath', buildAiActDecisionPathSheet);
    append('obligations', model.obligations, 'obligations', buildAiActObligationsSheet);
    append('obligations', model.requirementRows, 'requirements', buildAiActRequirementsSheet);
    append(
      'obligations',
      model.supersededRequirementRows,
      'supersededHistory',
      buildAiActSupersededHistorySheet,
    );
    append('sources', ['always'], 'provenance', buildAiActProvenanceSheet);
    if (written.has('measures'))
      appendModuleMeasureSheets(XLSX, wb, measureReport, {
        module: 'euAiAct',
        lang,
        measureSnapshot: opts.measureSnapshot,
        public: shareablePolicy,
      });
    append('fria', ['always'], 'fria', buildAiActFriaSheet);
    append('dora', ['always'], 'dora', buildAiActDoraSheet);
    if (includeInternalSheets) {
      XLSX.utils.book_append_sheet(
        wb,
        buildAiActRawStateSheet(XLSX, model),
        exportSheetName('rawState', currentLang()),
      );
    }
    finalizeReportWorkbook(wb, currentLang());
    return { workbook: wb, model };
  } finally {
    _reportLang = prevReportLang;
  }
}

/**
 * Model-only EU AI Act export data (no XLSX workbook). DOCX/PDF consumers
 * render the same model `buildAiActWorkbook` builds internally, without ever
 * constructing a throw-away workbook. Identical shape to the `.model` field
 * returned by `buildAiActWorkbook`.
 *
 * @param {Object} [opts] - Same options accepted by `buildAiActWorkbook`
 *   (e.g. `now`, `aiact`, `complianceView`, `project`, `measureItems`,
 *   `measureSnapshot`). Measure options affect the workbook register only;
 *   this model-only function remains focused on the EU AI Act assessment.
 * @param {'de'|'en'} [opts.lang] - Report language for every localized model
 *   field (risk-class/entity labels, obligation titles, decision-path step
 *   labels, question/answer text). Omitted -> follows the live UI language.
 * @returns {Object} The EU AI Act export model.
 */
export function buildAiActModel(opts = {}) {
  return buildAiActExportModel(opts);
}
