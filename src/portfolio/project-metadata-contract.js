/** Pure metadata contract shared by mutations and readers.
 * Validation never fills defaults, normalizes an id or drops unknown fields.
 */
export function validProjectStorageId(id) {
  return (
    typeof id === 'string' && id === id.trim() && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,199}$/.test(id)
  );
}

export function validateProjectEntries(projects, raw = null) {
  if (!Array.isArray(projects)) return { ok: false, reason: 'projects-shape-invalid', raw };
  const ids = new Set();
  for (const project of projects) {
    if (!project || typeof project !== 'object' || Array.isArray(project)) {
      return { ok: false, reason: 'projects-entry-invalid', raw };
    }
    const id = project.id;
    const validMeta =
      typeof project.name === 'string' &&
      project.name.length <= 500 &&
      (!Object.hasOwn(project, 'createdAt') || typeof project.createdAt === 'string') &&
      (!Object.hasOwn(project, 'updatedAt') || typeof project.updatedAt === 'string') &&
      (!Object.hasOwn(project, 'tags') ||
        (Array.isArray(project.tags) &&
          project.tags.every((tag) => typeof tag === 'string' && tag.length <= 200)));
    if (!validProjectStorageId(id) || !validMeta || ids.has(id)) {
      return {
        ok: false,
        reason: ids.has(id) ? 'projects-duplicate-id' : 'projects-entry-invalid',
        raw,
      };
    }
    ids.add(id);
  }
  return { ok: true, raw, projects };
}
