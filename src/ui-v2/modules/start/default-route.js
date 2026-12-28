// The view a session opens with when the address names none and no earlier view is resumed: the start
// view while the open assessment is empty, otherwise the overview.
import { store } from '../../lib/store.js';
import { isEmptyAssessment } from './rules.js';

export const defaultRoute = () => (isEmptyAssessment(store.doc) ? 'start' : 'uebersicht');
