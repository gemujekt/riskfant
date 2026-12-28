// Form of a decision on a residual risk: accept, further measure or restriction, for one risk or for
// several at once with a preview.
import { h } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { dialog, go, toast } from '../../shell/services.js';
import { nowContext, writeOversight } from '../../lib/oversight.js';
import { addMonths } from '../../../oversight/dates.js';
import {
  DECISION_MAX_MONTHS,
  decisionList,
  isDecided,
  recordDecision,
} from '../../../oversight/decisions.js';
import { DECISION_TYPES } from '../../../oversight/state.js';
import { findMeasure, furtherMeasures, takeOver } from './measures.js';
import {
  button,
  callout,
  createForm,
  day,
  decisionPill,
  factRows,
  riskPill,
  threatTitle,
} from './parts.js';
import { changedRatings, decisionErrors, decisionInput, isTyped } from './rules.js';
import { unproven } from './risks.js';

const lastDay = (today) => addMonths(today, DECISION_MAX_MONTHS);

const errorText = (today) => (error) =>
  error.field === 'validUntil'
    ? t(`v2.freigabe.error.${error.code === 'required' ? 'date' : error.code}`, {
        date: day(lastDay(today)),
      })
    : t(`v2.freigabe.error.${error.field}`);

export function decisionFormView(threat, items, view) {
  const { draft, facts, block, draw } = view;
  const { today } = facts;
  const decision = draft.decisions[threat.key];
  const { values, errors } = decision;
  const form = createForm({ id: 'fg-d', values, errors, errorText: errorText(today) });
  // Only risks that are still in the list can be decided together with this one.
  const others = items.filter((x) => x.threat.key !== threat.key);
  values.others = values.others.filter((key) => others.some((x) => x.threat.key === key));
  const chosen = others.filter((x) => values.others.includes(x.threat.key));
  const all = [threat, ...chosen.map((x) => x.threat)];
  const changed = changedRatings(decision, all, facts);

  const submit = () => {
    // Entries for an earlier rating are recorded for the new one only after a look at it.
    if (changed.length) {
      focusControl('fg-draft-keep');
      return;
    }
    errors.splice(0, errors.length, ...decisionErrors(values, nowContext()));
    if (errors.length) {
      draw();
      form.focusError();
      return;
    }
    if (chosen.length) preview(all, values, view);
    else record(all, values, view);
  };
  const cancel = () => {
    delete draft.decisions[threat.key];
    view.focusDetail();
  };
  const keep = () => {
    decision.ratings = {};
    draw();
    focusControl('fg-record');
  };

  const person = [
    form.field('decidedBy', t('v2.freigabe.field.decidedBy'), 'text', {
      required: true,
      maxlength: 200,
    }),
    form.field('role', t('v2.freigabe.field.role'), 'text', {
      hint: t('v2.freigabe.field.role.hint'),
      maxlength: 200,
    }),
  ];
  const until = (label, hint) =>
    form.field('validUntil', label, 'date', {
      required: true,
      hint,
      min: today,
      max: lastDay(today),
    });
  const fields = {
    accept: () => [
      person,
      until(t('v2.freigabe.field.validUntil'), t('v2.freigabe.field.validUntil.hint')),
      form.field('conditions', t('v2.freigabe.field.conditions'), 'text', {
        hint: t('v2.freigabe.field.conditions.hint'),
        maxlength: 4000,
      }),
      form.field('reason', t('v2.freigabe.field.reason'), 'area', {
        required: true,
        wide: true,
        maxlength: 4000,
      }),
    ],
    treat: () => [
      measureField(form, threat, values, view),
      person,
      form.field('owner', t('v2.freigabe.field.owner'), 'text', {
        hint: t('v2.freigabe.field.owner.hint'),
        maxlength: 200,
      }),
      until(t('v2.freigabe.field.dueDate'), t('v2.freigabe.field.dueDate.hint')),
    ],
    restrict: () => [
      form.field('limits', t('v2.freigabe.field.limits'), 'area', {
        required: true,
        wide: true,
        maxlength: 4000,
      }),
      person,
      until(t('v2.freigabe.field.dueDate'), t('v2.freigabe.field.dueDate.hint')),
    ],
  }[values.type];

  return h(
    'form',
    {
      class: 'stack',
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        submit();
      },
    },
    changed.length ? changedNote(changed, facts, keep, cancel) : null,
    form.choice(
      'type',
      t('v2.freigabe.decision.choose'),
      DECISION_TYPES.map((type) => ({
        value: type,
        label: t(`v2.freigabe.type.${type}`),
        text: t(`v2.freigabe.type.${type}.text`),
      })),
      draw,
    ),
    values.type === 'accept' && all.some((th) => unproven(th, view))
      ? callout('warn', h('span', {}, t('v2.freigabe.unproven')))
      : null,
    fields ? h('div', { class: 'fg-form' }, fields()) : null,
    fields && others.length ? severalBox(others, values, view) : null,
    form.summary(),
    h(
      'div',
      { class: 'row' },
      fields
        ? h(
            'button',
            { class: 'btn pri', type: 'submit', 'data-fk': 'fg-record' },
            chosen.length
              ? t('v2.freigabe.action.preview', { n: chosen.length + 1 })
              : t('v2.freigabe.action.record'),
          )
        : null,
      block.decisions[threat.key]
        ? button(t('v2.freigabe.action.cancel'), cancel, { fk: 'fg-cancel' })
        : null,
    ),
  );
}

const focusControl = (fk) => document.querySelector(`[data-fk="${fk}"]`)?.focus();

/** The rating changed since the entries were made: what changed, and whether they still apply. */
const changedNote = (changed, { modelId }, keep, discard) =>
  callout(
    'warn',
    h(
      'div',
      { class: 'stack-s', id: 'fg-draft-changed' },
      h('b', {}, t('v2.freigabe.draft.changed')),
      h(
        'ul',
        { class: 'plain-list' },
        changed.map(({ threat, from }) =>
          h(
            'li',
            {},
            from.modelId === modelId
              ? t('v2.freigabe.draft.score', {
                  name: threatTitle(threat),
                  from: from.score,
                  to: threat.residual.score,
                })
              : t('v2.freigabe.draft.model', { name: threatTitle(threat) }),
          ),
        ),
      ),
      h('span', {}, t('v2.freigabe.draft.check')),
    ),
    h(
      'div',
      { class: 'row' },
      button(t('v2.freigabe.draft.keep'), keep, {
        cls: 's',
        fk: 'fg-draft-keep',
        'aria-describedby': 'fg-draft-changed',
      }),
      button(t('v2.freigabe.draft.discard'), discard, { cls: 's', fk: 'fg-draft-discard' }),
    ),
  );

/** Choice of the measure by origin; one of the register brings its owner and due date along. */
function measureField(form, threat, values, { draw, facts }) {
  const { th } = threat.source;
  const groups = furtherMeasures(th);
  if (values.measure && !findMeasure(th, values.measure)) values.measure = '';
  if (!groups.length)
    return h(
      'div',
      { class: 'fg-wide callout neutral' },
      h('span', { class: 'grow' }, t('v2.freigabe.measures.none')),
      button(t('v2.freigabe.measures.openRegister'), () => go('massnahmen'), { cls: 's' }),
    );
  const chosen = findMeasure(th, values.measure);
  const select = form.field('measure', t('v2.freigabe.field.measure'), 'select', {
    required: true,
    wide: true,
    hint: t('v2.freigabe.field.measure.hint'),
    options: [
      h('option', { value: '' }, t('v2.freigabe.field.measure.choose')),
      groups.map((g) =>
        h(
          'optgroup',
          { label: g.label },
          g.options.map((o) => h('option', { value: o.value }, o.label)),
        ),
      ),
    ],
    onpick: (value) => {
      const measure = findMeasure(th, value)?.measure;
      if (measure?.owner?.name) values.owner = measure.owner.name;
      if (measure?.dueDate > facts.today && measure.dueDate <= lastDay(facts.today))
        values.validUntil = measure.dueDate;
      draw();
    },
  });
  // The closed list cuts a long title; it is shown in full once chosen.
  return [select, chosen ? h('p', { class: 'fg-wide fg-chosen' }, chosen.label) : null];
}

function severalBox(others, values, { ui, block, facts, draw }) {
  const open = others.filter((x) => !isDecided(x.status)).map((x) => x.threat.key);
  const allOpen = open.length > 0 && open.every((key) => values.others.includes(key));
  const set = (keys) => {
    values.others = keys;
    draw();
  };
  return h(
    'details',
    {
      class: 'disc',
      open: ui.open.several ? true : null,
      ontoggle: (e) => {
        ui.open.several = e.target.open;
      },
    },
    h(
      'summary',
      { 'data-fk': 'fg-several' },
      t('v2.freigabe.several.title'),
      values.others.length ? h('span', { class: 'count-b' }, String(values.others.length)) : null,
    ),
    h(
      'div',
      { class: 'disc-b stack' },
      h(
        'p',
        { class: 'muted' },
        t(values.type === 'treat' ? 'v2.freigabe.several.textTreat' : 'v2.freigabe.several.text'),
      ),
      h(
        'div',
        { class: 'fg-others', role: 'group', 'aria-label': t('v2.freigabe.several.title') },
        others.map(({ threat }) =>
          h(
            'label',
            { class: 'check' },
            h('input', {
              type: 'checkbox',
              'data-fk': `fg-also-${threat.key}`,
              checked: values.others.includes(threat.key) ? true : null,
              onchange: (e) =>
                set(
                  e.target.checked
                    ? [...values.others, threat.key]
                    : values.others.filter((key) => key !== threat.key),
                ),
            }),
            h(
              'span',
              { class: 'stack-s' },
              h('span', {}, threatTitle(threat)),
              h(
                'span',
                { class: 'row' },
                riskPill(threat.residual),
                decisionPill(block, threat, facts),
              ),
            ),
          ),
        ),
      ),
      open.length || values.others.length
        ? h(
            'div',
            { class: 'row' },
            open.length && !allOpen
              ? button(t('v2.freigabe.several.all'), () => set([...new Set([...values.others, ...open])]), {
                  cls: 's',
                  fk: 'fg-all',
                })
              : null,
            values.others.length
              ? button(t('v2.freigabe.several.nothing'), () => set([]), { cls: 's', fk: 'fg-nothing' })
              : null,
          )
        : null,
    ),
  );
}

// ── Preview for several risks ───────────────────────────────────────────────
function preview(threats, values, view) {
  const drafts = threats
    .slice(1)
    .filter((th) => isTyped(view.draft.decisions[th.key]?.values, view.draft.decisions[th.key]?.start));
  const { block, facts } = view;
  const chosen = values.type === 'treat' && findMeasure(threats[0].source.th, values.measure);
  const n = threats.length;
  dialog({
    title: t('v2.freigabe.preview.title'),
    sub: t('v2.freigabe.preview.sub'),
    wide: true,
    body: h(
      'div',
      { class: 'stack' },
      h('b', {}, t(`v2.freigabe.type.${values.type}`)),
      factRows([
        chosen ? [t('v2.freigabe.field.measure'), chosen.label] : null,
        [
          t('v2.freigabe.field.decidedBy'),
          [values.decidedBy.trim(), values.role.trim()].filter(Boolean).join(', '),
        ],
        chosen
          ? [t('v2.freigabe.field.owner'), values.owner.trim() || values.decidedBy.trim()]
          : null,
        [
          t(values.type === 'accept' ? 'v2.freigabe.field.validUntil' : 'v2.freigabe.field.dueDate'),
          day(values.validUntil),
        ],
        values.type === 'accept'
          ? [t('v2.freigabe.field.reason'), h('span', { class: 'fg-text' }, values.reason.trim())]
          : null,
        values.type === 'accept' ? [t('v2.freigabe.field.conditions'), values.conditions.trim()] : null,
        values.type === 'restrict'
          ? [t('v2.freigabe.field.limits'), h('span', { class: 'fg-text' }, values.limits.trim())]
          : null,
      ]),
      h(
        'div',
        { class: 'tbl-wrap' },
        h(
          'table',
          { class: 'tbl fg-tbl' },
          h(
            'thead',
            {},
            h(
              'tr',
              {},
              ['threat', 'residual', 'now'].map((c) =>
                h('th', { scope: 'col' }, t(`v2.freigabe.preview.col.${c}`)),
              ),
            ),
          ),
          h(
            'tbody',
            {},
            threats.map((threat) =>
              h(
                'tr',
                {},
                h('td', {}, threatTitle(threat)),
                h('td', {}, riskPill(threat.residual)),
                h('td', {}, decisionPill(block, threat, facts)),
              ),
            ),
          ),
        ),
      ),
      values.type === 'accept' && threats.some((th) => unproven(th, view))
        ? callout('warn', h('span', {}, t('v2.freigabe.unproven')))
        : null,
      threats.some((th) => block.decisions[th.key])
        ? h('p', { class: 'muted' }, t('v2.freigabe.preview.replaces'))
        : null,
      drafts.length
        ? callout(
            'warn',
            h('span', {}, t('v2.freigabe.preview.drafts', { threats: drafts.map((th) => `#${th.number}`).join(', ') })),
          )
        : null,
    ),
    initialFocus: (dlg) => dlg.querySelector('.dlg-f .btn.pri'),
    actions: [
      { label: t('v2.shell.common.back') },
      {
        label: t('v2.freigabe.preview.record', { n }),
        primary: true,
        run: () => record(threats, values, view),
      },
    ],
  });
}

// ── Recording ───────────────────────────────────────────────────────────────
function record(threats, values, view) {
  const { ui, draft, focusDetail } = view;
  if (!view.isOpen()) {
    toast(t('v2.freigabe.toast.notStored'), { kind: 'error' });
    return;
  }
  const context = nowContext();
  const input = decisionInput(values);
  const measure =
    values.type === 'treat'
      ? takeOver(threats[0].source.th, values.measure, {
          owner: values.owner.trim() || values.decidedBy.trim(),
          dueDate: values.validUntil,
          numbers: threats.map((th) => th.number),
        })
      : null;
  if (measure) input.measureId = measure.id;
  // The control ID of a measure belongs to the threat it was chosen for.
  const { mitigationId: _mitigation, ...shared } = input;
  const first = threats[0].source.th.custom ? shared : input;
  for (const { key } of threats) delete draft.decisions[key];
  ui.open.several = false;
  let next = null;
  const undoDecisions = writeOversight((block) => {
    const after = threats.reduce(
      (b, threat, i) => recordDecision(b, threat, i ? shared : first, context),
      block,
    );
    next = decisionList(after, view.facts).find((x) => !isDecided(x.status)) || null;
    return after;
  });
  // The measure goes only when the decision that needed it went as well.
  const undo = () => {
    if (!undoDecisions()) return false;
    if (!measure || measure.undo()) return true;
    // The measure was worked on since: only the decision is taken back.
    toast(t('v2.freigabe.toast.measureKept'), { kind: 'warning' });
    return { ok: false };
  };
  if (next) ui.sel = next.threat.key;
  toast(
    threats.length > 1
      ? t('v2.freigabe.toast.recordedMany', { n: threats.length })
      : t(next ? 'v2.freigabe.toast.recordedNext' : 'v2.freigabe.toast.recorded'),
    { saved: true, kind: 'success', undo },
  );
  focusDetail();
}
