// Chapters of the reports about decisions, evidence, threat chains, release and reviews
// (export/report-chapters.js): the texts of the interface in the report language. A chapter exists once
// something was recorded; what was not used is not mentioned.
import { registerReportChapters } from '../../export/report-chapters.js';
import { decisionsText } from '../../export/release-summary.js';
import { withLanguage } from '../../core/i18n.js';
import { decisionList, decisionProgress } from '../../oversight/decisions.js';
import { evidenceRecords, evidenceStatus } from '../../oversight/evidence.js';
import { reviewProgress } from '../../oversight/review.js';
import { hasOversight, isExcluded } from '../../oversight/state.js';
import { fmtDate } from './dom.js';
import { lang } from './lang.js';
import { facts, oversight } from './oversight.js';
import { isRecordedThreat } from './recorded-threat.js';
import { t } from './rkf.js';
import * as M from '../modules/risiko/model.js';
import { otherDecisions } from '../modules/freigabe/rules.js';
import { bandText, currentNote } from '../modules/freigabe/release.js';
import { chainState, relationReason } from '../modules/wirkungsketten/data.js';
import { measuresText, nameOf, orderText, strengthNote } from '../modules/wirkungsketten/texts.js';
import { reasonName } from '../modules/ueberpruefung/context.js';
import { SECTIONS, itemName } from '../modules/ueberpruefung/rows.js';
import { changeName } from '../modules/ueberpruefung/running.js';

const calendarDay = (value) => (value ? fmtDate(`${value}T12:00:00`) : '');
const stampDay = (value) => (value ? fmtDate(value) : '');
const lines = (...parts) => parts.filter(Boolean).join('\n');
const person = (...parts) => parts.filter(Boolean).join(', ');
const labelled = (label, value) => (value ? `${label}: ${value}` : '');

/** columns: [[label, width]]; a table without rows is left out, as is a column without any value. */
const table = (id, title, columns, rows) => {
  const filled = columns.map((_, i) => rows.some((row) => String(row[i] ?? '').trim()));
  const kept = (list) => list.filter((_, i) => filled[i]);
  const total = kept(columns).reduce((sum, [, width]) => sum + width, 0);
  return rows.length
    ? {
        id,
        title,
        columns: kept(
          columns.map(([label, width], i) => ({ id: `${id}${i}`, label, width: (width * 100) / total })),
        ),
        rows: rows.map(kept),
      }
    : null;
};
const chapter = (id, title, { lead = [], facts: list = [], tables = [] }) => {
  const kept = tables.filter(Boolean);
  return {
    id,
    title,
    lead: lead.filter(Boolean),
    facts: list.filter((x) => x.value),
    tables: kept,
  };
};

const threatTitle = (key, name = '') => {
  const th = M.threatOrMerged(key);
  return `#${key} ${th && (!name || isRecordedThreat(key, name)) ? th.name : name}`.trim();
};
const measureTitle = (id) => {
  const m = M.measures().find((x) => x.id === id);
  return m ? M.titleOf(m) : id;
};

// ── Decisions on residual risks ─────────────────────────────────────────────
const decisionDetail = (d) =>
  lines(
    d.type === 'treat' && d.measureId
      ? labelled(t('v2.freigabe.field.measure'), measureTitle(d.measureId))
      : '',
    d.reason,
    labelled(t('v2.freigabe.field.conditions'), d.conditions),
  );
const decidedCell = (d) => lines(person(d.decidedBy, d.role), stampDay(d.decidedAt));

function decisionsChapter(block, state) {
  const { decisions, decisionHistory } = block;
  if (!Object.keys(decisions).length && !decisionHistory.length) return null;
  const { total, open } = decisionProgress(block, state);
  const current = decisionList(block, state).filter((x) => decisions[x.threat.key]);
  const past = [
    ...otherDecisions(block, state).map(({ key, decision }) => ({
      key,
      d: decision,
      end: t('v2.berichte.decisions.notNeeded'),
    })),
    ...decisionHistory
      .map((d) => ({
        key: d.threatKey,
        d,
        end: t(`v2.freigabe.history.${d.endedBy}`, { date: stampDay(d.endedAt) }),
      }))
      .reverse(),
  ];
  const col = (id) => t(`v2.freigabe.note.col.${id}`);
  return chapter('decisions', t('v2.berichte.section.decisions'), {
    lead: [decisionsText({ decisions: { total, open: open.length } }, lang())],
    tables: [
      table(
        'current',
        '',
        [[col('threat'), 25], [col('residual'), 13], [col('decision'), 18], [col('decidedBy'), 17], [col('reason'), 27]],
        current.map(({ threat, status }) => {
          const d = decisions[threat.key];
          return [
            threatTitle(threat.key),
            bandText(threat.residual.score, state.modelId),
            t(`v2.freigabe.state.${status}`, { date: calendarDay(d.validUntil) }),
            decidedCell(d),
            decisionDetail(d),
          ];
        }),
      ),
      table(
        'past',
        t('v2.freigabe.history.title'),
        [[col('threat'), 25], [col('residual'), 13], [col('decision'), 18], [col('decidedBy'), 17], [col('reason'), 27]],
        past.map(({ key, d, end }) => [
          threatTitle(key),
          bandText(d.score, d.modelId),
          lines(t(`v2.freigabe.type.${d.type}`), end),
          decidedCell(d),
          decisionDetail(d),
        ]),
      ),
    ],
  });
}

// ── Evidence for measures ───────────────────────────────────────────────────
const placeCell = (e) =>
  lines(
    e.reference,
    labelled(t('v2.nachweise.csv.fileName'), e.fileName),
    labelled('SHA-256', e.sha256),
    e.note,
  );

function evidenceChapter(block, state) {
  const checked = state.measures.filter((m) => evidenceRecords(block, m.id).length);
  if (!checked.length) return null;
  const csv = (id) => t(`v2.nachweise.csv.${id}`);
  const columns = [
    [t('v2.berichte.evidence.measure'), 25],
    [t('v2.berichte.evidence.result'), 15],
    [csv('checkedBy'), 17],
    [csv('validUntil'), 17],
    [csv('reference'), 26],
  ];
  const row = (m, e, result) => [
    `${m.id} ${M.titleOf(m.source)}`,
    lines(result, t(`v2.nachweise.method.${e.method}`)),
    lines(e.checkedBy, calendarDay(e.checkedAt)),
    calendarDay(e.validUntil),
    placeCell(e),
  ];
  const current = checked.map((m) => {
    const status = evidenceStatus(block, m, state);
    return row(
      m,
      evidenceRecords(block, m.id).at(-1),
      status === 'inactive' ? M.statusName(m.status) : t(`v2.nachweise.state.${status}`),
    );
  });
  const past = checked.flatMap((m) =>
    evidenceRecords(block, m.id)
      .slice(0, -1)
      .reverse()
      .map((e) => row(m, e, t(`v2.nachweise.result.${e.result}`))),
  );
  return chapter('evidence', t('v2.berichte.section.evidence'), {
    lead: [t('v2.berichte.evidence.lead')],
    tables: [
      table('current', '', columns, current),
      table('past', t('v2.berichte.evidence.past'), columns, past),
    ],
  });
}

// ── Threat chains ───────────────────────────────────────────────────────────
function chainsChapter() {
  const state = chainState();
  const { threats, chains } = state;
  const residual = (th) => M.pillFor(th.source, 'residual').text;
  const relevant = [...threats.values()].filter((th) => th.relevant === true);
  const relations = relevant.flatMap((th) =>
    chains.chain(th.key).after.map((x) => [
      nameOf(th),
      nameOf(x.threat),
      t(`v2.berichte.chains.strength.${x.strength}`),
      relationReason(state, x.relation),
    ]),
  );
  if (!relations.length) return null;
  const col = (id) => t(`v2.wirkungsketten.col.${id}`);
  const points = chains.leverage();
  // Without a register the column would only say that it is empty: it stays out.
  const register = M.measures().length > 0;
  return chapter('chains', t('v2.wirkungsketten.title'), {
    lead: [
      `${t('v2.berichte.chains.lead')} ${strengthNote(state)}`,
      ...(points.length ? [t('v2.wirkungsketten.leverageText'), orderText(points)] : []),
    ],
    tables: [
      table(
        'points',
        t('v2.wirkungsketten.leverage'),
        [
          [col('rank'), 7],
          [col('threat'), 37],
          [col('residual'), 14],
          [col('direct'), 14],
          [col('indirect'), 14],
          [col('measures'), 14],
        ],
        points.map((x) => [
          String(x.rank),
          nameOf(x.threat),
          residual(x.threat),
          String(x.direct),
          String(x.indirect),
          register ? measuresText(x.threat) : '',
        ]),
      ),
      table(
        'relations',
        t('v2.berichte.chains.relations'),
        [
          [col('threat'), 25],
          [t('v2.wirkungsketten.after'), 25],
          [t('v2.berichte.chains.strength'), 15],
          [t('v2.freigabe.note.col.reason'), 35],
        ],
        relations,
      ),
    ],
  });
}

// ── Release of the system ───────────────────────────────────────────────────
function releaseChapter(block) {
  if (!block.release && !block.releaseHistory.length) return null;
  const note = block.release ? currentNote() : { notices: [], rows: [], sections: [] };
  // What the release rested on; parts of the application that were not used are left out.
  const checks = block.release
    ? block.release.basis.checks
        .map((c, i) => ({ c, row: note.sections[1].rows[i] }))
        .filter(({ c }) => c.ok || !isUnused(c, block))
        .map(({ row }) => row)
    : [];
  const past = [...block.releaseHistory].reverse().map((r) => [
    t(`v2.freigabe.release.${r.type}`),
    person(r.decidedBy, r.role),
    stampDay(r.decidedAt),
    r.version,
    r.conditions,
  ]);
  return chapter('release', t('v2.berichte.section.release'), {
    lead: note.notices,
    facts: note.rows,
    tables: [
      table(
        'checks',
        t('v2.berichte.release.checks'),
        [[t('v2.freigabe.note.col.condition'), 60], [t('v2.freigabe.note.col.state'), 40]],
        checks,
      ),
      table(
        'past',
        t('v2.freigabe.history.release'),
        [
          [t('v2.freigabe.note.decision'), 20],
          [t('v2.freigabe.field.decidedBy'), 24],
          [t('v2.freigabe.note.decidedAt'), 14],
          [t('v2.freigabe.note.version'), 14],
          [t('v2.berichte.release.conditions'), 28],
        ],
        past,
      ),
    ],
  });
}
/** An open condition of a part that was not used: a legal check without a start, no evidence at all. */
const isUnused = (check, block) => {
  if (check.id === 'euAiAct' || check.id === 'gdpr')
    return !check.detail && facts().modules[check.id].state === 'none';
  return check.id === 'evidence' && !Object.keys(block.evidence).length;
};

// ── Reviews after changes ───────────────────────────────────────────────────
function reviewChapter(block) {
  const reviews = [...(block.review ? [block.review] : []), ...[...block.reviewHistory].reverse()];
  if (!reviews.length) return null;
  const state = (review) => {
    if (review.discardedAt)
      return lines(
        t('v2.ueberpruefung.history.discardedPeriod', {
          start: stampDay(review.startedAt),
          end: stampDay(review.discardedAt),
        }),
        labelled(t('v2.freigabe.note.col.reason'), review.discardReason),
      );
    if (review.completedAt)
      return t('v2.ueberpruefung.history.period', {
        start: stampDay(review.startedAt),
        end: stampDay(review.completedAt),
      });
    const { done, total } = reviewProgress(review);
    return lines(
      t('v2.ueberpruefung.run.reported', { date: stampDay(review.startedAt) }),
      t('v2.berichte.review.progress', { done, total }),
    );
  };
  const mark = (review, item) => {
    if (isExcluded(review, item))
      return lines(
        t('v2.ueberpruefung.history.out'),
        t('v2.ueberpruefung.run.excludedReason', { reason: item.params.excluded }),
      );
    if (item.done) return lines(t('v2.ueberpruefung.history.checked'), stampDay(item.doneAt));
    return t(
      review.discardedAt || review.completedAt
        ? 'v2.ueberpruefung.history.unchecked'
        : 'v2.berichte.review.open',
    );
  };
  return chapter('review', t('v2.berichte.section.review'), {
    tables: [
      table(
        'reviews',
        '',
        [[t('v2.berichte.review.change'), 36], [t('v2.freigabe.note.col.state'), 30], [t('v2.berichte.review.note'), 34]],
        reviews.map((r) => [
          changeName(r),
          state(r),
          lines(r.note, ...(r.further || []).map((x) => x.note)),
        ]),
      ),
      table(
        'points',
        t('v2.berichte.review.points'),
        [
          [t('v2.berichte.review.change'), 24],
          [t('v2.berichte.review.point'), 28],
          [t('v2.freigabe.note.col.reason'), 30],
          [t('v2.freigabe.note.col.state'), 18],
        ],
        reviews.flatMap((r) =>
          SECTIONS.flatMap((type) => r.items.filter((x) => x.type === type)).map((item) => [
            changeName(r),
            itemName(item),
            reasonName(r, item),
            mark(r, item),
          ]),
        ),
      ),
    ],
  });
}

registerReportChapters((reportLang) =>
  withLanguage(reportLang, () => {
    const [block, state] = [oversight(), facts()];
    const used = hasOversight(block);
    return [
      used ? decisionsChapter(block, state) : null,
      used ? evidenceChapter(block, state) : null,
      chainsChapter(),
      used ? releaseChapter(block) : null,
      used ? reviewChapter(block) : null,
    ].filter(Boolean);
  }),
);
