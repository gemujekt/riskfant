/**
 * @file export/pdf/v3/aiact.js
 * EU AI Act report.
 *
 * Structure: cover page with the classification
 * as key statement, key figures and obligation groups; contents with reading
 * guide; chapter 1 summary, 2 scope, method and limitations with legal status,
 * 3 classification and decision path, 4 obligation check per group; fundamental
 * rights impact assessment (all states), DORA evidence in the financial context,
 * measures; annexes on legal sources, document information and integrity, legal
 * notice, approval and statement.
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
import { getState } from '../../../core/state.js';
import { START_DATE_OPEN_STATUS } from '../../../data/eu-ai-act/annex-iii-exception-start.js';
import { FRIA_OBLIGATION_ID } from '../../../data/eu-ai-act/fria.js';
import { resolveFriaStart } from '../../../data/eu-ai-act/high-risk-start.js';
import {
  DESIGN_CHANGE_STATUS,
  publicAuthorityNote,
} from '../../../data/eu-ai-act/transition-rule.js';
import {
  DORA_PANEL_I18N,
  DORA_TOPIC_DE,
  DORA_EVIDENCE_LABEL_DE,
  pickDoraLang,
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
  INK,
  MUTED,
  TAG_STYLES,
  sanitizePdfText,
  setFont,
  makeDict,
  makeDictChain,
  newPage,
  sectionStart,
  sectionLabel,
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
  drawDocInfoBody,
  drawLegalBody,
  drawApprovalBody,
} from './shared.js';
import {
  buildAiActV2Model,
  highRiskBody,
  obligationStartDate,
  transitionDatesText,
} from '../report-aiact-v2.js';
import { snapshotItems } from '../report-measures-v2.js';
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
import { openFactLabels } from '../../xlsx/eu-ai-act-workbook.js';

/** Template version of this report (document information). */
export const AIACT_REPORT_V3_TEMPLATE_VERSION = '3.1.0';

const L = makeDict('pdf.v3');
const LA = makeDict('pdf.v3.aiact');
const T = makeDictChain('pdf.v3.ai', 'pdf.v3.cm');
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
const STATUS_TAG = {
  done: TAG_STYLES.ok,
  open: TAG_STYLES.warn,
  voluntary: TAG_STYLES.neutral,
  recheck: TAG_STYLES.bad,
};
const DORA_TAG = { covered: TAG_STYLES.ok, partial: TAG_STYLES.warn, gap: TAG_STYLES.neutral };

/** Runtime context of an export (set only while drawing). */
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

function joinList(list, and) {
  if (list.length <= 1) return list.join('');
  return `${list.slice(0, -1).join(', ')} ${and} ${list[list.length - 1]}`;
}

/**
 * Projection of the model for the report: texts in the report language,
 * legal references via the mapping table, notes in full.
 */
function buildData(model, locale, options) {
  const base = model.base;
  const prv = model.provenance || {};
  const sys = getSystemData();
  const art = (value) => sanitizePdfText(localizeArticleRef(value, locale));
  const iso = (value) => (value ? pdfDay(value, locale) : '');
  const classified = !!(base.riskClass || String(base.riskClassRaw || '').trim());
  const role = clean(base.entityTypeLabel);
  const bodyKey =
    {
      prohibited: 'verdictBodyProhibited',
      limited: 'verdictBodyLimited',
      gpaiModel: 'verdictBodyGpaiModel',
      gpaiModelSystemicRisk: 'verdictBodyGpaiModelSystemicRisk',
      minimal: (base.obligations || []).some((o) => o.id === 'notifyNCA')
        ? 'verdictBodyArt63Exception'
        : 'verdictBodyMinimal',
      outOfScope: 'verdictBodyOutOfScope',
      excluded: 'verdictBodyOutOfScope',
    }[base.riskClass] || 'verdictBodyGeneric';
  const classBody = !classified
    ? LA('verdictUnclassifiedBody', locale)
    : base.riskClass === 'high'
      ? highRiskBody(locale, role || exportEmptyValue(locale), prv.legalAsOf)
      : LA(bodyKey, locale, role || exportEmptyValue(locale));
  const items = [];
  const obligations = (base.obligations || []).map((o, gi) => {
    const { transition } = o.deadlineInfo || {};
    const its = (o.items || []).map((it, ii) => {
      const note = String(formatAiActPdfEvidenceNote(it, locale) || '').trim();
      const hasField = Boolean(
        String(it.evidenceKey || it.evidence?.key || it.evidence?.label || '').trim() || note,
      );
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
        from: it.designChangeOnly ? T('transitionItem', locale) : iso(it.provisionApplicableFrom),
        note,
        evId: evidenceIdOf(note),
        hasField,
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
      from: iso(obligationStartDate(o)),
      transition,
      startOpen: [START_DATE_OPEN_STATUS, DESIGN_CHANGE_STATUS].includes(o.deadlineStatus),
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
  const friaState = fria.applicability.applicable
    ? fria.section.hasContent
      ? 'documented'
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
      article: art(f.article),
      value: String(f.value || '').trim(),
    };
  });
  const groupsByMeasure = new Map(
    snapshotItems(options).map((m) => [
      String(m.id),
      [
        ...new Set(
          (m.links || []).filter((l) => l.type === 'euAiActObligation').map((l) => l.obligationId),
        ),
      ].filter((id) => obligations.some((o) => o.id === id)),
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
  const project = getState('project') || {};
  const certs = [
    project.iso27001 && 'ISO 27001 (Information Security)',
    project.iso42001 && 'ISO 42001 (AI Management System)',
    project.iso27701 && 'ISO/IEC 27701:2025 (Privacy Management)',
    project.iec62443 && 'ISA/IEC 62443 (Industrial Security)',
  ].filter(Boolean);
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
      certs: certs.join(', '),
    },
    classified,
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
        }
      : null,
    path,
    fria: {
      state: friaState,
      from: iso(friaStart.date),
      applies: friaStart.applies,
      transition: friaStart.designChangeOnly,
      fields: friaFields,
      dsfaComplement: !!fria.section.dsfaComplement,
      dpia: fria.section.dataProtectionImpactAssessment || {},
    },
    dora: model.dora?.financial && model.dora?.report ? model.dora.report : null,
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

/** Key statement: role, risk class and the obligation groups by the day they apply from. */
export function keySentence(D, locale) {
  if (!D.classified) return T('keyUnclassified', locale);
  const role = D.role || exportEmptyValue(locale);
  if (!D.obligations.length && !D.openNote)
    return T('keySentenceNone', locale, role, D.riskClassLabel);
  const and = T('and', locale);
  const now = [];
  const undated = [];
  const voluntary = [];
  const later = new Map();
  const transition = D.obligations.filter((o) => o.transition);
  for (const o of D.obligations) {
    if (o.transition) continue;
    if (o.voluntaryOnly) voluntary.push(o.title);
    else if (o.op[1] || (!o.fut[1] && o.from)) now.push(o.title);
    else if (!o.from) undated.push(o.title);
    else later.set(o.from, [...(later.get(o.from) || []), o.title]);
  }
  const parts = D.openNote
    ? [T('keySentenceOpen', locale, role, D.riskClassLabel), D.openNote]
    : [T('keySentence', locale, role, D.riskClassLabel)];
  if (!D.obligations.length) parts.push(T('groupsEmpty', locale));
  if (now.length === 1) parts.push(T('keyNowOne', locale, now[0]));
  else if (now.length) parts.push(T('keyNow', locale, now.length, joinList(now, and)));
  for (const [from, titles] of later) {
    parts.push(
      titles.length === 1
        ? T('keyLaterOne', locale, from, titles[0])
        : T('keyLater', locale, from, titles.length, joinList(titles, and)),
    );
  }
  if (transition.length) {
    const titles = transition.map((o) => o.title);
    const dates = [...new Set(transition.flatMap((o) => o.transition.startDates))].sort();
    const from = transitionDatesText(dates, locale);
    parts.push(
      titles.length === 1
        ? T('keyTransitionOne', locale, from, titles[0])
        : T('keyTransition', locale, from, titles.length, joinList(titles, and)),
      publicAuthorityNote(locale),
    );
  }
  if (undated.length) parts.push(T('keyUndated', locale, joinList(undated, and)));
  if (voluntary.length) parts.push(T('keyVoluntary', locale, joinList(voluntary, and)));
  return parts.join(' ');
}

/** Open points and pending decisions with a reference. */
function decisions(D, locale) {
  const out = [];
  const chRef = (key) => ({ ref: sectionLabel(R.numbers[key]), refKey: R.keys[key] });
  if (!D.classified) {
    out.push({ title: T('decClassT', locale), body: T('decClassB', locale), ...chRef('path') });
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
      body: T('decDeadlineB', locale, nd.date, nd.title, nd.article, nd.fut[0], nd.fut[1]),
      ref: sectionLabel(R.numbers.obligations),
      refKey: D.obligations.some((o) => o.id === nd.id) ? `og:${nd.id}` : R.keys.obligations,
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
  const noNote = D.items.filter((i) => i.complete && !i.note);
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
  if (D.fria.state === 'missing' || D.fria.state === 'pending') {
    out.push({
      title: T('decFriaT', locale),
      body:
        D.fria.state === 'pending'
          ? T('decFriaPendingB', locale)
          : D.fria.transition
            ? tPdf('fria.transition')
            : T(D.fria.applies ? 'decFriaMissingB' : 'decFriaMissingLaterB', locale, D.fria.from),
      ...chRef('fria'),
    });
  }
  out.push({
    title: T('decApprovalT', locale),
    body: T('decApprovalB', locale),
    ref: L('appendixLabel', locale, R.letters.approval),
    refKey: 'app-approval',
  });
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
  const ft = friaTag(D, locale);
  if (ft) tags.push(ft);
  const blocks = [
    coverTagsBlock(doc, L('coverStatus', locale), tags, R.config),
    // The transition rule stands on the cover in full: replaced dates and public authorities.
    coverTextBlock(doc, T('coverKey', locale), keySentence(D, locale), {
      maxLines: D.obligations.some((o) => o.transition) ? 12 : 7,
    }),
  ];
  if (D.classified) {
    const pct = D.nowTotal ? Math.round((D.nowDone / D.nowTotal) * 100) : 0;
    const nd = D.nextDeadline;
    blocks.push(
      coverKpiBlock(doc, L('coverKpis', locale), [
        {
          value: D.nowTotal ? T('kpiOf', locale, D.nowDone, D.nowTotal) : '0',
          label: T('kpiNow', locale),
          qual: D.nowTotal ? T('kpiNowQual', locale, pct) : T('kpiNone', locale),
          hot: D.nowTotal > D.nowDone,
        },
        {
          value: D.futTotal ? T('kpiOf', locale, D.futDone, D.futTotal) : '0',
          label: T(laterKey(D, 'kpiFuture'), locale),
          qual: D.futTotal ? T(laterKey(D, 'kpiFutureQual'), locale) : T('kpiNone', locale),
        },
        {
          value: nd && nd.date ? nd.date : '0',
          label: nd?.past ? T('kpiDeadlinePast', locale) : T('kpiDeadline', locale),
          qual: nd ? nd.title : T('kpiDeadlineNone', locale),
        },
      ]),
    );
  }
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
    ]),
  );
  if (D.obligations.length) {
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

function chapter(doc, y, key, numberKey, title, { first = false } = {}) {
  const number = R.numbers[numberKey];
  const top = chapterTop(doc, y, { first, flow: R.flow });
  return navChapterHead(doc, R, top, { key, number, label: sectionLabel(number), title });
}

function drawSummary(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'ch-summary', 'summary', T('ch1', locale), { first: true });
  y = navSubHead(doc, R, y, T('ch1a', locale), { key: 'ch-summary-result', minAfter: 14 });
  const status = D.classified ? T('classStatus', locale, D.classStatus) : '';
  y = drawParagraph(doc, y, [keySentence(D, locale), status].filter(Boolean).join(' '), {
    after: 4,
  });
  y = navSubHead(doc, R, y, T('ch1b', locale), { key: 'ch-summary-groups', minAfter: 20 });
  if (D.obligations.length) {
    const w = [46, 22, 34, 34, 26, 12];
    y = drawBlockTable(doc, y, {
      cols: w.map((x, i) => ({ w: x, align: i === 5 ? 'right' : 'left' })),
      head: TA(laterKey(D, 'groupsCols'), locale),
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
          [cellText(doc, o.opDeadline, w[4])],
          [
            cellPage(`og:${o.id}`, {
              locale,
              pair: { type: 'nav', a: 'ch-summary', b: `og:${o.id}` },
            }),
          ],
        ],
      })),
    });
  } else y = drawParagraph(doc, y, T('groupsEmpty', locale), { after: 0 });
  y += 5;
  y = navSubHead(doc, R, y, T('ch1c', locale), { key: 'ch-summary-open', minAfter: 18 });
  y = drawDecisionList(doc, y, decisions(D, locale), { accent: R.accent, from: 'ch-summary' });
  y += 3;
  y = navSubHead(doc, R, y, T('ch1d', locale), { key: 'ch-summary-limits', minAfter: 10 });
  return drawParagraph(doc, y, T('limitsBody', locale), { after: 0 });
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
  y = chapter(doc, y, 'ch-scope', 'scope', T('ch2', locale));
  y = navSubHead(doc, R, y, T('ch2a', locale), { key: 'ch-scope-system', minAfter: 24 });
  const rows = systemRows(D, locale);
  y = rows.length
    ? drawKvTable(doc, y, rows, { labelW: 44 })
    : drawParagraph(doc, y, T('sysEmpty', locale), { after: 0 });
  y += 5;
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
  y = navSubHead(doc, R, y, T('ch2c', locale), { key: 'ch-scope-basis', minAfter: 14 });
  y = drawParagraph(
    doc,
    y,
    D.path.length
      ? T('basisBody', locale, D.path.length, D.items.length, R.asOfDate)
      : T('basisBodyEmpty', locale, R.asOfDate),
    { after: 4 },
  );
  y = navSubHead(doc, R, y, T('ch2d', locale), { key: 'ch-scope-limits', minAfter: 20 });
  y = drawParagraph(doc, y, `${T('notStatedIntro', locale)}:`, { after: 1 });
  return drawBullets(doc, y, TA('notStated', locale), { after: 0 });
}

function drawPath(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'ch-path', 'path', T('ch3', locale));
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
  y += 2;
  y = navSubHead(doc, R, y, T('ch3b', locale), {
    key: 'ch-path-path',
    minAfter: D.path.length ? 44 : 10,
  });
  if (!D.path.length) return drawParagraph(doc, y, T('pathEmpty', locale), { after: 0 });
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
  y = chapter(doc, y, 'ch-obligations', 'obligations', T('ch4', locale));
  if (!D.obligations.length) return drawParagraph(doc, y, T('obEmpty', locale), { after: 0 });
  y = drawParagraph(doc, y, T(laterKey(D, 'obIntro'), locale, D.nowDone, D.nowTotal, D.futDone, D.futTotal), {
    size: 8,
    color: MUTED,
    after: D.optTotal ? 1.5 : 4,
  });
  if (D.optTotal)
    y = drawParagraph(doc, y, T('obOptional', locale, D.optDone, D.optTotal), {
      size: 8,
      color: MUTED,
      after: 4,
    });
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
      o.futureDeadline ? T('obMetaFuture', locale, o.futureDeadline) : '',
    ]
      .filter(Boolean)
      .join(', ');
    const linked = (D.measures?.items || []).filter((m) =>
      (D.groupsByMeasure.get(String(m.id)) || []).includes(o.id),
    );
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
      const hasNoteRow = Boolean(it.note) || it.hasField;
      rows.push({
        anchor: `pp:${it.key}`,
        sep: hasNoteRow ? 'none' : undefined,
        cells: [
          [cellText(doc, it.num, w[0], { color: MUTED })],
          [cellText(doc, it.text, w[1])],
          [cellText(doc, it.article, w[2], { color: MUTED })],
          [cellTag(T(`st.${it.status}`, locale), STATUS_TAG[it.status])],
          [cellText(doc, it.from, w[4])],
        ],
      });
      if (hasNoteRow) {
        // Evidence note in full as a second line across the full width
        const blocks = it.note
          ? [
              cellText(doc, T('evLabel', locale), noteW, {
                size: 7.5,
                color: MUTED,
                weight: 'bold',
              }),
              cellText(doc, it.note, noteW, { gap: 0.3 }),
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
            ]
          : [cellText(doc, T('evMissing', locale), noteW, { color: MUTED })];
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
  if (
    D.measures &&
    D.measures.availability?.complete !== false &&
    !(D.measures.items || []).length
  ) {
    y = drawParagraph(doc, y + 1, T('measuresFlowB', locale, D.measures.sourceCount ?? 0), {
      size: 8,
      after: 0,
    });
  }
  return y;
}

function drawFria(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'ch-fria', 'fria', T('chFria', locale));
  const ft = friaTag(D, locale);
  if (ft) {
    drawTag(doc, ML, y, ft.label, ft.style, CW);
    y += 7.5;
  }
  const body = {
    documented: D.fria.applies ? 'friaApplicableDoc' : 'friaApplicableDocLater',
    missing: D.fria.applies ? 'friaApplicableEmpty' : 'friaApplicableEmptyLater',
    pending: 'friaPending',
    stale: 'friaStale',
  }[D.fria.state];
  const text =
    D.fria.transition && ['documented', 'missing'].includes(D.fria.state)
      ? tPdf('fria.transition')
      : T(body, locale, D.fria.from);
  y = drawParagraph(doc, y, text, { after: 2 });
  if (D.fria.dsfaComplement)
    y = drawParagraph(doc, y, T('friaDsfa', locale), { size: 8, color: MUTED, after: 3 });
  if (D.fria.state === 'pending' && !D.fria.fields.some((f) => f.value)) return y;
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
  y = chapter(doc, y, 'ch-dora', 'dora', pickDoraLang(P.title, locale));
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
    rows: D.dora.topics.map((topic) => {
      const { title, note } = doraTopicText(topic, locale);
      return {
        cells: [
          [cellText(doc, topic.doraArticle, w[0], { color: MUTED })],
          [cellText(doc, title, w[1]), cellText(doc, note, w[1], { color: MUTED, gap: 0.4 })],
          (topic.evidence || []).map((ev, i) => {
            const label = (locale === 'de' && DORA_EVIDENCE_LABEL_DE[ev.id]) || ev.labelFallback;
            const text = ev.present ? label : `${label} (${pickDoraLang(P.notInApp, locale)})`;
            return cellText(doc, text, w[2], { color: ev.present ? INK : MUTED, gap: i ? 0.6 : 0 });
          }),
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
  y = chapter(doc, y, 'ch-measures', 'measures', T('chMeasures', locale));
  const items = D.measures.items || [];
  if (items.length)
    y = drawParagraph(doc, y, T('measuresIntro', locale, items.length, R.asOfDate), {
      size: 8,
      color: MUTED,
      after: 2,
    });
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
    refs: {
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

function appendix(doc, y, key, letterKey, title, { fresh = false } = {}) {
  const letter = R.letters[letterKey];
  const top = fresh ? newPage(doc) : chapterTop(doc, y, { flow: R.flow });
  return navChapterHead(doc, R, top, {
    key,
    number: letter,
    label: L('appendixLabel', R.locale, letter),
    title,
    appendix: true,
  });
}

function drawSources(doc, D, y) {
  const { locale } = R;
  y = appendix(doc, y, 'app-sources', 'sources', T('appSources', locale));
  y = drawParagraph(doc, y, T('srcIntro', locale), { size: 8, color: MUTED, after: 3 });
  if (!D.sources.length) return drawParagraph(doc, y, T('srcNone', locale), { after: 0 });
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
  y = appendix(doc, y, 'app-docinfo', 'docInfo', L('secDocInfo', locale));
  const lg = D.legal;
  const rows = [
    [L('metaVersion', locale), `${R.versionLabel}, ${L('revisionWord', locale)} ${R.revision}`],
    [T('infoPack', locale), lg.fingerprint],
    [T('infoLegalAsOf', locale), lg.asOf],
    [T('infoLegalStatus', locale), lg.status],
    [T('infoApproval', locale), lg.approval],
    [T('infoClass', locale), D.classStatus],
    [T('infoFindings', locale), D.reviewSummary],
    [T('infoAsOf', locale), lg.assessAsOf],
    [T('infoCalendar', locale), lg.calendar ? T('lsCalendarVal', locale, lg.calendar) : ''],
    [L('metaTemplate', locale), AIACT_REPORT_V3_TEMPLATE_VERSION],
    [L('docInfoLanguage', locale), locale === 'de' ? 'Deutsch' : 'English'],
    [L('metaExportDate', locale), R.asOf],
    ...docInfoIdentifierRows(locale, context.identifiers),
    ...measureTraceRows(D.measures, locale, L('docInfoMeasureTrace', locale)),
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
  const y = appendix(doc, 0, 'app-approval', 'approval', L('secApproval', R.locale), {
    fresh: true,
  });
  return drawApprovalBody(doc, y, { locale: R.locale, variant: 'aiact' });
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
 * @param {{ returnBytes?: boolean, now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object, layoutLog?: boolean, onProtocol?: Function, v2Copy?: object }} [options]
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
    const D = buildData(model, locale, options);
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
      flow: !D.path.length && !D.obligations.length,
      numbers: {},
      letters: {},
      keys: {
        summary: 'ch-summary',
        scope: 'ch-scope',
        path: 'ch-path',
        obligations: 'ch-obligations',
        fria: 'ch-fria',
      },
    };
    let n = 0;
    const next = () => String((n += 1));
    R.numbers.summary = next();
    R.numbers.scope = next();
    R.numbers.path = next();
    R.numbers.obligations = next();
    if (D.fria.state) R.numbers.fria = next();
    if (D.dora) R.numbers.dora = next();
    if ((D.measures?.items || []).length || D.measures?.availability?.complete === false)
      R.numbers.measures = next();
    let a = 0;
    const nextLetter = () => String.fromCharCode(65 + a++);
    R.letters.sources = nextLetter();
    R.letters.docInfo = nextLetter();
    R.letters.approval = nextLetter();

    drawCover(doc, D, logoImage);
    doc.addPage();
    const tocPage = doc.getNumberOfPages();
    let y = drawSummary(doc, D, 0);
    y = drawScope(doc, D, y);
    y = drawPath(doc, D, y);
    y = drawObligations(doc, D, y);
    if (R.numbers.fria) y = drawFria(doc, D, y);
    if (R.numbers.dora) y = drawDora(doc, D, y);
    if (R.numbers.measures) y = drawMeasures(doc, D, y);
    y = drawSources(doc, D, y);
    drawDocInfo(doc, D, y, {
      identifiers: { assessmentId, appId: sysData.appId, grcRefId: sysData.grcRefId },
      glyphStats,
    });
    drawLegal(doc);
    drawApproval(doc);

    const has = (key) => R.heads.some((head) => head.key === key);
    drawTocPage(doc, R, tocPage, {
      locale,
      accent: R.accent,
      groups: [
        [
          L('guideMgmt', locale),
          T('guideMgmtWhat', locale),
          [['ch-summary', sectionLabel(R.numbers.summary)]],
        ],
        [
          L('guideExpert', locale),
          T('guideExpertWhat', locale),
          [
            ['ch-scope', sectionLabel(R.numbers.scope)],
            ['ch-path', sectionLabel(R.numbers.path)],
            ['ch-obligations', sectionLabel(R.numbers.obligations)],
          ].filter(([key]) => has(key)),
        ],
        [
          L('guideAudit', locale),
          T('guideAuditWhat', locale),
          [
            ['app-sources', L('appendixLabel', locale, R.letters.sources)],
            ['app-docinfo', L('appendixLabel', locale, R.letters.docInfo)],
            ['app-approval', L('appendixLabel', locale, R.letters.approval)],
          ],
        ],
      ],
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
