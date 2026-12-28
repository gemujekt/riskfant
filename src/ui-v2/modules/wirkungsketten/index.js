// Threat chains: route risiko/wirkungsketten.
import './style.css';
import { registerExport, registerView } from '../../lib/registry.js';
import { t } from '../../lib/rkf.js';
import { chainState, shownChain } from './data.js';
import { exportChain } from './export.js';
import { nameOf, text } from './texts.js';
import { render } from './view.js';

/** The chain the view shows, or null while it has no link to draw. */
const current = () => {
  const state = chainState();
  const view = shownChain(state);
  return view?.linked ? { state, ...view } : null;
};
const save = (format) => {
  const { state, chain } = current();
  return exportChain(format, state, chain);
};

export function register() {
  registerView({
    route: 'risiko/wirkungsketten',
    title: t('v2.wirkungsketten.title'),
    module: null,
    nav: {
      group: 'KI-Risiko-Check',
      label: t('v2.wirkungsketten.title'),
      icon: 'link',
      railIcon: 'link',
      order: 2.5,
      status: () => ({ state: 'none', text: t('v2.wirkungsketten.nav') }),
    },
    render,
  });
  registerExport({
    id: 'tr-chain',
    module: 'threatAnalysis',
    audience: 'management',
    get desc() {
      const shown = current();
      return shown
        ? t('v2.copy.trChain.desc', { threat: nameOf(shown.state.threats.get(shown.key)) })
        : t('v2.copy.trChain.descNone');
    },
    actions: [
      ...['svg', 'png'].map((format) => ({
        label: t('v2.copy.action.asFormat', { format: format.toUpperCase() }),
        primary: format === 'svg',
        when: () => Boolean(current()),
        run: () => save(format),
      })),
      { label: text('exp.open'), dialog: true, run: (ctx) => ctx.go('risiko/wirkungsketten') },
    ],
  });
}
