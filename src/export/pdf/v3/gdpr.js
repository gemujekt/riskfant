/**
 * @file export/pdf/v3/gdpr.js
 * GDPR/DPIA report.
 *
 * Structure: cover page with the key statement
 * on the DPIA, key figures and triggering criteria; contents with reading guide;
 * chapter 1 summary with recommended actions and notes, 2 scope, method and
 * limitations (with the three scales), 3 DPIA determination (WP 248, mandatory
 * list, derivation, minimum contents, bridge to the fundamental rights impact
 * assessment), 4 details for the record of processing activities, 5 detailed
 * answers; measures; annexes on the legal status, document information and
 * integrity, legal notice, approval and statement. Every DPIA statement appears
 * in chapter 3 only. presentSections() names the chapters with content, the
 * choice of the user (`options.sections`) can leave some of them out.
 *
 * Data model: buildGdprV2Model (imported, not copied); answers and comments are
 * printed unchanged. All building blocks come from shared.js, measures.js,
 * layout.js and forms.js.
 * @module export/pdf/v3/gdpr
 */

import { exportEmptyValue } from '../../export-text-rules.js';
import { contentVersionLabel, verificationCode } from '../../provenance-labels.js';
import { legalSourceVersionLabel } from '../../legal-source-text.js';
import { tFor } from '../../../core/i18n.js';
import { getState } from '../../../core/state.js';
import { resolveFriaStart } from '../../../data/eu-ai-act/high-risk-start.js';
import { toEuAiActLegalCalendarDate } from '../../../data/eu-ai-act/legal-date.js';
import { SECTIONS, qText, optLabel } from '../../../data/dsgvo/questions.js';
import { secTitle } from '../../../data/dsgvo/sections.js';
import {
  wpLabel,
  WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND,
  WP248_WEIGHTS,
  buildWp248Rows,
} from '../../../data/dsgvo/wp248-criteria.js';
import { actionI18nKey } from '../../../data/dsgvo/actions.js';
import { localizeDsgvoArticleRef } from '../../../data/dsgvo/article-ref-i18n.js';
import {
  resolveGdprLegalStatus,
  toGdprLegalCalendarDate,
} from '../../../data/dsgvo/legal-status.js';
import { privacyCheckpointLabel } from '../report-gdpr.js';
import { gdprRiskNoteKeys } from '../../gdpr-findings.js';
import { DSK_MUSS_LIST_VERSION } from '../../../data/dsgvo/muss-liste.js';
import { localizeRopaField } from '../../../services/gdpr-ropa.js';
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
  pdfNow,
  getSystemData,
  buildReportConfig,
  getLogoSvg,
  svgToPng,
  readVersionLabel,
  readReportRevision,
  loadJsPdf,
  gdprReportModuleName,
  riskLevelLabel,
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
  drawLinkRun,
  drawBlockTable,
  drawKvTable,
  arrowRight,
  drawInlineLink,
  v2Wrap,
  v2Lines,
  cellText,
  cellTag,
  cellPage,
  certificationNames,
  drawDocInfoBody,
  drawLegalBody,
  drawApprovalBody,
} from './shared.js';
// Data model from report-gdpr-v2.js (imported, not copied).
import {
  buildGdprV2Model,
  DSFA_CONTENT_QUESTION_IDS,
  readGdprV2Answers,
} from '../report-gdpr-v2.js';
import {
  gdprCompletionRows,
  gdprRequirementStateLabel,
  gdprRiskRowLabel,
} from '../../gdpr-completion-text.js';
import { releaseRows } from '../../release-summary.js';
import { countPdfTextReplacements } from '../pdf-text-safety.js';
import { assertPdfExportSize } from '../pdf-size-policy.js';
import { drawMeasureRegisterBody, measureTraceRows } from './measures.js';
import { localizeLegalSource, localizeArtifactTitle } from './lexicon.js';
import { cutEnd } from '../../../utils/text-patterns.js';
import { chapterPlan, readingGuide } from './chapters.js';

export { DSFA_CONTENT_QUESTION_IDS };
// Re-export: the canonical WP 248 status derivation lives in the data module.
export { buildWp248Rows };

/** Template version of this report (document information). */
export const GDPR_REPORT_V3_TEMPLATE_VERSION = '3.2.0';

const L = makeDict('pdf.v3');
const LG = makeDict('pdf.v3.gdpr');
const T = makeDictChain('pdf.v3.dp', 'pdf.v3.cm', 'v2.berichte.gdpr');
const TA = (key, locale) => T(key, locale).split('|');

const ML = 18;
const CW = 174;
const XR = ML + CW;

const RISK_TAG = { high: TAG_STYLES.bad, medium: TAG_STYLES.warn, low: TAG_STYLES.ok };
/** Colour per state of a requirement (GdprReportExtras below). */
const REQ_TAG = {
  fulfilled: TAG_STYLES.ok,
  'evidence-missing': TAG_STYLES.warn,
  'in-progress': TAG_STYLES.warn,
  open: TAG_STYLES.warn,
  'not-applicable': TAG_STYLES.neutral,
};
const PRIO_TAG = { high: TAG_STYLES.bad, medium: TAG_STYLES.warn, low: TAG_STYLES.neutral };
const CONTENT_IDS = DSFA_CONTENT_QUESTION_IDS;
/** State of a detail of the record of processing, in the words of the interface. */
const ROPA_STATUS_KEYS = {
  documented: 'gdpr.ropa.status.documented',
  partial: 'gdpr.ropa.status.partial',
  gap: 'gdpr.ropa.status.gap',
  'not-applicable': 'gdpr.ropa.status.notApplicable',
};

/** Jump target of each chapter and annex. */
const CHAPTER_KEYS = {
  summary: 'ch-summary',
  scope: 'ch-scope',
  dpia: 'ch-dpia',
  ropa: 'ch-ropa',
  answers: 'ch-answers',
  plausibility: 'ch-plausibility',
  roles: 'ch-roles',
  crosswalk: 'ch-crosswalk',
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

/** Projection of the model for the report (texts in the report language). */
function buildData(model, locale, extras) {
  const sys = getSystemData();
  const art = (a) => (a ? sanitizePdfText(localizeDsgvoArticleRef(a, locale)) : '');
  const iso = (value) => (value ? pdfDay(value, locale) : '');
  const yesNo = (v) =>
    v === 'yes'
      ? T('yes', locale)
      : v === 'no'
        ? T('no', locale)
        : v === 'na' || v === 'notApplicable'
          ? T('na', locale)
          : '';
  const answerText = (q, raw) => {
    if (raw === undefined || raw === null || raw === '' || (Array.isArray(raw) && !raw.length))
      return '';
    if (q.type === 'yesno') return yesNo(raw) || String(raw);
    const vals = Array.isArray(raw) ? raw : [raw];
    if (q.options) {
      return vals
        .map((v) => {
          const o = q.options.find((x) => x.v === v);
          if (!o) return String(v);
          const label = optLabel(o, tPdf) || String(v);
          return o.article ? `${label} (${art(o.article)})` : label;
        })
        .join('; ');
    }
    return vals.join('; ');
  };
  const answers = model.answers || {};
  const comments = model.comments || {};
  const hasData = !!model.breakdown && Object.keys(answers).length > 0;
  const qOf = new Map();
  const visibleSections = SECTIONS.map((s) => {
    const vis = s.questions.filter((q) => {
      if (typeof q.condition !== 'function') return true;
      try {
        return q.condition(answers) !== false;
      } catch {
        return true;
      }
    });
    const rows = vis.map((q) => {
      const raw = answers[q.id];
      const row = {
        id: q.id,
        num: '',
        question: sanitizePdfText(qText(q, tPdf)),
        answer: sanitizePdfText(answerText(q, raw)),
        raw,
        ref: art(q.article),
        rawRef: String(q.article || ''),
        comment: String(comments[q.id] || '').trim(),
        sec: s.key,
      };
      qOf.set(q.id, row);
      return row;
    });
    return { key: s.key, title: sanitizePdfText(secTitle(s.key, tPdf)), rows };
  });
  visibleSections.forEach((s, si) =>
    s.rows.forEach((r, i) => {
      r.num = `${si + 1}.${i + 1}`;
    }),
  );
  const dsfaSec = visibleSections.find((s) => s.key === 'dsfa');
  const wpQ = (n) =>
    dsfaSec?.rows.find((r) => new RegExp(`^WP ?248 C${n}$`).test(r.rawRef.replace(/\s+/g, ' ')));
  const wp = (model.wp248 || []).map((row, i) => {
    const q = wpQ(i + 1);
    const derived = (row.derivedFrom || []).map((id) => qOf.get(id)?.question).filter(Boolean);
    return {
      id: row.id,
      label: sanitizePdfText(wpLabel(row.criterion, tPdf)),
      status: row.status,
      weight: WP248_WEIGHTS[row.id] ?? '',
      comment: q?.comment || '',
      qid: q?.id,
      derived,
    };
  });
  const wpMet = wp.filter((r) => r.status === 'yes' || r.status === 'derived');
  const muss = (dsfaSec?.rows || [])
    .filter((r) => /^dsfa-muss-\d+$/.test(r.id))
    .map((r) => ({ ...r, no: r.id.replace('dsfa-muss-', '') }));
  const content = CONTENT_IDS.map((id) => (dsfaSec?.rows || []).find((r) => r.id === id)).filter(
    Boolean,
  );
  const usedIds = new Set([
    ...wp.map((w) => w.qid).filter(Boolean),
    ...muss.map((m) => m.id),
    ...content.map((c) => c.id),
  ]);
  const otherDsfa = (dsfaSec?.rows || []).filter((r) => !usedIds.has(r.id));
  const sections = visibleSections.filter((s) => s.key !== 'dsfa' && s.rows.length);
  const secList = model.breakdown?.sections || [];
  const counts = secList.reduce(
    (a, s) => ({
      answered: a.answered + (s.answered || 0),
      total: a.total + (s.total || 0),
      na: a.na + (s.na || 0),
    }),
    { answered: 0, total: 0, na: 0 },
  );
  const secStats = Object.fromEntries(secList.map((s) => [s.sectionId, s]));
  const dpia = model.dpia || null;
  const verdict = hasData ? model.dsfaVerdict || null : null;
  const mussHit = (dpia?.mussListeMatches || []).map((m) => {
    const t = tPdf(m.titleKey);
    return {
      no: m.listNo,
      title: cutEnd(
        sanitizePdfText(t && t !== m.titleKey ? t : m.title),
        /\((DSK-Muss-Liste|DSK must-list) (Nr\.|No\.) \d+\)\.?$/,
      ).replace(/\.$/, ''),
    };
  });
  // Legal basis of the determination in the report language (the model carries it in German)
  // The verdict cites in short form ("Art. 35(3)(b)"); a German report spells the paragraph out.
  const verdictArticle = art(dpia?.article);
  const dpiaArticle =
    locale === 'de'
      ? verdictArticle
          .replace(/\bArt\. (\d+)\((\d+)\)\(([a-z])\)/g, 'Art. $1 Abs. $2 lit. $3')
          .replace(/\bArt\. (\d+)\((\d+)\)/g, 'Art. $1 Abs. $2')
      : verdictArticle;
  // An item of the must-list and a listed case of Art. 35(3) can apply side by side: name both.
  let basisCitation = '';
  if (dpia?.mussListe) {
    const ml = dpia.mussListe;
    const nos = (dpia.mussListeMatches || [ml]).map((m) => m.listNo).join(', ');
    basisCitation = T(
      ml.scope === 'public' ? 'basisMussPublic' : 'basisMussNonPublic',
      locale,
      nos,
    );
    if (dpia.reason !== 'muss-liste' && dpiaArticle)
      basisCitation = T('basisBoth', locale, dpiaArticle, basisCitation);
  } else basisCitation = dpiaArticle;
  const listedCase = dpia?.reason === 'art35-3-hard-trigger' ? dpiaArticle : '';
  const caseTitle = listedCase ? T(`case.${dpia.trigger}`, locale) : '';
  const prioOrder = { high: 0, medium: 1, low: 2 };
  const actions = (model.actions || [])
    .map((a) => {
      const kt = actionI18nKey(a, 't');
      const kd = actionI18nKey(a, 'd');
      const tt = kt ? tPdf(kt) : '';
      const td = kd ? tPdf(kd) : '';
      const title = tt && tt !== kt ? tt : locale === 'en' ? '' : a.t || '';
      const desc = td && td !== kd ? td : locale === 'en' ? '' : a.d || '';
      return {
        p: a.p,
        title: sanitizePdfText(title),
        desc: sanitizePdfText(desc),
        ref: art(a.r),
      };
    })
    .filter((a) => a.title || a.desc)
    .sort((x, y) => (prioOrder[x.p] ?? 9) - (prioOrder[y.p] ?? 9));
  const flagIds = [...(model.flags || [])];
  const flags = flagIds.map((f) => sanitizePdfText(privacyCheckpointLabel(f))).filter(Boolean);
  const ropa =
    model.ropa && model.ropa.regime !== 'unresolved'
      ? {
          regime: model.ropa.regime,
          // Only an answer states whether the processing is entered in the record.
          declared: answers['nachweis-1'] ? model.ropa.summary?.registerDeclared : undefined,
          documented: model.ropa.summary?.counts?.documented || 0,
          relevant: model.ropa.summary?.relevant || 0,
          fields: model.ropa.fields.map((f) => {
            const l = localizeRopaField(f, (k, p) => tPdf(k, p));
            return {
              label: sanitizePdfText(l.label || f.id),
              article: art(f.article),
              values: (l.values || []).map((v) => sanitizePdfText(v)),
              note: sanitizePdfText(l.note || ''),
              status: f.status,
              statusLabel: sanitizePdfText(tPdf(ROPA_STATUS_KEYS[f.status] || ROPA_STATUS_KEYS.gap)),
            };
          }),
        }
      : null;
  let legalSources = [];
  try {
    legalSources = resolveGdprLegalStatus(toGdprLegalCalendarDate(pdfNow())).sources || [];
  } catch {
    legalSources = [];
  }
  const sources = legalSources.map((s) => {
    const loc = localizeLegalSource(s, legalSourceVersionLabel(s.version, locale), locale);
    return {
      id: loc.id,
      title: sanitizePdfText(loc.title),
      authority: sanitizePdfText(loc.authority),
      version: sanitizePdfText(loc.version),
      published: iso(s.publicationDate || s.decisionDate || s.adoptionDate),
      checked: iso(s.verification?.verifiedAt || s.verifiedAt),
      url: /^https:\/\//.test(String(s.url || '')) ? s.url : '',
      checksum: String(s.sha256 || '').replace(/^sha256:/, ''),
      artifacts: (s.integrityArtifacts || s.artifacts || [])
        .filter((a) => /^https:\/\//.test(String(a.artifactUrl || a.url || '')))
        .map((a) => ({
          title: sanitizePdfText(localizeArtifactTitle(a.title || a.id, locale)),
          url: a.artifactUrl || a.url,
          checksum: String(a.sha256 || '').replace(/^sha256:/, ''),
        })),
    };
  });
  const measureItems = Array.isArray(model.measures?.items) ? model.measures.items : [];
  const project = getState('project') || {};
  const risk = hasData
    ? model.breakdown?.effectiveRiskLevel || model.breakdown?.processingRiskLevel || ''
    : '';
  const legalStatus = model.provenance?.legalStatus || null;
  const mussReview = dpia?.mussListeReview || null;
  const [progress, completion] = hasData
    ? gdprCompletionRows(
        getState('gdpr') || {},
        readGdprV2Answers().answers,
        model.breakdown,
        locale,
        extras,
      ).map((row) => [row.map(sanitizePdfText)])
    : [[], []];
  return {
    model,
    progress,
    completion,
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
    hasData,
    counts,
    commentCount: Object.values(comments).filter((c) => String(c || '').trim()).length,
    dpia,
    status: hasData ? dpia?.status || '' : '',
    verdict: verdict
      ? {
          label: sanitizePdfText(verdict.label),
          short: sanitizePdfText(verdict.short || ''),
          inPlace: !!verdict.inPlace,
          expl: sanitizePdfText(verdict.explanation || ''),
        }
      : null,
    basisCitation: sanitizePdfText(basisCitation),
    listedCase,
    caseTitle,
    mussHit,
    mussReview,
    mussVersion: DSK_MUSS_LIST_VERSION,
    wp,
    wpMet,
    wpScore: Number.isFinite(Number(dpia?.wpScore)) ? Number(dpia.wpScore) : null,
    thr: [WP248_DSFA_THRESHOLD, WP248_DSFA_RECOMMEND],
    muss,
    content,
    otherDsfa,
    dsfaCount: dsfaSec?.rows.length || 0,
    dsfaIndex: Math.max(
      0,
      visibleSections.findIndex((s) => s.key === 'dsfa'),
    ),
    sections,
    allSections: visibleSections,
    secStats,
    risk,
    riskNotes: hasData
      ? gdprRiskNoteKeys(model.breakdown, answers).map((key) => sanitizePdfText(tPdf(key)))
      : [],
    riskLabel: risk ? sanitizePdfText(riskLevelLabel(risk)) : '',
    riskName: sanitizePdfText(gdprRiskRowLabel(model.breakdown, locale)),
    actions,
    flags,
    ropa,
    fria: model.fria || { applicable: false, pending: false },
    measures: model.measures || null,
    measureItems,
    sources,
    legal: {
      pack: legalStatus
        ? sanitizePdfText(contentVersionLabel(legalStatus.packVersion, locale))
        : '',
      count: legalStatus?.sourceCount ?? sources.length,
      verified: iso(legalStatus?.lastVerifiedAt),
      fingerprint: verificationCode(model.provenance?.fingerprint) || '',
      mussOn: model.provenance?.mussListeEnabled !== false,
      basisVal: LG('metaLegalBasisValue', locale),
    },
  };
}

// ============================================================================
// TEXT LOGIC
// ============================================================================

function keySentence(D, locale) {
  if (!D.hasData) return T('keyNoData', locale);
  if (D.status === 'required' && D.basisCitation)
    return T(
      'keyRequired',
      locale,
      D.basisCitation,
      D.verdict?.inPlace ? T('keyInPlace', locale) : '',
      D.counts.answered,
      D.counts.total,
    );
  return T(
    'keyStatus',
    locale,
    D.verdict?.label || D.status || exportEmptyValue(locale),
    D.basisCitation || exportEmptyValue(locale),
    D.counts.answered,
    D.counts.total,
  );
}

/** "Privacy risk: Not evaluated because ..."; the first note is the reason. */
const riskSentence = (D) => (D.riskNotes[0] ? riskText(D, D.riskNotes[0]) : '');
/** "Privacy risk: Medium", while questions are open "Provisional privacy risk: Medium". */
const riskText = (D, value) => `${D.riskName}: ${value}`;

const wpTag = (st) =>
  st === 'yes' || st === 'derived'
    ? TAG_STYLES.warn
    : st === 'open' || !st
      ? TAG_STYLES.neutral
      : TAG_STYLES.ok;
function wpText(st, locale) {
  return st === 'yes' || st === 'derived'
    ? T('yes', locale)
    : st === 'no'
      ? T('no', locale)
      : st === 'na'
        ? T('na', locale)
        : T('open', locale);
}
/** Why the must-list has no result yet or cannot have one here; '' once it is fully reviewed. */
function mussGap(D, locale) {
  const review = D.mussReview;
  if (!D.legal.mussOn) return T('frMussOff', locale);
  if (!review || review.complete) return '';
  if (!review.manualRequired) return T('mussOpen', locale, review.reviewed, review.total);
  return T(
    review.reason === 'sector-jurisdiction-unresolved' ? 'mussUnresolved' : 'mussAuthority',
    locale,
  );
}
function friaBridge(D) {
  return (
    ['required', 'presumed-required'].includes(D.status) && (D.fria.applicable || D.fria.pending)
  );
}
const showContent = (D) =>
  D.content.length && ['required', 'presumed-required', 'recommended'].includes(D.status);

// ============================================================================
// COVER PAGE
// ============================================================================

function drawCover(doc, D, logoImage) {
  const { locale } = R;
  const pct = D.counts.total ? Math.round((D.counts.answered / D.counts.total) * 100) : null;
  const tags = [];
  if (!D.hasData) tags.push({ label: T('chipNoData', locale), style: TAG_STYLES.neutral });
  else {
    tags.push(
      pct === 100
        ? { label: T('chipComplete', locale), style: TAG_STYLES.ok }
        : { label: T('chipProgress', locale, pct ?? 0), style: TAG_STYLES.warn },
    );
    if (D.verdict)
      tags.push({
        label: D.verdict.label,
        style: D.verdict.inPlace
          ? TAG_STYLES.ok
          : D.status === 'required'
            ? TAG_STYLES.bad
            : TAG_STYLES.warn,
      });
    if (D.risk)
      tags.push({
        label: riskText(D, D.riskLabel),
        style: RISK_TAG[D.risk] || TAG_STYLES.neutral,
      });
  }
  const blocks = [
    coverTagsBlock(doc, L('coverStatus', locale), tags, R.config),
    coverTextBlock(
      doc,
      T('coverKey', locale),
      // The cover names the reason next to the level; the summary carries every note.
      [keySentence(D, locale), D.risk === 'not-evaluated' ? riskSentence(D) : '']
        .filter(Boolean)
        .join(' '),
    ),
  ];
  if (D.hasData) {
    const high = D.actions.filter((a) => a.p === 'high').length;
    blocks.push(
      coverKpiBlock(doc, L('coverKpis', locale), [
        {
          value: `${pct ?? 0}${locale === 'en' ? '%' : ' %'}`,
          label: T('kpiAnswered', locale),
          qual: T('kpiAnsweredQual', locale, D.counts.answered, D.counts.total),
        },
        ...(D.status === 'not-applicable'
          ? []
          : [
              {
                value: String(D.wpMet.length),
                label: T('kpiWp', locale),
                qual: [
                  T('kpiWpQual', locale),
                  R.plan.has('dpia') && T('kpiWpRef', locale, R.plan.numbers.dpia),
                ]
                  .filter(Boolean)
                  .join(', '),
              },
            ]),
        {
          value: String(D.actions.length),
          label: T('kpiActions', locale),
          qual: T('kpiActionsQual', locale, high),
        },
        {
          value: String(D.flags.length),
          label: T('kpiFlags', locale),
          qual: T('kpiFlagsQual', locale),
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
      [T('dcBasis', locale), D.legal.basisVal],
      ...D.completion,
      ...(R.plan.has('release') ? releaseRows(locale) : []),
    ]),
  );
  // The entries lead to the chapter on the determination.
  if (R.plan.has('dpia') && (D.listedCase || D.mussHit.length || D.wpMet.length)) {
    const first = (D.listedCase ? 1 : 0) + Math.min(2, D.mussHit.length);
    const rows = [
      ...(D.listedCase
        ? [
            {
              title: T('trigCase', locale, D.listedCase.replace(/ (DSGVO|GDPR)$/, ''), D.caseTitle),
              key: 'ch-dpia-result',
            },
          ]
        : []),
      ...D.mussHit.slice(0, 2).map((m) => ({
        title: `${T('trigMuss', locale, m.no)}: ${m.title}`,
        key: 'ch-dpia-muss',
      })),
      ...D.wpMet.slice(0, 4 - first).map((w) => ({
        title: `${T('trigWp', locale, w.id)}: ${w.label}`,
        key: `wp:${w.id}`,
      })),
    ];
    blocks.push(
      coverLinkListBlock(doc, T('coverTriggers', locale), rows, {
        accent: R.accent,
        locale,
        maxLines: 3,
        optional: 1,
      }),
    );
  }
  drawCoverFrame(doc, R.config, logoImage, {
    docType: LG('docType', locale),
    marginItems: [
      [L('metaAssessmentId', locale), idInMargin ? R.assessmentId : ''],
      [L('metaVersion', locale), `${R.versionLabel}, ${L('revisionWord', locale)} ${R.revision}`],
      [L('metaAsOf', locale), R.asOf],
    ],
    title: LG('title', locale),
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
  if (!D.hasData) return drawParagraph(doc, y, T('keyNoData', locale), { after: 0 });
  const crit = D.wpMet.length
    ? T(
        // "In addition" only after another ground.
        `resultCriteria${D.mussHit.length || D.listedCase ? '' : 'Only'}${D.wpMet.length === 1 ? 'One' : ''}`,
        locale,
        D.wpMet.length,
        D.wpMet.map((w) => `${w.label} (${w.id})`).join(', '),
      )
    : D.status === 'not-applicable'
      ? ''
      : T(
          D.wp.some((w) => w.status === 'open') ? 'resultNoCriteriaOpen' : 'resultNoCriteria',
          locale,
        );
  const trig = !D.mussHit.length
    ? ''
    : D.mussHit.length === 1
      ? T('resultTrigger', locale, D.mussHit[0].no, D.mussHit[0].title)
      : [
          T('resultTriggers', locale, D.mussHit.length, D.mussHit.map((m) => m.no).join(', ')),
          R.plan.has('dpia') && T('resultTriggersRef', locale, R.plan.numbers.dpia),
        ]
          .filter(Boolean)
          .join(' ');
  y = drawParagraph(doc, y, [keySentence(D, locale), trig, crit].filter(Boolean).join(' '), {
    after: D.riskNotes.length ? 2 : 4,
  });
  if (D.riskNotes.length)
    y = drawParagraph(
      doc,
      y,
      D.risk === 'not-evaluated'
        ? [riskSentence(D), ...D.riskNotes.slice(1)].join(' ')
        : [`${riskText(D, D.riskLabel)}.`, ...D.riskNotes].join(' '),
      { after: 4 },
    );
  y = navSubHead(doc, R, y, T('ch1b', locale), { key: 'ch-summary-actions', minAfter: 16 });
  if (D.actions.length) {
    const w = [22, 120, 32];
    y = drawBlockTable(doc, y, {
      cols: w.map((x) => ({ w: x })),
      head: TA('actCols', locale),
      rows: D.actions.map((a) => ({
        cells: [
          [
            cellTag(
              T(`prio.${a.p}`, locale) || String(a.p || ''),
              PRIO_TAG[a.p] || TAG_STYLES.neutral,
            ),
          ],
          [
            cellText(doc, a.title, w[1], { weight: 'bold' }),
            ...(a.desc ? [cellText(doc, a.desc, w[1], { gap: 0.4 })] : []),
          ],
          [cellText(doc, a.ref, w[2], { color: MUTED })],
        ],
      })),
    });
    y += 4;
  } else y = drawParagraph(doc, y, T('actNone', locale), { after: 4 });
  y = navSubHead(doc, R, y, T('ch1c', locale), { key: 'ch-summary-flags', minAfter: 12 });
  if (D.flags.length) {
    y = drawParagraph(doc, y, T('flagsIntro', locale), { size: 8, color: MUTED, after: 1.5 });
    y = drawBullets(doc, y, D.flags, { after: 1.5 });
    if (R.plan.has('measures') && D.measureItems.length) {
      y = drawLinkRun(
        doc,
        y,
        T('measuresLinked', locale),
        D.measureItems.map((m) => ({
          text: String(m.id),
          key: `msr:${m.id}`,
          pair: { type: 'o2m', a: 'ch-summary-flags', b: `msr:${m.id}` },
        })),
        { accent: R.accent },
      );
      y += 2;
    }
  } else y = drawParagraph(doc, y, T('flagsNone', locale), { after: 2 });
  if (R.plan.has('measures'))
    y = drawParagraph(doc, y, T('measuresFlowLink', locale, R.plan.numbers.measures), {
      size: 8,
      after: 3,
    });
  else y += 2;
  y = navSubHead(doc, R, y, T('ch1d', locale), { key: 'ch-summary-limits', minAfter: 10 });
  const limits = [
    T('limitsBody', locale),
    showContent(D) && T(R.plan.has('dpia') ? 'limitsDpiaContents' : 'limitsDpia', locale),
    R.plan.has('ropa') && T('limitsRopa', locale),
  ];
  return drawParagraph(doc, y, limits.filter(Boolean).join(' '), { after: 0 });
}

function drawScope(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'scope', T('ch2', locale));
  const rows = [
    [T('sysName', locale), D.sys.name],
    [T('sysOwner', locale), D.sys.owner],
    [T('sysType', locale), D.sys.types],
    [T('sysPhase', locale), D.sys.phase],
    [T('sysUsers', locale), D.sys.users],
    [T('sysIds', locale), [D.sys.appId, D.sys.grc].filter(Boolean).join(', ')],
    [T('sysDesc', locale), D.sys.desc],
    [T('sysCerts', locale), D.sys.certs],
  ].filter(([, v]) => String(v || '').trim());
  if (rows.length) {
    y = navSubHead(doc, R, y, T('ch2a', locale), { key: 'ch-scope-system', minAfter: 24 });
    y = drawKvTable(doc, y, rows, { labelW: 44 }) + 5;
  }
  y = navSubHead(doc, R, y, T('ch2b', locale), { key: 'ch-scope-frame', minAfter: 24 });
  const rv = D.mussReview;
  const sector = (key) => T(`frSector.${key === 'public' ? 'public' : 'nonPublic'}`, locale);
  y = drawKvTable(
    doc,
    y,
    [
      [T('frBasis', locale), T('frBasisVal', locale)],
      [T('frWp', locale), T('frWpVal', locale, D.thr[0], D.thr[1])],
      [
        T('frMuss', locale),
        rv?.total
          ? T(
              'frMussVal',
              locale,
              D.mussVersion || exportEmptyValue(locale),
              sector(rv.sector),
              rv.reviewed,
              rv.total,
            )
          : mussGap(D, locale) || (rv ? '' : T('frMussValShort', locale, D.mussVersion)),
      ],
      [
        T('frPack', locale),
        D.legal.pack ? T('frPackVal', locale, D.legal.pack, D.legal.count, D.legal.verified) : '',
      ],
    ].filter(([, v]) => v),
    { labelW: 44 },
  );
  y += 5;
  if (D.hasData) {
    y = navSubHead(doc, R, y, T('ch2c', locale), { key: 'ch-scope-basis', minAfter: 14 });
    y = drawParagraph(
      doc,
      y,
      T('basisBody', locale, D.counts.answered, D.counts.total, D.commentCount, R.asOfDate),
      { after: 2 },
    );
    // Three scales: processing status, risk level, criterion value
    y = drawParagraph(doc, y, LG('scaleNote', locale), { size: 8, color: MUTED, after: 4 });
  }
  y = navSubHead(doc, R, y, T('ch2d', locale), { key: 'ch-scope-limits', minAfter: 20 });
  y = drawParagraph(doc, y, `${T('notStatedIntro', locale)}:`, { after: 1 });
  return drawBullets(doc, y, TA('notStated', locale), { after: 0 });
}

function qaRows(doc, rows, w, locale, { anchorPrefix = 'q:' } = {}) {
  return rows.map((p) => ({
    anchor: anchorPrefix ? `${anchorPrefix}${p.id}` : null,
    cells: [
      [cellText(doc, p.num, w[0], { color: MUTED })],
      [
        cellText(doc, p.question, w[1]),
        ...(p.comment ? [cellText(doc, p.comment, w[1], { color: MUTED, gap: 0.9 })] : []),
      ],
      [
        p.answer
          ? cellText(doc, p.answer, w[2], { weight: 'bold' })
          : cellText(doc, T('ansOpen', locale), w[2], { color: MUTED }),
      ],
      [cellText(doc, p.ref, w[3], { color: MUTED })],
    ],
  }));
}

function drawDpia(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'dpia', T('ch3', locale));
  if (D.status === 'not-applicable') {
    y = navSubHead(doc, R, y, T('ch3c', locale), { key: 'ch-dpia-result', minAfter: 14 });
    y = drawParagraph(doc, y, D.verdict.label, { weight: 'bold', after: 1 });
    return drawParagraph(doc, y, D.verdict.expl, { after: 0 });
  }
  const intro = [
    T('dpiaIntro', locale),
    R.plan.has('answers') && T('dpiaOnce', locale, R.plan.numbers.answers),
  ];
  y = drawParagraph(doc, y, intro.filter(Boolean).join(' '), { size: 8, color: MUTED, after: 3 });
  y = navSubHead(doc, R, y, T('ch3a', locale), { key: 'ch-dpia-wp', minAfter: 40 });
  const w = [10, 116, 30, 18];
  y = drawBlockTable(doc, y, {
    cols: w.map((x, i) => ({ w: x, align: i === 3 ? 'right' : 'left' })),
    head: TA('wpCols', locale),
    rows: D.wp.map((r) => ({
      anchor: `wp:${r.id}`,
      cells: [
        [cellText(doc, r.id, w[0], { color: MUTED })],
        [
          cellText(doc, r.label, w[1]),
          ...(r.derived.length
            ? [
                cellText(doc, T('wpDerivedFrom', locale, r.derived.join('; ')), w[1], {
                  color: MUTED,
                  gap: 0.4,
                }),
              ]
            : []),
          ...(r.comment ? [cellText(doc, r.comment, w[1], { color: MUTED, gap: 0.9 })] : []),
        ],
        [cellTag(wpText(r.status, locale), wpTag(r.status))],
        [cellText(doc, String(r.weight), w[3], { color: MUTED })],
      ],
    })),
  });
  y += 2;
  y = drawParagraph(
    doc,
    y,
    T(D.wpMet.length === 1 ? 'wpSumOne' : 'wpSum', locale, D.wpMet.length, D.wpScore ?? 0, D.thr[0], D.thr[1]),
    { size: 8, after: 5 },
  );
  y = navSubHead(doc, R, y, T('ch3b', locale), { key: 'ch-dpia-muss', minAfter: 30 });
  if (D.muss.length) {
    y = drawParagraph(doc, y, T('mussIntro', locale, D.mussVersion || exportEmptyValue(locale)), {
      size: 8,
      color: MUTED,
      after: 2.5,
    });
    const wm = [10, 130, 34];
    y = drawBlockTable(doc, y, {
      cols: wm.map((x) => ({ w: x })),
      head: TA('mussCols', locale),
      rows: D.muss.map((m) => ({
        anchor: `q:${m.id}`,
        cells: [
          [cellText(doc, m.no, wm[0], { color: MUTED })],
          [
            cellText(doc, m.question, wm[1]),
            ...(m.comment ? [cellText(doc, m.comment, wm[1], { color: MUTED, gap: 0.6 })] : []),
          ],
          [
            cellTag(
              m.raw === 'yes'
                ? T('mussHit', locale)
                : m.raw === 'no'
                  ? T('mussNo', locale)
                  : T('open', locale),
              m.raw === 'yes'
                ? TAG_STYLES.warn
                : m.raw === 'no'
                  ? TAG_STYLES.ok
                  : TAG_STYLES.neutral,
            ),
          ],
        ],
      })),
    });
    y += 5;
  } else y = drawParagraph(doc, y, mussGap(D, locale), { after: 5 });
  y = navSubHead(doc, R, y, T('ch3c', locale), { key: 'ch-dpia-result', minAfter: 24 });
  if (D.verdict) {
    y = drawParagraph(doc, y, D.verdict.label, { weight: 'bold', after: 1 });
    if (D.verdict.expl) y = drawParagraph(doc, y, D.verdict.expl, { after: 2 });
  }
  y = drawParagraph(doc, y, T('deriveIntro', locale), { size: 8, color: MUTED, after: 1 });
  const steps = [
    ...(D.listedCase ? [T('derive.art35', locale, D.listedCase)] : []),
    D.mussHit.length
      ? T(
          'derive.muss',
          locale,
          D.mussHit.length <= 2
            ? D.mussHit.map((m) => `${T('noShort', locale)} ${m.no}, ${m.title}`).join('; ')
            : T(
                'derive.mussMany',
                locale,
                D.mussHit.length,
                D.mussHit.map((m) => m.no).join(', '),
              ),
        )
      : mussGap(D, locale)
        ? T('derive.muss', locale, mussGap(D, locale).replace(/\.$/, ''))
        : T('derive.mussNone', locale),
    T('derive.wp', locale, D.wpMet.length, D.wpScore ?? 0),
    T(
      'derive.result',
      locale,
      D.verdict
        ? `${D.verdict.label}${D.basisCitation ? ` (${D.basisCitation})` : ''}`
        : D.status || exportEmptyValue(locale),
    ),
  ];
  y = drawBullets(doc, y, steps, { after: 3 });
  if (D.otherDsfa.length) {
    y = drawMinorHead(doc, y, T('otherQs', locale), 40);
    const wq = [9, 93, 36, 36];
    y = drawBlockTable(doc, y, {
      cols: wq.map((x) => ({ w: x })),
      head: TA('ansCols', locale),
      rows: qaRows(doc, D.otherDsfa, wq, locale),
    });
    y += 5;
  }
  if (showContent(D)) {
    y = navSubHead(doc, R, y, T('ch3d', locale), { key: 'ch-dpia-content', minAfter: 40 });
    y = drawParagraph(doc, y, T('minIntro', locale), { size: 8, color: MUTED, after: 2.5 });
    const wc = [14, 132, 28];
    y = drawBlockTable(doc, y, {
      cols: wc.map((x) => ({ w: x })),
      head: TA('minCols', locale),
      rows: D.content.map((c) => ({
        anchor: `q:${c.id}`,
        cells: [
          [cellText(doc, `lit. ${c.id.slice(-1)}`, wc[0], { color: MUTED })],
          [
            cellText(
              doc,
              c.question.replace(/^(DSFA-Mindestinhalt|DPIA minimum content):\s*/, ''),
              wc[1],
            ),
            ...(c.comment ? [cellText(doc, c.comment, wc[1], { color: MUTED, gap: 0.9 })] : []),
          ],
          [
            cellTag(
              c.raw === 'yes'
                ? T('minPresent', locale)
                : c.raw === 'no'
                  ? T('minMissing', locale)
                  : T('open', locale),
              c.raw === 'yes'
                ? TAG_STYLES.ok
                : c.raw === 'no'
                  ? TAG_STYLES.bad
                  : TAG_STYLES.neutral,
            ),
          ],
        ],
      })),
    });
    y += 5;
  }
  if (friaBridge(D)) {
    const friaStart = resolveFriaStart(toEuAiActLegalCalendarDate(pdfNow()), getState('aiact') || {});
    y = navSubHead(doc, R, y, T('ch3e', locale), { key: 'ch-dpia-fria', minAfter: 12 });
    y = drawParagraph(
      doc,
      y,
      D.fria.applicable && friaStart.designChangeOnly
        ? tPdf('fria.transition')
        : T(
            !D.fria.applicable
              ? 'friaBridgePending'
              : friaStart.applies
                ? 'friaBridgeApplicable'
                : 'friaBridgeApplicableLater',
            locale,
            pdfDay(friaStart.date, locale),
          ),
      { after: 0 },
    );
  }
  return y;
}

function drawRopa(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'ropa', T('ch4', locale));
  y = drawParagraph(doc, y, `${T('ropaIntro', locale)} ${T('ropaNotRegister', locale)}`, {
    after: 2,
  });
  const regime = D.ropa.regime === 'art30-2' ? 'ropaRegime.processor' : 'ropaRegime.controller';
  const declared =
    D.ropa.declared === true
      ? T('ropaDeclared', locale)
      : D.ropa.declared === false
        ? T('ropaNotDeclared', locale)
        : '';
  y = drawParagraph(doc, y, [T(regime, locale), declared].filter(Boolean).join(' '), {
    size: 8,
    color: MUTED,
    after: 3,
  });
  y = drawParagraph(doc, y, T('ropaCount', locale, D.ropa.documented, D.ropa.relevant), {
    weight: 'bold',
    after: 2,
  });
  const w = [46, 64, 64];
  return drawBlockTable(doc, y, {
    cols: w.map((x) => ({ w: x })),
    head: TA('ropaCols', locale),
    rows: D.ropa.fields.map((f) => ({
      cells: [
        [
          cellText(doc, f.label, w[0]),
          cellText(doc, f.article, w[0], { color: MUTED, gap: 0.4 }),
          cellText(doc, f.statusLabel, w[0], { gap: 0.4 }),
        ],
        f.values.length
          ? f.values.map((v, i) => cellText(doc, v, w[1], { gap: i ? 0.8 : 0 }))
          : [cellText(doc, T('ropaNothing', locale), w[1], { color: MUTED })],
        [
          f.status === 'documented'
            ? cellText(doc, T('ropaDocumented', locale), w[2], { color: MUTED })
            : cellText(doc, f.note || f.statusLabel, w[2]),
        ],
      ],
    })),
  });
}

function drawAnswers(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'answers', T('ch5', locale));
  // The questions on the DPIA stand in their own chapter; without it they are part of the answers.
  const dpia = R.plan.numbers.dpia;
  const sections = dpia ? D.sections : D.allSections;
  const intro = [T('ansIntro', locale), dpia && T('ansDpia', locale, dpia)];
  y = drawParagraph(doc, y, intro.filter(Boolean).join(' '), { size: 8, color: MUTED, after: 3 });
  y = navSubHead(doc, R, y, T('ch5a', locale), { key: 'ch-answers-overview', minAfter: 30 });
  const riskOf = (key) => {
    const level = D.secStats[key]?.riskLevel;
    return level && level !== 'low' ? sanitizePdfText(riskLevelLabel(level)) : '';
  };
  const ovRow = (key, title, target) => {
    const st = D.secStats[key] || {};
    const open = (st.total || 0) - (st.answered || 0);
    const notes =
      [
        riskOf(key) ? T('ovRisk', locale, riskOf(key)) : '',
        open > 0 ? T('ovOpen', locale, open) : '',
      ]
        .filter(Boolean)
        .join(', ') || T('ovNone', locale);
    return {
      title,
      target,
      answered: T('ovAnswered', locale, st.answered || 0, st.total || 0),
      na: String(st.na || 0),
      notes,
    };
  };
  const ovRows = sections.map((s) => ovRow(s.key, s.title, `sec:${s.key}`));
  const dsfaPos = dpia && D.dsfaCount ? Math.min(D.dsfaIndex, ovRows.length) : -1;
  if (dsfaPos >= 0) ovRows.splice(dsfaPos, 0, ovRow('dsfa', T('dsfaAreaTitle', locale), 'ch-dpia'));
  const wo = [62, 26, 24, 48, 14];
  y = drawBlockTable(doc, y, {
    cols: wo.map((x, i) => ({ w: x, align: i === 2 || i === 4 ? 'right' : 'left' })),
    head: TA('ovCols', locale),
    accent: R.accent,
    rows: ovRows.map((r) => ({
      cells: [
        [cellText(doc, r.title, wo[0])],
        [cellText(doc, r.answered, wo[1])],
        [cellText(doc, r.na, wo[2])],
        [cellText(doc, r.notes, wo[3], { color: MUTED })],
        [
          cellPage(r.target, {
            locale,
            pair: { type: 'nav', a: 'ch-answers-overview', b: r.target },
          }),
        ],
      ],
    })),
  });
  y += 6;
  const w = [9, 93, 36, 36];
  sections.forEach((s, si) => {
    y = navSubHead(doc, R, y, s.title, { key: `sec:${s.key}`, minAfter: 40, toc: false });
    y = drawBlockTable(doc, y, {
      cols: w.map((x) => ({ w: x })),
      head: TA('ansCols', locale),
      rows: qaRows(doc, s.rows, w, locale),
    });
    y += 5;
    if (dsfaPos >= 0 && si === dsfaPos - 1) y = drawDsfaPointer(doc, D, y);
  });
  if (dsfaPos >= 0 && dsfaPos >= sections.length) y = drawDsfaPointer(doc, D, y);
  return y;
}

/** Reference instead of printing the DPIA questions a second time. */
function drawDsfaPointer(doc, D, y) {
  const { locale } = R;
  y = navSubHead(doc, R, y, T('dsfaAreaTitle', locale), { minAfter: 16 });
  const lines = v2Wrap(doc, T('ansDsfa', locale, D.dsfaCount, R.plan.numbers.dpia), CW - 40, 8);
  if (y + lines.length * 4 > 273) y = newPage(doc);
  v2Lines(doc, lines, ML, y, 8, 'normal', INK);
  const base = y + 4 * 0.74;
  const rw = drawInlineLink(doc, T('ansDsfaLink', locale, R.plan.numbers.dpia), XR, base, 'ch-dpia', {
    align: 'right',
    accent: R.accent,
    pair: { type: 'nav', a: 'ch-answers', b: 'ch-dpia' },
  });
  arrowRight(doc, XR - rw - 4.8, y + 2, 3.2, R.accent);
  return y + lines.length * 4 + 6;
}

/** Plausibility notes supplied by src/ui-v2 (notes only, texts already localised). */
function drawExtraPlausibility(doc, data, y) {
  y = chapter(doc, y, 'plausibility', sanitizePdfText(data.title));
  if (data.intro) y = drawParagraph(doc, y, data.intro, { size: 8, color: MUTED, after: 2 });
  return drawBullets(doc, y, data.items, { after: 3 });
}

/** Obligations by role supplied by src/ui-v2 (texts already localised). */
function drawExtraObligations(doc, data, y) {
  const { locale } = R;
  y = chapter(doc, y, 'roles', sanitizePdfText(data.title));
  if (data.intro) y = drawParagraph(doc, y, data.intro, { size: 8, color: MUTED, after: 2 });
  if (data.roleLine) y = drawParagraph(doc, y, data.roleLine, { weight: 'bold', after: 3 });
  const w = [76, 32, 66];
  data.blocks.forEach((block) => {
    y = drawMinorHead(doc, y, `${block.title}${block.article ? ` (${block.article})` : ''}`, 20);
    if (block.state) y = drawParagraph(doc, y, block.state, { size: 8, color: MUTED, after: 1.5 });
    if ((block.reqs || []).length) {
      y = drawBlockTable(doc, y, {
        cols: w.map((x) => ({ w: x })),
        head: TA('rolesCols', locale),
        rows: block.reqs.map((req) => {
          const style = REQ_TAG[req.state] || REQ_TAG.open;
          return {
            cells: [
              [cellText(doc, req.text, w[0])],
              [cellText(doc, req.anchor || '', w[1], { color: MUTED })],
              [
                cellTag(sanitizePdfText(gdprRequirementStateLabel(req.state, locale)), style),
                ...(req.evidence
                  ? [cellText(doc, req.evidence, w[2], { color: MUTED, gap: 0.6 })]
                  : []),
              ],
            ],
          };
        }),
      });
    }
    y += 4;
  });
  return y;
}

/** Overlapping regulation by the EU AI Act and the GDPR, supplied by src/ui-v2. */
function drawExtraCrosswalk(doc, data, y) {
  const { locale } = R;
  y = chapter(doc, y, 'crosswalk', sanitizePdfText(data.title));
  if (data.intro) y = drawParagraph(doc, y, data.intro, { size: 8, color: MUTED, after: 2 });
  if (data.summary) y = drawParagraph(doc, y, data.summary, { after: 3 });
  const w = [44, 65, 65];
  return drawBlockTable(doc, y, {
    cols: w.map((x) => ({ w: x })),
    head: TA('crossCols', locale),
    rows: data.rows.map((row) => ({
      cells: [
        [cellText(doc, row.label, w[0], { weight: 'bold' })],
        [cellText(doc, row.aiLine || '', w[1])],
        [
          cellText(doc, row.gdprLine || '', w[2]),
          ...(row.note ? [cellText(doc, row.note, w[2], { color: MUTED, gap: 0.6 })] : []),
        ],
      ],
    })),
  });
}

function drawMeasures(doc, D, y) {
  const { locale } = R;
  y = chapter(doc, y, 'measures', T('chMeasures', locale));
  if (D.measureItems.length)
    y = drawParagraph(doc, y, T('measuresIntro', locale, R.asOfDate), {
      size: 8,
      color: MUTED,
      after: 2,
    });
  const back = T('ch1c', locale);
  setFont(doc, 'normal', 8);
  return drawMeasureRegisterBody(doc, y, {
    locale,
    projection: D.measures,
    module: 'gdpr',
    accent: R.accent,
    refs: D.flags.length && R.plan.has('summary')
      ? {
          label: T('measuresBackCol', locale),
          width: Math.min(44, doc.getTextWidth(back) / 0.97 + 3.6),
          of: (m) => [
            {
              text: back,
              key: 'ch-summary-flags',
              pair: { type: 'm2o', a: `msr:${m.id}`, b: 'ch-summary-flags' },
            },
          ],
        }
      : null,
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
  return drawBlockTable(doc, y, {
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
}

function drawDocInfo(doc, D, y, context) {
  const { locale } = R;
  y = appendix(doc, y, 'docInfo', L('secDocInfo', locale));
  const lg = D.legal;
  const rows = [
    [tFor('v2.berichte.included', locale), R.plan.included],
    [L('metaVersion', locale), `${R.versionLabel}, ${L('revisionWord', locale)} ${R.revision}`],
    [T('infoPack', locale), lg.fingerprint],
    [T('infoLegal', locale), lg.pack ? T('frPackVal', locale, lg.pack, lg.count, lg.verified) : ''],
    [T('infoBasis', locale), lg.basisVal],
    [L('metaTemplate', locale), GDPR_REPORT_V3_TEMPLATE_VERSION],
    [L('docInfoLanguage', locale), locale === 'de' ? 'Deutsch' : 'English'],
    [L('metaExportDate', locale), R.asOf],
    ...D.progress,
    ...D.completion,
    ...docInfoIdentifierRows(locale, context.identifiers),
    ...(R.plan.has('measures')
      ? measureTraceRows(D.measures, locale, L('docInfoMeasureTrace', locale))
      : []),
  ];
  if (!lg.mussOn) rows.push([T('frMuss', locale), T('infoMussOff', locale)]);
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
  return drawApprovalBody(doc, y, { locale: R.locale, variant: 'result' });
}

/** Chapters of the report with content (export/report-sections.js), from the data of the report. */
function presentSections(D, extras, locale) {
  return [
    'summary',
    'scope',
    D.hasData && 'dpia',
    D.hasData && D.ropa && 'ropa',
    D.hasData && 'answers',
    extras?.plausibility?.items?.length && 'plausibility',
    extras?.obligations && 'roles',
    extras?.crosswalk?.rows?.length && 'crosswalk',
    (D.measureItems.length || D.measures?.availability?.complete === false) && 'measures',
    releaseRows(locale).length && 'release',
    D.sources.length && 'sources',
    'approval',
  ].filter(Boolean);
}
/** The model of the report; without answers it draws no conclusions. */
function reportModel(locale, options, extras) {
  const model = buildGdprV2Model(locale, options);
  if (extras?.noAnswers) {
    model.breakdown = null;
    model.dpia = null;
    model.flags = new Set();
    model.actions = [];
  }
  return model;
}
/** The same for the choice of the contents, before a report is made. */
export function presentGdprSections(locale, options = {}) {
  const extras = options.v2Extras;
  setPdfLangCtx(locale);
  try {
    const model = reportModel(locale, options, extras);
    return presentSections(buildData(model, locale, extras), extras, locale);
  } finally {
    setPdfLangCtx(null);
  }
}

// ============================================================================
// MAIN ENTRY
// ============================================================================

/**
 * Additions of the interface, every text already in the language of the report.
 * @typedef {object} GdprReportExtras
 * @property {boolean} [noAnswers] no answer yet: the report states no verdict
 * @property {string} [levelThen] risk level at the completion where changed rules give another one for
 *   the same answers; the result is then still to be confirmed
 * @property {{ title: string, intro?: string, roleLine: string, blocks: { title: string,
 *   article: string, state: string, reqs: { text: string, state: string, evidence: string,
 *   anchor: string }[] }[] }} [obligations] `state` of a requirement: a GDPR_CONTROL_STATUS or
 *   'evidence-missing' (reported without its evidence); no blocks outside the scope of the GDPR
 * @property {{ title: string, intro: string, items: string[] }} [plausibility] notes only, never part
 *   of the verdict
 * @property {{ title: string, intro: string, summary: string,
 *   rows: { label: string, aiLine: string, gdprLine: string, note: string }[] }} [crosswalk]
 */

/**
 * Builds the GDPR report and triggers the download.
 * Byte mode (`returnBytes`) for evidence bundles: /CreationDate and /ID
 * pinned, all time values via pdfNow().
 *
 * @param {string} [lang='de'] - target language 'de' | 'en'
 * @param {{ returnBytes?: boolean, now?: Date, fileId?: string, measureItems?: object[], measureSnapshot?: object, layoutLog?: boolean, onProtocol?: Function, v2Extras?: GdprReportExtras, sections?: string[]|null }} [options]
 *   `sections`: chosen chapters (export/report-sections.js), without a choice every one with content
 * @returns {Promise<void|Uint8Array>}
 */
export async function generateGdprReportV3(lang = 'de', options = {}) {
  const locale = ['de', 'en'].includes(lang) ? lang : 'de';
  const returnBytes = options.returnBytes === true;
  setPdfLangCtx(locale);
  try {
    if (!returnBytes && options.skipFreshnessFlush !== true) {
      await flushExportState('gdpr-pdf-v2');
    }
    const { jsPDF } = await loadJsPdf();
    const doc = createReportDoc(jsPDF, { layoutLog: options.layoutLog === true });
    const config = buildReportConfig('gdpr');
    config.locale = locale;
    const sysData = getSystemData();
    const assessmentId = resolveExportAssessmentId({ now: pdfNow() });
    const extras = options.v2Extras;
    const model = reportModel(locale, options, extras);
    const glyphStats = countPdfTextReplacements(sysData, assessmentId, model);
    applyReportMetadata(doc, config, {
      title: LG('title', locale),
      docType: LG('docType', locale),
      assessmentId,
    });
    let logoImage = null;
    try {
      const svg = getLogoSvg();
      if (svg) logoImage = await svgToPng(svg);
    } catch {
      logoImage = null;
    }
    const D = buildData(model, locale, extras);
    const plan = chapterPlan('gdpr', presentSections(D, extras, locale), options.sections, locale);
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
      flow: !D.hasData,
      plan,
    };

    drawCover(doc, D, logoImage);
    doc.addPage();
    const tocPage = doc.getNumberOfPages();
    let y = 0;
    if (has('summary')) y = drawSummary(doc, D, y);
    if (has('scope')) y = drawScope(doc, D, y);
    if (has('dpia')) y = drawDpia(doc, D, y);
    if (has('ropa')) y = drawRopa(doc, D, y);
    if (has('answers')) y = drawAnswers(doc, D, y);
    if (has('plausibility')) y = drawExtraPlausibility(doc, extras.plausibility, y);
    if (has('roles')) y = drawExtraObligations(doc, extras.obligations, y);
    if (has('crosswalk')) y = drawExtraCrosswalk(doc, extras.crosswalk, y);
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
        (id) => T(id === 'summary' && !D.hasData ? 'guide.status' : `guide.${id}`, locale),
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
      reportKind: LG('docType', locale),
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
      title: LG('title', locale),
      docType: LG('docType', locale),
      assessmentId,
      now: options.now instanceof Date ? options.now : pdfNow(),
      fileId: options.fileId,
      onProtocol: options.onProtocol,
    });
    if (returnBytes) {
      const bytes = new Uint8Array(doc.output('arraybuffer'));
      assertPdfExportSize(bytes, 'GDPR PDF');
      return bytes;
    }
    downloadPdfDocument(
      doc,
      buildFilename(gdprReportModuleName({ locale }), 'pdf', { assessmentId }),
    );
    safeToast(pdfReadyMessage(locale), 'success');
    const glyphNotice = pdfGlyphReplacementNotice(glyphStats);
    if (glyphNotice) safeToast(glyphNotice, 'warning');
  } catch (err) {
    console.error('[RKF PDF V3] GDPR export failed:', err);
    if (!returnBytes) safeToast(pdfFailureMessage(err), 'error');
    throw err;
  } finally {
    setPdfLangCtx(null);
    R = null;
  }
}
