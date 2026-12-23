// Catalogue of a comparison baseline that comes from a project file. The file describes the threats
// it refers to that are not the shipped ones; every other threat is the shipped one. Pure,
// unit-tested in Node (tests/test-baseline-catalog.mjs).

/**
 * @param {{ id?: string, version?: string, threats?: object[] }} file catalogue block of the project file
 * @param {object} o
 * @param {string[]} o.numbers numbers of the threats the file rates
 * @param {object} o.shipped catalogue of the application (baselineCatalogOf)
 * @returns {object|null} catalogue for the baseline; null when it is the shipped one.
 *
 * A number that is neither described nor shipped gets no text, so it is never taken for a threat of
 * today.
 */
export function baselineCatalogOfFile(file, { numbers, shipped }) {
  const id = String(file?.id || '');
  const described = new Map(
    (Array.isArray(file?.threats) ? file.threats : []).map((threat) => [
      threat.number,
      { ...threat, stableId: threat.id },
    ]),
  );
  if (!described.size && id === shipped.catalogId) return null;
  const threats = [...new Set([...numbers.map(Number), ...described.keys()])]
    .filter((number) => Number.isInteger(number) && number > 0)
    .sort((a, b) => a - b)
    .map((number) => {
      const known =
        described.get(number) || shipped.threats.find((threat) => threat.number === number);
      if (known) return known;
      const stableId = `T-${String(number).padStart(3, '0')}`;
      return { id: stableId, stableId, number, name: '', contentUnknown: true };
    });
  return { catalogId: id, name: id, version: String(file?.version || ''), threats };
}
