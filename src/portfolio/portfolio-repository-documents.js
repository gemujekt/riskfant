/**
 * @file src/portfolio/portfolio-repository-documents.js
 * @module portfolio/portfolio-repository-documents
 *
 * Document model of the portfolio in the assessment repository.
 * Every document is a snapshot map of raw cells
 * (`{ [storageKey]: rawString }`), so the stores keep their cell semantics:
 * - project documents: id = project id, the project's working-window cells
 *   (project-owned assessment keys only),
 * - `__registry__`: project list, active pointer and backup status cells,
 * - `__systems__`: AI inventory cells (systems, links, merge suggestions),
 * - `__control-library__`: the control-library overlay cell.
 * Reserved documents have their own validators and never pass the project
 * validator (repository dispatch by id).
 *
 * No storage access here: pure contract code, shared by the repository
 * store, the first-start publication and the tests.
 */

import {
  KEY_PROJECTS,
  KEY_ACTIVE_PROJECT,
  KEY_SYSTEMS,
  KEY_SYSTEM_LINKS,
  KEY_SYSTEM_MERGE_SUGGESTIONS,
  KEY_CONTROL_LIBRARY_OVERLAY,
  isProjectStorageKey,
} from './constants.js';
import { validateProjectEntries, validProjectStorageId } from './project-metadata-contract.js';
import { PROJECT_BACKUP_METADATA_KEYS } from '../core/storage-key-policy.js';
import { FORBIDDEN_RECORD_KEYS } from '../contracts.js';

export const PORTFOLIO_REGISTRY_DOCUMENT_ID = '__registry__';
export const PORTFOLIO_SYSTEMS_DOCUMENT_ID = '__systems__';
export const PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID = '__control-library__';
/** Reserved document id that is never accepted as a project id. */
export const STANDALONE_DOCUMENT_ID = 'standalone';

export const PORTFOLIO_RESERVED_DOCUMENT_IDS = [
  PORTFOLIO_REGISTRY_DOCUMENT_ID,
  PORTFOLIO_SYSTEMS_DOCUMENT_ID,
  PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID,
];

/** Cells per reserved document. Unknown cells are refused (closed set). */
export const PORTFOLIO_DOCUMENT_CELLS = {
  [PORTFOLIO_REGISTRY_DOCUMENT_ID]: [
    KEY_PROJECTS,
    KEY_ACTIVE_PROJECT,
    // PROJECT_BACKUP_METADATA_KEYS (storage-key-policy.js), added below.
    'riskfant_project_backup_status_v1',
  ],
  [PORTFOLIO_SYSTEMS_DOCUMENT_ID]: [
    KEY_SYSTEMS,
    KEY_SYSTEM_LINKS,
    KEY_SYSTEM_MERGE_SUGGESTIONS,
  ],
  [PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID]: [KEY_CONTROL_LIBRARY_OVERLAY],
};

let cellDocument = null;

/** Reserved document that holds a portfolio cell, or '' for none. */
export function portfolioDocumentForCell(key) {
  if (!cellDocument) {
    cellDocument = new Map();
    for (const [id, keys] of Object.entries(PORTFOLIO_DOCUMENT_CELLS))
      for (const cell of keys) cellDocument.set(cell, id);
    // The registry carries every snapshot-global backup metadata cell.
    for (const cell of PROJECT_BACKUP_METADATA_KEYS)
      if (!cellDocument.has(cell)) cellDocument.set(cell, PORTFOLIO_REGISTRY_DOCUMENT_ID);
  }
  return cellDocument.get(key) || '';
}

/** A project id usable as a repository document id. */
export function validPortfolioProjectId(id) {
  return validProjectStorageId(id) && id !== STANDALONE_DOCUMENT_ID;
}

function isRecord(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parse(raw) {
  try {
    return { ok: true, value: JSON.parse(raw) };
  } catch {
    return { ok: false };
  }
}

/** Project document: project-owned assessment cells only, raw string values. */
export function validatePortfolioProjectDocument(snapshot) {
  if (!isRecord(snapshot)) return { ok: false, reason: 'project-document-invalid' };
  for (const [key, value] of Object.entries(snapshot)) {
    // The lifecycle keeps unreadable original bytes in the project document.
    // This internal recovery cell is excluded from portable assessment files
    // and is purged with its project; all other recovery controls stay out.
    if (
      FORBIDDEN_RECORD_KEYS.includes(key) ||
      (key !== 'riskfant_assessment_quarantine_v1' && !isProjectStorageKey(key))
    )
      return { ok: false, reason: 'project-document-key-invalid' };
    if (typeof value !== 'string') return { ok: false, reason: 'project-document-value-invalid' };
  }
  return { ok: true };
}

function validateCells(id, snapshot) {
  if (!isRecord(snapshot)) return { ok: false, reason: 'reserved-document-invalid' };
  for (const [key, value] of Object.entries(snapshot)) {
    if (portfolioDocumentForCell(key) !== id)
      return { ok: false, reason: 'reserved-document-key-invalid' };
    if (typeof value !== 'string') return { ok: false, reason: 'reserved-document-value-invalid' };
  }
  return { ok: true };
}

/**
 * Registry: the project list must be a valid project list, the active
 * pointer must name a listed project.
 */
export function validatePortfolioRegistryDocument(snapshot) {
  const cells = validateCells(PORTFOLIO_REGISTRY_DOCUMENT_ID, snapshot);
  if (!cells.ok) return cells;
  let projects = [];
  if (Object.hasOwn(snapshot, KEY_PROJECTS)) {
    const parsed = parse(snapshot[KEY_PROJECTS]);
    if (!parsed.ok) return { ok: false, reason: 'registry-projects-json-invalid' };
    const valid = validateProjectEntries(parsed.value);
    if (!valid.ok) return { ok: false, reason: `registry-${valid.reason}` };
    if (valid.projects.some((project) => !validPortfolioProjectId(project.id)))
      return { ok: false, reason: 'registry-project-id-reserved' };
    projects = valid.projects;
  }
  if (Object.hasOwn(snapshot, KEY_ACTIVE_PROJECT)) {
    const active = snapshot[KEY_ACTIVE_PROJECT];
    if (!projects.some((project) => project.id === active))
      return { ok: false, reason: 'registry-active-project-unknown' };
  }
  return { ok: true };
}

/**
 * Systems and control library keep their raw bytes: the stores parse and
 * validate on every mutation and offer their own recovery for an unreadable
 * cell, so a damaged cell stays exactly as it was.
 */
export function validatePortfolioSystemsDocument(snapshot) {
  return validateCells(PORTFOLIO_SYSTEMS_DOCUMENT_ID, snapshot);
}

export function validatePortfolioControlLibraryDocument(snapshot) {
  return validateCells(PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID, snapshot);
}

export const PORTFOLIO_RESERVED_VALIDATORS = {
  [PORTFOLIO_REGISTRY_DOCUMENT_ID]: validatePortfolioRegistryDocument,
  [PORTFOLIO_SYSTEMS_DOCUMENT_ID]: validatePortfolioSystemsDocument,
  [PORTFOLIO_CONTROL_LIBRARY_DOCUMENT_ID]: validatePortfolioControlLibraryDocument,
};

/**
 * Validator contract of a portfolio repository
 * (`createAssessmentRepository({ ...portfolioRepositoryContract() })`).
 */
export function portfolioRepositoryContract() {
  return {
    validate: validatePortfolioProjectDocument,
    validators: PORTFOLIO_RESERVED_VALIDATORS,
  };
}

/** Parsed project list of a registry snapshot ([] when absent). */
export function registryProjects(snapshot) {
  if (!isRecord(snapshot) || !Object.hasOwn(snapshot, KEY_PROJECTS)) return [];
  const parsed = parse(snapshot[KEY_PROJECTS]);
  return parsed.ok && Array.isArray(parsed.value) ? parsed.value : [];
}

/** Active project id of a registry snapshot, or null. */
export function registryActiveProjectId(snapshot) {
  if (!isRecord(snapshot) || !Object.hasOwn(snapshot, KEY_ACTIVE_PROJECT)) return null;
  const value = snapshot[KEY_ACTIVE_PROJECT];
  return typeof value === 'string' && value ? value : null;
}
