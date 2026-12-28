// Bridge between the interface document (store.doc.euAiAct / store.doc.fria) and the shared
// EU AI Act runtime (core/eu-ai-act-runtime.js on top of the domain-core engine).
// The runtime keeps its own module state and mirrors it into the shared state store (core/state.js,
// slice 'aiact'); after every user action that slice is copied back into the interface document.
// No classification, visibility, compliance or deadline rule is implemented here.
import {
  getModernAiActCurrentQuestion,
  getModernAiActVisibleOptions,
  selectModernAiActOption,
  toggleModernAiActOption,
  nextModernAiActQuestion,
  backModernAiActQuestion,
  jumpModernAiActToSection,
  confirmModernAiActRuleChange,
  restartModernAiActRuntime,
  restoreModernAiActRuntime,
  readModernEuAiActRuntimeState,
  getModernEuAiActProgress,
} from '../../../core/eu-ai-act-runtime.js';
import {
  buildEuAiActComplianceViewState,
  toggleEuAiActComplianceRequirement,
  setEuAiActComplianceEvidenceNote,
  EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_LENGTH,
} from '../../../core/eu-ai-act-compliance-state.js';
import {
  getQuestion,
  getSectionProgress,
  finalizeClassification,
  gpaiModelClass,
} from '../../../services/flowchart-engine.js';
import { rc as QUESTIONS } from '../../../data/eu-ai-act/questions.js';
import { applyEuAiActLocale } from '../../../data/eu-ai-act/locale-apply.js';
import {
  normalizeFriaSlice,
  resolveFriaApplicabilityFromSlice,
  friaHasContent,
  FRIA_FIELDS,
} from '../../../data/eu-ai-act/fria.js';
import {
  EU_AI_ACT_QUESTIONNAIRE_REVISION,
  onlyRulesChanged,
  openQuestionOfStoredCheck,
  questionnaireRevisionOf,
} from '../../../core/eu-ai-act-questionnaire-revision.js';
import { getState, setState, resetState } from '../../../core/state.js';
import { normalizeMeasure, canTransition } from '../../../measures/measure-model.js';
import { lang } from '../../lib/lang.js';
import { newMeasureId } from '../risiko/model.js';
import {
  profileRoleForQuestion,
  needsDerivedResult,
  resultChanged,
  writtenByRuntime,
} from './status-model.js';

export { QUESTIONS, getQuestion, FRIA_FIELDS, EU_AI_ACT_COMPLIANCE_EVIDENCE_MAX_LENGTH };

let syncedDoc = null;
let localeApplied = false;
const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

function locale() {
  // The texts of the interface language are applied to the shared catalog (questions, options,
  // obligations, requirement texts) before every render.
  try {
    applyEuAiActLocale(lang());
    localeApplied = true;
  } catch (e) {
    if (!localeApplied) console.warn('[kivo] locale', e);
  }
}

function hasPayload(e) {
  return Boolean(
    e &&
    ((Array.isArray(e.answerPath) && e.answerPath.length) ||
      (e.answers && Object.keys(e.answers).length) ||
      e.flowchart),
  );
}

/** Restores the runtime from the interface document once per document (dataset switch = new doc). */
export function ensureRuntime(store) {
  locale();
  if (syncedDoc === store.doc) return;
  syncedDoc = store.doc;
  const e = store.doc.euAiAct || {};
  // The tab keeps its entry over a reload, while another window or a restored backup may have changed
  // the document. Since revision 3 the document stands at the same question and holds the same later
  // answers. The entry of a finished check names its path itself.
  const kept = replayEntry(store);
  if (
    kept &&
    !kept.path &&
    questionnaireRevisionOf(e) >= EU_AI_ACT_QUESTIONNAIRE_REVISION &&
    (kept.at !== pathKey(e) || JSON.stringify(kept.tail) !== JSON.stringify(e.retainedAnswers))
  )
    setReplay(store, null);
  if (hasPayload(e)) {
    // Answers without a result come from an imported file (see below).
    restoreModernAiActRuntime(clone(e), { imported: !writtenByRuntime(e) });
    // A document that carries answers only (project file import) gets its result when the runtime
    // replays them. That result is written to the document once, silently (no re-render), so every
    // reader of the document sees the class without opening the check (for example the portfolio row
    // shows the class instead of "begonnen"). Same slice and same write as after any answer; no new field.
    // The same applies when the stored result is open at an added question: the open state replaces it,
    // with every stored answer kept in it.
    // A class that differs from the replayed one is replaced as well; the review keeps the former values.
    // Where only the rules changed, the stored result stays until the person has confirmed the new one.
    if (
      needsDerivedResult(e, aiact()) ||
      (resultChanged(e, aiact()) && !onlyRulesChanged(aiact().importedClassificationReview)) ||
      openQuestionOfStoredCheck(e)
    )
      store.set('euAiAct', clone(aiact()), { silent: true });
  } else restartModernAiActRuntime();
  resetState('fria');
  setState('fria', normalizeFriaSlice(store.doc.fria || e.fria || {}));
}

/** Current central 'aiact' slice (runtime + compliance setters write here). */
export const aiact = () => getState('aiact') || {};
export const friaSlice = () => getState('fria') || {};

/** The check as the document stores it: with the later answers of an open correction. */
const sliceOf = (store) => clone({ ...aiact(), retainedAnswers: replayTail(store) });
function commit(store, options) {
  const entry = replayEntry(store);
  if (entry && !entry.path && entry.at !== pathKey()) setReplay(store, { ...entry, at: pathKey() });
  store.set('euAiAct', sliceOf(store), options);
}

export const currentQuestion = () => getModernAiActCurrentQuestion();
export const visibleOptions = (q) => getModernAiActVisibleOptions(q);
export const progress = () => getModernEuAiActProgress();
export const sectionProgress = (st) => getSectionProgress(st.flowchart ?? { answers: {} });
export const runtimeState = () => readModernEuAiActRuntimeState({ includeEmpty: true });

// ── Correction without loss ─────────────────────────────────────────────────
// The runtime is path based: going back to an earlier question drops the later path (runtime rule,
// left as is). To let users move freely, the later answers are kept as a pending replay. After every
// "Weiter" they are given again through the same public runtime calls (select/toggle/next) as long as
// the tree still asks that question and the answer is still offered. Nothing is decided here: an answer
// the tree no longer offers stops the replay and the question is asked normally.
// The later answers (tail) are stored with the document (commit). Only the tab keeps the state from
// before the correction (snapshot) and the answers that name a former role (confirm).
const replayKey = (store) => `${store.activeId}:kivo-replay`;
/**
 * Entry of the tab: { snapshot, tail, confirm, unasked, at } while a correction is open, `snapshot` being
 * the state before it and `at` the path the document holds. After a finished check { tail, confirm, path }:
 * answers its path no longer asks for. `path` names that check, so they never reach another one.
 */
function replayEntry(store) {
  try {
    const v = JSON.parse(store.kv.get(replayKey(store)) || 'null');
    return v && Array.isArray(v.tail) ? v : null;
  } catch {
    return null; // unreadable entry: only the answers kept by the runtime count
  }
}
const pathKey = (slice = aiact()) => JSON.stringify(slice.answerPath || []);
// The runtime itself keeps the later answers of a stored document that is open at an earlier question;
// they are given again the same way. Such a replay has no earlier state to return to (no snapshot).
export function pendingReplay(store) {
  const entry = replayEntry(store);
  if (entry && !entry.path && (entry.tail.length || entry.snapshot)) return entry;
  const kept = aiact().retainedAnswers;
  return Array.isArray(kept) && kept.length ? { snapshot: null, tail: kept } : null;
}
function setReplay(store, v) {
  if (v?.tail.length || v?.snapshot) store.kv.set(replayKey(store), JSON.stringify(v));
  else store.kv.del(replayKey(store));
}
const keepUnasked = (store, kept) =>
  setReplay(store, { tail: kept?.tail || [], confirm: kept?.confirm, path: pathKey() });
/** Entry of the finished check, or null; an entry that names another check does not count. */
function finishedEntry(store) {
  const entry = replayEntry(store);
  return entry?.path && entry.path === pathKey() ? entry : null;
}
/** Earlier answers the path of the finished check does not ask for; a later correction offers them again. */
export const unaskedAnswers = (store) => finishedEntry(store)?.tail || [];
/** Result the open correction started from, or null. */
export function resultBeforeRevisit(store) {
  const before = pendingReplay(store)?.snapshot;
  return before?.completed ? before : null;
}
const answerValues = (a) => (Array.isArray(a) ? a : a == null ? [] : [a]).map(String);
function offered(q, answer) {
  const vals = new Set(getModernAiActVisibleOptions(q).map((o) => String(o.value)));
  const want = answerValues(answer);
  return want.length > 0 && want.every((v) => vals.has(v));
}
/** Role an answer option states for the organisation on its own (S1, R4). */
const statedRoles = ({ questionId, answer }) =>
  (getQuestion(questionId)?.options || [])
    .filter((o) => answerValues(answer).includes(String(o.value)))
    .map((o) => o.scopeRole || o.art50Role)
    .filter(Boolean);
/**
 * After a change of the main role: the later answers that name the former role, { question id: role }.
 * They are asked again, because the tree offers them for every role.
 */
function answersOfFormerRole(tail, confirm, former, current) {
  const next = {};
  for (const entry of tail) {
    const role = statedRoles(entry).find(
      (r) => r !== current && (r === former || r === confirm[entry.questionId]),
    );
    if (role) next[entry.questionId] = role;
  }
  return next;
}
/** Former role the kept answer of a question names while it waits for confirmation, else null. */
export const formerRoleOf = (store, questionId) =>
  pendingReplay(store)?.confirm?.[questionId] || null;

function replayForward(store) {
  const rp = pendingReplay(store);
  if (!rp) return 0;
  let tail = [...rp.tail];
  let given = 0;
  let guard = 80;
  while (guard-- > 0) {
    const st = readModernEuAiActRuntimeState({ includeEmpty: true });
    const q = getModernAiActCurrentQuestion();
    if (!q || st.completed) break;
    const entry = tail.find((e) => e.questionId === q.id);
    if (!entry || !offered(q, entry.answer)) break;
    if (q.type === 'multi') {
      const opts = getModernAiActVisibleOptions(q);
      for (const v of answerValues(entry.answer)) {
        const o = opts.find((x) => String(x.value) === v);
        toggleModernAiActOption(v, o?.exclusive === true);
      }
    } else selectModernAiActOption(answerValues(entry.answer)[0]);
    // Imported answers under review and answers that name a former role are only preselected: the user
    // confirms with "Weiter".
    const review = st.importedClassificationReview || {};
    if (
      (review.reconfirmationQuestionIds || []).includes(q.id) ||
      (review.quarantinedAnswers || []).some((x) => x.questionId === q.id) ||
      rp.confirm?.[q.id]
    )
      break;
    const before = (st.answerPath || []).length;
    nextModernAiActQuestion();
    if ((readModernEuAiActRuntimeState({ includeEmpty: true }).answerPath || []).length === before)
      break; // runtime refused
    tail = tail.filter((e) => e !== entry);
    given += 1;
  }
  if (readModernEuAiActRuntimeState({ includeEmpty: true }).completed) keepUnasked(store, { ...rp, tail });
  else setReplay(store, { ...rp, tail });
  return given;
}
/** On opening the view: the kept answer of the current question is preselected (nothing is confirmed). */
export function preselectFromReplay(store) {
  const rp = pendingReplay(store);
  const q = getModernAiActCurrentQuestion();
  if (!rp || !q) return;
  const st = readModernEuAiActRuntimeState({ includeEmpty: true });
  // An emptied selection is a choice in progress, not a missing one.
  if (st.selectedAnswer != null) return;
  const entry = rp.tail.find((e) => e.questionId === q.id);
  if (!entry || !offered(q, entry.answer)) return;
  if (q.type === 'multi') {
    const opts = getModernAiActVisibleOptions(q);
    for (const v of answerValues(entry.answer))
      toggleModernAiActOption(v, opts.find((x) => String(x.value) === v)?.exclusive === true);
  } else selectModernAiActOption(answerValues(entry.answer)[0]);
  commit(store);
}
/** Role named in the system profile when the role question can take it over, else null. */
export const profileRole = (store) => profileRoleForQuestion(store.doc?.project?.systemProfile);

/**
 * Role question (E1): when nothing is selected yet and the system profile names exactly one role the
 * question offers, that role is selected through the same public runtime call as a click. It stays a
 * selection: the person confirms it with "Weiter" or picks another role. Nothing is answered here.
 */
export function preselectRoleFromProfile(store) {
  const q = getModernAiActCurrentQuestion();
  if (!q || q.id !== 'E1' || pendingReplay(store)) return;
  const st = readModernEuAiActRuntimeState({ includeEmpty: true });
  if (answerValues(st.selectedAnswer).length) return;
  const role = profileRole(store);
  if (!role || !offered(q, role)) return;
  selectModernAiActOption(role);
  commit(store);
}

/** Answers that will be given again after "Weiter" (for display), by question id. */
export const replayTail = (store) => pendingReplay(store)?.tail || [];
/** True while a re-opened question can be left with the state from before unchanged. */
export const canCancelRevisit = (store) => Boolean(pendingReplay(store)?.snapshot);

export const actions = {
  select(store, v) {
    selectModernAiActOption(v);
    commit(store);
  },
  toggle(store, v, exclusive) {
    toggleModernAiActOption(v, exclusive);
    commit(store);
  },
  next(store) {
    const qid = getModernAiActCurrentQuestion()?.id;
    const before = (readModernEuAiActRuntimeState({ includeEmpty: true }).answerPath || []).length;
    nextModernAiActQuestion();
    // The question the user just answered leaves the replay list (their new answer wins).
    const rp = pendingReplay(store);
    const st = readModernEuAiActRuntimeState({ includeEmpty: true });
    if (rp && (st.answerPath || []).length > before) {
      const tail = rp.tail.filter((e) => e.questionId !== qid);
      const { [qid]: _confirmed, ...confirm } = rp.confirm || {};
      const former = rp.tail.find((e) => e.questionId === 'E1')?.answer;
      setReplay(store, {
        ...rp,
        tail,
        confirm:
          qid === 'E1' ? answersOfFormerRole(tail, confirm, former, st.answers.E1) : confirm,
      });
    }
    const n = replayForward(store);
    commit(store);
    return n;
  },
  back(store) {
    // Within a correction the answer in between belongs to the later ones as well.
    const previous = (aiact().answerPath || []).at(-1);
    if (previous && pendingReplay(store)) {
      this.revisit(store, { qid: previous.questionId });
      return;
    }
    backModernAiActQuestion();
    commit(store);
  },
  /** Re-open an earlier question (or the first one of a section) and keep every later answer for replay. */
  revisit(store, { qid, section }) {
    const st = readModernEuAiActRuntimeState({ includeEmpty: true });
    const path = st.answerPath || [];
    const idx = qid
      ? path.findIndex((e) => e.questionId === qid)
      : path.findIndex((e) => getQuestion(e.questionId)?.section === section);
    if (idx < 0) return false;
    const prev = pendingReplay(store);
    const unasked = prev ? prev.unasked : finishedEntry(store);
    const tail = [...path.slice(idx)]; // includes the re-opened answer, so "Zurück" from here loses nothing
    for (const e of (prev || unasked)?.tail || [])
      if (!tail.some((x) => x.questionId === e.questionId)) tail.push(e);
    setReplay(store, {
      ...(prev || { confirm: unasked?.confirm }),
      snapshot: prev?.snapshot || sliceOf(store),
      tail,
      unasked,
    });
    if (qid) this.jumpToQuestion(store, qid);
    else {
      jumpModernAiActToSection(section);
      commit(store);
    }
    return true;
  },
  /** Leave the correction: the state from before the first re-opened question comes back unchanged. */
  cancelRevisit(store) {
    const rp = pendingReplay(store);
    if (!rp?.snapshot) {
      setReplay(store, null);
      return;
    }
    restoreModernAiActRuntime(clone(rp.snapshot));
    keepUnasked(store, rp.unasked);
    commit(store);
  },
  /** Changed rules: the shown result is taken over for the unchanged answers. */
  confirmRuleChange(store) {
    confirmModernAiActRuleChange();
    commit(store);
  },
  /** Re-opens a specific answered question = repeated runtime "Zurück" (path replay by the runtime). */
  jumpToQuestion(store, qid) {
    let guard = 40;
    while (guard-- > 0) {
      const st = readModernEuAiActRuntimeState({ includeEmpty: true });
      const idx = (st.answerPath || []).findIndex((e) => e.questionId === qid);
      if (idx < 0) break;
      backModernAiActQuestion();
      if (idx === (st.answerPath || []).length - 1) break;
    }
    commit(store);
  },
  restart(store) {
    setReplay(store, null);
    restartModernAiActRuntime();
    commit(store);
  },
  /** Import = validated runtime replay (quarantine, migration defaults, review banner). */
  importPayload(store, payload) {
    setReplay(store, null);
    restoreModernAiActRuntime(clone(payload), { imported: true });
    if (payload.fria) {
      resetState('fria');
      setState('fria', normalizeFriaSlice(payload.fria));
      store.set('fria', clone(getState('fria')));
    }
    commit(store);
  },
  /** Brings back an earlier state of the check as it was, without an import review. */
  restoreState(store, { euAiAct, fria }) {
    setReplay(store, null);
    restoreModernAiActRuntime(clone(euAiAct));
    resetState('fria');
    setState('fria', normalizeFriaSlice(fria));
    store.set('fria', clone(getState('fria')), { silent: true });
    commit(store);
  },
  toggleCheck(store, item, checked) {
    toggleEuAiActComplianceRequirement({
      obligationId: item.obligationId,
      article: item.sectionArticle || '_',
      step: item.step,
      checked,
      key: item.key,
    });
    commit(store);
  },
  // The two texts are stored while typing (lib/stored-text.js), so they do not draw the view again.
  evidence(store, evidenceKey, value) {
    setEuAiActComplianceEvidenceNote({ evidenceKey, value });
    commit(store, { silent: true });
  },
  friaField(store, id, value) {
    // Writes field + updatedAt + dsfaComplement to the shared 'fria' slice and the document.
    const cur = normalizeFriaSlice(friaSlice());
    const next = {
      ...cur,
      fields: { ...cur.fields, [id]: String(value || '') },
      updatedAt: new Date().toISOString(),
      dsfaComplement: true,
    };
    resetState('fria');
    setState('fria', next);
    store.set('fria', clone(next), { silent: true });
  },
};

// A prohibited practice has to stop first, whatever the dates of the other obligations are.
const prohibitedFirst = (list, idOf) =>
  [...list].sort((a, b) => (idOf(b) === 'prohibited') - (idOf(a) === 'prohibited'));
/** Compliance projection (deadlines, layers, attestation, evidence completeness). */
export function compliance(st = aiact()) {
  const view = buildEuAiActComplianceViewState(st);
  return {
    ...view,
    obligations: prohibitedFirst(view.obligations, (o) => o.id),
    nextItems: prohibitedFirst(view.nextItems, (it) => it.obligationId),
  };
}
export const friaState = () => resolveFriaApplicabilityFromSlice(aiact());
export { friaHasContent, normalizeFriaSlice };

/** Preview: what finalizeClassification() would yield for the answers given so far. */
export function previewClass(st) {
  try {
    if (st.completed) return gpaiModelClass(st.aiActRiskClass || st.classification || null, st);
    const f = clone(st.flowchart);
    if (!f || !f.answers || !Object.keys(f.answers).length) return null;
    return finalizeClassification(f)?.aiActRiskClass || null;
  } catch {
    return null;
  }
}

// ── Measures: links of type euAiActObligation (obligation id + checklist key) ──────────
export const isActive = (m) => !['verified', 'rejected', 'risk_accepted'].includes(m.status);
const measuresWith = (store, matches) =>
  (store.get('measures.items', []) || []).filter(
    (m) =>
      m.status !== 'rejected' &&
      (m.links || []).some((l) => l.type === 'euAiActObligation' && matches(l)),
  );
/** Measure of a requirement: one that is being worked on, otherwise a completed one. */
export function findMeasure(store, obligationId, key) {
  const linked = measuresWith(
    store,
    (l) => l.obligationId === obligationId && l.requirementKey === key,
  );
  return linked.find(isActive) || linked[0] || null;
}
/** Measures that are being worked on for one of the obligation groups. */
export const activeMeasuresOf = (store, obligationIds) =>
  measuresWith(store, (l) => obligationIds.includes(l.obligationId)).filter(isActive);
export function createMeasure(store, item) {
  const existing = findMeasure(store, item.obligationId, item.key);
  if (existing) return { measure: existing, duplicate: true };
  let created;
  store.update('measures', (ms) => {
    ms = ms || { schemaVersion: 1, items: [], idCounter: 0 };
    const now = new Date().toISOString();
    created = normalizeMeasure({
      id: newMeasureId(ms),
      title: item.text,
      origin: { type: 'euAiAct' },
      links: [
        { type: 'euAiActObligation', obligationId: item.obligationId, requirementKey: item.key },
      ],
      status: 'open',
      createdAt: now,
      updatedAt: now,
    });
    ms.items = [...(ms.items || []), created];
    return ms;
  });
  return { measure: created, duplicate: false };
}
export const canReject = (m) => Boolean(m && canTransition(m.status, 'rejected'));
export function rejectMeasure(store, id, note) {
  store.update('measures', (ms) => {
    ms.items = ms.items.map((m) =>
      m.id === id && canTransition(m.status, 'rejected')
        ? {
            ...m,
            status: 'rejected',
            updatedAt: new Date().toISOString(),
            history: [
              ...(m.history || []),
              {
                type: 'transition',
                from: m.status,
                to: 'rejected',
                note,
                at: new Date().toISOString(),
              },
            ],
          }
        : m,
    );
    return ms;
  });
}
