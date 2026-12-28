// Workbench banner (profile first, open proposals, list of all proposals), the proposal block at the
// top of a threat's detail and the line on the overview of the risk check. Every assessment write goes
// through the release writers (doc.js entryFromProposal with the model's TH/EV); the proposal block
// itself is stored under `aiProposals`.
//
// Texts of a proposal file are untrusted and only reach the page as text nodes (proposal-parts.js).
import { h, icon, fmtDate } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { recordStep, revertEntries, same } from '../../lib/undo.js';
import { toast, go, confirmDialog } from '../../shell/services.js';
import { t } from '../../lib/rkf.js';
import * as M from '../risiko/model.js';
import * as SP from '../../../threat-profiles/system-profile-model.js';
import { SYSTEM_PROFILE_STATE_KEY } from '../../../core/system-profile-state.js';
import {
  AI_KEY,
  blockOf,
  itemOf,
  openKeys,
  pendingOf,
  sourceFor,
  profileConfirmed,
  confirmProfile,
  decide,
  entryFromProposal,
  valueSnapshot,
  originFor,
  missingProposalValues,
  dismissRegisterHint,
  needFor,
  restoreEntries,
  restoreItems,
  heldOf,
  withHeld,
} from './doc.js';
import { threatLabel, currentSummary, proposalBody, fileText } from './proposal-parts.js';
import { writeHelpers, proposedProfileLabels } from './context.js';
import { batchAdoptDialog } from './batch-dialog.js';

// Every writing puts the stored entries back that did not pass the check, so nothing is removed
// from the assessment without a person deciding it (removeHeld).
const saveBlock = (block) => store.set(AI_KEY, withHeld(block, heldOf(store.doc)));

/** Stored proposals that do not pass the check: named, kept, and removed only on request. */
function heldNotice() {
  const { count: n, dropped = 0 } = heldOf(store.doc);
  if (!n && !dropped) return null;
  return h(
    'div',
    { class: 'callout warn ai-held', 'data-ai': 'held', 'data-count': String(n) },
    icon('warn', 14),
    h(
      'div',
      { class: 'stack-s grow' },
      h('b', {}, t('v2.ai.held.title')),
      n ? h('span', {}, t('v2.ai.held.text', { n })) : null,
      dropped
        ? h('span', { 'data-ai': 'held-dropped' }, t('v2.ai.held.dropped', { n: dropped }))
        : null,
      n
        ? h(
            'span',
            { class: 'row' },
            h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                'data-ai': 'held-remove',
                onclick: () =>
                  confirmDialog({
                    title: t('v2.ai.held.removeTitle'),
                    text: t('v2.ai.held.removeText'),
                    confirmLabel: t('v2.ai.held.remove'),
                    onConfirm: () => store.set(AI_KEY, blockOf(store.doc)),
                  }),
              },
              t('v2.ai.held.remove'),
            ),
          )
        : null,
    ),
  );
}
const byNumber = (a, b) => Number(a) - Number(b);
const uiState = () => store.ui('aiProposals', () => ({ listOpen: false, listFilter: 'all' }));
const isDecided = (key) => M.entryOf(key).relevant != null;
const isRecord = (v) => v != null && typeof v === 'object' && !Array.isArray(v);

// ── Profile ────────────────────────────────────────────────────────────────
// Undo of the confirmation: the proposals decided since keep their state.
const revertConfirmation = (now, before, after) => ({
  next: { ...now, profileState: before.profileState },
  complete: now?.profileState === after.profileState,
});
function adoptProfile({ thenEdit = false } = {}) {
  const block = blockOf(store.doc);
  if (!block) return;
  // The project fields follow from the profile, so they go back with it or stay with it.
  const done = recordStep(
    { project: revertEntries, system: revertEntries, [AI_KEY]: revertConfirmation },
    { whole: true },
  );
  const profile = SP.normalizeSystemProfile({ ...block.profile, origin: SP.ORIGINS.USER });
  store.set(`project.${SYSTEM_PROFILE_STATE_KEY}`, profile, { silent: true });
  const d = SP.deriveStep1Fields(profile);
  for (const [k, systemKey] of [
    ['systemTypes', 'systemTypes'],
    ['userGroup', 'users'],
    ['deploymentPhase', 'phase'],
  ]) {
    store.set(`project.${k}`, d[k], { silent: true });
    store.set(`system.${systemKey}`, d[k], { silent: true });
  }
  saveBlock(confirmProfile(block));
  toast(t('v2.ai.banner.profileAdopted'), {
    saved: true,
    kind: 'success',
    undo: done(),
  });
  if (thenEdit) go('system');
}

// ── List of all proposals ──────────────────────────────────────────────────
export const LIST_FILTERS = Object.freeze(['all', 'open', 'single', 'batch', 'discarded']);

/** State of one item for the list: the origin, whether a proposal waits, whether it came in a batch. */
function rowState(item, key) {
  const pending = pendingOf(item);
  const origin = originFor(item, M.entryOf(key), M.TH);
  const adopted = origin === 'adopted' || origin === 'edited';
  return {
    origin,
    pending: !!pending,
    beside: !!pending && (pending.beside || isDecided(key)),
    batch: adopted && !!item.batch,
    single: adopted && !item.batch,
  };
}
const matchesFilter = (s, filter) =>
  filter === 'open'
    ? s.pending
    : filter === 'single'
      ? s.single
      : filter === 'batch'
        ? s.batch
        : filter === 'discarded'
          ? s.origin === 'discarded'
          : true;

/** All proposals with their state, so decided and discarded ones can be found again. */
function proposalList(block, select) {
  const ui = uiState();
  if (!LIST_FILTERS.includes(ui.listFilter)) ui.listFilter = 'all';
  const list = h('ul', { class: 'ai-list', 'data-ai': 'list-items' });
  const fillList = () => {
    const rows = Object.keys(block.items)
      .sort(byNumber)
      .map((key) => [key, rowState(block.items[key], key)])
      .filter(([, s]) => matchesFilter(s, ui.listFilter))
      .map(([key, s]) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              class: 'ai-row',
              type: 'button',
              'data-ai': 'list-item',
              'data-key': key,
              // While a later proposal waits next to an adopted one the row reads as open.
              'data-state': s.pending ? 'proposed' : s.origin,
              'data-batch': s.batch ? 'true' : null,
              'data-beside': s.beside ? 'true' : null,
              onclick: () => select?.(key),
            },
            // Threat number as in the threat list, so a proposal can be found there.
            h(
              'span',
              { class: 'grow ai-row-name' },
              threatLabel(M.threatByKey(key), block.items[key].threatId),
            ),
            h(
              'span',
              { class: 'ai-row-chips' },
              s.pending
                ? h('span', { class: 'chip' }, t(`v2.ai.state.${s.beside ? 'beside' : 'proposed'}`))
                : null,
              s.origin !== 'proposed' && !(s.pending && !s.beside)
                ? h('span', { class: 'chip' }, t(`v2.ai.state.${s.origin}`))
                : null,
              s.batch ? h('span', { class: 'chip ai-chip' }, t('v2.ai.state.batch')) : null,
            ),
          ),
        ),
      );
    list.replaceChildren(
      ...(rows.length ? rows : [h('li', { class: 'faint' }, t('v2.ai.list.empty'))]),
    );
  };
  fillList();
  return h(
    'details',
    {
      class: 'ai-all',
      'data-ai': 'list',
      open: ui.listOpen ? true : null,
      ontoggle: (e) => {
        ui.listOpen = e.currentTarget.open;
      },
    },
    h('summary', {}, t('v2.ai.banner.all')),
    h(
      'label',
      { class: 'row ai-filter' },
      h('span', { class: 'faint' }, t('v2.ai.list.filter')),
      h(
        'select',
        {
          class: 'input s',
          'data-ai': 'list-filter',
          onchange: (e) => {
            ui.listFilter = e.target.value;
            fillList();
          },
        },
        LIST_FILTERS.map((f) =>
          h(
            'option',
            { value: f, selected: ui.listFilter === f ? true : null },
            t(`v2.ai.list.${f}`),
          ),
        ),
      ),
    ),
    list,
  );
}

// ── Measures register ──────────────────────────────────────────────────────
/**
 * Adopted mitigations are planned items at their threat; the measures register only lists measures
 * created there. After adopting, the way to the register is offered while a relevant threat with
 * adopted mitigations that are not done has no measure in the register.
 */
function registerHint(block) {
  if (block.registerHint === 'dismissed') return null;
  const waiting = Object.entries(block.items).some(([key, it]) => {
    if (it.state !== 'adopted') return false;
    const th = M.threatByKey(key);
    const entry = M.entryOf(key);
    if (!th || entry.relevant !== true) return false;
    const planned = M.TH.readPlannedItems(entry).filter(
      (x) => x.source === 'recommended' && x.status !== 'done',
    );
    return planned.length > 0 && !M.linkedForThreat(th.number).some((m) => m.status !== 'rejected');
  });
  if (!waiting) return null;
  return h(
    'div',
    { class: 'callout info ai-register', 'data-ai': 'register-hint' },
    icon('info', 14),
    h(
      'div',
      { class: 'stack-s grow' },
      h('b', {}, t('v2.ai.register.title')),
      h(
        'span',
        {},
        t('v2.ai.register.text', {
          action: M.tt('measures.openItems.action', {}, 'Aus offenen Prüfpunkten'),
        }),
      ),
      h(
        'span',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            'data-ai': 'register-go',
            onclick: () => go('massnahmen'),
          },
          t('v2.ai.register.go'),
        ),
        h(
          'button',
          {
            class: 'btn ghost s',
            type: 'button',
            'data-ai': 'register-dismiss',
            onclick: () => saveBlock(dismissRegisterHint(blockOf(store.doc))),
          },
          t('v2.ai.register.dismiss'),
        ),
      ),
    ),
  );
}

/** Banner above the workbench list; null without proposals. */
export function aiBanner({ select } = {}) {
  const block = blockOf(store.doc);
  if (!block) return null;
  const open = openKeys(store.doc).sort(byNumber);
  const confirmed = profileConfirmed(store.doc);
  return h(
    'section',
    { class: 'panel ai-banner', 'data-ai': 'banner', 'aria-label': t('v2.ai.banner.title') },
    h(
      'div',
      { class: 'row ai-banner-h' },
      h(
        'div',
        { class: 'stack-s grow' },
        h('h3', {}, t('v2.ai.banner.title')),
        h(
          'span',
          { class: 'faint' },
          // The name of the tool is a text of the file and is shown as the file has it.
          fileText(
            t('v2.ai.banner.source', {
              generator: block.sources.at(-1).generator,
              date: fmtDate(block.sources.at(-1).createdAt),
            }),
          ),
        ),
      ),
      h(
        'span',
        { class: 'ai-count', 'data-ai': 'open-count' },
        open.length
          ? t('v2.ai.banner.open', { n: open.length })
          : Object.keys(block.items).length
            ? t('v2.ai.banner.none')
            : null,
      ),
      open.length && confirmed
        ? h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              'data-ai': 'next',
              onclick: () => select?.(open[0]),
            },
            t('v2.ai.banner.next'),
          )
        : null,
      open.length > 1 && confirmed
        ? h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              'data-ai': 'batch-open',
              onclick: () => batchAdoptDialog({ adoptMany }),
            },
            t('v2.ai.banner.batch'),
          )
        : null,
    ),
    heldNotice(),
    confirmed
      ? null
      : h(
          'div',
          { class: 'callout info ai-profile', 'data-ai': 'profile' },
          icon('info', 14),
          h(
            'div',
            { class: 'stack-s grow' },
            h('b', {}, t('v2.ai.banner.profileTitle')),
            h('span', {}, t('v2.ai.banner.profileHint')),
            h(
              'span',
              { class: 'ai-chips' },
              proposedProfileLabels(block.profile).map((l) => h('span', { class: 'chip' }, l)),
            ),
            h(
              'span',
              { class: 'row' },
              h(
                'button',
                {
                  class: 'btn pri s',
                  type: 'button',
                  'data-ai': 'profile-adopt',
                  onclick: () => adoptProfile(),
                },
                t('v2.ai.banner.profileAdopt'),
              ),
              h(
                'button',
                {
                  class: 'btn s',
                  type: 'button',
                  'data-ai': 'profile-edit',
                  onclick: () => adoptProfile({ thenEdit: true }),
                },
                t('v2.ai.banner.profileEdit'),
              ),
            ),
          ),
        ),
    registerHint(block),
    proposalList(block, select),
  );
}

/** Line on the overview of the risk check; null without open proposals. */
export function aiOverviewLine() {
  const n = openKeys(store.doc).length;
  if (!n) return null;
  return h(
    'div',
    { class: 'callout info ai-overview', 'data-ai': 'overview' },
    icon('info', 14),
    h('span', { class: 'grow' }, t('v2.ai.overview.open', { n })),
    h(
      'button',
      { class: 'btn s', type: 'button', onclick: () => go('risiko/bedrohungen') },
      t('v2.ai.overview.link'),
    ),
  );
}

// ── Detail ─────────────────────────────────────────────────────────────────
/**
 * Write the pending proposals of several threats in one step. Used for one proposal and for the
 * collective adoption: one store write for the assessments, one for the block, one undo for both.
 * @returns {{ incomplete: number, undo: () => boolean }}
 */
function writeAdoptions(keys, { batch = null } = {}) {
  const before = M.snapshot('assessments');
  const beforeBlock = M.snapshot(AI_KEY);
  const start = blockOf(store.doc);
  const todo = keys
    .map((key) => ({
      key: String(key),
      th: M.threatByKey(key),
      pending: pendingOf(start.items[key]),
    }))
    .filter((x) => x.th && x.pending);
  store.update('assessments', (a) => {
    a = a || {};
    for (const { key, th, pending } of todo) {
      const cur = M.TH.normalizeEntry(M.TH.readThreatEntry(a, key) || M.TH.blankEntry());
      a[key] = entryFromProposal(
        cur,
        pending.proposal,
        needFor(start, pending.from),
        writeHelpers(th),
      );
    }
    return a;
  });
  const after = M.snapshot('assessments');
  const { activeId } = store;
  let block = start;
  const now = new Date();
  for (const { key } of todo)
    block = decide(block, key, 'adopted', {
      now,
      snapshot: valueSnapshot(M.entryOf(key), M.TH),
      batch,
    });
  saveBlock(block);
  return {
    count: todo.length,
    // An incomplete proposal is adopted as it is; the message says that values are still missing.
    incomplete: todo.filter(
      (x) => missingProposalValues(x.pending.proposal, needFor(start, x.pending.from)).length > 0,
    ).length,
    // Taking it back restores exactly what this step wrote: the entries and the proposals of these
    // threats. What a person changed in the meantime stays, also at one of these threats.
    undo: () => {
      if (store.activeId !== activeId) return false;
      const current = M.snapshot('assessments') || {};
      const back = todo.map((x) => x.key).filter((key) => same(current[key], after[key]));
      store.set('assessments', restoreEntries(current, before, back));
      const now = blockOf(store.doc);
      if (now && isRecord(beforeBlock?.items)) saveBlock(restoreItems(now, beforeBlock, back));
      return back.length === todo.length;
    },
  };
}

/** Collective adoption (batch-dialog.js): the keys were selected, reviewed and confirmed there. */
function adoptMany(keys) {
  if (!profileConfirmed(store.doc) || !keys.length) return;
  const done = writeAdoptions(keys, { batch: new Date().toISOString() });
  toast(t(done.incomplete ? 'v2.ai.batch.doneIncomplete' : 'v2.ai.batch.done', { n: done.count }), {
    saved: true,
    kind: 'success',
    ms: 12000,
    undo: done.undo,
  });
}

function writeAdoption(th, pending, edit) {
  const done = writeAdoptions([th.key]);
  toast(t(done.incomplete ? 'v2.ai.detail.adoptedIncomplete' : 'v2.ai.detail.adopted'), {
    saved: true,
    kind: 'success',
    undo: done.undo,
  });
  if (edit)
    setTimeout(() => {
      const target = document.getElementById(
        pending.proposal.relevant ? 'rk-bewertung' : 'rk-entscheidung',
      );
      target?.scrollIntoView({ block: 'start' });
      target?.querySelector('button, textarea, input')?.focus({ preventScroll: true });
    }, 0);
}

function adopt(th, pending, { edit = false } = {}) {
  if (!profileConfirmed(store.doc)) return;
  // A threat that already has a decision is only replaced after a confirmation.
  if (!isDecided(th.key)) {
    writeAdoption(th, pending, edit);
    return;
  }
  confirmDialog({
    title: t('v2.ai.detail.overwriteTitle'),
    text: t('v2.ai.detail.overwriteText'),
    confirmLabel: t('v2.ai.detail.overwriteConfirm'),
    onConfirm: () => writeAdoption(th, pending, edit),
  });
}

function setState(th, state, msg) {
  const before = blockOf(store.doc)?.items?.[th.key];
  saveBlock(decide(blockOf(store.doc), th.key, state));
  if (msg && before)
    toast(msg, {
      // Only the proposal of this threat goes back to what it was.
      undo: () => {
        const now = blockOf(store.doc);
        if (now) saveBlock({ ...now, items: { ...now.items, [th.key]: before } });
      },
    });
  else if (msg) toast(msg);
}

/** Proposal that leaves values open: named before adopting, so the open assessment is no surprise. */
function incompleteHint(p, defaultNeed) {
  const missing = missingProposalValues(p, defaultNeed);
  if (!missing.length) return null;
  return h(
    'div',
    { class: 'callout warn', 'data-ai': 'incomplete' },
    icon('info', 14),
    h(
      'span',
      {},
      t('v2.ai.detail.incomplete', {
        missing: missing.map((k) => t(`v2.ai.detail.missing.${k}`)).join(', '),
      }),
    ),
  );
}

/** Threat the confirmed profile rates as not relevant: the proposal stays, marked. */
function outOfProfile(th) {
  if (!profileConfirmed(store.doc) || M.recommendationOf(th)?.level !== 'notRelevant') return null;
  return h(
    'div',
    { class: 'callout neutral', 'data-ai': 'out-of-profile' },
    icon('info', 14),
    h(
      'span',
      { class: 'stack-s' },
      h('b', {}, t('v2.ai.detail.outOfProfile')),
      h('span', {}, t('v2.ai.detail.outOfProfileHint')),
    ),
  );
}

/** The threat already has a decision: it stays valid next to the proposal until a person decides. */
function besideHint(th) {
  if (!isDecided(th.key)) return null;
  return h(
    'div',
    { class: 'callout info', 'data-ai': 'beside' },
    icon('info', 14),
    h(
      'div',
      { class: 'stack-s grow' },
      h('b', {}, t('v2.ai.detail.besideTitle')),
      h('span', {}, t('v2.ai.detail.besideHint')),
      currentSummary(M.entryOf(th.key)),
    ),
  );
}

/** The origin of a decided threat; the proposal stays readable as it was made. */
function originSection(th, block, item, origin) {
  const word = {
    adopted: item.batch ? 'v2.ai.detail.originAdoptedBatch' : 'v2.ai.detail.originAdopted',
    edited: item.batch ? 'v2.ai.detail.originEditedBatch' : 'v2.ai.detail.originEdited',
    discarded: 'v2.ai.detail.originDiscarded',
  }[origin];
  return h(
    'section',
    {
      class: 'ai-origin',
      'data-ai': 'origin',
      'data-origin': origin,
      'data-batch': item.batch ? 'true' : null,
      'aria-label': t('v2.ai.detail.label'),
    },
    h(
      'div',
      { class: 'row ai-origin-h' },
      h('span', { class: 'chip' }, t('v2.ai.detail.label')),
      h('span', { class: 'grow faint' }, t(word)),
      origin === 'discarded'
        ? h(
            'button',
            {
              class: 'btn ghost s',
              type: 'button',
              'data-ai': 'reopen',
              onclick: () => setState(th, 'proposed'),
            },
            t('v2.ai.detail.reopen'),
          )
        : null,
    ),
    h(
      'details',
      { class: 'ai-view', 'data-ai': 'view' },
      h('summary', {}, t('v2.ai.detail.show')),
      h('p', { class: 'faint' }, fileText(sourceFor(block, item.from).generator)),
      proposalBody(th, item.proposal, needFor(block, item.from)),
    ),
  );
}

/** The proposal that waits for a decision, with its actions. */
function pendingSection(th, block, pending) {
  const locked = !profileConfirmed(store.doc);
  const action = (key, cls, label, run, ic) =>
    h(
      'button',
      { class: cls, type: 'button', 'data-ai': key, disabled: locked ? true : null, onclick: run },
      ic ? icon(ic, 14) : null,
      label,
    );
  return h(
    'section',
    { class: 'panel ai-detail', 'data-ai': 'proposal', 'aria-label': t('v2.ai.detail.label') },
    h(
      'div',
      { class: 'row' },
      h('span', { class: 'chip ai-chip' }, t('v2.ai.detail.label')),
      h('span', { class: 'faint grow' }, fileText(sourceFor(block, pending.from).generator)),
    ),
    isDecided(th.key) ? null : h('p', { class: 'muted' }, t('v2.ai.detail.notYet')),
    besideHint(th),
    outOfProfile(th),
    proposalBody(th, pending.proposal, needFor(block, pending.from)),
    incompleteHint(pending.proposal, needFor(block, pending.from)),
    locked
      ? h(
          'div',
          { class: 'callout info', 'data-ai': 'lock' },
          icon('info', 14),
          h('span', {}, t('v2.ai.detail.lockHint')),
        )
      : null,
    h(
      'div',
      { class: 'row ai-actions' },
      action('adopt', 'btn pri', t('v2.ai.detail.adopt'), () => adopt(th, pending), 'check'),
      action('edit', 'btn', t('v2.ai.detail.edit'), () => adopt(th, pending, { edit: true })),
      action(
        'discard',
        'btn ghost',
        t('v2.ai.detail.discard'),
        () => setState(th, 'discarded', t('v2.ai.detail.discarded')),
        'x',
      ),
    ),
  );
}

/**
 * Proposal block at the top of the detail; null when the threat has no proposal. A threat can show
 * both parts: the origin of its adopted assessment and a later proposal that waits next to it.
 */
export function aiDetailSection(th) {
  const block = blockOf(store.doc);
  const item = block ? itemOf(store.doc, th.key) : null;
  if (!item) return null;
  const pending = pendingOf(item);
  const origin = originFor(item, M.entryOf(th.key), M.TH);
  const parts = [
    pending ? pendingSection(th, block, pending) : null,
    origin !== 'proposed' ? originSection(th, block, item, origin) : null,
  ].filter(Boolean);
  return parts.length === 1 ? parts[0] : h('div', { class: 'ai-parts' }, parts);
}
