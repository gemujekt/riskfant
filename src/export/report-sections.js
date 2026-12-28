/**
 * @file export/report-sections.js
 * Chapters of the reports in their order, the same for PDF, Word and Excel, and the choice between
 * them. A report contains what the assessment holds: a chapter without content is never written and
 * never named as missing. With a choice the report contains the chosen chapters that have content.
 *
 * Cover, table of contents, document information and the legal notice belong to every report and are
 * therefore no chapters here.
 * @module export/report-sections
 */

import { tFor } from '../core/i18n.js';

/** Chapters about decisions, evidence, release, reviews and threat chains (export/report-chapters.js). */
export const OVERSIGHT_SECTIONS = Object.freeze([
  'decisions',
  'evidence',
  'chains',
  'release',
  'review',
]);

export const REPORT_SECTIONS = Object.freeze({
  analysis: Object.freeze([
    'summary',
    'scope',
    'compare',
    'register',
    'cards',
    'measures',
    ...OVERSIGHT_SECTIONS,
    'notRelevant',
    'open',
    'norms',
    'approval',
  ]),
  aiact: Object.freeze([
    'summary',
    'scope',
    'path',
    'obligations',
    'fria',
    'dora',
    'measures',
    'release',
    'sources',
    'approval',
  ]),
  gdpr: Object.freeze([
    'summary',
    'scope',
    'dpia',
    'ropa',
    'answers',
    'plausibility',
    'roles',
    'crosswalk',
    'measures',
    'release',
    'sources',
    'approval',
  ]),
});

/** Chapters that a workbook can hold; its overview belongs to every workbook. */
export const WORKBOOK_SECTIONS = Object.freeze({
  analysis: Object.freeze([
    'register',
    'cards',
    'measures',
    ...OVERSIGHT_SECTIONS,
    'notRelevant',
    'open',
    'norms',
  ]),
  aiact: Object.freeze(['path', 'obligations', 'fria', 'dora', 'measures', 'release', 'sources']),
  gdpr: Object.freeze([
    'summary',
    'dpia',
    'ropa',
    'answers',
    'plausibility',
    'roles',
    'crosswalk',
    'measures',
    'release',
  ]),
});

// Headings that the PDF reports carry already; the others are named in i18n/ui-v2/berichte.js.
const HEADINGS = Object.freeze({
  analysis: {
    summary: 'pdf.v2.secSummary',
    scope: 'pdf.v3.secScope',
    compare: 'pdf.v2.cmpTitle',
    register: 'pdf.v3.secRegister',
    cards: 'pdf.v2.secThreats',
    measures: 'pdf.v3.secMeasures',
    notRelevant: 'pdf.v2.secNotRelevant',
    open: 'pdf.v2.secOpen',
    norms: 'pdf.v3.secNorms',
    approval: 'pdf.v3.secApproval',
  },
  aiact: {
    summary: 'pdf.v3.ai.ch1',
    scope: 'pdf.v3.ai.ch2',
    path: 'pdf.v3.ai.ch3',
    obligations: 'pdf.v3.ai.ch4',
    fria: 'pdf.v3.ai.chFria',
    measures: 'pdf.v3.ai.chMeasures',
    release: 'v2.berichte.section.releaseStatus',
    sources: 'pdf.v3.ai.appSources',
    approval: 'pdf.v3.secApproval',
  },
  gdpr: {
    summary: 'pdf.v3.dp.ch1',
    scope: 'pdf.v3.dp.ch2',
    dpia: 'pdf.v3.dp.ch3',
    ropa: 'pdf.v3.dp.ch4',
    answers: 'pdf.v3.dp.ch5',
    plausibility: 'v2.dsgvo.plaus.title',
    roles: 'gdpr.obl.title',
    crosswalk: 'v2.dsgvo.app.gdpr.crosswalk.title',
    measures: 'pdf.v3.dp.chMeasures',
    release: 'v2.berichte.section.releaseStatus',
    sources: 'pdf.v3.dp.appSources',
    approval: 'pdf.v3.secApproval',
  },
});

/** Name of a chapter in the report language. */
export const sectionLabel = (report, id, lang) =>
  tFor(HEADINGS[report]?.[id] || `v2.berichte.section.${id}`, lang);

/**
 * Chapters a report writes, in the order of the report.
 * @param {'analysis'|'aiact'|'gdpr'} report
 * @param {Iterable<string>} present chapters with content
 * @param {string[]|null} [chosen] choice of the user; without one every chapter with content
 * @returns {string[]}
 */
export function writtenSections(report, present, chosen = null) {
  const has = new Set(present);
  const wanted = Array.isArray(chosen) ? new Set(chosen) : null;
  return REPORT_SECTIONS[report].filter((id) => has.has(id) && (!wanted || wanted.has(id)));
}

// Every report has these, also one about a check that was not used: its threats are all open.
const FRAME = ['summary', 'scope', 'compare', 'open', 'release', 'sources', 'approval'];
/** Whether a check was used: its report has a chapter of its own beyond the frame. */
export const isUsed = (present) => [...present].some((id) => !FRAME.includes(id));

/**
 * Line for the document information of a report made from a choice: the chapters it contains. '' when
 * every chapter with content is written.
 */
export function chosenSectionsText(report, present, chosen, lang) {
  const all = writtenSections(report, present);
  const written = writtenSections(report, present, chosen);
  if (written.length === all.length) return '';
  return written.map((id) => sectionLabel(report, id, lang)).join(', ');
}
