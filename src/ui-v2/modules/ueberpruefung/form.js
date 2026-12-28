// Reporting a change: kind, details, preview of the affected points and the start of the review.
import { h, icon } from '../../lib/dom.js';
import { t } from '../../lib/rkf.js';
import { moduleName } from '../../lib/module-names.js';
import { afterPress } from '../../lib/focus.js';
import { nowContext, oversight, revertOversight, writeOversight } from '../../lib/oversight.js';
import { recordStep } from '../../lib/undo.js';
import { toast } from '../../shell/services.js';
import { isCalendarDate } from '../../../oversight/dates.js';
import { reviewRunning } from '../../../oversight/review.js';
import { OVERSIGHT_KEY, REVIEW_KINDS } from '../../../oversight/state.js';
import {
  REVIEW_AXIS,
  beginReview,
  catalogueState,
  itemKey,
  needsOption,
  profileHolds,
  reviewOptions,
} from '../../../oversight/review-rules.js';
import * as M from '../risiko/model.js';
import { markRequired } from '../risiko/ui.js';
import {
  PROFILE_PARTS,
  addToProfile,
  catalogueFacts,
  factOf,
  optionName,
  preview,
  threatName,
  versionText,
  withNames,
} from './context.js';
import { choiceOf, newForm } from './drafts.js';
import { SECTIONS, group, itemName, row } from './rows.js';

const KIND_ICON = {
  model: 'layers',
  tool: 'link',
  data: 'db',
  architecture: 'grid',
  users: 'user',
  purpose: 'flag',
  incident: 'warn',
  catalogue: 'doc',
  regular: 'clock',
};
const LISTED = 8;
const MODULE = { euAiAct: 'euAiAct', gdpr: 'dsgvo' };

function kindPicker(form, draw, kinds) {
  return h(
    'div',
    { class: 'ue-kinds', role: 'radiogroup', 'aria-label': t('v2.ueberpruefung.kinds') },
    kinds.map((kind) =>
      h(
        'label',
        { class: 'ue-kind' },
        h('input', {
          type: 'radio',
          class: 'sr-only',
          name: 'ue-kind',
          value: kind,
          checked: form.kind === kind,
          'aria-labelledby': `ue-k-${kind}`,
          'aria-describedby': `ue-k-${kind}-t`,
          'data-fk': `ue-kind:${kind}`,
          onchange: () => {
            form.asked = true;
            form.kind = kind;
            form.option = '';
            draw();
          },
        }),
        h(
          'span',
          { class: 'ue-tile' },
          icon(KIND_ICON[kind], 18),
          h(
            'span',
            { class: 'stack-s' },
            h('b', { id: `ue-k-${kind}` }, t(`v2.ueberpruefung.kind.${kind}`)),
            h(
              'span',
              { class: 'muted', id: `ue-k-${kind}-t` },
              t(`v2.ueberpruefung.kind.${kind}.text`),
            ),
          ),
        ),
      ),
    ),
  );
}

function optionSelect(form, draw) {
  const option = (value, label) =>
    h('option', { value, selected: form.option === value ? true : null }, label);
  const part = (label, options) => (options.length ? h('optgroup', { label }, options) : null);
  let groups;
  if (form.kind === 'incident') {
    const threats = M.allThreats().sort((a, b) => a.number - b.number);
    const list = (relevant) =>
      threats
        .filter((th) => (factOf(th.key)?.relevant === true) === relevant)
        .map((th) => option(th.key, threatName(th.key)));
    groups = [
      part(t('v2.ueberpruefung.option.relevant'), list(true)),
      part(t('v2.ueberpruefung.option.other'), list(false)),
    ];
  } else {
    const all = reviewOptions(form.kind, M.systemProfile());
    const list = (inProfile) =>
      all
        .filter((o) => o.inProfile === inProfile)
        .map((o) => option(o.id, optionName(form.kind, o.id)));
    groups = [
      part(t('v2.ueberpruefung.option.new'), list(false)),
      part(t('v2.ueberpruefung.option.known'), list(true)),
    ];
  }
  return h(
    'div',
    { class: 'field' },
    h('label', { class: 'req', for: 'ue-option' }, t(`v2.ueberpruefung.option.${form.kind}`)),
    h(
      'select',
      {
        class: 'input',
        id: 'ue-option',
        'data-fk': 'ue-option',
        onchange: (e) => {
          form.option = e.target.value;
          draw();
        },
      },
      option('', t('v2.ueberpruefung.option.choose')),
      groups,
    ),
    form.option ? null : h('span', { class: 'hint' }, t('v2.ueberpruefung.option.missing')),
  );
}

function noteField(form) {
  return h(
    'div',
    { class: 'field' },
    form.kind === 'regular'
      ? h('label', { for: 'ue-note' }, t('v2.ueberpruefung.note.regular'))
      : h('label', { class: 'req', for: 'ue-note' }, t('v2.ueberpruefung.note.label')),
    h(
      'textarea',
      {
        class: 'input',
        id: 'ue-note',
        rows: 2,
        maxlength: 2000,
        'data-fk': 'ue-note',
        oninput: (e) => {
          form.note = e.target.value;
        },
      },
      form.note,
    ),
    form.kind === 'regular' ? null : h('span', { class: 'hint' }, t('v2.ueberpruefung.note.hint')),
  );
}

/** Day of the change: a check between the change and its report still counts. */
function dateField(form, draw) {
  const { today } = nowContext();
  return h(
    'div',
    { class: 'field' },
    h('label', { class: 'req', for: 'ue-date' }, t('v2.ueberpruefung.date.label')),
    h('input', {
      class: 'input',
      id: 'ue-date',
      type: 'date',
      max: today,
      value: form.changedAt || today,
      'aria-required': 'true',
      'data-fk': 'ue-date',
      oninput: (e) => {
        form.changedAt = e.target.value;
      },
      // The preview leaves out evidence from after the change.
      onchange: () => afterPress(draw),
    }),
  );
}

/** Whether the reported option belongs to the system profile, and the offer to add it. */
function profileLine(form, ctx) {
  if (!REVIEW_AXIS[form.kind] || !form.option) return null;
  const option = optionName(form.kind, form.option);
  const profile = M.systemProfile();
  if (profileHolds(form.kind, form.option, profile))
    return h('p', { class: 'muted' }, t('v2.ueberpruefung.profile.known', { option }));
  return [
    M.SP.hasProfileSelection(profile)
      ? null
      : h(
          'div',
          { class: 'callout neutral ue-callout' },
          icon('info', 15),
          h('span', { class: 'grow' }, t('v2.ueberpruefung.profile.empty', { option })),
          h(
            'button',
            { class: 'btn s', type: 'button', onclick: () => ctx.go('system') },
            t('v2.ueberpruefung.profile.open'),
          ),
        ),
    h(
      'label',
      { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: form.toProfile,
        'data-fk': 'ue-profile',
        onchange: (e) => {
          form.toProfile = e.target.checked;
        },
      }),
      h(
        'span',
        { class: 'stack-s' },
        h('span', {}, t('v2.ueberpruefung.profile.add', { option })),
        h('small', { class: 'muted' }, t('v2.ueberpruefung.profile.addText')),
      ),
    ),
  ];
}

function cataloguePanel() {
  const c = catalogueFacts();
  const state = catalogueState(c);
  const versions = { recorded: versionText(c.recorded), current: versionText(c.current) };
  const traces = c.merged.length + c.measures.length + c.changed.length;
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'ue-cat-h' },
    h('h2', { id: 'ue-cat-h' }, t('v2.ueberpruefung.catalogue.title')),
    h('p', {}, t(`v2.ueberpruefung.catalogue.${state}`, versions)),
    traces ? null : h('p', {}, t('v2.ueberpruefung.catalogue.noTrace')),
    state === 'own' ? null : h('p', { class: 'muted' }, t('v2.ueberpruefung.catalogue.limits')),
  );
}

/** Points that are open anyway: named, with the way there, but not part of the review. */
function openNotes(open, ctx) {
  const names = open.threats.map(threatName);
  const more = names.length - LISTED;
  const note = (text, action, route) =>
    h(
      'div',
      { class: 'callout neutral ue-callout' },
      icon('info', 15),
      h('span', { class: 'grow' }, text),
      h('button', { class: 'btn s', type: 'button', onclick: () => ctx.go(route) }, action),
    );
  return [
    names.length
      ? note(
          more > 0
            ? t('v2.ueberpruefung.open.threatsMore', {
                threats: names.slice(0, LISTED).join(', '),
                n: more,
              })
            : t('v2.ueberpruefung.open.threats', { threats: names.join(', ') }),
          t('v2.ueberpruefung.open.action'),
          'risiko/bedrohungen',
        )
      : null,
    open.modules.map((id) => {
      const module = moduleName(MODULE[id]);
      return note(
        t('v2.ueberpruefung.open.module', { module }),
        t('v2.ueberpruefung.run.openItem', { name: module }),
        id === 'gdpr' ? 'dsgvo/bewertung' : 'kivo/einstufung',
      );
    }),
  ];
}

/** Threats the rules do not cover: own ones and those of an own catalogue. */
function ownThreats(keys, choice, draw) {
  if (!keys.length) return null;
  const list = h(
    'ul',
    { class: 'ue-own' },
    keys.map((key) =>
      h(
        'li',
        {},
        h(
          'label',
          { class: 'check' },
          h('input', {
            type: 'checkbox',
            checked: choice.added.includes(key),
            'data-fk': `ue-add:${key}`,
            onchange: (e) => {
              choice.added = e.target.checked
                ? [...choice.added, key]
                : choice.added.filter((x) => x !== key);
              draw();
            },
          }),
          h('span', {}, threatName(key)),
        ),
      ),
    ),
  );
  return h(
    'section',
    { class: 'stack-s', 'aria-labelledby': 'ue-own-h' },
    h('h3', { id: 'ue-own-h' }, t('v2.ueberpruefung.own.title')),
    h('p', { class: 'muted' }, t('v2.ueberpruefung.own.text')),
    list,
  );
}

function previewRow(form, item, draw) {
  const choice = choiceOf(form);
  const key = itemKey(item);
  const out = Object.hasOwn(choice.out, key);
  const id = `ue-out-${key.replace(/[^\w-]/g, '-')}`;
  const head = h(
    'label',
    { class: 'check' },
    h('input', {
      type: 'checkbox',
      checked: !out,
      'data-fk': `ue-in:${key}`,
      onchange: (e) => {
        if (e.target.checked) delete choice.out[key];
        // Several points often stay out for the same reason: the last one is the proposal.
        else choice.out[key] = choice.reason;
        draw();
        const field = document.getElementById(id);
        field?.focus();
        field?.select();
      },
    }),
    h('b', {}, itemName(item)),
  );
  const more = out
    ? h(
        'div',
        { class: 'field ue-out' },
        h('label', { class: 'req', for: id }, t('v2.ueberpruefung.preview.exclude')),
        h('input', {
          class: 'input',
          type: 'text',
          id,
          maxlength: 200,
          value: choice.out[key],
          'data-fk': `ue-why:${key}`,
          'data-ue-reason': '',
          oninput: (e) => {
            choice.out[key] = e.target.value;
            choice.reason = e.target.value;
          },
        }),
      )
    : null;
  return row(form, item, { head, more, attrs: { class: `ue-item${out ? ' out' : ''}` } });
}

function start(root, form, items, finish) {
  const note = root.querySelector('#ue-note');
  const choice = choiceOf(form);
  const missing = [];
  if (note && form.kind !== 'regular' && !form.note.trim()) missing.push([note, t('v2.ueberpruefung.note.required')]);
  const date = root.querySelector('#ue-date');
  if (date && !(isCalendarDate(date.value) && date.value <= nowContext().today))
    missing.push([date, t('v2.ueberpruefung.date.required')]);
  for (const field of root.querySelectorAll('[data-ue-reason]'))
    if (!field.value.trim()) missing.push([field, t('v2.ueberpruefung.preview.excludeRequired')]);
  if (missing.length) {
    for (const [field, message] of missing.reverse()) markRequired(field, message);
    missing.at(-1)[0].focus();
    return;
  }
  const { kind, option } = form;
  const known = new Set(items.map(itemKey));
  const excluded = Object.fromEntries(Object.entries(choice.out).filter(([key]) => known.has(key)));
  const further = reviewRunning(oversight());
  // The report and the profile detail that comes from it belong together: they go back together or stay.
  const done = recordStep({ ...PROFILE_PARTS, [OVERSIGHT_KEY]: revertOversight }, { whole: true });
  const recorded = writeOversight((block) =>
    beginReview(
      block,
      {
        kind,
        option: kind === 'catalogue' ? catalogueFacts().recorded : option,
        note: form.note,
        changedAt: date?.value || '',
        items: withNames(items),
        excluded,
      },
      nowContext(),
    ),
  );
  if (!recorded) return;
  if (form.toProfile && !profileHolds(kind, option, M.systemProfile())) addToProfile(kind, option);
  const undo = done();
  finish(newForm());
  toast(t(`v2.ueberpruefung.toast.${further ? 'added' : 'started'}`), {
    saved: true,
    kind: 'success',
    undo: () => {
      const back = undo();
      if (back) finish(form);
      return back;
    },
  });
}

/**
 * Kind, details and preview. `finish(form)` replaces the draft and draws the page again. `further`: a
 * change reported while a review is running; its points join that review.
 */
export function changeForm(root, form, ctx, draw, finish, { further = false } = {}) {
  const kinds = further ? REVIEW_KINDS.filter((kind) => kind !== 'regular') : REVIEW_KINDS;
  const parts = [kindPicker(form, draw, kinds)];
  if (!form.kind) return parts;
  if (form.kind === 'catalogue') parts.push(cataloguePanel());
  else
    parts.push(
      h(
        'section',
        { class: 'panel pad stack', 'aria-labelledby': 'ue-change-h' },
        h(
          'h2',
          { id: 'ue-change-h' },
          t(form.kind === 'regular' ? 'v2.ueberpruefung.kind.regular' : 'v2.ueberpruefung.change.title'),
        ),
        h(
          'div',
          { class: `ue-fields${needsOption(form.kind) ? ' two' : ''}` },
          needsOption(form.kind) ? optionSelect(form, draw) : null,
          noteField(form),
          form.kind === 'regular' ? null : dateField(form, draw),
        ),
        profileLine(form, ctx),
      ),
    );
  const choice = choiceOf(form);
  const found = preview({ ...form, ...choice });
  if (!found.ready) return parts;
  const { items, open, unassigned } = found;
  // Without a point there is nothing to start, but own threats can still be added.
  const listed = items.filter((item) => item.reason !== 'manual');
  if (!items.length && !unassigned.length && form.kind === 'catalogue') return parts;
  parts.push(
    h(
      'section',
      { class: 'panel pad stack-l', 'aria-labelledby': 'ue-preview-h' },
      h(
        'div',
        { class: 'spread ue-head' },
        h(
          'div',
          { class: 'stack-s' },
          h('h2', { id: 'ue-preview-h' }, t('v2.ueberpruefung.preview.title')),
          h(
            'p',
            { class: 'muted' },
            t(
              `v2.ueberpruefung.preview.${listed.length ? 'text' : form.kind === 'regular' ? 'noneRegular' : 'none'}`,
            ),
          ),
        ),
        items.length || form.kind === 'regular'
          ? h(
              'button',
              {
                class: 'btn pri',
                type: 'button',
                'data-fk': 'ue-start',
                onclick: () => start(root, form, items, finish),
              },
              t(`v2.ueberpruefung.preview.${further ? 'add' : 'start'}`),
            )
          : null,
      ),
      openNotes(open, ctx),
      SECTIONS.map((type) =>
        group(
          type,
          form.kind,
          listed.filter((item) => item.type === type).map((item) => previewRow(form, item, draw)),
        ),
      ),
      ownThreats(unassigned, choice, draw),
    ),
  );
  return parts;
}
