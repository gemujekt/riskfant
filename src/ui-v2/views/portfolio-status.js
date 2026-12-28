// Status of an assessment in the portfolio: "abgeschlossen" when every bundled module is
// complete, "in Bearbeitung" when at least one module has started, otherwise "nicht begonnen".
// The module rules are the shared portfolio readers (portfolio/progress-extract.js); the
// DSGVO-Check counts as complete once it is finalised, like its navigation entry ("Abgeschlossen").
// No store, no DOM: unit-tested.
import {
  activeThreatEntries,
  computeThreatProgress,
  computeEaiStatus,
  computeDsgvoStatus,
  computeRiskClass,
  isStoredCheckOpen,
} from '../../portfolio/progress-extract.js';
import { gpaiModelClass, openFacts } from '../../services/flowchart-engine.js';
import { storedAnswers } from '../../core/eu-ai-act-questionnaire-revision.js';
import { gdprFlatAnswersOf } from '../../core/gdpr-completion.js';
import { docFinalState, flatAnswers, overallProgress } from '../modules/dsgvo/engine.js';
import { generateScoreBreakdown } from '../../services/scoring.js';
import { dsfaBannerModel } from '../../steps/dsfa-presentation.js';
import { summarizeThreatAssessments } from '../../services/threat-assessment-status.js';

const NOT_STARTED = 'not_started';
const PARTIAL = 'partial';
const COMPLETE = 'complete';

/** Threat progress of one assessment document (reviewed / total of the visible population). */
export function threatProgressOf(doc) {
  return computeThreatProgress(doc && typeof doc === 'object' ? doc : null);
}

/**
 * Whether the threat analysis is complete: every threat decided and both risks of every relevant one
 * assessed. The same rule as its navigation entry and the overview card.
 * @param {object} [riskModel] model of the assessment; without one the installed model applies
 */
function threatStateOf(doc, riskModel) {
  const p = threatProgressOf(doc);
  if (!p.reviewed) return NOT_STARTED;
  if (p.reviewed < p.total) return PARTIAL;
  const { inherentOpen, residualOpen } = summarizeThreatAssessments(activeThreatEntries(doc), riskModel);
  return inherentOpen || residualOpen ? PARTIAL : COMPLETE;
}

/** State of each bundled module: { threatAnalysis, euAiAct, dsgvo } → not_started | partial | complete. */
export function moduleStatesOf(doc, modules = {}, riskModel = undefined) {
  const d = doc && typeof doc === 'object' ? doc : {};
  const out = {};
  if (modules.threatAnalysis) {
    out.threatAnalysis = threatStateOf(d, riskModel);
  }
  if (modules.euAiAct) {
    // A document that carries a risk class without a stored result (after a project file import)
    // is classified, so the check counts as complete, as in the row of the portfolio.
    const status = computeEaiStatus(d);
    out.euAiAct = status !== COMPLETE && euClassOf(d).cls ? COMPLETE : status;
  }
  if (modules.dsgvo) {
    const started = computeDsgvoStatus(d, null) !== NOT_STARTED;
    // An assessment changed after its completion is not "abgeschlossen". One rule with rail, hint,
    // overview card and report (engine.finalState: stored fingerprint and progress at completion).
    const final = docFinalState(d);
    const complete = final === 'done' || final === 'withOpen';
    out.dsgvo = complete ? COMPLETE : started || d.gdpr?.finalizedAt ? PARTIAL : NOT_STARTED;
  }
  return out;
}

/** complete | active | new for one assessment document. */
export function assessmentStateOf(doc, modules = {}, riskModel = undefined) {
  const states = Object.values(moduleStatesOf(doc, modules, riskModel));
  if (!states.length) return 'new';
  if (states.every((s) => s === COMPLETE)) return 'complete';
  return states.some((s) => s !== NOT_STARTED) ? 'active' : 'new';
}

/** Figures of the portfolio subtitle. */
export function portfolioSummaryOf(docs, modules = {}) {
  const list = Array.isArray(docs) ? docs : [];
  const states = list.map((d) => assessmentStateOf(d, modules));
  return {
    total: list.length,
    complete: states.filter((s) => s === 'complete').length,
    active: states.filter((s) => s === 'active').length,
    fresh: states.filter((s) => s === 'new').length,
  };
}

/**
 * DPIA verdict of one assessment through the shared banner model: the obligation status and
 * whether the DPIA is in place, with the wording of the GDPR Check and its reports ("DSFA
 * erforderlich und vorhanden"), so an assessment with a complete DPIA never reads "DSFA: erforderlich".
 * A document without answers keeps its cached obligation status as the only statement.
 * @param {object} doc assessment document
 * @param {(key:string, fallback?:string)=>string} tr dictionary lookup of the interface
 * @returns {{status:string, inPlace:boolean, label:string}|null}
 */
export function dpiaVerdictOf(doc, tr) {
  const gdpr = doc?.gdpr;
  const flat = gdprFlatAnswersOf(gdpr);
  if (!Object.keys(flat).length) {
    const cached = gdpr?.dpia?.status || (typeof gdpr?.dpia === 'string' ? gdpr.dpia : null);
    return cached ? { status: cached, inPlace: false, label: '' } : null;
  }
  const banner = dsfaBannerModel(generateScoreBreakdown(flat), tr, { answers: flat });
  if (!banner.status || banner.status === 'not-evaluated') return null;
  return {
    status: banner.status,
    inPlace: banner.inPlace === true,
    label: banner.inPlace === true ? banner.label : '',
  };
}

/** Obligation statuses the filter "DSFA erforderlich" lists (in place or not). */
export const DPIA_REQUIRED_STATUSES = Object.freeze(['required', 'presumed-required']);

/**
 * Share of answered GDPR questions of one assessment, counted from its answers by the rule of the
 * GDPR Check (visible questions only), not from a stored progress field, which the interface does
 * not keep. Documents without `sectionAnswers` keep their stored figure.
 */
export function gdprPercentOf(doc) {
  const g = doc?.gdpr;
  if (!g || typeof g !== 'object') return 0;
  if (g.sectionAnswers && typeof g.sectionAnswers === 'object')
    return overallProgress(g, flatAnswers(g)).percent;
  const stored = g.progress;
  const n = typeof stored === 'object' && stored ? stored.percentage : stored;
  return Number.isFinite(Number(n)) ? Number(n) : 0;
}

/** Number of answers of the EU AI Act Check that leave a fact open; its class is provisional then. */
export const euOpenFactsOf = (doc) => openFacts(storedAnswers(doc?.euAiAct ?? {})).length;

/**
 * EU AI Act class of one assessment: { cls, started }. The stored result comes first. A document
 * that carries answers only (state after a project file import: the class is derived when the check
 * replays them) takes the class of the running check, which the caller passes for the open
 * assessment (`live`, the 'aiact' slice). Without a class, `started` tells a check with answers
 * from an untouched one, so the portfolio never calls a classified system "offen".
 */
export function euClassOf(doc, live = null) {
  const d = doc && typeof doc === 'object' ? doc : {};
  const e = d.euAiAct && typeof d.euAiAct === 'object' ? d.euAiAct : {};
  const stored = isStoredCheckOpen(d)
    ? null
    : d.euResult?.riskClassification ||
      e.classification ||
      e.riskClassification ||
      e.aiActRiskClass ||
      computeRiskClass(d) ||
      null;
  if (stored) return { cls: gpaiModelClass(stored, e), started: true };
  if (live && typeof live === 'object' && live.completed === true) {
    const cls = live.aiActRiskClass || live.classification || live.result || null;
    if (cls) return { cls, started: true };
  }
  return { cls: null, started: computeEaiStatus(d) !== 'not_started' };
}

const ALL_MODULES = Object.freeze({ threatAnalysis: true, euAiAct: true, dsgvo: true });
const filled = (v) => (Array.isArray(v) ? v.length > 0 : String(v ?? '').trim() !== '');

/**
 * True once an assessment document carries work of the user: a started module, a measure, an own
 * threat, a saved version or system details beyond the name. The backup reminder reads it: a
 * fresh, unchanged assessment has nothing to back up, so nothing is "recommended" yet.
 */
export function hasEnteredWork(doc) {
  const d = doc && typeof doc === 'object' ? doc : {};
  if (assessmentStateOf(d, ALL_MODULES) !== 'new') return true;
  if (Array.isArray(d.measures?.items) && d.measures.items.length) return true;
  if (Array.isArray(d.customThreats) && d.customThreats.length) return true;
  if (Array.isArray(d.versioning?.history) && d.versioning.history.length) return true;
  const p = d.project || {};
  const sys = d.system || {};
  return [
    p.systemTypes,
    sys.systemTypes,
    p.owner,
    sys.owner,
    p.description,
    sys.description,
    p.deploymentPhase,
    p.userGroup,
    p.appId,
    sys.appId,
  ].some(filled);
}
/** Whether no assessment of the workspace holds work; one that cannot be read may hold some. */
export const nothingEntered = (assessments) =>
  assessments.every((a) => !a.unreadable && !hasEnteredWork(a.doc));
