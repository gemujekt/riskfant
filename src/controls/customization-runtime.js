/**
 * Synchronous bridge consumed by the Step-2 template/runtime. Installed by the
 * application start (ui-v2/app.js) before the interface mounts; the shared
 * Step-2 renderer imports no customization module statically.
 */

import {
  GUIDANCE_OVERRIDE_IDS,
  KEY_ASSESSMENT_CUSTOMIZATION_PROFILE,
  validateCustomizationProfileImport,
} from './control-library-store.js';
import { verifyStoredCustomizationProfileSync } from './customization-profile.js';
import { AUTOSAVE_KEY } from '../contracts.js';
import { registerAction } from '../core/event-delegation.js';
import { getCurrentLanguage, t } from '../core/i18n.js';
import {
  addAllControlRecommendationsForThreat,
  addControlRecommendationById,
} from '../steps/step2-threats.js';
import {
  customizationValidationContextForSnapshot,
  inspectProjectCustomizationSnapshot,
  inspectProjectRiskModelState,
  seedProjectWithActiveCustomization,
} from '../portfolio/customization-project.js';
import { installProjectRiskModelSnapshotResolver } from '../portfolio/cockpit-data.js';
import { getActiveProjectId } from '../portfolio/projects-store.js';
import { captureWorkingCell, commitWorkingDocument } from '../core/persistence/assessment-store.js';
import {
  applyRegisteredRiskModelDescriptor,
  riskModelForProfile,
  riskModelForProfileStamp,
  resetRiskModelToBuildDefault,
} from '../data/risk-model/runtime-presets.js';
import './customization-runtime.css';

// With the repository as authority the project profile
// pin and the autosave live in the active project's working document
// (assessment store), never in the frozen localStorage cells. Reads come from the
// confirmed document, the pin is written as a verified document commit of
// only a changed cell. localStorage builds drop these branches (build define).

let activeProfile = null;
let activeProfileProjectId = null;
let controlsById = new Map();
let controlIdsByTitle = null;
const titleKey = (value) =>
  String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
let controlsByThreatId = new Map();
const allowedGuidanceIds = new Set(GUIDANCE_OVERRIDE_IDS);

function contextualProfile() {
  return activeProfileProjectId === getActiveProjectId() ? activeProfile : null;
}

function languageCode(language) {
  return language === 'en' ? 'en' : 'de';
}

function localized(value, language, fallback = '') {
  if (!value || typeof value !== 'object') return String(fallback || '');
  const lang = languageCode(language);
  const other = lang === 'de' ? 'en' : 'de';
  return String(value[lang] || value[other] || fallback || '');
}

function localizedGuidance(value, language) {
  if (!value || typeof value !== 'object') return null;
  if (typeof value.de === 'string' || typeof value.en === 'string') {
    const description = localized(value, language);
    return description
      ? {
          description,
          examples: [],
          assessmentRules: [],
          external: true,
          trustStatus: 'external-unreviewed',
        }
      : null;
  }
  const description = localized(value.description, language);
  if (!description) return null;
  const localizeList = (items) =>
    (Array.isArray(items) ? items : []).map((item) => localized(item, language)).filter(Boolean);
  return {
    description,
    examples: localizeList(value.examples),
    assessmentRules: localizeList(value.assessmentRules),
    external: true,
    trustStatus: 'external-unreviewed',
  };
}

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function stableThreatId(threat) {
  const explicit = String(threat?.id || '').trim();
  if (explicit) return explicit;
  const number = Number(threat?.number);
  return Number.isInteger(number) && number > 0 ? `T-${String(number).padStart(3, '0')}` : '';
}

function runtimeLabels(language) {
  if (languageCode(language) === 'en') {
    return {
      heading: 'Custom controls (assessment profile)',
      badge: 'Assigned profile',
      addAll: '+ Add all',
      addOne: 'Add custom control to planned mitigations',
      info: 'Show custom control information',
      emptyProfile: 'The assigned assessment profile contains no custom controls.',
      emptyThreat:
        'The assigned assessment profile contains custom controls, but none is linked to this threat.',
      notice:
        'Only controls explicitly linked to this threat are shown. They extend the standard catalog and remain bound to the assigned assessment profile.',
      offeringLabel: 'Consultant offering reference',
      externalNotice:
        'Externally imported consultant control; not editorially reviewed by the application publisher.',
      provider: 'Provider',
      product: 'Product or service',
      reference: 'Reference',
    };
  }
  return {
    heading: 'Individuelle Maßnahmen (Assessment-Profil)',
    badge: 'Zugewiesenes Profil',
    addAll: '+ Alle hinzufügen',
    addOne: 'Individuelle Maßnahme zu den geplanten Maßnahmen hinzufügen',
    info: 'Informationen zur individuellen Maßnahme anzeigen',
    emptyProfile: 'Das zugewiesene Assessment-Profil enthält keine individuellen Maßnahmen.',
    emptyThreat:
      'Das zugewiesene Assessment-Profil enthält individuelle Maßnahmen, aber keine davon ist mit dieser Bedrohung verknüpft.',
    notice:
      'Es werden nur Maßnahmen angezeigt, die ausdrücklich mit dieser Bedrohung verknüpft sind. Sie ergänzen den Standardkatalog und bleiben an das zugewiesene Assessment-Profil gebunden.',
    offeringLabel: 'Angebotsbezug des Beraters',
    externalNotice:
      'Extern importierte Beratermaßnahme; nicht redaktionell durch den Herausgeber der Anwendung geprüft.',
    provider: 'Anbieter',
    product: 'Produkt oder Leistung',
    reference: 'Referenz',
  };
}

function offeringText(control, language) {
  const labels = runtimeLabels(language);
  const parts = [labels.externalNotice];
  const provider = String(control?.offering?.providerName || control?.provenance?.publisher || '');
  const product = localized(control?.offering?.productName, language);
  const reference = String(control?.offering?.offerReference || '');
  if (provider) parts.push(`${labels.provider}: ${provider}`);
  if (product) parts.push(`${labels.product}: ${product}`);
  if (reference) parts.push(`${labels.reference}: ${reference}`);
  return parts.join(' · ');
}

function presentation(control, language) {
  if (!control) return null;
  const lang = languageCode(language);
  return {
    id: control.id,
    title: localized(control.title, lang, control.id),
    what: localized(control.controlObjective, lang),
    when: localized(control.applicabilityCondition, lang),
    implementation: Array.isArray(control.implementationSteps)
      ? control.implementationSteps.map((step) => localized(step, lang)).filter(Boolean)
      : [],
    evidence: localized(control.evidenceExample, lang),
    test: localized(control.testProcedure, lang),
    ownerRole: String(control.ownerRole || ''),
    residualRisk: localized(control.residualRiskCriterion, lang),
    frequency: String(control.frequency || ''),
    offerNote: localized(control.offering?.note, lang),
    providerName: String(control.offering?.providerName || control.provenance?.publisher || ''),
    productName: localized(control.offering?.productName, lang),
    offerReference: String(control.offering?.offerReference || ''),
    offeringLabel: runtimeLabels(lang).offeringLabel,
    offeringText: offeringText(control, lang),
    external: true,
  };
}

function assignedProfileBadge(language) {
  const labels = runtimeLabels(language);
  const profile = contextualProfile();
  const name = localized(profile?.displayName, language, profile?.profileId || '');
  const version = String(profile?.profileVersion || '');
  const identity = [name, version ? `v${version}` : ''].filter(Boolean).join(' · ');
  const identityText = identity ? `${labels.badge}: ${identity}` : labels.badge;
  const identityCharacters = Array.from(identityText);
  const fullText =
    identityCharacters.length > 240
      ? `${identityCharacters.slice(0, 237).join('')}…`
      : identityText;
  const characters = Array.from(fullText);
  const visibleText = characters.length > 120 ? `${characters.slice(0, 117).join('')}…` : fullText;
  return { fullText, visibleText };
}

function renderAssignedProfileBadge(language) {
  const badge = assignedProfileBadge(language);
  return `<span class="rkf-custom-controls-badge" title="${esc(badge.fullText)}" aria-label="${esc(badge.fullText)}">${esc(badge.visibleText)}</span>`;
}

function renderThreatControls(threat) {
  const threatId = stableThreatId(threat);
  const number = Number(threat?.number);
  if (!threatId || !Number.isInteger(number) || number < 1) return '';
  const controls = controlsByThreatId.get(threatId) || [];
  const language = getCurrentLanguage();
  const labels = runtimeLabels(language);
  const profile = contextualProfile();
  if (!profile) return '';
  const profileBadge = renderAssignedProfileBadge(language);
  if (!controls.length) {
    const emptyMessage = profile.controls.length ? labels.emptyThreat : labels.emptyProfile;
    return (
      `<section class="rkf-custom-controls rkf-custom-controls--empty" id="custom-rec-mit-${esc(number)}" data-rkf-custom-threat-id="${esc(threatId)}" data-rkf-custom-threat-number="${esc(number)}" aria-label="${esc(labels.heading)}">` +
      `<div class="rkf-custom-controls-head"><div class="rkf-custom-controls-title">` +
      `<span class="lbl">${esc(labels.heading)}</span>${profileBadge}` +
      `</div></div><p class="rkf-custom-controls-empty">${esc(emptyMessage)}</p></section>`
    );
  }
  const tags = controls
    .map((control) => {
      const title = localized(control.title, language, control.id);
      return (
        `<span class="tag rec-mit-tag rkf-custom-control-tag" data-control-id="${esc(control.id)}">` +
        `<button type="button" class="rkf-custom-control-add" data-action="addCustomControlMitigation" data-id="${esc(number)}" data-control-id="${esc(control.id)}" title="${esc(labels.addOne)}" aria-label="${esc(`${labels.addOne}: ${title}`)}">` +
        `<span class="rec-mit-plus" aria-hidden="true">+</span><span>${esc(title)}</span></button>` +
        `<button type="button" class="mit-info-btn" data-action="showMitigationInfo" data-mitigation-info-id="${esc(control.id)}" aria-label="${esc(`${labels.info}: ${title}`)}" title="${esc(`${labels.info}: ${title}`)}"></button>` +
        `</span>`
      );
    })
    .join('');

  return (
    `<section class="rkf-custom-controls" id="custom-rec-mit-${esc(number)}" data-rkf-custom-threat-id="${esc(threatId)}" data-rkf-custom-threat-number="${esc(number)}" aria-label="${esc(labels.heading)}">` +
    `<div class="rkf-custom-controls-head"><div class="rkf-custom-controls-title">` +
    `<span class="lbl">${esc(labels.heading)}</span>${profileBadge}` +
    `</div><button type="button" class="mit-add-all-btn" data-action="addAllCustomControlMitigations" data-id="${esc(number)}">${esc(labels.addAll)}</button></div>` +
    `<div class="tags-row">${tags}</div>` +
    `<p class="rkf-custom-controls-notice">${esc(labels.notice)}</p>` +
    `</section>`
  );
}

const runtime = Object.freeze({
  getProfileSnapshot() {
    const profile = contextualProfile();
    if (!profile) return null;
    return typeof structuredClone === 'function'
      ? structuredClone(profile)
      : JSON.parse(JSON.stringify(profile));
  },
  async prepareCombinedImport(profile, options = {}) {
    const source = options.snapshot || currentAssessmentCustomizationSnapshot();
    let autosave = {};
    try {
      const raw = source?.[AUTOSAVE_KEY];
      autosave = raw ? (typeof raw === 'string' ? JSON.parse(raw) : raw) : {};
      if (!autosave || typeof autosave !== 'object' || Array.isArray(autosave)) {
        throw new Error('invalid-assessment-autosave');
      }
    } catch (error) {
      throw customizationDependencyError(
        'invalid-assessment-autosave',
        'Assessment autosave is invalid.',
        { error },
      );
    }
    let assessmentRiskModel = riskModelForProfile(profile);
    if (Object.hasOwn(autosave, 'riskModel')) {
      try {
        assessmentRiskModel = riskModelForProfileStamp(profile, autosave.riskModel);
      } catch (error) {
        throw customizationDependencyError(
          'risk-model-state-mismatch',
          'Project risk-model state is inconsistent.',
          { error, riskModelReason: error?.code || 'risk-model-stamp-mismatch' },
        );
      }
    }
    if (profile == null) {
      await commitAssessmentProfileCell(null);
      materialize(null, getActiveProjectId());
      applyRegisteredRiskModelDescriptor(assessmentRiskModel);
      return { ok: true, profile: null };
    }
    const validationContext = customizationValidationContextForSnapshot(source);
    const stored = verifyStoredCustomizationProfileSync(profile, validationContext);
    if (!stored.ok) {
      throw Object.assign(new Error('Invalid customization profile dependency.'), stored);
    }
    const checked = await validateCustomizationProfileImport(stored.profile, {
      preserveImportedAt: true,
      ...validationContext,
    });
    if (!checked.ok) {
      throw Object.assign(new Error('Invalid customization profile dependency.'), checked);
    }
    const serialized = JSON.stringify(checked.profile);
    await commitAssessmentProfileCell(serialized);
    materialize(checked.profile, getActiveProjectId());
    applyRegisteredRiskModelDescriptor(assessmentRiskModel);
    return { ok: true, profile: runtime.getProfileSnapshot() };
  },
  async rehydrateAssessmentSnapshot(snapshot) {
    return rehydrateCustomizationAssessmentSnapshot(snapshot);
  },
  async rehydrateCurrentAssessmentSnapshot() {
    return rehydrateCustomizationAssessmentSnapshot(currentAssessmentCustomizationSnapshot());
  },
  listForThreat(threatId) {
    if (!contextualProfile()) return [];
    return (controlsByThreatId.get(String(threatId || '')) || []).slice();
  },
  getControl(id) {
    if (!contextualProfile()) return null;
    return controlsById.get(String(id || '')) || null;
  },
  /** ID of the measure with this title in German or English, '' without one. */
  findControlIdByTitle(title) {
    if (!contextualProfile()) return '';
    if (!controlIdsByTitle) {
      controlIdsByTitle = new Map();
      for (const control of controlsById.values())
        for (const lang of ['de', 'en']) {
          const key = titleKey(control.title?.[lang]);
          if (key && !controlIdsByTitle.has(key)) controlIdsByTitle.set(key, control.id);
        }
    }
    return controlIdsByTitle.get(titleKey(title)) || '';
  },
  getControlPresentation(id, language) {
    if (!contextualProfile()) return null;
    return presentation(controlsById.get(String(id || '')) || null, language);
  },
  renderThreatControls,
  refreshRenderedThreatControls(root = typeof document !== 'undefined' ? document : null) {
    if (!root?.querySelectorAll) return { ok: false, reason: 'no-root', refreshed: 0 };
    let refreshed = 0;
    let failed = 0;
    root
      .querySelectorAll(
        '.rkf-custom-controls[data-rkf-custom-threat-id][data-rkf-custom-threat-number]',
      )
      .forEach((section) => {
        try {
          const markup = renderThreatControls({
            id: section.getAttribute('data-rkf-custom-threat-id') || '',
            number: Number(section.getAttribute('data-rkf-custom-threat-number')),
          });
          if (!markup) {
            section.remove();
            refreshed += 1;
            return;
          }
          const range = section.ownerDocument.createRange();
          range.selectNode(section);
          const replacement = range.createContextualFragment(markup).firstElementChild;
          if (!replacement) {
            failed += 1;
            return;
          }
          section.replaceWith(replacement);
          refreshed += 1;
        } catch (error) {
          failed += 1;
          console.warn('[customization] Custom controls could not be refreshed.', error);
        }
      });
    return failed
      ? { ok: false, reason: 'refresh-failed', refreshed, failed }
      : { ok: true, refreshed };
  },
  async seedNewProject(projectId) {
    return seedProjectWithActiveCustomization(projectId);
  },
  hasGuidanceOverride(helpId) {
    const profile = contextualProfile();
    return allowedGuidanceIds.has(helpId) && Boolean(profile?.guidanceOverrides?.[helpId]);
  },
  getGuidanceContent(helpId, language) {
    if (!allowedGuidanceIds.has(helpId)) return null;
    return localizedGuidance(contextualProfile()?.guidanceOverrides?.[helpId], language);
  },
  resolveGuidance(helpId, language, bundledDefault) {
    return (
      runtime.getGuidanceContent(helpId, language)?.description || String(bundledDefault ?? '')
    );
  },
  refreshGuidanceButtons(root = typeof document !== 'undefined' ? document : null) {
    if (!root?.querySelectorAll) return;
    root.querySelectorAll('[data-rkf-guidance-id]').forEach((button) => {
      const helpId = button.getAttribute('data-rkf-guidance-id') || '';
      const key = button.getAttribute('data-rkf-guidance-key') || '';
      const translated = key && t(key) !== key ? t(key) : button.getAttribute('data-tip') || '';
      button.setAttribute(
        'data-tip',
        runtime.resolveGuidance(helpId, getCurrentLanguage(), translated),
      );
    });
  },
  status() {
    const profile = contextualProfile();
    if (!profile) return { ok: false, reason: 'not-configured', projectId: getActiveProjectId() };
    return {
      ok: true,
      projectId: activeProfileProjectId,
      profileId: profile.profileId,
      profileVersion: profile.profileVersion,
      fingerprint: profile.provenance?.fingerprint || '',
      controlCount: profile.controls.length,
      guidanceOverrideCount: Object.keys(profile.guidanceOverrides || {}).length,
      riskModelPresetId: profile.riskConfiguration?.presetId || '',
    };
  },
});

function materialize(profile, projectId = getActiveProjectId()) {
  activeProfile = profile || null;
  activeProfileProjectId = projectId || null;
  controlsById = new Map();
  controlIdsByTitle = null;
  controlsByThreatId = new Map();
  for (const control of activeProfile?.controls || []) {
    controlsById.set(control.id, control);
    for (const threatId of control.sourceThreatIds || []) {
      const list = controlsByThreatId.get(threatId) || [];
      list.push(control);
      controlsByThreatId.set(threatId, list);
    }
  }
}

function resolveVerifiedSnapshotRiskModel(snapshot) {
  const state = inspectProjectRiskModelState(snapshot);
  return state.consistent ? state.riskModel : null;
}

function currentAssessmentCustomizationSnapshot() {
  const snapshot = {};
  // An unreadable or unhydrated document is never read as "no profile"
  // (fail closed).
  for (const key of [AUTOSAVE_KEY, KEY_ASSESSMENT_CUSTOMIZATION_PROFILE]) {
    const cell = captureWorkingCell(key);
    if (!cell.ok) {
      throw customizationDependencyError(
        cell.reason || 'working-document-unreadable',
        'The assessment working document could not be read.',
        { cell },
      );
    }
    if (cell.raw != null) snapshot[key] = cell.raw;
  }
  return snapshot;
}

function customizationDependencyError(reason, message, details = {}) {
  return Object.assign(new Error(message), { reason, ...details });
}

/**
 * Repository authority: write (or with `null` remove) the profile pin of the
 * active project's working document as one verified commit. An unchanged
 * cell is not committed again; a refused commit throws (nothing is reported
 * as saved before the store confirmed it).
 */
async function commitAssessmentProfileCell(serialized) {
  const committed = await commitWorkingDocument(
    [{ key: KEY_ASSESSMENT_CUSTOMIZATION_PROFILE, value: serialized }],
    { onlyChanged: true },
  );
  if (committed?.ok !== true) {
    throw customizationDependencyError(
      committed?.reason || 'storage-write-failed',
      'The assessment customization profile could not be saved.',
      { commit: committed || null },
    );
  }
}

async function verifiedAssessmentSnapshotProfile(snapshot) {
  const source = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const inspection = inspectProjectCustomizationSnapshot(source);
  if (inspection.state === 'unassigned' && inspection.openable) return null;
  if (inspection.pin?.valid && inspection.openable) {
    const context = customizationValidationContextForSnapshot(source);
    const checked = await validateCustomizationProfileImport(inspection.pin.profile, {
      preserveImportedAt: true,
      ...context,
    });
    if (!checked.ok) {
      throw customizationDependencyError(
        'invalid-customization-profile-dependency',
        'Assigned assessment customization profile is invalid.',
        { errors: checked.errors || [] },
      );
    }
    return checked.profile;
  }
  const reason = inspection.reason || 'invalid-customization-profile-dependency';
  const messages = {
    'invalid-assessment-autosave': 'Assessment autosave is invalid.',
    'missing-customization-profile-dependency':
      'Assessment autosave declares a customization profile without its assigned snapshot dependency.',
    'customization-profile-dependency-mismatch':
      'Assigned customization profile and assessment autosave do not match.',
    'invalid-embedded-customization-profile':
      'Assessment autosave contains an invalid customization profile copy.',
    'risk-model-state-mismatch': 'Project risk-model state is inconsistent.',
  };
  throw customizationDependencyError(
    reason,
    messages[reason] || 'Project customization profile is invalid (invalid-stored-profile).',
    { inspection },
  );
}

async function rehydrateCustomizationAssessmentSnapshot(snapshot) {
  const source = snapshot && typeof snapshot === 'object' ? snapshot : {};
  const profile = await verifiedAssessmentSnapshotProfile(source);
  const state = inspectProjectRiskModelState(source);
  // The state inspector already resolves the profile and exact saved hash.
  // Comparing again to today's build default would reject valid V1 profiles
  // whose implicit model came from a different source build.
  if (state.hasRiskValues && !state.consistent) {
    throw customizationDependencyError(
      'risk-model-state-mismatch',
      `Project risk-model state is inconsistent (${state.reason || 'model-id-mismatch'}).`,
      { state },
    );
  }
  return runtime.prepareCombinedImport(profile, { snapshot: source });
}

export async function installCustomizationRuntime() {
  // Verify the canonical SHA-256 before any imported text reaches Step 2.
  // A forged/tampered project snapshot therefore fails closed to built-ins.
  const snapshot = currentAssessmentCustomizationSnapshot();
  const activeProjectId = getActiveProjectId();
  installProjectRiskModelSnapshotResolver(resolveVerifiedSnapshotRiskModel);
  if (activeProjectId) {
    await rehydrateCustomizationAssessmentSnapshot(snapshot);
  } else {
    // The portfolio profile is a template only. With no active assessment the
    // assessment runtime must remain empty so no global profile can leak into a
    // later deep-link/open transition.
    materialize(null, null);
    resetRiskModelToBuildDefault();
  }
  globalThis.__rkfCustomizationRuntime = runtime;
  registerAction(
    'addCustomControlMitigation',
    (element) => {
      addControlRecommendationById(
        Number(element.getAttribute('data-id')),
        element.getAttribute('data-control-id') || '',
      );
    },
    { replace: true },
  );
  registerAction(
    'addAllCustomControlMitigations',
    (element) => {
      addAllControlRecommendationsForThreat(Number(element.getAttribute('data-id')));
    },
    { replace: true },
  );
  return runtime;
}
