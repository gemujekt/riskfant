// Profile manager of the field-mapped export (Export-Center, card "Feldgenauer Export"): the built-in
// templates and the user's own profiles, with new, duplicate, edit, delete, import and save as JSON.
// Profiles live in the assessment document (export/mapping-profile-store.js); saving and deleting may be
// asynchronous (IndexedDB working window), so every store write is awaited and the buttons stay locked
// meanwhile.
import { h, fill } from '../../lib/dom.js';
import { dialog, confirmDialog, toast } from '../../shell/services.js';
import {
  listProfiles,
  getProfile,
  deleteProfile,
  importProfileJson,
  exportProfileJson,
  isBuiltInProfileId,
} from '../../../export/mapping-profile-store.js';
import { blankProfile, cloneForCopy } from './mapping-editor-model.js';
import {
  openMappingEditor,
  editorModuleName,
  issueText,
  naming,
  raw,
  tx,
} from './mapping-editor.js';

/** Built-in templates: name and description in the interface language, per profileId. */
const TEMPLATE_KEYS = Object.freeze({});
/**
 * A template is recognised by its reserved profileId only, never by a `builtIn` field: an imported
 * file may carry that field, the store still treats such a profile as the user's own.
 */
const isTemplate = (p) => !!p && isBuiltInProfileId(p.profileId);
const templateKey = (p) => (isTemplate(p) ? TEMPLATE_KEYS[p.profileId] : null);
export const profileName = (p) => {
  const k = templateKey(p);
  return (k && tx(`v2.risiko.exp.mapping.tpl.${k}.label`)) || p?.label || '';
};
export const profileDescription = (p) => {
  const k = templateKey(p);
  return (k && tx(`v2.risiko.exp.mapping.tpl.${k}.desc`)) || p?.description || '';
};

/** Every profile the store lists (built-in templates and the user's own). */
function availableProfiles() {
  let all = [];
  try {
    all = listProfiles();
  } catch (e) {
    console.warn('[mapping manager] list failed', e);
  }
  return all;
}

/**
 * Opens the profile manager.
 * @param {{ runExport: (profile: object) => void }} opts
 */
export function mappingDialog({ runExport } = {}) {
  let profiles = availableProfiles();
  let cur = profiles[0]?.profileId || '';
  let busy = false;
  const current = () => profiles.find((p) => p.profileId === cur) || null;

  const select = h('select', {
    id: 'mpm-select',
    class: 'input',
    'data-role': 'mapping-profile-select',
    onchange: (e) => {
      cur = e.target.value;
      clearMessage();
      render();
    },
  });
  const info = h('div', {
    class: 'subtle stack-s mpm-info',
    role: 'status',
    'aria-live': 'polite',
  });
  const message = h('div', {
    class: 'callout bad',
    role: 'alert',
    hidden: true,
    tabindex: '-1',
    'data-role': 'mapping-message',
  });
  const fileInput = h('input', {
    type: 'file',
    accept: '.json,application/json',
    class: 'sr-only',
    tabindex: '-1',
    'aria-hidden': 'true',
    'data-role': 'mapping-import-file',
    onchange: (e) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) void onImport(file);
    },
  });

  const showMessage = (text) => {
    fill(message, h('span', {}, text));
    message.hidden = false;
    message.focus({ preventScroll: false });
  };
  function clearMessage() {
    fill(message);
    message.hidden = true;
  }

  const btn = (key, label, onclick, extra = {}) =>
    h(
      'button',
      { class: 'btn s', type: 'button', 'data-role': `mapping-${key}`, onclick, ...extra },
      label,
    );
  const buttons = {
    new: btn('new', tx('export.mapping.new', {}, 'Neu'), () => onNew()),
    clone: btn('clone', tx('export.mapping.clone', {}, 'Duplizieren'), () => onClone()),
    edit: btn('edit', tx('export.mapping.edit', {}, 'Bearbeiten'), () => onEdit()),
    delete: btn('delete', tx('export.mapping.delete', {}, 'Löschen'), () => onDelete()),
    import: btn('import', tx('export.mapping.import', {}, 'Importieren'), () => fileInput.click()),
    export: btn('export', tx('export.mapping.export', {}, 'Profil als JSON speichern'), () =>
      onExportJson(),
    ),
  };
  let runBtn = null;

  function render() {
    if (!profiles.some((p) => p.profileId === cur)) cur = profiles[0]?.profileId || '';
    fill(
      select,
      profiles.length
        ? profiles.map((p) =>
            h(
              'option',
              { value: p.profileId, selected: p.profileId === cur ? true : null },
              raw(
                isTemplate(p)
                  ? `${profileName(p)} ${tx('v2.risiko.exp.mapping.templateTag')}`
                  : profileName(p),
              ),
            ),
          )
        : h('option', { value: '' }, tx('v2.risiko.exp.mapping.noProfiles')),
    );
    select.disabled = profiles.length === 0;
    const p = current();
    if (!p) {
      fill(
        info,
        h(
          'p',
          { class: 'muted', 'data-role': 'mapping-empty' },
          tx('v2.risiko.exp.mapping.emptyState'),
        ),
      );
    } else {
      const cols = Array.isArray(p.targetSchema) ? p.targetSchema : [];
      fill(
        info,
        h('b', { 'data-role': 'mapping-profile-name' }, raw(profileName(p))),
        profileDescription(p)
          ? h('p', { class: 'muted' }, isTemplate(p) ? profileDescription(p) : raw(p.description))
          : null,
        h(
          'p',
          { class: 'faint' },
          tx(
            cols.length === 1
              ? 'v2.risiko.exp.mapping.summaryOne'
              : 'v2.risiko.exp.mapping.summary',
            {
              kind: tx(`v2.risiko.exp.mapping.kind.${p.targetKind === 'json' ? 'json' : 'csv'}`),
              module: editorModuleName(p.module),
              n: cols.length,
            },
          ),
        ),
        h(
          'div',
          { class: 'row mpm-chips' },
          cols
            .slice(0, 12)
            .map((c) =>
              h(
                'span',
                { class: 'chip mono wrap' },
                raw(c.name),
                `: ${tx(`v2.risiko.exp.mapping.type.${c.type}`, {}, c.type)}${c.required ? '*' : ''}`,
              ),
            ),
        ),
        // Why editing and deleting are locked, as visible text (disabled buttons show no tooltip).
        isTemplate(p)
          ? h(
              'p',
              { class: 'muted', id: 'mpm-locked', 'data-role': 'mapping-template-hint' },
              tx('v2.risiko.exp.mapping.templateLocked'),
            )
          : null,
      );
    }
    const locked = !p || isTemplate(p);
    buttons.new.disabled = busy;
    buttons.import.disabled = busy;
    buttons.clone.disabled = busy || !p;
    buttons.export.disabled = busy || !p;
    buttons.edit.disabled = busy || locked;
    buttons.delete.disabled = busy || locked;
    const lockHint = isTemplate(p) ? tx('v2.risiko.exp.mapping.templateLocked') : null;
    for (const k of ['edit', 'delete']) {
      if (lockHint) buttons[k].setAttribute('title', lockHint);
      else buttons[k].removeAttribute('title');
    }
    if (lockHint) select.setAttribute('aria-describedby', 'mpm-locked');
    else select.removeAttribute('aria-describedby');
    if (runBtn) runBtn.disabled = busy || !p;
  }

  /** Reloads the list (after save, import, delete) and keeps or sets the selection. */
  function reload(selectId) {
    profiles = availableProfiles();
    if (selectId && profiles.some((p) => p.profileId === selectId)) cur = selectId;
    render();
  }

  const ids = () => profiles.map((p) => p.profileId);
  const onSaved = (saved) => {
    clearMessage();
    reload(saved?.profileId);
  };

  function onNew() {
    clearMessage();
    openMappingEditor({
      mode: 'new',
      profile: blankProfile({
        existingIds: ids(),
        label: tx('v2.risiko.exp.mapping.newName'),
        columnPrefix: naming().columnPrefix,
        idRoot: naming().idRoot,
      }),
      onSaved,
    });
  }
  function onClone() {
    const p = current();
    if (!p) return;
    clearMessage();
    const source = { ...p, label: profileName(p), description: profileDescription(p) };
    openMappingEditor({
      mode: 'copy',
      profile: cloneForCopy(source, {
        existingIds: ids(),
        labelSuffix: tx('v2.risiko.exp.mapping.copySuffix'),
        idSuffix: naming().copySuffix,
      }),
      onSaved,
    });
  }
  function onEdit() {
    const p = current();
    if (!p || isTemplate(p)) return;
    clearMessage();
    let fresh = null;
    try {
      fresh = getProfile(p.profileId);
    } catch {
      fresh = null;
    }
    openMappingEditor({ mode: 'edit', profile: fresh || p, onSaved });
  }

  function onDelete() {
    const p = current();
    if (!p || isTemplate(p)) return;
    clearMessage();
    confirmDialog({
      title: tx('v2.risiko.exp.mapping.deleteTitle'),
      text: tx('v2.risiko.exp.mapping.deleteText', { name: profileName(p) }),
      confirmLabel: tx('export.mapping.delete', {}, 'Löschen'),
      danger: true,
      onConfirm: () => void doDelete(p),
    });
  }
  async function doDelete(p) {
    busy = true;
    render();
    try {
      const res = await deleteProfile(p.profileId);
      if (res && res.ok) {
        toast(tx('export.mapping.toast.deleted', {}, ''), { kind: 'success' });
        busy = false;
        reload();
        return;
      }
      showMessage(tx('export.mapping.toast.deleteFailed', {}, ''));
    } catch (e) {
      console.warn('[mapping manager] delete failed', e);
      showMessage(tx('export.mapping.toast.deleteFailed', {}, ''));
    } finally {
      busy = false;
      render();
    }
  }

  async function onImport(file) {
    clearMessage();
    let text = '';
    try {
      text = await file.text();
    } catch {
      showMessage(tx('v2.risiko.exp.mapping.importUnreadable'));
      return;
    }
    // Checks with a message in the interface language before the store answers in English.
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch {
      showMessage(tx('v2.risiko.exp.mapping.importInvalidJson'));
      return;
    }
    const id = parsed && typeof parsed === 'object' ? parsed.profileId : '';
    if (typeof id === 'string' && isBuiltInProfileId(id)) {
      showMessage(tx('v2.risiko.exp.mapping.importBuiltIn', { id }));
      return;
    }
    // An imported profile is always the user's own: a `builtIn` field in the file is dropped, it
    // would otherwise travel into storage and survive the store's normalisation.
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed) && 'builtIn' in parsed) {
      const { builtIn, ...own } = parsed;
      void builtIn;
      text = JSON.stringify(own);
    }
    const existing = typeof id === 'string' ? profiles.find((p) => p.profileId === id) : null;
    if (existing) {
      confirmDialog({
        title: tx('v2.risiko.exp.mapping.replaceTitle'),
        text: tx('v2.risiko.exp.mapping.replaceText', { name: profileName(existing), id }),
        confirmLabel: tx('v2.risiko.exp.mapping.replace'),
        onConfirm: () => void doImport(text),
      });
      return;
    }
    await doImport(text);
  }
  async function doImport(text) {
    busy = true;
    render();
    const fallback = tx('v2.risiko.exp.mapping.importFailed');
    try {
      const res = await importProfileJson(text);
      if (res && res.ok) {
        busy = false;
        toast(tx('export.mapping.toast.imported', {}, ''), { kind: 'success' });
        reload(res.profile?.profileId);
        return;
      }
      showMessage(
        (Array.isArray(res?.issues) && res.issues.length && issueText(res.issues[0])) || fallback,
      );
    } catch (e) {
      console.warn('[mapping manager] import failed', e);
      showMessage(fallback);
    } finally {
      busy = false;
      render();
    }
  }

  function onExportJson() {
    const p = current();
    if (!p) return;
    clearMessage();
    let res = null;
    try {
      res = exportProfileJson(p.profileId);
    } catch (e) {
      console.warn('[mapping manager] export failed', e);
    }
    if (res && res.ok) toast(tx('export.mapping.toast.exported', {}, ''), { kind: 'success' });
    else showMessage(tx('export.mapping.toast.exportFailed', {}, ''));
  }

  render();
  const d = dialog({
    title: tx('export.mapping.manager.title', {}, 'Mapping-Profile'),
    sub: tx('v2.risiko.exp.mapping.managerSub'),
    wide: true,
    body: h(
      'div',
      { class: 'stack', 'data-role': 'mapping-manager' },
      h(
        'div',
        { class: 'field' },
        h('label', { for: 'mpm-select' }, tx('export.mapping.manager.selectLabel', {}, 'Profil')),
        select,
      ),
      info,
      h(
        'div',
        { class: 'row' },
        buttons.new,
        buttons.clone,
        buttons.edit,
        buttons.delete,
        buttons.import,
        buttons.export,
        fileInput,
      ),
      message,
    ),
    actions: [
      { label: tx('export.mapping.close', {}, 'Schließen') },
      {
        label: tx('export.mapping.runSelected', {}, 'Mit diesem Profil exportieren'),
        primary: true,
        run: () => {
          const p = current();
          if (!p) return false;
          runExport?.(p);
        },
      },
    ],
  });
  runBtn = d.el.querySelector('.dlg-f .btn.pri');
  runBtn?.setAttribute('data-role', 'mapping-run-selected');
  render();
  return d;
}
