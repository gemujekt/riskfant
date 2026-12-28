// The oversight block (src/oversight/) of the open assessment for the interface: read, write with undo,
// and the facts its rules work on. Views never read `oversight` from the store themselves.
import { store } from './store.js';
import { registry } from './registry.js';
import { getCurrentLanguage } from './rkf.js';
import { revertValue } from './undo.js';
import { localToday } from '../../oversight/dates.js';
import { legalAnswers } from '../../oversight/digest.js';
import { OVERSIGHT_KEY, hasOversight, normalizeOversight } from '../../oversight/state.js';
import { classifyMeasureBasis } from '../../measures/netto-plausibility.js';
import * as M from '../modules/risiko/model.js';

let block = null;
let factsCache = null;
store.subscribe(() => {
  block = null;
  factsCache = null;
});

/** The cleaned block of the open assessment; treat it as read only. */
export function oversight() {
  block ||= normalizeOversight(store.get(OVERSIGHT_KEY));
  return block;
}

/**
 * Writes the block: `change(block)` returns the next one (the record functions of src/oversight/ do).
 * Returns an undo function that restores the earlier block while nothing else changed it, or null
 * when the change had no effect.
 */
export function writeOversight(change) {
  const before = oversight();
  const next = change(before);
  if (!next || next === before) return null;
  const write = (value) => store.set(OVERSIGHT_KEY, hasOversight(value) ? value : undefined);
  const { activeId } = store;
  write(next);
  const after = JSON.stringify(oversight());
  return () => {
    if (store.activeId !== activeId || JSON.stringify(oversight()) !== after) return false;
    write(before);
    return true;
  };
}

/** The block as a part of a step (recordStep, undo.js): it goes back while nothing else changed it. */
export const revertOversight = (now, before, after) => {
  const { next, complete } = revertValue(now, before, after);
  return { next: next ?? undefined, complete };
};

const panel = (p) => ({
  status: p.status,
  score: p.status === 'assessed' ? p.score : null,
  level: p.status === 'assessed' ? M.bandClass(p.band) : null,
  label: p.status === 'assessed' ? M.bandLabel(p.band) : '',
});
const navStatus = (route) => {
  try {
    return registry.views.get(route)?.nav?.status?.({ store }) || {};
  } catch {
    return {};
  }
};
const moduleFacts = ({ state = 'none', done = state === 'done', open = '', findings = 0, result = '' }, answers) => ({
  state,
  done,
  open,
  findings,
  result,
  answers,
});

/**
 * Facts of the open assessment for the rules in src/oversight/:
 *   { today, modelId, version,
 *     threats: [{ key, id, number, name, summary, groupId, phaseId, custom, relevant,
 *                 inherent, residual: { status, score, level: low|medium|high|critical, label },
 *                 basis: implemented|planned|none (measures behind a lower residual risk),
 *                 justification, nonRelevance, source }],     source = evaluation (model.js evalThreat)
 *     measures: [{ id, title, status, verification, threatKeys, source }],
 *     modules: { euAiAct, gdpr, system: { state, done, result, answers } } }
 * `result` is the risk class of the EU AI Act Check, `open` what a completed check still leaves open,
 * `findings` its recommendations of high priority, `answers` a fingerprint of what it rests on.
 * Cached until the assessment, the language or the day changes.
 */
export function facts() {
  const today = localToday();
  const lang = getCurrentLanguage();
  if (factsCache?.today === today && factsCache.lang === lang) return factsCache;
  const linked = (key) =>
    M.measures().filter((m) =>
      (m.links || []).some((l) => l.type === 'threat' && String(l.threatId) === key),
    );
  const threats = M.evalAll().map((e) => ({
    key: e.th.key,
    id: e.th.id,
    number: e.th.number,
    name: e.th.name,
    summary: e.th.summary || '',
    groupId: e.th.groupId || '',
    phaseId: e.th.phaseId || '',
    custom: e.th.custom === true,
    relevant: e.relevant,
    inherent: panel(e.inherent),
    residual: panel(e.residual),
    justification: M.TH.readJustification(e.entry) || '',
    nonRelevance: M.TH.readNonRelevanceJustification(e.entry) || '',
    basis: classifyMeasureBasis(e.entry?.plannedItems, linked(e.th.key)),
    source: e,
  }));
  const measures = M.measures().map((m) => ({
    id: m.id,
    title: M.titleOf(m),
    status: m.status,
    verification: m.verification || null,
    threatKeys: (m.links || []).filter((l) => l.type === 'threat').map((l) => String(l.threatId)),
    source: m,
  }));
  const answers = legalAnswers(store.doc);
  factsCache = {
    today,
    lang,
    modelId: M.model()?.id || '',
    version: store.get('versioning.current', 'v1.0'),
    threats,
    measures,
    modules: {
      // Duties that already apply and are not met, or have to be confirmed again.
      euAiAct: moduleFacts(
        {
          ...navStatus('kivo/einstufung'),
          open: navStatus('kivo/pflichten').state === 'attn' ? 'duties' : '',
        },
        answers.euAiAct,
      ),
      gdpr: moduleFacts(navStatus('dsgvo/bericht'), answers.gdpr),
      // Required details of the system info; the answers are those of the system profile.
      system: moduleFacts(navStatus('system'), answers.system),
    },
  };
  return factsCache;
}
/** The shipped catalogue is named by its version, an own one also by its name. */
const catalogueName = (catalogue) =>
  [catalogue === M.shippedBaseCatalog() ? '' : catalogue?.name, catalogue?.version]
    .filter(Boolean)
    .join(' ');
/** Context of a record function: time stamp, day and risk model. */
export const nowContext = () => {
  const f = facts();
  return {
    now: new Date().toISOString(),
    today: f.today,
    modelId: f.modelId,
    version: f.version,
    catalogue: catalogueName(M.activeBaseCatalog()),
  };
};
