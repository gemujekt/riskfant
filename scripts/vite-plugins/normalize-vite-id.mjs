/**
 * @file scripts/vite-plugins/normalize-vite-id.mjs
 * Module id with forward slashes, so path comparisons in the Vite plugins hold on Windows too.
 */

export function normalizeViteId(id) {
  return String(id || '').replace(/\\/g, '/');
}
