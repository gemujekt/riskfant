// Menu "Katalog": custom threats (create, edit, delete with undo), catalog version
// history with mandatory note, base/custom info, legend.
import { h, icon, clear, append, fmtDate } from '../../lib/dom.js';
import { store } from '../../lib/store.js';
import { toast, dialog, popover, closePopover } from '../../shell/services.js';
import * as M from './model.js';
import { bandLegend } from './matrix.js';
import { pickCatalogFile, importLabel, importSub, exportCatalog } from './catalog-io.js';
import { t } from '../../lib/rkf.js';
import { lang } from '../../lib/lang.js';
import { emptyText } from '../../lib/empty.js';

// The German dictionary text says "Threats"; the interface says "Bedrohungen" (English stays as is).
const baseLegendText = () => {
  const s = M.tt('catalog.baseLegendTooltip', {}, '');
  return lang() === 'de' ? s.replace(/Threats/g, 'Bedrohungen') : s;
};

const PHASE_OPTS = () => M.TH.listPhases().map((p) => [p.id, M.phaseText(p.id)]);
const TYPE_OPTS = () => [
  ['tech', M.tt('threat.custom.technical', {}, 'Technisch')],
  ['org', M.tt('threat.custom.organizational', {}, 'Organisatorisch')],
  ['both', M.tt('threat.custom.techOrg', {}, 'Technisch & Organisatorisch')],
];

function catalogVersions() {
  return store.get('catalogVersions', []) || [];
}
function pushCatalogVersion(list, entry) {
  const v = list.reduce((m, x) => Math.max(m, Number(x.version) || 0), 0) + 1;
  return [...list, { version: v, timestamp: new Date().toISOString(), ...entry }];
}
// Referenced standards of the catalogue in words: framework ids through their interface label,
// the publication series with labels of their own; internal entries (note, withheld mappings) and keys
// without a label never show as raw keys.
const STANDARD_LABEL_KEYS = Object.freeze({
  owaspLlmTop10: 'v2.risiko.catalog.std.owaspLlmTop10',
  owaspAsiTop10: 'v2.risiko.catalog.std.owaspAsiTop10',
  mitreAtlas: 'v2.risiko.catalog.std.mitreAtlas',
});
const STANDARD_HIDDEN = new Set(['note', 'isoMappings']);
function standardLabel(key) {
  if (STANDARD_LABEL_KEYS[key]) return t(STANDARD_LABEL_KEYS[key]);
  const fw = M.TH.getFramework?.(key);
  return fw ? M.TH.frameworkLabel(key, t) : '';
}
function standardsList(standards) {
  const items = Object.entries(standards || {})
    .filter(([k]) => !STANDARD_HIDDEN.has(k))
    .map(([k, v]) => [standardLabel(k), typeof v === 'string' ? v : v?.version || v?.label || ''])
    .filter(([label, value]) => label && value);
  return h(
    'ul',
    { class: 'plain-list' },
    items.map(([label, value]) => h('li', {}, h('b', {}, `${label}: `), value)),
  );
}

export function catalogSummary(e) {
  if (e.type === 'added')
    return M.tt(
      'catalogVersion.added',
      { name: e.name },
      `Bedrohung „${e.name}“ hinzugefügt`,
    ).replace('{name}', e.name);
  if (e.type === 'removed')
    return M.tt(
      'catalogVersion.removed',
      { name: e.name },
      `Bedrohung „${e.name}“ entfernt`,
    ).replace('{name}', e.name);
  if (e.type === 'imported') return M.tt('catalogVersion.imported', {}, 'Katalog importiert');
  return M.tt('catalogVersion.manual', {}, 'Katalogstand manuell festgehalten');
}

/** Legend popover: risk levels (formula from active model) + base/custom info. */
export function openLegend(anchor) {
  const custom = M.customThreats().length;
  popover(
    anchor,
    h(
      'div',
      { class: 'stack' },
      h('b', {}, `${M.tt('threatCard.riskLevelsPrefix', {}, 'Risikostufen')}: ${M.formulaLong()}`),
      bandLegend(),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'badge' }, M.tt('catalog.base', {}, 'Basis')),
        h('span', {}, t('v2.risiko.catalog.legendBaseAll', { n: M.baseCount() })),
      ),
      h('p', { class: 'faint' }, baseLegendText()),
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'badge custom' }, M.tt('catalog.custom', {}, 'Benutzerdefiniert')),
        h('span', {}, `${M.tt('catalog.projectSpecific', {}, 'Projektspezifisch')} (${custom})`),
      ),
    ),
    { width: 380 },
  );
}

export function openCatalogMenu(anchor, ctx) {
  const n = M.customThreats().length;
  const mi = (label, sub, run, ic = 'plus') =>
    h(
      'button',
      {
        class: 'menu-i',
        type: 'button',
        role: 'menuitem',
        'data-probe': '',
        onclick: () => {
          closePopover();
          run();
        },
      },
      icon(ic, 15),
      h('span', { class: 'grow' }, h('span', {}, label), sub ? h('small', {}, sub) : null),
    );
  popover(
    anchor,
    h(
      'div',
      { class: 'menu', role: 'menu', 'aria-label': t('v2.risiko.catalog.menu') },
      h('div', { class: 'menu-sep' }, t('v2.risiko.catalog.threatCatalog')),
      mi(
        t('v2.risiko.catalog.createOwn'),
        t('v2.risiko.catalog.unlimited', { n }),
        () => customThreatDialog(ctx),
      ),
      mi(
        t('v2.risiko.catalog.manageOwn'),
        t('v2.risiko.catalog.projectSpecificN', { n }),
        () => customListDialog(ctx),
        'list',
      ),
      mi(
        t('v2.risiko.catalog.historyMenu'),
        t(
          catalogVersions().length === 1
            ? 'v2.risiko.catalog.historyCountOne'
            : 'v2.risiko.catalog.historyCountOther',
          { n: catalogVersions().length },
        ),
        () => catalogHistoryDialog(),
        'history',
      ),
      // Catalog file import and export.
      mi(
        importLabel(),
        importSub(),
        () => pickCatalogFile({ rerender: () => ctx.rerender?.() }),
        'upload',
      ),
      mi(
        t('threatCatalog.export'),
        t('v2.risiko.catalogIo.exportSub'),
        () => exportCatalog(),
        'download',
      ),
      mi(
        t('v2.risiko.catalog.baseAndCustom'),
        t('v2.risiko.catalog.baseAndCustomSub', { base: M.baseCount(), n }),
        () => catalogInfoDialog(),
        'info',
      ),
      null,
    ),
    { width: 340 },
  );
}

function nextCustomId() {
  // Numbers of merged catalogue threats stay reserved: their stored details keep their meaning.
  const used = new Set([...M.allThreats(), ...M.retiredThreats()].map((x) => Number(x.number)));
  let id = Math.max(101, Number(store.get('customIdCounter', 0)) || 0);
  while (used.has(id)) id += 1;
  return id;
}

/** Create or edit a custom threat. */
export function customThreatDialog(ctx, existing = null) {
  const r = existing?.raw || {};
  const f = {
    name: r.name || '',
    phaseId: M.TH.normalizePhaseId(r.phaseId || r.phase) || 'production',
    type: r.type || 'tech',
    owasp: r.owasp && r.owasp !== 'N/A' ? r.owasp : '',
    mitre: r.mitre && r.mitre !== 'N/A' ? r.mitre : '',
    desc: r.desc || '',
    mit: (r.mit || []).join(', '),
  };
  const inp = (k, attrs = {}) =>
    h('input', {
      class: 'input',
      value: f[k],
      oninput: (e) => {
        f[k] = e.target.value;
      },
      ...attrs,
    });
  const sel = (k, opts) =>
    h(
      'select',
      {
        class: 'input',
        onchange: (e) => {
          f[k] = e.target.value;
        },
      },
      opts.map(([v, l]) => h('option', { value: v, selected: f[k] === v ? true : null }, l)),
    );
  const nameEl = inp('name', {
    id: 'ct-name',
    placeholder: M.tt('threat.custom.namePlh', {}, 'z. B. Ungesicherter API-Endpunkt'),
  });
  dialog({
    title: existing
      ? t('v2.risiko.custom.editTitle', { id: existing.number })
      : M.tt('threat.custom.add', {}, 'Benutzerdefinierte Bedrohung hinzufügen'),
    sub: t('v2.risiko.custom.unlimitedSub'),
    body: h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'field' },
        h(
          'label',
          { class: 'req', for: 'ct-name' },
          M.tt('threat.custom.name', {}, 'Name der Bedrohung'),
        ),
        nameEl,
      ),
      h(
        'div',
        { class: 'rk-2col' },
        h(
          'div',
          { class: 'field' },
          h('label', {}, M.tt('threat.custom.phase', {}, 'Phase')),
          sel('phaseId', PHASE_OPTS()),
        ),
        h(
          'div',
          { class: 'field' },
          h('label', {}, M.tt('threat.custom.riskType', {}, 'Risikotyp')),
          sel('type', TYPE_OPTS()),
        ),
      ),
      h(
        'div',
        { class: 'rk-2col' },
        h(
          'div',
          { class: 'field' },
          h('label', {}, M.tt('threat.custom.owaspOptional', {}, 'OWASP-ID (optional)')),
          inp('owasp', { placeholder: t('v2.risiko.custom.owaspPlh') }),
        ),
        h(
          'div',
          { class: 'field' },
          h('label', {}, M.tt('threat.custom.mitreOptional', {}, 'MITRE-ID (optional)')),
          inp('mitre', { placeholder: t('v2.risiko.custom.mitrePlh') }),
        ),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', {}, M.tt('threat.custom.description', {}, 'Beschreibung')),
        h(
          'textarea',
          {
            class: 'input',
            placeholder: M.tt('threat.custom.descPlh', {}, ''),
            oninput: (e) => {
              f.desc = e.target.value;
            },
          },
          f.desc,
        ),
      ),
      h(
        'div',
        { class: 'field' },
        h('label', {}, M.tt('threat.custom.recommendedMitigations', {}, 'Empfohlene Maßnahmen')),
        inp('mit', {
          placeholder: M.tt('threat.custom.mitPlh', {}, 'Mehrere durch Kommas trennen'),
        }),
        h('span', { class: 'hint' }, t('v2.risiko.custom.mitHint')),
      ),
    ),
    actions: [
      { label: M.tt('threat.custom.cancel', {}, 'Abbrechen') },
      {
        label: existing
          ? t('v2.risiko.custom.saveChanges')
          : M.tt('threat.custom.addBtn', {}, 'Bedrohung hinzufügen'),
        primary: true,
        run: () => {
          if (!f.name.trim()) {
            toast(
              M.tt(
                'toast.threatNameRequired',
                {},
                'Bitte geben Sie einen Namen für die Bedrohung ein.',
              ),
              { kind: 'warning' },
            );
            nameEl.focus();
            return false;
          }
          const before = {
            c: M.snapshot('customThreats'),
            a: M.snapshot('assessments'),
            v: M.snapshot('catalogVersions'),
            n: store.get('customIdCounter'),
          };
          const id = existing ? existing.number : nextCustomId();
          if (!existing) {
            const wb = store.ui('risiko.wb', () => ({
              sel: null,
              q: '',
              f: {},
              sort: 'id',
              multi: [],
              queue: null,
            }));
            wb.sel = String(id);
            wb.q = '';
            wb.f = {};
            wb.queue = null;
          }
          const rec = {
            id,
            number: id,
            name: f.name.trim(),
            phaseId: f.phaseId,
            phase: f.phaseId,
            type: f.type,
            riskType: f.type,
            desc:
              f.desc.trim() ||
              M.tt('threat.custom.defaultDesc', {}, 'Benutzerdefinierte Bedrohung.'),
            mit: f.mit
              .split(',')
              .map((x) => x.trim())
              .filter(Boolean),
            mappings: { owasp: f.owasp ? [f.owasp] : [], mitre: f.mitre ? [f.mitre] : [] },
            owasp: f.owasp || 'N/A',
            mitre: f.mitre || 'N/A',
            nist: 'N/A',
            eu_ai_act: 'N/A',
            iso42001: 'N/A',
            iso27001: 'N/A',
            bsi: 'N/A',
            biml: 'N/A',
            custom: true,
          };
          store.update('customThreats', (l) => {
            l = l || [];
            const i = l.findIndex((x) => Number(x.id) === id);
            if (i >= 0) l[i] = rec;
            else l.push(rec);
            return l;
          });
          store.set(
            'catalogVersions',
            pushCatalogVersion(
              catalogVersions(),
              existing
                ? {
                    type: 'manual',
                    name: rec.name,
                    note: t('v2.risiko.custom.editedNote', { name: rec.name }),
                  }
                : { type: 'added', name: rec.name },
            ),
          );
          if (!existing) {
            store.set('customIdCounter', id + 1);
            M.setEntry(id, () => M.TH.blankEntry());
          }
          const undo = () => {
            store.set('customThreats', before.c || []);
            store.set('assessments', before.a || {});
            store.set('catalogVersions', before.v || []);
            store.set('customIdCounter', before.n);
          };
          toast(
            existing
              ? t('v2.risiko.custom.savedToast', { name: rec.name })
              : M.tt('toast.threatAdded', { name: rec.name }).replace('{name}', rec.name),
            { saved: true, undo, kind: 'success' },
          );
        },
      },
    ],
  });
  setTimeout(() => nameEl.focus(), 30);
}

export function deleteCustomThreat(th) {
  const before = {
    c: M.snapshot('customThreats'),
    a: M.snapshot('assessments'),
    v: M.snapshot('catalogVersions'),
  };
  store.update('customThreats', (l) => (l || []).filter((x) => Number(x.id) !== th.number));
  store.update('assessments', (a) => {
    a = a || {};
    delete a[String(th.number)];
    return a;
  });
  store.set(
    'catalogVersions',
    pushCatalogVersion(catalogVersions(), { type: 'removed', name: th.name }),
  );
  toast(M.tt('toast.customThreatRemoved', { name: th.name }).replace('{name}', th.name), {
    saved: true,
    undo: () => {
      store.set('customThreats', before.c || []);
      store.set('assessments', before.a || {});
      store.set('catalogVersions', before.v || []);
    },
  });
}

function customListDialog(ctx) {
  const list = M.customThreats();
  dialog({
    title: M.tt('threat.custom.title', {}, 'Benutzerdefinierte Bedrohungen'),
    sub: t('v2.risiko.catalog.projectSpecificN', { n: list.length }),
    body: ({ close }) =>
      h(
        'div',
        { class: 'stack' },
        list.length
          ? h(
              'div',
              { class: 'tbl-wrap' },
              h(
                'table',
                { class: 'tbl' },
                h(
                  'thead',
                  {},
                  h(
                    'tr',
                    {},
                    [
                      t('v2.risiko.col.number'),
                      t('v2.risiko.col.name'),
                      t('v2.risiko.col.phase'),
                      t('v2.risiko.col.type'),
                      '',
                    ].map((x) => h('th', {}, x)),
                  ),
                ),
                h(
                  'tbody',
                  {},
                  list.map((th) =>
                    h(
                      'tr',
                      {},
                      h('td', { class: 'mono' }, '#' + th.number),
                      h(
                        'td',
                        {},
                        th.name,
                        ' ',
                        h(
                          'span',
                          { class: 'badge custom' },
                          M.tt('catalog.custom', {}, 'Benutzerdefiniert'),
                        ),
                      ),
                      h('td', {}, M.phaseText(th.phaseId)),
                      h('td', {}, M.typeText(th.riskType)),
                      h(
                        'td',
                        {},
                        h(
                          'div',
                          { class: 'row' },
                          h(
                            'button',
                            {
                              class: 'btn s',
                              type: 'button',
                              onclick: () => {
                                close();
                                store.ui('risiko.wb', {}).sel = th.key;
                                ctx.go('risiko/bedrohungen');
                                ctx.rerender();
                              },
                            },
                            t('v2.risiko.action.open'),
                          ),
                          h(
                            'button',
                            {
                              class: 'btn s',
                              type: 'button',
                              onclick: () => {
                                close();
                                customThreatDialog(ctx, th);
                              },
                            },
                            t('v2.risiko.action.edit'),
                          ),
                          h(
                            'button',
                            {
                              class: 'btn s danger',
                              type: 'button',
                              'aria-label':
                                M.tt(
                                  'threat.custom.remove',
                                  {},
                                  'Benutzerdefinierte Bedrohung entfernen',
                                ) +
                                ' ' +
                                th.name,
                              onclick: () => {
                                close();
                                deleteCustomThreat(th);
                              },
                            },
                            t('v2.risiko.action.remove'),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            )
          : h('p', { class: 'muted' }, t('v2.risiko.custom.listEmpty')),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              close();
              customThreatDialog(ctx);
            },
          },
          icon('plus', 14),
          M.tt('threat.custom.add', {}, 'Benutzerdefinierte Bedrohung hinzufügen'),
        ),
      ),
  });
}

export function catalogHistoryDialog() {
  let note = '';
  const listEl = h('div', { class: 'stack-s' });
  const draw = () => {
    const l = [...catalogVersions()].reverse();
    append(
      clear(listEl),
      l.length
        ? l.map((e) =>
            h(
              'div',
              { class: 'subtle row' },
              h('span', { class: 'chip mono' }, 'v' + e.version),
              h(
                'span',
                { class: 'grow' },
                catalogSummary(e),
                e.note ? h('div', { class: 'muted' }, e.note) : null,
              ),
              h(
                'span',
                { class: 'faint' },
                fmtDate(e.timestamp, { dateStyle: 'medium', timeStyle: 'short' }),
              ),
            ),
          )
        : h(
            'p',
            { class: 'muted' },
            M.tt('catalogVersion.empty', {}, 'Noch keine Katalogänderungen erfasst.'),
          ),
    );
  };
  draw();
  const ta = h('textarea', {
    class: 'input',
    id: 'cv-note',
    placeholder: M.tt('catalogVersion.notePlaceholder', {}, ''),
    oninput: (e) => {
      note = e.target.value;
    },
  });
  dialog({
    title: M.tt('catalogVersion.title', {}, 'Katalog-Versionsverlauf'),
    sub: t('v2.risiko.history.sub'),
    body: h(
      'div',
      { class: 'stack' },
      h(
        'div',
        { class: 'field' },
        h('label', { class: 'req', for: 'cv-note' }, t('v2.risiko.history.note')),
        ta,
      ),
      h(
        'button',
        {
          class: 'btn pri',
          type: 'button',
          onclick: () => {
            if (!note.trim()) {
              toast(M.tt('toast.catalogVersionNoteRequired', {}, ''), { kind: 'warning' });
              ta.focus();
              return;
            }
            const next = pushCatalogVersion(catalogVersions(), {
              type: 'manual',
              note: note.trim(),
            });
            store.set('catalogVersions', next);
            note = '';
            ta.value = '';
            toast(
              M.tt('toast.catalogVersionSaved', { version: next.at(-1).version }).replace(
                '{version}',
                next.at(-1).version,
              ),
              { saved: true, kind: 'success' },
            );
            draw();
          },
        },
        M.tt('catalogVersion.saveBtn', {}, 'Katalogversion speichern'),
      ),
      listEl,
      h(
        'details',
        { class: 'disc' },
        h('summary', {}, t('v2.risiko.history.scope')),
        h(
          'div',
          { class: 'disc-b muted' },
          t('v2.risiko.history.scopeText', { version: M.TH.getCatalog()?.version || '' }),
        ),
      ),
    ),
  });
}

const COUNT_LABEL = {
  threats: t('v2.risiko.catalogCount.threats'),
  mitigations: t('v2.risiko.catalogCount.mitigations'),
  mappings: t('v2.risiko.catalogCount.mappings'),
  references: t('v2.risiko.catalogCount.references'),
  groups: t('v2.risiko.catalogCount.groups'),
  phases: t('v2.risiko.catalogCount.phases'),
  frameworks: t('v2.risiko.catalogCount.frameworks'),
  profiles: t('v2.risiko.catalogCount.profiles'),
};
function catalogInfoDialog() {
  const c = M.TH.getCatalog();
  dialog({
    title: t('v2.risiko.catalog.baseAndCustom'),
    body: h(
      'div',
      { class: 'stack' },
      h(
        'dl',
        { class: 'kv' },
        h('dt', {}, t('v2.risiko.catalog.menu')),
        h(
          'dd',
          {},
          t('v2.risiko.catalog.info', {
            id: c?.catalogId === 'riskfant.default' ? 'riskfant' : c?.catalogId || '',
            version: c?.version || '',
            date: c?.updatedAt ? fmtDate(c.updatedAt) : '',
          }),
        ),
        h('dt', {}, M.tt('catalog.base', {}, 'Basis')),
        h('dd', {}, t('v2.risiko.catalog.baseCount', { n: M.baseCount() }), ' ', null),
        M.retiredThreats().length
          ? [
              h('dt', {}, t('v2.risiko.merged.catalogLabel')),
              h(
                'dd',
                {},
                M.retiredThreats()
                  .map((x) => {
                    const s = M.successorOf(x);
                    return s
                      ? t('v2.risiko.merged.catalogItem', {
                          no: M.threatNo(x),
                          name: x.name,
                          to: M.threatNo(s),
                          toName: s.name,
                        })
                      : `${M.threatNo(x)} ${x.name}`;
                  })
                  .join('; '),
              ),
            ]
          : null,
        h('dt', {}, M.tt('catalog.custom', {}, 'Benutzerdefiniert')),
        h('dd', {}, t('v2.risiko.catalog.projectSpecificN', { n: M.customThreats().length })),
        h('dt', {}, t('v2.risiko.catalog.counters')),
        h(
          'dd',
          {},
          // Only the counters with a label of the interface (active threats and measures, mappings …).
          Object.entries(c?.counts || {})
            .filter(([k, v]) => COUNT_LABEL[k] && Number.isFinite(Number(v)))
            .map(([k, v]) => `${COUNT_LABEL[k]} ${v}`)
            .join(', '),
        ),
        h('dt', {}, t('v2.risiko.catalog.standards')),
        h('dd', {}, standardsList(c?.standards)),
        // Line that points to the catalog import of the catalog menu.
        [
          h('dt', {}, t('v2.risiko.catalog.ownCatalog')),
          h('dd', {}, t('v2.risiko.catalog.importAvailable')),
        ],
        h('dt', {}, t('v2.risiko.catalog.relevanceFlags')),
        h(
          'dd',
          {},
          t('v2.risiko.catalog.relevanceCounts', {
            privacy: M.TH.PRIVACY_RELEVANT_THREAT_IDS?.length ?? emptyText('count'),
            safety: M.TH.SAFETY_RELEVANT_THREAT_IDS?.length ?? emptyText('count'),
            security: M.TH.SECURITY_RELEVANT_THREAT_IDS?.length ?? emptyText('count'),
          }),
        ),
        h('dt', {}, t('v2.risiko.catalog.extraFields')),
        h(
          'dd',
          { class: 'stack-s' },
          h('span', {}, t('v2.risiko.catalog.extraFields1')),
          h('span', {}, t('v2.risiko.catalog.extraFields2')),
          h('span', {}, t('v2.risiko.catalog.extraFields3')),
        ),
      ),
      h('p', { class: 'muted' }, baseLegendText()),
    ),
  });
}
