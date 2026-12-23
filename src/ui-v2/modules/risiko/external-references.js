// References of an imported catalogue: identifiers as the file states them, without the reviewed
// evidence of the shipped catalogue. Pure, unit-tested in Node (tests/test-external-references.mjs).

/** Address of an entry that is nothing but an https address; '' for every other text. */
export function httpsAddress(value) {
  const text = String(value ?? '').trim();
  if (!/^https:\/\/\S+$/i.test(text)) return '';
  try {
    const url = new URL(text);
    return url.protocol === 'https:' && !url.username && !url.password ? url.href : '';
  } catch {
    return '';
  }
}

/**
 * Entries without reviewed evidence, grouped by framework in the order of the catalogue.
 * @param {{ frameworkId: string, clause: string, evidence: object|null }[]} rows
 * @returns {{ frameworkId: string, entries: { text: string, href: string }[] }[]}
 */
export function externalReferenceGroups(rows) {
  const groups = new Map();
  for (const { frameworkId, clause, evidence } of rows || []) {
    const text = String(clause ?? '').trim();
    if (evidence || !text) continue;
    if (!groups.has(frameworkId)) groups.set(frameworkId, []);
    const entries = groups.get(frameworkId);
    if (!entries.some((entry) => entry.text === text))
      entries.push({ text, href: httpsAddress(text) });
  }
  return [...groups].map(([frameworkId, entries]) => ({ frameworkId, entries }));
}
