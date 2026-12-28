// Comparison baseline of a saved version. A version entry of the history
// may only hold number, date and note (project file contract), so the assessment state of a saved
// version is kept where the comparison already keeps its baseline: `compare.baselineData` of the
// document, the same slot "Aktuellen Stand als Basis festhalten" fills. There is one baseline; the
// version dialog says so when a save replaces it. Pure: the validation of the comparison core is
// passed in (shell/menus.js), tests pass their own.

const clone = (v) => (v == null ? v : JSON.parse(JSON.stringify(v)));

/**
 * What a baseline keeps of an own catalogue: enough to name its threats and to recognise them in
 * another catalogue (domain core, threat-identity). The shipped catalogue is known without it.
 * @param {object} catalog catalogue in use
 * @param {(threat:object)=>string} nameOf shown name of a threat
 */
export function baselineCatalogOf(catalog, nameOf = (threat) => threat.name) {
  return {
    catalogId: catalog?.catalogId || '',
    name: catalog?.name || '',
    version: catalog?.version || '',
    threats: (catalog?.threats || [])
      .filter((threat) => threat && threat.status !== 'retired')
      .map((threat) => ({
        id: threat.id,
        stableId: threat.id,
        number: threat.number,
        name: nameOf(threat) || threat.name || '',
        nameKey: threat.nameKey || '',
        descriptionKey: threat.descriptionKey || threat.descKey || '',
        phaseId: threat.phaseId,
        riskType: threat.riskType,
        ...(threat.texts?.name ? { texts: { name: threat.texts.name } } : {}),
      })),
  };
}

/** Label of the baseline of a saved version: version number, then the localised save date. */
export const versionBaselineLabel = (num, dateText) =>
  [String(num || '').trim(), String(dateText || '').trim()].filter(Boolean).join(', ');

/** True when the stored baseline is the one a saved version left (label "<num>, <date>"). */
export const isBaselineOfVersion = (baselineData, num) =>
  Boolean(num) && String(baselineData?.version || '').startsWith(`${num}, `);

/** Version of the baseline without the date that the label of a saved version carries. */
export const baselineNumber = (baselineData) =>
  String(baselineData?.version || '').replace(/^(v\d+(?:\.\d+)*), .+$/, '$1').trim();

/** Name of the stored baseline for the notice "replaces the previous baseline". */
export const baselineName = (baselineData) =>
  String(baselineData?.version || baselineData?.__fileName || '').trim();

/**
 * Baseline data of the document's current state for the version just saved.
 * @param {object} o
 * @param {object} o.doc assessment document (after the version entry was written)
 * @param {object} [o.catalog] baselineCatalogOf() of an own catalogue; none for the shipped one
 * @param {string} o.version version number, e.g. "v1.1"
 * @param {string} o.dateText date of the version in the interface language
 * @param {object} o.riskModel stamp of the active risk model
 * @param {string} o.sourceName source shown next to the baseline
 * @param {(value:object)=>{valid:boolean, sanitized?:object, errors?:string[]}} o.validate
 *   validation of the comparison core (same as for a loaded file)
 * @param {string} [o.now] ISO time of the capture
 * @returns {{ok:true, baselineData:object}|{ok:false, reason:string, errors?:string[]}}
 */
export function captureVersionBaseline({
  doc,
  catalog,
  version,
  dateText,
  riskModel,
  sourceName,
  validate,
  now = new Date().toISOString(),
}) {
  const d = doc && typeof doc === 'object' ? doc : {};
  if (!Object.keys(d.assessments || {}).length) return { ok: false, reason: 'no-assessments' };
  const value = clone({
    system: d.system,
    project: d.project,
    versioning: d.versioning,
    assessments: d.assessments,
    customThreats: d.customThreats,
    threatProfile: d.threatProfile,
    ...(catalog ? { threatCatalog: catalog } : {}),
    riskModel,
    exportDate: now,
    docVersion: version,
  });
  let res;
  try {
    res = validate(value);
  } catch (error) {
    return { ok: false, reason: 'validation-threw', errors: [String(error?.message || error)] };
  }
  if (!res?.valid || !res.sanitized)
    return { ok: false, reason: 'invalid', errors: res?.errors || [] };
  return {
    ok: true,
    baselineData: {
      ...res.sanitized,
      version: versionBaselineLabel(version, dateText),
      __fileName: sourceName,
    },
  };
}
