// Entry of a new assessment: route start.
import './style.css';
import { registerView } from '../../lib/registry.js';
import { t } from '../../lib/rkf.js';
import { render } from './view.js';

export function register() {
  registerView({
    route: 'start',
    title: t('v2.start.title'),
    module: null,
    render,
  });
}
