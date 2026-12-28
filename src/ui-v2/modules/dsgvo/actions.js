// DSGVO-Check · write path. All writes go through store.set/update on the gdpr slice in the shape of
// the persisted autosave blob (sectionAnswers + answers + comments + compliance + caches).
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import { newMeasureId } from '../risiko/model.js';
import {
  normalizeMeasure,
  canTransition,
  MEASURE_TERMINAL_STATUSES,
} from '../../../measures/measure-model.js';
import {
  GDPR_RESTORE_POINT_MAX,
  hasGdprRestoreContent,
  normalizeGdprRestorePoints,
  withGdprRestorePoint,
} from '../../../core/gdpr-restore-points.js';
import { flattenGdprSectionAnswers } from '../../../core/dsgvo-state.js';
import { gdprAnswersFingerprint } from '../../../core/gdpr-completion.js';
import {
  Q_BY_ID,
  flatAnswers,
  askedAnswers,
  overallProgress,
  evaluate,
  openQuestionKeepsReview,
  progressSnapshot,
  setGdprControl,
  normalizeGdprComplianceState,
} from './engine.js';

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));
export const BACKUP_MAX = GDPR_RESTORE_POINT_MAX;

/** Refreshes the cached scores (sectionScores, totalScore, riskLevel) from the engine snapshot. */
function withCaches(g) {
  const flat = flatAnswers(g);
  return { ...g, ...progressSnapshot(g, flat), riskLevel: evaluate(flat).riskLevel };
}

/**
 * The same for a state from a file or a restore point. The level frozen at a completion stays: it shows
 * that changed rules give another one for the same answers (finalState in engine.js).
 */
const withStoredCaches = (g) =>
  g.finalizedAt && g.riskLevel ? { ...withCaches(g), riskLevel: g.riskLevel } : withCaches(g);

/** Sets (value) or resets (undefined) one answer; a reset withdraws the answer. */
export function setAnswer(qid, value) {
  const e = Q_BY_ID.get(qid);
  if (!e) return;
  const g = clone(store.doc.gdpr || {});
  g.sectionAnswers = g.sectionAnswers || {};
  g.answers = g.answers || {};
  const sec = { ...(g.sectionAnswers[e.sec] || {}) };
  if (JSON.stringify(sec[qid]) === JSON.stringify(value)) return;
  const empty = value === undefined || value === '' || (Array.isArray(value) && !value.length);
  if (empty) {
    delete sec[qid];
    delete g.answers[qid];
  } else {
    sec[qid] = value;
    g.answers[qid] = value;
  }
  g.sectionAnswers[e.sec] = sec;
  const ui = store.ui('dsgvo', {});
  ui.lastChanged = qid;
  if (g.finalizedAt) ui.editedAfterFinal = (ui.editedAfterFinal || 0) + 1;
  store.set('gdpr', withCaches(g));
}

export function setComment(qid, text) {
  const c = { ...(store.get('gdpr.comments', {}) || {}) };
  if (String(text).trim()) c[qid] = text;
  else delete c[qid];
  store.set('gdpr.comments', c, { silent: true });
}

export function setCurrentSection(idx) {
  store.set('gdpr.currentSection', idx, { silent: true });
}

/** Completes the assessment: sets finalizedAt and freezes totalScore and riskLevel. */
export function finalize() {
  const g = clone(store.doc.gdpr || {});
  const flat = flatAnswers(g);
  const o = overallProgress(g, flat);
  const next = withCaches(g);
  next.finalizedAt = new Date().toISOString();
  // Fingerprint of the answers that count at completion; "changed since" then survives reload and import.
  next.finalizedFingerprint = gdprAnswersFingerprint(askedAnswers(flat));
  store.ui('dsgvo', {}).editedAfterFinal = 0;
  next.riskLevel = o.answered > 0 ? evaluate(flat).riskLevel : 'not-evaluated';
  store.set('gdpr', next);
  window.dispatchEvent(
    new CustomEvent('dsgvo-assessment-complete', {
      detail: { totalScore: next.totalScore, riskLevel: next.riskLevel },
    }),
  );
}

/**
 * Finalize with a plausibility gate: without any answer there is nothing to finalize; with open
 * questions the user confirms and the state stays visibly "mit offenen Fragen abgeschlossen".
 */
export function requestFinalize(ctx, after) {
  const g = store.doc.gdpr || {};
  const o = overallProgress(g, flatAnswers(g));
  // Every question is answered, and still the answers leave open whether a DPIA is required.
  const reviewOpen = o.answered === o.total && evaluate(flatAnswers(g)).status === 'review-required';
  const done = () => {
    finalize();
    after?.();
    ctx.toast(
      o.answered < o.total
        ? t(
            o.total - o.answered === 1
              ? 'v2.dsgvo.finalize.doneOpen.one'
              : 'v2.dsgvo.finalize.doneOpen.other',
            { n: o.total - o.answered },
          )
        : t(reviewOpen ? 'v2.dsgvo.finalize.doneReview' : 'v2.dsgvo.finalize.done'),
      { saved: true, kind: o.answered < o.total || reviewOpen ? 'warning' : 'success' },
    );
  };
  if (!o.answered) {
    ctx.toast(t('v2.dsgvo.finalize.noAnswers'), { kind: 'warning' });
    return;
  }
  if (o.answered < o.total) {
    ctx.confirm({
      title: t('v2.dsgvo.finalize.confirmTitle'),
      text: t(
        openQuestionKeepsReview(flatAnswers(g))
          ? 'v2.dsgvo.finalize.confirmReview'
          : 'v2.dsgvo.finalize.confirmText',
        { answered: o.answered, total: o.total },
      ),
      confirmLabel: t('v2.dsgvo.finalize.confirmLabel'),
      onConfirm: done,
    });
    return;
  }
  if (reviewOpen) {
    ctx.confirm({
      title: t('v2.dsgvo.finalize.reviewTitle'),
      text: t('v2.dsgvo.finalize.reviewText'),
      confirmLabel: t('v2.dsgvo.finalize.confirmLabel'),
      onConfirm: done,
    });
    return;
  }
  done();
}

export function setControl(controlId, patch) {
  const cur = store.get('gdpr.compliance');
  store.set(
    'gdpr.compliance',
    setGdprControl(cur, controlId, { ...patch, updatedAt: new Date().toISOString() }),
    { silent: patch.evidence !== undefined && patch.status === undefined },
  );
}

// ── Backups (restore points, part of the assessment). They also keep the obligation state and the
// completion note. ──
export function backups() {
  return normalizeGdprRestorePoints(store.get('gdpr.restorePoints'));
}
export function createBackup(reason = 'manual') {
  store.set('gdpr.restorePoints', withGdprRestorePoint(store.doc.gdpr, reason), { silent: true });
}
/** The restore points for a state that replaces the current one; an empty state adds none. */
function pointsBeforeReplace(reason) {
  return hasGdprRestoreContent(store.doc.gdpr)
    ? withGdprRestorePoint(store.doc.gdpr, reason)
    : backups();
}
const withPoints = (g, restorePoints) => (restorePoints.length ? { ...g, restorePoints } : g);

export function restoreBackup(i) {
  const list = backups();
  const b = list[i];
  if (!b) return false;
  const next = { ...clone(b.gdpr), answers: flattenGdprSectionAnswers(b.gdpr.sectionAnswers) };
  store.set('gdpr', withPoints(withStoredCaches(next), list));
  return true;
}
export function resetAssessment() {
  const points = pointsBeforeReplace('reset');
  store.set(
    'gdpr',
    withPoints(
      withCaches({ sectionAnswers: {}, answers: {}, comments: {}, currentSection: 0 }),
      points,
    ),
  );
}

// ── Import (validated by prepareDSGVOImport) ──
/** @returns {boolean} whether the replaced answers are kept in a restore point */
export function applyImport(sanitized, { keepCompliance = null } = {}) {
  const kept = hasGdprRestoreContent(store.doc.gdpr);
  const points = pointsBeforeReplace('pre-import');
  const g = clone(sanitized.gdpr || {});
  if (keepCompliance) g.compliance = normalizeGdprComplianceState(keepCompliance);
  // The system info of the file belongs to the assessment it came from and stays out of this one.
  store.set('gdpr', withPoints(withStoredCaches(g), points));
  return kept;
}

// ── Measures from checkpoints (feature measureManagement) ──
const isActive = (m) => !MEASURE_TERMINAL_STATUSES.includes(m.status);
export function measureForFlag(flagId) {
  return (
    (store.get('measures.items', []) || []).find(
      (m) =>
        isActive(m) &&
        (m.links || []).some((l) => l.type === 'gdprCheckpoint' && (l.flagId || l.id) === flagId),
    ) || null
  );
}
/** Measure of a checkpoint that is settled in the register (confirmed or risk accepted), or null. */
export const settledMeasureForFlag = (flagId) =>
  (store.get('measures.items', []) || []).findLast(
    (m) =>
      ['verified', 'risk_accepted'].includes(m.status) &&
      (m.links || []).some((l) => l.type === 'gdprCheckpoint' && (l.flagId || l.id) === flagId),
  ) || null;
/** Measure made from a recommendation that has no checkpoint; `titles`: its name in both languages. */
export const measureForRecommendation = (titles) =>
  (store.get('measures.items', []) || []).find(
    (m) =>
      m.status !== 'rejected' &&
      m.origin?.type === 'gdpr' &&
      !(m.links || []).length &&
      titles.includes(m.title),
  ) || null;
/** Creates a measure for a checkpoint, or for a recommendation without one (`flagId` null). */
export function createMeasure(flagId, title, titles = [title]) {
  const existing = flagId ? measureForFlag(flagId) : measureForRecommendation(titles);
  if (existing) return { measure: existing, duplicate: true };
  const now = new Date().toISOString();
  let created;
  store.update('measures', (ms) => {
    const m = ms || { schemaVersion: 1, items: [], idCounter: 0 };
    created = normalizeMeasure({
      id: newMeasureId(m),
      title,
      origin: { type: 'gdpr' },
      links: flagId ? [{ type: 'gdprCheckpoint', flagId }] : [],
      status: 'open',
      createdAt: now,
      updatedAt: now,
      history: [{ type: 'created', at: now }],
    });
    m.items = [...(m.items || []), created];
    return m;
  });
  return { measure: created, duplicate: false };
}
export function removeMeasure(id) {
  store.update('measures', (ms) => ({ ...ms, items: (ms.items || []).filter((x) => x.id !== id) }));
}
export function canReject(m) {
  return Boolean(m) && canTransition(m.status, 'rejected');
}
export function rejectMeasure(id, label) {
  let ok = false;
  store.update('measures', (ms) => {
    const items = (ms.items || []).map((m) => {
      if (m.id !== id || !canTransition(m.status, 'rejected')) return m;
      ok = true;
      const now = new Date().toISOString();
      return {
        ...m,
        status: 'rejected',
        updatedAt: now,
        history: [
          ...(m.history || []),
          {
            type: 'transition',
            from: m.status,
            to: 'rejected',
            at: now,
            note: t('measures.action.rejectNote', { title: label }),
          },
        ],
      };
    });
    return { ...ms, items };
  });
  return ok;
}
