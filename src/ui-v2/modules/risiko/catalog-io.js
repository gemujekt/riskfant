// Threat catalog import and export as JSON ("Katalog importieren (JSON)" and "Aktuellen Katalog
// exportieren"), reachable from the catalog menu and the catalog card of the system info.
// The checks come from the shared modules: prepareCatalogImport (file kind, newer version, schema) and
// the export generator exportCatalogJson through the app-state bridge (lib/real-exports.js).
import { h } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { toast, dialog } from '../../shell/services.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import * as M from './model.js';
import { planCatalogReplacement, profileMeasuresWithoutThreat } from './catalog-replacement.js';
import { withBaselineCatalog } from './vergleich.js';
import { dropThreatInput } from './measure-input.js';
import { isShippedThreat } from '../../../threat-profiles/threat-recommendation.js';
import { prepareCatalogImport } from '../../../core/catalog-upload.js';
import {
  IMPORT_ERROR_CODES,
  importErrorMessage,
} from '../../../core/import/import-error-taxonomy.js';
import { runtimeText } from '../../../core/runtime-i18n.js';

const MAX_BYTES = 2 * 1024 * 1024;

/** Menu and button texts of the import. */
export const importLabel = () => t('threatCatalog.import');
export const importSub = () => t('v2.risiko.catalogIo.importSub');

const failure = (code, params = {}) =>
  toast(importErrorMessage(code, params, runtimeText), { kind: 'error', ms: 8000 });

// Merged threats stay in the file for stored details but are not assessed.
const activeCount = (catalog) => (catalog.threats || []).filter((th) => !th.status).length;

const threatText = (number) => {
  const th = M.threatOrMerged(number);
  return th ? `#${number} ${th.name}` : `#${number}`;
};

/** Take over a validated catalog: it becomes the catalog of this assessment, as the plan says. */
function apply(catalog, plan, rerender, note = null) {
  const count = activeCount(catalog);
  const { assessments, customThreats, massnTrack, aiProposals, customIdCounter } = plan.state;
  // The register entry says which threat the measure was linked to.
  const released = new Map(
    plan.released.map((r) => [
      r.id,
      t('v2.risiko.catalogIo.releasedNote', { threats: r.threats.map(threatText).join(', ') }),
    ]),
  );
  const at = new Date().toISOString();
  const measures = plan.state.measures.map((m) =>
    released.has(m.id)
      ? {
          ...m,
          updatedAt: at,
          history: [
            ...(m.history || []),
            { at, type: 'updated', actor: 'Sie', note: released.get(m.id) },
          ],
        }
      : m,
  );

  // The baseline was made with the catalogue in use so far: it keeps what identifies its threats.
  const baseline = store.get('compare.baselineData');
  if (baseline)
    store.set('compare.baselineData', withBaselineCatalog(baseline), { silent: true });
  store.set('threatCatalog', catalog, { silent: true });
  store.set('baseCatalog', undefined, { silent: true });
  if (customThreats.length) store.set('customThreats', customThreats, { silent: true });
  if (measures.length) store.set('measures.items', measures, { silent: true });
  if (aiProposals) store.set('aiProposals', aiProposals, { silent: true });
  if (massnTrack) store.set('massnTrack', massnTrack, { silent: true });
  if (plan.renumbered.length) store.set('customIdCounter', customIdCounter, { silent: true });
  if (plan.resets || plan.renumbered.length) dropThreatInput();
  const wb = store.ui('risiko.wb', () => ({}));
  const moved = plan.renumbered.find((r) => String(r.from) === String(wb.sel));
  if (moved) wb.sel = String(moved.to);
  wb.multi = [];
  store.set('assessments', assessments);
  M.syncRuntimeCatalog();
  toast(
    [
      t('v2.risiko.catalogIo.imported', { n: count }),
      plan.resets ? t('v2.risiko.catalogIo.importedReset') : null,
      note,
    ]
      .filter(Boolean)
      .join(' '),
    { saved: true, kind: 'success', ms: note ? 10_000 : 6500 },
  );
  rerender?.();
}

const LISTED = 10;
function changeList(name, items) {
  const more = items.length - LISTED;
  return h(
    'ul',
    { 'data-catalog-change': name },
    items.slice(0, LISTED).map((text) => h('li', {}, text)),
    more > 0 ? h('li', {}, t('v2.risiko.catalogIo.more', { n: more })) : null,
  );
}

/** Everything the replacement changes besides the catalog itself, before it happens. */
function confirmReplacement(name, count, plan, { profileGaps, note }, onConfirm) {
  const line = (key, params) => h('p', {}, t(`v2.risiko.catalogIo.${key}`, params));
  dialog({
    title: t('v2.risiko.catalogIo.replaceTitle'),
    body: h(
      'div',
      { class: 'stack' },
      line('replaceText', { name, n: count }),
      plan.resets ? line('replaceResets') : null,
      plan.keepsOwn ? line('replaceKeepsOwn') : null,
      plan.renumbered.length
        ? [
            line('replaceRenumbered'),
            changeList(
              'renumbered',
              plan.renumbered.map((r) => t('v2.risiko.catalogIo.renumberedItem', r)),
            ),
          ]
        : null,
      plan.released.length
        ? [
            line('replaceReleased'),
            changeList(
              'released',
              plan.released.map((r) =>
                t('v2.risiko.catalogIo.releasedItem', {
                  title: r.title,
                  threats: r.threats.map(threatText).join(', '),
                }),
              ),
            ),
          ]
        : null,
      plan.setAside.length
        ? [
            line('replaceSetAside'),
            changeList('proposals', plan.setAside.map(threatText)),
          ]
        : null,
      profileGaps.length
        ? [
            line('replaceProfile'),
            changeList(
              'profile',
              profileGaps.map(({ title, threats }) =>
                t('v2.risiko.catalogIo.profileItem', {
                  title: title[lang()] || title.de || title.en,
                  threats: threats.join(', '),
                }),
              ),
            ),
          ]
        : null,
      note ? h('p', {}, note) : null,
      line('replaceAdvice'),
    ),
    actions: [
      { label: t('v2.risiko.action.cancel') },
      { label: t('v2.risiko.catalogIo.replaceConfirm'), danger: true, run: onConfirm },
    ],
  });
}

/** Read, check and (after confirmation when evaluations exist) apply a catalog file. */
export async function importCatalogFile(file, { rerender } = {}) {
  if (!file) return { ok: false };
  if (file.size > MAX_BYTES) {
    failure(IMPORT_ERROR_CODES.TOO_LARGE, { max: '2 MB' });
    return { ok: false, code: IMPORT_ERROR_CODES.TOO_LARGE };
  }
  let value;
  try {
    value = JSON.parse(await file.text());
  } catch {
    failure(IMPORT_ERROR_CODES.NOT_JSON);
    return { ok: false, code: IMPORT_ERROR_CODES.NOT_JSON };
  }
  const prepared = await prepareCatalogImport(value);
  if (!prepared.ok) {
    failure(prepared.code, prepared.params);
    return { ok: false, code: prepared.code };
  }
  const { catalog } = prepared;
  const plan = planCatalogReplacement(
    {
      assessments: store.get('assessments', {}) || {},
      customThreats: store.get('customThreats', []) || [],
      measures: store.get('measures.items', []) || [],
      massnTrack: store.get('massnTrack'),
      aiProposals: store.get('aiProposals'),
      customIdCounter: store.get('customIdCounter'),
    },
    M.activeBaseCatalog(),
    catalog,
  );
  // The recommendation rules of the application describe the shipped threats only; the open format can
  // bring rules of its own.
  const note =
    value?.profile?.axes && catalog.threats.some((th) => th.status !== 'retired' && !isShippedThreat(th))
      ? t('v2.risiko.catalogIo.rulesNotApplied')
      : null;
  const profileGaps = profileMeasuresWithoutThreat(store.get('customizationProfile'), catalog);
  // Without a consequence for existing work the catalog is applied directly; otherwise the dialog
  // names every consequence first.
  if (
    !plan.resets &&
    !plan.renumbered.length &&
    !plan.released.length &&
    !plan.setAside.length &&
    !profileGaps.length
  ) {
    apply(catalog, plan, rerender, note);
    return { ok: true };
  }
  return new Promise((resolve) =>
    confirmReplacement(
      catalog.name || catalog.catalogId || file.name,
      activeCount(catalog),
      plan,
      { profileGaps, note },
      () => {
        apply(catalog, plan, rerender);
        resolve({ ok: true });
      },
    ),
  );
}

/** Hidden file input + click: the same picker for menu and card. */
export function pickCatalogFile(opts = {}) {
  const input = h('input', {
    type: 'file',
    accept: '.json,application/json',
    hidden: true,
    onchange: async (e) => {
      const file = e.target.files?.[0];
      input.remove();
      if (file) await importCatalogFile(file, opts);
    },
  });
  document.body.append(input);
  input.click();
}

/** Current catalog of the assessment as JSON, through the shared export generator. */
export async function exportCatalog() {
  const { catalogJson } = await import('../../lib/real-exports.js');
  return catalogJson();
}
