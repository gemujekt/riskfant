// Small building blocks of the view "Decision & release": dates, pills, choice cards, form fields with
// their errors, lists of earlier decisions.
import { fmtDate, h, icon } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { decisionStatus } from '../../../oversight/decisions.js';
import { currentEvidence, evidenceStatus } from '../../../oversight/evidence.js';
import * as M from '../risiko/model.js';

/**
 * A calendar day or a time stamp as a date of the interface: the same day in every time zone, never
 * broken into two lines.
 */
export const day = (iso) =>
  fmtDate(/^\d{4}-\d{2}-\d{2}$/.test(iso || '') ? `${iso}T12:00:00` : iso).replace(/ /g, '\u00a0');

export const pill = (cls, text) => h('span', { class: `pill ${cls}` }, text);

/** Number and name of a threat (facts().threats). */
export const threatTitle = (threat) => `#${threat.number} ${threat.name}`;

const DECISION_TONE = {
  open: 'warn',
  superseded: 'warn',
  abandoned: 'warn',
  expired: 'bad',
  accept: 'ok',
  treat: 'info',
  restrict: 'info',
};
/** State of the decision on a threat: pill with the date it is valid until. */
export function decisionPill(block, threat, facts) {
  const status = decisionStatus(block, threat, facts);
  const until = block.decisions[threat.key]?.validUntil;
  return pill(
    DECISION_TONE[status],
    t(`v2.freigabe.state.${status}`, { date: until ? day(until) : '' }),
  );
}

const EVIDENCE_TONE = {
  pending: 'neutral',
  open: 'warn',
  renew: 'warn',
  expired: 'warn',
  effective: 'ok',
  partial: 'warn',
  ineffective: 'bad',
};
const evidenceText = (status) =>
  pill(EVIDENCE_TONE[status], t(`v2.freigabe.evidence.${status}`));
/** State of the evidence; a measure that was given up also says so when it had failed its check. */
export function evidencePill(block, measure, facts) {
  const status = evidenceStatus(block, measure, facts);
  if (status !== 'inactive') return evidenceText(status);
  const failed = currentEvidence(block, measure.id)?.result === 'ineffective';
  return [
    pill('neutral', M.statusName(measure.status)),
    failed ? evidenceText('ineffective') : null,
  ];
}

/** Risk level and value of a threat (facts().threats), "Hoch (9)". */
export const riskPill = (panel) => pill(panel.level || 'none', `${panel.label} (${panel.score})`);

export const callout = (tone, ...content) =>
  h(
    'div',
    { class: `callout ${tone}` },
    icon({ warn: 'warn', bad: 'warn', ok: 'check' }[tone] || 'info', 14),
    h('div', { class: 'grow stack-s' }, content),
  );

export const button = (label, onclick, { cls = '', symbol = null, fk = null, ...attrs } = {}) =>
  h(
    'button',
    { class: `btn ${cls}`.trim(), type: 'button', 'data-fk': fk, onclick, ...attrs },
    symbol ? icon(symbol, 13) : null,
    label,
  );
export const link = (label, onclick, fk = null) =>
  h('button', { class: 'linkbtn fg-link', type: 'button', 'data-fk': fk, onclick }, label);

/** Label and value rows; rows without a value are left out. */
export const factRows = (rows) =>
  h(
    'dl',
    { class: 'kv fg-kv' },
    rows
      .filter((r) => r && r[1] != null && r[1] !== '')
      .map(([label, value]) => [h('dt', {}, label), h('dd', {}, value)]),
  );

// ── Form ────────────────────────────────────────────────────────────────────
/**
 * One form: `values` are kept by the caller, `errors` ([{ field, code }]) mark the fields. Typing
 * writes into `values` without rendering again; an error goes as soon as its field is changed.
 */
export function createForm({ id, values, errors, errorText }) {
  const failed = (name) => errors.find((e) => e.field === name);
  const clearError = (name, root) => {
    if (!failed(name)) return;
    errors.splice(0, errors.length, ...errors.filter((e) => e.field !== name));
    root.querySelector(`#${id}-${name}-error`)?.remove();
    const control = root.querySelector(`#${id}-${name}`);
    control?.removeAttribute('aria-invalid');
    if (!errors.length) document.getElementById(`${id}-errors`)?.remove();
  };
  const message = (name) => {
    const error = failed(name);
    return error
      ? h('p', { class: 'fg-error', id: `${id}-${name}-error` }, errorText(error))
      : null;
  };
  return {
    /**
     * kind: 'text' | 'area' | 'date' | 'select' (with options as nodes).
     * hintOf(value): hint that follows the value while it is entered.
     */
    field(name, label, kind, { hint, hintOf, required, wide, options, onpick, ...attrs } = {}) {
      const control = `${id}-${name}`;
      const error = message(name);
      const describedBy = [hint && `${control}-hint`, error && `${control}-error`]
        .filter(Boolean)
        .join(' ');
      const common = {
        class: 'input',
        id: control,
        'data-fk': control,
        'aria-required': required ? 'true' : null,
        'aria-invalid': error ? 'true' : null,
        'aria-describedby': describedBy || null,
        ...attrs,
      };
      const write = (e) => {
        values[name] = e.target.value;
        clearError(name, box);
        if (hintOf) box.querySelector('.hint').textContent = hintOf(values[name]);
        onpick?.(values[name]);
      };
      const input =
        kind === 'area'
          ? h('textarea', { ...common, oninput: write }, values[name])
          : kind === 'select'
            ? h('select', { ...common, onchange: write }, options)
            : h('input', { ...common, type: kind, value: values[name], oninput: write });
      if (kind === 'select') input.value = values[name];
      const box = h(
        'div',
        { class: `field${wide ? ' fg-wide' : ''}` },
        h('label', { for: control, class: required ? 'req' : null }, label),
        input,
        error,
        hint
          ? h(
              'span',
              { class: 'hint', id: `${control}-hint`, 'aria-live': hintOf ? 'polite' : null },
              hint,
            )
          : null,
      );
      return box;
    },
    /** Choice cards: options [{ value, label, text, disabled }] */
    choice(name, label, options, onpick) {
      const error = message(name);
      return h(
        'div',
        { class: 'stack-s' },
        h(
          'div',
          {
            class: 'fg-choice',
            role: 'radiogroup',
            id: `${id}-${name}`,
            'aria-label': label,
            'aria-describedby': error ? `${id}-${name}-error` : null,
          },
          options.map((o) =>
            h(
              'label',
              {
                class: `flow-opt fg-opt${values[name] === o.value ? ' on' : ''}${o.disabled ? ' off' : ''}`,
              },
              h('input', {
                type: 'radio',
                name: `${id}-${name}`,
                value: o.value,
                'data-fk': `${id}-${name}-${o.value}`,
                checked: values[name] === o.value ? true : null,
                disabled: o.disabled ? true : null,
                onchange: () => {
                  values[name] = o.value;
                  errors.length = 0;
                  onpick(o.value);
                },
              }),
              h(
                'span',
                { class: 'stack-s' },
                h('b', {}, o.label),
                h('span', { class: 'muted' }, o.text),
              ),
            ),
          ),
        ),
        error,
      );
    },
    /** One message for all errors, read out at once; each field explains its own. */
    summary() {
      return errors.length
        ? h(
            'div',
            { class: 'callout bad', role: 'alert', id: `${id}-errors` },
            icon('warn', 14),
            h('span', {}, t('v2.freigabe.error.summary')),
          )
        : null;
    },
    focusError() {
      const target = errors[0] && document.getElementById(`${id}-${errors[0].field}`);
      (target?.querySelector('input:not([disabled])') || target)?.focus();
    },
  };
}

/** A folded list of earlier decisions: entries [{ head: [nodes], rows: [[label, value]] }]. */
export function history(title, entries, { key, state }) {
  if (!entries.length) return null;
  return h(
    'details',
    {
      class: 'disc',
      open: state[key] ? true : null,
      ontoggle: (e) => {
        state[key] = e.target.open;
      },
    },
    h('summary', { 'data-fk': key }, title, h('span', { class: 'count-b' }, String(entries.length))),
    h(
      'ol',
      { class: 'disc-b fg-history' },
      entries.map((e) =>
        h(
          'li',
          { class: 'subtle stack-s' },
          h('div', { class: 'row' }, e.head),
          factRows(e.rows),
        ),
      ),
    ),
  );
}
