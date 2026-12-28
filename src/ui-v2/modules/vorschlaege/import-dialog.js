// Project menu > Open assessment proposals. The content is checked completely and previewed; nothing
// is written before the person confirms. It comes in as a chosen file, as a file dropped into the
// dialog or as pasted text; all three ways end in the same check (file.js parseProposalFile), with the
// size limit applied before the content is read or parsed.
//
// Three targets: a new assessment (when there is room for one), the open assessment with the proposals
// added to it, or the open assessment replaced after it was saved as a project file. Adding only
// writes the proposal block (doc.js mergeProposals): existing assessments stay valid, and the whole
// step can be undone.
import { h, icon, fill, fmtDate } from '../../lib/dom.js';
import { store, emptyDoc } from '../../lib/store.js';
import { dialog, toast, go } from '../../shell/services.js';
import { exportProjectFile, replaceContent, workfileKeptNote } from '../../shell/flows.js';
import { t } from '../../lib/rkf.js';
import { parseProposalFile, exceedsMaxBytes, PROPOSAL_FILE_MAX_BYTES } from './file.js';
import { fileText } from './proposal-parts.js';
import { aiMcpGuideDialog } from './guide-dialog.js';
import {
  AI_KEY,
  blockOf,
  unreadableBlockOf,
  docFromProposals,
  mergePlan,
  mergeProposals,
  restoreItems,
  heldOf,
  withHeld,
  profileConfirmed,
  profileDifferences,
} from './doc.js';
import {
  checkContext,
  keyOfFactory,
  proposedProfileLabels,
  isDecided,
  currentProfileAxes,
  openAssessmentName,
} from './context.js';

const ERR = {
  'wrong-format': 'v2.ai.err.wrongFormat',
  'format-version': 'v2.ai.err.formatVersion',
  'too-large': 'v2.ai.err.tooLarge',
  read: 'v2.ai.err.read',
  empty: 'v2.ai.err.empty',
  'drop-many': 'v2.ai.err.dropMany',
  'drop-none': 'v2.ai.err.dropNone',
  integrity: 'v2.ai.err.integrity',
  schema: 'v2.ai.err.schema',
  'hidden-character': 'v2.ai.err.hiddenCharacter',
  'unknown-id': 'v2.ai.err.unknownId',
  'risk-model': 'v2.ai.err.riskModel',
};
const WARN = {
  'catalog-version': 'v2.ai.warn.catalogVersion',
  'rules-version': 'v2.ai.warn.rulesVersion',
};

const callout = (kind, text, extra, attrs = {}) =>
  h(
    'div',
    { class: `callout ${kind}`, role: kind === 'bad' ? 'alert' : 'status', ...attrs },
    icon(kind === 'bad' || kind === 'warn' ? 'warn' : 'info', 14),
    h('span', { class: 'stack-s grow' }, h('span', {}, text), extra || null),
  );

/**
 * What adding the checked file to the open assessment needs and would do.
 *  - blocked     'catalog' when the file was made for another catalogue version, 'nothing' when every
 *                proposal of the file is already there; adding is then not offered
 *  - confirm     differences a person has to confirm: another or unknown system, another profile
 *  - profile     profile and state of a block that is created by adding
 */
export function mergeCheck(out, ctx, doc = store.doc) {
  const { file } = out;
  const block = blockOf(doc);
  const plan = mergePlan(block, file, keyOfFactory(ctx), isDecided);
  const catalogOk = file.catalog.version === ctx.catalogVersion;
  const openId = block?.source.systemId || '';
  const current = currentProfileAxes();
  // The profile the proposals of the assessment rest on: the confirmed profile of the assessment,
  // otherwise the profile proposed with the first file.
  const reference = block && !profileConfirmed(doc) ? block.profile : current;
  const profileAxes = reference ? profileDifferences(reference, file.profile) : [];
  const changes = plan.rows.length - plan.counts.unchanged;
  return {
    plan,
    blocked: !catalogOk ? 'catalog' : changes === 0 ? 'nothing' : null,
    sameSystem: !!openId && openId === file.system.id,
    confirm: {
      system: openId ? (openId === file.system.id ? null : 'other') : 'unknown',
      profileAxes,
    },
    profile: block
      ? null
      : current
        ? { profile: current, state: 'confirmed' }
        : { profile: file.profile, state: 'proposed' },
  };
}
export const needsConfirmation = (check) =>
  check.confirm.system !== null || check.confirm.profileAxes.length > 0;

/** `file`: a proposal file recognized before the dialog opened (start view); it is checked at once. */
export function aiProposalsImportDialog({ file = null } = {}) {
  const s = {
    busy: false,
    fileName: '',
    out: null,
    ctx: null,
    merge: null,
    target: 'new',
    confirmed: false,
    pasteOpen: false,
    pasteText: '',
    dragging: false,
    error: '',
    run: 0,
    // Set when a check ended: the next drawing brings its result into view and gives it the focus.
    reveal: false,
    // Confirmation that stored content the application cannot read is written over by adding.
    overwrite: false,
  };
  const root = h('div', { class: 'stack ai-import' });
  let dlg = null;

  const reject = (code) => {
    // A rejection ends every check that is still running: its result is not shown any more.
    s.run += 1;
    s.busy = false;
    s.out = { ok: false, code, errors: [], warnings: [] };
    s.merge = null;
    s.reveal = true;
    draw();
  };

  /** The one check for every way in. `label` names the source in the dialog. */
  async function onText(text, label) {
    s.fileName = label;
    s.out = null;
    s.merge = null;
    s.error = '';
    s.confirmed = false;
    s.overwrite = false;
    if (typeof text !== 'string' || !text.trim()) return reject('empty');
    if (exceedsMaxBytes(text)) {
      // Oversized text is not kept either, so the field does not hold it any longer.
      s.pasteText = '';
      return reject('too-large');
    }
    // Each check has a number: a result only counts while no later check was started, so a slow
    // check of an earlier content never replaces the result of a later one.
    const run = (s.run += 1);
    s.busy = true;
    draw();
    let out;
    let ctx;
    try {
      ctx = checkContext();
      out = await parseProposalFile(text, ctx);
    } catch {
      out = { ok: false, code: 'wrong-format', errors: [], warnings: [] };
    }
    if (run !== s.run) return;
    s.ctx = ctx;
    s.out = out;
    s.busy = false;
    if (s.out.ok) {
      s.merge = mergeCheck(s.out, s.ctx);
      // Proposals for the system of the open assessment are added to it by default.
      // When everything is there already, adding stays the chosen way: the button is locked and
      // the reason stands next to it, instead of offering to open the same proposals once more.
      if (s.merge.sameSystem && s.merge.blocked !== 'catalog') s.target = 'merge';
      else if (s.target === 'merge') s.target = 'new';
      // The checked text is not needed on the screen any more; the result takes its place.
      s.pasteOpen = false;
    } else console.info('[ui-v2] Vorschlagsdatei abgelehnt:', s.out.code, s.out.errors);
    s.reveal = true;
    draw();
  }

  async function onFile(file) {
    if (!file) return;
    s.fileName = file.name;
    // The size is checked before the content is read.
    if (file.size > PROPOSAL_FILE_MAX_BYTES) return reject('too-large');
    // The number is taken before the file is read: of two files chosen one after the other the
    // later one counts, however long the first takes to read.
    const run = (s.run += 1);
    let text;
    try {
      text = await file.text();
    } catch {
      return run === s.run ? reject('read') : undefined;
    }
    if (run !== s.run) return undefined;
    return onText(text, file.name);
  }

  function onDrop(e) {
    e.preventDefault();
    s.dragging = false;
    const dt = e.dataTransfer;
    const files = [...(dt?.files || [])];
    if (files.length > 1) {
      s.fileName = '';
      return reject('drop-many');
    }
    if (files.length === 1) return void onFile(files[0]);
    const text = dt?.getData('text/plain') || '';
    if (!text) {
      s.fileName = '';
      return reject('drop-none');
    }
    return void onText(text, t('v2.ai.import.droppedText'));
  }

  /**
   * Take adding back: the proposals this step wrote go back to what they were, the file leaves the
   * list of sources. Decisions a person took at other threats in the meantime stay. Without a block
   * before, the block is removed again once nothing else is in it.
   */
  function undoMerge(before, keys, fileHash) {
    const now = blockOf(store.doc);
    if (now)
      store.set(
        AI_KEY,
        withHeld(restoreItems(now, before, keys, fileHash), heldOf(store.doc)) ?? undefined,
      );
  }

  function merge() {
    const { file, fileHash } = s.out;
    const before = blockOf(store.doc);
    // Stored content that could not be read is written over only after the confirmation, and
    // taking the step back puts it back as it was.
    const unreadable = unreadableBlockOf(store.doc);
    const keys = s.merge.plan.rows.filter((r) => r.kind !== 'unchanged').map((r) => r.key);
    const block = mergeProposals(
      blockOf(store.doc),
      file,
      fileHash,
      keyOfFactory(s.ctx),
      isDecided,
      { profile: s.merge.profile },
    );
    // Stored entries that did not pass the check stay as they are.
    store.set(AI_KEY, withHeld(block, heldOf(store.doc)));
    dlg?.close();
    go('risiko/bedrohungen');
    toast(t('v2.ai.import.merged'), {
      saved: true,
      kind: 'success',
      ms: 12000,
      // Adding wrote nothing but the proposal block.
      undo: () =>
        unreadable === undefined
          ? undoMerge(before, keys, fileHash)
          : store.set(AI_KEY, unreadable),
    });
    return true;
  }

  async function open() {
    if (!s.out?.ok) return false;
    if (s.target === 'merge') {
      if (!s.merge || s.merge.blocked) return false;
      if (needsConfirmation(s.merge) && !s.confirmed) return false;
      if (unreadableBlockOf(store.doc) !== undefined && !s.overwrite) return false;
      return merge();
    }
    const { file, fileHash } = s.out;
    const doc = docFromProposals(file, fileHash, emptyDoc(), keyOfFactory(s.ctx));
    if (s.target === 'new') {
      // Proposals are rated with the standard model, whatever profile the portfolio presets.
      store.createAssessment({ name: file.system.name, doc, open: true });
    } else {
      const backup = await exportProjectFile({ silent: true });
      if (!backup.ok) {
        s.error = t('v2.ai.import.backupFailed');
        draw();
        return false;
      }
      const replaced = await replaceContent(store.activeId, () => {
        store.replaceDoc(doc, { name: file.system.name });
        return { ok: true };
      });
      if (!replaced.ok) {
        s.error = t('toast.analysisImportNotSaved');
        draw();
        return false;
      }
      store.setLastExport(store.activeId, null);
    }
    dlg?.close();
    go('risiko/bedrohungen');
    toast(t('v2.ai.import.done'), { saved: true, kind: 'success', ms: 6000 });
    return true;
  }

  function preview(f) {
    const relevant = f.proposals.filter((p) => p.relevant).length;
    const rows = [
      ['v2.ai.import.system', fileText(f.system.name)],
      ['v2.ai.import.generator', fileText(f.generator)],
      ['v2.ai.import.createdAt', fmtDate(f.createdAt)],
      ['v2.ai.import.catalog', fileText(f.catalog.version)],
      [
        'v2.ai.import.proposals',
        t('v2.ai.import.proposalsValue', { relevant, notRelevant: f.proposals.length - relevant }),
      ],
      [
        'v2.ai.import.profile',
        h(
          'span',
          { class: 'ai-chips', 'data-ai': 'preview-profile' },
          proposedProfileLabels(f.profile).map((l) => h('span', { class: 'chip' }, l)),
        ),
      ],
    ];
    return [
      h('h4', {}, t('v2.ai.import.previewTitle')),
      h(
        'dl',
        { class: 'kv' },
        rows.map(([k, v]) => [h('dt', {}, t(k)), h('dd', {}, v)]),
      ),
    ];
  }

  /** What adding would do, and what has to be confirmed before. */
  function mergeDetails(f) {
    const m = s.merge;
    if (m.blocked === 'catalog')
      return callout(
        'bad',
        fileText(
          t('v2.ai.merge.blockedCatalog', { file: f.catalog.version, app: s.ctx.catalogVersion }),
        ),
        null,
        { 'data-ai': 'merge-blocked' },
      );
    if (m.blocked === 'nothing')
      return callout('neutral', t('v2.ai.merge.blockedNothing'), null, {
        'data-ai': 'merge-blocked',
      });
    const c = m.plan.counts;
    const effect = [
      ['new', c.new],
      ['replacesOpen', c.replacesOpen],
      ['besideAssessment', c.besideAssessment],
      ['reopensDiscarded', c.reopensDiscarded],
      ['unchanged', c.unchanged],
    ].filter(([, n]) => n > 0);
    const notes = [];
    if (m.confirm.system === 'other')
      notes.push(t('v2.ai.merge.systemOther', { file: f.system.name, open: openAssessmentName() }));
    if (m.confirm.system === 'unknown')
      notes.push(
        t('v2.ai.merge.systemUnknown', { file: f.system.name, open: openAssessmentName() }),
      );
    if (m.confirm.profileAxes.length)
      notes.push(
        t('v2.ai.merge.profileDiffers', {
          axes: m.confirm.profileAxes.map((a) => t(`v2.ai.axis.${a}`)).join(', '),
        }),
      );
    return [
      h('h4', {}, t('v2.ai.merge.effectTitle')),
      h(
        'dl',
        { class: 'kv', 'data-ai': 'merge-effect' },
        effect.map(([k, n]) => [
          h('dt', {}, t(`v2.ai.merge.${k}`)),
          h('dd', { 'data-merge': k }, String(n)),
        ]),
      ),
      c.besideAssessment ? h('p', { class: 'muted' }, t('v2.ai.merge.besideHint')) : null,
      notes.length
        ? callout(
            'warn',
            h(
              'span',
              { class: 'stack-s' },
              // The notes name the systems as the file and the assessment have them.
              notes.map((n) => h('span', {}, fileText(n))),
            ),
            h(
              'label',
              { class: 'row ai-check' },
              h('input', {
                type: 'checkbox',
                'data-ai': 'merge-confirm',
                checked: s.confirmed ? true : null,
                onchange: (e) => {
                  s.confirmed = e.target.checked;
                  syncButton();
                },
              }),
              h('span', {}, t('v2.ai.merge.confirm')),
            ),
            { 'data-ai': 'merge-notes' },
          )
        : null,
    ];
  }

  function targetChoice() {
    // Another catalogue version rules adding out; with nothing to add the way stays selectable and
    // the button is locked.
    const blocked = s.merge?.blocked === 'catalog';
    const opt = (id, label, hint, off = false) =>
      h(
        'label',
        { class: `flow-cand${s.target === id ? ' on' : ''}${off ? ' off' : ''}` },
        h('input', {
          type: 'radio',
          name: 'ai-target',
          value: id,
          'data-ai': `target-${id}`,
          checked: s.target === id ? true : null,
          disabled: off ? true : null,
          onchange: () => {
            s.target = id;
            draw();
          },
        }),
        h('span', { class: 'stack-s' }, h('b', {}, label), h('span', { class: 'faint' }, hint)),
      );
    return h(
      'div',
      { class: 'flow-cands', role: 'radiogroup', 'aria-label': t('v2.ai.import.title') },
      opt('new', t('v2.ai.import.targetNew'), t('v2.ai.import.targetNewHint')),
      opt('merge', t('v2.ai.import.targetMerge'), t('v2.ai.import.targetMergeHint'), blocked),
      opt('replace', t('v2.ai.import.targetReplace'), t('v2.ai.import.replaceHint')),
    );
  }

  /** Pasted text: the limit is applied to the clipboard content before it reaches the field. */
  function pasteBox() {
    const area = h('textarea', {
      class: 'input ai-paste',
      id: 'ai-paste',
      'data-ai': 'paste',
      rows: '5',
      spellcheck: 'false',
      autocomplete: 'off',
      'aria-label': t('v2.ai.import.pasteLabel'),
      placeholder: t('v2.ai.import.pastePlaceholder'),
      oninput: (e) => {
        s.pasteText = e.target.value;
      },
      onpaste: (e) => {
        const text = e.clipboardData?.getData('text/plain') ?? '';
        if (!exceedsMaxBytes(text)) return;
        e.preventDefault();
        s.pasteText = '';
        s.fileName = t('v2.ai.import.pastedText');
        reject('too-large');
      },
    });
    // Set as value, not as text content: the content is data of a file, no text of the interface.
    area.value = s.pasteText;
    return h(
      'div',
      { class: 'stack-s ai-paste-box' },
      h('label', { class: 'faint', for: 'ai-paste' }, t('v2.ai.import.pasteLabel')),
      area,
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            'data-ai': 'paste-check',
            onclick: () => void onText(area.value, t('v2.ai.import.pastedText')),
          },
          t('v2.ai.import.pasteCheck'),
        ),
      ),
    );
  }

  function syncButton() {
    const btn = dlg?.el.querySelector('.dlg-f .btn.pri');
    if (!btn) return;
    const out = s.out;
    const merging = s.target === 'merge';
    btn.textContent = t(merging ? 'v2.ai.import.add' : 'v2.ai.import.open');
    btn.disabled =
      !out?.ok ||
      s.busy ||
      (merging &&
        (!!s.merge?.blocked ||
          (needsConfirmation(s.merge) && !s.confirmed) ||
          (unreadableBlockOf(store.doc) !== undefined && !s.overwrite)));
  }

  function draw() {
    const input = h('input', {
      type: 'file',
      accept: '.json,application/json',
      class: 'sr-only',
      id: 'ai-file',
      'data-ai': 'file',
      onchange: (e) => {
        void onFile(e.target.files?.[0]);
        e.target.value = '';
      },
    });
    const out = s.out;
    const result = out
      ? h(
          'div',
          {
            class: 'stack-s ai-result',
            'data-ai': 'result',
            tabindex: '-1',
            role: 'group',
            'aria-label': t('v2.ai.import.sourceLabel'),
          },
          h(
            'p',
            { class: 'ai-source' },
            h('b', {}, t('v2.ai.import.sourceLabel')),
            h(
              'span',
              { class: 'ai-file-name', 'data-ai': 'source' },
              fileText(s.fileName.slice(0, 300)),
            ),
          ),
          out.ok
            ? preview(out.file)
            : callout(
                'bad',
                t(ERR[out.code] || ERR['wrong-format']),
                out.errors?.length
                  ? h(
                      'details',
                      // Hidden characters: threat and field are the message, so they are shown.
                      { class: 'ai-err', open: out.code === 'hidden-character' ? true : null },
                      h('summary', {}, t('v2.ai.err.details')),
                      h(
                        'ul',
                        {},
                        out.errors
                          .slice(0, 20)
                          .map((e) => h('li', {}, fileText(String(e).slice(0, 200)))),
                      ),
                    )
                  : null,
              ),
        )
      : null;
    fill(
      root,
      h(
        'div',
        { class: `ai-drop${s.dragging ? ' on' : ''}`, 'data-ai': 'drop' },
        input,
        // Three ways of equal rank to hand the file over; all of them run the same check.
        h(
          'div',
          { class: 'ai-ways', role: 'group', 'aria-label': t('v2.ai.import.waysLabel') },
          h(
            'label',
            { class: 'btn ai-way', for: 'ai-file', 'data-ai': 'way-choose' },
            icon('upload', 14),
            t('v2.ai.import.choose'),
          ),
          h(
            'span',
            { class: 'ai-way ai-way-drop', 'data-ai': 'way-drop' },
            icon('doc', 14),
            t('v2.ai.import.dropTile'),
          ),
          h(
            'button',
            {
              class: 'btn ai-way',
              type: 'button',
              'data-ai': 'paste-toggle',
              'aria-expanded': String(s.pasteOpen),
              onclick: () => {
                s.pasteOpen = !s.pasteOpen;
                draw();
              },
            },
            icon('list', 14),
            t('v2.ai.import.pasteToggle'),
          ),
        ),
        h('span', { class: 'faint' }, t('v2.ai.import.fileHint')),
        s.pasteOpen ? pasteBox() : null,
      ),
      h(
        'div',
        { class: 'row ai-guide-link' },
        h(
          'button',
          {
            class: 'btn ghost s',
            type: 'button',
            'data-ai': 'guide-link',
            onclick: () => aiMcpGuideDialog(),
          },
          icon('help', 14),
          t('v2.ai.guide.link'),
        ),
      ),
      s.busy ? callout('neutral', t('v2.ai.import.reading')) : null,
      result,
      // Another catalogue version blocks adding and is named there; every other warning is shown
      // whatever the target.
      out?.ok
        ? out.warnings
            .filter((w) => !(s.target === 'merge' && w.code === 'catalog-version'))
            .map((w) =>
              callout('warn', fileText(t(WARN[w.code], { file: w.file, app: w.app })), null, {
                'data-ai': 'warning',
                'data-warning': w.code,
              }),
            )
        : null,
      out?.ok ? targetChoice() : null,
      out?.ok && s.target === 'replace' ? workfileKeptNote() : null,
      out?.ok && (s.target === 'merge' || s.merge?.blocked === 'catalog')
        ? mergeDetails(out.file)
        : null,
      out?.ok &&
        s.target === 'merge' &&
        !s.merge?.blocked &&
        unreadableBlockOf(store.doc) !== undefined
        ? callout(
            'warn',
            t('v2.ai.merge.unreadable'),
            h(
              'label',
              { class: 'row ai-check' },
              h('input', {
                type: 'checkbox',
                'data-ai': 'unreadable-confirm',
                checked: s.overwrite ? true : null,
                onchange: (e) => {
                  s.overwrite = e.target.checked;
                  syncButton();
                },
              }),
              h('span', {}, t('v2.ai.merge.unreadableConfirm')),
            ),
            { 'data-ai': 'unreadable' },
          )
        : null,
      s.error ? callout('bad', s.error) : null,
    );
    if (s.reveal && result) {
      s.reveal = false;
      // The result of a check is brought into view and gets the focus, so a check never ends
      // without something visible happening.
      result.scrollIntoView({ block: 'start' });
      result.focus({ preventScroll: true });
      // With nothing to add the reason is what matters: it is shown right above the locked button.
      if (s.target === 'merge' && s.merge?.blocked === 'nothing')
        root.querySelector('[data-ai=merge-blocked]')?.scrollIntoView({ block: 'end' });
    }
    syncButton();
  }

  draw();
  dlg = dialog({
    title: t('v2.ai.import.title'),
    sub: t('v2.ai.import.sub'),
    body: root,
    actions: [
      { label: t('v2.shell.common.cancel') },
      {
        label: t('v2.ai.import.open'),
        primary: true,
        disabled: true,
        close: false,
        run: () => {
          void open();
          return false;
        },
      },
    ],
  });
  // Dropping works on the whole dialog. Without a handler the browser would leave the application
  // and show the dropped file instead.
  const over = (e) => {
    e.preventDefault();
    if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    if (!s.dragging) {
      s.dragging = true;
      root.querySelector('[data-ai=drop]')?.classList.add('on');
    }
  };
  dlg.el.addEventListener('dragenter', over);
  dlg.el.addEventListener('dragover', over);
  dlg.el.addEventListener('dragleave', (e) => {
    if (dlg.el.contains(e.relatedTarget)) return;
    s.dragging = false;
    root.querySelector('[data-ai=drop]')?.classList.remove('on');
  });
  dlg.el.addEventListener('drop', onDrop);
  if (file) void onFile(file);
  return dlg;
}
