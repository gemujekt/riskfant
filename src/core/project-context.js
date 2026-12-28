/** Read-only context for portable imports and recovery, without assessment writers. */
import { composeContentVersion } from '../data/content-version.js';
import { getActiveRiskModel } from '../data/risk-model/index.js';
import { riskModelStamp } from '../data/risk-model/fingerprint.js';
import { riskModelForProfile } from '../data/risk-model/runtime-presets.js';
import { catalogRuntimeView, getDefaultCatalog } from '../data/threats/index.js';
import { readEmbeddedCatalog } from './catalog-upload.js';
import { storedCatalog } from './session-only-catalog.js';
import { getCurrentLanguage, tFor } from './i18n.js';

/**
 * Project files and imports refer to the stored catalog, never to one imported for this session.
 * `catalogFor` gives the catalog of a document or a file: its own one, without one the shipped one.
 * `content` is the own catalog as checked and cleaned, the only form that may be stored.
 * `riskModelFor` does the same for the risk model, which comes with the customization profile.
 */
export function currentContractContext(riskModel = getActiveRiskModel() || {}) {
  const describeModel = (model) => ({
    id: model.id || '',
    version: model.version || model.schemaVersion || '',
    schemaVersion: model.schemaVersion || model.version || '',
    canonicalHash: riskModelStamp(model).canonicalHash,
  });
  const describe = (catalog) => ({
    // An own catalog may come without both, for example as a plain list of threats; a project file
    // always names them.
    id: catalog.catalogId || catalog.id || 'own-catalog',
    version: catalog.version || '1',
    fingerprint: composeContentVersion(catalog, riskModel).fingerprint || '',
    threats: Array.isArray(catalog.threats) ? catalog.threats : [],
    // Merged (retired) threats stay known to the project file, so documents that still hold
    // data on them can be exported, checked and restored.
    retiredThreats: Array.isArray(catalog.retiredThreats) ? catalog.retiredThreats : [],
  });
  return {
    catalog: describe(storedCatalog() || {}),
    shippedCatalog: getDefaultCatalog(),
    catalogFor(raw) {
      if (!raw) return describe(getDefaultCatalog());
      const content = readEmbeddedCatalog(raw);
      return content ? { ...describe(catalogRuntimeView(content)), content } : null;
    },
    riskModel: describeModel(riskModel),
    riskModelFor(profile) {
      try {
        return describeModel(riskModelForProfile(profile));
      } catch {
        return null;
      }
    },
    resolveCatalogText: (labelKey, locale = getCurrentLanguage()) => {
      if (!labelKey) return '';
      const resolved = tFor(labelKey, locale);
      return resolved && resolved !== labelKey ? resolved : '';
    },
  };
}
