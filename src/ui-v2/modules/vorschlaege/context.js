// What a proposal file is checked against: the catalogue, profile rules and risk model of the open
// assessment, and the release writers adopting uses.
import * as M from '../risiko/model.js';
import * as SP from '../../../threat-profiles/system-profile-model.js';
import { lang } from '../../lib/lang.js';
import { t } from '../../lib/rkf.js';
import { setBlockCatalog } from './doc.js';

/**
 * The catalogue threats a proposal can refer to, by catalogue id. The same Map is handed back while
 * the catalogue is the same, so a stored block is checked once per content and catalogue.
 */
let threatCache = { catalog: null, threats: null };
export function catalogThreats() {
  // The catalogue in use is one object for as long as it applies (model.js keeps it), so its
  // identity tells a change apart, also between two catalogues of the same version and size. The
  // threats are read again only then.
  const catalog = M.activeBaseCatalog();
  if (threatCache.catalog !== catalog || !threatCache.threats)
    threatCache = {
      catalog,
      threats: new Map(
        M.allThreats()
          .filter((th) => !th.custom)
          .map((th) => [
            th.id,
            { key: th.key, mitigationIds: new Set(th.mitigations.map((m) => m.id)) },
          ]),
      ),
    };
  return threatCache.threats;
}
// A stored proposal block is checked against this catalogue whenever it is read (doc.js blockOf).
setBlockCatalog(catalogThreats);

export function checkContext() {
  return {
    threats: catalogThreats(),
    profileOptions: Object.fromEntries(
      SP.PROFILE_AXES.map((a) => [a, new Set(SP.optionsFor(a).map((o) => o.id))]),
    ),
    riskModelId: M.model()?.id,
    catalogVersion: String(M.activeBaseCatalog()?.version || ''),
    rulesVersion: SP.SYSTEM_PROFILE_RULES_VERSION,
  };
}

/** Every proposed profile answer as a label, lifecycle phase included (it is adopted with the rest). */
export const proposedProfileLabels = (profile) =>
  SP.PROFILE_AXES.flatMap((axis) =>
    (profile?.[axis] || []).map((id) => M.profileOptionLabel(axis, id)),
  );

export const keyOfFactory = (ctx) => (threatId) => ctx.threats.get(threatId).key;

export function writeHelpers(th) {
  return {
    TH: M.TH,
    EV: M.EV,
    model: M.model(),
    mitLabel: (id) => th.mitigations.find((m) => m.id === id)?.label || id,
    locale: lang(),
    threatId: th.id,
  };
}

/** Whether the threat already has a decision in the open assessment. */
export const isDecided = (key) => M.entryOf(key).relevant != null;

/** Answers of the open assessment's system profile per axis; null when it has none. */
export function currentProfileAxes() {
  const p = M.systemProfile();
  if (!p) return null;
  const axes = Object.fromEntries(
    SP.PROFILE_AXES.map((a) => [a, Array.isArray(p[a]) ? p[a] : []]).filter(([, v]) => v.length),
  );
  return Object.keys(axes).length ? axes : null;
}

// An assessment nobody has named yet is called by the placeholder name the header shows.
export const openAssessmentName = () =>
  M.snapshot('system')?.name || M.snapshot('project')?.name || t('v2.shell.common.newAssessment');
