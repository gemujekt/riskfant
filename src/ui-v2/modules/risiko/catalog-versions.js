// History of the catalog changes in the open assessment.
import { store } from '../../lib/store.js';

export const catalogVersions = () => store.get('catalogVersions', []) || [];

/**
 * Adds an entry { type: added | removed | imported | manual, name, note } to the history and returns its
 * version number. `options`: those of store.set.
 */
export function addCatalogVersion(entry, options) {
  const list = catalogVersions();
  const version = list.reduce((m, x) => Math.max(m, Number(x.version) || 0), 0) + 1;
  store.set(
    'catalogVersions',
    [...list, { version, timestamp: new Date().toISOString(), ...entry }],
    options,
  );
  return version;
}
