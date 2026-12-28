// The one next step of the open assessment in words. Which step it is, is decided in
// src/oversight/next-step.js; here it gets the proposals of the modules and its texts. The overview and
// the results name the same step because both read it here.
import { nextStep } from '../../oversight/next-step.js';
import { requiredDone } from '../views/systeminfo.js';
import { fmtDate } from './dom.js';
import { facts, oversight } from './oversight.js';
import { registry } from './registry.js';
import { t } from './rkf.js';

const day = (date) => fmtDate(`${date}T12:00:00`);
const count = (n) => (n === undefined ? '' : n === 1 ? '.one' : '.other');

/** What the areas propose as their own next step, the missing system details first. */
function proposals(ctx) {
  const details =
    requiredDone() < 5
      ? {
          module: 'system',
          stage: 'details',
          priority: 1,
          text: t('v2.views.overview.completeSystemInfo'),
          label: t('v2.views.overview.toSystemInfo'),
          route: 'system',
        }
      : null;
  return [
    details,
    ...[...registry.tiles]
      .sort((a, b) => (a.order || 0) - (b.order || 0))
      .map((tile) => {
        try {
          const next = tile.next?.(ctx);
          return next ? { ...next, module: tile.module } : null;
        } catch {
          return null;
        }
      }),
  ].filter(Boolean);
}

/** Text and button label of a step: the wording of the module, or that of the ranking. */
function stepCopy({ code, params, text, label }) {
  if (!code) return { text, label };
  const form = (code === 'decision' ? `.${params.level}` : '') + count(params.n);
  return {
    text: t(`v2.uebersicht.step.${code}${form}`, {
      ...params,
      ...(params.date ? { date: day(params.date) } : {}),
    }),
    label: t(`v2.uebersicht.label.${code}`),
  };
}

/** { stage, route, text, label } of the next step. */
export function currentStep(ctx) {
  const step = nextStep(oversight(), facts(), proposals(ctx));
  return { ...step, ...stepCopy(step) };
}
