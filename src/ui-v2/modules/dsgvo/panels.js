// DSGVO-Check · result panels shared by the workspace (right column tabs) and the full-width report.
// Verdict, checkpoints and recommendations, evidence (ROPA, obligations status), double regulation,
// progress by section.
import { h, icon, fmtDate } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { storedTextArea } from '../../lib/stored-text.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import {
  WP248,
  WP248_WEIGHTS,
  WP248_DSFA_THRESHOLD,
  WP248_DSFA_RECOMMEND,
  INDUSTRY_WEIGHT_MODS,
} from '../../../data/dsgvo/wp248-criteria.js';
import {
  GDPR_LEGAL_SOURCE_REFS,
  toGdprLegalCalendarDate,
} from '../../../data/dsgvo/legal-status.js';
import {
  dispText,
  tr,
  fb,
  artRef,
  citeText,
  secTag,
  qRef,
  secTitle,
  Q_BY_ID,
  qText,
  answerLabel,
  FLAGS,
  FLAG_BY_ID,
  activeTriggers,
  openQuestionKeepsReview,
  DSFA_LADDER,
  ladderIndex,
  DSFA_STATES,
  dsfaStateKey,
  riskLabel,
  riskTone,
  prioLabel,
  actionView,
  G,
  OB,
  OBL_REQS,
  ROLE_LABEL,
  APPLIC_LABEL,
  CONTROL_STATUS_OPTIONS,
  getGdprControl,
  GDPR_CONTROL_STATUS,
  obligationBlockCount,
  obligationBlockCountText,
  RO,
  ROPA_STATUS_LABEL,
  ropaField,
  crosswalkView,
  resolveMussListeTitle,
  resolveMussListeCitation,
  gdprNorm,
  overallProgress,
  finalizedNoteText,
  finalState,
  pctText,
  plausibilityView,
  obligationGaps,
  ownMeasureTitles,
} from './engine.js';
import {
  setControl,
  measureForFlag,
  settledMeasureForFlag,
  measureForRecommendation,
  createMeasure,
  rejectMeasure,
  canReject,
  removeMeasure,
} from './actions.js';

const jumpQ = (ctx, qid) => ctx.go(`dsgvo/bewertung?q=${encodeURIComponent(qid)}`);
// `wrap`: chips that carry a full answer label (trigger lists) may break onto a second line.
export const qChip = (ctx, qid, extra = '', wrap = false) => {
  const e = Q_BY_ID.get(qid);
  if (!e) return h('span', { class: 'chip mono' }, qid);
  return h(
    'button',
    {
      class: wrap ? 'chip mono wrap' : 'chip mono',
      type: 'button',
      title: t('v2.dsgvo.question.goTo', { question: qText(e.q) }),
      onclick: () => jumpQ(ctx, qid),
      'data-fk': `qc:${qid}:${extra}`,
    },
    qRef(e),
    extra ? h('span', { class: 'faint' }, extra) : null,
  );
};
const pillTone = { danger: 'bad', warning: 'warn', neutral: 'neutral', ok: 'ok' };

/**
 * Plausibility notes between sections (plausibility.js). Hints only: no lock, no changed answer,
 * no effect on the DPIA verdict. `secKey` limits the list to notes that involve that section.
 */
export function plausNotes(m, ctx, { secKey = null } = {}) {
  const notes = plausibilityView(m).filter((n) => !secKey || n.sections.includes(secKey));
  if (!notes.length) return null;
  return h(
    'div',
    { class: 'callout warn ds-plaus', role: 'note', 'data-plaus': String(notes.length) },
    icon('warn', 14),
    h(
      'div',
      { class: 'stack-s' },
      h('b', {}, t('v2.dsgvo.plaus.title')),
      h('span', {}, t('v2.dsgvo.plaus.intro')),
      h(
        'ul',
        { class: 'ds-plaus-l' },
        notes.map((n) =>
          h(
            'li',
            { 'data-plaus-rule': n.id },
            h('span', {}, `${n.text} ${n.reason} `),
            h(
              'span',
              { class: 'row ds-plaus-q' },
              n.qids.map((qid) => qChip(ctx, qid)),
              n.profile
                ? h(
                    'button',
                    { class: 'chip', type: 'button', onclick: () => ctx.go('system') },
                    t('v2.views.overview.toSystemInfo'),
                  )
                : null,
            ),
          ),
        ),
      ),
    ),
  );
}

/**
 * Short hyphenated words ("Muss-Liste", "must-list") never break at the hyphen: they are wrapped in
 * a no-wrap span. Longer compounds keep their break opportunity so narrow columns still wrap.
 */
export function keepHyphens(text) {
  const str = String(text ?? '');
  const out = [];
  let last = 0;
  for (const mt of str.matchAll(/(?<![\p{L}\d])[\p{L}\d]+(?:-[\p{L}\d]+)+/gu)) {
    if (mt[0].length > 16) continue;
    if (mt.index > last) out.push(str.slice(last, mt.index));
    out.push(h('span', { class: 'nw' }, mt[0]));
    last = mt.index + mt[0].length;
  }
  if (last < str.length) out.push(str.slice(last));
  return out;
}

// ── Banner (DSFA verdict) ─────────────────────────────────────────────────
export function dsfaBanner(m, { compact = false, fill = true, neutral = false } = {}) {
  const b = m.banner;
  const lines = [];
  // A label that already carries its own lead ("DSFA-Prüfung offen: Bitte prüfen …") stands without
  // the prefix "DSFA-Pflicht:", so the line never has two colons in a row.
  const ownLead = /^[^:]{3,60}:\s/.test(String(b.label || ''));
  lines.push(
    h(
      'div',
      { class: 'ds-banner-l' },
      ownLead ? null : h('b', {}, tr('gdpr.dsfaObligation', 'DSFA-Pflicht') + ': '),
      keepHyphens(b.label),
    ),
  );
  // Core statement: is the DSFA in place (minimum contents under Art. 35(7))?
  if (m.dsfa && !neutral)
    lines.push(h('div', { class: 'ds-banner-core' }, h('b', {}, m.dsfa.text)));
  if (!b.mussListe && b.citation)
    lines.push(h('div', { class: 'ds-banner-cit mono' }, artRef(b.citation)));
  const matches = Array.isArray(b.mussListeMatches) ? b.mussListeMatches : [];
  if (!b.mussListe && matches.length)
    lines.push(
      h(
        'div',
        { class: 'ds-banner-add' },
        h(
          'b',
          {},
          tr(
            'gdpr.muss.additionalMandatoryEvidence',
            fb('Zusätzlicher zwingender Pflichttatbestand', 'Additional mandatory trigger'),
          ) + ':',
        ),
      ),
    );
  for (const e of matches)
    lines.push(
      h(
        'div',
        {
          class: 'ds-banner-muss',
        },
        `${resolveMussListeCitation(e, lang())}: ${resolveMussListeTitle(e, lang())}`,
      ),
    );
  if (b.review) lines.push(mussReview(b.review, { compact: true }));
  // In the report the progress stands once, in its key figure; the banner leaves it out there.
  if (fill)
    lines.push(
      h(
        'div',
        { class: 'ds-banner-fill' },
        t('v2.dsgvo.banner.fill', { pct: m.breakdown.overallScore ?? 0 }),
      ),
    );
  const st = m.ev.status;
  if (st !== 'not-applicable' && st !== 'not-evaluated') {
    if (m.method.legalStatus)
      lines.push(h('div', { class: 'ds-banner-meth' }, icon('clock', 12), m.method.legalStatus));
    if (m.method.disabled)
      lines.push(h('div', { class: 'ds-banner-meth warn' }, m.method.disabled));
  }
  if (m.aiOn && st === 'required' && m.fria.applicable)
    lines.push(
      h(
        'div',
        { class: 'callout info', role: 'note' },
        icon('link', 14),
        h(
          'span',
          {},
          tr(
            'gdpr.friaNote',
            'Hochrisiko-KI erkannt: Prüfen Sie zusätzlich eine Grundrechte-Folgenabschätzung (FRIA) nach Art. 27 EU-KI-VO.',
          ),
        ),
      ),
    );
  if (m.aiOn && st === 'required' && !m.fria.applicable && m.fria.pending)
    lines.push(
      h(
        'div',
        { class: 'callout info', role: 'note' },
        icon('link', 14),
        h(
          'span',
          {},
          tr(
            'gdpr.friaPendingNote',
            'Ob zusätzlich eine FRIA erforderlich ist, hängt von einer noch offenen Frage im EU-KI-VO-Check ab.',
          ),
        ),
      ),
    );
  return h(
    'div',
    {
      // Without answers there is no verdict: the preview of the empty state stays neutral grey.
      class: `ds-banner tone-${neutral ? 'neutral' : b.tone}${compact ? ' compact' : ''}`,
      role: 'status',
      'aria-live': 'polite',
    },
    lines,
  );
}

export function mussReview(review, { compact = false } = {}) {
  if (!review) return null;
  const title = tr(
    'gdpr.muss.reviewTitle',
    fb('Prüfstand Art.-35(4)-Muss-Liste', 'Art. 35(4) must-list review status'),
  );
  const state = review.manualRequired
    ? tr(
        'gdpr.muss.manualReview',
        fb('Manuelle Prüfung der zuständigen Aufsichtsbehördenliste erforderlich', ''),
      )
    : review.complete
      ? tr(
          'gdpr.muss.reviewComplete',
          fb('Checkliste vollständig geprüft; Art. 35 Abs. 1 bleibt gesondert zu bewerten', ''),
        )
      : tr('gdpr.muss.reviewOpen', fb('Checklistenprüfung noch nicht vollständig', ''));
  const val =
    review.total > 0
      ? `${review.reviewed} / ${review.total}`
      : tr('gdpr.muss.reviewManualShort', fb('manuell', 'manual'));
  const tone = review.manualRequired || !review.complete ? 'warn' : 'neutral';
  return h(
    'div',
    {
      class: `ds-muss ${tone}${compact ? ' compact' : ''}`,
      role: 'group',
      'aria-label': title,
    },
    h('div', { class: 'spread' }, h('b', {}, title), h('span', { class: 'num' }, val)),
    review.total > 0
      ? h(
          'div',
          {
            class: `bar ${tone === 'warn' ? 'warn' : ''}`,
            role: 'progressbar',
            'aria-valuemin': '0',
            'aria-valuemax': String(review.total),
            'aria-valuenow': String(review.reviewed),
            'aria-label': `${title}: ${val}`,
          },
          h('i', { css: { width: `${Math.round((review.reviewed / review.total) * 100)}%` } }),
        )
      : null,
    h('div', { class: 'faint' }, state),
  );
}

// ── Verdict ───────────────────────────────────────────────────────────────
export function urteilPanel(m, ctx, { full = false } = {}) {
  const wrap = h('div', { class: 'stack' });
  const o = m.overall;
  // In the full report, progress, verdict banner and completion note already stand above.
  if (!full) urteilHead(wrap, m, ctx, o);
  return urteilBody(wrap, m, ctx);
}

function urteilHead(wrap, m, ctx, o) {
  wrap.append(
    h(
      'div',
      { class: 'ds-primary' },
      h(
        'div',
        { class: 'ds-ring', css: { '--p': o.percent + '%' } },
        h('b', { class: 'num' }, pctText(o.percent)),
      ),
      h(
        'div',
        { class: 'stack-s' },
        h('b', {}, tr('gdpr.complianceScore', fb('Bearbeitungsstand', 'Progress'))),
        h(
          'span',
          { class: 'num' },
          t('v2.dsgvo.verdict.answered', { answered: o.answered, total: o.total }),
        ),
        h(
          'span',
          { class: 'faint' },
          tr(
            'gdpr.assessmentProgressHint',
            fb('Anteil beantworteter zutreffender Fragen, keine Compliance-Note.', ''),
          ),
        ),
      ),
    ),
  );
  if (!m.answeredAny) {
    wrap.append(
      h(
        'div',
        { class: 'empty ds-empty' },
        icon('scale', 22),
        h('h3', {}, t('v2.dsgvo.verdict.none')),
        h('p', {}, t('v2.dsgvo.verdict.emptyText')),
        h(
          'button',
          { class: 'btn pri', type: 'button', onclick: () => jumpQ(ctx, 'scope-1') },
          t('v2.dsgvo.verdict.firstQuestion'),
        ),
      ),
    );
    // No preview of a verdict without answers (it would read like a result next to "Noch kein Urteil").
  } else {
    // The progress ring above already states the completion; the banner does not repeat it.
    wrap.append(dsfaBanner(m, { fill: false }));
    if (m.finalizedAt) wrap.append(finalNote(m));
  }
}

function urteilBody(wrap, m, ctx) {
  // The verdict in words first; how it comes about (stages, possible results, rule catalogues) sits
  // in one closed area "Wie das Urteil zustande kommt" instead of several technical blocks.
  if (m.answeredAny && m.explanation) wrap.append(h('p', { class: 'ds-expl' }, m.explanation));
  // WP248
  if (!outOfScope(m)) wrap.append(wp248Block(m, ctx));
  // Traffic light
  const rl = m.ev.riskLevel;
  wrap.append(
    h(
      'div',
      { class: 'ds-amp' },
      h(
        'div',
        { class: 'spread' },
        h('b', {}, tr('gdpr.riskTrafficLight', fb('Risiko-Ampel', 'Risk traffic light'))),
        h(
          'span',
          {
            class: `pill ${riskTone(rl) === 'ok' ? 'ok' : riskTone(rl) === 'neutral' ? 'neutral' : riskTone(rl)}`,
          },
          riskLabel(rl),
        ),
      ),
      h(
        'div',
        { class: 'ds-lamps', 'aria-hidden': 'true' },
        ['ok', 'medium', 'high'].map((k) =>
          h('span', { class: `lamp ${k}${riskTone(rl) === k ? ' on' : ''}` }),
        ),
      ),
      h(
        'span',
        { class: 'faint' },
        tr(
          'gdpr.riskTrafficLightHint',
          fb('Priorisierungssignal für Datenschutzrisiken, kein rechtliches Urteil.', ''),
        ),
      ),
      m.riskNotes.map((note) => h('span', { class: 'faint' }, note)),
    ),
  );
  wrap.append(howBlock(m, ctx));
  wrap.append(normCalendar());
  return wrap;
}

function howBlock(m, ctx) {
  const li = ladderIndex(m.ev.reason, m.ev.status);
  const cur = dsfaStateKey(m);
  return h(
    'details',
    { class: 'disc ds-how' },
    h('summary', {}, t('v2.dsgvo.how.title')),
    h(
      'div',
      { class: 'disc-b stack' },
      h(
        'div',
        { class: 'stack-s' },
        h('h4', {}, t('v2.dsgvo.ladder.title')),
        h(
          'ol',
          { class: 'ds-ladder' },
          DSFA_LADDER.map((l, i) =>
            h(
              'li',
              {
                class: i === li && m.answeredAny ? 'on' : '',
                'aria-current': i === li && m.answeredAny ? 'step' : null,
              },
              h('span', { class: 'faint num' }, l.stage),
              h('span', {}, l.label),
            ),
          ),
        ),
        h('p', { class: 'faint' }, t('v2.dsgvo.ladder.derived')),
      ),
      h(
        'div',
        { class: 'stack-s' },
        h('h4', {}, t('v2.dsgvo.states.title')),
        h(
          'p',
          { class: 'faint' },
          tr(
            'gdpr.dpiaHint',
            fb(
              'Hinweis nach Art. 35/WP248; nationale Positiv-/Negativlisten nach Art. 35(4)/(5) zusätzlich prüfen.',
              '',
            ),
          ),
        ),
        h(
          'ul',
          { class: 'ds-states' },
          DSFA_STATES.map((s) =>
            h(
              'li',
              { class: cur === s.key && m.answeredAny ? 'on' : '' },
              cur === s.key && m.answeredAny
                ? h('span', { class: `pill ${pillTone[s.tone]}` }, t('v2.dsgvo.state.current'))
                : h('span', { class: `ds-dot tone-${s.tone}`, 'aria-hidden': 'true' }),
              h('span', {}, keepHyphens(s.label())),
            ),
          ),
        ),
      ),
      flagCatalogue(m, ctx),
      ruleCatalogue(m),
    ),
  );
}

export function finalNote(m) {
  const text = finalizedNoteText(m.g, m.overall.percent);
  const fs = finalState(m, Number(store.ui('dsgvo', {}).editedAfterFinal || 0));
  const { byProgress, byAnswers, edits, open, levelThen } = fs;
  // Answered completely, and still the answers leave open whether a DPIA is required.
  const reviewOpen = !fs.changed && !open && m.ev.status === 'review-required';
  const differs = fs.changed || open > 0 || Boolean(levelThen);
  const changed = differs || reviewOpen;
  // Unchanged since completion: the date is enough; the percentage already stands in the progress.
  const line = differs ? text : t('v2.dsgvo.final.doneOn', { date: fmtDate(m.g.finalizedAt) });
  return h(
    'div',
    { class: `callout ${changed ? 'warn' : 'ok'}` },
    icon(changed ? 'warn' : 'check', 14),
    h(
      'div',
      { class: 'stack-s' },
      h(
        'b',
        {},
        // Same state as rail and overview card (finalState): a change after the completion
        // never stands under the heading "Bewertung abgeschlossen".
        fs.changed
          ? t('v2.dsgvo.nav.changedSinceFinal')
          : open > 0
            ? t('v2.dsgvo.final.withOpenTitle')
            : reviewOpen
              ? t('v2.dsgvo.final.reviewTitle')
              : tr('gdpr.assessmentComplete', 'Bewertung abgeschlossen'),
      ),
      h('span', {}, line),
      reviewOpen ? h('span', {}, t('v2.dsgvo.final.reviewOpen')) : null,
      levelThen
        ? h(
            'span',
            {},
            t('v2.dsgvo.final.rulesChanged', {
              then: riskLabel(levelThen),
              now: riskLabel(m.ev.riskLevel),
            }),
          )
        : null,
      open > 0
        ? h(
            'span',
            {},
            t(
              `v2.dsgvo.final.${openQuestionKeepsReview(m.flat) ? 'openReview' : 'openRest'}.${open === 1 ? 'one' : 'other'}`,
              { n: open },
            ),
          )
        : null,
      // Changed without a different percentage: finalizedNoteText already says "Seitdem geändert"
      // when answers differ from the stored fingerprint; the session count only adds the number.
      fs.changed && !byProgress && !byAnswers
        ? h(
            'span',
            {},
            tr(
              'gdpr.assessmentCompleteChanged',
              'Seitdem geändert: Bitte schließen Sie die Bewertung erneut ab.',
            ),
          )
        : null,
      fs.changed && !byProgress && edits > 0
        ? h(
            'span',
            { class: 'faint' },
            t(edits > 1 ? 'v2.dsgvo.final.edits.other' : 'v2.dsgvo.final.edits.one', { n: edits }),
          )
        : null,
    ),
  );
}

function wp248Block(m, ctx) {
  const industry = m.flat['scope-industry'] || 'none';
  const mods = INDUSTRY_WEIGHT_MODS[industry] || {};
  const count = m.ev.criteria.length;
  const statusText = {
    yes: t('v2.dsgvo.wp.yes'),
    derived: t('v2.dsgvo.wp.derived'),
    no: t('v2.dsgvo.wp.no'),
    na: t('v2.dsgvo.wp.na'),
    open: t('v2.dsgvo.state.open'),
  };
  return h(
    'div',
    { class: 'ds-wp' },
    h(
      'div',
      { class: 'spread' },
      h('b', {}, tr('gdpr.wp248Criteria', fb('WP248-Risikokriterien', 'WP248 risk criteria'))),
      h('span', { class: 'pill accent num' }, `${count} / 9`),
    ),
    h(
      'span',
      { class: 'faint' },
      tr('gdpr.wp248Hint', fb('Risikokriterien für die DSFA-Relevanz, kein Behörden-Score.', '')),
    ),
    h(
      'table',
      { class: 'tbl ds-wp-t' },
      h(
        'thead',
        {},
        h(
          'tr',
          {},
          h('th', {}, t('v2.dsgvo.wp.colCriterion')),
          h('th', {}, t('v2.dsgvo.wp.colStatus')),
          h('th', { title: t('v2.dsgvo.wp.colWeightTitle') }, t('v2.dsgvo.wp.colWeight')),
        ),
      ),
      h(
        'tbody',
        {},
        m.wpRows.map((r, i) => {
          const c = WP248[i];
          const w = WP248_WEIGHTS[c.id] ?? 0;
          const mod = mods[c.id] || 0;
          return h(
            'tr',
            { class: r.status === 'yes' || r.status === 'derived' ? 'on' : '' },
            // Criterion by name; the code (C1 … C9) is no label.
            h('td', {}, t(c.labelKey) || c.label),
            h(
              'td',
              {},
              h(
                'span',
                {
                  class: `pill ${r.status === 'yes' || r.status === 'derived' ? 'warn' : r.status === 'open' ? 'none' : 'neutral'}`,
                },
                statusText[r.status] || r.status,
              ),
              r.derivedFrom?.length
                ? h(
                    'span',
                    { class: 'row', css: { marginTop: '3px' } },
                    r.derivedFrom.map((q) => qChip(ctx, q)),
                  )
                : null,
            ),
            h(
              'td',
              { class: 'num' },
              String(w),
              mod ? h('span', { class: 'faint' }, ` +${mod}`) : null,
            ),
          );
        }),
      ),
    ),
    h(
      'div',
      { class: 'ds-wp-score' },
      h(
        'span',
        {},
        `${t('v2.dsgvo.wp.score')} `,
        h('b', { class: 'num' }, String(m.ev.dpia.wpScore ?? 0)),
      ),
      h(
        'span',
        { class: 'faint' },
        t('v2.dsgvo.wp.thresholds', {
          recommend: WP248_DSFA_RECOMMEND,
          threshold: WP248_DSFA_THRESHOLD,
        }),
      ),
      // The industry adds a surcharge to single criteria; the surcharge stands in the weight column.
      h(
        'span',
        { class: 'faint ds-wp-industry' },
        t('v2.dsgvo.wp.industry'),
        qChip(
          ctx,
          'scope-industry',
          ' ' +
            (answerLabel(Q_BY_ID.get('scope-industry').q, m.flat['scope-industry']) ||
              t('v2.dsgvo.wp.industryNone')),
        ),
        Object.values(mods).some(Boolean)
          ? t('v2.dsgvo.wp.industryMods')
          : t('v2.dsgvo.wp.industryNoMods'),
      ),
    ),
  );
}

// Dated legal sources: in date order; an entry dated in the future reads "anwendbar ab …", never
// "anwendbar". The calendar is a dated selection of the checked sources counted in the verdict
// ("Rechtsstand: n Quellen"), which the note under the list says.
function normCalendar() {
  const entries = (
    gdprNorm.listGdprNormEntries
      ? gdprNorm.listGdprNormEntries()
      : Object.values(gdprNorm.GDPR_NORM_CALENDAR)
  )
    .slice()
    .sort((a, b) => String(a.date).localeCompare(String(b.date)));
  const today = toGdprLegalCalendarDate();
  const statusText = (e) => {
    if (String(e.date) > today)
      return t('v2.dsgvo.norm.from', { date: fmtDate(`${e.date}T12:00:00`) });
    const s = gdprNorm.GDPR_NORM_STATUS[e.status];
    return (lang() === 'en' ? s?.labelEn : s?.labelDe) || e.status;
  };
  const titleOf = (e) => {
    const k = `v2.dsgvo.norm.entry.${e.key}`;
    const v = t(k);
    return v && v !== k ? v : lang() === 'en' ? e.titleEn || e.titleDe : e.titleDe;
  };
  return h(
    'details',
    { class: 'disc' },
    h('summary', {}, t('v2.dsgvo.norm.title', { n: entries.length })),
    h(
      'div',
      { class: 'disc-b stack-s' },
      h(
        'ul',
        { class: 'ds-norm' },
        entries.map((e) =>
          h(
            'li',
            { class: String(e.date) > today ? 'next' : '' },
            h('span', { class: 'faint num' }, fmtDate(`${e.date}T12:00:00`)),
            h(
              'span',
              {},
              dispText(titleOf(e)),
              h('small', { class: 'faint' }, `, ${artRef(e.article)}, ${statusText(e)}`),
            ),
          ),
        ),
      ),
      h(
        'p',
        { class: 'faint' },
        t('v2.dsgvo.norm.note', { n: entries.length, total: GDPR_LEGAL_SOURCE_REFS.length }),
      ),
    ),
  );
}

// ── Checkpoints and recommendations ───────────────────────────────────────
export function pruefPanel(m, ctx, state) {
  const wrap = h('div', { class: 'stack' });
  // Only the checkpoints: background signals are internal rule state (they stay visible in the rule
  // catalogue under "Wie das Urteil zustande kommt"), so list and counters say the same.
  const shown = m.checkpoints.map((id) => ({ id, live: true }));
  wrap.append(
    h(
      'div',
      { class: 'spread' },
      h(
        'h3',
        {},
        `${tr('gdpr.complianceFlags', fb('Datenschutz-Prüfpunkte', 'Privacy checkpoints'))} (${m.checkpoints.length})`,
      ),
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          onclick: () => ctx.go('massnahmen'),
        },
        icon('checkSq', 12),
        tr('measures.action.viewRegister', fb('Maßnahmen-Register öffnen', '')),
      ),
    ),
  );
  wrap.append(
    h(
      'p',
      { class: 'faint' },
      tr(
        'gdpr.privacyCheckpointsHint',
        fb(
          'Diese Punkte zeigen, welche Datenschutzthemen Aufmerksamkeit brauchen. Sie sind keine Fehlermeldungen.',
          '',
        ),
      ),
    ),
  );
  if (!shown.length)
    wrap.append(
      h(
        'p',
        { class: 'muted' },
        m.answeredAny ? t('v2.dsgvo.flags.emptySelection') : t('v2.dsgvo.flags.emptyNoAnswers'),
      ),
    );
  // A link to a checkpoint (from a measure, for example) that the answers no longer raise.
  const asked = ctx.params?.flag;
  const gone = asked && !m.checkpoints.includes(asked) ? FLAG_BY_ID.get(asked) : null;
  if (gone?.live && m.answeredAny)
    wrap.append(
      h(
        'div',
        { class: 'callout info' },
        icon('info', 14),
        h('span', {}, t('v2.dsgvo.flags.gone', { title: gone.label })),
      ),
    );
  const list = h('ul', { class: 'ds-flags' });
  for (const x of shown) {
    const f = FLAG_BY_ID.get(x.id) || {
      id: x.id,
      label: x.id,
      triggers: [],
      ampel: 'low',
    };
    const label = f.label;
    const trig = activeTriggers(f, m.flat);
    const meas = measureForFlag(x.id);
    list.append(
      h(
        'li',
        {
          class: `ds-flag${state.hiFlag === x.id ? ' hi' : ''}`,
          id: `ds-flag-${x.id}`,
        },
        h(
          'div',
          { class: 'spread' },
          h('b', {}, label),
          h(
            'span',
            { class: 'row-nw' },
            h(
              'span',
              {
                class: `pill ${x.live ? 'warn' : 'info'}`,
                title: x.live ? t('v2.dsgvo.flags.liveTitle') : t('v2.dsgvo.flags.internalTitle'),
              },
              x.live ? t('v2.dsgvo.flag.checkpoint') : t('v2.dsgvo.flag.internal'),
            ),
            f.ampel !== 'low'
              ? h(
                  'span',
                  { class: `pill ${f.ampel}`, title: t('v2.dsgvo.flags.ampelTitle') },
                  t('v2.dsgvo.flags.ampel', { level: riskLabel(f.ampel) }),
                )
              : null,
          ),
        ),
        h(
          'div',
          { class: 'row' },
          trig.length
            ? [
                h('span', { class: 'faint' }, t('v2.dsgvo.flags.triggeredBy')),
                trig.map((tg) =>
                  qChip(ctx, tg.qid, ' = ' + answerLabel(Q_BY_ID.get(tg.qid).q, tg.ans), true),
                ),
              ]
            : h('span', { class: 'faint' }, t('v2.dsgvo.flags.derivedEngine')),
        ),
        x.live ? null : null,
        x.live ? measureActions(ctx, x.id, label, meas) : null,
      ),
    );
  }
  wrap.append(list);
  wrap.append(h('p', { class: 'faint' }, t('v2.dsgvo.flags.registerNote')));
  // Recommendations
  const { items } = m.recs;
  wrap.append(
    h(
      'h3',
      {},
      `${tr('gdpr.actionRecs', fb('Handlungsempfehlungen', 'Action recommendations'))} (${items.length})`,
    ),
    h(
      'p',
      { class: 'faint' },
      tr(
        'gdpr.actionPriorityHint',
        fb(
          'Die Priorität beschreibt die empfohlene Bearbeitungsreihenfolge, nicht automatisch die rechtliche Schwere.',
          '',
        ),
      ),
    ),
  );
  const recs = h('ul', { class: 'ds-recs' });
  for (const a of items) recs.append(recItem(a, ctx));
  if (!items.length)
    recs.append(
      h(
        'li',
        { class: 'muted' },
        tr(
          'gdpr.noActionsYet',
          fb(
            'Noch keine spezifischen Empfehlungen. Beantworten Sie weitere Fragen, um maßgeschneiderte Handlungsempfehlungen zu erhalten.',
            '',
          ),
        ),
      ),
    );
  wrap.append(recs);
  return wrap;
}

function flagCatalogue(m, ctx) {
  return h(
    'details',
    { class: 'disc' },
    h('summary', {}, t('v2.dsgvo.flags.catalogTitle', { n: FLAGS.length })),
    h(
      'div',
      { class: 'disc-b' },
      h(
        'ul',
        { class: 'ds-cat' },
        FLAGS.map((f) => {
          const on =
            m.ev.flags.has(f.id) || (f.id === 'dsfa-required' && m.ev.status === 'required');
          return h(
            'li',
            { class: on ? 'on' : '' },
            h(
              'span',
              { class: `pill ${on ? 'warn' : 'none'}` },
              on ? t('v2.dsgvo.flag.active') : t('v2.dsgvo.flag.inactive'),
            ),
            h(
              'span',
              { class: 'ds-cat-n' },
              keepHyphens(f.label),
              h(
                'small',
                { class: 'faint' },
                `, ${t(f.live ? 'v2.dsgvo.flag.kindCheckpoint' : 'v2.dsgvo.flag.kindInternal')}`,
              ),
            ),
            h(
              'span',
              { class: 'row ds-cat-t' },
              // Trigger chips name the answer that WOULD raise the signal, not the current answer.
              f.triggers.length
                ? [
                    h('small', { class: 'faint' }, t('v2.dsgvo.flags.raisedWhen')),
                    f.triggers
                      .slice(0, 4)
                      .map((tg) =>
                        qChip(
                          ctx,
                          tg.qid,
                          ' = ' + answerLabel(Q_BY_ID.get(tg.qid).q, tg.ans),
                          true,
                        ),
                      ),
                  ]
                : h('small', { class: 'faint' }, t('v2.dsgvo.flags.derived')),
              f.triggers.length > 4
                ? h('small', { class: 'faint' }, ` +${f.triggers.length - 4}`)
                : null,
            ),
          );
        }),
      ),
    ),
  );
}

function ruleCatalogue(m) {
  const activeSet = new Set(m.ev.actions);
  return h(
    'details',
    { class: 'disc' },
    h('summary', {}, t('v2.dsgvo.rules.title', { n: G.ACTIONS.length })),
    h(
      'div',
      { class: 'disc-b' },
      h(
        'ul',
        { class: 'ds-cat' },
        G.ACTIONS.map((a) => {
          const v = actionView(a);
          const on = activeSet.has(a);
          return h(
            'li',
            { class: on ? 'on' : '' },
            h(
              'span',
              { class: `pill ${on ? 'warn' : 'none'}` },
              on ? t('v2.dsgvo.rules.applies') : t('v2.dsgvo.rules.notApplies'),
            ),
            h(
              'span',
              { class: 'ds-cat-n' },
              v.title,
              h('small', { class: 'faint' }, `, ${prioLabel(v.priority)}, ${v.ref}`),
            ),
          );
        }),
      ),
    ),
  );
}

function recItem(a, ctx) {
  const titles = ownMeasureTitles(a);
  return h(
    'li',
    { class: 'ds-rec' },
    h(
      'span',
      {
        class: `pill ${a.priority === 'high' ? 'high' : a.priority === 'medium' ? 'medium' : 'low'}`,
      },
      prioLabel(a.priority),
    ),
    h(
      'div',
      { class: 'stack-s grow' },
      h('b', {}, a.title),
      h('span', {}, citeText(a.desc)),
      h('span', { class: 'mono faint' }, a.ref),
      titles ? measureActions(ctx, null, a.title, measureForRecommendation(titles), titles) : null,
    ),
  );
}

const openMeasure = (ctx, meas) =>
  h(
    'button',
    {
      class: 'btn s',
      type: 'button',
      onclick: () => ctx.go(`massnahmen?m=${encodeURIComponent(meas.id)}`),
    },
    icon('link', 12),
    t('measures.action.openMeasure') || 'Maßnahme öffnen',
  );

/** Measure of a checkpoint, or of a recommendation without one (`flagId` null, `titles` its names). */
function measureActions(ctx, flagId, label, meas, titles) {
  const box = h('div', { class: 'row' });
  const settled = !meas && flagId ? settledMeasureForFlag(flagId) : null;
  if (settled) {
    box.append(
      openMeasure(ctx, settled),
      h(
        'span',
        { class: 'faint' },
        t('v2.dsgvo.flags.settled', { status: t(`measures.status.${settled.status}`) }),
      ),
    );
    return box;
  }
  if (!meas) {
    box.append(
      h(
        'button',
        {
          class: 'btn s',
          type: 'button',
          'data-fk': `mc:${flagId || label}`,
          onclick: () => {
            const r = createMeasure(flagId, label, titles);
            ctx.toast(
              r.duplicate ? t('measures.toast.duplicateHint') : t('measures.toast.created'),
              {
                saved: true,
                kind: r.duplicate ? 'info' : 'success',
                undo: r.duplicate ? null : () => removeMeasure(r.measure.id),
              },
            );
          },
        },
        icon('plus', 12),
        t('measures.action.create') || 'Maßnahme anlegen',
      ),
    );
  } else {
    box.append(openMeasure(ctx, meas));
    if (canReject(meas))
      box.append(
        h(
          'button',
          {
            class: 'btn s ghost danger',
            type: 'button',
            'data-probe': '',
            onclick: () =>
              ctx.confirm({
                title: t('measures.action.rejectDlgTitle') || 'Maßnahme verwerfen?',
                text: t('measures.action.rejectDlgBody', { title: label }),
                confirmLabel: t('measures.action.reject') || 'Verwerfen',
                danger: true,
                onConfirm: () => {
                  if (rejectMeasure(meas.id, label))
                    ctx.toast(t('measures.toast.rejected') || 'Maßnahme verworfen.', {});
                  else
                    ctx.toast(t('measures.plannedRemove.toastConflict') || 'Konflikt', {
                      kind: 'error',
                    });
                },
              }),
          },
          t('measures.action.reject') || 'Verwerfen',
        ),
      );
  }
  return box;
}

// ── Evidence: ROPA + obligations status ───────────────────────────────────
/** Outside the scope of the GDPR there is nothing to evidence: one notice instead of empty counters. */
export const outOfScope = (m) => m.ev.status === 'not-applicable';
export const outOfScopeNote = () =>
  h('div', { class: 'callout neutral' }, icon('info', 14), h('span', {}, tr('gdpr.outOfScope')));

export function nachweisPanel(m, ctx, state) {
  return h('div', { class: 'stack' }, ropaBlock(m, ctx), oblBlock(m, ctx, state));
}

export function ropaBlock(m, ctx, { heading = true } = {}) {
  const p = m.ropa;
  const title = tr('gdpr.ropa.title', fb('Verzeichnis von Verarbeitungstätigkeiten (Art. 30)', ''));
  const box = h('section', { class: 'stack-s ds-ropa', 'aria-label': title });
  if (outOfScope(m)) {
    box.append(heading ? h('h3', {}, title) : '', outOfScopeNote());
    return box;
  }
  if (!p || p.regime === 'unresolved') {
    box.append(
      heading ? h('h3', {}, title) : '',
      h(
        'div',
        { class: 'callout neutral' },
        icon('info', 14),
        h(
          'div',
          { class: 'stack-s' },
          h(
            'span',
            {},
            tr(
              'gdpr.ropa.roleUnresolved',
              fb('Die Rolle nach Art. 4 Nr. 7 ist noch nicht bestimmt.', ''),
            ),
          ),
          h('span', {}, qChip(ctx, 'rolle-1', ` ${t('v2.dsgvo.role.determine')}`)),
        ),
      ),
    );
    return box;
  }
  const s = p.summary;
  box.append(
    h(
      'div',
      { class: heading ? 'spread' : 'row' },
      heading ? h('h3', {}, title) : null,
      h(
        'span',
        { class: 'row-nw' },
        heading
          ? h(
              'span',
              { class: 'pill neutral num', title: t('v2.dsgvo.ropa.coverageTitle') },
              t('v2.dsgvo.ropa.coverage', { n: s.coverage }),
            )
          : null,
        h(
          'span',
          { class: 'pill accent num', title: t('v2.dsgvo.ropa.signalTitle') },
          t('v2.dsgvo.ropa.signal', { n: s.signalCoverage }),
        ),
      ),
    ),
  );
  box.append(
    h(
      'p',
      { class: 'faint' },
      tr(
        'gdpr.ropa.hint',
        fb('Aus den Assessment-Antworten abgeleiteter Rohbau je Pflichtangabe.', ''),
      ),
    ),
  );
  if (s.coverage === 0)
    box.append(
      h(
        'div',
        { class: 'callout info' },
        icon('info', 14),
        h('span', {}, t('v2.dsgvo.ropa.zeroHint')),
      ),
    );
  box.append(
    h(
      'div',
      { class: 'row' },
      h(
        'span',
        { class: 'pill accent' },
        p.regime === 'art30-2'
          ? tr('gdpr.ropa.regimeProcessor', fb('Art. 30 Abs. 2 (Auftragsverarbeiter)', ''))
          : tr('gdpr.ropa.regimeController', fb('Art. 30 Abs. 1 (Verantwortlicher)', '')),
      ),
      s.registerDeclared
        ? null
        : h(
            'span',
            { class: 'pill warn' },
            tr(
              'gdpr.ropa.notDeclared',
              fb(
                'Die Verarbeitung ist laut Assessment noch nicht im Verzeichnis erfasst (Art. 30).',
                '',
              ),
            ),
          ),
    ),
  );
  const ul = h('ul', { class: 'ds-ropa-l' });
  for (const f of p.fields) {
    const lf = ropaField(f);
    ul.append(
      h(
        'li',
        { class: `st-${f.status}` },
        h(
          'div',
          { class: 'spread' },
          h('b', {}, lf.label || f.id),
          h(
            'span',
            {
              class: `pill ${f.status === 'documented' ? 'ok' : f.status === 'partial' ? 'accent' : f.status === 'gap' ? 'warn' : 'neutral'}`,
            },
            ROPA_STATUS_LABEL[f.status]?.() || f.status,
          ),
        ),
        h('span', { class: 'mono faint' }, artRef(f.article)),
        lf.value ? h('span', {}, citeText(lf.value)) : null,
        lf.note ? h('span', { class: 'faint' }, citeText(lf.note)) : null,
        (f.sourceAnswers || []).length
          ? h(
              'span',
              { class: 'row' },
              h('small', { class: 'faint' }, t('v2.dsgvo.ropa.from')),
              f.sourceAnswers.map((q) => qChip(ctx, q)),
            )
          : null,
      ),
    );
  }
  box.append(ul);
  const other = RO.buildRopaProjection(
    { 'rolle-1': p.regime === 'art30-2' ? 'controller' : 'processor' },
    {},
  );
  box.append(
    h(
      'details',
      { class: 'disc' },
      h(
        'summary',
        {},
        t('v2.dsgvo.ropa.otherTitle', {
          regime:
            p.regime === 'art30-2'
              ? t('v2.dsgvo.ropa.regimeController')
              : t('v2.dsgvo.ropa.regimeProcessor'),
        }),
      ),
      h(
        'ul',
        { class: 'disc-b ds-bul' },
        other.fields
          .filter((f) => !p.fields.some((x) => x.id === f.id))
          .map((f) => h('li', {}, `${artRef(f.article)}: ${ropaField(f).label || f.id}`)),
        other.fields.filter((f) => p.fields.some((x) => x.id === f.id)).length
          ? h('li', { class: 'faint' }, t('v2.dsgvo.ropa.otherRest'))
          : null,
      ),
    ),
  );
  return box;
}

export function oblBlock(m, ctx, state, { heading = true } = {}) {
  const title = tr('gdpr.obl.title', fb('Pflichtenstand nach Rolle', 'Obligations by role'));
  const box = h('section', { class: 'stack-s ds-obl', 'aria-label': title });
  if (outOfScope(m)) {
    box.append(heading ? h('h3', {}, title) : '', outOfScopeNote());
    return box;
  }
  if (!m.role) {
    box.append(
      heading ? h('h3', {}, title) : '',
      h(
        'div',
        { class: 'callout neutral' },
        icon('info', 14),
        h(
          'div',
          { class: 'stack-s' },
          h(
            'span',
            {},
            tr(
              'gdpr.obl.roleUnresolved',
              fb('Bestimmen Sie zuerst die Rolle nach Art. 4 Nr. 7.', ''),
            ),
          ),
          h('span', {}, qChip(ctx, 'rolle-1', ` ${t('v2.dsgvo.role.determine')}`)),
        ),
      ),
    );
    box.append(oblCatalogue(m));
    return box;
  }
  const s = m.oblSummary;
  const onlyOpen = Boolean(state.oblOpen);
  if (heading)
    box.append(
      h(
        'div',
        { class: 'spread' },
        h('h3', {}, title),
        h(
          'span',
          { class: 'pill accent num', title: t('v2.dsgvo.obl.coverageTitle') },
          pctText(s.coverage),
        ),
      ),
    );
  box.append(
    h(
      'p',
      { class: 'faint' },
      tr(
        'gdpr.obl.hint',
        fb(
          'Rollenbasierter Prüfkatalog: Die konkrete Anwendbarkeit ist je Pflicht zu bewerten.',
          '',
        ),
      ),
    ),
  );
  box.append(
    h(
      'div',
      { class: 'row' },
      h(
        'span',
        { class: 'num' },
        t('v2.dsgvo.obl.roleCount', {
          role: ROLE_LABEL[m.role](),
          n: s.evidencedFulfilled,
          total: s.applicable,
        }),
      ),
      s.missingEvidence.length
        ? h(
            'span',
            { class: 'pill warn' },
            tr(
              'gdpr.obl.missingSummary',
              fb('{n} als erfüllt gemeldete Pflichten ohne Nachweis.', ''),
              { n: s.missingEvidence.length },
            ),
          )
        : null,
    ),
  );
  if (!s.evidencedFulfilled)
    box.append(
      h(
        'div',
        { class: 'callout info' },
        icon('info', 14),
        h('span', {}, t('v2.dsgvo.obl.zeroHint')),
      ),
    );
  box.append(
    h(
      'label',
      { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: onlyOpen ? true : null,
        'data-fk': 'obl-open',
        onchange: (e) => {
          state.oblOpen = e.target.checked;
          state.redraw?.();
        },
      }),
      t('v2.dsgvo.obl.onlyOpen'),
    ),
  );
  const opts = CONTROL_STATUS_OPTIONS();
  // The view is rendered again with every entry: a block stays as the user left it.
  const opened = store.ui('dsgvo.obl', {});
  for (const blk of OB.obligationsForRole(m.role)) {
    const ap = OB.resolveGdprObligationApplicability(blk, m.flat);
    const reqs =
      ap === 'not-applicable'
        ? []
        : blk.requirements.filter(
            (r) =>
              !onlyOpen ||
              getGdprControl(m.compliance, r.controlId).status !== GDPR_CONTROL_STATUS.fulfilled,
          );
    // Same count as the role line and the PDF: relevant requirements, evidenced only.
    const { done, total } = obligationBlockCount(m.compliance, blk);
    const gaps = ap === 'not-applicable' ? [] : obligationGaps(m, blk);
    const det = h(
      'details',
      {
        class: 'disc ds-blk',
        open:
          (opened[blk.id] ?? (ap !== 'not-applicable' && (done < total || gaps.length > 0))) || null,
      },
      h(
        'summary',
        {},
        h(
          'span',
          { class: 'grow' },
          tr(blk.titleKey, blk.title),
          ' ',
          h('span', { class: 'mono faint' }, artRef(blk.article)),
        ),
        h(
          'span',
          {
            class: `pill ${ap === 'applicable' ? 'accent' : ap === 'not-applicable' ? 'neutral' : 'warn'}`,
          },
          APPLIC_LABEL[ap](),
        ),
        ap === 'not-applicable'
          ? null
          : h('span', { class: 'faint num' }, obligationBlockCountText(m.compliance, blk, t)),
        gaps.length ? h('span', { class: 'pill warn' }, t('v2.dsgvo.obl.gapPill', { n: gaps.length })) : null,
      ),
      h(
        'div',
        { class: 'disc-b stack-s' },
        h(
          'p',
          { class: 'faint' },
          catText(`block.${blk.id}.summary`, tr(blk.summaryKey, blk.summary)),
        ),
        gaps.length
          ? h(
              'div',
              { class: 'callout warn' },
              icon('warn', 14),
              h(
                'div',
                { class: 'stack-s' },
                h('span', {}, t('v2.dsgvo.obl.gap', { n: gaps.length })),
                h(
                  'span',
                  { class: 'row' },
                  gaps.map((flag) =>
                    h(
                      'button',
                      {
                        class: 'chip wrap',
                        type: 'button',
                        onclick: () => ctx.go(`dsgvo/bewertung?flag=${encodeURIComponent(flag)}`),
                      },
                      FLAG_BY_ID.get(flag).label,
                    ),
                  ),
                ),
              ),
            )
          : null,
        reqs.map((r) => reqRow(m, ctx, r, opts)),
      ),
    );
    det.addEventListener('toggle', () => {
      opened[blk.id] = det.open;
    });
    box.append(det);
  }
  box.append(oblCatalogue(m));
  return box;
}

// Catalogue texts the shared data holds in German only (summaries, evidence labels, placeholders):
// read from i18n/ui-v2/dsgvo-catalog.js so English is complete; catalogue value as fallback.
function catText(path, fallback) {
  const key = `v2.dsgvo.oblCat.${path}`;
  const v = t(key);
  return v && v !== key ? v : fallback || '';
}

function reqRow(m, ctx, r, opts) {
  const c = getGdprControl(m.compliance, r.controlId);
  const name = `ctl-${r.controlId}`;
  const missing = c.status === GDPR_CONTROL_STATUS.fulfilled && r.evidence && !c.evidence.trim();
  return h(
    'div',
    { class: `ds-req st-${c.status}` },
    h('div', { class: 'row-nw' }, h('span', { class: 'mono faint' }, artRef(r.article)), null),
    h('div', {}, tr(r.textKey, r.text)),
    h(
      'fieldset',
      {
        class: 'seg ds-seg-s',
        'aria-label': `${tr('gdpr.obl.statusLabel', 'Status')}: ${tr(r.textKey, r.text)}`,
      },
      opts.map(([v, l]) =>
        h(
          'label',
          { class: c.status === v ? 'on' : '', 'data-st': v },
          h('input', {
            type: 'radio',
            name,
            value: v,
            checked: c.status === v ? true : null,
            'data-fk': `ctl:${r.controlId}:${v}`,
            onchange: () => setControl(r.controlId, { status: v }),
          }),
          l,
        ),
      ),
    ),
    r.evidence
      ? h(
          'div',
          { class: 'field' },
          h('label', { for: `${name}-ev` }, catText(`req.${r.controlId}.label`, r.evidence.label)),
          // Textarea, not input: long placeholders wrap instead of being cut off.
          storedTextArea({
            class: 'input ds-ev',
            id: `${name}-ev`,
            rows: '2',
            'data-fk': `ev:${r.controlId}`,
            placeholder: catText(`req.${r.controlId}.placeholder`, r.evidence.placeholder),
            value: c.evidence,
            path: 'gdpr.compliance',
            write: (evidence) => setControl(r.controlId, { evidence }),
          }),
        )
      : h('span', { class: 'faint' }, t('v2.dsgvo.obl.noEvidenceField')),
    missing
      ? h(
          'div',
          { class: 'callout warn' },
          icon('warn', 14),
          h(
            'span',
            {},
            tr('gdpr.obl.evidenceMissing', fb('Als erfüllt markiert, aber ohne Nachweis.', '')),
          ),
        )
      : null,
    c.updatedAt
      ? h(
          'span',
          { class: 'faint' },
          t('v2.dsgvo.obl.lastChanged', {
            date: fmtDate(c.updatedAt, { dateStyle: 'medium', timeStyle: 'short' }),
          }),
        )
      : null,
  );
}

function oblCatalogue(m) {
  const roleTag = (rs) => rs.map((r) => ROLE_LABEL[r]?.()).join(', ');
  return h(
    'details',
    { class: 'disc' },
    h(
      'summary',
      {},
      t('v2.dsgvo.obl.catalogTitle', {
        blocks: OB.GDPR_OBLIGATIONS.length,
        reqs: OBL_REQS.length,
      }),
    ),
    h(
      'div',
      { class: 'disc-b stack-s' },
      h('p', { class: 'faint' }, t('v2.dsgvo.obl.catalogHint')),
      OB.GDPR_OBLIGATIONS.map((b) =>
        h(
          'div',
          { class: 'ds-catblk' },
          // Title and article on the first line, the roles always on their own line below.
          h(
            'b',
            {},
            tr(b.titleKey, b.title),
            ' ',
            h('span', { class: 'faint' }, artRef(b.article)),
          ),
          h(
            'div',
            { class: 'row ds-catblk-r' },
            h('span', { class: 'chip' }, roleTag(b.appliesTo)),
            m.role && b.appliesTo.includes(m.role)
              ? h('span', { class: 'pill accent' }, t('v2.dsgvo.obl.yourRole'))
              : null,
          ),
          h(
            'ul',
            {},
            b.requirements.map((r) =>
              h(
                'li',
                {},
                tr(r.textKey, r.text),
                r.evidence
                  ? null
                  : h('small', { class: 'faint' }, `, ${t('v2.dsgvo.obl.reviewNote')}`),
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

// ── Double regulation ─────────────────────────────────────────────────────
const L = (k, f) => tr(k, f);
export function crosswalkPanel(m, ctx, { heading = true } = {}) {
  // Same model as the EU-KI-VO result page (engine.js crosswalkView, crosswalk-ai.js).
  const { rows, summary: sum } = crosswalkView(m, ctx.store.doc);
  const aiLabel = {
    applies: t('v2.dsgvo.cw.aiApplies'),
    na: t('v2.dsgvo.crosswalk.na'),
    open: t('v2.dsgvo.cw.aiOpen'),
    scopeOpen: t('v2.dsgvo.cw.aiScopeOpen'),
    unchecked: t('v2.dsgvo.crosswalk.unchecked'),
  };
  const aiTone = {
    applies: 'accent',
    na: 'neutral',
    open: 'none',
    scopeOpen: 'none',
    unchecked: 'none',
  };
  const dsTone = {
    evidenced: 'ok',
    evidenceOpen: 'warn',
    answered: 'neutral',
    open: 'none',
    na: 'neutral',
  };
  const dsText = (r) =>
    r.ds === 'na' ? t('v2.dsgvo.crosswalk.na') : r.dsLabel || t('v2.dsgvo.state.open');
  // Article lists in the citation style of the interface ("Art. 26 Abs. 11" in German).
  const arts = (list) => list.map((a) => artRef(`Art. ${a}`)).join(', ');
  return h(
    'div',
    { class: 'stack' },
    heading
      ? h('h3', {}, L('gdpr.crosswalk.title', 'Doppelregulierung: EU-KI-VO und DSGVO'))
      : null,
    h('p', {}, L('gdpr.crosswalk.intro', '')),
    h('p', { class: 'callout neutral', role: 'note' }, L('gdpr.crosswalk.disclaimer', '')),
    // Summary in plain counts: an area "not applicable" on one side is no "open side".
    h(
      'p',
      {},
      sum.aiOpen && m.aiOn
        ? t('v2.dsgvo.cw.summaryAiOpen', { total: sum.total })
        : t('v2.dsgvo.cw.summary', {
            both: sum.both,
            total: sum.total,
            gdprOnly: sum.gdprOnly,
            evidenced: sum.evidenced,
          }),
    ),
    !m.aiOn
      ? h(
          'div',
          { class: 'teaser' },
          icon('info', 14),
          h('span', {}, t('v2.dsgvo.crosswalk.aiUnchecked')),
        )
      : null,
    h(
      'ul',
      { class: 'ds-cw' },
      rows.map((r) =>
        h(
          'li',
          { class: r.both ? 'cons' : '' },
          h('b', {}, L(r.labelKey, r.labelFallback)),
          h(
            'div',
            { class: 'ds-cw-sides' },
            h(
              'div',
              {},
              h(
                'span',
                { class: 'faint' },
                `${L('gdpr.crosswalk.aiActSide', 'EU AI Act')} ${arts(r.aiActArticles)}`,
              ),
              h('span', { class: `pill ${aiTone[r.ai]}` }, aiLabel[r.ai]),
              r.aiWhy ? h('small', { class: 'faint' }, r.aiWhy) : null,
            ),
            h(
              'div',
              {},
              h(
                'span',
                { class: 'faint' },
                `${L('gdpr.crosswalk.dsgvoSide', 'DSGVO')} ${arts(r.dsgvoArticles)}`,
              ),
              h('span', { class: `pill ${dsTone[r.ds]}` }, dsText(r)),
              r.dsWhy ? h('small', { class: 'faint' }, r.dsWhy) : null,
            ),
          ),
          r.both
            ? h('p', { class: 'ds-cons' }, L(r.consolidationKey, r.consolidationFallback))
            : null,
        ),
      ),
    ),
    h('p', { class: 'faint' }, t('v2.dsgvo.crosswalk.method')),
    h('p', { class: 'faint' }, t('v2.dsgvo.crosswalk.notExported')),
    m.aiOn
      ? h(
          'button',
          {
            class: 'btn s',
            type: 'button',
            onclick: () => ctx.go('kivo/einstufung'),
          },
          icon('chevron', 12),
          t('v2.dsgvo.crosswalk.toClassification'),
        )
      : null,
  );
}

// ── Progress by section ───────────────────────────────────────────────────
export function sectionProgressList(m, ctx, onPick) {
  return h(
    'div',
    { class: 'stack-s' },
    h('p', { class: 'faint' }, t('v2.dsgvo.progress.hint')),
    h(
      'ul',
      { class: 'ds-secprog' },
      m.sections.map((s, i) =>
        h(
          'li',
          {},
          h(
            'button',
            { type: 'button', class: 'ds-secprog-b', onclick: () => onPick(i) },
            h('span', {}, `${secTag(s.key)}, ${secTitle(s.key)}`),
            h('span', { class: 'bar' }, h('i', { css: { width: s.percent + '%' } })),
            h('span', { class: 'num' }, s.total ? pctText(s.percent) : ''),
            h(
              'span',
              { class: 'faint num' },
              s.total ? `${s.answered}/${s.total}` : t('v2.dsgvo.answers.notApplicableNow'),
            ),
          ),
        ),
      ),
    ),
  );
}

export { overallProgress };
