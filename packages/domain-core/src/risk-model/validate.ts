/**
 * @file risk-model/validate.ts
 *
 * Pure (DOM-/state-free) validation of a risk-model descriptor. Used both at
 * build time (before descriptor injection) and in the test gate, so a
 * build can never ship an internally inconsistent model.
 *
 * Core idea: the maximum achievable score is a FUNCTION OF THE AXES, not a fixed
 * number. The bands MUST cover that range completely: ascending, top band ==
 * max score, no threshold above the max score.
 */

/* eslint-disable @typescript-eslint/no-explicit-any */

/**
 * Derive min/max score bounds from the axes.
 * - sum:     sum of the minimum/maximum axis levels.
 * - product: product of the minimum/maximum axis levels.
 * - lookup:  null (score is not a number; the band comes from the table).
 */
export function boundsForAxes(model: any): { min: number; max: number } | null {
  const type = model?.aggregation?.type || 'sum';
  if (type !== 'sum' && type !== 'product') return null;
  // Axes with `scoring: false` (pure classification/display axes such as a
  // protection level in a L x I model) do not enter the score.
  const axes = (Array.isArray(model?.axes) ? model.axes : []).filter((a: any) => a && a.scoring !== false);
  const ranges = axes.map((axis: any) => {
    const values = (Array.isArray(axis?.levels) ? axis.levels : []).map((lvl: any) => Number(lvl?.value) || 0);
    return values.length ? { min: Math.min(...values), max: Math.max(...values) } : { min: 0, max: 0 };
  });
  if (!ranges.length) return { min: 0, max: 0 };
  if (type === 'sum') {
    return {
      min: ranges.reduce((acc: number, r: any) => acc + r.min, 0),
      max: ranges.reduce((acc: number, r: any) => acc + r.max, 0),
    };
  }
  return {
    min: ranges.reduce((acc: number, r: any) => acc * r.min, 1),
    max: ranges.reduce((acc: number, r: any) => acc * r.max, 1),
  };
}

/** Full consistency check of a descriptor. */
export function validateRiskModel(model: any): { ok: boolean; errors: string[] } {
  const errors: string[] = [];
  const fail = (msg: string) => errors.push(msg);

  if (!model || typeof model !== 'object') {
    return { ok: false, errors: ['descriptor is not an object'] };
  }
  if (!model.id || typeof model.id !== 'string') fail('id missing or not a string');

  const aggType = model.aggregation && model.aggregation.type;
  if (!['sum', 'product', 'lookup'].includes(aggType)) {
    fail(`aggregation.type must be one of sum|product|lookup (got ${JSON.stringify(aggType)})`);
  }

  // i18n parity rule: descriptor-local texts must carry DE+EN unless resolved
  // through a global i18n key (labelKey).
  const labelParity = (node: any, ref: string) => {
    if (!node) return;
    if (node.labelKey || node.fallback) return;
    if (node.label && typeof node.label === 'object') {
      if (!node.label.de || !node.label.en) fail(`${ref} label must carry both de and en (i18n parity)`);
      return;
    }
    fail(`${ref} needs a label (labelKey, fallback or label{de,en})`);
  };

  const axes = Array.isArray(model.axes) ? model.axes : null;
  if (!axes || axes.length < 1) fail('axes missing or empty');
  else {
    axes.forEach((axis: any, i: number) => {
      const ref = (axis && axis.key) || `#${i}`;
      if (!axis || typeof axis.key !== 'string') fail(`axis[${i}].key missing or not a string`);
      labelParity(axis, `axis[${ref}]`);
      // Tooltip (value description for the (i) info field): optional, but if
      // descriptor-local it is DE+EN parity-required.
      if (axis && axis.tooltip && !axis.tooltipKey) {
        if (typeof axis.tooltip !== 'object' || !axis.tooltip.de || !axis.tooltip.en) {
          fail(`axis[${ref}] tooltip must carry both de and en (i18n parity)`);
        }
      }
      if (!Array.isArray(axis?.levels) || axis.levels.length < 2) {
        fail(`axis[${ref}] needs at least 2 levels`);
      } else {
        axis.levels.forEach((lvl: any, j: number) => {
          if (typeof lvl?.value !== 'number' || !Number.isFinite(lvl.value)) {
            fail(`axis[${ref}].levels[${j}].value must be a finite number`);
          }
          labelParity(lvl, `axis[${ref}].levels[${j}]`);
        });
      }
    });
  }

  const bands = Array.isArray(model.bands) ? model.bands : null;
  const bandIds = new Set<string>();
  if (!bands || bands.length < 1) fail('bands missing or empty');
  else {
    bands.forEach((band: any, i: number) => {
      const ref = (band && band.id) || `#${i}`;
      if (!band || typeof band.id !== 'string') fail(`band[${i}].id missing or not a string`);
      else if (bandIds.has(band.id)) fail(`duplicate band id '${band.id}'`);
      else bandIds.add(band.id);
      if (!band || typeof band.cssClass !== 'string') fail(`band[${ref}].cssClass missing`);
      const hasLabel = band && (band.labelKey || band.fallback || (band.label && (band.label.de || band.label.en)));
      if (!hasLabel) fail(`band[${ref}] needs a label (labelKey, label{de,en} or fallback)`);
    });
  }

  // -- Threshold models (sum / product): bands must cover the achievable range --
  if ((aggType === 'sum' || aggType === 'product') && bands && bands.length) {
    const bounds = boundsForAxes(model);
    let prev = -Infinity;
    bands.forEach((band: any, i: number) => {
      const ref = (band && band.id) || `#${i}`;
      if (typeof band?.max !== 'number' || !Number.isFinite(band.max)) {
        fail(`band[${ref}].max must be a finite number for ${aggType} models`);
        return;
      }
      if (band.max <= prev) {
        fail(`band '${ref}'.max (${band.max}) must be strictly greater than the previous band (${prev}) - bands must be ascending`);
      }
      prev = band.max;
    });
    if (bounds) {
      const last = bands[bands.length - 1];
      const first = bands[0];
      if (typeof last?.max === 'number' && last.max !== bounds.max) {
        fail(`top band '${last.id}'.max (${last.max}) must equal the maximum achievable score (${bounds.max}); otherwise the highest band is unreachable or the range is exceeded`);
      }
      if (typeof first?.max === 'number' && first.max < bounds.min) {
        fail(`first band '${first.id}'.max (${first.max}) is below the minimum achievable score (${bounds.min})`);
      }
      bands.forEach((band: any) => {
        if (typeof band?.max === 'number' && band.max > bounds.max) {
          fail(`band '${band.id}'.max (${band.max}) exceeds the maximum achievable score (${bounds.max}) - unreachable`);
        }
      });
    }
  }

  // -- Lookup models: table dimensions must match the two referenced axes --
  if (aggType === 'lookup' && axes && bands) {
    const agg = model.aggregation;
    const xAxis = axes.find((a: any) => a.key === agg.x);
    const yAxis = axes.find((a: any) => a.key === agg.y);
    if (!xAxis) fail(`aggregation.x '${agg.x}' does not match any axis`);
    if (!yAxis) fail(`aggregation.y '${agg.y}' does not match any axis`);
    if (!Array.isArray(agg.table)) {
      fail('aggregation.table must be a 2D array of band ids');
    } else if (xAxis && yAxis) {
      if (agg.table.length !== yAxis.levels.length) {
        fail(`aggregation.table has ${agg.table.length} rows, expected ${yAxis.levels.length} (y-axis '${yAxis.key}')`);
      }
      agg.table.forEach((row: any, r: number) => {
        if (!Array.isArray(row) || row.length !== xAxis.levels.length) {
          fail(`aggregation.table row ${r} has ${row && row.length} cells, expected ${xAxis.levels.length} (x-axis '${xAxis.key}')`);
        } else {
          row.forEach((cell: any, c: number) => {
            if (!bandIds.has(cell)) fail(`aggregation.table[${r}][${c}] references unknown band '${cell}'`);
          });
        }
      });
    }
  }

  return { ok: errors.length === 0, errors };
}
