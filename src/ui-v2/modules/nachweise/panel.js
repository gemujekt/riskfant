// Evidence of a measure in the detail of the register: the reductions it carries, the suitable
// evidence, the form of a check with the checksum of a file, the current and the earlier checks.
// A form belongs to the draft of its measure (risiko/measure-input.js), so it survives a redraw, another
// view and another assessment. File comparisons live in the state of the register (`u`).
import './style.css';
import { fill, h, icon } from '../../lib/dom.js';
import { captureFocus, restoreFocus } from '../../lib/focus.js';
import { facts, oversight } from '../../lib/oversight.js';
import { t } from '../../lib/rkf.js';
import { store } from '../../lib/store.js';
import { toast } from '../../shell/services.js';
import {
  EVIDENCE_VALIDITY_MONTHS,
  currentEvidence,
  earliestCheck,
  evidenceRecords,
  evidenceStatus,
  renewalDue,
} from '../../../oversight/evidence.js';
import { EVIDENCE_METHODS, EVIDENCE_RESULTS } from '../../../oversight/state.js';
import { draftOf } from '../risiko/measure-input.js';
import * as M from '../risiko/model.js';
import { flow, pill } from '../risiko/ui.js';
import { day, resetResiduals, saveCheck, suitableEvidence } from './actions.js';
import {
  canBeChecked,
  carriedReductions,
  confirmedWithoutEvidence,
  evidenceStates,
  formErrors,
  formInput,
  newForm,
  reductionsToSettle,
} from './rules.js';
import { hashBlob } from './sha256.js';

const T = (key, params) => t(`v2.nachweise.${key}`, params);
const TONE = {
  open: 'warn',
  effective: 'ok',
  partial: 'warn',
  ineffective: 'bad',
  expired: 'warn',
  renew: 'warn',
};
export const statePill = (state) => pill(TONE[state] || 'neutral', T(`state.${state}`));

/** Opens the form of a new check, or keeps the one that is already filled. */
export function openCheck(measure, { result = '' } = {}) {
  const draft = draftOf(measure.id);
  const form = draft.check || newForm(currentEvidence(oversight(), measure.id), facts());
  draft.check = Object.assign(form, { opened: true, errors: [] });
  if (result) form.result = result;
}
/** Puts the focus on the first field that still needs an entry. */
export function focusCheck(measure) {
  const form = draftOf(measure.id).check;
  const field = form && ['result', 'checkedBy', 'reference'].find((key) => !form[key].trim());
  focusField(field || 'note');
}
const focusField = (field) => {
  const el =
    field === 'result'
      ? document.querySelector('#ev-result input')
      : document.getElementById(`ev-${field}`);
  el?.focus({ preventScroll: true });
  el?.scrollIntoView({ block: 'center' });
};
const focusTitle = () => {
  const title = document.getElementById('ev-title');
  title?.focus({ preventScroll: true });
  title?.scrollIntoView({ block: 'nearest' });
};

// Draws the section on screen again and nothing around it, so input elsewhere in the detail stays. A file
// may be read across a change of the view: the section shown at that time takes the result.
let drawSection = () => {};

// ── Files ───────────────────────────────────────────────────────────────────
// The name of a chosen file is shown as it is: a text node passes no text rule of the interface.
const plain = (text) => document.createTextNode(text);
const progressId = (key) => `ev-progress-${key}`;

/** Reads a file into `job`; `done` runs once it is read, unless the calculation was cancelled. */
function readFile(job, file, key, done) {
  Object.assign(job, { name: file.name, state: 'reading', progress: 0, stop: new window.AbortController() });
  hashBlob(file, {
    signal: job.stop.signal,
    onProgress: (share) => {
      job.progress = Math.floor(share * 100);
      const bar = document.getElementById(progressId(key));
      if (bar) fill(bar, T('file.reading', { p: job.progress }));
      bar?.setAttribute('aria-valuenow', job.progress);
    },
  }).then(
    (sha256) => {
      Object.assign(job, { sha256, state: 'done' });
      done();
    },
    (error) => {
      if (error?.name === 'AbortError') return;
      job.state = 'failed';
      done();
    },
  );
}
const progressBar = (job, key) =>
  h(
    'span',
    {
      class: 'num',
      id: progressId(key),
      role: 'progressbar',
      'aria-label': T('field.file'),
      'aria-valuemin': 0,
      'aria-valuemax': 100,
      'aria-valuenow': job.progress,
    },
    T('file.reading', { p: job.progress }),
  );
/** Button that opens the file selection of the browser. */
function fileButton(label, attrs, onFile) {
  const input = h('input', {
    type: 'file',
    hidden: true,
    onchange: () => {
      const [file] = input.files;
      // The same file can be chosen again after a change on the disk.
      input.value = '';
      if (file) onFile(file);
    },
  });
  return [
    input,
    h(
      'button',
      { class: 'btn s', type: 'button', onclick: () => input.click(), ...attrs },
      icon('upload', 13),
      label,
    ),
  ];
}
// Breaks between groups of eight digits; copied text stays the plain checksum.
const checksum = (sha256) =>
  h(
    'span',
    { class: 'ev-hash muted num' },
    'SHA-256: ',
    sha256.match(/.{8}/g).flatMap((part) => [part, h('wbr')]),
  );

// ── Form ────────────────────────────────────────────────────────────────────
function errorText({ field, code }, measureId) {
  if (field === 'result') return T('error.result');
  if (field === 'checkedAt')
    return code === 'outdated'
      ? T('error.outdated', { date: day(earliestCheck(oversight(), measureId)) })
      : T(code === 'future' ? 'error.future' : 'error.date');
  if (field === 'file') return T(`error.${code}`);
  return T('error.required');
}
function validity(form) {
  const { validUntil } = formInput(form);
  if (!validUntil) return '';
  return T(validUntil < facts().today ? 'validHintPast' : 'validHint', { date: day(validUntil) });
}

function checkForm(measure, draw, state) {
  const draft = draftOf(measure.id);
  const form = draft.check;
  const errorOf = (field) => form.errors.find((e) => e.field === field);
  const clearBtn = h(
    'button',
    {
      class: 'btn',
      type: 'button',
      hidden: state === 'open' && !form.touched,
      'data-fk': 'ev-clear',
      onclick: () => {
        form.file?.stop?.abort();
        draft.check = null;
        drawSection();
        focusTitle();
      },
    },
    state === 'open' ? T('action.clear') : M.tt('measures.action.cancel', {}, 'Abbrechen'),
  );
  const change = (field, value) => {
    form[field] = value;
    form.touched = true;
    clearBtn.hidden = false;
    if (!errorOf(field)) return;
    form.errors = form.errors.filter((e) => e.field !== field);
    document.getElementById(`ev-${field}-error`)?.remove();
    const el = document.getElementById(`ev-${field}`);
    el?.removeAttribute('aria-invalid');
    if (!form.errors.length) document.getElementById('ev-alert')?.remove();
  };
  const error = (field) =>
    errorOf(field)
      ? h('p', { class: 'rk-field-error', id: `ev-${field}-error` }, errorText(errorOf(field), measure.id))
      : null;
  // Attributes of a control: name for the focus, state and texts for assistive technology.
  const control = (field, hint) => ({
    id: `ev-${field}`,
    'data-fk': `ev-${field}`,
    'aria-invalid': errorOf(field) ? 'true' : null,
    'aria-describedby':
      [errorOf(field) && `ev-${field}-error`, hint && `ev-${field}-hint`]
        .filter(Boolean)
        .join(' ') || null,
  });
  const field = (name, label, el, { req, wide, hint } = {}) =>
    h(
      'div',
      { class: `field${wide ? ' wide' : ''}` },
      h('label', { for: `ev-${name}`, class: req ? 'req' : null }, label),
      el,
      error(name),
      hint || null,
    );
  const text = (name, attrs = {}) =>
    h('input', {
      class: 'input',
      value: form[name],
      oninput: (e) => change(name, e.target.value),
      ...control(name),
      ...attrs,
    });
  const select = (name, options, onchange, hint) =>
    h(
      'select',
      {
        class: 'input',
        onchange: (e) => {
          change(name, e.target.value);
          onchange?.();
        },
        ...control(name, hint),
      },
      options.map(([value, label]) =>
        h('option', { value, selected: form[name] === value ? true : null }, label),
      ),
    );
  const validHint = h('span', { class: 'hint', id: 'ev-months-hint' }, validity(form));
  const showValidity = () => fill(validHint, validity(form));

  const setFile = (file) => {
    form.file?.stop?.abort();
    change('file', {});
    const job = form.file;
    readFile(job, file, measure.id, () => {
      if (form.file !== job) return;
      form.errors = form.errors.filter((e) => e.field !== 'file');
      if (job.state === 'failed') form.errors.push({ field: 'file', code: 'failed' });
      drawSection();
    });
    drawSection();
  };
  const dropFile = () => {
    form.file?.stop?.abort();
    change('file', null);
    drawSection();
    focusField('file');
  };
  const job = form.file;
  const fileField = h(
    'div',
    { class: 'field wide', role: 'group', 'aria-labelledby': 'ev-file-label' },
    h('span', { class: 'label', id: 'ev-file-label' }, T('field.file')),
    job
      ? h(
          'div',
          { class: 'stack-s ev-file' },
          h('b', {}, plain(job.name)),
          job.state === 'reading' ? progressBar(job, measure.id) : null,
          job.state === 'done' ? checksum(job.sha256) : null,
        )
      : null,
    h(
      'div',
      { class: 'row' },
      job?.state === 'reading'
        ? null
        : fileButton(T(job ? 'file.other' : 'file.choose'), control('file', true), setFile),
      job
        ? h(
            'button',
            { class: 'btn s', type: 'button', 'data-fk': 'ev-file-drop', onclick: dropFile },
            T(job.state === 'reading' ? 'file.cancel' : 'file.remove'),
          )
        : null,
    ),
    error('file'),
    h('span', { class: 'hint', id: 'ev-file-hint' }, T('file.hint')),
  );

  const save = () => {
    form.errors = formErrors(form, facts(), { block: oversight(), measureId: measure.id });
    if (form.errors.length) {
      drawSection();
      focusField(form.errors[0].field);
      return;
    }
    // The form goes first: storing draws the view again, already with the new record.
    draft.check = null;
    const undo = saveCheck(measure.id, formInput(form));
    if (!undo) {
      draft.check = form;
      draw();
      toast(T('error.notStored'), { kind: 'error' });
      return;
    }
    draw();
    focusTitle();
    toast(T(`saved.${form.result}`), {
      saved: true,
      kind: 'success',
      undo: () => {
        // The entries come back with the earlier state, ready to be corrected.
        const later = draft.check;
        draft.check = form;
        const undone = undo();
        if (undone === false) draft.check = later;
        return undone;
      },
    });
  };

  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'field' },
      h('span', { class: 'label req', id: 'ev-result-label' }, T('field.result')),
      h(
        'div',
        {
          class: 'ev-options',
          role: 'radiogroup',
          'aria-labelledby': 'ev-result-label',
          'aria-required': 'true',
          ...control('result'),
          'data-fk': null,
        },
        EVIDENCE_RESULTS.map((result) =>
          h(
            'label',
            { class: 'flow-opt' },
            h('input', {
              type: 'radio',
              name: 'ev-result',
              value: result,
              checked: form.result === result ? true : null,
              'data-fk': `ev-result:${result}`,
              onchange: () => change('result', result),
            }),
            h(
              'span',
              { class: 'stack-s' },
              h('b', {}, T(`result.${result}`)),
              h('span', { class: 'muted' }, T(`result.${result}Text`)),
            ),
          ),
        ),
      ),
      error('result'),
    ),
    h(
      'div',
      { class: 'ev-fields' },
      field(
        'method',
        T('field.method'),
        select(
          'method',
          EVIDENCE_METHODS.map((m) => [m, T(`method.${m}`)]),
        ),
      ),
      field(
        'months',
        T('field.months'),
        select(
          'months',
          EVIDENCE_VALIDITY_MONTHS.map((n) => [String(n), T('months', { n })]),
          showValidity,
          true,
        ),
        { hint: validHint },
      ),
      field('checkedBy', T('field.checkedBy'), text('checkedBy', { required: true, maxlength: 200 }), { req: true }),
      field(
        'checkedAt',
        T('field.checkedAt'),
        text('checkedAt', {
          type: 'date',
          required: true,
          max: facts().today,
          oninput: (e) => {
            change('checkedAt', e.target.value);
            showValidity();
          },
        }),
        { req: true },
      ),
      field(
        'reference',
        T('field.reference'),
        text('reference', { required: true, maxlength: 1000, placeholder: T('field.referencePlh') }),
        { req: true, wide: true },
      ),
      fileField,
      field(
        'note',
        T('field.note'),
        h(
          'textarea',
          {
            class: 'input',
            maxlength: 4000,
            oninput: (e) => change('note', e.target.value),
            ...control('note'),
          },
          form.note,
        ),
        { wide: true },
      ),
    ),
    form.errors.length
      ? h(
          'div',
          { class: 'callout bad', role: 'alert', id: 'ev-alert' },
          icon('warn', 15),
          h('span', {}, T('error.summary')),
        )
      : null,
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        { class: 'btn pri', type: 'button', 'data-fk': 'ev-save', onclick: save },
        T('action.save'),
      ),
      clearBtn,
    ),
  );
}

// ── Records ─────────────────────────────────────────────────────────────────
const RESULT_TONE = { effective: 'ok', partial: 'warn', ineffective: 'bad' };
const row = (label, ...value) => [h('dt', {}, label), h('dd', {}, value)];

/** The stored file of a record with the comparison against its checksum. */
function recordFile(e, key, u) {
  const check = u.fileChecks[key];
  const start = (file) => {
    check?.stop?.abort();
    const job = {};
    u.fileChecks[key] = job;
    readFile(job, file, key, () => u.fileChecks[key] === job && drawSection());
    drawSection();
  };
  const outcome = () => {
    if (check.state === 'reading') return progressBar(check, key);
    const ok = check.state === 'done' && check.sha256 === e.sha256;
    const text = check.state === 'failed' ? 'unreadable' : ok ? 'match' : 'mismatch';
    return h(
      'div',
      { class: `callout ${ok ? 'ok' : 'bad'}`, role: 'status' },
      icon(ok ? 'check' : 'warn', 15),
      h('span', {}, h('b', {}, plain(check.name)), h('br'), T(`file.${text}`)),
    );
  };
  return h(
    'div',
    { class: 'stack-s ev-file' },
    e.fileName ? h('span', {}, e.fileName) : null,
    e.sha256 ? checksum(e.sha256) : null,
    e.sha256
      ? h(
          'div',
          { class: 'row' },
          fileButton(
            T('file.check'),
            { 'data-fk': `ev-check:${key}`, title: T('file.checkHint') },
            start,
          ),
        )
      : null,
    check ? outcome() : null,
  );
}

function recordView(e, key, u) {
  return h(
    'dl',
    { class: 'kv' },
    row(T('field.result'), pill(RESULT_TONE[e.result], T(`result.${e.result}`))),
    row(
      T('field.check'),
      T('checkLine', { method: T(`method.${e.method}`), date: day(e.checkedAt), by: e.checkedBy }),
    ),
    row(T('field.validUntil'), day(e.validUntil)),
    e.reference ? row(T('field.reference'), e.reference) : null,
    e.fileName || e.sha256 ? row(T('field.file'), recordFile(e, key, u)) : null,
    e.note ? row(T('field.noteLabel'), h('span', { class: 'ev-note' }, e.note)) : null,
  );
}
/** A confirmation of the register without a record of the check. */
function confirmationView(measure) {
  const v = measure.verification || {};
  const at = /^\d{4}-\d{2}-\d{2}$/.test(v.verifiedAt) ? day(v.verifiedAt) : v.verifiedAt;
  return h(
    'dl',
    { class: 'kv' },
    v.result
      ? row(T('field.result'), pill(RESULT_TONE[v.result], T(`result.${v.result}`)))
      : null,
    v.method ? row(T('field.method'), v.method) : null,
    v.verifiedBy ? row(T('field.checkedBy'), v.verifiedBy) : null,
    at ? row(T('field.checkedAt'), at) : null,
  );
}

// ── Reductions ──────────────────────────────────────────────────────────────
function reductionList(measure, reductions, state, ctx) {
  const f = facts();
  const states = evidenceStates(oversight(), f);
  const ineffective = state === 'ineffective';
  const others = (threat) =>
    f.measures.filter(
      (m) =>
        m.id !== measure.id &&
        m.threatKeys.includes(threat.key) &&
        states.get(m.id) === 'effective',
    ).length;
  const name = (threat) => `#${threat.number} ${threat.name}`;
  const reset = (threats) => {
    const undo = resetResiduals(threats.map((x) => x.key));
    focusTitle();
    toast(T('reset.done', { n: threats.length }), { saved: true, undo, kind: 'success' });
  };
  return h(
    'div',
    { class: 'stack-s' },
    h('h4', {}, T('carried')),
    h(
      'ul',
      { class: 'ev-list' },
      reductions.map(({ threat }) => {
        const n = ineffective ? others(threat) : 0;
        return h(
          'li',
          { class: 'stack-s' },
          h('span', {}, name(threat)),
          flow(threat.source),
          n ? h('span', { class: 'muted' }, T('notice.others', { n })) : null,
          ineffective
            ? h(
                'div',
                { class: 'row' },
                h(
                  'button',
                  {
                    class: 'btn s',
                    type: 'button',
                    'aria-label': T('action.rateAria', { threat: name(threat) }),
                    onclick: () => {
                      store.ui('risiko.wb', {}).sel = threat.key;
                      ctx.go('risiko/bedrohungen');
                    },
                  },
                  T('action.rate'),
                ),
                h(
                  'button',
                  {
                    class: 'btn s',
                    type: 'button',
                    'aria-label': T('action.resetAria', { threat: name(threat) }),
                    onclick: () => reset([threat]),
                  },
                  icon('undo', 13),
                  T('action.reset'),
                ),
              )
            : null,
        );
      }),
    ),
    ineffective && reductions.length > 1
      ? h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              onclick: () => reset(reductions.map((x) => x.threat)),
            },
            icon('undo', 13),
            T('action.resetAll'),
          ),
        )
      : null,
  );
}

// ── Section ─────────────────────────────────────────────────────────────────
const callout = (tone, symbol, ...text) =>
  h('div', { class: `callout ${tone}` }, icon(symbol, 15), h('span', {}, text));

/** Section "Effectiveness" of a measure; null where there is nothing to check and nothing on record. */
export function evidenceSection(measure, u, { ctx, draw }) {
  const block = oversight();
  const f = facts();
  const state = evidenceStates(block, f).get(measure.id);
  const records = evidenceRecords(block, measure.id);
  if (state === 'inactive' && !records.length) return null;
  const current = records.at(-1);
  const checkable = canBeChecked(measure);
  const unrecorded = confirmedWithoutEvidence(block, measure);
  const linked = f.measures.find((m) => m.id === measure.id);
  const ineffective = state === 'ineffective';
  const reductions = ineffective ? reductionsToSettle(block, linked, f) : carriedReductions(linked, f);
  // Rejected, deferred or accepted: nothing more to check, even if a reduction still rests on it.
  const givenUp = evidenceStatus(block, measure, f) === 'inactive';
  const showReductions = checkable || ineffective;

  // The first check starts with its form; an untouched form always proposes the current day.
  const draft = draftOf(measure.id);
  const kept = draft.check;
  if (!kept?.touched && !kept?.opened && !kept?.errors.length)
    draft.check = state === 'open' ? newForm(null, f) : null;
  const form = checkable ? draft.check : null;

  const suitable = givenUp ? null : suitableEvidence(measure);
  const notices = [
    ineffective && reductions.length
      ? callout('bad', 'warn', T('notice.unsupported'))
      : null,
    state === 'expired' ? callout('warn', 'clock', T('notice.expired', { date: day(current.validUntil) })) : null,
    state === 'renew' ? callout('warn', 'history', T('notice.renew', { date: day(renewalDue(block, measure.id)) })) : null,
    unrecorded && state === 'effective' ? h('p', { class: 'muted' }, T('notice.unrecorded')) : null,
  ];
  const pending =
    checkable || givenUp
      ? null
      : h('p', { class: 'muted' }, T(current?.result === 'ineffective' ? 'pendingAgain' : 'pending'));
  const record = current
    ? recordView(current, `${measure.id}:${records.length - 1}`, u)
    : unrecorded
      ? confirmationView(measure)
      : null;
  const earlier = records.slice(0, -1).map((e, i) => ({ e, key: `${measure.id}:${i}` })).reverse();

  const section = h(
    'section',
    { class: 'stack ev', 'aria-labelledby': 'ev-title' },
    h(
      'div',
      { class: 'row' },
      h('h3', { class: 'mr-sec-h', id: 'ev-title', tabindex: '-1' }, T('title')),
      checkable || ineffective ? statePill(state) : null,
      unrecorded && state === 'effective' ? pill('neutral', T('unrecorded')) : null,
    ),
    notices,
    showReductions && reductions.length
      ? reductionList(measure, reductions, state, ctx)
      : showReductions && linked.threatKeys.length
        ? h('p', { class: 'muted' }, T('carriedNone'))
        : null,
    pending,
    suitable
      ? callout(
          'neutral',
          'doc',
          h('b', {}, T(suitable.profile ? 'suitableProfile' : 'suitable')),
          suitable.text,
        )
      : null,
    form ? checkForm(measure, draw, state) : record,
    !form && checkable
      ? h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: `btn${['expired', 'renew', 'ineffective'].includes(state) ? ' pri' : ''}`,
              type: 'button',
              'data-fk': 'ev-new',
              onclick: () => {
                openCheck(measure);
                drawSection();
                focusCheck(measure);
              },
            },
            T(current ? 'action.again' : 'action.first'),
          ),
        )
      : null,
    earlier.length
      ? h(
          'details',
          {
            class: 'disc',
            open: u.earlierChecks ? true : null,
            ontoggle: (e) => {
              u.earlierChecks = e.target.open;
            },
          },
          h(
            'summary',
            {},
            T('history.title'),
            h('span', { class: 'count-b' }, String(earlier.length)),
          ),
          h(
            'ul',
            { class: 'disc-b ev-list' },
            earlier.map(({ e, key }) => h('li', {}, recordView(e, key, u))),
          ),
        )
      : null,
  );
  drawSection = () => {
    if (!section.isConnected) return;
    const focus = captureFocus();
    const next = evidenceSection(measure, u, { ctx, draw });
    section.replaceWith(next);
    restoreFocus(next, focus);
  };
  return section;
}
