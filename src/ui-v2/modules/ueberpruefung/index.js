// Review after changes: route ueberpruefung.
import './style.css';
import { registerView } from '../../lib/registry.js';
import { t } from '../../lib/rkf.js';
import { reviewProgress, reviewRunning } from '../../../oversight/review.js';
import { oversight } from '../../lib/oversight.js';
import { dates } from './context.js';
import { render } from './view.js';

function status() {
  const { review } = oversight();
  if (reviewRunning({ review })) {
    const { open, total, done } = reviewProgress(review);
    return {
      state: 'attn',
      p: total ? Math.round((done / total) * 100) : 100,
      text: open ? t('v2.ueberpruefung.nav.open', { n: open }) : t('v2.ueberpruefung.nav.ready'),
    };
  }
  return dates().some((x) => x.due)
    ? { state: 'attn', text: t('v2.ueberpruefung.nav.due') }
    : { state: 'none', text: t('v2.ueberpruefung.nav.idle') };
}

export function register() {
  registerView({
    route: 'ueberpruefung',
    title: t('v2.ueberpruefung.title'),
    module: null,
    nav: {
      group: 'Steuerung',
      label: t('v2.ueberpruefung.title'),
      icon: 'history',
      // A symbol while nothing is due, the status circle otherwise.
      get railIcon() {
        return status().state === 'none' ? 'history' : null;
      },
      order: 4,
      status,
    },
    render,
  });
}
