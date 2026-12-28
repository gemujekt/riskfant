/**
 * @file core/import/import-value-check.js
 * Value check of an imported assessment document. A structurally valid file can still hold values
 * the application cannot read: a changed rating, an unknown relevance, status or answer. The
 * readers treat such a value as missing; this check does the same in the document and names every
 * case, so nothing is dropped without a word. Pure: no DOM, no store.
 */
import { normalizeEntry } from '../../data/threats/state-shape.js';
import { SECTIONS } from '../../data/dsgvo/questions.js';
import { checkOversight } from '../../oversight/state.js';
import { MEASURE_PRIORITIES, MEASURE_STATUSES } from '../../measures/measure-model.js';

const isRecord = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const stated = (value) => value !== undefined && value !== null && value !== '';
const YES_NO_VALUES = new Set(['yes', 'no', 'na', 'partial', 'unknown']);

/** Every axis value of an entry as [path, value]. */
function axisValues(entry) {
  const out = [['s', entry.s]];
  const collect = (value, path) => {
    if (!isRecord(value)) return;
    for (const [key, item] of Object.entries(value)) {
      if (isRecord(item)) collect(item, `${path}.${key}`);
      else out.push([`${path}.${key}`, item]);
    }
  };
  for (const panel of ['brutto', 'netto', 'modelValues']) collect(entry[panel], panel);
  return out.filter(([, value]) => stated(value));
}

function checkThreats(doc, issues) {
  for (const [id, entry] of Object.entries(doc.assessments)) {
    if (!isRecord(entry)) {
      if (stated(entry)) issues.push({ kind: 'rating', id });
      delete doc.assessments[id];
      continue;
    }
    const clean = normalizeEntry(entry);
    const read = new Map(axisValues(clean));
    const rating = axisValues(entry).some(([path, value]) => read.get(path) !== value);
    const relevance = stated(entry.relevant) && typeof entry.relevant !== 'boolean';
    if (rating) issues.push({ kind: 'rating', id });
    if (relevance) issues.push({ kind: 'relevance', id });
    if (rating || relevance) doc.assessments[id] = clean;
  }
}

/** The register is normalized on reading; this only names what that dropped. */
function checkMeasures(items, issues) {
  for (const item of items) {
    if (!isRecord(item)) continue;
    const fields = [];
    if (stated(item.status) && !MEASURE_STATUSES.includes(item.status)) fields.push('status');
    if (stated(item.priority) && !MEASURE_PRIORITIES.includes(item.priority))
      fields.push('priority');
    if (stated(item.dueDate) && !/^\d{4}-\d{2}-\d{2}$/.test(String(item.dueDate).trim()))
      fields.push('dueDate');
    for (const field of fields)
      issues.push({ kind: `measure-${field}`, id: String(item.title || item.id || '') });
  }
}

function checkGdpr(gdpr, issues) {
  const questions = new Map(
    SECTIONS.flatMap((section) => section.questions || []).map((q) => [q.id, q]),
  );
  const readable = (question, answer) => {
    const allowed = question.options?.length
      ? new Set(question.options.map((option) => option.v))
      : YES_NO_VALUES;
    return (Array.isArray(answer) ? answer : [answer]).every((value) => allowed.has(value));
  };
  const named = new Set();
  const visit = (answers) => {
    if (!isRecord(answers)) return;
    for (const [id, answer] of Object.entries(answers)) {
      const question = questions.get(id);
      if (!question || !stated(answer) || readable(question, answer)) continue;
      delete answers[id];
      if (!named.has(id)) issues.push({ kind: 'gdpr', id, textKey: question.textKey || '' });
      named.add(id);
    }
  };
  // Answers of restore points are repaired without a message: they are not the open state.
  for (const point of Array.isArray(gdpr.restorePoints) ? gdpr.restorePoints : [])
    for (const answers of Object.values(point?.gdpr?.sectionAnswers || {}))
      for (const [id, answer] of Object.entries(isRecord(answers) ? answers : {}))
        if (questions.has(id) && stated(answer) && !readable(questions.get(id), answer))
          delete answers[id];
  visit(gdpr.answers);
  if (isRecord(gdpr.sectionAnswers)) Object.values(gdpr.sectionAnswers).forEach(visit);
}

/**
 * Checks and repairs `doc` in place.
 * @param {object} doc imported assessment document
 * @param {object[]} [sourceMeasures] register items as the file holds them
 * @returns {Array<{ kind: string, id: string, textKey?: string }>} one entry per unreadable value
 */
export function repairImportedValues(doc, sourceMeasures = []) {
  const issues = [];
  // Decisions, evidence, release and reviews are cleaned on reading; this names that something is lost.
  if (doc?.oversight !== undefined && checkOversight(doc.oversight).length)
    issues.push({ kind: 'oversight', id: '' });
  if (isRecord(doc?.assessments)) checkThreats(doc, issues);
  checkMeasures(Array.isArray(sourceMeasures) ? sourceMeasures : [], issues);
  if (isRecord(doc?.gdpr)) checkGdpr(doc.gdpr, issues);
  return issues;
}
