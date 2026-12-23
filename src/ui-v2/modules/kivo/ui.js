// Shared building blocks of both EU-KI-VO-Check views (Einstufung, Pflichten).
import { h, icon } from '../../lib/dom.js';
import { getAiActArticleInfo, hasAiActArticleInfo } from '../../../data/eu-ai-act/article-info.js';
import {
  displayDeploymentPhase,
  displayUserGroup,
  displaySystemType,
} from '../../../core/system-data.js';
import { EU_AI_ACT_CONTENT_PACK_VERSION } from '../../../data/regulatory-content-pack-versions.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import { legalLayerNote } from '../../lib/export-copy.js';
import {
  wt,
  riskMeta,
  roleLabel,
  noteText,
  basisText,
  pathLabel,
  fmtIso,
  deadlineLines,
  localizeTree,
  uiText,
  qTitle,
  answerLabelFor,
} from './display.js';
import { getQuestion } from './runtime.js';
import { createAiActLegalSourceSnapshot } from '../../../data/eu-ai-act/legal-status.js';
import { sourceReviewDates, legalStatusDate } from './status-model.js';
import { collectEuAiActAssessmentSourceRefs } from '../../../export/eu-ai-act-provenance.js';
import { displayAssessmentName } from '../../lib/assessment-name.js';

/** Article chip: button with norm-text popover when the article register has the reference. */
export function articleChip(ctx, ref) {
  const r = String(ref || '').trim();
  if (!r) return null;
  if (!hasAiActArticleInfo(r)) return h('span', { class: 'chip kv-art' }, r);
  return h(
    'button',
    {
      class: 'chip kv-art',
      type: 'button',
      'data-probe': '',
      'aria-label': `${wt('euAiAct.showArticle', 'Rechtskontext anzeigen')}: ${r}`,
      'aria-haspopup': 'dialog',
      onclick: (e) => {
        e.stopPropagation();
        openArticle(ctx, e.currentTarget, r);
      },
    },
    icon('scale', 11),
    r,
  );
}
export function openArticle(ctx, anchor, ref) {
  const info = getAiActArticleInfo(ref, lang());
  if (!info) return;
  const body =
    Array.isArray(info.sections) && info.sections.length > 1
      ? info.sections.map((s) =>
          h('div', { class: 'kv-pop-sec' }, h('b', {}, s.title), h('p', {}, s.text)),
        )
      : h('p', { class: 'kv-pop-text' }, info.text);
  const pop = ctx.popover(
    anchor,
    localizeTree(
      h(
        'div',
        { class: 'stack-s' },
        h(
          'div',
          { class: 'spread' },
          h('b', {}, info.title),
          h(
            'button',
            {
              class: 'btn ghost icon s',
              type: 'button',
              'aria-label': wt('euAiAct.articleInfo.closeAria', 'Artikelinformation schließen'),
              onclick: () => ctx.closePopover(),
            },
            icon('x', 12),
          ),
        ),
        h('div', { class: 'kv-pop-body' }, body),
      ),
    ),
    { width: 420 },
  );
  pop.setAttribute('aria-label', uiText(info.title));
}

/** Legal notice as one line + dialog with all four paragraphs. */
export function legalLine(ctx) {
  const open = () =>
    ctx.dialog({
      title: wt('euAiAct.importantLegalNotice', 'Wichtiger rechtlicher Hinweis'),
      body: localizeTree(
        h(
          'div',
          { class: 'stack' },
          [1, 2, 3, 4].map((n) =>
            h(
              'div',
              {
                class: 'stack-s',
              },
              h('b', {}, t(`euAiAct.disclaimer${n}Title`)),
              h('p', {}, t(`euAiAct.disclaimer${n}Text`)),
            ),
          ),
        ),
      ),
    });
  return h(
    'div',
    { class: 'legal-line' },
    icon('warn', 14),
    // Same one-line notice as the overview and the DSGVO-Check; the dialog keeps all four paragraphs.
    h('span', {}, t('v2.shell.common.orientationNotice')),
    h(
      'button',
      { class: 'linkbtn', type: 'button', onclick: open, 'data-probe': '' },
      t('v2.kivo.legal.readFullText'),
    ),
  );
}

/** Legal status (operative layer, OJ, entry into force) + content pack + provenance. */
export function legalStatusChip(ctx, comp, provenance) {
  const ls = comp.legalStatus || {};
  const layer =
    ls.operativeLayer === 'in-force'
      ? t('v2.kivo.legalStatus.layerInForce')
      : ls.operativeLayer === 'adopted-future'
        ? wt('euAiAct.legalLayer.adoptedFuture', 'Zukunftsschicht')
        : t('v2.kivo.legalStatus.layerCurrent');
  const open = (e) =>
    ctx.popover(
      e.currentTarget,
      localizeTree(
        h(
          'div',
          { class: 'stack-s' },
          h('b', {}, t('v2.kivo.legalStatus.title')),
          h(
            'dl',
            { class: 'kv' },
            h('dt', {}, t('v2.kivo.legalStatus.basis')),
            h('dd', {}, t('v2.kivo.legalStatus.basisValue')),
            h('dt', {}, t('v2.kivo.legalStatus.operativeLayer')),
            h('dd', {}, layer || emptyText('value')),
            h('dt', {}, t('v2.kivo.legalStatus.legalStatus')),
            h('dd', {}, codeText(ls.legalStatus)),
            h('dt', {}, t('v2.kivo.legalStatus.bindingLevel')),
            h('dd', {}, codeText(ls.bindingLevel)),
            h('dt', {}, t('v2.kivo.legalStatus.ojPublication')),
            h('dd', {}, fmtIso(ls.ojPublicationDate)),
            h('dt', {}, t('v2.kivo.legalStatus.entryIntoForce')),
            h('dd', {}, fmtIso(ls.entryIntoForce)),
            h('dt', {}, t('v2.kivo.legalStatus.reviewDate')),
            h('dd', {}, fmtIso(ls.asOfDate)),
            h('dt', {}, t('v2.kivo.legalStatus.sourcesVerified')),
            h('dd', {}, legalStatusRangeText(sourcesCheckedRange(comp, provenance))),
            h('dt', {}, t('v2.kivo.legalStatus.assessmentAsOf')),
            h('dd', {}, fmtIso(comp.assessmentAsOf)),
            h('dt', {}, t('v2.kivo.legalStatus.contentVersion')),
            h('dd', {}, EU_AI_ACT_CONTENT_PACK_VERSION),
            provenance
              ? [
                  h('dt', {}, t('v2.kivo.legalStatus.approvalStatus')),
                  h('dd', {}, codeText(provenance.approvalStatus)),
                  h('dt', {}, t('v2.kivo.legalStatus.sources')),
                  h(
                    'dd',
                    {},
                    (() => {
                      const n = (provenance.sourceSnapshot?.sources || []).length;
                      return t(`v2.kivo.legalStatus.sourcesCount.${n === 1 ? 'one' : 'other'}`, {
                        n,
                      });
                    })(),
                  ),
                ]
              : null,
          ),
          h('p', { class: 'muted' }, legalLayerNote()),
        ),
      ),
      { width: 460 },
    );
  return h(
    'button',
    {
      class: 'chip kv-legal',
      type: 'button',
      onclick: open,
      'aria-haspopup': 'dialog',
      'data-probe': '',
    },
    icon('scale', 11),
    // One date, the same on both views and in the report: the day the operative legal status was
    // last checked (not today's date, not the oldest source check). The span of all source
    // checks stays in the popover.
    legalStatusChipText(sourcesCheckedRange(comp, provenance), layer, ls),
  );
}

/** Popover value: the span of the source checks. */
function legalStatusRangeText(range) {
  return range.oldest && range.newest && range.oldest !== range.newest
    ? t('v2.kivo.legalStatus.range', { oldest: fmtIso(range.oldest), newest: fmtIso(range.newest) })
    : fmtIso(range.newest || range.oldest);
}

/**
 * Chip text: the check date of the operative legal status. Only without that date the chip falls
 * back to the source checks (one date, or oldest and newest check).
 */
export function legalStatusChipText(range, layer, legalStatus) {
  const checked = legalStatusDate(legalStatus);
  if (checked) return t('v2.kivo.legalStatus.chip', { date: fmtIso(checked), layer });
  return range.oldest && range.newest && range.oldest !== range.newest
    ? t('v2.kivo.legalStatus.chipRange', {
        oldest: fmtIso(range.oldest),
        newest: fmtIso(range.newest),
        layer,
      })
    : t('v2.kivo.legalStatus.chip', { date: fmtIso(range.newest || range.oldest), layer });
}

/**
 * Oldest and newest verification date of the evaluated legal sources. The sources live on the legal
 * source snapshot (the export provenance carries the same snapshot); the compliance view's review gate
 * has findings only, so reading sources from it would always fall back to the date of the legal status.
 */
export function sourcesCheckedRange(comp, provenance) {
  let sources = provenance?.sourceSnapshot?.sources;
  if (!Array.isArray(sources) || !sources.length) {
    try {
      // Same source scope as the export provenance (sources of this assessment, not the whole
      // register): otherwise the two views named different dates for the same assessment.
      sources = createAiActLegalSourceSnapshot({
        asOfDate: comp?.currentLegalAsOf || comp?.legalStatus?.asOfDate || undefined,
        sourceRefs: collectEuAiActAssessmentSourceRefs(comp),
      }).sources;
    } catch {
      sources = [];
    }
  }
  return sourceReviewDates(sources, comp?.legalStatus);
}

/** System chip with the read-only system description on demand. */
export function systemChip(ctx) {
  const p = ctx.store.doc.project || {},
    s = ctx.store.doc.system || {};
  const fields = [
    [wt('euAiAct.sysNameLabel', 'Systemname'), p.name || s.name],
    [wt('euAiAct.systemField.owner', 'Verantwortliche Person'), p.owner || s.owner],
    [
      wt('euAiAct.systemField.lifecycle', 'Bereitstellungsphase'),
      displayDeploymentPhase(p.deploymentPhase || s.phase, t),
    ],
    [wt('euAiAct.systemField.users', 'Nutzergruppe'), displayUserGroup(p.userGroup || s.users, t)],
    [
      wt('euAiAct.systemField.systemType', 'Systemtyp'),
      (p.systemTypes || (s.type ? [s.type] : []))
        .map((x) => displaySystemType(x, t) || x)
        .join(', '),
    ],
    // No "ID" as a label: plain names for both reference fields.
    [t('v2.kivo.system.appId'), p.appId || s.appId],
    [t('v2.kivo.system.grcRefId'), p.grcRefId || s.grcId],
  ].filter(([, v]) => v);
  const desc = p.description || s.description || s.desc || '';
  const name = p.name || s.name || '';
  if (!fields.length && !desc) {
    return h(
      'div',
      { class: 'kv-syschip empty' },
      icon('doc', 13),
      h(
        'span',
        { class: 'muted' },
        wt('versioning.noSystemDesc', 'Keine Systembeschreibung vorhanden.'),
      ),
      h(
        'button',
        { class: 'btn s', type: 'button', onclick: () => ctx.go('system') },
        t('v2.kivo.system.fill'),
      ),
    );
  }
  return h(
    'details',
    { class: 'kv-syschip disc' },
    h(
      'summary',
      {},
      icon('doc', 13),
      h('span', { class: 'muted' }, t('v2.kivo.system.assessed')),
      h(
        'b',
        { class: 'kv-ellip', 'data-raw': '' },
        displayAssessmentName(name) || emptyText('name'),
      ),
      h('span', { class: 'faint' }, t('v2.kivo.system.readOnly')),
    ),
    h(
      'div',
      { class: 'disc-b stack-s' },
      h(
        'dl',
        { class: 'kv' },
        fields.map(([l, v]) => [h('dt', {}, l), h('dd', { 'data-raw': '' }, v)]),
      ),
      desc ? h('p', { class: 'kv-desc', 'data-raw': '' }, desc) : null,
      h(
        'button',
        { class: 'btn s', type: 'button', onclick: () => ctx.go('system') },
        icon('doc', 12),
        t('v2.kivo.system.edit'),
      ),
    ),
  );
}

/** Class badge. */
// Readable texts for status codes of the legal source registry (codes stay in exports).
// Key = code in lower camelCase (v2.kivo.code.<code>); the language is fixed per page load.
const CODE_TEXT = Object.fromEntries(
  [
    'in-force',
    'adopted-future',
    'current-law',
    'binding-current-law',
    'binding-amending-law',
    'binding-primary-law',
    'binding-court-interpretation',
    'authoritative-guidance',
    'informational-official',
    'voluntary-non-conclusive',
    'draft-review-only',
    'approved-for-release',
    'not-approved-for-release',
    // Legal status and approval codes of the provenance (shown in the legal-status popover).
    'adopted-pending-oj',
    'published-pending-entry-into-force',
    'approved-by-external-manifest',
    'requires-release-approval',
    'approval-blocked',
    // Combined status while a legal source is due for review;
    // a generic status would hide the review exactly when it matters.
    'legal-source-review-required',
  ].map((c) => [c, t(`v2.kivo.code.${c.replace(/-([a-z])/g, (_, x) => x.toUpperCase())}`)]),
);
/**
 * Readable text for a registry/provenance code. Codes come as kebab case or snake case ("in_force");
 * an unknown code never appears raw in the interface (it stays machine-readable in the exports).
 */
export const codeText = (v) => {
  if (!v) return t('v2.kivo.code.none');
  const k = String(v).trim().toLowerCase().replace(/_/g, '-');
  return CODE_TEXT[k] || t('v2.kivo.code.other');
};

export function classBadge(key, { size = 'm', preview = false } = {}) {
  const m = riskMeta(key);
  // A provisional class never looks like a result: neutral, dashed, clock icon, "vorläufig" in the text.
  if (preview)
    return h(
      'span',
      {
        class: `kv-class preview ${size}`,
        title: t('v2.kivo.class.provisionalTitle'),
      },
      icon('clock', size === 'l' ? 16 : 12),
      h('span', {}, t('v2.kivo.class.provisional', { label: m.label })),
    );
  return h(
    'span',
    { class: `kv-class tone-${m.tone} ${size}` },
    icon(m.icon, size === 'l' ? 18 : 13),
    h('span', {}, m.label),
  );
}

/** All cumulative roles, one pill per role. */
export function rolesRow(st, {} = {}) {
  const primary = st.effectiveEntityType || st.entityType;
  const roles = [...new Set([primary, st.entityType, ...(st.entityRoles || [])].filter(Boolean))];
  if (!roles.length)
    return h(
      'span',
      { class: 'pill none' },
      wt('euAiAct.roleNotSelected', 'Rolle nicht ausgewählt'),
    );
  const src = (r) => {
    const out = [];
    if (st.entityType === r) out.push(t('v2.kivo.roles.fromRoleQuestion'));
    if (st.becomeProvider && r === 'provider') out.push(t('v2.kivo.roles.fromArt25Switch'));
    else if (st.prospectiveArt25Provider && r === 'provider')
      out.push(t('v2.kivo.roles.fromArt25Provisional'));
    if ((st.entityRoles || []).includes(r) && st.entityType !== r)
      out.push(t('v2.kivo.roles.fromLaterQuestions'));
    return out.join(', ');
  };
  return h(
    'span',
    { class: 'row kv-roles' },
    roles.map((r) =>
      h(
        'span',
        {
          class: `pill ${r === primary ? 'accent' : 'neutral'}`,
          title: t('v2.kivo.roles.source', { source: src(r) || emptyText('value') }),
        },
        roleLabel(r),
        r === primary && roles.length > 1 ? h('small', {}, t('v2.kivo.roles.primary')) : null,
      ),
    ),
  );
}

export function notesList(st) {
  const notes = st.statusNotes || [];
  if (!notes.length) return null;
  return h(
    'ul',
    { class: 'kv-notes' },
    notes.map((n) => {
      const x = noteText(n);
      const warn =
        x.key === 'euAiAct.note.prohibitedWarning' || x.key === 'euAiAct.note.nciiCsamProhibited';
      return h(
        'li',
        { class: warn ? 'warn' : '' },
        icon(warn ? 'warn' : 'info', 13),
        h('span', {}, x.text),
      );
    }),
  );
}
export function basisList(st) {
  if (!st.highRiskBasis?.length) return null;
  return h(
    'div',
    { class: 'kv-basis' },
    h('div', { class: 'eyebrow' }, wt('euAiAct.highRiskBasis', 'Hochrisiko-Grundlage')),
    h(
      'ul',
      {},
      st.highRiskBasis.map((b) => {
        const x = basisText(b);
        return h('li', {}, x.text);
      }),
    ),
  );
}

export function answerLabels(qid, answer) {
  const q = getQuestion(qid);
  return (Array.isArray(answer) ? answer : [answer]).map((v) => ({
    v,
    label: answerLabelFor(qid, v) ?? q?.options?.find((o) => o.value === v)?.label ?? v,
  }));
}

/** Decision path. onJump optional → clickable entries. */
export function decisionPath(st, { onJump, compact = false } = {}) {
  const entries = st.answerPath || [];
  if (!entries.length)
    return h(
      'p',
      { class: 'muted' },
      wt('euAiAct.noAnswersRecorded', 'Noch keine Antworten erfasst.'),
    );
  return h(
    'ol',
    { class: `kv-path${compact ? ' compact' : ''}` },
    entries.map((e, i) => {
      const q = getQuestion(e.questionId);
      const pl = pathLabel(e.questionId);
      const ans = answerLabels(e.questionId, e.answer);
      const inner = [
        h('span', { class: 'kv-path-n' }, String(i + 1)),
        h(
          'span',
          { class: 'kv-path-b' },
          h('span', { class: 'kv-path-l' }, pl.text),
          compact ? null : h('span', { class: 'kv-path-q' }, q ? qTitle(q) : e.questionId),
          h(
            'span',
            { class: 'kv-path-a' },
            h('span', { class: 'faint' }, `${wt('euAiAct.answer', 'Antwort')}: `),
            ans.map((a) => a.label).join(', '),
          ),
        ),
      ];
      return h(
        'li',
        {},
        onJump
          ? h(
              'button',
              {
                type: 'button',
                class: 'kv-path-btn',
                title: t('v2.kivo.path.changeAnswer'),
                onclick: () => onJump(e.questionId),
              },
              inner,
            )
          : h('div', { class: 'kv-path-btn static' }, inner),
      );
    }),
  );
}

/** Deadline cell of an obligation. */
export function deadlineCell(ctx, o) {
  const d = deadlineLines(o);
  const det = d.details.length
    ? h(
        'button',
        {
          class: 'kv-dl-i',
          type: 'button',
          'data-probe': '',
          'aria-label': t('v2.kivo.deadline.detailsAria', {
            details: d.details.map(([a, b]) => `${a}: ${b}`).join('; '),
          }),
          onclick: (e) => {
            e.stopPropagation();
            ctx.popover(
              e.currentTarget,
              localizeTree(
                h(
                  'dl',
                  { class: 'kv' },
                  d.details.map(([a, b]) => [h('dt', {}, a), h('dd', {}, b)]),
                ),
              ),
              { width: 440 },
            );
          },
        },
        'i',
      )
    : null;
  return h(
    'span',
    {
      class: `kv-dl${d.overdue ? ' overdue' : ''}`,
    },
    d.lines.map((l) => h('span', { class: 'kv-dl-line' }, l.text)),
    d.overdue
      ? h('span', { class: 'kv-dl-gap' }, wt('euAiAct.deadlineOpenGap', 'Erfüllung offen'))
      : null,
    d.chip ? h('span', { class: 'pill warn' }, d.chip) : null,
    det,
  );
}

export const pctBar = (p, cls = '') =>
  h(
    'span',
    { class: `bar ${cls}`, role: 'img', 'aria-label': t('v2.kivo.common.percent', { n: p }) },
    h('i', { css: { width: `${Math.max(0, Math.min(100, p))}%` } }),
  );

/** Module footer with links to the neighbouring modules. */
export function footerNav(ctx, { prev, next } = {}) {
  const hasT = true,
    hasD = true;
  return h(
    'nav',
    {
      class: 'row kv-foot',
      'aria-label': t('v2.kivo.footer.aria'),
    },
    prev
      ? h(
          'button',
          { class: 'btn', type: 'button', onclick: () => ctx.go(prev[0]) },
          icon('undo', 12),
          prev[1],
        )
      : hasT
        ? h(
            'button',
            { class: 'btn', type: 'button', onclick: () => ctx.go('risiko/vergleich') },
            icon('undo', 12),
            t('v2.kivo.footer.backComparison'),
          )
        : null,
    h('span', { class: 'grow' }),
    next
      ? h(
          'button',
          { class: 'btn pri', type: 'button', onclick: () => ctx.go(next[0]) },
          next[1],
          icon('chevron', 12),
        )
      : hasD
        ? h(
            'button',
            { class: 'btn', type: 'button', onclick: () => ctx.go('dsgvo/bewertung') },
            t('v2.kivo.footer.toDsgvo'),
            icon('chevron', 12),
          )
        : null,
  );
}

/** Reference: every status note, high-risk basis and role the engine can produce. */
import {
  STATUS_NOTE_KEYS,
  HIGH_RISK_BASIS_KEYS,
} from '../../../data/eu-ai-act/status-note-keys.js';
import { emptyText } from '../../lib/empty.js';
const ROLE_KEYS = [
  'provider',
  'deployer',
  'distributor',
  'importer',
  'productManufacturer',
  'authorisedRepresentative',
];
export function referenceCatalog() {
  const notes = [...new Set(Object.values(STATUS_NOTE_KEYS))];
  const bases = [...new Set(Object.values(HIGH_RISK_BASIS_KEYS))];
  return h(
    'details',
    { class: 'disc kv-cat' },
    h(
      'summary',
      {},
      icon('info', 13),
      t('v2.kivo.ref.summary', {
        notes: notes.length,
        bases: bases.length,
        roles: ROLE_KEYS.length,
      }),
    ),
    h(
      'div',
      { class: 'disc-b stack' },
      h('p', { class: 'muted' }, t('v2.kivo.ref.intro')),
      h(
        'div',
        { class: 'stack-s' },
        h('h4', {}, t('v2.kivo.common.roles')),
        h(
          'div',
          { class: 'row' },
          ROLE_KEYS.map((r) => h('span', { class: 'pill neutral' }, roleLabel(r))),
        ),
      ),
      h(
        'div',
        { class: 'stack-s' },
        h('h4', {}, wt('euAiAct.highRiskBasis', 'Hochrisiko-Grundlage')),
        h(
          'ul',
          { class: 'kv-cat-o' },
          bases.map((k) => h('li', {}, wt(k, k))),
        ),
      ),
      h(
        'div',
        { class: 'stack-s' },
        h('h4', {}, t('v2.kivo.ref.statusNotes')),
        h(
          'ul',
          { class: 'kv-cat-o' },
          notes.map((k) => h('li', {}, wt(k, k))),
        ),
      ),
    ),
  );
}

/** Norm chain ("Art. 50 Abs. 2, Art. 50 Abs. 5") whose single citations never break apart. */
export function normChain(s) {
  const parts = uiText(String(s || '')).split(/(?<=[,;]) /);
  const out = [];
  parts.forEach((p, i) => {
    if (i) out.push(' ');
    // Short citations stay whole; long ones ("Artikel 1 Nummer 40 Buchstabe b Ziffer i") may wrap in narrow cards.
    out.push(p.length <= 26 ? h('span', { class: 'nw' }, p) : p);
  });
  return out;
}
