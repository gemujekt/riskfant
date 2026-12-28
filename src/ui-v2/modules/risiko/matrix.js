// Risk matrix (heatmap) built from the active risk-model descriptor. Cells are real buttons with a
// tooltip that also opens on keyboard focus.
import { h, fill } from '../../lib/dom.js';
import { css } from '../../lib/css.js';
import * as M from './model.js';
import { t } from '../../lib/rkf.js';
import { rangeText } from '../../lib/range.js';

export function matrixAxes(model = M.model()) {
  const vis = model.visualization || {};
  const x = M.EV.axisByKey(model, vis.x) || M.EV.scoringAxes(model).filter((a) => !a.shared)[1];
  const y = M.EV.axisByKey(model, vis.y) || M.EV.scoringAxes(model).filter((a) => !a.shared)[0];
  return { x, y, type: vis.type || 'heatmap' };
}

const bandRank = (model, band) => (model.bands || []).findIndex((b) => b.id === band?.id);

/** Cells for one panel over evaluated threats. */
export function matrixCells(evs, panel, model = M.model()) {
  const { x, y } = matrixAxes(model);
  const cells = new Map();
  for (const e of evs) {
    const p = e[panel];
    if (e.relevant !== true || p.status !== 'assessed') continue;
    const k = `${p.values[x.key]}|${p.values[y.key]}`;
    const c = cells.get(k) || { items: [], worst: null };
    c.items.push(e);
    if (!c.worst || bandRank(model, p.band) > bandRank(model, c.worst)) c.worst = p.band;
    cells.set(k, c);
  }
  return cells;
}

/**
 * Texts of one cell: the large number is always the count of threats; the risk value (or its range) is
 * the small line below it, so a single threat never reads like a count. Shared by the view and the SVG
 * export (modules/risiko/matrix-svg.js), so both show the same content.
 */
export function cellTexts(items, panel, type = matrixAxes().type) {
  const scores = items.map((e) => e[panel].score).filter((s) => s != null);
  const label = items.length ? String(items.length) : '';
  const range = !items.length
    ? ''
    : type === 'matrix' || !scores.length
      ? // A cell of a matrix model has one level for all its threats.
        type === 'matrix' || items.length === 1
        ? M.bandLabel(items[0][panel].band)
        : ''
      : Math.min(...scores) === Math.max(...scores)
        ? t('v2.risiko.matrix.scoreSingle', { score: scores[0] })
        : t('v2.risiko.matrix.scoreRange', {
            min: Math.min(...scores),
            max: Math.max(...scores),
          });
  return { label, range };
}

/**
 * Render a matrix.
 * opts: { panel, evs, onCell(xv,yv,items), selected:'x|y', compact, markers:[{x,y,label,cls}], bgFor(xv,yv) -> band, id,
 *         onPick(xv,yv): cells become buttons that set both axis values, scoreFor(xv,yv) -> score shown in the cell }
 */
export function renderMatrix(opts) {
  const model = M.model();
  const { x, y, type } = matrixAxes(model);
  const xs = [...x.levels].map((l) => Number(l.value));
  const ys = [...y.levels].map((l) => Number(l.value)).reverse();
  const cells = opts.evs ? matrixCells(opts.evs, opts.panel, model) : new Map();
  const tipId = `${opts.id || 'mx'}-tip`;
  const tip = h('div', {
    class: 'mx-tip',
    id: tipId,
    role: 'tooltip',
    hidden: true,
  });
  const grid = h('div', {
    class: `mx${opts.compact ? ' compact' : ''}`,
    css: {
      gridTemplateColumns: `auto repeat(${xs.length}, minmax(${opts.compact ? 26 : 44}px, 1fr))`,
    },
    role: 'grid',
    'aria-label': opts.label || t('v2.risiko.matrix.label'),
  });
  const showTip = (btn, items, xv, yv) => {
    if (!items.length) {
      tip.hidden = true;
      return;
    }
    const lines = items
      .slice(0, 10)
      .map(
        (e) =>
          `#${e.th.number} ${e.th.name} (${M.tt('score.total', {}, 'Risikohöhe')}: ${type === 'matrix' && e[opts.panel].score == null ? M.bandLabel(e[opts.panel].band) : e[opts.panel].score})`,
      );
    fill(
      tip,
      h('b', {}, `${M.axisLabel(y)} ${yv}, ${M.axisLabel(x)} ${xv}`),
      ...lines.map((l) => h('div', {}, l)),
      items.length > 10
        ? h('div', { class: 'faint' }, t('v2.risiko.matrix.moreItems', { n: items.length - 10 }))
        : null,
    );
    tip.hidden = false;
    const r = btn.getBoundingClientRect();
    const host = grid.parentElement.getBoundingClientRect();
    css(tip, {
      left: Math.max(0, Math.min(r.left - host.left, host.width - 300)) + 'px',
      top: r.bottom - host.top + 6 + 'px',
    });
  };
  // Rows carry the ARIA structure only (role "row" is required between grid and header or cell);
  // they are laid out with display: contents, so the CSS grid of .mx is unchanged.
  const headRow = h('div', { class: 'mx-row', role: 'row' });
  grid.append(headRow);
  headRow.append(h('div', { class: 'mx-corner', 'aria-hidden': 'true' }, ''));
  for (const xv of xs)
    headRow.append(
      h(
        'div',
        {
          class: 'mx-head',
          title: `${M.axisLabel(x)}: ${M.axisTooltip(x)}`,
          role: 'columnheader',
          'aria-label': `${M.axisLabel(x)} ${xv}`,
        },
        String(xv),
      ),
    );
  for (const yv of ys) {
    const row = h('div', { class: 'mx-row', role: 'row' });
    grid.append(row);
    row.append(
      h(
        'div',
        {
          class: 'mx-head row',
          title: `${M.axisLabel(y)}: ${M.axisTooltip(y)}`,
          role: 'rowheader',
          'aria-label': `${M.axisLabel(y)} ${yv}`,
        },
        String(yv),
      ),
    );
    for (const xv of xs) {
      const c = cells.get(`${xv}|${yv}`);
      const items = c?.items || [];
      const bg = c?.worst || opts.bgFor?.(xv, yv) || null;
      const marks = (opts.markers || []).filter((m) => m.x === xv && m.y === yv);
      const { label, range } = cellTexts(items, opts.panel, type);
      const sel = opts.selected === `${xv}|${yv}`;
      const aria = t(
        c?.worst
          ? items.length === 1
            ? 'v2.risiko.matrix.cellAriaBandOne'
            : 'v2.risiko.matrix.cellAriaBand'
          : items.length === 1
            ? 'v2.risiko.matrix.cellAriaOne'
            : 'v2.risiko.matrix.cellAria',
        {
          yAxis: M.axisLabel(y),
          y: yv,
          xAxis: M.axisLabel(x),
          x: xv,
          n: items.length,
          band: c?.worst ? M.bandLabel(c.worst) : '',
        },
      );
      // The accessible name of a cell button starts with its visible text (count and score line),
      // then names position and band.
      const visible = [label, range].filter(Boolean).join(' ');
      const cellName = visible ? `${visible}. ${aria}` : aria;
      const cell = opts.onCell
        ? h(
            'button',
            {
              type: 'button',
              class: `mx-cell b-${M.bandClass(bg)}${items.length ? '' : ' empty'}${c ? ' filled' : ''}${sel ? ' sel' : ''}`,
              'aria-label': cellName,
              'aria-pressed': String(sel),
              'aria-describedby': items.length ? tipId : null,
              'data-fk': `${opts.id}:${xv}|${yv}`,
              onclick: () => opts.onCell(xv, yv, items),
              onmouseenter: (e) => showTip(e.currentTarget, items, xv, yv),
              onfocus: (e) => showTip(e.currentTarget, items, xv, yv),
              onmouseleave: () => {
                tip.hidden = true;
              },
              onblur: () => {
                tip.hidden = true;
              },
            },
            h('b', {}, label),
            // The space keeps count and score line apart in the text content.
            range ? ' ' : null,
            range ? h('small', {}, range) : null,
          )
        : opts.onPick
          ? h(
              'button',
              {
                type: 'button',
                class: `mx-cell pick b-${M.bandClass(bg)}${sel ? ' sel' : ''}`,
                'aria-pressed': String(sel),
                'data-fk': `${opts.id}:${xv}|${yv}`,
                // The name starts with what the cell shows (score or markers), then the action.
                'aria-label': [
                  marks.length
                    ? marks.map((m) => m.label).join('')
                    : String(opts.scoreFor?.(xv, yv) ?? ''),
                  t(bg ? 'v2.risiko.matrix.pickAriaBand' : 'v2.risiko.matrix.pickAria', {
                    yAxis: M.axisLabel(y),
                    y: yv,
                    xAxis: M.axisLabel(x),
                    x: xv,
                    band: bg ? M.bandLabel(bg) : '',
                  }),
                ]
                  .filter(Boolean)
                  .join('. '),
                title: `${M.axisLabel(y)} ${yv}, ${M.axisLabel(x)} ${xv}${bg ? ', ' + M.bandLabel(bg) : ''}`,
                onclick: () => opts.onPick(xv, yv),
              },
              marks.length
                ? marks.map((m) =>
                    h('span', { class: `mx-mark ${m.cls}`, title: m.title }, m.label),
                  )
                : h('small', { class: 'mx-score' }, opts.scoreFor?.(xv, yv) ?? ''),
            )
          : h(
              'div',
              {
                class: `mx-cell b-${M.bandClass(bg)} ${c ? 'filled' : 'empty'}`,
                role: 'gridcell',
                'aria-label': aria,
              },
              marks.map((m) => h('span', { class: `mx-mark ${m.cls}`, title: m.title }, m.label)),
            );
      // A button is not a valid child of a row: it sits in a grid cell without a box of its own.
      row.append(
        cell.getAttribute('role') === 'gridcell'
          ? cell
          : h('div', { class: 'mx-gc', role: 'gridcell' }, cell),
      );
    }
  }
  // Axis names written out once instead of abbreviations in every header cell
  const wrap = h(
    'div',
    { class: 'mx-wrap' },
    h(
      'div',
      { class: 'mx-caption faint' },
      h('span', {}, t('v2.risiko.matrix.rows', { axis: M.axisLabel(y) })),
      h('span', {}, t('v2.risiko.matrix.columns', { axis: M.axisLabel(x) })),
    ),
    grid,
    tip,
  );
  return wrap;
}

/** Band legend chips with score ranges (threshold models). */
export function bandLegend() {
  return h(
    'div',
    { class: 'row rk-legend' },
    legendEntries().map((e) => h('span', { class: `pill ${e.cls}` }, e.text)),
  );
}

/** Legend entries (band class and text), shared by the view and the SVG export. */
export function legendEntries(model = M.model()) {
  const ranges = M.EV.bandRanges(model);
  return ranges.length
    ? ranges.map((r) => ({
        cls: M.bandClass(r.band),
        text: `${M.bandLabel(r.band)} ${rangeText(r.min, r.max)}`,
      }))
    : (model.bands || []).map((b) => ({ cls: M.bandClass(b), text: M.bandLabel(b) }));
}

/** Sentence under the legend: what a cell shows (view and SVG export). */
export function cellNote(model = M.model()) {
  const { x, y, type } = matrixAxes(model);
  return type === 'matrix'
    ? M.tt('summary.matrixAxisNote', { y: M.axisLabel(y), x: M.axisLabel(x) }, '')
        .replace('{y}', M.axisLabel(y))
        .replace('{x}', M.axisLabel(x)) + t('v2.risiko.aw.cellShowsCount')
    : t('v2.risiko.aw.cellLegend');
}
