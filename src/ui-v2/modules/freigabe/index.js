// Decision on residual risks and release of the system: route freigabe.
import './style.css';
import { registerExport, registerView } from '../../lib/registry.js';
import { facts, oversight } from '../../lib/oversight.js';
import { t } from '../../lib/rkf.js';
import { day } from './parts.js';
import { downloadNote } from './release.js';
import { navStatus } from './rules.js';
import { render } from './view.js';

export { hasUnsavedDecisionInput } from './drafts.js';

const recorded = () => Boolean(oversight().release);

export function register() {
  registerView({
    route: 'freigabe',
    title: t('v2.freigabe.title'),
    module: null,
    nav: {
      group: 'Steuerung',
      label: t('v2.freigabe.title'),
      icon: 'scale',
      order: 2,
      status() {
        const { state, p, key, params } = navStatus(oversight(), facts());
        const shown = params?.date ? { date: day(params.date) } : params;
        return { state, p, text: t(`v2.freigabe.nav.${key}`, shown) };
      },
    },
    render,
  });
  registerExport({
    id: 'cross-release-note',
    module: 'cross',
    audience: 'management',
    get desc() {
      return t(`v2.copy.crossReleaseNote.${recorded() ? 'desc' : 'descNone'}`);
    },
    actions: [
      { label: t('v2.freigabe.note.html'), primary: true, when: recorded, run: () => downloadNote('html') },
      { label: t('v2.freigabe.note.text'), when: recorded, run: () => downloadNote('txt') },
      {
        label: t('v2.copy.action.release'),
        dialog: true,
        when: () => !recorded(),
        run: (ctx) => ctx.go('freigabe?tab=release'),
      },
    ],
  });
}
