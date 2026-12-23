import { profileControl, profileControlIdOf } from '../../../data/threats/profile-control.js';
import * as __rkfAi from '../vorschlaege/index.js';
// Detail area of the Bewertungs-Werkbank: Entscheidung · Bewertung · Maßnahmen · Beschreibung · Referenzen & Nachweise.
// Every write goes through the shared state-shape / evaluation functions (withRelevant, withPanelAxisValue,
// copyInherentToResidual, clearPanel, withPlannedItems …).
import { h, icon, fmtDate } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { toast, dialog, popover, closePopover, confirmDialog } from '../../shell/services.js';
import { getMitigationInfo } from '../../../data/threats/mitigation-info.js';
import { getMitigationClassification } from '../../../data/threats/mitigation-classifications.js';
import * as M from './model.js';
import { t } from '../../lib/rkf.js';
import { lang, pick } from '../../lib/lang.js';
import {
  pill,
  flow,
  phaseChip,
  infoBtn,
  section,
  unfoldSection,
  scale,
  scrollWithin,
} from './ui.js';
import { renderMatrix } from './matrix.js';
import { originLabel } from './origin-label.js';
import { residualAboveInherent } from './result-rules.js';
import { customThreatDialog, deleteCustomThreat } from './catalog.js';
import { emptyText } from '../../lib/empty.js';

const SECTIONS = [
  ['rk-entscheidung', t('v2.risiko.detail.secDecision')],
  ['rk-bewertung', t('v2.risiko.detail.secAssessment')],
  ['rk-massnahmen', t('v2.risiko.col.measures')],
  ['rk-beschreibung', t('v2.risiko.detail.secDescription')],
  ['rk-referenzen', t('v2.risiko.detail.secReferences')],
];

// Recommendation of the system profile (recommended, optional, not relevant by the profile) with the
// higher-severity marker. Without a profile and for custom threats there is no badge.
// Same meaning colours as the system profile (components.css .lv-*): accent, amber, slate.
export const LEVEL_PILL = { recommended: 'lv-rec', optional: 'lv-opt', notRelevant: 'lv-nr' };
const levelLabel = (level) =>
  level === 'notRelevant' ? t('v2.sp.level.notRelevant') : t(`systemProfile.level.${level}`);
export function profileBadge(th, ps) {
  const rec = M.recommendationOf(th, ps);
  if (!rec) return null;
  return [
    h(
      'span',
      {
        class: `pill ${LEVEL_PILL[rec.level] || 'neutral'}`,
        title: M.decisionText(th, ps),
      },
      levelLabel(rec.level),
    ),
    rec.higherSeverity
      ? h(
          'span',
          { class: 'pill warn', title: t('systemProfile.row.higherSeverity') },
          icon('warn', 12),
          t('v2.sp.higherSeverity'),
        )
      : null,
  ];
}

/** Why the profile recommends the threat: the sentence, the answers behind it, the severity note. */
function profileDecision(th, ps) {
  const rec = M.recommendationOf(th, ps);
  if (!rec) return null;
  return h(
    'div',
    { class: 'stack-s' },
    h('span', {}, M.decisionText(th, ps, { reasons: false })),
    rec.reasons.length
      ? h(
          'span',
          { class: 'row', 'aria-label': t('v2.sp.decision.why') },
          // Each answer in the colour of the level it leads to (recommended or optional).
          rec.reasons.map((r) =>
            h('span', { class: ['chip wrap', LEVEL_PILL[r.level]] }, M.reasonText(r)),
          ),
        )
      : null,
    rec.higherSeverity
      ? h(
          'span',
          { class: 'rk-sev', role: 'note' },
          icon('warn', 13),
          h('span', {}, t('v2.sp.decision.higherSeverity')),
        )
      : null,
  );
}

export function renderDetail(th, ctx, nav) {
  const ps = M.profileState();
  const e = M.evalThreat(th);
  const m = M.model();
  const relevant = e.relevant === true;
  const statusWord = {
    undecided: t('v2.risiko.status.undecided'),
    not_applicable: t('v2.risiko.status.notApplicable'),
    open: t('v2.risiko.status.open'),
    assessed: t('v2.risiko.status.assessed'),
  }[e.status];

  const head = h(
    'div',
    { class: 'rk-dh' },
    // Fixed layout: the chips wrap in their own column, previous/next/link always stay top right.
    h(
      'div',
      { class: 'rk-dhtop' },
      h(
        'span',
        { class: 'row' },
        h('span', { class: 'chip mono' }, `#${th.number}`),
        h(
          'span',
          { class: `badge${th.custom ? ' custom' : ''}` },
          th.custom
            ? M.tt('catalog.custom', {}, 'Benutzerdefiniert')
            : M.tt('catalog.base', {}, 'Basis'),
        ),
        profileBadge(th, ps),
        // A group that already names the phase replaces the phase label. Group names are neutral chips
        // everywhere (list, detail), only phase chips carry the phase colour.
        M.groupNamesPhase(th)
          ? h('span', { class: 'chip' }, M.groupText(th.groupId))
          : [
              phaseChip(th.phaseId),
              th.groupId ? h('span', { class: 'chip' }, M.groupText(th.groupId)) : null,
            ],
      ),
      h(
        'span',
        { class: 'row-nw rk-dnav' },
        h(
          'button',
          {
            class: 'btn s ghost',
            type: 'button',
            'aria-label': t('v2.risiko.detail.prevThreat'),
            onclick: () => nav.step(-1),
            'data-fk': 'dprev',
          },
          icon('chevron', 12, 'flip'),
          t('v2.risiko.detail.prev'),
        ),
        h(
          'button',
          {
            class: 'btn s ghost',
            type: 'button',
            'aria-label': t('v2.risiko.detail.nextThreat'),
            onclick: () => nav.step(1),
            'data-fk': 'dnext',
          },
          t('v2.risiko.detail.next'),
          icon('chevron', 12),
        ),
        h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            title: M.tt('risk.copyLink', {}, 'Bedrohungslink kopieren'),
            onclick: () => copyLink(th),
          },
          icon('link', 12),
          t('v2.risiko.detail.link'),
        ),
        th.custom
          ? [
              h(
                'button',
                {
                  class: 'btn s',
                  type: 'button',
                  'data-probe': '',
                  onclick: () => customThreatDialog(ctx, th),
                },
                t('v2.risiko.action.edit'),
              ),
              h(
                'button',
                {
                  class: 'btn s danger',
                  type: 'button',
                  onclick: () => {
                    deleteCustomThreat(th);
                    nav.step(1);
                  },
                },
                t('v2.risiko.action.remove'),
              ),
            ]
          : null,
      ),
    ),
    h('h2', { class: 'rk-dt' }, th.name),
    h(
      'div',
      { class: 'row' },
      relevant ? flow(e) : null,
      relevant
        ? h(
            'span',
            {
              class: `pill ${e.status === 'assessed' ? 'ok' : 'warn'}`,
            },
            statusWord,
          )
        : h(
            'span',
            {
              class: `pill ${e.relevant === false ? 'neutral' : 'none'}`,
            },
            statusWord,
          ),
      e.delta != null
        ? h(
            'span',
            {
              class: `pill ${e.delta < 0 ? 'ok' : e.delta > 0 ? 'warn' : 'neutral'}`,
              title: t('v2.risiko.detail.deltaTitle'),
            },
            M.deltaText(e.delta),
          )
        : null,
    ),
  );

  const secNav = h(
    'nav',
    { class: 'tabs rk-secnav', 'aria-label': t('v2.risiko.detail.sections') },
    SECTIONS.map(([id, l]) =>
      h(
        'button',
        {
          type: 'button',
          'data-fk': 'sec-' + id,
          'data-sec': id,
          'aria-current': id === SECTIONS[0][0] ? 'true' : null,
          onclick: (ev) => {
            markSection(ev.currentTarget.parentElement, id);
            // Choosing a section in the bar shows it, also when it is folded away.
            unfoldSection(document.getElementById(id));
            scrollWithin(document.getElementById(id), { block: 'start', behavior: 'smooth' });
          },
        },
        l,
        id === 'rk-massnahmen' && relevant && e.planned.length
          ? h('span', { class: 'count' }, String(e.planned.length))
          : null,
        id === 'rk-referenzen' && !th.custom
          ? h('span', { class: 'count' }, String(referenceCount(th)))
          : null,
      ),
    ),
  );

  // The section in view is highlighted in the bar (scroll spy on the nearest scrolling pane).
  requestAnimationFrame(() => watchSections(secNav));
  return h(
    'div',
    { class: 'rk-detail-in' },
    head,
    secNav,
    __rkfAi.aiDetailSection(th),
    decisionSection(th, e),
    assessmentSection(th, e, m, relevant),
    measuresSection(th, e, ctx, relevant),
    descriptionSection(th, ps, ctx),
    referencesSection(th),
  );
}

function markSection(nav, id) {
  nav
    ?.querySelectorAll('button[data-sec]')
    .forEach((b) => b.setAttribute('aria-current', String(b.dataset.sec === id)));
}
function scrollParent(el) {
  for (let p = el?.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === 'auto' || o === 'scroll') return p;
  }
  return null;
}
function watchSections(nav) {
  if (!nav.isConnected || typeof IntersectionObserver !== 'function') return;
  const ids = [...nav.querySelectorAll('button[data-sec]')].map((b) => b.dataset.sec);
  const seen = new Map();
  const io = new IntersectionObserver(
    (entries) => {
      if (!nav.isConnected) {
        io.disconnect();
        return;
      }
      for (const en of entries)
        seen.set(en.target.id, en.isIntersecting ? en.intersectionRatio : 0);
      const first = ids.find((id) => (seen.get(id) || 0) > 0);
      if (first) markSection(nav, first);
    },
    { root: scrollParent(nav), rootMargin: '-56px 0px -55% 0px', threshold: [0, 0.01, 0.25] },
  );
  for (const id of ids) {
    const sec = document.getElementById(id);
    if (sec) io.observe(sec);
  }
}

function copyLink(th) {
  const url = `${location.origin}${location.pathname}#/risiko/bedrohungen?t=${th.number}`;
  const done = () =>
    toast(M.tt('toast.linkCopied', { name: th.name }).replace('{name}', th.name), {
      kind: 'success',
    });
  try {
    navigator.clipboard
      .writeText(url)
      .then(done, () =>
        toast(t('v2.risiko.detail.copyFailed', { url }), { kind: 'warning', ms: 12000 }),
      );
  } catch {
    toast(t('v2.risiko.detail.copyFailed', { url }), { kind: 'warning', ms: 12000 });
  }
}

// ── Entscheidung ───────────────────────────────────────────────────────────
// ── Details of merged threats (catalogue schema 3.1) ──────────────────────────
// A calm notice at the successor with the stored values and one action: adopt while the successor has
// no details of its own, otherwise remove (the user transfers what is needed). Both with undo.
function mergedNotices(th) {
  const recs = M.mergedInto(th);
  if (!recs.length) return null;
  return h(
    'div',
    { class: 'stack-s', 'data-merged-notices': '' },
    recs.map((rec) => mergedNotice(th, rec)),
  );
}
function mergedNotice(th, rec) {
  const params = {
    id: M.threatNo(rec.th),
    name: rec.th.name,
    successor: M.threatNo(th),
    successorName: th.name,
  };
  const values = M.mergedValuesText(rec.entry);
  const run = () => {
    const undo = rec.conflict ? M.removeMerged(rec) : M.adoptMerged(rec);
    if (!undo) return;
    toast(M.tt(rec.conflict ? 'toast.mergedThreatRemoved' : 'toast.mergedThreatAdopted', params), {
      kind: 'success',
      undo,
      ms: 8000,
    });
  };
  return h(
    'div',
    { class: 'subtle stack-s', role: 'note', 'data-merged': rec.th.key },
    h('b', {}, M.tt('threat.merged.title', params)),
    h('p', {}, M.tt('threat.merged.text', params)),
    values ? h('p', { class: 'muted' }, M.tt('threat.merged.values', { values })) : null,
    h(
      'p',
      { class: 'muted' },
      M.tt(rec.conflict ? 'threat.merged.conflict' : 'threat.merged.adoptHint', params),
    ),
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: rec.conflict ? 'btn s' : 'btn s pri',
          type: 'button',
          'data-fk': `merged:${rec.th.key}`,
          onclick: run,
        },
        rec.conflict ? M.tt('threat.merged.remove', params) : M.tt('threat.merged.adopt', params),
      ),
    ),
  );
}

/** Assessment note of the catalogue (how to assess this threat against related ones). */
function assessmentNote(th) {
  if (!th.assessmentNote) return null;
  return h(
    'div',
    { class: 'subtle stack-s', 'data-assessment-note': '' },
    h('h4', {}, M.tt('threat.detail.assessmentNote', {}, 'Bewertungshinweis')),
    h('p', {}, th.assessmentNote),
  );
}

function decisionSection(th, e) {
  const set = (v) => {
    const undo = M.setEntry(th.key, (en) => M.TH.withRelevant(en, v));
    toast(
      v
        ? M.tt('toast.threatMarkedRelevant', {}, 'Bedrohung als relevant markiert')
        : M.tt('toast.threatMarkedNotRelevant', {}, 'Bedrohung als nicht relevant markiert'),
      { undo, kind: 'success' },
    );
  };
  return section(
    'rk-entscheidung',
    t('v2.risiko.detail.secDecision'),
    h(
      'div',
      { class: 'stack' },
      mergedNotices(th),
      assessmentNote(th),
      h(
        'div',
        { class: 'row' },
        h(
          'span',
          { class: 'grow' },
          M.tt('threatCard.isThreatRelevant', {}, 'Ist diese Bedrohung für das System relevant?'),
        ),
        h(
          'div',
          { class: 'seg', role: 'group', 'aria-label': t('v2.risiko.detail.relevance') },
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(e.relevant === true),
              'data-fk': 'rel-yes',
              onclick: () => set(true),
            },
            M.tt('threat.relYes', {}, 'Ja'),
          ),
          h(
            'button',
            {
              type: 'button',
              'aria-pressed': String(e.relevant === false),
              'data-fk': 'rel-no',
              onclick: () => set(false),
            },
            M.tt('threat.relNo', {}, 'Nein'),
          ),
        ),
      ),
      e.relevant === false
        ? h(
            'div',
            { class: 'subtle stack-s' },
            h('b', {}, M.tt('threat.nonRelevantTitle', {}, 'Keine Risikobewertung erforderlich')),
            h('p', { class: 'muted' }, M.tt('threat.nonRelevantBody', {}, '')),
            h(
              'div',
              { class: 'field' },
              h(
                'label',
                { for: 'nr-' + th.key },
                M.tt(
                  'threat.nonRelevantJustification',
                  {},
                  'Optionale Begründung zur Nicht-Relevanz',
                ),
              ),
              textArea(
                'nr-' + th.key,
                M.TH.readNonRelevanceJustification(e.entry),
                M.tt('threat.nonRelevantPlaceholder', {}, ''),
                () => M.TH.withNonRelevanceJustification,
                th,
              ),
            ),
          )
        : null,
      e.relevant === null ? h('p', { class: 'muted' }, t('v2.risiko.detail.decideHint')) : null,
    ),
    {},
  );
}

/** Text area writing silently on each input (no re-render while typing), emitting once on blur. */
function textArea(id, value, placeholder, writerFactory, th) {
  const writer = writerFactory();
  return h(
    'textarea',
    {
      class: 'input rk-grow',
      id,
      'data-fk': id,
      placeholder,
      oninput: (ev) => {
        const v = ev.target.value;
        const a = store.get('assessments', {}) || {};
        const cur = M.TH.normalizeEntry(M.TH.readThreatEntry(a, th.key) || M.TH.blankEntry());
        a[th.key] = writer(cur, v);
        store.set('assessments', a, { silent: true });
      },
      onchange: () => store.emit({ type: 'doc', path: 'assessments' }),
    },
    value || '',
  );
}

// ── Bewertung ──────────────────────────────────────────────────────────────
function assessmentSection(th, e, m, relevant) {
  if (!relevant) {
    return section(
      'rk-bewertung',
      t('v2.risiko.detail.secAssessment'),
      h(
        'div',
        { class: 'teaser' },
        icon('lock', 14),
        h(
          'span',
          {},
          e.relevant === false
            ? t('v2.risiko.detail.notRelevantSkip')
            : t('v2.risiko.detail.afterDecision'),
        ),
      ),
    );
  }
  const shared = M.EV.sharedAxisKeys(m).map((k) => M.EV.axisByKey(m, k));
  const own = M.EV.panelAxisKeys(m).map((k) => M.EV.axisByKey(m, k));
  const write = (panel, key, v) => {
    M.setEntry(th.key, (en) => M.EV.withPanelAxisValue(en, panel, key, v, m));
  };
  const sAxis = shared[0];
  const sVal = sAxis ? e.inherent.values[sAxis.key] : null;
  const sLevel = sAxis?.levels.find((l) => Number(l.value) === Number(sVal));
  const sbBlock = sAxis
    ? h(
        'div',
        { class: 'rk-sb' },
        h(
          'div',
          { class: 'row-nw' },
          h('h4', {}, M.tt('threat.panel.protectionLevel', {}, 'Schutzbedarf')),
          infoBtn(M.axisLabel(sAxis), M.axisTooltip(sAxis), {
            note: M.profileNoteFor(sAxis.key),
          }),
        ),
        h(
          'div',
          { class: 'rk-sbbox' },
          h('b', { class: 'num' }, sLevel ? String(sLevel.value) : emptyText('rating')),
          h(
            'div',
            {},
            sLevel
              ? M.levelText(sLevel)
              : M.tt('threat.assessment.noLevel', {}, 'Keine Stufe gewählt'),
          ),
        ),
        sAxis.scoring === false
          ? h('p', { class: 'faint' }, t('v2.risiko.detail.classificationOnly'))
          : h('p', { class: 'faint' }, t('v2.risiko.detail.sharedAxis')),
        scale({
          axis: sAxis,
          value: sVal,
          vertical: false,
          panelStatus: e.inherent.status,
          fk: `sc:${th.key}:s`,
          onPick: (v) => write('inherent', sAxis.key, v),
        }),
      )
    : null;

  const panel = (p) => {
    const r = e[p];
    const chipId = `chip-${th.key}-${p}`;
    const titleKey = p === 'inherent' ? 'threat.panel.inherent' : 'threat.panel.residual';
    const helpKey = p === 'inherent' ? 'risk.riskBeforeMitigations' : 'risk.riskAfterMitigations';
    const missing = r.missingAxes.map((k) => M.axisShort(M.EV.axisByKey(m, k)));
    const ownFinite = own.some((a) => r.values[a.key] !== null && r.values[a.key] !== undefined);
    const scoreLabel = `${M.tt('score.total', {}, 'Risikohöhe')} = ${M.formulaLong()}`;
    return h(
      'div',
      {
        class: `rk-panel ${p}`,
      },
      h(
        'div',
        { class: 'row-nw' },
        h('h4', { class: 'grow' }, M.tt(titleKey, {}, p)),
        infoBtn(M.tt(titleKey, {}, ''), M.tt(helpKey, {}, ''), {
          note: M.profileNoteFor(p),
        }),
        h(
          'span',
          {
            id: chipId,
            class: `pill ${r.status === 'assessed' ? 'ok' : r.status === 'partial' ? 'info' : 'warn'}`,
          },
          M.statusLabel(r.status),
        ),
      ),
      own.map((a) =>
        h(
          'div',
          {
            class: 'rk-axis',
          },
          h(
            'div',
            { class: 'row-nw' },
            h('span', { class: 'rk-axl' }, M.axisLabel(a)),
            infoBtn(M.axisLabel(a), M.axisTooltip(a), {
              note: M.profileNoteFor(a.key),
            }),
          ),
          scale({
            axis: a,
            value: r.values[a.key],
            panelStatus: r.status,
            fk: `sc:${th.key}:${p}:${a.key}`,
            describedBy: chipId,
            onPick: (v) => write(p, a.key, v),
          }),
        ),
      ),
      h(
        'div',
        {
          class: 'rk-score',
        },
        h('span', { class: 'muted' }, scoreLabel),
        r.status === 'assessed'
          ? [
              h('b', { class: 'num' }, r.score == null ? '' : String(r.score)),
              pill(M.bandClass(r.band), M.bandLabel(r.band)),
            ]
          : h('span', { class: 'faint' }, emptyText('rating')),
      ),
      // The slot keeps its height in every state, so picking a value does not move the
      // controls below it under the pointer.
      h(
        'div',
        { class: 'rk-note-slot' },
        r.status === 'partial'
          ? h(
              'p',
              { class: 'rk-note' },
              M.tt('threatAssessmentStatus.step2.partialNote', {
                axes: missing.join(', '),
              }).replace('{axes}', missing.join(', ')),
            )
          : null,
      ),
      h(
        'div',
        { class: 'row rk-pact' },
        p === 'residual' && e.inherent.status === 'assessed'
          ? h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                'data-fk': `copy-${th.key}`,
                onclick: () => {
                  const res = M.EV.copyInherentToResidual(e.entry, m);
                  if (!res.ok) {
                    toast(M.tt('toast.threatResidualCopyBlocked', {}, ''), { kind: 'warning' });
                    return;
                  }
                  const undo = M.setEntry(th.key, () => res.entry);
                  toast(M.tt('toast.threatResidualCopied', {}, ''), { undo });
                },
              },
              t('v2.risiko.detail.copyInherent'),
            )
          : null,
        ownFinite
          ? h(
              'button',
              {
                class: 'btn s ghost',
                type: 'button',
                onclick: () => {
                  const undo = M.setEntry(th.key, (en) => M.EV.clearPanel(en, p, m));
                  toast(M.tt('toast.threatPanelCleared', {}, 'Auswahl geleert'), { undo });
                },
              },
              M.tt('threatAssessmentStatus.step2.clearPanel', {}, 'Auswahl leeren'),
            )
          : null,
        ownFinite || r.status === 'assessed'
          ? h(
              'span',
              { class: 'faint' },
              t('v2.risiko.detail.originLabel', {
                origin: originLabel(r.origin),
              }),
            )
          : null,
      ),
      p === 'residual' && e.plausibility
        ? h(
            'div',
            { class: 'callout warn', role: 'status' },
            icon('warn', 14),
            M.tt('threatAssessmentStatus.step2.residualPlausibility', {}, ''),
          )
        : null,
      p === 'residual' && e.plannedOnly
        ? h(
            'div',
            { class: 'callout info', role: 'status', 'data-note': 'residual-only-planned' },
            icon('info', 14),
            M.tt('threatAssessmentStatus.step2.residualOnlyPlanned', {}, ''),
          )
        : null,
      // A residual risk above the inherent risk stays a valid rating; without a documented
      // justification the view asks for a look at it (no new mandatory field).
      p === 'residual' && residualAboveInherent(e, M.TH.readJustification(e.entry))
        ? h(
            'div',
            { class: 'callout warn', role: 'status', 'data-note': 'residual-above-inherent' },
            icon('warn', 14),
            t('v2.risiko.detail.residualAboveInherent'),
          )
        : null,
      p === 'residual' && e.verifiedNoEffect
        ? h(
            'div',
            { class: 'callout info', role: 'status' },
            icon('info', 14),
            M.tt(
              'measures.plausibility.measureVerifiedWithoutNettoEffect',
              { threatId: th.number },
              '',
            ).replace('{threatId}', th.number),
          )
        : null,
    );
  };

  // Mini matrix with I/R markers; background = band for this threat's protection level.
  const { x, y } = (() => {
    const vis = m.visualization || {};
    return { x: M.EV.axisByKey(m, vis.x), y: M.EV.axisByKey(m, vis.y) };
  })();
  const markers = [];
  for (const p of ['inherent', 'residual']) {
    const v = e[p].values;
    if (x && y && v[x.key] != null && v[y.key] != null)
      markers.push({
        x: Number(v[x.key]),
        y: Number(v[y.key]),
        label: p === 'inherent' ? 'I' : 'R',
        cls: p,
        title:
          p === 'inherent' ? t('v2.risiko.detail.inherentRisk') : t('v2.risiko.tile.residualRisk'),
      });
  }
  const bgFor = (xv, yv) => {
    const vals = { ...e.inherent.values, [x.key]: xv, [y.key]: yv };
    if (sAxis && sAxis.scoring !== false && vals[sAxis.key] == null) return null;
    return M.hypothetical(vals, m).band;
  };
  // Values can also be chosen by position: a click on a cell sets both axis values of the chosen area at once.
  const pickUi = store.ui('risiko.miniPick', () => ({}));
  const pickPanel = pickUi.panel || (e.inherent.status === 'assessed' ? 'residual' : 'inherent');
  const pv = e[pickPanel].values;
  const scoreFor = (xv, yv) => {
    const vals = { ...e.inherent.values, [x.key]: xv, [y.key]: yv };
    if (sAxis && sAxis.scoring !== false && vals[sAxis.key] == null) return '';
    const r = M.hypothetical(vals, m);
    return r.score ?? '';
  };
  const onPick = (xv, yv) => {
    const undo = M.setEntry(th.key, (en) =>
      M.EV.withPanelAxisValue(
        M.EV.withPanelAxisValue(en, pickPanel, x.key, xv, m),
        pickPanel,
        y.key,
        yv,
        m,
      ),
    );
    const score = scoreFor(xv, yv);
    toast(
      t(
        pickPanel === 'inherent'
          ? score !== ''
            ? 'v2.risiko.detail.pickInherentScore'
            : 'v2.risiko.detail.pickInherent'
          : score !== ''
            ? 'v2.risiko.detail.pickResidualScore'
            : 'v2.risiko.detail.pickResidual',
        { yAxis: M.axisLabel(y), y: yv, xAxis: M.axisLabel(x), x: xv, score },
      ),
      { kind: 'success', undo },
    );
  };
  const mini =
    x && y
      ? h(
          'div',
          { class: 'rk-mini' },
          h('div', { class: 'eyebrow' }, t('v2.risiko.detail.matrixPosition')),
          h(
            'div',
            { class: 'row-nw rk-mini-pick' },
            h('span', { class: 'faint' }, t('v2.risiko.detail.setValuesFor')),
            h(
              'div',
              {
                class: 'seg',
                role: 'radiogroup',
                'aria-label': t('v2.risiko.detail.setValuesForAria'),
              },
              [
                ['inherent', t('v2.risiko.pill.inherent')],
                ['residual', t('v2.risiko.tile.residualRisk')],
              ].map(([k, l]) =>
                h(
                  'button',
                  {
                    type: 'button',
                    role: 'radio',
                    'aria-checked': String(pickPanel === k),
                    onclick: () => {
                      pickUi.panel = k;
                      store.emit({ type: 'doc', path: 'assessments' });
                    },
                  },
                  l,
                ),
              ),
            ),
          ),
          renderMatrix({
            id: 'mini-' + th.key,
            compact: true,
            markers,
            bgFor,
            scoreFor,
            onPick,
            selected: pv[x.key] != null && pv[y.key] != null ? `${pv[x.key]}|${pv[y.key]}` : null,
            label: t('v2.risiko.detail.matrixLabel'),
          }),
          h(
            'p',
            { class: 'faint' },
            sAxis && sAxis.scoring !== false
              ? t('v2.risiko.detail.cellColorAt', {
                  axis: M.axisLabel(sAxis),
                  value: sVal ?? emptyText('rating'),
                })
              : t('v2.risiko.detail.cellColorModel'),
          ),
          h(
            'div',
            { class: 'row' },
            h('span', { class: 'mx-mark inherent' }, 'I'),
            h('span', { class: 'faint' }, t('v2.risiko.detail.inherentLower')),
            h('span', { class: 'mx-mark residual' }, 'R'),
            h('span', { class: 'faint' }, t('v2.risiko.tile.residualRisk')),
          ),
        )
      : null;

  return section(
    'rk-bewertung',
    t('v2.risiko.detail.secAssessment'),
    h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'rk-assess' },
        sbBlock,
        h('div', { class: 'rk-panels' }, panel('inherent'), panel('residual')),
        mini,
      ),
      h(
        'div',
        { class: 'field' },
        h(
          'label',
          { for: 'jus-' + th.key },
          M.tt('threat.riskJustification', {}, 'Risiko-Begründung'),
          h('span', { class: 'faint' }, ' ' + t('v2.risiko.detail.optional')),
        ),
        textArea(
          'jus-' + th.key,
          M.TH.readJustification(e.entry),
          M.tt('threat.justificationPlaceholder', {}, ''),
          () => M.TH.withJustification,
          th,
        ),
      ),
    ),
    {
      sub: t('v2.risiko.detail.modelSub', {
        model: M.RISK_MODEL_LABELS[m.id] || m.id,
        formula: M.formulaLong(),
      }),
    },
  );
}

// ── Maßnahmen ──────────────────────────────────────────────────────────────
// A planned recommendation matches its catalogue mitigation by control ID or current label
// (identity resolver).
function plannedHas(th, planned, mit) {
  // An own threat has no stable measure identity: its list can be reordered and edited, and a project
  // file stores the measure as text. The text decides.
  if (th.custom) return planned.some((p) => p.text.trim() === mit.label.trim());
  return planned.some(
    (p) =>
      M.plannedControlId(th, p) === mit.id ||
      (!p.controlId && (p.text === mit.label || (mit.info && mit.titles.includes(p.text)))),
  );
}
/** Planned item of a recommended measure; an own threat stores no position-derived identity. */
const recommendedItem = (th, mit) => ({
  source: 'recommended',
  text: mit.label,
  locale: lang(),
  ...(th.custom ? {} : { controlId: mit.id, threatId: th.id }),
});
/** Planned item of a measure of the portfolio profile: an own measure that knows its origin. */
const profileItem = (th, mit) => ({
  source: 'custom',
  text: mit.label,
  locale: lang(),
  controlId: mit.id,
});
/** Register entry of a planned item (same catalogue mitigation or same title, not closed). */
function registerMatch(th, item, x) {
  const cid = M.plannedControlId(th, item);
  return (
    (cid && x.origin?.catalogMitigationId === cid) || M.hasTitle(x, M.plannedDisplay(th, item))
  );
}

function addPlanned(th, items, msgOne) {
  const undo = M.setEntry(th.key, (en) =>
    M.TH.withPlannedItems(en, [...M.TH.readPlannedItems(en), ...items]),
  );
  toast(msgOne, { undo, kind: 'success' });
}

function mitigationInfoPopover(anchor, th, mit) {
  const info = th.custom ? null : getMitigationInfo(mit.id, { language: lang(), label: mit.label });
  const cls = th.custom ? null : getMitigationClassification(mit.id, lang(), { label: mit.label });
  const T = (k) => M.tt(k, {}, k);
  const list = (arr) =>
    h(
      'ul',
      {},
      (Array.isArray(arr) ? arr : [arr]).filter(Boolean).map((x) => h('li', {}, x)),
    );
  popover(
    anchor,
    h(
      'div',
      {
        class: 'stack-s rk-mitpop',
        role: 'dialog',
        'aria-label': T('mitigation.infoPopoverAria'),
      },
      h(
        'div',
        { class: 'row-nw' },
        h('b', { class: 'grow' }, info?.title || mit.label),
        h(
          'button',
          {
            class: 'btn ghost icon s',
            type: 'button',
            'aria-label': T('mitigation.infoCloseAria'),
            onclick: () => {
              closePopover();
              anchor.focus();
            },
          },
          icon('x', 12),
        ),
      ),
      info
        ? [
            h('h5', {}, T('mitigation.info.what')),
            h('p', {}, info.what),
            info.why ? [h('h5', {}, T('mitigation.info.why')), h('p', {}, info.why)] : null,
            h('h5', {}, T('mitigation.info.when')),
            h('p', {}, info.when),
            h('h5', {}, T('mitigation.info.implementation')),
            list(info.implementation),
            h('h5', {}, T('mitigation.info.evidence')),
            list(info.evidence),
          ]
        : h('p', { class: 'muted' }, t('v2.risiko.detail.ownMeasureNoGuide')),
      cls
        ? h(
            'div',
            { class: 'subtle stack-s' },
            h('b', {}, T('mitigation.classification.title')),
            h(
              'div',
              { class: 'row' },
              h(
                'span',
                { class: 'chip' },
                `${T('mitigation.classification.primary')}: ${T('mitigation.classification.type.' + cls.primaryType)}`,
              ),
              cls.secondaryTypes.map((x) =>
                h(
                  'span',
                  { class: 'chip' },
                  `${T('mitigation.classification.secondary')}: ${T('mitigation.classification.type.' + x)}`,
                ),
              ),
              cls.effects.map((x) =>
                h(
                  'span',
                  { class: 'chip' },
                  `${T('mitigation.classification.effect')}: ${T('mitigation.classification.effect.' + x)}`,
                ),
              ),
              cls.levels.map((x) =>
                h(
                  'span',
                  { class: 'chip' },
                  `${T('mitigation.classification.level')}: ${T('mitigation.classification.level.' + x)}`,
                ),
              ),
            ),
            h('p', {}, h('b', {}, T('mitigation.classification.rationale') + ': '), cls.rationale),
          )
        : null,
    ),
    { width: 440 },
  );
}

/** Adopts a planned item into the register (shared rules: dedupe on controlId/title among non-terminal, status chain). */
function adoptPlanned(th, item, ctx) {
  const existing = M.linkedForThreat(th.number).find(
    (x) => !M.isTerminal(x) && registerMatch(th, item, x),
  );
  const controlId = M.plannedControlId(th, item);
  if (existing) {
    toast(M.tt('measures.toast.alreadyExists', {}, ''), { kind: 'info' });
    ctx.go('massnahmen?m=' + existing.id);
    return;
  }
  const info = controlId
    ? profileControl(controlId, lang()) ||
      getMitigationInfo(controlId, {
        language: lang(),
        label: M.plannedDisplay(th, item),
      })
    : null;
  let created;
  const undo = M.writeMeasures((ms) => {
    created = M.createMeasure(ms, {
      title: M.plannedDisplay(th, item),
      description: info
        ? [info.what, ...(info.implementation || [])].filter(Boolean).join('\n')
        : '',
      origin: {
        type: item.source === 'recommended' || controlId ? 'threat' : 'manual',
        catalogMitigationId: controlId || undefined,
      },
      links: [{ type: 'threat', threatId: th.number }],
    });
    for (const to of M.MM.PLANNED_ITEM_ADOPTION_TRANSITION_PATH[item.status || 'open'] || [])
      M.transition(ms, created.id, to, {
        note:
          item.status === 'blocked'
            ? M.tt('measures.adoptFromPlanned.deferralNote', {}, '')
            : M.tt('measures.adoptFromPlanned.mappedNote', {}, ''),
      });
  });
  toast(M.tt('measures.toast.created', {}, ''), { saved: true, kind: 'success', undo, ms: 6000 });
}

function removePlanned(th, idx, item) {
  const linked = M.linkedForThreat(th.number).find(
    (x) => !M.isTerminal(x) && registerMatch(th, item, x),
  );
  const drop = () =>
    M.setEntry(th.key, (en) =>
      M.TH.withPlannedItems(
        en,
        M.TH.readPlannedItems(en).filter((_, i) => i !== idx),
      ),
    );
  if (!linked) {
    const undo = drop();
    toast(M.tt('toast.mitigationRemoved', {}, 'Geplante Maßnahme entfernt.'), { undo });
    return;
  }
  if (!M.MM.canTransition(linked.status, 'rejected')) {
    drop();
    toast(
      M.tt(
        'measures.plannedRemove.toastKeptDifferentStatus',
        { status: M.statusName(linked.status) },
        '',
      ).replace('{status}', M.statusName(linked.status)),
    );
    return;
  }
  confirmDialog({
    title: M.tt('measures.plannedRemove.dlgTitle', {}, ''),
    text: M.tt('measures.plannedRemove.dlgBody', { title: linked.title }, '').replace(
      '{title}',
      linked.title,
    ),
    confirmLabel: M.tt('measures.plannedRemove.confirm', {}, 'Beides löschen'),
    danger: true,
    onConfirm: () => {
      drop();
      M.writeMeasures((ms) =>
        M.transition(ms, linked.id, 'rejected', {
          note: M.tt('measures.plannedRemove.autoRejectNote', { title: linked.title }, '').replace(
            '{title}',
            linked.title,
          ),
        }),
      );
      toast(M.tt('measures.plannedRemove.toastRejectedAndRemoved', {}, ''));
    },
  });
}

/** Measures to choose from, one by one or all at once: catalogue and portfolio profile look alike. */
function measureChoices(th, planned, { title, measures, item, showInfo, empty, source, note, id }) {
  const open = measures.filter((mt) => !plannedHas(th, planned, mt));
  const addAll = () =>
    addPlanned(
      th,
      open.map((mt) => item(th, mt)),
      open.length === 1
        ? M.tt('toast.recommendedMitigationsAddedOne', {}, '')
        : M.tt('toast.recommendedMitigationsAdded', { count: open.length }, '').replace(
            '{count}',
            open.length,
          ),
    );
  return h(
    'div',
    { class: 'stack-s', ...(id ? { 'data-measures': id } : {}) },
    h(
      'div',
      { class: 'row' },
      h('h4', { class: 'grow' }, title),
      measures.length
        ? h(
            'button',
            {
              class: 'btn s',
              type: 'button',
              disabled: open.length ? null : true,
              onclick: () => {
                if (open.length) addAll();
                else
                  toast(M.tt('toast.recommendedMitigationsAlreadyPlanned', {}, ''), {
                    kind: 'info',
                  });
              },
            },
            M.tt('threat.addAll', {}, '+ Alle hinzufügen'),
          )
        : null,
    ),
    source ? h('p', { class: 'faint' }, source) : null,
    note ? h('div', { class: 'callout warn', role: 'note' }, icon('warn', 14), note) : null,
    h(
      'div',
      { class: 'rk-mits' },
      measures.length
        ? measures.map((mt) => {
            const has = plannedHas(th, planned, mt);
            return h(
              'div',
              { class: `rk-mit${has ? ' on' : ''}` },
              h(
                'button',
                {
                  class: 'rk-mit-add',
                  type: 'button',
                  'aria-pressed': String(has),
                  title: has
                    ? t('v2.risiko.detail.alreadyAdded')
                    : M.tt('mitigation.clickToAdd', {}, 'Klicken zum Hinzufügen'),
                  'data-fk': `mit:${mt.id}`,
                  onclick: () => {
                    if (has) {
                      toast(M.tt('toast.mitigationAlreadyPlanned', {}, ''), {
                        kind: 'info',
                      });
                      return;
                    }
                    addPlanned(th, [item(th, mt)], M.tt('toast.mitigationAdded', {}, ''));
                  },
                },
                has ? icon('check', 12) : icon('plus', 12),
                h('span', {}, mt.label),
              ),
              h(
                'button',
                {
                  class: 'btn ghost icon s',
                  type: 'button',
                  'data-probe': '',
                  'aria-label': `${M.tt('mitigation.infoAria', {}, 'Informationen zur Maßnahme anzeigen')}: ${mt.label}`,
                  onclick: (ev) => showInfo(ev.currentTarget, th, mt),
                },
                icon('info', 13),
              ),
            );
          })
        : h('p', { class: 'muted' }, empty),
    ),
  );
}

/** Measures the assigned portfolio profile adds to this threat; nothing without a profile or a match. */
function profileMeasuresOf(th, planned) {
  const measures = M.profileMeasures(th);
  const profile = measures.length ? M.assignedProfile() : null;
  if (!profile) return null;
  return measureChoices(th, planned, {
    id: 'profile',
    title: t('v2.risiko.profile.measures'),
    source: t('v2.risiko.profile.source', profile),
    note: M.isOtherThreatThanShipped(th) ? t('v2.risiko.profile.checkFit') : null,
    measures,
    item: profileItem,
    showInfo: profileInfoPopover,
  });
}

function profileInfoPopover(anchor, _th, { label, info }) {
  const T = (k) => M.tt(k, {}, k);
  const part = (title, text) => (text ? [h('h5', {}, title), h('p', {}, text)] : null);
  popover(
    anchor,
    h(
      'div',
      {
        class: 'stack-s rk-mitpop',
        role: 'dialog',
        'aria-label': T('mitigation.infoPopoverAria'),
      },
      h(
        'div',
        { class: 'row-nw' },
        h('b', { class: 'grow' }, label),
        h(
          'button',
          {
            class: 'btn ghost icon s',
            type: 'button',
            'aria-label': T('mitigation.infoCloseAria'),
            onclick: () => {
              closePopover();
              anchor.focus();
            },
          },
          icon('x', 12),
        ),
      ),
      part(t('v2.risiko.profile.objective'), info.what),
      part(T('mitigation.info.when'), info.when),
      info.implementation.length
        ? [
            h('h5', {}, T('mitigation.info.implementation')),
            h(
              'ul',
              {},
              info.implementation.map((x) => h('li', {}, x)),
            ),
          ]
        : null,
      part(t('v2.risiko.profile.test'), info.test),
      part(T('mitigation.info.evidence'), info.evidence),
      part(t('v2.risiko.profile.ownerRole'), info.ownerRole),
      part(t('v2.risiko.profile.residualRisk'), info.residualRisk),
      part(t('v2.risiko.profile.frequency'), info.frequency),
      part(
        t('v2.risiko.profile.provider'),
        [info.providerName, info.productName, info.offerReference].filter(Boolean).join(', '),
      ),
      info.offerNote ? h('p', {}, info.offerNote) : null,
    ),
    { width: 440 },
  );
}

function measuresSection(th, e, ctx, relevant) {
  if (!relevant)
    return section(
      'rk-massnahmen',
      t('v2.risiko.col.measures'),
      h('div', { class: 'teaser' }, icon('lock', 14), t('v2.risiko.detail.measuresLocked')),
    );
  const ui = store.ui('risiko.ctxPanel', () => ({ open: null }));
  const planned = e.planned;
  const linked = M.linkedForThreat(th.number);
  // "offen" counts only measures not yet implemented; implemented ones wait for the effectiveness review.
  const openCount = linked.filter(M.isPending).length;
  const implCount = linked.filter(M.isImplemented).length;
  const linkedText = [
    t(linked.length === 1 ? 'v2.risiko.detail.linkedOne' : 'v2.risiko.detail.linkedOther', {
      n: linked.length,
    }),
    openCount ? t('v2.risiko.detail.linkedOpen', { n: openCount }) : null,
    implCount ? t('v2.risiko.detail.linkedImplemented', { n: implCount }) : null,
  ]
    .filter(Boolean)
    .join(', ');
  const waiting = planned.filter((it) => !linked.some((x) => registerMatch(th, it, x))).length;
  let customText = '';
  // One way to add an own measure: it is linked to the threat here and becomes a register entry via
  // "Als Maßnahme anlegen" (measure management).
  const customInput = h('input', {
    class: 'input',
    id: 'own-' + th.key,
    placeholder: M.tt('threat.plannedCustomPlaceholder', {}, ''),
    'aria-label': t('v2.risiko.detail.individualMeasure'),
    'data-fk': 'pc-' + th.key,
    oninput: (ev) => {
      customText = ev.target.value;
    },
    onkeydown: (ev) => {
      if (ev.key === 'Enter') addCustom();
    },
  });
  const addCustom = () => {
    if (!customText.trim()) {
      toast(M.tt('measures.toast.titleRequired', {}, ''), { kind: 'warning' });
      customInput.focus();
      return;
    }
    addPlanned(
      th,
      [{ source: 'custom', text: customText.trim() }],
      M.tt('toast.mitigationAdded', {}, 'Geplante Maßnahme hinzugefügt.'),
    );
  };

  return section(
    'rk-massnahmen',
    t('v2.risiko.col.measures'),
    h(
      'div',
      { class: 'stack' },
      linked.length
        ? h(
            'div',
            { class: 'stack-s' },
            h(
              'button',
              {
                class: 'btn s wrap',
                type: 'button',
                'aria-expanded': String(ui.open === th.key),
                onclick: () => {
                  ui.open = ui.open === th.key ? null : th.key;
                  ctx.rerender();
                },
              },
              icon('checkSq', 13),
              linkedText,
            ),
            ui.open === th.key
              ? h(
                  'div',
                  { class: 'subtle stack-s' },
                  linked.map((x) =>
                    h(
                      'div',
                      { class: 'row' },
                      h(
                        'span',
                        {
                          class: `pill ${x.status === 'implemented' || x.status === 'verified' ? 'ok' : 'neutral'}`,
                        },
                        M.statusName(x.status),
                      ),
                      h(
                        'span',
                        { class: 'grow' },
                        M.titleOf(x),
                        h(
                          'div',
                          { class: 'faint' },
                          `${x.owner?.name || emptyText('person')}, ${x.dueDate ? fmtDate(x.dueDate) : emptyText('deadline')}`,
                        ),
                      ),
                      h(
                        'button',
                        {
                          class: 'btn s',
                          type: 'button',
                          onclick: () => ctx.go('massnahmen?m=' + x.id),
                        },
                        M.tt('measures.action.openMeasure', {}, 'Maßnahme öffnen'),
                      ),
                    ),
                  ),
                  h(
                    'div',
                    { class: 'row' },
                    h(
                      'button',
                      { class: 'btn s', type: 'button', onclick: () => customInput.focus() },
                      M.tt('measures.action.createCustomMore', {}, 'Weitere Maßnahme anlegen'),
                    ),
                    h(
                      'button',
                      { class: 'btn s', type: 'button', onclick: () => ctx.go('massnahmen') },
                      M.tt('measures.action.viewRegister', {}, 'Maßnahmen-Register öffnen'),
                    ),
                  ),
                )
              : null,
          )
        : null,
      measureChoices(th, planned, {
        title: M.tt('threat.recMitLabel', {}, 'Empfohlene Maßnahmen (Katalog)'),
        measures: th.mitigations,
        item: recommendedItem,
        showInfo: mitigationInfoPopover,
        empty: t('v2.risiko.detail.noCatalogRecs'),
      }),
      profileMeasuresOf(th, planned),
      h(
        'div',
        { class: 'stack-s' },
        h(
          'h4',
          {},
          M.tt('threat.plannedMit', {}, 'Geplante Maßnahmen'),
          ' ',
          h('span', { class: 'faint' }, String(planned.length)),
        ),
        planned.length
          ? h(
              'ul',
              { class: 'rk-planned' },
              planned.map((it, idx) => {
                const txt = M.plannedDisplay(th, it);
                const reg = linked.find((x) => registerMatch(th, it, x));
                return h(
                  'li',
                  { class: `rk-pl ${it.source === 'recommended' ? 'rec' : 'cus'}` },
                  h(
                    'span',
                    { class: 'grow' },
                    txt,
                    h(
                      'div',
                      { class: 'faint' },
                      [
                        it.source === 'recommended'
                          ? t('v2.risiko.catalog.menu')
                          : profileControlIdOf(it)
                            ? t('v2.risiko.profile.origin')
                            : t('v2.risiko.detail.individual'),
                        // Without measure management a measure is only planned: no implementation status.
                        it.status
                          ? t('v2.risiko.detail.plannedStatus', {
                              status:
                                {
                                  open: t('v2.risiko.plannedStatus.open'),
                                  in_progress: t('v2.risiko.plannedStatus.inProgress'),
                                  done: t('v2.risiko.plannedStatus.done'),
                                  blocked: t('v2.risiko.plannedStatus.blocked'),
                                }[it.status] || it.status,
                            })
                          : null,
                        it.owner,
                        // A planned item linked to a register measure shows the deadline of that
                        // measure (one source), not a date of its own.
                        (reg ? reg.dueDate : it.dueDate)
                          ? fmtDate(reg ? reg.dueDate : it.dueDate)
                          : null,
                      ]
                        .filter(Boolean)
                        .join(', '),
                    ),
                  ),
                  reg
                    ? h(
                        'button',
                        {
                          class: 'btn s',
                          type: 'button',
                          onclick: () => ctx.go('massnahmen?m=' + reg.id),
                        },
                        M.tt('measures.action.openMeasure', {}, 'Maßnahme öffnen'),
                      )
                    : h(
                        'button',
                        {
                          class: 'btn s',
                          type: 'button',
                          onclick: () => adoptPlanned(th, it, ctx),
                        },
                        M.tt('measures.action.adoptFromCatalog', {}, 'Als Maßnahme anlegen'),
                      ),
                  h(
                    'button',
                    {
                      class: 'btn ghost icon s',
                      type: 'button',
                      'aria-label': `${M.tt('common.remove', {}, 'Entfernen')}: ${txt}`,
                      title: M.tt('common.remove', {}, 'Entfernen'),
                      onclick: () => removePlanned(th, idx, it),
                    },
                    icon('x', 12),
                  ),
                );
              }),
            )
          : h('p', { class: 'muted' }, M.tt('threat.plannedEmptyHint', {}, '')),
        h(
          'div',
          {
            class: 'row-nw',
          },
          customInput,
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: addCustom,
            },
            icon('plus', 13),
            t('v2.risiko.detail.ownMeasureAdd'),
          ),
        ),
      ),
    ),
    {
      // Measures chosen here and entries of the register are two figures; both are named.
      sub: [
        waiting ? t('v2.risiko.detail.plannedOnly', { n: waiting }) : null,
        t('v2.risiko.detail.linkedInRegister', { n: linked.length }),
      ]
        .filter(Boolean)
        .join(', '),
    },
  );
}

// ── Beschreibung ───────────────────────────────────────────────────────────
function descriptionSection(th, ps, ctx) {
  const decision = M.decisionText(th, ps);
  const blk = (k, text) =>
    text ? h('div', { class: 'stack-s' }, h('h4', {}, M.tt(k, {}, k)), h('p', {}, text)) : null;
  // Folded or open holds for the session, across all threats.
  const fold = store.ui('risiko.detailFold', () => ({ description: true }));
  return section(
    'rk-beschreibung',
    t('v2.risiko.detail.secDescription'),
    h(
      'div',
      { class: 'stack' },
      th.summary || th.description ? h('p', {}, th.summary || th.description) : null,
      // The section is already called "Beschreibung": the full text follows the lead without a second heading.
      th.summary && th.description ? h('p', {}, th.description) : null,
      blk('threat.detail.impact', th.impact),
      blk('threat.detail.example', th.example),
      h(
        'dl',
        { class: 'kv' },
        h('dt', {}, M.tt('threat.riskTypeLabel', {}, 'Risikotyp')),
        h('dd', {}, M.typeText(th.riskType)),
        th.groupId
          ? [
              h('dt', {}, M.tt('threat.groupLabel', {}, 'Risikogruppe')),
              h('dd', {}, M.groupText(th.groupId)),
            ]
          : null,
        h('dt', {}, t('v2.risiko.col.phase')),
        h('dd', {}, M.phaseText(th.phaseId)),
        decision
          ? [h('dt', {}, t('v2.sp.detail.label')), h('dd', {}, profileDecision(th, ps))]
          : null,
        flags(th).length
          ? [
              h('dt', {}, t('v2.risiko.catalog.relevanceFlags')),
              h(
                'dd',
                { class: 'row' },
                flags(th).map((f) => h('span', { class: 'chip' }, f)),
              ),
            ]
          : null,
      ),
      relationsBlock(th, ctx),
    ),
    {
      fold: {
        open: fold.description,
        onToggle: (open) => {
          fold.description = open;
        },
      },
    },
  );
}

// Relations with other threats of the catalogue: type, target (opens it in the threat list) and the
// rationale, strongest first. Only targets that are part of the work set are listed.
function relationsBlock(th, ctx) {
  const work = new Set(M.activeThreats().map((x) => x.key));
  const rows = M.threatRelations(th).filter((r) => work.has(r.target.key));
  if (!rows.length) return null;
  return h(
    'details',
    { class: 'disc', 'data-relations': '' },
    h(
      'summary',
      {},
      M.tt('threat.relations.title', {}, 'Zusammenhänge mit anderen Bedrohungen'),
      h('span', { class: 'count-b' }, String(rows.length)),
    ),
    h(
      'div',
      { class: 'disc-b' },
      h(
        'ul',
        { class: 'stack', css: { listStyle: 'none', margin: '0', padding: '0' } },
        rows.map((r) =>
          h(
            'li',
            { class: 'stack-s' },
            h('div', { class: 'faint', css: { fontSize: 'var(--fs-xs)' } }, r.label),
            h(
              'button',
              {
                class: 'linkbtn',
                type: 'button',
                css: { fontSize: 'var(--fs-s)', fontWeight: 'var(--w-title)' },
                'data-relation-target': r.target.key,
                title: t('v2.risiko.detail.openRelated', { name: r.target.name }),
                onclick: () => ctx?.go?.(`risiko/bedrohungen?t=${r.target.number}`),
              },
              `${M.threatNo(r.target)} ${r.target.name}`,
            ),
            r.rationale ? h('p', { class: 'muted' }, r.rationale) : null,
          ),
        ),
      ),
    ),
  );
}
function flags(th) {
  if (th.custom) return [];
  const has = (l) => (l || []).includes(th.id);
  return [
    has(M.TH.PRIVACY_RELEVANT_THREAT_IDS) ? t('v2.risiko.flag.privacy') : null,
    has(M.TH.SAFETY_RELEVANT_THREAT_IDS) ? t('v2.risiko.flag.safety') : null,
    has(M.TH.SECURITY_RELEVANT_THREAT_IDS) ? t('v2.risiko.flag.security') : null,
  ].filter(Boolean);
}

// ── Referenzen & Nachweise ─────────────────────────────────────────────────
// Column and field labels of the reference table in the wording of the interface (v2.risiko.ref.* keys first, then threat.references.*).
function refLabel(k) {
  const own = t(`v2.risiko.ref.${k}`);
  return own && own !== `v2.risiko.ref.${k}` ? own : M.tt('threat.references.' + k, {}, k);
}
// Legal identifiers of the catalog are English ("Article 53(1)(a)", "Art. 9(3)"); the German interface writes
// "Art. 53 Abs. 1 Buchst. a". Works on single identifiers and on running text.
const LEVELS = ['Abs.', 'Buchst.', 'Ziffer'];
const CITE =
  /\b(?:Article|Art\.)\s+(\d+[a-z]?(?:\([0-9a-z]+\))*(?:\u2013\([0-9a-z]+\))?(?:,\s*(?:\d+[a-z]?(?:\([0-9a-z]+\))+|\([0-9a-z]+\)))*)/gi;
function citeDe(list) {
  const out = [];
  let cur = null;
  for (const tok of list.split(/,\s*/)) {
    const m = tok.match(/^(\d+[a-z]?)((?:\([0-9a-z]+\))*)(?:\u2013\(([0-9a-z]+)\))?$/i);
    if (m) {
      const parts = [...m[2].matchAll(/\(([0-9a-z]+)\)/gi)].map((x) => [x[1]]);
      cur = { art: m[1], parts, to: m[3] };
      out.push(cur);
    } else if (cur && cur.parts.length)
      cur.parts[cur.parts.length - 1].push(tok.replace(/[()]/g, ''));
    else out.push({ raw: tok });
  }
  return out
    .map((c) =>
      c.raw
        ? c.raw
        : `Art. ${c.art}${c.parts.map((p, i) => ` ${LEVELS[i] || ''} ${p.join(', ')}`).join('')}${c.to ? ` bis ${c.to}` : ''}`.replace(
            /\s+/g,
            ' ',
          ),
    )
    .join(', ');
}
function deCite(text) {
  if (lang() !== 'de') return text;
  return String(text ?? '')
    .replace(CITE, (_, list) => citeDe(list))
    .replace(
      /\bAnnex ([IVX]+)(?:, point (\d+)(?:\(([a-z])\))?)?/g,
      (_, annex, point, letter) =>
        `Anhang ${annex}${point ? ` Nr. ${point}` : ''}${letter ? ` Buchst. ${letter}` : ''}`,
    )
    .replace(/\bEDPB Opinion\b/g, 'EDSA-Stellungnahme')
    .replace(/\bSections (\d[\d.]*)\u2013(\d[\d.]*)/g, 'Abschnitte $1 bis $2')
    .replace(/\bSection (\d[\d.]*)/g, 'Abschnitt $1');
}
// Catalog texts carry English legal terms; the German interface shows them in plain German.
const DE_TERMS = [
  [
    /\bProvider eines GPAI-Modells\b/g,
    'Anbieter eines KI-Modells mit allgemeinem Verwendungszweck',
  ],
  [/\bProvider von GPAI-Modellen\b/g, 'Anbieter von KI-Modellen mit allgemeinem Verwendungszweck'],
  [
    /\bfreie\/Open-Source-GPAI-Modelle\b/g,
    'freie und quelloffene KI-Modelle mit allgemeinem Verwendungszweck',
  ],
  [/\bGPAI-Modell(s|en)?\b/g, (_, e) => `KI-Modell${e || ''} mit allgemeinem Verwendungszweck`],
  [/\bProvider(n)?\b/g, 'Anbieter$1'],
  [/\bDeployer(n)?\b/g, 'Betreiber$1'],
  [/\bkein technischer Mitigations-Control\b/g, 'keine technische Schutzmaßnahme'],
  [/\bMitigations-Control\b/g, 'Schutzmaßnahme'],
  [/\bder Threat-Name\b/g, 'der Name der Bedrohung'],
  [/\bwenn der Threat\b/g, 'wenn die Bedrohung'],
  [/\bDer Threat\b/g, 'Die Bedrohung'],
  [/\bder Threat\b/g, 'die Bedrohung'],
  [/\bim Opinion\b/g, 'in der Stellungnahme'],
  [/\bAutomation Bias\b/g, 'Automatisierungsverzerrung'],
  [/\bEntwicklung\/Design\b/g, 'Entwicklung und Gestaltung'],
  [/\bEntwicklung\/Verwendung\b/g, 'Entwicklung oder Verwendung'],
  [/\bBetriebsüberwachung\/Weitergabe\b/g, 'Betriebsüberwachung und Weitergabe'],
];
function deText(text) {
  if (lang() !== 'de') return text;
  return deCite(DE_TERMS.reduce((s, [re, to]) => s.replace(re, to), String(text ?? '')));
}
// Framework names of the German interface: the regulations by their German short names.
function fwName(fwId, label) {
  if (lang() !== 'de') return label;
  return { euAiAct: 'EU-KI-VO', gdpr: 'DSGVO' }[fwId] || label;
}
// BIML identifiers are raw catalog keys ("[inference:9:hosting]"): shown as "inference 9, Hosting".
function bimlId(id) {
  const m = String(id || '').match(/^\[?([a-z0-9-]+):(\d+):([^\]]+)\]?$/i);
  if (!m) return id;
  const name = m[3].replace(/[-_]/g, ' ');
  return `${m[1]} ${m[2]}, ${name.charAt(0).toUpperCase()}${name.slice(1)}`;
}
const refId = (fwId, id) => (fwId === 'biml' ? bimlId(id) : deCite(id));

function refRow(ev, T, kind, fwId) {
  const src = [ev.sourceAuthority, ev.sourceTitle].filter(Boolean).join(', ');
  return h(
    'tr',
    {},
    h('td', {}, h('span', { class: `chip fw fw-${fwId}` }, fwName(fwId, ev.framework))),
    h('td', {}, ev.publicationLabel || emptyText('value')),
    h('td', {}, ev.frameworkVersion),
    h('td', {}, refId(fwId, ev.officialIdentifier)),
    h(
      'td',
      {},
      h('small', { class: 'faint' }, kind(ev)),
      h('div', {}, ev.officialTitle || ev.officialShortContent),
      ev.relationBasis ? h('div', { class: 'muted' }, deText(ev.relationBasis)) : null,
      ev.applicability
        ? h('div', {}, h('b', {}, T('applicability') + ': '), deText(ev.applicability))
        : null,
    ),
    h(
      'td',
      {},
      h(
        'span',
        {
          class: `pill ${ev.relationType === 'direct' ? 'accent' : ev.relationType === 'supporting' ? 'info' : 'neutral'}`,
        },
        M.tt('threat.references.relation.' + ev.relationType, {}, ev.relationTypeLabel),
      ),
    ),
    h(
      'td',
      {},
      ev.sourceUrl
        ? h('a', { href: ev.sourceUrl, target: '_blank', rel: 'noopener noreferrer' }, src)
        : src,
      ev.sourceLandingPageUrl && ev.sourceLandingPageUrl !== ev.sourceUrl
        ? h(
            'div',
            {},
            h(
              'a',
              { href: ev.sourceLandingPageUrl, target: '_blank', rel: 'noopener noreferrer' },
              T('landingPage'),
            ),
          )
        : null,
      h('div', { class: 'faint' }, ev.sourceVersion),
      M.fmtRefDate(ev.sourcePublicationDate)
        ? h(
            'div',
            {},
            h('b', {}, T('publicationDate') + ': '),
            M.fmtRefDate(ev.sourcePublicationDate),
          )
        : null,
      // Licence of the source document (CC BY, CC BY-SA, ...).
      ev.sourceLicense
        ? h(
            'div',
            {},
            h('b', {}, T('license') + ': '),
            ev.sourceLicenseUrl
              ? h(
                  'a',
                  { href: ev.sourceLicenseUrl, target: '_blank', rel: 'noopener noreferrer' },
                  ev.sourceLicense,
                )
              : ev.sourceLicense,
          )
        : null,
    ),
    h('td', {}, ev.sourceLocator),
    h(
      'td',
      {},
      h(
        'div',
        {},
        h('b', {}, T('lastReview') + ': '),
        M.fmtRefDate(ev.verifiedAt) || emptyText('date'),
      ),
    ),
  );
}
function refDetails(th, rows, open, T, kind) {
  const cols = [
    'framework',
    'publication',
    'frameworkVersion',
    'identifier',
    'titleContent',
    'relation',
    'source',
    'locator',
    'review',
  ];
  const table = h(
    'table',
    { class: 'tbl' },
    h(
      'thead',
      {},
      h(
        'tr',
        {},
        cols.map((k) =>
          h(
            'th',
            {
              scope: 'col',
            },
            T(k),
          ),
        ),
      ),
    ),
    h(
      'tbody',
      {},
      rows.map((r) => refRow(r.evidence, T, kind, r.frameworkId)),
    ),
  );
  // The table is wide by nature (nine columns of sources). Instead of a horizontally scrolling box it opens
  // across the whole screen; closing or "Verkleinern" returns to the compact view in the threat.
  const openFull = () =>
    dialog({
      title: `${T('title')}: #${th.number} ${th.name}`,
      sub: T('intro'),
      size: 'full',
      body: h(
        'div',
        {
          class: 'rk-reftbl-full',
          role: 'region',
          'aria-label': T('tableAria'),
        },
        table,
      ),
      actions: [{ label: t('v2.risiko.detail.refShrink'), primary: true }],
    });
  return h(
    'div',
    { class: 'rk-refopen' },
    h(
      'button',
      { class: 'btn', type: 'button', 'data-probe': '', onclick: openFull },
      icon('expand', 13),
      T('title'),
      h('span', { class: 'count-b' }, String(rows.length)),
    ),
  );
}
const referenceCount = (th) =>
  M.referenceRows(th).length +
  M.externalReferences(th).reduce((n, group) => n + group.entries.length, 0);

/** References of an imported catalogue: the identifiers as text, marked as external and unreviewed. */
function externalReferencesBlock(groups) {
  if (!groups.length) return null;
  return h(
    'div',
    { class: 'stack-s', 'data-external-references': '' },
    h(
      'div',
      { class: 'callout info' },
      icon('info', 14),
      h('span', {}, t('v2.risiko.detail.externalRefs')),
    ),
    h(
      'div',
      { class: 'row' },
      groups.map(({ frameworkId, entries }) =>
        h(
          'span',
          { class: `chip fw fw-${frameworkId}` },
          h(
            'span',
            {},
            h('b', {}, `${fwName(frameworkId, M.TH.frameworkLabel(frameworkId, M.t))}:`),
            entries.map(({ text, href }, i) => [
              i ? '; ' : ' ',
              href ? h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, text) : text,
            ]),
          ),
        ),
      ),
    ),
  );
}
function referencesSection(th) {
  if (th.custom) {
    const own = Object.entries(th.mappings || {}).filter(([, v]) => (v || []).length);
    return section(
      'rk-referenzen',
      t('v2.risiko.detail.secReferences'),
      h(
        'div',
        { class: 'stack-s' },
        own.length
          ? h(
              'div',
              { class: 'row' },
              own.map(([k, v]) =>
                // Own mappings of a custom threat: framework colour, wrapping like the catalogue chips.
                h(
                  'span',
                  { class: `chip fw fw-${k}` },
                  `${fwName(k, M.TH.frameworkLabel(k, M.t))}: ${v.join('; ')}`,
                ),
              ),
            )
          : null,
        h('p', { class: 'muted' }, t('v2.risiko.detail.customNoRefs')),
      ),
    );
  }
  const rows = M.referenceRows(th);
  const external = M.externalReferences(th);
  const chips = M.frameworkChips(rows);
  const open = store.ui('risiko.refOpen', () => ({}));
  const appl = Object.entries(th.applicability || {}).flatMap(([fw, list]) =>
    (list || []).map((x) => ({ fw, ...x })),
  );
  const T = (k) => refLabel(k);
  const kind = (ev) =>
    ev.officialLabelKind === 'official-outcome-no-title'
      ? T('outcomeNoTitle')
      : ev.officialLabelKind === 'official-heading'
        ? T('officialHeading')
        : T('officialTitle');
  return section(
    'rk-referenzen',
    t('v2.risiko.detail.secReferences'),
    h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'row' },
        chips.length
          ? chips.map((c) =>
              h(
                'span',
                {
                  class: `chip fw fw-${c.fw}`,
                },
                h(
                  'span',
                  {},
                  h('b', {}, `${fwName(c.fw, c.label)}:`),
                  ` ${c.ids.map((id) => refId(c.fw, id)).join('; ')}`,
                ),
              ),
            )
          : // The hint only when the table below is empty as well; rows without a chip of their own
            // (detail-only frameworks) stay in the table and must not be contradicted.
            rows.length || external.length
            ? null
            : h('span', { class: 'muted' }, t('v2.risiko.detail.noVerifiedRefs')),
      ),
      rows.length ? refDetails(th, rows, open, T, kind) : null,
      externalReferencesBlock(external),
      appl.length
        ? h(
            'details',
            { class: 'disc' },
            h(
              'summary',
              {},
              t('v2.risiko.detail.applicability'),
              h('span', { class: 'count-b' }, String(appl.length)),
            ),
            h(
              'div',
              { class: 'disc-b' },
              h(
                'ul',
                { class: 'rk-appl' },
                appl.map((a) =>
                  h(
                    'li',
                    {},
                    h(
                      'b',
                      {},
                      `${fwName(a.fw, M.TH.frameworkLabel(a.fw, M.t))} ${deCite(a.clause)}`,
                    ),
                    ': ',
                    deText(pick(a.appliesWhen) || ''),
                  ),
                ),
              ),
            ),
          )
        : null,
    ),
  );
}
