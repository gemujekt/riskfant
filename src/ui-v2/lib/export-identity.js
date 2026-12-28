// Export identity of an assessment document: system name, user-given ids, version and the stable
// Assessment-ID (project.assessmentUid). Every file name and report header of the interface reads
// it from the document itself, so the first export after loading carries the same id and system name
// as every later one (the shared runtime is filled only once an export ran).
import { createAssessmentUid, isAssessmentUid } from '../../core/assessment-uid.js';

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());

/** { system, assessmentUid, documentVersion } of a document, in the shape src/export/utils.js reads. */
export function docExportIdentity(doc) {
  const s = (doc && doc.system) || {};
  const p = (doc && doc.project) || {};
  const system = {
    name: str(p.name) || str(s.name),
    appId: str(p.appId) || str(s.appId),
    grcRefId: str(p.grcRefId) || str(s.grcId) || str(s.grcRefId),
  };
  const uid = p.assessmentUid;
  return {
    system,
    assessmentUid: isAssessmentUid(uid) ? uid : '',
    documentVersion: str(doc?.versioning?.current) || str(doc?.docVersion) || 'v1.0',
  };
}

/**
 * Identity of the open document; a document without a stable id gets one now (once) and keeps it, the
 * same way the shared runtime mints one on first start. `persist(uid)` stores it in the document.
 */
export function ensureDocExportIdentity(doc, persist) {
  const id = docExportIdentity(doc);
  if (!id.assessmentUid && doc) {
    id.assessmentUid = createAssessmentUid();
    persist?.(id.assessmentUid);
  }
  return id;
}
