// Collective adoption of open proposals. The decision stays with a person: proposals are selected
// (nothing is selected at the start), the justifications of the selection are shown in full, and the
// adoption needs a confirmation that stands at the end of that review. Proposals that would replace an
// existing assessment are only selected one by one or after an explicit switch, are listed apart and
// need a confirmation of their own. The caller writes everything in one step with one undo.
import { h, icon, fill } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { dialog } from '../../shell/services.js';
import { t } from '../../lib/rkf.js';
import * as M from '../risiko/model.js';
import { blockOf, openKeys, pendingOf, missingProposalValues, needFor } from './doc.js';
import { restsOnAssumptionsOnly } from './file.js';
import { threatLabel, proposalBody, currentSummary } from './proposal-parts.js';

// Proposals drawn per step of the review; between two steps the page handles input.
const REVIEW_PORTION = 6;
const KINDS = Object.freeze(['any', 'notRelevant', 'relevant']);
const CONFIDENCES = Object.freeze(['any', 'high', 'mediumUp']);
const CONF_MATCH = {
  any: () => true,
  high: (c) => c === 'high',
  mediumUp: (c) => c === 'high' || c === 'medium',
};

/** The open proposals as rows for selection and review. */
export function batchRows(doc = store.doc) {
  const block = blockOf(doc);
  return openKeys(doc)
    .sort((a, b) => Number(a) - Number(b))
    .map((key) => {
      const pending = pendingOf(block.items[key]);
      const p = pending.proposal;
      return {
        key,
        th: M.threatByKey(key),
        proposal: p,
        replaces: M.entryOf(key).relevant != null,
        need: needFor(block, pending.from),
        incomplete: missingProposalValues(p, needFor(block, pending.from)).length > 0,
        assumptionsOnly: restsOnAssumptionsOnly(p),
      };
    })
    .filter((r) => r.th);
}

/** Rows a preselection ticks: by kind and confidence; replacing rows only when asked for. */
export const preselect = (rows, { kind, confidence, withReplacing }) =>
  rows
    .filter(
      (r) =>
        (kind === 'any' || (kind === 'relevant') === r.proposal.relevant) &&
        CONF_MATCH[confidence](r.proposal.confidence) &&
        (withReplacing || !r.replaces),
    )
    .map((r) => r.key);

export function batchAdoptDialog({ adoptMany }) {
  const rows = batchRows();
  const s = {
    step: 'select',
    chosen: new Set(),
    kind: 'notRelevant',
    confidence: 'any',
    withReplacing: false,
    reviewed: false,
    replaceOk: false,
    drawRun: 0,
  };
  const root = h('div', { class: 'stack ai-batch', 'data-ai': 'batch' });
  let dlg = null;
  const chosenRows = () => rows.filter((r) => s.chosen.has(r.key));
  const replacing = () => chosenRows().filter((r) => r.replaces);

  const flags = (r) => [
    h(
      'span',
      { class: 'chip' },
      t(r.proposal.relevant ? 'v2.ai.batch.relevant' : 'v2.ai.batch.notRelevant'),
    ),
    h(
      'span',
      { class: 'chip' },
      `${t('v2.ai.batch.confidence')}: ${t(`v2.ai.detail.conf.${r.proposal.confidence}`)}`,
    ),
    r.replaces ? h('span', { class: 'chip ai-chip' }, t('v2.ai.batch.replaces')) : null,
    r.incomplete ? h('span', { class: 'chip' }, t('v2.ai.batch.incomplete')) : null,
    r.assumptionsOnly
      ? h('span', { class: 'chip ai-assumption' }, t('v2.ai.batch.assumptionsOnly'))
      : null,
  ];

  const select = (id, label, value, options, key) =>
    h(
      'label',
      { class: 'field ai-batch-field' },
      h('span', { class: 'label' }, label),
      h(
        'select',
        {
          class: 'input s',
          'data-ai': id,
          onchange: (e) => {
            s[key] = e.target.value;
          },
        },
        options.map((o) =>
          h(
            'option',
            { value: o, selected: value === o ? true : null },
            t(`v2.ai.batch.${id}.${o}`),
          ),
        ),
      ),
    );

  function selectStep() {
    return [
      h('p', { class: 'muted' }, t('v2.ai.batch.selectHint')),
      h(
        'div',
        { class: 'ai-batch-pre' },
        select('kind', t('v2.ai.batch.kindLabel'), s.kind, KINDS, 'kind'),
        select('conf', t('v2.ai.batch.confLabel'), s.confidence, CONFIDENCES, 'confidence'),
        h(
          'label',
          { class: 'row ai-check' },
          h('input', {
            type: 'checkbox',
            'data-ai': 'batch-with-replacing',
            checked: s.withReplacing ? true : null,
            onchange: (e) => {
              s.withReplacing = e.target.checked;
            },
          }),
          h('span', {}, t('v2.ai.batch.withReplacing')),
        ),
        h(
          'div',
          { class: 'row' },
          h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              'data-ai': 'batch-preselect',
              onclick: () => {
                for (const key of preselect(rows, s)) s.chosen.add(key);
                draw();
              },
            },
            t('v2.ai.batch.preselect'),
          ),
          h(
            'button',
            {
              class: 'btn ghost s',
              type: 'button',
              'data-ai': 'batch-clear',
              onclick: () => {
                s.chosen.clear();
                draw();
              },
            },
            t('v2.ai.batch.clear'),
          ),
        ),
      ),
      h(
        'ul',
        { class: 'ai-list ai-batch-list', 'data-ai': 'batch-list' },
        rows.map((r) =>
          h(
            'li',
            {},
            h(
              'label',
              { class: 'ai-batch-row' },
              h('input', {
                type: 'checkbox',
                'data-ai': 'batch-item',
                'data-key': r.key,
                checked: s.chosen.has(r.key) ? true : null,
                onchange: (e) => {
                  if (e.target.checked) s.chosen.add(r.key);
                  else s.chosen.delete(r.key);
                  sync();
                },
              }),
              h('span', { class: 'ai-row-name' }, threatLabel(r.th, r.proposal.threatId)),
              h('span', { class: 'ai-row-chips' }, flags(r)),
            ),
          ),
        ),
      ),
    ];
  }

  const reviewItem = (r) =>
    h(
      'article',
      { class: 'ai-batch-item', 'data-ai': 'batch-review-item', 'data-key': r.key },
      h('h5', { class: 'ai-batch-name' }, threatLabel(r.th, r.proposal.threatId)),
      r.replaces
        ? h(
            'div',
            { class: 'callout warn' },
            icon('warn', 14),
            h(
              'div',
              { class: 'stack-s grow' },
              h('span', {}, t('v2.ai.batch.replacesHint')),
              currentSummary(M.entryOf(r.key)),
            ),
          )
        : null,
      proposalBody(r.th, r.proposal, r.need),
    );

  function reviewStep() {
    const chosen = chosenRows();
    const repl = chosen.filter((r) => r.replaces);
    const fresh = chosen.filter((r) => !r.replaces);
    const check = (id, key, label) =>
      h(
        'label',
        { class: 'row ai-check ai-batch-confirm' },
        h('input', {
          type: 'checkbox',
          'data-ai': id,
          checked: s[key] ? true : null,
          onchange: (e) => {
            s[key] = e.target.checked;
            sync();
          },
        }),
        h('span', {}, label),
      );
    // Many long proposals are drawn in portions, so the page stays responsive. The confirmations come
    // last: they can only be given once every proposal is there to be read.
    const parts = [
      ...(repl.length
        ? [
            () => h('h4', {}, t('v2.ai.batch.groupReplacing')),
            ...repl.map((r) => () => reviewItem(r)),
          ]
        : []),
      ...(fresh.length
        ? [() => h('h4', {}, t('v2.ai.batch.groupNew')), ...fresh.map((r) => () => reviewItem(r))]
        : []),
      () =>
        h(
          'div',
          { class: 'stack-s ai-batch-end' },
          check('batch-reviewed', 'reviewed', t('v2.ai.batch.confirm')),
          repl.length
            ? check(
                'batch-replace-ok',
                'replaceOk',
                t('v2.ai.batch.confirmReplace', { n: repl.length }),
              )
            : null,
        ),
    ];
    const host = h('div', { class: 'ai-batch-review', 'data-ai': 'batch-review', tabindex: '0' });
    const run = (s.drawRun += 1);
    let next = 0;
    const portion = (later) => {
      // Ends when the step was drawn again or the dialog is gone.
      if (run !== s.drawRun || (later && !host.isConnected)) return;
      const until = Math.min(parts.length, next + REVIEW_PORTION);
      for (; next < until; next += 1) host.append(parts[next]());
      if (next < parts.length) setTimeout(() => portion(true), 0);
    };
    portion();
    return [h('p', { class: 'muted' }, t('v2.ai.batch.reviewHint')), host];
  }

  /** Counter and buttons follow the selection without redrawing the lists. */
  function sync() {
    const count = root.querySelector('[data-ai=batch-count]');
    if (count) count.textContent = t('v2.ai.batch.count', { n: s.chosen.size });
    const [back, primary] = dlg ? dlg.el.querySelectorAll('.dlg-f .btn:not(:first-child)') : [];
    if (!primary) return;
    back.hidden = s.step !== 'review';
    primary.textContent = t(s.step === 'select' ? 'v2.ai.batch.toReview' : 'v2.ai.batch.adopt');
    primary.disabled =
      s.step === 'select'
        ? s.chosen.size === 0
        : !s.reviewed || (replacing().length > 0 && !s.replaceOk);
  }

  function draw() {
    // A drawing that is still being built in portions ends here.
    s.drawRun += 1;
    fill(
      root,
      h(
        'div',
        { class: 'row ai-batch-h' },
        h('h4', { class: 'grow' }, t(`v2.ai.batch.step.${s.step}`)),
        h('span', { class: 'ai-count', 'data-ai': 'batch-count' }, ''),
      ),
      s.step === 'select' ? selectStep() : reviewStep(),
    );
    sync();
  }

  draw();
  dlg = dialog({
    title: t('v2.ai.batch.title'),
    sub: t('v2.ai.batch.sub'),
    body: root,
    wide: true,
    actions: [
      { label: t('v2.shell.common.cancel') },
      {
        label: t('v2.ai.batch.back'),
        close: false,
        run: () => {
          s.step = 'select';
          s.reviewed = false;
          s.replaceOk = false;
          draw();
          return false;
        },
      },
      {
        label: t('v2.ai.batch.toReview'),
        primary: true,
        disabled: true,
        close: false,
        run: ({ close }) => {
          if (s.step === 'select') {
            if (!s.chosen.size) return false;
            s.step = 'review';
            s.reviewed = false;
            s.replaceOk = false;
            draw();
            return false;
          }
          if (!s.reviewed || (replacing().length > 0 && !s.replaceOk)) return false;
          close();
          adoptMany(chosenRows().map((r) => r.key));
          return false;
        },
      },
    ],
  });
  sync();
  return dlg;
}
