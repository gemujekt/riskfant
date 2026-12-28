/**
 * @file export/pdf/v3/aiact.js
 * EU AI Act report.
 *
 * Structure: cover page with the classification
 * as key statement, key figures and obligation groups; contents with reading
 * guide; chapter 1 summary, 2 scope, method and limitations with legal status,
 * 3 classification and decision path, 4 obligation check per group; fundamental
 * rights impact assessment, DORA evidence in the financial context, measures;
 * annexes on legal sources, document information and integrity, legal notice,
 * approval and statement. presentSections() names the chapters with content,
 * the choice of the user (`options.sections`) can leave some of them out.
 *
 * Data model: buildAiActV2Model (imported, not copied); captured text (system
 * description, evidence notes, FRIA details) is printed unchanged and in full.
 * All building blocks come from shared.js, measures.js, layout.js and forms.js.
 *
 * Comments on the classification questions: neither the application state nor
 * src/ui-v2 carries them in a public source, so the comment line is omitted
 * (no reading from browser storage).
 * @module export/pdf/v3/aiact
 */

import { verificationCode, contentVersionLabel } from '../../provenance-labels.js';
import { exportEmptyValue } from '../../export-text-rules.js';
import { legalSourceVersionLabel } from '../../legal-source-text.js';
import { tFor } from '../../../core/i18n.js';
import { getState } from '../../../core/state.js';
import { START_DATE_OPEN_STATUS } from '../../../data/eu-ai-act/annex-iii-exception-start.js';
import { FRIA_OBLIGATION_ID } from '../../../data/eu-ai-act/fria.js';
import { resolveFriaStart } from '../../../data/eu-ai-act/high-risk-start.js';
import { SCOPE_OPEN_STATUS, scopeOpenNote } from '../../../data/eu-ai-act/section-b-scope.js';
import { DESIGN_CHANGE_STATUS, transitionNotes } from '../../../data/eu-ai-act/transition-rule.js';
import {
  DORA_PANEL_I18N,
  DORA_TOPIC_DE,
  DORA_EVIDENCE_LABEL_DE,
  pickDoraLang,
  reportedDoraTopics,
} from '../../../data/crosswalk/aiact-dora.js';
import {
  buildFilename,
  safeToast,
  flushExportState,
  resolveExportAssessmentId,
} from '../../utils.js';
import {
  pdfFailureMessage,
  pdfGlyphReplacementNotice,
  pdfReadyMessage,
} from '../pdf-toast-messages.js';
import {
  tPdf,
  setPdfLangCtx,
  getSystemData,
  buildReportConfig,
  getLogoSvg,
  svgToPng,
  readVersionLabel,
  readReportRevision,
  loadJsPdf,
  aiActReportModuleName,
  pdfNow,
} from '../report-shared.js';
import { createReportDoc, applyOutlineTree } from './layout.js';
import {
  MUTED,
  TAG_STYLES,
  sanitizePdfText,
  setFont,
  makeDict,
  makeDictChain,
  newPage,
  sectionStart,
  applyReportMetadata,
  downloadPdfDocument,
  drawRunningChrome,
  finishV2Document,
  drawCoverFooterLine,
  confidentialityLabel,
  docInfoIdentifierRows,
  docInfoGlyphRow,
  fmtLongDateTime,
  pdfDay,
  drawCoverFrame,
  fitsCoverMargin,
  coverTagsBlock,
  coverTextBlock,
  coverKpiBlock,
  coverRowsBlock,
  coverLinkListBlock,
  createReportNav,
  chapterTop,
  navChapterHead,
  navSubHead,
  navOutlineTree,
  drawTocPage,
  drawParagraph,
  drawBullets,
  drawMinorHead,
  drawDecisionList,
  drawLinkRun,
  drawBlockTable,
  drawKvTable,
  drawTag,
  v2TagWidth,
  v2Wrap,
  cellText,
  cellTag,
  cellPage,
  certificationNames,
  drawDocInfoBody,
  drawLegalBody,
  drawApprovalBody,
} from './shared.js';
import { isArt63ExceptionFullyDocumented } from '../../../data/eu-ai-act/classification-context.js';
import {
  buildAiActV2Model,
  highRiskBody,
  obligationStartDate,
} from '../report-aiact-v2.js';
import { releaseRows } from '../../release-summary.js';
import { countPdfTextReplacements } from '../pdf-text-safety.js';
import { assertPdfExportSize } from '../pdf-size-policy.js';
import { drawMeasureRegisterBody, measureTraceRows } from './measures.js';
import {
  formatAiActPdfContentApproval,
  formatAiActPdfEvidenceNote,
  formatAiActPdfPublicStatus,
  formatAiActPdfPublicStatusList,
  isAiActPdfRevalidationRequired,
  summarizeAiActPdfClassificationReview,
} from '../report-aiact-public-details.js';
import { localizeArticleRef, localizeLegalSource, localizeArtifactTitle } from './lexicon.js';
import { sectionLabel } from '../../report-sections.js';
import { annexStartDates, localizeAiActArticleRef } from '../../xlsx/eu-ai-act-labels.js';
import { openFactLabels } from '../../xlsx/eu-ai-act-workbook.js';
import { chapterPlan, joinList, readingGuide } from './chapters.js';

/** Template version of this report (document information). */
export const AIACT_REPORT_V3_TEMPLATE_VERSION = '3.2.0';

const L = makeDict('pdf.v3');
const LA = makeDict('pdf.v3.aiact');
const T = makeDictChain('pdf.v3.ai', 'pdf.v3.cm', 'v2.berichte.aiact');
const TA = (key, locale) => T(key, locale).split('|');

const ML = 18;
const CW = 174;
const XR = ML + CW;
const BOTTOM = 273;

/** Tag style per risk class (descriptive, always with text). */
const CLASS_TAG = {
  prohibited: TAG_STYLES.bad,
  high: TAG_STYLES.warn,
  limited: TAG_STYLES.neutral,
  gpaiModelSystemicRisk: TAG_STYLES.neutral,
  gpaiModel: TAG_STYLES.neutral,
  minimal: TAG_STYLES.ok,
};
/** Results of the classification that are no risk class. */
const RESULTS_WITHOUT_CLASS = new Set([
  'outOfScope',
  'excluded',
  'authorisedRepresentative',
  'manufacturerOnly',
  'gpaiModel',
  'gpaiModelSystemicRisk',
]);
const STATUS_TAG = {
  done: TAG_STYLES.ok,
  open: TAG_STYLES.warn,
  voluntary: TAG_STYLES.neutral,
  recheck: TAG_STYLES.bad,
};
const DORA_TAG = { covered: TAG_STYLES.ok, partial: TAG_STYLES.warn, gap: TAG_STYLES.neutral };

/** Jump target of each chapter and annex. */
const CHAPTER_KEYS = {
  summary: 'ch-summary',
  scope: 'ch-scope',
  path: 'ch-path',
  obligations: 'ch-obligations',
  fria: 'ch-fria',
  dora: 'ch-dora',
  measures: 'ch-measures',
  sources: 'app-sources',
  docInfo: 'app-docinfo',
  approval: 'app-approval',
};

/** Runtime context of an export (set only while drawing); `plan`: the chapters it writes. */
let R = null;

// ============================================================================
// DATA
// ============================================================================

const clean = (value) => {
  const s = String(value ?? '').trim();
  return s === '-' || s === '–' ? '' : s;
};

/** Identifier of an evidence item from the note ("... DEMO-AI50-X (…): ..."), otherwise ''. */
function evidenceIdOf(note) {
  const m = /\b([A-Z][A-Z0-9]*(?:-[A-Z0-9]+){2,})\b/.exec(String(note || ''));
  return m ? m[1] : '';
}

/**
 * Key of the sentence that explains the result. It never rules out an obligation the report lists.
 * @param {{ riskClass: string, groups: string[], exception: boolean }} facts ids of the obligation
 *   groups; `exception`: the exception of Art. 6(3) is documented
 */
export function resultBodyKey({ riskClass, groups, exception }) {
  if (riskClass === 'minimal') {
    if (!groups.length) return 'verdictBodyNoGroups';
    if (exception) return 'verdictBodyArt63Exception';
    return groups.every((id) => id === 'aiLiteracy') ? 'verdictBodyMinimal' : 'verdictBodyMinimalGroups';
  }
  if (riskClass === 'limited' && exception) return 'verdictBodyLimitedArt63Exception';
  return (
    {
      prohibited: 'verdictBodyProhibited',
      limited: 'verdictBodyLimited',
      gpaiModel: 'verdictBodyGpaiModel',
      gpaiModelSystemicRisk: 'verdictBodyGpaiModelSystemicRisk',
      outOfScope: 'verdictBodyOutOfScope',
      excluded: 'verdictBodyOutOfScope',
    }[riskClass] || 'verdictBodyGeneric'
  );
}

/** Who confirmed a requirement as met, and when; '' without a named person. */
function confirmedText(attestation, locale) {
  const actor = String(attestation?.actor || '').trim();
  if (!actor) return '';
  const date = attestation.attestedAt ? pdfDay(attestation.attestedAt, locale) : '';
  return sanitizePdfText(
    date ? T('confirmedOn', locale, actor, date) : T('confirmedBy', locale, actor),
  );
}

/**
 * Projection of the model for the report: texts in the report language,
 * legal references via the mapping table, notes in full.
 */
function buildData(model, locale) {
  const base = model.base;
  const prv = model.provenance || {};
  const sys = getSystemData();
  const art = (value) => sanitizePdfText(localizeArticleRef(value, locale));
  const iso = (value) => (value ? pdfDay(value, locale) : '');
  const classified = !!(base.riskClass || String(base.riskClassRaw || '').trim());
  // '' while the role is not asked for, for example outside the scope of the regulation.
  const role = base.entityRoleLabels?.length
    ? joinList(base.entityRoleLabels, T('and', locale))
    : base.entityTypeRaw
      ? clean(base.entityTypeLabel)
      : '';
  const groups = (base.obligations || []).map((o) => o.id);
  const answers = base.aiact?.answers ?? base.aiact?.flowchart?.answers;
  const exception = isArt63ExceptionFullyDocumented(answers?.HR5);
  const bodyKey = resultBodyKey({ riskClass: base.riskClass, groups, exception });
  const classBody = !classified
    ? LA('verdictUnclassifiedBody', locale)
    : base.riskClass === 'high'
      ? highRiskBody(locale, role || exportEmptyValue(locale), prv.legalAsOf)
      : LA(bodyKey, locale, role || exportEmptyValue(locale));
  const items = [];
  const obligations = (base.obligations || []).map((o, gi) => {
    const { transition, scopeOpen } = o.deadlineInfo || {};
    const its = (o.items || []).map((it, ii) => {
      const note = String(formatAiActPdfEvidenceNote(it, locale) || '').trim();
      const recheck = isAiActPdfRevalidationRequired(it);
      const status = recheck
        ? 'recheck'
        : it.completionRequired === false
          ? 'voluntary'
          : it.complete === true
            ? 'done'
            : 'open';
      const entry = {
        key: String(it.key || `${o.id}-${ii}`),
        num: `${gi + 1}.${ii + 1}`,
        text: sanitizePdfText(it.text || it.requirement || ''),
        article: art(it.article),
        status,
        complete: it.complete === true,
        layer: it.completionLayer,
        from: it.designChangeOnly
          ? T('transitionItem', locale)
          : it.scopeOpen
            ? T('scopeOpenItem', locale)
            : iso(it.provisionApplicableFrom),
        note,
        confirmed: confirmedText(it.attestation, locale),
        evId: evidenceIdOf(note),
        group: o.id,
      };
      items.push(entry);
      return entry;
    });
    return {
      id: o.id,
      num: String(gi + 1),
      title: sanitizePdfText(o.title),
      article: art(o.article),
      start: obligationStartDate(o),
      from: iso(obligationStartDate(o)),
      annexDates: annexStartDates(o.deadlineInfo).map((baseline) => iso(baseline.date)),
      transition,
      scopeOpen,
      startOpen: [START_DATE_OPEN_STATUS, DESIGN_CHANGE_STATUS, SCOPE_OPEN_STATUS].includes(
        o.deadlineStatus,
      ),
      voluntaryOnly: its.length > 0 && its.every((it) => it.status === 'voluntary'),
      opDeadline: sanitizePdfText(o.operativeDeadline || o.deadline || ''),
      futureDeadline: sanitizePdfText(o.futureReadinessDeadline || ''),
      statusLabel: sanitizePdfText(o.deadlineStatusLabel || ''),
      summary: sanitizePdfText(o.summary || ''),
      op: [o.operativeCheckedCount || 0, o.operativeTotalCount || 0],
      fut: [o.futureReadinessCheckedCount || 0, o.futureReadinessTotalCount || 0],
      items: its,
    };
  });
  const fria = model.fria || { applicability: {}, section: { fields: [] } };
  const friaFilled = (fria.section.fields || []).filter((f) => String(f.value || '').trim()).length;
  const friaState = fria.applicability.applicable
    ? fria.section.hasContent
      ? friaFilled === fria.section.fields.length
        ? 'documented'
        : 'partial'
      : 'missing'
    : fria.applicability.pending
      ? 'pending'
      : fria.section.hasContent
        ? 'stale'
        : null;
  const friaFields = (fria.section.fields || []).map((f) => {
    const label = tPdf(f.labelKey);
    return {
      letter: f.letter,
      label: sanitizePdfText(label && label !== f.labelKey ? label : f.fallback),
      article: sanitizePdfText(localizeAiActArticleRef(f.article, locale)),
      value: String(f.value || '').trim(),
    };
  });
  const measureItems = Array.isArray(model.measures?.items) ? model.measures.items : [];
  const groupsByMeasure = new Map(
    measureItems.map((m) => [
      String(m.id),
      (model.obligationsByMeasure[m.id] || []).filter((id) => obligations.some((o) => o.id === id)),
    ]),
  );
  const sources = (prv.sourceSnapshot?.sources || []).map((s) => {
    const loc = localizeLegalSource(s, legalSourceVersionLabel(s.version, locale), locale);
    return {
      id: loc.id,
      title: sanitizePdfText(loc.title),
      authority: sanitizePdfText(loc.authority),
      version: sanitizePdfText(loc.version),
      published: iso(s.publicationDate || s.decisionDate),
      checked: iso(s.verification?.verifiedAt || s.verifiedAt),
      url: /^https:\/\//.test(String(s.url || '')) ? s.url : '',
      checksum: String(s.sha256 || '').replace(/^sha256:/, ''),
      artifacts: (s.artifacts || [])
        .filter((a) => /^https:\/\//.test(String(a.artifactUrl || '')))
        .map((a) => ({
          title: sanitizePdfText(localizeArtifactTitle(a.title || a.id, locale)),
          url: a.artifactUrl,
          checksum: String(a.sha256 || '').replace(/^sha256:/, ''),
        })),
    };
  });
  const path = (base.decisionRows || []).map((r) => {
    // If the step name is missing (the model returns the identifier), it is omitted.
    const step = r.stepLabel && r.stepLabel !== r.questionId ? art(r.stepLabel) : '';
    return {
      num: String(r.number || ''),
      question: sanitizePdfText(r.question),
      answer: sanitizePdfText(r.answerLabel || r.rawAnswer || ''),
      ref: [step, art(r.articleRefs)].filter(Boolean).join(', '),
      comment: '',
    };
  });
  const open = openFactLabels(base).map(art);
  const openNote = open.length ? T('openFactsNote', locale, open.join(', ')) : '';
  const doraTopics = model.dora?.financial
    ? reportedDoraTopics(model.dora.report, getState('threats'))
    : [];
  const project = getState('project') || {};
  const friaStart = resolveFriaStart(prv.legalAsOf || undefined, base.aiact);
  const nd = model.nextDeadline;
  const ndGroup = nd ? obligations.find((o) => o.id === nd.id) : null;
  const prvStatus = [prv.legalStatus?.status, prv.legalStatus?.operativeLayer].filter(Boolean);
  const aiActSource = sources.find((s) => s.id === 'eu-ai-act-2024-1689');
  return {
    model,
    sys: {
      name: sanitizePdfText(clean(sys.name)),
      owner: sanitizePdfText(clean(sys.owner)),
      types: (sys.systemTypes || []).join(', '),
      phase: clean(sys.deploymentPhase),
      users: clean(sys.userGroup),
      desc: String(sys.description || ''),
      appId: clean(sys.appId),
      grc: clean(sys.grcRefId),
      certs: certificationNames(project, locale),
    },
    classified,
    begun: classified || path.length > 0,
    riskClass: base.riskClass,
    riskClassLabel: sanitizePdfText(base.riskClassLabel || base.riskClassRaw || ''),
    role: sanitizePdfText(role),
    highRisk: !!base.highRisk,
    classBody: sanitizePdfText(classBody),
    classStatus: sanitizePdfText(
      formatAiActPdfPublicStatus(prv.classificationReview?.status || 'confirmed', locale),
    ),
    openCount: open.length,
    openNote,
    reviewSummary: [
      openNote && !prv.classificationReview?.reviewRequired
        ? ''
        : sanitizePdfText(
            summarizeAiActPdfClassificationReview(
              {
                reasons: prv.classificationReview?.reasons,
                migrationDefaultQuestionIds: prv.classificationReview?.migrationDefaultQuestionIds,
              },
              locale,
            ),
          ),
      openNote,
    ]
      .filter(Boolean)
      .join(' '),
    highRiskBasis: (base.highRiskBasis || []).map(art),
    statusNotes: (base.statusNotes || []).map((n) => sanitizePdfText(n)),
    obligations,
    items,
    nowDone: base.compliance?.checkedCount || 0,
    nowTotal: base.compliance?.totalCount || 0,
    futDone: base.compliance?.futureReadinessCheckedCount || 0,
    futTotal: base.compliance?.futureReadinessTotalCount || 0,
    optDone: base.compliance?.optionalCompletedCount || 0,
    optTotal: base.compliance?.optionalTotalCount || 0,
    nextDeadline: nd
      ? {
          date: iso(nd.deadlineDate),
          past: !!nd.isPast,
          title: sanitizePdfText(nd.title),
          article: art(nd.article),
          id: nd.id,
          fut: ndGroup ? ndGroup.fut : [0, 0],
          annexDates: ndGroup ? ndGroup.annexDates : [],
        }
      : null,
    path,
    fria: {
      state: friaState,
      hasContent: !!fria.section.hasContent,
      from: iso(friaStart.date),
      applies: friaStart.applies,
      transition: friaStart.designChangeOnly,
      filled: friaFilled,
      fields: friaFields,
      dsfaComplement: !!fria.section.dsfaComplement,
      dpia: fria.section.dataProtectionImpactAssessment || {},
    },
    dora: doraTopics,
    measures: model.measures || null,
    groupsByMeasure,
    sources,
    findings: (prv.sourceSnapshot?.releaseGate?.findings || []).length,
    legal: {
      basis: LA('metaLegalBasisValue', locale),
      version: aiActSource?.version || '',
      status: sanitizePdfText(formatAiActPdfPublicStatusList(prvStatus, locale)),
      inForce: iso(prv.legalStatus?.entryIntoForce),
      verified: iso(prv.legalStatus?.verifiedAt),
      asOf: iso(prv.legalAsOf) || sanitizePdfText(prv.legalAsOf || ''),
      calendar: prv.calendarCheckedAt ? iso(prv.calendarCheckedAt) : '',
      pack: prv.contentAssurance?.packVersion
        ? sanitizePdfText(contentVersionLabel(prv.contentAssurance.packVersion, locale))
        : '',
      approval: sanitizePdfText(formatAiActPdfContentApproval(prv, locale)),
      fingerprint: verificationCode(prv.fingerprint) || '',
      assessAsOf: [
        iso(prv.classificationReview?.assessmentAsOf),
        iso(prv.classificationReview?.currentLegalAsOf),
      ]
        .filter(Boolean)
        .join(', '),
    },
  };
}

// ============================================================================
// TEXT LOGIC
// ============================================================================

/** Wording of the later requirements; names the open start when a group has no fixed start date. */
const laterKey = (D, key) => (D.obligations.some((o) => o.startOpen) ? `${key}OrOpen` : key);

function groupOpen(o) {
  return o.items.filter((i) => i.status === 'open' || i.status === 'recheck').length;
}

function friaTag(D, locale) {
  return (
    {
      documented: { label: T('chipFriaDocumented', locale), style: TAG_STYLES.ok },
      partial: { label: T('chipFriaPartial', locale), style: TAG_STYLES.warn },
      missing: D.fria.transition
        ? { label: T('chipFriaPending', locale), style: TAG_STYLES.neutral }
        : D.fria.applies
          ? { label: T('chipFriaRequired', locale), style: TAG_STYLES.warn }
          : {
              label: T('chipFriaRequiredLater', locale, D.fria.from),
              style: TAG_STYLES.neutral,
            },
      pending: { label: T('chipFriaPending', locale), style: TAG_STYLES.warn },
      stale: { label: T('chipFriaStale', locale), style: TAG_STYLES.neutral },
    }[D.fria.state] || null
  );
}

const friaPartialText = (D, locale) =>
  D.fria.transition
    ? tPdf('fria.transition')
    : T(
        D.fria.applies ? 'friaPartial' : 'friaPartialLater',
        locale,
        D.fria.from,
        D.fria.filled,
        D.fria.fields.length,
      );

/**
 * Sentences of the key statement: role, risk class and the obligation groups by the day they apply
 * from. `counted`: several groups are counted instead of named, open answers mentioned instead of listed.
 * @returns {{ result: string[], groups: string[], review: string[] }} `review`: groups whose start
 *   depends on a legal question, with the notes on it
 */
function keySentences(D, locale, { counted = false } = {}) {
  if (!D.classified) {
    const key = D.obligations.length ? 'keyUnclassifiedSome' : 'keyUnclassified';
    return { result: [T(key, locale)], groups: [], review: [] };
  }
  const result = RESULTS_WITHOUT_CLASS.has(D.riskClass);
  const none = D.obligations.length ? '' : 'None';
  // Without a role the sentence names the result alone.
  const sentence = D.role
    ? T(`${result ? 'keyResult' : 'keySentence'}${none}`, locale, D.role, D.riskClassLabel)
    : T(`keyAlone${none}`, locale, D.riskClassLabel);
  /** One group by its name; several with their number and, unless counted, their names. */
  const about = (key, titles, ...args) =>
    titles.length === 1
      ? T(`${key}One`, locale, ...args, titles[0])
      : counted
        ? T(`${key}Count`, locale, ...args, titles.length)
        : T(key, locale, ...args, titles.length, joinList(titles, T('and', locale)));
  const now = [];
  const undated = [];
  const voluntary = [];
  const bothAnnexes = [];
  const later = new Map();
  const transition = D.obligations.filter((o) => o.transition);
  const scopeOpen = D.obligations.filter((o) => o.scopeOpen);
  for (const o of D.obligations) {
    if (o.transition || o.scopeOpen) continue;
    if (o.voluntaryOnly) voluntary.push(o.title);
    else if (o.op[1] || (!o.fut[1] && o.from)) now.push(o.title);
    else if (o.annexDates?.length) bothAnnexes.push(o);
    else if (!o.from) undated.push(o.title);
    else {
      const day = o.start || o.from;
      later.set(day, { from: o.from, titles: [...(later.get(day)?.titles || []), o.title] });
    }
  }
  const titlesOf = (list) => list.map((o) => o.title);
  const openNote = D.openNote && counted ? T('openFactsCount', locale) : D.openNote;
  return {
    // An open fact makes a risk class provisional; the note names what is missing.
    result: [
      D.openNote && D.role && !result
        ? T('keySentenceOpen', locale, D.role, D.riskClassLabel)
        : sentence,
      openNote,
    ].filter(Boolean),
    groups: [
      now.length && about('keyNow', now),
      ...[...later.keys()]
        .sort()
        .map((day) => about('keyLater', later.get(day).titles, later.get(day).from)),
      undated.length && about('keyUndated', undated),
      voluntary.length && about('keyVoluntary', voluntary),
    ].filter(Boolean),
    review: [
      ...(bothAnnexes.length
        ? [
            about('keyBothAnnexes', titlesOf(bothAnnexes), ...bothAnnexes[0].annexDates),
            T('keyBothAnnexesReview', locale),
          ]
        : []),
      ...(transition.length
        ? [
            about(
              'keyTransition',
              titlesOf(transition),
              pdfDay(transition[0].transition.startDate, locale),
            ),
            transitionNotes(locale, transition[0].transition),
          ]
        : []),
      ...(scopeOpen.length
        ? [about('keyScopeOpen', titlesOf(scopeOpen)), scopeOpenNote(locale)]
        : []),
    ],
  };
}

const joined = ({ result, groups, review }) => [...result, ...groups, ...review].join(' ');

/** The key statement in full, as the summary and the cover state it. */
export const keySentence = (D, locale) => joined(keySentences(D, locale));

/**
 * The key statement of the cover, the fullest version first: with the names of the groups, with their
 * number, and the result with what needs legal review. Each consists of complete sentences.
 */
function coverSentences(D, locale) {
  const counted = keySentences(D, locale, { counted: true });
  return [keySentence(D, locale), joined(counted), joined({ ...counted, groups: [] })];
}

/** Open points and pending decisions with a reference. */
function decisions(D, locale) {
  const out = [];
  if (!D.begun) return out;
  const chRef = (key) => ({ ref: R.plan.ref(key), refKey: CHAPTER_KEYS[key] });
  if (!D.classified) {
    // Obligations that hold for every risk class are known before the classification is complete.
    const known = joinList(
      D.obligations.map((o) => o.title),
      T('and', locale),
    );
    out.push({
      title: T('decClassT', locale),
      body: known ? T('decClassSomeB', locale, known) : T('decClassB', locale),
      ...chRef('path'),
    });
    return out;
  }
  if (D.openNote)
    out.push({ title: T('decOpenFactsT', locale), body: D.openNote, ...chRef('path') });
  const openNow = D.nowTotal - D.nowDone;
  if (D.nowTotal) {
    if (openNow > 0) {
      const groups = D.obligations.filter((o) => o.op[0] < o.op[1]).map((o) => o.title);
      out.push({
        title: T('decOpenNowT', locale),
        body: T('decOpenNowB', locale, openNow, D.nowTotal, joinList(groups, T('and', locale))),
        ...chRef('obligations'),
      });
    } else {
      out.push({
        title: T('decDoneNowT', locale),
        body: T('decDoneNowB', locale, D.nowTotal),
        ...chRef('obligations'),
      });
    }
  }
  const nd = D.nextDeadline;
  if (nd && !nd.past && nd.date) {
    out.push({
      title: T('decDeadlineT', locale, nd.date),
      body: nd.annexDates.length
        ? `${T('keyBothAnnexesOne', locale, ...nd.annexDates, nd.title)} ${T('keyBothAnnexesReview', locale)}`
        : T('decDeadlineB', locale, nd.date, nd.title, nd.article, nd.fut[0], nd.fut[1]),
      ...chRef('obligations'),
      ...(D.obligations.some((o) => o.id === nd.id) && { refKey: `og:${nd.id}` }),
    });
  }
  const futOpen = D.futTotal - D.futDone;
  if (futOpen > 0) {
    out.push({
      title: T(laterKey(D, 'decFutureOpenT'), locale),
      body: T(laterKey(D, 'decFutureOpenB'), locale, futOpen, D.futTotal),
      ...chRef('obligations'),
    });
  }
  const demoEv = D.items.filter((i) => /^DEMO-/.test(i.evId)).length;
  if (demoEv) {
    out.push({
      title: T('decEvidenceT', locale),
      body: T('decEvidenceB', locale, demoEv),
      ...chRef('obligations'),
    });
  }
  // Only next to other notes, and named by the numbers of the chapter on obligations.
  const noNote =
    R.plan.has('obligations') && D.items.some((i) => i.note)
      ? D.items.filter((i) => i.complete && !i.note)
      : [];
  if (noNote.length) {
    out.push({
      title: T('decNoNoteT', locale),
      body: T('decNoNoteB', locale, noNote.length, noNote.map((i) => i.num).join(', ')),
      ...chRef('obligations'),
    });
  }
  const rc = D.items.filter((i) => i.status === 'recheck').length;
  if (rc) {
    out.push({
      title: T('decRecheckT', locale),
      body: T('decRecheckB', locale, rc),
      ...chRef('obligations'),
    });
  }
  if (['missing', 'partial', 'pending'].includes(D.fria.state)) {
    const pending = D.fria.state === 'pending';
    // How much is documented belongs to the chapter that shows it.
    const partial = D.fria.state === 'partial' && R.plan.has('fria');
    const missing = D.fria.applies ? 'decFriaMissingB' : 'decFriaMissingLaterB';
    out.push({
      title: T('decFriaT', locale),
      body: partial
        ? friaPartialText(D, locale)
        : pending
          ? T('decFriaPendingB', locale)
          : D.fria.transition
            ? tPdf('fria.transition')
            : T(missing, locale, D.fria.from),
      ...chRef(partial ? 'fria' : pending ? 'path' : 'obligations'),
    });
  }
  const [release] = R.plan.has('release') ? releaseRows(locale) : [];
  if (release) out.push({ title: release[0], body: release[1], ...chRef('approval') });
  return out;
}

// ============================================================================
// COVER PAGE
// ============================================================================

function drawCover(doc, D, logoImage) {
  const { locale } = R;
  const tags = [];
  tags.push(
    D.classified
      ? { label: D.riskClassLabel, style: CLASS_TAG[D.riskClass] || TAG_STYLES.neutral }
      : { label: T('chipUnclassified', locale), style: TAG_STYLES.warn },
  );
  if (D.classified && D.openCount)
    tags.push({ label: T('chipProvisional', locale, D.openCount), style: TAG_STYLES.warn });
  if (D.classified && D.role)
    tags.push({ label: T('chipRole', locale, D.role), style: TAG_STYLES.neutral });
  // A state of the entries belongs to the chapter that shows them.
  const ft = !D.fria.hasContent || R.plan.has('fria') ? friaTag(D, locale) : null;
  if (ft) tags.push(ft);
  const blocks = [
    coverTagsBlock(doc, L('coverStatus', locale), tags, R.config),
    coverTextBlock(doc, T('coverKey', locale), coverSentences(D, locale), { maxLines: 8 }),
  ];
  const nd = D.nextDeadline;
  const kpis =
    D.classified && (R.plan.has('summary') || R.plan.has('obligations'))
      ? [
          D.nowTotal && {
            value: T('kpiOf', locale, D.nowDone, D.nowTotal),
            label: T('kpiNow', locale),
            qual: T('kpiNowQual', locale, Math.round((D.nowDone / D.nowTotal) * 100)),
            hot: D.nowTotal > D.nowDone,
          },
          D.futTotal && {
            value: T('kpiOf', locale, D.futDone, D.futTotal),
            label: T(laterKey(D, 'kpiFuture'), locale),
            qual: T(laterKey(D, 'kpiFutureQual'), locale),
          },
          nd?.date && {
            value: nd.date,
            label: T(nd.past ? 'kpiDeadlinePast' : 'kpiDeadline', locale),
            qual: nd.title,
          },
        ].filter(Boolean)
      : [];
  if (kpis.length) blocks.push(coverKpiBlock(doc, L('coverKpis', locale), kpis));
  const idInMargin = fitsCoverMargin(doc, R.assessmentId);
  blocks.push(
    coverRowsBlock(doc, L('coverDocument', locale), [
      ...(idInMargin ? [] : [[L('metaAssessmentId', locale), R.assessmentId]]),
      [L('metaClassification', locale), R.classification],
      [L('metaSystemId', locale), D.sys.appId],
      [L('metaGrcRef', locale), D.sys.grc],
      [T('dcType', locale), D.sys.types],
      [T('dcPhase', locale), [D.sys.phase, D.sys.users].filter(Boolean).join(', ')],
      [T('dcBasis', locale), D.legal.basis],
      // "Rechtsstand" names the day the legal status was last checked; the evaluation cut-off of
      // the report (the export day) is a different date and carries its own label.
      D.legal.verified
        ? [T('dcLegalAsOf', locale), D.legal.verified]
        : [T('lsAsOf', locale), D.legal.asOf],
      ...(R.plan.has('release') ? releaseRows(locale) : []),
    ]),
  );
  if (R.plan.has('obligations')) {
    blocks.push(
      coverLinkListBlock(
        doc,
        T('coverGroups', locale),
        D.obligations.map((o) => {
          const open = groupOpen(o);
          return {
            title: o.title,
            key: `og:${o.id}`,
            tag: open
              ? { label: T('groupOpen', locale, open), style: TAG_STYLES.warn }
              : { label: T('groupDone', locale), style: TAG_STYLES.ok },
          };
        }),
        { accent: R.accent, locale, maxLines: 3, optional: 1 },
      ),
    );
  }
  drawCoverFrame(doc, R.config, logoImage, {
    docType: LA('docType', locale),
    marginItems: [
      [L('metaAssessmentId', locale), idInMargin ? R.assessmentId : ''],
      [L('metaVersion', locale), `${R.versionLabel}, ${L('revisionWord', locale)} ${R.revision}`],
      [L('metaAsOf', locale), R.asOf],
    ],
    title: LA('title', locale),
    name: D.sys.name,
    sub: [D.sys.owner, D.sys.types, D.sys.phase, D.sys.users],
    blocks,
  });
}

// ============================================================================
// CHAPTERS
// ============================================================================

function chapter(doc, y, id, title) {
  return navChapterHead(doc, R, chapterTop(doc, y, { flow: R.flow }), {
    key: CHAPTER_KEYS[id],
    number: R.plan.numbers[id],
    label: R.plan.ref(id),
    title,
  });
}

function drawSummary(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'summary', T('ch1', locale));
  y = navSubHead(doc, R, y, T('ch1a', locale), { key: 'ch-summary-result', minAfter: 14 });
  const status = D.classified ? T('classStatus', locale, D.classStatus) : '';
  y = drawParagraph(doc, y, [keySentence(D, locale), status].filter(Boolean).join(' '), {
    after: 4,
  });
  if (D.obligations.length) {
    y = navSubHead(doc, R, y, T('ch1b', locale), { key: 'ch-summary-groups', minAfter: 20 });
    // The last column leads to the group in the chapter on obligations.
    const paged = R.plan.has('obligations');
    const w = paged ? [46, 22, 34, 34, 26, 12] : [52, 24, 36, 36, 26];
    y = drawBlockTable(doc, y, {
      cols: w.map((x, i) => ({ w: x, align: i === 5 ? 'right' : 'left' })),
      head: TA(laterKey(D, 'groupsCols'), locale).slice(0, w.length),
      accent: R.accent,
      rows: D.obligations.map((o) => ({
        cells: [
          [cellText(doc, o.title, w[0])],
          [cellText(doc, o.article, w[1], { color: MUTED })],
          [
            o.op[1]
              ? cellTag(
                  T('groupsFulfilled', locale, o.op[0], o.op[1]),
                  o.op[0] === o.op[1] ? TAG_STYLES.ok : TAG_STYLES.warn,
                )
              : cellText(doc, T('groupsNone', locale), w[2], { color: MUTED }),
          ],
          [
            o.fut[1]
              ? cellTag(
                  T('groupsFulfilled', locale, o.fut[0], o.fut[1]),
                  o.fut[0] === o.fut[1] ? TAG_STYLES.ok : TAG_STYLES.warn,
                )
              : cellText(doc, T('groupsNone', locale), w[3], { color: MUTED }),
          ],
          // The two dates of a group under both annexes stand one below the other.
          (o.annexDates.length ? o.opDeadline.split(', ') : [o.opDeadline]).map((line, i) =>
            cellText(doc, line, w[4], { gap: i ? 0.8 : 0 }),
          ),
          ...(paged
            ? [
                [
                  cellPage(`og:${o.id}`, {
                    locale,
                    pair: { type: 'nav', a: 'ch-summary', b: `og:${o.id}` },
                  }),
                ],
              ]
            : []),
        ],
      })),
    });
    y += 5;
  }
  const open = decisions(D, locale);
  if (open.length) {
    y = navSubHead(doc, R, y, T('ch1c', locale), { key: 'ch-summary-open', minAfter: 18 });
    y = drawDecisionList(doc, y, open, { accent: R.accent, from: 'ch-summary' });
    y += 3;
  }
  if (!D.begun) return y;
  y = navSubHead(doc, R, y, T('ch1d', locale), { key: 'ch-summary-limits', minAfter: 10 });
  const notes = R.plan.has('obligations') && D.items.some((i) => i.note);
  return drawParagraph(doc, y, T(notes ? 'limitsBody' : 'limits', locale), { after: 0 });
}

function systemRows(D, locale) {
  return [
    [T('sysName', locale), D.sys.name],
    [T('sysOwner', locale), D.sys.owner],
    [T('sysType', locale), D.sys.types],
    [T('sysPhase', locale), D.sys.phase],
    [T('sysUsers', locale), D.sys.users],
    [T('sysIds', locale), [D.sys.appId, D.sys.grc].filter(Boolean).join(', ')],
    [T('sysDesc', locale), D.sys.desc],
    [T('sysCerts', locale), D.sys.certs],
  ].filter(([, v]) => String(v || '').trim());
}

function drawScope(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'scope', T('ch2', locale));
  const rows = systemRows(D, locale);
  if (rows.length) {
    y = navSubHead(doc, R, y, T('ch2a', locale), { key: 'ch-scope-system', minAfter: 24 });
    y = drawKvTable(doc, y, rows, { labelW: 44 }) + 5;
  }
  y = navSubHead(doc, R, y, T('ch2b', locale), { key: 'ch-scope-legal', minAfter: 24 });
  const lg = D.legal;
  y = drawKvTable(
    doc,
    y,
    [
      [T('lsBasis', locale), T('lsBasisVal', locale)],
      [T('lsVersion', locale), lg.version],
      [
        T('lsStatus', locale),
        lg.inForce && lg.verified
          ? T('lsStatusVal', locale, lg.status, lg.inForce, lg.verified)
          : lg.status,
      ],
      [T('lsAsOf', locale), lg.asOf],
      // The oldest retrieval date of the norm calendar is a provenance detail (appendix "document
      // information"), not a legal status date: it is not repeated here next to the legal status.
      [T('lsPack', locale), lg.pack ? T('lsPackVal', locale, lg.pack, lg.approval) : ''],
      [
        T('lsClass', locale),
        D.classified ? T('lsClassVal', locale, D.classStatus, D.reviewSummary) : '',
      ],
    ].filter(([, v]) => String(v || '').trim()),
    { labelW: 44 },
  );
  y += 5;
  if (D.path.length) {
    y = navSubHead(doc, R, y, T('ch2c', locale), { key: 'ch-scope-basis', minAfter: 14 });
    y = drawParagraph(
      doc,
      y,
      D.items.length
        ? T('basisBody', locale, D.path.length, D.items.length, R.asOfDate)
        : T('basisPath', locale, D.path.length, R.asOfDate),
      { after: 4 },
    );
  }
  y = navSubHead(doc, R, y, T('ch2d', locale), { key: 'ch-scope-limits', minAfter: 20 });
  y = drawParagraph(doc, y, `${T('notStatedIntro', locale)}:`, { after: 1 });
  return drawBullets(doc, y, TA('notStated', locale), { after: 0 });
}

function drawPath(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'path', T('ch3', locale));
  y = navSubHead(doc, R, y, T('ch3a', locale), { key: 'ch-path-result', minAfter: 16 });
  if (D.classified) {
    let x = ML;
    x +=
      drawTag(doc, x, y, D.riskClassLabel, CLASS_TAG[D.riskClass] || TAG_STYLES.neutral, CW) + 2.5;
    if (D.role) drawTag(doc, x, y, T('chipRole', locale, D.role), TAG_STYLES.neutral, XR - x);
    y += 7.5;
  }
  if (D.openNote) y = drawParagraph(doc, y, D.openNote, { after: 2 });
  y = drawParagraph(doc, y, D.classBody, { after: 3 });
  if (D.highRiskBasis.length) {
    y = drawMinorHead(doc, y, T('hrBasis', locale), 8);
    y = drawBullets(doc, y, D.highRiskBasis, { size: 8 });
  }
  if (D.statusNotes.length) {
    y = drawMinorHead(doc, y, T('statusNotes', locale), 8);
    y = drawBullets(doc, y, D.statusNotes, { size: 8 });
  }
  if (!D.path.length) return y;
  y += 2;
  y = navSubHead(doc, R, y, T('ch3b', locale), { key: 'ch-path-path', minAfter: 44 });
  const withComments = D.path.some((p) => p.comment);
  y = drawParagraph(doc, y, T(withComments ? 'pathIntroComments' : 'pathIntro', locale), {
    size: 8,
    color: MUTED,
    after: 2.5,
  });
  const w = [9, 89, 38, 38];
  y = drawBlockTable(doc, y, {
    cols: w.map((x) => ({ w: x })),
    head: TA(withComments ? 'pathColsComments' : 'pathCols', locale),
    rows: D.path.map((p) => ({
      cells: [
        [cellText(doc, p.num, w[0], { color: MUTED })],
        [
          cellText(doc, p.question, w[1]),
          ...(p.comment ? [cellText(doc, p.comment, w[1], { color: MUTED, gap: 0.9 })] : []),
        ],
        [cellText(doc, p.answer, w[2], { weight: 'bold' })],
        [cellText(doc, p.ref, w[3], { color: MUTED })],
      ],
    })),
  });
  y += 3;
  return drawParagraph(doc, y, LA('reassessNote', locale), { size: 8, color: MUTED, after: 0 });
}

function drawObligations(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'obligations', T('ch4', locale));
  const intro = [
    T(D.items.some((i) => i.note) ? 'obLeadNotes' : 'obLead', locale),
    D.nowTotal && T('obNow', locale, D.nowDone, D.nowTotal),
    D.futTotal && T(laterKey(D, 'obLater'), locale, D.futDone, D.futTotal),
    D.optTotal && T('obOptional', locale, D.optDone, D.optTotal),
    T('obNote', locale),
  ];
  y = drawParagraph(doc, y, intro.filter(Boolean).join(' '), { size: 8, color: MUTED, after: 4 });
  const w = [9, 93, 24, 26, 22];
  const noteW = CW - w[0];
  D.obligations.forEach((o) => {
    const open = groupOpen(o);
    const plabel = o.voluntaryOnly
      ? T('st.voluntary', locale)
      : open
        ? T('groupOpen', locale, open)
        : T('groupDone', locale);
    const pw = v2TagWidth(doc, plabel);
    const meta = [
      o.from
        ? T(
            'obMeta',
            locale,
            o.article,
            o.opDeadline || exportEmptyValue(locale),
            o.statusLabel,
          ).replace(/,\s*$/, '')
        : T('obMetaUndated', locale, o.article, o.opDeadline || exportEmptyValue(locale)),
      o.annexDates.length ? o.statusLabel : '',
      o.futureDeadline ? T('obMetaFuture', locale, o.futureDeadline) : '',
    ]
      .filter(Boolean)
      .join(', ');
    const linked = R.plan.has('measures')
      ? (D.measures.items || []).filter((m) =>
          (D.groupsByMeasure.get(String(m.id)) || []).includes(o.id),
        )
      : [];
    // Group header: title with tag, article and applicability, summary
    const titleLines = v2Wrap(doc, o.title, CW - pw - 6, 10.5, 'bold').length || 1;
    if (y + titleLines * 5.2 + 2 + 40 > BOTTOM) y = newPage(doc);
    const headTop = y;
    y = navSubHead(doc, R, y, o.title, { key: `og:${o.id}`, minAfter: 40, width: CW - pw - 6 });
    drawTag(
      doc,
      XR - pw,
      headTop + 0.3,
      plabel,
      o.voluntaryOnly ? TAG_STYLES.neutral : open ? TAG_STYLES.warn : TAG_STYLES.ok,
    );
    y = drawParagraph(doc, y - 0.4, meta, { size: 8, color: MUTED, after: o.summary ? 1 : 0 });
    if (o.summary) y = drawParagraph(doc, y, o.summary, { size: 8, after: 0 });
    if (linked.length) {
      y = drawLinkRun(
        doc,
        y + 1,
        T('measuresGroup', locale),
        linked.map((m) => ({
          text: String(m.id),
          key: `msr:${m.id}`,
          pair: { type: 'o2m', a: `og:${o.id}`, b: `msr:${m.id}` },
        })),
        { accent: R.accent },
      );
    }
    y += 2.5;
    const rows = [];
    o.items.forEach((it) => {
      rows.push({
        anchor: `pp:${it.key}`,
        sep: it.note || it.confirmed ? 'none' : undefined,
        cells: [
          [cellText(doc, it.num, w[0], { color: MUTED })],
          [cellText(doc, it.text, w[1])],
          [cellText(doc, it.article, w[2], { color: MUTED })],
          [cellTag(T(`st.${it.status}`, locale), STATUS_TAG[it.status])],
          [cellText(doc, it.from, w[4])],
        ],
      });
      if (it.note || it.confirmed) {
        // Evidence note in full as a second line across the full width, then who confirmed it
        const blocks = [
          ...(it.note
            ? [
                cellText(doc, T('evLabel', locale), noteW, {
                  size: 7.5,
                  color: MUTED,
                  weight: 'bold',
                }),
                cellText(doc, it.note, noteW, { gap: 0.3 }),
              ]
            : []),
          ...(it.evId
            ? [
                cellText(doc, it.evId, noteW, {
                  size: 7.5,
                  color: MUTED,
                  gap: 0.4,
                  plainBreak: true,
                }),
              ]
            : []),
          ...(it.confirmed
            ? [cellText(doc, it.confirmed, noteW, { size: 7.5, color: MUTED, gap: 0.4 })]
            : []),
        ];
        rows.push({ span: 1, cells: [[], blocks] });
      }
    });
    y = drawBlockTable(doc, y, {
      cols: w.map((x) => ({ w: x })),
      head: TA('obCols', locale),
      rows,
      accent: R.accent,
    });
    y += 7;
  });
  return y;
}

function drawFria(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'fria', T('chFria', locale));
  const ft = friaTag(D, locale);
  if (ft) {
    drawTag(doc, ML, y, ft.label, ft.style, CW);
    y += 7.5;
  }
  const body = {
    documented: D.fria.applies ? 'friaApplicableDoc' : 'friaApplicableDocLater',
    pending: 'friaPending',
    stale: 'friaStale',
  }[D.fria.state];
  const text = !body
    ? friaPartialText(D, locale)
    : D.fria.state === 'documented' && D.fria.transition
      ? tPdf('fria.transition')
      : T(body, locale, D.fria.from);
  y = drawParagraph(doc, y, text, { after: 2 });
  if (D.fria.dsfaComplement)
    y = drawParagraph(doc, y, T('friaDsfa', locale), { size: 8, color: MUTED, after: 3 });
  y = drawParagraph(doc, y, T('friaIntro', locale), { size: 8, color: MUTED, after: 2.5 });
  const w = [52, 122];
  y = drawBlockTable(doc, y, {
    cols: w.map((x) => ({ w: x })),
    head: TA('friaCols', locale),
    rows: D.fria.fields.map((f) => ({
      cells: [
        [
          cellText(doc, `${f.letter}) ${f.label}`, w[0]),
          cellText(doc, f.article, w[0], { color: MUTED, gap: 0.4 }),
        ],
        [
          f.value
            ? cellText(doc, f.value, w[1])
            : cellText(doc, T('friaEmpty', locale), w[1], { color: MUTED }),
        ],
      ],
    })),
  });
  const dp = D.fria.dpia || {};
  const refs = Array.isArray(dp.sectionReferences) ? dp.sectionReferences : [];
  const gaps = Array.isArray(dp.gapMappings) ? dp.gapMappings : [];
  if (dp.documentId || dp.title || refs.length || gaps.length) {
    y = drawMinorHead(doc, y + 5, T('friaLink', locale), 10);
    const rows = [];
    const docText = [dp.documentId, dp.title, dp.version, dp.uri].filter(Boolean).join(', ');
    if (docText) rows.push([T('friaLinkDoc', locale), docText]);
    refs.forEach((ref) =>
      rows.push([
        T('friaLinkSection', locale, ref.id || ref.sectionId || exportEmptyValue(locale)),
        [
          ref.sectionId,
          ref.title,
          ref.uri,
          (ref.friaFieldIds || []).join(', '),
          (ref.evidenceRefs || []).join(', '),
          ref.documentId,
        ]
          .filter(Boolean)
          .join(', ') || exportEmptyValue(locale),
      ]),
    );
    gaps.forEach((gap) =>
      rows.push([
        T(
          'friaLinkGap',
          locale,
          gap.friaFieldId || exportEmptyValue(locale),
          gap.status || 'not-assessed',
        ),
        [
          (gap.sectionReferenceIds || []).join(', '),
          gap.gap,
          gap.action,
          gap.owner,
          gap.dueDate,
          (gap.evidenceRefs || []).join(', '),
        ]
          .filter(Boolean)
          .join(', ') || exportEmptyValue(locale),
      ]),
    );
    y = drawKvTable(doc, y, rows, { labelW: 52 });
  }
  return y;
}

/** German title and explanation per DORA topic (as in the application panel). */
function doraTopicText(topic, locale) {
  const de = DORA_TOPIC_DE[topic.key];
  return {
    title: (locale === 'de' && de?.title) || topic.titleFallback,
    note: (locale === 'de' && de?.note) || topic.noteFallback,
  };
}

function drawDora(doc, D, y) {
  const { locale } = R;
  const P = DORA_PANEL_I18N;
  y = chapter(doc, y, 'dora', sectionLabel('aiact', 'dora', locale));
  y = drawParagraph(doc, y, pickDoraLang(P.intro, locale), { size: 8, color: MUTED, after: 2 });
  // No conformity statement: the note is always shown, worded as in the panel.
  y = drawParagraph(doc, y, pickDoraLang(P.disclaimer, locale), { weight: 'bold', after: 3 });
  const w = [24, 76, 48, 26];
  return drawBlockTable(doc, y, {
    cols: w.map((x) => ({ w: x })),
    head: [
      T('doraColArticle', locale),
      pickDoraLang(P.colTopic, locale),
      pickDoraLang(P.colEvidence, locale),
      T('doraColStatus', locale),
    ],
    rows: D.dora.map((topic) => {
      const { title, note } = doraTopicText(topic, locale);
      return {
        cells: [
          [cellText(doc, topic.doraArticle, w[0], { color: MUTED })],
          [cellText(doc, title, w[1]), cellText(doc, note, w[1], { color: MUTED, gap: 0.4 })],
          topic.evidence.map((ev, i) =>
            cellText(
              doc,
              (locale === 'de' && DORA_EVIDENCE_LABEL_DE[ev.id]) || ev.labelFallback,
              w[2],
              { gap: i ? 0.6 : 0 },
            ),
          ),
          [
            cellTag(
              pickDoraLang(P.status[topic.status], locale) || topic.status,
              DORA_TAG[topic.status] || TAG_STYLES.neutral,
            ),
          ],
        ],
      };
    }),
  });
}

function drawMeasures(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'measures', T('chMeasures', locale));
  const items = D.measures.items || [];
  // The last column leads back to the group in the chapter on obligations.
  const back =
    R.plan.has('obligations') && [...D.groupsByMeasure.values()].some((groups) => groups.length);
  if (items.length)
    y = drawParagraph(
      doc,
      y,
      [
        T('measuresIntro', locale, R.asOfDate),
        back && T('measuresBack', locale, T('measuresBackCol', locale)),
      ]
        .filter(Boolean)
        .join(' '),
      { size: 8, color: MUTED, after: 2 },
    );
  const groupOf = new Map(D.obligations.map((o) => [o.id, o]));
  // Reference: articles of the obligation group, linked to its header in chapter 4
  const refText = (g) => groupOf.get(g)?.article || groupOf.get(g)?.title || '';
  setFont(doc, 'normal', 8);
  const widest = Math.max(
    0,
    ...(D.measures.items || []).flatMap((m) =>
      (D.groupsByMeasure.get(String(m.id)) || []).map((g) => doc.getTextWidth(refText(g))),
    ),
  );
  return drawMeasureRegisterBody(doc, y, {
    locale,
    projection: D.measures,
    module: 'euAiAct',
    accent: R.accent,
    refs: back && {
      label: T('measuresBackCol', locale),
      width: Math.min(44, widest / 0.97 + 3.6),
      of: (m) =>
        (D.groupsByMeasure.get(String(m.id)) || []).map((g) => ({
          text: refText(g),
          key: `og:${g}`,
          pair: { type: 'm2o', a: `msr:${m.id}`, b: `og:${g}` },
        })),
    },
  });
}

// ── Annexes ──────────────────────────────────────────────────────────────────

function appendix(doc, y, id, title, { fresh = false } = {}) {
  const top = fresh ? newPage(doc) : chapterTop(doc, y, { flow: R.flow });
  return navChapterHead(doc, R, top, {
    key: CHAPTER_KEYS[id],
    number: R.plan.letters[id],
    label: R.plan.ref(id),
    title,
    appendix: true,
  });
}

function drawSources(doc, D, y) {
  const { locale } = R;
  y = appendix(doc, y, 'sources', T('appSources', locale));
  y = drawParagraph(doc, y, T('srcIntro', locale), { size: 8, color: MUTED, after: 3 });
  const w = [58, 56, 22, 22, 16];
  y = drawBlockTable(doc, y, {
    cols: w.map((x) => ({ w: x })),
    head: TA('srcCols', locale),
    accent: R.accent,
    rows: D.sources.map((s) => ({
      noSplit: !R.flow,
      cells: [
        [
          cellText(doc, s.title, w[0]),
          cellText(doc, s.authority, w[0], { color: MUTED, gap: 0.4 }),
        ],
        [
          cellText(doc, s.version, w[1]),
          ...(s.checksum
            ? [
                cellText(doc, T('srcChecksum', locale, s.checksum), w[1], {
                  size: 7.5,
                  color: MUTED,
                  gap: 0.4,
                  plainBreak: true,
                }),
              ]
            : []),
          ...s.artifacts.flatMap((a) => [
            cellText(doc, T('srcArtifact', locale, a.title), w[1], { url: a.url, gap: 0.4 }),
            ...(a.checksum
              ? [
                  cellText(doc, T('srcChecksum', locale, a.checksum), w[1], {
                    size: 7.5,
                    color: MUTED,
                    gap: 0.2,
                    plainBreak: true,
                  }),
                ]
              : []),
          ]),
        ],
        [cellText(doc, s.published, w[2])],
        [cellText(doc, s.checked, w[3])],
        s.url ? [cellText(doc, T('srcLink', locale), w[4], { url: s.url })] : [],
      ],
    })),
  });
  if (D.findings)
    y = drawParagraph(doc, y + 2, T('srcFindings', locale, D.findings), {
      size: 8,
      color: MUTED,
      after: 0,
    });
  return y;
}

function drawDocInfo(doc, D, y, context) {
  const { locale } = R;
  y = appendix(doc, y, 'docInfo', L('secDocInfo', locale));
  const lg = D.legal;
  const rows = [
    [tFor('v2.berichte.included', locale), R.plan.included],
    [L('metaVersion', locale), `${R.versionLabel}, ${L('revisionWord', locale)} ${R.revision}`],
    [T('infoPack', locale), lg.fingerprint],
    [T('infoLegalAsOf', locale), lg.asOf],
    [T('infoLegalStatus', locale), lg.status],
    [T('infoApproval', locale), lg.approval],
    ...(D.classified
      ? [
          [T('infoClass', locale), D.classStatus],
          [T('infoFindings', locale), D.reviewSummary],
        ]
      : []),
    [T('infoAsOf', locale), D.begun ? lg.assessAsOf : ''],
    [T('infoCalendar', locale), lg.calendar ? T('lsCalendarVal', locale, lg.calendar) : ''],
    [L('metaTemplate', locale), AIACT_REPORT_V3_TEMPLATE_VERSION],
    [L('docInfoLanguage', locale), locale === 'de' ? 'Deutsch' : 'English'],
    [L('metaExportDate', locale), R.asOf],
    ...docInfoIdentifierRows(locale, context.identifiers),
    ...(R.plan.has('measures')
      ? measureTraceRows(D.measures, locale, L('docInfoMeasureTrace', locale))
      : []),
  ];
  const glyphRow = docInfoGlyphRow(locale, context.glyphStats);
  if (glyphRow) rows.push(glyphRow);
  return drawDocInfoBody(doc, null, y, { locale, rows, emptyValue: exportEmptyValue(locale) });
}

function drawLegal(doc) {
  const translated = tPdf('pdf.shared.legalNoticeTitle');
  const title =
    translated && translated !== 'pdf.shared.legalNoticeTitle'
      ? translated
      : 'Important Legal Notice';
  const y = navChapterHead(doc, R, sectionStart(doc, 60), { key: 'legal', title });
  return drawLegalBody(doc, y);
}

function drawApproval(doc) {
  const y = appendix(doc, 0, 'approval', L('secApproval', R.locale), {
    fresh: true,
  });
  return drawApprovalBody(doc, y, { locale: R.locale, variant: 'aiact' });
}

/** Chapters of the report with content (export/report-sections.js), from the data of the report. */
function presentSections(D, locale) {
  return [
    'summary',
    'scope',
    (D.path.length || D.classified) && 'path',
    D.obligations.length && 'obligations',
    D.fria.hasContent && 'fria',
    D.dora.length && 'dora',
    (D.measures?.items?.length || D.measures?.availability?.complete === false) && 'measures',
    releaseRows(locale).length && 'release',
    D.sources.length && 'sources',
    'approval',
  ].filter(Boolean);
}
/** The same for the choice of the contents, before a report is made. */
export function presentAiActSections(locale, options = {}) {
  setPdfLangCtx(locale);
  try {
    return presentSections(buildData(buildAiActV2Model(locale, options), locale), locale);
  } finally {
    setPdfLangCtx(null);
  }
}

// ============================================================================
// MAIN ENTRY
// ============================================================================

/**
 * Builds the EU AI Act report and triggers the download.
 * Byte mode (`returnBytes`) for evidence bundles: /CreationDate and /ID
 * pinned, all time values via pdfNow().
 *
 * @param {string} [lang='de'] - target language 'de' | 'en'
 * @param {{ returnBytes?: boolean, now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object, layoutLog?: boolean, onProtocol?: Function, v2Copy?: object, sections?: string[]|null }} [options]
 *   `sections`: chosen chapters (export/report-sections.js), without a choice every one with content
 * @returns {Promise<void|Uint8Array>}
 */
export async function generateAiActReportV3(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const returnBytes = options.returnBytes === true;
  setPdfLangCtx(locale);
  try {
    if (!returnBytes && options.skipFreshnessFlush !== true) {
      await flushExportState('aiact-pdf-v2');
    }
    const { jsPDF } = await loadJsPdf();
    const doc = createReportDoc(jsPDF, { layoutLog: options.layoutLog === true });
    const config = buildReportConfig('aiact');
    config.locale = locale;
    const sysData = getSystemData();
    const assessmentId = resolveExportAssessmentId({ now: pdfNow() });
    const model = buildAiActV2Model(locale, options);
    const glyphStats = countPdfTextReplacements(sysData, assessmentId, model);
    applyReportMetadata(doc, config, {
      title: LA('title', locale),
      docType: LA('docType', locale),
      assessmentId,
    });
    let logoImage = null;
    try {
      const svg = getLogoSvg();
      if (svg) logoImage = await svgToPng(svg);
    } catch {
      logoImage = null;
    }
    const D = buildData(model, locale);
    const plan = chapterPlan('aiact', presentSections(D, locale), options.sections, locale);
    const { has } = plan;
    R = {
      ...createReportNav(),
      doc,
      config,
      locale,
      accent: Array.isArray(config.accentColor) ? config.accentColor : [36, 88, 70],
      assessmentId: sanitizePdfText(assessmentId || ''),
      versionLabel: sanitizePdfText(readVersionLabel() || 'v1.0'),
      revision: readReportRevision(),
      asOf: fmtLongDateTime(locale),
      asOfDate: pdfDay(pdfNow(), locale),
      classification: sanitizePdfText(confidentialityLabel(locale) || ''),
      flow: !has('path') && !has('obligations'),
      plan,
    };

    drawCover(doc, D, logoImage);
    doc.addPage();
    const tocPage = doc.getNumberOfPages();
    let y = 0;
    if (has('summary')) y = drawSummary(doc, D, y);
    if (has('scope')) y = drawScope(doc, D, y);
    if (has('path')) y = drawPath(doc, D, y);
    if (has('obligations')) y = drawObligations(doc, D, y);
    if (has('fria')) y = drawFria(doc, D, y);
    if (has('dora')) y = drawDora(doc, D, y);
    if (has('measures')) y = drawMeasures(doc, D, y);
    if (has('sources')) y = drawSources(doc, D, y);
    drawDocInfo(doc, D, y, {
      identifiers: { assessmentId, appId: sysData.appId, grcRefId: sysData.grcRefId },
      glyphStats,
    });
    drawLegal(doc);
    if (has('approval')) drawApproval(doc);

    drawTocPage(doc, R, tocPage, {
      locale,
      accent: R.accent,
      groups: readingGuide(
        plan,
        R.heads,
        CHAPTER_KEYS,
        (id) => T(id === 'summary' && !D.obligations.length ? 'guide.status' : `guide.${id}`, locale),
        locale,
      ),
    });
    const docLine = [
      R.assessmentId,
      `${R.versionLabel} ${L('revisionShort', locale)} ${R.revision}`,
    ]
      .filter(Boolean)
      .join(', ');
    drawRunningChrome(doc, {
      reportKind: LA('docType', locale),
      systemName: D.sys.name,
      toc: R.heads.filter((head) => head.level === 1),
      classification: R.classification,
      footerLeft: docLine,
      coverFooter: () =>
        drawCoverFooterLine(
          doc,
          [R.classification, docLine].filter(Boolean).join('  '),
          config.brandName || '',
        ),
    });
    applyOutlineTree(doc, navOutlineTree(R, locale));
    if (doc.__nav) doc.__nav.heads.push(...R.heads);
    finishV2Document(doc, config, {
      lang: locale,
      title: LA('title', locale),
      docType: LA('docType', locale),
      assessmentId,
      now: options.now instanceof Date ? options.now : pdfNow(),
      fileId: options.fileId,
      onProtocol: options.onProtocol,
    });
    if (returnBytes) {
      const bytes = new Uint8Array(doc.output('arraybuffer'));
      assertPdfExportSize(bytes, 'EU AI Act PDF');
      return bytes;
    }
    downloadPdfDocument(
      doc,
      buildFilename(aiActReportModuleName({ locale }), 'pdf', { assessmentId }),
    );
    safeToast(pdfReadyMessage(locale), 'success');
    const glyphNotice = pdfGlyphReplacementNotice(glyphStats);
    if (glyphNotice) safeToast(glyphNotice, 'warning');
  } catch (err) {
    console.error('[RKF PDF V3] EU AI Act export failed:', err);
    if (!returnBytes) safeToast(pdfFailureMessage(err), 'error');
    throw err;
  } finally {
    setPdfLangCtx(null);
    R = null;
  }
}

// Internal re-export for the smoke test (it checks the FRIA obligation gate)
export { FRIA_OBLIGATION_ID };
