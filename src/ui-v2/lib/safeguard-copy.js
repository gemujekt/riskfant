// Copy of the storage status and backup reminder (i18n/storage-safeguard.js) for the
// interface. This copy is never imported statically: it is loaded once before the
// shell mounts, only in IndexedDB builds, so localStorage artefacts
// carry none of it. Views keep a reference to the language objects below, which the load fills in.
// Empty language containers (no copy of their own); filled from i18n/storage-safeguard.js.
export const STORAGE_SAFEGUARD_COPY = Object.fromEntries(['de', 'en'].map((lang) => [lang, {}]));
let format = (text, params = {}) =>
  String(text || '').replace(/\{(\w+)\}/g, (m, k) => params[k] ?? m);
export const formatSafeguardCopy = (text, params) => format(text, params);

export async function loadSafeguardCopy() {
  const m = await import('../../i18n/storage-safeguard.js');
  Object.assign(STORAGE_SAFEGUARD_COPY.de, m.STORAGE_SAFEGUARD_COPY.de);
  Object.assign(STORAGE_SAFEGUARD_COPY.en, m.STORAGE_SAFEGUARD_COPY.en);
  if (typeof m.formatSafeguardCopy === 'function') format = m.formatSafeguardCopy;
  return true;
}
