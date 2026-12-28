// Details of the system info a document holds twice: the interface writes and shows `project`, reports and
// files read the system type and the description from `system` and the certifications from `iso`.
const CERTIFICATIONS = ['iso27001', 'iso42001', 'iso27701', 'iec62443'];

/**
 * Brings the second copies in line with `project`, before a document is exported or reported. The stored
 * document stays as it is: after a reload it is the same as before.
 */
export function alignSystemDetails(doc) {
  const { project } = doc;
  if (!project || typeof project !== 'object') return doc;
  const system = { ...doc.system };
  if (typeof project.description === 'string')
    system.description = system.desc = project.description;
  if (Array.isArray(project.systemTypes)) system.type = project.systemTypes.join(', ');
  const ticked = CERTIFICATIONS.filter((key) => typeof project[key] === 'boolean');
  return {
    ...doc,
    system,
    iso: { ...doc.iso, ...Object.fromEntries(ticked.map((key) => [key, project[key]])) },
  };
}
