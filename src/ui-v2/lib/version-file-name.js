// File name of the backup a saved version downloads. Same traceable
// scheme as every other export (export/utils.js buildFilename: brand prefix, system name, module
// label, timestamp, Assessment-ID) with the label of the shared modules
// ("Saved-Version-v1.1" / "Gespeicherte-Version-v1.1", core/analysis-state-adapter.js).
import { buildFilename } from '../../export/utils.js';
import { exportFileLabel } from '../../export/export-file-names.js';

/**
 * @param {string} version version label, e.g. "v1.1"
 * @param {{system?: object, assessmentUid?: string}} identity export identity of the document
 * @param {object} [options] overrides of buildFilename (tests: now, prefix)
 */
export const versionFileName = (version, identity = {}, options = {}) =>
  buildFilename([exportFileLabel(null, 'savedVersion'), version].filter(Boolean).join('-'), 'json', {
    system: identity.system,
    assessmentUid: identity.assessmentUid,
    ...options,
  });
