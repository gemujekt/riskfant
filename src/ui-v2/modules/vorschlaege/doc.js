// Proposals inside the assessment document: key `aiProposals` next to `assessments`. Pure functions
// over plain data; the state-shape and evaluation writers of the release are handed in (helpers), so
// adopting writes exactly what a person writes in the workbench.
//
// Rule: a proposal is not an assessment. While a threat's proposal is open its real entry in
// `assessments` stays untouched; only adopting writes it. Whether an adopted proposal was changed
// afterwards follows from a snapshot of the values written at adoption, so the sealed assessment state
// of the domain core stays as it is.
//
// Shape of an item (key = threat key in `assessments`):
//   { threatId, proposal, state, decidedAt, adopted?, from?, batch?, next? }
//   from   checksum of the file the proposal came from (block.sources names generator and date)
//   batch  time of the collective adoption the proposal was adopted with; absent when adopted singly
//   aside  list next to `items`: { item, threat } of proposals whose threat the catalogue in use does
//          not hold. They are kept and never shown or adopted until a catalogue holds it again.
//   next   { proposal, from }: a later proposal for a threat whose earlier proposal was adopted. The
//          adopted assessment stays valid; `next` waits for a decision next to it.
// A proposal that waits for a decision is "pending": an item in state proposed, or the `next` of an
// adopted item. Adding a further file to the open assessment (mergeProposals) only ever writes
// pending proposals, never an entry in `assessments`.
import { isSameThreat } from '../../../data/threats/threat-identity.js';
import { canonicalJson, checkProposalShape, checkProposalRules, PROFILE_AXES } from './file.js';

export const AI_KEY = 'aiProposals';
export const STATES = Object.freeze(['proposed', 'adopted', 'discarded']);

/**
 * Build the `aiProposals` block from a checked file.
 * @param file checked proposal file (parseProposalFile)
 * @param keyOf threatId -> key in `assessments` (the threat's `number` as a string)
 */
export function proposalsBlock(file, fileHash, keyOf) {
  const items = {};
  for (const p of file.proposals) items[keyOf(p.threatId)] = freshItem(p, fileHash);
  const source = sourceOf(file, fileHash);
  return {
    v: 1,
    source,
    sources: [source],
    protectionNeed: file.protectionNeed ?? null,
    profile: file.profile,
    profileState: 'proposed',
    items,
  };
}

const freshItem = (proposal, fileHash) => ({
  threatId: proposal.threatId,
  proposal,
  state: 'proposed',
  decidedAt: null,
  from: fileHash,
});

/** What the block keeps about a file. */
export const sourceOf = (file, fileHash) => ({
  generator: file.generator,
  createdAt: file.createdAt,
  catalog: { id: file.catalog.id, version: file.catalog.version },
  rulesVersion: file.rulesVersion,
  systemId: file.system.id,
  fileHash,
  // The default protection need belongs to the file: its proposals fall back to this value only.
  protectionNeed: file.protectionNeed ?? null,
});

/** New assessment document from a base document and a checked file. */
export function docFromProposals(file, fileHash, baseDoc, keyOf) {
  const doc = JSON.parse(JSON.stringify(baseDoc));
  const name = file.system.name;
  doc.project = { ...(doc.project || {}), name };
  doc.system = { ...(doc.system || {}), name };
  if (file.system.description) {
    doc.project.description = file.system.description;
    doc.system.description = file.system.description;
  }
  if (file.system.owner) {
    doc.project.owner = file.system.owner;
    doc.system.owner = file.system.owner;
  }
  doc[AI_KEY] = proposalsBlock(file, fileHash, keyOf);
  return doc;
}

/**
 * The stored block after another catalogue took over. A proposal stays at its threat only while the
 * new catalogue holds the same threat; otherwise it is set aside with what identifies the threat.
 * One set aside earlier returns once its threat is back and has no other proposal.
 * @param raw stored block; anything that is not a block of this version is handed back unchanged
 * @param before threats of the catalogue so far
 * @param after threats of the new catalogue
 * @returns {{ block: any, setAside: number[] }} numbers of the threats, as they were
 */
export function moveProposals(raw, before, after) {
  if (!isObj(raw) || raw.v !== 1 || !isObj(raw.items)) return { block: raw, setAside: [] };
  const byId = new Map(before.map((threat) => [threat.id, threat]));
  const items = {};
  const aside = [];
  const setAside = [];
  for (const [key, item] of Object.entries(raw.items)) {
    const threat = byId.get(item?.threatId);
    // An entry that does not belong to its place is not shown today either; it stays as it is.
    if (!threat || String(threat.number) !== key) {
      const taken = after.some((next) => next.id === item?.threatId || String(next.number) === key);
      if (taken) aside.push({ item, threat: { id: String(item?.threatId || '') } });
      else items[key] = item;
      continue;
    }
    const same = after.find((next) => next.status !== 'retired' && isSameThreat(threat, next));
    if (same) {
      items[String(same.number)] = item;
      continue;
    }
    const { id, number, nameKey, descriptionKey, descKey } = threat;
    aside.push({ item, threat: { id, nameKey, descriptionKey: descriptionKey || descKey } });
    setAside.push(Number(number));
  }
  for (const entry of asideOf(raw)) {
    const home = after.find((next) => next.status !== 'retired' && isSameThreat(entry.threat, next));
    if (home && !Object.hasOwn(items, String(home.number))) items[String(home.number)] = entry.item;
    else aside.push(entry);
  }
  const { aside: _aside, ...rest } = raw;
  return {
    block: { ...rest, items, ...(aside.length ? { aside } : {}) },
    setAside: setAside.sort((a, b) => a - b),
  };
}
const asideOf = (raw) => (Array.isArray(raw?.aside) ? raw.aside.filter(isObj) : []);

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const onlyKeys = (o, keys) => Object.keys(o).every((k) => keys.includes(k));
const isText = (v, max) => typeof v === 'string' && v.length <= max;
const isHash = (v) => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
const isStamp = (v) =>
  typeof v === 'string' &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(v) &&
  !Number.isNaN(Date.parse(v));
const isNeed = (v) => Number.isInteger(v) && v >= 0 && v <= 3;
// Counts characters like the check of the file, so a text that passed it is not cut inside one.
const cut = (v, max) => (typeof v === 'string' ? [...v].slice(0, max).join('') : '');

// The snapshot written at adoption (valueSnapshot): nothing but these values in these ranges.
const SNAPSHOT_KEYS = Object.freeze([
  'relevant',
  's',
  'brutto',
  'netto',
  'begruendung',
  'neinBegruendung',
  'controls',
]);
const isLevel = (v, max) => v == null || (Number.isInteger(v) && v >= 0 && v <= max);
const isPanelSnapshot = (p) =>
  isObj(p) && onlyKeys(p, ['lto', 'vf']) && isLevel(p.lto, 4) && isLevel(p.vf, 4);
export const isValueSnapshot = (a) =>
  isObj(a) &&
  onlyKeys(a, SNAPSHOT_KEYS) &&
  (a.relevant == null || typeof a.relevant === 'boolean') &&
  isLevel(a.s, 3) &&
  isPanelSnapshot(a.brutto) &&
  isPanelSnapshot(a.netto) &&
  isText(a.begruendung, SNAPSHOT_TEXT_MAX) &&
  isText(a.neinBegruendung, SNAPSHOT_TEXT_MAX) &&
  Array.isArray(a.controls) &&
  a.controls.length <= SNAPSHOT_CONTROLS_MAX &&
  a.controls.every((c) => isText(c, SNAPSHOT_CONTROL_MAX));

// The snapshot only serves the comparison "unchanged since adoption". What is written keeps the
// limits the reading asks for: a longer text is kept as its beginning plus length and a checksum of
// the whole text, a longer list as its beginning plus a checksum of the rest. The comparison stays
// exact for all practical purposes, and nothing a person can enter makes a snapshot unreadable.
const SNAPSHOT_TEXT_MAX = 20000;
const SNAPSHOT_CONTROL_MAX = 4000;
const SNAPSHOT_CONTROLS_MAX = 500;
function checksum(text) {
  let a = 0x811c9dc5;
  let b = 0x9e3779b9 ^ text.length;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193);
    b = (Math.imul(b ^ c, 0x85ebca6b) + (b >>> 13)) | 0;
  }
  return (a >>> 0).toString(16).padStart(8, '0') + (b >>> 0).toString(16).padStart(8, '0');
}
const clip = (text, max) =>
  text.length <= max ? text : `${text.slice(0, max - 40)}#${text.length}:${checksum(text)}`;
const clipList = (list, max) =>
  list.length <= max
    ? list
    : [...list.slice(0, max - 1), `#${list.length}:${checksum(list.slice(max - 1).join('\n'))}`];

// Files kept beyond the ones a proposal still names; the list a block may hold when read follows
// from the most proposals a block holds (each with one later proposal next to it).
const SOURCE_LIMIT = 100;
const ITEM_LIMIT = 500;
const SOURCE_READ_LIMIT = SOURCE_LIMIT + 2 * ITEM_LIMIT;
// A stored entry that does not pass the check is kept as it is while it is small enough.
const HELD_MAX_CHARS = 200000;
/** What is kept about a file, rebuilt field by field: nothing else of a stored source survives. */
function cleanSource(raw) {
  const src = isObj(raw) ? raw : {};
  const systemId = cut(src.systemId, 100);
  return {
    generator: cut(src.generator, 200),
    createdAt: cut(src.createdAt, 64),
    catalog: {
      id: cut(src.catalog?.id, 100),
      version: cut(src.catalog?.version, 50),
    },
    rulesVersion: cut(src.rulesVersion, 50),
    systemId: /^[a-z0-9][a-z0-9._-]{0,99}$/.test(systemId) ? systemId : '',
    fileHash: isHash(src.fileHash) ? src.fileHash : '',
    // Absent when the file sets no default of its own; its proposals then fall back to the block.
    ...(Object.hasOwn(src, 'protectionNeed')
      ? { protectionNeed: isNeed(src.protectionNeed) ? src.protectionNeed : null }
      : {}),
  };
}

/**
 * Default protection need for a proposal: the default of the file it came from. A proposal never
 * takes the default of another file. A source without its own default uses the value of the block.
 */
export function needFor(block, from) {
  if (!from) return block.protectionNeed;
  const src = block.sources.find((s) => s.fileHash === from);
  // A proposal whose file is not known has no default: it never takes the value of another file.
  if (!src) return null;
  return Object.hasOwn(src, 'protectionNeed') ? src.protectionNeed : block.protectionNeed;
}

/**
 * The stored block as the views may rely on it. A block comes from the browser storage or from a
 * project file, so it is checked like a proposal file, against the same catalogue: an item stays only
 * when its key is the key of its threat, its proposal is a complete proposal whose mitigations belong
 * to that threat and which keeps the rules of a proposal, and what was recorded about a decision has
 * the shape the application writes. Everything else is left out item by item; a block of another
 * version or without a usable profile counts as absent. The result is rebuilt from the known fields,
 * so nothing unknown is carried along.
 * @param threats catalogue of the application: Map<threatId, { key, mitigationIds: Set<string> }>.
 *   Without it nothing can be checked and the block counts as absent.
 * @param held optional record of what was left out: { items, next, count, dropped }; count is
 *   what is kept, dropped what cannot be kept (no usable key, too large, beyond the limit). An entry can fail for a
 *   reason that passes, like another catalogue, so it is not thrown away: it is counted, named to
 *   the person and written back unchanged (withHeld) until the person removes it.
 */
export function normalizeBlock(raw, threats, held = null) {
  const leftOut = (key, entry, slot) => {
    if (!held) return;
    // Only what is really kept counts as kept; everything else is counted as not kept, so the
    // person is told the truth about both.
    let kept = false;
    if (/^\d{1,6}$/.test(key)) {
      try {
        if (JSON.stringify(entry).length <= HELD_MAX_CHARS) {
          held[slot][key] = entry;
          kept = true;
        }
      } catch {
        // Content that cannot be written is not kept.
      }
    }
    if (kept) held.count += 1;
    else held.dropped = (held.dropped || 0) + 1;
  };
  if (!(threats instanceof Map)) return null;
  if (!isObj(raw) || raw.v !== 1 || !isObj(raw.items) || !isObj(raw.profile)) return null;
  const profile = {};
  for (const a of PROFILE_AXES)
    if (Array.isArray(raw.profile[a]))
      profile[a] = raw.profile[a]
        .filter((x) => typeof x === 'string' && /^[A-Za-z][A-Za-z0-9]{0,63}$/.test(x))
        .slice(0, 50);
  const source = cleanSource(raw.source);
  const sources = (Array.isArray(raw.sources) && raw.sources.length ? raw.sources : [raw.source])
    .slice(0, SOURCE_READ_LIMIT)
    .map(cleanSource);
  const protectionNeed = isNeed(raw.protectionNeed) ? raw.protectionNeed : null;
  const needs = { sources, protectionNeed };

  const items = {};
  const entries = Object.entries(raw.items);
  if (held) held.dropped = (held.dropped || 0) + Math.max(0, entries.length - ITEM_LIMIT);
  for (const [key, it] of entries.slice(0, ITEM_LIMIT)) {
    if (!/^\d{1,6}$/.test(key) || !isObj(it) || !STATES.includes(it.state)) {
      leftOut(key, it, 'items');
      continue;
    }
    const th = typeof it.threatId === 'string' ? threats.get(it.threatId) : null;
    // The key decides where a proposal is shown and written: it has to be the key of its threat.
    if (!th || th.key !== key) {
      leftOut(key, it, 'items');
      continue;
    }
    const from = isHash(it.from) ? it.from : null;
    const fits = (p, origin) => {
      const errors = [];
      checkProposalShape(p, '', errors);
      if (errors.length || p.threatId !== it.threatId) return false;
      const rules = checkProposalRules(p, th, needFor(needs, origin));
      return !rules.unknown.length && !rules.logic.length;
    };
    if (!fits(it.proposal, from) || (it.state === 'adopted' && !isValueSnapshot(it.adopted))) {
      leftOut(key, it, 'items');
      continue;
    }
    const item = {
      threatId: it.threatId,
      proposal: it.proposal,
      state: it.state,
      decidedAt: it.state !== 'proposed' && isStamp(it.decidedAt) ? it.decidedAt : null,
    };
    if (it.state === 'adopted') {
      item.adopted = it.adopted;
      if (isStamp(it.batch)) item.batch = it.batch;
      // A later proposal only stands next to an adopted one, and only when it is a valid proposal.
      const nextFrom = isObj(it.next) && isHash(it.next.from) ? it.next.from : null;
      if (isObj(it.next) && fits(it.next.proposal, nextFrom))
        item.next = { proposal: it.next.proposal, ...(nextFrom ? { from: nextFrom } : {}) };
      else if (it.next !== undefined) leftOut(key, it.next, 'next');
    }
    if (from) item.from = from;
    items[key] = item;
  }
  if (held) {
    held.aside = asideOf(raw);
    held.count += held.aside.length;
  }
  return {
    v: 1,
    source,
    sources,
    protectionNeed,
    profile,
    profileState: raw.profileState === 'confirmed' ? 'confirmed' : 'proposed',
    items,
    ...(raw.registerHint === 'dismissed' ? { registerHint: 'dismissed' } : {}),
  };
}

// The catalogue a stored block is checked against comes from the application (context.js); this
// module stays free of the store. The provider hands back the same Map while the catalogue is the
// same, so a block is checked once per content and catalogue.
let catalogThreats = null;
const normalized = new WeakMap();
export function setBlockCatalog(provider) {
  catalogThreats = typeof provider === 'function' ? provider : null;
}

const NOTHING_HELD = Object.freeze({
  items: Object.freeze({}),
  next: Object.freeze({}),
  aside: Object.freeze([]),
  count: 0,
  dropped: 0,
});
function readBlock(doc) {
  const raw = doc?.[AI_KEY];
  if (!isObj(raw))
    return { block: null, held: NOTHING_HELD, unreadable: raw !== undefined && raw !== null };
  let threats = null;
  let block = null;
  let held = { items: {}, next: {}, aside: [], count: 0, dropped: 0 };
  try {
    threats = catalogThreats ? catalogThreats() : null;
    const hit = normalized.get(raw);
    if (hit && hit.threats === threats) return hit;
    block = normalizeBlock(raw, threats, held);
  } catch {
    // Content that cannot even be checked counts as absent.
    block = null;
  }
  if (!block) held = NOTHING_HELD;
  // Something is stored, but not as a block this application can read (another version, damaged).
  const out = { threats, block, held, unreadable: !block };
  normalized.set(raw, out);
  return out;
}
export const blockOf = (doc) => readBlock(doc).block;
/** Stored entries of the block that did not pass the check: { items, next, count, dropped }. */
export const heldOf = (doc) => readBlock(doc).held;
/**
 * What is stored in place of the block when the application cannot read it as a whole, for example
 * a block of a later version; undefined when there is a readable block or none. Such content is
 * never shown or used, and it is never written over without a person confirming it.
 */
export const unreadableBlockOf = (doc) => (readBlock(doc).unreadable ? doc[AI_KEY] : undefined);

/**
 * The block as it is written: with the stored entries that did not pass the check put back
 * unchanged, so reading strictly never removes anything for good. An entry of the block itself
 * always comes first. Entries put back are checked again at every reading and are never shown,
 * adopted or written anywhere else while they do not pass.
 */
export function withHeld(block, held) {
  if (!block || !held?.count) return block;
  const items = { ...block.items };
  for (const [key, raw] of Object.entries(held.items))
    if (!Object.hasOwn(items, key)) items[key] = raw;
  for (const [key, raw] of Object.entries(held.next))
    if (items[key]?.state === 'adopted' && items[key].next === undefined)
      items[key] = { ...items[key], next: raw };
  return { ...block, items, ...(held.aside?.length ? { aside: held.aside } : {}) };
}
export const itemOf = (doc, key) => blockOf(doc)?.items?.[String(key)] || null;
/** The proposal of an item that waits for a decision, with the file it came from; null when decided. */
export const pendingOf = (item) =>
  item?.next
    ? { proposal: item.next.proposal, from: item.next.from || null, beside: true }
    : item?.state === 'proposed'
      ? { proposal: item.proposal, from: item.from || null, beside: false }
      : null;
export const openKeys = (doc) =>
  Object.entries(blockOf(doc)?.items || {})
    .filter(([, it]) => pendingOf(it))
    .map(([k]) => k);
/** Generator and date of the file a proposal came from; the first file for items without a mark. */
const NO_SOURCE = Object.freeze(cleanSource(null));
/** The file a proposal came from. An unknown file is not replaced by another one. */
export const sourceFor = (block, fileHash) =>
  fileHash ? block.sources.find((s) => s.fileHash === fileHash) || NO_SOURCE : block.source;
export const openProposalCount = (doc) => openKeys(doc).length;
export const profileConfirmed = (doc) => blockOf(doc)?.profileState === 'confirmed';

/** The values a person sees and edits; compared to tell adopted from changed. */
export function valueSnapshot(entry, TH) {
  const e = TH.normalizeEntry(entry || TH.blankEntry());
  return {
    relevant: e.relevant,
    s: e.s,
    brutto: { lto: e.brutto?.lto ?? null, vf: e.brutto?.vf ?? null },
    netto: { lto: e.netto?.lto ?? null, vf: e.netto?.vf ?? null },
    begruendung: clip(e.begruendung || '', SNAPSHOT_TEXT_MAX),
    neinBegruendung: clip(e.neinBegruendung || '', SNAPSHOT_TEXT_MAX),
    controls: clipList(
      TH.readPlannedItems(e)
        .map((x) => clip(String(x.controlId || x.text || ''), SNAPSHOT_CONTROL_MAX))
        .sort(),
      SNAPSHOT_CONTROLS_MAX,
    ),
  };
}

// implemented -> done; planned and open -> open: a planned measure is not started. not-applicable adds
// no item.
const PLANNED_STATUS = { implemented: 'done', planned: 'open', open: 'open' };

/**
 * Write a proposal into a threat entry with the release writers. The proposal replaces the values of
 * the entry: a value it does not name is cleared and stays open, never mixed with an earlier rating.
 * @param helpers { TH, EV, model, mitLabel(id) -> text, locale, threatId }
 */
export function entryFromProposal(entry, p, defaultNeed, helpers) {
  const { TH, EV, model } = helpers;
  let en = TH.withRelevant(entry, p.relevant);
  if (!p.relevant) return TH.withNonRelevanceJustification(en, p.justification);
  const need = p.protectionNeed ?? defaultNeed;
  en = EV.withPanelAxisValue(en, 'inherent', 's', Number.isInteger(need) ? need : null, model);
  for (const [panel, src] of [
    ['inherent', p.inherent],
    ['residual', p.residual],
  ]) {
    en = EV.clearPanel(en, panel, model);
    if (Number.isInteger(src?.likelihood))
      en = EV.withPanelAxisValue(en, panel, 'lto', src.likelihood, model);
    if (Number.isInteger(src?.exploitability))
      en = EV.withPanelAxisValue(en, panel, 'vf', src.exploitability, model);
  }
  en = TH.withJustification(en, p.justification);
  const have = TH.readPlannedItems(en);
  const add = Object.entries(p.mitigations || {})
    .filter(([id, st]) => PLANNED_STATUS[st] && !have.some((x) => x.controlId === id))
    .map(([id, st]) => ({
      source: 'recommended',
      text: helpers.mitLabel(id),
      controlId: id,
      status: PLANNED_STATUS[st],
      locale: helpers.locale,
      threatId: helpers.threatId,
    }));
  if (add.length) en = TH.withPlannedItems(en, [...have, ...add]);
  return en;
}

/**
 * Values a relevant proposal leaves open, so that adopting it does not yield a complete assessment:
 * protection need (when the file gives no default either), likelihood and exploitability without
 * mitigations. A proposal without values with mitigations is complete; that part is assessed by a person.
 * @returns {Array<'protectionNeed'|'likelihood'|'exploitability'>} empty for a complete or non-relevant proposal
 */
export function missingProposalValues(p, defaultNeed = null) {
  if (!p?.relevant) return [];
  const missing = [];
  if (!Number.isInteger(p.protectionNeed ?? defaultNeed)) missing.push('protectionNeed');
  if (!Number.isInteger(p.inherent?.likelihood)) missing.push('likelihood');
  if (!Number.isInteger(p.inherent?.exploitability)) missing.push('exploitability');
  return missing;
}

/**
 * Record a decision on the pending proposal of one threat; returns a new block.
 * @param batch time stamp of a collective adoption (ISO), absent for a single decision
 */
export function decide(
  block,
  key,
  state,
  { now = new Date(), snapshot = null, batch = null } = {},
) {
  if (!STATES.includes(state)) throw new Error(`unknown proposal state ${state}`);
  const it = block?.items?.[String(key)];
  if (!it) return block;
  const put = (item) => ({ ...block, items: { ...block.items, [String(key)]: item } });
  if (it.next) {
    // A later proposal next to an adopted one: adopting makes it the adopted proposal, discarding
    // drops it and leaves the adopted proposal and its assessment as they are.
    const { next: later, ...kept } = it;
    if (state === 'proposed') return block;
    if (state === 'discarded') return put(kept);
    const adopted = {
      threatId: it.threatId,
      proposal: later.proposal,
      state: 'adopted',
      decidedAt: now.toISOString(),
      adopted: snapshot,
      ...(later.from ? { from: later.from } : {}),
      ...(batch ? { batch } : {}),
    };
    return put(adopted);
  }
  const item = { ...it, state, decidedAt: state === 'proposed' ? null : now.toISOString() };
  delete item.batch;
  if (state === 'adopted') {
    item.adopted = snapshot;
    if (batch) item.batch = batch;
  } else delete item.adopted;
  return put(item);
}

// ── Adding a further file to the open assessment ───────────────────────────
export const MERGE_KINDS = Object.freeze([
  'new',
  'replacesOpen',
  'besideAssessment',
  'reopensDiscarded',
  'unchanged',
]);

/** Axes on which two profiles differ (answers compared as sets). */
export function profileDifferences(a, b) {
  const set = (p, axis) => [...new Set(Array.isArray(p?.[axis]) ? p[axis] : [])].sort().join('|');
  return PROFILE_AXES.filter((axis) => set(a, axis) !== set(b, axis));
}
export const profileIsEmpty = (p) =>
  PROFILE_AXES.every((axis) => !Array.isArray(p?.[axis]) || !p[axis].length);

/**
 * What adding a checked file to the open assessment would do, per proposal. Nothing is written.
 *  - new               the threat has neither a decision nor a proposal: an open proposal
 *  - replacesOpen      the threat has an open proposal: the later proposal takes its place
 *  - besideAssessment  the threat is already decided (by hand or from an adopted proposal): the
 *                      assessment stays valid, the proposal stands next to it until a person decides
 *  - reopensDiscarded  the proposal of the threat was discarded and the file brings another one: it
 *                      is open again and waits for a new decision
 *  - unchanged         the same proposal is already there (a discarded one stays discarded)
 * A proposal is the same only when its content is the same and it falls back to the same default
 * protection need; the proposals of a file are kept as the file has them.
 * @param isDecided key -> whether the threat has a decision in `assessments`
 */
export function mergePlan(block, file, keyOf, isDecided) {
  const fileNeed = file.protectionNeed ?? null;
  const rows = file.proposals.map((p) => {
    const key = keyOf(p.threatId);
    const it = block?.items?.[key];
    const reliesOnDefault = p.relevant && p.protectionNeed === undefined;
    const same = (q, from) =>
      q != null &&
      canonicalJson(q) === canonicalJson(p) &&
      (!reliesOnDefault || needFor(block, from) === fileNeed);
    const pending = it ? pendingOf(it) : null;
    let kind;
    if (it && (same(pending?.proposal, pending?.from) || (!it.next && same(it.proposal, it.from))))
      kind = 'unchanged';
    else if (it?.state === 'adopted' || isDecided(key)) kind = 'besideAssessment';
    else if (it?.state === 'proposed') kind = 'replacesOpen';
    else if (it?.state === 'discarded') kind = 'reopensDiscarded';
    else kind = 'new';
    return { key, threatId: p.threatId, kind, proposal: p };
  });
  const counts = Object.fromEntries(MERGE_KINDS.map((k) => [k, 0]));
  for (const r of rows) counts[r.kind] += 1;
  return { rows, counts };
}

/**
 * Add a checked file to the proposals of the open assessment; returns the new block. Only the block
 * changes: no entry in `assessments` is written, so every existing assessment stays valid.
 * @param profile profile the block gets when the assessment has no proposals yet:
 *   { profile, state: 'proposed' | 'confirmed' }
 */
export function mergeProposals(block, file, fileHash, keyOf, isDecided, { profile } = {}) {
  const source = sourceOf(file, fileHash);
  const base = block
    ? { ...block, items: { ...block.items } }
    : {
        v: 1,
        source,
        sources: [],
        protectionNeed: file.protectionNeed ?? null,
        profile: profile?.profile ?? file.profile,
        profileState: profile?.state === 'confirmed' ? 'confirmed' : 'proposed',
        items: {},
      };
  const known = [...base.sources.filter((s) => s.fileHash !== fileHash), source];
  for (const row of mergePlan(block, file, keyOf, isDecided).rows) {
    if (row.kind === 'unchanged') continue;
    const p = row.proposal;
    const it = base.items[row.key];
    if (row.kind === 'besideAssessment' && it?.state === 'adopted')
      base.items[row.key] = { ...it, next: { proposal: p, from: fileHash } };
    else base.items[row.key] = freshItem(p, fileHash);
  }
  // A file stays in the list while a proposal names it: its default protection need and the name of
  // its tool belong to that proposal. Beyond those, the latest files are kept.
  const named = new Set();
  for (const it of Object.values(base.items)) {
    if (it.from) named.add(it.from);
    if (it.next?.from) named.add(it.next.from);
  }
  const latest = new Set(known.slice(-SOURCE_LIMIT));
  base.sources = known.filter((s) => named.has(s.fileHash) || latest.has(s));
  return base;
}

/** The time stamps of collective adoptions in the block, latest first. */
export const batchStamps = (block) =>
  [
    ...new Set(
      Object.values(block?.items || {})
        .map((it) => it.batch)
        .filter(Boolean),
    ),
  ]
    .sort()
    .reverse();

export const dismissRegisterHint = (block) => ({ ...block, registerHint: 'dismissed' });

export const confirmProfile = (block) => ({ ...block, profileState: 'confirmed' });

/** Origin shown at a threat: proposed, adopted (unchanged), edited (changed after adoption), discarded. */
export function originFor(item, currentEntry, TH) {
  if (!item) return null;
  if (item.state !== 'adopted') return item.state;
  try {
    return canonicalJson(valueSnapshot(currentEntry, TH)) === canonicalJson(item.adopted)
      ? 'adopted'
      : 'edited';
  } catch {
    // A snapshot that cannot be compared says nothing about "unchanged".
    return 'edited';
  }
}

// ── Taking a step back ──────────────────────────────────────────────────────
// A step is taken back for the threats it wrote, nothing else: what a person decided at other
// threats in the meantime stays.

/** The entries of `keys` as they were in `before`; every other entry of `current` stays. */
export function restoreEntries(current, before, keys) {
  const out = { ...(current || {}) };
  for (const key of keys) {
    if (before && Object.hasOwn(before, key)) out[key] = before[key];
    else delete out[key];
  }
  return out;
}

/**
 * The proposals of `keys` as they were in `before` (the block before the step, null when there was
 * none); every other proposal of `now` stays. With `fileHash` the file of the step leaves the list of
 * sources. Null when there was no block before and nothing else is left in it.
 */
export function restoreItems(now, before, keys, fileHash = null) {
  const items = { ...now.items };
  for (const key of keys) {
    if (before && Object.hasOwn(before.items, key)) items[key] = before.items[key];
    else delete items[key];
  }
  if (!before && !Object.keys(items).length) return null;
  const sources = fileHash
    ? before
      ? before.sources
      : now.sources.filter((src) => src.fileHash !== fileHash)
    : now.sources;
  return { ...now, items, sources: sources.length ? sources : now.sources };
}
