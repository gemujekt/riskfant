// Mounts the interface: styles, content (rkf), shared views, modules, shell.
// Called by app.js once the store backend is installed (after boot, storage authority and working
// window).
import { guardUnsavedInput } from './shell/unsaved.js';
import './styles/tokens.css';
import './styles/components.css';
import './styles/shell.css';
import './styles/views.css';
import './styles/customization.css';
import './styles/shared-confirm.css';
import './lib/rkf.js';
import { createShell } from './shell/shell.js';
import { applyBrandTheme } from './lib/brand.js';

// Shared (cross-module) views
import { register as registerOverview } from './views/uebersicht.js';
import { register as registerSystem } from './views/systeminfo.js';
import { register as registerExports } from './views/export-center.js';
import { register as registerPortfolio } from './views/portfolio.js';

// Module packages. Each exports register().
import * as dsgvo from './modules/dsgvo/index.js';
import * as kivo from './modules/kivo/index.js';
import * as risiko from './modules/risiko/index.js';
import * as wirkungsketten from './modules/wirkungsketten/index.js';
import * as freigabe from './modules/freigabe/index.js';
import * as ueberpruefung from './modules/ueberpruefung/index.js';
import * as start from './modules/start/index.js';
const modules = [
  ['dsgvo', dsgvo],
  ['kivo', kivo],
  ['risiko', risiko],
  ['wirkungsketten', wirkungsketten],
  ['freigabe', freigabe],
  ['ueberpruefung', ueberpruefung],
  ['start', start],
];

let mounted = null;
export function mountUiV2(root = document.getElementById('app')) {
  if (mounted) return mounted;
  applyBrandTheme();
  registerOverview();
  registerSystem();
  // Builds without the portfolio drop the view and its dictionary entirely.
  registerPortfolio();
  for (const [path, mod] of modules) {
    try {
      mod.register?.();
    } catch (e) {
      console.error('[ui-v2] module failed to register', path, e);
    }
  }
  registerExports();
  // Test and inspection hook (used by the E2E suites).
  mounted = createShell(root);
  window.__rkfShell = { ctx: mounted };
  guardUnsavedInput();
  return mounted;
}
