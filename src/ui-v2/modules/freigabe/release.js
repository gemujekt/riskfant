// Release of the system: conditions with the way to each open point, the decision, the release note.
import { fmtDate, h, icon } from '../../lib/dom.js';
import { lang } from '../../lib/lang.js';
import { isRecordedThreat } from '../../lib/recorded-threat.js';
import { registry } from '../../lib/registry.js';
import { store } from '../../lib/store.js';
import { t } from '../../lib/rkf.js';
import { docExportIdentity } from '../../lib/export-identity.js';
import { nowContext, oversight, facts as currentFacts, writeOversight } from '../../lib/oversight.js';
import { dialog, go, toast } from '../../shell/services.js';
import { getBuildInfo } from '../../../core/build-info.js';
import { contentVersionText } from '../../../export/provenance-labels.js';
import { buildFilename, downloadBlob } from '../../../export/utils.js';
import { decisionProgress } from '../../../oversight/decisions.js';
import { evidenceStatus, unsupportedReductions } from '../../../oversight/evidence.js';
import { releaseState } from '../../../oversight/next-step.js';
import {
  changedAreas,
  checkRelease,
  proposeNextReview,
  conditionsMet,
  firstEnd,
  recordRelease,
  releaseChecks,
  releaseScope,
  releaseStatus,
  supportingMeasures,
} from '../../../oversight/release.js';
import { RELEASE_TYPES } from '../../../oversight/state.js';
import * as M from '../risiko/model.js';
import { NO_RELEASE } from './drafts.js';
import { conditionState, noteHtml, noteModel, noteText } from './note.js';
import { button, callout, createForm, day, factRows, history, pill } from './parts.js';
import { threatName } from './risks.js';

const TONE = {
  released: 'ok',
  conditional: 'ok',
  refused: 'bad',
  changed: 'warn',
  due: 'warn',
  barred: 'bad',
};
const MODULE_ROUTE = {
  system: 'system',
  euAiAct: 'kivo/einstufung',
  gdpr: 'dsgvo/bericht',
  gdprFindings: 'dsgvo/bericht',
};
/** State of a legal check in the words of the navigation ("Nicht abgeschlossen"). */
const moduleText = (id) =>
  registry.views.get(MODULE_ROUTE[id])?.nav?.status?.({ store })?.text || '';

/** The tab "Release". */
export function releasePanel(view) {
  const { draft, block } = view;
  return h(
    'div',
    { class: 'fg-release' },
    block.release && !draft.again ? noteCard(view) : releaseForm(view),
    conditions(view),
  );
}

// ── Conditions ──────────────────────────────────────────────────────────────
/** Where an open condition is met: the first point it concerns. */
function wayTo(check, { block, facts }) {
  const threats = facts.threats;
  switch (check.id) {
    case 'threats': {
      const undecided = threats.some((th) => th.relevant == null);
      const inherent = threats.some((th) => th.relevant && th.inherent.status !== 'assessed');
      return () => {
        // The threat list opens with exactly the threats that are still open.
        store.ui('risiko.wb', {}).queue = undecided
          ? 'missing'
          : inherent
            ? 'inherentOpen'
            : 'residualOpen';
        go('risiko/bedrohungen');
      };
    }
    case 'decisions':
      return () => go(`freigabe?t=${decisionProgress(block, facts).open[0].threat.number}`);
    case 'reductions':
      return () => go(`risiko/bedrohungen?t=${unsupportedReductions(block, facts)[0].number}`);
    case 'evidence': {
      const m = supportingMeasures(facts).find(
        (x) => !['inactive', 'pending', 'effective'].includes(evidenceStatus(block, x, facts)),
      );
      return () => go(`massnahmen?m=${m.id}`);
    }
    case 'basis': {
      const th = threats.find((x) => x.basis && x.basis !== 'implemented' && x.residual.score < x.inherent.score);
      return () => go(th ? `risiko/bedrohungen?t=${th.number}` : 'massnahmen');
    }
    case 'review':
      return () => go('ueberpruefung');
    default:
      return () => go(check.detail === 'duties' ? 'kivo/pflichten' : MODULE_ROUTE[check.id]);
  }
}
const wayLabel = (check) =>
  t(`v2.freigabe.way.${check.detail === 'duties' ? 'euAiActDuties' : check.id}`);

function conditions(view) {
  // Without a measure in place at a high residual risk there is nothing to prove, so the point is left out.
  const checks = releaseChecks(view.block, view.facts).filter(
    (c) => c.id !== 'evidence' || c.total,
  );
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'fg-checks-h' },
    h('h2', { id: 'fg-checks-h' }, t('v2.freigabe.checks.title')),
    h(
      'ul',
      { class: 'fg-checks' },
      checks.map((check) =>
        h(
          'li',
          { 'data-check': check.id, 'data-ok': String(check.ok) },
          h(
            'span',
            { class: `sti ${check.ok ? 'done' : 'attn'}`, 'aria-hidden': 'true' },
            check.ok ? icon('check', 11) : null,
          ),
          h(
            'span',
            { class: 'stack-s' },
            h('span', {}, t(`v2.freigabe.check.${check.id}`)),
            check.ok
              ? h('span', { class: 'sr-only' }, t('v2.freigabe.check.met'))
              : h(
                  'span',
                  { class: 'row' },
                  pill(check.required ? 'warn' : 'neutral', conditionState(check, { t, moduleText })),
                  button(wayLabel(check), wayTo(check, view), {
                    cls: 's',
                    fk: `fg-way-${check.id}`,
                  }),
                ),
          ),
        ),
      ),
    ),
  );
}

// ── Form ────────────────────────────────────────────────────────────────────
const errorText = (values) => (error) =>
  error.field === 'nextReview'
    ? t(`v2.freigabe.error.${error.code === 'required' ? 'date' : error.code}`)
    : t(
        `v2.freigabe.error.${
          error.field === 'conditions' && values.type === 'refused' ? 'refusal' : error.field
        }`,
      );
/** Hint at the review date; a date after the first end is possible, but the release falls due earlier. */
const reviewHint = (date, end) =>
  !end
    ? t('v2.freigabe.field.nextReview.hint')
    : t(`v2.freigabe.field.nextReview.${end.type}.${date > end.date ? 'later' : 'end'}`, {
        date: day(end.date),
      });

function releaseForm(view) {
  const { draft, facts, block, draw } = view;
  const scope = releaseScope(releaseChecks(block, facts));
  const end = firstEnd(block, facts, { type: draft.release?.type || 'released' });
  const previous = block.release;
  const values = (draft.release ||= {
    type: '',
    decidedBy: previous?.decidedBy || '',
    role: previous?.role || '',
    // Conditions and the reason of a refusal are two texts; neither turns into the other.
    conditions: previous?.type === 'conditional' ? previous.conditions : '',
    nextReview: '',
  });
  values.nextReview ||= proposeNextReview(block, facts);
  draft.releaseStart ||= { ...values, texts: {}, textOf: 'conditions' };
  const chooseType = () => {
    const { texts, textOf } = draft.releaseStart;
    const next = values.type === 'refused' ? 'reason' : 'conditions';
    if (next !== textOf) {
      texts[textOf] = values.conditions;
      values.conditions = texts[next] || '';
      draft.releaseStart.textOf = next;
    }
    draw();
  };
  const possible = (type) =>
    type === 'refused' || scope === 'free' || (scope === 'conditional' && type === 'conditional');
  // The conditions can change while the form is open.
  if (values.type && !possible(values.type)) values.type = '';
  const errors = (draft.releaseErrors ||= []);
  const form = createForm({ id: 'fg-r', values, errors, errorText: errorText(values) });
  const close = () => Object.assign(draft, NO_RELEASE);
  const submit = () => {
    const context = nowContext();
    errors.splice(0, errors.length, ...checkRelease(values, { today: context.today, scope }));
    if (errors.length) {
      draw();
      form.focusError();
      return;
    }
    const input = values.type === 'released' ? { ...values, conditions: '' } : { ...values };
    const undo =
      view.isOpen() && writeOversight((b) => recordRelease(b, currentFacts(), input, context));
    if (!undo) {
      toast(t('v2.freigabe.toast.notStored'), { kind: 'error' });
      return;
    }
    close();
    toast(t('v2.freigabe.toast.released'), { saved: true, kind: 'success', undo });
    view.focusHeading('fg-note-h');
  };
  const { type } = values;
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'fg-release-h' },
    h(
      'h2',
      { id: 'fg-release-h', tabindex: '-1', class: 'route-focus' },
      t('v2.freigabe.release.title'),
    ),
    h('p', { class: 'muted' }, t('v2.freigabe.release.help'), ' ', t('v2.freigabe.release.scope')),
    scope === 'blocked'
      ? callout('warn', h('span', {}, t('v2.freigabe.release.blocked')))
      : scope === 'conditional'
        ? callout('info', h('span', {}, t('v2.freigabe.release.conditionalOnly')))
        : null,
    h(
      'form',
      {
        class: 'stack',
        novalidate: true,
        onsubmit: (e) => {
          e.preventDefault();
          submit();
        },
      },
      form.choice(
        'type',
        t('v2.freigabe.release.title'),
        RELEASE_TYPES.map((value) => ({
          value,
          label: t(`v2.freigabe.choose.${value}`),
          text: t(`v2.freigabe.choose.${value}.text`),
          disabled: !possible(value),
        })),
        chooseType,
      ),
      type
        ? h(
            'div',
            { class: 'fg-form' },
            form.field('decidedBy', t('v2.freigabe.field.decidedBy'), 'text', {
              required: true,
              maxlength: 200,
            }),
            form.field('role', t('v2.freigabe.field.role'), 'text', { maxlength: 200 }),
            type === 'refused'
              ? null
              : form.field('nextReview', t('v2.freigabe.field.nextReview'), 'date', {
                  required: true,
                  min: facts.today,
                  hint: reviewHint(values.nextReview, end),
                  hintOf: (date) => reviewHint(date, end),
                }),
            type === 'released'
              ? null
              : form.field(
                  'conditions',
                  t(
                    type === 'refused'
                      ? 'v2.freigabe.field.reason'
                      : 'v2.freigabe.field.conditions',
                  ),
                  'area',
                  { required: true, wide: true, maxlength: 4000 },
                ),
          )
        : null,
      form.summary(),
      h(
        'div',
        { class: 'row' },
        type
          ? h(
              'button',
              { class: 'btn pri', type: 'submit', 'data-fk': 'fg-release-record' },
              t('v2.freigabe.action.record'),
            )
          : null,
        previous
          ? button(
              t('v2.freigabe.action.cancel'),
              () => {
                close();
                view.focusHeading('fg-note-h');
              },
              { fk: 'fg-release-cancel' },
            )
          : null,
      ),
    ),
    earlierReleases(view),
  );
}

// ── Release note ────────────────────────────────────────────────────────────
export const bandText = (score, modelId) => {
  const model = M.model();
  const bands = model.bands || [];
  const band =
    model.id === modelId
      ? bands.find((b) => typeof b.max === 'number' && score <= b.max) || bands.at(-1)
      : null;
  return band ? `${M.bandLabel(band)} (${score})` : String(score);
};
/** The note of the recorded release in the language of the interface. */
export function currentNote() {
  return noteModel(
    {
      block: oversight(),
      facts: currentFacts(),
      system: docExportIdentity(store.doc).system.name || t('v2.shell.common.newAssessment'),
      app: `riskfant ${getBuildInfo().version}`,
      createdAt: nowContext().now,
    },
    {
      t,
      day,
      threatName: (key, name) => (isRecordedThreat(key, name) ? threatName(key) : name),
      levelText: bandText,
      moment: (iso) => fmtDate(iso, { dateStyle: 'medium', timeStyle: 'short' }),
      modelName: (id) => M.RISK_MODEL_LABELS[id] || id,
      catalogueText: (version) => {
        const { text, dated } = contentVersionText(version, lang());
        return dated ? t('v2.freigabe.note.catalogueAt', { date: text }) : text;
      },
      measureTitle: (id) => {
        const m = M.measures().find((x) => x.id === id);
        return m ? M.titleOf(m) : '';
      },
    },
  );
}

/** Downloads the note of the recorded release, `ext` 'html' or 'txt'. */
export function downloadNote(ext) {
  const note = currentNote();
  const [content, type] =
    ext === 'html' ? [noteHtml(note, lang()), 'text/html'] : [noteText(note), 'text/plain'];
  const { system, assessmentUid } = docExportIdentity(store.doc);
  downloadBlob(
    new Blob([content], { type: `${type};charset=utf-8` }),
    buildFilename(t('v2.freigabe.note.file'), ext, { system, assessmentUid }),
  );
  toast(t('v2.freigabe.toast.download'), { kind: 'success' });
}

function viewNote() {
  const note = currentNote();
  dialog({
    title: note.title,
    sub: note.system,
    wide: true,
    body: h(
      'div',
      { class: 'stack-l' },
      note.notices.map((n) => callout('warn', h('span', {}, n))),
      factRows(note.rows.map((r) => [r.label, h('span', { class: 'fg-text' }, r.value)])),
      note.sections.map((s) =>
        h(
          'section',
          { class: 'stack' },
          h('h3', {}, s.title),
          s.rows.length
            ? h(
                'div',
                { class: 'tbl-wrap' },
                h(
                  'table',
                  { class: `tbl fg-tbl${s.columns.length > 2 ? ' fg-note-tbl' : ''}` },
                  h('thead', {}, h('tr', {}, s.columns.map((c) => h('th', { scope: 'col' }, c)))),
                  h(
                    'tbody',
                    {},
                    s.rows.map((r) =>
                      h(
                        'tr',
                        {},
                        r.map((v) =>
                          h(
                            'td',
                            { class: 'fg-text' },
                            Array.isArray(v)
                              ? v.map((x) =>
                                  h('p', {}, x.label ? [h('b', {}, x.label), ': '] : null, x.value),
                                )
                              : v,
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              )
            : h('p', { class: 'muted' }, s.empty),
        ),
      ),
      h('div', { class: 'stack-s muted' }, note.footer.map((f) => h('p', {}, f))),
    ),
    initialFocus: (dlg) => dlg,
    actions: [
      { label: t('v2.freigabe.note.html'), close: false, run: () => downloadNote('html') },
      { label: t('v2.freigabe.note.text'), close: false, run: () => downloadNote('txt') },
      { label: t('v2.shell.common.close'), primary: true },
    ],
  });
}

const releaseRows = (r) => [
  [t('v2.freigabe.field.decidedBy'), [r.decidedBy, r.role].filter(Boolean).join(', ')],
  [t('v2.freigabe.note.decidedAt'), day(r.decidedAt)],
  [t('v2.freigabe.note.version'), r.version],
  [t('v2.freigabe.field.nextReview'), r.nextReview && day(r.nextReview)],
  [
    t(r.type === 'refused' ? 'v2.freigabe.field.reason' : 'v2.freigabe.field.conditions'),
    r.conditions && h('span', { class: 'fg-text' }, r.conditions),
  ],
];

/** What the release no longer matches: the areas that changed since, named as in the navigation. */
function changedText(block, facts) {
  const areas = changedAreas(block, facts).map((area) => t(`v2.freigabe.area.${area}`));
  return areas.length
    ? t('v2.freigabe.release.changedAreas', {
        areas: new Intl.ListFormat(lang() === 'en' ? 'en-US' : 'de-DE').format(areas),
      })
    : t('v2.freigabe.release.changedText');
}

/** Why the recorded release no longer counts, '' while it does. */
function noticeText(block, facts, status, cause) {
  if (status === 'barred') return t('v2.freigabe.release.barredText');
  if (status === 'changed') return changedText(block, facts);
  if (status !== 'due') return '';
  // A decision that has run out comes first, also when the review date has passed.
  if (decisionProgress(block, facts).open.length) return t('v2.freigabe.release.decisionEnded');
  // Due by its date, or earlier because something it rests on has run out.
  return cause === 'due'
    ? t('v2.freigabe.release.dueText', { date: day(block.release.nextReview) })
    : t(`v2.freigabe.release.${cause}`);
}

function noteCard(view) {
  const { draft, facts, block } = view;
  const r = block.release;
  const cause = releaseState(block, facts);
  const barred = cause === 'barred';
  const status = barred ? 'barred' : releaseStatus(block, facts);
  const met = !barred && conditionsMet(block, facts);
  const renew = met || ['changed', 'due', 'barred'].includes(status);
  const notice = noticeText(block, facts, status, cause);
  const again = () => {
    draft.again = true;
    view.focusHeading('fg-release-h');
  };
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'fg-note-h', 'data-release-status': status },
    h(
      'div',
      { class: 'spread' },
      h('h2', { id: 'fg-note-h', tabindex: '-1', class: 'route-focus' }, t('v2.freigabe.note.title')),
      pill(TONE[status], t(`v2.freigabe.release.${status}`)),
    ),
    notice ? callout('warn', h('span', {}, notice)) : null,
    met ? callout('ok', h('span', {}, t('v2.freigabe.release.conditionsMet'))) : null,
    factRows([
      [t('v2.freigabe.note.decision'), t(`v2.freigabe.release.${r.type}`)],
      ...releaseRows(r),
    ]),
    h(
      'div',
      { class: 'row' },
      button(t('v2.freigabe.note.view'), viewNote, {
        cls: renew ? '' : 'pri',
        symbol: 'doc',
        fk: 'fg-note-view',
      }),
      button(t('v2.freigabe.note.html'), () => downloadNote('html'), {
        symbol: 'download',
        fk: 'fg-note-html',
      }),
      button(t('v2.freigabe.note.text'), () => downloadNote('txt'), {
        symbol: 'download',
        fk: 'fg-note-text',
      }),
      button(t(renew ? `v2.freigabe.release.${barred ? 'refuse' : 'renew'}` : 'v2.freigabe.action.again'), again, {
        cls: renew ? 'pri' : '',
        fk: 'fg-again',
      }),
    ),
    h('p', { class: 'muted' }, t('v2.freigabe.release.help')),
    earlierReleases(view),
  );
}

function earlierReleases({ block, ui }) {
  return history(
    t('v2.freigabe.history.release'),
    [...block.releaseHistory].reverse().map((r) => ({
      head: [
        h('b', {}, t(`v2.freigabe.release.${r.type}`)),
        pill('neutral', day(r.decidedAt)),
      ],
      rows: releaseRows(r),
    })),
    { key: 'fg-releases', state: ui.open },
  );
}
