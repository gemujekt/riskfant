import { applyExportCopy } from './export-copy.js';
// Registry through which modules contribute views, navigation, export cards, search entries and
// cross-module summary tiles to the shared shell.
export const registry = {
  views: new Map(), // route -> view
  exports: [], // export cards for the Export-Center
  search: [], // providers: (q) => [{ label, sub, route, kind }]
  tiles: [], // Systemübersicht tiles: { module, order, render(el, ctx) }
  projectActions: [], // extra entries for the project menu
};

/**
 * view = { route: 'risiko/werkbank', module: 'threatAnalysis'|'euAiAct'|'dsgvo'|null,
 *   nav: { group: 'Systemakte'|'KI-Risiko-Check'|'EU-KI-VO-Check'|'DSGVO-Check'|'Steuerung', label, icon, order,
 *          status?: (ctx) => ({ state: 'done'|'part'|'attn'|'none', p?: number, text: string }) , feature?: string },
 *   title, render(el, ctx, params) }
 */
export function registerView(view) {
  registry.views.set(view.route, view);
}

/**
 * card = { id, module, audience: 'management'|'audit'|'integration'|'sicherung', title, badge, desc,
 *   bullets: [], actions: [{ label, primary?, feature?, run?(ctx) }], feature?, note? }
 */
export function registerExport(card) {
  registry.exports.push(applyExportCopy(card));
}
export function registerSearch(fn) {
  registry.search.push(fn);
}
export function registerTile(tile) {
  registry.tiles.push(tile);
}
export function registerProjectAction(a) {
  registry.projectActions.push(a);
}

/**
 * Open checkpoints per module for the measure register („Aus offenen Prüfpunkten“).
 * source = { module: 'threatAnalysis'|'euAiAct'|'dsgvo', label, list(ctx) => [{ key, title, detail, origin, link: { type, id }, route }] }
 */
registry.checkpointSources = [];
export function registerCheckpointSource(source) {
  registry.checkpointSources.push(source);
}
