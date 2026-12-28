// What the review rules need from the open assessment besides facts(): system profile, relations and
// identity of the threats, state of the catalogue. Names of threats, options and measures for the view.
import { store } from '../../lib/store.js';
import { recordStep, revertEntries } from '../../lib/undo.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import { facts, oversight } from '../../lib/oversight.js';
import { isSameThreat } from '../../../data/threats/threat-identity.js';
import { SYSTEM_PROFILE_STATE_KEY } from '../../../core/system-profile-state.js';
import { contentVersionText } from '../../../export/provenance-labels.js';
import { changedSince, isFormerContent } from '../../../oversight/changed-measures.js';
import {
  REVIEW_AXIS,
  previewReview,
  profileAround,
  reviewDates,
} from '../../../oversight/review-rules.js';
import { isRecordedThreat, recordedText } from '../../lib/recorded-threat.js';
import * as M from '../risiko/model.js';

/** Threats of the open catalogue that are the same as in the shipped one; own threats never are. */
function standardKeys() {
  const shipped = new Map(M.shippedBaseCatalog().threats.map((th) => [String(th.number), th]));
  return new Set(
    M.allThreats()
      .filter((th) => !th.custom && isSameThreat(th.raw, shipped.get(th.key)))
      .map((th) => th.key),
  );
}
const relations = () =>
  M.allThreats().flatMap((th) =>
    M.threatRelations(th)
      .filter((r) => r.type === 'enables' && r.direction === 'outgoing')
      .map((r) => ({ from: th.key, to: r.target.key, strength: r.strength })),
  );

/** Adopted recommendations that the catalogue has retired since, by key of their threat. */
const retiredMeasures = () =>
  facts()
    .threats.filter((th) => {
      const retired = new Set((th.source.th.retiredMitigations || []).map((m) => m.id));
      return retired.size && th.source.planned.some((item) => retired.has(item.controlId));
    })
    .map((th) => th.key);

/** Threats with an adopted recommendation that asks for something different since, by key. */
function changedMeasures(recorded) {
  const since = changedSince(recorded);
  const former = new Set(
    facts()
      .measures.filter((m) => isFormerContent(m.source, oversight()))
      .flatMap((m) => m.threatKeys),
  );
  return facts()
    .threats.filter(
      (th) => former.has(th.key) || th.source.planned.some((item) => since.has(item.controlId)),
    )
    .map((th) => th.key);
}

/** Input of catalogueState() and of the kind "catalogue". */
export function catalogueFacts() {
  const base = M.activeBaseCatalog();
  const stored = store.get('contentVersion')?.catalog;
  const recorded = stored?.id === base?.catalogId ? stored?.version || '' : '';
  const own = base !== M.shippedBaseCatalog();
  return {
    current: base?.version || '',
    recorded,
    own,
    changed: own ? [] : changedMeasures(recorded),
    merged: M.mergedRecords()
      .filter((r) => r.successor)
      .map((r) => ({ from: r.th.key, to: r.successor.key })),
    measures: retiredMeasures(),
  };
}
export const versionText = (version) => contentVersionText(version, lang()).text;

/** Points affected by the change in the form. */
export function preview(form) {
  const standard = standardKeys();
  return previewReview(facts(), {
    kind: form.kind,
    option: form.option,
    block: oversight(),
    profile: M.systemProfile(),
    edges: relations(),
    isStandard: (th) => standard.has(th.key),
    catalogue: form.kind === 'catalogue' ? catalogueFacts() : undefined,
    changedAt: form.changedAt || facts().today,
    skip: new Set(Object.keys(form.out)),
    added: form.added,
  });
}
export const dates = () => reviewDates(oversight(), facts());

/** "#47 Name" of a threat, also of one that was merged into another; '' when it is gone. */
export function threatName(key) {
  const th = M.threatOrMerged(key);
  return th ? `${M.threatNo(th)} ${th.name}` : '';
}
// A review keeps the names it was started with: after another catalogue was imported, a number can stand
// for another threat. While it is the same threat, the name follows the language of the interface.
function recordedThreat(key, name) {
  if (!name || isRecordedThreat(key, name)) return threatName(key) || `#${key}`;
  return `#${key} ${name}`;
}
/** Name of the threat or measure of a point; '' for a measure that is gone and was not named. */
export function recordedName(item) {
  if (item.type !== 'evidence') return recordedThreat(item.ref, item.params.name);
  const m = measureOf(item.ref);
  return m ? M.titleOf(m.source) : item.params.name || item.ref;
}
/** The points of a preview with the names the review keeps. */
export const withNames = (items) =>
  items.map((item) => {
    if (item.type === 'legal') return item;
    const by = M.threatOrMerged(item.params.threat || item.params.from);
    const own =
      item.type === 'evidence'
        ? M.titleOf(measureOf(item.ref).source)
        : M.threatOrMerged(item.ref).name;
    return {
      ...item,
      params: { ...item.params, name: recordedText(own), ...(by ? { byName: recordedText(by.name) } : {}) },
    };
  });

export const factOf = (key) => facts().threats.find((th) => th.key === key) || null;
export const measureOf = (id) => facts().measures.find((m) => m.id === id) || null;

/** What the option of a change is called: answer of the system profile, threat or catalogue version. */
export function optionName(kind, option) {
  if (!option) return '';
  if (REVIEW_AXIS[kind]) return M.profileOptionLabel(REVIEW_AXIS[kind], option);
  if (kind === 'incident') return threatName(option) || `#${option}`;
  return kind === 'catalogue' ? versionText(option) : option;
}
/** Reason of a point in words; '' for a reason this version does not know. */
export function reasonName(review, item) {
  if (item.type === 'legal') return t(`v2.ueberpruefung.legal.${item.ref}.text`);
  const key = `v2.ueberpruefung.reason.${item.reason}`;
  const { option, threat, from, byName } = item.params;
  const text = t(key, {
    option: option ? optionName(item.params.kind || review.kind, option) : '',
    threat: threat ? recordedThreat(threat, byName) : '',
    from: from ? recordedThreat(from, byName) : '',
  });
  return text === key ? '' : text;
}

// ── System profile ─────────────────────────────────────────────────────────
const FIELDS = { systemTypes: 'systemTypes', userGroup: 'users' };
/** Parts addToProfile() writes (recordStep, undo.js); the project fields follow from the profile. */
export const PROFILE_PARTS = { project: revertEntries, system: revertEntries };

/**
 * Adds the reported option to the system profile, with the project fields that follow from it. A field
 * whose question has no answer stays as it is. Returns the undo function.
 */
export function addToProfile(kind, option) {
  const axis = REVIEW_AXIS[kind];
  const done = recordStep(PROFILE_PARTS, { whole: true });
  const { after: profile } = profileAround(M.systemProfile(), axis, option);
  const derived = M.SP.deriveStep1Fields(profile);
  store.set(`project.${SYSTEM_PROFILE_STATE_KEY}`, profile, { silent: true });
  for (const [field, source] of [['systemTypes', 'arch'], ['userGroup', 'users']]) {
    if (!profile[source].length) continue;
    store.set(`project.${field}`, derived[field], { silent: true });
    store.set(`system.${FIELDS[field]}`, derived[field], { silent: true });
  }
  store.emit({ type: 'doc', path: `project.${SYSTEM_PROFILE_STATE_KEY}` });
  return done();
}
