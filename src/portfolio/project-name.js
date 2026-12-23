// Name of an assessment as the portfolio shows it. The document carries the name the header shows
// and every input writes (system info, rename, import), so it wins over the name of the project
// registry, which is written later. The registry name stands in for a document without a name and
// for one that still carries the placeholder of an unnamed assessment.

// Names the registry gives an assessment nobody named yet (both interface languages).
const PLACEHOLDER_NAME = /^(Neues Assessment|New assessment)$/u;

/** True for the placeholder of an unnamed assessment. */
export const isPlaceholderProjectName = (name) => PLACEHOLDER_NAME.test(String(name || '').trim());

/**
 * Effective name of an assessment.
 * @param {string} registryName name stored in the project registry
 * @param {string} documentName name the assessment document carries (project or system name)
 * @returns {string}
 */
export function effectiveProjectName(registryName, documentName) {
  const stored = String(registryName || '').trim();
  const own = String(documentName || '').trim();
  if (own && !isPlaceholderProjectName(own)) return own;
  return stored || own;
}

/** Name an assessment document carries, '' without one. */
export const documentProjectName = (doc) =>
  String(doc?.project?.name || doc?.system?.name || '').trim();

/** Copy of an assessment document that carries `name` as project and system name. */
export const withDocumentProjectName = (doc, name) => ({
  ...doc,
  project: { ...(doc?.project || {}), name },
  system: { ...(doc?.system || {}), name },
});
