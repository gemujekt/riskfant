/**
 * Canonical current versions for the three release-bound regulatory content packs.
 *
 * The EU AI Act pack can advance independently from the shared threat/GDPR
 * source registry, so consumers must not flatten every pack to the global
 * CONTENT_SOURCES_VERSION.
 */
import { CONTENT_SOURCES_VERSION } from './content-sources.js';

export const EU_AI_ACT_CONTENT_PACK_VERSION = '2026.12.22.6';

/**
 * The GDPR/EDPB pack also runs on its own content clock.
 *
 * Aliasing it to the shared source-registry version would bind a DSGVO
 * verdict to no named content state: changes to the questionnaire, the
 * Art. 35(4) list or the sources would stay invisible in the version, while an
 * unrelated threat-source bump would move it. Advance it on every DSGVO
 * content change.
 */
export const GDPR_EDPB_CONTENT_PACK_VERSION = '2026.12.22.6';

export const REGULATORY_CONTENT_PACK_VERSIONS = Object.freeze({
  'eu-ai-act': EU_AI_ACT_CONTENT_PACK_VERSION,
  'gdpr-edpb': GDPR_EDPB_CONTENT_PACK_VERSION,
  'threat-analysis': CONTENT_SOURCES_VERSION,
});
