// Editor of a mapping profile for the field-mapped export (Export-Center, card "Feldgenauer Export").
// Header fields, one row per target column (name, type, required, binding, transformations, fallback),
// CSV or JSON options, a live preview of the first rows and the validation messages in the interface language.
// The working copy is held by the pure model (mapping-editor-model.js); validation, source paths and
// rendering stay in the engine. All DOM through h(...) and textContent, styling by classes only.
import { h, icon, fill } from '../../lib/dom.js';
import { dialog, toast } from '../../shell/services.js';
import { t } from '../../lib/rkf.js';
import { moduleName } from '../../lib/module-names.js';
import { lang } from '../../lib/lang.js';
import { TRANSFORMS } from '../../../export/mapping-profile-engine.js';
import { listProfiles, saveProfile } from '../../../export/mapping-profile-store.js';
import { describeMappingIssue } from '../../../export/mapping-profile-messages.js';
import { buildAiActMappingModel } from '../../../export/aiact-mapping-model.js';
import { buildMeasuresMappingModel } from '../../../export/measures-mapping-model.js';
import {
  TARGET_TYPES,
  MAX_PIPELINE_STEPS,
  EDITOR_MODULES,
  NAMING_BY_LANG,
  compatibleSourcePaths,
  addColumn,
  removeColumn,
  renameColumn,
  moveColumn,
  updateColumn,
  setBinding,
  addPipelineStep,
  removePipelineStep,
  setModule,
  checkProfile,
  previewTable,
} from './mapping-editor-model.js';

/** Dictionary text of `key`, or the fallback when the key has no text (export.mapping.*). */
export const tx = (key, params, fb = '') => {
  const v = t(key, params || {});
  return v && v !== key ? v : fb;
};
const BINDING_FROMS = ['field', 'const', 'empty'];
const TRANSFORM_OPS = Object.keys(TRANSFORMS);
/** Transformations that take an argument (all others take none). */
const ARG_OPS = new Set(['joinList', 'truncate', 'defaultIfEmpty', 'prefix', 'suffix', 'mapValue']);
const PREVIEW_DELAY = 200;
const MAX_ISSUES = 12;

/** Name of a module in the interface language (EU-KI-VO-Check, Maßnahmen-Register). */
export function editorModuleName(module) {
  if (module === 'measures') return t('v2.shell.top.measuresRegister');
  return moduleName(module) || module;
}

/** Identifiers of new columns, profiles and copies in the interface language. */
export const naming = () => NAMING_BY_LANG[lang()] || NAMING_BY_LANG.de;

/** Text node without the interface's typography rules: data shows exactly as the export writes it. */
export const raw = (value) => document.createTextNode(value == null ? '' : String(value));

/** Column name with break chances at word joints (camelCase, _, ., -), so headers never split inside a word. */
export const headName = (value) => {
  const parts = String(value == null ? '' : value).split(/(?<=[a-z0-9])(?=[A-Z])|(?<=[_.-])/);
  return parts.flatMap((part, i) => (i ? [h('wbr'), raw(part)] : [raw(part)]));
};

/**
 * Preview data built on the same path as the export run (export/mapping-profile-run.js): the open
 * document is installed into the runtime first, then model and meta are built with the same
 * language and clock. Resolves to { model, meta } or { error } when the model cannot be built.
 */
async function loadPreviewData(module) {
  try {
    const [{ exclusiveExport, installAppState }, { buildExportMeta }] = await Promise.all([
      import('../../lib/app-state-bridge.js'),
      import('../../../export/mapping-profile-run.js'),
    ]);
    // Between two exports, never while one reads the runtime.
    return await exclusiveExport(
      async () => {
        await installAppState();
        const l = lang();
        const now = new Date();
        const model =
          module === 'measures'
            ? buildMeasuresMappingModel({ lang: l, nowMs: now.getTime() })
            : buildAiActMappingModel({ lang: l });
        return { model, meta: buildExportMeta({ now, lang: l, moduleName: module }) };
      },
      { notice: false },
    );
  } catch (error) {
    console.warn('[mapping editor] preview data failed', error);
    return { error };
  }
}

const opLabel = (op) => tx(`v2.risiko.exp.mapping.op.${op}`, {}, op);
const position = (p, index, pos) =>
  p?.[pos] != null ? p[pos] : Number.isInteger(p?.[index]) ? p[index] + 1 : '';

/**
 * Message of a typed engine issue in the interface language. Codes whose dictionary text names internal
 * identifiers (transform codes, module codes, collection names) get their own wording here; all
 * others come from the shared dictionary (export.mapping.error.*).
 */
export function issueText(issue) {
  const p = issue?.params || {};
  const v = (key, params) => tx(`v2.risiko.exp.mapping.err.${key}`, params);
  switch (issue?.code) {
    case 'previewFailed':
      return tx('export.mapping.editor.previewError', {}, '');
    case 'pipelineArg':
      return v('pipelineArg', {
        n: position(p, 'step', 'stepPosition'),
        op: opLabel(p.op),
        column: p.column ?? '',
        reason: tx(`export.mapping.argReason.${p.reason}`, {}, ''),
      });
    case 'pipelineOpUnknown':
      return v('pipelineOpUnknown', {
        n: position(p, 'step', 'stepPosition'),
        column: p.column ?? '',
      });
    case 'pipelineTooLong':
      return v('pipelineTooLong', { column: p.column ?? '', max: p.max ?? MAX_PIPELINE_STEPS });
    case 'pipelineNotArray':
      return v('pipelineNotArray', { column: p.column ?? '' });
    case 'module':
      return v('module', {
        modules: EDITOR_MODULES.map(editorModuleName).join(tx('v2.risiko.exp.mapping.err.or')),
      });
    case 'mixedCollections':
      return v('mixedCollections');
    case 'enumValues':
      return v('enumValues', { position: position(p, 'index', 'position') });
    default:
      return describeMappingIssue(issue);
  }
}

let seq = 0;

/**
 * Opens the editor on top of the profile manager.
 * @param {{ profile: object, mode: 'new'|'edit'|'copy', onSaved?: (profile: object) => void }} opts
 */
export function openMappingEditor({ profile, mode = 'new', onSaved } = {}) {
  const uid = `mpe${++seq}`;
  const isEdit = mode === 'edit';
  let working = setModule(profile, profile?.module || 'euAiAct');
  // Preview data of the open assessment ({ model, meta } or { error }); null while it is built.
  let data = null;
  let dataSeq = 0;
  let saving = false;
  // Column names whose rename was refused: original name -> { text, code }. Saving waits for them.
  const renameErrors = new Map();
  let saveError = '';
  let previewTimer = null;

  const otherIds = () => {
    try {
      return listProfiles()
        .map((p) => p.profileId)
        .filter((id) => !isEdit || id !== profile?.profileId);
    } catch {
      return [];
    }
  };
  const takenIds = new Set(otherIds());

  // ── header fields ─────────────────────────────────────────────────────────
  const field = (id, label, control, { req = false, hint } = {}) =>
    h(
      'div',
      { class: 'field' },
      h('label', { for: id, class: req ? 'req' : null }, label),
      control,
      hint ? h('span', { class: 'hint' }, hint) : null,
    );

  const labelInput = h('input', {
    id: `${uid}-label`,
    class: 'input',
    type: 'text',
    maxlength: '120',
    required: true,
    value: working.label || '',
    placeholder: tx('v2.risiko.exp.mapping.namePlaceholder'),
    'data-role': 'mapping-name',
    oninput: (e) => {
      working.label = e.target.value;
      changed();
    },
  });
  const idInput = h('input', {
    id: `${uid}-id`,
    class: 'input',
    type: 'text',
    maxlength: '64',
    value: working.profileId || '',
    readonly: isEdit ? true : null,
    'data-role': 'mapping-id',
    oninput: (e) => {
      working.profileId = e.target.value.trim();
      changed();
    },
  });
  const descInput = h('textarea', {
    id: `${uid}-desc`,
    class: 'input',
    rows: '2',
    maxlength: '500',
    placeholder: tx('export.mapping.editor.descPlaceholder', {}, ''),
    oninput: (e) => {
      working.description = e.target.value;
      changed();
    },
  });
  descInput.value = working.description || '';
  const moduleSelect = h(
    'select',
    {
      id: `${uid}-module`,
      class: 'input',
      'data-role': 'mapping-module',
      onchange: (e) => {
        working = setModule(working, e.target.value);
        renderGrid();
        changed();
        void refreshData();
      },
    },
    EDITOR_MODULES.map((m) =>
      h('option', { value: m, selected: m === working.module ? true : null }, editorModuleName(m)),
    ),
  );
  const kindSelect = h(
    'select',
    {
      id: `${uid}-kind`,
      class: 'input',
      'data-role': 'mapping-kind',
      onchange: (e) => {
        working.targetKind = e.target.value === 'json' ? 'json' : 'csv';
        renderOptions();
        changed();
      },
    },
    ['csv', 'json'].map((k) =>
      h(
        'option',
        { value: k, selected: k === working.targetKind ? true : null },
        tx(`v2.risiko.exp.mapping.kind.${k}`),
      ),
    ),
  );

  // ── output options (CSV: delimiter; JSON: root key, indentation) ──────────
  const options = h('div', { class: 'mpe-options' });
  function renderOptions() {
    if (working.targetKind === 'json') {
      working.json = { rootKey: 'records', wrapEnvelope: true, pretty: true, ...working.json };
      fill(
        options,
        field(
          `${uid}-root`,
          tx('v2.risiko.exp.mapping.rootKey'),
          h('input', {
            id: `${uid}-root`,
            class: 'input',
            type: 'text',
            value: working.json.rootKey || '',
            oninput: (e) => {
              working.json.rootKey = e.target.value.trim();
              changed();
            },
          }),
        ),
        h(
          'label',
          { class: 'check mpe-check' },
          h('input', {
            type: 'checkbox',
            checked: working.json.pretty !== false ? true : null,
            onchange: (e) => {
              working.json.pretty = e.target.checked;
              changed();
            },
          }),
          tx('v2.risiko.exp.mapping.pretty'),
        ),
      );
      return;
    }
    working.csv = {
      delimiter: ',',
      lineEnding: 'CRLF',
      bom: true,
      header: true,
      quoteAll: false,
      ...working.csv,
    };
    const delims = [
      [',', tx('export.mapping.csv.comma', {}, ',')],
      [';', tx('export.mapping.csv.semicolon', {}, ';')],
      ['\t', tx('export.mapping.csv.tab', {}, 'Tab')],
    ];
    fill(
      options,
      field(
        `${uid}-delim`,
        tx('v2.risiko.exp.mapping.delimiter'),
        h(
          'select',
          {
            id: `${uid}-delim`,
            class: 'input',
            'data-role': 'mapping-delimiter',
            onchange: (e) => {
              working.csv.delimiter = e.target.value;
              changed();
            },
          },
          delims.map(([v, l]) =>
            h('option', { value: v, selected: v === working.csv.delimiter ? true : null }, l),
          ),
        ),
      ),
    );
  }

  // ── column grid ───────────────────────────────────────────────────────────
  const grid = h('div', { class: 'mpe-grid', role: 'list', 'data-role': 'mapping-columns' });
  const addBtn = h(
    'button',
    {
      class: 'btn s',
      type: 'button',
      'data-role': 'mapping-add-column',
      onclick: () => {
        working = addColumn(working, { prefix: naming().columnPrefix });
        const last = working.targetSchema.at(-1)?.name;
        renderGrid(`${last}|name`);
        changed();
      },
    },
    icon('plus', 14),
    tx('v2.risiko.exp.mapping.addColumn'),
  );

  const typeLabel = (ty) => tx(`v2.risiko.exp.mapping.type.${ty}`, {}, ty);
  const fromLabel = (f) => tx(`v2.risiko.exp.mapping.from.${f}`, {}, f);

  function renderGrid(focusKey) {
    const active = focusKey || document.activeElement?.closest?.('[data-fk]')?.dataset.fk || null;
    const cols = working.targetSchema;
    fill(
      grid,
      h(
        'div',
        { class: 'mpe-head', 'aria-hidden': 'true' },
        h('span', {}, tx('v2.risiko.exp.mapping.colName')),
        h('span', {}, tx('v2.risiko.exp.mapping.colType')),
        h('span', {}, tx('v2.risiko.exp.mapping.colRequired')),
        h('span', {}, tx('v2.risiko.exp.mapping.colFrom')),
        h('span', {}, tx('v2.risiko.exp.mapping.colValue')),
        h('span', { class: 'sr-only' }, tx('v2.risiko.exp.mapping.colActions')),
      ),
      cols.map((col, index) => columnRow(col, index, cols.length)),
    );
    if (active) {
      const el = [...grid.querySelectorAll('[data-fk]')].find((x) => x.dataset.fk === active);
      if (el && !el.disabled) el.focus({ preventScroll: false });
    }
  }

  function columnRow(col, index, total) {
    const ref = { name: col.name };
    const binding = working.bindings[col.name] || { from: 'empty', pipeline: [] };
    const fk = (k) => `${ref.name}|${k}`;
    const err = renameErrors.get(col.name);
    const aria = (key) => tx(`v2.risiko.exp.mapping.${key}Aria`, { name: ref.name });

    const nameInput = h('input', {
      class: 'input s',
      type: 'text',
      value: err ? err.text : col.name,
      'aria-label': tx('v2.risiko.exp.mapping.colName'),
      'aria-invalid': err ? 'true' : null,
      'data-fk': fk('name'),
      'data-role': 'mapping-col-name',
      onchange: (e) => {
        const res = renameColumn(working, ref.name, e.target.value);
        if (res.error) {
          renameErrors.set(ref.name, { text: e.target.value, code: res.error });
          e.target.setAttribute('aria-invalid', 'true');
          changed();
          return;
        }
        renameErrors.delete(ref.name);
        e.target.removeAttribute('aria-invalid');
        const next = e.target.value.trim();
        e.target.value = next;
        working = res.profile;
        // The row keeps its controls (focus stays where the user moved it); only the keys follow.
        row.querySelectorAll('[data-fk]').forEach((x) => {
          x.dataset.fk = x.dataset.fk.replace(`${ref.name}|`, `${next}|`);
        });
        ref.name = next;
        row.setAttribute('aria-label', tx('v2.risiko.exp.mapping.columnAria', { name: next }));
        changed();
      },
    });

    const typeSelect = h(
      'select',
      {
        class: 'input s',
        'aria-label': tx('v2.risiko.exp.mapping.colType'),
        'data-fk': fk('type'),
        onchange: (e) => {
          const patch = { type: e.target.value };
          if (e.target.value === 'enum' && !Array.isArray(col.enumValues)) patch.enumValues = [];
          working = updateColumn(working, ref.name, patch);
          renderGrid();
          changed();
        },
      },
      TARGET_TYPES.map((ty) =>
        h('option', { value: ty, selected: ty === col.type ? true : null }, typeLabel(ty)),
      ),
    );

    const reqBox = h(
      'label',
      { class: 'check mpe-req' },
      h('input', {
        type: 'checkbox',
        checked: col.required ? true : null,
        'aria-label': tx('v2.risiko.exp.mapping.colRequired'),
        'data-fk': fk('req'),
        onchange: (e) => {
          working = updateColumn(working, ref.name, { required: e.target.checked });
          changed();
        },
      }),
    );

    const fromSelect = h(
      'select',
      {
        class: 'input s',
        'aria-label': tx('v2.risiko.exp.mapping.colFrom'),
        'data-fk': fk('from'),
        'data-role': 'mapping-col-from',
        onchange: (e) => {
          const from = e.target.value;
          const cur = working.bindings[ref.name] || {};
          const next = { from };
          if (from === 'field') next.source = compatibleSourcePaths(working, ref.name)[0] || '';
          if (from === 'const') next.value = '';
          next.pipeline = cur.pipeline || [];
          working = setBinding(working, ref.name, next);
          renderGrid();
          changed();
        },
      },
      BINDING_FROMS.map((f) =>
        h('option', { value: f, selected: f === binding.from ? true : null }, fromLabel(f)),
      ),
    );

    let valueCell;
    if (binding.from === 'field') {
      // Only fields that fit the other columns (one collection per profile), grouped by kind.
      const paths = [...compatibleSourcePaths(working, col.name)].sort();
      if (binding.source && !paths.includes(binding.source)) paths.unshift(binding.source);
      const group = (prefix, key) => {
        const list = paths.filter((x) => x.startsWith(prefix));
        return list.length
          ? h(
              'optgroup',
              { label: tx(`v2.risiko.exp.mapping.group.${key}`) },
              list.map((x) =>
                h('option', { value: x, selected: x === binding.source ? true : null }, x),
              ),
            )
          : null;
      };
      const rest = paths.filter((x) => !/^(item|model|meta)\./.test(x));
      valueCell = h(
        'select',
        {
          class: 'input s',
          'aria-label': tx('v2.risiko.exp.mapping.colSource'),
          'data-fk': fk('source'),
          'data-role': 'mapping-col-source',
          onchange: (e) => {
            const cur = working.bindings[ref.name] || {};
            working = setBinding(working, ref.name, {
              from: 'field',
              source: e.target.value,
              pipeline: cur.pipeline,
            });
            // The other columns offer only fields of the same collection from now on.
            renderGrid();
            changed();
          },
        },
        binding.source
          ? null
          : h('option', { value: '', selected: true }, tx('v2.risiko.exp.mapping.pickSource')),
        rest.map((x) => h('option', { value: x, selected: x === binding.source ? true : null }, x)),
        group('item.', 'item'),
        group('model.', 'model'),
        group('meta.', 'meta'),
      );
    } else if (binding.from === 'const') {
      valueCell = h('input', {
        class: 'input s',
        type: 'text',
        value: binding.value == null ? '' : String(binding.value),
        placeholder: tx('v2.risiko.exp.mapping.constPlaceholder'),
        'aria-label': tx('v2.risiko.exp.mapping.colConst'),
        'data-fk': fk('const'),
        oninput: (e) => {
          const cur = working.bindings[ref.name] || {};
          working = setBinding(working, ref.name, {
            from: 'const',
            value: e.target.value,
            pipeline: cur.pipeline,
          });
          changed();
        },
      });
    } else {
      valueCell = h('span', { class: 'muted mpe-empty' }, tx('v2.risiko.exp.mapping.emptyValue'));
    }

    const actionBtn = (key, ic, disabled, run, extra = {}) =>
      h(
        'button',
        {
          class: 'btn s ghost icon',
          type: 'button',
          disabled: disabled ? true : null,
          'aria-label': aria(key),
          title: aria(key),
          'data-fk': fk(key),
          onclick: run,
          ...extra,
        },
        ic,
      );
    const actions = h(
      'div',
      { class: 'mpe-actions' },
      actionBtn(
        'up',
        h('span', { class: 'mpe-arrow up', 'aria-hidden': 'true' }),
        index === 0,
        () => {
          working = moveColumn(working, ref.name, -1);
          renderGrid(index === 1 ? fk('down') : fk('up'));
          changed();
        },
      ),
      actionBtn(
        'down',
        h('span', { class: 'mpe-arrow down', 'aria-hidden': 'true' }),
        index === total - 1,
        () => {
          working = moveColumn(working, ref.name, 1);
          renderGrid(index === total - 2 ? fk('up') : fk('down'));
          changed();
        },
      ),
      actionBtn(
        'remove',
        icon('x', 14),
        total <= 1,
        () => {
          renameErrors.delete(ref.name);
          working = removeColumn(working, ref.name);
          renderGrid();
          addBtn.focus();
          changed();
        },
        { 'data-role': 'mapping-col-remove' },
      ),
    );

    // Second line: type limits, fallback, transformations.
    let extra = null;
    if (col.type === 'string') {
      extra = h(
        'label',
        { class: 'mpe-mini' },
        h('span', {}, tx('v2.risiko.exp.mapping.maxLength')),
        h('input', {
          class: 'input s',
          type: 'number',
          min: '1',
          step: '1',
          value: col.maxLength != null ? String(col.maxLength) : '',
          placeholder: tx('v2.risiko.exp.mapping.maxLengthPlaceholder'),
          'data-fk': fk('maxlen'),
          onchange: (e) => {
            const n = parseInt(e.target.value, 10);
            const ok = Number.isInteger(n) && n > 0;
            if (!ok) e.target.value = '';
            working = updateColumn(working, ref.name, { maxLength: ok ? n : null });
            changed();
          },
        }),
      );
    } else if (col.type === 'enum') {
      extra = h(
        'label',
        { class: 'mpe-mini grow' },
        h('span', {}, tx('v2.risiko.exp.mapping.enumValues')),
        h('input', {
          class: 'input s',
          type: 'text',
          value: (col.enumValues || []).join(', '),
          placeholder: tx('v2.risiko.exp.mapping.enumPlaceholder'),
          'data-fk': fk('enum'),
          onchange: (e) => {
            const values = e.target.value
              .split(/[,\n]/)
              .map((s) => s.trim())
              .filter(Boolean);
            working = updateColumn(working, ref.name, { enumValues: values });
            changed();
          },
        }),
      );
    }
    const fallback = h(
      'label',
      { class: 'mpe-mini' },
      h('span', {}, tx('v2.risiko.exp.mapping.fallback')),
      h('input', {
        class: 'input s',
        type: 'text',
        value: binding.fallback || '',
        placeholder: tx('v2.risiko.exp.mapping.fallbackPlaceholder'),
        'data-fk': fk('fallback'),
        oninput: (e) => {
          const b = working.bindings[ref.name];
          if (b) b.fallback = e.target.value;
          changed();
        },
      }),
    );

    const steps = Array.isArray(binding.pipeline) ? binding.pipeline : [];
    const setPipeline = (pipeline) => {
      const cur = working.bindings[ref.name] || {};
      working = setBinding(working, ref.name, {
        from: cur.from,
        source: cur.source,
        value: cur.value,
        pipeline,
      });
    };
    const freshStep = (op) => {
      const cur = working.bindings[ref.name] || {};
      const temp = setBinding(working, ref.name, {
        from: cur.from,
        source: cur.source,
        value: cur.value,
        pipeline: [],
      });
      return (
        addPipelineStep(temp, ref.name, op).profile.bindings[ref.name]?.pipeline?.[0] || { op }
      );
    };
    const pipe = h(
      'div',
      { class: 'mpe-pipe' },
      h('span', { class: 'mpe-pipe-l' }, tx('v2.risiko.exp.mapping.transforms')),
      steps.map((step, i) =>
        h(
          'span',
          { class: 'mpe-step' },
          h(
            'select',
            {
              class: 'input s',
              'aria-label': tx('v2.risiko.exp.mapping.stepAria', { n: i + 1, name: ref.name }),
              'data-fk': fk(`op${i}`),
              onchange: (e) => {
                // A fresh step of the new kind brings its valid start value from the model.
                const fresh = freshStep(e.target.value);
                setPipeline(steps.map((s, j) => (j === i ? fresh : s)));
                renderGrid();
                changed();
              },
            },
            TRANSFORM_OPS.map((op) =>
              h('option', { value: op, selected: op === step.op ? true : null }, opLabel(op)),
            ),
          ),
          ARG_OPS.has(step.op)
            ? h('input', {
                class: 'input s mpe-arg',
                type: step.op === 'truncate' ? 'number' : 'text',
                value: step.arg == null ? '' : String(step.arg),
                placeholder: tx(`v2.risiko.exp.mapping.arg.${step.op}`),
                'aria-label': tx(`v2.risiko.exp.mapping.arg.${step.op}`),
                'data-fk': fk(`arg${i}`),
                oninput: (e) => {
                  const v = e.target.value;
                  const arg =
                    step.op === 'truncate'
                      ? Number.isInteger(Number(v)) && v !== ''
                        ? Number(v)
                        : v
                      : step.op === 'joinList' && v === ''
                        ? undefined
                        : v;
                  const next = steps.map((s, j) => {
                    if (j !== i) return s;
                    const copy = { op: s.op };
                    if (arg !== undefined) copy.arg = arg;
                    return copy;
                  });
                  steps.splice(0, steps.length, ...next);
                  setPipeline(next);
                  changed();
                },
              })
            : null,
          h(
            'button',
            {
              class: 'btn s ghost icon',
              type: 'button',
              'aria-label': tx('v2.risiko.exp.mapping.stepRemoveAria', {
                n: i + 1,
                name: ref.name,
              }),
              title: tx('v2.risiko.exp.mapping.stepRemoveAria', { n: i + 1, name: ref.name }),
              'data-fk': fk(`rm${i}`),
              onclick: () => {
                working = removePipelineStep(working, ref.name, i);
                renderGrid(fk('addstep'));
                changed();
              },
            },
            icon('x', 12),
          ),
        ),
      ),
      h(
        'button',
        {
          class: 'btn s ghost',
          type: 'button',
          disabled: steps.length >= MAX_PIPELINE_STEPS ? true : null,
          title:
            steps.length >= MAX_PIPELINE_STEPS
              ? tx('v2.risiko.exp.mapping.stepLimit', { max: MAX_PIPELINE_STEPS })
              : null,
          'data-fk': fk('addstep'),
          onclick: () => {
            const res = addPipelineStep(working, ref.name, TRANSFORM_OPS[0]);
            if (res.error) return;
            working = res.profile;
            renderGrid(fk(`op${steps.length}`));
            changed();
          },
        },
        icon('plus', 12),
        tx('v2.risiko.exp.mapping.addStep'),
      ),
    );

    const row = h(
      'div',
      {
        class: 'mpe-col',
        role: 'listitem',
        'aria-label': tx('v2.risiko.exp.mapping.columnAria', { name: col.name }),
        'data-col': col.name,
      },
      h(
        'div',
        { class: 'mpe-line' },
        nameInput,
        typeSelect,
        reqBox,
        fromSelect,
        valueCell,
        actions,
      ),
      h('div', { class: 'mpe-line2' }, extra, fallback, pipe),
    );
    return row;
  }

  // ── preview and messages ──────────────────────────────────────────────────
  const preview = h('div', {
    class: 'mpe-preview',
    role: 'status',
    'aria-live': 'polite',
    'data-role': 'mapping-preview',
  });
  // Re-check the table width once the dialog is on screen and whenever its width changes.
  let previewWidth = 0;
  if (typeof ResizeObserver === 'function') {
    new ResizeObserver((entries) => {
      const width = Math.round(entries[0].contentRect.width);
      if (width === previewWidth) return;
      previewWidth = width;
      fitPreviewTable();
    }).observe(preview);
  }
  const warnings = h('ul', { class: 'mpe-warnings muted', 'data-role': 'mapping-warnings' });
  const issues = h('div', {
    class: 'callout bad mpe-issues',
    role: 'alert',
    hidden: true,
    'data-role': 'mapping-issues',
  });

  function renderPreview() {
    previewTimer = null;
    fill(warnings);
    if (!data) {
      fill(
        preview,
        h(
          'p',
          { class: 'muted', 'data-role': 'mapping-preview-loading' },
          tx('v2.risiko.exp.mapping.previewLoading'),
        ),
      );
      return;
    }
    if (data.error) {
      fill(
        preview,
        h(
          'p',
          { class: 'muted', 'data-role': 'mapping-preview-error' },
          tx('export.mapping.editor.previewError', {}, ''),
        ),
      );
      return;
    }
    const res = previewTable(working, data.model, data.meta);
    if (!res.ok) {
      fill(preview, h('p', { class: 'muted' }, tx('export.mapping.editor.previewInvalid', {}, '')));
      return;
    }
    if (res.empty) {
      fill(
        preview,
        h(
          'p',
          { class: 'muted', 'data-role': 'mapping-preview-empty' },
          tx('v2.risiko.exp.mapping.previewNoData'),
        ),
      );
    } else {
      const allEmpty = res.rows.every((r) => r.every((c) => c === ''));
      fill(
        preview,
        allEmpty
          ? h(
              'p',
              { class: 'muted', 'data-role': 'mapping-preview-all-empty' },
              tx('v2.risiko.exp.mapping.previewAllEmpty'),
            )
          : null,
        h(
          'div',
          { class: 'tbl-wrap mpe-tbl-wrap' },
          h(
            'table',
            { class: 'tbl mpe-tbl' },
            h(
              'thead',
              {},
              h(
                'tr',
                {},
                res.header.map((c) => h('th', { scope: 'col' }, headName(c))),
              ),
            ),
            h(
              'tbody',
              {},
              res.rows.map((r) =>
                h(
                  'tr',
                  {},
                  r.map((c) => h('td', {}, h('div', { class: 'mpe-cell', title: c }, raw(c)))),
                ),
              ),
            ),
          ),
        ),
      );
    }
    fill(
      warnings,
      res.issues.slice(0, MAX_ISSUES).map((i) => h('li', {}, issueText(i))),
    );
    fitPreviewTable();
  }

  /** Words stay whole while the table fits; with too many columns it switches to equal widths. */
  function fitPreviewTable() {
    const wrap = preview.querySelector('.mpe-tbl-wrap');
    const table = wrap && wrap.querySelector('table');
    if (!table) return;
    table.classList.remove('tight');
    if (table.scrollWidth > wrap.clientWidth + 1) table.classList.add('tight');
  }

  /** Messages that block saving, in the interface language. */
  function blockingMessages() {
    const out = [];
    for (const [name, e] of renameErrors) {
      out.push(
        tx(
          e.code === 'duplicate'
            ? 'v2.risiko.exp.mapping.renameDuplicate'
            : 'v2.risiko.exp.mapping.renameEmpty',
          { name, text: e.text.trim() },
        ),
      );
    }
    if (!isEdit && working.profileId && takenIds.has(working.profileId)) {
      out.push(tx('v2.risiko.exp.mapping.idTaken', { id: working.profileId }));
    }
    const check = checkProfile(working);
    for (const i of check.issues.slice(0, MAX_ISSUES)) out.push(issueText(i));
    return out;
  }

  let saveBtn = null;
  function updateState() {
    const msgs = blockingMessages();
    if (saveError) msgs.unshift(saveError);
    fill(
      issues,
      msgs.length
        ? h(
            'ul',
            {},
            [...new Set(msgs)].map((m) => h('li', {}, m)),
          )
        : null,
    );
    issues.hidden = msgs.length === 0;
    if (saveBtn) saveBtn.disabled = saving || blockingMessages().length > 0;
  }

  /**
   * A refused rename waits until its name is free (the other column renamed, moved away or removed):
   * then it is applied as typed. Errors of columns that no longer exist are dropped.
   */
  function resolveRenameErrors() {
    let applied = false;
    for (const [name, e] of [...renameErrors]) {
      if (!working.targetSchema.some((c) => c.name === name)) {
        renameErrors.delete(name);
        applied = true;
        continue;
      }
      const res = renameColumn(working, name, e.text);
      if (!res.error) {
        working = res.profile;
        renameErrors.delete(name);
        applied = true;
      }
    }
    return applied;
  }

  function changed() {
    saveError = '';
    if (renameErrors.size && resolveRenameErrors()) renderGrid();
    updateState();
    if (previewTimer) clearTimeout(previewTimer);
    previewTimer = setTimeout(renderPreview, PREVIEW_DELAY);
  }

  async function save(close, dlg) {
    if (saving || blockingMessages().length) return;
    saving = true;
    saveBtn.disabled = true;
    dlg.setAttribute('aria-busy', 'true');
    try {
      const res = await saveProfile(working);
      if (res && res.ok) {
        if (previewTimer) clearTimeout(previewTimer);
        close();
        toast(tx('export.mapping.toast.saved', {}, ''), { kind: 'success' });
        onSaved?.(res.profile || working);
        return;
      }
      saveError =
        (Array.isArray(res?.issues) && res.issues.length && issueText(res.issues[0])) ||
        tx('export.mapping.toast.saveFailed', {}, '');
    } catch (e) {
      console.warn('[mapping editor] save failed', e);
      saveError = tx('export.mapping.toast.saveFailed', {}, '');
    } finally {
      saving = false;
      if (dlg.isConnected) {
        dlg.removeAttribute('aria-busy');
        updateState();
        if (saveError) issues.focus?.();
      }
    }
  }

  async function refreshData() {
    const mySeq = ++dataSeq;
    data = null;
    renderPreview();
    const next = await loadPreviewData(working.module);
    if (mySeq !== dataSeq) return;
    data = next;
    if (previewTimer) clearTimeout(previewTimer);
    renderPreview();
  }

  renderOptions();
  renderGrid();

  const titleKey =
    mode === 'edit'
      ? 'v2.risiko.exp.mapping.editTitle'
      : mode === 'copy'
        ? 'v2.risiko.exp.mapping.copyTitle'
        : 'v2.risiko.exp.mapping.newTitle';
  const body = h(
    'div',
    { class: 'stack mpe', 'data-role': 'mapping-editor' },
    h(
      'div',
      { class: 'mpe-meta' },
      field(`${uid}-label`, tx('v2.risiko.exp.mapping.name'), labelInput, { req: true }),
      field(`${uid}-id`, tx('v2.risiko.exp.mapping.id'), idInput, {
        hint: isEdit ? tx('v2.risiko.exp.mapping.idFixed') : tx('v2.risiko.exp.mapping.idHint'),
      }),
      field(`${uid}-module`, tx('v2.risiko.exp.mapping.module'), moduleSelect),
      field(`${uid}-kind`, tx('v2.risiko.exp.mapping.kindLabel'), kindSelect),
    ),
    field(`${uid}-desc`, tx('v2.risiko.exp.mapping.description'), descInput),
    options,
    h(
      'fieldset',
      { class: 'mpe-cols' },
      h('legend', {}, tx('v2.risiko.exp.mapping.columns')),
      grid,
      h('div', { class: 'row' }, addBtn),
    ),
    h(
      'section',
      { class: 'stack-s', 'aria-labelledby': `${uid}-pv` },
      h('h3', { id: `${uid}-pv`, class: 'mpe-h' }, tx('v2.risiko.exp.mapping.preview')),
      preview,
      warnings,
    ),
    issues,
  );
  issues.tabIndex = -1;

  const d = dialog({
    title: tx(titleKey),
    sub: tx('v2.risiko.exp.mapping.editorSub'),
    wide: true,
    body,
    actions: [
      { label: tx('v2.risiko.exp.mapping.cancel') },
      {
        label: tx('v2.risiko.exp.mapping.save'),
        primary: true,
        run: ({ close, dlg }) => {
          void save(close, dlg);
          return false;
        },
      },
    ],
    initialFocus: () => labelInput,
  });
  saveBtn = d.el.querySelector('.dlg-f .btn.pri');
  saveBtn?.setAttribute('data-role', 'mapping-save');
  updateState();
  void refreshData();
  return d;
}
