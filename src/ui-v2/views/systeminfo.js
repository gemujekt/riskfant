// System information: master data, system profile (or system type), certifications, catalogue.
// Status and versioning and the project backup live in the project menu and the status centre
// (shell/menus.js).
// With the system profile feature (profileFeature) the threat selection follows five questions
// (guided system profile, threat-profiles/system-profile-model.js). System type, user group and
// deployment phase then follow from the profile and are written into the project fields, so reports,
// exports and the portfolio keep reading them. Without the feature the view shows the system type
// tiles and the phase and user group fields.
import { h, icon, fmtDate, fmtSavedAt } from '../lib/dom.js';
import { afterPress, captureFocus, restoreFocus } from '../lib/focus.js';
import { registerView, registerSearch } from '../lib/registry.js';
import { t, getState } from '../lib/rkf.js';
import { store } from '../lib/store.js';
import { recordStep, revertAdded, revertEntries } from '../lib/undo.js';
import { normalizeSystemTypes } from '../../core/analysis-state-adapter.js';
import { SYSTEM_PROFILE_STATE_KEY } from '../../core/system-profile-state.js';
import * as M from '../modules/risiko/model.js';
import {
  pickCatalogFile,
  importLabel,
  importSub,
  exportCatalog,
  useShippedCatalog,
} from '../modules/risiko/catalog-io.js';
import { certIntroText } from '../lib/module-names.js';
import { lang } from '../lib/lang.js';
import { optionHelp, phaseQuestionNote } from '../../threat-profiles/system-profile-effect.js';
import { purposeLegalText } from '../../threat-profiles/ai-act-purposes.js';
import { go } from '../shell/services.js';
import { customListDialog } from '../modules/risiko/catalog.js';

const SP = M.SP;
const SYSTEM_TYPES = [
  ['RAG Chatbot (Internal)', 'ragInternal'],
  ['RAG Chatbot (Public)', 'ragPublic'],
  ['LLM API Integration', 'llmApi'],
  ['Agentic AI System', 'agentic'],
  ['ML Classification Model', 'mlClass'],
  ['Generative Image Model', 'genImage'],
  ['Other', 'other'],
];
const TYPE_LABEL_KEY = Object.fromEntries(SYSTEM_TYPES.map(([v, k]) => [v, `sysType.${k}`]));
const PHASES = ['planning', 'development', 'pilot', 'production'];
const GROUPS = ['internal', 'external', 'both', 'systems'];
const CERTS = () => [
  ['iso27001', 'ISO/IEC 27001', t('v2.views.system.cert.iso27001')],
  ['iso42001', 'ISO/IEC 42001', t('v2.views.system.cert.iso42001')],
  ['iso27701', 'ISO/IEC 27701:2025', t('v2.views.system.cert.iso27701')],
  ['iec62443', 'ISA/IEC 62443', t('v2.views.system.cert.iec62443')],
];
const SIGNALS = [
  ['v2.views.system.signal.vector', /vektor|embedding|retrieval/i],
  ['v2.views.system.signal.rag', /\brag\b|wissensbasis/i],
  ['v2.views.system.signal.memory', /memory|gedächtnis|speicher|fallkontext/i],
  ['v2.views.system.signal.tenant', /mandant|tenant/i],
  ['v2.views.system.signal.graph', /knowledge graph|wissensgraph/i],
  ['v2.views.system.signal.upload', /upload|user-generated|nutzergeneriert/i],
  [
    'v2.views.system.signal.public',
    /öffentlich|extern|kunde|bürger|patient|minderjährig|internet/i,
  ],
];

export const projectOf = () => {
  const d = store.doc;
  const p = d.project || {};
  const s = d.system || {};
  return {
    name: p.name ?? s.name ?? '',
    owner: p.owner ?? s.owner ?? '',
    deploymentPhase: p.deploymentPhase ?? s.phase ?? '',
    userGroup: p.userGroup ?? s.users ?? '',
    // Canonical values (restore-path resolver): a stored "RAG Chatbot public" ticks the same tile and
    // reads the same label as "RAG Chatbot (Public)".
    systemTypes: normalizeSystemTypes(p.systemTypes ?? s.systemTypes ?? []),
    appId: p.appId ?? s.appId ?? '',
    grcRefId: p.grcRefId ?? s.grcId ?? '',
    description: p.description ?? s.description ?? s.desc ?? '',
    iso27001: p.iso27001 ?? d.iso?.iso27001 ?? false,
    iso42001: p.iso42001 ?? d.iso?.iso42001 ?? false,
    iso27701: p.iso27701 ?? d.iso?.iso27701 ?? false,
    iec62443: p.iec62443 ?? d.iso?.iec62443 ?? false,
  };
};
const SYSTEM_FIELD = {
  name: 'name',
  owner: 'owner',
  deploymentPhase: 'phase',
  userGroup: 'users',
  appId: 'appId',
  grcRefId: 'grcId',
  description: 'description',
  systemTypes: 'systemTypes',
};
function writeProjectField(key, value) {
  store.set('project.' + key, value, { silent: true });
  if (SYSTEM_FIELD[key]) store.set('system.' + SYSTEM_FIELD[key], value, { silent: true });
}
function setProject(key, value) {
  writeProjectField(key, value);
  store.emit({ type: 'doc', path: 'project.' + key });
}

export function requiredDone() {
  const p = projectOf();
  return [p.name.trim(), p.systemTypes.length, p.deploymentPhase, p.userGroup, p.owner.trim()].filter(
    Boolean,
  ).length;
}

const catalogStand = (v) => {
  const m = /^(\d{4})\.(\d{2})\.(\d{2})/.exec(String(v || ''));
  return m ? fmtDate(`${m[1]}-${m[2]}-${m[3]}T12:00:00`) : String(v || '');
};
export function register() {
  registerView({
    route: 'system',
    title: t('step1.title'),
    nav: {
      group: 'Systemakte',
      label: t('step1.title'),
      order: 2,
      status: () => {
        const n = requiredDone();
        return {
          state: n === 5 ? 'done' : n ? 'part' : 'none',
          p: n * 20,
          text: t('v2.views.system.requiredShort', { n }),
        };
      },
    },
    render,
  });
  // Search: the answers of the system profile when the feature is on, otherwise the system types.
  registerSearch((q) =>
    M.profileFeature()
      ? SP.PROFILE_AXES.flatMap((axis) =>
          SP.optionsFor(axis)
            .map((o) => M.profileOptionLabel(axis, o.id))
            .filter((l) => l.toLowerCase().includes(q))
            .map((l) => ({
              label: t('v2.sp.search', { option: l }),
              sub: t('step1.title'),
              route: 'system',
              kind: t('v2.views.system.searchKind'),
            })),
        )
      : SYSTEM_TYPES.filter(([, k]) => t(`sysType.${k}`).toLowerCase().includes(q)).map(
          ([, k]) => ({
            label: t('v2.views.system.searchType', { type: t(`sysType.${k}`) }),
            sub: t('step1.title'),
            route: 'system',
            kind: t('v2.views.system.searchKind'),
          }),
        ),
  );
}

/** Element that redraws itself on every document change while it is in the page. */
function live(build) {
  const host = h('div', { class: 'stack-s' });
  const draw = () => host.replaceChildren(...[build()].flat().filter(Boolean));
  draw();
  const off = store.subscribe((e) => {
    if (!host.isConnected) {
      if (host.dataset.mounted) off();
      return;
    }
    host.dataset.mounted = '1';
    if (e.type === 'doc') afterPress(draw);
  });
  return host;
}

function render(el, ctx) {
  const p = projectOf();
  const withProfile = M.profileFeature();
  const firstModuleRoute = 'risiko/bedrohungen';
  const firstModuleLabel = t('v2.views.system.toThreats');
  const requiredPill = () => {
    const n = requiredDone();
    return h(
      'span',
      { class: `pill ${n === 5 ? 'ok' : 'warn'}` },
      t('v2.views.system.requiredCount', { n }),
    );
  };
  const pillHost = h('span', { class: 'row-nw' }, requiredPill());
  const next = h(
    'button',
    { class: 'btn', type: 'button', onclick: () => ctx.go(firstModuleRoute) },
    firstModuleLabel,
    icon('chevron', 14),
  );
  // The way on stands out once the required details are there.
  const markNext = () => next.classList.toggle('pri', requiredDone() === 5);
  markNext();
  const page = h(
    'div',
    { class: 'page si' },
    h(
      'div',
      { class: 'page-h' },
      h(
        'div',
        { class: 'stack-s' },
        h('div', { class: 'eyebrow' }, t('v2.views.common.systemRecord')),
        h('h1', {}, t('step1.title')),
        h('p', {}, withProfile ? t('v2.sp.pageIntro') : t('v2.views.system.intro')),
      ),
      h(
        'div',
        { class: 'row' },
        pillHost,
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => document.querySelector('.topbar .btn[aria-haspopup="menu"]')?.click(),
          },
          icon('history', 14),
          t('v2.views.system.versionSaved', {
            version: store.get('versioning.current', 'v1.0'),
            time: fmtSavedAt(store.lastSavedAt),
          }),
        ),
        next,
      ),
    ),
    stammdaten(p, withProfile),
    withProfile ? profilePanel(ctx) : systemTypes(p, ctx),
    h('div', { class: 'si-grid' }, certifications(p, ctx), catalogCard(ctx)),
  );
  el.append(page);
  // The required-details counter follows the profile answers without re-rendering the page.
  const off = store.subscribe((e) => {
    if (!page.isConnected) {
      if (page.dataset.mounted) off();
      return;
    }
    page.dataset.mounted = '1';
    if (e.type !== 'doc') return;
    pillHost.replaceChildren(requiredPill());
    markNext();
  });
}

function field(label, control, { req, hint, id } = {}) {
  return h(
    'div',
    { class: 'field' },
    h('label', { class: req ? 'req' : '', for: id }, label),
    control,
    hint ? h('span', { class: 'hint' }, hint) : null,
  );
}

function stammdaten(p, withProfile) {
  const input = (key, ph, id) =>
    h('input', {
      class: 'input',
      id,
      value: p[key] || '',
      placeholder: ph,
      oninput: (e) => setProject(key, e.target.value),
    });
  const segOf = (key, values, labelKey) =>
    h(
      'div',
      { class: 'seg wide', role: 'radiogroup' },
      values.map((v) =>
        h(
          'button',
          {
            type: 'button',
            role: 'radio',
            'aria-checked': String(p[key] === v),
            onclick: (e) => {
              setProject(key, p[key] === v ? '' : v);
              p[key] = p[key] === v ? '' : v;
              e.currentTarget.parentElement
                .querySelectorAll('button')
                .forEach((b, i) => b.setAttribute('aria-checked', String(values[i] === p[key])));
            },
          },
          t(labelKey + v),
        ),
      ),
    );
  const signals = SIGNALS.filter(([, re]) => re.test(`${p.description} ${p.userGroup}`)).map(
    ([l]) => t(l),
  );
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'si-stamm' },
    h('h2', { id: 'si-stamm' }, t('step1.projectInfo')),
    h(
      'div',
      { class: 'si-grid' },
      h(
        'div',
        { class: 'stack' },
        field(t('step1.systemName'), input('name', t('step1.systemNamePlh'), 'si-name'), {
          req: true,
          id: 'si-name',
        }),
        field(t('step1.owner'), input('owner', t('step1.ownerPlh'), 'si-owner'), {
          req: true,
          id: 'si-owner',
        }),
        field(
          t('step1.description'),
          h(
            'textarea',
            {
              class: 'input',
              id: 'si-desc',
              rows: 3,
              placeholder: t('step1.descPlh'),
              oninput: (e) => setProject('description', e.target.value),
            },
            p.description || '',
          ),
          {
            id: 'si-desc',
            // Signal words drive nothing when the system profile decides the recommendation.
            hint: withProfile
              ? null
              : signals.length
                ? t('v2.views.system.signalsDetected', { signals: signals.join(', ') })
                : null,
          },
        ),
      ),
      h(
        'div',
        { class: 'stack' },
        // With the system profile the three project fields (system type, user group, deployment phase)
        // follow from the answers (read-only here).
        withProfile
          ? derivedFields()
          : [
              field(t('step1.deploymentPhase'), segOf('deploymentPhase', PHASES, 'phase.'), {
                req: true,
              }),
              field(t('step1.userGroup'), segOf('userGroup', GROUPS, 'userGroup.'), {
                req: true,
              }),
            ],
        h(
          'div',
          { class: 'si-2' },
          field(
            t('v2.views.system.optionalField', { label: t('step1.appId') }),
            input('appId', t('step1.appIdPlh'), 'si-app'),
            {
              id: 'si-app',
            },
          ),
          field(
            t('v2.views.system.optionalField', { label: t('step1.grcId') }),
            input('grcRefId', t('step1.grcIdPlh'), 'si-grc'),
            {
              id: 'si-grc',
            },
          ),
        ),
      ),
    ),
  );
}

/** System type, user group and deployment phase as the profile derives them (read-only). */
function derivedFields() {
  return live(() => {
    const p = projectOf();
    const none = t('systemProfile.derived.none');
    const row = (labelKey, value, hintKey, axis) => [
      h('dt', { class: 'req' }, t(labelKey)),
      h(
        'dd',
        { class: 'stack-s' },
        h('span', { class: value ? '' : 'muted' }, value || none),
        value
          ? null
          : h(
              'button',
              { class: 'linkbtn', type: 'button', onclick: () => showQuestion(axis) },
              t(hintKey),
            ),
      ),
    ];
    return [
      h('h3', {}, t('v2.sp.derived.title')),
      // The intro names only functions the build contains.
      h('p', { class: 'muted' }, t('v2.sp.derived.intro')),
      h(
        'dl',
        { class: 'kv' },
        row(
          'step1.systemType',
          p.systemTypes.map((v) => t(TYPE_LABEL_KEY[v] || 'sysType.other')).join(', '),
          'v2.sp.derived.missingType',
          'arch',
        ),
        row(
          'step1.userGroup',
          p.userGroup ? t(`userGroup.${p.userGroup}`) : '',
          'v2.sp.derived.missingUsers',
          'users',
        ),
        row(
          'step1.deploymentPhase',
          p.deploymentPhase ? t(`phase.${p.deploymentPhase}`) : '',
          'v2.sp.derived.missingPhase',
          'phase',
        ),
      ),
    ];
  });
}

function systemTypes(p, ctx) {
  const sel = new Set(p.systemTypes);
  return h(
    'section',
    {
      class: 'panel pad stack',
      'aria-labelledby': 'si-types',
    },
    h(
      'h2',
      { id: 'si-types', class: 'req' },
      `${t('step1.systemType')}, ${t('step1.multipleChoice')}`,
    ),
    h(
      'div',
      { class: 'type-grid' },
      SYSTEM_TYPES.map(([value, key]) => {
        const on = sel.has(value);
        return h(
          'div',
          { class: `type-tile${on ? ' on' : ''}` },
          h(
            'label',
            { class: 'check' },
            h('input', {
              type: 'checkbox',
              checked: on ? true : null,
              onchange: (e) => {
                const next = new Set(projectOf().systemTypes);
                e.target.checked ? next.add(value) : next.delete(value);
                setProject('systemTypes', [...next]);
                ctx.toast(t('v2.views.system.toast.typeChanged'));
                ctx.rerender();
              },
            }),
            h('span', {}, t(`sysType.${key}`)),
          ),
          h(
            'button',
            {
              class: 'btn ghost icon s',
              type: 'button',
              'aria-label': t(`sysType.${key}.definition`),
              onclick: (e) =>
                ctx.popover(
                  e.currentTarget,
                  h(
                    'div',
                    { class: 'stack-s' },
                    h('b', {}, t(`sysType.${key}.definition`)),
                    h('p', {}, t(`sysType.${key}.desc`)),
                  ),
                ),
            },
            icon('info', 14),
          ),
        );
      }),
    ),
  );
}

// ── Systemprofil (guided, five questions) ──────────────────────────────────
const STEPS = [...SP.PROFILE_AXES, 'summary'];
const spUi = () => store.ui('si.sp', () => ({ step: null }));
/** Opens a question of the panel on this page, wherever it is asked for. */
let showQuestion = () => {};
const currentProfile = () => M.systemProfile() || SP.emptySystemProfile();
const defaultStep = (profile) => SP.PROFILE_AXES.find((a) => !profile[a].length) || 'summary';
const optLabel = (axis, id) => M.profileOptionLabel(axis, id);
const optDesc = (axis, id) => {
  const key = `systemProfile.${axis}.${id}.desc`;
  const v = t(key);
  return v && v !== key ? v : '';
};

/** EU AI Act role of the open assessment (EU-KI-VO-Check), as a profile role id or ''. */
function euRole() {
  const d = store.doc;
  let role = d.euAiAct?.entityType || d.euResult?.entityType || '';
  if (!role) {
    try {
      role = getState('aiact')?.entityType || '';
    } catch {
      role = '';
    }
  }
  return SP.optionById('roles', role) ? role : '';
}

/** What the EU AI Act Check of the open assessment says about the system (profileHints). */
const euAiActFacts = () => ({ euAiActRole: euRole(), euAiActAnswers: store.doc.euAiAct?.answers });

/**
 * Save the profile; the project fields follow from the answers. One document event at the end lets
 * rail, header and lists follow.
 */
function saveProfile(next) {
  const profile = SP.normalizeSystemProfile(next) || SP.emptySystemProfile();
  store.set(`project.${SYSTEM_PROFILE_STATE_KEY}`, profile, { silent: true });
  const d = SP.deriveStep1Fields(profile);
  writeProjectField('systemTypes', d.systemTypes);
  writeProjectField('userGroup', d.userGroup);
  writeProjectField('deploymentPhase', d.deploymentPhase);
  store.emit({ type: 'doc', path: `project.${SYSTEM_PROFILE_STATE_KEY}` });
  return profile;
}
function editProfile(mutate) {
  const profile = { ...currentProfile() };
  for (const a of SP.PROFILE_AXES) profile[a] = [...profile[a]];
  mutate(profile);
  return saveProfile(profile);
}
/** Latest entry of the version history about the profile, in the language of the interface. */
function lastProfileNote() {
  const [set] = t('v2.sp.history.set').split('{');
  const notes = (store.get('versioning.history') || []).map((v) => String(v?.note || ''));
  return notes.findLast((note) => note.startsWith(set) || note === t('v2.sp.history.reset'));
}
function historyNote(note) {
  store.update('versioning', (v) => {
    v = v || { history: [] };
    v.history = Array.isArray(v.history) ? v.history : [];
    v.history.push({ num: v.current || 'v1.0', date: new Date().toISOString(), note });
    return v;
  });
}

function profilePanel(ctx) {
  const host = h('section', {
    class: 'panel pad stack',
    id: 'si-sp',
    'aria-labelledby': 'si-sp-h',
  });
  const ui = spUi();
  const draw = ({ focusStep = false } = {}) => {
    const focus = captureFocus();
    const profile = currentProfile();
    if (!STEPS.includes(ui.step)) ui.step = defaultStep(profile);
    host.replaceChildren(...buildPanel(profile, ctx, redraw).filter(Boolean));
    if (focusStep) {
      host.querySelector('.si-sp-q')?.focus({ preventScroll: true });
      const top = host.getBoundingClientRect().top;
      if (top < 0 || top > window.innerHeight * 0.6) host.scrollIntoView({ block: 'start' });
    } else {
      restoreFocus(host, focus);
    }
  };
  // Own edits redraw right away; undo, restore and other writers redraw when the profile, the step-5
  // role or the catalog changed (typing in other fields leaves the card as it is).
  const signature = () => JSON.stringify([currentProfile(), euAiActFacts(), M.allThreats().length]);
  let drawn = '';
  const redraw = (opts) => {
    drawn = signature();
    draw(opts);
  };
  redraw();
  showQuestion = (axis) => {
    ui.step = axis;
    redraw({ focusStep: true });
  };
  const off = store.subscribe((e) => {
    if (!host.isConnected) {
      if (host.dataset.mounted) off();
      return;
    }
    host.dataset.mounted = '1';
    if (e.type === 'doc' && signature() !== drawn) afterPress(redraw);
  });
  return host;
}

function buildPanel(profile, ctx, draw) {
  const ui = spUi();
  const ps = M.profileState();
  const goStep = (step) => {
    ui.step = step;
    draw({ focusStep: true });
  };
  const answered = SP.answeredCount(profile);
  const status = h(
    'span',
    { class: `pill ${answered === SP.PROFILE_AXES.length ? 'ok' : 'neutral'}` },
    t('systemProfile.answered', { n: answered, total: SP.PROFILE_AXES.length }),
  );
  return [
    h('div', { class: 'spread' }, h('h2', { id: 'si-sp-h' }, t('systemProfile.title')), status),
    h('p', { class: 'muted' }, t('v2.sp.intro')),
    stepper(profile, ui.step, goStep),
    ui.step === 'summary'
      ? summaryView(profile, ps, ctx, goStep, draw)
      : h(
          'div',
          { class: 'si-grid' },
          questionView(ui.step, profile, goStep, draw, ctx),
          effectPanel(profile, ps, ui.step, draw),
        ),
  ];
}

// Stepper of the five questions plus the summary: the number of each question in a circle, a check for
// every answered one and the current step filled in the accent colour. Steps wrap, never scroll.
function stepper(profile, active, goStep) {
  return h(
    'nav',
    { class: 'si-steps', 'aria-label': t('systemProfile.stepper') },
    h(
      'ol',
      {},
      STEPS.map((step, i) => {
        const isSummary = step === 'summary';
        const n = isSummary ? 0 : profile[step].length;
        const current = active === step;
        const done = isSummary ? SP.answeredCount(profile) === SP.PROFILE_AXES.length : n > 0;
        return h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              class: ['si-step', current && 'is-active', done && 'is-done'],
              'aria-current': current ? 'step' : null,
              'data-fk': `sp:step:${step}`,
              onclick: () => goStep(step),
            },
            h(
              'span',
              { class: 'si-step-no', 'aria-hidden': 'true' },
              done && !current ? icon('check', 13) : isSummary ? icon('list', 13) : String(i + 1),
            ),
            h(
              'span',
              { class: 'si-step-t' },
              h(
                'span',
                { class: 'si-step-l' },
                isSummary ? t('systemProfile.summaryStep') : t(`systemProfile.s.${step}`),
              ),
              h(
                'small',
                {},
                isSummary
                  ? t('systemProfile.answered', {
                      n: SP.answeredCount(profile),
                      total: SP.PROFILE_AXES.length,
                    })
                  : n
                    ? t('systemProfile.selectedCount', { n })
                    : t('systemProfile.open'),
              ),
            ),
          ),
        );
      }),
    ),
  );
}

function optionTile(axis, opt, profile, draw, ctx) {
  const on = profile[axis].includes(opt.id);
  const implied = axis === 'arch' && !on && SP.effectiveArch(profile).includes(opt.id);
  const desc = optDesc(axis, opt.id);
  const label = optLabel(axis, opt.id);
  return h(
    'div',
    { class: `type-tile${on ? ' on' : ''}` },
    h(
      'label',
      { class: 'check' },
      h('input', {
        type: 'checkbox',
        checked: on ? true : null,
        'data-fk': `sp:${axis}:${opt.id}`,
        onchange: (e) => {
          const checked = e.target.checked;
          editProfile((p) => {
            p[axis] = checked ? [...p[axis], opt.id] : p[axis].filter((x) => x !== opt.id);
          });
          draw();
        },
      }),
      h(
        'span',
        { class: 'stack-s' },
        h('span', {}, label),
        implied ? h('small', { class: 'muted' }, t('v2.sp.impliedBy')) : null,
      ),
    ),
    desc
      ? h(
          'button',
          {
            class: 'btn ghost icon s',
            type: 'button',
            'aria-label': t('v2.sp.optionInfo', { option: label }),
            'aria-haspopup': 'dialog',
            // Info field on click or keyboard (never hover only): what is meant, examples, what is
            // not meant, legal reference and the effect, derived from the recommendation rules.
            onclick: (e) =>
              ctx.popover(e.currentTarget, optionInfo(axis, opt.id, label, desc), { width: 460 }),
          },
          icon('info', 14),
        )
      : null,
  );
}

function optionInfo(axis, id, label, desc) {
  const help = optionHelp(axis, id, {
    lang: lang(),
    groupName: (g) => M.groupText(g),
    optionName: (a, x) => optLabel(a, x),
  });
  return h(
    'div',
    { class: 'stack-s sp-info', role: 'group', 'aria-label': label },
    h('b', {}, label),
    h('p', {}, desc),
    help.rows.length
      ? h(
          'dl',
          { class: 'sp-info-kv' },
          help.rows.flatMap((r) => [h('dt', {}, r.label), h('dd', {}, r.text)]),
        )
      : null,
    help.disclaimer ? h('p', { class: 'faint sp-info-note' }, help.disclaimer) : null,
  );
}

function questionView(axis, profile, goStep, draw, ctx) {
  const idx = SP.PROFILE_AXES.indexOf(axis);
  const grid = (opts) =>
    h(
      'div',
      { class: 'type-grid' },
      opts.map((o) => optionTile(axis, o, profile, draw, ctx)),
    );
  const options = SP.optionsFor(axis);
  const role = axis === 'roles' ? euRole() : '';
  const next = SP.PROFILE_AXES[idx + 1];
  return h(
    'div',
    { class: 'stack' },
    h(
      'div',
      { class: 'stack-s' },
      h(
        'div',
        { class: 'eyebrow' },
        t('v2.sp.questionOf', { n: idx + 1, total: SP.PROFILE_AXES.length }),
      ),
      h('h3', { class: 'si-sp-q', tabindex: '-1' }, t(`systemProfile.q.${axis}`)),
      h('p', { class: 'muted' }, `${t(`systemProfile.help.${axis}`)} ${t('v2.sp.multi')}`),
    ),
    axis === 'users'
      ? [
          h('h4', {}, t('systemProfile.usersUsing')),
          grid(options.filter((o) => o.block !== 'affected')),
          h('h4', {}, t('systemProfile.usersAffected')),
          grid(options.filter((o) => o.block === 'affected')),
        ]
      : grid(options),
    role
      ? h('p', { class: 'muted' }, t('v2.sp.roleFromKivo', { role: optLabel('roles', role) }))
      : null,
    // The deployment phase is no filter: the note says so with the question.
    axis === 'phase' ? h('p', { class: 'muted sp-phase-note' }, phaseQuestionNote(lang())) : null,
    axis === 'phase' && !profile.phase.length
      ? h('p', { class: 'muted' }, t('systemProfile.phaseNone'))
      : null,
    h(
      'div',
      { class: 'row' },
      idx > 0
        ? h(
            'button',
            {
              class: 'btn',
              type: 'button',
              'data-fk': 'sp:back',
              onclick: () => goStep(SP.PROFILE_AXES[idx - 1]),
            },
            icon('chevron', 13, 'flip'),
            t('systemProfile.back'),
          )
        : null,
      h(
        'button',
        {
          class: 'btn pri',
          type: 'button',
          'data-fk': 'sp:next',
          onclick: () => goStep(next || 'summary'),
        },
        next ? t('systemProfile.next') : t('systemProfile.toSummary'),
        icon('chevron', 13),
      ),
    ),
  );
}

function hintParams(hint) {
  const p = hint.params || {};
  if (hint.id === 'implied')
    return { types: (p.arch || []).map((id) => optLabel('arch', id)).join(', ') };
  if (hint.id === 'protectedGroup')
    return { group: optLabel('users', p.group), raise: p.raise, higher: p.higher };
  if (p.role) return { role: optLabel('roles', p.role) };
  if (p.purpose) return { purpose: optLabel('purpose', p.purpose), legal: purposeLegalText(p.purpose, lang()) };
  return {};
}
const HINT_KEY = {
  roleFromStep5: 'v2.sp.hint.roleFromKivo',
  roleMismatch: 'v2.sp.hint.roleMismatch',
  purposeWithoutAnswer: 'v2.sp.hint.purposeWithoutAnswer',
  phaseMissing: 'systemProfile.hint.phaseMissing',
};
function hintList(hints, draw, goStep) {
  return h(
    'div',
    { class: 'stack' },
    hints.map((hint) =>
      h(
        'div',
        // The severity hint of protected or vulnerable user groups stands out in amber, the others in blue.
        { class: `callout ${hint.id === 'protectedGroup' ? 'warn' : 'info'} si-hint` },
        icon(hint.id === 'protectedGroup' ? 'warn' : 'info', 15),
        h(
          'div',
          { class: 'stack-s' },
          h('span', {}, t(HINT_KEY[hint.id] || `systemProfile.hint.${hint.id}`, hintParams(hint))),
          hint.fix?.route
            ? h(
                'div',
                { class: 'row' },
                h(
                  'button',
                  { class: 'btn s', type: 'button', onclick: () => go(hint.fix.route) },
                  t('v2.sp.hint.toClassification'),
                ),
              )
            : hint.fix?.section
            ? h(
                'div',
                { class: 'row' },
                h(
                  'button',
                  {
                    class: 'btn s',
                    type: 'button',
                    onclick: () => goStep(hint.fix.section),
                  },
                  t('systemProfile.hint.goTo'),
                ),
              )
            : hint.fix
              ? h(
                  'div',
                  { class: 'row' },
                  h(
                    'button',
                    {
                      class: 'btn s',
                      type: 'button',
                      'data-fk': `sp:hint:${hint.fix.axis}:${hint.fix.value}`,
                      onclick: () => {
                        editProfile((p) => {
                          if (!p[hint.fix.axis].includes(hint.fix.value))
                            p[hint.fix.axis] = [...p[hint.fix.axis], hint.fix.value];
                        });
                        draw();
                      },
                    },
                    icon('plus', 12),
                    t('systemProfile.hint.add', { value: optLabel(hint.fix.axis, hint.fix.value) }),
                  ),
                )
              : null,
        ),
      ),
    ),
  );
}

/** Recommended, optional and not relevant over the active work set (same numbers as the threat list). */
const LEVEL_TONE = { recommended: 'lv-rec', optional: 'lv-opt', notRelevant: 'lv-nr' };
function effectStats(ps, compact) {
  const rows = [
    [ps.counts.recommended, t('systemProfile.level.recommended'), LEVEL_TONE.recommended],
    [ps.counts.optional, t('systemProfile.level.optional'), LEVEL_TONE.optional],
    [ps.counts.notRelevant, t('v2.sp.level.notRelevant'), LEVEL_TONE.notRelevant],
    ps.counts.none ? [ps.counts.none, t('v2.sp.level.none'), ''] : null,
  ].filter(Boolean);
  const dot = (tone) =>
    tone ? h('span', { class: `lv-dot ${tone}`, 'aria-hidden': 'true' }) : null;
  if (compact)
    return h(
      'dl',
      { class: 'kv si-lv' },
      rows.map(([n, l, tone]) => [
        h('dt', {}, dot(tone), h('span', {}, l)),
        h('dd', {}, h('b', { class: `num ${tone}` }, String(n))),
      ]),
    );
  return h(
    'div',
    { class: 'kpi-row k4' },
    rows.map(([n, l, tone]) =>
      h(
        'div',
        { class: tone ? `kpi ${tone}` : 'kpi' },
        h('b', {}, String(n)),
        h('span', { class: 'lv-l' }, dot(tone), h('span', {}, l)),
      ),
    ),
  );
}
function effectBody(ps, compact = false) {
  if (!ps.hasProfile)
    return [h('p', { class: 'muted' }, t('v2.sp.noProfile', { total: ps.total }))];
  return [
    effectStats(ps, compact),
    h('p', { class: 'muted' }, t('v2.sp.effectNote', { total: ps.total })),
    ps.counts.higherSeverity
      ? h(
          'div',
          { class: 'callout warn', role: 'note' },
          icon('warn', 15),
          h('span', {}, t('systemProfile.summaryHigher', { n: ps.counts.higherSeverity })),
        )
      : null,
  ];
}

function effectPanel(profile, ps, step, draw) {
  const hints = SP.profileHints(profile, euAiActFacts()).filter((x) => x.axis === step);
  const goStep = (s) => {
    spUi().step = s;
    draw({ focusStep: true });
  };
  return h(
    'aside',
    { class: 'subtle stack', 'aria-live': 'polite' },
    h('h3', {}, t('systemProfile.effectTitle')),
    ...effectBody(ps, true),
    hints.length
      ? [h('h4', {}, t('systemProfile.hintsTitle')), hintList(hints, draw, goStep)]
      : null,
  );
}

function summaryView(profile, ps, ctx, goStep, draw) {
  const hints = SP.profileHints(profile, euAiActFacts());
  const implied = SP.impliedArch(profile);
  return h(
    'div',
    { class: 'stack' },
    h('h3', { class: 'si-sp-q', tabindex: '-1' }, t('systemProfile.summaryTitle')),
    // Answers per question: the question with its edit button next to it, the answers as accent chips.
    h(
      'dl',
      { class: 'si-answers' },
      SP.PROFILE_AXES.map((axis, i) =>
        h(
          'div',
          { class: profile[axis].length ? 'si-answer is-done' : 'si-answer' },
          h(
            'dt',
            {},
            h('span', { class: 'si-step-no', 'aria-hidden': 'true' }, String(i + 1)),
            h('b', {}, t(`systemProfile.s.${axis}`)),
            h(
              'button',
              {
                class: 'btn s',
                type: 'button',
                'aria-label': t('v2.sp.editAria', { question: t(`systemProfile.s.${axis}`) }),
                onclick: () => goStep(axis),
              },
              t('systemProfile.edit'),
            ),
          ),
          h(
            'dd',
            { class: 'row' },
            profile[axis].length
              ? profile[axis].map((id) =>
                  h('span', { class: 'chip wrap si-ans' }, optLabel(axis, id)),
                )
              : h('span', { class: 'muted' }, t('systemProfile.notAnswered')),
            axis === 'arch'
              ? implied.map((id) =>
                  h(
                    'span',
                    { class: 'chip wrap si-ans implied' },
                    t('systemProfile.impliedPill', { type: optLabel('arch', id) }),
                  ),
                )
              : null,
          ),
        ),
      ),
    ),
    h(
      'div',
      { class: 'subtle stack' },
      h('h4', {}, t('systemProfile.effectTitle')),
      ...effectBody(ps),
      ps.hasProfile
        ? h(
            'p',
            {},
            t('systemProfile.summaryEffect', {
              recommended: ps.counts.recommended,
              optional: ps.counts.optional,
            }),
          )
        : null,
    ),
    hints.length
      ? [h('h4', {}, t('systemProfile.hintsTitle')), hintList(hints, draw, goStep)]
      : null,
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          class: 'btn pri',
          type: 'button',
          onclick: () => toAssessment(ctx),
        },
        t('systemProfile.toAssessment'),
        icon('chevron', 13),
      ),
      SP.answeredCount(profile)
        ? h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => resetProfile(ctx, draw),
            },
            t('systemProfile.reset'),
          )
        : null,
    ),
  );
}

function toAssessment(ctx) {
  const ps = M.profileState();
  if (ps.hasProfile) {
    const note = t('v2.sp.history.set', {
      profile: ps.labels.join(', '),
      recommended: ps.counts.recommended,
      optional: ps.counts.optional,
      notRelevant: ps.counts.notRelevant,
    });
    // The version history records a profile once per change.
    if (lastProfileNote() !== note) historyNote(note);
  }
  // Start with the recommended and optional threats in view; nothing leaves the assessment.
  if (ps.hasProfile) store.ui('risiko.wb', () => ({})).show = 'relevant';
  ctx.go('risiko/bedrohungen');
}

function resetProfile(ctx, draw) {
  // The project fields follow from the profile, so they go back with it or stay with it.
  const done = recordStep(
    { project: revertEntries, system: revertEntries, 'versioning.history': revertAdded },
    { whole: true },
  );
  saveProfile(SP.emptySystemProfile());
  historyNote(t('v2.sp.history.reset'));
  const undo = done();
  spUi().step = null;
  store.ui('risiko.wb', () => ({})).show = 'all';
  draw({ focusStep: true });
  ctx.toast(t('v2.sp.toast.reset'), {
    saved: true,
    undo: () => {
      const undone = undo();
      draw();
      return undone;
    },
  });
}

function certifications(p, ctx) {
  return h(
    'section',
    { class: 'panel pad stack', 'aria-labelledby': 'si-cert' },
    h(
      'div',
      { class: 'row-nw' },
      h('h2', { id: 'si-cert' }, t('step1.certifications')),
      h(
        'button',
        {
          class: 'btn ghost icon s',
          type: 'button',
          'aria-label': t('v2.views.system.certNote'),
          onclick: (e) =>
            ctx.popover(e.currentTarget, h('p', {}, t('certifications.help')), { width: 420 }),
        },
        icon('info', 14),
      ),
    ),
    // The verification caveat always, then every module of this build whose report
    // shows the certifications (all three module reports do).
    h(
      'p',
      { class: 'muted' },
      certIntroText(),
    ),
    h(
      'div',
      { class: 'cert-grid' },
      CERTS().map(([key, name, sub]) =>
        h(
          'div',
          { class: 'cert' },
          h(
            'label',
            { class: 'switch' },
            h('input', {
              type: 'checkbox',
              role: 'switch',
              checked: p[key] ? true : null,
              onchange: (e) => setProject(key, e.target.checked),
            }),
            h('span', {}, h('b', {}, name), h('small', {}, sub)),
          ),
          h(
            'button',
            {
              class: 'btn ghost icon s',
              type: 'button',
              'aria-label': t('v2.views.system.certCheckpoints', { name }),
              onclick: (e) =>
                ctx.popover(e.currentTarget, h('p', {}, t(`certifications.${key}.help`)), {
                  width: 420,
                }),
            },
            icon('info', 14),
          ),
        ),
      ),
    ),
  );
}

// Active threats of a catalog: retired entries stay in the file for history but are not assessed.
const activeCount = (cat) => (cat?.threats || []).filter((th) => th && !th.status).length;

function catalogCard(ctx) {
  const custom = store.get('customThreats', []) || [];
  // A catalog imported for this session is the active one until reload.
  const own = null || store.get('threatCatalog');
  const standard = M.TH.getDefaultCatalog?.() || M.TH.getCatalog();
  return h(
    'section',
    {
      class: 'panel pad stack',
      'aria-labelledby': 'si-cat',
    },
    h('h2', { id: 'si-cat' }, t('threatCatalog.title')),
    h(
      'p',
      { class: 'muted' },
      // The catalog size comes from the active catalog, never from a fixed number in the text.
      t('v2.sp.catalog.info', { n: activeCount(standard) }),
    ),
    h(
      'dl',
      { class: 'kv' },
      h('dt', {}, t('v2.views.system.catalog.active')),
      h(
        'dd',
        {},
        // The catalog version (YYYY.MM.DD.n) reads as its date ("Stand DD.MM.YYYY"); an imported
        // catalog of the assessment is named as such.
        own && Array.isArray(own.threats)
          ? t('v2.views.system.catalog.imported', {
              name: own.name || t('v2.views.system.catalog.unnamed'),
              n: activeCount(own),
            })
          : t('v2.views.system.catalog.standard', {
              version: catalogStand(standard?.version),
              n: activeCount(standard),
            }),
      ),
      h('dt', {}, t('v2.views.system.catalog.custom')),
      h('dd', {}, String(custom.length)),
      // Storage of the own threats: kept permanently in the assessment.
      [
        h('dt', {}, t('v2.views.system.catalog.storage')),
        h('dd', {}, t('v2.views.system.catalog.storagePermanent')),
      ],
    ),
    h(
      'div',
      { class: 'row' },
      // Catalog import and export (modules/risiko/catalog-io.js), the same functions as in the
      // catalog menu of the threat list.
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          title: importSub(),
          onclick: () => pickCatalogFile({ rerender: () => ctx.rerender() }),
        },
        icon('upload', 14),
        importLabel(),
      ),
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          title: t('v2.risiko.catalogIo.exportSub'),
          onclick: () => exportCatalog(),
        },
        icon('download', 14),
        t('threatCatalog.export'),
      ),
      h(
        'button',
        {
          class: 'btn',
          type: 'button',
          onclick: () => customListDialog(ctx),
        },
        t('v2.views.system.catalog.manageCustom'),
      ),
      own
        ? h(
            'button',
            {
              class: 'btn',
              type: 'button',
              title: t('v2.risiko.catalogIo.useShippedSub'),
              onclick: () => useShippedCatalog({ rerender: () => ctx.rerender() }),
            },
            t('v2.risiko.catalogIo.useShipped'),
          )
        : null,
    ),
  );
}
